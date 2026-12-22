# Phase 2 guide: n8n, PostgreSQL and restore drill

[English](#phase-2-guide-n8n-postgresql-and-restore-drill) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** n8n and PostgreSQL run with Docker Compose on the private VM, with separate databases for n8n and OpsFlow, and the original n8n Owner account exists.
- **Verified:** a restore into a separate Compose project on the same VM, including sign-in with the original Owner account. See the [rollout plan](../oci-rollout-plan.md#phase-2-n8n-postgresql-and-restore-drill).
- **Not verified:** recovery on another host, and decrypting and reusing real connector credentials.
- **Builds the whole database here.** Steps 2.6 and 2.7 create the second database role and every table once, so later phases only check that their tables exist.
- **Do not repeat on a running system.** The steps are for a fresh setup. Running the preparation script again in another folder creates new passwords and a new encryption key.

## Before you start

- Phase 1 is complete: you have a VM shell and the `5678` forward.
- Docker Engine with the Compose plugin is installed on the VM (`sudo docker compose version` prints a version).

## Steps

### 2.1 Generate the Compose files

- **Where:** VM shell.
- **Do:** clone the repository, then run [`deploy/prepare-pilot.sh`](../../deploy/prepare-pilot.sh) with a folder that does not exist yet. The script writes the Compose files and secrets; it starts nothing.
- **Paste:**

  ```bash
  git clone https://github.com/haksuperman/opsflow-repo.git ~/opsflow-repo
  bash ~/opsflow-repo/deploy/prepare-pilot.sh <OPS_DIR>
  ```

- **Success:** `Prepared compose.yaml, 10-init.sh, and private .env; no containers started.` The folder holds `compose.yaml`, `10-init.sh` and `.env`.
- **If it fails:**
  - `Usage: bash … NEW_DIRECTORY`: the folder argument is missing.
  - `mkdir: cannot create directory ... File exists`: the folder already exists and may hold a running system. Stop and do not delete it.
  - The script ends with no message: `openssl` is not installed.
- **Source:** Recorded (script in this repository).

> **Placeholder** `<OPS_DIR>`: the path of the new folder for this Compose project, for example `~/opsflow-ops`. Every later phase uses the same folder.
>
> **Two folders:** `~/opsflow-repo` is the shared code and guides from GitHub; it holds no secrets, nothing runs from it, and `git pull` updates it. `<OPS_DIR>` holds what belongs to this VM only: `.env` with its secrets, `compose.yaml`, and the files copied from the repository. The data is in the Docker volumes of this project. Back up `<OPS_DIR>` and database dumps; the repository can always be cloned again.

### 2.2 Start the containers

- **Where:** VM shell.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose up -d --wait
  curl -fsS http://127.0.0.1:5678/healthz/readiness; echo
  ```

- **Success:** Compose reports `postgres` healthy and `n8n` started, and the readiness call prints `{"status":"ok"}`.
- **If it fails:** run `sudo docker compose ps` and `sudo docker compose logs --tail 50 postgres n8n`. A failed `10-init.sh` shows in the postgres log on the first start only; after fixing it, the empty volume must be recreated, so do this only on a fresh setup.
- **Source:** Reconstructed from the script and the [restore drill](../phase-2-restore-drill.md).

### 2.3 Check the database separation

- **Where:** VM shell in `<OPS_DIR>`.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U postgres -Atc "select datname, pg_get_userbyid(datdba) from pg_database where datname in ('n8n','opsflow') order by 1"
  ```

- **Success:** two lines, `n8n|n8n_app` and `opsflow|opsflow_n8n`.
- **If it fails:** a missing line means `10-init.sh` did not run; see 2.2.
- **Source:** Reconstructed from the script.

### 2.4 Create the n8n Owner account

- **Where:** Windows browser, `http://localhost:5678` (through the Phase 1 forward).
- **Do:** on **Set up owner account**, enter the operator's email, name and a new password, then continue. Store the password in the approved password manager.
- **Success:** the n8n overview with an empty workflow list.
- **If it fails:** a sign-in screen instead of the setup screen means an Owner already exists. You are on an existing instance; do not create another account.
- **Source:** Reconstructed.

### 2.5 Back up and run the restore drill

- **Where:** VM shell, then the Windows browser.
- **Do:** follow the [restore drill](../phase-2-restore-drill.md) sections 1 to 3 in order. It contains the full commands, the extra `15678` forward and the stop command.
- **Success:** both readiness checks pass, and the restored instance accepts the original Owner sign-in.
- **Source:** Recorded ([verification commit](https://github.com/haksuperman/opsflow-repo/commit/905fe4b7)).

### 2.6 Create the database role for `backend`

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add a new password to `.env` without printing it, then create the role `opsflow_backend` as the database superuser. The settings page signs in to PostgreSQL with this role ([Phase 5F](phase-5f.md)), and migration 0007 grants rights to it. Do this after the restore drill; a dump taken later also needs this role before it can be restored.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo grep -q '^OPSFLOW_BACKEND_DB_PASSWORD=' .env || printf 'OPSFLOW_BACKEND_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_BACKEND_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_backend LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_backend;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -Atc "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_backend';"
  ```

- **Success:** `1`, `CREATE ROLE`, `GRANT`, then `opsflow_backend|t|f`.
- **If it fails:** `role "opsflow_backend" already exists`: the role was made before; go on to 2.7. If its password no longer matches `.env`, run the same `printf … |` line with `ALTER ROLE opsflow_backend PASSWORD '%s';`.
- **Source:** Recorded (2026-12-22, PostgreSQL 17 container with these files).

### 2.7 Create every table

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** create the `vector` extension (migration 0012 needs it and only the superuser may create it), apply all [migrations](../../db/README.md) in number order, then create the intake guard table, which is not a numbered migration.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U postgres -d opsflow -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector;'
  for f in ~/opsflow-repo/db/migrations/*.sql; do
    echo "== $f"
    sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < "$f" || break
  done
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';"
  ```

- **Success:** `CREATE EXTENSION`; each file prints its statements and ends with `COMMIT`; the guard table prints `CREATE TABLE`; the last line is `17`.
- **If it fails:**
  - `role "opsflow_backend" does not exist` on 0007: do 2.6 first.
  - A message about `pgvector` on 0012: the `CREATE EXTENSION` line did not run. `extension "vector" is not available`: `compose.yaml` does not use the `pgvector/pgvector` image that the preparation script writes.
  - A file that stops halfway rolls back as a whole. Do not run files that already ended with `COMMIT` again; run the rest from the one that failed, for example `for f in ~/opsflow-repo/db/migrations/001[2-9]_*.sql; do …`.
- **Source:** Recorded (2026-12-22, PostgreSQL 17 container with these files).

## Exit check

Readiness passes, the two databases have separate owners, the Owner account exists, the restore drill has passed and been stopped, and step 2.7 printed `17`.

## Notes

- Docker is installed in [Phase 1, step 1.9](phase-1.md#19-install-docker-and-git).
- The web entry (`frontend`) and `backend` are added to this Compose project later, with an override file; see [Phase 5F](phase-5f.md).
- To check which n8n image is running, use `sudo docker compose images` (these guides were written with n8n 3.4.4).

---

## 한국어

### 상태와 범위

- **완료:** 사설 VM에서 Docker Compose로 n8n·PostgreSQL을 띄우고, n8n과 OpsFlow의 DB를 분리했으며, 원본 n8n Owner 계정을 만들었습니다.
- **검증:** 같은 VM의 별도 Compose 프로젝트에 복원하고, 원본 Owner 계정으로 로그인했습니다. [구축 계획](../oci-rollout-plan.md#phase-2-n8npostgresql-구성과-복원-시험)을 참고하세요.
- **미검증:** 다른 호스트에서의 복구, 실제 연동 인증 정보의 복호화와 재사용.
- **DB는 여기서 모두 만듭니다.** 2.6과 2.7에서 두 번째 DB 계정과 모든 테이블을 한 번에 만듭니다. 뒤 Phase에서는 테이블이 있는지만 확인합니다.
- **쓰고 있는 시스템에서 반복하지 마세요.** 새로 구축할 때 쓰는 단계입니다. 준비 스크립트를 다른 폴더로 다시 실행하면 비밀번호와 암호화 키가 새로 만들어집니다.

### 시작 전에

- Phase 1을 마쳐 VM 셸과 `5678` 포워딩이 있습니다.
- VM에 Docker Engine과 Compose 플러그인이 있습니다(`sudo docker compose version`이 버전을 출력).

### 단계

#### 2.1 Compose 파일 만들기

- **화면:** VM 셸.
- **할 일:** 저장소를 받고, 아직 없는 폴더를 인자로 [`deploy/prepare-pilot.sh`](../../deploy/prepare-pilot.sh)를 실행합니다. 스크립트는 Compose 파일과 비밀 값만 만들고 아무것도 띄우지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  git clone https://github.com/haksuperman/opsflow-repo.git ~/opsflow-repo
  bash ~/opsflow-repo/deploy/prepare-pilot.sh <OPS_DIR>
  ```

- **성공 시:** `Prepared compose.yaml, 10-init.sh, and private .env; no containers started.`가 나오고, 폴더에 `compose.yaml`, `10-init.sh`, `.env`가 생깁니다.
- **실패 시 확인:**
  - `Usage: bash … NEW_DIRECTORY`: 폴더 인자가 빠졌습니다.
  - `mkdir: cannot create directory ... File exists`: 폴더가 이미 있습니다. 쓰고 있는 시스템일 수 있으니 멈추고 지우지 않습니다.
  - 아무 메시지 없이 끝남: `openssl`이 설치되지 않았습니다.
- **근거:** 기록됨(이 저장소의 스크립트).

> **참고** `<OPS_DIR>`: 이 Compose 프로젝트를 둘 새 폴더의 경로. 예: `~/opsflow-ops`. 뒤 Phase도 모두 이 폴더를 씁니다.
>
> **두 폴더:** `~/opsflow-repo`는 GitHub에서 받은 공용 코드와 가이드입니다. 비밀 값이 없고, 여기서 실행하지 않으며, `git pull`로 새 버전을 받습니다. `<OPS_DIR>`에는 이 VM만의 것이 있습니다. 비밀 값이 든 `.env`, `compose.yaml`, 저장소에서 복사해 온 파일입니다. 실제 데이터는 이 프로젝트의 Docker 볼륨에 있습니다. 백업은 `<OPS_DIR>`와 DB 덤프를 챙기면 되고, 저장소는 언제든 다시 받을 수 있습니다.

#### 2.2 컨테이너 시작

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose up -d --wait
  curl -fsS http://127.0.0.1:5678/healthz/readiness; echo
  ```

- **성공 시:** Compose가 `postgres`는 healthy, `n8n`은 started로 보여 주고, readiness 호출이 `{"status":"ok"}`를 출력합니다.
- **실패 시 확인:** `sudo docker compose ps`, `sudo docker compose logs --tail 50 postgres n8n`을 봅니다. `10-init.sh` 실패는 첫 시작 때만 postgres 로그에 나옵니다. 고친 뒤에는 빈 볼륨을 다시 만들어야 하므로 새로 구축할 때만 합니다.
- **근거:** 스크립트와 [복원 절차](../phase-2-restore-drill.md#한국어)를 바탕으로 재구성.

#### 2.3 DB 분리 확인

- **화면:** `<OPS_DIR>`의 VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U postgres -Atc "select datname, pg_get_userbyid(datdba) from pg_database where datname in ('n8n','opsflow') order by 1"
  ```

- **성공 시:** `n8n|n8n_app`, `opsflow|opsflow_n8n` 두 줄이 나옵니다.
- **실패 시 확인:** 줄이 빠졌으면 `10-init.sh`가 실행되지 않은 것입니다. 2.2를 참고하세요.
- **근거:** 스크립트를 바탕으로 재구성.

#### 2.4 n8n Owner 계정 만들기

- **화면:** Windows 브라우저에서 `http://localhost:5678`(Phase 1 포워딩 경유).
- **할 일:** **Set up owner account** 화면에 운영자 이메일, 이름, 새 비밀번호를 넣고 진행합니다. 비밀번호는 승인된 비밀번호 관리자에 보관합니다.
- **성공 시:** 워크플로가 비어 있는 n8n 첫 화면이 나옵니다.
- **실패 시 확인:** 설정 화면 대신 로그인 화면이 나오면 Owner가 이미 있습니다. 기존 인스턴스이므로 계정을 새로 만들지 않습니다.
- **근거:** 재구성.

#### 2.5 백업과 복원 시험

- **화면:** VM 셸, 이어서 Windows 브라우저.
- **할 일:** [복원 절차](../phase-2-restore-drill.md#한국어)의 1~3을 순서대로 따릅니다. 전체 명령, 추가 `15678` 포워딩, 중지 명령이 들어 있습니다.
- **성공 시:** 두 readiness 확인이 통과하고, 복원본에서 원본 Owner 계정으로 로그인됩니다.
- **근거:** 기록됨([검증 커밋](https://github.com/haksuperman/opsflow-repo/commit/905fe4b7)).

#### 2.6 `backend`용 DB 계정 만들기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 새 비밀번호를 화면에 출력하지 않고 `.env`에 추가한 뒤, DB 슈퍼유저로 `opsflow_backend` 계정을 만듭니다. 설정 화면이 이 계정으로 PostgreSQL에 접속하고([Phase 5F](phase-5f.md#한국어)), 마이그레이션 0007이 이 계정에 권한을 줍니다. 복원 시험을 마친 뒤에 합니다. 이후에 만든 덤프는 이 계정이 있어야 복원됩니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo grep -q '^OPSFLOW_BACKEND_DB_PASSWORD=' .env || printf 'OPSFLOW_BACKEND_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_BACKEND_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_backend LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_backend;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -Atc "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_backend';"
  ```

- **성공 시:** `1`, `CREATE ROLE`, `GRANT`, 이어서 `opsflow_backend|t|f`가 나옵니다.
- **실패 시 확인:** `role "opsflow_backend" already exists`: 이미 만들었으니 2.7로 넘어갑니다. 비밀번호가 `.env`와 다르면 같은 `printf … |` 줄에서 `ALTER ROLE opsflow_backend PASSWORD '%s';`로 다시 맞춥니다.
- **근거:** 기록됨(2026-12-22, 이 파일들로 띄운 PostgreSQL 17 컨테이너).

#### 2.7 테이블 모두 만들기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** `vector` 확장을 만들고(마이그레이션 0012에 필요하고 슈퍼유저만 만들 수 있음), [마이그레이션](../../db/README.md)을 번호 순서대로 모두 적용한 뒤, 번호 붙은 파일이 아닌 접수 선점 테이블을 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U postgres -d opsflow -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector;'
  for f in ~/opsflow-repo/db/migrations/*.sql; do
    echo "== $f"
    sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < "$f" || break
  done
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';"
  ```

- **성공 시:** `CREATE EXTENSION`이 나오고, 파일마다 문장을 출력한 뒤 `COMMIT`으로 끝납니다. 선점 테이블은 `CREATE TABLE`을 출력하고, 마지막 줄은 `17`입니다.
- **실패 시 확인:**
  - 0007에서 `role "opsflow_backend" does not exist`: 2.6을 먼저 합니다.
  - 0012에서 `pgvector` 관련 메시지: `CREATE EXTENSION` 줄이 실행되지 않았습니다. `extension "vector" is not available`: `compose.yaml`의 이미지가 준비 스크립트가 쓰는 `pgvector/pgvector`가 아닙니다.
  - 중간에 멈춘 파일은 통째로 되돌려집니다. 이미 `COMMIT`으로 끝난 파일은 다시 실행하지 말고, 멈춘 파일부터 돌립니다. 예: `for f in ~/opsflow-repo/db/migrations/001[2-9]_*.sql; do …`.
- **근거:** 기록됨(2026-12-22, 이 파일들로 띄운 PostgreSQL 17 컨테이너).

### 완료 확인

readiness가 통과하고, 두 DB의 소유자가 분리되어 있고, Owner 계정이 있습니다. 복원 시험을 통과한 뒤 복원본을 중지했고, 2.7의 마지막 줄이 `17`입니다.

### 참고

- Docker 설치는 [Phase 1의 1.9](phase-1.md#19-docker와-git-설치)에 있습니다.
- 웹 입구(`frontend`)와 `backend`는 나중에 override 파일로 이 Compose 프로젝트에 추가합니다. [Phase 5F](phase-5f.md#한국어)를 참고하세요.
- 실행 중인 n8n 이미지는 `sudo docker compose images`로 확인합니다(이 가이드는 n8n 3.4.4로 작성).

---

**References / 참고 문서**

- [n8n: Docker Compose installation](https://docs.n8n.io/deploy/host-n8n/install-options/install-using-docker-compose/)
- [n8n: Encryption key](https://docs.n8n.io/hosting/configuration/configuration-examples/encryption-key/)
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
- [Docker Compose CLI](https://docs.docker.com/reference/cli/docker/compose/)
