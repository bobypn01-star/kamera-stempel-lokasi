FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
ENV NODE_ENV=production DATA_DIR=/data/sessions
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
