// 字幕读得完吗：逐帧记下画了哪些字，量每一句在屏上完整可读（透明度过半、字已打全）停留了几秒，
// 和阅读速度比。大字（字号 ≥ 28）算正文，小字（出处、图注）另算。
//   node tools/read.mjs               全片，读不完的标 ✗
//   node tools/read.mjs --all         每一句都列出来
//   node tools/read.mjs --json out/read.json
// 判据见 READ：正文每句至少 lead + 字数 / cps 秒，长句（≥ long 字，只在 longBefore 那一镜之前）按 longCps 算；出处小字跟着正文出，按 srcCps 算。
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFilm, ROOT, arg, flag } from './browser.mjs';
import { READ } from '../src/plan.js';

const step = 1 / 15;
const { page, errors, info, close } = await openFilm('cut=poc');
const shotAt = t => info.shots.find(s => t < s.start + s.dur) || info.shots.at(-1);
const seen = new Map();   // 字 → { size, spans: [[a, b]] }
for (let t = 0; t < info.DUR; t += step) {
  const log = await page.evaluate(tt => __film.probe(tt), t), now = new Set();
  for (const [s, a, p, size] of log) {
    if (a < 0.5 || p < 0.999 || !s.trim() || now.has(s)) continue;
    now.add(s);
    const e = seen.get(s) || { size, spans: [] }; seen.set(s, e); e.size = Math.max(e.size, size);
    const last = e.spans.at(-1);
    if (last && t - last[1] < step * 1.5) last[1] = t; else e.spans.push([t, t]);
  }
}
await close();
const longFrom = info.shots.find(s => s.id === READ.longBefore)?.start ?? Infinity;   // 长句判据只管这一镜之前（开头）
const count = s => [...s].filter(ch => /[\p{L}\p{N}]/u.test(ch)).length;
const rows = [];
for (const [s, e] of seen) {
  const n = count(s); if (n < 4) continue;                        // 地名、单字标签不算
  const at0 = e.spans[0][0], early = shotAt(at0).start < longFrom;
  const main = e.size >= 28, cps = !main ? READ.srcCps : n >= READ.long && early ? READ.longCps : READ.cps;
  const need = READ.lead + n / cps, span = e.spans.reduce((a, [x, y]) => Math.max(a, y - x + step), 0);
  if (span < 0.4) continue;                                       // 每帧在变的读数（P3 的 m、w）不是字幕
  const at = e.spans[0][0];
  rows.push({ shot: shotAt(at).id, at: +at.toFixed(2), main, n, span: +span.toFixed(2), need: +need.toFixed(2), ok: span >= need - step, s });
}
rows.sort((a, b) => a.at - b.at);
const bad = rows.filter(r => !r.ok);
for (const r of flag('all') ? rows : bad) console.log(`${r.ok ? '  ' : '✗ '}${r.shot.padEnd(4)} ${String(r.at).padStart(6)}s ${r.main ? '正文' : '小字'} ${String(r.n).padStart(3)} 字 停 ${r.span.toFixed(1).padStart(4)}s / 要 ${r.need.toFixed(1).padStart(4)}s  ${r.s}`);
console.log(`全片 ${info.DUR.toFixed(1)}s；${rows.filter(r => r.main).length} 句正文、${rows.filter(r => !r.main).length} 句小字；读不完 ${bad.filter(r => r.main).length} 句正文、${bad.filter(r => !r.main).length} 句小字（正文 ${READ.lead}s + 字数/${READ.cps}，${READ.longBefore} 之前 ${READ.long} 字以上 /${READ.longCps}，小字 ${READ.lead}s + 字数/${READ.srcCps}）`);
if (arg('json')) writeFileSync(resolve(ROOT, arg('json')), JSON.stringify(rows, null, 1));
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
process.exit(bad.length ? 1 : 0);
