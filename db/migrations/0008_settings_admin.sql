-- OpsFlow Phase 5F.5·5G.4: settings page writes switches, holidays, members and clears AI judgements
-- 설정 화면이 알림 스위치·Jira 주소, 휴무일, 회원을 바꾸고 AI 판단을 지울 수 있게 관리자 API 계정 권한을 넓힙니다.
-- opsflow_n8n(테이블 소유자)으로 0007 다음에 한 번 실행합니다.
BEGIN;

-- 휴무일 추가·이름 변경·삭제(아침 브리핑과 업무 중 확인이 이 날을 건너뜀).
GRANT INSERT, UPDATE, DELETE ON alert_holiday TO opsflow_backend;

-- AI 판단 다시 하기: 지우기만 합니다. 내용(SELECT)은 여전히 읽지 못합니다.
GRANT DELETE ON ai_issue_insight TO opsflow_backend;

COMMIT;
