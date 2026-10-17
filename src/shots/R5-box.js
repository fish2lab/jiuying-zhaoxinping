// 七 · 箱（R5a–R5d）：头和身子分开放，换着搭。
//
// R5a 影箱：一只轴测（正交）的木箱摆进立体空间（src/engine/space.js 的 view），箱盖真铰链、会掀开。
//          箱内两格：左格平叠三副没装头的影身，右格平摆十二个头茬。箱外一张桌子，桌上躺着一副没头的身子。
//          一只手从右格捏起武生那颗盔，放到桌上那副身子的脖子上。手在箱子的同一个空间里，会随透视走。
// R5b 四类角：生、旦、净、丑依次走上同一块布，站定亮相，名字挂在各自身侧。
// R5c 一路刀法：128 颗同一张脸、同一套刀口的头茬，一张接一张从右往左过（每秒六颗），右上角计数到 128，
//          最后一颗是武生的盔，接 R5d。
// R5d 收：最后一颗头落回武生的脖子上，三根签淡入——接片头抛起来的那根。
//
// 四类角和那一批头在 src/puppet/roles.js。布上的影人画进透过率层再投到布上（同 stage.js）；
// 箱里的影人是平放的皮，也画进同一张透过率层，再用 onPlane 贴到箱底的水平面上（同一套光学，不是平贴在黑底上）。
import { lerp, ramp, win, clamp, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { text, label, addPoly, strokeOutline, spline } from '../engine/paint.js';
import { cloth, flame, lampGlow, optics } from '../engine/light.js';
import { view, onPlane, poly3, boxFaces } from '../engine/space.js';
import { box, lamp, caption, LINE } from '../art/bench.js';
import { LAMP, POSE_STAND, rod } from '../art/stage.js';
import { ROLES, ROLE_ORDER, SHENG, DAN, CHOU, solveT, drawT, placePose, neckOf, familyTable } from '../puppet/roles.js';
import { rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R5'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const S = (pts, step = 5) => spline(pts, step, true);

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
const WSb = 0.46, WSh = 0.64;                             // 平放的影身 / 头茬：表空间一个单位多大

// 平放的一张皮：表空间的点 at 落在世界点 P，绕竖轴转 th，铺在高度 P[1] 的水平面上
function flatOn(c, V, Tb, only, at, P, th, WS, alpha) {
  const co = Math.cos(th) * WS, si = Math.sin(th) * WS, eu = [co, 0, si], ev = [-si, 0, co];
  const b = only === 'head' ? Tb.headBox : Tb.bodyBox;
  const u = at[0] - b[0], v = at[1] - b[1];
  const o = [P[0] - eu[0] * u - ev[0] * v, P[1], P[2] - eu[2] * u - ev[2] * v];
  onPlane(c, V, o, eu, ev, () => { c.save(); c.translate(-b[0], -b[1]); drawT(c, Tb, solveT(Tb, { x: 0, y: 0, s: 1, a: {} }), { only, orn: { pom: 1 }, alpha }); c.restore(); });
}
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
  c.fillStyle = mixHex(C.night, C.hideThick, 0.44); c.fill();
  litTop(c, V, x0, x1, FL, z0, z1, 1, k * f.k);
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

// 一只手：轴测空间里的点 p 处，绕屏幕法线转 rot，按 z 缩放。手指捏住的那点在 GRIP
const H_SKIN = mixHex(C.hide, C.bone, 0.28), H_GRIP = [-16, 4];
const H_PALM = S([[26, -46], [98, -52], [112, -2], [104, 46], [36, 52], [16, 2]], 4);
const H_FING = [0, 1, 2, 3].map(i => { const y = -36 + i * 21, L = [50, 60, 56, 44][i]; return strokeOutline([[24, y], [-L, y - 9]], u => 15 - 3 * u); });
const H_THUMB = strokeOutline([[46, 42], [-8, 60]], u => 18 - 5 * u);
function drawHand(c, V, p, rot, s, alpha) {
  if (alpha <= 0.01) return;
  const q = V.P(p);
  c.save(); c.translate(q[0], q[1]); c.rotate(rot); c.scale(V.z * s, V.z * s); c.translate(-H_GRIP[0], -H_GRIP[1]);
  c.globalAlpha = alpha; c.lineJoin = 'round'; c.lineCap = 'round';
  const arm = strokeOutline([[104, -6], [720, -540]], u => 46 - 14 * u);
  c.fillStyle = H_SKIN; c.strokeStyle = rgba(C.black, 0.75); c.lineWidth = 3.4;
  const ap = addPoly(new Path2D(), arm); c.fill(ap); c.stroke(ap);
  for (const poly of [H_PALM, ...H_FING, H_THUMB]) { const pp = addPoly(new Path2D(), poly); c.fill(pp); c.stroke(pp); }
  c.strokeStyle = rgba(C.black, 0.4); c.lineWidth = 2;
  for (let i = 0; i < 3; i++) { const y = -25 + i * 21; c.beginPath(); c.moveTo(26, y); c.lineTo(-2, y); c.stroke(); }
  c.restore();
}

// 箱里的十二个头茬（第 PICK 个是武生的盔，待会儿要挑走）、三副影身
const PICK = 5;
const HEAD_COLS = [10, 130, 250, 370], HEAD_ROWS = [-130, 30, 190];
const HEAD_TABS = HEAD_COLS.flatMap((x, ci) => HEAD_ROWS.map((z, ri) => { const s = ri * 4 + ci; return [s === PICK ? SHENG : familyTable((s * 13 + 4) % 127), x, z]; }));
const BODY_PILE = [[SHENG, -470, -20, -0.20, 4], [DAN, -370, 40, 0.02, 34], [CHOU, -270, 100, 0.22, 64]];   // 平叠：一处摞起来，各自转一点、抬高一点

function drawR5a(c, ctx, u) {
  const V = view(CAM_A), f = flame(ctx.t);
  const loom = ramp(u, 0.1, 1.3, EASE.sine);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.9 * f.k * loom, [0, 0, W, H], { spread: 1.35 });
  lamp(c, V, ctx.t, loom, loom, LAMP3);

  drawBox(c, V, loom, f);

  // 箱内平放的皮：画进透过率层，再整体乘到箱底那层暖光上（同一套光学，不是平贴）
  const headPos = new Map(HEAD_TABS.map(([Tb, x, z], i) => [i, [x, FL + 1, z]]));
  const hc0 = centerOf(SHENG, 'head'), nc = neckOf(SHENG);
  const PICK_W0 = headPos.get(PICK);
  // 桌上那副没头的身子：脖子落在桌面上
  const TX = { x0: 190, x1: 940, z0: 340, z1: 690, top: -44, t: 14 }, WSt = 0.62;
  const NECK1 = [380, TX.top + 1, 500];
  const bodyCtr = centerOf(SHENG, 'body');
  const dN = [bodyCtr[0] - nc[0], bodyCtr[1] - nc[1]];
  const thBody = -Math.PI / 2;
  const bodyCtrW = [NECK1[0] + (Math.cos(thBody) * WSt) * dN[0] - (-Math.sin(thBody) * WSt) * dN[1], NECK1[1], NECK1[2] + (Math.sin(thBody) * WSt) * dN[0] + (Math.cos(thBody) * WSt) * dN[1]];

  // 换头：抬起 → 平移 → 落到桌上影身的脖子
  const mv = ramp(u, 3.4, 5.4, EASE.draw), arc = Math.sin(Math.PI * Math.min(1, mv)) * 130;
  const pickW = [lerp(PICK_W0[0], NECK1[0], mv), lerp(PICK_W0[1], NECK1[1], mv) + arc, lerp(PICK_W0[2], NECK1[2], mv)];
  const pickCenter = [pickW[0] + (hc0[0] - nc[0]) * WSh, pickW[1], pickW[2] + (hc0[1] - nc[1]) * WSh];
  const pickW0 = [PICK_W0[0] + (hc0[0] - nc[0]) * WSh, PICK_W0[1], PICK_W0[2] + (hc0[1] - nc[1]) * WSh];

  // 桌面、桌腿
  woodBox(c, V, [TX.x0, TX.top - TX.t, TX.z0], [TX.x1, TX.top, TX.z1], loom);
  litTop(c, V, TX.x0, TX.x1, TX.top, TX.z0, TX.z1, 1, loom * f.k);
  for (const [lx, lz] of [[TX.x0 + 44, TX.z0 + 44], [TX.x1 - 44, TX.z0 + 44], [TX.x0 + 44, TX.z1 - 44], [TX.x1 - 44, TX.z1 - 44]])
    woodBox(c, V, [lx - 16, TX.top - 440, lz - 16], [lx + 16, TX.top - TX.t, lz + 16], loom);

  // 第一层透过率：箱内的头茬和影身
  const g1 = ctx.P.begin(ctx.scale);
  for (let i = 0; i < HEAD_TABS.length; i++) if (i !== PICK) { const [Tb, x, z] = HEAD_TABS[i]; flatOn(g1, V, Tb, 'head', neckOf(Tb), [x, FL + 1, z], 0, WSh, loom); }
  BODY_PILE.forEach(([Tb, x, z, th, dy]) => flatOn(g1, V, Tb, 'body', centerOf(Tb, 'body'), [x, FL + dy, z], th, WSb, loom));
  ctx.P.project(c, { lx: 0, ly: 0, m: 1, w: 0, scale: ctx.scale, alpha: 1 });

  drawFront(c, V, loom);

  // 第二层透过率：桌上的影身 + 那颗正在换的头
  const g2 = ctx.P.begin(ctx.scale);
  flatOn(g2, V, SHENG, 'body', neckOf(SHENG), NECK1, thBody, WSt, loom);
  if (mv <= 0) flatOn(g2, V, SHENG, 'head', neckOf(SHENG), PICK_W0, 0, WSh, loom);
  else flatOn(g2, V, SHENG, 'head', neckOf(SHENG), pickW, lerp(0, thBody, mv), lerp(WSh, WSt, mv), loom);
  ctx.P.project(c, { lx: 0, ly: 0, m: 1, w: 0, scale: ctx.scale, alpha: 1 });

  // 手：伸下来 → 捏住 → 跟着头走 → 松手离开
  const enter = ramp(u, 2.4, 3.3, EASE.enter), leave = ramp(u, 5.6, 6.7, EASE.lift);
  const handA = enter * (1 - leave);
  if (handA > 0.01) {
    const away = [420, 760, 520];
    const from = [pickW0[0] + away[0], pickW0[1] + away[1], pickW0[2] + away[2]];
    const to = [pickCenter[0] + away[0], pickCenter[1] + away[1], pickCenter[2] + away[2]];
    const hp = lerp(0, 1, enter), lp = lerp(0, 1, leave);
    const gw = [
      lerp(from[0], pickCenter[0], hp) + (to[0] - from[0]) * lp,
      lerp(from[1], pickCenter[1], hp) + (to[1] - from[1]) * lp,
      lerp(from[2], pickCenter[2], hp) + (to[2] - from[2]) * lp,
    ];
    drawHand(c, V, gw, 0.62 + 0.1 * hp, 0.92, handA);
  }

  // 箱盖和铰链
  const lidA = 1.92 * ramp(u, 0.6, 2.3, EASE.settle);
  if (lidA > 0.02) { drawLid(c, V, lidA, loom); drawHinge(c, V, loom); }
  else drawHinge(c, V, loom);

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
function drawR5b(c, ctx, u) {
  const f = flame(ctx.t);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.86 * f.k, [0, 0, W, H], { spread: 1.5 });
  const passes = [];
  ROLE_ORDER.forEach((role, i) => {
    const t0 = SHOW[i], w = ramp(u, t0, t0 + WALK, EASE.settle);
    if (w <= 0) return;
    const walk = 1 - w, ph = u * 9 + i * 1.7;
    const x = lerp(SLOT[i] + 820, SLOT[i], w);
    const bob = walk > 0 ? Math.sin(ph) * 9 * walk : 0;
    const a = { ...POSE_B[role] };
    if (walk > 0) { a.legFront = (a.legFront || 0) + 0.5 * Math.sin(ph) * walk; a.legBack = (a.legBack || 0) - 0.5 * Math.sin(ph) * walk; }
    a.chest = (a.chest || 0) + 0.012 * Math.sin(ctx.t * 0.9 + i * 1.7);
    passes.push({ T: ROLES[role], pose: { x, y: FEET + bob, s: SCALE_B[role], a }, alpha: clamp(ramp(u, t0, t0 + 0.3, EASE.sine)) });
  });
  lit(c, ctx, passes);
  // 名字挂在各自影人身侧
  ROLE_ORDER.forEach((role, i) => {
    const t0 = SHOW[i], w = ramp(u, t0, t0 + WALK, EASE.settle);
    if (w <= 0) return;
    const x = lerp(SLOT[i] + 820, SLOT[i], w);
    text(c, ROLE_CH[role], x + 96, FEET - 300, { size: 56, color: C.ink, alpha: ramp(u, t0 + 0.9, t0 + 1.5, EASE.sine) });
  });
  text(c, tx('R5b', 'a'), CX, 946, { size: 34, color: C.ink, align: 'center', tracking: 0.06, alpha: win(u, 11.0, 12.7, 0.5) });
  text(c, tx('R5b', 'b'), CX, 1004, { size: 30, color: rgba(C.ink, 0.82), align: 'center', tracking: 0.02, alpha: win(u, 11.0, 12.7, 0.5) });
}

// ---------- R5c 一路刀法 ----------
// 64 颗、每秒八颗，8 秒正好走完（R5c 在 plan.js 里就是 8 秒，所以这一镜不缩放时间，是照新时长重排的）。
// 每颗在屏上活 LIFE 秒，所以同时有四十来颗在屏上：密，但近处那颗还看得清。
const RATE = 8, N_HEAD = 64, LAST = N_HEAD - 1, LIFE = 5.7, SPAN = LIFE - 0.15;
function drawR5c(c, ctx, u) {
  const f = flame(ctx.t);
  cloth(c, CX, 470, 0.86 * f.k, [0, 0, W, H], { spread: 1.35 });
  const nf = u * RATE;
  const j = Math.min(LAST, Math.floor(nf + 1e-6));
  const clear = 1 - ramp(u, LAST / RATE - 0.35, LAST / RATE + 0.25, EASE.sine);   // 最后一颗上来时，前面那些让开
  const passes = [];
  for (let k = j; k >= Math.max(0, j - 8); k--) {
    const age = nf - k;
    if (age < 0 || age > LIFE) continue;
    const x = k < LAST ? lerp(2460, -680, clamp(age / SPAN)) : lerp(2460, CX + 40, EASE.settle(clamp(age / 0.85)));
    const a = clamp(Math.min(age * 3, (LIFE - age) * 3, 1)) * (k < LAST ? clear : 1);
    passes.push({ ...headAt(familyTable(Math.round(k * 127 / LAST)), [x, 770], 1.75), alpha: a });   // 64 颗走完一族 128 颗的五种帽，最后一颗是武生的盔
  }
  lit(c, ctx, passes);
  // 右上角计数
  const n = Math.min(N_HEAD, j + 1);
  label(c, String(n), W - 74, 108, { size: 52, color: C.ink, align: 'right' });
  label(c, `/ ${N_HEAD}`, W - 74, 148, { size: 24, color: rgba(C.ink, 0.6), align: 'right' });
  text(c, tx('R5c', 'a'), CX, 985, { size: 40, color: C.ink, align: 'center', tracking: 0.05, alpha: win(u, 2.2, 7.7, 0.5) });
}

// ---------- R5d 收 ----------
function drawR5d(c, ctx, u) {
  const f = flame(ctx.t);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.95 * f.k, [0, 0, W, H], { spread: 1.35 });
  const s = 0.74, x = 976, feet = 1014, neck = neckOf(SHENG);
  const appear = ramp(u, 0.05, 0.9, EASE.sine);
  const drop = ramp(u, 0.45, 1.35, EASE.enter);
  const nx = x + neck[0] * s, ny = feet + neck[1] * s;
  const passes = [
    { T: SHENG, pose: { x, y: feet, s, a: POSE_STAND }, only: 'body', alpha: appear },
    headAt(SHENG, [nx, ny - 430 * (1 - drop)], s),
  ];
  lit(c, ctx, passes);
  const fl = win(u, 1.32, 1.8, 0.14, EASE.sine);       // 落定的一下
  if (fl > 0) { c.save(); c.globalCompositeOperation = 'lighter'; lampGlow(c, nx, ny - 40, 240, 0.5 * fl, { tight: 0.6 }); c.restore(); }
  const rk = ramp(u, 3.2, 4.6, EASE.sine);             // 三根签淡入，接片头抛起来的那根
  if (rk > 0) {
    const M = solveT(SHENG, { x, y: feet, s, a: POSE_STAND });
    const A = rodAnchors(M), foot = { neck: [nx - 8, 1492], handFront: [nx - 62, 1562], handBack: [nx + 58, 1522] };
    for (const key of ['neck', 'handFront', 'handBack']) rod(c, A[key], foot[key], { alpha: rk });
  }
}

// 重排后每镜都短了（R5a 11→8、R5b 13→9、R5d 8→4），下面四个函数里的秒数还是按设计时长写的，
// 所以在入口把镜内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
// R5c 例外：它从 128 颗改成 64 颗、每秒八颗，本来就是照 8 秒重排的，不缩放。
const K = { R5a: 11 / 8, R5b: 13 / 9, R5d: 8 / 4 };
export function drawR5(c, tau, ctx) {
  if (tau < T.R5b) return drawR5a(c, ctx, (tau - T.R5a) * K.R5a);
  if (tau < T.R5c) return drawR5b(c, ctx, (tau - T.R5b) * K.R5b);
  if (tau < T.R5d) return drawR5c(c, ctx, tau - T.R5c);
  return drawR5d(c, ctx, (tau - T.R5d) * K.R5d);
}
