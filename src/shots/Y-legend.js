// 一 · 由来（Y1、Y2）：还是片名那块亮子，不换景，直接在布上讲皮影戏是怎么来的。
//   Y1 帷帐里的影子：武生往灯那边退，影子涨大、发虚、散掉（离布越远影子越大越虚，影人就这么下场）；灯暗下一档，
//      布上浮出一个又大又虚的女子影子，远远站着——汉武帝夜里隔着帷帐望见的李夫人。字幕写明这是传说。
//   Y2 从纸到皮：那个影子贴到布上，清楚了，是一张素纸刻的人形，只有明暗没有颜色；三根签从下面插上来，成了一个影人；
//      颜色从脚往上漫上去，纸换成染过色的皮（宋代《都城纪胜》：初以素纸雕簇，后用羊皮雕形，以彩色妆饰）。
// 末尾那一帧（亮子 + 上了色的旦）由 S1 接着画，往后一拉缩成地图上汴京那一点，所以末段必须静止：endFrame 导出给 S-origin。
//
// 影人用 src/puppet/roles.js 的旦（照樊梨花刻的那一副），只换颜色程度，不另画。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { cloth, flame, optics } from '../engine/light.js';
import { LAMP, STAND, ROD_FOOT, POSE_STAND, rod, project } from '../art/stage.js';
import { caption } from '../art/bench.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { DAN, solveT, drawT } from '../puppet/roles.js';
import { shotStarts, seqById, shotById } from '../plan.js';

const SEQ = seqById('Y'), T = shotStarts(SEQ);
const tx = (shot, key) => shotById(shot).text[key];

// 旦贴着布时站在武生原来的位置（灯的右边）；离布时绕灯的垂足放大，所以远处那个虚影更偏右、更大。字幕照 Z 段左对齐，不压影人
const DANP = { x: 1250, y: 1010, s: 0.72 };
const POSE_DAN = { ...POSE_STAND, armFrontU: 0.34, armFrontF: 0.24, armBackU: -0.12, armBackF: -0.06 };
const FOOT_DAN = { neck: [DANP.x + 90, 1500], handFront: [DANP.x - 190, 1560], handBack: [DANP.x + 300, 1520] };

// 一个影人画进透过率层，再按离布距离 d 投到布上。o.wipe：颜色从脚往上漫到哪（屏幕 y），以下彩色、以上灰
function castDan(c, ctx, L, o) {
  const { d = 0, alpha = 1, color = 0, wipe = null, pose = POSE_DAN, k = 1 } = o;
  if (alpha <= 0) return null;
  const a = { ...pose, chest: (pose.chest || 0) + 0.012 * Math.sin(ctx.t * 0.9 + 0.7) };
  const M = solveT(DAN, { x: DANP.x, y: DANP.y, s: DANP.s, a });
  const g = ctx.P.begin(ctx.scale);
  if (wipe === null) drawT(g, DAN, M, { t: ctx.t, color, alpha });
  else {
    // 三道：线以下全彩、线上一窄条半彩、再往上灰，边上不至于一刀切。clip 在设备坐标里定，drawPiece 换变换也不受影响
    const bands = [[wipe, H + 400, 1], [wipe - 46, wipe, 0.5], [-400, wipe - 46, 0]];
    for (const [y0, y1, col] of bands) { g.save(); g.beginPath(); g.rect(-400, y0, W + 800, y1 - y0); g.clip(); drawT(g, DAN, M, { t: ctx.t, color: col, alpha }); g.restore(); }
  }
  const { m, w } = optics(1, d, LAMP.s);
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  return { M, m };
}
const lampAt = t => { const f = flame(t); return { f, L: { x: LAMP.x + f.dx, y: LAMP.y + f.dy } }; };

// ---------- Y1 帷帐里的影子 ----------
function drawY1(c, ctx, u) {
  const { f, L } = lampAt(ctx.t);
  const k = lerp(1, 0.7, ramp(u, 1.2, 3.2, EASE.sine));
  cloth(c, L.x, L.y, k * f.k, [0, 0, W, H], { spread: 1.15 });
  // 武生往灯那边退：d 变大，影子涨大发虚，最后散掉；三根签跟着退
  const back = ramp(u, 0.1, 2.7, EASE.draw), wa = 1 - ramp(u, 1.7, 2.8, EASE.sine);
  if (wa > 0) {
    const d = 0.72 * back, M = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: { ...POSE_STAND, chest: 0.012 * Math.sin(ctx.t * 0.9) } });
    const g = ctx.P.begin(ctx.scale);
    drawPuppet(g, M, { alpha: wa, t: ctx.t, ribbon: 0.15 * Math.sin(ctx.t * 1.3) });
    const { m, w } = optics(1, d, LAMP.s);
    ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
    const A = rodAnchors(M);
    for (const key of ['neck', 'handFront', 'handBack']) rod(c, project(A[key], m, L), [ROD_FOOT[key][0] + 260 * back, ROD_FOOT[key][1] + 120 * back], { alpha: wa });
  }
  // 李夫人的影子：远远地浮出来，又大又虚，慢慢近一点，始终不贴布
  const ga = 0.7 * ramp(u, 2.2, 4.6, EASE.sine), d = lerp(0.56, 0.4, ramp(u, 2.2, 9.0, EASE.draw));
  castDan(c, ctx, L, { d, alpha: ga, color: 0, k });
  caption(c, tx('Y1', 'a'), win(u, 2.8, 8.85, 0.5));
  label(c, tx('Y1', 'src'), CX, 1050, { size: 17, color: rgba(C.bone, 0.6), align: 'center', alpha: win(u, 3.6, 8.85, 0.5) });
}

// ---------- Y2 从纸到皮 ----------
// 颜色漫上去的那条线（屏幕 y）：从脚下走到头顶以上
const WIPE0 = 1060, WIPE1 = 150;
const wipeAt = u => lerp(WIPE0, WIPE1, ramp(u, 4.8, 7.0, EASE.draw));
function danState(u) {
  return { d: lerp(0.4, 0, ramp(u, 0, 2.2, EASE.settle)), alpha: lerp(0.7, 1, ramp(u, 0, 1.6, EASE.sine)), k: lerp(0.7, 0.95, ramp(u, 0.2, 2.4, EASE.sine)), rods: ramp(u, 1.5, 2.6, EASE.enter), wipe: wipeAt(u) };
}
function scene(c, ctx, st) {
  const { f, L } = lampAt(ctx.t);
  cloth(c, L.x, L.y, st.k * f.k, [0, 0, W, H], { spread: 1.15 });
  const r = castDan(c, ctx, L, { d: st.d, alpha: st.alpha, wipe: st.wipe, k: st.k });
  if (r && st.rods > 0) {
    const A = rodAnchors(r.M), off = 540 * (1 - st.rods);
    for (const key of ['neck', 'handFront', 'handBack']) { const top = project(A[key], r.m, L); rod(c, [top[0], top[1] + off], [FOOT_DAN[key][0], FOOT_DAN[key][1] + off], { alpha: st.rods }); }
  }
}
// 字幕在左半边竖向居中（第七轮：原来压在左下角，左上一大片空着），长句在 BREAK 那几个字之后折成两行，不碰右边的旦
const BREAK = { a: '瓦舍里', b: '雕刻，' };
const CAP = (c, s, br, a) => { const i = s.indexOf(br) + br.length; [s.slice(0, i), s.slice(i)].forEach((l, k) => text(c, l, 150, 500 + 56 * k - 12 * (1 - a), { size: 36, color: C.ink, tracking: 0.04, alpha: a })); };
const SRC = (c, s, a) => label(c, s, 152, 602, { size: 17, color: rgba(C.ink, 0.6), alpha: a });
function drawY2(c, ctx, u) {
  scene(c, ctx, danState(u));
  CAP(c, tx('Y2', 'a'), BREAK.a, win(u, 0.9, 4.7, 0.45)); SRC(c, tx('Y2', 'srcA'), win(u, 1.3, 4.7, 0.45));
  CAP(c, tx('Y2', 'b'), BREAK.b, win(u, 5.1, 9.75, 0.45)); SRC(c, tx('Y2', 'srcB'), win(u, 5.5, 9.75, 0.45));
}

// S1 起手接着画的那一帧：Y2 收住的样子（字幕已经退掉）
export const endFrame = (c, ctx) => scene(c, ctx, danState(99));
// S1 拉远时要知道布上旦站在哪，好让缩小的方向对着它
export const DAN_AT = DANP;

export function drawY(c, tau, ctx) {
  if (tau < T.Y2) return drawY1(c, ctx, tau - T.Y1);
  return drawY2(c, ctx, tau - T.Y2);
}
void EASE; void W;
