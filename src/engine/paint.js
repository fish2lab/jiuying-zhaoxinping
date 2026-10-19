// 画具：几何、路径、字。不含任何镜头逻辑。
import { TAU, clamp, lerp, hash } from './time.js';
import { FONT, W, H } from './tokens.js';

// ---------- 几何 ----------
export const circle = (cx, cy, r, n = 72) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * TAU), cy + r * Math.sin((i / n) * TAU)]);
export const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// Catmull-Rom 过控制点，返回加密后的点
export function spline(pts, step = 6, closed = true) {
  const n = pts.length, P = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]), out = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const m = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
export function addPoly(path, pts, closed = true) {
  pts.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
  if (closed) path.closePath();
  return path;
}
export const polyPath = (pts, closed = true) => addPoly(new Path2D(), pts, closed);
export const mirrorX = pts => pts.map(([x, y]) => [-x, y]).reverse();
export function pathLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
// 取折线前 p（0..1，按弧长）的部分：刀沿笔画走、线一笔画出都用它
export function partial(pts, p) {
  if (p >= 1) return pts; if (p <= 0) return [pts[0]];
  const end = pathLength(pts) * p; let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + d >= end) { const u = (end - acc) / d; return [...pts.slice(0, i), [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]]; }
    acc += d;
  }
  return pts;
}
// 粗线转轮廓（宽度可以是 u→w 的函数），刀口、竹签、笔画都用它
export function strokeOutline(pts, w) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.min(n - 1, i + 1)], b = pts[Math.max(0, i - 1)], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
    const hw = (typeof w === 'function' ? w(i / (n - 1)) : w) / 2;
    L.push([pts[i][0] - (dy / l) * hw, pts[i][1] + (dx / l) * hw]);
    R.unshift([pts[i][0] + (dy / l) * hw, pts[i][1] - (dx / l) * hw]);
  }
  return [...L, ...R];
}
// 仿射：m = [a, b, c, d, e, f]，与 canvas transform 同序
export const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
export const apply = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export function TR(m, x = 0, y = 0, a = 0, s = 1) { const co = Math.cos(a) * s, si = Math.sin(a) * s; return mul(m, [co, si, -si, co, x, y]); }
export const I = [1, 0, 0, 1, 0, 0];

// ---------- 离屏画布 ----------
// 浏览器里用 OffscreenCanvas；只做缓存和中间层，不存帧间状态。
export function layer(w, h) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return { cv, c: cv.getContext('2d') };
}
// 每帧开始时把画布状态复位，避免上一层留下的合成模式、透明度串到下一层
export function reset(c) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.filter = 'none'; c.shadowBlur = 0; c.setLineDash([]); c.lineCap = 'butt'; c.lineJoin = 'miter';
}

// 转场用：把另一镜的一帧（fn 在 g 上按逻辑坐标画）先画进 ctx.scratch，再按 alpha 叠到 c 的 rect 上。
// 画面仍只由 t 决定：scratch 每次先清空。fn 里不能再调 overlay（只有一张 scratch），也别碰 A1 的液晶屏（它也借 scratch）。
export function overlay(c, ctx, fn, o = {}) {
  const { alpha = 1, rect = [0, 0, W, H] } = o;
  if (alpha <= 0) return;
  const L = ctx.scratch, g = L.c;
  reset(g); g.clearRect(0, 0, L.cv.width, L.cv.height); g.setTransform(ctx.scale, 0, 0, ctx.scale, 0, 0);
  g.save(); fn(g); g.restore(); reset(g);
  c.save(); c.globalAlpha *= alpha; c.drawImage(L.cv, rect[0], rect[1], rect[2], rect[3]); c.restore();
}

// ---------- 字 ----------
// text：tracking 是字距（em 的比例）；p 是逐字显现的比例 0..1（按字数，最后一个字淡入）
export function text(c, str, x, y, o = {}) {
  const { size = 40, font = 'kai', color = '#000', align = 'left', base = 'alphabetic', alpha = 1, tracking = 0, p = 1, weight = '' } = o;
  if (alpha <= 0 || p <= 0) return 0;
  const g0 = c.globalAlpha;                        // 外面已经压低的透明度（整层淡入淡出），逐字显现要乘在它上面
  if (globalThis.__textLog) globalThis.__textLog.push([str, g0 * alpha, p, size]);   // tools/read.mjs 量字幕停留时间用，不碰像素
  c.save();
  c.font = `${weight} ${size}px ${FONT[font] || font}`.trim(); c.fillStyle = color; c.textBaseline = base; c.globalAlpha = g0 * alpha;
  const chars = [...str], ws = chars.map(ch => c.measureText(ch).width), gap = tracking * size;
  const total = ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const shown = p * chars.length;
  chars.forEach((ch, i) => {
    const a = clamp(shown - i);
    if (a > 0) { c.globalAlpha = g0 * alpha * a; c.fillText(ch, cx, y); }
    cx += ws[i] + gap;
  });
  c.restore();
  return total;
}
export function measure(c, str, size, font = 'kai', tracking = 0) {
  c.save(); c.font = `${size}px ${FONT[font] || font}`;
  const chars = [...str], w = chars.reduce((a, ch) => a + c.measureText(ch).width, 0) + tracking * size * Math.max(0, chars.length - 1);
  c.restore(); return w;
}
// 图注：等宽小字，前面一条短线。语域借博物馆图版：编号、出处、读数。
export function label(c, str, x, y, o = {}) {
  const { size = 18, color = '#000', alpha = 1, align = 'left', p = 1 } = o;
  return text(c, str, x, y, { size, font: 'mono', color, alpha, align, tracking: 0.04, p });
}

// 确定性的抖（手作感）。seed 一样形状就一样。
export function jitter(pts, seed, amp) { return pts.map(([x, y], i) => [x + amp * (hash(i, seed) - 0.5), y + amp * (hash(i, seed + 31) - 0.5)]); }
