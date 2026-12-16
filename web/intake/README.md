# Intake web

[English](#intake-web) · [한국어](#한국어)

Static page that replaces the two n8n forms for customer request intake (IN-01 to IN-07). The page holds no secrets and calls only two same-origin paths. nginx (`intake-web`) forwards them to n8n webhooks and adds the webhook header; the n8n editor, `/rest` and test webhooks are not served.

| Page path | n8n workflow | n8n webhook path |
| --- | --- | --- |
| `POST /api/intake/v1/draft` | `opsflow-intake-draft-api` | `opsflow/intake/v1/draft` |
| `POST /api/intake/v1/submit` | `opsflow-intake-submit-api` | `opsflow/intake/v1/submit` |
| `POST /api/intake/v1/mail-check` | `opsflow-intake-mail-check-api` | `opsflow/intake/v1/mail-check` |

- **Draft request:** `source_channel` (`email`, `messaging`, `phone`), `source_text`. **Response:** `status: "ok"`, `intake_id`, `submitted_at`, `source_channel`, `draft` (`title`, `customer` or empty, `customer_suggested`, `contact` (the person who wrote or sent the request, never the greeting's addressee, CC or MSP staff), `start_date` (`YYYY-MM-DD` only when the source text states the first-contact day, otherwise empty), `bullets[]`), `options` (`customers`, `origins` from Jira create metadata; `assignees` as `[{account_id, name}]`: the active members of the Jira group `opsflow-oci-msp-team`, read with a separate read-only credential that has granular scopes, or `null` when that lookup failed; the page then offers only 「미배정」). `defaults.start_date` is no longer used by the page.
- **Submit request:** `intake_id`, `source_channel`, `source_text`, `title`, `customer`, `contact`, `origin`, `start_date`, `assignee_account_id` (Jira account ID, or empty for unassigned; the reviewer must choose a person or "unassigned"), `assignee_name` (display only), `bullets[]` (1–4 `{label, text}`). The submit API re-reads the group and checks that the account is still an active member before claiming the intake ID and returns `400 invalid` with `assignee_account_id` if not. The new issue's type is 작업 and its reporter is the account that owns the scoped API token; there is no separate integration account. **Response:** `200 created` or `200 created_unrecorded` with `jira_key`, `409 duplicate`, `400 invalid` with field errors. Any other result is shown as unknown and the page does not resend it (IN-08).
- n8n validates every value again and maps customer and origin names to Jira option IDs from current metadata.
- n8n setup, node by node: [Phase 4 guide](../../docs/phases/phase-4.md) (draft) and [Phase 5A guide](../../docs/phases/phase-5a.md) (submit and this page).
- Configuration comes from environment variables in the private `.env`: `OPSFLOW_INTAKE_WEBHOOK_KEY` and optional `OPSFLOW_JIRA_BROWSE_BASE`. See [`deploy/nginx/templates/intake-web.conf.template`](../../deploy/nginx/templates/intake-web.conf.template).
- **Mail files (Phase 5C, ML-01):** an `.eml` (groupware **원문 받기**) or `.msg` (dragged out of classic Outlook) can be dropped anywhere on the first screen or chosen with **파일 선택**. [`assets/mail.js`](assets/mail.js) reads it in the browser with the bundle in [`assets/vendor/`](assets/vendor/), loaded only on the first drop. The page shows the subject, sender, recipients, sent time (KST), the attachments (inline images marked) and the original file, a rule-based note when the mail looks like a reply or forward, and fills **상세 내용** with header lines and the newly written body (quoted earlier mails only on request). The start date on the review screen comes from the mail. Right after reading, the page asks the mail-check API whether the mail is registered (below); attachments are not uploaded yet. Synthetic test files: [`fixtures/mail/`](../../fixtures/mail/).
- **Mail check (Phase 5C, ML-02, ML-07):** request `message_key` (Message-ID with `<>`, or `nomid:<sender>|<sent minute>|<normalised subject>`), `references[]` (Message-IDs from `In-Reply-To` and `References`), `quotes[]` (`{sender, sent_minute, subject_norm}` from quoted header blocks); no body text or attachments. **Response:** `status: "ok"`, `verdict` (`duplicate`, `pending`, `linked`, `unknown`), `same_mail` (`{jira_key, intake_id}` or `null`), `issues[]` (`{jira_key, pending, matches[]}`, matches `reply_header` or `quoted_mail`). The page blocks `duplicate` and `pending`; `linked`, or `unknown` with reply signs, needs the tick *등록된 건과 다른 새 요청이 맞습니다*; if the check fails, a first mail proceeds with a warning. The submit request then carries `mail` (`message_key`, `sender`, `sent_at`, `subject`, `subject_norm`), and the submit API answers `409 duplicate` with `mail_duplicate: true` and the stored `jira_key` (or `null`) when that mail is already recorded. Node by node: [Phase 5C guide](../../docs/phases/phase-5c.md#5c10-build-the-mail-check-api).
- **Rebuilding the bundle:** in [`vendor-src/`](vendor-src/) run `npm ci` (or `npm install`) and `npm run build`; versions are pinned in its `package.json`, and licenses are in [`assets/vendor/THIRD-PARTY-LICENSES.txt`](assets/vendor/THIRD-PARTY-LICENSES.txt). Do not copy `vendor-src/` to the server.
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
| `POST /api/intake/v1/mail-check` | `opsflow-intake-mail-check-api` | `opsflow/intake/v1/mail-check` |

- **초안 요청:** `source_channel`(`email`, `messaging`, `phone`), `source_text`. **응답:** `status: "ok"`, `intake_id`, `submitted_at`, `source_channel`, `draft`(`title`, `customer` 또는 빈 값, `customer_suggested`, `contact`(요청을 쓰거나 보낸 사람. 인사말의 받는 사람, 참조, MSP 직원은 제외), `start_date`(원문에 첫 연락일이 분명할 때만 `YYYY-MM-DD`, 아니면 빈 값), `bullets[]`), `options`(Jira 생성 메타데이터의 `customers`, `origins`, `assignees` `[{account_id, name}]`: Jira 그룹 `opsflow-oci-msp-team`의 활성 멤버. Granular 범위를 가진 별도 읽기 전용 자격 증명으로 조회하며, 실패하면 `null`이고 페이지는 「미배정」만 보여 줍니다). 페이지는 더 이상 `defaults.start_date`를 쓰지 않습니다.
- **등록 요청:** `intake_id`, `source_channel`, `source_text`, `title`, `customer`, `contact`, `origin`, `start_date`, `assignee_account_id`(Jira 계정 ID. 미배정이면 빈 값이며, 검토자는 사람이나 「미배정」 중 하나를 꼭 고릅니다), `assignee_name`(표시용), `bullets[]`(1~4개 `{label, text}`). 등록 API는 접수 ID를 선점하기 전에 그룹을 다시 읽어 그 계정이 지금도 활성 멤버인지 확인하고, 아니면 `assignee_account_id` 오류와 함께 `400 invalid`를 돌려줍니다. 새 이슈의 업무 유형은 작업이고, 보고자는 범위 지정 API 토큰의 주인 계정입니다. 전용 연동 계정은 두지 않습니다. **응답:** `200 created` 또는 `200 created_unrecorded`(+`jira_key`), `409 duplicate`, `400 invalid`(+필드별 오류). 그 밖의 결과는 확인 필요로 표시하고 페이지에서 다시 보내지 않습니다(IN-08).
- n8n이 모든 값을 다시 검증하고, 고객사·발생 경로 이름을 현재 메타데이터의 Jira 옵션 ID로 바꿉니다.
- n8n 노드별 구성: [Phase 4 가이드](../../docs/phases/phase-4.md#한국어)(초안), [Phase 5A 가이드](../../docs/phases/phase-5a.md#한국어)(등록과 이 페이지).
- 설정은 비공개 `.env`의 환경 변수로 넣습니다: `OPSFLOW_INTAKE_WEBHOOK_KEY`, 선택 항목 `OPSFLOW_JIRA_BROWSE_BASE`. [`deploy/nginx/templates/intake-web.conf.template`](../../deploy/nginx/templates/intake-web.conf.template)를 참고하세요.
- **메일 파일(Phase 5C, ML-01):** `.eml`(그룹웨어 **원문 받기**)이나 `.msg`(클래식 Outlook에서 끌어낸 파일)를 첫 화면 어디에나 놓거나 **파일 선택**으로 고를 수 있습니다. [`assets/mail.js`](assets/mail.js)가 처음 놓을 때만 불러오는 [`assets/vendor/`](assets/vendor/)의 묶음 파일로 브라우저 안에서 읽습니다. 화면에는 제목, 보낸 사람, 받는 사람, 보낸 시각(KST), 첨부(본문 이미지 표시)와 원본 파일, 회신·전달로 보일 때의 규칙 기반 안내가 보이고, **상세 내용**은 머리글 줄과 새로 쓴 본문으로 채워집니다(인용된 이전 메일은 선택할 때만). 검토 화면의 시작일은 메일 날짜로 채웁니다. 읽은 직후 페이지가 메일 확인 API에 등록 여부를 묻습니다(아래). 첨부는 아직 올리지 않습니다. 가상 테스트 파일: [`fixtures/mail/`](../../fixtures/mail/).
- **메일 확인(Phase 5C, ML-02, ML-07):** 요청 `message_key`(`<>`를 포함한 Message-ID, 없으면 `nomid:<발신자>|<보낸 시각(분)>|<정규화한 제목>`), `references[]`(`In-Reply-To`·`References`의 Message-ID), `quotes[]`(인용 머리글 블록의 `{sender, sent_minute, subject_norm}`). 본문과 첨부는 보내지 않습니다. **응답:** `status: "ok"`, `verdict`(`duplicate`, `pending`, `linked`, `unknown`), `same_mail`(`{jira_key, intake_id}` 또는 `null`), `issues[]`(`{jira_key, pending, matches[]}`, matches는 `reply_header`나 `quoted_mail`). 페이지는 `duplicate`·`pending`을 막고, `linked`이거나 회신 신호가 있는 `unknown`이면 *등록된 건과 다른 새 요청이 맞습니다*를 체크해야 진행합니다. 확인에 실패하면 첫 메일은 경고와 함께 진행합니다. 등록 요청에는 `mail`(`message_key`, `sender`, `sent_at`, `subject`, `subject_norm`)이 붙고, 그 메일이 이미 기록돼 있으면 등록 API가 `409 duplicate`와 `mail_duplicate: true`, 저장된 `jira_key`(또는 `null`)를 돌려줍니다. 노드별 구성: [Phase 5C 가이드](../../docs/phases/phase-5c.md#5c10-메일-확인-api-만들기).
- **묶음 파일 다시 만들기:** [`vendor-src/`](vendor-src/)에서 `npm ci`(또는 `npm install`)와 `npm run build`를 실행합니다. 버전은 그 폴더의 `package.json`에 고정했고, 라이선스는 [`assets/vendor/THIRD-PARTY-LICENSES.txt`](assets/vendor/THIRD-PARTY-LICENSES.txt)에 있습니다. `vendor-src/`는 서버에 복사하지 않습니다.
- `?mock=1`로 열면 API를 호출하지 않고 가상 응답으로 화면을 확인할 수 있습니다.
- 글꼴은 이 서버에서만 제공합니다: Pretendard Variable(SIL Open Font License 1.1, `assets/fonts/Pretendard-LICENSE.txt`). CDN이나 외부 글꼴은 불러오지 않습니다.

상태: 파일럿 VM에 반영해 가상 데이터로 확인했습니다. 확인한 것, 육안으로만 확인한 것, 남은 것은 [구축 계획 Phase 5A](../../docs/oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)를 참고하세요.
