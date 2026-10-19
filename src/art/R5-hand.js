// 影箱那一镜（R5a）里的手：一只右手从袖口伸出来，按三维骨架算，在箱子的轴测空间里投到屏幕上。
//
// 手内坐标（单位厘米）：原点在腕心，a 指向中指尖，b 指向拇指那一侧，n 指向掌心那一面。
// 四指各三节，按指根的张开角和每节的屈曲角算；拇指的掌骨方向按姿势插值，后两节用两节骨头的 IK 去够目标，
// 捏的时候目标就是食指尖的指肚，所以拇指和食指一定碰得上。
// 投影：箱子是正交镜头。手另外按离镜头的远近乘一点透视（近大远小），绕捏点缩放：捏点本身落在正交的位置上，
// 捏住的皮影和指尖对得上；袖子朝镜头那头更大，手抬高了整只变大。
// 画风跟箱子一路：平涂两三个明暗面，细线勾边；手是骨色，袖子是暗的布。颜色只从 tokens 取。
import { clamp, lerp } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
import { addPoly, spline } from '../engine/paint.js';

// ---------- 向量 ----------
const add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const scl = (p, k) => [p[0] * k, p[1] * k, p[2] * k];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const len = p => Math.hypot(p[0], p[1], p[2]);
const unit = p => scl(p, 1 / (len(p) || 1));
const mix3 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)];
// 手内的点 [a, b, n]
const L3 = (a, b, n) => [a, b, n];
const A_ = [1, 0, 0], B_ = [0, 1, 0], N_ = [0, 0, 1];

// 世界单位每厘米：影人全高 55 公分，桌上那副按 0.62 画出来是 642 个世界单位
export const CM = 11.7;

// ---------- 骨架 ----------
// 四指：指根（掌指关节）位置、三节长、四处半径（指根、两个指间关节、指尖）、指根的张开角
const FINGERS = [
  { key: 'index', base: L3(9.2, 2.6, 0.15), len: [3.9, 2.3, 1.8], r: [0.98, 0.86, 0.78, 0.66], sp: 0.07 },
  { key: 'middle', base: L3(9.6, 0.82, -0.1), len: [4.4, 2.7, 1.9], r: [1.02, 0.9, 0.8, 0.68], sp: 0 },
  { key: 'ring', base: L3(9.15, -0.98, 0.12), len: [4.1, 2.55, 1.85], r: [0.97, 0.85, 0.76, 0.64], sp: -0.07 },
  { key: 'little', base: L3(8.35, -2.62, 0.5), len: [3.2, 1.85, 1.65], r: [0.86, 0.75, 0.68, 0.58], sp: -0.17 },
];
// 拇指：腕掌关节、三节长、四处半径
const THUMB = { cmc: L3(1.7, 2.2, 0.7), len: [4.4, 3.1, 2.5], r: [1.55, 1.12, 1.0, 0.84] };
// 手背（n 取负是手背一面）和掌心两层轮廓，前沿过四个指根
const PALM = spline([[0.3, -2.75], [3.2, -3.35], [6.2, -3.45], [8.0, -3.25], [8.75, -2.5], [9.05, -0.98], [9.35, 0.82], [9.0, 2.55], [8.3, 3.4], [6.0, 3.7], [3.4, 3.45], [0.4, 2.8]], 0.7, true);
const DORSAL = -1.15, PALMAR = 1.3;

// 一根手指：flex 是三节各自的屈曲（往掌心弯），sp 是张开（往拇指那边偏为正）
function finger(F, flex, sp) {
  const s = F.sp + sp, d0 = add(scl(A_, Math.cos(s)), scl(B_, Math.sin(s)));
  const pts = [F.base];
  let ang = 0;
  for (let i = 0; i < 3; i++) {
    ang += flex[i];
    pts.push(add(pts[i], scl(add(scl(d0, Math.cos(ang)), scl(N_, Math.sin(ang))), F.len[i])));
  }
  // 末节指肚朝向（掌心一侧的法向）：方向转 90° 朝 n
  const pad = add(scl(d0, -Math.sin(ang)), scl(N_, Math.cos(ang)));
  const back = scl(pad, -1);
  return { pts, pad, back, d0 };
}

// 两节骨头的 IK：从 S 去够 T，中间关节往 pole 那边鼓
function ik2(S, T, l1, l2, pole) {
  const D = sub(T, S), d = clamp(len(D), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999), u = unit(D);
  const v = unit(sub(pole, scl(u, dot(pole, u))));
  const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const J = add(S, add(scl(u, l1 * ca), scl(v, l1 * sa)));
  return [J, add(S, scl(u, d))];
}

// 姿势：relax 自然微屈，open 张开（准备去捏），pinch 拇指食指捏住、后三指收着
const POSE = {
  relax: { flex: [[0.3, 0.42, 0.22], [0.32, 0.46, 0.24], [0.36, 0.5, 0.26], [0.42, 0.55, 0.28]], sp: [0, 0, 0, 0] },
  open: { flex: [[0.06, 0.1, 0.06], [0.08, 0.12, 0.06], [0.1, 0.14, 0.08], [0.12, 0.16, 0.1]], sp: [0.1, 0.02, -0.08, -0.16] },
  pinch: { flex: [[0.74, 0.98, 0.42], [0.62, 0.95, 0.45], [0.74, 1.05, 0.5], [0.84, 1.1, 0.5]], sp: [-0.04, -0.02, 0.03, 0.08] },
};
const THUMB_DIR = { relax: unit(L3(0.62, 0.6, 0.5)), open: unit(L3(0.48, 0.82, 0.3)), pinch: unit(L3(0.66, 0.42, 0.62)) };
const THUMB_POLE = unit(L3(-0.1, 0.9, -0.45));
// 拇指在 relax / open 时指尖去的地方（手内）
const THUMB_TIP = { relax: L3(8.3, 4.6, 3.6), open: L3(8.6, 8.2, 2.4) };
// 捏住时食指尖的位置和拇指尖要去的地方：拇指指肚贴着食指指肚
const PINCH = (() => {
  const f = finger(FINGERS[0], POSE.pinch.flex[0], POSE.pinch.sp[0]);
  const tip = f.pts[3], gap = FINGERS[0].r[3] + THUMB.r[3] - 0.1;
  const thumbTip = add(tip, scl(f.pad, gap));
  return { tip, thumbTip, grip: mix3(tip, thumbTip, 0.5) };
})();
// 捏点（手内）：手的位置都按这一点算，捏点落在皮影的边上
export const GRIP = PINCH.grip;

const mixPose = (A, B, u) => ({ flex: A.flex.map((f, i) => f.map((v, j) => lerp(v, B.flex[i][j], u))), sp: A.sp.map((v, i) => lerp(v, B.sp[i], u)) });

// 解出整只手（手内坐标）：open 0..1 从自然微屈到张开，pinch 0..1 再到捏住
export function rig(open, pinch) {
  const P = mixPose(mixPose(POSE.relax, POSE.open, open), POSE.pinch, pinch);
  const fingers = FINGERS.map((F, i) => ({ F, ...finger(F, P.flex[i], P.sp[i]) }));
  const md = unit(mix3(mix3(THUMB_DIR.relax, THUMB_DIR.open, open), THUMB_DIR.pinch, pinch));
  const mcp = add(THUMB.cmc, scl(md, THUMB.len[0]));
  const tipT = mix3(mix3(THUMB_TIP.relax, THUMB_TIP.open, open), PINCH.thumbTip, pinch);
  const [ip, tip] = ik2(mcp, tipT, THUMB.len[1], THUMB.len[2], THUMB_POLE);
  // 拇指末节的指甲朝向：背离掌心、背离食指
  const td = unit(sub(tip, ip)), tback = unit(sub(sub(THUMB_POLE, scl(td, dot(THUMB_POLE, td))), scl(N_, 0.3)));
  return { fingers, thumb: { pts: [THUMB.cmc, mcp, ip, tip], back: tback } };
}

// ---------- 摆进世界 ----------
// 手的朝向：psi 手指方向在水平面上的方位角（世界 x→z），dip 手指往下探的角，roll 绕手指方向转（正值拇指那侧往下）
export function frameOf(psi, dip, roll) {
  const h = [Math.cos(psi), 0, Math.sin(psi)], up = [0, 1, 0];
  const a = add(scl(h, Math.cos(dip)), scl(up, -Math.sin(dip)));
  const n0 = add(scl(h, -Math.sin(dip)), scl(up, -Math.cos(dip)));
  const b0 = cross(a, n0);
  const n = add(scl(n0, Math.cos(roll)), scl(b0, -Math.sin(roll)));
  return { a, b: cross(a, n), n, h };
}

// ---------- 画 ----------
const SKIN = mixHex(C.bone, C.hide, 0.42), SKIN_LIT = mixHex(C.bone, C.lampHot, 0.3), SKIN_SHADE = mixHex(mixHex(C.bone, C.hide, 0.6), C.night, 0.32);
const NAIL = mixHex(C.bone, C.cloth, 0.5);
const INK = a => rgba(C.night, 0.66 * a), CREASE = a => rgba(C.night, 0.3 * a);
const CLOTH = mixHex(C.night2, C.hideThick, 0.3), CLOTH_LIT = mixHex(C.night2, C.hideThick, 0.62), CLOTH_IN = C.night;
const HEM = a => rgba(C.bone, 0.34 * a);
const LW = 1.3;

// 屏幕上的锥形胶囊（两端圆头）：a 端半径 ra，b 端半径 rb
function capsule(a, ra, b, rb, n = 9) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1e-6, th = Math.atan2(dy, dx);
  if (d < Math.abs(ra - rb) + 0.5) { const r = Math.max(ra, rb), q = ra >= rb ? a : b; return Array.from({ length: 2 * n }, (_, i) => [q[0] + r * Math.cos(i * Math.PI / n), q[1] + r * Math.sin(i * Math.PI / n)]); }
  const al = Math.asin(clamp((ra - rb) / d, -0.97, 0.97)), h = Math.PI / 2 - al, out = [];
  for (let i = 0; i <= n; i++) { const t = th - h + (2 * h) * (i / n); out.push([b[0] + rb * Math.cos(t), b[1] + rb * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = th + h + (2 * Math.PI - 2 * h) * (i / n); out.push([a[0] + ra * Math.cos(t), a[1] + ra * Math.sin(t)]); }
  return out;
}
// 凸包（屏幕点）
function hull(pts) {
  const P = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]), cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.reverse()) { while (hi.length >= 2 && cr(hi.at(-2), hi.at(-1), p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

// o：{ grip 世界捏点, psi, dip, roll, open, pinch, k 整只手的远近缩放, alpha, lamp 灯的屏幕点, elev 小臂抬起的角 }
// 返回屏幕上的捏点
export function drawHand(c, V, o) {
  const { grip, psi, dip, roll = 0, open = 0, pinch = 0, k = 1, alpha = 1, lamp = [0, 0], elev = 0.42, DC = 1500 } = o;
  if (alpha <= 0.01) return null;
  const R = rig(open, pinch), Fr = frameOf(psi, dip, roll);
  const wrist = sub(grip, add(add(scl(Fr.a, GRIP[0] * CM), scl(Fr.b, GRIP[1] * CM)), scl(Fr.n, GRIP[2] * CM)));
  const W3 = p => add(wrist, add(add(scl(Fr.a, p[0] * CM), scl(Fr.b, p[1] * CM)), scl(Fr.n, p[2] * CM)));
  const near = p => dot(V.F, p), ng = near(grip), Pg = V.P(grip);
  // 透视：离镜头越近越大，绕捏点缩放
  const S = w => { const q = V.P(w), kk = k * clamp(DC / (DC - (near(w) - ng)), 0.8, 1.45); return [Pg[0] + (q[0] - Pg[0]) * kk, Pg[1] + (q[1] - Pg[1]) * kk, kk]; };
  const px = (r, kk) => r * CM * V.z * kk;
  const toLamp = m => { const v = [lamp[0] - m[0], lamp[1] - m[1]], l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const litSide = (A, B, m) => { const ax = [B[0] - A[0], B[1] - A[1]], al = Math.hypot(ax[0], ax[1]) || 1, L = toLamp(m); let nx = -ax[1] / al, ny = ax[0] / al; if (nx * L[0] + ny * L[1] < 0) { nx = -nx; ny = -ny; } return [nx, ny]; };

  c.save(); c.globalAlpha = alpha; c.lineJoin = 'round'; c.lineCap = 'round';
  // 一节骨头：圆头锥形，横过骨头打一道明暗（朝灯那侧亮）
  const bone = (p, q, rp, rq, lit = 0) => {
    const A = S(p), B = S(q), ra = px(rp, A[2]), rb = px(rq, B[2]);
    const path = addPoly(new Path2D(), capsule(A, ra, B, rb));
    const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], [nx, ny] = litSide(A, B, m), r = (ra + rb) / 2;
    const g = c.createLinearGradient(m[0] + nx * r, m[1] + ny * r, m[0] - nx * r, m[1] - ny * r);
    g.addColorStop(0, lit ? SKIN_LIT : SKIN); g.addColorStop(0.5, SKIN); g.addColorStop(1, SKIN_SHADE);
    c.fillStyle = g; c.fill(path); c.strokeStyle = INK(1); c.lineWidth = LW; c.stroke(path);
  };
  const faces = v => dot(V.F, add(scl(Fr.a, v[0]), add(scl(Fr.b, v[1]), scl(Fr.n, v[2])))) > 0.05;
  // 指甲：末节背面的一小块圆角片
  const nail = (p, q, back, r) => {
    if (!faces(back)) return;
    const d = sub(q, p), du = unit(d), side = unit(cross(du, back)), ring = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, w = r * 0.6 * Math.sqrt(Math.sin(Math.PI * lerp(0.06, 0.94, t))); ring.push([lerp(0.38, 0.95, t), w]); }
    const pt = (at, w) => S(W3(add(add(p, scl(d, at)), add(scl(back, r * 0.8), scl(side, w)))));
    const path = addPoly(new Path2D(), [...ring.map(([at, w]) => pt(at, w)), ...ring.slice().reverse().map(([at, w]) => pt(at, -w))]);
    c.fillStyle = NAIL; c.fill(path); c.strokeStyle = CREASE(1.3); c.lineWidth = 1; c.stroke(path);
  };
  // 指节背面的一道横纹
  const crease = (p, dir, back, r) => {
    if (!faces(back)) return;
    const side = unit(cross(dir, back)), C0 = add(p, scl(back, r * 0.7));
    const a0 = S(W3(add(C0, scl(side, -r * 0.55)))), a1 = S(W3(add(C0, scl(dir, -r * 0.2)))), a2 = S(W3(add(C0, scl(side, r * 0.55))));
    c.strokeStyle = CREASE(1); c.lineWidth = 1; c.beginPath(); c.moveTo(a0[0], a0[1]); c.quadraticCurveTo(a1[0], a1[1], a2[0], a2[1]); c.stroke();
  };

  // 袖子：袖口在腕后，袖筒顺着小臂往回、往上走，后半截淡出。袖口朝着镜头时先画袖子（看得见袖筒里），背着镜头时最后画
  const fd = unit(add(scl(Fr.h, -Math.cos(elev)), [0, Math.sin(elev), 0])), toward = dot(fd, V.F) > 0;
  const e1 = unit(cross(fd, Math.abs(fd[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(fd, e1);
  const ringOf = (ctr, r, n = 28) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, e = add(scl(e1, Math.cos(t)), scl(e2, Math.sin(t))); return { p: S(add(ctr, scl(e, r))), vis: dot(e, V.F) >= 0 }; });
  const cuffC = add(wrist, scl(fd, 1.8 * CM)), hemC = add(wrist, scl(fd, 3.5 * CM)), endC = add(wrist, scl(fd, 13 * CM));
  const cuff = ringOf(cuffC, 4.1 * CM), hem = ringOf(hemC, 4.25 * CM), end = ringOf(endC, 4.9 * CM);
  const arcs = (ring, all) => { const p = new Path2D(); let on = false; for (let i = 0; i <= ring.length; i++) { const q = ring[i % ring.length]; if (all || q.vis) { on ? p.lineTo(q.p[0], q.p[1]) : p.moveTo(q.p[0], q.p[1]); on = true; } else on = false; } return p; };
  const sleeve = () => {
    const sh = addPoly(new Path2D(), hull([...cuff, ...end].map(q => q.p)));
    // 淡出按屏幕上的袖筒走：从袖口最远的那一点之后一段才开始淡，到袖筒尾圈最远处淡完（袖筒朝着镜头时轴很短，不能只拿两个圆心算）
    const c0 = S(cuffC), c1 = S(endC), al0 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) || 1, as = [(c1[0] - c0[0]) / al0, (c1[1] - c0[1]) / al0];
    const far = ring => Math.max(...ring.map(q => (q.p[0] - c0[0]) * as[0] + (q.p[1] - c0[1]) * as[1]));
    const tEnd = Math.max(far(end), 1), tCuff = clamp(far(cuff) / tEnd, 0, 0.9), tMid = lerp(tCuff, 1, 0.5);
    const g0 = c0, g1 = [c0[0] + as[0] * tEnd, c0[1] + as[1] * tEnd];
    const fade = c.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
    fade.addColorStop(0, rgba(CLOTH, 1)); fade.addColorStop(tMid, rgba(CLOTH, 1)); fade.addColorStop(1, rgba(CLOTH, 0));
    c.fillStyle = fade; c.fill(sh);
    const [nx, ny] = litSide(c0, c1, c0), rs = px(4.6, c0[2]);
    const lit = c.createLinearGradient(c0[0] + nx * rs, c0[1] + ny * rs, c0[0] - nx * rs * 0.3, c0[1] - ny * rs * 0.3);
    lit.addColorStop(0, rgba(CLOTH_LIT, 0.85)); lit.addColorStop(1, rgba(CLOTH_LIT, 0));
    c.save(); c.clip(sh); c.fillStyle = lit; c.fill(sh);
    // 衣褶：顺着袖筒的几道细线，越往后越淡
    c.lineWidth = 1;
    for (const [t0, t1, s0] of [[0.12, 0.62, 0.5], [0.3, 0.85, -0.35], [0.1, 0.45, 0.1]]) {
      const p0 = S(add(mix3(cuffC, endC, t0), add(scl(e1, s0 * 4.4 * CM), scl(e2, 3.4 * CM)))), p1 = S(add(mix3(cuffC, endC, t1), add(scl(e1, s0 * 5.2 * CM), scl(e2, 4.0 * CM))));
      const g = c.createLinearGradient(p0[0], p0[1], p1[0], p1[1]); g.addColorStop(0, HEM(0.6)); g.addColorStop(1, HEM(0));
      c.strokeStyle = g; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    }
    c.restore();
    // 袖筒里：袖口朝着镜头时看得见里面的暗
    if (!toward) { const ip = addPoly(new Path2D(), cuff.map(q => q.p)); c.fillStyle = CLOTH_IN; c.fill(ip); }
    // 袖口一圈、翻边一道（只画朝着镜头的那半圈），轮廓顺着袖筒淡出
    c.strokeStyle = HEM(1.3); c.lineWidth = LW; c.stroke(arcs(cuff, !toward));
    c.strokeStyle = HEM(0.75); c.lineWidth = 1; c.stroke(arcs(hem, false));
    const edge = c.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
    edge.addColorStop(0, HEM(1)); edge.addColorStop(tMid, HEM(0.7)); edge.addColorStop(1, HEM(0));
    c.strokeStyle = edge; c.lineWidth = LW; c.stroke(sh);
  };
  if (!toward) sleeve();

  // 1. 拇指（在掌心一侧，最先画）和腕
  {
    const [cmc, mcp, ip, tip] = R.thumb.pts, r = THUMB.r;
    bone(W3(ip), W3(tip), r[2], r[3]);
    nail(ip, tip, R.thumb.back, r[3]);
    bone(W3(mcp), W3(ip), r[1], r[2]);
    crease(ip, unit(sub(tip, ip)), R.thumb.back, r[2]);
    bone(W3(cmc), W3(mcp), r[0], r[1]);
  }
  bone(W3(L3(1.0, 0.1, 0)), add(wrist, scl(fd, 2.2 * CM)), 2.65, 2.75);

  // 2. 四指：小指先、食指后；每根先画末节，再中节、近节，关节处的圆头压出指节
  for (let i = FINGERS.length - 1; i >= 0; i--) {
    const { F, pts, back } = R.fingers[i], r = F.r;
    bone(W3(pts[2]), W3(pts[3]), r[2], r[3]);
    nail(pts[2], pts[3], back, r[3]);
    bone(W3(pts[1]), W3(pts[2]), r[1], r[2]);
    crease(pts[2], unit(sub(pts[3], pts[2])), back, r[2]);
    bone(W3(pts[0]), W3(pts[1]), r[0] * 0.98, r[1], 1);
    crease(pts[1], unit(sub(pts[2], pts[1])), back, r[1]);
  }

  // 3. 手掌：手背、掌心两层轮廓的凸包当侧面，再盖上手背那一面
  const dors = PALM.map(([a, b]) => S(W3(L3(a, b, DORSAL)))), palm = PALM.map(([a, b]) => S(W3(L3(a * 0.98, b * 0.95, PALMAR))));
  const side = addPoly(new Path2D(), hull([...dors, ...palm]));
  c.fillStyle = mixHex(SKIN, SKIN_SHADE, 0.7); c.fill(side); c.strokeStyle = INK(1); c.lineWidth = LW; c.stroke(side);
  if (faces(L3(0, 0, -1))) {
    const top = addPoly(new Path2D(), dors);
    const m = S(W3(L3(5, 0, DORSAL))), L = toLamp(m), rr = px(5, m[2]);
    const g = c.createLinearGradient(m[0] + L[0] * rr, m[1] + L[1] * rr, m[0] - L[0] * rr, m[1] - L[1] * rr);
    g.addColorStop(0, SKIN_LIT); g.addColorStop(0.55, SKIN); g.addColorStop(1, mixHex(SKIN, SKIN_SHADE, 0.6));
    c.fillStyle = g; c.fill(top);
    // 指根的骨节：一点亮、一道弧
    for (let i = 0; i < 4; i++) {
      const F = FINGERS[i], q = S(W3(L3(F.base[0] - 0.3, F.base[1], DORSAL - 0.05))), rr2 = px(F.r[0] * 0.5, q[2]);
      c.fillStyle = rgba(C.bone, 0.32); c.beginPath(); c.ellipse(q[0], q[1], rr2, rr2 * 0.7, 0, 0, Math.PI * 2); c.fill();
      const b0 = S(W3(L3(F.base[0] - 0.9, F.base[1] - F.r[0] * 0.55, DORSAL))), b1 = S(W3(L3(F.base[0] - 1.25, F.base[1], DORSAL))), b2 = S(W3(L3(F.base[0] - 0.9, F.base[1] + F.r[0] * 0.55, DORSAL)));
      c.strokeStyle = CREASE(0.9); c.lineWidth = 1; c.beginPath(); c.moveTo(b0[0], b0[1]); c.quadraticCurveTo(b1[0], b1[1], b2[0], b2[1]); c.stroke();
    }
    // 手背上两道伸指的筋：从腕往食指、中指根，淡淡的
    for (const [b0, i] of [[0.9, 0], [-0.2, 1]]) {
      const F = FINGERS[i], p0 = S(W3(L3(1.6, b0, DORSAL))), p1 = S(W3(L3(F.base[0] - 1.6, F.base[1], DORSAL)));
      const g2 = c.createLinearGradient(p0[0], p0[1], p1[0], p1[1]); g2.addColorStop(0, CREASE(0)); g2.addColorStop(0.5, CREASE(0.7)); g2.addColorStop(1, CREASE(0));
      c.strokeStyle = g2; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    }
  }
  if (toward) sleeve();
  c.restore();
  return Pg;
}
