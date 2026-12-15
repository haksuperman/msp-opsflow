# OpsFlow requirements

[English](#opsflow-requirements) · [한국어](#한국어)

This document is the living statement of what OpsFlow must achieve. It records goals, scope and rules, not verification results. See the [OCI rollout plan](oci-rollout-plan.md) for phase order, exit criteria and what has actually been verified, and the [MVP design](mvp-design.md) for workflow details. When requirements change, update this document first and add an entry to the [change log](#change-log).

Requirement IDs (for example `SR-03`) stay stable once published. Retire a requirement by marking it as withdrawn rather than reusing its ID.

## Purpose

Customer requests and next actions are scattered across individual inboxes, messengers and call notes. OpsFlow brings them into internal Jira Cloud so that an MSP team can pick up each case without missing who owes the next action.

## Scope

| Area | Phases | Current priority |
| --- | --- | --- |
| 1. Customer request intake | 4–5A | Create path verified with synthetic data; recovery after an uncertain create is on hold |
| 1A. Mail-file intake | 5C | Designed (2026-12-15); header and quote formats checked on synthetic test mails; not built |
| 2. Follow-up reminders | 5B | **Current priority**, request side first; building, partly verified |
| 3. Oracle SR archive | 6 | Next, after the request-side reminders; read-only access check continues |
| 4. Pilot and expansion | 7–8 | Not started |

Priority and status here are a summary. The rollout plan is the record of what was verified.

### 1. Customer request intake

- **IN-01** An engineer pastes selected email or messenger text, writes call notes, or drops a mail file they chose (see [1A](#1a-mail-file-intake)) into an internal form. OpsFlow does not connect to or monitor mailboxes, forward messages or send replies.
- **IN-02** AI drafts a title, the customer and customer contact only when they are explicit in the source, and one to four summary bullets whose labels and number depend on the content. Customer requests focus on the symptom and requested action, OCI notices on schedule and impact, and MSP findings on observations and follow-up. Unknown values stay blank.
- **IN-03** A human reviews and edits every proposed value before anything is written to Jira. Jira is created from the reviewed values, not the raw AI output.
- **IN-04** Customer and origin choices come from Jira's current create metadata. Customer option IDs are not hard-coded in the workflow.
- **IN-05** The communication channel (Jira field `소통 채널`, formerly `요청접수채널`) is separate from the origin and is recorded for every origin from the intake path chosen on the first screen, including cases where we contacted the customer first; the origin carries the direction. The start date is the day the customer contacted us or we first contacted them: AI prefills it only when the source text states it clearly, otherwise it is left empty, and a human must confirm it. It is a date only. Customer contact is required text; a secondary participant is optional.
- **IN-06** Pasted source text is kept in a separate block below the reviewed bullets, with line breaks intact. Text is preserved today; inline images, tables and original formatting are later requirements. For mail files, attachments and the original file are kept as Jira attachments (ML-06).
- **IN-07** Each submission has an intake ID. The ID is reserved in PostgreSQL before the Jira create call, stored in a dedicated Jira field, and linked to the returned Jira key. A repeated ID never creates another issue.
- **IN-08** If a create result is uncertain, do not retry blindly. Look for an existing Jira issue whose intake ID matches exactly and link it before any retry. A single empty search does not prove that no issue was created.
- **IN-09** The existing customer-facing JSM and portal stay unchanged.

### 1A. Mail-file intake

Added 2026-12-15. The goal: register only the **first mail** of a conversation, received or sent, as a Jira issue, and recognise replies and forwards of a case that is already in Jira instead of creating another issue.

- **ML-01** The engineer drops one or more mail files on the intake web: `.eml` (the groupware webmail's original download) or `.msg` (dragging a mail out of classic Outlook). The page reads the file in the browser. Pasting text stays available. No mailbox connection, IMAP polling or forwarding address.
- **ML-02** Only the first mail of a conversation creates a new issue. A reply or forward of a registered case does not, even when its subject was edited or the `RE:`/`FW:` prefix removed.
- **ML-03** The first-mail check runs in this order, and each result is shown to the reviewer with its evidence:
  1. **Headers:** an `In-Reply-To` or `References` value that matches a stored Message-ID means the mail belongs to that issue. A value that matches nothing still means the mail is not a first mail.
  2. **Quoted blocks in the body:** every quoted header block (sender, sent time, subject) is compared with stored mails. Sender address and subject must match exactly after prefix removal, and the time to the minute.
  3. **Candidates:** the subject without reply or forward prefixes (with or without a following space, repeated, in English or Korean), the sender and the customer are used to list recent open issues that may be the same case.
  4. **Human decision:** the reviewer chooses *register as new*, *link to an existing issue* or *skip*. Only a repeated Message-ID (ML-07) is blocked automatically.
- **ML-04** GenAI is used where formats vary: it splits the body into the newly written part and quoted earlier mails, reads each quoted header block, classifies the mail (first, reply, forward, reply that raises a new request, unclear) with a one-line reason, and ranks candidate issues when nothing matches exactly. Code checks that every value the model extracted appears verbatim in the mail before using it, and IDs and times are compared by code, not by the model. The existing draft call receives only the newly written part.
- **ML-05** The mail subject is stored in a dedicated Jira text field `메일 제목`, and the Message-ID in `메일 Message-ID`. The description starts with the sender, recipients, sent time and subject. The issue summary remains the reviewed title.
- **ML-06** Every file part of the mail, including inline images such as signature logos, is uploaded as a Jira attachment by default, together with the original `.eml` or `.msg` file. The reviewer can untick a file. A file over Jira's size limit is reported on the result screen, never dropped silently.
- **ML-07** For each registered or linked mail, PostgreSQL stores the Message-ID, sender, sent time, normalised subject and Jira key. A repeated Message-ID never creates another issue. If a mail has no Message-ID, sender, sent time and subject together act as the key.
- **ML-08** A first mail we sent (the sender is in our own domain) is registered the same way: the customer contact is proposed from the recipients, the origin as one where we contacted the customer first, and the start date from the mail's `Date` header in the business timezone. The reviewer confirms all three.
- **ML-09** Linking a reply to an existing issue stores that mail's details (ML-07) so that later replies match by header or quoted block. Writing the reply into Jira as a comment or attachment is a later, separate decision (it would also change FU-11).
- **ML-10** Only the mail's text goes to GenAI; attachments do not. The OpsFlow database keeps mail details for matching, not bodies or files. Real mail is used only after PR-04 approval; development uses synthetic mails between the engineer's own accounts.

### 2. Follow-up reminders

- **FU-01** Customer-response due dates and SR next-action due dates are calculated separately.
- **FU-02** An explicit commitment comes first; otherwise a configurable fallback applies. Request side (2026-12-14): three business days with no Jira update, excluding weekends and listed holidays.
- **FU-03** Bot comments, routine sync and the other track's updates never reset either clock.
- **FU-04** If both linked records need action, one internal notification shows the two actions. Unlinked records are tracked on their own.
- **FU-05** Repeated runs do not send duplicate reminders for the same open action. *Exception (2026-12-14): the request-side alert is a daily morning briefing that intentionally lists every matching issue on each weekday run; `alert_sent` keeps the history.*
- **FU-06** *Withdrawn (2026-12-14).* Next check dates are not normally recorded in Jira, so the passed-check rule was dropped. Replaced by FU-09.
- **FU-07** A dedicated Slack app (OpsFlow) posts with a bot token (`chat:write`) to each customer's internal Slack channel, looked up by channel ID. There is no shared fallback channel. The bot token is kept only in an n8n credential, and channel IDs only in the private database, never in the repository, Jira or execution exports. *(Revised 2026-12-14; previously one test channel by webhook.)*
- **FU-08** The request side is built and verified first, without the SR space. SR next-action clocks and grouped notifications for linked records (FU-01, FU-04) follow once the SR Jira space exists.
- **FU-09** The request side raises two rules: an open request with no assignee, and an open request with no Jira update for three business days.
- **FU-10** Requests whose customer has no route, channels the bot cannot post to, and send failures are not posted to Slack. Each run records them in the private database and in n8n's execution list.
- **FU-11** While n8n writes to Jira only when creating issues and alerts write only to Slack, Jira's `updated` value counts as the last update. If n8n starts writing to Jira (comments, sync), switch to the issue changelog and exclude writes that n8n recorded. A dedicated integration account is not available, so Jira calls use one person's API tokens and the account cannot tell people from automation.

### 3. Oracle SR archive

- **SR-01** Sync the SR list, detail and full conversation of one approved OCI tenancy, as seen in the OCI Console Support menu, one way into a separate internal Jira SR space.
- **SR-02** The Jira SR space is an internal archive and a link target for customer request issues. Live checking, replies and status changes are done by operators directly in My Oracle Support (MOS). No writes from Jira to MOS and no status propagation to customer requests.
- **SR-03** Preserve each conversation message as close to the original as possible: full body, order, original author and original timestamp. No AI summary or excerpt replaces the original.
- **SR-04** Verify separately what the API actually provides for attachments, images and tables. Record each item as matched, not provided or not verified.
- **SR-05** Syncing metadata alone does not complete this area. If the original conversation cannot be retrieved, report it and get the owner's decision before narrowing the scope. If only text bodies are available, a text archive that includes the MOS link is an option for the owner to decide.
- **SR-06** One SR maps to one Jira issue, keyed by tenancy plus SR number. One source message maps to one Jira comment, deduplicated by the source activity ID.
- **SR-07** Process messages of the same SR in order. Different SRs may run in limited parallel.
- **SR-08** Do not assume Jira system fields can hold the original author or time. Show the importing account and time separately from the original author and time.
- **SR-09** Never treat a failed or missing poll result as closure or deletion.
- **SR-10** Prefer an initial backfill plus periodic incremental sync over real-time sync. Do not rely only on an update-time filter until it is confirmed that ordinary replies change it.
- **SR-11** PostgreSQL keeps mapping, checkpoints and retry state, not a second copy of conversation bodies.
- **SR-12** Round-trip test files, long bodies, line breaks, Korean text and duplicates with synthetic data. Never truncate silently.
- **SR-13** Run as a Python/OCI SDK service separate from n8n, with a dedicated read-only identity. Compare running it on a separate server with running it as an independent service in the existing pilot Docker Compose.
- **SR-14** Verify read-only access first in a development environment. Do not deploy the service, create Jira issues or start a bulk backfill until that check passes and the owner approves.

### 4. Pilot and expansion

- **PX-01** Run a limited pilot with one approved customer before expanding.
- **PX-02** Turn on rule-based reminders first. AI may then suggest the next actor, action, evidence and next check date from approved data only.
- **PX-03** Jira creation, SR sync and notifications can each be paused independently.
- **PX-04** Expansion may add customers and use existing JSM requests as an input source only, deduplicated by source ID.

## Principles

- **PR-01** The customer request Jira and the SR Jira are separate spaces connected only by links. Neither closes the other or resets the other's due dates. An SR reply does not mean the customer was answered.
- **PR-02** Engineers own customer and vendor communication, status changes and closure. AI proposes; it does not act.
- **PR-03** The public repository holds only synthetic data and publishable documents. See [SECURITY.md](../SECURITY.md).
- **PR-04** Real data is used only after customer and company approval covers processing region, storage, retention and access.
- **PR-05** The n8n editor, forms and database are not exposed publicly.

## Out of scope

- Automatic mailbox or messenger ingestion, automatic replies to customers or vendors
- Writes to MOS or to the customer-facing JSM
- Automatic closure or status propagation between the two Jira spaces

## Change log

| Date | Change |
| --- | --- |
| 2026-12-15 | Added 1A mail-file intake (ML-01 to ML-10): `.eml`/`.msg` files dropped by the engineer, first mail only, mail subject field, attachments and original file in Jira, header plus quoted-block matching with GenAI help. IN-01 and IN-06 revised. Mailbox connection stays out of scope. |
| 2026-12-14 | Request-side alert becomes a weekday 09:00 morning briefing that repeats every matching issue (FU-05 exception). |
| 2026-12-14 | Request-side follow-up decisions: rules are no assignee and three business days with no Jira update (FU-02 revised, FU-09); FU-06 withdrawn; Slack via a dedicated bot to per-customer channels with no shared channel (FU-07 revised, FU-10); `updated` as last update and the personal-token constraint (FU-11). |
| 2026-12-14 | Moved follow-up reminders (Phase 5B) ahead of the SR archive at the owner's request, starting with the request side. Added FU-06 to FU-08: unassigned and passed-check detection, Slack test channel, request side first. |
| 2026-12-13 | First version. Consolidated goals from the handover notes, including the full-conversation goal for the Phase 6 SR archive. The rollout plan's Phase 6 section still describes metadata-first sync and will be aligned separately. |

---

## 한국어

이 문서는 OpsFlow가 달성해야 할 목표와 범위, 원칙을 계속 관리하는 요구사항 문서입니다. 검증 결과를 기록하는 곳은 아닙니다. 단계 순서와 완료 기준, 실제로 검증한 내용은 [OCI 구축 계획](oci-rollout-plan.md#한국어)을, 워크플로 세부 설계는 [MVP 설계](mvp-design.md#한국어)를 참고하세요. 요구사항이 바뀌면 이 문서를 먼저 고치고 [변경 이력](#변경-이력)에 남깁니다.

요구사항 ID(예: `SR-03`)는 한 번 공개하면 바꾸지 않습니다. 더 이상 쓰지 않는 항목은 ID를 재사용하지 않고 폐기로 표시합니다.

### 목적

고객 요청과 다음 조치가 개인 메일함·메신저·통화 메모에 흩어져 있으면 누가 다음 조치를 해야 하는지 놓치기 쉽습니다. OpsFlow는 이를 내부 Jira Cloud로 모아 MSP 팀이 누락 없이 이어받게 합니다.

### 범위

| 영역 | Phase | 현재 우선순위 |
| --- | --- | --- |
| 1. 고객 요청 접수 | 4~5A | 가상 데이터로 생성 경로 확인, 생성 결과 미확정 시 복구는 보류 |
| 1A. 메일 파일 접수 | 5C | 설계(2026-12-15). 가상 테스트 메일로 헤더·인용 형식 확인, 미구축 |
| 2. 지연 알림 | 5B | **현재 우선순위**, 요청 쪽부터. 구축 중, 일부 검증 |
| 3. Oracle SR 아카이브 | 6 | 요청 쪽 알림 다음. 읽기 전용 접근 확인은 계속 |
| 4. 파일럿과 확장 | 7~8 | 미착수 |

이 표의 우선순위와 상태는 요약입니다. 실제 검증 기록은 구축 계획을 기준으로 합니다.

#### 1. 고객 요청 접수

- **IN-01** 엔지니어가 선택한 메일·메신저 내용이나 통화 메모를 내부 폼에 붙여넣거나, 직접 고른 메일 파일을 끌어다 놓습니다([1A](#1a-메일-파일-접수) 참고). 메일함 연결·자동 수집, 전달, 자동 답장은 하지 않습니다.
- **IN-02** AI는 제목, 원문에 명시된 경우에만 고객사·고객담당자, 내용에 맞춰 이름과 개수(1~4개)가 바뀌는 요약 불릿을 제안합니다. 고객 요청은 현상과 조치 요청, OCI 공지는 일정과 영향, MSP 자체 발견은 관찰과 후속 조치 중심입니다. 모르는 값은 비워 둡니다.
- **IN-03** Jira에 쓰기 전에 사람이 모든 제안값을 검토하고 수정합니다. Jira에는 AI 원본이 아니라 검토한 값으로 등록합니다.
- **IN-04** 고객사·발생 경로 선택지는 Jira의 현재 생성 메타데이터에서 가져옵니다. 고객사 옵션 ID를 워크플로에 하드코딩하지 않습니다.
- **IN-05** 소통 채널(Jira 필드 `소통 채널`, 이전 이름 `요청접수채널`)은 발생 경로와 별개이며, 우리가 먼저 연락한 경우를 포함해 모든 발생 경로에서 첫 화면의 접수 경로를 기록합니다. 연락 방향은 발생 경로가 나타냅니다. 시작일은 고객이 연락했거나 우리가 먼저 연락한 날입니다. 원문에 날짜가 분명할 때만 AI가 미리 채우고, 아니면 비워 두며, 사람이 반드시 확인합니다. 날짜만 기록합니다. 고객담당자는 텍스트 필수, 참여자(부 담당자)는 선택입니다.
- **IN-06** 붙여넣은 원문은 검토한 불릿 아래 별도 블록에 줄바꿈을 유지해 보존합니다. 현재 보존 범위는 텍스트이며, 인라인 이미지·표·원본 서식은 이후 요구사항입니다. 메일 파일은 첨부와 원본 파일을 Jira 첨부로 보존합니다(ML-06).
- **IN-07** 제출마다 접수 ID를 둡니다. Jira 생성 호출 전에 PostgreSQL에서 선점하고, Jira의 별도 필드에도 저장하며, 반환된 Jira 키와 연결합니다. 같은 ID로는 이슈를 다시 만들지 않습니다.
- **IN-08** 생성 결과가 불명확하면 무조건 재시도하지 않습니다. 접수 ID가 정확히 일치하는 기존 Jira 이슈를 찾아 연결한 뒤에만 재시도를 검토합니다. 검색 결과가 한 번 비었다고 생성되지 않았다고 판단하지 않습니다.
- **IN-09** 기존 고객용 JSM과 포털은 그대로 유지합니다.

#### 1A. 메일 파일 접수

2026-12-15 추가. 목표는 대화의 **첫 메일**(받은 메일이든 보낸 메일이든)만 Jira 이슈로 등록하고, 이미 Jira에 있는 건의 회신·전달은 새 이슈로 만들지 않고 알아보는 것입니다.

- **ML-01** 엔지니어가 접수 웹에 메일 파일을 하나 이상 끌어다 놓습니다. `.eml`(그룹웨어 웹메일의 원문 받기) 또는 `.msg`(클래식 Outlook에서 메일을 끌어낸 파일)입니다. 파일은 브라우저에서 읽습니다. 붙여넣기 입력은 그대로 둡니다. 메일함 연결, IMAP 조회, 전달용 주소는 쓰지 않습니다.
- **ML-02** 대화의 첫 메일만 새 이슈를 만듭니다. 등록된 건의 회신·전달은 제목을 고치거나 `RE:`/`FW:` 접두어를 지웠더라도 새 이슈를 만들지 않습니다.
- **ML-03** 첫 메일 판별은 아래 순서로 하고, 결과마다 근거를 검토자에게 보여 줍니다.
  1. **헤더:** `In-Reply-To`나 `References` 값이 저장된 Message-ID와 같으면 그 이슈의 메일입니다. 아무것과도 맞지 않는 값이 있어도 첫 메일은 아닙니다.
  2. **본문 인용 블록:** 인용된 머리글 블록(보낸 사람, 보낸 시각, 제목)을 모두 찾아 저장된 메일과 비교합니다. 발신자 주소와 접두어를 뗀 제목은 정확히 같아야 하고, 시각은 분 단위까지 같아야 합니다.
  3. **후보:** 회신·전달 접두어(뒤에 공백이 있든 없든, 반복되든, 영문이든 한글이든)를 뗀 제목, 발신자, 고객사로 같은 건일 수 있는 최근 미완료 이슈를 보여 줍니다.
  4. **사람이 결정:** 검토자가 *새 건으로 등록*, *기존 이슈에 연결*, *건너뛰기* 중에서 고릅니다. 자동으로 막는 것은 같은 Message-ID(ML-07)뿐입니다.
- **ML-04** 형식이 제각각인 부분은 GenAI를 씁니다. 본문을 새로 쓴 부분과 인용된 이전 메일로 나누고, 인용 머리글 블록을 읽고, 메일 성격(첫 메일, 회신, 전달, 회신이지만 새 요청, 불확실)을 근거 한 줄과 함께 분류하고, 정확히 맞는 건이 없을 때 후보 이슈의 순위를 매깁니다. 모델이 뽑은 값은 메일에 글자 그대로 있는지 코드로 확인한 뒤에만 쓰고, ID와 시각 비교는 모델이 아니라 코드가 합니다. 기존 초안 호출에는 새로 쓴 부분만 넣습니다.
- **ML-05** 메일 제목은 Jira 텍스트 필드 `메일 제목`에, Message-ID는 `메일 Message-ID`에 저장합니다. 설명 맨 위에 발신자, 수신자, 보낸 시각, 제목을 적습니다. 이슈 요약(제목)은 지금처럼 검토한 제목을 씁니다.
- **ML-06** 서명 로고 같은 인라인 이미지를 포함해 메일의 모든 파일을 기본으로 Jira 첨부로 올리고, 원본 `.eml`·`.msg` 파일도 함께 올립니다. 검토자가 파일별로 뺄 수 있습니다. Jira 크기 제한을 넘는 파일은 결과 화면에 알리고, 조용히 빼지 않습니다.
- **ML-07** 등록하거나 연결한 메일마다 Message-ID, 발신자, 보낸 시각, 정규화한 제목, Jira 키를 PostgreSQL에 저장합니다. 같은 Message-ID로는 이슈를 다시 만들지 않습니다. Message-ID가 없는 메일은 발신자·보낸 시각·제목 조합을 키로 씁니다.
- **ML-08** 우리가 먼저 보낸 첫 메일(발신자가 우리 도메인)도 같은 방식으로 등록합니다. 고객담당자는 수신자에서, 발생 경로는 우리가 먼저 연락한 경우로, 시작일은 메일 `Date` 헤더의 업무 시간대 날짜로 제안하고 검토자가 확인합니다.
- **ML-09** 회신을 기존 이슈에 연결하면 그 메일 정보도 저장해서(ML-07) 다음 회신이 헤더나 인용 블록으로 맞춰지게 합니다. 회신 내용을 Jira 댓글이나 첨부로 남기는 것은 나중에 따로 정합니다(FU-11도 바뀌기 때문).
- **ML-10** GenAI에는 메일 텍스트만 보내고 첨부는 보내지 않습니다. OpsFlow DB에는 대조용 메일 정보만 두고 본문과 파일은 두지 않습니다. 실제 메일은 PR-04 승인 뒤에만 쓰고, 개발은 엔지니어 본인 계정끼리 주고받은 가상 메일로 합니다.

#### 2. 지연 알림

- **FU-01** 고객 응대 기한과 SR 다음 조치 기한을 따로 계산합니다.
- **FU-02** 약속한 기한을 우선하고, 없으면 설정 가능한 기본값을 적용합니다. 요청 쪽(2026-12-14): 주말과 등록된 공휴일을 뺀 3영업일 동안 Jira 업데이트가 없을 때.
- **FU-03** 봇 댓글, 정기 동기화, 상대편 기록의 갱신은 어느 쪽 기한도 초기화하지 않습니다.
- **FU-04** 연결된 두 건이 모두 조치가 필요하면 내부 알림 하나에 조치 두 개를 표시합니다. 연결되지 않은 건도 각각 추적합니다.
- **FU-05** 재실행해도 같은 미해결 조치에 대한 알림을 중복으로 보내지 않습니다. *예외(2026-12-14): 요청 쪽 알림은 평일 아침 브리핑으로, 실행마다 조건에 걸린 이슈 전체를 일부러 다시 보냅니다. `alert_sent`에 이력을 남깁니다.*
- **FU-06** *폐기(2026-12-14).* Jira에 다음 확인일을 평소 기록하지 않아 확인일 경과 규칙을 뺐습니다. FU-09로 대체합니다.
- **FU-07** 전용 Slack 앱(OpsFlow)이 봇 토큰(`chat:write`)으로 고객사별 내부 Slack 채널에 보내며, 채널은 채널 ID로 찾습니다. 공통 채널은 두지 않습니다. 봇 토큰은 n8n 자격 증명에만, 채널 ID는 비공개 DB에만 두고 저장소·Jira·실행 기록 내보내기에 넣지 않습니다. *(2026-12-14 수정, 이전에는 웹훅으로 테스트 채널 한 곳)*
- **FU-08** SR 스페이스 없이 요청 쪽을 먼저 구축하고 검증합니다. SR 다음 조치 기한과 연결 건 묶음 알림(FU-01, FU-04)은 SR Jira 스페이스가 생긴 뒤 진행합니다.
- **FU-09** 요청 쪽 규칙은 두 가지입니다. 담당자가 없는 미완료 요청, 3영업일 동안 Jira 업데이트가 없는 미완료 요청.
- **FU-10** 경로가 등록되지 않은 고객사, 봇이 들어가 있지 않은 채널, 전송 실패는 Slack에 보내지 않고 실행마다 비공개 DB와 n8n 실행 목록에 기록합니다.
- **FU-11** n8n이 Jira에 쓰는 것이 이슈 생성뿐이고 알림은 Slack에만 쓰는 동안에는 Jira의 `updated` 값을 마지막 업데이트로 봅니다. n8n이 Jira에 댓글·동기화 등을 쓰게 되면 변경 이력을 기준으로 바꾸고 n8n이 기록한 변경을 뺍니다. 전용 연동 계정을 만들 수 없어 Jira 호출은 한 사람의 API 토큰을 쓰며, 계정으로는 사람과 자동화를 구분할 수 없습니다.

#### 3. Oracle SR 아카이브

- **SR-01** 승인된 OCI 테넌시 한 곳의 Support 메뉴에서 보이는 SR 목록·상세·대화 전체를 별도 내부 Jira SR 스페이스로 단방향 동기화합니다.
- **SR-02** Jira SR 스페이스는 팀 내부 아카이브이자 고객 요청 Jira에서 링크로 참고하는 곳입니다. 실시간 확인, 실제 답변, 상태 변경은 운영자가 MOS(My Oracle Support)에서 직접 합니다. Jira → MOS 쓰기와 고객 요청 상태 연동은 하지 않습니다.
- **SR-03** 대화 메시지는 본문 전체, 순서, 원 작성자, 원 시각을 가능한 원형 그대로 보존합니다. AI 요약이나 발췌로 원문을 대신하지 않습니다.
- **SR-04** 첨부·이미지·표는 API가 실제로 어디까지 제공하는지 별도로 검증하고, 항목마다 일치 / 미제공 / 미검증으로 기록합니다.
- **SR-05** 메타데이터만 들어간 상태는 완료가 아닙니다. 원문을 확보하지 못하면 범위를 줄이기 전에 소유자에게 알리고 결정을 받습니다. 본문만 가능한 경우 MOS 링크를 포함한 텍스트 보관안은 소유자가 결정합니다.
- **SR-06** SR 하나는 Jira 이슈 하나이며 테넌시 + SR 번호로 매핑합니다. 원본 메시지 하나는 Jira 댓글 하나이며 원본 활동 ID로 중복을 막습니다.
- **SR-07** 같은 SR 안의 메시지는 순서대로 처리합니다. 다른 SR은 필요하면 제한된 병렬로 처리합니다.
- **SR-08** Jira 시스템 필드에 원 작성자·시각을 넣을 수 있다고 가정하지 않습니다. 가져온 계정·시각과 원본 작성자·시각을 구분해 표시합니다.
- **SR-09** 조회 실패나 누락을 종료 또는 삭제로 해석하지 않습니다.
- **SR-10** 실시간보다 초기 백필 + 주기적 증분 동기화를 우선 검토합니다. 일반 답변이 목록의 갱신 시각을 실제로 바꾸는지 확인하기 전에는 시간 필터만 믿지 않습니다.
- **SR-11** PostgreSQL에는 매핑, 체크포인트, 재처리 상태만 두고 대화 원문을 중복 저장하지 않습니다.
- **SR-12** 파일, 긴 본문, 줄바꿈, 한국어, 중복을 가상 데이터로 왕복 검증합니다. 조용히 잘라내지 않습니다.
- **SR-13** n8n과 분리된 Python/OCI SDK 서비스로 전용 읽기 전용 계정을 사용합니다. 별도 서버에 올리는 방안과 기존 파일럿 Docker Compose의 독립 서비스로 올리는 방안을 비교합니다.
- **SR-14** 개발 환경에서 읽기 전용 조회를 먼저 확인합니다. 그 확인과 소유자 승인 전에는 서비스 배포, Jira 생성, 대량 백필을 시작하지 않습니다.

#### 4. 파일럿과 확장

- **PX-01** 확장 전에 승인된 고객사 한 곳에서 제한된 파일럿을 합니다.
- **PX-02** 규칙 기반 알림을 먼저 켭니다. 이후 AI가 승인된 데이터만으로 다음 담당 주체·조치·근거·확인일을 제안할 수 있습니다.
- **PX-03** Jira 등록, SR 동기화, 알림은 각각 독립적으로 멈출 수 있어야 합니다.
- **PX-04** 확장 시 고객사를 추가하고, 기존 JSM 요청은 원본 ID로 중복을 막는 입력 전용으로만 연동합니다.

### 원칙

- **PR-01** 고객 요청 Jira와 SR Jira는 별도 스페이스이며 링크로만 연결합니다. 서로 자동으로 종료하거나 기한을 초기화하지 않습니다. SR에 답변이 왔다고 고객 응대가 끝난 것은 아닙니다.
- **PR-02** 고객·벤더 응대, 상태 변경, 종료는 엔지니어가 합니다. AI는 제안만 하고 실행하지 않습니다.
- **PR-03** 공개 저장소에는 가상 데이터와 공개 가능한 문서만 둡니다. [SECURITY.md](../SECURITY.md#한국어)를 따릅니다.
- **PR-04** 실데이터는 고객·회사 승인과 처리 리전·저장·보존·열람 권한 확인 후에만 사용합니다.
- **PR-05** n8n 편집기, 폼, DB를 외부에 공개하지 않습니다.

### 범위 밖

- 메일함·메신저 자동 수집, 고객·벤더 자동 답장
- MOS 또는 고객용 JSM에 쓰기
- 두 Jira 스페이스 사이의 자동 종료나 상태 연동

### 변경 이력

| 날짜 | 변경 |
| --- | --- |
| 2026-12-15 | 1A 메일 파일 접수 추가(ML-01~10): 엔지니어가 고른 `.eml`·`.msg` 파일, 첫 메일만 등록, 메일 제목 필드, 첨부와 원본 파일 Jira 첨부, 헤더와 인용 블록 대조에 GenAI 활용. IN-01·IN-06 수정. 메일함 연결은 계속 범위 밖. |
| 2026-12-14 | 요청 쪽 알림을 평일 9시 아침 브리핑으로 바꾸고 조건에 걸린 이슈를 매번 다시 보냄(FU-05 예외). |
| 2026-12-14 | 요청 쪽 후속 알림 결정 반영: 규칙은 담당자 없음과 3영업일 Jira 업데이트 없음(FU-02 수정, FU-09), FU-06 폐기, 공통 채널 없이 전용 봇으로 고객사별 채널에 전송(FU-07 수정, FU-10), `updated` 기준과 개인 토큰 제약(FU-11). |
| 2026-12-14 | 소유자 요청으로 지연 알림(Phase 5B)을 SR 아카이브보다 먼저 진행하고 요청 쪽부터 시작하도록 변경. FU-06~08(미배정·확인일 경과 감지, Slack 테스트 채널, 요청 쪽 우선) 추가. |
| 2026-12-13 | 최초 작성. 인수인계 메모의 목표를 정리하고 Phase 6 SR 아카이브의 대화 원문 보존 목표를 반영함. 구축 계획의 Phase 6은 아직 메타데이터 우선 동기화로 적혀 있어 별도로 맞출 예정. |
