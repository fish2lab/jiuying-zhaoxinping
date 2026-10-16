// 尾 · 传灯（Z1–Z3）
//   Z1 今天：亮子还亮着，灯焰还在跳，影人站着不动，浮出今天这盏灯的名字和年份。
//   Z2 交到下一双手里：幕后，一双手把三根签递给另一双手；接过签的那一刻，布上的影人动一下。
//   Z3 片名：回到片头那个机位，片名落在静处，暗回片头第 0 帧那一片黑（末帧 = 第 0 帧）。
// 段内时间基准：const SEQ = seqById('Z'), T = shotStarts(SEQ)；子镜用 tau - T.<镜号> 换算。
// 待机的小动作（灯焰、呼吸）按 ctx.t 走，段内接缝不跳。
import { clamp, lerp, ramp, win, EASE, fbm1 } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text } from '../engine/paint.js';
import { cloth, flame, optics, lampGlow } from '../engine/light.js';
import { stage, rod, POSE_STAND, STAND, LAMP } from '../art/stage.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { backstage, performer, rod3 } from '../art/backstage.js';
import { caption } from '../art/bench.js';
import { seqById, shotStarts } from '../plan.js';

const SEQ = seqById('Z'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- Z1 今天 ----------
// 和片头 A2/A3 同一个机位：整幅被灯照透的亮子，武生站在右侧。灯焰在跳，靠布上灯位那一点忽明忽暗。
// 字幕走 A0 那种左对齐排法（右侧站着影人，居中会压在身上）。
function drawZ1(c, ctx, u) {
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
// 同一个后台场景（src/art/backstage.js）。老艺人站在影人正后方操着它；年轻的一位从布的左边走进来，
// 在他身旁站定，三根签从老手里递到新手里；接过来以后新手指头一动，布上的影人动了一下。不喊口号，只拍这一下。
//
// 两个人的朝向都是 fwd = +x：面朝布，两只脚指向布。后台的人站着干活就是这个朝向，
// 手在身前、签往前伸到布上。原来这一镜让两人面对面（fwd = ∓z），等于背对着自己操的那个影人
// （影人在 z = 0，老艺人面朝 −z），签是从背后绕过去的——和 R3d 对同一件事给了相反的答案。
const Z2_CAM = { yaw: Math.PI + 0.80, pitch: 0.14, z: 1.06, at: [-150, 500, -110] };
const PX = -200;                                                         // 两人站的那块竖直平面（灯和布之间）
const OLD = { foot: [PX, 0, 0], fwd: [1, 0, 0] };                        // 老艺人：站在影人正后方，面朝布
const YOUNG0 = [PX, 0, -1050], YOUNG1 = [PX, 0, -250];                   // 新人：从布的左边走进来，在老人身旁站定
const mix3 = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
function drawZ2(c, ctx, u) {
  const t = ctx.t, dur = 13;                                         // 设计时长，不是 plan.js 里的实际时长
  const walk = ramp(u, 0.6, 5.0, EASE.draw), reach = ramp(u, 4.2, 5.6, EASE.draw);
  const give = ramp(u, 5.6, 7.6, EASE.draw), back = ramp(u, 7.4, 9.2, EASE.settle);
  const flick = ramp(u, 9.6, 10.4, EASE.settle) * (1 - ramp(u, 11.2, 12.6, EASE.sine));   // 新手指头一动
  const pose = { ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.54 * flick, armFrontF: POSE_STAND.armFrontF - 0.36 * flick,
    handFront: POSE_STAND.handFront + 0.22 * flick, head: POSE_STAND.head - 0.22 * flick };
  const k = ramp(u, 0, 1.0, EASE.sine);
  const { V, anchors: A, lamp } = backstage(c, ctx, { pose, k, cam: Z2_CAM });
  // 老人的手：先在影人跟前攥着签（OPER），交接时往身旁的新人递出去（MEET），松手后收回来（REST）。
  // 手的目标是世界点，performer 按 fwd 换算成身前的距离，所以这里的 x 要真的比脚下那块平面靠前。
  const OPER = [[-96, 424, -14], [-104, 366, -26]];
  const MEET = [[-118, 418, -196], [-124, 372, -212]];
  const REST = [[-140, 352, -62], [-150, 302, -74]];
  const oldHands = [0, 1].map(i => mix3(mix3(OPER[i], MEET[i], reach), REST[i], back));
  const yf = mix3(YOUNG0, YOUNG1, walk);
  // 新人的手：走路时垂在身侧，站定后伸过来接
  const side = [[PX + 6, 300, yf[2] + 30], [PX + 2, 268, yf[2] + 44]];
  const NEWH = [[-128, 408, -226], [-134, 360, -240]];
  const newHands = [0, 1].map(i => { const h = mix3(side[i], NEWH[i], reach); return [h[0], h[1] + (i ? 30 : 12) * flick, h[2]]; });
  const step = walk > 0 && walk < 1 ? Math.sin(u * 5.2) * Math.sin(Math.PI * walk) : 0;
  const Po = performer(c, V, { ...OLD, h: 545, lean: 0.24, stoop: 0.22, hands: oldHands, curl: [0, 0], lamp });
  const Py = performer(c, V, { foot: yf, fwd: [1, 0, 0], h: 575, lean: 0.08, stoop: 0.04, hands: newHands, curl: [flick, flick], stride: step * 0.8, lamp });
  // 三根签：先在老人手里，交接时签尾从老手走到新手
  const grips = [0, 1].map(i => mix3(Po.hands[i], Py.hands[i], give));
  rod3(c, V, A.neck, grips[0]); rod3(c, V, A.handFront, grips[1]); rod3(c, V, A.handBack, grips[1]);
  Po.drawHands(); Py.drawHands();
  caption(c, tx('Z2', 'a'), win(u, 0.8, 5.6, 0.4));
  caption(c, tx('Z2', 'b'), win(u, 6.2, dur - 0.2, 0.4));
}

// ---------- Z3 片名 ----------
// 回到片头那个机位（武生站在亮子右侧、灯在它身后），画面静止，片名落在静处，然后暗回第 0 帧那片黑。
function drawZ3(c, ctx, u) {
  const D = 10;                                                      // 设计时长，不是 plan.js 里的实际时长
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  const inn = ramp(u, 0.9, 2.6, EASE.sine);                          // 版式和 A3 同一处：左侧静处
  if (inn > 0) {
    text(c, tx('Z3', 'end'), 150, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: inn, p: ramp(u, 0.9, 2.6, EASE.linear) });
    text(c, tx('Z3', 'endSub'), 154, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: inn * ramp(u, 2.2, 3.6, EASE.sine) });
  }
  const bk = ramp(u, D - 1.4, D, EASE.sine);                         // 末帧 = 第 0 帧：整幅回到纯黑
  if (bk > 0) { c.fillStyle = bk >= 0.999 ? '#000' : rgba('#000', bk); c.fillRect(0, 0, W, H); }
}

// 重排后每镜都短了（Z1 11→9、Z2 13→10、Z3 10→7），下面三个函数里的秒数还是按设计时长写的，
// 所以在入口把镜内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
// Z3 的末帧必须正好落在设计末秒上，末帧才是纯黑、才对得上第 0 帧。
const K = { Z1: 11 / 9, Z2: 13 / 10, Z3: 10 / 7 };
export function drawZ(c, tau, ctx) {
  if (tau < T.Z2) return drawZ1(c, ctx, tau * K.Z1);
  if (tau < T.Z3) return drawZ2(c, ctx, (tau - T.Z2) * K.Z2);
  return drawZ3(c, ctx, (tau - T.Z3) * K.Z3);
}

// 交接：Z3 的机位与片头一致，主会话拿它和 A-open 比
export const handoffZ = { lamp: [LAMP.x, LAMP.y], root: [STAND.x, STAND.y, STAND.s] };
