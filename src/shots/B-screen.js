// 八 · 名字（B1–B3）
//   B1 同一副结构：两摞斜放的薄板沿导轨拉开，左边是亮子（灯、刻空的皮、透明颜料、布），右边是液晶屏（背光、液晶、彩色滤光片、玻璃）。
//   B2 借走的词：一块亮着的方板，板面上依次浮出三个词，一个比一个短（西洋影戏 → 电光影戏 → 电影）。
//   B3 熄着的屏：一间暗屋子，同一块板不亮，窗外的一点灯在板面上留一道反光。构图与 R1d 那块白碑一样。
import { lerp, ramp, win, EASE, TAU } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer } from '../engine/paint.js';
import { cloth, flame, lampGlow } from '../engine/light.js';
import { POSE_STAND } from '../art/stage.js';
import { solve, drawPuppet } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('B'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 斜放的板：板内坐标 (u, v)，u ∈ [-PW/2, PW/2]，v ∈ [-PH/2, PH/2]；屏幕上是平行四边形
const PW = 340, PH = 476, SKEW = [0.56, 0.26];
let cache = null;
function plateArt() {
  if (cache) return cache;
  // 影人的三张小图：去色的皮、带色的皮、投在布上的成像。只在第一次用到时画一次。
  const mk = (fn) => { const L = layer(PW * 2, PH * 2); L.c.setTransform(2, 0, 0, 2, 0, 0); fn(L.c); return L.cv; };
  const M = solve({ x: PW / 2 + 40, y: PH - 18, s: 0.4, a: POSE_STAND });
  const puppet = (g, color) => { g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); drawPuppet(g, M, { color }); };
  const hide = mk(g => puppet(g, 0)), dyed = mk(g => puppet(g, 1));
  const screen = mk(g => { cloth(g, PW * 0.42, PH * 0.4, 1, [0, 0, PW, PH], { spread: 1.2, weaveAlpha: 0.2 }); g.globalCompositeOperation = 'multiply'; g.drawImage(dyed, 0, 0, PW, PH); });
  // 液晶：同一张图降到 30×42 个像素再放大
  const px = (src, gray) => { const S = layer(30, 42); S.c.drawImage(src, 0, 0, 30, 42); return mk(g => { g.imageSmoothingEnabled = false; if (gray) g.filter = 'grayscale(1) contrast(1.6)'; g.drawImage(S.cv, 0, 0, PW, PH); g.filter = 'none'; }); };
  cache = { hide, dyed, screen, lc: px(hide, true), out: px(screen, false) };
  return cache;
}
function plate(c, O, draw) {
  c.save(); c.transform(SKEW[0], SKEW[1], 0, 1, O[0], O[1]);
  const R = new Path2D(); R.rect(-PW / 2, -PH / 2, PW, PH);
  c.save(); c.clip(R); c.translate(-PW / 2, -PH / 2); draw(c); c.restore();
  c.strokeStyle = rgba(C.bone, 0.55); c.lineWidth = 1.6 / SKEW[0] * 0.6; c.stroke(R);
  c.restore();
}
function stack(c, tau, side) {
  const A = plateArt(), sep = lerp(16, 128, ramp(tau, 0.6, 2.4, EASE.draw));
  const base = side < 0 ? [290, 590] : [1160, 590], keysL = ['l1', 'l2', 'l3', 'l4'], keysR = ['r1', 'r2', 'r3', 'r4'];
  const draws = side < 0 ? [
    g => { g.fillStyle = '#1b130c'; g.fillRect(0, 0, PW, PH); const r = g.createRadialGradient(PW / 2, PH * 0.42, 0, PW / 2, PH * 0.42, PW * 0.8); r.addColorStop(0, C.lampHot); r.addColorStop(0.18, C.lamp); r.addColorStop(0.6, rgba(C.lampDeep, 0.35)); r.addColorStop(1, rgba(C.lampDeep, 0)); g.fillStyle = r; g.fillRect(0, 0, PW, PH); },
    g => { g.globalAlpha = 0.95; g.drawImage(A.hide, 0, 0, PW, PH); },
    g => { g.globalAlpha = 0.55; g.drawImage(A.dyed, 0, 0, PW, PH); },
    g => g.drawImage(A.screen, 0, 0, PW, PH),
  ] : [
    g => { const r = g.createLinearGradient(0, 0, 0, PH); r.addColorStop(0, '#dfe9ef'); r.addColorStop(1, '#c8d6de'); g.fillStyle = r; g.fillRect(0, 0, PW, PH); g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 14; i++) g.fillRect(8 + i * 21, PH - 10, 9, 4); },
    g => { g.drawImage(A.lc, 0, 0, PW, PH); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.6; for (let i = 0; i <= 30; i++) { g.beginPath(); g.moveTo(i * PW / 30, 0); g.lineTo(i * PW / 30, PH); g.stroke(); } for (let j = 0; j <= 42; j++) { g.beginPath(); g.moveTo(0, j * PH / 42); g.lineTo(PW, j * PH / 42); g.stroke(); } },
    g => { const cw = PW / 30 / 3; for (let i = 0; i < 90; i++) { g.fillStyle = ['rgba(200,40,40,.75)', 'rgba(40,170,70,.75)', 'rgba(40,80,210,.75)'][i % 3]; g.fillRect(i * cw, 0, cw - 0.4, PH); } },
    g => { g.drawImage(A.out, 0, 0, PW, PH); },
  ];
  const ks = side < 0 ? keysL : keysR;
  for (let i = 0; i < 4; i++) {
    const O = [base[0] + i * sep, base[1] - i * sep * 0.12];
    plate(c, O, draws[i]);
    const la = ramp(tau, 2.2 + i * 0.25, 2.8 + i * 0.25, EASE.sine);
    label(c, tx('B1', ks[i]), O[0] - PW * SKEW[0] / 2 + 4, O[1] - PH / 2 - PW * SKEW[1] / 2 - 14, { size: 17, color: C.boneSoft, alpha: la });
  }
  text(c, tx('B1', side < 0 ? 'L' : 'R'), base[0] - PW * SKEW[0] / 2 + 4, 222, { size: 52, color: C.bone, tracking: 0.1, alpha: ramp(tau, 0.4, 1.4, EASE.sine) });
}
function drawB1(c, tau) {
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  stack(c, tau, -1); stack(c, tau, 1);
  text(c, tx('B1', 'a'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 2.6, 6.2, 0.4) });
  text(c, tx('B1', 'b'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 6.4, 9.4, 0.4) });
  text(c, tx('B1', 'c'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 9.6, SEQ.shots[0].dur - 0.2, 0.4) });
  label(c, tx('B1', 'note'), W - 150, 1030, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(tau, 3, 4) });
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
  if (tau < T.B2) return drawB1(c, tau - T.B1);
  if (tau < T.B3) return drawB2(c, tau, ctx);
  return drawB3(c, tau, ctx);
}
