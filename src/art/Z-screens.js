// 尾声「新屏」的画具：画面正中一块大窗演大屏皮影戏；大窗背后、左右两侧是一面设备墙——平板、几种手机、笔记本、
// 显示器、VR 头显、有人在点的交互大屏、有人站在里面的环幕的线框，每块屏里演一小段皮影。设备立在三条传送带上（带面是三条细线，和大窗的上沿、下沿对齐），一起往右走：
// 左边的从画外进来，走到大窗边上由清楚变虚、变淡，隐没在大窗后面；从大窗右边出来时反过来，由虚变实，再走出画外。
//
// 画法：
//   设备外框是统一的单色线稿（暖黑机身、骨白细线），只有屏里的影人是彩色的。
//   每台设备先画进它那一型的「卡片」离屏层（整机加一圈留白，按输出像素的固定尺寸缓存，每次用之前清空重画，不读回）。
//   屏里的戏也画在卡片上：先铺一块被灯照透的布，再把影人 multiply 上去。影人贴着布（d = 0），影子不放大不虚，
//   和「透过率层整张 multiply 到布上」是同一个结果，所以不必再开一张屏大小的透过率层。
//   虚：不用 ctx.filter。卡片一次次缩一半（每次是 2×2 平均），再一级级平滑放大回原尺寸，就是一张虚图；
//   按虚的程度在相邻两级之间按比例混（先在混合层里 lighter 相加，再整张按透明度叠到画面上）。
//   卡片按设备位置的小数部分错开画、整数像素贴上去：传送带每帧走一像素多一点，也不会一顿一顿。
//   传送带和屏里的小戏都按全片时间 ctx.t 走（待机的小动作），不受字幕 hold 放慢的影响，段与段相接不跳。
import { clamp, lerp, keys, EASE, hash } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { layer, overlay, mul, apply } from '../engine/paint.js';
import { cloth, flame } from '../engine/light.js';
import { rod, POSE_STAND } from './stage.js';
import { WRIST } from '../puppet/wusheng.js';
import { ROLES, solveT, drawT, placePose } from '../puppet/roles.js';
import { solveFan, drawFan, rodsFan, POSE_FAN } from '../puppet/r4-fan.js';

// ---------- 大窗 ----------
// 1108×623 ≈ 画面面积的三分之一，16:9；比正中略低 20 像素，上方留出字幕的位置
export const WIN = { x: 406, y: 248, w: 1108, h: 623, r: 6 };
// k = 0 是满屏的亮子，k = 1 缩成大窗
export const winRect = k => [lerp(0, WIN.x, k), lerp(0, WIN.y, k), lerp(W, WIN.w, k), lerp(H, WIN.h, k)];
// 大窗里的戏：fn(g) 按满屏的逻辑坐标画（可以用 stage()、投影器），先画进 ctx.scratch，再缩进大窗。k = 0 时直接画在 c 上。
export function bigWindow(c, ctx, R, k, fn) {
  if (k <= 0) { fn(c); return; }
  c.save();
  c.beginPath(); c.roundRect(R[0], R[1], R[2], R[3], WIN.r * k); c.clip();
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  overlay(c, ctx, fn, { rect: R });
  c.restore();
  c.save(); c.strokeStyle = rgba(C.bone, 0.5 * k); c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(R[0] - 0.75, R[1] - 0.75, R[2] + 1.5, R[3] + 1.5, WIN.r * k + 0.75); c.stroke();
  c.restore();
}

// ---------- 程式动作：一轮 P 秒，K 是一轮里的关键帧 [相位 0..1, 目标姿势（在 home 上改哪几个关节）, 缓动] ----------
const JOINTS = ['chest', 'head', 'armFrontU', 'armFrontF', 'handFront', 'armBackU', 'armBackF', 'handBack', 'legFront', 'legBack', 'skirt'];
export const LIANG = { armFrontU: 2.2, armFrontF: 0.3, handFront: -0.15, armBackU: -0.95, armBackF: -0.45, chest: -0.05, head: 0.08, legFront: 0.32, legBack: -0.24 };
export const POINT = { armFrontU: 1.55, armFrontF: 0.05, handFront: 0, chest: -0.06, head: -0.04, armBackU: -0.5 };
export const KICK = { legFront: 1.15, legBack: -0.04, chest: 0.13, armFrontU: 2.1, armFrontF: 0.4, armBackU: -1.1, head: 0.06 };
export const ANTIC = { legFront: -0.2, chest: -0.06 };
const QING = { chest: -0.2, head: -0.15, armFrontU: 1.25, armFrontF: 0.75, armBackU: 1.05, armBackF: 0.75, legFront: 0.25 };
const WHIP_UP = { armFrontU: 2.9, armFrontF: 0.6, handFront: -0.7, chest: 0.07 };
const WHIP = { armFrontU: 1.55, armFrontF: 0.05, handFront: 0.75, chest: -0.09, armBackU: -0.7, head: -0.04 };
const MOVES = {
  liang: { P: 5.6, K: [[0, {}], [0.12, {}], [0.3, LIANG, EASE.settle], [0.62, LIANG, EASE.linear], [0.82, {}, EASE.draw], [1, {}]] },
  point: { P: 4.8, K: [[0, {}], [0.2, {}], [0.36, POINT, EASE.enter], [0.66, POINT, EASE.linear], [0.86, {}, EASE.draw], [1, {}]] },
  kick: { P: 4.4, K: [[0, {}], [0.25, {}], [0.34, ANTIC, EASE.sine], [0.44, KICK, EASE.enter], [0.6, KICK, EASE.linear], [0.82, {}, EASE.settle], [1, {}]] },
  whip: { P: 4.2, K: [[0, {}], [0.18, {}], [0.38, WHIP_UP, EASE.sine], [0.46, WHIP, EASE.enter], [0.62, WHIP, EASE.linear], [0.86, {}, EASE.settle], [1, {}]] },
  qing: { P: 6.0, K: [[0, {}], [0.15, {}], [0.36, QING, EASE.draw], [0.66, QING, EASE.linear], [0.88, {}, EASE.settle], [1, {}]] },
};
// 一轮动作在时刻 t 的姿势（只由 t 算出来；首尾两帧都是 home，轮与轮相接不跳）
const KF = new Map();
export function cycle(t, P, home, K, tag = '') {
  const key = tag && tag + ':' + JOINTS.map(k => home[k] || 0).join(',');
  let V = key && KF.get(key);
  if (!V) { V = K.map(([p, o, e]) => [p, JOINTS.map(k => (k in o ? o[k] : home[k] || 0)), e]); if (key) KF.set(key, V); }
  const v = keys((((t % P) + P) % P) / P, V);
  return Object.fromEntries(JOINTS.map((k, i) => [k, v[i]]));
}
const moveAt = (move, role, t) => { const M = MOVES[move]; return cycle(t, M.P, HOME[role], M.K, move + role); };

// ---------- 影人：生旦净丑（roles.js）和樊梨花（r4-fan.js），都只用它们导出的函数 ----------
const HOME = {
  sheng: POSE_STAND, jing: POSE_STAND, chou: POSE_STAND,
  dan: { ...POSE_STAND, armFrontU: 0.34, armFrontF: 0.24, armBackU: -0.12, armBackF: -0.06 },
  fan: { ...POSE_FAN, armFrontU: 0.6, armFrontF: 0.5, handFront: 0.15, armBackU: -0.3, armBackF: -0.34, legFront: 0.14, legBack: -0.12 },
};
const RS = { sheng: 1, dan: 0.97, jing: 1.08, chou: 0.92, fan: 1 };     // 各角相对的个头（照 R5b 的比例）
const DEF = { sheng: 'liang', dan: 'point', jing: 'kick', chou: 'qing', fan: 'whip' };
// 三根签的着力点：颈下一根，两只手各一根（丑的影身缩到八成，着力点跟着缩）
const anc = k => M => ({ neck: apply(M.chest, [2 * k, -596 * k]), handFront: apply(M.handFront, [-56 * k, (WRIST + 34) * k]), handBack: apply(M.handBack, [52 * k, (WRIST + 34) * k]) });
const PUP = {
  sheng: { solve: p => solveT(ROLES.sheng, p), draw: (g, M, o) => drawT(g, ROLES.sheng, M, { ...o, orn: { ribbon: 1 } }), anchors: anc(1) },
  dan: { solve: p => solveT(ROLES.dan, p), draw: (g, M, o) => drawT(g, ROLES.dan, M, o), anchors: anc(1) },
  jing: { solve: p => solveT(ROLES.jing, p), draw: (g, M, o) => drawT(g, ROLES.jing, M, o), anchors: anc(1) },
  chou: { solve: p => solveT(ROLES.chou, p), draw: (g, M, o) => drawT(g, ROLES.chou, M, o), anchors: anc(0.8) },
  fan: { solve: solveFan, draw: (g, M, o) => drawFan(g, M, { ...o, plume: 1, whip: 1 }), anchors: rodsFan },
};
// 朝向：sx = 1 面朝左（影人的本来朝向），-1 面朝右；过 0 就是转身（绕根的竖线镜像）
const flip = (M, x0, sx) => {
  if (sx === 1) return M;
  const F = [sx, 0, 0, 1, x0 * (1 - sx), 0];
  return Object.fromEntries(Object.entries(M).map(([k, m]) => [k, mul(F, m)]));
};

// ---------- 屏里的小戏 ----------
// 每块屏按「屏高 1080」的虚拟画幅排，宽按屏的比例；影人站在亮子上一样的位置和个头
const VH = 1080, FEET = 1010;
function puppet(g, t, q) {
  const P = PUP[q.role], s = q.s * RS[q.role], sx = Math.abs(q.sx) < 0.03 ? (q.sx < 0 ? -0.03 : 0.03) : q.sx;
  const a = { ...q.a, chest: (q.a.chest || 0) + 0.012 * Math.sin(t * 0.9), head: (q.a.head || 0) + 0.02 * Math.sin(t * 1.1) };
  const M = flip(P.solve({ x: q.x, y: q.y, s, a }), q.x, sx);
  P.draw(g, M, { t, alpha: 1, ribbon: 0.15 * Math.sin(t * 1.3), swing: q.swing || 0 });
  const A = P.anchors(M), k = s / 0.7, F = { neck: [q.x + 70 * k * sx, VH + 420], handFront: [q.x - 140 * k * sx, VH + 480], handBack: [q.x + 330 * k * sx, VH + 440] };
  for (const key of ['neck', 'handFront', 'handBack']) rod(g, A[key], F[key]);
}
// 一个角原地做一套程式动作
function solo(g, t, VW, role, move, x, sx, s) {
  const a = moveAt(move, role, t);
  const swing = role === 'fan' ? clamp(-(a.armFrontU - moveAt(move, role, t - 0.05).armFrontU) / 0.05 * 0.28, -0.5, 1) : 0;
  puppet(g, t, { role, x: VW * x, y: FEET, s, sx, a, swing });
}
// 来回走：走到一头转个身往回走，每步一颠
function walk(g, t, VW, role, s, amp) {
  const w = (2 * Math.PI) / 11, v = Math.cos(w * t), st = t * 6.2, go = Math.min(1, Math.abs(v) * 1.6);
  const a = { ...HOME[role], legFront: (HOME[role].legFront || 0) + 0.42 * Math.sin(st) * go, legBack: (HOME[role].legBack || 0) - 0.38 * Math.sin(st) * go,
    armFrontU: (HOME[role].armFrontU || 0) + 0.12 * Math.sin(st + 0.6) * go, skirt: 0.05 * Math.sin(st) * go };
  puppet(g, t, { role, x: VW * (0.5 + amp * Math.sin(w * t)), y: FEET - 9 * Math.abs(Math.sin(st)) * go, s, sx: -clamp(v * 4, -1, 1), a });
}
// 丑角式的点头摆手，一颠一颠
function nod(g, t, VW, role, s) {
  const b = t * 2.3, h = HOME[role];
  const a = { ...h, head: 0.12 * Math.sin(b * 2), chest: 0.04 * Math.sin(b), armFrontU: 0.95 + 0.55 * Math.sin(b), armFrontF: 1.0 + 0.3 * Math.sin(b + 0.6),
    armBackU: -0.3 - 0.45 * Math.sin(b + 1.4), legFront: (h.legFront || 0) + 0.2 * Math.max(0, Math.sin(b)) };
  puppet(g, t, { role, x: VW * 0.55, y: FEET - 14 * Math.abs(Math.sin(b)), s, sx: 1, a });
}
// 特写：只画头茬，填满屏，轻轻晃
function head(g, t, VW, role) {
  const T = ROLES[role], hb = T.headBox, s = Math.min((VW * 0.86) / (hb[2] - hb[0]), (VH * 0.8) / (hb[3] - hb[1]));
  const pose = placePose(T, [(hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2], [VW * 0.5, VH * 0.53 + 10 * Math.sin(t * 0.6)], s, { head: 0.045 * Math.sin(t * 0.7) });
  drawT(g, T, solveT(T, pose), { only: 'head', t, orn: { ribbon: role === 'sheng' ? 1 : 0 }, ribbon: 0.15 * Math.sin(t * 1.3) });
}
// 一块屏里的一段戏。q = { k: 动作或 walk/nod/head/duet, role, R（duet 右边的角）, ph（时间错开）}
function play(g, t, VW, q) {
  const tt = t + q.ph, f = flame(tt, 3), port = VW < VH;
  // 织纹压淡：一格 64 像素的纹缩到屏上只剩几像素，照原样会叠出一层方格
  cloth(g, VW * 0.5 + f.dx, VH * 0.4 + f.dy, 0.97 * f.k, [0, 0, VW, VH], { spread: 1.25, weaveAlpha: 0.08 });
  const s = port ? 0.72 : 0.68;
  if (q.k === 'head') return head(g, tt, VW, q.role);
  if (q.k === 'walk') return walk(g, tt, VW, q.role, s, port ? 0.1 : 0.24);
  if (q.k === 'nod') return nod(g, tt, VW, q.role, s);
  if (q.k === 'duet') { solo(g, tt, VW, q.role, DEF[q.role], 0.3, -1, 0.62); solo(g, tt + 2.6, VW, q.R, DEF[q.R], 0.7, 1, 0.62); return; }
  solo(g, tt, VW, q.role, q.k, port ? 0.56 : 0.58, 1, s);
}

// ---------- 设备线框 ----------
// 每型给整机 bw×bh、屏在机身里的位置 scr、屏角半径 sr、机身轮廓 body(path)、细节 deco(g)。H 是整机高（逻辑像素）
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); };
const seg = (g, x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const KIND = {
  // 全面屏手机（19.5:9）：窄边、大圆角，屏顶一枚药丸形的前摄，两侧几道按键
  phone(H) {
    const bw = Math.round(H * 0.485), b = bw * 0.055, r = bw * 0.17;
    return { bw, bh: H, scr: [b, b, bw - 2 * b, H - 2 * b], sr: r - b, body: p => p.roundRect(0, 0, bw, H, r),
      deco(g) {
        g.save(); g.fillStyle = C.night; g.beginPath(); g.roundRect(bw * 0.36, b + bw * 0.05, bw * 0.28, bw * 0.075, bw * 0.0375); g.fill(); g.stroke(); g.restore();
        seg(g, bw + 1.6, H * 0.26, bw + 1.6, H * 0.36); seg(g, -1.6, H * 0.21, -1.6, H * 0.26); seg(g, -1.6, H * 0.29, -1.6, H * 0.34);
      } };
  },
  // 老式手机（16:9）：上下宽边，听筒一道缝、一粒前摄，下边一颗圆的主屏键
  classic(H) {
    const bw = Math.round(H * 0.5), sb = bw * 0.065, tb = H * 0.115, r = bw * 0.15;
    return { bw, bh: H, scr: [sb, tb, bw - 2 * sb, H - 2 * tb], sr: 1, body: p => p.roundRect(0, 0, bw, H, r),
      deco(g) { seg(g, bw * 0.4, tb * 0.5, bw * 0.6, tb * 0.5); dot(g, bw * 0.29, tb * 0.5, 1.5); dot(g, bw / 2, H - tb / 2, tb * 0.3); } };
  },
  // 平板，竖放（3:4）
  tablet(H) {
    const bw = Math.round(H * 0.75), b = bw * 0.065, r = bw * 0.075;
    return { bw, bh: H, scr: [b, b, bw - 2 * b, H - 2 * b], sr: r * 0.45, body: p => p.roundRect(0, 0, bw, H, r),
      deco(g) { dot(g, bw / 2, b / 2, 1.4); seg(g, bw + 1.6, H * 0.08, bw + 1.6, H * 0.16); } };
  },
  // 平板，横放（4:3）
  pad(H) {
    const bw = Math.round(H * 1.36), b = H * 0.065, r = H * 0.075;
    return { bw, bh: H, scr: [b, b, bw - 2 * b, H - 2 * b], sr: r * 0.45, body: p => p.roundRect(0, 0, bw, H, r),
      deco(g) { dot(g, bw / 2, b / 2, 1.4); seg(g, bw * 0.84, -1.6, bw * 0.93, -1.6); } };
  },
  // 笔记本（屏 16:10）：屏盖立着，下面一条比屏宽的机身，前沿一道开盖的指槽
  laptop(H) {
    const lh = H * 0.9, bs = H * 0.04, bt = H * 0.055, bb = H * 0.07, sh = lh - bt - bb, sw = sh * 1.6, lw = sw + 2 * bs, bw = Math.round(lw * 1.16), x0 = (bw - lw) / 2;
    return { bw, bh: H, scr: [x0 + bs, bt, sw, sh], sr: 1,
      body: p => { p.roundRect(x0, 0, lw, lh, [H * 0.035, H * 0.035, 0, 0]); p.roundRect(0, lh, bw, H - lh, [0, 0, H * 0.05, H * 0.05]); },
      deco(g) { dot(g, bw / 2, bt / 2, 1.2); g.beginPath(); g.moveTo(bw / 2 - H * 0.12, lh); g.quadraticCurveTo(bw / 2, lh + (H - lh) * 0.9, bw / 2 + H * 0.12, lh); g.stroke(); } };
  },
  // VR 头显，正面：一整块面罩，下沿当中让出鼻梁，顶上一道头带；面罩上开两只目镜，各演一份同样的戏（双眼视图）
  vr(H) {
    const bw = Math.round(H * 1.9), y0 = H * 0.24, y1 = H, r = H * 0.26, nw = bw * 0.075, nh = H * 0.2;
    const ew = bw * 0.34, eh = H * 0.5, ey = y0 + (y1 - y0 - nh) / 2 - eh / 2 + nh * 0.25;
    return { bw, bh: H, scr: [0, y0, bw, y1 - y0], sr: r,
      views: [[bw * 0.29 - ew / 2, ey, ew, eh], [bw * 0.71 - ew / 2, ey, ew, eh]].map(v => ({ r: v, oval: true })),
      body: p => {
        p.moveTo(r, y0); p.lineTo(bw - r, y0); p.arcTo(bw, y0, bw, y0 + r, r); p.lineTo(bw, y1 - r); p.arcTo(bw, y1, bw - r, y1, r);
        p.lineTo(bw / 2 + nw, y1); p.bezierCurveTo(bw / 2 + nw * 0.7, y1 - nh, bw / 2 - nw * 0.7, y1 - nh, bw / 2 - nw, y1);
        p.lineTo(r, y1); p.arcTo(0, y1, 0, y1 - r, r); p.lineTo(0, y0 + r); p.arcTo(0, y0, r, y0, r); p.closePath();
      },
      deco(g) {
        g.beginPath(); g.moveTo(bw * 0.2, y0); g.bezierCurveTo(bw * 0.3, -H * 0.02, bw * 0.7, -H * 0.02, bw * 0.8, y0); g.stroke();
        seg(g, 0, (y0 + y1) / 2 - 6, -12, (y0 + y1) / 2 - 3); seg(g, bw, (y0 + y1) / 2 - 6, bw + 12, (y0 + y1) / 2 - 3);
        dot(g, bw / 2, y0 + H * 0.09, 1.6);
      } };
  },
  // 交互大屏：落地支架上一块横放的触摸屏（16:9），左边站着一个人伸手去点，点到的地方漾开几圈；屏底一排选角的小格
  touch(H) {
    const px = H * 0.3, ph = H * 0.56, pw = Math.round(ph * 16 / 9), py = H * 0.06, b = H * 0.022, bw = Math.round(px + pw), lx = [px + pw * 0.22, px + pw * 0.78];
    const P = { tap: 3.2, hit: [px + b + (pw - 2 * b) * 0.16, py + ph * 0.42] };
    return { bw, bh: H, scr: [px + b, py + b, pw - 2 * b, ph - 2 * b], sr: 1,
      body: p => { p.roundRect(px, py, pw, ph, H * 0.012); for (const x of lx) { p.rect(x - 2, py + ph, 4, H - py - ph - 4); p.roundRect(x - pw * 0.09, H - 4, pw * 0.18, 4, 2); } },
      deco(g, t) {
        // 屏底的小格：五个角，亮着的那一格跟着点的节拍换
        const n = 5, cw = (pw - 2 * b) * 0.06, gap = cw * 0.4, x0 = px + pw / 2 - (n * cw + (n - 1) * gap) / 2, cy = py + ph - b - cw * 0.45, on = Math.floor(t / P.tap) % n;
        for (let i = 0; i < n; i++) { g.save(); g.fillStyle = rgba(C.night, 0.55); g.beginPath(); g.roundRect(x0 + i * (cw + gap), cy - cw * 0.25, cw, cw * 0.5, 1.5); g.fill(); g.lineWidth = 0.8; g.strokeStyle = rgba(C.bone, i === on ? 0.9 : 0.35); g.stroke(); g.restore(); }
        // 人：头、身子、两条腿；前手伸到屏上，一拍一点
        const ph0 = (t % P.tap) / P.tap, reach = EASE.sine(clamp(ph0 / 0.25)) * (1 - EASE.sine(clamp((ph0 - 0.55) / 0.3)));
        const sh = [H * 0.13, H * 0.33], hand = [lerp(H * 0.2, P.hit[0], reach), lerp(H * 0.56, P.hit[1], reach)], el = [lerp(sh[0] + H * 0.02, (sh[0] + hand[0]) / 2, reach), lerp(H * 0.47, (sh[1] + hand[1]) / 2 + H * 0.03, reach)];
        g.save(); g.fillStyle = C.night2; g.strokeStyle = rgba(C.bone, 0.74); g.lineWidth = 1.4;
        g.beginPath(); g.arc(H * 0.12, H * 0.22, H * 0.055, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(H * 0.07, H * 0.31); g.lineTo(H * 0.17, H * 0.31); g.lineTo(H * 0.18, H * 0.62); g.lineTo(H * 0.06, H * 0.62); g.closePath(); g.fill(); g.stroke();
        seg(g, H * 0.09, H * 0.62, H * 0.08, H); seg(g, H * 0.15, H * 0.62, H * 0.17, H);
        g.lineWidth = 2.2; g.beginPath(); g.moveTo(sh[0], sh[1]); g.lineTo(el[0], el[1]); g.lineTo(hand[0], hand[1]); g.stroke();
        g.restore();
        // 点下去以后漾开的圈
        const rp = clamp((ph0 - 0.22) / 0.6);
        if (rp > 0 && rp < 1) for (let k = 0; k < 2; k++) { const q = clamp(rp * 1.3 - k * 0.3); if (q <= 0) continue; g.save(); g.strokeStyle = rgba(C.bone, 0.8 * (1 - q)); g.lineWidth = 1.2; dot(g, P.hit[0], P.hit[1], 3 + q * H * 0.12); g.restore(); }
      } };
  },
  // 环幕：一座半包围的弧形幕（约 190°），地台上站着一个人。真透视、接近平视（俯角约 9°，镜头比幕的上沿略高）：
  // 上沿、下沿都是椭圆弧，正中离得远、两端离得近；幕有 10 厘米厚，上沿多一圈窄窄的顶面、两端露出截面，看得出它朝哪边弯。
  // 人和幕用同一套投影，个头按米算（半径 2.6 米、幕高 3 米，人 1.72 米）。
  // 幕里的戏先画成一整张展开的长卷（宽高比 = 弧长 : 幕高），再切成竖条一条条贴到弧面上。
  cave(H) {
    const R = 2.6, TK = 0.1, HS = 3, TH = Math.PI * 0.53, PITCH = 0.15, DIST = 12, FOV = 10, N = 40, VWC = (VH * 2 * TH * R) / HS;
    const sp = Math.sin(PITCH), cp = Math.cos(PITCH), cam = [0, 1.5 + DIST * sp, DIST * cp];
    const proj = ([x, y, z]) => { const qx = x - cam[0], qy = y - cam[1], qz = z - cam[2], d = -qy * sp - qz * cp; return [(FOV * qx) / d, (-FOV * (qy * cp - qz * sp)) / d]; };
    const rim = (th, y, r = R) => [r * Math.sin(th), y, -r * Math.cos(th)], ths = Array.from({ length: N + 1 }, (_, i) => -TH + (2 * TH * i) / N);
    const raw = ths.flatMap(th => [proj(rim(th, HS)), proj(rim(th, HS, R + TK)), proj(rim(th, -0.12)), proj(rim(th, 0, R + TK))]);
    const x0 = Math.min(...raw.map(p => p[0])), y0 = Math.min(...raw.map(p => p[1])), k = H / (Math.max(...raw.map(p => p[1])) - y0);
    const P = w => { const p = proj(w); return [(p[0] - x0) * k, (p[1] - y0) * k]; };
    const bw = Math.round((Math.max(...raw.map(p => p[0])) - x0) * k), top = ths.map(th => P(rim(th, HS))), bot = ths.map(th => P(rim(th, 0)));
    const topO = ths.map(th => P(rim(th, HS, R + TK))), lip = [P(rim(-TH, -0.12)), P(rim(TH, -0.12))], ph0 = Math.max(...ths.map((_, i) => bot[i][1] - top[i][1]));
    const ends = [-TH, TH].map(th => [P(rim(th, HS)), P(rim(th, HS, R + TK)), P(rim(th, 0, R + TK)), P(rim(th, 0))]);
    const shape = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    // 人：背对镜头站在圆心偏右一点，面朝幕。先画两只胳膊（右手隔一阵抬起来朝幕上指一指，指出去的胳膊在身子后面），再画身子和头
    const man = (g, t) => {
      const fx = 0.45, fz = -0.35, ph = (t % 7) / 7, up = EASE.sine(clamp(ph / 0.2)) * (1 - EASE.sine(clamp((ph - 0.6) / 0.25)));
      const Q = (x, y, z = 0) => P([fx + x, y, fz + z]), m = Math.hypot(...[0, 1].map(i => Q(1, 1)[i] - Q(0, 1)[i]));   // 每米多少像素
      g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      const limb = pts => {
        const path = () => { g.beginPath(); pts.forEach((w, i) => { const q = Q(...w); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); };
        path(); g.strokeStyle = rgba(C.bone, 0.74); g.lineWidth = 0.085 * m + 2.4; g.stroke();
        path(); g.strokeStyle = C.night2; g.lineWidth = 0.085 * m; g.stroke();
      };
      limb([[-0.19, 1.38], [-0.235, 1.11], [-0.215, 0.86]]);
      limb([[0.19, 1.38], [lerp(0.235, 0.29, up), lerp(1.11, 1.36, up), lerp(0, -0.25, up)], [lerp(0.215, 0.38, up), lerp(0.86, 1.62, up), lerp(0, -0.5, up)]]);
      // 身子：一条闭合的轮廓，右半边写出来、左半边照镜像。圆肩，收腰，两条腿中间留一道缝
      const half = [[0.045, 1.5], [0.06, 1.455, 0.13, 1.45], [0.2, 1.39, 0.235, 1.36], [0.205, 1.25], [0.15, 1.02, 0.165, 1.14], [0.165, 0.9, 0.17, 0.96],
        [0.105, 0.06, 0.155, 0.48], [0.115, 0], [0.03, 0], [0.012, 0.8, 0.03, 0.42]];
      const to = (x, y, c) => { const e = Q(x, y); if (!c) return g.lineTo(e[0], e[1]); const q = Q(...c); g.quadraticCurveTo(q[0], q[1], e[0], e[1]); };
      g.beginPath(); g.moveTo(...Q(half[0][0], half[0][1]));
      for (let i = 1; i < half.length; i++) { const [x, y, cx, cy] = half[i]; to(x, y, cx === undefined ? null : [cx, cy]); }
      const n = half.length - 1; to(-half[n][0], half[n][1]);
      for (let i = n; i > 0; i--) { const [, , cx, cy] = half[i]; to(-half[i - 1][0], half[i - 1][1], cx === undefined ? null : [-cx, cy]); }
      g.closePath();
      g.fillStyle = C.night2; g.fill(); g.strokeStyle = rgba(C.bone, 0.74); g.lineWidth = 1.2; g.stroke();
      // 头：后脑勺，略扁的椭圆
      const hd = Q(0, 1.6);
      g.beginPath(); g.ellipse(hd[0], hd[1], 0.085 * m, 0.105 * m, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    };
    const body = p => { top.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); for (let i = N; i >= 0; i--) p.lineTo(bot[i][0], bot[i][1]); p.closePath(); };
    return { bw, bh: H, scr: [0, 0, bw, H], sr: 1, body,
      // 幕里的戏：展开的长卷画进一张离屏层（高按弧面上最高的那一条、乘输出倍数），一条条贴上去
      screen(g, t, clip) {
        const s = g.getTransform().a, h = Math.ceil(ph0 * s), w = Math.ceil((h * VWC) / VH), L = flat(w, h), f = L.c;
        f.setTransform(h / VH, 0, 0, h / VH, 0, 0); play(f, t, VWC, clip);
        for (let i = 0; i < N; i++) {
          // 每条用左上、右上、左下三个角定仿射；下沿比上沿弯得厉害，条的右下角会够不到下沿，所以往下多伸一点（伸出去的让地台盖住）
          const u0 = (w * i) / N, du = w / N, a = top[i], b = top[i + 1], c = bot[i], ov = i < N - 1 ? 1 : 0;
          const st = 1.02 + Math.max(0, bot[i + 1][1] - (c[1] + b[1] - a[1])) / (c[1] - a[1]);
          g.save(); g.transform((b[0] - a[0]) / du, (b[1] - a[1]) / du, ((c[0] - a[0]) * st) / h, ((c[1] - a[1]) * st) / h, a[0], a[1]);
          g.drawImage(L.cv, u0, 0, Math.min(du + ov, w - u0), h, 0, 0, Math.min(du + ov, w - u0), h); g.restore();
        }
        // 弧面朝两边转开，越到两端越暗一点，曲面才看得出来
        const gr = g.createLinearGradient(top[0][0], 0, top[N][0], 0);
        ths.forEach((th, i) => gr.addColorStop(clamp((top[i][0] - top[0][0]) / (top[N][0] - top[0][0])), rgba(C.night, 0.3 * Math.sin(th) ** 2)));
        g.save(); const p = new Path2D(); body(p); g.fillStyle = gr; g.fill(p); g.restore();
      },
      // 地台：幕脚下的半圆，前沿一道厚度；幕上的光照下来，靠幕脚亮、往前暗。再画幕的厚度：上沿一圈顶面、两端的截面
      deco(g) {
        g.save(); g.fillStyle = C.night2; g.strokeStyle = rgba(C.bone, 0.4); g.lineWidth = 1;
        g.beginPath(); bot.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(lip[1][0], lip[1][1]); g.lineTo(lip[0][0], lip[0][1]); g.closePath(); g.fill();
        const spill = g.createLinearGradient(0, bot[N / 2][1], 0, bot[0][1]);
        spill.addColorStop(0, rgba(C.bone, 0.2)); spill.addColorStop(1, rgba(C.bone, 0.04));
        g.fillStyle = spill; g.fill(); g.stroke();
        seg(g, bot[0][0], bot[0][1], bot[N][0], bot[N][1]);
        g.strokeStyle = rgba(C.bone, 0.6); g.lineWidth = 1;
        for (const q of [[...top, ...[...topO].reverse()], ...ends]) { shape(g, q); g.fillStyle = C.night2; g.fill(); g.fillStyle = rgba(C.bone, 0.1); g.fill(); g.stroke(); }
        g.restore();
      },
      front: man };
  },
  // 显示器（16:9）：窄边面板，一根立柱，一块底座
  monitor(H) { return stand(H, 16 / 9, 0.36); },
  // 带鱼屏（21:9）
  wide(H) { return stand(H, 21 / 9, 0.26); },
};
function stand(H, ar, foot) {
  const ph = H * 0.8, b = H * 0.024, sh = ph - 2 * b, bw = Math.round(sh * ar + 2 * b), nw = bw * 0.07, fh = H * 0.045, fw = bw * foot;
  return { bw, bh: H, scr: [b, b, bw - 2 * b, sh], sr: 1,
    body: p => { p.roundRect(0, 0, bw, ph, H * 0.014); p.rect(bw / 2 - nw / 2, ph, nw, H - fh - ph); p.roundRect(bw / 2 - fw / 2, H - fh, fw, fh, fh * 0.4); },
    deco(g) { seg(g, bw / 2 - nw * 0.2, ph + (H - fh - ph) * 0.35, bw / 2 + nw * 0.2, ph + (H - fh - ph) * 0.35); } };
}

// ---------- 传送带 ----------
// 三条带面：上沿和大窗上沿差一行（立在带上的设备顶齐大窗上沿），最下一条就是大窗的下沿。设备底边立在带面上，
// 环幕在中间那条带上，排在收尾那段话出来的时候从左边走进画面、清楚地停几秒（排在别处会一直被大窗挡着或虚着）。
// 一条带上的设备之间留同样的间距（瑞士版式的栏距），整条带首尾相接成一个圈，圈长比画面宽出一台设备，绕回来的那一下在画外。
export const BELTS = [438, 655, 871];
const GAP = 58, MARGIN = 360, SPEED = 40;     // 栏距、画外留的余量、带速（像素/秒）
const LANE_SPEC = [
  ['tablet 184 walk dan', 'phone 186 head jing', 'laptop 148 duet sheng fan', 'classic 172 nod chou', 'monitor 176 liang sheng', 'phone 186 whip fan',
    'pad 156 kick jing', 'phone 186 point dan', 'touch 186 duet dan chou', 'tablet 184 liang jing', 'vr 136 liang sheng'],
  ['monitor 176 walk sheng', 'phone 186 liang jing', 'tablet 184 head dan', 'pad 156 duet jing sheng', 'laptop 148 walk dan',
    'phone 186 nod chou', 'touch 200 duet fan sheng', 'cave 168 duet dan jing', 'phone 186 point dan', 'tablet 184 kick sheng', 'classic 172 liang fan'],
  ['laptop 148 liang sheng', 'tablet 184 nod chou', 'phone 186 walk fan', 'wide 148 duet sheng jing', 'vr 136 kick jing', 'touch 200 walk chou',
    'phone 186 head sheng', 'pad 156 point dan', 'phone 186 kick jing', 'tablet 184 whip fan', 'classic 172 nod dan'],
];
const LANES = LANE_SPEC.map((spec, li) => {
  let pos = 0;
  const items = spec.map((s, i) => {
    const [kind, h, k, role, R] = s.split(' '), D = KIND[kind](+h), body = new Path2D();
    D.body(body);
    const it = { key: kind + h, D, body, pos, clip: { k, role, R, ph: Math.round(hash(i, 40 + li) * 400) / 10 } };
    pos += D.bw + GAP; return it;
  });
  return { y: BELTS[li], off: [0, 610, 1230][li], L: Math.max(pos, W + MARGIN), items };
});

// ---------- 卡片、虚图 ----------
const PAD = 18, BUF = new Map();
function bufs(it, s) {
  const cw = Math.ceil((it.D.bw + 2 * PAD) * s) + 1, ch = Math.ceil((it.D.bh + 2 * PAD) * s) + 1, key = `${it.key}@${cw}x${ch}`;
  if (!BUF.has(key)) {
    const sizes = [[cw, ch]];
    for (let i = 0; i < 4; i++) { const [w, h] = sizes[i]; sizes.push([Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))]); }
    const B = { sizes, card: layer(cw, ch), mix: layer(cw, ch), down: sizes.slice(1).map(([w, h]) => layer(w, h)), up: sizes.slice(0, 4).map(([w, h]) => layer(w, h)) };
    BUF.set(key, B);
    // 空跑一遍：新开的离屏层头一回画出来的屏里那段戏，和之后每一回差几个像素（npm run check 冷启动抓到的，
    // 第二回起就稳定）。所以新开的这一套层先把整条流水线空跑一遍——画一台设备、缩出两级虚图、混一次——
    // 真正交出去的那一帧永远不是它们的头一回。空跑的结果不贴到画面上，下一回用之前整张清空。
    const g = fresh(B.card, cw, ch); g.setTransform(s, 0, 0, s, PAD * s, PAD * s); paint(g, it, 0);
    const m = fresh(B.mix, cw, ch); m.drawImage(level(B, 1), 0, 0); m.globalCompositeOperation = 'lighter'; m.drawImage(level(B, 2), 0, 0);
  }
  return BUF.get(key);
}
const fresh = (L, w, h) => { const g = L.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.clearRect(0, 0, w, h); return g; };
// 第 L 级虚图：L = 1 缩两次（1/4）再放大回来，L = 2 缩四次（1/16）；放大也一级一级来，边才软
function level(B, L) {
  if (L === 0) return B.card.cv;
  const n = 2 * L; let src = B.card.cv, [sw, sh] = B.sizes[0];
  for (let i = 0; i < n; i++) { const [w, h] = B.sizes[i + 1]; fresh(B.down[i], w, h).drawImage(src, 0, 0, sw, sh, 0, 0, w, h); src = B.down[i].cv; sw = w; sh = h; }
  for (let i = n - 1; i >= 0; i--) { const [w, h] = B.sizes[i]; fresh(B.up[i], w, h).drawImage(src, 0, 0, sw, sh, 0, 0, w, h); src = B.up[i].cv; sw = w; sh = h; }
  return src;
}
// 把卡片按虚的程度 blur（0..1）、透明度 a 贴到画面的整数像素 (ix, iy) 上
function stamp(c, B, ix, iy, blur, a) {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.globalCompositeOperation = 'source-over';
  if (blur <= 0.002) c.drawImage(B.card.cv, ix, iy);
  else {
    const [cw, ch] = B.sizes[0], Lf = blur * 2, lo = Math.min(1, Math.floor(Lf)), f = Lf - lo, m = fresh(B.mix, cw, ch);
    m.globalAlpha = 1 - f; m.drawImage(level(B, lo), 0, 0);
    if (f > 0) { m.globalCompositeOperation = 'lighter'; m.globalAlpha = f; m.drawImage(level(B, lo + 1), 0, 0); }
    c.drawImage(B.mix.cv, ix, iy);
  }
  c.restore();
}
// 一台设备画进它的卡片：机身 → 屏里的戏 → 屏沿 → 细节 → 外轮廓
function paint(g, it, t) {
  const { D, body } = it, views = D.views || [{ r: D.scr }];
  const edge = (g, { r: [x, y, w, h], oval }) => { g.beginPath(); if (oval) g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); else g.roundRect(x, y, w, h, D.sr); };
  g.fillStyle = C.night2; g.fill(body);
  if (D.screen) D.screen(g, t, it.clip);
  else for (const v of views) {
    const [sx, sy, sw, sh] = v.r;
    g.save(); edge(g, v); g.clip();
    g.translate(sx, sy); g.scale(sh / VH, sh / VH);
    play(g, t, (VH * sw) / sh, it.clip);
    g.restore();
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = rgba(C.bone, 0.16); g.lineWidth = 1; if (!D.screen) for (const v of views) { edge(g, v); g.stroke(); }
  g.strokeStyle = rgba(C.bone, 0.5); g.lineWidth = 1.1; D.deco(g, t);
  g.strokeStyle = rgba(C.bone, 0.74); g.lineWidth = 1.4; g.stroke(body);
  D.front?.(g, t);
}
// 环幕那张展开的长卷：按像素尺寸缓存一张离屏层，每次用之前清空
const FLAT = new Map();
function flat(w, h) {
  const key = w + 'x' + h;
  if (!FLAT.has(key)) FLAT.set(key, layer(w, h));
  const L = FLAT.get(key); fresh(L, w, h); L.c.imageSmoothingQuality = 'high'; return L;
}

// 设备离大窗边多近：0 = 还远（清楚），1 = 已经隐没（看不见了）。左半边的看它右沿到大窗左沿，右半边的看它左沿到大窗右沿
const ZONE = 110;
function sink(x, w, R) {
  const left = x + w / 2 < R[0] + R[2] / 2, gap = left ? R[0] - (x + w) : x - (R[0] + R[2]);
  return clamp((ZONE - gap) / (ZONE + 0.6 * w));
}

// 整面墙：底色、大窗透出来的一点灯光、三条带面、带上的设备。R 是大窗此刻的位置，alpha 是整面墙的显现程度
export function wall(c, ctx, R, alpha = 1) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  if (alpha <= 0) return;
  const t = ctx.t, s = ctx.scale, cx = R[0] + R[2] / 2, cy = R[1] + R[3] / 2;
  c.save(); c.globalAlpha = alpha;
  const gl = c.createRadialGradient(cx, cy, R[3] * 0.3, cx, cy, Math.max(R[2], 900));
  gl.addColorStop(0, rgba(C.lamp, 0.07)); gl.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = gl; c.fillRect(0, 0, W, H);
  c.strokeStyle = rgba(C.bone, 0.13); c.lineWidth = 1;
  for (const y of BELTS) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke(); }
  c.restore();
  for (const lane of LANES) for (const it of lane.items) {
    const x = ((((it.pos + lane.off + SPEED * t) % lane.L) + lane.L) % lane.L) - MARGIN, w = it.D.bw;
    if (x > W || x + w < 0) continue;
    const p = sink(x, w, R); if (p >= 1) continue;
    // 先虚，虚到一半开始淡；虚透的时候已经淡得差不多了
    const blur = EASE.sine(clamp(p / 0.75)), a = alpha * (1 - EASE.sine(clamp((p - 0.12) / 0.7)));
    if (a <= 0.004) continue;
    const B = bufs(it, s), [cw, ch] = B.sizes[0], y = lane.y - it.D.bh;
    const X = (x - PAD) * s, Y = (y - PAD) * s, ix = Math.floor(X), iy = Math.floor(Y);
    const g = fresh(B.card, cw, ch);
    g.setTransform(s, 0, 0, s, X - ix + PAD * s, Y - iy + PAD * s);
    paint(g, it, t);
    stamp(c, B, ix, iy, blur, a);
  }
}
