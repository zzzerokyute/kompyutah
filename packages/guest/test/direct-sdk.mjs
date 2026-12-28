import { registerHooks } from "node:module"
import { after } from "node:test"

// These suites replace Sandbox methods in memory. A CLI launch would leave
// that fixture and attempt to start a real VM on Linux.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "@kompyutah/guest/runtime" &&
      context.parentURL?.endsWith("/apps/host-agent/src/microsandbox.ts")
    ) {
      return {
        shortCircuit: true,
        url: new URL("./direct-runtime.mjs", import.meta.url).href,
      }
    }
    return nextResolve(specifier, context)
  },
})
after(() => hooks.deregister())
