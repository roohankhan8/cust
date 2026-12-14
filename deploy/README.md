# Staging release

This setup targets one Linux amd64 host with Docker Compose v2, Python 3.9 or later and a separate PostgreSQL database. Use synthetic orders and addresses. Staging writes mail to the logs and shares invoices between the web, worker and scheduler through the `cust-staging_storage` volume. Restrict access to logs and backups.

## Prepare the host

Point a dedicated DNS name at the host and allow inbound TCP ports 80 and 443 for Caddy. The app trusts only the proxy at 172.29.241.2. The Docker network uses 172.29.241.0/24. If that range overlaps another network, change the subnet, allocation range, proxy address and TRUSTED_PROXY_IP together. Keep the staging database private and reachable from the containers.

Create `deploy/.env` with mode 0600 outside version control. Use a stable key generated once per environment with `openssl rand -base64 32` and prepend `base64:`. Use a dedicated database role with migration privileges only on the staging schema. URL-encode credentials and configure TLS for the database provider.

```dotenv
STORE_HOST=store.staging.example.com
STAGING_APP_KEY=base64:REPLACE_WITH_GENERATED_KEY
STAGING_DATABASE_URL=postgres://ROLE:PASSWORD@HOST:5432/storefront
```

## Back up and check restoration

CI restores a dump of its disposable PostgreSQL database into a separate database, compares migration counts and queries the order history table. This checks the backup commands and schema. The staging rehearsal below also checks real data and invoice storage.

Before applying migrations, take a database snapshot and back up the storage volume. Rehearse a restore into an empty, isolated database with the same PostgreSQL major version. With credentials supplied through PostgreSQL service definitions, run the following commands.

```sh
pg_dump --dbname=service=cust_staging --format=custom --file=staging.dump
pg_restore --dbname=service=cust_restore_test --no-owner --no-privileges --exit-on-error staging.dump
psql service=cust_restore_test -c 'SELECT count(*) FROM orders'
```

Compare the restored order count with the snapshot and check that stored invoices are readable. Keep backups outside the build directory. For incompatible migrations, schedule downtime and stop writes before taking the snapshot.

## Build and deploy

After the CI checks pass, the release job builds the Linux image and tests it with disposable PostgreSQL. Push builds retain the image, checksum and deployment files for 14 days. Download and extract the artifact from the trusted commit. Keep the previous release image and deployment files available separately. Use the full 40-character commit SHA from that run.

```sh
sha256sum -c cust.tar.gz.sha256
docker load -i cust.tar.gz
python3 deploy/release.py deploy "$COMMIT_SHA"
```

For a local build from a clean checkout on Linux amd64, use `docker build -t "cust:$(git rev-parse HEAD)" .`. Deploy only after checking the image against an isolated database.

The release script checks the local image and Compose configuration, runs migrations once, then starts web, worker, scheduler and Caddy. An unsuccessful migration stops the rollout. The web health check queries the order history table through `/api/ready`. The separate `/up` endpoint checks liveness. Verify the public URL independently.

```sh
python3 deploy/release.py smoke https://store.staging.example.com
```

## Roll back

An unsuccessful smoke test returns a nonzero exit code and leaves the stack available for inspection. Export `STORE_IMAGE=cust:$COMMIT_SHA` and inspect `docker compose -f deploy/compose.yaml ps` and the private logs. If the previous binary supports the migrated schema, use the previous release directory with the same staging environment.

```sh
python3 deploy/release.py rollback "$PREVIOUS_COMMIT_SHA"
```

Rollback switches all application processes and repeats the smoke checks. It skips migrations. For incompatible database changes, stop traffic and workers, preserve new writes, then apply a corrective forward migration or restore into a separate database and reconcile changes before switching the connection. Never reset the live schema or remove the storage volume as part of rollback.
