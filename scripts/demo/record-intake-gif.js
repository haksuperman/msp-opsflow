// README용 접수 흐름 GIF(docs/images/intake-flow.gif)를 다시 만드는 스크립트.
// 접수 웹을 미리보기 모드(?mock=1, 가상 응답만 사용)로 띄우고 가상 메일(fixtures/mail/first-mail.synthetic.eml)을
// 올려 초안 → 검토 → 등록까지 화면을 찍은 뒤 ffmpeg로 GIF를 만든다. 운영 서버·Jira·n8n에는 접속하지 않는다.
// 필요: Node.js, Playwright(Chromium), ffmpeg. 실행: 저장소 루트에서 `node scripts/demo/record-intake-gif.js`
// Records the README intake-flow GIF from the intake page in preview mode (synthetic responses only).
"use strict";
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const WEB = path.join(ROOT, 'web');
const MAIL = path.join(ROOT, 'fixtures', 'mail', 'first-mail.synthetic.eml');
const OUT = path.join(ROOT, 'docs', 'images', 'intake-flow.gif');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'opsflow-gif-'));
const W = 1280, H = 860;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };

// nginx(frontend)처럼 /login/·/admin/·/help/는 각 폴더, 나머지는 web/intake에서 준다.
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = /^\/(login|admin|help)\//.test(p) ? path.join(WEB, p) : path.join(WEB, 'intake', p);
    if (!file.startsWith(WEB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto(`${base}/?mock=1`); await p.waitForTimeout(800);
  await p.addStyleTag({ content: `#demo-cursor{position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;pointer-events:none;transition:none}
    #demo-cursor.click::after{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;background:rgba(15,118,110,.35)}
    #demo-cap{position:fixed;z-index:99998;left:0;right:0;bottom:0;height:60px;display:flex;align-items:center;justify-content:center;background:#111827;color:#fff;font:600 20px/1 "Pretendard Variable",sans-serif;letter-spacing:-.01em;border-top:1px solid #0f766e}
    body{padding-bottom:60px} .submit-bar{bottom:60px !important}` });
  await p.evaluate(() => {
    const c = document.createElement('div'); c.id = 'demo-cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.5 1 3.8 7-2.8 1.4-3.8-7L4 20z" fill="#111" stroke="#fff" stroke-width="1.5"/></svg>';
    document.body.appendChild(c);
    const t = document.createElement('div'); t.id = 'demo-cap'; document.body.appendChild(t);
  });
  let n = 0; const list = [];
  let cur = { x: 900, y: 600 };
  const snap = async (ms) => { const f = path.join(WORK, `${String(n++).padStart(4, '0')}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 92 }); list.push([f, ms, caption]); };
  let caption = ''; const cap = async (txt) => { caption = txt; await p.evaluate(t => { document.getElementById('demo-cap').textContent = t; }, txt); };
  const setCur = async (x, y, click = false) => p.evaluate(([x, y, c]) => { const e = document.getElementById('demo-cursor'); e.style.transform = `translate(${x}px,${y}px)`; e.classList.toggle('click', c); }, [x, y, click]);
  const moveTo = async (sel, steps = 8) => {
    const r = await p.locator(sel).first().boundingBox();
    const tx = r.x + r.width / 2, ty = r.y + r.height / 2;
    for (let i = 1; i <= steps; i++) { const k = i / steps, e = 1 - Math.pow(1 - k, 3);
      await setCur(cur.x + (tx - cur.x) * e, cur.y + (ty - cur.y) * e); await snap(40); }
    cur = { x: tx, y: ty };
  };
  const clickFx = async () => { await setCur(cur.x, cur.y, true); await snap(160); await setCur(cur.x, cur.y, false); };
  const scrollTo = async (y, steps = 10) => {
    const y0 = await p.evaluate(() => scrollY);
    for (let i = 1; i <= steps; i++) { const k = i / steps, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      await p.evaluate(v => scrollTo(0, v), y0 + (y - y0) * e); await snap(40); }
  };
  const scrollIntoCenter = async (sel) => { const y = await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return Math.max(0, scrollY + r.top + r.height / 2 - (innerHeight - 60) / 2); }, sel); await scrollTo(y); };

  // 1. 시작 화면
  await cap('① 고객 메일(.eml)을 그대로 올립니다'); await setCur(cur.x, cur.y); await snap(1600);
  await moveTo('#dropzone', 10); await clickFx();
  await p.setInputFiles('#mail-file', MAIL);
  await snap(300);
  await p.waitForSelector('#mail-verdict:not([hidden])'); await p.waitForTimeout(300);
  await cap('② 브라우저에서 메일을 읽고, 이미 등록된 메일인지 확인합니다'); await snap(1200);
  await scrollIntoCenter('#mail-verdict'); await snap(2200);
  // 2. 초안 만들기
  await moveTo('#btn-draft'); await clickFx(); await p.click('#btn-draft');
  await cap('③ AI가 Jira 이슈 초안을 만듭니다'); await snap(500); await snap(600);
  await p.waitForSelector('#view-review:not([hidden])'); await p.waitForTimeout(300);
  await p.evaluate(() => scrollTo(0, 0));
  await cap('④ 원문과 나란히 보며 사람이 검토합니다'); await snap(2200);
  // 요약 항목 고치기
  await scrollIntoCenter('#bullets'); await snap(500);
  const ta = p.locator('#bullets textarea').first();
  await moveTo('#bullets li:first-child textarea'); await clickFx();
  await cap('⑤ 틀린 부분은 직접 고칩니다 (오후 → 오전 10시)');
  await ta.click(); await ta.fill(''); const txt = '테스트 VM 접속이 오전 10시부터 느려짐';
  for (let i = 1; i <= txt.length; i += 2) { await ta.fill(txt.slice(0, i)); await snap(60); }
  await ta.fill(txt); await snap(1400);
  // 발생 경로, 담당자
  await scrollIntoCenter('#f-origin'); 
  await cap('⑥ 발생 경로와 담당자를 고릅니다');
  await moveTo('#f-origin'); await clickFx(); await p.selectOption('#f-origin', { label: '고객 요청' }); await snap(700);
  await moveTo('#f-assignee'); await clickFx(); await p.selectOption('#f-assignee', 'mock-1'); await snap(1300);
  // 등록
  await moveTo('#btn-submit'); await clickFx();
  await cap('⑦ 확인한 내용 그대로 Jira에 등록합니다');
  await p.click('#btn-submit'); await snap(400); await snap(400);
  await p.waitForSelector('#view-result:not([hidden])'); await p.evaluate(() => scrollTo(0, 0)); cur = { x: 1150, y: 700 }; await setCur(cur.x, cur.y); await snap(500);
  await cap('⑧ 이슈 키를 받고, 메일 첨부를 그 이슈에 올립니다');
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(300); await snap(300); }
  await snap(1800);
  await cap('⑨ 첨부까지 끝나면 팀이 Jira에서 이어받습니다');
  await scrollIntoCenter('#result-attach'); await snap(3200);
  await b.close(); server.close();
  // 장면마다 머무는 시간을 ffmpeg concat 목록으로 넘긴다.
  const listFile = path.join(WORK, 'list.txt');
  fs.writeFileSync(listFile, list.map(([f, ms]) => `file '${f}'\nduration ${(ms / 1000).toFixed(3)}`).join('\n') + `\nfile '${list[list.length - 1][0]}'\n`);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf',
    'fps=25,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
    '-loop', '0', OUT], { stdio: 'inherit' });
  fs.rmSync(WORK, { recursive: true, force: true });
  console.log(`${path.relative(ROOT, OUT)}: ${n} frames, ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB`);
})();
