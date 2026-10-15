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
const Z2RECT = [0, -120, W, 770];                                    // 布只占上三分之二，下面才是幕后
const GIVER0 = [726, 862], GIVER1 = [930, 842], RETREAT = [588, 874];   // 递的那双手：起手、递到交汇处、退开
const RECV0 = [1414, 902], RECV1 = [1066, 844], CARRY = [1246, 872];    // 接的那双手：进画、接手、把签拉走
const FOFF = { neck: [-20, -10], handFront: [4, 8], handBack: [30, -6] };   // 三根签下端在手里的偏移

// 逆光里的一只手：手掌 + 四指 + 拇指 + 一段前臂，暗形，暖色的边光。open 1 伸直、0 攥拢。
function hand(c, o) {
  const { x, y, s = 130, rot = 0, flip = 1, alpha = 1, open = 0.5, halo = 0 } = o;
  if (alpha <= 0) return;
  if (halo > 0) {
    const hg = c.createRadialGradient(x, y, 0, x, y, s * 2.0);
    hg.addColorStop(0, rgba(C.lamp, 0.26 * halo * alpha)); hg.addColorStop(1, rgba(C.lampDeep, 0));
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = hg; c.fillRect(x - s * 2, y - s * 2, s * 4, s * 4); c.restore();
  }
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.scale(flip * s, s);
  const fill = '#0b0908', rim = rgba(C.lamp, 0.5), grip = 1 - open;
  const arm = new Path2D();                                          // 前臂，往画面外走
  arm.moveTo(-0.30, 0.30); arm.lineTo(0.30, 0.30); arm.lineTo(0.66, 1.7); arm.lineTo(-0.66, 1.7); arm.closePath();
  const palm = new Path2D(); palm.roundRect(-0.40, -0.34, 0.82, 0.86, 0.28);
  const th = new Path2D(); th.roundRect(-0.62, -0.10, 0.28, 0.48, 0.13);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const P = new Path2D(); P.roundRect(-0.066, 0, 0.132, lerp(0.68, 0.30, grip), 0.066);
    fingers.push({ P, i });
  }
  c.fillStyle = fill; c.fill(arm); c.fill(palm); c.fill(th);
  for (const { P, i } of fingers) {                                  // 四指：open 时伸直，grip 时蜷回掌心
    c.save(); c.translate(-0.30 + i * 0.19, -0.30); c.rotate(grip * 1.35 - 0.06);
    c.fillStyle = fill; c.fill(P); c.strokeStyle = rim; c.lineWidth = 0.026; c.stroke(P); c.restore();
  }
  c.strokeStyle = rim; c.lineWidth = 0.03; c.stroke(palm); c.stroke(th);
  c.strokeStyle = rgba(C.lamp, 0.22); c.lineWidth = 0.022;           // 指缝
  for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-0.30 + i * 0.19, -0.28); c.lineTo(-0.30 + i * 0.19, -0.36); c.stroke(); }
  c.restore();
}

function drawZ2(c, ctx, tau) {
  const u = tau - T.Z2;
  // 影人：接过签的那一刻动一下（前手抬、头偏、再落回），不说话
  const g = ramp(u, 9.4, 10.5, EASE.settle) * (1 - ramp(u, 11.4, 12.9, EASE.sine));
  const pose = { ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.54 * g, armFrontF: POSE_STAND.armFrontF - 0.36 * g,
    handFront: POSE_STAND.handFront + 0.22 * g, head: POSE_STAND.head - 0.22 * g };
  const M = solve({ x: 960, y: 764, s: 0.54, a: pose });

  const f = flame(ctx.t), L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy };   // 布 + 影人（幕后那几镜的版式）
  cloth(c, L.x, L.y, f.k, Z2RECT, { spread: 1.2 });
  const { m, w } = optics(1, 0.06, LAMP.s);
  const gg = ctx.P.begin(ctx.scale);
  drawPuppet(gg, M, { t: ctx.t, ribbon: 0.15 * Math.sin(ctx.t * 1.3), color: 1 });
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(f.k * 1.2) });

  const eg = c.createLinearGradient(0, 596, 0, 780);                 // 布的下缘：有光过渡到幕后黑
  eg.addColorStop(0, rgba(C.night, 0)); eg.addColorStop(1, rgba(C.night, 1));
  c.fillStyle = eg; c.fillRect(0, 596, W, 184);
  lampGlow(c, 968, 812, 600, 0.22, { core: 0.12 });                  // 幕后一点漏光，暗处的手和签才有轮廓

  // 递与接：递的那双手把签送到交汇处，接的那双手近来、攥上，再把签拉走
  const giverPos = u < 7.4 ? mixPt(GIVER0, GIVER1, EASE.settle(ramp(u, 0, 5.6)))
    : mixPt(GIVER1, RETREAT, EASE.settle(ramp(u, 7.4, 10.4)));
  const recvPos = u < 6.8 ? mixPt(RECV0, RECV1, EASE.draw(ramp(u, 1.6, 6.4)))
    : mixPt(RECV1, CARRY, EASE.settle(ramp(u, 6.8, 10.8)));
  const carry = mixPt(giverPos, recvPos, ramp(u, 5.8, 6.9, EASE.settle));

  // 三根签：上端始终钉在影人的着力点，下端跟着「此刻拿着签的那双手」走
  const A = rodAnchors(M);
  for (const k of ['neck', 'handFront', 'handBack']) {
    const foot = [carry[0] + FOFF[k][0], carry[1] + FOFF[k][1]];
    rod(c, A[k], foot);
    c.save(); c.globalCompositeOperation = 'lighter';                // 逆光里签上的一道亮边
    const lg = c.createLinearGradient(A[k][0], A[k][1], foot[0], foot[1]);
    lg.addColorStop(0, rgba(C.lamp, 0)); lg.addColorStop(0.6, rgba(C.lamp, 0.16)); lg.addColorStop(1, rgba(C.lampHot, 0.34));
    c.strokeStyle = lg; c.lineWidth = 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(lerp(A[k][0], foot[0], 0.28), lerp(A[k][1], foot[1], 0.28)); c.lineTo(foot[0], foot[1]); c.stroke();
    c.restore();
  }

  hand(c, { x: giverPos[0], y: giverPos[1], s: 168, rot: 0.40, flip: 1,
    alpha: 1 - ramp(u, 9.2, 11.2), open: u < 7.2 ? 0.30 : lerp(0.30, 0.72, ramp(u, 7.2, 9.4)), halo: 0.9 });
  hand(c, { x: recvPos[0], y: recvPos[1], s: 168, rot: -0.40, flip: -1,
    alpha: ramp(u, 1.4, 3.0), open: u < 5.6 ? 0.95 : lerp(0.95, 0.16, ramp(u, 5.6, 6.7, EASE.settle)), halo: 0.9 });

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
