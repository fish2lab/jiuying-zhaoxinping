// 影人：樊梨花（披甲女将）。第六轮「三请樊梨花」用，R4a 灯下唱影卷的那一个人也用她。
//
// 与 wusheng.js 同一套画法：部件表（每块皮的轮廓、关节、颜色、镂空）+ 关节角 → 每块皮的矩阵 → 画进透过率层。
// 不改 wusheng.js，这里自带一份部件表。区别：女将——红甲、绿战裙、凤翅帅盔、翎子，前手能举马鞭。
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
    ] },
  skirt: { parent: 'chest', pivot: [0, -520], color: C.green, order: 6, carve: [['wave', { seed: 62, size: 15, margin: 8 }]],
    poly: S([[-48, -524], [42, -524], [54, -440], [64, -330], [76, -232], [20, -216], [-34, -222], [-84, -234], [-68, -330], [-56, -440]]),
    extra: [{ color: C.red, poly: S([[-84, -234], [-34, -222], [20, -216], [76, -232], [72, -266], [18, -252], [-34, -258], [-80, -268]], 6), carve: [['dots', { seed: 65, size: 6, margin: 4 }]] }] },   // 甲片下摆
  head: { parent: 'chest', pivot: [-2, -744], color: C.black, order: 9, carve: [['dots', { seed: 63, size: 7, margin: 6 }]],
    // 凤翅帅盔：前檐压额，两翅往后上挑，盔顶一颗红缨
    poly: S([[-40, -848], [-36, -882], [-20, -908], [0, -920], [22, -916], [36, -902], [64, -934], [58, -906], [84, -896], [46, -874], [42, -840], [40, -800], [26, -778], [10, -788], [8, -826], [8, -848]]),
    extra: [{ color: C.yellow, poly: S([[-42, -852], [44, -864], [46, -846], [-42, -836]], 4) }, { color: C.red, poly: circle(0, -914, 18, 20) }] },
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

// 翎子：两根雉翎往脑后上挑，黑的杆、红的梢（帽翅已经挑起来了，翎子再往上出一截）
export const PLUME = [
  { pts: [[30, -912], [64, -1000], [98, -1080], [126, -1150]], w: [13, 5] },
  { pts: [[34, -908], [78, -978], [122, -1044], [158, -1100]], w: [11, 4] },
];
// 马鞭：一根短杆，梢上一条皮鞭。画在前手空间，从手心斜着往前上方甩出去
export const WHIP = { shaft: [[-54, -490], [-140, -570], [-238, -636]], lash: [[-238, -636], [-330, -690], [-420, -712]] };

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

// 举鞭亮相：前手举到头前上方，后手在腰侧，前腿迈出去
export const POSE_FAN = { chest: 0, head: 0, armFrontU: 2.15, armFrontF: 0.34, handFront: 0.12, armBackU: -0.30, armBackF: -0.34, handBack: 0, legFront: 0.14, legBack: -0.12, skirt: 0, plume: 0 };
// 站着唱（R4a 那个唱影卷的人）：两手在身前，头微低
export const POSE_SING = { chest: 0, head: 0.12, armFrontU: 0.62, armFrontF: 0.5, handFront: 0.2, armBackU: -0.34, armBackF: -0.2, handBack: 0, legFront: 0.08, legBack: -0.08, skirt: 0, plume: 0 };

// 画进透过率层 g（白底，multiply）。与 wusheng.drawPuppet 同法，只换了部件表
export function drawFan(g, M, o = {}) {
  const { alpha = 1, t = 0, plume = 0, whip = 1 } = o;
  if (alpha <= 0) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const k of ORDER) {
    const p = PARTS[k], m = M[k];
    if (k === 'plume') { drawPlume(g, m, plume, t); continue; }
    if (k === 'whip') { if (whip > 0) drawWhip(g, m, whip); continue; }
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
function drawPlume(g, m, k, t) {
  if (k <= 0) return;
  g.save(); g.transform(...m);
  g.globalAlpha *= k; g.globalCompositeOperation = 'multiply'; g.lineCap = 'round';
  for (const [i, f] of PLUME.entries()) {
    const sway = 14 * Math.sin(t * 1.6 + i * 1.7);       // 翎子跟着全片时间摆
    const pts = f.pts.map((p, j) => [p[0] + sway * (j / (f.pts.length - 1)) ** 2, p[1]]);
    g.fillStyle = C.black; g.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(f.w[0], f.w[1], u))));
    g.fillStyle = C.red; g.fill(addPoly(new Path2D(), strokeOutline(pts.slice(-2), u => lerp(f.w[1] * 1.6, f.w[1] * 0.7, u))));
  }
  g.restore();
}
function drawWhip(g, m, k) {
  g.save(); g.transform(...m); g.globalAlpha *= k; g.globalCompositeOperation = 'multiply'; g.lineCap = 'round';
  // 杆是漆红的（影人身上才有的颜色，马鞭是手里的道具），梢上一条黑皮鞭
  g.fillStyle = C.black; g.fill(addPoly(new Path2D(), strokeOutline(WHIP.lash, u => lerp(8, 3, u))));
  g.fillStyle = C.red; g.fill(addPoly(new Path2D(), strokeOutline(WHIP.shaft, u => lerp(15, 11, u))));
  g.fillStyle = C.yellow; g.beginPath(); g.arc(WHIP.shaft[0][0], WHIP.shaft[0][1], 11, 0, TAU); g.fill();   // 握柄
  g.strokeStyle = rgba(C.black, 0.8); g.lineWidth = 2.2; g.stroke(addPoly(new Path2D(), strokeOutline(WHIP.shaft, u => lerp(15, 11, u)), false));
  g.restore();
}
void dot;
