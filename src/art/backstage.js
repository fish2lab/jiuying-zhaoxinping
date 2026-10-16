// 后台：从亮子背面斜上方看的立体场景（R3d、Z2 共用）。
// 世界坐标约定见 src/engine/space.js：x 是光轴，布在 x=0，观众在正 x。镜头在负 x 一侧，看到的是布的背面：
// 布上发光的影人在后，艺人在前。艺人画成侧身的剪影，贴在一块竖直的平面上（和影人同一种画法：
// 一整块近黑的平面形，朝灯的一侧描一道暖边），胳膊按两节骨头算到手上，手攥着一把签，签伸到布上影人的着力点。
import { clamp, lerp, TAU } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { layer, addPoly, strokeOutline, circle } from '../engine/paint.js';
import { cloth as clothFill, flame, lampGlow } from '../engine/light.js';
import { view, onPlane, axisPlane, planePt, line3 } from '../engine/space.js';
import { box, frame as frameAt, LINE } from './bench.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { POSE_STAND } from './stage.js';

// 场景：布（x=0 的一块平面）、吊在布后上方的灯、地面。影人贴着布，艺人站在布的背面一侧。
// 布沿 z 居中（left = -w/2），下沿固定在 y = 300（top = 300 + h），所以改 w / h 只动上沿和两侧。
// 灯在 x = -300：比艺人站的那块平面（-200）更靠后，所以从人背后的镜头看，灯在人之前，人是逆光剪影。
export const SC = {
  cloth: { left: -400, top: 900, w: 800, h: 600 },
  lamp: [-300, 770, 0],
  K: 1.3,                                       // 布贴图每世界单位几个像素
  fig: { x: -6, u: 400, feet: 540, s: 0.3 },   // 影人：离布 x、平面上的位置（u 从布左缘算）与身高
};
export const CAM = { yaw: Math.PI - 0.80, pitch: 0.20, z: 1.25, at: [-170, 500, -90] };
export const VIEW = (cam = CAM) => view(cam);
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
  cache = { pw, ph, K, PAD, cl: layer(pw, ph), figs: [] };
  return cache;
}
// 每个影人一张贴图层（影人画在这层）和一张半影采样层；按需分配，只挂一个影人时只用到第 0 张
function figLayer(i) {
  const A = art();
  return A.figs[i] || (A.figs[i] = { fig: layer(A.pw + 2 * A.PAD, A.ph + 2 * A.PAD), acc: layer(A.pw + 2 * A.PAD, A.ph + 2 * A.PAD) });
}
// 一个影人画进它自己的贴图层（透明底，乘到布上就是影子）；pose 每帧都可能变，所以每帧重画这一张。
// spec：{ u, feet, s, pose, flip }，u / feet 是影人根落在布贴图上的位置，flip 是水平镜像（影人转过身）。
function figure(spec, L) {
  const A = art(), g = L.fig.c, n = A.pw + 2 * A.PAD, m = A.ph + 2 * A.PAD;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.fillStyle = '#fff'; g.fillRect(0, 0, n, m);
  g.setTransform(A.K, 0, 0, A.K, A.PAD, A.PAD);
  const M = solve({ x: spec.u, y: spec.feet, s: spec.s, a: spec.pose, flip: spec.flip });
  drawPuppet(g, M, { color: 1 });
  return M;
}
// 布的贴图：灯照亮的布，再逐个乘上按几何光学投过来的影人（各自绕灯的垂足放大 m、半影宽 w）。
// specs 是一组影人，每个按自己的离布距离 x 采样半影，依次 multiply 到布上（多个影人互不重叠时即并集）。
function clothTex(specs, o = {}) {
  const A = art(), { K, pw, ph } = A, { k = 1, d = 0, blurK = 1, alpha = 1 } = o;
  const g = A.cl.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.setTransform(K, 0, 0, K, 0, 0); clothFill(g, UL, VL, k, [0, 0, SC.cloth.w, SC.cloth.h], { spread: 0.9, weaveAlpha: 0.24 });
  const Ms = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i], L = figLayer(i);
    Ms.push(figure(sp, L));
    if (alpha <= 0) continue;
    const x = sp.x, m = mOf(x - d), w = (22 * (d - x)) / (D + x - d) * blurK;
    const a = L.acc.c, n = w * K < 0.75 ? 1 : 14, Lx = UL * K, Ly = VL * K;
    a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.fillStyle = '#000'; a.fillRect(0, 0, pw + 2 * A.PAD, ph + 2 * A.PAD);
    a.globalCompositeOperation = 'lighter'; a.globalAlpha = 1 / n;
    for (let j = 0; j < n; j++) {
      const r = n === 1 ? 0 : (w * K / 2) * Math.sqrt((j + 0.5) / n), t = j * 2.39996;
      a.setTransform(m, 0, 0, m, (Lx + A.PAD) * (1 - m) + r * Math.cos(t), (Ly + A.PAD) * (1 - m) + r * Math.sin(t));
      a.drawImage(L.fig.cv, 0, 0);
    }
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L.acc.cv, -A.PAD, -A.PAD);
  }
  return { tex: A.cl.cv, Ms };
}

// ---------- 艺人：侧身剪影 ----------
// 局部坐标：原点在脚下，X 朝脸的方向，Y 朝上（世界单位）。画到平面上时 canvas 的 y 朝下，所以 Y 取负。
const v2 = (x, y) => [x, y], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sc2 = (a, k) => [a[0] * k, a[1] * k];
const dir = th => [Math.sin(th), Math.cos(th)];            // th=0 朝上，正值朝前倾
const flipY = pts => pts.map(p => [p[0], -p[1]]);
function ik(S, T, l1, l2) {                                  // 两节骨头，肘弯在下方；够不着就伸直
  const dx = T[0] - S[0], dy = T[1] - S[1], d = Math.min(Math.hypot(dx, dy), (l1 + l2) * 0.995), b = Math.atan2(dy, dx);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const E1 = add(S, [l1 * Math.cos(b + a), l1 * Math.sin(b + a)]), E2 = add(S, [l1 * Math.cos(b - a), l1 * Math.sin(b - a)]);
  const E = E1[1] < E2[1] ? E1 : E2, Wr = add(S, [d * Math.cos(b), d * Math.sin(b)]);
  return { E, W: Wr };
}
const thick = (pts, w0, w1) => strokeOutline(flipY(pts), u => lerp(w0, w1, u));
// 攥着签的拳（局部坐标，腕在原点，沿 +X 朝手指方向）：手背一道弧，四个指节在下面排成一列凸起，拇指压在上面
function fist(path, Wp, ang, s, curl) {
  const co = Math.cos(ang), si = Math.sin(ang), P = (x, y) => [Wp[0] + co * x * s - si * y * s, -(Wp[1] + si * x * s + co * y * s)];
  // 手掌：一块圆角的楔形
  path.push([P(-0.1, 0.32), P(0.55, 0.42), P(0.95, 0.30), P(1.05, 0.0), P(0.95, -0.35), P(0.2, -0.42), P(-0.1, -0.30)]);
  // 四个指节：在拳的前下方排成一列小圆，凸起之间就是指缝
  for (let i = 0; i < 4; i++) {
    const cu = curl * Math.sin(i * 1.3 + 0.4) * 0.06, cx = 0.98 - i * 0.24 + cu, cy = -0.42 - 0.05 * Math.sin(i * 0.9);
    const p = P(cx, cy); path.push(circle(p[0], p[1], 0.15 * s, 14));
  }
  // 拇指：从掌根斜着搭到指节上面
  path.push(strokeOutline([P(0.15, 0.30), P(0.65, 0.38), P(1.08, 0.14)], u => lerp(0.24, 0.18, u) * s));
}

// o：foot 世界点；fwd 脸朝的世界方向（单位向量，水平）；h 身高；lean 上身前倾；stoop 低头；
// hands 两只手的世界目标；curl 指头的动；stride 走路的步子（-1..1）；lamp 灯的世界点（决定暖边在哪一侧）
export function performer(c, V, o) {
  const { foot, fwd = [1, 0, 0], h = 560, lean = 0.14, stoop = 0.1, hands = [], curl = [0, 0], stride = 0, nod = 0, alpha = 1, lamp = SC.lamp } = o;
  const toLocal = p => [(p[0] - foot[0]) * fwd[0] + (p[2] - foot[2]) * fwd[2], p[1]];
  const toWorld = q => [foot[0] + fwd[0] * q[0], q[1], foot[2] + fwd[2] * q[0]];
  const hip = v2(0.02 * h, 0.52 * h), S = add(hip, sc2(dir(lean), 0.30 * h)), neck = add(S, sc2(dir(lean + 0.25), 0.055 * h));
  const hd = add(neck, sc2(dir(lean * 0.5 + stoop + nod), 0.075 * h));
  const body = [], arms = [], fists = [];
  // 腿：一前一后，走路时交替
  const st = 0.11 * h * stride;
  for (const [ax, kx] of [[-0.03 * h + st, 0.0], [0.08 * h - st, 0.03 * h]]) {
    const A = v2(ax, 0.05 * h), K = v2(lerp(hip[0], ax, 0.5) + kx, 0.27 * h);
    body.push(thick([v2(hip[0], hip[1] + 0.02 * h), K, A], 0.12 * h, 0.065 * h));
    body.push(flipY([v2(ax - 0.05 * h, 0), v2(ax + 0.12 * h, 0), v2(ax + 0.11 * h, 0.025 * h), v2(ax + 0.03 * h, 0.06 * h), v2(ax - 0.04 * h, 0.065 * h)]));
  }
  // 躯干：背后一条直线、胸前一道弧（侧影的胸和肚子）
  const L = dir(lean), N = [L[1], -L[0]];                    // N 指向身后
  const T = u => add(hip, sc2(L, u * 0.31 * h));
  body.push(flipY([
    add(T(0), sc2(N, 0.085 * h)), add(T(0.5), sc2(N, 0.075 * h)), add(T(0.92), sc2(N, 0.07 * h)), add(T(1.0), sc2(N, 0.03 * h)),
    add(T(1.0), sc2(N, -0.05 * h)), add(T(0.78), sc2(N, -0.085 * h)), add(T(0.45), sc2(N, -0.075 * h)), add(T(0.1), sc2(N, -0.07 * h)), add(T(-0.06), sc2(N, -0.04 * h)),
  ]));
  body.push(thick([S, neck], 0.06 * h, 0.05 * h));
  // 头：后脑一团、脸前额头到下巴一条斜线、鼻尖一点
  const hf = sc2(dir(Math.PI / 2 + lean * 0.5 + stoop + nod), 1), hu = sc2(dir(lean * 0.5 + stoop + nod), 1);
  const HP = (f, u) => add(hd, add(sc2(hf, f * h), sc2(hu, u * h)));
  body.push(flipY(circle(hd[0], hd[1], 0.058 * h, 28)));
  body.push(flipY([HP(0.0, 0.056), HP(0.05, 0.046), HP(0.064, 0.02), HP(0.066, 0.006), HP(0.094, -0.014), HP(0.068, -0.024), HP(0.07, -0.034), HP(0.062, -0.044), HP(0.064, -0.054), HP(0.045, -0.07), HP(0.0, -0.066)]));
  // 胳膊与手
  const out = [];
  hands.forEach((hw, i) => {
    const Sj = add(S, sc2(N, i ? 0.01 * h : -0.012 * h)), tgt = toLocal(hw);
    const { E, W: Wr } = ik(Sj, tgt, 0.19 * h, 0.18 * h);
    arms.push(thick([Sj, E], 0.075 * h, 0.06 * h)); arms.push(thick([E, Wr], 0.058 * h, 0.045 * h));
    const ang = Math.atan2(Wr[1] - E[1], Wr[0] - E[0]);
    fist(fists, Wr, ang, 0.075 * h, curl[i] || 0);
    out.push(toWorld([Wr[0] + Math.cos(ang) * 0.04 * h, Wr[1] + Math.sin(ang) * 0.04 * h]));
  });
  // 暖边：同一块剪影先用灯色画一遍，往灯那边挪一点，再压上近黑的那一块，露出来的就是朝灯那一侧的边
  const Lp = toLocal(lamp), ctr = add(hip, sc2(L, 0.25 * h)), lv = [Lp[0] - ctr[0], -(Lp[1] - ctr[1])], ll = Math.hypot(lv[0], lv[1]) || 1;
  const rim = sc2(lv, 0.009 * h / ll);
  // 每一块单独填（几块叠在一起时绕向不同，并成一条路径会互相抠掉）
  const fillAll = (polys, col, dx, dy) => { c.fillStyle = col; c.save(); c.translate(dx, dy); for (const q of polys) c.fill(addPoly(new Path2D(), q)); c.restore(); };
  const paint = (P, rimA) => {
    if (rimA > 0) { fillAll(P, rgba(C.lamp, rimA * alpha), rim[0], rim[1]); }
    fillAll(P, rgba(C.night, alpha), 0, 0);
  };
  const draw = (fn) => onPlane(c, V, foot, [fwd[0], 0, fwd[2]], [0, -1, 0], fn);
  draw(() => { paint(body.concat(arms), 0.6); });
  return { hands: out, drawHands: () => draw(() => { paint(fists, 0.75); paint(arms, 0); }) };
}

// 一根签：从影人的着力点（世界）到手（世界），再从手后面露出一小截。近黑的竹签，逆光下一道亮边。
export function rod3(c, V, from, to, o = {}) {
  const { alpha = 1, w0 = 2.4, w1 = 4.2, tail = 0.12 } = o;
  if (alpha <= 0.01) return;
  const a = V.P(from), b0 = V.P(to), b = [b0[0] + (b0[0] - a[0]) * tail, b0[1] + (b0[1] - a[1]) * tail], s = V.z;
  c.save(); c.globalAlpha = alpha;
  c.fillStyle = rgba(C.night, 0.92);
  c.fill(addPoly(new Path2D(), strokeOutline([a, [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)], b], u => lerp(w0, w1, u) * s)));
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
  g.addColorStop(0, rgba(C.lamp, 0.05)); g.addColorStop(0.6, rgba(C.lamp, 0.22)); g.addColorStop(1, rgba(C.lampHot, 0.3));
  c.strokeStyle = g; c.lineWidth = 1.1 * s; c.lineCap = 'round';
  c.beginPath(); c.moveTo(a[0], a[1] - 1); c.lineTo(b[0], b[1] - 1); c.stroke();
  c.restore();
}

// 吊灯：一根吊绳、一只灯碗、火苗
function hangLamp(c, V, t, k, L3) {
  const [x, y, z] = L3;
  c.strokeStyle = LINE(0.7); c.lineWidth = 1; line3(c, V, [x, y - 20, z], [x, 1600, z]); c.stroke();
  box(c, V, [x - 30, y - 30, z - 30], [x + 30, y - 12, z + 30], 1);
  const p = V.P([x, y, z]), f = flame(t);
  if (k > 0) {
    lampGlow(c, p[0], p[1], 1100 * V.z, 0.16 * k * f.k);                       // 灯照着屋里，背景是一片暖的暗
    lampGlow(c, p[0] + f.dx * 0.5, p[1] + f.dy * 0.5, 190 * V.z, 0.85 * k * f.k, { tight: 0.5, core: 0.07 });
    lampGlow(c, p[0], p[1], 40 * V.z, k * f.k, { tight: 0.9, core: 0.3 });
  }
}

// ---------- 场景 ----------
// 先画布和灯，返回 V、每个影人的矩阵和签的着力点（世界），镜头文件再画艺人、签、手。
// 不传 figs 时画原来那一个影人（SC.fig + o.pose），传 figs 时每个带自己的 x / u / feet / s / pose（可带 flip）。
export function backstage(c, ctx, o = {}) {
  const { pose = POSE_STAND, k = 1, cam = CAM, figs } = o;
  const V = VIEW(cam), t = ctx.t, f = flame(t), L3 = [SC.lamp[0], SC.lamp[1] + f.dy, SC.lamp[2] + f.dx];
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  box(c, V, [-1100, -30, -900], [160, 0, 700], 1, 1.1);
  const specs = figs
    ? figs.map(sp => ({ x: sp.x ?? SC.fig.x, u: sp.u, feet: sp.feet ?? SC.fig.feet, s: sp.s ?? SC.fig.s, pose: sp.pose ?? pose, flip: sp.flip }))
    : [{ x: SC.fig.x, u: SC.fig.u, feet: SC.fig.feet, s: SC.fig.s, pose }];
  const { tex, Ms } = clothTex(specs, { k });
  frameAt(c, V, 1, SC.cloth);
  axisPlane(c, V, 0, SC.cloth.left, SC.cloth.top, () => c.drawImage(tex, 0, 0, SC.cloth.w, SC.cloth.h));
  hangLamp(c, V, t, k, L3);
  const out = specs.map((sp, i) => {
    const A = rodAnchors(Ms[i]), anchors = {};
    for (const key of ['neck', 'handFront', 'handBack']) anchors[key] = at(sp.x, A[key][0], A[key][1]);
    return { M: Ms[i], anchors, spec: sp };
  });
  return { V, M: out[0].M, anchors: out[0].anchors, figs: out, lamp: L3 };
}
void TAU;
