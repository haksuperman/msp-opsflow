# Phase 5I guide: similar issues and past fixes

[English](#phase-5i-guide-similar-issues-and-past-fixes) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-25):** partly verified. Both workflows run in operation with comments on since 2026-12-24 (5I.9). Seen in operation: a same-target, different-task case was suggested; 5I.10 (flow cards) fixes that: applied on the operations VM on 2026-12-25 (comments off, 0014, both workflows published, cards remade, preview checked, comments back on). Not measured: the quality of the matches (5I.8). Real customer issues fall under PR-04.
- **What it adds:** when a new issue is registered in the request space, OpsFlow looks for similar issues at the same customer and at other customers, and leaves one Jira comment on the new issue: how each case was solved (or how far an open one has got) and a link. When an open case from that comment is resolved later, one follow-up comment passes on its cause and fix. Requirements SG-01 to SG-09 in [2B](../requirements.md#2b-similar-issues-and-past-fixes).
- **How:** two workflows.
  - `opsflow-similar-card` (every 30 minutes) keeps a short AI card for every issue, open or resolved, with a vector for search. The first runs read every issue (backfill); afterwards only issues whose title, description, status, resolution or engineer comments changed are redone.
  - `opsflow-similar-suggest` (every 5 minutes) summarises each new issue the same way, including the engineer comments it already has. It takes the 30 nearest cards by vector search plus up to 5 cards with the same error code, lets the AI pick up to five broadly, reads those originals and their engineer comments again from Jira, lets the AI check strictly once more, and shows at most three in the comment. It also stores a provisional card for each new issue right away, so new issues registered together, or one right after another, find each other without waiting for the card workflow; the card workflow replaces it with the full card on its next run.
- **Comments start off.** `similar_comment_enabled = false` builds the comment and shows it only in the n8n execution (dry run). Comments are turned on in 5I.9, after checking that the morning briefing, the daytime checks and the three-day rule leave out comments by `opsflow-bot` (SG-07).
- **Flow cards (5I.10):** besides target and symptom, every card has a *purpose* (what the issue is trying to do, for example bucket backup or bucket creation and access) and a *process* (constraints found, options ruled out and why, the agreed direction), read from the engineer comments. The same target with a different purpose is a different task.
- **Grades kept in code:** `Code - 댓글 구성` checks the AI's grade against the matched fields. A case is shown only when target and purpose (or symptom) match, or the error code matches even if the target differs. Between work requests the purpose (or the error code) must match. *Same problem* also needs an error code or trigger; otherwise it is *worth a look*. The new issue's own information decides; the candidate's flow only rules out other tasks and chooses what to show. The second check takes cause, action and progress from the candidate's own record only, and writes the reason as one sentence. Each case shows its title, and other customers' cases show the customer name, both taken by the code from the Jira original. The customer name is not sent to AI; the title goes to AI only without the `[customer]` prefix and with contacts and names hidden, as before.
- **Before the AI:** names in Jira mentions become `@MSP담당N`, and e-mail addresses, phone numbers, IP addresses and OCIDs written in the text become `[이메일]`, `[전화번호]`, `[IP]`, `[OCID]`. Links (including Jira addresses) become `[링크]`. Customer names registered in the admin page (`alert_route`) become `[고객사]` and OpsFlow member display names become `[담당자]`, ignoring spaces. A name followed by a job title (for example `<NAME> 선임`, `<NAME>님`) or right after a customer name becomes `[이름]`. A short form of a customer name that is not registered, and names written with no title, can remain.
- **Stored:** one card and vector per issue, and only state values for suggestions (`similar_issue_run`, `similar_issue_link`). Suggestion text, issue text and comments are not stored.

## Before you start

- A VM shell in `<OPS_DIR>` and the n8n editor.
- The morning briefing (Phase 5D) works, so `opsflow-genai-api-key`, `opsflow-jira-bot-work` and `opsflow-postgres` exist in n8n.
- The repository clone `~/opsflow-repo` is up to date: `git -C ~/opsflow-repo pull --ff-only`.
- Sources: [`0012_similar_issue.sql`](../../db/migrations/0012_similar_issue.sql), [`0014_similar_flow_card.sql`](../../db/migrations/0014_similar_flow_card.sql); card workflow [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql), [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js), [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js), [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js), [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js), [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js); suggestion workflow [`suggest-settings.sql`](../../workflows/opsflow-similar-suggest/suggest-settings.sql), [`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js), [`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js), [`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js), [`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js), [`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js), [`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js), [`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js), [`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js).

> **Placeholder** `<OPS_DIR>`: the folder of the Compose project ([Phase 2, step 2.1](phase-2.md)).

## Workflows at a glance

**`opsflow-similar-card`:** `Schedule - 30분마다` (and `Trigger manually`) → `Postgres - 카드 설정 읽기` → `If - 기능 켜짐` → `Code - 카드 검색 조건` → `Jira - 바뀐 이슈 검색` → `Code - 카드 후보 정리` → `If - 바뀐 이슈 있음` → `Jira - 댓글 조회` → `Code - 카드 요청 구성` → `If - 만들 카드 있음` → `OCI GenAI - 카드 요약` → `Code - 카드 결과 정리` → `If - 저장할 카드 있음` → `OCI GenAI - 카드 임베딩` → `Code - 카드 저장 SQL` → `Postgres - 카드 저장`. The false side of each `If - … 있음` goes straight to `Code - 카드 저장 SQL`.

**`opsflow-similar-suggest`:** `Schedule - 5분마다` (and `Trigger manually`) → `Postgres - 제안 설정 읽기` → `If - 기능 켜짐` → `Jira - 신규 이슈 검색` → `Code - 제안 대상 고르기` → `If - 제안 대상 있음` → `OCI GenAI - 신규 이슈 분석` → `Code - 신규 이슈 정리` → `If - 정리된 이슈 있음` → `OCI GenAI - 질의 임베딩` → `Code - 후보 검색 SQL` → `If - 검색할 이슈 있음` → `Postgres - 후보 검색` → `Code - 1차 비교 요청` → `If - 비교할 후보 있음` → `OCI GenAI - 1차 비교` → `Code - 1차 결과 정리` → `If - 확인할 후보 있음` → `Jira - 후보 원본 조회` → `Code - 2차 확인 요청` → `OCI GenAI - 2차 확인` → `Code - 댓글 구성` → `If - 댓글 남김` → `Jira - 제안 댓글 등록` → `Code - 기록 SQL` → `Postgres - 처리 결과 기록`. The false side of each `If - … 있음` goes to `Code - 댓글 구성`; the false side of `If - 댓글 남김` goes to `Code - 기록 SQL`.

Every `If - … 있음` and `If - 댓글 남김` has the same condition: `{{ $json.skip === true }}` → **Boolean** → *is false*. The Code nodes return one `{ skip: true }` item when there is nothing to do, and the last Code node of each workflow reads what earlier nodes produced, so one path per run reaches it.

## Steps

### 5I.0 Create the GenAI API key and policy

Do this step at [Phase 3](phase-3.md), before creating the n8n credentials: every AI call in OpsFlow (drafts, briefing, checks, similar issues) uses this one key.

- **Where:** OCI Console, in a region that offers OCI Generative AI (the *inference region*).
- **Do:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`; **Compartment** the one that will hold the policy; **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2` (spare for rotation). Set expiry dates you will track, key two later than key one (the default is three months). Click **Create** and copy the secret of key one at once: it is shown only once. Put it only in the n8n credential.
  2. Open the key and copy its OCID (**OCID** → **Copy**).
  3. **Identity & Security** → **Policies** → **Create Policy**, name `opsflow-genai-policy`, **Show manual editor**, and paste the two statements.
- **Paste:**

     ```text
     allow any-user to use generative-ai-chat in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     allow any-user to use generative-ai-text-embedding in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     ```

- **Success:** the key is *Active* and the policy lists two statements. The key itself is tested by the first AI draft in [Phase 4](phase-4.md) and by step 5I.1.
- **If it fails:** a later call answers 401 or 403: the compartment in the policy is not the one the call uses, or the OCID is wrong. Lost the secret: **API keys** → the key → rotate key one and copy the new secret.
- **To replace the key later:** create a new key the same way, add its OCID to the policy, replace **Token** in the n8n credential `opsflow-genai-api-key` and **Save**, make one AI draft from a synthetic inquiry, and only then **Deactivate** the old key.
- **Source:** Recorded (2026-12-21: key, two statements, AI draft works).

> **Placeholders**
> - `<COMPARTMENT_NAME>`: the compartment whose OCID the calls send. OCI Console → **Identity & Security** → **Compartments**. For a nested compartment write the path, for example `parent:child`, or use `compartment id <OCID>` instead of `compartment <COMPARTMENT_NAME>`.
> - `<GENAI_KEY_OCID>`: the OCID copied in sub-step 2.

### 5I.0b Paste the workflows (quick way)

- **Where:** the paste page of [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows), then n8n.
- **Do:** paste `opsflow-similar-card` and `opsflow-similar-suggest` as two workflows. Then do 5I.2, 5I.3, 5I.5, 5I.7 and the steps after it. Skip 5I.1, 5I.4 and 5I.6: the first run in 5I.5 also shows whether the embedding model answers, and the failure notes of 5I.1 apply there.
- **Success:** 17 and 27 nodes, no red warning.
- **If it fails:** see the red-warning notes in [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows).
- **Source:** Run on 2026-12-22: pasted into an empty n8n 3.4.4 and run to the end against mock Jira, GenAI and Slack servers. Not connected to the real services.

### 5I.1 Check the embedding model and the API key

- **Where:** OCI Console, then n8n.
- **Do:**
  1. Check that **Cohere Embed 4** (`cohere.embed-v4.0`) is offered in the inference region of `<OCI_GENAI_CHAT_URL>`. The console playground may show only **Chat**; then use **Cloud Shell**: `oci generative-ai model-collection list-models --region <OCI_REGION> --compartment-id <OCI_COMPARTMENT_OCID> --capability TEXT_EMBEDDINGS --query 'data.items[].["display-name","lifecycle-state"]' --output table`. Or skip to 2 to 4, which test the same.
  2. n8n → **Overview** → **Create** ▾ → **Workflow**; name it `opsflow-similar-card`. **Settings** → **Timezone** `Asia/Seoul` → **Save**.
  3. Add **Manual Trigger** (`Trigger manually`) and after it **HTTP Request**, named `OCI GenAI - 카드 임베딩`: **Method** `POST`; **URL** `<OCI_GENAI_EMBED_URL>`; **Authentication** `opsflow-genai-api-key` (as in `OCI GenAI - 초안 생성`); **Send Body** on, *JSON*, *Using JSON*, fixed JSON for this test only:

     ```json
     {
       "inputs": ["버킷 객체 다운로드 시 접근 거부"],
       "servingMode": { "servingType": "ON_DEMAND", "modelId": "cohere.embed-v4.0" },
       "compartmentId": "<OCI_COMPARTMENT_OCID>",
       "inputType": "SEARCH_DOCUMENT",
       "truncate": "END",
       "outputDimensions": 1024
     }
     ```

  4. **Execute step**.
- **Success:** the output has `embeddings` with one list of 1024 numbers and `modelId` `cohere.embed-v4.0`.
- **If it fails:** stop here and report the status and message; nothing else in this phase works without embeddings.
  - 401 or 403 with the same credential that works for chat: the API key may not be accepted by the embedding API. The fallback is a small embedding endpoint in the `backend` container that signs requests with the VM's instance principal; it is not built yet.
  - 404 or *model not found*: the model is not offered in that region or the URL path is wrong; send the model list from step 1.
  - 400 about `outputDimensions`: the model is not Embed 4; send the model ID.
- **Source:** Recorded (2026-12-21: 1024 numbers returned in us-chicago-1 with the API key; the playground showed only Chat).

> **Placeholders**
> - `<OCI_GENAI_EMBED_URL>`: `https://` + the host of `<OCI_GENAI_CHAT_URL>` (for example `inference.generativeai.<region>.oci.oraclecloud.com`) + `/20231130/actions/embedText`. Copy the host from the **URL** of `OCI GenAI - 초안 생성`.
> - `<OCI_REGION>`: the region identifier in the host of `<OCI_GENAI_CHAT_URL>`, for example `us-chicago-1`.
> - `<OCI_COMPARTMENT_OCID>`: the compartment the Generative AI policy covers. OCI Console → **Identity & Security** → **Compartments** → that compartment → **OCID** → **Copy**.
> - `<OCI_GENAI_CHAT_URL>`: see [Phase 5D, step 5D.7](phase-5d.md#5d7-ask-oci-generative-ai).

### 5I.2 Check pgvector and the tables

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** check what [Phase 2, step 2.7](phase-2.md#27-create-every-table) made.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT extversion FROM pg_extension WHERE extname = 'vector';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT count(*) FROM pg_tables WHERE tablename LIKE 'similar%';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT similar_enabled, similar_comment_enabled FROM alert_setting;"
  ```

- **Success:** `1.0.0`, `4`, `f|f` (both switches off).
- **If it fails:** an empty first line or an error about a missing table or column: do [Phase 2, step 2.7](phase-2.md#27-create-every-table).
- **Source:** Recorded (2026-12-22, PostgreSQL 17 container with these files).

### 5I.3 Set the bot account ID

The workflows leave comments by `opsflow-bot` out of every AI input. They read its account ID from the database, because the Jira tokens of `opsflow-bot` have no user scope and `/rest/api/3/myself` answers 401 *scope does not match*.

- **Where:** Jira, then VM shell in `<OPS_DIR>`.
- **Do:** copy the account ID, then paste the block with it.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  echo "UPDATE alert_setting SET jira_bot_account_id = :'bot', updated_at = now() WHERE id = 1;" \
    | sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow -v bot='<JIRA_BOT_ACCOUNT_ID>'
  ```

- **Success:** `UPDATE 1`.
- **If it fails:** `violates check constraint`: the account ID has a space or a stray character. `syntax error at or near ":"`: the statement was passed with `-c`, which does not substitute variables; pipe it in as above.
- **Source:** Recorded.

> **Placeholder** `<JIRA_BOT_ACCOUNT_ID>`: the Jira account ID of `opsflow-bot`. Open an issue registered through the intake web (its reporter is `opsflow-bot`), click the reporter's name, and copy the part of the address after `/jira/people/` up to, not including, any `?` (for example `712020:` followed by a UUID). Do not commit it.

### 5I.4 Build the card workflow

- **Where:** n8n → `opsflow-similar-card` from step 5I.1.
- **Do:** add the nodes in the order of *Workflows at a glance*. Code nodes are *Run Once for All Items*, JavaScript, with the whole file pasted.
  1. `Postgres - 카드 설정 읽기`: **Postgres** → *Execute a SQL query*, credential `opsflow-postgres`, **Query** (fixed text) [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql).
  2. `If - 기능 켜짐`: `{{ $json.similar_enabled }}` → **Boolean** → *is true*.
  3. `Code - 카드 검색 조건` on the true side: [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js). It turns the saved position into a relative JQL time such as `-35m`.
  4. `Jira - 바뀐 이슈 검색`: **HTTP Request**, **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`, **Send Body** on, *JSON*, *Using JSON*, **Expression**:

     ```text
     {{ JSON.stringify({ jql: 'project = <JIRA_PROJECT_KEY> AND updated >= "' + $json.since_jql + '" ORDER BY updated ASC', fields: ['*all'], expand: 'names', maxResults: 50 }) }}
     ```

  5. `Code - 카드 후보 정리`: [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js). Then `If - 바뀐 이슈 있음`.
  6. `Jira - 댓글 조회`: **HTTP Request**, `GET`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=100`, same credential. **Add option** → **Batching** `10` per `1000` ms. **Settings** → **On Error** *Continue*.
  7. `Code - 카드 요청 구성`: [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js). Then `If - 만들 카드 있음`.
  8. `OCI GenAI - 카드 요약`: copy `OCI GenAI - 이슈 분석` from `opsflow-followup-alert` (URL `<OCI_GENAI_CHAT_URL>`, `opsflow-genai-api-key`, Body Expression `{{ JSON.stringify($json.genai_body) }}`, Batching `5` per `1000` ms, Timeout `60000`, On Error *Continue*).
  9. `Code - 카드 결과 정리`: [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js). Then `If - 저장할 카드 있음`.
  10. `OCI GenAI - 카드 임베딩` from step 5I.1: change the body to **Expression**, Timeout `60000`, On Error *Continue*:

      ```text
      {{ JSON.stringify(Object.assign({}, $json.embed_body, { compartmentId: '<OCI_COMPARTMENT_OCID>' })) }}
      ```

  11. `Code - 카드 저장 SQL`: [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js). Connect the false sides of the three `If - … 있음` nodes to it as well.
  12. `Postgres - 카드 저장`: *Execute a SQL query*, `opsflow-postgres`, **Query** (Expression) `{{ $json.sql }}`.
  13. Add **Schedule Trigger** `Schedule - 30분마다`: **Trigger Interval** *Minutes*, `30`. Connect it and `Trigger manually` to `Postgres - 카드 설정 읽기`. **Save**; do not publish yet.
- **Success:** the workflow saves without red nodes.
- **If it fails:** a Code node says a node name is missing: names must match exactly, including spaces.
- **Source:** Reconstructed (Code nodes run locally with mock inputs).

> **Placeholders** `<JIRA_API_BASE>` and `<JIRA_PROJECT_KEY>`: as in [Phase 5B](phase-5b.md); copy them from `Jira - 후보 검색` in `opsflow-followup-alert`.

### 5I.5 Make the cards (backfill)

- **Where:** VM shell, then n8n.
- **Do:**
  1. Turn the feature on (comments stay off):

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_enabled = true, updated_at = now() WHERE id = 1;"
     ```

  2. In `opsflow-similar-card` click **Execute workflow** (manual trigger). Repeat until `Code - 카드 후보 정리` returns `skip: true` with `no_changed_issues`, or until `Postgres - 카드 저장` shows `saved: 0` twice.
  3. Check the cards:

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT issue_key, issue_state, request_type, target, symptom, record_quality FROM similar_issue_card ORDER BY updated_at DESC LIMIT 10;"
     ```

- **Success:** each run makes up to 30 cards; the table lists the issues of the space with a short target and symptom and no names. A second run right after the last one makes no new cards.
- **If it fails:** `failed` items in `Code - 카드 저장 SQL` say why (comments not read, AI answer, embedding); those issues are read again in the next run. A card that names a person or customer: send the issue key and the card.
- **Source:** Reconstructed (locally: three synthetic issues made three cards; a second run made none; a comment by the bot account was left out).

### 5I.6 Build the suggestion workflow

- **Where:** n8n → **Create** ▾ → **Workflow** `opsflow-similar-suggest`; **Settings** → **Timezone** `Asia/Seoul`.
- **Do:** add the nodes in the order of *Workflows at a glance*, Code nodes as in 5I.4.
  1. `Postgres - 제안 설정 읽기`: **Query** (fixed text) [`suggest-settings.sql`](../../workflows/opsflow-similar-suggest/suggest-settings.sql).
  2. `If - 기능 켜짐`: copy it from the card workflow.
  3. `Jira - 신규 이슈 검색`: `POST` `<JIRA_API_BASE>/rest/api/3/search/jql`, fixed JSON:

     ```json
     {
       "jql": "project = <JIRA_PROJECT_KEY> AND created >= -1d AND statusCategory != Done ORDER BY created ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 20
     }
     ```

  4. `Code - 제안 대상 고르기` ([`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js)), `If - 제안 대상 있음`, then `OCI GenAI - 신규 이슈 분석` (copy of `OCI GenAI - 카드 요약`).
  5. `Code - 신규 이슈 정리` ([`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js)), `If - 정리된 이슈 있음`, then `OCI GenAI - 질의 임베딩` (copy of `OCI GenAI - 카드 임베딩`, same Body Expression).
  6. `Code - 후보 검색 SQL` ([`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js)), `If - 검색할 이슈 있음`, then `Postgres - 후보 검색`: **Query** (Expression) `{{ $json.sql }}`; **Settings** → **Always Output Data** on.
  7. `Code - 1차 비교 요청` ([`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js)), `If - 비교할 후보 있음`, `OCI GenAI - 1차 비교` (copy of `OCI GenAI - 카드 요약`).
  8. `Code - 1차 결과 정리` ([`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js)), `If - 확인할 후보 있음`, then `Jira - 후보 원본 조회`: `GET`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=*navigable,comment&expand=names`, `opsflow-jira-bot-work`, On Error *Continue*.
  9. `Code - 2차 확인 요청` ([`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js)), `OCI GenAI - 2차 확인` (copy of `OCI GenAI - 카드 요약`).
  10. `Code - 댓글 구성` ([`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js)). Connect the false sides of the five `If - … 있음` nodes to it.
  11. `If - 댓글 남김`, then `Jira - 제안 댓글 등록`: `POST`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment`, `opsflow-jira-bot-work`, **Send Body** on, *JSON*, *Using JSON*, **Expression** `{{ JSON.stringify($json.comment_body) }}`; Batching `5` per `1000` ms; On Error *Continue*.
  12. `Code - 기록 SQL` ([`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js)); connect the false side of `If - 댓글 남김` to it too. Then `Postgres - 처리 결과 기록`: **Query** (Expression) `{{ $json.sql }}`.
  13. `Schedule - 5분마다` (*Minutes*, `5`) and `Trigger manually`, both to `Postgres - 제안 설정 읽기`. **Save**.
- **Success:** the workflow saves without red nodes.
- **If it fails:** as in 5I.4.
- **Source:** Reconstructed (Code nodes and SQL run locally with mock inputs: dry run, comment, follow-up once, failure and one retry).

### 5I.7 Try with synthetic issues (dry run)

- **Where:** Jira request space, then n8n.
- **Do:**
  1. Make sure two synthetic issues with a recorded fix exist and have cards (5I.5), for example `[A고객사] 버킷 객체 다운로드 시 403`, resolved with comments *정책에 예전 그룹 이름이 남아 있음* and *정책에 새 그룹 추가 후 해결*. Run the card workflow once after adding them.
  2. Register a new synthetic issue with the same symptom for the same customer and one for another customer, for example `[B고객사] 버킷 파일 다운로드가 403으로 실패`.
  3. In `opsflow-similar-suggest` click **Execute workflow**.
  4. Open `Code - 댓글 구성` → output → `preview` → `text`.
- **Success:** `preview` holds a comment that starts `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.`, puts the resolved issue under *같은 고객사 사례* or *다른 고객사 사례* with its link, grade, cause and fix, and shows no customer name for other customers. `Postgres - 처리 결과 기록` shows `runs_saved` ≥ 1; a second run right after handles nothing. Nothing is written to Jira.
- **If it fails:** `Postgres - 후보 검색` returns nothing: the cards are missing or were made with another embedding model; run 5I.5. `failed` in `similar_issue_run` (`SELECT * FROM similar_issue_run;`) says which step failed; failed issues are tried again in the next runs, up to three more times; one that still fails is tagged `유사 이슈 확인 실패` in the next morning briefing.
- **Source:** Reconstructed.

### 5I.8 Check the matches and publish

- **Do:**
  1. With synthetic data prepare ten new issues with a known right answer and three whose titles look alike but whose problem differs. Run the suggestion workflow and compare `preview` with the answers.
  2. Pass: at least 8 of the 10 find the right case, and at most one wrong case is shown overall. If not, send the issue keys and `preview` texts; the prompts are adjusted before going on.
  3. **Publish** both workflows. **Version name** `v1.0.0 - 유사 이슈 카드 추가` and `v1.0.0 - 유사 이슈 제안 추가(댓글 끔)`; **Describe changes** `새 워크플로: 이슈 카드와 벡터 30분마다 갱신` and `새 워크플로: 신규 이슈 유사 사례 검색, 댓글은 dry run`.
- **Success:** both appear as published; the card workflow runs every 30 minutes and the suggestion workflow every 5 minutes without errors in **Executions**.
- **Source:** Publish recorded (2026-12-21). Sub-steps 1 and 2 are not done yet.

### 5I.9 Turn comments on

The morning briefing and the daytime checks read Jira comments. The queries of [Phase 5D, step 5D.2](phase-5d.md) and [Phase 5E, step 5E.5](phase-5e.md) already pass the bot account, so its comments do not count as engineers' records. Check that, then turn the comments on.

- **Where:** n8n, Jira, then VM shell in `<OPS_DIR>`.
- **Do:**
  1. In `opsflow-followup-alert` and `opsflow-followup-checkpoint` open `Postgres - 알림 설정 읽기` and click **Execute step**.
  2. Jira → the request space → **Space settings** → **Permissions**: *Add comments* includes the group or role that `opsflow-bot` is in.
  3. Paste the block.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
  ```

- **Success:** both nodes show `jira_bot_account_id` filled, and the alert one also shows `bot_touch` (`{}` until the first follow-up comment). `UPDATE 1`. The next new issue with a match gets a comment by `opsflow-bot` within 5 minutes, and `similar_issue_run` shows `commented` for it.
- **If it fails:** `jira_bot_account_id` is empty: do 5I.3. The field is missing: the **Query** is not the one of 5D.2 or 5E.5. `failed` with `403` in `similar_issue_run.detail`: sub-step 2. To stop comments again, run the same `UPDATE` with `false`.
- **What is left out:** comments by `opsflow-bot` are left out of the AI input, the comment count and the last comment time, so *no first record*, *record gap* and the promise check look only at people's comments. When a follow-up comment by `opsflow-bot` is the last change of an issue, the three-day rule counts from the last time the issue's card changed (people's records), not from the comment. Issues already handled as `dry_run` get no comment. A new issue whose suggestion still fails after three retries (`failed`, `attempts` 4, field `similar_failed` of the query) is tagged `유사 이슈 확인 실패` once, in the next morning briefing; with `ai_enabled = false` only issues already listed in the briefing show the tag.
- **Source:** Recorded: sub-step 1 (2026-12-22); comments on and the first real comments (2026-12-24, two similar issues of one customer registered minutes apart, each listed as the other's case).

### 5I.10 Switch to flow cards

Cards made before this step have no purpose or process, so a backup request could be matched with a bucket-creation issue on the same bucket. This step adds the two columns, updates both workflows and remakes every card. Comments stay off until the new cards are checked.

- **Where:** VM shell in `<OPS_DIR>`, then the n8n editor.
- **Do:**
  1. Turn comments off and add the columns (block 1).
  2. In n8n open `opsflow-similar-card`. Paste the new code of [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js), [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js) and [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js) into `Code - 카드 요청 구성`, `Code - 카드 결과 정리` and `Code - 카드 저장 SQL`. Or import the workflow again from [`workflows/setup.html`](../../workflows/setup.html) (5I.0b).
  3. In `opsflow-similar-suggest` paste [`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js), [`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js), [`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js), [`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js), [`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js), [`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js) and [`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js) into the Code nodes of the same name (the comment at the top of each file names the node).
     Then open `Jira - 후보 원본 조회` and change the end of the **URL** (Expression) from `?fields=summary,description,status,resolutiondate,comment` to `?fields=*navigable,comment&expand=names`, so the case title and the customer name can be shown. The whole field reads `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=*navigable,comment&expand=names`, with `<JIRA_API_BASE>` as it already is in the node.
  4. **Publish** both. **Version name:** look up the last version in **Publish Timeline** and raise Y, for example `v1.3.0 - 흐름 카드(작업 목적·진행 흐름) 추가` and `v1.3.0 - 유사 판단에 작업 목적·댓글 흐름 반영`. **Describe changes:** `Code - 카드 요청 구성/결과 정리/저장 SQL: 작업 목적·진행 흐름 칸, 카드 버전 v2` and `Code 7개·후보 원본 조회 URL: 신규 이슈 댓글 읽기, 오류 코드 검색, 1차 5건·2차 엄격, 대상+목적 기준, 근거 문장, 제목·고객사 표시`.
  5. Remake the cards (block 2). The card workflow remakes up to 30 cards per run, so a space of 300 issues takes about five hours; to go faster click **Execute workflow** in `opsflow-similar-card` a few times.
  6. Check with synthetic issues as in 5I.7 and 5I.8: one pair with the same target and a different purpose (must not be shown) and one pair with the same purpose (must be shown). Then turn comments on (block 3).
- **Paste:**

  Block 1:

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = false, updated_at = now() WHERE id = 1;"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0014_similar_flow_card.sql
  ```

  Block 2:

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE similar_card_cursor SET since = '2000-01-01';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT count(*) FILTER (WHERE purpose <> '') AS flow_cards, count(*) AS all_cards FROM similar_issue_card;"
  ```

  Block 3:

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
  ```

- **Success:** block 1 shows `UPDATE 1`, `BEGIN`, `ALTER TABLE`, `COMMIT`. Both workflows publish without errors. After block 2, `flow_cards` grows run by run until it is close to `all_cards` (cards of issues with too little text can keep an empty purpose). In the check, `preview` leaves out the different-purpose pair and shows the same-purpose pair with a one-sentence reason (`유사 판단 근거: 둘 다 …`). Block 3 shows `UPDATE 1`.
- **If it fails:** `column "purpose" … already exists`: 0014 was already applied; go on. `column "purpose" does not exist` in `Postgres - 카드 저장` or `Postgres - 후보 검색`: block 1 was not run on this database. `flow_cards` stays at 0: the card workflow still has the old `Code - 카드 요청 구성` (no `CARD_VERSION`); paste it again and publish. Executions show `GenAI 호출 실패` with `429`: too many calls at once; wait for the next runs.
- **While cards are being remade:** old cards have an empty purpose. The code does not count a field the card does not have, so an old card can only pass on an error code or on symptom; this is why comments stay off until `flow_cards` is close to `all_cards`.
- **Source:** Checked locally (2026-12-25, PostgreSQL with pgvector and synthetic cards): 0014 applies; all cards are remade after the version change; the error-code search adds a far card with the same code ignoring case and spaces; a new issue with engineer comments puts them in the AI input and leaves out bot comments; a same-target, different-purpose candidate that the AI graded *worth a look* on target alone is dropped by the code. Recorded on the operations VM (2026-12-25): sub-steps 1 to 6: comments off, 0014, both workflows pasted and published; cursor reset and 56 of 57 cards remade with a purpose (the last one had too little text); the new issue that had been shown a same-target, different-task case was run again with comments off and came out `no_match`; comments back on. Not yet seen in operation: a new-format comment on a real match.

## Exit check

The card table covers the issues of the space; a new synthetic issue gets a dry-run comment with the right past case within 5 minutes; nothing is written to Jira.

## What comes next (not in this phase)

- **Measure the matches:** the 5I.8 check with ten known answers, and an alias list for customer names written in English.

## Notes

- **Turn off:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;` Cards stay; nothing else changes.
- **Remove:** `DROP TABLE similar_issue_link, similar_issue_run, similar_issue_card, similar_card_cursor; ALTER TABLE alert_setting DROP COLUMN similar_enabled, DROP COLUMN similar_comment_enabled;` The cards can always be made again from Jira.
- **Another embedding model:** cards made with one model are not compared with another (`embed_model`). After a change set `UPDATE similar_card_cursor SET since = '2000-01-01';` and `DELETE FROM similar_issue_card;`, then run 5I.5 again.
- **Limits** (top of each Code file): 30 cards per run, 5 new issues per run, 30 candidates plus 5 with the same error code, 5 picks in the first check, 3 cases in the comment, 10 follow-ups per run.
- **Card version:** when the card prompt or fields change, raise `CARD_VERSION` in `code-card-request.js` and reset the cursor (5I.10 block 2); every card is remade.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-25):** 일부 검증. 두 워크플로가 운영에서 돌고, 2026-12-24부터 댓글이 켜져 있습니다(5I.9). 운영에서 본 문제: 대상은 같지만 다른 작업인 사례가 제안됨. 이를 고치는 5I.10(흐름 카드)을 2026-12-25 운영 VM에 적용했습니다(댓글 끄기, 0014, 두 워크플로 Publish, 카드 다시 만들기, 미리보기 확인, 댓글 다시 켜기). 재지 않음: 찾은 사례의 품질(5I.8). 실제 고객 이슈는 PR-04 대상입니다.
- **추가하는 것:** 요청 스페이스에 신규 이슈가 등록되면 같은 고객사와 다른 고객사의 비슷한 이슈를 찾아, 신규 이슈에 Jira 댓글 하나를 남깁니다. 사례마다 어떻게 해결했는지(진행 중이면 어디까지 했는지)와 링크를 적습니다. 그 댓글의 진행 중 사례가 나중에 해결되면 원인과 조치를 담은 후속 댓글을 한 번 남깁니다. 요구사항은 [2B](../requirements.md#2b-유사-이슈와-조치-제안)의 SG-01~09입니다.
- **방식:** 워크플로 두 개입니다.
  - `opsflow-similar-card`(30분마다)는 열린 이슈와 해결된 이슈 모두에 짧은 AI 카드와 검색용 벡터를 둡니다. 처음에는 모든 이슈를 읽고(백필), 그 뒤에는 제목, 본문, 상태, 해결, 엔지니어 댓글이 바뀐 이슈만 다시 만듭니다.
  - `opsflow-similar-suggest`(5분마다)는 신규 이슈를 이미 달린 엔지니어 댓글까지 포함해 같은 모양으로 정리합니다. 벡터 검색으로 가까운 카드 30개에 오류 코드가 같은 카드를 최대 5개 더해, AI가 최대 5건을 넓게 고르게 합니다. 고른 건의 원본과 엔지니어 댓글을 Jira에서 다시 읽어 AI가 엄격하게 한 번 더 확인하고, 댓글에는 최대 3건을 보여 줍니다. 신규 이슈의 임시 카드도 바로 저장해서, 함께 또는 연달아 등록된 신규 이슈끼리 카드 워크플로를 기다리지 않고 서로 찾습니다. 임시 카드는 카드 워크플로가 다음 실행에서 정식 카드로 바꿉니다.
- **처음에는 댓글을 꺼 둡니다.** `similar_comment_enabled = false`이면 댓글을 만들어 n8n 실행 결과에만 보여 줍니다(dry run). 댓글은 아침 브리핑, 업무 중 확인, 3영업일 규칙이 `opsflow-bot` 댓글을 빼는지(SG-07) 확인한 뒤 5I.9에서 켭니다.
- **흐름 카드(5I.10):** 카드마다 대상과 증상에 더해 *작업 목적*(무엇을 하려는지, 예: 버킷 백업 설정, 버킷 생성과 접근 권한 설정)과 *진행 흐름*(확인한 제약, 제외한 방안과 이유, 정한 방향)을 엔지니어 댓글에서 읽어 담습니다. 대상이 같아도 작업 목적이 다르면 다른 작업입니다.
- **등급은 코드로 한 번 더 확인:** `Code - 댓글 구성`이 AI가 매긴 등급을 맞은 항목과 대조합니다. 대상과 작업 목적(또는 증상)이 함께 같거나, 대상은 달라도 오류 코드가 같을 때만 보여 줍니다. 작업 요청끼리는 작업 목적(또는 오류 코드)이 같아야 합니다. *같은 문제*는 여기에 오류 코드나 계기 중 하나도 같아야 하고, 아니면 *참고할 만함*입니다. 판단은 신규 이슈에 있는 정보로 하고, 후보의 흐름은 다른 작업을 빼고 보여 줄 내용을 고르는 데만 씁니다. 2차 확인은 원인, 조치, 진행 내용을 후보 자신의 기록에서만 가져오고, 근거를 한 문장으로 씁니다. 사례마다 제목을, 다른 고객사 사례에는 고객사 이름도 보여 주며, 둘 다 코드가 Jira 원본에서 가져옵니다. 고객사 이름은 AI에 보내지 않고, 제목은 전처럼 `[고객사]` 머리말을 떼고 연락처·이름을 가린 것만 AI에 보냅니다.
- **AI에 보내기 전:** Jira 멘션 이름은 `@MSP담당N`으로, 본문에 그냥 적힌 이메일, 전화번호, IP 주소, OCID는 `[이메일]`, `[전화번호]`, `[IP]`, `[OCID]`로 바꿉니다. 링크(Jira 주소 포함)는 `[링크]`로 바꿉니다. 관리자 페이지에 등록된 고객사 이름(`alert_route`)은 `[고객사]`로, OpsFlow 회원 표시 이름은 `[담당자]`로 바꾸며 띄어쓰기 차이는 무시합니다. 직함이 붙은 이름(예: `<NAME> 선임`, `<NAME>님`)과 고객사 이름 바로 뒤의 이름은 `[이름]`으로 바꿉니다. 등록되지 않은 고객사 줄임말과 직함 없이 적힌 이름은 남을 수 있습니다.
- **저장하는 것:** 이슈마다 카드와 벡터 하나, 그리고 제안의 상태값(`similar_issue_run`, `similar_issue_link`)만 저장합니다. 제안 내용, 이슈 본문, 댓글은 저장하지 않습니다.

### 시작 전에

- `<OPS_DIR>`의 VM 셸과 n8n 편집기.
- 아침 브리핑(Phase 5D)이 동작하므로 n8n에 `opsflow-genai-api-key`, `opsflow-jira-bot-work`, `opsflow-postgres`가 있습니다.
- 저장소 복사본을 최신으로 받습니다: `git -C ~/opsflow-repo pull --ff-only`.
- 소스 파일은 영어 부분의 *Before you start* 목록과 같습니다.

> **참고** `<OPS_DIR>`: Compose 프로젝트 폴더([Phase 2의 2.1](phase-2.md#한국어)).

### 워크플로 한눈에 보기

노드 순서는 영어 부분의 *Workflows at a glance*와 같습니다. 모든 `If - … 있음`과 `If - 댓글 남김`의 조건은 `{{ $json.skip === true }}` → **Boolean** → *is false*입니다. 할 일이 없으면 Code 노드가 `{ skip: true }` 하나를 돌려주고, 각 워크플로의 마지막 Code 노드가 앞 노드 결과를 모아 읽으므로 실행마다 한 경로만 그 노드에 닿습니다.

- 카드 워크플로: `If - … 있음`의 false 쪽은 모두 `Code - 카드 저장 SQL`로 갑니다.
- 제안 워크플로: `If - … 있음`의 false 쪽은 모두 `Code - 댓글 구성`으로, `If - 댓글 남김`의 false 쪽은 `Code - 기록 SQL`로 갑니다.

### 단계

#### 5I.0 GenAI API 키와 정책 만들기

[Phase 3](phase-3.md#한국어)에서 n8n 자격 증명을 만들기 전에 이 단계를 합니다. OpsFlow의 모든 AI 호출(초안, 브리핑, 업무 중 확인, 유사 이슈)이 이 키 하나를 씁니다.

- **화면:** OCI Generative AI를 쓸 수 있는 리전(추론 리전)의 OCI 콘솔.
- **할 일:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`, **Compartment**는 정책을 둘 컴파트먼트, **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2`(교체용 예비). 만료일은 관리할 수 있는 날짜로 정하고 key two를 더 늦게 둡니다(기본값은 3개월). **Create** 후 key one의 secret을 바로 복사합니다. 한 번만 보입니다. n8n 자격 증명에만 넣습니다.
  2. 만든 키를 열어 OCID를 복사합니다(**OCID** → **Copy**).
  3. **Identity & Security** → **Policies** → **Create Policy**, 이름 `opsflow-genai-policy`, **Show manual editor**를 켜고 아래 두 문장을 붙여 넣습니다.
- **붙여 넣을 내용:**

     ```text
     allow any-user to use generative-ai-chat in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     allow any-user to use generative-ai-text-embedding in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     ```

- **성공 시:** 키가 *Active*이고 정책에 문장 두 개가 있습니다. 키가 실제로 되는지는 [Phase 4](phase-4.md#한국어)의 첫 AI 초안과 5I.1에서 확인합니다.
- **실패 시 확인:** 나중에 호출이 401·403: 정책의 컴파트먼트가 호출에 쓰는 컴파트먼트와 다르거나 OCID가 틀렸습니다. secret을 잃어버림: **API keys** → 키 → key one을 교체(rotate)하고 새 secret을 복사합니다.
- **나중에 키를 바꿀 때:** 같은 방법으로 새 키를 만들고 정책에 그 OCID를 추가합니다. n8n 자격 증명 `opsflow-genai-api-key`의 **Token**을 바꾸고 **Save**한 뒤, 가상 문의로 AI 초안을 한 번 만들어 보고 나서 이전 키를 **Deactivate**합니다.
- **근거:** 기록됨(2026-12-21: 키, 문장 두 개, AI 초안 동작).

> **참고**
> - `<COMPARTMENT_NAME>`: 호출에 넣는 OCID의 컴파트먼트. OCI 콘솔 → **Identity & Security** → **Compartments**. 하위 컴파트먼트는 `parent:child`처럼 경로로 쓰거나, `compartment <COMPARTMENT_NAME>` 대신 `compartment id <OCID>`를 씁니다.
> - `<GENAI_KEY_OCID>`: 2번에서 복사한 OCID.

#### 5I.0b 워크플로 붙여 넣기 (빠른 방법)

- **화면:** Phase 3 [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 붙여 넣기 화면, 이어서 n8n.
- **할 일:** `opsflow-similar-card`와 `opsflow-similar-suggest`를 워크플로 두 개로 붙여 넣습니다. 이어서 5I.2, 5I.3, 5I.5, 5I.7과 그 뒤 단계를 합니다. 5I.1, 5I.4, 5I.6은 건너뜁니다. 임베딩 모델이 답하는지는 5I.5의 첫 실행에서 함께 확인되고, 실패하면 5I.1의 실패 설명을 봅니다.
- **성공 시:** 노드 17개와 27개, 빨간 경고 없음.
- **실패 시 확인:** [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 빨간 경고 설명을 봅니다.
- **근거:** 실행함(2026-12-22): 빈 n8n 3.4.4에 붙여 넣고 가짜 Jira·GenAI·Slack 서버로 끝까지 실행. 실제 서비스와는 연결하지 않음.

#### 5I.1 임베딩 모델과 API 키 확인

- **화면:** OCI 콘솔, 그다음 n8n.
- **할 일:**
  1. `<OCI_GENAI_CHAT_URL>`의 추론 리전에 **Cohere Embed 4**(`cohere.embed-v4.0`)가 있는지 확인합니다. 콘솔 Playground에는 **Chat**만 보일 수 있습니다. 그때는 **Cloud Shell**에서 `oci generative-ai model-collection list-models --region <OCI_REGION> --compartment-id <OCI_COMPARTMENT_OCID> --capability TEXT_EMBEDDINGS --query 'data.items[].["display-name","lifecycle-state"]' --output table`을 실행합니다. 2~4번이 같은 것을 시험하므로 바로 넘어가도 됩니다.
  2. n8n → **Overview** → **Create** ▾ → **Workflow**, 이름 `opsflow-similar-card`. **Settings** → **Timezone** `Asia/Seoul` → **Save**.
  3. **Manual Trigger**(`Trigger manually`)를 넣고 뒤에 **HTTP Request**를 `OCI GenAI - 카드 임베딩`이라는 이름으로 추가합니다. **Method** `POST`, **URL** `<OCI_GENAI_EMBED_URL>`, **Authentication** `opsflow-genai-api-key`(`OCI GenAI - 초안 생성`과 같음), **Send Body** 켬, *JSON*, *Using JSON*, 이 시험에만 쓰는 고정 JSON:

     ```json
     {
       "inputs": ["버킷 객체 다운로드 시 접근 거부"],
       "servingMode": { "servingType": "ON_DEMAND", "modelId": "cohere.embed-v4.0" },
       "compartmentId": "<OCI_COMPARTMENT_OCID>",
       "inputType": "SEARCH_DOCUMENT",
       "truncate": "END",
       "outputDimensions": 1024
     }
     ```

  4. **Execute step**을 누릅니다.
- **성공 시:** 출력의 `embeddings`에 숫자 1024개짜리 목록 하나가 있고 `modelId`가 `cohere.embed-v4.0`입니다.
- **실패 시 확인:** 여기서 멈추고 상태 코드와 메시지를 알려 주세요. 임베딩이 안 되면 이 Phase의 나머지가 동작하지 않습니다.
  - 채팅에서는 되는 같은 자격 증명으로 401·403: 임베딩 API가 API 키를 받지 않을 수 있습니다. 대안은 `backend` 컨테이너에 VM의 인스턴스 주체로 서명하는 작은 임베딩 엔드포인트를 두는 것이고, 아직 만들지 않았습니다.
  - 404나 *model not found*: 그 리전에 모델이 없거나 URL 경로가 틀렸습니다. 1번의 모델 목록을 알려 주세요.
  - `outputDimensions` 관련 400: Embed 4가 아닙니다. 모델 ID를 알려 주세요.
- **근거:** 기록(2026-12-21: us-chicago-1에서 API 키로 숫자 1024개 반환. Playground에는 Chat만 보임).

> **참고**
> - `<OCI_GENAI_EMBED_URL>`: `https://` + `<OCI_GENAI_CHAT_URL>`의 호스트(예: `inference.generativeai.<region>.oci.oraclecloud.com`) + `/20231130/actions/embedText`. 호스트는 `OCI GenAI - 초안 생성`의 **URL**에서 복사합니다.
> - `<OCI_REGION>`: `<OCI_GENAI_CHAT_URL>` 호스트에 든 리전 식별자. 예: `us-chicago-1`.
> - `<OCI_COMPARTMENT_OCID>`: Generative AI 정책이 적용된 컴파트먼트. OCI 콘솔 → **Identity & Security** → **Compartments** → 해당 컴파트먼트 → **OCID** → **Copy**.
> - `<OCI_GENAI_CHAT_URL>`: [Phase 5D, 5D.7](phase-5d.md#5d7-oci-generative-ai에-묻기)을 보세요.

#### 5I.2 pgvector와 테이블 확인

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)에서 만든 것을 확인합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT extversion FROM pg_extension WHERE extname = 'vector';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT count(*) FROM pg_tables WHERE tablename LIKE 'similar%';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc "SELECT similar_enabled, similar_comment_enabled FROM alert_setting;"
  ```

- **성공 시:** `1.0.0`, `4`, `f|f`(두 스위치 모두 꺼짐).
- **실패 시 확인:** 첫 줄이 비어 있거나 테이블·컬럼이 없다는 오류: [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)을 합니다.
- **근거:** 기록됨(2026-12-22, 이 파일들로 띄운 PostgreSQL 17 컨테이너).

#### 5I.3 봇 계정 ID 넣기

워크플로는 `opsflow-bot`이 쓴 댓글을 모든 AI 입력에서 뺍니다. `opsflow-bot`의 Jira 토큰에는 사용자 정보 권한이 없어 `/rest/api/3/myself`가 401 *scope does not match*를 돌려주므로, 계정 ID를 DB에서 읽습니다.

- **화면:** Jira, 이어서 `<OPS_DIR>`의 VM 셸.
- **할 일:** 계정 ID를 복사한 뒤 아래 블록에 넣어 붙여 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  echo "UPDATE alert_setting SET jira_bot_account_id = :'bot', updated_at = now() WHERE id = 1;" \
    | sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow -v bot='<JIRA_BOT_ACCOUNT_ID>'
  ```

- **성공 시:** `UPDATE 1`.
- **실패 시 확인:** `violates check constraint`: 계정 ID에 공백이나 다른 문자가 섞였습니다. `syntax error at or near ":"`: `-c`로 넘기면 변수가 치환되지 않습니다. 위처럼 파이프로 넘깁니다.
- **근거:** 기록됨.

> **참고** `<JIRA_BOT_ACCOUNT_ID>`: `opsflow-bot`의 Jira 계정 ID. 접수 웹으로 등록한 이슈(보고자가 `opsflow-bot`)를 열고 보고자 이름을 눌러, 주소의 `/jira/people/` 뒤부터 `?` 앞까지를 복사합니다(예: `712020:` 뒤에 UUID). 커밋하지 않습니다.

#### 5I.4 카드 워크플로 만들기

- **화면:** n8n → 5I.1에서 만든 `opsflow-similar-card`.
- **할 일:** *워크플로 한눈에 보기* 순서대로 노드를 넣습니다. Code 노드는 모두 *Run Once for All Items*, JavaScript이고 파일 전체를 붙여 넣습니다.
  1. `Postgres - 카드 설정 읽기`: **Postgres** → *Execute a SQL query*, Credential `opsflow-postgres`, **Query**(고정 텍스트) [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql).
  2. `If - 기능 켜짐`: `{{ $json.similar_enabled }}` → **Boolean** → *is true*.
  3. true 쪽에 `Code - 카드 검색 조건`: [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js). 저장된 위치를 `-35m` 같은 상대 시간으로 바꿉니다.
  4. `Jira - 바뀐 이슈 검색`: **HTTP Request**, **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression**:

     ```text
     {{ JSON.stringify({ jql: 'project = <JIRA_PROJECT_KEY> AND updated >= "' + $json.since_jql + '" ORDER BY updated ASC', fields: ['*all'], expand: 'names', maxResults: 50 }) }}
     ```

  5. `Code - 카드 후보 정리`: [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js). 이어서 `If - 바뀐 이슈 있음`.
  6. `Jira - 댓글 조회`: **HTTP Request**, `GET`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=100`, 같은 Credential. **Add option** → **Batching** `10`개, `1000` ms. **Settings** → **On Error** *Continue*.
  7. `Code - 카드 요청 구성`: [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js). 이어서 `If - 만들 카드 있음`.
  8. `OCI GenAI - 카드 요약`: `opsflow-followup-alert`의 `OCI GenAI - 이슈 분석`을 복사합니다(URL `<OCI_GENAI_CHAT_URL>`, `opsflow-genai-api-key`, Body Expression `{{ JSON.stringify($json.genai_body) }}`, Batching `5`개 `1000` ms, Timeout `60000`, On Error *Continue*).
  9. `Code - 카드 결과 정리`: [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js). 이어서 `If - 저장할 카드 있음`.
  10. 5I.1의 `OCI GenAI - 카드 임베딩`: Body를 **Expression**으로 바꾸고 Timeout `60000`, On Error *Continue*:

      ```text
      {{ JSON.stringify(Object.assign({}, $json.embed_body, { compartmentId: '<OCI_COMPARTMENT_OCID>' })) }}
      ```

  11. `Code - 카드 저장 SQL`: [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js). `If - … 있음` 세 개의 false 쪽도 여기에 연결합니다.
  12. `Postgres - 카드 저장`: *Execute a SQL query*, `opsflow-postgres`, **Query**(Expression) `{{ $json.sql }}`.
  13. **Schedule Trigger** `Schedule - 30분마다`: **Trigger Interval** *Minutes*, `30`. 이것과 `Trigger manually`를 `Postgres - 카드 설정 읽기`에 연결합니다. **Save**만 하고 아직 Publish하지 않습니다.
- **성공 시:** 빨간 노드 없이 저장됩니다.
- **실패 시 확인:** Code 노드가 노드 이름을 찾지 못한다고 하면 공백까지 이름이 정확히 같은지 봅니다.
- **근거:** 재구성(Code 노드는 가짜 입력으로 로컬 실행).

> **참고** `<JIRA_API_BASE>`, `<JIRA_PROJECT_KEY>`: [Phase 5B](phase-5b.md#한국어)와 같습니다. `opsflow-followup-alert`의 `Jira - 후보 검색`에서 복사합니다.

#### 5I.5 카드 만들기(백필)

- **화면:** VM 셸, 그다음 n8n.
- **할 일:**
  1. 기능을 켭니다(댓글은 꺼진 채):

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_enabled = true, updated_at = now() WHERE id = 1;"
     ```

  2. `opsflow-similar-card`에서 **Execute workflow**(수동 실행)를 누릅니다. `Code - 카드 후보 정리`가 `no_changed_issues`와 함께 `skip: true`를 돌려주거나, `Postgres - 카드 저장`이 두 번 연속 `saved: 0`일 때까지 반복합니다.
  3. 카드를 확인합니다:

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT issue_key, issue_state, request_type, target, symptom, record_quality FROM similar_issue_card ORDER BY updated_at DESC LIMIT 10;"
     ```

- **성공 시:** 실행마다 카드가 최대 30개 생기고, 표에 스페이스의 이슈가 짧은 대상·증상과 함께 이름 없이 보입니다. 마지막 실행 직후 한 번 더 실행하면 새 카드가 없습니다.
- **실패 시 확인:** `Code - 카드 저장 SQL`의 `failed` 항목이 이유(댓글 못 읽음, AI 응답, 임베딩)를 알려 줍니다. 그 이슈는 다음 실행에서 다시 읽습니다. 카드에 사람이나 고객사 이름이 들어갔으면 이슈 키와 카드를 알려 주세요.
- **근거:** 재구성(로컬: 가상 이슈 3건에서 카드 3개, 두 번째 실행은 0개, 서비스 계정 댓글은 빠짐).

#### 5I.6 제안 워크플로 만들기

- **화면:** n8n → **Create** ▾ → **Workflow** `opsflow-similar-suggest`, **Settings** → **Timezone** `Asia/Seoul`.
- **할 일:** *워크플로 한눈에 보기* 순서대로 넣습니다. Code 노드는 5I.4와 같습니다.
  1. `Postgres - 제안 설정 읽기`: **Query**(고정 텍스트) [`suggest-settings.sql`](../../workflows/opsflow-similar-suggest/suggest-settings.sql).
  2. `If - 기능 켜짐`: 카드 워크플로에서 복사합니다.
  3. `Jira - 신규 이슈 검색`: `POST` `<JIRA_API_BASE>/rest/api/3/search/jql`, 고정 JSON:

     ```json
     {
       "jql": "project = <JIRA_PROJECT_KEY> AND created >= -1d AND statusCategory != Done ORDER BY created ASC",
       "fields": ["*all"],
       "expand": "names",
       "maxResults": 20
     }
     ```

  4. `Code - 제안 대상 고르기`([`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js)), `If - 제안 대상 있음`, `OCI GenAI - 신규 이슈 분석`(`OCI GenAI - 카드 요약` 복사).
  5. `Code - 신규 이슈 정리`([`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js)), `If - 정리된 이슈 있음`, `OCI GenAI - 질의 임베딩`(`OCI GenAI - 카드 임베딩` 복사, 같은 Body Expression).
  6. `Code - 후보 검색 SQL`([`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js)), `If - 검색할 이슈 있음`, `Postgres - 후보 검색`: **Query**(Expression) `{{ $json.sql }}`, **Settings** → **Always Output Data** 켬.
  7. `Code - 1차 비교 요청`([`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js)), `If - 비교할 후보 있음`, `OCI GenAI - 1차 비교`(`OCI GenAI - 카드 요약` 복사).
  8. `Code - 1차 결과 정리`([`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js)), `If - 확인할 후보 있음`, `Jira - 후보 원본 조회`: `GET`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=*navigable,comment&expand=names`, `opsflow-jira-bot-work`, On Error *Continue*.
  9. `Code - 2차 확인 요청`([`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js)), `OCI GenAI - 2차 확인`(`OCI GenAI - 카드 요약` 복사).
  10. `Code - 댓글 구성`([`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js)). `If - … 있음` 다섯 개의 false 쪽을 여기에 연결합니다.
  11. `If - 댓글 남김`, 이어서 `Jira - 제안 댓글 등록`: `POST`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment`, `opsflow-jira-bot-work`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression** `{{ JSON.stringify($json.comment_body) }}`, Batching `5`개 `1000` ms, On Error *Continue*.
  12. `Code - 기록 SQL`([`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js)). `If - 댓글 남김`의 false 쪽도 여기에 연결합니다. 이어서 `Postgres - 처리 결과 기록`: **Query**(Expression) `{{ $json.sql }}`.
  13. `Schedule - 5분마다`(*Minutes*, `5`)와 `Trigger manually`를 `Postgres - 제안 설정 읽기`에 연결하고 **Save**합니다.
- **성공 시:** 빨간 노드 없이 저장됩니다.
- **실패 시 확인:** 5I.4와 같습니다.
- **근거:** 재구성(Code 노드와 SQL을 가짜 입력으로 로컬 실행: dry run, 댓글, 후속 한 번, 실패와 한 번 재시도).

#### 5I.7 가상 이슈로 시험(dry run)

- **화면:** Jira 요청 스페이스, 그다음 n8n.
- **할 일:**
  1. 해결 기록이 있는 가상 이슈 두 건이 있고 카드가 만들어졌는지 확인합니다(5I.5). 예: `[A고객사] 버킷 객체 다운로드 시 403`, 댓글 *정책에 예전 그룹 이름이 남아 있음*, *정책에 새 그룹 추가 후 해결*로 해결. 새로 넣었다면 카드 워크플로를 한 번 실행합니다.
  2. 같은 증상의 신규 가상 이슈를 같은 고객사로 한 건, 다른 고객사로 한 건 등록합니다. 예: `[B고객사] 버킷 파일 다운로드가 403으로 실패`.
  3. `opsflow-similar-suggest`에서 **Execute workflow**를 누릅니다.
  4. `Code - 댓글 구성` → 출력 → `preview` → `text`를 엽니다.
- **성공 시:** `preview`에 `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.`로 시작하는 댓글이 있고, 해결된 이슈가 *같은 고객사 사례* 또는 *다른 고객사 사례* 아래 링크, 등급, 원인, 조치와 함께 있으며, 다른 고객사에는 고객사 이름이 없습니다. `Postgres - 처리 결과 기록`의 `runs_saved`가 1 이상이고, 바로 다시 실행하면 처리할 것이 없습니다. Jira에는 아무것도 쓰지 않습니다.
- **실패 시 확인:** `Postgres - 후보 검색`이 비어 있음: 카드가 없거나 다른 임베딩 모델로 만들었습니다. 5I.5를 합니다. `similar_issue_run`의 `failed`(`SELECT * FROM similar_issue_run;`)가 실패한 단계를 알려 주고, 실패한 이슈는 다음 실행부터 최대 3번 더 시도하고, 그래도 실패하면 다음 아침 브리핑에 `유사 이슈 확인 실패` 표시가 붙습니다.
- **근거:** 재구성.

#### 5I.8 찾은 사례 확인과 Publish

- **할 일:**
  1. 정답을 아는 신규 가상 이슈 10건과, 제목은 비슷하지만 문제가 다른 이슈 3건을 준비합니다. 제안 워크플로를 실행하고 `preview`를 정답과 비교합니다.
  2. 기준: 10건 중 8건 이상이 맞는 사례를 찾고, 전체에서 틀린 사례는 1건 이하입니다. 못 미치면 이슈 키와 `preview` 글을 알려 주세요. 다음으로 가기 전에 프롬프트를 고칩니다.
  3. 두 워크플로를 **Publish**합니다. **Version name**은 `v1.0.0 - 유사 이슈 카드 추가`와 `v1.0.0 - 유사 이슈 제안 추가(댓글 끔)`, **Describe changes**는 `새 워크플로: 이슈 카드와 벡터 30분마다 갱신`과 `새 워크플로: 신규 이슈 유사 사례 검색, 댓글은 dry run`.
- **성공 시:** 둘 다 Publish된 것으로 보이고, **Executions**에 카드 워크플로가 30분마다, 제안 워크플로가 5분마다 오류 없이 돕니다.
- **근거:** Publish는 기록됨(2026-12-21). 1~2번은 아직 하지 않았습니다.

#### 5I.9 댓글 켜기

아침 브리핑과 업무 중 확인은 Jira 댓글을 읽습니다. [Phase 5D의 5D.2](phase-5d.md#한국어)와 [Phase 5E의 5E.5](phase-5e.md#한국어)의 쿼리가 봇 계정을 함께 넘기므로 봇 댓글은 엔지니어 기록으로 세지 않습니다. 이를 확인한 뒤 댓글을 켭니다.

- **화면:** n8n, Jira, 이어서 `<OPS_DIR>`의 VM 셸.
- **할 일:**
  1. `opsflow-followup-alert`와 `opsflow-followup-checkpoint`에서 `Postgres - 알림 설정 읽기`를 열고 **Execute step**을 누릅니다.
  2. Jira → 요청 스페이스 → **Space settings** → **Permissions**: *Add comments*에 `opsflow-bot`이 속한 그룹이나 역할이 있는지 봅니다.
  3. 아래 블록을 붙여 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
  ```

- **성공 시:** 두 노드에 `jira_bot_account_id`가 채워져 있고, 아침 브리핑 쪽에는 `bot_touch`도 보입니다(첫 후속 댓글 전에는 `{}`). `UPDATE 1`. 비슷한 사례가 있는 다음 신규 이슈에 5분 안에 `opsflow-bot` 댓글이 달리고, `similar_issue_run`에 `commented`로 남습니다.
- **실패 시 확인:** `jira_bot_account_id`가 비어 있음: 5I.3을 합니다. 그 필드가 없음: **Query**가 5D.2나 5E.5의 것이 아닙니다. `similar_issue_run.detail`에 `403`과 함께 `failed`: 2번 권한이 없습니다. 댓글을 다시 끄려면 같은 `UPDATE`를 `false`로 실행합니다.
- **빼는 범위:** `opsflow-bot` 댓글은 AI 입력, 댓글 수, 마지막 댓글 시각에서 빠지므로 *첫 기록 없음*, *기록 공백*, 약속 확인은 사람 댓글만 봅니다. `opsflow-bot`의 후속 댓글이 이슈의 마지막 변경이면, 3영업일 규칙은 그 댓글이 아니라 이슈 카드가 마지막으로 바뀐 시각(사람의 기록)부터 셉니다. 이미 `dry_run`으로 처리된 이슈에는 댓글이 달리지 않습니다. 제안이 재시도 3번 뒤에도 실패한 신규 이슈(`failed`, `attempts` 4, 쿼리의 `similar_failed`)는 다음 아침 브리핑에 `유사 이슈 확인 실패` 표시가 한 번 붙습니다. `ai_enabled = false`이면 브리핑에 이미 나오는 이슈에만 붙습니다.
- **근거:** 기록: 1번(2026-12-22), 댓글 켜기와 첫 실제 댓글(2026-12-24, 같은 고객사에서 몇 분 간격으로 등록된 비슷한 이슈 두 건이 서로를 사례로 표시).

#### 5I.10 흐름 카드로 바꾸기

이 단계 전에 만든 카드에는 작업 목적과 진행 흐름이 없어서, 백업 요청에 같은 버킷의 생성·권한 이슈가 비슷하다고 나올 수 있습니다. 이 단계에서 칸 두 개를 더하고 두 워크플로를 바꾼 뒤 카드를 모두 다시 만듭니다. 새 카드를 확인할 때까지 댓글은 꺼 둡니다.

- **화면:** `<OPS_DIR>`의 VM 셸, 이어서 n8n 편집기.
- **할 일:**
  1. 댓글을 끄고 칸을 더합니다(블록 1).
  2. n8n에서 `opsflow-similar-card`를 엽니다. [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js), [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js), [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js)의 새 코드를 `Code - 카드 요청 구성`, `Code - 카드 결과 정리`, `Code - 카드 저장 SQL`에 붙여 넣습니다. 또는 [`workflows/setup.html`](../../workflows/setup.html)에서 워크플로를 다시 가져옵니다(5I.0b).
  3. `opsflow-similar-suggest`에서 [`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js), [`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js), [`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js), [`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js), [`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js), [`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js), [`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js)를 이름이 같은 Code 노드에 붙여 넣습니다(각 파일 첫 줄 주석에 노드 이름이 있습니다).
     이어서 `Jira - 후보 원본 조회`를 열고 **URL**(Expression) 끝을 `?fields=summary,description,status,resolutiondate,comment`에서 `?fields=*navigable,comment&expand=names`로 바꿉니다. 사례 제목과 고객사 이름을 보여 주기 위해서입니다. 전체 값은 `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=*navigable,comment&expand=names`이고, `<JIRA_API_BASE>`는 노드에 이미 있는 값 그대로 둡니다.
  4. 둘 다 **Publish**합니다. **Version name:** **Publish Timeline**에서 직전 버전을 보고 Y를 올립니다. 예: `v1.3.0 - 흐름 카드(작업 목적·진행 흐름) 추가`, `v1.3.0 - 유사 판단에 작업 목적·댓글 흐름 반영`. **Describe changes:** `Code - 카드 요청 구성/결과 정리/저장 SQL: 작업 목적·진행 흐름 칸, 카드 버전 v2`, `Code 7개·후보 원본 조회 URL: 신규 이슈 댓글 읽기, 오류 코드 검색, 1차 5건·2차 엄격, 대상+목적 기준, 근거 문장, 제목·고객사 표시`.
  5. 카드를 다시 만듭니다(블록 2). 카드 워크플로는 실행마다 30개씩 다시 만들므로 이슈 300건이면 5시간쯤 걸립니다. 빨리 하려면 `opsflow-similar-card`에서 **Execute workflow**를 몇 번 누릅니다.
  6. 5I.7, 5I.8처럼 가상 이슈로 확인합니다. 대상은 같고 작업 목적이 다른 쌍(나오면 안 됨) 하나와 작업 목적이 같은 쌍(나와야 함) 하나를 씁니다. 그다음 댓글을 켭니다(블록 3).
- **붙여 넣을 내용:**

  블록 1:

  ```bash
  cd <OPS_DIR>
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = false, updated_at = now() WHERE id = 1;"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0014_similar_flow_card.sql
  ```

  블록 2:

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE similar_card_cursor SET since = '2000-01-01';"
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT count(*) FILTER (WHERE purpose <> '') AS flow_cards, count(*) AS all_cards FROM similar_issue_card;"
  ```

  블록 3:

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
  ```

- **성공 시:** 블록 1에 `UPDATE 1`, `BEGIN`, `ALTER TABLE`, `COMMIT`이 나옵니다. 두 워크플로가 오류 없이 Publish됩니다. 블록 2 뒤 `flow_cards`가 실행마다 늘어 `all_cards`에 가까워집니다(내용이 너무 적은 이슈는 작업 목적이 빈 채로 남을 수 있습니다). 확인에서 `preview`에 목적이 다른 쌍은 빠지고, 목적이 같은 쌍은 한 문장 근거(`유사 판단 근거: 둘 다 …`)와 함께 나옵니다. 블록 3에 `UPDATE 1`이 나옵니다.
- **실패 시 확인:** `column "purpose" … already exists`: 0014가 이미 적용됐으니 계속합니다. `Postgres - 카드 저장`이나 `Postgres - 후보 검색`에서 `column "purpose" does not exist`: 이 DB에 블록 1을 실행하지 않았습니다. `flow_cards`가 0에서 늘지 않음: 카드 워크플로에 옛 `Code - 카드 요청 구성`(`CARD_VERSION` 없음)이 남아 있습니다. 다시 붙여 넣고 Publish합니다. Executions에 `429`와 함께 `GenAI 호출 실패`: 한꺼번에 너무 많이 불렀습니다. 다음 실행을 기다립니다.
- **카드를 다시 만드는 동안:** 옛 카드는 작업 목적이 비어 있습니다. 코드는 카드에 없는 항목을 같다고 세지 않으므로, 옛 카드는 오류 코드나 증상이 같을 때만 통과할 수 있습니다. 그래서 `flow_cards`가 `all_cards`에 가까워질 때까지 댓글을 꺼 둡니다.
- **근거:** 로컬 확인(2026-12-25, pgvector가 있는 PostgreSQL과 가상 카드): 0014 적용, 버전이 바뀐 뒤 카드 전체 다시 만듦, 오류 코드 검색이 대소문자·공백을 무시하고 먼 카드를 더함, 엔지니어 댓글이 있는 신규 이슈는 댓글을 AI 입력에 넣고 봇 댓글은 뺌, AI가 대상만으로 *참고할 만함*을 준 대상 같고 목적 다른 후보를 코드가 뺌. 운영 VM 기록(2026-12-25): 1~6번. 댓글 끄기, 0014, 두 워크플로 붙여 넣기와 Publish. 커서를 되돌려 카드 57개 중 56개를 작업 목적과 함께 다시 만듦(나머지 1개는 내용이 너무 짧음). 대상은 같고 작업이 다른 사례를 제안받았던 신규 이슈를 댓글 끈 채 다시 돌려 `no_match` 확인. 댓글 다시 켬. 아직 운영에서 못 봄: 정말 비슷한 사례에 새 형식 댓글이 달리는 모습.

### 완료 확인

카드 표가 스페이스의 이슈를 덮고, 신규 가상 이슈에 5분 안에 맞는 과거 사례가 담긴 dry run 댓글이 만들어지며, Jira에는 아무것도 쓰지 않습니다.

### 다음 단계(이 Phase 밖)

- **찾은 사례 측정:** 정답을 아는 10건으로 하는 5I.8 확인, 영어로 적힌 고객사 이름의 별칭 목록.

### 참고

- **끄기:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;` 카드는 남고 다른 것은 바뀌지 않습니다.
- **없애기:** `DROP TABLE similar_issue_link, similar_issue_run, similar_issue_card, similar_card_cursor; ALTER TABLE alert_setting DROP COLUMN similar_enabled, DROP COLUMN similar_comment_enabled;` 카드는 Jira에서 언제든 다시 만들 수 있습니다.
- **다른 임베딩 모델:** 한 모델로 만든 카드는 다른 모델과 비교하지 않습니다(`embed_model`). 모델을 바꾸면 `UPDATE similar_card_cursor SET since = '2000-01-01';`과 `DELETE FROM similar_issue_card;`를 실행하고 5I.5를 다시 합니다.
- **한도**(각 Code 파일 맨 위): 실행마다 카드 30개, 신규 이슈 5건, 후보 30개와 오류 코드가 같은 카드 5개, 1차에서 5건, 댓글에 사례 3건, 후속 댓글 10개.
- **카드 버전:** 카드 프롬프트나 칸을 바꾸면 `code-card-request.js`의 `CARD_VERSION`을 올리고 커서를 되돌립니다(5I.10 블록 2). 카드가 모두 다시 만들어집니다.

---

**References / 참고 문서**

- [OCI Generative AI: Create text embeddings](https://docs.oracle.com/iaas/Content/generative-ai/use-playground-embed.htm)
- [OCI Generative AI: Cohere Embed 4](https://docs.oracle.com/iaas/Content/generative-ai/cohere-embed-4.htm)
- [OCI Generative AI: API keys](https://docs.oracle.com/iaas/Content/generative-ai/api-keys.htm)
- [OCI Generative AI: Creating an API key](https://docs.oracle.com/en-us/iaas/Content/generative-ai/create-api-key.htm)
- [OCI Generative AI: Adding API key permission](https://docs.oracle.com/en-us/iaas/Content/generative-ai/add-api-permission.htm)
- [pgvector: README and changelog](https://github.com/pgvector/pgvector)
- [Docker Hub: pgvector/pgvector](https://hub.docker.com/r/pgvector/pgvector)
- [Jira Cloud REST API v3: Issue comments](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/)
- [Jira Cloud REST API v3: Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Atlassian Document Format](https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/)
- [n8n: HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [n8n: `$("<node>").isExecuted`](https://docs.n8n.io/code/builtin/output-other-nodes/)
