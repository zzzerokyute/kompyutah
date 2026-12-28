import assert from "node:assert/strict"
import test from "node:test"
import { answerMicrosandbox } from "../../../apps/host-agent/src/microsandbox"

test(
  "Linux host admission requires the jail even outside production",
  {
    skip: process.platform !== "linux",
  },
  async () => {
    const prior = process.env.MSB_PATH
    try {
      delete process.env.MSB_PATH
      await assert.rejects(
        answerMicrosandbox({
          action: "ensure-running",
          commandId: "probe",
          desktopId: "fixture",
        }),
        /Set MSB_PATH=/
      )
    } finally {
      if (prior !== undefined) process.env.MSB_PATH = prior
    }
  }
)
