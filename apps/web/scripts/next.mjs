import { register } from "node:module"
import { spawn } from "node:child_process"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(here, "..")
const repoRoot = resolve(appDir, "../..")

register(new URL("../../../scripts/resolve-ts.mjs", import.meta.url))

const { applyEnvFile } = await import(
  pathToFileURL(
    resolve(repoRoot, "packages/secrets/src/load-process-secrets.ts")
  ).href
)

applyEnvFile(process.env, resolve(repoRoot, ".env"))
// Next sets NODE_ENV. A development value in the repo .env must not stick.
delete process.env.NODE_ENV

const child = spawn(
  process.execPath,
  [
    resolve(appDir, "node_modules/next/dist/bin/next"),
    ...process.argv.slice(2),
  ],
  { cwd: appDir, env: process.env, stdio: "inherit" }
)

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 1)
})
