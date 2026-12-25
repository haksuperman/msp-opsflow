# OpsFlow: phased OCI rollout

[English](#opsflow-phased-oci-rollout) · [한국어](#한국어)

**Current stage (2026-12-22):** in operation; the owner confirmed that the build of the operations environment is complete. Items marked not verified, on hold or not built stay as recorded. This document is the verification record: entries keep the names, places and step numbers of their date. To build a new setup, follow the [phase guides](phases/README.md#build-order-for-a-new-setup); the [phase list](phases/README.md#phases) has the current state of each phase.

**New-build check (2026-12-22):** the shell steps of the guides were run in order in empty containers built from the repository (PostgreSQL 17 with pgvector, n8n 3.4.4, `backend`, `frontend`): Phase 2 steps 2.1, 2.2, 2.6 and 2.7 (17 tables), 4.1, 5F.2.1 to 5F.3.4, 5H.3, 5I.2, 5I.3 and 7.2, and the queries of 5D.2 and 5E.5. All gave the expected results. A dump taken after step 2.6 restores only where the role `opsflow_backend` exists. Jira and Slack values were stand-ins, so `"jira_error":""` was not seen. The 8 workflows were pasted into n8n and run against mock servers (see Phase 3). Not run: the OCI, Jira and Slack screen steps.

This plan distinguishes confirmed checks from remaining work. Jira is the record of customer requests and responses. Oracle Support is the record of SR activity. Two internal Jira spaces expose those records separately; links are optional and do not change either record's state.

This plan records order, exit criteria and verification results. The step-by-step build for each phase (screens, fields, text to paste, expected results) is in the [phase guides](phases/README.md).

## Phase 0–2: retain the verified baseline

These phases record what was done before the intake workflow was built. They describe the first (pilot) VM. The operations VM was built separately in [Phase 7](phases/phase-7.md).

### Phase 0: repository and preflight

- **Completed:** Set up the repository scaffold and documented the single-customer pilot, the public repository boundary, and preflight checks for OCI regions and capacity, private networking, Jira Cloud, GenAI, and database recovery.
- **Scope:** This was design and preflight documentation, not production resource provisioning, connector testing, or approval to process real customer data. See the [Phase 0 checklist](phase-0-preflight.md).
- **Added later (2026-12-15), partly verified:** an automatic sensitive data check for every pull request ([guide steps 0.8–0.11](phases/phase-0.md#08-confirm-the-check-runs-on-a-pull-request)). Local run on that date: Gitleaks and the built-in rules found nothing in the files or in any commit on any branch, and the first GitHub Actions run passed. A separate manual check for environment-specific words found one real Jira space key in old commits of the Phase 5B guide; removing it from the files is a separate pull request, and the old commits stay public unless the owner decides to rewrite history. Environment-specific words are checked from the project's private instructions before each pull request, not in the repository. Not yet set: the merge ruleset.

### Phase 1: private OCI Compute and access

- **Completed:** Prepared the pilot on a private OCI Compute VM and verified operator access through the authorized Bastion/SSH path. The n8n editor was reached over local forwarding rather than by publishing a service port.
- **Scope:** This confirmed the pilot operator's access only. Access for a second engineer and approval for external connectivity remain Phase 3 checks.

### Phase 2: n8n, PostgreSQL, and restore drill

- **Completed:** Ran n8n and PostgreSQL with Docker Compose on the private VM, separated the n8n and OpsFlow databases, and set up the original n8n Owner account.
- **Verified:** Restored database dumps and n8n data to a separate Compose project on the same VM, checked readiness for both instances, and signed in to the restored instance with the existing Owner account. The original pilot remained separate. See the [restore drill procedure](phase-2-restore-drill.md) and [recorded result](https://github.com/haksuperman/opsflow-repo/commit/905fe4b7).
- **Not verified by this drill:** Recovery on another host or decryption and reuse of real connector credentials. See Phases 4 and 5A for later intake and test Jira verification.

## Phase 3: prepare the private pilot

1. Identify the original Compose project and the active test endpoint using the team's private runbook. Do not develop on the isolated restore deployment or reinitialize the pilot.
2. Verify that a second engineer can use the form through approved private access without sharing the owner account. Confirm approved egress for internal tooling and the selected model endpoint without making the editor, form or database publicly reachable.
3. Prepare internal Jira test spaces for requests and SRs. Confirm allowed issue types, required fields, Customer and source fields, visibility, notifications, and how to link work items. Verify access with scoped test identities; a Customer filter is not an access boundary. Keep database roles and credentials separate for n8n, OpsFlow state and the SR worker. Name an approved internal destination for test alerts.
4. Before real data, check successful, forced-failure, and waiting-review executions with a synthetic marker. Inspect what reaches execution history, logs, database and backups. Approve retention, access, deletion and inference region with the data owner. Keep real identifiers, credentials, customer content, workflow exports with pinned data, and internal traces out of Git. See the [public repository rules](../SECURITY.md).

**Jira service account (done, verified 2026-12-19):** every Jira call moved from one person's API tokens to the Atlassian service account `opsflow-bot`, so the integration does not depend on a person's employment. It has the Jira **User** role, the member role in the request test space and *Browse users and groups* through the default users group. Two scoped tokens (`opsflow-jira-bot-work`, `opsflow-jira-bot-group-read`) replace the personal ones in the six published workflows; the old credentials, the personal tokens and the unpublished early experiment workflows were removed. Verified with synthetic data: assignee group lookup, issue creation and attachment upload, with `opsflow-bot` as reporter and uploader. The tokens expire on 2027-06-30 and must be rotated before then ([guide, steps 3.7, 3.8 and 3.11](phases/phase-3.md#37-create-the-service-account-and-its-api-tokens)).

**Paste-ready workflows (partly verified, 2026-12-22):** `workflows/setup.html` fills a company's values into the 8 workflows. In an empty n8n 3.4.4 and PostgreSQL 17 from `deploy/prepare-pilot.sh`, all 8 were pasted from the page in a browser: credentials linked by name, no node warnings, all published. Against mock Jira, GenAI and Slack servers, the draft, submit (200, 400, 409 for the same intake ID, mail and JSM request), mail-check and attach (200, 400, 403) APIs and one manual run of each scheduled workflow gave the expected results, with AI on and, for the briefing, off. Not verified: the real services, a scheduled start, the Jira mail fields. `Code - 초안 파싱` is reconstructed, because the original code of that node was never recorded.

**Exit:** the original pilot is identified, sandbox and private access are confirmed, and no production writes or live alerts are enabled. Mock development can start while provider and SR permissions are pending.

## Phase 4: build a no-write intake preview

- An engineer selects email, messaging, or phone and pastes the selected text or writes call notes. The Form Trigger does not monitor mailboxes, forward messages, or write to the existing customer-facing JSM.
- One OCI Generative AI chat-completions request proposes a title, a customer and contact when explicit in the source, and up to four labeled summary bullets. The AI picks labels appropriate to the content rather than always returning symptom and request fields. Summaries use concise Korean operational prose and must not invent causes, impact, dates, or owners. Unclear customer and contact fields remain unfilled for review.
- Read Jira create metadata before rendering the review form. Jira defines the available customer and origin selections for the configured target project and issue type. The reviewer confirms those values and edits each AI-proposed bullet in its own field. Optional unknowns are not guessed. This preview makes no Jira write until the reviewer submits.
- Test 15–20 synthetic Korean inputs, including different intake types, missing evidence, ambiguous customers and model failure. Record review edits and field agreement. Do not start real-data use until processing region, retention, execution history, backups and access are approved.

**Verified:** A synthetic request was reviewed and the final Jira create succeeded with the variable-bullet workflow in test mode. The broader accuracy and malformed-input suite is pending.

## Phase 5A: create test issues after review

**Verified with synthetic data**

1. Submitting the second form creates one test issue. A human-edited title was reflected in Jira. The workflow resolves the approved customer and origin options from Jira create metadata rather than hard-coding customer option IDs. Customer contact is proposed from explicit source text and reviewed. The inbound channel comes from the first form when the origin is a customer request; proactive notices can leave that field blank. The review date defaults to the first form's submission day in the configured business timezone and can be corrected to the actual case start.
2. The Jira description uses ADF bullets from the reviewed items and the selected source text with line breaks intact. Since 2026-12-24 the code puts the source text below a divider as normal text instead of a code block, and tab-separated lines become a table: checked locally with synthetic text against Atlassian's document schema, then published on the operations n8n by the operator on 2026-12-24; the result in Jira is not yet checked ([step 5A.5c](phases/phase-5a.md#5a5c-show-the-source-text-below-a-divider)). Placing the tables and pictures of a mail automatically and original formatting are deferred.
3. PostgreSQL reserves the intake ID before POST. An existing ID was tested on the no-write branch; a new ID followed the write branch. A successful create was verified to store the Jira key and mark the record succeeded. The same intake ID is written to a dedicated Jira correlation field, not to the description. The secondary assignee remains optional.

**Intake web replacing the n8n forms (2026-12-13, synthetic data)**

| Check | Result |
| --- | --- |
| Draft and submit webhooks called directly on the VM | Verified: draft returned title, bullets, Customer and origin choices and the KST start date; submit returned 400 with field errors for an invalid request, 200 with a new test issue, and 409 for the same intake ID without a second issue. |
| Webhook header credential | Verified: 403 without the header, 200 with it. |
| nginx paths and exposure | Verified: page and assets 200; editor, `/rest` and test-webhook paths 404; the service listens only on `127.0.0.1:8080`. |
| Browser submission through SSH forwarding | Verified: one customer request created one test issue. |
| Other channels, OCI notice, missing customer, bullet editing rules, long multi-line text, double-clicked submit | Operator-reported pass by visual check in the browser; individual evidence not recorded. |
| Submit with a Customer value not in Jira | Partly verified: HTTP 500 returned. That no issue or intake claim was created follows from node order (option lookup runs before the claim) and was not checked separately. |
| Model error or timeout, second engineer's access | Not verified. |

**Assignee, contact and start date (2026-12-14, synthetic data)**

| Check | Result |
| --- | --- |
| Assignee dropdown | Verified: the draft API lists only active members of the team Jira group, through a separate read-only scoped credential. See [Jira credentials](../workflows/README.md#jira-credentials). |
| Assign on submit | Verified: a chosen team member became the Jira assignee; the reporter was unchanged. The submit API reads the group again and rejects anyone who is not an active member with a 400 field error. |
| Submit with 「미배정」 | Not verified (check skipped by the operator). |
| Customer contact | Verified on one synthetic mail: the self-introduced sender was chosen, not the name in the greeting. |
| Start date from the source text | Verified: a dated mail filled the date; a source without a date left it empty. |

**Next for the intake web:** return 400 instead of 500 when a Customer or origin value no longer matches Jira, so the page can show a field error rather than an unknown outcome. Design team access (for example an internal load balancer with SSO) before more engineers use the page; the pilot keeps SSH forwarding. Recovery after an uncertain create stays on hold as described below.

**Still to do before Phase 5A is complete:** Verify the final variable-bullet output across more than one intake type. Exercise concurrent claims and an uncertain result in which Jira may have created an issue but the key was not recorded. Preserve the intake ID across the guarded retry path rather than reconstructing it from a new n8n execution. Find the matching issue by correlation ID, confirm an exact match, and attach the existing Jira key to the pending record. Keep raw POST retries disabled; one empty JQL result does not prove that Jira did not create an issue. A separately submitted similar request has a new intake ID and is not automatically merged.

**Exit:** One approved synthetic submission produces one Jira issue. Preview-only, repeated IDs, and unresolved create outcomes do not generate another issue.

## Phase 5B: test independent follow-up clocks

Start from two mock Jira datasets; this phase does not depend on Oracle access. Use a scheduled n8n workflow for rule-based candidate selection. Check customer communication/progress on the request side and evidence of the next MSP/vendor action on the SR side. Respect explicit commitments first; use a configurable seven-day fallback for inactivity where appropriate. Bot comments, routine sync and the other track's updates do not reset either timer. Deduplicate reminders per open action. If both linked records need attention, group two separate actions in one internal notification; unlinked records still work independently.

| Customer action due? | SR action due? | Expected |
| --- | --- | --- |
| Yes | No | Customer follow-up only |
| No | Yes | SR follow-up only |
| Yes | Yes | Both actions, grouped if linked |
| No | No | No notification |

**Order (2026-12-14):** at the owner's request, this phase now comes before Phase 6 and starts with the request side only. The SR-side rows and linked grouping in the table above follow once the SR Jira space exists. Status: request side in operation; the SR side moved to SRFlow (2026-12-20).

**Request-side decisions (2026-12-14)**

- **Rules:** an open request with no assignee, and an open request with no Jira update for three business days (weekends and registered holidays excluded, 2026-12-22). Next check dates are not normally used, so there is no passed-check rule. A two-business-day stage was considered and dropped.
- **Daily briefing:** each weekday run posts every matching issue again, like a morning briefing (owner decision, 2026-12-14). Repeat filtering was dropped.
- **Delivery:** a dedicated Slack app, `OpsFlow`, posts with a `chat:write` bot token. Each run sends at most one message per customer to that customer's internal channel, looked up by channel ID; each section lists up to ten issues. There is no shared fallback channel. Unrouted customers, channels without the bot and send failures are recorded in the database and n8n executions only.
- **Storage:** tables in the private OpsFlow database ([migration](../db/migrations/0001_followup_alert.sql), [0002](../db/migrations/0002_followup_alert_history.sql)): `alert_setting` (on/off switch and Jira site for links), `alert_route` (customer option ID to channel ID), `alert_sent` (send history per run), `alert_run` (per-run counts) and `alert_holiday`.
- **Workflow `opsflow-followup-alert`:** `Postgres - 알림 설정 읽기` → `Jira - 후보 검색` (`POST /rest/api/3/search/jql` with pagination) → `Code - 알림 대상 계산` → `Slack - 알림 전송` → record sent and run rows. Schedule: weekdays at 09:00 KST.
- **Last update:** Jira's `updated` value, valid while n8n writes to Jira only at intake and alerts write only to Slack (FU-11). Jira calls use the Atlassian service account `opsflow-bot` through `https://api.atlassian.com/ex/jira/<cloud ID>/...` (since 2026-12-19; before that, one person's API tokens).
- **Pilot setup:** the configuration is built as for production with synthetic issues. One synthetic customer (A고객사) is routed; B고객사 stays unrouted to exercise that path.

**Build guide:** [Phase 5B step by step](phases/phase-5b.md).

**Adding a customer:** invite the `OpsFlow` app to the customer's internal channel, copy the channel ID from the channel details, find the customer's option ID in the Jira edit metadata (`/rest/api/3/issue/<key>/editmeta`, field `고객사`), then insert one `alert_route` row with `psql -n` and `\prompt` so the values stay out of shell history.

**Verification record (2026-12-14, synthetic data)**

| Check | Result |
| --- | --- |
| Both rules as JQL in Jira | Verified: 21 unassigned open requests and 10 with no update for three calendar days. Business days are counted in n8n. |
| Alert tables in the OpsFlow database | Verified by the operator. |
| Slack bot posts to the channel read from `alert_route` | Verified: one message delivered to the routed channel; the n8n footer is off. |
| Business-day count and per-customer grouping in the Code node | Verified in n8n: one A고객사 item with 20 issues, 9 unrouted B고객사 issues; Wednesday 12/9 updates count as three business days on Monday 12/14. |
| `Jira - 후보 검색` with a scoped token | Verified after a first 401 "scope does not match"; the credential that passed is not yet recorded. |
| Sending alerts and writing `alert_sent` and `alert_run` | Verified: first run posted one message (candidates 23, sent 20, unmapped 9, failed 0); a second run posted nothing and recorded `sent 0` (before the change to a daily briefing). |
| Daily briefing: every run posts again, history in `alert_sent` | Partly verified: a manual run posted `[OpsFlow] A고객사 미처리 이슈 브리핑 · 2026-12-15(화) 00:10 KST` in the expected format; a repeated post on the next run is not yet confirmed. |
| Enable switch and Publish | Verified: `If - 알림 켜짐` passed with `enabled = true`, the full run succeeded, and the workflow was published with a weekday 09:00 schedule. |
| First scheduled run (2026-12-15 09:00 KST) | Verified by the operator: the briefing arrived in the routed Slack channel at 09:00. |
| More than 100 results | Not verified. |
| Holidays | Christmas and New Year's Day registered by the owner on 2026-12-22 (before that, weekends only). A step run counted the registered day out of the business days; a run on a holiday itself is not yet verified. |

Open decision: the intake start date is a date only (the day the customer contacted us or we first contacted them). If the customer-side clock must count in hours rather than days, a separate first-contact date-time field is needed before this phase.

**Exit:** all four cases, an unlinked case, a future commitment and repeat checks pass without touching production.

## Phase 5C: register the first mail from a mail file

**Status (2026-12-22):** in operation on the operations VM for mail files, the duplicate and reply check and attachments; the rest is not built. Earlier record: requested by the owner on 2026-12-15; on 2026-12-16 the owner asked to start with reading dropped `.eml`/`.msg` files (subject, body, attachments) in the intake web, and on 2026-12-17 to check that a dropped mail is not already registered and is a first mail, building on the existing intake guard. On 2026-12-18 the duplicate check, reply warning and attachment upload were put on the pilot and tried with real mails (records below); the original mail file is no longer uploaded, at the owner's request. On 2026-12-19 the attachment upload was checked again under the service account `opsflow-bot`, and two screen changes (quote hint, upload status) were checked locally. When to build the rest relative to Phase 6 is not yet decided. Requirements ML-01 to ML-10, design in [MVP design, 2A](mvp-design.md#2a-mail-file-intake-designed-not-built), build guide draft in [Phase 5C](phases/phase-5c.md).

The company mail runs on its own groupware server, not Gmail or Microsoft 365, so the design uses mail files the engineer drops on the intake web rather than a mailbox connection. A later IMAP-based list view is possible if the server offers IMAP and OCI is allowed to reach it; neither is checked.

**Verification record (2026-12-15, synthetic test mails between the operator's own accounts)**

Real header values were not copied into this repository; only formats are recorded.

| Check | Result |
| --- | --- |
| Getting a mail file | Verified by the operator: groupware webmail **원문 받기** downloads `.eml`; dragging a mail out of classic Outlook creates `.msg`. |
| First mail has a `Message-ID` | Verified (groupware `.eml`). |
| Outlook forward, subject edited and prefix removed | Verified from the file: `In-Reply-To` and `References` both equal the first mail's Message-ID. The body quotes the first mail as `From:` / `Sent:` / `To:` / `Subject:` with the time to the minute. |
| Outlook reply | Operator check only: `In-Reply-To` and `References` present. The file was not inspected. |
| Groupware reply, subject edited and prefix removed | Verified from the file: no `In-Reply-To` or `References`. The body quotes the first mail as `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :`; the quoted time equals the first mail's `Date` to the second and the quoted subject is the original. |
| Groupware reply to the reply, and groupware forward | Verified from the files: no reply headers; the quotes are nested two and three deep in the same format, and the innermost block is the first mail. The forward subject starts `FW:Re:` with no spaces. |
| Inline images | Verified: each test mail from both clients carries one inline image part (a signature image). |
| `.msg` headers (`Message-ID`, reply headers) | Not verified. |
| Korean-language Outlook, customers' mail clients | Not verified. |
| Intake web reads a dropped mail file (2026-12-16, local Chromium with `?mock=1`) | Verified locally: two synthetic fixtures (`fixtures/mail/`) showed subject, sender, KST time, inline image, attachment and original file; the reply's quoted block was kept out of the source text; the start date came from the mail. Two public sample `.msg` files from the msgreader project were read, including an attached mail. The six test mails above were classified as in this table: two first mails, four replies or forwards. |
| Pictures of earlier mails left out (5C.14b, 2026-12-24, local Chromium with `?mock=1`) | Verified locally: 12 synthetic `.eml` and `.msg` files (Outlook, Gmail and groupware quotes, HTML wrapped in RTF); when the place of a picture is unknown every picture stays. Upload list and result screen agree. The operator deployed the page files to the operations VM on 2026-12-24; not yet checked with a real mail there. |
| Jira field `메일 제목` no longer filled (5C.4b, 2026-12-24) | Payload checked locally with synthetic data; published on the operations n8n by the operator, in the same version as 5A.5c. A registration after the change, and deleting the field in Jira, are not yet recorded. |
| Duplicate and first-mail check (2026-12-17, local PostgreSQL 16, n8n-style harness, local Chromium with `?mock=1`) | Verified locally: migration 0005 with the guard table; claim 2C refuses the same mail under a new intake ID and returns the stored key, 3C stores the key on the mail row, a pasted request behaves as before; mail-check SQL finds the same mail, an Outlook reply header, a groupware quoted block (KST seconds) and a quote without an address, and nothing for a wrong minute. In the browser: first mail → no overlap, registered; same file again → refused; groupware reply → linked to that issue, draft only after the tick; mail-check unreachable → warning, a first mail still proceeds. |
| Re-check of the whole change (2026-12-17) | Verified locally: the SQL files were run as written, with values inlined as n8n's Postgres node does (18 cases, including a subject with a comma, a quote character and a mail without a date); the Code nodes and the browser flows passed again. Fixed: a Message-ID without angle brackets, and reply headers with extra text, are now normalised in the page so that the submit API does not reject them. Added the recovery for a mail left *pending* to guide 5C.11. Known limit: when two people register the same mail at the same moment, the second gets the plain *이미 접수된 요청입니다* result instead of the mail result; no second issue is created. |
| Stricter reply rule and file-only mail (2026-12-17, owner's request, local Chromium with `?mock=1`) | Verified locally: **메일** shows only the mail-file area; a groupware reply of a registered mail is refused with no tick box; a reply whose original is not registered still needs the tick; first mail, duplicate, messenger and phone flows unchanged. |
| Customer-scoped mail records and re-check at submit (2026-12-17, local PostgreSQL 16, n8n-style harness, local Chromium with `?mock=1`) | Verified locally: migration 0006 (safe to repeat) makes the primary key mail plus customer. Claim 2C: same mail for the same customer → `mail_duplicate`; reply header or quoted block → `mail_linked`; another customer → created; an old row without a customer refuses every customer; two claims at once → one created and no stray intake row (21 SQL checks). Browser: same mail → after the other-customer tick the same customer is refused on the review screen and another customer is created; a reply shows both customers and refuses both. Not run on the pilot. |
| Mail attachment upload and intake screen tidy-up (2026-12-18, local n8n-style harness, PostgreSQL 16, Chromium with `?mock=1`) | Verified locally: attach API Code nodes (valid, bad key, no file or two files, file taken back) and the target SQL (before and after the key is stored, another key, a quote). Page: file checkboxes ticked by default, unticked files skipped, per-file uploaded or failed on the result screen. Verdict moved above the mail details, *첫 메일로 보입니다* hidden on an overlap, the tick box inside the warning, *초안 만들기* disabled with the reason while blocked, Jira keys in notes linked. The Jira upload itself is not run on the pilot. |
| Intake screen wording and layout (2026-12-18, owner's request after the pilot screen, local Chromium with `?mock=1`) | Verified locally: file rows without checkboxes, type label first, all three files uploaded; the red warning outside and right below the mail card with the new wording and the tick box naming the issue and customer; *초안 만들기* note asks to tick when the mail is separate, then to review the draft; **파일 빼기 (이전으로)** resets the note. Messenger and phone flows unchanged. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Intake screen merged verdict and spacing (2026-12-18, owner's request, local Chromium with `?mock=1`) | Verified locally: **초안 만들기** disabled before a file with the reason, enabled after; first mail → one blue note; groupware reply → one yellow note with *근거* and the new tick, enabled after the tick with the review reminder; duplicate flow and three-file upload unchanged; phone flow unchanged. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Draft button gate for every channel (2026-12-18, owner's request, local Chromium with `?mock=1`) | Verified locally: disabled with no channel, with **메신저**/**유선** and empty or blank text, enabled after text, disabled again when cleared and after *새 접수*; a phone request is drafted and registered; mail flows (first, duplicate, tick, three-file upload) unchanged. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Mail drop only on the drop area (2026-12-18, owner's request, local Chromium with `?mock=1`) | Verified locally: a file dropped with no channel or outside the area is ignored, a file dropped on the area after **메일** is read; the first screen opens with **메일** selected, the short lead and one grey note, also after *새 접수*; channel cards turn green-bordered on hover; mail and phone flows unchanged. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| One-line quote headers (2026-12-18, after a real Outlook reply on the pilot, Node and local Chromium with `?mock=1`) | Verified locally: Korean *…님이 작성:* (also wrapped over three lines and with spaces in the date), English *On … wrote:*, the Outlook From/Sent/Subject block unchanged, a date inside a sentence not taken as a quote; new synthetic `reply-gmail.synthetic.eml` → only the new text in the draft, and after registering the first mail it is shown as a reply of that issue. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Quote tick hint (2026-12-19, owner's request, local Chromium with `?mock=1`) | Verified locally on PC (1280 px) and mobile (390 px) with a synthetic forwarded mail: under **이전 메일 인용도 AI 초안 분석에 넣기** a grey hint explains that only the received body is analysed unless ticked, with two examples (*OCI 공지를 전달한 신규 메일*, *고객이 포워딩 메일을 포함해 요청한 신규 메일*). Behaviour unchanged. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Attachment upload status display (2026-12-19, owner's request after the pilot result screen, local Chromium with `?mock=1`) | Verified locally: a synthetic mail with two files shows *Jira 이슈에 파일을 첨부하고 있습니다*, a progress bar and per-file labels *대기* → *올리는 중* → *✓ 첨부됨*, then *파일 2개를 Jira 이슈에 첨부했습니다* with a check. *실패* and the yellow *직접 첨부 필요* label (reason next to the size) checked only on a synthetic screen. On the operations VM since 2026-12-21 (current page files copied); not re-checked there case by case. |
| Mail duplicate check on the pilot (2026-12-17 to 18, real and synthetic mails, pilot Jira project) | Partly verified: migrations 0005 and 0006 applied; mail-check API returns `200`; submit API v1.3.1 stores the Jira key (first try failed on a missing `updated_at` column, fixed in the node query and the test row corrected by hand); dropping an already registered mail shows the block and registers nothing; a real reply shows the reply warning; attach API answers `403` without the webhook header. Registering for another customer not yet tried |
| Jira attachment upload on the pilot (2026-12-18, real mail, pilot token) | Verified: first try failed with HTTP 502 because Jira returned 400 *Required part 'file' is not present* (body row was *Form Data*); after switching it to *n8n Binary File* (attach API v1.0.1) the upload succeeded; the owner checked the files in Jira and marked it done; checked again on 2026-12-19 with synthetic data under the service account `opsflow-bot` (uploader shown as `opsflow-bot`) |
| Intake web on the pilot (steps 5C.8 to 5C.13), a real Outlook `.msg` in the page | Partly verified (2026-12-18): real `.msg` files from Korean-language classic Outlook are read; duplicate block and reply warning seen (rows above). The one-line quote header fix and the screen changes of 2026-12-18 to 19 are not yet re-tried on the pilot. |

The test files were shared as pasted text cut at about 100 KB; headers and the text part were complete, the HTML and image parts were not checked.

**Exit:** with synthetic mails, an inbound and an outbound first mail each create one issue with the mail subject in the description, `메일 Message-ID`, every file including inline images (the original mail file itself is not uploaded); replies and forwards from both clients are recognised as the existing issue and create nothing; dropping the same file again creates nothing; a `.msg` file gives the same result as its `.eml`.
## Phase 5D: AI morning briefing

Added 2026-12-15 at the owner's request and ahead of the open mail-file intake work (Phase 5C). Requirements AI-01 to AI-06 in [2A](requirements.md#2a-ai-briefing-and-signals). Status (2026-12-22): in operation on the operations VM. Pilot record: built and run in n8n with synthetic data (2026-12-16); message format revised with the owner in Slack the same night; published by the operator on 2026-12-16 as `v1.1.0 - AI 아침 브리핑 추가`.

**Decisions (2026-12-15)**

- **Scope:** the existing `opsflow-followup-alert` workflow gains an AI path; no new workflow and no new Slack scope. The search now returns every open request; the two 5B rules stay as markers and in `alert_sent`.
- **Judgement:** for each open issue of a routed customer, `openai.gpt-oss-120b` on OCI Generative AI (the Phase 4 endpoint and credential) returns `status_line`, `turn` (`us`, `customer`, `oracle`, `done_candidate`, `unclear`), `next_action` and `evidence`. Input: title, status, whether an assignee exists, dates, description (up to 3,000 characters) and the ten latest comments (up to 1,500 characters each), each cut marked in the text. No customer or people names.
- **Cost:** results are stored per issue in `ai_issue_insight` ([migration 0003](../db/migrations/0003_ai_briefing.sql)) with the Jira `updated` value they were made from; only changed issues are re-analysed, at most 30 per run.
- **Switch:** `alert_setting.ai_enabled`, off by default. Off lists only the two 5B rule groups.
- **Message format (2026-12-16):** Slack Block Kit: a header `A고객사 미처리 이슈 브리핑 · 2026-12-16(수)`, a grey line with the counts only (`열린 이슈 N건 · …`), then per group an icon and a bold title `[<group>] - n건` (🛠️ MSP 차례, ✅ 완료 처리 가능, ⏳ 고객 회신 대기, 🎫 Oracle 대기, ❓ 판단 어려움, ⚪ AI 판단 없음; with AI off 🙋 담당자 미배정, 🕒 미업데이트, since 2026-12-17) and Slack rich-text bullets: `이슈 키: 제목 [비고]` (the key is a plain link, not bold, since 2026-12-17; flags shown as grey inline-code badges), as a plain line (no bullet) followed by two one-level bullets `상황: …` (current situation) and `조치: …` (next action) in plain text, a blank line between issues and, since 2026-12-17, a divider before each group and before the AI notice; one sub-line `상황 → 조치` and two bullet levels were too dense in Slack. 현재 상황 is the AI's reading of the record and 다음 조치 the follow-up it calls for, starting with who acts (MSP, customer or Oracle). A table layout was tried and dropped: one table per group returned `invalid_blocks` because Slack accepts only one table per message, and the owner found a single table with group rows less readable. `LAYOUT = 'table'` in the Code node keeps that single-table option. `text` stays as the notification fallback. The Slack node sends `blocks_json`.
- **Failure:** GenAI, comment or save errors do not stop the briefing; the issue is listed under *AI 판단 없음* and the run's `alert_run.detail.ai` records counts and failures.
- **Daytime checks** (AI-07, AI-09, AI-13 to AI-19) are designed in [Phase 5E](#phase-5e-daytime-checks); AI-10 was withdrawn and AI-08, AI-11 and AI-12 stay planned.

**Build guide:** [Phase 5D step by step](phases/phase-5d.md).

**Verification record (2026-12-15, synthetic data)**

| Check | Result |
| --- | --- |
| Five Code nodes run in order with a mocked `$` and synthetic Jira, comment and GenAI responses | Verified locally (Node.js 22): changed issues selected, cached issue reused, comment failure and non-JSON answer handled, message grouped by turn with rule markers. |
| `ai_enabled = false` output | Verified locally: identical sections to the 5B briefing. |
| Migration 0003 and the save and record SQL | Verified on a local PostgreSQL 16: upsert runs twice without error; an empty list saves 0 rows; `alert_run.detail.ai` recorded. |
| Steps 5D.1 to 5D.10 in n8n (2026-12-16) | Verified by the operator: with AI off the briefing kept the 5B format; with AI on, 17 open A고객사 issues were analysed and the briefing was grouped by turn. |
| Judgement quality on synthetic issues | Partly verified: the three test comments landed in *can close*, *waiting for the customer* and *waiting for Oracle* as expected; issues without comments were judged *MSP's turn*. |
| Customer request listed as *waiting for the customer* (AI-20, 2026-12-22) | Prompt and code check changed. Partly verified: one step run in n8n on 2026-12-22 judged all 10 open issues and put the misjudged one under *MSP's turn*; after further changes for work dates and speakers, a third run judged all 10 as expected; a fourth run gave the same turns; the synthetic comments are still to do ([step 5D.14](phases/phase-5d.md#5d14-tell-a-customers-request-from-a-wait-for-the-customer)). |
| Issue waiting for a set date reported as a record gap (AI-21, 2026-12-22) | Partly verified: locally with synthetic issues (Node.js), and one step run in n8n on 2026-12-22 gave the expected reminders; both workflows published the same day. The scheduled 14:00 run and the second reminder are still to do ([step 5E.12](phases/phase-5e.md#5e11-check-issues-that-wait-for-a-date-by-that-date)). |
| Prompt change: situation → follow-up with who acts (2026-12-16) | Verified by the operator: after `TRUNCATE ai_issue_insight;` all 17 issues were re-analysed and lines read like `조치: MSP가 … 확인하고 결과 회신`. |
| Message format in Slack (2026-12-16) | Verified by the operator, step by step: bullets with "MSP 차례"; one table per group was rejected with `invalid_blocks` (Slack allows one table per message), so the list format was kept; date in the header, counts-only line, `이슈 키: 제목` with badge flags, `상황:`/`조치:` bullets and a blank line between groups shown as designed. A line break placed before an issue line was dropped by Slack; the fix (a separate zero-width line between issues) is merged but not yet seen in Slack. |
| Second run calls no GenAI | Partly verified: after the cache was filled, the operator's runs took the **false** branch of `If - AI 분석할 이슈 있음`; a clean run with the GenAI node checked is still to do. |
| Publish (5D.11) | Done by the operator as `v1.1.0 - AI 아침 브리핑 추가` (2026-12-16 08:13 KST); the 09:00 KST briefing of 2026-12-22 arrived from the operations VM. |
| Later publishes of `opsflow-followup-alert` | Operator, 2026-12-17 (Publish Timeline): 00:03 `v1.2.0 - 약속일 표시·브리핑 메시지 ID 저장` (step 5E.2); 01:16 `v1.2.0 - 브리핑 가독성 개선(묶음 아이콘·구분선)` with the code of PRs 42 to 45. The 01:16 publish was a fix and should have been `v1.2.1`; the timeline cannot be edited, so it counts as v1.2.1 and the next fix is `v1.2.2` ([step 5D.12](phases/phase-5d.md#5d12-check-that-peoples-names-are-masked)). |
| Role labels instead of names (AI-05, 2026-12-17) | Verified locally with Node and synthetic comments: two mentioned people became `@MSP담당1` and `@MSP담당2`, a mentioned name typed as text was replaced, an unmentioned customer name stayed. In n8n since 2026-12-22 with the current code file. |
| Real customer data | Falls under PR-04; the approval is not recorded in this repository (2026-12-22). |

**Exit:** with `ai_enabled = true` on the pilot, a manual run posts a grouped briefing for A고객사, a second run calls GenAI only for issues that changed, and turning the switch off restores the 5B briefing.

## Phase 5E: daytime checks

Designed 2026-12-15 (owner decisions). Code, migration 0004 and the [Phase 5E guide](phases/phase-5e.md) written 2026-12-16 and checked locally; built on the pilot with synthetic data and published on 2026-12-17. Requirements AI-07, AI-09 and AI-13 to AI-19 in [2A](requirements.md#2a-ai-briefing-and-signals). Builds on Phase 5D: it reads the same `ai_issue_insight` judgements and the morning briefing message.

**Why:** the request space is an internal log that assignees keep with comments. A quiet issue usually means a missing record. Customer channels also carry event and threshold alarms, so the check runs once a day at 14:00, after the 09:00 briefing has shown everything (owner decision, 2026-12-16; first designed at 13:30 and 16:30), replies in the morning briefing's thread and notify only the person who has to act.

**A day with synthetic data (A고객사, Wednesday)**

| Time | In Jira | In Slack |
| --- | --- | --- |
| 09:00 | — | Morning briefing (Phase 5D): every open issue. Its message ID is stored for the day's reply. |
| 10:12 | OPS-21 created through intake, no assignee | — |
| 11:00 | OPS-24 assigned to engineer K, no comment yet | — |
| 12:12 | OPS-21 crosses two business hours unassigned | — (waits for 14:00) |
| 13:00 | OPS-15 (MSP's turn) reaches one business day since its last comment at 13:00 yesterday | — |
| 14:00 | — | Thread reply: `@정담당, @부담당` of A고객사 on top, then `OPS-21 버킷 접근 오류` / `담당자가 업무 시간 3시간째 배정되지 않았어요.` and `OPS-15 …` / `MSP가 할 차례인데 1영업일째 기록이 없어요. 다음 조치: …`. |
| 14:05 | K assigns OPS-21 to themself | — |
| 15:00 | OPS-24 crosses four business hours without a comment | — (waits for the next day's 14:00) |
| 17:10 | J comments on OPS-15 | — (new basis; nothing to send) |
| 18:00 | A promise in OPS-12 ("reply by today") falls due with no later comment | — |
| Next day 09:00 | — | Morning briefing shows OPS-12 with the marker `약속일 경과`. |
| Next day 14:00 | — | Thread reply with the same two mentions and `OPS-24 …` / `담당자가 배정된 뒤 1영업일이 지났는데 아직 기록이 없어요. 다음 조치: …` if still no comment. OPS-21 and OPS-12 are not repeated. |

**What does not trigger:** routed customers only; done issues; weekends; conditions already reported for the same basis; field edits; an issue waiting for the customer or Oracle before two business days.

**Design**

- **Workflow `opsflow-followup-checkpoint`**, schedule `0 14 * * 1-5` in `Asia/Seoul`, skipping `alert_holiday`. Nodes, in outline: settings and routes → open-issue search with comments → stored AI judgements (re-analyse issues with new comments, as in 5D) → assignment times from the changelog for assigned issues without comments → rule and crossing calculation → one Slack reply per customer → history.
- **AI output** gains `promise` (`text`, `due_date`, optional `due_time`, or null), stored in new `ai_issue_insight` columns (migration 0004).
- **Storage:** `alert_sent.rule` accepts `unassigned_2h`, `no_first_record`, `record_gap`, `promise_overdue`, `done_candidate`; new `alert_message` (day, channel, Slack message ID of the morning briefing); `alert_route.owner_slack_user` and `backup_slack_user` (each customer's fixed main and backup owner, owner decision 2026-12-16; this replaced the first design of per-issue assignee mentions through an `alert_person` table and a triage person).
- **Slack:** the existing `chat:write` token posts replies with `thread_ts`; `reply_broadcast` only when the customer has no owner set. No new scope.

**Settled while building (2026-12-16):**

- **Comment facts:** the comment count and last comment time are stored with each AI judgement (`ai_issue_insight.comment_count`, `last_comment_at`) from the comment call 5D already makes. A new comment changes Jira `updated`, so the issue is re-analysed before the check. The search's `comment` field is not used. With `ai_enabled = false` only *unassigned* is checked.
- **Assignment time:** the search asks for `expand: "names,changelog"` and the check uses the latest history entry that set an assignee. Jira search returns only recent entries per issue (about 40); when the history is cut and holds no assignment, *no first record* is skipped for that issue and listed in `run.unknown`. With no assignment in a complete history, the assignee was set at creation.
- **Delivery:** an HTTP Request node calls `chat.postMessage` with the Slack bot credential, because the Slack node's reply field is a number and can drop a trailing zero of the message ID. No briefing that day (no `alert_message` row) means a channel message.
- **Once per crossing (AI-19), as built:** the check sends a condition the first time it finds it with a new basis. The morning briefing marks only overdue promises (badge `약속일 경과`, recorded in `alert_sent` so the check does not repeat it). Other conditions that become true after 14:00 are sent at the next day's 14:00 check rather than marked in the morning briefing. Lines beyond ten per customer are not recorded and follow the next business day.

**Verification**

| Check | Result |
| --- | --- |
| Migration 0004 | Verified on a local PostgreSQL 16 after 0001 to 0003. Applied on the pilot 2026-12-17. |
| Code with synthetic data | Verified locally with Node: the five rules, the customer's main and backup owner mentioned once at the top, or a channel broadcast with none set, thread reply or channel fallback, a second run sending only what is new, Slack failure kept as `failed`; the morning briefing stores the message ID and marks an overdue promise. |
| Morning briefing update (5E.2) | Verified by the operator 2026-12-17: today's message ID stored in `alert_message`, comment facts filled, an issue whose description promised a date was marked `약속일 경과`. |
| Check run and Slack thread (5E.8) | Verified by the operator 2026-12-17: one thread reply under the briefing, the owner mentioned once at the top, seven issues as sentences with the AI's next action (first shown with `↳`; since PRs 42 to 45 each issue is `key: summary` with an indented 💬 reason line and 👉🏻 next-action line). A second run with nothing new and the promise rule in the check are still to do. |
| Publish (5E.9) | Done by the operator 2026-12-17 00:23 KST as `v1.0.0 - 업무 중 확인 최초 배포`, then 01:16 `v1.0.1 - 답글 표시 정리` with the code of PRs 42 to 45. The next fix is `v1.0.2` ([step 5E.10](phases/phase-5e.md#5e10-check-the-copied-ai-nodes)). On the operations VM the current code was published on 2026-12-22; its scheduled 14:00 KST run is still to be checked. |
| Real customer data | Falls under PR-04; the approval is not recorded in this repository (2026-12-22). |

**Exit:** on synthetic data, each of the five conditions is reported once in the right thread with the right mention, nothing is sent outside check times or when nothing matched, and the morning briefing marks overdue promises.

## Phase 5F: admin page

**Status (2026-12-22):** in operation on the operations VM since 2026-12-20 (stages 5F.2 to 5F.5).

Pilot record: planned 2026-12-18 at the owner's request. Stages 5F.2 (access skeleton), 5F.3 (read-only overview) and 5F.4 (customer and owner forms) written and checked locally 2026-12-19; stage 5F.2 applied on the pilot 2026-12-19 (n8n `opsflow-admin-api` `v1.0.2`, OpsFlow sign-in page, one shared team account; the pilot fixes are in the guide's *If it fails*), 5F.3 and 5F.4 not yet; day-to-day tasks in the [operations runbook](operations-runbook.md); build steps in the [Phase 5F guide](phases/phase-5f.md). Requirements AD-01 to AD-10 in [5. Admin page](requirements.md#5-admin-page). The owner approved the plan without choosing among the open options, so it proceeds with the recommended ones: nginx Basic authentication in the pilot, single sign-on for team access later, three roles, and no new Slack scope at first. **Revised 2026-12-19 (owner decision):** sign-in and members are OpsFlow-wide ([Phase 5G](#phase-5g-sign-in-and-members)): the admin page moved behind the intake web's entry at `/admin/`, accounts are members in `opsflow_member` with four roles, and the member screen and single sign-on moved to 5G. **Revised 2026-12-20 (owner decision):** stages 5F.3 to 5F.5 run in a separate backend container `backend` ([`services/backend/`](../services/backend/)) instead of n8n, because the settings keep changing and the n8n node work broke on small mistakes; the n8n rows below for 5F.3 to 5F.5 are kept as history of the first version.

**Why:** customers will grow beyond the pilot's one. Today every customer route, channel, main and backup owner and switch is changed with `psql` in the VM shell, and nothing records who changed what. The admin page moves those changes to forms with sign-in, roles and a change record, and leaves the alert workflows unchanged.

**Design**

- **Same shape as the intake web:** static pages in `web/admin/`, served by the intake web's nginx (`frontend`, `127.0.0.1:8080`) at `/admin/` behind the same sign-in (until 2026-12-19 planned as a separate server `admin-web` on port 8081), an n8n workflow `OpsFlow - 관리자 API` behind its own webhook key, and PostgreSQL. No new language, framework or server.
- **Access in four layers:** network (localhost only, Bastion and SSH forwarding in the pilot); sign-in at nginx, which passes the signed-in user to n8n in a header it always overwrites; roles checked by the admin API in `opsflow_member`; every write stored with an `admin_audit` row in one transaction.
- **Storage (migration 0007):** `opsflow_member` (sign-in ID, role, display name, enabled; shared with the intake web), `admin_audit` (time, actor, action, target, previous and new value, reason; insert only) and a database role `opsflow_backend` that can write only the settings and audit tables. `alert_route` and `alert_setting` keep their structure.
- **Customer list:** Jira's current Customer options, merged with `alert_route` to show each customer as connected, without a channel, or switched off.

**Steps** (one pull request each, with the [Phase 5F guide](phases/phase-5f.md) updated in the same pull request; synthetic data only; writes only after access is verified)

| Step | Scope | Exit check |
| --- | --- | --- |
| 5F.1 | Requirements AD-01 to AD-09, this section, AI-18 revised | Decisions recorded in the change log |
| 5F.2 | Migration 0007, the admin page at `/admin/` of `frontend` behind one sign-in page, admin API `/me`; first Publish `v1.0.0 - 관리자 API 로그인 확인` | without sign-in the pages go to the sign-in page and the APIs answer `401`, one sign-in opens both pages, sign-out works, `403` for an unregistered account, the role shown for a registered one; a user header sent by the browser is ignored; n8n without the webhook key answers `403`; port 8080 not reachable from outside the VM |
| 5F.3 | Read-only screens: customers, settings, recent runs, change record | A고객사 shown as connected, B고객사 as without a channel; a viewer sees no edit buttons and gets `403` from write APIs |
| 5F.4 | Customer channel, per-customer switch, main and backup owner, test message, disconnect | A test channel attached to B고객사 receives the test message and the next morning briefing; a channel without the bot shows `not_in_channel`; a wrong ID is a field error; every change is in `admin_audit` with previous and new values |
| 5F.5 | Global switches, Jira site address, AI re-analysis, holidays (members built with it as 5G.4) | A switch turned off stops the next scheduled run at its first If |
| 5F.6 | Moved to 5G.5 (2026-12-19) | |
| 5F.8 | Quiet-failure alert (owner request 2026-12-20): `backend` tells an operations channel when the 09:00 briefing or the 14:00 check did not run or could not post on a business day | A missing run reaches the operations channel once; weekends, holidays and switches off stay quiet |
| 5F.7 | Later: picking from Slack lists, more than two owners, Jira-to-Slack user mapping | Decided separately; changes the 5D and 5E workflows |

**Verification**

| Check | Result |
| --- | --- |
| Plan | Done 2026-12-18 (this section). |
| 5F.2 migration 0007 | Checked locally 2026-12-19 on PostgreSQL 16 after 0001 to 0006, and again after the member revision (5G.1): `opsflow_backend` reads and updates `opsflow_member` and adds `admin_audit` rows, writes `alert_route` and `alert_setting`; `permission denied` for updating or deleting `admin_audit`, reading `mail_message` and `ai_issue_insight`, and deleting `alert_sent`; a malformed login and an unknown role are refused by checks; the four roles `admin`, `operator`, `engineer`, `viewer` are accepted; deleting from `opsflow_member` is refused. Not applied on the pilot. |
| 5F.2 admin API Code nodes | Checked locally with Node 2026-12-19 (again after 5G.1, reading `X-OpsFlow-User`): admin, engineer and viewer allowed with their role and the right `can_intake` and `can_write`; unregistered, disabled, missing and malformed logins refused. Not built in n8n. |
| 5F.2 `admin-web` nginx (before 5G.1, separate server on 8081) | Checked locally 2026-12-19 with the template and a stand-in for n8n: `401` without sign-in or with a wrong password; page `200`; `/me` reaches the webhook path with the key and the signed-in user, and a user header sent by the client is replaced; `POST` `403`; `/rest/login` and the intake API `404`; CSP and `Cache-Control: no-store` present. The pilot's `nginx:stable-alpine` image is not tested. |
| 5F.2 one entry (5G.1) | Checked locally 2026-12-19 with the merged `frontend` template, nginx 1.24 and a stand-in for n8n: `/`, `/admin/` and `/api/backend/v1/me` `401` without sign-in; one sign-in opens `/`, `/admin/` and the admin assets (`200`) and the intake assets still load; `/admin` redirects to `/admin/` with a relative address; the intake APIs and the admin API receive the signed-in user in `X-OpsFlow-User` with their own key, and a client header is replaced; `/admin/index.html`, `/admin/x` and `/rest/login` `404`; the admin page's **접수 웹** link opens the intake web without a second sign-in (Chromium). |
| 5F.2 on the pilot | Done 2026-12-19 ([guide steps 5F.2.1 to 5F.2.9](phases/phase-5f.md)): migration 0007, the two admin credentials, `opsflow-admin-api` `v1.0.2`, one shared team account in the sign-in file with an `admin` row in `opsflow_member`, the OpsFlow sign-in page; the browser sign-in, both pages and sign-out checked. The curl checks of 5F.2.8 were run on the earlier Basic version only. |
| 5F.3 overview Code nodes | Checked locally with Node 2026-12-19 on synthetic data: a viewer is allowed; customers come out as without a channel, not in Jira (a route whose option was removed), off and connected (with *briefed today*), in that order; runs are told apart as briefing or check, with failed and unmapped customers listed; when Jira fails the routes from the database still show with the Jira error; unregistered, disabled and missing logins are refused. Not built in n8n. |
| 5F.3 overview query | Checked locally 2026-12-19 on PostgreSQL 16 after 0001 to 0007, run as `opsflow_backend`: one row with member, settings, routes, last ten runs, customers briefed today and the last thirty change records; the member is empty for an unknown login. |
| 5F.3 nginx and screen | Checked locally 2026-12-19 with the `frontend` template, nginx 1.24 and a stand-in for n8n: `/api/backend/v1/overview` `401` without sign-in, `200` with it, a client user header replaced, `POST` `403`; the screen shows the four cards with no console errors (Chromium). |
| backend container `backend` | Checked locally 2026-12-20: `npm test` 13 of 13 passed (six unit tests of the rules; integration on PostgreSQL 16 with migrations 0001 to 0008 as `opsflow_backend`, a stand-in Slack and Jira: key and member checks, overview with Jira failure, routes, settings, request format `413`/`415`, no token in the log); the Docker image ran as `node` with `healthz` `200`; with `nginx:stable-alpine` and the `frontend` template on one Docker network: `401` without sign-in, `403` for an unregistered login, `200` as `admin`, a client user header ignored, overview `200`, holiday add and delete `200`, `GET` on settings `403`, `/me` `200` again after `backend` restarted; Chromium sign-in, settings page and holiday add and delete. |
| 5F.3 on the pilot | Done 2026-12-20 14:30–14:37 KST by the owner (guide steps 5F.3.1 to 5F.3.5): eight `.env` keys present once each, migration 0008, `backend` `healthz` ok, through nginx sign-in `200`, `/me` `200`, `/overview` `200` with no Jira error, settings without the request header `403`; the n8n workflow `opsflow-admin-api` unpublished (old webhook `404`); the page reads correctly. |
| 5F.4 route API | Checked locally 2026-12-19: the three Code files and the generated SQL ran on PostgreSQL 16 as `opsflow_backend` for fourteen cases (viewer and unregistered refused; channel name, wrong member ID and the same main and backup person rejected per field; create; update with quotes and `$$` in the name; test sent; test to a channel without the bot gives `not_in_channel`; disconnect without a reason rejected; disconnect; second disconnect rejected; a channel change needs a reason, an owner change does not); each save, disconnect and test left one `admin_audit` row with previous and new values. Not built in n8n. |
| 5F.4 nginx and panel | Checked locally 2026-12-19 with nginx 1.24 and a stand-in for n8n: `/api/backend/v1/route` `GET` `403`, `POST` without `X-OpsFlow-Request` `403`, a form body `415`, over 8 KB `413`, without sign-in `401`, the client user header replaced; in Chromium the panel connected, tested and saved B고객사 through nginx, refused a channel name per field, required a reason to disconnect, and showed no edit buttons to a viewer. |
| 5F.4 in use | Not tried on the pilot. On the operations VM (2026-12-20 to 12-22) customers are connected and their briefings are posted. |
| 5F.5 backend | Checked locally 2026-12-20: migration 0008 on PostgreSQL 16 after 0001 to 0007, and the Code file and its SQL as `opsflow_backend` for 24 cases (switches, Jira address, AI reset, holidays, members, refusals by role, the last admin kept); each change left one `admin_audit` row with previous and new values; `ai_issue_insight` still not readable. Not built in n8n. |
| 5F.5 screen | Checked locally 2026-12-20 in Chromium with the mock responses: switches, Jira address and AI reset (admin only), holiday add and delete (admin and operator), member add and change with the last-admin refusal; no switch buttons or members for an operator, no holiday form for a viewer; no page errors. |
| 5F.5 in use | On the operations VM since 2026-12-20, with the 2026-12-20 changes below; holidays registered by the owner (2026-12-22); n8n step 5D.13 applied 2026-12-22. |
| 2026-12-20 changes | Owner decisions, checked locally: AI judges every open issue each morning (n8n Code harness: unchanged issues are selected again, yesterday's judgement unused, limit 60); AI reset removed (migration 0010); global switches cannot be turned off (API refuses, page shows *기본 적용*); per-customer switch for special cases; run list removed from the page (admin manual *Look at run history*); top-left page name not a link, gear not highlighted, account button name only; 5F.8 optional and off. `backend` tests 19 of 19 on PostgreSQL 16; page checked in Chromium at desktop and phone width. |
| Guide menus | Owner request 2026-12-20, checked locally with `nginx:stable-alpine`: `/help/` behind the sign-in shows the Korean part of the user and admin manuals; top bar no longer shifts on the long settings page ([guide step 5F.5.2](phases/phase-5f.md)). On the operations VM since 2026-12-20. |
| Top bar flicker, guide titles | Owner request 2026-12-20, checked locally with `nginx:stable-alpine`: the top menu is static markup in each page and the account name is cached, so moving between pages shows 0 frames without the menu; the manuals use task titles instead of R/U codes and the guide page adds a table of contents. On the operations VM since 2026-12-20 (step 5F.5.3). |
| Slack names next to IDs | Owner request 2026-12-20, reverses the 2026-12-19 choice of IDs only. `backend` adds `GET /v1/slack-names` (Slack `users.info`, `conversations.info`, 10-minute cache) and the settings page shows `이름(ID)`. Needs the Slack scopes `users:read`, `channels:read`, `groups:read`. Checked locally with a fake Slack server and `nginx:stable-alpine`; on the operations VM since 2026-12-20; the names shown there are not yet recorded (step 5F.5.4). |
| 5F.8 quiet-failure alert | Checked locally 2026-12-20: five unit tests of the rules and one integration test as `opsflow_backend` with migrations 0001 to 0009, on PostgreSQL 16 and on `postgres:17` (17.12, the pilot's image tag); `npm test` 19 of 19. Off on the operations VM (no operations channel set; [guide step 5F.8.1](phases/phase-5f.md)). |
| 5F.7 | Not built. |
| Real customer data | Falls under PR-04; the approval is not recorded in this repository (2026-12-22). |

**Exit:** with synthetic data, every setting that operators changed with `psql` can be changed from the admin page by the right role only, each change is recorded with who and why, and the alert workflows pick up the change on their next run.

## Phase 5G: sign-in and members

Added 2026-12-19 at the owner's request: OpsFlow as a whole, not only the admin page, gets one sign-in and one member list. Requirements MB-01 to MB-06 in [6. Sign-in and members](requirements.md#6-sign-in-and-members). Step 5G.1 is written into the [Phase 5F guide](phases/phase-5f.md) (stage 5F.2) and checked locally; the later steps get their own guide `phases/phase-5g.md` when they are built.

**Why:** the intake web has no sign-in: anyone with the SSH forward can register an issue, and because Jira's reporter is the service account `opsflow-bot`, nobody can tell who registered it. The admin page planned its own sign-in on another port, so people would have signed in twice and been kept in two lists.

**Design**

- **One member list:** `opsflow_member` (migration 0007) replaces the planned `admin_user`. Roles: `admin` (everything, members included), `operator` (customer settings and intake), `engineer` (intake; admin page read only), `viewer` (admin page read only; no intake).
- **One entry and one sign-in:** the `frontend` nginx serves the intake web at `/` and the admin page at `/admin/` behind one sign-in (the OpsFlow sign-in page `/login/` with a session cookie, checked by nginx), and passes the signed-in user to every API in `X-OpsFlow-User`, always overwriting a header sent by the browser. The two APIs keep separate webhook keys.
- **Checked on every request:** each API reads the member's role and `enabled` in `opsflow_member`; an unknown or disabled member gets `403` even after a successful sign-in.
- **Sign-in method (2026-12-19, owner request):** an OpsFlow sign-in page in the intake web's look replaces the browser's Basic authentication box. Accounts are kept on the VM (`frontend/auth/users`, PBKDF2 hashes, managed with `deploy/nginx/opsflow-passwd.py`); the member screen manages roles only. The owner plans one shared team account and access limited to the company network; the change record then shows the shared login. Company single sign-on stays possible later (5G.5).

**Steps**

| Step | Scope | Exit check |
| --- | --- | --- |
| 5G.1 | `opsflow_member` with four roles; admin page at `/admin/` of `frontend`; requirements MB-01 to MB-06, AD-03 and AD-04 revised | Written and checked locally 2026-12-19 (see Phase 5F verification); goes to the pilot with stage 5F.2 |
| 5G.2 | The four intake APIs (draft, mail check, attach, submit) check the member and role; the intake web shows who is signed in | `401` without sign-in, `403` for a viewer or unknown login, an engineer registers a synthetic request |
| 5G.3 | Record who registered: `submitted_by` in `jira_submission_guard` and one line in the Jira description | A synthetic issue shows the registering member |
| 5G.4 | Member screen in the admin page: list, add, change role, turn off, reason; every change in `admin_audit` | The last admin cannot remove their own role or turn themselves off |
| 5G.5 | Single sign-on in front of `frontend` (was 5F.6) | A second engineer signs in without SSH and is named in the change record; closes the Phase 3 second-engineer check |

**Verification**

| Check | Result |
| --- | --- |
| 5G.1 | Checked locally 2026-12-19 (rows *5F.2 migration 0007*, *5F.2 admin API Code nodes* and *5F.2 one entry* above). On the operations VM since 2026-12-20. |
| 5G.4 | Written and checked locally 2026-12-20 with 5F.5 (rows *5F.5 backend* and *5F.5 screen* above). On the operations VM since 2026-12-20. |
| 5G.2, 5G.3, 5G.5 | Not built. |

## Phase 5H: JSM intake

Added 2026-12-20 at the owner's request: the helpdesk's JSM requests become a new intake route (second on the page, after mail). The engineer picks the request from the list of the JSM project's recent requests (last 30 days, up to 50; typing a key stays for older ones). OpsFlow reads the request on the same Jira site (summary, reporter and the description the customer first wrote; no comments since 2026-12-21), the usual AI draft and review follow, the internal issue links back to the request, and the files attached when the request was created are copied to it (2026-12-21; files added later with comments are not). A JSM key is registered once (PX-04, table `jsm_request`). OpsFlow never writes to JSM. Build steps in the [Phase 5H guide](phases/phase-5h.md).

| Step | Scope | Status |
| --- | --- | --- |
| 5H.1–5H.2 | Service account can browse the JSM project; channel option `OCI-HelpCenter (JSM)` | Service account access done 2026-12-21 (viewer role in the JSM project, no agent license); the channel option is not separately recorded |
| 5H.3 | Migration 0011, `backend` list and request, nginx routes, intake web route **OCI-HelpCenter (JSM)** | Checked locally (fake Jira, preview mode); on the operations VM the list loads and a request was registered (2026-12-21) |
| 5H.4 | Submit API codes, claim 2J and save 3J | Checked locally 2026-12-20 (incl. two sessions claiming the same key at once); not yet on the operations VM on 2026-12-21 (`jsm_request` empty), being applied |
| 5H.6 | JSM attachments, files added by hand for 메신저 and 유선 | Checked locally 2026-12-21 (25 API tests, preview mode); not yet confirmed on the operations VM |
| 5H.7 | Only the files attached when the JSM request was created (not files added with comments) | Checked locally 2026-12-21 (fake Jira, unit tests); not yet confirmed on the operations VM |
| 5H.5 | Test request end to end | Partly: registered on the operations VM; duplicate refusal waits for 5H.4. Real requests are under PR-04 |

## Phase 5I: similar issues and past fixes

Added 2026-12-21 at the owner's request: a new issue in the request space gets one Jira comment with similar issues at the same customer and at other customers, how each was solved (or how far an open one has got) and a link; when a linked open issue is resolved later, one follow-up comment passes on its cause and fix. Decisions with the owner on 2026-12-21: n8n with OCI Generative AI rather than Jira's own AI; open issues are compared too; a Jira comment on the new issue rather than Slack, because the suggestion belongs to that issue; pgvector in the existing PostgreSQL container on the operations VM (image swap), no managed database or search service; comments by `opsflow-bot` are left out of every AI input and record rule (SG-07). Requirements SG-01 to SG-09; build steps in the [Phase 5I guide](phases/phase-5i.md).

| Step | Scope | Status |
| --- | --- | --- |
| 5I.0 | Replace the proof-of-concept GenAI API key with `opsflow-genai-key` in `opsflow-genai-api-key` | Done 2026-12-21 ~21:00 KST: key `opsflow-genai-key` (keys `opsflow-key-1` to 2027-06-30 and `opsflow-key-2` to 2027-12-31, 23:59 KST), policy statements for the new key (chat and text embedding, by compartment OCID), n8n token swapped, AI draft works. Proof-of-concept key to be deactivated after the next morning briefing |
| 5I.1 | Embedding model in the region and the API key on the embedding API | Done 2026-12-21 ~21:04 KST: `embedText` with `cohere.embed-v4.0`, 1024 dimensions, called from n8n with the new API key (Bearer) in us-chicago-1; the console playground shows only Chat |
| 5I.2–5I.3 | Image `pgvector/pgvector:1.0.0-pg17-*` (same PostgreSQL 17.12), extension, migration 0012 | 5I.2 done 2026-12-21 ~21:06 KST on the operations VM: dump taken and listed (75 entries), server 17.12 on trixie, image `pgvector/pgvector:1.0.0-pg17-trixie`, `postgres` healthy after about 10 s, extension `vector` 1.0.0. Migration 0012: see the next row |
| 5I.3 | Migration 0012 on the operations VM; migration 0013 and the bot account ID | 0012 applied 2026-12-21 ~21:08 KST. `/rest/api/3/myself` answered 401 *scope does not match* with both Jira tokens, so the workflows no longer call it: 0013 stores the account ID and the card search uses relative JQL time (checked locally) |
| 5I.4–5I.5 | Card workflow and backfill | Done 2026-12-21 on the operations VM: 20 cards (10 resolved, 10 open), `failed` empty; a second run made no AI call (`saved: 0`). The owner chose to mask contacts before GenAI and to keep `openai.gpt-oss-120b` in OCI rather than an externally hosted model. Masking was widened after real output (links, registered customer and member names, names with a job title and a particle). English customer names (for example compartment names) can remain in cards |
| 5I.6–5I.7 | Suggestion workflow, comments off (dry run) | Built 2026-12-21 on the operations VM and run end to end: 5 new issues, 2 previews (`dry_run`), 3 `no_match`, recorded in `similar_issue_run`. After the first run the grade is now checked in code and progress comes only from the candidate's record. Borderline cases change between runs. No test with virtual issues yet |
| 5I.8 | Match check (8 of 10 right, at most one wrong) and publish | Both workflows published 2026-12-21 with comments off. The match check with known answers was not done: the owner chose to go straight to live comments (2026-12-22) |
| 5I.9 | Bot comments left out of `opsflow-followup-alert` and `opsflow-followup-checkpoint`, then comments on | Both workflows changed and published 2026-12-22; `opsflow-bot` is a member of the space. Comments turned on; first real comments 2026-12-24 |
| 5I.9 follow-up | Two similar issues registered minutes apart both ended `no_match`, because neither had a card yet (seen in operations 2026-12-24) | Fixed 2026-12-24: the suggestion workflow stores a provisional card for each new issue and compares new issues of the same run; failed suggestions are retried three times and a final failure is tagged `유사 이슈 확인 실패` in the next morning briefing. Applied on the operations VM; the two issues were handled again and each got a comment naming the other |
| 5I.9 interval | Suggestion workflow every 5 minutes instead of 10, so a new issue gets its comment sooner | Changed in the operations n8n and running every 5 minutes (2026-12-24); repository and documents updated to match |
| 5I.10 | Flow cards: work purpose and process (from engineer comments) on every card and new issue; pass only when target and purpose (or symptom) match, or the error code matches; error-code search added; first check picks 5 broadly, second check strict; reason shown as one sentence. Seen in operations 2026-12-25: a bucket backup request was shown a bucket creation and access issue | Decided 2026-12-25 (review doc, option B; comments off while cards are remade; no comment rather than a wrong one; keep the model for now). Built and checked locally with synthetic data. Operations VM 2026-12-25: comments off, 0014 applied, both workflows published, 56 of 57 cards remade, preview checked (the wrong case now gives no comment), comments back on |

## Phase 6: sync one approved Oracle tenancy

> **Out of OpsFlow scope (2026-12-20, owner decision).** SRFlow, a separate application and not OpsFlow, monitors Oracle SRs and syncs them into the Jira SR space. This section is kept as reference for that application; OpsFlow does not run it.

Run an independent scheduled Python/OCI SDK worker on the same VM with a dedicated read-only Oracle identity; Intake and n8n users do not need its credentials. Test `ListIncidents` and `GetIncident` independently, comparing metadata and permitted conversation activity against the console. Upsert the SR Jira record by tenancy plus SR number with its approved title, status, severity, update time and canonical reference. Do not infer closure from absence or a failed poll. Do not write back to Oracle, auto-link by similarity, mirror attachments or copy full conversations by default.

Verify timestamps against known events. Oracle author type alone does not distinguish an MSP engineer from the end customer. If conversation access is unavailable, keep metadata sync and use a manually supplied approved excerpt for follow-up testing. Engineers link the relevant issues in Jira after checking customer identity.

**Exit:** running the poll twice yields one SR record per source key; updates, failed polls, permission boundaries and optional Jira links behave as expected.

## Phase 7: approve a limited live pilot

Validate a single customer using approved data and access. Turn on rule-based reminders first, then have AI suggest next actor, action, source evidence and next check using only approved excerpts. AI proposes; engineers decide. No automatic customer/vendor reply, Oracle update, Jira closure, or cross-space status propagation. Keep independent pause controls for Jira creation, SR sync and notifications. The request pilot may proceed without SR if SR permissions are delayed.

**Operations VM (owner request 2026-12-20):** the move from the pilot VM to a new operations VM is written as the [Phase 7 guide](phases/phase-7.md): an OCI API Gateway limited to company IP ranges replaces SSH forwarding, requests go to a new Jira space, and several customers are connected from the settings page. Repository changes for the gateway: `frontend` listens on `OPSFLOW_WEB_BIND`, trusts `X-Forwarded-For` only from `OPSFLOW_TRUSTED_PROXY`, and marks the sign-in cookie `Secure` with `OPSFLOW_COOKIE_SECURE=on`; checked locally with `nginx:stable-alpine` (Secure cookie, per-address sign-in limit, forwarded address in the access log). Run on OCI on 2026-12-20 and 12-21: OpsFlow is reached through the gateway and registers requests into the new space; the team started using it on 2026-12-21, and on 2026-12-22 the owner confirmed that the build is complete. Several customers are connected (owner decision 2026-12-20), which goes beyond the single customer planned above. The 09:00 briefing of 2026-12-22 arrived from this VM. Real customer data is covered by PR-04; the approval is not recorded in this repository. JSM intake is in use (Phase 5H).

## Phase 8: expand after the pilot

Add configuration for more customers in the same spaces and review visibility before enabling each one. Add JSM as a *source only* with origin-ID deduplication; the existing help desk stays customer-facing. Consider approved anonymized case matching only as a separately scoped extension.

References: [OCI NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm), [n8n Form](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.form/), [n8n execution settings](https://docs.n8n.io/hosting/configuration/environment-variables/executions/), [OCI Responses API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/responses-api.htm), [Jira create API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira search reconciliation](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/), [Oracle Support IAM](https://docs.oracle.com/en-us/iaas/Content/GSG/support/policy-reference.htm).

## 한국어

고객 요청과 실제 고객 응대는 *내부 Jira 요청 스페이스*에 기록합니다. Oracle SR은 승인된 테넌시에서 읽어 *별도 내부 Jira SR 스페이스*에 동기화합니다. 둘 다 자체적으로 관리하고 관련 건만 Jira에서 연결합니다. 연결했다고 해서 양쪽 상태나 후속 기한이 같이 바뀌지는 않습니다.

**현재 단계(2026-12-22):** 운영 중입니다. 소유자가 운영 환경 구축이 완료됐다고 확인했습니다. 미검증, 보류, 미구축으로 적은 항목은 기록 그대로입니다. 이 문서는 검증 기록이라 각 항목의 이름, 장소, 단계 번호는 기록한 날짜 기준입니다. 새로 구축할 때는 [Phase별 가이드](phases/README.md#신규-구축-순서)를 따르고, Phase별 현재 상태는 [Phase 목록](phases/README.md#phase-목록)에서 봅니다.

**신규 구축 확인(2026-12-22):** 저장소로 띄운 빈 컨테이너(pgvector가 있는 PostgreSQL 17, n8n 3.4.4, `backend`, `frontend`)에서 가이드의 셸 단계를 순서대로 실행했습니다. Phase 2의 2.1, 2.2, 2.6, 2.7(테이블 17개), 4.1, 5F.2.1~5F.3.4, 5H.3, 5I.2, 5I.3, 7.2와 5D.2, 5E.5의 쿼리입니다. 모두 예상한 결과가 나왔습니다. 2.6 뒤에 만든 덤프는 `opsflow_backend` 계정이 있는 곳에서만 복원됩니다. Jira와 Slack 값은 가상이라 `"jira_error":""`는 보지 못했습니다. 워크플로 8개는 n8n에 붙여 넣어 가짜 서버로 실행했습니다(Phase 3 참고). 실행하지 않은 것: OCI, Jira, Slack 화면 단계.

이 문서는 순서, 완료 기준, 검증 결과를 기록합니다. Phase별 단계 구성(화면, 필드, 붙여 넣을 내용, 성공 시 결과)은 [Phase별 가이드](phases/README.md#한국어)에 있습니다.

### Phase 0–2: 완료된 기반 유지

요청 접수 워크플로를 만들기 전에 완료한 작업입니다. 첫 VM(파일럿)의 기록이며, 운영 VM은 [Phase 7](phases/phase-7.md#한국어)에서 따로 구축했습니다.

#### Phase 0: 저장소와 사전 점검

- **완료:** 저장소 초기 구조를 만들고, 한 고객사 파일럿의 범위와 공개 저장소 보안 기준을 정리했습니다. OCI 리전·용량, 사설 네트워크, Jira Cloud, GenAI, DB 백업·복구의 사전 점검 항목도 문서화했습니다.
- **확인 범위:** 설계와 사전 점검 기준을 정한 단계입니다. 운영 리소스 배포, 연동 동작 시험, 실제 고객 데이터 처리 승인을 뜻하지 않습니다. [Phase 0 사전 점검](phase-0-preflight.md#한국어)을 참고하세요.
- **추가(2026-12-15), 일부 검증:** 모든 PR에 자동 민감 정보 검사를 넣었습니다([가이드 0.8–0.11](phases/phase-0.md#08-pr에서-검사가-도는지-확인)). 같은 날 로컬 실행 결과, Gitleaks와 일반 규칙은 현재 파일과 모든 브랜치의 모든 커밋에서 찾은 것이 없고, GitHub Actions 첫 실행도 통과했습니다. 환경 전용 단어를 따로 수동 검사한 결과 Phase 5B 가이드의 예전 커밋에서 실제 Jira 스페이스 키 하나를 찾았습니다. 파일에서 지우는 작업은 별도 PR이며, 예전 커밋은 소유자가 기록 재작성을 결정하지 않는 한 공개된 채로 남습니다. 환경 전용 단어는 저장소가 아니라 프로젝트의 비공개 지침으로 PR마다 검사합니다. 미설정: 머지 규칙 세트.

#### Phase 1: OCI 사설 VM과 접속 경로

- **완료:** 사설 OCI Compute VM에 파일럿 환경을 준비하고, 승인된 Bastion·SSH 경로로 운영자 접속을 확인했습니다. n8n 편집기는 서비스 포트를 공개하지 않고 로컬 포트 포워딩으로 접속했습니다.
- **확인 범위:** 파일럿 운영자의 접속만 확인했습니다. 두 번째 엔지니어의 접근과 외부 연동 경로 승인은 Phase 3에서 확인합니다.

#### Phase 2: n8n·PostgreSQL 구성과 복원 시험

- **완료:** 사설 VM에서 Docker Compose로 n8n·PostgreSQL을 띄우고, n8n과 OpsFlow의 DB를 분리했습니다. 원본 n8n Owner 계정도 만들었습니다.
- **검증:** 같은 VM의 별도 Compose 프로젝트에 DB 덤프와 n8n 데이터를 복원했습니다. 원본과 복원본의 응답 상태를 확인하고, 복원본에서 기존 Owner 계정으로 로그인했습니다. [복원 절차](phase-2-restore-drill.md#한국어)와 [검증 기록](https://github.com/haksuperman/opsflow-repo/commit/905fe4b7)을 참고하세요.
- **이 시험에서 미검증:** 다른 호스트에서의 재해 복구와 실제 연동 인증 정보의 복호화·재사용. 접수와 Jira 테스트 등록 결과는 이후 Phase 4와 5A에 기록합니다.

### Phase 3: OCI 관리 테넌시 사전 준비

1. 사내 운영 문서로 원본 Compose 프로젝트와 접속 대상을 확인합니다. 복원 테스트 환경을 본 작업에 쓰거나 원본을 재초기화하지 않습니다.
2. 두 번째 엔지니어도 Owner 계정 공유 없이 승인된 사설 경로로 폼을 쓸 수 있는지 확인합니다. 편집기·폼·DB는 공개하지 않으며 외부 연동은 승인된 경로와 리전만 사용합니다.
3. 요청·SR용 Jira 테스트 스페이스 두 개와 내부 알림 테스트 목적지를 준비합니다. 이슈 유형·필수 필드·고객사 필드·알림/열람 범위·양방향 링크를 확인합니다. n8n 운영 DB와 OpsFlow 업무 DB의 역할 및 접속 정보를 분리합니다.
4. 가상 텍스트로 성공·강제 실패·승인 대기를 시험해 실행 기록과 DB·백업에 무엇이 남는지 확인합니다. 실제 고객 데이터는 처리 리전·저장·보존·권한이 승인된 뒤에만 사용합니다.

**Jira 서비스 계정 (완료, 2026-12-19 검증):** 모든 Jira 호출을 한 사람의 API 토큰에서 Atlassian 서비스 계정 `opsflow-bot`으로 옮겨, 연동이 특정 사람의 재직 여부에 묶이지 않게 했습니다. 이 계정은 Jira **User** 역할, 요청 테스트 스페이스의 구성원 역할, 기본 사용자 그룹을 통한 *사용자와 그룹 찾아보기* 권한을 가집니다. 범위 지정 토큰 두 개(`opsflow-jira-bot-work`, `opsflow-jira-bot-group-read`)가 Publish된 워크플로 6개의 개인 토큰을 대체했고, 기존 자격 증명·개인 토큰·Publish되지 않은 초기 실험 워크플로는 정리했습니다. 가상 데이터로 담당자 그룹 조회, 이슈 생성, 첨부 업로드를 확인했고 보고자와 첨부 올린 사람은 `opsflow-bot`입니다. 토큰은 2027-06-30에 만료되므로 그 전에 교체해야 합니다([가이드 3.7·3.8·3.11](phases/phase-3.md#37-서비스-계정과-api-토큰-만들기)).

**붙여 넣기용 워크플로 (일부 검증, 2026-12-22):** `workflows/setup.html`이 워크플로 8개에 회사 값을 채웁니다. `deploy/prepare-pilot.sh`로 띄운 빈 n8n 3.4.4와 PostgreSQL 17에서, 브라우저로 이 화면에서 복사해 8개를 모두 붙여 넣었습니다. 자격 증명은 이름으로 연결됐고, 노드 경고 없이 모두 Publish됐습니다. 가짜 Jira·GenAI·Slack 서버를 상대로 초안, 등록(200, 400, 같은 접수 ID·메일·JSM 요청의 409), 메일 확인, 첨부(200, 400, 403) API와 예약 워크플로별 수동 실행 한 번이 기대한 결과를 냈습니다. AI를 켠 상태로 확인했고 브리핑은 끈 상태도 확인했습니다. 미검증: 실제 서비스, 예약 시각의 자동 시작, Jira 메일 필드. `Code - 초안 파싱`은 원본 노드 코드가 기록된 적이 없어 재구성한 것입니다.

**완료 기준:** 원본 파일럿과 테스트 대상이 식별되고 사설 접근이 확인됩니다. GenAI·SR 승인을 기다리는 동안 가상 입력으로 다음 단계를 진행할 수 있습니다.

### Phase 4: 붙여넣기 → 분석 → 수정 가능한 미리보기

- 엔지니어가 접수 경로를 고르고 메일·메신저의 필요한 텍스트나 통화 메모를 붙여넣습니다. 메일함 자동 수집·전달 및 고객용 JSM 쓰기는 하지 않습니다.
- OCI GenAI의 채팅 완성 요청 한 번으로 제목, 원문에 명시된 고객사·고객담당자, 내용에 맞는 요약 불릿을 최대 네 개 제안합니다. 고정된 증상·요청사항을 강제하지 않습니다. 내부 운영 메모 문체로 요약하고, 확인되지 않은 원인·영향·날짜·담당자는 추측하지 않습니다.
- Jira 생성 메타데이터를 검토 전에 조회해 고객사·발생 경로 드롭다운을 구성합니다. 담당자는 값을 확인하고 AI가 제안한 불릿을 항목별로 수정합니다. 확인되지 않은 값은 추정하지 않으며, 두 번째 폼을 제출하기 전에는 Jira에 쓰지 않습니다.
- 한국어 가상 입력 15~20건으로 채널별 입력, 근거 누락, 모호한 고객사, 모델 오류와 수정률을 확인합니다. 실제 데이터는 처리 리전·보존·실행 기록·백업·접근 권한 검토 후에만 사용합니다.

**검증 결과:** 가상 요청으로 가변 불릿을 사용하는 최종 흐름에서 검토 후 테스트 Jira 등록을 확인했습니다. 다양한 사례의 정확도와 비정상 입력 검증은 남았습니다.

### Phase 5A: 승인한 건만 테스트 Jira에 등록

**가상 데이터로 확인한 내용**

1. 검토 폼을 제출하면 테스트 Jira에 등록되고, 검토자가 수정한 제목이 반영됩니다. 고객사·발생 경로는 Jira 생성 메타데이터에서 실제 선택지를 찾아 연결합니다. 고객담당자는 원문 근거를 AI가 추출하고 사람이 확인합니다. 요청접수채널은 고객 요청일 때만 첫 폼의 선택을 매핑하고, 선제 안내에는 비울 수 있습니다. 시작일은 첫 폼 제출일(업무 시간대)을 기본값으로 채우되 실제 시작일로 수정할 수 있습니다.
2. 설명 상단에는 검토한 항목을 각각 불릿으로 넣고, 아래에는 붙여넣은 원문과 줄바꿈을 따로 보존합니다. 2026-12-24부터 코드는 원문을 코드 블록 대신 구분선 아래 일반 본문으로 넣고 탭으로 나뉜 줄을 표로 바꿉니다. 가상 원문을 Atlassian 문서 스키마로 로컬 확인했고, 2026-12-24 운영자가 운영 n8n에 Publish했습니다. Jira에 등록된 모습은 확인 전입니다([5A.5c](phases/phase-5a.md#5a5c-원문을-구분선-아래에-표시)). 메일의 표·사진을 자동으로 제자리에 넣는 것과 원본 서식은 보류합니다.
3. Jira POST 전에 PostgreSQL에서 접수 ID를 선점합니다. 기존 ID에서 Jira 미호출, 새 ID에서 등록, 성공 시 이슈 키 저장과 성공 상태를 확인했습니다. 같은 접수 ID는 설명이 아니라 Jira의 별도 대조 필드에도 저장합니다. 부 담당자는 선택입니다.

**n8n 폼을 대신하는 접수 웹 (2026-12-13, 가상 데이터)**

| 확인 항목 | 결과 |
| --- | --- |
| VM에서 초안·등록 Webhook 직접 호출 | 확인: 초안 API가 제목, 불릿, 고객사·발생 경로 선택지, KST 시작일을 반환함. 등록 API는 잘못된 요청에 400과 필드별 오류, 정상 요청에 200과 테스트 이슈 1건, 같은 접수 ID 재전송에 409를 반환하고 이슈를 추가로 만들지 않음 |
| Webhook 헤더 인증 | 확인: 헤더가 없으면 403, 있으면 200 |
| nginx 경로와 노출 범위 | 확인: 페이지와 정적 파일은 200, 편집기·`/rest`·테스트 Webhook 경로는 404, 서비스는 `127.0.0.1:8080`에서만 수신 |
| SSH 포워딩을 거친 브라우저 등록 | 확인: 고객 요청 1건이 테스트 이슈 1건으로 생성됨 |
| 다른 접수 경로, OCI 공지, 고객사 미명시, 요약 항목 편집 규칙, 여러 줄 긴 원문, 등록 버튼 연타 | 운영자가 브라우저에서 육안으로 통과를 확인함. 건별 증거는 기록하지 않음 |
| Jira에 없는 고객사 값으로 등록 | 일부 확인: HTTP 500 반환. 이슈와 접수 ID 선점이 생기지 않는 것은 노드 순서(선택지 대조가 선점보다 먼저)에 따른 것이며 따로 확인하지 않음 |
| 모델 오류·시간 초과, 두 번째 엔지니어 접근 | 미검증 |

**담당자, 고객담당자, 시작일 (2026-12-14, 가상 데이터)**

| 확인 항목 | 결과 |
| --- | --- |
| 담당자 드롭다운 | 확인: 초안 API가 별도의 읽기 전용 범위 지정 자격 증명으로 팀 Jira 그룹의 활성 멤버만 보여 줌. [Jira 자격 증명](../workflows/README.md#jira-자격-증명) 참고 |
| 등록 시 담당자 배정 | 확인: 고른 팀원이 Jira 담당자로 들어가고 보고자는 바뀌지 않음. 등록 API는 그룹을 다시 조회하고, 활성 멤버가 아니면 400 필드 오류로 거부함 |
| 「미배정」으로 등록 | 미검증 (확인 생략) |
| 고객담당자 | 가상 메일 1건에서 확인: 인사말의 이름이 아니라 자기소개한 발신자를 고름 |
| 원문에서 시작일 추출 | 확인: 날짜가 있는 메일은 채워지고, 날짜가 없는 원문은 비어 있음 |

**접수 웹의 다음 과제:** 고객사·발생 경로 값이 Jira와 맞지 않을 때 500 대신 400을 돌려줘서, 화면이 결과 불명확이 아니라 필드 오류로 보여 주게 합니다. 사용자가 늘기 전에 팀 접근 방식(예: 내부 로드밸런서 + SSO)을 설계합니다. 파일럿은 SSH 포워딩을 유지합니다. 생성 결과 미확정 시 복구는 아래와 같이 보류 상태입니다.

**남은 검증:** 서로 다른 입력 유형의 최종 불릿 결과, 동시 선점, Jira는 생성했을 수 있는데 키를 저장하지 못한 상황을 시험합니다. 새 n8n 실행 번호로 접수 ID를 다시 만들지 말고, 기존 ID를 가진 경로에서만 복구합니다. 대조 필드의 값이 정확히 일치하는 Jira 이슈를 찾으면 기존 DB행에 그 키를 연결합니다. raw POST 자동 재시도는 끈 채로 두고, JQL에서 한 번 찾지 못했다고 생성되지 않았다고 판단하지 않습니다. 별도 제출된 유사 건은 다른 접수 ID라 자동으로 합치지 않습니다.

**완료 기준:** 승인된 동일 접수는 테스트 Jira에 한 건만 생성되며, 미승인·이미 처리된 접수·결과가 미확정인 건은 추가 쓰기를 하지 않습니다.

### Phase 5B: 두 후속 관리 기준을 가상 데이터로 검증

고객 응대 기한과 SR의 다음 조치 기한을 별도로 계산합니다. 약속한 기한을 우선하며, 필요 시 초기 기본값으로 7일을 적용합니다. Oracle이 오늘 답변했더라도 고객에게 답한 지 오래됐다면 고객 응대만 알립니다. 반대로 고객 안내는 했지만 벤더 약속이 지났다면 SR 쪽만 알립니다. 둘 다 늦으면 연결된 건에 한해 알림 하나에 조치 두 개를 표시하고 둘 다 정상이면 보내지 않습니다. 연결되지 않은 건도 추적합니다.

**진행 순서 (2026-12-14):** 소유자 요청으로 이 단계를 Phase 6보다 먼저 진행하고, 요청 쪽부터 시작합니다. SR 쪽 기한과 연결 건 묶음 알림은 SR Jira 스페이스가 생긴 뒤 진행합니다. 상태: 요청 쪽 운영 중. SR 쪽은 SRFlow로 옮김(2026-12-20).

**요청 쪽 결정 (2026-12-14)**

- **규칙:** 담당자가 없는 미완료 요청, 3영업일(주말과 등록한 휴일 제외, 2026-12-22) 동안 Jira 업데이트가 없는 미완료 요청. 다음 확인일은 평소 쓰지 않아 확인일 경과 규칙은 두지 않습니다. 2영업일 단계도 검토했지만 뺐습니다.
- **아침 브리핑:** 평일 실행마다 조건에 걸린 이슈 전체를 다시 보냅니다(소유자 결정, 2026-12-14). 재발송 방지는 뺐습니다.
- **전송:** 전용 Slack 앱 `OpsFlow`가 `chat:write` 봇 토큰으로 보냅니다. 실행마다 고객사별 내부 채널(채널 ID로 찾음)에 메시지를 최대 하나 보내고, 구역마다 최대 10건을 적습니다. 공통 채널은 두지 않습니다. 경로가 없는 고객사, 봇이 없는 채널, 전송 실패는 DB와 n8n 실행 기록에만 남깁니다.
- **저장:** 비공개 OpsFlow DB의 테이블([마이그레이션](../db/migrations/0001_followup_alert.sql), [0002](../db/migrations/0002_followup_alert_history.sql)): `alert_setting`(켜기 스위치, 링크용 Jira 사이트), `alert_route`(고객사 옵션 ID와 채널 ID), `alert_sent`(실행별 발송 이력), `alert_run`(실행별 건수), `alert_holiday`.
- **워크플로 `opsflow-followup-alert`:** `Postgres - 알림 설정 읽기` → `Jira - 후보 검색`(`POST /rest/api/3/search/jql`, 페이지 처리) → `Code - 알림 대상 계산` → `Slack - 알림 전송` → 발송·실행 기록 저장. 예약: 평일 오전 9시(KST).
- **마지막 업데이트:** Jira의 `updated` 값입니다. n8n이 Jira에 쓰는 것이 접수 등록뿐이고 알림은 Slack에만 쓰는 동안 유효합니다(FU-11). Jira 호출은 Atlassian 서비스 계정 `opsflow-bot`으로 `https://api.atlassian.com/ex/jira/<cloud ID>/...`를 통해 합니다(2026-12-19부터. 그 전에는 한 사람의 API 토큰).
- **파일럿 구성:** 데이터는 가상이지만 구성은 운영과 같게 만듭니다. 가상 고객사 A고객사 한 곳만 경로를 등록하고, B고객사는 경로 없음 처리를 확인하는 데 씁니다.

**구성 가이드:** [Phase 5B 단계별 가이드](phases/phase-5b.md#한국어)

**고객사 추가 절차:** 고객사 내부 채널에 `OpsFlow` 앱을 초대하고, 채널 정보에서 채널 ID를 복사합니다. Jira 편집 메타데이터(`/rest/api/3/issue/<키>/editmeta`의 `고객사` 필드)에서 옵션 ID를 찾은 뒤, 값이 셸 기록에 남지 않게 `psql -n`과 `\prompt`로 `alert_route`에 한 줄을 추가합니다.

**검증 기록 (2026-12-14, 가상 데이터)**

| 확인 항목 | 결과 |
| --- | --- |
| 두 규칙의 Jira JQL | 확인: 담당자 없는 미완료 21건, 3일(달력 기준) 업데이트 없음 10건. 영업일 계산은 n8n에서 합니다. |
| OpsFlow DB 알림 테이블 생성 | 운영자가 확인함 |
| `alert_route`에서 읽은 채널로 Slack 봇 전송 | 확인: 경로를 등록한 채널에 메시지 1건 도착, n8n 꼬리말 끔 |
| Code 노드의 영업일 계산·고객사별 묶음 | n8n에서 확인: A고객사 항목 1개(20건), 경로 없는 B고객사 9건. 12/9(수) 업데이트는 12/14(월)에 3영업일 |
| 범위 지정 토큰으로 `Jira - 후보 검색` | 확인: 첫 호출은 401 "scope does not match", 이후 통과. 통과한 자격 증명은 아직 기록하지 않음 |
| 알림 전송, `alert_sent`·`alert_run` 기록 | 확인: 1회차 메시지 1건(후보 23, 기록 20, 경로 없음 9, 실패 0), 2회차는 전송 없이 `sent 0` 기록(아침 브리핑으로 바꾸기 전) |
| 아침 브리핑: 매 실행 다시 전송, `alert_sent` 이력 | 일부 확인: 수동 실행으로 `[OpsFlow] A고객사 미처리 이슈 브리핑 · 2026-12-15(화) 00:10 KST`가 형식대로 도착. 다음 실행의 반복 전송은 아직 확인하지 않음 |
| 켜기 스위치와 Publish | 확인: `enabled = true`로 `If - 알림 켜짐`을 통과해 전체 실행이 성공했고, 평일 9시 예약으로 Publish함 |
| 첫 예약 실행(2026-12-15 09:00 KST) | 운영자 확인: 09시에 등록된 Slack 채널로 브리핑 도착 |
| 100건 초과 | 미검증 |
| 공휴일 | 2026-12-22 소유자가 성탄절과 신정을 등록(그전에는 주말만 뺌). 단계 실행에서 등록한 날이 영업일 계산에서 빠진 것을 확인. 휴일 당일 실행은 미검증 |

결정 대기: 접수 시작일은 날짜만 기록합니다(고객이 연락했거나 우리가 먼저 연락한 날). 고객 응대 기한을 일 단위가 아니라 시간 단위로 계산해야 한다면, 이 단계 전에 첫 연락 일시를 담을 별도 필드가 필요합니다.

**완료 기준:** 위 네 조합, 미연결 건, 기한 전 대기와 재실행 시 중복 방지를 테스트합니다. Oracle API 연결은 선행 조건이 아닙니다.

### Phase 5C: 메일 파일에서 첫 메일만 등록

**상태 (2026-12-22):** 메일 파일, 중복·회신 확인, 첨부는 운영 VM에서 운영 중이고 나머지는 미구축입니다. 앞선 기록: 소유자가 2026-12-15에 요청했고, 2026-12-16에 접수 웹에서 끌어다 놓은 `.eml`·`.msg`의 제목·본문·첨부를 읽는 것부터 하기로 했으며, 2026-12-17에 기존 접수 중복 방지 위에 놓은 메일이 이미 등록됐는지, 첫 메일이 맞는지 확인하기로 했습니다. 2026-12-18에 중복 확인, 회신 경고, 첨부 업로드를 파일럿에 올려 실제 메일로 써 봤고(아래 기록), 소유자 요청으로 원본 메일 파일은 더 이상 올리지 않습니다. 2026-12-19에 서비스 계정 `opsflow-bot`으로 첨부 업로드를 다시 확인했고, 화면 변경 두 가지(인용 안내, 업로드 상태 표시)는 로컬에서 확인했습니다. 나머지를 Phase 6과 어떤 순서로 할지는 아직 정하지 않았습니다. 요구사항 ML-01~10, 설계는 [MVP 설계 2A](mvp-design.md#2a-메일-파일-접수-설계-미구축), 구축 가이드 초안은 [Phase 5C](phases/phase-5c.md#한국어)에 있습니다.

회사 메일은 Gmail이나 Microsoft 365가 아닌 자체 그룹웨어 서버라서, 메일함을 연결하지 않고 엔지니어가 접수 웹에 메일 파일을 끌어다 놓는 방식으로 설계했습니다. 서버가 IMAP을 제공하고 OCI에서 접속이 허용되면 나중에 IMAP 기반 목록 화면도 가능하지만, 둘 다 확인하지 않았습니다.

**검증 기록 (2026-12-15, 운영자 본인 계정끼리 주고받은 가상 테스트 메일)**

실제 헤더 값은 저장소에 옮기지 않고 형식만 기록합니다.

| 확인 항목 | 결과 |
| --- | --- |
| 메일 파일 받기 | 운영자 확인: 그룹웨어 웹메일 **원문 받기**는 `.eml`, 클래식 Outlook에서 메일을 끌어내면 `.msg`가 생김 |
| 첫 메일의 `Message-ID` | 확인(그룹웨어 `.eml`) |
| Outlook 전달(제목 수정, 접두어 삭제) | 파일로 확인: `In-Reply-To`와 `References`가 둘 다 첫 메일의 Message-ID와 같음. 본문 인용은 `From:` / `Sent:` / `To:` / `Subject:`이고 시각은 분 단위 |
| Outlook 회신 | 운영자 확인만: `In-Reply-To`·`References` 있음. 파일은 보지 않음 |
| 그룹웨어 회신(제목 수정, 접두어 삭제) | 파일로 확인: `In-Reply-To`·`References` 없음. 본문 인용은 `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :`이고, 인용된 시각이 첫 메일 `Date`와 초까지 같으며 인용된 제목은 원래 제목 |
| 그룹웨어 회신의 회신, 그룹웨어 전달 | 파일로 확인: 회신 헤더 없음. 같은 형식의 인용이 두 겹·세 겹으로 들어 있고 가장 안쪽 블록이 첫 메일. 전달 제목은 공백 없이 `FW:Re:`로 시작 |
| 인라인 이미지 | 확인: 두 메일 프로그램의 테스트 메일마다 인라인 이미지 파트(서명 이미지) 1개 |
| `.msg`의 헤더(`Message-ID`, 회신 헤더) | 미검증 |
| 한국어 Outlook, 고객사 메일 프로그램 | 미검증 |
| 접수 웹에서 놓은 메일 파일 읽기(2026-12-16, 로컬 Chromium, `?mock=1`) | 로컬 확인: 가상 픽스처 2개(`fixtures/mail/`)에서 제목, 보낸 사람, KST 시각, 인라인 이미지, 첨부, 원본 파일이 보이고, 회신의 인용 블록은 상세 내용에서 빠지며, 시작일은 메일 날짜로 채워짐. msgreader 프로젝트의 공개 예제 `.msg` 2개(첨부 메일 포함)를 읽음. 위 테스트 메일 6통은 이 표와 같이 판별됨(첫 메일 2, 회신·전달 4) |
| 이전 메일의 사진 빼기(5C.14b, 2026-12-24, 로컬 Chromium `?mock=1`) | 로컬 확인: 가상 `.eml`·`.msg` 12개(Outlook·Gmail·그룹웨어 인용, RTF로 감싼 HTML). 사진의 자리를 모르면 모두 남김. 업로드 목록과 결과 화면이 같음. 2026-12-24 운영자가 운영 VM에 페이지 파일을 반영함. 운영 환경에서 실제 메일로는 확인 전 |
| Jira `메일 제목` 필드에 값 넣지 않기(5C.4b, 2026-12-24) | 가상 데이터로 등록 데이터를 로컬 확인. 운영자가 5A.5c와 같은 버전으로 운영 n8n에 Publish함. 변경 뒤의 등록과 Jira 필드 삭제는 기록 전 |
| 중복·첫 메일 확인(2026-12-17, 로컬 PostgreSQL 16, n8n 형식 시험 코드, 로컬 Chromium `?mock=1`) | 로컬 확인: 선점 테이블과 함께 마이그레이션 0005 적용. 2C 선점은 새 접수 ID라도 같은 메일이면 거절하고 저장된 키를 돌려줌, 3C는 메일 행에도 키 저장, 붙여넣은 요청은 그대로. 메일 확인 SQL은 같은 메일, Outlook 회신 헤더, 그룹웨어 인용 블록(KST 초 단위), 주소 없는 인용을 찾고 분이 다르면 찾지 않음. 브라우저: 첫 메일 → 겹침 없음, 등록. 같은 파일 다시 → 거절. 그룹웨어 회신 → 그 이슈에 연결된 회신, 체크해야 초안. 메일 확인 경로 응답 없음 → 경고, 첫 메일은 진행 |
| 변경 전체 재점검(2026-12-17) | 로컬 확인: SQL 파일을 그대로, n8n Postgres 노드처럼 값을 문장에 넣어 실행(쉼표·따옴표가 있는 제목, 날짜 없는 메일 포함 18건). Code 노드와 브라우저 흐름도 다시 통과. 고친 것: 꺾쇠 없는 Message-ID와 다른 글이 붙은 회신 헤더를 페이지에서 정리해 등록 API가 거절하지 않게 함. 가이드 5C.11에 *결과 미확정*으로 남은 메일 복구 방법 추가. 알려진 한계: 두 사람이 같은 메일을 같은 순간에 등록하면 두 번째 사람은 메일 안내 대신 일반 *이미 접수된 요청입니다* 결과를 받음. 이슈는 하나만 생김 |
| 회신 규칙 강화와 메일 파일 전용(2026-12-17, 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: **메일**은 메일 파일 영역만 보임. 등록된 메일의 그룹웨어 회신은 체크박스 없이 거절. 원래 메일이 등록되지 않은 회신은 여전히 체크해야 진행. 첫 메일·중복·메신저·유선 흐름은 그대로 |
| 고객사별 메일 기록과 등록 시 재확인(2026-12-17, 로컬 PostgreSQL 16, n8n 형식 시험 코드, 로컬 Chromium `?mock=1`) | 로컬 확인: 마이그레이션 0006(두 번 실행 가능)으로 기본 키가 메일·고객사. 2C는 같은 고객사의 같은 메일 → `mail_duplicate`, 회신 헤더·본문 인용 → `mail_linked`, 다른 고객사 → 등록, 고객사 없는 옛 행 → 모든 고객사 거절, 동시 선점 → 하나만 등록·남는 선점 행 없음(SQL 시험 21개). 브라우저: 같은 메일 → 다른 고객사 체크 뒤 같은 고객사는 검토 화면에서 거절, 다른 고객사는 등록. 회신 → 두 고객사를 보여 주고 둘 다 거절. 파일럿 미실행 |
| 메일 첨부 업로드와 접수 화면 정리(2026-12-18, 로컬 n8n 형식 시험 코드·PostgreSQL 16·Chromium `?mock=1`) | 로컬 확인: 첨부 API Code 노드(정상, 잘못된 키, 파일 없음·두 개, 파일 다시 꺼내기)와 대상 확인 SQL(키 저장 전후, 다른 키, 따옴표). 페이지: 파일 체크박스 기본 전체, 체크 뺀 파일은 건너뜀, 결과 화면에 파일별 올림·실패. 판정 안내를 메일 정보 위로 올리고, 겹치면 *첫 메일로 보입니다*를 숨기고, 체크박스를 경고 안으로, 막힌 동안 *초안 만들기* 비활성화와 이유 표시, 안내 속 Jira 키 링크. Jira 업로드 자체는 파일럿 미실행 |
| 접수 화면 문구와 배치(2026-12-18, 파일럿 화면을 본 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 파일 줄에 체크박스 없이 종류 딱지를 앞에 두고 3개 모두 올림. 빨간 경고를 메일 카드 밖 바로 아래로, 새 문구와 이슈 키·고객사를 넣은 확인란. *초안 만들기* 안내는 별개의 건이면 체크하라고, 체크 뒤에는 초안 검토를 안내. **파일 빼기 (이전으로)**를 누르면 안내가 처음으로 돌아감. 메신저·유선 흐름은 그대로. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 접수 화면 판정 안내 통합과 간격(2026-12-18, 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 파일 전 **초안 만들기** 꺼짐과 이유, 파일 뒤 켜짐. 첫 메일은 파란 안내 하나, 그룹웨어 회신은 *근거*와 새 확인란이 든 노란 안내 하나, 체크 뒤 진행과 초안 검토 안내. 중복 흐름과 파일 3개 업로드, 유선 흐름은 그대로. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 모든 경로의 초안 버튼 제어(2026-12-18, 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 경로 미선택, **메신저**·**유선**에서 빈칸이나 공백만 있으면 꺼짐, 글을 적으면 켜짐, 지우거나 *새 접수* 뒤 다시 꺼짐. 유선 요청 초안·등록 정상. 메일 흐름(첫 메일, 중복, 확인란, 파일 3개 업로드)은 그대로. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 메일 파일은 놓는 칸에만(2026-12-18, 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 경로 미선택이나 칸 밖에 놓은 파일은 무시, **메일**을 고르고 칸에 놓으면 읽음. 첫 화면은 **메일** 선택 상태, 짧은 위 설명, 회색 안내 하나로 열리고 *새 접수* 뒤에도 같음. 경로 카드 호버는 테두리만 초록. 메일·유선 흐름은 그대로. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 한 줄짜리 인용 머리글(2026-12-18, 파일럿의 실제 Outlook 회신 뒤, Node와 로컬 Chromium `?mock=1`) | 로컬 확인: 한국어 *…님이 작성:*(세 줄로 접힌 경우, 날짜에 띄어쓰기가 있는 경우 포함), 영어 *On … wrote:*, 기존 Outlook 보낸 사람·보낸 날짜·제목 블록은 그대로, 문장 속 날짜는 인용으로 보지 않음. 새 가상 파일 `reply-gmail.synthetic.eml`은 초안에 새 본문만 들어가고, 첫 메일을 등록한 뒤에는 그 이슈의 회신으로 표시됨. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 인용 체크 안내(2026-12-19, 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 가상 전달 메일로 PC(1280px)·모바일(390px)에서 **이전 메일 인용도 AI 초안 분석에 넣기** 아래에 체크하지 않으면 받은 메일 본문만 분석한다는 회색 안내와 예시 두 가지(*OCI 공지를 전달한 신규 메일*, *고객이 포워딩 메일을 포함해 요청한 신규 메일*)가 보임. 동작은 그대로. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 첨부 업로드 상태 표시(2026-12-19, 파일럿 결과 화면을 본 소유자 요청, 로컬 Chromium `?mock=1`) | 로컬 확인: 파일 2개짜리 가상 메일에서 *Jira 이슈에 파일을 첨부하고 있습니다*, 진행 막대, 파일별 딱지 *대기* → *올리는 중* → *✓ 첨부됨*, 끝나면 체크와 함께 *파일 2개를 Jira 이슈에 첨부했습니다*. *실패*와 노란 *직접 첨부 필요* 딱지(크기 옆에 이유)는 가상 화면으로만 확인. 2026-12-21 운영 VM 반영(현재 화면 파일 복사). 경우별 재확인은 안 함 |
| 파일럿 메일 중복 확인(2026-12-17~18, 실제·가상 메일, 파일럿 Jira 프로젝트) | 일부 검증: 마이그레이션 0005·0006 적용. 메일 확인 API `200`. 등록 API v1.3.1이 Jira 키를 저장(처음엔 없는 `updated_at` 열 때문에 실패, 노드 쿼리를 고치고 시험 행은 직접 바로잡음). 이미 등록된 메일을 놓으면 막히고 아무것도 등록되지 않음. 실제 회신 메일에 회신 경고가 보임. 첨부 API는 Webhook 헤더 없이 `403`. 다른 고객사로 등록은 아직 안 해 봄 |
| 파일럿 Jira 첨부 업로드(2026-12-18, 실제 메일, 파일럿 토큰) | 검증: 처음엔 Jira가 400 *Required part 'file' is not present*를 돌려줘 HTTP 502로 실패(Body 줄이 *Form Data*). *n8n Binary File*로 바꾼 뒤(첨부 API v1.0.1) 업로드 성공. 소유자가 Jira에서 파일을 확인하고 완료로 정함. 2026-12-19 서비스 계정 `opsflow-bot`으로 가상 데이터로 다시 확인(첨부 올린 사람 `opsflow-bot`) |
| 파일럿의 접수 웹(5C.8~5C.13), 실제 Outlook `.msg`를 페이지에서 읽기 | 일부 검증(2026-12-18): 한국어 클래식 Outlook의 실제 `.msg`를 읽음. 중복 차단과 회신 경고가 보임(위 기록). 한 줄짜리 인용 머리글 수정과 2026-12-18~19 화면 변경은 파일럿에서 다시 해 보지 않음 |

테스트 파일은 약 100KB에서 잘린 붙여넣기 텍스트로 받았습니다. 헤더와 텍스트 파트는 온전했고, HTML과 이미지 파트는 확인하지 않았습니다.

**완료 기준:** 가상 메일로 받은 첫 메일과 보낸 첫 메일이 각각 이슈 하나를 만들고, 설명의 메일 제목, `메일 Message-ID`, 인라인 이미지를 포함한 모든 파일이 들어갑니다(원본 메일 파일 자체는 올리지 않음). 두 메일 프로그램의 회신·전달은 기존 이슈로 인식되어 아무것도 만들지 않습니다. 같은 파일을 다시 놓아도 만들지 않습니다. `.msg` 파일도 같은 메일의 `.eml`과 같은 결과를 냅니다.
### Phase 5D: AI 아침 브리핑

2026-12-15 소유자 요청으로 추가했고, 열려 있는 메일 파일 접수 작업(Phase 5C)보다 먼저 진행합니다. 요구사항은 [2A](requirements.md#2a-ai-브리핑과-신호-알림)의 AI-01~06입니다. 상태(2026-12-22): 운영 VM에서 운영 중. 파일럿 기록: 구현, 가상 데이터로 n8n 실행 확인(2026-12-16). 같은 날 밤 소유자와 Slack에서 메시지 형식을 고침. 2026-12-16 운영자가 `v1.1.0 - AI 아침 브리핑 추가`로 Publish.

**결정 (2026-12-15)**

- **범위:** 기존 `opsflow-followup-alert` 워크플로에 AI 경로를 더합니다. 새 워크플로와 새 Slack 범위는 없습니다. 검색은 열린 요청 전체를 가져오고, 5B의 두 규칙은 줄의 표시와 `alert_sent` 기록으로 남깁니다.
- **판단:** 경로가 있는 고객사의 열린 이슈마다 OCI Generative AI의 `openai.gpt-oss-120b`(Phase 4와 같은 엔드포인트·자격 증명)가 `status_line`, `turn`(`us`, `customer`, `oracle`, `done_candidate`, `unclear`), `next_action`, `evidence`를 돌려줍니다. 입력은 제목, 상태, 담당자 유무, 날짜, 본문(최대 3,000자), 최신 댓글 10개(각 최대 1,500자)이고, 자른 곳은 본문에 표시합니다. 고객사·사람 이름은 보내지 않습니다.
- **비용:** 결과는 판단에 쓴 Jira `updated` 값과 함께 `ai_issue_insight`([마이그레이션 0003](../db/migrations/0003_ai_briefing.sql))에 이슈별로 저장하고, 바뀐 이슈만 실행당 최대 30건 다시 분석합니다.
- **스위치:** `alert_setting.ai_enabled`, 기본 꺼짐. 끄면 5B의 두 규칙 묶음만 보냅니다.
- **메시지 형식 (2026-12-16):** Slack Block Kit. 제목 `A고객사 미처리 이슈 브리핑 · 2026-12-16(수)`, 건수만 담은 회색 줄(`열린 이슈 N건 · …`), 이어서 묶음마다 아이콘과 굵은 제목 `[<묶음>] - n건`(2026-12-17부터 🛠️ MSP 차례, ✅ 완료 처리 가능, ⏳ 고객 회신 대기, 🎫 Oracle 대기, ❓ 판단 어려움, ⚪ AI 판단 없음, AI 꺼짐이면 🙋 담당자 미배정, 🕒 미업데이트)과 Slack 불릿 목록: `이슈 키: 제목 [비고]` (이슈 키는 굵게 하지 않은 링크(2026-12-17부터), 비고는 회색 인라인 코드 배지), 이슈 줄은 불릿 없이, 그 아래 한 단계 불릿 두 줄 `상황: …`, `조치: …`(굵게 하지 않음), 이슈 사이 빈 줄, 묶음 앞과 AI 안내 문구 앞 구분선(2026-12-17부터). 한 줄 `상황 → 조치`와 두 단계 불릿은 Slack에서 빽빽해 바꿈. 현재 상황은 AI가 기록을 읽고 판단한 상황, 다음 조치는 그에 따른 후속 조치이며 할 주체(MSP, 고객, Oracle)로 시작. 표 형식은 시도 후 접음: 묶음마다 표를 넣으면 Slack이 메시지 하나에 표를 하나만 받아 `invalid_blocks`가 나고, 표 하나에 묶음 줄을 넣는 방식은 소유자 판단으로 가독성이 떨어짐. Code 노드의 `LAYOUT = 'table'`로 그 표 하나 방식을 쓸 수 있음. `text`는 알림용 대체 문구로 남기고, Slack 노드는 `blocks_json`을 보냅니다.
- **실패:** GenAI·댓글 조회·저장 오류가 나도 브리핑은 보냅니다. 그 이슈는 *AI 판단 없음*에 두고, `alert_run.detail.ai`에 건수와 실패를 기록합니다.
- **업무 중 확인 알림**(AI-07, AI-09, AI-13~19)은 [Phase 5E](#phase-5e-업무-중-확인-알림)에 설계했습니다. AI-10은 폐기했고 AI-08·11·12는 예정으로 둡니다.

**구성 가이드:** [Phase 5D 단계별 가이드](phases/phase-5d.md#한국어)

**검증 기록 (2026-12-15, 가상 데이터)**

| 확인 항목 | 결과 |
| --- | --- |
| 가짜 `$`와 가상 Jira·댓글·GenAI 응답으로 Code 노드 다섯 개를 순서대로 실행 | 로컬 확인(Node.js 22): 바뀐 이슈 선택, 저장된 판단 재사용, 댓글 조회 실패와 JSON 아닌 응답 처리, 차례별 묶음과 규칙 표시 |
| `ai_enabled = false` 출력 | 로컬 확인: 5B 브리핑과 같은 구역 |
| 마이그레이션 0003, 저장·기록 SQL | 로컬 PostgreSQL 16에서 확인: 같은 내용 두 번 저장해도 오류 없음, 빈 목록은 0건 저장, `alert_run.detail.ai` 기록 |
| n8n에서 5D.1~5D.10 (2026-12-16) | 운영자 확인: AI 꺼짐에서는 5B 형식 그대로, AI 켬에서는 A고객사 열린 이슈 17건을 분석해 차례별로 묶은 브리핑 도착 |
| 가상 이슈에 대한 판단 품질 | 일부 확인: 시험 댓글 세 건이 예상대로 *완료 처리 가능*, *고객 회신 대기*, *Oracle 대기*에 들어감. 댓글 없는 이슈는 *MSP 차례*로 판단 |
| 고객의 요청이 *고객 회신 대기*로 묶인 오분류(AI-20, 2026-12-22) | 프롬프트와 코드 점검 변경. 일부 검증: 2026-12-22 n8n 단계 실행 한 번에서 열린 이슈 10건을 모두 판단했고 잘못 묶였던 이슈가 *MSP 차례*로 나옴. 남은 작업 날짜와 말한 쪽 규칙을 보완한 세 번째 실행에서는 10건 모두 기대대로 나옴. 네 번째 실행도 차례가 같음. 가상 댓글 확인은 남음([5D.14](phases/phase-5d.md#5d14-고객의-요청과-고객-회신-대기-구분)) |
| 예정일을 기다리는 이슈가 기록 공백으로 알려짐(AI-21, 2026-12-22) | 일부 검증: 가상 이슈로 로컬 확인(Node.js), 2026-12-22 n8n 단계 실행 한 번에서 기대한 알림이 나옴. 같은 날 두 워크플로 Publish. 14:00 예약 실행과 두 번째 알림은 확인 남음([5E.12](phases/phase-5e.md#5e11-예정일을-기다리는-이슈는-예정일로-확인)) |
| 프롬프트 변경: 상황 → 할 주체가 있는 후속 조치 (2026-12-16) | 운영자 확인: `TRUNCATE ai_issue_insight;` 뒤 17건을 다시 분석했고 `조치: MSP가 … 확인하고 결과 회신` 같은 문구가 나옴 |
| Slack 메시지 형식 (2026-12-16) | 운영자가 단계별로 확인: "MSP 차례"와 불릿. 묶음별 표는 `invalid_blocks`로 거부됨(Slack은 메시지당 표 하나) → 목록 형식 유지. 제목 옆 날짜, 건수만 있는 줄, `이슈 키: 제목`과 배지 비고, `상황:`/`조치:` 불릿, 묶음 사이 빈 줄은 설계대로 표시. 이슈 줄 앞에 넣은 줄바꿈은 Slack이 지움. 고친 방식(이슈 사이 폭 없는 공백 줄)은 merge했으나 Slack 미확인 |
| 2회차 실행에서 GenAI 미호출 | 일부 확인: 캐시가 찬 뒤 운영자 실행이 `If - AI 분석할 이슈 있음`의 **false**로 감. GenAI 노드를 확인한 깨끗한 실행은 남음 |
| Publish (5D.11) | 운영자 완료, `v1.1.0 - AI 아침 브리핑 추가`(2026-12-16 08:13 KST). 2026-12-22 09:00 KST 브리핑이 운영 VM에서 도착함 |
| 이후 `opsflow-followup-alert` Publish | 운영자(2026-12-17, Publish Timeline): 00:03 `v1.2.0 - 약속일 표시·브리핑 메시지 ID 저장`(5E.2), 01:16 PR 42~45 코드로 `v1.2.0 - 브리핑 가독성 개선(묶음 아이콘·구분선)`. 01:16 것은 수정이라 `v1.2.1`이 맞음. Publish 기록은 고칠 수 없어 v1.2.1로 보고, 다음 수정은 `v1.2.2`([5D.12](phases/phase-5d.md#5d12-사람-이름-가리기-확인)) |
| 이름 대신 역할 표시(AI-05, 2026-12-17) | Node와 가상 댓글로 로컬 확인: 멘션한 두 사람이 `@MSP담당1`, `@MSP담당2`로, 글자로 적힌 멘션 대상 이름도 바뀌고, 멘션하지 않은 고객 이름은 남음. 2026-12-22 현재 코드 파일로 n8n 반영 |
| 실제 고객 데이터 | PR-04 대상. 승인은 이 저장소에 기록되어 있지 않음(2026-12-22) |

**완료 기준:** 파일럿에서 `ai_enabled = true`로 수동 실행하면 A고객사에 묶음 브리핑이 오고, 두 번째 실행은 바뀐 이슈만 GenAI를 부르며, 스위치를 끄면 5B 브리핑으로 돌아옵니다.

### Phase 5E: 업무 중 확인 알림

2026-12-15 설계(소유자 결정). 2026-12-16 코드, 마이그레이션 0004, [Phase 5E 가이드](phases/phase-5e.md#한국어)를 작성하고 로컬 확인. 2026-12-17 가상 데이터로 파일럿에 구축하고 Publish. 요구사항은 [2A](requirements.md#2a-ai-브리핑과-신호-알림)의 AI-07, AI-09, AI-13~19입니다. Phase 5D 위에 만듭니다. 같은 `ai_issue_insight` 판단과 아침 브리핑 메시지를 씁니다.

**이유:** 요청 스페이스는 진행자가 댓글로 채우는 내부 기록입니다. 조용한 이슈는 대개 기록이 빠진 것입니다. 고객사 채널에는 이벤트·임계치 알람도 오므로 09:00 브리핑으로 전체를 먼저 본 뒤 14:00에 하루 한 번만 확인하고(소유자 결정, 2026-12-16. 처음 설계는 13:30·16:30), 아침 브리핑 스레드에 답글로 달며, 조치할 사람에게만 알림이 가게 합니다.

**가상 데이터로 본 하루 (A고객사, 수요일)**

| 시각 | Jira | Slack |
| --- | --- | --- |
| 09:00 | — | 아침 브리핑(Phase 5D): 열린 이슈 전체. 그날 답글을 달 수 있게 메시지 ID를 저장 |
| 10:12 | 접수 웹으로 OPS-21 생성, 담당자 없음 | — |
| 11:00 | OPS-24를 엔지니어 K에게 지정, 댓글 없음 | — |
| 12:12 | OPS-21이 미배정 업무 시간 2시간 넘김 | —(14:00까지 대기) |
| 13:00 | OPS-15(MSP 차례)가 어제 13:00 마지막 댓글 후 1영업일 | — |
| 14:00 | — | 스레드 답글: 맨 위에 A고객사의 `@정담당, @부담당`, 그 아래 `OPS-21 버킷 접근 오류` / `담당자가 업무 시간 3시간째 배정되지 않았어요.`, `OPS-15 …` / `MSP가 할 차례인데 1영업일째 기록이 없어요. 다음 조치: …` |
| 14:05 | K가 OPS-21을 자신에게 지정 | — |
| 15:00 | OPS-24가 댓글 없이 업무 시간 4시간 넘김 | —(다음 날 14:00까지 대기) |
| 17:10 | J가 OPS-15에 댓글 | —(기준이 바뀜, 보낼 것 없음) |
| 18:00 | OPS-12의 약속("오늘 중 회신")이 이후 댓글 없이 기한 지남 | — |
| 다음 날 09:00 | — | 아침 브리핑에서 OPS-12에 `약속일 경과` 표시 |
| 다음 날 14:00 | — | 아직 댓글이 없으면 같은 두 멘션과 `OPS-24 …` / `담당자가 배정된 뒤 1영업일이 지났는데 아직 기록이 없어요. 다음 조치: …` 스레드 답글. OPS-21과 OPS-12는 다시 보내지 않음 |

**알리지 않는 경우:** 경로 없는 고객사, 완료된 이슈, 주말, 같은 기준으로 이미 알린 조건, 필드 수정, 고객·Oracle 대기 중 2영업일 전인 이슈.

**설계**

- **워크플로 `opsflow-followup-checkpoint`**, 예약 `0 14 * * 1-5`(`Asia/Seoul`), `alert_holiday`면 건너뜀. 노드 개요: 설정·경로 읽기 → 댓글 포함 열린 이슈 검색 → 저장된 AI 판단 읽기(새 댓글이 생긴 이슈는 5D처럼 다시 분석) → 댓글 없는 배정 이슈만 변경 이력에서 지정 시각 읽기 → 규칙·경과 시점 계산 → 고객사별 Slack 답글 하나 → 이력 기록.
- **AI 출력**에 `promise`(`text`, `due_date`, 선택 `due_time`, 또는 null)를 더하고 `ai_issue_insight` 새 칸에 저장합니다(마이그레이션 0004).
- **저장:** `alert_sent.rule`에 `unassigned_2h`, `no_first_record`, `record_gap`, `promise_overdue`, `done_candidate` 추가, 새 `alert_message`(날짜, 채널, 아침 브리핑의 Slack 메시지 ID), `alert_route.owner_slack_user`, `backup_slack_user`(고객사별로 정해진 정·부 담당, 2026-12-16 소유자 결정. 처음 설계한 `alert_person` 표의 이슈별 담당자 멘션과 분배 담당자를 대신함).
- **Slack:** 기존 `chat:write` 토큰으로 `thread_ts`를 넣어 답글을 답니다. 고객사에 담당을 정하지 않았을 때만 `reply_broadcast`를 씁니다. 새 권한은 없습니다.

**구축하면서 정한 것 (2026-12-16):**

- **댓글 정보:** 5D가 이미 하는 댓글 호출에서 댓글 수와 마지막 댓글 시각을 AI 판단과 함께 저장합니다(`ai_issue_insight.comment_count`, `last_comment_at`). 새 댓글이 달리면 Jira `updated`가 바뀌어 확인 전에 다시 분석합니다. 검색의 `comment` 필드는 쓰지 않습니다. `ai_enabled = false`면 *미배정*만 확인합니다.
- **지정 시각:** 검색에 `expand: "names,changelog"`를 넣고 담당자를 지정한 가장 최근 이력을 씁니다. Jira 검색은 이슈마다 최근 이력 일부(약 40개)만 주므로, 이력이 잘렸는데 지정 기록이 없으면 그 이슈는 *첫 기록 없음*을 건너뛰고 `run.unknown`에 남깁니다. 잘리지 않은 이력에 지정 기록이 없으면 생성 때 지정된 것으로 봅니다.
- **발송:** Slack 노드의 답글 칸은 숫자형이라 메시지 ID 끝의 0이 빠질 수 있어, HTTP Request 노드로 Slack 봇 자격 증명을 써서 `chat.postMessage`를 부릅니다. 그날 브리핑이 없으면(`alert_message` 줄 없음) 채널 메시지로 보냅니다.
- **한 번만 알림(AI-19) 구현 방식:** 확인은 새 기준으로 처음 찾은 조건을 보냅니다. 아침 브리핑은 기한 지난 약속만 표시하고(`약속일 경과` 배지, 확인이 다시 보내지 않도록 `alert_sent`에 기록), 14:00 뒤에 참이 된 다른 조건은 아침 브리핑 표시 대신 다음 날 14:00 확인에서 보냅니다. 고객사마다 10줄을 넘는 줄은 기록하지 않고 다음 영업일에 보냅니다.

**검증 기록**

| 항목 | 결과 |
| --- | --- |
| 마이그레이션 0004 | 로컬 PostgreSQL 16에서 0001~0003 뒤에 적용 확인. 2026-12-17 파일럿 적용. |
| 가상 데이터로 코드 확인 | Node로 로컬 확인: 다섯 규칙, 맨 위 한 번의 고객사 정·부 담당 멘션(없으면 채널 동시 표시), 스레드 답글 또는 채널 대체, 두 번째 실행은 새 것만, Slack 실패는 `failed`로 기록. 아침 브리핑의 메시지 ID 저장과 약속일 경과 표시. |
| 아침 브리핑 갱신(5E.2) | 운영자 확인(2026-12-17): `alert_message`에 오늘 메시지 ID 저장, 댓글 정보 채워짐, 본문에 날짜 약속이 있는 이슈에 `약속일 경과` 표시. |
| 확인 실행과 Slack 스레드(5E.8) | 운영자 확인(2026-12-17): 브리핑 스레드에 답글 하나, 맨 위 담당 멘션 한 번, 이슈 7건을 문장과 AI 다음 조치로 표시(처음엔 `↳`, PR 42~45부터 이슈마다 `키: 요약` 아래 들여 쓴 💬 사유 줄과 👉🏻 다음 조치 줄). 새 것이 없는 두 번째 실행과 확인의 약속일 규칙은 남음. |
| Publish(5E.9) | 운영자 완료(2026-12-17 00:23 KST, `v1.0.0 - 업무 중 확인 최초 배포`), 01:16 PR 42~45 코드로 `v1.0.1 - 답글 표시 정리`. 다음 수정은 `v1.0.2`([5E.10](phases/phase-5e.md#5e10-복제한-ai-노드-확인)). 운영 VM에는 2026-12-22 현재 코드로 Publish했고, 이 코드의 14:00(KST) 예약 실행 확인이 남음. |
| 실제 고객 데이터 | PR-04 대상. 승인은 이 저장소에 기록되어 있지 않음(2026-12-22) |

**완료 기준:** 가상 데이터로 다섯 조건이 각각 맞는 스레드와 멘션으로 한 번만 오고, 확인 시간 밖이나 걸린 게 없을 때는 보내지 않으며, 아침 브리핑에 약속일 경과가 표시됩니다.

### Phase 5F: 관리자 페이지

**상태(2026-12-22):** 2026-12-20부터 운영 VM에서 운영 중(5F.2~5F.5 단계).

파일럿 기록: 2026-12-18 소유자 요청으로 계획했습니다. 5F.2 단계(접근제어 뼈대), 5F.3 단계(읽기 전용 현황), 5F.4 단계(고객사·담당자 입력)는 2026-12-19 작성, 로컬 확인했습니다. 5F.2 단계는 2026-12-19 파일럿에 반영했고(n8n `opsflow-admin-api` `v1.0.2`, OpsFlow 로그인 페이지, 팀 공용 계정 하나. 파일럿에서 고친 점은 가이드의 *실패 시 확인*에 있음), 5F.3·5F.4는 아직입니다. 평소 작업은 [운영 매뉴얼](operations-runbook.md#한국어)에 있습니다. 구축 단계는 [Phase 5F 가이드](phases/phase-5f.md#한국어)에 있습니다. 요구사항은 [5. 관리자 페이지](requirements.md#5-관리자-페이지)의 AD-01~10입니다. 소유자가 열린 선택지를 따로 고르지 않고 계획을 승인해 권장안으로 진행합니다: 파일럿은 nginx Basic 인증, 팀 접근은 나중에 SSO, 역할 세 가지, 처음에는 Slack 권한 추가 없음. **2026-12-19 수정(소유자 결정):** 로그인과 회원은 OpsFlow 전체의 것으로 합니다([Phase 5G](#phase-5g-로그인과-회원)). 관리자 페이지는 접수 웹 입구의 `/admin/`으로 옮기고, 계정은 `opsflow_member`의 회원(역할 네 가지)이며, 회원 관리 화면과 SSO는 5G로 옮겼습니다. **2026-12-20 수정(소유자 결정):** 5F.3~5F.5 단계는 n8n 대신 별도 백엔드 컨테이너 `backend`([`services/backend/`](../services/backend/))에서 돌아갑니다. 설정은 계속 바뀌고 n8n 노드 작업은 작은 실수에도 깨졌기 때문입니다. 아래 5F.3~5F.5의 n8n 행은 첫 버전의 기록으로 남깁니다.

**이유:** 고객사가 파일럿의 한 곳보다 늘어납니다. 지금은 고객사 경로, 채널, 정·부 담당, 스위치를 모두 VM 셸에서 `psql`로 바꾸고, 누가 무엇을 바꿨는지 남지 않습니다. 관리자 페이지는 이 변경을 로그인·역할·변경 기록이 있는 입력 폼으로 옮기고, 알림 워크플로는 고치지 않습니다.

**설계**

- **접수 웹과 같은 구조:** `web/admin/`의 정적 화면을 접수 웹 nginx(`frontend`, `127.0.0.1:8080`)가 같은 로그인 뒤 `/admin/`으로 제공(2026-12-19 전에는 포트 8081의 별도 서버 `admin-web`으로 계획), 별도 Webhook 키를 쓰는 n8n 워크플로 `OpsFlow - 관리자 API`, PostgreSQL. 새 언어·프레임워크·서버는 두지 않습니다.
- **네 겹의 접근제어:** 네트워크(localhost에만, 파일럿은 Bastion과 SSH 포워딩), nginx 로그인(로그인한 사용자를 항상 덮어쓰는 헤더로 n8n에 전달), 관리자 API의 `opsflow_member` 역할 확인, 모든 쓰기를 `admin_audit` 기록과 한 트랜잭션으로 저장.
- **저장(마이그레이션 0007):** `opsflow_member`(로그인 ID, 역할, 표시 이름, 켜짐. 접수 웹과 함께 씀), `admin_audit`(시각, 한 사람, 작업, 대상, 이전·새 값, 사유. 추가만), 설정·기록 테이블에만 쓸 수 있는 DB 계정 `opsflow_backend`. `alert_route`와 `alert_setting` 구조는 그대로 둡니다.
- **고객사 목록:** Jira의 현재 고객사 옵션을 `alert_route`와 합쳐 고객사마다 연결됨, 채널 없음, 꺼짐을 보여 줍니다.

**단계**(단계마다 PR 하나, 같은 PR에서 [Phase 5F 가이드](phases/phase-5f.md#한국어) 갱신. 가상 데이터만. 쓰기는 접근제어 검증 뒤에)

| 단계 | 범위 | 완료 확인 |
| --- | --- | --- |
| 5F.1 | 요구사항 AD-01~09, 이 절, AI-18 수정 | 결정이 변경 이력에 남음 |
| 5F.2 | 마이그레이션 0007, 로그인 페이지 하나 뒤의 `frontend` `/admin/` 관리자 페이지, 관리자 API `/me`. 첫 Publish `v1.0.0 - 관리자 API 로그인 확인` | 로그인 없이 화면은 로그인 페이지로 가고 API는 `401`, 한 번 로그인으로 두 화면이 열림, 로그아웃 됨, 등록 안 된 계정 `403`, 등록 계정은 역할 표시. 브라우저가 보낸 사용자 헤더는 무시됨. Webhook 키 없이 n8n을 부르면 `403`. 8080은 VM 밖에서 안 열림 |
| 5F.3 | 읽기 전용 화면: 고객사, 설정, 최근 실행, 변경 기록 | A고객사는 연결됨, B고객사는 채널 없음으로 보임. 조회 역할은 수정 버튼이 없고 쓰기 API에서 `403` |
| 5F.4 | 고객사 채널, 고객사별 켜기·끄기, 정·부 담당, 테스트 메시지, 연결 해제 | B고객사에 붙인 테스트 채널로 테스트 메시지와 다음 아침 브리핑이 감. 봇 없는 채널은 `not_in_channel` 표시. 잘못된 ID는 입력 칸 오류. 모든 변경이 이전·새 값과 함께 `admin_audit`에 남음 |
| 5F.5 | 전체 스위치, Jira 사이트 주소, AI 판단 다시 하기, 휴무일(회원은 5G.4로 함께 만듦) | 스위치를 끄면 다음 예약 실행이 첫 If에서 멈춤 |
| 5F.6 | 5G.5로 옮김(2026-12-19) | |
| 5F.8 | 조용한 실패 알림(2026-12-20 소유자 요청): 영업일에 09:00 브리핑이나 14:00 확인이 돌지 않았거나 보내지 못하면 `backend`가 운영 채널에 알림 | 빠진 실행이 운영 채널에 한 번 옴. 주말·휴무일·스위치 꺼짐에는 조용함 |
| 5F.7 | 나중: Slack 목록에서 고르기, 담당자 두 명 넘게, Jira↔Slack 사용자 매핑 | 따로 결정. 5D·5E 워크플로 수정이 따름 |

**검증**

| 확인 | 결과 |
| --- | --- |
| 계획 | 2026-12-18 완료(이 절) |
| 5F.2 마이그레이션 0007 | 2026-12-19 로컬 PostgreSQL 16에서 0001~0006 뒤에 확인하고 회원 수정(5G.1) 뒤 다시 확인: `opsflow_backend`가 `opsflow_member`를 읽고 고치며 `admin_audit`에 추가하며 `alert_route`, `alert_setting`을 씀. `admin_audit` 수정·삭제, `mail_message`·`ai_issue_insight` 조회, `alert_sent` 삭제는 `permission denied`. 형식이 틀린 로그인과 없는 역할은 제약으로 거부. 역할 네 가지 `admin`, `operator`, `engineer`, `viewer`는 받음. `opsflow_member` 삭제는 거부. 파일럿 적용 전 |
| 5F.2 관리자 API Code 노드 | 2026-12-19 로컬 Node로 확인(5G.1 뒤 `X-OpsFlow-User`로 다시 확인): 관리자·엔지니어·조회는 역할과 알맞은 `can_intake`, `can_write`와 함께 허용, 미등록·꺼짐·없음·형식 오류 로그인은 거부. n8n 구성 전 |
| 5F.2 `admin-web` nginx(5G.1 전, 8081의 별도 서버) | 2026-12-19 로컬에서 템플릿과 n8n 대용 서버로 확인: 로그인 없거나 비밀번호가 틀리면 `401`, 화면 `200`, `/me`는 키와 로그인 사용자를 붙여 Webhook 경로로 가고 클라이언트가 보낸 사용자 헤더는 바뀜, `POST` `403`, `/rest/login`과 접수 API `404`, CSP와 `Cache-Control: no-store` 있음. 파일럿의 `nginx:stable-alpine` 이미지로는 미확인 |
| 5F.2 입구 하나(5G.1) | 2026-12-19 로컬에서 합친 `frontend` 템플릿, nginx 1.24, n8n 대용 서버로 확인: 로그인 없이 `/`, `/admin/`, `/api/backend/v1/me`가 `401`. 한 번 로그인으로 `/`, `/admin/`, 관리자 화면 파일이 `200`이고 접수 웹 파일도 그대로 열림. `/admin`은 상대 주소로 `/admin/`에 이동. 접수 API와 관리자 API가 각자의 키와 함께 `X-OpsFlow-User`로 로그인 사용자를 받고 클라이언트가 보낸 헤더는 바뀜. `/admin/index.html`, `/admin/x`, `/rest/login`은 `404`. 관리자 화면의 **접수 웹** 링크가 다시 로그인하지 않고 접수 웹을 엶(Chromium) |
| 5F.2 파일럿 반영 | 2026-12-19 반영([가이드 5F.2.1~5F.2.9](phases/phase-5f.md#한국어)): 마이그레이션 0007, 관리자 자격 증명 두 개, `opsflow-admin-api` `v1.0.2`, 로그인 파일의 팀 공용 계정과 `opsflow_member`의 `admin` 행, OpsFlow 로그인 페이지. 브라우저 로그인·두 화면·로그아웃 확인. 5F.2.8의 curl 확인은 예전 Basic 버전에서만 함 |
| 5F.3 현황 Code 노드 | 2026-12-19 로컬 Node로 가상 데이터 확인: 조회 역할 허용. 고객사가 채널 없음, Jira에 없음(옵션이 지워진 연결), 꺼짐, 연결됨(*오늘 브리핑함* 표시) 순서로 나옴. 실행은 브리핑과 확인으로 나뉘고 실패·미매핑 고객사가 나열됨. Jira가 실패해도 DB의 연결은 Jira 오류와 함께 보임. 미등록·꺼짐·로그인 없음은 거부. n8n 구성 전 |
| 5F.3 현황 쿼리 | 2026-12-19 로컬 PostgreSQL 16에서 0001~0007 뒤 `opsflow_backend`로 실행: 회원, 설정, 연결, 최근 실행 10건, 오늘 브리핑한 고객사, 최근 변경 기록 30건이 한 행으로 나옴. 모르는 로그인은 회원이 비어 있음 |
| 5F.3 nginx와 화면 | 2026-12-19 로컬에서 `frontend` 템플릿, nginx 1.24, n8n 대용 서버로 확인: `/api/backend/v1/overview`가 로그인 없이 `401`, 로그인하면 `200`, 클라이언트가 보낸 사용자 헤더는 바뀜, `POST` `403`. 화면에 카드 네 개가 콘솔 오류 없이 보임(Chromium) |
| 백엔드 컨테이너 `backend` | 2026-12-20 로컬 확인: `npm test` 13건 모두 통과(규칙 단위 테스트 6건, PostgreSQL 16에 마이그레이션 0001~0008을 적용하고 `opsflow_backend`, 가짜 Slack·Jira로 통합 테스트: 키·회원 확인, Jira 실패를 포함한 현황, 고객사 연결, 설정, 요청 형식 `413`·`415`, 로그에 토큰 없음). Docker 이미지가 `node` 사용자로 실행되고 `healthz` `200`. `nginx:stable-alpine`과 `frontend` 템플릿을 한 Docker 네트워크에서: 로그인 없이 `401`, 미등록 로그인 `403`, `admin` `200`, 클라이언트 사용자 헤더 무시, 현황 `200`, 휴무일 추가·삭제 `200`, 설정 `GET` `403`, `backend` 재시작 뒤에도 `/me` `200`. Chromium으로 로그인, 설정 화면, 휴무일 추가·삭제 |
| 5F.3 파일럿 반영 | 2026-12-20 14:30–14:37 KST 소유자가 완료(가이드 5F.3.1~5F.3.5): `.env` 키 8개 각 한 번, 마이그레이션 0008, `backend` `healthz` ok, nginx로 로그인 `200`, `/me` `200`, `/overview` `200`(Jira 오류 없음), 요청 헤더 없는 설정 `403`. n8n `opsflow-admin-api` Unpublish(옛 Webhook `404`). 화면 정상. |
| 5F.4 연결 수정 API | 2026-12-19 로컬 확인: 세 Code 파일과 만들어진 SQL을 PostgreSQL 16의 `opsflow_backend`로 14가지 경우 실행(조회 역할·미등록 거부, 채널 이름·잘못된 멤버 ID·정·부 담당이 같은 사람은 칸별 거부, 새로 연결, 이름에 따옴표와 `$$`가 든 수정, 테스트 전송, 봇 없는 채널 테스트는 `not_in_channel`, 사유 없는 해제 거부, 해제, 두 번째 해제 거부, 채널 변경은 사유 필요·담당자 변경은 사유 없어도 됨). 저장·해제·테스트마다 이전·새 값이 든 `admin_audit` 한 줄. n8n 구성 전 |
| 5F.4 nginx와 패널 | 2026-12-19 로컬 nginx 1.24와 n8n 대용 서버로 확인: `/api/backend/v1/route`가 `GET` `403`, `X-OpsFlow-Request` 없는 `POST` `403`, 폼 본문 `415`, 8 KB 초과 `413`, 로그인 없이 `401`, 클라이언트 사용자 헤더는 바뀜. Chromium에서 nginx를 거쳐 패널로 B고객사 연결·테스트·저장, 채널 이름은 칸별 거부, 해제에 사유 요구, 조회 역할은 수정 버튼 없음 |
| 5F.4 사용 | 파일럿에서는 하지 않음. 운영 VM에서 고객사를 연결했고 고객사별 브리핑이 나감(2026-12-20~12-22) |
| 5F.5 백엔드 | 2026-12-20 로컬 확인: PostgreSQL 16에서 0001~0007 다음 마이그레이션 0008, Code 파일과 그 SQL을 `opsflow_backend`로 24가지 경우(스위치, Jira 주소, AI 지우기, 휴무일, 회원, 역할별 거부, 마지막 관리자 유지). 변경마다 이전·새 값이 든 `admin_audit` 한 줄. `ai_issue_insight`는 여전히 못 읽음. n8n에는 아직 만들지 않음 |
| 5F.5 화면 | 2026-12-20 Chromium에서 가상 응답으로 로컬 확인: 스위치·Jira 주소·AI 지우기(관리자만), 휴무일 추가·삭제(관리자·운영자), 회원 추가·변경과 마지막 관리자 거부. 운영자에게는 스위치 버튼과 회원이 없고, 조회 역할에는 휴무일 입력이 없음. 페이지 오류 없음 |
| 5F.5 사용 | 2026-12-20부터 운영 VM에 반영(아래 2026-12-20 변경 포함). 소유자가 휴무일 등록(2026-12-22). n8n 5D.13은 2026-12-22 반영 |
| 2026-12-20 변경 | 소유자 결정, 로컬 확인: AI가 매일 아침 열린 이슈를 모두 판단(n8n Code 시험: 바뀌지 않은 이슈도 다시 선택, 어제 판단 미사용, 한도 60). AI 다시 하기 삭제(마이그레이션 0010). 전체 스위치는 끌 수 없음(API 거부, 화면 *기본 적용*). 특수한 경우는 고객사별 스위치. 화면에서 실행 목록 제외(관리자 매뉴얼 「실행 기록 보기」). 왼쪽 위 페이지 이름은 링크 아님, 톱니바퀴 강조 없음, 계정 버튼은 이름만. 5F.8 선택·꺼 둠. `backend` 테스트 19/19(PostgreSQL 16), Chromium에서 데스크톱·휴대폰 폭 확인. |
| 가이드 메뉴 | 2026-12-20 소유자 요청, `nginx:stable-alpine`으로 로컬 확인: 로그인 뒤 `/help/`에서 사용자·관리자 매뉴얼 한국어 부분을 보여 줌. 긴 설정 화면에서 상단이 밀리지 않음([가이드 5F.5.2](phases/phase-5f.md#한국어)). 2026-12-20 운영 VM 반영 |
| 상단 깜빡임, 가이드 제목 | 2026-12-20 소유자 요청, `nginx:stable-alpine`으로 로컬 확인: 상단 메뉴를 각 화면에 처음부터 두고 계정 이름을 기억해서, 화면을 옮길 때 메뉴 없는 프레임 0개. 매뉴얼은 R/U 번호 대신 하는 일 제목을 쓰고 가이드 화면에 목차 추가. 2026-12-20 운영 VM 반영(5F.5.3). |
| Slack ID 옆 이름 | 2026-12-20 소유자 요청, 2026-12-19 "ID만" 결정을 바꿈. `backend`에 `GET /v1/slack-names` 추가(Slack `users.info`, `conversations.info`, 10분 기억), 설정 화면이 `이름(ID)`로 표시. Slack 권한 `users:read`, `channels:read`, `groups:read` 필요. 가짜 Slack 서버와 `nginx:stable-alpine`으로 로컬 확인, 2026-12-20 운영 VM 반영. 이름 표시 확인은 기록 전(5F.5.4). |
| 5F.8 조용한 실패 알림 | 2026-12-20 로컬 확인: 규칙 단위 테스트 5건과 `opsflow_backend`로 마이그레이션 0001~0009를 적용한 통합 테스트 1건을 PostgreSQL 16과 `postgres:17`(17.12, 파일럿 이미지 태그)에서 실행, `npm test` 19건 통과. 운영 VM에서는 꺼 둠(운영 채널 미설정. [가이드 5F.8.1](phases/phase-5f.md#한국어)) |
| 5F.7 | 미구축 |
| 실제 고객 데이터 | PR-04 대상. 승인은 이 저장소에 기록되어 있지 않음(2026-12-22) |

**완료 기준:** 가상 데이터로, 운영자가 `psql`로 바꾸던 설정을 알맞은 역할만 관리자 페이지에서 바꿀 수 있고, 변경마다 누가 왜 바꿨는지 남고, 알림 워크플로가 다음 실행에서 바뀐 값을 읽습니다.

### Phase 5G: 로그인과 회원

2026-12-19 소유자 요청으로 추가했습니다. 관리자 페이지만이 아니라 OpsFlow 전체가 로그인 하나와 회원 목록 하나를 씁니다. 요구사항은 [6. 로그인과 회원](requirements.md#6-로그인과-회원)의 MB-01~06입니다. 5G.1은 [Phase 5F 가이드](phases/phase-5f.md#한국어)(5F.2 단계)에 반영해 로컬에서 확인했고, 이후 단계는 만들 때 별도 가이드 `phases/phase-5g.md`를 둡니다.

**이유:** 접수 웹에는 로그인이 없어 SSH 포워딩만 되면 누구나 이슈를 등록할 수 있고, Jira 보고자는 서비스 계정 `opsflow-bot`이라 누가 등록했는지 알 수 없습니다. 관리자 페이지는 다른 포트에 따로 로그인을 두려 해서, 두 번 로그인하고 명단도 두 곳에 관리할 뻔했습니다.

**설계**

- **회원 목록 하나:** 계획했던 `admin_user` 대신 `opsflow_member`(마이그레이션 0007). 역할: `admin`(회원 포함 전부), `operator`(고객사 설정과 접수), `engineer`(접수, 관리자 페이지는 읽기만), `viewer`(관리자 페이지 읽기만, 접수 안 됨).
- **입구 하나, 로그인 하나:** `frontend` nginx가 `/`에 접수 웹, `/admin/`에 관리자 페이지를 로그인 하나(nginx가 확인하는 OpsFlow 로그인 페이지 `/login/`과 세션 쿠키) 뒤에 열고, 모든 API에 로그인 사용자를 `X-OpsFlow-User`로 넘기며 브라우저가 보낸 같은 헤더는 항상 덮어씁니다. 두 API의 Webhook 키는 따로 둡니다.
- **요청마다 확인:** 각 API가 `opsflow_member`에서 역할과 `enabled`를 읽습니다. 등록되지 않았거나 꺼진 회원은 로그인에 성공해도 `403`입니다.
- **로그인 방식(2026-12-19, 소유자 요청):** 브라우저 Basic 인증 창 대신 접수 웹 모양의 OpsFlow 로그인 페이지를 씁니다. 계정은 VM에 둡니다(`frontend/auth/users`, PBKDF2 해시, `deploy/nginx/opsflow-passwd.py`로 관리). 회원 관리 화면은 역할만 관리합니다. 소유자는 팀 공용 계정 하나와 사내망 접근 제한을 계획하며, 이때 변경 기록에는 공용 로그인이 남습니다. 회사 SSO는 나중에도 가능합니다(5G.5).

**단계**

| 단계 | 범위 | 완료 확인 |
| --- | --- | --- |
| 5G.1 | 역할 네 가지의 `opsflow_member`, `frontend`의 `/admin/` 관리자 페이지, 요구사항 MB-01~06과 AD-03·AD-04 수정 | 2026-12-19 작성, 로컬 확인(Phase 5F 검증 참고). 5F.2 단계와 함께 파일럿에 반영 |
| 5G.2 | 접수 API 네 개(초안, 메일 확인, 첨부, 등록)가 회원과 역할을 확인. 접수 웹에 로그인한 사람 표시 | 로그인 없이 `401`, 조회 역할이나 미등록은 `403`, 엔지니어는 가상 요청 등록 성공 |
| 5G.3 | 등록한 사람 기록: `jira_submission_guard`의 `submitted_by`, Jira 본문에 한 줄 | 가상 이슈에 등록한 회원이 보임 |
| 5G.4 | 관리자 페이지 회원 관리 화면: 목록, 추가, 역할 변경, 끄기, 사유. 모든 변경이 `admin_audit`에 남음 | 마지막 관리자는 자기 역할을 빼거나 자기를 끌 수 없음 |
| 5G.5 | `frontend` 앞의 SSO(이전 5F.6) | 두 번째 엔지니어가 SSH 없이 로그인하고 변경 기록에 그 사람으로 남음. Phase 3의 두 번째 엔지니어 확인도 닫힘 |

**검증**

| 확인 | 결과 |
| --- | --- |
| 5G.1 | 2026-12-19 로컬 확인(위 *5F.2 마이그레이션 0007*, *5F.2 관리자 API Code 노드*, *5F.2 입구 하나* 행). 2026-12-20 운영 VM 반영 |
| 5G.4 | 2026-12-20 5F.5와 함께 작성, 로컬 확인(위 *5F.5 백엔드*, *5F.5 화면* 행). 2026-12-20 운영 VM 반영 |
| 5G.2, 5G.3, 5G.5 | 미구축 |

### Phase 5H: JSM 접수

2026-12-20 소유자 요청으로 추가했습니다. 헬프데스크 JSM 요청을 새 접수 경로(화면에서 메일 다음 두 번째)로 넣습니다. 엔지니어가 JSM 프로젝트의 최근 요청 목록(30일, 최대 50건. 더 오래된 요청은 번호 입력)에서 요청을 고르면 OpsFlow가 같은 Jira 사이트에서 요청을 읽고(제목, 요청자, 고객이 처음 쓴 본문. 2026-12-21부터 댓글 제외), 평소처럼 AI 초안과 검토를 거쳐, 요청으로 돌아가는 링크가 있는 내부 이슈를 만들고 요청을 만들 때 올린 첨부파일을 옮깁니다(2026-12-21. 나중에 댓글로 올린 파일은 옮기지 않음). JSM 요청 하나는 한 번만 등록됩니다(PX-04, `jsm_request` 테이블). OpsFlow는 JSM에 쓰지 않습니다. 구축 단계는 [Phase 5H 가이드](phases/phase-5h.md#한국어)에 있습니다.

| 단계 | 범위 | 상태 |
| --- | --- | --- |
| 5H.1–5H.2 | 서비스 계정의 JSM 프로젝트 보기 권한, 소통 채널 선택지 `OCI-HelpCenter (JSM)` | 서비스 계정 권한은 2026-12-21 완료(JSM 프로젝트의 조회자 역할, 에이전트 라이선스 없음). 소통 채널 선택지는 따로 기록하지 않음 |
| 5H.3 | 마이그레이션 0011, `backend` 목록·요청 조회, nginx 경로, 접수 웹 경로 **OCI-HelpCenter (JSM)** | 로컬 확인(가짜 Jira, 미리보기). 운영 VM에서 목록이 나오고 요청 하나를 등록(2026-12-21) |
| 5H.4 | 등록 API 코드, 선점 2J와 저장 3J | 2026-12-20 로컬 확인(두 세션 동시 선점 포함). 2026-12-21 운영 VM에는 아직 미적용(`jsm_request` 비어 있음), 적용 중 |
| 5H.6 | JSM 첨부, 메신저·유선 직접 첨부 | 2026-12-21 로컬 확인(API 테스트 25개, 미리보기). 운영 VM 확인 전 |
| 5H.7 | JSM 요청을 만들 때 올린 첨부만(댓글 첨부 제외) | 2026-12-21 로컬 확인(가짜 Jira, 단위 테스트). 운영 VM 확인 전 |
| 5H.5 | 테스트 요청으로 처음부터 끝까지 | 일부: 운영 VM에서 등록. 중복 거절은 5H.4 적용 뒤. 실제 요청은 PR-04 대상 |

### Phase 5I: 유사 이슈와 조치 제안

2026-12-21 소유자 요청으로 추가했습니다. 요청 스페이스의 신규 이슈에 같은 고객사와 다른 고객사의 비슷한 이슈, 각각 어떻게 해결했는지(진행 중이면 어디까지 했는지), 링크를 담은 Jira 댓글 하나를 남깁니다. 댓글에 적은 진행 중 이슈가 나중에 해결되면 원인과 조치를 담은 후속 댓글을 한 번 남깁니다. 2026-12-21 소유자와 정한 내용: Jira 자체 AI 대신 n8n과 OCI Generative AI, 진행 중 이슈도 비교, 제안은 그 이슈의 참고 자료이므로 Slack이 아니라 신규 이슈의 Jira 댓글, 운영 VM의 기존 PostgreSQL 컨테이너에 pgvector(이미지 교체), 관리형 DB나 검색 서비스는 두지 않음, `opsflow-bot` 댓글은 모든 AI 입력과 기록 규칙에서 뺌(SG-07). 요구사항 SG-01~09, 구축 단계는 [Phase 5I 가이드](phases/phase-5i.md#한국어)에 있습니다.

| 단계 | 범위 | 상태 |
| --- | --- | --- |
| 5I.0 | `opsflow-genai-api-key`의 PoC GenAI API 키를 `opsflow-genai-key`로 교체 | 2026-12-21 21:00(KST) 무렵 완료: 키 `opsflow-genai-key`(`opsflow-key-1` 2027-06-30, `opsflow-key-2` 2027-12-31, KST 23:59 만료), 새 키용 정책 문장(채팅·임베딩, 컴파트먼트 OCID 지정), n8n 토큰 교체, AI 초안 동작. PoC 키는 다음 아침 브리핑 확인 뒤 비활성화 |
| 5I.1 | 리전의 임베딩 모델, 임베딩 API에서 API 키 사용 | 2026-12-21 21:04(KST) 무렵 완료: us-chicago-1에서 새 API 키(Bearer)로 n8n에서 `cohere.embed-v4.0` `embedText` 호출, 1024차원 확인. 콘솔 Playground에는 Chat만 보임 |
| 5I.2–5I.3 | 이미지 `pgvector/pgvector:1.0.0-pg17-*`(같은 PostgreSQL 17.12), 확장, 마이그레이션 0012 | 5I.2는 2026-12-21 21:06(KST) 무렵 운영 VM에서 완료: 덤프와 목록 확인(항목 75개), 서버 17.12·trixie, 이미지 `pgvector/pgvector:1.0.0-pg17-trixie`, 약 10초 뒤 `postgres` healthy, 확장 `vector` 1.0.0. 마이그레이션 0012는 다음 행 |
| 5I.3 | 운영 VM 마이그레이션 0012, 마이그레이션 0013과 봇 계정 ID | 0012는 2026-12-21 21:08(KST) 무렵 적용. 두 Jira 토큰 모두 `/rest/api/3/myself`에서 401 *scope does not match*가 나와 워크플로에서 이 호출을 뺌: 0013이 계정 ID를 저장하고 카드 검색은 상대 시간 JQL을 씀(로컬 확인) |
| 5I.4–5I.5 | 카드 워크플로와 백필 | 2026-12-21 운영 VM 완료: 카드 20개(해결 10, 진행 중 10), `failed` 없음, 다시 실행하면 AI 호출 없음(`saved: 0`). 소유자가 GenAI 전에 연락처를 가리고, 외부 호스팅 모델 대신 OCI 안의 `openai.gpt-oss-120b`를 유지하기로 결정. 실제 출력을 보고 가림 범위를 넓힘(링크, 등록된 고객사·회원 이름, 직함과 조사가 붙은 이름). 영문 고객사 이름(예: 컴파트먼트 이름)은 카드에 남을 수 있음 |
| 5I.6–5I.7 | 제안 워크플로, 댓글 끔(dry run) | 2026-12-21 운영 VM에 구축하고 끝까지 실행: 신규 이슈 5건 중 미리보기 2건(`dry_run`), `no_match` 3건, `similar_issue_run`에 기록. 첫 실행 뒤 등급을 코드로 다시 확인하고 진행 내용은 후보 기록에서만 가져오게 함. 경계에 있는 사례는 실행마다 달라짐. 가상 이슈 시험은 아직 |
| 5I.8 | 사례 확인(10건 중 8건 이상, 틀린 건 1건 이하)과 Publish | 2026-12-21 두 워크플로 Publish(댓글 끔). 정답을 아는 사례 확인은 하지 않음: 소유자가 바로 운영 댓글로 가기로 함(2026-12-22) |
| 5I.9 | `opsflow-followup-alert`·`opsflow-followup-checkpoint`에서 봇 댓글 빼기, 그 뒤 댓글 켜기 | 2026-12-22 두 워크플로를 바꿔 Publish. `opsflow-bot`은 스페이스 구성원. 댓글 켬, 첫 실제 댓글 2026-12-24 |
| 5I.9 후속 | 몇 분 간격으로 등록된 비슷한 이슈 두 건이 둘 다 `no_match`로 끝남. 둘 다 아직 카드가 없었기 때문(2026-12-24 운영에서 발견) | 2026-12-24 수정: 제안 워크플로가 신규 이슈마다 임시 카드를 저장하고 같은 실행의 신규 이슈끼리도 비교. 실패한 제안은 3번 재시도하고, 끝내 실패하면 다음 아침 브리핑에 `유사 이슈 확인 실패` 표시. 운영 VM에 적용했고 두 이슈를 다시 처리해 서로를 사례로 댓글이 달림 |
| 5I.9 실행 간격 | 신규 이슈에 댓글이 더 빨리 달리도록 제안 워크플로를 10분 대신 5분마다 | 운영 n8n에서 바꿨고 5분마다 실행 중(2026-12-24). 저장소와 문서도 맞춤 |
| 5I.10 | 흐름 카드: 모든 카드와 신규 이슈에 작업 목적과 진행 흐름(엔지니어 댓글에서)을 담음. 대상과 작업 목적(또는 증상)이 같거나 오류 코드가 같을 때만 통과. 오류 코드 검색 추가, 1차는 5건까지 넓게·2차는 엄격하게, 근거는 한 문장. 2026-12-25 운영에서 발견: 버킷 백업 요청에 버킷 생성·권한 이슈가 제안됨 | 2026-12-25 결정(검토 문서 방안 B, 카드를 다시 만드는 동안 댓글 끔, 틀린 제안보다 무댓글, 모델은 일단 유지). 가상 데이터로 로컬 확인. 운영 VM 2026-12-25: 댓글 끔, 0014 적용, 두 워크플로 Publish, 카드 57개 중 56개 다시 만듦, 미리보기 확인(틀렸던 사례는 이제 댓글 없음), 댓글 다시 켬 |

### Phase 6: 승인된 테넌시 하나의 Oracle SR 동기화

> **OpsFlow 범위 밖(2026-12-20, 소유자 결정).** Oracle SR 모니터링과 Jira SR 스페이스 동기화는 OpsFlow가 아닌 별도 앱 SRFlow가 맡습니다. 이 절은 그 앱의 참고로 남기고, OpsFlow에서는 진행하지 않습니다.

같은 VM에서 n8n과 별개인 Python·OCI SDK 예약 작업을 사용합니다. 읽기 권한이 부여된 테넌시만 대상으로 목록과 상세·대화 조회를 각각 콘솔과 대조합니다. 테넌시와 SR 번호를 조합해 중복을 막고 승인된 메타데이터를 SR용 Jira에 반영합니다. 대화 접근이 안 되면 메타데이터만 동기화하고, 필요한 경우 승인된 발췌를 사람이 넣어 후속 판단을 시험합니다. 조회 실패를 종료로 해석하지 않고 첨부·전체 대화는 기본 복제하지 않습니다.

### Phase 7–8: 한 고객사 검증 후 확장

한 고객사에서 내부 규칙 알림을 먼저 검증한 뒤, AI가 대화와 이슈에서 다음 담당 주체·조치·근거·확인일을 제안하도록 합니다. 실제 답변·종료는 엔지니어가 담당합니다. Jira 등록, SR 동기화, 알림을 각각 멈출 수 있어야 합니다. SR 권한이 늦어지면 요청 쪽부터 시험 가능합니다. 이후 고객사를 추가하고 기존 JSM은 내부 요청 Jira의 입력으로만 연동합니다. 고객 포털·대화는 그대로 유지합니다.

**운영 VM(2026-12-20 소유자 요청):** 파일럿 VM에서 새 운영 VM으로 옮기는 순서를 [Phase 7 가이드](phases/phase-7.md#한국어)로 작성했습니다. SSH 포워딩 대신 회사 IP 대역만 허용한 OCI API Gateway로 접속하고, 요청은 새 Jira 스페이스에 쌓고, 여러 고객사를 설정 화면에서 연결합니다. Gateway를 위한 저장소 변경: `frontend`가 `OPSFLOW_WEB_BIND`로 열고, `OPSFLOW_TRUSTED_PROXY`에서 온 요청만 `X-Forwarded-For`를 믿고, `OPSFLOW_COOKIE_SECURE=on`이면 로그인 쿠키에 `Secure`를 붙입니다. `nginx:stable-alpine`으로 로컬 확인(Secure 쿠키, 주소별 로그인 제한, 접속 기록의 원래 주소). 2026-12-20~12-21 OCI에서 실행: Gateway로 접속하고 새 스페이스에 요청을 등록합니다. 2026-12-21부터 팀이 쓰기 시작했고, 2026-12-22 소유자가 구축 완료를 확인했습니다. 여러 고객사를 연결해(2026-12-20 소유자 결정) 위의 한 고객사 계획보다 범위가 넓습니다. 2026-12-22 09:00 브리핑이 이 VM에서 도착했습니다. 실제 고객 데이터는 PR-04 대상이고, 승인은 이 저장소에 기록되어 있지 않습니다. JSM 접수도 쓰고 있습니다(Phase 5H).
