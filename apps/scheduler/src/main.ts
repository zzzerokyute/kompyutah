import { loadProcessSecrets } from "../../web/server/load-process-secrets"

await loadProcessSecrets()
await import("./run")
