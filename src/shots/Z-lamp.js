// 尾 · 传灯（Z1–Z4）：画面在 R4c 暗下去，唱段还在往下唱、越来越弱，片子讲今天。
//   Z1 看戏的人少了：从黑里亮出 R1d 那个轴测机位——夜里的场院，戏台的布亮着，台前坐满了人。人一个个起身走散，
//      窗一扇扇灭了，台口那块布也暗下去（R1d 那一段时间倒着走）。字幕讲观众流失、艺人老了。
//   Z2 交到下一双手里：幕后，一双手把三根签递给另一双手；接过签的那一刻，布上的影人动一下。字幕讲保护：
//      接班、录像、整理影卷、新成员、进课堂。末尾镜头推过布到幕前。
//   Z3 又有人来看：幕前的亮子重新亮起来，布前的暗处一个个冒出看戏人的剪影，有大人也有孩子。字幕讲传习所和新编戏、录像光碟和电子档案（数字化）、国家「十五五」规划里的数字非遗。
//   Z4 片名：一句收尾，片名落在静处（版式同 A3），然后暗回片头第 0 帧那一片黑（末帧 = 第 0 帧，tools/check.mjs 守着）。
// 段内时间基准：const SEQ = seqById('Z'), T = shotStarts(SEQ)；子镜用 tau - T.<镜号> 换算。
// 待机的小动作（灯焰、呼吸、看戏人轻轻晃）按 ctx.t 走，段内接缝不跳。
import { clamp, lerp, ramp, win, EASE, hash } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, overlay } from '../engine/paint.js';
import { cloth, flame } from '../engine/light.js';
import { stage, rod, project, POSE_STAND, STAND, LAMP, ROD_FOOT } from '../art/stage.js';
import { mixCam } from '../engine/space.js';
import { backstage, performer, rod3 } from '../art/backstage.js';
import { drawTown } from '../art/R1-iso.js';
import { caption } from '../art/bench.js';
import { seqById, shotStarts, shotById } from '../plan.js';

const SEQ = seqById('Z'), T = shotStarts(SEQ);
const tx = (shot, key) => shotById(shot).text[key];
const shade = (c, a, col = C.night) => { if (a > 0) { c.fillStyle = a >= 0.999 && col === '#000' ? '#000' : rgba(col, a); c.fillRect(0, 0, W, H); } };

// ---------- Z1 看戏的人少了 ----------
// 机位抄 R1d 推到戏台跟前那一刻（src/shots/R1-cloth.js 的 KEYS，段内 18.3 秒）：观众已坐定、窗都亮着。
// 这一镜把 drawTown 的段内秒从 23 倒回 14：人从座位上起来、沿来路走散，窗按亮起的反序一扇扇灭；
// 台口那块布另由 screenK 慢慢调暗。镜头一边很慢地往后退一点。
const Z1_CAM0 = { yaw: Math.PI / 4, pitch: 0.6, z: 2.6, at: [720, 30, 160] };
const Z1_CAM1 = { yaw: Math.PI / 4, pitch: 0.62, z: 2.05, at: [700, 30, 150] };
function drawZ1(c, ctx, u) {
  const back = ramp(u, 0, 13, EASE.draw);
  const cam = { yaw: Z1_CAM0.yaw, pitch: lerp(Z1_CAM0.pitch, Z1_CAM1.pitch, back), z: Z1_CAM0.z * Math.pow(Z1_CAM1.z / Z1_CAM0.z, back), at: Z1_CAM0.at.map((v, i) => lerp(v, Z1_CAM1.at[i], back)) };
  const tau = lerp(23, 14, ramp(u, 2.2, 11.0, EASE.draw));
  const screenK = 1 - 0.88 * ramp(u, 6.5, 12.0, EASE.sine);
  drawTown(c, ctx, cam, { dusk: 1, screenK, tau, snow: 1, labels: 0 });
  caption(c, tx('Z1', 'a'), win(u, 1.4, 5.6, 0.45));
  caption(c, tx('Z1', 'b'), win(u, 5.9, 9.0, 0.45));
  caption(c, tx('Z1', 'c'), win(u, 9.3, 12.75, 0.45));
  label(c, tx('Z1', 'cSrc'), CX, 1046, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: win(u, 9.6, 12.75, 0.45) });
  // R4c 暗尽了接这里：先从黑里亮出来；末尾再暗下去，后台那盏灯接着亮
  shade(c, Math.max(1 - ramp(u, 0, 1.3, EASE.sine), ramp(u, 12.2, 13, EASE.sine)));
}

// ---------- Z2 交到下一双手里 ----------
// 同一个后台场景（src/art/backstage.js）。老艺人站在影人正后方操着它；年轻的一位从布的左边走进来，
// 在他身旁站定，三根签从老手里递到新手里；接过来以后新手指头一动，布上的影人动了一下。不喊口号，只拍这一下。
// 两个人的朝向都是 fwd = +x：面朝布，手在身前、签往前伸到布上（和 R3d 同一个答案）。
// 末尾 1.8 秒镜头转正、推进灯照透的那一片亮，化成 Z3 幕前的布（和 R3d 推到 R4c 同一个转场）。
const Z2_CAM = { yaw: Math.PI + 0.80, pitch: 0.14, z: 1.06, at: [-150, 500, -110] };
const Z2_PUSH = { yaw: Math.PI + Math.PI / 2, pitch: 0, z: 7, at: [0, 770, 0], sx: LAMP.x, sy: LAMP.y };
const PX = -200;                                                         // 两人站的那块竖直平面（灯和布之间）
const OLD = { foot: [PX, 0, 0], fwd: [1, 0, 0] };                        // 老艺人：站在影人正后方，面朝布
const YOUNG0 = [PX, 0, -1050], YOUNG1 = [PX, 0, -250];                   // 新人：从布的左边走进来，在老人身旁站定
const mix3 = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const Z2_PUSH_AT = 12.1;
function drawZ2(c, ctx, u) {
  const walk = ramp(u, 0.6, 5.0, EASE.draw), reach = ramp(u, 4.2, 5.6, EASE.draw);
  const give = ramp(u, 5.6, 7.6, EASE.draw), back = ramp(u, 7.4, 9.2, EASE.settle);
  const flick = ramp(u, 9.6, 10.4, EASE.settle) * (1 - ramp(u, 11.2, 12.6, EASE.sine));   // 新手指头一动
  const pose = { ...POSE_STAND,
    armFrontU: POSE_STAND.armFrontU + 0.54 * flick, armFrontF: POSE_STAND.armFrontF - 0.36 * flick,
    handFront: POSE_STAND.handFront + 0.22 * flick, head: POSE_STAND.head - 0.22 * flick };
  const k = ramp(u, 0, 1.0, EASE.sine);
  const cam = mixCam(Z2_CAM, Z2_PUSH, ramp(u, Z2_PUSH_AT, Z2_PUSH_AT + 1.8, EASE.lift));
  const { V, anchors: A, lamp } = backstage(c, ctx, { pose, k, cam });
  // 老人的手：先在影人跟前攥着签（OPER），交接时往身旁的新人递出去（MEET），松手后收回来（REST）。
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
  caption(c, tx('Z2', 'a'), win(u, 0.8, 4.6, 0.4));
  caption(c, tx('Z2', 'b'), win(u, 4.9, 8.3, 0.4));
  caption(c, tx('Z2', 'c'), win(u, 8.6, 12.1, 0.4));
  label(c, tx('Z2', 'src'), CX, 1046, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: win(u, 1.2, 12.1, 0.4) });
  // 推进亮里：最后半秒换成幕前那块布（Z3 第一帧：灯照透的布，武生还没站上来）
  const f = flame(ctx.t);
  overlay(c, ctx, g => cloth(g, LAMP.x + f.dx, LAMP.y + f.dy, f.k, [0, 0, W, H], { spread: 1.15 }), { alpha: ramp(u, Z2_PUSH_AT + 1.25, Z2_PUSH_AT + 1.85, EASE.sine) });
}

// ---------- Z3 又有人来看 ----------
// 片头那块布：武生从灯那边落回布上（影子由大而虚变小变实，和 Y1 退场反着来），三根签插上来。
// 布前的暗处一个个冒出看戏人的剪影：后排高、前排矮，几个小的是孩子。剪影只有暗色，不上彩。
const HEADS = (() => {
  const out = [];
  for (let i = 0; i < 13; i++) {
    const kid = [2, 5, 6, 9, 11].includes(i), row = i % 2;
    out.push({ x: 70 + i * 148 + 30 * (hash(i, 7) - 0.5), r: kid ? 30 : 40 + 6 * hash(i, 8), y: H + (kid ? 30 : 6) + row * 34, at: 1.2 + 0.32 * ((i * 5) % 13), ph: hash(i, 9) * 6.28 });
  }
  return out.sort((a, b) => a.y - b.y);
})();
function audience(c, t, u, a = 1) {
  for (const h of HEADS) {
    const up = ramp(u, h.at, h.at + 0.9, EASE.settle) * a; if (up <= 0) continue;
    const sw = 2.2 * Math.sin(t * 0.8 + h.ph), y = h.y + (1 - up) * 160, x = h.x + sw;
    c.save(); c.globalAlpha = 0.94 * clamp(up * 1.4);
    c.fillStyle = C.ink;
    c.beginPath(); c.ellipse(x, y - h.r * 1.95, h.r * 0.82, h.r, 0, 0, Math.PI * 2); c.fill();          // 头
    c.beginPath(); c.roundRect(x - h.r * 1.7, y - h.r * 1.1, h.r * 3.4, h.r * 2.4, h.r * 0.9); c.fill();   // 肩
    c.restore();
  }
}
const Z3_IN = [0.4, 2.4];
function z3Stage(c, ctx, u) {
  const inn = ramp(u, Z3_IN[0], Z3_IN[1], EASE.settle), rods = ramp(u, Z3_IN[1] - 0.5, Z3_IN[1] + 0.5, EASE.enter);
  const r = stage(c, ctx, { d: 0.62 * (1 - inn), alpha: clamp(inn * 1.6) });
  if (rods <= 0) return;
  const off = 520 * (1 - rods);
  for (const key of ['neck', 'handFront', 'handBack']) { const top = project(r.anchors[key], r.m, r.L); rod(c, [top[0], top[1] + off], [ROD_FOOT[key][0], ROD_FOOT[key][1] + off]); }
}
function drawZ3(c, ctx, u) {
  z3Stage(c, ctx, u);
  audience(c, ctx.t, u);
  // 四句（依次换下去）：传习所和新戏 → 录像、光碟（数字化） → 整理和电子档案 → 国家「十五五」规划里的数字非遗。每句的停留由 plan.js 的 hold 拉够
  const Z3W = [[2.2, 4.4], [4.6, 6.6], [6.8, 8.8], [9.0, 10.85]];
  ['a', 'b', 'c', 'd'].forEach((k, i) => text(c, tx('Z3', k), 150, 170, { size: 34, color: C.ink, tracking: 0.03, alpha: win(u, Z3W[i][0], Z3W[i][1], 0.4) }));
  label(c, tx('Z3', 'src'), 152, 214, { size: 17, color: rgba(C.ink, 0.6), alpha: win(u, 2.6, 10.85, 0.45) });
}

// ---------- Z4 片名 ----------
// 回到片头那个机位（武生站在亮子右侧、灯在它身后），看戏人还坐着。一句收尾，片名落在静处（版式同 A3），然后暗回第 0 帧那片黑。
function drawZ4(c, ctx, u) {
  const D = SEQ.shots.find(s => s.id === 'Z4').dur;
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  audience(c, ctx.t, 99);
  text(c, tx('Z4', 'a'), 150, 770, { size: 40, color: C.ink, tracking: 0.04, p: ramp(u, 0.3, 2.6, EASE.linear) });
  const inn = ramp(u, 2.4, 3.8, EASE.sine);
  if (inn > 0) {
    text(c, tx('Z4', 'end'), 150, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: inn, p: ramp(u, 2.4, 3.6, EASE.linear) });
    text(c, tx('Z4', 'endSub'), 154, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: inn * ramp(u, 3.2, 4.4, EASE.sine) });
  }
  const bk = ramp(u, D - 1.6, D - 1 / 30, EASE.sine);                     // 末帧 = 第 0 帧：整幅回到纯黑
  if (bk > 0) { c.fillStyle = bk >= 0.999 ? '#000' : rgba('#000', bk); c.fillRect(0, 0, W, H); }
}

export function drawZ(c, tau, ctx) {
  if (tau < T.Z2) return drawZ1(c, ctx, tau - T.Z1);
  if (tau < T.Z3) return drawZ2(c, ctx, tau - T.Z2);
  if (tau < T.Z4) return drawZ3(c, ctx, tau - T.Z3);
  return drawZ4(c, ctx, tau - T.Z4);
}

// 交接：Z4 的机位与片头一致，主会话拿它和 A-open 比
export const handoffZ = { lamp: [LAMP.x, LAMP.y], root: [STAND.x, STAND.y, STAND.s] };
