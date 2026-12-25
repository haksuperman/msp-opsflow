# Phase 6 guide: settings page

[English](#phase-6-guide-settings-page) · [한국어](#한국어) · [All phases](README.md)

## Scope

- **What you set up:** on the settings page built in [Phase 3](phase-3.md): customers and their Slack channels and owners (6.1), holidays, members and the Jira address (6.2), Slack names next to IDs (6.3), and the optional quiet-failure alert (6.4, off by default).
- **Not built:** 6.5, picking owners from a Slack list.
- Requirements: AD-01 to AD-10 in [5. Admin page](../requirements.md#5-admin-page) and MB-01 to MB-06 in [6. Sign-in and members](../requirements.md#6-sign-in-and-members).

## Before you start

- [Phase 3](phase-3.md) is complete: you can sign in and open the settings page.
- [Phase 5](README.md#build-order-for-a-new-setup) is complete: the alert workflows and their tables exist.

## Steps

### 6.1 Connect a customer from the settings page

Do this after [Phase 5A, step 2A.2](phase-5a.md) (Slack app). `admin` and `operator` members connect a customer to a Slack channel, set its owners, send a test message and disconnect it.

- **Where:** VM shell in `<OPS_DIR>`, then the browser, `/admin/`.
- **Do:**
  1. If the Slack token was left empty in 3.4, paste the block below.
  2. In **고객사 연결**, pick a customer that shows *채널 없음* and click **연결하기**.
  3. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `연결 확인`.
  4. Click **테스트 메시지** and check in Slack that the message mentions the right person. Click **저장**.
  5. To take the test connection away, open the customer again (**수정**) → **연결 해제** → **해제**, type a reason and click **해제** again.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  read -r -s -p 'Slack bot token: ' v; echo
  sudo sed -i '/^OPSFLOW_SLACK_BOT_TOKEN=/d' .env
  printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **Success:** a green note *테스트 메시지를 보냈습니다…*; then *… 연결을 저장했습니다.* and *연결됨*; **변경 기록** shows `route.test` and `route.create` (`route.delete` after sub-step 5).
- **If it fails:** *보내지 못했습니다(not_in_channel)…*: run `/invite @OpsFlow` in the channel. *(not_configured)*: the token is missing; do sub-step 1. *(invalid_auth)*: the token is wrong. A field turns red: the value is a name instead of an ID.

> **Placeholders**
> - `<TEST_CHANNEL_ID>`: a Slack channel for this check with the bot invited (`/invite @OpsFlow`), not a customer's channel. Slack → the channel name → **About** → **Channel ID** (starts with `C`).
> - `<OWNER_SLACK_MEMBER_ID>`: your own Slack member ID: your profile → **⋮** → **Copy member ID** ([Phase 5C, step 5C.3](phase-5c.md#5c3-set-each-customers-owners)).

### 6.2 Use holidays, members and the Jira address

Who may change what on the settings page:

| Action | What it changes | Roles |
| --- | --- | --- |
| Global switch **켜기** (shown only when one is off) | `alert_setting.enabled`, `ai_enabled`, `check_enabled`; turning one off is refused | `admin` |
| Per-customer **이 고객사 알림 받기** (special cases only) | `alert_route.enabled` (step 6.1) | `admin`, `operator` |
| Jira link address **바꾸기** | `alert_setting.jira_site_url` | `admin` |
| **휴무일** add and delete | `alert_holiday` | `admin`, `operator` |
| **회원** add and change | `opsflow_member`; the last enabled `admin` cannot be demoted or turned off | `admin` |

Every change writes one `admin_audit` row with the previous and new values.

- **Where:** the browser, `/admin/`, signed in with an `admin` member.
- **Do:**
  1. **Jira 링크 주소** → **바꾸기**: check that the box shows `https://<JIRA_SITE>` and click **취소**.
  2. **휴무일**: pick a date, type a name and click **추가**; then **삭제** it. Add the public holidays of the year before the briefing goes live.
  3. **회원**: open your own row, choose another role and click **저장**: while you are the only admin it answers *마지막 관리자입니다…*. Click **취소**.
- **Success:** each change shows a short note at the bottom and appears in **변경 기록** (`holiday.add`, `holiday.delete`).
- **If it fails:** *관리자만 바꿀 수 있는 설정입니다*: the signed-in member is not `admin`. `permission denied for table …` in `sudo docker compose logs backend`: a migration of [Phase 1C, step 1C.7](phase-1c.md#1c7-create-every-table) is missing.

> **Placeholder** `<JIRA_SITE>`: see [Phase 2B, step 2B.4](phase-2b.md#2b4-read-create-metadata-and-note-the-ids).
>
> **Note:** a member added here still needs a line in the sign-in file ([admin manual, *Add a person*](../operations-runbook.md)).

### 6.3 Show Slack names next to IDs

The settings page shows `이름(ID)` for each channel and owner. `backend` asks Slack and remembers names for ten minutes.

- **Where:** Slack app settings, then the browser.
- **Do:** in **OAuth & Permissions** → **Bot Token Scopes**, check that `users:read`, `channels:read` and `groups:read` are there; add what is missing and click **Reinstall to Workspace**. Then reload `/admin/`.
- **Success:** **고객사 연결** shows names with IDs in brackets; in **수정** a check mark and the name appear under each ID.
- **If it fails:** a yellow note *Slack 이름을 보려면 봇에 … 권한이 필요합니다*: that scope is missing or the app was not reinstalled; IDs still work. *Slack에서 찾지 못함*: the ID is wrong or from another workspace.

### 6.4 Turn on the quiet-failure alert (optional, off)

Off by default: while `OPSFLOW_OPS_CHANNEL_ID` is empty, `backend` does not watch, and people check the runs with the [admin manual](../operations-runbook.md) (*Check every business day*). When it is on, `backend` checks every five minutes, apart from n8n, so it also notices when n8n is down. On a business day it posts once to an operations channel when:

| Run | Deadline (KST) | Alert when | Not expected when |
| --- | --- | --- | --- |
| Morning briefing (09:00) | 09:30 | no `alert_run` row today, or the last one has customers it could not send to | **알림** switch off |
| Daytime check (14:00) | 14:30 | the same for the check | **알림** or **업무 중 확인** switch off |

Each kind is posted at most once a day. The watch does not cover `backend` itself being down.

- **Where:** Slack, then VM shell in `<OPS_DIR>`.
- **Do:** create a private Slack channel for OpsFlow operations, add the people who should be told, run `/invite @OpsFlow` in it and copy its channel ID (channel name → **About** → **Channel ID**). Then paste the block.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  read -r -p 'ops channel ID: ' v
  sudo sed -i '/^OPSFLOW_OPS_CHANNEL_ID=/d' .env
  printf 'OPSFLOW_OPS_CHANNEL_ID=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  sleep 5; sudo docker compose logs --tail 5 backend
  ```

- **Success:** the log shows `watch on: briefing 09:30, check 14:30 KST`.
- **If it fails:** `watch off: OPSFLOW_OPS_CHANNEL_ID not set`: the ID is missing or is a channel name; it starts with `C` or `G`. `slack not_in_channel`: run `/invite @OpsFlow` in the channel. `slack not_configured`: the Slack token is missing (6.1).

### Update later

To bring in a new version, follow [admin manual, *Apply GitHub changes*](../operations-runbook.md): pull, apply new migrations, then run the blocks of 3.5 and 3.6 again. Then reload the browser with Ctrl+Shift+R.

## Exit check

- An `operator` connects a customer, the test message mentions the right owner, and the change is in `admin_audit`.
- An `operator` can change holidays but not the switches; the last admin cannot be demoted.

## 한국어

### 범위

- **설정하는 것:** [Phase 3](phase-3.md#한국어)에서 만든 설정 화면에서 고객사와 Slack 채널·담당자(6.1), 휴무일·회원·Jira 주소(6.2), ID 옆 Slack 이름(6.3), 선택 기능인 조용한 실패 알림(6.4, 기본으로 꺼 둠).
- **만들지 않은 것:** 6.5, Slack 목록에서 담당자 고르기.
- 요구사항: [5. 관리자 페이지](../requirements.md#5-관리자-페이지)의 AD-01~10과 [6. 로그인과 회원](../requirements.md#6-로그인과-회원)의 MB-01~06.

### 시작 전에

- [Phase 3](phase-3.md#한국어)을 마쳐 로그인하고 설정 화면을 열 수 있습니다.
- [Phase 5](README.md#신규-구축-순서)를 마쳐 알림 워크플로와 테이블이 있습니다.

### 단계

#### 6.1 설정 화면에서 고객사 연결

[Phase 5A의 2A.2](phase-5a.md#한국어)(Slack 앱) 뒤에 합니다. `admin`과 `operator` 회원이 고객사를 Slack 채널에 연결하고, 담당자를 정하고, 테스트 메시지를 보내고, 연결을 해제합니다.

- **화면:** `<OPS_DIR>`의 VM 셸, 이어서 브라우저 `/admin/`.
- **할 일:**
  1. 3.4에서 Slack 토큰을 비워 두었으면 아래 블록을 붙여 넣습니다.
  2. **고객사 연결**에서 *채널 없음*인 고객사를 골라 **연결하기**를 누릅니다.
  3. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `연결 확인`.
  4. **테스트 메시지**를 누르고 Slack에서 맞는 사람이 멘션됐는지 본 뒤 **저장**을 누릅니다.
  5. 시험용 연결을 없애려면 고객사를 다시 열고(**수정**) **연결 해제** → **해제**를 누르고, 사유를 넣고 **해제**를 한 번 더 누릅니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  read -r -s -p 'Slack bot token: ' v; echo
  sudo sed -i '/^OPSFLOW_SLACK_BOT_TOKEN=/d' .env
  printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **성공 시:** 초록 안내 *테스트 메시지를 보냈습니다…*, 이어서 *… 연결을 저장했습니다.*와 *연결됨*. **변경 기록**에 `route.test`와 `route.create`(5번 뒤에는 `route.delete`)가 있습니다.
- **실패 시 확인:** *보내지 못했습니다(not_in_channel)…*: 채널에서 `/invite @OpsFlow`. *(not_configured)*: 토큰이 없습니다. 1번을 합니다. *(invalid_auth)*: 토큰이 틀렸습니다. 칸이 빨개지면 ID가 아니라 이름을 넣은 것입니다.

> **참고**
> - `<TEST_CHANNEL_ID>`: 봇을 초대한(`/invite @OpsFlow`) 확인용 Slack 채널. 고객사 채널이 아닙니다. Slack → 채널 이름 → **정보** → **채널 ID**(`C`로 시작).
> - `<OWNER_SLACK_MEMBER_ID>`: 내 Slack 멤버 ID. 프로필 → **⋮** → **멤버 ID 복사**([Phase 5C의 5C.3](phase-5c.md#한국어)).

#### 6.2 휴무일·회원·Jira 주소 쓰기

설정 화면에서 누가 무엇을 바꿀 수 있는지는 이렇습니다.

| 작업 | 바뀌는 곳 | 역할 |
| --- | --- | --- |
| 전체 스위치 **켜기**(꺼져 있을 때만 보임) | `alert_setting.enabled`, `ai_enabled`, `check_enabled`. 끄기는 거부 | `admin` |
| 고객사별 **이 고객사 알림 받기**(특수한 경우만) | `alert_route.enabled`(6.1) | `admin`, `operator` |
| Jira 링크 주소 **바꾸기** | `alert_setting.jira_site_url` | `admin` |
| **휴무일** 추가·삭제 | `alert_holiday` | `admin`, `operator` |
| **회원** 추가·변경 | `opsflow_member`. 마지막으로 켜진 `admin`은 역할을 내리거나 끌 수 없음 | `admin` |

모든 변경은 이전 값과 새 값을 담은 `admin_audit` 행 하나를 남깁니다.

- **화면:** `admin` 회원으로 로그인한 브라우저 `/admin/`.
- **할 일:**
  1. **Jira 링크 주소** → **바꾸기**: 상자에 `https://<JIRA_SITE>`가 보이는지 확인하고 **취소**를 누릅니다.
  2. **휴무일**: 날짜를 고르고 이름을 넣어 **추가**, 그다음 **삭제**합니다. 브리핑을 켜기 전에 그해 공휴일을 넣어 둡니다.
  3. **회원**: 내 줄을 열어 다른 역할을 고르고 **저장**: 관리자가 나 하나뿐이면 *마지막 관리자입니다…*로 답합니다. **취소**를 누릅니다.
- **성공 시:** 변경마다 아래쪽에 짧은 안내가 뜨고 **변경 기록**에 남습니다(`holiday.add`, `holiday.delete`).
- **실패 시 확인:** *관리자만 바꿀 수 있는 설정입니다*: 로그인한 회원이 `admin`이 아닙니다. `sudo docker compose logs backend`에 `permission denied for table …`: [Phase 1C의 1C.7](phase-1c.md#1c7-테이블-모두-만들기)에서 빠진 마이그레이션이 있습니다.

> **참고** `<JIRA_SITE>`: [Phase 2B의 2B.4](phase-2b.md#한국어).
>
> 여기서 추가한 회원도 로그인하려면 로그인 파일에 한 줄이 있어야 합니다([관리자 매뉴얼 「사람 추가」](../operations-runbook.md#한국어)).

#### 6.3 Slack ID 옆에 이름 보이기

설정 화면은 채널과 담당자를 `이름(ID)`로 보여 줍니다. `backend`가 Slack에 묻고 이름을 10분 동안 기억합니다.

- **화면:** Slack 앱 설정, 이어서 브라우저.
- **할 일:** **OAuth & Permissions** → **Bot Token Scopes**에 `users:read`, `channels:read`, `groups:read`가 있는지 봅니다. 빠진 것을 넣고 **Reinstall to Workspace**를 누른 뒤 `/admin/`을 새로 고칩니다.
- **성공 시:** **고객사 연결**에 이름과 괄호 안 ID가 보이고, **수정**에서 ID 칸 아래에 체크 표시와 이름이 나옵니다.
- **실패 시 확인:** 노란 안내 *Slack 이름을 보려면 봇에 … 권한이 필요합니다*: 그 권한이 없거나 앱을 다시 설치하지 않았습니다. ID는 그대로 동작합니다. *Slack에서 찾지 못함*: ID가 틀렸거나 다른 워크스페이스의 ID입니다.

#### 6.4 조용한 실패 알림 켜기(선택, 꺼 둠)

기본은 꺼짐입니다. `OPSFLOW_OPS_CHANNEL_ID`가 비어 있으면 `backend`는 감시하지 않고, 사람이 [관리자 매뉴얼](../operations-runbook.md#한국어)(「영업일마다 확인할 것」)로 확인합니다. 켜면 `backend`가 n8n과 따로 5분마다 확인하므로 n8n이 멈춘 것도 알아챕니다. 영업일에 다음 경우 운영 채널에 한 번 알립니다.

| 실행 | 마감(KST) | 알리는 경우 | 기대하지 않는 경우 |
| --- | --- | --- | --- |
| 아침 브리핑(09:00) | 09:30 | 오늘 `alert_run` 기록이 없거나, 마지막 실행에 보내지 못한 고객사가 있음 | **알림** 스위치 꺼짐 |
| 업무 중 확인(14:00) | 14:30 | 확인에 대해 같은 경우 | **알림**이나 **업무 중 확인** 스위치 꺼짐 |

종류마다 하루 한 번만 보냅니다. `backend` 자체가 멈춘 것은 이 감시가 잡지 못합니다.

- **화면:** Slack, 이어서 `<OPS_DIR>`의 VM 셸.
- **할 일:** Slack에 OpsFlow 운영용 비공개 채널을 만들고, 알림을 받을 사람을 넣고, 채널에서 `/invite @OpsFlow`를 실행한 뒤 채널 ID를 복사합니다(채널 이름 → **정보** → **채널 ID**). 그다음 블록을 붙여 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  read -r -p 'ops channel ID: ' v
  sudo sed -i '/^OPSFLOW_OPS_CHANNEL_ID=/d' .env
  printf 'OPSFLOW_OPS_CHANNEL_ID=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  sleep 5; sudo docker compose logs --tail 5 backend
  ```

- **성공 시:** 로그에 `watch on: briefing 09:30, check 14:30 KST`가 보입니다.
- **실패 시 확인:** `watch off: OPSFLOW_OPS_CHANNEL_ID not set`: ID가 없거나 채널 이름을 넣었습니다. ID는 `C`나 `G`로 시작합니다. `slack not_in_channel`: 채널에서 `/invite @OpsFlow`. `slack not_configured`: Slack 토큰이 없습니다(6.1).

#### 나중에 갱신하기

새 버전은 [관리자 매뉴얼 「GitHub 변경 반영」](../operations-runbook.md#한국어)대로 넣습니다. 저장소를 받고, 새 마이그레이션을 적용하고, 3.5와 3.6의 블록을 다시 실행한 뒤 브라우저에서 Ctrl+Shift+R을 누릅니다.

### 완료 확인

- `operator`가 고객사를 연결하면 테스트 메시지에 맞는 담당자가 멘션되고, 변경이 `admin_audit`에 남습니다.
- `operator`는 휴무일은 바꿀 수 있지만 스위치는 못 바꾸고, 마지막 관리자는 역할을 내릴 수 없습니다.

---

**References / 참고 문서**

- [nginx: njs scripting language (`js_import`, `js_set`, `js_content`)](https://nginx.org/en/docs/njs/)
- [njs: WebCrypto (`crypto.subtle.deriveBits`, PBKDF2)](https://nginx.org/en/docs/njs/reference.html#builtin_crypto)
- [nginx: ngx_http_limit_req_module](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html)
- [OWASP: Password Storage Cheat Sheet (PBKDF2)](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [MDN: Set-Cookie (`HttpOnly`, `SameSite`, `Secure`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie)
- [nginx: ngx_http_proxy_module (`proxy_set_header`)](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header)
- [nginx Docker image: using environment variables in templates](https://hub.docker.com/_/nginx)
- [PostgreSQL: GRANT](https://www.postgresql.org/docs/current/sql-grant.html), [CREATE ROLE](https://www.postgresql.org/docs/current/sql-createrole.html)
- [Slack API: chat.postMessage (errors such as `not_in_channel`)](https://api.slack.com/methods/chat.postMessage), [Formatting: mentioning users](https://api.slack.com/reference/surfaces/formatting#mentioning-users)
- [MDN: CORS preflight request](https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request), [OWASP: CSRF prevention, custom request headers](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Docker Compose: `build` and `up --build`](https://docs.docker.com/reference/compose-file/build/), [Docker: HEALTHCHECK](https://docs.docker.com/reference/dockerfile/#healthcheck)
- [node-postgres: parameterized queries](https://node-postgres.com/features/queries#parameterized-query), [Node.js: test runner](https://nodejs.org/api/test.html)
- [Jira Cloud REST: get create field metadata for a project and issue type](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-createmeta-projectidorkey-issuetypes-issuetypeid-get)
- [nginx: `resolver` and variables in `proxy_pass`](https://nginx.org/en/docs/http/ngx_http_core_module.html#resolver)
- [PostgreSQL: data-modifying statements in WITH](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-MODIFYING), [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
