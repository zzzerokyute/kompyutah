import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const nextDir = join(dirname(fileURLToPath(import.meta.url)), "../../.next")

// Strings only the burner wallet carries: its localStorage key and its name.
const BURNER_MARKERS = ["burnerWallet.pk", "Burner Wallet"]
// A string only the lazily loaded $KOMP card carries.
const CHECKOUT_MARKER = "komp-wallet-address"

function jsFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".js"))
    .map((name) => join(dir, name))
}

test("a production build carries the $KOMP checkout and no burner wallet", (t) => {
  if (!existsSync(join(nextDir, "BUILD_ID"))) {
    t.skip("no build in apps/web/.next. Run `pnpm build` first.")
    return
  }
  const files = [
    ...jsFiles(join(nextDir, "static")),
    ...jsFiles(join(nextDir, "server")),
  ]
  let checkout = false
  const burner: string[] = []
  for (const file of files) {
    const text = readFileSync(file, "utf8")
    if (text.includes(CHECKOUT_MARKER)) checkout = true
    for (const marker of BURNER_MARKERS) {
      if (text.includes(marker)) {
        burner.push(`${relative(nextDir, file)}: ${marker}`)
      }
    }
  }
  assert.ok(checkout, "the $KOMP checkout chunk is missing from the build")
  assert.deepEqual(burner, [])
})
