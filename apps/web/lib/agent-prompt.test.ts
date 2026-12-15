import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import type * as AgentPrompt from "./agent-prompt"

const {
  COPY_PROMPT_FEEDBACK_MS,
  agentConnectPrompt,
  copyPromptLabel,
  runCopyPrompt,
} = (await import(
  new URL("./agent-prompt.ts", import.meta.url).href
)) as typeof AgentPrompt

const origin = "https://kompyutah.com"
const prompt = agentConnectPrompt(origin)

test("the connect prompt points at llms.txt and stays a few lines", () => {
  assert.equal(
    prompt,
    [
      "Read https://kompyutah.com/llms.txt and follow it.",
      "Add the kompyutah MCP server at the endpoint in that file.",
      "When OAuth opens, sign in with an email code, an email link, or X, then approve consent.",
      "Call a desktop tool. The server starts or resumes the desktop.",
    ].join("\n")
  )
  assert.equal(prompt.split("\n").length, 4)
})

test("copy prompt writes that exact text and shows copied, then idle", async () => {
  const phases: string[] = []
  let written = ""
  const result = await runCopyPrompt({
    prompt,
    writeText: async (value) => {
      written = value
    },
    setPhase: (phase) => {
      phases.push(phase)
    },
    schedule: (reset, delayMs) => {
      assert.equal(delayMs, COPY_PROMPT_FEEDBACK_MS)
      assert.equal(COPY_PROMPT_FEEDBACK_MS, 2000)
      reset()
    },
  })

  assert.equal(written, prompt)
  assert.equal(result, "copied")
  assert.deepEqual(phases, ["copied", "idle"])
  assert.equal(copyPromptLabel("copied"), "copied")
  assert.equal(copyPromptLabel("idle"), "copy prompt")
})

test("a clipboard failure shows copy failed and does not claim the text was copied", async () => {
  const phases: string[] = []
  const result = await runCopyPrompt({
    prompt,
    writeText: async () => {
      throw new Error("denied")
    },
    setPhase: (phase) => {
      phases.push(phase)
    },
    schedule: (reset) => {
      reset()
    },
  })

  assert.equal(result, "failed")
  assert.deepEqual(phases, ["failed", "idle"])
  assert.equal(copyPromptLabel("failed"), "copy failed")
})

test("the copy button stacks every label in one grid cell", () => {
  const hero = readFileSync(
    new URL("../components/marketing/hero.tsx", import.meta.url),
    "utf8"
  )
  const button = hero.slice(
    hero.indexOf('aria-live="polite"'),
    hero.indexOf("read the docs")
  )
  assert.match(button, /inline-grid/)
  assert.match(button, /col-start-1 row-start-1/)
  assert.match(button, /invisible/)
  assert.match(button, /copyPromptLabel\(phase\)/)
  for (const phase of ["idle", "copied", "failed"] as const) {
    assert.match(button, new RegExp(`"${phase}"`))
    assert.equal(typeof copyPromptLabel(phase), "string")
  }
})

test("/llms.txt is text/plain and names every MCP tool", async () => {
  const clients = (await import(
    new URL("./mcp-clients.ts", import.meta.url).href
  )) as {
    llmsTxtResponse: (origin: string) => Response
  }
  const response = clients.llmsTxtResponse(origin)
  assert.equal(
    response.headers.get("content-type"),
    "text/plain; charset=utf-8"
  )
  const body = await response.text()
  assert.match(body, /https:\/\/kompyutah\.com\/mcp/)
  assert.match(body, /https:\/\/kompyutah\.com\/docs/)
  assert.match(body, /email code/)

  const route = readFileSync(
    new URL("../app/llms.txt/route.ts", import.meta.url),
    "utf8"
  )
  assert.match(route, /return llmsTxtResponse\(siteOrigin\(\)\)/)

  const source = readFileSync(
    new URL("../server/routes/mcp/index.ts", import.meta.url),
    "utf8"
  )
  const names = [...source.matchAll(/registerTool\(\s*"([^"]+)"/g)].map(
    (match) => match[1]
  )
  assert.ok(names.length >= 12)
  for (const name of names) {
    assert.match(body, new RegExp(`\\b${name}\\b`))
  }
})
