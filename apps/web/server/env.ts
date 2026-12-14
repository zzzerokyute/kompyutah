import "server-only"

import { parseServerEnv } from "@kompyutah/secrets"

export { parseServerEnv }
export type { ServerEnv } from "@kompyutah/secrets"

export const env = parseServerEnv(process.env)
