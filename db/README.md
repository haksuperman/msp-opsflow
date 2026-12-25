# Database

[English](#database) · [한국어](#한국어)

Versioned migrations for the `opsflow` database live in `migrations/`. They are applied by hand with `psql` as `opsflow_n8n` in the Compose project.

To apply them all on a new setup, follow [Phase 2, steps 2.6 and 2.7](../docs/phases/phase-2.md#26-create-the-database-role-for-backend): role, `vector` extension, every file in number order, then the guard table `jira_submission_guard`. On a running system apply only the new files, once each.

| File | Purpose |
| --- | --- |
| [`0001_followup_alert.sql`](migrations/0001_followup_alert.sql) | Phase 5B follow-up alert tables |
| [`0002_followup_alert_history.sql`](migrations/0002_followup_alert_history.sql) | `alert_sent` as per-run send history (daily briefing) |
| [`0003_ai_briefing.sql`](migrations/0003_ai_briefing.sql) | Phase 5D AI switch and `ai_issue_insight` |
| [`0004_daytime_checks.sql`](migrations/0004_daytime_checks.sql) | Phase 5E check switch, `alert_message`, customer main and backup owner, promise and comment columns, new rules |
| [`0005_mail_intake.sql`](migrations/0005_mail_intake.sql) | Phase 5C `mail_message`: registered mails by Message-ID, for duplicate and reply checks |
| [`0006_mail_customer.sql`](migrations/0006_mail_customer.sql) | Phase 5C: adds the customer to `mail_message`; the same mail may be registered once per customer |
| [`0007_member_access.sql`](migrations/0007_member_access.sql) | Phase 5F and 5G: `opsflow_member` (members and roles shared by the intake web and the admin page) and `admin_audit`, and the grants of the admin API role `opsflow_backend` (create the role first, step 2.6) |
| [`0008_settings_admin.sql`](migrations/0008_settings_admin.sql) | Phase 5F: grants the settings page needs to edit routes, switches, holidays and members |
| [`0009_ops_watch.sql`](migrations/0009_ops_watch.sql) | Phase 5F, optional: `ops_watch_alert`, the record of quiet-failure alerts |
| [`0010_drop_ai_reset.sql`](migrations/0010_drop_ai_reset.sql) | Phase 5F: takes back the right to delete AI judgements |
| [`0011_jsm_intake.sql`](migrations/0011_jsm_intake.sql) | Phase 5H: record of JSM requests already registered |
| [`0012_similar_issue.sql`](migrations/0012_similar_issue.sql) | Phase 5I similar issues: switches, `similar_issue_card` (one AI card and vector per issue), `similar_card_cursor`, `similar_issue_run`, `similar_issue_link`. Needs the `vector` extension, created once as `postgres` (step 2.7) |
| [`0013_similar_bot_account.sql`](migrations/0013_similar_bot_account.sql) | Phase 5I: `alert_setting.jira_bot_account_id`, the Jira account ID of `opsflow-bot`, set by hand ([guide 5I.3](../docs/phases/phase-5i.md#5i3-set-the-bot-account-id)) |
| [`0014_similar_flow_card.sql`](migrations/0014_similar_flow_card.sql) | Phase 5I: `purpose` and `process` on `similar_issue_card`, so cards tell apart different work on the same target ([guide 5I.10](../docs/phases/phase-5i.md#5i10-switch-to-flow-cards)) |

Migrations hold structure only, never channel IDs, site addresses or tokens. See the [Phase 2 restore drill](../docs/phase-2-restore-drill.md) for backup and restore. Never commit database dumps.

---

## 한국어

`opsflow` DB의 버전별 마이그레이션은 `migrations/`에 둡니다. Compose 프로젝트에서 `opsflow_n8n` 계정으로 `psql`을 사용해 직접 적용합니다.

새로 구축할 때는 [Phase 2의 2.6·2.7](../docs/phases/phase-2.md#26-backend용-db-계정-만들기)을 따라 계정, `vector` 확장, 모든 파일(번호 순서), 접수 선점 테이블 `jira_submission_guard` 순서로 만듭니다. 쓰고 있는 시스템에는 새로 추가된 파일만 한 번씩 적용합니다.

| 파일 | 용도 |
| --- | --- |
| [`0001_followup_alert.sql`](migrations/0001_followup_alert.sql) | Phase 5B 후속 알림 테이블 |
| [`0002_followup_alert_history.sql`](migrations/0002_followup_alert_history.sql) | 아침 브리핑용으로 `alert_sent`를 실행별 발송 이력으로 변경 |
| [`0003_ai_briefing.sql`](migrations/0003_ai_briefing.sql) | Phase 5D AI 스위치와 `ai_issue_insight` |
| [`0004_daytime_checks.sql`](migrations/0004_daytime_checks.sql) | Phase 5E 확인 스위치, `alert_message`, 고객사 정·부 담당, 약속·댓글 칸, 새 규칙 |
| [`0005_mail_intake.sql`](migrations/0005_mail_intake.sql) | Phase 5C `mail_message`: 중복·회신 확인용으로 등록한 메일을 Message-ID로 기록 |
| [`0006_mail_customer.sql`](migrations/0006_mail_customer.sql) | Phase 5C: `mail_message`에 고객사를 넣음. 같은 메일은 고객사마다 한 번 등록 가능 |
| [`0007_member_access.sql`](migrations/0007_member_access.sql) | Phase 5F·5G: `opsflow_member`(접수 웹과 관리자 페이지가 함께 쓰는 회원과 역할), `admin_audit`, 관리자 API 계정 `opsflow_backend` 권한(계정을 먼저 만듦, 2.6) |
| [`0008_settings_admin.sql`](migrations/0008_settings_admin.sql) | Phase 5F: 설정 화면이 고객사 경로·스위치·휴무일·회원을 바꾸는 데 필요한 권한 |
| [`0009_ops_watch.sql`](migrations/0009_ops_watch.sql) | Phase 5F(선택): 조용한 실패 알림 기록 `ops_watch_alert` |
| [`0010_drop_ai_reset.sql`](migrations/0010_drop_ai_reset.sql) | Phase 5F: AI 판단을 지우는 권한 회수 |
| [`0011_jsm_intake.sql`](migrations/0011_jsm_intake.sql) | Phase 5H: 이미 등록한 JSM 요청 기록 |
| [`0012_similar_issue.sql`](migrations/0012_similar_issue.sql) | Phase 5I 유사 이슈: 스위치, `similar_issue_card`(이슈마다 AI 카드와 벡터), `similar_card_cursor`, `similar_issue_run`, `similar_issue_link`. `vector` 확장이 필요하며 `postgres` 계정으로 한 번 만듦(2.7) |
| [`0013_similar_bot_account.sql`](migrations/0013_similar_bot_account.sql) | Phase 5I: `opsflow-bot`의 Jira 계정 ID `alert_setting.jira_bot_account_id`. 직접 넣음([가이드 5I.3](../docs/phases/phase-5i.md#5i3-봇-계정-id-넣기)) |
| [`0014_similar_flow_card.sql`](migrations/0014_similar_flow_card.sql) | Phase 5I: `similar_issue_card`에 작업 목적(`purpose`)과 진행 흐름(`process`) 추가. 같은 대상의 다른 작업을 구분([가이드 5I.10](../docs/phases/phase-5i.md#5i10-흐름-카드로-바꾸기)) |

마이그레이션에는 구조만 두고 채널 ID, 사이트 주소, 토큰은 넣지 않습니다. 백업과 복원은 [Phase 2 복원 문서](../docs/phase-2-restore-drill.md#한국어)를 참고하세요. 데이터베이스 덤프는 커밋하지 않습니다.
