# Phase 1 guide: private OCI Compute and access

[English](#phase-1-guide-private-oci-compute-and-access) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** the pilot runs on a private OCI Compute VM. The pilot operator reaches it through the authorized Bastion and SSH path, and reaches the n8n editor through local port forwarding, not a published port.
- **Not verified here:** access for a second engineer and approval for external connectivity. Both belong to [Phase 3](phase-3.md).
- The original setup screens were not recorded. Steps 1.1 to 1.3 are reconstructed from the design and the [restore drill](../phase-2-restore-drill.md); confirm each one on the real screen.

## Before you start

- Phase 0 is complete.
- An approved private subnet, an OCI Bastion for it, and a Windows workstation with Tabby (the SSH client used for the pilot).
- An SSH key pair for the operator. Keep the private key on the workstation only.

## Steps

### 1.1 Confirm the VM is private

- **Where:** OCI Console → **Compute** → **Instances** → choose the pilot compartment → the pilot instance.
- **Do:** read the **Instance information** and **Networking** details.
- **Success:** state is *Running*; the primary VNIC is in the approved private subnet; there is no public IPv4 address.
- **If it fails:** a public IP on the VNIC means the VM is not private. Stop and review with the network owner before continuing.
- **Source:** Reconstructed.

### 1.2 Open a Bastion session

- **Where:** OCI Console → **Identity & Security** → **Bastion** → the pilot bastion → **Create session**.
- **Do:** choose the session type used for the pilot (see *Not yet recorded*), the target instance or private IP, port `22`, and paste the operator's **public** key.
- **Success:** the session state becomes *Active*, and the session's menu offers the SSH command to copy.
- **If it fails:**
  - Managed SSH sessions need the Bastion plugin: instance → **Oracle Cloud Agent** tab → *Bastion* must be enabled and running.
  - The bastion's allowed client CIDR must include your workstation's egress address.
  - The private subnet's security rules must allow TCP 22 from the bastion.
  - Sessions expire after their time-to-live; create a new one when the old one ends.
- **Source:** Reconstructed.

### 1.3 Connect with Tabby and forward the n8n port

- **Where:** Tabby on Windows → **Settings** → **Profiles & connections** → the *Private VM* SSH profile.
- **Do:** set the connection through the active Bastion session. Under **Ports**, add a *Local* forward: local `127.0.0.1:5678` → remote `127.0.0.1:5678`. Save, close every open tab for this VM and reconnect from the saved profile.
- **Success:** a shell prompt on the VM. After Phase 2, `http://localhost:5678` in the Windows browser shows n8n.
- **If it fails:** a forward added while a tab is open applies only after reconnecting; another program may already use local port 5678; the Bastion session from 1.2 may have expired.
- **Source:** Partly recorded. The *Private VM* profile and the `5678` forward are named in the [restore drill](../phase-2-restore-drill.md#3-verify-and-stop-the-drill); the rest is reconstructed.

## Exit check

The operator reaches a VM shell and the forwarded local port without any public IP, open cloud firewall port or published service port.

## Not yet recorded

- Bastion session type (managed SSH or port forwarding) and how Tabby uses it (jump host or proxy command). Check the bastion's session list and the Tabby profile.
- VM image, operating system and how Docker was installed. Check on the VM with `cat /etc/os-release` and `docker version`.
- Instance shape and size. See [Phase 0](phase-0.md#not-yet-recorded).

---

## 한국어

### 상태와 범위

- **완료:** 파일럿은 사설 OCI Compute VM에서 실행됩니다. 파일럿 운영자는 승인된 Bastion·SSH 경로로 접속하고, n8n 편집기는 포트를 공개하지 않고 로컬 포트 포워딩으로 엽니다.
- **여기서 미검증:** 두 번째 엔지니어의 접근과 외부 연동 경로 승인. 둘 다 [Phase 3](phase-3.md#한국어)에서 다룹니다.
- 최초 구성 화면은 기록되지 않았습니다. 1.1~1.3은 설계와 [복원 절차](../phase-2-restore-drill.md#한국어)를 바탕으로 재구성했으니 실제 화면에서 하나씩 확인하세요.

### 시작 전에

- Phase 0을 마쳤습니다.
- 승인된 사설 서브넷, 그 서브넷용 OCI Bastion, Tabby(파일럿에서 쓰는 SSH 클라이언트)가 설치된 Windows PC가 있습니다.
- 운영자 SSH 키 쌍이 있습니다. 개인 키는 작업 PC에만 둡니다.

### 단계

#### 1.1 VM이 사설인지 확인

- **화면:** OCI 콘솔 → **Compute** → **Instances** → 파일럿 컴파트먼트 선택 → 파일럿 인스턴스.
- **할 일:** **Instance information**과 **Networking** 정보를 봅니다.
- **성공 시:** 상태가 *Running*이고, 기본 VNIC가 승인된 사설 서브넷에 있으며, 공용 IPv4 주소가 없습니다.
- **실패 시 확인:** VNIC에 공용 IP가 있으면 사설 VM이 아닙니다. 진행을 멈추고 네트워크 담당자와 검토합니다.
- **근거:** 재구성.

#### 1.2 Bastion 세션 열기

- **화면:** OCI 콘솔 → **Identity & Security** → **Bastion** → 파일럿 Bastion → **Create session**.
- **할 일:** 파일럿에서 쓰는 세션 유형(아래 *아직 기록되지 않은 것* 참고), 대상 인스턴스 또는 사설 IP, 포트 `22`를 고르고 운영자의 **공개 키**를 붙여 넣습니다.
- **성공 시:** 세션 상태가 *Active*가 되고, 세션 메뉴에서 SSH 명령을 복사할 수 있습니다.
- **실패 시 확인:**
  - Managed SSH 세션은 Bastion 플러그인이 필요합니다: 인스턴스 → **Oracle Cloud Agent** 탭 → *Bastion*이 사용 중이고 실행 중이어야 합니다.
  - Bastion의 허용 클라이언트 CIDR에 작업 PC의 외부 주소가 들어 있어야 합니다.
  - 사설 서브넷의 보안 규칙이 Bastion에서 오는 TCP 22를 허용해야 합니다.
  - 세션은 유효 시간이 지나면 끝납니다. 끝나면 새로 만듭니다.
- **근거:** 재구성.

#### 1.3 Tabby로 접속하고 n8n 포트 포워딩

- **화면:** Windows의 Tabby → **Settings** → **Profiles & connections** → *Private VM* SSH 프로필.
- **할 일:** 활성 Bastion 세션을 거쳐 접속하도록 설정합니다. **Ports**에서 *Local* 포워딩을 추가합니다: 로컬 `127.0.0.1:5678` → 원격 `127.0.0.1:5678`. 저장한 뒤 이 VM의 탭을 모두 닫고 저장된 프로필로 다시 연결합니다.
- **성공 시:** VM 셸 프롬프트가 나옵니다. Phase 2를 마친 뒤에는 Windows 브라우저에서 `http://localhost:5678`을 열면 n8n이 보입니다.
- **실패 시 확인:** 탭이 열린 상태에서 추가한 포워딩은 다시 연결해야 적용됩니다. 다른 프로그램이 로컬 5678 포트를 쓰고 있을 수 있습니다. 1.2의 Bastion 세션이 만료됐을 수 있습니다.
- **근거:** 일부 기록됨. *Private VM* 프로필과 `5678` 포워딩은 [복원 절차](../phase-2-restore-drill.md#3-windows에서-로그인-확인-후-복원본-중지하기)에 있고 나머지는 재구성입니다.

### 완료 확인

공용 IP, 클라우드 방화벽 포트 개방, 서비스 포트 공개 없이 운영자가 VM 셸과 포워딩한 로컬 포트에 접속합니다.

### 아직 기록되지 않은 것

- Bastion 세션 유형(Managed SSH 또는 포트 포워딩)과 Tabby의 연결 방식(점프 호스트 또는 프록시 명령). Bastion 세션 목록과 Tabby 프로필에서 확인합니다.
- VM 이미지, 운영체제, Docker 설치 방법. VM에서 `cat /etc/os-release`, `docker version`으로 확인합니다.
- 인스턴스 Shape와 크기. [Phase 0](phase-0.md#아직-기록되지-않은-것)을 참고하세요.
