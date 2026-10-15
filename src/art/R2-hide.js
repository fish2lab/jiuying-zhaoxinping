// 四 · 皮（R2）的画具：一张背光的皮、皮上的画稿 / 镂空 / 色彩、拼起来的影人，以及 R2b 的两块刀法样片。
//
// 光和 A 段、P 段一路：灯在皮后面。皮是一层挡光的膜铺在被照透的亮子上——
// 刮薄一点膜就淡一点，刻掉一块灯就直接过来。皮上的东西按施工顺序叠：
// 画稿（影人的轮廓与纹样描上去）→ 镂刻（把纹样挖透，光从孔里过来）→ 涂彩（透明颜料）→ 缀结（线结、装签）。
//
// 画稿用的就是成品影人的部件表（src/puppet/wusheng.js）：草图上画什么，最后就是什么，
// 中途不换形，观众从第一笔看到它成为一个人。成品不用 wusheng 在布上投影那一套（那是「影子」，
// 带半影和放大），这里按同一张部件表自己拼成「透光的形」，部件坐标一致。
import { clamp, lerp, TAU, hash } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
import { layer, reset, circle, addPoly, strokeOutline, polyPath, apply } from '../engine/paint.js';
import { PARTS, POMPOM, RIBBON, solve, rodAnchors } from '../puppet/wusheng.js';
import { POSE_STAND } from '../art/stage.js';

// 亮子在画面里的位置：一块竖着的皮，灯在皮后面偏左上
export const SHEET = { x: 556, y: 118, w: 792, h: 700 };
export const LIGHT = { x: SHEET.x + SHEET.w * 0.42, y: SHEET.y + SHEET.h * 0.40 };
const HIDE = { x: 26, y: 30, w: SHEET.w - 52, h: SHEET.h - 60, r: 16 };
export const PUPPET = { y: 796, s: 0.62 };
export const ROOTX = SHEET.x + SHEET.w * 0.54;

// ---------- 画稿几何：从部件表来，变换和最后的成品一样（ROOTX, PUPPET.y, PUPPET.s） ----------
const ORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);
const PM = solve({ x: ROOTX, y: PUPPET.y, s: PUPPET.s, a: POSE_STAND });
const tp = (m, arr) => arr.map(q => apply(m, q));
// 脸：照 wusheng 的 PROFILE 描一条侧脸（那里没导出，这里按同一组数补上）
const FACE = [[-36, -854], [-40, -836], [-44, -818], [-58, -790], [-47, -781], [-45, -773], [-38, -769], [-42, -763], [-37, -753], [-21, -743], [2, -741], [8, -770], [12, -810], [10, -854]];
const FACE_LINES = [
  [[[-34, -815], [-20, -822], [-4, -820], [10, -829]], 7],
  [[[-37, -804], [-25, -808], [-10, -806], [3, -800]], 3.5],
  [[[-33, -801], [-21, -799], [-8, -800]], 2.4],
  [[[-41, -765], [-34, -765]], 2.4],
];
let DESIGN = null;
function design() {
  if (DESIGN) return DESIGN;
  const lines = [], holes = [], fills = [], contours = [];
  for (const k of ORDER) {
    const p = PARTS[k], m = PM[k];
    const poly = tp(m, p.poly);
    if (k === 'head') contours.push({ pts: tp(m, FACE), w: 2.6, closed: true });
    contours.push({ pts: poly, w: 3.0, closed: true });
    for (const h of p.holes) {
      const hp = tp(m, h);
      lines.push({ pts: hp, w: 1.7, closed: true });
      holes.push({ poly: hp, k });
    }
    // 一块皮的底色，以及它上面染的第二种色（领、袖口、靴）
    fills.push({ poly, holes: p.holes.map(h => tp(m, h)), color: p.color, k });
    for (const x of p.extra || []) fills.push({ poly: tp(m, x.poly), holes: (x.holes || []).map(h => tp(m, h)), color: x.color, k });
    if (k === 'head') for (const [pts, w] of FACE_LINES) lines.push({ pts: tp(m, pts), w: w * 0.7, closed: false });
  }
  DESIGN = { lines, holes, fills, contours };
  return DESIGN;
}
export const NCUT = () => design().holes.length;
function hc(i) { const h = design().holes[i]; let x = 0, y = 0; for (const q of h.poly) { x += q[0]; y += q[1]; } return [x / h.poly.length, y / h.poly.length]; }
export const holeCenter = i => { const n = design().holes.length; return hc(clamp(i | 0, 0, n - 1)); };
export const holeR = i => { const h = design().holes[clamp(i | 0, 0, design().holes.length - 1)], c0 = hc(i | 0); let r = 0; for (const q of h.poly) r = Math.max(r, Math.hypot(q[0] - c0[0], q[1] - c0[1])); return r; };

// 皮的织纹（一次性生成，之后只当贴图）
let grain = null;
function grainPat(g) {
  if (!grain) {
    const { cv, c: x } = layer(128, 128); x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) { const px = hash(i, 21) * 128, py = hash(i, 22) * 128, l = 3 + hash(i, 23) * 10, a = hash(i, 24) * TAU; x.strokeStyle = `rgba(70,45,20,${0.05 + 0.1 * hash(i, 25)})`; x.lineWidth = 0.7 + hash(i, 26) * 1.1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    grain = cv;
  }
  return g.createPattern(grain, 'repeat');
}

// ---------- 背光的亮子 ----------
export function litSheet(c, k = 1, alpha = 1) {
  const R = SHEET;
  c.save(); c.globalAlpha = alpha;
  const g = c.createRadialGradient(LIGHT.x, LIGHT.y, 0, LIGHT.x, LIGHT.y, 660);
  g.addColorStop(0, '#fbf1d8'); g.addColorStop(0.34, C.cloth); g.addColorStop(0.72, C.clothMid); g.addColorStop(1, '#6e5334');
  c.save(); c.beginPath(); c.roundRect(R.x, R.y, R.w, R.h, 18); c.clip();
  c.globalAlpha = alpha * clamp(k); c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
  c.restore();
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) { const pad = 24 + i * 38; c.globalAlpha = alpha * clamp(k) * (0.15 - i * 0.042); c.fillStyle = i === 0 ? C.lampHot : C.lamp; c.beginPath(); c.roundRect(R.x - pad, R.y - pad, R.w + 2 * pad, R.h + 2 * pad, 24 + pad * 0.5); c.fill(); }
  c.restore(); c.restore();
}

// ---------- 皮 ------------------------------------------------------------------
// 依次画：皮膜（厚度、皱纹、上沿刮走）→ 画稿线 → 镂空 → 刀口边 → 上色。整张离屏层最后贴到布上。
function film(l, st) {
  const thin = clamp(st.thin || 0), wrinkle = clamp(st.wrinkle ?? 1), drag = clamp(st.drag || 0), alpha = clamp(st.film ?? 1);
  const base = mixHex(C.hideThick, C.hide, thin), a = lerp(0.96, 0.5, thin) * alpha;
  l.save();
  l.globalAlpha = a; l.fillStyle = base; l.beginPath(); l.roundRect(HIDE.x, HIDE.y, HIDE.w, HIDE.h, HIDE.r); l.fill();
  l.globalCompositeOperation = 'multiply'; l.globalAlpha = a * 0.55; l.fillStyle = grainPat(l); l.fillRect(HIDE.x, HIDE.y, HIDE.w, HIDE.h);
  if (wrinkle > 0.01) {
    l.save(); l.beginPath(); l.roundRect(HIDE.x, HIDE.y, HIDE.w, HIDE.h, HIDE.r); l.clip();
    for (let i = 0; i < 8; i++) {
      const yy = HIDE.y + HIDE.h * (0.10 + i * 0.11), amp = 9 + 7 * hash(i, 41);
      l.globalAlpha = a * 0.32 * wrinkle; l.strokeStyle = rgba(C.hideThick, 1); l.lineWidth = 9 + 6 * hash(i, 42);
      l.beginPath(); for (let x = HIDE.x; x <= HIDE.x + HIDE.w; x += 26) l.lineTo(x, yy + Math.sin((x - HIDE.x) * 0.014 + i) * amp);
      l.stroke();
    }
    l.restore();
  }
  // 上沿被刮走
  l.globalCompositeOperation = 'destination-out';
  const N = 34, cw = HIDE.w / N, front = drag * N;
  for (let i = 0; i < N; i++) {
    const gone = 1 - clamp(i + 1.15 - front); if (gone <= 0.01) continue;
    l.globalAlpha = gone * 0.98; l.fillStyle = '#000';
    l.beginPath(); l.roundRect(HIDE.x + i * cw - 0.5, HIDE.y - 2, cw + 1, HIDE.h * 0.07 + 6 * hash(i, 51), 3); l.fill();
  }
  // 边缘一圈先薄下去
  l.globalAlpha = thin * 0.5; l.beginPath();
  l.roundRect(HIDE.x - 4, HIDE.y - 4, HIDE.w + 8, HIDE.h + 8, HIDE.r + 4);
  l.roundRect(HIDE.x + 22, HIDE.y + 22, HIDE.w - 44, HIDE.h - 44, HIDE.r); l.fill('evenodd');
  l.globalCompositeOperation = 'source-over'; l.globalAlpha = 0.75 * alpha;
  l.strokeStyle = rgba(C.hideThick, 0.9); l.lineWidth = 2.4; l.beginPath(); l.roundRect(HIDE.x, HIDE.y, HIDE.w, HIDE.h, HIDE.r); l.stroke();
  l.restore();
}
// 稿线与镂空都画在「皮局部」坐标系里（design 给的是屏幕坐标，减掉 SHEET 原点）
const loc = P => P.map(q => [q[0] - SHEET.x, q[1] - SHEET.y]);
function pathOf(pts, closed) { const P = new Path2D(); pts.forEach((q, i) => i ? P.lineTo(q[0], q[1]) : P.moveTo(q[0], q[1])); if (closed) P.closePath(); return P; }
// 画稿：先描外形轮廓，再描每一处镂空的纹样；镂刻到位的孔里面亮起来（光透过去）
function drawDesign(l, lineP, holeP) {
  const D = design(), n = D.lines.length;
  l.save(); l.lineJoin = 'round'; l.lineCap = 'round';
  // 轮廓线（画稿阶段最先出来，一直留着）
  for (let ci = 0; ci < D.contours.length; ci++) {
    const L = D.contours[ci], p = clamp(lineP * (D.lines.length + D.contours.length) - ci); if (p <= 0) continue;
    const pts = loc(L.pts), seg = p >= 1 ? pts : pts.slice(0, Math.max(2, Math.round(pts.length * p)));
    l.globalAlpha = clamp(lineP * (D.lines.length + D.contours.length) - ci) * 0.66;
    l.strokeStyle = rgba(C.black, 1); l.lineWidth = 2.6; l.stroke(pathOf(seg, L.closed && p >= 1));
  }
  // 镂空纹样的稿线，一条条描
  for (let i = 0; i < n; i++) {
    const L = D.lines[i], p = clamp(lineP * n - i); if (p <= 0) continue;
    const pts = loc(L.pts), seg = p >= 1 ? pts : pts.slice(0, Math.max(2, Math.round(pts.length * p)));
    l.globalAlpha = clamp(lineP * n - i) * 0.62;
    l.strokeStyle = rgba(C.black, 1); l.lineWidth = L.w; l.stroke(pathOf(seg, L.closed && p >= 1));
  }
  l.restore();
}
// 镂空把孔挖透：destination-out 挖掉皮膜，再在孔里补一层暖光（背光透过来）
function punch(l, holeP) {
  const D = design(), n = D.holes.length;
  l.save();
  for (let i = 0; i < n; i++) {
    const p = clamp(holeP - i); if (p <= 0) continue;
    const hp = loc(D.holes[i].poly), c0 = loc([holeCenter(i)])[0];
    l.save(); l.translate(c0[0], c0[1]); l.scale(lerp(0.5, 1, p), lerp(0.5, 1, p)); l.translate(-c0[0], -c0[1]);
    l.globalCompositeOperation = 'destination-out'; l.globalAlpha = 1; l.fillStyle = '#000'; l.fill(pathOf(hp, true)); l.restore();
  }
  // 孔里透出来的光
  l.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const p = clamp(holeP - i); if (p <= 0) continue;
    const c0 = loc([holeCenter(i)])[0], r = Math.max(6, holeR(i) * 1.05);
    const g = l.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], r);
    g.addColorStop(0, rgba('#fff6e2', 0.55 * p)); g.addColorStop(0.6, rgba(C.lampHot, 0.22 * p)); g.addColorStop(1, rgba(C.lamp, 0));
    l.globalAlpha = 1; l.fillStyle = g; l.fillRect(c0[0] - r, c0[1] - r, 2 * r, 2 * r);
  }
  l.restore();
}
function cutEdges(l, holeP) {
  const D = design(), n = D.holes.length;
  l.save(); l.globalCompositeOperation = 'source-over';
  for (let i = 0; i < n; i++) {
    const p = clamp(holeP - i); if (p <= 0.15) continue;
    l.globalAlpha = (p - 0.15) / 0.85 * 0.7; l.strokeStyle = rgba(C.black, 0.9); l.lineWidth = 1.6;
    l.stroke(pathOf(loc(D.holes[i].poly), true));
  }
  l.restore();
}
// 上色：四种透明颜料一遍一遍刷。source-atop 只染在皮上，孔不动
function pigment(l, colors) {
  const cols = [C.red, C.yellow, C.green, C.black], D = design();
  l.save();
  for (let i = 0; i < 4; i++) {
    const a = colors[i]; if (a <= 0) continue;
    l.globalCompositeOperation = 'source-atop'; l.globalAlpha = clamp(a) * (i === 3 ? 0.62 : 0.82); l.fillStyle = cols[i];
    for (const f of D.fills) if (f.color === cols[i]) {
      const path = pathOf(loc(f.poly), true); for (const h of f.holes) path.addPath(pathOf(loc(h), true));
      l.fill(path, 'evenodd');
    }
  }
  l.restore();
}
export function hideCraft(c, st = {}) {
  const { lineP = 1, holeP = 0, colors = [0, 0, 0, 0], alpha = 1, reveal = 1 } = st;
  if (alpha <= 0 || reveal <= 0) return;
  const L = layer(SHEET.w, SHEET.h), l = L.c; reset(l);
  film(l, st);
  if (holeP > 0) punch(l, holeP);
  pigment(l, colors);                     // 色在刻线之下，线到最后仍是干净的墨色
  drawDesign(l, lineP, holeP);
  if (holeP > 0) cutEdges(l, holeP);
  c.save(); c.globalAlpha = clamp(alpha) * clamp(reveal); c.drawImage(L.cv, SHEET.x, SHEET.y); c.restore();
}
// 孔挖开之后，光透出来的那一层（画在布上，不再动皮）
export function holesLight(c, holeP, o = {}) {
  const { alpha = 1 } = o; if (holeP <= 0 || alpha <= 0) return;
  const D = design();
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < D.holes.length; i++) {
    const p = clamp(holeP - i); if (p <= 0) continue;
    const ct = holeCenter(i), r = Math.max(16, holeR(i) * 2.2);
    const g = c.createRadialGradient(ct[0], ct[1], 0, ct[0], ct[1], r);
    g.addColorStop(0, rgba('#fff6e2', 0.55 * p * alpha)); g.addColorStop(0.5, rgba(C.lampHot, 0.24 * p * alpha)); g.addColorStop(1, rgba(C.lamp, 0));
    c.fillStyle = g; c.fillRect(ct[0] - r, ct[1] - r, 2 * r, 2 * r);
  }
  c.restore();
}
// 刮下来的皮屑
export function scraps(c, amount, o = {}) {
  const { alpha = 1 } = o, n = Math.round(clamp(amount) * 46);
  c.save(); c.fillStyle = C.hideThick;
  for (let i = 0; i < n; i++) {
    const a = hash(i, 61), b = hash(i, 62), g = hash(i, 63);
    const x = SHEET.x + 70 + a * (SHEET.w - 140), y = SHEET.y + SHEET.h - 20 - b * 26;
    c.save(); c.translate(x, y); c.rotate((g - 0.5) * 2.4); c.globalAlpha = alpha * (0.45 + 0.45 * hash(i, 64));
    c.fillRect(-4 - 5 * a, -1.6, 8 + 10 * a, 3 + 2 * g); c.restore();
  }
  c.restore();
}

// ---------- 拼起来的影人（透光的皮，不是布上的影子） ----------
export function figure(c, o = {}) {
  const { alpha = 1, reveal = 1, ribbon = 0, glow = 1, knots = 0, pompom = 1 } = o; if (alpha <= 0) return;
  const M = solve({ x: ROOTX, y: PUPPET.y, s: PUPPET.s, a: POSE_STAND }), show = reveal * ORDER.length;
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * 0.14 * glow;
  const gg = c.createRadialGradient(ROOTX, PUPPET.y - 300, 0, ROOTX, PUPPET.y - 300, 400);
  gg.addColorStop(0, rgba(C.lampHot, 0.65)); gg.addColorStop(1, rgba(C.lamp, 0)); c.fillStyle = gg;
  c.fillRect(ROOTX - 400, PUPPET.y - 700, 800, 760); c.restore();
  c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = 'multiply'; c.lineJoin = 'round'; c.lineCap = 'round';
  for (let i = 0; i < ORDER.length; i++) {
    const k = ORDER[i], p = PARTS[k], a = clamp(show - i); if (a <= 0) break;
    c.save(); c.globalAlpha = alpha * a; c.transform(...M[k]);
    const body = addPoly(new Path2D(), p.poly); for (const h of p.holes) addPoly(body, h);
    c.fillStyle = p.color; c.fill(body, 'evenodd');
    if (p.extra) { c.save(); c.clip(body, 'evenodd'); for (const x of p.extra) { c.fillStyle = x.color; c.fill(addPoly(new Path2D(), x.poly)); } c.restore(); }
    c.strokeStyle = rgba(C.black, 0.85); c.lineWidth = 3.2; c.stroke(addPoly(new Path2D(), p.poly));
    c.strokeStyle = rgba(C.black, 0.35); c.lineWidth = 1.6; for (const h of p.holes) c.stroke(addPoly(new Path2D(), h));
    if (k === 'head') drawFace(c);
    c.restore();
  }
  if (knots > 0) {
    c.save(); c.globalAlpha = alpha * clamp(knots); c.fillStyle = rgba(C.black, 0.92);
    for (const k of ORDER) { const p = PARTS[k]; if (!p.parent) continue; c.save(); c.transform(...M[k]); c.beginPath(); c.arc(p.pivot[0], p.pivot[1], 6, 0, TAU); c.fill(); c.restore(); }
    c.restore();
  }
  c.save(); c.globalAlpha = alpha * clamp(pompom); c.transform(...M.head); c.fillStyle = C.black;
  c.beginPath(); c.arc(POMPOM.at[0], POMPOM.at[1], POMPOM.r, 0, TAU); c.fill();
  c.lineWidth = 7; c.strokeStyle = C.black; c.beginPath(); c.moveTo(...POMPOM.stem[0]); c.lineTo(...POMPOM.stem[1]); c.stroke();
  const rb = []; for (let i = 0; i <= 14; i++) { const u = i / 14; rb.push([RIBBON.root[0] + 30 * u + ribbon * 70 * u * u, RIBBON.root[1] + RIBBON.len * u]); }
  c.fill(addPoly(new Path2D(), strokeOutline(rb, u => 16 - 8 * u)));
  c.restore();
  c.restore();
}
function drawFace(c) {
  c.save(); c.globalCompositeOperation = 'source-over';
  c.fillStyle = rgba('#f6ead2', 0.92); c.fill(polyPath(FACE));
  c.strokeStyle = C.black; c.lineCap = 'round';
  for (const [pts, w] of FACE_LINES) { c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); }
  c.fillStyle = C.black; c.beginPath(); c.arc(-22, -803, 3.6, 0, TAU); c.fill();
  c.restore();
}
export function joints() {
  const out = [];
  for (const k of ORDER) { const p = PARTS[k]; if (p.parent) out.push({ k, at: apply(PM[k], p.pivot) }); }
  return out;
}
export function rodEnds() { return rodAnchors(PM); }

// ---------- R2b 的两块刀法样片 ----------
// 同一个圆方部位，两种刻法：望奎粗、孔大、留白多；南方一派细、孔密。
function rosette(kind) {
  const P = new Path2D(); P.roundRect(18, 18, 484, 484, 30);
  const poly = circle(260, 260, 226, 40);
  const R = { wang: (() => { let a = 7; return () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })(), south: (() => { let a = 17; return () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })() }[kind];
  const holes = [];
  const curl = (x, y, r, dir, rot) => { const pts = []; for (let i = 0; i <= 22; i++) { const u = i / 22, a = rot + dir * u * TAU * 0.92, rr = r * (1 - 0.7 * u); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } return strokeOutline(pts, u => r * 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.12)) + 1.4); };
  const disc = (x, y, r) => circle(x, y, r, 16);
  if (kind === 'wang') {
    holes.push(circle(260, 260, 54, 22));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; holes.push(curl(260 + Math.cos(a) * 150, 260 + Math.sin(a) * 150, 52, i % 2 ? 1 : -1, a)); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; holes.push(disc(260 + Math.cos(a) * 206, 260 + Math.sin(a) * 206, 14)); }
    return { frame: P, poly, holes, lw: 7.5 };
  }
  holes.push(circle(260, 260, 26, 20));
  for (let ring = 0; ring < 4; ring++) {
    const rr = 74 + ring * 46, n = 8 + ring * 5;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + ring * 0.3; holes.push(curl(260 + Math.cos(a) * rr, 260 + Math.sin(a) * rr, 20 + 8 * R(), i % 2 ? 1 : -1, a)); }
  }
  for (let i = 0; i < 26; i++) { const a = R() * TAU, rr = 40 + R() * 210; holes.push(disc(260 + Math.cos(a) * rr, 260 + Math.sin(a) * rr, 5 + 4 * R())); }
  return { frame: P, poly, holes, lw: 3.0 };
}
const ROS = { wang: rosette('wang'), south: rosette('south') };
export function cutStyle(c, which, origin, s, o = {}) {
  const { alpha = 1, reveal = 1, carve = 1 } = o; if (alpha <= 0) return;
  const R = ROS[which];
  c.save(); c.globalAlpha = alpha; c.translate(origin[0], origin[1]); c.scale(s, s);
  // 一块挡光的皮：压暗
  c.fillStyle = '#241a0f'; c.fill(R.frame);
  c.save(); c.clip(R.frame);
  c.globalAlpha = alpha * 0.45; c.globalCompositeOperation = 'multiply'; c.fillStyle = grainPat(c); c.fillRect(0, 0, 520, 520); c.restore();
  // 镂空的孔：灯从后面透过来的亮块
  c.save(); c.clip(R.frame); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < R.holes.length; i++) {
    const p = clamp(carve * R.holes.length - i); if (p <= 0) continue;
    const h = R.holes[i]; c.globalAlpha = alpha * p;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of h) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const cxx = (x0 + x1) / 2, cyy = (y0 + y1) / 2, rr = Math.max(10, (x1 - x0) * 0.7);
    const g = c.createRadialGradient(cxx, cyy, 0, cxx, cyy, rr);
    g.addColorStop(0, rgba('#fff6e2', 0.95)); g.addColorStop(0.55, rgba(C.lampHot, 0.5)); g.addColorStop(1, rgba(C.lamp, 0));
    c.fillStyle = g; c.fillRect(x0 - 14, y0 - 14, (x1 - x0) + 28, (y1 - y0) + 28);
    c.fillStyle = rgba('#ffeecb', 0.85); c.fill(polyPath(h));
  }
  c.restore();
  // 刻线：留在皮上的黑线
  c.save(); c.globalAlpha = alpha * clamp(reveal); c.strokeStyle = rgba('#0f0a06', 0.85); c.lineWidth = R.lw; c.lineJoin = 'round';
  c.stroke(polyPath(R.poly)); c.stroke(R.frame); c.restore();
  c.restore();
}
