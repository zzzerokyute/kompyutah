import { bootObservability } from "@kompyutah/observability"
import { loadProcessSecrets } from "@kompyutah/secrets"

import { loadVaultServiceConfig } from "./env"
import { createVaultServer } from "./server"
import { createDrizzleVaultRepository } from "./store"

await loadProcessSecrets({ vaultKeys: true })

const { logger } = bootObservability("vault")
const config = loadVaultServiceConfig(process.env)
const repo = createDrizzleVaultRepository()

const server = createVaultServer({
  repo,
  keyProvider: config.keyProvider,
  token: config.token,
  onLog: (entry) => {
    logger.info(String(entry.event ?? "vault"), entry)
  },
})

server.listen(config.port, "0.0.0.0", () => {
  console.log(
    JSON.stringify({
      ready: true,
      service: "vault",
      port: config.port,
      kekId: config.keyProvider.kekId,
    })
  )
})
