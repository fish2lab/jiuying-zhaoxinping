// 镂空：刻刀在皮上留下的孔。载入时按种子生成一次，存成点列，之后只做变换。
// 东北影的刀法粗犷，孔大、线硬，所以这里的纹样都是粗的弯月、圆点和折线，不做细如发丝的花。
import { TAU, rng, lerp } from '../engine/time.js';
import { strokeOutline, circle } from '../engine/paint.js';

export function inside(poly, x, y) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}
const distSeg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
};
// 孔离外轮廓至少 margin，刀口不会把皮刻断
function fits(poly, hole, margin) {
  for (const p of hole) {
    if (!inside(poly, p[0], p[1])) return false;
    for (let i = 0; i < poly.length; i++) if (distSeg(p, poly[i], poly[(i + 1) % poly.length]) < margin) return false;
  }
  return true;
}

// 云纹：一条收紧的螺线，刻成两头尖的弯月槽
export function cloudCurl(cx, cy, r, dir = 1, rot = 0, w = 0.22) {
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const u = i / 26, a = rot + dir * u * TAU * 0.95, rr = r * (1 - 0.72 * u);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return strokeOutline(pts, u => r * w * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.6);
}
// 弯月槽：沿圆弧的两头尖长孔（水波、鳞、衣褶）
export function crescent(cx, cy, r, a0, a1, w) {
  const pts = []; for (let i = 0; i <= 18; i++) { const a = lerp(a0, a1, i / 18); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return strokeOutline(pts, u => w * Math.sin(Math.PI * u) + 0.4);
}
export const dot = (cx, cy, r) => circle(cx, cy, r, 14);

// 在多边形里铺一种纹样。kind: 'cloud' | 'wave' | 'dots' | 'scale'；返回孔的点列数组
export function fill(poly, kind, o = {}) {
  const { seed = 1, size = 16, margin = 5, density = 1 } = o, R = rng(seed), out = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const step = size * 2.1 / Math.sqrt(density);
  for (let y = y0 + step / 2, row = 0; y < y1; y += step * 0.87, row++) {
    for (let x = x0 + (row % 2 ? step / 2 : 0); x < x1; x += step) {
      const jx = x + (R() - 0.5) * step * 0.3, jy = y + (R() - 0.5) * step * 0.3;
      let hole;
      if (kind === 'cloud') hole = cloudCurl(jx, jy, size * (0.8 + 0.3 * R()), R() < 0.5 ? 1 : -1, R() * TAU);
      else if (kind === 'wave') hole = crescent(jx, jy + size * 0.5, size, Math.PI * 1.15, Math.PI * 1.85, size * 0.32);
      else if (kind === 'scale') hole = crescent(jx, jy, size * 0.8, Math.PI * 0.15, Math.PI * 0.85, size * 0.3);
      else hole = dot(jx, jy, size * (0.28 + 0.12 * R()));
      if (fits(poly, hole, margin)) out.push(hole);
    }
  }
  return out;
}
