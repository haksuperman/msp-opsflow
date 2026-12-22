# OpsFlow

**Jira-centered support operations for managed service providers (MSPs).**  
**흩어진 고객 요청과 후속 조치를 팀이 Jira에서 이어가는 MSP 운영 도구.**

[English](#english) · [한국어](#한국어) · [Documentation / 문서](#documentation--문서)

![OpsFlow intake flow: upload a customer mail, review the AI draft, register it in Jira / 접수 흐름: 고객 메일 올리기, AI 초안 검토, Jira 등록](docs/images/intake-flow.gif)

<sub>Intake page in preview mode (`?mock=1`) with a synthetic mail; the AI draft and Jira key are canned responses, so the real screens may differ slightly. / 접수 웹 미리보기 모드(`?mock=1`)와 가상 메일로 찍은 화면입니다. AI 초안과 Jira 키는 미리 정한 가상 응답이라 실제 화면과 조금 다를 수 있습니다. Re-record / 다시 만들기: `node scripts/demo/record-intake-gif.js`</sub>

## English

When requests and replies live in individual inboxes, chats, and call notes, it is easy to miss who owes the next update. OpsFlow is designed to bring that work into internal Jira Cloud so another engineer can pick it up.

An engineer picks a mail file or an existing helpdesk (JSM) request, pastes messenger text, or types call notes. OpsFlow drafts a Jira issue, and a person reviews it before it is registered. Oracle support requests (SRs) are handled by SRFlow, a separate application. A new Oracle reply does not count as an update to the customer.

### Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-en-dark.svg">
  <img alt="OpsFlow architecture: team browser to API Gateway to frontend on a private OCI VM; backend and n8n call Jira Cloud, OCI Generative AI and Slack and share PostgreSQL" src="docs/images/architecture-en-light.svg">
</picture>

Each arrow points from the caller to the system it calls. n8n and PostgreSQL are never published: operators reach the n8n editor through the Bastion (dotted line). `backend` also calls Slack for channel and member names and for test messages. Oracle SRs are outside this diagram because SRFlow handles them. To change the picture, edit and run `python3 scripts/diagram/build-architecture.py`. To build each part, see the [phase guides](docs/phases/README.md#build-order-for-a-new-setup).

### Current status (2026-12-22)

**In operation.** OpsFlow runs on a private OCI VM. The team opens it through an API Gateway limited to company IP ranges, requests go to an internal Jira space, and several customers are connected.

| Area | State |
| --- | --- |
| Intake: mail file, JSM request, messenger, phone (Phases 4, 5A, 5C, 5H) | In operation. JSM duplicate refusal and JSM attachments not yet confirmed |
| Morning briefing, weekdays 09:00 (5B, 5D) | In operation. Every open issue is judged by AI each morning; rules for whose turn it is refined on 2026-12-22 |
| Daytime check, weekdays 14:00 (5E) | In operation. The scheduled run with the 2026-12-22 rules is still to be checked |
| Settings page, one sign-in, guides inside OpsFlow (5F, part of 5G) | In operation with one shared team account. Single sign-on not built |
| Similar issues and past fixes (5I) | Finding matches since 2026-12-21. Turning on the Jira comments is not yet confirmed |
| On hold or not built | Linking an issue by hand after an uncertain create, Jira mail fields (5C.4 to 5C.7), quiet-failure alert (optional, off) |

AI only proposes; engineers answer customers and close issues. OpsFlow does not monitor inboxes or send customer or vendor replies. Real customer data falls under requirement PR-04 (approval of region, storage, retention and access); that approval is not recorded in this repository. Details per phase: [phase list](docs/phases/README.md#phases).

**Start here:** To use OpsFlow, read the [user manual](docs/user-manual.md). To run it, read the [admin manual](docs/operations-runbook.md). To build it from scratch, follow the phase guides in the [build order](docs/phases/README.md#build-order-for-a-new-setup).

## 한국어

고객 문의와 답변이 개인 메일함·메신저·통화 메모에 흩어져 있으면, 담당자가 자리를 비웠을 때 누가 무엇을 답해야 하는지 놓치기 쉽습니다. OpsFlow는 고객 요청부터 실제 응대와 다음 조치까지 내부 Jira Cloud에서 팀이 이어받을 수 있게 설계한 프로젝트입니다.

엔지니어가 메일 파일이나 기존 헬프데스크(JSM) 요청을 고르거나, 메신저 내용을 붙여넣거나, 통화 메모를 입력하면 Jira 이슈 초안을 만들고, 사람이 검토한 뒤 등록합니다. Oracle SR은 별도 앱 SRFlow가 맡습니다. Oracle에 새 답변이 올라와도 고객에게 진행 상황을 안내한 것으로 보지는 않습니다.

### 구성도

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-ko-dark.svg">
  <img alt="OpsFlow 구성도: 팀원 브라우저에서 API Gateway를 거쳐 OCI 사설 VM의 frontend로 들어오고, backend와 n8n이 Jira Cloud, OCI Generative AI, Slack을 호출하며 PostgreSQL을 함께 씀" src="docs/images/architecture-ko-light.svg">
</picture>

화살표는 호출하는 쪽에서 호출받는 쪽으로 향합니다. n8n과 PostgreSQL은 외부에 열지 않으며, 운영자는 Bastion을 거쳐 n8n 편집기에 접속합니다(점선). `backend`는 채널·멤버 이름 조회와 테스트 메시지 전송 때 Slack도 호출합니다. Oracle SR은 별도 앱 SRFlow가 맡으므로 그림에 없습니다. 그림을 고칠 때는 `scripts/diagram/build-architecture.py`를 고쳐 다시 실행합니다. 각 부분을 만드는 방법은 [Phase별 가이드](docs/phases/README.md#신규-구축-순서)에 있습니다.

### 현재 상태 (2026-12-22)

**운영 중입니다.** OpsFlow는 OCI 사설 VM에서 돕니다. 팀은 회사 IP 대역만 허용한 API Gateway로 접속하고, 요청은 내부 Jira 스페이스에 쌓이며, 여러 고객사를 연결해 씁니다.

| 영역 | 상태 |
| --- | --- |
| 접수: 메일 파일, JSM 요청, 메신저, 유선(Phase 4, 5A, 5C, 5H) | 운영 중. JSM 중복 거절과 JSM 첨부는 확인 전 |
| 아침 브리핑, 평일 09:00(5B, 5D) | 운영 중. 매일 아침 AI가 열린 이슈를 모두 판단. 누구 차례인지 가리는 규칙을 2026-12-22 보완 |
| 업무 중 확인, 평일 14:00(5E) | 운영 중. 2026-12-22 규칙으로 도는 예약 실행은 확인 전 |
| 설정 화면, 로그인 하나, OpsFlow 안의 가이드(5F, 5G 일부) | 운영 중, 팀 공용 계정 하나. SSO 미구축 |
| 유사 이슈와 조치 제안(5I) | 2026-12-21부터 유사 사례 검색 중. Jira 댓글 켜기는 확인 전 |
| 보류·미구축 | 생성 결과 미확정 때 이슈를 직접 연결하는 복구, Jira 메일 필드(5C.4~5C.7), 조용한 실패 알림(선택, 꺼 둠) |

AI는 제안만 하고, 고객 응대와 종료는 엔지니어가 합니다. 메일함을 감시하거나 고객·벤더에게 자동으로 답장하지 않습니다. 실제 고객 데이터는 요구사항 PR-04(처리 리전, 저장, 보존, 열람 권한 승인) 대상이며, 그 승인은 이 저장소에 기록되어 있지 않습니다. Phase별 자세한 상태는 [Phase 목록](docs/phases/README.md#phase-목록)에 있습니다.

**시작하기:** 쓰는 분은 [사용자 매뉴얼](docs/user-manual.md#한국어), 운영하는 분은 [관리자 매뉴얼](docs/operations-runbook.md#한국어)을 봅니다. 처음부터 구축한다면 [신규 구축 순서](docs/phases/README.md#신규-구축-순서)대로 Phase별 가이드를 따라 합니다.

## Documentation / 문서

### 한국어 문서

| 하려는 일 | 문서 |
| --- | --- |
| **사용·운영** | |
| 요청을 접수하고 브리핑 확인하기 | [사용자 매뉴얼](docs/user-manual.md#한국어) |
| 고객사·담당자·멤버 관리하고 문제 해결하기 | [관리자 매뉴얼](docs/operations-runbook.md#한국어) |
| **구축** | |
| 처음부터 따라 구축하기 | [Phase별 가이드](docs/phases/README.md#한국어) |
| 배포 파일 준비하기 | [배포](deploy/README.md#한국어) |
| **설계·기록** | |
| 목표와 범위 확인하기 | [요구사항](docs/requirements.md#한국어) |
| 접수와 후속 관리의 설계 보기 | [MVP 설계](docs/mvp-design.md#한국어) |
| 구축 순서와 검증 결과 확인하기 | [상세 구축 계획](docs/oci-rollout-plan.md#한국어) |
| Phase 0·2 점검 기록 보기 | [사전 점검](docs/phase-0-preflight.md#한국어) · [복원 검증](docs/phase-2-restore-drill.md#한국어) |
| 공개해도 되는 정보 확인하기 | [보안 기준](SECURITY.md#한국어) |

### English documents

| To do this | Read |
| --- | --- |
| **Use and run** | |
| Register requests and read the briefings | [User manual](docs/user-manual.md) |
| Manage customers, owners and members, and fix problems | [Admin manual](docs/operations-runbook.md) |
| **Build** | |
| Build it from scratch, step by step | [Phase guides](docs/phases/README.md) |
| Prepare the deployment files | [Deployment](deploy/README.md) |
| **Design and records** | |
| Check the goals and scope | [Requirements](docs/requirements.md) |
| See how intake and follow-up are designed | [MVP design](docs/mvp-design.md) |
| Check the build order and verification results | [OCI rollout plan](docs/oci-rollout-plan.md) |
| See the Phase 0 and 2 checks | [Preflight](docs/phase-0-preflight.md) · [Restore drill](docs/phase-2-restore-drill.md) |
| Check what is safe to publish | [Security](SECURITY.md) |
