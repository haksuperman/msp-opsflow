# Phase 1 guide: private OCI Compute and access

[English](#phase-1-guide-private-oci-compute-and-access) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** the pilot runs on a private OCI Compute VM (Oracle Linux, user `opc`). The operator reaches it through OCI Bastion and SSH, and reaches n8n and the intake web through local port forwarding, not a published port.
- **Not verified here:** a second engineer's access and approval of outbound connectivity ([Phase 3](phase-3.md)).
- The original console screens were not recorded. Steps 1.1 to 1.8 are reconstructed from the design and OCI documentation; confirm each on the real screen. Facts recorded during later work: the OS uses `dnf` and the `opc` user, `opc` runs Docker with `sudo`, and the Compose folder is `opsflow-pilot`.

## Before you start

- Phase 0 is complete: region, shape and quota are confirmed.
- You can create networking, compute and bastion resources in the pilot compartment.
- An SSH key pair on the workstation. The private key stays there.

## Steps

### 1.1 Create the VCN

- **Where:** OCI Console → **Networking** → **Virtual cloud networks** → pilot compartment → **Create VCN**.
- **Do:** Name `<VCN_NAME>`; IPv4 CIDR block `<VCN_CIDR>`; leave DNS resolution on. **Create VCN**.
- **Success:** the VCN shows *Available*.
- **If it fails:** a CIDR that overlaps an existing network the VM must reach; choose another range with the network owner.
- **Source:** Reconstructed.

> **Placeholders**
> - `<VCN_NAME>`: a name you choose for the pilot network, for example `opsflow-pilot-vcn`.
> - `<VCN_CIDR>`: a private address range agreed with the network owner, for example `10.0.0.0/16`. Check existing ranges in **Networking → Virtual cloud networks**.

### 1.2 Create the NAT gateway and route table

- **Where:** the VCN's details page → **Gateways** (or **NAT gateways**) → **Create NAT gateway**; then **Route tables** → **Create route table**.
- **Do:** create a NAT gateway. Create a route table for the private subnet with one rule: Target type *NAT Gateway*, destination `0.0.0.0/0`, target the new NAT gateway.
- **Success:** the NAT gateway is *Available* and the route table lists the rule.
- **If it fails:** outbound access may need approval first (Phase 0 connectivity gate). Without NAT the VM cannot pull Docker images or reach Jira and GenAI.
- **Source:** Reconstructed.

### 1.3 Create the security list

- **Where:** the VCN → **Security lists** → **Create security list**.
- **Do:** ingress: TCP port 22 from `<VCN_CIDR>` (the bastion connects from inside the VCN). Egress: TCP port 443 to `0.0.0.0/0`. Add nothing for 5678, 8080 or 5432.
- **Success:** the list shows one ingress and one egress rule.
- **If it fails:** if name resolution fails later on the VM, add an egress rule for DNS (UDP 53) to the VCN resolver.
- **Source:** Reconstructed.

### 1.4 Create the private subnet

- **Where:** the VCN → **Subnets** → **Create subnet**.
- **Do:** Name `<SUBNET_NAME>`; *Regional*; CIDR `<SUBNET_CIDR>` inside `<VCN_CIDR>`; Subnet access **Private subnet**; route table from 1.2; security list from 1.3.
- **Success:** the subnet is *Available* and shows *Private*.
- **Source:** Reconstructed.

> **Placeholders**
> - `<SUBNET_NAME>`: a name you choose, for example `opsflow-pilot-private`.
> - `<SUBNET_CIDR>`: a range inside `<VCN_CIDR>`, for example `10.0.1.0/24`.

### 1.5 Create the VM

- **Where:** OCI Console → **Compute** → **Instances** → **Create instance**.
- **Do:** Name `<VM_NAME>`; Image *Oracle Linux*; Shape from Phase 0. Networking: the VCN and private subnet from 1.4; **Automatically assign public IPv4 address** off. SSH keys: paste the public key. Under **Oracle Cloud Agent**, enable the **Bastion** plugin. **Create**.
- **Success:** state *Running*; **Primary VNIC** shows a private IP and no public IP.
- **If it fails:** *Out of capacity* means trying another availability domain or shape after approval.
- **Source:** Reconstructed (image family recorded from later work).

> **Placeholders**
> - `<VM_NAME>`: a name you choose, for example `opsflow-pilot-vm`.
> - `<VM_PRIVATE_IP>`: shown on the instance page → **Primary VNIC** → *Private IPv4 address*. Used from step 1.7.

### 1.6 Create the bastion

- **Where:** OCI Console → **Identity & Security** → **Bastion** → **Create bastion**.
- **Do:** target VCN and subnet from 1.4; **CIDR block allowlist** `<WORKSTATION_EGRESS_CIDR>`. **Create bastion**.
- **Success:** the bastion is *Active*.
- **Source:** Reconstructed.

> **Placeholder** `<WORKSTATION_EGRESS_CIDR>`: the public address your workstation leaves the office or VPN from, as `/32`. Ask the network administrator; do not use `0.0.0.0/0`.

### 1.7 Open a session and connect

- **Where:** the bastion → **Create session**, then the workstation terminal.
- **Do:** Session type **Managed SSH session**; username `opc`; target the VM; paste the public key. When it is *Active*, open the session's **⋯** → **Copy SSH command** and add the two forwards.
- **Paste:**

  ```bash
  ssh -i <SSH_PRIVATE_KEY> \
    -o ProxyCommand="ssh -i <SSH_PRIVATE_KEY> -W %h:%p -p 22 <BASTION_SESSION_OCID>@host.bastion.<REGION>.oci.oraclecloud.com" \
    -p 22 -L 5678:127.0.0.1:5678 -L 8080:127.0.0.1:8080 opc@<VM_PRIVATE_IP>
  ```

- **Success:** a prompt like `[opc@<VM_NAME> ~]$`.
- **If it fails:** *Connection timed out*: your address is not in the allowlist, or the security list lacks TCP 22 from the VCN. *Permission denied*: wrong key. The session expires after its time-to-live; create a new one.
- **Source:** Reconstructed (the `-L` forwards are recorded from the intake web setup).

> **Placeholders**
> - `<SSH_PRIVATE_KEY>`: path to the private key on the workstation, for example `~/.ssh/opsflow_pilot`.
> - `<BASTION_SESSION_OCID>` and `<REGION>`: both appear inside the command that **Copy SSH command** gives you; the session's details page also shows the OCID.

### 1.8 Save the connection in Tabby

- **Where:** Tabby on Windows → **Settings** → **Profiles & connections** → **New profile** → *SSH connection*, named *Private VM*.
- **Do:** Host `<VM_PRIVATE_IP>`, user `opc`, private key `<SSH_PRIVATE_KEY>`. Set a **Jump host** profile for `host.bastion.<REGION>.oci.oraclecloud.com` with user `<BASTION_SESSION_OCID>` and the same key. Under **Ports**, add *Local* forwards `127.0.0.1:5678 → 127.0.0.1:5678` and `127.0.0.1:8080 → 127.0.0.1:8080`. Save, close any open tab for this VM, and connect.
- **Success:** the VM prompt appears; after Phase 2, `http://localhost:5678` opens n8n.
- **If it fails:** a forward added while a tab is open applies only after reconnecting. When the bastion session changes, update the jump host user.
- **Source:** Partly recorded (profile name and `5678` forward in the [restore drill](../phase-2-restore-drill.md#3-verify-and-stop-the-drill)); the jump host setup is reconstructed.

### 1.9 Install Docker and Git

- **Where:** VM shell.
- **Paste:**

  ```bash
  sudo dnf -y install dnf-plugins-core git
  sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
  sudo dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable --now docker
  sudo docker compose version
  ```

- **Success:** the last line prints `Docker Compose version v2.x.x`. Keep using `sudo docker ...`; the pilot did not add `opc` to the `docker` group.
- **If it fails:** a timeout on `download.docker.com` means NAT or egress approval is missing (1.2, 1.3).
- **Source:** Reconstructed (the `sudo` and `dnf install git` steps are recorded).

## Exit check

The operator reaches the VM shell and the forwarded local ports with no public IP on the VM and no opened service port, and `sudo docker compose version` works.

---

## 한국어

### 상태와 범위

- **완료:** 파일럿은 사설 OCI Compute VM(Oracle Linux, 사용자 `opc`)에서 실행됩니다. 운영자는 OCI Bastion과 SSH로 접속하고, n8n과 접수 웹은 포트를 공개하지 않고 로컬 포트 포워딩으로 엽니다.
- **여기서 미검증:** 두 번째 엔지니어 접근, 외부 연결 승인([Phase 3](phase-3.md#한국어)).
- 최초 콘솔 화면은 기록하지 않았습니다. 1.1~1.8은 설계와 OCI 문서를 바탕으로 재구성했으니 실제 화면에서 확인하세요. 이후 작업에서 기록된 사실: OS는 `dnf`와 `opc` 사용자를 쓰고, `opc`는 `sudo`로 Docker를 실행하며, Compose 폴더는 `opsflow-pilot`입니다.

### 시작 전에

- Phase 0을 마쳐 리전, Shape, 할당량을 확인했습니다.
- 파일럿 컴파트먼트에서 네트워크·Compute·Bastion 리소스를 만들 권한이 있습니다.
- 작업 PC에 SSH 키 쌍이 있습니다. 개인 키는 PC에만 둡니다.

### 단계

#### 1.1 VCN 만들기

- **화면:** OCI 콘솔 → **Networking** → **Virtual cloud networks** → 파일럿 컴파트먼트 → **Create VCN**.
- **할 일:** Name `<VCN_NAME>`, IPv4 CIDR block `<VCN_CIDR>`, DNS 확인은 켠 채로 두고 **Create VCN**을 누릅니다.
- **성공 시:** VCN이 *Available*로 보입니다.
- **실패 시 확인:** VM이 닿아야 하는 기존 네트워크와 CIDR이 겹치면 네트워크 담당자와 다른 대역을 정합니다.
- **근거:** 재구성.

> **자리표시자**
> - `<VCN_NAME>`: 파일럿 네트워크에 붙일 이름. 예: `opsflow-pilot-vcn`.
> - `<VCN_CIDR>`: 네트워크 담당자와 정한 사설 주소 대역. 예: `10.0.0.0/16`. 기존 대역은 **Networking → Virtual cloud networks**에서 확인합니다.

#### 1.2 NAT 게이트웨이와 라우트 테이블 만들기

- **화면:** VCN 상세 → **Gateways**(또는 **NAT gateways**) → **Create NAT gateway**, 이어서 **Route tables** → **Create route table**.
- **할 일:** NAT 게이트웨이를 만듭니다. 사설 서브넷용 라우트 테이블에 규칙 하나를 넣습니다: Target type *NAT Gateway*, 목적지 `0.0.0.0/0`, 대상은 방금 만든 NAT 게이트웨이.
- **성공 시:** NAT 게이트웨이가 *Available*이고 라우트 테이블에 규칙이 보입니다.
- **실패 시 확인:** 외부 연결은 먼저 승인이 필요할 수 있습니다(Phase 0 네트워크 항목). NAT가 없으면 VM이 Docker 이미지를 받거나 Jira·GenAI에 닿지 못합니다.
- **근거:** 재구성.

#### 1.3 보안 목록 만들기

- **화면:** VCN → **Security lists** → **Create security list**.
- **할 일:** 수신: `<VCN_CIDR>`에서 오는 TCP 22(Bastion은 VCN 안에서 접속). 송신: `0.0.0.0/0`으로 가는 TCP 443. 5678, 8080, 5432는 열지 않습니다.
- **성공 시:** 수신 규칙 1개, 송신 규칙 1개가 보입니다.
- **실패 시 확인:** 나중에 VM에서 이름 풀이가 안 되면 VCN 리졸버로 가는 DNS(UDP 53) 송신 규칙을 추가합니다.
- **근거:** 재구성.

#### 1.4 사설 서브넷 만들기

- **화면:** VCN → **Subnets** → **Create subnet**.
- **할 일:** Name `<SUBNET_NAME>`, *Regional*, CIDR `<SUBNET_CIDR>`(`<VCN_CIDR>` 안), Subnet access **Private subnet**, 1.2의 라우트 테이블, 1.3의 보안 목록.
- **성공 시:** 서브넷이 *Available*, *Private*으로 보입니다.
- **근거:** 재구성.

> **자리표시자**
> - `<SUBNET_NAME>`: 직접 정하는 이름. 예: `opsflow-pilot-private`.
> - `<SUBNET_CIDR>`: `<VCN_CIDR>` 안의 대역. 예: `10.0.1.0/24`.

#### 1.5 VM 만들기

- **화면:** OCI 콘솔 → **Compute** → **Instances** → **Create instance**.
- **할 일:** Name `<VM_NAME>`, Image *Oracle Linux*, Shape는 Phase 0에서 정한 것. Networking은 1.4의 VCN과 사설 서브넷, **Automatically assign public IPv4 address**는 끕니다. SSH keys에 공개 키를 붙여 넣습니다. **Oracle Cloud Agent**에서 **Bastion** 플러그인을 켭니다. **Create**.
- **성공 시:** 상태가 *Running*이고, **Primary VNIC**에 사설 IP만 있고 공용 IP는 없습니다.
- **실패 시 확인:** *Out of capacity*가 나오면 승인 후 다른 가용 도메인이나 Shape로 시도합니다.
- **근거:** 재구성(이미지 계열은 이후 작업에서 기록됨).

> **자리표시자**
> - `<VM_NAME>`: 직접 정하는 이름. 예: `opsflow-pilot-vm`.
> - `<VM_PRIVATE_IP>`: 인스턴스 화면 → **Primary VNIC** → *Private IPv4 address*. 1.7부터 씁니다.

#### 1.6 Bastion 만들기

- **화면:** OCI 콘솔 → **Identity & Security** → **Bastion** → **Create bastion**.
- **할 일:** 대상 VCN과 서브넷은 1.4의 것, **CIDR block allowlist**는 `<WORKSTATION_EGRESS_CIDR>`. **Create bastion**.
- **성공 시:** Bastion이 *Active*입니다.
- **근거:** 재구성.

> **자리표시자** `<WORKSTATION_EGRESS_CIDR>`: 작업 PC가 사무실이나 VPN에서 밖으로 나갈 때 쓰는 공인 주소를 `/32`로 적은 값. 네트워크 관리자에게 확인하고, `0.0.0.0/0`은 쓰지 않습니다.

#### 1.7 세션 열고 접속하기

- **화면:** Bastion → **Create session**, 이어서 작업 PC 터미널.
- **할 일:** Session type **Managed SSH session**, 사용자 이름 `opc`, 대상은 VM, 공개 키를 붙여 넣습니다. *Active*가 되면 세션의 **⋯** → **Copy SSH command**로 명령을 복사하고 포워딩 두 개를 붙입니다.
- **붙여 넣을 내용:**

  ```bash
  ssh -i <SSH_PRIVATE_KEY> \
    -o ProxyCommand="ssh -i <SSH_PRIVATE_KEY> -W %h:%p -p 22 <BASTION_SESSION_OCID>@host.bastion.<REGION>.oci.oraclecloud.com" \
    -p 22 -L 5678:127.0.0.1:5678 -L 8080:127.0.0.1:8080 opc@<VM_PRIVATE_IP>
  ```

- **성공 시:** `[opc@<VM_NAME> ~]$` 같은 프롬프트가 나옵니다.
- **실패 시 확인:** *Connection timed out*: 내 주소가 허용 목록에 없거나, 보안 목록에 VCN에서 오는 TCP 22가 없습니다. *Permission denied*: 키가 다릅니다. 세션은 유효 시간이 지나면 끝나므로 새로 만듭니다.
- **근거:** 재구성(`-L` 포워딩은 접수 웹 구성 때 기록됨).

> **자리표시자**
> - `<SSH_PRIVATE_KEY>`: 작업 PC의 개인 키 경로. 예: `~/.ssh/opsflow_pilot`.
> - `<BASTION_SESSION_OCID>`, `<REGION>`: **Copy SSH command**로 받은 명령 안에 둘 다 들어 있습니다. OCID는 세션 상세 화면에도 보입니다.

#### 1.8 Tabby에 접속 저장하기

- **화면:** Windows의 Tabby → **Settings** → **Profiles & connections** → **New profile** → *SSH connection*, 이름 *Private VM*.
- **할 일:** Host `<VM_PRIVATE_IP>`, 사용자 `opc`, 개인 키 `<SSH_PRIVATE_KEY>`. **Jump host**로 `host.bastion.<REGION>.oci.oraclecloud.com`(사용자 `<BASTION_SESSION_OCID>`, 같은 키) 프로필을 지정합니다. **Ports**에 *Local* 포워딩 `127.0.0.1:5678 → 127.0.0.1:5678`, `127.0.0.1:8080 → 127.0.0.1:8080`을 추가합니다. 저장하고, 이 VM의 열린 탭을 닫은 뒤 연결합니다.
- **성공 시:** VM 프롬프트가 나오고, Phase 2 이후에는 `http://localhost:5678`에서 n8n이 열립니다.
- **실패 시 확인:** 탭이 열린 상태에서 추가한 포워딩은 다시 연결해야 적용됩니다. Bastion 세션이 바뀌면 점프 호스트 사용자도 바꿉니다.
- **근거:** 일부 기록됨(프로필 이름과 `5678` 포워딩은 [복원 절차](../phase-2-restore-drill.md#3-windows에서-로그인-확인-후-복원본-중지하기)). 점프 호스트 설정은 재구성.

#### 1.9 Docker와 Git 설치

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo dnf -y install dnf-plugins-core git
  sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
  sudo dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable --now docker
  sudo docker compose version
  ```

- **성공 시:** 마지막 줄에 `Docker Compose version v2.x.x`가 나옵니다. 파일럿은 `opc`를 `docker` 그룹에 넣지 않았으므로 계속 `sudo docker ...`로 실행합니다.
- **실패 시 확인:** `download.docker.com`에서 시간 초과가 나면 NAT나 송신 승인이 빠진 것입니다(1.2, 1.3).
- **근거:** 재구성(`sudo` 사용과 `dnf install git`은 기록됨).

### 완료 확인

VM에 공용 IP가 없고 서비스 포트를 열지 않은 상태에서 운영자가 VM 셸과 포워딩한 로컬 포트에 접속하고, `sudo docker compose version`이 동작합니다.

---

**References / 참고 문서**

- [OCI Networking overview](https://docs.oracle.com/en-us/iaas/Content/Network/Concepts/overview.htm)
- [OCI: NAT Gateway](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/NATgateway.htm)
- [OCI: Security lists](https://docs.oracle.com/en-us/iaas/Content/Network/Concepts/securitylists.htm)
- [OCI: Creating an instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm)
- [OCI Bastion overview](https://docs.oracle.com/en-us/iaas/Content/Bastion/Concepts/bastionoverview.htm)
- [OCI Bastion: Managed SSH sessions](https://docs.oracle.com/en-us/iaas/Content/Bastion/Tasks/managingsessions.htm)
- [Docker Engine on RHEL](https://docs.docker.com/engine/install/rhel/)
- [Tabby](https://tabby.sh/)
