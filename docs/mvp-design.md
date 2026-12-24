# Single-customer MVP design

[English](#single-customer-mvp-design) · [한국어](#한국어)

See the [phased OCI rollout plan](oci-rollout-plan.md) for deployment order, exit criteria and the Korean guide.

## 1. Preflight

- Reuse the original private n8n/PostgreSQL Compose project, not the restore drill. See the [restore drill](phase-2-restore-drill.md) for how the two deployments differ.
- Prepare an internal Jira test space for requests and, when testing SR sync, a separate internal SR test space. n8n calls Jira as the Atlassian service account `opsflow-bot` through `api.atlassian.com/ex/jira/<cloudId>` with scoped API tokens, so the reporter is that account rather than a person, and a separate token with granular read scopes lists the assignee group. The tokens expire and are rotated on a schedule ([Phase 3](phases/phase-3.md#311-rotate-the-service-account-tokens)). Limit access through token scopes and space permissions. Confirm create metadata, required fields, reporter, visibility, and notification recipients with test accounts before enabling writes.
- Register into one configured Jira space. Several customers can be connected. Synthetic cases may exercise multiple Customer options from Jira create metadata. A filter is not a permission boundary.

## 2. Engineer-initiated intake

`Internal form → AI draft → Jira metadata → editable review → validate fields → reserve intake ID → Jira create → save Jira key`

The form is a static [intake web page](../web/intake/README.md) served by the `frontend` nginx service of the Compose project. At first it is bound to the VM's loopback address and engineers reach it through the same approved SSH forwarding as the n8n editor. From Phase 7 an OCI API Gateway limited to company IP ranges takes HTTPS and forwards to nginx on the VM's private address ([Phase 7 guide](phases/phase-7.md)). nginx forwards only `/api/intake/v1/draft` and `/api/intake/v1/submit` to two n8n webhook workflows (`opsflow-intake-draft-api`, `opsflow-intake-submit-api`) and adds a header credential kept in the private `.env`. The draft API returns the AI draft, the current Customer and origin choices, the active members of the team Jira group as assignee choices, the default start date and the intake ID. The submit API validates every field again, checks the chosen assignee against the same group, resolves option IDs from current Jira metadata, reserves the intake ID and creates the issue. The page never resends a submission whose outcome is unknown.

Input: stable submission ID, source category (`email`, `messaging`, or `phone`), and selected free text or call notes. For `messaging`, an optional platform field can record Google Chat, KakaoTalk, SMS, or another service. All share the same intake path. Exclude attachments, quoted threads, and signatures from the initial workflow. Start with synthetic fixtures and mock inference before testing an approved model. No automatic mailbox or messaging ingestion, forwarding, or JSM writes.

Use one structured inference call. AI proposes a title, explicitly stated customer and contact, and a variable list of labeled bullets; each bullet is independently editable in the review form. No fixed symptom/request pair is required. A missing or ambiguous customer is not guessed, and the AI does not choose the destination. Load current Customer and origin options from Jira create metadata. Use the opening submission date in the business timezone as an editable default, not a planned maintenance date. Preserve selected source text separately in the issue description. For pasted text, direct attachment ingestion and inline media conversion are deferred; mail files follow [section 2A](#2a-mail-file-intake-designed-not-built).

The default dry run never calls Jira create. Only after human approval and when explicitly enabled, a separate sandbox write path reserves a durable unique submission ID in the OpsFlow database before attempting create. Include the correlation ID in Jira and store the returned issue key. If a response is lost after a possible write, mark the outcome unknown and reconcile by correlation ID before retrying; do not blindly retry an ambiguous create or claim exactly-once delivery across systems.

## 2A. Mail-file intake (designed, not built)

Requirements ML-01 to ML-10. *Status (2026-12-18): step 1, reading the file in the browser, is written ([guide 5C.8](phases/phase-5c.md#5c8-read-mail-files-in-the-intake-web)); exact matching against `mail_message` (same mail, reply headers, quoted blocks) and the submit-time duplicate guard are written ([guide 5C.9 to 5C.13](phases/phase-5c.md#5c9-check-the-mail-table)); uploading attachments and inline images to the new issue is written ([guide 5C.14](phases/phase-5c.md#5c14-upload-the-mail-files-to-the-new-issue)). These are in operation (2026-12-22). GenAI, candidates, linking and mail fields are not built.* The engineer drops a saved mail file instead of pasting text; everything after the review screen reuses the intake path above.

`Mail file (.eml/.msg) → parse in browser → header match (code) → structure analysis (GenAI) → quoted-block match (code) → candidate ranking (GenAI, only without an exact match) → draft from the new part (existing GenAI call) → review with verdict and evidence → create, upload attachments, store mail details`

1. **Browser.** The intake web parses `.eml` with `postal-mime` and `.msg` with `@kenjiuno/msgreader`, bundled into one file loaded only when a mail file is dropped ([`assets/vendor/`](../web/intake/assets/vendor/), no CDN). Until step 2 exists, the page also splits off quoted earlier mails with rules for the two known formats and shows a rule-based note (reply headers, subject prefix, quoted blocks). It extracts headers (`Message-ID`, `In-Reply-To`, `References`, `From`, `To`, `Cc`, `Date`, `Subject`), the text body (HTML converted to text when there is no text part) and every file part. Files stay in the browser until submit.
2. **Analyze API** (`/api/intake/v1/mail-analyze`, workflow `opsflow-intake-mail-analyze-api`). Code first compares `In-Reply-To` and `References` with the stored Message-IDs. An exact match returns *reply to `<ISSUE_KEY>`* without calling GenAI.
3. **GenAI structure analysis.** One structured call returns: the newly written part, each quoted header block (sender, sent time as written, subject), the mail kind (first, reply, forward, reply with a new request, unclear) and a one-line reason. Code keeps a quoted value only if it occurs verbatim in the body, parses the time (business timezone when none is given) and compares sender, normalised subject and minute with stored mails.
4. **Candidates.** Without an exact match, a Jira search lists recent open issues of the same customer or sender domain, and a second GenAI call ranks whether each is the same case, with a reason. Ranking is advice only.
5. **Draft.** For a first mail, the existing draft call runs on the newly written part only. The start date comes from `Date`. For an outbound first mail (our domain), the contact is proposed from the recipients and the origin as one where we contacted the customer first.
6. **Review screen.** A banner shows the verdict and evidence, for example *reply to `<ISSUE_KEY>`: a quoted block matches the sent time and subject*. Choices: register as new, link to an existing issue, skip. A file list (inline images included) and the original mail file; all listed files are uploaded, with no per-file choice; pictures found only in an earlier mail are listed only when the quoted mails are included (2026-12-24).
7. **Submit.** After the issue is created as today, the submit API sets `메일 Message-ID` (the subject is only in the description, 2026-12-24), and writes one `mail_message` row per mail. The page then sends the listed attachments and inline images one by one to the attach API, which uploads them with `POST /rest/api/3/issue/{key}/attachments` (header `X-Atlassian-Token: no-check`). The original mail file is not uploaded. *Link* writes only the `mail_message` row for the chosen issue.

**Stored per mail (`mail_message`, private database):** Message-ID, customer, sender address, sent time, normalised subject, Jira key, role (`first` or `linked`), created time. No bodies or files. The same mail and its replies are refused only for the customer they were registered for; the submit API checks this again for the chosen customer.

**Subject normalisation:** strip leading `RE:`, `Re:`, `FW:`, `Fw:`, `Fwd:`, `회신:`, `전달:`, `답장:` with or without a following space and repeated (for example `FW:Re:`); trim spaces. Bracketed tags such as `[테스트]` are kept.

**Quoted header formats seen so far** (synthetic test mails, 2026-12-15; results in the [rollout plan](oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file)):

| Sender | Format | Time precision |
| --- | --- | --- |
| Groupware webmail (reply and forward) | `보내는사람 :` / `받는사람 :` / `보낸 날짜 : YYYY-MM-DD HH:MM:SS` / `제목 :` | Seconds, no timezone |
| Outlook 16, English UI (forward) | `From:` / `Sent: <Weekday>, <Month> <D>, <YYYY> <h:mm> <AM/PM>` / `To:` / `Subject:` | Minutes, no timezone |

Other clients and languages (for example Korean-language Outlook) are not yet seen; the GenAI step is there so that new formats do not need a new rule first.

## 3. Customer issue follow-up

- Record actual customer replies (time, channel and summary). Track assignee, status, last meaningful progress, next action, next check date, and the party being waited on. Use Jira views and scheduled rules to surface unassigned work, overdue checks, and no meaningful progress for a configurable period (request side: three business days with no update). Automation edits and SR sync must not reset the progress clock. Request and SR clocks run separately, including for unlinked items. If both linked records need action, combine the alert, not the clocks or Jira statuses.
- Honor a recorded reply commitment or next check date. Before the due date, a legitimate waiting state is not evidence of inaction.
- AI can suggest next actor, action, evidence, and next check based on the selected issue's approved context. If evidence is incomplete, ask for verification instead of asserting a missing action. Suppress duplicate reminders for the same unresolved interval. Only approved internal recipients receive alerts.
- Later, compare authorized historical cases or approved anonymized summaries, distinguishing similarities from evidence of the same cause. A human owns customer communications, transitions, and closure.

## 4. Oracle SR sync and follow-up

- Independently preflight `ListIncidents` / `GetIncident` with the actual approved read-only identity for one tenancy. Verify visibility of metadata and of timestamped conversation history separately; metadata access alone is not evidence of conversation access.
- A scheduled Python job using the OCI SDK writes approved metadata (SR number, title if approved, Oracle status, update time, source link) to a separate internal Jira SR space. Upsert by tenancy + SR number; track progress and failures independently. Do not infer closure from an absent record or failed poll. Do not copy attachments, modify Oracle, or auto-close a linked customer issue. Engineers link related Jira records after verifying the customer.
- In a separate n8n review workflow, a new reply or a due check can trigger analysis of approved conversation excerpts and linked Jira progress. Suggest MSP action, wait with a next-check date, vendor follow-up after an agreed deadline (or team-defined threshold), or manual verification. Quote or reference the evidence, not just the current Oracle status. If automated conversation access is unavailable, keep metadata sync and test the review via approved, manually supplied excerpts.
- Customer-facing JSM remains unchanged. A later source-only integration may bring selected JSM requests into the internal Jira issue space.

## 5. Acceptance checks

| Case | Expected result |
| --- | --- |
| Synthetic email, messenger (Google Chat, KakaoTalk, SMS, and another service), and phone inputs | Same fixed test destination, with a reviewer-confirmed customer from Jira's option list. |
| Customer request vs. proactive OCI notice | The communication channel is written for both; the origin shows who made first contact. Summary bullet labels follow the content. |
| Dry run, invalid AI response, or uncertain duplicate | No automatic Jira create. |
| Replayed submission or lost create response | One issue for the same submission; unknown outcome reconciled before retry. |
| Only automation updated an eight-day-old issue | It remains eligible for follow-up; an agreed future check is respected. |
| Only one linked record needs follow-up | Notify only for that record. Neither record resets the other's timer. |
| SR reread, source state changes, or poll fails | One Jira SR per source key; known changes sync; failure never implies closure. |
| Oracle requests logs vs. misses a promised reply | Suggest MSP preparation vs. vendor follow-up; do not send a reply. |
| Missing evidence or inaccessible SR conversation | Flag for review or use the approved manual-input path. |
| Public export or logs | No client identifiers, raw messages, secrets, attachments, or execution data. |

Keep AI provider inputs versioned and limited to approved data. The model has no write access. Deployment instructions and restore evidence remain historical; this document is not evidence of live integrations.

---

## 한국어

배포 순서와 단계별 완료 기준은 [OCI 상세 구축 계획](oci-rollout-plan.md#한국어)을 참고하세요.

### 1. 사전 확인

- 복원 테스트 프로젝트가 아니라 원본 n8n·PostgreSQL Compose 프로젝트를 사용합니다. 차이는 [복원 검증 문서](phase-2-restore-drill.md#한국어)에 있습니다.
- 내부 Jira 요청 테스트 스페이스를 준비하고, SR 동기화용 테스트 스페이스는 별도로 둡니다. n8n은 Atlassian 서비스 계정 `opsflow-bot`의 범위 지정 API 토큰으로 `api.atlassian.com/ex/jira/<cloudId>`를 호출하므로 보고자는 사람이 아니라 이 계정이고, 담당자 그룹 조회는 Granular 읽기 범위를 가진 별도 토큰으로 합니다. 토큰은 만료되므로 정해진 주기로 교체합니다([Phase 3](phases/phase-3.md#311-서비스-계정-토큰-교체)). 접근은 토큰 범위와 스페이스 권한으로 제한합니다. 쓰기 전 테스트 계정으로 생성 메타데이터·필수 필드·보고자·열람 범위·알림 수신자를 확인합니다.
- 등록할 Jira 스페이스는 하나로 고정합니다. 고객사는 여러 곳을 연결할 수 있습니다. 가상 시험에서는 Jira 생성 메타데이터에 있는 여러 고객사 옵션을 사용할 수 있습니다. 필터는 접근 권한을 대신하지 않습니다.

### 2. 엔지니어가 시작하는 접수

`내부 폼 → AI 초안 → Jira 메타데이터 조회 → 검토 폼 → 등록값 검증 → 접수 ID 선점 → Jira 등록 → Jira 키 저장`

폼은 Compose 프로젝트의 `frontend` nginx 서비스가 제공하는 정적 [접수 웹](../web/intake/README.md#한국어)이며, 처음에는 VM의 루프백 주소에만 열리고 엔지니어는 n8n 편집기와 같은 승인된 SSH 포워딩으로 접속합니다. Phase 7부터는 회사 IP 대역만 허용한 OCI API Gateway가 HTTPS로 받아 VM 사설 주소의 nginx로 넘깁니다([Phase 7 가이드](phases/phase-7.md#한국어)). nginx는 `/api/intake/v1/draft`, `/api/intake/v1/submit` 두 경로만 n8n Webhook 워크플로(`opsflow-intake-draft-api`, `opsflow-intake-submit-api`)로 넘기고, 비공개 `.env`에 둔 헤더 인증값을 붙입니다. 초안 API는 AI 초안, 현재 고객사·발생 경로 선택지, 팀 Jira 그룹의 활성 멤버(담당자 선택지), 시작일 기본값, 접수 ID를 돌려줍니다. 등록 API는 모든 값을 다시 검증하고, 고른 담당자가 같은 그룹에 있는지 확인하고, 현재 Jira 메타데이터로 옵션 ID를 찾고, 접수 ID를 선점한 뒤 이슈를 만듭니다. 결과가 불명확한 제출은 웹에서 다시 보내지 않습니다.

입력은 재시도에도 유지되는 접수 ID, 유입 구분(`email`, `messaging`, `phone`), 선택한 원문 또는 통화 메모입니다. 메신저는 Google Chat·카카오톡·문자 등의 플랫폼을 선택 항목으로 기록할 수 있습니다. 초기에는 첨부, 인용된 이전 대화, 서명을 제외합니다. 가상 입력과 모의 응답으로 시작한 뒤 승인된 모델을 검증합니다. 자동 수집·메일 전달·JSM 쓰기는 하지 않습니다.

AI는 한 번의 구조화된 호출로 제목, 원문에 명시된 고객사·고객담당자, 내용에 맞는 요약 불릿을 제안합니다. 증상·요청사항 두 항목을 강제하지 않고, 검토 폼에서 각 불릿을 따로 수정할 수 있습니다. 불명확한 고객사는 추측하지 않으며 AI가 등록 목적지를 정하지 않습니다. 고객사·발생 경로는 Jira 생성 메타데이터의 선택지를 사용합니다. 시작일은 업무 시간대 기준 첫 폼 제출일을 기본값으로 두되 검토자가 수정합니다. 붙여넣은 원문은 Jira 설명 아래에 별도로 보존하고, 붙여넣기 경로의 자동 첨부와 인라인 이미지 변환은 보류합니다. 메일 파일은 [2A](#2a-메일-파일-접수-설계-미구축)를 따릅니다.

기본 드라이런은 Jira를 생성하지 않습니다. 담당자가 승인하고 테스트 쓰기를 명시적으로 켠 경우에만 OpsFlow DB에서 고유 접수 ID를 선점한 뒤 등록을 시도합니다. Jira에는 대조용 ID를 남기고 반환된 이슈 키를 저장합니다. Jira가 요청을 처리했을 가능성이 있는데 응답을 받지 못했다면 결과를 미확정으로 두고 대조한 뒤에만 재시도합니다. 시스템 간 정확히 한 번 전달된다고 가정하지 않습니다.

### 2A. 메일 파일 접수 (설계, 미구축)

요구사항 ML-01~10. *상태(2026-12-18): 1단계인 브라우저에서 파일 읽기 작성([가이드 5C.8](phases/phase-5c.md#5c8-접수-웹에서-메일-파일-읽기)). `mail_message`와의 정확 대조(같은 메일, 회신 헤더, 인용 블록)와 등록 시 중복 방지 작성([가이드 5C.9~5C.13](phases/phase-5c.md#5c9-메일-기록-테이블-확인)). 새 이슈에 첨부와 본문 이미지 올리기 작성([가이드 5C.14](phases/phase-5c.md#5c14-메일-파일을-새-이슈에-첨부로-올리기)). 이들은 운영 중(2026-12-22). GenAI, 후보, 연결, 메일 필드는 미구축.* 엔지니어가 원문을 붙여넣는 대신 저장한 메일 파일을 끌어다 놓습니다. 검토 화면 이후는 위 접수 경로를 그대로 씁니다.

`메일 파일(.eml/.msg) → 브라우저에서 분석 → 헤더 대조(코드) → 구조 분석(GenAI) → 인용 블록 대조(코드) → 후보 순위(GenAI, 정확히 맞는 건이 없을 때만) → 새로 쓴 부분으로 초안(기존 GenAI 호출) → 판정과 근거를 보여 주는 검토 → 등록, 첨부 업로드, 메일 정보 저장`

1. **브라우저.** 접수 웹이 `.eml`은 `postal-mime`, `.msg`는 `@kenjiuno/msgreader`로 읽습니다. 두 라이브러리는 파일 하나로 묶어 메일 파일을 놓았을 때만 불러옵니다([`assets/vendor/`](../web/intake/assets/vendor/), CDN 없음). 2단계가 생기기 전까지는 페이지가 알려진 두 형식의 규칙으로 인용된 이전 메일을 떼어 내고, 규칙 기반 안내(회신 헤더, 제목 접두어, 인용 블록)를 보여 줍니다. 헤더(`Message-ID`, `In-Reply-To`, `References`, `From`, `To`, `Cc`, `Date`, `Subject`), 텍스트 본문(텍스트 파트가 없으면 HTML을 텍스트로 변환), 모든 파일 파트를 꺼냅니다. 파일은 등록 때까지 브라우저에 둡니다.
2. **분석 API**(`/api/intake/v1/mail-analyze`, 워크플로 `opsflow-intake-mail-analyze-api`). 먼저 코드가 `In-Reply-To`·`References`를 저장된 Message-ID와 비교합니다. 정확히 맞으면 GenAI를 부르지 않고 *`<ISSUE_KEY>`의 회신*으로 돌려줍니다.
3. **GenAI 구조 분석.** 구조화된 호출 한 번으로 새로 쓴 부분, 인용 머리글 블록마다 보낸 사람·보낸 시각(적힌 그대로)·제목, 메일 성격(첫 메일, 회신, 전달, 회신이지만 새 요청, 불확실)과 근거 한 줄을 받습니다. 코드는 인용 값이 본문에 글자 그대로 있을 때만 쓰고, 시각을 해석한 뒤(시간대가 없으면 업무 시간대) 발신자, 정규화한 제목, 분 단위 시각을 저장된 메일과 비교합니다.
4. **후보.** 정확히 맞는 건이 없으면 같은 고객사나 발신 도메인의 최근 미완료 이슈를 Jira에서 찾고, 두 번째 GenAI 호출로 같은 건일 가능성의 순위와 이유를 받습니다. 순위는 참고용입니다.
5. **초안.** 첫 메일이면 기존 초안 호출에 새로 쓴 부분만 넣습니다. 시작일은 `Date`에서 가져옵니다. 우리가 보낸 첫 메일(우리 도메인)이면 고객담당자는 수신자에서, 발생 경로는 우리가 먼저 연락한 경우로 제안합니다.
6. **검토 화면.** 위쪽에 판정과 근거를 보여 줍니다. 예: *`<ISSUE_KEY>`의 회신으로 보임: 인용 블록의 보낸 시각과 제목 일치*. 선택지는 새 건으로 등록, 기존 이슈에 연결, 건너뛰기입니다. 파일 목록(인라인 이미지 포함)과 원본 메일 파일을 보여 주고, 파일별로 고르지 않고 목록의 파일을 모두 올립니다. 이전 메일에만 있는 사진은 이전 메일 인용을 넣을 때만 목록에 나옵니다(2026-12-24).
7. **등록.** 지금처럼 이슈를 만든 뒤 등록 API가 `메일 Message-ID`를 채우고(제목은 설명에만 둠, 2026-12-24), 메일마다 `mail_message` 한 줄을 씁니다. 이어서 페이지가 목록의 첨부와 본문 이미지를 하나씩 첨부 API로 보내고, 첨부 API가 `POST /rest/api/3/issue/{key}/attachments`(헤더 `X-Atlassian-Token: no-check`)로 올립니다. 원본 메일 파일은 올리지 않습니다. *연결*을 고르면 고른 이슈에 대한 `mail_message` 한 줄만 씁니다.

**메일마다 저장하는 값(`mail_message`, 비공개 DB):** Message-ID, 고객사, 발신자 주소, 보낸 시각, 정규화한 제목, Jira 키, 역할(`first` 또는 `linked`), 기록 시각. 본문과 파일은 저장하지 않습니다. 같은 메일과 그 회신은 그 메일을 등록한 고객사로만 거절하고, 등록 API가 고른 고객사로 다시 확인합니다.

**제목 정규화:** 맨 앞의 `RE:`, `Re:`, `FW:`, `Fw:`, `Fwd:`, `회신:`, `전달:`, `답장:`을 뒤에 공백이 있든 없든, 반복되든(예: `FW:Re:`) 모두 떼고 앞뒤 공백을 지웁니다. `[테스트]` 같은 대괄호 태그는 남깁니다.

**지금까지 확인한 인용 머리글 형식** (가상 테스트 메일, 2026-12-15. 결과는 [구축 계획](oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록)):

| 보낸 곳 | 형식 | 시각 단위 |
| --- | --- | --- |
| 그룹웨어 웹메일(회신·전달) | `보내는사람 :` / `받는사람 :` / `보낸 날짜 : YYYY-MM-DD HH:MM:SS` / `제목 :` | 초, 시간대 없음 |
| Outlook 16 영문 화면(전달) | `From:` / `Sent: <요일>, <월> <일>, <연도> <h:mm> <AM/PM>` / `To:` / `Subject:` | 분, 시간대 없음 |

다른 메일 프로그램과 언어(예: 한국어 Outlook)는 아직 보지 못했습니다. 새 형식이 나와도 규칙을 먼저 추가하지 않아도 되도록 GenAI 단계를 둡니다.

### 3. 고객 요청 후속 관리

- 실제 고객 답변(시각·채널·요약), 담당자, 상태, 마지막 실질 진행, 다음 조치·확인일, 누구의 답을 기다리는지 기록합니다. Jira 보기와 예약 규칙으로 미배정·확인일 경과·실질 진행 없음(요청 쪽은 3영업일 동안 업데이트 없음)을 찾습니다.
- 기록된 답변 약속이나 확인일을 우선합니다. 아직 기한 전이면 정상적인 대기로 봅니다. 자동 처리나 SR 동기화는 고객 요청의 진행 시점을 갱신하지 않습니다. 요청·SR은 각각 기한을 확인하고, 모두 조치가 필요한 연결 건만 알림을 묶습니다. 이슈 상태와 기한 자체는 합치지 않습니다.
- AI는 승인된 자료에 근거해 다음 담당 주체·조치·근거·확인일을 제안합니다. 근거가 부족하면 확인이 필요하다고 알립니다. 해결되지 않은 같은 기간의 알림은 중복 발송하지 않으며 승인된 내부 수신자에게만 전달합니다.
- 과거 사례 비교는 권한이 있거나 승인된 익명 자료에 한합니다. 유사성이 원인이 같다는 증거는 아닙니다. 고객 소통, 상태 변경 및 종료는 사람이 결정합니다.

### 4. Oracle SR 동기화 및 후속 관리

- 승인된 테넌시 한 곳에서 읽기 전용 계정으로 `ListIncidents`와 `GetIncident`를 시험합니다. 메타데이터와 시각이 포함된 대화 기록은 접근 가능 여부를 각각 확인합니다.
- Python·OCI SDK 예약 작업은 승인된 메타데이터(SR 번호, 허용 시 제목, Oracle 상태, 갱신 시각, 원본 링크)를 내부 Jira SR 스페이스에 동기화합니다. 테넌시와 SR 번호를 기준으로 기존 건을 갱신하거나 새로 만들고, 진행과 실패를 따로 기록합니다. 조회 결과에 없거나 작업이 실패해도 종료로 판단하지 않습니다. 첨부 복사·Oracle 쓰기·연결된 고객 이슈 자동 종료는 하지 않습니다. 대상 고객사를 확인한 뒤 담당자가 Jira 링크를 연결합니다.
- 별도 n8n 워크플로는 새 답변 또는 확인 기한에 맞춰 승인된 대화 발췌와 연결된 Jira 진행 상황을 검토합니다. MSP 조치, 다음 확인일까지 대기, 약속한 기한이나 팀 기준 경과 후 벤더 재문의, 수동 확인을 근거와 함께 제안합니다. 대화 자동 조회가 안 되면 메타데이터 동기화를 유지하고 승인된 수동 발췌로 검증합니다.
- 기존 JSM은 그대로 운영합니다. 향후 적격 JSM 접수 건을 내부 Jira로 가져오는 입력 연동만 추가할 수 있습니다.

### 5. 검증 기준

| 사례 | 기대 결과 |
| --- | --- |
| 가상 메일·메신저·통화 메모 입력 | 같은 테스트 목적지에 등록하고 Jira 선택지에서 고객사를 확인합니다. |
| 고객 요청과 OCI 선제 안내 비교 | 두 경우 모두 소통 채널을 넣고, 누가 먼저 연락했는지는 발생 경로로 구분합니다. 요약 불릿 항목은 내용에 맞게 바꿉니다. |
| 드라이런, 잘못된 AI 응답, 불명확한 중복 | Jira를 자동 생성하지 않습니다. |
| 동일 접수 재전송 또는 생성 응답 유실 | 동일 접수당 이슈 한 건만 허용하고 결과 미확정 시 대조부터 합니다. |
| 오래된 이슈에 자동화 갱신만 있음 | 후속 확인 대상으로 남고, 아직 유효한 약속은 지킵니다. |
| 연결된 두 건 중 한쪽만 조치 필요 | 해당 건만 알리고 상대 건의 기한은 바꾸지 않습니다. |
| SR 재조회·상태 변경·조회 실패 | 원본 키당 한 건을 유지하고 확인된 변경만 반영합니다. 실패를 종료로 판단하지 않습니다. |
| Oracle의 로그 요청 또는 답변 약속 지연 | 각각 MSP 자료 준비 또는 벤더 재문의를 제안하고, 자동으로 답장은 보내지 않습니다. |
| 대화 접근 불가 또는 근거 부족 | 수동 검토로 보내거나 승인된 발췌를 이용합니다. |
| 공개용 내보내기·로그 | 고객 식별자, 원문, 인증 정보, 첨부, 실행 데이터를 포함하지 않습니다. |

AI 입력 형식은 버전으로 관리하고 승인된 데이터만 사용합니다. 모델에는 쓰기 권한을 주지 않습니다. 배포·복원 기록은 설치 이력이며 실제 연동 성공의 증거가 아닙니다.
