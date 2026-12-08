FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY packages/unsigned-buffer ./packages/unsigned-buffer
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY scripts ./scripts
USER node
CMD ["node", "scripts/hosted-worker.mjs"]
