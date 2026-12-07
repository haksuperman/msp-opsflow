# OpsFlow

[English](#opsflow) · [한국어](#한국어)

OpsFlow helps an MSP team turn support requests from email, messaging (for example, Google Chat, KakaoTalk, or SMS), and phone calls into internal Jira Cloud work items and manage follow-up there. Jira remains the team's system of record.

**Status: Phase 2 pilot verified.** A private OCI pilot runs n8n and PostgreSQL. A same-host restore drill verified owner sign-in in a separate Compose project. Intake, Jira writes, AI inference, and Oracle SR integration are planned, not verified.

## Single-customer pilot

- **Intake:** Engineers paste the relevant email or message text, or enter call notes. The pilot customer and destination space are fixed in configuration. AI suggests a title, request type, and summary. Human-reviewed, validated submissions may create an issue in the internal Jira test space only after test writes are explicitly enabled. Unclear or potentially duplicate submissions require review.
- **Issue management:** Use one internal request and issue space with a single-select Customer field, not one space per customer. Jira tracks owner, status, last meaningful progress, next action, and next check. Shared views surface unassigned, overdue, and stalled cases; AI can propose follow-up based on evidence.
- **Oracle support requests (SRs):** A separate read-only workflow syncs approved tenancy SR metadata to a second internal Jira space. Engineers can link a synced SR to a customer issue. Where authorized conversation history is available, AI can suggest either an MSP action or a vendor follow-up. It does not decide based on the Oracle status alone.
- **Deferred:** Automatic mailbox and messaging ingestion and inbound integration from the existing customer-facing JSM help desk. JSM remains the customer-facing system; a later integration can bring eligible JSM requests into internal Jira without replacing the portal or writing back to it.

## Architecture and rollout

| Phase | Planned outcome |
| --- | --- |
| 0–2 | Preserve the verified private OCI pilot and restore baseline. |
| 3 | Confirm private connectivity, test spaces and data boundaries. |
| 4 | Build a no-write intake preview with schema-validated extraction. |
| 5A | Create test issues after review and reconcile uncertain writes. |
| 5B | Test independent request and SR follow-up with synthetic data. |
| 6 | Sync one approved Oracle tenancy to its own Jira space. |
| 7 | Run a limited live pilot after approval. |
| 8 | Add customers and approved inbound sources, including JSM. |

Use Docker Compose and a single PostgreSQL instance with distinct n8n and OpsFlow databases and roles. Start intake and review in separate n8n workflows; run the SR sync as an independent scheduled Python/OCI SDK job. Use a shared, versioned AI interface, with OCI Generative AI as the planned first provider subject to data and region approval. Models have no Jira credentials, write tools, or authority to contact customers or vendors. No new VM, separate UI service, Kubernetes, or vector store is required for the pilot.

Customer response and SR follow-up have independent clocks. Optional Jira links supply context; neither track resets the other or closes linked work.

## Repository guide

- [Phase 0 preflight](docs/phase-0-preflight.md) and [Phase 2 backup and restore drill](docs/phase-2-restore-drill.md) retain the setup and verification history.
- [Detailed OCI rollout plan (English / 한국어)](docs/oci-rollout-plan.md) describes dependencies and acceptance criteria for each phase.
- [MVP design and acceptance checks](docs/mvp-design.md) describes the current plan.
- [Public repository security rules](SECURITY.md) apply to code, docs, screenshots, workflow exports, and logs. Use only synthetic examples and placeholder configuration.
- [Pilot setup script](deploy/prepare-pilot.sh) generates the private pilot Compose files; do not rerun it just to start the next phase.

## 한국어

OpsFlow는 메일·메신저(Google Chat, 카카오톡, 문자 등)·유선으로 들어온 MSP 요청을 내부 Jira Cloud에 등록하고, 이후 진행 상황과 다음 조치를 팀이 관리하는 시스템입니다. 업무 기록의 기준은 Jira입니다.

**현재 상태: Phase 2 검증 완료.** Private OCI VM에서 n8n과 PostgreSQL을 구성하고, 같은 VM의 별도 Compose 프로젝트에서 복원 후 Owner 로그인을 확인했습니다. 접수·Jira 쓰기·AI·Oracle SR 연동은 계획 단계입니다.

### 고객사 한 곳으로 시작

1. **접수:** 엔지니어가 메일·메신저 내용을 붙여넣거나 통화 내용을 입력합니다. 고객사와 대상 스페이스는 설정에서 고정합니다. AI는 제목·유형·요약을 제안합니다. 기본은 쓰기 없는 드라이런이며, 검증을 통과하고 담당자가 미리보기에서 승인한 건만 테스트 쓰기를 명시적으로 켠 뒤 등록합니다.
2. **이슈 관리:** 고객사마다 스페이스를 만들지 않고, 내부 요청·이슈 스페이스 하나에서 `고객사` 단일 선택 필드로 구분합니다. 미배정·확인일 경과·실질 진행 없음은 팀 공용 목록에 표시합니다. AI는 기록을 근거로 다음 조치를 제안하고 실제 처리와 종료는 담당자가 결정합니다.
3. **Oracle SR:** 승인된 테넌시의 SR을 읽기 전용으로 조회해 별도 내부 Jira SR 스페이스에 동기화합니다. 관련 요청 이슈와는 담당자가 Jira 링크로 연결합니다. 허용된 대화가 있으면 MSP가 자료를 준비해야 하는지, 벤더 회신을 기다리거나 재문의해야 하는지 제안합니다. SR 상태만으로 결정하지 않고 Oracle에 자동 회신하지 않습니다.
4. **이번 범위 제외:** 메일·메신저 자동 수집과 기존 고객용 JSM 연동은 미룹니다. 고객사 확대 시 기존 JSM 요청을 내부 Jira에 등록하는 입력 연동을 추가하며, 고객용 포털은 유지하고 JSM에 쓰지 않습니다.

### 구축 순서

기존 VM의 원본 n8n과 두 Jira 테스트 스페이스를 확인합니다. 가상 요청 미리보기 → 승인 후 테스트 등록 → 독립 후속 알림 검증 순서로 진행합니다. 고객 응대와 SR 조치 기한은 따로 관리합니다. SR 권한 확인은 병행하며 접수 검증을 막지 않습니다. 단계별 작업과 완료 기준은 [OCI 상세 구축 계획](docs/oci-rollout-plan.md#한국어)을 참고하세요.

기존 OCI VM과 Docker Compose를 재사용하고, n8n 운영 DB와 OpsFlow 업무 DB는 역할과 함께 분리합니다. SR 동기화는 별도 Python 예약 작업으로 실행합니다. 공개 저장소에는 가상 예시만 두며, 실제 고객 데이터·인증 정보·내부 설정이나 실행 기록은 올리지 않습니다.
