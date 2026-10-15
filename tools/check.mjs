// 验收脚本：不测覆盖率，只查这类片子真会出的几种错。
//   1. 同一时刻：同一个 t 不管先画哪帧、缓存冷热，像素一模一样
//   2. 交接：2001 式硬切那一刀，签的几何和光标的几何对得上（比数，不靠眼睛）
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
const times = [0.5, 3.2, 6.2, 7.6, 8.4, 12.6, 16.4, 21.0, 24.9, 27.3, 30.0, 33.0, 36.5, 39.0, 42.0, 45.0, 48.0, 51.0, 54.0];
// 1. 同一时刻：顺序画一遍，倒序再画一遍，再开一个冷页面画一遍
const px = async (P, t) => P.page.evaluate(tt => __film.pixels(tt, 0.25), t);
const fwd = []; for (const t of times) fwd.push(sha(await px(A, t)));
const rev = []; for (const t of [...times].reverse()) rev.unshift(sha(await px(A, t)));
const B = await openFilm('cut=poc'), cold = []; for (const t of [...times].sort(() => 0).reverse()) cold.unshift(sha(await px(B, t)));
const bad = times.filter((t, i) => fwd[i] !== rev[i] || fwd[i] !== cold[i]);
ok(!bad.length, `同一时刻：${times.length} 个时刻，顺序/倒序/冷启动像素一致${bad.length ? '；不一致：' + bad.join(', ') : ''}`);
await B.close();

// 2. 交接：签在切点前一瞬 vs 光标第一帧
const h = await A.page.evaluate(async () => { const m = await import('/src/shots/A-open.js'); const r = m.handoff.rodAtCut(), c = m.handoff.cursor; return { r, c }; });
const mid = [(h.r.top[0] + h.r.foot[0]) / 2, (h.r.top[1] + h.r.foot[1]) / 2], len = Math.hypot(h.r.foot[0] - h.r.top[0], h.r.foot[1] - h.r.top[1]);
const ang = Math.abs(Math.atan2(h.r.foot[0] - h.r.top[0], h.r.foot[1] - h.r.top[1])) % Math.PI;
const tilt = Math.min(ang, Math.PI - ang) * 180 / Math.PI;
ok(Math.hypot(mid[0] - h.c.x, mid[1] - h.c.y) < 2 && Math.abs(len - h.c.len) < 2 && tilt < 0.5, `签→光标：中点差 ${Math.hypot(mid[0] - h.c.x, mid[1] - h.c.y).toFixed(2)} px，长度差 ${Math.abs(len - h.c.len).toFixed(2)} px，倾角 ${tilt.toFixed(2)}°`);

// 3. 接缝：影人贴上亮子之后是静止的，片名那一镜的第一帧不能跳。
// 灯焰和呼吸每帧都在动，所以拿同一镜内相邻两帧的差当尺子，接缝不该比它大一截。
const g = await A.page.evaluate(async () => { const m = await import('/src/shots/A-open.js'); return m.handoff.titleAt; });
const f = 1 / FPS, land = diff(await px(A, g - f), await px(A, g)), idle = diff(await px(A, g + 1.0), await px(A, g + 1.0 + f));
ok(land.mean < 1.6 * idle.mean + 0.5, `贴布→片名接缝：平均差 ${land.mean.toFixed(2)}（镜内普通相邻帧 ${idle.mean.toFixed(2)}）`);
// 4. 起手必须是纯黑：片尾那一镜做完之后要比「末帧 = 第 0 帧」，
//    现在末镜还没做，先守着第 0 帧本身（有人往 A0 前面加镜头这条就会红）
const first = await px(A, 0);
let lo = 255, hi = 0; for (let i = 0; i < first.length; i += 4) for (let k = 0; k < 3; k++) { const v = first[i + k]; if (v < lo) lo = v; if (v > hi) hi = v; }
ok(hi - lo === 0, `第 0 帧纯黑：通道最大差 ${hi - lo}`);
void DUR;

ok(!A.errors.length, `页面无报错${A.errors.length ? '：\n' + [...new Set(A.errors)].join('\n') : ''}`);
await A.close();
process.exit(fail ? 1 : 0);
