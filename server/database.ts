import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { Pool } from 'pg'

export type Query = <T extends object = Record<string, unknown>>(
  sql: string,
  params?: unknown[],
) => Promise<T[]>
export type Database = {
  query: Query
  transaction<T>(run: (query: Query) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export async function database(url: string | undefined, directory: string): Promise<Database> {
  if (url) {
    const pool = new Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10000 })
    pool.on('error', () => console.error('Database connection lost'))
    return {
      query: async (sql, args) => (await pool.query(sql, args)).rows,
      transaction: async (run) => {
        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          const value = await run(async (sql, args) => (await client.query(sql, args)).rows)
          await client.query('COMMIT')
          return value
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        } finally {
          client.release()
        }
      },
      close: () => pool.end(),
    }
  }
  const memory = directory === ':memory:'
  if (!memory) await mkdir(directory, { recursive: true })
  const local = new PGlite(memory ? 'memory://' : resolve(directory, 'marketplace'))
  return {
    query: async <T extends object>(sql: string, params?: unknown[]) =>
      (await local.query<T>(sql, params)).rows,
    transaction: (run) =>
      local.transaction((tx) =>
        run(async <T extends object>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows),
      ),
    close: () => local.close(),
  }
}

// Each statement runs via the same parameterized query API in both Postgres and PGlite.
export const schema = [
  `CREATE TABLE IF NOT EXISTS stores (
    id text PRIMARY KEY,
    name text NOT NULL,
    description text NOT NULL,
    city text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','approved','suspended')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
  )`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin','seller')),
    store_id text UNIQUE REFERENCES stores(id),
    CHECK ((store_id IS NULL) = (role='admin'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    digest text PRIMARY KEY,
    account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS images (
    id text PRIMARY KEY,
    account_id text NOT NULL REFERENCES accounts(id),
    data bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS listings (
    id text PRIMARY KEY,
    store_id text NOT NULL REFERENCES stores(id),
    kind text NOT NULL CHECK (kind IN ('product','workshop')),
    name text NOT NULL,
    description text NOT NULL,
    price integer NOT NULL CHECK (price BETWEEN 1 AND 1000000),
    stock integer NOT NULL CHECK (stock >= 0),
    image text NOT NULL,
    category text,
    starts_at timestamptz,
    location text,
    maps_url text,
    status text NOT NULL CHECK (status IN ('pending','approved','rejected','archived')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((kind='product' AND category IS NOT NULL AND starts_at IS NULL)
       OR (kind='workshop' AND starts_at IS NOT NULL AND location IS NOT NULL AND maps_url IS NOT NULL))
  )`,
  'CREATE INDEX IF NOT EXISTS listing_store ON listings(store_id)',
  'ALTER TABLE listings ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1',
  'ALTER TABLE stores ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1',
  'ALTER TABLE images ADD COLUMN IF NOT EXISTS metadata jsonb',
  `ALTER TABLE listings ADD COLUMN IF NOT EXISTS photo_status text
    CHECK (photo_status IN ('pending','approved','rejected') AND (status <> 'approved' OR photo_status='approved'))`,
  'CREATE INDEX IF NOT EXISTS listings_image ON listings(image)',
  `CREATE TABLE IF NOT EXISTS photo_comments (
    id text PRIMARY KEY,
    listing_id text NOT NULL REFERENCES listings(id),
    image text NOT NULL,
    revision integer NOT NULL,
    actor_id text NOT NULL REFERENCES accounts(id),
    action text NOT NULL CHECK (action IN ('approved','rejected','comment')),
    message text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (listing_id, revision)
  )`,
  'CREATE INDEX IF NOT EXISTS comment_image ON photo_comments(image)',
  `CREATE TABLE IF NOT EXISTS orders (
    id text PRIMARY KEY,
    key_digest text UNIQUE NOT NULL,
    payload_digest text NOT NULL,
    token_digest text NOT NULL,
    customer jsonb NOT NULL,
    total integer NOT NULL CHECK (total > 0),
    mode text NOT NULL CHECK (mode IN ('demo','paymob')),
    status text NOT NULL CHECK (status IN ('pending','paid','failed','expired','refunded','voided','review')),
    provider_id text UNIQUE,
    redirect_url text,
    transaction_id text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes')
  )`,
  "CREATE INDEX IF NOT EXISTS pending_expiry ON orders(expires_at) WHERE status='pending'",
  `CREATE TABLE IF NOT EXISTS order_items (
    order_id text NOT NULL REFERENCES orders(id),
    listing_id text NOT NULL REFERENCES listings(id),
    store_id text NOT NULL REFERENCES stores(id),
    name text NOT NULL,
    image text NOT NULL,
    kind text NOT NULL,
    price integer NOT NULL,
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    fulfillment text NOT NULL DEFAULT 'processing' CHECK (fulfillment IN ('processing','shipped','completed')),
    PRIMARY KEY (order_id, listing_id)
  )`,
  'CREATE INDEX IF NOT EXISTS fulfillment_store ON order_items(store_id, order_id)',
  'CREATE INDEX IF NOT EXISTS receipt_image ON order_items(image)',
  'ALTER TABLE order_items ADD COLUMN IF NOT EXISTS workshop jsonb',
  `CREATE TABLE IF NOT EXISTS payment_events (
    order_id text NOT NULL REFERENCES orders(id),
    transaction_id text NOT NULL,
    outcome text NOT NULL,
    amount_cents bigint NOT NULL,
    currency text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (order_id, transaction_id, outcome)
  )`,
]
