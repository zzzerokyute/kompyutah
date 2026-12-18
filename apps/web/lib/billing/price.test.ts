import assert from "node:assert/strict"
import test from "node:test"

import {
  formatDiscount,
  formatKomp,
  formatUsd,
  kompPriceCents,
  kompTotalWei,
} from "./price"

test("the $KOMP price is the card price less the discount", () => {
  assert.equal(kompPriceCents(1900, 2000), 1520)
  assert.equal(kompPriceCents(1900, 0), 1900)
  assert.equal(kompPriceCents(1900, 10_000), 0)
  assert.equal(kompPriceCents(1999, 1500), 1699)
})

test("dollar amounts drop the cents only when they are zero", () => {
  assert.equal(formatUsd(1900), "$19")
  assert.equal(formatUsd(1520), "$15.20")
  assert.equal(formatUsd(1699), "$16.99")
})

test("the discount badge shows the percent", () => {
  assert.equal(formatDiscount(2000), "20% off")
  assert.equal(formatDiscount(1250), "12.5% off")
})

test("KOMP amounts read 18 decimals", () => {
  assert.equal(formatKomp("1500000000000000000"), "1.5")
  assert.equal(formatKomp("1000000000000000000000"), "1,000")
  assert.equal(formatKomp("0"), "0")
  assert.equal(formatKomp("250000000000000000000000"), "250,000")
})

test("a long KOMP fraction is rounded up, never down", () => {
  assert.equal(formatKomp("1234567890000000000"), "1.2346")
  assert.equal(formatKomp("1000000000000000001"), "1.0001")
  assert.equal(formatKomp("1999999999999999999"), "2")
})

test("a KOMP balance is rounded down, so it never shows more than is held", () => {
  assert.equal(formatKomp("1999999999999999999", 4, "down"), "1.9999")
  assert.equal(formatKomp("1234567890000000000", 4, "down"), "1.2345")
  assert.equal(formatKomp("1500000000000000000", 4, "down"), "1.5")
})

test("the KOMP total is the monthly price times the months", () => {
  assert.equal(
    kompTotalWei("1500000000000000000", 3),
    BigInt("4500000000000000000")
  )
  assert.equal(formatKomp(kompTotalWei("1500000000000000000", 12)), "18")
})
