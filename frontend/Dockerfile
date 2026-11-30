# syntax=docker/dockerfile:1

# Stage 1: Build Angular SSR application
FROM node:22-alpine AS builder
WORKDIR /workspace

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build

# Stage 2: Minimal Node 22 SSR server
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

RUN addgroup -S servicehub && adduser -S servicehub -G servicehub
COPY --from=builder --chown=servicehub:servicehub /workspace/dist/app ./dist/app

USER servicehub
EXPOSE 4000

HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/ >/dev/null || exit 1

CMD ["node", "dist/app/server/server.mjs"]
