// 验收脚本：不测覆盖率，只查这类片子真会出的几种错。
//   1. 同一时刻：同一个 t 不管先画哪帧、缓存冷热，像素一模一样
//   2. 交接：2001 式硬切那一刀，布上飞起的影人和屏上像素的影人位置、转角、放大对得上（比数，不靠眼睛）
//   3. 接缝：影人贴上亮子之后是静止的，片名那一镜的第一帧不能跳
//   4. 首尾：第 0 帧是纯黑，末帧暗回同一个像素（片子在展位上循环放，首尾要接得上）
//   5. 字幕：镜头文件里引用的每一个字幕键，镜头表里都有
//   6. 接口：除了标了 cut: 'hard' 的那一刀，每个镜头接口前后两帧的差不能比镜内相邻两帧大出一截（转场要连着拍）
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
// 一个镜头文件可以画好几段（比如 R3-rods.js 画 R3 和 H 两段），镜号全片唯一，所以按镜号在整张表里找
const SHOT = Object.fromEntries(SEQS.flatMap(q => q.shots.map(s => [s.id, s])));
for (const f of readdirSync(resolve(ROOT, 'src/shots')).filter(f => f.endsWith('.js'))) {
  const src = readFileSync(resolve(ROOT, 'src/shots', f), 'utf8'), miss = [];
  const refs = [...src.matchAll(/tx\('(\w+)', '(\w+)'\)/g)];
  if (!refs.length) continue;
  for (const [, shot, key] of refs) if (!SHOT[shot]?.text?.[key]) miss.push(`${shot}.${key}`);
  ok(!miss.length, `字幕键 ${f}${miss.length ? '：缺 ' + miss.join(', ') : ''}`);
}

const A = await openFilm('cut=poc');
const { DUR, FPS } = A.info;
// 片头一段取得密（2001 那一刀、片名），后面每段取几处，含段与段的接口
const times = [0.5, 3.2, 6.2, 7.6, 8.4, 12.6, 16.4, 21.0, 24.9, 27.3, 33.2, 36.0, 40.0, 44.5, 48.0, 51.5, 55.5, 58.3, 63.0,
  ...Array.from({ length: 24 }, (_, i) => 66 + i * ((DUR - 70) / 23))];
// 1. 同一时刻：顺序画一遍，倒序再画一遍，再开一个冷页面画一遍
const px = async (P, t) => Buffer.from(await P.page.evaluate(tt => __film.pixels(tt, 0.25), t), 'base64');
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
const g = A.info.shots.find(s => s.id === 'A3').start;   // 片名那一镜的真实起点（A 段的 hold 会把它往后推）
const f = 1 / FPS;
const a3dur = A.info.shots.find(s => s.id === 'A3').dur;
const land = diff(await px(A, g - f), await px(A, g));
const idle = [];
for (let i = 0; i < 16; i++) { const t = g + 1.4 + i * Math.max(0.05, (a3dur - 2.2) / 16); idle.push(diff(await px(A, t), await px(A, t + f)).mean); }
idle.sort((a, b) => a - b);
const ruler = idle[Math.floor(idle.length * 0.9)];
ok(land.mean < ruler + 0.5, `贴布→片名接缝：平均差 ${land.mean.toFixed(2)}（镜内相邻帧 p90 ${ruler.toFixed(2)}，中位 ${idle[8].toFixed(2)}）`);
// 4. 首尾：第 0 帧必须是纯黑；最后一帧也要暗回同一个像素（片尾 Z4 收进片头那一片黑）
const span = a => { let lo = 255, hi = 0; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < lo) lo = v; if (v > hi) hi = v; } return { lo, hi }; };
const first = await px(A, 0), last = await px(A, DUR - 1 / FPS), s0 = span(first), s1 = span(last);
ok(s0.hi - s0.lo === 0, `第 0 帧纯黑：通道最大差 ${s0.hi - s0.lo}`);
ok(sha(first) === sha(last), `末帧 = 第 0 帧：末帧通道 ${s1.lo}–${s1.hi}${sha(first) === sha(last) ? '' : '，对不上'}`);

// 6. 接口：镜头交界处的前一帧和后一帧，对照前一对相邻帧（同样在动的镜头本来就有差）
const hardIn = new Set(SEQS.flatMap(q => q.shots.filter(s => s.cut === 'hard').map(s => s.id)));
const jumps = [];
for (let i = 1; i < A.info.shots.length; i++) {
  const s = A.info.shots[i]; if (hardIn.has(s.id)) continue;
  // 尺子取接口前一对和后一对相邻帧里大的那个：灯焰每帧闪 1%–2%，只看前一对的话，闪动峰值碰巧落在接口上就误报
  const p0 = await px(A, s.start - 2 * f), p1 = await px(A, s.start - f), p2 = await px(A, s.start), p3 = await px(A, s.start + f);
  const base = Math.max(diff(p0, p1).mean, diff(p2, p3).mean), jump = diff(p1, p2).mean;
  if (jump > base * 1.6 + 3.5) jumps.push(`${A.info.shots[i - 1].id}→${s.id} ${jump.toFixed(1)}（前一对 ${base.toFixed(1)}）`);
}
ok(!jumps.length, `镜头接口连着拍：${A.info.shots.length - 1 - hardIn.size} 处${jumps.length ? '；跳的：' + jumps.join('，') : ''}`);

ok(!A.errors.length, `页面无报错${A.errors.length ? '：\n' + [...new Set(A.errors)].join('\n') : ''}`);
await A.close();
process.exit(fail ? 1 : 0);
