// 光学导轨上的画具：底板、亮子的木框、油灯、光锥、光线、引线。P（光路）、B（两副结构）、后台几镜共用，
// 保证几处的灯、框、导轨长得一样。坐标约定见 src/engine/space.js：x 光轴，y 朝上，z 横过布面。
import { lerp } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { text } from '../engine/paint.js';
import { lampGlow, flame } from '../engine/light.js';
import { poly3, line3, boxFaces } from '../engine/space.js';

export const LINE = a => rgba(C.bone, 0.34 * a), LINE_SOFT = a => rgba(C.bone, 0.14 * a);
export const FILL = { top: mixHex(C.night, C.night2, 0.9), x: mixHex(C.night, C.night2, 0.4), z: C.night };
export function box(c, V, a0, a1, alpha = 1, lw = 1.2) {
  for (const f of boxFaces(V, a0, a1)) {
    poly3(c, V, f.pts); c.fillStyle = FILL[f.n]; c.globalAlpha = alpha; c.fill();
    c.strokeStyle = LINE(1); c.lineWidth = lw; c.stroke(); c.globalAlpha = 1;
  }
}
// 光学导轨：一块底板、一条中线和刻度
export function bench(c, V, a, mark = -1) {
  if (a <= 0) return;
  box(c, V, [-1040, -26, -330], [160, 0, 330], a);
  c.save(); c.globalAlpha = a;
  c.strokeStyle = LINE(0.8); c.lineWidth = 1.4; line3(c, V, [-1000, 0, 0], [120, 0, 0]); c.stroke();
  for (let x = -1000; x <= 100; x += 50) { c.strokeStyle = LINE_SOFT(x % 100 ? 0.8 : 1.6); line3(c, V, [x, 0, -10], [x, 0, x % 100 ? 0 : 14]); c.stroke(); }
  if (mark > -1) { /* 刻度读数留给 P3 */ }
  c.restore();
}
// 亮子的木框：两根立柱、上下两根横档，布绷在中间
export function frame(c, V, a, PL) {
  if (a <= 0) return;
  const t = 14, { left, top, w, h } = PL, bot = top - h;
  box(c, V, [-6, 0, left - t], [6, top + t, left], a);
  box(c, V, [-6, 0, left + w], [6, top + t, left + w + t], a);
  box(c, V, [-6, top, left - t], [6, top + t, left + w + t], a);
  box(c, V, [-6, bot - t, left - t], [6, bot, left + w + t], a);
}
// 一盏油灯：立在导轨上的灯台、灯碗、火苗
export function lamp(c, V, t, k, a, LAMP3) {
  if (a <= 0) return;
  const [x, y, z] = LAMP3, f = flame(t);
  box(c, V, [x - 8, 0, z - 8], [x + 8, y - 36, z + 8], a);
  box(c, V, [x - 34, y - 36, z - 34], [x + 34, y - 18, z + 34], a);
  const p = V.P([x, y, z]);
  if (k > 0) {
    lampGlow(c, p[0] + f.dx * 0.5, p[1] + f.dy * 0.5, 210 * V.z, 0.9 * k * f.k, { tight: 0.5, core: 0.07 });
    lampGlow(c, p[0], p[1], 46 * V.z, k * f.k, { tight: 0.9, core: 0.3 });
  }
}
// 凸包（屏幕点）：光锥、光管用
export function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.reverse()) { while (up.length >= 2 && cr(up.at(-2), up.at(-1), p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
export function glowPoly(c, pts, a, from, to) {
  if (a <= 0 || pts.length < 3) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(from[0], from[1], to[0], to[1]);
  g.addColorStop(0, rgba(C.lampHot, 0.22 * a)); g.addColorStop(1, rgba(C.lamp, 0.07 * a));
  c.fillStyle = g; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill();
  c.restore();
}
// 光线：从 a 到 b，只画到 s（0..1），终点落一个小亮点
export function ray(c, a, b, s, alpha, dash = true) {
  if (s <= 0 || alpha <= 0) return;
  const e = [lerp(a[0], b[0], s), lerp(a[1], b[1], s)];
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lampHot, 0.75 * alpha); c.lineWidth = 1.6;
  if (dash) c.setLineDash([7, 7]);
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(e[0], e[1]); c.stroke();
  c.setLineDash([]); c.fillStyle = rgba(C.lampHot, 0.95 * alpha); c.beginPath(); c.arc(e[0], e[1], 3.4, 0, Math.PI * 2); c.fill();
  c.restore();
}
// 引线和名字：从物体上的点拉一条折线到名字
export function tag(c, p, q, str, a, align = 'left') {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a; c.strokeStyle = rgba(C.bone, 0.5); c.lineWidth = 1;
  c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.lineTo(q[0] + (align === 'left' ? 24 : -24), q[1]); c.stroke();
  c.fillStyle = C.bone; c.beginPath(); c.arc(p[0], p[1], 3, 0, Math.PI * 2); c.fill(); c.restore();
  text(c, str, q[0] + (align === 'left' ? 34 : -34), q[1] + 11, { size: 30, color: C.bone, align, tracking: 0.06, alpha: a });
}
export function caption(c, s, a) {
  if (a <= 0) return;
  const g = c.createLinearGradient(0, 900, 0, H); g.addColorStop(0, rgba(C.night, 0)); g.addColorStop(1, rgba(C.night, 0.85 * a));
  c.fillStyle = g; c.fillRect(0, 900, W, H - 900);
  text(c, s, CX, 1000, { size: 36, color: C.bone, align: 'center', tracking: 0.04, alpha: a });
}

