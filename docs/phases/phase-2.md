# Phase 2 guide: n8n, PostgreSQL and restore drill

[English](#phase-2-guide-n8n-postgresql-and-restore-drill) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** n8n and PostgreSQL run with Docker Compose on the private VM, with separate databases for n8n and OpsFlow, and the original n8n Owner account exists.
- **Verified:** a restore into a separate Compose project on the same VM, including sign-in with the original Owner account. See the [rollout plan](../oci-rollout-plan.md#phase-2-n8n-postgresql-and-restore-drill).
- **Not verified:** recovery on another host, and decrypting and reusing real connector credentials.
- **Do not repeat on the existing pilot.** Steps 2.1 to 2.4 are for a fresh setup. Running the preparation script again creates new passwords and a new encryption key.

## Before you start

- Phase 1 is complete: you have a VM shell and the `5678` forward.
- Docker Engine with the Compose plugin is installed on the VM (`sudo docker compose version` prints a version).

## Steps

### 2.1 Generate the Compose files

- **Where:** VM shell.
- **Do:** put [`deploy/prepare-pilot.sh`](../../deploy/prepare-pilot.sh) from `main` on the VM, then run it with a directory that does not exist yet. If the VM may not reach GitHub, copy the file over Tabby's SFTP panel instead of `curl`.
- **Paste:**

  ```bash
  curl -fsSLo prepare-pilot.sh https://raw.githubusercontent.com/haksuperman/opsflow-repo/main/deploy/prepare-pilot.sh
  bash prepare-pilot.sh "$HOME/opsflow-pilot"
  ```

- **Success:** `Prepared compose.yaml, 10-init.sh, and private .env; no containers started.` The directory holds `compose.yaml`, `10-init.sh` and `.env`.
- **If it fails:**
  - `Usage: bash prepare-pilot.sh NEW_DIRECTORY`: the directory argument is missing.
  - `mkdir: cannot create directory ... File exists`: the directory already exists. It may be the live pilot; stop and do not delete it.
  - The script ends with no message: `openssl` is not installed.
- **Source:** Recorded (script in this repository). The original run's output was not kept.

### 2.2 Start the containers

- **Where:** VM shell.
- **Paste:**

  ```bash
  cd "$HOME/opsflow-pilot"
  sudo docker compose up -d --wait
  curl -fsS http://127.0.0.1:5678/healthz/readiness; echo
  ```

- **Success:** Compose reports `postgres` healthy and `n8n` started, and the readiness call prints `{"status":"ok"}`.
- **If it fails:** run `sudo docker compose ps` and `sudo docker compose logs --tail 50 postgres n8n`. A failed `10-init.sh` shows in the postgres log on the first start only; after fixing it, the empty volume must be recreated, so do this only on a fresh setup.
- **Source:** Reconstructed from the script and the [restore drill](../phase-2-restore-drill.md).

### 2.3 Check the database separation

- **Where:** VM shell, in `$HOME/opsflow-pilot`.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U postgres -Atc "select datname, pg_get_userbyid(datdba) from pg_database where datname in ('n8n','opsflow') order by 1"
  ```

- **Success:** two lines, `n8n|n8n_app` and `opsflow|opsflow_app`.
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

## Exit check

Readiness passes, the two databases have separate owners, the Owner account exists, and the restore drill has passed and been stopped.

## Notes

- Docker is installed in [Phase 1, step 1.9](phase-1.md#19-install-docker-and-git).
- The intake web (`intake-web`) is added to this Compose project later, with an override file; see [Phase 5A](phase-5a.md).
- To check which n8n image is running, use `sudo docker compose images` (the pilot ran n8n 3.4.4).

---

## 한국어

### 상태와 범위

- **완료:** 사설 VM에서 Docker Compose로 n8n·PostgreSQL을 띄우고, n8n과 OpsFlow의 DB를 분리했으며, 원본 n8n Owner 계정을 만들었습니다.
- **검증:** 같은 VM의 별도 Compose 프로젝트에 복원하고, 원본 Owner 계정으로 로그인했습니다. [구축 계획](../oci-rollout-plan.md#phase-2-n8npostgresql-구성과-복원-시험)을 참고하세요.
- **미검증:** 다른 호스트에서의 복구, 실제 연동 인증 정보의 복호화와 재사용.
- **기존 파일럿에서 반복하지 마세요.** 2.1~2.4는 새로 구축할 때만 씁니다. 준비 스크립트를 다시 실행하면 비밀번호와 암호화 키가 새로 만들어집니다.

### 시작 전에

- Phase 1을 마쳐 VM 셸과 `5678` 포워딩이 있습니다.
- VM에 Docker Engine과 Compose 플러그인이 있습니다(`sudo docker compose version`이 버전을 출력).

### 단계

#### 2.1 Compose 파일 만들기

- **화면:** VM 셸.
- **할 일:** `main`의 [`deploy/prepare-pilot.sh`](../../deploy/prepare-pilot.sh)를 VM에 두고, 아직 없는 폴더를 인자로 실행합니다. VM에서 GitHub에 접속할 수 없으면 `curl` 대신 Tabby의 SFTP 창으로 파일을 복사합니다.
- **붙여 넣을 내용:**

  ```bash
  curl -fsSLo prepare-pilot.sh https://raw.githubusercontent.com/haksuperman/opsflow-repo/main/deploy/prepare-pilot.sh
  bash prepare-pilot.sh "$HOME/opsflow-pilot"
  ```

- **성공 시:** `Prepared compose.yaml, 10-init.sh, and private .env; no containers started.`가 나오고, 폴더에 `compose.yaml`, `10-init.sh`, `.env`가 생깁니다.
- **실패 시 확인:**
  - `Usage: bash prepare-pilot.sh NEW_DIRECTORY`: 폴더 인자가 빠졌습니다.
  - `mkdir: cannot create directory ... File exists`: 폴더가 이미 있습니다. 운영 중인 파일럿일 수 있으니 멈추고 지우지 않습니다.
  - 아무 메시지 없이 끝남: `openssl`이 설치되지 않았습니다.
- **근거:** 기록됨(이 저장소의 스크립트). 최초 실행 출력은 남기지 않았습니다.

#### 2.2 컨테이너 시작

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  cd "$HOME/opsflow-pilot"
  sudo docker compose up -d --wait
  curl -fsS http://127.0.0.1:5678/healthz/readiness; echo
  ```

- **성공 시:** Compose가 `postgres`는 healthy, `n8n`은 started로 보여 주고, readiness 호출이 `{"status":"ok"}`를 출력합니다.
- **실패 시 확인:** `sudo docker compose ps`, `sudo docker compose logs --tail 50 postgres n8n`을 봅니다. `10-init.sh` 실패는 첫 시작 때만 postgres 로그에 나옵니다. 고친 뒤에는 빈 볼륨을 다시 만들어야 하므로 새로 구축할 때만 합니다.
- **근거:** 스크립트와 [복원 절차](../phase-2-restore-drill.md#한국어)를 바탕으로 재구성.

#### 2.3 DB 분리 확인

- **화면:** VM 셸, `$HOME/opsflow-pilot` 폴더.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U postgres -Atc "select datname, pg_get_userbyid(datdba) from pg_database where datname in ('n8n','opsflow') order by 1"
  ```

- **성공 시:** `n8n|n8n_app`, `opsflow|opsflow_app` 두 줄이 나옵니다.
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

### 완료 확인

readiness가 통과하고, 두 DB의 소유자가 분리되어 있고, Owner 계정이 있으며, 복원 시험을 통과한 뒤 복원본을 중지했습니다.

### 참고

- Docker 설치는 [Phase 1의 1.9](phase-1.md#19-docker와-git-설치)에 있습니다.
- 접수 웹(`intake-web`)은 나중에 override 파일로 이 Compose 프로젝트에 추가합니다. [Phase 5A](phase-5a.md#한국어)를 참고하세요.
- 실행 중인 n8n 이미지는 `sudo docker compose images`로 확인합니다(파일럿은 n8n 3.4.4).

---

**References / 참고 문서**

- [n8n: Docker Compose installation](https://docs.n8n.io/deploy/host-n8n/install-options/install-using-docker-compose/)
- [n8n: Encryption key](https://docs.n8n.io/hosting/configuration/configuration-examples/encryption-key/)
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
- [Docker Compose CLI](https://docs.docker.com/reference/cli/docker/compose/)
