# Multi-stage Dockerfile para BINGO Rosa Blanca + 8 Minijuegos
# Compatible con Render, Railway, Fly.io y Google Cloud Run

FROM node:20-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

FROM node:20-alpine
WORKDIR /app/server
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/ ./
COPY --from=client-builder /app/client/dist /app/client/dist

EXPOSE 3001
CMD ["node", "index.js"]
