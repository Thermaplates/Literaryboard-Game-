# ==============================================================================
# Literary Board — Production Dockerfile (Hugging Face Spaces & Local Docker)
# Compatible with Hugging Face Spaces (PORT=7860, non-root UID 1000)
# and local Docker + Cloudflare Tunnel.
# ==============================================================================
FROM node:20-slim

WORKDIR /app

# Copy workspace manifests first for optimal layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/client/package.json apps/client/tsconfig.json ./apps/client/
COPY apps/server/package.json apps/server/tsconfig.json ./apps/server/

# Install all workspace dependencies
RUN npm ci

# Copy source code & game data (factions, campaign, conquest settings, uploads)
COPY packages/shared ./packages/shared
COPY apps/client ./apps/client
COPY apps/server ./apps/server

# Build shared types, Vite React client, and Colyseus/Express server
RUN npm run build

# Ensure data & uploads directories are writable by non-root user (HF Spaces UID 1000)
RUN mkdir -p /app/apps/server/data/uploads/art \
             /app/apps/server/data/uploads/borders \
             /app/apps/server/data/uploads/audio \
    && chmod -R 777 /app/apps/server/data

# Hugging Face Spaces expects port 7860 by default
ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["npm", "start"]
