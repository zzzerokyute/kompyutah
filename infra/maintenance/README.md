# Site maintenance page

This Worker serves the full-site maintenance page at the Cloudflare edge. It can close the public site without redeploying the app. The origin stays reachable on its private path for verification.

The preview Worker is named `kompyutah-maintenance-preview`. It always shows the page and has no production route.

## Switch

Production uses a separate Worker with the same page and a KV key named `enabled`.

1. Deploy the production Worker to the zone account. Do not attach a route until the page is approved.
2. Bind KV namespace `MAINTENANCE`. Leave `PREVIEW` unset.
3. Set `MAINTENANCE_BYPASS` as a Worker secret if operators need the public hostname during the window.
4. Turn the page on: write KV `enabled=1`, then attach the public hostname route.
5. Turn the page off: write KV `enabled=0`, or remove the route. The app does not need a redeploy.

While the page is on, public requests receive `503` and the maintenance HTML. A request with header `x-kompyutah-maintenance-bypass` matching the secret is passed to the origin. Private origin checks do not go through this Worker.

## Preview

```
pnpm install
pnpm test
pnpm deploy:preview
```

The preview URL is the Worker's `workers.dev` address. It is separate from the public site.
