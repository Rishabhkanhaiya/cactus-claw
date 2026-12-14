FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY api ./api
COPY worker ./worker
COPY admin ./admin
COPY db ./db
COPY shared ./shared
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY db/migrations ./dist/db/migrations
USER node
CMD ["node", "dist/api/index.js"]
