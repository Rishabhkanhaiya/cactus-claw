FROM node:24-alpine AS server-builder
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --ignore-scripts
COPY server/tsconfig.json ./
COPY server/api ./api
COPY server/worker ./worker
COPY server/admin ./admin
COPY server/db ./db
COPY server/shared ./shared
COPY shared ./parent-shared
RUN mkdir -p /shared && cp ./parent-shared/plans.json /shared/plans.json && npm run build

FROM node:24-alpine AS web-builder
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/index.html web/vite.config.ts ./
COPY web/src ./src
RUN npm run build

FROM node:24-alpine AS admin-web-builder
WORKDIR /admin-web
COPY admin-web/package.json admin-web/package-lock.json ./
RUN npm ci
COPY admin-web/index.html admin-web/vite.config.ts ./
COPY admin-web/src ./src
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=server-builder /app/dist ./dist
COPY shared/plans.json /shared/plans.json
COPY server/db/migrations ./dist/db/migrations
COPY --from=web-builder /web/dist /web/dist
COPY --from=admin-web-builder /admin-web/dist /admin-web/dist
USER node
CMD ["node", "dist/api/index.js"]
