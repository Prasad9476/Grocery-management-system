# ── Stage 1: build the React frontend ────────────────────────────────────────
FROM node:20-alpine AS client-build

WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/ ./
RUN npm run build

# ── Stage 2: run the Express backend and serve the built frontend ────────────
FROM node:20-slim

ENV NODE_ENV=production

WORKDIR /app

# Server runtime (better-sqlite3 ships prebuilt binaries for node:20-slim)
COPY server/package.json server/package-lock.json ./server/
WORKDIR /app/server
RUN npm ci --omit=dev

COPY server/src ./src
COPY server/migrations ./migrations
COPY server/scripts ./scripts

# Built frontend, mounted inside the server stage
COPY --from=client-build /app/client/dist /app/client/dist
ENV CLIENT_DIST_DIR=/app/client/dist

# Persistent database location (mounted as a volume at deploy time)
ENV DB_PATH=/var/lib/grocery/database.db
RUN mkdir -p /var/lib/grocery

EXPOSE 5000

# Apply schema migrations, ensure the default store + admin exist, then start.
CMD ["sh", "-c", "npm run migrate && npm run seed && npm start"]