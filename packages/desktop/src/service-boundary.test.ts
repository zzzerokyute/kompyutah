import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../..", import.meta.url))

const apps = ["host-agent", "scheduler", "realtime"]

function sourceFiles(dir: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name === "node_modules") continue
      found.push(...sourceFiles(path))
      continue
    }
    if (name.endsWith(".ts") || name.endsWith(".mjs") || name.endsWith(".js")) {
      found.push(path)
    }
  }
  return found
}

const forbidden =
  /(?:from|import)\s*(?:\(\s*)?["'](?:@\/|(?:\.\.\/)+web\/|[^"']*apps\/web\/)/

test("host-agent, scheduler, and realtime do not import apps/web", () => {
  const hits: string[] = []
  for (const app of apps) {
    for (const file of sourceFiles(join(root, "apps", app))) {
      const text = readFileSync(file, "utf8")
      if (forbidden.test(text)) hits.push(file)
    }
  }
  assert.deepEqual(hits, [])
})
