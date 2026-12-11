import type { DatabaseSync } from 'node:sqlite';

interface Migration {
  id: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

      CREATE TABLE IF NOT EXISTS groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'COLOCATION' CHECK (category IN ('COLOCATION', 'VOYAGE', 'EVENEMENT', 'PROJET')),
        base_currency TEXT NOT NULL DEFAULT 'DZD',
        created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_groups_created_by ON groups(created_by);

      CREATE TABLE IF NOT EXISTS group_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER', 'MEMBER')),
        joined_at TEXT NOT NULL,
        UNIQUE(group_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON group_members(group_id);
      CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON group_members(user_id);

      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        paid_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        description TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'AUTRE' CHECK (category IN ('LOYER', 'COURSES', 'FACTURES', 'TRANSPORT', 'RESTAURATION', 'AUTRE')),
        original_currency TEXT NOT NULL DEFAULT 'DZD',
        original_amount_centimes INTEGER NOT NULL CHECK (original_amount_centimes > 0),
        exchange_rate_micros INTEGER NOT NULL CHECK (exchange_rate_micros > 0),
        rate_source TEXT NOT NULL DEFAULT 'NATIVE',
        rate_date TEXT NOT NULL,
        amount_dzd_centimes INTEGER NOT NULL CHECK (amount_dzd_centimes > 0),
        split_mode TEXT NOT NULL CHECK (split_mode IN ('EQUAL', 'EXACT', 'PERCENTAGE')),
        expense_date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_expenses_group_date ON expenses(group_id, expense_date DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON expenses(paid_by_user_id);

      CREATE TABLE IF NOT EXISTS expense_shares (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        share_dzd_centimes INTEGER NOT NULL CHECK (share_dzd_centimes >= 0),
        percentage_bps INTEGER NULL,
        UNIQUE(expense_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_expense_shares_expense_id ON expense_shares(expense_id);
      CREATE INDEX IF NOT EXISTS idx_expense_shares_user_id ON expense_shares(user_id);

      CREATE TABLE IF NOT EXISTS settlements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        amount_dzd_centimes INTEGER NOT NULL CHECK (amount_dzd_centimes > 0),
        status TEXT NOT NULL DEFAULT 'PROPOSE' CHECK (status IN ('PROPOSE', 'CONFIRME', 'ANNULE')),
        method TEXT NOT NULL DEFAULT 'BARIDIMOB' CHECK (method IN ('ESPECES', 'BARIDIMOB', 'CCP', 'VIREMENT')),
        note TEXT NOT NULL DEFAULT '',
        proposed_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        confirmed_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (from_user_id != to_user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_settlements_group_status ON settlements(group_id, status, created_at DESC);

      CREATE TABLE IF NOT EXISTS exchange_rate_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        base_currency TEXT NOT NULL,
        target_currency TEXT NOT NULL DEFAULT 'DZD',
        rate_micros INTEGER NOT NULL CHECK (rate_micros > 0),
        rate_date TEXT NOT NULL,
        source TEXT NOT NULL,
        fetched_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        UNIQUE(base_currency, target_currency)
      );

      CREATE INDEX IF NOT EXISTS idx_exchange_rate_pair ON exchange_rate_cache(base_currency, target_currency);
    `,
  },
];

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const checkStmt = db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?');
  const insertStmt = db.prepare(
    'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)'
  );

  for (const migration of MIGRATIONS) {
    const existing = checkStmt.get(migration.id);
    if (!existing) {
      db.exec('BEGIN IMMEDIATE;');
      try {
        db.exec(migration.sql);
        insertStmt.run(migration.id, new Date().toISOString());
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    }
  }
}
