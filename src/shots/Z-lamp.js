// 尾 · 传灯（Z1–Z3）
//   Z1 今天：亮子还亮着，灯焰还在跳，影人站着不动，浮出今天这盏灯的名字和年份。
//   Z2 交到下一双手里：幕后，一双手把三根签递给另一双手；接过签的那一刻，布上的影人动一下。
//   Z3 片名：回到片头那个机位，片名落在静处，暗回片头第 0 帧那一片黑（末帧 = 第 0 帧）。
// 段内时间基准：const SEQ = seqById('Z'), T = shotStarts(SEQ)；子镜用 tau - T.<镜号> 换算。
// 待机的小动作（灯焰、呼吸）按 ctx.t 走，段内接缝不跳。
import { clamp, lerp, ramp, EASE, fbm1, mixPt } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text } from '../engine/paint.js';
import { cloth, flame, optics, lampGlow } from '../engine/light.js';
import { stage, rod, POSE_STAND, STAND, LAMP } from '../art/stage.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { backstage, hand } from '../art/backstage.js';
import { seqById, shotStarts } from '../plan.js';

const SEQ = seqById('Z'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- Z1 今天 ----------
// 和片头 A2/A3 同一个机位：整幅被灯照透的亮子，武生站在右侧。灯焰在跳，靠布上灯位那一点忽明忽暗。
// 字幕走 A0 那种左对齐排法（右侧站着影人，居中会压在身上）。
function drawZ1(c, ctx, tau) {
  const u = tau;                                                     // Z1 从段首起算
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  const f = flame(ctx.t);
  const fl = 1 + 0.30 * fbm1(ctx.t * 3.1, 41) + 0.15 * fbm1(ctx.t * 9.0, 42);   // 比 flame() 更明显的一跳一跳
  lampGlow(c, LAMP.x + f.dx, LAMP.y + f.dy, 320, clamp(0.19 * fl, 0.06, 0.32), { tight: 0.5, core: 0.16 });
  const a = ramp(u, 1.4, 2.7, EASE.sine);                            // 名字和年份，浮上来
  text(c, tx('Z1', 'a'), 150, 972 - 14 * (1 - a), { size: 32, color: C.ink, tracking: 0.04, alpha: a });
  const b = ramp(u, 4.8, 6.2, EASE.sine);
  text(c, tx('Z1', 'b'), 150, 1022 - 14 * (1 - b), { size: 28, color: C.inkSoft, tracking: 0.04, alpha: b });
}

// ---------- Z2 交到下一双手里 ----------
// ---------- Z2 交到下一双手里 ----------
// 同一个后台场景（src/art/backstage.js）：老手在布后操着影人，一双新从右边走进来，三根签从老手手里
// 走到新手手里；接过来的那一刻，布上的影人动了一下。不喊口号，只拍这一下。
const ELDER = { at: [-400, 0, -230], hands: [[-340, 250, -140], [-360, 210, -250]] };
const REST = [[-300, 130, -120], [-330, 110, -220]];                     // 交完签，老手收回去的地方
const NEW0 = { at: [-470, 0, 520], hands: [[-410, 230, 470], [-430, 190, 570]] };   // 新手：还在画外
const NEW1 = { at: [-430, 0, 30], hands: [[-370, 240, 30], [-390, 200, 130]] };     // 新手：走到布后站定
const mix3 = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
function drawZ2(c, ctx, tau) {
  const u = tau - T.Z2, t = ctx.t;
  const walk = ramp(u, 0.8, 5.4, EASE.draw), give = ramp(u, 4.6, 7.6, EASE.settle), back = ramp(u, 7.8, 10.6, EASE.settle);
  // 影人：接过来的那一刻动一下（前手抬、头偏、再落回）
  const g = ramp(u, 9.4, 10.5, EASE.settle) * (1 - ramp(u, 11.4, 12.9, EASE.sine));
  const pose = { ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.54 * g, armFrontF: POSE_STAND.armFrontF - 0.36 * g,
    handFront: POSE_STAND.handFront + 0.22 * g, head: POSE_STAND.head - 0.22 * g };
  const hands = ELDER.hands.map((h, i) => mix3(h, REST[i], back));
  const fresh = { at: mix3(NEW0.at, NEW1.at, walk), hands: NEW0.hands.map((h, i) => mix3(h, NEW1.hands[i], walk)) };
  const feet = [0, 1].map(i => mix3(hands[i], fresh.hands[i], give));
  const k = ramp(u, 0, 1.0, EASE.sine);
  const { V } = backstage(c, ctx, { pose, k, rods: feet, people: [
    { at: ELDER.at, hands, h: 330, sing: 0, seed: 1 },
    { at: fresh.at, hands: fresh.hands, h: 315, sing: 0, seed: 4.2 },
  ] });
  // 手：老手先攥着，交出去以后张开；新手一路张开，接住以后攥上
  hands.forEach((hw, i) => { const p = V.P(hw); hand(c, { x: p[0], y: p[1], s: 44 * V.z, rot: 0.26 - 0.5 * i, flip: 1, t, seed: 1 + i, open: give }); });
  fresh.hands.forEach((hw, i) => { const p = V.P(hw); hand(c, { x: p[0], y: p[1], s: 42 * V.z, rot: 0.3 - 0.5 * i, flip: -1, t, seed: 3 + i, open: 1 - give }); });
  text(c, tx('Z2', 'a'), CX, 998, { size: 36, color: C.bone, align: 'center', tracking: 0.04, alpha: ramp(u, 1.0, 2.2, EASE.sine) });
  text(c, tx('Z2', 'b'), CX, 1046, { size: 30, color: rgba(C.bone, 0.82), align: 'center', tracking: 0.04, alpha: ramp(u, 6.4, 7.8, EASE.sine) });
}

// ---------- Z3 片名 ----------
// 回到片头那个机位（武生站在亮子右侧、灯在它身后），画面静止，片名落在静处，然后暗回第 0 帧那片黑。
function drawZ3(c, ctx, tau) {
  const u = tau - T.Z3, D = SEQ.shots.at(-1).dur;
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  const inn = ramp(u, 0.9, 2.6, EASE.sine);                          // 版式和 A3 同一处：左侧静处
  if (inn > 0) {
    text(c, tx('Z3', 'end'), 150, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: inn, p: ramp(u, 0.9, 2.6, EASE.linear) });
    text(c, tx('Z3', 'endSub'), 154, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: inn * ramp(u, 2.2, 3.6, EASE.sine) });
  }
  const bk = ramp(u, D - 1.4, D, EASE.sine);                         // 末帧 = 第 0 帧：整幅回到纯黑
  if (bk > 0) { c.fillStyle = bk >= 0.999 ? '#000' : rgba('#000', bk); c.fillRect(0, 0, W, H); }
}

export function drawZ(c, tau, ctx) {
  if (tau < T.Z2) return drawZ1(c, ctx, tau);
  if (tau < T.Z3) return drawZ2(c, ctx, tau);
  return drawZ3(c, ctx, tau);
}

// 交接：Z3 的机位与片头一致，主会话拿它和 A-open 比
export const handoffZ = { lamp: [LAMP.x, LAMP.y], root: [STAND.x, STAND.y, STAND.s] };
