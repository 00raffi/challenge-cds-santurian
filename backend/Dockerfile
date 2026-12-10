FROM node:22-alpine

# Prisma necesita OpenSSL en Alpine Linux
RUN apk add --no-cache openssl

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

EXPOSE 4000

# Al iniciar aplica migraciones pendientes, asegura el primer ADMIN (idempotente) y arranca Express
CMD ["sh", "-c", "npx prisma migrate deploy && npm run db:seed && exec node dist/index.js"]
