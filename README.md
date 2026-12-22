# OpsFlow

**Jira-centered support operations for managed service providers (MSPs).**  
**흩어진 고객 요청과 후속 조치를 팀이 Jira에서 이어가는 MSP 운영 도구.**

[English](#english) · [한국어](#한국어)

![OpsFlow intake flow: upload a customer mail, review the AI draft, register it in Jira / 접수 흐름: 고객 메일 올리기, AI 초안 검토, Jira 등록](docs/images/intake-flow.gif)

<sub>Preview with a synthetic mail and canned responses; real screens may differ slightly. / 가상 메일과 가상 응답으로 찍은 미리보기이며, 실제 화면과 조금 다를 수 있습니다.</sub>

## English

When requests and replies live in individual inboxes, chats and call notes, it is easy to miss who owes the next update. OpsFlow brings that work into internal Jira Cloud so another engineer can pick it up.

### What it does

| Feature | How it helps |
| --- | --- |
| Intake | Drafts a Jira issue from a mail file, a helpdesk (JSM) request, messenger text or call notes. A person reviews it before it is registered |
| Morning briefing | On business days at 09:00, posts each customer's open issues to its Slack channel, grouped by whose turn it is |
| Daytime check | On business days at 14:00, points out issues that still need attention that day |
| Similar issues | Looks for past issues like the new one and how they were fixed (partly verified) |
| Settings page | Manages customers, owners, holidays and members in the browser |

AI only proposes. Engineers answer customers and close issues; OpsFlow does not monitor inboxes or send replies to customers or vendors. Oracle support requests (SRs) are handled by SRFlow, a separate application.

### Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-en-dark.svg">
  <img alt="OpsFlow architecture: team browser to API Gateway to frontend on a private OCI VM; backend and n8n call Jira Cloud, OCI Generative AI and Slack and share PostgreSQL" src="docs/images/architecture-en-light.svg">
</picture>

Arrows point from the caller to the system it calls. The dotted line is the operators' path to n8n through the Bastion.

### Status

**The build is complete and OpsFlow is in operation (2026-12-22).** Some features still have checks left; the [phase list](docs/phases/README.md#phases) shows which. Real customer data needs separate approval ([requirement PR-04](docs/requirements.md#principles)), and that approval is not recorded in this repository.

### Documentation

| To do this | Read |
| --- | --- |
| Register requests and read the briefings | [User manual](docs/user-manual.md) |
| Manage customers and members, and fix problems | [Admin manual](docs/operations-runbook.md) |
| Build it from scratch | [Phase guides](docs/phases/README.md#build-order-for-a-new-setup) |
| Check the goals and scope | [Requirements](docs/requirements.md) |
| Check the build record and verification results | [OCI rollout plan](docs/oci-rollout-plan.md) |
| Check what is safe to publish here | [Security](SECURITY.md) |

## 한국어

고객 문의와 답변이 개인 메일함·메신저·통화 메모에 흩어져 있으면, 누가 무엇을 답해야 하는지 놓치기 쉽습니다. OpsFlow는 이 일을 내부 Jira Cloud로 모아 다른 엔지니어도 이어받을 수 있게 합니다.

### 주요 기능

| 기능 | 하는 일 |
| --- | --- |
| 접수 | 메일 파일, 헬프데스크(JSM) 요청, 메신저 내용, 통화 메모로 Jira 이슈 초안을 만듭니다. 사람이 검토한 뒤 등록합니다 |
| 아침 브리핑 | 영업일 09:00에 열린 이슈를 누구 차례인지로 묶어 고객사별 Slack 채널에 알립니다 |
| 업무 중 확인 | 영업일 14:00에 그날 아직 챙겨야 할 이슈를 알립니다 |
| 유사 이슈 | 새 이슈와 비슷한 과거 이슈와 조치 방법을 찾습니다(일부 검증) |
| 설정 화면 | 고객사, 담당자, 휴무일, 회원을 브라우저에서 관리합니다 |

AI는 제안만 합니다. 고객 응대와 이슈 종료는 엔지니어가 하며, OpsFlow는 메일함을 감시하거나 고객·벤더에게 답장을 보내지 않습니다. Oracle SR은 별도 앱 SRFlow가 맡습니다.

### 구성도

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-ko-dark.svg">
  <img alt="OpsFlow 구성도: 팀원 브라우저에서 API Gateway를 거쳐 OCI 사설 VM의 frontend로 들어오고, backend와 n8n이 Jira Cloud, OCI Generative AI, Slack을 호출하며 PostgreSQL을 함께 씀" src="docs/images/architecture-ko-light.svg">
</picture>

화살표는 호출하는 쪽에서 호출받는 쪽으로 향합니다. 점선은 운영자가 Bastion을 거쳐 n8n에 접속하는 경로입니다.

### 현재 상태

**구축을 마치고 운영 중입니다(2026-12-22).** 일부 기능에 남은 확인 항목은 [Phase 목록](docs/phases/README.md#phase-목록)에 있습니다. 실제 고객 데이터는 별도 승인([요구사항 PR-04](docs/requirements.md#원칙))이 필요하며, 그 승인은 이 저장소에 기록되어 있지 않습니다.

### 문서

| 하려는 일 | 문서 |
| --- | --- |
| 요청을 접수하고 브리핑 확인하기 | [사용자 매뉴얼](docs/user-manual.md#한국어) |
| 고객사·회원 관리하고 문제 해결하기 | [관리자 매뉴얼](docs/operations-runbook.md#한국어) |
| 처음부터 구축하기 | [Phase별 가이드](docs/phases/README.md#신규-구축-순서) |
| 목표와 범위 확인하기 | [요구사항](docs/requirements.md#한국어) |
| 구축 기록과 검증 결과 확인하기 | [상세 구축 계획](docs/oci-rollout-plan.md#한국어) |
| 이 저장소에 공개해도 되는 정보 확인하기 | [보안 기준](SECURITY.md#한국어) |
