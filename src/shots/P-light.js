// 一 · 光路（P1–P3）
// 三镜共用同一张图版：灯、皮、布三张卡排成一条线，靠镜头推近而不是换布景。
//   P1 三样东西：光从灯出发，穿过皮上的孔，在布上落成一个影人。
//   P2 推近那张皮：刀走过的地方都留成孔，光只从刻掉的地方过来。
//   P3 皮装在一根滑杆上：往灯那边推，影子涨大发虚；贴回布上，又小又锐。
// 布上的影人不是画上去的：大小乘 m = D/(D−d)，边缘按 w = s·d/(D−d) 叠出一圈半影（optics）。
import { clamp, lerp, ramp, win, EASE, TAU } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer } from '../engine/paint.js';
import { lampGlow, flame, optics } from '../engine/light.js';
import { solve, drawPuppet } from '../puppet/wusheng.js';
import { POSE_STAND } from '../art/stage.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('P'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 三张卡：灯、皮、布，中心一字排开，间距一样。三镜在的就是这块图版。
const CARD = { w: 320, h: 440, y: 540, lamp: 330, hide: 960, cloth: 1590 };
const TOP = CARD.y - CARD.h / 2, BOT = CARD.y + CARD.h / 2;          // 320 … 760
const RAIL = BOT + 30;                                               // P3 的滑杆
const path = cx => { const p = new Path2D(); p.roundRect(cx - CARD.w / 2, TOP, CARD.w, CARD.h, 14); return p; };
const frame = (c, cx, a) => { c.strokeStyle = rgba(C.bone, 0.32 * a); c.lineWidth = 1.6; c.stroke(path(cx)); };

// 影人：基准高约 205px，贴着布（m=1）就这么大；推到 1.8 倍还装在布卡里。
const FIG_S = 0.212, FEET = 645, LW = 104, LH = 232;
const rect = cx => [cx - LW / 2, FEET - (LH - 6), LW, LH];           // 影人图贴在卡上的矩形
let cache = null;
function figs() {
  if (!cache) {
    const M = solve({ x: LW / 2 + 18, y: LH - 6, s: FIG_S, a: POSE_STAND });
    const L = layer(LW, LH), G = L.c;
    G.fillStyle = '#fff'; G.fillRect(0, 0, LW, LH);                  // 透过率层：白是全透
    drawPuppet(G, M, { color: 1 });
    // 皮上看到的：把同一张图画在透明层上，影人的轮廓就是一层不透明的阿尔法，再用 source-in 压成暗形
    const D = layer(LW, LH);
    drawPuppet(D.c, M, { color: 1 });
    D.c.globalCompositeOperation = 'source-in';
    D.c.fillStyle = 'rgba(40,25,12,.96)'; D.c.fillRect(0, 0, LW, LH);
    // 离布远时颜色发灰：color:0 把每块皮往自己的亮度上退
    const Y = layer(LW, LH);
    drawPuppet(Y.c, M, { color: 0 });
    cache = { see: L.cv, dark: D.cv, gray: Y.cv };
  }
  return cache;
}
// 皮上的三个孔（相对皮卡心）。刀刻过的地方。
const HOLE = [[4, -38], [28, -2], [8, 40]];

// —— 灯卡 ——
function lampCard(c, t, x, a) {
  if (a <= 0) return;
  const f = flame(t), P = path(x);
  c.save(); c.clip(P);
  c.fillStyle = '#171107'; c.fillRect(x - CARD.w / 2, TOP, CARD.w, CARD.h);
  const bg = c.createRadialGradient(x, CARD.y, 0, x, CARD.y, 300);
  bg.addColorStop(0, rgba(C.lamp, 0.16 * a)); bg.addColorStop(1, rgba(C.lampDeep, 0));
  c.fillStyle = bg; c.fillRect(x - CARD.w / 2, TOP, CARD.w, CARD.h);
  // 一盏吊在梁上的油灯：杆、碗、火苗
  const ly = CARD.y + f.dy;
  c.strokeStyle = rgba(C.bone, 0.28 * a); c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, TOP + 8); c.lineTo(x, ly - 40); c.stroke();
  c.fillStyle = rgba('#2a2018', 0.92 * a);
  c.beginPath(); c.moveTo(x - 32, ly - 26); c.lineTo(x + 32, ly - 26); c.lineTo(x + 18, ly - 2); c.lineTo(x - 18, ly - 2); c.closePath(); c.fill();
  lampGlow(c, x + f.dx, ly, 132, 0.98 * a * f.k, { tight: 0.62, core: 0.16 });
  c.restore();
  frame(c, x, a);
}

// —— 皮卡 ——
// o.fig：影人这块暗形的出现程度；o.holes：已经刻出来的孔；o.lit：孔里透光的程度
function hideCard(c, x, a, o = {}) {
  if (a <= 0) return;
  const { fig = 1, holes = [], lit = 1 } = o, P = path(x);
  c.save(); c.clip(P);
  const g = c.createLinearGradient(x - CARD.w / 2, 0, x + CARD.w / 2, 0);
  g.addColorStop(0, rgba(C.hideThick, 0.52 * a)); g.addColorStop(0.5, rgba(C.hide, 0.42 * a)); g.addColorStop(1, rgba(C.hideThick, 0.52 * a));
  c.fillStyle = g; c.fillRect(x - CARD.w / 2, TOP, CARD.w, CARD.h);
  if (fig > 0) {                                                     // 皮上的影人挡光，是一块暗形
    const [rx, ry, rw, rh] = rect(x);
    c.globalAlpha = 0.95 * fig * a; c.drawImage(figs().dark, rx, ry, rw, rh); c.globalAlpha = 1;
  }
  for (const [u, v] of holes) {                                      // 刻掉的地方，皮没了
    c.save(); c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000'; c.beginPath(); c.arc(x + u, CARD.y + v, 11, 0, TAU); c.fill(); c.restore();
  }
  c.restore();
  frame(c, x, a);
  for (const [u, v] of holes) {                                      // 光只从孔里过来
    c.save(); c.globalCompositeOperation = 'lighter';
    lampGlow(c, x + u, CARD.y + v, 26, 0.85 * lit * a, { tight: 0.82, core: 0.34 });
    c.restore();
  }
}

// —— 布卡 ——
// o.k 亮度；o.m 影人的放大；o.w 半影宽（逻辑像素）；o.fa 影人出现程度；o.gray 离得远时的去色程度
function clothCard(c, ctx, x, a, o = {}) {
  if (a <= 0) return;
  const { k = 1, m = 1, w = 0, fa = 1, gray = 0 } = o, P = path(x);
  c.save(); c.clip(P);
  c.globalAlpha = a; c.fillStyle = C.night; c.fillRect(x - CARD.w / 2, TOP, CARD.w, CARD.h);
  const cg = c.createRadialGradient(x, CARD.y, 0, x, CARD.y, 310);
  cg.addColorStop(0, '#fbf0d6'); cg.addColorStop(0.40, C.cloth); cg.addColorStop(1, C.clothEdge);
  c.globalAlpha = a * clamp(k);
  c.fillStyle = cg; c.fillRect(x - CARD.w / 2, TOP, CARD.w, CARD.h);
  c.globalAlpha = 1;
  // 影人的像：同一张图，按 m 放大、按 w 叠 N 次当模糊圈，再乘到布上
  const [rx, ry, rw, rh] = rect(x), F = figs();
  const g = ctx.P.begin(ctx.scale); g.drawImage(F.see, rx, ry, rw, rh);
  ctx.P.project(c, { lx: x, ly: CARD.y, m, w, scale: ctx.scale, alpha: a * clamp(k) * fa });
  if (gray > 0) {                                                     // 离布远，颜色往灰里退
    const g2 = ctx.P.begin(ctx.scale); g2.drawImage(F.gray, rx, ry, rw, rh);
    ctx.P.project(c, { lx: x, ly: CARD.y, m, w, scale: ctx.scale, alpha: a * clamp(k) * fa * gray });
  }
  c.restore();
  frame(c, x, a);
}

// —— 光路：灯 → 孔 → 布 ——
function beam(c, x0, y0, x1, y1, s0, s1, front, k) {
  const s = clamp((front - s0) / (s1 - s0)); if (s <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, rgba(C.lampHot, 0.55 * k)); g.addColorStop(1, rgba(C.lamp, 0.16 * k));
  c.strokeStyle = g; c.lineWidth = 2; c.setLineDash([8, 10]);
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(lerp(x0, x1, s), lerp(y0, y1, s)); c.stroke();
  c.restore();
}
function beams(c, front, holes, k) {
  if (k <= 0) return;
  holes.forEach(([u, v]) => {
    const hx = CARD.hide + u, hy = CARD.y + v, cx = CARD.cloth + u, cy = CARD.y + v;
    beam(c, CARD.lamp, CARD.y, hx, hy, -0.05, 0.55, front, k);
    beam(c, hx, hy, cx, cy, 0.5, 1.0, front, k);
    const a = ramp(front, 0.88, 1, EASE.sine);                        // 落到布上，亮一块
    if (a > 0) {
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, 58);
      g.addColorStop(0, rgba('#fff6e2', 0.8 * k * a)); g.addColorStop(0.5, rgba(C.cloth, 0.3 * k * a)); g.addColorStop(1, rgba(C.cloth, 0));
      c.fillStyle = g; c.fillRect(cx - 58, cy - 58, 116, 116); c.restore();
    }
  });
}

// ---------- P1 三样东西 ----------
function drawP1(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const aCard = ramp(tau, 0.2, 1.2, EASE.sine);
  const lampK = ramp(tau, 0.7, 2.4, EASE.settle);
  const aFig = ramp(tau, 1.1, 2.3, EASE.sine);
  const front = ramp(tau, 2.0, 6.4, EASE.draw);
  lampCard(c, ctx.t, CARD.lamp, aCard * lampK);
  hideCard(c, CARD.hide, aCard, { fig: aFig, holes: HOLE, lit: aFig });
  clothCard(c, ctx, CARD.cloth, aCard, { k: lampK * 0.95, m: 1, w: 0, fa: aFig });
  beams(c, front, HOLE, lampK);
  const aName = ramp(tau, 5.6, 6.6, EASE.sine);
  if (aName > 0) [['灯', CARD.lamp], ['刻空的皮', CARD.hide], ['布', CARD.cloth]].forEach(([s, x]) => {
    c.strokeStyle = rgba(C.bone, 0.24 * aName); c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, BOT + 8); c.lineTo(x, BOT + 24); c.stroke();
    text(c, s, x, BOT + 54, { size: 32, color: C.bone, align: 'center', tracking: 0.08, alpha: aName });
  });
  text(c, tx('P1', 'a'), CX, 985, { size: 36, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 7.4, SEQ.shots[0].dur - 0.3, 0.5) });
}

// ---------- P2 刻掉的地方 ----------
// 镜头对着同一张图版推近（灯卡和布卡随推近飞出画框），刀走一处，孔出一个，光立刻从那儿过来。
const KNIFE = [2.0, 3.8, 5.6];                                        // 每个孔刻好的时刻，对着镜头表的 click
function drawP2(c, tau, ctx) {
  c.fillStyle = '#0d0a06'; c.fillRect(0, 0, W, H);
  const z = 1 + 1.25 * ramp(tau, 0, 2.2, EASE.draw);
  const holes = HOLE.filter((_, i) => tau > KNIFE[i]);
  c.save();
  c.translate(CARD.hide, CARD.y); c.scale(z, z); c.translate(-CARD.hide, -CARD.y);
  lampCard(c, ctx.t, CARD.lamp, 0.85);
  hideCard(c, CARD.hide, 1, { fig: 1, holes, lit: 1 });
  clothCard(c, ctx, CARD.cloth, 1, { k: 0.85, m: 1, w: 0, fa: 1 });
  beams(c, 1, holes, 0.85);                                           // 光从孔里过来，再往布那边走
  // 刻刀：一把斜着使的平刀，刀尖落进孔里
  HOLE.forEach(([u, v], i) => {
    const t0 = KNIFE[i] - 0.9, t1 = KNIFE[i] + 0.4;
    const a = win(tau, t0, t1, 0.25, EASE.sine); if (a <= 0) return;
    const app = ramp(tau, t0, t0 + 0.72, EASE.draw), ang = -0.62, L = 215;
    const bx = CARD.hide + u, by = CARD.y + v;
    const tipX = lerp(bx + 130, bx, app), tipY = lerp(by - 165, by, app);
    const tailX = tipX - Math.cos(ang) * L, tailY = tipY - Math.sin(ang) * L;
    const kx = lerp(tipX, tailX, 0.42), ky = lerp(tipY, tailY, 0.42);
    c.save(); c.globalAlpha = a; c.lineCap = 'round';
    c.strokeStyle = 'rgba(18,13,8,.95)'; c.lineWidth = 15; c.beginPath(); c.moveTo(tipX, tipY); c.lineTo(kx, ky); c.stroke();
    c.strokeStyle = '#e8dcc2'; c.lineWidth = 8; c.beginPath(); c.moveTo(kx, ky); c.lineTo(tailX, tailY); c.stroke();
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba(C.lampHot, 0.85);
    c.beginPath(); c.arc(tipX, tipY, 7, 0, TAU); c.fill();
    c.restore();
  });
  c.restore();
  const sa = win(tau, 6.4, SEQ.shots[1].dur - 0.3, 0.5);              // 字幕压在皮卡上，先垫一层暗
  if (sa > 0) { const g = c.createLinearGradient(0, 880, 0, H); g.addColorStop(0, 'rgba(10,7,4,0)'); g.addColorStop(1, `rgba(10,7,4,${0.82 * sa})`); c.fillStyle = g; c.fillRect(0, 880, W, H - 880); }
  text(c, tx('P2', 'a'), CX, 985, { size: 36, color: C.bone, align: 'center', tracking: 0.04, alpha: sa });
}

// ---------- P3 离布远近 ----------
// 皮装在滑杆上：往灯那边推，影子涨大发虚；贴回布上，又小又锐。读数照几何光学走。
const DN = 0.45, SS = 0.09, BLUR_K = 380;                             // 最远距离、灯焰宽 s（与 D 同单位）、w → 像素的比例
function dist(tau) {
  const u = tau - T.P3;
  return DN * (ramp(u, 1.0, 3.8, EASE.draw) - ramp(u, 5.4, 7.8, EASE.draw));
}
function drawP3(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const d = Math.max(0, dist(tau)), u = d / DN, hideX = CARD.hide - 150 * u;
  const { m, w } = optics(1, d, SS);
  // 滑杆
  c.save(); c.strokeStyle = rgba(C.bone, 0.22); c.lineWidth = 2;
  c.beginPath(); c.moveTo(CARD.lamp + 70, RAIL); c.lineTo(CARD.cloth - 40, RAIL); c.stroke();
  c.fillStyle = rgba(C.bone, 0.34); c.fillRect(hideX - 34, RAIL - 5, 68, 12);          // 滑块
  c.strokeStyle = rgba(C.bone, 0.22); c.lineWidth = 2;
  c.beginPath(); c.moveTo(hideX, BOT); c.lineTo(hideX, RAIL); c.stroke(); c.restore();
  lampCard(c, ctx.t, CARD.lamp, 0.9);
  hideCard(c, hideX, 1, { fig: 1, holes: HOLE, lit: 0.5 });
  clothCard(c, ctx, CARD.cloth, 1, { k: 0.95, m, w: w * BLUR_K, gray: 0.7 * u });
  const ra = ramp(tau, 0.6, 1.5, EASE.sine);
  label(c, `d  ${d.toFixed(2)}      D  1.00`, 150, 178, { size: 21, color: C.boneSoft, alpha: ra });
  label(c, `m = D/(D-d)     ${m.toFixed(2)}`, 150, 226, { size: 21, color: rgba(C.lamp, 0.9), alpha: ra });
  label(c, `w = s·d/(D-d)   ${(w * BLUR_K).toFixed(1)} px`, 150, 262, { size: 21, color: rgba(C.lamp, 0.9), alpha: ra });
  text(c, tx('P3', 'f'), CX, 985, { size: 32, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 1.0, SEQ.shots[2].dur - 0.3, 0.5) });
}

export function drawP(c, tau, ctx) {
  if (tau < T.P2) return drawP1(c, tau, ctx);
  if (tau < T.P3) return drawP2(c, tau - T.P2, ctx);
  return drawP3(c, tau, ctx);
}
