// 七 · 箱（R5）用的四类角：生（武生）、旦（凤冠立凤、冠垂两串珠、长裙落地、水袖下垂）、
// 净（红脸黑眉、眼睛刻空、满髯刻发丝、腰系玉带）、丑（眼鼻之间刻空一块豆腐块透光、小毡帽、头大身矮）。
//
// 与 wusheng.js 同一套画法：部件表（每块皮的轮廓、关节、颜色、镂空）+ 关节角 → 每块皮的矩阵 → 画进透过率层。
// 不改 wusheng.js。生 的那份部件表从 wusheng 的 PARTS 克隆（几何、刀口完全一样）；旦净丑 在克隆件上
// 换头茬、脸谱、配色、衣形和镂空。wusheng 的 solve/drawPuppet 读它自己模块里的 PARTS，换不了表，
// 所以这里另有一份按表取表的 solve/draw；生 整身仍可直接用 wusheng 的那两个函数。
//
// 另外给「箱」这一轮提供两样东西：按表摆位的 solve（solveT/placePose，画只有头茬或只有影身的一层），
// 以及一整批参数化的头（R5c 的「一路刀法」）。
import { TAU, lerp, hash } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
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
function bboxOf(parts, keys, orn, more = []) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const add = poly => { for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } };
  for (const k of keys) { const p = parts[k]; add(p.poly); for (const e of p.extra || []) add(e.poly); }
  if (orn) {
    const P = orn.pom;
    if (P) add([[P.at[0] - P.r, P.at[1] - P.r], [P.at[0] + P.r, P.at[1] + P.r]]);
    if (orn.ribbon) { const R = orn.ribbon; add([[R.root[0] - 26, R.root[1] - 26], [R.root[0] + 130, R.root[1] + R.len + 26]]); }
  }
  add(more);
  const px = 16;
  return [x0 - px, y0 - px, x1 + px, y1 + px];
}
function makeTable(role, parts, o = {}) {
  const T = { role, parts, orn: o.orn || null, beads: o.beads || null };
  const keys = Object.keys(parts);
  T.order = keys.slice().sort((a, b) => parts[a].order - parts[b].order);
  const depth = k => (parts[k].parent ? 1 + depth(parts[k].parent) : 0);
  T.solveOrder = T.order.slice().sort((a, b) => depth(a) - depth(b));
  const inHead = k => (k === 'head' ? true : parts[k].parent ? inHead(parts[k].parent) : false);
  T.headSet = new Set(keys.filter(inHead));
  for (const k of keys) {
    const p = parts[k];
    p.holes = [...(p.holes0 || []), ...(p.carve || []).flatMap(([kind, oo]) => fill(p.poly, kind, oo))];
    for (const x of p.extra || []) { x.holes = (x.carve || []).flatMap(([kind, oo]) => fill(x.poly, kind, oo)); p.holes.push(...x.holes); }
  }
  for (const h of o.headHoles || []) parts.head.holes.push(h);
  // 脸谱上刻空的地方（净的眼、丑的豆腐块）不并进头茬的孔：它们在脸那块皮上，不在头茬轮廓里，
  // 并进去反而会被 evenodd 当成实心补上。这些孔只由 drawFace 在脸皮上刻。
  T.headBox = bboxOf(parts, [...T.headSet], T.orn, (T.beads || []).flat().map(([x, y]) => [x, y]));
  T.bodyBox = bboxOf(parts, keys.filter(k => !T.headSet.has(k)), null);
  return T;
}

// ---------- 脸：每类角一副面相。都在头茬的局部坐标里（面向 -x） ----------
// 一副脸 = 底色 base + 压色块 patches（multiply）+ 刻空透光处 holes（真镂空）+ 墨线 lines + 眼
const HUB0 = [-4, -742];
const SHENG_PROFILE = [[-36, -854], [-40, -836], [-44, -818], [-58, -790], [-47, -781], [-45, -773], [-38, -769], [-42, -763], [-37, -753], [-21, -743], [2, -741]];
const SHENG_FACE = S([...SHENG_PROFILE, [8, -770], [12, -810], [10, -854]], 4);
const SHENG_LINES = [
  [SHENG_PROFILE, 4.5],
  [[[-34, -815], [-20, -822], [-4, -820], [10, -829]], 7],
  [[[-37, -804], [-25, -808], [-10, -806], [3, -800]], 3.5],
  [[[-33, -801], [-21, -799], [-8, -800]], 2.4],
  [[[-41, -765], [-34, -765]], 2.4],
];
// 旦：脸窄、鼻梁平、下巴尖，细眉长眼，红唇
const DAN_PROFILE = [[-32, -852], [-35, -834], [-38, -816], [-48, -794], [-41, -786], [-39, -776], [-33, -772], [-36, -765], [-31, -756], [-16, -746], [2, -744]];
const DAN_FACE = S([...DAN_PROFILE, [8, -770], [10, -810], [8, -852]], 4);
const DAN_LINES = [
  [DAN_PROFILE, 3.6],
  [[[-30, -818], [-17, -824], [-2, -823], [12, -830]], 3.2],
  [[[-33, -805], [-21, -809], [-6, -807], [8, -801]], 3.0],
  [[[-29, -802], [-18, -800], [-5, -801]], 2.0],
];
// 净：面阔、下巴方；整张红脸，黑眉压在眼上，眼睛刻空
const JING_PROFILE = [[-40, -856], [-46, -836], [-52, -816], [-68, -788], [-56, -778], [-54, -768], [-46, -762], [-50, -754], [-44, -744], [-24, -734], [6, -732]];
const JING_FACE = S([...JING_PROFILE, [12, -764], [16, -808], [14, -856]], 4);
const JING_BROW = S([[-52, -830], [-34, -842], [-14, -840], [8, -852], [6, -832], [-14, -824], [-34, -824], [-50, -818]], 4);   // 黑眉一块，压在眼上
const JING_LINES = [
  [JING_PROFILE, 4.5],
  [[[-52, -768], [-34, -762], [-18, -766]], 3],           // 嘴缝
  [[[8, -812], [10, -790], [6, -772]], 3],                // 腮上一道
];
const JING_EYE = S([[-50, -808], [-28, -818], [-8, -808], [-28, -796]], 3);   // 刻空的眼睛（真孔，透光）
// 丑：整张脸放大 1.45，眼鼻之间刻空一块豆腐块
const CHOU_FACE = scalePoly(SHENG_FACE, 1.45, HUB0);
const CHOU_LINES = [
  [scalePoly(SHENG_PROFILE, 1.45, HUB0), 5.2],                                   // 侧脸轮廓
  [scalePoly([[-41, -765], [-34, -765]], 1.45, HUB0), 3.2],                      // 嘴缝
];
const CHOU_BLOCK = S([[-60, -838], [-24, -838], [-24, -806], [-60, -806]], 3);   // 豆腐块：眼鼻之间刻空，透光
const FACES = {
  sheng: { base: '#f6ead2', poly: SHENG_FACE, lines: SHENG_LINES, eye: [-22, -803, 3.6] },
  dan: { base: '#f6ead2', poly: DAN_FACE, lines: DAN_LINES, eye: [-18, -804, 3.0], lip: [-30, -768] },
  jing: { base: C.red, poly: JING_FACE, lines: JING_LINES, patches: [[C.black, JING_BROW]], holes: [JING_EYE] },
  chou: { base: C.hide, poly: CHOU_FACE, lines: CHOU_LINES,
    holes: [CHOU_BLOCK], patches: [[C.red, circle(-88, -812, 9, 16)]] },
};
function drawFace(g, T) {
  const F = FACES[T.role];
  const body = addPoly(new Path2D(), F.poly);
  for (const h of F.holes || []) addPoly(body, h);
  g.fillStyle = F.base; g.fill(body, 'evenodd');
  for (const [col, pts] of F.patches || []) { g.fillStyle = col; g.fill(addPoly(new Path2D(), pts)); }
  const line = (pts, w) => { g.lineWidth = w; g.beginPath(); spline(pts, 3, false).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
  g.strokeStyle = C.black;
  for (const [pts, w] of F.lines) line(pts, w);
  for (const h of F.holes || []) { g.lineWidth = 2.4; g.stroke(addPoly(new Path2D(), h)); }   // 刻空的边（刀口）
  if (F.eye) { g.fillStyle = C.black; g.beginPath(); g.arc(F.eye[0], F.eye[1], F.eye[2], 0, TAU); g.fill(); }
  if (F.lip) { g.fillStyle = C.red; g.beginPath(); g.ellipse(F.lip[0], F.lip[1], 4.2, 2.6, -0.2, 0, TAU); g.fill(); }
}
// 珠串：凤冠两侧垂下的一串串小珠（source-over，压在皮上）
function drawBeads(g, T) {
  if (!T.beads) return;
  g.save(); g.globalCompositeOperation = 'source-over';
  for (const str of T.beads) for (const [x, y, r] of str) {
    g.fillStyle = C.yellow; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = rgba(C.black, 0.8); g.lineWidth = 1.1; g.stroke();
  }
  g.restore();
}
const beadString = (x0, y0, x1, y1, n, r = 3.6) => Array.from({ length: n }, (_, i) => [lerp(x0, x1, i / (n - 1)), lerp(y0, y1, i / (n - 1)), r]);
// 旦：冠下两串珠，一前一后
const DAN_BEADS = [beadString(-54, -846, -62, -790, 6, 3.4), beadString(52, -848, 62, -782, 7, 3.6)];

// ---------- 帽子：同一个后脑（护耳 / 旦的长发）接不同的帽顶 ----------
// 点列从额前起，翻过头顶到脑后，再接 NAPE（护耳）或 HAIR（旦的长发）往下到耳根，闭合时沿额线连回去
const NAPE = [[46, -830], [44, -794], [30, -772], [14, -782], [10, -820], [10, -850]];
const HAIR = [[52, -816], [60, -786], [56, -760], [36, -750], [20, -770], [12, -800], [10, -848]];
const HATS = {
  helmet: [[-46, -852], [-42, -882], [-28, -908], [-6, -924], [18, -920], [32, -906], [70, -940], [64, -912], [90, -904], [48, -878]],
  crown: [[-46, -852], [-50, -880], [-40, -902], [-30, -932], [-18, -912], [-2, -952], [12, -916], [26, -940], [34, -904], [50, -884], [50, -860]],
  scarf: [[-44, -852], [-46, -874], [-30, -890], [-4, -896], [24, -890], [40, -878], [64, -876], [84, -852], [72, -840], [50, -848]],
  official: [[-44, -852], [-42, -880], [-26, -900], [0, -906], [24, -900], [36, -888], [110, -902], [116, -888], [96, -874], [46, -868]],
  cap: [[-42, -852], [-38, -876], [-20, -892], [4, -898], [28, -890], [44, -872], [48, -852]],
};
const FOREH = -852;
// 帽顶的连续变形：ky 拔高，lean 向后倒（都相对额头 -852 算）
const hatTF = (pts, ky, lean) => pts.map(([x, y]) => { const up = FOREH - y; return [x + lean * up / 100, FOREH - up * ky]; });
const hatPoly = (kind, ky = 1, lean = 0, back = NAPE) => S([...hatTF(HATS[kind], ky, lean), ...back], 5);
const topOf = pts => pts.reduce((a, b) => (b[1] < a[1] ? b : a));
// 帽上的点缀（都在额头坐标里，随帽顶一起变形）
const ORN = {
  band: [[-46, -858], [50, -868], [50, -850], [-46, -842]],           // 冠口
  plume: [[34, -904], [70, -940], [64, -912], [90, -904], [48, -878], [40, -886]],  // 盔缨
  wings: [[44, -882], [104, -894], [110, -880], [46, -866]],           // 纱帽翅
  crest: [[-28, -936], [22, -946], [26, -930], [-30, -922]],           // 冠顶
  wrap: [[-46, -872], [46, -884], [48, -866], [-46, -854]],            // 巾的裹边
};
const CRESCENT = () => crescent(0, -814, 40, -1.25, -0.25, 6);           // 脑后那道弯月：这一家的刀口
// 凤：面向左，头带冠羽、身后拖尾、双足立在冠顶。在头茬坐标里（额线 y=-852 之上）
const PHOENIX = S([
  [-56, -984], [-50, -996], [-38, -1012], [-26, -1000], [-16, -992],
  [6, -1002], [34, -1012], [66, -1004], [94, -988], [86, -968],
  [52, -972], [24, -960], [6, -950], [-16, -948], [-36, -958], [-48, -974],
], 4);
// 旦 的凤冠轮廓（圆冠，冠顶留出立凤的位置）
const DAN_CROWN = [[-46, -852], [-50, -880], [-42, -908], [-26, -930], [-6, -944], [18, -942], [36, -926], [50, -902], [54, -874], [50, -846]];

// ---------- 四张表 ----------
// 生：wusheng 的几何原样克隆一份（只为了在同一套表驱动画法里用）
export const SHENG = makeTable('sheng', cloneParts(PARTS), { orn: { pom: { ...POMPOM, color: C.black }, ribbon: { ...RIBBON } }, headHoles: [CRESCENT()] });

// 旦：凤冠上立一只凤、冠下垂两串珠；绿袄红裙，裙长到脚面，袖口接一段长长的水袖
export const DAN = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.green; p.chest.extra[0].color = C.red;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.green;
  p.chest.carve = [['cloud', { seed: 64, size: 14, margin: 7 }]];                 // 卷草
  delete p.legFront; delete p.legBack;                                            // 长裙盖住，腿不刻
  p.skirt.color = C.red;
  p.skirt.poly = S([[-52, -524], [46, -524], [62, -420], [78, -260], [92, -70], [98, -12], [-104, -12], [-98, -70], [-82, -260], [-64, -420]]);
  p.skirt.carve = [['cloud', { seed: 65, size: 16, margin: 9 }]];                 // 牡丹卷草
  p.skirt.extra = [{ color: C.yellow, poly: S([[-104, -12], [98, -12], [92, -54], [-98, -54]], 6), carve: [['dots', { seed: 67, size: 6, margin: 4 }]] }];
  // 水袖：从袖口垂到膝下
  for (const [side, ord] of [['Front', 12.5], ['Back', 1.5]]) {
    const x = p['hand' + side].pivot[0];
    p['sleeve' + side] = { parent: 'arm' + side + 'F', pivot: [x, -486], color: C.cloth, order: ord,
      poly: S([[x - 26, -492], [x + 24, -492], [x + 30, -400], [x + 34, -286], [x + 8, -262], [x - 26, -278], [x - 32, -400]], 5),
      carve: [['wave', { seed: 68 + (ord | 0), size: 12, margin: 7 }]] };
  }
  // 凤冠：圆冠，冠顶立一只凤（凤是单独一块皮，免得被冠的轮廓裁掉）
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9,
    poly: S([...DAN_CROWN, ...HAIR], 5),
    carve: [['cloud', { seed: 63, size: 8, margin: 6 }]],
    extra: [
      { color: C.yellow, poly: S(ORN.band, 4) },                                   // 冠口一圈
      { color: C.yellow, poly: S(ORN.crest, 4) },                                  // 冠顶托
    ] };
  p.phoenix = { parent: 'head', pivot: [0, -944], color: C.red, order: 9.2, poly: PHOENIX,
    carve: [['dots', { seed: 71, size: 5, margin: 4 }]],
    extra: [{ color: C.yellow, poly: circle(-46, -990, 3.2, 12) }] };               // 凤眼
  return makeTable('dan', p, { headHoles: [CRESCENT()], beads: DAN_BEADS });
})();

// 净：红脸黑眉、眼刻空、满髯刻发丝、腰系玉带；黑身红裙，盔顶一颗红绒球
export const JING = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.black; p.skirt.color = C.red;
  p.chest.extra[0].color = C.red;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.black;
  p.legFront.color = C.black; p.legBack.color = C.black;
  p.chest.carve = [['scale', { seed: 61, size: 19, margin: 7 }]];                 // 夸张的鳞纹
  p.skirt.carve = [['wave', { seed: 62, size: 20, margin: 8 }]];
  // 玉带：一条青玉色的腰带，正中一块玉牌（都在胸这块皮里，不然会被裁掉）
  p.chest.extra[1] = { over: true, color: mixHex(C.green, C.bone, 0.34), poly: [[-56, -542], [46, -542], [46, -522], [-52, -522]] };
  p.chest.extra[2] = { over: true, color: mixHex(C.green, C.bone, 0.72), poly: circle(-4, -532, 13, 18) };
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9, poly: hatPoly('helmet'),
    carve: [['dots', { seed: 63, size: 10, margin: 6 }]], extra: [{ color: C.yellow, poly: S(ORN.band, 4) }, { color: C.red, poly: S(ORN.plume, 4) }] };
  // 满髯：从上唇挂下来盖住嘴和下巴，刻成一缕缕发丝
  const holes0 = [];
  for (let i = 0; i < 6; i++) { const x = -46 + i * 12; holes0.push(strokeOutline([[x, -752], [x + 2, -700 + (i % 2) * 16], [x + 6, -644 + (i % 3) * 12]], u => 3.4 * Math.sin(Math.PI * u) + 0.4)); }
  p.beard = { parent: 'head', pivot: [-30, -770], color: C.black, order: 9.5, holes0,
    poly: S([[-60, -776], [-36, -770], [-10, -772], [12, -764], [22, -700], [18, -630], [0, -590], [-26, -604], [-48, -650], [-60, -720]], 5) };
  return makeTable('jing', p, { orn: { pom: { at: [-6, -962], r: 26, stem: [[-6, -922], [-6, -936]], color: C.red } }, headHoles: [CRESCENT()] });
})();

// 丑：头大身矮；小毡帽，眼鼻之间一块豆腐块刻空透光
export const CHOU = (() => {
  const p = cloneParts(PARTS);
  p.chest.color = C.yellow; p.chest.extra[0].color = C.green;
  for (const k of ['armBackU', 'armBackF', 'armFrontU', 'armFrontF']) p[k].color = C.yellow;
  p.chest.carve = [['dots', { seed: 61, size: 6, margin: 5 }]];
  p.skirt.color = C.yellow;
  p.skirt.poly = S([[-52, -524], [46, -524], [58, -450], [66, -384], [-70, -384], [-62, -450]]);
  p.skirt.carve = [['dots', { seed: 62, size: 5, margin: 5 }]];
  p.skirt.extra = [{ color: C.red, poly: [[-80, -410], [80, -410], [80, -380], [-80, -380]] }];
  for (const [k, seed] of [['legFront', 31], ['legBack', 32]]) { p[k].color = C.black; p[k].poly = p[k].poly.map(([x, y]) => [x, y < -250 ? -396 : y]); p[k].carve = [['dots', { seed, size: 6, margin: 5 }]]; }
  p.head = { parent: 'chest', pivot: cp(HUB0), color: C.black, order: 9, poly: scalePoly(hatPoly('cap', 0.82, 0), 1.45, HUB0),
    carve: [['dots', { seed: 63, size: 6, margin: 6 }]], extra: [{ color: C.red, poly: scalePoly(S(ORN.band, 4), 1.45, HUB0) }] };
  return makeTable('chou', p, { headHoles: [CRESCENT()] });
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
  const { alpha = 1, ribbon = 0, color = 1, only = null, orn = {} } = o;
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
      // 压在别的皮上的东西（玉带这类）用 source-over 画，不然 multiply 叠在黑底上就没了
      for (const x of p.extra) {
        g.fillStyle = color >= 1 ? x.color : mixToward(x.color, color);
        if (x.over) { g.save(); g.globalCompositeOperation = 'source-over'; g.fill(addPoly(new Path2D(), x.poly)); g.restore(); }
        else g.fill(addPoly(new Path2D(), x.poly));
      }
      g.strokeStyle = rgba(C.black, 0.5); g.lineWidth = 1.6; for (const x of p.extra) g.stroke(addPoly(new Path2D(), x.poly));
      g.restore();
    }
    g.fillStyle = pat; g.fill(body, 'evenodd');
    g.strokeStyle = rgba(C.black, 0.85); g.lineWidth = 3.2; g.stroke(addPoly(new Path2D(), p.poly));
    g.strokeStyle = rgba(C.black, 0.35); g.lineWidth = 1.6; for (const h of p.holes) g.stroke(addPoly(new Path2D(), h));
    if (k === 'head') { drawFace(g, T); drawBeads(g, T); }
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

// ---------- R5c 的一路刀法：128 颗头 ----------
// 同一张脸（生 的脸、同一道眉眼的刀口）、同一道脑后弯月、同一路圆点镂空；只有头形和头饰是序号 i 的连续函数。
// 头饰五种轮着来（盔、冠、巾、纱帽、罗帽），每种占一段，段内也按参数连续变。不用 hash 抖动、不按 i 取离散色。
// 第 128 颗（i=127）就是生 本人那颗盔，接 R5d。
const FAM_HATS = ['helmet', 'crown', 'scarf', 'official', 'cap'];
const FAM_END = [25, 50, 76, 102, 127];      // 1..127 号的分段末（含）
const famCache = new Map();
function famBlock(i) {
  for (let b = 0; b < 5; b++) if (i < FAM_END[b]) return { kind: FAM_HATS[b], start: b ? FAM_END[b - 1] : 0, end: FAM_END[b] };
  return { kind: FAM_HATS[4], start: FAM_END[3], end: FAM_END[4] };
}
export function familyTable(i) {
  if (i >= 127) return SHENG;                                    // 第 128 颗：武生的盔
  if (!famCache.has(i)) {
    const { kind, start, end } = famBlock(i);
    const hu = (i - start) / (end - start);                      // 段内 0..1
    const gu = i / 126;                                          // 全局 0..1
    const ky = 0.80 + 0.40 * hu + 0.10 * gu;                     // 帽顶高度连续变
    const lean = (hu - 0.5) * 0.18 + (gu - 0.5) * 0.06;          // 帽顶前后倾连续变
    const p = cloneParts(PARTS), H = p.head;
    H.poly = hatPoly(kind, ky, lean);
    H.carve = [['dots', { seed: 13, size: 6.4 + 2.4 * gu, margin: 6 }]];      // 同一路圆点，大小连续变
    H.extra = [{ color: mixHex(C.red, C.yellow, 0.1 + 0.8 * hu), poly: S(hatTF(ORN.band, ky, lean), 4) }];
    if (kind === 'helmet') H.extra.push({ color: mixHex(C.red, C.yellow, gu), poly: S(hatTF(ORN.plume, ky, lean), 4) });
    if (kind === 'crown') H.extra.push({ color: mixHex(C.yellow, C.green, hu), poly: S(hatTF(ORN.crest, ky, lean), 4) });
    if (kind === 'official') H.extra.push({ color: mixHex(C.black, C.green, 0.35 + 0.5 * hu), poly: S(hatTF(ORN.wings, ky, lean), 4) });
    if (kind === 'scarf') H.extra.push({ color: mixHex(C.yellow, C.red, hu), poly: S(hatTF(ORN.wrap, ky, lean), 4) });
    const top = topOf(hatTF(HATS[kind], ky, lean));
    const orn = { pom: { at: [top[0], top[1] - 20], r: 14 + 8 * hu, stem: [[top[0], top[1] + 4], [top[0], top[1] - 4]], color: mixHex(C.black, C.red, hu) } };
    famCache.set(i, makeTable('sheng', p, { orn, headHoles: [CRESCENT()] }));
  }
  return famCache.get(i);
}
