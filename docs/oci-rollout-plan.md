# OpsFlow: phased OCI rollout

[English](#opsflow-phased-oci-rollout) · [한국어](#한국어)

This plan distinguishes confirmed synthetic checks from remaining work; it is not evidence of a production rollout. Start with one pilot customer and the existing private OCI Compute instance. Jira is the record of customer requests and responses. Oracle Support is the record of SR activity. Two internal Jira spaces expose those records separately; links are optional and do not change either record's state.

This plan records order, exit criteria and verification results. The step-by-step build for each phase (screens, fields, text to paste, expected results) is in the [phase guides](phases/README.md).

## Phase 0–2: retain the verified baseline

These phases record what was done before the intake workflow was built. Reuse the existing pilot; do not repeat provisioning or restore just to continue.

### Phase 0: repository and preflight

- **Completed:** Set up the repository scaffold and documented the single-customer pilot, the public repository boundary, and preflight checks for OCI regions and capacity, private networking, Jira Cloud, GenAI, and database recovery.
- **Scope:** This was design and preflight documentation, not production resource provisioning, connector testing, or approval to process real customer data. See the [Phase 0 checklist](phase-0-preflight.md).
- **Added later (2026-12-15), partly verified:** an automatic sensitive data check for every pull request ([guide steps 0.8–0.11](phases/phase-0.md#08-confirm-the-check-runs-on-a-pull-request)). Local run on that date: Gitleaks and the built-in rules found nothing in the files or in any commit on any branch, and the first GitHub Actions run passed. A separate manual check for environment-specific words found one real Jira space key in old commits of the Phase 5B guide; removing it from the files is a separate pull request, and the old commits stay public unless the owner decides to rewrite history. Environment-specific words are checked from the project's private instructions before each pull request, not in the repository. Not yet set: the merge ruleset.

### Phase 1: private OCI Compute and access

- **Completed:** Prepared the pilot on a private OCI Compute VM and verified operator access through the authorized Bastion/SSH path. The n8n editor was reached over local forwarding rather than by publishing a service port.
- **Scope:** This confirmed the pilot operator's access only. Access for a second engineer and approval for external connectivity remain Phase 3 checks.

### Phase 2: n8n, PostgreSQL, and restore drill

- **Completed:** Ran n8n and PostgreSQL with Docker Compose on the private VM, separated the n8n and OpsFlow databases, and set up the original n8n Owner account.
- **Verified:** Restored database dumps and n8n data to a separate Compose project on the same VM, checked readiness for both instances, and signed in to the restored instance with the existing Owner account. The original pilot remained separate. See the [restore drill procedure](phase-2-restore-drill.md) and [recorded result](https://github.com/haksuperman/msp-opsflow/commit/905fe4b7).
- **Not verified by this drill:** Recovery on another host or decryption and reuse of real connector credentials. See Phases 4 and 5A for later intake and test Jira verification.

## Phase 3: prepare the private pilot

1. Identify the original Compose project and the active test endpoint using the team's private runbook. Do not develop on the isolated restore deployment or reinitialize the pilot.
2. Verify that a second engineer can use the form through approved private access without sharing the owner account. Confirm approved egress for internal tooling and the selected model endpoint without making the editor, form or database publicly reachable.
3. Prepare internal Jira test spaces for requests and SRs. Confirm allowed issue types, required fields, Customer and source fields, visibility, notifications, and how to link work items. Verify access with scoped test identities; a Customer filter is not an access boundary. Keep database roles and credentials separate for n8n, OpsFlow state and the SR worker. Name an approved internal destination for test alerts.
4. Before real data, check successful, forced-failure, and waiting-review executions with a synthetic marker. Inspect what reaches execution history, logs, database and backups. Approve retention, access, deletion and inference region with the data owner. Keep real identifiers, credentials, customer content, workflow exports with pinned data, and internal traces out of Git. See the [public repository rules](../SECURITY.md).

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
2. The Jira description uses ADF bullets from the reviewed items and a separate block for the selected source text with line breaks intact. Original formatting, tables, images, and automated attachment upload are deferred.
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

**Order (2026-12-14):** at the owner's request, this phase now comes before Phase 6 and starts with the request side only. The SR-side rows and linked grouping in the table above follow once the SR Jira space exists. Status: building.

**Request-side decisions (2026-12-14)**

- **Rules:** an open request with no assignee, and an open request with no Jira update for three business days (weekends and listed holidays excluded). Next check dates are not normally used, so there is no passed-check rule. A two-business-day stage was considered and dropped.
- **Daily briefing:** each weekday run posts every matching issue again, like a morning briefing (owner decision, 2026-12-14). Repeat filtering was dropped.
- **Delivery:** a dedicated Slack app, `OpsFlow`, posts with a `chat:write` bot token. Each run sends at most one message per customer to that customer's internal channel, looked up by channel ID; each section lists up to ten issues. There is no shared fallback channel. Unrouted customers, channels without the bot and send failures are recorded in the database and n8n executions only.
- **Storage:** tables in the private OpsFlow database ([migration](../db/migrations/0001_followup_alert.sql), [0002](../db/migrations/0002_followup_alert_history.sql)): `alert_setting` (on/off switch and Jira site for links), `alert_route` (customer option ID to channel ID), `alert_sent` (send history per run), `alert_run` (per-run counts) and `alert_holiday`.
- **Workflow `opsflow-followup-alert`:** `Postgres - 알림 설정 읽기` → `Jira - 후보 검색` (`POST /rest/api/3/search/jql` with pagination) → `Code - 알림 대상 계산` → `Slack - 알림 전송` → record sent and run rows. Schedule: weekdays at 09:00 KST.
- **Last update:** Jira's `updated` value, valid while n8n writes to Jira only at intake and alerts write only to Slack (FU-11). A dedicated integration account is not available; Jira calls use one person's API tokens through `https://api.atlassian.com/ex/jira/<cloud ID>/...`, which differs from the service-account assumption in the MVP design.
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
| More than 100 results, holidays | Not verified. |

Open decision: the intake start date is a date only (the day the customer contacted us or we first contacted them). If the customer-side clock must count in hours rather than days, a separate first-contact date-time field is needed before this phase.

**Exit:** all four cases, an unlinked case, a future commitment and repeat checks pass without touching production.

## Phase 5C: register the first mail from a mail file

**Status (2026-12-15):** designed, not built. Requested by the owner on 2026-12-15; when to build it relative to Phase 6 is not yet decided. Requirements ML-01 to ML-10, design in [MVP design, 2A](mvp-design.md#2a-mail-file-intake-designed-not-built), build guide draft in [Phase 5C](phases/phase-5c.md).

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

The test files were shared as pasted text cut at about 100 KB; headers and the text part were complete, the HTML and image parts were not checked.

**Exit:** with synthetic mails, an inbound and an outbound first mail each create one issue with `메일 제목`, `메일 Message-ID`, every file including inline images, and the original mail file; replies and forwards from both clients are recognised as the existing issue and create nothing; dropping the same file again creates nothing; a `.msg` file gives the same result as its `.eml`.

## Phase 6: sync one approved Oracle tenancy

Run an independent scheduled Python/OCI SDK worker on the same VM with a dedicated read-only Oracle identity; Intake and n8n users do not need its credentials. Test `ListIncidents` and `GetIncident` independently, comparing metadata and permitted conversation activity against the console. Upsert the SR Jira record by tenancy plus SR number with its approved title, status, severity, update time and canonical reference. Do not infer closure from absence or a failed poll. Do not write back to Oracle, auto-link by similarity, mirror attachments or copy full conversations by default.

Verify timestamps against known events. Oracle author type alone does not distinguish an MSP engineer from the end customer. If conversation access is unavailable, keep metadata sync and use a manually supplied approved excerpt for follow-up testing. Engineers link the relevant issues in Jira after checking customer identity.

**Exit:** running the poll twice yields one SR record per source key; updates, failed polls, permission boundaries and optional Jira links behave as expected.

## Phase 7: approve a limited live pilot

Validate a single customer using approved data and access. Turn on rule-based reminders first, then have AI suggest next actor, action, source evidence and next check using only approved excerpts. AI proposes; engineers decide. No automatic customer/vendor reply, Oracle update, Jira closure, or cross-space status propagation. Keep independent pause controls for Jira creation, SR sync and notifications. The request pilot may proceed without SR if SR permissions are delayed.

## Phase 8: expand after the pilot

Add configuration for more customers in the same spaces and review visibility before enabling each one. Add JSM as a *source only* with origin-ID deduplication; the existing help desk stays customer-facing. Consider approved anonymized case matching only as a separately scoped extension.

References: [OCI NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm), [n8n Form](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.form/), [n8n execution settings](https://docs.n8n.io/hosting/configuration/environment-variables/executions/), [OCI Responses API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/responses-api.htm), [Jira create API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira search reconciliation](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/), [Oracle Support IAM](https://docs.oracle.com/en-us/iaas/Content/GSG/support/policy-reference.htm).

## 한국어

고객 요청과 실제 고객 응대는 *내부 Jira 요청 스페이스*에 기록합니다. Oracle SR은 승인된 테넌시에서 읽어 *별도 내부 Jira SR 스페이스*에 동기화합니다. 둘 다 자체적으로 관리하고 관련 건만 Jira에서 연결합니다. 연결했다고 해서 양쪽 상태나 후속 기한이 같이 바뀌지는 않습니다.

이 문서는 순서, 완료 기준, 검증 결과를 기록합니다. Phase별 단계 구성(화면, 필드, 붙여 넣을 내용, 성공 시 결과)은 [Phase별 가이드](phases/README.md#한국어)에 있습니다.

### Phase 0–2: 완료된 기반 유지

요청 접수 워크플로를 만들기 전에 완료한 작업입니다. 다음 단계를 진행하기 위해 기존 파일럿을 재구축하거나 복원할 필요는 없습니다.

#### Phase 0: 저장소와 사전 점검

- **완료:** 저장소 초기 구조를 만들고, 한 고객사 파일럿의 범위와 공개 저장소 보안 기준을 정리했습니다. OCI 리전·용량, 사설 네트워크, Jira Cloud, GenAI, DB 백업·복구의 사전 점검 항목도 문서화했습니다.
- **확인 범위:** 설계와 사전 점검 기준을 정한 단계입니다. 운영 리소스 배포, 연동 동작 시험, 실제 고객 데이터 처리 승인을 뜻하지 않습니다. [Phase 0 사전 점검](phase-0-preflight.md#한국어)을 참고하세요.
- **추가(2026-12-15), 일부 검증:** 모든 PR에 자동 민감 정보 검사를 넣었습니다([가이드 0.8–0.11](phases/phase-0.md#08-pr에서-검사가-도는지-확인)). 같은 날 로컬 실행 결과, Gitleaks와 일반 규칙은 현재 파일과 모든 브랜치의 모든 커밋에서 찾은 것이 없고, GitHub Actions 첫 실행도 통과했습니다. 환경 전용 단어를 따로 수동 검사한 결과 Phase 5B 가이드의 예전 커밋에서 실제 Jira 스페이스 키 하나를 찾았습니다. 파일에서 지우는 작업은 별도 PR이며, 예전 커밋은 소유자가 기록 재작성을 결정하지 않는 한 공개된 채로 남습니다. 환경 전용 단어는 저장소가 아니라 프로젝트의 비공개 지침으로 PR마다 검사합니다. 미설정: 머지 규칙 세트.

#### Phase 1: OCI 사설 VM과 접속 경로

- **완료:** 사설 OCI Compute VM에 파일럿 환경을 준비하고, 승인된 Bastion·SSH 경로로 운영자 접속을 확인했습니다. n8n 편집기는 서비스 포트를 공개하지 않고 로컬 포트 포워딩으로 접속했습니다.
- **확인 범위:** 파일럿 운영자의 접속만 확인했습니다. 두 번째 엔지니어의 접근과 외부 연동 경로 승인은 Phase 3에서 확인합니다.

#### Phase 2: n8n·PostgreSQL 구성과 복원 시험

- **완료:** 사설 VM에서 Docker Compose로 n8n·PostgreSQL을 띄우고, n8n과 OpsFlow의 DB를 분리했습니다. 원본 n8n Owner 계정도 만들었습니다.
- **검증:** 같은 VM의 별도 Compose 프로젝트에 DB 덤프와 n8n 데이터를 복원했습니다. 원본과 복원본의 응답 상태를 확인하고, 복원본에서 기존 Owner 계정으로 로그인했습니다. [복원 절차](phase-2-restore-drill.md#한국어)와 [검증 기록](https://github.com/haksuperman/msp-opsflow/commit/905fe4b7)을 참고하세요.
- **이 시험에서 미검증:** 다른 호스트에서의 재해 복구와 실제 연동 인증 정보의 복호화·재사용. 접수와 Jira 테스트 등록 결과는 이후 Phase 4와 5A에 기록합니다.

### Phase 3: OCI 관리 테넌시 사전 준비

1. 사내 운영 문서로 원본 Compose 프로젝트와 접속 대상을 확인합니다. 복원 테스트 환경을 본 작업에 쓰거나 원본을 재초기화하지 않습니다.
2. 두 번째 엔지니어도 Owner 계정 공유 없이 승인된 사설 경로로 폼을 쓸 수 있는지 확인합니다. 편집기·폼·DB는 공개하지 않으며 외부 연동은 승인된 경로와 리전만 사용합니다.
3. 요청·SR용 Jira 테스트 스페이스 두 개와 내부 알림 테스트 목적지를 준비합니다. 이슈 유형·필수 필드·고객사 필드·알림/열람 범위·양방향 링크를 확인합니다. n8n 운영 DB와 OpsFlow 업무 DB의 역할 및 접속 정보를 분리합니다.
4. 가상 텍스트로 성공·강제 실패·승인 대기를 시험해 실행 기록과 DB·백업에 무엇이 남는지 확인합니다. 실제 고객 데이터는 처리 리전·저장·보존·권한이 승인된 뒤에만 사용합니다.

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
2. 설명 상단에는 검토한 항목을 각각 불릿으로 넣고, 아래에는 붙여넣은 원문과 줄바꿈을 따로 보존합니다. 원본 서식·표·이미지 보존과 자동 첨부는 보류합니다.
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

**진행 순서 (2026-12-14):** 소유자 요청으로 이 단계를 Phase 6보다 먼저 진행하고, 요청 쪽부터 시작합니다. SR 쪽 기한과 연결 건 묶음 알림은 SR Jira 스페이스가 생긴 뒤 진행합니다. 상태: 구축 중.

**요청 쪽 결정 (2026-12-14)**

- **규칙:** 담당자가 없는 미완료 요청, 3영업일(주말과 등록된 공휴일 제외) 동안 Jira 업데이트가 없는 미완료 요청. 다음 확인일은 평소 쓰지 않아 확인일 경과 규칙은 두지 않습니다. 2영업일 단계도 검토했지만 뺐습니다.
- **아침 브리핑:** 평일 실행마다 조건에 걸린 이슈 전체를 다시 보냅니다(소유자 결정, 2026-12-14). 재발송 방지는 뺐습니다.
- **전송:** 전용 Slack 앱 `OpsFlow`가 `chat:write` 봇 토큰으로 보냅니다. 실행마다 고객사별 내부 채널(채널 ID로 찾음)에 메시지를 최대 하나 보내고, 구역마다 최대 10건을 적습니다. 공통 채널은 두지 않습니다. 경로가 없는 고객사, 봇이 없는 채널, 전송 실패는 DB와 n8n 실행 기록에만 남깁니다.
- **저장:** 비공개 OpsFlow DB의 테이블([마이그레이션](../db/migrations/0001_followup_alert.sql), [0002](../db/migrations/0002_followup_alert_history.sql)): `alert_setting`(켜기 스위치, 링크용 Jira 사이트), `alert_route`(고객사 옵션 ID와 채널 ID), `alert_sent`(실행별 발송 이력), `alert_run`(실행별 건수), `alert_holiday`.
- **워크플로 `opsflow-followup-alert`:** `Postgres - 알림 설정 읽기` → `Jira - 후보 검색`(`POST /rest/api/3/search/jql`, 페이지 처리) → `Code - 알림 대상 계산` → `Slack - 알림 전송` → 발송·실행 기록 저장. 예약: 평일 오전 9시(KST).
- **마지막 업데이트:** Jira의 `updated` 값입니다. n8n이 Jira에 쓰는 것이 접수 등록뿐이고 알림은 Slack에만 쓰는 동안 유효합니다(FU-11). 전용 연동 계정을 만들 수 없어 Jira 호출은 한 사람의 API 토큰으로 `https://api.atlassian.com/ex/jira/<cloud ID>/...`를 통해 합니다. MVP 설계의 서비스 계정 전제와 다릅니다.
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
| 100건 초과, 공휴일 | 미검증 |

결정 대기: 접수 시작일은 날짜만 기록합니다(고객이 연락했거나 우리가 먼저 연락한 날). 고객 응대 기한을 일 단위가 아니라 시간 단위로 계산해야 한다면, 이 단계 전에 첫 연락 일시를 담을 별도 필드가 필요합니다.

**완료 기준:** 위 네 조합, 미연결 건, 기한 전 대기와 재실행 시 중복 방지를 테스트합니다. Oracle API 연결은 선행 조건이 아닙니다.

### Phase 5C: 메일 파일에서 첫 메일만 등록

**상태 (2026-12-15):** 설계, 미구축. 소유자가 2026-12-15에 요청했고, Phase 6과의 순서는 아직 정하지 않았습니다. 요구사항 ML-01~10, 설계는 [MVP 설계 2A](mvp-design.md#2a-메일-파일-접수-설계-미구축), 구축 가이드 초안은 [Phase 5C](phases/phase-5c.md#한국어)에 있습니다.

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

테스트 파일은 약 100KB에서 잘린 붙여넣기 텍스트로 받았습니다. 헤더와 텍스트 파트는 온전했고, HTML과 이미지 파트는 확인하지 않았습니다.

**완료 기준:** 가상 메일로 받은 첫 메일과 보낸 첫 메일이 각각 이슈 하나를 만들고, `메일 제목`, `메일 Message-ID`, 인라인 이미지를 포함한 모든 파일과 원본 메일 파일이 들어갑니다. 두 메일 프로그램의 회신·전달은 기존 이슈로 인식되어 아무것도 만들지 않습니다. 같은 파일을 다시 놓아도 만들지 않습니다. `.msg` 파일도 같은 메일의 `.eml`과 같은 결과를 냅니다.

### Phase 6: 승인된 테넌시 하나의 Oracle SR 동기화

같은 VM에서 n8n과 별개인 Python·OCI SDK 예약 작업을 사용합니다. 읽기 권한이 부여된 테넌시만 대상으로 목록과 상세·대화 조회를 각각 콘솔과 대조합니다. 테넌시와 SR 번호를 조합해 중복을 막고 승인된 메타데이터를 SR용 Jira에 반영합니다. 대화 접근이 안 되면 메타데이터만 동기화하고, 필요한 경우 승인된 발췌를 사람이 넣어 후속 판단을 시험합니다. 조회 실패를 종료로 해석하지 않고 첨부·전체 대화는 기본 복제하지 않습니다.

### Phase 7–8: 한 고객사 검증 후 확장

한 고객사에서 내부 규칙 알림을 먼저 검증한 뒤, AI가 대화와 이슈에서 다음 담당 주체·조치·근거·확인일을 제안하도록 합니다. 실제 답변·종료는 엔지니어가 담당합니다. Jira 등록, SR 동기화, 알림을 각각 멈출 수 있어야 합니다. SR 권한이 늦어지면 요청 쪽부터 시험 가능합니다. 이후 고객사를 추가하고 기존 JSM은 내부 요청 Jira의 입력으로만 연동합니다. 고객 포털·대화는 그대로 유지합니다.
