import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { createAuth } from "@kompyutah/auth/config"
import * as schema from "@kompyutah/db/schema"

const database = drizzle(
  new Pool({ connectionString: process.env.DATABASE_URL }),
  { schema }
)

export const auth = createAuth(database, ["http://localhost:3000"])
