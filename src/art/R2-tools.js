// 四 · 皮（R2）里出现的几件家伙：刮刀、描笔、刻刀、色刷、熨斗、缀针。
// 都画成暗剪影加一点暖边——灯在皮后面，家伙从前面进场，所以在透光的皮上是暗的。
// 坐标是亮子里的屏幕坐标；角度 a 是「家伙朝哪边」。只给 R2 用，别人不引。
import { lerp, TAU } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { strokeOutline, addPoly } from '../engine/paint.js';

// 以 (x,y) 为尖，沿 a 方向 u、垂直方向 v 取点
const V = (x, y, a, u, v) => [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v];
const taper = (c, pts, w0, w1, color, alpha = 1) => { if (alpha <= 0) return; c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0, w1, u)))); c.restore(); };

// 刮刀：一片斜口刀，柄往右上出画
export function scraper(c, x, y, a, o = {}) {
  const { alpha = 1, s = 1 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha;
  const blade = [V(x, y, a, 0, 0), V(x, y, a, 28 * s, 30 * s), V(x, y, a, -38 * s, 26 * s), V(x, y, a, -32 * s, 0)];
  c.fillStyle = '#241c14'; c.fill(addPoly(new Path2D(), blade));
  c.strokeStyle = rgba(C.lampHot, 0.7); c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(...V(x, y, a, 0, 0)); c.lineTo(...V(x, y, a, 28 * s, 30 * s)); c.stroke();
  taper(c, [V(x, y, a, -32 * s, 8 * s), V(x, y, a, -84 * s, 20 * s), V(x, y, a, -150 * s, 30 * s)], 18 * s, 13 * s, rgba('#14100b', 0.95));
  c.restore();
}

// 描笔：细杆，笔尖一点亮
export function pen(c, x, y, a, o = {}) {
  const { alpha = 1, s = 1 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha;
  taper(c, [V(x, y, a, 0, 0), V(x, y, a, -52 * s, 6 * s), V(x, y, a, -104 * s, 14 * s)], 4 * s, 8 * s, rgba('#1b1510', 0.96));
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = rgba(C.lampHot, 0.9); c.beginPath(); c.arc(x, y, 4.5 * s, 0, TAU); c.fill();
  c.restore();
}

// 刻刀：暗刀身、亮刃、刀尖一点热
export function knife(c, x, y, a, o = {}) {
  const { alpha = 1, s = 1, hot = 1 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha; c.lineCap = 'round';
  c.strokeStyle = '#1b1410'; c.lineWidth = 17 * s;
  c.beginPath(); c.moveTo(x, y); c.lineTo(...V(x, y, a, 78 * s, 96 * s)); c.stroke();
  c.strokeStyle = '#e6d6b4'; c.lineWidth = 8 * s;
  c.beginPath(); c.moveTo(...V(x, y, a, 78 * s, 96 * s)); c.lineTo(...V(x, y, a, 168 * s, 214 * s)); c.stroke();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = rgba(C.lampHot, 0.95 * hot); c.beginPath(); c.arc(x, y, 8 * s, 0, TAU); c.fill();
  c.restore();
}

// 色刷：柄加一小片刷毛，刷毛带着正刷的颜色
export function brush(c, x, y, a, col, o = {}) {
  const { alpha = 1, s = 1 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha;
  const n = [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)];
  const bristles = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, w = (t - 0.5) * 46 * s; bristles.push([x + n[0] * w, y + n[1] * w, (0.6 + 0.4 * Math.abs(1 - 2 * t))]); }
  bristles.sort((A, B) => B[2] - A[2]);
  c.fillStyle = rgba(col, 0.95);
  for (const b of bristles) c.fillRect(b[0] - 3 * s, b[1] - 3 * s, 7 * s, 7 * s);
  c.fillStyle = rgba(col, 1); c.fillRect(x - 14 * s, y - 6 * s, 30 * s, 12 * s);
  taper(c, [V(x, y, a, -12 * s, 0), V(x, y, a, -80 * s, 10 * s), V(x, y, a, -175 * s, 26 * s)], 14 * s, 10 * s, rgba('#171209', 0.96));
  c.restore();
}

// 熨斗：上宽下窄的一坨铁，底板发亮，柄是一个弧
export function iron(c, x, y, a, o = {}) {
  const { alpha = 1, s = 1, hot = 0 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(a); c.scale(s, s);
  c.fillStyle = '#20180f';
  c.beginPath(); c.moveTo(-92, 0); c.lineTo(92, 0); c.lineTo(70, -54); c.lineTo(-70, -54); c.closePath(); c.fill();
  c.fillStyle = rgba(C.lampHot, 0.55 + 0.3 * hot); c.fillRect(-92, -5, 184, 8);
  c.fillStyle = '#171008'; c.fillRect(-56, -54, 112, 12);
  c.strokeStyle = '#20180f'; c.lineWidth = 12; c.beginPath(); c.moveTo(-34, -50); c.lineTo(-20, -104); c.lineTo(20, -104); c.lineTo(34, -50); c.stroke();
  c.restore();
}

// 缀针：一根细针带一截线
export function needle(c, x, y, a, o = {}) {
  const { alpha = 1, s = 1 } = o; if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha; c.lineCap = 'round';
  c.strokeStyle = '#e6d6b4'; c.lineWidth = 3.4 * s;
  c.beginPath(); c.moveTo(x, y); c.lineTo(...V(x, y, a, 130 * s, 130 * s)); c.stroke();
  c.strokeStyle = rgba('#1b1410', 0.9); c.lineWidth = 2 * s;
  c.beginPath(); c.moveTo(x, y);
  for (let i = 0; i <= 16; i++) { const t = i / 16; c.lineTo(...V(x, y, a, -30 * s - 90 * s * t, 40 * s * Math.sin(t * 4))); }
  c.stroke();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = rgba(C.lampHot, 0.8); c.beginPath(); c.arc(x, y, 3.6 * s, 0, TAU); c.fill();
  c.restore();
}
