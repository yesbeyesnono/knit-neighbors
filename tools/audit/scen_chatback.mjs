// 글을 보내자마자 뒤로 나가거나 다른 방을 열어도 그 글은 원래 방에 남아야 한다
import { execFileSync } from 'node:child_process';
import { open, step, wait, until, tap, finish, photo, U, ROOM } from './flows_lib.mjs';
const p = await open(U.friend.email);
await step(p, '채팅: 보내자마자 뒤로 나가도 글이 남음', async () => {
  await p.evaluate(r => openRoom(r), ROOM); await p.waitForSelector('#msgIn', { visible: true }); await wait(900); await p.type('#msgIn', '보내고 바로 나가요');
  await p.evaluate(() => { document.querySelector('.kksend').click(); leaveRoom(); }); await wait(2000);
  const n = await p.evaluate(async r => (await sb.from('messages').select('id').eq('room_id', r).eq('body', '보내고 바로 나가요')).data.length, ROOM); return n === 1 || `저장된 글 ${n}개 · 화면 ${await p.evaluate(() => view)}`; });
// 둘째 대화방을 하나 만들어(같은 회원) 사진이 올라가는 사이 그 방으로 옮긴다
const sql = s => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-qAtc', s], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const R2 = sql(`insert into rooms(kind) values ('direct') returning id`); sql(`insert into room_members(room_id, profile_id) values ('${R2}','${U.friend.id}'),('${R2}','${U.newbie.id}')`);
const pic = await photo('chatwrong', '#775544'), count = r => +sql(`select count(*) from messages where room_id='${r}' and photo_url is not null`);
await step(p, '채팅: 사진이 올라가는 사이 다른 대화방을 열어도 원래 방으로 감', async () => {
  const a0 = count(ROOM), b0 = count(R2); await p.evaluate(r => openRoom(r), ROOM); await wait(1500);
  await p.setRequestInterception(true); const h = r => /storage\/v1\/object\/chat-photos/.test(r.url()) && r.method() === 'POST' ? setTimeout(() => r.continue(), 2500) : r.continue(); p.on('request', h);   // 느린 통신(사진 올리는 데 2.5초)
  const [c] = await Promise.all([p.waitForFileChooser({ timeout: 5000 }), tap(p, '.kkplus')]); await c.accept([pic]); await wait(700);
  await p.evaluate(r => { leaveRoom(); openRoom(r); }, R2); await wait(4500); p.off('request', h); await p.setRequestInterception(false);
  return count(ROOM) === a0 + 1 && count(R2) === b0 || `원래 방 +${count(ROOM) - a0} · 다른 방 +${count(R2) - b0}`; });
await finish();
