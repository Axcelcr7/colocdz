import type { DatabaseSync } from 'node:sqlite';
import type {
  ExchangeRateRecord,
  ExpenseCategory,
  ExpenseDetail,
  ExpenseShareDetail,
  Group,
  GroupCategory,
  GroupMemberDetail,
  GroupMemberRole,
  PaymentMethod,
  PublicUser,
  RateSource,
  SettlementDetail,
  SettlementStatus,
  SplitMode,
  SupportedCurrency,
  User,
  UserRole,
} from '../models/types.ts';

export class UserRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findByEmail(email: string): User | null {
    const row = this.db
      .prepare(
        `SELECT id, full_name, email, password_hash, role, created_at
         FROM users WHERE LOWER(email) = LOWER(?)`
      )
      .get(email.trim()) as Record<string, unknown> | undefined;

    return row ? this.mapUser(row) : null;
  }

  findById(id: number): PublicUser | null {
    const row = this.db
      .prepare(
        `SELECT id, full_name, email, role, created_at
         FROM users WHERE id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;

    return row ? this.mapPublicUser(row) : null;
  }

  searchByQuery(query: string): PublicUser[] {
    const pattern = `%${query.trim().toLowerCase()}%`;
    const rows = this.db
      .prepare(
        `SELECT id, full_name, email, role, created_at
         FROM users
         WHERE LOWER(full_name) LIKE ? OR LOWER(email) LIKE ?
         ORDER BY full_name ASC
         LIMIT 20`
      )
      .all(pattern, pattern) as Array<Record<string, unknown>>;

    return rows.map((r) => this.mapPublicUser(r));
  }

  create(params: {
    fullName: string;
    email: string;
    passwordHash: string;
    role?: UserRole;
  }): PublicUser {
    const now = new Date().toISOString();
    const role: UserRole = params.role ?? 'USER';
    const result = this.db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        params.fullName.trim(),
        params.email.trim().toLowerCase(),
        params.passwordHash,
        role,
        now
      );

    return {
      id: Number(result.lastInsertRowid),
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      role,
      createdAt: now,
    };
  }

  private mapUser(row: Record<string, unknown>): User {
    return {
      id: Number(row.id),
      fullName: String(row.full_name),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: row.role as UserRole,
      createdAt: String(row.created_at),
    };
  }

  private mapPublicUser(row: Record<string, unknown>): PublicUser {
    return {
      id: Number(row.id),
      fullName: String(row.full_name),
      email: String(row.email),
      role: row.role as UserRole,
      createdAt: String(row.created_at),
    };
  }
}

export class GroupRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findGroupsForUser(userId: number): Array<
    Group & { memberCount: number; expenseCount: number; totalDzdCentimes: number }
  > {
    const rows = this.db
      .prepare(
        `SELECT
           g.id,
           g.name,
           g.description,
           g.category,
           g.base_currency,
           g.created_by,
           g.created_at,
           (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
           (SELECT COUNT(*) FROM expenses e WHERE e.group_id = g.id) AS expense_count,
           COALESCE((SELECT SUM(e.amount_dzd_centimes) FROM expenses e WHERE e.group_id = g.id), 0) AS total_dzd_centimes
         FROM groups g
         INNER JOIN group_members gm ON gm.group_id = g.id
         WHERE gm.user_id = ?
         ORDER BY g.created_at DESC, g.id DESC`
      )
      .all(userId) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      description: String(row.description),
      category: row.category as GroupCategory,
      baseCurrency: 'DZD',
      createdBy: Number(row.created_by),
      createdAt: String(row.created_at),
      memberCount: Number(row.member_count),
      expenseCount: Number(row.expense_count),
      totalDzdCentimes: Number(row.total_dzd_centimes),
    }));
  }

  findById(groupId: number): Group | null {
    const row = this.db
      .prepare(
        `SELECT id, name, description, category, base_currency, created_by, created_at
         FROM groups WHERE id = ?`
      )
      .get(groupId) as Record<string, unknown> | undefined;

    if (!row) return null;
    return {
      id: Number(row.id),
      name: String(row.name),
      description: String(row.description),
      category: row.category as GroupCategory,
      baseCurrency: 'DZD',
      createdBy: Number(row.created_by),
      createdAt: String(row.created_at),
    };
  }

  isMember(groupId: number, userId: number): boolean {
    const row = this.db
      .prepare(
        'SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?'
      )
      .get(groupId, userId);
    return Boolean(row);
  }

  getMemberRole(groupId: number, userId: number): GroupMemberRole | null {
    const row = this.db
      .prepare(
        'SELECT role FROM group_members WHERE group_id = ? AND user_id = ?'
      )
      .get(groupId, userId) as { role: GroupMemberRole } | undefined;
    return row ? row.role : null;
  }

  getMembers(groupId: number): GroupMemberDetail[] {
    const rows = this.db
      .prepare(
        `SELECT
           gm.id,
           gm.group_id,
           gm.user_id,
           gm.role,
           gm.joined_at,
           u.full_name,
           u.email
         FROM group_members gm
         INNER JOIN users u ON u.id = gm.user_id
         WHERE gm.group_id = ?
         ORDER BY CASE WHEN gm.role = 'OWNER' THEN 0 ELSE 1 END, u.full_name ASC`
      )
      .all(groupId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      groupId: Number(r.group_id),
      userId: Number(r.user_id),
      role: r.role as GroupMemberRole,
      joinedAt: String(r.joined_at),
      fullName: String(r.full_name),
      email: String(r.email),
    }));
  }

  createGroupWithOwner(params: {
    name: string;
    description: string;
    category: GroupCategory;
    ownerUserId: number;
    memberIds?: number[];
  }): Group {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = this.db
        .prepare(
          `INSERT INTO groups (name, description, category, base_currency, created_by, created_at)
           VALUES (?, ?, ?, 'DZD', ?, ?)`
        )
        .run(
          params.name.trim(),
          params.description.trim(),
          params.category,
          params.ownerUserId,
          now
        );

      const groupId = Number(result.lastInsertRowid);
      const insertMember = this.db.prepare(
        `INSERT INTO group_members (group_id, user_id, role, joined_at)
         VALUES (?, ?, ?, ?)`
      );
      insertMember.run(groupId, params.ownerUserId, 'OWNER', now);

      const uniqueExtra = new Set(
        (params.memberIds ?? []).filter((id) => id !== params.ownerUserId)
      );
      for (const memberId of uniqueExtra) {
        insertMember.run(groupId, memberId, 'MEMBER', now);
      }

      this.db.exec('COMMIT;');
      return {
        id: groupId,
        name: params.name.trim(),
        description: params.description.trim(),
        category: params.category,
        baseCurrency: 'DZD',
        createdBy: params.ownerUserId,
        createdAt: now,
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  addMember(groupId: number, userId: number, role: GroupMemberRole = 'MEMBER'): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO group_members (group_id, user_id, role, joined_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(groupId, userId, role, now);
  }

  removeMember(groupId: number, userId: number): boolean {
    const res = this.db
      .prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?')
      .run(groupId, userId);
    return Number(res.changes) > 0;
  }

  deleteGroup(groupId: number): boolean {
    const res = this.db.prepare('DELETE FROM groups WHERE id = ?').run(groupId);
    return Number(res.changes) > 0;
  }
}

export class ExpenseRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /**
   * Prevents N+1 queries by loading all expenses and all shares for the group
   * in 2 indexed SQL queries and hydrating in memory in O(N).
   */
  findByGroupId(groupId: number): ExpenseDetail[] {
    const expenseRows = this.db
      .prepare(
        `SELECT
           e.id,
           e.group_id,
           e.paid_by_user_id,
           u.full_name AS paid_by_full_name,
           e.created_by_user_id,
           e.description,
           e.category,
           e.original_currency,
           e.original_amount_centimes,
           e.exchange_rate_micros,
           e.rate_source,
           e.rate_date,
           e.amount_dzd_centimes,
           e.split_mode,
           e.expense_date,
           e.created_at
         FROM expenses e
         INNER JOIN users u ON u.id = e.paid_by_user_id
         WHERE e.group_id = ?
         ORDER BY e.expense_date DESC, e.id DESC`
      )
      .all(groupId) as Array<Record<string, unknown>>;

    if (expenseRows.length === 0) {
      return [];
    }

    const shareRows = this.db
      .prepare(
        `SELECT
           es.id,
           es.expense_id,
           es.user_id,
           u.full_name AS user_full_name,
           es.share_dzd_centimes,
           es.percentage_bps
         FROM expense_shares es
         INNER JOIN expenses e ON e.id = es.expense_id
         INNER JOIN users u ON u.id = es.user_id
         WHERE e.group_id = ?
         ORDER BY es.id ASC`
      )
      .all(groupId) as Array<Record<string, unknown>>;

    const sharesByExpense = new Map<number, ExpenseShareDetail[]>();
    for (const s of shareRows) {
      const expenseId = Number(s.expense_id);
      const list = sharesByExpense.get(expenseId) ?? [];
      list.push({
        id: Number(s.id),
        expenseId,
        userId: Number(s.user_id),
        userFullName: String(s.user_full_name),
        shareDzdCentimes: Number(s.share_dzd_centimes),
        percentageBps: s.percentage_bps === null ? null : Number(s.percentage_bps),
      });
      sharesByExpense.set(expenseId, list);
    }

    return expenseRows.map((row) => {
      const id = Number(row.id);
      return {
        id,
        groupId: Number(row.group_id),
        paidByUserId: Number(row.paid_by_user_id),
        paidByFullName: String(row.paid_by_full_name),
        createdByUserId: Number(row.created_by_user_id),
        description: String(row.description),
        category: row.category as ExpenseCategory,
        originalCurrency: row.original_currency as SupportedCurrency,
        originalAmountCentimes: Number(row.original_amount_centimes),
        exchangeRateMicros: Number(row.exchange_rate_micros),
        rateSource: row.rate_source as RateSource,
        rateDate: String(row.rate_date),
        amountDzdCentimes: Number(row.amount_dzd_centimes),
        splitMode: row.split_mode as SplitMode,
        expenseDate: String(row.expense_date),
        createdAt: String(row.created_at),
        shares: sharesByExpense.get(id) ?? [],
      };
    });
  }

  findById(expenseId: number): ExpenseDetail | null {
    const row = this.db
      .prepare(
        `SELECT
           e.id,
           e.group_id,
           e.paid_by_user_id,
           u.full_name AS paid_by_full_name,
           e.created_by_user_id,
           e.description,
           e.category,
           e.original_currency,
           e.original_amount_centimes,
           e.exchange_rate_micros,
           e.rate_source,
           e.rate_date,
           e.amount_dzd_centimes,
           e.split_mode,
           e.expense_date,
           e.created_at
         FROM expenses e
         INNER JOIN users u ON u.id = e.paid_by_user_id
         WHERE e.id = ?`
      )
      .get(expenseId) as Record<string, unknown> | undefined;

    if (!row) return null;

    const shareRows = this.db
      .prepare(
        `SELECT
           es.id,
           es.expense_id,
           es.user_id,
           u.full_name AS user_full_name,
           es.share_dzd_centimes,
           es.percentage_bps
         FROM expense_shares es
         INNER JOIN users u ON u.id = es.user_id
         WHERE es.expense_id = ?
         ORDER BY es.id ASC`
      )
      .all(expenseId) as Array<Record<string, unknown>>;

    return {
      id: Number(row.id),
      groupId: Number(row.group_id),
      paidByUserId: Number(row.paid_by_user_id),
      paidByFullName: String(row.paid_by_full_name),
      createdByUserId: Number(row.created_by_user_id),
      description: String(row.description),
      category: row.category as ExpenseCategory,
      originalCurrency: row.original_currency as SupportedCurrency,
      originalAmountCentimes: Number(row.original_amount_centimes),
      exchangeRateMicros: Number(row.exchange_rate_micros),
      rateSource: row.rate_source as RateSource,
      rateDate: String(row.rate_date),
      amountDzdCentimes: Number(row.amount_dzd_centimes),
      splitMode: row.split_mode as SplitMode,
      expenseDate: String(row.expense_date),
      createdAt: String(row.created_at),
      shares: shareRows.map((s) => ({
        id: Number(s.id),
        expenseId: Number(s.expense_id),
        userId: Number(s.user_id),
        userFullName: String(s.user_full_name),
        shareDzdCentimes: Number(s.share_dzd_centimes),
        percentageBps: s.percentage_bps === null ? null : Number(s.percentage_bps),
      })),
    };
  }

  createExpenseWithShares(params: {
    groupId: number;
    paidByUserId: number;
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
    shares: Array<{
      userId: number;
      shareDzdCentimes: number;
      percentageBps?: number | null;
    }>;
  }): ExpenseDetail {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = this.db
        .prepare(
          `INSERT INTO expenses (
            group_id, paid_by_user_id, created_by_user_id, description, category,
            original_currency, original_amount_centimes, exchange_rate_micros,
            rate_source, rate_date, amount_dzd_centimes, split_mode, expense_date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          params.groupId,
          params.paidByUserId,
          params.createdByUserId,
          params.description.trim(),
          params.category,
          params.originalCurrency,
          params.originalAmountCentimes,
          params.exchangeRateMicros,
          params.rateSource,
          params.rateDate,
          params.amountDzdCentimes,
          params.splitMode,
          params.expenseDate,
          now
        );

      const expenseId = Number(result.lastInsertRowid);
      const insertShare = this.db.prepare(
        `INSERT INTO expense_shares (expense_id, user_id, share_dzd_centimes, percentage_bps)
         VALUES (?, ?, ?, ?)`
      );

      for (const share of params.shares) {
        insertShare.run(
          expenseId,
          share.userId,
          share.shareDzdCentimes,
          share.percentageBps ?? null
        );
      }

      this.db.exec('COMMIT;');
      const created = this.findById(expenseId);
      if (!created) {
        throw new Error('Failed to load created expense');
      }
      return created;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  deleteById(expenseId: number): boolean {
    const res = this.db.prepare('DELETE FROM expenses WHERE id = ?').run(expenseId);
    return Number(res.changes) > 0;
  }

  hasUserActivityInGroup(groupId: number, userId: number): boolean {
    const paid = this.db
      .prepare('SELECT 1 FROM expenses WHERE group_id = ? AND paid_by_user_id = ? LIMIT 1')
      .get(groupId, userId);
    if (paid) return true;

    const shared = this.db
      .prepare(
        `SELECT 1 FROM expense_shares es
         INNER JOIN expenses e ON e.id = es.expense_id
         WHERE e.group_id = ? AND es.user_id = ? AND es.share_dzd_centimes > 0
         LIMIT 1`
      )
      .get(groupId, userId);
    return Boolean(shared);
  }
}

export class SettlementRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findByGroupId(groupId: number): SettlementDetail[] {
    const rows = this.db
      .prepare(
        `SELECT
           s.id,
           s.group_id,
           s.from_user_id,
           uf.full_name AS from_user_full_name,
           s.to_user_id,
           ut.full_name AS to_user_full_name,
           s.amount_dzd_centimes,
           s.status,
           s.method,
           s.note,
           s.proposed_by_user_id,
           s.confirmed_by_user_id,
           s.created_at,
           s.updated_at
         FROM settlements s
         INNER JOIN users uf ON uf.id = s.from_user_id
         INNER JOIN users ut ON ut.id = s.to_user_id
         WHERE s.group_id = ?
         ORDER BY s.created_at DESC, s.id DESC`
      )
      .all(groupId) as Array<Record<string, unknown>>;

    return rows.map((r) => this.mapSettlement(r));
  }

  findById(settlementId: number): SettlementDetail | null {
    const row = this.db
      .prepare(
        `SELECT
           s.id,
           s.group_id,
           s.from_user_id,
           uf.full_name AS from_user_full_name,
           s.to_user_id,
           ut.full_name AS to_user_full_name,
           s.amount_dzd_centimes,
           s.status,
           s.method,
           s.note,
           s.proposed_by_user_id,
           s.confirmed_by_user_id,
           s.created_at,
           s.updated_at
         FROM settlements s
         INNER JOIN users uf ON uf.id = s.from_user_id
         INNER JOIN users ut ON ut.id = s.to_user_id
         WHERE s.id = ?`
      )
      .get(settlementId) as Record<string, unknown> | undefined;

    return row ? this.mapSettlement(row) : null;
  }

  create(params: {
    groupId: number;
    fromUserId: number;
    toUserId: number;
    amountDzdCentimes: number;
    method: PaymentMethod;
    note: string;
    proposedByUserId: number;
  }): SettlementDetail {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO settlements (
          group_id, from_user_id, to_user_id, amount_dzd_centimes,
          status, method, note, proposed_by_user_id, confirmed_by_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'PROPOSE', ?, ?, ?, NULL, ?, ?)`
      )
      .run(
        params.groupId,
        params.fromUserId,
        params.toUserId,
        params.amountDzdCentimes,
        params.method,
        params.note.trim(),
        params.proposedByUserId,
        now,
        now
      );

    const created = this.findById(Number(res.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load created settlement');
    }
    return created;
  }

  updateStatus(params: {
    settlementId: number;
    expectedCurrentStatus: SettlementStatus;
    newStatus: SettlementStatus;
    confirmedByUserId: number | null;
  }): SettlementDetail | null {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE settlements
         SET status = ?, confirmed_by_user_id = ?, updated_at = ?
         WHERE id = ? AND status = ?`
      )
      .run(
        params.newStatus,
        params.confirmedByUserId,
        now,
        params.settlementId,
        params.expectedCurrentStatus
      );

    if (Number(res.changes) === 0) {
      return null;
    }
    return this.findById(params.settlementId);
  }

  private mapSettlement(r: Record<string, unknown>): SettlementDetail {
    return {
      id: Number(r.id),
      groupId: Number(r.group_id),
      fromUserId: Number(r.from_user_id),
      fromUserFullName: String(r.from_user_full_name),
      toUserId: Number(r.to_user_id),
      toUserFullName: String(r.to_user_full_name),
      amountDzdCentimes: Number(r.amount_dzd_centimes),
      status: r.status as SettlementStatus,
      method: r.method as PaymentMethod,
      note: String(r.note),
      proposedByUserId: Number(r.proposed_by_user_id),
      confirmedByUserId:
        r.confirmed_by_user_id === null ? null : Number(r.confirmed_by_user_id),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }
}

export class ExchangeRateRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findCachedRate(
    baseCurrency: SupportedCurrency,
    targetCurrency: 'DZD' = 'DZD'
  ): ExchangeRateRecord | null {
    const row = this.db
      .prepare(
        `SELECT base_currency, target_currency, rate_micros, rate_date, source, fetched_at, expires_at
         FROM exchange_rate_cache
         WHERE base_currency = ? AND target_currency = ?`
      )
      .get(baseCurrency, targetCurrency) as Record<string, unknown> | undefined;

    if (!row) return null;
    return {
      baseCurrency: row.base_currency as SupportedCurrency,
      targetCurrency: 'DZD',
      rateMicros: Number(row.rate_micros),
      rateDate: String(row.rate_date),
      source: String(row.source),
      fetchedAt: String(row.fetched_at),
      expiresAt: String(row.expires_at),
    };
  }

  upsertRate(record: ExchangeRateRecord): void {
    this.db
      .prepare(
        `INSERT INTO exchange_rate_cache (
          base_currency, target_currency, rate_micros, rate_date, source, fetched_at, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(base_currency, target_currency) DO UPDATE SET
          rate_micros = excluded.rate_micros,
          rate_date = excluded.rate_date,
          source = excluded.source,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at`
      )
      .run(
        record.baseCurrency,
        record.targetCurrency,
        record.rateMicros,
        record.rateDate,
        record.source,
        record.fetchedAt,
        record.expiresAt
      );
  }
}
