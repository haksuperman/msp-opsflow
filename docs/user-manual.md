# OpsFlow user manual

[English](#opsflow-user-manual) · [한국어](#한국어) · [Admin manual](operations-runbook.md) · [All phases](phases/README.md)

For team members who use OpsFlow every day: registering a customer request in Jira, reading the morning briefing in Slack, and acting on the 14:00 check. Whoever runs OpsFlow (customers, owners, credentials) reads the [admin manual](operations-runbook.md).

- **Status (2026-12-22):** in use on the operations VM as a team PoC since 2026-12-21. Use real customer mail and issues only within the approval of requirement PR-04; ask the admin if you are not sure what it covers.
- **AI proposes only.** The draft and the briefing are written by AI from Jira and the request you paste. Nothing goes into Jira until you press **Jira에 등록**, and the briefing never changes Jira. Check what AI wrote before you rely on it.

## Sign in

- **Where:** browser, inside the company network.
- **Do:** open `<OPSFLOW_URL>` and sign in with the team account.
- **Success:** the intake page *원문을 붙여넣으세요* opens; your account name is at the top right.
- **If it fails:** *로그인 ID 또는 비밀번호가 맞지 않습니다*: check the password with the person who runs OpsFlow. *로그인 시도가 너무 많습니다*: wait a minute. The page does not open at all: you are outside the company network.

> **Placeholder** `<OPSFLOW_URL>`: the OpsFlow address your team uses. Ask the person who runs OpsFlow.

**사용자 가이드** at the top right opens this manual inside OpsFlow. The **gear** opens the settings page. Only people with a settings role use it ([admin manual](operations-runbook.md)). **로그아웃** is under your account name.

## Register a customer request in Jira

1. **원문** — pick how the request came in:
   - **메일:** drag the `.eml` (groupware 「원문 받기」) or `.msg` (from Outlook) onto the box, or click to pick the file. If the mail (or the mail it replies to) is already registered, a red note shows the issue; add to that issue. When the same mail holds another request, tick *…와 별개의 이슈 등록 건임을 직접 확인했습니다* and continue.
   - **OCI-HelpCenter (JSM):** the helpdesk requests of the last 30 days appear as a list. Tick the one to register. The body the customer first wrote fills **상세 내용**; comments and internal notes are left out (read them in JSM if needed). You can edit the text. Requests that already have an internal issue are greyed out with that issue's key. For an older request open **목록에 없으면 요청 번호로 불러오기**, type its key (for example `HELP-123`) and press **불러오기**. The files the customer attached when creating the request are listed under the card and are attached to the new Jira issue automatically (files over 15MB are marked; attach them in Jira yourself). Files added later with comments are progress updates and are not copied; the card says how many were left out.
   - **메신저:** paste only the messages about this request into **상세 내용**.
   - **유선:** write a short note of the call into **상세 내용**.

   For **메신저** and **유선** you can add files (for example a screenshot) under **첨부파일 (선택)**. They are attached to the Jira issue after it is created and are not sent to the AI draft. Press **빼기** to drop a file.

   Press **초안 만들기** (wait up to about two minutes).
2. **초안 확인** — AI fills **제목**, **고객사**, **고객담당자**, **발생 경로**, **시작일**, **담당자** and the **요약 항목**. Fix anything wrong. Pick **담당자 (정)**; optionally pick a second person as **참여자 (부)** (different from the assignee). You can add, move or delete summary lines. **고객사** must be right: the morning briefing goes to that customer's channel.
3. **Jira에 등록** — the page shows the new issue key. **키 복사** copies it; **Jira에서 열기** opens the issue. **새 요청 접수** starts the next one.

- **If it fails:** a red message under a field: fix that field and press again. *이미 등록된 접수입니다*: this request was already registered; use the key shown. The draft takes long or fails: try again once; if it still fails, register in Jira by hand and tell the person who runs OpsFlow.
- Do not paste passwords, keys or personal data that the request does not need.

## Read the morning briefing (09:00)

On business days at 09:00, each connected customer channel gets one message with that customer's open issues, grouped by whose turn it is:

| Group | Meaning | What you do |
| --- | --- | --- |
| 🙋 MSP 차례 | We have to act next | Act, then leave a comment in Jira |
| ✅ 완료 처리 가능 | AI thinks the work is finished | Check and close the issue in Jira if it is done |
| 고객 회신 대기 | Waiting for the customer | Follow up if it has been long |
| Oracle 대기 | Waiting for Oracle (SR) | Check the SR |
| ❓ 판단 어려움 | AI could not tell | Read the issue and leave a comment that says the state |
| ⚪ AI 판단 없음 | Not analysed this morning | Read the issue yourself |

- Each issue shows its key (a link to Jira), title, idle time, **현재 상황** and **다음 조치**. Badges such as `미배정` (no assignee) and `약속일 경과` (a promised date has passed) mark issues that need attention first.
- AI reads every open issue again each morning; yesterday's judgement is not reused.
- No message on weekends and on the team's holidays.

## Act on the 14:00 check

At 14:00 on business days OpsFlow replies **in the thread of the morning briefing** when an issue is still left behind, and mentions the main and backup owner of the customer. Each line says why:

| Sentence starts with | What you do |
| --- | --- |
| 담당자가 … 배정되지 않았어요 | Assign someone in Jira |
| 담당자가 배정된 뒤 … 기록이 없어요 | Leave the first comment in Jira |
| … 약속이 지났는데 … | Do what was promised, or comment with the new date |
| … 차례인데 … 기록이 없어요 | Leave a comment with the current state |
| 예정일 대기 중이에요 … | Check the date; if it moved, comment with the new date |
| … 예정이 다가왔어요 | Check that the work is ready; if the date moved, comment with the new date |
| 조치가 끝난 것으로 보여 … | Close the issue if it is done |

- OpsFlow reads only Jira. **The fix is always a comment, an assignment or a status change in Jira**, not a Slack reply.
- Each reason is sent once. After a new comment or assignment, the same issue is checked again from that point.

## When something looks wrong

- An issue is in the wrong customer's channel: fix **고객사** on the Jira issue.
- A customer's channel got no briefing on a business day, or the wrong people are tagged: tell the person who runs OpsFlow (admin manual *Set or change the main and backup owner*, *No morning briefing*).
- The AI summary is wrong: the Jira record is what counts. Leave a clear comment in Jira; the next morning's briefing reads it.

---

## 한국어

OpsFlow를 매일 쓰는 팀원을 위한 매뉴얼이에요. 고객 요청을 Jira에 등록하고, Slack 아침 브리핑을 읽고, 14:00 업무 중 확인에 대응하는 방법이에요. OpsFlow를 운영하는 사람(고객사, 담당, 인증 정보)은 [관리자 매뉴얼](operations-runbook.md#한국어)을 봅니다.

- **상태(2026-12-22):** 2026-12-21부터 운영 VM에서 팀 PoC로 쓰고 있습니다. 실제 고객 메일과 이슈는 요구사항 PR-04 승인 범위 안에서만 씁니다. 범위를 모르면 관리자에게 확인합니다.
- **AI는 제안만 합니다.** 초안과 브리핑은 AI가 Jira와 붙여 넣은 요청을 읽고 씁니다. **Jira에 등록**을 누르기 전에는 Jira에 아무것도 들어가지 않고, 브리핑은 Jira를 바꾸지 않습니다. AI가 쓴 내용은 확인하고 씁니다.

### 로그인

- **화면:** 사내망의 브라우저.
- **할 일:** `<OPSFLOW_URL>`을 열고 팀 공용 계정으로 로그인합니다.
- **성공 시:** 접수 화면 *원문을 붙여넣으세요*가 열리고, 오른쪽 위에 계정 이름이 보입니다.
- **실패 시 확인:** *로그인 ID 또는 비밀번호가 맞지 않습니다*: OpsFlow 운영 담당에게 비밀번호를 확인합니다. *로그인 시도가 너무 많습니다*: 1분 기다립니다. 페이지가 아예 안 열림: 사내망 밖입니다.

> 참고 `<OPSFLOW_URL>`: 팀이 쓰는 OpsFlow 주소. OpsFlow 운영 담당에게 묻습니다.

오른쪽 위 **사용자 가이드**를 누르면 OpsFlow 안에서 이 매뉴얼을 볼 수 있어요. **톱니바퀴**는 설정 화면이에요. 설정 역할이 있는 사람만 씁니다([관리자 매뉴얼](operations-runbook.md#한국어)). **로그아웃**은 계정 이름을 누르면 있습니다.

### 고객 요청을 Jira에 등록

1. **원문** — 요청이 들어온 경로를 고릅니다.
   - **메일:** `.eml`(그룹웨어 「원문 받기」)이나 `.msg`(Outlook에서 끌어낸 파일)를 상자에 끌어다 놓거나, 눌러서 고릅니다. 이미 등록된 메일(또는 그 회신)이면 빨간 안내에 그 이슈가 보이니 그 이슈에 이어서 기록합니다. 같은 메일에 다른 요청이 담겨 있으면 *…와 별개의 이슈 등록 건임을 직접 확인했습니다*를 체크하고 진행합니다.
   - **OCI-HelpCenter (JSM):** 최근 30일 헬프데스크 요청이 목록으로 나옵니다. 등록할 요청을 체크하면 고객이 처음 쓴 요청 본문이 **상세 내용**에 채워집니다. 댓글과 내부 메모는 넣지 않습니다(필요하면 JSM에서 봅니다). 내용은 고쳐도 됩니다. 이미 내부 이슈가 있는 요청은 흐리게 보이고 그 이슈 키가 붙습니다. 더 오래된 요청은 **목록에 없으면 요청 번호로 불러오기**를 열어 번호(예: `HELP-123`)를 넣고 **불러오기**를 누릅니다. 고객이 요청을 만들 때 올린 첨부파일은 카드 아래 목록에 보이고, 새 Jira 이슈에 자동으로 첨부됩니다(15MB를 넘는 파일은 표시만 되니 Jira에서 직접 첨부합니다). 나중에 댓글로 올라온 파일은 진행 상황이라 옮기지 않으며, 카드에 뺀 개수가 보입니다.
   - **메신저:** 이 요청과 관련된 대화만 **상세 내용**에 붙여 넣습니다.
   - **유선:** 통화 내용을 **상세 내용**에 짧게 적습니다.

   **메신저**와 **유선**은 **첨부파일 (선택)**에 파일(예: 캡처)을 올릴 수 있습니다. Jira 이슈를 만든 뒤 그 이슈에 첨부되고, AI 초안에는 넣지 않습니다. 잘못 고른 파일은 **빼기**를 누릅니다.

   **초안 만들기**를 누릅니다(최대 2분쯤).
2. **초안 확인** — AI가 **제목**, **고객사**, **고객담당자**, **발생 경로**, **시작일**, **담당자**, **요약 항목**을 채웁니다. 틀린 곳을 고칩니다. **담당자 (정)**을 고르고, 필요하면 다른 한 사람을 **참여자 (부)**로 고릅니다(담당자와 달라야 해요). 요약 줄은 추가, 이동, 삭제할 수 있어요. **고객사**는 꼭 맞아야 합니다. 아침 브리핑이 그 고객사 채널로 갑니다.
3. **Jira에 등록** — 새 이슈 키가 보입니다. **키 복사**로 복사하고, **Jira에서 열기**로 이슈를 엽니다. **새 요청 접수**로 다음 요청을 시작합니다.

- **실패 시 확인:** 칸 아래 빨간 글씨: 그 칸을 고치고 다시 누릅니다. *이미 등록된 접수입니다*: 이미 등록된 요청이에요. 보이는 키를 씁니다. 초안이 오래 걸리거나 실패: 한 번 더 해 보고, 그래도 안 되면 Jira에 직접 등록하고 OpsFlow 운영 담당에게 알립니다.
- 요청에 필요 없는 비밀번호, 키, 개인정보는 붙여 넣지 않습니다.

### 아침 브리핑 읽기(09:00)

영업일 09:00에 연결된 고객사 채널마다 메시지가 하나 옵니다. 그 고객사의 열린 이슈를 누구 차례인지로 묶어 보여 줘요.

| 묶음 | 뜻 | 할 일 |
| --- | --- | --- |
| 🙋 MSP 차례 | 우리가 움직일 차례 | 조치하고 Jira에 댓글 |
| ✅ 완료 처리 가능 | AI가 끝났다고 판단 | 끝났으면 Jira에서 완료 처리 |
| 고객 회신 대기 | 고객 답을 기다림 | 오래됐으면 고객에게 다시 확인 |
| Oracle 대기 | Oracle(SR) 답을 기다림 | SR 확인 |
| ❓ 판단 어려움 | AI가 판단하지 못함 | 이슈를 읽고 상태를 댓글로 |
| ⚪ AI 판단 없음 | 오늘 아침 분석하지 못함 | 직접 이슈를 읽기 |

- 이슈마다 키(Jira 링크), 제목, 기록 없는 기간, **현재 상황**, **다음 조치**가 보입니다. `미배정`(담당자 없음), `약속일 경과`(약속한 날짜가 지남) 표시가 있으면 먼저 봅니다.
- AI는 매일 아침 열린 이슈를 모두 새로 판단합니다. 어제 판단을 그대로 쓰지 않아요.
- 주말과 팀 휴무일에는 오지 않습니다.

### 14:00 업무 중 확인에 대응

영업일 14:00에 아직 남은 이슈가 있으면 OpsFlow가 **아침 브리핑의 스레드에** 답글을 달고, 그 고객사의 정·부 담당을 멘션합니다. 줄마다 이유가 적혀 있어요.

| 문장 | 할 일 |
| --- | --- |
| 담당자가 … 배정되지 않았어요 | Jira에서 담당자 지정 |
| 담당자가 배정된 뒤 … 기록이 없어요 | Jira에 첫 댓글 |
| … 약속이 지났는데 … | 약속한 일을 하거나, 새 날짜를 댓글로 |
| … 차례인데 … 기록이 없어요 | 지금 상태를 댓글로 |
| 예정일 대기 중이에요 … | 날짜가 맞는지 보고, 바뀌었으면 새 날짜를 댓글로 |
| … 예정이 다가왔어요 | 준비 상황을 확인하고, 날짜가 바뀌었으면 새 날짜를 댓글로 |
| 조치가 끝난 것으로 보여 … | 끝났으면 완료 처리 |

- OpsFlow는 Jira만 읽습니다. **대응은 항상 Jira의 댓글, 담당자 지정, 상태 변경**이에요. Slack 답글로는 풀리지 않습니다.
- 같은 이유는 한 번만 옵니다. 새 댓글이나 담당자 지정이 있으면 그 시점부터 다시 봅니다.

### 이상해 보일 때

- 이슈가 다른 고객사 채널에 나옴: Jira 이슈의 **고객사**를 고칩니다.
- 영업일인데 고객사 채널에 브리핑이 없음, 또는 멘션된 사람이 틀림: OpsFlow 운영 담당에게 알립니다(관리자 매뉴얼 「정·부 담당 지정과 변경」, 「아침 브리핑이 오지 않음」).
- AI 요약이 틀림: 기준은 Jira 기록이에요. Jira에 분명한 댓글을 남기면 다음 날 아침 브리핑이 그걸 읽습니다.

---

- [Phase 5A: intake web](phases/phase-5a.md)
- [Phase 5D: AI briefing](phases/phase-5d.md)
- [Phase 5E: daytime checks](phases/phase-5e.md)
- [Admin manual](operations-runbook.md)
