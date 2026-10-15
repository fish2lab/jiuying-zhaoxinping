// 八 · 名字（B1–B3）
//   B1 同一副结构：两条光学导轨在同一个轴测镜头里，四层沿导轨拉开。上面是亮子（灯、刻空的皮、透明颜料、布），下面是液晶屏（背光、液晶、彩色滤光片、玻璃）。
//   B2 借走的词：一块亮着的方板，板面上依次浮出三个词，一个比一个短（西洋影戏 → 电光影戏 → 电影）。
//   B3 熄着的屏：一间暗屋子，同一块板不亮，窗外的一点灯在板面上留一道反光。构图与 R1d 那块白碑一样。
import { clamp, lerp, ramp, win, EASE, TAU } from '../engine/time.js';
import { C, W, H, CX, rgba, mixHex } from '../engine/tokens.js';
import { view, axisPlane, poly3, line3 } from '../engine/space.js';
import { box, lamp, ray, tag, caption, LINE } from '../art/bench.js';
import { text, label, layer } from '../engine/paint.js';
import { cloth, flame, lampGlow } from '../engine/light.js';
import { POSE_STAND } from '../art/stage.js';
import { solve, drawPuppet } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('B'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 两条光学导轨，同一个轴测镜头（src/engine/space.js），上面一条是亮子，下面一条是液晶屏，层与层一一对齐：
//   灯 ↔ 背光、刻空的皮 ↔ 液晶、透明颜料 ↔ 彩色滤光片、布 ↔ 玻璃。
// 开场四层合拢成一块方板，然后沿导轨拉开（照 Anatomy 的 split），每层出一条引线和名字，再有一道光从灯/背光穿过各层。
// 每层都是一块垂直于导轨的平面：平面坐标 (u, v)，u 沿 +z，v 向下；四层共用同一张影人的位置，所以拉开后仍然对得齐。
const PW = 260, PH = 320, PT = 390, K2 = 2;            // 板宽、板高、板顶的高度（世界单位），贴图每单位几个像素
const XC = [-96, -64, -32, 0], XS = [-820, -540, -270, 0];   // 四层合拢 / 拉开时在导轨上的位置
const SRC_Y = PT - PH / 2;                             // 灯焰、背光中心的高度
const NX = 26, NY = 32;                                // 液晶的像素格
// 蓝色子像素：把影人的红（C.red）红蓝两通道对调，饱和度和红、绿两条相当
const swapRB = hex => '#' + hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3);
const SUB = [C.red, C.green, swapRB(C.red)];
let art = null;
function benchArt() {
  if (art) return art;
  const mk = () => layer(PW * K2, PH * K2), scaled = L => (L.c.setTransform(K2, 0, 0, K2, 0, 0), L);
  const M = solve({ x: PW / 2 + 8, y: PH - 14, s: 0.3, a: POSE_STAND });
  const shape = scaled(mk()); drawPuppet(shape.c, M, { color: 1 });
  // 影人本身：白底画（颜色才对），再按形状抠掉白
  const fig = color => { const L = scaled(mk()); L.c.fillStyle = '#fff'; L.c.fillRect(0, 0, PW, PH); drawPuppet(L.c, M, { color }); L.c.setTransform(1, 0, 0, 1, 0, 0); L.c.globalCompositeOperation = 'destination-in'; L.c.drawImage(shape.cv, 0, 0); return L; };
  const hide = fig(0); hide.c.globalCompositeOperation = 'source-atop'; hide.c.fillStyle = rgba(C.hide, 0.55); hide.c.fillRect(0, 0, PW * K2, PH * K2);
  const dyed = fig(1);
  // 透过率层（白底），乘到布、玻璃的底色上就是成像
  const see = scaled(mk()); see.c.fillStyle = '#fff'; see.c.fillRect(0, 0, PW, PH); drawPuppet(see.c, M, { color: 1 });
  const lit = bg => { const L = scaled(mk()); bg(L.c); L.c.setTransform(1, 0, 0, 1, 0, 0); L.c.globalCompositeOperation = 'multiply'; L.c.drawImage(see.cv, 0, 0); return L.cv; };
  const clothT = lit(g => cloth(g, PW * 0.5, PH * 0.42, 1, [0, 0, PW, PH], { spread: 1.1, weaveAlpha: 0.2 }));
  const glassT = lit(g => { const r = g.createRadialGradient(PW / 2, PH * 0.42, 0, PW / 2, PH * 0.42, PH * 0.8); r.addColorStop(0, C.bone); r.addColorStop(1, mixHex(C.bone, C.screen, 0.45)); g.fillStyle = r; g.fillRect(0, 0, PW, PH); });
  // 缩成 NX×NY 个像素（逐像素读出来算，不用 filter）
  const sample = src => { const S = layer(NX, NY); S.c.imageSmoothingQuality = 'high'; S.c.drawImage(src, 0, 0, NX, NY); return S.c.getImageData(0, 0, NX, NY).data; };
  const cw = PW / NX, ch = PH / NY, grid = (g, a) => { g.strokeStyle = rgba(C.bone, a); g.lineWidth = 0.5; for (let x = 0; x <= NX; x++) { g.beginPath(); g.moveTo(x * cw, 0); g.lineTo(x * cw, PH); g.stroke(); } for (let y = 0; y <= NY; y++) { g.beginPath(); g.moveTo(0, y * ch); g.lineTo(PW, y * ch); g.stroke(); } };
  // 液晶：只管遮光，每格一个灰度——影人暗的地方关得紧
  const lcd = scaled(mk()), dl = sample(see.cv);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const i = (y * NX + x) * 4, lum = (0.3 * dl[i] + 0.59 * dl[i + 1] + 0.11 * dl[i + 2]) / 255;
    lcd.c.fillStyle = rgba(C.night, 0.06 + 0.88 * clamp((1 - lum) * 1.4)); lcd.c.fillRect(x * cw, y * ch, cw, ch);
  }
  grid(lcd.c, 0.14);
  // 彩色滤光片：每格三条子像素，红绿蓝
  const flt = scaled(mk());
  for (let x = 0; x < NX * 3; x++) { flt.c.fillStyle = rgba(SUB[x % 3], 0.62); flt.c.fillRect(x * cw / 3, 0, cw / 3 - 0.3, PH); }
  for (let y = 0; y <= NY; y++) { flt.c.fillStyle = rgba(C.night, 0.5); flt.c.fillRect(0, y * ch - 0.3, PW, 0.6); }
  // 玻璃：出来的像，像素拼成的同一个影人
  const out = scaled(mk()), dg = sample(glassT);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const i = (y * NX + x) * 4; out.c.fillStyle = `rgb(${dg[i]},${dg[i + 1]},${dg[i + 2]})`; out.c.fillRect(x * cw, y * ch, cw, ch); }
  grid(out.c, 0.1);
  art = { hide: hide.cv, dyed: dyed.cv, cloth: clothT, lcd: lcd.cv, flt: flt.cv, out: out.cv };
  return art;
}

// 一块薄板：贴图 + 一圈边，下面一根立柱
function sheet(c, V, x, a, img, o = {}) {
  if (a <= 0) return;
  const { alpha = 1, glass = 0.05, post = true } = o, L = -PW / 2, B = PT - PH;
  if (post) box(c, V, [x - 4, 0, -4], [x + 4, B, 4], a);
  c.save(); c.globalAlpha = a;
  poly3(c, V, [[x, B, L], [x, PT, L], [x, PT, -L], [x, B, -L]]);
  if (glass > 0) { c.fillStyle = rgba(C.bone, glass); c.fill(); }
  c.restore();
  if (img) axisPlane(c, V, x, L, PT, () => { c.globalAlpha = a * alpha; c.drawImage(img, 0, 0, PW, PH); });
  c.save(); c.globalAlpha = a; poly3(c, V, [[x, B, L], [x, PT, L], [x, PT, -L], [x, B, -L]]); c.strokeStyle = LINE(1.3); c.lineWidth = 1.3; c.stroke(); c.restore();
}
// 亮子的木框：布绷在里面，框腿落在导轨上
function clothFrame(c, V, x, a) {
  const t = 10, L = -PW / 2, B = PT - PH;
  box(c, V, [x - 5, 0, L - t], [x + 5, PT + t, L], a);
  box(c, V, [x - 5, 0, -L], [x + 5, PT + t, -L + t], a);
  box(c, V, [x - 5, PT, L - t], [x + 5, PT + t, -L + t], a);
  box(c, V, [x - 5, B - t, L - t], [x + 5, B, -L + t], a);
}
// 背光：一块自己发光的板
function backlight(c, V, x, k, a) {
  sheet(c, V, x, a, null, { glass: 0.1 });
  if (k <= 0) return;
  const p = V.P([x, SRC_Y, 0]);
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a * k;
  poly3(c, V, [[x, PT - PH, -PW / 2], [x, PT, -PW / 2], [x, PT, PW / 2], [x, PT - PH, PW / 2]]);
  const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], PH * V.z * 0.75);
  g.addColorStop(0, rgba(C.bone, 0.85)); g.addColorStop(1, rgba(C.bone, 0.32)); c.fillStyle = g; c.fill();
  const h = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], PH * V.z * 1.3);
  h.addColorStop(0, rgba(C.bone, 0.14)); h.addColorStop(1, rgba(C.bone, 0)); c.fillStyle = h; c.fillRect(p[0] - PH * 1.3, p[1] - PH * 1.3, PH * 2.6, PH * 2.6);
  c.restore();
}
// 一条导轨：side 0 亮子，1 液晶屏
const CAM = { yaw: -0.5, pitch: 0.36, z: 0.72, at: [-410, 200, 0], sx: 1010 };
const VIEWS = [view({ ...CAM, sy: 300 }), view({ ...CAM, sy: 650 })];
function rail(c, t, side, sp, a, k) {
  const V = VIEWS[side], A = benchArt(), xs = XC.map((v, i) => lerp(v, XS[i], sp));
  box(c, V, [-940, -22, -PW / 2 - 50], [110, 0, PW / 2 + 50], a);
  c.save(); c.globalAlpha = a; c.strokeStyle = LINE(0.8); c.lineWidth = 1.2; line3(c, V, [-920, 0, 0], [90, 0, 0]); c.stroke();
  for (let x = -900; x <= 80; x += 60) { c.strokeStyle = LINE(0.35); line3(c, V, [x, 0, -8], [x, 0, 8]); c.stroke(); } c.restore();
  // 由远到近：x=0 那层最远（镜头在负 x 一侧）
  if (side === 0) {
    clothFrame(c, V, xs[3], a); sheet(c, V, xs[3], a, A.cloth, { glass: 0, post: false });
    sheet(c, V, xs[2], a, A.dyed, { alpha: 0.6 });
    sheet(c, V, xs[1], a, A.hide, { alpha: 0.95 });
    lamp(c, V, t, k, a, [xs[0], SRC_Y, 0]);
  } else {
    sheet(c, V, xs[3], a, A.out, { glass: 0 });
    sheet(c, V, xs[2], a, A.flt);
    sheet(c, V, xs[1], a, A.lcd);
    backlight(c, V, xs[0], k, a);
  }
  return { V, xs };
}

function drawB1(c, tau, ctx) {
  const d = SEQ.shots[0].dur;
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const a = ramp(tau, 0, 0.9, EASE.sine), sp = ramp(tau, 1.2, 3.4, EASE.draw), k = ramp(tau, 0.3, 1.3, EASE.settle);
  const R = [0, 1].map(side => rail(c, ctx.t, side, sp, a, k));
  // 一道光：从灯/背光出发，穿过各层的同一点（影人的胸口），落到布/玻璃上
  const chest = [8, -PH * 0.47];                       // 相对板心的 (z, y)
  R.forEach(({ V, xs }, side) => {
    const pts = xs.map((x, i) => V.P(i === 0 ? [x, SRC_Y, 0] : [x, PT - PH / 2 - chest[1] - PH / 2 + PH * 0.5, chest[0]]));
    for (let i = 0; i < 3; i++) ray(c, pts[i], pts[i + 1], ramp(tau, 3.6 + i * 0.4 + side * 0.2, 4.0 + i * 0.4 + side * 0.2, EASE.linear), 0.8 * (1 - ramp(tau, d - 0.8, d - 0.2)));
  });
  // 名字：上面一条标在板顶上方，下面一条标在板底下方
  const keys = [['l1', 'l2', 'l3', 'l4'], ['r1', 'r2', 'r3', 'r4']];
  R.forEach(({ V, xs }, side) => xs.forEach((x, i) => {
    const la = ramp(tau, 2.8 + i * 0.22 + side * 0.1, 3.4 + i * 0.22 + side * 0.1, EASE.sine);
    if (side === 0) { const p = V.P([x, i === 0 ? SRC_Y + 40 : PT, -PW / 2]); tag(c, p, [p[0] - 16, p[1] - 46 - (i === 0 ? 40 : 0)], tx('B1', keys[0][i]), la, 'left'); }
    else { const p = V.P([x, PT - PH, PW / 2]); tag(c, p, [p[0] + 10, p[1] + 34], tx('B1', keys[1][i]), la, 'left'); }
  }));
  const ta = ramp(tau, 0.4, 1.4, EASE.sine);
  text(c, tx('B1', 'L'), 120, 150, { size: 52, color: C.bone, tracking: 0.1, alpha: ta });
  text(c, tx('B1', 'R'), 120, 520, { size: 52, color: C.bone, tracking: 0.1, alpha: ta });
  caption(c, tx('B1', 'a'), win(tau, 4.4, 7.4, 0.4));
  caption(c, tx('B1', 'b'), win(tau, 7.6, 10.2, 0.4));
  caption(c, tx('B1', 'c'), win(tau, 10.4, d - 0.3, 0.4));
  label(c, tx('B1', 'note'), W - 120, 1062, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(tau, 3, 4) * (1 - ramp(tau, d - 0.6, d)) });
  // 末尾暗下去，接 B2 的暗屋
  const out = ramp(tau, d - 0.7, d - 0.05, EASE.sine);
  if (out > 0) { c.fillStyle = rgba(C.night, out); c.fillRect(0, 0, W, H); }
}

// ---------- B2 借走的词 / B3 熄着的屏：同一块方板，立在画面中央 ----------
// BOARD 与 R1d 那块白碑同一构图（R1d 由另一轮施工，主会话最后核对两边参数）。
// 板面留出窗口，窗外是些不具名的小东西（雪、一盏亮着的窗、走动的人），一点不写实。
const BOARD = { x: 0, y: 0, w: 460, h: 560 };                     // x,y 相对画面中心；「方碑」偏方
const boardTop = y => H / 2 + BOARD.y - BOARD.h / 2;
function boardPath() { const p = new Path2D(); p.roundRect(CX + BOARD.x - BOARD.w / 2, H / 2 + BOARD.y - BOARD.h / 2, BOARD.w, BOARD.h, 10); return p; }

// 屋里的底子：暖黑墙面，靠板子周围压一圈更暗，让板立在空间里。
function darkRoom(c) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(CX, H / 2 - 40, 200, CX, H / 2, 900);
  g.addColorStop(0, 'rgba(24,19,14,.0)'); g.addColorStop(1, 'rgba(6,4,2,.75)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
// 窗：左上角一小块，外面漆黑夜。窗要真的在板面后面亮着，反光才立得住。
function windowLight(c, t, on) {
  if (on <= 0) return;
  const wx = 232, wy = 176, ww = 168, wh = 132;
  // 窗框
  c.save(); c.globalAlpha = on;
  c.strokeStyle = rgba('#3a2c1c', 0.9); c.lineWidth = 7; c.strokeRect(wx, wy, ww, wh);
  const g = c.createLinearGradient(wx, wy, wx + ww, wy + wh);
  g.addColorStop(0, '#050607'); g.addColorStop(1, '#0b0d10'); c.fillStyle = g; c.fillRect(wx, wy, ww, wh);
  const f = flame(t, 11);                                                                      // 一点灯：远处窗里的一点琥珀
  lampGlow(c, wx + 52, wy + 58 + f.dy * 0.4, 66, 0.9, { tight: 0.7, core: 0.2 });
  c.restore();
}

// ---------- B2 借走的词 ----------
// 三个词只写在镜头表的「画面」里，不是字幕，所以直接写在画面上。
// 一个接一个换，不是同时摞着：越换越短，最后停在「电影」。
const WORDS = [
  { s: '西洋影戏', size: 92, t0: 2.4, t1: 5.0 },
  { s: '电光影戏', size: 74, t0: 5.0, t1: 7.4 },
  { s: '电影', size: 60, t0: 7.4, t1: 99 },
];
function drawB2(c, tau, ctx) {
  const u = tau - T.B2;
  darkRoom(c);
  windowLight(c, ctx.t, ramp(u, 0.2, 1.6, EASE.sine));
  // 方板：一块亮着的屏。光从板后面来，边缘比中心暗一点，像一块真的背光板。
  const on = ramp(u, 0.6, 2.2, EASE.settle);
  c.save(); c.clip(boardPath());
  c.fillStyle = C.screen; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);
  c.globalAlpha = on;
  const f = flame(ctx.t, 5), lx = CX + BOARD.x + f.dx, ly = H / 2 + BOARD.y + 30 + f.dy;
  const g = c.createRadialGradient(lx, ly, 0, lx, ly, BOARD.h * 0.92);
  g.addColorStop(0, '#eef3f6'); g.addColorStop(0.42, '#cdd9df'); g.addColorStop(0.78, '#9fadb5'); g.addColorStop(1, '#5c6a72');
  c.fillStyle = g; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);
  c.globalAlpha = on * 0.16;
  c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);   // 面板高光
  c.restore();
  // 板的边框：亮着的屏有一圈不出光的边。
  c.save(); c.strokeStyle = rgba('#0c1013', 0.9); c.lineWidth = 6; c.stroke(boardPath()); c.restore();
  // 三个词：一个比一个短，落在同一处，前一个退掉后一个才上来，像同一块屏幕上换了几回法子。
  const col = '#0f1214';
  WORDS.forEach((w, i) => {
    const last = i === WORDS.length - 1;
    const ap = win(u, w.t0, last ? u + 1 : w.t1, 0.5);             // 最后一个不退
    if (ap <= 0) return;
    text(c, w.s, CX + BOARD.x, H / 2 + BOARD.y + 26, { size: w.size, color: col, align: 'center', tracking: 0.06, alpha: ap });
  });
  text(c, tx('B2', 'a'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B2 + 0.8, T.B2 + 2.6, 0.4) });
  text(c, tx('B2', 'b'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B2 + 3.4, T.B2 + 6.2, 0.4) });
  text(c, tx('B2', 'c'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B2 + 7.0, T.B2 + SEQ.shots[1].dur - 0.2, 0.4) });
}

// ---------- B3 熄着的屏 ----------
// 同一块板，灭着：不发光，只接住窗外那一点灯，面上留一道斜的反光。暗屋里板子要有分量，不能是一块纯黑。
function drawB3(c, tau, ctx) {
  const u = tau - T.B3;
  darkRoom(c);
  windowLight(c, ctx.t, ramp(u, 0.4, 2.0, EASE.sine));
  const P = boardPath();
  c.save(); c.clip(P);
  // 板面：比夜还暗，但留一点底，才看得出是一块板不是一片洞。
  c.fillStyle = '#0b0c0e'; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);
  c.fillStyle = 'rgba(120,130,140,.035)'; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);
  const g = c.createLinearGradient(CX - BOARD.w / 2, boardTop(0), CX + BOARD.w / 2, boardTop(0) + BOARD.h);
  g.addColorStop(0, 'rgba(10,11,13,0)'); g.addColorStop(0.42, 'rgba(24,26,30,0)'); g.addColorStop(0.56, 'rgba(30,33,38,.9)'); g.addColorStop(1, 'rgba(10,11,13,0)');
  c.fillStyle = g; c.fillRect(CX - BOARD.w / 2, boardTop(0), BOARD.w, BOARD.h);
  // 窗外那一点灯在板面上的反光：一道斜的、两头都收进去的软光。
  const sm = ramp(u, 1.2, 3.4, EASE.settle);
  c.save(); c.globalAlpha = sm;
  c.translate(CX + BOARD.x - 36, H / 2 + BOARD.y - 36); c.rotate(-0.6); c.scale(1, 0.15);
  const gg = c.createRadialGradient(0, 0, 0, 0, 0, 210);
  gg.addColorStop(0, 'rgba(255,232,190,.85)'); gg.addColorStop(0.35, 'rgba(240,169,78,.5)'); gg.addColorStop(1, 'rgba(240,169,78,0)');
  c.fillStyle = gg; c.beginPath(); c.arc(0, 0, 210, 0, TAU); c.fill(); c.restore();
  c.restore();
  // 边框：灭着的玻璃屏，边上一道很淡的反光。
  c.save(); c.strokeStyle = '#232426'; c.lineWidth = 6; c.stroke(P);
  c.strokeStyle = rgba(C.bone, 0.06); c.lineWidth = 1.4; c.stroke(P); c.restore();
  // 窗外那点灯本身，落在画面左上；板上的反光是它的像。
  const f = flame(ctx.t, 11);
  lampGlow(c, 232 + 52, 176 + 58 + f.dy * 0.4, 42, 0.5 * ramp(u, 0.6, 2.2, EASE.sine), { tight: 0.72, core: 0.22 });
  text(c, tx('B3', 'a'), CX, 958, { size: 34, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B3 + 1.0, T.B3 + 4.6, 0.4) });
  text(c, tx('B3', 'b'), CX, 958, { size: 34, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B3 + 5.4, SEQ.shots[2].dur + T.B3 - 0.3, 0.4) });
}

export function drawB(c, tau, ctx) {
  if (tau < T.B2) return drawB1(c, tau - T.B1, ctx);
  if (tau < T.B3) return drawB2(c, tau, ctx);
  return drawB3(c, tau, ctx);
}
