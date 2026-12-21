# Phase 7 guide: move to the operations VM behind API Gateway

[English](#phase-7-guide-move-to-the-operations-vm-behind-api-gateway) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Run on the operations VM (2026-12-20 to 12-21, owner's screens and shell output):** the VM, the API Gateway and the containers are up, the names are changed (`frontend`, `backend`, `opsflow_backend`, `opsflow_n8n`), the workflows were moved to the new Jira space and published, sign-in works through the gateway, and requests were registered from mail and JSM. A PoC with the team started on 2026-12-21. Steps not reported back are still marked below as written.
- **Written 2026-12-20 at the owner's request.** OpsFlow moves from the pilot VM to a new operations VM. People reach it through an OCI API Gateway limited to company IP ranges instead of an SSH tunnel. Requests go into a new Jira space, and several customers are connected from the settings page.
- **Changed in the repository for this phase, checked locally with `nginx:stable-alpine`:**
  - `frontend` can listen on the VM's private address (`OPSFLOW_WEB_BIND`).
  - It takes the visitor's address from `X-Forwarded-For` only when the request comes from the gateway subnet (`OPSFLOW_TRUSTED_PROXY`), so the sign-in limit counts each person, not the gateway.
  - It marks the sign-in cookie `Secure` although HTTPS ends at the gateway (`OPSFLOW_COOKIE_SECURE=on`).
  - Local check: with a trusted proxy and `X-Forwarded-For`, the cookie carried `Secure`, the eleventh failed sign-in from one address got `429` while another address still got `401`, and the access log showed the forwarded addresses.
- **Not verified:**
  - Whether OCI API Gateway sends `X-Forwarded-For` to the backend. Step 7.12 checks it in the nginx log.
  - Whether the deployment path prefix can be `/`. Step 7.10 shows a fallback if it cannot.
  - Every OCI screen below is *Reconstructed*.
- **Gate:** real customer requests and conversations are used only after requirement PR-04 is approved: customer and company approval of processing region, storage, retention and access. This guide builds the system. It is not that approval.
- **Containers (names from 2026-12-20):** `frontend` (nginx) passes calls to `backend` (Node.js: member roles, settings, Slack names, JSM requests) and to `n8n` (automation: AI drafts, Jira registration, alerts); `backend` and `n8n` both use `postgres`. Before 2026-12-20 `frontend` was `intake-web` and `backend` was `admin-api`; the keys and database accounts were renamed too (`opsflow_backend`, `opsflow_n8n`). A VM set up before that: [Rename everything](../operations-runbook.md#rename-everything-on-a-vm-set-up-before-2026-12-21).
- **Not in this phase:**
  - JSM as an intake source: built separately in [Phase 5H](phase-5h.md) (pick from the list of recent JSM requests). Apply it after 7.13.
  - Oracle SR sync (rollout plan Phase 6).
  - Single sign-on (5G.5).

## Before you start

- The pilot works end to end: [Phases 1 to 5F](README.md).
- OCI rights in the target compartment for networking, compute, bastion, API Gateway, certificates and logging.
- A Jira site administrator for the new space, its fields and the service account's access.
- The company's public IP ranges that may use OpsFlow, and the host name people will type.
- A TLS certificate for that host name in OCI Certificates, or the gateway's default host name for a first test.
- A private notes file outside the repository for every value this guide asks you to note.

## Steps

### 7.1 Decide what moves and what starts fresh

- **Where:** a meeting or your private notes.
- **Do:** write down these decisions. The rest of the guide assumes the defaults in brackets.
  1. Data: start with an empty OpsFlow database (default). Pilot rows point to test issue keys that do not exist in the new space.
  2. n8n workflows: move them as files from the pilot (default). Credentials are created again on the new VM.
  3. Jira: a new space (owner decision 2026-12-20). The old test space stays as it is.
  4. Slack: the same app and bot token (default). Customer channels are connected again in the settings page.
  5. Sign-in: one shared team account (owner plan 2026-12-19), with a new password.
- **Success:** every item has an answer and a person who owns it.
- **Source:** Reconstructed.

### 7.2 Create the network for the VM and the gateway

- **Where:** OCI Console → **Networking** → **Virtual cloud networks**.
- **Do:**
  1. For the VM, build the VCN, NAT gateway, route table, security list and private subnet as in [Phase 1, steps 1.1 to 1.4](phase-1.md#11-create-the-vcn), with new names.
  2. Add an **Internet gateway** to the VCN, and a route table `0.0.0.0/0` → that internet gateway.
  3. Create a second, **public** regional subnet `<GATEWAY_SUBNET_CIDR>` for API Gateway with that route table and its own empty security list.
  4. Create a network security group `<GATEWAY_NSG>`: ingress TCP 443 from each company range `<COMPANY_CIDR>`, nothing else. Egress TCP 8080 to `<VM_SUBNET_CIDR>`.
  5. Create a network security group `<VM_NSG>`: ingress TCP 8080 from `<GATEWAY_SUBNET_CIDR>` only.
- **Success:** two subnets are *Available*: the VM subnet *Private*, the gateway subnet *Public*.
- **If it fails:** a public subnet cannot be created in a VCN without an internet gateway; add it first.
- **Source:** Reconstructed from the API Gateway network examples.

> **Placeholders**
> - `<GATEWAY_SUBNET_CIDR>`: a small range inside the VCN for the gateway, for example `10.1.2.0/24`.
> - `<VM_SUBNET_CIDR>`: the VM's private subnet from step 1 of this step, for example `10.1.1.0/24`.
> - `<COMPANY_CIDR>`: a company public IP range allowed to use OpsFlow, for example `198.51.100.0/24`. Ask the network team; add one rule per range.
> - `<GATEWAY_NSG>`, `<VM_NSG>`: names you choose, for example `opsflow-gw-nsg` and `opsflow-vm-nsg`.

### 7.3 Create the VM and install Docker

- **Where:** OCI Console → **Compute** → **Instances**, then the bastion.
- **Do:** follow [Phase 1, steps 1.5 to 1.9](phase-1.md#15-create-the-vm) in the private subnet of 7.2. Attach `<VM_NSG>` under **Networking → Network security groups**. Note the private address `<VM_PRIVATE_IP>`.
- **Success:** `docker compose version` and `git --version` answer on the new VM through the bastion.
- **Source:** Reconstructed.

> **Placeholder** `<VM_PRIVATE_IP>`: the instance page → **Primary VNIC** → **Private IPv4 address**.

### 7.4 Create the Compose project and the databases

- **Where:** VM shell.
- **Do:** clone the repository and generate the Compose project in a new folder `<OPS_DIR>`, then start PostgreSQL and n8n.
- **Paste:**

  ```bash
  git clone https://github.com/haksuperman/opsflow-repo.git ~/opsflow-repo
  bash ~/opsflow-repo/deploy/prepare-pilot.sh ~/<OPS_DIR>
  cd ~/<OPS_DIR>
  sudo docker compose up -d
  sleep 20; sudo docker compose ps
  ```

- **Success:** `postgres` is `healthy` and `n8n` is `Up`.
- **If it fails:** `mkdir: cannot create directory`: the folder exists; choose a new name. The script never overwrites a folder.
- **Source:** Reconstructed from [`prepare-pilot.sh`](../../deploy/prepare-pilot.sh) and [Phase 2](phase-2.md).

> **Placeholder** `<OPS_DIR>`: a new folder name for the operations project, for example `opsflow-ops`. Every later step runs in it.
>
> **Two folders:** `~/opsflow-repo` is the shared code and guides from GitHub; it holds no secrets, nothing runs from it, and `git pull` updates it. `<OPS_DIR>` holds what belongs to this VM only: `.env` with its secrets, `compose.yaml`, and the files copied from the repository. The data itself is in the Docker volumes of the `<OPS_DIR>` project. Back up `<OPS_DIR>` and a database dump; the repository can always be cloned again. A VM cloned earlier as `~/msp-opsflow` can be renamed with `mv ~/msp-opsflow ~/opsflow-repo`.

### 7.5 Apply every migration

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** first create the settings role `opsflow_backend` with the block of [Phase 5F, step 5F.2.1](phase-5f.md#5f21-add-the-keys-to-env-and-create-the-database-role) (run it in `<OPS_DIR>`); migration 0007 needs it. Then apply the migrations in number order.
- **Paste:**

  ```bash
  for f in ~/opsflow-repo/db/migrations/*.sql; do
    echo "== $f"
    sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < "$f" || break
  done
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  ```

  The last command creates the intake guard table `jira_submission_guard` ([Phase 5A, step 5A.1](phase-5a.md#5a1-create-the-intake-guard-table)). It is not a numbered migration, and without it every **등록** fails.
- **Success:** each file prints its statements and ends with `COMMIT`; the last file is `0011_jsm_intake.sql`. The guard table prints `CREATE TABLE`.
- **If it fails:** `role "opsflow_backend" does not exist` on 0007 or later: the role was skipped. Do 5F.2.1, then run the loop again from that file, for example `for f in ~/opsflow-repo/db/migrations/00{07,08,09,10,11}_*.sql; do …`. A file that stops halfway rolls back as a whole.
- **Source:** Reconstructed.

### 7.6 Create the new Jira space and note its IDs

- **Where:** Jira, then the VM shell.
- **Do:**
  1. Create the space and the intake fields as in [Phase 3, steps 3.2 to 3.4](phase-3.md#32-create-the-request-test-space), and the mail fields as in [Phase 5C, steps 5C.4 and 5C.5](phase-5c.md#5c4-create-the-mail-fields).
  2. Add every customer as an option of the `고객사` field ([admin manual, *Add a new customer*](../operations-runbook.md#add-a-new-customer), step 1).
  3. Give the service account `opsflow-bot` and the team group `<JIRA_TEAM_GROUP>` access to the new space ([Phase 3, steps 3.6 and 3.7](phase-3.md#36-create-the-team-group)). If the site is the same, the service account and its tokens stay.
  4. Write these values in your private notes: `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, and the field IDs `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_CUSTOMER>`, `<CF_CHANNEL>`, `<CF_ORIGIN>`, `<CF_MAIL_SUBJECT>`, `<CF_MAIL_MESSAGE_ID>`, `<CF_PARTICIPANTS>` (the multi-user field `참여자`, [Phase 5A, step 5A.5b](phase-5a.md#5a5b-add-the-participant-2026-12-21)).
- **Success:** the create metadata of [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids) lists every field with its new `customfield_…` ID, and the `고객사` options include every customer.
- **If it fails:** a field is missing from create metadata: it is not on the space's create screen.
- **Source:** Reconstructed.

> **Placeholders**
> - `<JIRA_PROJECT_KEY>`: the new space's key, the prefix of its issue keys.
> - `<ISSUE_TYPE_ID>`: the number of the work type OpsFlow creates, from create metadata.
> - `<CF_…>`: each field's `fieldId` in create metadata.

### 7.7 Create the n8n credentials

- **Where:** a second bastion session forwarding port 5678 of the new VM ([Phase 1, step 1.7](phase-1.md#17-open-a-session-and-connect)), then n8n → **Overview** → **Credentials**.
- **Do:** create the owner account, then these credentials with the same names as on the pilot:
  - the Jira Basic Auth credentials ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials));
  - the intake webhook key ([Phase 4, step 4.1](phase-4.md#41-create-the-webhook-key-and-credential)), with a new key;
  - the Slack bot token ([Phase 5B, step 5B.3](phase-5b.md#5b3-register-the-bot-token-in-n8n));
  - the OCI Generative AI credential and the Postgres credential, as on the pilot.
- **Moving them instead (n8n 3.x):** an encrypted export cannot be opened by another n8n 3.x installation, even with the same `N8N_ENCRYPTION_KEY`, because each installation encrypts credentials with an internal key kept in its own n8n database (`Deployment key 'signing.hmac'`). Export decrypted on the pilot and import on the new VM; the file holds tokens in plain text, so keep it `chmod 600` and delete it everywhere right after:
  1. Pilot: `sudo docker compose exec -T n8n n8n export:credentials --all --decrypted --output=/tmp/cp.json`, then `sudo docker compose cp n8n:/tmp/cp.json ~/cp.json`, `sudo docker compose exec -T n8n rm /tmp/cp.json`, `sudo chown opc: ~/cp.json; chmod 600 ~/cp.json`.
  2. Copy it to the new VM (for example with Tabby SFTP), then `shred -u ~/cp.json` on the pilot and delete the copy on the PC.
  3. New VM: `chmod 600 ~/cp.json`, `sudo docker compose cp ~/cp.json n8n:/tmp/cp.json`, `sudo docker compose exec -T n8n n8n import:credentials --input=/tmp/cp.json`, `sudo docker compose exec -T n8n rm /tmp/cp.json; shred -u ~/cp.json`.
  4. Open the Postgres credential and set **Password** to this VM's `OPSFLOW_N8N_DB_PASSWORD` (Host `postgres`, Database `opsflow`, User `opsflow_n8n`). Open the others and **Save**. Workflows can be moved the same way with `export:workflow --all` and `import:workflow`; they arrive inactive.
  5. If the intake webhook key moves with them, put the pilot's `OPSFLOW_INTAKE_WEBHOOK_KEY` in this VM's `.env` so nginx sends the same key.
- **Success:** each credential's test says *Connection tested successfully* where n8n offers a test.
- **If it fails:** an imported credential opens with empty fields: it came from an encrypted export. Import the decrypted one over it.
- **Source:** Reconstructed; the move was recorded on the operations VM (2026-12-20).

### 7.8 Move the workflows and point them at the new space

- **Where:** pilot n8n, then the new n8n.
- **Do:**
  1. In the pilot n8n, open each OpsFlow workflow → **⋯** → **Download**. Keep the files outside the repository; they hold node settings, not secrets.
  2. In the new n8n, **Overview** → **Create** → **Import from file** for each file. Open every node that shows a credential warning and choose the credential of 7.7.
  3. Replace the Jira values of the old test space:

     | Workflow | Node | Value to change |
     | --- | --- | --- |
     | `opsflow-intake-draft-api` | `Jira - 생성 메타데이터 조회` | `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>` in the URL |
     | `opsflow-intake-draft-api` | `Code - 초안 응답 구성` | `<CF_CUSTOMER>`, `<CF_ORIGIN>` |
     | `opsflow-intake-submit-api` | `Jira - 생성 메타데이터 조회` | the same URL |
     | `opsflow-intake-submit-api` | `Code - Jira 등록 데이터 구성` | `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>` and every `<CF_…>` |
     | `opsflow-followup-alert` | the Jira search node | `project = <JIRA_PROJECT_KEY>` in the JQL |
     | `opsflow-followup-checkpoint` | the Jira search node | the same JQL |

     Workflows moved from a pilot older than 2026-12-20 still write the intake ID to Jira. In `Code - Jira 등록 데이터 구성` delete the line `intakeId: …` in `const FIELD` and the line `[FIELD.intakeId]: req.intake_id,`, then leave the `OpsFlow 접수 ID` field out of the new space.
  4. Publish each workflow with the version name `vX.Y.Z - 운영 Jira 스페이스로 전환`, raising Z from the pilot's last version.
  5. Keep the two scheduled workflows (`opsflow-followup-alert`, `opsflow-followup-checkpoint`) unpublished until 7.14.
- **Success:** no node shows a credential warning, and a search for the old project key in each workflow finds nothing.
- **If it fails:** an imported node points at a credential ID that does not exist; choose the credential again in the node.
- **Source:** Reconstructed from the n8n import and export documentation.

### 7.9 Start the entry and the backend for the gateway

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:**
  1. Follow [Phase 5F, steps 5F.2.1 and 5F.2.6 to 5F.3.3](phase-5f.md#5f21-add-the-keys-to-env-and-create-the-database-role). Use the values of 7.6 for the `OPSFLOW_JIRA_*` lines of 5F.3.1, and copy the guide files of [5F.5.2](phase-5f.md#552-add-the-guide-menus-and-align-the-top-bar).
  2. Add the gateway values to `.env`, then recreate `frontend`.
  3. For the JSM intake route, follow [Phase 5H](phase-5h.md) after this step.
- **Paste:**

  ```bash
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'VM private IP: ' ip; read -r -p 'gateway subnet CIDR: ' gw
  printf 'OPSFLOW_WEB_BIND=%s\nOPSFLOW_TRUSTED_PROXY=%s\nOPSFLOW_COOKIE_SECURE=on\n' "$ip" "$gw" | sudo tee -a .env >/dev/null
  unset ip gw
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  ```

- **Success:** `frontend` shows `<VM_PRIVATE_IP>:8080->8080/tcp` instead of `127.0.0.1:8080`.
- **If it fails:** `frontend` is `Restarting` and the log says `unknown "opsflow_trusted_proxy" variable` or shows `${OPSFLOW_TRUSTED_PROXY}`: `compose.override.yaml` is older than the template; copy both again from the repository.
- **Source:** Reconstructed; the template and override were checked locally.

### 7.10 Create the API Gateway

- **Where:** OCI Console → **Developer Services** → **API Management** → **Gateways**.
- **Do:**
  1. **Create gateway**: Name `<GATEWAY_NAME>`; Type **Public**; the gateway subnet of 7.2; **Network security groups** `<GATEWAY_NSG>`; certificate `<TLS_CERTIFICATE>` (or the default for a first test).
  2. The gateway → **Deployments** → **Create deployment** → **From scratch**: Name `opsflow`; **Path prefix** `/`.
  3. **API logging policies**: **Execution log level** *Information*. **Authentication**: **No Authentication** (OpsFlow signs people in itself; the gateway NSG limits who can reach it).
  4. **Routes** → one route: **Path** `/{path*}`; **Methods** `ANY` only; **Add a single backend**; **Backend type** *HTTP*; **URL** `http://<VM_PRIVATE_IP>:8080/${request.path[path]}`; **Connection establishment timeout** `10`; **Request transmit timeout** `60`; **Reading response timeout** `150`.
  5. **Create**.
  6. After the deployment is *Active*: **Observability & Management** → **Logging** → **Logs** → **Enable service log**: Service **API Gateway**, Resource the deployment `opsflow`, Log category **Access**, a log group such as `opsflow-logs`. Repeat with Log category **Execution**. The deployment screen only sets the level; the logs are kept only once they are enabled here.
- **Success:** the deployment is *Active* and shows an endpoint `https://<GATEWAY_HOST>/`; **Logs** lists the Access and Execution logs as *Active*.
- **If it fails:**
  - The console refuses the prefix `/`: use `/opsflow` as the prefix and tell people `https://<GATEWAY_HOST>/opsflow/`. That needs a later change to OpsFlow's absolute paths (`/login/`, `/admin/`, `/api/…`), so prefer a host name of its own.
  - The browser shows `504` (timeout): the gateway could not connect to port 8080 on the VM. Check the VM NSG ingress (TCP 8080 from `<GATEWAY_SUBNET_CIDR>`), the gateway NSG egress (TCP 8080 to `<VM_SUBNET_CIDR>`), that the VM NSG is attached to the VM's VNIC, and whether `firewalld` on the VM blocks 8080.
  - The AI draft stops at about 10 seconds: the reading timeout was left at its default of 10 seconds. The draft can take up to 130 seconds.
- **Source:** Reconstructed from the API Gateway HTTP backend and route documentation. The gateway allows a 20 MB request body, more than the 16 MB attachment limit of the intake web.

> **Placeholders**
> - `<GATEWAY_NAME>`: a name you choose, for example `opsflow-gw`.
> - `<TLS_CERTIFICATE>`: a certificate for the host name in **Identity & Security → Certificates**.
> - `<GATEWAY_HOST>`: the host name people type, pointed at the gateway (a DNS record to the gateway's host name), or the gateway's own host name from the deployment page.

### 7.11 Close every other way in

- **Where:** OCI Console → the VM's VCN, then the VM shell.
- **Do:**
  1. The VM's security list keeps only TCP 22 from the VCN (bastion). Port 8080 is open only through `<VM_NSG>` from the gateway subnet.
  2. n8n and PostgreSQL stay on `127.0.0.1` (`prepare-pilot.sh` binds them there). Check:

     ```bash
     sudo ss -ltnp | grep -E ':(5678|5432|8080|8090)\b'
     ```

- **Success:** 5678 shows `127.0.0.1:5678`, 8080 shows `<VM_PRIVATE_IP>:8080`, and 5432 and 8090 do not appear (they stay inside Docker).
- **Source:** Reconstructed.

### 7.12 Check through the gateway

- **Where:** a company PC browser, a network outside the company (for example a phone without Wi-Fi), then the VM shell.
- **Do:**
  1. From outside the company: open `https://<GATEWAY_HOST>/`. It must not answer (time-out).
  2. From the company PC: open it, sign in with the shared account, open the settings page, both guides (`/help/?doc=admin` keeps its `?doc=`), and make one AI draft from a synthetic message.
  3. In the browser's developer tools → **Application** → **Cookies**: `opsflow_session` has **Secure** and **HttpOnly**.
  4. On the VM, read the last access lines:

     ```bash
     sudo docker compose logs --tail 5 frontend | grep -E 'GET|POST'
     ```

- **Success:**
  - Outside: no answer.
  - Company PC: the pages work; the draft arrives even when it takes over 10 seconds.
  - The log lines start with the company's public address, not the gateway subnet's address.
- **If it fails:**
  - The log lines start with a gateway subnet address: the gateway did not send `X-Forwarded-For`. Sign-in still works, but the limit of ten attempts a minute is then shared by everyone. Add a rate limiting policy on the deployment (per client IP) and note it in the rollout plan.
  - `/help/?doc=admin` opens the user guide: the gateway dropped the query string; check the route's URL.
- **Source:** Reconstructed.

### 7.13 Register people, customers and holidays

- **Where:** VM shell, then the settings page through the gateway.
- **Do:**
  1. Register the first admin and the shared sign-in account ([Phase 5F, steps 5F.2.2 and 5F.2.6](phase-5f.md#5f22-apply-migration-0007-and-register-the-first-admin)).
  2. Settings → **알림 설정** → **Jira 링크 주소** → the site address.
  3. For each customer: create its Slack channel and invite the bot, then **연결하기** with the channel and owners, **테스트 메시지**, **저장** ([admin manual, *Add a new customer*](../operations-runbook.md#add-a-new-customer)).
  4. **휴무일** → add the year's public holidays.
  5. **알림 설정** → **켜기** on **아침 브리핑·알림**, **AI 분석** and **업무 중 확인(14:00)**. A new database starts with all three off, so nothing is posted before customers are connected. Once on, there is no button to turn them off (applied by default, owner decision 2026-12-20). Only admins see the button.
- **Success:** every customer shows *연결됨* with names next to the IDs, and **변경 기록** lists each change. All three switches show *기본 적용*.
- **Source:** Reconstructed.

### 7.14 Switch over from the pilot

- **Where:** pilot n8n, new n8n, then Slack.
- **Do:** on one business day after 14:00:
  1. Pilot n8n: unpublish `opsflow-followup-alert` and `opsflow-followup-checkpoint`, so the pilot posts nothing more.
  2. New n8n: publish the same two workflows.
  3. Tell the team the new address `https://<GATEWAY_HOST>/` and the sign-in.
  4. Keep the pilot VM stopped, not deleted, for two weeks.
- **Success:** the next business day at 09:00 every connected customer channel gets one briefing from the new VM and none from the pilot.
- **If it fails:** two briefings in one channel: the pilot's workflow is still published.
- **Source:** Reconstructed.

### 7.15 Set up the routine operation

- **Where:** VM shell, then the admin manual.
- **Do:**
  1. Limit Docker logs: add `logging: {driver: json-file, options: {max-size: "10m", max-file: "5"}}` to each service in `compose.override.yaml` (or `/etc/docker/daemon.json`) and recreate the containers.
  2. Keep n8n's execution history short: set `EXECUTIONS_DATA_PRUNE: "true"` and `EXECUTIONS_DATA_MAX_AGE: "336"` (14 days) for `n8n`.
  3. Plan a daily database dump to Object Storage before real data arrives (admin manual, *Known gaps*).
  4. Put the token expiry dates and the routine checks of the [admin manual](../operations-runbook.md#routine-checks) in the team calendar.
- **Success:** `docker inspect` shows the log options; n8n **Executions** keeps no runs older than 14 days.
- **Source:** Reconstructed from the Docker and n8n documentation.

## Exit check

- OpsFlow answers only from company ranges at `https://<GATEWAY_HOST>/`; outside, it does not answer.
- The sign-in cookie is `Secure`, and the nginx log shows each person's public address.
- A synthetic request goes from intake to the new Jira space, and the next morning's briefing reaches every connected customer channel once.
- The pilot posts nothing more.

---

## 한국어

### 상태와 범위

- **운영 VM에서 실행(2026-12-20~12-21, 소유자 화면과 셸 출력으로 확인):** VM, API Gateway, 컨테이너가 떠 있고, 이름 변경(`frontend`, `backend`, `opsflow_backend`, `opsflow_n8n`)을 마쳤고, 워크플로를 새 Jira 스페이스로 옮겨 Publish했습니다. Gateway로 로그인되고, 메일과 JSM으로 요청을 등록했습니다. 2026-12-21부터 팀과 PoC 운영을 시작했습니다. 결과를 받지 못한 단계는 아래에 작성 상태 그대로 둡니다.
- **2026-12-20 소유자 요청으로 작성.** OpsFlow를 파일럿 VM에서 새 운영 VM으로 옮깁니다. 사람들은 SSH 터널 대신 회사 IP 대역만 허용한 OCI API Gateway로 들어옵니다. 요청은 새 Jira 스페이스에 쌓고, 여러 고객사를 설정 화면에서 연결합니다.
- **이 Phase를 위해 저장소에서 바꾼 것, `nginx:stable-alpine`으로 로컬 확인:**
  - `frontend`가 VM 사설 주소로 열 수 있습니다(`OPSFLOW_WEB_BIND`).
  - Gateway 서브넷에서 온 요청일 때만 `X-Forwarded-For`의 접속자 주소를 씁니다(`OPSFLOW_TRUSTED_PROXY`). 그래서 로그인 시도 제한이 Gateway 하나가 아니라 사람마다 걸립니다.
  - HTTPS가 Gateway에서 끝나도 로그인 쿠키에 `Secure`를 붙입니다(`OPSFLOW_COOKIE_SECURE=on`).
  - 로컬 확인 결과: 믿는 프록시와 `X-Forwarded-For`로 보냈을 때 쿠키에 `Secure`가 붙었습니다. 한 주소에서 실패한 로그인은 11번째부터 `429`였고, 다른 주소는 계속 `401`이었습니다. 접속 기록에는 넘겨받은 주소가 남았습니다.
- **미검증:**
  - OCI API Gateway가 백엔드로 `X-Forwarded-For`를 보내는지. 7.12에서 nginx 기록으로 확인합니다.
  - 배포 경로 접두사를 `/`로 둘 수 있는지. 안 되면 7.10의 대안을 씁니다.
  - 아래 OCI 화면은 모두 *재구성*입니다.
- **조건:** 실제 고객 요청과 대화는 요구사항 PR-04 승인 뒤에만 씁니다. 처리 리전, 저장, 보존, 열람 권한에 대한 고객·회사 승인입니다. 이 가이드는 시스템을 만드는 순서이고, 그 승인이 아닙니다.
- **컨테이너(2026-12-20부터 이름):** `frontend`(nginx, 프론트엔드)가 `backend`(Node.js 백엔드: 회원 권한, 설정, Slack 이름, JSM 요청)와 `n8n`(자동화: AI 초안, Jira 등록, 알림)으로 요청을 넘기고, `backend`와 `n8n`은 둘 다 `postgres`를 씁니다. 2026-12-20 전에는 `frontend`가 `intake-web`, `backend`가 `admin-api`였고, 키와 DB 계정 이름도 함께 바꿨습니다(`opsflow_backend`, `opsflow_n8n`). 그 전에 구축한 VM: [이름 모두 바꾸기](../operations-runbook.md#2026-12-21-전에-구축한-vm에서-이름-모두-바꾸기).
- **이 Phase에 없는 것:**
  - JSM 접수 경로: [Phase 5H](phase-5h.md#한국어)에서 따로 만들었습니다(최근 JSM 요청 목록에서 고르기). 7.13 뒤에 적용합니다.
  - Oracle SR 동기화(구축 계획 Phase 6).
  - SSO(5G.5).

### 시작 전에

- 파일럿이 처음부터 끝까지 동작합니다: [Phase 1~5F](README.md#한국어).
- 대상 컴파트먼트에서 네트워크, 컴퓨트, Bastion, API Gateway, 인증서, 로깅 권한.
- 새 스페이스와 필드, 서비스 계정 권한을 줄 Jira 사이트 관리자.
- OpsFlow를 쓸 회사 공인 IP 대역과, 사람들이 입력할 호스트 이름.
- 그 호스트 이름의 TLS 인증서(OCI Certificates). 처음 시험은 Gateway 기본 호스트 이름으로도 됩니다.
- 이 가이드가 적으라고 하는 값을 모을, 저장소 밖 비공개 메모.

### 단계

#### 7.1 옮길 것과 새로 시작할 것 정하기

- **화면:** 회의 또는 비공개 메모.
- **할 일:** 아래를 정해서 적습니다. 나머지 단계는 괄호 안 기본값을 전제로 합니다.
  1. 데이터: OpsFlow DB는 비워서 시작(기본). 파일럿 기록은 새 스페이스에 없는 테스트 이슈 키를 가리킵니다.
  2. n8n 워크플로: 파일럿에서 파일로 옮김(기본). 자격 증명은 새 VM에서 다시 만듭니다.
  3. Jira: 새 스페이스(2026-12-20 소유자 결정). 옛 테스트 스페이스는 그대로 둡니다.
  4. Slack: 같은 앱과 봇 토큰(기본). 고객사 채널은 설정 화면에서 다시 연결합니다.
  5. 로그인: 팀 공용 계정 하나(2026-12-19 소유자 계획), 새 비밀번호.
- **성공 시:** 모든 항목에 답과 담당자가 있습니다.
- **근거:** 재구성.

#### 7.2 VM과 Gateway용 네트워크 만들기

- **화면:** OCI 콘솔 → **Networking** → **Virtual cloud networks**.
- **할 일:**
  1. VM용 VCN, NAT 게이트웨이, 라우트 테이블, 보안 목록, 사설 서브넷을 [Phase 1의 1.1~1.4](phase-1.md#11-vcn-만들기)처럼 새 이름으로 만듭니다.
  2. VCN에 **Internet gateway**를 추가하고, `0.0.0.0/0` → 그 인터넷 게이트웨이인 라우트 테이블을 만듭니다.
  3. API Gateway용 **공개** 리전 서브넷 `<GATEWAY_SUBNET_CIDR>`를 그 라우트 테이블과 빈 보안 목록으로 하나 더 만듭니다.
  4. 네트워크 보안 그룹 `<GATEWAY_NSG>`: 수신은 회사 대역 `<COMPANY_CIDR>`마다 TCP 443만. 송신은 `<VM_SUBNET_CIDR>`로 TCP 8080.
  5. 네트워크 보안 그룹 `<VM_NSG>`: 수신은 `<GATEWAY_SUBNET_CIDR>`에서 TCP 8080만.
- **성공 시:** 서브넷 두 개가 *Available*. VM 서브넷은 *Private*, Gateway 서브넷은 *Public*.
- **실패 시 확인:** 인터넷 게이트웨이가 없는 VCN에는 공개 서브넷을 만들 수 없습니다. 먼저 추가합니다.
- **근거:** API Gateway 네트워크 예시 문서로 재구성.

> **참고**
> - `<GATEWAY_SUBNET_CIDR>`: VCN 안의 Gateway용 작은 대역. 예: `10.1.2.0/24`.
> - `<VM_SUBNET_CIDR>`: 1번에서 만든 VM 사설 서브넷. 예: `10.1.1.0/24`.
> - `<COMPANY_CIDR>`: OpsFlow를 쓸 수 있는 회사 공인 IP 대역. 예: `198.51.100.0/24`. 네트워크 팀에 묻고, 대역마다 규칙을 하나씩 넣습니다.
> - `<GATEWAY_NSG>`, `<VM_NSG>`: 직접 정하는 이름. 예: `opsflow-gw-nsg`, `opsflow-vm-nsg`.

#### 7.3 VM 만들고 Docker 설치

- **화면:** OCI 콘솔 → **Compute** → **Instances**, 그다음 Bastion.
- **할 일:** 7.2의 사설 서브넷에서 [Phase 1의 1.5~1.9](phase-1.md#15-vm-만들기)를 따릅니다. **Networking → Network security groups**에 `<VM_NSG>`를 붙입니다. 사설 주소 `<VM_PRIVATE_IP>`를 적습니다.
- **성공 시:** Bastion으로 들어간 새 VM에서 `docker compose version`, `git --version`이 답합니다.
- **근거:** 재구성.

> **참고** `<VM_PRIVATE_IP>`: 인스턴스 화면 → **Primary VNIC** → **Private IPv4 address**.

#### 7.4 Compose 프로젝트와 DB 만들기

- **화면:** VM 셸.
- **할 일:** 저장소를 받고 새 폴더 `<OPS_DIR>`에 Compose 프로젝트를 만든 뒤 PostgreSQL과 n8n을 띄웁니다.
- **붙여 넣을 내용:**

  ```bash
  git clone https://github.com/haksuperman/opsflow-repo.git ~/opsflow-repo
  bash ~/opsflow-repo/deploy/prepare-pilot.sh ~/<OPS_DIR>
  cd ~/<OPS_DIR>
  sudo docker compose up -d
  sleep 20; sudo docker compose ps
  ```

- **성공 시:** `postgres`가 `healthy`, `n8n`이 `Up`.
- **실패 시 확인:** `mkdir: cannot create directory`: 폴더가 이미 있습니다. 새 이름을 씁니다. 스크립트는 폴더를 덮어쓰지 않습니다.
- **근거:** [`prepare-pilot.sh`](../../deploy/prepare-pilot.sh)와 [Phase 2](phase-2.md#한국어)로 재구성.

> **참고** `<OPS_DIR>`: 운영 프로젝트의 새 폴더 이름. 예: `opsflow-ops`. 이후 단계는 모두 이 폴더에서 합니다.
>
> **두 폴더:** `~/opsflow-repo`는 GitHub에서 받은 공용 코드와 가이드입니다. 비밀 값이 없고, 여기서 실행하지 않으며, `git pull`로 새 버전을 받습니다. `<OPS_DIR>`에는 이 VM만의 것이 있습니다. 비밀 값이 든 `.env`, `compose.yaml`, 저장소에서 복사해 온 파일입니다. 실제 데이터는 `<OPS_DIR>` 프로젝트의 Docker 볼륨에 있습니다. 백업은 `<OPS_DIR>`와 DB 덤프를 챙기면 되고, 저장소는 언제든 다시 받을 수 있습니다. 예전에 `~/msp-opsflow`로 받은 VM은 `mv ~/msp-opsflow ~/opsflow-repo`로 이름을 바꿉니다.

#### 7.5 마이그레이션 모두 적용

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 먼저 [Phase 5F의 5F.2.1](phase-5f.md#5f21-env에-키-추가와-db-계정-만들기) 블록으로 설정용 DB 계정 `opsflow_backend`를 만듭니다(`<OPS_DIR>`에서 실행). 마이그레이션 0007이 이 계정을 씁니다. 그다음 마이그레이션을 번호 순서대로 적용합니다.
- **붙여 넣을 내용:**

  ```bash
  for f in ~/opsflow-repo/db/migrations/*.sql; do
    echo "== $f"
    sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < "$f" || break
  done
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  ```

  마지막 명령은 등록 중복 방지 표 `jira_submission_guard`를 만듭니다([Phase 5A의 5A.1](phase-5a.md#한국어)). 번호 붙은 마이그레이션이 아니라서 따로 만들어야 하고, 없으면 **등록**이 모두 실패합니다.
- **성공 시:** 파일마다 문장을 출력하고 `COMMIT`으로 끝납니다. 마지막 파일은 `0011_jsm_intake.sql`입니다. 중복 방지 표는 `CREATE TABLE`을 출력합니다.
- **실패 시 확인:** 0007 이후에서 `role "opsflow_backend" does not exist`: 계정 만들기를 건너뛴 것입니다. 5F.2.1을 하고 그 파일부터 다시 돌립니다. 예: `for f in ~/opsflow-repo/db/migrations/00{07,08,09,10,11}_*.sql; do …`. 중간에 멈춘 파일은 통째로 되돌려집니다.
- **근거:** 재구성.

#### 7.6 새 Jira 스페이스를 만들고 ID 적기

- **화면:** Jira, 그다음 VM 셸.
- **할 일:**
  1. [Phase 3의 3.2~3.4](phase-3.md#32-요청-테스트-스페이스-만들기)처럼 스페이스와 접수 필드를, [Phase 5C의 5C.4·5C.5](phase-5c.md#한국어)처럼 메일 필드를 만듭니다.
  2. 모든 고객사를 `고객사` 필드 선택지로 넣습니다([관리자 매뉴얼 「신규 고객사 등록」](../operations-runbook.md#한국어)의 1).
  3. 서비스 계정 `opsflow-bot`과 팀 그룹 `<JIRA_TEAM_GROUP>`에 새 스페이스 권한을 줍니다([Phase 3의 3.6·3.7](phase-3.md#한국어)). 같은 사이트면 서비스 계정과 토큰은 그대로 씁니다.
  4. 비공개 메모에 적습니다: `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, 필드 ID `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_CUSTOMER>`, `<CF_CHANNEL>`, `<CF_ORIGIN>`, `<CF_MAIL_SUBJECT>`, `<CF_MAIL_MESSAGE_ID>`, `<CF_PARTICIPANTS>`(여러 명 사용자 필드 `참여자`, [Phase 5A의 5A.5b](phase-5a.md#5a5b-참여자-추가-2026-12-21)).
- **성공 시:** [Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기) 생성 메타데이터에 모든 필드가 새 `customfield_…` ID로 나오고, `고객사` 선택지에 모든 고객사가 있습니다.
- **실패 시 확인:** 생성 메타데이터에 필드가 없음: 그 스페이스의 만들기 화면에 필드가 없습니다.
- **근거:** 재구성.

> **참고**
> - `<JIRA_PROJECT_KEY>`: 새 스페이스의 키. 이슈 키 앞부분입니다.
> - `<ISSUE_TYPE_ID>`: OpsFlow가 만드는 업무 유형의 번호. 생성 메타데이터에서 봅니다.
> - `<CF_…>`: 생성 메타데이터의 각 필드 `fieldId`.

#### 7.7 n8n 자격 증명 만들기

- **화면:** 새 VM의 5678 포트를 포워딩하는 두 번째 Bastion 세션([Phase 1의 1.7](phase-1.md#17-세션-열고-접속하기)), 그다음 n8n → **Overview** → **Credentials**.
- **할 일:** 소유자 계정을 만들고, 아래 자격 증명을 파일럿과 같은 이름으로 만듭니다.
  - Jira Basic Auth 자격 증명([Phase 3의 3.8](phase-3.md#한국어))
  - 접수 Webhook 키([Phase 4의 4.1](phase-4.md#한국어)). 키는 새로 만듭니다.
  - Slack 봇 토큰([Phase 5B의 5B.3](phase-5b.md#한국어))
  - OCI Generative AI 자격 증명과 Postgres 자격 증명(파일럿과 같게)
- **새로 만들지 않고 옮기기(n8n 3.x):** 암호화된 내보내기는 `N8N_ENCRYPTION_KEY`가 같아도 다른 n8n 3.x 설치본에서 열 수 없습니다. 설치본마다 자기 n8n DB에 둔 내부 키(`Deployment key 'signing.hmac'`)로 자격 증명을 한 번 더 잠그기 때문입니다. 파일럿에서 풀린 상태로 내보내 새 VM에서 가져옵니다. 파일에 토큰이 평문으로 있으니 `chmod 600`으로 두고, 옮긴 뒤 모든 곳에서 바로 지웁니다.
  1. 파일럿: `sudo docker compose exec -T n8n n8n export:credentials --all --decrypted --output=/tmp/cp.json`, 이어서 `sudo docker compose cp n8n:/tmp/cp.json ~/cp.json`, `sudo docker compose exec -T n8n rm /tmp/cp.json`, `sudo chown opc: ~/cp.json; chmod 600 ~/cp.json`.
  2. 새 VM으로 옮기고(예: Tabby SFTP), 파일럿에서 `shred -u ~/cp.json`, PC의 사본도 지웁니다.
  3. 새 VM: `chmod 600 ~/cp.json`, `sudo docker compose cp ~/cp.json n8n:/tmp/cp.json`, `sudo docker compose exec -T n8n n8n import:credentials --input=/tmp/cp.json`, `sudo docker compose exec -T n8n rm /tmp/cp.json; shred -u ~/cp.json`.
  4. Postgres 자격 증명을 열어 **Password**를 이 VM의 `OPSFLOW_N8N_DB_PASSWORD`로 바꿉니다(Host `postgres`, Database `opsflow`, User `opsflow_n8n`). 나머지는 열어서 **Save**합니다. 워크플로도 `export:workflow --all`과 `import:workflow`로 같은 방법으로 옮길 수 있고, 꺼진 상태로 들어옵니다.
  5. 접수 Webhook 키를 그대로 옮겼다면 파일럿의 `OPSFLOW_INTAKE_WEBHOOK_KEY`를 이 VM의 `.env`에 넣어 nginx가 같은 키를 보내게 합니다.
- **성공 시:** 테스트가 있는 자격 증명은 *Connection tested successfully*.
- **실패 시 확인:** 가져온 자격 증명의 칸이 비어 있음: 암호화된 내보내기에서 온 것입니다. 풀린 파일을 그 위에 다시 가져옵니다.
- **근거:** 재구성. 옮기기는 운영 VM에서 기록됨(2026-12-20).

#### 7.8 워크플로를 옮기고 새 스페이스로 바꾸기

- **화면:** 파일럿 n8n, 그다음 새 n8n.
- **할 일:**
  1. 파일럿 n8n에서 OpsFlow 워크플로마다 **⋯** → **Download**. 파일은 저장소 밖에 둡니다. 노드 설정이 들어 있고 비밀 값은 없습니다.
  2. 새 n8n에서 파일마다 **Overview** → **Create** → **Import from file**. 자격 증명 경고가 뜬 노드를 열고 7.7의 자격 증명을 고릅니다.
  3. 옛 테스트 스페이스의 Jira 값을 바꿉니다.

     | 워크플로 | 노드 | 바꿀 값 |
     | --- | --- | --- |
     | `opsflow-intake-draft-api` | `Jira - 생성 메타데이터 조회` | URL의 `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>` |
     | `opsflow-intake-draft-api` | `Code - 초안 응답 구성` | `<CF_CUSTOMER>`, `<CF_ORIGIN>` |
     | `opsflow-intake-submit-api` | `Jira - 생성 메타데이터 조회` | 같은 URL |
     | `opsflow-intake-submit-api` | `Code - Jira 등록 데이터 구성` | `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, 모든 `<CF_…>` |
     | `opsflow-followup-alert` | Jira 검색 노드 | JQL의 `project = <JIRA_PROJECT_KEY>` |
     | `opsflow-followup-checkpoint` | Jira 검색 노드 | 같은 JQL |

     2026-12-20 이전 파일럿에서 옮긴 워크플로는 접수 ID를 Jira에 넣습니다. `Code - Jira 등록 데이터 구성`에서 `const FIELD` 안의 `intakeId: …` 줄과 `[FIELD.intakeId]: req.intake_id,` 줄을 지우고, 새 스페이스에는 `OpsFlow 접수 ID` 필드를 만들지 않습니다.
  4. 워크플로마다 Version name `vX.Y.Z - 운영 Jira 스페이스로 전환`으로 Publish합니다. Z는 파일럿의 마지막 버전에서 올립니다.
  5. 예약 워크플로 두 개(`opsflow-followup-alert`, `opsflow-followup-checkpoint`)는 7.14까지 Publish하지 않습니다.
- **성공 시:** 자격 증명 경고가 있는 노드가 없고, 각 워크플로에서 옛 프로젝트 키를 찾아도 나오지 않습니다.
- **실패 시 확인:** 가져온 노드가 없는 자격 증명 ID를 가리킴: 노드에서 자격 증명을 다시 고릅니다.
- **근거:** n8n 가져오기·내보내기 문서로 재구성.

#### 7.9 Gateway용으로 입구와 백엔드 띄우기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:**
  1. [Phase 5F의 5F.2.1, 5F.2.6~5F.3.3](phase-5f.md#5f21-env에-키-추가와-db-계정-만들기)을 따릅니다. 5F.3.1의 `OPSFLOW_JIRA_*` 값은 7.6 값을 쓰고, [5F.5.2](phase-5f.md#552-가이드-메뉴-넣기와-상단-위치-맞추기)의 가이드 파일도 복사합니다.
  2. `.env`에 Gateway 값을 넣고 `frontend`를 다시 만듭니다.
  3. JSM 접수 경로를 쓰려면 이 단계 뒤에 [Phase 5H](phase-5h.md#한국어)를 따릅니다.
- **붙여 넣을 내용:**

  ```bash
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'VM private IP: ' ip; read -r -p 'gateway subnet CIDR: ' gw
  printf 'OPSFLOW_WEB_BIND=%s\nOPSFLOW_TRUSTED_PROXY=%s\nOPSFLOW_COOKIE_SECURE=on\n' "$ip" "$gw" | sudo tee -a .env >/dev/null
  unset ip gw
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  ```

- **성공 시:** `frontend`에 `127.0.0.1:8080` 대신 `<VM_PRIVATE_IP>:8080->8080/tcp`가 보입니다.
- **실패 시 확인:** `frontend`가 `Restarting`이고 기록에 `unknown "opsflow_trusted_proxy" variable`이나 `${OPSFLOW_TRUSTED_PROXY}`가 보임: `compose.override.yaml`이 템플릿보다 옛 버전입니다. 저장소에서 둘 다 다시 복사합니다.
- **근거:** 재구성. 템플릿과 override는 로컬 확인.

#### 7.10 API Gateway 만들기

- **화면:** OCI 콘솔 → **Developer Services** → **API Management** → **Gateways**.
- **할 일:**
  1. **Create gateway**: Name `<GATEWAY_NAME>`, Type **Public**, 7.2의 Gateway 서브넷, **Network security groups** `<GATEWAY_NSG>`, 인증서 `<TLS_CERTIFICATE>`(처음 시험은 기본값).
  2. Gateway → **Deployments** → **Create deployment** → **From scratch**: Name `opsflow`, **Path prefix** `/`.
  3. **API logging policies**: **Execution log level** *Information*. **Authentication**: **No Authentication**(로그인은 OpsFlow가 직접 하고, 누가 들어올 수 있는지는 Gateway NSG가 막습니다).
  4. **Routes** → 경로 하나: **Path** `/{path*}`, **Methods** `ANY` 하나만, **Add a single backend**, **Backend type** *HTTP*, **URL** `http://<VM_PRIVATE_IP>:8080/${request.path[path]}`, **Connection establishment timeout** `10`, **Request transmit timeout** `60`, **Reading response timeout** `150`.
  5. **Create**.
  6. 배포가 *Active*가 된 뒤: **Observability & Management** → **Logging** → **Logs** → **Enable service log**: Service **API Gateway**, Resource는 배포 `opsflow`, Log category **Access**, 로그 그룹(예: `opsflow-logs`). Log category **Execution**으로 한 번 더 합니다. 배포 화면에서는 수준만 고르고, 로그는 여기서 켜야 남습니다.
- **성공 시:** 배포가 *Active*이고 엔드포인트 `https://<GATEWAY_HOST>/`가 보입니다. **Logs**에 Access와 Execution 로그가 *Active*로 보입니다.
- **실패 시 확인:**
  - 브라우저에 `504`(시간 초과): Gateway가 VM 8080에 연결하지 못했습니다. VM NSG 수신(`<GATEWAY_SUBNET_CIDR>`에서 TCP 8080), Gateway NSG 송신(`<VM_SUBNET_CIDR>`로 TCP 8080), VM VNIC에 VM NSG가 붙었는지, VM의 `firewalld`가 8080을 막는지 봅니다.
  - 콘솔이 접두사 `/`를 받지 않음: 접두사를 `/opsflow`로 두고 `https://<GATEWAY_HOST>/opsflow/`로 안내합니다. 이 경우 OpsFlow의 절대 경로(`/login/`, `/admin/`, `/api/…`)를 나중에 고쳐야 하므로, 전용 호스트 이름을 쓰는 편이 낫습니다.
  - AI 초안이 10초쯤에서 끊김: 응답 읽기 시간 제한이 기본값 10초로 남았습니다. 초안은 최대 130초 걸릴 수 있습니다.
- **근거:** API Gateway HTTP 백엔드·경로 문서로 재구성. Gateway 요청 본문 한도는 20MB로, 접수 웹 첨부 한도 16MB보다 큽니다.

> **참고**
> - `<GATEWAY_NAME>`: 직접 정하는 이름. 예: `opsflow-gw`.
> - `<TLS_CERTIFICATE>`: **Identity & Security → Certificates**의 호스트 이름 인증서.
> - `<GATEWAY_HOST>`: 사람들이 입력할 호스트 이름(Gateway 호스트 이름을 가리키는 DNS 레코드), 또는 배포 화면에 나오는 Gateway 자체 호스트 이름.

#### 7.11 다른 입구 모두 닫기

- **화면:** OCI 콘솔 → VM의 VCN, 그다음 VM 셸.
- **할 일:**
  1. VM 보안 목록에는 VCN에서 오는 TCP 22(Bastion)만 둡니다. 8080은 `<VM_NSG>`로 Gateway 서브넷에서만 열립니다.
  2. n8n과 PostgreSQL은 `127.0.0.1`에 그대로 둡니다(`prepare-pilot.sh`가 그렇게 엽니다). 확인합니다.

     ```bash
     sudo ss -ltnp | grep -E ':(5678|5432|8080|8090)\b'
     ```

- **성공 시:** 5678은 `127.0.0.1:5678`, 8080은 `<VM_PRIVATE_IP>:8080`. 5432와 8090은 안 보입니다(Docker 안에만 있음).
- **근거:** 재구성.

#### 7.12 Gateway로 확인

- **화면:** 회사 PC 브라우저, 회사 밖 네트워크(예: Wi-Fi를 끈 휴대폰), 그다음 VM 셸.
- **할 일:**
  1. 회사 밖에서 `https://<GATEWAY_HOST>/`를 엽니다. 답이 없어야 합니다(시간 초과).
  2. 회사 PC에서 열어 공용 계정으로 로그인하고, 설정 화면과 가이드 두 개(`/help/?doc=admin`의 `?doc=`가 유지되는지)를 열고, 가상 메시지로 AI 초안을 하나 만듭니다.
  3. 브라우저 개발자 도구 → **Application** → **Cookies**: `opsflow_session`에 **Secure**와 **HttpOnly**가 있습니다.
  4. VM에서 마지막 접속 기록을 봅니다.

     ```bash
     sudo docker compose logs --tail 5 frontend | grep -E 'GET|POST'
     ```

- **성공 시:**
  - 회사 밖: 답이 없습니다.
  - 회사 PC: 화면이 동작하고, 10초가 넘게 걸리는 초안도 도착합니다.
  - 기록 줄이 Gateway 서브넷 주소가 아니라 회사 공인 주소로 시작합니다.
- **실패 시 확인:**
  - 기록 줄이 Gateway 서브넷 주소로 시작: Gateway가 `X-Forwarded-For`를 보내지 않았습니다. 로그인은 되지만, 1분에 10번 제한을 모두가 나눠 씁니다. 배포에 접속자 IP별 Rate limiting 정책을 넣고 구축 계획에 적습니다.
  - `/help/?doc=admin`이 사용자 가이드를 엶: Gateway가 쿼리를 빠뜨렸습니다. 경로의 URL을 확인합니다.
- **근거:** 재구성.

#### 7.13 사람, 고객사, 휴무일 등록

- **화면:** VM 셸, 그다음 Gateway로 연 설정 화면.
- **할 일:**
  1. 첫 관리자와 공용 로그인 계정을 등록합니다([Phase 5F의 5F.2.2·5F.2.6](phase-5f.md#한국어)).
  2. 설정 → **알림 설정** → **Jira 링크 주소** → 사이트 주소.
  3. 고객사마다: Slack 채널을 만들고 봇을 초대한 뒤, **연결하기**에서 채널과 담당자를 넣고 **테스트 메시지**, **저장**([관리자 매뉴얼 「신규 고객사 등록」](../operations-runbook.md#한국어)).
  4. **휴무일**에 그해 공휴일을 넣습니다.
  5. **알림 설정**에서 **아침 브리핑·알림**, **AI 분석**, **업무 중 확인(14:00)**을 차례로 **켜기**. 새 DB는 셋 다 꺼진 채로 시작해 고객사를 연결하기 전에 브리핑이 나가지 않습니다. 한 번 켜면 끄는 버튼은 없습니다(기본 적용, 2026-12-20 소유자 결정). 버튼은 관리자에게만 보입니다.
- **성공 시:** 모든 고객사가 *연결됨*이고 ID 옆에 이름이 보이며, **변경 기록**에 변경마다 줄이 있습니다. 세 스위치가 *기본 적용*입니다.
- **근거:** 재구성.

#### 7.14 파일럿에서 넘어가기

- **화면:** 파일럿 n8n, 새 n8n, 그다음 Slack.
- **할 일:** 영업일 14:00 이후에:
  1. 파일럿 n8n: `opsflow-followup-alert`와 `opsflow-followup-checkpoint`를 Unpublish합니다. 파일럿은 더 보내지 않습니다.
  2. 새 n8n: 같은 두 워크플로를 Publish합니다.
  3. 팀에 새 주소 `https://<GATEWAY_HOST>/`와 로그인을 알립니다.
  4. 파일럿 VM은 2주 동안 지우지 않고 멈춰 둡니다.
- **성공 시:** 다음 영업일 09:00에 연결된 모든 고객사 채널이 새 VM에서 브리핑을 한 번씩 받고, 파일럿에서는 오지 않습니다.
- **실패 시 확인:** 한 채널에 브리핑이 두 번: 파일럿 워크플로가 아직 Publish 상태입니다.
- **근거:** 재구성.

#### 7.15 평소 운영 준비

- **화면:** VM 셸, 그다음 관리자 매뉴얼.
- **할 일:**
  1. Docker 로그 제한: `compose.override.yaml`의 서비스마다 `logging: {driver: json-file, options: {max-size: "10m", max-file: "5"}}`를 넣거나 `/etc/docker/daemon.json`에 넣고 컨테이너를 다시 만듭니다.
  2. n8n 실행 기록을 짧게: `n8n`에 `EXECUTIONS_DATA_PRUNE: "true"`, `EXECUTIONS_DATA_MAX_AGE: "336"`(14일).
  3. 실데이터가 들어오기 전에 Object Storage로 하루 한 번 DB 덤프를 계획합니다(관리자 매뉴얼 「알려진 빈틈」).
  4. 토큰 만료일과 [관리자 매뉴얼](../operations-runbook.md#한국어)의 정기 확인을 팀 달력에 넣습니다.
- **성공 시:** `docker inspect`에 로그 옵션이 보이고, n8n **Executions**에 14일보다 오래된 실행이 없습니다.
- **근거:** Docker와 n8n 문서로 재구성.

### 완료 확인

- OpsFlow가 `https://<GATEWAY_HOST>/`에서 회사 대역에서만 답하고, 회사 밖에서는 답하지 않습니다.
- 로그인 쿠키가 `Secure`이고, nginx 기록에 사람마다 공인 주소가 남습니다.
- 가상 요청이 접수부터 새 Jira 스페이스까지 가고, 다음 날 아침 브리핑이 연결된 고객사 채널마다 한 번씩 갑니다.
- 파일럿은 더 보내지 않습니다.

---

- [OCI API Gateway: HTTP back end](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Tasks/apigatewayusinghttpbackend.htm), [route path wildcards](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Tasks/apigatewayaddingparamswildcards.htm), [limits](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Reference/apigatewaylimits.htm), [network examples](https://docs.oracle.com/iaas/Content/APIGateway/Concepts/apigatewaynetworkconfigexample.htm)
- [nginx: ngx_http_realip_module](https://nginx.org/en/docs/http/ngx_http_realip_module.html)
- [n8n: export and import workflows](https://docs.n8n.io/workflows/export-import/), [execution data pruning](https://docs.n8n.io/hosting/configuration/environment-variables/executions/)
- [Docker: json-file logging driver](https://docs.docker.com/engine/logging/drivers/json-file/)
