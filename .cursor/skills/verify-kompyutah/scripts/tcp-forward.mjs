// Small TCP forwarder for machines with no socat.
//   node tcp-forward.mjs <listenHost>:<listenPort>=<targetHost>:<targetPort> [...]
// Used by stack.sh when Docker publishes its ports on loopback only and the app
// runs on another machine, and as a fallback to give a browser machine a loopback
// origin (secure context) for an app that runs elsewhere.
import net from "node:net"

const specs = process.argv.slice(2)
if (specs.length === 0) {
  console.error("usage: tcp-forward.mjs host:port=host:port [...]")
  process.exit(2)
}

function split(hostPort) {
  const at = hostPort.lastIndexOf(":")
  return { host: hostPort.slice(0, at), port: Number(hostPort.slice(at + 1)) }
}

for (const spec of specs) {
  const [from, to] = spec.split("=")
  const listen = split(from)
  const target = split(to)
  const server = net.createServer((client) => {
    const upstream = net.connect(target.port, target.host)
    client.pipe(upstream).pipe(client)
    const close = () => {
      client.destroy()
      upstream.destroy()
    }
    client.on("error", close)
    upstream.on("error", close)
  })
  server.on("error", (error) => {
    console.error(`forward ${spec}: ${error.message}`)
    process.exit(1)
  })
  server.listen(listen.port, listen.host, () => {
    console.log(JSON.stringify({ forward: spec }))
  })
}
