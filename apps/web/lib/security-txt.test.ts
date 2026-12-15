import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import type * as SecurityTxt from "./security-txt"

const { SECURITY_TXT_EXPIRES, securityTxtExpiresAt, securityTxtResponse } =
  (await import(
    new URL("./security-txt.ts", import.meta.url).href
  )) as typeof SecurityTxt

const origin = "https://kompyutah.com"
const RENEW_WITHIN_MS = 30 * 24 * 60 * 60 * 1000
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000

test("/.well-known/security.txt is text/plain with the disclosure fields", async () => {
  const response = securityTxtResponse(origin)
  assert.equal(
    response.headers.get("content-type"),
    "text/plain; charset=utf-8"
  )
  const body = await response.text()
  assert.match(body, /^Contact: mailto:security@kompyutah\.com$/m)
  assert.match(body, new RegExp(`^Expires: ${SECURITY_TXT_EXPIRES}$`, "m"))
  assert.match(
    body,
    /^Policy: https:\/\/github\.com\/zzzerokyute\/kompyutah\/blob\/main\/SECURITY\.md$/m
  )
  assert.match(body, /^Preferred-Languages: en$/m)
  assert.match(
    body,
    /^Canonical: https:\/\/kompyutah\.com\/\.well-known\/security\.txt$/m
  )

  const { expiresMs, remainingMs } = securityTxtExpiresAt()
  assert.equal(Number.isNaN(expiresMs), false)
  assert.ok(
    remainingMs > RENEW_WITHIN_MS,
    `security.txt Expires ${SECURITY_TXT_EXPIRES} is within 30 days or already past; set a new date less than one year ahead`
  )
  assert.ok(
    remainingMs < ONE_YEAR_MS,
    `security.txt Expires ${SECURITY_TXT_EXPIRES} is a year or more ahead; RFC 9116 recommends less than one year`
  )

  const wellKnown = readFileSync(
    new URL("../app/.well-known/security.txt/route.ts", import.meta.url),
    "utf8"
  )
  assert.match(wellKnown, /return securityTxtResponse\(siteOrigin\(\)\)/)
  const alias = readFileSync(
    new URL("../app/security.txt/route.ts", import.meta.url),
    "utf8"
  )
  assert.match(alias, /return securityTxtResponse\(siteOrigin\(\)\)/)
})
