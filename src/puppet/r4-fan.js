// 影人：樊梨花（披甲女将）。第六轮「三请樊梨花」用。
//
// 与 wusheng.js 同一套画法：部件表（每块皮的轮廓、关节、颜色、镂空）+ 关节角 → 每块皮的矩阵 → 画进透过率层。
// 不改 wusheng.js，这里自带一份部件表。区别：女将——红靠、尖角下甲、绿战裙、凤冠、两根长雉尾翎、耳挂，前手攥马鞭。
// 比例照东北影「大刀阔斧」的方向，脚底 y = 0，向上为负，面朝左（-x 是前）。
import { TAU, lerp } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { spline, addPoly, strokeOutline, circle, TR, I, mul, apply } from '../engine/paint.js';
import { fill, dot, crescent } from './carve.js';

const S = (pts, step = 5) => spline(pts, step, true);
const limb = (a, b, w0, w1) => strokeOutline([a, [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)], b], u => lerp(w0, w1, u * u));

// 脸：七分侧，女性。脸是刻空的，只留轮廓线和五官（凤眼、细眉、樱唇）。
const FACE = S([[-34, -852], [-38, -834], [-42, -816], [-54, -792], [-45, -782], [-43, -774], [-36, -770], [-40, -762], [-35, -752], [-19, -742], [2, -740], [8, -768], [12, -808], [10, -852]], 4);
const FACE_LINES = [
  [[[-30, -812], [-17, -819], [-1, -817], [13, -827]], 6.5],
  [[[-34, -801], [-22, -805], [-7, -803], [6, -797]], 3.2],
  [[[-30, -798], [-18, -796], [-5, -797]], 2.2],
];
const LIP = [-36, -766];

// 前手：举马鞭的手，五指着甲。s 是左右镜像（前手 s = -1）
function hand(p, s) { const [x, y] = p; return S([[x - 13 * s, y - 2], [x + 13 * s, y - 4], [x + 16 * s, y + 16], [x + 7 * s, y + 30], [x - 6 * s, y + 32], [x - 26 * s, y + 46], [x - 29 * s, y + 40], [x - 15 * s, y + 25], [x - 16 * s, y + 10]], 3); }

// 部件表。poly 外轮廓；extra 是同块皮上染的第二种颜色；carve 是镂空；order 从小到大就是从前到后
export const PARTS = {
  handBack: { parent: 'armBackF', pivot: [52, -490], color: C.hide, order: 0 },
  armBackF: { parent: 'armBackU', pivot: [48, -602], color: C.red, order: 1, carve: [['dots', { seed: 72, size: 6, margin: 5 }]] },
  armBackU: { parent: 'chest', pivot: [40, -706], color: C.red, order: 2, carve: [['dots', { seed: 71, size: 6, margin: 5 }]] },
  legBack: { parent: 'skirt', pivot: [22, -240], color: C.green, order: 3, carve: [['scale', { seed: 91, size: 10, margin: 6 }]] },
  legFront: { parent: 'skirt', pivot: [-22, -240], color: C.green, order: 4, carve: [['scale', { seed: 92, size: 10, margin: 6 }]] },
  chest: { parent: null, pivot: [0, -520], color: C.red, order: 5, carve: [['dots', { seed: 61, size: 7, margin: 5 }]],
    poly: S([[-16, -748], [14, -748], [32, -722], [40, -680], [34, -600], [44, -548], [40, -520], [-40, -520], [-46, -560], [-40, -620], [-48, -680], [-34, -722]]),
    extra: [
      { color: C.black, poly: S([[-46, -716], [-18, -740], [16, -740], [42, -716], [48, -682], [26, -668], [10, -690], [-12, -672], [-32, -690], [-50, -678]]), carve: [['dots', { seed: 64, size: 6, margin: 4 }]] },   // 云肩
      { color: C.black, poly: [[-44, -548], [42, -548], [42, -518], [-44, -518]] },                        // 腰带
      { color: C.yellow, poly: circle(0, -532, 13, 18) },                                                  // 带扣
      { color: C.yellow, poly: circle(-4, -628, 24, 28), carve: [['dots', { seed: 67, size: 5, margin: 4 }]] },   // 护心镜
    ] },
  // 靠的下甲：鱼鳞刻的红甲叶，前后两片尖角垂到膝上，下面露出绿战裙。两块皮拼在一起不重叠（叠起来染色相乘会发黑）
  skirt: { parent: 'chest', pivot: [0, -520], color: C.green, order: 6, carve: [['wave', { seed: 62, size: 13, margin: 7 }]],
    poly: [[-62, -372], [-40, -312], [-16, -366], [0, -394], [14, -366], [36, -312], [60, -372], [64, -330], [76, -232], [20, -216], [-34, -222], [-84, -234], [-68, -330]] },
  armor: { parent: 'chest', pivot: [0, -520], color: C.red, order: 7, carve: [['scale', { seed: 68, size: 9, margin: 5 }]],
    poly: [[-48, -524], [42, -524], [54, -440], [60, -372], [36, -312], [14, -366], [0, -394], [-16, -366], [-40, -312], [-62, -372], [-56, -440]] },
  head: { parent: 'chest', pivot: [-2, -744], color: C.black, order: 9, carve: [['dots', { seed: 63, size: 6, margin: 6 }]],
    // 凤冠：前额一圈额子，冠顶三朵挑起的凤头，脑后压住发髻
    poly: S([[-44, -850], [-48, -872], [-64, -896], [-48, -896], [-46, -926], [-30, -910], [-20, -948], [-6, -914], [12, -930], [26, -906], [42, -890], [50, -862], [46, -830], [36, -800], [24, -782], [10, -788], [8, -826], [8, -848]], 3),
    extra: [
      { color: C.yellow, poly: S([[-46, -858], [-20, -868], [10, -872], [46, -870], [48, -852], [10, -852], [-20, -848], [-46, -840]], 4), carve: [['dots', { seed: 66, size: 4, margin: 3 }]] },   // 额子
      { color: C.red, poly: S([[-38, -904], [-22, -930], [-8, -906], [10, -918], [24, -900], [8, -884], [-24, -884]], 4) },                                                                       // 冠顶的红绒
    ] },
  armFrontU: { parent: 'chest', pivot: [-42, -706], color: C.red, order: 10, carve: [['dots', { seed: 75, size: 6, margin: 5 }]] },
  armFrontF: { parent: 'armFrontU', pivot: [-50, -602], color: C.red, order: 11, carve: [['dots', { seed: 76, size: 6, margin: 5 }]] },
  handFront: { parent: 'armFrontF', pivot: [-54, -490], color: C.hide, order: 12 },
  plume: { parent: 'head', pivot: [30, -900], color: C.black, order: 13 },   // 翎子
  whip: { parent: 'handFront', pivot: [-54, -490], color: C.black, order: 20 }, // 马鞭，攥在前手里
};
// 腿（战裙下一双快靴，腿本身在膝上露出一截）
PARTS.legFront.poly = S([[-44, -268], [-4, -268], [0, -200], [-6, -96], [-2, -60], [0, -4], [-94, -4], [-100, -22], [-82, -40], [-56, -56], [-52, -96], [-56, -200]]);
PARTS.legBack.poly = S([[2, -268], [44, -268], [50, -200], [44, -96], [48, -60], [50, -4], [-42, -4], [-48, -22], [-30, -40], [-6, -56], [-4, -96], [-8, -200]]);
// 甲片下摆与靴
PARTS.legFront.extra = [
  { color: C.black, poly: [[-58, -92], [-2, -92], [0, -22], [-96, -22], [-100, -30], [-80, -48], [-58, -60]] },
  { color: C.bone, poly: [[0, -24], [0, -4], [-94, -4], [-100, -22]] },
];
PARTS.legBack.extra = [
  { color: C.black, poly: [[-6, -92], [52, -92], [54, -22], [-44, -22], [-48, -30], [-28, -48], [-6, -60]] },
  { color: C.bone, poly: [[54, -24], [54, -4], [-42, -4], [-48, -22]] },
];
// 手臂
PARTS.armBackU.poly = S(limb([40, -722], [48, -598], 36, 30), 5);
PARTS.armBackF.poly = S(limb([48, -610], [52, -494], 28, 50), 5);
PARTS.armBackF.extra = [{ color: C.green, poly: S(limb([46, -548], [52, -498], 42, 52), 4) }];
PARTS.handBack.poly = hand([52, -490], 1);
PARTS.armFrontU.poly = S(limb([-42, -722], [-50, -598], 36, 30), 5);
PARTS.armFrontF.poly = S(limb([-50, -610], [-54, -494], 28, 50), 5);
PARTS.armFrontF.extra = [{ color: C.green, poly: S(limb([-48, -548], [-54, -498], 42, 52), 4) }];
PARTS.handFront.poly = hand([-54, -490], -1);

// 雉尾翎：两根长翎从冠顶起，先往上挑，再往脑后弯下去（女将的翎子比武生的长）。头部空间，-x 是前
export const PLUME = [
  { pts: [[14, -926], [6, -1010], [28, -1108], [92, -1176], [184, -1196], [272, -1160], [338, -1092], [374, -1010]], w: [11, 3] },
  { pts: [[26, -910], [30, -992], [66, -1078], [136, -1130], [222, -1136], [294, -1092], [338, -1030]], w: [10, 3] },
];
// 冠两侧垂下的珠串（耳挂）
const EARPIECE = [[44, -846], [50, -810], [52, -772]];
// 马鞭：一根短杆，杆上缀几簇穗子。画在前手空间：手垂着时杆朝下，举手亮相时杆朝上
export const WHIP = { shaft: [[-58, -468], [-62, -360], [-68, -246]], tassels: [0.32, 0.5, 0.68, 0.86, 1] };
// 三根签在影人身上的着力点：颈下一根，两只手各一根
export const RODS_FAN = { neck: ['chest', [2, -738]], handFront: ['handFront', [-58, -466]], handBack: ['handBack', [52, -466]] };

const ORDER = Object.entries(PARTS).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);
const depth = k => (PARTS[k].parent ? 1 + depth(PARTS[k].parent) : 0);

// 镂空在部件表填完（含手臂 poly）之后才算（固定种子）；extra 上的孔也要穿透底色，并进本块的孔里
for (const p of Object.values(PARTS)) {
  p.holes = (p.carve || []).flatMap(([kind, o]) => fill(p.poly, kind, o));
  for (const x of p.extra || []) { x.holes = (x.carve || []).flatMap(([kind, o]) => fill(x.poly, kind, o)); p.holes.push(...x.holes); }
}
PARTS.head.holes.push(crescent(0, -808, 38, -1.28, -0.22, 5));

// 姿态 → 每块皮的矩阵。pose = { x, y, s, a: { 部件名: 角度 } }，角度绕各自关节，正为顺时针
export function solveFan(pose) {
  const root = TR(TR(I, pose.x, pose.y), 0, 0, pose.rot || 0, pose.s), M = {};
  for (const k of ORDER.slice().sort((a, b) => depth(a) - depth(b))) {
    const p = PARTS[k], parent = p.parent ? M[p.parent] : root, a = (pose.a && pose.a[k]) || 0;
    M[k] = mul(parent, TR(TR(TR(I, p.pivot[0], p.pivot[1]), 0, 0, a), -p.pivot[0], -p.pivot[1]));
  }
  return M;
}
export const anchorFan = (M, part, p) => apply(M[part], p);
export const rodsFan = M => Object.fromEntries(Object.entries(RODS_FAN).map(([k, [part, p]]) => [k, apply(M[part], p)]));

// 举鞭亮相：前手举到头前上方，后手在腰侧，前腿迈出去
export const POSE_FAN = { chest: 0, head: 0, armFrontU: 2.15, armFrontF: 0.34, handFront: 0.12, armBackU: -0.30, armBackF: -0.34, handBack: 0, legFront: 0.14, legBack: -0.12, skirt: 0, plume: 0 };

// 画进透过率层 g（白底，multiply）。与 wusheng.drawPuppet 同法，只换了部件表
export function drawFan(g, M, o = {}) {
  const { alpha = 1, t = 0, plume = 0, whip = 1, swing = 0 } = o;
  if (alpha <= 0) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const k of ORDER) {
    const p = PARTS[k], m = M[k];
    if (k === 'plume') { drawPlume(g, m, plume, t, swing); continue; }
    if (k === 'whip') { if (whip > 0) drawWhip(g, m, whip, swing); continue; }
    g.save(); g.transform(...m);
    const body = addPoly(new Path2D(), p.poly); for (const h of p.holes) addPoly(body, h);
    g.fillStyle = p.color; g.fill(body, 'evenodd');
    if (p.extra) {
      g.save(); g.clip(body, 'evenodd');
      for (const x of p.extra) { g.fillStyle = x.color; g.fill(addPoly(new Path2D(), x.poly)); }
      g.strokeStyle = rgba(C.black, 0.5); g.lineWidth = 1.6; for (const x of p.extra) g.stroke(addPoly(new Path2D(), x.poly));
      g.restore();
    }
    g.strokeStyle = rgba(C.black, 0.85); g.lineWidth = 3.2; g.stroke(addPoly(new Path2D(), p.poly));
    g.strokeStyle = rgba(C.black, 0.35); g.lineWidth = 1.6; for (const h of p.holes) g.stroke(addPoly(new Path2D(), h));
    if (k === 'head') drawFace(g);
    if (p.parent) { g.fillStyle = rgba(C.black, 0.9); g.beginPath(); g.arc(p.pivot[0], p.pivot[1], 6, 0, TAU); g.fill(); }
    g.restore();
  }
  g.restore();
}
function drawFace(g) {
  g.fillStyle = '#f6ead2'; g.fill(addPoly(new Path2D(), FACE));
  g.strokeStyle = C.black;
  for (const [pts, w] of FACE_LINES) { g.lineWidth = w; g.beginPath(); spline(pts, 3, false).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
  g.fillStyle = C.black; g.beginPath(); g.arc(-20, -800, 3.4, 0, TAU); g.fill();
  g.fillStyle = C.red; g.beginPath(); g.ellipse(LIP[0], LIP[1], 4.2, 2.6, -0.2, 0, TAU); g.fill();
}
// 一根翎：按弧长切成小段，皮色段和黑段相间，就是雉翎上的一道道横斑
function drawPlume(g, m, k, t, sw) {
  if (k <= 0) return;
  g.save(); g.transform(...m);
  g.globalAlpha *= k; g.globalCompositeOperation = 'multiply'; g.lineCap = 'round';
  for (const [i, f] of PLUME.entries()) {
    const sway = 18 * Math.sin(t * 1.5 + i * 1.7) + sw * (i ? 70 : 90);     // 翎梢跟着全片时间颤，甩鞭时往后甩
    const raw = f.pts.map((p, j) => { const q = (j / (f.pts.length - 1)) ** 2; return [p[0] + sway * q * 0.4, p[1] + sway * q]; });
    const pts = spline(raw, 6, false), n = pts.length, band = 4;
    for (let a = 0; a < n - 1; a += band) {
      const seg = pts.slice(a, Math.min(n, a + band + 1)), u0 = a / (n - 1), u1 = Math.min(1, (a + band) / (n - 1));
      g.fillStyle = (a / band) % 2 ? C.black : C.hide;
      g.fill(addPoly(new Path2D(), strokeOutline(seg, u => lerp(f.w[0], f.w[1], lerp(u0, u1, u)) * (1 + 0.5 * Math.sin(Math.PI * lerp(u0, u1, u))))));
    }
  }
  // 耳挂：一串小珠
  g.fillStyle = C.red;
  spline(EARPIECE, 9, false).forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4.2, 0, TAU); g.fill(); });
  g.fillStyle = C.yellow; g.beginPath(); g.arc(52, -766, 8, 0, TAU); g.fill();
  g.restore();
}
// 马鞭：红杆，杆上一簇簇穗子往后飘（sw 是挥动的快慢，穗子甩得越开）
function drawWhip(g, m, k, sw) {
  g.save(); g.transform(...m); g.globalAlpha *= k; g.globalCompositeOperation = 'multiply'; g.lineCap = 'round';
  const sh = WHIP.shaft, outline = strokeOutline(sh, u => lerp(13, 8, u));
  g.fillStyle = C.red; g.fill(addPoly(new Path2D(), outline));
  g.strokeStyle = rgba(C.black, 0.8); g.lineWidth = 2; g.stroke(addPoly(new Path2D(), outline));
  const a = sh[0], b = sh[2], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  for (const [i, u] of WHIP.tassels.entries()) {
    const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), len = 46 + 10 * (i % 2), bend = 0.5 + sw * 0.9;
    // 穗子往杆的背后（影人身后那一侧）飘，挥得越快飘得越开
    const nx = uy, ny = -ux, tip = [x - ux * len * 0.45 + nx * len * bend, y - uy * len * 0.45 + ny * len * bend];
    const pts = [[x, y], [lerp(x, tip[0], 0.5) - ux * 8, lerp(y, tip[1], 0.5) - uy * 8], tip];
    g.fillStyle = i % 2 ? C.yellow : C.green; g.fill(addPoly(new Path2D(), strokeOutline(pts, v => lerp(7, 14, v))));
    g.fillStyle = C.black; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
  }
  g.restore();
}
void dot;
