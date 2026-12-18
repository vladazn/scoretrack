# syntax=docker/dockerfile:1
#
# Production image for Cloud Run.
#
# The app is built against Postgres (Cloud SQL): scripts/to-postgres.mjs flips
# the one provider line in the Prisma schema, which is the only thing that
# differs from the SQLite setup used in local development.

FROM node:22-slim AS base
# Prisma's query engine needs OpenSSL; node:*-slim does not ship it.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------------------------------------------------------------- dependencies
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------------- build
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Point Prisma at Postgres before generating the client: the generated client
# is provider-specific, so this has to happen before `next build`.
RUN node scripts/to-postgres.mjs \
 && cp prisma/schema.postgres.prisma prisma/schema.prisma

# A syntactically valid URL is enough to generate and build; nothing connects.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npm run build

# ----------------------------------------------------------------- runtime
FROM base AS runtime
ENV NODE_ENV=production
# Cloud Run injects PORT; default to its usual value for local `docker run`.
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

# next.config.ts sets output:"standalone", so this is a self-contained server
# with only the node_modules it actually traced.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Prisma is in serverExternalPackages, so it is not bundled — copy the
# generated client and its engine binary explicitly rather than relying on
# Next's file tracing to have picked up the engine.
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client
# Shipped so `prisma migrate deploy` can be run as a release step.
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules/prisma ./node_modules/prisma

USER node
EXPOSE 8080
CMD ["node", "server.js"]
