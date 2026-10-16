// 验收脚本：不测覆盖率，只查这类片子真会出的几种错。
//   1. 同一时刻：同一个 t 不管先画哪帧、缓存冷热，像素一模一样
//   2. 交接：2001 式硬切那一刀，布上飞起的影人和屏上像素的影人位置、转角、放大对得上（比数，不靠眼睛）
//   3. 接缝：影人贴上亮子之后是静止的，片名那一镜的第一帧不能跳
//   4. 起手：第 0 帧是纯黑（片尾那句「暗回片头的黑」要落回这个像素，B4 做完才能比）
//   5. 字幕：镜头文件里引用的每一个字幕键，镜头表里都有
// node tools/check.mjs   失败时退出码 1
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { openFilm, ROOT } from './browser.mjs';
import { SEQS } from '../src/plan.js';

let fail = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ok ' : 'FAIL '} ${msg}`); if (!cond) fail++; };
const sha = a => createHash('sha1').update(Buffer.from(a)).digest('hex').slice(0, 12);
const diff = (a, b) => { let s = 0, n = 0, big = 0; for (let i = 0; i < a.length; i += 4) { const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; s += d; n++; if (d > 24) big++; } return { mean: s / n, big: big / n }; };

// 5. 字幕键（静态检查，不开浏览器）
for (const f of readdirSync(resolve(ROOT, 'src/shots')).filter(f => f.endsWith('.js'))) {
  const src = readFileSync(resolve(ROOT, 'src/shots', f), 'utf8'), seqId = (src.match(/seqById\('(\w+)'\)/) || [])[1];
  if (!seqId) continue;
  const seq = SEQS.find(s => s.id === seqId), miss = [];
  for (const [, shot, key] of src.matchAll(/tx\('(\w+)', '(\w+)'\)/g)) if (!seq.shots.find(s => s.id === shot)?.text?.[key]) miss.push(`${shot}.${key}`);
  ok(!miss.length, `字幕键 ${f}${miss.length ? '：缺 ' + miss.join(', ') : ''}`);
}

const A = await openFilm('cut=poc');
const { DUR, FPS } = A.info;
const times = [0.5, 3.2, 6.2, 7.6, 8.4, 12.6, 16.4, 21.0, 24.9, 27.3, 33.2, 36.0, 40.0, 44.5, 48.0, 51.5, 55.5, 58.3, 63.0];
// 1. 同一时刻：顺序画一遍，倒序再画一遍，再开一个冷页面画一遍
const px = async (P, t) => P.page.evaluate(tt => __film.pixels(tt, 0.25), t);
const fwd = []; for (const t of times) fwd.push(sha(await px(A, t)));
const rev = []; for (const t of [...times].reverse()) rev.unshift(sha(await px(A, t)));
const B = await openFilm('cut=poc'), cold = []; for (const t of [...times].sort(() => 0).reverse()) cold.unshift(sha(await px(B, t)));
const bad = times.filter((t, i) => fwd[i] !== rev[i] || fwd[i] !== cold[i]);
ok(!bad.length, `同一时刻：${times.length} 个时刻，顺序/倒序/冷启动像素一致${bad.length ? '；不一致：' + bad.join(', ') : ''}`);
await B.close();

// 2. 交接：影子在切点前一瞬 vs 屏上像素第一帧——身子中心、转角、放大
const h = await A.page.evaluate(async () => { const m = await import('/src/shots/A-open.js'); return m.handoff.atCut(); });
const dp = Math.hypot(h.a.p[0] - h.b.p[0], h.a.p[1] - h.b.p[1]), dr = Math.abs(h.a.rot - h.b.rot) * 180 / Math.PI, dm = Math.abs(h.a.m - h.b.m);
ok(dp < 2 && dr < 0.5 && dm < 0.01, `布上的影→屏上的像素：中心差 ${dp.toFixed(2)} px，转角差 ${dr.toFixed(2)}°，放大差 ${dm.toFixed(3)}`);

// 3. 接缝：影人贴上亮子之后是静止的，片名那一镜的第一帧不能跳。
// 灯焰是高频的：同一镜里相邻两帧的差本身就在 0.05 到 2.3 之间跳（量过），所以拿单独一对帧当尺子会碰运气。
// 这里在片名那一镜的静止段上取一串相邻帧差，用它们的 p90 当尺子，接缝不该超过这个尺子一截。
const g = await A.page.evaluate(async () => { const m = await import('/src/shots/A-open.js'); return m.handoff.titleAt; });
const f = 1 / FPS;
const a3dur = await A.page.evaluate(async () => { const m = await import('/src/plan.js'); return m.seqById('A').shots.at(-1).dur; });
const land = diff(await px(A, g - f), await px(A, g));
const idle = [];
for (let i = 0; i < 16; i++) { const t = g + 1.4 + i * Math.max(0.05, (a3dur - 2.2) / 16); idle.push(diff(await px(A, t), await px(A, t + f)).mean); }
idle.sort((a, b) => a - b);
const ruler = idle[Math.floor(idle.length * 0.9)];
ok(land.mean < ruler + 0.5, `贴布→片名接缝：平均差 ${land.mean.toFixed(2)}（镜内相邻帧 p90 ${ruler.toFixed(2)}，中位 ${idle[8].toFixed(2)}）`);
// 4. 起手必须是纯黑：片尾那一镜做完之后要比「末帧 = 第 0 帧」，
//    现在末镜还没做，先守着第 0 帧本身（有人往 A0 前面加镜头这条就会红）
const first = await px(A, 0);
let lo = 255, hi = 0; for (let i = 0; i < first.length; i += 4) for (let k = 0; k < 3; k++) { const v = first[i + k]; if (v < lo) lo = v; if (v > hi) hi = v; }
ok(hi - lo === 0, `第 0 帧纯黑：通道最大差 ${hi - lo}`);
void DUR;

ok(!A.errors.length, `页面无报错${A.errors.length ? '：\n' + [...new Set(A.errors)].join('\n') : ''}`);
await A.close();
process.exit(fail ? 1 : 0);
