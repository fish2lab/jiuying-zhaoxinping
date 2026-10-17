// 头茬：望奎影人的头，连帽一块皮，下面一截颈插进影身的领口里，演出中整颗换。
//
// 照实物定的几条（docs/下一轮重做.md 第 1 条、文化馆海报、头茬展板）：
//   生、旦是阳刻空脸：整张脸刻空，只留一道侧脸轮廓线和眉眼，投到布上脸就是灯光本身；通天鼻，额头到鼻尖几乎一条直线。
//   净、丑是阴刻实脸：脸留实、染色，眼、腮纹刻空透白；丑在眼鼻之间刻空一块「豆腐块」。
//   帽子占头茬的大半：额子、盔顶、团花、绒球、翎子，满是镂空。头茬约占全身高的四分之一。
// 坐标和影身一致：脚底 y = 0，面朝左（-x 是前），颈的接点在 NECK。
import { lerp } from '../engine/time.js';
import { C } from '../engine/tokens.js';
import { S, OPEN, disc, tube, oval, scaleAt, mapPart } from './kit.js';

export const NECK = [-2, -606];
const BRIM = -800;                       // 帽口（额头上沿）的高度（落头之前）
export const DROP = 22;

// ---------- 脸：侧脸前沿（额 → 鼻 → 唇 → 下巴），各角一条 ----------
const PROFILES = {
  sheng: [[-34, -797], [-40, -777], [-46, -757], [-52, -739], [-58, -723], [-67, -711], [-57, -705], [-52, -700], [-58, -694], [-52, -689], [-55, -684], [-48, -678], [-42, -668], [-30, -663], [-16, -667], [-8, -676]],
  dan: [[-31, -796], [-36, -777], [-41, -759], [-46, -741], [-51, -725], [-58, -714], [-50, -708], [-46, -703], [-51, -697], [-46, -692], [-48, -687], [-42, -681], [-37, -672], [-27, -667], [-15, -670], [-7, -679]],
  jing: [[-40, -800], [-50, -780], [-58, -759], [-64, -739], [-70, -723], [-80, -711], [-68, -703], [-62, -697], [-68, -691], [-60, -685], [-62, -679], [-54, -671], [-46, -661], [-30, -657], [-14, -663], [-4, -675]],
  chou: [[-34, -793], [-42, -774], [-50, -756], [-56, -742], [-70, -732], [-75, -717], [-61, -709], [-56, -701], [-62, -695], [-54, -689], [-56, -683], [-48, -677], [-40, -669], [-28, -665], [-14, -669], [-6, -679]],
};
const FACE_BACK = [[2, -700], [8, -730], [8, -766], [4, -792], [-10, -800]];
const NECK_TAB = [[-12, -650], [-16, -604], [16, -604], [20, -650], [22, -688]];
const faceRegion = role => S([...PROFILES[role], ...FACE_BACK], 3);
// 脸上的墨线（阳刻）：眉、眼、鼻翼、耳根；唇是一点红
const YANG_INK = {
  sheng: [
    { pts: [[-46, -767], [-33, -772], [-18, -771], [-4, -777], [8, -787]], w: 3, w1: 7, taper: 0.5 },
    { pts: [[-43, -752], [-31, -758], [-16, -758], [-1, -752], [8, -756]], w: 4.2, taper: 0.6 },
    { pts: [[-38, -748], [-25, -745], [-11, -748]], w: 2.4, taper: 0.5 },
    { pts: [[-58, -710], [-51, -715], [-49, -709]], w: 2.4 },
    { pts: [[-2, -694], [4, -716], [2, -732]], w: 2.6, taper: 0.6 },
  ],
  dan: [
    { pts: [[-41, -766], [-29, -771], [-15, -770], [-2, -775], [8, -784]], w: 2.4, w1: 4.4, taper: 0.5 },
    { pts: [[-39, -752], [-27, -757], [-13, -757], [1, -751], [9, -755]], w: 3.6, taper: 0.6 },
    { pts: [[-34, -748], [-22, -745], [-9, -748]], w: 2, taper: 0.5 },
    { pts: [[-0, -696], [5, -716], [3, -730]], w: 2.2, taper: 0.6 },
  ],
};
const YANG_DOT = { sheng: [[-27, -753, 3.6]], dan: [[-24, -752, 3.2]] };
const LIP = { sheng: [-53, -687, 4.2, 2.6], dan: [-47, -690, 4, 2.6] };

// ---------- 帽：一个参数化的盔顶 ----------
// w 帽向后伸多远，h 帽顶多高，lean 帽顶前后倒，flap 后脑护耳往下垂多少
function dome({ w = 96, h = 150, lean = 0, flap = 1 }) {
  const X = u => lerp(-44, w, u), P = (u, v) => [X(u) + lean * v * h, BRIM - h * v];
  return [
    P(0.02, 0.22), P(0.08, 0.52), P(0.19, 0.78), P(0.36, 0.95), P(0.54, 1), P(0.71, 0.95), P(0.85, 0.8), P(0.95, 0.56), P(1, 0.28), P(0.99, 0.02),
    [w * 0.92, BRIM + 40 * flap], [w * 0.72, BRIM + 78 * flap], [w * 0.42, -694], [24, -688],
  ];
}
// 盔顶上一条横带（v0..v1 之间）
const band = (spec, v0, v1) => {
  const { w = 96, h = 150, lean = 0 } = spec, X = u => lerp(-44, w, u), P = (u, v) => [X(u) + lean * v * h, BRIM - h * v];
  const top = [], bot = [];
  for (let i = 0; i <= 8; i++) { const u = lerp(0.02, 1, i / 8), sh = Math.sin(Math.PI * lerp(0.15, 0.95, i / 8)); top.push(P(u, v1 * (0.55 + 0.45 * sh))); bot.unshift(P(u, v0 * (0.5 + 0.5 * sh))); }
  return [...top, ...bot];
};
const rosette = (c, r, color, n = 8) => ({ color, poly: disc(c[0], c[1], r, 30), iw: 4, cuts: [{ kind: 'flower', c, r: r * 0.86, n, free: true }] });
const pompom = (c, r, color) => ({ poly: disc(c[0], c[1], r, 22), color, ow: 3.6, cuts: [{ kind: 'flower', c, r: r * 0.8, n: 6, thin: 0.22, free: true }] });
const lance = (root, tip, w0, color, bands = [C.green, C.red, C.yellow]) => {
  const poly = tube([root, [lerp(root[0], tip[0], 0.5) - 4, lerp(root[1], tip[1], 0.5)], tip], w0, 4);
  const zones = bands.map((col, i) => {
    const u0 = 0.12 + i * 0.22, u1 = u0 + 0.1;
    const a = [lerp(root[0], tip[0], u0), lerp(root[1], tip[1], u0)], b = [lerp(root[0], tip[0], u1), lerp(root[1], tip[1], u1)];
    return { color: col, poly: tube([a, b], w0 * 1.6, w0 * 1.4), iw: 3 };
  });
  return { poly, color, zones, ow: 3.8, cuts: [{ kind: 'pearls', path: [root, tip], gap: 15, r: 2.4, margin: 2 }] };
};
const leaf = (root, tip, w, color) => ({ poly: tube([root, [lerp(root[0], tip[0], 0.5) + 6, lerp(root[1], tip[1], 0.5)], tip], w, 2), color, ow: 3.4, cuts: [{ kind: 'dashes', path: [root, tip], gap: 9, len: w * 0.5, w: 2.4, margin: 2 }] });

// 帽子的种类。每种给出：盔顶参数、染色区、挂件。参数都是连续的，R5c 的一路头茬就是在这些参数之间滑。
//   o.k 是 0..1 的连续变量（一族里第几颗），默认 0.5
export function hatSpec(kind, o = {}) {
  const k = o.k ?? 0.5;
  if (kind === 'helmet') return { w: 112 + 16 * k, h: 120 + 18 * k, lean: 0.1 * (k - 0.5), flap: 1, lance: 1, spike: 1, pom: 2, roses: 3, wheel: 1, feathers: 2, colors: [C.red, C.green, C.yellow] };
  if (kind === 'phoenix') return { w: 92 + 10 * k, h: 138 + 18 * k, lean: -0.04, flap: 0.8, lance: 0, spike: 1, pom: 2, roses: 3, wheel: 0, feathers: 0, phoenix: 1, beads: 1, colors: [C.green, C.red, C.yellow] };
  if (kind === 'scarf') return { w: 104 + 14 * k, h: 92 + 30 * k, lean: 0.12, flap: 1.1, lance: 0, spike: 1, pom: 3, roses: 2, wheel: 0, feathers: 0, tails: 1, colors: [C.green, C.yellow, C.red] };
  if (kind === 'official') return { w: 84 + 10 * k, h: 110 + 20 * k, lean: 0, flap: 0.7, lance: 0, spike: 0, pom: 0, roses: 1, wheel: 0, feathers: 0, wings: 1, colors: [C.black, C.green, C.yellow] };
  if (kind === 'cap') return { w: 70 + 10 * k, h: 70 + 22 * k, lean: 0.05, flap: 0.4, lance: 0, spike: 0, pom: 1, roses: 1, wheel: 0, feathers: 0, colors: [C.black, C.red, C.yellow] };
  if (kind === 'crown') return { w: 96 + 12 * k, h: 160 + 26 * k, lean: -0.06, flap: 0.9, lance: 0, spike: 1, pom: 2, roses: 4, wheel: 1, feathers: 3, colors: [C.yellow, C.red, C.green] };
  throw new Error('hat ' + kind);
}

// ---------- 一颗头茬 ----------
// role：脸用哪一副（sheng / dan / jing / chou）；hat：帽子种类或 hatSpec 返回的对象
export function makeHead(role, hat, o = {}) {
  const H = typeof hat === 'string' ? hatSpec(hat, o) : hat, [c0, c1, c2] = H.colors;
  const prof = PROFILES[role], top = dome(H);
  const poly = S([...prof, ...NECK_TAB, ...top.slice().reverse()], 3);
  const face = faceRegion(role), yin = role === 'jing' || role === 'chou';
  const W = H.w, Ht = H.h, at = (u, v) => [lerp(-44, W, u) + H.lean * v * Ht, BRIM - Ht * v];
  // 团花：盔顶上排一排，大小随帽子
  const roses = [];
  for (let i = 0; i < H.roses; i++) {
    const u = lerp(0.2, 0.8, H.roses === 1 ? 0.5 : i / (H.roses - 1)), v = 0.5 + 0.18 * Math.sin(i * 2.1 + 1);
    roses.push(rosette(at(u, v), 16 + 5 * ((i + 1) % 2), [c2, c1, c0 === C.red ? C.yellow : C.red][i % 3], 8 + 2 * (i % 2)));
  }
  const avoid = [face, ...roses.map(r => r.poly)];
  const zones = [
    { color: C.hide, poly: S([[-10, -676], [-14, -604], [18, -604], [22, -690], [6, -700]], 3), iw: 3 },                    // 颈
    { color: c0, poly: S(band(H, 0.2, 0.86), 4), cuts: [{ kind: c0 === C.black ? 'curls' : 'dots', size: c0 === C.black ? 10 : 5.6, gap: 2.2, seed: 3, margin: 5, avoid }] },   // 盔顶
    { color: c1, poly: S(band(H, 0.0, 0.2), 4), iw: 4.4, cuts: [{ kind: 'pearls', path: [at(0.04, 0.1), at(0.5, 0.11), at(0.97, 0.1)], gap: 11, r: 2.8, margin: 3, avoid }] },  // 额子
    { color: c1, poly: S([[W * 0.95, BRIM - 10], [W * 1.0, BRIM + 20], [W * 0.92, BRIM + 40 * H.flap], [W * 0.72, BRIM + 78 * H.flap], [W * 0.42, -696], [22, -690], [10, -712], [12, -760], [W * 0.5, BRIM - 4]], 4),
      cuts: [{ kind: 'net', cell: 9.5, r: 2.9, margin: 5, avoid }] },                                                              // 护耳：一片网
  ];
  zones.push(...roses);
  const subs = [];
  if (H.spike) subs.push({ poly: S([[-38, -798], [-62, -838], [-80, -872], [-50, -848], [-32, -824], [-20, -808]], 3), color: C.black, ow: 3 });  // 额前的黑尖
  if (H.pom) {
    const P = [[-70, -842, 12, C.green], [-66, -814, 10, C.red], [-58, -872, 9, C.yellow]];
    for (let i = 0; i < H.pom; i++) { const [x, y, r, col] = P[i]; subs.push({ ...pompom([x, y], r, col), ink: [{ pts: [[x + r * 0.6, y], [-40, y + 8]], w: 3 }] }); }
  }
  if (H.lance) subs.push(lance(at(0.74, 0.86), [at(0.74, 0.86)[0] + 62, BRIM - Ht - 96], 24, C.yellow));
  for (let i = 0; i < H.feathers; i++) { const r = at(0.4 + i * 0.15, 0.98); subs.push(leaf(r, [r[0] - 14 + i * 16, r[1] - 46 - 8 * (i % 2)], 16, [C.red, C.green, C.yellow][i % 3])); }
  if (H.wheel) { const c = at(0.2, 0.86); subs.push({ poly: disc(c[0], c[1], 17, 26), color: C.green, ow: 3.4, cuts: [{ kind: 'flower', c, r: 15, n: 8, thin: 0.16, heart: 0.26, free: true }] }); }
  if (H.wings) for (const s of [1, 0.6]) { const r = at(0.8, 0.5), tip = [r[0] + 96 * s, r[1] - 26 - 60 * (1 - s)]; subs.push({ poly: S(oval((r[0] + tip[0]) / 2, (r[1] + tip[1]) / 2, Math.abs(tip[0] - r[0]) / 2 + 12, 15, Math.atan2(tip[1] - r[1], tip[0] - r[0])), 3), color: C.black, cuts: [{ kind: 'curls', size: 7, seed: 9, margin: 4 }] }); }
  if (H.phoenix) {
    // 凤冠上三只挑起的凤头：每只一片小皮，弯颈、尖喙朝前，冠羽刻成一串点
    for (let i = 0; i < 3; i++) {
      const b = at(0.22 + i * 0.26, 0.92), s = 1 - i * 0.12, hx = b[0] - 30 * s, hy = b[1] - 46 * s;
      subs.push({ poly: S([[b[0] - 6, b[1] + 6], [b[0] + 12, b[1] - 10], [b[0] + 6, b[1] - 32 * s], [hx + 18 * s, hy - 6], [hx + 4, hy - 12], [hx - 14 * s, hy - 2], [hx - 2, hy + 4], [hx + 12 * s, hy + 6], [b[0] - 8, b[1] - 20 * s]], 3),
        color: [C.red, C.yellow, C.green][i], ow: 3.4, cuts: [{ kind: 'pearls', path: [[b[0] + 2, b[1] - 4], [hx + 8, hy + 2]], gap: 8, r: 2, margin: 2 }] });
    }
  }
  if (H.tails) for (const i of [0, 1]) { const r = at(0.96, 0.16); subs.push({ poly: tube([[r[0] - 6 + 10 * i, r[1]], [r[0] + 10 + 14 * i, r[1] + 90], [r[0] + 4 + 18 * i, r[1] + 190]], 22, 14), color: [C.red, C.green][i], cuts: [{ kind: 'dashes', path: [[r[0] + 10 * i, r[1] + 12], [r[0] + 6 + 18 * i, r[1] + 184]], gap: 12, len: 9, w: 3, margin: 3 }] }); }
  if (H.beads) for (const [x0, y0, n] of [[-44, -800, 7], [W * 0.9, BRIM + 10, 8]]) for (let i = 0; i < n; i++) subs.push({ poly: disc(x0 - 2 * i * (x0 < 0 ? 1 : -0.5), y0 + 13 * i + 8, 4.4, 12), color: C.yellow, ow: 2 });

  subs.push(...(o.more || []));
  const ink = [], cuts = [];
  if (!yin) {
    // 阳刻：整张脸刻空，留轮廓线与眉眼
    cuts.push({ kind: 'holes', list: [scaleAt(face, 0.94, [-24, -734])], free: true });
    ink.push({ pts: prof, w: 4.6 }, { pts: [[-36, -799], [-14, -802], [6, -796]], w: 4 });
    ink.push(...YANG_INK[role]);
    for (const [x, y, r] of YANG_DOT[role]) ink.push({ pts: [[x - r * 0.5, y], [x + r * 0.5, y]], w: r * 2 });
    const [lx, ly, rx, ry] = LIP[role]; ink.push({ pts: [[lx - rx, ly], [lx + rx, ly]], w: ry * 2, color: C.red });
  } else if (role === 'jing') {
    // 阴刻实脸：整张红脸，黑眉压眼、眼睛刻空、腮上两道刻空的卷纹，额上一道刻空的「通天」纹
    zones.push({ color: C.red, poly: face, iw: 4,
      cuts: [{ kind: 'holes', free: true, list: [
        S([[-56, -750], [-40, -760], [-22, -758], [-10, -748], [-26, -742], [-44, -742]], 3),          // 大眼
        ...[[-18, -716, 16], [-30, -700, 10]].map(([x, y, r]) => tube(OPEN([[x - r, y], [x, y - r * 0.8], [x + r, y], [x, y + r * 0.6]]), 4.2, 2)),
        tube([[-44, -792], [-30, -782], [-16, -776], [0, -778]], 5, 2),
      ] }] });
    ink.push({ pts: prof, w: 5 }, { pts: [[-62, -768], [-44, -776], [-24, -774], [-6, -782], [8, -794]], w: 8, w1: 12, taper: 0.3 }, { pts: [[-58, -686], [-44, -684], [-34, -688]], w: 3 });
  } else {
    // 丑：阴刻，脸留实；眼鼻之间刻空一块豆腐块，墨线的小眼睛就画在白块上
    zones.push({ color: C.hide, poly: face, iw: 4, cuts: [{ kind: 'holes', free: true, list: [S([[-58, -760], [-24, -762], [-20, -720], [-60, -718]], 2)] }] });
    ink.push({ pts: prof, w: 4.6 }, { pts: [[-52, -748], [-40, -752], [-28, -748]], w: 3.4, taper: 0.5 }, { pts: [[-44, -742], [-40, -742]], w: 5 },
      { pts: [[-36, -770], [-22, -778], [-8, -774]], w: 5, taper: 0.4 }, { pts: [[-54, -684], [-42, -680]], w: 3 });
    ink.push({ pts: [[-30, -700], [-22, -700]], w: 8, color: C.red });
  }
  // 整颗头往下落一截，颈子短一点，下巴压近领口（照实物）；接点 NECK 不动
  const head = mapPart({ poly, zones, cuts, ink, subs }, ([x, y]) => [x, y + DROP]);
  return { parent: 'chest', pivot: NECK.slice(), color: C.yellow, order: 9, ...head, rivet: false, hat: H };
}

// 净的满髯：挂在上唇，盖住嘴和下巴到胸前，刻成一缕缕
export function beard() {
  const list = [];
  for (let i = 0; i < 7; i++) { const x = -60 + i * 10; list.push(tube([[x, -676], [x + 2, -620 + (i % 2) * 12], [x + 6, -560 + (i % 3) * 10]], 4.4, 1.6)); }
  return { poly: S([[-74, -690], [-52, -684], [-26, -686], [-6, -676], [4, -620], [-2, -548], [-24, -520], [-52, -536], [-72, -590], [-78, -650]], 4), color: C.black, holes0: list };
}
export const PROFILE = PROFILES;
export const FACE_REGION = faceRegion;
// 飘带：挂在盔后
export const RIBBONS = (w = 100) => [
  { root: [w * 0.86, -742], len: 210, w0: 18, w1: 12, drift: 18, phase: 0, color: C.red, tip: C.yellow },
  { root: [w * 0.74, -728], len: 176, w0: 15, w1: 10, drift: 34, phase: 1.3, color: C.green, tip: C.red },
];
