# ── Build stage ──────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/mrp-core/package.json         packages/mrp-core/
COPY packages/mrp-relay/package.json        packages/mrp-relay/
COPY packages/renderer-sdks/electron/package.json packages/renderer-sdks/electron/
COPY apps/desktop/package.json apps/desktop/

RUN npm ci

COPY packages/mrp-core         packages/mrp-core
COPY packages/mrp-relay        packages/mrp-relay

RUN npm run build --workspace @mrp/core         --if-present && \
    npm run build --workspace @mrp/relay        --if-present

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app

COPY --from=builder /app/node_modules               ./node_modules
COPY --from=builder /app/package.json               ./package.json
COPY --from=builder /app/packages/mrp-core          ./packages/mrp-core
COPY --from=builder /app/packages/mrp-relay         ./packages/mrp-relay

# Cloud containers bind to 8080 by default; override via env if needed
ENV MRP_RELAY_HOST=0.0.0.0
ENV MRP_RELAY_PORT=8080

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:8080/health || exit 1

CMD ["node", "packages/mrp-relay/dist/main.js"]
