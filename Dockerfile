# syntax=docker/dockerfile:1

# RentalHRM production image
# - Next.js 16 (App Router) + Prisma 6 + SQLite
# - Multi-stage build: install deps once, build with dev deps, run with prod-only deps
# - Built locally from source only; no pre-built app image is pulled and nothing swaps it behind your back.
# - The SQLite database file and uploaded contract documents are expected to live on
#   mounted volumes (see docker-compose.yml) so they survive image rebuilds/restarts.
ARG NODE_VERSION=20-alpine

########## Base: OS packages needed by Prisma's query engine and sharp ##########
FROM node:${NODE_VERSION} AS base
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app
# `prisma generate` requires DATABASE_URL to be set (it validates the datasource
# block, even though generate itself never connects to it). These placeholders are
# never used to serve real traffic — docker-compose supplies the real values at run
# time. No AUTH_SECRET is baked into the image: when none is supplied, the app
# generates one on first start and keeps it on the data volume.
ENV DATABASE_URL="file:./build-placeholder.db"
ENV NEXTAUTH_URL="http://localhost"

########## deps: install every dependency (needed to build) ##########
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

########## builder: compile the Next.js app ##########
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

########## prod-deps: install production-only dependencies ##########
FROM base AS prod-deps
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY prisma ./prisma
RUN npx prisma generate

########## runner: minimal final image ##########
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Listens on port 80 inside the container (never published on the host; see docker-compose.yml).
ENV PORT=80
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs \
    && apk add --no-cache su-exec

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.js ./next.config.js
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Normalize line endings in case the script was ever edited on Windows, then make it
# executable; create the volume mount points with correct ownership up front. Docker
# seeds a fresh named volume from the image's directory — including its ownership —
# so these must exist and belong to `nextjs` before the volumes are created.
RUN sed -i 's/\r$//' ./docker-entrypoint.sh \
    && chmod +x ./docker-entrypoint.sh \
    && mkdir -p /app/data/uploads /app/data/maintenance \
    && chown -R nextjs:nodejs /app

# The entrypoint starts as root only to repair ownership of existing volumes (older
# releases left root-owned folders in them), then re-executes itself as `nextjs`
# via su-exec. The app server itself never runs as root.
EXPOSE 80

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npm", "run", "start"]
