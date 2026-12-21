# Database

[English](#database) · [한국어](#한국어)

Versioned migrations for the `opsflow` database live in `migrations/`. They are applied by hand with `psql` as `opsflow_n8n` in the pilot Compose project; record each run in the rollout plan.

The account names in these files were changed on 2026-12-20 (`opsflow_app` → `opsflow_n8n`, `opsflow_admin` → `opsflow_backend`). A database built earlier already has the tables; rename its accounts once with the runbook step [Rename everything](../docs/operations-runbook.md#rename-everything-on-a-vm-set-up-before-2026-12-21) instead of running the files again.

| File | Purpose |
| --- | --- |
| [`0001_followup_alert.sql`](migrations/0001_followup_alert.sql) | Phase 5B follow-up alert tables |
| [`0002_followup_alert_history.sql`](migrations/0002_followup_alert_history.sql) | `alert_sent` as per-run send history (daily briefing) |
| [`0003_ai_briefing.sql`](migrations/0003_ai_briefing.sql) | Phase 5D AI switch and `ai_issue_insight` |
| [`0004_daytime_checks.sql`](migrations/0004_daytime_checks.sql) | Phase 5E check switch, `alert_message`, customer main and backup owner, promise and comment columns, new rules |
| [`0005_mail_intake.sql`](migrations/0005_mail_intake.sql) | Phase 5C `mail_message`: registered mails by Message-ID, for duplicate and reply checks |
| [`0006_mail_customer.sql`](migrations/0006_mail_customer.sql) | Phase 5C: adds the customer to `mail_message`; the same mail may be registered once per customer |
| [`0007_member_access.sql`](migrations/0007_member_access.sql) | Phase 5F and 5G: `opsflow_member` (members and roles shared by the intake web and the admin page) and `admin_audit`, and the grants of the admin API role `opsflow_backend` (create the role first, [guide 5F.2.1](../docs/phases/phase-5f.md#5f21-add-the-keys-to-env-and-create-the-database-role)) |
| [`0012_similar_issue.sql`](migrations/0012_similar_issue.sql) | Phase 5I similar issues: switches, `similar_issue_card` (one AI card and vector per issue), `similar_card_cursor`, `similar_issue_run`, `similar_issue_link`. Needs the `vector` extension, created once as `postgres` ([guide 5I.2](../docs/phases/phase-5i.md#5i2-switch-the-database-image-to-pgvector)) |
| [`0013_similar_bot_account.sql`](migrations/0013_similar_bot_account.sql) | Phase 5I: `alert_setting.jira_bot_account_id`, the Jira account ID of `opsflow-bot`, set by hand ([guide 5I.3](../docs/phases/phase-5i.md#5i3-add-the-tables-and-switches)) |

Migrations hold structure only, never channel IDs, site addresses or tokens. See the [Phase 2 restore drill](../docs/phase-2-restore-drill.md) for the pilot database and restore record. Never commit database dumps.

---

## 한국어

`opsflow` DB의 버전별 마이그레이션은 `migrations/`에 둡니다. 파일럿 Compose 프로젝트에서 `opsflow_n8n` 계정으로 `psql`을 사용해 직접 적용하고, 적용 결과는 구축 계획에 기록합니다.

이 파일들의 계정 이름은 2026-12-20에 바꿨습니다(`opsflow_app` → `opsflow_n8n`, `opsflow_admin` → `opsflow_backend`). 그 전에 만든 DB에는 표가 이미 있으므로 파일을 다시 실행하지 말고, 관리자 가이드의 [이름 모두 바꾸기](../docs/operations-runbook.md#2026-12-21-전에-구축한-vm에서-이름-모두-바꾸기)로 계정 이름만 한 번 바꿉니다.

| 파일 | 용도 |
| --- | --- |
| [`0001_followup_alert.sql`](migrations/0001_followup_alert.sql) | Phase 5B 후속 알림 테이블 |
| [`0002_followup_alert_history.sql`](migrations/0002_followup_alert_history.sql) | 아침 브리핑용으로 `alert_sent`를 실행별 발송 이력으로 변경 |
| [`0003_ai_briefing.sql`](migrations/0003_ai_briefing.sql) | Phase 5D AI 스위치와 `ai_issue_insight` |
| [`0004_daytime_checks.sql`](migrations/0004_daytime_checks.sql) | Phase 5E 확인 스위치, `alert_message`, 고객사 정·부 담당, 약속·댓글 칸, 새 규칙 |
| [`0005_mail_intake.sql`](migrations/0005_mail_intake.sql) | Phase 5C `mail_message`: 중복·회신 확인용으로 등록한 메일을 Message-ID로 기록 |
| [`0006_mail_customer.sql`](migrations/0006_mail_customer.sql) | Phase 5C: `mail_message`에 고객사를 넣음. 같은 메일은 고객사마다 한 번 등록 가능 |
| [`0007_member_access.sql`](migrations/0007_member_access.sql) | Phase 5F·5G: `opsflow_member`(접수 웹과 관리자 페이지가 함께 쓰는 회원과 역할), `admin_audit`, 관리자 API 계정 `opsflow_backend` 권한(계정을 먼저 만듦, [가이드 5F.2.1](../docs/phases/phase-5f.md#5f21-env에-키-추가와-db-계정-만들기)) |
| [`0012_similar_issue.sql`](migrations/0012_similar_issue.sql) | Phase 5I 유사 이슈: 스위치, `similar_issue_card`(이슈마다 AI 카드와 벡터), `similar_card_cursor`, `similar_issue_run`, `similar_issue_link`. `vector` 확장이 필요하며 `postgres` 계정으로 한 번 만듦([가이드 5I.2](../docs/phases/phase-5i.md#5i2-db-이미지를-pgvector로-바꾸기)) |
| [`0013_similar_bot_account.sql`](migrations/0013_similar_bot_account.sql) | Phase 5I: `opsflow-bot`의 Jira 계정 ID `alert_setting.jira_bot_account_id`. 직접 넣음([가이드 5I.3](../docs/phases/phase-5i.md#5i3-테이블과-스위치-추가)) |

마이그레이션에는 구조만 두고 채널 ID, 사이트 주소, 토큰은 넣지 않습니다. 파일럿의 데이터베이스 구성과 복원 검증은 [Phase 2 복원 문서](../docs/phase-2-restore-drill.md#한국어)를 참고하세요. 데이터베이스 덤프는 커밋하지 않습니다.
