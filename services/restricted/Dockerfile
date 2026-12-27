FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3-pip \
  && rm -rf /var/lib/apt/lists/*
# YouTube often breaks older versions. If every video fails, raise this and deploy again.
RUN pip install --no-cache-dir --break-system-packages "yt-dlp[default]==2026.12.12"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
CMD ["node", "server.js"]
