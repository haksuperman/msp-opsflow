# Public repository boundary

[English](#public-repository-boundary) · [한국어](#한국어)

Publish only reusable source code, sanitized documentation and synthetic fixtures.
Do not publish actual organization or customer names, mailbox addresses, tenant or
resource IDs, addresses or internal domains, Jira projects or tickets, support requests,
secrets, webhook URLs, private screenshots, or customer data in any Git object. This
includes commit messages, n8n workflow exports, pinned data, test logs and pull requests.

- Keep credentials in n8n Credentials or an approved secret store. Preserve the
  n8n encryption key securely and independently of the public repository.
- Use explicit file staging and inspect the staged diff. Review workflow JSON for
  embedded URLs, identifiers, credential references and sample or pinned data.
- Run Gitleaks on the staged change and Git history. A clean scan is not a substitute
  for manual review of private identifiers and operational details.
- Every pull request and every push to `main` runs the **Sensitive data check** workflow
  (Gitleaks plus [`scripts/check_sensitive.py`](scripts/check_sensitive.py)). Environment-specific
  words, such as the real Jira space key, are never written in the repository, not even as a
  search pattern; they are checked from the project's private instructions before a pull
  request is created. The same check can run locally as a pre-commit hook. Setup:
  [Phase 1A guide, steps 1A.8–1A.11](docs/phases/phase-1a.md#1a8-confirm-the-check-runs-on-a-pull-request).
- Check repository-level secret scanning and push protection after creation. Never
  bypass a real alert; revoke exposed credentials and follow incident procedures.
- Use synthetic inputs until data owner approval covers model/provider, processing
  region, data minimization, retention, access, and logging.
- Never file public issues with production traces or credentials.

---

## 한국어

재사용 가능한 코드, 민감 정보를 제거한 문서, 가상 테스트 자료만 공개합니다. 실제 회사·고객사 이름, 메일함 주소, 테넌시·리소스 식별자, 주소나 내부 도메인, Jira 프로젝트·티켓, SR, 인증 정보, 웹훅 URL, 비공개 스크린샷 및 고객 데이터를 Git에 남기지 않습니다. 커밋 메시지, n8n 워크플로 내보내기, 고정 데이터, 테스트 로그 및 PR에도 같은 기준을 적용합니다.

- 인증 정보는 n8n Credentials 또는 승인된 비밀 저장소에 둡니다. n8n 암호화 키도 공개 저장소와 분리해 안전하게 관리합니다.
- 필요한 파일만 스테이징하고 변경 내용을 확인합니다. 워크플로 JSON의 URL·식별자·인증 정보 참조·샘플·고정 데이터를 검토합니다.
- 스테이징된 변경과 Git 이력을 Gitleaks로 검사합니다. 검사 결과가 깨끗해도 내부 식별자나 운영 정보는 직접 확인합니다.
- 모든 PR과 `main` 푸시마다 **Sensitive data check** 워크플로(Gitleaks와 [`scripts/check_sensitive.py`](scripts/check_sensitive.py))가 실행됩니다. 실제 Jira 스페이스 키 같은 환경 전용 단어는 검색 패턴으로도 저장소에 적지 않고, PR을 만들기 전에 프로젝트의 비공개 지침으로 검사합니다. 같은 검사를 로컬 pre-commit hook으로도 돌릴 수 있습니다. 설정: [Phase 1A 가이드 1A.8–1A.11](docs/phases/phase-1a.md#1a8-pr에서-검사가-도는지-확인).
- 저장소의 비밀 검사와 푸시 보호를 확인합니다. 실제 경고를 우회하지 말고, 노출된 인증 정보는 폐기한 뒤 사고 대응 절차를 따릅니다.
- 모델·제공자, 처리 리전, 데이터 최소화, 보존, 접근 권한 및 로그 처리까지 데이터 소유자가 승인하기 전에는 가상 데이터만 사용합니다.
- 운영 환경의 추적 로그나 인증 정보를 공개 이슈에 올리지 않습니다.
