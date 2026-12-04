# OpsFlow

[English](#opsflow) · [한국어](#한국어)

A self-hosted workflow automation project for managed service provider (MSP) engineers. OpsFlow captures support requests that arrive outside a service desk, prepares Jira Cloud issues, and surfaces follow-up work in a separate internal Jira space. It can coexist with Jira Service Management (JSM) but does not write to JSM, replace the customer portal, or inspect customer cloud resources.

**Status: Phase 2 pilot verified.** n8n and PostgreSQL are running in a private pilot. A same-host restore drill verified sign-in with the existing owner account in a separate Compose project. Intake workflows, external integrations, and AI inference are not yet verified.

## MVP

1. Poll an approved test groupware mailbox over POP3 with TLS, leaving server copies in place. Classify the customer and message type before drafting an issue. Only eligible first requests become draft candidates; follow-ups do not write to Jira.
2. Let engineers capture calls and other requests through a simple internal form. Use the same validation and Jira draft path for both sources.
3. Start with one test customer mapping and an internal Jira sandbox. Dry run is the default and never writes to Jira. A separate enablement step controls sandbox writes.
4. Read Jira to flag unassigned and stale cases. Digest alerts go only to an approved internal destination. AI can draft text and suggest actions, not apply transitions, close issues, or contact customers.

## Architecture

```text
Test groupware mailbox (POP3/TLS) / Internal form
            |
            v
n8n on one OCI Compute VM (Docker Compose)
    |-- PostgreSQL (separate databases and roles)
    |-- Internal Jira Cloud test space
    |-- Internal digest destination
    +-- AI inference sub-workflow -> OCI Generative AI (planned first)
```

Use one VM and one PostgreSQL instance for the pilot. Keep the n8n application database and the OpsFlow business database separate, with distinct connection roles. AI calls will use a shared n8n sub-workflow with a small, versioned input/output contract; providers have no Jira credentials or write tools. OCI Generative AI is the first planned provider. OpenAI, Bedrock, Azure OpenAI, Vertex AI and local models are future considerations, not supported integrations.

## Roadmap

| Phase | Scope |
| --- | --- |
| 0 | Initialize repository and check prerequisites |
| 1 | Set up an approved OCI VM and private network access |
| 2 | Deploy n8n and PostgreSQL; test backup and restore |
| 3 | Validate POP3/TLS, Jira and AI independently with synthetic input |
| 4 | POP3 intake, classification and Jira dry run, then gated sandbox writes |
| 5 | Internal manual capture |
| 6 | Read-only monitoring, draft assistance and internal briefs |
| 7 | Optional inbound Chat, source-only JSM intake and additional mappings |
| 8 | Explore Oracle Support Request integration |

Kubernetes, Redis, GPUs, RAG, multi-node workers and a custom UI are out of scope for the MVP.

## Repository guide

- [Phase 0 preflight](docs/phase-0-preflight.md)
- [Phase 2 pilot backup and restore drill](docs/phase-2-restore-drill.md)
- [Design decisions and MVP tests](docs/mvp-design.md)
- [Public repository security rules](SECURITY.md)
- [`deploy/prepare-pilot.sh`](deploy/prepare-pilot.sh): generates the private pilot Compose files without starting containers
- `db/`, `workflows/`: reserved for later phases
- `fixtures/`: synthetic examples only
- `.env.example`: safe placeholder settings, not a deployment contract

Never commit real mail, customer identifiers, private endpoints, credential material, workflow execution data or screenshots from an internal system.

---

## 한국어

OpsFlow는 MSP(매니지드 서비스 제공업체) 엔지니어를 위한 셀프 호스팅 업무 자동화 프로젝트예요. 헬프데스크 밖에서 들어온 기술지원 요청을 모아 Jira Cloud 이슈 초안을 만들고, 별도 내부 Jira 스페이스에서 후속 조치가 필요한 업무를 확인할 수 있게 합니다. 기존 고객용 Jira Service Management(JSM) 포털은 그대로 유지합니다. OpsFlow는 JSM에 직접 기록하거나 고객사 클라우드 리소스를 조회하지 않습니다.

**현재 상태: Phase 2 파일럿 검증 완료.** 비공개 파일럿 환경에서 n8n과 PostgreSQL을 띄웠습니다. 같은 VM의 별도 Compose 프로젝트에서 백업을 복원하고 기존 Owner 계정으로 로그인하는 것까지 확인했습니다. 요청 접수 워크플로, 외부 서비스 연동, AI 호출은 아직 검증하지 않았습니다.

### MVP 범위

1. 승인된 그룹웨어 테스트 사서함을 POP3/TLS로 주기 조회하고 원본은 서버에 남깁니다. 고객사와 메일 유형을 따로 분류해 조건이 맞는 첫 기술지원 요청만 Jira 초안 후보로 만들고, 후속 답장은 자동 반영하지 않습니다.
2. 전화나 기타 경로로 들어온 요청은 엔지니어가 내부 폼에 등록합니다. 이메일과 내부 폼 모두 동일한 검증과 Jira 초안 작성 절차를 거칩니다.
3. 가상 고객사 한 곳과 내부 Jira 테스트 스페이스로 시작합니다. 기본은 Jira에 아무것도 쓰지 않는 드라이런이며, 테스트 스페이스에 실제 이슈를 만들려면 별도로 활성화해야 합니다.
4. Jira를 읽어 담당자 미지정이나 장기간 업데이트가 없는 이슈를 찾고, 승인된 내부 채널에만 브리핑을 보냅니다. AI는 초안과 후속 조치를 제안할 수 있지만, 이슈 상태를 바꾸거나 종료하거나 고객에게 연락하지 않습니다.

### 구성

서울 리전의 OCI Compute VM 한 대에서 Docker Compose로 n8n과 PostgreSQL을 운영할 계획입니다. PostgreSQL 인스턴스는 하나지만 n8n 운영 DB와 OpsFlow 업무 DB는 분리하고, 접속 역할도 각각 둡니다. n8n은 내부 Jira 테스트 스페이스와 승인된 내부 브리핑 채널에 연결합니다.

AI 호출은 버전이 지정된 입력·출력 형식을 사용하는 n8n 공통 서브워크플로로 분리합니다. 첫 연동 대상은 시카고 리전의 OCI Generative AI입니다. AI에는 Jira 인증 정보나 쓰기 권한을 주지 않습니다. OpenAI, Bedrock, Azure OpenAI, Vertex AI, 로컬 모델은 추후 검토 대상이며 아직 지원하지 않습니다.

### 로드맵

| 단계 | 작업 범위 |
| --- | --- |
| 0 | 저장소 초기화 및 구축 전 점검 |
| 1 | 승인된 OCI VM과 프라이빗 네트워크 접속 구성 |
| 2 | n8n·PostgreSQL 배포 및 백업·복원 검증 |
| 3 | 가상 데이터로 POP3/TLS, Jira, AI를 각각 검증 |
| 4 | POP3 요청 접수·분류를 드라이런으로 검증한 뒤 명시적으로 활성화한 경우에만 테스트 이슈 생성 |
| 5 | 전화·기타 요청을 위한 내부 등록 폼 |
| 6 | 읽기 전용 이슈 모니터링, 초안 작성 지원, 내부 브리핑 |
| 7 | 선택적 Google Chat 접수, 기존 JSM을 입력 전용으로 연동, 고객사 매핑 확대 |
| 8 | Oracle Support Request(SR) 연동 검토 |

기존 JSM 연동은 MVP 이후입니다. 고객 요청은 기존 JSM에서 접수하되, 연동 후 내부 업무는 별도 Jira 이슈로 생성하거나 연결해 관리합니다. Kubernetes, Redis, GPU, RAG, 다중 노드 워커, 별도 UI는 MVP 범위에서 제외합니다.

### 저장소 안내

- [Phase 0 사전 점검표](docs/phase-0-preflight.md)
- [Phase 2 백업·복원 가이드](docs/phase-2-restore-drill.md#한국어)
- [설계 결정 및 MVP 테스트 기준](docs/mvp-design.md)
- [공개 저장소 보안 규칙](SECURITY.md)
- [`deploy/prepare-pilot.sh`](deploy/prepare-pilot.sh): 컨테이너를 시작하지 않고 비공개 배포에 필요한 Compose 설정을 생성
- `db/`, `workflows/`: 후속 단계에서 사용할 디렉터리
- `fixtures/`: 가상 테스트 예시만 포함
- `.env.example`: 예시 설정값이며, 그대로 배포하기 위한 설정은 아님

실제 이메일 원문, 고객 식별 정보, 내부 주소, 인증 정보, 워크플로 실행 데이터, 사내 시스템 화면 캡처는 공개 저장소에 커밋하지 않습니다.
