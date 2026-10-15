// R1（三 · 亮子）的画具：三个荒原远景、白碑（亮子）本体、人影剪影、布的织纹。
// 全部矢量，只由时间决定；雪、灯焰按全片时间 ctx.t 走，段与段相接时不跳。
// 颜色只从 tokens 取；不读时钟，不用 Math.random，不用 ctx.filter。
import { clamp, lerp, TAU, hash, fbm1, noise1 } from '../engine/time.js';
import { C, W, H, rgba, mixHex } from '../engine/tokens.js';
import { cloth, flame } from '../engine/light.js';
import { layer as offLayer, strokeOutline } from '../engine/paint.js';

// ---------- 小工具 ----------
const poly = (pts, close = true) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); if (close) p.closePath(); return p; };
const rad = (c, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); for (const [o, col] of stops) g.addColorStop(o, col); return g; };

// 一层剪影：顶边是折线，往下一直填到画面外。rim 是背面那盏灯在山脊上缘留下的一条亮。
function layer(c, top, o = {}) {
  const { fill = C.night, rim = 0, rimW = 2.4 } = o;
  const p = poly([...top, [W + 80, H + 80], [-80, H + 80]]);
  c.fillStyle = fill; c.fill(p);
  if (rim > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lamp, 0.17 * rim); c.lineWidth = rimW; c.stroke(p); c.restore(); }
}

// 天：上暗下亮，地平线附近是灯在背面透出来的一点暖
function sky(c, horizon, glow = 0.6) {
  const g = c.createLinearGradient(0, -30, 0, horizon + 50);
  g.addColorStop(0, C.night); g.addColorStop(0.55, mixHex(C.night, C.night2, 0.7)); g.addColorStop(1, mixHex(C.night2, C.lampDeep, 0.32));
  c.fillStyle = g; c.fillRect(0, 0, W, horizon + 50);
  if (glow > 0) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = rad(c, 960, horizon + 6, 1000, [[0, rgba(C.lampDeep, 0.26 * glow)], [0.45, rgba(C.lampDeep, 0.10 * glow)], [1, rgba(C.lampDeep, 0)]]);
    c.fillRect(0, -40, W, horizon + 140); c.restore();
  }
}

// 雪：位置只由 ctx.t 决定。分远近两拨调用。
export function snow(c, t, o = {}) {
  const { n = 200, seed = 11, a = 0.6, sizeK = 1 } = o;
  c.save(); c.fillStyle = C.bone;
  for (let i = 0; i < n; i++) {
    const sp = 0.035 + 0.085 * hash(i, seed + 1);
    const yf = (((hash(i, seed + 2) + t * sp) % 1) + 1) % 1;
    const sway = (14 + 26 * hash(i, seed + 5)) * Math.sin(t * 0.45 + i * 1.71);
    const x = (((hash(i, seed) * W + sway) % W) + W) % W;
    c.globalAlpha = a * (0.3 + 0.7 * hash(i, seed + 7));
    c.beginPath(); c.arc(x, -20 + yf * (H + 40), (0.9 + 2.4 * hash(i, seed + 3)) * sizeK, 0, TAU); c.fill();
  }
  c.restore();
}

// ---------- R1a 掠影·雪原 ----------
export function snowfield(c, t) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const HZ = 674;
  sky(c, HZ, 1.0);
  layer(c, [[-80, HZ + 2], [240, HZ - 15], [520, HZ - 3], [820, HZ - 19], [1120, HZ - 6], [1420, HZ - 16], [1700, HZ - 2], [2000, HZ - 12]], { fill: mixHex(C.night2, C.lamp, 0.12), rim: 1.0 });
  layer(c, [[-80, HZ + 16], [300, HZ + 6], [620, HZ + 15], [960, HZ + 3], [1300, HZ + 13], [1640, HZ + 5], [2000, HZ + 12]], { fill: mixHex(C.night2, C.night, 0.55), rim: 0.5 });
  layer(c, [[-80, HZ + 48], [380, HZ + 36], [760, HZ + 46], [1140, HZ + 32], [1520, HZ + 44], [2000, HZ + 38]], { fill: C.night });
  // 地平线：雪面把背面那盏灯反上来的一条细亮
  c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba(C.lampHot, 0.13); c.fillRect(0, HZ - 0.7, W, 1.4); c.restore();
  snow(c, t, { n: 240, seed: 21, a: 0.5, sizeK: 0.8 });
  snow(c, t, { n: 70, seed: 97, a: 0.85, sizeK: 1.5 });
}

// ---------- R1b 掠影·双龙城 ----------
// 远景：一段矮下去的城墙贴着地平线，大半幅是雪夜的天空。灯在背面，墙脊上留一条亮。
export function oldWall(c, t) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const HZ = 724;                                       // 地平线（墙基）
  sky(c, HZ - 6, 0.5);
  layer(c, [[-80, HZ + 2], [420, HZ - 12], [900, HZ - 4], [1340, HZ - 16], [1760, HZ - 6], [2000, HZ - 12]], { fill: mixHex(C.night2, C.lamp, 0.06), rim: 0.6 });
  // 墙根往下的雪地
  const gg = c.createLinearGradient(0, HZ, 0, H);
  gg.addColorStop(0, mixHex(C.night2, C.cloth, 0.16)); gg.addColorStop(0.16, mixHex(C.night2, C.night, 0.62)); gg.addColorStop(1, C.night);
  c.fillStyle = gg; c.fillRect(0, HZ, W, H - HZ);

  const WT = 700, up = 16, x0 = 30, x1 = 1890, step = 34, mer = 19;   // 墙高 40、垛口 16
  const top = [];
  for (let x = x0; x < x1; x += step) {
    top.push([x, WT - up], [x + mer, WT - up]);
    top.push([x + mer, WT], [Math.min(x + step, x1), WT]);
  }
  c.fillStyle = mixHex(C.night, C.night2, 0.42); c.fill(poly([...top, [x1, HZ], [x0, HZ]]));
  // 垛口上的雪与墙脊的一条亮
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.bone, 0.16); c.lineWidth = 1.8;
  c.beginPath(); top.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
  c.fillStyle = rgba(C.bone, 0.11); c.fillRect(x0, HZ - 4, x1 - x0, 5); c.restore();
  // 城楼：比墙高出一头的方楼，翘檐
  const tx0 = 1244, tx1 = 1420, tt = WT - 52;
  c.fillStyle = mixHex(C.night, C.night2, 0.34); c.fill(poly([[tx0, HZ], [tx0, tt], [tx1, tt], [tx1, HZ]]));
  c.beginPath(); c.moveTo(tx0 - 26, tt + 3); c.quadraticCurveTo((tx0 + tx1) / 2, tt - 22, tx1 + 26, tt + 3);
  c.lineTo(tx1 + 26, tt - 2); c.quadraticCurveTo((tx0 + tx1) / 2, tt - 30, tx0 - 26, tt - 2); c.closePath();
  c.fillStyle = mixHex(C.night2, C.night, 0.52); c.fill();
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lamp, 0.13); c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(tx0 - 26, tt + 3); c.quadraticCurveTo((tx0 + tx1) / 2, tt - 22, tx1 + 26, tt + 3); c.stroke(); c.restore();

  snow(c, t, { n: 200, seed: 33, a: 0.45, sizeK: 0.8 });
  snow(c, t, { n: 55, seed: 71, a: 0.8, sizeK: 1.4 });
}

// ---------- R1c 掠影·场院 ----------
export function yard(c, t) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const HZ = 646;
  sky(c, HZ, 0.32);
  // 打麦场：从地平线一路压暗到脚下
  const g = c.createLinearGradient(0, HZ, 0, H);
  g.addColorStop(0, mixHex(C.night2, C.clothEdge, 0.16)); g.addColorStop(0.45, mixHex(C.night, C.night2, 0.5)); g.addColorStop(1, C.night);
  c.fillStyle = g; c.fillRect(0, HZ, W, H - HZ);
  // 场边一排矮屋
  layer(c, [[-80, 660], [420, 652], [900, 658], [1320, 650], [1760, 656], [2000, 652]], { fill: mixHex(C.night, C.night2, 0.45) });
  // 草垛：近大远小，圆顶，顶上压一层雪
  const stacks = [[318, 704, 150, 112], [690, 716, 132, 98], [1032, 792, 210, 158], [1436, 726, 140, 104]];
  for (const [sx, sy, sw, sh] of stacks) {
    const pts = [];
    const n = 26;
    for (let i = 0; i <= n; i++) { const u = i / n, a = Math.PI * u; pts.push([sx + Math.cos(Math.PI + a) * sw / 2, sy - Math.sin(a) * sh]); }
    c.fillStyle = mixHex(C.night, C.night2, 0.5); c.fill(poly([...pts, [sx + sw / 2, sy], [sx - sw / 2, sy]]));
    c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.bone, 0.13); c.lineWidth = 2.6;
    c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); c.restore();
  }
  // 远处一扇亮着的窗：全段第一点亮
  const wx = 1608, wy = 552, ww = 44, wh = 58;
  c.fillStyle = C.night2; c.fill(poly([[wx - 92, 660], [wx - 92, wy - 40], [wx + 92, wy - 40], [wx + 92, 660]]));
  c.save(); c.globalCompositeOperation = 'lighter';
  c.fillStyle = rad(c, wx, wy + wh / 2, 300, [[0, rgba(C.lamp, 0.30)], [0.4, rgba(C.lampDeep, 0.10)], [1, rgba(C.lampDeep, 0)]]);
  c.fillRect(wx - 320, wy - 260, 640, 560); c.restore();
  c.fillStyle = C.lampHot; c.fillRect(wx - ww / 2, wy, ww, wh);
  c.fillStyle = rgba(C.lampDeep, 0.8); c.fillRect(wx - 1.5, wy, 3, wh); c.fillRect(wx - ww / 2, wy + wh / 2 - 1.5, ww, 3);
  // 窗光落在地上的一小摊
  c.save(); c.globalCompositeOperation = 'lighter';
  c.fillStyle = rad(c, wx, 700, 190, [[0, rgba(C.lamp, 0.07)], [1, rgba(C.lamp, 0)]]); c.fillRect(wx - 200, 620, 400, 200); c.restore();

  snow(c, t, { n: 190, seed: 55, a: 0.42, sizeK: 0.8 });
  snow(c, t, { n: 45, seed: 13, a: 0.75, sizeK: 1.4 });
}

// ---------- 布：经纬的织纹 ----------
// cloth() 的织纹是一张固定像素的贴图，放大十几倍会糊，所以推近时改画矢量。
// 平纹：经线、纬线一上一下，交叉点按 (i+j) 的奇偶翻上下；线身沿自己的长度有粗细（节疤）；
// 缝里透光，四线交汇处落一点针孔光。对比压低，别画成一张网格图。全片共用这一套。
let PIN = null;
function pinDot() {
  if (!PIN) {
    const { cv, c } = offLayer(64, 64);
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(C.lampHot, 1)); g.addColorStop(0.3, rgba(C.lampHot, 0.5)); g.addColorStop(1, rgba(C.lampHot, 0));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    PIN = cv;
  }
  return PIN;
}

function weaveOver(c, R, o = {}) {
  const [x, y, w, h] = R, { pitch = 4, alpha = 1, seed = 5 } = o;
  if (alpha <= 0.003 || pitch < 1.5) return;
  const nC = Math.ceil(w / pitch) + 1, nR = Math.ceil(h / pitch) + 1;
  // 经线略亮、纬线略暗：每格看见的是上面那一根，平纹的棋盘就靠这个读出来。
  // 都只比布暗一点点，对比压低，别画成一张网格图。
  const tone = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  const warpCol = mixHex(C.cloth, C.clothEdge, 0.22), weftCol = mixHex(C.cloth, C.clothEdge, 0.33);
  const aT = 0.44 * alpha;                                         // 每根线只画一遍，交叉处两层自然更暗
  // 线沿长度有粗细：noise1 按线的序号和沿线位置取，确定性，不用随机数
  const half = (idx, p) => pitch * (0.25 + 0.065 * noise1(p * 0.5 + idx * 2.9, seed + 4) + 0.03 * noise1(p * 1.15 + idx * 5.7, seed + 9));
  const mw = pitch * 0.42;
  const grad = (c0, cx, cy, vert) => {
    const g = vert ? c.createLinearGradient(cx - mw, 0, cx + mw, 0) : c.createLinearGradient(0, cy - mw, 0, cy + mw);
    g.addColorStop(0, tone(c0, 0)); g.addColorStop(0.42, tone(c0, aT)); g.addColorStop(0.58, tone(c0, aT)); g.addColorStop(1, tone(c0, 0));
    return g;
  };
  // 一根线：从 (px,py) 到 (qx,qy)，宽度沿长度由 half 给
  const thread = (px, py, qx, qy, idx, fill) => {
    const vert = Math.abs(qy - py) >= Math.abs(qx - px), len = Math.hypot(qx - px, qy - py);
    const NT = Math.max(3, Math.round(len / (pitch * 0.45)));
    const pts = Array.from({ length: NT + 1 }, (_, k) => { const u = k / NT; return [lerp(px, qx, u), lerp(py, qy, u)]; });
    const outline = strokeOutline(pts, u => 2 * half(idx, vert ? lerp(py, qy, u) : lerp(px, qx, u)));
    c.fillStyle = fill; c.fill(poly(outline));
  };
  const wx = i => x + i * pitch + pitch * 0.5 + 0.3 * noise1(i * 2.1 + 11, seed + 2);   // 经线 i 的横坐标
  const wy = j => y + j * pitch + pitch * 0.5 + 0.3 * noise1(j * 1.7 + 3, seed);        // 纬线 j 的纵坐标
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = 1;
  // 纬线：每条按 (i+j) 的奇偶让开——为偶的格子里纬线钻到经线下面
  for (let j = 0; j < nR; j++) {
    const cy = wy(j), g = grad(weftCol, 0, cy, false);
    for (let i = 0; i < nC; i++) {
      const cx = wx(i), l = cx - pitch * 0.5, r = cx + pitch * 0.5;
      if ((i + j) % 2) thread(l, cy, r, cy, j, g);
      else { const hw = half(200 + i, cy); thread(l, cy, cx - hw, cy, j, g); thread(cx + hw, cy, r, cy, j, g); }
    }
  }
  // 经线：为奇的格子里经线钻到纬线下面
  for (let i = 0; i < nC; i++) {
    const cx = wx(i), g = grad(warpCol, cx, 0, true);
    for (let j = 0; j < nR; j++) {
      const cy = wy(j), t = cy - pitch * 0.5, b = cy + pitch * 0.5;
      if ((i + j) % 2 === 0) thread(cx, t, cx, b, 200 + i, g);
      else { const hw = half(j, cx); thread(cx, t, cx, cy - hw, 200 + i, g); thread(cx, cy + hw, cx, b, 200 + i, g); }
    }
  }
  // 针孔：四线交汇的缝里透过来的一点光，点状，不是整条缝均匀发亮
  c.globalCompositeOperation = 'lighter'; const dot = pinDot();
  for (let i = 0; i <= nC; i++) for (let j = 0; j <= nR; j++) {
    const r = pitch * (0.055 + 0.03 * noise1(i * 3.1 + j * 1.9, seed + 13));
    c.globalAlpha = alpha * 0.5; c.drawImage(dot, x + i * pitch - r, y + j * pitch - r, 2 * r, 2 * r);
  }
  c.restore();
}

// ---------- 白碑 / 亮子 ----------
// rect 是布在屏幕上的位置（逻辑像素），lamp 是灯在布上的投影点。k 是灯的亮度；rr 是织纹由
// 贴图切到矢量（推近用）的比例。全片这一处就是「亮子」，第八轮 B3 用同一个 rect，只是那块不亮。
export function monolith(c, t, o = {}) {
  const { rect, lamp, k = 1, rr = 0, pitch = 4 } = o;
  const [x, y, w, h] = rect, cx = x + w / 2, base = y + h, [lx, ly] = lamp;
  const K = clamp(k) * flame(t).k;
  if (K <= 0.004) return;
  // 灯在布背面：碑四周的一圈外泄光
  c.save(); c.globalCompositeOperation = 'lighter';
  c.fillStyle = rad(c, cx, ly, w * 1.5, [[0, rgba(C.lampDeep, 0.20 * K)], [0.42, rgba(C.lampDeep, 0.09 * K)], [1, rgba(C.lampDeep, 0)]]);
  c.fillRect(cx - w * 1.7, y - h * 0.5, w * 3.4, h * 2.1); c.restore();
  // 布面
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  cloth(c, lx, ly, K, rect, { spread: 0.82, weaveAlpha: 0.34 * K * (1 - rr) });
  weaveOver(c, rect, { pitch, alpha: rr * K });
  c.restore();
  // 碑的一圈亮边：宽镜头（R1d）里是碑的轮廓，推近看织纹时淡掉——它在布面的平面坐标里，
  // 推到几十倍会被放大成一条巨大的亮框
  const frameA = K * (1 - rr);
  if (frameA > 0.01) { c.save(); c.globalAlpha = frameA; c.strokeStyle = rgba(C.lampHot, 0.5); c.lineWidth = 2; c.strokeRect(x - 1, y - 1, w + 2, h + 2); c.restore(); }
  // 底边落地：把碑坐在地上，别飘
  c.save(); c.globalCompositeOperation = 'lighter';
  c.fillStyle = rad(c, cx, base + 22, w * 1.35, [[0, rgba(C.lampDeep, 0.28 * K)], [1, rgba(C.lampDeep, 0)]]);
  c.fillRect(cx - w * 1.7, base - 46, w * 3.4, 240); c.restore();
}

// ---------- 人影剪影 ----------
// y 是脚线，h 是站立身高；walk 是步态相位，seat 0→1 坐下（躯干落下、腿折到身前）。
// 黑在亮子上，不描边。坐姿把膝抬高、脚伸前，头落到站着时的六成高。
export function person(c, o = {}) {
  const { x, y, h = 170, a = 1, walk = 0, seat = 0, color = C.night } = o;
  if (a <= 0.01) return;
  const s = clamp(seat), st = 1 - s;
  const bob = st * -Math.abs(Math.sin(walk)) * h * 0.02;
  const shoY = y - lerp(0.80, 0.58, s) * h + bob;
  const hipY = y - lerp(0.47, 0.31, s) * h + bob * 0.5;
  const headR = 0.073 * h, headY = shoY - headR * 1.35 - 0.02 * h * s;
  const sw = Math.sin(walk) * st;
  c.save(); c.globalAlpha = a; c.fillStyle = color; c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
  // 腿：站着是直腿走路，坐着折到身前
  c.lineWidth = lerp(0.088, 0.105, s) * h;
  for (const dir of [1, -1]) {
    const hipX = x + dir * lerp(0.05, 0.075, s) * h;
    const kneeX = x + dir * lerp(0.05, 0.16, s) * h + sw * dir * 0.09 * h;
    const kneeY = lerp(y - 0.25 * h, y - 0.19 * h, s);
    const footX = x + dir * lerp(0.055, 0.30, s) * h + sw * dir * 0.17 * h;
    const footY = lerp(y, y - 0.01 * h, s);
    c.beginPath(); c.moveTo(hipX, hipY); c.lineTo(kneeX, kneeY); c.lineTo(footX, footY); c.stroke();
  }
  // 手臂
  c.lineWidth = 0.07 * h;
  for (const dir of [1, -1]) {
    const sx = x + dir * 0.1 * h, ex = x + dir * (0.11 + 0.06 * s) * h, ey = lerp(hipY + 0.06 * h, y - 0.20 * h, s);
    const swing = -sw * dir * 0.13 * h;
    c.beginPath(); c.moveTo(sx, shoY + 0.03 * h); c.lineTo((sx + ex) / 2 + swing, (shoY + ey) / 2 + 0.03 * h * st); c.lineTo(ex, ey); c.stroke();
  }
  // 躯干
  const shoW = 0.115 * h * (1 - 0.05 * s), hipW = 0.086 * h;
  c.beginPath();
  c.moveTo(x - shoW, shoY + 0.05 * h);
  c.quadraticCurveTo(x - shoW * 1.02, (shoY + hipY) / 2, x - hipW, hipY);
  c.lineTo(x + hipW, hipY);
  c.quadraticCurveTo(x + shoW * 1.02, (shoY + hipY) / 2, x + shoW, shoY + 0.05 * h);
  c.closePath(); c.fill();
  // 头
  c.beginPath(); c.arc(x, headY, headR, 0, TAU); c.fill();
  c.restore();
}
