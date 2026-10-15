// 后台：从亮子背面斜上方看的立体场景（R3d、Z2 共用）。
// 世界坐标约定见 src/engine/space.js：x 是光轴，灯在负 x，布在 x=0，观众在正 x。这里镜头在负 x 一侧，
// 所以看到的是布的背面：前景是逆光里的艺人（近黑的剪影，边缘一圈琥珀），中景是布上发光的影人，
// 灯在布后偏上，签从影人的着力点斜着伸到艺人手里。画具（导轨、亮子框、油灯）在 src/art/bench.js。
import { clamp, lerp, ramp, EASE, TAU, hash } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { layer, addPoly, strokeOutline } from '../engine/paint.js';
import { cloth as clothFill, flame, lampGlow } from '../engine/light.js';
import { view, axisPlane, planePt, poly3, line3 } from '../engine/space.js';
import { box, frame as frameAt, lamp as lampAt, LINE, LINE_SOFT } from './bench.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { POSE_STAND } from './stage.js';

// 场景：布（x=0 的一块平面）、灯、地面。影人贴着布，艺人站在布的背面一侧。
export const SC = {
  cloth: { left: -340, top: 660, w: 680, h: 500 },
  lamp: [-560, 700, -60],
  K: 1.3,                                       // 布贴图每世界单位几个像素
  fig: { x: -30, u: 330, feet: 420, s: 0.3 },   // 影人：离布 x、平面上的位置（u 从布左缘算）与身高
};
export const CAM = { yaw: Math.PI - 0.54, pitch: 0.33, z: 0.85, at: [-120, 390, 40], sy: 540 };
export const VIEW = () => view(CAM);
export const at = (x, u, v) => planePt(x, SC.cloth.left, SC.cloth.top, u, v);
// 灯在布面上的垂足（平面坐标）
const UL = SC.lamp[2] - SC.cloth.left, VL = SC.cloth.top - SC.lamp[1];
const D = -SC.lamp[0];
const mOf = x => D / (D + x);

// ---------- 布：贴图（灯照亮的布 × 影人的像），再贴到 x=0 的平面上 ----------
let cache = null;
function art() {
  if (cache) return cache;
  const { w, h } = SC.cloth, K = SC.K, pw = Math.round(w * K), ph = Math.round(h * K), PAD = 90;
  cache = { pw, ph, K, PAD, fig: layer(pw + 2 * PAD, ph + 2 * PAD), acc: layer(pw + 2 * PAD, ph + 2 * PAD), cl: layer(pw, ph) };
  return cache;
}
// 影人画进贴图层（透明底，乘到布上就是影子）；pose 每帧都可能变，所以每帧重画这一张
function figure(pose, s) {
  const A = art(), g = A.fig.c;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.fillStyle = '#fff'; g.fillRect(0, 0, A.pw + 2 * A.PAD, A.ph + 2 * A.PAD);
  g.setTransform(A.K, 0, 0, A.K, A.PAD, A.PAD);
  const M = solve({ x: SC.fig.u, y: SC.fig.feet, s: s || SC.fig.s, a: pose });
  drawPuppet(g, M, { color: 1 });
  return M;
}
// 布的贴图：灯照亮的布，再乘上按几何光学投过来的影人（绕灯的垂足放大 m，半影宽 w）
function clothTex(pose, o = {}) {
  const A = art(), { K, pw, ph } = A, { k = 1, d = 0, blurK = 1, alpha = 1 } = o, M = figure(pose, o.s);
  const x = SC.fig.x, m = mOf(x - d), w = (22 * (d - x)) / (D + x - d) * blurK;
  const g = A.cl.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.setTransform(K, 0, 0, K, 0, 0); clothFill(g, UL, VL, k, [0, 0, SC.cloth.w, SC.cloth.h], { spread: 0.9, weaveAlpha: 0.24 });
  if (alpha > 0) {
    const a = A.acc.c, n = w * K < 0.75 ? 1 : 14, Lx = UL * K, Ly = VL * K;
    a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.fillStyle = '#000'; a.fillRect(0, 0, pw + 2 * A.PAD, ph + 2 * A.PAD);
    a.globalCompositeOperation = 'lighter'; a.globalAlpha = 1 / n;
    for (let i = 0; i < n; i++) {
      const r = n === 1 ? 0 : (w * K / 2) * Math.sqrt((i + 0.5) / n), t = i * 2.39996;
      a.setTransform(m, 0, 0, m, (Lx + A.PAD) * (1 - m) + r * Math.cos(t), (Ly + A.PAD) * (1 - m) + r * Math.sin(t));
      a.drawImage(A.fig.cv, 0, 0);
    }
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(A.acc.cv, -A.PAD, -A.PAD);
  }
  return { tex: A.cl.cv, M };
}

// ---------- 艺人：逆光里的剪影 ----------
// o.hands 是两只手的世界坐标（签的下端就落在那里）；身子按身高画，胳膊从肩到手。
export function performer(c, V, o) {
  const { at: foot, h = 350, hands = [], alpha = 1, lean = 0, seed = 1, sing = 0 } = o;
  if (alpha <= 0.01) return;
  const s = V.z, p = V.P(foot), sc = s;                      // 世界单位 → 屏幕像素
  const up = (dx, dy) => [p[0] + dx * sc, p[1] + dy * sc];    // 局部坐标：x 向右，y 向上
  const hip = 152, sh = 290, headY = 322;
  const limb = (pts, w0, w1) => addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0, w1, u) * sc));
  const body = new Path2D();
  // 腿：两条，微微分开
  body.addPath(limb([up(-26, -hip), up(-30, -4)], 34, 26));
  body.addPath(limb([up(26, -hip), up(30, -4)], 34, 26));
  // 躯干与肩
  body.addPath(limb([up(0, -hip - 6), up(0, -sh)], 62, 52));
  body.addPath(limb([up(-22, -sh + 4), up(22, -sh + 4)], 34, 34));
  // 头（唱歌的时候轻轻点）
  const hd = headY + 5 * Math.sin(sing * 6) * sing;
  const hp = up(0, -hd), headP = new Path2D(); headP.arc(hp[0], hp[1], 25 * sc, 0, TAU); body.addPath(headP);
  // 胳膊：肩 → 肘 → 手，手落在 o.hands 给的位置
  const shoulders = [[-24, -sh + 6], [24, -sh + 6]];
  hands.forEach((hw, i) => {
    const q = V.P(hw), a0 = shoulders[i % 2], S = up(a0[0], a0[1]);
    const ex = lerp(S[0], q[0], 0.5) + (i ? 26 : -26) * sc * 0.6, ey = lerp(S[1], q[1], 0.5) + 16 * sc;
    body.addPath(limb([[S[0], S[1]], [ex, ey], q], 26, 18));
  });
  c.save(); c.globalAlpha = alpha;
  // 逆光：先一团很弱的光晕（光从布那边漏过来），再压上近黑的剪影，最后描一圈琥珀的边
  const gg = c.createRadialGradient(p[0], p[1] - 150 * sc, 20, p[0], p[1] - 150 * sc, 300 * sc);
  gg.addColorStop(0, rgba(C.lamp, 0.10 * alpha)); gg.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = gg; c.fillRect(p[0] - 320 * sc, p[1] - 480 * sc, 640 * sc, 520 * sc);
  c.fillStyle = mixHex(C.night, C.night2, 0.35); c.fill(body);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = rgba(C.lamp, 0.30 * alpha); c.lineWidth = 2.2; c.stroke(body);
  c.strokeStyle = rgba(C.lampHot, 0.16 * alpha); c.lineWidth = 1; c.stroke(body);
  c.restore();
  return { head: up(0, -headY), hands: hands.map(hw => V.P(hw)) };
}

// 一只手：攥着几根签。x, y 是屏幕坐标，s 是尺寸，flip 翻手背，open 0..1 张开程度
export function hand(c, o) {
  const { x, y, s = 130, rot = 0, flip = 1, alpha = 1, open = 0, t = 0, seed = 0, fill = null } = o;
  if (alpha <= 0.01) return;
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.scale(flip * s, s);
  const palm = new Path2D(); palm.roundRect(-0.50, -0.56, 1.00, 1.22, 0.30);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const cu = (0.055 * Math.sin(t * 2.0 + i * 1.4 + seed)) - open * 0.5 * (i / 3);
    const P = new Path2D(); P.roundRect(-0.46 + i * 0.238, -0.66 - cu * 0.4, 0.20, 0.70 + cu, 0.10);
    fingers.push(P);
  }
  const thumb = new Path2D(); thumb.roundRect(0.24, -0.54, 0.28, 0.66, 0.15);
  const all = new Path2D(); all.addPath(palm); for (const P of fingers) all.addPath(P); all.addPath(thumb);
  c.fillStyle = fill || mixHex(C.night, C.night2, 0.35); c.fill(all);
  c.lineJoin = 'round';
  c.strokeStyle = rgba(C.lamp, 0.42); c.lineWidth = 0.028; c.stroke(palm); c.stroke(thumb); for (const P of fingers) c.stroke(P);
  c.restore();
}

// 一根签：从影人的着力点（世界）到手（世界）。近黑的竹签，逆光下一道亮边。
export function rod3(c, V, from, to, o = {}) {
  const { alpha = 1, w0 = 5, w1 = 9 } = o;
  if (alpha <= 0.01) return;
  const a = V.P(from), b = V.P(to), s = V.z;
  const pts = [a, [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)], b];
  c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = 'source-over';
  c.fillStyle = mixHex(C.hide, C.night, 0.55);
  c.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0, w1, u) * s)));
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
  g.addColorStop(0, rgba(C.lamp, 0)); g.addColorStop(0.55, rgba(C.lamp, 0.14 * alpha)); g.addColorStop(1, rgba(C.lampHot, 0.30 * alpha));
  c.strokeStyle = g; c.lineWidth = 2.2 * s; c.lineCap = 'round';
  c.beginPath(); c.moveTo(lerp(a[0], b[0], 0.3), lerp(a[1], b[1], 0.3)); c.lineTo(b[0], b[1]); c.stroke();
  c.restore();
}

// ---------- 场景 ----------
// o.pose：影人的姿态；o.k：灯的亮度；o.people：艺人 [{at, hands, h, sing, alpha}]；o.rods：签的落点（世界坐标数组）
export function backstage(c, ctx, o = {}) {
  const { pose = POSE_STAND, k = 1, alpha = 1, d = 0, s = SC.fig.s, blurK = 1, people = [], rods = [], floor = true } = o;
  const V = VIEW(), t = ctx.t, f = flame(t), L3 = [SC.lamp[0], SC.lamp[1] + f.dy, SC.lamp[2] + f.dx];
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  if (floor) {
    box(c, V, [-900, -30, -520], [140, 0, 520], alpha, 1.1);
    c.save(); c.globalAlpha = alpha;
    c.strokeStyle = LINE(0.7); c.lineWidth = 1.2; line3(c, V, [-860, 0, 0], [100, 0, 0]); c.stroke();
    c.restore();
  }
  // 灯（布后偏上）与它在地面上的光斑
  lampAt(c, V, t, k, alpha, L3);
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * 0.5;
  const lp = V.P([SC.lamp[0], 2, SC.lamp[2]]);
  const lg = c.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 260 * V.z);
  lg.addColorStop(0, rgba(C.lampDeep, 0.16)); lg.addColorStop(1, rgba(C.lampDeep, 0));
  c.fillStyle = lg;
  c.fillRect(lp[0] - 260 * V.z, lp[1] - 90 * V.z, 520 * V.z, 180 * V.z); c.restore();
  // 布：贴图贴在 x=0 的平面上，外面套一圈木框
  const { tex, M } = clothTex(pose, { k, d, s, blurK, alpha: 1 });
  frameAt(c, V, alpha, SC.cloth);
  axisPlane(c, V, 0, SC.cloth.left, SC.cloth.top, () => { c.globalAlpha = alpha; c.drawImage(tex, 0, 0, SC.cloth.w, SC.cloth.h); });
  // 艺人与签
  const A = rodAnchors(M);
  people.forEach(p => performer(c, V, { ...p, alpha: (p.alpha ?? 1) * alpha }));
  const feet = rods.length ? rods : people.map(p => p.hands[0]);
  ['neck', 'handFront', 'handBack'].forEach((key, i) => {
    const to = feet[i % feet.length]; if (!to) return;
    rod3(c, V, at(SC.fig.x, A[key][0], A[key][1]), to, { alpha });
  });
  return { V, M, anchors: A, at, lampPos: L3 };
}
void ramp; void EASE; void clamp; void TAU; void hash; void CX; void H; void rgba; void poly3; void LINE_SOFT;
