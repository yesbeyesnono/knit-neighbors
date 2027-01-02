// CI 안에서만 뜨는 빈 시험용 서버에 knitup 서버 구조를 세운다. 운영 서버에는 접속하지 않는다.
//   재료는 모두 이 저장소: supabase/snapshot/(2026-11-19 쯤의 구조) + 그 뒤의 변경(supabase/*.sql · supabase_schema.sql 의 198 절부터 끝까지)
//   → supabase_schema.sql 끝에 새 절을 더하면 다음 실행부터 시험용 서버에도 저절로 들어간다(본문이 없고 'supabase/○○.sql' 이름만 있으면 그 파일을 읽음).
// 밖으로 나가는 길(net.http_post)과 예약 작업(cron)은 적어 두기만 하는 가짜로 바꿔, 알림·메시지가 어디로도 나가지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
export const SNAPSHOT_LAST = 153;   // supabase/snapshot 이 담고 있는 마지막 절. 사본을 새로 뜨면 그 절 번호로 고칠 것
const INLINE_FROM = 198;            // 이 절부터는 supabase_schema.sql 에 본문이 들어 있다

// SQL 을 문장으로 나눈다(따옴표·$태그$·주석을 건너뜀)
export function split(sql) {
  const out = []; let i = 0, a = 0; const n = sql.length;
  while (i < n) {
    const c = sql[i], d = sql[i + 1];
    if (c === '-' && d === '-') { const j = sql.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    if (c === '/' && d === '*') { const j = sql.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    if (c === "'") {
      const esc = /[eE]/.test(sql[i - 1] || '') && !/\w/.test(sql[i - 2] || ' ');
      i++; while (i < n) { if (esc && sql[i] === '\\') { i += 2; continue; } if (sql[i] === "'") { if (sql[i + 1] === "'") { i += 2; continue; } break; } i++; } i++; continue;
    }
    if (c === '"') { i = sql.indexOf('"', i + 1) + 1 || n; continue; }
    if (c === '$' && !/\w/.test(sql[i - 1] || ' ')) { const m = /^\$([A-Za-z_]\w*)?\$/.exec(sql.slice(i, i + 64)); if (m) { const j = sql.indexOf(m[0], i + m[0].length); i = j < 0 ? n : j + m[0].length; continue; } }
    if (c === ';') { out.push(sql.slice(a, i)); a = i + 1; }
    i++;
  }
  out.push(sql.slice(a));
  return out.filter(s => s.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim());
}
const bare = s => s.replace(/^(\s*--[^\n]*\n|\s*\/\*[\s\S]*?\*\/|\s+)+/, '');

// 표·함수 권한 글자(acl)를 grant 문으로
const TAB = { r: 'select', a: 'insert', w: 'update', d: 'delete', D: 'truncate', x: 'references', t: 'trigger' };
function grants(kind, name, acl) {
  if (!acl || acl === 'null' || acl === 'None') return [];
  const out = [`revoke all on ${kind} ${name} from public, anon, authenticated`];
  for (const g of acl.replace(/^\{|\}$/g, '').split(',')) {
    const m = /^(\w*)=([A-Za-z*]*)\//.exec(g.replace(/"/g, '')); if (!m) continue;
    const who = m[1] || 'public'; if (!['public', 'anon', 'authenticated', 'service_role'].includes(who)) continue;
    const p = kind === 'table' ? [...m[2]].map(x => TAB[x]).filter(Boolean) : m[2].includes('X') ? ['execute'] : [];
    if (p.length) out.push(`grant ${p.join(', ')} on ${kind} ${name} to ${who}`);
  }
  return out;
}

export async function buildDb(url, { log = () => { } } = {}) {
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) throw new Error('시험용 서버(127.0.0.1)가 아니면 세우지 않습니다');
  const db = new pg.Client({ connectionString: url }); await db.connect(); db.on('notice', () => { });
  const fails = [];
  const run = async (sql, where) => { try { await db.query(sql); return null; } catch (e) { return { where, msg: e.message, sql: bare(sql).slice(0, 110).replace(/\s+/g, ' ') }; } };
  // 만드는 순서를 모르는 것들: 더 나아가지 않을 때까지 되풀이
  const settle = async (list, where) => { let todo = list; for (; ;) { const left = []; let last = []; for (const s of todo) { const e = await run(s, where); if (e) { left.push(s); last.push(e); } } if (!left.length) return; if (left.length === todo.length) { fails.push(...last); return; } todo = left; } };

  // 전에 세운 것이 있으면 비우고 처음부터(시험용 서버 안에서만)
  if ((await db.query(`select to_regclass('public.profiles') t`)).rows[0].t) {
    await db.query(`drop schema public cascade; drop schema if exists net cascade; drop schema if exists cron cascade; create schema public;
      grant usage on schema public to anon, authenticated, service_role; grant all on schema public to postgres; delete from auth.users;
      do $w$ declare r record; begin for r in select policyname p, tablename t, schemaname s from pg_policies where schemaname in ('storage','realtime') loop execute format('drop policy %I on %I.%I', r.p, r.s, r.t); end loop; end $w$;`);
  }
  await db.query(`set check_function_bodies = off; set search_path = public, extensions;
    create extension if not exists postgis with schema extensions;
    create schema if not exists net; create table if not exists net.sent(id bigserial primary key, url text, body jsonb, at timestamptz default now());
    create table if not exists net._http_response(id bigint, status_code int, content_type text, headers jsonb, content text, timed_out boolean, error_msg text, created timestamptz default now());
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql security definer as $$ insert into net.sent(url, body) values (url, body) returning id $$;
    create or replace function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql security definer as $$ insert into net.sent(url) values (url) returning id $$;
    create schema if not exists cron; create table if not exists cron.job(jobid bigserial primary key, schedule text, command text, nodename text, nodeport int, database text, username text, active boolean default true, jobname text unique);
    create table if not exists cron.job_run_details(jobid bigint, runid bigint, job_pid int, database text, username text, command text, status text, return_message text, start_time timestamptz, end_time timestamptz);
    create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values (job_name, schedule, command) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
    create or replace function cron.unschedule(job_name text) returns boolean language sql as $$ delete from cron.job where jobname = job_name returning true $$;
    create or replace function cron.unschedule(job_id bigint) returns boolean language sql as $$ delete from cron.job where jobid = job_id returning true $$;
    create or replace function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null, username text default null, active boolean default null) returns void language sql as $$ update cron.job j set schedule = coalesce(alter_job.schedule, j.schedule), command = coalesce(alter_job.command, j.command), active = coalesce(alter_job.active, j.active) where j.jobid = job_id $$;
    grant usage on schema net, cron to postgres, service_role, authenticated; grant execute on all functions in schema net to postgres, service_role, authenticated;`);

  // ── 1. 구조 사본 ──
  const misc = JSON.parse(read('supabase/snapshot/misc.json'));
  for (const t of misc.types || []) await run(`create type public.${t.t} as enum (${t.vals.map(v => `'${v}'`).join(',')})`, 'types');
  const tab = read('supabase/snapshot/tables.sql');
  for (const s of new Set([...tab.matchAll(/nextval\('([\w.]+)'/g)].map(m => m[1]))) await run(`create sequence if not exists ${s}`, 'sequences');
  const tabS = split(tab).map(bare), fnText = read('supabase/snapshot/functions.sql'), fnS = split(fnText).map(bare);
  const views = (misc.views || []).map(v => `create view public.${v.v} as ${v.def}`);
  // 사본에는 자동 계산 칸이 'default 계산식'으로 적혀 있다 → 진짜 자동 계산 칸으로
  const gen = s => s.replace(/^(  sort smallint) default (\(\(level.*\)),$/m, '$1 generated always as ($2) stored,').replace(/^(  m_per_100g numeric) default (\s*CASE[\s\S]*?\bEND),$/m, '$1 generated always as ($2) stored,');
  const isCreate = s => /^create table/i.test(s), isFk = s => /FOREIGN KEY/.test(s);
  await settle([...tabS.filter(isCreate).map(gen), ...fnS, ...views], 'snapshot 표·함수');
  // 구조 사본에는 '번호가 저절로 붙는 칸' 표시가 없다 → 기본값 없는 bigint id 에 붙인다
  await run(`do $i$ declare t text; begin for t in select c.table_name from information_schema.columns c join information_schema.tables x using (table_schema, table_name)
    where c.table_schema = 'public' and x.table_type = 'BASE TABLE' and c.column_name = 'id' and c.data_type = 'bigint' and c.column_default is null and c.is_nullable = 'NO' and c.is_identity = 'NO'
    loop execute format('alter table public.%I alter column id add generated by default as identity', t); end loop; end $i$`, '번호 칸');
  await settle(tabS.filter(s => !isCreate(s) && !isFk(s) && !/ TRIGGER DEFERRABLE/.test(s)), 'snapshot 제약');
  await settle(tabS.filter(isFk), 'snapshot 외래 키');
  await settle(split(read('supabase/snapshot/indexes.sql')).map(s => bare(s).replace(/^create (unique )?index /i, (m, u) => `create ${u || ''}index if not exists `)), 'snapshot 색인');
  await settle([...split(read('supabase/snapshot/policies.sql')), ...split(read('supabase/snapshot/triggers.sql')).filter(t => !/ ON storage\./.test(t))].map(bare), 'snapshot 정책·트리거');
  const g = [];
  for (const m of tab.matchAll(/create table (\S+) \(([\s\S]*?)-- acl: (.*)/g)) g.push(...grants('table', m[1], m[3]));
  for (const m of fnText.matchAll(/^-- (\w+)\((.*)\)  acl: (.*)$/gm)) g.push(...grants('function', `public.${m[1]}(${m[2].replace(/ DEFAULT .*?(?=, \w+ |$)/g, '')})`, m[3]));
  for (const c of misc.col_grants || []) g.push(`grant ${c.p} (${c.c}) on public.${c.t} to ${c.g}`);
  g.push('grant usage, select on all sequences in schema public to authenticated, service_role');
  await settle(g, 'snapshot 권한');
  for (const b of misc.buckets || []) await run(`insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values ('${b.id}','${b.id}',${b.public},${b.limit || 'null'},${b.mime ? `array[${b.mime.map(x => `'${x}'`).join(',')}]` : 'null'}) on conflict (id) do nothing`, 'buckets');
  for (const t of ['messages', 'friendships', 'notifications']) await run(`alter publication supabase_realtime add table public.${t}`, 'realtime');
  log(`구조 사본: 못 만든 것 ${fails.length}`);

  // ── 2. 기법 사전(공개 자료) ──
  const schema = read('supabase_schema.sql');
  for (const s of split(schema).map(bare)) if (/^insert into public\.techniques/i.test(s)) { const e = await run(s, '기법'); if (e) fails.push(e); }

  // ── 3. 사본 뒤의 변경 ──
  const parts = schema.split(/^(?=-- (?:=+ )?\d{1,3}\. )/m).map(t => ({ no: +(/^-- (?:=+ )?(\d+)\./.exec(t) || [])[1] || 0, t }));
  const late = [];
  for (const p of parts.slice(parts.findIndex(x => x.no === SNAPSHOT_LAST) + 1)) {
    const inline = split(p.t).length > 0;
    const files = [...new Set([...p.t.matchAll(/supabase\/(\w+\.sql)/g)].map(m => m[1]))].filter(f => !/rollback/.test(f) && fs.existsSync(path.join(ROOT, 'supabase', f)));
    if (p.no < INLINE_FROM || !inline) for (const f of files) { if (!late.some(l => l.name === f)) late.push({ name: f, no: p.no, sql: read('supabase/' + f) }); }
    if (inline) late.push({ name: `supabase_schema.sql ${p.no}절`, no: p.no, sql: p.t });
  }
  let n = 0;
  for (const l of late) for (const s of split(l.sql).map(bare)) {
    if (/^(begin|commit|rollback|select (public\.)?\w*(run|send|sweep|notify|nudge)\w*\()/i.test(s)) continue;
    n++; const e = await run(s, l.name); if (e) fails.push(e);
  }
  await db.query(`notify pgrst, 'reload schema'`);
  log(`사본 뒤의 변경: 묶음 ${late.length} · 문장 ${n} · 전체 못 넣은 것 ${fails.length}`);
  return { db, fails };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { db, fails } = await buildDb(process.env.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', { log: console.log });
  for (const f of fails) console.log(`- [${f.where}] ${f.msg}  ← ${f.sql}`);
  await db.end();
}
