// knitup 서버 멈춤 경보 — Cloudflare 에서 매분 도는 작은 프로그램(AI 없음, 2027-01-02 대표)
// 앱 서버(데이터베이스까지)에 아주 가벼운 읽기 하나를 보내, 2번 이어서 실패하면 텔레그램으로 한 번, 살아나면 한 번 더 알린다.
// 상태는 D1(작은 저장소) 표 state 한 줄. 시험: state.test=1 로 바꾸면 일부러 틀린 주소를 보고 '[시험]' 을 붙여 알린다(서버는 건드리지 않음).
const FAILS_TO_ALERT = 2, TIMEOUT_MS = 10000;

const kst = ms => new Date(ms + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
const mins = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간 ${m % 60}분`; };

// 데이터베이스에서 한 줄이 실제로 와야 '살아 있음'. 실패하면 이유를 돌려준다
async function check(env, test) {
  const url = env.CHECK_URL.replace('app_config', test ? 'no_such_table_uptime_test' : 'app_config');
  try {
    const r = await fetch(url, { headers: { apikey: env.PUBLIC_KEY, 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.status !== 200) { await r.body?.cancel(); return `응답 ${r.status}`; }
    const j = await r.json();
    return Array.isArray(j) && j.length ? null : '빈 응답';
  } catch (e) { return e?.name === 'TimeoutError' ? `${TIMEOUT_MS / 1000}초 동안 응답 없음` : '연결 안 됨'; }
}

async function tell(env, text) {
  try {
    const r = await fetch(`${env.TG_API || 'https://api.telegram.org'}/bot${env.TG_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TG_CHAT_ID, text }), signal: AbortSignal.timeout(TIMEOUT_MS) });
    await r.body?.cancel();
    if (!r.ok) console.error('telegram', r.status);   // 토큰·대화 번호는 기록에 적지 않는다
    return r.ok;
  } catch (e) { console.error('telegram', e?.name); return false; }
}

async function load(env) {
  const q = () => env.DB.prepare('select * from state where id = 1').first();
  try { const s = await q(); if (s) return s; } catch (e) { if (!/no such table/i.test(String(e))) throw e; }
  await env.DB.batch([
    env.DB.prepare('create table if not exists state (id integer primary key, fails integer not null default 0, since integer, alerted integer not null default 0, hello integer not null default 0, test integer not null default 0, last_at integer, last_err text)'),
    env.DB.prepare('insert or ignore into state (id) values (1)')]);
  return q();
}

export async function tick(env, now = Date.now()) {
  const s = await load(env);
  const err = await check(env, s.test), tag = s.test || s.alerted === 2 ? '[시험] ' : '';
  let { fails, since, alerted, hello } = s;
  if (err) {
    fails++; since ??= now;
    if (fails >= FAILS_TO_ALERT && !alerted && await tell(env, `${tag}🔴 knitup 서버가 응답하지 않아요\n\n${kst(since)}부터 ${fails}번 이어서 실패했어요(${err}).\n살아나면 다시 알려 드릴게요.`)) alerted = s.test ? 2 : 1;   // 보내지 못했으면 다음 분에 다시
  } else {
    if (alerted) { if (await tell(env, `${tag}🟢 knitup 서버가 다시 살아났어요\n\n${kst(now)} · 약 ${mins(now - since)} 동안 멈춰 있었어요.`)) { alerted = 0; since = null; } }
    else since = null;
    fails = 0;
    if (!hello && await tell(env, '🟢 knitup 서버 멈춤 경보를 켰어요\n\n이제 매분 확인하고, 2번 이어서 응답이 없으면 여기로 알려 드릴게요.')) hello = 1;
  }
  await env.DB.prepare('update state set fails = ?, since = ?, alerted = ?, hello = ?, last_at = ?, last_err = ? where id = 1').bind(fails, since, alerted, hello, now, err).run();
  return { err, fails, alerted };
}

export default { async scheduled(_event, env) { await tick(env); } };
