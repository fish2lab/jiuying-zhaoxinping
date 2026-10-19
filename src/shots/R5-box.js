// 四 · 箱（R5a、R5b）：头和身子分开放，换着搭。
//
// R5a 影箱：R3a 留下一块亮着的空布，布前摆进一只轴测（正交）的木箱（src/engine/space.js 的 view），箱盖真铰链、会掀开。
//          箱内两格：左格平叠三副没装头的影身，右格平摆十二个头茬。箱外一张空桌子。
//          一只手（src/art/R5-hand.js，带袖口）先从左格捏起最上面那副武生的影身，放到桌上；再回右格捏起武生的盔，
//          对准脖子放下、松手、抬走。手在箱子的同一个空间里，离镜头近就大；捏起的皮随手转，提着时下垂、轻晃。
// R5b 四类角：生、旦、净、丑依次走上同一块布，站定亮相，名字挂在各自身侧。末尾旦净丑退下，生走到布当中，
//          接 P1 正对着亮子的那一帧。
// 原来的 R5c「一路刀法」（64 颗头茬）和 R5d「收」，2026-10-19 撤掉。
//
// 四类角在 src/puppet/roles.js。布上的影人画进透过率层再投到布上（同 stage.js）；
// 箱里的影人是平放的皮，也画进同一张透过率层，再用 onPlane 贴到箱底的水平面上（同一套光学，不是平贴在黑底上）。
import { lerp, ramp, win, clamp, keys, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { cloth, flame, lampGlow, optics } from '../engine/light.js';
import { view, onPlane, poly3, boxFaces } from '../engine/space.js';
import { box, lamp, caption, LINE } from '../art/bench.js';
import { LAMP, POSE_STAND, rod } from '../art/stage.js';
import { ROLES, ROLE_ORDER, SHENG, DAN, CHOU, solveT, drawT, placePose, neckOf, familyTable } from '../puppet/roles.js';
import { rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById, shotById, toReal } from '../plan.js';
import { drawHand } from '../art/R5-hand.js';

const SEQ = seqById('R5'), T = shotStarts(SEQ), R5A = shotById('R5a');
const tx = (shot, key) => shotById(shot).text[key];

// 把几层影人画进同一张透过率层，再投到布上。passes: {T, pose, only, orn, alpha}
function lit(c, ctx, passes, o = {}) {
  const d = o.d ?? 0;
  const g = ctx.P.begin(ctx.scale);
  for (const q of passes) if ((q.alpha ?? 1) > 0) drawT(g, q.T, solveT(q.T, q.pose), { only: q.only, orn: q.orn || {}, t: ctx.t, color: q.color ?? 1, alpha: q.alpha ?? 1 });
  const { m, w } = optics(1, d, LAMP.s);
  ctx.P.project(c, { lx: LAMP.x, ly: LAMP.y, m, w, scale: ctx.scale, alpha: o.alpha ?? 1 });
}
const headAt = (table, at, s, orn = { pom: 1 }) => ({ T: table, pose: placePose(table, neckOf(table), at, s), only: 'head', orn });
const bodyAt = (table, at, s, a = POSE_STAND) => ({ T: table, pose: placePose(table, [0, 0], at, s, a), only: 'body' });

// ---------- R5a 影箱 ----------
// 世界：x 左右（+x 在画面右），z 前后（+z 靠观众），y 朝上。相机从右前上方俯看，所以 +z 在画面下方、先画后壁。
const CAM_A = { yaw: -0.20, pitch: 0.92, z: 0.78, at: [-110, 0, 10], sx: 800, sy: 545 };
const BX = { x0: -620, x1: 460, z0: -250, z1: 310, h: 112, t: 15, div: -80 }, FL = 14;
const LAMP3 = [-680, 350, -420];                          // 灯在箱外左后方，火苗高过箱壁
const WS = 0.62;                                          // 箱里、桌上的皮同一个尺度：表空间一个单位多大。拿起来放下去，大小不变

// 一张皮：表空间的点 at 落在世界点 P，eu / ev 是表空间 +x / +y 每单位对应的世界向量（平放、被手提着斜过来都用它）
function sheet(c, V, Tb, only, at, P, eu, ev, alpha, a = {}) {
  const b = only === 'head' ? Tb.headBox : Tb.bodyBox;
  const u = at[0] - b[0], v = at[1] - b[1];
  const o = [P[0] - eu[0] * u - ev[0] * v, P[1] - eu[1] * u - ev[1] * v, P[2] - eu[2] * u - ev[2] * v];
  onPlane(c, V, o, eu, ev, () => { c.save(); c.translate(-b[0], -b[1]); drawT(c, Tb, solveT(Tb, { x: 0, y: 0, s: 1, a }), { only, orn: { pom: 1 }, alpha }); c.restore(); });
}
// 平放：绕竖轴转 th，铺在高度 P[1] 的水平面上
const flatAxes = (th, s) => [[Math.cos(th) * s, 0, Math.sin(th) * s], [-Math.sin(th) * s, 0, Math.cos(th) * s]];
const flatOn = (c, V, Tb, only, at, P, th, s, alpha) => { const [eu, ev] = flatAxes(th, s); sheet(c, V, Tb, only, at, P, eu, ev, alpha); };
// 平放的皮上，表空间的点 q 在世界里的位置
const onFlat = ({ at, P, th }, q) => { const [eu, ev] = flatAxes(th, WS), du = q[0] - at[0], dv = q[1] - at[1]; return [P[0] + eu[0] * du + ev[0] * dv, P[1], P[2] + eu[2] * du + ev[2] * dv]; };
const centerOf = (Tb, only) => { const b = only === 'head' ? Tb.headBox : Tb.bodyBox; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };

// 木头：bench 的 box 给暗底，再罩一层木色，箱和桌才像木头不像黑板
const WOOD = { top: mixHex(C.hideThick, C.lamp, 0.30), x: mixHex(C.hideThick, C.night, 0.46), z: mixHex(C.hideThick, C.night, 0.60) };
function woodBox(c, V, a0, a1, alpha, warm = 0.62) {
  box(c, V, a0, a1, alpha);
  c.save(); c.globalAlpha = alpha * warm;
  for (const f of boxFaces(V, a0, a1)) { poly3(c, V, f.pts); c.fillStyle = WOOD[f.n]; c.fill(); }
  c.restore();
}
// 水平面被灯照亮：在面的中心打一团暖光
function litTop(c, V, x0, x1, y, z0, z1, alpha, k) {
  poly3(c, V, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
  const lp = V.P(LAMP3), g = c.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 1450);
  g.addColorStop(0, rgba(C.lamp, 0.34 * k)); g.addColorStop(0.45, rgba(C.lampDeep, 0.13 * k)); g.addColorStop(1, rgba(C.night, 0.55 * k));
  c.save(); c.globalAlpha = alpha; c.fillStyle = g; c.fill(); c.restore();
}

// 箱底、后壁、左右壁、隔板。k 是灯亮度，f 是灯焰
function drawBox(c, V, k, f) {
  const { x0, x1, z0, z1, h, t, div } = BX;
  poly3(c, V, [[x0, FL, z0], [x1, FL, z0], [x1, FL, z1], [x0, FL, z1]]);
  c.save(); c.globalAlpha = k; c.fillStyle = mixHex(C.night, C.hideThick, 0.44); c.fill(); c.restore();   // 箱底跟着箱子一起淡入淡出
  litTop(c, V, x0, x1, FL, z0, z1, k, k * f.k);
  woodBox(c, V, [x0, 0, z0], [x1, h, z0 + t], k);          // 后壁
  woodBox(c, V, [x0, 0, z0], [x0 + t, h, z1], k);          // 左壁
  woodBox(c, V, [x1 - t, 0, z0], [x1, h, z1], k);          // 右壁
  woodBox(c, V, [div - t / 2, 0, z0 + t], [div + t / 2, h * 0.84, z1], k);   // 隔板
}
const drawFront = (c, V, k) => woodBox(c, V, [BX.x0, 0, BX.z1 - BX.t], [BX.x1, BX.h, BX.z1], k);
// 箱盖：绕后沿（z0, y=h）的铰链转 a（0 合上，越大越掀开）
function lidPt(x, y, z, a) { const dy = y - BX.h, dz = z - BX.z0, ca = Math.cos(a), sa = Math.sin(a); return [x, BX.h + dz * sa + dy * ca, BX.z0 + dz * ca - dy * sa]; }
function drawLid(c, V, a, alpha) {
  const { x0, x1, z0, z1, h, t } = BX, X0 = x0 - t, X1 = x1 + t, Z0 = z0 - t, Z1 = z1 + t, Y0 = h, Y1 = h + t;
  const P = (x, y, z) => lidPt(x, y, z, a);
  c.save(); c.globalAlpha = alpha; c.lineJoin = 'round';
  const face = (pts, fill) => { poly3(c, V, pts); c.fillStyle = fill; c.fill(); c.strokeStyle = LINE(1); c.lineWidth = 1.2; c.stroke(); };
  face([P(X0, Y1, Z0), P(X1, Y1, Z0), P(X1, Y1, Z1), P(X0, Y1, Z1)], mixHex(WOOD.top, C.night, 0.34));    // 盖顶
  const i0 = V.P(P(X0, Y0, Z0)), i1 = V.P(P(X1, Y0, Z1));
  const lg = c.createLinearGradient(i0[0], i0[1], i1[0], i1[1]);
  lg.addColorStop(0, mixHex(WOOD.top, C.night, 0.52)); lg.addColorStop(1, WOOD.top);
  poly3(c, V, [P(X0, Y0, Z0), P(X1, Y0, Z0), P(X1, Y0, Z1), P(X0, Y0, Z1)]);                              // 盖里
  c.fillStyle = lg; c.fill(); c.strokeStyle = LINE(1); c.lineWidth = 1.2; c.stroke();
  face([P(X0, Y0, Z1), P(X1, Y0, Z1), P(X1, Y1, Z1), P(X0, Y1, Z1)], WOOD.z);                             // 前沿
  face([P(X0, Y0, Z0), P(X0, Y1, Z0), P(X0, Y1, Z1), P(X0, Y0, Z1)], WOOD.x);                             // 左端
  c.restore();
}
// 铰链：两副小合页，钉在箱盖与后壁之间
function drawHinge(c, V, alpha) {
  const { x0, x1, z0, h } = BX;
  c.save(); c.globalAlpha = alpha;
  for (const hx of [x0 + 150, x1 - 150]) {
    poly3(c, V, [[hx - 34, h - 5, z0 - 12], [hx + 34, h - 5, z0 - 12], [hx + 34, h + 7, z0 + 6], [hx - 34, h + 7, z0 + 6]]);
    c.fillStyle = mixHex(C.lamp, C.night, 0.35); c.fill(); c.strokeStyle = LINE(1); c.lineWidth = 1; c.stroke();
  }
  c.restore();
}

// ---------- 箱里、桌上的皮 ----------
// 箱里的十二个头茬（第 PICK 个是武生的盔，待会儿要拿走）；左格三副影身平叠，最上面那副武生的待会儿拿走
const PICK = 5;
const HEAD_COLS = [10, 130, 250, 370], HEAD_ROWS = [-130, 30, 190];
const HEAD_TABS = HEAD_COLS.flatMap((x, ci) => HEAD_ROWS.map((z, ri) => { const i = ci * HEAD_ROWS.length + ri; return [i === PICK ? SHENG : familyTable((i * 13 + 4) % 127), x, z]; }));
const PILE = [[CHOU, -505, -20, -0.14, 2], [DAN, -400, 20, 0.05, 4]];       // 下面两副：一处摞着，各自转一点、抬高一点
const BODY0 = { at: centerOf(SHENG, 'body'), P: [-275, FL + 6, -10], th: 0.10 };
const HEAD0 = { at: neckOf(SHENG), P: [HEAD_COLS[1], FL + 1, HEAD_ROWS[2]], th: 0 };
// 桌子；桌上那副身子的脖子落在 NECK1，身子朝 +x 躺着（头在左）
const TX = { x0: 190, x1: 940, z0: 340, z1: 690, top: -44, t: 14 };
const NECK1 = [470, TX.top + 1, 515], TH1 = -Math.PI / 2;
const BODY1 = { at: neckOf(SHENG), P: NECK1, th: TH1 }, HEAD1 = { at: neckOf(SHENG), P: NECK1, th: TH1 };
// 捏哪儿（表空间，皮的边上）：影身捏后腿的外沿，头茬捏盔后下沿。REL 是手指方向减去皮的转角：手和皮一起转
const GRIP_B = [110, -220], GRIP_H = [107, -730], REL_B = Math.PI, REL_H = Math.PI + 0.45;
const gB0 = onFlat(BODY0, GRIP_B), gB1 = onFlat(BODY1, GRIP_B), gH0 = onFlat(HEAD0, GRIP_H), gH1 = onFlat(HEAD1, GRIP_H);
const up = (p, dx, dy, dz) => [p[0] + dx, p[1] + dy, p[2] + dz];

// ---------- 手的时间表 ----------
// 先从左格拿一副影身放到桌上，再从右格捏起武生的盔，对准脖子装上。
// 手按 R5a 的真实秒 r 走（镜头表的 hold 放慢的是字幕那几秒，手的快慢照人手的快慢）。按现在的 hold（1.0 秒），
// 箱子 r 8.2 起淡出，手 r 7.25 出画；hold 改短的话这张表要跟着收。箱盖掀到一半（r 0.75）手就从画外往里伸。
// 位置：每一程是一串世界点（捏点），过点的样条，按一条缓动走完；两程之间手停在上一程的终点。
const G0 = [1360, 440, 300], GX = [1420, 520, 640];          // 从右边画外进来，最后从右边出画（两处都在画框外）
// 两点之间的一道弧：n 个等距的中间点，中间拱起 lift。长的一程多放几个点，手在长路上走得匀
const arc = (A, B, n, lift) => Array.from({ length: n }, (_, i) => { const f = (i + 1) / (n + 1); return [lerp(A[0], B[0], f), lerp(A[1], B[1], f) + lift * Math.sin(Math.PI * f), lerp(A[2], B[2], f)]; });
const LB0 = up(gB0, 0, 100, 0), LB1 = up(gB1, 0, 90, 0), LH0 = up(gH0, 0, 110, 0), LH1 = up(gH1, 0, 80, 0), SEAT = up(gH1, 10, 24, -6);
const MOVES = [
  { r: [0.75, 1.88], pts: [G0, ...arc(G0, [330, 290, 150], 1, 20), [330, 290, 150], up(gB0, 0, 105, 0), gB0], e: EASE.sine },   // 伸进来，下探到影身边上
  { r: [1.98, 3.50], pts: [gB0, LB0, ...arc(LB0, LB1, 3, 110), LB1, gB1], e: EASE.sine },         // 提起，移到桌上，放下
  { r: [3.60, 4.42], pts: [gB1, up(gB1, 0, 120, 0), [420, 250, 210], LH0, gH0], e: EASE.sine },   // 回到右格，下探到盔边上
  { r: [4.52, 5.70], pts: [gH0, LH0, ...arc(LH0, LH1, 2, 70), LH1, SEAT], e: EASE.sine },         // 提起，移到脖子上方
  { r: [5.70, 6.18], pts: [SEAT, up(gH1, 2, 7, -1), gH1], e: EASE.settle },                       // 对准脖子，放下
  { r: [6.40, 7.25], pts: [gH1, up(gH1, 30, 160, 10), ...arc(up(gH1, 30, 160, 10), GX, 1, 30), GX], e: EASE.lift },   // 抬起，离开
];
const PB0 = BODY0.th + REL_B, PB1 = TH1 + REL_B, PH0 = HEAD0.th + REL_H, PH1 = TH1 + REL_H;
const HK = {
  psi: [[0.75, 2.9], [1.75, PB0], [1.98, PB0], [3.50, PB1], [3.60, PB1], [4.3, PH0], [4.52, PH0], [5.70, PH1], [6.40, PH1], [7.25, PH1 + 0.5]],
  dip: [[0.75, 0.35], [1.75, 0.62], [1.98, 0.62], [2.5, 0.45], [3.50, 0.6], [3.85, 0.4], [4.42, 0.62], [4.52, 0.62], [5.0, 0.45], [6.18, 0.6], [7.25, 0.3]],
  roll: [[0.75, 0], [1.8, -0.3], [6.6, -0.3], [7.25, 0]],
  open: [[0.75, 0], [1.65, 1], [3.65, 1], [3.95, 0.55], [4.25, 1], [6.45, 1], [7.0, 0.25]],
  pinch: [[1.78, 0], [1.97, 1, EASE.settle], [3.46, 1], [3.64, 0, EASE.settle], [4.34, 0], [4.51, 1, EASE.settle], [6.16, 1], [6.36, 0, EASE.settle]],
  alpha: [[0.75, 0], [0.85, 1], [7.15, 1], [7.25, 0]],
  gy: [[0.75, FL], [1.98, FL + 6], [3.50, TX.top], [3.60, TX.top], [4.42, FL + 1], [4.52, FL + 1], [5.70, TX.top]],
};
// 一串点上的样条（Catmull-Rom）：每一段分到一样长的时间，过点时速度连续；点排得密的地方（提起、放下）就走得慢
function along(pts, s) {
  const n = pts.length - 1, x = clamp(s) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, P = k => pts[clamp(k, 0, n)];
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), t2 = t * t, t3 = t2 * t;
  return [0, 1, 2].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3));
}
function handAt(r) {
  let g = MOVES[0].pts[0];
  for (const m of MOVES) { if (r < m.r[0]) break; g = along(m.pts, m.e(clamp((r - m.r[0]) / (m.r[1] - m.r[0])))); }
  const K = Object.fromEntries(Object.entries(HK).map(([k, v]) => [k, keys(r, v, EASE.sine)]));
  return { g, ...K };
}

// 手里的皮：捏点在手的捏点上，跟手一起转；离了桌面就往下垂一点、来回晃，越低垂得越少，落到桌上就平了
const rotAbout = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = v[0] * k[0] + v[1] * k[1] + v[2] * k[2]; const x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; return [0, 1, 2].map(j => v[j] * c + x[j] * s + k[j] * d * (1 - c)); };
function carried(c, V, Tb, only, G, rel, h, r, r0, kG, Lp, alpha) {
  const hh = h.g[1] - h.gy, lift = clamp(hh / 40), sway = Math.exp(-Math.max(0, r - r0) / 1.6) * 0.6 + 0.4;
  const th = h.psi - rel + 0.05 * lift * sway * Math.sin(7.3 * (r - r0) + 0.6);
  const [eu0, ev0] = flatAxes(th, WS * kG);
  const ctr = centerOf(Tb, only), dC = [eu0[0] * (ctr[0] - G[0]) + ev0[0] * (ctr[1] - G[1]), 0, eu0[2] * (ctr[0] - G[0]) + ev0[2] * (ctr[1] - G[1])];
  const dl = Math.hypot(dC[0], dC[2]) || 1, k = [-dC[2] / dl, 0, dC[0] / dl];       // 水平轴，垂直于捏点到皮中心的方向
  const droop = Math.min(0.2 + 0.07 * sway * Math.sin(9.1 * (r - r0)), Math.asin(clamp(0.8 * hh / Lp, 0, 1)));
  const eu = rotAbout(eu0, k, -droop), ev = rotAbout(ev0, k, -droop);
  const a = only === 'body' ? { armFrontU: 0.1 * lift * sway * Math.sin(6.1 * (r - r0)), armFrontF: 0.16 * lift * sway * Math.sin(6.1 * (r - r0) - 0.7), legFront: 0.07 * lift * sway * Math.sin(5.3 * (r - r0) + 1.1) } : {};
  sheet(c, V, Tb, only, G, h.g, eu, ev, alpha, a);
}

function drawR5a(c, ctx, u) {
  const V = view(CAM_A), f = flame(ctx.t), r = toReal(R5A, u / K.R5a);
  // 箱子在布前淡入，末尾 0.8 秒再淡出，把空布交给 R5b 的四类角
  const loom = ramp(u, 0.1, 1.3, EASE.sine) * (1 - ramp(u, 10.0, 10.95, EASE.sine)), settle = ramp(u, 0, 1.6, EASE.sine), toB = ramp(u, 9.6, 11, EASE.sine);
  // 布接着 R3a 那块亮着的空布（stage() 的亮度和铺开），换成箱子这一镜的光，末尾再换成 R5b 的
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, lerp(lerp(1, 0.9, settle), 0.86, toB) * f.k, [0, 0, W, H], { spread: lerp(lerp(1.15, 1.35, settle), 1.5, toB) });
  lamp(c, V, ctx.t, loom, loom, LAMP3);
  drawBox(c, V, loom, f);

  // 桌面、桌腿
  woodBox(c, V, [TX.x0, TX.top - TX.t, TX.z0], [TX.x1, TX.top, TX.z1], loom);
  litTop(c, V, TX.x0, TX.x1, TX.top, TX.z0, TX.z1, loom, loom * f.k);
  for (const [lx, lz] of [[TX.x0 + 44, TX.z0 + 44], [TX.x1 - 44, TX.z0 + 44], [TX.x0 + 44, TX.z1 - 44], [TX.x1 - 44, TX.z1 - 44]])
    woodBox(c, V, [lx - 16, TX.top - 440, lz - 16], [lx + 16, TX.top - TX.t, lz + 16], loom);

  // 手和两张要搬的皮在哪一步
  const h = handAt(r), kG = clamp(1500 / (1500 - V.F[1] * Math.max(0, h.g[1] - h.gy)), 1, 1.32);
  const bodyUp = r >= MOVES[1].r[0], bodyDown = r >= MOVES[1].r[1], headUp = r >= MOVES[3].r[0], headDown = r >= MOVES[4].r[1];

  // 第一层透过率：箱内平放的头茬和影身（还没拿走的那两张也在这层）
  const g1 = ctx.P.begin(ctx.scale);
  for (let i = 0; i < HEAD_TABS.length; i++) if (i !== PICK) { const [Tb, x, z] = HEAD_TABS[i]; flatOn(g1, V, Tb, 'head', neckOf(Tb), [x, FL + 1, z], 0, WS, loom); }
  if (!headUp) flatOn(g1, V, SHENG, 'head', HEAD0.at, HEAD0.P, HEAD0.th, WS, loom);
  PILE.forEach(([Tb, x, z, th, dy]) => flatOn(g1, V, Tb, 'body', centerOf(Tb, 'body'), [x, FL + dy, z], th, WS, loom));
  if (!bodyUp) flatOn(g1, V, SHENG, 'body', BODY0.at, BODY0.P, BODY0.th, WS, loom);
  ctx.P.project(c, { lx: 0, ly: 0, m: 1, w: 0, scale: ctx.scale, alpha: 1 });

  drawFront(c, V, loom);
  // 箱盖和铰链：盖掀开以后立在箱子后面，手和手里的皮都在它前面
  const lidA = 1.92 * ramp(u, 0.6, 2.3, EASE.settle);
  if (lidA > 0.02) drawLid(c, V, lidA, loom);
  drawHinge(c, V, loom);

  // 第二层透过率：桌上的影身、头茬，和手里正提着的那一张
  if (bodyUp) {
    const g2 = ctx.P.begin(ctx.scale);
    if (bodyDown) flatOn(g2, V, SHENG, 'body', BODY1.at, BODY1.P, BODY1.th, WS, loom);
    else carried(g2, V, SHENG, 'body', GRIP_B, REL_B, h, r, MOVES[1].r[0], kG, 270, loom);
    if (headDown) flatOn(g2, V, SHENG, 'head', HEAD1.at, HEAD1.P, HEAD1.th, WS, loom);
    else if (headUp) carried(g2, V, SHENG, 'head', GRIP_H, REL_H, h, r, MOVES[3].r[0], kG, 170, loom);
    ctx.P.project(c, { lx: 0, ly: 0, m: 1, w: 0, scale: ctx.scale, alpha: 1 });
  }

  // 手
  if (h.alpha > 0.01) drawHand(c, V, { grip: h.g, psi: h.psi, dip: h.dip, roll: h.roll, open: h.open, pinch: h.pinch, k: kG, alpha: h.alpha * loom, lamp: V.P(LAMP3) });

  caption(c, tx('R5a', 'a'), win(u, 5.2, 10.7, 0.5));
}

// ---------- R5b 四类角 ----------
const ROLE_CH = { sheng: '生', dan: '旦', jing: '净', chou: '丑' };
const SLOT = [340, 760, 1180, 1590], FEET = 884;
const SHOW = [0.4, 2.9, 5.4, 7.9], WALK = 1.6;
const SCALE_B = { sheng: 0.56, dan: 0.54, jing: 0.62, chou: 0.5 };
const POSE_B = {
  sheng: POSE_STAND,
  dan: { ...POSE_STAND, armFrontU: 0.34, armFrontF: 0.24, armBackU: -0.12, armBackF: -0.06 },
  jing: { ...POSE_STAND, legFront: 0.32, legBack: -0.28, armFrontU: 0.86, armFrontF: 0.72 },
  chou: { ...POSE_STAND, chest: -0.05, armFrontU: 0.72, armFrontF: 1.05 },
};
// 末尾（设计秒 12.8 起）：旦净丑往灯那边退，影子涨大发虚散掉（和 Y1 武生下场一个法子）；生一步步走到布当中，
// 停在 P1 正对亮子那一帧里影子落的地方（P1_SHENG），P1 从这里绕到后台。
const EXIT = [12.8, 14.4], P1_SHENG = { x: 910, s: 0.56 };
function drawR5b(c, ctx, u) {
  const f = flame(ctx.t);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.86 * f.k, [0, 0, W, H], { spread: 1.5 });
  const stay = [], go = [], ex = ramp(u, EXIT[0], EXIT[1], EASE.draw), walkC = ramp(u, EXIT[0] + 0.1, EXIT[1], EASE.settle);
  ROLE_ORDER.forEach((role, i) => {
    const t0 = SHOW[i], w = ramp(u, t0, t0 + WALK, EASE.settle);
    if (w <= 0) return;
    const walk = 1 - w, ph = u * 9 + i * 1.7, center = role === 'sheng' ? walkC : 0;
    const x = lerp(lerp(SLOT[i] + 820, SLOT[i], w), P1_SHENG.x, center);
    const step = walk + (center > 0 && center < 1 ? Math.sin(Math.PI * center) : 0);
    const bob = step > 0 ? Math.sin(ph) * 9 * Math.min(1, step) : 0;
    const a = { ...POSE_B[role] };
    if (step > 0) { const q = Math.min(1, step); a.legFront = (a.legFront || 0) + 0.5 * Math.sin(ph) * q; a.legBack = (a.legBack || 0) - 0.5 * Math.sin(ph) * q; }
    a.chest = (a.chest || 0) + 0.012 * Math.sin(ctx.t * 0.9 + i * 1.7);
    const q = { T: ROLES[role], pose: { x, y: FEET + bob, s: SCALE_B[role], a }, alpha: clamp(ramp(u, t0, t0 + 0.3, EASE.sine)) };
    (role === 'sheng' ? stay : go).push(q);
  });
  lit(c, ctx, go.map(q => ({ ...q, alpha: q.alpha * (1 - ramp(u, EXIT[0] + 0.5, EXIT[1], EASE.sine)) })), { d: 0.62 * ex, alpha: clamp(1.03 - 0.25 * ex) });
  lit(c, ctx, stay);
  // 名字挂在各自影人身侧，退场时一起收
  ROLE_ORDER.forEach((role, i) => {
    const t0 = SHOW[i], w = ramp(u, t0, t0 + WALK, EASE.settle);
    if (w <= 0) return;
    const x = lerp(SLOT[i] + 820, SLOT[i], w);
    text(c, ROLE_CH[role], x + 96, FEET - 300, { size: 56, color: C.ink, alpha: ramp(u, t0 + 0.9, t0 + 1.5, EASE.sine) * (1 - ramp(u, EXIT[0] - 0.4, EXIT[0] + 0.3, EASE.sine)) });
  });
  text(c, tx('R5b', 'a'), CX, 946, { size: 34, color: C.ink, align: 'center', tracking: 0.06, alpha: win(u, 10.4, 12.7, 0.5) });
  text(c, tx('R5b', 'b'), CX, 1004, { size: 30, color: rgba(C.ink, 0.82), align: 'center', tracking: 0.02, alpha: win(u, 10.4, 12.7, 0.5) });
}
// P1 起手要接的那一帧
export const r5bEnd = (c, ctx) => drawR5b(c, ctx, EXIT[1] + 0.2);
export const R5B_SHENG = { x: P1_SHENG.x, y: 884, s: P1_SHENG.s };

// 下面两个函数里的秒数按设计时长（R5a 11、R5b 14.6）写，入口把镜内秒还原成设计秒：
// 动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
const K = { R5a: 11 / 8, R5b: 14.6 / 11 };
export function drawR5(c, tau, ctx) {
  if (tau < T.R5b) return drawR5a(c, ctx, (tau - T.R5a) * K.R5a);
  return drawR5b(c, ctx, (tau - T.R5b) * K.R5b);
}
