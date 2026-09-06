# ─────────────────────────────────────────────────────────────────────────────
# DevLink API — production image
#
# Multi-stage so the runtime layer carries neither the toolchain nor the dev
# dependencies. The lockfile is copied before the source, so a source-only
# change reuses the cached install layer.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

# ── deps ─────────────────────────────────────────────────────────────────────
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --ignore-scripts

# ── build ────────────────────────────────────────────────────────────────────
FROM deps AS build
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @devlink/contracts build \
 && pnpm --filter @devlink/api exec prisma generate \
 && pnpm --filter @devlink/api exec nest build

# Reinstall without dev dependencies for the runtime layer.
RUN pnpm --filter @devlink/api --prod --frozen-lockfile install --ignore-scripts \
 && pnpm --filter @devlink/api exec prisma generate

# ── runtime ──────────────────────────────────────────────────────────────────
FROM node:24-alpine AS runtime
RUN corepack enable && apk add --no-cache tini
WORKDIR /repo

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /repo/packages/contracts/package.json ./packages/contracts/
COPY --from=build /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/prisma ./apps/api/prisma
COPY --from=build /repo/apps/api/prisma.config.ts ./apps/api/
COPY --from=build /repo/apps/api/package.json ./apps/api/

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

WORKDIR /repo/apps/api
# tini reaps zombies and forwards SIGTERM, so Nest's shutdown hooks actually run.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
