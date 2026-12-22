# Phase 5I guide: similar issues and past fixes

[English](#phase-5i-guide-similar-issues-and-past-fixes) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** partly verified. On the operations VM both workflows are built and published (2026-12-21, 20 cards, dry run on five new issues), and bot comments are left out of the morning briefing and the daytime check (2026-12-22, sub-steps 1 to 4 of 5I.9). Not yet confirmed: turning the comments on and the first real comment. Not measured: the quality of the matches (5I.8). Real customer issues fall under PR-04.
- **What it adds:** when a new issue is registered in the request space, OpsFlow looks for similar issues at the same customer and at other customers, and leaves one Jira comment on the new issue: how each case was solved (or how far an open one has got) and a link. When an open case from that comment is resolved later, one follow-up comment passes on its cause and fix. Requirements SG-01 to SG-09 in [2B](../requirements.md#2b-similar-issues-and-past-fixes).
- **How:** two workflows.
  - `opsflow-similar-card` (every 30 minutes) keeps a short AI card for every issue, open or resolved, with a vector for search. The first runs read every issue (backfill); afterwards only issues whose title, description, status, resolution or engineer comments changed are redone.
  - `opsflow-similar-suggest` (every 10 minutes) summarises each new issue the same way, takes the 30 nearest cards by vector search, lets the AI pick at most three, reads those originals and their engineer comments again from Jira, lets the AI check once more, and builds the comment.
- **Comments start off.** `similar_comment_enabled = false` builds the comment and shows it only in the n8n execution (dry run). Comments are turned on in 5I.9, after the rule changes of SG-07 (comments by `opsflow-bot` left out of the morning briefing, the daytime checks and the three-day rule).
- **Grades kept in code:** `Code - 댓글 구성` checks the AI's grade against the matched fields. *Same problem* needs target, symptom and an error code or trigger; otherwise it drops to *worth a look*. *Worth a look* needs the same target or the same error code; otherwise the case is not shown (added 2026-12-21 after a first dry run paired two issues on different targets). The second check takes cause, action and progress from the candidate's own record only.
- **Before the AI:** names in Jira mentions become `@MSP담당N`, and e-mail addresses, phone numbers, IP addresses and OCIDs written in the text become `[이메일]`, `[전화번호]`, `[IP]`, `[OCID]` (added 2026-12-21 after the first real issues showed pasted mails). Links (including Jira addresses) become `[링크]`. Customer names registered in the admin page (`alert_route`) become `[고객사]` and OpsFlow member display names become `[담당자]`, ignoring spaces. A name followed by a job title (for example `<NAME> 선임`, `<NAME>님`) or right after a customer name becomes `[이름]`. A short form of a customer name that is not registered, and names written with no title, can remain.
- **Stored:** one card and vector per issue, and only state values for suggestions (`similar_issue_run`, `similar_issue_link`). Suggestion text, issue text and comments are not stored.

## Before you start

- OpsFlow runs on the operations VM ([Phase 7](phase-7.md)); open its shell in `<OPS_DIR>` and n8n.
- The morning briefing (Phase 5D) works, so `opsflow-genai-api-key`, `opsflow-jira-bot-work` and `opsflow-postgres` exist in n8n.
- The repository clone `~/opsflow-repo` is up to date: `git -C ~/opsflow-repo pull --ff-only`.
- Sources: [`0012_similar_issue.sql`](../../db/migrations/0012_similar_issue.sql); card workflow [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql), [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js), [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js), [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js), [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js), [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js); suggestion workflow [`suggest-settings.sql`](../../workflows/opsflow-similar-suggest/suggest-settings.sql), [`code-suggest-select.js`](../../workflows/opsflow-similar-suggest/code-suggest-select.js), [`code-suggest-query.js`](../../workflows/opsflow-similar-suggest/code-suggest-query.js), [`code-suggest-search-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-search-sql.js), [`code-suggest-compare.js`](../../workflows/opsflow-similar-suggest/code-suggest-compare.js), [`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js), [`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js), [`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js), [`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js).

> **Placeholder** `<OPS_DIR>`: the folder of the operations Compose project ([Phase 7, step 7.4](phase-7.md#74-create-the-compose-project-and-the-databases)).

## Workflows at a glance

**`opsflow-similar-card`:** `Schedule - 30분마다` (and `Trigger manually`) → `Postgres - 카드 설정 읽기` → `If - 기능 켜짐` → `Code - 카드 검색 조건` → `Jira - 바뀐 이슈 검색` → `Code - 카드 후보 정리` → `If - 바뀐 이슈 있음` → `Jira - 댓글 조회` → `Code - 카드 요청 구성` → `If - 만들 카드 있음` → `OCI GenAI - 카드 요약` → `Code - 카드 결과 정리` → `If - 저장할 카드 있음` → `OCI GenAI - 카드 임베딩` → `Code - 카드 저장 SQL` → `Postgres - 카드 저장`. The false side of each `If - … 있음` goes straight to `Code - 카드 저장 SQL`.

**`opsflow-similar-suggest`:** `Schedule - 10분마다` (and `Trigger manually`) → `Postgres - 제안 설정 읽기` → `If - 기능 켜짐` → `Jira - 신규 이슈 검색` → `Code - 제안 대상 고르기` → `If - 제안 대상 있음` → `OCI GenAI - 신규 이슈 분석` → `Code - 신규 이슈 정리` → `If - 정리된 이슈 있음` → `OCI GenAI - 질의 임베딩` → `Code - 후보 검색 SQL` → `If - 검색할 이슈 있음` → `Postgres - 후보 검색` → `Code - 1차 비교 요청` → `If - 비교할 후보 있음` → `OCI GenAI - 1차 비교` → `Code - 1차 결과 정리` → `If - 확인할 후보 있음` → `Jira - 후보 원본 조회` → `Code - 2차 확인 요청` → `OCI GenAI - 2차 확인` → `Code - 댓글 구성` → `If - 댓글 남김` → `Jira - 제안 댓글 등록` → `Code - 기록 SQL` → `Postgres - 처리 결과 기록`. The false side of each `If - … 있음` goes to `Code - 댓글 구성`; the false side of `If - 댓글 남김` goes to `Code - 기록 SQL`.

Every `If - … 있음` and `If - 댓글 남김` has the same condition: `{{ $json.skip === true }}` → **Boolean** → *is false*. The Code nodes return one `{ skip: true }` item when there is nothing to do, and the last Code node of each workflow reads what earlier nodes produced, so one path per run reaches it.

## Steps

### 5I.0 Replace the GenAI API key

- **Where:** OCI Console in the inference region, then n8n.
- **Why:** the credential `opsflow-genai-api-key` still holds the key made for the proof of concept. Replace it with a key made for OpsFlow before adding more calls (owner request, 2026-12-21).
- **Do:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`; **Compartment** the one the Generative AI policy covers; **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2` (spare for rotation); expiry key one `2027-06-30` `14:59` UTC (23:59 KST, same day as the Jira tokens), key two `2027-12-31` `14:59` UTC (23:59 KST) so it outlasts key one (default is three months). **Create**, then copy the secret of key one at once: it is shown only once. Do not paste it anywhere but n8n.
  2. **Identity & Security** → **Policies** → open the policy used by the proof-of-concept key. A statement with only `request.principal.type='generativeaiapikey'` covers the new key too. If it names one key (`request.principal.id=…`), add statements for the new key's OCID, for `generative-ai-chat` and `generative-ai-text-embedding`, in the compartment the calls use (`in compartment <name>` or `in compartment id <OCID>`; the key's own compartment does not matter) (**API keys** → the key → **OCID** → **Copy**). If it allows only `generative-ai-chat` or limits `target.model.id`, widen it to include `cohere.embed-v4.0` for step 5I.1.
  3. n8n → **Overview** → **Credentials** → `opsflow-genai-api-key` → replace **Token** with the new secret → **Save**. Every GenAI node uses this credential, so no workflow changes.
  4. In the intake web, make an AI draft from a synthetic inquiry.
  5. After the next morning briefing also works, **API keys** → the proof-of-concept key → **Deactivate** (not delete, so it can be turned back on).
- **Success:** the draft appears as before; the next morning briefing has AI status lines.
- **If it fails:** 401 or 403: the policy in 2 does not cover the new key; put the old secret back in the credential while fixing it. Lost the secret: **API keys** → the key → rotate key one and copy the new secret.
- **Source:** Recorded (2026-12-21: new key, two statements by compartment OCID, token swapped, AI draft works).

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

### 5I.2 Switch the database image to pgvector

- **Where:** VM shell in `<OPS_DIR>`, at a time nobody uses OpsFlow (n8n and the intake web lose the database for a few seconds).
- **Do:**
  1. Back up the database and check the dump, as in [Phase 2](phase-2.md):

     ```bash
     sudo docker compose exec -T postgres pg_dump -U postgres -Fc opsflow > ~/opsflow-before-5i.dump
     ls -l ~/opsflow-before-5i.dump
     sudo docker compose exec -T postgres pg_restore -l < ~/opsflow-before-5i.dump | head -5
     ```

  2. Read the current version and Debian release:

     ```bash
     sudo docker compose exec -T postgres psql -U postgres -Atc 'SHOW server_version;'
     sudo docker compose exec -T postgres sh -c '. /etc/os-release; echo $VERSION_CODENAME'
     ```

  3. In `compose.yaml` change only the `image:` line of the `postgres` service from `postgres:17` to `pgvector/pgvector:1.0.0-pg17-<CODENAME>`.
  4. Recreate only PostgreSQL and turn the extension on:

     ```bash
     sudo docker compose up -d postgres
     sleep 10; sudo docker compose ps postgres
     sudo docker compose exec -T postgres psql -U postgres -d opsflow -c 'CREATE EXTENSION IF NOT EXISTS vector;'
     sudo docker compose exec -T postgres psql -U postgres -d opsflow -Atc "SELECT extversion FROM pg_extension WHERE extname = 'vector';"
     ```

- **Success:** the dump file is larger than zero and `pg_restore -l` lists entries; `postgres` is `healthy` again; `CREATE EXTENSION` and the version `1.0.0`. n8n and the intake web work as before.
- **If it fails:**
  - `server_version` above `17.12`: the new image would be older; stop and report the version.
  - `postgres` keeps restarting: `sudo docker compose logs --tail 30 postgres`. Put `postgres:17` back in `compose.yaml` and run `sudo docker compose up -d postgres`; the data volume is unchanged.
  - `permission denied to create extension`: the command ran as `opsflow_n8n`; use `-U postgres` as above.
- **Source:** Recorded (2026-12-21 on the operations VM: 17.12 on trixie, image swap, `postgres` healthy, `vector` 1.0.0). Checked the same day on Docker Hub: `pgvector/pgvector:1.0.0-pg17-*` is built on PostgreSQL 17.12, the same as `postgres:17` on that day. New VMs get this image from [`prepare-pilot.sh`](../../deploy/prepare-pilot.sh).

> **Placeholder** `<CODENAME>`: the output of the second command in step 2, `trixie` or `bookworm`. Keeping the same Debian release keeps the same text sorting rules for existing indexes.

### 5I.3 Add the tables and switches

- **Where:** VM shell in `<OPS_DIR>`.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0012_similar_issue.sql
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0013_similar_bot_account.sql
  echo "UPDATE alert_setting SET jira_bot_account_id = :'bot', updated_at = now() WHERE id = 1;" \
    | sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow -v bot='<JIRA_BOT_ACCOUNT_ID>'
  ```

- **Success:** 0012 prints `BEGIN`, `DO`, `ALTER TABLE`, `CREATE TABLE`, `INSERT 0 1`, `CREATE TABLE`, `CREATE INDEX`, two `CREATE TABLE`, `COMMIT`; 0013 prints `BEGIN`, `ALTER TABLE`, `COMMIT`; the last line `UPDATE 1`. Both switches are `false`.
- **If it fails:** `pgvector 확장이 없습니다`: do step 5I.2 step 4. `column … already exists`: that file already ran. `violates check constraint`: the account ID has a space or a stray character. `syntax error at or near ":"`: the statement was passed with `-c`, which does not substitute variables; pipe it in as above.
- **Why the ID is stored:** the Jira tokens of `opsflow-bot` have no user scope, so `/rest/api/3/myself` answers 401 *scope does not match* (2026-12-21). The workflows read the ID from the database instead and leave this account's comments out of every AI input.
- **Source:** 0012 recorded on the operations VM (2026-12-21); 0013 checked locally.

> **Placeholder** `<JIRA_BOT_ACCOUNT_ID>`: the Jira account ID of `opsflow-bot`. Open an issue registered through the intake web (its reporter is `opsflow-bot`), click the reporter's name, and copy the part of the address after `/jira/people/` up to, not including, any `?` (for example `712020:` followed by a UUID). Do not commit it.

### 5I.4 Build the card workflow

- **Where:** n8n → `opsflow-similar-card` from step 5I.1.
- **Do:** add the nodes in the order of *Workflows at a glance*. Code nodes are *Run Once for All Items*, JavaScript, with the whole file pasted.
  1. `Postgres - 카드 설정 읽기`: **Postgres** → *Execute a SQL query*, credential `opsflow-postgres`, **Query** (fixed text) [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql).
  2. `If - 기능 켜짐`: `{{ $json.similar_enabled }}` → **Boolean** → *is true*.
  3. `Code - 카드 검색 조건` on the true side: [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js). It turns the saved position into a relative JQL time such as `-35m`.
  4. *(removed 2026-12-21: no `/myself` call; see 5I.3.)*
  5. `Jira - 바뀐 이슈 검색`: **HTTP Request**, **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`, **Send Body** on, *JSON*, *Using JSON*, **Expression**:

     ```text
     {{ JSON.stringify({ jql: 'project = <JIRA_PROJECT_KEY> AND updated >= "' + $json.since_jql + '" ORDER BY updated ASC', fields: ['*all'], expand: 'names', maxResults: 50 }) }}
     ```

  6. `Code - 카드 후보 정리`: [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js). Then `If - 바뀐 이슈 있음`.
  7. `Jira - 댓글 조회`: **HTTP Request**, `GET`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=100`, same credential. **Add option** → **Batching** `10` per `1000` ms. **Settings** → **On Error** *Continue*.
  8. `Code - 카드 요청 구성`: [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js). Then `If - 만들 카드 있음`.
  9. `OCI GenAI - 카드 요약`: copy `OCI GenAI - 이슈 분석` from `opsflow-followup-alert` (URL `<OCI_GENAI_CHAT_URL>`, `opsflow-genai-api-key`, Body Expression `{{ JSON.stringify($json.genai_body) }}`, Batching `5` per `1000` ms, Timeout `60000`, On Error *Continue*).
  10. `Code - 카드 결과 정리`: [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js). Then `If - 저장할 카드 있음`.
  11. `OCI GenAI - 카드 임베딩` from step 5I.1: change the body to **Expression**, Timeout `60000`, On Error *Continue*:

      ```text
      {{ JSON.stringify(Object.assign({}, $json.embed_body, { compartmentId: '<OCI_COMPARTMENT_OCID>' })) }}
      ```

  12. `Code - 카드 저장 SQL`: [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js). Connect the false sides of the three `If - … 있음` nodes to it as well.
  13. `Postgres - 카드 저장`: *Execute a SQL query*, `opsflow-postgres`, **Query** (Expression) `{{ $json.sql }}`.
  14. Add **Schedule Trigger** `Schedule - 30분마다`: **Trigger Interval** *Minutes*, `30`. Connect it and `Trigger manually` to `Postgres - 카드 설정 읽기`. **Save**; do not publish yet.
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
  8. `Code - 1차 결과 정리` ([`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js)), `If - 확인할 후보 있음`, then `Jira - 후보 원본 조회`: `GET`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=summary,description,status,resolutiondate,comment`, `opsflow-jira-bot-work`, On Error *Continue*.
  9. `Code - 2차 확인 요청` ([`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js)), `OCI GenAI - 2차 확인` (copy of `OCI GenAI - 카드 요약`).
  10. `Code - 댓글 구성` ([`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js)). Connect the false sides of the five `If - … 있음` nodes to it.
  11. `If - 댓글 남김`, then `Jira - 제안 댓글 등록`: `POST`, **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment`, `opsflow-jira-bot-work`, **Send Body** on, *JSON*, *Using JSON*, **Expression** `{{ JSON.stringify($json.comment_body) }}`; Batching `5` per `1000` ms; On Error *Continue*.
  12. `Code - 기록 SQL` ([`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js)); connect the false side of `If - 댓글 남김` to it too. Then `Postgres - 처리 결과 기록`: **Query** (Expression) `{{ $json.sql }}`.
  13. `Schedule - 10분마다` (*Minutes*, `10`) and `Trigger manually`, both to `Postgres - 제안 설정 읽기`. **Save**.
- **Success:** the workflow saves without red nodes.
- **If it fails:** as in 5I.4.
- **Source:** Reconstructed (Code nodes and SQL run locally with mock inputs: dry run, comment, follow-up once, failure and one retry).

### 5I.7 Try with synthetic issues (dry run)

- **Where:** Jira request test space, then n8n.
- **Do:**
  1. Make sure two synthetic issues with a recorded fix exist and have cards (5I.5), for example `[A고객사] 버킷 객체 다운로드 시 403`, resolved with comments *정책에 예전 그룹 이름이 남아 있음* and *정책에 새 그룹 추가 후 해결*. Run the card workflow once after adding them.
  2. Register a new synthetic issue with the same symptom for the same customer and one for another customer, for example `[B고객사] 버킷 파일 다운로드가 403으로 실패`.
  3. In `opsflow-similar-suggest` click **Execute workflow**.
  4. Open `Code - 댓글 구성` → output → `preview` → `text`.
- **Success:** `preview` holds a comment that starts `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.`, puts the resolved issue under *같은 고객사 사례* or *다른 고객사 사례* with its link, grade, cause and fix, and shows no customer name for other customers. `Postgres - 처리 결과 기록` shows `runs_saved` ≥ 1; a second run right after handles nothing. Nothing is written to Jira.
- **If it fails:** `Postgres - 후보 검색` returns nothing: the cards are missing or were made with another embedding model; run 5I.5. `failed` in `similar_issue_run` (`SELECT * FROM similar_issue_run;`) says which step failed; failed issues are tried once more in the next run.
- **Source:** Reconstructed.

### 5I.8 Check the matches and publish

- **Do:**
  1. With synthetic data prepare ten new issues with a known right answer and three whose titles look alike but whose problem differs. Run the suggestion workflow and compare `preview` with the answers.
  2. Pass: at least 8 of the 10 find the right case, and at most one wrong case is shown overall. If not, send the issue keys and `preview` texts; the prompts are adjusted before going on.
  3. **Publish** both workflows. **Version name** `v1.0.0 - 유사 이슈 카드 추가` and `v1.0.0 - 유사 이슈 제안 추가(댓글 끔)`; **Describe changes** `새 워크플로: 이슈 카드와 벡터 30분마다 갱신` and `새 워크플로: 신규 이슈 유사 사례 검색, 댓글은 dry run`.
- **Success:** both appear as published; the card workflow runs every 30 minutes and the suggestion workflow every 10 minutes without errors in **Executions**.
- **Source:** Publish recorded (2026-12-21). Sub-steps 1 and 2 were not done: the owner chose to go straight to live comments (2026-12-22).

### 5I.9 Leave bot comments out (SG-07) and turn comments on

The morning briefing and the daytime checks read Jira comments and Jira's `updated` time. Before `opsflow-bot` writes comments, both workflows must stop counting its comments as engineers' records.

- **Where:** n8n → `opsflow-followup-alert`, then `opsflow-followup-checkpoint`, then the ops VM terminal.
- **Do:**
  1. `opsflow-followup-alert` → `Postgres - 알림 설정 읽기` → replace **Query** (fixed text) with:

     ```sql
     SELECT s.enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(l.new_issue_key, json_build_object('at', l.at, 'prev', c.updated_at))
                 FROM (SELECT new_issue_key, max(followup_sent_at) AS at FROM similar_issue_link WHERE followup_sent_at IS NOT NULL GROUP BY new_issue_key) l
                 JOIN similar_issue_card c ON c.issue_key = l.new_issue_key), '{}'::json) AS bot_touch
     FROM alert_setting s WHERE s.id = 1;
     ```

  2. In the same workflow replace the code of `Code - AI 요청 구성` with [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) and of `Code - 알림 대상 계산` with [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js). **Publish**: **Version name** one Z higher than the last entry in **Publish Timeline**, for example `vX.Y.(Z+1) - 봇 댓글 제외`; **Describe changes** `알림 설정 읽기·AI 요청 구성·알림 대상 계산: opsflow-bot 댓글을 기록에서 제외`.
  3. `opsflow-followup-checkpoint` → `Postgres - 알림 설정 읽기` → replace **Query** (fixed text) with:

     ```sql
     SELECT s.check_enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id, 'owner', owner_slack_user, 'backup', backup_slack_user)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(customer_option_id, json_build_object('channel_id', channel_id, 'ts', ts)) FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '{}'::json) AS briefings,
       COALESCE((SELECT json_agg(DISTINCT issue_key || '|' || rule || '|' || basis) FROM alert_sent WHERE rule IN ('unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate') AND sent_at > now() - interval '180 days'), '[]'::json) AS sent
     FROM alert_setting s WHERE s.id = 1;
     ```

  4. Replace the code of its `Code - AI 요청 구성` with the same [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js) and **Publish** the same way (`vX.Y.(Z+1) - 봇 댓글 제외`, `알림 설정 읽기·AI 요청 구성: opsflow-bot 댓글을 기록에서 제외`).
  5. Check that `opsflow-bot` may comment in the request space: Jira → the space → **Space settings** → **Permissions** → *Add comments* includes the group or role that `opsflow-bot` is in.
  6. On the ops VM:

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
     ```

- **Success:** **Execute step** on each `Postgres - 알림 설정 읽기` shows `jira_bot_account_id` filled, and the alert one also shows `bot_touch` (`{}` until the first follow-up comment). The `UPDATE` prints `UPDATE 1`. The next new issue with a match gets a comment by `opsflow-bot` within 10 minutes, and `similar_issue_run` shows `commented` for it.
- **If it fails:** `relation "similar_issue_link" does not exist`: run 5I.3 first. `column s.jira_bot_account_id does not exist`: run migration `0013`. `jira_bot_account_id` empty: set it as in 5I.3. `failed` with `403` in `similar_issue_run.detail`: `opsflow-bot` may not comment in the space (sub-step 5). To stop comments again, run the same `UPDATE` with `false`.
- **What changes:** comments by `opsflow-bot` are left out of the AI input, the comment count and the last comment time, so *no first record*, *record gap* and the promise check look only at people's comments. When a follow-up comment by `opsflow-bot` is the last change of an issue, the three-day rule counts from the last time the issue's card changed (people's records), not from the comment. Issues already handled as `dry_run` get no comment.
- **Source:** Recorded in part: the changes to both workflows were published on the operations n8n on 2026-12-22. The `UPDATE` and the first comment are still to be confirmed.

## Exit check

The card table covers the issues of the space; a new synthetic issue gets a dry-run comment with the right past case within 10 minutes; nothing is written to Jira.

## What comes next (not in this phase)

- **Measure the matches:** the 5I.8 check with ten known answers, and an alias list for customer names written in English.

## Notes

- **Turn off:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;` Cards stay; nothing else changes.
- **Remove:** `DROP TABLE similar_issue_link, similar_issue_run, similar_issue_card, similar_card_cursor; ALTER TABLE alert_setting DROP COLUMN similar_enabled, DROP COLUMN similar_comment_enabled;` The cards can always be made again from Jira.
- **Another embedding model:** cards made with one model are not compared with another (`embed_model`). After a change set `UPDATE similar_card_cursor SET since = '2000-01-01';` and `DELETE FROM similar_issue_card;`, then run 5I.5 again.
- **Limits** (top of each Code file): 30 cards per run, 5 new issues per run, 30 candidates, 3 cases, 10 follow-ups per run.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 일부 검증. 운영 VM에 두 워크플로를 구축해 Publish했고(2026-12-21, 카드 20개, 신규 이슈 5건 dry run), 아침 브리핑과 업무 중 확인에서 봇 댓글을 뺐습니다(2026-12-22, 5I.9의 1~4번). 확인 전: 댓글 켜기와 첫 실제 댓글. 재지 않음: 찾은 사례의 품질(5I.8). 실제 고객 이슈는 PR-04 대상입니다.
- **추가하는 것:** 요청 스페이스에 신규 이슈가 등록되면 같은 고객사와 다른 고객사의 비슷한 이슈를 찾아, 신규 이슈에 Jira 댓글 하나를 남깁니다. 사례마다 어떻게 해결했는지(진행 중이면 어디까지 했는지)와 링크를 적습니다. 그 댓글의 진행 중 사례가 나중에 해결되면 원인과 조치를 담은 후속 댓글을 한 번 남깁니다. 요구사항은 [2B](../requirements.md#2b-유사-이슈와-조치-제안)의 SG-01~09입니다.
- **방식:** 워크플로 두 개입니다.
  - `opsflow-similar-card`(30분마다)는 열린 이슈와 해결된 이슈 모두에 짧은 AI 카드와 검색용 벡터를 둡니다. 처음에는 모든 이슈를 읽고(백필), 그 뒤에는 제목, 본문, 상태, 해결, 엔지니어 댓글이 바뀐 이슈만 다시 만듭니다.
  - `opsflow-similar-suggest`(10분마다)는 신규 이슈를 같은 모양으로 정리하고, 벡터 검색으로 가까운 카드 30개를 골라 AI가 최대 3건을 고르게 합니다. 고른 건의 원본과 엔지니어 댓글을 Jira에서 다시 읽어 AI가 한 번 더 확인한 뒤 댓글을 만듭니다.
- **처음에는 댓글을 꺼 둡니다.** `similar_comment_enabled = false`이면 댓글을 만들어 n8n 실행 결과에만 보여 줍니다(dry run). 댓글은 SG-07의 규칙 변경(아침 브리핑, 업무 중 확인, 3영업일 규칙에서 `opsflow-bot` 댓글 빼기)을 마친 뒤 5I.9에서 켭니다.
- **등급은 코드로 한 번 더 확인:** `Code - 댓글 구성`이 AI가 매긴 등급을 맞은 항목과 대조합니다. *같은 문제*는 대상, 증상과 오류 코드나 계기 중 하나가 맞아야 하고, 아니면 *참고할 만함*으로 낮춥니다. *참고할 만함*은 대상이나 오류 코드가 같아야 하고, 아니면 보여 주지 않습니다(2026-12-21 첫 dry run에서 대상이 다른 두 이슈가 묶여 추가). 2차 확인은 원인, 조치, 진행 내용을 후보 자신의 기록에서만 가져옵니다.
- **AI에 보내기 전:** Jira 멘션 이름은 `@MSP담당N`으로, 본문에 그냥 적힌 이메일, 전화번호, IP 주소, OCID는 `[이메일]`, `[전화번호]`, `[IP]`, `[OCID]`로 바꿉니다(2026-12-21 첫 실제 이슈에 붙여 넣은 메일이 있어 추가). 링크(Jira 주소 포함)는 `[링크]`로 바꿉니다. 관리자 페이지에 등록된 고객사 이름(`alert_route`)은 `[고객사]`로, OpsFlow 회원 표시 이름은 `[담당자]`로 바꾸며 띄어쓰기 차이는 무시합니다. 직함이 붙은 이름(예: `<NAME> 선임`, `<NAME>님`)과 고객사 이름 바로 뒤의 이름은 `[이름]`으로 바꿉니다. 등록되지 않은 고객사 줄임말과 직함 없이 적힌 이름은 남을 수 있습니다.
- **저장하는 것:** 이슈마다 카드와 벡터 하나, 그리고 제안의 상태값(`similar_issue_run`, `similar_issue_link`)만 저장합니다. 제안 내용, 이슈 본문, 댓글은 저장하지 않습니다.

### 시작 전에

- OpsFlow가 운영 VM([Phase 7](phase-7.md#한국어))에서 돌고 있습니다. `<OPS_DIR>`에서 VM 셸과 n8n을 엽니다.
- 아침 브리핑(Phase 5D)이 동작하므로 n8n에 `opsflow-genai-api-key`, `opsflow-jira-bot-work`, `opsflow-postgres`가 있습니다.
- 저장소 복사본을 최신으로 받습니다: `git -C ~/opsflow-repo pull --ff-only`.
- 소스 파일은 영어 부분의 *Before you start* 목록과 같습니다.

> **자리표시자** `<OPS_DIR>`: 운영 Compose 프로젝트 폴더([Phase 7, 7.4](phase-7.md#74-compose-프로젝트와-db-만들기)).

### 워크플로 한눈에 보기

노드 순서는 영어 부분의 *Workflows at a glance*와 같습니다. 모든 `If - … 있음`과 `If - 댓글 남김`의 조건은 `{{ $json.skip === true }}` → **Boolean** → *is false*입니다. 할 일이 없으면 Code 노드가 `{ skip: true }` 하나를 돌려주고, 각 워크플로의 마지막 Code 노드가 앞 노드 결과를 모아 읽으므로 실행마다 한 경로만 그 노드에 닿습니다.

- 카드 워크플로: `If - … 있음`의 false 쪽은 모두 `Code - 카드 저장 SQL`로 갑니다.
- 제안 워크플로: `If - … 있음`의 false 쪽은 모두 `Code - 댓글 구성`으로, `If - 댓글 남김`의 false 쪽은 `Code - 기록 SQL`로 갑니다.

### 단계

#### 5I.0 GenAI API 키 바꾸기

- **화면:** 추론 리전의 OCI 콘솔, 그다음 n8n.
- **이유:** 자격 증명 `opsflow-genai-api-key`에 아직 PoC 때 만든 키가 들어 있습니다. 호출을 더 늘리기 전에 OpsFlow용으로 만든 키로 바꿉니다(2026-12-21 소유자 요청).
- **할 일:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`, **Compartment**는 Generative AI 정책이 적용된 컴파트먼트, **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2`(교체용 예비), 만료는 key one `2027-06-30` `14:59` UTC(KST 23:59, Jira 토큰과 같은 날), key two `2027-12-31` `14:59` UTC(KST 23:59, key one보다 늦게)(기본값은 3개월). **Create** 후 key one의 secret을 바로 복사합니다. 한 번만 보입니다. n8n 말고 다른 곳에는 붙여 넣지 않습니다.
  2. **Identity & Security** → **Policies** → PoC 키가 쓰던 정책을 엽니다. `request.principal.type='generativeaiapikey'`만 있는 문장이면 새 키에도 적용됩니다. 키 하나를 지정(`request.principal.id=…`)했다면 호출에 쓰는 컴파트먼트(`in compartment <이름>` 또는 `in compartment id <OCID>`, 키가 있는 컴파트먼트와 무관)에 `generative-ai-chat`과 `generative-ai-text-embedding` 문장을 새 키의 OCID(**API keys** → 키 → **OCID** → **Copy**)로 같은 문장을 추가합니다. `generative-ai-chat`만 허용하거나 `target.model.id`를 제한했다면 5I.1에 쓸 `cohere.embed-v4.0`이 들어가도록 넓힙니다.
  3. n8n → **Overview** → **Credentials** → `opsflow-genai-api-key` → **Token**을 새 secret으로 바꾸고 **Save**합니다. 모든 GenAI 노드가 이 자격 증명을 쓰므로 워크플로는 고치지 않습니다.
  4. 접수 웹에서 가상 문의로 AI 초안을 한 번 만듭니다.
  5. 다음 아침 브리핑까지 정상이면 **API keys** → PoC 키 → **Deactivate**(삭제하지 않아 다시 켤 수 있음).
- **성공 시:** 초안이 전처럼 나오고, 다음 아침 브리핑에 AI 상황 문구가 있습니다.
- **실패 시 확인:** 401·403: 2번 정책이 새 키를 덮지 않습니다. 고치는 동안 자격 증명에 이전 secret을 다시 넣습니다. secret을 잃어버림: **API keys** → 키 → key one을 교체(rotate)하고 새 secret을 복사합니다.
- **근거:** 기록(2026-12-21: 새 키, 컴파트먼트 OCID로 문장 두 개, 토큰 교체, AI 초안 동작).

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

> **자리표시자**
> - `<OCI_GENAI_EMBED_URL>`: `https://` + `<OCI_GENAI_CHAT_URL>`의 호스트(예: `inference.generativeai.<region>.oci.oraclecloud.com`) + `/20231130/actions/embedText`. 호스트는 `OCI GenAI - 초안 생성`의 **URL**에서 복사합니다.
> - `<OCI_REGION>`: `<OCI_GENAI_CHAT_URL>` 호스트에 든 리전 식별자. 예: `us-chicago-1`.
> - `<OCI_COMPARTMENT_OCID>`: Generative AI 정책이 적용된 컴파트먼트. OCI 콘솔 → **Identity & Security** → **Compartments** → 해당 컴파트먼트 → **OCID** → **Copy**.
> - `<OCI_GENAI_CHAT_URL>`: [Phase 5D, 5D.7](phase-5d.md#5d7-oci-generative-ai에-묻기)을 보세요.

#### 5I.2 DB 이미지를 pgvector로 바꾸기

- **화면:** `<OPS_DIR>`의 VM 셸. 아무도 OpsFlow를 쓰지 않는 시간에 합니다(몇 초 동안 n8n과 접수 웹이 DB에 접속하지 못합니다).
- **할 일:**
  1. [Phase 2](phase-2.md#한국어)처럼 DB를 백업하고 덤프를 확인합니다:

     ```bash
     sudo docker compose exec -T postgres pg_dump -U postgres -Fc opsflow > ~/opsflow-before-5i.dump
     ls -l ~/opsflow-before-5i.dump
     sudo docker compose exec -T postgres pg_restore -l < ~/opsflow-before-5i.dump | head -5
     ```

  2. 지금 버전과 Debian 릴리스를 확인합니다:

     ```bash
     sudo docker compose exec -T postgres psql -U postgres -Atc 'SHOW server_version;'
     sudo docker compose exec -T postgres sh -c '. /etc/os-release; echo $VERSION_CODENAME'
     ```

  3. `compose.yaml`에서 `postgres` 서비스의 `image:` 줄만 `postgres:17`에서 `pgvector/pgvector:1.0.0-pg17-<CODENAME>`으로 바꿉니다.
  4. PostgreSQL만 다시 띄우고 확장을 켭니다:

     ```bash
     sudo docker compose up -d postgres
     sleep 10; sudo docker compose ps postgres
     sudo docker compose exec -T postgres psql -U postgres -d opsflow -c 'CREATE EXTENSION IF NOT EXISTS vector;'
     sudo docker compose exec -T postgres psql -U postgres -d opsflow -Atc "SELECT extversion FROM pg_extension WHERE extname = 'vector';"
     ```

- **성공 시:** 덤프 파일 크기가 0보다 크고 `pg_restore -l`이 항목을 보여 줍니다. `postgres`가 다시 `healthy`이고, `CREATE EXTENSION`과 버전 `1.0.0`이 나옵니다. n8n과 접수 웹이 전처럼 동작합니다.
- **실패 시 확인:**
  - `server_version`이 `17.12`보다 높음: 새 이미지가 더 오래된 버전입니다. 멈추고 버전을 알려 주세요.
  - `postgres`가 계속 재시작: `sudo docker compose logs --tail 30 postgres`를 봅니다. `compose.yaml`을 `postgres:17`로 되돌리고 `sudo docker compose up -d postgres`를 실행합니다. 데이터 볼륨은 그대로입니다.
  - `permission denied to create extension`: `opsflow_n8n`으로 실행했습니다. 위처럼 `-U postgres`로 실행합니다.
- **근거:** 기록(2026-12-21 운영 VM: 17.12·trixie, 이미지 교체, `postgres` healthy, `vector` 1.0.0). 같은 날 Docker Hub에서 `pgvector/pgvector:1.0.0-pg17-*`이 그날의 `postgres:17`과 같은 PostgreSQL 17.12로 만들어진 것을 확인했습니다. 새 VM은 [`prepare-pilot.sh`](../../deploy/prepare-pilot.sh)에서 이 이미지를 씁니다.

> **자리표시자** `<CODENAME>`: 2번 두 번째 명령의 출력(`trixie` 또는 `bookworm`). 같은 Debian 릴리스를 쓰면 기존 인덱스의 문자 정렬 규칙이 그대로입니다.

#### 5I.3 테이블과 스위치 추가

- **화면:** `<OPS_DIR>`의 VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0012_similar_issue.sql
  sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow < ~/opsflow-repo/db/migrations/0013_similar_bot_account.sql
  echo "UPDATE alert_setting SET jira_bot_account_id = :'bot', updated_at = now() WHERE id = 1;" \
    | sudo docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U opsflow_n8n -d opsflow -v bot='<JIRA_BOT_ACCOUNT_ID>'
  ```

- **성공 시:** 0012는 `BEGIN`, `DO`, `ALTER TABLE`, `CREATE TABLE`, `INSERT 0 1`, `CREATE TABLE`, `CREATE INDEX`, `CREATE TABLE` 두 개, `COMMIT`, 0013은 `BEGIN`, `ALTER TABLE`, `COMMIT`, 마지막 줄은 `UPDATE 1`. 두 스위치는 `false`입니다.
- **실패 시 확인:** `pgvector 확장이 없습니다`: 5I.2의 4번을 합니다. `column … already exists`: 그 파일은 이미 실행했습니다. `violates check constraint`: 계정 ID에 공백이나 다른 문자가 섞였습니다. `syntax error at or near ":"`: `-c`로 넘기면 변수가 치환되지 않습니다. 위처럼 파이프로 넘깁니다.
- **ID를 저장하는 이유:** `opsflow-bot`의 Jira 토큰에는 사용자 정보 권한이 없어 `/rest/api/3/myself`가 401 *scope does not match*를 돌려줍니다(2026-12-21). 그래서 워크플로가 DB에서 ID를 읽어 이 계정의 댓글을 모든 AI 입력에서 뺍니다.
- **근거:** 0012는 운영 VM에서 기록(2026-12-21), 0013은 로컬 확인.

> **자리표시자** `<JIRA_BOT_ACCOUNT_ID>`: `opsflow-bot`의 Jira 계정 ID. 접수 웹으로 등록한 이슈(보고자가 `opsflow-bot`)를 열고 보고자 이름을 눌러, 주소의 `/jira/people/` 뒤부터 `?` 앞까지를 복사합니다(예: `712020:` 뒤에 UUID). 커밋하지 않습니다.

#### 5I.4 카드 워크플로 만들기

- **화면:** n8n → 5I.1에서 만든 `opsflow-similar-card`.
- **할 일:** *워크플로 한눈에 보기* 순서대로 노드를 넣습니다. Code 노드는 모두 *Run Once for All Items*, JavaScript이고 파일 전체를 붙여 넣습니다.
  1. `Postgres - 카드 설정 읽기`: **Postgres** → *Execute a SQL query*, Credential `opsflow-postgres`, **Query**(고정 텍스트) [`card-settings.sql`](../../workflows/opsflow-similar-card/card-settings.sql).
  2. `If - 기능 켜짐`: `{{ $json.similar_enabled }}` → **Boolean** → *is true*.
  3. true 쪽에 `Code - 카드 검색 조건`: [`code-card-search.js`](../../workflows/opsflow-similar-card/code-card-search.js). 저장된 위치를 `-35m` 같은 상대 시간으로 바꿉니다.
  4. *(2026-12-21 삭제: `/myself`를 부르지 않음. 5I.3 참고)*
  5. `Jira - 바뀐 이슈 검색`: **HTTP Request**, **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/search/jql`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression**:

     ```text
     {{ JSON.stringify({ jql: 'project = <JIRA_PROJECT_KEY> AND updated >= "' + $json.since_jql + '" ORDER BY updated ASC', fields: ['*all'], expand: 'names', maxResults: 50 }) }}
     ```

  6. `Code - 카드 후보 정리`: [`code-card-candidates.js`](../../workflows/opsflow-similar-card/code-card-candidates.js). 이어서 `If - 바뀐 이슈 있음`.
  7. `Jira - 댓글 조회`: **HTTP Request**, `GET`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=100`, 같은 Credential. **Add option** → **Batching** `10`개, `1000` ms. **Settings** → **On Error** *Continue*.
  8. `Code - 카드 요청 구성`: [`code-card-request.js`](../../workflows/opsflow-similar-card/code-card-request.js). 이어서 `If - 만들 카드 있음`.
  9. `OCI GenAI - 카드 요약`: `opsflow-followup-alert`의 `OCI GenAI - 이슈 분석`을 복사합니다(URL `<OCI_GENAI_CHAT_URL>`, `opsflow-genai-api-key`, Body Expression `{{ JSON.stringify($json.genai_body) }}`, Batching `5`개 `1000` ms, Timeout `60000`, On Error *Continue*).
  10. `Code - 카드 결과 정리`: [`code-card-result.js`](../../workflows/opsflow-similar-card/code-card-result.js). 이어서 `If - 저장할 카드 있음`.
  11. 5I.1의 `OCI GenAI - 카드 임베딩`: Body를 **Expression**으로 바꾸고 Timeout `60000`, On Error *Continue*:

      ```text
      {{ JSON.stringify(Object.assign({}, $json.embed_body, { compartmentId: '<OCI_COMPARTMENT_OCID>' })) }}
      ```

  12. `Code - 카드 저장 SQL`: [`code-card-sql.js`](../../workflows/opsflow-similar-card/code-card-sql.js). `If - … 있음` 세 개의 false 쪽도 여기에 연결합니다.
  13. `Postgres - 카드 저장`: *Execute a SQL query*, `opsflow-postgres`, **Query**(Expression) `{{ $json.sql }}`.
  14. **Schedule Trigger** `Schedule - 30분마다`: **Trigger Interval** *Minutes*, `30`. 이것과 `Trigger manually`를 `Postgres - 카드 설정 읽기`에 연결합니다. **Save**만 하고 아직 Publish하지 않습니다.
- **성공 시:** 빨간 노드 없이 저장됩니다.
- **실패 시 확인:** Code 노드가 노드 이름을 찾지 못한다고 하면 공백까지 이름이 정확히 같은지 봅니다.
- **근거:** 재구성(Code 노드는 가짜 입력으로 로컬 실행).

> **자리표시자** `<JIRA_API_BASE>`, `<JIRA_PROJECT_KEY>`: [Phase 5B](phase-5b.md#한국어)와 같습니다. `opsflow-followup-alert`의 `Jira - 후보 검색`에서 복사합니다.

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
  8. `Code - 1차 결과 정리`([`code-suggest-pick.js`](../../workflows/opsflow-similar-suggest/code-suggest-pick.js)), `If - 확인할 후보 있음`, `Jira - 후보 원본 조회`: `GET`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.cand_key }}?fields=summary,description,status,resolutiondate,comment`, `opsflow-jira-bot-work`, On Error *Continue*.
  9. `Code - 2차 확인 요청`([`code-suggest-verify.js`](../../workflows/opsflow-similar-suggest/code-suggest-verify.js)), `OCI GenAI - 2차 확인`(`OCI GenAI - 카드 요약` 복사).
  10. `Code - 댓글 구성`([`code-suggest-comment.js`](../../workflows/opsflow-similar-suggest/code-suggest-comment.js)). `If - … 있음` 다섯 개의 false 쪽을 여기에 연결합니다.
  11. `If - 댓글 남김`, 이어서 `Jira - 제안 댓글 등록`: `POST`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.issue_key }}/comment`, `opsflow-jira-bot-work`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression** `{{ JSON.stringify($json.comment_body) }}`, Batching `5`개 `1000` ms, On Error *Continue*.
  12. `Code - 기록 SQL`([`code-suggest-record-sql.js`](../../workflows/opsflow-similar-suggest/code-suggest-record-sql.js)). `If - 댓글 남김`의 false 쪽도 여기에 연결합니다. 이어서 `Postgres - 처리 결과 기록`: **Query**(Expression) `{{ $json.sql }}`.
  13. `Schedule - 10분마다`(*Minutes*, `10`)와 `Trigger manually`를 `Postgres - 제안 설정 읽기`에 연결하고 **Save**합니다.
- **성공 시:** 빨간 노드 없이 저장됩니다.
- **실패 시 확인:** 5I.4와 같습니다.
- **근거:** 재구성(Code 노드와 SQL을 가짜 입력으로 로컬 실행: dry run, 댓글, 후속 한 번, 실패와 한 번 재시도).

#### 5I.7 가상 이슈로 시험(dry run)

- **화면:** Jira 요청 테스트 스페이스, 그다음 n8n.
- **할 일:**
  1. 해결 기록이 있는 가상 이슈 두 건이 있고 카드가 만들어졌는지 확인합니다(5I.5). 예: `[A고객사] 버킷 객체 다운로드 시 403`, 댓글 *정책에 예전 그룹 이름이 남아 있음*, *정책에 새 그룹 추가 후 해결*로 해결. 새로 넣었다면 카드 워크플로를 한 번 실행합니다.
  2. 같은 증상의 신규 가상 이슈를 같은 고객사로 한 건, 다른 고객사로 한 건 등록합니다. 예: `[B고객사] 버킷 파일 다운로드가 403으로 실패`.
  3. `opsflow-similar-suggest`에서 **Execute workflow**를 누릅니다.
  4. `Code - 댓글 구성` → 출력 → `preview` → `text`를 엽니다.
- **성공 시:** `preview`에 `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.`로 시작하는 댓글이 있고, 해결된 이슈가 *같은 고객사 사례* 또는 *다른 고객사 사례* 아래 링크, 등급, 원인, 조치와 함께 있으며, 다른 고객사에는 고객사 이름이 없습니다. `Postgres - 처리 결과 기록`의 `runs_saved`가 1 이상이고, 바로 다시 실행하면 처리할 것이 없습니다. Jira에는 아무것도 쓰지 않습니다.
- **실패 시 확인:** `Postgres - 후보 검색`이 비어 있음: 카드가 없거나 다른 임베딩 모델로 만들었습니다. 5I.5를 합니다. `similar_issue_run`의 `failed`(`SELECT * FROM similar_issue_run;`)가 실패한 단계를 알려 주고, 실패한 이슈는 다음 실행에서 한 번 더 시도합니다.
- **근거:** 재구성.

#### 5I.8 찾은 사례 확인과 Publish

- **할 일:**
  1. 정답을 아는 신규 가상 이슈 10건과, 제목은 비슷하지만 문제가 다른 이슈 3건을 준비합니다. 제안 워크플로를 실행하고 `preview`를 정답과 비교합니다.
  2. 기준: 10건 중 8건 이상이 맞는 사례를 찾고, 전체에서 틀린 사례는 1건 이하입니다. 못 미치면 이슈 키와 `preview` 글을 알려 주세요. 다음으로 가기 전에 프롬프트를 고칩니다.
  3. 두 워크플로를 **Publish**합니다. **Version name**은 `v1.0.0 - 유사 이슈 카드 추가`와 `v1.0.0 - 유사 이슈 제안 추가(댓글 끔)`, **Describe changes**는 `새 워크플로: 이슈 카드와 벡터 30분마다 갱신`과 `새 워크플로: 신규 이슈 유사 사례 검색, 댓글은 dry run`.
- **성공 시:** 둘 다 Publish된 것으로 보이고, **Executions**에 카드 워크플로가 30분마다, 제안 워크플로가 10분마다 오류 없이 돕니다.
- **근거:** Publish는 기록됨(2026-12-21). 1~2번은 하지 않았습니다. 소유자가 바로 운영 댓글로 가기로 했습니다(2026-12-22).

#### 5I.9 봇 댓글 빼기(SG-07)와 댓글 켜기

아침 브리핑과 업무 중 확인은 Jira 댓글과 Jira의 `updated` 시각을 읽습니다. `opsflow-bot`이 댓글을 쓰기 전에, 두 워크플로가 이 계정의 댓글을 엔지니어 기록으로 세지 않게 바꿉니다.

- **화면:** n8n → `opsflow-followup-alert`, 다음 `opsflow-followup-checkpoint`, 다음 운영 VM 터미널.
- **할 일:**
  1. `opsflow-followup-alert` → `Postgres - 알림 설정 읽기` → **Query**(고정 텍스트)를 아래로 바꿉니다.

     ```sql
     SELECT s.enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(l.new_issue_key, json_build_object('at', l.at, 'prev', c.updated_at))
                 FROM (SELECT new_issue_key, max(followup_sent_at) AS at FROM similar_issue_link WHERE followup_sent_at IS NOT NULL GROUP BY new_issue_key) l
                 JOIN similar_issue_card c ON c.issue_key = l.new_issue_key), '{}'::json) AS bot_touch
     FROM alert_setting s WHERE s.id = 1;
     ```

  2. 같은 워크플로의 `Code - AI 요청 구성` 코드를 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)로, `Code - 알림 대상 계산` 코드를 [`code-alert-targets.js`](../../workflows/opsflow-followup-alert/code-alert-targets.js)로 바꿉니다. **Publish**: **Version name**은 **Publish Timeline**의 직전 버전에서 Z를 하나 올립니다(예: `vX.Y.(Z+1) - 봇 댓글 제외`). **Describe changes**는 `알림 설정 읽기·AI 요청 구성·알림 대상 계산: opsflow-bot 댓글을 기록에서 제외`.
  3. `opsflow-followup-checkpoint` → `Postgres - 알림 설정 읽기` → **Query**(고정 텍스트)를 아래로 바꿉니다.

     ```sql
     SELECT s.check_enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
       COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id, 'owner', owner_slack_user, 'backup', backup_slack_user)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
       COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
       COALESCE((SELECT json_object_agg(customer_option_id, json_build_object('channel_id', channel_id, 'ts', ts)) FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '{}'::json) AS briefings,
       COALESCE((SELECT json_agg(DISTINCT issue_key || '|' || rule || '|' || basis) FROM alert_sent WHERE rule IN ('unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate') AND sent_at > now() - interval '180 days'), '[]'::json) AS sent
     FROM alert_setting s WHERE s.id = 1;
     ```

  4. 이 워크플로의 `Code - AI 요청 구성` 코드도 같은 [`code-ai-request.js`](../../workflows/opsflow-followup-alert/code-ai-request.js)로 바꾸고 같은 방식으로 **Publish**합니다(`vX.Y.(Z+1) - 봇 댓글 제외`, `알림 설정 읽기·AI 요청 구성: opsflow-bot 댓글을 기록에서 제외`).
  5. `opsflow-bot`이 요청 스페이스에 댓글을 달 수 있는지 확인합니다: Jira → 스페이스 → **Space settings** → **Permissions** → *Add comments*에 `opsflow-bot`이 속한 그룹이나 역할이 있는지 봅니다.
  6. 운영 VM에서:

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;"
     ```

- **성공 시:** 두 `Postgres - 알림 설정 읽기`에서 **Execute step**을 누르면 `jira_bot_account_id`가 채워져 있고, 아침 브리핑 쪽에는 `bot_touch`도 보입니다(첫 후속 댓글 전에는 `{}`). `UPDATE`는 `UPDATE 1`을 출력합니다. 비슷한 사례가 있는 다음 신규 이슈에 10분 안에 `opsflow-bot` 댓글이 달리고, `similar_issue_run`에 그 이슈가 `commented`로 남습니다.
- **실패 시 확인:** `relation "similar_issue_link" does not exist`: 5I.3을 먼저 합니다. `column s.jira_bot_account_id does not exist`: 마이그레이션 `0013`을 실행합니다. `jira_bot_account_id`가 비어 있으면 5I.3처럼 넣습니다. `similar_issue_run.detail`에 `403`과 함께 `failed`: `opsflow-bot`이 스페이스에 댓글을 달 권한이 없습니다(5번). 댓글을 다시 끄려면 같은 `UPDATE`를 `false`로 실행합니다.
- **바뀌는 점:** `opsflow-bot` 댓글은 AI 입력, 댓글 수, 마지막 댓글 시각에서 빠지므로 *첫 기록 없음*, *기록 공백*, 약속 확인은 사람 댓글만 봅니다. `opsflow-bot`의 후속 댓글이 이슈의 마지막 변경이면, 3영업일 규칙은 그 댓글이 아니라 이슈 카드가 마지막으로 바뀐 시각(사람의 기록)부터 셉니다. 이미 `dry_run`으로 처리된 이슈에는 댓글이 달리지 않습니다.
- **근거:** 일부 기록: 두 워크플로 변경은 2026-12-22 운영 n8n에서 Publish했습니다. `UPDATE`와 첫 댓글은 확인이 남았습니다.

### 완료 확인

카드 표가 스페이스의 이슈를 덮고, 신규 가상 이슈에 10분 안에 맞는 과거 사례가 담긴 dry run 댓글이 만들어지며, Jira에는 아무것도 쓰지 않습니다.

### 다음 단계(이 Phase 밖)

- **찾은 사례 측정:** 정답을 아는 10건으로 하는 5I.8 확인, 영어로 적힌 고객사 이름의 별칭 목록.

### 참고

- **끄기:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;` 카드는 남고 다른 것은 바뀌지 않습니다.
- **없애기:** `DROP TABLE similar_issue_link, similar_issue_run, similar_issue_card, similar_card_cursor; ALTER TABLE alert_setting DROP COLUMN similar_enabled, DROP COLUMN similar_comment_enabled;` 카드는 Jira에서 언제든 다시 만들 수 있습니다.
- **다른 임베딩 모델:** 한 모델로 만든 카드는 다른 모델과 비교하지 않습니다(`embed_model`). 모델을 바꾸면 `UPDATE similar_card_cursor SET since = '2000-01-01';`과 `DELETE FROM similar_issue_card;`를 실행하고 5I.5를 다시 합니다.
- **한도**(각 Code 파일 맨 위): 실행마다 카드 30개, 신규 이슈 5건, 후보 30개, 사례 3건, 후속 댓글 10개.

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
