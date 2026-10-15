// 时间、缓动、确定性噪声。画面只由 t 决定：不读时钟、不用 Math.random，同一个 t 画出来像素一样。

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, u) => a + (b - a) * u;
export const invlerp = (a, b, x) => clamp((x - a) / (b - a));
export const mixPt = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];

// CSS 同款 cubic-bezier。四个数就是一种手感，起点斜率 y1/x1，终点斜率 (1-y2)/(1-x2)。
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = s => ((ax * s + bx) * s + cx) * s, Y = s => ((ay * s + by) * s + cy) * s, dX = s => (3 * ax * s + 2 * bx) * s + cx;
  return u => {
    if (u <= 0) return 0; if (u >= 1) return 1;
    let s = u;
    for (let i = 0; i < 6; i++) { const d = dX(s); if (Math.abs(d) < 1e-6) break; s -= (X(s) - u) / d; }
    s = clamp(s);
    // 牛顿法偶尔越界时用二分兜底
    if (Math.abs(X(s) - u) > 1e-4) { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { s = (lo + hi) / 2; if (X(s) < u) lo = s; else hi = s; } }
    return Y(s);
  };
}

// 动效 token：片子里只用这几条曲线，名字和用途写死，镜头文件引用名字，不手写数字。
export const EASE = {
  linear: u => u,
  enter: bezier(0.16, 1, 0.3, 1),   // 入场：起点斜率 6.25，一下就到，剩下的时间慢慢停
  settle: bezier(0.22, 1, 0.36, 1), // 落定：比 enter 温和
  draw: bezier(0.65, 0, 0.35, 1),   // 一笔画出、镜头推拉：两端斜率为零，起停对称
  lift: bezier(0.55, 0, 0.75, 0.2), // 离开：慢起步
  sine: u => 0.5 - 0.5 * Math.cos(Math.PI * u),
};

// ramp：t 从 a 走到 b 时输出 0→1（带缓动），之前 0，之后 1
export const ramp = (t, a, b, e = EASE.draw) => e(invlerp(a, b, t));
// win：[a, b] 内可见，前后各 f 秒淡入淡出
export const win = (t, a, b, f = 0.4, e = EASE.sine) => Math.min(ramp(t, a, a + f, e), 1 - ramp(t, b - f, b, e));
// keys：关键帧 [[t, v], ...]，v 可以是数或数组；每段可以带自己的缓动 [[t, v, ease]]
export function keys(t, K, e = EASE.draw) {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) {
    if (t < K[i][0]) {
      const [t0, a] = K[i - 1], [t1, b, ei] = K[i], u = (ei || e)((t - t0) / (t1 - t0));
      return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], u)) : lerp(a, b, u);
    }
  }
  return K[K.length - 1][1];
}
// 缩放在对数空间插值：放大 40 倍时，每秒看起来走的「倍数」相同，不会前快后慢。
export const logLerp = (a, b, u) => a * Math.pow(b / a, u);
export function logKeys(t, K, e = EASE.draw) { return Math.exp(keys(t, K.map(([tt, v, ee]) => [tt, Math.log(v), ee]), e)); }

// held：把时间吸附到 fps 网格。线条「沸腾」、一拍二都靠它。
export const held = (t, fps) => Math.floor(t * fps + 1e-6) / fps;

export function hash(k, seed = 0) {
  let a = (Math.imul(k | 0, 0x9e3779b1) + Math.imul((seed * 4096) | 0, 0x85ebca77)) | 0;
  a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d); a ^= a >>> 12; a = Math.imul(a, 0x297a2d39); a ^= a >>> 15;
  return (a >>> 0) / 4294967296;
}
export function rng(seed) {
  let a = (seed * 1000003) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function noise1(x, seed = 1) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i, seed) * 2 - 1, hash(i + 1, seed) * 2 - 1, u);
}
export const fbm1 = (x, seed = 1) => noise1(x, seed) * 0.6 + noise1(x * 2.1, seed + 7) * 0.3 + noise1(x * 4.3, seed + 13) * 0.1;
