# Phase 0 preflight

[English](#phase-0-preflight) · [한국어](#한국어)

> Historical preflight checklist. The POP3 row documents an earlier option, not a current MVP requirement. For the current engineer-initiated intake path, use the [OCI rollout plan](oci-rollout-plan.md).

Phase 0 does not provision resources or connect a live integration. Record actual
values in an approved private work location, never in this repository.

| Check | Gate before the next phase |
| --- | --- |
| OCI regions and capacity | Authorized managing tenancy, confirmed Compute and inference region subscriptions, supported image/shape, quota and budget. Start evaluating 2 OCPUs and 16 GiB, not a committed allocation. |
| Connectivity | Reuse an approved private subnet and admin path. Allow only necessary outbound HTTPS and DNS through approved routing. Do not publish n8n or PostgreSQL ports. |
| Jira Cloud | Use an isolated internal Jira space for testing and a dedicated internal Jira space for live operations. Verify permissions and notifications before writes. JSM is not a write target. |
| Groupware POP3 (historical) | Approved dedicated test mailbox, authenticated and certificate-validated POP3/TLS access from the VM, stable UIDL, and verified retention without DELE. Do not use IMAP or connect the live mailbox during preflight. |
| OCI GenAI | Confirm an available on-demand model, endpoint, approved authentication and retention. Use synthetic input only until approved for real data. |
| Persistence | Separate database roles; agree backup location, retention, recovery ownership and restore test. |
| GitHub | Confirm owner/visibility and scan all tracked files. Check secret scanning and push protection. |

## Verification sequence

1. Console: tenancy region menu → Manage Regions. In the Compute region, use
   Governance & Administration → Limits, Quotas and Usage to look up shape limits.
   Shape visibility does not prove capacity at deployment.
2. Console: in the inference region, open Analytics & AI → AI Services →
   Generative AI. Confirm the selected model and API support. Do not enter real case text.
3. Identify Jira's sandbox write path and test notification destination. An internal
   manual form and outbound brief come before inbound Chat webhooks.
4. Review the staged Git diff. Do not paste console output, identifiers, screenshots,
   or credentials into a public issue or chat.

## Official references

- [OCI service limits](https://docs.oracle.com/en-us/iaas/Content/General/service-limits/view-tenancy.htm)
- [OCI GenAI model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm)
- [OCI GenAI data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)
- [n8n Docker Compose installation](https://docs.n8n.io/deploy/host-n8n/install-options/install-using-docker-compose/)
- [POP3: RFC 1939](https://www.rfc-editor.org/rfc/rfc1939)
- [TLS for email access: RFC 8314](https://www.rfc-editor.org/rfc/rfc8314)
- [Jira Cloud issue APIs](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)
- [GitHub push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection)

---

## 한국어

이 문서는 초기 환경을 점검한 기록입니다. Phase 0에서는 클라우드 리소스를 만들거나 실제 서비스에 연결하지 않습니다. 실제 설정값은 승인된 비공개 업무 공간에만 기록합니다. **현재 MVP는 메일함을 자동 수집하지 않습니다.** 아래 POP3 항목은 초기 검토 이력으로, 최신 구현 순서는 [OCI 구축 계획](oci-rollout-plan.md#한국어)을 따릅니다.

| 항목 | 다음 단계 전 확인할 내용 |
| --- | --- |
| OCI 리전·용량 | 승인된 관리 테넌시, Compute·추론 리전 구독, 지원 이미지·Shape, 할당량과 예산을 확인합니다. 2 OCPU·16 GiB는 검토 시작점이며 확정 할당이 아닙니다. |
| 네트워크 | 승인된 사설 서브넷과 관리자 접속 경로를 사용합니다. 승인된 경로에서 필요한 HTTPS·DNS만 허용하며 n8n과 PostgreSQL을 외부에 공개하지 않습니다. |
| Jira Cloud | 격리된 내부 테스트 스페이스와 내부 운영 스페이스를 구분합니다. 쓰기 전 권한과 알림 범위를 확인합니다. JSM은 쓰기 대상이 아닙니다. |
| 그룹웨어 POP3 (과거 검토) | 전용 테스트 사서함, 인증·인증서 검증을 거친 POP3/TLS, 안정적인 UIDL, `DELE` 없이 원본이 보존되는지를 검토했습니다. 사전 점검에서 운영 사서함이나 IMAP은 연결하지 않습니다. |
| OCI GenAI | 온디맨드 모델, 엔드포인트, 승인된 인증과 보존 정책을 확인합니다. 실제 데이터 사용 승인 전에는 가상 입력만 사용합니다. |
| 데이터 보관·복구 | DB 역할을 분리하고 백업 보관 위치와 기간, 복구 담당자 및 복원 시험을 정합니다. |
| GitHub | 소유자와 공개 범위를 확인하고 Git 추적 파일을 검사합니다. 비밀 검사와 푸시 보호도 확인합니다. |

### 확인 순서

1. OCI 콘솔의 리전 관리에서 리전 구독을 확인하고 Compute 리전의 한도·할당량 메뉴에서 Shape 한도를 확인합니다. Shape가 목록에 표시된다고 실제 배포 용량이 확보된 것은 아닙니다.
2. 추론 리전의 Generative AI 메뉴에서 선택한 모델과 API 지원을 확인합니다. 실제 요청 내용을 입력하지 않습니다.
3. Jira 테스트 쓰기 경로와 알림 목적지를 확인합니다. 초기에는 외부 Chat 웹훅보다 내부 수동 폼과 내부 알림을 먼저 검증합니다.
4. 스테이징된 Git 변경을 확인합니다. 콘솔 출력, 식별자, 스크린샷이나 인증 정보를 공개 이슈 또는 공개 채팅에 붙이지 않습니다.

공식 자료는 위 [Official references](#official-references)를 참고하세요.
