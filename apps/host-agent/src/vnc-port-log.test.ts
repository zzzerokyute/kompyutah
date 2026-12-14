import assert from "node:assert/strict"
import test from "node:test"

import { vncPortInUseLog } from "./microsandbox"

test("a taken VNC port is logged with the desktop and the port", () => {
  const parsed = JSON.parse(vncPortInUseLog("desktop-a", 20000)) as {
    code: string
    desktopId: string
    vncPort: number
  }
  assert.deepEqual(parsed, {
    code: "MSB_VNC_PORT_IN_USE",
    desktopId: "desktop-a",
    vncPort: 20000,
  })
})
