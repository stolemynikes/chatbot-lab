# Kasper as a container, for Synology Container Manager (or any other Docker host).
# Built and started by docker-compose.yml. See docs/synology-nl.md.
FROM node:24-slim

WORKDIR /app
ENV NODE_ENV=production
# Less RAM on the NAS: Node cleans up sooner instead of growing (Kasper only passes short texts around)
ENV NODE_OPTIONS="--max-old-space-size=128 --max-semi-space-size=2"

# Install the packages first, so a rebuild after a code change is fast
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# The folder for panel settings and the logbook (a Docker volume, see docker-compose.yml), owned by the app user
RUN mkdir -p /app/data && chown node:node /app/data

# Never run as root (docker-compose.yml sets the DSM user that owns the project folder)
USER node

EXPOSE 8090

# Container Manager shows the app as "unhealthy" when it stops answering.
# Plain bash instead of a second Node process: asking "are you there?" every minute then costs almost no RAM.
HEALTHCHECK --interval=1m --timeout=10s --start-period=30s \
    CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/${PORT:-8090} && printf "GET /health HTTP/1.0\r\n\r\n" >&3 && head -n 1 <&3 | grep -q " 200 "'

CMD ["node", "index.js"]
