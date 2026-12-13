#!/usr/bin/env node
// Time a command N times. Prints median, min, max, and the last exit code.
// Usage: node scripts/perf/time-command.mjs --times 5 -- <command...>
import { spawn } from "node:child_process"

const argv = process.argv.slice(2)
const split = argv.indexOf("--")
if (split === -1 || split === argv.length - 1) {
  console.error(
    "usage: time-command.mjs [--times N] [--label NAME] -- <command...>"
  )
  process.exit(2)
}

function flag(name, fallback) {
  const i = argv.indexOf(name)
  if (i === -1 || i >= split) return fallback
  return argv[i + 1]
}

const times = Number(flag("--times", "5"))
const label = flag("--label", "command")
const command = argv.slice(split + 1)

if (!Number.isInteger(times) || times < 1) {
  console.error("times must be a positive integer")
  process.exit(2)
}

function once() {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint()
    const child = spawn(command[0], command.slice(1), { stdio: "inherit" })
    child.on("close", (code) => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6
      resolve({ code: code ?? 1, ms })
    })
  })
}

const samples = []
let errors = 0
for (let i = 0; i < times; i++) {
  const sample = await once()
  samples.push(sample.ms)
  if (sample.code !== 0) errors += 1
  console.log(
    `${label} run ${i + 1} ${sample.ms.toFixed(1)} ms exit ${sample.code}`
  )
}

const sorted = [...samples].sort((a, b) => a - b)
const median = sorted[Math.floor(sorted.length / 2)]
const min = sorted[0]
const max = sorted[sorted.length - 1]
console.log(
  JSON.stringify({
    label,
    times,
    errors,
    medianMs: Number(median.toFixed(1)),
    minMs: Number(min.toFixed(1)),
    maxMs: Number(max.toFixed(1)),
    samplesMs: samples.map((n) => Number(n.toFixed(1))),
  })
)
if (errors > 0) process.exit(1)
