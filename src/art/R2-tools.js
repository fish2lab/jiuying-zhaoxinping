// 四 · 皮（R2）里出现的几件家伙：刮刀、描笔、刻刀、色刷、熨斗、缀针。
// 灯在皮后面，家伙从前面进场，所以在透光的皮上是剪影：暗木柄、铁刃，骨色细线勾边，刃口一条亮线。
// 每件都在自己的坐标里画：尖（刃口）在原点，柄沿 +x 伸出去；(x,y) 是尖在屏幕上的位置，a 是柄的朝向。
import { TAU } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
import { LINE } from './bench.js';

const STEEL = mixHex(C.night2, C.bone, 0.32), WOOD = C.night2, EDGE = rgba(C.bone, 0.85);
function shape(c, pts, fill, line = LINE(1.6), lw = 1.2) {
  c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = lw; c.stroke();
}
function seg(c, a, b, color, lw) { c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
// 柄：从 x0 到 x1，粗 w，尾端圆头；箍在 x0 处
function handle(c, x0, x1, w, ring = true) {
  const h = w / 2, pts = [[x0, -h * 0.85], [x0 + (x1 - x0) * 0.35, -h], [x1 - h, -h * 0.9]];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; pts.push([x1 - h + Math.cos(a) * h * 0.9, Math.sin(a) * h * 0.9]); }
  pts.push([x1 - h, h * 0.9], [x0 + (x1 - x0) * 0.35, h], [x0, h * 0.85]);
  shape(c, pts, WOOD);
  if (ring) { shape(c, [[x0 - 8, -h * 0.8], [x0 + 2, -h * 0.8], [x0 + 2, h * 0.8], [x0 - 8, h * 0.8]], STEEL); }
}
function begin(c, x, y, a, o) { c.save(); c.globalAlpha = o.alpha ?? 1; c.translate(x, y); c.rotate(a); const s = o.s ?? 1; c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round'; }

// 刮刀：一片宽的弧口铁刃，刃口横着贴在皮上，柄从刃背伸出去
export function scraper(c, x, y, a, o = {}) {
  if ((o.alpha ?? 1) <= 0) return; begin(c, x, y, a, o);
  shape(c, [[0, -34], [6, -36], [38, -12], [44, -6], [44, 6], [38, 12], [6, 36], [0, 34], [-3, 0]], STEEL);
  seg(c, [-1, -32], [-2, 32], EDGE, 2);
  handle(c, 52, 190, 22);
  c.restore();
}
// 描笔：竹杆，锥形笔头蘸墨
export function pen(c, x, y, a, o = {}) {
  if ((o.alpha ?? 1) <= 0) return; begin(c, x, y, a, o);
  shape(c, [[0, 0], [10, -3], [24, -5], [26, 0], [24, 5], [10, 3]], C.black);
  handle(c, 34, 200, 10);
  for (const xx of [90, 150]) seg(c, [xx, -5], [xx, 5], LINE(1.6), 1);
  c.restore();
}
// 刻刀：细长斜口刀，刀尖着皮；刃口一条亮线，柄上缠线
export function knife(c, x, y, a, o = {}) {
  if ((o.alpha ?? 1) <= 0) return; begin(c, x, y, a, o);
  shape(c, [[0, 0], [52, -7], [60, -6], [60, 6], [52, 6]], STEEL);
  seg(c, [1, 0.5], [50, 5.5], EDGE, 1.6);
  handle(c, 68, 210, 15);
  for (let xx = 80; xx < 120; xx += 6) seg(c, [xx, -7], [xx + 3, 7], LINE(1.2), 1);
  c.restore();
}
// 色刷：扁刷头带着正在刷的颜色
export function brush(c, x, y, a, col, o = {}) {
  if ((o.alpha ?? 1) <= 0) return; begin(c, x, y, a, o);
  shape(c, [[0, -20], [30, -14], [30, 14], [0, 20], [-3, 0]], rgba(col, 0.95));
  for (let v = -14; v <= 14; v += 7) seg(c, [3, v * 1.2], [28, v * 0.85], rgba(C.night, 0.35), 1);
  shape(c, [[30, -15], [42, -14], [42, 14], [30, 15]], STEEL);
  handle(c, 42, 210, 12, false);
  c.restore();
}
// 熨斗：铁底板贴着皮，上面一道木柄；底板烧热了边上发亮
export function iron(c, x, y, a, o = {}) {
  if ((o.alpha ?? 1) <= 0) return;
  const { hot = 0 } = o; c.save(); c.globalAlpha = o.alpha ?? 1; c.translate(x, y); c.rotate(a); c.scale(o.s ?? 1, o.s ?? 1); c.lineJoin = 'round';
  shape(c, [[-96, 0], [96, 0], [84, -16], [60, -50], [-70, -50], [-90, -16]], STEEL);
  seg(c, [-94, -1], [94, -1], rgba(C.lamp, 0.5 + 0.45 * hot), 2.4);
  shape(c, [[-40, -50], [-30, -92], [-20, -92], [-26, -50]], STEEL);
  shape(c, [[26, -50], [20, -92], [30, -92], [40, -50]], STEEL);
  shape(c, [[-44, -112], [44, -112], [48, -102], [44, -90], [-44, -90], [-48, -102]], WOOD);
  c.restore();
}
// 缀针：一根细钢针带一截线
export function needle(c, x, y, a, o = {}) {
  if ((o.alpha ?? 1) <= 0) return; begin(c, x, y, a, o);
  shape(c, [[0, 0], [100, -2.2], [112, -2.6], [112, 2.6], [100, 2.2]], STEEL, EDGE, 1);
  c.strokeStyle = C.night; c.lineWidth = 1.2; c.beginPath(); c.ellipse(106, 0, 3.5, 1.2, 0, 0, TAU); c.stroke();
  c.strokeStyle = rgba(C.bone, 0.6); c.lineWidth = 1.2; c.beginPath(); c.moveTo(108, 0);
  for (let i = 0; i <= 16; i++) { const t = i / 16; c.lineTo(108 + 80 * t, 26 * Math.sin(t * 4) + 30 * t); }
  c.stroke();
  c.restore();
}
