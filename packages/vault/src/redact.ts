export type SecretToRedact = {
  name: string
  value: string
}

const MIN_SECRET_BYTES = 4
const MIN_EMBEDDED_BYTES = 8

type Needle = { bytes: Buffer; before: number; after: number }

type Forms = {
  exact: Needle[]
  decoded: Needle[]
  base64: Needle[]
  hex: Needle[]
}

type View = { bytes: Buffer; starts: Uint32Array; ends: Uint32Array }

type Hit = { start: number; end: number; size: number; label: string }

const GAP = 0

function needle(text: string, before = 0, after = 0): Needle {
  return { bytes: Buffer.from(text, "utf8"), before, after }
}

function base64Needles(payload: Buffer): Needle[] {
  return [0, 1, 2].map((shift) => {
    const encoded = Buffer.concat([Buffer.alloc(shift), payload]).toString(
      "base64"
    )
    const bits = (shift + payload.length) * 8
    return needle(
      encoded.slice(Math.ceil((shift * 8) / 6), Math.floor(bits / 6)),
      shift === 0 ? 0 : 1,
      bits % 6 === 0 ? 0 : 1
    )
  })
}

function swapPairs(payload: Buffer): string {
  return Buffer.from(payload).swap16().toString("hex")
}

function hexNeedles(payload: Buffer): Needle[] {
  const even = payload.subarray(0, payload.length & ~1)
  const odd = payload.subarray(1, 1 + ((payload.length - 1) & ~1))
  return [
    needle(payload.toString("hex")),
    needle(swapPairs(even), 0, payload.length % 2 === 0 ? 0 : 4),
    needle(swapPairs(odd), 4, payload.length % 2 === 0 ? 4 : 0),
  ]
}

function formsOf(raw: string): Forms | null {
  const value = raw.trim()
  const payload = Buffer.from(value, "utf8")
  if (payload.length < MIN_SECRET_BYTES) return null
  const payloads = [payload, Buffer.from(`${value}\n`, "utf8")]
  const decoded = [needle(value), needle(value.replaceAll(" ", "+"))]
  if (payload.length >= MIN_EMBEDDED_BYTES) {
    return {
      exact: [],
      decoded,
      base64: payloads.flatMap(base64Needles),
      hex: payloads.flatMap(hexNeedles),
    }
  }
  return {
    exact: payloads.flatMap((bytes) => [
      needle(bytes.toString("base64")),
      needle(bytes.toString("base64url")),
      needle(bytes.toString("hex")),
      needle(bytes.toString("hex").toUpperCase()),
    ]),
    decoded,
    base64: [],
    hex: [],
  }
}

function viewBuilder(capacity: number) {
  const bytes = Buffer.alloc(capacity)
  const starts = new Uint32Array(capacity)
  const ends = new Uint32Array(capacity)
  let length = 0
  return {
    push(byte: number, start: number, end: number) {
      bytes[length] = byte
      starts[length] = start
      ends[length] = end
      length += 1
    },
    build: (): View => ({ bytes: bytes.subarray(0, length), starts, ends }),
  }
}

function hexDigits(source: Buffer, at: number, count: number): number | null {
  if (at + count > source.length) return null
  let value = 0
  for (let i = at; i < at + count; i += 1) {
    const digit = hexValue(source[i])
    if (digit < 0) return null
    value = value * 16 + digit
  }
  return value
}

function hexValue(byte: number): number {
  if (byte >= 48 && byte <= 57) return byte - 48
  const lower = byte | 32
  return lower >= 97 && lower <= 102 ? lower - 87 : -1
}

function isSpace(byte: number): boolean {
  return byte === 32 || (byte >= 9 && byte <= 13)
}

function plainView(source: Buffer): View {
  const view = viewBuilder(source.length)
  for (let at = 0; at < source.length; at += 1) {
    view.push(source[at], at, at + 1)
  }
  return view.build()
}

const BACKSLASH = 92

const ESCAPES: Record<string, number> = { b: 8, f: 12, n: 10, r: 13, t: 9 }

function backslashView(source: Buffer): View {
  const view = viewBuilder(source.length)
  let at = 0
  while (at < source.length) {
    const next = source[at + 1]
    if (source[at] !== BACKSLASH || next === undefined) {
      view.push(source[at], at, at + 1)
      at += 1
      continue
    }
    const kind = String.fromCharCode(next)
    const byte = kind === "x" ? hexDigits(source, at + 2, 2) : null
    let unit = kind === "u" ? hexDigits(source, at + 2, 4) : null
    if (byte !== null) {
      view.push(byte, at, at + 4)
      at += 4
      continue
    }
    if (unit === null) {
      view.push(ESCAPES[kind] ?? next, at, at + 2)
      at += 2
      continue
    }
    let end = at + 6
    if (
      unit >= 0xd800 &&
      unit < 0xdc00 &&
      source[end] === BACKSLASH &&
      source[end + 1] === 117
    ) {
      const low = hexDigits(source, end + 2, 4)
      if (low !== null && low >= 0xdc00 && low < 0xe000) {
        unit = 0x10000 + (unit - 0xd800) * 0x400 + (low - 0xdc00)
        end += 6
      }
    }
    for (const encoded of Buffer.from(String.fromCodePoint(unit), "utf8")) {
      view.push(encoded, at, end)
    }
    at = end
  }
  return view.build()
}

function percentView(source: Buffer): View {
  const view = viewBuilder(source.length)
  let at = 0
  while (at < source.length) {
    const byte = source[at] === 37 ? hexDigits(source, at + 1, 2) : null
    const end = byte === null ? at + 1 : at + 3
    view.push(byte ?? source[at], at, end)
    at = end
  }
  return view.build()
}

function skipLineBreak(source: Buffer, at: number): number {
  if (isSpace(source[at])) return at + 1
  const escaped = source[at + 1] === 110 || source[at + 1] === 114
  return source[at] === BACKSLASH && escaped ? at + 2 : at
}

function base64Value(byte: number): number {
  if (byte === 45) return 43
  if (byte === 95) return 47
  const lower = byte | 32
  const inAlphabet =
    (lower >= 97 && lower <= 122) ||
    (byte >= 47 && byte <= 57) ||
    byte === 43 ||
    byte === 61
  return inAlphabet ? byte : GAP
}

function base64View(source: Buffer): View {
  const view = viewBuilder(source.length)
  let at = 0
  while (at < source.length) {
    const next = skipLineBreak(source, at)
    if (next === at) {
      view.push(base64Value(source[at]), at, at + 1)
      at += 1
    } else {
      at = next
    }
  }
  return view.build()
}

function skipHexSeparator(source: Buffer, at: number): number {
  const byte = source[at]
  if (byte === 44 || byte === 45 || byte === 58) return at + 1
  if (byte === 48 && (source[at + 1] | 32) === 120) return at + 2
  return skipLineBreak(source, at)
}

function hexView(source: Buffer): View {
  const view = viewBuilder(source.length)
  let at = 0
  while (at < source.length) {
    const next = skipHexSeparator(source, at)
    if (next === at) {
      const isHex = hexValue(source[at]) >= 0
      view.push(isHex ? source[at] | 32 : GAP, at, at + 1)
      at += 1
    } else {
      at = next
    }
  }
  return view.build()
}

const DUMP_LINE =
  /^[ \t]*[0-9a-f]{6,}(?:: ?((?:[0-9a-f]{2})+(?: (?:[0-9a-f]{2})+)*)|[ \t]+((?:[0-9a-f]{2})+(?:[ \t]+(?:[0-9a-f]{2})+)*))/i

function dumpView(source: Buffer): View {
  const view = viewBuilder(source.length + 1)
  let start = 0
  while (start < source.length) {
    const newline = source.indexOf(10, start)
    const end = newline === -1 ? source.length : newline
    const match = DUMP_LINE.exec(source.toString("latin1", start, end))
    const digits = match?.[1] ?? match?.[2]
    if (digits === undefined) {
      view.push(GAP, start, end)
    } else {
      for (const byte of Buffer.from(digits, "latin1")) {
        if (!isSpace(byte)) view.push(byte | 32, start, end)
      }
    }
    start = end + 1
  }
  return view.build()
}

function findHits(
  view: View,
  needles: readonly Needle[],
  label: string,
  hits: Hit[]
): void {
  const { bytes, starts, ends } = view
  for (const { bytes: wanted, before, after } of needles) {
    let last: Hit | undefined
    let at = bytes.indexOf(wanted)
    while (at !== -1) {
      let from = at
      let to = at + wanted.length
      while (from > at - before && from > 0 && bytes[from - 1] !== GAP) {
        from -= 1
      }
      const limit = to + after
      while (to < limit && to < bytes.length && bytes[to] !== GAP) to += 1
      while (after > 0 && bytes[to] === 61) to += 1
      const start = starts[from]
      const end = ends[to - 1]
      if (last && start < last.end) {
        last.end = Math.max(last.end, end)
      } else {
        last = { start, end, size: wanted.length, label }
        hits.push(last)
      }
      at = bytes.indexOf(wanted, at + 1)
    }
  }
}

function mergeHits(hits: Hit[]): Hit[] {
  const merged: Hit[] = []
  for (const hit of hits.sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = merged.at(-1)
    if (!last || hit.start >= last.end) {
      merged.push({ ...hit })
      continue
    }
    last.end = Math.max(last.end, hit.end)
    if (hit.size > last.size) {
      last.size = hit.size
      last.label = hit.label
    }
  }
  return merged
}

export function redactSecrets(
  text: string,
  secrets: readonly SecretToRedact[]
): string {
  const targets = secrets.flatMap(({ name, value }) => {
    const forms = formsOf(value)
    return forms ? [{ label: `[REDACTED:${name}]`, forms }] : []
  })
  if (!text || targets.length === 0) return text

  const source = Buffer.from(text, "utf8")
  const hits: Hit[] = []
  const scan = (view: View, select: (forms: Forms) => Needle[]) => {
    for (const { label, forms } of targets) {
      findHits(view, select(forms), label, hits)
    }
  }
  const plain = plainView(source)
  scan(plain, (forms) => forms.exact)
  scan(plain, (forms) => forms.decoded)
  scan(percentView(source), (forms) => forms.decoded)
  scan(backslashView(source), (forms) => forms.decoded)
  scan(base64View(source), (forms) => forms.base64)
  scan(hexView(source), (forms) => forms.hex)
  scan(dumpView(source), (forms) => forms.hex)
  if (hits.length === 0) return text

  const parts: string[] = []
  let at = 0
  for (const hit of mergeHits(hits)) {
    parts.push(source.toString("utf8", at, hit.start), hit.label)
    at = hit.end
  }
  parts.push(source.toString("utf8", at))
  return parts.join("")
}
