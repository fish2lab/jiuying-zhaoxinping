// 影人：樊梨花（披甲女将）。第六轮「三请樊梨花」用。照望奎县文化馆海报上的樊梨花刻。
//
// 和箱那一轮的旦是同一颗头茬（凤冠、阳刻空脸），换上一副女将的影身：红靠、护心镜一朵牡丹、绿甲裙、裤腿上一圈圈同心纹。
// 冠顶插两根长雉尾翎，前手攥一根马鞭。翎子和马鞭每帧现算（会颤、会甩），其余十一块皮和武生同一套画法（kit.js）。
// 对外的接口不变：solveFan / drawFan / rodsFan / POSE_FAN。
import { TAU, lerp } from '../engine/time.js';
import { C, rgba } from '../engine/tokens.js';
import { spline, addPoly, strokeOutline, apply } from '../engine/paint.js';
import { disc, makeTable, solveTable, drawTable } from './kit.js';
import { makeHead } from './heads.js';
import { buildBody, WRIST } from './wusheng.js';

const body = buildBody({ robe: C.red, apron: C.yellow, arm: C.red, cuff: C.green, legs: C.green });
{
  const z = body.chest.zones.find(q => q.cuts?.[0]?.kind === 'flower');
  z.color = C.red; z.poly = disc(-20, -492, 32, 36); z.cuts = [{ kind: 'flower', c: [-20, -492], r: 28, n: 12, thin: 0.4, free: true }];
}
export const PARTS = { ...body, head: makeHead('dan', 'phoenix') };
const T = makeTable('fan', PARTS);

// 雉尾翎：两根长翎从冠顶起，先往上挑，再往脑后弯下去（女将的翎子比武生的长）。头部空间，-x 是前
export const PLUME = [
  { pts: [[14, -900], [6, -984], [28, -1082], [92, -1150], [184, -1170], [272, -1134], [338, -1066], [374, -984]], w: [11, 3] },
  { pts: [[26, -884], [30, -966], [66, -1052], [136, -1104], [222, -1110], [294, -1066], [338, -1004]], w: [10, 3] },
];
// 马鞭：一根短杆，杆上缀几簇穗子。画在前手空间：手垂着时杆朝下，举手亮相时杆朝上
export const WHIP = { shaft: [[-54, WRIST + 22], [-58, WRIST + 130], [-64, WRIST + 244]], tassels: [0.32, 0.5, 0.68, 0.86, 1] };
// 三根签在影人身上的着力点：颈下一根，两只手各一根
export const RODS_FAN = { neck: ['chest', [2, -596]], handFront: ['handFront', [-56, WRIST + 34]], handBack: ['handBack', [52, WRIST + 34]] };

// 姿态 → 每块皮的矩阵。pose = { x, y, s, a: { 部件名: 角度 } }，角度绕各自关节，正为顺时针。
// 翎子（plume）绕冠顶转，跟着头；马鞭（whip）攥在前手里
export function solveFan(pose) {
  const M = solveTable(T, pose), a = pose.a || {}, h = M.head, piv = [20, -896];
  const r = a.plume || 0, co = Math.cos(r), si = Math.sin(r);
  const R = [co, si, -si, co, piv[0] - co * piv[0] + si * piv[1], piv[1] - si * piv[0] - co * piv[1]];
  M.plume = [h[0] * R[0] + h[2] * R[1], h[1] * R[0] + h[3] * R[1], h[0] * R[2] + h[2] * R[3], h[1] * R[2] + h[3] * R[3], h[0] * R[4] + h[2] * R[5] + h[4], h[1] * R[4] + h[3] * R[5] + h[5]];
  M.whip = M.handFront;
  return M;
}
export const anchorFan = (M, part, p) => apply(M[part], p);
export const rodsFan = M => Object.fromEntries(Object.entries(RODS_FAN).map(([k, [part, p]]) => [k, apply(M[part], p)]));

// 举鞭亮相：前手举到头前上方，后手在腰侧，前腿迈出去
export const POSE_FAN = { chest: 0, head: 0, armFrontU: 2.15, armFrontF: 0.34, handFront: 0.12, armBackU: -0.30, armBackF: -0.34, handBack: 0, legFront: 0.14, legBack: -0.12, skirt: 0, plume: 0 };

// 画进透过率层 g（白底，multiply）
export function drawFan(g, M, o = {}) {
  const { alpha = 1, t = 0, plume = 0, whip = 1, swing = 0 } = o;
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = alpha;
  drawPlume(g, M.plume, plume, t, swing);
  g.restore();
  drawTable(g, T, M, { alpha, t, ribbons: false });
  if (whip > 0) { g.save(); g.globalAlpha = alpha; drawWhip(g, M.whip, whip, swing); g.restore(); }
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
    const nx = uy, ny = -ux, tip = [x - ux * len * 0.45 + nx * len * bend, y - uy * len * 0.45 + ny * len * bend];
    const pts = [[x, y], [lerp(x, tip[0], 0.5) - ux * 8, lerp(y, tip[1], 0.5) - uy * 8], tip];
    g.fillStyle = i % 2 ? C.yellow : C.green; g.fill(addPoly(new Path2D(), strokeOutline(pts, v => lerp(7, 14, v))));
    g.fillStyle = C.black; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
  }
  g.restore();
}
