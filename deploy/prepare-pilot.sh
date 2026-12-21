#!/usr/bin/env bash
# Generate OpsFlow's pilot Compose files. Does not install or start containers.
set -euo pipefail
umask 077

if (( $# != 1 )); then
  printf 'Usage: bash %s NEW_DIRECTORY\n' "$0" >&2
  exit 2
fi
command -v openssl >/dev/null
mkdir -m 700 -- "$1"
cd -- "$1"
{
  printf 'POSTGRES_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'N8N_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'OPSFLOW_N8N_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'N8N_ENCRYPTION_KEY=%s\n' "$(openssl rand -hex 32)"
} > .env

cat > compose.yaml <<'YAML'
services:
  postgres:
    image: pgvector/pgvector:1.0.0-pg17-trixie
    restart: unless-stopped
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_ADMIN_PASSWORD:?required}
      N8N_DB_PASSWORD: ${N8N_DB_PASSWORD:?required}
      OPSFLOW_N8N_DB_PASSWORD: ${OPSFLOW_N8N_DB_PASSWORD:?required}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./10-init.sh:/docker-entrypoint-initdb.d/10-init.sh:ro,Z
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U postgres -d postgres"]
      interval: 5s
      timeout: 3s
      retries: 30
  n8n:
    image: docker.n8n.io/n8nio/n8n:3.4.4
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    ports:
      - "127.0.0.1:5678:5678"
    environment:
      DB_TYPE: postgresdb
      DB_POSTGRESDB_HOST: postgres
      DB_POSTGRESDB_DATABASE: n8n
      DB_POSTGRESDB_USER: n8n_app
      DB_POSTGRESDB_PASSWORD: ${N8N_DB_PASSWORD:?required}
      N8N_ENCRYPTION_KEY: ${N8N_ENCRYPTION_KEY:?required}
      N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS: "true"
      N8N_HOST: localhost
      N8N_LISTEN_ADDRESS: 0.0.0.0
      N8N_PROTOCOL: http
      N8N_DIAGNOSTICS_ENABLED: "false"
      N8N_PERSONALIZATION_ENABLED: "false"
      TZ: Asia/Seoul
      GENERIC_TIMEZONE: Asia/Seoul
    volumes:
      - n8n_data:/home/node/.n8n
volumes:
  pg_data:
  n8n_data:
YAML

cat > 10-init.sh <<'INIT'
# Sourced by the official Postgres image the first time the data volume is empty.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\getenv n8n_password N8N_DB_PASSWORD
\getenv opsflow_password OPSFLOW_N8N_DB_PASSWORD
CREATE ROLE n8n_app LOGIN PASSWORD :'n8n_password';
CREATE ROLE opsflow_n8n LOGIN PASSWORD :'opsflow_password';
CREATE DATABASE n8n OWNER n8n_app;
CREATE DATABASE opsflow OWNER opsflow_n8n;
REVOKE CONNECT, TEMPORARY ON DATABASE n8n FROM PUBLIC;
REVOKE CONNECT, TEMPORARY ON DATABASE opsflow FROM PUBLIC;
SQL
INIT

# The Postgres entrypoint drops privileges before sourcing this bind-mounted script.
# Ensure the container's postgres user can read it; the script contains no secrets.
chmod 644 10-init.sh
printf '%s\n' 'Prepared compose.yaml, 10-init.sh, and private .env; no containers started.'
