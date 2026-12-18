import assert from "node:assert/strict"
import test from "node:test"

import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { WagmiProvider } from "wagmi"

import { createWalletConfig } from "./wagmi-config"

// React warns "Cannot update a component while rendering a different
// component" when a render writes a store another component reads. wagmi's
// <Hydrate> runs inside WagmiProvider's render, so the wallet state must not
// change while the provider renders, however often the billing page
// re-renders it.
test("rendering the wallet providers again leaves the wallet state alone during render", async () => {
  const config = await createWalletConfig()
  const writes: string[] = []
  const stop = config.subscribe(
    (state) => state.status,
    (status) => writes.push(status)
  )
  const tree = createElement(
    WagmiProvider,
    { config },
    createElement("p", null, "card")
  )
  try {
    for (let render = 0; render < 3; render += 1) {
      renderToString(tree)
      assert.deepEqual(writes, [], `render ${render + 1}`)
    }
  } finally {
    stop()
  }
})
