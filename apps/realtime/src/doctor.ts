import { execFileSync } from "node:child_process"

export function vncPathFromDoctor(status: number | null): "dial" | "fake" {
  return status === 0 ? "dial" : "fake"
}

export function readMsbDoctor(): "dial" | "fake" {
  try {
    execFileSync("msb", ["doctor"], { stdio: "ignore" })
    return vncPathFromDoctor(0)
  } catch (error) {
    const status =
      error &&
      typeof error === "object" &&
      "status" in error &&
      typeof error.status === "number"
        ? error.status
        : null
    return vncPathFromDoctor(status)
  }
}
