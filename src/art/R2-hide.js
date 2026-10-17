// 四 · 皮（R2）的画具：一张背光的皮、皮上的画稿 / 镂空 / 色彩、拼起来的影人，以及 R2b 的两块刀法样片。
//
// 光和 A 段、P 段一路：灯在皮后面。皮是一层挡光的膜铺在被照透的亮子上——
// 刮薄一点膜就淡一点，刻掉一块灯就直接过来。皮上的东西按施工顺序叠：
// 画稿（影人的轮廓与纹样描上去）→ 镂刻（把纹样挖透，光从孔里过来）→ 涂彩（透明颜料）→ 缀结（线结、装签）。
//
// 画稿用的就是成品影人的部件表（src/puppet/wusheng.js）：草图上画什么，最后就是什么，
// 中途不换形，观众从第一笔看到它成为一个人。成品不用 wusheng 在布上投影那一套（那是「影子」，
// 带半影和放大），这里按同一张部件表自己拼成「透光的形」，部件坐标一致。
import { clamp, lerp, TAU, hash, rng, fbm1 } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
import { layer, reset, spline, polyPath, apply } from '../engine/paint.js';
import { PARTS, FACE, solve, rodAnchors } from '../puppet/wusheng.js';
import { POSE_STAND } from '../art/stage.js';
import { inside, cloudCurl, crescent } from '../puppet/carve.js';
import { LINE, LINE_SOFT } from './bench.js';

// 亮子在画面里的位置：一块竖着的皮，灯在皮后面偏左上
export const SHEET = { x: 556, y: 118, w: 792, h: 700 };
export const LIGHT = { x: SHEET.x + SHEET.w * 0.42, y: SHEET.y + SHEET.h * 0.40 };
export const PUPPET = { y: 796, s: 0.62 };
export const ROOTX = SHEET.x + SHEET.w * 0.54;

// ---------- 画稿几何：从部件表来，变换和最后的成品一样（ROOTX, PUPPET.y, PUPPET.s） ----------
const ORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);
const PM = solve({ x: ROOTX, y: PUPPET.y, s: PUPPET.s, a: POSE_STAND });
const tp = (m, arr) => arr.map(q => apply(m, q));
// 脸与脸上的墨线：从部件表里取（头茬那块皮的 ink，红唇之类带颜色的不算）
const FACE_LINES = PARTS.head.ink.filter(k => !k.color).map(k => [k.pts, k.w]);
let DESIGN = null;
function design() {
  if (DESIGN) return DESIGN;
  const lines = [], holes = [], fills = [], contours = [];
  let pieces = 0;
  for (const k of ORDER) {
    const m = PM[k];
    if (k === 'head') contours.push({ pts: tp(m, FACE), w: 2.6, closed: true });
    // 一块皮和挂在它上面的小皮（绒球、翎子、靴）一样处理
    for (const p of [PARTS[k], ...(PARTS[k].subs || [])]) {
      const piece = pieces++;
      const poly = tp(m, p.poly);
      contours.push({ pts: poly, w: 3.0, closed: true });
      for (const h of p.holes) {
        const hp = tp(m, h);
        lines.push({ pts: hp, w: 1.7, closed: true });
        holes.push({ poly: hp, k });
      }
      // 一块皮的底色，以及它上面染的别的颜色
      fills.push({ poly, holes: p.holes.map(h => tp(m, h)), color: p.color, k, piece });
      for (const x of p.extra || []) fills.push({ poly: tp(m, x.poly), holes: (x.holes || []).map(h => tp(m, h)), color: x.color, k, piece, zone: true });
    }
    if (k === 'head') for (const [pts, w] of FACE_LINES) lines.push({ pts: tp(m, pts), w: w * 0.7, closed: false });
  }
  DESIGN = { lines, holes, fills, contours };
  return DESIGN;
}
export const NCUT = () => design().holes.length;
function hc(i) { const h = design().holes[i]; let x = 0, y = 0; for (const q of h.poly) { x += q[0]; y += q[1]; } return [x / h.poly.length, y / h.poly.length]; }
export const holeCenter = i => { const n = design().holes.length; return hc(clamp(i | 0, 0, n - 1)); };
export const holeR = i => { const h = design().holes[clamp(i | 0, 0, design().holes.length - 1)], c0 = hc(i | 0); let r = 0; for (const q of h.poly) r = Math.max(r, Math.hypot(q[0] - c0[0], q[1] - c0[1])); return r; };

// ---------- 皮的纹理：二维值噪声，载入时烤一次，之后只当贴图 ----------
const vn2 = (x, y, s) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const h = (i, j) => hash(i + j * 4099, s);
  return lerp(lerp(h(ix, iy), h(ix + 1, iy), ux), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), ux), uy);
};
const fbm2 = (x, y, s) => vn2(x, y, s) * 0.55 + vn2(x * 2.03, y * 2.03, s + 7) * 0.28 + vn2(x * 4.1, y * 4.1, s + 13) * 0.17;
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
let TEX = null;
// 白底上的低对比斑块和纤维：multiply 叠到皮上。斑块是大尺度 fbm，纤维沿一个缓慢转向的流场
function hideTex() {
  if (TEX) return TEX;
  const sw = SHEET.w >> 1, sh = SHEET.h >> 1, small = layer(sw, sh), img = small.c.createImageData(sw, sh), d = img.data, [br, bg, bb] = rgb(C.hideThick);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const big = fbm2(x / 46, y / 46, 3), mid = fbm2(x / 11, y / 13, 9), k = clamp(0.44 * Math.max(0, big - 0.42) + 0.07 * mid), i = (y * sw + x) * 4;
    d[i] = lerp(255, br, k); d[i + 1] = lerp(255, bg, k); d[i + 2] = lerp(255, bb, k); d[i + 3] = 255;
  }
  small.c.putImageData(img, 0, 0);
  const T = layer(SHEET.w, SHEET.h), g = T.c; g.drawImage(small.cv, 0, 0, SHEET.w, SHEET.h);
  const R = rng(77); g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = R() * SHEET.w, y = R() * SHEET.h, a = (fbm2(x / 260, y / 260, 5) - 0.5) * 3.2 + 0.4, L = 8 + R() * 26, bend = (R() - 0.5) * 10;
    g.strokeStyle = rgba(C.hideThick, 0.05 + 0.08 * R()); g.lineWidth = 0.6 + R() * 0.9;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * bend, y + Math.sin(a) * L / 2 + Math.cos(a) * bend, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
  }
  TEX = T.cv; return TEX;
}
let CREASE = null;
// 皱褶：几条长短不一、走向不一的折痕，每条三遍由宽到窄叠出软边
function creases() {
  if (CREASE) return CREASE;
  const T = layer(SHEET.w, SHEET.h), g = T.c, R = rng(31); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 11; i++) {
    let x = 60 + R() * (SHEET.w - 120), y = 60 + R() * (SHEET.h - 120), a = (R() - 0.5) * 2.4 + (i % 3) * 0.9;
    const pts = [[x, y]], n = 10 + Math.floor(R() * 14), seed = 200 + i;
    for (let k = 0; k < n; k++) { a += 0.35 * fbm1(k * 0.6, seed); x += Math.cos(a) * 16; y += Math.sin(a) * 16; pts.push([x, y]); }
    const f = 0.6 + 0.6 * R();
    for (const [w, al] of [[16, 0.03], [7, 0.04], [2, 0.06]]) {
      g.strokeStyle = rgba(C.night, al * f); g.lineWidth = w;
      g.beginPath(); pts.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke();
    }
  }
  CREASE = T.cv; return CREASE;
}

// ---------- 绷架：木框、皮的外形、穿绳的孔 ----------
// 皮的外形（皮局部坐标）：四边按绳孔走，两孔之间被绳拉出向里凹的弧，四角剪掉
const PAD = 44, BAR = 30;
export const FRAME = { x: SHEET.x - PAD, y: SHEET.y - PAD, w: SHEET.w + 2 * PAD, h: SHEET.h + 2 * PAD };
const { HOLES: LACE, OUTLINE } = (() => {
  const x0 = 16, y0 = 14, x1 = SHEET.w - 16, y1 = SHEET.h - 14, holes = [], pts = [];
  const edge = (ax, ay, bx, by, nx, ny, n, seed) => {
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, px = lerp(ax, bx, u), py = lerp(ay, by, u), j = 4 * (hash(i, seed) - 0.5);
      const hp = [px + nx * (2 + j), py + ny * (2 + j)];
      holes.push({ at: [hp[0] - nx * 9, hp[1] - ny * 9], n: [nx, ny] }); pts.push(hp);
      if (i < n - 1) { const v = (i + 1) / n, s = 4 + 5 * hash(i, seed + 1); pts.push([lerp(ax, bx, v) - nx * s, lerp(ay, by, v) - ny * s]); }
    }
  };
  edge(x0 + 40, y0, x1 - 40, y0, 0, -1, 11, 1); pts.push([x1 - 8, y0 + 14]);
  edge(x1, y0 + 40, x1, y1 - 40, 1, 0, 10, 2); pts.push([x1 - 14, y1 - 8]);
  edge(x1 - 40, y1, x0 + 40, y1, 0, 1, 11, 3); pts.push([x0 + 8, y1 - 14]);
  edge(x0, y1 - 40, x0, y0 + 40, -1, 0, 10, 4); pts.push([x0 + 14, y0 + 8]);
  return { HOLES: holes, OUTLINE: spline(pts, 8, true) };
})();
const HIDEPATH = polyPath(OUTLINE);

// 屋里的灯：灯在皮后面，框的四周只漏出一点暖光
export function roomSpill(c, x, y, r, a) {
  if (a <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(C.lamp, a)); g.addColorStop(0.45, rgba(C.lampDeep, a * 0.35)); g.addColorStop(1, rgba(C.lampDeep, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore();
}
// 皮剪下来以后，框里直接看见背后的灯
export function backlight(c, a) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = clamp(a); c.beginPath(); c.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h); c.clip();
  const g = c.createRadialGradient(LIGHT.x, LIGHT.y, 0, LIGHT.x, LIGHT.y, 720);
  g.addColorStop(0, C.lampHot); g.addColorStop(0.3, C.cloth); g.addColorStop(0.7, C.clothMid); g.addColorStop(1, C.clothEdge);
  c.fillStyle = g; c.fillRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h); c.restore();
}
// 木框：四根方木，正对镜头。暗木身，骨色细线勾边，两条木纹线
export function stretcher(c, a = 1) {
  if (a <= 0) return;
  const { x, y, w, h } = FRAME, bars = [
    [x - BAR, y - BAR, BAR, h + 2 * BAR, 'v'], [x + w, y - BAR, BAR, h + 2 * BAR, 'v'],
    [x, y - BAR, w, BAR, 'h'], [x, y + h, w, BAR, 'h'],
  ];
  c.save(); c.globalAlpha = a;
  for (const [bx, by, bw, bh, o] of bars) {
    c.fillStyle = C.night2; c.fillRect(bx, by, bw, bh);
    c.strokeStyle = LINE(1); c.lineWidth = 1.2; c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    c.strokeStyle = LINE_SOFT(1); c.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      c.beginPath();
      if (o === 'v') { const xx = bx + bw * i / 3; for (let yy = by; yy <= by + bh; yy += 24) c.lineTo(xx + 2.2 * fbm1(yy * 0.01, i + bx), yy); }
      else { const yy = by + bh * i / 3; for (let xx = bx; xx <= bx + bw; xx += 24) c.lineTo(xx, yy + 2.2 * fbm1(xx * 0.01, i + by)); }
      c.stroke();
    }
  }
  c.restore();
}
// 绳：每个绳孔一根，斜着拉到框的内沿，相邻两根交错
export function laces(c, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = clamp(a); c.lineCap = 'round';
  LACE.forEach(({ at, n }, i) => {
    const p = [SHEET.x + at[0], SHEET.y + at[1]], sh = (i % 2 ? 1 : -1) * 16;
    const q = n[0] ? [n[0] > 0 ? FRAME.x + FRAME.w : FRAME.x, p[1] + sh] : [p[0] + sh, n[1] > 0 ? FRAME.y + FRAME.h : FRAME.y];
    c.strokeStyle = rgba(C.bone, 0.55); c.lineWidth = 1.3; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    c.fillStyle = C.night; c.beginPath(); c.arc(p[0], p[1], 3.2, 0, TAU); c.fill();
    c.strokeStyle = LINE(1.4); c.lineWidth = 1; c.stroke();
    c.fillStyle = rgba(C.bone, 0.6); c.fillRect(q[0] - 2, q[1] - 2, 4, 4);
  });
  c.restore();
}

// ---------- 皮透光 ----------
// th 是刮薄的程度（0 厚、1 透）：厚处深褐几乎不透，刮薄后是琥珀色，正对灯的中心最亮
function trans(th, k) {
  const dim = u => mixHex(u, C.night, (1 - k) * 0.85);
  return [
    dim(mixHex(mixHex(C.hideThick, C.night, 0.1), mixHex(C.hide, C.hideThick, 0.28), th)),
    dim(mixHex(mixHex(C.hideThick, C.night, 0.42), mixHex(C.hide, C.hideThick, 0.55), th)),
    dim(mixHex(mixHex(C.hideThick, C.night, 0.78), mixHex(C.hideThick, C.night, 0.3), th)),
  ];
}
function transFill(l, th, k, cx, cy, r) {
  const [a, b, e] = trans(th, k), g = l.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, a); g.addColorStop(0.45, b); g.addColorStop(1, e); return g;
}
const LL = () => [LIGHT.x - SHEET.x, LIGHT.y - SHEET.y];
let L1 = null, L2 = null, LM = null, PL = null;
function film(l, st) {
  const k = st.k ?? 1, soak = clamp(st.soak ?? 1), thin = clamp(st.thin || 0), drag = clamp(st.drag || 0), wrinkle = clamp(st.wrinkle ?? 1), [lx, ly] = LL();
  l.save(); l.clip(HIDEPATH);
  l.fillStyle = transFill(l, 0.16 * soak, k, lx, ly, 640); l.fillRect(0, 0, SHEET.w, SHEET.h);
  // 刮过的地方：另画一层更薄的皮，用横向渐变当遮罩，只留刮刀走过的那一边
  if (drag > 0) {
    if (!L2) L2 = layer(SHEET.w, SHEET.h);
    const g = L2.c; reset(g); g.clearRect(0, 0, SHEET.w, SHEET.h);
    g.fillStyle = transFill(g, thin, k, lx, ly, 640); g.fillRect(0, 0, SHEET.w, SHEET.h);
    const fx = lerp(-60, SHEET.w + 60, drag), m = g.createLinearGradient(fx - 50, 0, fx + 10, 0);
    m.addColorStop(0, rgba(C.night, 1)); m.addColorStop(1, rgba(C.night, 0));
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = m; g.fillRect(0, 0, SHEET.w, SHEET.h);
    l.drawImage(L2.cv, 0, 0);
  }
  l.globalCompositeOperation = 'multiply'; l.globalAlpha = lerp(1, 0.6, thin); l.drawImage(hideTex(), 0, 0);
  l.globalCompositeOperation = 'source-over';
  if (wrinkle > 0.01) { l.globalAlpha = wrinkle; l.drawImage(creases(), 0, 0); }
  // 边上一圈没刮到，留厚
  l.globalAlpha = 0.5; l.strokeStyle = rgba(C.hideThick, 0.9); l.lineWidth = 22; l.stroke(HIDEPATH);
  l.globalAlpha = 0.6; l.strokeStyle = C.night; l.lineWidth = 3; l.stroke(HIDEPATH);
  l.restore();
}
const loc = P => P.map(q => [q[0] - SHEET.x, q[1] - SHEET.y]);
function pathOf(pts, closed = true, P = new Path2D()) { pts.forEach((q, i) => i ? P.lineTo(q[0], q[1]) : P.moveTo(q[0], q[1])); if (closed) P.closePath(); return P; }
// 画稿：先描外形轮廓，再描每一处镂空的纹样
function drawDesign(l, lineP) {
  const D = design(), n = D.lines.length, N = n + D.contours.length;
  l.save(); l.lineJoin = 'round'; l.lineCap = 'round'; l.strokeStyle = C.black;
  for (let ci = 0; ci < D.contours.length; ci++) {
    const L = D.contours[ci], p = clamp(lineP * N - ci); if (p <= 0) continue;
    const pts = loc(L.pts), seg = p >= 1 ? pts : pts.slice(0, Math.max(2, Math.round(pts.length * p)));
    l.globalAlpha = p * 0.8; l.lineWidth = 2.6; l.stroke(pathOf(seg, L.closed && p >= 1));
  }
  for (let i = 0; i < n; i++) {
    const L = D.lines[i], p = clamp(lineP * n - i); if (p <= 0) continue;
    const pts = loc(L.pts), seg = p >= 1 ? pts : pts.slice(0, Math.max(2, Math.round(pts.length * p)));
    l.globalAlpha = p * 0.7; l.lineWidth = L.w; l.stroke(pathOf(seg, L.closed && p >= 1));
  }
  l.restore();
}
// 镂空：孔里直接是背后的灯光，边缘利落，不加光晕
function holeFill(l, cx, cy, r) {
  const g = l.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, C.cloth); g.addColorStop(0.5, C.lampHot); g.addColorStop(1, C.lamp); return g;
}
function punch(l, holeP) {
  const D = design(), [lx, ly] = LL();
  l.save(); l.fillStyle = holeFill(l, lx, ly, 720);
  for (let i = 0; i < D.holes.length; i++) {
    const p = clamp(holeP - i); if (p <= 0) continue;
    const c0 = loc([holeCenter(i)])[0], s = lerp(0.4, 1, p);
    l.save(); l.translate(c0[0], c0[1]); l.scale(s, s); l.translate(-c0[0], -c0[1]);
    l.fill(pathOf(loc(D.holes[i].poly))); l.restore();
  }
  l.restore();
}
function cutEdges(l, holeP) {
  const D = design();
  l.save(); l.strokeStyle = C.black; l.lineWidth = 1.2; l.lineJoin = 'round';
  for (let i = 0; i < D.holes.length; i++) {
    const p = clamp(holeP - i); if (p <= 0.6) continue;
    l.globalAlpha = (p - 0.6) / 0.4 * 0.8; l.stroke(pathOf(loc(D.holes[i].poly)));
  }
  l.restore();
}
// 刻空的脸里留下的皮：轮廓、眉眼（刻完脸以后补回来，不然被孔里的灯光盖住）
function faceInk(l) {
  l.save(); l.strokeStyle = C.black; l.lineJoin = 'round'; l.lineCap = 'round'; l.globalAlpha = 0.9;
  for (const L of design().lines) if (!L.closed) { l.lineWidth = L.w * 1.3; l.stroke(pathOf(loc(L.pts), false)); }
  l.restore();
}
// 涂彩：透明颜料 multiply 进透光的皮，孔不染。同一片皮上的几种颜色是并排染的：
// 每片皮先在草稿层上按 source-over 一层层盖（后染的区先把底下抠掉再上色），整片再 multiply 到皮上
let PG = null;
function pigment(l, colors) {
  const cols = [C.red, C.yellow, C.green, C.black], D = design();
  const amt = col => { const i = cols.indexOf(col); return i < 0 ? clamp(colors[1]) * 0.6 : clamp(colors[i]) * (i === 3 ? 0.7 : 0.9); };
  if (Math.max(...colors) <= 0) return;
  if (!PG) PG = layer(SHEET.w, SHEET.h);
  const t = PG.c;
  for (let i = 0; i < D.fills.length;) {
    let j = i; while (j < D.fills.length && D.fills[j].piece === D.fills[i].piece) j++;
    reset(t); t.clearRect(0, 0, SHEET.w, SHEET.h);
    for (let q = i; q < j; q++) {
      const f = D.fills[q], path = pathOf(loc(f.poly));
      if (f.zone) { t.globalCompositeOperation = 'destination-out'; t.globalAlpha = 1; t.fill(path); }
      t.globalCompositeOperation = 'source-over'; t.globalAlpha = amt(f.color); t.fillStyle = f.color;
      for (const h of f.holes) pathOf(loc(h), true, path);
      t.fill(path, 'evenodd');
    }
    l.save(); l.globalCompositeOperation = 'multiply'; l.drawImage(PG.cv, 0, 0); l.restore();
    i = j;
  }
}
// 缀结合成：影人以外的皮剪掉（cut 0..1）
function cutaway(l, cut) {
  if (cut <= 0) return;
  if (!LM) LM = layer(SHEET.w, SHEET.h);
  const m = LM.c; reset(m); m.fillStyle = C.night; m.fillRect(0, 0, SHEET.w, SHEET.h);
  m.globalCompositeOperation = 'destination-out'; for (const L of design().contours) m.fill(pathOf(loc(L.pts)));
  l.save(); l.globalCompositeOperation = 'destination-out'; l.globalAlpha = clamp(cut); l.drawImage(LM.cv, 0, 0); l.restore();
}
export function hideCraft(c, st = {}) {
  const { lineP = 1, holeP = 0, colors = [0, 0, 0, 0], alpha = 1, cut = 0 } = st;
  if (alpha <= 0) return;
  if (!L1) L1 = layer(SHEET.w, SHEET.h);
  const l = L1.c; reset(l); l.clearRect(0, 0, SHEET.w, SHEET.h);
  film(l, st);
  pigment(l, colors);
  drawDesign(l, lineP);
  if (holeP > 0) { punch(l, holeP); cutEdges(l, holeP); faceInk(l); }
  cutaway(l, cut);
  c.save(); c.globalAlpha = clamp(alpha); c.drawImage(L1.cv, SHEET.x, SHEET.y); c.restore();
}
// 线结：关节上一个小疙瘩
export function knots(c, a) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = clamp(a);
  for (const j of joints()) {
    c.fillStyle = C.black; c.beginPath(); c.arc(j.at[0], j.at[1], 5.5, 0, TAU); c.fill();
    c.strokeStyle = LINE(1.6); c.lineWidth = 1; c.stroke();
  }
  c.restore();
}
export function joints() {
  const out = [];
  for (const k of ORDER) { const p = PARTS[k]; if (p.parent) out.push({ k, at: apply(PM[k], p.pivot) }); }
  return out;
}
export function rodEnds() { return rodAnchors(PM); }

// ---------- R2b 的两块刀法样片 ----------
// 同一块皮（影人的前胸那块）刻两遍，并排对着灯。皮是染过色的透明皮，孔里直接是灯光。
//   望奎：几刀大的，弯月、云头、三角，刀口利落，大片的皮留着；
//   南方一派：细密的一片花，小孔一个挨一个，中间只隔一线皮。
const PLATE = (() => {
  const src = PARTS.chest.poly;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of src) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const kx = 340 / (x1 - x0), ky = 440 / (y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return src.map(([x, y]) => [260 + (x - cx) * kx, 260 + (y - cy) * ky]);
})();
const PLATEPATH = polyPath(PLATE);
const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); };
const fits = (h, m) => h.every(p => inside(PLATE, p[0], p[1]) && PLATE.every((q, i) => dseg(p, q, PLATE[(i + 1) % PLATE.length]) >= m));
// 四角星：钱纹那种，四个尖、腰很细
const star = (cx, cy, r, w) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, rr = i % 4 === 0 ? r : i % 2 ? w * 1.25 : w; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; });
const ring = (cx, cy, r, n = 12) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * TAU), cy + r * Math.sin(i / n * TAU)]);
// 三角刀口：三条边各往里凹 bow，尖角利落
const wedge = (P, bow) => P.flatMap((a, i) => { const b = P[(i + 1) % 3], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); return [a, [(a[0] + b[0]) / 2 - dy / L * bow, (a[1] + b[1]) / 2 + dx / L * bow]]; });
const WANG = (() => {
  // 不对称地摆：右上一个大云头，左下往右上两道并行的长弯刀，左上、右下各一个三角
  const H = [cloudCurl(300, 160, 64, -1, -2.0, 0.36)];
  H.push(crescent(390, 530, 236, Math.PI * 1.12, Math.PI * 1.41, 32));
  H.push(crescent(390, 530, 172, Math.PI * 1.15, Math.PI * 1.39, 22));
  H.push(wedge([[140, 250], [212, 214], [184, 304]], -7));
  H.push(wedge([[318, 452], [388, 398], [374, 468]], -7));
  return H.filter(h => fits(h, 14));
})();
const SOUTH = (() => {
  // 底子是钱纹网（四角星 + 圆点，星尖之间只隔一线皮），中间留一朵团花，花瓣一圈圈细刻
  const H = [], s = 19, M = [260, 250], MR = 78, petal = (r, a, L, w) => { const o = []; for (let i = 0; i <= 10; i++) { const u = i / 10, rr = r + L * u, hw = w * Math.sin(Math.PI * u); o.push([M[0] + Math.cos(a) * rr - Math.sin(a) * hw, M[1] + Math.sin(a) * rr + Math.cos(a) * hw]); } for (let i = 9; i >= 1; i--) { const u = i / 10, rr = r + L * u, hw = w * Math.sin(Math.PI * u); o.push([M[0] + Math.cos(a) * rr + Math.sin(a) * hw, M[1] + Math.sin(a) * rr - Math.cos(a) * hw]); } return o; };
  for (let y = 0; y < 520; y += s) for (let x = 260 % s; x < 520; x += s) {
    if (Math.hypot(x - M[0], y - M[1]) < MR + 6) continue;
    const a = star(x, y, 8.4, 2.4); if (fits(a, 12)) H.push(a);
    const b = ring(x + s / 2, y + s / 2, 3.6); if (Math.hypot(x + s / 2 - M[0], y + s / 2 - M[1]) > MR + 6 && fits(b, 12)) H.push(b);
  }
  H.push(ring(M[0], M[1], 7));
  for (const [r, n, L, w, off] of [[12, 8, 12, 3.4, 0], [28, 14, 14, 3.6, 0.5], [46, 20, 13, 3.4, 0], [63, 28, 11, 3, 0.5]])
    for (let i = 0; i < n; i++) H.push(petal(r, ((i + off) / n) * TAU, L, w));
  return H.sort((p, q) => p[0][1] - q[0][1] || p[0][0] - q[0][0]);
})();
export const NHOLES = { wang: WANG.length, south: SOUTH.length };
export function cutStyle(c, which, origin, s, o = {}) {
  const { alpha = 1, carve = 1, k = 1 } = o; if (alpha <= 0) return;
  const holes = which === 'wang' ? WANG : SOUTH;
  if (!PL) PL = layer(520, 520);
  const l = PL.c; reset(l); l.clearRect(0, 0, 520, 520);
  l.save(); l.clip(PLATEPATH);
  l.fillStyle = transFill(l, 1, k, 260, 220, 360); l.fillRect(0, 0, 520, 520);
  l.globalCompositeOperation = 'multiply'; l.globalAlpha = 0.6; l.drawImage(hideTex(), 140, 90, 520, 520, 0, 0, 520, 520);
  l.globalAlpha = 0.8; l.fillStyle = C.red; l.fillRect(0, 0, 520, 520);
  l.restore();
  l.save(); l.globalAlpha = 0.9; l.strokeStyle = C.night; l.lineWidth = 2.4; l.lineJoin = 'round'; l.stroke(PLATEPATH); l.restore();
  const n = holes.length, P = new Path2D();
  for (let i = 0; i < n && carve * n - i > 0; i++) pathOf(holes[i], true, P);
  l.fillStyle = holeFill(l, 260, 220, 380); l.fill(P);
  c.save(); c.globalAlpha = alpha; c.translate(origin[0], origin[1]); c.scale(s, s); c.drawImage(PL.cv, 0, 0); c.restore();
}
