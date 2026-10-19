// 光：灯焰、被照透的布、影子的投射。
//
// 皮影的画面是三样东西乘出来的：灯照在布上的亮度 × 影人的透过率（刻空处 1，染色皮按颜色透，厚皮几乎不透）。
// 所以分两层画：先把影人画进「透过率层」（白底上 multiply），再把这一层按几何光学投到布上。
//
// 灯焰有宽度 s，灯到布 D，影人离布 d：影子放大 m = D/(D-d)，半影宽 w = s·d/(D-d)。
// d = 0（贴着布）时 m = 1、w = 0：影子锐利，颜色透得过来。往灯那边拉，影子变大变虚。
import { TAU, clamp, fbm1, noise1 } from './time.js';
import { C, W, H, rgba } from './tokens.js';
import { layer } from './paint.js';

export const optics = (D, d, s) => ({ m: D / (D - d), w: (s * d) / (D - d) });

// 灯焰闪烁：只由 t 算出来。k 是亮度倍数，(dx, dy) 是火苗的晃动（像素）
export function flame(t, seed = 3) {
  return {
    k: 1 + 0.035 * fbm1(t * 5.3, seed) + 0.02 * noise1(t * 17, seed + 2),
    dx: 3.2 * fbm1(t * 2.1, seed + 5), dy: 2.4 * fbm1(t * 2.7, seed + 9),
  };
}

// 直视灯焰（隔着皮或者什么都不隔）：在暗处叠加一团光。r 是光晕半径，k 是亮度
export function lampGlow(c, x, y, r, k = 1, o = {}) {
  const { core = 0.06, warm = C.lamp, hot = C.lampHot, tight = 0 } = o;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  // tight：火芯是一个边缘清楚的圆盘，外面很快暗下去（直视时的「太阳」）；0 是柔和的一团
  const q = (a, b) => a + (b - a) * tight;
  g.addColorStop(0, rgba(hot, clamp(k)));
  g.addColorStop(core, rgba(hot, clamp(q(0.9, 1) * k)));
  g.addColorStop(Math.min(0.99, core * q(3.6, 1.25)), rgba(warm, clamp(q(0.55, 0.62) * k)));
  g.addColorStop(q(0.55, 0.3), rgba(C.lampDeep, clamp(q(0.18, 0.09) * k)));
  g.addColorStop(1, rgba(C.lampDeep, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}

// 星芒：只在直视灯光、光刚冒出边缘时用，模仿镜头里的眩光。
export function glare(c, x, y, len, k, rot = 0.3) {
  if (k <= 0.01) return;
  c.save(); c.globalCompositeOperation = 'lighter'; c.translate(x, y); c.rotate(rot);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, L = len * (i % 2 ? 0.55 : 1);
    const g = c.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
    g.addColorStop(0, rgba(C.lampHot, 0.55 * k)); g.addColorStop(1, rgba(C.lamp, 0));
    c.strokeStyle = g; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L, Math.sin(a) * L); c.stroke();
  }
  const h = c.createLinearGradient(-len * 1.6, 0, len * 1.6, 0);
  h.addColorStop(0, rgba(C.lamp, 0)); h.addColorStop(0.5, rgba(C.lampHot, 0.35 * k)); h.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = h; c.rotate(-rot); c.fillRect(-len * 1.6, -2, len * 3.2, 4);
  c.restore();
}

// 布的织纹：载入时生成一次的平铺图案（固定种子），之后只当贴图用。
let weave = null;
function weavePattern(c) {
  if (!weave) {
    const { cv, c: g } = layer(64, 64);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 4) {
      g.fillStyle = `rgba(90,70,40,${0.05 + 0.03 * ((i * 7) % 3)})`; g.fillRect(0, i, 64, 1.3);
      g.fillStyle = `rgba(90,70,40,${0.04 + 0.03 * ((i * 5) % 3)})`; g.fillRect(i, 0, 1.2, 64);
    }
    weave = cv;
  }
  return c.createPattern(weave, 'repeat');
}

// 被灯照透的亮子：亮度从灯的投影点向四周衰减。rect 是布在屏幕上的位置；k 整体亮度（0 是灯灭）
export function cloth(c, lx, ly, k = 1, rect = [0, 0, W, H], o = {}) {
  const { spread = 1, weaveAlpha = 0.3 } = o;
  const [x, y, w, h] = rect, R = Math.hypot(w, h) * 0.62 * spread;
  // 透明度都乘上外面的 globalAlpha（A2 屏退成布是整台淡入，原来这里直接改写，布一帧就全亮了）
  const a0 = c.globalAlpha;
  c.save();
  c.fillStyle = C.night; c.fillRect(x, y, w, h);
  c.globalAlpha = a0 * clamp(k);
  const g = c.createRadialGradient(lx, ly, 0, lx, ly, R);
  g.addColorStop(0, '#fbf0d6'); g.addColorStop(0.18, C.cloth); g.addColorStop(0.55, C.clothMid); g.addColorStop(1, C.clothEdge);
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.globalAlpha = a0 * clamp(k) * weaveAlpha; c.globalCompositeOperation = 'multiply'; c.fillStyle = weavePattern(c); c.fillRect(x, y, w, h);
  c.restore();
}

// 投影器：持有两张和输出等大的离屏层。trans 是透过率层（白 = 全透），acc 用来平均半影采样。
// 用法：const t = P.begin(); 在 t 上画影人（multiply 叠颜色）; P.project(c, { lx, ly, m, w })
export class Projector {
  constructor(pw = W, ph = H) { this.pw = pw; this.ph = ph; this.T = layer(pw, ph); this.A = layer(pw, ph); }
  begin(scale = 1) {
    const g = this.T.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.fillRect(0, 0, this.pw, this.ph); g.setTransform(scale, 0, 0, scale, 0, 0);
    return g;
  }
  // lx, ly：灯在布上的投影点（逻辑像素）；m：放大倍数；w：半影宽（逻辑像素）；scale：输出缩放
  project(c, { lx, ly, m = 1, w = 0, scale = 1, samples = 14, alpha = 1 }) {
    const src = this.T.cv, n = w * scale < 0.75 ? 1 : samples;
    const A = this.A.c; A.setTransform(1, 0, 0, 1, 0, 0); A.globalCompositeOperation = 'source-over'; A.globalAlpha = 1;
    A.fillStyle = '#000'; A.fillRect(0, 0, this.pw, this.ph); A.globalCompositeOperation = 'lighter'; A.globalAlpha = 1 / n;
    const Lx = lx * scale, Ly = ly * scale;
    for (let i = 0; i < n; i++) {
      // 灯焰圆盘上的金角采样点
      const r = n === 1 ? 0 : (w * scale / 2) * Math.sqrt((i + 0.5) / n), a = i * 2.39996;
      const ox = r * Math.cos(a), oy = r * Math.sin(a);
      A.setTransform(m, 0, 0, m, Lx * (1 - m) + ox, Ly * (1 - m) + oy);
      A.drawImage(src, 0, 0);
    }
    // 8 位通道的舍入：n 次各加 round(255/n)，全透的地方只到 252 上下，整幅会被乘暗一两个百分点。差的那几级补回来
    const lost = 255 - n * Math.round(255 / n);
    if (lost > 0) { A.setTransform(1, 0, 0, 1, 0, 0); A.globalAlpha = 1; A.fillStyle = `rgb(${lost},${lost},${lost})`; A.fillRect(0, 0, this.pw, this.ph); }
    const a0 = c.globalAlpha;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a0 * alpha;
    c.drawImage(this.A.cv, 0, 0); c.restore();
  }
}
