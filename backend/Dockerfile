# ---- Build stage ----
FROM node:22-alpine AS build
WORKDIR /app

# Install all deps (incl. dev) for the TypeScript build. Copy manifests first
# for better layer caching.
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build            # tsc -> dist/

# ---- Runtime stage ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Only production deps in the final image.
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Compiled JS only — no source, no dev tooling.
COPY --from=build /app/dist ./dist

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s \
  CMD wget -qO- http://localhost:8787/agent/health >/dev/null || exit 1
CMD ["node", "dist/server.js"]
