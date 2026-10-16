// 四 · 皮（R2）：一张驴皮走完七道工序
//
// R2a（36s，一个不切的长镜头）：选皮 → 制皮 → 画稿 → 镂刻 → 涂彩 → 熨平 → 缀结合成。
// 暗屋里一副木绷架正对镜头，皮用绳绷在框上，灯在皮后面：厚皮深褐几乎不透，刮薄后透出琥珀色。
// 右侧一直挂着读数：工序 n/7、刀口计数、皮厚。七道工序的名称与顺序照镜头表
// （《人民日报》2023 引望奎艺人张淑荣），字幕逐字用 text.s1–s7。
//
// R2b（10s）：同一块皮刻两遍并排对着灯。左边望奎（刀大、孔少、留皮多），右边南方一派（细密成花）。
// 不评优劣。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, rgba, mixHex } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById } from '../plan.js';
import { SHEET, LIGHT, FRAME, hideCraft, roomSpill, backlight, stretcher, laces, knots, joints, rodEnds, holeCenter, NCUT, cutStyle, NHOLES } from '../art/R2-hide.js';
import { knife, scraper, pen, brush, iron, needle } from '../art/R2-tools.js';
import { LINE, LINE_SOFT, caption } from '../art/bench.js';
import { flame } from '../engine/light.js';

const SEQ = seqById('R2'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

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
  c.save(); c.globalAlpha = a; c.strokeStyle = LINE_SOFT(1.4); c.lineWidth = 1;
  c.beginPath(); c.moveTo(gx - 28, 130); c.lineTo(gx - 28, 470); c.stroke(); c.restore();
  label(c, '工序', gx, 156, { size: 20, color: C.boneSoft, alpha: a });
  label(c, `${n}/7`, gx - 4, 232, { size: 64, color: C.lamp, alpha: a });
  text(c, name, gx, 290, { size: 34, color: C.bone, alpha: a, tracking: 0.06 });
  c.save(); c.globalAlpha = a;
  for (let i = 0; i < 7; i++) { c.fillStyle = i < n ? C.lamp : LINE(1); c.fillRect(gx + i * 30, 322, 22, i < n ? 3 : 1); }
  c.restore();
  label(c, '刀口', gx, 384, { size: 20, color: C.boneSoft, alpha: a });
  label(c, `${String(cnt).padStart(2, '0')}/${N}`, gx + 70, 384, { size: 20, color: cnt >= N ? C.lamp : C.bone, alpha: a });
  label(c, '皮厚', gx, 434, { size: 20, color: C.boneSoft, alpha: a });
  const w = 150 * (1 - 0.72 * st.thin);
  c.save(); c.globalAlpha = a; c.strokeStyle = LINE(1.4); c.lineWidth = 1; c.strokeRect(gx + 70.5, 422.5, 150, 10);
  c.fillStyle = mixHex(C.hideThick, C.lamp, st.thin); c.fillRect(gx + 72, 424, w - 3, 7); c.restore();
}

// ---------- R2a ----------
function drawR2a(c, tau, t) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, 1080);
  const st = hideState(tau), p = process(tau), f = flame(t);
  roomSpill(c, LIGHT.x, LIGHT.y, 1000, 0.2 * st.k * f.k);
  backlight(c, st.cut * f.k);
  stretcher(c, 1);
  hideCraft(c, st);
  laces(c, 1 - st.cut);
  knots(c, st.knots);
  tool(c, tau, st, p.n);
  rodsIn(c, tau);
  readout(c, tau, st);
  caption(c, tx('R2a', 's' + p.n), win(tau, STEP[p.n - 1][0] + 0.15, STEP[p.n - 1][1] - 0.15, 0.4));
}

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

// ---------- R2b：两种刀法 ----------
function drawR2b(c, u, t) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, 1080);
  const enter = ramp(u, 0.15, 1.4, EASE.enter), f = flame(t);
  const LO = [270, 200], RO = [1130, 200], cx = [LO[0] + 260, RO[0] + 260];
  roomSpill(c, cx[0], 460, 620, 0.16 * f.k); roomSpill(c, cx[1], 460, 620, 0.16 * f.k);
  const wc = ramp(u, 1.6, 3.4, EASE.draw), sc = ramp(u, 1.9, 4.9, EASE.draw);
  cutStyle(c, 'wang', [lerp(LO[0] - 60, LO[0], enter), LO[1]], 1, { carve: wc, alpha: enter });
  cutStyle(c, 'south', [lerp(RO[0] + 60, RO[0], enter), RO[1]], 1, { carve: sc, alpha: enter });
  const la = ramp(u, 0.6, 1.6, EASE.sine);
  text(c, '望奎', cx[0], 196, { size: 34, color: C.bone, align: 'center', alpha: la, tracking: 0.1 });
  text(c, '南方一派', cx[1], 196, { size: 34, color: C.bone, align: 'center', alpha: la, tracking: 0.1 });
  label(c, `刀口 ${Math.round(wc * NHOLES.wang)}`, cx[0], 742, { size: 20, color: C.boneSoft, align: 'center', alpha: la });
  label(c, `刀口 ${Math.round(sc * NHOLES.south)}`, cx[1], 742, { size: 20, color: C.boneSoft, align: 'center', alpha: la });
  c.save(); c.globalAlpha = la; c.strokeStyle = LINE_SOFT(1.4); c.lineWidth = 1; c.beginPath(); c.moveTo(W / 2, 220); c.lineTo(W / 2, 720); c.stroke(); c.restore();
  caption(c, tx('R2b', 'a'), win(u, 1.2, 9.8, 0.4));
  label(c, tx('R2b', 'note'), W - 120, 1058, { size: 15, color: rgba(C.bone, 0.4), align: 'right', alpha: ramp(u, 4.5, 5.6, EASE.sine) });
}

// 重排后每镜都短了，下面两个函数里的秒数还是按设计时长（R2a 36、R2b 10）写的，
// 所以在入口把段内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
// 只缩放动画用的时间，ctx.t（全片时间，灯焰、呼吸）不动。
const K_A = 36 / 18, K_B = 10 / 6;
export function drawR2(c, tau, ctx) {
  const t = ctx?.t ?? tau;
  if (tau < T.R2b) return drawR2a(c, tau * K_A, t);
  return drawR2b(c, (tau - T.R2b) * K_B, t);
}
