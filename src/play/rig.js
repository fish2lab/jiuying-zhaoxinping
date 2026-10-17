// 「你来耍签」的影人：三根签的上端带着影人走，签够不到的地方交给重力。
//
// 这一页是实时交互，存帧间状态、按固定步长积分（片子里「画面只由 t 决定」那条只管片子）。
// 坐标都在「影人平面」里：影人贴着布（d = 0）时它和布上的像重合；离布时由调用方按 m 投到布上。
//   脖子签：签头拖到哪，脖子就跟到哪（临界阻尼的弹簧，手感不生硬）；身子绕脖子按阻尼摆倾斜。
//   手签：拖着时两节臂解析 IK，让签头落在指针上；松手后肩、肘、签头三点做 Verlet 链，按阻尼摆垂下。
//   腿和飘带：没有签，按身子的水平加速度做阻尼摆（同 wusheng.js 的 lag 一个思路，这里改成积分）。
import { clamp } from '../engine/time.js';
import { apply } from '../engine/paint.js';
import { STAND, POSE_STAND } from '../art/stage.js';
import { rodAnchors } from '../puppet/wusheng.js';
import { SHENG, solveT } from '../puppet/roles.js';

const TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ang = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const along = (p, a, L) => [p[0] + L * Math.cos(a), p[1] + L * Math.sin(a)];
// 仿射矩阵 [a b c d e f] 的逆，作用在点上
const unapply = (m, p) => { const det = m[0] * m[3] - m[1] * m[2], x = p[0] - m[4], y = p[1] - m[5]; return [(m[3] * x - m[2] * y) / det, (-m[1] * x + m[0] * y) / det]; };

export const SIDES = ['Front', 'Back'];
export const sideOf = key => (key === 'handFront' ? 'Front' : key === 'handBack' ? 'Back' : null);

// 两节臂的静止几何（胸的局部坐标）：肩 S、肘 E、签头 A，从部件表的关节和签的着力点现算，不抄坐标
const REST = Object.fromEntries(SIDES.map(sd => {
  const M0 = solveT(SHENG, { x: 0, y: 0, s: 1, a: { ['hand' + sd]: POSE_STAND['hand' + sd] || 0 } });
  const S = SHENG.parts['arm' + sd + 'U'].pivot, E = SHENG.parts['arm' + sd + 'F'].pivot, A = rodAnchors(M0)['hand' + sd];
  return [sd, { S, L1: dist(S, E), L2: dist(E, A), p1: ang(S, E), p2: ang(E, A) }];
}));

// 两节臂 IK：签头要到胸局部坐标里的 T。两个解（肘朝两边）里挑离当前姿势近的，免得肘来回翻
function ik(R, T, cu, cf) {
  const { S, L1, L2, p1, p2 } = R, a0 = ang(S, T);
  const r = clamp(dist(S, T), Math.abs(L1 - L2) + 1, L1 + L2 - 0.01), Tr = along(S, a0, r);
  const b = Math.acos(clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1));
  let best = null;
  for (const sg of [1, -1]) {
    const f1 = a0 + sg * b, E = along(S, f1, L1), u = wrap(f1 - p1), f = wrap(ang(E, Tr) - p2 - u);
    const cost = Math.abs(wrap(u - cu)) + Math.abs(wrap(f - cf));
    if (!best || cost < best.cost) best = { u, f, cost };
  }
  return best;
}
// 角度 → 肘和签头在胸局部坐标里的位置
const armPts = (R, u, f) => { const E = along(R.S, R.p1 + u, R.L1); return [E, along(E, R.p2 + u + f, R.L2)]; };

const STEP = 1 / 120, G = 5200, DAMP = 0.992;

export class Rig {
  // stand：脚底站位和比例，默认同片子的 STAND
  constructor(stand = STAND) {
    this.s = stand.s; this.t = 0; this.acc = 0;
    const M = solveT(SHENG, { x: stand.x, y: stand.y, s: this.s, a: POSE_STAND });
    this.neck = rodAnchors(M).neck; this.neckT = [...this.neck]; this.neckV = [0, 0]; this.neckA = [0, 0];
    this.rot = 0; this.rotV = 0;
    this.arm = {};
    for (const sd of SIDES) this.arm[sd] = { mode: 'held', u: POSE_STAND['arm' + sd + 'U'], f: POSE_STAND['arm' + sd + 'F'], T: null, P: null, Q: null };
    this.leg = { legFront: { th: POSE_STAND.legFront, v: 0, f: 1.1 }, legBack: { th: POSE_STAND.legBack, v: 0, f: 1.24 } };
    this.rib = 0; this.ribV = 0;
    this.bounds = [700, 260, 1750, 640];
    this.pose = null; this.M = null; this.solve();
  }
  // 签：抓住、签头要去的地方（影人平面）、松手
  grab(key) { const sd = sideOf(key); if (sd) this.arm[sd].mode = 'drag'; }
  aim(key, p) {
    const sd = sideOf(key);
    if (sd) this.arm[sd].T = p;
    else { const [x0, y0, x1, y1] = this.bounds; this.neckT = [clamp(p[0], x0, x1), clamp(p[1], y0, y1)]; }
  }
  release(key) { const sd = sideOf(key); if (sd) { this.arm[sd].mode = 'free'; this.arm[sd].T = null; } }

  // t 只在第一次调用时用来对齐呼吸、飘带的相位；之后按固定步长自己走
  step(dt, t) {
    if (!this.started) { this.started = true; this.t = t; }
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= STEP && n < 24) { this.acc -= STEP; this.t += STEP; this.sub(STEP); n++; }
    if (n === 24) this.acc = 0;
    this.solve();
  }
  chest(t) { return 0.012 * Math.sin(t * 0.9); }
  root(chest) {
    // 根的位置：让脖子签的着力点落在 this.neck 上（身子绕脖子转）
    const n0 = rodAnchors(solveT(SHENG, { x: 0, y: 0, s: this.s, rot: this.rot, a: { chest } })).neck;
    return [this.neck[0] - n0[0], this.neck[1] - n0[1]];
  }
  sub(h) {
    const t = this.t;
    // 脖子：临界阻尼弹簧追签头
    const wN = 26;
    for (let k = 0; k < 2; k++) {
      const a = wN * wN * (this.neckT[k] - this.neck[k]) - 2 * wN * this.neckV[k];
      this.neckV[k] += a * h; this.neck[k] += this.neckV[k] * h; this.neckA[k] = a;
    }
    const ax = this.neckA[0];
    // 身子绕脖子的倾斜：往左加速时脚落在后面（右边）
    { const w = TAU * 0.9, z = 0.35, a = -w * w * this.rot - 2 * z * w * this.rotV + ax / 1400; this.rotV += a * h; this.rot = clamp(this.rot + this.rotV * h, -0.3, 0.3); }
    const chest = this.chest(t), R = this.rot + chest;
    // 腿：平衡位置是「站姿角 − 身子的倾斜」，即始终朝下
    for (const [k, L] of Object.entries(this.leg)) {
      const w = TAU * L.f, z = 0.28, eq = POSE_STAND[k] - R, a = -w * w * (L.th - eq) - 2 * z * w * L.v + ax / 600;
      L.v += a * h; L.th = clamp(L.th + L.v * h, eq - 0.9, eq + 0.9);
    }
    // 飘带：朝后（+x）甩
    { const w = TAU * 1.0, z = 0.3, a = -w * w * this.rib - 2 * z * w * this.ribV - ax / 2200; this.ribV += a * h; this.rib = clamp(this.rib + this.ribV * h, -1, 1.4); }
    // 手：胸的矩阵定了肩的位置
    const [rx, ry] = this.root(chest);
    const Mc = solveT(SHENG, { x: rx, y: ry, s: this.s, rot: this.rot, a: { chest } }).chest, cr = Math.atan2(Mc[1], Mc[0]);
    for (const sd of SIDES) this.armStep(sd, h, Mc, cr);
  }
  armStep(sd, h, Mc, cr) {
    const A = this.arm[sd], R = REST[sd], s = Math.hypot(Mc[0], Mc[1]);
    if (A.mode === 'free') {
      const P0 = apply(Mc, R.S);
      if (!A.P) { A.P = armPts(R, A.u, A.f).map(p => apply(Mc, p)); A.Q = A.P.map(p => [...p]); }
      for (let j = 0; j < 2; j++) {
        const p = A.P[j], q = A.Q[j], vx = (p[0] - q[0]) * DAMP, vy = (p[1] - q[1]) * DAMP;
        A.Q[j] = [...p]; A.P[j] = [p[0] + vx, p[1] + vy + G * h * h];
      }
      const L1 = R.L1 * s, L2 = R.L2 * s;
      for (let it = 0; it < 4; it++) {
        let [E, T] = A.P;
        const d1 = dist(P0, E) || 1; E = [P0[0] + (E[0] - P0[0]) * L1 / d1, P0[1] + (E[1] - P0[1]) * L1 / d1];
        const d2 = dist(E, T) || 1, k = (d2 - L2) / d2 / 2, dx = (T[0] - E[0]) * k, dy = (T[1] - E[1]) * k;
        E = [E[0] + dx, E[1] + dy]; T = [T[0] - dx, T[1] - dy];
        A.P = [E, T];
      }
      const u = wrap(ang(P0, A.P[0]) - cr - R.p1), f = wrap(ang(A.P[0], A.P[1]) - cr - R.p2 - u);
      A.u = u; A.f = f;
      // 用角度回算位置，长度不漂
      A.P = armPts(R, u, f).map(p => apply(Mc, p));
      return;
    }
    if (A.mode === 'drag' && A.T) {
      const { u, f } = ik(R, unapply(Mc, A.T), A.u, A.f), k = 1 - Math.exp(-h * 35);
      A.u += wrap(u - A.u) * k; A.f += wrap(f - A.f) * k;
    }
    // 拿着签（或刚开始站着）：记下位置，松手时 Verlet 接着这一帧的速度走
    const P = armPts(R, A.u, A.f).map(p => apply(Mc, p));
    A.Q = A.P || P.map(p => [...p]); A.P = P;
  }
  solve() {
    const t = this.t, chest = this.chest(t), [x, y] = this.root(chest), a = { ...POSE_STAND, chest, skirt: 0, head: 0 };
    for (const sd of SIDES) { a['arm' + sd + 'U'] = this.arm[sd].u; a['arm' + sd + 'F'] = this.arm[sd].f; }
    for (const k in this.leg) a[k] = this.leg[k].th;
    this.pose = { x, y, s: this.s, rot: this.rot, a };
    this.M = solveT(SHENG, this.pose);
    this.ribbon = this.rib + 0.15 * Math.sin(t * 1.3);
    return this.M;
  }
}
