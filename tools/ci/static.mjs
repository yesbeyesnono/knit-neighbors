// 빠른 정적 검사(몇 초): ① 스크립트 문법 ② 한 화면(html) 안에서 겹치는 id.   node tools/ci/static.mjs [저장소 폴더]
//   부품이 필요 없다(node 22 만). 실행해 보지 않고 읽기만 한다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import module from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const t0 = Date.now(), bad = []; let nSrc = 0, nAttr = 0, nId = 0;
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'docs', 'supabase/functions', 'tools'], { cwd: ROOT, maxBuffer: 1e8 }).toString().trim().split('\n').filter(f => fs.existsSync(path.join(ROOT, f)));
const line = (t, i) => t.slice(0, i).split('\n').length;
const isModule = s => { if (!/\b(import|export)\b/.test(s)) return false; try { new vm.Script(s); return false; } catch (e) { return /import statement|'export'|import\.meta|await is only/.test(e.message); } };
function syntax(name, src, mod, from = 1) {
  nSrc++;
  try { mod ? new vm.SourceTextModule(src, { identifier: name }) : new vm.Script(src, { filename: name }); }
  catch (e) { const l = e.stack.startsWith(name + ':') ? parseInt(e.stack.slice(name.length + 1)) : 1; bad.push([name, l + from - 1, '문법 오류: ' + e.message]); }
}
if (!vm.SourceTextModule) { const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit' }); process.exit(r.status ?? 1); }

const TAG = /<[a-zA-Z][\w-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g, blank = m => m.replace(/[^\n]/g, ' ');   // 줄 번호가 어긋나지 않게 자리만 비운다
for (const f of files) {
  const src = () => fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (/\.(mjs|js)$/.test(f)) { const s = src().replace(/^#!.*/, ''); syntax(f, s, f.endsWith('.mjs') || isModule(s)); }
  else if (/\.ts$/.test(f)) { nSrc++; try { module.stripTypeScriptTypes(src(), { mode: 'transform' }); } catch (e) { bad.push([f, 0, '문법 오류: ' + e.message.split('\n')[0]]); } }
  else if (/^docs\/.*\.json$/.test(f)) { nSrc++; try { JSON.parse(src()); } catch (e) { bad.push([f, 0, 'JSON 오류: ' + e.message]); } }
  else if (/^docs\/.*\.html$/.test(f)) {
    let h = src().replace(/<!--[\s\S]*?-->/g, blank);
    h = h.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, a, body, i) => {
      if (!/\bsrc\s*=/.test(a) && body.trim() && !/type\s*=\s*["']?(application\/(ld\+)?json|text\/|importmap)/i.test(a)) syntax(f, body, /type\s*=\s*["']?module/i.test(a), line(h, i + m.indexOf('>') + 1));
      return blank(m); }).replace(/<style\b[\s\S]*?<\/style>/gi, blank).replace(/<template\b[\s\S]*?<\/template>/gi, blank);
    const seen = new Map();
    for (const t of h.matchAll(TAG)) {
      const id = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/.exec(t[0].replace(/\s(?!id\s*=)[\w:-]+\s*=\s*("[^"]*"|'[^']*')/g, ' ')), k = id && (id[1] ?? id[2] ?? id[3]);
      if (k) { nId++; seen.set(k, [...(seen.get(k) || []), line(h, t.index)]); }
      // 누르는 버튼(onclick 등)에 적힌 짧은 코드의 문법
      for (const a of t[0].matchAll(/\s(on[a-z]+)\s*=\s*"([^"]*)"/g)) { nAttr++; const js = a[2].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); try { new vm.Script(`(async function(event){${js}\n})`); } catch (e) { bad.push([f, line(h, t.index), `${a[1]} 문법 오류: ${e.message}`]); } }
    }
    for (const [k, l] of seen) if (l.length > 1) bad.push([f, l[1], `id "${k}" 가 ${l.length}번 쓰임 (줄 ${l.join(', ')})`]);
  }
}
const sum = `스크립트 ${nSrc}개 · 버튼 코드 ${nAttr}개 · id ${nId}개를 봄 (${((Date.now() - t0) / 1000).toFixed(1)}초)`;
console.log(`${bad.length ? `문제 ${bad.length}개` : '문제 없음'} — ${sum}`);
for (const [f, l, m] of bad) { console.log(`  ${f}:${l}  ${m}`); if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f},line=${l || 1}::${m.replace(/\n/g, ' ')}`); }
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 정적 검사: ${bad.length ? `문제 ${bad.length}개` : '문제 없음'}\n${sum}\n\n${bad.map(([f, l, m]) => `- \`${f}:${l}\` ${m}`).join('\n')}\n`);
process.exitCode = bad.length ? 1 : 0;
