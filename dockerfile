# ---------- 1) Builder ----------
FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache ca-certificates openssl && update-ca-certificates

ARG DUMMY_DATABASE_URL="postgresql://user:pass@localhost:5432/dummydb?schema=public"
ENV DATABASE_URL=$DUMMY_DATABASE_URL
ARG DUMMY_OPENAI_API_KEY="dummy-openai-key"
ENV OPENAI_API_KEY=$DUMMY_OPENAI_API_KEY

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

RUN npx prisma generate
RUN npm run build

# remove dev deps after build (smaller + fewer packages)
RUN npm prune --omit=dev


# ---------- 2) Runner ----------
FROM node:20-alpine AS runner
WORKDIR /app

RUN apk add --no-cache ca-certificates openssl && update-ca-certificates

# Trust AWS RDS CA bundle (Sydney)
COPY certs/rds-ca-bundle.pem /usr/local/share/ca-certificates/rds-ca-bundle.crt
RUN update-ca-certificates

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

EXPOSE 3000

# run as non-root (node user exists in node image)
USER node

CMD ["sh","-lc","npm start"]
