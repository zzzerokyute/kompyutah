import assert from "node:assert/strict"
import test from "node:test"

import {
  createEnvKeyProvider,
  createVaultTransitKeyProvider,
  decryptVaultSecret,
  encryptVaultSecret,
  generateMasterKeyBase64,
} from "./crypto"
import { matchesLoginWebsites, normalizeWebsiteHost } from "./domain-match"
import { redactSecrets } from "./redact"
import {
  checkWalletPolicy,
  deriveEvmAddress,
  generateEvmWallet,
  signOrSendWalletTransaction,
  signWalletMessage,
  signWalletTypedData,
} from "./wallet"

test("envelope crypto round-trip and AAD tampering rejection", async () => {
  const keyProvider = createEnvKeyProvider(generateMasterKeyBase64())
  const blob = await encryptVaultSecret({
    userId: "user-1",
    itemId: "item-1",
    kind: "env_secret",
    payload: { kind: "env_secret", value: "sk-super-secret-value" },
    keyProvider,
  })

  const decrypted = await decryptVaultSecret({
    userId: "user-1",
    itemId: "item-1",
    kind: "env_secret",
    blob,
    keyProvider,
  })
  assert.deepEqual(decrypted, {
    kind: "env_secret",
    value: "sk-super-secret-value",
  })

  await assert.rejects(() =>
    decryptVaultSecret({
      userId: "user-2",
      itemId: "item-1",
      kind: "env_secret",
      blob,
      keyProvider,
    })
  )

  await assert.rejects(() =>
    decryptVaultSecret({
      userId: "user-1",
      itemId: "item-1",
      kind: "login",
      blob,
      keyProvider,
    })
  )
})

test("createEnvKeyProvider rejects wrong key length", () => {
  assert.throws(() =>
    createEnvKeyProvider(Buffer.from("short").toString("base64"))
  )
})

test("VaultTransitKeyProvider wraps and unwraps DEK via HTTP", async () => {
  const calls: Array<{ url: string; token: string | null }> = []
  const provider = createVaultTransitKeyProvider({
    addr: "http://vault.internal:8200",
    token: "tok-test",
    keyName: "kompyutah-vault",
    fetchImpl: async (input, init) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      calls.push({ url, token: headers.get("X-Vault-Token") })
      const body = JSON.parse(String(init?.body)) as {
        plaintext?: string
        ciphertext?: string
      }
      if (url.includes("/encrypt/")) {
        return new Response(
          JSON.stringify({
            data: { ciphertext: `vault:v1:${body.plaintext}` },
          }),
          { status: 200 }
        )
      }
      return new Response(
        JSON.stringify({
          data: {
            plaintext: body.ciphertext?.replace(/^vault:v1:/, "") ?? "",
          },
        }),
        { status: 200 }
      )
    },
  })

  const blob = await encryptVaultSecret({
    userId: "u1",
    itemId: "i1",
    kind: "login",
    payload: { kind: "login", password: "correct horse battery staple" },
    keyProvider: provider,
  })
  assert.equal(blob.kekId, "transit:transit/kompyutah-vault")
  assert.ok(blob.wrappedDek.startsWith("vault:v1:"))

  const out = await decryptVaultSecret<{ kind: "login"; password: string }>({
    userId: "u1",
    itemId: "i1",
    kind: "login",
    blob,
    keyProvider: provider,
  })
  assert.equal(out.password, "correct horse battery staple")
  assert.equal(calls.length, 2)
  assert.equal(calls[0]?.token, "tok-test")
})

test("domain matching enforces HTTPS except localhost and exact hosts", () => {
  assert.equal(
    normalizeWebsiteHost("https://Coolify.Lalalai.XYZ/login?next=/"),
    "coolify.lalalai.xyz"
  )
  assert.throws(() => normalizeWebsiteHost("*.example.com"))

  assert.deepEqual(
    matchesLoginWebsites("https://www.example.com/signin", ["example.com"]),
    { ok: true, host: "www.example.com" }
  )
  assert.equal(
    matchesLoginWebsites("http://example.com/signin", ["example.com"]).ok,
    false
  )
  assert.equal(
    matchesLoginWebsites("http://localhost:3000/auth", ["localhost"]).ok,
    false
  )
  assert.equal(
    matchesLoginWebsites("http://localhost:3000/auth", ["localhost:3000"]).ok,
    true
  )
  assert.equal(
    matchesLoginWebsites("http://localhost/auth", ["localhost"]).ok,
    true
  )
  assert.equal(normalizeWebsiteHost("http://localhost:3000"), "localhost:3000")
  assert.equal(normalizeWebsiteHost("https://example.com:443"), "example.com")
  assert.equal(
    matchesLoginWebsites("https://evil.example.com/signin", ["example.com"]).ok,
    false
  )
})

test("redactSecrets strips raw, base64, and URL-encoded forms", () => {
  const secret = "sk_test_1234/abc+def="
  const b64 = Buffer.from(secret, "utf8").toString("base64")
  const enc = encodeURIComponent(secret)
  const text = `raw=${secret} b64=${b64} enc=${enc}`
  const redacted = redactSecrets(text, [{ name: "API_KEY", value: secret }])
  assert.equal(
    redacted,
    "raw=[REDACTED:API_KEY] b64=[REDACTED:API_KEY] enc=[REDACTED:API_KEY]"
  )
})

const REDACT_SECRET = "sk_test_1234/abc+def?ghi>jkl~mnopqrstuvwxyz=ABCDEFGHIJ"
const REDACT_LABEL = "[REDACTED:API_KEY]"

function redactKey(text: string, value = REDACT_SECRET): string {
  return redactSecrets(text, [{ name: "API_KEY", value }])
}

function wrap(text: string, width: number): string {
  return (text.match(new RegExp(`.{1,${width}}`, "g")) ?? []).join("\n")
}

function hexPairs(text: string): string[] {
  return Buffer.from(text, "utf8").toString("hex").match(/../g) ?? []
}

function chunk<T>(items: T[], size: number): T[][] {
  return items.length === 0
    ? []
    : [items.slice(0, size), ...chunk(items.slice(size), size)]
}

function dump(
  text: string,
  render: (bytes: string[], offset: number, ascii: string) => string
): string {
  return chunk(hexPairs(text), 16)
    .map((bytes, row) =>
      render(bytes, row * 16, text.slice(row * 16, row * 16 + 16))
    )
    .join("\n")
}

const offset = (value: number, radix: number, width: number) =>
  value.toString(radix).padStart(width, "0")

const xxd = (bytes: string[], at: number, ascii: string) =>
  `${offset(at, 16, 8)}: ${chunk(bytes, 2)
    .map((pair) => pair.join(""))
    .join(" ")
    .padEnd(39)}  ${ascii}`

const hexdumpC = (bytes: string[], at: number, ascii: string) =>
  `${offset(at, 16, 8)}  ${chunk(bytes, 8)
    .map((half) => half.join(" "))
    .join("  ")
    .padEnd(48)}  |${ascii}|`

const odBytes = (bytes: string[], at: number) =>
  `${offset(at, 8, 7)} ${bytes.join(" ")}`

const odWords = (bytes: string[], at: number) =>
  `${offset(at, 8, 7)} ${chunk(bytes, 2)
    .map(([low, high = "00"]) => `${high}${low}`)
    .join(" ")}`

test("redactSecrets covers base64 wrapped at 64 and 76 columns", () => {
  const long = REDACT_SECRET.repeat(4)
  const encoded = Buffer.from(long, "utf8").toString("base64")
  for (const width of [64, 76]) {
    assert.equal(
      redactKey(`a\n${wrap(encoded, width)}\nb`, long),
      `a\n${REDACT_LABEL}\nb`
    )
  }
  assert.equal(
    redactKey(JSON.stringify({ k: wrap(encoded, 76) }), long),
    `{"k":"${REDACT_LABEL}"}`
  )
})

test("redactSecrets covers base64 of the secret with a trailing newline", () => {
  for (const value of ["abcdefgh1", "abcdefgh12", "abcdefgh123"]) {
    const encoded = Buffer.from(`${value}\n`, "utf8").toString("base64")
    assert.equal(redactKey(`${encoded}\n`, value), `${REDACT_LABEL}\n`)
  }
})

test("redactSecrets covers all three base64 alignments inside a longer string", () => {
  for (const prefix of ["", "x", "xy", "Authorization: "]) {
    const encoded = Buffer.from(
      `${prefix}${REDACT_SECRET} tail of the message`,
      "utf8"
    ).toString("base64")
    const redacted = redactKey(encoded)
    assert.ok(redacted.includes(REDACT_LABEL), prefix)
    const around = redacted
      .split(REDACT_LABEL)
      .map((part) => Buffer.from(part, "base64").toString("latin1"))
      .join("")
    assert.equal(around.includes("sk_"), false)
    assert.equal(around.includes("HIJ"), false)
  }
})

test("redactSecrets covers base64url", () => {
  const encoded = Buffer.from(REDACT_SECRET, "utf8").toString("base64url")
  assert.match(encoded, /[-_]/)
  assert.equal(redactKey(`t=${encoded};`), `t=${REDACT_LABEL};`)
})

test("redactSecrets covers JSON and shell escaped forms", () => {
  const value = 'p"a\\ss/w$rd\né😀'
  const json = JSON.stringify({ k: value })
  const ascii = json.replace(
    /[^\x20-\x7e]/g,
    (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`
  )
  for (const text of [json, ascii, json.replaceAll("/", "\\/")]) {
    assert.equal(redactKey(text, value), `{"k":"${REDACT_LABEL}"}`, text)
  }
  assert.equal(
    redactKey('declare -x K="pa\\$\\"word"', 'pa$"word'),
    `declare -x K="${REDACT_LABEL}"`
  )
})

test("redactSecrets covers URL encoding whichever characters were encoded", () => {
  const value = "p&ss w/rd=1+2"
  for (const encoded of [
    "p%26ss%20w%2Frd%3D1%2B2",
    "p%26ss%20w%2frd%3d1%2b2",
    "p%26ss+w%2Frd%3D1%2B2",
    "p%26ss%20w/rd=1%2B2",
  ]) {
    assert.equal(redactKey(`q=${encoded}&x`, value), `q=${REDACT_LABEL}&x`)
  }
})

test("redactSecrets covers plain and separated hex", () => {
  const pairs = hexPairs(REDACT_SECRET)
  const lower = pairs.join("")
  for (const encoded of [
    lower,
    lower.toUpperCase(),
    wrap(lower, 60),
    pairs.join(":"),
    pairs.join(" "),
    chunk(pairs, 16)
      .map((row) => ` ${row.join(" ")}`)
      .join("\n")
      .trim(),
  ]) {
    assert.equal(redactKey(`<${encoded}>`), `<${REDACT_LABEL}>`, encoded)
  }
  assert.equal(
    redactKey(pairs.map((pair) => `0x${pair}`).join(", ")),
    `0x${REDACT_LABEL}`
  )
})

test("redactSecrets drops whole dump lines, with offset and text columns", () => {
  const rest = "\nafter"
  for (const render of [xxd, hexdumpC, odBytes, odWords]) {
    for (const prefix of ["", "k", "key=", "0123456789abcdefXYZ"]) {
      const lines = dump(`${prefix}${REDACT_SECRET}`, render)
      const redacted = redactKey(`${lines}${rest}`)
      assert.ok(redacted.endsWith(`${REDACT_LABEL}${rest}`), lines)
      assert.equal(redacted.split(REDACT_LABEL).length, 2, lines)
      assert.equal(redacted.includes("sk_"), false, lines)
      assert.equal(redacted.includes("HIJ"), false, lines)
    }
  }
})

test("redactSecrets ignores secrets under 4 bytes and limits 4 to 7 byte secrets to whole forms", () => {
  assert.equal(redactKey("abc 616263 YWJj", "abc"), "abc 616263 YWJj")

  const short = "1234"
  assert.equal(redactKey("pin 1234.", short), `pin ${REDACT_LABEL}.`)
  assert.equal(redactKey("MTIzNA==", short), REDACT_LABEL)
  assert.equal(redactKey("MTIzNAo=", short), REDACT_LABEL)
  assert.equal(redactKey("31323334", short), REDACT_LABEL)
  const rows = "31\n32\n33\n34\n35\n"
  assert.equal(redactKey(rows, short), rows)
})

test("redactSecrets leaves unrelated output alone and labels overlapping secrets once", () => {
  const clean =
    "total 8\n00000000: 6865 6c6c 6f0a  hello.\n100% done \\o/ aGVsbG8K é\n"
  assert.equal(redactKey(clean), clean)
  assert.equal(
    redactSecrets("x secret-value-long y secret-value z", [
      { name: "A", value: "secret-value" },
      { name: "B", value: "secret-value-long" },
    ]),
    "x [REDACTED:B] y [REDACTED:A] z"
  )
  assert.equal(redactKey("aaaaaaaaaaa", "aaaa"), REDACT_LABEL)
})

test("wallet generation, derivation, policy checks, and signing", async () => {
  const wallet = generateEvmWallet()
  assert.equal(deriveEvmAddress(wallet.privateKey), wallet.address)

  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(500),
      chainId: 4663,
      valueWei: BigInt(1000),
    }).ok,
    true
  )
  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(500),
      chainId: 1,
      valueWei: BigInt(100),
    }).ok,
    false
  )
  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(1500),
      chainId: 4663,
      valueWei: BigInt(600),
    }).ok,
    false
  )

  const msg = await signWalletMessage({
    privateKey: wallet.privateKey,
    message: "hello kompyutah",
  })
  assert.equal(msg.address, wallet.address)
  assert.ok(msg.signature.startsWith("0x"))

  const typed = await signWalletTypedData({
    privateKey: wallet.privateKey,
    domain: { name: "Test", version: "1", chainId: 4663 },
    types: { Mail: [{ name: "contents", type: "string" }] },
    primaryType: "Mail",
    message: { contents: "hi" },
  })
  assert.equal(typed.address, wallet.address)
  assert.ok(typed.signature.startsWith("0x"))

  const offlineTx = await signOrSendWalletTransaction({
    privateKey: wallet.privateKey,
    chainId: 4663,
    to: wallet.address,
    valueWei: "100",
    broadcast: false,
    nonce: 0,
    gas: "21000",
    maxFeePerGas: "1000000000",
    maxPriorityFeePerGas: "1000000",
  })
  assert.equal(offlineTx.from, wallet.address)
  assert.equal(offlineTx.txHash, null)
  assert.ok(offlineTx.signedTransaction.startsWith("0x"))
})
