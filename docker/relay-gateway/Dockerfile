# Relay authorization gateway (apps/relay-gateway) for Games by Tinzia-Labs.
#
# Bundles the gateway (with the engine's access policy and the CLASP codec) into one
# ESM file, then runs it on a slim Node image as an unprivileged user. Browsers reach it
# through Caddy at /clasp; it is the only thing that talks to the relay.

# Same digest-pinned base as the app image (docker/Dockerfile).
ARG NODE_IMAGE=node:22-alpine@sha256:968df39aedcea65eeb078fb336ed7191baf48f972b4479711397108be0966920

FROM ${NODE_IMAGE} AS build
RUN corepack enable
WORKDIR /app
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile --filter @doot-games/relay-gateway...
RUN pnpm --filter @doot-games/relay-gateway build

FROM ${NODE_IMAGE} AS run
ENV NODE_ENV=production \
    PORT=7331 \
    HOST=0.0.0.0 \
    GATEWAY_SECRET_FILE=/var/lib/relay-gateway/secret \
    GATEWAY_STATE_FILE=/var/lib/relay-gateway/state.json
WORKDIR /srv
# su-exec: start as root only to fix ownership of the bind-mounted data directory
# (Docker creates a missing host directory as root), then run as `node`.
RUN apk add --no-cache su-exec
COPY --from=build /app/apps/relay-gateway/dist/main.mjs ./main.mjs
RUN mkdir -p /var/lib/relay-gateway && chown node:node /var/lib/relay-gateway
EXPOSE 7331
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:7331/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "chown -R node:node /var/lib/relay-gateway && chmod 700 /var/lib/relay-gateway && exec su-exec node node /srv/main.mjs"]
