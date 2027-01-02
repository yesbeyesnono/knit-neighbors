// 사진 댓글이 올라가는 사이 다른 글을 열어도 댓글은 원래 글에 달려야 한다
import { execFileSync } from 'node:child_process';
import { open, step, wait, finish, photo, U } from './flows_lib.mjs';
const sql = s => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-qAtc', s], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const mk = t => sql(`insert into posts(author_id, body) values ('${U.newbie.id}','${t}') returning id`).split('\n')[0];
const A = mk('댓글 시험 글 가'), B = mk('댓글 시험 글 나'), pic = await photo('replyrace', '#557799'), n = id => +sql(`select count(*) from posts where parent_id='${id}'`);
const p = await open(U.friend.email);
await step(p, '댓글: 사진이 올라가는 사이 다른 글을 열어도 원래 글에 달림', async () => {
  await p.evaluate(id => openPost(id), A); await p.waitForSelector('#replyIn', { visible: true }); await wait(800); await p.type('#replyIn', '가 글에 다는 댓글');
  const u = 'data:image/png;base64,' + (await import('node:fs')).readFileSync(pic).toString('base64');
  await p.evaluate(async u => { const f = new File([await (await fetch(u)).blob()], 'a.png', { type: 'image/png' }); rpPhoto = { blob: f, url: URL.createObjectURL(f) }; }, u);
  await p.setRequestInterception(true); p.on('request', r => /storage\/v1\/object\/posts/.test(r.url()) && r.method() === 'POST' ? setTimeout(() => r.continue(), 2500) : r.continue());
  await p.evaluate(() => { submitReply(); }); await wait(500); await p.evaluate(id => openPost(id), B); await wait(5000);
  return n(A) === 1 && n(B) === 0 || `가 글 ${n(A)} · 나 글 ${n(B)}`; });
await finish();
