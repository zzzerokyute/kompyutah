import assert from "node:assert/strict"
import test from "node:test"

import {
  createEnvKeyProvider,
  decryptVaultSecret,
  encryptVaultSecret,
  generateMasterKeyBase64,
} from "./crypto"
import { matchesLoginWebsites } from "./domain-match"
import { createLeaseStore } from "./leases"
import { redactSecrets } from "./redact"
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

test("formal BFS model: scope-bound single-use vault_approval state machine (I5-I7)", () => {
  type ApprovalStatus = "pending" | "resolved" | "declined" | "expired"
  type State = {
    status: ApprovalStatus
    owner: "u1"
    scope: "sA"
    consumedCount: number
  }
  type Action =
    | { type: "approve" }
    | { type: "decline" }
    | { type: "expire" }
    | { type: "consume"; userId: "u1" | "u2"; scope: "sA" | "sB" }

  // Mirrors saveHelpRequest + settleHelpRow + consumeVaultApproval atomic SQL predicate.
  function step(s: State, a: Action): { next: State; accepted: boolean } {
    if (a.type === "approve") {
      return {
        next: s.status === "pending" ? { ...s, status: "resolved" } : s,
        accepted: s.status === "pending",
      }
    }
    if (a.type === "decline") {
      return {
        next: s.status === "pending" ? { ...s, status: "declined" } : s,
        accepted: s.status === "pending",
      }
    }
    if (a.type === "expire") {
      return {
        next: s.status === "pending" ? { ...s, status: "expired" } : s,
        accepted: s.status === "pending",
      }
    }
    const matches =
      s.status === "resolved" && a.userId === s.owner && a.scope === s.scope
    if (!matches) return { next: s, accepted: false }
    return {
      next: { ...s, status: "expired", consumedCount: s.consumedCount + 1 },
      accepted: true,
    }
  }

  const actions: Action[] = [
    { type: "approve" },
    { type: "decline" },
    { type: "expire" },
    { type: "consume", userId: "u1", scope: "sA" },
    { type: "consume", userId: "u1", scope: "sB" },
    { type: "consume", userId: "u2", scope: "sA" },
    { type: "consume", userId: "u2", scope: "sB" },
  ]

  const start: State = {
    status: "pending",
    owner: "u1",
    scope: "sA",
    consumedCount: 0,
  }
  const keyOf = (s: State) => `${s.status}:${s.consumedCount}`
  const visited = new Set<string>([keyOf(start)])
  const queue: State[] = [start]
  let transitionsChecked = 0

  while (queue.length > 0) {
    const s = queue.shift()!
    for (const a of actions) {
      transitionsChecked += 1
      const { next, accepted } = step(s, a)
      if (a.type === "consume" && accepted) {
        // I5: Never consumed from pending, declined, or expired.
        assert.equal(s.status, "resolved", "I5 violated")
        // I6: Strictly single-use.
        assert.ok(next.consumedCount <= 1, "I6 violated")
        // I7: Scope and user bound.
        assert.equal(a.userId, s.owner, "I7 userId violated")
        assert.equal(a.scope, s.scope, "I7 scopeKey violated")
      }
      const k = keyOf(next)
      if (!visited.has(k)) {
        visited.add(k)
        queue.push(next)
      }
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
  assert.ok(visited.size >= 4)
})

test("formal BFS model: wallet 24h rolling spend cap and chain policy (I8-I10)", () => {
  type SpendEntry = { hour: number; amount: number }
  type State = { hour: number; log: SpendEntry[] }

  const MAX_HOUR = 32
  const ALLOWED_CHAINS = [4663]
  const MAX_TX = BigInt(2)
  const DAILY_LIMIT = BigInt(3)

  function spent24h(hour: number, log: readonly SpendEntry[]): bigint {
    let sum = BigInt(0)
    for (const entry of log) {
      if (entry.hour >= hour - 24) {
        sum += BigInt(entry.amount)
      }
    }
    return sum
  }

  function stateKey(s: State): string {
    const active = s.log
      .filter((e) => e.hour >= s.hour - 24)
      .map((e) => `${e.hour}:${e.amount}`)
      .join(",")
    return `${s.hour}|${active}`
  }

  const start: State = { hour: 0, log: [] }
  const queue: State[] = [start]
  const visited = new Set<string>([stateKey(start)])
  let transitionsChecked = 0
  let boundaryAllowedSeen = false

  while (queue.length > 0) {
    const s = queue.shift()!
    const currentSpent = spent24h(s.hour, s.log)

    for (const chainId of [4663, 1]) {
      for (const value of [0, 1, 2, 3]) {
        transitionsChecked += 1
        const valueWei = BigInt(value)
        const verdict = checkWalletPolicy({
          allowedChains: ALLOWED_CHAINS,
          maxTxValueWei: MAX_TX.toString(),
          dailySpendLimitWei: DAILY_LIMIT.toString(),
          spentLast24hWei: currentSpent,
          chainId,
          valueWei,
        })
        if (verdict.ok) {
          // I8: Only allowed chain accepted.
          assert.equal(chainId, 4663, "I8 violated")
          // I9: Per-tx cap enforced.
          assert.ok(valueWei <= MAX_TX, "I9 violated")
          // I10: Rolling 24h sum never exceeds daily cap.
          assert.ok(currentSpent + valueWei <= DAILY_LIMIT, "I10 violated")
          if (currentSpent === BigInt(1) && valueWei === BigInt(2)) {
            boundaryAllowedSeen = true
          }
          const nextLog = [
            ...s.log.filter((e) => e.hour >= s.hour - 24),
            ...(value > 0 ? [{ hour: s.hour, amount: value }] : []),
          ]
          const next: State = { hour: s.hour, log: nextLog }
          const k = stateKey(next)
          if (!visited.has(k)) {
            visited.add(k)
            queue.push(next)
          }
        }
      }
    }

    if (s.hour + 8 <= MAX_HOUR) {
      transitionsChecked += 1
      const nextHour = s.hour + 8
      const next: State = {
        hour: nextHour,
        log: s.log.filter((e) => e.hour >= nextHour - 24),
      }
      const k = stateKey(next)
      if (!visited.has(k)) {
        visited.add(k)
        queue.push(next)
      }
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
      redactionNeedles: 6,
      counterexamples: 0,
    })
  )
})
