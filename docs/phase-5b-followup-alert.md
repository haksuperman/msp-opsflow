# Phase 5B: request-side follow-up alerts

[English](#phase-5b-request-side-follow-up-alerts) · [한국어](#한국어)

Step-by-step build record for the request-side follow-up alerts. Decisions and the verification table live in the [rollout plan](oci-rollout-plan.md#phase-5b-test-independent-follow-up-clocks); requirements are FU-02, FU-07 and FU-09 to FU-11 in [requirements](requirements.md). Data is synthetic, but every component is named and configured as for production. Never put channel IDs, the Jira site address, cloud IDs or tokens in this repository.

**Status (2026-12-15):** steps 1 to 9 done; the first scheduled run delivered. Not yet verified: more than 100 results and holidays. See each step.

## 1. Check the rules in Jira (read only)

1. Jira → search bar → **View all work items** → switch to **JQL**.
2. Run each query and note the counts.
   ```
   project = EOOT AND statusCategory != Done AND assignee is EMPTY
   project = EOOT AND statusCategory != Done AND updated <= -3d
   ```
- **Success:** both return lists. `-3d` counts calendar days; business days are counted in n8n.
- **Result:** done (21 and 10 issues).

## 2. Create the Slack app and invite it

1. Open `https://api.slack.com/apps` → **Create New App** → **From scratch** → App Name `OpsFlow`, choose the workspace → **Create App**.
2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`.
3. **Install to Workspace** → **Allow**. Copy the **Bot User OAuth Token** (`xoxb-…`) into a password manager. Do not paste it anywhere else.
4. In each customer's internal alert channel run `/invite @OpsFlow`.
5. Channel name → **About** → copy the **Channel ID** (starts with `C`).
- **Success:** the channel shows "OpsFlow was added".
- **Result:** done for the A고객사 channel. Customer channels contain no customer members.

## 3. Register the bot token in n8n

1. n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
2. **Access Token:** the `xoxb-` token. Name: `opsflow-followup-slack-bot`. **Save**.
- **Success:** "Connection tested successfully". `invalid_auth` means a wrong or user (`xoxp-`) token.
- **Result:** done.

## 4. Create the alert tables

1. SSH to the VM and `cd ~/opsflow-pilot`; check that `ls compose.yaml` shows the file.
2. Apply [`db/migrations/0001_followup_alert.sql`](../db/migrations/0001_followup_alert.sql) and then [`0002_followup_alert_history.sql`](../db/migrations/0002_followup_alert_history.sql), pasting each file's content into
   ```
   sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_app -d opsflow <<'SQL'
   (file content)
   SQL
   ```
3. Set the Jira site used for links:
   ```
   sudo docker compose exec postgres psql -n -U opsflow_app -d opsflow
   \prompt 'Jira site (https://<name>.atlassian.net): ' site
   UPDATE alert_setting SET jira_site_url = :'site', updated_at = now();
   \q
   ```
- **Success:** `COMMIT`, then `UPDATE 1`. `enabled` stays `false` until step 8.
- **Result:** done. The pilot reached this state through earlier drafts (webhook columns, then a rebuild); the migration is the final structure.

## 5. Route one customer

1. Customer option ID: in a browser signed in to Jira, open `https://<site>/rest/api/3/issue/<KEY>/editmeta`, find `"고객사"`, and note the `"id"` next to the customer's `"value"`.
2. On the VM:
   ```
   sudo docker compose exec postgres psql -n -U opsflow_app -d opsflow
   \prompt 'Customer option ID: ' oid
   \prompt 'Channel ID: ' cid
   INSERT INTO alert_route (customer_option_id, customer_name, channel_id) VALUES (:'oid', 'A고객사', :'cid');
   \q
   ```
- **Success:** `INSERT 0 1`. A check-constraint error means the channel ID has spaces or does not start with `C`.
- **Result:** done for A고객사. B고객사 is left unrouted on purpose. Repeat this step to add a customer.

## 6. Check delivery to the routed channel

1. **Overview** → **Create Workflow** → name `opsflow-followup-alert`.
2. Add **Trigger manually**.
3. Add **Postgres → Execute a SQL query**, credential: the OpsFlow database credential, name `Postgres - 알림 설정 읽기`, query (plain text):
   ```
   SELECT s.enabled, s.jira_site_url,
     COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
     COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
   FROM alert_setting s WHERE s.id = 1;
   ```
4. Add **Slack → Send a message**, name `Slack - 알림 전송`: credential `opsflow-followup-slack-bot`, Send Message To `Channel`, Channel **By ID** with the expression `{{ $json.routes[0].channel_id }}` for this check, Message Type `Simple Text Message`, text `[OpsFlow] 알림 채널 연결 확인`, **Add option → Include Link to Workflow** off.
5. **Execute workflow**, then save. Do not publish.
- **Success:** the message appears in the routed channel without the n8n footer. `not_in_channel` means the bot was not invited; `channel_not_found` means a wrong channel ID.
- **Result:** done (the check used an earlier query reading `channel_id` directly).

## 7. Find candidates and build messages

1. Disconnect the Slack node for now.
2. After `Postgres - 알림 설정 읽기` add **HTTP Request**, name `Jira - 후보 검색`:
   - Method `POST`; URL: the base of the existing Jira nodes (`https://api.atlassian.com/ex/jira/<cloud ID>`) + `/rest/api/3/search/jql`.
   - Authentication and credential: a Jira credential whose token can search issues (see the note below).
   - Send Body on, JSON, Using JSON (plain JSON):
     ```
     {
       "jql": "project = EOOT AND statusCategory != Done AND (assignee is EMPTY OR updated <= -3d) ORDER BY updated ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 100
     }
     ```
   - **Add option → Pagination:** mode `Update a Parameter in Each Request`; parameter type `Body`, name `nextPageToken`, value (expression) `{{ $response.body.nextPageToken }}`; complete when `Other`, expression `{{ $response.body.isLast !== false }}`; limit pages on, max 20.
3. After it add **Code**, name `Code - 알림 대상 계산`, mode `Run Once for All Items`, JavaScript, content of [`code-alert-targets.js`](../workflows/opsflow-followup-alert/code-alert-targets.js).
4. **Execute workflow**.
- **Success:** the Code node returns one item per routed customer with `channel_id`, `text`, `records` and `run` (`run.unmapped` lists B고객사 issues), or one `skip: true` item.
- **Token note:** with a scoped token the first call returned 401 "scope does not match". Search needs the classic `read:jira-work` scope or the granular set `read:issue-details:jira`, `read:issue-meta:jira`, `read:field-configuration:jira`, `read:audit-log:jira`, `read:avatar:jira`. Record here which credential and scopes passed.
- **Result:** done. In n8n the Code node returned one A고객사 item (20 issues: 12 unassigned, 8 with no update for three business days) and 9 unrouted B고객사 issues. An issue that matches both rules is listed in both sections (owner decision, 2026-12-14). The credential that passed the search is not yet recorded.

## 8. Send and record

1. Replace the `Code - 알림 대상 계산` code with the current [`code-alert-targets.js`](../workflows/opsflow-followup-alert/code-alert-targets.js).
2. After it add **If**, name `If - 보낼 메시지 있음`: value (expression) `{{ $json.channel_id }}`, operator **String → is not empty**.
3. Connect `Slack - 알림 전송` to the **true** output. Channel By ID (expression) `{{ $json.channel_id }}`; Message Text (expression) `{{ $json.text }}`; **Settings → On Error → Continue**.
4. After Slack add **Code**, name `Code - 기록 SQL 구성`, `Run Once for All Items`, content of [`code-record-sql.js`](../workflows/opsflow-followup-alert/code-record-sql.js). Connect the If **false** output to it as well.
5. After it add **Postgres → Execute a SQL query**, name `Postgres - 발송 기록 저장`, query (expression) `{{ $json.sql }}`.
6. **Execute workflow** twice and save.
- **Message format:** a header line, then `[담당자 미배정]` and `[미업데이트 3영업일 경과]` sections with `- <issue key link> : <summary>`, up to ten lines each. An issue that matches both rules appears in both sections.
- **Daily briefing (2026-12-14):** every run posts every matching issue again, like a morning briefing. `alert_sent` keeps a send history per run, not a repeat filter.
- **Success:** each run posts one message per routed customer, titled `[OpsFlow] <customer> 미처리 이슈 브리핑 · <YYYY-MM-DD>(<요일>) <HH:mm> KST` (run time), and writes one `alert_run` row with `failed 0` plus its `alert_sent` history rows.
- **Result:** delivery and recording done before the briefing change (first run: candidates 23, sent 20, unmapped 9, failed 0; links open Jira; a second run then posted nothing). After the change, a manual run posted the briefing with the new title in the expected format; a repeated post on the next run is not yet confirmed.

## 9. Schedule and publish

Add `If - 알림 켜짐` after `Postgres - 알림 설정 읽기`, a weekday 09:00 schedule (`Schedule - 평일 9시`, cron `0 9 * * 1-5`) in the `Asia/Seoul` time zone, set `alert_setting.enabled = true`, and publish as `v1.0.0`. Set the workflow time zone under **⋯ → Settings → Timezone**. Publish name: `v1.0.0 - 요청 쪽 후속 알림 최초 배포`.
- **Result:** done on 2026-12-14: the full path ran with `enabled = true` and the workflow is published. The first scheduled run (2026-12-15 09:00 KST) delivered the briefing to the routed channel (operator check).

---

## 한국어

요청 쪽 후속 알림을 구성한 순서를 단계별로 남긴 기록입니다. 결정 사항과 검증 표는 [구축 계획](oci-rollout-plan.md#phase-5b-두-후속-관리-기준을-가상-데이터로-검증)에, 요구사항은 [요구사항](requirements.md#한국어)의 FU-02, FU-07, FU-09~11에 있습니다. 데이터는 가상이지만 모든 구성은 운영과 같은 이름과 설정으로 만듭니다. 채널 ID, Jira 사이트 주소, cloud ID, 토큰은 이 저장소에 넣지 않습니다.

**상태 (2026-12-15):** 1~9단계 완료, 첫 예약 실행 도착 확인. 미검증: 100건 초과, 공휴일. 단계마다 결과를 적었습니다.

### 1. Jira에서 규칙 확인 (읽기만)

1. Jira 검색창 → **모든 작업 항목 보기** → **JQL**로 전환합니다.
2. 아래 두 쿼리를 각각 실행하고 건수를 메모합니다.
   ```
   project = EOOT AND statusCategory != Done AND assignee is EMPTY
   project = EOOT AND statusCategory != Done AND updated <= -3d
   ```
- **성공 기준:** 두 쿼리 모두 목록이 나옵니다. `-3d`는 달력 기준이고 영업일 계산은 n8n에서 합니다.
- **결과:** 완료(21건, 10건).

### 2. Slack 앱 만들기와 초대

1. `https://api.slack.com/apps` → **Create New App** → **From scratch** → App Name `OpsFlow`, 워크스페이스 선택 → **Create App**.
2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`.
3. **Install to Workspace** → **허용**. **Bot User OAuth Token**(`xoxb-…`)을 복사해 비밀번호 관리자에 둡니다. 다른 곳에 붙여넣지 않습니다.
4. 고객사별 내부 알림 채널에서 `/invite @OpsFlow`를 실행합니다.
5. 채널 이름 → **정보(About)** → **채널 ID**(C로 시작)를 복사합니다.
- **성공 기준:** 채널에 OpsFlow가 추가됐다는 메시지가 보입니다.
- **결과:** A고객사 채널에 완료. 고객사 채널에는 고객 쪽 사람이 없습니다.

### 3. n8n에 봇 토큰 등록

1. n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
2. **Access Token**에 `xoxb-` 토큰, 이름은 `opsflow-followup-slack-bot`으로 하고 **Save**.
- **성공 기준:** "Connection tested successfully". `invalid_auth`는 토큰이 틀렸거나 사용자 토큰(`xoxp-`)인 경우입니다.
- **결과:** 완료.

### 4. 알림 테이블 만들기

1. VM에 SSH로 접속해 `cd ~/opsflow-pilot`를 실행하고, `ls compose.yaml`로 파일을 확인합니다.
2. [`db/migrations/0001_followup_alert.sql`](../db/migrations/0001_followup_alert.sql), 이어서 [`0002_followup_alert_history.sql`](../db/migrations/0002_followup_alert_history.sql) 내용을 차례로 아래 명령의 `(파일 내용)` 자리에 붙여넣어 실행합니다.
   ```
   sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_app -d opsflow <<'SQL'
   (파일 내용)
   SQL
   ```
3. 링크에 쓸 Jira 사이트 주소를 넣습니다.
   ```
   sudo docker compose exec postgres psql -n -U opsflow_app -d opsflow
   \prompt 'Jira 사이트 (https://<이름>.atlassian.net): ' site
   UPDATE alert_setting SET jira_site_url = :'site', updated_at = now();
   \q
   ```
- **성공 기준:** `COMMIT`, 그다음 `UPDATE 1`. `enabled`는 8단계 전까지 `false`로 둡니다.
- **결과:** 완료. 파일럿은 웹훅 칸이 있던 초안과 재생성을 거쳐 이 상태가 되었고, 마이그레이션 파일이 최종 구조입니다.

### 5. 고객사 한 곳 경로 등록

1. 고객사 옵션 ID: Jira에 로그인된 브라우저에서 `https://<사이트>/rest/api/3/issue/<키>/editmeta`를 열고 `"고객사"`를 찾아, 해당 고객사 `"value"` 옆 `"id"`를 메모합니다.
2. VM에서 실행합니다.
   ```
   sudo docker compose exec postgres psql -n -U opsflow_app -d opsflow
   \prompt '고객사 옵션 ID: ' oid
   \prompt '채널 ID: ' cid
   INSERT INTO alert_route (customer_option_id, customer_name, channel_id) VALUES (:'oid', 'A고객사', :'cid');
   \q
   ```
- **성공 기준:** `INSERT 0 1`. 체크 제약 오류는 채널 ID에 공백이 있거나 C로 시작하지 않는 경우입니다.
- **결과:** A고객사 완료. B고객사는 경로 없음 확인용으로 일부러 등록하지 않았습니다. 고객사를 추가할 때 이 단계를 반복합니다.

### 6. 등록한 채널로 전송 확인

1. **Overview** → **Create Workflow** → 이름 `opsflow-followup-alert`.
2. **Trigger manually**를 추가합니다.
3. **Postgres → Execute a SQL query**를 추가하고, Credential은 OpsFlow DB용, 이름은 `Postgres - 알림 설정 읽기`, Query(일반 텍스트)는 아래와 같습니다.
   ```
   SELECT s.enabled, s.jira_site_url,
     COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
     COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
   FROM alert_setting s WHERE s.id = 1;
   ```
4. **Slack → Send a message**를 추가하고 이름을 `Slack - 알림 전송`으로 합니다. Credential `opsflow-followup-slack-bot`, Send Message To `Channel`, Channel은 **By ID**에 Expression `{{ $json.routes[0].channel_id }}`(이 확인용), Message Type `Simple Text Message`, 텍스트 `[OpsFlow] 알림 채널 연결 확인`, **Add option → Include Link to Workflow**는 끕니다.
5. **Execute workflow** 후 저장합니다. Publish하지 않습니다.
- **성공 기준:** 등록한 채널에 n8n 꼬리말 없이 메시지가 올라옵니다. `not_in_channel`은 봇 미초대, `channel_not_found`는 채널 ID 오류입니다.
- **결과:** 완료(확인 당시에는 `channel_id`를 직접 읽는 이전 쿼리를 썼습니다).

### 7. 후보 찾기와 메시지 만들기

1. Slack 노드 연결을 잠시 끊습니다.
2. `Postgres - 알림 설정 읽기` 뒤에 **HTTP Request**를 추가하고 이름을 `Jira - 후보 검색`으로 합니다.
   - Method `POST`. URL은 기존 Jira 노드의 앞부분(`https://api.atlassian.com/ex/jira/<cloud ID>`) + `/rest/api/3/search/jql`
   - Authentication과 Credential: 이슈 검색 권한이 있는 Jira 자격 증명(아래 참고)
   - Send Body 켜기, JSON, Using JSON(일반 JSON):
     ```
     {
       "jql": "project = EOOT AND statusCategory != Done AND (assignee is EMPTY OR updated <= -3d) ORDER BY updated ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 100
     }
     ```
   - **Add option → Pagination:** 모드 `Update a Parameter in Each Request`, 파라미터 Type `Body`, Name `nextPageToken`, Value(Expression) `{{ $response.body.nextPageToken }}`, 완료 조건 `Other`, Expression `{{ $response.body.isLast !== false }}`, 페이지 제한 켜기, 최대 20
3. 그 뒤에 **Code**를 추가하고 이름을 `Code - 알림 대상 계산`으로 합니다. 모드 `Run Once for All Items`, JavaScript이고, 내용은 [`code-alert-targets.js`](../workflows/opsflow-followup-alert/code-alert-targets.js)입니다.
4. **Execute workflow**.
- **성공 기준:** Code 노드가 경로가 있는 고객사마다 항목 하나(`channel_id`, `text`, `records`, `run`, 그리고 `run.unmapped`에 B고객사 이슈)를 내거나, `skip: true` 항목 하나를 냅니다.
- **토큰 참고:** 범위 지정 토큰으로 처음 호출했을 때 401 "scope does not match"가 나왔습니다. 검색에는 Classic `read:jira-work` 또는 Granular `read:issue-details:jira`, `read:issue-meta:jira`, `read:field-configuration:jira`, `read:audit-log:jira`, `read:avatar:jira`가 필요합니다. 통과한 자격 증명과 범위를 여기에 기록합니다.
- **결과:** 완료. n8n에서 Code 노드가 A고객사 항목 하나(20건: 담당자 없음 12, 3영업일 업데이트 없음 8)와 경로 없는 B고객사 9건을 냈습니다. 두 규칙에 모두 걸린 이슈는 두 구역에 각각 적습니다(소유자 결정, 2026-12-14). 검색을 통과한 자격 증명은 아직 기록하지 않았습니다.

### 8. 전송과 기록

1. `Code - 알림 대상 계산` 코드를 현재 [`code-alert-targets.js`](../workflows/opsflow-followup-alert/code-alert-targets.js)로 바꿉니다.
2. 그 뒤에 **If**를 추가하고 이름을 `If - 보낼 메시지 있음`으로 합니다. 값(Expression) `{{ $json.channel_id }}`, 연산자 **String → is not empty**.
3. `Slack - 알림 전송`을 **true** 출력에 연결합니다. Channel By ID(Expression) `{{ $json.channel_id }}`, Message Text(Expression) `{{ $json.text }}`, **Settings → On Error → Continue**.
4. Slack 뒤에 **Code**를 추가합니다. 이름 `Code - 기록 SQL 구성`, `Run Once for All Items`, 내용은 [`code-record-sql.js`](../workflows/opsflow-followup-alert/code-record-sql.js). If의 **false** 출력도 여기에 연결합니다.
5. 그 뒤에 **Postgres → Execute a SQL query**를 추가합니다. 이름 `Postgres - 발송 기록 저장`, Query(Expression) `{{ $json.sql }}`.
6. **Execute workflow**를 두 번 누르고 저장합니다.
- **메시지 형식:** 머리글 한 줄, 그 아래 `[담당자 미배정]`과 `[미업데이트 3영업일 경과]` 구역에 `- <이슈 키 링크> : <제목>`을 구역마다 최대 10줄. 두 규칙에 모두 걸린 이슈는 두 구역에 모두 나옵니다.
- **아침 브리핑 (2026-12-14):** 실행할 때마다 조건에 걸린 이슈 전체를 다시 보냅니다. `alert_sent`는 재발송을 막는 표가 아니라 실행별 발송 이력입니다.
- **성공 기준:** 실행마다 경로가 있는 고객사에 `[OpsFlow] <고객사> 미처리 이슈 브리핑 · <YYYY-MM-DD>(<요일>) <HH:mm> KST`(실행 시각) 메시지를 하나씩 보내고, `alert_run` 한 줄(`failed 0`)과 그 실행의 `alert_sent` 이력을 남깁니다.
- **결과:** 브리핑 방식으로 바꾸기 전 전송과 기록은 완료(1회차: 후보 23, 기록 20, 경로 없음 9, 실패 0, 링크로 Jira가 열림. 이때 2회차는 전송 없음). 변경 후 수동 실행으로 새 제목의 브리핑이 형식대로 도착했고, 다음 실행의 반복 전송은 아직 확인하지 않았습니다.

### 9. 예약과 Publish

`Postgres - 알림 설정 읽기` 뒤에 `If - 알림 켜짐`을 넣고, `Asia/Seoul` 시간대로 평일 9시 예약(`Schedule - 평일 9시`, cron `0 9 * * 1-5`)을 추가한 뒤, `alert_setting.enabled = true`로 바꾸고 `v1.0.0`으로 Publish합니다. 시간대는 **⋯ → Settings → Timezone**에서 정합니다. Publish 이름: `v1.0.0 - 요청 쪽 후속 알림 최초 배포`.
- **결과:** 2026-12-14 완료. `enabled = true`로 전체 경로가 실행됐고 워크플로를 Publish했습니다. 첫 예약 실행(2026-12-15 09:00 KST)에서 등록된 채널로 브리핑이 도착했습니다(운영자 확인).
