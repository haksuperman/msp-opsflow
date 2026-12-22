#!/usr/bin/env python3
"""README 구성도(docs/images/architecture-<ko|en>-<light|dark>.svg)를 만든다.

구성이 바뀌면 아래 TEXT와 draw()를 고치고 다시 실행한 뒤, 결과 SVG도 함께 커밋한다.
글자는 저장소의 Pretendard 글꼴 윤곽선으로 바꿔 넣어, 보는 PC의 글꼴과 상관없이 같게 보인다.

준비: pip install fonttools brotli
실행: python3 scripts/diagram/build-architecture.py
"""

from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "web/intake/assets/fonts/PretendardVariable.woff2"
OUT = ROOT / "docs/images"

W, H = 1224, 612

THEMES = {
    "light": dict(text="#1f2328", sub="#59636e", line="#6e7781", panel="#f6f8fa", border="#d1d9e0",
                  card="#ffffff", app="#ddf0ff", app_border="#7ab8ee", group="#ffffff", chip="#eef1f4"),
    "dark": dict(text="#f0f6fc", sub="#a5afba", line="#8b949e", panel="#151b23", border="#3d444d",
                 card="#1c232c", app="#12304f", app_border="#2f6fae", group="#0d1117", chip="#2a323c"),
}

TEXT = {
    "ko": dict(
        title="OpsFlow 구성도",
        team="팀원 브라우저", team_sub="고객 요청 접수", inputs=["메일 파일", "JSM 요청", "메신저 내용", "통화 메모"],
        gateway=["API", "Gateway"], gateway_sub=["회사 IP만", "허용"],
        operator="운영자 PC", operator_sub="n8n 편집, 서버 관리", bastion="Bastion", bastion_sub="SSH 접속",
        vm="OCI 사설 VM", vm_sub="Docker Compose",
        frontend_items=["로그인", "접수 웹", "설정 화면", "가이드"],
        backend_sub="회원 역할, 설정, JSM 조회",
        n8n_sub="워크플로 8개",
        flows=[("요청 접수", "AI 초안, 중복 확인, 등록, 첨부"),
               ("유사 이슈", "비슷한 사례와 조치 찾기"),
               ("후속 알림", "영업일 09:00 브리핑, 14:00 확인")],
        db_sub="backend와 n8n이 함께 쓰는 DB",
        jira_items=["운영 스페이스", "JSM 요청"],
        genai=["OCI", "Generative AI"], slack_sub="고객사별 채널",
        links=["JSM 조회", "등록·조회", "AI 호출", "알림 전송"],
    ),
    "en": dict(
        title="OpsFlow architecture",
        team="Team browser", team_sub="Customer requests", inputs=["Mail file", "JSM request", "Messenger text", "Call notes"],
        gateway=["API", "Gateway"], gateway_sub=["Company", "IPs only"],
        operator="Operator PC", operator_sub="n8n editor, server", bastion="Bastion", bastion_sub="SSH access",
        vm="Private OCI VM", vm_sub="Docker Compose",
        frontend_items=["Sign-in", "Intake web", "Settings", "Guides"],
        backend_sub="Roles, settings, JSM lookup",
        n8n_sub="8 workflows",
        flows=[("Intake", "AI draft, mail check, submit, attach"),
               ("Similar issues", "Finds past cases and fixes"),
               ("Follow-up alerts", "Business days 09:00 and 14:00")],
        db_sub="Shared by backend and n8n",
        jira_items=["Operations space", "JSM requests"],
        genai=["OCI", "Generative AI"], slack_sub="Channel per customer",
        links=["JSM read", "Create, read", "AI calls", "Alerts"],
    ),
}


class Face:
    def __init__(self, weight):
        self.font = instantiateVariableFont(TTFont(FONT), {"wght": weight})
        self.cmap = self.font.getBestCmap()
        self.glyphs = self.font.getGlyphSet()
        self.upm = self.font["head"].unitsPerEm

    def width(self, s, size):
        return sum(self.glyphs[self.cmap[ord(c)]].width for c in s) * size / self.upm

    def path(self, s, x, y, size):
        k = size / self.upm
        pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        for c in s:
            g = self.glyphs[self.cmap[ord(c)]]
            g.draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
            x += g.width * k
        return pen.getCommands()


REGULAR, BOLD = Face(500), Face(700)


def draw(t, c):
    out = []

    def box(x, y, w, h, fill, stroke, r=10, dash=False):
        extra = ' stroke-dasharray="5 4"' if dash else ""
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{extra}/>')

    def text(s, x, y, size=15, bold=False, color=None, anchor="start", limit=None):
        face = BOLD if bold else REGULAR
        w = face.width(s, size)
        if limit and w > limit:
            raise SystemExit(f"글자가 상자를 넘습니다: {s!r} ({w:.0f} > {limit})")
        x -= {"start": 0, "middle": w / 2, "end": w}[anchor]
        out.append(f'<path fill="{color or c["text"]}" d="{face.path(s, x, y, size)}"/>')

    def arrow(x1, x2, y, label=None, dash=False, label_x=None):
        extra = ' stroke-dasharray="5 4"' if dash else ""
        out.append(f'<path d="M{x1} {y}H{x2 - 8}" fill="none" stroke="{c["line"]}" stroke-width="2"{extra}/>')
        out.append(f'<path d="M{x2 - 1} {y}l-10 -5.5v11z" fill="{c["line"]}"/>')
        if label:
            text(label, label_x or (x1 + x2) / 2, y - 10, 14, color=c["sub"], anchor="middle", limit=92)

    def card(x, y, w, h, name, sub, app=False):
        box(x, y, w, h, c["app"] if app else c["card"], c["app_border"] if app else c["border"])
        text(name, x + 16, y + h / 2 - 5, 17, bold=True, limit=w - 24)
        text(sub, x + 16, y + h / 2 + 18, 14.5, color=c["sub"], limit=w - 24)

    def center(lines, x, y, size, step, **kw):
        for i, s in enumerate(lines):
            text(s, x, y + i * step, size, anchor="middle", **kw)

    # 사람: 요청을 올리는 팀원, 운영자
    box(16, 76, 184, 392, c["card"], c["border"])
    text(t["team"], 108, 116, 18, bold=True, anchor="middle", limit=168)
    text(t["team_sub"], 108, 141, 14.5, color=c["sub"], anchor="middle", limit=168)
    for i, s in enumerate(t["inputs"]):
        y = 170 + i * 68
        out.append(f'<rect x="36" y="{y}" width="144" height="52" rx="8" fill="{c["chip"]}"/>')
        text(s, 108, y + 32, 16, anchor="middle", limit=132)
    card(16, 492, 184, 72, t["operator"], t["operator_sub"])

    # 들어오는 길
    box(248, 206, 124, 132, c["card"], c["border"])
    center(t["gateway"], 310, 242, 17, 22, bold=True)
    center(t["gateway_sub"], 310, 294, 14.5, 20, color=c["sub"])
    card(248, 492, 124, 72, t["bastion"], t["bastion_sub"])

    # 사설 VM
    box(420, 16, 484, 572, c["panel"], c["border"], r=14)
    text(t["vm"], 440, 50, 18, bold=True)
    text(t["vm_sub"], 884, 50, 14.5, color=c["sub"], anchor="end")

    box(440, 76, 124, 392, c["app"], c["app_border"])
    text("frontend", 502, 116, 17, bold=True, anchor="middle")
    text("nginx", 502, 139, 14.5, color=c["sub"], anchor="middle")
    for i, s in enumerate(t["frontend_items"]):
        text(s, 502, 210 + i * 62, 16, anchor="middle", limit=112)

    card(604, 76, 280, 72, "backend", t["backend_sub"], app=True)

    box(604, 172, 280, 296, c["group"], c["app_border"], dash=True)
    text("n8n", 620, 199, 17, bold=True)
    text(t["n8n_sub"], 868, 199, 14.5, color=c["sub"], anchor="end")
    for i, (name, sub) in enumerate(t["flows"]):
        card(614, 214 + i * 82, 260, 72, name, sub, app=True)

    card(440, 492, 444, 72, "PostgreSQL", t["db_sub"], app=True)

    # 바깥 서비스
    box(1008, 76, 200, 210, c["card"], c["border"])
    text("Jira Cloud", 1108, 158, 19, bold=True, anchor="middle")
    center(t["jira_items"], 1108, 190, 15, 24, color=c["sub"], limit=184)
    box(1008, 296, 200, 72, c["card"], c["border"])
    center(t["genai"], 1108, 327, 17, 23, bold=True)
    box(1008, 378, 200, 72, c["card"], c["border"])
    text("Slack", 1108, 409, 17, bold=True, anchor="middle")
    text(t["slack_sub"], 1108, 432, 14.5, color=c["sub"], anchor="middle", limit=184)

    # 호출 방향
    arrow(200, 248, 272)
    arrow(372, 440, 272)
    arrow(564, 604, 112)
    arrow(564, 614, 250)
    arrow(884, 1008, 112, t["links"][0], label_x=956)
    arrow(884, 1008, 250, t["links"][1], label_x=956)
    arrow(884, 1008, 332, t["links"][2], label_x=956)
    arrow(874, 1008, 414, t["links"][3], label_x=956)
    arrow(200, 248, 528, dash=True)
    arrow(372, 420, 528, dash=True)

    body = "\n".join(out)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img">\n'
            f'<title>{t["title"]}</title>\n{body}\n</svg>\n')


for lang, t in TEXT.items():
    for theme, c in THEMES.items():
        path = OUT / f"architecture-{lang}-{theme}.svg"
        path.write_text(draw(t, c), encoding="utf-8")
        print(path.relative_to(ROOT), f"{path.stat().st_size // 1024} KB")
