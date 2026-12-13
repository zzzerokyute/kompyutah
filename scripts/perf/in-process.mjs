#!/usr/bin/env node
// Baseline for later bus and RPC probes: a local function call, no network.
const times = 20
const samples = []

function work(n) {
  let acc = 0
  for (let i = 0; i < 1000; i++) acc += (n + i) % 7
  return acc
}

for (let i = 0; i < times; i++) {
  const start = process.hrtime.bigint()
  const value = work(i)
  const ms = Number(process.hrtime.bigint() - start) / 1e6
  if (value < 0) throw new Error("work did not run")
  samples.push(ms)
}

const sorted = [...samples].sort((a, b) => a - b)
const median = sorted[Math.floor(sorted.length / 2)]
console.log(
  JSON.stringify({
    label: "in-process-call",
    times,
    errors: 0,
    work: "loop-1000",
    medianMs: Number(median.toFixed(4)),
    minMs: Number(sorted[0].toFixed(4)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(4)),
    samplesMs: samples.map((n) => Number(n.toFixed(4))),
  })
)
