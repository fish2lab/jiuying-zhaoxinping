// R1 城中空场上的影戏台，照传统影戏台的形制搭：离地的台板、立柱、席棚顶带出檐；
// 正面是台口——亮子绷在框里，框上一道镂空的花檐，两侧黑边幕把后台遮住；台内一盏灯在亮子背后；
// 侧面是一围苇席，灯从里面照透，乐手（板鼓、四弦、大锣）的影子落在席上。
//
// 尺子：一米 = 31 单位（亮子 2 米宽正好 62），整座城（R1-town.js）用同一把尺子，台子不再放大。
// 《人民日报》2023：望奎的简装戏台 3 米见方、高 2 米、呈屋脊状；字幕照原文说「两三米高的戏台」。
// 按这个搭：台宽 92（3.0 米）、进深 93（3.0 米）；台板离地 8（0.26 米）；檐口 75（2.4 米，台板以上 2.2 米）；屋脊 90（2.9 米）。
// 亮子 62×29（2.0×0.94 米，宽高约 2.1:1，照新华网、人民网黑龙江那几张亮子照片），下沿离台面 27（0.87 米，齐操签人的腰）。
//
// 世界坐标同 R1-iso.js：y 朝上，地面 y=0，亮子朝 +z（观众在 +z）。tau 是段内秒（搭台的进度），t 是全片秒（灯焰、乐手）。
import { clamp, lerp, ramp, EASE, TAU } from '../engine/time.js';
import { C, rgba, mixHex } from '../engine/tokens.js';
import { onPlane, poly3 } from '../engine/space.js';
import { flame } from '../engine/light.js';
import { monolith } from './R1-scenes.js';

// 亮子：宽 cw、高 ch、下沿离地 y0；deep 是台的进深。BOOTH 这个名字和字段沿用旧影棚，R1-cloth.js 按它推镜头。
// 台立在十字街口空场的北半边，台口朝南：台口在街口以北 6 米（R1-town.js 的 STAGE_Z）。
export const BOOTH = { x: 0, z: -186, cw: 62, ch: 29, y0: 35, deep: 88 };
export const CLOTH_O = [BOOTH.x - BOOTH.cw / 2, BOOTH.y0 + BOOTH.ch, BOOTH.z + 0.6];  // 布面贴图 (0,0) 的世界点

const CX = BOOTH.x, ZF = BOOTH.z, HW = 46;
const X0 = CX - HW, X1 = CX + HW;               // 台宽
const ZB = ZF - BOOTH.deep, ZP = ZF + 5;        // 后沿、台板前沿
const ZC = ZF + 3;                              // 前排柱子
const PL = 8;                                   // 台面高
const EV = 75, BEAM = 72;                       // 檐柱顶、檐枋下皮（花檐顶）
const RIDGE = 90, ZM = (ZB + ZC) / 2;          // 屋脊高、屋脊位置
const OVF = 9, OVB = 9, EAVE = 77;              // 前后出檐、檐口高
const FX = BOOTH.cw / 2 + 2.5;                  // 亮子框立柱离中线
const SIDE_U = ZF + 1 - ZB;                     // 侧面苇席的长度
const SLITS = [27, 63];                          // 苇席的两道接缝（从台口往后量）

// ---------- 小画具：面、盒子、方木 ----------
const LIGHT = [-0.45, 0.8, -0.35];
export const shadeOf = n => { const d = (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / Math.hypot(...n); return d > 0.5 ? 0 : d > -0.05 ? 1 : 2; };
export const visible = (V, n) => n[0] * V.F[0] + n[1] * V.F[1] + n[2] * V.F[2] > 1e-6;
export function face(c, V, pts, n, pal, fills = pal.face) {
  if (!visible(V, n)) return;
  poly3(c, V, pts); c.fillStyle = fills[Math.min(fills.length - 1, shadeOf(n))]; c.fill(); c.stroke();
}
export function box(c, V, [x0, y0, z0], [x1, y1, z1], pal, fills = pal.face) {
  face(c, V, [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], pal, fills);
  face(c, V, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], pal, fills);
  face(c, V, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], pal, fills);
  face(c, V, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], pal, fills);
  face(c, V, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], pal, fills);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 方木：从 a 到 b、截面 w×w。凸体，只画朝镜头的面，面与面不会互相压错
function stick(c, V, a, b, w, pal) {
  const d = unit(sub(b, a));
  const p = unit(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : cross(d, [0, 1, 0])), q = cross(d, p);
  const h = w / 2, corner = (o, i, j) => add(add(o, p, i * h), q, j * h);
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4];
    const n = add(add([0, 0, 0], p, i0 + i1), q, j0 + j1);
    face(c, V, [corner(a, i0, j0), corner(a, i1, j1), corner(b, i1, j1), corner(b, i0, j0)], n, pal);
  }
  face(c, V, ring.map(([i, j]) => corner(b, i, j)), d, pal);
  face(c, V, ring.map(([i, j]) => corner(a, i, j)), [-d[0], -d[1], -d[2]], pal);
}

// 地上一摊光：在地平面里画圆形渐变，投出来自然是椭圆
export function pool(c, V, x, z, r, k, col = C.lamp) {
  if (k <= 0) return;
  onPlane(c, V, [x, 0, z], [1, 0, 0], [0, 0, 1], () => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(col, 0.55 * k)); g.addColorStop(0.35, rgba(C.lampDeep, 0.22 * k)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
  });
}

// ---------- 搭台的进度（段内秒）----------
// R1c（8–12 秒）：镜头沿南大街走到街口时，木杆一根根立起来，横梁架上，台板从后往前铺，亮子框立在台口。
// R1d（12 秒起）：天黑下来的同时上席棚、挂边幕、围苇席、绷布、装花檐，14.1 秒搭完；14.4 秒灯亮（R1-cloth.js 的 screenK）。
// 尾声 Z1 把段内秒从 25 倒回 14.4，这时台要还是搭好的：别让哪一样晚过 14.3 秒。
// 立柱：[x, z, 高, 倒着时朝哪边（xz 平面的角度）, 起立的时刻]
const POSTS = [
  [X0, ZC, EV, Math.PI / 2 + 0.25, 9.4], [X1, ZC, EV, Math.PI / 2 - 0.2, 9.6],
  [X0, ZB, EV, -Math.PI / 2 - 0.2, 9.85], [X1, ZB, EV, -Math.PI / 2 + 0.25, 10.05],
  [X0, ZM, RIDGE, Math.PI + 0.1, 10.3], [X1, ZM, RIDGE, -0.1, 10.5],
];
const rise = (tau, t0) => ramp(tau, t0, t0 + 0.95, EASE.settle);
const BEAMS = [                                   // [a, b, 截面, 开始]
  [[X0 - 3, EV - 2, ZC], [X1 + 3, EV - 2, ZC], 4, 10.75],     // 前檐枋
  [[X0 - 3, EV - 2, ZB], [X1 + 3, EV - 2, ZB], 4, 10.95],     // 后檐枋
  [[X0, EV - 2, ZB - 2], [X0, EV - 2, ZC + 2], 3.4, 11.1],    // 两侧的枋
  [[X1, EV - 2, ZB - 2], [X1, EV - 2, ZC + 2], 3.4, 11.25],
  [[X0 - 7, RIDGE - 2, ZM], [X1 + 7, RIDGE - 2, ZM], 4, 11.45], // 脊檩
];
const grow = (tau, t0, d = 0.6) => ramp(tau, t0, t0 + d, EASE.draw);
export function buildState(tau) {
  return {
    deck: grow(tau, 10.6, 1.3),                      // 台板
    frame: grow(tau, 11.6, 0.7),                     // 亮子框
    rafters: grow(tau, 11.4, 0.9),                   // 椽子
    roof: grow(tau, 12.3, 1.2),                      // 席棚顶
    drape: grow(tau, 12.6, 1.0),                     // 前面两扇黑边幕
    mat: grow(tau, 12.5, 1.2),                       // 侧面、后面的苇席
    ledge: grow(tau, 12.4, 0.6),                     // 亮子下的台案挡板
    cloth: grow(tau, 12.9, 0.9),                     // 绷布
    eave: grow(tau, 13.4, 0.7),                      // 花檐
  };
}

// ---------- 帷幔与苇席（画在一块平面里，u 横、v 向下）----------
function drapeIn(c, w, h, k, pal, lw) {
  if (k <= 0) return;
  const hh = h * k, n = Math.max(2, Math.round(w / 3));
  for (let i = 0; i < n; i++) { c.fillStyle = pal.drape[i % 2]; c.fillRect((i / n) * w, 0, w / n + 0.05, hh); }
  // 下摆略带弧，一褶一褶
  c.beginPath(); for (let i = 0; i <= n; i++) { const u = (i / n) * w; c.lineTo(u, hh + (i % 2 ? 0.6 : 0)); } c.strokeStyle = pal.line; c.lineWidth = lw; c.stroke();
  c.strokeRect(0, 0, w, hh);
}
function matIn(c, w, h, k, pal, lw, fine) {
  if (k <= 0) return;
  const hh = h * k;
  c.fillStyle = pal.mat[0]; c.fillRect(0, 0, w, hh);
  if (fine) {                                      // 席纹：斜向的细线，近了才画
    c.save(); c.beginPath(); c.rect(0, 0, w, hh); c.clip(); c.beginPath();
    for (let s = -hh; s < w; s += 2.4) { c.moveTo(s, 0); c.lineTo(s + hh, hh); }
    c.strokeStyle = pal.lineSoft; c.lineWidth = lw * 0.6; c.stroke(); c.restore();
  }
  c.strokeStyle = pal.line; c.lineWidth = lw; c.strokeRect(0, 0, w, hh);
}

// ---------- 乐手的影子：侧影，坐在凳上，脸朝台口（-u）----------
// 在苇席平面里画，(x, y) 是凳脚落地的点，h 是坐姿影子的身量。动作按全片秒 t。
function musician(c, x, y, h, kind, t, col) {
  const d = -1, P = (u, v) => [x + d * u * h, y - v * h];
  c.save(); c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  const L = (pts, w) => { c.lineWidth = w * h; c.beginPath(); pts.forEach((q, i) => { const [a, b] = P(...q); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); };
  // 凳子
  L([[-0.13, 0], [-0.11, 0.27]], 0.035); L([[0.13, 0], [0.11, 0.27]], 0.035); L([[-0.15, 0.28], [0.15, 0.28]], 0.05);
  // 腿、身子、头
  const lean = kind === 'gong' ? 0.02 : 0.05;
  L([[0, 0.33], [0.27, 0.35], [0.29, 0.02], [0.36, 0.0]], 0.1);
  L([[-0.02, 0.33], [lean, 0.66]], 0.17);
  const [hx, hy] = P(lean + 0.03, 0.78); c.beginPath(); c.arc(hx, hy, 0.075 * h, 0, TAU); c.fill();
  const sh = [lean, 0.62];
  if (kind === 'sixian') {
    // 四弦：琴杆立在左腿上，弓横着来回拉
    L([[0.2, 0.36], [0.17, 0.98]], 0.022);
    L([[0.16, 0.36], [0.24, 0.36], [0.24, 0.46], [0.16, 0.46]], 0.05);
    const s = Math.sin(t * 2.3) * 0.5 + 0.5, bx = lerp(-0.12, 0.08, s);
    L([[bx - 0.05, 0.44], [bx + 0.36, 0.44]], 0.014);
    L([sh, [bx - 0.02, 0.5], [bx - 0.04, 0.44]], 0.05);
    L([sh, [0.12, 0.62], [0.18, 0.78]], 0.05);
  } else if (kind === 'gong') {
    // 大锣：一手提着锣绳，一手拿槌，隔一阵敲一下
    const ph = (t * 0.45) % 1, hit = ph < 0.12 ? Math.sin((ph / 0.12) * Math.PI) : 0;
    L([sh, [0.2, 0.68], [0.3, 0.78]], 0.05);
    L([[0.3, 0.78], [0.33, 0.66]], 0.01);
    c.beginPath(); const [gx, gy] = P(0.34, 0.54); c.ellipse(gx, gy, 0.13 * h, 0.14 * h, 0, 0, TAU); c.fill();
    const mx = lerp(0.08, 0.2, hit);
    L([sh, [mx - 0.02, 0.5], [mx + 0.03, 0.56]], 0.05);
    L([[mx + 0.03, 0.56], [mx + 0.16, 0.6]], 0.02);
  } else {
    // 板鼓：鼓架三条腿，鼓面齐胸，两根鼓签轮着点
    L([[0.36, 0], [0.4, 0.42]], 0.02); L([[0.46, 0], [0.4, 0.42]], 0.02);
    L([[0.3, 0.42], [0.5, 0.42], [0.5, 0.5], [0.3, 0.5]], 0.07);
    for (const [k, ph] of [[0, 0], [1, Math.PI]]) {
      const lift = Math.max(0, Math.sin(t * 6.2 + ph)) * 0.08, ex = 0.2 + 0.06 * k;
      L([sh, [ex, 0.54 + lift * 0.4], [ex + 0.06, 0.58 + lift]], 0.045);
      L([[ex + 0.06, 0.58 + lift], [0.34 + 0.05 * k, 0.53]], 0.014);
    }
  }
  c.restore();
}

// ---------- 花檐：亮子上方一道镂空的横楣，两头垂下雀替。只用骨色和灯色 ----------
// 平面坐标：u 沿 +x，v 向下；(0,0) 在花檐左上角。亮子的上沿在 v=EH，左右边在 u=SL、u=SR。
const EL = CX - FX - 3.5, EW = 2 * (FX + 3.5), EH = BEAM - (BOOTH.y0 + BOOTH.ch);
const SL = CX - BOOTH.cw / 2 - EL, SR = SL + BOOTH.cw;
function eaveEdge(u) {                            // 花檐下沿：中间一串浅弧，两头的雀替垂进亮子角
  let v = EH - 0.6;
  const inner = u >= SL && u <= SR;
  if (inner) v += 1.6 * Math.abs(Math.sin(((u - SL) / BOOTH.cw) * Math.PI * 9));
  const dl = u - SL, dr = SR - u, span = 11;
  if (dl > -1 && dl < span) v = Math.max(v, EH + 7 * Math.pow(1 - clamp(dl / span), 1.6));
  if (dr > -1 && dr < span) v = Math.max(v, EH + 7 * Math.pow(1 - clamp(dr / span), 1.6));
  return v;
}
function eavePath(drop) {
  const p = new Path2D(); p.moveTo(0, drop); p.lineTo(EW, drop);
  for (let i = 120; i >= 0; i--) { const u = (i / 120) * EW; p.lineTo(u, drop + eaveEdge(u)); }
  p.closePath(); return p;
}
function eaveCuts(drop) {                         // 镂空的刻线：通长一道回纹，正中一团花，两头雀替里一笔卷草
  const p = new Path2D(), lo = drop + EH * 0.3, hi = drop + EH * 0.68, mid = EW / 2, R = EH * 0.36, per = 3.2;
  // 菱花格：两道交叉的折线排出一串菱形，上下各一道边线，中间给团花让出位置
  for (const [a, b] of [[4, mid - R - 2], [mid + R + 2, EW - 4]]) {
    const n = Math.max(1, Math.round((b - a) / per)), st = (b - a) / n;
    p.moveTo(a, lo); p.lineTo(b, lo); p.moveTo(a, hi); p.lineTo(b, hi);
    for (const flip of [0, 1]) { p.moveTo(a, flip ? hi : lo); for (let k = 1; k <= 2 * n; k++) p.lineTo(a + (k * st) / 2, (k + flip) % 2 ? hi : lo); }
    p.moveTo(a, lo); p.lineTo(a, hi); p.moveTo(b, lo); p.lineTo(b, hi);
  }
  // 团花：一圈外环、八瓣
  const cy = drop + EH * 0.49;
  p.moveTo(mid + R, cy); p.arc(mid, cy, R, 0, TAU);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU, a2 = a + TAU / 16, r1 = R * 0.28, r2 = R * 0.8;
    p.moveTo(mid + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    p.quadraticCurveTo(mid + Math.cos(a2) * r2 * 1.15, cy + Math.sin(a2) * r2 * 1.15, mid + Math.cos(a + TAU / 8) * r1, cy + Math.sin(a + TAU / 8) * r1);
  }
  // 雀替里的卷草：从亮子角往外卷一笔
  for (const [u, sg] of [[SL, 1], [SR, -1]]) {
    const v = drop + EH;
    p.moveTo(u + sg * 0.9, v + 5.0);
    p.bezierCurveTo(u + sg * 1.4, v + 2.0, u + sg * 4.5, v + 0.6, u + sg * 7.5, v + 0.9);
    p.moveTo(u + sg * 3.4, v + 2.4); p.arc(u + sg * 2.6, v + 2.4, 0.8, 0, TAU);
  }
  return p;
}

// ---------- 整座台 ----------
// K：灯（亮子透出来的亮度，0 是灯灭）；board === 'dark'：亮子换成不亮的黑板（第八轮 B3）。
export function stage(c, V, pal, o) {
  const { K = 0, t = 0, tau = 99, fine = null, board = null } = o;
  const B = buildState(tau), z = V.z, lwBig = Math.max(0.8, 1.2 * Math.min(2, z)), lwSm = Math.max(0.5, 0.75 * Math.min(2, z));
  const lit = board === 'dark' ? 0 : K, fl = flame(t).k;
  const planeLw = px => px / Math.max(0.2, z);
  c.strokeStyle = pal.line;

  // 立柱：倒在地上 → 立起来。先画台面以下那截（会被台板挡住），台面以上那截之后再画
  const posts = POSTS.map(([x, zz, h, ang, t0]) => {
    const r = rise(tau, t0), th = lerp(0, Math.PI / 2, r), dir = [Math.cos(ang), 0, Math.sin(ang)];
    const a = [x, 0, zz], up = [Math.cos(th) * dir[0], Math.sin(th), Math.cos(th) * dir[2]];
    return { a, up, h, upright: r > 0.999, w: 4 };
  });
  const postPart = (p, from, to) => { c.lineWidth = lwSm; stick(c, V, add(p.a, p.up, from), add(p.a, p.up, to), p.w, pal); };
  for (const p of posts) if (p.upright) postPart(p, 0, PL);

  // 台板：从后往前铺；前脸是一圈苇席裙
  if (B.deck > 0) {
    const zf = lerp(ZB - 2, ZP, B.deck);
    c.lineWidth = lwBig;
    box(c, V, [X0 - 2, PL - 3, ZB - 2], [X1 + 2, PL, zf], pal);
    face(c, V, [[X0 - 2, 0, zf], [X1 + 2, 0, zf], [X1 + 2, PL - 3, zf], [X0 - 2, PL - 3, zf]], [0, 0, 1], pal, pal.mat);
    face(c, V, [[X1 + 2, 0, ZB - 2], [X1 + 2, PL - 3, ZB - 2], [X1 + 2, PL - 3, zf], [X1 + 2, 0, zf]], [1, 0, 0], pal, pal.mat);
    // 台板的缝
    if (z > 1.2) {
      c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = lwSm * 0.7; c.beginPath();
      for (let x = X0 + 8; x < X1; x += 8) { const a = V.P([x, PL, ZB - 2]), b = V.P([x, PL, zf]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      c.stroke(); c.restore();
    }
  }
  // 倒着的木杆（还没立起来的）在台板之前画完，免得压在台板上
  for (const p of posts) if (!p.upright) postPart(p, 0, p.h);

  // 后面、左侧的苇席（里面那一面）：只有搭台时、前面和右侧还敞着的时候看得见
  const matH = EV - 2 - PL;
  c.lineWidth = lwSm;
  if (B.mat > 0) {
    onPlane(c, V, [X0 + 2, EV - 4, ZB + 2], [1, 0, 0], [0, -1, 0], () => matIn(c, X1 - X0 - 4, matH - 2, B.mat, pal, planeLw(1), false));
    onPlane(c, V, [X0 + 2, EV - 4, ZB + 2], [0, 0, 1], [0, -1, 0], () => matIn(c, ZF - ZB - 2, matH - 2, B.mat, pal, planeLw(1), false));
  }
  // 后排、左侧的柱子（台面以上）
  for (const i of [2, 4, 3]) if (posts[i].upright) postPart(posts[i], PL - 0.1, posts[i].h);
  c.lineWidth = lwSm;
  for (const i of [1, 2]) { const [a, b, w, t0] = BEAMS[i]; const u = grow(tau, t0); if (u > 0) stick(c, V, a, [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], w, pal); }

  // ---- 台口（z = ZF 那一面）----
  // 两扇黑边幕：从檐枋往下放
  const dW = (CX - FX - 1.5) - (X0 + 2);
  onPlane(c, V, [X0 + 2, BEAM, ZF + 0.3], [1, 0, 0], [0, -1, 0], () => drapeIn(c, dW, BEAM - PL, B.drape, pal, planeLw(1)));
  onPlane(c, V, [CX + FX + 1.5, BEAM, ZF + 0.3], [1, 0, 0], [0, -1, 0], () => drapeIn(c, dW, BEAM - PL, B.drape, pal, planeLw(1)));
  // 亮子：白天一块素布；夜里灯从背后照透；board='dark' 时一块不亮的黑板
  const { cw, ch } = BOOTH;
  if (B.cloth > 0) onPlane(c, V, CLOTH_O, [1, 0, 0], [0, -1, 0], () => {
    c.save(); c.beginPath(); c.rect(-0.5, -0.5, cw + 1, ch * B.cloth + 0.5); c.clip();
    if (board === 'dark') {
      const g = c.createLinearGradient(0, 0, cw * 0.85, ch);
      g.addColorStop(0, mixHex(C.night, C.screen, 0.8)); g.addColorStop(0.46, mixHex(C.night, C.bone, 0.075)); g.addColorStop(1, mixHex(C.night, C.screen, 0.6));
      c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      c.globalCompositeOperation = 'lighter';
      const s = c.createLinearGradient(0, ch, cw, 0);
      s.addColorStop(0, rgba(C.lamp, 0)); s.addColorStop(0.4, rgba(C.lamp, 0.05)); s.addColorStop(0.6, rgba(C.lamp, 0.02)); s.addColorStop(1, rgba(C.lamp, 0));
      c.fillStyle = s; c.fillRect(0, 0, cw, ch);
    } else {
      c.fillStyle = mixHex(pal.face[0], C.cloth, 0.5); c.fillRect(0, 0, cw, ch);
    }
    c.restore();
    if (board !== 'dark' && K > 0) monolith(c, t, { rect: [0, 0, cw, ch], lamp: [cw / 2, ch * 0.42], k: K, rr: fine?.rr || 0, pitch: fine?.pitch || 4 });
    c.strokeStyle = pal.line; c.lineWidth = planeLw(1.2 * Math.min(2, z)); c.strokeRect(0, 0, cw, ch * B.cloth);
  });

  // 台案：亮子下沿到台面之间的挡板（后面就是操签人的台案）
  if (B.ledge > 0) { c.lineWidth = lwSm; box(c, V, [CX - FX - 1.5, PL, ZF], [CX + FX + 1.5, lerp(PL, BOOTH.y0 - 0.5, B.ledge), ZF + 1.6], pal, pal.wood); }
  // 亮子框：两根立框、上下两道横框
  if (B.frame > 0) {
    c.lineWidth = lwSm;
    const top = lerp(PL, BEAM, B.frame);
    for (const s of [-1, 1]) stick(c, V, [CX + s * FX, PL, ZF + 1.2], [CX + s * FX, top, ZF + 1.2], 3, pal);
    if (B.frame >= 1) {
      stick(c, V, [CX - FX, BOOTH.y0 - 1, ZF + 1.2], [CX + FX, BOOTH.y0 - 1, ZF + 1.2], 2.2, pal);
      stick(c, V, [CX - FX, BOOTH.y0 + BOOTH.ch + 1, ZF + 1.2], [CX + FX, BOOTH.y0 + BOOTH.ch + 1, ZF + 1.2], 2.2, pal);
    }
  }
  // ---- 右侧（+x）的苇席：灯从里面照透，乐手的影子落在上面；两道接缝漏光 ----
  if (B.mat > 0 && visible(V, [1, 0, 0])) onPlane(c, V, [X1 + 0.6, EV - 4, ZF + 1], [0, 0, -1], [0, -1, 0], () => {
    const w = SIDE_U, h = matH - 2, hh = h * B.mat;
    matIn(c, w, h, B.mat, pal, planeLw(1), z > 1.6);
    if (lit > 0 && B.mat >= 1) {
      c.save(); c.beginPath(); c.rect(0, 0, w, hh); c.clip();
      c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, rgba(C.lamp, 0.26 * lit * fl)); g.addColorStop(0.45, rgba(C.lampDeep, 0.22 * lit * fl)); g.addColorStop(1, rgba(C.lampDeep, 0.06 * lit));
      c.fillStyle = g; c.fillRect(0, 0, w, hh);
      const gv = c.createLinearGradient(0, 0, 0, hh);
      gv.addColorStop(0, rgba(C.lampDeep, 0.10 * lit)); gv.addColorStop(1, rgba(C.lampDeep, 0));
      c.fillStyle = gv; c.fillRect(0, 0, w, hh);
      c.globalCompositeOperation = 'source-over';
      // 影子：比席面暗一大截，坐着的身量（影子比人大一点，灯离得近）
      const sc = mixHex(pal.mat[0], C.night, 0.72);
      c.globalAlpha = clamp(lit * 1.4);
      musician(c, 33, h, 33, 'drum', t, sc);
      musician(c, 48, h, 34, 'sixian', t + 0.7, sc);
      musician(c, 74, h, 34, 'gong', t + 1.3, sc);
      c.restore();
      // 接缝：两条亮线
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const u of SLITS) {
        const g2 = c.createLinearGradient(u - 2.5, 0, u + 2.5, 0);
        g2.addColorStop(0, rgba(C.lampDeep, 0)); g2.addColorStop(0.5, rgba(C.lampHot, 0.75 * lit * fl)); g2.addColorStop(1, rgba(C.lampDeep, 0));
        c.fillStyle = g2; c.fillRect(u - 2.5, 0, 5, hh);
      }
      c.restore();
    }
    if (B.mat >= 1) { c.strokeStyle = pal.line; c.lineWidth = planeLw(0.8); c.beginPath(); for (const u of SLITS) { c.moveTo(u, 0); c.lineTo(u, hh); } c.stroke(); }
  });

  // 前排、右侧的柱子（台面以上）
  for (const i of [5, 0, 1]) if (posts[i].upright) postPart(posts[i], PL - 0.1, posts[i].h);
  c.lineWidth = lwSm;
  for (const i of [3, 0, 4]) { const [a, b, w, t0] = BEAMS[i]; const u = grow(tau, t0); if (u > 0) stick(c, V, a, [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], w, pal); }

  // ---- 花檐：从檐枋下面放下来；镂空处透出台里的灯 ----
  if (B.eave > 0) onPlane(c, V, [EL, BEAM, ZF + 2.8], [1, 0, 0], [0, -1, 0], () => {
    const drop = -(1 - B.eave) * EH;
    c.save(); c.beginPath(); c.rect(-2, 0, EW + 4, EH * 3); c.clip();
    const p = eavePath(drop), cuts = eaveCuts(drop);
    c.fillStyle = lit > 0 ? mixHex(pal.face[0], C.clothEdge, 0.45 * lit) : pal.face[0]; c.fill(p);
    // 一道内框线，像彩绘的边
    c.save(); c.clip(p); c.strokeStyle = pal.lineSoft; c.lineWidth = planeLw(0.8); c.strokeRect(1.4, drop + 1.4, EW - 2.8, EH - 3.6); c.restore();
    // 刻空的线：白天是暗缝，灯亮了透出台里的光
    c.save(); c.clip(p); c.lineCap = 'butt'; c.lineJoin = 'miter'; c.lineWidth = 0.42;
    c.strokeStyle = lit > 0 ? mixHex(pal.face[2], C.lamp, clamp(lit * 0.75)) : pal.face[2]; c.stroke(cuts);
    if (lit > 0) { c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lampHot, 0.18 * lit * fl); c.stroke(cuts); }
    c.restore();
    c.strokeStyle = pal.line; c.lineWidth = planeLw(1); c.stroke(p);
    c.restore();
  });

  // ---- 席棚顶：先是椽子，再一片片铺席 ----
  const xa = X0 - 7, xb = X1 + 7, zFe = ZC + OVF, zBe = ZB - OVB;
  const rafter = (zz, u) => { const p = [lerp(EAVE, RIDGE, u), lerp(zz, ZM, u)]; return p; };
  if (B.rafters > 0 && B.roof < 1) {
    c.lineWidth = lwSm;
    for (let x = xa + 2; x <= xb - 2; x += (xb - xa - 4) / 6) for (const zz of [zBe, zFe]) {
      const [y1, z1] = rafter(zz, B.rafters); stick(c, V, [x, EAVE, zz], [x, y1, z1], 1.8, pal);
    }
  }
  if (B.roof > 0) {
    c.lineWidth = lwBig;
    const [yb, zb] = rafter(zBe, B.roof), [yf, zf] = rafter(zFe, B.roof);
    face(c, V, [[xa, EAVE, zBe], [xb, EAVE, zBe], [xb, yb, zb], [xa, yb, zb]], [0, ZM - zBe, -(RIDGE - EAVE)], pal, pal.roofMat);
    // 山面：一块三角的席
    if (B.roof >= 1) face(c, V, [[xb - 0.4, EAVE, zBe], [xb - 0.4, EAVE, zFe], [xb - 0.4, RIDGE, ZM]], [1, 0, 0], pal, pal.mat);
    const front = [[xa, EAVE, zFe], [xb, EAVE, zFe], [xb, yf, zf], [xa, yf, zf]];
    face(c, V, front, [0, zFe - ZM, RIDGE - EAVE], pal, pal.roofMat);
    // 席的接缝：顺坡的几道线
    if (z > 0.9) {
      c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = lwSm * 0.8; c.beginPath();
      for (let x = xa + 9; x < xb - 4; x += 9) { const a = V.P([x, EAVE, zFe]), b = V.P([x, yf, zf]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      c.stroke(); c.restore();
    }
    // 屋脊上一道雪
    if (B.roof >= 1 && V.F[1] > 0) { c.save(); c.strokeStyle = pal.face[0]; c.lineWidth = Math.max(1, 2.4 * z); const a = V.P([xa + 1, RIDGE, ZM]), b = V.P([xb - 1, RIDGE, ZM]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.restore(); }
  }

  // ---- 外泄的光：亮子前地上一摊、整座台一团（不亮的黑板不泄光；推到布面织纹时不加）----
  if (lit > 0 && !(fine && fine.rr > 0)) {
    const f = fl * lit * (fine ? 1 - clamp(z / 27) : 1);
    pool(c, V, CX, ZF + 150, 330, 0.85 * f);          // 台前一摊，盖住坐着的人（台口往前 2–8 米）
    pool(c, V, X1 + 40, ZF - 45, 90, 0.25 * f);
    const p = V.P([CX, BOOTH.y0 + ch / 2, ZF]);
    c.save(); c.globalCompositeOperation = 'lighter';
    const gr = 190 * z, g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], gr);
    g.addColorStop(0, rgba(C.lampHot, 0.16 * f)); g.addColorStop(0.4, rgba(C.lampDeep, 0.10 * f)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.fillStyle = g; c.fillRect(p[0] - gr, p[1] - gr, 2 * gr, 2 * gr); c.restore();
  }
}

// ---------- 台前的长凳 ----------
// 一排一条长凳，按座位切成一段一段，每段跟着坐在上面的那个人排深度（凳子先画，人后画）。
// segs: [{ x0, x1, z }]；k 是摆凳子的进度。
export function benchSeg(c, V, s, pal, k) {
  if (k <= 0) return;
  const h = 5 * k, d = 3.4, { x0, x1, z } = s;
  c.lineWidth = Math.max(0.5, 0.8 * Math.min(2, V.z));
  // 凳腿
  for (const x of [x0 + 2, x1 - 2]) if (s.leg !== false) { const a = V.P([x, 0, z + d]), b = V.P([x, h, z + d]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.strokeStyle = pal.line; c.stroke(); }
  // 凳面：顶面和前沿，接缝处不描边
  const top = [[x0, h, z - d], [x1, h, z - d], [x1, h, z + d], [x0, h, z + d]], fr = [[x0, h - 1.4, z + d], [x1, h - 1.4, z + d], [x1, h, z + d], [x0, h, z + d]];
  poly3(c, V, top); c.fillStyle = pal.face[0]; c.fill();
  poly3(c, V, fr); c.fillStyle = pal.face[1]; c.fill();
  c.strokeStyle = pal.line; c.beginPath();
  for (const [a, b] of [[[x0, h, z - d], [x1, h, z - d]], [[x0, h, z + d], [x1, h, z + d]], [[x0, h - 1.4, z + d], [x1, h - 1.4, z + d]]]) { const p = V.P(a), q = V.P(b); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
  if (s.first) { const p = V.P([x0, h, z - d]), q = V.P([x0, h, z + d]), r = V.P([x0, h - 1.4, z + d]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.lineTo(r[0], r[1]); }
  if (s.last) { const p = V.P([x1, h, z - d]), q = V.P([x1, h, z + d]), r = V.P([x1, h - 1.4, z + d]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.lineTo(r[0], r[1]); }
  c.stroke();
}
