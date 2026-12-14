import { createDb, pool } from "@kompyutah/db"

import * as schema from "./schema"

export const db = createDb(pool, schema)
