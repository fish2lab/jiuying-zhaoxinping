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
import { backstage, hand, rod3 } from '../art/backstage.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R3'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 部件按绘制顺序（父在前）：和 wusheng 里的 ORDER 一致，自己排一遍，不改共享文件
const PORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);

// ---------- 几何 ----------
const centroid = (Mk, poly) => { let x = 0, y = 0; for (const p of poly) { const q = apply(Mk, p); x += q[0]; y += q[1]; } return [x / poly.length, y / poly.length]; };
// 把世界点 (kx,ky) 搬到 (cx,cy) 并转 th 的矩阵
const about = (cx, cy, kx, ky, th) => { const co = Math.cos(th), si = Math.sin(th); return [co, si, -si, co, cx - co * kx + si * ky, cy - si * kx - co * ky]; };

// 每块皮散到地上的落点与翻滚角（屏幕坐标）
const SCATTER = {
  handBack:  { to: [1470, 545], rot:  0.50 }, armBackF:  { to: [1330, 468], rot: -0.62 },
  armBackU:  { to: [1588, 662], rot:  0.36 }, legBack:   { to: [1170, 852], rot:  0.92 },
  legFront:  { to: [978, 902],  rot: -0.72 }, chest:     { to: [1128, 620], rot:  0.26 },
  skirt:     { to: [896, 726],  rot: -0.42 }, head:      { to: [688, 518],  rot:  0.60 },
  armFrontU: { to: [618, 722],  rot:  0.82 }, armFrontF: { to: [560, 890],  rot: -0.52 },
  handFront: { to: [800, 950],  rot:  0.42 },
};

// 组合姿态 + 每块皮各自的散开量：eOf(i) 是第 i 块的散开进度 0..1
function scatM(eOf) {
  const M0 = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), M = {};
  PORDER.forEach((k, i) => {
    const e = clamp(eOf(i)); if (e <= 0) { M[k] = M0[k]; return; }
    const c0 = centroid(M0[k], PARTS[k].poly), S = SCATTER[k];
    M[k] = mul(about(lerp(c0[0], S.to[0], e), lerp(c0[1], S.to[1], e), c0[0], c0[1], S.rot * e), M0[k]);
  });
  return { M, M0 };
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
function drawR3a(c, ctx, tau) {
  const u = tau - T.R3a;
  // 散开进度：每块错开一点；6.8s 起沿关节收回原位（三根签这时插上来），9.2s 前合拢站好
  const eOf = i => EASE.enter(clamp((u - 1.1 - i * 0.075) / 2.0)) * (1 - EASE.settle(clamp((u - 6.8 - i * 0.05) / 1.7)));
  const { M } = scatM(eOf);
  lit(c, ctx, { M });

  // 十个线结依次亮起（有父件的十块皮，关节点都在 pivot 上）
  const knots = PORDER.filter(k => PARTS[k].parent);
  knots.forEach((k, i) => {
    const w = win(u, 4.9 + i * 0.2, 9.2, 0.28, EASE.sine); if (w <= 0) return;
    const p = apply(M[k], PARTS[k].pivot);
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], 34);
    g.addColorStop(0, rgba(C.lampHot, 0.85 * w)); g.addColorStop(1, rgba(C.lamp, 0));
    c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], 34, 0, Math.PI * 2); c.fill(); c.restore();
    c.fillStyle = rgba(C.lampHot, 0.95 * w); c.beginPath(); c.arc(p[0], p[1], 4.5, 0, Math.PI * 2); c.fill();
  });

  // 每块编号 1..11：琥珀底、近黑数字，压在皮上也认得清
  PORDER.forEach((k, i) => {
    const a = ramp(u, 3.5 + i * 0.07, 4.15 + i * 0.07, EASE.sine) * (1 - ramp(u, 8.0, 8.7, EASE.sine));
    if (a <= 0) return;
    const p = centroid(M[k], PARTS[k].poly);
    c.save(); c.globalAlpha = a;
    c.fillStyle = C.lamp; c.beginPath(); c.arc(p[0], p[1] - 4, 17, 0, Math.PI * 2); c.fill();
    c.strokeStyle = rgba(C.night, 0.7); c.lineWidth = 1.6; c.stroke();
    const s = String(i + 1);
    c.fillStyle = C.night; c.font = `20px ${FONT.mono}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(s, p[0], p[1] - 3);
    c.restore();
  });

  // 三根签插上来
  const A = rodAnchors(M);
  ['neck', 'handFront', 'handBack'].forEach((key, j) => {
    const r0 = ramp(u, 6.5 + j * 0.12, 8.3 + j * 0.12, EASE.lift); if (r0 <= 0) return;
    const top = A[key];
    rod(c, top, [lerp(top[0], ROD_FOOT[key][0], r0), lerp(top[1] + 24, ROD_FOOT[key][1], r0)], { alpha: r0 });
  });

  // 读数：十一比三
  const rows = [['11 块皮', ramp(u, 1.9, 2.6)], ['10 个关节', ramp(u, 4.8, 5.5)], ['3 根签', ramp(u, 6.4, 7.1)]];
  c.fillStyle = rgba(C.night, 0.5); c.beginPath(); c.roundRect(112, 116, 372, 158, 16); c.fill();
  rows.forEach(([s, a], i) => a > 0 && text(c, s, 146, 168 + i * 46, { size: 30, color: C.bone, alpha: a, tracking: 0.06 }));

  text(c, tx('R3a', 'n'), CX, 1014, { size: 38, color: C.ink, align: 'center', tracking: 0.04, alpha: win(u, 7.9, 9.9, 0.35) });
}

// ---------- R3b 撤签 ----------
function drawR3b(c, ctx, tau) {
  const u = tau - T.R3b, t0 = 1.5, tr = Math.max(0, u - t0), on = u > t0;
  // 没了签，身子和腿按阻尼摆慢慢晃，胳膊从头到尾垂着荡，不只是一下
  const sway = tr => Math.exp(-0.28 * tr) * Math.sin(2 * Math.PI * 0.55 * tr);
  const bx = on ? 42 * sway(tr) : 0;
  const pose = on ? {
    ...POSE_STAND,
    armFrontU: dropArm(POSE_STAND.armFrontU, tr, 0.55, 0.06), armFrontF: dropArm(POSE_STAND.armFrontF, tr - 0.08, 0.6, 0.06),
    handFront: dropArm(POSE_STAND.handFront, tr - 0.14, 0.7, 0.06),
    legFront: POSE_STAND.legFront + 0.50 * sway(tr - 0.22), legBack: POSE_STAND.legBack - 0.42 * sway(tr - 0.36),
  } : POSE_STAND;
  stage(c, ctx, { pose, root: { x: STAND.x + bx, y: STAND.y, s: STAND.s }, rods: on ? { neck: 1, handBack: 1 } : { neck: 1, handFront: 1, handBack: 1 } });

  if (on) {
    const A0 = rodAnchors(solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }));
    const e = EASE.lift(ramp(tr, 0, 1.15, EASE.linear));
    const rx = A0.handFront[0] - 26, ry = lerp(A0.handFront[1], 1034, e) + (tr > 1.15 ? 7 * Math.exp(-4 * (tr - 1.15)) * Math.sin((tr - 1.15) * 16) : 0);
    const a = lerp(Math.PI / 2, 0.03, e), RL = 470;
    rod(c, [rx, ry], [rx + Math.cos(a) * RL, ry + Math.sin(a) * RL]);
    lampGlow(c, A0.handFront[0], A0.handFront[1], 74, 0.8 * (1 - ramp(tr, 0, 0.55)));
  }
  text(c, tx('R3b', 'a'), CX, 1014, { size: 38, color: C.ink, align: 'center', tracking: 0.04, alpha: win(u, 0.8, 7.9, 0.4) });
}

// ---------- 逆光里的一只手 ----------
// 攥着一把签的拳：手掌 + 四节包过来的一段手指 + 拇指，逆光是暖色的边
function drawHand(c, o) {
  const { x, y, s = 120, rot = 0, flip = 1, t = 0, seed = 0, alpha = 1, fill = '#0c0a09', halo = 0 } = o;
  if (alpha <= 0) return;
  if (halo > 0) {
    const hg = c.createRadialGradient(x, y, 0, x, y, s * 2.1);
    hg.addColorStop(0, rgba(C.lamp, 0.30 * halo * alpha)); hg.addColorStop(0.5, rgba(C.lampDeep, 0.14 * halo * alpha)); hg.addColorStop(1, rgba(C.lampDeep, 0));
    c.fillStyle = hg; c.fillRect(x - s * 2.1, y - s * 2.1, s * 4.2, s * 4.2);
  }
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.scale(flip * s, s);
  const palm = new Path2D(); palm.roundRect(-0.52, -0.60, 1.04, 1.34, 0.30);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const cu = 0.055 * Math.sin(t * 2.0 + i * 1.4 + seed), P = new Path2D();
    P.roundRect(-0.47 + i * 0.243, -0.70 - cu * 0.5, 0.205, 0.72 + cu, 0.10);
    fingers.push(P);
  }
  const thumb = new Path2D(); thumb.roundRect(0.26, -0.58, 0.30, 0.70, 0.15);
  const all = new Path2D(); all.addPath(palm); for (const P of fingers) all.addPath(P); all.addPath(thumb);
  c.fillStyle = fill; c.fill(all);
  c.lineJoin = 'round';
  c.strokeStyle = rgba(C.lamp, halo > 0 ? 0.5 : 0.22); c.lineWidth = 0.030; for (const P of fingers) c.stroke(P);
  c.strokeStyle = rgba(C.lamp, halo > 0 ? 0.6 : 0.30); c.lineWidth = 0.030; c.stroke(palm); c.stroke(thumb);
  c.restore();
}

// ---------- R3d 一口两手 ----------
// 翻到幕后：镜头在布的背面斜上方，布上的影人在演，两位艺人在前景逆光里，三根签从影人的着力点
// 伸到上线手里，下线手里还攥着一把候场的签。嘴在唱（头轻轻点）。
const R3D = {
  up: { at: [-350, 0, -290], hands: [[-300, 250, -190], [-330, 205, -300]] },   // 上线：操影人
  down: { at: [-500, 0, 300], hands: [[-450, 300, 250], [-470, 250, 350]] },    // 下线：候场
};
function drawR3d(c, ctx, tau) {
  const u = tau - T.R3d, t = ctx.t;
  // 影人在演：前手抬起落回、头偏、胸起伏。按全片时间走，段与段相接不跳。
  const g1 = 0.5 + 0.5 * Math.sin(t * 1.15), g2 = 0.5 + 0.5 * Math.sin(t * 1.7 + 1.2);
  const pose = { ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.60 * g1, armFrontF: POSE_STAND.armFrontF - 0.32 * g1,
    handFront: POSE_STAND.handFront + 0.26 * g1, head: POSE_STAND.head - 0.20 * g2,
    chest: POSE_STAND.chest + 0.05 * Math.sin(t * 1.3), legFront: POSE_STAND.legFront + 0.12 * g2 };
  const k = ramp(u, 0, 1.2, EASE.sine);
  const people = [
    { at: R3D.up.at, hands: R3D.up.hands, h: 330, sing: 1, seed: 1 },
    { at: R3D.down.at, hands: R3D.down.hands, h: 320, sing: 0.35, seed: 2.6 },
  ];
  const { V } = backstage(c, ctx, { pose, k, people, rods: R3D.up.hands });
  // 下线手里那把候场的签：从手里往上散出去，不接到影人身上
  const h2 = R3D.down.hands[0];
  for (let i = 0; i < 4; i++) {
    const tip = [h2[0] + 40 * (i - 1.5), h2[1] + 250 + 30 * Math.sin(t * 1.6 + i), h2[2] + 26 * (i - 1.5)];
    rod3(c, V, tip, [h2[0] + 14 * (i - 1.5), h2[1] - 40, h2[2] + 8 * (i - 1.5)], { alpha: 0.5, w0: 3, w1: 7 });
  }
  // 手压在签上：攥着的两只手是上线的，另外两只是下线的
  const bob = 5 * Math.sin(t * 1.8);
  R3D.up.hands.forEach((hw, i) => { const p = V.P(hw); hand(c, { x: p[0], y: p[1] + bob * (i ? -1 : 1), s: 44 * V.z, rot: 0.26 - 0.5 * i, flip: 1, t, seed: 1 + i }); });
  R3D.down.hands.forEach((hw, i) => { const p = V.P(hw); hand(c, { x: p[0], y: p[1], s: 40 * V.z, rot: 0.3 - 0.5 * i, flip: -1, t, seed: 3 + i, open: 0.15 }); });

  const a = win(u, 1.0, SEQ.shots[2].dur - 0.2, 0.4);
  text(c, tx('R3d', 'a'), CX, 986, { size: 36, color: C.bone, align: 'center', tracking: 0.05, alpha: a });
  label(c, tx('R3d', 'src'), CX, 1026, { size: 17, color: rgba(C.bone, 0.5), align: 'center', alpha: a });
  text(c, tx('R3d', 'b'), CX, 1066, { size: 30, color: rgba(C.bone, 0.92), align: 'center', tracking: 0.04, alpha: a });
}

// ---------- R3e 几个数字摆一个姿势 ----------
const SLIDERS = [
  { k: '肩', tgt: 0.62 }, { k: '肘', tgt: -0.95 }, { k: '头', tgt: -0.34 }, { k: '腿', tgt: 0.50 },
];
function drawR3e(c, ctx, tau) {
  const u = tau - T.R3e;
  const drive = clamp((u - 1.4) / 2.0), zero = clamp((u - 4.8) / 1.8);
  const v = SLIDERS.map((s, i) => s.tgt * EASE.draw(clamp(drive - i * 0.06)) * (1 - EASE.settle(clamp(zero - i * 0.05))));
  const pose = { ...POSE_STAND, armFrontU: POSE_STAND.armFrontU + v[0], armFrontF: POSE_STAND.armFrontF + v[1], head: v[2], legFront: POSE_STAND.legFront + v[3] };
  lit(c, ctx, { M: solve({ x: 700, y: 1004, s: 0.72, a: pose }) });

  // 上一镜那双手的位置，滑杆面板从下面升上来，接着「参数驱动」
  const rise = 190 * (1 - EASE.enter(clamp((u - 0.2) / 1.4)));

  c.save(); c.globalAlpha = ramp(u, 0.3, 1.5, EASE.enter); c.translate(0, rise);
  c.fillStyle = rgba(C.night, 0.72); c.strokeStyle = rgba(C.bone, 0.32); c.lineWidth = 1.6;
  c.beginPath(); c.roundRect(1180, 210, 700, 690, 18); c.fill(); c.stroke();
  label(c, '关节表', 1220, 262, { size: 20, color: rgba(C.lamp, 0.9) });
  SLIDERS.forEach((s, i) => {
    const y = 372 + i * 128, x0 = 1330, x1 = 1760, mid = (x0 + x1) / 2, kn = lerp(x0, x1, (v[i] + 1) / 2);
    text(c, s.k, 1300, y + 10, { size: 30, color: C.bone, align: 'right', tracking: 0.05 });
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.roundRect(x0 - 6, y - 5, x1 - x0 + 12, 10, 5); c.fill();
    c.strokeStyle = rgba(C.bone, 0.22); c.lineWidth = 2;
    for (const xx of [x0, mid, x1]) { c.beginPath(); c.moveTo(xx, y - 12); c.lineTo(xx, y + 12); c.stroke(); }
    c.strokeStyle = rgba(C.lamp, 0.55); c.lineWidth = 4; c.beginPath(); c.moveTo(mid, y); c.lineTo(kn, y); c.stroke();
    c.fillStyle = C.lamp; c.beginPath(); c.roundRect(kn - 14, y - 24, 28, 48, 9); c.fill();
    c.strokeStyle = rgba(C.bone, 0.72); c.lineWidth = 1.6; c.beginPath(); c.roundRect(kn - 14, y - 24, 28, 48, 9); c.stroke();
    label(c, `${v[i] >= 0 ? '+' : '−'}${Math.abs(v[i]).toFixed(2)}`, 1806, y + 9, { size: 24, color: v[i] === 0 ? C.boneSoft : C.lamp, align: 'right' });
  });
  c.restore();

  text(c, tx('R3e', 'a'), CX, 1014, { size: 36, color: C.ink, align: 'center', tracking: 0.04, alpha: win(u, 1.6, 7.8, 0.4) });
}

export function drawR3(c, tau, ctx) {
  if (tau < T.R3b) return drawR3a(c, ctx, tau);
  if (tau < T.R3d) return drawR3b(c, ctx, tau);
  if (tau < T.R3e) return drawR3d(c, ctx, tau);
  return drawR3e(c, ctx, tau);
}
