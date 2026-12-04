# Phase 2: pilot backup and restore drill

This drill assumes the pilot has an owner account and no active workflows, real credentials, or customer data. Do not make changes in the editor during the snapshot. The two logical dumps and the volume archive are separate snapshots; for a running deployment, plan a coordinated backup window instead. Run the commands on the Linux VM using Bash.

## 1. Take a restricted backup

```bash
(
  set -euo pipefail
  umask 077
  cd "$HOME/opsflow-pilot"
  mkdir -p "$HOME/opsflow-backups"
  snapshot=$(mktemp -d "$HOME/opsflow-backups/pilot-XXXXXXXX")

  sudo docker compose exec -T postgres pg_dump -U postgres -Fc n8n > "$snapshot/n8n.dump"
  sudo docker compose exec -T postgres pg_dump -U postgres -Fc opsflow > "$snapshot/opsflow.dump"
  sudo docker compose exec -T n8n tar -C /home/node/.n8n -czf - . > "$snapshot/n8n-data.tgz"
  install -m 600 .env "$snapshot/.env"
  cp compose.yaml 10-init.sh "$snapshot/"

  cd "$snapshot"
  sha256sum n8n.dump opsflow.dump n8n-data.tgz .env compose.yaml 10-init.sh > SHA256SUMS
  printf 'Backup directory: %s\n' "$snapshot"
)
```

The backup contains an encryption key, database passwords and authentication data. Do not upload it to GitHub or Slack, or leave it on shared storage. The permissions above restrict local access but do not encrypt the archive. Keep a separate encrypted backup in an approved location before relying on this system for real work.

## 2. Restore into a separate Compose project

In the first line, replace the example path with the backup directory printed above. Run this only against the pilot backup described above. The drill uses new volumes and host port `15678`; it does not change the live pilot's containers, configuration or port.

```bash
(
  set -euo pipefail
  umask 077
  snapshot="$HOME/opsflow-backups/pilot-REPLACE_ME"
  (cd "$snapshot" && sha256sum -c SHA256SUMS)

  mkdir -m 700 "$HOME/opsflow-restore-drill"
  cd "$HOME/opsflow-restore-drill"
  cp "$snapshot/compose.yaml" "$snapshot/10-init.sh" .
  chmod 644 10-init.sh
  install -m 600 "$snapshot/.env" .env

  sed -i 's/127\.0\.0\.1:5678:5678/127.0.0.1:15678:5678/' compose.yaml
  sed -i '/N8N_HOST: localhost/a\      N8N_EDITOR_BASE_URL: http://localhost:15678/' compose.yaml
  drill() { sudo docker compose -p opsflow-restore-drill "$@"; }
  drill config --quiet
  drill up -d --wait --wait-timeout 180 postgres

  drill exec -T postgres pg_restore -U postgres --exit-on-error -d n8n < "$snapshot/n8n.dump"
  drill exec -T postgres pg_restore -U postgres --exit-on-error -d opsflow < "$snapshot/opsflow.dump"
  drill run --rm --no-deps -T --entrypoint tar n8n -C /home/node/.n8n -xzf - < "$snapshot/n8n-data.tgz"
  drill up -d n8n
  drill ps

  curl --retry 12 --retry-all-errors --retry-delay 2 -fsS http://127.0.0.1:15678/healthz/readiness
  printf '\nLive pilot: '
  curl -fsS http://127.0.0.1:5678/healthz/readiness
  printf '\n'
)
```

PostgreSQL creates the two roles and databases from the pilot initialization script before restore. Database dumps alone do not recreate global roles. If the drill fails partway through, stop and inspect it rather than relaunching the restore over partially restored databases.

## 3. Verify and stop the drill

- Keep the existing Windows Tabby rule for `5678`. Add a second local rule on the private VM profile: Windows `127.0.0.1:15678` to VM `127.0.0.1:15678`. Reopen the saved profile. Do not open a cloud firewall port.
- Open `http://localhost:15678` in the Windows browser. Use a separate browser profile or private window to avoid mixing the two instances' cookies. An ordinary sign-in screen rather than the first-time setup screen is expected. Sign in as the original pilot owner and confirm that the workflow list loads. Do not activate workflows in the restore instance.
- Both readiness checks must pass, and the restored instance must accept the pilot owner login. This proves the pilot data can be restored on this VM, not that a real connector credential was decrypted or that an off-host recovery has been exercised.
- After verification, stop the drill so the second instance no longer runs. This preserves the test volumes and backup; it does not stop the primary pilot.

```bash
cd "$HOME/opsflow-restore-drill"
sudo docker compose -p opsflow-restore-drill stop
```

References: [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html), [n8n encryption key](https://docs.n8n.io/hosting/configuration/configuration-examples/encryption-key/).
