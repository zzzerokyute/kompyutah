import { loadProcessSecrets } from "@kompyutah/secrets"

await loadProcessSecrets()
await import("./run")
