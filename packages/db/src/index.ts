import { drizzle } from "drizzle-orm/node-postgres"
import { Client, Pool } from "pg"

export type LockClient = Client

type GlobalDb = typeof globalThis & {
  __kompyutahPool?: Pool
}

function connectionString(): string {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) throw new Error("DATABASE_URL is missing")
  return url
}

const globalForDb = globalThis as GlobalDb

export const pool =
  globalForDb.__kompyutahPool ??
  new Pool({ connectionString: connectionString() })

if (process.env.NODE_ENV !== "production") {
  globalForDb.__kompyutahPool = pool
}

export const db = drizzle(pool)

export function createDb<TSchema extends Record<string, unknown>>(
  client: Pool,
  schema: TSchema
) {
  return drizzle(client, { schema })
}

export function createLockClient(): LockClient {
  return new Client({ connectionString: connectionString() })
}
