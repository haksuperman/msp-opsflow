# OpsFlow: phased OCI rollout

[English](#opsflow-phased-oci-rollout) · [한국어](#한국어)

This plan lists the phases in order and what each one adds. How to build each phase (screens, fields, text to paste, success and failure checks) is in the [phase guides](phases/README.md); the build order for a new setup is in [Build order](phases/README.md#build-order-for-a-new-setup). Goals and scope are in the [requirements](requirements.md).

Jira is the record of customer requests and responses. Oracle Support is the record of SR activity. Links between them are optional and change neither record.

## Phase 0–2: retain the verified baseline

### Phase 0: repository and preflight

Repository layout, the public repository rules, the automatic sensitive data check for pull requests, and the preflight checks for OCI regions and capacity, private networking, Jira Cloud, GenAI and database recovery. Guide: [Phase 0](phases/phase-0.md), checklist: [Phase 0 preflight](phase-0-preflight.md).

### Phase 1: private OCI Compute and access

A private OCI Compute VM reached through OCI Bastion and SSH; n8n and the intake web are reached by port forwarding, not a published port. Guide: [Phase 1](phases/phase-1.md).

### Phase 2: n8n, PostgreSQL, and restore drill

n8n and PostgreSQL in Docker Compose with separate databases, every OpsFlow table, and a backup and restore procedure. Guide: [Phase 2](phases/phase-2.md), drill: [restore drill](phase-2-restore-drill.md).

## Phase 3: prepare the private pilot

The internal Jira request space and its fields, the team group, the Atlassian service account `opsflow-bot` for every Jira call, the OCI Generative AI key and the n8n credentials. Guide: [Phase 3](phases/phase-3.md).

## Phase 4: build a no-write intake preview

The draft API: an engineer pastes a mail, message or call note, and OCI Generative AI proposes a title, up to four bullets, the customer and contact. Nothing is written to Jira. Guide: [Phase 4](phases/phase-4.md).

## Phase 5A: create test issues after review

The submit API and the intake web: the reviewed draft becomes one Jira issue, and the same intake is never registered twice. Guide: [Phase 5A](phases/phase-5a.md).

## Phase 5B: test independent follow-up clocks

The weekday 09:00 Slack briefing per customer: open requests with no assignee and with no Jira update for three business days. Guide: [Phase 5B](phases/phase-5b.md).

## Phase 5C: register the first mail from a mail file

Mail files dropped on the intake web: the first mail becomes an issue with its attachments; a mail already registered, and its replies and forwards, are recognised. Guide: [Phase 5C](phases/phase-5c.md).

## Phase 5D: AI morning briefing

The morning briefing judges every open issue with AI: a one-line status, whose turn it is and the next action, grouped by turn. Guide: [Phase 5D](phases/phase-5d.md).

## Phase 5E: daytime checks

A 14:00 business-day check replies in the briefing thread with issues still left without an assignee or a record, overdue promises and issues that can be closed. Guide: [Phase 5E](phases/phase-5e.md).

## Phase 5F: admin page

One web entry with sign-in for the intake web, the settings page (customers, owners, holidays, members) and the guides. Guide: [Phase 5F](phases/phase-5f.md).

## Phase 5G: sign-in and members

One sign-in and one member list with roles (5G.1, 5G.4). Built in the [Phase 5F guide](phases/phase-5f.md); 5G.2, 5G.3 and single sign-on (5G.5) are not built.

## Phase 5H: JSM intake

The intake route **OCI-HelpCenter (JSM)**: an engineer picks a JSM request and it becomes the source text of the draft. OpsFlow only reads JSM. Guide: [Phase 5H](phases/phase-5h.md).

## Phase 5I: similar issues and past fixes

A new issue gets one Jira comment with similar issues at the same customer and at other customers, how each was solved or how far it has got, and a follow-up when a listed open issue is resolved. Guide: [Phase 5I](phases/phase-5i.md).

## Phase 6: sync one approved Oracle tenancy

Out of OpsFlow scope: SRFlow, a separate application, syncs Oracle SRs into the Jira SR space.

## Phase 7: approve a limited live pilot

The operations VM behind an OCI API Gateway limited to company IP ranges. Real customer data is used only after requirement PR-04 is approved. Guide: [Phase 7](phases/phase-7.md).

## Phase 8: expand after the pilot

More customers in the same spaces, with visibility reviewed before each one, and JSM as a source only.

---

References: [OCI NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm), [n8n Form](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.form/), [n8n execution settings](https://docs.n8n.io/hosting/configuration/environment-variables/executions/), [OCI Responses API](https://docs.oracle.com/en-us/iaas/Content/generative-ai/responses-api.htm), [Jira create API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira search reconciliation](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/), [Oracle Support IAM](https://docs.oracle.com/en-us/iaas/Content/GSG/support/policy-reference.htm).

## 한국어

이 문서는 Phase 순서와 각 Phase가 더하는 기능을 정리합니다. Phase별 구축 방법(화면, 필드, 붙여 넣을 내용, 성공 시, 실패 시 확인)은 [Phase별 가이드](phases/README.md#한국어)에, 새로 구축할 때의 순서는 [구축 순서](phases/README.md#신규-구축-순서)에 있습니다. 목표와 범위는 [요구사항](requirements.md#한국어)에 있습니다.

Jira는 고객 요청과 응답의 기록이고, Oracle Support는 SR 활동의 기록입니다. 둘 사이 링크는 선택이며 어느 기록도 바꾸지 않습니다.

### Phase 0–2: 완료된 기반 유지

#### Phase 0: 저장소와 사전 점검

저장소 구조, 공개 저장소 규칙, PR마다 도는 민감 정보 자동 검사, OCI 리전·용량, 사설 네트워크, Jira Cloud, GenAI, DB 복구 사전 점검. 가이드: [Phase 0](phases/phase-0.md#한국어), 점검표: [Phase 0 사전 점검](phase-0-preflight.md#한국어).

#### Phase 1: OCI 사설 VM과 접속 경로

OCI Bastion과 SSH로 들어가는 사설 OCI Compute VM. n8n과 접수 웹은 포트를 공개하지 않고 포트 포워딩으로 엽니다. 가이드: [Phase 1](phases/phase-1.md#한국어).

#### Phase 2: n8n·PostgreSQL 구성과 복원 시험

DB를 나눈 Docker Compose의 n8n과 PostgreSQL, OpsFlow의 모든 테이블, 백업과 복원 절차. 가이드: [Phase 2](phases/phase-2.md#한국어), 시험: [복원 시험](phase-2-restore-drill.md#한국어).

### Phase 3: OCI 관리 테넌시 사전 준비

내부 Jira 요청 스페이스와 필드, 팀 그룹, 모든 Jira 호출에 쓰는 Atlassian 서비스 계정 `opsflow-bot`, OCI Generative AI 키, n8n 자격 증명. 가이드: [Phase 3](phases/phase-3.md#한국어).

### Phase 4: 붙여넣기 → 분석 → 수정 가능한 미리보기

초안 API. 엔지니어가 메일, 메시지, 통화 메모를 붙여 넣으면 OCI Generative AI가 제목, 불릿 4개 이하, 고객사와 연락처를 제안합니다. Jira에는 쓰지 않습니다. 가이드: [Phase 4](phases/phase-4.md#한국어).

### Phase 5A: 승인한 건만 테스트 Jira에 등록

등록 API와 접수 웹. 검토한 초안이 Jira 이슈 하나가 되고, 같은 접수는 두 번 등록되지 않습니다. 가이드: [Phase 5A](phases/phase-5a.md#한국어).

### Phase 5B: 두 후속 관리 기준을 가상 데이터로 검증

고객사별 평일 09:00 Slack 브리핑. 담당자가 없는 미완료 요청과 3영업일 동안 Jira 업데이트가 없는 요청을 알립니다. 가이드: [Phase 5B](phases/phase-5b.md#한국어).

### Phase 5C: 메일 파일에서 첫 메일만 등록

접수 웹에 놓은 메일 파일. 첫 메일은 첨부와 함께 이슈가 되고, 이미 등록한 메일과 그 회신·전달은 알아봅니다. 가이드: [Phase 5C](phases/phase-5c.md#한국어).

### Phase 5D: AI 아침 브리핑

아침 브리핑이 열린 이슈를 모두 AI로 판단합니다. 한 줄 상황, 누구 차례인지, 다음 조치를 차례별로 묶습니다. 가이드: [Phase 5D](phases/phase-5d.md#한국어).

### Phase 5E: 업무 중 확인 알림

영업일 14:00 확인이 브리핑 스레드에 답글을 답니다. 아직 담당자나 기록이 없는 이슈, 지난 약속, 완료해도 될 이슈를 알립니다. 가이드: [Phase 5E](phases/phase-5e.md#한국어).

### Phase 5F: 관리자 페이지

로그인 하나로 여는 접수 웹, 설정 화면(고객사, 담당자, 휴일, 회원), 가이드. 가이드: [Phase 5F](phases/phase-5f.md#한국어).

### Phase 5G: 로그인과 회원

로그인 하나와 역할이 있는 회원 목록(5G.1, 5G.4). [Phase 5F 가이드](phases/phase-5f.md#한국어)에서 만듭니다. 5G.2, 5G.3, 통합 로그인(5G.5)은 만들지 않았습니다.

### Phase 5H: JSM 접수

접수 경로 **OCI-HelpCenter (JSM)**. 엔지니어가 JSM 요청을 고르면 초안의 원문이 됩니다. OpsFlow는 JSM을 읽기만 합니다. 가이드: [Phase 5H](phases/phase-5h.md#한국어).

### Phase 5I: 유사 이슈와 조치 제안

신규 이슈에 같은 고객사와 다른 고객사의 비슷한 이슈, 각각 어떻게 해결했는지(진행 중이면 어디까지 왔는지)를 Jira 댓글 하나로 남기고, 댓글에 나온 진행 중 이슈가 해결되면 후속 댓글을 남깁니다. 가이드: [Phase 5I](phases/phase-5i.md#한국어).

### Phase 6: 승인된 테넌시 하나의 Oracle SR 동기화

OpsFlow 범위 밖입니다. 별도 앱 SRFlow가 Oracle SR을 Jira SR 스페이스로 동기화합니다.

### Phase 7–8: 한 고객사 검증 후 확장

회사 IP 대역만 허용한 OCI API Gateway 뒤의 운영 VM(가이드: [Phase 7](phases/phase-7.md#한국어)). 실제 고객 데이터는 요구사항 PR-04 승인 뒤에만 씁니다. 이후 같은 스페이스에 고객사를 늘리고, 고객사마다 공개 범위를 먼저 확인하며, JSM은 입력으로만 씁니다.
