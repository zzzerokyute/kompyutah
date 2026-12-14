import "server-only"

import { parseServerEnv } from "./parse-server-env"

export { parseServerEnv }

export const env = parseServerEnv(process.env)
