import { createHash } from "node:crypto"
import {
  formatEther,
  getAddress,
  getTypesForEIP712Domain,
  isAddress,
  stringToHex,
} from "viem"

export type EnvExecRequest = {
  op: "env"
  command: string
  envNames: string[]
}

export type LoginFillRequest = {
  op: "login"
  itemId: string
  submit: boolean
}

export type WalletRequest =
  | { op: "sign_message"; itemId: string; message: string }
  | {
      op: "sign_typed_data"
      itemId: string
      domain: Record<string, unknown>
      types: Record<string, unknown>
      primaryType: string
      message: Record<string, unknown>
    }
  | {
      op: "send_tx"
      itemId: string
      chainId: number
      to: string
      valueWei: string
      data: string
      broadcast: boolean
    }

export type VaultRequest = EnvExecRequest | LoginFillRequest | WalletRequest

export type ApprovalField = {
  label: string
  text: string
  hiddenBytes: number
}

/** Everything a person is shown before approving. All strings are already inert. */
export type ApprovalSummary = {
  title: string
  claim: string | null
  fields: ApprovalField[]
  details: ApprovalField[]
  hiddenFields: number
}

export function showsWholeRequest(summary: ApprovalSummary): boolean {
  return (
    summary.hiddenFields === 0 &&
    [...summary.fields, ...summary.details].every(
      (field) => field.hiddenBytes === 0
    )
  )
}

const TOTAL_BYTES = 32_768
const MAIN_BYTES = 16_384
const FIELD_BYTES = 4096
const LABEL_BYTES = 200
const CLAIM_BYTES = 600
const MAX_FIELDS = 100
const MAX_UINT256 = BigInt(2) ** BigInt(256) - BigInt(1)

const CHAIN_NAMES: Record<number, string> = {
  1: "Ethereum",
  10: "OP Mainnet",
  4663: "Robinhood Chain",
  8453: "Base",
  42161: "Arbitrum One",
  84532: "Base Sepolia",
  11155111: "Sepolia",
}

const INVISIBLE =
  /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?! )\p{Zs}/u

/**
 * Makes text safe to show as plain text: characters that are invisible or can
 * reorder text become `\u{...}`, and anything past `maxBytes` is counted.
 */
export function inertText(
  value: string,
  maxBytes: number = Number.POSITIVE_INFINITY
): { text: string; hiddenBytes: number } {
  let text = ""
  let shownBytes = 0
  let consumedBytes = 0
  for (const char of value) {
    const shown =
      char !== "\n" && char !== "\t" && INVISIBLE.test(char)
        ? `\\u{${char.codePointAt(0)!.toString(16).toUpperCase()}}`
        : char
    const size = Buffer.byteLength(shown)
    if (shownBytes + size > maxBytes) break
    text += shown
    shownBytes += size
    consumedBytes += Buffer.byteLength(char)
  }
  return { text, hiddenBytes: Buffer.byteLength(value) - consumedBytes }
}

function inertLine(value: string, maxBytes: number): string {
  const { text, hiddenBytes } = inertText(
    value.replace(/[\t\n ]+/g, " "),
    maxBytes
  )
  return hiddenBytes > 0 ? `${text}… (${hiddenBytes} more bytes)` : text
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`)
    return `{${entries.join(",")}}`
  }
  return JSON.stringify(value) ?? "null"
}

/** Identifies one exact request. An approval is only valid for this digest. */
export function vaultRequestDigest(request: VaultRequest): string {
  const hash = createHash("sha256").update(canonicalJson(request)).digest("hex")
  return `vault:${hash}`
}

/**
 * Binds an env lease to a command. The vault issuer and the host-agent must
 * both use this: lowercase hex SHA-256 of the UTF-8 bytes of the command
 * string, exactly as passed to the shell. No trimming. There is no working
 * directory in the shell request, so none is included.
 */
export function commandDigest(command: string): string {
  return createHash("sha256").update(command, "utf8").digest("hex")
}

function createSheet() {
  const fields: ApprovalField[] = []
  const details: ApprovalField[] = []
  let used = 0
  let hiddenFields = 0

  function add(
    list: ApprovalField[],
    label: string,
    value: string,
    maxBytes: number
  ) {
    if (used >= TOTAL_BYTES || list.length >= MAX_FIELDS) {
      hiddenFields += 1
      return
    }
    const shownLabel = inertLine(label, LABEL_BYTES)
    const shown = inertText(
      value === "" ? "(empty)" : value,
      Math.min(maxBytes, TOTAL_BYTES - used)
    )
    used += Buffer.byteLength(shownLabel) + Buffer.byteLength(shown.text)
    list.push({ label: shownLabel, ...shown })
  }

  return {
    field: (label: string, value: string, maxBytes = FIELD_BYTES) =>
      add(fields, label, value, maxBytes),
    detail: (label: string, value: string, maxBytes = FIELD_BYTES) =>
      add(details, label, value, maxBytes),
    finish: (title: string, claim: string | null): ApprovalSummary => ({
      title: inertLine(title, FIELD_BYTES),
      claim: claim?.trim() ? inertLine(claim.trim(), CLAIM_BYTES) : null,
      fields,
      details,
      hiddenFields,
    }),
  }
}

type Sheet = ReturnType<typeof createSheet>

export function summarizeEnvExec(request: EnvExecRequest): ApprovalSummary {
  const sheet = createSheet()
  sheet.field("Secrets given to the command", request.envNames.join(", "))
  sheet.field("Command", request.command, MAIN_BYTES)
  return sheet.finish("Run a command with Vault secrets", null)
}

export function summarizeLoginFill(
  request: LoginFillRequest,
  item: { label: string; websites: string[]; username: string | null }
): ApprovalSummary {
  const sheet = createSheet()
  sheet.field("Login", item.label)
  sheet.field("Allowed websites", item.websites.join(", "))
  if (item.username) sheet.field("Username", item.username)
  sheet.field(
    "Action",
    request.submit
      ? "Fill the sign-in form and submit it"
      : "Fill the sign-in form without submitting it"
  )
  const site = item.websites[0] ?? item.label
  return sheet.finish(
    `Sign in to ${site}${item.username ? ` as ${item.username}` : ""}`,
    null
  )
}

export function summarizeWalletRequest(
  request: WalletRequest,
  wallet: { label: string; address: string },
  claim: string
): ApprovalSummary {
  const sheet = createSheet()
  sheet.field("Wallet", `${wallet.label} (${wallet.address})`)
  if (request.op === "sign_message") {
    describeMessage(sheet, request.message)
    return sheet.finish(`Sign a message with ${wallet.label}`, claim)
  }
  if (request.op === "sign_typed_data") {
    describeTypedData(sheet, request)
    return sheet.finish(`Sign typed data with ${wallet.label}`, claim)
  }
  describeTransaction(sheet, request)
  return sheet.finish(
    request.broadcast
      ? `Send a transaction with ${wallet.label}`
      : `Sign a transaction with ${wallet.label}`,
    claim
  )
}

function describeMessage(sheet: Sheet, message: string): void {
  sheet.field("Message", message, MAIN_BYTES)
  if (inertText(message).text !== message) {
    sheet.field("Message bytes (hex)", stringToHex(message))
  }
}

function chainLabel(chainId: number): string {
  return `${CHAIN_NAMES[chainId] ?? "Unknown chain"} (${chainId})`
}

function checksummed(address: string): string {
  return isAddress(address, { strict: false }) ? getAddress(address) : address
}

function amountLabel(amount: bigint): string {
  return amount === MAX_UINT256 ? `${amount} (maximum, unlimited)` : `${amount}`
}

const ERC20_CALLS: Record<
  string,
  { name: string; args: { label: string; type: "address" | "amount" }[] }
> = {
  "0xa9059cbb": {
    name: "transfer",
    args: [
      { label: "Token recipient", type: "address" },
      { label: "Token amount", type: "amount" },
    ],
  },
  "0x095ea7b3": {
    name: "approve",
    args: [
      { label: "Spender allowed to move tokens", type: "address" },
      { label: "Token amount", type: "amount" },
    ],
  },
  "0x23b872dd": {
    name: "transferFrom",
    args: [
      { label: "Tokens taken from", type: "address" },
      { label: "Token recipient", type: "address" },
      { label: "Token amount", type: "amount" },
    ],
  },
}

function decodeErc20Call(
  data: string
): { name: string; args: { label: string; value: string }[] } | null {
  const selector = data.slice(0, 10)
  const call = Object.hasOwn(ERC20_CALLS, selector)
    ? ERC20_CALLS[selector]
    : null
  if (!call || data.length !== 10 + call.args.length * 64) return null
  const args: { label: string; value: string }[] = []
  for (const [index, arg] of call.args.entries()) {
    const word = data.slice(10 + index * 64, 10 + (index + 1) * 64)
    if (arg.type === "address") {
      if (!word.startsWith("0".repeat(24))) return null
      args.push({ label: arg.label, value: getAddress(`0x${word.slice(24)}`) })
    } else {
      args.push({
        label: `${arg.label} (raw units, or the token ID of an NFT)`,
        value: amountLabel(BigInt(`0x${word}`)),
      })
    }
  }
  return { name: call.name, args }
}

function describeTransaction(
  sheet: Sheet,
  request: Extract<WalletRequest, { op: "send_tx" }>
): void {
  const data = request.data.trim().toLowerCase()
  const hasData = data !== "" && data !== "0x"
  const call = hasData ? decodeErc20Call(data) : null
  const known = CHAIN_NAMES[request.chainId] !== undefined

  sheet.field(
    "Action",
    request.broadcast
      ? "Sign and broadcast"
      : "Sign only. The agent receives the signed transaction and can broadcast it."
  )
  sheet.field("Chain", chainLabel(request.chainId))
  sheet.field(call ? "Token contract" : "Recipient", checksummed(request.to))
  sheet.field(
    "Value",
    `${formatEther(BigInt(request.valueWei))} ${known ? "ETH" : "native coin (18 decimals assumed)"} (${request.valueWei} wei)`
  )
  if (call) {
    sheet.field("Call", `ERC-20 ${call.name}`)
    for (const arg of call.args) sheet.field(arg.label, arg.value)
  } else if (hasData) {
    const bytes = Math.ceil((data.length - 2) / 2)
    sheet.field(
      "Call",
      `Unknown contract call. Selector ${data.slice(0, 10)}, ${bytes} bytes of data.`
    )
  }
  if (hasData) sheet.detail("Full calldata", data, MAIN_BYTES)
}

function describeTypedData(
  sheet: Sheet,
  request: Extract<WalletRequest, { op: "sign_typed_data" }>
): void {
  const types: Record<string, unknown> = {
    EIP712Domain: getTypesForEIP712Domain({ domain: request.domain }),
    ...request.types,
  }

  function describeStruct(typeName: string, data: unknown, path: string) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      sheet.field(`${path} (${typeName})`, plainValue(data))
      return
    }
    const record = data as Record<string, unknown>
    const declared = new Set<string>()
    const members = Object.hasOwn(types, typeName) ? types[typeName] : []
    for (const member of Array.isArray(members) ? members : []) {
      const name = String(member?.name)
      declared.add(name)
      describeValue(String(member?.type), record[name], `${path}.${name}`)
    }
    for (const [name, value] of Object.entries(record)) {
      if (declared.has(name)) continue
      sheet.field(
        `${path}.${name} (NOT part of the signature)`,
        plainValue(value)
      )
    }
  }

  function describeValue(type: string, value: unknown, path: string) {
    if (Object.hasOwn(types, type)) {
      describeStruct(type, value, path)
      return
    }
    if (type.endsWith("]") && Array.isArray(value)) {
      if (value.length === 0) sheet.field(`${path} (${type})`, "(empty list)")
      const itemType = type.slice(0, type.lastIndexOf("["))
      for (const [index, item] of value.entries()) {
        describeValue(itemType, item, `${path}[${index}]`)
      }
      return
    }
    const text = /^u?int\d*$/.test(type)
      ? integerValue(value)
      : plainValue(value)
    sheet.field(
      `${path} (${type})`,
      path === "Domain.chainId" ? withChainName(text) : text
    )
  }

  describeStruct("EIP712Domain", request.domain, "Domain")
  sheet.field("Primary type", request.primaryType)
  if (request.primaryType === "EIP712Domain") {
    sheet.field(
      "Message (NOT part of the signature)",
      plainValue(request.message)
    )
    return
  }
  describeStruct(request.primaryType, request.message, "Message")
}

function plainValue(value: unknown): string {
  if (value === undefined) return "(missing)"
  return typeof value === "string" ? value : JSON.stringify(value)
}

function integerValue(value: unknown): string {
  const raw = plainValue(value)
  if (typeof value !== "string" && typeof value !== "number") return raw
  try {
    const amount = BigInt(value)
    return `${amount}` === raw
      ? amountLabel(amount)
      : `${amountLabel(amount)}, given as ${raw}`
  } catch {
    return raw
  }
}

function withChainName(text: string): string {
  const name = CHAIN_NAMES[Number.parseInt(text, 10)]
  return name ? `${text} (${name})` : text
}
