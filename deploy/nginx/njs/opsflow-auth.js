// OpsFlow 로그인(Phase 3, 3.1–3.3): 로그인 페이지(/login/)가 보낸 ID·비밀번호를 사용자 파일과 비교하고,
// 서명한 세션 쿠키를 준다. 접수 웹·설정 화면·API는 이 쿠키가 맞을 때만 열린다.
//
// 사용자 파일 /etc/nginx/opsflow/users (Git에 올리지 않음): 한 줄에 한 계정
//   <로그인 ID>:pbkdf2_sha256$<반복 횟수>$<salt base64>$<해시 base64>
//   deploy/nginx/opsflow-passwd.py로 만들고 바꾼다. 비밀번호 원문은 어디에도 저장하지 않는다.
// 서명 키: 환경 변수 OPSFLOW_SESSION_SECRET (32자 이상, .env에만 보관)
// 쿠키: <로그인 ID base64url>.<만료 시각(초)>.<HMAC-SHA256>. HttpOnly, SameSite=Strict, 12시간.
//   서명에는 그 계정의 비밀번호 해시도 넣는다. 그래서 비밀번호를 바꾸거나 계정을 지우면 기존 로그인은 바로 풀린다.
import fs from 'fs';
import cr from 'crypto';

const USERS = '/etc/nginx/opsflow/users';
const COOKIE = 'opsflow_session';
const MAX_AGE = 12 * 3600;
const LOGIN_RE = /^[A-Za-z0-9._@-]{2,64}$/;
// 없는 ID로 로그인할 때도 같은 시간이 걸리게 하려고 비교하는 가짜 해시(비밀 아님).
const DUMMY = 'pbkdf2_sha256$600000$T3BzRmxvd0R1bW15U2FsdDAw$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

function secret() {
    const s = process.env.OPSFLOW_SESSION_SECRET || '';
    return s.length >= 32 ? s : '';
}

function readUsers() {
    let text;
    try {
        text = fs.readFileSync(USERS, 'utf8');
    } catch (e) {
        return null;
    }
    const users = {};
    text.split('\n').forEach((raw) => {
        const line = raw.trim();
        if (!line || line[0] === '#') return;
        const i = line.indexOf(':');
        if (i < 1) return;
        users[line.slice(0, i)] = line.slice(i + 1);
    });
    return users;
}

function same(a, b) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}

function sign(login, exp, stored) {
    return cr.createHmac('sha256', secret()).update(`${login}|${exp}|${stored}`).digest('base64url');
}

async function verify(password, stored) {
    const p = stored.split('$');
    if (p.length !== 4 || p[0] !== 'pbkdf2_sha256') return false;
    const iterations = Number(p[1]);
    if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 5000000) return false;
    const salt = Buffer.from(p[2], 'base64');
    if (salt.length < 16) return false;
    const key = await crypto.subtle.importKey('raw', Buffer.from(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
    return same(Buffer.from(bits).toString('base64'), p[3]);
}

// js_set $opsflow_user: 쿠키가 맞으면 로그인 ID, 아니면 빈 문자열.
function user(r) {
    const raw = r.variables.cookie_opsflow_session || '';
    const parts = raw.split('.');
    if (parts.length !== 3 || !secret()) return '';
    let login;
    try {
        login = Buffer.from(parts[0], 'base64url').toString();
    } catch (e) {
        return '';
    }
    const exp = Number(parts[1]);
    if (!LOGIN_RE.test(login) || !Number.isInteger(exp) || exp < Date.now() / 1000) return '';
    const users = readUsers();
    if (!users || !users[login]) return '';
    return same(parts[2], sign(login, exp, users[login])) ? login : '';
}

function reply(r, code, body, cookie) {
    r.headersOut['Content-Type'] = 'application/json; charset=utf-8';
    r.headersOut['Cache-Control'] = 'no-store';
    if (cookie) r.headersOut['Set-Cookie'] = cookie;
    r.return(code, JSON.stringify(body));
}

// POST /auth/login {"login": "...", "password": "..."}
async function login(r) {
    if (!secret()) {
        r.error('OpsFlow login: OPSFLOW_SESSION_SECRET is missing or shorter than 32 characters');
        return reply(r, 500, { status: 'not_configured' });
    }
    let body;
    try {
        body = JSON.parse(r.requestText || '');
    } catch (e) {
        return reply(r, 400, { status: 'invalid' });
    }
    const id = body && typeof body.login === 'string' ? body.login.trim() : '';
    const password = body && typeof body.password === 'string' ? body.password : '';
    if (!LOGIN_RE.test(id) || !password || password.length > 256) return reply(r, 401, { status: 'denied' });
    const users = readUsers();
    if (!users) {
        r.error(`OpsFlow login: cannot read ${USERS}`);
        return reply(r, 500, { status: 'not_configured' });
    }
    const stored = users[id];
    const ok = stored ? await verify(password, stored) : (await verify(password, DUMMY)) && false;
    if (!ok) {
        r.warn('OpsFlow login: wrong login or password');
        return reply(r, 401, { status: 'denied' });
    }
    const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
    const value = `${Buffer.from(id).toString('base64url')}.${exp}.${sign(id, exp, stored)}`;
    // HTTPS가 API Gateway에서 끝나면 nginx는 http로 받는다. 운영은 OPSFLOW_COOKIE_SECURE=on으로 Secure를 붙인다.
    const secure = r.variables.scheme === 'https' || r.variables.opsflow_cookie_secure === 'on' ? '; Secure' : '';
    return reply(r, 200, { status: 'ok' }, `${COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Strict${secure}`);
}

// POST /auth/logout: 쿠키를 지운다.
function logout(r) {
    reply(r, 200, { status: 'ok' }, `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`);
}

export default { user, login, logout };
