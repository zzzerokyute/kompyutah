import assert from "node:assert/strict"
import test from "node:test"

import { natsConnectOptions } from "./nats-connect"

test("a username with no password is the NATS token", () => {
  assert.deepEqual(natsConnectOptions("nats://s3cret@10.0.0.8:4222"), {
    servers: "nats://10.0.0.8:4222",
    token: "s3cret",
  })
})

test("a username and password stay user and pass", () => {
  assert.deepEqual(
    natsConnectOptions("nats://ada:hunter2@nats.internal:4222"),
    {
      servers: "nats://nats.internal:4222",
      user: "ada",
      pass: "hunter2",
    }
  )
})

test("a URL with no credentials is only the server", () => {
  assert.deepEqual(natsConnectOptions("nats://127.0.0.1:4222"), {
    servers: "nats://127.0.0.1:4222",
  })
})

test("credentials are percent-decoded and the server string has none", () => {
  const options = natsConnectOptions("nats://tok%2Fen:p%40ss@127.0.0.1:4222")
  assert.deepEqual(options, {
    servers: "nats://127.0.0.1:4222",
    user: "tok/en",
    pass: "p@ss",
  })
  assert.equal(JSON.stringify(options).includes("%"), false)
  assert.equal(JSON.stringify(options).includes("tok%2F"), false)
})

test("a missing or blank URL defaults to local NATS", () => {
  const previous = process.env.NATS_URL
  delete process.env.NATS_URL
  try {
    assert.deepEqual(natsConnectOptions(), {
      servers: "nats://127.0.0.1:4222",
    })
    assert.deepEqual(natsConnectOptions("   "), {
      servers: "nats://127.0.0.1:4222",
    })
  } finally {
    if (previous === undefined) delete process.env.NATS_URL
    else process.env.NATS_URL = previous
  }
})
