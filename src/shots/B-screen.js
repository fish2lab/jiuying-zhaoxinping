// 六 · 名字，第一镜「同一副结构」（B1）
// 两摞斜放的薄板沿导轨拉开：左边是亮子（灯、刻空的皮、透明颜料、布），右边是液晶屏（背光、液晶、彩色滤光片、玻璃）。
// 这一镜是全片唯一一处把两样东西并排摊开给观众数的地方，后面几镜（借走的词、熄着的屏、片名）还没做。
import { lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer } from '../engine/paint.js';
import { cloth } from '../engine/light.js';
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

export function drawB(c, tau) {
  return drawB1(c, tau - T.B1);
}
