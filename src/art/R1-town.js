// R1 双龙城和城外雪原的布局表（只有数据，画法在 R1-iso.js）。
// 尺寸照真实的写：先用米，再乘 M 换成世界单位。一米 = 31 单位——亮子 2 米宽正好 62，戏台（R1-stage.js）
// 就按这把尺子搭，城跟着它放大，台子不再单独放大。
// 依据：简装戏台 3 米见方、高 2 米、屋脊状（《人民日报》2023）；东北平房檐高 3 米上下、进深 6–8 米、三间 10–12 米，
// 院墙（土墙或板障子）1.6–1.8 米；人 1.7 米；土城墙底宽 8 米、顶宽 4.4 米、高 5 米，垛墙 1.5 米；钻天杨 15–20 米。
// 两条河离城的远近是示意，不按比例（真实的通肯河、呼兰河离县城十几公里）。
//
// 世界坐标沿用 src/engine/space.js：y 朝上，地面 y=0；+x 东、+z 南，十字街口在原点。
// 载入时用固定种子生成一次，之后每帧只投影、排序、画，不缓存像素。
import { clamp, lerp, hash, rng, TAU } from '../engine/time.js';
import { BOOTH } from './R1-stage.js';

export const M = 31;
const S = v => v * M;

// ---------- 尺寸（米）----------
// R：城墙中线离街口；main：十字街宽；lane：胡同宽；ring：顺城街宽；sq：街口空场的半宽；shop：沿街铺面一进的深
export const TOWN = { R: 180, base: 8, top: 4.4, wallH: 5, par: 1.5, main: 14, lane: 6, ring: 8, sq: 17, shop: 10 };
export const GATE = { w: 16, d: 13, h: 6.2 };                     // 城台（门洞上头起门楼）
const INNER = TOWN.R - TOWN.base / 2 - TOWN.ring;                  // 168：住家院子到这里为止
const HALF0 = TOWN.main / 2 + TOWN.shop;                           // 17：铺面后头才是院子

// ---------- 河（米）：通肯河在城西由北往南，在城西南汇进由西往东的呼兰河 ----------
const RIVERS_M = [
  { name: '通肯河', w: 42, pts: [[-560, -1800], [-500, -1200], [-610, -720], [-520, -260], [-625, 150], [-560, 470], [-600, 705]] },
  { name: '呼兰河', w: 90, pts: [[-2000, 880], [-1300, 770], [-600, 705], [-100, 790], [420, 700], [1000, 780], [2000, 700]] },
];
export const RIVERS = RIVERS_M.map(r => ({ name: r.name, w: S(r.w), pts: r.pts.map(([x, z]) => [S(x), S(z)]) }));

export const distSeg = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(px - a[0] - u * dx, pz - a[1] - u * dz);
};
const nearRiver = (x, z, m) => RIVERS.some(r => r.pts.some((p, i) => i && distSeg(x, z, r.pts[i - 1], p) < r.w / 2 + m));

// ---------- 城外的路（米）：四门各出一条，南路过呼兰河、西路过通肯河 ----------
const ROADS_M = [
  [[[0, 190], [25, 420], [10, 705], [40, 1100], [80, 2100]], 8],
  [[[0, -190], [-20, -700], [30, -1300], [0, -2100]], 8],
  [[[190, 0], [700, 20], [1300, -30], [2100, 30]], 8],
  [[[-190, 0], [-580, -15], [-1200, 40], [-2100, -20]], 8],
];
// 村屯（米）：中心、几排、一排几户
const VILLAGES_M = [
  { x: -340, z: 390, rows: 1, n: 4 }, { x: -330, z: -470, rows: 2, n: 4 }, { x: 430, z: -420, rows: 1, n: 5 },
  { x: 520, z: 330, rows: 2, n: 3 }, { x: 960, z: -80, rows: 2, n: 4 }, { x: -980, z: -360, rows: 2, n: 3 },
  { x: 280, z: 1080, rows: 2, n: 4 }, { x: -1020, z: 1120, rows: 1, n: 5 }, { x: 140, z: -1020, rows: 2, n: 4 },
  { x: -1150, z: 300, rows: 1, n: 4 }, { x: 1250, z: 520, rows: 2, n: 3 },
];
// 城外成片的林子（米）：中心、东西半径 rx、南北半径 rz、松树占几成。城四角外各一片，远处再撒几片
const FORESTS_M = [
  { x: 360, z: -300, rx: 95, rz: 60, pine: 0.8 }, { x: -320, z: -250, rx: 70, rz: 85, pine: 0.7 },
  { x: -300, z: 250, rx: 80, rz: 55, pine: 0.75 }, { x: 330, z: 230, rx: 90, rz: 55, pine: 0.8 },
  { x: 720, z: -700, rx: 150, rz: 90, pine: 0.85 }, { x: -760, z: -820, rx: 130, rz: 110, pine: 0.8 },
  { x: 760, z: 360, rx: 110, rz: 70, pine: 0.7 }, { x: -820, z: 520, rx: 120, rz: 80, pine: 0.75 },
  { x: 300, z: -800, rx: 90, rz: 70, pine: 0.8 }, { x: -280, z: 980, rx: 120, rz: 60, pine: 0.7 },
  { x: -160, z: 540, rx: 75, rz: 60, pine: 0.75 }, { x: 210, z: 500, rx: 70, rz: 55, pine: 0.8 },
];
// 村屯连到大路上的小路
const SPURS_M = [[[-340, 405], [25, 420]], [[-330, -455], [-20, -470]], [[430, -405], [600, 18]], [[520, 345], [600, 18]], [[960, -65], [960, 6]],
  [[-980, -345], [-980, 10]], [[280, 1095], [40, 1100]], [[-1150, 315], [-1150, 37]], [[140, -1005], [20, -1000]], [[1250, 535], [1250, -26]]];

// 戏台：台口在街口以北 6 米（BOOTH.z），台在空场北半边，观众坐在台口往南 3–8 米
export const STAGE_Z = BOOTH.z / M;

// ---------- 观众：从四面街巷走进空场，在台前坐上自己带的小马扎 ----------
// 座位：台口往南 3 米起六排，排距 0.9 米、座距 0.62 米，越往后越宽；两边、后头站着几个孩子。
// 每人一条路：街上的起点 → 街口 → （北街来的绕到台子侧面）→ 座位。end 是坐下的段内秒，walk 是走路的秒数。
// R1d 12–23.5 秒：天黑、灯亮（14.4–15.8）之后人陆续进场，21.6 秒前全坐定；尾声 Z1 把这段倒着放。
export const PEOPLE = (() => {
  const R = rng(77), out = [], seats = [];
  for (let r = 0; r < 6; r++) {
    const n = 9 + r, z = STAGE_Z + 3.0 + r * 0.9;
    for (let k = 0; k < n; k++) { if (R() < 0.06) continue; seats.push({ x: (k - (n - 1) / 2) * 0.64 + (r % 2 ? 0.2 : 0) + 0.24 * (R() - 0.5), z: z + 0.26 * (R() - 0.5), seat: 1, kid: R() < 0.14 }); }
  }
  for (const [x, z] of [[-4.2, STAGE_Z + 8.9], [-3.3, STAGE_Z + 9.2], [2.6, STAGE_Z + 9.0], [3.8, STAGE_Z + 8.8], [-5.6, STAGE_Z + 4.5], [5.5, STAGE_Z + 5.2], [4.7, STAGE_Z + 3.4]])
    seats.push({ x, z, seat: 0, kid: R() < 0.5 });
  const SQ = TOWN.sq;
  seats.forEach((s, i) => {
    // 从哪条街来：离哪个街口近就多半走哪条
    const pick = R(), side = pick < 0.3 ? 'S' : pick < 0.55 ? (s.x < 0 ? 'W' : 'E') : pick < 0.8 ? (s.x < 0 ? 'E' : 'W') : 'N';
    const out0 = 6 + 26 * R(), lat = (R() - 0.5) * 9, lat2 = (R() - 0.5) * 5;
    let path;
    if (side === 'S') path = [[lat, SQ + out0], [lat2, SQ - 2]];
    else if (side === 'N') { const sg = s.x < 0 ? -1 : 1; path = [[lat, -SQ - out0], [lat2, -SQ + 2], [sg * (5 + 1.5 * R()), STAGE_Z - 2]]; }
    else { const sg = side === 'E' ? 1 : -1; path = [[sg * (SQ + out0), lat], [sg * (SQ - 2), lat2 * 0.6 + 1]]; }
    path.push([s.x, s.z]);
    const len = path.reduce((a, p, k) => (k ? a + Math.hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1]) : 0), 0);
    // 灯亮（14.4–15.8 秒）以后才动身，20.8 秒前全到；尾声 Z1 倒放到 14.4 秒时场上一个人都不剩
    const walk = clamp(len / (4.5 + 2 * R()), 2.4, 5.2), end = 14.8 + (20.8 - 14.8 - walk) * R() + walk;
    out.push({ path: path.map(([x, z]) => [S(x), S(z)]), len: S(len), end, walk, seat: s.seat, kid: s.kid, ph: TAU * R() });
  });
  return out;
})();

// 搭台的三个人：[站的 x, z, 走到台后的 x, z]（世界单位）
export const WORKERS = [[BOOTH.x - 80, BOOTH.z + 40, BOOTH.x - 70, BOOTH.z - 140], [BOOTH.x + 75, BOOTH.z + 30, BOOTH.x + 60, BOOTH.z - 130], [BOOTH.x + 80, BOOTH.z - 60, BOOTH.x + 40, BOOTH.z - 150]];
// 白天街上的几个行人：[起点 x, z, 终点 x, z]（米），R1b–R1c 慢慢走，天黑前散掉
export const WALKERS = [[-3, 150, -3, 120], [4, 95, 4, 128], [-4, 60, -4, 38], [3, 30, 2, 55], [-30, -4, -55, -4], [60, 3, 34, 3], [-4, 172, -3, 140], [130, 3, 100, 3]].map(p => p.map(S));

// ---------- 生成 ----------
let WORLD = null;
export function world() {
  if (WORLD) return WORLD;
  const R = rng(1906);
  const blds = [], walls = [], posts = [], piles = [], stacks = [], trees = [], ground = { road: [], yard: [], lines: [] };
  const box = (x0, x1, z0, z1, y0, y1) => [[S(x0), S(y0), S(z0)], [S(x1), S(y1), S(z1)]];
  // 一栋房：footprint（米）、檐高 h、举高 r、屋脊沿 ax（'x' 东西 / 'z' 南北）、门窗朝 front（'S' 'N' 'E' 'W'）
  const bld = (X0, X1, Z0, Z1, o) => {
    const b = { x0: S(X0), x1: S(X1), z0: S(Z0), z1: S(Z1), h: S(o.h), r: S(o.r), ax: o.ax, front: o.front, kind: o.kind, on: R() < (o.onP ?? 0.75), lit: 14.0 + 4.8 * R(), chim: null, sign: o.kind === 'shop' };
    const L = o.ax === 'x' ? X1 - X0 : Z1 - Z0;
    // 开间：三间（10–12 米）中间一间开门、两边开大窗；铺面门脸窄的两间
    const bays = o.kind === 'shop' ? Math.max(2, Math.round(L / 3.6)) : o.kind === 'side' ? 2 : L > 12.2 ? 4 : 3;
    const door = o.kind === 'side' ? 0 : Math.floor(bays / 2) - (bays % 2 ? 0 : R() < 0.5 ? 1 : 0);
    b.bays = Array.from({ length: bays }, (_, i) => ({ u: (i + 0.5) / bays, door: i === door, w: S(i === door ? 1.0 : Math.min(1.7, (L / bays) * 0.55)) }));
    if (o.chim) b.chim = { side: o.chim, w: S(0.9), hgt: S(o.h + o.r + 0.8) };
    blds.push(b); return b;
  };
  // 院墙：从 (ax, az) 到 (bx, bz)（米），只沿 x 或 z
  const wall = (ax, az, bx, bz, fence) => {
    const t = fence ? 0.14 : 0.45, h = fence ? 1.8 : 1.6;
    const bx0 = Math.min(ax, bx), bx1 = Math.max(ax, bx), bz0 = Math.min(az, bz), bz1 = Math.max(az, bz);
    if (bx1 - bx0 < 0.3 && bz1 - bz0 < 0.3) return;
    const along = bx1 - bx0 > bz1 - bz0 ? 'x' : 'z';
    walls.push({ box: along === 'x' ? box(bx0, bx1, bz0 - t / 2, bz0 + t / 2, 0, h) : box(bx0 - t / 2, bx0 + t / 2, bz0, bz1, 0, h), fence, along });
  };
  const okTree = (x, z) => !nearRiver(x, z, 10);
  // 一户院子（米）：北边 Z0，南边 Z1 临胡同、开院门。正房坐北朝南，三间，烟囱立在山墙外（跨海烟囱）
  const lot = (X0, X1, Z0, Z1, o = {}) => {
    const W = X1 - X0, D = Z1 - Z0;
    const L = clamp(W - 2.4 - 2.2 * R(), 9, 13.2), d = 6.2 + 1.4 * R(), back = 2.8 + 2.4 * R();
    const hx0 = X0 + (W - L) / 2 + (R() - 0.5) * 1.0;
    const cs = R() < 0.82 ? (R() < 0.6 ? 'W' : 'E') : null;
    bld(hx0, hx0 + L, Z0 + back, Z0 + back + d, { h: 2.8 + 0.4 * R(), r: 1.5 + 0.5 * R(), ax: 'x', front: 'S', kind: 'home', chim: cs, onP: o.onP });
    const yard0 = Z0 + back + d;                                     // 前院从正房南墙起
    let sideX = null;
    if (R() < 0.38 && Z1 - yard0 > 12) {                             // 厢房：东或西，门朝院里
      const west = R() < 0.5, sl = 6.5 + 2.5 * R(), sd = 4.4, sz0 = yard0 + 1.8 + R();
      const sx0 = west ? X0 + 0.8 : X1 - 0.8 - sd;
      bld(sx0, sx0 + sd, sz0, sz0 + sl, { h: 2.5, r: 1.2, ax: 'z', front: west ? 'E' : 'W', kind: 'side', onP: 0.5 });
      sideX = west ? 'W' : 'E';
    }
    const fence = R() < 0.5;
    wall(X0, Z0, X1, Z0, fence); wall(X1, Z0, X1, Z1, fence);
    if (o.west) wall(X0, Z0, X0, Z1, fence);
    const gw = 2.6, gx = X0 + W / 2 + (R() - 0.5) * 4;
    wall(X0, Z1, gx - gw / 2, Z1, fence); wall(gx + gw / 2, Z1, X1, Z1, fence);
    for (const px of [gx - gw / 2, gx + gw / 2]) posts.push({ box: box(px - 0.18, px + 0.18, Z1 - 0.18, Z1 + 0.18, 0, 2.3) });
    // 柴火垛：沿东墙或西墙码一长条
    if (R() < 0.6) { const onW = sideX ? sideX === 'E' : R() < 0.5, l = 3 + 2 * R(), pz = lerp(yard0 + 1.5, Z1 - l - 1.5, R()); const x0 = onW ? X0 + 0.5 : X1 - 1.8; piles.push({ box: box(x0, x0 + 1.3, pz, pz + l, 0, 1.5 + 0.4 * R()) }); }
    if (R() < 0.22) stacks.push({ x: S(X0 + W * (0.25 + 0.5 * R())), z: S(Z0 + back * 0.5), s: 0.75 + 0.2 * R() });   // 后院的草垛
    // 院里的树：后院一两棵榆树、杨树，不挡街
    if (R() < 0.45) { const n = 1 + (R() < 0.3); for (let k = 0; k < n; k++) { const x = X0 + 1.5 + (W - 3) * R(), z = Z0 + 1 + (back - 1.5) * R(); trees.push({ x: S(x), z: S(z), h: S(9 + 5 * R()), k: R() < 0.5 ? 'elm' : 'poplar' }); } }
  };

  // ---- 城里：十字街、空场、顺城街、胡同 ----
  const { R: TR, main, lane, ring, sq, shop } = TOWN;
  const rect = (x0, x1, z0, z1) => [[S(x0), S(z0)], [S(x1), S(z0)], [S(x1), S(z1)], [S(x0), S(z1)]];
  const RI = TR - TOWN.base / 2;                                    // 176：城墙内脚
  ground.road.push(rect(-main / 2, main / 2, -TR - 8, TR + 8), rect(-TR - 8, TR + 8, -main / 2, main / 2), rect(-sq, sq, -sq, sq));
  ground.road.push(rect(-RI, RI, -RI, -RI + ring), rect(-RI, RI, RI - ring, RI), rect(-RI, -RI + ring, -RI, RI), rect(RI - ring, RI, -RI, RI));
  // 院子排：北半边从 -17 往北，每排南边一条胡同；南半边从 17 往南，每排南边一条胡同（最后一排临顺城街）
  const rowsN = [], rowsS = [], nR = 4;
  { const D = (INNER - HALF0) / nR - lane; let z = -HALF0; for (let i = 0; i < nR; i++) { rowsN.push([z - lane - D, z - lane, [z - lane, z]]); z -= lane + D; } }
  { const D = (INNER - HALF0 - (nR - 1) * lane) / nR; let z = HALF0; for (let i = 0; i < nR; i++) { rowsS.push([z, z + D, i < nR - 1 ? [z + D, z + D + lane] : null]); z += D + lane; } }
  const lanesZ = [...rowsN.map(r => r[2]), ...rowsS.map(r => r[2]).filter(Boolean)];
  // 南北向胡同把每排切成三块，一块三户
  const BW = (INNER - HALF0 - 2 * lane) / 3, blocksX = [];
  for (let k = 0; k < 3; k++) { const a = HALF0 + k * (BW + lane); blocksX.push([a, a + BW]); }
  const lanesX = [[HALF0 + BW, HALF0 + BW + lane], [HALF0 + 2 * BW + lane, HALF0 + 2 * BW + 2 * lane]];
  const m2 = main / 2;
  for (const [z0, z1] of lanesZ) ground.road.push(rect(-INNER, -m2, z0, z1), rect(m2, INNER, z0, z1));
  for (const [x0, x1] of lanesX) for (const sg of [-1, 1]) ground.road.push(sg < 0 ? rect(-x1, -x0, -INNER, -m2) : rect(x0, x1, -INNER, -m2), sg < 0 ? rect(-x1, -x0, m2, INNER) : rect(x0, x1, m2, INNER));
  for (const [z0, z1] of [...rowsN, ...rowsS].map(r => [r[0], r[1]])) for (const sg of [-1, 1]) for (const [a, b] of blocksX) {
    const x0 = sg < 0 ? -b : a, x1 = sg < 0 ? -a : b, w = (x1 - x0) / 3;
    for (let k = 0; k < 3; k++) lot(x0 + k * w, x0 + (k + 1) * w, z0, z1, { west: k === 0 });
  }
  // 沿十字街的铺面：门脸朝街，屋脊顺着街；挨着空场的头一间转过来朝空场。胡同口留空
  const gapsZ = lanesZ.map(([a, b]) => [a - 0.5, b + 0.5]), gapsX = lanesX.flatMap(([a, b]) => [[a - 0.5, b + 0.5], [-b - 0.5, -a + 0.5]]);
  const run = (from, to, gaps, place) => {                         // from → to 沿街排一串铺面，碰到胡同口跳过去
    const dir = Math.sign(to - from); let s = from, first = true;
    while ((to - s) * dir > 6) {
      const len = first ? 8.5 : 7 + 6 * R(), e = s + dir * len, lo = Math.min(s, e), hi = Math.max(s, e);
      const g = gaps.find(([a, b]) => hi > a && lo < b);
      if (g) { s = dir > 0 ? g[1] : g[0]; continue; }
      if ((to - e) * dir < 0) break;
      place(lo, hi, first); first = false; s = e + dir * 0.5;
    }
  };
  const shopH = () => ({ h: 3.3 + 0.5 * R(), r: 1.6 + 0.4 * R(), kind: 'shop', onP: 0.85 });
  for (const sg of [-1, 1]) {
    // 南北大街两侧（x 在 ±[7.5, 16]），从空场往南、往北
    for (const zs of [-1, 1]) run(zs * sq, zs * (INNER - 1), gapsZ, (lo, hi, first) => {
      const x0 = sg < 0 ? -m2 - 8.5 : m2 + 0.5, x1 = x0 + 8;
      if (first) bld(sg < 0 ? -HALF0 + 0.3 : m2 + 0.5, sg < 0 ? -m2 - 0.5 : HALF0 - 0.3, lo, hi, { ...shopH(), ax: 'x', front: zs < 0 ? 'S' : 'N' });
      else bld(x0, x1, lo, hi, { ...shopH(), ax: 'z', front: sg < 0 ? 'E' : 'W' });
    });
    // 东西大街两侧（z 在 ±[7.5, 16]），从空场往东、往西
    for (const xs of [-1, 1]) run(xs * sq, xs * (INNER - 1), gapsX, (lo, hi, first) => {
      const z0 = sg < 0 ? -m2 - 8.5 : m2 + 0.5, z1 = z0 + 8;
      if (first) bld(lo, hi, sg < 0 ? -HALF0 + 0.3 : m2 + 0.5, sg < 0 ? -m2 - 0.5 : HALF0 - 0.3, { ...shopH(), ax: 'z', front: xs < 0 ? 'E' : 'W' });
      else bld(lo, hi, z0, z1, { ...shopH(), ax: 'x', front: sg < 0 ? 'S' : 'N' });
    });
  }
  // 顺城街边、城墙根下零星几棵树
  for (let k = 0; k < 26; k++) { const a = R() * 4, t = (R() - 0.5) * 2 * (RI - 12), side = Math.floor(a); const d = RI - ring / 2 + (R() - 0.5) * 3; const [x, z] = side === 0 ? [t, -d] : side === 1 ? [d, t] : side === 2 ? [t, d] : [-d, t]; if (Math.abs(t) > 20) trees.push({ x: S(x), z: S(z), h: S(10 + 6 * R()), k: R() < 0.6 ? 'poplar' : 'elm' }); }

  // ---- 城墙：四面，每面在城门两边各切成几段；四角的角台；四门的城台和门楼 ----
  const segs = [], corners = [], gates = [];
  const half = GATE.w / 2, cornerW = 6;
  for (const side of ['N', 'E', 'S', 'W']) {
    for (const [a, b] of [[-TR + cornerW, -half], [half, TR - cornerW]]) {
      const n = Math.max(1, Math.round((b - a) / 16));
      for (let k = 0; k < n; k++) segs.push({ side, t0: S(a + (b - a) * k / n), t1: S(a + (b - a) * (k + 1) / n) });
    }
    gates.push({ side });
  }
  for (const [x, z] of [[-TR, -TR], [TR, -TR], [TR, TR], [-TR, TR]]) corners.push({ x: S(x), z: S(z) });
  // 护城河：墙外 10 米起一道 10 米宽的冰沟，门前让路过去（路画在上面，像一座桥）
  const ma = TR + 14, mb = TR + 24;
  const moat = [rect(-mb, mb, -mb, -ma), rect(-mb, mb, ma, mb), rect(-mb, -ma, -ma, ma), rect(ma, mb, -ma, ma)];

  // ---- 城外：路、村屯、林带、田埂 ----
  const roads = ROADS_M.map(([pts, w]) => ({ pts: pts.map(([x, z]) => [S(x), S(z)]), w: S(w) }));
  for (const [a, b] of SPURS_M) roads.push({ pts: [a, b].map(([x, z]) => [S(x), S(z)]), w: S(5) });
  const inTown = (x, z, m = 0) => Math.abs(x) < S(TR + 30 + m) && Math.abs(z) < S(TR + 30 + m);
  const villageBoxes = [];
  for (const v of VILLAGES_M) {
    const lw = 20, ld = 30, W = v.n * lw, D = v.rows * ld + (v.rows - 1) * lane;
    const x0 = v.x - W / 2, z0 = v.z - D / 2;
    for (let r = 0; r < v.rows; r++) {
      const zz = z0 + r * (ld + lane);
      for (let k = 0; k < v.n; k++) lot(x0 + k * lw, x0 + (k + 1) * lw, zz, zz + ld, { west: k === 0, onP: 0.6 });
      ground.road.push(rect(x0 - 4, x0 + W + 4, zz + ld, zz + ld + lane));
    }
    // 场院：村东头一块压实的雪地，几座圆垛
    const yx = x0 + W + 8, yz = z0 + 2, yw = 26, yd = Math.min(28, D);
    ground.yard.push(rect(yx, yx + yw, yz, yz + yd));
    for (let k = 0; k < 4; k++) stacks.push({ x: S(yx + 5 + (yw - 10) * R()), z: S(yz + 5 + (yd - 10) * R()), s: 0.9 + 0.25 * R() });
    // 林带：北边、西边各一行杨树
    for (let x = x0 - 12; x < yx + yw + 8; x += 7 + 2 * R()) if (R() > 0.1) trees.push({ x: S(x), z: S(z0 - 10 + 1.5 * (R() - 0.5)), h: S(15 + 5 * R()), k: 'poplar' });
    for (let z = z0 - 6; z < z0 + D + 6; z += 7 + 2 * R()) if (R() > 0.12) trees.push({ x: S(x0 - 14 + 1.5 * (R() - 0.5)), z: S(z), h: S(14 + 5 * R()), k: 'poplar' });
    villageBoxes.push([S(x0 - 20), S(yx + yw + 12), S(z0 - 16), S(z0 + D + 10)]);
  }
  const inVillage = (x, z) => villageBoxes.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
  const nearRoad = (x, z, m) => roads.some(rd => rd.pts.some((p, i) => i && distSeg(x, z, rd.pts[i - 1], p) < rd.w / 2 + m));
  // 路两边的杨树林带：离路心 8 米，七八米一棵，城根和河边不栽
  for (const rd of roads.slice(0, 4)) for (const sd of [-1, 1]) for (let i = 1; i < rd.pts.length; i++) {
    const a = rd.pts[i - 1], b = rd.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    for (let s = 0; s < l; s += S(7 + 3 * R())) {
      const x = a[0] + (b[0] - a[0]) * s / l + nx * sd * S(8), z = a[1] + (b[1] - a[1]) * s / l + nz * sd * S(8);
      if (R() < 0.14 || inTown(x, z, 25) || nearRiver(x, z, S(14)) || inVillage(x, z)) continue;
      trees.push({ x, z, h: S(15 + 6 * R()), k: 'poplar' });
    }
  }
  // 樟子松林：几片
  for (let g = 0; g < 9; g++) {
    const gx = S(-1700 + 3400 * R()), gz = S(-1700 + 3200 * R()), gr = S(40 + 60 * R());
    if (inTown(gx, gz, 120)) continue;
    for (let k = 0; k < 22 + 26 * R(); k++) { const a = TAU * R(), d = gr * Math.sqrt(R()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d; if (!nearRiver(x, z, S(8)) && !nearRoad(x, z, S(5)) && !inVillage(x, z)) trees.push({ x, z, h: S(9 + 5 * R()), k: 'pine' }); }
  }
  // 零散的树
  for (let k = 0; k < 160; k++) { const x = S(-1900 + 3800 * R()), z = S(-1900 + 3800 * R()); if (!inTown(x, z, 10) && !nearRiver(x, z, S(8)) && !nearRoad(x, z, S(5)) && !inVillage(x, z)) trees.push({ x, z, h: S(10 + 8 * R()), k: R() < 0.7 ? 'poplar' : 'elm' }); }
  // 城外成片的林子（第七轮加，免得城外光秃秃）：樟子松为主，夹杨树、榆树。用自己的种子，上面的布局一棵不动
  {
    const F = rng(2611);
    for (const f of FORESTS_M) for (let gx = -f.rx; gx <= f.rx; gx += 8) for (let gz = -f.rz; gz <= f.rz; gz += 8) {
      const x = S(f.x + gx + 5 * (F() - 0.5)), z = S(f.z + gz + 5 * (F() - 0.5)), e = Math.hypot(gx / f.rx, gz / f.rz), pine = F() < f.pine;
      if (e > 1 - 0.25 * F() || F() < 0.12 || inTown(x, z, 20) || nearRiver(x, z, S(10)) || nearRoad(x, z, S(6)) || inVillage(x, z)) continue;
      trees.push({ x, z, h: S(pine ? 10 + 6 * F() : 13 + 7 * F()), k: pine ? 'pine' : F() < 0.6 ? 'poplar' : 'elm' });
    }
  }
  // 田埂：东西、南北两组直线，每 150 米一道，切成 50 米一截，穿城、过河、进屯的截掉
  const step = 50;
  for (const ax of ['x', 'z']) for (let c = -1800; c <= 1800; c += 150) {
    let cur = null;
    for (let s = -1900; s < 1900; s += step) {
      const [x, z] = ax === 'x' ? [S(s + step / 2), S(c)] : [S(c), S(s + step / 2)];
      const ok = !inTown(x, z, 20) && !nearRiver(x, z, S(12)) && !inVillage(x, z) && !nearRoad(x, z, S(3));
      if (ok) { if (!cur) cur = [s, s + step]; else cur[1] = s + step; }
      else if (cur) { ground.lines.push(ax === 'x' ? [[S(cur[0]), S(c)], [S(cur[1]), S(c)]] : [[S(c), S(cur[0])], [S(c), S(cur[1])]]); cur = null; }
    }
    if (cur) ground.lines.push(ax === 'x' ? [[S(cur[0]), S(c)], [S(cur[1]), S(c)]] : [[S(c), S(cur[0])], [S(c), S(cur[1])]]);
  }
  // 桥：路过河的地方
  const bridges = [];
  for (const rd of roads.slice(0, 4)) for (let i = 1; i < rd.pts.length; i++) for (const rv of RIVERS) for (let j = 1; j < rv.pts.length; j++) {
    const X = segX(rd.pts[i - 1], rd.pts[i], rv.pts[j - 1], rv.pts[j]); if (X) bridges.push({ at: X, dir: [rd.pts[i][0] - rd.pts[i - 1][0], rd.pts[i][1] - rd.pts[i - 1][1]], w: rd.w, span: rv.w * 1.3 });
  }

  WORLD = { blds, walls, posts, piles, stacks, trees, ground, roads, moat, segs, corners, gates, bridges, rivers: RIVERS.map(r => ({ ...r, poly: riverPoly(r) })) };
  return WORLD;
}

function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
function riverPoly(r) {
  const L = [], Rr = [], n = r.pts.length;
  for (let i = 0; i < n; i++) {
    const a = r.pts[Math.min(n - 1, i + 1)], b = r.pts[Math.max(0, i - 1)], dx = a[0] - b[0], dz = a[1] - b[1], l = Math.hypot(dx, dz);
    const w = r.w * (0.8 + 0.4 * hash(i, 41)) / 2;
    L.push([r.pts[i][0] - dz / l * w, r.pts[i][1] + dx / l * w]); Rr.unshift([r.pts[i][0] + dz / l * w, r.pts[i][1] - dx / l * w]);
  }
  return [...L, ...Rr];
}

// 城墙上一点：side 哪一面，t 沿墙（世界单位），a 横过墙（米，负的在城外），y 高（米）
export function wallPt(side, t, a, y) {
  const r = S(TOWN.R), A = S(a), Y = S(y);
  if (side === 'S') return [t, Y, r - A];
  if (side === 'N') return [t, Y, -r + A];
  if (side === 'E') return [r - A, Y, t];
  return [-r + A, Y, t];
}
export const OUT = { S: [0, 0, 1], N: [0, 0, -1], E: [1, 0, 0], W: [-1, 0, 0] };
