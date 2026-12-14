FROM node:24-bookworm-slim AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit
COPY tsconfig.json vite.config.ts ./
COPY resources/ resources/
COPY public/favicon.ico public/favicon.ico
RUN npm run build && test -s public/build/manifest.json

FROM rust:1.99-bookworm AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock build.rs ./
COPY database/ database/
COPY src/ src/
RUN cargo build --locked --release --bin cust

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin storefront \
    && install -d -o storefront -g storefront /app/storage /app/storage/app /app/storage/logs
WORKDIR /app
COPY --from=builder /app/target/release/cust /usr/local/bin/cust
COPY --from=assets /app/public/ public/
COPY resources/views/ resources/views/
ENV APP_BASE_PATH=/app APP_ENV=production APP_DEBUG=false SERVER_HOST=0.0.0.0 SERVER_PORT=8000
USER 10001:10001
EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/cust"]
