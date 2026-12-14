# Stage 1 — build the widget JS bundle
FROM node:22-alpine AS builder

RUN npm install -g pnpm@9.15.0

WORKDIR /app

COPY package.json ./
RUN pnpm install

COPY . .
RUN pnpm run build

# Stage 2 — deploy image
# Contains only the built output + deploy script.
# On startup it runs deploy-to-silo.js, then exits (restart: no in compose).
FROM node:22-alpine AS deploy

RUN npm install -g pnpm@9.15.0

WORKDIR /app

# Only the S3-compatible client package is needed at deploy time
COPY package.json ./
RUN pnpm install --prod

# Copy built widget files
COPY --from=builder /app/dist ./dist


# Copy deploy script and entrypoint
COPY deploy-to-silo.js ./
COPY entrypoint.sh ./
RUN chmod +x entrypoint.sh && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

ENTRYPOINT ["./entrypoint.sh"]
