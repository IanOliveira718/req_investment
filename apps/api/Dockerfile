# syntax=docker/dockerfile:1
# Build: docker build -f apps/api/Dockerfile -t reqinv-api .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm prisma generate && pnpm nx build api --configuration=production

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN corepack enable
COPY --from=build /repo/dist/apps/api/package.json ./package.json
COPY --from=build /repo/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=build /repo/prisma ./prisma
RUN pnpm install --prod --no-frozen-lockfile && pnpm dlx prisma@6.19.3 generate --schema prisma/schema.prisma
COPY --from=build /repo/dist/apps/api ./
# Usuário não-root (Seção 15).
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/health/live || exit 1
CMD ["node", "main.js"]
