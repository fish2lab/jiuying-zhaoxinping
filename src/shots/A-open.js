// 序 · 抛签（Ad、A0–A3）
// Ad 是开头的声明卡：第 0 帧纯黑，正中两行字逐字打出来（静音），淡出回到纯黑，A0 再从黑里亮起亮子。
// 照 2001 的骨头接卫星：三根签把影人耍起来，猛一挑，影人脱签离开亮子，翻着往上飞。离布越远影子越大越虚，
// 还没到最高点就硬切：同一个影人、同一个位置、同一个角度，成了液晶屏上一团发光的像素——布上它是影，屏上它是光。
// 像素慢慢变细，影人在屏上转正、落回站位，屏的蓝黑退成被灯照透的布，三根签插回手里，出片名。
// 切点两边的几何（位置、转角、放大）由 tools/check.mjs 比数验收；A2 末帧和 A3 首帧都是 stage() 的静止站姿。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { text, label, layer, measure, reset } from '../engine/paint.js';
import { duetLeft } from './R4-scroll.js';
import { cloth, flame, optics } from '../engine/light.js';
import { stage, rod, LAMP, STAND, ROD_FOOT, POSE_STAND, dropArm } from '../art/stage.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById, AD_KEYS } from '../plan.js';

const SEQ = seqById('A'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 重排后 A0 7→6、A1 4→5、A2 6→4、A3 8→5。下面所有秒数都按设计时长写，函数在入口把镜内秒还原成设计秒。
// 切点用设计秒 CUT（A0 设计 7 秒，切在它的末帧），A1/A2 接力时换算成「距切点多少设计秒」。
const REL = 4.6;                                   // 一挑，影人脱签（设计秒）
const A1_D = 4, A2_D = 6;                          // A1、A2 的设计时长
const CUT = 7;                                     // 硬切到液晶屏（设计秒）
const CEN = 480 * STAND.s;                         // 影人身子中心到脚底（转的时候绕身子中心转）
const POSE_UP = { ...POSE_STAND, armFrontU: 2.25, armFrontF: 0.3, handFront: 0.1, armBackU: -1.9, armBackF: -0.4, legFront: 0.3, legBack: -0.35 };

// ---------- 影人的轨迹：只由段内秒决定 ----------
// 返回身子中心 (cx, cy)（台子坐标，未加镜头上摇）、转角、离布距离 d、姿态、镜头上摇 dy
const V0 = 380, G = 150, SPIN = -4.1;              // 抛起的初速、重力、初始角速度（弧度/秒）
function perform(tau) {
  // 脱签之前：三根签把影人耍两下——前手扬起，收回，下蹲蓄力
  const up = ramp(tau, 1.7, 2.5, EASE.settle) - ramp(tau, 3.0, 3.7, EASE.draw), crouch = ramp(tau, 3.7, 4.3, EASE.draw) - ramp(tau, 4.3, REL, EASE.enter);
  const step = 60 * (ramp(tau, 1.6, 2.6, EASE.draw) - ramp(tau, 3.0, 4.0, EASE.draw));
  const pose = { ...POSE_STAND, armFrontU: lerp(POSE_STAND.armFrontU, 1.7, up), armFrontF: lerp(POSE_STAND.armFrontF, 0.2, up), head: -0.08 * up, chest: 0.05 * crouch, legFront: 0.1 + 0.25 * crouch, legBack: -0.09 - 0.2 * crouch };
  const fling = ramp(tau, REL - 0.25, REL, EASE.lift);
  for (const k of Object.keys(POSE_UP)) pose[k] = lerp(pose[k], POSE_UP[k], fling);
  return { cx: STAND.x - step, cy: STAND.y - CEN + 26 * crouch, rot: 0, d: 0, pose, dy: 0 };
}
function flight(tau) {
  const t = tau - REL, p = perform(REL);
  return {
    cx: p.cx - 150 * t, cy: p.cy - V0 * t + 0.5 * G * t * t,
    rot: SPIN * t + 0.42 * t * t, d: 0.3 * EASE.settle(clamp(t / (CUT - REL))),
    pose: POSE_UP, dy: camDy(tau),
  };
}
// 屏上：接着切点的位置和速度慢下来，像在失重里漂；A2 再转正、落回站位
function onScreen(tau) {
  const f = flight(CUT), u = tau - CUT;
  const drift = 1 - Math.exp(-u * 0.9);                       // 速度指数衰减，位移收敛
  const t0 = CUT - REL, vx = -150, vy = -V0 + G * t0, w = SPIN + 0.84 * t0, spin = 1 - Math.exp(-u * 1.8);
  const free = { cx: f.cx + vx * drift / 0.9, cy: f.cy + vy * drift / 0.9, rot: f.rot + w * spin / 1.8, d: f.d, dy: f.dy, pose: POSE_UP };
  const s = ramp(tau, CUT + A1_D, CUT + A1_D + 3.0, EASE.draw);      // A2 起手，落回站位
  const home = { cx: STAND.x, cy: STAND.y - CEN, rot: Math.round(free.rot / (2 * Math.PI)) * 2 * Math.PI, d: 0, dy: 0 };
  const pose = {}; for (const k of Object.keys(POSE_STAND)) pose[k] = lerp(POSE_UP[k], POSE_STAND[k], s);
  return { cx: lerp(free.cx, home.cx, s), cy: lerp(free.cy, home.cy, s), rot: lerp(free.rot, home.rot, s), d: lerp(free.d, 0, s), dy: lerp(free.dy, 0, s), pose };
}
// 镜头上摇：抛起后跟着影人往上看（跟上它八成的升高）。切到屏上之后停在切点那一格，A2 落回站位时归零
function camDy(tau) { const t = Math.min(tau, CUT) - REL; return t <= 0 ? 0 : 0.8 * (V0 * t - 0.5 * G * t * t) * ramp(t, 0, 0.6, EASE.sine); }
const rootOf = st => [st.cx - Math.sin(st.rot) * CEN, st.cy + Math.cos(st.rot) * CEN];

// 一台不受 stage() 管的戏：影人可以转、可以离布，签单独给
function freeStage(c, ctx, st, o) {
  const { k = 1, alpha = 1, ribbon = 0 } = o, dy = st.dy, f = flame(ctx.t), L = { x: LAMP.x + f.dx, y: LAMP.y + f.dy + dy };
  cloth(c, L.x, L.y, k * f.k, [0, 0, W, H], { spread: 1.15 });
  const { m, w } = optics(1, st.d, LAMP.s), [rx, ry] = rootOf(st);
  const M = solve({ x: rx, y: ry + dy, s: STAND.s, rot: st.rot, a: { ...st.pose, chest: (st.pose.chest || 0) + 0.012 * Math.sin(ctx.t * 0.9) } });
  const g = ctx.P.begin(ctx.scale);
  drawPuppet(g, M, { alpha, t: ctx.t, ribbon: ribbon + 0.15 * Math.sin(ctx.t * 1.3) });
  ctx.P.project(c, { lx: L.x, ly: L.y, m, w, scale: ctx.scale, alpha: clamp(k * 1.2) });
  return { M, m, L };
}

// ---------- A0 耍签、一挑、影人飞起 ----------
function drawA0(c, ctx, tau) {                     // tau 是还原后的设计秒
  const fade = ramp(tau, 0, 1.4, EASE.sine);
  if (fade <= 0) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); return; }
  const st = tau < REL ? perform(tau) : flight(tau), dy = camDy(tau), tr = tau - REL;
  const { M, m, L } = freeStage(c, ctx, st, { k: fade, alpha: fade, ribbon: tr > 0 ? 0.5 * Math.sin(tr * 6) : 0 });
  // 三根签：脱签前跟着手；一挑之后签往上一送、随即掉出画面
  const A = rodAnchors(M), atRel = tau < REL ? null : rodAnchors(solve({ x: rootOf(perform(REL))[0], y: rootOf(perform(REL))[1], s: STAND.s, rot: 0, a: POSE_UP }));
  for (const key of ['neck', 'handFront', 'handBack']) {
    let top, foot = [ROD_FOOT[key][0], ROD_FOOT[key][1] + dy];
    if (!atRel) top = [L.x + (A[key][0] - L.x) * m, L.y + (A[key][1] - L.y) * m];
    else {
      const lift = 90 * Math.sin(Math.PI * clamp(tr / 0.5)) * (tr < 0.5 ? 1 : 0), fall = tr > 0.25 ? 0.5 * 2600 * (tr - 0.25) ** 2 : 0;
      top = [atRel[key][0], atRel[key][1] - lift + fall + dy]; foot = [foot[0], foot[1] - lift + fall];
    }
    rod(c, top, foot, { alpha: fade });
  }
}

// ---------- 液晶屏：同一个影人，画成发光的像素 ----------
// 先把影人（按布上的放大）画进全幅离屏层，缩成 cols×rows 个像素，每个像素拆成红绿蓝三条子像素，放大回去，再压一层像素缝。
let lcd = null, lcdOut = null;
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function lcdBufs(cols, rows) {
  if (!lcd || lcd.cols < cols || lcd.rows < rows) lcd = { cols, rows, small: layer(cols, rows) };
  return lcd;
}
function lcdScreen(c, ctx, st, B, o = {}) {
  const { alpha = 1, text: q = null } = o, s = ctx.scale, pw = Math.round(W * s), ph = Math.round(H * s);
  const { m } = optics(1, st.d, LAMP.s), L = { x: LAMP.x, y: LAMP.y + st.dy }, [rx, ry] = rootOf(st);
  // 1. 影人画进离屏层（透明底，影人的颜色就是发出来的光）
  const g = ctx.scratch.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, pw, ph);
  g.setTransform(s * m, 0, 0, s * m, s * L.x * (1 - m), s * L.y * (1 - m));
  drawPuppet(g, solve({ x: rx, y: ry + st.dy, s: STAND.s, rot: st.rot, a: st.pose }), { t: ctx.t, ribbon: 0.15 * Math.sin(ctx.t * 1.3) });
  g.setTransform(1, 0, 0, 1, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = alpha;
  c.fillStyle = C.screen; c.fillRect(0, 0, pw, ph);
  const Bp = B * s;
  const cols = Math.ceil(pw / Bp), rows = Math.ceil(ph / Bp), bufs = lcdBufs(cols, rows);
  // 2. 缩成像素
  const sm = bufs.small.c; sm.setTransform(1, 0, 0, 1, 0, 0); sm.clearRect(0, 0, bufs.cols, bufs.rows); sm.imageSmoothingEnabled = true; sm.imageSmoothingQuality = 'high';
  sm.drawImage(ctx.scratch.cv, 0, 0, cols * Bp, rows * Bp, 0, 0, cols, rows);
  const src = sm.getImageData(0, 0, cols, rows).data;
  // 3. 每个像素拆成三条子像素；不亮的地方也留一点背光，让整块屏的子像素纹理看得见。
  // 按面积算：输出的每一列、每一行各被哪几条子像素 / 哪几行像素盖住多少，就取多少。不能用放大缩小来画——
  // Bp/3 不是整数时最近邻会让三色条忽宽忽窄、双线性缩小会跳着取样，整屏偏色都随 B 一帧一跳（A1 末、A2 初看得见的闪）。
  const base = [16, 18, 22], val = new Float32Array(cols * rows * 3);
  for (let i = 0, n = cols * rows; i < n; i++) {
    const a = src[i * 4 + 3] / 255;
    for (let ch = 0; ch < 3; ch++) val[i * 3 + ch] = Math.min(255, base[ch] + Math.pow(src[i * 4 + ch] / 255, 0.6) * 255 * a * 1.5);
  }
  const sw = Bp / 3, colW = [];                       // colW[x]：[[子像素序号, 盖住的宽度], ...]
  for (let x = 0; x < pw; x++) {
    const l = []; for (let k = Math.floor(x / sw); k * sw < x + 1; k++) { const w = Math.min(x + 1, (k + 1) * sw) - Math.max(x, k * sw); if (w > 1e-9 && k < cols * 3) l.push([k, w]); }
    colW.push(l);
  }
  const line = r => { const o = new Float32Array(pw * 3); for (let x = 0; x < pw; x++) for (const [k, w] of colW[x]) { const ch = k % 3; o[x * 3 + ch] += w * val[(r * cols + ((k - ch) / 3)) * 3 + ch]; } return o; };
  const lines = new Map(), getLine = r => { if (!lines.has(r)) lines.set(r, line(r)); return lines.get(r); };
  // 4. 像素缝也按面积并进来：横缝每行一条（压 0.9），竖缝每条子像素一条（压 0.7），一列 / 一行被缝盖住多少就往屏底色拉多少
  const gh = Math.max(s, Bp * 0.14), gv = Math.max(0.6 * s, Bp * 0.07);   // 缝的下限按画布倍数算，4K 和 1080P 看着一样
  const gapCover = (p, step, g) => { let cov = 0; for (let k = Math.floor((p - g) / step); k * step < p + 1; k++) cov += Math.max(0, Math.min(p + 1, k * step + g) - Math.max(p, k * step)); return Math.min(1, cov); };
  const gx = Float32Array.from({ length: pw }, (_, x) => 0.7 * gapCover(x, sw, gv)), scr = hexRGB(C.screen);
  if (!lcdOut || lcdOut.cv.width !== pw || lcdOut.cv.height !== ph) lcdOut = layer(pw, ph);
  const img = lcdOut.c.createImageData(pw, ph), d = img.data;
  for (let y = 0; y < ph; y++) {
    const r0 = Math.floor(y / Bp), cut = Math.min(y + 1, (r0 + 1) * Bp) - y, L0 = getLine(Math.min(r0, rows - 1)), L1 = cut < 1 ? getLine(Math.min(r0 + 1, rows - 1)) : null;
    const gy = 0.9 * gapCover(y, Bp, gh);
    for (let x = 0, j = y * pw * 4; x < pw; x++, j += 4) {
      for (let ch = 0; ch < 3; ch++) {
        let v = L1 ? cut * L0[x * 3 + ch] + (1 - cut) * L1[x * 3 + ch] : L0[x * 3 + ch];
        v += (scr[ch] - v) * gy; v += (scr[ch] - v) * gx[x];
        d[j + ch] = v;
      }
      d[j + 3] = 255;
    }
  }
  lcdOut.c.putImageData(img, 0, 0);
  c.drawImage(lcdOut.cv, 0, 0);
  // 5. 一点光晕：小图平滑放大叠上去
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * 0.4; c.drawImage(bufs.small.cv, 0, 0, cols, rows, 0, 0, cols * Bp, rows * Bp);
  c.restore();
  if (q) typed(c, q, alpha);
}
// 全片第一句字幕：两行，逐字打出来，光标跟在最后一个字后面。按字宽量，不按字数估，免得出画
const Q_X = 1120, Q_Y = 520, Q_LH = 92, Q_SIZE = 64, Q_TR = 0.08;
function typed(c, q, alpha) {
  const L = [tx('A1', 'q'), tx('A1', 'q2')].map(s => [...s]), n = L[0].length + L[1].length, shown = q.p * n;
  let cx = Q_X, cy = Q_Y;
  L.forEach((chars, i) => {
    const before = i ? L[0].length : 0, p = Math.max(0, Math.min(1, (shown - before) / chars.length)), y = Q_Y + i * Q_LH;
    if (p > 0) text(c, chars.join(''), Q_X, y, { size: Q_SIZE, color: C.bone, tracking: Q_TR, p, alpha: alpha * q.a });
    if (shown > before || i === 0) { const k = Math.ceil(p * chars.length); cx = Q_X + (k ? measure(c, chars.slice(0, k).join(''), Q_SIZE, 'kai', Q_TR) + Q_SIZE * Q_TR : 0); cy = y; }
  });
  if (q.cursor) { c.fillStyle = rgba(C.bone, alpha * q.a); c.fillRect(cx + 4, cy - 58, 6, 70); }
}

// ---------- A1 液晶屏：硬切，影人在屏上漂 ----------
function drawA1(c, ctx, u) {                       // u 是距切点的设计秒
  const B = lerp(13, 7, ramp(u, 0, A1_D, EASE.settle));
  const p = ramp(u, 1.1, 2.6, EASE.linear), blink = ((u - 2.6) % 1.0) < 0.5 || u < 2.6;
  lcdScreen(c, ctx, onScreen(CUT + u), B, { text: { p, a: 1, cursor: blink } });
}

// ---------- A2 屏退成布：像素变细，影人转正落回站位，蓝黑退成被灯照透的布，三根签插回手里 ----------
const RODS_IN = 4.0;                               // 签插回手里（梆子）
function drawA2(c, ctx, u) {                       // u 是 A2 镜内的设计秒
  const st = onScreen(CUT + A1_D + u), B = lerp(7, 1, ramp(u, 0.2, 2.8, EASE.draw));
  const toCloth = ramp(u, 2.6, 4.0, EASE.sine), qa = 1 - ramp(u, 0, 0.6, EASE.sine);
  if (toCloth < 1) lcdScreen(c, ctx, st, B, { text: qa > 0 ? { p: 1, a: qa, cursor: false } : null });
  if (toCloth > 0) {
    c.save(); c.globalAlpha = toCloth;
    const ri = ramp(u, 3.0, RODS_IN, EASE.enter), off = 520 * (1 - ri);
    const M = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), A = rodAnchors(M), rods = {};
    for (const k of ['neck', 'handFront', 'handBack']) rods[k] = ri >= 1 ? 1 : { top: [A[k][0], A[k][1] + off], foot: [ROD_FOOT[k][0], ROD_FOOT[k][1] + off], alpha: ri > 0 ? 1 : 0 };
    stage(c, ctx, { rods });
    c.restore();
  }
}

// ---------- A3 片名：静止。末尾 1.2 秒把片名退掉，把空台交给下一段 ----------
function drawA3(c, ctx, u) {                       // u 是 A3 镜内的设计秒（设计 8 秒）
  stage(c, ctx, { rods: { neck: 1, handFront: 1, handBack: 1 } });
  const out = 1 - ramp(u, 7.0, 7.85, EASE.sine), X = 150;
  if (u < 0.2 || out <= 0) return;
  text(c, tx('A3', 'title'), X, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: out, p: ramp(u, 0.2, 1.2, EASE.linear) });
  text(c, tx('A3', 'sub'), X + 4, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: out * ramp(u, 0.9, 1.9, EASE.sine) });
  // 名录和年份不在这里报，留到尾轮 Z1 一处
}

// ---------- R4p 开场先唱几秒：武生就站在 A2 落定的位置入戏，布上淡入几面旗和左边的薛丁山，对着唱 ----------
// 声音是《三请樊梨花》同一段录音（plan.js 的 clip，选段 R4P_FROM 秒起）。旗和薛丁山画在一张白底层上（投影是 multiply），
// 整层虚化、multiply 到布上：进来时由虚变实，收尾时只有它们虚化隐没，武生和布不动，接片名。
// 虚化不用 ctx.filter：缩成 1/12 再平滑放大是一张固定的「虚」图，按 b 在清楚和虚之间混，强度连续、不跳。层每帧新开（缓存的层会被浏览器换绘制后端）。
export const R4P_FROM = 17.0;
const R4P_D = 7.5;
function drawR4p(c, ctx, u) {
  const a = ramp(u, 0, 1.4, EASE.sine) * (1 - ramp(u, R4P_D - 1.8, R4P_D, EASE.sine));
  const b = Math.max(1 - ramp(u, 0, 1.6, EASE.sine), ramp(u, R4P_D - 2.4, R4P_D - 0.4, EASE.sine));
  const s = ctx.scale, pw = Math.round(W * s), ph = Math.round(H * s);
  let side = { nod: 0, shake: 0 }, S = null;
  if (a > 0) {
    S = layer(pw, ph); const B = layer(Math.ceil(pw / 12), Math.ceil(ph / 12));
    reset(S.c); S.c.fillStyle = '#fff'; S.c.fillRect(0, 0, pw, ph); S.c.setTransform(s, 0, 0, s, 0, 0);
    S.c.save(); side = duetLeft(S.c, ctx, R4P_FROM + u); S.c.restore(); reset(S.c);
    if (b > 0) {
      reset(B.c); B.c.imageSmoothingEnabled = true; B.c.imageSmoothingQuality = 'high'; B.c.drawImage(S.cv, 0, 0, B.cv.width, B.cv.height);
      S.c.imageSmoothingEnabled = true; S.c.imageSmoothingQuality = 'high'; S.c.globalAlpha = b; S.c.drawImage(B.cv, 0, 0, pw, ph); reset(S.c);
    }
  }
  // 武生入戏：跟着板轻轻点头；薛丁山拱手一请时（选段 18.4 秒），前手抬起来回一下礼
  const k = a, reply = win(R4P_FROM + u, 18.6, 21.4, 0.7);
  const pose = { ...POSE_STAND, head: POSE_STAND.head - 0.05 * side.nod * k, chest: POSE_STAND.chest + 0.03 * side.shake * k,
    armFrontU: POSE_STAND.armFrontU + 0.55 * reply, armFrontF: POSE_STAND.armFrontF - 0.25 * reply, handFront: POSE_STAND.handFront + 0.15 * reply };
  stage(c, ctx, { pose, rods: { neck: 1, handFront: 1, handBack: 1 } });
  if (S) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a; c.drawImage(S.cv, 0, 0); c.restore(); }
}

// ---------- Ad 声明：纯黑上两行字逐字打出来（4 秒，静音），首尾都是纯黑 ----------
// 每个字出现的时刻是 plan.js 的 AD_KEYS。两行按打完的样子居中，字在原位一个个冒出来，
// 细光标跟在刚打出的字后面；打完闪两下，整卡淡出。
const AD_ROWS = [['a', 512, 40, 0.1], ['b', 582, 34, 0.06]];   // [字幕键, 基线 y, 字号, 字距]
function drawAd(c, u) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (u < AD_KEYS.a[0]) return;
  const out = 1 - ramp(u, 3.68, 3.94, EASE.sine);
  if (out <= 0) return;
  let caret = null;
  for (const [k, y, size, tr] of AD_ROWS) {
    const s = tx('Ad', k), n = AD_KEYS[k].filter(at => at <= u).length;
    if (!n) continue;
    text(c, s, W / 2, y, { size, color: C.bone, align: 'center', tracking: tr, alpha: out, p: n / [...s].length });
    const x0 = W / 2 - measure(c, s, size, 'kai', tr) / 2;
    caret = [x0 + measure(c, [...s].slice(0, n).join(''), size, 'kai', tr) + 5, y, size];
  }
  const done = AD_KEYS.b.at(-1) + 0.12, blink = u < done || ((u - done) % 0.36) < 0.2;
  if (caret && blink) { c.fillStyle = rgba(C.bone, 0.85 * out); c.fillRect(caret[0], caret[1] - caret[2] * 0.82, 2, caret[2] * 0.98); }
}

const K = { A0: 7 / 6, A1: A1_D / 5, A2: A2_D / 4, A3: 8 / 5 };
export function drawA(c, tau, ctx) {
  if (tau < T.A0) return drawAd(c, tau);
  if (tau < T.A1) return drawA0(c, ctx, (tau - T.A0) * K.A0);
  if (tau < T.A2) return drawA1(c, ctx, (tau - T.A1) * K.A1);
  if (tau < T.R4p) return drawA2(c, ctx, (tau - T.A2) * K.A2);
  if (tau < T.A3) return drawR4p(c, ctx, tau - T.R4p);
  return drawA3(c, ctx, (tau - T.A3) * K.A3);
}

// 交接：切点前一瞬布上的影子与切点后第一帧屏上的像素，位置、转角、放大要一样（屏上不再上摇，所以把 dy 算进布上那一侧）
// 切点两边影人在屏幕上的身子中心、转角、放大（布上那一侧含镜头上摇）
const screenOf = st => { const m = optics(1, st.d, LAMP.s).m; return { p: [LAMP.x + (st.cx - LAMP.x) * m, LAMP.y + st.dy + (st.cy - LAMP.y) * m], rot: st.rot, m }; };
export const handoff = { atCut: () => ({ a: screenOf(flight(CUT - 1e-6)), b: screenOf(onScreen(CUT)) }), titleAt: T.A3 };
void win; void dropArm;
