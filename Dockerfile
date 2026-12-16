# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=""
ARG VITE_TELEGRAM_CHECKOUT_ENABLED=true
ARG VITE_SELLER_TELEGRAM_USERNAME=""

ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_TELEGRAM_CHECKOUT_ENABLED=${VITE_TELEGRAM_CHECKOUT_ENABLED}
ENV VITE_SELLER_TELEGRAM_USERNAME=${VITE_SELLER_TELEGRAM_USERNAME}

RUN npm run build -- --base=/


FROM caddy:2-alpine AS runtime

COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -T 3 -O /dev/null http://127.0.0.1:8081/healthz || exit 1
