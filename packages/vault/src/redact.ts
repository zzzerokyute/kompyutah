export type SecretToRedact = {
  name: string
  value: string
}

const MIN_SECRET_LENGTH = 4

export function redactSecrets(
  text: string,
  secrets: readonly SecretToRedact[]
): string {
  if (!text || secrets.length === 0) return text

  const replacements: Array<{ needle: string; label: string }> = []
  for (const secret of secrets) {
    const label = `[REDACTED:${secret.name}]`
    const candidates = new Set<string>()
    const raw = secret.value
    const trimmed = raw.trim()
    if (raw.length >= MIN_SECRET_LENGTH) candidates.add(raw)
    if (trimmed.length >= MIN_SECRET_LENGTH) candidates.add(trimmed)
    if (raw.length >= MIN_SECRET_LENGTH) {
      const b64 = Buffer.from(raw, "utf8").toString("base64")
      if (b64.length >= MIN_SECRET_LENGTH) candidates.add(b64)
      const encoded = encodeURIComponent(raw)
      if (encoded.length >= MIN_SECRET_LENGTH) candidates.add(encoded)
    }
    if (trimmed.length >= MIN_SECRET_LENGTH && trimmed !== raw) {
      const b64Trim = Buffer.from(trimmed, "utf8").toString("base64")
      if (b64Trim.length >= MIN_SECRET_LENGTH) candidates.add(b64Trim)
      const encodedTrim = encodeURIComponent(trimmed)
      if (encodedTrim.length >= MIN_SECRET_LENGTH) candidates.add(encodedTrim)
    }
    for (const needle of candidates) {
      replacements.push({ needle, label })
    }
  }

  replacements.sort((a, b) => b.needle.length - a.needle.length)

  let out = text
  for (const { needle, label } of replacements) {
    if (out.includes(needle)) {
      out = out.split(needle).join(label)
    }
  }
  return out
}
