# One image for a Browse Local instance (decision 0033): the web app by default, the worker with
#   docker run <image> worker
# Settings come from environment variables; see .env.example.

FROM node:24-slim AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false

# Install every workspace's dependencies from the lockfile.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/rules/package.json packages/rules/
COPY packages/db/package.json packages/db/
COPY packages/mail/package.json packages/mail/
COPY packages/messages/package.json packages/messages/
COPY tools/seed/package.json tools/seed/
RUN npm ci

# Build the web app.
FROM deps AS build
COPY . .
RUN npm run build

# Production dependencies only.
FROM deps AS prod-deps
RUN npm prune --omit=dev

FROM base AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 STORAGE_DIR=/app/data/storage
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/package.json ./package.json
COPY apps/worker apps/worker
COPY packages packages
COPY tools tools
COPY samples samples
COPY --from=build /app/apps/web/package.json apps/web/package.json
COPY --from=build /app/apps/web/dist apps/web/dist
COPY docker-entrypoint.sh /usr/local/bin/browse-local
RUN chmod +x /usr/local/bin/browse-local && mkdir -p /app/data/storage && chown -R node:node /app
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["browse-local"]
CMD ["web"]
