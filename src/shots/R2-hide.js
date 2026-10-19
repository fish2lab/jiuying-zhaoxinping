// 三 · 皮（R2a）：一张驴皮走完七道工序
//
// R2t（3.4 秒）：R1f 推到织纹、亮子占满全屏时，正中出标题「望奎县皮影戏的制作工艺」，作这一大段的转场。
// R2a（设计 36 秒，一个不切的长镜头）：选皮 → 制皮 → 画稿 → 镂刻 → 涂彩 → 熨平 → 缀结合成。
// 暗屋里一副木绷架正对镜头，皮用绳绷在框上，灯在皮后面：厚皮深褐几乎不透，刮薄后透出琥珀色。
// 右侧一直挂着读数：工序 n/7、刀口计数、皮厚。七道工序的名称与顺序照《人民日报》2023 引望奎皮影雕刻艺人张淑荣，
// 字幕逐字用 text.s1–s7。
// 接口：开头接 R1f 的织纹——推得很近的、被灯照亮的那一片亮退下去，镜头从皮的纤维里往后拉出整副绷架；
// 结尾接 R3a——镜头推进框里，让绷架上那个影人落到 R3a 亮子上同一个站位、同一个大小，再化成整块亮子。
// 原来的 R2b「望奎的刀法」（两块样片并排）只有参考海报一个出处，2026-10-19 撤掉，刀法的事并进镂刻那一句。
import { clamp, lerp, ramp, win, logLerp, EASE } from '../engine/time.js';
import { C, W, rgba, mixHex } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById, shotById } from '../plan.js';
import { SHEET, LIGHT, FRAME, PUPPET, ROOTX, hideCraft, roomSpill, backlight, stretcher, laces, knots, joints, rodEnds, holeCenter, NCUT } from '../art/R2-hide.js';
import { knife, scraper, pen, brush, iron, needle } from '../art/R2-tools.js';
import { LINE, LINE_SOFT, caption } from '../art/bench.js';
import { flame } from '../engine/light.js';
import { overlay } from '../engine/paint.js';
import { STAND } from '../art/stage.js';
import { r3aStart } from './R3-rods.js';

const SEQ = seqById('R2'), T = shotStarts(SEQ);
const tx = (shot, key) => shotById(shot).text[key];

// ---------- 七道工序的时间表（段内秒） ----------
const STEP = [
  [0.0, 2.4, '选皮'], [2.4, 7.4, '制皮'], [7.4, 13.4, '画稿'], [13.4, 21.4, '镂刻'],
  [21.4, 27.0, '涂彩'], [27.0, 30.8, '熨平'], [30.8, 36.0, '缀结合成'],
];
const CUT0 = STEP[3][0], CUT1 = STEP[3][1];
const process = tau => { let n = 1; for (let i = 0; i < 7; i++) if (tau >= STEP[i][1] - 1e-4) n = i + 2; n = clamp(n, 1, 7); return { n, name: STEP[n - 1][2] }; };
const cutP = tau => tau <= CUT0 ? 0 : tau >= CUT1 ? 1 : (tau - CUT0) / (CUT1 - CUT0);
const SWEEP = [[21.8, 22.9], [23.0, 24.1], [24.2, 25.3], [25.4, 26.6]];

// 皮的每一样状态都只由 tau 算出来
function hideState(tau) {
  const holeP = NCUT() * (tau <= CUT0 ? 0 : tau >= CUT1 ? 1 : EASE.draw(cutP(tau)));
  return {
    k: 0.62 + 0.38 * ramp(tau, 0.15, 1.6, EASE.settle),
    soak: ramp(tau, 0.3, 2.2, EASE.sine),
    thin: ramp(tau, 2.6, 7.0, EASE.draw),
    drag: ramp(tau, 2.6, 6.6, EASE.draw),
    wrinkle: 1 - ramp(tau, 27.2, 29.4, EASE.settle),
    lineP: tau < STEP[2][0] ? 0 : ramp(tau, 7.9, 12.9, EASE.draw),
    holeP,
    colors: SWEEP.map(([a, b]) => ramp(tau, a, b, EASE.draw)),
    cut: ramp(tau, 31.0, 33.4, EASE.draw),
    knots: ramp(tau, 33.6, 34.8, EASE.sine),
  };
}

// ---------- 右侧读数：等宽字，不加底板 ----------
function readout(c, tau, st) {
  const a = ramp(tau, 0.5, 1.5, EASE.sine); if (a <= 0) return;
  const { n, name } = process(tau), N = NCUT(), cnt = Math.round(st.holeP), gx = FRAME.x + FRAME.w + 92;
  c.save(); c.globalAlpha *= a; c.strokeStyle = LINE_SOFT(1.4); c.lineWidth = 1;
  c.beginPath(); c.moveTo(gx - 28, 130); c.lineTo(gx - 28, 470); c.stroke(); c.restore();
  label(c, '工序', gx, 156, { size: 20, color: C.boneSoft, alpha: a });
  label(c, `${n}/7`, gx - 4, 232, { size: 64, color: C.lamp, alpha: a });
  text(c, name, gx, 290, { size: 34, color: C.bone, alpha: a, tracking: 0.06 });
  c.save(); c.globalAlpha *= a;
  for (let i = 0; i < 7; i++) { c.fillStyle = i < n ? C.lamp : LINE(1); c.fillRect(gx + i * 30, 322, 22, i < n ? 3 : 1); }
  c.restore();
  label(c, '刀口', gx, 384, { size: 20, color: C.boneSoft, alpha: a });
  label(c, `${String(cnt).padStart(2, '0')}/${N}`, gx + 70, 384, { size: 20, color: cnt >= N ? C.lamp : C.bone, alpha: a });
  label(c, '皮厚', gx, 434, { size: 20, color: C.boneSoft, alpha: a });
  const w = 150 * (1 - 0.72 * st.thin);
  c.save(); c.globalAlpha *= a; c.strokeStyle = LINE(1.4); c.lineWidth = 1; c.strokeRect(gx + 70.5, 422.5, 150, 10);
  c.fillStyle = mixHex(C.hideThick, C.lamp, st.thin); c.fillRect(gx + 72, 424, w - 3, 7); c.restore();
}

// ---------- R2a ----------
// tau 是设计秒；real 是镜内实际秒（开头拉镜、结尾推镜按实际秒走，和设计秒的压缩无关）
// 结尾推镜：绷架上那个影人（根在 ROOTX, PUPPET.y，比例 PUPPET.s）推到 R3a 的站位（STAND）上
const ZEND = STAND.s / PUPPET.s;
function drawR2a(c, tau, t, real, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, 1080);
  const st = hideState(tau), p = process(tau), f = flame(t);
  // 开头：从皮的纤维里往后拉（2.8 倍 → 1 倍，围着灯在皮上的那一点）；结尾：推到 R3a 的站位
  const zin = ramp(real, 0, 2.0, EASE.settle), zout = ramp(real, END_R - 2.0, END_R - 0.4, EASE.draw);
  const k0 = logLerp(2.8, 1, zin), k1 = logLerp(1, ZEND, zout);
  c.save();
  if (zin < 1) { c.translate(LIGHT.x, LIGHT.y); c.scale(k0, k0); c.translate(-LIGHT.x, -LIGHT.y); }
  if (zout > 0) { c.translate(lerp(ROOTX, STAND.x, zout), lerp(PUPPET.y, STAND.y, zout)); c.scale(k1, k1); c.translate(-ROOTX, -PUPPET.y); }
  roomSpill(c, LIGHT.x, LIGHT.y, 1000, 0.2 * st.k * f.k);
  backlight(c, st.cut * f.k);
  stretcher(c, 1);
  hideCraft(c, st);
  laces(c, 1 - st.cut);
  knots(c, st.knots);
  tool(c, tau, st, p.n);
  rodsIn(c, tau);
  c.restore();
  const hud = 1 - zout;
  c.save(); c.globalAlpha = hud;
  readout(c, tau, st);
  caption(c, tx('R2a', 's' + p.n), win(tau, STEP[p.n - 1][0] + 0.15, STEP[p.n - 1][1] - 0.15, 0.4));
  label(c, tx('R2a', 'src'), W - 120, 1062, { size: 15, color: rgba(C.bone, 0.4), align: 'right', alpha: ramp(tau, 2.0, 3.0, EASE.sine) });
  c.restore();
  // R1f 推到织纹那一片亮：开头 0.8 秒退下去
  const glow = 1 - ramp(real, 0, 0.8, EASE.sine);
  if (glow > 0) { c.fillStyle = rgba(C.cloth, glow); c.fillRect(0, 0, W, 1080); }
  // 结尾化成 R3a 的第一帧：整块亮子上同一个影人
  overlay(c, ctx, g => r3aStart(g, ctx), { alpha: ramp(real, END_R - 0.75, END_R - 0.05, EASE.sine) });
}
const END_R = 25;

// 每道工序里动的那把家伙。a 是柄的朝向
function tool(c, tau, st, n) {
  if (n === 2 && st.drag > 0 && st.drag < 1) {
    const x = SHEET.x + lerp(-60, SHEET.w + 60, st.drag) - 6, y = SHEET.y + SHEET.h * (0.5 + 0.28 * Math.sin(tau * 3.4));
    scraper(c, x, y, Math.PI + 0.35, { alpha: ramp(st.drag, 0, 0.04) * (1 - ramp(st.drag, 0.95, 1)) });
  } else if (n === 3) {
    const u = ramp(tau, 7.9, 12.9, EASE.draw), N = NCUT() + 8;
    if (u > 0 && u < 1) { const at = holeCenter(clamp(Math.floor(u * N) - 8, 0, NCUT() - 1)); pen(c, at[0] + 10, at[1] - 6, -0.95); }
  } else if (n === 4) {
    const cp = cutP(tau);
    if (cp > 0 && cp < 1) {
      const i = clamp(Math.floor(cp * NCUT()), 0, NCUT() - 1), at = holeCenter(i), local = clamp(cp * NCUT() - i);
      knife(c, at[0] + 4 * Math.sin(Math.PI * 2 * local), at[1] - 4 * Math.cos(Math.PI * 2 * local), -0.85);
    }
  } else if (n === 5) {
    const cols = [C.red, C.yellow, C.green, C.black];
    for (let i = 0; i < 4; i++) {
      const u = ramp(tau, SWEEP[i][0], SWEEP[i][1], EASE.linear);
      if (u > 0 && u < 1) brush(c, lerp(SHEET.x + 140, SHEET.x + SHEET.w - 160, u), SHEET.y + SHEET.h * (0.32 + i * 0.14), Math.PI + 0.55, cols[i]);
    }
  } else if (n === 6) {
    const u = ramp(tau, 27.2, 29.4, EASE.draw);
    if (u > 0 && u < 0.995) iron(c, lerp(SHEET.x + 120, SHEET.x + SHEET.w - 120, u), SHEET.y + SHEET.h * 0.62, 0, { hot: 1 - u * 0.5, alpha: ramp(u, 0, 0.05) * (1 - ramp(u, 0.93, 0.995)) });
  } else if (n === 7) {
    const u = ramp(tau, 33.6, 34.9, EASE.draw);
    if (u > 0 && u < 1) {
      const list = joints().map(j => j.at), i = clamp(Math.floor(u * list.length), 0, list.length - 1), at = list[i];
      needle(c, at[0], at[1], -0.8);
    }
  }
}

// 三根签装上去：暗竹杆，骨色细线勾边
function rodsIn(c, tau) {
  const a = ramp(tau, 34.9, 35.9, EASE.draw); if (a <= 0) return;
  const rj = rodEnds(), foot = { neck: [rj.neck[0] + 34, 1110], handFront: [rj.handFront[0] - 64, 1130], handBack: [rj.handBack[0] + 76, 1120] };
  c.save(); c.lineCap = 'round';
  for (const key of ['neck', 'handFront', 'handBack']) {
    const top = rj[key], fo = foot[key], end = [lerp(top[0], fo[0], a), lerp(top[1], fo[1], a)];
    c.strokeStyle = LINE(2); c.lineWidth = 9; c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(end[0], end[1]); c.stroke();
    c.strokeStyle = C.night2; c.lineWidth = 6.6; c.stroke();
    c.fillStyle = C.black; c.beginPath(); c.arc(top[0], top[1], 4.5, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// 七道工序按设计秒（36）写，前 24 秒实际秒里走完（每实际秒 1.5 设计秒），最后 1 秒停在缀结合成上推镜、化进 R3a。
// 只缩放动画用的时间，ctx.t（全片时间，灯焰、呼吸）不动。
// ---------- R2t 制作工艺：R1f 推到织纹之后满屏一片亮，正中出这一大段的标题，退掉后 R2a 再从这片亮里拉出绷架 ----------
function drawR2t(c, u) {
  c.fillStyle = C.cloth; c.fillRect(0, 0, W, 1080);
  const a = ramp(u, 0.3, 1.0, EASE.sine) * (1 - ramp(u, 2.75, 3.3, EASE.sine));
  if (a > 0) text(c, tx('R2t', 't'), W / 2, 566, { size: 72, color: C.ink, align: 'center', tracking: 0.12, alpha: a });
}

export function drawR2(c, tau, ctx) {
  if (tau < T.R2a) return drawR2t(c, tau);
  const t = ctx?.t ?? tau, real = tau - T.R2a;
  return drawR2a(c, Math.min(36, real * 1.5), t, real, ctx);
}
