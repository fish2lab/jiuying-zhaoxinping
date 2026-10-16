// 五 · 签（R3a/R3b/R3d/R3e）
// 两根签管十一块皮，够不到的地方交给重力。
//   R3a 十一比三：影人沿关节散成一地零件，每块编号；十个线结依次亮起；三根签插上来，重新合拢。
//   R3b 撤签：前手那根签抽走，整条胳膊按阻尼摆垂下来；腿一直没有签，跟着身子荡。
//   R3d 一口两手：翻到幕后，逆光里一双手攥着一把签，指头一动，布上的影人是个活人。
//   R3e 几个数字摆一个姿势：同一双手化成一排滑杆，滑杆动，影人动；滑杆回零，影人站直。
// 爆炸图把每块皮绕自己的关节散开：矩阵由 solve() 的组合姿态再各自加一段「绕自身重心平移+旋转」得到。
import { clamp, lerp, ramp, win, EASE, hash } from '../engine/time.js';
import { C, W, H, CX, FONT, rgba } from '../engine/tokens.js';
import { text, label, apply, mul } from '../engine/paint.js';
import { cloth, flame, optics, lampGlow } from '../engine/light.js';
import { PARTS, solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { stage, rod, POSE_STAND, STAND, ROD_FOOT, LAMP, dropArm } from '../art/stage.js';
import { backstage, performer, rod3 } from '../art/backstage.js';
import { mixCam } from '../engine/space.js';
import { caption } from '../art/bench.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R3'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 部件按绘制顺序（父在前）：和 wusheng 里的 ORDER 一致，自己排一遍，不改共享文件
const PORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);

// ---------- 几何 ----------
const centroid = (Mk, poly) => { let x = 0, y = 0; for (const p of poly) { const q = apply(Mk, p); x += q[0]; y += q[1]; } return [x / poly.length, y / poly.length]; };

// 爆炸图：每个关节拉开一道一样宽的缝，子件沿各自的方向（屏幕坐标）离开父件；缝沿着关节链累加，
// 所以手离胸最远、头和裙子只离开一道缝。整体同时缩小一点、往上提，腿不出画。
const XDIR = {
  chest: [0, 0], head: [0, -1], skirt: [0, 1],
  armFrontU: [-1, -0.2], armFrontF: [-0.8, 0.55], handFront: [-0.55, 0.85],
  armBackU: [1, -0.2], armBackF: [0.8, 0.55], handBack: [0.55, 0.85],
  legFront: [-0.5, 1], legBack: [0.5, 1],
};
// 编号：从头往下、先前手后后手；标签沿这个方向拉出去
const NUM = ['head', 'chest', 'skirt', 'armFrontU', 'armFrontF', 'handFront', 'armBackU', 'armBackF', 'handBack', 'legFront', 'legBack'];
const TAG = {
  head: [-150, -40], chest: [70, -150], skirt: [-150, 40],
  armFrontU: [-110, -110], armFrontF: [-140, -30], handFront: [-110, 60],
  armBackU: [120, -110], armBackF: [140, -20], handBack: [110, 60],
  legFront: [-130, 20], legBack: [130, 20],
};
const GAP = 58;
function explode(e) {
  const root = { x: STAND.x - 40 * e, y: lerp(STAND.y, 905, e), s: lerp(STAND.s, 0.66, e) };
  const M0 = solve({ ...root, a: POSE_STAND }), M = {}, off = {};
  const offOf = k => off[k] || (off[k] = (() => { const p = PARTS[k].parent, o = p ? offOf(p) : [0, 0], d = XDIR[k], l = Math.hypot(d[0], d[1]) || 1; return [o[0] + GAP * e * d[0] / l, o[1] + GAP * e * d[1] / l]; })());
  for (const k of PORDER) { const o = offOf(k), m = M0[k].slice(); m[4] += o[0]; m[5] += o[1]; M[k] = m; }
  return M;
}

// 亮子 + 一个影人（可选：用给定的每块矩阵，而不是组合姿态）
function lit(c, ctx, o) {
  const { M, d = 0, k = 1, alpha = 1, ribbon = 0.15 * Math.sin(ctx.t * 1.3) } = o;
  const f = flame(ctx.t), L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy };
  cloth(c, L.x, L.y, k * f.k, o.rect || [0, 0, W, H], { spread: 1.15 });
  const { m, w } = optics(1, d, LAMP.s);
  const g = ctx.P.begin(ctx.scale);
  drawPuppet(g, M, { t: ctx.t, ribbon, color: 1, alpha });
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  return { L, m, w };
}

// ---------- R3a 十一比三 ----------
const CAP_X = 150, CAP_Y = 1014;
function drawR3a(c, ctx, u) {
  // 0.8s 起沿关节拉开；6.2s 起合拢，三根签同时从下面插上来
  const e = ramp(u, 0.8, 2.6, EASE.draw) * (1 - ramp(u, 6.2, 8.0, EASE.draw));
  const M = explode(e);
  lit(c, ctx, { M });

  // 编号：每块皮一个等宽小号码，一条细引线连到皮上
  const tagOut = 1 - ramp(u, 5.9, 6.5, EASE.sine);
  NUM.forEach((k, i) => {
    const a = ramp(u, 2.5 + i * 0.15, 2.8 + i * 0.15, EASE.sine) * tagOut; if (a <= 0) return;
    const p = centroid(M[k], PARTS[k].poly), q = [p[0] + TAG[k][0], p[1] + TAG[k][1]], l = Math.hypot(TAG[k][0], TAG[k][1]);
    const q0 = [q[0] - TAG[k][0] / l * 16, q[1] - TAG[k][1] / l * 16];
    c.save(); c.globalAlpha = a; c.strokeStyle = rgba(C.ink, 0.7); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q0[0], q0[1]); c.stroke();
    c.fillStyle = C.ink; c.beginPath(); c.arc(p[0], p[1], 3, 0, Math.PI * 2); c.fill(); c.restore();
    label(c, String(i + 1).padStart(2, '0'), q[0], q[1] + 7, { size: 22, color: C.ink, align: 'center', alpha: a });
  });

  // 十个关节：子件的轴和父件上对应的那一点之间一条虚线，轴上一个铆钉圈，依次亮起
  const knots = NUM.filter(k => PARTS[k].parent), ringOut = 1 - ramp(u, 8.4, 9.2, EASE.sine);
  knots.forEach((k, i) => {
    const a = ramp(u, 4.4 + i * 0.16, 4.7 + i * 0.16, EASE.sine) * ringOut; if (a <= 0) return;
    const p = apply(M[k], PARTS[k].pivot), q = apply(M[PARTS[k].parent], PARTS[k].pivot);
    c.save(); c.globalAlpha = a;
    c.strokeStyle = rgba(C.ink, 0.55); c.lineWidth = 1; c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); c.setLineDash([]);
    for (const r of [p, q]) { c.strokeStyle = C.lampDeep; c.lineWidth = 2.4; c.beginPath(); c.arc(r[0], r[1], 8, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = C.lampDeep; c.beginPath(); c.arc(p[0], p[1], 2.6, 0, Math.PI * 2); c.fill();
    c.restore();
  });

  // 三根签沿自己的方向从画面下面推上来
  const A = rodAnchors(M);
  ['neck', 'handFront', 'handBack'].forEach((key, j) => {
    const r0 = ramp(u, 6.3 + j * 0.15, 8.0 + j * 0.15, EASE.settle); if (r0 <= 0) return;
    const top = A[key], ft = ROD_FOOT[key], dx = ft[0] - top[0], dy = ft[1] - top[1], l = Math.hypot(dx, dy), s = (1 - r0) * 900;
    rod(c, [top[0] + dx / l * s, top[1] + dy / l * s], [ft[0] + dx / l * s, ft[1] + dy / l * s]);
  });

  // 字幕一句，分三截长出来：11 块皮 → 10 个关节 → 3 根签
  const n = [...tx('R3a', 'n')].length;
  const p = Math.max(ramp(u, 2.6, 3.0, EASE.linear) * 5, ramp(u, 4.5, 5.0, EASE.linear) * 9 + 5 * (u > 4.5), ramp(u, 6.4, 6.8, EASE.linear) * 7 + 14 * (u > 6.4)) / n;
  text(c, tx('R3a', 'n'), CAP_X, CAP_Y, { size: 36, color: C.ink, tracking: 0.04, p, alpha: 1 - ramp(u, 9.6, 10, EASE.sine) });
}

// ---------- R3b 撤签 ----------
// 先把前手抬平（签跟着），然后那根签顺着自己的方向抽下去、出画；胳膊没了控制，按阻尼摆垂下来来回荡。
const ARM_UP = { armFrontU: 1.45, armFrontF: 0.25, handFront: 0.1 };
function drawR3b(c, ctx, u) {
  const t0 = 1.9, tr = Math.max(0, u - t0), on = u > t0;
  const lift = ramp(u, 0.2, 1.5, EASE.draw);
  const sway = tr => Math.exp(-0.28 * tr) * Math.sin(2 * Math.PI * 0.55 * tr);
  const bx = on ? 34 * sway(tr) : 0;
  const up = k => lerp(POSE_STAND[k], ARM_UP[k], lift);
  const pose = on ? {
    ...POSE_STAND,
    armFrontU: dropArm(ARM_UP.armFrontU, tr, 0.62, 0.09), armFrontF: dropArm(ARM_UP.armFrontF, tr - 0.1, 0.7, 0.09),
    handFront: dropArm(ARM_UP.handFront, tr - 0.16, 0.8, 0.09),
    legFront: POSE_STAND.legFront + 0.45 * sway(tr - 0.22), legBack: POSE_STAND.legBack - 0.38 * sway(tr - 0.36),
  } : { ...POSE_STAND, armFrontU: up('armFrontU'), armFrontF: up('armFrontF'), handFront: up('handFront') };
  stage(c, ctx, { pose, root: { x: STAND.x + bx, y: STAND.y, s: STAND.s }, rods: on ? { neck: 1, handBack: 1 } : { neck: 1, handFront: 1, handBack: 1 } });
  if (on) {
    // 抽走的那根签：从松手那一刻的着力点，顺着签身往下滑出画面
    const top = rodAnchors(solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: { ...POSE_STAND, ...ARM_UP } })).handFront, ft = ROD_FOOT.handFront;
    const dx = ft[0] - top[0], dy = ft[1] - top[1], l = Math.hypot(dx, dy), sl = 1400 * ramp(tr, 0, 0.9, EASE.lift);
    if (sl < 1390) rod(c, [top[0] + dx / l * sl, top[1] + dy / l * sl], [ft[0] + dx / l * sl, ft[1] + dy / l * sl]);
  }
  text(c, tx('R3b', 'a'), CAP_X, CAP_Y, { size: 36, color: C.ink, tracking: 0.04, alpha: win(u, 0.8, 7.9, 0.4) });
}

// ---------- R3d 一口两手 ----------
// 翻到幕后：吊灯在上，布上两个影人一左一右、面对面地演；布后两位艺人（上线、下线），
// 各攥着自己那个影人的签，指头一动，影人跟着动。镜头慢慢推到手上。唱的时候头轻轻点。
const R3D_CAM0 = { yaw: Math.PI + 0.78, pitch: 0.14, z: 0.92, at: [-150, 500, 0] };
// 推到头要同时收住两位艺人和两个影人，所以终点比单影人那版退了一档、往右偏一点
const R3D_CAM1 = { yaw: Math.PI + 0.82, pitch: 0.12, z: 1.04, at: [-118, 506, 0] };
// 布上两个影人：u 小的落在屏右、u 大的落在屏左；flip 让其中一个转过身，两个面对面（不是各演各的）
const R3D_FIGS = [
  { x: -6, u: 170, feet: 540, s: 0.32, flip: true },   // z = -230 那个，朝左
  { x: -6, u: 630, feet: 540, s: 0.32 },               // z = +230 那个，朝右
];
// 布后两位艺人，各站在自己那个影人的正后方（同一条 z），两只手攥着那个影人的签
const R3D_PERF = [
  { foot: [-200, 0, -230], puppet: 0 },                // 管屏右那个
  { foot: [-200, 0, 230], puppet: 1 },                 // 管屏左那个
];
function drawR3d(c, ctx, u) {
  const t = ctx.t, dur = 10;                                      // 设计时长，不是 plan.js 里的实际时长
  // 两个影人各摆各的：相位错开，看着像对着演，不是同一个动作复制两份。按全片时间走，段与段相接不跳。
  const g1 = 0.5 + 0.5 * Math.sin(t * 1.15), g2 = 0.5 + 0.5 * Math.sin(t * 1.7 + 1.2);
  const g3 = 0.5 + 0.5 * Math.sin(t * 1.30 + 2.1), g4 = 0.5 + 0.5 * Math.sin(t * 1.85 + 0.4);
  const poseOf = (a, b) => ({ ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.60 * a, armFrontF: POSE_STAND.armFrontF - 0.32 * a,
    handFront: POSE_STAND.handFront + 0.26 * a, head: POSE_STAND.head - 0.20 * b,
    chest: POSE_STAND.chest + 0.05 * Math.sin(t * 1.3), legFront: POSE_STAND.legFront + 0.12 * b });
  const poses = [poseOf(g1, g2), poseOf(g3, g4)], curls = [[g2, g1], [g4, g3]];
  const k = ramp(u, 0, 1.2, EASE.sine);
  const cam = mixCam(R3D_CAM0, R3D_CAM1, ramp(u, 0, dur, EASE.draw));
  const { V, figs: back, lamp } = backstage(c, ctx, { figs: R3D_FIGS.map((f, i) => ({ ...f, pose: poses[i] })), k, cam });
  // 两位艺人各攥自己那个影人的签，手跟着影人的动作一起动；候场的签攥在下面那只手里
  R3D_PERF.forEach((pf, i) => {
    const hands = [[-110, 420 + 24 * g2, 0], [-118, 340 + 46 * g1, 0]];
    const P = performer(c, V, { foot: pf.foot, fwd: [1, 0, 0], h: 560, lean: 0.16, stoop: 0.12, hands, curl: curls[i], lamp, nod: 0.05 * Math.sin(t * 3.1 + i) });
    const A = back[pf.puppet].anchors, [h0, h1] = P.hands;
    rod3(c, V, A.neck, h0); rod3(c, V, A.handFront, h1); rod3(c, V, A.handBack, h1);
    for (let j = 0; j < 3; j++) rod3(c, V, [h1[0] + 120 + 14 * j, h1[1] + 150 + 26 * j + 6 * Math.sin(t * 1.6 + j + i), h1[2] - 60 + 34 * j], h1, { alpha: 0.85 });
    P.drawHands();
  });

  caption(c, tx('R3d', 'a'), win(u, 0.9, 5.4, 0.4));
  label(c, tx('R3d', 'src'), CX, 1042, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: win(u, 0.9, 5.4, 0.4) });
  caption(c, tx('R3d', 'b'), win(u, 5.8, dur - 0.2, 0.4));
}

// ---------- R3e 几个数字摆一个姿势 ----------
// 布上直接画四条细墨线当滑轨，墨点是滑块，右边等宽小字是读数。滑块动，影人动；回零，影人站直。
const SLIDERS = [
  { k: '肩', tgt: 0.62 }, { k: '肘', tgt: -0.95 }, { k: '头', tgt: -0.34 }, { k: '腿', tgt: 0.50 },
];
function drawR3e(c, ctx, u) {
  const drive = clamp((u - 1.4) / 2.0), zero = clamp((u - 4.8) / 1.8);
  const v = SLIDERS.map((s, i) => s.tgt * EASE.draw(clamp(drive - i * 0.06)) * (1 - EASE.settle(clamp(zero - i * 0.05))));
  const pose = { ...POSE_STAND, armFrontU: POSE_STAND.armFrontU + v[0], armFrontF: POSE_STAND.armFrontF + v[1], head: v[2], legFront: POSE_STAND.legFront + v[3] };
  lit(c, ctx, { M: solve({ x: 560, y: 960, s: 0.7, a: pose }) });

  const a0 = ramp(u, 0.3, 1.3, EASE.sine);
  SLIDERS.forEach((s, i) => {
    const a = a0 * ramp(u, 0.3 + i * 0.12, 1.1 + i * 0.12, EASE.sine); if (a <= 0) return;
    const y = 340 + i * 120, x0 = 1060, x1 = 1600, mid = (x0 + x1) / 2, kn = lerp(x0, x1, (v[i] + 1) / 2);
    c.save(); c.globalAlpha = a;
    c.strokeStyle = rgba(C.ink, 0.55); c.lineWidth = 1.2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
    for (const [xx, hh] of [[x0, 8], [mid, 14], [x1, 8]]) { c.beginPath(); c.moveTo(xx, y - hh); c.lineTo(xx, y + hh); c.stroke(); }
    c.strokeStyle = C.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(mid, y); c.lineTo(kn, y); c.stroke();
    c.fillStyle = C.ink; c.beginPath(); c.arc(kn, y, 9, 0, Math.PI * 2); c.fill();
    c.restore();
    text(c, s.k, x0 - 34, y + 11, { size: 30, color: C.ink, align: 'right', alpha: a });
    label(c, `${v[i] >= 0 ? '+' : '−'}${Math.abs(v[i]).toFixed(2)}`, x1 + 120, y + 8, { size: 22, color: Math.abs(v[i]) < 0.005 ? C.inkSoft : C.ink, align: 'right', alpha: a });
  });

  text(c, tx('R3e', 'a'), 820, CAP_Y, { size: 34, color: C.ink, tracking: 0.03, alpha: win(u, 1.6, 7.8, 0.4) });
}

// 重排后每镜都短了，下面四个函数里的秒数还是按设计时长（R3a 10、R3b 8、R3d 10、R3e 8）写的，
// 所以在入口把镜内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
// 只缩放动画用的时间，ctx.t（全片时间，灯焰、呼吸）不动。
const K = { R3a: 10 / 7, R3b: 8 / 6, R3d: 10 / 9, R3e: 8 / 6 };
export function drawR3(c, tau, ctx) {
  if (tau < T.R3b) return drawR3a(c, ctx, (tau - T.R3a) * K.R3a);
  if (tau < T.R3d) return drawR3b(c, ctx, (tau - T.R3b) * K.R3b);
  if (tau < T.R3e) return drawR3d(c, ctx, (tau - T.R3d) * K.R3d);
  return drawR3e(c, ctx, (tau - T.R3e) * K.R3e);
}
