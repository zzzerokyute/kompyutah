import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { readFileSync } from "node:fs"
import test from "node:test"
import ts from "typescript"
import * as elysia from "elysia"
import * as mcp from "@better-auth/mcp"
import type { RealtimeDeps } from "../../realtime/src/serve"
import { decideTeammateDesktopAccess } from "../../../packages/desktop/src/teammate-access"
import { decideVncProxy } from "../../../packages/desktop/src/gate"

// Load the actual entrypoints without booting Postgres, NATS or a VM.
// Each test process has its own module bindings and fixtures.
const bindings: Record<string, unknown> = { elysia, "@better-auth/mcp": mcp }
async function load(path: string, expose = "") {
  const source = readFileSync(new URL(path, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source + "\n" + expose, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  })
  const exports: Record<string, unknown> = {}
  const run = new Function(
    "require",
    "exports",
    "return (async () => {" + outputText + "})()"
  )
  await run((id: string) => bindings[id] ?? {}, exports)
  return exports
}

type Row = Record<string, unknown>
type Filter = (row: Row) => boolean
const desktop = { id: "id", userId: "userId" }
const desktopSnapshot = { id: "id", userId: "userId" }
const member = { userId: "userId", organizationId: "organizationId" }
const owner = {
  id: "desk",
  userId: "owner",
  sandboxId: "vm",
  vncHost: "127.0.0.1",
  vncPort: 20001,
  status: "running",
  sharedWithOrg: true,
}
const rows = new Map<object, Row[]>([
  [
    desktop,
    [owner, { ...owner, id: "other", userId: "peer", sandboxId: "peer-vm" }],
  ],
  [desktopSnapshot, [{ id: "snap", userId: "owner", desktopId: "desk" }]],
  [
    member,
    ["owner", "peer", "admin"].map((userId) => ({
      userId,
      organizationId: "org",
      role: userId === "peer" ? "member" : "admin",
    })),
  ],
])
const db = {
  select: () => ({
    from(table: object) {
      return {
        leftJoin() {
          return this
        },
        where(predicate: Filter) {
          return {
            limit: (n: number) =>
              (rows.get(table) ?? []).filter(predicate).slice(0, n),
          }
        },
      }
    },
  }),
  update(table: object) {
    assert.equal(table, desktop)
    return {
      set: (patch: Row) => ({
        where: (predicate: Filter) => ({
          returning() {
            assert.ok(predicate(owner))
            assert.equal(patch.takeoverByUserId, "admin")
            throw takeoverWrite
          },
        }),
      }),
    }
  },
}
const takeoverWrite = new Error("reached authorized takeover write")
const baseURL = "https://auth.invalid"
const resource = "https://app.invalid/mcp"
const sessions = new Map(
  ["peer", "admin", "outsider", "expired"].map((id) => [
    id,
    {
      user: { id },
      session: {
        activeOrganizationId: "org",
        expiresAt: id === "expired" ? 0 : Infinity,
      },
    },
  ])
)
const auth = {
  $context: { baseURL, getPlugin: () => undefined },
  api: {
    getSession: ({ headers }: { headers: Headers }) => {
      const session = sessions.get(headers.get("cookie")?.slice(4) ?? "")
      return session && session.session.expiresAt > Date.now() ? session : null
    },
  },
}
const server = {
  decideTeammateDesktopAccess,
  resolveOrgEntitlement: () => ({ sharedTakeoverEnabled: true }),
  resolveUserEntitlements: () => ({ limits: { dailyMcpCallsLimit: null } }),
}
Object.assign(bindings, {
  "drizzle-orm": {
    eq: (key: string, value: unknown) => (row: Row) => row[key] === value,
    and:
      (...filters: Filter[]) =>
      (row: Row) =>
        filters.every((f) => f(row)),
  },
  "@kompyutah/db/schema": {
    desktop,
    desktopSnapshot,
    member,
    user: { id: "id" },
    host: {},
  },
  "@kompyutah/db": { db },
  "@/server/db": { db },
  "@kompyutah/auth": { auth },
  "@/server/auth": { auth, mcpResourceUrl: resource },
  "@/server/lib/desktop-runtime": {
    getDesktopRuntime: () => ({ isConfigured: () => true }),
  },
  "@kompyutah/desktop/server": server,
  "./teammate-access": { decideTeammateDesktopAccess },
  "./gate": { decideVncProxy },
})
bindings["./stream"] = await load("../../../packages/desktop/src/stream.ts")
Object.assign(
  server,
  bindings["./stream"],
  await load("../../../packages/desktop/src/access.ts")
)
let realtime: RealtimeDeps
Object.assign(bindings, {
  "@kompyutah/desktop": {
    realtimeListenPort: () => 0,
    realtimePublicOrigin: () => "http://localhost",
  },
  "@kompyutah/observability": {
    bootObservability: () => ({ logger: { info() {} } }),
  },
  "./vnc-mode": { readRealtimeVnc: () => "fake" },
  "./serve": {
    startRealtime: (deps: RealtimeDeps) => {
      realtime = deps
      return { port: 0 }
    },
  },
})
await load("../../realtime/src/run.ts")
bindings["./model"] = await load("./routes/desktop/model.ts")
bindings["./service"] = await load("./routes/desktop/service.ts")
bindings["@/server/lib/require-auth"] = await load("./lib/require-auth.ts")
const { desktopRoutes } = (await load(
  "./routes/desktop/index.ts"
)) as typeof import("./routes/desktop/index")
const headersFor = (id: string) =>
  new Headers(id ? { cookie: "sid=" + id } : {})
function request(path: string, id: string) {
  const headers = headersFor(id)
  const takeover = path.endsWith("takeover")
  if (takeover) headers.set("content-type", "application/json")
  return desktopRoutes.handle(
    new Request("http://localhost/desktop/" + path, {
      method: path === "snapshots/snap" ? "DELETE" : "POST",
      headers,
      body: takeover ? JSON.stringify({ active: true }) : undefined,
    })
  )
}
for (const path of [
  "takeover",
  "team/owner/takeover",
  "snapshots/snap",
  "snapshots/snap/restore",
]) {
  for (const id of ["", "expired"])
    test(path + " rejects " + (id || "missing") + " session", async () => {
      assert.equal((await request(path, id)).status, 401)
    })
}
for (const id of ["outsider", "peer", "admin"]) {
  for (const path of ["snapshots/snap", "snapshots/snap/restore"])
    test(path + " remains owner-only for " + id, async () => {
      const response = await request(path, id)
      assert.equal(response.status, 404)
      assert.equal((await response.json()).code, "SNAPSHOT_NOT_FOUND")
    })
}
for (const id of ["outsider", "peer"])
  test("team takeover rejects " + id, async () => {
    assert.equal((await request("team/owner/takeover", id)).status, 403)
  })
test("team takeover respects sharing even for admins", async () => {
  const { setTeamMemberTakeover } = bindings[
    "./service"
  ] as typeof import("./routes/desktop/service")
  owner.sharedWithOrg = false
  try {
    const response = await request("team/owner/takeover", "admin")
    assert.equal(response.status, 403)
    assert.equal((await response.json()).code, "DESKTOP_PRIVATE")
  } finally {
    owner.sharedWithOrg = true
  }
  await assert.rejects(
    setTeamMemberTakeover("admin", "org", "owner", true),
    takeoverWrite
  )
})
for (const surface of ["realtime", "VNC"]) {
  const check = (id: string) =>
    surface === "VNC"
      ? realtime.authorizeVnc("desk", headersFor(id))
      : realtime.authorizeEvents({
          headers: headersFor(id),
          desktopId: "desk",
          organizationId: undefined,
        })
  for (const id of ["", "expired", "outsider"])
    test(surface + " rejects " + (id || "missing"), async () => {
      const result = await check(id)
      assert.equal(result.ok, false)
      assert.equal(result.status, id === "outsider" ? 403 : 401)
    })
  test(
    surface + " requires sharing and grants read-only access to teammates",
    async () => {
      owner.sharedWithOrg = false
      try {
        const denied = await check("peer")
        assert.equal(denied.ok, false)
        assert.equal(denied.code, "DESKTOP_PRIVATE")
      } finally {
        owner.sharedWithOrg = true
      }
      const allowed = await check("peer")
      assert.equal(allowed.ok, true)
      if ("inputControl" in allowed) assert.equal(allowed.inputControl, false)
      else assert.equal(allowed.readOnly, true)
    }
  )
}

// Use Better Auth's real token verifier and an in-process test issuer.
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
})
const jwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "fixture",
  alg: "RS256",
}
Object.assign(auth.$context, {
  adapter: {},
  getPlugin: (id: string) =>
    id === "jwt"
      ? {
          endpoints: { getJwks: async () => ({ keys: [jwk] }) },
        }
      : undefined,
})
function bearer(sub: string, lifetime: number) {
  const encode = (data: unknown) =>
    Buffer.from(JSON.stringify(data)).toString("base64url")
  const body =
    encode({ alg: "RS256", kid: "fixture" }) +
    "." +
    encode({
      iss: baseURL,
      aud: resource,
      azp: "fixture",
      sub,
      exp: Math.floor(Date.now() / 1000) + lifetime,
    })
  return (
    "Bearer " +
    body +
    "." +
    sign("sha256", Buffer.from(body), privateKey).toString("base64url")
  )
}
// Stop at target selection instead of executing a desktop command.
bindings["@modelcontextprotocol/server"] = {
  createMcpHandler: () => ({
    fetch: async (
      _: Request,
      ctx: { authInfo: { extra: { userId: string } } }
    ) =>
      Response.json(
        await target(
          ctx.authInfo.extra.userId,
          "desktop_status",
          "status",
          false
        )
      ),
  }),
}
const { handleMcpRequest, resolveTargetDesktop: target } = (await load(
  "./routes/mcp/index.ts",
  "export { resolveTargetDesktop }"
)) as {
  handleMcpRequest: (request: Request) => Promise<Response>
  resolveTargetDesktop: (
    id: string,
    tool: string,
    summary: string,
    write: boolean
  ) => Promise<unknown>
}
function mcpRequest(authorization?: string) {
  return handleMcpRequest(
    new Request(resource + "?userId=owner&organizationId=org", {
      headers: authorization ? { authorization } : {},
    })
  )
}
test("MCP rejects missing credentials", async () =>
  assert.equal((await mcpRequest()).status, 401))
test("MCP rejects a signed expired access token", async () =>
  assert.equal((await mcpRequest(bearer("peer", -3600))).status, 401))
test("MCP rejects a signed token without a subject", async () =>
  assert.equal((await mcpRequest(bearer("", 3600))).status, 401))
for (const shared of [false, true])
  test(
    "MCP selects the token subject's desktop despite a foreign userId, shared=" +
      shared,
    async () => {
      owner.sharedWithOrg = shared
      try {
        const response = await mcpRequest(bearer("peer", 3600))
        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), {
          ok: true,
          desktopId: "other",
          sandboxId: "peer-vm",
        })
      } finally {
        owner.sharedWithOrg = true
      }
    }
  )
