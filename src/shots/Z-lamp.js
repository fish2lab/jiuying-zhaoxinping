// 尾 · 传灯（Z1–Z4）：画面在 R4c 暗下去，唱段还在往下唱、越来越弱，片子讲今天。
//   Z1 看戏的人少了：从黑里亮出 R1d 那个轴测机位——夜里的场院，戏台的布亮着，台前坐满了人。人一个个起身走散，
//      窗一扇扇灭了，台口那块布也暗下去（R1d 那一段时间倒着走）。字幕一句：观众少了、艺人老了。
//   Z2 交到下一双手里：幕后，一双手把三根签递给另一双手；接过签的那一刻，布上的影人动一下。字幕讲传承：
//      新成员进团、皮影戏进课堂（第五轮删掉了代表人物那一句，只讲现状）。末尾镜头推过布到幕前。
//   Z3 新屏：幕前的亮子重新亮起来，武生落回布上；整块亮子缩成画面正中一块大窗，接着演大屏皮影戏。大窗背后两侧是一面
//      设备墙（平板、手机、笔记本、显示器），每块屏里演一段小戏，随传送带往右走，走到大窗边上虚掉、隐没在它后面。
//      字幕两句：老戏数字化，国家「十五五」规划里的数字非遗。
//   Z4 片名：大窗放大回满屏的亮子，回到片头那个机位；一句收尾，片名落在静处（版式同 A3），然后暗回片头第 0 帧那一片黑
//      （末帧 = 第 0 帧，tools/check.mjs 守着）。
// 段内时间基准：const SEQ = seqById('Z'), T = shotStarts(SEQ)；子镜用 tau - T.<镜号> 换算。
// 待机的小动作（灯焰、呼吸、大窗里的一轮轮戏、传送带和屏里的小戏）按 ctx.t 走，段内接缝不跳。
import { clamp, lerp, ramp, win, EASE, hash } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, overlay, measure } from '../engine/paint.js';
import { cloth, flame } from '../engine/light.js';
import { stage, rod, project, POSE_STAND, STAND, LAMP, ROD_FOOT } from '../art/stage.js';
import { mixCam } from '../engine/space.js';
import { backstage, performer, rod3 } from '../art/backstage.js';
import { drawTown } from '../art/R1-iso.js';
import { caption } from '../art/bench.js';
import { seqById, shotStarts, shotById, toReal, Z3_KEYS } from '../plan.js';
import { winRect, bigWindow, wall, cycle, LIANG, POINT, KICK, ANTIC, WIN } from '../art/Z-screens.js';

const SEQ = seqById('Z'), T = shotStarts(SEQ);
const tx = (shot, key) => shotById(shot).text[key];
const Z3S = shotById('Z3');
const shade = (c, a, col = C.night) => { if (a > 0) { c.fillStyle = a >= 0.999 && col === '#000' ? '#000' : rgba(col, a); c.fillRect(0, 0, W, H); } };

// ---------- Z1 看戏的人少了 ----------
// 机位抄 R1d 推到戏台跟前那一刻（src/shots/R1-cloth.js 的 KEYS，段内 18.3 秒）：观众已坐定、窗都亮着。
// 这一镜把 drawTown 的段内秒从 25 倒回 14.4：人从座位上起来、沿来路走散，窗按亮起的反序一扇扇灭；
// 台口那块布另由 screenK 慢慢调暗。镜头一边很慢地往后退一点。
const Z1_CAM0 = { yaw: Math.PI / 4, pitch: 0.6, z: 2.3, at: [0, 30, -90] };
const Z1_CAM1 = { yaw: Math.PI / 4, pitch: 0.62, z: 0.95, at: [-150, 30, -220] };
function drawZ1(c, ctx, u) {
  const back = ramp(u, 0, 13, EASE.draw);
  const cam = { yaw: Z1_CAM0.yaw, pitch: lerp(Z1_CAM0.pitch, Z1_CAM1.pitch, back), z: Z1_CAM0.z * Math.pow(Z1_CAM1.z / Z1_CAM0.z, back), at: Z1_CAM0.at.map((v, i) => lerp(v, Z1_CAM1.at[i], back)) };
  const tau = lerp(25, 14.4, ramp(u, 2.2, 11.0, EASE.draw));
  const screenK = 1 - 0.88 * ramp(u, 6.5, 12.0, EASE.sine);
  drawTown(c, ctx, cam, { dusk: 1, screenK, tau, snow: 1, labels: 0 });
  caption(c, tx('Z1', 'a'), win(u, 1.4, 12.2, 0.45));
  label(c, tx('Z1', 'src'), CX, 1046, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: win(u, 1.8, 12.2, 0.45) });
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
  caption(c, tx('Z2', 'b'), win(u, 0.8, 6.6, 0.4));
  caption(c, tx('Z2', 'c'), win(u, 6.9, 12.1, 0.4));
  label(c, tx('Z2', 'src'), CX, 1046, { size: 17, color: rgba(C.bone, 0.55), align: 'center', alpha: win(u, 1.2, 12.1, 0.4) });
  // 推进亮里：最后半秒换成幕前那块布（Z3 第一帧：灯照透的布，武生还没站上来）
  const f = flame(ctx.t);
  overlay(c, ctx, g => cloth(g, LAMP.x + f.dx, LAMP.y + f.dy, f.k, [0, 0, W, H], { spread: 1.15 }), { alpha: ramp(u, Z2_PUSH_AT + 1.25, Z2_PUSH_AT + 1.85, EASE.sine) });
}

// ---------- Z3 新屏 ----------
// 接 Z2 末帧那一片亮：武生从灯那边落回布上（影子由大而虚变小变实，和 Y1 退场反着来），三根签插上来。
// 然后整块亮子缩成画面正中一块大窗（src/art/Z-screens.js 的 WIN，约占画面三分之一），里面接着演：武生一轮轮亮相、
// 指、踢腿（按 ctx.t 循环，不受字幕 hold 放慢）。大窗缩进去的时候，背后两侧的设备墙露出来——平板、手机、笔记本、
// 显示器、VR 头显、交互大屏、环幕立在三条传送带上往右走，每块屏里演一段不同的小戏；走到大窗边上虚掉、淡掉，隐没在大窗后面。
// 收尾那段话排在大窗里武生左边空着的布上（第九轮用户定的，原来两句置顶、带出处小字）。看戏人的剪影拿掉了：布缩成窗以后，窗外是暗的，暗色剪影站不住。
const Z3_IN = [0.4, 2.4], Z3_SHRINK = [2.7, 4.7];
const Z3W = [4.5, 10.8];
// 那段话照用户给的四行排（两段各两行，没有只剩几个字的短行），断在这几处后面。字是屏幕坐标、画在大窗上面一层，
// 踢腿、指出去的手偶尔扫过字底下不要紧（用户定的）。字照声明卡的打字机一个个吐出来（时刻是 plan.js 的 Z3_KEYS），细光标跟着走
const Z3_BREAK = ['提出，', '水平。', '皮影戏，'], Z3_PARA = 2, Z3_TXT = { x: WIN.x + 40, size: 30, lh: 52, gap: 22, cy: WIN.y + WIN.h / 2 - 14 };
// 大窗里武生的一轮戏：亮相 → 收 → 指 → 收 → 踢腿 → 收，12 秒一轮
const BIG = { P: 12, K: [[0, {}], [0.05, {}], [0.13, LIANG, EASE.settle], [0.28, LIANG, EASE.linear], [0.38, {}, EASE.draw], [0.43, {}],
  [0.5, POINT, EASE.enter], [0.62, POINT, EASE.linear], [0.7, {}, EASE.draw], [0.75, {}], [0.79, ANTIC, EASE.sine], [0.83, KICK, EASE.enter],
  [0.89, KICK, EASE.linear], [0.97, {}, EASE.settle], [1, {}]] };
// env：这一轮戏压上去多少（0 是片头那个站姿）
function bigPose(t, env) {
  if (env <= 0) return POSE_STAND;
  const p = cycle(t, BIG.P, POSE_STAND, BIG.K, 'big'), out = { ...POSE_STAND };
  for (const k of Object.keys(p)) out[k] = lerp(POSE_STAND[k] || 0, p[k], env);
  return out;
}
// 大窗里武生往右让开多少（舞台坐标，大窗里缩成约 0.58 倍）：踢出去的脚尖也碰不到左边那段话最长的一行。
// Z3 里随大窗缩小一起挪过去，Z4 随大窗放大挪回片头的站位，两头的镜头接口不跳
const SHIFT = 280;
function z3Stage(c, ctx, u, pose, dx) {
  const inn = ramp(u, Z3_IN[0], Z3_IN[1], EASE.settle), rods = ramp(u, Z3_IN[1] - 0.5, Z3_IN[1] + 0.5, EASE.enter);
  const r = stage(c, ctx, { pose, d: 0.62 * (1 - inn), alpha: clamp(inn * 1.6), root: { ...STAND, x: STAND.x + dx } });
  if (rods <= 0) return;
  const off = 520 * (1 - rods);
  for (const key of ['neck', 'handFront', 'handBack']) { const top = project(r.anchors[key], r.m, r.L); rod(c, [top[0], top[1] + off], [ROD_FOOT[key][0] + dx, ROD_FOOT[key][1] + off]); }
}
function drawZ3(c, ctx, u) {
  const k = ramp(u, Z3_SHRINK[0], Z3_SHRINK[1], EASE.draw), R = winRect(k), pose = bigPose(ctx.t, ramp(u, 3.2, 4.8, EASE.sine));
  if (k > 0) wall(c, ctx, R, ramp(u, 3.0, 4.7, EASE.sine));
  const dx = SHIFT * ramp(u, Z3_SHRINK[0], Z3_SHRINK[1], EASE.draw);
  bigWindow(c, ctx, R, k, g => z3Stage(g, ctx, u, pose, dx));
  // 收尾那段话：四行，整块在大窗里竖着居中，按实际秒逐字打出来，打完停着，到时候淡出；停留由 plan.js 的 hold 拉够
  if (u < Z3W[0]) return;
  const out = 1 - ramp(u, Z3W[1] - 0.4, Z3W[1], EASE.sine), r = toReal(Z3S, u) - toReal(Z3S, Z3W[0]), n = Z3_KEYS.filter(at => at <= r).length;
  if (out <= 0 || !n) return;
  const lines = [], s = tx('Z3', 'd'); let i = 0;
  for (const br of Z3_BREAK) { const j = s.indexOf(br, i) + br.length; lines.push(s.slice(i, j)); i = j; }
  lines.push(s.slice(i));
  const { x, size, lh, gap, cy } = Z3_TXT, h = (lines.length - 1) * lh + gap, y0 = cy - h / 2 + size * 0.35, tr = 0.02;
  let off = 0, caret = null;
  lines.forEach((l, k) => {
    const len = [...l].length, m = clamp(n - off, 0, len), y = y0 + k * lh + (k >= Z3_PARA ? gap : 0); off += len;
    if (!m) return;
    text(c, l, x, y, { size, color: C.ink, tracking: tr, alpha: out, p: m / len });
    caret = [x + measure(c, [...l].slice(0, m).join(''), size, 'kai', tr) + 4, y];
  });
  const done = Z3_KEYS.at(-1) + 0.12, blink = r < done || ((r - done) % 0.36) < 0.2;
  if (caret && blink) { c.fillStyle = rgba(C.ink, 0.85 * out); c.fillRect(caret[0], caret[1] - size * 0.82, 2, size * 0.98); }
}

// ---------- Z4 片名 ----------
// 大窗放大回满屏的亮子，设备墙被它盖过去；武生收回片头那个站姿，回到片头那个机位（灯在它身后）。
// 一句收尾，片名落在静处（版式同 A3），然后暗回第 0 帧那片黑。
const Z4_GROW = [0.2, 2.2];
function drawZ4(c, ctx, u) {
  const D = SEQ.shots.find(s => s.id === 'Z4').dur;
  const k = 1 - ramp(u, Z4_GROW[0], Z4_GROW[1], EASE.draw), R = winRect(k), pose = bigPose(ctx.t, 1 - ramp(u, 0, 2.0, EASE.sine));
  if (k > 0) wall(c, ctx, R, 1 - ramp(u, 0.6, 2.0, EASE.sine));
  const dx = SHIFT * (1 - ramp(u, 0, 2.0, EASE.sine)), foot = key => ({ alpha: 1, foot: [ROD_FOOT[key][0] + dx, ROD_FOOT[key][1]] });
  bigWindow(c, ctx, R, k, g => stage(g, ctx, { pose, root: { ...STAND, x: STAND.x + dx }, rods: { neck: foot('neck'), handFront: foot('handFront'), handBack: foot('handBack') } }));
  text(c, tx('Z4', 'a'), 150, 770, { size: 40, color: C.ink, tracking: 0.04, p: ramp(u, 2.5, 4.8, EASE.linear) });
  const inn = ramp(u, 4.6, 6.0, EASE.sine);
  if (inn > 0) {
    text(c, tx('Z4', 'end'), 150, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: inn, p: ramp(u, 4.6, 5.8, EASE.linear) });
    text(c, tx('Z4', 'endSub'), 154, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: inn * ramp(u, 5.4, 6.6, EASE.sine) });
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
