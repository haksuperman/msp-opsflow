# OpsFlow

**Turn scattered MSP support requests into Jira work the whole team can follow.**

[English](#english) · [한국어](#한국어) · [Rollout plan / 구축 계획](docs/oci-rollout-plan.md)

## English

A customer reports an outage by email, asks for an update in a messenger, and gets a reply over the phone. If that history lives in one engineer's inbox or chat, the next engineer may not know what was promised or what still needs action. OpsFlow is designed to put the request, customer communication, and next check in internal Jira Cloud. Related Oracle Support requests (SRs) can be linked without mixing the two records.

> **Project status: Phase 2 verified.** The private OCI pilot runs n8n and PostgreSQL, and a same-host restore verified owner sign-in. Intake, Jira writes, AI inference, Oracle SR sync, and Slack reminders are planned, not verified. Start with one customer and synthetic data.

### How the pilot is designed to work

```text
Email / messenger / phone notes
  -> Engineer pastes or types into an internal form
  -> n8n drafts and validates fields -> engineer reviews -> Jira: Customer Requests

Approved Oracle tenancy
  -> Scheduled Python + OCI SDK (read-only in Oracle) -> Jira: Oracle SRs

Jira: Customer Requests <--- optional work-item link ---> Jira: Oracle SRs
  -> n8n evaluates each follow-up separately -> approved internal Slack
```

1. **Capture a request.** An engineer pastes an email or message (Google Chat, KakaoTalk, SMS, or another service) or types a call note. AI drafts a title, type, and summary from the supplied text. Validation checks the evidence and required fields; configuration fixes the pilot customer and destination. A reviewer can edit the draft. The preview does not write to Jira; approved submissions can create a test issue only when the sandbox write path is enabled.
2. **Track both kinds of work.** The request space records customer replies, promises, and next actions. The SR space mirrors approved Oracle metadata, with permitted conversation excerpts available for follow-up analysis. Jira links are optional; a request can be tracked without an SR. Customers are classified with a field in the shared request space, not separate spaces.
3. **Alert on what actually needs action.** If Oracle replied today but the team missed its promised customer update, send only the customer follow-up. If the customer was updated but the vendor has missed its promised reply, send only the SR follow-up. When both are due, group the two actions if linked. AI may propose a next action with evidence; the engineer decides what to send or close.

### Stack and boundaries

- **Run:** OCI Compute, Docker Compose, n8n, and PostgreSQL. n8n and OpsFlow use separate database roles and databases. A separate scheduled Python worker runs the Oracle read-only sync.
- **Integrate:** Jira Cloud is the internal work record. Oracle Support remains the SR source. Approved internal Slack is for notifications. OCI Generative AI is the first inference candidate, subject to access and data-region approval.
- **Keep control:** Models do not receive Jira credentials or write tools. No automatic customer or vendor replies, Oracle updates, or linked Jira closures. No automatic inbox or messenger collection in the pilot; existing customer-facing JSM remains in place and is a later intake source only.

### Start here

1. Use the [OCI rollout plan](docs/oci-rollout-plan.md) to confirm the existing pilot and prepare the Jira test spaces.
2. Build the no-write form preview with synthetic input, then validate review, duplicate handling, and sandbox writes using the [MVP acceptance checks](docs/mvp-design.md).
3. Test follow-up with mock data while checking SR access separately. Review the [public repository security rules](SECURITY.md) before sharing any artifacts.

Setup history: [Phase 0 preflight](docs/phase-0-preflight.md) · [Phase 2 restore drill](docs/phase-2-restore-drill.md)

## 한국어

**메일·메신저·전화로 흩어진 MSP 고객 요청을 팀이 함께 추적할 수 있게 합니다.**

고객이 메일로 장애를 알리고 메신저로 진행 상황을 물은 뒤, 담당자가 전화로 답했다고 해볼게요. 그 기록이 개인 메일함이나 채팅에만 남으면 다른 엔지니어는 누구에게 무엇을 약속했고 다음에 뭘 해야 하는지 알기 어렵습니다. OpsFlow는 요청부터 실제 고객 응대, 다음 확인까지 내부 Jira Cloud에서 이어갈 수 있게 설계한 프로젝트입니다. 관련 Oracle SR(서비스 요청)은 필요할 때 연결합니다.

> **현재 상태: Phase 2 검증 완료.** OCI 파일럿에서 n8n·PostgreSQL을 구성했고 같은 호스트에서 복원 후 Owner 로그인을 확인했습니다. 접수, Jira 쓰기, AI 분석, SR 동기화, Slack 알림은 아직 검증 전입니다. 고객사 한 곳을 대상으로 가상 데이터부터 시작합니다.

### 파일럿에서 하려는 일

1. **요청 접수.** 엔지니어가 메일·메신저(Google Chat, 카카오톡, 문자 등) 내용을 붙여넣거나 통화 메모를 입력합니다. AI가 원문을 근거로 제목·유형·요약을 제안하고, 코드가 필수 필드와 근거를 확인합니다. 고객사와 대상 스페이스는 설정으로 고정합니다. 미리보기는 Jira에 쓰지 않고, 담당자가 검토·승인한 건만 테스트 쓰기를 켠 뒤 등록합니다.
2. **두 스페이스에서 관리.** 요청용 Jira에는 고객에게 실제로 답한 내용과 다음 약속을 기록합니다. SR용 Jira에는 조회 권한을 부여받은 테넌시의 SR 정보를 동기화합니다. 필요한 건만 Jira 링크로 연결하고, SR이 없는 요청도 그대로 관리합니다. 고객사는 공용 요청 스페이스 안에서 필드로 구분합니다.
3. **필요한 쪽만 후속 알림.** Oracle은 오늘 답했지만 고객에게 약속한 안내가 밀렸다면 고객 응대만 알립니다. 고객에게는 안내했지만 벤더가 기한을 넘겼다면 SR 재문의만 알립니다. 둘 다 조치가 필요하면 연결된 건은 알림 하나에 두 조치를 담습니다. AI는 근거와 다음 조치를 제안하고, 실제 답변과 종료는 엔지니어가 판단합니다.

### 기술 구성과 범위

- **실행 환경:** OCI Compute에서 Docker Compose로 n8n과 PostgreSQL을 운영합니다. n8n 운영 DB와 OpsFlow 업무 DB는 역할과 함께 분리합니다.
- **역할:** n8n은 접수·검토·후속 알림을 담당합니다. SR 조회는 별도의 Python·OCI SDK 예약 작업이 Oracle 읽기 전용 권한으로 수행합니다. OCI GenAI는 승인된 환경에서 검증할 첫 AI 후보입니다.
- **하지 않는 것:** 파일럿은 메일함이나 메신저를 자동 수집하지 않고, 고객·벤더에게 자동 회신하거나 Jira를 자동 종료하지 않습니다. 기존 고객용 JSM은 유지하고, 이후 내부 요청 스페이스의 접수 경로로만 연동합니다.

### 어디서 시작하나요?

1. [OCI 상세 구축 계획](docs/oci-rollout-plan.md#한국어)에서 Phase 3의 사전 확인과 테스트 스페이스 준비부터 시작합니다.
2. Phase 4에서 가상 요청으로 *Jira에 쓰지 않는* 미리보기를 만들고, [MVP 검증 기준](docs/mvp-design.md)에 따라 승인·중복·테스트 등록을 차례로 확인합니다.
3. SR 권한은 병행 확인하고, 후속 알림은 먼저 가상 데이터로 검증합니다. 공개 산출물은 [보안 기준](SECURITY.md)에 따라 가상 예시만 사용합니다.
