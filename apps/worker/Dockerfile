# syntax=docker/dockerfile:1
# Build: docker build -f apps/worker/Dockerfile -t reqinv-worker .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm prisma generate && pnpm nx build worker --configuration=production

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN corepack enable
COPY --from=build /repo/dist/apps/worker/package.json ./package.json
COPY --from=build /repo/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=build /repo/prisma ./prisma
RUN pnpm install --prod --no-frozen-lockfile && pnpm dlx prisma@6.19.3 generate --schema prisma/schema.prisma
COPY --from=build /repo/dist/apps/worker ./
USER node
# Worker não expõe HTTP: o healthcheck confere apenas se o processo está vivo.
HEALTHCHECK --interval=30s --timeout=5s CMD pgrep -f "node main.js" > /dev/null || exit 1
CMD ["node", "main.js"]
