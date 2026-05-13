# 与 package-lock 中 playwright 主版本一致（见 ARG）；构建失败时可改 tag：docker pull mcr.microsoft.com/playwright --all-tags
ARG PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.59.1-noble
FROM ${PLAYWRIGHT_IMAGE}

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY config ./config

RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
# 容器内使用镜像自带 Chromium，勿设 PLAYWRIGHT_CHANNEL=chrome
ENV PLAYWRIGHT_CHANNEL=

CMD ["node", "dist/index.js"]
