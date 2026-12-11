import type {
  DebtSimplificationSummary,
  DebtTransfer,
  ExpenseDetail,
  GroupMemberDetail,
  MemberBalance,
  SettlementDetail,
} from '../models/types.ts';

interface BalanceBucket {
  userId: number;
  fullName: string;
  amount: number;
}

/**
 * Computes each member's exact net balance in DZD centimes, raw direct debts before simplification,
 * and the minimal set of simplified debt transfers.
 *
 * Sign convention:
 *   netBalance > 0 => creditor (is owed money)
 *   netBalance < 0 => debtor (owes money)
 *   SUM(netBalance) === 0 (strict invariant)
 */
export function computeDebtSimplification(
  members: GroupMemberDetail[],
  expenses: ExpenseDetail[],
  settlements: SettlementDetail[]
): DebtSimplificationSummary {
  const memberMap = new Map<number, MemberBalance>();

  for (const m of members) {
    memberMap.set(m.userId, {
      userId: m.userId,
      fullName: m.fullName,
      email: m.email,
      totalPaidCentimes: 0,
      totalShareCentimes: 0,
      settlementsPaidCentimes: 0,
      settlementsReceivedCentimes: 0,
      netBalanceCentimes: 0,
    });
  }

  // Track raw pairwise directed obligations (from -> to) before graph simplification
  const rawPairwise = new Map<string, number>();

  for (const exp of expenses) {
    const payer = memberMap.get(exp.paidByUserId);
    if (payer) {
      payer.totalPaidCentimes += exp.amountDzdCentimes;
    }

    for (const share of exp.shares) {
      const participant = memberMap.get(share.userId);
      if (participant) {
        participant.totalShareCentimes += share.shareDzdCentimes;
      }

      if (share.userId !== exp.paidByUserId && share.shareDzdCentimes > 0) {
        const key = `${share.userId}->${exp.paidByUserId}`;
        rawPairwise.set(key, (rawPairwise.get(key) ?? 0) + share.shareDzdCentimes);
      }
    }
  }

  // Only CONFIRME settlements modify effective balances
  for (const st of settlements) {
    if (st.status !== 'CONFIRME') continue;

    const from = memberMap.get(st.fromUserId);
    const to = memberMap.get(st.toUserId);
    if (from) {
      from.settlementsPaidCentimes += st.amountDzdCentimes;
    }
    if (to) {
      to.settlementsReceivedCentimes += st.amountDzdCentimes;
    }

    const key = `${st.fromUserId}->${st.toUserId}`;
    const existing = rawPairwise.get(key) ?? 0;
    if (existing > 0) {
      rawPairwise.set(key, Math.max(0, existing - st.amountDzdCentimes));
    }
  }

  const balances = Array.from(memberMap.values()).map((b) => ({
    ...b,
    netBalanceCentimes:
      b.totalPaidCentimes -
      b.totalShareCentimes +
      b.settlementsPaidCentimes -
      b.settlementsReceivedCentimes,
  }));

  const directDebtsBefore: DebtTransfer[] = [];
  for (const [key, amount] of rawPairwise.entries()) {
    if (amount <= 0) continue;
    const [fromStr, toStr] = key.split('->');
    const fromId = Number(fromStr);
    const toId = Number(toStr);
    const fromUser = memberMap.get(fromId);
    const toUser = memberMap.get(toId);
    if (fromUser && toUser) {
      directDebtsBefore.push({
        fromUserId: fromId,
        fromUserFullName: fromUser.fullName,
        toUserId: toId,
        toUserFullName: toUser.fullName,
        amountDzdCentimes: amount,
      });
    }
  }

  directDebtsBefore.sort((a, b) => b.amountDzdCentimes - a.amountDzdCentimes);

  const simplifiedTransfers = simplifyDebtsFromBalances(
    balances.map((b) => ({
      userId: b.userId,
      fullName: b.fullName,
      netBalanceCentimes: b.netBalanceCentimes,
    }))
  );

  const zeroSumInvariantCentimes = balances.reduce(
    (sum, b) => sum + b.netBalanceCentimes,
    0
  );

  return {
    balances,
    directDebtsBefore,
    simplifiedTransfers,
    transactionsBeforeCount: directDebtsBefore.length,
    transactionsAfterCount: simplifiedTransfers.length,
    transactionsSaved: Math.max(
      0,
      directDebtsBefore.length - simplifiedTransfers.length
    ),
    zeroSumInvariantCentimes,
  };
}

/**
 * Pure debt graph simplification algorithm:
 * 1. Cancels exact-amount debtor/creditor pairs first (reduces component size).
 * 2. Matches largest remaining debtor with largest remaining creditor greedily.
 * Complexity: O(N^2 log N), guaranteed <= N - 1 transfers, exact integer centimes.
 */
export function simplifyDebtsFromBalances(
  entries: Array<{ userId: number; fullName: string; netBalanceCentimes: number }>
): DebtTransfer[] {
  const debtors: BalanceBucket[] = [];
  const creditors: BalanceBucket[] = [];

  for (const e of entries) {
    if (e.netBalanceCentimes < 0) {
      debtors.push({
        userId: e.userId,
        fullName: e.fullName,
        amount: -e.netBalanceCentimes,
      });
    } else if (e.netBalanceCentimes > 0) {
      creditors.push({
        userId: e.userId,
        fullName: e.fullName,
        amount: e.netBalanceCentimes,
      });
    }
  }

  const transfers: DebtTransfer[] = [];

  // Phase 1: Exact-match pair reduction (finds debtor.amount === creditor.amount)
  for (const debtor of debtors) {
    if (debtor.amount === 0) continue;
    const exactCreditor = creditors.find(
      (c) => c.amount > 0 && c.amount === debtor.amount
    );
    if (exactCreditor) {
      transfers.push({
        fromUserId: debtor.userId,
        fromUserFullName: debtor.fullName,
        toUserId: exactCreditor.userId,
        toUserFullName: exactCreditor.fullName,
        amountDzdCentimes: debtor.amount,
      });
      debtor.amount = 0;
      exactCreditor.amount = 0;
    }
  }

  // Phase 2: Greedy max-debtor -> max-creditor matching
  const activeDebtors = debtors.filter((d) => d.amount > 0);
  const activeCreditors = creditors.filter((c) => c.amount > 0);

  while (activeDebtors.length > 0 && activeCreditors.length > 0) {
    activeDebtors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);
    activeCreditors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);

    const debtor = activeDebtors[0];
    const creditor = activeCreditors[0];
    const settledAmount = Math.min(debtor.amount, creditor.amount);

    if (settledAmount <= 0) break;

    transfers.push({
      fromUserId: debtor.userId,
      fromUserFullName: debtor.fullName,
      toUserId: creditor.userId,
      toUserFullName: creditor.fullName,
      amountDzdCentimes: settledAmount,
    });

    debtor.amount -= settledAmount;
    creditor.amount -= settledAmount;

    if (debtor.amount === 0) {
      activeDebtors.shift();
    }
    if (creditor.amount === 0) {
      activeCreditors.shift();
    }
  }

  return transfers;
}
