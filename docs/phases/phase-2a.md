# Phase 2A guide: GenAI API key and Slack app

[English](#phase-2a-guide-genai-api-key-and-slack-app) · [한국어](#한국어) · [All phases](README.md)

## Scope

- **What it prepares:** the OCI Generative AI API key and its policy, used by every AI call (drafts, briefing, checks, similar issues), and the Slack app `OpsFlow` with its bot token in n8n, used by every Slack message.
- Do this phase before [Phase 2B](phase-2b.md), so the n8n credentials of step 2B.8 can be created in one go.

## Before you start

- [Phase 1C](phase-1c.md) is complete.
- OCI Console rights to create API keys and policies in the target compartment, and a Slack workspace where you may add an app.

## Steps

### 2A.1 Create the GenAI API key and policy

Every AI call in OpsFlow (drafts, briefing, checks, similar issues) uses this one key.

- **Where:** OCI Console, in a region that offers OCI Generative AI (the *inference region*).
- **Do:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`; **Compartment** the one that will hold the policy; **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2` (spare for rotation). Set expiry dates you will track, key two later than key one (the default is three months). Click **Create** and copy the secret of key one at once: it is shown only once. Put it only in the n8n credential.
  2. Open the key and copy its OCID (**OCID** → **Copy**).
  3. **Identity & Security** → **Policies** → **Create Policy**, name `opsflow-genai-policy`, **Show manual editor**, and paste the two statements.
- **Paste:**

     ```text
     allow any-user to use generative-ai-chat in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     allow any-user to use generative-ai-text-embedding in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     ```

- **Success:** the key is *Active* and the policy lists two statements. The key itself is tested by the first AI draft in [Phase 4A](phase-4a.md) and by step 7.1.
- **If it fails:** a later call answers 401 or 403: the compartment in the policy is not the one the call uses, or the OCID is wrong. Lost the secret: **API keys** → the key → rotate key one and copy the new secret.
- **To replace the key later:** create a new key the same way, add its OCID to the policy, replace **Token** in the n8n credential `opsflow-genai-api-key` and **Save**, make one AI draft from a synthetic inquiry, and only then **Deactivate** the old key.

> **Placeholders**
> - `<COMPARTMENT_NAME>`: the compartment whose OCID the calls send. OCI Console → **Identity & Security** → **Compartments**. For a nested compartment write the path, for example `parent:child`, or use `compartment id <OCID>` instead of `compartment <COMPARTMENT_NAME>`.
> - `<GENAI_KEY_OCID>`: the OCID copied in sub-step 2.


### 2A.2 Create the Slack app and invite it

- **Where:** `https://api.slack.com/apps`, then Slack.
- **Do:**
  1. **Create New App** → **From scratch** → App Name `OpsFlow`, choose the workspace → **Create App**.
  2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`. (The settings page also uses `users:read`, `channels:read`, `groups:read` to show names; see [6.3](phase-6.md#63-show-slack-names-next-to-ids).)
  3. **Install to Workspace** → **Allow**. Keep `<SLACK_BOT_TOKEN>` in a password manager only.
  4. In each customer's internal alert channel run `/invite @OpsFlow`.
  5. Note the channel's `<SLACK_CHANNEL_ID>`.
- **Success:** the channel shows "OpsFlow was added".
- **If it fails:** no **Install to Workspace** button: a workspace admin must approve the app.

> **Placeholders**
> - `<SLACK_BOT_TOKEN>`: the **Bot User OAuth Token** (`xoxb-…`) on the app's **OAuth & Permissions** page. Never paste it into chat, Jira or this repository.
> - `<SLACK_CHANNEL_ID>`: in Slack, click the channel name → **About** → bottom of the panel, **Channel ID** (starts with `C`).


### 2A.3 Register the bot token in n8n

- **Where:** n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
- **Do:** **Access Token** `<SLACK_BOT_TOKEN>`; name `opsflow-followup-slack-bot`; **Save**.
- **Success:** "Connection tested successfully".
- **If it fails:** `invalid_auth`: a wrong token, or a user token (`xoxp-`) instead of the bot token.

## Exit check

- The GenAI key is *Active* and its policy has two statements.
- The Slack credential `opsflow-followup-slack-bot` tests successfully, and `@OpsFlow` is in each customer's internal alert channel.

## 한국어

### 범위

- **준비하는 것:** 모든 AI 호출(초안, 브리핑, 업무 중 확인, 유사 이슈)이 쓰는 OCI Generative AI API 키와 정책, 모든 Slack 메시지가 쓰는 Slack 앱 `OpsFlow`와 n8n의 봇 토큰.
- [Phase 2B](phase-2b.md#한국어)보다 먼저 합니다. 그래야 2B.8에서 n8n 자격 증명을 한 번에 만들 수 있습니다.

### 시작 전에

- [Phase 1C](phase-1c.md#한국어)를 마쳤습니다.
- 대상 컴파트먼트에서 API 키와 정책을 만들 수 있는 OCI 콘솔 권한, 앱을 추가할 수 있는 Slack 워크스페이스.

### 단계

#### 2A.1 GenAI API 키와 정책 만들기

OpsFlow의 모든 AI 호출(초안, 브리핑, 업무 중 확인, 유사 이슈)이 이 키 하나를 씁니다.

- **화면:** OCI Generative AI를 쓸 수 있는 리전(추론 리전)의 OCI 콘솔.
- **할 일:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**. **Name** `opsflow-genai-key`, **Compartment**는 정책을 둘 컴파트먼트, **Key one name** `opsflow-key-1`, **Key two name** `opsflow-key-2`(교체용 예비). 만료일은 관리할 수 있는 날짜로 정하고 key two를 더 늦게 둡니다(기본값은 3개월). **Create** 후 key one의 secret을 바로 복사합니다. 한 번만 보입니다. n8n 자격 증명에만 넣습니다.
  2. 만든 키를 열어 OCID를 복사합니다(**OCID** → **Copy**).
  3. **Identity & Security** → **Policies** → **Create Policy**, 이름 `opsflow-genai-policy`, **Show manual editor**를 켜고 아래 두 문장을 붙여 넣습니다.
- **붙여 넣을 내용:**

     ```text
     allow any-user to use generative-ai-chat in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     allow any-user to use generative-ai-text-embedding in compartment <COMPARTMENT_NAME> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<GENAI_KEY_OCID>'}
     ```

- **성공 시:** 키가 *Active*이고 정책에 문장 두 개가 있습니다. 키가 실제로 되는지는 [Phase 4A](phase-4a.md#한국어)의 첫 AI 초안과 7.1에서 확인합니다.
- **실패 시 확인:** 나중에 호출이 401·403: 정책의 컴파트먼트가 호출에 쓰는 컴파트먼트와 다르거나 OCID가 틀렸습니다. secret을 잃어버림: **API keys** → 키 → key one을 교체(rotate)하고 새 secret을 복사합니다.
- **나중에 키를 바꿀 때:** 같은 방법으로 새 키를 만들고 정책에 그 OCID를 추가합니다. n8n 자격 증명 `opsflow-genai-api-key`의 **Token**을 바꾸고 **Save**한 뒤, 가상 문의로 AI 초안을 한 번 만들어 보고 나서 이전 키를 **Deactivate**합니다.

> **참고**
> - `<COMPARTMENT_NAME>`: 호출에 넣는 OCID의 컴파트먼트. OCI 콘솔 → **Identity & Security** → **Compartments**. 하위 컴파트먼트는 `parent:child`처럼 경로로 쓰거나, `compartment <COMPARTMENT_NAME>` 대신 `compartment id <OCID>`를 씁니다.
> - `<GENAI_KEY_OCID>`: 2번에서 복사한 OCID.


#### 2A.2 Slack 앱 만들기와 초대

- **화면:** `https://api.slack.com/apps`, 이어서 Slack.
- **할 일:**
  1. **Create New App** → **From scratch** → App Name `OpsFlow`, 워크스페이스 선택 → **Create App**.
  2. **OAuth & Permissions** → **Bot Token Scopes** → **Add an OAuth Scope** → `chat:write`. (설정 화면이 이름을 보여 주려고 `users:read`, `channels:read`, `groups:read`도 씁니다. [6.3](phase-6.md#63-slack-id-옆에-이름-보이기) 참고.)
  3. **Install to Workspace** → **허용**. `<SLACK_BOT_TOKEN>`은 비밀번호 관리자에만 둡니다.
  4. 고객사별 내부 알림 채널에서 `/invite @OpsFlow`를 실행합니다.
  5. 채널의 `<SLACK_CHANNEL_ID>`를 메모합니다.
- **성공 시:** 채널에 OpsFlow가 추가됐다는 메시지가 보입니다.
- **실패 시 확인:** **Install to Workspace** 버튼이 없으면 워크스페이스 관리자가 앱을 승인해야 합니다.

> **참고**
> - `<SLACK_BOT_TOKEN>`: 앱의 **OAuth & Permissions** 화면의 **Bot User OAuth Token**(`xoxb-…`). 채팅, Jira, 저장소에 붙여 넣지 않습니다.
> - `<SLACK_CHANNEL_ID>`: Slack에서 채널 이름 클릭 → **정보(About)** → 패널 맨 아래 **채널 ID**(C로 시작).


#### 2A.3 n8n에 봇 토큰 등록

- **화면:** n8n → **Overview** → **Create** ▾ → **Create Credential** → **Slack API** → **Continue**.
- **할 일:** **Access Token** `<SLACK_BOT_TOKEN>`, 이름 `opsflow-followup-slack-bot`, **Save**.
- **성공 시:** "Connection tested successfully".
- **실패 시 확인:** `invalid_auth`: 토큰이 틀렸거나 봇 토큰 대신 사용자 토큰(`xoxp-`)을 넣었습니다.

### 완료 확인

- GenAI 키가 *Active*이고 정책에 문장 두 개가 있습니다.
- Slack 자격 증명 `opsflow-followup-slack-bot`의 연결 확인이 성공하고, 고객사마다 내부 알림 채널에 `@OpsFlow`가 들어가 있습니다.

---

**References / 참고 문서**

- [OCI Generative AI: API keys](https://docs.oracle.com/iaas/Content/generative-ai/api-keys.htm)
- [OCI Generative AI: Creating an API key](https://docs.oracle.com/en-us/iaas/Content/generative-ai/create-api-key.htm)
- [OCI Generative AI: Adding API key permission](https://docs.oracle.com/en-us/iaas/Content/generative-ai/add-api-permission.htm)
- [Slack API: Quickstart (create an app, bot token)](https://api.slack.com/quickstart)
- [n8n: Slack credentials](https://docs.n8n.io/integrations/builtin/credentials/slack/)
