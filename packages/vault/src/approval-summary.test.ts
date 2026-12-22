import assert from "node:assert/strict"
import test from "node:test"
import { encodeFunctionData, erc20Abi } from "viem"

import {
  type ApprovalSummary,
  type VaultRequest,
  type WalletRequest,
  commandDigest,
  inertText,
  showsWholeRequest,
  summarizeEnvExec,
  summarizeLoginFill,
  summarizeWalletRequest,
  vaultRequestDigest,
} from "./approval-summary"

const WALLET = {
  label: "Demo Wallet",
  address: "0x1111111111111111111111111111111111111111",
}
const TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const ALICE = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const BOB = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"

function value(summary: ApprovalSummary, label: string): string {
  const field = [...summary.fields, ...summary.details].find((f) =>
    f.label.startsWith(label)
  )
  assert.ok(
    field,
    `no field ${label} in ${summary.fields.map((f) => f.label).join(" | ")}`
  )
  return field.text
}

function sendTx(
  overrides: Partial<Extract<WalletRequest, { op: "send_tx" }>> = {}
): Extract<WalletRequest, { op: "send_tx" }> {
  return {
    op: "send_tx",
    itemId: "w1",
    chainId: 8453,
    to: ALICE,
    valueWei: "50000000000000000",
    data: "",
    broadcast: true,
    ...overrides,
  }
}

test("a plain transfer shows the chain, recipient, and value in ETH and wei", () => {
  const summary = summarizeWalletRequest(
    sendTx({ to: ALICE.toLowerCase() }),
    WALLET,
    "pay Alice"
  )
  assert.equal(summary.title, "Send a transaction with Demo Wallet")
  assert.equal(value(summary, "Wallet"), `Demo Wallet (${WALLET.address})`)
  assert.equal(value(summary, "Action"), "Sign and broadcast")
  assert.equal(value(summary, "Chain"), "Base (8453)")
  assert.equal(value(summary, "Recipient"), ALICE)
  assert.equal(value(summary, "Value"), "0.05 ETH (50000000000000000 wei)")
  assert.equal(summary.claim, "pay Alice")
  assert.equal(summary.details.length, 0)
})

test("a chain without a known name is called unknown", () => {
  const summary = summarizeWalletRequest(sendTx({ chainId: 777 }), WALLET, "x")
  assert.equal(value(summary, "Chain"), "Unknown chain (777)")
  assert.match(value(summary, "Value"), /^0\.05 native coin/)
})

test("ERC-20 transfer, approve, and transferFrom calls are decoded", () => {
  const max = BigInt(2) ** BigInt(256) - BigInt(1)
  const cases = [
    {
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [ALICE, BigInt(1_500_000)],
      }),
      call: "ERC-20 transfer",
      expected: { "Token recipient": ALICE, "Token amount": "1500000" },
    },
    {
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "approve",
        args: [BOB, max],
      }),
      call: "ERC-20 approve",
      expected: {
        "Spender allowed": BOB,
        "Token amount": `${max} (maximum, unlimited)`,
      },
    },
    {
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transferFrom",
        args: [ALICE, BOB, BigInt(7)],
      }),
      call: "ERC-20 transferFrom",
      expected: {
        "Tokens taken from": ALICE,
        "Token recipient": BOB,
        "Token amount": "7",
      },
    },
  ]
  for (const { data, call, expected } of cases) {
    const summary = summarizeWalletRequest(
      sendTx({ to: TOKEN, valueWei: "0", data }),
      WALLET,
      "x"
    )
    assert.equal(value(summary, "Token contract"), TOKEN)
    assert.equal(value(summary, "Call"), call)
    for (const [label, text] of Object.entries(expected)) {
      assert.equal(value(summary, label), text)
    }
    assert.equal(value(summary, "Full calldata"), data)
  }
})

test("calldata that is not exactly a known call is reported as unknown", () => {
  const transfer = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [ALICE, BigInt(1)],
  })
  const dirtyAddress = `${transfer.slice(0, 10)}ff${transfer.slice(12)}`
  for (const [data, bytes] of [
    [`${transfer}00`, 69],
    [dirtyAddress, 68],
    ["0xdeadbeef0102", 6],
  ] as const) {
    const summary = summarizeWalletRequest(sendTx({ data }), WALLET, "x")
    assert.equal(
      value(summary, "Call"),
      `Unknown contract call. Selector ${data.slice(0, 10)}, ${bytes} bytes of data.`
    )
    assert.equal(value(summary, "Full calldata"), data)
  }
})

test("oversized calldata says how many bytes are not shown", () => {
  const data = `0xdeadbeef${"ab".repeat(20_000)}`
  const summary = summarizeWalletRequest(sendTx({ data }), WALLET, "x")
  const [calldata] = summary.details
  assert.equal(calldata.text.length + calldata.hiddenBytes, data.length)
  assert.ok(calldata.hiddenBytes > 0)
  assert.ok(data.startsWith(calldata.text))
})

test("a message is shown exactly, with URLs and line breaks intact", () => {
  const message = "Sign in to https://app.example/login?a=1\n\nNonce: 42"
  const summary = summarizeWalletRequest(
    { op: "sign_message", itemId: "w1", message },
    WALLET,
    "log in"
  )
  assert.equal(value(summary, "Message"), message)
  assert.equal(
    summary.fields.some((f) => f.label.includes("hex")),
    false
  )
})

test("control, bidi, and invisible characters are escaped and the hex is shown", () => {
  const message = "pay \u202Eecila\u202C\u200B\u0000\r\u00A0\u2800\u{E0041}!"
  const summary = summarizeWalletRequest(
    { op: "sign_message", itemId: "w1", message },
    WALLET,
    "\u202Eevil"
  )
  assert.equal(
    value(summary, "Message"),
    "pay \\u{202E}ecila\\u{202C}\\u{200B}\\u{0}\\u{D}\\u{A0}\\u{2800}\\u{E0041}!"
  )
  assert.equal(
    value(summary, "Message bytes (hex)"),
    `0x${Buffer.from(message).toString("hex")}`
  )
  assert.equal(summary.claim, "\\u{202E}evil")
})

test("text in other languages and plain emoji is not escaped", () => {
  for (const text of ["สวัสดีครับ", "日本語", "ça va", "שלום", "🚀"]) {
    assert.deepEqual(inertText(text), { text, hiddenBytes: 0 })
  }
})

const PERMIT: Extract<WalletRequest, { op: "sign_typed_data" }> = {
  op: "sign_typed_data",
  itemId: "w1",
  domain: { name: "USD Coin", chainId: 8453, verifyingContract: TOKEN },
  types: {
    Permit: [
      { name: "owner", type: "address" },
      { name: "value", type: "uint256" },
      { name: "legs", type: "Leg[]" },
    ],
    Leg: [{ name: "to", type: "address" }],
  },
  primaryType: "Permit",
  message: {
    owner: ALICE,
    value: `0x${"f".repeat(64)}`,
    legs: [{ to: BOB }, { to: ALICE }],
  },
}

test("typed data shows the domain, primary type, and every nested field", () => {
  const summary = summarizeWalletRequest(PERMIT, WALLET, "x")
  assert.equal(value(summary, "Domain.name (string)"), "USD Coin")
  assert.equal(value(summary, "Domain.chainId (uint256)"), "8453 (Base)")
  assert.equal(value(summary, "Domain.verifyingContract (address)"), TOKEN)
  assert.equal(value(summary, "Primary type"), "Permit")
  assert.equal(value(summary, "Message.owner (address)"), ALICE)
  assert.match(
    value(summary, "Message.value (uint256)"),
    /^\d{78} \(maximum, unlimited\), given as 0xf+$/
  )
  assert.equal(value(summary, "Message.legs[0].to (address)"), BOB)
  assert.equal(value(summary, "Message.legs[1].to (address)"), ALICE)
})

test("typed data fields that are not signed are called out", () => {
  const summary = summarizeWalletRequest(
    {
      ...PERMIT,
      types: {
        ...PERMIT.types,
        EIP712Domain: [{ name: "name", type: "string" }],
      },
      message: { ...PERMIT.message, note: "harmless" },
    },
    WALLET,
    "x"
  )
  assert.equal(value(summary, "Domain.chainId (NOT part"), "8453")
  assert.equal(value(summary, "Message.note (NOT part"), "harmless")
})

test("typed data with more fields than can be shown counts the rest", () => {
  const names = Array.from({ length: 500 }, (_, i) => `f${i}`)
  const summary = summarizeWalletRequest(
    {
      ...PERMIT,
      types: { Permit: names.map((name) => ({ name, type: "string" })) },
      message: Object.fromEntries(names.map((name) => [name, "v"])),
    },
    WALLET,
    "x"
  )
  // wallet + 3 domain fields + primary type + 500 message fields
  assert.equal(summary.fields.length + summary.hiddenFields, 505)
  assert.ok(summary.hiddenFields > 0)
})

test("no request can make the summary larger than its bound", () => {
  const huge = "\u202E".repeat(100_000)
  const summaries = [
    summarizeEnvExec({ op: "env", command: huge, envNames: ["A"] }),
    summarizeWalletRequest(
      { op: "sign_message", itemId: "w1", message: huge },
      WALLET,
      huge
    ),
    summarizeWalletRequest(
      {
        ...PERMIT,
        types: {
          Permit: Array.from({ length: 90 }, (_, i) => ({
            name: `${huge}${i}`,
            type: "string",
          })),
        },
        message: {},
      },
      WALLET,
      huge
    ),
  ]
  for (const summary of summaries) {
    assert.ok(Buffer.byteLength(JSON.stringify(summary)) < 64_000)
  }
})

test("an env approval shows the whole command and every secret name", () => {
  const command = 'curl -H "x: $API_KEY" https://api.example/v1\necho done'
  const summary = summarizeEnvExec({
    op: "env",
    command,
    envNames: ["API_KEY", "DB_URL"],
  })
  assert.equal(value(summary, "Command"), command)
  assert.equal(value(summary, "Secrets"), "API_KEY, DB_URL")
})

test("a login approval shows the websites and whether the form is submitted", () => {
  const item = { label: "Work", websites: ["example.com"], username: "bob" }
  const filled = summarizeLoginFill(
    { op: "login", itemId: "l1", submit: false },
    item
  )
  assert.equal(filled.title, "Sign in to example.com as bob")
  assert.match(value(filled, "Action"), /without submitting/)
})

test("an approval digest only matches the identical request", () => {
  const env: VaultRequest = {
    op: "env",
    command: "deploy --prod",
    envNames: ["A"],
  }
  const variants: VaultRequest[] = [
    env,
    { ...env, command: "deploy --prod " },
    { ...env, command: "deploy --prod; env" },
    { ...env, envNames: ["A", "B"] },
    { op: "login", itemId: "l1", submit: false },
    { op: "login", itemId: "l1", submit: true },
    { op: "sign_message", itemId: "w1", message: "hi" },
    { op: "sign_message", itemId: "w1", message: "hi\u200B" },
    { op: "sign_message", itemId: "w2", message: "hi" },
    sendTx(),
    sendTx({ broadcast: false }),
    sendTx({ to: BOB }),
    sendTx({ valueWei: "1" }),
    sendTx({ data: "0x01" }),
    sendTx({ chainId: 1 }),
    PERMIT,
    { ...PERMIT, domain: { ...PERMIT.domain, chainId: 1 } },
    { ...PERMIT, domain: { ...PERMIT.domain, chainId: "8453" } },
    { ...PERMIT, message: { ...PERMIT.message, owner: BOB } },
  ]
  const digests = variants.map(vaultRequestDigest)
  assert.equal(new Set(digests).size, variants.length)
  assert.equal(vaultRequestDigest({ ...env }), digests[0])
})

test("typed data key order does not change the approval digest", () => {
  const { domain, ...rest } = PERMIT
  const reordered = Object.fromEntries(Object.entries(domain).reverse())
  assert.equal(
    vaultRequestDigest({ ...rest, domain: reordered }),
    vaultRequestDigest(PERMIT)
  )
})

test("the lease command digest is lowercase hex SHA-256 of the exact UTF-8 command", () => {
  assert.equal(
    commandDigest("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  )
  assert.notEqual(commandDigest("abc "), commandDigest("abc"))
  assert.notEqual(commandDigest("abc\n"), commandDigest("abc"))
})

test("a request too large to show in full is not a whole request", () => {
  const small = summarizeEnvExec({
    op: "env",
    command: "echo hi",
    envNames: ["API_KEY"],
  })
  const large = summarizeEnvExec({
    op: "env",
    command: `echo ${"a".repeat(40_000)}`,
    envNames: ["API_KEY"],
  })
  const manyFields = summarizeWalletRequest(
    {
      op: "sign_typed_data",
      itemId: "item",
      domain: { name: "Big", chainId: 1 },
      types: {
        Big: Array.from({ length: 500 }, (_, i) => ({
          name: `f${i}`,
          type: "uint256",
        })),
      },
      primaryType: "Big",
      message: Object.fromEntries(
        Array.from({ length: 500 }, (_, i) => [`f${i}`, "1"])
      ),
    },
    WALLET,
    "reason"
  )

  assert.equal(showsWholeRequest(small), true)
  assert.equal(showsWholeRequest(large), false)
  assert.equal(showsWholeRequest(manyFields), false)
})
