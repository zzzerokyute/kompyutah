import { loadProcessSecrets } from "../../../server/load-process-secrets"

await loadProcessSecrets()
await import("./run")
