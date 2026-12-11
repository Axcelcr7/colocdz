export type UserRole = 'USER' | 'ADMIN';

export type GroupCategory = 'COLOCATION' | 'VOYAGE' | 'EVENEMENT' | 'PROJET';

export type GroupMemberRole = 'OWNER' | 'MEMBER';

export type ExpenseCategory =
  | 'LOYER'
  | 'COURSES'
  | 'FACTURES'
  | 'TRANSPORT'
  | 'RESTAURATION'
  | 'AUTRE';

export type SplitMode = 'EQUAL' | 'EXACT' | 'PERCENTAGE';

export type RateSource =
  | 'NATIVE'
  | 'FRANKFURTER_LIVE'
  | 'FRANKFURTER_CACHE'
  | 'FALLBACK_CACHE';

export type SettlementStatus = 'PROPOSE' | 'CONFIRME' | 'ANNULE';

export type PaymentMethod = 'ESPECES' | 'BARIDIMOB' | 'CCP' | 'VIREMENT';

export const SUPPORTED_CURRENCIES = [
  'DZD',
  'EUR',
  'USD',
  'GBP',
  'CAD',
  'MAD',
  'TND',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface User {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Group {
  id: number;
  name: string;
  description: string;
  category: GroupCategory;
  baseCurrency: 'DZD';
  createdBy: number;
  createdAt: string;
}

export interface GroupMemberDetail {
  id: number;
  groupId: number;
  userId: number;
  role: GroupMemberRole;
  joinedAt: string;
  fullName: string;
  email: string;
}

export interface ExpenseShareDetail {
  id: number;
  expenseId: number;
  userId: number;
  userFullName: string;
  shareDzdCentimes: number;
  percentageBps: number | null;
}

export interface ExpenseDetail {
  id: number;
  groupId: number;
  paidByUserId: number;
  paidByFullName: string;
  createdByUserId: number;
  description: string;
  category: ExpenseCategory;
  originalCurrency: SupportedCurrency;
  originalAmountCentimes: number;
  exchangeRateMicros: number;
  rateSource: RateSource;
  rateDate: string;
  amountDzdCentimes: number;
  splitMode: SplitMode;
  expenseDate: string;
  createdAt: string;
  shares: ExpenseShareDetail[];
}

export interface SettlementDetail {
  id: number;
  groupId: number;
  fromUserId: number;
  fromUserFullName: string;
  toUserId: number;
  toUserFullName: string;
  amountDzdCentimes: number;
  status: SettlementStatus;
  method: PaymentMethod;
  note: string;
  proposedByUserId: number;
  confirmedByUserId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeRateRecord {
  baseCurrency: SupportedCurrency;
  targetCurrency: 'DZD';
  rateMicros: number;
  rateDate: string;
  source: string;
  fetchedAt: string;
  expiresAt: string;
}

export interface MemberBalance {
  userId: number;
  fullName: string;
  email: string;
  totalPaidCentimes: number;
  totalShareCentimes: number;
  settlementsPaidCentimes: number;
  settlementsReceivedCentimes: number;
  netBalanceCentimes: number;
}

export interface DebtTransfer {
  fromUserId: number;
  fromUserFullName: string;
  toUserId: number;
  toUserFullName: string;
  amountDzdCentimes: number;
}

export interface DebtSimplificationSummary {
  balances: MemberBalance[];
  directDebtsBefore: DebtTransfer[];
  simplifiedTransfers: DebtTransfer[];
  transactionsBeforeCount: number;
  transactionsAfterCount: number;
  transactionsSaved: number;
  zeroSumInvariantCentimes: number;
}
