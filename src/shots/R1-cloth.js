// 三 · 亮子（R1a–R1f）
// R1a–R1d 是一条不切的滑行镜头，在一张等轴测的线稿地图上走：雪原和两条河 → 双龙城的城墙和平房 → 城东的打麦场。
// 走到场院天就黑了：整张图暗下去，窗子一扇扇亮，场院中间那座影戏台（R1c 立杆上梁，R1d 上顶、挂幕、绷布）的亮子亮起来，是全图最亮的东西，
// 人从四面走过来坐下。R1f 镜头绕到布的正面推上去，直到看见经纬的织纹：灯在背面，光从线之间过来。
//
// 段内时间基准：T = shotStarts(SEQ)。雪、灯焰按 ctx.t（全片秒），窗和观众按段内秒。
// 本文件只导出 drawR1；地图和画具在 src/art/R1-iso.js。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, H, CX, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById } from '../plan.js';
import { drawTown, BOOTH } from '../art/R1-iso.js';

const SEQ = seqById('R1'), T = shotStarts(SEQ), END = T.end;
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- 镜头 ----------
// 对准点和缩放走单调三次插值（不过冲），滑行中途不停；朝向在 R1f 起手绕到布的正面。
const ISO = { yaw: Math.PI / 4, pitch: 0.6 };
const CLOTH_C = [BOOTH.x, BOOTH.y0 + BOOTH.ch / 2, BOOTH.z];
// 推近布面的倍数按布宽折算：原来那块布宽 90，推到 21.5 倍正好铺满画幅；戏台的亮子宽 62，倍数跟着放大。
const KS = 90 / BOOTH.cw;
// [段内秒, 对准点, 缩放]。2026-10-16 重排：R1a/R1b/R1c 保持设计时长，R1d 12→8、R1f 11→6，
// 所以前五个关键帧不动，R1d 和 R1f 里的四个按「落在该镜的百分之几」重新落到新时长上。
const KEYS = [
  [0, [-1080, 0, 820], 0.56],
  [3.0, [-760, 0, 560], 0.62],
  [5.6, [-60, 0, 30], 1.12],
  [7.6, [60, 0, 10], 1.2],
  [10.4, [640, 0, 120], 1.55],
  [12.7, [560, 0, 120], 1.3],
  [15.7, [690, 20, 150], 1.75],
  [18.3, [BOOTH.x, 30, BOOTH.z + 40], 2.6],
  [T.R1f, [BOOTH.x, BOOTH.y0 + 6, BOOTH.z + 10], 3.8],
  [T.R1f + 2.0, CLOTH_C, 21.5 * KS],
  [END, [BOOTH.x, CLOTH_C[1] + 6 / KS, BOOTH.z], 72 * KS],
];
function hermite(t, xs, ys) {
  const n = xs.length;
  if (t <= xs[0]) return ys[0]; if (t >= xs[n - 1]) return ys[n - 1];
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  for (let i = 0; i < n - 1; i++) {                       // Fritsch–Carlson：限住切线，不过冲
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  let i = 0; while (t >= xs[i + 1]) i++;
  const h = xs[i + 1] - xs[i], u = (t - xs[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
}
const XS = KEYS.map(k => k[0]);
const AT = [0, 1, 2].map(j => KEYS.map(k => k[1][j])), LZ = KEYS.map(k => Math.log(k[2]));
function camera(tau) {
  const turn = ramp(tau, T.R1f - 0.4, T.R1f + 2.0, EASE.draw);         // 绕到布的正面
  return { yaw: lerp(ISO.yaw, 0, turn), pitch: lerp(ISO.pitch, 0, turn), z: Math.exp(hermite(tau, XS, LZ)), at: AT.map(a => hermite(tau, XS, a)) };
}

// 字幕：白天在纸色地图上用墨字，夜里用骨白
function caption(c, s, a, night, size = 32) {
  if (a <= 0) return;
  const g = c.createLinearGradient(0, 900, 0, H), base = night ? C.night : C.bone;
  g.addColorStop(0, rgba(base, 0)); g.addColorStop(1, rgba(base, 0.8 * a));
  c.fillStyle = g; c.fillRect(0, 900, 1920, H - 900);
  text(c, s, CX, 1004, { size, color: night ? C.bone : C.ink, align: 'center', tracking: 0.04, alpha: a });
}

export function drawR1(c, tau, ctx) {
  const dusk = ramp(tau, T.R1d + 0.4, T.R1d + 3.8, EASE.sine);
  const screenK = ramp(tau, T.R1d + 2.4, T.R1d + 3.8, EASE.settle);
  const u = tau - T.R1f;
  const cam = camera(tau);
  // 织纹的线距是世界单位，按 KS 折算：布铺满画幅时一根线约 56 像素，正好看清经纬。
  // rr 跟着镜头实际的放大倍数（z）走，不跟段内秒：推近到布边快出画时织纹已经换过来，
  // monolith 里那圈亮边（画在布面坐标里，会被放大）也跟着 rr 淡掉，不留一条亮框。
  const fine = u > 0 ? { rr: ramp(cam.z, 5 * KS, 13 * KS, EASE.draw), pitch: 2.6 / KS } : null;
  drawTown(c, ctx, cam, { tau, dusk, screenK, fine, snow: 1 - ramp(u, 2.5, 5.0, EASE.sine), labels: win(tau, 0.6, T.R1c + 1.2, 0.8) });

  caption(c, tx('R1a', 'cap'), win(tau, 0.8, T.R1b - 0.2, 0.5), false, 34);
  caption(c, tx('R1b', 'cap'), win(tau, T.R1b + 0.5, T.R1c - 0.2, 0.5), false);
  // R1d：人坐定、锣响之后才出字幕（这一句 27 字，给足 4.7 秒）
  caption(c, tx('R1d', 'cap'), win(tau, T.R1d + 3.0, T.R1f - 0.3, 0.5), true, 28);
  if (u > 0) {
    const aA = win(u, 1.0, 3.2, 0.5), aB = win(u, 3.4, 5.6, 0.5), sc = Math.max(aA, aB);
    // 布面越推越亮，字幕改成墨字压在布色上
    const onCloth = clamp(ramp(u, 2.6, 4.0, EASE.sine));
    if (sc > 0) { const g = c.createLinearGradient(0, 820, 0, H); g.addColorStop(0, rgba(C.clothMid, 0)); g.addColorStop(1, rgba(onCloth > 0.5 ? C.cloth : C.night, 0.72 * sc)); c.fillStyle = g; c.fillRect(0, 820, 1920, H - 820); }
    const col = onCloth > 0.5 ? C.ink : C.bone;
    text(c, tx('R1f', 'a'), CX, 978, { size: 40, color: col, align: 'center', tracking: 0.03, alpha: aA });
    text(c, tx('R1f', 'b'), CX, 978, { size: 40, color: col, align: 'center', tracking: 0.03, alpha: aB });
    label(c, tx('R1f', 'src'), CX, 1030, { size: 17, color: rgba(C.ink, 0.6), align: 'center', alpha: win(u, 4.2, 5.7, 0.5) });
  }
}
