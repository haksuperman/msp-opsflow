# OpsFlow: phased OCI rollout

[English](#opsflow-phased-oci-rollout) · [한국어](#한국어)

This is an implementation plan, not deployment evidence. Start with one pilot customer and the existing private OCI Compute instance. Jira is the record of customer requests and responses. Oracle Support is the record of SR activity. Two internal Jira spaces expose those records separately; links are optional and do not change either record's state.

## Phase 0–2: retain the verified baseline

Reuse the approved pilot deployment. Phase 2 verified n8n, PostgreSQL and a restore drill. Later pilot results are listed under Phase 4 and Phase 5A.

## Phase 3: prepare the private pilot

1. Identify the original Compose project and the active test endpoint using the team's private runbook. Do not develop on the isolated restore deployment or reinitialize the pilot.
2. Verify that a second engineer can use the form through approved private access without sharing the owner account. Confirm approved egress for internal tooling and the selected model endpoint without making the editor, form or database publicly reachable.
3. Prepare internal Jira test spaces for requests and SRs. Confirm allowed issue types, required fields, Customer and source fields, visibility, notifications, and how to link work items. Verify access with scoped test identities; a Customer filter is not an access boundary. Keep database roles and credentials separate for n8n, OpsFlow state and the SR worker. Name an approved internal destination for test alerts.
4. Before real data, check successful, forced-failure, and waiting-review executions with a synthetic marker. Inspect what reaches execution history, logs, database and backups. Approve retention, access, deletion and inference region with the data owner. Keep real identifiers, credentials, customer content, workflow exports with pinned data, and internal traces out of Git. See the [public repository rules](../SECURITY.md).

**Exit:** the original pilot is identified, sandbox and private access are confirmed, and no production writes or live alerts are enabled. Mock development can start while provider and SR permissions are pending.

## Phase 4: build a no-write intake preview

- Use the existing n8n Form Trigger and a Form page for preview/edit. The engineer chooses email, messaging (optional platform, e.g. SMS or KakaoTalk), or phone, then pastes selected text or types a call note. No monitoring, forwarding, mailbox access or customer-facing JSM automation is required.
- Start with a stub, then use one structured call via HTTP Request to an approved model. A candidate is OCI Generative AI Responses API in a data-owner-approved region, using a dedicated GenAI project and scoped credentials. Verify model availability, schema support and Korean extraction quality in the tenancy before use. No LangGraph, additional web service, retrieval system, model tools or chat memory is needed for the MVP.
- Use a versioned schema for title, category, affected service, symptom, observed time, impact, request, supporting excerpts and unknowns. No inferred cause, priority or assignee. JavaScript validation checks schema, excerpts and required fields, maps to allowlisted Jira field/option IDs, and fixes pilot customer and destination outside the model. Route multiple requests, uncertain duplicates, missing required evidence or invalid output to review. Leave optional unknowns blank. Revalidate edits after approval; model output and pasted messages cannot authorize writes.
- Test 15–20 synthetic inputs in Korean across sources, including ambiguity, duplicate candidates, and model failure. Record per-field agreement and review edit rates. Wrong destinations, fabricated facts, or unauthorized/duplicate writes block rollout.

**Verified (2026-12-09):** One synthetic request reached the editable review form through OCI Generative AI. The review form returned the engineer’s edited values. The broader 15–20 case evaluation remains open.

**Exit:** a reviewer can edit a grounded preview and the workflow makes zero Jira create calls.

## Phase 5A: create test issues after review

**Verified (2026-12-09):** A standalone n8n HTTP Request created one synthetic Jira issue using a fixed JSON body. Jira displayed the summary, description, customer, customer contact, start date, and origin. An optional secondary assignee and the inbound request channel were left unset for the proactive notice.

**Next:** Connect Jira creation after the editable review form in test mode. Change the draft title during review and verify the Jira issue uses the submitted title. Then test the approval gate, duplicate submissions and uncertain create responses. The standalone POST does not complete Phase 5A.

Enable only the sandbox write gate. After human approval and server-side revalidation, reserve a stable unique submission ID in the OpsFlow database, then call Jira REST v3. Build the description as Atlassian Document Format where required and return the issue key/link. Track pending, succeeded, failed and unknown outcomes. Preserve the same ID on replay, use an allowed Jira correlation marker, and reconcile uncertain creates before any retry; an empty search immediately after a timeout is not proof of no write. Keep distinct but similar submissions reviewable rather than silently merging them.

In request Jira, record actual customer replies (time, channel and summary), assignee, progress and next promised update or check. Test simultaneous replay and simulated lost create responses. **Exit:** one approved synthetic submission produces one issue link; dry runs, unapproved submissions and unresolved creates never trigger a second write.

## Phase 5B: test independent follow-up clocks

Start from two mock Jira datasets; this phase does not depend on Oracle access. Use a scheduled n8n workflow for rule-based candidate selection. Check customer communication/progress on the request side and evidence of the next MSP/vendor action on the SR side. Respect explicit commitments first; use a configurable seven-day fallback for inactivity where appropriate. Bot comments, routine sync and the other track's updates do not reset either timer. Deduplicate reminders per open action. If both linked records need attention, group two separate actions in one internal notification; unlinked records still work independently.

| Customer action due? | SR action due? | Expected |
| --- | --- | --- |
| Yes | No | Customer follow-up only |
| No | Yes | SR follow-up only |
| Yes | Yes | Both actions, grouped if linked |
| No | No | No notification |

**Exit:** all four cases, an unlinked case, a future commitment and repeat checks pass without touching production.

## Phase 6: sync one approved Oracle tenancy

Run an independent scheduled Python/OCI SDK worker on the same VM with a dedicated read-only Oracle identity; Intake and n8n users do not need its credentials. Test `ListIncidents` and `GetIncident` independently, comparing metadata and permitted conversation activity against the console. Upsert the SR Jira record by tenancy plus SR number with its approved title, status, severity, update time and canonical reference. Do not infer closure from absence or a failed poll. Do not write back to Oracle, auto-link by similarity, mirror attachments or copy full conversations by default.

Verify timestamps against known events. Oracle author type alone does not distinguish an MSP engineer from the end customer. If conversation access is unavailable, keep metadata sync and use a manually supplied approved excerpt for follow-up testing. Engineers link the relevant issues in Jira after checking customer identity.

**Exit:** running the poll twice yields one SR record per source key; updates, failed polls, permission boundaries and optional Jira links behave as expected.

## Phase 7: approve a limited live pilot

Validate a single customer using approved data and access. Turn on rule-based reminders first, then have AI suggest next actor, action, source evidence and next check using only approved excerpts. AI proposes; engineers decide. No automatic customer/vendor reply, Oracle update, Jira closure, or cross-space status propagation. Keep independent pause controls for Jira creation, SR sync and notifications. The request pilot may proceed without SR if SR permissions are delayed.

## Phase 8: expand after the pilot

Add configuration for more customers in the same spaces and review visibility before enabling each one. Add JSM as a *source only* with origin-ID deduplication; the existing help desk stays customer-facing. Consider automated mail or messenger ingestion and approved anonymized case matching only as separately scoped extensions.

References: [OCI NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm), [n8n Form](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.form/), [n8n execution settings](https://docs.n8n.io/hosting/configuration/environment-variables/executions/), [OCI Responses API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/responses-api.htm), [Jira create API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira search reconciliation](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/), [Oracle Support IAM](https://docs.oracle.com/en-us/iaas/Content/GSG/support/policy-reference.htm).

## 한국어

고객 요청과 실제 고객 응대는 *내부 Jira 요청 스페이스*에 기록합니다. Oracle SR은 승인된 테넌시에서 읽어 *별도 내부 Jira SR 스페이스*에 동기화합니다. 둘 다 자체적으로 관리하고 관련 건만 Jira에서 연결합니다. 연결했다고 해서 양쪽 상태나 후속 기한이 같이 바뀌지는 않습니다.

### Phase 0–2: 완료된 기반 유지

승인된 기존 파일럿을 재사용합니다. Phase 2에서 n8n·PostgreSQL 구성과 복원 테스트를 확인했습니다. 이후 검증 결과는 Phase 4와 Phase 5A에 따로 기록합니다.

### Phase 3: OCI 관리 테넌시 사전 준비

1. 사내 운영 문서로 원본 Compose 프로젝트와 접속 대상을 확인합니다. 복원 테스트 환경을 본 작업에 쓰거나 원본을 재초기화하지 않습니다.
2. 두 번째 엔지니어도 Owner 계정 공유 없이 승인된 사설 경로로 폼을 쓸 수 있는지 확인합니다. 편집기·폼·DB는 공개하지 않으며 외부 연동은 승인된 경로와 리전만 사용합니다.
3. 요청·SR용 Jira 테스트 스페이스 두 개와 내부 알림 테스트 목적지를 준비합니다. 이슈 유형·필수 필드·고객사 필드·알림/열람 범위·양방향 링크를 확인합니다. n8n 운영 DB와 OpsFlow 업무 DB의 역할 및 접속 정보를 분리합니다.
4. 가상 텍스트로 성공·강제 실패·승인 대기를 시험해 실행 기록과 DB·백업에 무엇이 남는지 확인합니다. 실제 고객 데이터는 처리 리전·저장·보존·권한이 승인된 뒤에만 사용합니다.

**완료 기준:** 원본 파일럿과 테스트 대상이 식별되고 사설 접근이 확인됩니다. GenAI·SR 승인을 기다리는 동안 가상 입력으로 다음 단계를 진행할 수 있습니다.

### Phase 4: 붙여넣기 → 분석 → 수정 가능한 미리보기

- 메일·Google Chat·카카오톡·문자 등의 필요한 부분을 복사하거나 유선 메모를 작성합니다. 자동 메일 수집은 하지 않습니다. 기존 n8n의 Form Trigger와 다음 Form 화면으로 입력·검토를 구현합니다.
- 먼저 가상 응답을 연결하고, 이후 승인된 OCI GenAI 후보에 정형 JSON을 한 번 요청합니다. 제목·유형·대상·증상·발생 시각·영향·요청사항·근거·미확인 정보를 추출합니다. 모르는 값, 원인, 우선순위 또는 담당자를 지어내지 않습니다.
- JavaScript 검증 단계에서 원문 근거·필수 값·허용된 Jira 옵션을 확인합니다. 고객사와 목적지는 설정에서 고정합니다. 여러 요청이 섞이거나 중복·근거가 불명확하면 자동으로 등록하지 않고 검토로 보냅니다. 수정·승인 후에도 다시 검증합니다.
- 가상 한국어 사례 15~20건으로 필드별 일치율과 수정률을 확인합니다.

**검증 결과 (2026-12-09):** 가상 요청 한 건이 OCI GenAI를 거쳐 수정 가능한 검토 폼에 표시됐고, 검토자가 바꾼 값이 폼 출력에 반영됐습니다. 15~20건의 정확도 검증은 남아 있습니다.

**완료 기준:** 정확한 미리보기를 수정할 수 있고 Jira 생성 호출은 0건입니다.

### Phase 5A: 승인한 건만 테스트 Jira에 등록

**검증 결과 (2026-12-09):** n8n의 별도 HTTP Request에서 고정 JSON으로 가상 Jira 이슈 한 건을 등록했습니다. Jira 화면에서 요약, 설명, 고객사, 고객담당자, 시작일, 발생 경로를 확인했습니다. 선제 안내 사례라 부 담당자와 요청접수채널은 비워 두었습니다.

**다음 단계:** 검토 폼 뒤에 Jira 등록을 연결하고 테스트 모드에서 검토자가 수정한 제목이 실제 Jira에 들어가는지 확인합니다. 이후 승인 조건, 재전송 중복 방지, 생성 응답이 끊겼을 때의 대조를 검증합니다. 단독 POST 성공만으로 Phase 5A가 완료된 것은 아닙니다.

테스트 쓰기를 명시적으로 열어 승인 건만 등록합니다. PostgreSQL에서 접수 ID를 선점한 뒤 Jira REST를 호출하고 결과 링크를 돌려줍니다. 응답이 끊겨 이미 생성됐을 수도 있으면 결과 미확정으로 남기고 조회로 대조합니다. 첫 검색에 안 나온다고 새 티켓을 만들지 않습니다. 요청 이슈에는 실제 고객 답변 시각·채널·요약과 다음 약속/확인일을 기록합니다.

**완료 기준:** 승인된 동일 접수의 재전송에도 Jira 한 건만 생성되며, 드라이런이나 미승인 건은 0건입니다.

### Phase 5B: 두 후속 관리 기준을 가상 데이터로 검증

고객 응대 기한과 SR의 다음 조치 기한을 별도로 계산합니다. 약속한 기한을 우선하며, 필요 시 초기 기본값으로 7일을 적용합니다. Oracle이 오늘 답변했더라도 고객에게 답한 지 오래됐다면 고객 응대만 알립니다. 반대로 고객 안내는 했지만 벤더 약속이 지났다면 SR 쪽만 알립니다. 둘 다 늦으면 연결된 건에 한해 알림 하나에 조치 두 개를 표시하고 둘 다 정상이면 보내지 않습니다. 연결되지 않은 건도 추적합니다.

**완료 기준:** 위 네 조합, 미연결 건, 기한 전 대기와 재실행 시 중복 방지를 테스트합니다. Oracle API 연결은 선행 조건이 아닙니다.

### Phase 6: 승인된 테넌시 하나의 Oracle SR 동기화

같은 VM에서 n8n과 별개인 Python·OCI SDK 예약 작업을 사용합니다. 읽기 권한이 부여된 테넌시만 대상으로 목록과 상세·대화 조회를 각각 콘솔과 대조합니다. 테넌시와 SR 번호를 조합해 중복을 막고 승인된 메타데이터를 SR용 Jira에 반영합니다. 대화 접근이 안 되면 메타데이터만 동기화하고, 필요한 경우 승인된 발췌를 사람이 넣어 후속 판단을 시험합니다. 조회 실패를 종료로 해석하지 않고 첨부·전체 대화는 기본 복제하지 않습니다.

### Phase 7–8: 한 고객사 검증 후 확장

한 고객사에서 내부 규칙 알림을 먼저 검증한 뒤, AI가 대화와 이슈에서 다음 담당 주체·조치·근거·확인일을 제안하도록 합니다. 실제 답변·종료는 엔지니어가 담당합니다. Jira 등록, SR 동기화, 알림을 각각 멈출 수 있어야 합니다. SR 권한이 늦어지면 요청 쪽부터 시험 가능합니다. 이후 고객사를 추가하고 기존 JSM은 내부 요청 Jira의 입력으로만 연동합니다. 고객 포털·대화는 그대로 유지합니다.
