// Code - 수정 요청 확인 (opsflow-admin-api, Phase 5F.4)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 연결 수정 요청 수신 → Postgres - 수정 요청자 조회 → (이 노드) → If - 수정 허용
// 하는 일: 회원·역할 확인(관리자·운영자만 수정), 입력 검사, 그리고
//   save·disconnect: Postgres - 연결 쓰기가 실행할 SQL(변경과 admin_audit 기록을 한 문장에서)
//   test: Slack - 테스트 메시지가 보낼 채널과 문구
// 입력 값은 SQL 문자열에 직접 넣지 않고 달러 인용 JSON 하나로 넘긴다.
const hook = $("Webhook - 연결 수정 요청 수신").first().json;
const headers = hook.headers ?? {};
const body = hook.body && typeof hook.body === "object" ? hook.body : {};
const row = $input.first().json ?? {};

const raw = typeof headers["x-opsflow-user"] === "string" ? headers["x-opsflow-user"].trim() : "";
const login = /^[A-Za-z0-9._@-]{2,64}$/.test(raw) ? raw : "";
const m = row.member ?? null;
const deny = (code, reason, extra = {}) => [{ json: { allowed: false, status_code: code, body: { status: code === 403 ? "forbidden" : "invalid", reason, ...extra } } }];

if (!login) return deny(403, "no_login");
if (!m || m.login !== login || !["admin", "operator", "engineer", "viewer"].includes(m.role)) return deny(403, "not_registered", { login });
if (m.enabled !== true) return deny(403, "disabled", { login });
if (!["admin", "operator"].includes(m.role)) return deny(403, "read_only", { login });

const str = v => (typeof v === "string" ? v.trim() : "");
const action = str(body.action);
if (!["save", "disconnect", "test"].includes(action)) return deny(400, "bad_action");

const errors = {};
const optionId = str(body.option_id);
if (!/^\d{1,18}$/.test(optionId)) errors.option_id = "고객사 선택지 ID가 올바르지 않습니다.";
const name = str(body.customer_name).replace(/[\u0000-\u001f\u007f]/g, "");
const channel = str(body.channel_id);
const owner = str(body.owner);
const backup = str(body.backup);
const enabled = body.enabled !== false;
const reason = str(body.reason).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200);
const route = row.route ?? null;

if (action !== "disconnect") {
  if (!name || name.length > 100) errors.customer_name = "고객사 이름은 1~100자입니다.";
  if (!/^[CG][A-Z0-9]{8,}$/.test(channel)) errors.channel_id = "채널 ID는 C로 시작하는 대문자·숫자입니다(채널 이름이 아님).";
  if (owner && !/^[UW][A-Z0-9]{8,}$/.test(owner)) errors.owner = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
  if (backup && !/^[UW][A-Z0-9]{8,}$/.test(backup)) errors.backup = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
  if (owner && backup && owner === backup) errors.backup = "정 담당과 다른 사람이어야 합니다.";
  if (!owner && backup) errors.owner = "부 담당만 두지 말고 정 담당부터 넣으세요.";
  // AD-05: 이미 연결된 고객사의 채널을 바꿀 때는 사유가 필요하다.
  if (action === "save" && route && route.channel_id !== channel && !reason) errors.reason = "채널을 바꾸는 이유를 적어 주세요.";
} else {
  if (!route) errors.option_id = "연결되지 않은 고객사입니다.";
  if (!reason) errors.reason = "연결을 해제하는 이유를 적어 주세요.";
}
if (Object.keys(errors).length) return deny(400, "invalid_input", { errors });

const target = `${action === "disconnect" ? route.customer_name : name} (${optionId})`;

if (action === "test") {
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const who = id => (id ? `<@${id}>` : "없음");
  const text = [
    `[OpsFlow 설정 확인] 이 채널로 *${esc(name)}* 알림이 옵니다.`,
    `정 담당: ${who(owner)} · 부 담당: ${who(backup)}`,
    `설정 화면에서 ${esc(login)} 님이 보낸 테스트 메시지입니다. 이름이 맞는지 확인하세요.`,
  ].join("\n");
  return [{ json: { allowed: true, action, login, option_id: optionId, target, test: { channel_id: channel, owner, backup, text } } }];
}

const p = { actor: login, option_id: optionId, customer_name: name, channel_id: channel, enabled, owner, backup, reason, target };
const json = JSON.stringify(p);
const TAG = "$opsflow$";
if (json.includes(TAG)) return deny(400, "invalid_input", { errors: { reason: "쓸 수 없는 문자가 들어 있습니다." } });
const P = `p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j)`;

let sql;
if (action === "save") {
  sql = `WITH ${P},
prev AS (SELECT to_jsonb(r) - 'updated_at' AS j FROM alert_route r, p WHERE r.customer_option_id = p.j->>'option_id'),
up AS (
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, enabled, owner_slack_user, backup_slack_user)
  SELECT j->>'option_id', j->>'customer_name', j->>'channel_id', (j->>'enabled')::boolean, NULLIF(j->>'owner', ''), NULLIF(j->>'backup', '') FROM p
  ON CONFLICT (customer_option_id) DO UPDATE SET
    customer_name = EXCLUDED.customer_name, channel_id = EXCLUDED.channel_id, enabled = EXCLUDED.enabled,
    owner_slack_user = EXCLUDED.owner_slack_user, backup_slack_user = EXCLUDED.backup_slack_user, updated_at = now()
  RETURNING to_jsonb(alert_route) - 'updated_at' AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', CASE WHEN EXISTS (SELECT 1 FROM prev) THEN 'route.update' ELSE 'route.create' END,
         p.j->>'target', (SELECT j FROM prev), (SELECT j FROM up), p.j->>'reason'
  FROM p RETURNING id)
SELECT 'saved' AS result, (SELECT j FROM up) AS route, (SELECT id FROM au) AS audit_id, NULL::text AS slack_error;`;
} else {
  sql = `WITH ${P},
del AS (DELETE FROM alert_route r USING p WHERE r.customer_option_id = p.j->>'option_id' RETURNING to_jsonb(r) - 'updated_at' AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', 'route.delete', p.j->>'target', (SELECT j FROM del), NULL, p.j->>'reason'
  FROM p WHERE EXISTS (SELECT 1 FROM del) RETURNING id)
SELECT CASE WHEN EXISTS (SELECT 1 FROM del) THEN 'deleted' ELSE 'not_found' END AS result,
       NULL::jsonb AS route, (SELECT id FROM au) AS audit_id, NULL::text AS slack_error;`;
}
return [{ json: { allowed: true, action, login, option_id: optionId, target, sql } }];
