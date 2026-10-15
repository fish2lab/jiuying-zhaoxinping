// 七 · 箱（R5a–R5d）：头和身子分开放，换着搭。
//
// R5a 影箱：箱盖掀开，上头一层头茬、下头一层影身；一只手（挑子）把一颗头茬挑到箱外那个没头的影身脖子上。
// R5b 四类角：生、旦、净、丑 依次出场，各占一格，都照望奎影人的形制（生黑顶绒球、旦凤冠卷草、净花脸髯口、丑头大身矮）。
// R5c 一路刀法：同一套刀法刻出来的几十颗头高速切过（每秒六颗，一张接一张），颗颗不同、一看是一家。
// R5d 收：最后一颗头落回武生的脖子上，三根签淡入——接片头抛起来的那根。
//
// 四类角在 src/puppet/roles.js（生 从 wusheng 的 PARTS 克隆，旦净丑 换头茬、配色、镂空；不改 wusheng.js）。
// 影人一律画进透过率层再按几何光学投到布上（同 stage.js / R4c），所以每一镜都先铺一层被灯照透的布。
import { lerp, ramp, win, held, clamp, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { text } from '../engine/paint.js';
import { cloth, flame, lampGlow, optics } from '../engine/light.js';
import { LAMP, POSE_STAND, ROD_FOOT, rod } from '../art/stage.js';
import { ROLES, ROLE_ORDER, SHENG, solveT, drawT, placePose, neckOf, familyTable } from '../puppet/roles.js';
import { rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R5'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const DUR = id => SEQ.shots.find(s => s.id === id).dur;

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
const BOX = { x: 250, y: 250, w: 840, h: 650 };
const SLOT = [400, 580, 760, 940], HEADY = 470;
function drawR5a(c, ctx, tau) {
  const u = tau - T.R5a, f = flame(ctx.t);
  const loom = ramp(u, 0.1, 1.3, EASE.sine);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.95 * f.k * loom, [0, 0, W, H], { spread: 1.4 });
  // 箱内壁和搁板先画好（影人投在上面）
  c.save(); c.globalAlpha = loom;
  c.fillStyle = mixHex(C.night, C.clothMid, 0.62); c.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
  c.fillStyle = rgba(C.night, 0.55); c.fillRect(BOX.x, BOX.y + 330, BOX.w, 26);       // 搁板：头茬层 / 影身层 之间
  c.restore();

  const headS = 0.68, bodyS = 0.42, passes = [];
  // 影身一层（箱内，都没装头）
  for (const bx of [470, 830]) passes.push({ ...bodyAt(SHENG, [bx, 872], bodyS), alpha: loom });
  // 头茬一层（第 4 个留出来，待会儿要挑走）
  SLOT.forEach((hx, i) => { if (i !== 3) passes.push({ ...headAt(SHENG, [hx, HEADY], headS), alpha: loom }); });
  // 箱外等换头的那个影身
  const standPos = [1580, 1002], standS = 0.62;
  passes.push({ ...bodyAt(SHENG, standPos, standS), alpha: loom });
  // 正在换的那颗头：从第 4 个位置挑到影身脖子上
  const lp = ramp(u, 3.0, 4.9, EASE.draw);
  const dst = [standPos[0] + neckOf(SHENG)[0] * standS, standPos[1] + neckOf(SHENG)[1] * standS];
  const hx = lerp(SLOT[3], dst[0], lp), hy = lerp(HEADY, dst[1], lp) - Math.sin(Math.PI * lp) * 118;
  const hs = lerp(headS, standS, lp);
  passes.push(headAt(SHENG, [hx, hy], hs));
  passes[passes.length - 1].alpha = loom;
  const keep = 1 - ramp(u, 3.0, 3.25, EASE.linear);                                   // 挑走前那颗头先摆着
  if (keep > 0) passes.push({ ...headAt(SHENG, [SLOT[3], HEADY], headS), alpha: loom * keep });
  lit(c, ctx, passes);

  // 箱框、盖、搁板口
  c.save(); c.globalAlpha = loom;
  const wood = '#241a10';
  c.strokeStyle = wood; c.lineWidth = 26; c.strokeRect(BOX.x, BOX.y, BOX.w, BOX.h);
  const lid = ramp(u, 0.5, 2.1, EASE.settle);                                          // 盖掀起来
  c.fillStyle = wood; c.fillRect(BOX.x - 8, BOX.y - 22 - 172 * lid, BOX.w + 16, 24);
  c.fillStyle = rgba('#3a2a18', 0.9); c.fillRect(BOX.x - 8, BOX.y - 22 - 172 * lid + 24, BOX.w + 16, 10);
  c.fillStyle = rgba(C.night, 0.55); c.fillRect(BOX.x, BOX.y + 330, BOX.w, 26);
  // 箱扣
  c.fillStyle = rgba(C.lamp, 0.8); c.fillRect(BOX.x + BOX.w / 2 - 26, BOX.y + BOX.h - 16, 52, 16);
  c.restore();

  // 挑子：一根竹挑，前头分叉，挑尖挑着这颗头；落位后挑子往上一提，离开
  const pickA = ramp(u, 2.9, 3.15, EASE.linear) * (1 - ramp(u, 4.7, 5.1, EASE.sine));
  if (pickA > 0) {
    const lift = 300 * ramp(u, 4.7, 5.4, EASE.settle);
    const tipY = hy - 196 * hs - lift;
    c.save(); c.globalAlpha = loom * pickA; c.lineCap = 'round';
    c.strokeStyle = '#0f0a05'; c.lineWidth = 13; c.beginPath(); c.moveTo(hx + 104, tipY - 320); c.lineTo(hx, tipY); c.stroke();
    c.strokeStyle = '#e8dcc2'; c.lineWidth = 6; c.beginPath(); c.moveTo(hx + 104, tipY - 320); c.lineTo(hx, tipY); c.stroke();
    c.strokeStyle = '#0f0a05'; c.lineWidth = 6; c.beginPath(); c.moveTo(hx, tipY); c.lineTo(hx - 22, tipY + 34); c.moveTo(hx, tipY); c.lineTo(hx + 22, tipY + 30); c.stroke();
    c.restore();
  }
  text(c, tx('R5a', 'a'), CX, 1014, { size: 36, color: C.bone, align: 'center', tracking: 0.03, alpha: win(u, 5.2, DUR('R5a') - 0.3, 0.5) });
}

// ---------- R5b 四类角 ----------
const CELL = [[118, 168], [1000, 168], [118, 552], [1000, 552]], CW = 802, CH = 360;
const ROLE_CH = { sheng: '生', dan: '旦', jing: '净', chou: '丑' };
const SHOW = [0.4, 3.7, 7.0, 10.3];
function drawR5b(c, ctx, tau) {
  const u = tau - T.R5b, f = flame(ctx.t);
  cloth(c, LAMP.x + f.dx, LAMP.y + f.dy, 0.78 * f.k, [0, 0, W, H], { spread: 1.55 });
  const passes = [];
  ROLE_ORDER.forEach((role, i) => {
    const ap = ramp(u, SHOW[i] - 1.1, SHOW[i] - 0.1, EASE.enter);
    if (ap <= 0) return;
    const [cx0, cy0] = CELL[i];
    // 净 扎个马步，比别的高矮不一时也压住一格
    const pose = role === 'jing'
      ? { x: cx0 + CW / 2, y: cy0 + CH - 8, s: 0.33, a: { ...POSE_STAND, legFront: 0.34, legBack: -0.3, armFrontU: 0.7, armFrontF: 0.5 } }
      : { x: cx0 + CW / 2, y: cy0 + CH - 8, s: 0.37, a: POSE_STAND };
    passes.push({ T: ROLES[role], pose, alpha: ap });
  });
  lit(c, ctx, passes);

  // 格线、格名、当前一格的高亮
  let cur = -1; for (let i = 0; i < 4; i++) if (u >= SHOW[i] - 0.1) cur = i;
  ROLE_ORDER.forEach((role, i) => {
    const [cx0, cy0] = CELL[i], on = i === cur;
    c.save(); c.globalAlpha = ramp(u, SHOW[i] - 1.1, SHOW[i] - 0.1, EASE.sine);
    c.strokeStyle = rgba(on ? C.lamp : C.bone, on ? 0.55 : 0.16); c.lineWidth = on ? 3 : 1.6;
    c.strokeRect(cx0, cy0, CW, CH);
    text(c, ROLE_CH[role], cx0 + 26, cy0 + 78, { size: 66, color: on ? C.lamp : C.bone, alpha: on ? 1 : 0.72, tracking: 0.05 });
    c.restore();
  });
  text(c, tx('R5b', 'a'), CX, 946, { size: 34, color: C.bone, align: 'center', tracking: 0.06, alpha: win(u, 11.0, DUR('R5b') - 0.3, 0.5) });
  text(c, tx('R5b', 'b'), CX, 1004, { size: 30, color: rgba(C.bone, 0.82), align: 'center', tracking: 0.02, alpha: win(u, 11.0, DUR('R5b') - 0.3, 0.5) });
}

// ---------- R5c 一路刀法 ----------
function drawR5c(c, ctx, tau) {
  const u = tau - T.R5c, f = flame(ctx.t);
  cloth(c, CX, 520, 0.68 * f.k, [0, 0, W, H], { spread: 1.5 });
  const nf = held(u + 0.7, 6) * 6;                    // 每秒六颗，按帧吸附，切得干脆
  const n0 = Math.floor(nf), passes = [];
  for (let j = n0; j > n0 - 5; j--) {
    if (j < 0) continue;
    const age = nf - j;                               // 0..5
    if (age < 0 || age > 5) continue;
    const x = lerp(2150, -560, age / 4.6);
    const y = 556 + 62 * (hash2(j) - 0.5) * 2;
    const s = 1.24 + 0.34 * hash2(j + 91, 7);
    passes.push({ ...headAt(familyTable(j), [x, y], s), alpha: clamp(1.3 - age / 4.4) });
  }
  lit(c, ctx, passes);
  // 一列很淡的刻度，像一条尺
  c.save(); c.globalAlpha = 0.14; c.strokeStyle = C.bone; c.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) { const y = 840 + i * 22; c.beginPath(); c.moveTo(150, y); c.lineTo(240, y); c.stroke(); }
  c.restore();
  text(c, tx('R5c', 'a'), CX, 985, { size: 40, color: C.bone, align: 'center', tracking: 0.05, alpha: win(u, 2.2, DUR('R5c') - 0.3, 0.5) });
}
// 小的确定性散列（按 seed 取形状，不用 Math.random）
function hash2(j, seed = 3) { const s = Math.sin(j * 12.9898 + seed * 78.233) * 43758.5453; return s - Math.floor(s); }

// ---------- R5d 收 ----------
function drawR5d(c, ctx, tau) {
  const u = tau - T.R5d, f = flame(ctx.t);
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

export function drawR5(c, tau, ctx) {
  if (tau < T.R5b) return drawR5a(c, ctx, tau);
  if (tau < T.R5c) return drawR5b(c, ctx, tau);
  if (tau < T.R5d) return drawR5c(c, ctx, tau);
  return drawR5d(c, ctx, tau);
}
