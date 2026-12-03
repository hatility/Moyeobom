# 모여봄 0.1.0 — Node 서버 하나로 화면 · API · 저장 (node:sqlite, 따로 설치하는 것 없음)
# 1단계: 글꼴(IBM Plex Sans KR)과 아이콘(Lucide)을 받아 public/vendor 로. 바깥 사이트를 부르지 않게 사이트 안에 넣어요.
FROM node:24-alpine AS vendor
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY scripts/vendor.mjs scripts/
RUN mkdir -p public && node scripts/vendor.mjs

# 2단계: 실행 (루트 아닌 사용자, 데이터는 /data 볼륨)
FROM node:24-alpine
WORKDIR /app
# UV_THREADPOOL_SIZE: 비밀번호 계산(scrypt)을 한 번에 8개까지 (기본 4) — 동접 5,000 로그인 몰림에서 줄이 길었어요 · 하나에 16MB 라 많아도 128MB
ENV NODE_ENV=production DATA_DIR=/data LISTEN_PORT=8080 NODE_OPTIONS=--disable-warning=ExperimentalWarning UV_THREADPOOL_SIZE=8
COPY package.json server.mjs ./
COPY lib ./lib
COPY scripts/restore.mjs ./scripts/
COPY public ./public
COPY --from=vendor /app/public/vendor ./public/vendor
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "server.mjs"]
