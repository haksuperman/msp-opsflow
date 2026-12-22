# Phase 5D guide: AI morning briefing

[English](#phase-5d-guide-ai-morning-briefing) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-16):** built. Steps 5D.1 to 5D.10 ran in n8n with synthetic data, and the Slack message format was revised with the owner in several rounds the same night (see the [rollout plan, Phase 5D](../oci-rollout-plan.md#phase-5d-ai-morning-briefing)). Not yet verified: the blank line between issues (last change), a clean second run with no GenAI call, and judgement quality beyond the three test comments. Step 5D.11 (Publish) done on 2026-12-16 as `v1.1.0`; later publishes on 2026-12-17 are `v1.2.0` (00:03, step 5E.2) and the display fix at 01:16, mistakenly named `v1.2.0` and counted as v1.2.1. Step 5D.12 (people names as role labels, `v1.2.2`) is written and checked locally, not yet in n8n.
- **Change (2026-12-20):** step 5D.13 makes the AI analyse every open issue each morning (up to 60); stored judgements are no longer reused. Verified locally; not yet on the pilot.
- **Change (2026-12-22):** step 5D.14 separates a customer's request from a wait for the customer. Partly verified in n8n and published on 2026-12-22. Step 5D.15 stops counting issues that wait for a set date as neglected (checked locally).
- **What it adds:** the existing `opsflow-followup-alert` workflow reads every open request of each routed customer, asks OCI Generative AI for a one-line status, whose turn it is and the next action, and groups the morning briefing by turn. The two Phase 5B rules stay as markers on each line. Requirements AI-01 to AI-06 in [2A](../requirements.md#2a-ai-briefing-and-signals).
- **Not in this phase:** the daytime checks of [Phase 5E](phase-5e.md) (unassigned, no first record, record gap, promise overdue, can close) and the planned AI-08, AI-11 and AI-12.
- **Building from scratch after 2026-12-16:** the current code files also store promise and comment facts and the message ID, which need migration 0004. Run [Phase 5E step 5E.1](phase-5e.md#5e1-add-the-tables-and-switch) right after 5D.1, and in step 5D.4 use the query of [step 5E.2](phase-5e.md#5e2-update-the-morning-briefing).
- AI proposes only: nothing is written to Jira. Data is synthetic; real customer issues need PR-04 approval before `ai_enabled` is turned on for them.

## Before you start

- [Phase 5B](phase-5b.md) is complete and published: `opsflow-followup-alert` posts the weekday briefing.
- [Phase 4, step 4.4](phase-4.md#44-ask-oci-generative-ai-for-the-draft) works: you know the GenAI URL and credential of `OCI GenAI - 초안 생성`.
- Open the `opsflow-followup-alert` workflow and the VM shell in `<PILOT_DIR>`.
- Sources: [`0003_ai_briefing.sql`](../../db/migrations/0003_ai_briefing.sql), [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js), [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

> **Placeholder** `<PILOT_DIR>`: the folder of the pilot Compose project ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)).

## Workflow at a glance

`Schedule - 평일 9시` → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → **`Postgres - AI 분석 캐시 읽기`** → **`Code - AI 분석 대상 고르기`** → **`If - AI 분석할 이슈 있음`**

- true → **`Jira - 최근 댓글 조회`** → **`Code - AI 요청 구성`** → **`OCI GenAI - 이슈 분석`** → **`Code - AI 결과 정리`** → **`Postgres - AI 분석 저장`** → `Code - 알림 대상 계산`
- false → `Code - 알림 대상 계산`
- then, as in Phase 5B: `If - 보낼 메시지 있음` → `Slack - 알림 전송` → `Code - 기록 SQL 구성` → `Postgres - 발송 기록 저장`

New nodes are in bold. `Code - 알림 대상 계산` keeps its name so `Code - 기록 SQL 구성` still finds it.

## Steps

### 5D.1 Add the AI table and switch

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** update the clone, then apply migration 0003.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0003_ai_briefing.sql
  ```

- **Success:** `BEGIN`, `ALTER TABLE`, `CREATE TABLE`, `COMMIT`. `ai_enabled` is `false`, so the briefing does not change yet.
- **If it fails:** `column "ai_enabled" ... already exists`: the migration already ran; do not run it again. `relation "alert_setting" does not exist`: Phase 5B step 5B.4 was not done in this database.
- **Source:** Reconstructed (verified on a local PostgreSQL 16, not on the pilot).

### 5D.2 Read the switch

- **Where:** n8n → `opsflow-followup-alert` → `Postgres - 알림 설정 읽기`.
- **Do:** replace **Query** (fixed text) with the query below.
- **Paste:**

  ```sql
  SELECT s.enabled, s.ai_enabled, s.jira_site_url,
    COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
    COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
  FROM alert_setting s WHERE s.id = 1;
  ```

- **Success:** **Execute step** shows `ai_enabled: false` next to `enabled`.
- **If it fails:** `column s.ai_enabled does not exist`: run step 5D.1.
- **Source:** Reconstructed (the 5B query plus one column).

### 5D.3 Search every open request

- **Where:** `Jira - 후보 검색`.
- **Do:** in the JSON body change only the `jql` line; keep `fields`, `expand`, `maxResults` and the pagination option from [Phase 5B, step 5B.7](phase-5b.md#5b7-find-candidates-and-build-messages).
- **Paste:**

  ```json
  "jql": "project = <JIRA_PROJECT_KEY> AND statusCategory != Done ORDER BY updated ASC",
  ```

- **Success:** **Execute step** returns every open request, not only the two rules' hits. The rules are still computed in `Code - 알림 대상 계산`.
- **If it fails:** a JSON error: check the comma at the end of the line and that the quotes are plain ASCII quotes.
- **Source:** Reconstructed.

> **Placeholder** `<JIRA_PROJECT_KEY>`: the request test space key, as in [Phase 5B, step 5B.1](phase-5b.md#5b1-check-the-rules-in-jira-read-only).

### 5D.4 Read stored judgements

- **Do:**
  1. Remove the connection from `Jira - 후보 검색` to `Code - 알림 대상 계산`.
  2. After `Jira - 후보 검색` add **Postgres** → *Execute a SQL query*, named `Postgres - AI 분석 캐시 읽기`, credential `opsflow-postgres`, **Query** (fixed text):

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action FROM ai_issue_insight;
     ```

  3. **Settings:** **Always Output Data** on (an empty table must not stop the run), **Execute Once** on (the search returns one item per page).
- **Success:** **Execute step** returns one empty item the first time.
- **If it fails:** `relation "ai_issue_insight" does not exist`: run step 5D.1.
- **Source:** Reconstructed.

> **Note** `opsflow-postgres` is the same Postgres credential as `Postgres - 알림 설정 읽기` ([Phase 5B, step 5B.6](phase-5b.md#5b6-check-delivery-to-the-routed-channel)).

### 5D.5 Choose issues to analyse

- **Do:**
  1. Add **Code**, named `Code - AI 분석 대상 고르기`, *Run Once for All Items*, JavaScript. Paste [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js).
  2. Add **If**, named `If - AI 분석할 이슈 있음`: value (Expression) `{{ $json.issue_key }}`, **String** → *is not empty*.
  3. Connect the **false** output to `Code - 알림 대상 계산`.
- **Success:** with `ai_enabled = false` the Code node returns `{ "skip_ai": true, "reason": "ai_disabled" }` and the item goes to **false**.
- **If it fails:** "고객사 필드를 찾지 못했습니다": the search body lost `"expand": "names"`.
- **Source:** Reconstructed (code verified locally).

### 5D.6 Fetch the latest comments

- **Do:** on the **true** output add **HTTP Request**, named `Jira - 최근 댓글 조회`: **Method** `GET`; **URL** (Expression):

  ```text
  <JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=50
  ```

  **Authentication**: the same credential as `Jira - 후보 검색` (`opsflow-jira-bot-work`). **Settings** → **On Error** → *Continue (using error output)* is **not** used; choose *Continue* so a failed call stays in the same output and order.
- **Success:** one item per issue with `comments` (newest first) and `total`.
- **If it fails:** 401 "scope does not match": the token needs the classic `read:jira-work` scope, or the granular comment scopes listed in the Jira reference below. A 404 for one issue: the issue was deleted after the search; it is analysed without comments and not stored.
- **Source:** Reconstructed from the Jira REST reference; `orderBy=-created` is the documented way to get the newest comments first.

> **Placeholder** `<JIRA_API_BASE>` and credential `opsflow-jira-bot-work`: see [Phase 5B, step 5B.7](phase-5b.md#5b7-find-candidates-and-build-messages). In the URL field type the real base in place of `<JIRA_API_BASE>` and keep `{{ $json.issue_key }}` as it is.

### 5D.7 Ask OCI Generative AI

- **Do:**
  1. Add **Code**, named `Code - AI 요청 구성`, *Run Once for All Items*, JavaScript. Paste [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js).
  2. Add **HTTP Request**, named `OCI GenAI - 이슈 분석`: **Method** `POST`; **URL** `<OCI_GENAI_CHAT_URL>`; **Authentication** `opsflow-genai-api-key`; **Send Body** on, *JSON*, *Using JSON*, switched to **Expression**:

     ```text
     {{ JSON.stringify($json.genai_body) }}
     ```

  3. **Add option** → **Batching**: **Items per Batch** `5`, **Batch Interval (ms)** `1000`. **Add option** → **Timeout** `60000`.
  4. **Settings** → **On Error** → *Continue*.
- **Success:** one item per issue with `choices[0].message.content` holding a JSON object with `status_line`, `turn`, `next_action`, `evidence`.
- **If it fails:** a 401 or 404 points to the URL or credential; copy both from `OCI GenAI - 초안 생성`. 429: lower **Items per Batch** or raise the interval.
- **Source:** Reconstructed (same model and request shape as Phase 4).

> **Placeholder** `<OCI_GENAI_CHAT_URL>` and credential `opsflow-genai-api-key`: the **URL** and **Authentication**/**Credential** fields of `OCI GenAI - 초안 생성` in `opsflow-intake-draft-api` ([Phase 4, step 4.4](phase-4.md#44-ask-oci-generative-ai-for-the-draft)).

### 5D.8 Check and store the answers

- **Do:**
  1. Add **Code**, named `Code - AI 결과 정리`, *Run Once for All Items*, JavaScript. Paste [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js).
  2. Add **Postgres** → *Execute a SQL query*, named `Postgres - AI 분석 저장`, credential `opsflow-postgres`, **Query** (Expression) `{{ $json.sql }}`. **Settings:** **Always Output Data** on, **On Error** *Continue*.
  3. Connect it to `Code - 알림 대상 계산`.
- **Success:** the Code node returns one item with `fresh` (judgements), `failed` and `sql`; the Postgres node returns `saved` equal to the number of `fresh` items whose comments were read.
- **If it fails:** an item in `failed` with "AI 응답을 JSON으로 읽지 못했습니다": open `OCI GenAI - 이슈 분석` and read that item's `content`. A save error does not stop the briefing; check **Executions**.
- **Source:** Reconstructed (code and SQL verified locally).

### 5D.9 Replace the briefing code

- **Do:**
  1. Open `Code - 알림 대상 계산`, select all, and paste the new [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js).
  2. Open `Code - 기록 SQL 구성`, select all, and paste the new [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js) (it adds `detail.ai`).
  3. Open `Slack - 알림 전송` and switch it to Slack blocks so bullets render: **Message Type** `Blocks`; **Blocks** (Expression) `{{ $json.blocks_json }}`; **Notification Text** (Expression) `{{ $json.text }}`. Keep **Channel** and the other options.
  4. With `ai_enabled` still `false`, **Execute workflow**.
- **Success:** the routed channel gets a message with the header `A고객사 미처리 이슈 브리핑 · 2026-12-16(수)`, a line `담당자 미배정 n건 · 미업데이트 3영업일 경과 n건`, then the bold titles `🙋 [담당자 미배정] - n건` and `🕒 [미업데이트 3영업일 경과] - n건`, each followed by issue lines `이슈 키: 제목 [비고]` (no bullet; key not bold; flags shown as grey inline-code badges) with a blank line between issues. The new `alert_run` row has `detail.ai = {"enabled": false}`.
- **If it fails:** "Referenced node is unexecuted" or a missing node name: compare node names with the list in *Workflow at a glance*.
- **Source:** Reconstructed (AI-off output verified locally against the 5B format).

### 5D.10 Turn on AI and test with synthetic comments

- **Where:** Jira test space, then `psql` on the VM, then n8n.
- **Do:**
  1. In three synthetic A고객사 issues add one comment each:

     ```text
     고객에게 로그 수집 방법을 안내함. 고객이 로그를 보내 주면 분석 예정
     Oracle SR 등록함. Oracle 엔지니어 답변 대기 중
     고객 요청대로 포트 오픈 작업 완료. 고객이 접속 확인했다고 회신함
     ```

  2. Turn AI on:

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET ai_enabled = true, updated_at = now();"
     ```

  3. **Execute workflow**. Then **Execute workflow** again without changing Jira.
- **Success:**
  - First run: the briefing starts with `열린 이슈 N건 · …` and groups issues under the bold titles with an icon `🛠️ [MSP 차례] - n건`, `✅ [완료 처리 가능] - n건`, `⏳ [고객 회신 대기] - n건`, `🎫 [Oracle 대기] - n건`. Each issue is a plain line (no bullet) `이슈 키(링크): 제목 [미배정] [N영업일 경과]` (key not bold; flags shown as grey inline-code badges) followed by two one-level bullets `상황: …` and `조치: …`; a blank line separates the issues and the groups. `상황` is what the AI read from the record; `조치` is the follow-up that situation calls for, starting with who acts (for example `MSP가 API 등록 여부를 확인하고 결과 회신`). The header ends with the date, and the line under it shows only the counts; a grey AI notice is at the end. The three issues above should land in *고객 회신 대기*, *Oracle 대기* and *완료 처리 가능*.
  - Second run: every open issue is analysed again (from 5D.13 on, no judgement is reused), so the groups can differ slightly.
- **If it fails:** every line under `[AI 판단 없음]`: check `failed` in `Code - AI 결과 정리` and the `ai` object in the newest `alert_run.detail`. An issue in the wrong group: note it with its comment text for prompt tuning; do not paste real data.
- **Source:** Reconstructed. Record the result in the rollout plan.

### 5D.11 Publish

- **Do:** open **Publish** ▾ → **Publish Timeline** and check the previous version. **Publish** with **Version name** `v1.1.0 - AI 아침 브리핑 추가` (a new capability, so `Y` goes up; if `v1.1.0` is already in the timeline, use `v1.1.1 - 브리핑 가독성 개선`) and **Describe changes** `AI 분석 캐시 읽기·대상 고르기·최근 댓글 조회·GenAI 이슈 분석·결과 정리·저장 노드 추가, 후보 검색 JQL을 열린 이슈 전체로, 알림 대상 계산을 차례별 브리핑으로 교체, Slack - 알림 전송을 Blocks로`.
- **Success:** the Publish timeline shows `v1.1.0`; the next weekday 09:00 KST briefing is grouped by turn.
- **If it fails:** a 09:00 run without AI lines: check `ai_enabled` and the run's `If - AI 분석할 이슈 있음` output.
- **Source:** Reconstructed.

### 5D.12 Mask people names (v1.2.2)

Added 2026-12-17 (AI-05). People mentioned in Jira go to GenAI as `@MSP담당1`, `@MSP담당2` (the same person keeps the same label within an issue), and so do their names where they are typed as text. Names typed as text without ever being mentioned, such as a customer's name, cannot be recognised and still go through. The prompt also tells the model not to use these labels in `상황` and `조치`. Stored judgements stay valid; only issues analysed from now on use the labels, so nothing needs clearing.

- **Where:** Jira test space, then *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. In Jira, add a synthetic comment to one open test issue of the routed customer that mentions a teammate with `@` and also types the same name as plain text, for example the comment below. This changes the issue's `updated`, so the next run analyses it.
  2. In n8n, open `Code - AI 요청 구성`, select all and paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js).
  3. With that node open, select **Execute step**. n8n runs the nodes before it only; nothing is sent to Slack.
  4. Open **Publish** ▾ → **Publish Timeline** and check that the latest entry is the 01:16 `v1.2.0 - 브리핑 가독성 개선(…)` (counted as v1.2.1). **Publish** with **Version name** `v1.2.2 - GenAI 입력의 사람 이름을 역할 표시로` and **Describe changes** `Code - AI 요청 구성: 멘션과 멘션된 이름을 @MSP담당N으로 바꾸고, 프롬프트에 표시를 조치 문구에 쓰지 않도록 추가`.
- **Paste** (Jira comment, fixed text):

  ```text
  @<TEAMMATE> 로그 받으면 분석 부탁드립니다. <TEAMMATE>님 내일 오전 회신 예정
  ```

  > **Note:** `<TEAMMATE>` is a teammate in the Jira assignee group. In the comment editor type `@` and pick the person, then type the same display name as plain text after it.

- **Success:** in the step's output, `genai_body.messages[1].content` shows `@MSP담당1 로그 받으면 …` and `@MSP담당1님 내일 오전 …`, and the teammate's name does not appear anywhere in that item. The Publish timeline shows `v1.2.2`; the next 09:00 KST briefing's `상황`/`조치` lines contain no `@MSP담당` labels.
- **If it fails:** the name is still there: the node still has the old code (search the node for `maskNames`). No item for the issue: the comment did not change `updated` since the last stored judgement, or the issue's customer has no route; check `Code - AI 분석 대상 고르기`. A label shows up in Slack: send the issue key and the stored `next_action` so the prompt can be adjusted.
- **Source:** Reconstructed. The masking itself was checked locally with Node and synthetic comments; see the rollout plan.

### 5D.13 Analyse every open issue each morning (v1.3.0)

Added 2026-12-20 (owner decision): the AI judges every open issue again each morning; a judgement from an earlier run is never reused, even if the issue did not change. Before this, only issues whose Jira `updated` had changed were analysed (up to 30) and the rest kept the stored judgement. The new limit is 60 GenAI calls per morning; issues beyond that are listed under *AI 판단 없음* that day. `ai_issue_insight` is still written each run, because the 14:00 check ([Phase 5E](phase-5e.md)) reads today's judgement from it. The node `Postgres - AI 분석 캐시 읽기` stays in place; its output is no longer used.

- **Where:** *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. Open `Code - AI 분석 대상 고르기`, select all and paste the current [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js).
  2. Open `Code - 알림 대상 계산`, select all and paste the current [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js).
  3. Open `Code - AI 분석 대상 고르기` again and select **Execute step**. n8n runs the nodes before it only; nothing is sent to Slack.
  4. Open **Publish** ▾ → **Publish Timeline** and check the latest version (expected `v1.2.2`). **Publish** with **Version name** `v1.3.0 - AI 판단 매일 새로 하기` (if the latest is already `v1.3.x`, raise `Y` once more) and **Describe changes** `Code - AI 분석 대상 고르기·알림 대상 계산: 저장된 판단을 다시 쓰지 않고 매일 열린 이슈를 모두 분석(최대 60건)`.
- **Success:** step 3 returns one item per open issue of a connected customer, including issues that did not change since yesterday (with `ai_enabled = true`). The next 09:00 KST briefing has `상황`/`조치` lines for every issue up to 60.
- **If it fails:** only a few items: the node still has the old code (search the node for `cached`; the new code has no such word). `{ "skip_ai": true, "reason": "ai_disabled" }`: AI is off in `alert_setting`.
- **Source:** Verified locally with Node and synthetic issues (both Code files); not yet run on the pilot.

### 5D.14 Tell a customer's request from a wait for the customer

Added 2026-12-22 (AI-20). An issue whose last comment was a customer's message pasted by an engineer, ending with "please review and reply", was listed under *waiting for the customer*. The old prompt said that every comment is written by MSP engineers, so such a request could be read as MSP asking the customer. The prompt now separates who registered a comment from who is speaking, asks for the latest open request (`last_request`: from whom, to whom) before the turn, and marks the latest comment. In code, if the AI says that request is for MSP to answer but still returns *waiting for the customer* or *can close*, the turn becomes *MSP's turn* and the two lines are replaced. The model is unchanged.

The AI reads the whole record, not only the last comment: it first writes `flow`, one line per record with who asked whom and whether it was handled, and decides the turn from that. Up to 50 latest comments are read instead of ten.

Short comments with no subject are read as the engineer's own record: `고객 안내 완료 및 작업 일정 회신 대기` is *waiting for the customer*; `고객 안내 완료` alone depends on what the earlier records leave open (customer's answer: *waiting for the customer*; MSP work: *MSP's turn*; nothing: *can close*).

- **Where:** Jira test space, then *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. In Jira, add the two synthetic comments below, in this order, to one open test issue (issue 1) of a routed customer. On another open test issue (issue 2) add only: `A고객사에 점검 가능 시간 문의함. 답변 오면 일정 확정 예정`. On two more open test issues whose description is a simple question, add only `고객 안내 완료 및 작업 일정 회신 대기` (issue 3) and only `고객 안내 완료` (issue 4).
  2. In n8n, check that `Code - AI 분석 대상 고르기` has the code of step 5D.13 (searching the node for `cached` finds nothing); if not, paste [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js). Then open `Code - AI 요청 구성`, select all and paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js).
  3. Open `Code - AI 결과 정리`, select all and paste the current [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js).
  4. Open `Jira - 최근 댓글 조회` and in **URL** change only the end, `maxResults=10`, to `maxResults=50`. Then open `Code - AI 결과 정리` and select **Execute step**. n8n runs the nodes before it only (GenAI is called once per open issue); nothing is sent to Slack or saved.
     > **Note:** use **Execute step** inside the node. **Execute workflow** under the canvas runs everything and posts to every routed Slack channel.

  5. Repeat **Execute step** twice more, because the model's answer can vary between runs.
  6. Check the latest version in **Publish** ▾ → **Publish Timeline** and **Publish**: **Version name** `vX.Y.(Z+1) - 고객 회신 대기 오분류 수정` (the last number of the latest version plus one), **Describe changes** `Code - AI 요청 구성: 옮겨 적은 고객 말과 가장 나중의 요청 구분 규칙 추가 / Code - AI 결과 정리: 차례 점검 추가 / Jira - 최근 댓글 조회: 50개`.
- **Paste** (two Jira comments, fixed text):

  ```text
  댓글 1: 보관 범위를 전체로 볼지 일부만 볼지 고객에게 문의함

  댓글 2:
  [백업 보관 정책 문의 회신]
  일시: 2026-12-14 16:00 (KST)
  확인자: A고객사 담당자
  내용: 현재 백업 보관 정책이 어떻게 되어 있는지 확인이 필요합니다.
  내부적으로 검토 후 회신 부탁드립니다.
  ```

- **Success:** in all three runs `fresh` shows `turn: us` with `last_request.to: msp` for issue 1 and `turn: customer` for issues 2 and 3, `turn: done_candidate` for issue 4, and `failed` is empty. `flow` lists the records in order with who asked whom; for issue 1, comment 1 is MSP to the customer and handled, comment 2 is the customer to MSP. `turn_before_check` appears only where the code corrected the AI's answer.
- **If it fails:** the AI nodes did not run and every issue is under *AI 판단 없음*: `Code - AI 분석 대상 고르기` has the code from before 5D.13 (`reason: no_changes`). No `last_request` in the output: `Code - AI 결과 정리` still has the old code. Its `to` is always `unknown`: `Code - AI 요청 구성` still has the old code. Issue 1 is `customer`: open `Code - AI 요청 구성` and check in `genai_body.messages[1].content` that comment 2 ends the list and is marked `가장 최근 댓글`. An item in `failed`: read its `error`.
- **Source:** Recorded in part (2026-12-22): one **Execute step** on the operations n8n analysed all 10 open issues with `failed` empty, and the misjudged issue came out as `us`. Two issues with a work date still ahead were judged *can close* and `evidence` was mostly empty; the prompt and code were changed for that afterwards. In the same run a question MSP had asked the customer was read as the customer's; the turn was right, and the rule for who is speaking was refined afterwards. A second run with the date rule still judged the two dated issues *can close*, and one issue changed from *waiting for the customer* to *MSP's turn* between runs, so the request now sets `temperature` to 0 (the OCI default is 1), asks for `work_date` and reads dates in the answer in code. A third run with these changes judged all 10 as expected, `failed` empty: the misjudged issue `us` with the speakers read correctly, the two dated issues `us`, and the changed issue `customer`. A fourth run with the same code gave the same turn for all 10; only the wording differed. Published the same day (version name to be recorded). Still to do: the synthetic comments of sub-step 1.

### 5D.15 Do not count an issue waiting for its date as neglected

Added 2026-12-22 (AI-21). An issue whose work date is set (for example a patch on Sunday) has no new comment until that day, so the three-business-day rule marked it as neglected. Until the date the AI read (work date or promise), the briefing now shows `M/D 예정` instead of `N영업일 경과` and does not record the rule. When the date passes with no new comment, `약속일 경과` appears. The date is stored in the existing `promise_due`, so no migration is needed.

- **Where:** *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. Open `Code - AI 결과 정리`, select all and paste the current [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js).
  2. Open `Code - 알림 대상 계산`, select all and paste the current [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js).
  3. Select **Execute step** inside `Code - 알림 대상 계산`. Do not use **Execute workflow** under the canvas: it posts to every routed Slack channel. This step runs the nodes before it, so the judgements are also saved to `ai_issue_insight`.
  4. **Publish**: **Version name** `vX.Y.(Z+1) - 예정일까지 방치로 세지 않기`, **Describe changes** `Code - AI 결과 정리: 작업 날짜를 예정일로 저장 / Code - 알림 대상 계산: 예정일 전에는 경과 대신 M/D 예정 표시`.
- **Success:** in the output, `blocks_json` contains `예정` for an issue with a date still ahead, and that issue has no `영업일 경과`.
- **If it fails:** no `예정` anywhere: look at that issue in the `Code - AI 결과 정리` output. `promise_due` empty means the AI did not read a date; check that the date is written in a comment.
- **Source:** Reconstructed. Checked locally with Node and synthetic issues.

## Exit check

With `ai_enabled = true`, a manual run posts a briefing grouped by turn for the routed customer; every run analyses all open issues again (up to 60); with `ai_enabled = false` the Phase 5B briefing comes back unchanged.

## Notes

- **Turn AI off:** `UPDATE alert_setting SET ai_enabled = false, updated_at = now();` The rule-only briefing continues.
- **Re-analysis:** from 5D.13 every run analyses all open issues again (up to 60), so a prompt change takes effect the next morning without clearing anything. Issues beyond 60 are listed under *AI 판단 없음* that day.
- **Prompt changes** are a `Z` version bump (`v1.1.1 - …`) and go into `code-ai-request.js` in this repository first.
- **Readability update (2026-12-16):** to move a workflow built before this update to Slack blocks (a bold `[<group>] - n건` title and bullets per group), the "MSP 차례" label and AI phrases that pair the current situation with the follow-up (`상황:` and `조치:` lines), paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) into `Code - AI 요청 구성` and [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js) into `Code - 알림 대상 계산`, switch `Slack - 알림 전송` to blocks as in step 5D.9, run `TRUNCATE ai_issue_insight;` so every issue is re-analysed with the new prompt, run the workflow once and publish `v1.1.1 - 브리핑 가독성 개선` (or `v1.1.0` if v1.1.0 was not published yet).
- **Layout option:** `LAYOUT` at the top of `code-alert-targets.js` is `'list'` (default, the format above). `'table'` sends one Slack `table` block with a bold `[<group>] - n건` row per group. Slack accepts only one table block per message, so one table per group fails with `invalid_blocks` (seen on 2026-12-16).
- **Check a format change before merging:** paste the message's `blocks` JSON (the `blocks_json` output of `Code - 알림 대상 계산`, or a synthetic sample) into Slack's Block Kit Builder. A local HTML preview does not show how Slack trims leading line breaks.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-16):** 구현. 5D.1~5D.10을 가상 데이터로 n8n에서 실행했고, 같은 날 밤 소유자와 Slack 메시지 형식을 여러 차례 고쳤습니다([구축 계획 Phase 5D](../oci-rollout-plan.md#phase-5d-ai-아침-브리핑) 참고). 미검증: 이슈 사이 빈 줄(마지막 변경), GenAI를 부르지 않는 깨끗한 2회차 실행, 시험 댓글 세 건 밖의 판단 품질. 5D.11 Publish는 2026-12-16에 `v1.1.0`으로 마쳤습니다. 2026-12-17에는 `v1.2.0`(00:03, 5E.2)과 표시 수정(01:16)을 Publish했는데, 01:16 것은 `v1.2.0`으로 잘못 적어 v1.2.1로 봅니다. 5D.12(사람 이름을 역할 표시로, `v1.2.2`)는 작성하고 로컬 확인했으며 n8n 반영 전입니다.
- **변경 (2026-12-20):** 5D.13부터 AI가 매일 아침 열린 이슈를 모두 분석합니다(최대 60건). 저장된 판단을 다시 쓰지 않습니다. 로컬 확인, 파일럿 미반영.
- **변경 (2026-12-22):** 5D.14에서 고객의 요청과 고객 회신 대기를 구분합니다. 2026-12-22 n8n에서 일부 확인하고 Publish. 5D.15에서 예정일을 기다리는 이슈를 방치로 세지 않습니다(로컬 확인).
- **추가되는 것:** 기존 `opsflow-followup-alert` 워크플로가 경로가 있는 고객사의 열린 요청 전체를 읽고, OCI Generative AI에 지금 상황 한 줄·누구 차례인지·다음 조치를 물어 아침 브리핑을 차례별로 묶습니다. Phase 5B의 두 규칙은 줄의 표시로 남습니다. 요구사항은 [2A](../requirements.md#2a-ai-브리핑과-신호-알림)의 AI-01~06입니다.
- **이 Phase에 없는 것:** [Phase 5E](phase-5e.md#한국어)의 업무 중 확인 알림(미배정, 첫 기록 없음, 기록 공백, 약속일 경과, 완료 처리 가능)과 예정 항목 AI-08·11·12.
- **2026-12-16 이후 처음부터 구축할 때:** 현재 코드 파일은 약속·댓글 정보와 메시지 ID도 저장하므로 마이그레이션 0004가 필요합니다. 5D.1 바로 뒤에 [Phase 5E의 5E.1](phase-5e.md#5e1-테이블과-스위치-추가)을 실행하고, 5D.4에서는 [5E.2](phase-5e.md#5e2-아침-브리핑-갱신)의 쿼리를 씁니다.
- AI는 제안만 하고 Jira에는 아무것도 쓰지 않습니다. 데이터는 가상이며, 실제 고객 이슈에 `ai_enabled`를 켜려면 PR-04 승인이 먼저입니다.

### 시작 전에

- [Phase 5B](phase-5b.md#한국어)를 마치고 Publish해 `opsflow-followup-alert`가 평일 브리핑을 보냅니다.
- [Phase 4의 4.4](phase-4.md#44-oci-generative-ai로-초안-만들기)가 동작해 `OCI GenAI - 초안 생성`의 GenAI 주소와 자격 증명을 압니다.
- `opsflow-followup-alert` 워크플로와 `<PILOT_DIR>`의 VM 셸을 열어 둡니다.
- 소스: [`0003_ai_briefing.sql`](../../db/migrations/0003_ai_briefing.sql), [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js), [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

> **자리표시자** `<PILOT_DIR>`: 파일럿 Compose 프로젝트 폴더([Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)).

### 워크플로 한눈에 보기

`Schedule - 평일 9시` → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → **`Postgres - AI 분석 캐시 읽기`** → **`Code - AI 분석 대상 고르기`** → **`If - AI 분석할 이슈 있음`**

- true → **`Jira - 최근 댓글 조회`** → **`Code - AI 요청 구성`** → **`OCI GenAI - 이슈 분석`** → **`Code - AI 결과 정리`** → **`Postgres - AI 분석 저장`** → `Code - 알림 대상 계산`
- false → `Code - 알림 대상 계산`
- 이후는 Phase 5B와 같음: `If - 보낼 메시지 있음` → `Slack - 알림 전송` → `Code - 기록 SQL 구성` → `Postgres - 발송 기록 저장`

굵은 글씨가 새 노드입니다. `Code - 기록 SQL 구성`이 계속 찾을 수 있도록 `Code - 알림 대상 계산`은 이름을 그대로 둡니다.

### 단계

#### 5D.1 AI 테이블과 스위치 추가

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 클론을 최신으로 받고 마이그레이션 0003을 적용합니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0003_ai_briefing.sql
  ```

- **성공 시:** `BEGIN`, `ALTER TABLE`, `CREATE TABLE`, `COMMIT`. `ai_enabled`가 `false`라 브리핑은 아직 그대로입니다.
- **실패 시 확인:** `column "ai_enabled" ... already exists`: 이미 적용했습니다. 다시 실행하지 않습니다. `relation "alert_setting" does not exist`: 이 DB에서 Phase 5B의 5B.4를 하지 않았습니다.
- **근거:** 재구성(로컬 PostgreSQL 16에서 확인, 파일럿 미실행).

#### 5D.2 스위치 읽기

- **화면:** n8n → `opsflow-followup-alert` → `Postgres - 알림 설정 읽기`.
- **할 일:** **Query**(고정 값)를 아래 쿼리로 바꿉니다.
- **붙여 넣을 내용:**

  ```sql
  SELECT s.enabled, s.ai_enabled, s.jira_site_url,
    COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
    COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays
  FROM alert_setting s WHERE s.id = 1;
  ```

- **성공 시:** **Execute step** 결과에 `enabled` 옆에 `ai_enabled: false`가 보입니다.
- **실패 시 확인:** `column s.ai_enabled does not exist`: 5D.1을 실행합니다.
- **근거:** 재구성(5B 쿼리에 칸 하나 추가).

#### 5D.3 열린 요청 전체 검색

- **화면:** `Jira - 후보 검색`.
- **할 일:** JSON 본문에서 `jql` 줄만 바꿉니다. `fields`, `expand`, `maxResults`, 페이지 처리 옵션은 [Phase 5B의 5B.7](phase-5b.md#5b7-후보-찾기와-메시지-만들기) 그대로 둡니다.
- **붙여 넣을 내용:**

  ```json
  "jql": "project = <JIRA_PROJECT_KEY> AND statusCategory != Done ORDER BY updated ASC",
  ```

- **성공 시:** **Execute step**이 두 규칙에 걸린 건만이 아니라 열린 요청 전체를 돌려줍니다. 규칙은 계속 `Code - 알림 대상 계산`에서 계산합니다.
- **실패 시 확인:** JSON 오류: 줄 끝 쉼표와 따옴표가 일반 ASCII 따옴표인지 확인합니다.
- **근거:** 재구성.

> **자리표시자** `<JIRA_PROJECT_KEY>`: 요청 테스트 스페이스 키. [Phase 5B의 5B.1](phase-5b.md#5b1-jira에서-규칙-확인-읽기만)과 같습니다.

#### 5D.4 저장된 판단 읽기

- **할 일:**
  1. `Jira - 후보 검색`에서 `Code - 알림 대상 계산`으로 가는 연결을 지웁니다.
  2. `Jira - 후보 검색` 뒤에 **Postgres** → *Execute a SQL query*를 `Postgres - AI 분석 캐시 읽기`라는 이름으로 추가합니다. 자격 증명 `opsflow-postgres`, **Query**(고정 값):

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action FROM ai_issue_insight;
     ```

  3. **Settings:** **Always Output Data** 켬(빈 테이블이어도 실행이 멈추지 않게), **Execute Once** 켬(검색 결과가 페이지마다 item 하나).
- **성공 시:** 처음에는 **Execute step**이 빈 item 하나를 돌려줍니다.
- **실패 시 확인:** `relation "ai_issue_insight" does not exist`: 5D.1을 실행합니다.
- **근거:** 재구성.

> **참고** `opsflow-postgres`는 `Postgres - 알림 설정 읽기`와 같은 Postgres 자격 증명입니다([Phase 5B의 5B.6](phase-5b.md#5b6-등록한-채널로-전송-확인)).

#### 5D.5 분석할 이슈 고르기

- **할 일:**
  1. **Code**를 `Code - AI 분석 대상 고르기`라는 이름으로 추가합니다. *Run Once for All Items*, JavaScript. [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js)를 붙여 넣습니다.
  2. **If**를 `If - AI 분석할 이슈 있음`이라는 이름으로 추가합니다: 값(Expression) `{{ $json.issue_key }}`, **String** → *is not empty*.
  3. **false** 출력을 `Code - 알림 대상 계산`에 연결합니다.
- **성공 시:** `ai_enabled = false`이면 Code 노드가 `{ "skip_ai": true, "reason": "ai_disabled" }`를 돌려주고 item이 **false**로 갑니다.
- **실패 시 확인:** "고객사 필드를 찾지 못했습니다": 검색 본문에서 `"expand": "names"`가 빠졌습니다.
- **근거:** 재구성(코드는 로컬 확인).

#### 5D.6 최신 댓글 가져오기

- **할 일:** **true** 출력에 **HTTP Request**를 `Jira - 최근 댓글 조회`라는 이름으로 추가합니다. **Method** `GET`, **URL**(Expression):

  ```text
  <JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=50
  ```

  **Authentication**: `Jira - 후보 검색`과 같은 자격 증명(`opsflow-jira-bot-work`). **Settings** → **On Error**는 *Continue (using error output)*가 아니라 *Continue*를 골라, 실패한 호출도 같은 출력과 순서에 남게 합니다.
- **성공 시:** 이슈마다 `comments`(최신순)와 `total`이 있는 item 하나.
- **실패 시 확인:** 401 "scope does not match": 토큰에 Classic `read:jira-work` 범위나 아래 Jira 문서의 Granular 댓글 범위가 필요합니다. 한 이슈만 404: 검색 뒤에 지워진 이슈입니다. 댓글 없이 분석하고 저장하지 않습니다.
- **근거:** Jira REST 문서로 재구성. `orderBy=-created`가 최신 댓글부터 받는 방법입니다.

> **자리표시자** `<JIRA_API_BASE>`와 자격 증명 `opsflow-jira-bot-work`: [Phase 5B의 5B.7](phase-5b.md#5b7-후보-찾기와-메시지-만들기) 참고. URL 칸에는 `<JIRA_API_BASE>` 자리에 실제 주소를 넣고 `{{ $json.issue_key }}`는 그대로 둡니다.

#### 5D.7 OCI Generative AI에 묻기

- **할 일:**
  1. **Code**를 `Code - AI 요청 구성`이라는 이름으로 추가합니다. *Run Once for All Items*, JavaScript. [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)를 붙여 넣습니다.
  2. **HTTP Request**를 `OCI GenAI - 이슈 분석`이라는 이름으로 추가합니다. **Method** `POST`, **URL** `<OCI_GENAI_CHAT_URL>`, **Authentication** `opsflow-genai-api-key`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression** 모드:

     ```text
     {{ JSON.stringify($json.genai_body) }}
     ```

  3. **Add option** → **Batching**: **Items per Batch** `5`, **Batch Interval (ms)** `1000`. **Add option** → **Timeout** `60000`.
  4. **Settings** → **On Error** → *Continue*.
- **성공 시:** 이슈마다 `choices[0].message.content`에 `status_line`, `turn`, `next_action`, `evidence`가 담긴 JSON 객체가 있는 item 하나.
- **실패 시 확인:** 401·404는 URL이나 자격 증명 문제입니다. `OCI GenAI - 초안 생성`에서 그대로 복사합니다. 429: **Items per Batch**를 줄이거나 간격을 늘립니다.
- **근거:** 재구성(Phase 4와 같은 모델·요청 형식).

> **자리표시자** `<OCI_GENAI_CHAT_URL>`와 자격 증명 `opsflow-genai-api-key`: `opsflow-intake-draft-api`의 `OCI GenAI - 초안 생성` 노드의 **URL**, **Authentication**/**Credential** 칸([Phase 4의 4.4](phase-4.md#44-oci-generative-ai로-초안-만들기)).

#### 5D.8 답 확인과 저장

- **할 일:**
  1. **Code**를 `Code - AI 결과 정리`라는 이름으로 추가합니다. *Run Once for All Items*, JavaScript. [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를 붙여 넣습니다.
  2. **Postgres** → *Execute a SQL query*를 `Postgres - AI 분석 저장`이라는 이름으로 추가합니다. 자격 증명 `opsflow-postgres`, **Query**(Expression) `{{ $json.sql }}`. **Settings:** **Always Output Data** 켬, **On Error** *Continue*.
  3. `Code - 알림 대상 계산`에 연결합니다.
- **성공 시:** Code 노드가 `fresh`(판단), `failed`, `sql`이 있는 item 하나를 돌려주고, Postgres 노드의 `saved`가 댓글까지 읽은 `fresh` 건수와 같습니다.
- **실패 시 확인:** `failed`에 "AI 응답을 JSON으로 읽지 못했습니다"가 있으면 `OCI GenAI - 이슈 분석`에서 그 item의 `content`를 봅니다. 저장 오류가 나도 브리핑은 나갑니다. **Executions**를 확인합니다.
- **근거:** 재구성(코드와 SQL은 로컬 확인).

#### 5D.9 브리핑 코드 바꾸기

- **할 일:**
  1. `Code - 알림 대상 계산`을 열고 전체 선택 후 새 [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)를 붙여 넣습니다.
  2. `Code - 기록 SQL 구성`을 열고 전체 선택 후 새 [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js)를 붙여 넣습니다(`detail.ai` 추가).
  3. 불릿이 제대로 보이도록 `Slack - 알림 전송`을 열어 Slack 블록으로 바꿉니다: **Message Type** `Blocks`, **Blocks**(Expression) `{{ $json.blocks_json }}`, **Notification Text**(Expression) `{{ $json.text }}`. **Channel**과 다른 옵션은 그대로 둡니다.
  4. `ai_enabled`가 아직 `false`인 상태로 **Execute workflow**를 누릅니다.
- **성공 시:** 등록된 채널에 `A고객사 미처리 이슈 브리핑 · 2026-12-16(수)` 제목, `담당자 미배정 n건 · 미업데이트 3영업일 경과 n건` 줄, 굵은 묶음 제목 `🙋 [담당자 미배정] - n건`, `🕒 [미업데이트 3영업일 경과] - n건`과 그 아래 `이슈 키: 제목 [비고]` 줄(불릿 없음, 이슈 키는 굵게 하지 않음, 비고는 회색 인라인 코드 배지)이 이슈 사이 빈 줄과 함께 옵니다. 새 `alert_run` 줄에 `detail.ai = {"enabled": false}`가 있습니다.
- **실패 시 확인:** "Referenced node is unexecuted"나 노드 이름 오류: *워크플로 한눈에 보기*의 이름과 비교합니다.
- **근거:** 재구성(AI 꺼짐 출력은 로컬에서 5B 형식과 비교해 확인).

#### 5D.10 AI 켜고 가상 댓글로 시험

- **화면:** Jira 테스트 스페이스, VM의 `psql`, n8n.
- **할 일:**
  1. 가상 A고객사 이슈 세 개에 댓글을 하나씩 답니다.

     ```text
     고객에게 로그 수집 방법을 안내함. 고객이 로그를 보내 주면 분석 예정
     Oracle SR 등록함. Oracle 엔지니어 답변 대기 중
     고객 요청대로 포트 오픈 작업 완료. 고객이 접속 확인했다고 회신함
     ```

  2. AI를 켭니다.

     ```bash
     sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET ai_enabled = true, updated_at = now();"
     ```

  3. **Execute workflow**를 누르고, Jira를 바꾸지 않은 채 한 번 더 누릅니다.
- **성공 시:**
  - 1회차: 브리핑이 `열린 이슈 N건 · …`로 시작하고 아이콘이 붙은 굵은 제목 `🛠️ [MSP 차례] - n건`, `✅ [완료 처리 가능] - n건`, `⏳ [고객 회신 대기] - n건`, `🎫 [Oracle 대기] - n건` 아래로 묶입니다. 이슈마다 `이슈 키(링크): 제목 [미배정] [N영업일 경과]` (이슈 키는 굵게 하지 않음, 비고는 회색 인라인 코드 배지) 줄(불릿 없음)과 그 아래 한 단계 불릿 두 줄 `상황: …`, `조치: …`가 있고, 이슈 사이는 빈 줄로, 묶음은 구분선으로 나뉩니다. `상황`은 AI가 기록을 읽고 판단한 상황, `조치`는 그 상황에 이어 할 일이며 할 주체로 시작합니다(예: `MSP가 API 등록 여부를 확인하고 결과 회신`). 제목 끝에 날짜가, 그 아래 줄에 건수만, 끝에 회색 AI 안내 문구가 있습니다. 위 세 이슈는 각각 *고객 회신 대기*, *Oracle 대기*, *완료 처리 가능*에 들어가야 합니다.
  - 2회차: 열린 이슈를 모두 다시 분석합니다(5D.13부터 어제 판단을 다시 쓰지 않음). 묶음이 조금 다를 수 있습니다.
- **실패 시 확인:** 모든 줄이 `[AI 판단 없음]`: `Code - AI 결과 정리`의 `failed`와 최신 `alert_run.detail`의 `ai`를 봅니다. 엉뚱한 묶음에 들어간 이슈: 프롬프트 조정을 위해 댓글 내용과 함께 메모합니다. 실데이터는 붙여 넣지 않습니다.
- **근거:** 재구성. 결과는 구축 계획에 기록합니다.

#### 5D.11 Publish

- **할 일:** **Publish** ▾ → **Publish Timeline**에서 직전 버전을 확인합니다. **Publish**에서 **Version name** `v1.1.0 - AI 아침 브리핑 추가`(기능 추가라 `Y`를 올립니다. Timeline에 `v1.1.0`이 이미 있으면 `v1.1.1 - 브리핑 가독성 개선`), **Describe changes** `AI 분석 캐시 읽기·대상 고르기·최근 댓글 조회·GenAI 이슈 분석·결과 정리·저장 노드 추가, 후보 검색 JQL을 열린 이슈 전체로, 알림 대상 계산을 차례별 브리핑으로 교체, Slack - 알림 전송을 Blocks로`.
- **성공 시:** Publish timeline에 `v1.1.0`이 보이고, 다음 평일 09:00 KST 브리핑이 차례별로 묶여 옵니다.
- **실패 시 확인:** 09시 실행에 AI 문구가 없으면 `ai_enabled`와 그 실행의 `If - AI 분석할 이슈 있음` 출력을 봅니다.
- **근거:** 재구성.

#### 5D.12 사람 이름 가리기 (v1.2.2)

2026-12-17 추가(AI-05). Jira에서 멘션한 사람은 GenAI에 `@MSP담당1`, `@MSP담당2`로 보내고(한 이슈 안에서 같은 사람은 같은 표시), 그 사람의 이름이 글자로 적힌 곳도 같은 표시로 바꿉니다. 멘션한 적 없이 글자로만 적은 이름(예: 고객 이름)은 코드가 알아볼 수 없어 그대로 갑니다. 프롬프트에는 이 표시를 `상황`·`조치` 문구에 쓰지 말라는 줄을 더했습니다. 저장된 판단은 그대로 쓰고, 앞으로 분석하는 이슈부터 표시가 적용되므로 `TRUNCATE ai_issue_insight;`는 하지 않아도 됩니다.

- **화면:** Jira 테스트 스페이스, 이어서 *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. Jira에서 경로가 있는 고객사의 열린 테스트 이슈 하나에, 팀원을 `@`로 멘션하고 같은 이름을 글자로도 적은 가상 댓글을 답니다(아래 예). 이슈의 `updated`가 바뀌어 다음 실행에서 다시 분석됩니다.
  2. n8n에서 `Code - AI 요청 구성`을 열고 전체 선택 후 현재 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)를 붙여 넣습니다.
  3. 그 노드를 연 채로 **Execute step**을 누릅니다. 앞 노드까지만 실행되고 Slack으로는 보내지 않습니다.
  4. **Publish** ▾ → **Publish Timeline**에서 마지막이 01:16 `v1.2.0 - 브리핑 가독성 개선(…)`(v1.2.1로 봄)인지 확인하고, **Version name** `v1.2.2 - GenAI 입력의 사람 이름을 역할 표시로`, **Describe changes** `Code - AI 요청 구성: 멘션과 멘션된 이름을 @MSP담당N으로 바꾸고, 프롬프트에 표시를 조치 문구에 쓰지 않도록 추가`로 **Publish**합니다.
- **붙여 넣을 내용**(Jira 댓글, 고정 값):

  ```text
  @<TEAMMATE> 로그 받으면 분석 부탁드립니다. <TEAMMATE>님 내일 오전 회신 예정
  ```

  > **참고:** `<TEAMMATE>`는 Jira 담당자 그룹에 있는 팀원입니다. 댓글 편집기에서 `@`를 치고 그 사람을 고른 뒤, 뒤에 같은 표시 이름을 글자로 한 번 더 적습니다.

- **성공 시:** 단계 출력의 `genai_body.messages[1].content`에 `@MSP담당1 로그 받으면 …`, `@MSP담당1님 내일 오전 …`이 보이고, 그 항목 어디에도 팀원 이름이 없습니다. Publish timeline에 `v1.2.2`가 보이고, 다음 09:00 KST 브리핑의 `상황`·`조치` 줄에 `@MSP담당` 표시가 없습니다.
- **실패 시 확인:** 이름이 그대로면 노드에 예전 코드가 남아 있는 것입니다(노드에서 `maskNames`를 검색). 그 이슈 항목이 없으면 마지막 저장 판단 뒤 `updated`가 바뀌지 않았거나 고객사 경로가 없는 것이니 `Code - AI 분석 대상 고르기`를 봅니다. Slack에 표시가 보이면 이슈 키와 저장된 `next_action`을 알려 주세요. 프롬프트를 고칩니다.
- **근거:** 재구성. 가리기 자체는 Node와 가상 댓글로 로컬 확인했고, 구축 계획에 기록했습니다.

#### 5D.13 매일 아침 열린 이슈 모두 분석 (v1.3.0)

2026-12-20 추가(소유자 결정): AI가 매일 아침 열린 이슈를 모두 새로 판단합니다. 이슈가 바뀌지 않았어도 전에 저장한 판단을 다시 쓰지 않아요. 전에는 Jira `updated`가 바뀐 이슈만(최대 30건) 분석하고 나머지는 저장된 판단을 썼습니다. 한도는 아침마다 GenAI 호출 60건이고, 넘는 이슈는 그날 *AI 판단 없음*에 둡니다. 14:00 업무 중 확인([Phase 5E](phase-5e.md#한국어))이 오늘 판단을 `ai_issue_insight`에서 읽기 때문에 저장은 계속합니다. `Postgres - AI 분석 캐시 읽기` 노드는 그대로 두고, 그 출력은 더 이상 쓰지 않습니다.

- **화면:** *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. `Code - AI 분석 대상 고르기`를 열고 전체 선택 후 현재 [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js)를 붙여 넣습니다.
  2. `Code - 알림 대상 계산`을 열고 전체 선택 후 현재 [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)를 붙여 넣습니다.
  3. `Code - AI 분석 대상 고르기`를 다시 열고 **Execute step**을 누릅니다. 앞 노드만 실행되고 Slack에는 아무것도 가지 않습니다.
  4. **Publish** ▾ → **Publish Timeline**에서 최신 버전(예상 `v1.2.2`)을 확인합니다. **Publish**에서 **Version name** `v1.3.0 - AI 판단 매일 새로 하기`(최신이 이미 `v1.3.x`면 `Y`를 한 번 더 올림), **Describe changes** `Code - AI 분석 대상 고르기·알림 대상 계산: 저장된 판단을 다시 쓰지 않고 매일 열린 이슈를 모두 분석(최대 60건)`.
- **성공 시:** 3번에서 연결된 고객사의 열린 이슈마다 항목이 하나씩 나오고, 어제와 바뀌지 않은 이슈도 들어 있습니다(`ai_enabled = true`일 때). 다음 09:00 브리핑에서 60건까지 모든 이슈에 `상황`/`조치` 줄이 있습니다.
- **실패 시 확인:** 항목이 몇 개뿐: 노드에 옛 코드가 남아 있습니다(노드에서 `cached`를 찾아보세요. 새 코드에는 없습니다). `{ "skip_ai": true, "reason": "ai_disabled" }`: `alert_setting`에서 AI가 꺼져 있습니다.
- **근거:** 두 Code 파일을 Node와 가상 이슈로 로컬 확인. 파일럿 미실행.

#### 5D.14 고객의 요청과 고객 회신 대기 구분

2026-12-22 추가(AI-20). 엔지니어가 옮겨 적은 고객의 말이 마지막 댓글이고 "검토 후 회신 부탁"으로 끝나는 이슈가 *고객 회신 대기*로 묶였습니다. 이전 프롬프트에는 댓글을 모두 MSP 엔지니어가 썼다고만 적혀 있어, 이런 요청을 MSP가 고객에게 한 부탁으로 읽을 수 있었습니다. 이제 프롬프트가 등록한 사람과 실제로 말한 쪽을 구분하고, 차례보다 먼저 가장 나중의 열린 요청(`last_request`: 누가 누구에게)을 답하게 하며, 가장 최근 댓글을 표시합니다. 코드는 AI가 그 요청을 MSP가 답할 것으로 읽고도 *고객 회신 대기*나 *완료 처리 가능*으로 답하면 *MSP 차례*로 바로잡고 상황·조치 문구를 바꿉니다. 모델은 그대로입니다.

AI는 마지막 댓글만이 아니라 기록 전체를 읽습니다. 먼저 `flow`에 기록마다 누가 누구에게 무엇을 요청했고 처리됐는지 한 줄씩 적고, 그 흐름으로 차례를 정합니다. 읽는 댓글은 최신 10개에서 최대 50개로 늘렸습니다.

주어 없이 짧게 적은 댓글은 엔지니어가 자기 처리 결과를 적은 것으로 읽습니다. `고객 안내 완료 및 작업 일정 회신 대기`는 *고객 회신 대기*입니다. `고객 안내 완료`만 있으면 앞 기록에 남은 일로 정합니다(고객 답이 남으면 *고객 회신 대기*, MSP 작업이 남으면 *MSP 차례*, 남은 일이 없으면 *완료 처리 가능*).

- **화면:** Jira 테스트 스페이스, 이어서 *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. Jira에서 경로가 있는 고객사의 열린 테스트 이슈 하나(이슈 1)에 아래 가상 댓글 두 개를 순서대로 답니다. 다른 열린 테스트 이슈(이슈 2)에는 `A고객사에 점검 가능 시간 문의함. 답변 오면 일정 확정 예정`만 답니다. 본문이 단순 문의인 열린 테스트 이슈 두 개에는 각각 `고객 안내 완료 및 작업 일정 회신 대기`(이슈 3), `고객 안내 완료`(이슈 4)만 답니다.
  2. n8n에서 `Code - AI 분석 대상 고르기`에 5D.13 코드가 있는지 봅니다(노드에서 `cached`를 찾으면 나오지 않아야 함). 아니면 [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js)를 붙여 넣습니다. 이어서 `Code - AI 요청 구성`을 열고 전체 선택 후 현재 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)를 붙여 넣습니다.
  3. `Code - AI 결과 정리`를 열고 전체 선택 후 현재 [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를 붙여 넣습니다.
  4. `Jira - 최근 댓글 조회`를 열고 **URL** 맨 끝의 `maxResults=10`만 `maxResults=50`으로 바꿉니다. 이어서 `Code - AI 결과 정리`를 열고 **Execute step**을 누릅니다. 앞 노드까지만 실행되고(열린 이슈마다 GenAI 호출 1회) Slack 전송과 DB 저장은 하지 않습니다.
     > **참고:** 노드 안의 **Execute step**을 씁니다. 캔버스 아래의 **Execute workflow**는 전체를 실행해 연결된 모든 Slack 채널에 발송합니다.

  5. 모델 답은 실행마다 달라질 수 있으므로 **Execute step**을 두 번 더 누릅니다.
  6. **Publish** ▾ → **Publish Timeline**에서 직전 버전을 확인하고 **Publish**합니다. **Version name**은 `vX.Y.(Z+1) - 고객 회신 대기 오분류 수정`(직전 버전의 마지막 숫자에 1을 더함), **Describe changes**는 `Code - AI 요청 구성: 옮겨 적은 고객 말과 가장 나중의 요청 구분 규칙 추가 / Code - AI 결과 정리: 차례 점검 추가 / Jira - 최근 댓글 조회: 50개`.
- **붙여 넣을 내용**(Jira 댓글 두 개, 고정 값):

  ```text
  댓글 1: 보관 범위를 전체로 볼지 일부만 볼지 고객에게 문의함

  댓글 2:
  [백업 보관 정책 문의 회신]
  일시: 2026-12-14 16:00 (KST)
  확인자: A고객사 담당자
  내용: 현재 백업 보관 정책이 어떻게 되어 있는지 확인이 필요합니다.
  내부적으로 검토 후 회신 부탁드립니다.
  ```

- **성공 시:** 세 번 모두 `fresh`에서 이슈 1은 `turn: us`, `last_request.to: msp`이고 이슈 2와 3은 `turn: customer`, 이슈 4는 `turn: done_candidate`이며, `failed`가 비어 있습니다. `flow`에는 기록이 순서대로, 누가 누구에게 요청했는지와 함께 보입니다. 이슈 1은 댓글 1이 MSP가 고객에게 한 질문(처리됨), 댓글 2가 고객이 MSP에게 한 요청입니다. `turn_before_check`는 코드가 AI 답을 바로잡은 이슈에만 보입니다.
- **실패 시 확인:** AI 노드가 실행되지 않고 모두 *AI 판단 없음*이면 `Code - AI 분석 대상 고르기`가 5D.13 이전 코드입니다(`reason: no_changes`). 출력에 `last_request`가 없으면 `Code - AI 결과 정리`에 예전 코드가 남아 있습니다. `to`가 모두 `unknown`이면 `Code - AI 요청 구성`에 예전 코드가 남아 있습니다. 이슈 1이 `customer`면 `Code - AI 요청 구성` 출력의 `genai_body.messages[1].content`에서 댓글 2가 맨 끝에 있고 `가장 최근 댓글` 표시가 붙었는지 봅니다. `failed`에 항목이 있으면 그 `error`를 봅니다.
- **근거:** 일부 기록(2026-12-22): 운영 n8n에서 **Execute step** 한 번으로 열린 이슈 10건을 모두 분석했고 `failed`는 비어 있었으며, 잘못 묶였던 이슈가 `us`로 나왔습니다. 작업 날짜가 남은 두 건이 *완료 처리 가능*으로 나오고 `evidence`가 대부분 비어 있어 프롬프트와 코드를 다시 고쳤습니다. 같은 실행에서 MSP가 고객에게 물은 말을 고객의 말로 읽은 건이 있었습니다. 차례는 맞았고, 말한 쪽을 가리는 규칙을 그 뒤 고쳤습니다. 날짜 규칙을 넣은 두 번째 실행에서도 날짜가 남은 두 건은 그대로 *완료 처리 가능*이었고, 한 건은 *고객 회신 대기*에서 *MSP 차례*로 바뀌었습니다. 그래서 `temperature`를 0으로 두고(OCI 기본값 1), `work_date`를 답하게 하고, 코드가 답에 적힌 날짜도 읽게 했습니다. 이 변경을 넣은 세 번째 실행에서는 10건 모두 기대대로였고 `failed`는 비어 있었습니다. 잘못 묶였던 이슈는 말한 쪽까지 맞게 읽어 `us`, 날짜가 남은 두 건은 `us`, 판단이 바뀌던 건은 `customer`였습니다. 같은 코드로 한 네 번째 실행에서도 10건의 차례가 모두 같았고 문구만 조금 달랐습니다. 같은 날 Publish했습니다(버전 이름은 기록 예정). 1번의 가상 댓글 확인은 남아 있습니다.

#### 5D.15 예정일을 기다리는 이슈를 방치로 세지 않기

2026-12-22 추가(AI-21). 작업 날짜가 정해진 이슈(예: 일요일 패치)는 그날까지 새 댓글이 없는 것이 정상인데, 3영업일 규칙이 방치된 이슈로 표시했습니다. 이제 AI가 읽은 날짜(작업 날짜나 약속)까지는 `N영업일 경과` 대신 `M/D 예정`으로 표시하고 규칙 기록도 남기지 않습니다. 날짜가 지났는데 새 댓글이 없으면 `약속일 경과`가 붙습니다. 날짜는 이미 있는 `promise_due`에 저장하므로 마이그레이션은 없습니다.

- **화면:** *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. `Code - AI 결과 정리`를 열고 전체 선택 후 현재 [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js)를 붙여 넣습니다.
  2. `Code - 알림 대상 계산`을 열고 전체 선택 후 현재 [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)를 붙여 넣습니다.
  3. `Code - 알림 대상 계산` 안의 **Execute step**을 누릅니다. 캔버스 아래의 **Execute workflow**는 연결된 모든 Slack 채널에 발송하므로 쓰지 않습니다. 이 단계는 앞 노드까지 실행하므로 판단도 `ai_issue_insight`에 저장됩니다.
  4. **Publish**합니다. **Version name**은 `vX.Y.(Z+1) - 예정일까지 방치로 세지 않기`, **Describe changes**는 `Code - AI 결과 정리: 작업 날짜를 예정일로 저장 / Code - 알림 대상 계산: 예정일 전에는 경과 대신 M/D 예정 표시`.
- **성공 시:** 출력의 `blocks_json`에서 날짜가 남은 이슈에 `예정`이 보이고, 그 이슈에는 `영업일 경과`가 없습니다.
- **실패 시 확인:** `예정`이 하나도 없으면 `Code - AI 결과 정리` 출력에서 그 이슈를 봅니다. `promise_due`가 비어 있으면 AI가 날짜를 읽지 못한 것이니 댓글에 날짜가 적혀 있는지 확인합니다.
- **근거:** 재구성. Node와 가상 이슈로 로컬 확인했습니다.

### 완료 확인

`ai_enabled = true`에서 수동 실행하면 등록된 고객사에 차례별 브리핑이 오고, 실행마다 열린 이슈를 모두 다시 분석하며(최대 60건), `ai_enabled = false`로 바꾸면 Phase 5B 브리핑이 그대로 돌아옵니다.

### 참고

- **AI 끄기:** `UPDATE alert_setting SET ai_enabled = false, updated_at = now();` 규칙 브리핑은 계속 갑니다.
- **다시 분석:** 5D.13부터 실행마다 열린 이슈를 모두 다시 분석합니다(최대 60건). 프롬프트를 바꾸면 아무것도 지우지 않아도 다음 날 아침부터 반영됩니다. 60건을 넘는 이슈는 그날 *AI 판단 없음*에 둡니다.
- **프롬프트 변경**은 `Z` 버전(`v1.1.1 - …`)이며, 이 저장소의 `code-ai-request.js`를 먼저 고칩니다.
- **가독성 개선 (2026-12-16):** 이 개선 전에 만든 워크플로를 Slack 블록(묶음마다 굵은 `[묶음] - n건` 제목과 불릿), "MSP 차례" 이름, 지금 상황과 그에 따른 후속 조치를 짝지은 AI 문구(`상황:`·`조치:` 줄)로 바꾸려면 현재 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)를 `Code - AI 요청 구성`에, [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)를 `Code - 알림 대상 계산`에 붙여 넣고, `Slack - 알림 전송`을 5D.9처럼 블록으로 바꾸고, 모든 이슈를 새 프롬프트로 다시 분석하도록 `TRUNCATE ai_issue_insight;`를 실행한 뒤 한 번 실행하고 `v1.1.1 - 브리핑 가독성 개선`으로 Publish합니다(v1.1.0을 아직 Publish하지 않았다면 `v1.1.0`).
- **형식 선택:** `code-alert-targets.js` 맨 위 `LAYOUT`은 `'list'`(기본, 위 형식)입니다. `'table'`은 Slack `table` 블록 하나에 묶음마다 굵은 `[<묶음>] - n건` 줄을 넣습니다. Slack은 메시지 하나에 표 블록을 하나만 받아, 묶음마다 표를 넣으면 `invalid_blocks`로 거부됩니다(2026-12-16 확인).
- **형식 변경은 merge 전에 확인:** 메시지의 `blocks` JSON(`Code - 알림 대상 계산`의 `blocks_json` 출력 또는 가상 예시)을 Slack Block Kit Builder에 붙여 넣어 봅니다. 로컬 HTML 미리보기는 Slack이 줄 앞 줄바꿈을 지우는 동작을 보여 주지 못합니다.

---

**References / 참고 문서**

- [Jira Cloud REST API v3: Issue comments (Get comments)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/#api-rest-api-3-issue-issueidorkey-comment-get)
- [Jira Cloud REST API v3: Issue search (`/search/jql`)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Atlassian Document Format](https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/)
- [OCI Generative AI: OpenAI gpt-oss-120b (model parameters)](https://docs.oracle.com/iaas/Content/generative-ai/openai-gpt-oss-120b.htm)
- [OCI Generative AI documentation](https://docs.oracle.com/en-us/iaas/Content/generative-ai/home.htm)
- [n8n: HTTP Request node (Batching, Timeout)](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [n8n: Postgres node](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
- [n8n: Node settings (Always Output Data, Execute Once, On Error)](https://docs.n8n.io/workflows/components/nodes/#node-settings)
- [n8n: Output of other nodes (`$("<node>")`)](https://docs.n8n.io/code/builtin/output-other-nodes/)
- [Slack: Formatting text (mrkdwn)](https://api.slack.com/reference/surfaces/formatting)
- [Slack: Rich text block](https://docs.slack.dev/reference/block-kit/blocks/rich-text-block)
- [Slack: Table block](https://docs.slack.dev/reference/block-kit/blocks/table-block)
- [Slack: Block Kit Builder](https://app.slack.com/block-kit-builder)
