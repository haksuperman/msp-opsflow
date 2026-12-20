# OpsFlow 설정 API(Phase 5F). 파일럿에서는 <PILOT_DIR>/admin-api에 이 폴더를 복사해 Compose가 빌드한다.
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
USER node
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:8090/healthz >/dev/null || exit 1
CMD ["node", "src/server.js"]
