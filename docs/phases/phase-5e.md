# Phase 5E guide: daytime checks

[English](#phase-5e-guide-daytime-checks) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** in operation on the operations VM; the current code, with steps 5E.10 to 5E.12, was published that day. The scheduled 14:00 KST run with it is still to be checked.
- **Pilot record (2026-12-17):** built on the pilot with synthetic data. Steps 5E.1 to 5E.9 done on 2026-12-17 00:00–00:23 KST: migration applied, morning briefing updated, owners set, the checkpoint workflow ran once and posted a thread reply, and it was published. Not yet verified: a second run with nothing new, the promise rule in the check, and the first scheduled 14:00 KST run.
- **What it adds:** a second workflow, `opsflow-followup-checkpoint`, runs once a day at 14:00 KST on business days. After the 09:00 briefing has shown every open issue, it replies in that briefing's thread with the issues still left without a record or an assignee, and mentions the person who has to act. Requirements AI-07, AI-09 and AI-13 to AI-19 in [2A](../requirements.md#2a-ai-briefing-and-signals); design in the [rollout plan, Phase 5E](../oci-rollout-plan.md#phase-5e-daytime-checks).
- **Conditions** (business hours are 09:00–18:00 KST on business days; one business day is nine business hours):

  | Rule | When | Sentence in the reply |
  | --- | --- | --- |
  | `unassigned_2h` | No assignee two business hours after creation | `담당자가 업무 시간 3시간째 배정되지 않았어요.` |
  | `no_first_record` | No comment four business hours after the latest assignment | `담당자가 배정된 뒤 업무 시간 5시간이 지났는데 아직 기록이 없어요.` |
  | `promise_overdue` | A dated promise the AI read in the record has passed with no comment after it (18:00 when no time is given) | `12/16 18:00까지로 한 약속(원인 회신)이 지났는데 그 뒤 기록이 없어요.` |
  | `record_gap` | No comment for one business day (MSP's turn, unclear) or two (waiting for the customer or Oracle) | `MSP가 할 차례인데 1영업일째 기록이 없어요.` |
  | `done_candidate` | The AI judges the work finished while the issue is open | `조치가 끝난 것으로 보여 완료 처리해도 될 것 같아요.` |

- **Who is tagged:** each customer's main owner and backup owner, set once in `alert_route`. The reply starts with one line `@main, @backup`, then the title and, for each issue, `이슈 키: 제목` (the key a plain link), below it lines indented by one em space: `💬 “<reason sentence>”` and, when the AI judgement from the morning analysis is current, `👉🏻 다음 조치: …`. A blank line separates issues, sent as a Slack rich-text block with a line holding one zero-width space between issues, as in the morning briefing, because Slack shrinks blank lines in mrkdwn. (Until 2026-12-17 the key was bold and the lines started with `↳`; a bullet version was tried the same day and replaced.) With no owner set, the reply is also shown in the channel.
- Each condition is sent once per issue, rule and basis (creation, assignment, last comment or promise due time). A new comment or a new assignment is a new basis.
- The morning briefing also changes: it stores its Slack message ID for the thread replies and marks overdue promises with the badge `약속일 경과`.
- AI proposes only: nothing is written to Jira. Real customer issues fall under PR-04 approval.

## Before you start

- [Phase 5D](phase-5d.md) is published: `opsflow-followup-alert` posts the AI briefing with `ai_enabled = true`.
- Open n8n and the VM shell in `<PILOT_DIR>`.
- Sources: [`0004_daytime_checks.sql`](../../db/migrations/0004_daytime_checks.sql); morning workflow [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js); checkpoint workflow [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js), [`code-check-record-sql.js`](../../workflows/opsflow-followup-checkpoint/code-check-record-sql.js).

> **Placeholder** `<PILOT_DIR>`: the folder of the pilot Compose project ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)).

## Workflow at a glance

`Schedule - 평일 14시` → `Postgres - 알림 설정 읽기` → `If - 확인 켜짐` → `Jira - 후보 검색` → `Postgres - AI 분석 캐시 읽기` → `Code - AI 분석 대상 고르기` → `If - AI 분석할 이슈 있음`

- true → `Jira - 최근 댓글 조회` → `Code - AI 요청 구성` → `OCI GenAI - 이슈 분석` → `Code - AI 결과 정리` → `Postgres - AI 분석 저장` → `Code - 확인 대상 계산`
- false → `Code - 확인 대상 계산`
- then `If - 보낼 메시지 있음` → `Slack - 확인 답글 전송` → `Code - 확인 기록 SQL 구성` → `Postgres - 확인 기록 저장`

The checkpoint is a copy of the morning workflow: the AI nodes and their names stay the same, so the same code files serve both. Comment counts and the last comment time come from the AI analysis, so an issue with a new comment is re-analysed first, as in 5D.

## Steps

### 5E.1 Add the tables and switch

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** update the clone, then apply migration 0004.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0004_daytime_checks.sql
  ```

- **Success:** `BEGIN`, several `ALTER TABLE`, `CREATE INDEX`, two `CREATE TABLE`, `TRUNCATE TABLE`, `COMMIT`. `check_enabled` is `false`. The migration empties `ai_issue_insight`, so the next briefing re-analyses up to 30 issues with the new prompt.
- **If it fails:** `column "check_enabled" ... already exists`: the migration already ran. `constraint "alert_sent_rule_check" ... does not exist`: list the constraint with `\d alert_sent` and report the name before changing anything.
- **Source:** Recorded (2026-12-17: `COMMIT` on the pilot).

### 5E.2 Update the morning briefing

- **Where:** n8n → `opsflow-followup-alert`.
- **Do:**
  1. `Postgres - AI 분석 캐시 읽기` → **Query**:

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action, comment_count, last_comment_at, promise_text, promise_due FROM ai_issue_insight;
     ```

  2. Select all and paste the current file into each Code node: `Code - AI 요청 구성` ← [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) (adds the promise and comment facts), `Code - AI 결과 정리` ← [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), `Code - 알림 대상 계산` ← [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), `Code - 기록 SQL 구성` ← [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js) (stores the message ID).
  3. **Execute workflow**, then save.
  4. In the VM shell:

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "SELECT day, customer_option_id, ts FROM alert_message ORDER BY created_at DESC LIMIT 3;" -c "SELECT issue_key, comment_count, last_comment_at, promise_due FROM ai_issue_insight LIMIT 5;"
     ```

  5. **Publish** with **Version name** `v1.2.0 - 약속일 표시·브리핑 메시지 ID 저장` and **Describe changes** `AI 분석 캐시 읽기 쿼리 확장, AI 요청 구성·결과 정리에 약속·댓글 정보 추가, 알림 대상 계산에 약속일 경과 배지, 기록 SQL 구성에 alert_message 저장`. Check the previous version in **Publish Timeline** first.
- **Success:** the briefing looks as before; `alert_message` has today's row for each routed customer with a `ts` like `1765843200.123450`; `ai_issue_insight` rows have `comment_count` filled.
- **If it fails:** no `alert_message` row: open `Slack - 알림 전송` output and check that it shows `ts`; open `Postgres - 발송 기록 저장` and check `message_rows`. `comment_count` empty: the rows were analysed before this step; they fill in when the issue changes, or run `TRUNCATE ai_issue_insight;` and execute again.
- **Source:** Recorded (2026-12-17: today's `alert_message` row stored; `comment_count` filled; the briefing marked a promise from an issue description as `약속일 경과`).

### 5E.3 Set each customer's owners

- **Where:** Slack, then the VM shell.
- **Do:**
  1. In Slack, click the main owner → **View full profile** → **⋮** → **Copy member ID**. Do the same for the backup owner.
  2. Open `psql`, list the routes and set both owners per customer:

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
     ```

     ```sql
     SELECT customer_option_id, customer_name, owner_slack_user, backup_slack_user FROM alert_route;
     UPDATE alert_route SET owner_slack_user = '<OWNER_SLACK_MEMBER_ID>', backup_slack_user = '<BACKUP_SLACK_MEMBER_ID>', updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
     ```

- **Success:** `UPDATE 1` per customer; the `SELECT` shows both IDs.
- **If it fails:** `violates check constraint`: a Slack member ID starts with `U` or `W` and has capital letters and digits only; a channel ID (`C…`) is not accepted. A customer with no backup: leave `backup_slack_user` out of the `UPDATE`.
- **Source:** Recorded (2026-12-17: one customer, main and backup owner both set to the operator for the test).

> **Placeholders**
> - `<OWNER_SLACK_MEMBER_ID>` and `<BACKUP_SLACK_MEMBER_ID>`: Slack profile → **⋮** → **Copy member ID** of the customer's main and backup owner.
> - `<CUSTOMER_OPTION_ID>`: `customer_option_id` from the `SELECT` above.
> These values stay in the database; do not commit them.

### 5E.4 Copy the workflow and set the schedule

- **Where:** n8n → **Overview**.
- **Do:**
  1. On `opsflow-followup-alert` open **⋯** → **Duplicate**; name `opsflow-followup-checkpoint`.
  2. In the copy, rename `Schedule - 평일 9시` to `Schedule - 평일 14시`; **Cron Expression** `0 14 * * 1-5`.
  3. **⋯** → **Settings** → **Timezone** `Asia/Seoul` → **Save**.
- **Success:** the copy is saved and not published; the schedule shows the new expression.
- **If it fails:** no **Duplicate** in the menu: open the workflow, then **⋯** → **Duplicate** in the editor.
- **Source:** Recorded (2026-12-17).

### 5E.5 Read the check settings

- **Do:**
  1. `Postgres - 알림 설정 읽기` → **Query** (fixed text):

     ```sql
     SELECT s.check_enabled, s.ai_enabled, s.jira_site_url,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id, 'owner', owner_slack_user, 'backup', backup_slack_user)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(customer_option_id, json_build_object('channel_id', channel_id, 'ts', ts)) FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '{}'::json) AS briefings,
       COALESCE((SELECT json_agg(DISTINCT issue_key || '|' || rule || '|' || basis) FROM alert_sent WHERE rule IN ('unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate') AND sent_at > now() - interval '180 days'), '[]'::json) AS sent
     FROM alert_setting s WHERE s.id = 1;
     ```

  2. Rename `If - 알림 켜짐` to `If - 확인 켜짐`; condition `{{ $json.check_enabled }}` → **Boolean** → *is true*.
- **Success:** **Execute step** shows `check_enabled: false`, `routes` with `owner` and `backup` from step 5E.3 and `briefings` with today's message.
- **If it fails:** `column s.check_enabled does not exist`: run step 5E.1.
- **Source:** Recorded (2026-12-17).

### 5E.6 Read assignment history

- **Where:** `Jira - 후보 검색`.
- **Do:** in the JSON body change only `expand`:

  ```json
  "expand": "names,changelog",
  ```

- **Success:** each issue in the output has `changelog.histories`; assignment changes have `items` with `field: "assignee"`.
- **If it fails:** a JSON error: check the comma and plain ASCII quotes.
- **Source:** Recorded (2026-12-17). Jira search returns only recent history entries per issue (about 40). If an issue's history is cut and no assignment is in it, the check skips *no first record* for that issue and lists it in `run.unknown`.

### 5E.7 Replace the message and history nodes

- **Do:**
  1. Rename `Code - 알림 대상 계산` to `Code - 확인 대상 계산`; select all and paste [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js).
  2. Keep `If - 보낼 메시지 있음` as it is.
  3. Delete `Slack - 알림 전송`. On the **true** output add **HTTP Request**, named `Slack - 확인 답글 전송`: **Method** `POST`; **URL** `https://slack.com/api/chat.postMessage`; **Authentication** *Predefined Credential Type* → **Credential Type** *Slack API* → `opsflow-followup-slack-bot`; **Send Body** on, *JSON*, *Using JSON*, switched to **Expression**:

     ```text
     {{ JSON.stringify($json.slack_body) }}
     ```

     **Settings** → **On Error** → *Continue*.
  4. Rename `Code - 기록 SQL 구성` to `Code - 확인 기록 SQL 구성`; select all and paste [`code-check-record-sql.js`](../../workflows/opsflow-followup-checkpoint/code-check-record-sql.js). Connect `Slack - 확인 답글 전송` to it; keep the **false** output of `If - 보낼 메시지 있음` connected to it.
  5. Rename `Postgres - 발송 기록 저장` to `Postgres - 확인 기록 저장`; keep **Query** `{{ $json.sql }}`.
- **Success:** the canvas matches *Workflow at a glance*.
- **If it fails:** *Slack API* is not in the credential type list: choose *Generic Credential Type* → *Header Auth* with a new credential `Authorization: Bearer <SLACK_BOT_TOKEN>`, copying the token from `opsflow-followup-slack-bot`.
- **Source:** Reconstructed. A plain HTTP call is used because the Slack node's *Message Timestamp to Reply To* field is a number, which can drop a trailing zero of the message ID.

> **Placeholder** `<SLACK_BOT_TOKEN>`: the bot token (`xoxb-…`) stored in the n8n credential `opsflow-followup-slack-bot` ([Phase 5B](phase-5b.md)). Never paste it into a node field or this repository.

### 5E.8 Turn on and test with synthetic issues

- **Where:** VM shell, Jira test space, n8n.
- **Do:**
  1. Turn on:

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET check_enabled = true, updated_at = now();"
     ```

  2. For a promise, add this comment to one synthetic A고객사 issue, with a time about 10 minutes from now:

     ```text
     고객에게 오늘 <HH:MM>까지 원인 분석 결과를 회신하기로 함
     ```

  3. After that time, **Execute workflow** in `opsflow-followup-checkpoint`. Then **Execute workflow** again without changing Jira.
- **Success:**
  - First run: one reply in the thread of today's briefing, starting with one line `@정담당, @부담당`, then `*<HH:MM> 방치 이슈 확인* · n건` and for each issue `OPS-n: 제목` with indented lines `💬 “MSP가 할 차례인데 1영업일째 기록이 없어요.”` and `👉🏻 다음 조치: MSP가 …`, with a blank line between issues. Old synthetic issues also appear the first time (unassigned, record gap, can close), up to ten issues; the rest follow the next business day. With no owner set for the customer, the reply is also shown in the channel.
  - Second run: no Slack message; `Code - 확인 대상 계산` returns `skip: true, reason: "nothing_new"` (or only the lines that did not fit the first time).
  - The newest `alert_run.detail` has `kind: "checkpoint"`.
- **If it fails:**
  - A channel message instead of a thread reply: there is no `alert_message` row for today; run the morning workflow once (step 5E.2).
  - `failed` with `not_in_channel` or `invalid_auth`: the bot or credential, as in Phase 5B.
  - The promise is missing: open `Code - AI 결과 정리` → `fresh` and check `promise_due`; if null, note the comment wording for prompt tuning.
  - Many issues in `run.unknown` with `no_current_ai_judgement`: AI analysis failed or more than 30 issues changed; they are checked after the next analysis.
- **Source:** Recorded (2026-12-17: one thread reply under the briefing with the owner mention and seven issues, including unassigned, no first record and can close; the promise step was skipped because the morning briefing had already recorded that promise). The second run with nothing new is still to be checked.

### 5E.9 Publish

- **Do:** **Publish** with **Version name** `v1.0.0 - 업무 중 확인 최초 배포` and **Describe changes** `아침 브리핑 워크플로를 복제해 평일 14시 예약, 확인 설정 읽기, 변경 이력 검색, 확인 대상 계산, Slack 스레드 답글 전송, 확인 기록 노드 구성`.
- **Success:** the Publish timeline shows `v1.0.0`; at 14:00 KST on the next business day, **Executions** shows a run started by the schedule.
- **If it fails:** no run: check the workflow time zone and that the version is published, not only saved.
- **Source:** Recorded (2026-12-17 00:23 KST). Then `v1.0.1 - 답글 표시 정리(💬 사유·👉🏻 다음 조치)` at 01:16 with the display changes of PRs 42 to 45. The first scheduled 14:00 KST run is still to be checked.

### 5E.10 Mask people names (v1.0.2)

The checkpoint workflow was copied from the morning workflow, so it has its own copy of `Code - AI 요청 구성`. Give it the same change as [Phase 5D step 5D.12](phase-5d.md#5d12-mask-people-names-v122): people mentioned in Jira and their names typed as text go to GenAI as `@MSP담당1`, `@MSP담당2`.

- **Where:** *n8n editor → `opsflow-followup-checkpoint`*.
- **Do:**
  1. Open `Code - AI 요청 구성`, select all and paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) (the same file as the morning workflow).
  2. To check before 14:00, add another synthetic comment like the one in step 5D.12 to a routed test issue, then open `Code - AI 요청 구성` and select **Execute step**. Only the nodes before it run; nothing is sent to Slack.
  3. In **Publish Timeline** check that the latest entry is `v1.0.1`, then **Publish** with **Version name** `v1.0.2 - GenAI 입력의 사람 이름을 역할 표시로` and **Describe changes** `Code - AI 요청 구성: 멘션과 멘션된 이름을 @MSP담당N으로 바꾸고, 프롬프트에 표시를 조치 문구에 쓰지 않도록 추가`.
- **Success:** the step output shows `@MSP담당1` where the teammate was mentioned or named, and the name appears nowhere in that item. The timeline shows `v1.0.2`; the next 14:00 reply's `👉🏻 다음 조치` lines contain no `@MSP담당` labels.
- **If it fails:** see [step 5D.12](phase-5d.md#5d12-mask-people-names-v122).
- **Source:** Reconstructed.

### 5E.11 Tell a customer's request from a wait for the customer

The checkpoint workflow has its own copies of the two Code nodes. Give them the same change as [Phase 5D step 5D.14](phase-5d.md#5d14-tell-a-customers-request-from-a-wait-for-the-customer), after that step has passed.

- **Where:** *n8n editor → `opsflow-followup-checkpoint`*.
- **Do:**
  1. Open `Code - AI 요청 구성`, select all and paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js).
  2. Open `Code - AI 결과 정리`, select all and paste the current [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), then select **Execute step**. Nothing is sent to Slack or saved.
  3. Open `Jira - 최근 댓글 조회` and in **URL** change only the end, `maxResults=10`, to `maxResults=50`.
  4. Check the latest version in **Publish Timeline** and **Publish**: **Version name** `vX.Y.(Z+1) - 고객 회신 대기 오분류 수정`, **Describe changes** `Code - AI 요청 구성: 옮겨 적은 고객 말과 가장 나중의 요청 구분 규칙 추가 / Code - AI 결과 정리: 차례 점검 추가 / Jira - 최근 댓글 조회: 50개`.
- **Success:** the issues analysed in this run have `last_request` in `fresh`, and `failed` is empty. If this workflow found nothing to analyse, the AI nodes do not run and there is nothing to check here.
- **If it fails:** see [step 5D.14](phase-5d.md#5d14-tell-a-customers-request-from-a-wait-for-the-customer).
- **Source:** Reconstructed.

### 5E.12 Check issues that wait for a date by that date

Added 2026-12-22 (AI-21). An issue whose work date is set (for example a patch on Sunday) normally has no new comment until then, so *record gap* reported it as neglected. For an issue with a date ahead (work date or promise), the check now says `예정일 대기 중이에요` with the date instead of `기록이 없어요`, sends a reminder three business days before it and another on the last business day before it, and then uses *promise overdue* if the date passes with no new comment. The waiting notice comes after the same one or two business days as *record gap*, once per last comment. The morning briefing still lists every open issue as before. The reminder is stored as `record_gap` with the basis `planned3:<date>` or `planned:<date>` (the waiting notice with `waiting:<date>|<last comment>`), and the date in the existing `promise_due`, so no migration is needed.

- **Where:** *n8n editor → `opsflow-followup-alert`*, then *`opsflow-followup-checkpoint`*.
- **Do:**
  1. In `opsflow-followup-alert`, open `Code - AI 결과 정리`, select all and paste the current [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js).
  2. Open `Postgres - AI 분석 저장` and select **Execute step** inside the node, so that today's stored judgements have the dates. Do not use **Execute workflow** under the canvas: it posts to every routed Slack channel.
  3. **Publish**: **Version name** `vX.Y.(Z+1) - 작업 예정일 저장`, **Describe changes** `Code - AI 결과 정리: 작업 날짜를 예정일로 저장`.
  4. In `opsflow-followup-checkpoint`, paste the same [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js) into `Code - AI 결과 정리` and the current [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js) into `Code - 확인 대상 계산`.
  5. Select **Execute step** inside `Code - 확인 대상 계산`; nothing is sent to Slack.
  6. **Publish**: **Version name** `vX.Y.(Z+1) - 예정일 대기 중 안내 추가`, **Describe changes** `Code - AI 결과 정리: 작업 날짜를 예정일로 저장 / Code - 확인 대상 계산: 예정일 대기 중 안내, 3영업일 전과 직전 영업일에 미리 알림`.
- **Success:** sub-step 2 returns `saved` equal to the number of analysed issues. In sub-step 5 an issue whose date is the next business day has `예정…이 다가왔어요`, and one with a later date has `예정일 대기 중이에요` (or no line yet) and no `기록이 없어요`.
- **If it fails:** an issue with a later date still has `기록이 없어요`: its `promise_due` in the output of `Code - AI 결과 정리` is empty, so the AI did not read a date. Check that the date is written in a comment.
- **Source:** Recorded in part (2026-12-22). Checked locally with Node and synthetic issues. On the operations n8n, sub-step 5 returned two issues: one with a date the same day (`오늘 예정…이 다가왔어요`) and one three business days ahead (`예정일 대기 중이에요 … 3영업일 안으로 다가왔어요`); an issue with a later date had no line. Both workflows were published the same day (version names to be recorded). Still to do: the scheduled 14:00 run, the second reminder and the waiting notice.

## Exit check

On synthetic data, each of the five conditions is reported once in the thread of the morning briefing with the right mention, a second run sends nothing new, and the morning briefing marks an overdue promise with `약속일 경과`.

## Notes

- **Turn checks off:** `UPDATE alert_setting SET check_enabled = false, updated_at = now();` The morning briefing is not affected.
- **First run after turning on:** every condition that is already true is sent once, ten lines per customer and day. Turn it on before 14:00 on a day you can review the first reply.
- **Checks need AI:** with `ai_enabled = false` only *unassigned* is checked, because comment facts come from the AI analysis.
- **Holidays:** the check skips days in `alert_holiday`; business hours also skip them. Christmas and New Year's Day are registered (2026-12-22). A holiday moves the reminders of step 5E.12 earlier: for a date on Sunday 2026-12-27 they come on Tuesday 22 and Thursday 24, not on Wednesday 23 and Friday 25.
- **Thresholds** (2, 4, 9 and 18 business hours) and the ten-line limit are at the top of `code-check-targets.js`; a change there is a `Z` version bump.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 운영 VM에서 운영 중. 같은 날 5E.10~5E.12를 포함한 현재 코드로 Publish했습니다. 이 코드의 14:00(KST) 예약 실행은 확인 전입니다.
- **파일럿 기록 (2026-12-17):** 가상 데이터로 파일럿에 구축. 2026-12-17 00:00~00:23 KST에 5E.1~5E.9 완료: 마이그레이션 적용, 아침 브리핑 갱신, 담당 지정, 확인 워크플로 1회 실행으로 스레드 답글 확인, Publish. 미검증: 새 것이 없는 두 번째 실행, 확인의 약속일 규칙, 첫 정기 실행(14:00 KST).
- **추가하는 것:** 두 번째 워크플로 `opsflow-followup-checkpoint`가 영업일 14:00(KST)에 하루 한 번 돕니다. 09:00 브리핑으로 열린 이슈 전체를 먼저 본 뒤, 그때까지 기록이나 담당자 없이 남은 이슈를 그 브리핑의 스레드에 답글로 달고 해야 할 사람을 멘션합니다. 요구사항은 [2A](../requirements.md#2a-ai-브리핑과-신호-알림)의 AI-07, AI-09, AI-13~19, 설계는 [구축 계획 Phase 5E](../oci-rollout-plan.md#phase-5e-업무-중-확인-알림)에 있습니다.
- **조건**(업무 시간은 영업일 09:00~18:00 KST, 1영업일 = 업무 시간 9시간):

  | 규칙 | 조건 | 답글 문장 |
  | --- | --- | --- |
  | `unassigned_2h` | 생성 후 업무 시간 2시간 동안 담당자 없음 | `담당자가 업무 시간 3시간째 배정되지 않았어요.` |
  | `no_first_record` | 마지막 지정 후 업무 시간 4시간 동안 댓글 없음 | `담당자가 배정된 뒤 업무 시간 5시간이 지났는데 아직 기록이 없어요.` |
  | `promise_overdue` | AI가 기록에서 읽은 날짜 있는 약속이 지났고 그 뒤 댓글 없음(시각이 없으면 18:00) | `12/16 18:00까지로 한 약속(원인 회신)이 지났는데 그 뒤 기록이 없어요.` |
  | `record_gap` | MSP 차례·판단 어려움은 1영업일, 고객 회신 대기·Oracle 대기는 2영업일 동안 댓글 없음 | `MSP가 할 차례인데 1영업일째 기록이 없어요.` |
  | `done_candidate` | AI가 조치 완료로 판단했는데 이슈가 열려 있음 | `조치가 끝난 것으로 보여 완료 처리해도 될 것 같아요.` |

- **태그 대상:** 고객사마다 `alert_route`에 한 번 정해 둔 정 담당과 부 담당입니다. 답글 맨 위에 `@정담당, @부담당` 한 줄을 달고, 그 아래에 제목을 쓰고, 이슈마다 `이슈 키: 제목` 한 줄(이슈 키는 링크), 그 아래 넓은 공백(em space) 한 칸 들여쓴 `💬 “사유 문장”`과, AI 판단이 최신이면 `👉🏻 다음 조치: …` 줄을 씁니다. 이슈 목록은 아침 브리핑과 같은 Slack rich_text 블록으로 보내고, 이슈 사이에 폭 없는 공백 한 글자 줄을 넣어 한 줄 띄웁니다. mrkdwn의 빈 줄은 Slack이 좁게 줄입니다. (2026-12-17 전에는 이슈 키가 굵었고 줄 앞이 `↳`였으며, 같은 날 불릿 방식을 시험한 뒤 바꿨습니다.) 담당을 정하지 않았으면 답글을 채널에도 표시합니다.
- 조건마다 이슈·규칙·기준(생성, 지정, 마지막 댓글, 약속 기한)별로 한 번만 보냅니다. 새 댓글이나 새 지정은 새 기준입니다.
- 아침 브리핑도 바뀝니다. 스레드 답글을 달 수 있게 Slack 메시지 ID를 저장하고, 기한이 지난 약속에 `약속일 경과` 배지를 붙입니다.
- AI는 제안만 합니다. Jira에는 아무것도 쓰지 않습니다. 실제 고객 이슈는 PR-04 승인 대상입니다.

### 시작 전에

- [Phase 5D](phase-5d.md#한국어)가 Publish되어 `ai_enabled = true`로 AI 브리핑이 나가고 있어야 합니다.
- n8n과 `<PILOT_DIR>`의 VM 셸을 엽니다.
- 원본: [`0004_daytime_checks.sql`](../../db/migrations/0004_daytime_checks.sql). 아침 워크플로 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js). 확인 워크플로 [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js), [`code-check-record-sql.js`](../../workflows/opsflow-followup-checkpoint/code-check-record-sql.js).

> **참고** `<PILOT_DIR>`: 파일럿 Compose 프로젝트 폴더([Phase 3, 3.1단계](phase-3.md#31-원본-compose-프로젝트-확인)).

### 워크플로 한눈에 보기

`Schedule - 평일 14시` → `Postgres - 알림 설정 읽기` → `If - 확인 켜짐` → `Jira - 후보 검색` → `Postgres - AI 분석 캐시 읽기` → `Code - AI 분석 대상 고르기` → `If - AI 분석할 이슈 있음`

- true → `Jira - 최근 댓글 조회` → `Code - AI 요청 구성` → `OCI GenAI - 이슈 분석` → `Code - AI 결과 정리` → `Postgres - AI 분석 저장` → `Code - 확인 대상 계산`
- false → `Code - 확인 대상 계산`
- 이어서 `If - 보낼 메시지 있음` → `Slack - 확인 답글 전송` → `Code - 확인 기록 SQL 구성` → `Postgres - 확인 기록 저장`

확인 워크플로는 아침 워크플로의 복사본입니다. AI 노드와 이름이 같아서 같은 코드 파일을 함께 씁니다. 댓글 수와 마지막 댓글 시각은 AI 분석에서 읽으므로, 새 댓글이 달린 이슈는 5D처럼 먼저 다시 분석합니다.

### 단계

#### 5E.1 테이블과 스위치 추가

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 클론을 갱신하고 마이그레이션 0004를 적용합니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0004_daytime_checks.sql
  ```

- **성공 시:** `BEGIN`, `ALTER TABLE` 여러 줄, `CREATE INDEX`, `CREATE TABLE` 두 줄, `TRUNCATE TABLE`, `COMMIT`. `check_enabled`는 `false`입니다. 마이그레이션이 `ai_issue_insight`를 비우므로 다음 브리핑이 새 프롬프트로 최대 30건을 다시 분석합니다.
- **실패 시 확인:** `column "check_enabled" ... already exists`: 이미 적용했습니다. `constraint "alert_sent_rule_check" ... does not exist`: `\d alert_sent`로 제약 이름을 확인해 알려 주고 아무것도 바꾸지 마세요.
- **근거:** 기록(2026-12-17 파일럿에서 `COMMIT`).

#### 5E.2 아침 브리핑 갱신

- **화면:** n8n → `opsflow-followup-alert`.
- **할 일:**
  1. `Postgres - AI 분석 캐시 읽기` → **Query**:

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action, comment_count, last_comment_at, promise_text, promise_due FROM ai_issue_insight;
     ```

  2. 각 Code 노드에서 전체 선택 후 최신 파일을 붙여 넣습니다. `Code - AI 요청 구성` ← [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)(약속과 댓글 정보 추가), `Code - AI 결과 정리` ← [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), `Code - 알림 대상 계산` ← [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), `Code - 기록 SQL 구성` ← [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js)(메시지 ID 저장).
  3. **Execute workflow** 후 저장합니다.
  4. VM 셸에서:

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "SELECT day, customer_option_id, ts FROM alert_message ORDER BY created_at DESC LIMIT 3;" -c "SELECT issue_key, comment_count, last_comment_at, promise_due FROM ai_issue_insight LIMIT 5;"
     ```

  5. **Publish Timeline**에서 직전 버전을 확인하고 **Version name** `v1.2.0 - 약속일 표시·브리핑 메시지 ID 저장`, **Describe changes** `AI 분석 캐시 읽기 쿼리 확장, AI 요청 구성·결과 정리에 약속·댓글 정보 추가, 알림 대상 계산에 약속일 경과 배지, 기록 SQL 구성에 alert_message 저장`으로 Publish합니다.
- **성공 시:** 브리핑 모양은 그대로입니다. `alert_message`에 경로가 있는 고객사마다 오늘 날짜 줄이 있고 `ts`는 `1765843200.123450` 같은 모양입니다. `ai_issue_insight`의 `comment_count`가 채워져 있습니다.
- **실패 시 확인:** `alert_message` 줄이 없음: `Slack - 알림 전송` 출력에 `ts`가 있는지, `Postgres - 발송 기록 저장`의 `message_rows`를 봅니다. `comment_count`가 비어 있음: 이 단계 전에 분석된 줄입니다. 이슈가 바뀌면 채워지고, 바로 채우려면 `TRUNCATE ai_issue_insight;` 후 다시 실행합니다.
- **근거:** 기록(2026-12-17 오늘 `alert_message` 줄 저장, `comment_count` 채워짐, 이슈 본문의 약속을 `약속일 경과`로 표시).

#### 5E.3 고객사별 정·부 담당 정하기

- **화면:** Slack, 이어서 VM 셸.
- **할 일:**
  1. Slack에서 정 담당 이름 클릭 → **전체 프로필 보기** → **⋮** → **멤버 ID 복사**. 부 담당도 같은 방법으로 복사합니다.
  2. `psql`을 열고 경로를 확인한 뒤 고객사마다 두 사람을 넣습니다.

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
     ```

     ```sql
     SELECT customer_option_id, customer_name, owner_slack_user, backup_slack_user FROM alert_route;
     UPDATE alert_route SET owner_slack_user = '<OWNER_SLACK_MEMBER_ID>', backup_slack_user = '<BACKUP_SLACK_MEMBER_ID>', updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
     ```

- **성공 시:** 고객사마다 `UPDATE 1`, `SELECT`에 두 ID가 보입니다.
- **실패 시 확인:** `violates check constraint`: Slack 멤버 ID는 `U`나 `W`로 시작하고 대문자와 숫자만 있습니다. 채널 ID(`C…`)는 넣을 수 없습니다. 부 담당이 없는 고객사는 `UPDATE`에서 `backup_slack_user`를 빼세요.
- **근거:** 기록(2026-12-17 고객사 하나, 시험용으로 정·부 담당 모두 운영자 본인).

> **참고**
> - `<OWNER_SLACK_MEMBER_ID>`, `<BACKUP_SLACK_MEMBER_ID>`: 고객사 정 담당과 부 담당의 Slack 프로필 → **⋮** → **멤버 ID 복사**.
> - `<CUSTOMER_OPTION_ID>`: 위 `SELECT`의 `customer_option_id`.
> 이 값들은 DB에만 두고 저장소에 넣지 않습니다.

#### 5E.4 워크플로 복제와 예약

- **화면:** n8n → **Overview**.
- **할 일:**
  1. `opsflow-followup-alert`의 **⋯** → **Duplicate**, 이름 `opsflow-followup-checkpoint`.
  2. 복사본에서 `Schedule - 평일 9시`를 `Schedule - 평일 14시`으로 바꾸고 **Cron Expression** `0 14 * * 1-5`.
  3. **⋯** → **Settings** → **Timezone** `Asia/Seoul` → **Save**.
- **성공 시:** 복사본이 저장되고 Publish되지 않은 상태이며, 예약에 새 식이 보입니다.
- **실패 시 확인:** 목록 메뉴에 **Duplicate**가 없으면 워크플로를 연 뒤 편집 화면의 **⋯** → **Duplicate**.
- **근거:** 기록(2026-12-17).

#### 5E.5 확인 설정 읽기

- **할 일:**
  1. `Postgres - 알림 설정 읽기` → **Query**(고정 텍스트):

     ```sql
     SELECT s.check_enabled, s.ai_enabled, s.jira_site_url,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id, 'owner', owner_slack_user, 'backup', backup_slack_user)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(customer_option_id, json_build_object('channel_id', channel_id, 'ts', ts)) FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '{}'::json) AS briefings,
       COALESCE((SELECT json_agg(DISTINCT issue_key || '|' || rule || '|' || basis) FROM alert_sent WHERE rule IN ('unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate') AND sent_at > now() - interval '180 days'), '[]'::json) AS sent
     FROM alert_setting s WHERE s.id = 1;
     ```

  2. `If - 알림 켜짐`을 `If - 확인 켜짐`으로 바꾸고 조건을 `{{ $json.check_enabled }}` → **Boolean** → *is true*로 합니다.
- **성공 시:** **Execute step**에 `check_enabled: false`, 5E.3에서 넣은 `owner`·`backup`이 든 `routes`, 오늘 메시지가 든 `briefings`가 보입니다.
- **실패 시 확인:** `column s.check_enabled does not exist`: 5E.1을 실행합니다.
- **근거:** 기록(2026-12-17).

#### 5E.6 지정 이력 읽기

- **화면:** `Jira - 후보 검색`.
- **할 일:** JSON 본문에서 `expand`만 바꿉니다.

  ```json
  "expand": "names,changelog",
  ```

- **성공 시:** 출력의 이슈마다 `changelog.histories`가 있고, 담당자 변경은 `items`에 `field: "assignee"`로 보입니다.
- **실패 시 확인:** JSON 오류: 쉼표와 일반 ASCII 따옴표를 확인합니다.
- **근거:** 기록(2026-12-17). Jira 검색은 이슈마다 최근 이력 일부(약 40개)만 돌려줍니다. 이력이 잘렸는데 그 안에 지정 기록이 없으면 그 이슈는 *첫 기록 없음*을 건너뛰고 `run.unknown`에 남깁니다.

#### 5E.7 메시지·기록 노드 바꾸기

- **할 일:**
  1. `Code - 알림 대상 계산`을 `Code - 확인 대상 계산`으로 바꾸고, 전체 선택 후 [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js)를 붙여 넣습니다.
  2. `If - 보낼 메시지 있음`은 그대로 둡니다.
  3. `Slack - 알림 전송`을 지우고, **true** 출력에 **HTTP Request**를 추가해 `Slack - 확인 답글 전송`으로 이름 짓습니다. **Method** `POST`, **URL** `https://slack.com/api/chat.postMessage`, **Authentication** *Predefined Credential Type* → **Credential Type** *Slack API* → `opsflow-followup-slack-bot`, **Send Body** 켜기, *JSON*, *Using JSON*, **Expression**으로 바꿔:

     ```text
     {{ JSON.stringify($json.slack_body) }}
     ```

     **Settings** → **On Error** → *Continue*.
  4. `Code - 기록 SQL 구성`을 `Code - 확인 기록 SQL 구성`으로 바꾸고, 전체 선택 후 [`code-check-record-sql.js`](../../workflows/opsflow-followup-checkpoint/code-check-record-sql.js)를 붙여 넣습니다. `Slack - 확인 답글 전송`을 여기에 연결하고, `If - 보낼 메시지 있음`의 **false** 출력 연결은 그대로 둡니다.
  5. `Postgres - 발송 기록 저장`을 `Postgres - 확인 기록 저장`으로 바꿉니다. **Query** `{{ $json.sql }}`는 그대로입니다.
- **성공 시:** 캔버스가 *워크플로 한눈에 보기*와 같습니다.
- **실패 시 확인:** Credential Type 목록에 *Slack API*가 없으면 *Generic Credential Type* → *Header Auth*로 새 자격 증명 `Authorization: Bearer <SLACK_BOT_TOKEN>`을 만듭니다. 토큰은 `opsflow-followup-slack-bot`의 값을 씁니다.
- **근거:** 재구성. Slack 노드의 *Message Timestamp to Reply To* 칸은 숫자형이라 메시지 ID 끝의 0이 빠질 수 있어 HTTP 호출을 씁니다.

> **참고** `<SLACK_BOT_TOKEN>`: n8n 자격 증명 `opsflow-followup-slack-bot`에 저장된 봇 토큰(`xoxb-…`, [Phase 5B](phase-5b.md#한국어)). 노드 칸이나 저장소에 붙여 넣지 마세요.

#### 5E.8 켜고 가상 이슈로 시험

- **화면:** VM 셸, Jira 테스트 스페이스, n8n.
- **할 일:**
  1. 켭니다.

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET check_enabled = true, updated_at = now();"
     ```

  2. 약속 시험: 가상 A고객사 이슈 하나에 지금부터 10분쯤 뒤 시각으로 댓글을 답니다.

     ```text
     고객에게 오늘 <HH:MM>까지 원인 분석 결과를 회신하기로 함
     ```

  3. 그 시각이 지나면 `opsflow-followup-checkpoint`에서 **Execute workflow**. Jira를 바꾸지 않고 한 번 더 **Execute workflow**.
- **성공 시:**
  - 첫 실행: 오늘 브리핑 스레드에 답글 하나. 맨 위에 `@정담당, @부담당` 한 줄, 이어서 `*<HH:MM> 방치 이슈 확인* · n건`, 그 아래 이슈마다 `OPS-n: 제목`, 그 아래 들여쓴 `💬 “MSP가 할 차례인데 1영업일째 기록이 없어요.”`, `👉🏻 다음 조치: MSP가 …` 같은 줄이 있고 이슈 사이는 한 줄 띄워져 있습니다. 첫 실행에는 기존 가상 이슈(미배정, 기록 공백, 완료 처리 가능)도 최대 10건 나오고, 나머지는 다음 영업일에 나옵니다. 고객사에 담당을 정하지 않았으면 답글이 채널에도 보입니다.
  - 두 번째 실행: Slack 메시지 없음. `Code - 확인 대상 계산`이 `skip: true, reason: "nothing_new"`를 돌려줍니다(첫 실행에 못 보낸 줄이 있으면 그 줄만 보냄).
  - 최신 `alert_run.detail`에 `kind: "checkpoint"`가 있습니다.
- **실패 시 확인:**
  - 스레드 답글이 아니라 채널 메시지로 옴: 오늘 `alert_message` 줄이 없습니다. 아침 워크플로를 한 번 실행합니다(5E.2).
  - `failed`에 `not_in_channel`이나 `invalid_auth`: Phase 5B처럼 봇 초대나 자격 증명을 확인합니다.
  - 약속이 안 나옴: `Code - AI 결과 정리` → `fresh`에서 `promise_due`를 봅니다. null이면 댓글 문구를 프롬프트 조정용으로 적어 둡니다.
  - `run.unknown`에 `no_current_ai_judgement`가 많음: AI 분석이 실패했거나 바뀐 이슈가 30건을 넘었습니다. 다음 분석 뒤에 확인합니다.
- **근거:** 기록(2026-12-17 브리핑 스레드에 담당 멘션과 이슈 7건(미배정, 첫 기록 없음, 완료 처리 가능 포함)이 든 답글 하나. 약속일 시험은 아침 브리핑이 이미 그 약속을 기록해 건너뜀). 새 것이 없는 두 번째 실행은 아직 확인하지 않음.

#### 5E.9 Publish

- **할 일:** **Version name** `v1.0.0 - 업무 중 확인 최초 배포`, **Describe changes** `아침 브리핑 워크플로를 복제해 평일 14시 예약, 확인 설정 읽기, 변경 이력 검색, 확인 대상 계산, Slack 스레드 답글 전송, 확인 기록 노드 구성`으로 **Publish**합니다.
- **성공 시:** Publish Timeline에 `v1.0.0`이 보이고, 다음 영업일 14:00(KST)에 **Executions**에 예약 실행이 보입니다.
- **실패 시 확인:** 실행이 없으면 워크플로 시간대와, 저장만 하지 않고 Publish했는지 확인합니다.
- **근거:** 기록(2026-12-17 00:23 KST). 이어서 01:16에 PR 42~45 표시 변경으로 `v1.0.1 - 답글 표시 정리(💬 사유·👉🏻 다음 조치)`. 첫 정기 실행(14:00 KST)은 아직 확인하지 않음.

#### 5E.10 사람 이름 가리기 (v1.0.2)

확인 워크플로는 아침 워크플로를 복제해 만들어서 `Code - AI 요청 구성`이 따로 있습니다. [Phase 5D의 5D.12](phase-5d.md#5d12-사람-이름-가리기-v122)와 같은 변경을 넣습니다. Jira에서 멘션한 사람과 글자로 적힌 그 사람의 이름을 `@MSP담당1`, `@MSP담당2`로 바꿔 GenAI에 보냅니다.

- **화면:** *n8n 편집기 → `opsflow-followup-checkpoint`*.
- **할 일:**
  1. `Code - AI 요청 구성`을 열고 전체 선택 후 현재 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)(아침 워크플로와 같은 파일)를 붙여 넣습니다.
  2. 14:00 전에 확인하려면 경로가 있는 테스트 이슈에 5D.12 같은 가상 댓글을 하나 더 달고, `Code - AI 요청 구성`을 연 채로 **Execute step**을 누릅니다. 앞 노드까지만 실행되고 Slack으로는 보내지 않습니다.
  3. **Publish Timeline**에서 마지막이 `v1.0.1`인지 확인하고, **Version name** `v1.0.2 - GenAI 입력의 사람 이름을 역할 표시로`, **Describe changes** `Code - AI 요청 구성: 멘션과 멘션된 이름을 @MSP담당N으로 바꾸고, 프롬프트에 표시를 조치 문구에 쓰지 않도록 추가`로 **Publish**합니다.
- **성공 시:** 단계 출력에서 팀원을 멘션하거나 이름을 적은 곳이 `@MSP담당1`로 보이고, 그 항목 어디에도 이름이 없습니다. Timeline에 `v1.0.2`가 보이고, 다음 14:00 답글의 `👉🏻 다음 조치` 줄에 `@MSP담당` 표시가 없습니다.
- **실패 시 확인:** [5D.12](phase-5d.md#5d12-사람-이름-가리기-v122)를 봅니다.
- **근거:** 재구성.

#### 5E.11 고객의 요청과 고객 회신 대기 구분

확인 워크플로에는 두 Code 노드가 따로 있습니다. [Phase 5D의 5D.14](phase-5d.md#5d14-고객의-요청과-고객-회신-대기-구분)를 통과한 뒤 같은 변경을 넣습니다.

- **화면:** *n8n 편집기 → `opsflow-followup-checkpoint`*.
- **할 일:**
  1. `Code - AI 요청 구성`을 열고 전체 선택 후 현재 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)를 붙여 넣습니다.
  2. `Code - AI 결과 정리`를 열고 전체 선택 후 현재 [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를 붙여 넣은 다음 **Execute step**을 누릅니다. Slack 전송과 DB 저장은 하지 않습니다.
  3. `Jira - 최근 댓글 조회`를 열고 **URL** 맨 끝의 `maxResults=10`만 `maxResults=50`으로 바꿉니다.
  4. **Publish Timeline**에서 직전 버전을 확인하고 **Publish**합니다. **Version name**은 `vX.Y.(Z+1) - 고객 회신 대기 오분류 수정`, **Describe changes**는 `Code - AI 요청 구성: 옮겨 적은 고객 말과 가장 나중의 요청 구분 규칙 추가 / Code - AI 결과 정리: 차례 점검 추가 / Jira - 최근 댓글 조회: 50개`.
- **성공 시:** 이번 실행에서 분석한 이슈의 `fresh`에 `last_request`가 있고 `failed`가 비어 있습니다. 이번에 분석할 이슈가 없으면 AI 노드가 실행되지 않아 여기서 확인할 것이 없습니다.
- **실패 시 확인:** [5D.14](phase-5d.md#5d14-고객의-요청과-고객-회신-대기-구분)를 봅니다.
- **근거:** 재구성.

#### 5E.12 예정일을 기다리는 이슈는 예정일로 확인

2026-12-22 추가(AI-21). 작업 날짜가 정해진 이슈(예: 일요일 패치)는 그날까지 새 댓글이 없는 것이 보통인데, *기록 공백*이 방치된 이슈로 알렸습니다. 이제 앞으로의 날짜(작업 날짜나 약속)가 있는 이슈는 `기록이 없어요` 대신 날짜와 함께 `예정일 대기 중이에요`로 안내합니다. 대기 중 안내는 *기록 공백*과 같은 1~2영업일 기준으로, 마지막 댓글마다 한 번 보냅니다. 예정일 3영업일 전과 직전 영업일에 한 번씩 미리 알리고, 날짜가 지났는데 새 댓글이 없으면 *약속일 경과*로 알립니다. 아침 브리핑은 지금처럼 열린 이슈를 모두 보냅니다. 미리 알림은 `record_gap`에 기준 `planned3:<날짜>`, `planned:<날짜>`(대기 중 안내는 `waiting:<날짜>|<마지막 댓글>`)로, 날짜는 이미 있는 `promise_due`에 저장하므로 마이그레이션은 없습니다.

- **화면:** *n8n 편집기 → `opsflow-followup-alert`*, 이어서 *`opsflow-followup-checkpoint`*.
- **할 일:**
  1. `opsflow-followup-alert`에서 `Code - AI 결과 정리`를 열고 전체 선택 후 현재 [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를 붙여 넣습니다.
  2. `Postgres - AI 분석 저장`을 열고 노드 안의 **Execute step**을 눌러 오늘 저장된 판단에 날짜를 넣습니다. 캔버스 아래의 **Execute workflow**는 연결된 모든 Slack 채널에 발송하므로 쓰지 않습니다.
  3. **Publish**합니다. **Version name**은 `vX.Y.(Z+1) - 작업 예정일 저장`, **Describe changes**는 `Code - AI 결과 정리: 작업 날짜를 예정일로 저장`.
  4. `opsflow-followup-checkpoint`에서 `Code - AI 결과 정리`에 같은 [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를, `Code - 확인 대상 계산`에 현재 [`code-check-targets.js`](../../workflows/opsflow-followup-checkpoint/code-check-targets.js)를 붙여 넣습니다.
  5. `Code - 확인 대상 계산` 안의 **Execute step**을 누릅니다. Slack으로는 보내지 않습니다.
  6. **Publish**합니다. **Version name**은 `vX.Y.(Z+1) - 예정일 대기 중 안내 추가`, **Describe changes**는 `Code - AI 결과 정리: 작업 날짜를 예정일로 저장 / Code - 확인 대상 계산: 예정일 대기 중 안내, 3영업일 전과 직전 영업일에 미리 알림`.
- **성공 시:** 2번에서 `saved`가 분석한 이슈 수와 같습니다. 5번에서 예정일이 다음 영업일인 이슈에는 `예정…이 다가왔어요`가 있고, 예정일이 더 남은 이슈에는 `예정일 대기 중이에요`가 있거나 아직 줄이 없고, `기록이 없어요`는 없습니다.
- **실패 시 확인:** 예정일이 더 남은 이슈에 `기록이 없어요`가 나오면 `Code - AI 결과 정리` 출력의 `promise_due`가 비어 있는 것입니다. AI가 날짜를 읽지 못했으니 댓글에 날짜가 적혀 있는지 확인합니다.
- **근거:** 일부 기록(2026-12-22). Node와 가상 이슈로 로컬 확인했습니다. 운영 n8n의 5번에서 두 건이 나왔습니다. 당일 예정인 이슈는 `오늘 예정…이 다가왔어요`, 3영업일 앞인 이슈는 `예정일 대기 중이에요 … 3영업일 안으로 다가왔어요`였고, 예정일이 더 남은 이슈는 줄이 없었습니다. 같은 날 두 워크플로를 Publish했습니다(버전 이름은 기록 예정). 14:00 예약 실행, 두 번째 알림, 대기 중 안내는 확인이 남아 있습니다.

### 완료 확인

가상 데이터로 다섯 조건이 아침 브리핑 스레드에 알맞은 멘션과 함께 한 번씩 나오고, 두 번째 실행은 새로 보낼 것이 없으며, 아침 브리핑이 기한 지난 약속에 `약속일 경과`를 표시합니다.

### 참고

- **확인 끄기:** `UPDATE alert_setting SET check_enabled = false, updated_at = now();` 아침 브리핑에는 영향이 없습니다.
- **켠 뒤 첫 실행:** 이미 참인 조건이 모두 한 번씩 나갑니다(고객사마다 하루 10줄). 첫 답글을 살펴볼 수 있는 날 14:00 전에 켜세요.
- **AI가 필요함:** `ai_enabled = false`면 댓글 정보가 없어 *미배정*만 확인합니다.
- **공휴일:** `alert_holiday`에 있는 날은 확인하지 않고, 업무 시간 계산에서도 뺍니다. 성탄절과 신정을 등록했습니다(2026-12-22). 휴일이 끼면 5E.12의 미리 알림이 앞당겨집니다. 예정일이 2026-12-27(일)이면 23일(수)과 25일(금)이 아니라 22일(화)과 24일(목)에 알립니다.
- **기준값**(업무 시간 2, 4, 9, 18시간)과 10줄 제한은 `code-check-targets.js` 맨 위에 있습니다. 바꾸면 `Z` 버전을 올립니다.

---

**References / 참고 문서**

- [Slack: `chat.postMessage` (`thread_ts`, `reply_broadcast`)](https://docs.slack.dev/reference/methods/chat.postMessage)
- [Slack: Formatting text, mentions](https://docs.slack.dev/messaging/formatting-message-text)
- [Jira Cloud REST API v3: Issue search (`expand=changelog`)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Atlassian Community: changelog entries limited in JQL search](https://community.atlassian.com/forums/Jira-questions/Changlog-history-records-are-limited-to-40-records-only-with/qaq-p/3144974)
- [n8n: HTTP Request node (predefined credential type)](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [n8n source: Slack node *Reply to a Message* option](https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Slack/V2/MessageDescription.ts)
