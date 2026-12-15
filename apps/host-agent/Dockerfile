FROM node:22-bookworm-slim AS deps
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.34.6 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY scripts ./scripts
COPY apps/host-agent ./apps/host-agent
RUN pnpm install --frozen-lockfile --filter @kompyutah/host-agent... \
  && find node_modules/.pnpm -maxdepth 1 -type d -name 'next@*' -exec rm -rf {} +

FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /repo /repo
WORKDIR /repo/apps/host-agent
ENV NODE_ENV=production
EXPOSE 3010
HEALTHCHECK --interval=5s --timeout=3s --start-period=180s --retries=12 CMD node -e "fetch('http://127.0.0.1:3010/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "--import", "/repo/scripts/register-ts-hooks.mjs", "src/main.ts"]
