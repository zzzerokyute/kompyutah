import assert from "node:assert/strict"
import { posix } from "node:path"
import test from "node:test"

import { Sandbox } from "microsandbox"

import { createMicrosandboxRuntime } from "./microsandbox"

const runtime = createMicrosandboxRuntime({
  image: "desktop:local",
  memoryMib: 512,
  cpus: 1,
  vncHost: "127.0.0.1",
  vncBind: "127.0.0.1",
})

async function withGuestFiles(
  owners: Map<string, string>,
  run: () => Promise<void>
): Promise<void> {
  const originalGet = Sandbox.get
  Sandbox.get = (async () => ({
    status: async () => "running",
    config: async () => ({}),
    fs: () => ({
      exists: async (path: string) => owners.has(path),
      // The guest agent writes as root and keeps the owner of a file that exists.
      write: async (path: string) => {
        if (!owners.has(path)) owners.set(path, "root:root")
      },
    }),
    execWith: async (
      command: string,
      configure: (builder: unknown) => void
    ) => {
      let args: string[] = []
      let user = "agent"
      const builder = {
        args: (value: string[]) => {
          args = value
          return builder
        },
        user: (value: string) => {
          user = value
          return builder
        },
        envs: () => builder,
        timeoutMilliseconds: () => builder,
      }
      configure(builder)
      if (command !== "chown") {
        return { stdout: () => "up\n", stderr: () => "", code: 0 }
      }
      const [owner = "", , path = ""] = args
      if (user !== "root") {
        return { stdout: () => "", stderr: () => "not permitted", code: 1 }
      }
      const reference = owner.replace("--reference=", "")
      owners.set(
        path,
        reference === owner ? owner : (owners.get(reference) ?? "")
      )
      return { stdout: () => "", stderr: () => "", code: 0 }
    },
  })) as unknown as typeof Sandbox.get
  try {
    await run()
  } finally {
    Sandbox.get = originalGet
  }
}

for (const [name, path, before, after] of [
  [
    "a new file under the home belongs to agent",
    "/home/agent/workspace/new.txt",
    null,
    "agent:agent",
  ],
  [
    "a new file in a root-owned home directory belongs to agent",
    "/home/agent/locked/new.txt",
    null,
    "agent:agent",
  ],
  [
    "a new file outside the home takes its directory's owner",
    "/srv/app/new.txt",
    null,
    "www-data:www-data",
  ],
  [
    "a path that leaves the home takes its directory's owner",
    "/home/agent/../../etc/new.conf",
    null,
    "root:root",
  ],
  [
    "an existing file keeps its owner",
    "/home/agent/workspace/kept.txt",
    "www-data:www-data",
    "www-data:www-data",
  ],
] as const) {
  test(name, async () => {
    const owners = new Map([
      ["/home/agent/workspace", "agent:agent"],
      ["/home/agent/locked", "root:root"],
      ["/srv/app", "www-data:www-data"],
      ["/etc", "root:root"],
    ])
    if (before) owners.set(path, before)
    await withGuestFiles(owners, async () => {
      await runtime.writeFile("desk-1", path, "text")
    })
    assert.equal(owners.get(posix.normalize(path)), after)
  })
}
