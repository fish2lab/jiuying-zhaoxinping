// 七 · 箱（R5）用的四类角：生（武生）、旦（凤冠）、净（花脸、髯口）、丑（小人物）。
//
// 与 wusheng.js 同一套画法：部件表（每块皮的轮廓、关节、颜色、镂空）+ 关节角 → 每块皮的矩阵 → 画进透过率层。
// 不改 wusheng.js。生 的那份部件表从 wusheng 的 PARTS 克隆（几何、刀口完全一样）；旦净丑 在克隆件上
// 换头茬的外轮廓、配色和镂空。wusheng 的 solve/drawPuppet 读它自己模块里的 PARTS，换不了表，
// 所以这里另有一份按表取表的 solve/draw；生 整身仍可直接用 wusheng 的那两个函数。
//
// 另外给「箱」这一轮提供两样东西：按表摆位的 solve（solveT/placePose，画只有头茬或只有影身的一层），
// 以及一整批参数化的头（R5c 的「一路刀法」）。
import { TAU, lerp, hash } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { spline, addPoly, strokeOutline, circle, TR, I, mul } from '../engine/paint.js';
import { fill, crescent } from './carve.js';
import { PARTS, POMPOM, RIBBON } from './wusheng.js';

const S = (pts, step = 5) => spline(pts, step, true);
const scalePoly = (poly, k, o) => poly.map(([x, y]) => [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * k]);

// ---------- 部件表：克隆、整理、事先刻好镂空 ----------
const cp = p => [p[0], p[1]];
function cloneParts(src) {
  const out = {};
  for (const k in src) {
    const p = src[k], q = { ...p, pivot: cp(p.pivot) };
    delete q.holes;
    if (p.poly) q.poly = p.poly.map(cp);
    if (p.carve) q.carve = p.carve.map(([kind, o]) => [kind, { ...o }]);
    if (p.extra) q.extra = p.extra.map(x => ({ color: x.color, poly: x.poly.map(cp), carve: x.carve ? x.carve.map(([kind, o]) => [kind, { ...o }]) : undefined }));
    out[k] = q;
  }
  return out;
}
function bboxOf(parts, keys, orn) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const add = poly => { for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } };
  for (const k of keys) { const p = parts[k]; add(p.poly); for (const e of p.extra || []) add(e.poly); }
  if (orn) {
    const P = orn.pom;
    if (P) add([[P.at[0] - P.r, P.at[1] - P.r], [P.at[0] + P.r, P.at[1] + P.r]]);
    if (orn.ribbon) { const R = orn.ribbon; add([[R.root[0] - 26, R.root[1] - 26], [R.root[0] + 130, R.root[1] + R.len + 26]]); }
  }
  const px = 16;
  return [x0 - px, y0 - px, x1 + px, y1 + px];
}
function makeTable(role, parts, o = {}) {
  const T = { role, parts, orn: o.orn || null };
  const keys = Object.keys(parts);
  T.order = keys.slice().sort((a, b) => parts[a].order - parts[b].order);
  const depth = k => (parts[k].parent ? 1 + depth(parts[k].parent) : 0);
  T.solveOrder = T.order.slice().sort((a, b) => depth(a) - depth(b));
  const inHead = k => (k === 'head' ? true : parts[k].parent ? inHead(parts[k].parent) : false);
  T.headSet = new Set(keys.filter(inHead));
  for (const k of keys) {
    const p = parts[k];
    p.holes = (p.carve || []).flatMap(([kind, oo]) => fill(p.poly, kind, oo));
    for (const x of p.extra || []) { x.holes = (x.carve || []).flatMap(([kind, oo]) => fill(x.poly, kind, oo)); p.holes.push(...x.holes); }
  }
  for (const h of o.headHoles || []) parts.head.holes.push(h);
  T.headBox = bboxOf(parts, [...T.headSet], T.orn);
  T.bodyBox = bboxOf(parts, keys.filter(k => !T.headSet.has(k)), null);
  return T;
}

// ---------- 脸：每类角一副面相。都在头茬的局部坐标里（面向 -x） ----------
const SHENG_PROFILE = [[-36, -854], [-40, -836], [-44, -818], [-58, -790], [-47, -781], [-45, -773], [-38, -769], [-42, -763], [-37, -753], [-21, -743], [2, -741]];
const SHENG_FACE = S([...SHENG_PROFILE, [8, -770], [12, -810], [10, -854]], 4);
const SHENG_LINES = [
  [SHENG_PROFILE, 4.5],
  [[[-34, -815], [-20, -822], [-4, -820], [10, -829]], 7],
  [[[-37, -804], [-25, -808], [-10, -806], [3, -800]], 3.5],
  [[[-33, -801], [-21, -799], [-8, -800]], 2.4],
  [[[-41, -765], [-34, -765]], 2.4],
];
const DAN_FACE = S([[-34, -852], [-38, -834], [-42, -816], [-54, -792], [-45, -782], [-43, -774], [-36, -770], [-40, -762], [-35, -752], [-19, -742], [2, -740], [8, -768], [12, -808], [10, -852]], 4);
const DAN_LINES = [
  [[[-30, -812], [-17, -819], [-1, -817], [13, -827]], 6.5],
  [[[-34, -801], [-22, -805], [-7, -803], [6, -797]], 3.2],
  [[[-30, -798], [-18, -796], [-5, -797]], 2.2],
];
// 净：整张红脸，黑纹压上去。面阔、下巴方。
const JING_FACE = S([[-40, -856], [-48, -834], [-56, -810], [-70, -782], [-58, -770], [-56, -762], [-48, -756], [-52, -748], [-44, -740], [-24, -732], [6, -730], [12, -760], [16, -806], [14, -856]], 4);
const JING_PATCH = S([[-50, -838], [-28, -846], [-4, -840], [12, -852], [10, -804], [-2, -792], [-30, -802], [-52, -814]], 4);
const JING_LINES = [
  [JING_FACE, 3.2],
  [[[-44, -830], [-26, -840], [-6, -834], [12, -848]], 8],
  [[[-48, -814], [-32, -820], [-14, -814], [2, -806]], 4],
  [[[-42, -766], [-26, -762], [-8, -768]], 3],
];
const HUB0 = [-4, -742];
const CHOU_FACE = scalePoly(SHENG_FACE, 1.45, HUB0);
const CHOU_LINES = SHENG_LINES.map(([pts, w]) => [scalePoly(pts, 1.45, HUB0), w + 0.6]);
const CHOU_EYE = scalePoly([[-22, -803]], 1.45, HUB0)[0];
const FACES = {
  sheng: { base: '#f6ead2', poly: SHENG_FACE, lines: SHENG_LINES, eye: [-22, -803, 3.6] },
  dan: { base: '#f6ead2', poly: DAN_FACE, lines: DAN_LINES, eye: [-20, -800, 3.4], lip: [-36, -766] },
  jing: { base: C.red, poly: JING_FACE, lines: JING_LINES, eye: [-26, -802, 4.4], patches: [[C.black, JING_PATCH]] },
  chou: { base: '#f7ecd6', poly: CHOU_FACE, lines: CHOU_LINES, eye: [CHOU_EYE[0], CHOU_EYE[1], 5.2],
    patches: [[rgba('#fff8e8', 0.92), circle(-34, -812, 15, 18)], [C.red, circle(-66, -778, 9, 14)]] },
};
function drawFace(g, role) {
  const F = FACES[role];
  g.fillStyle = F.base; g.fill(addPoly(new Path2D(), F.poly));
  for (const [col, pts] of F.patches || []) { g.fillStyle = col; g.fill(addPoly(new Path2D(), pts)); }
  g.strokeStyle = C.black;
  for (const [pts, w] of F.lines) { g.lineWidth = w; g.beginPath(); spline(pts, 3, false).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
  if (F.eye) { g.fillStyle = C.black; g.beginPath(); g.arc(F.eye[0], F.eye[1], F.eye[2], 0, TAU); g.fill(); }
  if (F.lip) { g.fillStyle = C.red; g.beginPath(); g.ellipse(F.lip[0], F.lip[1], 4.2, 2.6, -0.2, 0, TAU); g.fill(); }
}

// ---------- 四张表 ----------
// 生：wusheng 的几何原样克隆一份（只为了在同一套表驱动画法里用）
export const SHENG = makeTable('sheng', cloneParts(PARTS), { orn: { pom: { ...POMPOM, color: C.black }, ribbon: { ...RIBBON } }, headHoles: [crescent(0, -814, 40, -1.25, -0.25, 6)] });

// 旦：凤冠、卷草纹、牡丹纹；绿身红裙
export const DAN = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.green; p.skirt.color = C.red;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.green;
  p.legFront.color = C.black; p.legBack.color = C.black;
  p.chest.carve = [['cloud', { seed: 64, size: 15, margin: 7 }]];                 // 卷草
  p.skirt.carve = [['wave', { seed: 65, size: 15, margin: 8 }]];                  // 水波
  p.skirt.extra = [{ color: C.yellow, poly: S([[-94, -234], [-40, -222], [22, -216], [88, -232], [84, -266], [20, -252], [-40, -258], [-90, -268]], 6), carve: [['dots', { seed: 67, size: 7, margin: 4 }]] }];  // 牡丹下摆
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9,
    // 凤冠：高冠、两翅往后上挑，冠口压额
    poly: S([[-40, -848], [-44, -888], [-30, -922], [-4, -942], [22, -938], [40, -922], [74, -950], [66, -914], [98, -902], [50, -874], [46, -838], [50, -796], [62, -770], [26, -764], [12, -782], [8, -820], [8, -848]], 5),
    carve: [['cloud', { seed: 63, size: 8, margin: 6 }]],
    extra: [
      { color: C.yellow, poly: S([[-40, -854], [48, -866], [50, -848], [-40, -838]], 4), carve: [['dots', { seed: 70, size: 5, margin: 3 }]] },   // 冠口一圈珠
      { color: C.red, poly: S([[36, -928], [74, -950], [66, -914], [98, -902], [50, -874], [40, -886]], 4) },                                     // 冠顶红缨
    ] };
  return makeTable('dan', p, {});
})();

// 净：花脸、髯口；黑身红裙，髯口挂在头茬下（头顶仍挂一颗红绒球）
export const JING = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.black; p.skirt.color = C.red;
  p.chest.extra[0].color = C.red; p.chest.extra[1].color = C.yellow;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.black;
  p.legFront.color = C.black; p.legBack.color = C.black;
  p.chest.carve = [['scale', { seed: 61, size: 19, margin: 7 }]];                 // 夸张的鳞纹
  p.skirt.carve = [['wave', { seed: 62, size: 20, margin: 8 }]];
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9,
    poly: S([[-52, -856], [-48, -894], [-32, -920], [-6, -936], [22, -932], [40, -918], [64, -950], [56, -914], [88, -906], [46, -876], [44, -840], [48, -796], [60, -770], [24, -762], [12, -780], [8, -820], [8, -856]], 5),
    carve: [['dots', { seed: 63, size: 10, margin: 6 }]],
    extra: [
      { color: C.yellow, poly: S([[-48, -858], [46, -870], [48, -850], [-48, -840]], 4) },
      { color: C.red, poly: S([[38, -922], [64, -950], [56, -914], [88, -906], [46, -876], [38, -890]], 4) },
    ] };
  p.beard = { parent: 'head', pivot: [2, -760], color: C.black, order: 8.5,
    poly: S([[-16, -786], [12, -780], [32, -726], [26, -662], [2, -636], [-24, -658], [-32, -718]], 5),
    carve: [['dots', { seed: 80, size: 7, margin: 5 }]] };
  return makeTable('jing', p, { orn: { pom: { at: [-6, -964], r: 26, stem: [[-6, -936], [-6, -946]], color: C.red } } });
})();

// 丑：个矮、头大、小圆帽；黄身黑袍
export const CHOU = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.yellow; p.skirt.color = C.black;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.yellow;
  p.legFront.color = C.black; p.legBack.color = C.black;
  p.chest.carve = [['dots', { seed: 61, size: 6, margin: 5 }]];
  p.skirt.carve = [['dots', { seed: 62, size: 5, margin: 5 }]];
  const hat = S([[-38, -846], [-36, -876], [-22, -898], [-2, -910], [16, -904], [32, -890], [46, -872], [42, -846], [38, -810], [28, -784], [14, -790], [10, -822], [10, -846]], 5);
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9,
    poly: scalePoly(hat, 1.45, HUB0), carve: [['dots', { seed: 63, size: 8, margin: 6 }]],
    extra: [{ color: C.yellow, poly: scalePoly(S([[-38, -850], [44, -862], [46, -844], [-38, -832]], 4), 1.45, HUB0) }] };
  return makeTable('chou', p, {});
})();

export const ROLES = { sheng: SHENG, dan: DAN, jing: JING, chou: CHOU };
export const ROLE_ORDER = ['sheng', 'dan', 'jing', 'chou'];

// ---------- 表驱动的求解与绘制（照 wusheng.solve / drawPuppet，换成按表取） ----------
export function solveT(T, pose) {
  const root = TR(TR(I, pose.x, pose.y), 0, 0, pose.rot || 0, pose.s), M = {};
  if (pose.flip) root[0] *= -1, root[1] *= -1;
  for (const k of T.solveOrder) {
    const p = T.parts[k], parent = p.parent ? M[p.parent] : root, a = (pose.a && pose.a[k]) || 0;
    M[k] = mul(parent, TR(TR(TR(I, p.pivot[0], p.pivot[1]), 0, 0, a), -p.pivot[0], -p.pivot[1]));
  }
  return M;
}
let grain = null;
function grainPattern(g) {
  if (!grain) {
    const cv = new OffscreenCanvas(160, 160), x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 160);
    for (let i = 0; i < 900; i++) {
      const px = hash(i, 5) * 160, py = hash(i, 6) * 160, l = 4 + hash(i, 7) * 14, a = 0.4 + hash(i, 8) * 0.5;
      x.strokeStyle = `rgba(70,45,20,${0.05 + 0.08 * hash(i, 9)})`; x.lineWidth = 0.8 + hash(i, 10) * 1.2;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    grain = cv;
  }
  return g.createPattern(grain, 'repeat');
}
function mixToward(hex, u) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, y = 0.3 * r + 0.59 * gg + 0.11 * b;
  return `rgb(${Math.round(y + (r - y) * u)},${Math.round(y + (gg - y) * u)},${Math.round(y + (b - y) * u)})`;
}
// only: null 全画 | 'head' 只画头茬 | 'body' 只画影身；orn: {pom, ribbon} 要不要挂饰
export function drawT(g, T, M, o = {}) {
  const { alpha = 1, t = 0, ribbon = 0, color = 1, only = null, orn = {} } = o;
  if (alpha <= 0) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  const pat = grainPattern(g);
  for (const k of T.order) {
    if (only === 'head' && !T.headSet.has(k)) continue;
    if (only === 'body' && T.headSet.has(k)) continue;
    const p = T.parts[k], m = M[k];
    g.save(); g.transform(...m);
    const body = addPoly(new Path2D(), p.poly); for (const h of p.holes) addPoly(body, h);
    g.fillStyle = color >= 1 ? p.color : mixToward(p.color, color); g.fill(body, 'evenodd');
    if (p.extra) {
      g.save(); g.clip(body, 'evenodd');
      for (const x of p.extra) { g.fillStyle = color >= 1 ? x.color : mixToward(x.color, color); g.fill(addPoly(new Path2D(), x.poly)); }
      g.strokeStyle = rgba(C.black, 0.5); g.lineWidth = 1.6; for (const x of p.extra) g.stroke(addPoly(new Path2D(), x.poly));
      g.restore();
    }
    g.fillStyle = pat; g.fill(body, 'evenodd');
    g.strokeStyle = rgba(C.black, 0.85); g.lineWidth = 3.2; g.stroke(addPoly(new Path2D(), p.poly));
    g.strokeStyle = rgba(C.black, 0.35); g.lineWidth = 1.6; for (const h of p.holes) g.stroke(addPoly(new Path2D(), h));
    if (k === 'head' && only !== 'body') drawFace(g, T.role);
    if (p.parent) { g.fillStyle = rgba(C.black, 0.9); g.beginPath(); g.arc(p.pivot[0], p.pivot[1], 6, 0, TAU); g.fill(); }
    g.restore();
  }
  if (only !== 'body' && T.orn) {
    g.save(); g.transform(...M.head);
    const P = T.orn.pom;
    if (P && orn.pom !== 0) {
      g.fillStyle = P.color || C.black; g.beginPath(); g.arc(P.at[0], P.at[1], P.r, 0, TAU); g.fill();
      g.strokeStyle = C.black; g.lineWidth = 7; g.beginPath(); g.moveTo(...P.stem[0]); g.lineTo(...P.stem[1]); g.stroke();
    }
    if (T.orn.ribbon && orn.ribbon) {
      const R = T.orn.ribbon, rb = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14; rb.push([R.root[0] + 30 * u + ribbon * 70 * u * u, R.root[1] + R.len * u]); }
      g.fillStyle = C.black; g.fill(addPoly(new Path2D(), strokeOutline(rb, u => 16 - 8 * u)));
    }
    g.restore();
  }
  g.restore();
}

// 让表空间里的点 p 落在屏幕坐标 q 上时的位姿（d = 0 时表空间与屏幕同尺度）
export function placePose(T, at, target, s = 1, a = {}) {
  return { x: target[0] - s * at[0], y: target[1] - s * at[1], s, a };
}
// 头的接点（脖子）在表空间的位置
export const neckOf = T => T.parts.head.pivot;
// 头茬贴片在屏幕上的宽高（按 s 缩放），排层时用来算间距
export const headSize = (T, s = 1) => [(T.headBox[2] - T.headBox[0]) * s, (T.headBox[3] - T.headBox[1]) * s];

// ---------- R5c 的一批头：同一套刀法，参数化地刻出几十个不同的头 ----------
const famCache = new Map();
export function familyTable(i) {
  const key = ((i % 40) + 40) % 40;
  if (!famCache.has(key)) {
    const p = cloneParts(PARTS);
    const H = p.head;
    H.poly = H.poly.map(([x, y]) => {
      if (y > -876) return [x, y];
      const a = (hash(key * 7 + Math.round(-y * 0.12), 11) - 0.5) * 34;
      const b = (hash(key * 13 + Math.round(-x * 0.12), 23) - 0.5) * 40;
      return [x + a, y + b];
    });
    const acc = [C.red, C.yellow, C.green][key % 3];
    H.extra = [
      { color: acc, poly: S([[-44, -856 - (key % 3) * 6], [42, -868], [44, -850], [-42, -840]], 4) },
      { color: [C.red, C.yellow][key % 2], poly: S([[34 + (key % 5) * 4, -904], [70 + (key % 4) * 6, -940 - (key % 5) * 8], [62, -912], [90, -904], [48, -878], [38, -886]], 4) },
    ];
    H.carve = [['dots', { seed: 13 + key, size: 6 + (key % 4) * 1.6, margin: 6 }]];
    famCache.set(key, makeTable('sheng', p, { orn: { pom: { ...POMPOM, color: C.black } }, headHoles: [crescent(0, -814, 40, -1.25, -0.25, 6)] }));
  }
  return famCache.get(key);
}
