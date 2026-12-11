import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  ExpenseDetail,
  GroupMemberDetail,
  SettlementDetail,
} from '../../src/server/models/types.ts';
import {
  computeDebtSimplification,
  simplifyDebtsFromBalances,
} from '../../src/server/services/debtSimplifier.ts';

function makeMembers(): GroupMemberDetail[] {
  return [
    {
      id: 1,
      groupId: 1,
      userId: 1,
      role: 'OWNER',
      joinedAt: '2026-12-01T00:00:00Z',
      fullName: 'Amine',
      email: 'amine@colocdz.dz',
    },
    {
      id: 2,
      groupId: 1,
      userId: 2,
      role: 'MEMBER',
      joinedAt: '2026-12-01T00:00:00Z',
      fullName: 'Sara',
      email: 'sara@colocdz.dz',
    },
    {
      id: 3,
      groupId: 1,
      userId: 3,
      role: 'MEMBER',
      joinedAt: '2026-12-01T00:00:00Z',
      fullName: 'Karim',
      email: 'karim@colocdz.dz',
    },
  ];
}

describe('Debt graph simplification algorithm (debtSimplifier.ts)', () => {
  it('reduces transitive debt A -> B (500 DA) and B -> C (500 DA) into A -> C (500 DA)', () => {
    const members = makeMembers();
    const expenses: ExpenseDetail[] = [
      {
        id: 1,
        groupId: 1,
        paidByUserId: 2, // B (Sara) paid 500 DA for A (Amine)
        paidByFullName: 'Sara',
        createdByUserId: 2,
        description: 'Courses A',
        category: 'COURSES',
        originalCurrency: 'DZD',
        originalAmountCentimes: 50_000,
        exchangeRateMicros: 1_000_000,
        rateSource: 'NATIVE',
        rateDate: '2026-12-01',
        amountDzdCentimes: 50_000,
        splitMode: 'EXACT',
        expenseDate: '2026-12-01',
        createdAt: '2026-12-01T00:00:00Z',
        shares: [
          {
            id: 1,
            expenseId: 1,
            userId: 1,
            userFullName: 'Amine',
            shareDzdCentimes: 50_000,
            percentageBps: null,
          },
        ],
      },
      {
        id: 2,
        groupId: 1,
        paidByUserId: 3, // C (Karim) paid 500 DA for B (Sara)
        paidByFullName: 'Karim',
        createdByUserId: 3,
        description: 'Facture B',
        category: 'FACTURES',
        originalCurrency: 'DZD',
        originalAmountCentimes: 50_000,
        exchangeRateMicros: 1_000_000,
        rateSource: 'NATIVE',
        rateDate: '2026-12-02',
        amountDzdCentimes: 50_000,
        splitMode: 'EXACT',
        expenseDate: '2026-12-02',
        createdAt: '2026-12-02T00:00:00Z',
        shares: [
          {
            id: 2,
            expenseId: 2,
            userId: 2,
            userFullName: 'Sara',
            shareDzdCentimes: 50_000,
            percentageBps: null,
          },
        ],
      },
    ];

    const result = computeDebtSimplification(members, expenses, []);
    assert.equal(result.transactionsBeforeCount, 2);
    assert.equal(result.transactionsAfterCount, 1);
    assert.equal(result.transactionsSaved, 1);
    assert.equal(result.zeroSumInvariantCentimes, 0);
    assert.deepEqual(result.simplifiedTransfers, [
      {
        fromUserId: 1,
        fromUserFullName: 'Amine',
        toUserId: 3,
        toUserFullName: 'Karim',
        amountDzdCentimes: 50_000,
      },
    ]);
  });

  it('eliminates full circular debt cycles to 0 transfers', () => {
    const transfers = simplifyDebtsFromBalances([
      { userId: 1, fullName: 'A', netBalanceCentimes: 0 },
      { userId: 2, fullName: 'B', netBalanceCentimes: 0 },
      { userId: 3, fullName: 'C', netBalanceCentimes: 0 },
    ]);
    assert.equal(transfers.length, 0);
  });

  it('accounts only for CONFIRME settlements and ignores PROPOSE or ANNULE', () => {
    const members = makeMembers();
    const expenses: ExpenseDetail[] = [
      {
        id: 1,
        groupId: 1,
        paidByUserId: 1,
        paidByFullName: 'Amine',
        createdByUserId: 1,
        description: 'Loyer',
        category: 'LOYER',
        originalCurrency: 'DZD',
        originalAmountCentimes: 90_000,
        exchangeRateMicros: 1_000_000,
        rateSource: 'NATIVE',
        rateDate: '2026-12-01',
        amountDzdCentimes: 90_000,
        splitMode: 'EQUAL',
        expenseDate: '2026-12-01',
        createdAt: '2026-12-01T00:00:00Z',
        shares: [
          { id: 1, expenseId: 1, userId: 1, userFullName: 'Amine', shareDzdCentimes: 30_000, percentageBps: null },
          { id: 2, expenseId: 1, userId: 2, userFullName: 'Sara', shareDzdCentimes: 30_000, percentageBps: null },
          { id: 3, expenseId: 1, userId: 3, userFullName: 'Karim', shareDzdCentimes: 30_000, percentageBps: null },
        ],
      },
    ];

    const settlements: SettlementDetail[] = [
      {
        id: 1,
        groupId: 1,
        fromUserId: 2,
        fromUserFullName: 'Sara',
        toUserId: 1,
        toUserFullName: 'Amine',
        amountDzdCentimes: 30_000,
        status: 'CONFIRME',
        method: 'BARIDIMOB',
        note: '',
        proposedByUserId: 2,
        confirmedByUserId: 1,
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      },
      {
        id: 2,
        groupId: 1,
        fromUserId: 3,
        fromUserFullName: 'Karim',
        toUserId: 1,
        toUserFullName: 'Amine',
        amountDzdCentimes: 30_000,
        status: 'PROPOSE',
        method: 'ESPECES',
        note: '',
        proposedByUserId: 3,
        confirmedByUserId: null,
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      },
    ];

    const result = computeDebtSimplification(members, expenses, settlements);
    assert.equal(result.zeroSumInvariantCentimes, 0);
    assert.deepEqual(result.simplifiedTransfers, [
      {
        fromUserId: 3,
        fromUserFullName: 'Karim',
        toUserId: 1,
        toUserFullName: 'Amine',
        amountDzdCentimes: 30_000,
      },
    ]);
  });
});
