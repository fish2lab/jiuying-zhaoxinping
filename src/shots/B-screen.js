// 六 · 屏，尾 · 对影（B0–B1）
// 两摞薄板沿导轨拉开（左边亮子，右边液晶屏）→ 回到亮子，看戏的人和武生隔着布对饮。
import { TAU, clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer, addPoly } from '../engine/paint.js';
import { cloth } from '../engine/light.js';
import { stage, POSE_STAND } from '../art/stage.js';
import { solve, drawPuppet } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('B'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- B0 两摞薄板 ----------
// 斜放的板：板内坐标 (u, v)，u ∈ [-PW/2, PW/2]，v ∈ [-PH/2, PH/2]；屏幕上是平行四边形
const PW = 340, PH = 476, SKEW = [0.56, 0.26];
let cache = null;
function plateArt(ctx) {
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
function plate(c, O, draw, o = {}) {
  const { alpha = 1, edge = C.bone } = o;
  c.save(); c.globalAlpha = alpha; c.transform(SKEW[0], SKEW[1], 0, 1, O[0], O[1]);
  const R = new Path2D(); R.rect(-PW / 2, -PH / 2, PW, PH);
  c.save(); c.clip(R); c.translate(-PW / 2, -PH / 2); draw(c); c.restore();
  c.strokeStyle = rgba(edge, 0.55); c.lineWidth = 1.6 / SKEW[0] * 0.6; c.stroke(R);
  c.restore();
}
function stack(c, ctx, tau, side) {
  const A = plateArt(ctx), sep = lerp(16, 128, ramp(tau, T.B0 + 0.6, T.B0 + 2.4, EASE.draw));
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
    plate(c, O, draws[i], { alpha: 1 });
    const la = ramp(tau, T.B0 + 2.2 + i * 0.25, T.B0 + 2.8 + i * 0.25, EASE.sine);
    label(c, tx('B0', ks[i]), O[0] - PW * SKEW[0] / 2 + 4, O[1] - PH / 2 - PW * SKEW[1] / 2 - 14, { size: 17, color: C.boneSoft, alpha: la });
  }
  text(c, tx('B0', side < 0 ? 'L' : 'R'), base[0] - PW * SKEW[0] / 2 + 4, 222, { size: 52, color: C.bone, tracking: 0.1, alpha: ramp(tau, T.B0 + 0.4, T.B0 + 1.4, EASE.sine) });
}
function drawB0(c, ctx, tau) {
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  stack(c, ctx, tau, -1); stack(c, ctx, tau, 1);
  text(c, tx('B0', 'a'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B0 + 2.6, T.B0 + 6.2, 0.4) });
  text(c, tx('B0', 'b'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B0 + 6.4, T.B0 + 9.4, 0.4) });
  text(c, tx('B0', 'c'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B0 + 9.6, T.B1 - 0.2, 0.4) });
  label(c, tx('B0', 'note'), W - 150, 1030, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(tau, T.B0 + 3, T.B0 + 4) });
}

// ---------- B1 对影成三人 ----------
const VIEWER = (() => {   // 看戏人的背影：头、肩，固定形状
  const p = [];
  for (let i = 0; i <= 40; i++) { const a = Math.PI + (i / 40) * Math.PI; p.push([560 + Math.cos(a) * 92, 690 + Math.sin(a) * 112]); }
  return [[300, 1090], [318, 930], [380, 850], [470, 815], [486, 770], ...p, [634, 770], [650, 815], [740, 850], [800, 930], [820, 1090]];
})();
function drawB1(c, ctx, tau) {
  const t = tau - T.B1, raiseV = ramp(t, 0.5, 2.6, EASE.settle), raiseP = ramp(t, 1.6, 3.8, EASE.settle);
  const pose = { ...POSE_STAND, armFrontU: lerp(POSE_STAND.armFrontU, 1.95, raiseP), armFrontF: lerp(POSE_STAND.armFrontF, 0.35, raiseP), handFront: lerp(0.15, -0.2, raiseP) };
  const root = { x: 1300, y: 1010, s: 0.74 };
  stage(c, ctx, { pose, root, cup: true, rods: { neck: 1, handFront: 1, handBack: 1 } });
  // 前景：看戏的人，背对我们。右臂抬起，手里一只杯子朝着布（隔着亮子对饮）
  const sh = [728, 862], el = [lerp(800, 842, raiseV), lerp(990, 760, raiseV)], hd = [lerp(800, 806, raiseV), lerp(1060, 642, raiseV)];
  c.save(); c.fillStyle = '#0f0c09'; c.strokeStyle = '#0f0c09'; c.lineCap = 'round'; c.lineJoin = 'round';
  c.fill(addPoly(new Path2D(), VIEWER));
  c.lineWidth = 58; c.beginPath(); c.moveTo(...sh); c.lineTo(...el); c.stroke();
  c.lineWidth = 46; c.beginPath(); c.moveTo(...el); c.lineTo(...hd); c.stroke();
  c.beginPath(); c.arc(hd[0], hd[1], 27, 0, TAU); c.fill();
  const cup = [[hd[0] - 22, hd[1] - 74], [hd[0] + 22, hd[1] - 74], [hd[0] + 15, hd[1] - 30], [hd[0] - 15, hd[1] - 30]];
  c.fill(addPoly(new Path2D(), cup));
  // 逆光的一圈亮边
  c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(C.lamp, 0.25); c.lineWidth = 2.5;
  c.stroke(addPoly(new Path2D(), VIEWER.slice(4, -4), false)); c.stroke(addPoly(new Path2D(), cup));
  c.restore();
  const pa = ramp(t, 4.0, 5.6, EASE.sine);
  text(c, tx('B1', 'poem'), 150, 300, { size: 58, color: C.ink, tracking: 0.12, p: ramp(t, 4.0, 5.8, EASE.linear) });
  label(c, tx('B1', 'src'), 156, 350, { size: 18, color: C.inkSoft, alpha: pa });
  const ea = ramp(t, 6.0, 7.2, EASE.sine);
  text(c, tx('B1', 'end'), W - 150, 150, { size: 34, color: C.ink, align: 'right', tracking: 0.1, alpha: ea });
  // 最后 1.4 秒暗回片头的黑
  const out = ramp(t, SEQ.shots.at(-1).dur - 1.4, SEQ.shots.at(-1).dur, EASE.sine);
  if (out > 0) { c.fillStyle = `rgba(0,0,0,${out})`; c.fillRect(0, 0, W, H); }
}

export function drawB(c, tau, ctx) {
  if (tau < T.B1) return drawB0(c, ctx, tau);
  return drawB1(c, ctx, tau);
}
void clamp;
