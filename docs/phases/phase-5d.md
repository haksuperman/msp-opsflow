# Phase 5D guide: AI morning briefing

[English](#phase-5d-guide-ai-morning-briefing) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Verified (2026-12-22):** the scheduled 09:00 briefing arrives with every open issue judged by AI. **Partly verified:** the whose-turn rules (5D.14) on 10 open issues; the synthetic comments of 5D.14 and the first scheduled briefing with these rules are still to be checked.
- **What it adds:** the existing `opsflow-followup-alert` workflow reads every open request of each routed customer, asks OCI Generative AI for a one-line status, whose turn it is and the next action, and groups the morning briefing by turn. The two Phase 5B rules stay as markers on each line. Requirements AI-01 to AI-06 in [2A](../requirements.md#2a-ai-briefing-and-signals).
- **Not in this phase:** the daytime checks of [Phase 5E](phase-5e.md) (unassigned, no first record, record gap, promise overdue, can close) and the planned AI-08, AI-11 and AI-12.
- AI proposes only: nothing is written to Jira. Real customer issues fall under PR-04 approval.

## Before you start

- [Phase 5B](phase-5b.md) is complete and published: `opsflow-followup-alert` posts the weekday briefing.
- [Phase 4, step 4.4](phase-4.md#44-ask-oci-generative-ai-for-the-draft) works: you know the GenAI URL and credential of `OCI GenAI - 초안 생성`.
- Open the `opsflow-followup-alert` workflow and the VM shell in `<OPS_DIR>`.
- Sources: [`0003_ai_briefing.sql`](../../db/migrations/0003_ai_briefing.sql), [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js), [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

> **Placeholder** `<OPS_DIR>`: the Compose folder ([Phase 2, step 2.1](phase-2.md#21-generate-the-compose-files)).

## Workflow at a glance

`Schedule - 평일 9시` → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → **`Postgres - AI 분석 캐시 읽기`** → **`Code - AI 분석 대상 고르기`** → **`If - AI 분석할 이슈 있음`**

- true → **`Jira - 최근 댓글 조회`** → **`Code - AI 요청 구성`** → **`OCI GenAI - 이슈 분석`** → **`Code - AI 결과 정리`** → **`Postgres - AI 분석 저장`** → `Code - 알림 대상 계산`
- false → `Code - 알림 대상 계산`
- then, as in Phase 5B: `If - 보낼 메시지 있음` → `Slack - 알림 전송` → `Code - 기록 SQL 구성` → `Postgres - 발송 기록 저장`

New nodes are in bold. `Code - 알림 대상 계산` keeps its name so `Code - 기록 SQL 구성` still finds it.

## Steps

### 5D.1 Check the AI table and switch

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** the table `ai_issue_insight` and the switch `ai_enabled` were made in [Phase 2, step 2.7](phase-2.md#27-create-every-table). Check them.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT enabled, ai_enabled, check_enabled FROM alert_setting;" -c '\d ai_issue_insight'
  ```

- **Success:** `ai_enabled` is `f`, so the briefing does not change yet, and the table has `promise_due` among its columns.
- **If it fails:** a missing table or column: do step 2.7.
- **Source:** Recorded (2026-12-22, PostgreSQL 17 container).

### 5D.2 Read the switch

> **Pasted workflow** If you pasted `opsflow-followup-alert` in [5B.5b](phase-5b.md#5b5b-paste-the-workflow-quick-way), 5D.2 to 5D.9 are already in it. Go to **5D.10**. Without node changes, 5D.11 needs no new Publish.

- **Where:** n8n → `opsflow-followup-alert` → `Postgres - 알림 설정 읽기`.
- **Do:** replace **Query** (fixed text) with the query below.
- **Paste:**

  ```sql
  SELECT s.enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
    COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
    COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
    COALESCE((SELECT json_object_agg(l.new_issue_key, json_build_object('at', l.at, 'prev', c.updated_at))
              FROM (SELECT new_issue_key, max(followup_sent_at) AS at FROM similar_issue_link WHERE followup_sent_at IS NOT NULL GROUP BY new_issue_key) l
              JOIN similar_issue_card c ON c.issue_key = l.new_issue_key), '{}'::json) AS bot_touch
  FROM alert_setting s WHERE s.id = 1;
  ```

- **Success:** **Execute step** shows `ai_enabled: false` next to `enabled`.
- **If it fails:** `column … does not exist`: the migrations of [Phase 2, step 2.7](phase-2.md#27-create-every-table) were not all applied.
- **Source:** Reconstructed (the 5B query plus the AI switch and, for [Phase 5I](phase-5i.md), the bot account and the issues its comments touched; both are empty until then).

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

> **Placeholder** `<JIRA_PROJECT_KEY>`: the request space key, as in [Phase 5B, step 5B.1](phase-5b.md#5b1-check-the-rules-in-jira-read-only).

### 5D.4 Read stored judgements

- **Do:**
  1. Remove the connection from `Jira - 후보 검색` to `Code - 알림 대상 계산`.
  2. After `Jira - 후보 검색` add **Postgres** → *Execute a SQL query*, named `Postgres - AI 분석 캐시 읽기`, credential `opsflow-postgres`, **Query** (fixed text):

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action, comment_count, last_comment_at, promise_text, promise_due FROM ai_issue_insight;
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

- **Where:** Jira request space, then `psql` on the VM, then n8n.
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
  - Second run: every open issue is analysed again (no judgement is reused), so the groups can differ slightly.
- **If it fails:** every line under `[AI 판단 없음]`: check `failed` in `Code - AI 결과 정리` and the `ai` object in the newest `alert_run.detail`. An issue in the wrong group: note it with its comment text for prompt tuning; do not paste real data.
- **Source:** Reconstructed. Record the result in the rollout plan.

### 5D.11 Publish

- **Do:** open **Publish** ▾ → **Publish Timeline** and check the previous version. **Publish** with **Version name** `v1.1.0 - AI 아침 브리핑 추가` (a new capability, so `Y` goes up; if `v1.1.0` is already in the timeline, use `v1.1.1 - 브리핑 가독성 개선`) and **Describe changes** `AI 분석 캐시 읽기·대상 고르기·최근 댓글 조회·GenAI 이슈 분석·결과 정리·저장 노드 추가, 후보 검색 JQL을 열린 이슈 전체로, 알림 대상 계산을 차례별 브리핑으로 교체, Slack - 알림 전송을 Blocks로`.
- **Success:** the Publish timeline shows `v1.1.0`; the next weekday 09:00 KST briefing is grouped by turn.
- **If it fails:** a 09:00 run without AI lines: check `ai_enabled` and the run's `If - AI 분석할 이슈 있음` output.
- **Source:** Reconstructed.

### 5D.12 Check that people's names are masked

People mentioned in Jira go to GenAI as `@MSP담당1`, `@MSP담당2` (AI-05; the same person keeps the same label within an issue), and so do their names where they are typed as text. Names typed as text without ever being mentioned, such as a customer's name, cannot be recognised and still go through. The prompt also tells the model not to use these labels in `상황` and `조치`.

- **Where:** Jira request space, then *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. In Jira, add the synthetic comment below to one open issue of a routed customer.
  2. In n8n open `Code - AI 요청 구성` and select **Execute step**. n8n runs the nodes before it only; nothing is sent to Slack.
- **Paste** (Jira comment, fixed text):

  ```text
  @<TEAMMATE> 로그 받으면 분석 부탁드립니다. <TEAMMATE>님 내일 오전 회신 예정
  ```

  > **Note:** `<TEAMMATE>` is a teammate in the Jira assignee group. In the comment editor type `@` and pick the person, then type the same display name as plain text after it.

- **Success:** `genai_body.messages[1].content` shows `@MSP담당1 로그 받으면 …` and `@MSP담당1님 내일 오전 …`, and the teammate's name does not appear anywhere in that item.
- **If it fails:** no item for the issue: its customer has no route; check `Code - AI 분석 대상 고르기`. A label shows up in Slack: note the stored `next_action` so the prompt can be adjusted.
- **Source:** Reconstructed. The masking was checked locally with Node and synthetic comments.

### 5D.13 Check that every open issue is analysed

The AI judges every open issue again each morning; a judgement from an earlier run is never reused. The limit is 60 GenAI calls per morning; issues beyond that are listed under *AI 판단 없음* that day. `ai_issue_insight` is still written each run, because the 14:00 check ([Phase 5E](phase-5e.md)) reads today's judgement from it.

- **Where:** *n8n editor → `opsflow-followup-alert`*.
- **Do:** open `Code - AI 분석 대상 고르기` and select **Execute step**. Nothing is sent to Slack.
- **Success:** one item per open issue of a connected customer, including issues that did not change since yesterday.
- **If it fails:** `{ "skip_ai": true, "reason": "ai_disabled" }`: AI is off in `alert_setting`.
- **Source:** Recorded (2026-12-22): a run judged all 10 open issues, changed or not.

### 5D.14 Tell a customer's request from a wait for the customer

The prompt (AI-20) separates who registered a comment from who is speaking, because an engineer often pastes a customer's message as a comment. It asks for the latest open request (`last_request`: from whom, to whom) before the turn, and marks the latest comment. In code, if the AI says that request is for MSP to answer but still returns *waiting for the customer* or *can close*, the turn becomes *MSP's turn* and the two lines are replaced.

The AI reads the whole record, not only the last comment: it first writes `flow`, one line per record with who asked whom and whether it was handled, and decides the turn from that. Up to 50 latest comments are read.

Short comments with no subject are read as the engineer's own record: `고객 안내 완료 및 작업 일정 회신 대기` is *waiting for the customer*; `고객 안내 완료` alone depends on what the earlier records leave open (customer's answer: *waiting for the customer*; MSP work: *MSP's turn*; nothing: *can close*).

- **Where:** Jira request space, then *n8n editor → `opsflow-followup-alert`*.
- **Do:**
  1. In Jira, add the two synthetic comments below, in this order, to one open test issue (issue 1) of a routed customer. On another open test issue (issue 2) add only: `A고객사에 점검 가능 시간 문의함. 답변 오면 일정 확정 예정`. On two more open test issues whose description is a simple question, add only `고객 안내 완료 및 작업 일정 회신 대기` (issue 3) and only `고객 안내 완료` (issue 4).
  2. In n8n open `Code - AI 결과 정리` and select **Execute step**. n8n runs the nodes before it only (GenAI is called once per open issue); nothing is sent to Slack or saved.
     > **Note:** use **Execute step** inside the node. **Execute workflow** under the canvas runs everything and posts to every routed Slack channel.

  3. Repeat **Execute step** twice more, because the model's answer can vary between runs.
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
- **If it fails:** no `last_request` in the output, or its `to` is always `unknown`: the code in `Code - AI 요청 구성` or `Code - AI 결과 정리` differs from the repository files; paste them again. Issue 1 is `customer`: open `Code - AI 요청 구성` and check in `genai_body.messages[1].content` that comment 2 ends the list and is marked `가장 최근 댓글`. An item in `failed`: read its `error`.
- **Source:** Recorded in part (2026-12-22): four runs on 10 open issues; the last two gave the expected turn for all 10 with `failed` empty. `temperature` is 0 so that runs differ less. The synthetic comments of sub-step 1 are still to be checked.

## Exit check

With `ai_enabled = true`, a manual run posts a briefing grouped by turn for the routed customer; every run analyses all open issues again (up to 60); with `ai_enabled = false` the Phase 5B briefing comes back unchanged.

## Notes

- **Turn AI off:** `UPDATE alert_setting SET ai_enabled = false, updated_at = now();` The rule-only briefing continues.
- **Re-analysis:** every run analyses all open issues again (up to 60), so a prompt change takes effect the next morning without clearing anything. Issues beyond 60 are listed under *AI 판단 없음* that day.
- **Prompt changes** are a `Z` version bump (`v1.1.1 - …`) and go into `code-ai-request.js` in this repository first.
- **Readability update (2026-12-16):** to move a workflow built before this update to Slack blocks (a bold `[<group>] - n건` title and bullets per group), the "MSP 차례" label and AI phrases that pair the current situation with the follow-up (`상황:` and `조치:` lines), paste the current [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) into `Code - AI 요청 구성` and [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js) into `Code - 알림 대상 계산`, switch `Slack - 알림 전송` to blocks as in step 5D.9, run `TRUNCATE ai_issue_insight;` so every issue is re-analysed with the new prompt, run the workflow once and publish `v1.1.1 - 브리핑 가독성 개선` (or `v1.1.0` if v1.1.0 was not published yet).
- **Layout option:** `LAYOUT` at the top of `code-alert-targets.js` is `'list'` (default, the format above). `'table'` sends one Slack `table` block with a bold `[<group>] - n건` row per group. Slack accepts only one table block per message, so one table per group fails with `invalid_blocks` (seen on 2026-12-16).
- **Check a format change before merging:** paste the message's `blocks` JSON (the `blocks_json` output of `Code - 알림 대상 계산`, or a synthetic sample) into Slack's Block Kit Builder. A local HTML preview does not show how Slack trims leading line breaks.

---

## 한국어

### 상태와 범위

- **검증(2026-12-22):** 열린 이슈를 모두 AI로 판단한 09:00 예약 브리핑 도착. **일부 검증:** 차례 판단 규칙(5D.14)을 열린 이슈 10건으로 확인. 5D.14의 가상 댓글 시험과 이 규칙으로 나가는 첫 예약 브리핑은 확인 전.
- **추가되는 것:** 기존 `opsflow-followup-alert` 워크플로가 경로가 있는 고객사의 열린 요청 전체를 읽고, OCI Generative AI에 지금 상황 한 줄·누구 차례인지·다음 조치를 물어 아침 브리핑을 차례별로 묶습니다. Phase 5B의 두 규칙은 줄의 표시로 남습니다. 요구사항은 [2A](../requirements.md#2a-ai-브리핑과-신호-알림)의 AI-01~06입니다.
- **이 Phase에 없는 것:** [Phase 5E](phase-5e.md#한국어)의 업무 중 확인 알림(미배정, 첫 기록 없음, 기록 공백, 약속일 경과, 완료 처리 가능)과 예정 항목 AI-08·11·12.
- AI는 제안만 하고 Jira에는 아무것도 쓰지 않습니다. 실제 고객 이슈는 PR-04 승인 대상입니다.

### 시작 전에

- [Phase 5B](phase-5b.md#한국어)를 마치고 Publish해 `opsflow-followup-alert`가 평일 브리핑을 보냅니다.
- [Phase 4의 4.4](phase-4.md#44-oci-generative-ai로-초안-만들기)가 동작해 `OCI GenAI - 초안 생성`의 GenAI 주소와 자격 증명을 압니다.
- `opsflow-followup-alert` 워크플로와 `<OPS_DIR>`의 VM 셸을 열어 둡니다.
- 소스: [`0003_ai_briefing.sql`](../../db/migrations/0003_ai_briefing.sql), [`code-ai-select.js`](../../workflows/opsflow-followup-alert/code-ai-select.js), [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js), [`code-ai-result.js`](../../workflows/opsflow-followup-alert/code-ai-result.js), [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js), [`code-record-sql.js`](../../workflows/opsflow-followup-alert/code-record-sql.js).

> **참고** `<OPS_DIR>`: Compose 폴더([Phase 2의 2.1](phase-2.md#21-compose-파일-만들기)).

### 워크플로 한눈에 보기

`Schedule - 평일 9시` → `Postgres - 알림 설정 읽기` → `If - 알림 켜짐` → `Jira - 후보 검색` → **`Postgres - AI 분석 캐시 읽기`** → **`Code - AI 분석 대상 고르기`** → **`If - AI 분석할 이슈 있음`**

- true → **`Jira - 최근 댓글 조회`** → **`Code - AI 요청 구성`** → **`OCI GenAI - 이슈 분석`** → **`Code - AI 결과 정리`** → **`Postgres - AI 분석 저장`** → `Code - 알림 대상 계산`
- false → `Code - 알림 대상 계산`
- 이후는 Phase 5B와 같음: `If - 보낼 메시지 있음` → `Slack - 알림 전송` → `Code - 기록 SQL 구성` → `Postgres - 발송 기록 저장`

굵은 글씨가 새 노드입니다. `Code - 기록 SQL 구성`이 계속 찾을 수 있도록 `Code - 알림 대상 계산`은 이름을 그대로 둡니다.

### 단계

#### 5D.1 AI 테이블과 스위치 확인

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** `ai_issue_insight` 테이블과 `ai_enabled` 스위치는 [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)에서 만들었습니다. 확인만 합니다.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT enabled, ai_enabled, check_enabled FROM alert_setting;" -c '\d ai_issue_insight'
  ```

- **성공 시:** `ai_enabled`가 `f`라 브리핑은 아직 그대로이고, 테이블 열에 `promise_due`가 있습니다.
- **실패 시 확인:** 테이블이나 열이 없음: 2.7을 먼저 합니다.
- **근거:** 기록됨(2026-12-22, PostgreSQL 17 컨테이너).

#### 5D.2 스위치 읽기

> **붙여 넣었다면** [5B.5b](phase-5b.md#5b5b-워크플로-붙여-넣기-빠른-방법)에서 `opsflow-followup-alert`를 붙여 넣었다면 5D.2~5D.9가 이미 들어 있습니다. **5D.10**으로 갑니다. 노드를 바꾸지 않았으면 5D.11의 Publish도 다시 하지 않습니다.

- **화면:** n8n → `opsflow-followup-alert` → `Postgres - 알림 설정 읽기`.
- **할 일:** **Query**(고정 값)를 아래 쿼리로 바꿉니다.
- **붙여 넣을 내용:**

  ```sql
  SELECT s.enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
    COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
    COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
    COALESCE((SELECT json_object_agg(l.new_issue_key, json_build_object('at', l.at, 'prev', c.updated_at))
              FROM (SELECT new_issue_key, max(followup_sent_at) AS at FROM similar_issue_link WHERE followup_sent_at IS NOT NULL GROUP BY new_issue_key) l
              JOIN similar_issue_card c ON c.issue_key = l.new_issue_key), '{}'::json) AS bot_touch
  FROM alert_setting s WHERE s.id = 1;
  ```

- **성공 시:** **Execute step** 결과에 `enabled` 옆에 `ai_enabled: false`가 보입니다.
- **실패 시 확인:** `column … does not exist`: [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기) 마이그레이션이 다 적용되지 않았습니다.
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

> **자리표시자** `<JIRA_PROJECT_KEY>`: 요청 스페이스 키. [Phase 5B의 5B.1](phase-5b.md#5b1-jira에서-규칙-확인-읽기만)과 같습니다.

#### 5D.4 저장된 판단 읽기

- **할 일:**
  1. `Jira - 후보 검색`에서 `Code - 알림 대상 계산`으로 가는 연결을 지웁니다.
  2. `Jira - 후보 검색` 뒤에 **Postgres** → *Execute a SQL query*를 `Postgres - AI 분석 캐시 읽기`라는 이름으로 추가합니다. 자격 증명 `opsflow-postgres`, **Query**(고정 값):

     ```sql
     SELECT issue_key, issue_updated, turn, status_line, next_action, comment_count, last_comment_at, promise_text, promise_due FROM ai_issue_insight;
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

- **화면:** Jira 요청 스페이스, VM의 `psql`, n8n.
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
  - 2회차: 열린 이슈를 모두 다시 분석합니다(어제 판단을 다시 쓰지 않음). 묶음이 조금 다를 수 있습니다.
- **실패 시 확인:** 모든 줄이 `[AI 판단 없음]`: `Code - AI 결과 정리`의 `failed`와 최신 `alert_run.detail`의 `ai`를 봅니다. 엉뚱한 묶음에 들어간 이슈: 프롬프트 조정을 위해 댓글 내용과 함께 메모합니다. 실데이터는 붙여 넣지 않습니다.
- **근거:** 재구성. 결과는 구축 계획에 기록합니다.

#### 5D.11 Publish

- **할 일:** **Publish** ▾ → **Publish Timeline**에서 직전 버전을 확인합니다. **Publish**에서 **Version name** `v1.1.0 - AI 아침 브리핑 추가`(기능 추가라 `Y`를 올립니다. Timeline에 `v1.1.0`이 이미 있으면 `v1.1.1 - 브리핑 가독성 개선`), **Describe changes** `AI 분석 캐시 읽기·대상 고르기·최근 댓글 조회·GenAI 이슈 분석·결과 정리·저장 노드 추가, 후보 검색 JQL을 열린 이슈 전체로, 알림 대상 계산을 차례별 브리핑으로 교체, Slack - 알림 전송을 Blocks로`.
- **성공 시:** Publish timeline에 `v1.1.0`이 보이고, 다음 평일 09:00 KST 브리핑이 차례별로 묶여 옵니다.
- **실패 시 확인:** 09시 실행에 AI 문구가 없으면 `ai_enabled`와 그 실행의 `If - AI 분석할 이슈 있음` 출력을 봅니다.
- **근거:** 재구성.

#### 5D.12 사람 이름 가리기 확인

Jira에서 멘션한 사람은 GenAI에 `@MSP담당1`, `@MSP담당2`로 보내고(AI-05. 한 이슈 안에서 같은 사람은 같은 표시), 그 사람의 이름이 글자로 적힌 곳도 같은 표시로 바꿉니다. 멘션한 적 없이 글자로만 적은 이름(예: 고객 이름)은 코드가 알아볼 수 없어 그대로 갑니다. 프롬프트에는 이 표시를 `상황`·`조치` 문구에 쓰지 말라는 줄이 있습니다.

- **화면:** Jira 요청 스페이스, 이어서 *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. Jira에서 경로가 있는 고객사의 열린 이슈 하나에 아래 가상 댓글을 답니다.
  2. n8n에서 `Code - AI 요청 구성`을 열고 **Execute step**을 누릅니다. 앞 노드까지만 실행되고 Slack으로는 보내지 않습니다.
- **붙여 넣을 내용**(Jira 댓글, 고정 값):

  ```text
  @<TEAMMATE> 로그 받으면 분석 부탁드립니다. <TEAMMATE>님 내일 오전 회신 예정
  ```

  > **참고:** `<TEAMMATE>`는 Jira 담당자 그룹에 있는 팀원입니다. 댓글 편집기에서 `@`를 치고 그 사람을 고른 뒤, 뒤에 같은 표시 이름을 글자로 한 번 더 적습니다.

- **성공 시:** `genai_body.messages[1].content`에 `@MSP담당1 로그 받으면 …`, `@MSP담당1님 내일 오전 …`이 보이고, 그 항목 어디에도 팀원 이름이 없습니다.
- **실패 시 확인:** 그 이슈 항목이 없음: 고객사 경로가 없습니다. `Code - AI 분석 대상 고르기`를 봅니다. Slack에 표시가 보임: 저장된 `next_action`을 적어 두고 프롬프트를 고칩니다.
- **근거:** 재구성. 가리기는 Node와 가상 댓글로 로컬 확인.

#### 5D.13 열린 이슈를 모두 분석하는지 확인

AI가 매일 아침 열린 이슈를 모두 새로 판단하고, 전에 저장한 판단은 다시 쓰지 않습니다. 한도는 아침마다 GenAI 호출 60건이고, 넘는 이슈는 그날 *AI 판단 없음*에 둡니다. 14:00 업무 중 확인([Phase 5E](phase-5e.md#한국어))이 오늘 판단을 `ai_issue_insight`에서 읽기 때문에 저장은 실행마다 합니다.

- **화면:** *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:** `Code - AI 분석 대상 고르기`를 열고 **Execute step**을 누릅니다. Slack에는 아무것도 가지 않습니다.
- **성공 시:** 연결된 고객사의 열린 이슈마다 항목이 하나씩 나오고, 어제와 바뀌지 않은 이슈도 들어 있습니다.
- **실패 시 확인:** `{ "skip_ai": true, "reason": "ai_disabled" }`: `alert_setting`에서 AI가 꺼져 있습니다.
- **근거:** 기록됨(2026-12-22): 한 번 실행에 바뀌지 않은 이슈까지 열린 이슈 10건을 모두 판단.

#### 5D.14 고객의 요청과 고객 회신 대기 구분

프롬프트(AI-20)는 댓글을 등록한 사람과 실제로 말한 쪽을 구분합니다. 엔지니어가 고객의 말을 댓글로 옮겨 적는 일이 많기 때문입니다. 차례보다 먼저 가장 나중의 열린 요청(`last_request`: 누가 누구에게)을 답하게 하고, 가장 최근 댓글을 표시합니다. 코드는 AI가 그 요청을 MSP가 답할 것으로 읽고도 *고객 회신 대기*나 *완료 처리 가능*으로 답하면 *MSP 차례*로 바로잡고 상황·조치 문구를 바꿉니다.

AI는 마지막 댓글만이 아니라 기록 전체를 읽습니다. 먼저 `flow`에 기록마다 누가 누구에게 무엇을 요청했고 처리됐는지 한 줄씩 적고, 그 흐름으로 차례를 정합니다. 댓글은 최신 50개까지 읽습니다.

주어 없이 짧게 적은 댓글은 엔지니어가 자기 처리 결과를 적은 것으로 읽습니다. `고객 안내 완료 및 작업 일정 회신 대기`는 *고객 회신 대기*입니다. `고객 안내 완료`만 있으면 앞 기록에 남은 일로 정합니다(고객 답이 남으면 *고객 회신 대기*, MSP 작업이 남으면 *MSP 차례*, 남은 일이 없으면 *완료 처리 가능*).

- **화면:** Jira 요청 스페이스, 이어서 *n8n 편집기 → `opsflow-followup-alert`*.
- **할 일:**
  1. Jira에서 경로가 있는 고객사의 열린 테스트 이슈 하나(이슈 1)에 아래 가상 댓글 두 개를 순서대로 답니다. 다른 열린 테스트 이슈(이슈 2)에는 `A고객사에 점검 가능 시간 문의함. 답변 오면 일정 확정 예정`만 답니다. 본문이 단순 문의인 열린 테스트 이슈 두 개에는 각각 `고객 안내 완료 및 작업 일정 회신 대기`(이슈 3), `고객 안내 완료`(이슈 4)만 답니다.
  2. n8n에서 `Code - AI 결과 정리`를 열고 **Execute step**을 누릅니다. 앞 노드까지만 실행되고(열린 이슈마다 GenAI 호출 1회) Slack 전송과 DB 저장은 하지 않습니다.
     > **참고:** 노드 안의 **Execute step**을 씁니다. 캔버스 아래의 **Execute workflow**는 전체를 실행해 연결된 모든 Slack 채널에 발송합니다.

  3. 모델 답은 실행마다 달라질 수 있으므로 **Execute step**을 두 번 더 누릅니다.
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
- **실패 시 확인:** 출력에 `last_request`가 없거나 `to`가 모두 `unknown`: `Code - AI 요청 구성`이나 `Code - AI 결과 정리`의 코드가 저장소 파일과 다릅니다. 다시 붙여 넣습니다. 이슈 1이 `customer`: `Code - AI 요청 구성` 출력의 `genai_body.messages[1].content`에서 댓글 2가 맨 끝에 있고 `가장 최근 댓글` 표시가 붙었는지 봅니다. `failed`에 항목이 있으면 그 `error`를 봅니다.
- **근거:** 일부 기록(2026-12-22): 열린 이슈 10건으로 네 번 실행했고, 마지막 두 번은 10건 모두 예상한 차례로 나왔으며 `failed`가 비어 있었습니다. 실행마다 덜 달라지도록 `temperature`는 0입니다. 1번의 가상 댓글 시험은 확인 전입니다.

### 완료 확인

`ai_enabled = true`에서 수동 실행하면 등록된 고객사에 차례별 브리핑이 오고, 실행마다 열린 이슈를 모두 다시 분석하며(최대 60건), `ai_enabled = false`로 바꾸면 Phase 5B 브리핑이 그대로 돌아옵니다.

### 참고

- **AI 끄기:** `UPDATE alert_setting SET ai_enabled = false, updated_at = now();` 규칙 브리핑은 계속 갑니다.
- **다시 분석:** 실행마다 열린 이슈를 모두 다시 분석합니다(최대 60건). 프롬프트를 바꾸면 아무것도 지우지 않아도 다음 날 아침부터 반영됩니다. 60건을 넘는 이슈는 그날 *AI 판단 없음*에 둡니다.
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
