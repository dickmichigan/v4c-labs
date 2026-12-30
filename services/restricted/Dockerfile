FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3-pip \
  && rm -rf /var/lib/apt/lists/*
# YouTube, TikTok and Vimeo often break older versions. If every video fails, raise this and deploy again.
# curl-cffi makes it look like a browser to TikTok and Vimeo, which may refuse it otherwise.
RUN pip install --no-cache-dir --break-system-packages "yt-dlp[default,curl-cffi]==2026.12.12"
WORKDIR /app
COPY package.json server.js ./
CMD ["node", "server.js"]
