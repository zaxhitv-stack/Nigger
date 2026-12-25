import type { NextFunction, Request, Response } from 'express';
import pg, { type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

const { Pool } = pg;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    remember_me BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at)`,
  `CREATE TABLE IF NOT EXISTS wallets (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    is_vip BOOLEAN NOT NULL DEFAULT FALSE,
    last_redeem_code TEXT,
    last_log_order_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS weekly_leaderboard (
    id TEXT PRIMARY KEY,
    week_start TEXT NOT NULL,
    user_display TEXT NOT NULL,
    weekly_deposits NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (weekly_deposits >= 0),
    is_vip BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_weekly_leaderboard_week ON weekly_leaderboard (week_start, weekly_deposits DESC)`,
  `CREATE TABLE IF NOT EXISTS redeem_codes (
    code TEXT PRIMARY KEY,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    redeemed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS referral_codes (
    code TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_referral_codes_owner ON referral_codes (owner_id)`,
  `CREATE TABLE IF NOT EXISTS referrals (
    referred_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    referrer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    referral_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
    deposit_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    reward_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals (referrer_id)`,
  `CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    issue_type TEXT NOT NULL DEFAULT 'Other',
    related_purchase TEXT NOT NULL DEFAULT 'None',
    order_ref TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    message_count INTEGER NOT NULL DEFAULT 1,
    proof_names JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_owner ON tickets (owner_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS ticket_messages (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin', 'system')),
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages (ticket_id, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS partner_applications (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('seller', 'reseller')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    message TEXT NOT NULL,
    message_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_partner_apps_owner ON partner_applications (owner_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS partner_application_messages (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES partner_applications(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin')),
    body TEXT NOT NULL,
    attachment_names JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_partner_app_msgs_app ON partner_application_messages (application_id, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS card_bases (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    refundable BOOLEAN NOT NULL DEFAULT TRUE,
    valid_rate INTEGER NOT NULL DEFAULT 80 CHECK (valid_rate >= 0 AND valid_rate <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS card_inventory (
    id TEXT PRIMARY KEY,
    last4 TEXT NOT NULL,
    bin TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT '',
    issuer TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT '-',
    zip TEXT NOT NULL DEFAULT '',
    base_name TEXT NOT NULL,
    price_per_card NUMERIC(12, 2) NOT NULL CHECK (price_per_card >= 0),
    refundable BOOLEAN NOT NULL DEFAULT TRUE,
    has_email BOOLEAN NOT NULL DEFAULT FALSE,
    has_phone BOOLEAN NOT NULL DEFAULT FALSE,
    has_name BOOLEAN NOT NULL DEFAULT FALSE,
    has_full_address BOOLEAN NOT NULL DEFAULT FALSE,
    has_dob BOOLEAN NOT NULL DEFAULT FALSE,
    has_ssn BOOLEAN NOT NULL DEFAULT FALSE,
    has_ip_address BOOLEAN NOT NULL DEFAULT FALSE,
    has_user_agent BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_card_inventory_status ON card_inventory (status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    base_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    bins JSONB NOT NULL DEFAULT '[]'::jsonb,
    price_per_card NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Completed' CHECK (status IN ('Pending', 'Completed', 'Refunded')),
    refund_policy TEXT NOT NULL DEFAULT 'Refundable' CHECK (refund_policy IN ('Refundable', 'Non-refundable')),
    cards JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders (owner_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS refund_checks (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_refund_checks_owner ON refund_checks (owner_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS account_deletion_requests (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS deposits (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_display TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    week_start TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'admin_deposit' CHECK (source IN ('admin_deposit', 'crypto_deposit')),
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deposits_owner ON deposits (owner_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_deposits_week ON deposits (week_start)`,
  `CREATE TABLE IF NOT EXISTS deposit_requests (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('crypto', 'cashapp', 'chime', 'paypal')),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'expired', 'rejected')),
    note_code TEXT NOT NULL DEFAULT '',
    destination TEXT NOT NULL DEFAULT '',
    coin_symbol TEXT NOT NULL DEFAULT '',
    network_label TEXT NOT NULL DEFAULT '',
    pay_currency TEXT NOT NULL DEFAULT '',
    pay_amount NUMERIC(20, 8) NOT NULL DEFAULT 0,
    pay_address TEXT NOT NULL DEFAULT '',
    payment_id TEXT NOT NULL DEFAULT '',
    gateway_status TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deposit_requests_owner ON deposit_requests (owner_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id TEXT PRIMARY KEY,
    message TEXT NOT NULL,
    link TEXT NOT NULL DEFAULT '',
    banner_color TEXT NOT NULL DEFAULT '#be123c',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_announcements_active ON announcements (active, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS discount_codes (
    code TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
    value NUMERIC(12, 2) NOT NULL CHECK (value > 0),
    min_order NUMERIC(12, 2) NOT NULL DEFAULT 0,
    max_uses INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL DEFAULT '',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS log_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS log_products (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    card_label TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    category_id TEXT NOT NULL,
    category_name TEXT NOT NULL,
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    price_prefix TEXT NOT NULL DEFAULT 'exact' CHECK (price_prefix IN ('exact', 'from')),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    sold_count INTEGER NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
    is_hot BOOLEAN NOT NULL DEFAULT FALSE,
    layout_style TEXT NOT NULL DEFAULT 'featured' CHECK (layout_style IN ('featured', 'tile')),
    accent_color TEXT NOT NULL DEFAULT '#2563eb',
    label_color TEXT NOT NULL DEFAULT '#ffffff',
    image_url TEXT NOT NULL DEFAULT '',
    badge_text TEXT NOT NULL DEFAULT '',
    delivery_note TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    last_order_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_log_products_active ON log_products (active, sort_order ASC)`,
  `CREATE TABLE IF NOT EXISTS log_orders (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_username TEXT NOT NULL,
    product_id TEXT NOT NULL,
    product_title TEXT NOT NULL,
    category_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Refunded')),
    delivery_content TEXT NOT NULL DEFAULT '',
    delivery_note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_log_orders_owner ON log_orders (owner_id, created_at DESC)`,
];

let pool: pg.Pool | null = null;
let poolUrl: string | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

export function isDatabaseConfigured(): boolean {
  const url = getDatabaseUrl();
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.DATABASE_SSL?.toLowerCase() === 'false') {
    return false;
  }
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function getPool(): pg.Pool {
  const url = getDatabaseUrl();
  if (!isDatabaseConfigured()) {
    const err = new Error(
      'Supabase database is not configured yet. Add DATABASE_URL to your environment variables.'
    ) as Error & { code?: string; status?: number };
    err.code = 'DB_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  if (!pool || poolUrl !== url) {
    if (pool) {
      void pool.end().catch(() => undefined);
    }
    poolUrl = url;
    schemaReadyPromise = null;
    try {
      pool = new Pool({
        connectionString: url,
        ssl: shouldUseSsl(url) ? { rejectUnauthorized: false } : undefined,
        max: Number(process.env.DATABASE_POOL_MAX) || 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
    } catch (err) {
      pool = null;
      poolUrl = null;
      console.error('Invalid DATABASE_URL configuration:', err);
      const cfgErr = new Error(
        'DATABASE_URL format is invalid. Check your Supabase connection string (URL-encode special characters in the password).'
      ) as Error & { code?: string; status?: number };
      cfgErr.code = 'DB_CONFIG_INVALID';
      cfgErr.status = 503;
      throw cfgErr;
    }
    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });
  }

  return pool;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReadyPromise) {
    return schemaReadyPromise;
  }

  schemaReadyPromise = (async () => {
    const activePool = getPool();
    const client = await activePool.connect();
    try {
      // Fast path: if schema already exists (e.g. applied via supabase/schema.sql), skip DDL
      try {
        await client.query(`SELECT 1 FROM users LIMIT 1`);
        await client.query(`SELECT 1 FROM log_orders LIMIT 1`);
        return;
      } catch {
        // One or more tables missing; run idempotent creation statements below
      }
      for (const stmt of SCHEMA_STATEMENTS) {
        await client.query(stmt);
      }
    } finally {
      client.release();
    }
  })().catch((err) => {
    schemaReadyPromise = null;
    console.error('Database schema initialization failed:', err);
    throw new Error('Unable to initialize database schema.', { cause: err });
  });

  return schemaReadyPromise;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await ensureSchema();
  try {
    return await getPool().query<T>(text, params);
  } catch (err) {
    console.error('Database query failed:', err);
    throw new Error('Database operation failed.', { cause: err });
  }
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export function requireDbConfigured(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isDatabaseConfigured()) {
    res.status(503).json({
      code: 'DB_NOT_CONFIGURED',
      error:
        'Supabase database is not configured yet. Set DATABASE_URL in your environment variables.',
    });
    return;
  }
  next();
}
