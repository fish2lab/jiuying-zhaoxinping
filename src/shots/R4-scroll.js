// 六 · 卷（R4a–R4d）。没有录音的年代，一出戏靠一份谱重演。
//
// R4a 影卷与剧目：一页手抄影卷竖排，字密；灯下一个人照着一行一行唱；右边浮出望奎常演的几本戏名。
// R4b 两合水：两条旋律线从左右流来，一条平一条花，在中间并成一条（示意，不是记谱）。
// R4c 三请樊梨花：全片唯一热闹的一段。樊梨花披甲出场，马鞭一扬，身后旗子翻成一片，锣鼓全上。
// R4d 谱：影卷的一页和一段代码并排，两种竖行。
//
// 影人是新角色（src/puppet/r4-fan.js，披甲女将），复用 wusheng 的画法与投影，不改它。
// 待机的小动作（灯焰、翎子、旗面翻动）按全片时间 ctx.t 走，段与段相接不跳。
import { clamp, lerp, ramp, win, EASE, rng } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer, strokeOutline, addPoly } from '../engine/paint.js';
import { cloth, flame, lampGlow, optics } from '../engine/light.js';
import { LAMP } from '../art/stage.js';
import { solveFan, drawFan, anchorFan, POSE_FAN, POSE_SING } from '../puppet/r4-fan.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R4'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const DUR = id => SEQ.shots.find(s => s.id === id).dur;

// 影卷的纸：暖白，边缘略旧。页内竖排的「字」是几笔短画，密处连成一片，远看就是一片手写小字。
const PAPER = { w: 700, h: 820 };
const PAD = 34, ROW = 32, COLG = 52;
// 十几种「字」的骨架，每笔是单元格里的一块 [x, y, w, h]（0..1）。抽样拼页，不做成同一个字。
const STROKES = [
  [[.08, .06, .84, .1], [.42, .06, .1, .72], [.5, .4, .16, .14]],
  [[.06, .48, .88, .1]],
  [[.26, .08, .1, .62], [.58, .18, .1, .62]],
  [[.08, .18, .84, .09], [.16, .45, .68, .09], [.08, .72, .84, .09]],
  [[.16, .14, .68, .09], [.16, .72, .68, .09], [.16, .14, .09, .67], [.75, .14, .09, .67]],
  [[.06, .42, .88, .09], [.44, .1, .1, .74]],
  [[.38, .06, .2, .13], [.18, .34, .64, .08], [.46, .44, .09, .46]],
  [[.28, .18, .18, .16], [.54, .4, .18, .16], [.34, .66, .18, .16]],
  [[.26, .12, .1, .32], [.26, .52, .1, .32], [.5, .12, .1, .74]],
  [[.22, .26, .09, .5], [.46, .12, .09, .64], [.7, .26, .09, .5], [.18, .68, .62, .09]],
  [[.1, .06, .8, .09], [.1, .06, .09, .5], [.5, .28, .12, .12]],
  [[.16, .1, .68, .1], [.16, .1, .1, .78], [.5, .5, .3, .1]],
];
// 一个字：由两三笔拼起来，笔画数、大小、位置都按种子错开，所以通篇不重样
function glyph(c, cx, cy, w, h, idx) {
  const R = rng(idx * 977 + 13), n = 2 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const tpl = STROKES[Math.floor(R() * STROKES.length)], k = 0.60 + R() * 0.40;
    const ox = (R() - 0.5) * w * 0.18, oy = (R() - 0.5) * h * 0.18, bw = 0.82 + R() * 0.36;
    for (const [x, y, rw, rh] of tpl) {
      const thin = rh < 0.14 && rw > 0.3;
      c.fillRect(cx + (x - 0.5) * w * k + ox, cy + (y - 0.5) * h * k + oy, rw * w * k * bw, thin ? h * 0.11 : rh * h * k);
    }
  }
}
function scrollPage(c, x0, y0, pw, ph, o = {}) {
  const { hand = 1, alpha = 1, seed = 5, cols = 10 } = o;
  const rows = Math.floor((ph - 2 * PAD) / ROW);
  c.save(); c.globalAlpha = alpha;
  // 纸
  const g = c.createLinearGradient(x0, y0, x0 + pw * 0.4, y0 + ph);
  g.addColorStop(0, '#eadbb9'); g.addColorStop(0.6, '#ddc99f'); g.addColorStop(1, '#cbb488');
  c.fillStyle = g; c.fillRect(x0, y0, pw, ph);
  c.strokeStyle = rgba(C.ink, 0.4); c.lineWidth = 2; c.strokeRect(x0 + 5, y0 + 5, pw - 10, ph - 10);
  c.strokeStyle = rgba(C.ink, 0.14); c.lineWidth = 1; c.strokeRect(x0 + 14, y0 + 14, pw - 28, ph - 28);
  c.save(); c.beginPath(); c.rect(x0 + PAD, y0 + PAD, pw - 2 * PAD, ph - 2 * PAD); c.clip();
  for (let ci = 0; ci < cols; ci++) {
    const cx = x0 + pw - PAD - COLG * (ci + 0.5);           // 竖排：自右向左
    const music = ci === cols - 1;                          // 最左一列是工尺谱
    c.strokeStyle = rgba(C.ink, 0.22); c.lineWidth = 1.2;   // 界行
    c.beginPath(); c.moveTo(cx + COLG / 2, y0 + PAD); c.lineTo(cx + COLG / 2, y0 + ph - PAD); c.stroke();
    for (let r = 0; r < rows; r++) {
      if (((ci * 53 + r * 29 + seed) % 41) === 0 && r > 1) continue;   // 偶尔空一个字
      const cx = x0 + pw - PAD - COLG * (ci + 0.5), cy = y0 + PAD + r * ROW + ROW * 0.5;
      const h1 = ((ci * 131 + r * 97 + seed) * 2654435761 % 997) / 997;
      const h2 = ((ci * 57 + r * 181 + seed) * 40503 % 883) / 883;
      const done = hand > 0 && (r + ci) / (rows + cols) < hand;        // hand：唱到哪一行
      c.fillStyle = rgba(C.ink, done ? 0.86 : 0.64);
      if (music) {
        c.beginPath(); c.arc(cx - COLG * 0.2, cy - ROW * 0.18, 3, 0, 6.2832); c.fill();
        c.beginPath(); c.arc(cx + COLG * 0.16, cy + ROW * 0.16, 3, 0, 6.2832); c.fill();
        c.lineWidth = 1.8; c.strokeStyle = rgba(C.ink, 0.72);
        c.beginPath(); c.moveTo(cx - COLG * 0.2, cy - ROW * 0.18); c.lineTo(cx + COLG * 0.16, cy + ROW * 0.16); c.stroke();
        c.fillStyle = rgba(C.ink, done ? 0.86 : 0.64);
      } else {
        glyph(c, cx, cy, COLG * 0.68, ROW * 0.78, ci * 37 + r * 11 + (seed | 0) * 101);
        if (h1 > 0.55) glyph(c, cx + COLG * 0.15, cy + ROW * 0.12, COLG * 0.28, ROW * 0.34, ci * 13 + r * 29 + 7);
        if (h2 > 0.7) glyph(c, cx - COLG * 0.13, cy - ROW * 0.13, COLG * 0.24, ROW * 0.30, ci * 41 + r * 5 + 23);
      }
    }
  }
  c.restore(); c.restore();
}
// 正在唱的那一行：一道暖光罩在那一列上，随唱词往下走
function sungLight(c, x0, y0, pw, ph, u, cols = 10) {
  if (u <= 0) return;
  const rows = Math.floor((ph - 2 * PAD) / ROW);
  const total = cols * rows, p = clamp(u) * total, ci = cols - 1 - Math.floor(p / rows), r = Math.floor(p % rows);
  if (ci < 0) return;
  const cx = x0 + pw - PAD - COLG * (ci + 0.5), cy = y0 + PAD + r * ROW + ROW * 0.5;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, COLG * 1.7);
  g.addColorStop(0, rgba(C.lampHot, 0.42)); g.addColorStop(0.42, rgba(C.lamp, 0.16)); g.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = g; c.fillRect(cx - COLG * 2, cy - 110, COLG * 4, 220);
  c.restore();
}

// 灯下唱影卷的人：一条剪影，双手把一页影卷捧在胸前照着唱（纸是浅色的，衬在黑剪影上）
function singer(c, x, y, s, t) {
  const bob = 3 * Math.sin(t * 0.8);
  c.save(); c.translate(x, y + bob); c.scale(s, s); c.fillStyle = '#0a0806';
  c.beginPath(); c.arc(0, -262, 46, 0, 6.2832); c.fill();                 // 头
  c.beginPath(); c.moveTo(-30, -302); c.lineTo(26, -302); c.lineTo(20, -286); c.lineTo(-26, -286); c.closePath(); c.fill();   // 瓜皮小帽
  c.beginPath(); c.moveTo(-58, -212); c.quadraticCurveTo(-96, -60, -104, 0); c.lineTo(96, 0);
  c.quadraticCurveTo(92, -140, 62, -214); c.closePath(); c.fill();        // 身子（长衫）
  c.save(); c.translate(-4, -176); c.rotate(-0.06 + 0.025 * Math.sin(t * 0.9));
  c.fillStyle = '#d8c39a'; c.fillRect(-98, -68, 200, 136);                 // 捧着的那一页
  c.fillStyle = rgba(C.ink, 0.66);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) {
    const q = ((i * 7 + j * 13) % 5) * 0.9;                        // 竖排小字：一列一列往下
    c.fillRect(-84 + i * 38 + (q % 2), -56 + j * 15, 11 + q, 9);
  }
  c.restore();
  c.fillStyle = '#0a0806'; c.fillRect(-108, -200, 36, 66); c.fillRect(80, -200, 36, 66);   // 两只手压在纸两边
  c.restore();
}

// ---------- R4a 影卷与剧目 ----------
function drawR4a(c, ctx, tau) {
  const u = tau - T.R4a, k = 0.92, f = flame(ctx.t);
  cloth(c, 620, 380, k * f.k, [0, 0, W, H], { spread: 1.6 });
  lampGlow(c, 282, 236, 250, 0.95 * ramp(u, -0.4, 0.6, EASE.sine), { tight: 0.5 });
  // 影卷：从右下方推上桌面
  const px = lerp(706, 648, EASE.enter(clamp(u / 2.4))), py = 66;
  const pAlpha = ramp(u, 0.1, 1.0, EASE.sine), z = lerp(0.96, 1, EASE.enter(clamp(u / 2.4)));
  c.save(); c.translate(px + PAPER.w / 2, py + PAPER.h / 2); c.scale(z, z); c.translate(-(px + PAPER.w / 2), -(py + PAPER.h / 2));
  scrollPage(c, px, py, PAPER.w, PAPER.h, { alpha: pAlpha, hand: ramp(u, 1.6, 12.4, EASE.linear) });
  sungLight(c, px, py, PAPER.w, PAPER.h, ramp(u, 1.6, 12.4, EASE.linear));   // 唱三遍
  c.restore();
  // 唱影卷的人站在纸前
  singer(c, 430, 1052, 1, ctx.t);
  // 剧目：一本一行，浮在左下角（纸和人都靠右，左边空出来）
  const names = tx('R4a', 'b').split('　').filter(Boolean);
  names.forEach((s, i) => {
    const t0 = 6.4 + i * 0.8, a = win(u, t0, 13.4, 0.5), y = 400 + i * 96;
    if (a > 0) text(c, s, 132, y, { size: 50, color: C.ink, alpha: a, tracking: 0.04, p: ramp(u, t0, t0 + 0.9, EASE.linear) });
  });
  text(c, tx('R4a', 'a'), CX, 1014, { size: 34, color: C.ink, align: 'center', tracking: 0.03, alpha: win(u, 0.7, 6.0, 0.5) });
}

// ---------- R4b 两合水 ----------
// 两条旋律线：一条走得平（冀东小调），一条绕得花（外调、杂牌子曲），在中间并成一条。
// 三条都在 (CX, MY) 会合：两条来线越靠近中间摆幅越小，合并线从中间摆开。
const MY = 540;
// 冀东小调：走得平。音高只在几处换，换完就停住，长音多。
const PIT = [0, 0, -1, 1, 1, 0, -1, -1, 0, 1, 0];
const lineA = (() => {
  const a = [];
  for (let i = 0; i <= 260; i++) {
    const u = i / 260, seg = u * (PIT.length - 1), k = Math.min(PIT.length - 2, Math.floor(seg)), f = seg - k;
    a.push([u * CX, MY + lerp(PIT[k] * 27, PIT[k + 1] * 27, f < 0.22 ? EASE.sine(f / 0.22) : 1)]);
  }
  return a;
})();
// 外调 · 杂牌子曲：绕得花。上下翻得勤，带小颤音，越靠近会合点摆得越小。
const lineB = (() => {
  const a = [];
  for (let i = 0; i <= 260; i++) {
    const u = i / 260, x = W - u * CX;
    a.push([x, MY + (46 * Math.sin(u * 19 + 1.1) + 16 * Math.sin(u * 47)) * (1 - u ** 3)]);
  }
  return a;
})();
// 两合水：并成的那一条，两条的性子都在（有长音，也有花）
const lineM = (() => {
  const a = [];
  for (let i = 0; i <= 260; i++) {
    const u = i / 260, x = CX + u * CX;
    a.push([x, MY + (20 * Math.sin(u * 9 + 0.7) + 7 * Math.sin(u * 31)) * (1 - (1 - u) ** 3)]);
  }
  return a;
})();
function partialPts(pts, p) { const n = Math.max(1, Math.round(pts.length * clamp(p))); return pts.slice(0, n); }
function curve(c, pts, frac, w, col, alpha = 1) {
  if (frac <= 0) return;
  const p = partialPts(pts, frac);
  c.save(); c.globalAlpha = alpha;
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lamp, 0.16);
  c.lineWidth = w * 3.6; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); c.restore();
  c.fillStyle = col; c.fill(addPoly(new Path2D(), strokeOutline(p, w), false));
  c.restore();
  const head = p[p.length - 1];
  c.save(); c.globalAlpha = alpha; c.fillStyle = col; c.beginPath(); c.arc(head[0], head[1], w * 0.9, 0, 6.2832); c.fill(); c.restore();
}
// 谱面上的音符记号：沿线按弧长每 gap 像素落一道短线，长短就是音符的长短
function marks(c, pts, frac, gap, h, col, alpha) {
  if (alpha <= 0) return;
  const n = Math.round(pts.length * clamp(frac));
  c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'round';
  let acc = gap;
  for (let i = 1; i < n; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc < gap) continue; acc = 0;
    c.beginPath(); c.moveTo(pts[i][0], pts[i][1] - 7); c.lineTo(pts[i][0], pts[i][1] - 7 - h); c.stroke();
  }
  c.restore();
}
function drawR4b(c, ctx, tau) {
  const u = tau - T.R4b;
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  c.save(); c.globalCompositeOperation = 'lighter';
  const g0 = c.createRadialGradient(CX, MY, 0, CX, MY, 900);
  g0.addColorStop(0, rgba(C.lampDeep, 0.16)); g0.addColorStop(1, rgba(C.lampDeep, 0));
  c.fillStyle = g0; c.fillRect(0, 0, W, H); c.restore();
  const fA = ramp(u, 0.12, 6.2, EASE.draw), fB = ramp(u, 0.12, 6.2, EASE.draw), fM = ramp(u, 6.4, 10.4, EASE.draw);
  const ea = ramp(u, 0.05, 0.4, EASE.sine);
  curve(c, lineA, fA, 6, C.bone, ea);
  marks(c, lineA, fA, 118, 20, rgba(C.bone, 0.75), ea);                 // 长音：记号少而长
  // B 从右边流到中间；合并线一长过来，它就让位（从中间那头往回收）
  const eb = Math.min(fB, 1 - fM);
  curve(c, lineB, eb, 6, rgba(C.bone, 0.85), ea);
  marks(c, lineB, eb, 34, 9, rgba(C.bone, 0.7), ea);                   // 花：记号密而短
  // 并成一条：合并线从会合点往右长出去，落在另一条轨道上（略低一点，看得出是新的那一条）
  curve(c, lineM, fM, 9, C.lamp, ramp(u, 6.3, 6.9, EASE.sine));
  marks(c, lineM, fM, 52, 14, rgba(C.lamp, 0.8), ramp(u, 6.3, 6.9, EASE.sine));
  // 汇合点
  const jm = ramp(u, 5.9, 6.8, EASE.settle);
  if (jm > 0) { c.save(); c.globalCompositeOperation = 'lighter'; lampGlow(c, CX, MY, 130 * jm, 0.75 * jm, { tight: 0.5 }); c.restore(); }
  // 三处小标签
  label(c, '冀东小调', 150, MY - 96, { size: 22, color: rgba(C.bone, 0.8), alpha: ramp(u, 2.4, 3.4, EASE.sine) });
  label(c, '外调 · 杂牌子曲', W - 150, MY - 150, { size: 22, color: rgba(C.bone, 0.8), align: 'right', alpha: ramp(u, 2.8, 3.8, EASE.sine) });
  label(c, '两合水', CX + 250, MY - 78, { size: 26, color: rgba(C.lamp, 0.9), alpha: ramp(u, 7.4, 8.4, EASE.sine) });
  label(c, '示意：两条线是画法，不是乐谱', W - 150, 1030, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(u, 8.2, 9.2) });
  text(c, tx('R4b', 'a'), CX, 1014, { size: 34, color: C.bone, align: 'center', tracking: 0.03, alpha: win(u, 1.0, DUR('R4b') - 0.3, 0.5) });
}

// ---------- R4c 三请樊梨花 ----------
// 旗子：一排色块，锣鼓点上整片翻一次。
const FLAGS = (() => {
  const out = []; for (let i = 0; i < 13; i++) {
    const x = 150 + i * 137, r = (i * 2749 % 97) / 97;
    out.push({ x: x + (r - 0.5) * 40, ytop: 150 + r * 128, w: 128 + r * 46, h: 92 + r * 32, col: i % 3, a: 0.15 + i * 0.1, ph: r * 6.28 });
  } return out;
})();
const FCOL = [C.red, C.yellow, C.green];
// 锣鼓点上的震：每个 cue 给一次衰减的摆动，9.8s 那记锣最重
const BEATS = [9.0, 9.4, 9.8];
const shake = u => BEATS.reduce((s, t) => s + (u > t ? Math.exp(-(u - t) * 3.4) * Math.sin((u - t) * 15) : 0), 0);
function flagField(c, u, t) {
  const sh = shake(u), kk = ramp(u, 0, 0.8, EASE.sine);
  const ripple = 0.5 * Math.sin(t * 3.4) + sh * 0.5;              // 整片一起翻
  for (const [i, F] of FLAGS.entries()) {
    const rise = ramp(u, F.a, F.a + 0.85, EASE.lift);
    if (rise <= 0.001) continue;
    const overshoot = (1 - ramp(u, F.a + 0.85, F.a + 1.9, EASE.settle));
    const y = lerp(H + 140, F.ytop, rise) - overshoot * 34;
    const fold = 0.16 + ripple + 0.2 * Math.sin(t * 4.6 + F.ph);  // 旗面翻动
    const alpha = clamp(rise * 1.4) * kk;
    const x = F.x + sh * 10;
    c.save(); c.globalAlpha = alpha;
    c.fillStyle = rgba('#1b1409', 0.9); c.fillRect(x - 5, y - 10, 9, F.h + 170);        // 旗杆
    const top = [x + 6, y], w = F.w, h = F.h, sk = fold * 54;
    c.fillStyle = FCOL[F.col];
    c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(top[0] + w, top[1] + sk); c.lineTo(top[0] + w, top[1] + sk + h); c.lineTo(top[0], top[1] + h); c.closePath(); c.fill();
    c.fillStyle = rgba('#120c06', 0.34);                                                // 翻过去的那一折
    c.beginPath(); c.moveTo(top[0] + w * 0.55, top[1] + sk * 0.55); c.lineTo(top[0] + w, top[1] + sk); c.lineTo(top[0] + w, top[1] + sk + h); c.lineTo(top[0] + w * 0.55, top[1] + sk * 0.55 + h); c.closePath(); c.fill();
    c.strokeStyle = rgba(C.ink, 0.85); c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(top[0] + w, top[1] + sk); c.lineTo(top[0] + w, top[1] + sk + h); c.lineTo(top[0], top[1] + h); c.closePath(); c.stroke();
    c.restore();
  }
}
// 锣鼓点炸开的圈：从画面中心一圈圈推出去
function shockRings(c, u) {
  for (const t0 of BEATS) {
    const age = u - t0; if (age <= 0 || age > 0.55) continue;
    const k = 1 - age / 0.55, r = 120 + age * 1500;
    c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lampHot, 0.5 * k); c.lineWidth = 26 * k;
    c.beginPath(); c.arc(CX, CY, r, 0, 6.2832); c.stroke(); c.restore();
  }
}
// 鞭梢甩到的地方炸开一小簇线，表示那一声响
function whipCrack(c, x, y, u) {
  const k = ramp(u, 1.55, 1.8, EASE.enter) * (1 - ramp(u, 1.95, 2.6, EASE.sine));
  if (k <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lampHot, 0.7 * k); c.lineWidth = 3.5; c.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832, r = 26 + 40 * (1 - k); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * (r + 40) * k, y + Math.sin(a) * (r + 40) * k); c.stroke(); }
  c.restore();
}
function drawR4c(c, ctx, tau) {
  const u = tau - T.R4c, f = flame(ctx.t);
  const L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy };
  cloth(c, 960, 500, 0.92 * f.k, [0, 0, W, H], { spread: 1.5 });
  flagField(c, u, ctx.t);
  // 樊梨花一个箭步落在台下正中
  const appear = ramp(u, 0.1, 1.4, EASE.settle);
  const d = 0.62 * (1 - ramp(u, 0.15, 1.6, EASE.enter));
  const whipK = ramp(u, 1.5, 2.1, EASE.enter);
  const M = solveFan({ x: 960, y: 1046, s: 0.82, a: { ...POSE_FAN, chest: 0.02 * Math.sin(ctx.t * 0.9) + shake(u) * 0.03, head: 0.03 * Math.sin(ctx.t * 1.1), plume: 0 } });
  const g = ctx.P.begin(ctx.scale);
  drawFan(g, M, { alpha: appear, t: ctx.t, plume: appear, whip: whipK });
  const { m, w } = optics(1, d, LAMP.s);
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(0.92 * 1.2) });
  // 锣鼓点上灯闪、圈、鞭梢
  const sh = shake(u);
  if (sh > 0) { c.save(); c.globalCompositeOperation = 'lighter'; lampGlow(c, 960, 500, 520, 0.32 * Math.abs(sh), { tight: 0.4 }); c.restore(); }
  shockRings(c, u);
  const hp = anchorFan(M, 'handFront', [-54, -490]);
  whipCrack(c, hp[0], hp[1], u);
  // 最后一锤之后静一秒，画面略收，把热闹留在前头
  const calm = ramp(u, 10.4, 11.8, EASE.sine);
  if (calm > 0) { c.save(); c.fillStyle = rgba(C.night, 0.34 * calm); c.fillRect(0, 0, W, H); c.restore(); }
  // 剧目名压在顶端的横幅上，不跟旗子抢位置
  const tA = win(u, 1.2, DUR('R4c') - 0.2, 0.6);
  if (tA > 0) {
    c.save(); c.globalAlpha = tA; c.fillStyle = rgba(C.night, 0.82); c.fillRect(0, 0, W, 128);
    c.fillStyle = rgba(C.lamp, 0.22); c.fillRect(0, 126, W, 2); c.restore();
    text(c, tx('R4c', 'a'), CX, 90, { size: 64, color: C.lamp, align: 'center', tracking: 0.12, alpha: tA, p: ramp(u, 1.2, 2.0, EASE.linear) });
  }
  text(c, tx('R4c', 'b'), CX, 1014, { size: 32, color: C.ink, align: 'center', tracking: 0.03, alpha: win(u, 10.5, DUR('R4c') - 0.2, 0.5) });
}

// ---------- R4d 谱 ----------
// 影卷和代码并排：两种竖行。代码这一栏一个词一列，从上往下读，右边起。
// 一条光标从上往下走一遍，走过的那几列亮起来——每演一次，这份谱重新生成一次。
const CODE = ['谱 {', '卷:25', '唱段:32', '影图:4', '剧目:[', '樊梨花', ']}'];
function drawR4d(c, ctx, tau) {
  const u = tau - T.R4d, a = ramp(u, 0.2, 1.2, EASE.sine);
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  // 影卷一页（竖排毛笔字）
  const pw = 500, ph = 880, px = 250, py = 130;
  scrollPage(c, px, py, pw, ph, { cols: 8, alpha: a, hand: 1 });
  label(c, '影卷', px, py - 26, { size: 24, color: rgba(C.bone, 0.7), alpha: a });
  // 代码：和影卷同样的竖行，一列一个词
  const colw = 64, charH = 46, cw = CODE.length * colw + 56, chh = 5 * charH + 96;
  const cx0 = 1150, cy0 = 300;
  const p = ramp(u, 1.2, 9.0, EASE.linear);                       // 光标走过多少
  c.save(); c.globalAlpha = a;
  c.fillStyle = rgba(C.bone, 0.045); c.fillRect(cx0 - 34, cy0 - 60, cw, chh);
  c.strokeStyle = rgba(C.bone, 0.22); c.lineWidth = 2; c.strokeRect(cx0 - 34, cy0 - 60, cw, chh);
  // 竖行自右向左：最右边是第一列
  const LENS = CODE.map(l => [...l].length), total = LENS.reduce((n, v) => n + v, 0);
  const colX = i => cx0 + (CODE.length - 1 - i) * colw;
  const cur = clamp(p) * total;
  let seen = 0;
  CODE.forEach((line, i) => {
    [...line].forEach((ch, j) => {
      const at = seen / total; seen++;
      const done = clamp((p - at) * total * 0.6);                      // 光标走过这里没有
      text(c, ch, colX(i), cy0 + j * charH, { size: 36, font: 'mono', color: done > 0.5 ? rgba(C.lampHot, 0.92) : rgba(C.bone, 0.42) });
    });
  });
  // 光标：一个琥珀色的小方块，沿着当前那一列往下走
  let ci = 0, acc = 0;
  while (ci < LENS.length - 1 && cur > acc + LENS[ci]) { acc += LENS[ci]; ci++; }
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = rgba(C.lamp, 0.5); c.fillRect(colX(ci) - 4, cy0 + (cur - acc) * charH - 30, 44, 40);
  c.restore();
  label(c, '代码', cx0 - 34, cy0 - 86, { size: 24, color: rgba(C.bone, 0.7), alpha: a });
  text(c, tx('R4d', 'a'), CX, 1014, { size: 34, color: C.bone, align: 'center', tracking: 0.03, alpha: win(u, 0.6, DUR('R4d') - 0.2, 0.5) });
}

export function drawR4(c, tau, ctx) {
  if (tau < T.R4b) return drawR4a(c, ctx, tau);
  if (tau < T.R4c) return drawR4b(c, ctx, tau);
  if (tau < T.R4d) return drawR4c(c, ctx, tau);
  return drawR4d(c, ctx, tau);
}
void layer; void anchorFan; void POSE_SING;
