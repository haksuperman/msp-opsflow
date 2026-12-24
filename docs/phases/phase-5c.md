# Phase 5C guide: register the first mail from a mail file

[English](#phase-5c-guide-register-the-first-mail-from-a-mail-file) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Built:** reading mail files (5C.8), refusing a mail already registered and spotting its replies and forwards (5C.9 to 5C.13), and uploading attachments and inline images to the new issue (5C.14). **Optional, not done:** the Jira field `메일 Message-ID` (5C.4, 5C.5). **Planned:** linking replies and GenAI help.
- **Verified (synthetic):** the groupware webmail and classic Outlook each give a mail file; Outlook forwards point to the first mail in `In-Reply-To` and `References`; groupware replies and forwards carry no reply headers but quote the first mail in a fixed block. Records are in the [rollout plan, Phase 5C](../oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file).
- **Partly verified (2026-12-18):** real `.msg` files dragged from Korean-language classic Outlook are read in the page; a reply whose quote starts with a one-line *…님이 작성:* header is split (checked locally only).
- **Not verified:** customers' mail clients.
- **Verified (2026-12-19):** Jira attachment upload under the service account `opsflow-bot` with synthetic data ([Phase 3](phase-3.md)).
- **Result not yet recorded:** registering a second issue from a mail that is already registered, or from a reply to one, after the reviewer ticks *별개의 이슈 등록 건임을 직접 확인했습니다*.
- **Checked locally only (2026-12-19):** the grey hint with examples under **이전 메일 인용도 AI 초안 분석에 넣기** (5C.8) and the upload status labels and progress bar (5C.14).
- **Applied, result not yet checked (2026-12-24):** leaving out the pictures of earlier mails (5C.14b) and no longer filling the Jira field `메일 제목` (5C.4b).
- Requirements are ML-01 to ML-10 in the [requirements](../requirements.md#1a-mail-file-intake); the flow is in the [MVP design, 2A](../mvp-design.md#2a-mail-file-intake-designed-not-built).
- Use synthetic mails only: send them between your own accounts, write no customer names, and never copy real header values (they contain internal domains) into chat, Jira comments or this repository.

## Before you start

- [Phase 5A](phase-5a.md) is complete: the intake web, the draft and submit APIs and the request space work.
- Have open: the groupware webmail, classic Outlook connected to the same mailbox, and Notepad (or any plain text editor).

## Workflow at a glance

- **Built:** `Intake web: drop .eml/.msg → parse in browser` → `opsflow-intake-mail-check-api`: `Webhook - 메일 확인 요청 수신` → `Code - 메일 확인 요청 검증` → `If - 메일 확인 요청 통과` → `Postgres - 등록 메일 대조` → `Code - 메일 판정 응답 구성` → `Respond - 메일 판정` → verdict under the mail card with the customers the matches were registered for (a registered mail and its replies and forwards go on only when ticked as sent to another customer; a mail with reply signs but no registered original needs a tick) → review screen refuses a customer the mail is already registered for → existing draft call → submit API with `mail`: `Postgres - 접수 ID 선점` (2C) checks the mail again for the chosen customer and refuses the same mail with 409 `mail_duplicate` and a reply or forward of a registered mail with 409 `mail_linked`, otherwise claims the mail and the intake ID together → `Jira - 이슈 생성` → `Postgres - Jira 키 저장` (3C) puts the key on the mail row too.
- **Planned:** linking replies to the issue, `OCI GenAI` for unknown quote formats and candidate issues.
- **Existing flows:** pasted requests are unchanged; the same-intake-ID guard (IN-07) and the unknown-result rule (IN-08) still apply. The 5D/5E briefings read the issue description, whose mail header lines carry names only (no addresses).

## Steps

### 5C.1 Make a synthetic mail chain

- **Where:** groupware webmail, then classic Outlook.
- **Do:**
  1. In the webmail, send a new mail to yourself. Subject `OpsFlow 테스트 첫 메일`, body `가상 요청입니다`.
  2. Reply to it in the webmail, delete the `RE:` prefix and change the subject to `OpsFlow 테스트 회신`.
  3. Forward the first mail in the webmail with the subject `OpsFlow 테스트 전달`.
  4. In Outlook, reply to and forward the same first mail once each, editing the subjects the same way.
- **Success:** five mails in the inbox: one first mail, two replies, two forwards.
- **If it fails:** a mail missing from the inbox may sit only in the sent folder; send it to yourself again.
- **Source:** Recorded (2026-12-15).

### 5C.2 Save each mail as a file

- **Where:** groupware webmail inbox, and classic Outlook.
- **Do:** open each mail in the webmail and click **원문 받기**. In Outlook, drag one mail onto the desktop.
- **Success:** the webmail gives `.eml` files; Outlook gives a `.msg` file.
- **If it fails:** no **원문 받기** button: look for *EML로 저장*, *PC에 저장* or *원본 보기* in the mail's menu; the name differs by product.
- **Source:** Recorded (2026-12-15).

### 5C.3 Read the headers and quoted blocks

- **Where:** Notepad.
- **Do:**
  1. Open the first mail's `.eml`. Copy the part of the `Message-ID:` value between `<` and `@`.
  2. Open each other `.eml` and search (Ctrl+F) for that text.
  3. In each file, note whether `In-Reply-To:` and `References:` exist, and how the quoted earlier mail starts in the body.
- **Success:** the result matches this table.

  | Mail | Reply headers | Quoted block in the body |
  | --- | --- | --- |
  | Outlook reply or forward | `In-Reply-To` and `References` contain the first mail's ID | `From:` / `Sent:` / `To:` / `Subject:` (time to the minute) |
  | Groupware reply or forward | none | `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :` (time to the second) |

- **If it fails:** the ID is found nowhere: you may have copied past the `@`, or saved the sent-folder copy. Korean subjects look like `=?UTF-8?B?...?=`; that is normal encoding.
- **Source:** Recorded (2026-12-15), except the Outlook reply, which was checked by the operator but not inspected as a file.

### 5C.4 Create the mail field (optional)

- **Where:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, then add the field to the `작업` create screen of the request space (as in [Phase 3, step 3.3](phase-3.md#33-create-the-intake-fields)).
- **Do:** create one field. The mail subject has no field of its own; it is in the description.

  | Field | Type | Filled by |
  | --- | --- | --- |
  | `메일 Message-ID` | Short text | Workflow, from the mail's `Message-ID` |

- **Success:** a manual `작업` item shows the field on the create screen, and JQL `"메일 Message-ID" ~ "test"` runs without an error.
- **If it fails:** a field missing from the create screen is also missing from create metadata in 5C.5.
- **Source:** Reconstructed; not done yet.

### 5C.4b Remove the 메일 제목 field

For a setup that has the Jira field `메일 제목`. The subject is already the first line of the source text in the description, so the field is not needed (owner decision, 2026-12-24). Skip this step on a new setup. **Keep the order:** if the field is deleted in Jira while the node still fills it, mail registration fails.

- **Where:** n8n → `opsflow-intake-submit-api` → `Code - Jira 등록 데이터 구성`, then Jira.
- **Do:**
  1. In the Code node delete the two lines below. In your node the first line may hold a real `customfield_<number>` instead of the placeholder; delete it all the same.
  2. **Publish**. If you are also doing [5A.5c](phase-5a.md#5a5c-show-the-source-text-below-a-divider), make both edits and publish once. Otherwise raise the last number of the version in the Publish Timeline, for example **Version name** `vX.Y.Z - 메일 제목 필드 제거`, **Describe changes** `Code - Jira 등록 데이터 구성: 메일 제목 필드 넣기 삭제`.
  3. Register one synthetic mail in the intake web.
  4. Only after that works, delete the field in Jira: **⚙ Settings** → **Work items** → **Fields** → the `⋯` menu of `메일 제목` → move it to the trash. Before that, check that no filter, board or automation uses the field.
- **Find and delete (JavaScript in the Code node):**

     ```js
     mailSubject: "<CF_MAIL_SUBJECT>",      // 메일 제목
     ```

     ```js
     ...(req.mail && ready(FIELD.mailSubject) && req.mail.subject ? { [FIELD.mailSubject]: req.mail.subject } : {}),
     ```

- **Success:** the synthetic mail creates an issue, the subject is in the first line of the source text (`제목: …`), and after the field is gone a second synthetic mail still registers.
- **If it fails:**
  - Registration fails with HTTP 500 after the field was deleted, and the n8n run shows Jira `400` naming the field: a line is left in the node, or the change was not published. Fix the node, or restore the field from the trash.
  - `mailSubject` is not in your node: the node is already up to date; go to item 3.
- **Source:** Recorded (code, checked locally; published on the operations n8n by the operator on 2026-12-24). The registration check and the deletion in Jira are not yet recorded. The Jira menu is reconstructed.

> **Placeholder** `<CF_MAIL_SUBJECT>`: the old `fieldId` of `메일 제목`. You do not need to look it up; delete the whole line.

> **Note:** issues registered earlier lose the value of this field when it is deleted, but the subject stays in their description. The duplicate check does not use the field; it compares with the `mail_message` table (5C.9).

### 5C.5 Note the new field ID

- **Where:** browser signed in to Jira.
- **Do:** open the second address of [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids) again and find the new field.
- **Success:** it appears with a `fieldId` of the form `customfield_<number>`. Write it in your private notes.
- **If it fails:** see 5C.4.
- **Source:** Reconstructed; not done yet.

> **Placeholder** `<CF_MAIL_MESSAGE_ID>`: the `fieldId` of `메일 Message-ID` on that page.

### 5C.6 Check the attachment settings

- **Where:** Jira → **⚙ Settings** → **System** → **Attachments**; then the request space → **Space settings** → **Permissions**.
- **Do:** check that attachments are enabled and note the maximum size. In the space permissions, check that the service account `opsflow-bot` has **Create attachments** through its role.
- **Success:** attachments are on, the size limit is noted, and the role of `opsflow-bot` has **Create attachments**.
- **If it fails:** without Jira admin rights the System menu is missing; ask an admin for the two values.
- **Source:** Reconstructed from the Atlassian documentation; menu names may differ on your site.

### 5C.7 Upload one synthetic file to a test issue

- **Where:** VM shell.
- **Do:** pick an existing synthetic test issue, then run the commands. `read -s` asks for the token on screen so it does not stay in shell history.
- **Paste:**

  ```bash
  read -r -p 'Service account email: ' JE; read -rs -p 'opsflow-jira-bot-work token: ' JT; echo
  printf 'OpsFlow attachment test\n' > /tmp/opsflow-attach-test.txt
  curl -s -o /dev/null -w '%{http_code}\n' -u "$JE:$JT" -X POST \
    -H 'X-Atlassian-Token: no-check' \
    -F 'file=@/tmp/opsflow-attach-test.txt' \
    'https://api.atlassian.com/ex/jira/<CLOUD_ID>/rest/api/3/issue/<TEST_ISSUE_KEY>/attachments'
  unset JE JT; rm -f /tmp/opsflow-attach-test.txt
  ```

- **Success:** `200`, and the issue's **Attachments** shows `opsflow-attach-test.txt`.
- **If it fails:** `401` with "scope does not match": the token lacks the attachment write scope listed in the Jira REST reference (see References); `403`: no **Create attachments** permission (5C.6); `415`: the `X-Atlassian-Token` header or the `file` field name is wrong.
- **Source:** Reconstructed; not done yet.

> **Placeholders**
> - `<CLOUD_ID>`: see [Phase 3, step 3.5](phase-3.md#35-find-the-cloud-id).
> - `<TEST_ISSUE_KEY>`: the key of a synthetic issue in the request space, shown at the top of the issue (for example `<KEY>-12`).

### 5C.8 Read mail files in the intake web

- **Where:** VM shell, then the browser through the SSH forward of [Phase 5A, step 5A.10](phase-5a.md#5a10-submit-from-the-browser).
- **Do:** the page files are already served ([Phase 5F, step 5F.3.3](phase-5f.md#5f33-serve-every-page-from-one-entry)). This step uses `?mock=1`, so no n8n or Jira change is needed yet. Without `?mock=1`, until 5C.10 to 5C.12 are done, the card says *등록된 메일인지 확인하지 못했습니다(HTTP 404)*; a first mail can still be registered and a reply needs the tick.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  ls -l frontend/html/assets/mail.js frontend/html/assets/vendor/mail-parsers.js
  ```

  Then in the browser (Ctrl+Shift+R first):
  1. Open `http://localhost:<LOCAL_PORT>/?mock=1`.
  2. Choose **메일**, then drag [`fixtures/mail/first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml) onto the **메일 파일** area, or click **파일 선택**.
  3. Click **파일 빼기 (이전으로)**, then drop [`fixtures/mail/reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml). Do the same with [`fixtures/mail/reply-gmail.synthetic.eml`](../../fixtures/mail/reply-gmail.synthetic.eml), a reply whose quote starts with the one-line header *…님이 작성:*: the yellow note shows *근거: 제목의 Re·Fw · 본문의 이전 메일 인용 1개*, and after the tick the draft source holds only *추가로 확인 부탁드립니다. 감사합니다.*
  4. Drop one of your own synthetic test mails from 5C.2, including the Outlook `.msg`.
  5. With the first synthetic mail, click **초안 만들기**.
- **Success:** both files are listed. For the first mail the card shows the subject, sender, recipient and `2026-12-15 10:05 (KST)`, one blue note below the card *첫 메일로 보이고, 등록된 메일과 겹치지 않습니다*, and two files to upload (`image_1` as 본문 이미지, `가상-오류로그.txt` as 첨부; the `.eml` itself is not uploaded); **메일** is selected and there is no **상세 내용** box: the draft is made from the mail's header lines and newly written body. The reply shows one yellow note that the registered original was not found, with *근거: 본문의 이전 메일 인용 1개* and the tick box *Jira에서 찾아보고 원래 메일의 이슈가 없음을 직접 확인했습니다* (in the mock nothing is registered yet), and the quote is left out of the draft until **이전 메일 인용도 AI 초안 분석에 넣기** is ticked. Under that box a grey hint reads *체크하지 않으면 받은 메일의 본문만 분석하고, 그 아래에 붙은 이전·전달 메일은 뺍니다. 요청 내용이 붙은 메일에 있으면 체크하세요. 예:* followed by two examples, *OCI 공지를 전달한 신규 메일* and *고객이 포워딩 메일을 포함해 요청한 신규 메일* (tick it when the request itself lives in the forwarded part). Choosing **메신저** or **유선** removes the mail card and shows only **상세 내용** (its border turns green on hover like the drop area, which fills only while a file is dragged over it, and **초안 만들기** stays disabled with *상세 내용을 입력하면 초안을 만들 수 있습니다* until text is entered; **메일** is selected when the page opens and after *새 접수*); a mail file is accepted only in the **메일 파일** area after **메일** is chosen; dropped elsewhere it is ignored. **메일** has no text box: mail is taken only as a file, and **초안 만들기** stays disabled with *메일 파일을 올리면 초안을 만들 수 있습니다* until a file is dropped. On the review screen the left panel shows the mail subject, file and attachments, and **시작일** is `2026-12-15` with the hint *메일을 보낸 날짜입니다*.
- **If it fails:**
  - `No such file` for `mail-parsers.js`: the `vendor` folder was not copied; run the block of 5F.3.3 again.
  - *메일 분석 기능을 불러오지 못했습니다*: the browser could not load that file; check the browser console (F12) for a Content-Security-Policy message.
  - *메일 형식을 알아보지 못했습니다*: the file is not a mail file, or is damaged; open it in Notepad (`.eml`) or Outlook (`.msg`).
  - Dropping opens the file in a new tab: the page was not reloaded after the update.
- **Source:** Checked locally on 2026-12-16 with `?mock=1` in Chromium: the two synthetic fixtures, two public sample `.msg` files from the msgreader project, and the six test mails of 5C.1 (classification matched 5C.3 for all six).

> **Note:** the mail file is read only in the browser. Besides the source text made from the mail (header lines with names only, and the newly written body), the page sends only the mail key, reply-header Message-IDs and quoted-block lines (5C.10) and the subject, sender and sent time (5C.11). Attachments and inline images go only to the new Jira issue after it is created (5C.14); the original mail file is not sent anywhere.

> **Placeholders**
> - `<OPS_DIR>`: the folder of the original Compose project, found in [Phase 3, step 3.1](phase-3.md#31-check-the-compose-project).
> - `<LOCAL_PORT>`: the local port of the SSH forward to `127.0.0.1:8080`, set in [Phase 5A, step 5A.10](phase-5a.md#5a10-submit-from-the-browser).

### 5C.9 Check the mail table

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** the table `mail_message` was made in [Phase 2, step 2.7](phase-2.md#27-create-every-table) (migrations [`0005`](../../db/migrations/0005_mail_intake.sql) and [`0006`](../../db/migrations/0006_mail_customer.sql)). It holds one row per registered mail and customer, keyed by the mail's Message-ID (or, when a mail has none, `nomid:` + sender + sent minute + normalised subject), with the intake ID, the Jira key (empty while the issue is being created), the sender, the sent time and the normalised subject. The same mail and its replies are refused only for the same customer, so a mail forwarded on to another customer can be that customer's new issue.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c '\d mail_message'
  ```

- **Success:** `\d` lists the column `customer`, the primary key `mail_message_pkey` on `(message_key, customer)` and the indexes `mail_message_subject_idx` and `mail_message_intake_idx`.
- **If it fails:** `Did not find any relation`: do step 2.7.
- **Source:** Recorded (2026-12-22, PostgreSQL 17 container).

### 5C.9b Paste the workflows (quick way)

- **Where:** the paste page of [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows), then n8n.
- **Do:** paste `opsflow-intake-mail-check-api` and `opsflow-intake-attach-api` as two workflows and **Publish** both with **Version name** `v1.0.0 - 최초 배포`. If you pasted the submit API in 5A.1b, 5C.11 is already done. Go to **5C.12**, and in 5C.14 start from item 2.
- **Success:** 7 and 11 nodes, no red warning, both published.
- **If it fails:** see the red-warning notes in [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows).
- **Source:** Run on 2026-12-22: pasted into an empty n8n 3.4.4 and run to the end against mock Jira, GenAI and Slack servers. Not connected to the real services.

### 5C.10 Build the mail-check API

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name `opsflow-intake-mail-check-api`, tags `opsflow`, `intake`, `api`. The page calls it right after reading a mail file. It only reads `mail_message`; it never writes or calls Jira. It receives no body text or attachments (ML-10), only the mail key, the Message-IDs in the reply headers and the quoted blocks (sender, sent minute, normalised subject).
  1. **Webhook**, named `Webhook - 메일 확인 요청 수신`: **HTTP Method** `POST`; **Path** `opsflow/intake/v1/mail-check`; **Authentication** *Header Auth*, credential `opsflow-frontendhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, named `Code - 메일 확인 요청 검증`, *Run Once for All Items*, JavaScript: paste [`code-mail-check-validate.js`](../../workflows/opsflow-intake-mail-check-api/code-mail-check-validate.js).
  3. **If**, named `If - 메일 확인 요청 통과`: **Boolean** → `{{ $json.ok }}` → *is true*. On **false** add **Respond to Webhook**, named `Respond - 메일 확인 검증 실패`: *JSON*, **Response Code** `400`, **Response Body** (Expression):

     ```text
     {{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}
     ```

  4. On **true** add **Postgres**, named `Postgres - 등록 메일 대조`: **Credential** `opsflow-postgres`; *Execute Query*; **Query**: the whole of [`mail-check.sql`](../../workflows/opsflow-intake-mail-check-api/mail-check.sql); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ $json.message_key, $json.references_json, $json.quotes_json ] }}
     ```

     **Settings** → **Always Output Data** on.
  5. **Code**, named `Code - 메일 판정 응답 구성`, *Run Once for All Items*: paste [`code-mail-check-response.js`](../../workflows/opsflow-intake-mail-check-api/code-mail-check-response.js).
  6. **Respond to Webhook**, named `Respond - 메일 판정`: *JSON*, **Response Code** `200`, **Response Body** (Expression):

     ```text
     {{ JSON.stringify($json) }}
     ```

  7. **Publish**: **Version name** `v1.0.0 - 메일 중복·회신 확인 API 추가`, **Describe changes** `Webhook·검증·등록 메일 대조·판정 응답 노드 구성`.
- **Success:** the production URL ends with `/webhook/opsflow/intake/v1/mail-check`. The answer is `{"status":"ok","verdict":...,"same_mail":...,"issues":[...]}` where `verdict` is one of:
  - `duplicate`: this very mail is already registered (`same_mail.jira_key`).
  - `pending`: this mail was claimed but its Jira result is unknown (`same_mail.intake_id`, IN-08).
  - `linked`: a registered mail is named in the reply headers (`reply_header`) or quoted in the body (`quoted_mail`); `issues` lists the Jira keys.
  - `unknown`: nothing registered matches.

  `same_mail.customers` and each `issues[].customers` list the customers those mails were registered for (`""` for a row recorded before 0006). The page does not know the customer yet at this point, so it shows them and lets the reviewer go on only for a different customer; the submit API checks the chosen customer again (5C.11).
- **If it fails:** `could not determine data type of parameter $2`: the **Query Parameters** field is not in Expression mode. An empty answer: **Always Output Data** is off on the Postgres node.
- **Source:** The SQL and both Code nodes were run on 2026-12-17 against a local PostgreSQL 16 and an n8n-style test harness (same mail, Outlook reply header, groupware quoted block in KST seconds, wrong minute, quote without address).

> **Note** `opsflow-postgres` is the n8n Postgres credential for database `opsflow` ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials)).

### 5C.11 Make the submit API refuse a registered mail and its replies

- **Where:** n8n → `opsflow-intake-submit-api` (built in [Phase 5A](phase-5a.md)).
- **Do:** five node changes. A pasted request (no mail file) behaves exactly as before.
  1. `Code - 등록 요청 검증`: replace the code with the current [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js). It accepts an optional `mail` object (`message_key`, `sender`, `sent_at`, `subject`, `subject_norm`, and the reply-header Message-IDs `references` and quoted blocks `quotes`) and returns `400` with `errors.mail` if it is malformed. When `mail.split` is `true` (the reviewer ticked *별개의 이슈 등록 건* and chose a customer the mail is already registered for), the mail fields for the guard below are left empty, so the issue is registered like a non-mail request and adds no mail record; the Jira field `메일 Message-ID` is still filled.
  2. `Code - Jira 등록 데이터 구성`: replace the code with the current [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js) and enter again the values you replaced in [5A.5](phase-5a.md#5a5-build-the-jira-payload). Leave `<CF_MAIL_MESSAGE_ID>` as it is until 5C.4 and 5C.5 are done: while it is a placeholder the mail field is skipped.
  3. `Postgres - 접수 ID 선점`: **Query** → part **2C)** of [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql); **Query Parameters** (Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm, $('Code - 등록 요청 검증').first().json.customer, $('Code - 등록 요청 검증').first().json.mail_references_json, $('Code - 등록 요청 검증').first().json.mail_quotes_json ] }}
     ```

     In one statement it checks the mail again against the same customer's records (and rows without a customer): the same mail returns `mail_duplicate`, a mail whose reply headers or quoted blocks name a registered mail returns `mail_linked`. Only otherwise does it write the mail row and then claim the intake ID. Two people who drop the same mail for the same customer at the same time get one issue; the second gets `mail_duplicate`.
  4. `Postgres - Jira 키 저장`: **Query** → part **3C)** of the same file. **Query Parameters** stay as they are. 3C does not touch `updated_at` of `jira_submission_guard`.
  5. `Respond - 중복 접수`: **Response Body** (Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id, mail_duplicate: $json.mail_duplicate === true, mail_linked: $json.mail_linked === true, jira_key: $json.mail_jira_key ?? $json.guard_jira_key ?? null }) }}
     ```

  6. **Publish**: check the previous version in the Publish Timeline and raise the minor number, for example **Version name** `v1.3.0 - 메일 중복 등록 차단 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 접수 ID 선점 2C·Jira 키 저장 3C, 중복 접수 응답에 mail_duplicate·mail_linked 추가`.
- **Success:** a pasted request still returns `created` and makes one test issue. `SELECT count(*) FROM mail_message;` is unchanged by it. The mail cases are checked in 5C.13.
- **If it fails:** `relation "mail_message" does not exist`: the migrations of Phase 2 were not applied. `400` with `mail`: the page sent a mail object the code rejects; report the error text.
- **If a mail stays *pending*:** when `Jira - 이슈 생성` fails after the claim, the mail row keeps an empty Jira key and the page refuses that mail with *결과가 확인되지 않았습니다* (IN-08). First search Jira for the mail's title and the time of the attempt. If an issue exists, store its key:

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE mail_message SET jira_key = '<JIRA_ISSUE_KEY>', updated_at = now() WHERE intake_id = '<INTAKE_ID>' AND jira_key IS NULL;"
  ```

  If no issue exists, release the mail so it can be registered again (the guard row of the intake ID stays, so that ID is never reused):

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM mail_message WHERE intake_id = '<INTAKE_ID>' AND jira_key IS NULL;"
  ```

  Each command prints `UPDATE 1` or `DELETE 1`; `0` means the intake ID was typed wrong or the row already has a key.

> **Placeholders**
> - `<INTAKE_ID>`: the intake ID in the page's red note, for example `opsflow-1734400000000`.
> - `<JIRA_ISSUE_KEY>`: the key of the issue you found in Jira by its title and time.
- **Source:** Code and SQL checked on 2026-12-17 locally: first claim; same mail and same customer under a new intake ID → `mail_duplicate` with the stored key and no intake claimed; same mail for another customer → created; reply header or quoted block of a registered mail → `mail_linked` for that customer, created for a third customer; row without a customer blocks every customer; two sessions claiming the same mail at once → one created, the other `mail_duplicate`, no stray intake row; pasted request unchanged.

### 5C.12 Check the mail-check path

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** nginx already serves `/api/intake/v1/mail-check` (POST only, 20 s timeout). Sign in with the [sign-in helper](phase-5f.md#sign-in-helper-for-curl-checks), then call the path.
- **Paste:**

  ```bash
  curl -s -b "$j" -w '\nHTTP %{http_code}\n' -X POST -H 'Content-Type: application/json' \
    -d '{"message_key":"<opsflow-check-0001@example.invalid>","references":[],"quotes":[]}' \
    http://127.0.0.1:8080/api/intake/v1/mail-check
  ```

- **Success:** `{"status":"ok","verdict":"unknown","same_mail":null,"issues":[]}` and `HTTP 200`.
- **If it fails:** `HTTP 401`: `$j` is not set or the sign-in failed. `HTTP 404` with an n8n message: the workflow of 5C.10 is not published. `HTTP 403`: the header credential in the webhook differs from `OPSFLOW_INTAKE_WEBHOOK_KEY`.
- **Source:** Reconstructed.

### 5C.13 Check duplicates and replies end to end

- **Where:** the browser through the SSH forward (without `?mock=1`), then the VM shell.
- **Do:**
  1. Drop [`first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml). Make the draft, choose test values and click **Jira에 등록**.
  2. Click **새 요청 접수** and drop the same file again. Click **초안 만들기**.
  3. Tick *`<JIRA_PROJECT_KEY>-n`(customer of step 1)와 별개의 이슈 등록 건임을 직접 확인했습니다. 새 Jira 이슈로 등록합니다.*, check that the note under it changes to *만들어진 초안은 반드시 검토한 뒤 등록하세요*, click **초안 만들기**, choose the **same** customer as in step 1 and click **Jira에 등록** (a second request carried by the same mail). Click **새 요청 접수**, drop the same file, tick again, choose another test customer and click **Jira에 등록**.
  4. Click **새 요청 접수** and drop [`reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml). Click **초안 만들기**.
  5. Check the table:

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT message_key, customer, intake_id, jira_key, role, sent_at FROM mail_message ORDER BY created_at DESC LIMIT 3;"
     ```

- **Success:**
  1. Under the mail card the blue note *첫 메일로 보이고, 등록된 메일과 겹치지 않습니다. 새 이슈로 등록할 수 있습니다.*; one test issue is created.
  2. Below the mail card (outside it), a red note *이미 Jira에 등록된 메일입니다: `<JIRA_PROJECT_KEY>-n` (the customer of step 1)* and *이미 생성된 Jira 이슈에 이어서 기록하세요. 같은 메일에 담긴 다른 요청이면 아래 확인란을 체크하세요.* **초안 만들기** stops with *등록된 이슈 `<JIRA_PROJECT_KEY>-n`(…)와 별개의 요청이면 위 확인란을 체크하고 진행하세요. 만들어진 초안은 반드시 검토한 뒤 등록하세요.*
  3. With the same customer a second test issue is created; this one is left out of the mail records, so it adds no row. With another customer a third test issue is created and a row is added for that customer. Without the tick nothing goes past **초안 만들기**.
  4. A red note *등록된 이슈의 회신·전달 메일입니다:* listing the issues with their customers and *본문 인용*; **초안 만들기** stops until the tick. After the tick the reply can be registered as a separate issue for any customer.
  5. Two rows for `<first-0001@example.com>`, one per customer (the separate issue of step 3 for the same customer adds none), each with its intake ID and Jira key, `first`, and a sent time of 10:05 KST on 2026-12-15 (psql may print it in UTC as `2026-12-15 01:05:00+00`).
- **If it fails:** the note says *등록된 메일인지 확인하지 못했습니다*: the mail-check path does not answer; run the `curl` of 5C.12. Step 2 is not blocked but the row exists: compare the `message_key` with the file's `Message-ID` line.
- **To repeat the test:** the fixture's Message-ID is fixed, so remove its rows first: `DELETE FROM mail_message WHERE message_key = '<first-0001@example.com>';` (synthetic rows only).
- **Source:** The same sequence was run on 2026-12-17 in local Chromium with `?mock=1`, which imitates the SQL rules (including the customer rule); the non-mock path was checked only for the *could not check* note (HTTP 501 from a static server).

> **Placeholder** `<JIRA_PROJECT_KEY>`: the key of the request space ([Phase 3, step 3.2](phase-3.md#32-create-the-request-space)).

### 5C.14 Upload the mail files to the new issue

- **Where:** n8n → **Overview** → **Create workflow**, then the VM shell in `<OPS_DIR>`, then the browser.
- **Do:** after the issue is created, the page sends every listed file (attachments and inline images; there is no per-file choice, pictures found only in an earlier mail are left out as in 5C.14b, and the original mail file itself is not uploaded) one by one to a new API, which checks that the intake ID created that very issue and hands the file to Jira as an attachment. Files are not stored on the server (ML-10). A file over 15 MB, or one the browser cannot extract (for example a mail embedded in a `.msg`), is shown with a yellow *직접 첨부 필요* label and the reason next to its size (for example *15MB 초과*): attach it in Jira by hand.
  1. Create workflow `opsflow-intake-attach-api`, tags `opsflow`, `intake`, `api`, with these nodes:
     - **Webhook** `Webhook - 첨부 요청 수신`: `POST`, **Path** `opsflow/intake/v1/attach`, *Header Auth* `opsflow-frontendhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
     - **Code** `Code - 첨부 요청 검증`: [`code-attach-validate.js`](../../workflows/opsflow-intake-attach-api/code-attach-validate.js).
     - **If** `If - 첨부 요청 통과`: `{{ $json.ok }}` *is true*; **false** → **Respond to Webhook** `Respond - 첨부 검증 실패`, `400`, body `{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}`.
     - **Postgres** `Postgres - 첨부 대상 확인` (same credential as `Postgres - 접수 ID 선점`): **Query** from `SELECT EXISTS` in [`attach-target.sql`](../../workflows/opsflow-intake-attach-api/attach-target.sql), **Query Parameters** `{{ [ $json.intake_id, $json.jira_key ] }}`.
     - **If** `If - 첨부 대상 맞음`: `{{ $json.allowed }}` *is true*; **false** → **Respond to Webhook** `Respond - 첨부 대상 아님`, `403`, body `{{ JSON.stringify({ status: "forbidden" }) }}`.
     - **Code** `Code - 첨부 파일 꺼내기`: [`code-attach-file.js`](../../workflows/opsflow-intake-attach-api/code-attach-file.js).
     - **HTTP Request** `Jira - 첨부 추가`: the easiest way is to copy `Jira - 이슈 생성` from the submit workflow (Ctrl+C, Ctrl+V), rename it, and change it so the same Basic Auth credential `opsflow-jira-bot-work` is reused. **Method** `POST`; **URL** (Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.jira_key }}/attachments`; **Send Headers** on, `X-Atlassian-Token` = `no-check`; **Body Content Type** *Form-Data* with one parameter: **Parameter Type** *n8n Binary File*, **Name** `file`, **Input Data Field Name** `data`; **Settings** → **On Error** *Continue (using error output)*. The built-in **Jira Software** node is not used because it takes a different credential type (site URL and API token) from the Basic Auth credential that `Jira - 이슈 생성` uses through `<JIRA_API_BASE>`.
     - Success output → **Respond to Webhook** `Respond - 첨부 완료`, `200`, body `{{ JSON.stringify({ status: "ok", jira_key: $('Code - 첨부 파일 꺼내기').first().json.jira_key, file_name: $('Code - 첨부 파일 꺼내기').first().json.file_name }) }}`; error output → `Respond - 첨부 실패`, `502`, body `{{ JSON.stringify({ status: "jira_error" }) }}`.
     - **Publish**: **Version name** `v1.0.0 - 메일 첨부 업로드 API 추가`, **Describe changes** `Webhook·검증·첨부 대상 확인·파일 꺼내기·Jira 첨부 추가(HTTP Request)·응답 노드 구성`.
     > **Note** `<JIRA_API_BASE>` is `https://api.atlassian.com/ex/jira/<CLOUD_ID>` and `opsflow-jira-bot-work` is the Basic Auth credential of `Jira - 이슈 생성`; see [Phase 3, steps 3.5 and 3.8](phase-3.md#35-find-the-cloud-id). Copying the node keeps both, so nothing has to be typed again.
  2. Check that the path reaches n8n. nginx already serves it (`location = /api/intake/v1/attach`, POST only, 16 MB).
- **Paste** (VM shell, sub-step 2; sign in with the [sign-in helper](phase-5f.md#sign-in-helper-for-curl-checks) first):

  ```bash
  printf 'x' > /tmp/opsflow-attach-check.txt
  curl -s -b "$j" -w '\nHTTP %{http_code}\n' -F intake_id=opsflow-1 -F jira_key=NONE-1 -F file=@/tmp/opsflow-attach-check.txt http://127.0.0.1:8080/api/intake/v1/attach
  ```

- **Success:**
  - The `curl` returns `{"status":"forbidden"}` and `HTTP 403`: the path works, and a key that intake did not create is refused.
  - In the browser, register a synthetic mail (5C.13 step 1). The result screen shows *Jira 이슈에 파일을 첨부하고 있습니다* with a progress bar and a label per file that moves from *대기* to *올리는 중* to *✓ 첨부됨*, then the title *파일 2개를 Jira 이슈에 첨부했습니다* with a check. A failed file shows a red *실패 · HTTP 502* (or *시간 초과*, *연결 실패*) and the title becomes *파일 2개 중 1개를 첨부했습니다*. The issue's **Attachments** shows the files with their names.
- **If it fails:**
  - `HTTP 502` on every file, and the n8n run shows Jira `400` *Required part 'file' is not present*: in `Jira - 첨부 추가` the body row's **Parameter Type** is *Form Data* (text). Set it to **n8n Binary File**, **Name** `file`, **Input Data Field Name** `data`.
  - `HTTP 413` from nginx: the template is not the repository version. `413` from n8n for a large file: raise `N8N_PAYLOAD_SIZE_MAX` or attach that file by hand.
  - `HTTP 400` with `file`: n8n did not receive a file; check that the Webhook node has no **Raw Body** option on.
  - *실패 · HTTP 502* on the result screen: open **Executions** and read the error of `Jira - 첨부 추가` (for example the attachment size limit in Jira, or the credential).
  - Korean file names show garbled in Jira: report it with the file name pattern; it depends on how n8n passes the name.
- **Source:** Code nodes and the SQL checked on 2026-12-18 locally (valid request; bad key; no file; two files; file taken back from the webhook; target check before and after the key is stored, another key, a quote in the key). Page checked in local Chromium with `?mock=1` (all three files uploaded; on 2026-12-18 the per-file checkboxes were removed at the owner's request). On 2026-12-19, at the owner's request, the status display became labels, a progress bar and a finished title; waiting, uploading and attached were checked in local Chromium with `?mock=1` (failed and *직접 첨부 필요* only on a synthetic screen). The Jira upload ran on 2026-12-19 under `opsflow-bot` with synthetic data; the status display is not separately confirmed there.

### 5C.14b Leave out the pictures of earlier mails

- **Where:** the VM shell, then the browser.
- **Do:** only the page files change; n8n stays as it is. Deploy them with the block of [Apply a change from GitHub](../operations-runbook.md#apply-a-change-from-github), then open the page with Ctrl+Shift+R. When a mail carries earlier mails below it, a picture that appears only in that earlier part is not uploaded unless **이전 메일 인용도 AI 초안 분석에 넣기** is ticked. A picture that is also in the new part, such as a shared signature logo, is uploaded.
- **Paste:** nothing to paste. Open `http://localhost:<LOCAL_PORT>/?mock=1`, choose **메일** and drop [`reply-images.synthetic.eml`](../../fixtures/mail/reply-images.synthetic.eml).
- **Success:** the list shows `new-screen.png` and `logo.png`, and below it *이전 메일에 있던 사진 2개는 올리지 않습니다*. Tick the box: all four pictures are listed. Untick it: two again.
- **If it fails:**
  - All four are listed at once: the old page files are still in use; copy them again and press Ctrl+Shift+R.
  - A real mail still lists old pictures: the page could not tell where the earlier mail starts or where the picture sits, so it keeps every picture rather than losing one. Note the mail program and how its quote begins (no mail content) and add the format to [`mail.js`](../../web/intake/assets/mail.js).
- **Source:** Checked locally on 2026-12-24 with `?mock=1` in Chromium: 12 synthetic `.eml` and `.msg` files, including HTML wrapped in RTF as Outlook saves it. Deployed to the operations VM by the operator the same day; not yet checked with a real mail.

> **Note:** ordinary attachments such as documents are always listed, even when they came with a forwarded mail: a mail file does not say which mail in the chain they belong to.

### Remaining build steps (planned)

1. **Jira mail field** (after 5C.4 and 5C.5): replace `<CF_MAIL_MESSAGE_ID>` in `Code - Jira 등록 데이터 구성`.
2. **Link instead of create:** when the verdict is `linked`, record the reply as `role = 'linked'` on the existing issue (ML-09) instead of only refusing.
3. **GenAI help:** when no exact match is found but the mail looks like a reply, ask OCI GenAI to read an unknown quote format and suggest candidate issues; a person still decides.

## Exit check

See the exit criteria in the [rollout plan, Phase 5C](../oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file).

## Notes

- Mail files shared for analysis should be synthetic. If a real mail must be checked, read it on your own PC and report only which lines exist.
- Pasting a whole mail file into a chat may be cut at about 100 KB; headers and the text part come first, so they usually survive.

---

## 한국어

### 상태와 범위

- **구축:** 메일 파일 읽기(5C.8), 이미 등록된 메일 거절과 회신·전달 알아보기(5C.9~5C.13), 첨부와 본문 이미지를 새 이슈에 올리기(5C.14). **선택, 미실시:** Jira `메일 Message-ID` 필드(5C.4·5C.5). **계획:** 회신 연결, GenAI 보조.
- **검증(가상 데이터):** 그룹웨어 웹메일과 클래식 Outlook 모두 메일 파일을 받을 수 있음. Outlook 전달은 `In-Reply-To`·`References`로 첫 메일을 가리킴. 그룹웨어 회신·전달은 회신 헤더가 없지만 정해진 블록으로 첫 메일을 인용함. 기록은 [구축 계획 Phase 5C](../oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록)에 있습니다.
- **일부 검증(2026-12-18):** 한국어 클래식 Outlook에서 끌어낸 실제 `.msg`를 페이지에서 읽음. 인용이 한 줄짜리 *…님이 작성:* 머리글로 시작하는 회신도 나뉨(로컬 확인만).
- **미검증:** 고객사 메일 프로그램.
- **검증(2026-12-19):** 서비스 계정 `opsflow-bot`으로 가상 데이터의 Jira 첨부 업로드([Phase 3](phase-3.md#한국어)).
- **결과 기록 전:** 이미 등록된 메일이나 그 회신을 검토자가 *별개의 이슈 등록 건임을 직접 확인했습니다*를 체크해 별개의 이슈로 등록하기.
- **로컬 확인만(2026-12-19):** **이전 메일 인용도 AI 초안 분석에 넣기** 아래 회색 안내와 예시(5C.8), 첨부 업로드 상태 딱지와 진행 막대(5C.14).
- **적용함, 결과 확인 전(2026-12-24):** 이전 메일의 사진 빼기(5C.14b), Jira `메일 제목` 필드에 값 넣지 않기(5C.4b).
- 요구사항은 [요구사항](../requirements.md#1a-메일-파일-접수)의 ML-01~10, 흐름은 [MVP 설계 2A](../mvp-design.md#2a-메일-파일-접수-설계-미구축)에 있습니다.
- 가상 메일만 씁니다. 본인 계정끼리 주고받고, 고객사 이름을 쓰지 않으며, 실제 헤더 값(내부 도메인 포함)을 채팅, Jira 댓글, 이 저장소에 옮기지 않습니다.

### 시작 전에

- [Phase 5A](phase-5a.md#한국어)를 마쳐 접수 웹, 초안·등록 API, 요청 스페이스가 동작합니다.
- 열어 둘 것: 그룹웨어 웹메일, 같은 메일함에 연결된 클래식 Outlook, 메모장(또는 일반 텍스트 편집기).

### 워크플로 한눈에 보기

- **구축:** `접수 웹: .eml/.msg 놓기 → 브라우저에서 분석` → `opsflow-intake-mail-check-api`: `Webhook - 메일 확인 요청 수신` → `Code - 메일 확인 요청 검증` → `If - 메일 확인 요청 통과` → `Postgres - 등록 메일 대조` → `Code - 메일 판정 응답 구성` → `Respond - 메일 판정` → 메일 카드 아래 판정과 겹친 기록의 고객사(등록된 메일과 그 회신·전달은 다른 고객사에 보냈다고 체크해야 진행, 회신 신호만 있고 원래 메일을 못 찾으면 체크해야 진행) → 검토 화면에서 이미 등록된 고객사는 거절 → 기존 초안 호출 → `mail`을 담은 등록 API: `Postgres - 접수 ID 선점`(2C)이 고른 고객사 기준으로 다시 대조해 같은 메일은 409 `mail_duplicate`, 등록된 메일의 회신·전달은 409 `mail_linked`로 거절하고, 아니면 메일과 접수 ID를 함께 선점 → `Jira - 이슈 생성` → `Postgres - Jira 키 저장`(3C)이 메일 행에도 키를 넣음.
- **계획:** 회신을 이슈에 연결, 처음 보는 인용 형식과 후보 이슈 판단에 `OCI GenAI`.
- **기존 흐름:** 붙여넣은 요청은 그대로입니다. 같은 접수 ID 방지(IN-07)와 결과 미확정 규칙(IN-08)도 그대로 적용됩니다. 5D/5E 브리핑은 이슈 설명을 읽는데, 메일 머리글 줄에는 이름만 넣고 주소는 넣지 않습니다.

### 단계

#### 5C.1 가상 메일 묶음 만들기

- **화면:** 그룹웨어 웹메일, 이어서 클래식 Outlook.
- **할 일:**
  1. 웹메일에서 나에게 새 메일을 보냅니다. 제목 `OpsFlow 테스트 첫 메일`, 본문 `가상 요청입니다`.
  2. 웹메일에서 그 메일에 회신하면서 `RE:`를 지우고 제목을 `OpsFlow 테스트 회신`으로 바꿉니다.
  3. 웹메일에서 첫 메일을 제목 `OpsFlow 테스트 전달`로 전달합니다.
  4. Outlook에서 같은 첫 메일에 회신과 전달을 한 번씩, 같은 방식으로 제목을 바꿔 보냅니다.
- **성공 시:** 받은편지함에 다섯 통(첫 메일 1, 회신 2, 전달 2)이 있습니다.
- **실패 시 확인:** 받은편지함에 없으면 보낸편지함에만 있을 수 있으니 나에게 다시 보냅니다.
- **근거:** 기록됨(2026-12-15).

#### 5C.2 메일을 파일로 저장

- **화면:** 그룹웨어 웹메일 받은편지함, 클래식 Outlook.
- **할 일:** 웹메일에서 메일을 하나씩 열고 **원문 받기**를 누릅니다. Outlook에서는 메일 하나를 바탕화면으로 끌어다 놓습니다.
- **성공 시:** 웹메일은 `.eml`, Outlook은 `.msg` 파일이 생깁니다.
- **실패 시 확인:** **원문 받기**가 없으면 메일 메뉴에서 *EML로 저장*, *PC에 저장*, *원본 보기*를 찾습니다. 이름은 제품마다 다릅니다.
- **근거:** 기록됨(2026-12-15).

#### 5C.3 헤더와 인용 블록 읽기

- **화면:** 메모장.
- **할 일:**
  1. 첫 메일 `.eml`을 열고 `Message-ID:` 값에서 `<`와 `@` 사이만 복사합니다.
  2. 나머지 `.eml`을 하나씩 열고 Ctrl+F로 그 값을 찾습니다.
  3. 파일마다 `In-Reply-To:`·`References:`가 있는지, 본문에서 이전 메일 인용이 어떻게 시작하는지 적습니다.
- **성공 시:** 아래 표와 같습니다.

  | 메일 | 회신 헤더 | 본문 인용 블록 |
  | --- | --- | --- |
  | Outlook 회신·전달 | `In-Reply-To`·`References`에 첫 메일 ID | `From:` / `Sent:` / `To:` / `Subject:` (분 단위) |
  | 그룹웨어 회신·전달 | 없음 | `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :` (초 단위) |

- **실패 시 확인:** ID가 어디서도 안 보이면 `@` 뒤까지 복사했거나 보낸편지함 사본을 받은 것일 수 있습니다. 한글 제목이 `=?UTF-8?B?...?=`처럼 보이는 것은 정상 인코딩입니다.
- **근거:** 기록됨(2026-12-15). 단 Outlook 회신은 운영자가 확인했고 파일로는 보지 않았습니다.

#### 5C.4 메일 필드 만들기 (선택)

- **화면:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, 이어서 요청 스페이스 `작업`의 생성 화면에 필드를 추가합니다([Phase 3의 3.3](phase-3.md#33-접수-필드-만들기)과 같은 방법).
- **할 일:** 필드 한 개를 만듭니다. 메일 제목은 설명에 있어 필드를 따로 두지 않습니다.

  | 필드 | 유형 | 채우는 쪽 |
  | --- | --- | --- |
  | `메일 Message-ID` | 짧은 텍스트 | 워크플로(메일의 `Message-ID`) |

- **성공 시:** 직접 만든 `작업` 항목의 생성 화면에 필드가 보이고, JQL `"메일 Message-ID" ~ "test"`가 오류 없이 실행됩니다.
- **실패 시 확인:** 생성 화면에 없는 필드는 5C.5의 생성 메타데이터에도 없습니다.
- **근거:** 재구성, 아직 하지 않음.

#### 5C.4b 메일 제목 필드 없애기

Jira에 `메일 제목` 필드가 있는 환경용입니다. 메일 제목은 이미 설명의 원문 첫 줄에 있어 필드가 필요 없습니다(2026-12-24 소유자 결정). 새로 구축할 때는 건너뜁니다. **순서를 지킵니다.** 노드가 아직 값을 넣는데 Jira에서 필드를 먼저 지우면 메일 등록이 실패합니다.

- **화면:** n8n → `opsflow-intake-submit-api` → `Code - Jira 등록 데이터 구성`, 이어서 Jira.
- **할 일:**
  1. Code 노드에서 아래 두 줄을 지웁니다. 운영 중인 노드의 첫 줄에는 자리표시자 대신 실제 `customfield_<숫자>`가 있을 수 있습니다. 그래도 줄 전체를 지웁니다.
  2. **Publish**합니다. [5A.5c](phase-5a.md#5a5c-원문을-구분선-아래에-표시)도 함께 한다면 둘 다 고친 뒤 한 번만 Publish합니다. 이것만 한다면 Publish Timeline의 직전 버전에서 끝 숫자를 올립니다. 예: **Version name** `vX.Y.Z - 메일 제목 필드 제거`, **Describe changes** `Code - Jira 등록 데이터 구성: 메일 제목 필드 넣기 삭제`.
  3. 접수 웹에서 가상 메일 1건을 등록합니다.
  4. 등록이 된 것을 본 뒤에만 Jira에서 필드를 지웁니다. **⚙ Settings** → **Work items** → **Fields** → `메일 제목`의 `⋯` 메뉴 → 휴지통으로 이동. 그 전에 이 필드를 쓰는 필터, 보드, 자동화가 없는지 봅니다.
- **찾아서 지울 내용(Code 노드의 JavaScript):**

     ```js
     mailSubject: "<CF_MAIL_SUBJECT>",      // 메일 제목
     ```

     ```js
     ...(req.mail && ready(FIELD.mailSubject) && req.mail.subject ? { [FIELD.mailSubject]: req.mail.subject } : {}),
     ```

- **성공 시:** 가상 메일로 이슈가 생기고 원문 첫 줄에 `제목: …`이 보입니다. 필드를 지운 뒤 다른 가상 메일도 등록됩니다.
- **실패 시 확인:**
  - 필드를 지운 뒤 등록이 HTTP 500으로 실패하고 n8n 실행에 그 필드를 가리키는 Jira `400`이 보임: 노드에 줄이 남았거나 Publish하지 않았습니다. 노드를 고치거나 휴지통에서 필드를 되살립니다.
  - 노드에 `mailSubject`가 없음: 이미 반영된 노드입니다. 3번으로 갑니다.
- **근거:** 기록됨(코드 로컬 확인, 2026-12-24 운영자가 운영 n8n에 Publish). 등록 확인과 Jira 필드 삭제는 기록 전입니다. Jira 메뉴는 재구성입니다.

> **자리표시자** `<CF_MAIL_SUBJECT>`: 예전 `메일 제목` 필드의 `fieldId`. 찾아볼 필요 없이 줄 전체를 지우면 됩니다.

> **참고:** 필드를 지우면 예전 이슈의 이 필드 값은 사라지지만, 제목은 설명에 남아 있습니다. 중복 확인은 이 필드가 아니라 `mail_message` 테이블과 대조합니다(5C.9).

#### 5C.5 새 필드 ID 적기

- **화면:** Jira에 로그인한 브라우저.
- **할 일:** [Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기) 두 번째 주소를 다시 열고 새 필드를 찾습니다.
- **성공 시:** `customfield_<숫자>` 형식의 `fieldId`로 보입니다. 비공개 메모에 적습니다.
- **실패 시 확인:** 5C.4를 확인합니다.
- **근거:** 재구성, 아직 하지 않음.

> **자리표시자** `<CF_MAIL_MESSAGE_ID>`: 그 페이지에서 `메일 Message-ID`의 `fieldId`.

#### 5C.6 첨부 설정 확인

- **화면:** Jira → **⚙ Settings** → **System** → **Attachments**, 이어서 요청 스페이스 → **Space settings** → **Permissions**.
- **할 일:** 첨부가 켜져 있는지와 최대 크기를 확인합니다. 스페이스 권한에서 서비스 계정 `opsflow-bot`의 역할에 **Create attachments**가 있는지 확인합니다.
- **성공 시:** 첨부가 켜져 있고 크기 상한을 적었으며, `opsflow-bot`의 역할에 **Create attachments**가 있습니다.
- **실패 시 확인:** Jira 관리자 권한이 없으면 System 메뉴가 보이지 않습니다. 관리자에게 두 값을 요청합니다.
- **근거:** Atlassian 문서로 재구성. 사이트에 따라 메뉴 이름이 다를 수 있습니다.

#### 5C.7 테스트 이슈에 가상 파일 하나 올리기

- **화면:** VM 셸.
- **할 일:** 기존 가상 테스트 이슈를 하나 고르고 아래 명령을 실행합니다. `read -s`는 토큰을 화면에서 입력받아 셸 기록에 남지 않게 합니다.
- **붙여 넣을 내용:**

  ```bash
  read -r -p 'Service account email: ' JE; read -rs -p 'opsflow-jira-bot-work token: ' JT; echo
  printf 'OpsFlow attachment test\n' > /tmp/opsflow-attach-test.txt
  curl -s -o /dev/null -w '%{http_code}\n' -u "$JE:$JT" -X POST \
    -H 'X-Atlassian-Token: no-check' \
    -F 'file=@/tmp/opsflow-attach-test.txt' \
    'https://api.atlassian.com/ex/jira/<CLOUD_ID>/rest/api/3/issue/<TEST_ISSUE_KEY>/attachments'
  unset JE JT; rm -f /tmp/opsflow-attach-test.txt
  ```

- **성공 시:** `200`이 나오고, 이슈의 **Attachments**에 `opsflow-attach-test.txt`가 보입니다.
- **실패 시 확인:** `401`과 "scope does not match": 토큰에 Jira REST 문서(참고 문서)에 적힌 첨부 쓰기 범위가 없음. `403`: **Create attachments** 권한 없음(5C.6). `415`: `X-Atlassian-Token` 헤더나 `file` 필드 이름이 틀림.
- **근거:** 재구성, 아직 하지 않음.

> **자리표시자**
> - `<CLOUD_ID>`: [Phase 3의 3.5](phase-3.md#35-cloud-id-찾기)를 참고합니다.
> - `<TEST_ISSUE_KEY>`: 요청 스페이스에 있는 가상 이슈의 키. 이슈 화면 맨 위에 보입니다(예: `<KEY>-12`).

#### 5C.8 접수 웹에서 메일 파일 읽기

- **화면:** VM 셸, 이어서 [Phase 5A의 5A.10](phase-5a.md#5a10-브라우저에서-등록)의 SSH 포워딩으로 연 브라우저.
- **할 일:** 페이지 파일은 이미 떠 있습니다([Phase 5F의 5F.3.3](phase-5f.md#5f33-화면을-입구-하나로-띄우기)). 이 단계는 `?mock=1`로 보므로 n8n과 Jira는 아직 바꾸지 않습니다. `?mock=1` 없이 열면 5C.10~5C.12를 마칠 때까지 카드에 *등록된 메일인지 확인하지 못했습니다(HTTP 404)*가 보입니다. 첫 메일은 그래도 등록할 수 있고, 회신은 체크해야 진행됩니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  ls -l frontend/html/assets/mail.js frontend/html/assets/vendor/mail-parsers.js
  ```

  이어서 브라우저에서(먼저 Ctrl+Shift+R):
  1. `http://localhost:<LOCAL_PORT>/?mock=1`을 엽니다.
  2. **메일**을 고르고 [`fixtures/mail/first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml)을 **메일 파일** 칸에 끌어다 놓거나 **파일 선택**을 누릅니다.
  3. **파일 빼기 (이전으로)**를 누르고 [`fixtures/mail/reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml)을 놓습니다. 같은 방법으로 인용이 한 줄짜리 머리글 *…님이 작성:*으로 시작하는 [`fixtures/mail/reply-gmail.synthetic.eml`](../../fixtures/mail/reply-gmail.synthetic.eml)도 놓습니다. 노란 안내에 *근거: 제목의 Re·Fw · 본문의 이전 메일 인용 1개*가 보이고, 체크한 뒤 초안 원문에는 *추가로 확인 부탁드립니다. 감사합니다.*만 들어갑니다.
  4. 5C.2에서 만든 본인 가상 테스트 메일 하나(Outlook `.msg` 포함)를 놓습니다.
  5. 첫 가상 메일을 놓은 상태에서 **초안 만들기**를 누릅니다.
- **성공 시:** 두 파일이 보입니다. 첫 메일은 카드에 제목, 보낸 사람, 받는 사람, `2026-12-15 10:05 (KST)`, 카드 아래 파란 안내 하나 *첫 메일로 보이고, 등록된 메일과 겹치지 않습니다*, 올릴 파일 2개(`image_1` 본문 이미지, `가상-오류로그.txt` 첨부. `.eml` 자체는 올리지 않음)가 보이고, **메일**이 선택되고 **상세 내용** 칸은 보이지 않습니다. 초안은 메일의 머리글 줄과 새로 쓴 본문으로 만듭니다. 회신 메일은 등록된 원래 메일을 찾지 못했다는 노란 안내 하나에 *근거: 본문의 이전 메일 인용 1개*와 확인란 *Jira에서 찾아보고 원래 메일의 이슈가 없음을 직접 확인했습니다*가 보이고(미리보기에는 아직 등록된 메일이 없음), **이전 메일 인용도 AI 초안 분석에 넣기**를 체크하기 전에는 인용을 초안에 넣지 않습니다. 확인란 아래에는 회색 안내 *체크하지 않으면 받은 메일의 본문만 분석하고, 그 아래에 붙은 이전·전달 메일은 뺍니다. 요청 내용이 붙은 메일에 있으면 체크하세요. 예:*와 예시 두 줄 *OCI 공지를 전달한 신규 메일*, *고객이 포워딩 메일을 포함해 요청한 신규 메일*이 보입니다(요청 내용이 전달된 부분에 있을 때 체크). **메신저**나 **유선**을 고르면 메일 카드가 사라지고 **상세 내용**만 보이며(마우스를 올리면 놓는 칸처럼 테두리만 초록으로 바뀌고(배경은 파일을 끌고 올 때만 채움), 글을 적기 전에는 **초안 만들기**가 꺼진 채 *상세 내용을 입력하면 초안을 만들 수 있습니다*가 보임. 화면을 열 때와 *새 접수* 뒤에는 **메일**이 선택돼 있음), 메일 파일은 **메일**을 고른 뒤 **메일 파일** 칸에 놓을 때만 받고, 다른 곳에 놓으면 무시합니다. **메일**에는 글 칸이 없고 파일로만 받으며, 파일을 놓기 전에는 **초안 만들기**가 꺼져 있고 *메일 파일을 올리면 초안을 만들 수 있습니다*가 보입니다. 검토 화면 왼쪽에 메일 제목·파일·첨부가 보이고, **시작일**은 `2026-12-15`, 안내는 *메일을 보낸 날짜입니다*입니다.
- **실패 시 확인:**
  - `mail-parsers.js`가 `No such file`: `vendor` 폴더가 복사되지 않음. 5F.3.3 블록을 다시 실행.
  - *메일 분석 기능을 불러오지 못했습니다*: 브라우저가 그 파일을 불러오지 못함. 브라우저 콘솔(F12)에서 Content-Security-Policy 메시지를 확인.
  - *메일 형식을 알아보지 못했습니다*: 메일 파일이 아니거나 손상됨. 메모장(`.eml`)이나 Outlook(`.msg`)으로 열어 확인.
  - 놓으면 파일이 새 탭으로 열림: 갱신 뒤 페이지를 새로고침하지 않음.
- **근거:** 2026-12-16 로컬 Chromium에서 `?mock=1`로 확인: 가상 픽스처 2개, msgreader 프로젝트의 공개 예제 `.msg` 2개, 5C.1의 테스트 메일 6통(여섯 통 모두 5C.3과 같은 판별).

> **참고:** 메일 파일은 브라우저에서만 읽습니다. 페이지가 메일로 만든 원문(이름만 넣은 머리글 줄과 새로 쓴 본문) 말고 보내는 것은 메일 키, 회신 헤더의 Message-ID, 인용 블록 줄(5C.10)과 제목, 발신자, 보낸 시각(5C.11)뿐입니다. 첨부와 본문 이미지는 이슈를 만든 뒤 그 Jira 이슈에만 올리고(5C.14), 원본 메일 파일은 어디에도 보내지 않습니다.

> **자리표시자**
> - `<OPS_DIR>`: 원본 Compose 프로젝트 폴더. [Phase 3의 3.1](phase-3.md#31-compose-프로젝트-확인)에서 확인합니다.
> - `<LOCAL_PORT>`: `127.0.0.1:8080`으로 가는 SSH 포워딩의 로컬 포트. [Phase 5A의 5A.10](phase-5a.md#5a10-브라우저에서-등록)에서 정했습니다.

#### 5C.9 메일 기록 테이블 확인

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** `mail_message` 테이블은 [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)에서 만들었습니다(마이그레이션 [`0005`](../../db/migrations/0005_mail_intake.sql), [`0006`](../../db/migrations/0006_mail_customer.sql)). 등록한 메일과 고객사마다 한 행입니다. 키는 Message-ID이고, Message-ID가 없는 메일은 `nomid:` + 발신자 + 보낸 시각(분) + 정규화한 제목입니다. 접수 ID, Jira 키(이슈를 만드는 중에는 빈 값), 발신자, 보낸 시각, 정규화한 제목을 함께 둡니다. 같은 메일과 그 회신은 같은 고객사일 때만 막으므로, 다른 고객사에 다시 전달한 메일은 그 고객사의 새 이슈가 될 수 있습니다.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c '\d mail_message'
  ```

- **성공 시:** 열 `customer`, `(message_key, customer)`의 기본 키 `mail_message_pkey`, 인덱스 `mail_message_subject_idx`, `mail_message_intake_idx`가 보입니다.
- **실패 시 확인:** `Did not find any relation`: 2.7을 먼저 합니다.
- **근거:** 기록됨(2026-12-22, PostgreSQL 17 컨테이너).

#### 5C.9b 워크플로 붙여 넣기 (빠른 방법)

- **화면:** Phase 3 [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 붙여 넣기 화면, 이어서 n8n.
- **할 일:** `opsflow-intake-mail-check-api`와 `opsflow-intake-attach-api`를 워크플로 두 개로 붙여 넣고 각각 **Version name** `v1.0.0 - 최초 배포`로 **Publish**합니다. 5A.1b에서 등록 API를 붙여 넣었다면 5C.11은 이미 되어 있습니다. **5C.12**로 가고, 5C.14는 2번부터 합니다.
- **성공 시:** 노드 7개와 11개, 빨간 경고 없음, 둘 다 Publish됨.
- **실패 시 확인:** [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 빨간 경고 설명을 봅니다.
- **근거:** 실행함(2026-12-22): 빈 n8n 3.4.4에 붙여 넣고 가짜 Jira·GenAI·Slack 서버로 끝까지 실행. 실제 서비스와는 연결하지 않음.

#### 5C.10 메일 확인 API 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 이름 `opsflow-intake-mail-check-api`, 태그 `opsflow`, `intake`, `api`. 페이지가 메일 파일을 읽은 직후 이 API를 부릅니다. `mail_message`를 읽기만 하고 쓰지 않으며 Jira도 부르지 않습니다. 본문과 첨부는 받지 않고(ML-10) 메일 키, 회신 헤더의 Message-ID, 본문 인용 블록(발신자, 보낸 시각(분), 정규화한 제목)만 받습니다.
  1. **Webhook**, 이름 `Webhook - 메일 확인 요청 수신`: **HTTP Method** `POST`, **Path** `opsflow/intake/v1/mail-check`, **Authentication** *Header Auth*(자격 증명 `opsflow-frontendhook-key`), **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, 이름 `Code - 메일 확인 요청 검증`, *Run Once for All Items*, JavaScript: [`code-mail-check-validate.js`](../../workflows/opsflow-intake-mail-check-api/code-mail-check-validate.js)를 붙여 넣습니다.
  3. **If**, 이름 `If - 메일 확인 요청 통과`: **Boolean** → `{{ $json.ok }}` → *is true*. **false** 출력에 **Respond to Webhook**을 추가하고 이름을 `Respond - 메일 확인 검증 실패`로 합니다. *JSON*, **Response Code** `400`, **Response Body**(Expression):

     ```text
     {{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}
     ```

  4. **true** 출력에 **Postgres**, 이름 `Postgres - 등록 메일 대조`: **Credential** `opsflow-postgres`, *Execute Query*, **Query**는 [`mail-check.sql`](../../workflows/opsflow-intake-mail-check-api/mail-check.sql) 전체, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ $json.message_key, $json.references_json, $json.quotes_json ] }}
     ```

     **Settings** → **Always Output Data** 켜기.
  5. **Code**, 이름 `Code - 메일 판정 응답 구성`, *Run Once for All Items*: [`code-mail-check-response.js`](../../workflows/opsflow-intake-mail-check-api/code-mail-check-response.js)를 붙여 넣습니다.
  6. **Respond to Webhook**, 이름 `Respond - 메일 판정`: *JSON*, **Response Code** `200`, **Response Body**(Expression):

     ```text
     {{ JSON.stringify($json) }}
     ```

  7. **Publish**: **Version name** `v1.0.0 - 메일 중복·회신 확인 API 추가`, **Describe changes** `Webhook·검증·등록 메일 대조·판정 응답 노드 구성`.
- **성공 시:** 운영 URL이 `/webhook/opsflow/intake/v1/mail-check`로 끝납니다. 응답은 `{"status":"ok","verdict":...,"same_mail":...,"issues":[...]}`이고 `verdict`는 다음 중 하나입니다.
  - `duplicate`: 바로 이 메일이 이미 등록됨(`same_mail.jira_key`).
  - `pending`: 이 메일로 선점했지만 Jira 결과가 확인되지 않음(`same_mail.intake_id`, IN-08).
  - `linked`: 등록된 메일이 회신 헤더(`reply_header`)에 있거나 본문에 인용됨(`quoted_mail`). `issues`에 Jira 키가 있습니다.
  - `unknown`: 맞는 등록 메일이 없음.

  `same_mail.customers`와 `issues[].customers`에는 그 메일을 등록한 고객사가 있습니다(0006 이전 행은 `""`). 이 단계에서는 페이지가 아직 고객사를 모르므로 고객사를 보여 주고, 다른 고객사일 때만 진행하게 합니다. 고른 고객사는 등록 API가 다시 확인합니다(5C.11).
- **실패 시 확인:** `could not determine data type of parameter $2`: **Query Parameters**가 Expression 모드가 아님. 응답이 비어 있음: Postgres 노드의 **Always Output Data**가 꺼져 있음.
- **근거:** 2026-12-17 로컬 PostgreSQL 16과 n8n 형식의 시험 코드로 SQL과 두 Code 노드를 실행(같은 메일, Outlook 회신 헤더, 초 단위 KST 그룹웨어 인용 블록, 분이 다른 경우, 주소 없는 인용).

> **참고** `opsflow-postgres`는 `opsflow` DB용 n8n Postgres 자격 증명입니다([Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)).

#### 5C.11 등록된 메일과 그 회신은 등록 API가 거절하게 하기

- **화면:** n8n → `opsflow-intake-submit-api`([Phase 5A](phase-5a.md#한국어)에서 만든 워크플로).
- **할 일:** 노드 다섯 곳을 바꿉니다. 메일 파일 없이 붙여넣은 요청은 전과 똑같이 동작합니다.
  1. `Code - 등록 요청 검증`: 코드를 현재 [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js)로 바꿉니다. 선택 항목 `mail`(`message_key`, `sender`, `sent_at`, `subject`, `subject_norm`, 회신 헤더의 Message-ID `references`, 본문 인용 블록 `quotes`)을 받고, 형식이 틀리면 `errors.mail`과 함께 `400`을 돌려줍니다. `mail.split`이 `true`(검토자가 *별개의 이슈 등록 건*을 체크하고, 그 메일이 이미 등록된 고객사를 고름)면 아래 선점에 넘기는 메일 값을 비워, 메일이 아닌 접수처럼 등록하고 메일 기록을 남기지 않습니다. Jira의 `메일 Message-ID` 필드는 그대로 채웁니다.
  2. `Code - Jira 등록 데이터 구성`: 코드를 현재 [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js)로 바꾸고 [5A.5](phase-5a.md#5a5-jira-등록-데이터-만들기)에서 바꿨던 값을 다시 넣습니다. `<CF_MAIL_MESSAGE_ID>`는 5C.4·5C.5를 마칠 때까지 그대로 둡니다. 자리표시자인 동안에는 메일 필드를 넣지 않습니다.
  3. `Postgres - 접수 ID 선점`: **Query**를 [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql)의 **2C)**로 바꾸고, **Query Parameters**(Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm, $('Code - 등록 요청 검증').first().json.customer, $('Code - 등록 요청 검증').first().json.mail_references_json, $('Code - 등록 요청 검증').first().json.mail_quotes_json ] }}
     ```

     한 문장에서 같은 고객사(와 고객사 없는 옛 행)의 기록과 다시 대조합니다. 같은 메일이면 `mail_duplicate`, 회신 헤더나 본문 인용이 등록된 메일을 가리키면 `mail_linked`를 돌려줍니다. 둘 다 아닐 때만 메일 행을 쓰고 접수 ID를 선점합니다. 두 사람이 같은 고객사로 같은 메일을 동시에 놓아도 이슈는 하나만 생기고, 나중 사람은 `mail_duplicate`를 받습니다.
  4. `Postgres - Jira 키 저장`: **Query**를 같은 파일의 **3C)**로 바꿉니다. **Query Parameters**는 그대로 둡니다. 3C는 `jira_submission_guard`의 `updated_at`을 바꾸지 않습니다.
  5. `Respond - 중복 접수`: **Response Body**(Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id, mail_duplicate: $json.mail_duplicate === true, mail_linked: $json.mail_linked === true, jira_key: $json.mail_jira_key ?? $json.guard_jira_key ?? null }) }}
     ```

  6. **Publish**: Publish 타임라인에서 직전 버전을 확인하고 가운데 숫자를 올립니다. 예: **Version name** `v1.3.0 - 메일 중복 등록 차단 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 접수 ID 선점 2C·Jira 키 저장 3C, 중복 접수 응답에 mail_duplicate·mail_linked 추가`.
- **성공 시:** 붙여넣은 요청은 여전히 `created`와 테스트 이슈 1건을 만듭니다. 이때 `SELECT count(*) FROM mail_message;`는 바뀌지 않습니다. 메일 경우는 5C.13에서 확인합니다.
- **실패 시 확인:** `relation "mail_message" does not exist`: Phase 2의 마이그레이션을 적용하지 않음. `mail` 오류와 함께 `400`: 페이지가 보낸 메일 값을 코드가 거절함. 오류 문구를 알려 주세요.
- **메일이 *결과 미확정*으로 남으면:** 선점 뒤 `Jira - 이슈 생성`이 실패하면 메일 행의 Jira 키가 빈 채로 남고, 페이지는 *결과가 확인되지 않았습니다*로 그 메일을 막습니다(IN-08). 먼저 Jira에서 메일 제목과 등록을 시도한 시각으로 이슈를 찾습니다. 이슈가 있으면 그 키를 넣습니다.

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "UPDATE mail_message SET jira_key = '<JIRA_ISSUE_KEY>', updated_at = now() WHERE intake_id = '<INTAKE_ID>' AND jira_key IS NULL;"
  ```

  이슈가 없으면 다시 등록할 수 있게 메일을 풀어 줍니다(그 접수 ID의 선점 행은 남으므로 같은 ID는 다시 쓰이지 않습니다).

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM mail_message WHERE intake_id = '<INTAKE_ID>' AND jira_key IS NULL;"
  ```

  각각 `UPDATE 1`이나 `DELETE 1`이 나옵니다. `0`이면 접수 ID를 잘못 적었거나 이미 키가 들어간 행입니다.

> **참고**
> - `<INTAKE_ID>`: 페이지 빨간 안내에 보이는 접수 ID. 예: `opsflow-1734400000000`.
> - `<JIRA_ISSUE_KEY>`: Jira에서 제목과 시각으로 찾은 이슈 키.
- **근거:** 2026-12-17 로컬에서 코드와 SQL 확인. 첫 선점, 같은 고객사·같은 메일을 새 접수 ID로 → 저장된 키와 함께 `mail_duplicate`, 접수 ID 선점 없음. 다른 고객사의 같은 메일 → 등록. 등록된 메일의 회신 헤더·본문 인용 → 그 고객사는 `mail_linked`, 세 번째 고객사는 등록. 고객사 없는 행은 모든 고객사를 막음. 두 세션이 같은 메일을 동시에 선점 → 하나만 등록, 다른 하나는 `mail_duplicate`, 남는 선점 행 없음. 붙여넣은 요청은 그대로.

#### 5C.12 메일 확인 경로 확인

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** nginx에는 `/api/intake/v1/mail-check`(POST만, 20초 제한)가 이미 들어 있습니다. [curl 로그인 도우미](phase-5f.md#curl-확인용-로그인)로 로그인한 뒤 호출합니다.
- **붙여 넣을 내용:**

  ```bash
  curl -s -b "$j" -w '\nHTTP %{http_code}\n' -X POST -H 'Content-Type: application/json' \
    -d '{"message_key":"<opsflow-check-0001@example.invalid>","references":[],"quotes":[]}' \
    http://127.0.0.1:8080/api/intake/v1/mail-check
  ```

- **성공 시:** `{"status":"ok","verdict":"unknown","same_mail":null,"issues":[]}`와 `HTTP 200`.
- **실패 시 확인:** `HTTP 401`: `$j`가 없거나 로그인하지 못함. n8n 메시지가 있는 `HTTP 404`: 5C.10 워크플로가 Publish되지 않음. `HTTP 403`: Webhook의 헤더 자격 증명이 `OPSFLOW_INTAKE_WEBHOOK_KEY`와 다름.
- **근거:** 재구성.

#### 5C.13 중복과 회신을 처음부터 끝까지 확인

- **화면:** SSH 포워딩으로 연 브라우저(`?mock=1` 없이), 이어서 VM 셸.
- **할 일:**
  1. [`first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml)을 놓고 초안을 만든 뒤 테스트 값을 골라 **Jira에 등록**을 누릅니다.
  2. **새 요청 접수**를 누르고 같은 파일을 다시 놓은 뒤 **초안 만들기**를 누릅니다.
  3. *`<JIRA_PROJECT_KEY>-n`(1번의 고객사)와 별개의 이슈 등록 건임을 직접 확인했습니다. 새 Jira 이슈로 등록합니다.*를 체크하고, 아래 안내가 *만들어진 초안은 반드시 검토한 뒤 등록하세요*로 바뀌는지 본 뒤 **초안 만들기**를 누르고, 1번과 **같은** 고객사를 골라 **Jira에 등록**을 누릅니다(같은 메일에 담긴 두 번째 요청). 이어서 **새 요청 접수**를 누르고 같은 파일을 놓아 다시 체크한 뒤, 다른 테스트 고객사를 골라 **Jira에 등록**을 누릅니다.
  4. **새 요청 접수**를 누르고 [`reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml)을 놓은 뒤 **초안 만들기**를 누릅니다.
  5. 테이블을 확인합니다.

     ```bash
     sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "SELECT message_key, customer, intake_id, jira_key, role, sent_at FROM mail_message ORDER BY created_at DESC LIMIT 3;"
     ```

- **성공 시:**
  1. 메일 카드 아래 파란 안내 *첫 메일로 보이고, 등록된 메일과 겹치지 않습니다. 새 이슈로 등록할 수 있습니다.* 테스트 이슈 1건이 생깁니다.
  2. 메일 카드 바로 아래(카드 밖) 빨간 안내 *이미 Jira에 등록된 메일입니다: `<JIRA_PROJECT_KEY>-n` (1번의 고객사)*와 *이미 생성된 Jira 이슈에 이어서 기록하세요. 같은 메일에 담긴 다른 요청이면 아래 확인란을 체크하세요.* **초안 만들기**는 *등록된 이슈 `<JIRA_PROJECT_KEY>-n`(…)와 별개의 요청이면 위 확인란을 체크하고 진행하세요. 만들어진 초안은 반드시 검토한 뒤 등록하세요.*로 멈춥니다.
  3. 같은 고객사로 두 번째 테스트 이슈가 생깁니다. 이 건은 메일 기록에서 빠지므로 행이 늘지 않습니다. 다른 고객사로는 세 번째 테스트 이슈가 생기고 그 고객사의 행이 추가됩니다. 체크하지 않으면 **초안 만들기**에서 멈춥니다.
  4. 빨간 안내 *등록된 이슈의 회신·전달 메일입니다:*에 등록된 이슈와 고객사, *본문 인용*이 보입니다. 체크해야 **초안 만들기**가 되고, 체크하면 어느 고객사로든 별개의 이슈로 등록할 수 있습니다.
  5. `<first-0001@example.com>` 행이 고객사마다 하나씩 두 행(3번의 같은 고객사 별개 건은 행을 만들지 않음): 각자의 접수 ID와 Jira 키, `first`, 보낸 시각 2026-12-15 10:05 KST(psql은 UTC로 `2026-12-15 01:05:00+00`처럼 보여 줄 수 있음).
- **실패 시 확인:** 안내가 *등록된 메일인지 확인하지 못했습니다*: 메일 확인 경로가 응답하지 않음. 5C.12의 `curl`을 실행합니다. 2번이 막히지 않는데 행은 있음: `message_key`와 파일의 `Message-ID` 줄을 비교합니다.
- **다시 시험하려면:** 픽스처의 Message-ID가 고정이라 먼저 그 행들을 지웁니다. `DELETE FROM mail_message WHERE message_key = '<first-0001@example.com>';`(가상 행에만).
- **근거:** 2026-12-17 로컬 Chromium에서 SQL 규칙(고객사 규칙 포함)을 흉내 내는 `?mock=1`로 같은 순서를 실행. 실제 API 경로는 *확인하지 못했습니다* 안내만 확인(정적 서버의 HTTP 501).

> **참고** `<JIRA_PROJECT_KEY>`: 요청 스페이스의 키([Phase 3의 3.2](phase-3.md#32-요청-스페이스-만들기)).

#### 5C.14 메일 파일을 새 이슈에 첨부로 올리기

- **화면:** n8n → **Overview** → **Create workflow**, 이어서 `<OPS_DIR>`의 VM 셸, 브라우저.
- **할 일:** 이슈를 만든 뒤 페이지가 목록의 파일(첨부와 본문 이미지. 파일별로 고르지 않고, 이전 메일에만 있는 사진은 5C.14b처럼 빼고, 원본 메일 파일 자체는 올리지 않음)을 모두 하나씩 새 API로 보냅니다. API는 그 접수 ID로 만든 바로 그 이슈인지 확인한 뒤 파일을 Jira 첨부로 넘깁니다. 서버에는 파일을 저장하지 않습니다(ML-10). 15MB를 넘거나 브라우저가 꺼내지 못한 파일(예: `.msg` 안에 넣은 메일)은 노란 *직접 첨부 필요* 딱지와 크기 옆 이유(예: *15MB 초과*)로 보이며 Jira에서 직접 올립니다.
  1. 워크플로 `opsflow-intake-attach-api`(태그 `opsflow`, `intake`, `api`)를 만들고 아래 노드를 둡니다.
     - **Webhook** `Webhook - 첨부 요청 수신`: `POST`, **Path** `opsflow/intake/v1/attach`, *Header Auth* `opsflow-frontendhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
     - **Code** `Code - 첨부 요청 검증`: [`code-attach-validate.js`](../../workflows/opsflow-intake-attach-api/code-attach-validate.js).
     - **If** `If - 첨부 요청 통과`: `{{ $json.ok }}` *is true*. **false** → **Respond to Webhook** `Respond - 첨부 검증 실패`, `400`, 본문 `{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}`.
     - **Postgres** `Postgres - 첨부 대상 확인`(`Postgres - 접수 ID 선점`과 같은 자격 증명): **Query**는 [`attach-target.sql`](../../workflows/opsflow-intake-attach-api/attach-target.sql)의 `SELECT EXISTS`부터, **Query Parameters** `{{ [ $json.intake_id, $json.jira_key ] }}`.
     - **If** `If - 첨부 대상 맞음`: `{{ $json.allowed }}` *is true*. **false** → **Respond to Webhook** `Respond - 첨부 대상 아님`, `403`, 본문 `{{ JSON.stringify({ status: "forbidden" }) }}`.
     - **Code** `Code - 첨부 파일 꺼내기`: [`code-attach-file.js`](../../workflows/opsflow-intake-attach-api/code-attach-file.js).
     - **HTTP Request** `Jira - 첨부 추가`: 등록 워크플로의 `Jira - 이슈 생성`을 복사해(Ctrl+C, Ctrl+V) 이름을 바꾸고 아래만 고치면 같은 Basic Auth 자격 증명 `opsflow-jira-bot-work`을 그대로 씁니다. **Method** `POST`, **URL**(Expression) `<JIRA_API_BASE>/rest/api/3/issue/{{ $json.jira_key }}/attachments`, **Send Headers** 켜기 `X-Atlassian-Token` = `no-check`, **Body Content Type** *Form-Data*에 파라미터 하나: **Parameter Type** *n8n Binary File*, **Name** `file`, **Input Data Field Name** `data`. **Settings** → **On Error** *Continue (using error output)*. 기본 **Jira Software** 노드는 쓰지 않습니다. 그 노드는 사이트 주소와 API 토큰을 받는 다른 종류의 자격 증명을 써서, `<JIRA_API_BASE>`로 부르는 `Jira - 이슈 생성`의 Basic Auth 자격 증명을 고를 수 없습니다.
     - 성공 출력 → **Respond to Webhook** `Respond - 첨부 완료`, `200`, 본문 `{{ JSON.stringify({ status: "ok", jira_key: $('Code - 첨부 파일 꺼내기').first().json.jira_key, file_name: $('Code - 첨부 파일 꺼내기').first().json.file_name }) }}`. 오류 출력 → `Respond - 첨부 실패`, `502`, 본문 `{{ JSON.stringify({ status: "jira_error" }) }}`.
     - **Publish**: **Version name** `v1.0.0 - 메일 첨부 업로드 API 추가`, **Describe changes** `Webhook·검증·첨부 대상 확인·파일 꺼내기·Jira 첨부 추가(HTTP Request)·응답 노드 구성`.
     > **참고** `<JIRA_API_BASE>`는 `https://api.atlassian.com/ex/jira/<CLOUD_ID>`, `opsflow-jira-bot-work`은 `Jira - 이슈 생성`의 Basic Auth 자격 증명입니다. [Phase 3의 3.5·3.8](phase-3.md#35-find-the-cloud-id)에서 확인합니다. 노드를 복사하면 둘 다 그대로 남아 다시 입력할 필요가 없습니다.
  2. 경로가 n8n까지 가는지 확인합니다. nginx에는 이미 들어 있습니다(`location = /api/intake/v1/attach`, POST만, 16MB).
- **붙여 넣을 내용**(VM 셸, 2번. 먼저 [curl 로그인 도우미](phase-5f.md#curl-확인용-로그인)로 로그인):

  ```bash
  printf 'x' > /tmp/opsflow-attach-check.txt
  curl -s -b "$j" -w '\nHTTP %{http_code}\n' -F intake_id=opsflow-1 -F jira_key=NONE-1 -F file=@/tmp/opsflow-attach-check.txt http://127.0.0.1:8080/api/intake/v1/attach
  ```

- **성공 시:**
  - `curl`이 `{"status":"forbidden"}`과 `HTTP 403`을 돌려줍니다. 경로가 동작하고, 접수 웹이 만들지 않은 키는 거절한다는 뜻입니다.
  - 브라우저에서 가상 메일을 등록하면(5C.13 1번) 결과 화면에 *Jira 이슈에 파일을 첨부하고 있습니다*와 진행 막대가 보이고 파일마다 딱지가 *대기* → *올리는 중* → *✓ 첨부됨*으로 바뀐 뒤, 제목이 체크와 함께 *파일 2개를 Jira 이슈에 첨부했습니다*로 바뀝니다. 실패한 파일은 빨간 *실패 · HTTP 502*(또는 *시간 초과*, *연결 실패*)로, 제목은 *파일 2개 중 1개를 첨부했습니다*로 보입니다. 이슈의 **첨부 파일**에 파일 이름 그대로 올라와 있습니다.
- **실패 시 확인:**
  - 모든 파일이 `HTTP 502`이고 n8n 실행에 Jira `400` *Required part 'file' is not present*: `Jira - 첨부 추가`의 Body 줄 **Parameter Type**이 *Form Data*(글자)입니다. **n8n Binary File**로 바꾸고 **Name** `file`, **Input Data Field Name** `data`.
  - nginx의 `HTTP 413`: 템플릿이 저장소와 다름. 큰 파일에서 n8n의 `413`: `N8N_PAYLOAD_SIZE_MAX`를 올리거나 그 파일은 직접 첨부.
  - `file`과 함께 `HTTP 400`: n8n이 파일을 받지 못함. Webhook 노드에 **Raw Body** 옵션이 켜져 있지 않은지 확인.
  - 결과 화면의 *실패 · HTTP 502*: **Executions**에서 `Jira - 첨부 추가`의 오류를 확인(예: Jira 첨부 크기 제한, 자격 증명).
  - Jira에서 한글 파일 이름이 깨짐: 파일 이름 형태와 함께 알려 주세요. n8n이 이름을 넘기는 방식에 따라 다릅니다.
- **근거:** 2026-12-18 로컬에서 Code 노드와 SQL 확인(정상 요청, 잘못된 키, 파일 없음, 파일 두 개, Webhook에서 파일 다시 꺼내기, 키 저장 전후의 대상 확인, 다른 키, 키 안의 따옴표). 로컬 Chromium `?mock=1`로 페이지 확인(파일 3개 모두 올림. 2026-12-18 소유자 요청으로 파일별 체크박스는 뺌). 2026-12-19 소유자 요청으로 상태 표시를 딱지·진행 막대·완료 제목으로 바꾸고 로컬 Chromium `?mock=1`에서 대기·올리는 중·첨부됨을 확인(실패·직접 첨부 필요는 가상 화면으로만 확인). Jira 업로드는 2026-12-19 `opsflow-bot`으로 가상 데이터로 실행. 상태 표시는 따로 확인하지 않음.

#### 5C.14b 이전 메일의 사진 빼기

- **화면:** VM 셸, 이어서 브라우저.
- **할 일:** 페이지 파일만 바뀌고 n8n은 그대로입니다. 관리자 가이드의 [GitHub 변경 반영](../operations-runbook.md#github-변경-반영) 블록으로 배포하고 Ctrl+Shift+R로 페이지를 엽니다. 메일 아래에 이전 메일이 붙어 있으면, 그 이전 메일에만 나오는 사진은 **이전 메일 인용도 AI 초안 분석에 넣기**를 체크했을 때만 올립니다. 공통 서명 로고처럼 새로 쓴 부분에도 있는 사진은 올립니다.
- **붙여 넣을 내용:** 없습니다. `http://localhost:<LOCAL_PORT>/?mock=1`을 열어 **메일**을 고르고 [`reply-images.synthetic.eml`](../../fixtures/mail/reply-images.synthetic.eml)을 놓습니다.
- **성공 시:** 목록에 `new-screen.png`와 `logo.png`가 보이고 그 아래에 *이전 메일에 있던 사진 2개는 올리지 않습니다*가 나옵니다. 체크하면 사진 4개가 모두, 체크를 풀면 다시 2개가 보입니다.
- **실패 시 확인:**
  - 처음부터 4개가 보임: 이전 페이지 파일이 남아 있습니다. 다시 복사하고 Ctrl+Shift+R을 누릅니다.
  - 실제 메일에서 이전 사진이 계속 보임: 이전 메일이 시작되는 곳이나 사진의 자리를 알아내지 못하면, 필요한 사진을 잃지 않도록 모두 올립니다. 메일 프로그램과 인용이 시작되는 모양만 적어(메일 내용은 빼고) [`mail.js`](../../web/intake/assets/mail.js)에 형식을 추가합니다.
- **근거:** 2026-12-24 로컬 Chromium `?mock=1`에서 가상 `.eml`·`.msg` 12개로 확인(Outlook처럼 HTML을 RTF로 감싼 파일 포함). 같은 날 운영자가 운영 VM에 반영했고, 실제 메일은 확인 전입니다.

> **참고:** 문서 같은 일반 첨부는 전달된 메일에서 온 것이라도 늘 목록에 나옵니다. 메일 파일에는 그 첨부가 어느 메일의 것인지 적혀 있지 않습니다.

#### 남은 구축 단계 (계획)

1. **Jira 메일 필드**(5C.4·5C.5 뒤): `Code - Jira 등록 데이터 구성`의 `<CF_MAIL_MESSAGE_ID>`를 바꿉니다.
2. **새로 만들지 않고 연결:** 판정이 `linked`이면 거절만 하지 않고 회신을 기존 이슈에 `role = 'linked'`로 기록(ML-09).
3. **GenAI 보조:** 정확히 맞는 건이 없는데 회신처럼 보이면 OCI GenAI가 처음 보는 인용 형식을 읽고 후보 이슈를 제안. 결정은 사람이 합니다.

### 완료 확인

[구축 계획 Phase 5C](../oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록)의 완료 기준을 따릅니다.

### 참고

- 분석용으로 공유하는 메일 파일은 가상 메일이어야 합니다. 실제 메일을 확인해야 하면 본인 PC에서 열어 보고 어떤 줄이 있는지만 알려 주세요.
- 메일 파일 전체를 채팅에 붙여넣으면 약 100KB에서 잘릴 수 있습니다. 헤더와 텍스트 파트가 앞에 있어 보통은 남습니다.

---

**References / 참고 문서**

- [RFC 5322: Internet Message Format (Message-ID, In-Reply-To, References)](https://www.rfc-editor.org/rfc/rfc5322#section-3.6.4)
- [Atlassian: Add an attachment to a Jira Cloud work item with the REST API](https://support.atlassian.com/jira/kb/how-to-add-an-attachment-to-a-jira-cloud-issue-using-rest-api/)
- [Jira Cloud REST API v3: Issue attachments (required scopes)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-attachments/)
- [postal-mime (npm)](https://www.npmjs.com/package/postal-mime)
- [@kenjiuno/msgreader (npm)](https://www.npmjs.com/package/@kenjiuno/msgreader), [@kenjiuno/decompressrtf (npm)](https://www.npmjs.com/package/@kenjiuno/decompressrtf)
