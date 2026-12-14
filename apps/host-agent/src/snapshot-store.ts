import { createHash, createHmac } from "node:crypto"
import http from "node:http"
import https from "node:https"

export const SNAPSHOT_BUCKET = "snapshots"

export type DesktopSnapshotRow = {
  id: string
  desktopId: string
  userId: string
  name: string
  description: string | null
  e2bSnapshotId: string
  sourceSandboxId: string | null
  mode: "full" | "filesystem"
  status: "ready"
}

export type SnapshotBucket = {
  put(id: string, bytes: Uint8Array): Promise<void>
  get(id: string): Promise<Uint8Array | null>
  delete(id: string): Promise<void>
  count(id: string): Promise<number>
}

export type SnapshotRows = {
  get(id: string): Promise<DesktopSnapshotRow | null>
  save(row: DesktopSnapshotRow): Promise<void>
}

export type RustfsSnapshotConfig = {
  endpoint: string
  accessKey: string
  secretKey: string
  region?: string
  bucket?: string
}

export function snapshotObjectKey(id: string): string {
  if (
    id.length === 0 ||
    id.includes("/") ||
    id.includes("\\") ||
    id === "." ||
    id === ".."
  ) {
    throw new Error("snapshot id is not an object key")
  }
  return id
}

export async function uploadSnapshot(input: {
  bucket: SnapshotBucket
  rows: SnapshotRows
  row: DesktopSnapshotRow
  bytes: Uint8Array
}): Promise<DesktopSnapshotRow> {
  const key = snapshotObjectKey(input.row.id)
  const previous = await input.rows.get(key)
  try {
    await input.bucket.put(key, input.bytes)
  } catch (error) {
    if (previous) return previous
    throw error
  }
  await input.rows.save({ ...input.row, id: key })
  return { ...input.row, id: key }
}

function sha256Hex(body: Uint8Array | string): string {
  return createHash("sha256").update(body).digest("hex")
}

function hmacSha256(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest()
}

function signingKey(secret: string, day: string, region: string): Buffer {
  const dateKey = hmacSha256(`AWS4${secret}`, day)
  const regionKey = hmacSha256(dateKey, region)
  const serviceKey = hmacSha256(regionKey, "s3")
  return hmacSha256(serviceKey, "aws4_request")
}

function amzDate(now: Date): { amz: string; day: string } {
  const year = now.getUTCFullYear().toString()
  const month = String(now.getUTCMonth() + 1).padStart(2, "0")
  const dayOfMonth = String(now.getUTCDate()).padStart(2, "0")
  const hour = String(now.getUTCHours()).padStart(2, "0")
  const minute = String(now.getUTCMinutes()).padStart(2, "0")
  const second = String(now.getUTCSeconds()).padStart(2, "0")
  const day = `${year}${month}${dayOfMonth}`
  return { amz: `${day}T${hour}${minute}${second}Z`, day }
}

type SignedResponse = {
  status: number
  body: Buffer
}

export function createRustfsSnapshotBucket(
  config: RustfsSnapshotConfig
): SnapshotBucket & {
  ensureBucket(): Promise<void>
} {
  const region = config.region ?? "us-east-1"
  const bucket = config.bucket ?? SNAPSHOT_BUCKET
  const origin = new URL(config.endpoint)
  const transport = origin.protocol === "https:" ? https : http

  function signedRequest(
    method: string,
    path: string,
    query: string,
    body: Uint8Array | null
  ): Promise<SignedResponse> {
    const payload = body ?? new Uint8Array()
    const payloadHash = sha256Hex(payload)
    const { amz, day } = amzDate(new Date())
    const headers: Record<string, string> = {
      host: origin.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amz,
    }
    if (body) {
      headers["content-length"] = String(body.byteLength)
      headers["content-type"] = "application/octet-stream"
    }
    const names = Object.keys(headers).sort()
    const canonicalHeaders = names
      .map((name) => `${name}:${headers[name]}`)
      .join("\n")
    const signedHeaders = names.join(";")
    const canonical = `${method}\n${path}\n${query}\n${canonicalHeaders}\n\n${signedHeaders}\n${payloadHash}`
    const scope = `${day}/${region}/s3/aws4_request`
    const stringToSign = `AWS4-HMAC-SHA256\n${amz}\n${scope}\n${sha256Hex(canonical)}`
    const signature = createHmac(
      "sha256",
      signingKey(config.secretKey, day, region)
    )
      .update(stringToSign)
      .digest("hex")
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    const requestPath = query.length > 0 ? `${path}?${query}` : path
    return new Promise((resolve, reject) => {
      const request = transport.request(
        {
          protocol: origin.protocol,
          hostname: origin.hostname,
          port: origin.port,
          method,
          path: requestPath,
          headers,
        },
        (response) => {
          const chunks: Buffer[] = []
          response.on("data", (chunk: Buffer) => chunks.push(chunk))
          response.on("end", () => {
            resolve({
              status: response.statusCode ?? 0,
              body: Buffer.concat(chunks),
            })
          })
        }
      )
      request.on("error", reject)
      if (body) request.end(Buffer.from(body))
      else request.end()
    })
  }

  return {
    async ensureBucket() {
      const head = await signedRequest("HEAD", `/${bucket}`, "", null)
      if (head.status === 200) return
      const created = await signedRequest(
        "PUT",
        `/${bucket}`,
        "",
        new Uint8Array()
      )
      if (created.status === 200 || created.status === 409) return
      throw new Error(
        `create bucket ${bucket} failed: ${created.status} ${created.body.toString()}`
      )
    },
    async put(id, bytes) {
      const key = snapshotObjectKey(id)
      const response = await signedRequest(
        "PUT",
        `/${bucket}/${encodeURIComponent(key)}`,
        "",
        bytes
      )
      if (response.status < 200 || response.status >= 300) {
        throw new Error(
          `put ${key} failed: ${response.status} ${response.body.toString()}`
        )
      }
    },
    async get(id) {
      const key = snapshotObjectKey(id)
      const response = await signedRequest(
        "GET",
        `/${bucket}/${encodeURIComponent(key)}`,
        "",
        null
      )
      if (response.status === 404) return null
      if (response.status < 200 || response.status >= 300) {
        throw new Error(
          `get ${key} failed: ${response.status} ${response.body.toString()}`
        )
      }
      return new Uint8Array(response.body)
    },
    async delete(id) {
      const key = snapshotObjectKey(id)
      const response = await signedRequest(
        "DELETE",
        `/${bucket}/${encodeURIComponent(key)}`,
        "",
        null
      )
      if (
        response.status === 204 ||
        response.status === 200 ||
        response.status === 404
      ) {
        return
      }
      throw new Error(
        `delete ${key} failed: ${response.status} ${response.body.toString()}`
      )
    },
    async count(id) {
      const key = snapshotObjectKey(id)
      const query = `list-type=2&prefix=${encodeURIComponent(key)}`
      const response = await signedRequest("GET", `/${bucket}/`, query, null)
      if (response.status < 200 || response.status >= 300) {
        throw new Error(
          `list ${key} failed: ${response.status} ${response.body.toString()}`
        )
      }
      const xml = response.body.toString()
      if (xml.includes("<IsTruncated>true</IsTruncated>")) {
        throw new Error(`list ${key} truncated`)
      }
      const keys = [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map((match) =>
        match[1].replaceAll("&amp;", "&").replaceAll("&lt;", "<")
      )
      return keys.filter((found) => found === key).length
    },
  }
}
