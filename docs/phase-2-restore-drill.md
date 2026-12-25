# Phase 1C: backup and restore drill

[English](#phase-1c-backup-and-restore-drill) · [한국어](#한국어)

This drill assumes a fresh setup with an owner account and no active workflows, real credentials, or customer data ([Phase 1C, step 1C.5](phases/phase-1c.md#1c5-back-up-and-run-the-restore-drill)). Do not make changes in the editor during the snapshot. The two logical dumps and the volume archive are separate snapshots; for a running deployment, plan a coordinated backup window instead. Run the commands on the Linux VM using Bash.

## 1. Take a restricted backup

```bash
(
  set -euo pipefail
  umask 077
  cd <OPS_DIR>
  mkdir -p "$HOME/opsflow-backups"
  snapshot=$(mktemp -d "$HOME/opsflow-backups/opsflow-XXXXXXXX")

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

In the first line, replace the example path with the backup directory printed above. Run this only against the backup made above. The drill uses new volumes and host port `15678`; it does not change the original containers, configuration or port.

```bash
(
  set -euo pipefail
  umask 077
  snapshot="$HOME/opsflow-backups/opsflow-REPLACE_ME"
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
  printf '\nOriginal: '
  curl -fsS http://127.0.0.1:5678/healthz/readiness
  printf '\n'
)
```

PostgreSQL creates the two roles and databases from the initialization script before restore. Database dumps alone do not recreate global roles. A dump taken after [step 1C.6](phases/phase-1c.md#1c6-create-the-database-role-for-backend) also needs the role `opsflow_backend`: before the two `pg_restore` lines run `drill exec -T postgres psql -U postgres -c "CREATE ROLE opsflow_backend LOGIN;"`. If the drill fails partway through, stop and inspect it rather than relaunching the restore over partially restored databases.

## 3. Verify and stop the drill

- Keep the existing Windows Tabby rule for `5678`. Add a second local rule on the private VM profile: Windows `127.0.0.1:15678` to VM `127.0.0.1:15678`. Reopen the saved profile. Do not open a cloud firewall port.
- Open `http://localhost:15678` in the Windows browser. Use a separate browser profile or private window to avoid mixing the two instances' cookies. An ordinary sign-in screen rather than the first-time setup screen is expected. Sign in as the original owner and confirm that the workflow list loads. Do not activate workflows in the restore instance.
- Both readiness checks must pass, and the restored instance must accept the original owner login. This proves the data can be restored on this VM, not that a real connector credential was decrypted or that an off-host recovery has been exercised.
- After verification, stop the drill so the second instance no longer runs. This preserves the test volumes and backup; it does not stop the original.

```bash
cd "$HOME/opsflow-restore-drill"
sudo docker compose -p opsflow-restore-drill stop
```

References: [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html), [n8n encryption key](https://docs.n8n.io/hosting/configuration/configuration-examples/encryption-key/).

---

## 한국어

이 가이드는 n8n Owner 계정만 만들어 둔 새 환경을 기준으로 합니다([Phase 1C의 1C.5](phases/phase-1c.md#1c5-백업과-복원-시험)). 활성 워크플로, 실제 연동 인증 정보, 고객 데이터가 있다면 이 절차를 그대로 실행하지 마세요. 백업 중에는 n8n 화면에서 설정이나 워크플로를 변경하지 마세요. DB 두 개와 n8n 볼륨은 각각 다른 시점에 백업되므로, 실운영 환경에서는 작업을 멈추는 등 백업 시점을 맞추는 절차가 필요합니다.

### 1. VM에서 백업 만들기

Tabby에서 Private VM에 접속한 뒤 아래 명령을 실행하세요. PostgreSQL의 `n8n`·`opsflow` DB, n8n 데이터 볼륨, 암호화 키가 담긴 `.env`를 별도 폴더에 보관합니다. 마지막에 출력되는 `Backup directory:` 뒤 경로를 다음 단계에 사용하세요.

```bash
(
  set -euo pipefail
  umask 077
  cd <OPS_DIR>
  mkdir -p "$HOME/opsflow-backups"
  snapshot=$(mktemp -d "$HOME/opsflow-backups/opsflow-XXXXXXXX")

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

백업에는 DB 비밀번호, n8n 암호화 키, 계정 인증 데이터가 들어 있어요. 위 명령은 다른 사용자가 파일을 읽지 못하도록 권한을 제한하지만, 백업 파일을 암호화하지는 않습니다. Slack, GitHub, 공용 저장소에 올리지 마세요. 실제 업무에 사용하기 전에는 승인된 별도 위치에 암호화된 백업도 보관하세요.

### 2. 원본과 별도로 복원하기

아래 `snapshot=` 줄의 예시 경로를 1번에서 출력된 실제 백업 경로로 바꿔서 *같은 VM*에서 실행하세요. 복원본은 새 Compose 프로젝트·볼륨과 로컬 포트 `15678`을 쓰므로, 원본의 설정·컨테이너·`5678` 포트는 변경하지 않습니다.

```bash
(
  set -euo pipefail
  umask 077
  snapshot="$HOME/opsflow-backups/opsflow-REPLACE_ME"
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
  printf '\nOriginal: '
  curl -fsS http://127.0.0.1:5678/healthz/readiness
  printf '\n'
)
```

복원용 PostgreSQL은 먼저 초기화 스크립트로 DB 두 개와 접속 계정을 만듭니다. DB 덤프만으로는 서버 수준의 계정이 복원되지 않기 때문이에요. [1C.6](phases/phase-1c.md#1c6-backend용-db-계정-만들기) 이후에 만든 덤프는 `opsflow_backend` 계정도 필요하므로, `pg_restore` 두 줄 앞에서 `drill exec -T postgres psql -U postgres -c "CREATE ROLE opsflow_backend LOGIN;"`을 실행하세요. 중간에 실패하면 그대로 재실행하지 말고 어느 명령에서 멈췄는지 확인하세요. 일부만 복원된 DB에 같은 덤프를 다시 넣으면 오류가 날 수 있어요.

### 3. Windows에서 로그인 확인 후 복원본 중지하기

1. Windows의 Tabby에서 *Private VM 프로필*을 편집하세요. 기존 `5678` 규칙은 그대로 두고, 로컬 `127.0.0.1:15678` → 대상 `127.0.0.1:15678` 규칙을 추가하세요. 기존 VM 탭을 모두 닫고 저장된 프로필로 다시 연결하세요. Bastion이나 VM의 보안 규칙에 포트를 열 필요는 없습니다.
2. Windows 브라우저의 시크릿 창에서 `http://localhost:15678`을 여세요. 초기 계정 등록 화면이 아니라 로그인 화면이 나와야 합니다. 새 계정을 만들지 말고 *원본에서 만든 Owner 계정*으로 로그인한 뒤 워크플로 목록이 뜨는지 확인하세요. 복원본에서 워크플로를 활성화하지 마세요.
3. *원본·복원본 모두 readiness 성공 + 복원본에서 기존 Owner 로그인 성공*이면 통과입니다. 같은 VM에서 데이터를 복원할 수 있음을 확인한 것이고, 실제 연동 인증 정보의 복호화나 다른 VM에서의 재해 복구까지 검증한 것은 아닙니다.
4. 확인이 끝나면 VM에서 아래 명령으로 *복원본만* 중지하세요. 원본 n8n은 계속 실행되고 백업과 복원용 볼륨은 남습니다.

```bash
cd "$HOME/opsflow-restore-drill"
sudo docker compose -p opsflow-restore-drill stop
```

공식 참고 문서: [PostgreSQL 백업(pg_dump)](https://www.postgresql.org/docs/17/app-pgdump.html), [PostgreSQL 복원(pg_restore)](https://www.postgresql.org/docs/17/app-pgrestore.html), [n8n 암호화 키](https://docs.n8n.io/hosting/configuration/configuration-examples/encryption-key/).
