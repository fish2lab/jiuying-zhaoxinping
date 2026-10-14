// 序 · 景（A0–A5）
// 一条连续的镜头：黑场 → 微距里的日出 → 拉远认出这是刻在驴皮上的「景」→ 刻上彡成「影」→ 彡的三撇变成三根签 → 片名。
// 世界坐标是皮板空间（src/art/plate.js），A4 起换成亮子的屏幕坐标（src/art/stage.js）。
import { clamp, lerp, ramp, win, keys, logKeys, EASE } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { lampGlow, glare, flame } from '../engine/light.js';
import { withCam, toScreen } from '../engine/camera.js';
import { text, label, addPoly } from '../engine/paint.js';
import { SUN, HIDE, SHAN, holes, carveStrokes, knifeTip, FIBERS, sunDot } from '../art/plate.js';
import { stage, POSE_STAND, LAMP, STAND, ROD_FOOT, project } from '../art/stage.js';
import { optics } from '../engine/light.js';
import { solve, rodAnchors } from '../puppet/wusheng.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('A'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];
const LIMB = SUN.c[1] - SUN.r;   // 日中圆点的上缘（地平线）
const CAM_PLATE = { x: -190, y: 40, z: 0.8 };

// 镜头：微距（z≈22）对着圆点上缘，缓慢上摇；A2 对数匀速拉远到整块皮板
export function camAt(tau) {
  const z = logKeys(tau, [[0, 24], [T.A2, 22], [T.A2 + 7.2, CAM_PLATE.z], [T.A4, CAM_PLATE.z * 1.03]], EASE.draw);
  const u = ramp(tau, T.A2, T.A2 + 7.2, EASE.draw);
  // 中心点的插值按缩放的进度走，否则拉远时画面会横着滑
  const zu = Math.log(22 / z) / Math.log(22 / CAM_PLATE.z);
  const y0 = keys(tau, [[0, LIMB - 9], [T.A2, LIMB - 15]], EASE.sine);
  return { x: lerp(SUN.c[0], CAM_PLATE.x, clamp(zu)), y: lerp(y0, CAM_PLATE.y, clamp(zu)), z, u };
}
// 灯（在皮后面）：A1 从圆点背后升起，A2 落到日的正后方并放大光晕，照亮整块皮
function lampAt(tau) {
  const y = keys(tau, [[T.A1, LIMB + 40], [T.A1 + 4.5, LIMB + 9, EASE.sine], [T.A1 + 7.3, LIMB - 12, EASE.settle], [T.A2, LIMB - 17, EASE.sine], [T.A2 + 7, SUN.c[1] + 10]]);
  const r = logKeys(tau, [[T.A1, 120], [T.A2, 130], [T.A2 + 7, 1300]]);
  const tight = 1 - ramp(tau, T.A2 + 1, T.A2 + 6);
  const k = keys(tau, [[T.A1, 0], [T.A1 + 2.5, 0.85], [T.A1 + 7.3, 1.15, EASE.enter], [T.A2 + 1, 1], [T.A4, 1]]);
  return { x: SUN.c[0], y, r, k, tight };
}

// 直视皮板：暗屋子里，灯在皮后，光从孔里、从薄皮里透过来
function platePass(c, ctx, tau, cam) {
  const { scale, P } = ctx, f = flame(tau), lamp = lampAt(tau);
  const pShan = [0, 1, 2].map(i => ramp(tau, T.A3 + 1.0 + 1.1 * i, T.A3 + 1.9 + 1.1 * i, EASE.draw));
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  withCam(c, cam, scale, () => lampGlow(c, lamp.x + f.dx * 0.03, lamp.y + f.dy * 0.03, lamp.r, lamp.k * f.k, { core: lerp(0.07, 0.06, lamp.tight), tight: lamp.tight }));
  // 透过率层：皮按厚薄透一点琥珀色，孔全透
  const g = P.begin(scale);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#ffffff'; g.fillRect(0, 0, P.pw, P.ph);
  withCam(g, cam, scale, () => {
    const hide = addPoly(new Path2D(), HIDE);
    g.fillStyle = '#8a5a2c'; g.fill(hide);
    g.globalCompositeOperation = 'multiply';
    const fa = clamp((cam.z - 3) / 8);
    if (fa > 0) { g.lineCap = 'round'; ['rgba(70,40,15,.55)', 'rgba(120,70,30,.4)', 'rgba(40,22,8,.35)'].forEach((s, i) => { g.strokeStyle = s; g.lineWidth = [0.32, 0.55, 0.22][i]; g.globalAlpha = fa; g.stroke(FIBERS[i]); }); g.globalAlpha = 1; }
    g.fillStyle = '#3a2412'; g.fill(addPoly(new Path2D(), sunDot()));
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.fill(holes()); carveStrokes(g, pShan, 1);
  });
  P.project(c, { lx: 0, ly: 0, m: 1, w: 0, scale });
  // 圆点上缘的一圈亮边：灯在它背后时，薄薄的皮边透光
  const rimK = clamp(1 - Math.abs(lamp.y - LIMB) / 70) * lamp.k;
  withCam(c, cam, scale, () => {
    if (rimK > 0.01) {
      c.save(); c.globalCompositeOperation = 'lighter';
      const rg = c.createRadialGradient(lamp.x, LIMB, 0, lamp.x, LIMB, 60);
      rg.addColorStop(0, rgba(C.lampHot, 0.9 * rimK)); rg.addColorStop(1, rgba(C.lamp, 0));
      c.strokeStyle = rg; c.lineWidth = 0.7; c.beginPath(); c.arc(SUN.c[0], SUN.c[1], SUN.r + 0.2, 0, Math.PI * 2); c.stroke(); c.restore();
    }
    // 刻彡时的刀尖亮点
    for (let i = 0; i < 3; i++) if (pShan[i] > 0 && pShan[i] < 1) {
      const [x, y] = knifeTip(i, pShan[i]); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba(C.lampHot, 0.9); c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.fill(); c.restore();
    }
  });
  // 眩光：火芯在地平线以上才看得见
  const [sx, sy] = toScreen(cam, [lamp.x, lamp.y]), vis = clamp((LIMB - lamp.y) / 10) * (1 - ramp(tau, T.A2 + 0.5, T.A2 + 3.5));
  glare(c, sx, sy, 420 + 80 * Math.sin(tau * 0.7), vis * lamp.k * 0.9, 0.35);
}

function captions(c, tau) {
  const ink = C.bone, X = 150;
  let a = win(tau, T.A2 + 4.4, T.A3 + 0.2, 0.5);
  text(c, tx('A2', 'jing'), X, 860, { size: 52, color: ink, alpha: a, tracking: 0.12 });
  label(c, tx('A2', 'jingSrc'), X, 905, { color: C.boneSoft, alpha: a });
  a = win(tau, T.A3 + 0.6, T.A3 + 4.6, 0.5);
  text(c, tx('A3', 'ge'), X, 860, { size: 40, color: ink, alpha: a, tracking: 0.06 });
  label(c, tx('A3', 'geSrc'), X, 905, { color: C.boneSoft, alpha: a });
  a = win(tau, T.A3 + 4.9, T.A4 + 1.0, 0.5);
  text(c, tx('A3', 'shan'), X, 860, { size: 52, color: ink, alpha: a, tracking: 0.12 });
  label(c, tx('A3', 'shanSrc'), X, 905, { color: C.boneSoft, alpha: a });
  label(c, tx('A3', 'fig'), X, 132, { size: 20, color: C.boneSoft, alpha: win(tau, T.A3 + 5.6, T.A4 + 1.0, 0.5) });
}

// 彡三撇在屏幕上的位置（A3 末镜头不动，所以是常数）
const SLITS = SHAN.map(s => [toScreen(CAM_PLATE, s[0]), toScreen(CAM_PLATE, s[1])]);

export function drawA(c, tau, ctx) {
  const { scale } = ctx;
  if (tau < T.A1 - 0.01) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); return; }   // A0：真黑，和片尾的黑对得上
  const flip = ramp(tau, T.A4 + 0.2, T.A4 + 1.8, EASE.sine);      // 0 = 直视皮板，1 = 看亮子
  const cam = camAt(tau);
  if (flip < 1) {
    if (flip > 0) { const s = ctx.scratch; s.c.setTransform(scale, 0, 0, scale, 0, 0); platePass(s.c, ctx, tau, { ...cam, y: cam.y - flip * 60 }); }
    else platePass(c, ctx, tau, cam);
  }
  if (flip > 0) {
    // 影人从灯那边贴向布：d 从 0.7 到 0，影子由大而虚缩成小而锐，贴上的一刻是梆子（A4+6.6）
    const land = ramp(tau, T.A4 + 1.2, T.A4 + 6.6, EASE.settle), d = 0.7 * (1 - land);
    const appear = ramp(tau, T.A4 + 0.8, T.A4 + 3.0, EASE.sine);
        const M = solve({ x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND });
    const anchors = rodAnchors(M), { m } = optics(1, d, LAMP.s);
    // 三根签：先在彡的位置出现，再滑到影人身上的着力点
    const go = ramp(tau, T.A4 + 1.4, T.A4 + 5.6, EASE.draw), keysR = ['neck', 'handFront', 'handBack'], rods = {};
    keysR.forEach((k, i) => {
      const [top0, foot0] = SLITS[[1, 0, 2][i]], tgt = project(anchors[k], m), foot = ROD_FOOT[k];
      const ext = [lerp(foot0[0], foot[0], go), lerp(foot0[1], foot[1], go)];
      rods[k] = { top: [lerp(top0[0], tgt[0], go), lerp(top0[1], tgt[1], go)], foot: ext, alpha: 1 };
    });
    stage(c, ctx, { d, alpha: appear, rods, k: flip });
    if (flip < 1) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1 - flip; c.drawImage(ctx.scratch.cv, 0, 0); c.restore(); }
    title(c, tau);
  }
  captions(c, tau);
}

function title(c, tau) {
  // 片名在 A5 末尾 1.2 秒退掉，把空台交给下一段（交接画面：只有亮子和武生）
  const out = 1 - ramp(tau, T.end - 1.4, T.end - 0.2, EASE.sine), X = 150;
  if (tau < T.A5 + 0.3 || out <= 0) return;
  text(c, tx('A5', 'title'), X, 470, { size: 104, color: C.ink, tracking: 0.08, alpha: out, p: ramp(tau, T.A5 + 0.3, T.A5 + 2.0, EASE.linear) });
  text(c, tx('A5', 'sub'), X + 4, 548, { size: 42, color: C.inkSoft, tracking: 0.14, alpha: out * ramp(tau, T.A5 + 1.6, T.A5 + 2.8, EASE.sine) });
  label(c, tx('A5', 'meta'), X + 6, 612, { size: 18, color: C.inkSoft, alpha: out * ramp(tau, T.A5 + 2.4, T.A5 + 3.4, EASE.sine) });
}

// 交接：A 的最后一帧是站在亮子上的武生（B0 第一帧照这个画）。check.mjs 比对两边导出的数。
export const handoffA = { out: { kind: 'stage', pose: 'POSE_STAND', lamp: [LAMP.x, LAMP.y], root: [STAND.x, STAND.y, STAND.s] } };
