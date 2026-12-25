# OpsFlow user manual

[English](#opsflow-user-manual) · [한국어](#한국어) · [Admin manual](operations-runbook.md) · [All phases](phases/README.md)

For team members who use OpsFlow every day. Whoever runs OpsFlow reads the [admin manual](operations-runbook.md).

## At a glance

| When | What you do | Where |
| --- | --- | --- |
| A customer request comes in | *Register a customer request in Jira* | Intake web |
| 09:00 on business days | *Read the morning briefing (09:00)* | Slack customer channel |
| 14:00 on business days | *Act on the 14:00 check* | Read in Slack, act in Jira |
| A new issue is registered | *Read the similar-issue comment* | Jira comment on the new issue |

- **AI only proposes.** Check what AI wrote before you rely on it.
- **Nothing goes into Jira** until you press **Jira에 등록**. The briefing never changes Jira. The only thing OpsFlow writes by itself is the similar-issue comment by `opsflow-bot`.
- **Customer data:** use real customer mail and issues only within the approved scope (requirement PR-04). If you are not sure what it covers, ask the admin.
- **Status (2026-12-22):** in operation.

## Sign in

1. In a browser inside the company network, open `<OPSFLOW_URL>`.
2. Sign in with the team account. The intake page *원문을 붙여넣으세요* opens.

> **Placeholder** `<OPSFLOW_URL>`: the OpsFlow address your team uses. Ask the person who runs OpsFlow.

At the top right:

- **사용자 가이드:** this manual.
- **Gear:** the settings page, for people with a settings role ([admin manual](operations-runbook.md)).
- **Your account name:** **로그아웃** is inside.

| If you see | Do this |
| --- | --- |
| *로그인 ID 또는 비밀번호가 맞지 않습니다* | Check the password with the person who runs OpsFlow |
| *로그인 시도가 너무 많습니다* | Wait a minute and try again |
| The page does not open at all | Check that you are inside the company network |

## Register a customer request in Jira

Three steps: put in the source text, check the AI draft, register.

> **Caution** Do not paste passwords, keys or personal data that the request does not need.

### Put in the source text

Pick how the request came in, fill it in as below, then press **초안 만들기**. The draft takes up to about two minutes.

| Origin | What to put in |
| --- | --- |
| **메일** | Drag a `.eml` or `.msg` file onto the box, or click to pick it |
| **OCI-HelpCenter (JSM)** | Tick the request in the list of the last 30 days |
| **메신저** | Paste only the messages about this request into **상세 내용** |
| **유선** | Write a short note of the call into **상세 내용** |

**메일**

- `.eml` comes from 「원문 받기」 in the groupware; `.msg` is a file dragged out of Outlook.
- Pictures that are only in an earlier mail below the new text are not uploaded; the card shows how many were left out. To upload them too, tick **이전 메일 인용도 AI 초안 분석에 넣기**. The earlier mails then also go into the AI draft and the Jira description.
- Files such as Excel or PDF are all uploaded, whichever mail they came from.
- If the mail, or the mail it replies to, is already registered, a red note shows the issue. Continue in that issue.
- If the same mail holds a different request, tick *…와 별개의 이슈 등록 건임을 직접 확인했습니다* and go on.

**OCI-HelpCenter (JSM)**

- When you tick a request, the body the customer first wrote fills **상세 내용**. You can edit it. Comments and internal notes are left out.
- A greyed-out request already has an internal issue. Its key is shown next to it.
- For an older request, open **목록에 없으면 요청 번호로 불러오기**, type its number (for example `HELP-123`) and press **불러오기**.
- Files the customer attached when creating the request go to the new Jira issue automatically. Attach files over 15MB in Jira yourself.
- Files added later with comments are not copied. The card shows how many were left out.

**메신저 and 유선**

- Under **첨부파일 (선택)** you can add files such as a screenshot. **빼기** drops one.
- The files are attached after the Jira issue is created. They are not sent to the AI.

### Check the draft

AI fills in the title, customer, customer contact, origin, start date, assignee and summary. Fix what is wrong.

- **고객사:** must be right. The morning briefing goes to that customer's channel.
- **담당자 (정):** pick the person who will do the work.
- **참여자 (부):** optional; someone other than the assignee.
- **요약 항목:** you can add, move or delete lines.

### Submit to Jira

1. Press **Jira에 등록**. The new issue key appears.
2. Copy the key with **키 복사**, or open the issue with **Jira에서 열기**.
3. Start the next request with **새 요청 접수**.

In the Jira description the summary comes first, then a divider, then the source text.

- A table copied from Excel into **상세 내용** becomes a Jira table.
- Tables and pictures inside a mail are not placed in the text: the table arrives as lines of text and the pictures are in the attachments. If you need them in place, edit the description in Jira and paste them there.
- Very long source text is shown in a code block.

### When it does not register

| If you see | Do this |
| --- | --- |
| Red text under a field | Fix that field and press again |
| *이미 등록된 접수입니다* | The request is already registered. Use the key shown |
| The draft takes long or fails | Try once more. If it still fails, register in Jira by hand and tell the person who runs OpsFlow |

## Read the morning briefing (09:00)

On business days at 09:00, each connected customer channel gets one message with that customer's open issues, grouped by whose turn it is. Nothing comes on weekends or team holidays.

| Group | Meaning | What you do |
| --- | --- | --- |
| 🙋 MSP 차례 | We have to act next | Act, then comment in Jira |
| ✅ 완료 처리 가능 | AI thinks the work is finished | Close the issue in Jira if it is done |
| 고객 회신 대기 | Waiting for the customer | Follow up if it has been long |
| Oracle 대기 | Waiting for Oracle (SR) | Check the SR |
| ❓ 판단 어려움 | AI could not tell | Read the issue and comment with its state |
| ⚪ AI 판단 없음 | Not analysed this morning | Read the issue yourself |

- **Look first** at issues marked `미배정` (no assignee) or `약속일 경과` (a promised date has passed).
- Each issue shows its key (a link to Jira), title, time without a record, **현재 상황** and **다음 조치**.
- AI reads every open issue again each morning. It does not reuse yesterday's judgement.

## Act on the 14:00 check

If issues are still left behind at 14:00 on a business day, OpsFlow replies **in the thread of the morning briefing** and mentions the customer's main and backup owner.

> **Act in Jira.** OpsFlow reads only Jira, so a Slack reply does not clear anything. Leave a comment, set the assignee or change the status.

| Sentence | What you do in Jira |
| --- | --- |
| 담당자가 … 배정되지 않았어요 | Set the assignee |
| 담당자가 배정된 뒤 … 기록이 없어요 | Leave the first comment |
| … 약속이 지났는데 … | Do what was promised, or comment with the new date |
| … 차례인데 … 기록이 없어요 | Comment with the current state |
| 예정일 대기 중이에요 … | Check the date. If it moved, comment with the new one |
| … 예정이 다가왔어요 | Check that the work is ready. If the date moved, comment with the new one |
| 조치가 끝난 것으로 보여 … | Close the issue if it is done |

Each reason is sent once. After a new comment or assignment, the issue is checked again from that point.

## Read the similar-issue comment

Within 5 minutes after a new issue is registered, `opsflow-bot` may leave one comment that starts `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.` It lists at most three past or open issues that look like the new one.

| Part | Meaning |
| --- | --- |
| `<issue key> : [customer] title (state, grade)` | Link to that issue, its customer and title. Cases of your own customer come first. The lines under it are sub-bullets |
| 해결됨 / 진행 중 (in brackets) | Whether that issue is resolved or still open |
| 같은 문제 / 참고할 만함 (in brackets) | *Same problem* or *worth a look* |
| 유사 판단 근거 | One sentence on why it was judged similar, for example `둘 다 Object Storage 버킷의 백업 설정 요청`. A case is shown only when the target and the work (what you are trying to do) match, or the error code is the same |
| 당시 원인, 당시 조치 / 진행 상황 | How it was solved, or how far an open one has got |
| 먼저 확인할 점 | What to check first on the new issue |

- **It is a hint, not an answer.** Open the linked issue before you follow it.
- **Comments help the match.** The comparison reads the engineer comments too (what was found, what was ruled out, what was agreed), both on the new issue and on past ones.
- **No comment** means AI found nothing close enough. It leaves nothing rather than a weak match.
- **Paused from 2026-12-25:** while the past-issue records are rebuilt to compare the work purpose and the comment history, no new comments are left. They start again after a check; you will be told.
- **Follow-up:** if a listed issue was still open and is resolved later, the new issue gets one more comment with its cause and fix.
- **Comments by `opsflow-bot` do not count as your record.** The briefing and the 14:00 check still wait for a comment from a person.
- **Wrong or unhelpful?** Tell the person who runs OpsFlow with the issue key. Do not delete the comment.

## When something looks wrong

| What you see | Do this |
| --- | --- |
| An issue is in another customer's channel | Fix **고객사** on the Jira issue |
| The AI summary is wrong | Leave a clear comment in Jira. The next morning's briefing reads it |
| No briefing on a business day | Tell the person who runs OpsFlow (admin manual, *No morning briefing*) |
| The wrong person is mentioned | Tell the person who runs OpsFlow (admin manual, *Set or change the main and backup owner*) |
| `유사 이슈 확인 실패` on an issue in the briefing | Finding similar issues failed for that new issue. Look for past cases yourself; tell the admin if it repeats |

---

## 한국어

OpsFlow를 매일 쓰는 팀원을 위한 안내입니다. OpsFlow를 운영하는 분은 [관리자 매뉴얼](operations-runbook.md#한국어)을 봅니다.

### 한눈에 보기

| 언제 | 할 일 | 어디서 |
| --- | --- | --- |
| 고객 요청이 들어오면 | 「고객 요청을 Jira에 등록」 | 접수 웹 |
| 영업일 09:00 | 「아침 브리핑 읽기(09:00)」 | Slack 고객사 채널 |
| 영업일 14:00 | 「14:00 업무 중 확인에 대응」 | Slack에서 읽고 Jira에서 처리 |
| 신규 이슈가 등록되면 | 「유사 이슈 댓글 읽기」 | 신규 이슈의 Jira 댓글 |

- **AI는 제안만 합니다.** AI가 쓴 내용은 확인하고 씁니다.
- **Jira에 등록**을 누르기 전에는 **Jira에 아무것도 들어가지 않습니다.** 브리핑도 Jira를 바꾸지 않습니다. OpsFlow가 스스로 쓰는 것은 `opsflow-bot`의 유사 이슈 댓글뿐입니다.
- **고객 데이터:** 실제 고객 메일과 이슈는 승인된 범위(요구사항 PR-04)에서만 씁니다. 범위를 모르면 관리자에게 묻습니다.
- **상태(2026-12-22):** 운영 중입니다.

### 로그인

1. 사내망의 브라우저에서 `<OPSFLOW_URL>`을 엽니다.
2. 팀 공용 계정으로 로그인합니다. 접수 화면 *원문을 붙여넣으세요*가 열립니다.

> **참고** `<OPSFLOW_URL>`: 팀이 쓰는 OpsFlow 주소. OpsFlow 운영 담당에게 묻습니다.

화면 오른쪽 위에는 이런 메뉴가 있습니다.

- **사용자 가이드:** 지금 보는 안내입니다.
- **톱니바퀴:** 설정 화면입니다. 설정 역할이 있는 사람만 씁니다([관리자 매뉴얼](operations-runbook.md#한국어)).
- **계정 이름:** 누르면 **로그아웃**이 있습니다.

| 이렇게 보이면 | 이렇게 합니다 |
| --- | --- |
| *로그인 ID 또는 비밀번호가 맞지 않습니다* | OpsFlow 운영 담당에게 비밀번호를 확인합니다 |
| *로그인 시도가 너무 많습니다* | 1분 기다렸다가 다시 합니다 |
| 페이지가 아예 안 열림 | 사내망에 연결되어 있는지 확인합니다 |

### 고객 요청을 Jira에 등록

원문 넣기, AI 초안 확인, 등록의 세 단계입니다.

> **주의** 요청에 필요 없는 비밀번호, 키, 개인정보는 붙여 넣지 않습니다.

#### 원문 넣기

요청이 들어온 경로를 고르고 아래처럼 채운 뒤 **초안 만들기**를 누릅니다. 초안은 최대 2분쯤 걸립니다.

| 경로 | 넣을 것 |
| --- | --- |
| **메일** | `.eml`이나 `.msg` 파일을 상자에 끌어다 놓거나, 눌러서 고릅니다 |
| **OCI-HelpCenter (JSM)** | 최근 30일 요청 목록에서 등록할 요청을 체크합니다 |
| **메신저** | 이 요청과 관련된 대화만 **상세 내용**에 붙여 넣습니다 |
| **유선** | 통화 내용을 **상세 내용**에 짧게 적습니다 |

**메일**

- `.eml`은 그룹웨어의 「원문 받기」로 받고, `.msg`는 Outlook에서 끌어낸 파일입니다.
- 아래에 붙은 이전 메일에만 있는 사진은 올리지 않고, 카드에 뺀 개수가 보입니다. 함께 올리려면 **이전 메일 인용도 AI 초안 분석에 넣기**를 체크합니다. 그러면 이전 메일의 글도 AI 초안과 Jira 설명에 들어갑니다.
- 엑셀, PDF 같은 파일은 어느 메일에서 왔든 모두 올립니다.
- 이미 등록된 메일이나 그 회신이면 빨간 안내에 이슈가 보입니다. 그 이슈에 이어서 기록합니다.
- 같은 메일에 다른 요청이 담겨 있으면 *…와 별개의 이슈 등록 건임을 직접 확인했습니다*를 체크하고 진행합니다.

**OCI-HelpCenter (JSM)**

- 요청을 체크하면 고객이 처음 쓴 본문이 **상세 내용**에 채워집니다. 고쳐도 됩니다. 댓글과 내부 메모는 들어가지 않습니다.
- 흐리게 보이는 요청은 이미 내부 이슈가 있습니다. 옆에 이슈 키가 보입니다.
- 더 오래된 요청은 **목록에 없으면 요청 번호로 불러오기**를 열어 번호(예: `HELP-123`)를 넣고 **불러오기**를 누릅니다.
- 고객이 요청을 만들 때 올린 파일은 새 Jira 이슈에 자동으로 첨부됩니다. 15MB를 넘는 파일은 Jira에서 직접 첨부합니다.
- 나중에 댓글로 올라온 파일은 옮기지 않습니다. 카드에 뺀 개수가 보입니다.

**메신저와 유선**

- **첨부파일 (선택)**에 캡처 같은 파일을 올릴 수 있습니다. 잘못 고른 파일은 **빼기**를 누릅니다.
- 파일은 Jira 이슈를 만든 뒤 첨부됩니다. AI에는 보내지 않습니다.

#### 초안 확인

AI가 제목, 고객사, 고객담당자, 발생 경로, 시작일, 담당자, 요약을 채웁니다. 틀린 곳을 고칩니다.

- **고객사:** 꼭 맞아야 합니다. 아침 브리핑이 그 고객사 채널로 갑니다.
- **담당자 (정):** 실제로 처리할 사람을 고릅니다.
- **참여자 (부):** 필요할 때만 고릅니다. 담당자와 다른 사람이어야 합니다.
- **요약 항목:** 줄을 추가, 이동, 삭제할 수 있습니다.

#### Jira에 등록

1. **Jira에 등록**을 누릅니다. 새 이슈 키가 보입니다.
2. **키 복사**로 키를 복사하거나 **Jira에서 열기**로 이슈를 엽니다.
3. 다음 요청은 **새 요청 접수**로 시작합니다.

Jira 설명에는 요약이 먼저 나오고, 구분선 아래에 원문이 나옵니다.

- 엑셀에서 복사해 **상세 내용**에 붙여 넣은 표는 Jira 표로 들어갑니다.
- 메일 안의 표와 사진은 본문의 제자리에 들어가지 않습니다. 표는 글자 줄로 풀리고 사진은 첨부에 있습니다. 제자리에 필요하면 Jira에서 설명을 편집해 붙여 넣습니다.
- 아주 긴 원문은 코드 블록으로 보입니다.

#### 등록이 안 될 때

| 이렇게 보이면 | 이렇게 합니다 |
| --- | --- |
| 칸 아래 빨간 글씨 | 그 칸을 고치고 다시 누릅니다 |
| *이미 등록된 접수입니다* | 이미 등록된 요청입니다. 보이는 키를 씁니다 |
| 초안이 오래 걸리거나 실패 | 한 번 더 해 봅니다. 그래도 안 되면 Jira에 직접 등록하고 OpsFlow 운영 담당에게 알립니다 |

### 아침 브리핑 읽기(09:00)

영업일 09:00에 연결된 고객사 채널마다 메시지가 하나 옵니다. 그 고객사의 열린 이슈를 누구 차례인지로 묶어 보여 줍니다. 주말과 팀 휴무일에는 오지 않습니다.

| 묶음 | 뜻 | 할 일 |
| --- | --- | --- |
| 🙋 MSP 차례 | 우리가 움직일 차례 | 조치하고 Jira에 댓글을 남깁니다 |
| ✅ 완료 처리 가능 | AI가 끝났다고 판단 | 끝났으면 Jira에서 완료 처리합니다 |
| 고객 회신 대기 | 고객 답을 기다림 | 오래됐으면 고객에게 다시 확인합니다 |
| Oracle 대기 | Oracle(SR) 답을 기다림 | SR을 확인합니다 |
| ❓ 판단 어려움 | AI가 판단하지 못함 | 이슈를 읽고 상태를 댓글로 남깁니다 |
| ⚪ AI 판단 없음 | 오늘 아침 분석하지 못함 | 이슈를 직접 읽습니다 |

- **먼저 볼 것:** `미배정`(담당자 없음)이나 `약속일 경과`(약속한 날짜가 지남) 표시가 있는 이슈입니다.
- 이슈마다 키(Jira 링크), 제목, 기록 없는 기간, **현재 상황**, **다음 조치**가 보입니다.
- AI는 매일 아침 열린 이슈를 모두 새로 판단합니다. 어제 판단을 그대로 쓰지 않습니다.

### 14:00 업무 중 확인에 대응

영업일 14:00에 아직 남은 이슈가 있으면 OpsFlow가 **아침 브리핑의 스레드에** 답글을 달고, 그 고객사의 정·부 담당을 멘션합니다.

> **대응은 Jira에서 합니다.** OpsFlow는 Jira만 읽으므로 Slack에 답글을 달아도 풀리지 않습니다. 댓글을 남기거나, 담당자를 지정하거나, 상태를 바꿉니다.

| 문장 | Jira에서 할 일 |
| --- | --- |
| 담당자가 … 배정되지 않았어요 | 담당자를 지정합니다 |
| 담당자가 배정된 뒤 … 기록이 없어요 | 첫 댓글을 남깁니다 |
| … 약속이 지났는데 … | 약속한 일을 하거나, 새 날짜를 댓글로 남깁니다 |
| … 차례인데 … 기록이 없어요 | 지금 상태를 댓글로 남깁니다 |
| 예정일 대기 중이에요 … | 날짜가 맞는지 봅니다. 바뀌었으면 새 날짜를 댓글로 남깁니다 |
| … 예정이 다가왔어요 | 준비 상황을 확인합니다. 바뀌었으면 새 날짜를 댓글로 남깁니다 |
| 조치가 끝난 것으로 보여 … | 끝났으면 완료 처리합니다 |

같은 이유는 한 번만 옵니다. 새 댓글이나 담당자 지정이 있으면 그 시점부터 다시 봅니다.

### 유사 이슈 댓글 읽기

신규 이슈가 등록되면 5분 안에 `opsflow-bot`이 `[OpsFlow AI 제안] 비슷한 이슈 …건을 찾았어요.`로 시작하는 댓글을 하나 남길 수 있습니다. 새 이슈와 비슷한 지난 이슈나 진행 중 이슈를 최대 3건 보여 줍니다.

| 부분 | 뜻 |
| --- | --- |
| `이슈 키 : [고객사] 제목 (상태, 등급)` | 그 이슈로 가는 링크, 고객사와 제목. 같은 고객사 사례가 먼저 나옵니다. 아래 항목은 하위 불릿입니다 |
| 괄호 안 해결됨 / 진행 중 | 그 이슈가 해결됐는지, 아직 진행 중인지 |
| 괄호 안 같은 문제 / 참고할 만함 | 같은 문제로 보이는지, 참고할 만한 정도인지 |
| 유사 판단 근거 | 어떤 점이 같아 비슷하다고 판단했는지 한 문장. 예: `둘 다 Object Storage 버킷의 백업 설정 요청`. 대상과 작업 목적(하려는 일)이 같거나 오류 코드가 같을 때만 사례로 나옵니다 |
| 당시 원인, 당시 조치 / 진행 상황 | 어떻게 해결했는지, 진행 중이면 어디까지 했는지 |
| 먼저 확인할 점 | 새 이슈에서 먼저 확인할 것 |

- **참고용이지 정답이 아닙니다.** 따라 하기 전에 링크된 이슈를 직접 엽니다.
- **댓글이 비교에 쓰입니다.** 신규 이슈와 지난 이슈 모두 엔지니어 댓글(확인한 것, 제외한 방안, 정한 방향)까지 읽어 비교합니다.
- **댓글이 없으면** AI가 충분히 비슷한 사례를 찾지 못한 것입니다. 애매한 사례는 보여 주지 않습니다.
- **2026-12-25부터 잠시 멈춤:** 작업 목적과 댓글 흐름까지 비교하도록 지난 이슈 기록을 다시 만드는 동안 새 댓글이 달리지 않습니다. 확인을 마치면 다시 달리며, 따로 알려 드립니다.
- **후속 댓글:** 댓글에 나온 진행 중 이슈가 나중에 해결되면, 새 이슈에 그 원인과 조치를 담은 댓글이 한 번 더 달립니다.
- **`opsflow-bot` 댓글은 내 기록으로 세지 않습니다.** 아침 브리핑과 14:00 확인은 여전히 사람의 댓글을 기다립니다.
- **틀리거나 도움이 안 되면** 이슈 키와 함께 OpsFlow 운영 담당에게 알립니다. 댓글은 지우지 않습니다.

### 이상해 보일 때

| 이런 일이 있으면 | 이렇게 합니다 |
| --- | --- |
| 이슈가 다른 고객사 채널에 나옴 | Jira 이슈의 **고객사**를 고칩니다 |
| AI 요약이 틀림 | Jira에 분명한 댓글을 남깁니다. 다음 날 아침 브리핑이 그 댓글을 읽습니다 |
| 영업일인데 브리핑이 없음 | OpsFlow 운영 담당에게 알립니다(관리자 매뉴얼 「아침 브리핑이 오지 않음」) |
| 엉뚱한 사람이 멘션됨 | OpsFlow 운영 담당에게 알립니다(관리자 매뉴얼 「정·부 담당 지정과 변경」) |
| 브리핑의 이슈에 `유사 이슈 확인 실패` 표시 | 그 신규 이슈의 유사 이슈 찾기가 실패했습니다. 지난 사례는 직접 찾고, 반복되면 관리자에게 알립니다 |

---

- [Phase 5A: intake web](phases/phase-5a.md)
- [Phase 5D: AI briefing](phases/phase-5d.md)
- [Phase 5E: daytime checks](phases/phase-5e.md)
- [Phase 5I: similar issues](phases/phase-5i.md)
- [Admin manual](operations-runbook.md)
