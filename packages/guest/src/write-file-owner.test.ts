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
    execWith: async (
      command: string,
      configure: (builder: unknown) => void
    ) => {
      let args: string[] = []
      let user = ""
      const builder = {
        args: (value: string[]) => {
          args = value
          return builder
        },
        user: (value: string) => {
          user = value
          return builder
        },
        stdinBytes: () => builder,
        envs: () => builder,
        timeoutMilliseconds: () => builder,
      }
      configure(builder)
      if (command === "bash")
        return { stderr: () => "", stdout: () => "up", code: 0 }
      assert.equal(command, "/usr/bin/python3")
      assert.equal(user, "agent")
      const path = posix.normalize(args[3])
      const permitted =
        (owners.get(path) ?? owners.get(posix.dirname(path))) === "agent:agent"
      if (permitted) owners.set(path, "agent:agent")
      return { stdout: () => "", code: permitted ? 0 : 1 }
    },
  })) as unknown as typeof Sandbox.get
  try {
    await run()
  } finally {
    Sandbox.get = originalGet
  }
}

for (const path of [
  "/home/agent/workspace/new.txt",
  "/home/agent/locked/new.txt",
  "/srv/app/new.txt",
  "/home/agent/../../etc/new.conf",
  "/home/agent/workspace/kept.txt",
]) {
  test("file writes respect agent permissions at " + path, async () => {
    const owners = new Map([
      ["/home/agent/workspace", "agent:agent"],
      ["/home/agent/locked", "root:root"],
      ["/srv/app", "www-data:www-data"],
      ["/etc", "root:root"],
      ["/home/agent/workspace/kept.txt", "www-data:www-data"],
    ])
    const before = new Map(owners)
    await withGuestFiles(owners, async () => {
      const write = runtime.writeFile("desk-1", path, "text")
      if (path === "/home/agent/workspace/new.txt") {
        await write
        assert.equal(owners.get(path), "agent:agent")
      } else {
        await assert.rejects(write, /Desktop file operation failed/)
        assert.deepEqual(owners, before)
      }
    })
  })
}
