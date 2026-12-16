# Phase 5C guide: register the first mail from a mail file

[English](#phase-5c-guide-register-the-first-mail-from-a-mail-file) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-16):** partly built. Steps 5C.1 to 5C.3 were done with synthetic test mails. Step 5C.8, mail-file reading in the intake web, is written and checked locally with `?mock=1`; it is not yet on the pilot. Steps 5C.4 to 5C.7 prepare Jira and are not yet done. Matching with existing issues, Jira mail fields and attachment upload are planned.
- **Verified (synthetic):** the groupware webmail and classic Outlook each give a mail file; Outlook forwards point to the first mail in `In-Reply-To` and `References`; groupware replies and forwards carry no reply headers but quote the first mail in a fixed block. Records are in the [rollout plan, Phase 5C](../oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file).
- **Not verified:** a real Outlook `.msg` in the page (only public sample files were read), Korean-language Outlook, customers' mail clients, Jira attachment upload with the pilot token.
- Requirements are ML-01 to ML-10 in the [requirements](../requirements.md#1a-mail-file-intake); the flow is in the [MVP design, 2A](../mvp-design.md#2a-mail-file-intake-designed-not-built).
- Use synthetic mails only: send them between your own accounts, write no customer names, and never copy real header values (they contain internal domains) into chat, Jira comments or this repository.

## Before you start

- [Phase 5A](phase-5a.md) is complete: the intake web, the draft and submit APIs and the test space work.
- Have open: the groupware webmail, classic Outlook connected to the same mailbox, and Notepad (or any plain text editor).

## Workflow at a glance (planned)

`Intake web: drop .eml/.msg → parse in browser` → `Webhook - 메일 분석 요청 수신` → header match → `OCI GenAI - 메일 구조 분석` → quoted-block match → (no exact match) `OCI GenAI - 후보 이슈 판단` → (first mail) existing draft call on the new part → review screen with verdict → submit API: create issue, set mail fields, upload files, write `mail_message`.

## Steps

### 5C.1 Make a synthetic mail chain

- **Where:** groupware webmail, then classic Outlook.
- **Do:**
  1. In the webmail, send a new mail to yourself. Subject `OpsFlow 테스트 첫 메일`, body `가상 요청입니다`.
  2. Reply to it in the webmail, delete the `RE:` prefix and change the subject to `OpsFlow 테스트 회신`.
  3. Forward the first mail in the webmail with the subject `OpsFlow 테스트 전달`.
  4. In Outlook, reply to and forward the same first mail once each, editing the subjects the same way.
- **Success:** five mails in the inbox: one first mail, two replies, two forwards.
- **If it fails:** a mail missing from the inbox may sit only in the sent folder; send it to yourself again.
- **Source:** Recorded (2026-12-15).

### 5C.2 Save each mail as a file

- **Where:** groupware webmail inbox, and classic Outlook.
- **Do:** open each mail in the webmail and click **원문 받기**. In Outlook, drag one mail onto the desktop.
- **Success:** the webmail gives `.eml` files; Outlook gives a `.msg` file.
- **If it fails:** no **원문 받기** button: look for *EML로 저장*, *PC에 저장* or *원본 보기* in the mail's menu; the name differs by product.
- **Source:** Recorded (2026-12-15).

### 5C.3 Read the headers and quoted blocks

- **Where:** Notepad.
- **Do:**
  1. Open the first mail's `.eml`. Copy the part of the `Message-ID:` value between `<` and `@`.
  2. Open each other `.eml` and search (Ctrl+F) for that text.
  3. In each file, note whether `In-Reply-To:` and `References:` exist, and how the quoted earlier mail starts in the body.
- **Success:** the result matches this table.

  | Mail | Reply headers | Quoted block in the body |
  | --- | --- | --- |
  | Outlook reply or forward | `In-Reply-To` and `References` contain the first mail's ID | `From:` / `Sent:` / `To:` / `Subject:` (time to the minute) |
  | Groupware reply or forward | none | `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :` (time to the second) |

- **If it fails:** the ID is found nowhere: you may have copied past the `@`, or saved the sent-folder copy. Korean subjects look like `=?UTF-8?B?...?=`; that is normal encoding.
- **Source:** Recorded (2026-12-15), except the Outlook reply, which was checked by the operator but not inspected as a file.

### 5C.4 Create the mail fields

- **Where:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, then add each field to the test space's `작업` create screen (as in [Phase 3, step 3.3](phase-3.md#33-create-the-intake-fields)).
- **Do:** create two fields.

  | Field | Type | Filled by |
  | --- | --- | --- |
  | `메일 제목` | Short text | Workflow, from the mail's `Subject` |
  | `메일 Message-ID` | Short text | Workflow, from the mail's `Message-ID` |

- **Success:** a manual `작업` item shows both fields on the create screen, and JQL `"메일 제목" ~ "테스트"` runs without an error.
- **If it fails:** a field missing from the create screen is also missing from create metadata in 5C.5.
- **Source:** Reconstructed; not done yet.

### 5C.5 Note the new field IDs

- **Where:** browser signed in to Jira.
- **Do:** open the second address of [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids) again and find the two new fields.
- **Success:** both appear with a `fieldId` of the form `customfield_<number>`. Write them in your private notes.
- **If it fails:** see 5C.4.
- **Source:** Reconstructed; not done yet.

> **Placeholders**
> - `<CF_MAIL_SUBJECT>`: the `fieldId` of `메일 제목` on that page.
> - `<CF_MAIL_MESSAGE_ID>`: the `fieldId` of `메일 Message-ID` on that page.

### 5C.6 Check the attachment settings

- **Where:** Jira → **⚙ Settings** → **System** → **Attachments**; then the test space → **Space settings** → **Permissions**.
- **Do:** check that attachments are enabled and note the maximum size. In the space permissions, check that the token owner has **Create attachments**.
- **Success:** attachments are on, the size limit is noted, and the token owner's role or group has **Create attachments**.
- **If it fails:** without Jira admin rights the System menu is missing; ask an admin for the two values.
- **Source:** Reconstructed from the Atlassian documentation; menu names may differ on your site.

### 5C.7 Upload one synthetic file to a test issue

- **Where:** VM shell.
- **Do:** pick an existing synthetic test issue, then run the commands. `read -s` asks for the token on screen so it does not stay in shell history.
- **Paste:**

  ```bash
  read -r -p 'Atlassian email: ' JE; read -rs -p 'API token: ' JT; echo
  printf 'OpsFlow attachment test\n' > /tmp/opsflow-attach-test.txt
  curl -s -o /dev/null -w '%{http_code}\n' -u "$JE:$JT" -X POST \
    -H 'X-Atlassian-Token: no-check' \
    -F 'file=@/tmp/opsflow-attach-test.txt' \
    'https://api.atlassian.com/ex/jira/<CLOUD_ID>/rest/api/3/issue/<TEST_ISSUE_KEY>/attachments'
  unset JE JT; rm -f /tmp/opsflow-attach-test.txt
  ```

- **Success:** `200`, and the issue's **Attachments** shows `opsflow-attach-test.txt`.
- **If it fails:** `401` with "scope does not match": the token lacks the attachment write scope listed in the Jira REST reference (see References); `403`: no **Create attachments** permission (5C.6); `415`: the `X-Atlassian-Token` header or the `file` field name is wrong.
- **Source:** Reconstructed; not done yet.

> **Placeholders**
> - `<CLOUD_ID>`: see [Phase 3, step 3.5](phase-3.md#35-find-the-cloud-id).
> - `<TEST_ISSUE_KEY>`: the key of a synthetic issue in the test space, shown at the top of the issue (for example `<KEY>-12`).

### 5C.8 Read mail files in the intake web

- **Where:** VM shell, then the browser through the SSH forward of [Phase 5A, step 5A.10](phase-5a.md#5a10-submit-from-the-browser).
- **Do:** update the page files only, as in [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web) (*Updates later*). No n8n or Jira change is needed: the page still calls the same draft and submit APIs.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  cd <PILOT_DIR>
  sudo cp -r ~/msp-opsflow/web/intake/. intake-web/html/ && sudo rm -rf intake-web/html/README.md intake-web/html/vendor-src
  sudo docker compose restart intake-web
  for p in / /assets/mail.js /assets/vendor/mail-parsers.js; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  ```

  Then in the browser (Ctrl+Shift+R first):
  1. Open `http://localhost:<LOCAL_PORT>/?mock=1`.
  2. Drag [`fixtures/mail/first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml) onto the page, or click **파일 선택**.
  3. Click **파일 빼기**, then drop [`fixtures/mail/reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml).
  4. Drop one of your own synthetic test mails from 5C.2, including the Outlook `.msg`.
  5. With the first synthetic mail, click **초안 만들기**.
- **Success:** all three paths return `200`. For the first mail the card shows the subject, sender, recipient and `2026-12-15 10:05 (KST)`, the blue note *첫 메일로 보입니다*, and three files to upload (`image_1` as 본문 이미지, `가상-오류로그.txt` as 첨부, the `.eml` as 원본 메일); **메일** is selected and **상세 내용** starts with `제목:` lines followed by the body. The reply shows the yellow note with *본문에 이전 메일 인용 1개* and the quote is not in **상세 내용** until **이전 메일 인용도 상세 내용에 넣기** is ticked. On the review screen the left panel shows the mail subject, file and attachments, and **시작일** is `2026-12-15` with the hint *메일을 보낸 날짜입니다*.
- **If it fails:**
  - `404` for `/assets/vendor/mail-parsers.js`: the `cp` line did not copy the `vendor` folder.
  - *메일 분석 기능을 불러오지 못했습니다*: the browser could not load that file; check the browser console (F12) for a Content-Security-Policy message.
  - *메일 형식을 알아보지 못했습니다*: the file is not a mail file, or is damaged; open it in Notepad (`.eml`) or Outlook (`.msg`).
  - Dropping opens the file in a new tab: the page was not reloaded after the update.
- **Source:** Checked locally on 2026-12-16 with `?mock=1` in Chromium: the two synthetic fixtures, two public sample `.msg` files from the msgreader project, and the six test mails of 5C.1 (classification matched 5C.3 for all six). Not yet run on the pilot.

> **Note:** the mail file is read only in the browser. The page sends to n8n only the text in **상세 내용**, as before; attachments and the original file are not sent anywhere yet.

> **Placeholders**
> - `<PILOT_DIR>`: the folder of the original Compose project, found in [Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project).
> - `<LOCAL_PORT>`: the local port of the SSH forward to `127.0.0.1:8080`, set in [Phase 5A, step 5A.10](phase-5a.md#5a10-submit-from-the-browser).

### Planned build steps (filled in by the build pull request)

These steps have no code yet. Each will get Where, Do, Paste, Success, If it fails and Source when it is built.

1. **Mail table:** a migration for `mail_message` (Message-ID, sender, sent time, normalised subject, Jira key, role, created time).
2. **Intake web, rest:** checkboxes in the file list, sending the files with the submit request, and the verdict from the analyze API on the review screen. (Reading the file is done in 5C.8.)
3. **Analyze API:** workflow `opsflow-intake-mail-analyze-api`, webhook path `opsflow/intake/v1/mail-analyze`, nginx path `/api/intake/v1/mail-analyze`; header match, `OCI GenAI - 메일 구조 분석`, verbatim check and quoted-block match in code, `OCI GenAI - 후보 이슈 판단`, then the existing draft call on the new part.
4. **Submit API:** set `<CF_MAIL_SUBJECT>` and `<CF_MAIL_MESSAGE_ID>`, upload the ticked files and the original mail file, write `mail_message`; the *link* choice writes only `mail_message`.
5. **Publish** each workflow as `vX.Y.Z - <change summary>` (see [workflows](../../workflows/README.md#publish-versions)).

## Exit check

See the exit criteria in the [rollout plan, Phase 5C](../oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file).

## Notes

- Mail files shared for analysis should be synthetic. If a real mail must be checked, read it on your own PC and report only which lines exist.
- Pasting a whole mail file into a chat may be cut at about 100 KB; headers and the text part come first, so they usually survive.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-16):** 일부 구축. 5C.1~5C.3은 가상 테스트 메일로 했습니다. 5C.8 접수 웹의 메일 파일 읽기는 작성해 로컬에서 `?mock=1`로 확인했고, 파일럿에는 아직 올리지 않았습니다. 5C.4~5C.7은 Jira 준비 단계로 아직 하지 않았습니다. 기존 이슈 대조, Jira 메일 필드, 첨부 업로드는 계획 단계입니다.
- **검증(가상 데이터):** 그룹웨어 웹메일과 클래식 Outlook 모두 메일 파일을 받을 수 있음. Outlook 전달은 `In-Reply-To`·`References`로 첫 메일을 가리킴. 그룹웨어 회신·전달은 회신 헤더가 없지만 정해진 블록으로 첫 메일을 인용함. 기록은 [구축 계획 Phase 5C](../oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록)에 있습니다.
- **미검증:** 실제 Outlook `.msg`를 페이지에서 읽기(공개 예제 파일만 읽어 봄), 한국어 Outlook, 고객사 메일 프로그램, 파일럿 토큰으로 Jira 첨부 업로드.
- 요구사항은 [요구사항](../requirements.md#1a-메일-파일-접수)의 ML-01~10, 흐름은 [MVP 설계 2A](../mvp-design.md#2a-메일-파일-접수-설계-미구축)에 있습니다.
- 가상 메일만 씁니다. 본인 계정끼리 주고받고, 고객사 이름을 쓰지 않으며, 실제 헤더 값(내부 도메인 포함)을 채팅, Jira 댓글, 이 저장소에 옮기지 않습니다.

### 시작 전에

- [Phase 5A](phase-5a.md#한국어)를 마쳐 접수 웹, 초안·등록 API, 테스트 스페이스가 동작합니다.
- 열어 둘 것: 그룹웨어 웹메일, 같은 메일함에 연결된 클래식 Outlook, 메모장(또는 일반 텍스트 편집기).

### 워크플로 한눈에 보기 (계획)

`접수 웹: .eml/.msg 놓기 → 브라우저에서 분석` → `Webhook - 메일 분석 요청 수신` → 헤더 대조 → `OCI GenAI - 메일 구조 분석` → 인용 블록 대조 → (정확히 맞는 건이 없으면) `OCI GenAI - 후보 이슈 판단` → (첫 메일이면) 새로 쓴 부분으로 기존 초안 호출 → 판정을 보여 주는 검토 화면 → 등록 API: 이슈 생성, 메일 필드 입력, 파일 업로드, `mail_message` 기록

### 단계

#### 5C.1 가상 메일 묶음 만들기

- **화면:** 그룹웨어 웹메일, 이어서 클래식 Outlook.
- **할 일:**
  1. 웹메일에서 나에게 새 메일을 보냅니다. 제목 `OpsFlow 테스트 첫 메일`, 본문 `가상 요청입니다`.
  2. 웹메일에서 그 메일에 회신하면서 `RE:`를 지우고 제목을 `OpsFlow 테스트 회신`으로 바꿉니다.
  3. 웹메일에서 첫 메일을 제목 `OpsFlow 테스트 전달`로 전달합니다.
  4. Outlook에서 같은 첫 메일에 회신과 전달을 한 번씩, 같은 방식으로 제목을 바꿔 보냅니다.
- **성공 시:** 받은편지함에 다섯 통(첫 메일 1, 회신 2, 전달 2)이 있습니다.
- **실패 시 확인:** 받은편지함에 없으면 보낸편지함에만 있을 수 있으니 나에게 다시 보냅니다.
- **근거:** 기록됨(2026-12-15).

#### 5C.2 메일을 파일로 저장

- **화면:** 그룹웨어 웹메일 받은편지함, 클래식 Outlook.
- **할 일:** 웹메일에서 메일을 하나씩 열고 **원문 받기**를 누릅니다. Outlook에서는 메일 하나를 바탕화면으로 끌어다 놓습니다.
- **성공 시:** 웹메일은 `.eml`, Outlook은 `.msg` 파일이 생깁니다.
- **실패 시 확인:** **원문 받기**가 없으면 메일 메뉴에서 *EML로 저장*, *PC에 저장*, *원본 보기*를 찾습니다. 이름은 제품마다 다릅니다.
- **근거:** 기록됨(2026-12-15).

#### 5C.3 헤더와 인용 블록 읽기

- **화면:** 메모장.
- **할 일:**
  1. 첫 메일 `.eml`을 열고 `Message-ID:` 값에서 `<`와 `@` 사이만 복사합니다.
  2. 나머지 `.eml`을 하나씩 열고 Ctrl+F로 그 값을 찾습니다.
  3. 파일마다 `In-Reply-To:`·`References:`가 있는지, 본문에서 이전 메일 인용이 어떻게 시작하는지 적습니다.
- **성공 시:** 아래 표와 같습니다.

  | 메일 | 회신 헤더 | 본문 인용 블록 |
  | --- | --- | --- |
  | Outlook 회신·전달 | `In-Reply-To`·`References`에 첫 메일 ID | `From:` / `Sent:` / `To:` / `Subject:` (분 단위) |
  | 그룹웨어 회신·전달 | 없음 | `보내는사람 :` / `받는사람 :` / `보낸 날짜 :` / `제목 :` (초 단위) |

- **실패 시 확인:** ID가 어디서도 안 보이면 `@` 뒤까지 복사했거나 보낸편지함 사본을 받은 것일 수 있습니다. 한글 제목이 `=?UTF-8?B?...?=`처럼 보이는 것은 정상 인코딩입니다.
- **근거:** 기록됨(2026-12-15). 단 Outlook 회신은 운영자가 확인했고 파일로는 보지 않았습니다.

#### 5C.4 메일 필드 만들기

- **화면:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, 이어서 테스트 스페이스 `작업`의 생성 화면에 필드를 추가합니다([Phase 3의 3.3](phase-3.md#33-접수-필드-만들기)과 같은 방법).
- **할 일:** 필드 두 개를 만듭니다.

  | 필드 | 유형 | 채우는 쪽 |
  | --- | --- | --- |
  | `메일 제목` | 짧은 텍스트 | 워크플로(메일의 `Subject`) |
  | `메일 Message-ID` | 짧은 텍스트 | 워크플로(메일의 `Message-ID`) |

- **성공 시:** 직접 만든 `작업` 항목의 생성 화면에 두 필드가 보이고, JQL `"메일 제목" ~ "테스트"`가 오류 없이 실행됩니다.
- **실패 시 확인:** 생성 화면에 없는 필드는 5C.5의 생성 메타데이터에도 없습니다.
- **근거:** 재구성, 아직 하지 않음.

#### 5C.5 새 필드 ID 적기

- **화면:** Jira에 로그인한 브라우저.
- **할 일:** [Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기) 두 번째 주소를 다시 열고 새 필드 두 개를 찾습니다.
- **성공 시:** 둘 다 `customfield_<숫자>` 형식의 `fieldId`로 보입니다. 비공개 메모에 적습니다.
- **실패 시 확인:** 5C.4를 확인합니다.
- **근거:** 재구성, 아직 하지 않음.

> **자리표시자**
> - `<CF_MAIL_SUBJECT>`: 그 페이지에서 `메일 제목`의 `fieldId`.
> - `<CF_MAIL_MESSAGE_ID>`: 그 페이지에서 `메일 Message-ID`의 `fieldId`.

#### 5C.6 첨부 설정 확인

- **화면:** Jira → **⚙ Settings** → **System** → **Attachments**, 이어서 테스트 스페이스 → **Space settings** → **Permissions**.
- **할 일:** 첨부가 켜져 있는지와 최대 크기를 확인합니다. 스페이스 권한에서 토큰 주인에게 **Create attachments**가 있는지 확인합니다.
- **성공 시:** 첨부가 켜져 있고 크기 상한을 적었으며, 토큰 주인의 역할이나 그룹에 **Create attachments**가 있습니다.
- **실패 시 확인:** Jira 관리자 권한이 없으면 System 메뉴가 보이지 않습니다. 관리자에게 두 값을 요청합니다.
- **근거:** Atlassian 문서로 재구성. 사이트에 따라 메뉴 이름이 다를 수 있습니다.

#### 5C.7 테스트 이슈에 가상 파일 하나 올리기

- **화면:** VM 셸.
- **할 일:** 기존 가상 테스트 이슈를 하나 고르고 아래 명령을 실행합니다. `read -s`는 토큰을 화면에서 입력받아 셸 기록에 남지 않게 합니다.
- **붙여 넣을 내용:**

  ```bash
  read -r -p 'Atlassian email: ' JE; read -rs -p 'API token: ' JT; echo
  printf 'OpsFlow attachment test\n' > /tmp/opsflow-attach-test.txt
  curl -s -o /dev/null -w '%{http_code}\n' -u "$JE:$JT" -X POST \
    -H 'X-Atlassian-Token: no-check' \
    -F 'file=@/tmp/opsflow-attach-test.txt' \
    'https://api.atlassian.com/ex/jira/<CLOUD_ID>/rest/api/3/issue/<TEST_ISSUE_KEY>/attachments'
  unset JE JT; rm -f /tmp/opsflow-attach-test.txt
  ```

- **성공 시:** `200`이 나오고, 이슈의 **Attachments**에 `opsflow-attach-test.txt`가 보입니다.
- **실패 시 확인:** `401`과 "scope does not match": 토큰에 Jira REST 문서(참고 문서)에 적힌 첨부 쓰기 범위가 없음. `403`: **Create attachments** 권한 없음(5C.6). `415`: `X-Atlassian-Token` 헤더나 `file` 필드 이름이 틀림.
- **근거:** 재구성, 아직 하지 않음.

> **자리표시자**
> - `<CLOUD_ID>`: [Phase 3의 3.5](phase-3.md#35-cloud-id-찾기)를 참고합니다.
> - `<TEST_ISSUE_KEY>`: 테스트 스페이스에 있는 가상 이슈의 키. 이슈 화면 맨 위에 보입니다(예: `<KEY>-12`).

#### 5C.8 접수 웹에서 메일 파일 읽기

- **화면:** VM 셸, 이어서 [Phase 5A의 5A.10](phase-5a.md#5a10-브라우저에서-등록)의 SSH 포워딩으로 연 브라우저.
- **할 일:** [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)(*나중에 갱신*)처럼 페이지 파일만 바꿉니다. 페이지는 기존 초안·등록 API를 그대로 부르므로 n8n과 Jira는 바꾸지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  cd <PILOT_DIR>
  sudo cp -r ~/msp-opsflow/web/intake/. intake-web/html/ && sudo rm -rf intake-web/html/README.md intake-web/html/vendor-src
  sudo docker compose restart intake-web
  for p in / /assets/mail.js /assets/vendor/mail-parsers.js; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  ```

  이어서 브라우저에서(먼저 Ctrl+Shift+R):
  1. `http://localhost:<LOCAL_PORT>/?mock=1`을 엽니다.
  2. [`fixtures/mail/first-mail.synthetic.eml`](../../fixtures/mail/first-mail.synthetic.eml)을 페이지에 끌어다 놓거나 **파일 선택**을 누릅니다.
  3. **파일 빼기**를 누르고 [`fixtures/mail/reply-groupware.synthetic.eml`](../../fixtures/mail/reply-groupware.synthetic.eml)을 놓습니다.
  4. 5C.2에서 만든 본인 가상 테스트 메일 하나(Outlook `.msg` 포함)를 놓습니다.
  5. 첫 가상 메일을 놓은 상태에서 **초안 만들기**를 누릅니다.
- **성공 시:** 세 경로 모두 `200`. 첫 메일은 카드에 제목, 보낸 사람, 받는 사람, `2026-12-15 10:05 (KST)`, 파란 안내 *첫 메일로 보입니다*, 올릴 파일 3개(`image_1` 본문 이미지, `가상-오류로그.txt` 첨부, `.eml` 원본 메일)가 보이고, **메일**이 선택되며 **상세 내용**은 `제목:` 등 머리글 줄과 본문으로 채워집니다. 회신 메일은 노란 안내에 *본문에 이전 메일 인용 1개*가 보이고, **이전 메일 인용도 상세 내용에 넣기**를 체크하기 전에는 인용이 **상세 내용**에 들어가지 않습니다. 검토 화면 왼쪽에 메일 제목·파일·첨부가 보이고, **시작일**은 `2026-12-15`, 안내는 *메일을 보낸 날짜입니다*입니다.
- **실패 시 확인:**
  - `/assets/vendor/mail-parsers.js`가 `404`: `cp` 줄에서 `vendor` 폴더가 복사되지 않음.
  - *메일 분석 기능을 불러오지 못했습니다*: 브라우저가 그 파일을 불러오지 못함. 브라우저 콘솔(F12)에서 Content-Security-Policy 메시지를 확인.
  - *메일 형식을 알아보지 못했습니다*: 메일 파일이 아니거나 손상됨. 메모장(`.eml`)이나 Outlook(`.msg`)으로 열어 확인.
  - 놓으면 파일이 새 탭으로 열림: 갱신 뒤 페이지를 새로고침하지 않음.
- **근거:** 2026-12-16 로컬 Chromium에서 `?mock=1`로 확인: 가상 픽스처 2개, msgreader 프로젝트의 공개 예제 `.msg` 2개, 5C.1의 테스트 메일 6통(여섯 통 모두 5C.3과 같은 판별). 파일럿에서는 아직 실행하지 않음.

> **참고:** 메일 파일은 브라우저에서만 읽습니다. 페이지가 n8n에 보내는 것은 지금처럼 **상세 내용**의 글뿐이고, 첨부와 원본 파일은 아직 어디에도 보내지 않습니다.

> **자리표시자**
> - `<PILOT_DIR>`: 원본 Compose 프로젝트 폴더. [Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)에서 확인합니다.
> - `<LOCAL_PORT>`: `127.0.0.1:8080`으로 가는 SSH 포워딩의 로컬 포트. [Phase 5A의 5A.10](phase-5a.md#5a10-브라우저에서-등록)에서 정했습니다.

#### 구축 예정 단계 (구축 PR에서 채움)

아직 코드가 없는 단계입니다. 구축할 때 단계마다 화면, 할 일, 붙여 넣을 내용, 성공 시, 실패 시 확인, 근거를 채웁니다.

1. **메일 테이블:** `mail_message`(Message-ID, 발신자, 보낸 시각, 정규화한 제목, Jira 키, 역할, 기록 시각) 마이그레이션.
2. **접수 웹 나머지:** 파일 목록의 체크박스, 등록 요청에 파일 함께 보내기, 검토 화면에 분석 API 판정 표시. (파일 읽기는 5C.8에서 완료)
3. **분석 API:** 워크플로 `opsflow-intake-mail-analyze-api`, Webhook 경로 `opsflow/intake/v1/mail-analyze`, nginx 경로 `/api/intake/v1/mail-analyze`. 헤더 대조, `OCI GenAI - 메일 구조 분석`, 코드로 글자 그대로 확인과 인용 블록 대조, `OCI GenAI - 후보 이슈 판단`, 이어서 새로 쓴 부분으로 기존 초안 호출.
4. **등록 API:** `<CF_MAIL_SUBJECT>`·`<CF_MAIL_MESSAGE_ID>` 입력, 선택한 파일과 원본 메일 파일 업로드, `mail_message` 기록. *연결*을 고르면 `mail_message`만 기록.
5. **Publish:** 워크플로마다 `vX.Y.Z - <변경 요약>` 형식([워크플로](../../workflows/README.md#publish-버전) 참고).

### 완료 확인

[구축 계획 Phase 5C](../oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록)의 완료 기준을 따릅니다.

### 참고

- 분석용으로 공유하는 메일 파일은 가상 메일이어야 합니다. 실제 메일을 확인해야 하면 본인 PC에서 열어 보고 어떤 줄이 있는지만 알려 주세요.
- 메일 파일 전체를 채팅에 붙여넣으면 약 100KB에서 잘릴 수 있습니다. 헤더와 텍스트 파트가 앞에 있어 보통은 남습니다.

---

**References / 참고 문서**

- [RFC 5322: Internet Message Format (Message-ID, In-Reply-To, References)](https://www.rfc-editor.org/rfc/rfc5322#section-3.6.4)
- [Atlassian: Add an attachment to a Jira Cloud work item with the REST API](https://support.atlassian.com/jira/kb/how-to-add-an-attachment-to-a-jira-cloud-issue-using-rest-api/)
- [Jira Cloud REST API v3: Issue attachments (required scopes)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-attachments/)
- [postal-mime (npm)](https://www.npmjs.com/package/postal-mime)
- [@kenjiuno/msgreader (npm)](https://www.npmjs.com/package/@kenjiuno/msgreader)
