# Phase 7 guide: open OpsFlow through API Gateway

[English](#phase-7-guide-open-opsflow-through-api-gateway) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** built and in use: people open OpsFlow through an OCI API Gateway limited to company IP ranges, and requests are registered from mail and JSM. Not reported back: whether the nginx log shows each person's address (7.5) and the settings of 7.7.
- **What you build:** a public API Gateway in front of the private VM. HTTPS ends at the gateway; the gateway calls `frontend` on the VM's private address. n8n, PostgreSQL and `backend` stay closed.
- **What `frontend` does behind the gateway:** it listens on the private address (`OPSFLOW_WEB_BIND`), takes the visitor's address from `X-Forwarded-For` only when the request comes from the gateway subnet (`OPSFLOW_TRUSTED_PROXY`), so the sign-in limit counts each person, and marks the sign-in cookie `Secure` (`OPSFLOW_COOKIE_SECURE=on`).
- **Containers:** `frontend` (nginx) passes calls to `backend` (Node.js: member roles, settings, Slack names, JSM requests) and to `n8n` (AI drafts, Jira registration, alerts); `backend` and `n8n` both use `postgres`.
- **Gate:** real customer requests are used only after requirement PR-04 is approved: customer and company approval of processing region, storage, retention and access. This guide is not that approval.
- **Not in this phase:** Oracle SR sync (outside OpsFlow) and single sign-on (5G.5).

## Before you start

- [Phases 1 to 5F](README.md#build-order-for-a-new-setup) work through the SSH forward.
- OCI rights in the target compartment for networking, API Gateway, certificates and logging.
- The company's public IP ranges that may use OpsFlow, and the host name people will type.
- A TLS certificate for that host name in OCI Certificates, or the gateway's default host name for a first test.
- A private notes file outside the repository for every value this guide asks you to note.

## Steps

### 7.1 Create the network for the gateway

- **Where:** OCI Console → **Networking** → **Virtual cloud networks** → the VCN of [Phase 1](phase-1.md#11-create-the-vcn).
- **Do:**
  1. Add an **Internet gateway** to the VCN, and a route table `0.0.0.0/0` → that internet gateway.
  2. Create a **public** regional subnet `<GATEWAY_SUBNET_CIDR>` for API Gateway with that route table and its own empty security list. The VM stays in its private subnet.
  3. Create a network security group `<GATEWAY_NSG>`: ingress TCP 443 from each company range `<COMPANY_CIDR>`, nothing else. Egress TCP 8080 to `<VM_SUBNET_CIDR>`.
  4. Create a network security group `<VM_NSG>`: ingress TCP 8080 from `<GATEWAY_SUBNET_CIDR>` only.
  5. **Compute** → **Instances** → the VM → **Networking** → **Network security groups** → **Edit** → add `<VM_NSG>`. On the same page note the private address `<VM_PRIVATE_IP>`.
- **Success:** two subnets are *Available*: the VM subnet *Private*, the gateway subnet *Public*. The VM page lists `<VM_NSG>`.
- **If it fails:** a public subnet cannot be created in a VCN without an internet gateway; add it first.
- **Source:** Reconstructed from the API Gateway network examples.

> **Placeholders**
> - `<GATEWAY_SUBNET_CIDR>`: a small unused range inside the VCN, for example `10.1.2.0/24`.
> - `<VM_SUBNET_CIDR>`: the VM's private subnet of [Phase 1](phase-1.md), for example `10.1.1.0/24`.
> - `<COMPANY_CIDR>`: a company public IP range allowed to use OpsFlow, for example `198.51.100.0/24`. Ask the network team; add one rule per range.
> - `<GATEWAY_NSG>`, `<VM_NSG>`: names you choose, for example `opsflow-gw-nsg` and `opsflow-vm-nsg`.
> - `<VM_PRIVATE_IP>`: the instance page → **Primary VNIC** → **Private IPv4 address**.

### 7.2 Let `frontend` listen for the gateway

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add the gateway values to `.env` and recreate `frontend`. From here the SSH forward to `127.0.0.1:8080` stops working.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'VM private IP: ' ip; read -r -p 'gateway subnet CIDR: ' gw
  sudo sed -i '/^OPSFLOW_WEB_BIND=/d; /^OPSFLOW_TRUSTED_PROXY=/d; /^OPSFLOW_COOKIE_SECURE=/d' .env
  printf 'OPSFLOW_WEB_BIND=%s\nOPSFLOW_TRUSTED_PROXY=%s\nOPSFLOW_COOKIE_SECURE=on\n' "$ip" "$gw" | sudo tee -a .env >/dev/null
  unset ip gw
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  ```

- **Success:** `frontend` shows `<VM_PRIVATE_IP>:8080->8080/tcp` instead of `127.0.0.1:8080`.
- **If it fails:** `cannot assign requested address`: the private IP is wrong. `frontend` is `Restarting` and the log says `unknown "opsflow_trusted_proxy" variable`: `compose.override.yaml` is older than the template; run [Phase 5F, steps 5F.3.2 and 5F.3.3](phase-5f.md#5f32-start-backend) again.
- **Source:** Recorded (2026-12-22, containers built from these files with stand-in addresses).

> **Placeholder** `<OPS_DIR>`: the folder of the Compose project ([Phase 2, step 2.1](phase-2.md)).

### 7.3 Create the API Gateway

- **Where:** OCI Console → **Developer Services** → **API Management** → **Gateways**.
- **Do:**
  1. **Create gateway**: Name `<GATEWAY_NAME>`; Type **Public**; the gateway subnet of 7.1; **Network security groups** `<GATEWAY_NSG>`; certificate `<TLS_CERTIFICATE>` (or the default for a first test).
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

### 7.4 Close every other way in

- **Where:** OCI Console → the VM's VCN, then the VM shell.
- **Do:**
  1. The VM's security list keeps only TCP 22 from the VCN (bastion). Port 8080 is open only through `<VM_NSG>` from the gateway subnet.
  2. n8n and PostgreSQL stay on `127.0.0.1` (`prepare-pilot.sh` binds them there). Check:

     ```bash
     sudo ss -ltnp | grep -E ':(5678|5432|8080|8090)\b'
     ```

- **Success:** 5678 shows `127.0.0.1:5678`, 8080 shows `<VM_PRIVATE_IP>:8080`, and 5432 and 8090 do not appear (they stay inside Docker).
- **Source:** Reconstructed.

### 7.5 Check through the gateway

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

### 7.6 Register people, customers and holidays

- **Where:** the settings page, `https://<GATEWAY_HOST>/admin/`.
- **Do:**
  1. Add the people who will use OpsFlow ([admin manual, *Add a person*](../operations-runbook.md#add-a-person)), or use one shared team account.
  2. **알림 설정** → **Jira 링크 주소**: check the site address.
  3. For each customer: create its Slack channel and invite the bot, then **연결하기** with the channel and owners, **테스트 메시지**, **저장** ([admin manual, *Add a new customer*](../operations-runbook.md#add-a-new-customer)).
  4. **휴무일** → add the year's public holidays.
  5. **알림 설정** → **켜기** on **아침 브리핑·알림**, **AI 분석** and **업무 중 확인(14:00)** if one is still off. A new database starts with all three off, so nothing is posted before customers are connected. Only admins see the button, and the page has no button to turn a switch off again.
  6. In n8n check that `opsflow-followup-alert` and `opsflow-followup-checkpoint` are published.
- **Success:** every customer shows *연결됨* with names next to the IDs, **변경 기록** lists each change, and all three switches show *기본 적용*. The next business day at 09:00 every connected channel gets one briefing.
- **If it fails:** no briefing: [admin manual, *No morning briefing*](../operations-runbook.md#no-morning-briefing).
- **Source:** Reconstructed.

### 7.7 Set up the routine operation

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
- A synthetic request goes from intake to the Jira space, and the next morning's briefing reaches every connected customer channel once.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 구축해서 사용 중: 회사 IP 대역만 허용한 OCI API Gateway로 OpsFlow를 열고, 메일과 JSM에서 요청을 등록합니다. 결과를 받지 못한 것: nginx 기록에 사람별 주소가 보이는지(7.5), 7.7의 설정.
- **만드는 것:** 사설 VM 앞의 공개 API Gateway. HTTPS는 Gateway에서 끝나고, Gateway가 VM 사설 주소의 `frontend`를 부릅니다. n8n, PostgreSQL, `backend`는 계속 닫혀 있습니다.
- **Gateway 뒤에서 `frontend`가 하는 일:** 사설 주소에서 받고(`OPSFLOW_WEB_BIND`), Gateway 서브넷에서 온 요청만 `X-Forwarded-For`의 접속자 주소를 믿어 로그인 횟수 제한을 사람마다 세고(`OPSFLOW_TRUSTED_PROXY`), 로그인 쿠키에 `Secure`를 붙입니다(`OPSFLOW_COOKIE_SECURE=on`).
- **컨테이너:** `frontend`(nginx)가 `backend`(Node.js: 회원 역할, 설정, Slack 이름, JSM 요청)와 `n8n`(AI 초안, Jira 등록, 알림)을 부르고, `backend`와 `n8n`은 `postgres`를 씁니다.
- **관문:** 실제 고객 요청은 요구사항 PR-04(처리 리전, 저장, 보존, 열람 권한에 대한 고객·회사 승인) 뒤에만 씁니다. 이 가이드는 그 승인이 아닙니다.
- **이 Phase 밖:** Oracle SR 동기화(OpsFlow 범위 밖), SSO(5G.5).

### 시작 전에

- [Phase 1~5F](README.md#신규-구축-순서)가 SSH 포워딩으로 동작합니다.
- 대상 컴파트먼트의 네트워크, API Gateway, 인증서, 로깅 권한.
- OpsFlow를 쓸 수 있는 회사 공인 IP 대역과 사람들이 입력할 호스트 이름.
- 그 호스트 이름의 TLS 인증서(OCI Certificates). 처음 시험은 Gateway 기본 호스트 이름도 됩니다.
- 이 가이드가 적으라는 값을 둘 저장소 밖의 비공개 메모.

### 단계

#### 7.1 Gateway용 네트워크 만들기

- **화면:** OCI 콘솔 → **Networking** → **Virtual cloud networks** → [Phase 1](phase-1.md#11-vcn-만들기)의 VCN.
- **할 일:**
  1. VCN에 **Internet gateway**를 추가하고, `0.0.0.0/0` → 그 인터넷 게이트웨이인 라우트 테이블을 만듭니다.
  2. API Gateway용 **공개** 리전 서브넷 `<GATEWAY_SUBNET_CIDR>`를 그 라우트 테이블과 빈 보안 목록으로 만듭니다. VM은 사설 서브넷에 그대로 둡니다.
  3. 네트워크 보안 그룹 `<GATEWAY_NSG>`: 수신은 회사 대역 `<COMPANY_CIDR>`마다 TCP 443만. 송신은 `<VM_SUBNET_CIDR>`로 TCP 8080.
  4. 네트워크 보안 그룹 `<VM_NSG>`: 수신은 `<GATEWAY_SUBNET_CIDR>`에서 TCP 8080만.
  5. **Compute** → **Instances** → VM → **Networking** → **Network security groups** → **Edit**에서 `<VM_NSG>`를 추가합니다. 같은 화면에서 사설 주소 `<VM_PRIVATE_IP>`를 적어 둡니다.
- **성공 시:** 서브넷 두 개가 *Available*. VM 서브넷은 *Private*, Gateway 서브넷은 *Public*. VM 화면에 `<VM_NSG>`가 보입니다.
- **실패 시 확인:** 인터넷 게이트웨이가 없는 VCN에는 공개 서브넷을 만들 수 없습니다. 먼저 추가합니다.
- **근거:** API Gateway 네트워크 예시 문서로 재구성.

> **참고**
> - `<GATEWAY_SUBNET_CIDR>`: VCN 안에서 쓰지 않는 작은 대역. 예: `10.1.2.0/24`.
> - `<VM_SUBNET_CIDR>`: [Phase 1](phase-1.md#한국어)에서 만든 VM 사설 서브넷. 예: `10.1.1.0/24`.
> - `<COMPANY_CIDR>`: OpsFlow를 쓸 수 있는 회사 공인 IP 대역. 예: `198.51.100.0/24`. 네트워크 팀에 묻고, 대역마다 규칙을 하나씩 넣습니다.
> - `<GATEWAY_NSG>`, `<VM_NSG>`: 직접 정하는 이름. 예: `opsflow-gw-nsg`, `opsflow-vm-nsg`.
> - `<VM_PRIVATE_IP>`: 인스턴스 화면 → **Primary VNIC** → **Private IPv4 address**.

#### 7.2 `frontend`가 Gateway에서 받게 하기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** `.env`에 Gateway 값을 넣고 `frontend`를 다시 만듭니다. 이때부터 `127.0.0.1:8080`으로 가는 SSH 포워딩은 되지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'VM private IP: ' ip; read -r -p 'gateway subnet CIDR: ' gw
  sudo sed -i '/^OPSFLOW_WEB_BIND=/d; /^OPSFLOW_TRUSTED_PROXY=/d; /^OPSFLOW_COOKIE_SECURE=/d' .env
  printf 'OPSFLOW_WEB_BIND=%s\nOPSFLOW_TRUSTED_PROXY=%s\nOPSFLOW_COOKIE_SECURE=on\n' "$ip" "$gw" | sudo tee -a .env >/dev/null
  unset ip gw
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  ```

- **성공 시:** `frontend`에 `127.0.0.1:8080` 대신 `<VM_PRIVATE_IP>:8080->8080/tcp`가 보입니다.
- **실패 시 확인:** `cannot assign requested address`: 사설 IP가 틀렸습니다. `frontend`가 `Restarting`이고 기록에 `unknown "opsflow_trusted_proxy" variable`: `compose.override.yaml`이 템플릿보다 옛 버전입니다. [Phase 5F의 5F.3.2와 5F.3.3](phase-5f.md#5f32-backend-띄우기)을 다시 합니다.
- **근거:** 기록됨(2026-12-22, 이 파일들로 띄운 컨테이너와 가상 주소).

> **참고** `<OPS_DIR>`: Compose 프로젝트 폴더([Phase 2의 2.1](phase-2.md#한국어)).

#### 7.3 API Gateway 만들기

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

#### 7.4 다른 입구 모두 닫기

- **화면:** OCI 콘솔 → VM의 VCN, 그다음 VM 셸.
- **할 일:**
  1. VM 보안 목록에는 VCN에서 오는 TCP 22(Bastion)만 둡니다. 8080은 `<VM_NSG>`로 Gateway 서브넷에서만 열립니다.
  2. n8n과 PostgreSQL은 `127.0.0.1`에 그대로 둡니다(`prepare-pilot.sh`가 그렇게 엽니다). 확인합니다.

     ```bash
     sudo ss -ltnp | grep -E ':(5678|5432|8080|8090)\b'
     ```

- **성공 시:** 5678은 `127.0.0.1:5678`, 8080은 `<VM_PRIVATE_IP>:8080`. 5432와 8090은 안 보입니다(Docker 안에만 있음).
- **근거:** 재구성.

#### 7.5 Gateway로 확인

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

#### 7.6 사람, 고객사, 휴무일 등록

- **화면:** 설정 화면 `https://<GATEWAY_HOST>/admin/`.
- **할 일:**
  1. OpsFlow를 쓸 사람을 추가하거나([관리자 매뉴얼 「사람 추가」](../operations-runbook.md#사람-추가)) 팀 공용 계정 하나를 씁니다.
  2. **알림 설정** → **Jira 링크 주소**: 사이트 주소를 확인합니다.
  3. 고객사마다: Slack 채널을 만들고 봇을 초대한 뒤, **연결하기**에서 채널과 담당자를 넣고 **테스트 메시지**, **저장**([관리자 매뉴얼 「신규 고객사 등록」](../operations-runbook.md#신규-고객사-등록)).
  4. **휴무일**에 그해 공휴일을 넣습니다.
  5. **알림 설정**에서 **아침 브리핑·알림**, **AI 분석**, **업무 중 확인(14:00)** 중 꺼진 것을 **켜기**. 새 DB는 셋 다 꺼진 채로 시작해 고객사를 연결하기 전에 브리핑이 나가지 않습니다. 버튼은 관리자에게만 보이고, 화면에는 다시 끄는 버튼이 없습니다.
  6. n8n에서 `opsflow-followup-alert`와 `opsflow-followup-checkpoint`가 Publish되어 있는지 봅니다.
- **성공 시:** 모든 고객사가 *연결됨*이고 ID 옆에 이름이 보이며, **변경 기록**에 변경마다 줄이 있고, 세 스위치가 *기본 적용*입니다. 다음 영업일 09:00에 연결한 채널마다 브리핑이 하나씩 옵니다.
- **실패 시 확인:** 브리핑이 오지 않음: [관리자 매뉴얼 「아침 브리핑이 오지 않음」](../operations-runbook.md#아침-브리핑이-오지-않음).
- **근거:** 재구성.

#### 7.7 평소 운영 준비

- **화면:** VM 셸, 그다음 관리자 매뉴얼.
- **할 일:**
  1. Docker 로그 제한: `compose.override.yaml`의 서비스마다 `logging: {driver: json-file, options: {max-size: "10m", max-file: "5"}}`를 넣거나 `/etc/docker/daemon.json`에 넣고 컨테이너를 다시 만듭니다.
  2. n8n 실행 기록을 짧게: `n8n`에 `EXECUTIONS_DATA_PRUNE: "true"`, `EXECUTIONS_DATA_MAX_AGE: "336"`(14일).
  3. 실데이터가 들어오기 전에 Object Storage로 하루 한 번 DB 덤프를 계획합니다(관리자 매뉴얼 「알려진 빈틈」).
  4. 토큰 만료일과 [관리자 매뉴얼](../operations-runbook.md#한국어)의 정기 확인을 팀 달력에 넣습니다.
- **성공 시:** `docker inspect`에 로그 옵션이 보이고, n8n **Executions**에 14일보다 오래된 실행이 없습니다.
- **근거:** Docker와 n8n 문서로 재구성.

### 완료 확인

- OpsFlow가 회사 대역에서만 `https://<GATEWAY_HOST>/`로 열리고, 밖에서는 답이 없습니다.
- 로그인 쿠키가 `Secure`이고, nginx 기록에 사람별 공인 주소가 보입니다.
- 가상 요청이 접수 웹에서 Jira 스페이스로 등록되고, 다음 날 아침 브리핑이 연결한 고객사 채널마다 한 번씩 옵니다.

---

- [OCI API Gateway: HTTP back end](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Tasks/apigatewayusinghttpbackend.htm), [route path wildcards](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Tasks/apigatewayaddingparamswildcards.htm), [limits](https://docs.oracle.com/en-us/iaas/Content/APIGateway/Reference/apigatewaylimits.htm), [network examples](https://docs.oracle.com/iaas/Content/APIGateway/Concepts/apigatewaynetworkconfigexample.htm)
- [nginx: ngx_http_realip_module](https://nginx.org/en/docs/http/ngx_http_realip_module.html)
- [n8n: execution data pruning](https://docs.n8n.io/hosting/configuration/environment-variables/executions/)
- [Docker: json-file logging driver](https://docs.docker.com/engine/logging/drivers/json-file/)
