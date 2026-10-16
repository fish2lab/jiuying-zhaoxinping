// 一 · 光路（P1–P3）
// 灯、影人、布真摆在一个立体空间里：一条光学导轨，灯在后，刻过、染过的驴皮（影人）在中间，亮子（布）在前，
// 观众在布的另一侧。镜头用正交轴测从后台斜上方看（src/engine/space.js），光路在世界里按几何光学算：
//   布上的像 = 布被灯照亮的亮度 × 影人的透过率，按 m = D/(D−d) 绕灯的垂足放大，半影宽 w = s·d/(D−d)。
//   P1 三样东西：灯亮起，光锥打到布上，影人的像落在布上；几条光线穿过影人的头顶、前手、脚尖落到像上。
//   P2 刻掉的地方：推近一块还没刻的驴皮。刀沿线走一圈，那块皮掉下来，光立刻从孔里穿过去，在布上亮出同一个形。
//   P3 离布远近：影人装在导轨的滑块上，往灯那边推，影子涨大发虚；拉回贴着布，又小又锐。读数照式子走。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, rgba, mixHex } from '../engine/tokens.js';
import { text, label, layer, partial } from '../engine/paint.js';
import { cloth } from '../engine/light.js';
import { view, axisPlane, planePt, line3, mixCam } from '../engine/space.js';
import { box, bench, frame as frameAt, lamp as lampAt, hull, glowPoly, ray, tag, caption } from '../art/bench.js';
import { solve, drawPuppet, rodAnchors, POMPOM, PARTS } from '../puppet/wusheng.js';
import { cloudCurl, crescent, dot } from '../puppet/carve.js';
import { POSE_STAND } from '../art/stage.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('P'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- 世界 ----------
// 布：x=0 处 600×440 的平面；影人、皮和它用同一套平面坐标 (u, v)（u 沿 +z，v 向下），只是 x 不同。
const PL = { left: -320, top: 600, w: 640, h: 480 };
const LAMP3 = [-820, 330, 40];                         // 灯焰中心
const D = -LAMP3[0];                                   // 灯到布
const UL = LAMP3[2] - PL.left, VL = PL.top - LAMP3[1]; // 灯在布面上的垂足（平面坐标）
const FLAME_S = 22;                                    // 灯焰宽，决定半影
const K = 2;                                           // 贴图每个世界单位几个像素
const TW = PL.w * K, TH = PL.h * K, PAD = 96;
const frame = (c, V, a) => frameAt(c, V, a, PL), lamp = (c, V, t, k, a) => lampAt(c, V, t, k, a, LAMP3);
const toWorld = (x, [u, v]) => planePt(x, PL.left, PL.top, u, v);
// 影人：脚踩在平面坐标 v=FEET，身子正对灯的垂足，所以涨大时上下左右一起涨
const FIG = { x: UL - 6, feet: 410, s: 0.29 };
const M = solve({ x: FIG.x, y: FIG.feet, s: FIG.s, a: POSE_STAND });
const footPt = (() => { const p = PARTS.legFront.poly.reduce((a, b) => (b[1] > a[1] ? b : a)); const m = M.legFront; return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; })();
const KEYPTS = (() => { const h = M.head, a = rodAnchors(M); return [[h[0] * POMPOM.at[0] + h[2] * (POMPOM.at[1] - POMPOM.r) + h[4], h[1] * POMPOM.at[0] + h[3] * (POMPOM.at[1] - POMPOM.r) + h[5]], a.handFront, footPt]; })();
// 平面坐标点 p 在 x 处，被灯投到布上的平面坐标（绕垂足放大 m）
const onCloth = (p, m) => [UL + (p[0] - UL) * m, VL + (p[1] - VL) * m];
const mOf = x => D / (x + D);                         // x 是影人所在平面（负数），D−d = x + D

// ---------- 贴图（载入后第一次用到时画一次） ----------
let tex = null;
function texes() {
  if (tex) return tex;
  const mk = (w, h) => layer(w, h);
  // 影人本身（透明底）：放进空间里看的那张皮。fig 只取形状，颜色用白底画的那一张
  const fig = mk(TW, TH); fig.c.setTransform(K, 0, 0, K, 0, 0); drawPuppet(fig.c, M, { color: 1 });
  const figC = mk(TW, TH); figC.c.setTransform(K, 0, 0, K, 0, 0);
  // 用白底画再把白抠掉：得到颜色正确的影人
  figC.c.fillStyle = '#fff'; figC.c.fillRect(0, 0, PL.w, PL.h); drawPuppet(figC.c, M, { color: 1 });
  figC.c.setTransform(1, 0, 0, 1, 0, 0); figC.c.globalCompositeOperation = 'destination-in'; figC.c.drawImage(fig.cv, 0, 0);
  // 透过率层（白 = 全透），四周留白边，半影采样偏出去也还是白
  const see = (color) => { const L = mk(TW + 2 * PAD, TH + 2 * PAD); L.c.fillStyle = '#fff'; L.c.fillRect(0, 0, TW + 2 * PAD, TH + 2 * PAD); L.c.setTransform(K, 0, 0, K, PAD, PAD); drawPuppet(L.c, M, { color }); return L; };
  tex = { fig: figC.cv, see: see(1).cv, gray: see(0).cv, acc: mk(TW, TH), cl: mk(TW, TH), blank: mk(TW + 2 * PAD, TH + 2 * PAD), skin: mk(TW, TH) };
  return tex;
}

// 透过率层 src 按 m 绕垂足放大、按 w 叠半影，乘到布贴图 cl 上
function shadowOnto(cl, src, m, w, alpha) {
  if (alpha <= 0) return;
  const A = texes().acc.c, n = w * K < 0.75 ? 1 : 16, Lx = UL * K, Ly = VL * K;
  A.setTransform(1, 0, 0, 1, 0, 0); A.globalCompositeOperation = 'source-over'; A.globalAlpha = 1; A.fillStyle = '#000'; A.fillRect(0, 0, TW, TH);
  A.globalCompositeOperation = 'lighter'; A.globalAlpha = 1 / n;
  for (let i = 0; i < n; i++) {
    const r = n === 1 ? 0 : (w * K / 2) * Math.sqrt((i + 0.5) / n), a = i * 2.39996;
    A.setTransform(m, 0, 0, m, Lx * (1 - m) + r * Math.cos(a), Ly * (1 - m) + r * Math.sin(a));
    A.drawImage(src, -PAD, -PAD);
  }
  cl.save(); cl.setTransform(1, 0, 0, 1, 0, 0); cl.globalCompositeOperation = 'multiply'; cl.globalAlpha = alpha; cl.drawImage(texes().acc.cv, 0, 0); cl.restore();
}
// 布贴图：灯照亮的布，k 是亮度；shadows 是要乘上去的透过率层
function clothTex(k, shadows) {
  const L = texes().cl, g = L.c;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.setTransform(K, 0, 0, K, 0, 0); cloth(g, UL, VL, k, [0, 0, PL.w, PL.h], { spread: 0.95, weaveAlpha: 0.22 });
  for (const s of shadows) shadowOnto(g, s.src, s.m, s.w, s.alpha * clamp(k));
  return L.cv;
}

// 影人放进空间：平面 x 上的一张皮，三根签从后台斜着伸下去
function figure(c, V, x, a, rods = 1) {
  if (a <= 0) return;
  const A = rodAnchors(M);
  if (rods > 0) for (const k of ['neck', 'handFront', 'handBack']) {
    const top = toWorld(x, A[k]), foot = [x - 230, -40, top[2] + (k === 'handFront' ? -60 : k === 'handBack' ? 70 : 10)];
    c.save(); c.globalAlpha = a * rods; c.strokeStyle = mixHex(C.hide, C.night, 0.35); c.lineWidth = 2.4 * V.z; line3(c, V, top, foot); c.stroke(); c.restore();
  }
  axisPlane(c, V, x, PL.left, PL.top, () => { c.globalAlpha = a; c.drawImage(texes().fig, 0, 0, PL.w, PL.h); });
}
// 布：贴图贴到 x=0 的平面上，再描一圈边
function screen(c, V, tx_, a) {
  axisPlane(c, V, 0, PL.left, PL.top, () => { c.globalAlpha = a; c.drawImage(tx_, 0, 0, PL.w, PL.h); });
}

// ---------- 镜头 ----------
const CAM_WIDE = { yaw: -0.6, pitch: 0.34, z: 1.12, at: [-400, 330, 40], sy: 520 };
const CAM_OPEN = { yaw: -0.2, pitch: 0.18, z: 1.02, at: [-420, 330, 40], sy: 540 };

// ---------- P1 三样东西 ----------
function drawP1(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const V = view(mixCam(CAM_OPEN, CAM_WIDE, ramp(tau, 0, 11, EASE.draw)));   // 11 = 设计时长
  const aSet = ramp(tau, 0.2, 1.4, EASE.sine), lampK = ramp(tau, 0.9, 2.2, EASE.settle);
  const front = ramp(tau, 2.2, 5.2, EASE.draw), clothK = ramp(tau, 3.6, 5.0, EASE.sine) * 0.95;
  const xFig = -130, m = mOf(xFig), w = (FLAME_S * -xFig) / (D + xFig);
  bench(c, V, aSet);
  frame(c, V, aSet);
  screen(c, V, clothTex(clothK, [{ src: texes().see, m, w, alpha: 1 }]), aSet);
  // 光锥：灯 → 布的四个角，随光的前沿往前走
  const L = V.P(LAMP3), cor = [[0, 0], [PL.w, 0], [PL.w, PL.h], [0, PL.h]].map(p => V.P(toWorld(0, p)));
  const s = front, tip = cor.map(q => [lerp(L[0], q[0], s), lerp(L[1], q[1], s)]);
  glowPoly(c, hull([L, ...tip]), lampK * 0.8 * (1 - 0.4 * clothK), L, V.P(toWorld(0, [UL, VL])));
  figure(c, V, xFig, aSet);
  // 三条光线：灯 → 影人的头顶、前手、脚尖 → 布上的像
  KEYPTS.forEach((p, i) => {
    const a = V.P(toWorld(xFig, p)), b = V.P(toWorld(0, onCloth(p, m))), u = ramp(tau, 2.4 + 0.25 * i, 5.4 + 0.25 * i, EASE.linear);
    const sp = (xFig + D) / D;                      // 灯到影人占全程的比例
    ray(c, L, a, clamp(u / sp), lampK * win(tau, 2.4, 10.6, 0.6));
    ray(c, a, b, clamp((u - sp) / (1 - sp)), lampK * win(tau, 2.4, 10.6, 0.6));
  });
  lamp(c, V, ctx.t, lampK, aSet);
  // 名字
  const an = i => ramp(tau, 5.6 + 0.35 * i, 6.4 + 0.35 * i, EASE.sine);
  const pL = V.P([LAMP3[0], LAMP3[1] - 30, LAMP3[2]]), pF = V.P(toWorld(xFig, [FIG.x + 40, 260])), pC = V.P(toWorld(0, [PL.w, 70]));
  tag(c, pL, [pL[0] - 40, pL[1] + 210], tx('P1', 'l1'), an(0), 'right');
  tag(c, pF, [pF[0] - 150, 230], tx('P1', 'l2'), an(1), 'right');
  tag(c, pC, [pC[0] + 70, pC[1] - 60], tx('P1', 'l3'), an(2), 'left');
  // 观众在布的另一侧
  const pA = V.P([150, 320, 120]), ea = an(3);
  if (ea > 0) { c.save(); c.globalAlpha = ea; c.strokeStyle = rgba(C.bone, 0.5); c.lineWidth = 1.4; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(pA[0] + 150, pA[1]); c.lineTo(pA[0] + 10, pA[1]); c.stroke(); c.restore(); text(c, tx('P1', 'l4'), pA[0] + 168, pA[1] + 10, { size: 26, color: C.boneSoft, tracking: 0.06, alpha: ea }); }
  caption(c, tx('P1', 'a'), win(tau, 7.2, 10.7, 0.5));
}

// ---------- P2 刻掉的地方 ----------
// 一块还没刻的驴皮装在同一个位置，刀沿线走一圈，那块皮掉下来，光从孔里穿过去落到布上。
const XB = -170, MB = mOf(XB);
const BL = { u0: UL - 120, v0: VL - 130, w: 240, h: 260 };            // 皮料在平面上的矩形
const HOLES = [
  { at: 1.2, pts: cloudCurl(UL - 40, VL - 52, 46, 1, 0.4, 0.3) },
  { at: 3.0, pts: crescent(UL + 34, VL + 6, 58, Math.PI * 1.1, Math.PI * 1.9, 20) },
  { at: 4.8, pts: dot(UL - 22, VL + 68, 18) },
];
const CUT_T = 0.9;                                                    // 一个孔刻几秒；刻完那一下对着 click
function blankTex(done) {
  const B = texes().blank, g = B.c, S = texes().skin, s = S.c;
  // 透过率：厚皮只透一点暗黄，孔里全透
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, TW + 2 * PAD, TH + 2 * PAD);
  g.setTransform(K, 0, 0, K, PAD, PAD); g.fillStyle = mixHex(C.hideThick, C.night, 0.45); g.fillRect(BL.u0, BL.v0, BL.w, BL.h);
  g.fillStyle = '#fff'; for (const h of done) { g.beginPath(); h.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); }
  // 看得见的那块皮：琥珀色，孔是空的
  s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, TW, TH); s.setTransform(K, 0, 0, K, 0, 0);
  const gr = s.createLinearGradient(BL.u0, 0, BL.u0 + BL.w, 0); gr.addColorStop(0, C.hideThick); gr.addColorStop(0.5, C.hide); gr.addColorStop(1, C.hideThick);
  s.fillStyle = gr; s.fillRect(BL.u0, BL.v0, BL.w, BL.h);
  s.strokeStyle = rgba(C.black, 0.6); s.lineWidth = 2; s.strokeRect(BL.u0, BL.v0, BL.w, BL.h);
  s.globalCompositeOperation = 'destination-out'; s.fillStyle = '#000';
  for (const h of done) { s.beginPath(); h.pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); s.fill(); }
  return { see: B.cv, skin: S.cv };
}
const CAM_P2A = { yaw: -0.6, pitch: 0.34, z: 1.12, at: [-400, 330, 40], sy: 520 };
const CAM_P2 = { yaw: -0.72, pitch: 0.24, z: 1.75, at: [-110, 340, 40], sx: 1000, sy: 470 };
function drawP2(c, u, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const V = view(mixCam(CAM_P2A, CAM_P2, ramp(u, 0, 1.6, EASE.draw)));
  const done = HOLES.filter(h => u >= h.at + CUT_T), B = blankTex(done);
  bench(c, V, 1); frame(c, V, 1);
  screen(c, V, clothTex(0.95, [{ src: B.see, m: MB, w: (FLAME_S * -XB) / (D + XB), alpha: 1 }]), 1);
  const L = V.P(LAMP3);
  // 每个孔：灯 → 孔 → 布，一根光管
  for (const h of done) {
    const a = ramp(u, h.at + CUT_T, h.at + CUT_T + 0.5, EASE.enter);
    const onB = h.pts.map(p => V.P(toWorld(XB, p))), onC = h.pts.map(p => V.P(toWorld(0, onCloth(p, MB))));
    glowPoly(c, hull([L, ...onB]), 0.9 * a, L, onB[0]);
    glowPoly(c, hull([...onB, ...onC]), 1.3 * a, onB[0], onC[0]);
  }
  // 那块皮和皮架
  const legTop = toWorld(XB, [BL.u0 + BL.w / 2, BL.v0 + BL.h]);
  box(c, V, [XB - 5, 0, legTop[2] - 5], [XB + 5, legTop[1], legTop[2] + 5], 1);
  axisPlane(c, V, XB, PL.left, PL.top, () => { c.drawImage(B.skin, 0, 0, PL.w, PL.h); });
  // 正在刻的那一刀：刀尖沿孔边走，走过的地方留一道亮线
  for (const h of HOLES) {
    const p = (u - h.at) / CUT_T; if (p <= 0 || p >= 1.25) continue;
    const pts = partial(h.pts, clamp(p)), tip = pts.at(-1);
    c.save(); c.strokeStyle = rgba(C.lampHot, 0.9); c.lineWidth = 2.2; c.beginPath();
    pts.forEach((q, i) => { const s = V.P(toWorld(XB - 1, q)); i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); }); c.stroke(); c.restore();
    const a = 1 - ramp(p, 1, 1.25, EASE.sine), T0 = V.P(toWorld(XB - 2, tip)), T1 = V.P([XB - 150, toWorld(XB, tip)[1] + 120, toWorld(XB, tip)[2] - 70]);
    c.save(); c.globalAlpha = a; c.lineCap = 'round';
    c.strokeStyle = C.bone; c.lineWidth = 5; c.beginPath(); c.moveTo(T0[0], T0[1]); c.lineTo(lerp(T0[0], T1[0], 0.3), lerp(T0[1], T1[1], 0.3)); c.stroke();
    c.strokeStyle = mixHex(C.hideThick, C.night, 0.3); c.lineWidth = 12; c.beginPath(); c.moveTo(lerp(T0[0], T1[0], 0.3), lerp(T0[1], T1[1], 0.3)); c.lineTo(T1[0], T1[1]); c.stroke();
    c.restore();
  }
  lamp(c, V, ctx.t, 1, 1);
  caption(c, tx('P2', 'a'), win(u, 6.2, 8.7, 0.5));
}

// ---------- P3 离布远近 ----------
const XN = -40, XF = -360;
function xAt(u) { return lerp(XN, XF, ramp(u, 1.0, 3.8, EASE.draw) - ramp(u, 5.4, 7.8, EASE.draw)); }
const CAM_P3 = { yaw: -0.5, pitch: 0.32, z: 1.12, at: [-400, 330, 40], sy: 520 };
function drawP3(c, u, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const V = view(CAM_P3), x = xAt(u), d = -x, m = mOf(x), w = (FLAME_S * d) / (D - d), far = (d - -XN) / (XN - XF);
  bench(c, V, 1); frame(c, V, 1);
  screen(c, V, clothTex(0.95, [{ src: texes().see, m, w, alpha: 1 }, { src: texes().gray, m, w, alpha: 0.75 * clamp(far) }]), 1);
  const L = V.P(LAMP3);
  [KEYPTS[0], KEYPTS[2]].forEach(p => { const a = V.P(toWorld(x, p)), b = V.P(toWorld(0, onCloth(p, m))); ray(c, L, a, 1, 0.55, true); ray(c, a, b, 1, 0.75, true); });
  // 滑块和立杆
  const root = toWorld(x, [FIG.x, FIG.feet + 40]);
  box(c, V, [x - 26, 0, root[2] - 22], [x + 26, 16, root[2] + 22], 1);
  c.save(); c.strokeStyle = mixHex(C.hide, C.night, 0.35); c.lineWidth = 3 * V.z; line3(c, V, [x, 16, root[2]], toWorld(x, [FIG.x, FIG.feet - 8])); c.stroke(); c.restore();
  figure(c, V, x, 1, 0);
  lamp(c, V, ctx.t, 1, 1);
  const ra = ramp(u, 0.4, 1.2, EASE.sine);
  label(c, `d  ${(d / D).toFixed(2)} D`, 150, 150, { size: 22, color: C.boneSoft, alpha: ra });
  label(c, `m = D/(D-d)    ${m.toFixed(2)}`, 150, 192, { size: 22, color: rgba(C.lamp, 0.95), alpha: ra });
  label(c, `w = s·d/(D-d)  ${w.toFixed(1)}`, 150, 228, { size: 22, color: rgba(C.lamp, 0.95), alpha: ra });
  caption(c, tx('P3', 'a'), win(u, 1.0, 9.7, 0.5));
}

// 重排后每镜都短了（P1 11→8、P3 10→8；P2 9→10 反而长了），下面三个函数里的秒数还是按设计时长写的，
// 所以在入口把段内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
// 只缩放动画用的时间，ctx.t（全片时间，灯焰）不动。
const KD = { P1: 11 / 8, P2: 9 / 10, P3: 10 / 8 };   // 上面那个 K 是贴图比例，别混
export function drawP(c, tau, ctx) {
  if (tau < T.P2) return drawP1(c, tau * KD.P1, ctx);
  if (tau < T.P3) return drawP2(c, (tau - T.P2) * KD.P2, ctx);
  return drawP3(c, (tau - T.P3) * KD.P3, ctx);
}
