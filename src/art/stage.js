// 亮子上的一台戏：布、影人、签。A0、A2、A3、B1 共用，保证几段之间灯位、布色、影人比例一致。
import { clamp, lerp, EASE } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { cloth, flame, optics } from '../engine/light.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { strokeOutline, addPoly } from '../engine/paint.js';

// 灯在布上的投影点、影人的标准站位、三根签的下端（伸出画面，扦手在下面）
export const LAMP = { x: 1060, y: 470, s: 44 };        // s：灯焰宽（像素），决定半影
export const STAND = { x: 1330, y: 1012, s: 0.78 };
export const ROD_FOOT = { neck: [1420, 1500], handFront: [1150, 1560], handBack: [1640, 1520] };

// 站姿：前手指向前方（东北影武生的常见亮相），后手垂着；腿交给 lag
export const POSE_STAND = { chest: 0, head: 0, armFrontU: 0.5, armFrontF: 0.62, handFront: 0.15, armBackU: -0.22, armBackF: -0.28, handBack: 0, legFront: 0.1, legBack: -0.09, skirt: 0 };

// 影子点：影人在离布 d（D=1）处时，影人空间的点 p 落在布上的位置
export const project = (p, m, L = LAMP) => [L.x + (p[0] - L.x) * m, L.y + (p[1] - L.y) * m];

// 一根签：top 是着力点，foot 是下端；离布越远（往下）影子越虚，所以下端更宽更淡
export function rod(c, top, foot, o = {}) {
  const { alpha = 1, w0 = 5, w1 = 11 } = o;
  if (alpha <= 0) return;
  const pts = [top, [lerp(top[0], foot[0], 0.5), lerp(top[1], foot[1], 0.5)], foot];
  c.save(); c.globalCompositeOperation = 'multiply';
  const g = c.createLinearGradient(top[0], top[1], foot[0], foot[1]);
  g.addColorStop(0, rgba('#2a2018', 0.92 * alpha)); g.addColorStop(1, rgba('#2a2018', 0.35 * alpha));
  c.fillStyle = g; c.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0, w1, u))));
  const h = c.createLinearGradient(top[0], top[1], foot[0], foot[1]);
  h.addColorStop(0, rgba('#2a2018', 0.1 * alpha)); h.addColorStop(1, rgba('#2a2018', 0.12 * alpha));
  c.fillStyle = h; c.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0 + 6, w1 + 26, u))));
  c.restore();
}

// stage：画一整台。o.pose 是关节角，o.d 是影人离布的距离（0..0.9，D=1），o.k 是灯的亮度，
// o.rods 是三根签的显示程度或自定义端点，o.dy 是整台的竖向位移（镜头上摇时用）
// 待机的小动作（灯焰、呼吸、飘带）按全片时间 ctx.t 走，段与段相接时不会跳。
export function stage(c, ctx, o = {}) {
  const t = ctx.t, { pose: pose0 = POSE_STAND, d = 0, k = 1, alpha = 1, root = STAND, rods = {}, dy = 0, extra = null, ribbon: rib = 0, legs = 0, colorAmt = 1 } = o;
  const pose = { ...pose0, chest: (pose0.chest || 0) + 0.012 * Math.sin(t * 0.9) }, ribbon = rib + 0.15 * Math.sin(t * 1.3);
  const f = flame(t), L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy + dy };
  cloth(c, L.x, L.y, k * f.k, [0, 0, W, H], { spread: 1.15 });
  const { m, w } = optics(1, d, LAMP.s);
  const M = solve({ x: root.x, y: root.y + dy, s: root.s, a: { ...pose, legFront: (pose.legFront || 0) + legs, legBack: (pose.legBack || 0) - legs * 0.8 } });
  if (alpha > 0) {
    const g = ctx.P.begin(ctx.scale);
    drawPuppet(g, M, { alpha, t, ribbon, color: colorAmt, extra });
    ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  }
  const A = rodAnchors(M), out = {};
  for (const key of ['neck', 'handFront', 'handBack']) {
    const r = rods[key]; if (r === undefined || r === 0) continue;
    const spec = typeof r === 'number' ? { alpha: r } : r;
    const top = spec.top || project(A[key], m, L), foot = spec.foot || [ROD_FOOT[key][0], ROD_FOOT[key][1] + dy];
    rod(c, top, foot, { alpha: spec.alpha ?? 1 });
    out[key] = { top, foot };
  }
  return { M, anchors: A, m, L, rods: out };
}

// 欠驱动的胳膊：签松开后，胳膊从 a0 落向垂直，阻尼摆
export function dropArm(a0, t, f = 0.9, z = 0.18) {
  if (t <= 0) return a0;
  const w = 2 * Math.PI * f;
  return a0 * Math.exp(-z * w * t) * Math.cos(w * Math.sqrt(1 - z * z) * t);
}
