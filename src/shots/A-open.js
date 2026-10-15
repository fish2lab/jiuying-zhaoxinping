// 序 · 抛签（A0–A3）
// 武生手上的签抛起来、还没落地，硬切成一竖根文本光标（2001 的骨头接卫星），再回到亮子：影人从灯那边贴向布，然后出片名。
// 前一段在亮子上（src/art/stage.js），切点上签的几何和光标第一帧的几何相同，由 tools/check.mjs 比数验收。
import { lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, CY, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { stage, rod, POSE_STAND, STAND, ROD_FOOT, dropArm } from '../art/stage.js';
import { solve, rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('A'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

const REL = T.A0 + 1.5;                                       // 锣响，签脱手
const CUT = T.A1;                                             // 硬切
export const CURSOR = { x: CX, y: CY, len: 560, w: 9 };       // 切点上签的样子 = 光标第一帧的样子

// 签的中点、角度、长度。切点上正好竖直、居中、长 CURSOR.len
function flyingRod(tau, start) {
  const u = ramp(tau, REL, CUT, EASE.linear), e = EASE.lift(u);
  const c0 = [(start.top[0] + start.foot[0]) / 2, (start.top[1] + start.foot[1]) / 2];
  const a0 = Math.atan2(start.foot[1] - start.top[1], start.foot[0] - start.top[0]);
  const a1 = -Math.PI / 2 - 2 * Math.PI;                      // 翻两圈，停在竖直
  const L0 = Math.hypot(start.foot[0] - start.top[0], start.foot[1] - start.top[1]);
  const arc = Math.sin(Math.PI * u) * 160;                    // 往左鼓出去一点，像被抛出来的
  const cx = lerp(c0[0], CURSOR.x, e) - arc, cy = lerp(c0[1], CURSOR.y, e);
  const a = lerp(a0, a1, EASE.settle(u)), L = lerp(L0, CURSOR.len, e);
  return { top: [cx - Math.cos(a) * L / 2, cy - Math.sin(a) * L / 2], foot: [cx + Math.cos(a) * L / 2, cy + Math.sin(a) * L / 2], blur: Math.sin(Math.PI * u) };
}

// A0 抛签：从片尾的那片黑里亮起来。第 0 帧留纯黑，片尾暗回到它，首尾可以无缝循环。
function drawA0(c, ctx, tau) {
  const fade = ramp(tau, 0, 1.4, EASE.sine);
  if (fade <= 0) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); return; }
  const tr = tau - REL;
  const aU = dropArm(POSE_STAND.armFrontU, tr), aF = dropArm(POSE_STAND.armFrontF, tr - 0.08, 1.2), aH = dropArm(POSE_STAND.handFront, tr - 0.12, 1.6);
  const pose = tr > 0 ? { ...POSE_STAND, armFrontU: aU, armFrontF: aF, handFront: aH } : POSE_STAND;
  const dy = 260 * EASE.draw(ramp(tau, REL + 0.3, CUT, EASE.linear));    // 镜头跟着签上摇
  stage(c, ctx, { pose, dy, k: fade, alpha: fade,
    rods: { neck: fade, handBack: fade, handFront: (tr > 0 ? 0 : 1) * fade },
    ribbon: tr > 0 ? 0.4 * Math.exp(-tr) * Math.sin(tr * 7) : 0 });
  if (tr > 0) {
    const M0 = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), A0 = rodAnchors(M0);
    const start = { top: A0.handFront, foot: ROD_FOOT.handFront }, r = flyingRod(tau, start);
    rod(c, r.top, r.foot, { alpha: fade, w0: lerp(5, CURSOR.w, r.blur * 0.5 + 0.5 * ramp(tau, CUT - 1, CUT)), w1: lerp(11, CURSOR.w, ramp(tau, REL, CUT)) });
  }
  ['y1', 'y2', 'y3'].forEach((k, i) => {
    const t0 = REL + 0.8 + 1.25 * i, a = win(tau, t0, t0 + 1.15, 0.15);
    const [year, ...rest] = tx('A0', k).split('　');
    label(c, year, 150, 520, { size: 26, color: C.ink, alpha: a });
    text(c, rest.join('　'), 150, 572, { size: 40, color: C.ink, alpha: a, tracking: 0.06 });
  });
}

// A1 签变光标：硬切。签和光标是同一个几何，中间不放任何过渡。
const blink = (t, t0) => ((t - t0) % 1.06) < 0.53;
function drawA1(c, tau) {
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  if (blink(tau, 0)) { c.fillStyle = C.bone; c.fillRect(CURSOR.x - CURSOR.w / 2, CURSOR.y - CURSOR.len / 2, CURSOR.w, CURSOR.len); }
}

// A2 影人贴上亮子：d 从 0.7 到 0，影子由大而虚缩成小而锐，贴上的一刻是梆子
function drawA2(c, ctx, tau) {
  const u = tau - T.A2, land = ramp(u, 0.6, 6.6, EASE.settle), appear = ramp(u, 0.15, 2.2, EASE.sine);
  stage(c, ctx, { d: 0.7 * (1 - land), alpha: appear, rods: { neck: appear, handFront: appear, handBack: appear } });
}

// A3 片名：静止。末尾 1.2 秒把片名退掉，把空台交给下一段
function drawA3(c, ctx, tau) {
  const u = tau - T.A3;
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  const out = 1 - ramp(u, SEQ.shots.at(-1).dur - 1.4, SEQ.shots.at(-1).dur - 0.2, EASE.sine), X = 150;
  if (u < 0.3 || out <= 0) return;
  text(c, tx('A3', 'title'), X, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: out, p: ramp(u, 0.3, 2.0, EASE.linear) });
  text(c, tx('A3', 'sub'), X + 4, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: out * ramp(u, 1.6, 2.8, EASE.sine) });
  label(c, tx('A3', 'meta'), X + 6, 612, { size: 18, color: C.inkSoft, alpha: out * ramp(u, 2.4, 3.4, EASE.sine) });
}

export function drawA(c, tau, ctx) {
  if (tau < T.A1) return drawA0(c, ctx, tau);
  if (tau < T.A2) return drawA1(c, tau);
  if (tau < T.A3) return drawA2(c, ctx, tau);
  return drawA3(c, ctx, tau);
}

// 交接：签在切点前一帧的几何 = 光标第一帧的几何；titleAt 是「贴布→片名」这一处接缝的时刻
export const handoff = {
  rodAtCut: () => { const M0 = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), A0 = rodAnchors(M0); return flyingRod(CUT - 1e-6, { top: A0.handFront, foot: ROD_FOOT.handFront }); },
  cursor: CURSOR,
  titleAt: T.A3,
};
void rgba;
