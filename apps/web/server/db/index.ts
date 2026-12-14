import { createDb, pool } from "@kompyutah/db"

import * as schema from "@kompyutah/db/schema"

export const db = createDb(pool, schema)
