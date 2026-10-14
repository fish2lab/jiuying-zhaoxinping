// 刻字皮板：一张刮薄的驴皮上刻篆书「景」，再补刻「彡」成「影」。
//
// 《说文》：「景，光也。」晋代葛洪《字苑》给「景」加了「彡」，才有「影」字（见《颜氏家训·书证》，《康熙字典》彡部引）。
// 《说文》释「彡」为「毛饰画文」，也就是画上去的纹饰。所以这块板的刻法是：日是一个透光的圆孔（光），
// 京和彡是刻出来的槽（纹）。光从孔里穿过来，就是「影」字本身。
//
// 坐标：皮板空间，原点在板心，y 向下。篆形参照小篆的结构自己画，笔画等宽、圆头（玉箸篆的写法）。
import { TAU, hash, rng, lerp } from '../engine/time.js';
import { strokeOutline, spline, circle, partial, addPoly } from '../engine/paint.js';

// 日：圆孔中间留一颗圆点（☉），用四根细筋连着，否则刻下来就掉了
export const SUN = { c: [-70, -300], R: 150, r: 64, bridge: 9 };
// 京与彡：每一笔是一条中线 + 宽度
const W0 = 30;
export const JING = [
  [[-70, -118], [-70, -82]],                                // 亠的点
  [[-250, -56], [110, -56]],                                // 亠的横
  [[-170, 22], [-170, 140]], [[-140, -6], [0, -6]], [[30, 22], [30, 140]], [[-140, 170], [0, 170]],   // 口：四笔分开，角上留连筋
  [[-70, 196], [-70, 420], [-96, 452]],                     // 小的竖钩
  [[-170, 262], [-214, 392]], [[30, 262], [74, 392]],       // 小的两点
];
export const SHAN = [                                      // 彡：三撇，从上往下刻
  [[338, -170], [214, -36]],
  [[362, 20], [238, 154]],
  [[386, 210], [262, 344]],
];

const outline = (pts, w = W0) => strokeOutline(spline(pts, 4, false), u => w * (0.86 + 0.14 * Math.sin(Math.PI * u)));

// 皮板外形：不规整的一张皮，边缘有刮刀留下的起伏
export const HIDE = (() => {
  const R = rng(77), pts = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU, wob = 1 + 0.05 * Math.sin(a * 3 + 1) + 0.035 * (R() - 0.5);
    pts.push([70 + 520 * Math.cos(a) * wob, 40 + 640 * Math.sin(a) * wob]);
  }
  return spline(pts, 8, true);
})();

// 孔：返回本帧的孔路径（彡按刻的进度 pShan[i] 出现）
export function holes(pShan = [1, 1, 1], pJing = 1) {
  const P = new Path2D(), { c, R, r, bridge } = SUN;
  // 圆孔切成四瓣，瓣与瓣之间是连筋
  for (let q = 0; q < 4; q++) {
    const a0 = q * TAU / 4 + Math.PI / 4, a1 = a0 + TAU / 4, dO = bridge / R, dI = bridge / r, pts = [];
    for (let i = 0; i <= 24; i++) { const a = lerp(a0 + dO, a1 - dO, i / 24); pts.push([c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)]); }
    for (let i = 24; i >= 0; i--) { const a = lerp(a0 + dI * 1.6, a1 - dI * 1.6, i / 24); pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    addPoly(P, pts);
  }
  return P;
}
// 刻槽：圆头等宽的笔画（玉箸篆），用 round cap 的描边画进透过率层
export function carveStrokes(g, pShan = [1, 1, 1], pJing = 1, color = '#fff') {
  g.save(); g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (pts, w) => { const q = spline(pts, 4, false); g.lineWidth = w; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
  if (pJing > 0) for (const s of JING) line(partial(spline(s, 4, false), pJing), W0);
  SHAN.forEach((s, i) => { if (pShan[i] > 0.02) line(partial(spline(s, 4, false), pShan[i]), 34); });
  g.restore();
}

// 刀尖此刻的位置（刻彡时画一个小亮点）
export function knifeTip(i, p) { const q = partial(spline(SHAN[i], 4, false), p); return q[q.length - 1]; }

// 微距下的皮纤维：只铺在日的周围，镜头推到 20 倍以上时才看得见。载入时生成一次。
export const FIBERS = (() => {
  const P = [new Path2D(), new Path2D(), new Path2D()], R = rng(91), { c } = SUN;
  for (let i = 0; i < 2400; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * 230, x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d;
    const ang = 0.6 + (R() - 0.5) * 0.9 + 0.4 * Math.sin(y * 0.03), L = 1.5 + R() * 7, bend = (R() - 0.5) * 2;
    const k = i % 3, p = P[k];
    p.moveTo(x, y); p.quadraticCurveTo(x + Math.cos(ang) * L / 2 + bend, y + Math.sin(ang) * L / 2 - bend, x + Math.cos(ang) * L, y + Math.sin(ang) * L);
  }
  return P;
})();
export const sunDot = () => circle(SUN.c[0], SUN.c[1], SUN.r, 120);
