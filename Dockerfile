# syntax=docker/dockerfile:1

# =============================================================================
# Base: Node 24 (matches package.json engines) + runtime OS packages
# =============================================================================
FROM node:24-bookworm-slim AS base

ENV NODE_ENV=production \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        dumb-init \
        openssl \
    && rm -rf /var/lib/apt/lists/*

# =============================================================================
# Build: full dependency tree (lint/build tools live in devDependencies)
# =============================================================================
FROM base AS build-deps

ENV NODE_ENV=development

COPY package.json package-lock.json ./
# --ignore-scripts: the root `postinstall` runs `prisma generate`, which needs
# the Prisma schema; it is executed explicitly in the build stage instead.
RUN npm ci --ignore-scripts

FROM build-deps AS build

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src ./src

# `npm run build` = `prisma generate && nest build`
RUN npm run build

# =============================================================================
# Production dependencies only
# =============================================================================
FROM base AS prod-deps

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# =============================================================================
# Runtime image
# =============================================================================
FROM base AS production

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Kept in the image so the entrypoint can run `prisma migrate deploy`
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY package.json ./
COPY docker/entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p /app/uploads/profile-images \
    && chown -R node:node /app/uploads

# Run as the non-root user shipped with the Node image
USER node

ENV PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# dumb-init as PID 1 so SIGTERM reaches Node and shutdown hooks run
ENTRYPOINT ["dumb-init", "--", "/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
