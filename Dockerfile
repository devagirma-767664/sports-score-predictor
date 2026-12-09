# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/client/package.json apps/client/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY apps apps
COPY packages packages
RUN npm run build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/client/package.json apps/client/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/client/dist apps/client/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY apps/client/public/assets/all-sport-logo.webp apps/client/public/assets/all-sport-logo.webp
COPY apps/client/public/assets/noto-sans-ethiopic-bold.ttf apps/client/public/assets/noto-sans-ethiopic-bold.ttf
COPY apps/client/public/assets/noto-sans-bold.ttf apps/client/public/assets/noto-sans-bold.ttf
# Keep the same font available to Pango/fontconfig as a fallback in case an
# SVG renderer declines to load the embedded TrueType data URL.
COPY apps/client/public/assets/noto-sans-ethiopic-bold.ttf /usr/local/share/fonts/NotoSansEthiopic-Bold.ttf
COPY apps/client/public/assets/noto-sans-bold.ttf /usr/local/share/fonts/NotoSans-Bold.ttf
COPY apps/api/db apps/api/db
COPY deploy/migrate.mjs deploy/migrate.mjs

EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]

FROM nginx:1.27-alpine AS web

COPY deploy/container.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/client/dist /srv
