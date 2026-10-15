// 影人：一个东北影的武生，十一块皮，三根签。
//
// 部件表就是这个文件的全部数据。坐标是「站直时」的影人空间：脚底 y = 0，向上为负，面朝左（-x 是前）。
// 每块皮记轮廓、关节点（pivot）、父件、颜色和镂空纹样；画的时候每块皮绕自己的关节转，再乘父件的矩阵。
// 参照：望奎皮影宣传图里的武生（黑顶绒球、盔、箭袖、靴），比例和刀法以后对实物再量，这里先按东北影「大刀阔斧」的方向做。
import { TAU, clamp, lerp, hash } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { spline, addPoly, strokeOutline, circle, TR, I, mul, apply } from '../engine/paint.js';
import { fill, dot, cloudCurl, crescent } from './carve.js';

const S = (pts, step = 5) => spline(pts, step, true);

// 脸是刻空的（空脸），只留轮廓线、眉、眼几道皮。线是 [点列, 宽]。五分脸：全侧面，鼻梁和额头几乎一条直线。
const PROFILE = [[-36, -854], [-40, -836], [-44, -818], [-58, -790], [-47, -781], [-45, -773], [-38, -769], [-42, -763], [-37, -753], [-21, -743], [2, -741]];
const FACE = S([...PROFILE, [8, -770], [12, -810], [10, -854]], 4);
const FACE_LINES = [
  [PROFILE, 4.5],
  [[[-34, -815], [-20, -822], [-4, -820], [10, -829]], 7],            // 眉，往后上挑
  [[[-37, -804], [-25, -808], [-10, -806], [3, -800]], 3.5],           // 上眼线（丹凤眼，眼尾长）
  [[[-33, -801], [-21, -799], [-8, -800]], 2.4],                      // 下眼线
  [[[-41, -765], [-34, -765]], 2.4],                                  // 嘴缝
];

// 部件表。poly 外轮廓；extra 是同一块皮上染的第二种颜色（领、带、袖口、靴）；carve 是镂空纹样
export const PARTS = {
  chest: { parent: null, pivot: [0, -520], color: C.red, order: 5,
    poly: S([[-18, -746], [14, -746], [34, -728], [50, -692], [54, -630], [46, -560], [42, -520], [-48, -520], [-58, -570], [-72, -640], [-64, -700], [-40, -730]]),
    carve: [['cloud', { seed: 11, size: 19, margin: 9 }]],
    extra: [
      { color: C.black, poly: S([[-52, -716], [-22, -738], [16, -738], [44, -716], [54, -684], [32, -670], [12, -688], [-10, -672], [-34, -688], [-62, -674]]), carve: [['dots', { seed: 14, size: 7, margin: 4 }]] },   // 云肩
      { color: C.black, poly: [[-54, -544], [44, -544], [44, -516], [-50, -516]] },             // 腰带
      { color: C.yellow, poly: circle(-50, -530, 17, 20) },                                    // 带扣
    ] },
  skirt: { parent: 'chest', pivot: [0, -520], color: C.green, order: 6,
    poly: S([[-52, -524], [46, -524], [58, -440], [74, -330], [88, -232], [22, -216], [-40, -222], [-94, -234], [-76, -330], [-62, -440]]),
    carve: [['wave', { seed: 12, size: 17, margin: 8 }]],
    extra: [{ color: C.red, poly: S([[-94, -234], [-40, -222], [22, -216], [88, -232], [84, -266], [20, -252], [-40, -258], [-90, -268]], 6), carve: [['dots', { seed: 15, size: 6, margin: 4 }]] }] },
  head: { parent: 'chest', pivot: [-4, -742], color: C.black, order: 9,
    // 盔：前檐压额，盔顶高起，后面护耳垂到下颌
    poly: S([[-46, -852], [-42, -882], [-28, -908], [-6, -924], [18, -920], [32, -906], [70, -940], [64, -912], [90, -904], [48, -878], [46, -830], [44, -794], [30, -772], [14, -782], [10, -820], [10, -852]], 5),
    carve: [['dots', { seed: 13, size: 8, margin: 6 }]],
    extra: [{ color: C.red, poly: S([[-44, -856], [42, -868], [44, -852], [-44, -842]], 4) }, { color: C.yellow, poly: S([[34, -904], [70, -940], [64, -912], [90, -904], [48, -878], [40, -886]], 4) }] },
  armBackU: { parent: 'chest', pivot: [40, -700], color: C.red, order: 2, carve: [['dots', { seed: 21, size: 7, margin: 5 }]] },
  armBackF: { parent: 'armBackU', pivot: [46, -592], color: C.red, order: 1, carve: [['dots', { seed: 22, size: 7, margin: 5 }]] },
  handBack: { parent: 'armBackF', pivot: [50, -480], color: C.hide, order: 0 },
  legBack: { parent: 'skirt', pivot: [24, -244], color: C.yellow, order: 3,
    poly: S([[2, -262], [46, -262], [52, -200], [44, -96], [48, -60], [50, -4], [-42, -4], [-48, -22], [-30, -40], [-6, -56], [-4, -96], [-8, -200]]),
    carve: [['scale', { seed: 31, size: 11, margin: 6 }]] },
  legFront: { parent: 'skirt', pivot: [-24, -244], color: C.yellow, order: 4,
    poly: S([[-48, -262], [-4, -262], [0, -200], [-6, -96], [-2, -60], [0, -4], [-94, -4], [-100, -22], [-82, -40], [-56, -56], [-52, -96], [-56, -200]]),
    carve: [['scale', { seed: 32, size: 11, margin: 6 }]] },
  armFrontU: { parent: 'chest', pivot: [-46, -700], color: C.red, order: 10, carve: [['dots', { seed: 41, size: 7, margin: 5 }]] },
  armFrontF: { parent: 'armFrontU', pivot: [-54, -592], color: C.red, order: 11, carve: [['dots', { seed: 42, size: 7, margin: 5 }]] },
  handFront: { parent: 'armFrontF', pivot: [-58, -480], color: C.hide, order: 12 },
};
// 靴：黑靴、浅色厚底，两只脚都朝前（左）
for (const [k, dx] of [['legFront', 0], ['legBack', 50]]) PARTS[k].extra = [
  { color: C.black, poly: [[-58 + dx, -92], [-2 + dx, -92], [0 + dx, -22], [-96 + dx, -22], [-100 + dx, -30], [-80 + dx, -48], [-58 + dx, -60]] },
  { color: '#efe0c0', poly: [[0 + dx, -24], [0 + dx, -4], [-94 + dx, -4], [-100 + dx, -22]] },
];

// 手臂：上臂是箭袖，前臂到袖口外翻成喇叭（东北影武生的轮廓），手是一只伸出食指的拳
const limb = (a, b, w0, w1) => strokeOutline([a, [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)], b], u => lerp(w0, w1, u * u));
function hand(p, s) { const [x, y] = p; return S([[x - 13 * s, y - 2], [x + 13 * s, y - 4], [x + 16 * s, y + 16], [x + 7 * s, y + 30], [x - 6 * s, y + 32], [x - 26 * s, y + 46], [x - 29 * s, y + 40], [x - 15 * s, y + 25], [x - 16 * s, y + 10]], 3); }
for (const [side, dx] of [['Back', 1], ['Front', -1]]) {
  const U = PARTS['arm' + side + 'U'], F = PARTS['arm' + side + 'F'], Hd = PARTS['hand' + side];
  U.poly = S(limb([U.pivot[0], U.pivot[1] - 16], [F.pivot[0], F.pivot[1] + 4], 48, 40), 5);
  const e = [F.pivot[0], F.pivot[1] - 8], w = [Hd.pivot[0], Hd.pivot[1] + 8];
  F.poly = S(limb(e, w, 36, 74), 5);
  const c0 = [lerp(e[0], w[0], 0.72), lerp(e[1], w[1], 0.72)];
  F.extra = [{ color: C.green, poly: S(limb(c0, w, 56, 76), 4) }];
  Hd.poly = hand(Hd.pivot, -dx);
}

// 载入时把镂空刻好（固定种子）。extra 上的孔也要穿透底色，所以并进本块的孔里
for (const p of Object.values(PARTS)) {
  p.holes = (p.carve || []).flatMap(([kind, o]) => fill(p.poly, kind, o));
  for (const x of p.extra || []) { x.holes = (x.carve || []).flatMap(([kind, o]) => fill(x.poly, kind, o)); p.holes.push(...x.holes); }
}
PARTS.head.holes.push(crescent(0, -814, 40, -1.25, -0.25, 6));
export const POMPOM = { at: [-6, -950], r: 23, stem: [[-6, -922], [-6, -930]] };   // 黑顶绒球
export const RIBBON = { root: [40, -880], len: 270 };                             // 盔后飘带
export const RODS = { neck: [2, -740], handFront: [-60, -462], handBack: [48, -462] };  // 三根签的着力点（影人空间）

const ORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);

// 姿态 → 每块皮的矩阵。pose = { x, y, s, flip, a: { 部件名: 角度 } }，角度绕各自关节，正为顺时针
export function solve(pose) {
  const root = TR(TR(I, pose.x, pose.y), 0, 0, pose.rot || 0, pose.s), M = {};
  if (pose.flip) root[0] *= -1, root[1] *= -1;
  for (const k of ORDER.slice().sort((a, b) => depth(a) - depth(b))) {
    const p = PARTS[k], parent = p.parent ? M[p.parent] : root, a = (pose.a && pose.a[k]) || 0;
    M[k] = mul(parent, TR(TR(TR(I, p.pivot[0], p.pivot[1]), 0, 0, a), -p.pivot[0], -p.pivot[1]));
  }
  return M;
}
const depth = k => (PARTS[k].parent ? 1 + depth(PARTS[k].parent) : 0);
export const anchor = (M, part, p) => apply(M[part], p);
export const rodAnchors = M => ({ neck: anchor(M, 'chest', RODS.neck), handFront: anchor(M, 'handFront', RODS.handFront), handBack: anchor(M, 'handBack', RODS.handBack) });

// 欠驱动的摆：腿和飘带没有签，跟着身体的加速度晃。写成过去 1.2 秒加速度的阻尼加权和，只由 t 算出来，不存帧间状态。
export function lag(track, t, { f = 1.1, z = 0.28, gain = 1, span = 1.2, n = 30 } = {}) {
  const w = TAU * f, wd = w * Math.sqrt(1 - z * z), dt = span / n, h = 1 / 60;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const tau = (i + 0.5) * dt, tt = t - tau;
    const acc = (track(tt + h) - 2 * track(tt) + track(tt - h)) / (h * h);
    s += acc * Math.exp(-z * w * tau) * Math.sin(wd * tau) / wd * dt;
  }
  return -s * gain;
}

// 把影人画进透过率层 g（白底，multiply）。o.ink 是刻线和皮边的颜色深浅；o.alpha 整体出现程度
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

export function drawPuppet(g, M, o = {}) {
  const { alpha = 1, t = 0, ribbon = 0, color = 1, cup = false } = o;
  if (alpha <= 0) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  const pat = grainPattern(g);
  for (const k of ORDER) {
    const p = PARTS[k], m = M[k];
    g.save(); g.transform(...m);
    const body = addPoly(new Path2D(), p.poly); for (const h of p.holes) addPoly(body, h);
    const dye = color >= 1 ? p.color : mixToward(p.color, color);
    g.fillStyle = dye; g.fill(body, 'evenodd');
    if (p.extra) {
      g.save(); g.clip(body, 'evenodd');
      for (const x of p.extra) { g.fillStyle = color >= 1 ? x.color : mixToward(x.color, color); g.fill(addPoly(new Path2D(), x.poly)); }
      g.strokeStyle = rgba(C.black, 0.5); g.lineWidth = 1.6; for (const x of p.extra) g.stroke(addPoly(new Path2D(), x.poly));
      g.restore();
    }
    g.fillStyle = pat; g.fill(body, 'evenodd');
    // 皮边和孔边：刀口处皮略厚，颜色更深
    g.strokeStyle = rgba(C.black, 0.85); g.lineWidth = 3.2; g.stroke(addPoly(new Path2D(), p.poly));
    g.strokeStyle = rgba(C.black, 0.35); g.lineWidth = 1.6; for (const h of p.holes) g.stroke(addPoly(new Path2D(), h));
    if (k === 'head') drawFace(g);
    if (p.parent) { g.fillStyle = rgba(C.black, 0.9); g.beginPath(); g.arc(p.pivot[0], p.pivot[1], 6, 0, TAU); g.fill(); }   // 缀结的线结
    g.restore();
  }
  // 绒球和飘带挂在头上
  g.save(); g.transform(...M.head);
  g.fillStyle = C.black; g.beginPath(); g.arc(POMPOM.at[0], POMPOM.at[1], POMPOM.r, 0, TAU); g.fill();
  g.strokeStyle = C.black; g.lineWidth = 7; g.beginPath(); g.moveTo(...POMPOM.stem[0]); g.lineTo(...POMPOM.stem[1]); g.stroke();
  const rb = []; for (let i = 0; i <= 14; i++) { const u = i / 14; rb.push([RIBBON.root[0] + 30 * u + ribbon * 70 * u * u, RIBBON.root[1] + RIBBON.len * u]); }
  g.fillStyle = C.black; g.fill(addPoly(new Path2D(), strokeOutline(rb, u => 16 - 8 * u)));
  g.restore();
  // 道具：酒杯，攥在前手里（第尾段对饮用）
  if (cup) {
    g.save(); g.transform(...M.handFront);
    const [hx, hy] = PARTS.handFront.pivot, cp = [[hx - 30, hy + 6], [hx + 8, hy + 6], [hx + 2, hy + 34], [hx - 6, hy + 38], [hx - 6, hy + 48], [hx + 4, hy + 52], [hx - 26, hy + 52], [hx - 16, hy + 48], [hx - 16, hy + 38], [hx - 24, hy + 34]];
    const P = addPoly(new Path2D(), cp); addPoly(P, circle(hx - 11, hy + 20, 6, 12));
    g.fillStyle = C.yellow; g.fill(P, 'evenodd'); g.strokeStyle = C.black; g.lineWidth = 3; g.stroke(addPoly(new Path2D(), cp));
    g.restore();
  }
  g.restore();
}
function drawFace(g) {
  // 脸先在皮上挖空（盔已经画完，这里在盔下方补一张几乎透明的脸皮），再留轮廓线
  g.fillStyle = '#f6ead2'; g.fill(addPoly(new Path2D(), FACE));
  g.strokeStyle = C.black;
  for (const [pts, w] of FACE_LINES) { g.lineWidth = w; g.beginPath(); spline(pts, 3, false).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
  g.fillStyle = C.black; g.beginPath(); g.arc(-22, -803, 3.6, 0, TAU); g.fill();
}
function mixToward(hex, u) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, y = 0.3 * r + 0.59 * gg + 0.11 * b;
  return `rgb(${Math.round(y + (r - y) * u)},${Math.round(y + (gg - y) * u)},${Math.round(y + (b - y) * u)})`;
}
