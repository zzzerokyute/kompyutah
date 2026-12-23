FROM node:22-bookworm-slim AS deps
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.34.6 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY scripts ./scripts
COPY apps/vault ./apps/vault
RUN pnpm install --frozen-lockfile --filter @kompyutah/vault-service... \
  && find node_modules/.pnpm -maxdepth 1 -type d -name 'next@*' -exec rm -rf {} +

FROM node:22-bookworm-slim
COPY --from=deps /repo /repo
WORKDIR /repo/apps/vault
ENV NODE_ENV=production
EXPOSE 3012
HEALTHCHECK --interval=5s --timeout=3s --start-period=180s --retries=12 CMD node -e "fetch('http://127.0.0.1:3012/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "--import", "/repo/scripts/register-ts-hooks.mjs", "src/main.ts"]
