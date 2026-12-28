import { createMicrosandboxRuntime as create } from "../src/runtime.ts"

export { boundVncPort } from "../src/runtime.ts"

export function createMicrosandboxRuntime(config) {
  return create({ ...config, requireLinuxJail: false })
}
