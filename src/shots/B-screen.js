// 六 · 屏，尾 · 对影（B0–B4）
// 抛签 → 硬切成光标（2001 的骨头接卫星）→ 片子画出自己的联系表 → 亮子和液晶屏的两摞薄板 → 举杯对影。
import { TAU, clamp, lerp, ramp, win, keys, EASE } from '../engine/time.js';
import { C, W, H, CX, CY, rgba, mixHex } from '../engine/tokens.js';
import { text, label, measure, layer, addPoly, rect } from '../engine/paint.js';
import { cloth, flame } from '../engine/light.js';
import { stage, rod, POSE_STAND, LAMP, STAND, ROD_FOOT, dropArm, project } from '../art/stage.js';
import { solve, drawPuppet, rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('B'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- B0 抛签 ----------
const REL = T.B0 + 1.5;              // 锣响、签脱手
const CUT = T.B1;                    // 硬切
const CURSOR = { x: CX, y: CY, len: 560, w: 9 };   // 切点上签的样子 = 光标第一帧的样子
// 签的中点、角度、长度：t 的纯函数。切点上正好竖直、居中、长 CURSOR.len
function flyingRod(tau, start) {
  const u = ramp(tau, REL, CUT, EASE.linear), e = EASE.lift(u);
  const c0 = [(start.top[0] + start.foot[0]) / 2, (start.top[1] + start.foot[1]) / 2];
  const a0 = Math.atan2(start.foot[1] - start.top[1], start.foot[0] - start.top[0]);
  const a1 = -Math.PI / 2 - 2 * TAU;                     // 翻两圈，停在竖直
  const L0 = Math.hypot(start.foot[0] - start.top[0], start.foot[1] - start.top[1]);
  const arc = Math.sin(Math.PI * u) * 160;                // 往左鼓出去一点，像被抛出来的
  const cx = lerp(c0[0], CURSOR.x, e) - arc, cy = lerp(c0[1], CURSOR.y, e);
  const a = lerp(a0, a1, EASE.settle(u)), L = lerp(L0, CURSOR.len, e);
  return { top: [cx - Math.cos(a) * L / 2, cy - Math.sin(a) * L / 2], foot: [cx + Math.cos(a) * L / 2, cy + Math.sin(a) * L / 2], blur: Math.sin(Math.PI * u) };
}
function drawB0(c, ctx, tau) {
  const tr = tau - REL, aU = dropArm(POSE_STAND.armFrontU, tr), aF = dropArm(POSE_STAND.armFrontF, tr - 0.08, 1.2), aH = dropArm(POSE_STAND.handFront, tr - 0.12, 1.6);
  const pose = tr > 0 ? { ...POSE_STAND, armFrontU: aU, armFrontF: aF, handFront: aH } : POSE_STAND;
  const dy = 260 * EASE.draw(ramp(tau, REL + 0.3, CUT, EASE.linear));     // 镜头跟着签上摇
  stage(c, ctx, { pose, dy, rods: { neck: 1, handBack: 1, handFront: tr > 0 ? 0 : 1 }, ribbon: tr > 0 ? 0.4 * Math.exp(-tr) * Math.sin(tr * 7) : 0 });
  if (tr > 0) {
    const M0 = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), A0 = rodAnchors(M0);
    const start = { top: A0.handFront, foot: ROD_FOOT.handFront }, r = flyingRod(tau, start);
    rod(c, r.top, r.foot, { alpha: 1, w0: lerp(5, CURSOR.w, r.blur * 0.5 + 0.5 * ramp(tau, CUT - 1, CUT)), w1: lerp(11, CURSOR.w, ramp(tau, REL, CUT)) });
  }
  ['y1', 'y2', 'y3'].forEach((k, i) => {
    const t0 = REL + 0.8 + 1.25 * i, a = win(tau, t0, t0 + 1.15, 0.15);
    const [year, ...rest] = tx('B0', k).split('　');
    label(c, year, 150, 520, { size: 26, color: C.ink, alpha: a });
    text(c, rest.join('　'), 150, 572, { size: 40, color: C.ink, alpha: a, tracking: 0.06 });
  });
}

// ---------- B1/B2 光标与联系表 ----------
const blink = (t, t0) => ((t - t0) % 1.06) < 0.53;
const TYPE0 = T.B2 + 0.5, CPS = 1 / 0.18;
const THUMBS = [6.6, 9.4, 12.4, 15.2, 18.6, 22.4, 27.6, 30.8, 35.4, 38.4, 41.2, 46.5];   // 序 段里的时刻
function drawCursorScreen(c, ctx, tau) {
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  const code = tx('B2', 'code'), typed = clamp(Math.floor((tau - TYPE0) * CPS + 1e-6), 0, [...code].length);
  const shrink = ramp(tau, T.B2, T.B2 + 0.5, EASE.enter), lift = ramp(tau, T.B2 + 2.4, T.B2 + 3.4, EASE.draw);
  const size = 84, y = lerp(500, 196, lift), x0 = CX - measure(c, code, size, 'mono') / 2;
  text(c, [...code].slice(0, typed).join(''), x0, y, { size, font: 'mono', color: C.bone });
  const cw = measure(c, [...code].slice(0, typed).join(''), size, 'mono');
  const cx = lerp(CURSOR.x, x0 + cw + 8, shrink), cy = lerp(CURSOR.y, y - size * 0.36, shrink), len = lerp(CURSOR.len, size * 1.05, shrink), w = lerp(CURSOR.w, 6, shrink);
  const typing = tau > TYPE0 - 0.1 && tau < TYPE0 + typed / CPS + 0.4;
  if (typing || blink(tau, CUT) || tau < T.B2 + 0.5) { c.fillStyle = C.bone; c.fillRect(cx - w / 2, cy - len / 2, w, len); }
  if (tau < T.B2 + 2.4) return;
  // 联系表：每一格是本片序段在某个 t 的画面，由同一个 renderAt 画出来（缓存，不影响结果）
  const cols = 4, tw = 300, th = Math.round(tw * 9 / 16), gap = 24, gx = CX - (cols * tw + (cols - 1) * gap) / 2, gy = 262;
  THUMBS.forEach((t, i) => {
    const a = ramp(tau, T.B2 + 2.6 + i * 0.07, T.B2 + 3.2 + i * 0.07, EASE.enter);
    if (a <= 0) return;
    const x = gx + (i % cols) * (tw + gap), yy = gy + Math.floor(i / cols) * (th + 40);
    c.save(); c.globalAlpha = a; c.drawImage(ctx.thumb(t, tw, th), x, yy + (1 - a) * 18, tw, th);
    c.strokeStyle = rgba(C.bone, 0.22); c.lineWidth = 1; c.strokeRect(x + 0.5, yy + 0.5 + (1 - a) * 18, tw - 1, th - 1); c.restore();
    label(c, `影(${t.toFixed(1)})`, x, yy + th + 22, { size: 16, color: C.boneSoft, alpha: a });
  });
  const fr = Math.floor(ctx.t * 30);
  label(c, `frame ${String(fr).padStart(4, '0')} / ${Math.round(ctx.dur * 30)}`, W - 150, 132, { size: 18, color: C.boneSoft, align: 'right', alpha: ramp(tau, T.B2 + 2.6, T.B2 + 3.2) });
  text(c, tx('B2', 'a'), CX, 990, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B2 + 3.6, T.B2 + 7.0, 0.4) });
  text(c, tx('B2', 'b'), CX, 990, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B2 + 7.2, T.B3 - 0.1, 0.4) });
}

// ---------- B3 两摞薄板 ----------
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
  const A = plateArt(ctx), sep = lerp(16, 128, ramp(tau, T.B3 + 0.6, T.B3 + 2.4, EASE.draw));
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
    const top = [O[0] + SKEW[0] * 0, O[1] - PH / 2 + SKEW[1] * 0 - 18];
    const la = ramp(tau, T.B3 + 2.2 + i * 0.25, T.B3 + 2.8 + i * 0.25, EASE.sine);
    label(c, tx('B3', ks[i]), O[0] - PW * SKEW[0] / 2 + 4, O[1] - PH / 2 - PW * SKEW[1] / 2 - 14, { size: 17, color: C.boneSoft, alpha: la });
  }
  text(c, tx('B3', side < 0 ? 'L' : 'R'), base[0] - PW * SKEW[0] / 2 + 4, 222, { size: 52, color: C.bone, tracking: 0.1, alpha: ramp(tau, T.B3 + 0.4, T.B3 + 1.4, EASE.sine) });
}
function drawB3(c, ctx, tau) {
  c.fillStyle = C.screen; c.fillRect(0, 0, W, H);
  stack(c, ctx, tau, -1); stack(c, ctx, tau, 1);
  text(c, tx('B3', 'a'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B3 + 2.6, T.B3 + 6.2, 0.4) });
  text(c, tx('B3', 'b'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B3 + 6.4, T.B3 + 9.4, 0.4) });
  text(c, tx('B3', 'c'), CX, 958, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, T.B3 + 9.6, T.B4 - 0.2, 0.4) });
  label(c, tx('B3', 'note'), W - 150, 1030, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(tau, T.B3 + 3, T.B3 + 4) });
}

// ---------- B4 对影成三人 ----------
const VIEWER = (() => {   // 看戏人的背影：头、肩，固定形状
  const p = [];
  for (let i = 0; i <= 40; i++) { const a = Math.PI + (i / 40) * Math.PI; p.push([560 + Math.cos(a) * 92, 690 + Math.sin(a) * 112]); }
  return [[300, 1090], [318, 930], [380, 850], [470, 815], [486, 770], ...p, [634, 770], [650, 815], [740, 850], [800, 930], [820, 1090]];
})();
function drawB4(c, ctx, tau) {
  const t = tau - T.B4, raiseV = ramp(t, 0.5, 2.6, EASE.settle), raiseP = ramp(t, 1.6, 3.8, EASE.settle);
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
  text(c, tx('B4', 'poem'), 150, 300, { size: 58, color: C.ink, tracking: 0.12, p: ramp(t, 4.0, 5.8, EASE.linear) });
  label(c, tx('B4', 'src'), 156, 350, { size: 18, color: C.inkSoft, alpha: pa });
  const ea = ramp(t, 6.0, 7.2, EASE.sine);
  text(c, tx('B4', 'end'), W - 150, 150, { size: 34, color: C.ink, align: 'right', tracking: 0.1, alpha: ea });
  label(c, tx('B4', 'credit'), W - 150, 186, { size: 15, color: C.inkSoft, align: 'right', alpha: ea });
  // 最后 1.4 秒暗回片头的黑
  const out = ramp(t, SEQ.shots.at(-1).dur - 1.4, SEQ.shots.at(-1).dur, EASE.sine);
  if (out > 0) { c.fillStyle = `rgba(0,0,0,${out})`; c.fillRect(0, 0, W, H); }
}

export function drawB(c, tau, ctx) {
  if (tau < CUT) return drawB0(c, ctx, tau);
  if (tau < T.B3) return drawCursorScreen(c, ctx, tau);
  if (tau < T.B4) return drawB3(c, ctx, tau);
  return drawB4(c, ctx, tau);
}

// 交接：签在切点前一帧的几何 = 光标第一帧的几何
export const handoffB = {
  rodAtCut: () => { const M0 = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND }), A0 = rodAnchors(M0); return flyingRod(CUT - 1e-6, { top: A0.handFront, foot: ROD_FOOT.handFront }); },
  cursor: CURSOR,
};
