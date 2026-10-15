// 四 · 皮（R2）：一张驴皮走完七道工序
//
// R2a（36s，一个不切的长镜头）：选皮 → 制皮 → 画稿 → 镂刻 → 涂彩 → 熨平 → 缀结合成。
// 灯在皮后面，皮从厚到薄；右上角一直挂着工序读数和刀口计数。七道工序的名称与顺序照镜头表
// （《人民日报》2023 引望奎艺人张淑荣），字幕逐字用 text.s1–s7。
//
// R2b（10s）：同一个部位刻两遍并排。左边望奎（线粗、留白多、孔大），右边南方一派（线细、镂空密）。
// 不评优劣。
import { clamp, lerp, ramp, win, EASE, TAU } from '../engine/time.js';
import { C, W, H, rgba, mixHex } from '../engine/tokens.js';
import { text, label, addPoly, strokeOutline } from '../engine/paint.js';
import { shotStarts, seqById } from '../plan.js';
import { SHEET, litSheet, hideCraft, holesLight, scraps, figure, joints, rodEnds, holeCenter, holeR, NCUT, cutStyle } from '../art/R2-hide.js';
import { knife, scraper, pen, brush, iron, needle } from '../art/R2-tools.js';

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

// 皮的每一样状态都只由 tau 算出来
function hideState(tau) {
  const thin = ramp(tau, 1.4, 7.0, EASE.draw);
  const drag = ramp(tau, 2.6, 6.6, EASE.draw);
  const wrinkle = 1 - ramp(tau, 27.2, 29.4, EASE.settle);
  const lineP = tau < STEP[2][0] ? 0 : ramp(tau, 7.9, 12.9, EASE.draw);
  const cut = cutP(tau);
  const holeP = NCUT() * (tau <= CUT0 ? 0 : tau >= CUT1 ? 1 : EASE.draw(cut));
  const sw = [[21.8, 22.9], [23.0, 24.1], [24.2, 25.3], [25.4, 26.6]];
  const colors = sw.map(([a, b]) => ramp(tau, a, b, EASE.draw));
  const reveal = ramp(tau, 31.0, 34.6, EASE.draw);
  const knots = ramp(tau, 34.4, 35.4, EASE.sine);
  return { thin, drag, wrinkle, lineP, holeP, colors, reveal, knots };
}

// ---------- 右上角读数 ----------
function readout(c, tau, st) {
  const a = ramp(tau, 0.5, 1.5, EASE.sine); if (a <= 0) return;
  const { n, name } = process(tau), cnt = Math.round(st.holeP), gx = 1494, N = NCUT();
  c.save(); c.globalAlpha = a; c.strokeStyle = rgba(C.ink, 0.24); c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(gx - 30, 118); c.lineTo(gx - 30, 392); c.stroke(); c.restore();
  text(c, '工序', gx, 150, { size: 24, color: C.inkSoft, alpha: a });
  label(c, `${n}/7`, gx - 4, 226, { size: 74, color: C.lampDeep, alpha: a });
  text(c, name, gx, 286, { size: 36, color: C.ink, alpha: a, tracking: 0.06 });
  // 七格进度标记
  for (let i = 0; i < 7; i++) {
    const x = gx + i * 34, on = i < n;
    c.save(); c.globalAlpha = a * (on ? 0.95 : 0.3); c.fillStyle = on ? C.lampDeep : C.ink;
    c.fillRect(x, 320, 22, on ? 8 : 2.5); c.restore();
  }
  // 刀口计数
  text(c, '刀口', gx, 386, { size: 20, color: C.inkSoft, alpha: a });
  label(c, `${String(cnt).padStart(2, '0')} / ${N}`, gx + 56, 386, { size: 20, color: st.holeP >= NCUT() - 1e-6 ? C.lampDeep : C.ink, alpha: a });
  // 皮厚：厚处暗、条长；薄处亮、条短
  text(c, '皮厚', gx, 424, { size: 20, color: C.inkSoft, alpha: a });
  const w = 150 * (1 - 0.7 * st.thin);
  c.save(); c.globalAlpha = a;
  c.fillStyle = rgba(C.ink, 0.16); c.fillRect(gx + 56, 416, 150, 9);
  const gg = c.createLinearGradient(gx + 56, 0, gx + 56 + w, 0);
  gg.addColorStop(0, mixHex(C.hideThick, C.lamp, st.thin)); gg.addColorStop(1, mixHex(C.hideThick, C.lampHot, st.thin));
  c.fillStyle = gg; c.fillRect(gx + 56, 416, w, 9); c.restore();
}

// ---------- R2a ----------
function drawR2a(c, tau) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const st = hideState(tau), p = process(tau);
  // 上一段（亮子）结束时布已经亮着，这里不要从黑场重新点灯
  litSheet(c, 0.62 + 0.38 * ramp(tau, 0.15, 1.6, EASE.settle), 1);
  hideCraft(c, { ...st, reveal: 1, alpha: 1 });
  holesLight(c, st.holeP, { alpha: 0.9 });
  if (tau > 2.4) scraps(c, ramp(tau, 3.0, 6.8, EASE.draw) * (1 - ramp(tau, 20, 22, EASE.sine) * 0.5));
  tool(c, tau, st, p.n);
  if (st.reveal > 0) {
    figure(c, { reveal: st.reveal, knots: st.knots, pompom: ramp(tau, 31.4, 33.0, EASE.sine), glow: ramp(tau, 31, 34, EASE.draw) });
    rodsIn(c, tau);
  }
  readout(c, tau, st);
  text(c, tx('R2a', 's' + p.n), W / 2, 1008, { size: 40, color: C.ink, align: 'center', tracking: 0.05, alpha: win(tau, STEP[p.n - 1][0] + 0.15, STEP[p.n - 1][1] - 0.15, 0.4) });
}

// 每道工序里动的那把家伙
function tool(c, tau, st, n) {
  if (n === 1 || n === 2) {
    const u = ramp(tau, 2.6, 6.6, EASE.draw);
    if (u > 0 && u < 1) scraper(c, lerp(SHEET.x + 60, SHEET.x + SHEET.w - 90, u), SHEET.y + 62, -0.28, { s: 1.15, alpha: 0.95 });
  } else if (n === 3) {
    const u = ramp(tau, 7.9, 12.9, EASE.draw), N = NCUT() + 8;
    if (u > 0 && u < 1) {
      const i = clamp(Math.floor(u * N) - 8, 0, NCUT() - 1), at = holeCenter(i);
      pen(c, at[0] + 30, at[1] - 44, 0.95, { s: 1.2 });
    }
  } else if (n === 4) {
    const cp = cutP(tau);
    if (cp > 0 && cp < 1) {
      const i = clamp(Math.floor(cp * NCUT()), 0, NCUT() - 1), at = holeCenter(i), local = clamp(cp * NCUT() - i);
      knife(c, at[0] - 12, at[1] - 8, -0.9, { s: 1.05, alpha: 0.5 + 0.5 * Math.sin(Math.PI * local) });
    }
  } else if (n === 5) {
    const sw = [[21.8, 22.9], [23.0, 24.1], [24.2, 25.3], [25.4, 26.6]], cols = [C.red, C.yellow, C.green, C.black];
    for (let i = 0; i < 4; i++) {
      const u = ramp(tau, sw[i][0], sw[i][1], EASE.linear);
      if (u > 0 && u < 1) brush(c, lerp(SHEET.x + 90, SHEET.x + SHEET.w - 110, u), SHEET.y + SHEET.h * (0.32 + i * 0.14), -0.35, cols[i], { s: 1.25 });
    }
  } else if (n === 6) {
    const u = ramp(tau, 27.2, 29.4, EASE.draw);
    if (tau > 27.0 && u < 0.995) iron(c, lerp(SHEET.x + 80, SHEET.x + SHEET.w - 130, u), SHEET.y + SHEET.h * 0.5, 0.04, { s: 1.0, hot: clamp(u) });
  } else if (n === 7) {
    const u = ramp(tau, 34.4, 35.8, EASE.draw);
    if (tau > 34.2 && u < 1) {
      const rj = rodEnds(), list = joints().map(j => j.at).concat([rj.neck, rj.handFront, rj.handBack]);
      const i = clamp(Math.floor(u * list.length), 0, list.length - 1), at = list[i];
      needle(c, at[0], at[1], -1.15, { s: 0.85, alpha: 0.95 });
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.7 * Math.sin(Math.PI * u);
      c.fillStyle = rgba(C.lampHot, 0.55); c.beginPath(); c.arc(at[0], at[1], 13, 0, TAU); c.fill(); c.restore();
    }
  }
}

// 三根签装上去
function rodsIn(c, tau) {
  const a = ramp(tau, 35.2, 35.95, EASE.draw); if (a <= 0) return;
  const rj = rodEnds(), foot = { neck: [rj.neck[0] + 34, 1254], handFront: [rj.handFront[0] - 64, 1302], handBack: [rj.handBack[0] + 76, 1282] };
  for (const key of ['neck', 'handFront', 'handBack']) {
    const top = rj[key], f = foot[key], end = [lerp(top[0], f[0], a), lerp(top[1], f[1], a)];
    const pts = [top, [lerp(top[0], end[0], 0.5), lerp(top[1], end[1], 0.5)], end];
    c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.95;
    const gr = c.createLinearGradient(top[0], top[1], f[0], f[1]); gr.addColorStop(0, rgba('#2a2018', 0.95)); gr.addColorStop(1, rgba('#2a2018', 0.4));
    c.fillStyle = gr; c.fill(addPoly(new Path2D(), strokeOutline(pts, u => lerp(6, 12, u)))); c.restore();
  }
}

// ---------- R2b：两种刀法 ----------
function drawR2b(c, u) {
  c.fillStyle = C.night2; c.fillRect(0, 0, W, H);
  const enter = ramp(u, 0.15, 1.4, EASE.enter), carve = ramp(u, 1.6, 4.6, EASE.draw), stroke = ramp(u, 3.4, 4.8, EASE.sine);
  const S = 1.02, LO = [216, 224], RO = [1182, 224];
  c.save(); c.globalAlpha = ramp(u, 0.4, 1.2, EASE.sine) * 0.22; c.strokeStyle = C.bone; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(W / 2, 200); c.lineTo(W / 2, 748); c.stroke(); c.restore();
  cutStyle(c, 'wang', [lerp(LO[0] - 80, LO[0], enter), LO[1]], S, { carve, reveal: stroke });
  cutStyle(c, 'south', [lerp(RO[0] + 80, RO[0], enter), RO[1]], S, { carve, reveal: stroke });
  const la = ramp(u, 0.6, 1.6, EASE.sine);
  text(c, '望奎', LO[0], 190, { size: 34, color: C.bone, alpha: la, tracking: 0.1 });
  text(c, '南方一派', RO[0], 190, { size: 34, color: C.bone, alpha: la, tracking: 0.1 });
  text(c, tx('R2b', 'a'), W / 2, 896, { size: 42, color: C.bone, align: 'center', tracking: 0.04, alpha: win(u, 1.2, SEQ.shots[1].dur - 0.2, 0.4) });
  label(c, tx('R2b', 'note'), W - 150, 1006, { size: 15, color: rgba(C.bone, 0.4), align: 'right', alpha: ramp(u, 4.5, 5.6, EASE.sine) });
}

export function drawR2(c, tau, ctx) {
  void ctx;
  if (tau < T.R2b) return drawR2a(c, tau);
  return drawR2b(c, tau - T.R2b);
}
