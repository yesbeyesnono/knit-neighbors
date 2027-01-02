// 시나리오를 하나씩 손으로 만들어 볼 때: 시험용 서버를 세우고 화면을 계속 띄워 둔다(127.0.0.1 안에서만).   node env.mjs [포트]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildDb } from './build-db.mjs';
import { seed } from './seed.mjs';
import { seedRoles } from './seed_roles.mjs';
import { serve } from './server.mjs';
const port = +(process.argv[2] || 8780), raw = execFileSync('node_modules/.bin/supabase', ['status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(), st = JSON.parse(raw.slice(raw.indexOf('{')));
if (!/^http:\/\/127\.0\.0\.1:/.test(st.API_URL)) throw new Error('시험용 서버가 아닙니다');
const { db } = await buildDb(st.DB_URL), key = st.SERVICE_ROLE_KEY || st.SECRET_KEY, s = await seed(db, st.API_URL, key), r = await seedRoles(db, st.API_URL, key, s.password); await db.end();
await serve({ app: '../../docs', port, api: st.API_URL, anonKey: st.ANON_KEY || st.PUBLISHABLE_KEY });
s.users.maker.pro = s.users.testauthor.pro = true;
fs.mkdirSync('.run', { recursive: true }); fs.writeFileSync('.run/env.json', JSON.stringify({ port, users: { ...s.users, ...r.users }, password: s.password, room: s.room, shop: s.shop, rooms: r.rooms, shop2: r.shop }));
console.log('준비됨 ' + port);
