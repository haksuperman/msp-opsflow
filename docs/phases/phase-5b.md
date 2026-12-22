# Phase 5B guide: request-side follow-up alerts

[English](#phase-5b-guide-request-side-follow-up-alerts) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** in operation on the operations VM (weekdays 09:00 KST), with the AI grouping of [Phase 5D](phase-5d.md). On the pilot (2026-12-15) steps 1 to 9 done; the first scheduled run delivered. Not yet verified: more than 100 results. Christmas and New Year's Day are registered as holidays (2026-12-22).
- **Verified (synthetic):** both rules find issues in Jira; one message per routed customer, titled by run time, with up to ten issues per section; an unrouted customer is recorded, not posted; each run writes one `alert_run` row and its `alert_sent` history; the workflow is published with a weekday 09:00 KST schedule.
- **Not recorded:** which Jira credential and scopes passed the search in step 5B.7.
- Decisions and the verification table are in the [rollout plan, Phase 5B](../oci-rollout-plan.md#phase-5b-test-independent-follow-up-clocks); requirements are FU-02, FU-07 and FU-09 to FU-11 in the [requirements](../requirements.md). The SR side is not part of this guide.
- The pilot data was synthetic, but every component is named and configured as for production. Channel IDs, the Jira site address, cloud IDs and tokens stay out of this repository; they appear below as placeholders.

## Before you start

- [Phase 5A](phase-5a.md) is complete: the test space has issues created through intake, and the OpsFlow database credential from [Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials) exists.
- Rules (owner decisions, 2026-12-14): an open request with no assignee, and an open request with no Jira update for three business days (weekends and registered holidays excluded, 2026-12-22). No due dates, no two-business-day stage, no shared channel. Every weekday run is a morning briefing that lists every matching issue again.
- Sources: [`0001_followup_alert.sql`](../../db/migrations/0001_followup_alert.sql), [`0002_followup_alert_history.sql`](../../db/migrations/0002_followup_alert_history.sql), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

## Workflow at a glance

`Schedule - 평일 9시` (and `Trigger manually` for tests) → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → `Code - 알림 대상 계산` → `If - 보낼 메시지 있음`

- true → `Slack - 알림 전송` → `Code - 기록 SQL 구성`
- false → `Code - 기록 SQL 구성`
- then `Postgres - 발송 기록 저장`

## Steps

### 5B.1 Check the rules in Jira (read only)

- **Where:** Jira → search bar → **View all work items** → switch to **JQL**.
- **Do:** run each query and note the counts.
- **Paste:**

  ```text
  project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND assignee is EMPTY
  project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND updated <= -3d
  ```

- **Success:** both return lists. `-3d` counts calendar days; business days are counted in n8n (step 5B.7).
- **If it fails:** "The value does not exist for the field 'project'": the key is wrong or you cannot browse the space.
- **Source:** Recorded (21 and 10 issues on the pilot).

> **Placeholder** `<JIRA_PROJECT_KEY>`: the key of the request test space, the prefix of its issue keys (for example `<KEY>-12`). See [Phase 3, step 3.2](phase-3.md#32-create-the-request-test-space): Jira → **Spaces** → the space → **Space settings** → **Details** → *Key*.

### 5B.2 Create the Slack app and invite it

- **Where:** `https://api.slack.com/apps`, then Slack.
- **Do:**
  1. **Create New App** → **From scratch** → App Name `OpsFlow`, choose the workspace → **Create App**.
  2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`. (Since 2026-12-20 the settings page also uses `users:read`, `channels:read`, `groups:read` to show names; see [5F.5.4](phase-5f.md#554-show-slack-names-next-to-ids).)
  3. **Install to Workspace** → **Allow**. Keep `<SLACK_BOT_TOKEN>` in a password manager only.
  4. In each customer's internal alert channel run `/invite @OpsFlow`.
  5. Note the channel's `<SLACK_CHANNEL_ID>`.
- **Success:** the channel shows "OpsFlow was added".
- **If it fails:** no **Install to Workspace** button: a workspace admin must approve the app.
- **Source:** Recorded (A고객사 channel). Customer channels contain no customer members.

> **Placeholders**
> - `<SLACK_BOT_TOKEN>`: the **Bot User OAuth Token** (`xoxb-…`) on the app's **OAuth & Permissions** page. Never paste it into chat, Jira or this repository.
> - `<SLACK_CHANNEL_ID>`: in Slack, click the channel name → **About** → bottom of the panel, **Channel ID** (starts with `C`).

### 5B.3 Register the bot token in n8n

- **Where:** n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
- **Do:** **Access Token** `<SLACK_BOT_TOKEN>`; name `opsflow-followup-slack-bot`; **Save**.
- **Success:** "Connection tested successfully".
- **If it fails:** `invalid_auth`: a wrong token, or a user token (`xoxp-`) instead of the bot token.
- **Source:** Recorded.

### 5B.4 Create the alert tables

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** apply the two migrations, then store the Jira site used for issue links. The `\prompt` lines ask for the value on screen so it is not saved in shell history.
- **Paste:**

  ```bash
  for f in 0001_followup_alert.sql 0002_followup_alert_history.sql; do
    sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/$f || break
  done
  sudo docker compose exec postgres psql -n -U opsflow_n8n -d opsflow
  ```

  Then, inside `psql`:

  ```text
  \prompt 'Jira site (https://<JIRA_SITE>): ' site
  UPDATE alert_setting SET jira_site_url = :'site', updated_at = now();
  \q
  ```

- **Success:** `COMMIT` for each file, then `UPDATE 1`. `enabled` stays `false` until step 5B.9.
- **If it fails:** `relation "alert_setting" already exists`: the tables are there; do not run the migrations again. A missing `~/opsflow-repo`: run the `git clone` line in [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-frontend).
- **Source:** Recorded. The pilot reached this state through earlier drafts (webhook columns, then a rebuild); the migration files are the final structure. Reading the files from the clone is reconstructed; the pilot pasted their content.

> **Placeholders** `<PILOT_DIR>` ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)) and `<JIRA_SITE>` ([Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids)): type the full address, for example `https://<name>.atlassian.net`.

### 5B.5 Route one customer

- **Where:** a browser signed in to Jira, then the VM shell.
- **Do:**
  1. Open `https://<JIRA_SITE>/rest/api/3/issue/<ISSUE_KEY>/editmeta`, find `"고객사"`, and note the `"id"` next to the customer's `"value"`.
  2. Insert the route inside `psql`:

     ```text
     \prompt 'Customer option ID: ' oid
     \prompt 'Channel ID: ' cid
     INSERT INTO alert_route (customer_option_id, customer_name, channel_id) VALUES (:'oid', 'A고객사', :'cid');
     \q
     ```

- **Success:** `INSERT 0 1` for the route.
- **If it fails:** a check-constraint error means the channel ID has spaces or does not start with `C`.
- **Source:** Recorded (route for A고객사; B고객사 left unrouted on purpose). Repeat this step to add a customer. Weekends and the days in `alert_holiday` are skipped; Christmas and New Year's Day were registered on 2026-12-22. To skip another day, insert it with `INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<NAME>');`.

> **Placeholders** `<ISSUE_KEY>`: any issue in the space that has `고객사` on its edit screen, for example one created in Phase 5A. The customer option ID is the `id` (digits) in `allowedValues` of `고객사`; the channel ID is from step 5B.2.

### 5B.6 Check delivery to the routed channel

- **Where:** n8n → **Overview** → **Create Workflow**.
- **Do:**
  1. Name `opsflow-followup-alert`. Add **Trigger manually**.
  2. Add **Postgres** → *Execute a SQL query*, named `Postgres - 알림 설정 읽기`, credential `opsflow-postgres`, **Query** (fixed text):

     ```sql
     SELECT s.enabled, s.jira_site_url,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
     FROM alert_setting s WHERE s.id = 1;
     ```

  3. Add **Slack** → *Send a message*, named `Slack - 알림 전송`: credential `opsflow-followup-slack-bot`; **Send Message To** `Channel`; **Channel** *By ID*, Expression `{{ $json.routes[0].channel_id }}` (for this check only); **Message Type** `Simple Text Message`; text `[OpsFlow] 알림 채널 연결 확인`; **Add option** → **Include Link to Workflow** off.
  4. **Execute workflow**, then save. Do not publish yet.
- **Success:** the message appears in the routed channel without the n8n footer.
- **If it fails:** `not_in_channel`: the bot was not invited. `channel_not_found`: wrong channel ID.
- **Source:** Recorded (the check used an earlier query that read `channel_id` directly).

> **Note** `opsflow-postgres` is the n8n Postgres credential for database `opsflow`, user `opsflow_n8n` ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials)).

### 5B.7 Find candidates and build messages

- **Do:**
  1. Disconnect the Slack node for now.
  2. After `Postgres - 알림 설정 읽기` add **HTTP Request**, named `Jira - 후보 검색`: **Method** `POST`; **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`; **Authentication** `opsflow-jira-bot-work`; **Send Body** on, *JSON*, *Using JSON* (fixed JSON):

     ```json
     {
       "jql": "project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND (assignee is EMPTY OR updated <= -3d) ORDER BY updated ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 100
     }
     ```

     **Add option** → **Pagination**: mode `Update a Parameter in Each Request`; type `Body`, name `nextPageToken`, value (Expression) `{{ $response.body.nextPageToken }}`; complete when `Other`, Expression `{{ $response.body.isLast !== false }}`; **Limit Pages Fetched** on, max `20`.
  3. Add **Code**, named `Code - 알림 대상 계산`, *Run Once for All Items*, JavaScript. Paste [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js).
  4. **Execute workflow**.
- **Success:** the Code node returns one item per routed customer with `channel_id`, `text`, `records` and `run` (`run.unmapped` lists the unrouted customer's issues), or one `skip: true` item.
- **If it fails:** 401 "scope does not match": search needs the classic `read:jira-work` scope or the granular set `read:issue-details:jira`, `read:issue-meta:jira`, `read:field-configuration:jira`, `read:audit-log:jira`, `read:avatar:jira`.
- **Source:** Recorded (one A고객사 item with 20 issues: 12 unassigned, 8 with no update for three business days; 9 unrouted B고객사 issues). An issue that matches both rules is listed in both sections (owner decision, 2026-12-14).

> **Placeholder and credential**
> - `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`, the same base as the other Jira nodes ([Phase 3, step 3.5](phase-3.md#35-find-the-cloud-id)).
> - `opsflow-jira-bot-work`: the service account credential with the classic `read:jira-work` scope ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials)). Recorded 2026-12-19; before that this node used a personal read token.

### 5B.8 Send and record

- **Do:**
  1. After `Code - 알림 대상 계산` add **If**, named `If - 보낼 메시지 있음`: value (Expression) `{{ $json.channel_id }}`, **String** → *is not empty*.
  2. Connect `Slack - 알림 전송` to the **true** output: **Channel** *By ID* (Expression) `{{ $json.channel_id }}`; **Message Text** (Expression) `{{ $json.text }}`; **Settings** → **On Error** → *Continue*.
  3. After Slack add **Code**, named `Code - 기록 SQL 구성`, *Run Once for All Items*, JavaScript. Paste [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js). Connect the If **false** output to it as well.
  4. After it add **Postgres** → *Execute a SQL query*, named `Postgres - 발송 기록 저장`, **Query** (Expression) `{{ $json.sql }}`.
  5. **Execute workflow** twice and save.
- **Success:** each run posts one message per routed customer, titled `[OpsFlow] <customer> 미처리 이슈 브리핑 · <YYYY-MM-DD>(<요일>) <HH:mm> KST` (run time), with a header line and `[담당자 미배정]` and `[미업데이트 3영업일 경과]` sections of `- <issue key link> : <summary>`, up to ten lines each. Each run writes one `alert_run` row with `failed 0` and its `alert_sent` history rows. The second run posts the same list again; `alert_sent` is a history, not a repeat filter.
- **If it fails:** a Slack error is kept and recorded as `failed` instead of stopping the run; check **Executions** for the error text.
- **Source:** Recorded (first run: candidates 23, sent 20, unmapped 9, failed 0; links open Jira. After the briefing change a manual run posted the new title in the expected format).

### 5B.9 Schedule and publish

- **Where:** n8n editor, then `psql` on the VM.
- **Do:**
  1. After `Postgres - 알림 설정 읽기` add **If**, named `If - 알림 켜짐`: `{{ $json.enabled }}` → **Boolean** → *is true*.
  2. Add **Schedule Trigger**, named `Schedule - 평일 9시`: **Trigger Interval** *Custom (Cron)*, expression `0 9 * * 1-5`. Connect it to `Postgres - 알림 설정 읽기`.
  3. **⋯** → **Settings** → **Timezone** `Asia/Seoul` → **Save**.
  4. In `psql`: `UPDATE alert_setting SET enabled = true, updated_at = now();`
  5. **Publish**: **Version name** `v1.0.0 - 요청 쪽 후속 알림 최초 배포`; **Describe changes** one line naming the nodes, for example `예약·켜짐 확인·후보 검색·대상 계산·Slack 전송·기록 노드 구성`.
- **Success:** the Publish timeline shows `v1.0.0`; the next weekday at 09:00 KST the routed channel gets the briefing and **Executions** shows a run started by the schedule.
- **If it fails:** no run at 09:00: check the workflow time zone and that the version is published, not only saved. A run with no message: check `enabled` and the run's `If - 알림 켜짐` output.
- **Source:** Recorded. Done on 2026-12-14: the full path ran with `enabled = true` and the workflow is published. The first scheduled run (2026-12-15 09:00 KST) delivered the briefing to the routed channel (operator check). The If condition and node settings are written from the recorded names; their exact options are reconstructed.

## Exit check

On a weekday at 09:00 KST each routed customer's channel gets one briefing listing every matching issue; unrouted customers and failures appear only in `alert_run` and **Executions**.

## Notes

- **Add a customer:** repeat steps 5B.2 (invite and channel ID) and 5B.5 (route). No workflow change is needed.
- **Turn alerts off:** `UPDATE alert_setting SET enabled = false, updated_at = now();` The schedule still runs and stops at `If - 알림 켜짐`.
- **AI briefing:** [Phase 5D](phase-5d.md) extends this workflow. The current `code-alert-targets.js` reads the search by node name and, while `ai_enabled` is off or missing, produces exactly the briefing described here, so it can also be pasted in step 5B.7.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 운영 VM에서 운영 중(평일 09:00 KST), [Phase 5D](phase-5d.md#한국어)의 AI 묶음 포함. 파일럿(2026-12-15)에서 1~9단계 완료, 첫 예약 실행 도착 확인. 미검증: 100건 초과. 성탄절과 신정을 휴일로 등록(2026-12-22).
- **검증(가상 데이터):** 두 규칙이 Jira에서 이슈를 찾음. 경로가 있는 고객사마다 실행 시각 제목의 메시지 1건, 구역마다 최대 10건. 경로 없는 고객사는 보내지 않고 기록만 함. 실행마다 `alert_run` 1줄과 `alert_sent` 이력을 남김. 평일 09:00 KST 예약으로 Publish함.
- **기록 없음:** 5B.7의 검색을 통과한 Jira 자격 증명과 범위.
- 결정과 검증 표는 [구축 계획 Phase 5B](../oci-rollout-plan.md#phase-5b-두-후속-관리-기준을-가상-데이터로-검증)에, 요구사항은 [요구사항](../requirements.md#한국어)의 FU-02, FU-07, FU-09~11에 있습니다. SR 쪽은 이 가이드에 포함하지 않습니다.
- 파일럿 데이터는 가상이었지만 모든 구성은 운영과 같은 이름과 설정으로 만듭니다. 채널 ID, Jira 사이트 주소, cloud ID, 토큰은 저장소에 넣지 않고 아래에서 자리표시자로 씁니다.

### 시작 전에

- [Phase 5A](phase-5a.md#한국어)를 마쳐 테스트 스페이스에 접수로 만든 이슈가 있고, [Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)의 OpsFlow DB 자격 증명이 있습니다.
- 규칙(소유자 결정, 2026-12-14): 담당자가 없는 미완료 요청, 3영업일(주말과 등록한 휴일 제외, 2026-12-22) 동안 Jira 업데이트가 없는 미완료 요청. 기한은 쓰지 않고, 2영업일 단계와 공통 채널은 없습니다. 평일 실행마다 조건에 걸린 이슈 전체를 다시 보내는 아침 브리핑입니다.
- 소스: [`0001_followup_alert.sql`](../../db/migrations/0001_followup_alert.sql), [`0002_followup_alert_history.sql`](../../db/migrations/0002_followup_alert_history.sql), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

### 워크플로 한눈에 보기

`Schedule - 평일 9시`(시험용 `Trigger manually`) → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → `Code - 알림 대상 계산` → `If - 보낼 메시지 있음`

- true → `Slack - 알림 전송` → `Code - 기록 SQL 구성`
- false → `Code - 기록 SQL 구성`
- 이어서 `Postgres - 발송 기록 저장`

### 단계

#### 5B.1 Jira에서 규칙 확인 (읽기만)

- **화면:** Jira 검색창 → **모든 작업 항목 보기** → **JQL**로 전환.
- **할 일:** 두 쿼리를 각각 실행하고 건수를 메모합니다.
- **붙여 넣을 내용:**

  ```text
  project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND assignee is EMPTY
  project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND updated <= -3d
  ```

- **성공 시:** 두 쿼리 모두 목록이 나옵니다. `-3d`는 달력 기준이고 영업일 계산은 n8n에서 합니다(5B.7).
- **실패 시 확인:** "The value does not exist for the field 'project'": 키가 틀렸거나 스페이스를 볼 권한이 없습니다.
- **근거:** 기록됨(파일럿에서 21건, 10건).

> **자리표시자** `<JIRA_PROJECT_KEY>`: 요청 테스트 스페이스의 키, 즉 이슈 키 앞부분(예: `<KEY>-12`). [Phase 3의 3.2](phase-3.md#32-요청-테스트-스페이스-만들기) 참고. Jira → **스페이스** → 해당 스페이스 → **스페이스 설정** → **세부 정보** → *키*.

#### 5B.2 Slack 앱 만들기와 초대

- **화면:** `https://api.slack.com/apps`, 이어서 Slack.
- **할 일:**
  1. **Create New App** → **From scratch** → App Name `OpsFlow`, 워크스페이스 선택 → **Create App**.
  2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`. (2026-12-20부터 설정 화면이 이름을 보여 주려고 `users:read`, `channels:read`, `groups:read`도 씁니다. [5F.5.4](phase-5f.md#554-slack-id-옆에-이름-보이기) 참고.)
  3. **Install to Workspace** → **허용**. `<SLACK_BOT_TOKEN>`은 비밀번호 관리자에만 둡니다.
  4. 고객사별 내부 알림 채널에서 `/invite @OpsFlow`를 실행합니다.
  5. 채널의 `<SLACK_CHANNEL_ID>`를 메모합니다.
- **성공 시:** 채널에 OpsFlow가 추가됐다는 메시지가 보입니다.
- **실패 시 확인:** **Install to Workspace** 버튼이 없으면 워크스페이스 관리자가 앱을 승인해야 합니다.
- **근거:** 기록됨(A고객사 채널). 고객사 채널에는 고객 쪽 사람이 없습니다.

> **자리표시자**
> - `<SLACK_BOT_TOKEN>`: 앱의 **OAuth & Permissions** 화면의 **Bot User OAuth Token**(`xoxb-…`). 채팅, Jira, 저장소에 붙여 넣지 않습니다.
> - `<SLACK_CHANNEL_ID>`: Slack에서 채널 이름 클릭 → **정보(About)** → 패널 맨 아래 **채널 ID**(C로 시작).

#### 5B.3 n8n에 봇 토큰 등록

- **화면:** n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
- **할 일:** **Access Token** `<SLACK_BOT_TOKEN>`, 이름 `opsflow-followup-slack-bot`, **Save**.
- **성공 시:** "Connection tested successfully".
- **실패 시 확인:** `invalid_auth`: 토큰이 틀렸거나 봇 토큰 대신 사용자 토큰(`xoxp-`)을 넣었습니다.
- **근거:** 기록됨.

#### 5B.4 알림 테이블 만들기

- **화면:** VM 셸, `<PILOT_DIR>`.
- **할 일:** 마이그레이션 두 개를 적용하고, 이슈 링크에 쓸 Jira 사이트 주소를 넣습니다. `\prompt`는 값을 화면에서 받아 셸 기록에 남기지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  for f in 0001_followup_alert.sql 0002_followup_alert_history.sql; do
    sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/$f || break
  done
  sudo docker compose exec postgres psql -n -U opsflow_n8n -d opsflow
  ```

  이어서 `psql` 안에서:

  ```text
  \prompt 'Jira 사이트 (https://<JIRA_SITE>): ' site
  UPDATE alert_setting SET jira_site_url = :'site', updated_at = now();
  \q
  ```

- **성공 시:** 파일마다 `COMMIT`, 그다음 `UPDATE 1`. `enabled`는 5B.9 전까지 `false`입니다.
- **실패 시 확인:** `relation "alert_setting" already exists`: 테이블이 이미 있습니다. 마이그레이션을 다시 실행하지 않습니다. `~/opsflow-repo`가 없으면 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)의 `git clone` 줄을 실행합니다.
- **근거:** 기록됨. 파일럿은 웹훅 칸이 있던 초안과 재생성을 거쳐 이 상태가 되었고, 마이그레이션 파일이 최종 구조입니다. 클론에서 파일을 읽는 방식은 재구성이며, 파일럿에서는 파일 내용을 붙여 넣었습니다.

> **자리표시자** `<PILOT_DIR>`([Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)), `<JIRA_SITE>`([Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기)): 전체 주소를 입력합니다. 예: `https://<이름>.atlassian.net`.

#### 5B.5 고객사 경로 등록

- **화면:** Jira에 로그인된 브라우저, 이어서 VM 셸.
- **할 일:**
  1. `https://<JIRA_SITE>/rest/api/3/issue/<ISSUE_KEY>/editmeta`를 열고 `"고객사"`를 찾아, 해당 고객사 `"value"` 옆 `"id"`를 메모합니다.
  2. `psql` 안에서 경로를 넣습니다.

     ```text
     \prompt '고객사 옵션 ID: ' oid
     \prompt '채널 ID: ' cid
     INSERT INTO alert_route (customer_option_id, customer_name, channel_id) VALUES (:'oid', 'A고객사', :'cid');
     \q
     ```

- **성공 시:** 경로에 `INSERT 0 1`.
- **실패 시 확인:** 체크 제약 오류는 채널 ID에 공백이 있거나 C로 시작하지 않는 경우입니다.
- **근거:** 기록됨(A고객사 경로. B고객사는 경로 없음 확인용으로 일부러 등록하지 않음). 고객사를 추가할 때 이 단계를 반복합니다. 주말과 `alert_holiday`에 있는 날을 뺍니다. 성탄절과 신정은 2026-12-22에 등록했습니다. 다른 쉬는 날을 넣으려면 `INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<NAME>');`로 넣습니다.

> **자리표시자** `<ISSUE_KEY>`: 편집 화면에 `고객사`가 있는 스페이스의 이슈 아무거나(예: Phase 5A에서 만든 이슈). 고객사 옵션 ID는 `고객사`의 `allowedValues` 안 `id`(숫자), 채널 ID는 5B.2에서 확인합니다.

#### 5B.6 등록한 채널로 전송 확인

- **화면:** n8n → **Overview** → **Create Workflow**.
- **할 일:**
  1. 이름 `opsflow-followup-alert`. **Trigger manually**를 추가합니다.
  2. **Postgres** → *Execute a SQL query*를 추가하고 이름을 `Postgres - 알림 설정 읽기`로 합니다. Credential `opsflow-postgres`, **Query**(고정 텍스트):

     ```sql
     SELECT s.enabled, s.jira_site_url,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
     FROM alert_setting s WHERE s.id = 1;
     ```

  3. **Slack** → *Send a message*를 추가하고 이름을 `Slack - 알림 전송`으로 합니다. Credential `opsflow-followup-slack-bot`, **Send Message To** `Channel`, **Channel** *By ID*에 Expression `{{ $json.routes[0].channel_id }}`(이 확인용), **Message Type** `Simple Text Message`, 텍스트 `[OpsFlow] 알림 채널 연결 확인`, **Add option** → **Include Link to Workflow** 끄기.
  4. **Execute workflow** 후 저장합니다. 아직 Publish하지 않습니다.
- **성공 시:** 등록한 채널에 n8n 꼬리말 없이 메시지가 올라옵니다.
- **실패 시 확인:** `not_in_channel`: 봇을 초대하지 않았습니다. `channel_not_found`: 채널 ID가 틀렸습니다.
- **근거:** 기록됨(확인 당시에는 `channel_id`를 직접 읽는 이전 쿼리를 썼습니다).

> **참고** `opsflow-postgres`는 DB `opsflow`, 사용자 `opsflow_n8n`용 n8n Postgres 자격 증명입니다([Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)).

#### 5B.7 후보 찾기와 메시지 만들기

- **할 일:**
  1. Slack 노드 연결을 잠시 끊습니다.
  2. `Postgres - 알림 설정 읽기` 뒤에 **HTTP Request**를 추가하고 이름을 `Jira - 후보 검색`으로 합니다. **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`, **Authentication** `opsflow-jira-bot-work`, **Send Body** 켜기, *JSON*, *Using JSON*(고정 JSON):

     ```json
     {
       "jql": "project = <JIRA_PROJECT_KEY> AND statusCategory != Done AND (assignee is EMPTY OR updated <= -3d) ORDER BY updated ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 100
     }
     ```

     **Add option** → **Pagination**: 모드 `Update a Parameter in Each Request`, Type `Body`, Name `nextPageToken`, Value(Expression) `{{ $response.body.nextPageToken }}`, 완료 조건 `Other`, Expression `{{ $response.body.isLast !== false }}`, **Limit Pages Fetched** 켜기, 최대 `20`.
  3. **Code**를 추가하고 이름을 `Code - 알림 대상 계산`으로 합니다. *Run Once for All Items*, JavaScript. [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)를 붙여 넣습니다.
  4. **Execute workflow**.
- **성공 시:** Code 노드가 경로가 있는 고객사마다 항목 하나(`channel_id`, `text`, `records`, `run`. `run.unmapped`에 경로 없는 고객사 이슈)를 내거나, `skip: true` 항목 하나를 냅니다.
- **실패 시 확인:** 401 "scope does not match": 검색에는 Classic `read:jira-work` 또는 Granular `read:issue-details:jira`, `read:issue-meta:jira`, `read:field-configuration:jira`, `read:audit-log:jira`, `read:avatar:jira`가 필요합니다.
- **근거:** 기록됨(A고객사 항목 하나에 20건: 담당자 없음 12, 3영업일 업데이트 없음 8. 경로 없는 B고객사 9건). 두 규칙에 모두 걸린 이슈는 두 구역에 각각 적습니다(소유자 결정, 2026-12-14).

> **자리표시자와 자격 증명**
> - `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`. 다른 Jira 노드와 같은 주소입니다([Phase 3의 3.5](phase-3.md#35-cloud-id-찾기)).
> - `opsflow-jira-bot-work`: Classic `read:jira-work` 범위를 가진 서비스 계정 자격 증명([Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)). 2026-12-19 기록. 그 전에는 개인 읽기 토큰을 썼습니다.

#### 5B.8 전송과 기록

- **할 일:**
  1. `Code - 알림 대상 계산` 뒤에 **If**를 추가하고 이름을 `If - 보낼 메시지 있음`으로 합니다. 값(Expression) `{{ $json.channel_id }}`, **String** → *is not empty*.
  2. `Slack - 알림 전송`을 **true** 출력에 연결합니다. **Channel** *By ID*(Expression) `{{ $json.channel_id }}`, **Message Text**(Expression) `{{ $json.text }}`, **Settings** → **On Error** → *Continue*.
  3. Slack 뒤에 **Code**를 추가하고 이름을 `Code - 기록 SQL 구성`으로 합니다. *Run Once for All Items*, JavaScript. [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js)를 붙여 넣고, If의 **false** 출력도 여기에 연결합니다.
  4. 그 뒤에 **Postgres** → *Execute a SQL query*를 추가하고 이름을 `Postgres - 발송 기록 저장`으로 합니다. **Query**(Expression) `{{ $json.sql }}`.
  5. **Execute workflow**를 두 번 누르고 저장합니다.
- **성공 시:** 실행마다 경로가 있는 고객사에 `[OpsFlow] <고객사> 미처리 이슈 브리핑 · <YYYY-MM-DD>(<요일>) <HH:mm> KST`(실행 시각) 메시지가 1건씩 갑니다. 머리글 한 줄, `[담당자 미배정]`과 `[미업데이트 3영업일 경과]` 구역에 `- <이슈 키 링크> : <제목>`이 구역마다 최대 10줄입니다. 실행마다 `alert_run` 1줄(`failed 0`)과 그 실행의 `alert_sent` 이력이 남습니다. 두 번째 실행도 같은 목록을 다시 보냅니다. `alert_sent`는 재발송을 막는 표가 아니라 이력입니다.
- **실패 시 확인:** Slack 오류는 실행을 멈추지 않고 `failed`로 기록됩니다. 오류 내용은 **Executions**에서 확인합니다.
- **근거:** 기록됨(1회차: 후보 23, 기록 20, 경로 없음 9, 실패 0, 링크로 Jira가 열림. 브리핑 방식으로 바꾼 뒤 수동 실행에서 새 제목이 형식대로 도착).

#### 5B.9 예약과 Publish

- **화면:** n8n 편집기, 이어서 VM의 `psql`.
- **할 일:**
  1. `Postgres - 알림 설정 읽기` 뒤에 **If**를 추가하고 이름을 `If - 알림 켜짐`으로 합니다. `{{ $json.enabled }}` → **Boolean** → *is true*.
  2. **Schedule Trigger**를 추가하고 이름을 `Schedule - 평일 9시`로 합니다. **Trigger Interval** *Custom (Cron)*, 식 `0 9 * * 1-5`. `Postgres - 알림 설정 읽기`에 연결합니다.
  3. **⋯** → **Settings** → **Timezone** `Asia/Seoul` → **Save**.
  4. `psql`에서 `UPDATE alert_setting SET enabled = true, updated_at = now();`
  5. **Publish**: **Version name** `v1.0.0 - 요청 쪽 후속 알림 최초 배포`, **Describe changes**에는 바뀐 노드를 한 줄로. 예: `예약·켜짐 확인·후보 검색·대상 계산·Slack 전송·기록 노드 구성`.
- **성공 시:** Publish 타임라인에 `v1.0.0`이 보이고, 다음 평일 09:00 KST에 등록된 채널로 브리핑이 오며 **Executions**에 예약으로 시작한 실행이 남습니다.
- **실패 시 확인:** 9시에 실행이 없으면 워크플로 시간대와 저장이 아닌 Publish 여부를 확인합니다. 실행은 됐는데 메시지가 없으면 `enabled`와 그 실행의 `If - 알림 켜짐` 출력을 확인합니다.
- **근거:** 기록됨. 2026-12-14 완료: `enabled = true`로 전체 경로가 실행됐고 워크플로를 Publish했습니다. 첫 예약 실행(2026-12-15 09:00 KST)에서 등록된 채널로 브리핑이 도착했습니다(운영자 확인). If 조건과 노드 설정은 기록된 이름을 바탕으로 썼고 세부 옵션은 재구성입니다.

### 완료 확인

평일 09:00 KST에 경로가 있는 고객사 채널마다 조건에 걸린 이슈 전체를 담은 브리핑이 1건씩 오고, 경로 없는 고객사와 실패는 `alert_run`과 **Executions**에만 남습니다.

### 참고

- **고객사 추가:** 5B.2(초대와 채널 ID)와 5B.5(경로 등록)를 반복합니다. 워크플로는 바꾸지 않습니다.
- **알림 끄기:** `UPDATE alert_setting SET enabled = false, updated_at = now();` 예약 실행은 계속 돌지만 `If - 알림 켜짐`에서 멈춥니다.
- **AI 브리핑:** [Phase 5D](phase-5d.md#한국어)가 이 워크플로를 확장합니다. 현재 `code-alert-targets.js`는 검색 결과를 노드 이름으로 읽고, `ai_enabled`가 꺼져 있거나 없으면 여기 적힌 브리핑을 그대로 만들므로 5B.7에 붙여 넣어도 됩니다.

---

**References / 참고 문서**

- [Slack API: Quickstart (create an app, bot token)](https://api.slack.com/quickstart)
- [Slack API: chat.postMessage](https://api.slack.com/methods/chat.postMessage)
- [n8n: Slack credentials](https://docs.n8n.io/integrations/builtin/credentials/slack/)
- [n8n: Slack node](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.slack/)
- [n8n: Schedule Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/)
- [n8n: HTTP Request node (pagination)](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [n8n: Postgres node](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
- [Jira REST API v3: Search for issues using JQL (enhanced search)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Jira: JQL fields reference](https://support.atlassian.com/jira-software-cloud/docs/jql-fields/)
- [PostgreSQL: psql meta-commands (\prompt)](https://www.postgresql.org/docs/current/app-psql.html)
