// 六 · 卷（R4a–R4d）。没有录音的年代，一出戏靠一份谱重演。
//
// R4a 影卷与剧目：灯下一页手抄影卷的特写，竖行自右向左；一根手指的剪影顺着一行往下点（正在唱的那一句）；左边暗处浮出几本戏名。
// R4b 两合水：两条旋律线从左右流来，一条平一条花，在中间并成一条（示意，不是记谱）。
// R4c 三请樊梨花：全片唯一热闹的一段。樊梨花披甲出场，马鞭一扬，身后的皮旗翻成一片，锣鼓全上。
// R4d 谱：影卷的一页和一段代码并排，同样大小，两种竖行。
//
// 影人是新角色（src/puppet/r4-fan.js，披甲女将），复用 wusheng 的画法与投影，不改它。
// 待机的小动作（灯焰、翎子、旗子摆动）按全片时间 ctx.t 走，段与段相接不跳。
import { clamp, lerp, ramp, win, keys, EASE, rng, noise1, hash } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { text, label, measure, addPoly, strokeOutline, spline, circle } from '../engine/paint.js';
import { cloth, flame, optics, lampGlow } from '../engine/light.js';
import { LAMP, rod, project } from '../art/stage.js';
import { caption } from '../art/bench.js';
import { fill } from '../puppet/carve.js';
import { solveFan, drawFan, rodsFan, POSE_FAN } from '../puppet/r4-fan.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('R4'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const PLAY = '三请樊梨花';   // 卷首那一行写的戏名（取自镜头表）

// ---------- 影卷的一页 ----------
// 竖行自右向左。最右一行是戏名（文楷，看得清）；其余是小字手抄的质感：每个字由横、竖、点、撇、捺几笔拼成，
// 笔形照行书（横起笔顿收笔出锋，撇捺带牵丝），部件都开口、不围成方框；分左右、上下、独体三种结构，
// 墨色随蘸一次墨写几个字慢慢变淡，行略有歪斜。页面坐标，原点在纸的左上角。R4d 走的是同一套字。
const CELL = 22, PITCH = 25, COLW = 34, MARG = 46, TITLE_W = 76;
const page = (cols, rows) => ({ cols, rows, PW: MARG * 2 + TITLE_W + cols * COLW, PH: MARG * 2 + rows * PITCH });
const colX = (P, ci, r = 0) => P.PW - MARG - TITLE_W - (ci + 0.5) * COLW + 3.2 * noise1(r * 0.33 + ci * 7.1, 5) + r * 0.25;
const rowY = r => MARG + (r + 0.5) * PITCH;
const titleX = P => P.PW - MARG - TITLE_W / 2;

// 笔画（单元格坐标 -0.5..0.5）。返回 [点列, 宽度函数]。笔形照行书：横起笔顿、收笔出锋，撇捺带牵丝的走势。
const WU = 0.115;
// 横：左端起笔一顿（重），中段提笔（细），右端收笔出锋（尖，略上扬）
const heng = (x0, x1, y) => [[[x0, y + 0.02], [lerp(x0, x1, 0.4), y - 0.006], [lerp(x0, x1, 0.78), y - 0.022], [x1, y - 0.05]],
  u => WU * (0.46 + 1.05 * Math.exp(-u * 14)) * (1 - 0.9 * clamp((u - 0.78) / 0.22))];
// 竖：起笔一顿，中段稳，收笔可出锋（悬针）
const shu = (x, y0, y1, needle) => [[[x, y0], [x - 0.007, lerp(y0, y1, 0.5)], [x + 0.005, y1]],
  u => WU * (0.42 + 1.05 * Math.exp(-u * 12)) * (needle ? 1 - 0.9 * clamp((u - 0.5) / 0.5) : 1)];
// 撇：起笔重，往左下扫，收笔出锋
const pie = (x0, y0, x1, y1) => [[[x0, y0], [lerp(x0, x1, 0.32), lerp(y0, y1, 0.42)], [lerp(x0, x1, 0.72), lerp(y0, y1, 0.76)], [x1, y1]],
  u => WU * (0.5 + 1.15 * Math.exp(-u * 8)) * (1 - 0.75 * clamp((u - 0.45) / 0.55))];
// 捺：起笔轻，往右下铺开，中段最重，收笔一顿出脚
const na = (x0, y0, x1, y1) => [[[x0, y0], [lerp(x0, x1, 0.42), lerp(y0, y1, 0.48)], [lerp(x0, x1, 0.78), lerp(y0, y1, 0.84)], [x1, y1], [x1 + 0.1, y1 + 0.01]],
  u => WU * (0.32 + 1.25 * Math.sin(Math.PI * Math.min(1, u * 1.02)))];
// 点：一按一提
const dian = (x, y, k = 1) => [[[x - 0.022 * k, y - 0.04 * k], [x + 0.006 * k, y - 0.004 * k], [x + 0.04 * k, y + 0.045 * k]],
  u => WU * (0.34 + 1.15 * Math.sin(Math.PI * u))];
// 折：横走到右端，圆转过来往下（转角不封口）
const zhe = (x0, x1, y0, y1) => [[[x0, y0], [x1 - 0.03, y0 + 0.004], [x1, y0 + 0.03], [x1 + 0.002, y1]],
  u => WU * (0.42 + 1.05 * Math.exp(-u * 11)) * (1 - 0.35 * clamp((u - 0.7) / 0.3))];
// 竖钩：竖下来，末端往左挑一个钩
const shuGou = (x, y0, y1) => [[[x, y0], [x + 0.005, lerp(y0, y1, 0.55)], [x + 0.001, y1 - 0.06], [x - 0.05, y1], [x - 0.12, y1 - 0.045]],
  u => WU * (0.44 + 1.0 * Math.exp(-u * 12)) * (1 - 0.55 * clamp((u - 0.78) / 0.22))];
// 牵丝：两笔之间那道细的连势，比笔画细
const si = (x0, y0, x1, y1, w = 0.42) => [[[x0, y0], [lerp(x0, x1, 0.5), lerp(y0, y1, 0.5) + 0.012], [x1, y1]], () => WU * w];
// 部件：在框 [x0, y0, x1, y1] 里摆几笔。没有围成方框的部件，都是开口的行书笔组。
const COMP = [
  (b, R) => { const n = 2 + (R() < 0.5), out = []; for (let i = 0; i < n; i++) out.push(heng(b[0] + 0.04, b[2] - 0.04 - (i === 0) * 0.05, lerp(b[1] + 0.07, b[3] - 0.07, i / (n - 1)))); out.push(shu((b[0] + b[2]) / 2, b[1] + 0.01, b[3], R() < 0.5)); if (R() < 0.5) out.push(si(b[0] + 0.06, lerp(b[1], b[3], 0.28), (b[0] + b[2]) / 2, lerp(b[1], b[3], 0.5))); return out; },   // 王、干（横末带牵丝连下一横）
  b => { const xr = b[2] - 0.03, xl = b[0] + 0.05, ym = lerp(b[1], b[3], 0.5); return [pie(xr - 0.01, b[1] + 0.03, xl - 0.03, b[3] - 0.02), heng(xl, xr, b[1] + 0.03), shu(xr, b[1] + 0.05, b[3] - 0.04, false), heng(xl + 0.05, xr - 0.05, ym)]; },   // 月、用（左边是撇，不封口）
  b => [heng(b[0] + 0.04, b[2] - 0.06, b[1] + 0.04), shuGou(b[2] - 0.04, b[1] + 0.05, b[3] - 0.02)],   // 冂（顶和右，右端带钩，底和左敞开）
  b => { const cx = (b[0] + b[2]) / 2; return [pie(cx, b[1] + 0.02, b[0] + 0.02, b[3] - 0.02), na(cx + 0.02, b[1] + 0.2 * (b[3] - b[1]), b[2] - 0.1, b[3] - 0.04)]; },   // 人、八
  b => { const cx = (b[0] + b[2]) / 2, ym = lerp(b[1], b[3], 0.32); return [heng(b[0] + 0.02, b[2] - 0.02, ym), shu(cx, b[1], b[3], false), pie(cx - 0.02, ym + 0.03, b[0] + 0.02, b[3] - 0.08), na(cx + 0.03, ym + 0.04, b[2] - 0.08, b[3] - 0.08)]; },   // 木
  b => { const x = lerp(b[0], b[2], 0.45); return [dian(x - 0.02, lerp(b[1], b[3], 0.15)), si(x - 0.03, lerp(b[1], b[3], 0.2), x - 0.04, lerp(b[1], b[3], 0.42)), dian(x - 0.04, lerp(b[1], b[3], 0.45)), pie(x + 0.04, lerp(b[1], b[3], 0.9), x - 0.05, lerp(b[1], b[3], 0.68))]; },   // 氵（三点带连势）
  b => { const x = lerp(b[0], b[2], 0.55); return [pie(x + 0.06, b[1], b[0] + 0.02, lerp(b[1], b[3], 0.42)), shu(x - 0.02, lerp(b[1], b[3], 0.28), b[3], false)]; },   // 亻
  b => { const cx = (b[0] + b[2]) / 2; return [dian(cx, b[1] + 0.05), heng(b[0], b[2], lerp(b[1], b[3], 0.62))]; },   // 亠
  b => { const ym = lerp(b[1], b[3], 0.42), xm = (b[0] + b[2]) / 2; return [dian(xm - 0.02, b[1] + 0.06, 0.9), zhe(b[0] + 0.12, xm + 0.05, ym, lerp(b[1], b[3], 0.72)), na(b[0] + 0.08, lerp(b[1], b[3], 0.72), b[2] - 0.02, b[3] - 0.03)]; },   // 之、辶（点、折、长捺，全开口）
  b => { const y = lerp(b[1], b[3], 0.6); return [dian(b[0] + 0.06, y), na(b[0] + 0.12, b[1] + 0.12, b[2] - 0.12, b[3] - 0.04), dian((b[0] + b[2]) / 2, b[1] + 0.12, 0.8), dian(b[2] - 0.06, y - 0.06, 0.9)]; },   // 心
];
// 一个字：把格子左右或上下切开，切出来的块可以再切一次，每块放一个部件。笔画数接近常用字，远看是一片小字的质感
function glyphPart(b, R, depth) {
  const w = b[2] - b[0], h = b[3] - b[1], pick = a => a[Math.floor(R() * a.length)];
  if (depth < 2 && R() < (depth ? 0.42 : 0.9) && Math.min(w, h) > 0.4) {
    const lr = w > h * 1.2 || (w > h * 0.8 && R() < 0.55), k = lerp(0.36, 0.6, R()), g = 0.03;
    if (lr) { const x = lerp(b[0], b[2], k); return [...glyphPart([b[0], b[1], x - g, b[3]], R, depth + 1), ...glyphPart([x + g, b[1], b[2], b[3]], R, depth + 1)]; }
    const y = lerp(b[1], b[3], k); return [...glyphPart([b[0], b[1], b[2], y - g], R, depth + 1), ...glyphPart([b[0], y + g, b[2], b[3]], R, depth + 1)];
  }
  const id = w < h * 0.7 ? pick([5, 6, 0, 3, 8, 0]) : h < w * 0.7 ? pick([7, 0, 1, 3, 8]) : pick([4, 0, 2, 8, 9, 1, 3, 0]);
  return COMP[id](b, R);
}
const glyphStrokes = R => glyphPart([-0.48, -0.48, 0.48, 0.48], R, 0);
// 整页的墨迹：每个字一条 Path2D 和一个墨色深浅。第一次用到时算好缓存（不随时间变，不影响像素）
const INK = new Map();
function pageInk(P, seed) {
  const key = `${P.cols}x${P.rows}:${seed}`;
  if (INK.has(key)) return INK.get(key);
  const chars = [];
  for (let ci = 0; ci < P.cols; ci++) {
    const len = hash(ci, seed) < 0.3 ? P.rows - 1 - Math.floor(hash(ci, seed + 1) * 6) : P.rows;   // 段落末行短一截
    const dip = 4 + Math.floor(hash(ci, seed + 2) * 4);
    for (let r = 0; r < len; r++) {
      const R = rng(seed * 7919 + ci * 131 + r), k = CELL * (0.84 + 0.16 * R());
      const ox = colX(P, ci, r) + (R() - 0.5) * 3, oy = rowY(r) + (R() - 0.5) * 4, rot = (R() - 0.5) * 0.06;
      const co = Math.cos(rot) * k, si = Math.sin(rot) * k, path = new Path2D();
      for (const [pts, w] of glyphStrokes(R)) {
        // 手写：每笔起止各抖一点，横画往右上扬，粗细随下笔轻重
        const kw = 0.8 + 0.5 * R(), j = pts.map(([x, y], i) => [x + (R() - 0.5) * 0.06, y + (R() - 0.5) * 0.05 - x * 0.08 * (i > 0)]);
        const sp = spline(j, 0.05, false);
        addPoly(path, strokeOutline(sp, u => w(u) * kw).map(([x, y]) => [ox + co * (x + y * 0.06) - si * y, oy + si * x + co * y]));
      }
      const ink = 0.9 - 0.32 * ((r + ci * 3) % dip) / dip - 0.08 * R();   // 蘸一次墨写几个字，越写越淡
      chars.push({ ci, r, path, ink });
    }
  }
  INK.set(key, chars);
  return chars;
}
// 纸：暖白，边缘泛黄发褐，几块水渍。light：灯照在纸上的那一点（页面坐标）
function paper(c, P, light, k) {
  const { PW, PH } = P;
  c.save(); c.beginPath(); c.rect(0, 0, PW, PH); c.clip();
  c.fillStyle = mixHex(C.cloth, C.clothMid, 0.4); c.fillRect(0, 0, PW, PH);
  const R = rng(41);
  for (let i = 0; i < 7; i++) {
    const x = R() * PW, y = R() * PH, r = 40 + R() * 140, g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, rgba(C.hide, 0.12)); g.addColorStop(0.8, rgba(C.hide, 0.06)); g.addColorStop(1, rgba(C.hide, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (const [x0, y0, x1, y1] of [[0, 0, 70, 0], [PW, 0, PW - 70, 0], [0, 0, 0, 60], [0, PH, 0, PH - 60]]) {
    const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, rgba(C.hideThick, 0.42)); g.addColorStop(1, rgba(C.hideThick, 0));
    c.fillStyle = g; c.fillRect(0, 0, PW, PH);
  }
  // 灯下：近处暖亮，远处沉进暗里
  const R2 = Math.hypot(PW, PH), g = c.createRadialGradient(light[0], light[1], 0, light[0], light[1], R2);
  g.addColorStop(0, rgba(C.lampHot, 0.2 * k)); g.addColorStop(0.3, rgba(C.lampHot, 0)); g.addColorStop(0.62, rgba(C.night, 0.18)); g.addColorStop(1, rgba(C.night, 0.62));
  c.fillStyle = g; c.fillRect(0, 0, PW, PH);
  // 界行：极淡的竖线
  c.strokeStyle = rgba(C.hideThick, 0.22); c.lineWidth = 1;
  for (let ci = -1; ci < P.cols; ci++) { const x = P.PW - MARG - TITLE_W - (ci + 1) * COLW; c.beginPath(); c.moveTo(x, MARG - 10); c.lineTo(x, PH - MARG + 10); c.stroke(); }
  c.restore();
}
function scrollPage(c, P, o = {}) {
  const { seed = 5, light = [P.PW * 0.6, P.PH * 0.35], k = 1 } = o;
  paper(c, P, light, k);
  for (const ch of pageInk(P, seed)) { c.fillStyle = rgba(C.ink, ch.ink); c.fill(ch.path); }
  // 卷首：戏名，大一号
  [...PLAY].forEach((s, i) => text(c, s, titleX(P), MARG + 66 + i * 78, { size: 62, color: C.ink, align: 'center', alpha: 0.9 }));
}
// 正在唱的那个字上一小团暖光
function sungGlow(c, x, y, a) {
  if (a <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, 70);
  g.addColorStop(0, rgba(C.lampHot, 0.26 * a)); g.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = g; c.fillRect(x - 70, y - 70, 140, 140); c.restore();
}
// 唱的人的一根食指：从右下伸进来，指尖点在正在唱的字右边。剪影，灯那一侧的边上有一道暖光
function finger(c, tip, a) {
  if (a <= 0) return;
  const ang = 0.72, dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  // 指尖、两节指骨、指根，再往后是手背，越来越宽，伸出画外
  const along = [0, 12, 40, 74, 100, 120, 160, 240, 900];
  const up = [10, 11, 12, 13.5, 12.5, 14.5, 28, 60, 120], lo = [10, 11, 12, 12.5, 13.5, 19, 42, 82, 150];
  const side = (s, hw) => along.map((l, i) => [tip[0] + dx * l + nx * hw[i] * s, tip[1] + dy * l + ny * hw[i] * s]);
  const cap = Array.from({ length: 9 }, (_, i) => { const q = Math.PI / 2 + (i / 8) * Math.PI; return [tip[0] + Math.cos(ang + q) * 11, tip[1] + Math.sin(ang + q) * 11]; });
  const outline = spline([...cap, ...side(-1, up), ...side(1, lo).reverse()], 8, true);
  c.save(); c.globalAlpha = a;
  c.fillStyle = rgba(C.night, 0.26); c.save(); c.translate(18, 26); c.fill(addPoly(new Path2D(), outline)); c.restore();   // 落在纸上的影子
  c.fillStyle = mixHex(C.night, C.night2, 0.6); c.fill(addPoly(new Path2D(), outline));
  c.strokeStyle = rgba(C.lamp, 0.32); c.lineWidth = 2.4; c.lineCap = 'round';
  c.beginPath(); spline(side(-1, up).slice(0, 6), 6, false).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
  c.fillStyle = rgba(C.hideThick, 0.4); c.beginPath(); c.ellipse(tip[0] + dx * 13 - nx * 3, tip[1] + dy * 13 - ny * 3, 9, 6.5, ang, 0, 6.2832); c.fill();   // 指甲
  c.restore();
}
// 唱到哪：s 秒内，一行唱 per 秒，换行用 gap 秒。返回 [行（小数）, 字位（小数）]
function sungAt(s, rows, per = 3.6, gap = 0.5) {
  const ci = Math.floor(s / (per + gap)), l = s - ci * (per + gap);
  if (l < per) { const q = (l / per) * rows; return [ci, Math.floor(q) + EASE.draw(clamp((q % 1) * 4 - 3))]; }
  const g = EASE.draw((l - per) / gap);
  return [ci + g, lerp(rows - 1, 0, g)];
}
const sungPt = (P, [ci, r]) => {
  const c0 = Math.floor(ci), f = ci - c0, r0 = Math.min(P.rows - 1, r);
  return [lerp(colX(P, c0, r0), colX(P, c0 + 1, r0), f), rowY(0) + r0 * PITCH];
};

// ---------- R4a 影卷与剧目 ----------
const P_A = page(27, 31), PA = { x: 704, y: 30, rot: -0.012 };
function drawR4a(c, ctx, u) {
  const f = flame(ctx.t), on = ramp(u, 0, 1.4, EASE.sine);
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const z = lerp(1.035, 1, EASE.settle(clamp(u / 14)));           // 很慢地推近（14 = 设计时长）
  const s = u - 1.6, sp = s > 0 ? sungAt(s, P_A.rows) : [0, 0], pt = sungPt(P_A, sp);
  c.save(); c.globalAlpha = on;
  c.translate(PA.x + P_A.PW / 2, PA.y + P_A.PH / 2); c.rotate(PA.rot); c.scale(z, z); c.translate(-P_A.PW / 2, -P_A.PH / 2);
  scrollPage(c, P_A, { light: [pt[0] - 120, pt[1] - 60], k: f.k });
  sungGlow(c, pt[0], pt[1], ramp(u, 1.4, 2.0, EASE.sine) * f.k);
  // 手指：唱之前从右下伸进来，唱完缩回去
  const inK = ramp(u, 0.6, 1.6, EASE.settle), outK = ramp(u, 13.0, 13.9, EASE.lift);
  finger(c, [pt[0] + COLW * 0.42 + 300 * (1 - inK) + 300 * outK, pt[1] + 6 + 260 * (1 - inK) + 260 * outK], 1);
  c.restore();
  // 剧目：左边暗处，一本一行
  const names = tx('R4a', 'b').split('　').filter(Boolean);
  names.forEach((n, i) => {
    const t0 = 6.9 + i * 0.85, a = win(u, t0, 13.7, 0.5);
    if (a > 0) text(c, n, 116, 330 + i * 108, { size: 50, color: C.bone, alpha: a * 0.92, tracking: 0.04, p: ramp(u, t0, t0 + 0.8, EASE.linear) });
  });
  const ca = win(u, 0.8, 6.5, 0.5);
  caption(c, tx('R4a', 'a'), ca);
  label(c, tx('R4a', 'src'), CX, 1046, { size: 17, color: C.boneSoft, align: 'center', alpha: ca });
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
function drawR4b(c, ctx, u) {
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
  text(c, tx('R4b', 'a'), CX, 1014, { size: 34, color: C.bone, align: 'center', tracking: 0.03, alpha: win(u, 1.0, 11.7, 0.5) });
}

// ---------- R4c 三请樊梨花 ----------
// 旗是皮刻的道具：一面方旗，外沿一圈火焰牙边，旗心一团云纹，杆顶一个枪头一撮缨。扦手在台下举着，旗杆一直伸出画面。
// 旗比樊梨花离布远一点（d 大），影子略大、略虚，看得出前后。锣鼓点上旗子绕杆翻一面。
const FW = 150, FH = 186, D_FLAG = 0.16, D_FAN = 0;
let FLAG = null;
function flagShape() {
  if (FLAG) return FLAG;
  const body = [[8, 0], [FW, 6], [FW, FH], [8, FH - 6]], med = circle(FW / 2 + 6, FH / 2, 50, 40);
  const holes = [];
  for (let i = 0; i < 7; i++) holes.push(circle(26 + i * 18.6, 22, 4.4, 12), circle(26 + i * 18.6, FH - 22, 4.4, 12));
  for (let i = 1; i < 8; i++) holes.push(circle(FW - 18, 22 + i * 18, 4.4, 12));
  const medHoles = fill(med, 'cloud', { seed: 83, size: 15, margin: 4 });
  const teeth = new Path2D();
  for (let i = 0; i < 8; i++) {   // 右沿的火焰牙：每个牙往后（外）弯一点
    const y0 = 6 + i * (FH - 6) / 8, y1 = 6 + (i + 1) * (FH - 6) / 8;
    addPoly(teeth, [[FW, y0], [FW + 16, y0 + (y1 - y0) * 0.35], [FW + 26, y1 + 3], [FW, y1]]);
  }
  for (let i = 0; i < 7; i++) {   // 下沿
    const x0 = FW - i * (FW - 8) / 7, x1 = FW - (i + 1) * (FW - 8) / 7, y = FH - 6 * (i / 7);
    addPoly(teeth, [[x0, y], [x0 - (x0 - x1) * 0.35, y + 16], [x1 - 3, y + 26], [x1, y]]);
  }
  const bodyP = addPoly(new Path2D(), body); for (const h of holes) addPoly(bodyP, h);
  const medP = addPoly(new Path2D(), med); for (const h of medHoles) addPoly(medP, h);
  FLAG = { bodyP, medP, teeth, bodyO: addPoly(new Path2D(), body), medO: addPoly(new Path2D(), med), holes: [...holes, ...medHoles] };
  return FLAG;
}
const FCOL = [[C.red, C.yellow], [C.yellow, C.red], [C.green, C.yellow]];
// 屏幕上的旗杆顶（投影之后）；画进透过率层之前反算回影人空间
const FLAGS = [[300, 360, 0], [530, 270, 1], [1020, 240, 2], [1250, 310, 0], [1470, 250, 1], [1690, 340, 2]].map(([x, y, k], i) => ({ x, y, k, ph: hash(i, 17) * 6.28, t0: 1.85 + [2, 0, 4, 1, 5, 3][i] * 0.13 }));
const BEATS = [9.0, 9.4, 9.8];
const shake = u => BEATS.reduce((s, t) => s + (u > t ? Math.exp(-(u - t) * 3.4) * Math.sin((u - t) * 15) : 0), 0);
// 翻旗：每个时刻起一道，从左到右挨个翻过去
const FLIPS = [4.4, 7.2, 9.0, 9.4];
const flipOf = (u, i) => FLIPS.reduce((s, t) => s + EASE.draw(clamp((u - t - i * 0.06) / 0.45)), 0);
function flags(g, u, t) {
  const F = flagShape(), m = optics(1, D_FLAG, LAMP.s).m, sh = shake(u), SC = 0.92;
  for (const [i, Fl] of FLAGS.entries()) {
    const rise = ramp(u, Fl.t0, Fl.t0 + 0.8, EASE.settle);
    if (rise <= 0) continue;
    const px = LAMP.x + (Fl.x - LAMP.x) / m, py = LAMP.y + (Fl.y - LAMP.y) / m + (1 - rise) * 760;
    const th = 0.07 * Math.sin(t * 1.6 + Fl.ph) + 0.025 * Math.sin(t * 3.3 + Fl.ph * 2) + 0.1 * sh * (i % 2 ? 1 : -1);
    const fx = Math.cos(Math.PI * flipOf(u, i)), [body, medc] = FCOL[Fl.k];
    g.save(); g.translate(px, py + 680 * SC); g.rotate(th); g.translate(0, -680 * SC); g.scale(SC, SC);
    g.fillStyle = C.black; g.fillRect(-4.5, -26, 9, 1400);                                  // 旗杆
    g.beginPath(); g.moveTo(0, -66); g.lineTo(11, -42); g.lineTo(0, -28); g.lineTo(-11, -42); g.closePath(); g.fill();   // 枪头
    g.fillStyle = C.red; g.beginPath(); g.ellipse(0, -18, 11, 14, 0, 0, 6.2832); g.fill();   // 缨
    g.scale(fx, 1);
    g.fillStyle = body; g.fill(F.bodyP, 'evenodd');
    g.fillStyle = medc; g.fill(F.medP, 'evenodd');
    g.fillStyle = C.black; g.fill(F.teeth);
    g.strokeStyle = rgba(C.black, 0.85); g.lineWidth = 3; g.stroke(F.bodyO); g.lineWidth = 2.4; g.stroke(F.medO);
    g.restore();
  }
}
// 樊梨花的前手：两次扬鞭（1.7s 一次，5.6s 一次），锣鼓点上再抖一下
const ARM = [[0, 0.75], [0.9, 0.85], [1.35, 2.85, EASE.sine], [1.68, 1.9, EASE.enter], [2.5, 2.15, EASE.settle], [5.0, 2.15], [5.35, 2.75, EASE.sine], [5.62, 1.9, EASE.enter], [6.4, 2.15, EASE.settle]];
const WRIST = [[0, 0.1], [0.9, 0.1], [1.35, -0.5, EASE.sine], [1.68, 0.55, EASE.enter], [2.5, 0.15, EASE.settle], [5.0, 0.15], [5.35, -0.5, EASE.sine], [5.62, 0.55, EASE.enter], [6.4, 0.15, EASE.settle]];
const armAt = u => keys(u, ARM) + 0.16 * shake(u);
function drawR4c(c, ctx, u) {
  const f = flame(ctx.t), sh = shake(u);
  const calm = ramp(u, 10.3, 11.8, EASE.sine), k = (0.92 + 0.08 * Math.abs(sh)) * (1 - 0.16 * calm);
  const L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy };
  cloth(c, L.x, L.y, k * f.k, [0, 0, W, H], { spread: 1.5 });
  // 旗：一层投影
  let g = ctx.P.begin(ctx.scale);
  flags(g, u, ctx.t);
  const OF = optics(1, D_FLAG, LAMP.s);
  ctx.P.project(c, { lx: L.x, ly: L.y, m: OF.m, w: OF.w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  // 樊梨花：一个箭步从灯那边落到布上（影子由大而虚变小变实）
  const enter = ramp(u, 0.1, 1.2, EASE.linear), X = lerp(1020, 820, EASE.settle(enter)), d = D_FAN + 0.42 * (1 - EASE.enter(enter));
  const vel = (armAt(u) - armAt(u - 0.05)) / 0.05, swing = clamp(-vel * 0.28, -0.5, 1);
  const a = { ...POSE_FAN, chest: 0.015 * Math.sin(ctx.t * 0.9) + sh * 0.03, head: 0.03 * Math.sin(ctx.t * 1.1),
    armFrontU: armAt(u), armFrontF: 0.34 + 0.1 * Math.sin(ctx.t * 1.3), handFront: keys(u, WRIST),
    armBackU: -0.3 + 0.04 * Math.sin(ctx.t * 1.2), legFront: keys(u, [[0, 0.45], [1.2, 0.14, EASE.settle]]), legBack: keys(u, [[0, -0.4], [1.2, -0.12, EASE.settle]]) };
  const M = solveFan({ x: X, y: 958, s: 0.72, a });
  const appear = ramp(u, 0.05, 0.6, EASE.sine);
  g = ctx.P.begin(ctx.scale);
  drawFan(g, M, { alpha: appear, t: ctx.t, plume: 1, whip: 1, swing });
  const { m, w } = optics(1, d, LAMP.s);
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  const R = rodsFan(M), FOOT = { neck: [X + 70, 1500], handFront: [X - 140, 1560], handBack: [X + 330, 1520] };
  for (const key of ['neck', 'handFront', 'handBack']) rod(c, project(R[key], m, L), FOOT[key], { alpha: appear });
  // 锣鼓点上灯一跳
  if (sh > 0) lampGlow(c, L.x, L.y, 620, 0.2 * Math.abs(sh), { tight: 0.3 });
  // 戏名写在布上（照片头 A3 的写法）；最后一锤之后换成一句说明
  const tA = win(u, 0.9, 10.0, 0.6);
  text(c, tx('R4c', 'a'), W - 96, 150, { size: 80, color: C.ink, align: 'right', tracking: 0.08, alpha: tA, p: ramp(u, 0.9, 2.2, EASE.linear) });
  const tb = win(u, 10.5, 13.8, 0.5);
  text(c, tx('R4c', 'b'), CX, 1004, { size: 36, color: C.ink, align: 'center', tracking: 0.04, alpha: tb });
  label(c, tx('R4c', 'src'), CX, 1044, { size: 17, color: rgba(C.ink, 0.6), align: 'center', alpha: tb });
}

// ---------- R4d 谱 ----------
// 左边是同一种影卷的一页，右边是一段代码，同样的行距。代码整段转九十度：每一行从上往下读，第一行在最右，和影卷一样自右向左排。
// 一道暖光顺着影卷的一行往下走，同时代码里的光标走同一行——每演一次，这份谱重新生成一次。
const P_D = page(11, 31), DS = 0.8, PD = { x: 390, y: 100 };
const CODE = ['scene("三请樊梨花") {', '  lamp.on()', '  sing(唱段[3])', '  pose(签, 0.62)', '  cast(影, 布)', '}'];
const CODE_SIZE = 38, LH = 58, RX = 1470;
function drawR4d(c, ctx, u) {
  const a = ramp(u, 0.1, 0.9, EASE.sine), f = flame(ctx.t);
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const p = ramp(u, 0.9, 6.4, EASE.linear) * CODE.length, li = Math.min(CODE.length - 1, Math.floor(p)), fr = p >= CODE.length ? 1 : p - li;
  // 影卷
  c.save(); c.globalAlpha = a; c.translate(PD.x, PD.y); c.scale(DS, DS);
  const pt = [colX(P_D, li, fr * (P_D.rows - 1)), rowY(0) + fr * (P_D.rows - 1) * PITCH];
  scrollPage(c, P_D, { seed: 9, light: [P_D.PW * 0.55, P_D.PH * 0.3], k: f.k });
  sungGlow(c, pt[0], pt[1], ramp(u, 0.8, 1.2, EASE.sine) * (1 - ramp(u, 6.4, 6.8, EASE.sine)));
  c.restore();
  // 代码：整段转九十度
  const top = PD.y + MARG * DS;
  c.save(); c.globalAlpha = a; c.translate(RX - CODE_SIZE * 0.8, top); c.rotate(Math.PI / 2);
  CODE.forEach((line, i) => {
    text(c, line, 0, i * LH, { size: CODE_SIZE, font: 'mono', color: rgba(C.bone, 0.5) });
    const lit = i < li ? 1 : i === li ? fr : 0;
    if (lit > 0) text(c, line, 0, i * LH, { size: CODE_SIZE, font: 'mono', color: C.lampHot, alpha: 0.92, p: lit });
  });
  if (u > 0.9 && p < CODE.length) {   // 光标
    const line = CODE[li], n = [...line].length, x = measure(c, [...line].slice(0, Math.floor(fr * n)).join(''), CODE_SIZE, 'mono');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba(C.lamp, 0.45); c.fillRect(x, li * LH - CODE_SIZE * 0.82, CODE_SIZE * 0.6, CODE_SIZE * 1.02);
  }
  c.restore();
  text(c, tx('R4d', 'a'), CX, 1004, { size: 36, color: C.bone, align: 'center', tracking: 0.04, alpha: win(u, 0.6, 6.8, 0.5) });
}

// 重排后每镜都短了（R4a 14→9、R4b 12→6、R4d 7→4；R4c 还是 14），下面四个函数收到的秒数还是按设计时长写的，
// 所以在入口把镜内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
const K = { R4a: 14 / 9, R4b: 12 / 6, R4c: 1, R4d: 7 / 4 };
export function drawR4(c, tau, ctx) {
  if (tau < T.R4b) return drawR4a(c, ctx, (tau - T.R4a) * K.R4a);
  if (tau < T.R4c) return drawR4b(c, ctx, (tau - T.R4b) * K.R4b);
  if (tau < T.R4d) return drawR4c(c, ctx, (tau - T.R4c) * K.R4c);
  return drawR4d(c, ctx, (tau - T.R4d) * K.R4d);
}
