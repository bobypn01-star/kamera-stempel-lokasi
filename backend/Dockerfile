FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV NODE_ENV=production DATA_DIR=/data/sessions
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
