// 刻影人的家什：纹样（返回孔）、部件定稿（算孔、缓存路径）、画进透过率层。
//
// 照望奎影人实物（文化馆海报上的薛丁山、樊梨花）归纳出来的画法：
//   一块皮 = 底色（透明染色）+ 几块染成别的颜色的区（zone，各带一道墨线边）+ 刻掉的孔 + 没刻掉、涂黑的线（ink）。
//   孔是真孔：在路径里按 evenodd 挖掉，投到布上就是灯光本身。墨线是留下的皮，投到布上是黑的。
//   一个部件可以挂几片小皮（subs：绒球、翎子、帽翅），跟着部件一起动。
// 纹样都是确定的（固定参数、固定种子），载入时算一次，路径缓存成 Path2D，之后每帧只做变换。
import { TAU, lerp, clamp, rng } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { spline, addPoly, strokeOutline, circle, TR, I, mul, layer } from '../engine/paint.js';
import { inside, cloudCurl, crescent } from './carve.js';

export const S = (pts, step = 4) => spline(pts, step, true);
export const OPEN = (pts, step = 3) => spline(pts, step, false);
export const disc = (cx, cy, r, n = 28) => circle(cx, cy, r, n);
export const shift = (poly, dx, dy) => poly.map(([x, y]) => [x + dx, y + dy]);
export const scaleAt = (poly, k, o, ky = k) => poly.map(([x, y]) => [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * ky]);
// 一条带宽度的皮（袖管、翎子、飘带）：沿中线加宽
export const tube = (pts, w0, w1, step = 4) => strokeOutline(spline(pts, step, false), u => lerp(w0, w1, u));
// 椭圆、扇面
export const oval = (cx, cy, rx, ry, rot = 0, n = 32) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; });

// ---------- 几何小工具 ----------
const dseg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2);
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
};
const edgeDist = (poly, p) => { let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, dseg(p, poly[i], poly[(i + 1) % poly.length])); return d; };
const centerOf = h => { let x = 0, y = 0; for (const q of h) { x += q[0]; y += q[1]; } return [x / h.length, y / h.length]; };
const radiusOf = (h, c) => { let r = 0; for (const q of h) r = Math.max(r, Math.hypot(q[0] - c[0], q[1] - c[1])); return r; };
export const bbox = pts => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };

// 一个孔放得下：中心在每个区里、离每个区的边至少 margin + 半径；不碰 avoid 里的任何一块
function keep(holes, regions, margin, avoid = []) {
  return holes.filter(h => {
    const c = centerOf(h), r = radiusOf(h, c);
    for (const R of regions) if (!inside(R, c[0], c[1]) || edgeDist(R, c) < margin + r) return false;
    for (const A of avoid) if (inside(A, c[0], c[1]) || edgeDist(A, c) < r + 2) return false;
    return true;
  });
}

// ---------- 纹样：都返回孔的点列数组（还没按区筛） ----------
// 网纹：斜方格里一格一个菱形小孔（袖口、裤脚那一片透光的「网」）
function net(R, { cell = 12, r = 3.4, angle = Math.PI / 4, round = false }) {
  const [x0, y0, x1, y1] = bbox(R), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, span = Math.hypot(x1 - x0, y1 - y0) / 2 + cell;
  const ca = Math.cos(angle), sa = Math.sin(angle), out = [];
  for (let i = -span; i <= span; i += cell) for (let j = -span; j <= span; j += cell) {
    const x = cx + i * ca - j * sa, y = cy + i * sa + j * ca;
    out.push(round ? circle(x, y, r, 10) : [[x + r * ca, y + r * sa], [x - r * sa, y + r * ca], [x - r * ca, y - r * sa], [x + r * sa, y - r * ca]]);
  }
  return out;
}
// 鳞纹：一排排朝下的弯月（甲）
function scale(R, { size = 12, seed = 1 }) {
  const [x0, y0, x1, y1] = bbox(R), out = [], step = size * 1.22, q = rng(seed);
  for (let y = y0, row = 0; y < y1 + step; y += step * 0.56, row++)
    for (let x = x0 + (row % 2 ? step / 2 : 0); x < x1 + step; x += step) out.push(crescent(x, y, size * 0.62, Math.PI * (0.12 + 0.02 * q()), Math.PI * 0.88, size * 0.24));
  return out;
}
// 圆点：错位格子
function dots(R, { size = 8, gap = 2.4 }) {
  const [x0, y0, x1, y1] = bbox(R), out = [], step = size * gap;
  for (let y = y0, row = 0; y < y1 + step; y += step * 0.87, row++)
    for (let x = x0 + (row % 2 ? step / 2 : 0); x < x1 + step; x += step) out.push(circle(x, y, size / 2, 12));
  return out;
}
// 云头：错位格子里一个个卷
function curls(R, { size = 14, seed = 1 }) {
  const [x0, y0, x1, y1] = bbox(R), out = [], step = size * 2.3, q = rng(seed);
  for (let y = y0, row = 0; y < y1 + step; y += step * 0.8, row++)
    for (let x = x0 + (row % 2 ? step / 2 : 0); x < x1 + step; x += step) out.push(cloudCurl(x, y, size * (0.85 + 0.25 * q()), row % 2 ? 1 : -1, q() * TAU, 0.24));
  return out;
}
// 沿一条线：圆珠一串 / 一排短刀口（齿边）
function pearls(path, { gap = 12, r = 3 }) {
  const P = spline(path, 2, false), out = []; let acc = gap / 2;
  for (let i = 1; i < P.length; i++) {
    const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    while (acc <= d) { const u = acc / d; out.push(circle(lerp(P[i - 1][0], P[i][0], u), lerp(P[i - 1][1], P[i][1], u), r, 10)); acc += gap; }
    acc -= d;
  }
  return out;
}
function dashes(path, { gap = 11, len = 12, w = 4 }) {
  const P = spline(path, 2, false), out = []; let acc = gap / 2;
  for (let i = 1; i < P.length; i++) {
    const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], d = Math.hypot(dx, dy);
    while (acc <= d) {
      const u = acc / d, x = lerp(P[i - 1][0], P[i][0], u), y = lerp(P[i - 1][1], P[i][1], u), nx = -dy / d, ny = dx / d, tx = dx / d * w / 2, ty = dy / d * w / 2;
      out.push([[x - nx * len / 2 - tx, y - ny * len / 2 - ty], [x + nx * len / 2 - tx, y + ny * len / 2 - ty], [x + nx * len / 2 + tx, y + ny * len / 2 + ty], [x - nx * len / 2 + tx, y - ny * len / 2 + ty]]);
      acc += gap;
    }
    acc -= d;
  }
  return out;
}
// 同心弧：一圈圈断开的弯槽（裤腿、袖子上的大圆纹）
function arcs({ c, radii, a0 = 0, a1 = TAU, seg = 0.5, gap = 0.16, w = 4 }) {
  const out = [];
  for (const r of radii) {
    const n = Math.max(1, Math.round((a1 - a0) * r / (seg * 100)));
    for (let k = 0; k < n; k++) {
      const s0 = lerp(a0, a1, k / n) + gap / 2 * (60 / r), s1 = lerp(a0, a1, (k + 1) / n) - gap / 2 * (60 / r);
      if (s1 > s0) out.push(crescent(c[0], c[1], r, s0, s1, w));
    }
  }
  return out;
}
// 团花：一圈水滴形花瓣 + 花心
function petal(cx, cy, a, r0, r1, w) {
  const o = [];
  for (let i = 0; i <= 10; i++) { const u = i / 10, rr = lerp(r0, r1, u), hw = w * Math.sin(Math.PI * Math.pow(u, 0.8)); o.push([cx + Math.cos(a) * rr - Math.sin(a) * hw, cy + Math.sin(a) * rr + Math.cos(a) * hw]); }
  for (let i = 9; i >= 1; i--) { const u = i / 10, rr = lerp(r0, r1, u), hw = w * Math.sin(Math.PI * Math.pow(u, 0.8)); o.push([cx + Math.cos(a) * rr + Math.sin(a) * hw, cy + Math.sin(a) * rr - Math.cos(a) * hw]); }
  return o;
}
function flower({ c, r, n = 8, rot = 0, thin = 0.32, heart = 0.2 }) {
  const out = [circle(c[0], c[1], r * heart, 14)];
  for (let i = 0; i < n; i++) out.push(petal(c[0], c[1], rot + (i / n) * TAU, r * (heart + 0.14), r * 0.92, r * thin * Math.PI / n * 1.6));
  return out;
}
const MOTIF = { net, scale, dots, curls };

// 一道刻工：{ kind, region?, avoid?, margin?, ...参数 }。在 regions（部件轮廓、区轮廓）里筛
function cutHoles(cut, regions) {
  const R = cut.region ? [cut.region, ...regions] : regions, m = cut.margin ?? 4;
  let raw;
  if (cut.kind === 'holes') raw = cut.list;
  else if (cut.kind === 'pearls') raw = pearls(cut.path, cut);
  else if (cut.kind === 'dashes') raw = dashes(cut.path, cut);
  else if (cut.kind === 'arcs') raw = arcs(cut);
  else if (cut.kind === 'flower') raw = flower(cut);
  else raw = MOTIF[cut.kind](R[0], cut);
  return cut.free ? raw : keep(raw, R, m, cut.avoid);
}

// ---------- 整块搬动：把一个还没定稿的部件（含染色区、刻工、墨线、挂件）按点函数 f 变过去，尺寸乘 k ----------
export function mapPart(p, f, k = 1) {
  const P = a => a.map(f), out = { ...p };
  if (p.poly) out.poly = P(p.poly);
  if (p.pivot) out.pivot = f(p.pivot);
  if (p.rivetAt) out.rivetAt = f(p.rivetAt);
  if (p.holes0) out.holes0 = p.holes0.map(P);
  const cut = c => {
    const o = { ...c };
    if (c.region) o.region = P(c.region);
    if (c.avoid) o.avoid = c.avoid.map(P);
    if (c.path) o.path = P(c.path);
    if (c.c) o.c = f(c.c);
    if (c.list) o.list = c.list.map(P);
    if (c.radii) o.radii = c.radii.map(r => r * k);
    for (const key of ['r', 'size', 'cell', 'len', 'w']) if (c[key] !== undefined && typeof c[key] === 'number') o[key] = c[key] * k;
    if (c.gap !== undefined && (c.kind === 'pearls' || c.kind === 'dashes')) o.gap = c.gap * k;
    if (c.margin !== undefined) o.margin = c.margin * k;
    return o;
  };
  if (p.cuts) out.cuts = p.cuts.map(cut);
  if (p.zones) out.zones = p.zones.map(z => ({ ...z, poly: P(z.poly), cuts: z.cuts && z.cuts.map(cut) }));
  if (p.ink) out.ink = p.ink.map(i => ({ ...i, pts: P(i.pts), w: i.w * k, w1: i.w1 !== undefined ? i.w1 * k : undefined }));
  if (p.subs) out.subs = p.subs.map(q => mapPart(q, f, k));
  return out;
}

// ---------- 墨线：{ pts, w, w1?, taper?, closed?, color? }。开口线按笔画加宽成一块，闭合线用描边 ----------
function inkPath(k) {
  if (k.closed) return { stroke: addPoly(new Path2D(), S(k.pts, 3)), w: k.w, color: k.color };
  const pts = OPEN(k.pts, 2), w0 = k.w, w1 = k.w1 ?? k.w, tp = k.taper ?? 0;
  return { fill: addPoly(new Path2D(), strokeOutline(pts, u => lerp(w0, w1, u) * (1 - tp + tp * Math.sin(Math.PI * clamp(u * 0.9 + 0.05))))), color: k.color };
}

// ---------- 定稿：算孔、缓存路径。part = { poly, color, zones, cuts, ink, subs, ... } ----------
export function finalize(p) {
  p.zones = p.zones || [];
  p.holes = [...(p.holes0 || [])];
  for (const cut of p.cuts || []) p.holes.push(...cutHoles(cut, [p.poly]));
  for (const z of p.zones) {
    z.holes = (z.cuts || []).flatMap(cut => cutHoles(cut, [z.poly, p.poly]));
    p.holes.push(...z.holes);
  }
  p.extra = p.zones;                      // 老名字：R2 的画稿读 extra
  p.body = addPoly(new Path2D(), p.poly); for (const h of p.holes) addPoly(p.body, h);
  p.edge = addPoly(new Path2D(), p.poly);
  p.cutEdge = new Path2D(); for (const h of p.holes) addPoly(p.cutEdge, h);
  for (const z of p.zones) z.path = addPoly(new Path2D(), z.poly);
  p.inks = (p.ink || []).map(inkPath);
  const b = bbox([...p.poly, ...(p.ink || []).flatMap(k => k.pts)]); p.box = [b[0] - 12, b[1] - 12, b[2] + 12, b[3] + 12];
  for (const s of p.subs || []) finalize(s);
  return p;
}

// ---------- 画 ----------
let grain = null;
function grainPattern(g) {
  if (!grain) {
    const cv = new OffscreenCanvas(160, 160), x = cv.getContext('2d'), q = rng(77);
    x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 160);
    for (let i = 0; i < 900; i++) {
      const px = q() * 160, py = q() * 160, l = 4 + q() * 14, a = 0.4 + q() * 0.5;
      x.strokeStyle = `rgba(70,45,20,${0.04 + 0.07 * q()})`; x.lineWidth = 0.8 + q() * 1.2;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    grain = cv;
  }
  return g.createPattern(grain, 'repeat');
}
export function mixToward(hex, u) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, y = 0.3 * r + 0.59 * gg + 0.11 * b;
  return `rgb(${Math.round(y + (r - y) * u)},${Math.round(y + (gg - y) * u)},${Math.round(y + (b - y) * u)})`;
}
const INK = C.black;

// 一片皮先在一张草稿层上按 source-over 画好（底色 → 各区染色盖上去 → 墨线边 → 皮纹 → 外轮廓 → 刀口 → 墨线），
// 再整片 multiply 到透过率层上：同一片皮上的几种颜色是并排染的，不互相乘；两片皮叠在一起才相乘（光穿过两层皮）。
// 草稿层按目标画布的尺寸各留一张，不借更大的那张：同一时刻的帧不能因为先画过别的镜头（草稿层被撑大、换了绘制后端）而差几个像素
const SCR = new Map();
function scratch(w, h) {
  const k = w + 'x' + h;
  if (!SCR.has(k)) SCR.set(k, layer(w, h));
  return SCR.get(k).c;
}
export function drawPiece(g, p, tone, pat) {
  const m = g.getTransform(), [x0, y0, x1, y1] = p.box;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
    const X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f;
    bx0 = Math.min(bx0, X); by0 = Math.min(by0, Y); bx1 = Math.max(bx1, X); by1 = Math.max(by1, Y);
  }
  const CW = g.canvas.width, CH = g.canvas.height;
  bx0 = Math.max(0, Math.floor(bx0) - 2); by0 = Math.max(0, Math.floor(by0) - 2); bx1 = Math.min(CW, Math.ceil(bx1) + 2); by1 = Math.min(CH, Math.ceil(by1) + 2);
  if (bx1 > bx0 && by1 > by0) {
    const s = scratch(CW, CH);
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over'; s.clearRect(bx0, by0, bx1 - bx0, by1 - by0);
    s.setTransform(m); s.lineJoin = 'round'; s.lineCap = 'round';
    s.fillStyle = tone(p.color); s.fill(p.body, 'evenodd');
    if (p.zones.length) {
      s.save(); s.clip(p.body, 'evenodd');
      for (const z of p.zones) { s.fillStyle = tone(z.color); s.fill(z.path); }
      s.strokeStyle = INK;
      for (const z of p.zones) if (z.iw !== 0) { s.lineWidth = z.iw ?? 5; s.stroke(z.path); }
      s.restore();
    }
    s.save(); s.globalCompositeOperation = 'multiply'; s.fillStyle = pat; s.fill(p.body, 'evenodd'); s.restore();
    s.strokeStyle = INK; s.lineWidth = p.ow ?? 4.4; s.stroke(p.edge);
    s.strokeStyle = rgba(C.black, 0.55); s.lineWidth = 1.3; s.stroke(p.cutEdge);
    for (const k of p.inks) {
      if (k.fill) { s.fillStyle = k.color ? tone(k.color) : INK; s.fill(k.fill); }
      else { s.strokeStyle = k.color ? tone(k.color) : INK; s.lineWidth = k.w; s.stroke(k.stroke); }
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply';
    g.drawImage(s.canvas, bx0, by0, bx1 - bx0, by1 - by0, bx0, by0, bx1 - bx0, by1 - by0);
    g.restore();
  }
  for (const sub of p.subs || []) drawPiece(g, sub, tone, pat);
}
// 关节上的缀结：一枚透光的小皮钉，中间一个线结
export function rivet(g, at, tone, r = 9) {
  g.fillStyle = tone(C.hide); g.beginPath(); g.arc(at[0], at[1], r, 0, TAU); g.fill();
  g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(at[0], at[1], r * 0.28, 0, TAU); g.fill();
}

// 飘带：挂在头上，跟着 ribbon（身体的甩）和全片时间 t 摆。每帧现算，孔一起挖
export function drawRibbons(g, list, ribbon, t, tone) {
  for (const R of list) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16, sw = Math.sin(t * 1.6 + R.phase + u * 2.4) * 7 * u;
      pts.push([R.root[0] + R.drift * u + ribbon * 70 * u * u + sw, R.root[1] + R.len * u]);
    }
    const outline = strokeOutline(pts, u => lerp(R.w0, R.w1, u)), body = addPoly(new Path2D(), outline);
    for (let i = 2; i < 16; i += 2) addPoly(body, circle(pts[i][0], pts[i][1], lerp(R.w0, R.w1, i / 16) * 0.2, 10));
    g.fillStyle = tone(R.color); g.fill(body, 'evenodd');
    g.strokeStyle = INK; g.lineWidth = 3.6; g.stroke(addPoly(new Path2D(), outline));
    const tip = pts[16]; g.fillStyle = tone(R.tip || C.black);
    g.fill(addPoly(new Path2D(), [[tip[0] - R.w1 * 0.6, tip[1] - 4], [tip[0] + R.w1 * 0.6, tip[1] - 4], [tip[0], tip[1] + R.w1 * 1.4]]));
  }
}

// ---------- 表：一套部件 + 画序 + 头茬/影身的分组与外框 ----------
export function makeTable(role, parts, o = {}) {
  for (const p of Object.values(parts)) if (!p.body) finalize(p);
  const keys = Object.keys(parts), T = { role, parts, ribbons: o.ribbons || [], rivets: o.rivets ?? true };
  T.order = keys.slice().sort((a, b) => parts[a].order - parts[b].order);
  const depth = k => (parts[k].parent ? 1 + depth(parts[k].parent) : 0);
  T.solveOrder = keys.slice().sort((a, b) => depth(a) - depth(b));
  const inHead = k => (k === 'head' ? true : parts[k].parent ? inHead(parts[k].parent) : false);
  T.headSet = new Set(keys.filter(inHead));
  const box = (ks, more = []) => {
    const pts = [...more];
    const add = p => { pts.push(...p.poly); for (const s of p.subs || []) add(s); };
    for (const k of ks) add(parts[k]);
    const b = bbox(pts); return [b[0] - 16, b[1] - 16, b[2] + 16, b[3] + 16];
  };
  const rib = T.ribbons.flatMap(R => [[R.root[0] - R.w0, R.root[1]], [R.root[0] + R.drift + 70, R.root[1] + R.len + R.w1 * 1.5]]);
  T.headBox = box([...T.headSet], rib);
  T.bodyBox = box(keys.filter(k => !T.headSet.has(k)));
  return T;
}

export function solveTable(T, pose) {
  const root = TR(TR(I, pose.x, pose.y), 0, 0, pose.rot || 0, pose.s), M = {};
  if (pose.flip) root[0] *= -1, root[1] *= -1;
  for (const k of T.solveOrder) {
    const p = T.parts[k], parent = p.parent ? M[p.parent] : root, a = (pose.a && pose.a[k]) || 0;
    M[k] = mul(parent, TR(TR(TR(I, p.pivot[0], p.pivot[1]), 0, 0, a), -p.pivot[0], -p.pivot[1]));
  }
  return M;
}

// 画一整个影人进透过率层 g。only: null | 'head' | 'body'；ribbons: 要不要挂飘带；hook(g, k) 在某块皮画完之后加东西
export function drawTable(g, T, M, o = {}) {
  const { alpha = 1, color = 1, only = null, ribbon = 0, t = 0, ribbons = true, hook = null } = o;
  if (alpha <= 0) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  const pat = grainPattern(g), tone = color >= 1 ? x => x : x => mixToward(x, color);
  if (ribbons && only !== 'body' && T.ribbons.length) { g.save(); g.transform(...M.head); drawRibbons(g, T.ribbons, ribbon, t, tone); g.restore(); }
  for (const k of T.order) {
    if (only === 'head' && !T.headSet.has(k)) continue;
    if (only === 'body' && T.headSet.has(k)) continue;
    const p = T.parts[k];
    g.save(); g.transform(...M[k]);
    drawPiece(g, p, tone, pat);
    if (p.parent && T.rivets && p.rivet !== false) rivet(g, p.rivetAt || p.pivot, tone);
    if (hook) hook(g, k, tone);
    g.restore();
  }
  g.restore();
}
