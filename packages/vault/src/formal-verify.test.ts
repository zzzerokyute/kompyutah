import assert from "node:assert/strict"
import test from "node:test"

import { type HelpKind, canSettleHelp } from "../../desktop/src/human-help"
import {
  type VaultApprovalRow,
  canConsumeVaultApproval,
  vaultApprovalConsume,
} from "./approval"
import {
  createEnvKeyProvider,
  decryptVaultSecret,
  encryptVaultSecret,
  generateMasterKeyBase64,
} from "./crypto"
import { matchesLoginWebsites } from "./domain-match"
import { createLeaseStore } from "./leases"
import { redactSecrets } from "./redact"
import {
  SPEND_PREDECESSOR,
  type SettledSpendStatus,
  type SpendStatus,
  UNCOUNTED_SPEND_STATUS,
  walletNeedsApproval,
  walletSendHash,
} from "./spend"
import type { VaultAccessPolicy } from "./types"
import { checkWalletPolicy } from "./wallet"

test("formal BFS model: single-use lease store invariants (I1-I4)", () => {
  type LeaseMeta = {
    desktopId: "d1" | "d2"
    expiresAtMs: number
    redeemedCount: number
    slotActive: boolean
  }
  type TraceAction =
    | { type: "issue"; desktopId: "d1" | "d2" }
    | { type: "redeem"; slot: 0 | 1; desktopId: "d1" | "d2" }
    | { type: "tick"; deltaMs: 5000 | 15000 }

  type AbstractState = {
    nowMs: number
    slots: [LeaseMeta | null, LeaseMeta | null]
    trace: TraceAction[]
  }

  function stateKey(s: AbstractState): string {
    return `${s.nowMs}|${s.slots
      .map((m) =>
        m
          ? `${m.desktopId}:${m.expiresAtMs}:${m.redeemedCount}:${m.slotActive ? 1 : 0}`
          : "_"
      )
      .join(",")}`
  }

  function replayTrace(trace: readonly TraceAction[]): {
    redeemedCounts: [number, number]
    lastRedeemResult: boolean | null
  } {
    let clock = 0
    const store = createLeaseStore({ ttlMs: 15_000, now: () => clock })
    const leaseIds: [string | null, string | null] = [null, null]
    const owners: [string | null, string | null] = [null, null]
    const expires: [number, number] = [0, 0]
    const redeemedCounts: [number, number] = [0, 0]
    let lastRedeemResult: boolean | null = null

    for (const action of trace) {
      if (action.type === "tick") {
        clock += action.deltaMs
        continue
      }
      if (action.type === "issue") {
        const slot: 0 | 1 = leaseIds[0] === null ? 0 : 1
        if (leaseIds[slot] !== null) continue
        const issued = store.issue({
          purpose: "env",
          userId: "u1",
          desktopId: action.desktopId,
          itemIds: [`item-${slot}`],
          envNames: ["API_KEY"],
          secrets: { API_KEY: "secret-value-1234" },
        })
        leaseIds[slot] = issued.leaseId
        owners[slot] = action.desktopId
        expires[slot] = clock + 15_000
        continue
      }
      const id = leaseIds[action.slot]
      if (!id) {
        lastRedeemResult = false
        continue
      }
      const hadOwner = owners[action.slot]
      const exp = expires[action.slot]
      const result = store.redeem(id, action.desktopId)
      const ok = result !== null
      lastRedeemResult = ok

      if (ok) {
        redeemedCounts[action.slot] += 1
        // I1: No lease is ever redeemed more than once.
        assert.ok(
          redeemedCounts[action.slot] <= 1,
          `I1 violated: slot ${action.slot} redeemed ${redeemedCounts[action.slot]} times`
        )
        // I2: redeem succeeds only when desktopId matches the lease owner.
        assert.equal(
          action.desktopId,
          hadOwner,
          `I2 violated: wrong desktop ${action.desktopId} redeemed lease owned by ${hadOwner}`
        )
        // I3: expired lease never redeems.
        assert.ok(
          clock < exp,
          `I3 violated: expired lease redeemed at ${clock} >= ${exp}`
        )
      }
    }
    return { redeemedCounts, lastRedeemResult }
  }

  const start: AbstractState = { nowMs: 0, slots: [null, null], trace: [] }
  const queue: AbstractState[] = [start]
  const visited = new Set<string>([stateKey(start)])
  let transitionsChecked = 0
  const MAX_NOW = 30_000

  while (queue.length > 0) {
    const state = queue.shift()!
    const candidates: TraceAction[] = []

    const emptySlot: 0 | 1 | -1 =
      state.slots[0] === null ? 0 : state.slots[1] === null ? 1 : -1
    if (emptySlot >= 0 && state.nowMs < MAX_NOW) {
      candidates.push({ type: "issue", desktopId: "d1" })
      candidates.push({ type: "issue", desktopId: "d2" })
    }
    for (const slot of [0, 1] as const) {
      if (state.slots[slot] !== null) {
        candidates.push({ type: "redeem", slot, desktopId: "d1" })
        candidates.push({ type: "redeem", slot, desktopId: "d2" })
      }
    }
    if (state.nowMs + 5_000 <= MAX_NOW) {
      candidates.push({ type: "tick", deltaMs: 5000 })
    }
    if (state.nowMs + 15_000 <= MAX_NOW) {
      candidates.push({ type: "tick", deltaMs: 15000 })
    }

    for (const action of candidates) {
      transitionsChecked += 1
      const nextTrace = [...state.trace, action]
      const replayed = replayTrace(nextTrace)
      const nextSlots: [LeaseMeta | null, LeaseMeta | null] = [
        state.slots[0] ? { ...state.slots[0] } : null,
        state.slots[1] ? { ...state.slots[1] } : null,
      ]
      let nextNow = state.nowMs

      if (action.type === "tick") {
        nextNow += action.deltaMs
      } else if (
        action.type === "issue" &&
        (emptySlot === 0 || emptySlot === 1)
      ) {
        nextSlots[emptySlot] = {
          desktopId: action.desktopId,
          expiresAtMs: state.nowMs + 15_000,
          redeemedCount: 0,
          slotActive: true,
        }
      } else if (action.type === "redeem") {
        const meta = nextSlots[action.slot]
        if (meta) {
          const shouldSucceed =
            meta.slotActive &&
            state.nowMs < meta.expiresAtMs &&
            action.desktopId === meta.desktopId
          // I4: unredeemed, unexpired lease with matching desktopId always succeeds.
          assert.equal(
            replayed.lastRedeemResult,
            shouldSucceed,
            `I4 violated on trace ${JSON.stringify(nextTrace)}`
          )
          meta.slotActive = false
          if (replayed.lastRedeemResult) meta.redeemedCount += 1
        }
      }

      if (nextTrace.length <= 5) {
        const next: AbstractState = {
          nowMs: nextNow,
          slots: nextSlots,
          trace: nextTrace,
        }
        const key = stateKey(next)
        if (!visited.has(key)) {
          visited.add(key)
          queue.push(next)
        }
      }
    }
  }

  console.log(
    JSON.stringify({
      model: "lease_fsm",
      statesExplored: visited.size,
      transitionsChecked,
      counterexamples: 0,
    })
  )
  assert.ok(visited.size > 50)
})

test("formal BFS model: digest-bound single-use vault_approval state machine (I5-I7)", () => {
  type State = { nowMin: number; row: VaultApprovalRow; consumedCount: number }
  type Action =
    | { type: "settle"; outcome: "done" | "declined"; actorIsOwner: boolean }
    | { type: "tick"; minutes: number }
    | { type: "consume"; requestId: string; userId: string; digest: string }

  const MAX_MIN = 25
  const at = (minutes: number) => new Date(minutes * 60_000)

  // settle mirrors settleHelpRow. consume runs the rule object itself.
  // human-help-db.live.test.ts proves both SQL statements on Postgres.
  function step(s: State, a: Action): State {
    if (a.type === "tick") return { ...s, nowMin: s.nowMin + a.minutes }
    if (a.type === "settle") {
      const allowed =
        s.row.status === "pending" &&
        canSettleHelp({ ...a, kind: s.row.kind as HelpKind }) &&
        (a.outcome === "declined" ||
          s.row.kind !== "vault_approval" ||
          s.row.approval !== null)
      if (!allowed) return s
      return {
        ...s,
        row: {
          ...s.row,
          status: a.outcome === "done" ? "resolved" : "declined",
          updatedAt: at(s.nowMin),
        },
      }
    }
    const rule = vaultApprovalConsume({ ...a, now: at(s.nowMin) })
    if (!canConsumeVaultApproval(s.row, rule)) return s
    return {
      ...s,
      row: { ...s.row, ...rule.set, updatedAt: at(s.nowMin) },
      consumedCount: s.consumedCount + 1,
    }
  }

  const actions: Action[] = [
    { type: "tick", minutes: 1 },
    { type: "tick", minutes: 5 },
  ]
  for (const actorIsOwner of [true, false]) {
    actions.push({ type: "settle", outcome: "done", actorIsOwner })
    actions.push({ type: "settle", outcome: "declined", actorIsOwner })
  }
  for (const requestId of ["r1", "r2"]) {
    for (const userId of ["u1", "u2"]) {
      for (const digest of ["dA", "dB"]) {
        actions.push({ type: "consume", requestId, userId, digest })
      }
    }
  }

  const visited = new Set<string>()
  const queue: State[] = []
  let transitionsChecked = 0
  const consumedAges = new Set<number>()
  const visit = (s: State) => {
    const { kind, status, approval, updatedAt } = s.row
    const key = [
      s.nowMin,
      kind,
      status,
      approval === null,
      updatedAt.getTime(),
      s.consumedCount,
    ].join("|")
    if (visited.has(key)) return
    visited.add(key)
    queue.push(s)
  }
  for (const kind of ["vault_approval", "2fa"]) {
    for (const approval of [{ title: "Sign" }, null]) {
      visit({
        nowMin: 0,
        row: {
          id: "r1",
          userId: "u1",
          kind,
          status: "pending",
          tabKey: "dA",
          approval,
          updatedAt: at(0),
        },
        consumedCount: 0,
      })
    }
  }

  while (queue.length > 0) {
    const s = queue.shift()!
    for (const a of actions) {
      if (a.type === "tick" && s.nowMin + a.minutes > MAX_MIN) continue
      transitionsChecked += 1
      const next = step(s, a)
      if (a.type === "settle" && next !== s && a.outcome === "done") {
        // I5: Only the owner grants a vault approval, and only with a payload to read.
        assert.ok(
          s.row.kind !== "vault_approval" ||
            (a.actorIsOwner && s.row.approval !== null),
          "I5 violated"
        )
      }
      if (a.type === "consume" && next !== s) {
        const age = s.nowMin - s.row.updatedAt.getTime() / 60_000
        consumedAges.add(age)
        // I6: Consumed once, only after a grant, within 10 minutes of it.
        assert.equal(s.row.status, "resolved", "I6 status violated")
        assert.equal(next.consumedCount, 1, "I6 single use violated")
        assert.ok(age <= 10, `I6 lifetime violated at ${age} minutes`)
        // I7: Bound to one vault approval, its payload, user, and exact digest.
        assert.equal(s.row.kind, "vault_approval", "I7 kind violated")
        assert.notEqual(s.row.approval, null, "I7 payload violated")
        assert.equal(a.requestId, s.row.id, "I7 id violated")
        assert.equal(a.userId, s.row.userId, "I7 userId violated")
        assert.equal(a.digest, s.row.tabKey, "I7 digest violated")
      }
      visit(next)
    }
  }

  console.log(
    JSON.stringify({
      model: "approval_fsm",
      statesExplored: visited.size,
      transitionsChecked,
      counterexamples: 0,
    })
  )
  assert.ok(consumedAges.has(0) && consumedAges.has(10), "valid grants consume")
})

test("formal BFS model: wallet spend ledger, idempotency keys, and auto-sign rule (I8-I13)", () => {
  type Entry = {
    hour: number
    amount: number
    status: SpendStatus
    leftVault: boolean
  }
  // The index of an entry is its idempotency key.
  type State = { hour: number; log: Entry[] }
  type Send = {
    chainId: number
    amount: number
    data: string
    accessPolicy: VaultAccessPolicy
    approved: boolean
  }

  const SENDS: Send[] = []
  for (const chainId of [4663, 1]) {
    for (const amount of [0, 1, 2, 3]) {
      for (const data of ["0x", "0xa9059cbb"]) {
        for (const accessPolicy of ["auto", "approve"] as const) {
          for (const approved of [false, true]) {
            SENDS.push({ chainId, amount, data, accessPolicy, approved })
          }
        }
      }
    }
  }
  const MAX_HOUR = 32
  const MAX_KEYS = 3
  const ALLOWED_CHAINS = [4663]
  const MAX_TX = BigInt(2)
  const DAILY_LIMIT = BigInt(3)

  function sum24h(s: State, include: (entry: Entry) => boolean): bigint {
    let sum = BigInt(0)
    for (const entry of s.log) {
      if (entry.hour >= s.hour - 24 && include(entry)) {
        sum += BigInt(entry.amount)
      }
    }
    return sum
  }
  const counted = (entry: Entry) => entry.status !== UNCOUNTED_SPEND_STATUS

  function stateKey(s: State): string {
    const entries = s.log.map((e) =>
      e.hour >= s.hour - 24 ? `${e.hour}:${e.amount}:${e.status}` : "old"
    )
    return `${s.hour}|${entries.join(",")}`
  }

  const queue: State[] = []
  const visited = new Set<string>()
  let transitionsChecked = 0
  let boundaryAllowedSeen = false

  function visit(s: State) {
    // I10: Value that left the vault in any 24h window never exceeds the cap.
    assert.ok(
      sum24h(s, (e) => e.leftVault) <= DAILY_LIMIT,
      `I10 violated in ${stateKey(s)}`
    )
    // I11: Budget is freed only for a send that never left the vault.
    assert.ok(
      s.log.every((e) => counted(e) || !e.leftVault),
      `I11 violated in ${stateKey(s)}`
    )
    const key = stateKey(s)
    if (visited.has(key)) return
    visited.add(key)
    queue.push(s)
  }

  function reserve(s: State, key: number, send: Send): State {
    if (key < s.log.length) return s
    const spent = sum24h(s, counted)
    const verdict = checkWalletPolicy({
      allowedChains: ALLOWED_CHAINS,
      maxTxValueWei: MAX_TX.toString(),
      dailySpendLimitWei: DAILY_LIMIT.toString(),
      spentLast24hWei: spent,
      chainId: send.chainId,
      valueWei: BigInt(send.amount),
    })
    const needsApproval =
      !send.approved &&
      walletNeedsApproval(send.accessPolicy, {
        kind: "transaction",
        data: send.data,
      })
    if (!verdict.ok || needsApproval) return s
    // I8: Only allowed chain accepted.
    assert.equal(send.chainId, 4663, "I8 violated")
    // I9: Per-tx cap enforced.
    assert.ok(BigInt(send.amount) <= MAX_TX, "I9 violated")
    // I12: Without approval, only an auto wallet's plain native transfer passes.
    assert.ok(
      send.approved || (send.accessPolicy === "auto" && send.data === "0x"),
      "I12 violated"
    )
    if (spent === BigInt(1) && send.amount === 2) boundaryAllowedSeen = true
    const entry: Entry = {
      hour: s.hour,
      amount: send.amount,
      status: "reserved",
      leftVault: false,
    }
    return { ...s, log: [...s.log, entry] }
  }

  visit({ hour: 0, log: [] })
  while (queue.length > 0) {
    const s = queue.shift()!

    for (const key of s.log.keys()) {
      transitionsChecked += 1
      // I13: A used idempotency key never changes the ledger.
      assert.equal(reserve(s, key, SENDS[0]), s, "I13 violated")
    }
    if (s.log.length < MAX_KEYS) {
      for (const send of SENDS) {
        transitionsChecked += 1
        visit(reserve(s, s.log.length, send))
      }
    }

    for (const [index, entry] of s.log.entries()) {
      for (const [status, from] of Object.entries(SPEND_PREDECESSOR) as Array<
        [SettledSpendStatus, SpendStatus]
      >) {
        transitionsChecked += 1
        if (entry.status !== from) continue
        visit({
          ...s,
          log: s.log.with(index, {
            ...entry,
            status,
            leftVault: entry.leftVault || status !== "failed",
          }),
        })
      }
    }

    if (s.hour + 8 <= MAX_HOUR) {
      transitionsChecked += 1
      visit({ ...s, hour: s.hour + 8 })
    }
  }

  assert.equal(
    boundaryAllowedSeen,
    true,
    "exact boundary spend must be allowed"
  )
  console.log(
    JSON.stringify({
      model: "wallet_spend_fsm",
      statesExplored: visited.size,
      transitionsChecked,
      counterexamples: 0,
    })
  )
})

test("formal adversarial matrices: domain isolation, envelope AAD tampering, and output redaction", async () => {
  const allowed = ["example.com", "app.example.com", "localhost"]
  const cases: Array<[string, boolean]> = [
    ["https://example.com/login", true],
    ["https://www.example.com/login", true],
    ["https://app.example.com/signin", true],
    ["https://EXAMPLE.COM/login", true],
    ["http://localhost:3000/auth", true],
    ["http://example.com/login", false],
    ["http://app.example.com/login", false],
    ["https://evil.example.com/login", false],
    ["https://example.com.evil.com/login", false],
    ["https://notexample.com/login", false],
    ["https://example.com@evil.com/login", false],
    ["https://www.app.example.com/login", true],
    ["https://sub.app.example.com/login", false],
    ["ftp://example.com/login", false],
    ["javascript:alert(1)", false],
    ["data:text/html,<h1>login</h1>", false],
    ["http://127.0.0.1:8080/login", false],
    ["not-a-url", false],
  ]
  for (const [url, expected] of cases) {
    assert.equal(
      matchesLoginWebsites(url, allowed).ok,
      expected,
      `domain matrix failed for ${url}`
    )
  }

  const keyProvider = createEnvKeyProvider(generateMasterKeyBase64())
  const blob = await encryptVaultSecret({
    userId: "user-A",
    itemId: "item-1",
    kind: "env_secret",
    payload: { kind: "env_secret", value: "sk-matrix-secret-1234" },
    keyProvider,
  })
  const tamperedAttempts: Array<() => Promise<unknown>> = [
    () =>
      decryptVaultSecret({
        userId: "user-B",
        itemId: "item-1",
        kind: "env_secret",
        blob,
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-2",
        kind: "env_secret",
        blob,
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "login",
        blob,
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "env_secret",
        blob: {
          ...blob,
          secretCiphertext: Buffer.from("tampered").toString("base64"),
        },
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "env_secret",
        blob: { ...blob, secretIv: Buffer.alloc(12).toString("base64") },
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "env_secret",
        blob: { ...blob, secretTag: Buffer.alloc(16).toString("base64") },
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "env_secret",
        blob: { ...blob, wrappedDek: "bad:dek:value" },
        keyProvider,
      }),
    () =>
      decryptVaultSecret({
        userId: "user-A",
        itemId: "item-1",
        kind: "env_secret",
        blob: { ...blob, kekId: "env:v999" },
        keyProvider,
      }),
  ]
  for (const [idx, attempt] of tamperedAttempts.entries()) {
    await assert.rejects(attempt, `crypto tamper case ${idx} must fail`)
  }

  const approvalCases: Array<
    [VaultAccessPolicy, Parameters<typeof walletNeedsApproval>[1], boolean]
  > = [
    ["auto", { kind: "transaction" }, false],
    ["auto", { kind: "transaction", data: "" }, false],
    ["auto", { kind: "transaction", data: "0x" }, false],
    ["auto", { kind: "transaction", data: " 0X " }, false],
    ["auto", { kind: "transaction", data: "0x00" }, true],
    ["auto", { kind: "transaction", data: "0xa9059cbb" }, true],
    ["auto", { kind: "typed_data" }, true],
    ["auto", { kind: "message" }, true],
    ["approve", { kind: "transaction" }, true],
    ["approve", { kind: "transaction", data: "0xa9059cbb" }, true],
    ["approve", { kind: "typed_data" }, true],
    ["approve", { kind: "message" }, true],
  ]
  for (const [accessPolicy, request, expected] of approvalCases) {
    assert.equal(
      walletNeedsApproval(accessPolicy, request),
      expected,
      `approval matrix failed for ${accessPolicy} ${JSON.stringify(request)}`
    )
  }

  const send = { itemId: "w1", chainId: 1, to: "0xAb", valueWei: "10" }
  const sameSend = [
    { ...send, to: "0xab" },
    { ...send, valueWei: "010" },
    { ...send, data: "" },
    { ...send, data: "0x" },
    { ...send, broadcast: true },
  ]
  const otherSend = [
    { ...send, itemId: "w2" },
    { ...send, chainId: 2 },
    { ...send, to: "0xac" },
    { ...send, valueWei: "100" },
    { ...send, data: "0x00" },
    { ...send, broadcast: false },
  ]
  for (const variant of sameSend) {
    assert.equal(walletSendHash(variant), walletSendHash(send))
  }
  assert.equal(
    new Set([send, ...otherSend].map(walletSendHash)).size,
    otherSend.length + 1
  )

  const s1 = "sk_live_alpha/beta+gamma="
  const s2 = "sk_live_alpha/beta+gamma=extended"
  const leaked = [
    s1,
    s2,
    Buffer.from(s1, "utf8").toString("base64"),
    Buffer.from(s2, "utf8").toString("base64"),
    encodeURIComponent(s1),
    encodeURIComponent(s2),
  ].join(" | ")
  const cleaned = redactSecrets(leaked, [
    { name: "SHORT", value: s1 },
    { name: "LONG", value: s2 },
  ])
  for (const needle of [
    s1,
    s2,
    Buffer.from(s1, "utf8").toString("base64"),
    Buffer.from(s2, "utf8").toString("base64"),
    encodeURIComponent(s1),
    encodeURIComponent(s2),
  ]) {
    assert.equal(cleaned.includes(needle), false, `leaked needle ${needle}`)
  }

  console.log(
    JSON.stringify({
      model: "adversarial_matrices",
      domainCases: cases.length,
      cryptoTamperCases: tamperedAttempts.length,
      approvalCases: approvalCases.length,
      sendKeyCases: sameSend.length + otherSend.length,
      redactionNeedles: 6,
      counterexamples: 0,
    })
  )
})
