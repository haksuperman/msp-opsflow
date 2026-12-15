# Phase 0 guide: repository and preflight

[English](#phase-0-guide-repository-and-preflight) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** repository scaffold, single-customer pilot scope, public repository rules and the preflight checklist.
- **Partly verified:** the automatic sensitive data check for pull requests (steps 0.8–0.12). It passes locally on every file and every commit. Its first run on GitHub Actions is with the pull request that adds it, and the secret in step 0.8 and the ruleset in step 0.10 are not set yet.
- **Not in scope:** creating cloud resources, testing a connector, or approval to process real customer data.
- The gate for each check is in the [Phase 0 preflight checklist](../phase-0-preflight.md). This guide is the order to run them in.

## Before you start

- A clone of this repository on your workstation.
- OCI Console access to the managing tenancy, Jira Cloud admin access, and owner access to the GitHub repository.
- An approved private place to write down the real values (regions, shapes, model, spaces). Do not write them in this repository.

## Steps

### 0.1 Check the repository structure

- **Where:** workstation terminal, repository root.
- **Do:** run the check script.
- **Paste:**

  ```bash
  bash scripts/check-phase0.sh
  ```

- **Success:** the last line is `Phase 0 structure, gitignore, synthetic JSON and staged diff checks passed.`
- **If it fails:**
  - `Missing or empty: <path>`: the listed file is missing or empty.
  - `Missing ignore rule: <path>`: `.gitignore` no longer ignores that kind of private file.
  - `.env.example must be trackable`: `.gitignore` is ignoring the example file.
  - A `json.tool` error: `fixtures/intake-manual.synthetic.json` is not valid JSON.
  - Lines from `git diff --cached --check`: staged whitespace errors.
- **Source:** Recorded (script in this repository).

### 0.2 Confirm GitHub secret protection

- **Where:** GitHub → repository → **Settings** → **Security** section of the sidebar (code security settings).
- **Do:** check that secret scanning and push protection are enabled.
- **Success:** both show as enabled.
- **If it fails:** only the repository owner can change this setting. Do not push until it is enabled.
- **Source:** Reconstructed. GitHub renames this menu from time to time; follow the push protection documentation under References.

### 0.3 Confirm region subscriptions

- **Where:** OCI Console → region menu at the top → **Manage regions**.
- **Do:** find the Compute region and the GenAI inference region you plan to use.
- **Success:** both are listed as subscribed.
- **If it fails:** an unsubscribed region needs a tenancy administrator's approval. Do not subscribe on your own.
- **Source:** Recorded ([preflight verification sequence](../phase-0-preflight.md#verification-sequence)).

### 0.4 Check Compute limits

- **Where:** OCI Console, Compute region → **Governance & Administration** → **Limits, Quotas and Usage**.
- **Do:** filter by the Compute service and the shape you plan to use; read the limit, usage and availability.
- **Success:** at least 2 OCPUs and 16 GiB are available for the shape. This is a starting point for evaluation, not a committed size.
- **If it fails:** request a limit increase through the approved process. A shape that is listed does not prove capacity at launch time.
- **Source:** Recorded (preflight checklist).

### 0.5 Check the GenAI model

- **Where:** OCI Console, inference region → **Analytics & AI** → **Generative AI**.
- **Do:** confirm that the chosen on-demand chat model is listed and supports the API you plan to call. Do not type real case text into the playground.
- **Success:** the model appears with chat support in that region.
- **If it fails:** compare with the [model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm) list, and read [data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm) before any approval.
- **Source:** Recorded (preflight checklist).

### 0.6 Name the Jira test target

- **Where:** Jira Cloud.
- **Do:** decide which internal Jira space receives test writes and where test notifications go. Creating the space is [Phase 3](phase-3.md).
- **Success:** a test space and a test notification destination are named in your private notes. JSM is not a write target.
- **Source:** Recorded (preflight checklist).

### 0.7 Review before committing

- **Where:** workstation terminal.
- **Do:** read the staged diff before each commit.
- **Paste:**

  ```bash
  git diff --cached
  ```

- **Success:** no console output, identifiers, screenshots, internal addresses or credentials appear.
- **If it fails:** unstage the file (`git restore --staged <file>`) and remove the private content.
- **Source:** Recorded (preflight checklist and [public repository rules](../../SECURITY.md)).

### 0.8 Register project-specific patterns as an Actions secret

Generic rules (email addresses, Atlassian site addresses, OCIDs, UUIDs, IP addresses, Slack webhooks and channel IDs, private keys, authorization headers) live in [`scripts/check_sensitive.py`](../../scripts/check_sensitive.py). Values that only make sense for your environment, such as the real Jira space key or the customer's name, must not be written in this public repository, not even as a search pattern. Store them as a secret.

- **Where:** GitHub → repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
- **Do:** **Name** `SENSITIVE_PATTERNS`. In **Secret**, write one regular expression per line, then select **Add secret**.
- **Paste** (replace each placeholder; keep `\b` so that only the whole word matches):

  ```text
  \b<JIRA_PROJECT_KEY>\b
  <JIRA_SITE_NAME>\.atlassian\.net
  <CUSTOMER_NAME>
  ```

  > **Note:** `<JIRA_PROJECT_KEY>` is the real Jira space key (Jira → the space → **Space settings** → **Details** → **Key**). `<JIRA_SITE_NAME>` is the first part of your Jira address (`https://<JIRA_SITE_NAME>.atlassian.net`, shown in the browser address bar). `<CUSTOMER_NAME>` is the pilot customer's or your company's name as it would appear in a document; add one line per spelling (Korean, English). Add any other value you never want in the repository, one line each.

- **Success:** `SENSITIVE_PATTERNS` appears under **Repository secrets**. GitHub never shows the value again.
- **If it fails:** only users with admin access to the repository can add secrets. To change the list later, select **Update** on the secret and paste the whole list again.
- **Source:** Reconstructed (GitHub documentation under References).

### 0.9 Confirm the check runs on a pull request

The workflow [`.github/workflows/sensitive-check.yml`](../../.github/workflows/sensitive-check.yml) runs on every pull request (opened, new commits, title or body edited) and on every push to `main`. It has two checks:

1. **Gitleaks** looks for tokens, keys and passwords in the new commits.
2. **Sensitive value check** applies the built-in rules and `SENSITIVE_PATTERNS` to added lines, commit messages, and the pull request title and body.

Neither prints the matched text, because the Actions logs of a public repository are public.

- **Where:** GitHub → the pull request → **Checks** tab → **Sensitive data check** → **Secrets and identifiers**.
- **Do:** open the log of the last step.
- **Success:** the check is green and the log ends with `Sensitive value check passed (9 built-in rules, <N> project-specific patterns).`, where `<N>` is the number of lines you saved in step 0.8.
- **If it fails:**
  - `FOUND <rule>: <file>:<line>` or `FOUND <rule>: commit message <sha> line <n>`: open that place, replace the value with a `<PLACEHOLDER>`, and push the fix. For a commit message, rewrite the commits of this pull request before merging. For `PR_TITLE` or `PR_BODY`, edit the pull request text; the check runs again.
  - The log says `0 project-specific patterns`, or warns that `SENSITIVE_PATTERNS` is not set: the secret is missing, or the pull request comes from a fork (GitHub does not pass secrets to pull requests from forks).
  - Gitleaks reports `leaks found`: treat the value as exposed. Revoke or rotate the credential first, then remove it.
  - A synthetic value is flagged (for example a made-up UUID in a fixture): add `sensitive-scan: allow` at the end of that line and say why in the pull request.
- **Source:** Recorded (workflow and script in this repository; local runs on the working tree and the whole history on 2026-12-15).

### 0.10 Require the check before merging

- **Where:** GitHub → repository → **Settings** → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**.
- **Do:** **Ruleset name** `main protection`; **Enforcement status** `Active`; **Target branches** → **Add target** → **Include default branch**; turn on **Require status checks to pass** → **Add checks** → type `Secrets and identifiers` and pick it. Select **Create**.
- **Success:** on an open pull request, the merge box lists **Secrets and identifiers** as required, and merging is blocked while it fails.
- **If it fails:** the check name appears in the list only after it has run at least once (step 0.9).
- **Source:** Reconstructed (GitHub documentation under References; confirm the labels on the real screen).

### 0.11 (Optional) Turn on the local pre-commit hook

The same check can run on your workstation before each commit, so that a value never reaches GitHub.

- **Where:** workstation terminal, repository root.
- **Do:** point Git at the hook folder in this repository, then write your patterns into the ignored `.secrets/` folder.
- **Paste:**

  ```bash
  git config core.hooksPath .githooks
  mkdir -p .secrets
  printf '%s\n' '\b<JIRA_PROJECT_KEY>\b' > .secrets/sensitive-patterns.txt
  git check-ignore .secrets/sensitive-patterns.txt
  ```

  For `<JIRA_PROJECT_KEY>`, see the note under [step 0.8](#08-register-project-specific-patterns-as-an-actions-secret). Add the other lines from step 0.8 the same way.

- **Success:** `git check-ignore` prints `.secrets/sensitive-patterns.txt` (the file is never committed). The next `git commit` prints `Sensitive value check passed (9 built-in rules, 1 project-specific patterns).` If [Gitleaks](https://github.com/gitleaks/gitleaks#installing) is installed, it also prints `no leaks found`.
- **If it fails:**
  - `python3: command not found`: install Python 3, or skip this optional step and rely on step 0.9.
  - A commit is blocked by `FOUND ...`: fix the staged file. `git commit --no-verify` skips the hook, but the pull request check in step 0.9 still runs.
  - `git check-ignore` prints nothing: `.gitignore` lost the `.secrets/` rule. Do not commit; restore the rule first.
- **Source:** Recorded (hook and script in this repository).

### 0.12 Check the whole history on demand

- **Where:** GitHub → repository → **Actions** → **Sensitive data check** → **Run workflow**.
- **Do:** choose branch `main` and **scope** `history` (every commit on every branch) or `tree` (current files only), then select **Run workflow**.
- **Success:** the run is green.
- **If it fails:** a value that is already in an old commit stays public even after a later commit deletes it. Deleting it from the files stops new copies; removing it from history needs a history rewrite and a force push, which only the repository owner decides. If it is a credential, revoke it first in every case.
- **Source:** Recorded (workflow in this repository).

## Exit check

Every row of the [preflight checklist](../phase-0-preflight.md) has an answer in your private notes, step 0.1 passes, and the **Secrets and identifiers** check (step 0.9) is green on the latest pull request.

## Notes

- The intake draft uses the on-demand chat model `openai.gpt-oss-120b` (recorded in the [draft API request body](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt)). Confirm in step 0.5 that it is offered in your inference region.
- The VM shape is chosen here and used in [Phase 1, step 1.5](phase-1.md#15-create-the-vm).
- Commit author emails are public too. To keep a personal address out of new commits, turn on **Keep my email addresses private** and **Block command line pushes that expose my email** under GitHub → your profile → **Settings** → **Emails**, and set `git config user.email` to the `noreply` address shown there.

---

## 한국어

### 상태와 범위

- **완료:** 저장소 초기 구조, 한 고객사 파일럿 범위, 공개 저장소 기준, 사전 점검 목록.
- **일부 검증:** PR 자동 민감 정보 검사(0.8–0.12). 로컬에서 모든 파일과 모든 커밋에 대해 통과했습니다. GitHub Actions 첫 실행은 이 검사를 추가하는 PR에서 하며, 0.8의 Secret과 0.10의 규칙 세트는 아직 설정하지 않았습니다.
- **범위 밖:** 클라우드 리소스 생성, 연동 시험, 실제 고객 데이터 처리 승인.
- 항목별 통과 기준은 [Phase 0 사전 점검](../phase-0-preflight.md#한국어)에 있습니다. 이 가이드는 점검 순서를 정리합니다.

### 시작 전에

- 작업 PC에 이 저장소를 클론해 둡니다.
- 관리 테넌시의 OCI 콘솔 권한, Jira Cloud 관리자 권한, GitHub 저장소 소유자 권한이 필요합니다.
- 실제 값(리전, Shape, 모델, 스페이스)은 승인된 비공개 공간에 적습니다. 이 저장소에는 적지 않습니다.

### 단계

#### 0.1 저장소 구조 점검

- **화면:** 작업 PC 터미널, 저장소 최상위 폴더.
- **할 일:** 점검 스크립트를 실행합니다.
- **붙여 넣을 내용:**

  ```bash
  bash scripts/check-phase0.sh
  ```

- **성공 시:** 마지막 줄에 `Phase 0 structure, gitignore, synthetic JSON and staged diff checks passed.`가 나옵니다.
- **실패 시 확인:**
  - `Missing or empty: <경로>`: 해당 파일이 없거나 비어 있습니다.
  - `Missing ignore rule: <경로>`: `.gitignore`가 그 종류의 비공개 파일을 더 이상 무시하지 않습니다.
  - `.env.example must be trackable`: `.gitignore`가 예시 파일을 무시하고 있습니다.
  - `json.tool` 오류: `fixtures/intake-manual.synthetic.json`의 JSON 문법이 틀렸습니다.
  - `git diff --cached --check`가 출력한 줄: 스테이징된 변경에 공백 오류가 있습니다.
- **근거:** 기록됨(이 저장소의 스크립트).

#### 0.2 GitHub 비밀 보호 확인

- **화면:** GitHub → 저장소 → **Settings** → 왼쪽 메뉴의 **Security** 구역(코드 보안 설정).
- **할 일:** 비밀 검사(secret scanning)와 푸시 보호(push protection)가 켜져 있는지 봅니다.
- **성공 시:** 둘 다 사용(Enabled)으로 표시됩니다.
- **실패 시 확인:** 저장소 소유자만 바꿀 수 있습니다. 켜기 전에는 푸시하지 않습니다.
- **근거:** 재구성. GitHub가 메뉴 이름을 가끔 바꾸므로 아래 참고 문서의 푸시 보호 문서를 따릅니다.

#### 0.3 리전 구독 확인

- **화면:** OCI 콘솔 → 상단 리전 메뉴 → **Manage regions**.
- **할 일:** 쓸 Compute 리전과 GenAI 추론 리전을 찾습니다.
- **성공 시:** 두 리전 모두 구독됨(Subscribed)으로 보입니다.
- **실패 시 확인:** 구독되지 않은 리전은 테넌시 관리자 승인이 필요합니다. 임의로 구독하지 않습니다.
- **근거:** 기록됨([사전 점검 확인 순서](../phase-0-preflight.md#확인-순서)).

#### 0.4 Compute 한도 확인

- **화면:** OCI 콘솔, Compute 리전 → **Governance & Administration** → **Limits, Quotas and Usage**.
- **할 일:** Compute 서비스와 쓸 Shape로 거른 뒤 한도, 사용량, 가용량을 봅니다.
- **성공 시:** 해당 Shape에 2 OCPU·16 GiB 이상이 남아 있습니다. 검토 시작점이며 확정 크기가 아닙니다.
- **실패 시 확인:** 승인된 절차로 한도 증설을 요청합니다. Shape가 목록에 보인다고 실제 생성 시점의 용량이 보장되지는 않습니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.5 GenAI 모델 확인

- **화면:** OCI 콘솔, 추론 리전 → **Analytics & AI** → **Generative AI**.
- **할 일:** 고른 온디맨드 채팅 모델이 목록에 있고, 호출할 API를 지원하는지 봅니다. 플레이그라운드에 실제 요청 내용을 넣지 않습니다.
- **성공 시:** 그 리전에서 모델이 채팅 지원으로 표시됩니다.
- **실패 시 확인:** [모델·엔드포인트 리전](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm) 목록과 비교하고, 승인 전에 [데이터 처리](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)를 읽습니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.6 Jira 테스트 대상 정하기

- **화면:** Jira Cloud.
- **할 일:** 테스트 쓰기를 받을 내부 Jira 스페이스와 테스트 알림 목적지를 정합니다. 스페이스 생성은 [Phase 3](phase-3.md#한국어)에서 합니다.
- **성공 시:** 비공개 메모에 테스트 스페이스와 알림 목적지가 적혀 있습니다. JSM은 쓰기 대상이 아닙니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.7 커밋 전 검토

- **화면:** 작업 PC 터미널.
- **할 일:** 커밋할 때마다 스테이징된 변경을 읽습니다.
- **붙여 넣을 내용:**

  ```bash
  git diff --cached
  ```

- **성공 시:** 콘솔 출력, 식별자, 스크린샷, 내부 주소, 인증 정보가 없습니다.
- **실패 시 확인:** `git restore --staged <파일>`로 스테이징을 풀고 비공개 내용을 지웁니다.
- **근거:** 기록됨(사전 점검 목록과 [공개 저장소 보안 기준](../../SECURITY.md)).

#### 0.8 환경 전용 검사 패턴을 Actions Secret으로 등록

일반 규칙(이메일 주소, Atlassian 사이트 주소, OCID, UUID, IP 주소, Slack 웹훅·채널 ID, 개인 키, 인증 헤더)은 [`scripts/check_sensitive.py`](../../scripts/check_sensitive.py)에 있습니다. 실제 Jira 스페이스 키나 고객사 이름처럼 우리 환경에서만 의미 있는 값은 검색 패턴으로도 공개 저장소에 적으면 안 되므로 Secret에 저장합니다.

- **화면:** GitHub → 저장소 → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
- **할 일:** **Name**에 `SENSITIVE_PATTERNS`를 입력합니다. **Secret**에 정규식을 한 줄에 하나씩 쓰고 **Add secret**을 누릅니다.
- **붙여 넣을 내용**(자리표시자를 바꿉니다. 단어 전체만 맞도록 `\b`는 남겨 둡니다):

  ```text
  \b<JIRA_PROJECT_KEY>\b
  <JIRA_SITE_NAME>\.atlassian\.net
  <CUSTOMER_NAME>
  ```

  > **참고:** `<JIRA_PROJECT_KEY>`는 실제 Jira 스페이스 키입니다(Jira → 해당 스페이스 → **Space settings** → **Details** → **Key**). `<JIRA_SITE_NAME>`은 Jira 주소 `https://<JIRA_SITE_NAME>.atlassian.net`의 앞부분입니다(브라우저 주소창에서 확인). `<CUSTOMER_NAME>`은 문서에 쓰일 법한 파일럿 고객사나 우리 회사 이름이며, 표기마다(한글·영문) 한 줄씩 넣습니다. 저장소에 절대 들어가면 안 되는 다른 값도 한 줄씩 추가합니다.

- **성공 시:** **Repository secrets** 목록에 `SENSITIVE_PATTERNS`가 보입니다. GitHub는 값을 다시 보여 주지 않습니다.
- **실패 시 확인:** 저장소 관리자(admin)만 Secret을 추가할 수 있습니다. 목록을 바꿀 때는 Secret의 **Update**를 눌러 전체 목록을 다시 붙여 넣습니다.
- **근거:** 재구성(아래 참고 문서의 GitHub 문서).

#### 0.9 PR에서 검사가 도는지 확인

워크플로 [`.github/workflows/sensitive-check.yml`](../../.github/workflows/sensitive-check.yml)은 모든 PR(생성, 새 커밋, 제목·본문 수정)과 `main` 푸시마다 실행되며 두 가지를 검사합니다.

1. **Gitleaks:** 새 커밋에 토큰, 키, 비밀번호가 있는지 봅니다.
2. **민감 값 검사:** 추가된 줄, 커밋 메시지, PR 제목·본문에 일반 규칙과 `SENSITIVE_PATTERNS`를 적용합니다.

공개 저장소의 Actions 로그도 공개이므로 둘 다 찾은 값 자체는 출력하지 않습니다.

- **화면:** GitHub → 해당 PR → **Checks** 탭 → **Sensitive data check** → **Secrets and identifiers**.
- **할 일:** 마지막 단계의 로그를 엽니다.
- **성공 시:** 검사가 초록색이고, 로그 마지막 줄이 `Sensitive value check passed (9 built-in rules, <N> project-specific patterns).`입니다. `<N>`은 0.8에서 저장한 줄 수입니다.
- **실패 시 확인:**
  - `FOUND <규칙>: <파일>:<줄>` 또는 `FOUND <규칙>: commit message <sha> line <n>`: 해당 위치의 값을 `<자리표시자>`로 바꾸고 다시 푸시합니다. 커밋 메시지라면 머지 전에 이 PR의 커밋을 고쳐 씁니다. `PR_TITLE`·`PR_BODY`라면 PR 제목·본문을 고치면 검사가 다시 돕니다.
  - 로그에 `0 project-specific patterns`가 나오거나 `SENSITIVE_PATTERNS`가 없다는 경고가 나옴: Secret이 없거나, 포크에서 온 PR입니다(GitHub는 포크 PR에 Secret을 넘기지 않습니다).
  - Gitleaks가 `leaks found`를 보고: 값이 노출됐다고 보고, 먼저 해당 인증 정보를 폐기·교체한 뒤 지웁니다.
  - 가상 값이 걸림(예: 테스트 자료의 임의 UUID): 그 줄 끝에 `sensitive-scan: allow`를 붙이고 PR에 이유를 적습니다.
- **근거:** 기록됨(이 저장소의 워크플로와 스크립트. 2026-12-15 로컬에서 현재 파일과 전체 기록에 실행).

#### 0.10 머지 전에 검사 통과를 필수로 설정

- **화면:** GitHub → 저장소 → **Settings** → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**.
- **할 일:** **Ruleset name** `main protection`, **Enforcement status** `Active`, **Target branches** → **Add target** → **Include default branch**를 고르고, **Require status checks to pass**를 켠 뒤 **Add checks**에서 `Secrets and identifiers`를 입력해 고릅니다. **Create**를 누릅니다.
- **성공 시:** 열린 PR의 머지 상자에 **Secrets and identifiers**가 필수(Required)로 보이고, 실패하면 머지할 수 없습니다.
- **실패 시 확인:** 검사 이름은 한 번 이상 실행된 뒤에야 목록에 나옵니다(0.9).
- **근거:** 재구성(아래 참고 문서의 GitHub 문서. 실제 화면의 이름을 확인하세요).

#### 0.11 (선택) 로컬 pre-commit hook 켜기

같은 검사를 작업 PC에서 커밋할 때마다 돌려, 값이 GitHub에 올라가기 전에 막을 수 있습니다.

- **화면:** 작업 PC 터미널, 저장소 최상위 폴더.
- **할 일:** Git이 이 저장소의 hook 폴더를 쓰도록 설정하고, Git이 무시하는 `.secrets/` 폴더에 패턴을 적습니다.
- **붙여 넣을 내용:**

  ```bash
  git config core.hooksPath .githooks
  mkdir -p .secrets
  printf '%s\n' '\b<JIRA_PROJECT_KEY>\b' > .secrets/sensitive-patterns.txt
  git check-ignore .secrets/sensitive-patterns.txt
  ```

  `<JIRA_PROJECT_KEY>`는 [0.8](#08-환경-전용-검사-패턴을-actions-secret으로-등록) 아래 참고를 봅니다. 0.8의 다른 줄도 같은 방법으로 추가합니다.

- **성공 시:** `git check-ignore`가 `.secrets/sensitive-patterns.txt`를 출력합니다(이 파일은 커밋되지 않음). 다음 `git commit`에서 `Sensitive value check passed (9 built-in rules, 1 project-specific patterns).`가 나옵니다. [Gitleaks](https://github.com/gitleaks/gitleaks#installing)를 설치했다면 `no leaks found`도 나옵니다.
- **실패 시 확인:**
  - `python3: command not found`: Python 3를 설치하거나, 이 선택 단계를 건너뛰고 0.9에 맡깁니다.
  - `FOUND ...`로 커밋이 막힘: 스테이징한 파일을 고칩니다. `git commit --no-verify`로 hook을 건너뛸 수 있지만 0.9의 PR 검사는 그대로 돕니다.
  - `git check-ignore`가 아무것도 출력하지 않음: `.gitignore`에서 `.secrets/` 규칙이 빠졌습니다. 커밋하지 말고 규칙부터 되돌립니다.
- **근거:** 기록됨(이 저장소의 hook과 스크립트).

#### 0.12 필요할 때 전체 기록 검사

- **화면:** GitHub → 저장소 → **Actions** → **Sensitive data check** → **Run workflow**.
- **할 일:** 브랜치 `main`, **scope**는 `history`(모든 브랜치의 모든 커밋) 또는 `tree`(현재 파일만)를 고르고 **Run workflow**를 누릅니다.
- **성공 시:** 실행 결과가 초록색입니다.
- **실패 시 확인:** 예전 커밋에 들어간 값은 나중 커밋에서 지워도 공개된 채로 남습니다. 파일에서 지우면 새 복사본은 막지만, 기록에서 없애려면 기록 재작성과 force push가 필요하며 저장소 소유자가 결정합니다. 인증 정보라면 어느 경우든 먼저 폐기합니다.
- **근거:** 기록됨(이 저장소의 워크플로).

### 완료 확인

[사전 점검 표](../phase-0-preflight.md#한국어)의 모든 행에 비공개 메모로 답이 있고, 0.1이 통과하며, 최신 PR에서 **Secrets and identifiers** 검사(0.9)가 초록색입니다.

### 참고

- 접수 초안은 온디맨드 채팅 모델 `openai.gpt-oss-120b`를 씁니다([초안 API 요청 본문](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt)에 기록됨). 0.5에서 추론 리전에 이 모델이 있는지 확인합니다.
- VM Shape는 여기서 정하고 [Phase 1의 1.5](phase-1.md#15-vm-만들기)에서 씁니다.
- 커밋 작성자 이메일도 공개됩니다. 새 커밋에 개인 주소가 남지 않게 하려면 GitHub → 프로필 → **Settings** → **Emails**에서 **Keep my email addresses private**와 **Block command line pushes that expose my email**을 켜고, `git config user.email`을 그 화면에 보이는 `noreply` 주소로 바꿉니다.

---

**References / 참고 문서**

- [GitHub: Enable push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection)
- [GitHub Actions: Using secrets in GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
- [GitHub: Creating rulesets for a repository](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository)
- [GitHub: Setting your commit email address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)
- [Gitleaks](https://github.com/gitleaks/gitleaks)
- [Git: githooks (core.hooksPath, pre-commit)](https://git-scm.com/docs/githooks)
- [OCI: Viewing service limits](https://docs.oracle.com/en-us/iaas/Content/General/service-limits/view-tenancy.htm)
- [OCI Generative AI: Model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm)
- [OCI Generative AI: Data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)
