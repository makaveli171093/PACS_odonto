FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY pacs-backend/package*.json ./
RUN npm ci

COPY pacs-backend/prisma ./prisma
RUN npx prisma generate

COPY pacs-backend/tsconfig*.json pacs-backend/nest-cli.json ./
COPY pacs-backend/src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist

EXPOSE 3001
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
