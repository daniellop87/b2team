FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server server
COPY scripts scripts
COPY public public
RUN mkdir -p /datos /copias && chown node:node /datos /copias
USER node
ARG VERSION=
ENV VERSION=$VERSION
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD ["node", "scripts/salud.js"]
CMD ["node", "server/index.js"]
