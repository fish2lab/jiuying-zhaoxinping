// 三 · 亮子（R1a–R1f）
// 前三个是静止的荒原远景（照 2001「人类的黎明」那组），皮影的刻法：几层剪影、灯从后面照，夜里只有雪在动。
// 第四镜是全段重心：黑的场院里立着一块发亮的方碑，人影从四面走近、坐下——它就是亮子，戏台是这块布。
// 最后一镜推近布面，直到看见经纬的织纹：灯在背面，光从每一根线之间过来。
//
// 段内时间基准：T = shotStarts(SEQ)。待机（雪、灯焰）用 ctx.t（全片秒），段与段相接不跳。
// 本文件只导出 drawR1；画具在 src/art/R1-scenes.js。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById } from '../plan.js';
import { snowfield, oldWall, yard, monolith, person } from '../art/R1-scenes.js';

const SEQ = seqById('R1'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const TR = SEQ.shots.find(s => s.id === 'R1d').text;      // R1d 的 cap
const RF = SEQ.shots.find(s => s.id === 'R1f').text;      // R1f 的 a / b / src

// 白碑（亮子）的构图。第八轮 B3「熄着的屏」用同一个矩形与灯位，只是那块不亮（k=0）——
// 叙事与分镜.md：最后一镜是一块熄着的方板，构图和第三轮那块白碑一样。
export const MONOLITH = {
  x: 770, y: 218, w: 380, h: 744,          // 布在画面上的矩形（逻辑像素）
  lamp: { x: 960, y: 500 },                // 灯在布上的投影点
  get rect() { return [this.x, this.y, this.w, this.h]; },
  get cx() { return this.x + this.w / 2; },
  get cy() { return this.y + this.h / 2; },
};

// ---------- R1a 掠影·雪原 ----------
function drawR1a(c, tau, ctx) {
  snowfield(c, ctx.t);
  const d = SEQ.shots[0].dur;
  text(c, tx('R1a', 'cap'), CX, 1000, { size: 34, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 0.9, d - 0.3, 0.5) });
}

// ---------- R1b 掠影·双龙城 ----------
function drawR1b(c, tau, ctx) {
  oldWall(c, ctx.t);
  const d = SEQ.shots[1].dur;
  text(c, tx('R1b', 'cap'), CX, 1000, { size: 32, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 0.7, d - 0.3, 0.5) });
}

// ---------- R1c 掠影·场院 ----------
function drawR1c(c, tau, ctx) {
  yard(c, ctx.t);
}

// ---------- 人影：从四面走近，然后坐下 ----------
// 位置只由 R1d 镜内秒算。走到跟前（end）之后开始坐。R1f 起手沿用他们坐定的样子，两镜接得上。
const WALK = 3.2;                                  // 走完一程要几秒
const PEOPLE = [
  { x: 700, y: 950, h: 162, ang: Math.PI, dist: 920, end: 4.2 },
  { x: 1228, y: 950, h: 162, ang: 0, dist: 920, end: 4.6 },
  { x: 838, y: 968, h: 172, ang: 2.40, dist: 770, end: 5.2 },
  { x: 1090, y: 968, h: 172, ang: 0.74, dist: 770, end: 5.5 },
  { x: 766, y: 992, h: 176, ang: 2.60, dist: 830, end: 6.0 },
  { x: 1164, y: 992, h: 176, ang: 0.54, dist: 830, end: 6.3 },
  { x: 960, y: 1008, h: 184, ang: 1.60, dist: 720, end: 6.8 },
];
function crowd(c, ta, seated = false) {
  for (const p of PEOPLE) {
    const sx = p.x + Math.cos(p.ang) * p.dist, sy = p.y + Math.sin(p.ang) * p.dist;
    if (seated) { person(c, { x: p.x, y: p.y, h: p.h, a: 1, walk: 0, seat: 1 }); continue; }
    const a = ramp(ta, p.end - WALK, p.end, EASE.settle);
    const op = ramp(ta, p.end - WALK, p.end - WALK + 0.6, EASE.sine);
    const seat = ramp(ta, p.end, p.end + 1.1, EASE.sine);
    person(c, { x: lerp(sx, p.x, a), y: lerp(sy, p.y, a), h: p.h, a: op, walk: ta * 3.4, seat });
  }
}

// ---------- R1d 白色的方碑 ----------
// 黑夜的场院中央一块发亮的方板，人影从四面走近、坐下。它是亮的，别处都黑。
function drawR1d(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const k = ramp(tau, 0.2, 1.7, EASE.sine);              // 碑亮起来
  // 锣一敲（ta≈8.6）之后镜头极缓地推近一点，把「静」托住
  const z = 1 + 0.06 * ramp(tau, 8.6, SEQ.shots[3].dur, EASE.draw);
  c.save();
  c.translate(MONOLITH.cx, MONOLITH.cy); c.scale(z, z); c.translate(-MONOLITH.cx, -MONOLITH.cy);
  monolith(c, ctx.t, { rect: MONOLITH.rect, lamp: [MONOLITH.lamp.x, MONOLITH.lamp.y], k });
  crowd(c, tau, false);
  c.restore();
  // 字幕：人声嘈杂落定、锣响之后才出来
  text(c, TR.cap, CX, 1024, { size: 28, color: rgba(C.bone, 0.9), align: 'center', tracking: 0.03, alpha: win(tau, 8.8, SEQ.shots[3].dur - 0.4, 0.5) });
}

// ---------- R1f 这块布叫亮子 ----------
// 推近布面直到看见经纬的织纹。起手沿用 R1d 的构图（碑 + 坐定的人影），一路推上去，人影随之外出画框。
const Z_END = 22, PITCH = 78;                          // 终态放大倍数；每条线在屏幕上约 78px
function drawR1f(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const z = 1.06 * Math.pow(Z_END / 1.06, ramp(tau, 0, SEQ.shots[4].dur, EASE.draw));
  const rr = ramp(tau, 2.5, 5.0, EASE.draw);           // 织纹由贴图切到矢量
  c.save();
  c.translate(MONOLITH.cx, MONOLITH.cy); c.scale(z, z); c.translate(-MONOLITH.cx, -MONOLITH.cy);
  monolith(c, ctx.t, { rect: MONOLITH.rect, lamp: [MONOLITH.lamp.x, MONOLITH.lamp.y], k: 1, rr, pitch: PITCH / z });
  crowd(c, 0, true);
  c.restore();
  // 字幕：布面亮，用墨字，底下垫一层柔和布色的暗角
  const d = SEQ.shots[4].dur;
  const aA = win(tau, 1.4, 6.0, 0.5), aB = win(tau, 6.2, d - 0.4, 0.5), sc = Math.max(aA, aB);
  if (sc > 0) { const g = c.createLinearGradient(0, 820, 0, H); g.addColorStop(0, rgba(C.clothMid, 0)); g.addColorStop(1, rgba(C.cloth, 0.72 * sc)); c.fillStyle = g; c.fillRect(0, 820, W, H - 820); }
  text(c, RF.a, CX, 978, { size: 40, color: C.ink, align: 'center', tracking: 0.03, alpha: aA });
  text(c, RF.b, CX, 978, { size: 40, color: C.ink, align: 'center', tracking: 0.03, alpha: aB });
  label(c, RF.src, CX, 1030, { size: 17, color: rgba(C.ink, 0.6), align: 'center', alpha: win(tau, 6.8, d - 0.4, 0.5) });
}

export function drawR1(c, tau, ctx) {
  if (tau < T.R1b) return drawR1a(c, tau, ctx);
  if (tau < T.R1c) return drawR1b(c, tau - T.R1b, ctx);
  if (tau < T.R1d) return drawR1c(c, tau - T.R1c, ctx);
  if (tau < T.R1f) return drawR1d(c, tau - T.R1d, ctx);
  return drawR1f(c, tau - T.R1f, ctx);
}
