// 二 · 望奎（R1a–R1f）。S5 名录闪白，白退下去就是 R1a 的雪原线稿（本段开头 0.7 秒那层白）。
// R1a–R1d 是一条不切的滑行镜头，在一张等轴测的线稿地图上走：雪原、两条河、村屯 → 双龙城的土城墙和南门楼
// → 进城沿南大街往北 → 十字街口的空场。到街口时台正在搭（R1c 立杆上梁，R1d 上顶、挂幕、绷布），天跟着黑下来：
// 整张图暗下去，窗子一扇扇亮，影戏台的亮子亮起来，是全图最亮的东西，人从四面街巷走进来、坐上小马扎。
// R1f 镜头绕到布的正面推上去，直到看见经纬的织纹：灯在背面，光从线之间过来。
// 城、台、人都按真实尺寸（一米 = 31 单位，见 src/art/R1-town.js），镜头靠缩放把戏台推大，不放大道具。
//
// 段内时间基准：T = shotStarts(SEQ)。雪、灯焰按 ctx.t（全片秒），窗和观众按段内秒。
// 本文件只导出 drawR1；地图在 src/art/R1-town.js（布局）和 R1-iso.js（画法），戏台在 R1-stage.js。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById, shotById } from '../plan.js';
import { drawTown, BOOTH, M } from '../art/R1-iso.js';

const SEQ = seqById('R1'), T = shotStarts(SEQ), END = T.end;
const tx = (shot, key) => shotById(shot).text[key];

// ---------- 镜头 ----------
// 对准点和缩放走单调三次插值（不过冲），滑行中途不停；朝向在 R1f 起手绕到布的正面。
const ISO = { yaw: Math.PI / 4, pitch: 0.6 };
const CLOTH_C = [BOOTH.x, BOOTH.y0 + BOOTH.ch / 2, BOOTH.z];
// 推近布面的倍数按布宽折算：原来那块布宽 90，推到 21.5 倍正好铺满画幅；戏台的亮子宽 62，倍数跟着放大。
const KS = 90 / BOOTH.cw;
const m3 = (x, y, z) => [x * M, y * M, z * M];          // 米 → 世界单位
// [段内秒, 对准点, 缩放]。全图 0.034 倍时一米不到一像素，城（360 米见方）占画面三分之一；
// 进城沿街 0.3–0.5 倍，一栋三间房一两百像素；到街口 0.6–0.7 倍；R1d 推到 4.2 倍，3 米的台子五六百像素宽。
const KEYS = [
  [0, m3(-330, 0, 300), 0.034],                      // 雪原：左边两河相汇，右边远远一座城
  [3.0, m3(-190, 0, 255), 0.05],
  [5.6, m3(-30, 0, 214), 0.14],                      // 城墙、南门楼
  [7.6, m3(0, 0, 196), 0.27],
  [10.2, m3(0, 0, 45), 0.48],                        // 进城，沿南大街往北
  [12.0, m3(-3, 0.5, -2), 0.68],                     // 十字街口，台正在搭
  [15.5, m3(-8, 1.0, -10), 0.62],                    // 天黑：退开一点看四面的窗一扇扇亮，台上灯亮
  [19.0, [BOOTH.x, 30, BOOTH.z + 110], 1.9],         // 人从四条街进来坐下
  [T.R1f, [BOOTH.x, BOOTH.y0 + 6, BOOTH.z + 10], 4.2],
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
  return { yaw: lerp(ISO.yaw, 0, turn), pitch: lerp(ISO.pitch, 0, turn), z: Math.exp(hermite(tau, XS, LZ)), at: AT.map(a => hermite(tau, XS, a)), turn };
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
  // 绕到布的正面时，正交镜头没有近处的裁切：台前的观众、空场南边的铺面会叠到布上。
  // 按「镜头离布多远」淡掉近处的东西（推得越近，裁得越近），远处的房子也淡掉，布后面只剩台子本身。
  const clip = cam.turn > 0 ? { at: CLOTH_C, near: 0.8 * W / cam.z / cam.turn, far: 2.2 * W / cam.z / cam.turn } : null;
  drawTown(c, ctx, cam, { tau, dusk, screenK, fine, clip, snow: 1 - ramp(u, 2.5, 5.0, EASE.sine), labels: win(tau, 0.6, T.R1c + 1.2, 0.8) });

  caption(c, tx('R1a', 'cap'), win(tau, 0.8, T.R1b - 0.2, 0.5), false, 34);
  caption(c, tx('R1b', 'cap'), win(tau, T.R1b + 0.3, T.R1c - 0.15, 0.5), false);
  caption(c, tx('R1c', 'cap'), win(tau, T.R1c + 0.4, T.R1d + 0.6, 0.5), false);
  // R1d：天黑、灯亮以后，两句五十年代的盛况；人在这两句里陆续走进来坐下
  const a1 = win(tau, T.R1d + 2.2, T.R1d + 7.65, 0.45), a2 = win(tau, T.R1d + 7.8, T.R1f - 0.2, 0.45);
  caption(c, tx('R1d', 'a'), a1, true, 30);
  caption(c, tx('R1d', 'b'), a2, true, 30);
  label(c, tx('R1d', 'src'), CX, 1046, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: Math.max(a1, a2) });
  if (u > 0) {
    const aA = win(u, 0.7, 4.75, 0.5);
    // 布面越推越亮，字幕改成墨字压在布色上
    const onCloth = clamp(ramp(u, 1.6, 2.6, EASE.sine));
    if (aA > 0) { const g = c.createLinearGradient(0, 820, 0, H); g.addColorStop(0, rgba(C.clothMid, 0)); g.addColorStop(1, rgba(onCloth > 0.5 ? C.cloth : C.night, 0.72 * aA)); c.fillStyle = g; c.fillRect(0, 820, 1920, H - 820); }
    const col = onCloth > 0.5 ? C.ink : C.bone;
    text(c, tx('R1f', 'a'), CX, 978, { size: 40, color: col, align: 'center', tracking: 0.03, alpha: aA });
    label(c, tx('R1f', 'src'), CX, 1030, { size: 17, color: rgba(onCloth > 0.5 ? C.ink : C.bone, 0.6), align: 'center', alpha: win(u, 1.2, 4.75, 0.5) });
  }
  // 推到最近，织纹化成一片平的布光：R2a 从这片光里退出来
  if (u > 0) { const fl = ramp(u, 4.2, 4.97, EASE.sine); if (fl > 0) { c.fillStyle = rgba(C.cloth, fl); c.fillRect(0, 0, 1920, H); } }
  // 名录闪白之后，白一点点退下去
  const white = 1 - ramp(tau, 0, 0.75, EASE.sine);
  if (white > 0) { c.fillStyle = rgba(C.bone, white); c.fillRect(0, 0, 1920, H); }
}
