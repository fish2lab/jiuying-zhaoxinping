// 影人：望奎的武生，十一块皮，三根签。照望奎县文化馆海报上的薛丁山刻（高 55 公分、宽 15 公分）。
//
// 部件表就是这个文件的全部数据。坐标是「站直时」的影人空间：脚底 y = 0，向上为负，面朝左（-x 是前）。
// 每块皮记轮廓、关节点（pivot）、父件、底色、染色区（zones）、刻工（cuts）和墨线（ink）；
// 画的时候每块皮绕自己的关节转，再乘父件的矩阵。画法和纹样在 kit.js，头茬在 heads.js。
//
// 照实物量的比例：头茬（盔顶到下颌）约占全高四分之一，颈插进领口；身子窄，腰在全高六成处；
// 两条裤腿从腰往下一路张开，一条往前、一条往后，脚只露一点靴尖；袖子到腕口张成喇叭。
// 满身是刻：靠上一片鳞，袖口和裤脚一片网，裤腿上一圈圈同心弧，护心镜是一朵团花。
import { TAU, lerp } from '../engine/time.js';
import { C } from '../engine/tokens.js';
import { spline, strokeOutline, apply } from '../engine/paint.js';
import { S, disc, makeTable, solveTable, drawTable, finalize } from './kit.js';
import { makeHead, RIBBONS, PROFILE, FACE_REGION, DROP } from './heads.js';

// ---------- 影身 ----------
export const WAIST = -400, SHOULDER = -585, ELBOW = -455, WRIST = -330;

// 裤腿：sgn = -1 往前张（前腿），+1 往后张（后腿）；x0 是腿根的中线
function leg(x0, sgn, seed) {
  const xo0 = x0 + sgn * 24, xi0 = x0 - sgn * 18, xo1 = x0 + sgn * 126, xi1 = x0 - sgn * 12, toe = sgn < 0 ? x0 - 66 : x0 + 30;
  const poly = S([[xo0, WAIST - 12], [xi0, WAIST - 12], [xi0 - sgn * 2, -300], [lerp(xi0, xi1, 0.6), -150], [xi1, -44], [lerp(xi1, xo1, 0.5), -40], [xo1, -46], [xo1 - sgn * 10, -110], [x0 + sgn * 84, -230], [xo0 + sgn * 12, -330]], 4);
  const ringC = [x0 + sgn * 46, -150], hemBand = [[xo1 + sgn * 16, -40], [xo1 - sgn * 2, -96], [xi1 + sgn * 6, -92], [xi1 - sgn * 4, -36]];
  return {
    parent: 'skirt', pivot: [x0, WAIST + 6], color: C.yellow, order: sgn < 0 ? 4 : 3, poly,
    zones: [
      { color: C.red, poly: S([[x0 - 40, -300], [x0 + 40, -300], [ringC[0] + 70, -222], [ringC[0] - 70, -222]], 4), cuts: [{ kind: 'net', cell: 9, r: 2.8, margin: 4 }] },
      // 一大圈同心圆纹：红、绿、黄一层套一层，每一圈中间刻一道断开的弧槽
      { color: C.red, poly: disc(ringC[0], ringC[1], 58, 40), iw: 4 },
      { color: C.green, poly: disc(ringC[0], ringC[1], 44, 36), iw: 4 },
      { color: C.yellow, poly: disc(ringC[0], ringC[1], 30, 30), iw: 4 },
      { color: C.red, poly: disc(ringC[0], ringC[1], 16, 24), iw: 4, cuts: [{ kind: 'flower', c: ringC, r: 13, n: 6, free: true }] },
      { color: C.green, poly: S(hemBand, 3), cuts: [{ kind: 'net', cell: 8.6, r: 2.6, margin: 4 }] },
    ],
    cuts: [
      { kind: 'arcs', c: ringC, radii: [51, 37], seg: 0.34, gap: 0.2, w: 4.2, free: true },
      { kind: 'dashes', path: [[xo1 + sgn * 4, -40], [xi1, -38]], gap: 10, len: 8, w: 3, margin: 2 },
    ],
    // 靴：一片黑皮压在裤脚下，只露靴尖
    subs: [{ color: C.black, ow: 3, poly: S([[toe + 44, -48], [toe + 42, -4], [toe - 52, -2], [toe - 68, -12], [toe - 40, -30], [toe - 30, -48]], 3), cuts: [{ kind: 'pearls', path: [[toe - 46, -12], [toe + 30, -12]], gap: 13, r: 2.4, margin: 2 }] }],
  };
}

// 喇叭袖：从肘到腕口张开，sgn = -1 前臂往前张，+1 往后；袖上三道同心弧，袖口一片网、一排齿
function sleeve(ex, sgn, seed, color = C.red) {
  const wx = ex - 4 * (sgn < 0 ? 1 : -1), out = wx + sgn * 62, inn = wx - sgn * 34;
  const poly = S([[ex - 15, ELBOW - 8], [ex + 15, ELBOW - 8], [ex + sgn * 20 + 4, ELBOW + 40], [out, WRIST - 2], [out - sgn * 6, WRIST + 10], [wx, WRIST + 14], [inn, WRIST + 6], [inn + sgn * 6, WRIST - 20], [ex - sgn * 16, ELBOW + 50]], 4);
  const cuff = S([[out + sgn * 2, WRIST - 32], [out - sgn * 4, WRIST + 10], [wx, WRIST + 14], [inn, WRIST + 6], [inn + sgn * 4, WRIST - 26]], 3);
  return {
    color, poly,
    zones: [
      { color: C.yellow, poly: S([[ex - 14, ELBOW + 20], [ex + 14, ELBOW + 20], [out - sgn * 6, WRIST - 34], [inn + sgn * 2, WRIST - 30]], 3), iw: 4.4 },
      { color: C.green, poly: cuff, cuts: [{ kind: 'net', cell: 8.6, r: 2.6, margin: 3 }] },
    ],
    cuts: [
      { kind: 'arcs', c: [ex, ELBOW], radii: [70, 92], a0: Math.PI * 0.3, a1: Math.PI * 0.75, seg: 0.24, gap: 0.24, w: 4.4, margin: 3 },
      { kind: 'dashes', path: [[out - sgn * 4, WRIST + 8], [inn + sgn * 2, WRIST + 4]], gap: 9, len: 7, w: 2.6, margin: 2 },
    ],
  };
}
// 手：一只伸出食指的拳，本色皮
function hand(p, s) { const [x, y] = p; return S([[x - 12 * s, y - 4], [x + 12 * s, y - 6], [x + 15 * s, y + 13], [x + 6 * s, y + 26], [x - 5 * s, y + 28], [x - 24 * s, y + 40], [x - 27 * s, y + 35], [x - 14 * s, y + 22], [x - 15 * s, y + 9]], 3); }
const upper = (sx, ex, color, seed) => ({
  color, poly: S(strokeOutline([[sx, SHOULDER - 16], [lerp(sx, ex, 0.5), lerp(SHOULDER, ELBOW, 0.5)], [ex, ELBOW + 8]], u => lerp(44, 34, u)), 4),
  zones: [{ color: C.yellow, poly: S(strokeOutline([[sx, SHOULDER - 22], [sx, SHOULDER + 10]], 50), 3), iw: 4 }],
  cuts: [{ kind: 'pearls', path: [[sx, SHOULDER + 24], [ex, ELBOW - 14]], gap: 14, r: 3.2, margin: 3 }],
});

// 影身（十块皮，不含头茬）。c 换配色：robe 上身、apron 甲裙、arm 上臂、cuff 袖、legs 裤腿；别的角在这个基础上改
export function buildBody(c = {}) {
  const { robe = C.red, apron = C.yellow, arm = C.red, cuff = C.red, legs = C.yellow } = c;
  const body = {
  chest: { parent: null, pivot: [0, WAIST], color: robe, order: 5,
    poly: S([[-22, -616], [18, -616], [40, -602], [52, -572], [50, -520], [46, -460], [44, WAIST - 4], [-50, WAIST - 4], [-58, -446], [-64, -500], [-60, -560], [-46, -600]], 4),
    zones: [
      // 云肩：黑皮上一排卷云
      { color: C.black, poly: S([[-56, -594], [-24, -612], [18, -612], [46, -598], [54, -566], [32, -548], [12, -566], [-10, -548], [-34, -566], [-62, -554]], 4), cuts: [{ kind: 'curls', size: 8, seed: 14, margin: 4 }] },
      // 背后一条绿甲片，满是网
      { color: C.green, poly: S([[24, -548], [50, -548], [46, -440], [22, -440]], 3), cuts: [{ kind: 'net', cell: 8.4, r: 2.6, margin: 3 }] },
      // 护心镜：一朵团花
      { color: C.yellow, poly: disc(-20, -492, 30, 36), iw: 4.4, cuts: [{ kind: 'flower', c: [-20, -492], r: 26, n: 10, free: true }] },
      // 腰带：黑带一排圆珠，前面一颗带扣
      { color: C.black, poly: [[-62, -432], [50, -432], [48, WAIST - 4], [-52, WAIST - 4]], iw: 0, cuts: [{ kind: 'pearls', path: [[-40, -418], [40, -418]], gap: 12, r: 3, margin: 2 }] },
      { color: C.yellow, poly: disc(-54, -418, 14, 20), iw: 3.6 },
    ],
    cuts: [{ kind: 'scale', size: 11, seed: 11, margin: 5, region: S([[-58, -545], [20, -545], [20, -436], [-58, -436]], 2), avoid: [disc(-20, -492, 34, 24)] }] },
  // 甲裙：腰下一片前后都护住的甲，下摆一圈齿
  skirt: { parent: 'chest', pivot: [0, WAIST], color: apron, order: 6,
    poly: S([[-56, WAIST - 6], [48, WAIST - 6], [56, -330], [44, -262], [14, -246], [-12, -258], [-40, -246], [-64, -262], [-70, -330]], 4),
    zones: [
      { color: C.red, poly: S([[-58, WAIST - 4], [50, WAIST - 4], [52, -364], [-62, -364]], 3), iw: 4.4, cuts: [{ kind: 'dashes', path: [[-52, -382], [46, -382]], gap: 10, len: 18, w: 3.6, margin: 3 }] },
      { color: C.green, poly: S([[56, -300], [44, -262], [14, -246], [-12, -258], [-40, -246], [-64, -262], [-70, -300]], 3), cuts: [{ kind: 'pearls', path: [[-56, -272], [-28, -264], [0, -264], [30, -270]], gap: 12, r: 3, margin: 2 }] },
    ],
    cuts: [{ kind: 'scale', size: 12, seed: 12, margin: 4, region: S([[-62, -360], [52, -360], [54, -304], [-66, -304]], 2) }] },
  armBackU: { parent: 'chest', pivot: [36, SHOULDER], order: 2, ...upper(36, 42, arm, 21) },
  armBackF: { parent: 'armBackU', pivot: [42, ELBOW], order: 1, ...sleeve(42, 1, 22, cuff) },
  handBack: { parent: 'armBackF', pivot: [46, WRIST], color: C.hide, order: 0, poly: hand([46, WRIST], 1) },
  legBack: { ...leg(22, 1, 31), color: legs },
  legFront: { ...leg(-20, -1, 32), color: legs },
  armFrontU: { parent: 'chest', pivot: [-40, SHOULDER], order: 10, ...upper(-40, -46, arm, 41) },
  armFrontF: { parent: 'armFrontU', pivot: [-46, ELBOW], order: 11, ...sleeve(-46, -1, 42, cuff) },
  handFront: { parent: 'armFrontF', pivot: [-50, WRIST], color: C.hide, order: 12, poly: hand([-50, WRIST], -1) },
  };
  return body;
}
export const PARTS = { ...buildBody(), head: makeHead('sheng', 'helmet') };
for (const p of Object.values(PARTS)) finalize(p);

// 给别的模块的几样东西：头顶最高的点（翎子尖）、盔后飘带、三根签的着力点（影人空间）
const topPt = [PARTS.head.poly, ...PARTS.head.subs.map(s => s.poly)].flat().reduce((a, b) => (b[1] < a[1] ? b : a));
export const POMPOM = { at: [topPt[0], topPt[1] + 6], r: 6 };
export const RIBBON = { root: RIBBONS(PARTS.head.hat.w)[0].root, len: 210 };
export const RODS = { neck: [2, -596], handFront: [-56, WRIST + 34], handBack: [52, WRIST + 34] };
// 脸：R2 的画稿要描同一张侧脸
export const FACE = FACE_REGION('sheng').map(([x, y]) => [x, y + DROP]);
export const FACE_LINE = PROFILE.sheng.map(([x, y]) => [x, y + DROP]);

export const TABLE = makeTable('sheng', PARTS, { ribbons: RIBBONS(PARTS.head.hat.w) });
const ORDER = TABLE.order;

// 姿态 → 每块皮的矩阵。pose = { x, y, s, flip, rot, a: { 部件名: 角度 } }，角度绕各自关节，正为顺时针
export const solve = pose => solveTable(TABLE, pose);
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

// 把影人画进透过率层 g（白底，multiply）。o.alpha 整体出现程度；o.color 彩色程度（0 是灰）；
// o.ribbon 飘带甩出去多少；o.extra 是攥在前手里的小道具，形状由调用方给（o.extra(g, 手的关节点)）
export function drawPuppet(g, M, o = {}) {
  const { extra = null } = o;
  drawTable(g, TABLE, M, { ...o, hook: extra ? (gg, k) => { if (k === 'handFront') extra(gg, PARTS.handFront.pivot); } : null });
}
export { ORDER };
