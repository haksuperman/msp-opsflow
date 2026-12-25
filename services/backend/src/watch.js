// 조용한 실패 감시(Phase 6, 6.4). n8n과 따로 돌아서 n8n이 멈춰도 알 수 있다.
// 영업일(월~금, 휴무일 제외)에 정해진 시각까지
//   - 아침 브리핑(09:00) 실행 기록이 없거나 보내지 못한 고객사가 있으면
//   - 업무 중 확인(14:00) 실행 기록이 없거나 보내지 못한 고객사가 있으면
// 운영 Slack 채널에 한 번 알린다. 스위치가 꺼져 있으면 기대하지 않는다.
"use strict";

const H = 3600 * 1000;
const KINDS = {
  briefing: { label: "아침 브리핑", at: "09:00", workflow: "opsflow-followup-alert" },
  check: { label: "업무 중 확인", at: "14:00", workflow: "opsflow-followup-checkpoint" },
};

const kstDay = d => new Date(d.getTime() + 9 * H).toISOString().slice(0, 10);
const kstTime = d => new Date(d.getTime() + 9 * H).toISOString().slice(11, 16);
const weekday = day => "일월화수목금토"[new Date(`${day}T00:00:00Z`).getUTCDay()];

// alert_run 한 줄이 어느 종류인지. 업무 중 확인은 detail에 kind·replies·skip_reason을 남긴다.
function runKind(detail) {
  const d = detail && typeof detail === "object" ? detail : {};
  return d.kind === "checkpoint" || "replies" in d || "skip_reason" in d ? "check" : "briefing";
}

function parseAt(v, dflt) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : dflt;
}

// 순수 함수: 지금 보낼 알림 목록. state = { settings, holidays: [날짜], runs: [{ started_at, failed, detail }], sent: [kind] }
function plan(now, state, deadlines) {
  const day = kstDay(now);
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (wd === 0 || wd === 6 || (state.holidays || []).map(String).includes(day)) return [];
  const s = state.settings || {};
  const expect = { briefing: s.enabled === true, check: s.enabled === true && s.check_enabled === true };
  const sent = new Set(state.sent || []);
  const out = [];
  for (const kind of ["briefing", "check"]) {
    if (!expect[kind] || sent.has(kind)) continue;
    if (kstTime(now) < deadlines[kind]) continue;
    const runs = (state.runs || []).filter(r => kstDay(new Date(r.started_at)) === day && runKind(r.detail) === kind);
    if (!runs.length) {
      out.push({ day, kind, reason: "missing", detail: { deadline: deadlines[kind] } });
      continue;
    }
    const last = runs.reduce((a, b) => (new Date(a.started_at) > new Date(b.started_at) ? a : b));
    if (Number(last.failed) > 0) {
      const failed = (Array.isArray(last.detail?.failed) ? last.detail.failed : [])
        .map(f => ({ customer: String(f?.customer ?? "고객사 미지정").slice(0, 60), error: String(f?.error ?? "").slice(0, 80) }))
        .slice(0, 10);
      out.push({ day, kind, reason: "failed", detail: { run_id: last.run_id, failed_count: Number(last.failed), failed } });
    }
  }
  return out;
}

// Slack 메시지 문구. 값은 고객사 이름과 Slack 오류 코드만 담는다.
function message(a) {
  const k = KINDS[a.kind];
  const head = `[OpsFlow 운영 알림] ${a.day}(${weekday(a.day)}) ${k.label}(${k.at})`;
  if (a.reason === "missing") {
    return `${head} 실행 기록이 ${a.detail.deadline}까지 없습니다.\n`
      + `확인: VM에서 \`sudo docker compose ps\`로 n8n이 Up인지, n8n에서 \`${k.workflow}\`가 Publish되어 있고 Executions에 오류가 없는지 봅니다.`;
  }
  const lines = a.detail.failed.map(f => `• ${f.customer}${f.error ? ` (${f.error})` : ""}`).join("\n");
  return `${head}에서 ${a.detail.failed_count}개 고객사에 보내지 못했습니다.\n${lines}\n`
    + "확인: not_in_channel이면 그 채널에서 `/invite @OpsFlow`, 그 밖에는 관리자 가이드의 「테스트 메시지가 실패할 때」를 봅니다.";
}

const STATE_SQL = `
SELECT (SELECT to_jsonb(s) FROM (SELECT enabled, check_enabled FROM alert_setting LIMIT 1) s) AS settings,
       COALESCE((SELECT jsonb_agg(holiday::text) FROM alert_holiday WHERE holiday = $1::date), '[]'::jsonb) AS holidays,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('run_id', run_id, 'started_at', started_at, 'failed', failed, 'detail', detail))
                   FROM alert_run WHERE started_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Seoul')), '[]'::jsonb) AS runs,
       COALESCE((SELECT jsonb_agg(kind) FROM ops_watch_alert WHERE day = $1::date), '[]'::jsonb) AS sent`;

// 한 번 확인한다. post(channel, text)는 Slack 오류 코드(성공이면 "")를 돌려준다.
async function runOnce(pool, now, post, cfg) {
  const day = kstDay(now);
  const { rows: [st] } = await pool.query(STATE_SQL, [day]);
  const alerts = plan(now, st, cfg.deadlines);
  const results = [];
  for (const a of alerts) {
    const claim = await pool.query(
      "INSERT INTO ops_watch_alert (day, kind, reason, detail) VALUES ($1::date, $2, $3, $4::jsonb) ON CONFLICT DO NOTHING RETURNING kind",
      [a.day, a.kind, a.reason, JSON.stringify(a.detail)]);
    if (!claim.rowCount) continue; // 다른 프로세스가 이미 보냄
    const error = await post(cfg.channel, message(a));
    if (error) {
      // 보내지 못했으면 차지를 풀어 다음 확인 때 다시 보낸다.
      await pool.query("DELETE FROM ops_watch_alert WHERE day = $1::date AND kind = $2", [a.day, a.kind]);
      console.error(`watch ${a.kind} ${a.reason}: slack ${error}`);
    } else {
      console.log(`watch ${a.kind} ${a.reason}: sent`);
    }
    results.push({ kind: a.kind, reason: a.reason, error });
  }
  return results;
}

function config(env) {
  const channel = String(env.OPSFLOW_OPS_CHANNEL_ID || "").trim();
  return {
    channel,
    enabled: /^[CG][A-Z0-9]{8,}$/.test(channel),
    intervalMs: Math.max(60000, Number(env.OPSFLOW_WATCH_INTERVAL_MS) || 5 * 60000),
    deadlines: { briefing: parseAt(env.OPSFLOW_WATCH_BRIEFING_AT, "09:30"), check: parseAt(env.OPSFLOW_WATCH_CHECK_AT, "14:30") },
  };
}

module.exports = { KINDS, kstDay, runKind, plan, message, runOnce, config, STATE_SQL };
