# OpsFlow: phased OCI rollout

[English](#opsflow-phased-oci-rollout) · [한국어](#한국어)

This plan lists the phases in build order and what each one adds. How to build each phase (screens, fields, text to paste, success and failure checks) is in the [phase guides](phases/README.md). Build the phases in number order, from 1A to 8.

Jira is the record of customer requests and responses. Oracle Support is the record of SR activity. Links between them are optional and change neither record.

## Phase 1: base

- **1A Repository and preflight:** repository layout, the public repository rules, the automatic sensitive data check for pull requests, and the preflight checks for OCI regions and capacity, private networking, Jira Cloud, GenAI and database recovery. Guide: [Phase 1A](phases/phase-1a.md), checks: [preflight](phase-0-preflight.md).
- **1B Private OCI Compute and access:** a private OCI Compute VM reached through OCI Bastion and SSH; n8n and the intake web are reached by port forwarding, not a published port. Guide: [Phase 1B](phases/phase-1b.md).
- **1C n8n, PostgreSQL and restore drill:** n8n and PostgreSQL in Docker Compose with separate databases, every OpsFlow table, and a backup and restore procedure. Guide: [Phase 1C](phases/phase-1c.md), drill: [restore drill](phase-2-restore-drill.md).

## Phase 2: external connections

- **2A GenAI API key and Slack app:** the OCI Generative AI key and policy used by every AI call, and the Slack app `OpsFlow` used by every Slack message. Guide: [Phase 2A](phases/phase-2a.md).
- **2B Jira space, service account and credentials:** the internal Jira request space and its fields, the team group, the Atlassian service account `opsflow-bot` for every Jira call, and the n8n credentials. Guide: [Phase 2B](phases/phase-2b.md).

## Phase 3: web entry and sign-in

One nginx entry with one sign-in for the intake web, the settings page and the guides, a member list with roles, and the `backend` container that the settings page uses. Guide: [Phase 3](phases/phase-3.md).

## Phase 4: intake

- **4A No-write intake preview:** the draft API. An engineer pastes a mail, message or call note, and OCI Generative AI proposes a title, up to four bullets, the customer and contact. Nothing is written to Jira. Guide: [Phase 4A](phases/phase-4a.md).
- **4B Create issues after review:** the submit API and the intake web. The reviewed draft becomes one Jira issue, and the same intake is never registered twice. Guide: [Phase 4B](phases/phase-4b.md).
- **4C Mail files:** the first mail of a dropped `.eml` or `.msg` file becomes an issue with its attachments; a mail already registered, and its replies and forwards, are recognised. Guide: [Phase 4C](phases/phase-4c.md).
- **4D JSM requests (optional):** an engineer picks a JSM request and it becomes the source text of the draft. OpsFlow only reads JSM. Guide: [Phase 4D](phases/phase-4d.md).

## Phase 5: alerts

- **5A Request-side follow-up alerts:** the weekday 09:00 Slack message per customer: open requests with no assignee and with no Jira update for three business days. Guide: [Phase 5A](phases/phase-5a.md).
- **5B AI morning briefing:** every open issue judged with AI: a one-line status, whose turn it is and the next action, grouped by turn. Guide: [Phase 5B](phases/phase-5b.md).
- **5C Daytime checks:** a 14:00 business-day reply in the briefing thread with issues still left without an assignee or a record, overdue promises and issues that can be closed. Guide: [Phase 5C](phases/phase-5c.md).

## Phase 6: settings page

Customers and their Slack channels, owners, holidays, members and switches managed in the browser, with every change recorded. Guide: [Phase 6](phases/phase-6.md).

## Phase 7: similar issues

A new issue gets one Jira comment with similar issues at the same customer and at other customers, how each was solved or how far it has got, and a follow-up when a listed open issue is resolved. Guide: [Phase 7](phases/phase-7.md).

## Phase 8: company network

The operations VM behind an OCI API Gateway limited to company IP ranges, over HTTPS. Real customer data is used only after requirement PR-04 is approved. More customers are added in the same spaces, with visibility reviewed before each one. Guide: [Phase 8](phases/phase-8.md).

Oracle SR sync is outside OpsFlow: SRFlow, a separate application, syncs Oracle SRs into the Jira SR space.

## 한국어

이 문서는 Phase를 구축 순서대로 나열하고 각 Phase가 더하는 기능을 정리합니다. Phase별 구축 방법(화면, 필드, 붙여 넣을 내용, 성공 시, 실패 시 확인)은 [Phase별 가이드](phases/README.md#한국어)에 있습니다. 1A부터 8까지 번호 순서대로 구축합니다.

Jira는 고객 요청과 응답의 기록이고, Oracle Support는 SR 활동의 기록입니다. 둘 사이 링크는 선택이며 어느 기록도 바꾸지 않습니다.

### Phase 1: 기반

- **1A 저장소와 사전 점검:** 저장소 구조, 공개 저장소 규칙, PR마다 도는 민감 정보 자동 검사, OCI 리전·용량, 사설 네트워크, Jira Cloud, GenAI, DB 복구 사전 점검. 가이드: [Phase 1A](phases/phase-1a.md#한국어), 점검: [사전 점검](phase-0-preflight.md#한국어).
- **1B OCI 사설 VM과 접속 경로:** OCI Bastion과 SSH로 들어가는 사설 OCI Compute VM. n8n과 접수 웹은 포트를 공개하지 않고 포트 포워딩으로 엽니다. 가이드: [Phase 1B](phases/phase-1b.md#한국어).
- **1C n8n·PostgreSQL 구성과 복원 시험:** DB를 나눈 Docker Compose의 n8n과 PostgreSQL, OpsFlow의 모든 테이블, 백업과 복원 절차. 가이드: [Phase 1C](phases/phase-1c.md#한국어), 시험: [복원 시험](phase-2-restore-drill.md#한국어).

### Phase 2: 외부 연결

- **2A GenAI API 키와 Slack 앱:** 모든 AI 호출이 쓰는 OCI Generative AI 키와 정책, 모든 Slack 메시지가 쓰는 Slack 앱 `OpsFlow`. 가이드: [Phase 2A](phases/phase-2a.md#한국어).
- **2B Jira 스페이스, 서비스 계정, 자격 증명:** 내부 Jira 요청 스페이스와 필드, 팀 그룹, 모든 Jira 호출에 쓰는 Atlassian 서비스 계정 `opsflow-bot`, n8n 자격 증명. 가이드: [Phase 2B](phases/phase-2b.md#한국어).

### Phase 3: 웹 입구와 로그인

접수 웹, 설정 화면, 가이드를 로그인 하나로 여는 nginx 입구, 역할이 있는 회원 목록, 설정 화면이 쓰는 `backend` 컨테이너. 가이드: [Phase 3](phases/phase-3.md#한국어).

### Phase 4: 요청 접수

- **4A 쓰기 없는 접수 미리보기:** 초안 API. 엔지니어가 메일, 메시지, 통화 메모를 붙여 넣으면 OCI Generative AI가 제목, 불릿 4개 이하, 고객사와 연락처를 제안합니다. Jira에는 쓰지 않습니다. 가이드: [Phase 4A](phases/phase-4a.md#한국어).
- **4B 검토 후 이슈 등록:** 등록 API와 접수 웹. 검토한 초안이 Jira 이슈 하나가 되고, 같은 접수는 두 번 등록되지 않습니다. 가이드: [Phase 4B](phases/phase-4b.md#한국어).
- **4C 메일 파일:** 접수 웹에 놓은 `.eml`·`.msg` 파일의 첫 메일은 첨부와 함께 이슈가 되고, 이미 등록한 메일과 그 회신·전달은 알아봅니다. 가이드: [Phase 4C](phases/phase-4c.md#한국어).
- **4D JSM 요청(선택):** 엔지니어가 JSM 요청을 고르면 초안의 원문이 됩니다. OpsFlow는 JSM을 읽기만 합니다. 가이드: [Phase 4D](phases/phase-4d.md#한국어).

### Phase 5: 알림

- **5A 요청 쪽 후속 알림:** 고객사별 평일 09:00 Slack 메시지. 담당자가 없는 미완료 요청과 3영업일 동안 Jira 업데이트가 없는 요청을 알립니다. 가이드: [Phase 5A](phases/phase-5a.md#한국어).
- **5B AI 아침 브리핑:** 열린 이슈를 모두 AI로 판단해 한 줄 상황, 누구 차례인지, 다음 조치를 차례별로 묶습니다. 가이드: [Phase 5B](phases/phase-5b.md#한국어).
- **5C 업무 중 확인 알림:** 영업일 14:00에 브리핑 스레드에 답글로 아직 담당자나 기록이 없는 이슈, 지난 약속, 완료해도 될 이슈를 알립니다. 가이드: [Phase 5C](phases/phase-5c.md#한국어).

### Phase 6: 설정 화면

고객사와 Slack 채널, 담당자, 휴무일, 회원, 스위치를 브라우저에서 관리하고 모든 변경을 기록합니다. 가이드: [Phase 6](phases/phase-6.md#한국어).

### Phase 7: 유사 이슈

신규 이슈에 같은 고객사와 다른 고객사의 비슷한 이슈, 각각 어떻게 해결했는지(진행 중이면 어디까지 왔는지)를 Jira 댓글 하나로 남기고, 댓글에 나온 진행 중 이슈가 해결되면 후속 댓글을 남깁니다. 가이드: [Phase 7](phases/phase-7.md#한국어).

### Phase 8: 회사망 공개

회사 IP 대역만 허용한 OCI API Gateway 뒤의 운영 VM을 HTTPS로 엽니다. 실제 고객 데이터는 요구사항 PR-04 승인 뒤에만 씁니다. 고객사는 같은 스페이스에 하나씩 늘리고, 늘릴 때마다 공개 범위를 검토합니다. 가이드: [Phase 8](phases/phase-8.md#한국어).

Oracle SR 동기화는 OpsFlow 범위 밖입니다. 별도 앱 SRFlow가 Oracle SR을 Jira SR 스페이스로 동기화합니다.

---

References: [OCI NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm), [n8n Form](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.form/), [n8n execution settings](https://docs.n8n.io/hosting/configuration/environment-variables/executions/), [OCI Responses API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/responses-api.htm), [Jira create API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira search reconciliation](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/), [Oracle Support IAM](https://docs.oracle.com/en-us/iaas/Content/GSG/support/policy-reference.htm).
