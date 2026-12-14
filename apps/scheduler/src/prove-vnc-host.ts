import { connect } from "node:net"

import { createLockClient } from "@kompyutah/db"

const hostId = process.env.HOST_ID ?? "local"

const client = createLockClient()
await client.connect()
const row = await client.query<{ vnc_host: string }>(
  "select vnc_host from host where id = $1",
  [hostId]
)
await client.end()
const vncHost = row.rows[0]?.vnc_host ?? ""
if (vncHost.length === 0) {
  throw new Error(`host ${hostId} has no vnc_host`)
}

await new Promise<void>((resolve, reject) => {
  const socket = connect(3010, vncHost)
  socket.once("connect", () => {
    socket.end()
    resolve()
  })
  socket.once("error", reject)
})

console.log(JSON.stringify({ vncHost, dialed: `${vncHost}:3010` }))
