# Intake web

[English](#intake-web) · [한국어](#한국어)

Static page that replaces the two n8n forms for customer request intake (IN-01 to IN-07). The page holds no secrets and calls only two same-origin paths. nginx (`intake-web`) forwards them to n8n webhooks and adds the webhook header; the n8n editor, `/rest` and test webhooks are not served.

| Page path | n8n workflow | n8n webhook path |
| --- | --- | --- |
| `POST /api/intake/v1/draft` | `opsflow-intake-draft-api` | `opsflow/intake/v1/draft` |
| `POST /api/intake/v1/submit` | `opsflow-intake-submit-api` | `opsflow/intake/v1/submit` |

- **Draft request:** `source_channel` (`email`, `messaging`, `phone`), `source_text`. **Response:** `status: "ok"`, `intake_id`, `submitted_at`, `source_channel`, `draft` (`title`, `customer` or empty, `customer_suggested`, `contact` (the person who wrote or sent the request, never the greeting's addressee, CC or MSP staff), `start_date` (`YYYY-MM-DD` only when the source text states the first-contact day, otherwise empty), `bullets[]`), `options` (`customers`, `origins` from Jira create metadata; `assignees` as `[{account_id, name}]`: the active members of the Jira group `opsflow-oci-msp-team`, read with a separate read-only credential that has granular scopes, or `null` when that lookup failed; the page then offers only 「미배정」). `defaults.start_date` is no longer used by the page.
- **Submit request:** `intake_id`, `source_channel`, `source_text`, `title`, `customer`, `contact`, `origin`, `start_date`, `assignee_account_id` (Jira account ID, or empty for unassigned; the reviewer must choose a person or "unassigned"), `assignee_name` (display only), `bullets[]` (1–4 `{label, text}`). The submit API re-reads the group and checks that the account is still an active member before claiming the intake ID and returns `400 invalid` with `assignee_account_id` if not. The new issue's type is 작업 and its reporter is the account that owns the scoped API token; there is no separate integration account. **Response:** `200 created` or `200 created_unrecorded` with `jira_key`, `409 duplicate`, `400 invalid` with field errors. Any other result is shown as unknown and the page does not resend it (IN-08).
- n8n validates every value again and maps customer and origin names to Jira option IDs from current metadata.
- n8n setup, node by node: [Phase 4 guide](../../docs/phases/phase-4.md) (draft) and [Phase 5A guide](../../docs/phases/phase-5a.md) (submit and this page).
- Configuration comes from environment variables in the private `.env`: `OPSFLOW_INTAKE_WEBHOOK_KEY` and optional `OPSFLOW_JIRA_BROWSE_BASE`. See [`deploy/nginx/templates/intake-web.conf.template`](../../deploy/nginx/templates/intake-web.conf.template).
- `?mock=1` shows the page with synthetic responses and makes no API call.
- Fonts are served from this page only: Pretendard Variable (SIL Open Font License 1.1, see `assets/fonts/Pretendard-LICENSE.txt`). No CDN or external font is loaded.

Status: deployed on the pilot VM and checked with synthetic data. See the [rollout plan, Phase 5A](../../docs/oci-rollout-plan.md#phase-5a-create-test-issues-after-review) for what was verified, what was only checked visually, and what remains.

---

## 한국어

고객 요청 접수용 n8n 폼 두 개를 대신하는 정적 웹 페이지입니다(IN-01~IN-07). 페이지에는 비밀값이 없고 같은 출처의 경로 두 개만 호출합니다. nginx(`intake-web`)가 이 경로를 n8n Webhook으로 넘기면서 Webhook 인증 헤더를 붙입니다. n8n 편집기, `/rest`, 테스트 Webhook은 이 서버로 열리지 않습니다.

| 웹 경로 | n8n 워크플로 | n8n Webhook 경로 |
| --- | --- | --- |
| `POST /api/intake/v1/draft` | `opsflow-intake-draft-api` | `opsflow/intake/v1/draft` |
| `POST /api/intake/v1/submit` | `opsflow-intake-submit-api` | `opsflow/intake/v1/submit` |

- **초안 요청:** `source_channel`(`email`, `messaging`, `phone`), `source_text`. **응답:** `status: "ok"`, `intake_id`, `submitted_at`, `source_channel`, `draft`(`title`, `customer` 또는 빈 값, `customer_suggested`, `contact`(요청을 쓰거나 보낸 사람. 인사말의 받는 사람, 참조, MSP 직원은 제외), `start_date`(원문에 첫 연락일이 분명할 때만 `YYYY-MM-DD`, 아니면 빈 값), `bullets[]`), `options`(Jira 생성 메타데이터의 `customers`, `origins`, `assignees` `[{account_id, name}]`: Jira 그룹 `opsflow-oci-msp-team`의 활성 멤버. Granular 범위를 가진 별도 읽기 전용 자격 증명으로 조회하며, 실패하면 `null`이고 페이지는 「미배정」만 보여 줍니다). 페이지는 더 이상 `defaults.start_date`를 쓰지 않습니다.
- **등록 요청:** `intake_id`, `source_channel`, `source_text`, `title`, `customer`, `contact`, `origin`, `start_date`, `assignee_account_id`(Jira 계정 ID. 미배정이면 빈 값이며, 검토자는 사람이나 「미배정」 중 하나를 꼭 고릅니다), `assignee_name`(표시용), `bullets[]`(1~4개 `{label, text}`). 등록 API는 접수 ID를 선점하기 전에 그룹을 다시 읽어 그 계정이 지금도 활성 멤버인지 확인하고, 아니면 `assignee_account_id` 오류와 함께 `400 invalid`를 돌려줍니다. 새 이슈의 업무 유형은 작업이고, 보고자는 범위 지정 API 토큰의 주인 계정입니다. 전용 연동 계정은 두지 않습니다. **응답:** `200 created` 또는 `200 created_unrecorded`(+`jira_key`), `409 duplicate`, `400 invalid`(+필드별 오류). 그 밖의 결과는 확인 필요로 표시하고 페이지에서 다시 보내지 않습니다(IN-08).
- n8n이 모든 값을 다시 검증하고, 고객사·발생 경로 이름을 현재 메타데이터의 Jira 옵션 ID로 바꿉니다.
- n8n 노드별 구성: [Phase 4 가이드](../../docs/phases/phase-4.md#한국어)(초안), [Phase 5A 가이드](../../docs/phases/phase-5a.md#한국어)(등록과 이 페이지).
- 설정은 비공개 `.env`의 환경 변수로 넣습니다: `OPSFLOW_INTAKE_WEBHOOK_KEY`, 선택 항목 `OPSFLOW_JIRA_BROWSE_BASE`. [`deploy/nginx/templates/intake-web.conf.template`](../../deploy/nginx/templates/intake-web.conf.template)를 참고하세요.
- `?mock=1`로 열면 API를 호출하지 않고 가상 응답으로 화면을 확인할 수 있습니다.
- 글꼴은 이 서버에서만 제공합니다: Pretendard Variable(SIL Open Font License 1.1, `assets/fonts/Pretendard-LICENSE.txt`). CDN이나 외부 글꼴은 불러오지 않습니다.

상태: 파일럿 VM에 반영해 가상 데이터로 확인했습니다. 확인한 것, 육안으로만 확인한 것, 남은 것은 [구축 계획 Phase 5A](../../docs/oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)를 참고하세요.
