// R1（三 · 亮子）的等轴测小镇：雪原、两条河、双龙城的城墙和平房、城东的打麦场、场院中间的影棚。
// 照 Inkline Town 那种淡色线稿：纸白的面、细墨线、一侧略暗。全图单色，夜里只有窗和亮子是琥珀。
//
// 世界坐标沿用 src/engine/space.js：y 朝上，地面 y=0。地图上的东西（树、房、草垛）载入时用固定种子生成一次，
// 每帧按镜头重新投影、按深度排序后画，不缓存像素。
import { clamp, lerp, ramp, EASE, TAU, hash, rng } from '../engine/time.js';
import { C, W, H, FONT, rgba, mixHex } from '../engine/tokens.js';
import { view, onPlane, poly3 } from '../engine/space.js';
import { flame } from '../engine/light.js';
import { monolith } from './R1-scenes.js';

// ---------- 地图 ----------
// 双龙城在原点，城东是打麦场，影棚立在场院中间，布面朝 +z（观众坐在 +z 一侧）。
export const TOWN = { x: 0, z: 0, r: 330 };
export const YARD = { x: 720, z: 140, w: 360, d: 300 };
export const BOOTH = { x: 720, z: 120, cw: 90, ch: 60, y0: 34, deep: 64 };     // 布宽高、布下沿离地、棚深
export const CLOTH_O = [BOOTH.x - BOOTH.cw / 2, BOOTH.y0 + BOOTH.ch, BOOTH.z + 0.6];  // 布面贴图 (0,0) 的世界点

// 两条河：通肯河在城西南北向流，呼兰河在城南东西向流（示意，不按比例）
const RIVERS = [
  { name: '通肯河', w: 70, pts: [[-1250, -2600], [-1120, -1600], [-1330, -900], [-1180, -200], [-1300, 500], [-1150, 1150], [-900, 1500]] },
  { name: '呼兰河', w: 96, pts: [[-2600, 1700], [-1700, 1560], [-900, 1500], [-200, 1640], [500, 1520], [1300, 1680], [2600, 1560]] },
];

function riverPoly(r) {
  const L = [], R = [], n = r.pts.length;
  for (let i = 0; i < n; i++) {
    const a = r.pts[Math.min(n - 1, i + 1)], b = r.pts[Math.max(0, i - 1)], dx = a[0] - b[0], dz = a[1] - b[1], l = Math.hypot(dx, dz);
    const w = r.w * (0.8 + 0.4 * hash(i, 41)) / 2;
    L.push([r.pts[i][0] - dz / l * w, r.pts[i][1] + dx / l * w]); R.unshift([r.pts[i][0] + dz / l * w, r.pts[i][1] - dx / l * w]);
  }
  return [...L, ...R];
}
const distSeg = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(px - a[0] - u * dx, pz - a[1] - u * dz);
};
const nearRiver = (x, z, m) => RIVERS.some(r => r.pts.some((p, i) => i && distSeg(x, z, r.pts[i - 1], p) < r.w / 2 + m));

// 道路：东门出城到打麦场，南北一条穿城
const ROADS = [
  [[TOWN.r - 10, 0], [YARD.x - YARD.w / 2, 0], 26],
  [[0, -1400], [0, 1500], 22],
  [[YARD.x, YARD.z + YARD.d / 2], [YARD.x + 80, 1500], 18],
];
const nearRoad = (x, z, m) => ROADS.some(([a, b, w]) => distSeg(x, z, a, b) < w / 2 + m);

let WORLD = null;
function world() {
  if (WORLD) return WORLD;
  const R = rng(1906), houses = [], trees = [], stacks = [], walls = [];
  // 城里的平房：几排东西向的坡顶房，留出十字街
  for (let gz = -250; gz <= 250; gz += 100) for (let gx = -270; gx <= 270; gx += 90) {
    if (Math.abs(gx) < 40 || Math.abs(gz) < 30) continue;
    if (R() < 0.18) continue;
    const w = 58 + 18 * R(), d = 36 + 8 * R();
    houses.push({ x: gx + 8 * (R() - 0.5), z: gz + 6 * (R() - 0.5), w, d, h: 22 + 6 * R(), r: 16 + 4 * R(), lit: 13.4 + 4.6 * R(), on: R() < 0.7 });
  }
  // 城里两处大一点的院子
  houses.push({ x: -150, z: -150, w: 96, d: 54, h: 30, r: 22, lit: 13.8, on: true });
  houses.push({ x: 160, z: 150, w: 92, d: 50, h: 28, r: 20, lit: 14.6, on: true });
  // 打麦场边上的几户庄户
  for (const [x, z] of [[600, -80], [690, -90], [880, -60], [960, 60], [950, 230], [520, 330]]) houses.push({ x, z, w: 60 + 10 * R(), d: 38, h: 22, r: 16, lit: 13.6 + 2.5 * R(), on: true });
  // 散在野地里的屯子
  for (let i = 0; i < 26; i++) {
    const cx = -2200 + 4400 * R(), cz = -2200 + 4000 * R();
    if (Math.hypot(cx, cz) < 700 || nearRiver(cx, cz, 120) || Math.abs(cx - YARD.x) < 400 && Math.abs(cz - YARD.z) < 400) continue;
    const n = 2 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) houses.push({ x: cx + (k % 3) * 80, z: cz + Math.floor(k / 3) * 60, w: 54 + 10 * R(), d: 34, h: 20, r: 15, lit: 13.4 + 5 * R(), on: R() < 0.5 });
  }
  // 城墙：一圈矮墙，四面开门，四角有墩
  const r = TOWN.r, seg = 60, gate = 46;
  for (const side of [0, 1, 2, 3]) for (let s = -r; s < r; s += seg) {
    const a = s, b = Math.min(r, s + seg);
    if (b > -gate / 2 && a < gate / 2) {                                   // 门洞
      if (a < -gate / 2) walls.push(wallSeg(side, a, -gate / 2)); if (b > gate / 2) walls.push(wallSeg(side, gate / 2, b));
      continue;
    }
    walls.push(wallSeg(side, a, b));
  }
  for (const [x, z] of [[-r, -r], [r, -r], [r, r], [-r, r]]) walls.push({ box: [[x - 18, 0, z - 18], [x + 18, 38, z + 18]] });
  for (const [x, z] of [[0, -r], [r, 0], [0, r], [-r, 0]]) {                // 门楼
    const alongX = z !== 0;
    walls.push({ box: alongX ? [[x - 34, 30, z - 12], [x + 34, 40, z + 12]] : [[x - 12, 30, z - 34], [x + 12, 40, z + 34]] });
  }
  // 草垛
  for (const [x, z, s] of [[590, 20, 1], [612, 90, 0.8], [850, 10, 1.1], [880, 250, 0.9], [610, 255, 1], [830, 300, 0.75], [560, 180, 0.85]]) stacks.push({ x, z, s });
  // 树：成片的林子加零散的
  const groves = Array.from({ length: 46 }, () => [-2600 + 5200 * R(), -2600 + 5200 * R(), 120 + 260 * R()]);
  const ok = (x, z) => !(Math.abs(x) < r + 40 && Math.abs(z) < r + 40) && !(Math.abs(x - YARD.x) < YARD.w / 2 + 30 && Math.abs(z - YARD.z) < YARD.d / 2 + 30) && !nearRiver(x, z, 14) && !nearRoad(x, z, 10) && !houses.some(h => Math.abs(h.x - x) < h.w / 2 + 12 && Math.abs(h.z - z) < h.d / 2 + 12);
  for (const [gx, gz, gr] of groves) {
    const n = 14 + Math.floor(R() * 26);
    for (let k = 0; k < n; k++) { const a = TAU * R(), d = gr * Math.sqrt(R()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d; if (ok(x, z)) trees.push({ x, z, h: 34 + 22 * R(), k: R() < 0.82 ? 'pine' : 'bare' }); }
  }
  for (let k = 0; k < 520; k++) { const x = -2700 + 5400 * R(), z = -2700 + 5400 * R(); if (ok(x, z)) trees.push({ x, z, h: 30 + 20 * R(), k: R() < 0.6 ? 'pine' : 'bare' }); }
  // 城里零星几棵
  for (let k = 0; k < 18; k++) { const x = (R() - 0.5) * 600, z = (R() - 0.5) * 600; if (!houses.some(h => Math.abs(h.x - x) < h.w / 2 + 10 && Math.abs(h.z - z) < h.d / 2 + 10) && Math.abs(x) > 30 && Math.abs(z) > 24) trees.push({ x, z, h: 26 + 10 * R(), k: 'bare' }); }
  WORLD = { houses, trees, stacks, walls, rivers: RIVERS.map(r => ({ ...r, poly: riverPoly(r) })) };
  return WORLD;
}
function wallSeg(side, a, b) {
  const r = TOWN.r, t = 7, h = 26;
  if (side === 0) return { box: [[a, 0, -r - t], [b, h, -r + t]] };
  if (side === 1) return { box: [[r - t, 0, a], [r + t, h, b]] };
  if (side === 2) return { box: [[a, 0, r - t], [b, h, r + t]] };
  return { box: [[-r - t, 0, a], [-r + t, h, b]] };
}

// ---------- 观众：从四面走到布前坐下 ----------
// 座位在布前（+z 一侧）几排；每人一条直线路，end 秒走到，之后坐下。时间是段内秒。
export const PEOPLE = (() => {
  const R = rng(77), out = [];
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 6), col = i % 6;
    const sx = BOOTH.x - 62 + col * 24 + (row % 2) * 10 + 4 * (R() - 0.5), sz = BOOTH.z + 46 + row * 24 + 4 * (R() - 0.5);
    const ang = [-2.4, -0.9, 0.5, 1.2, 2.1, 2.8, -1.6, 0.9][i % 8] + 0.3 * (R() - 0.5), dist = 260 + 220 * R();
    out.push({ sx, sz, fx: sx + Math.cos(ang) * dist, fz: sz + Math.sin(ang) * dist + 120, end: 17.4 + 4.2 * (i / 15) + 0.6 * R(), walk: 3.4 + R() });
  }
  return out;
})();

// ---------- 调色：白天的纸，到夜里暗下去 ----------
function palette(dusk) {
  const m = (a, b) => mixHex(a, b, dusk);
  const ground = m(C.bone, mixHex(C.night, C.night2, 0.6));
  return {
    ground,
    face: [m(mixHex(C.bone, C.cloth, 0.25), mixHex(C.night2, C.bone, 0.08)), m(mixHex(C.bone, C.ink, 0.10), mixHex(C.night2, C.night, 0.4)), m(mixHex(C.bone, C.ink, 0.22), C.night)],
    roof: [m(mixHex(C.bone, C.ink, 0.04), mixHex(C.night2, C.bone, 0.12)), m(mixHex(C.bone, C.ink, 0.16), mixHex(C.night2, C.night, 0.2))],
    line: m(mixHex(C.ink, C.bone, 0.3), mixHex(C.bone, C.night, 0.62)),
    lineSoft: rgba(m(mixHex(C.ink, C.bone, 0.3), mixHex(C.bone, C.night, 0.62)), 0.5),
    water: m(mixHex(C.bone, C.screen, 0.09), mixHex(C.night, C.screen, 0.7)),
    road: m(mixHex(C.bone, C.ink, 0.07), mixHex(C.night2, C.night, 0.3)),
    yard: m(mixHex(C.bone, C.hide, 0.16), mixHex(C.night2, C.hideThick, 0.12)),
    figure: m(mixHex(C.ink, C.bone, 0.15), C.ink),
  };
}

// ---------- 画具 ----------
// 光从左后方来：法向 → 三档明暗（0 亮、1 中、2 暗）
const LIGHT = [-0.45, 0.8, -0.35];
const shadeOf = n => { const d = (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / Math.hypot(...n); return d > 0.5 ? 0 : d > -0.05 ? 1 : 2; };
const visible = (V, n) => n[0] * V.F[0] + n[1] * V.F[1] + n[2] * V.F[2] > 1e-6;

function face(c, V, pts, n, pal, lw, fills = pal.face) {
  if (!visible(V, n)) return;
  poly3(c, V, pts); c.fillStyle = fills[Math.min(fills.length - 1, shadeOf(n))]; c.fill(); c.stroke();
  void lw;
}
function box(c, V, [x0, y0, z0], [x1, y1, z1], pal) {
  face(c, V, [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], pal);
  face(c, V, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], pal);
  face(c, V, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], pal);
  face(c, V, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], pal);
  face(c, V, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], pal);
}

// 坡顶平房：屋脊东西向。窗在南墙（+z），夜里按 lit 的时刻一扇扇亮
function house(c, V, h, pal, tau, glowList) {
  const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2, zm = h.z, e = 4, top = h.h + h.r;
  c.lineWidth = Math.max(0.6, 1.1 * Math.min(1.6, V.z));
  face(c, V, [[x0, 0, z0], [x0, h.h, z0], [x0, h.h, z1], [x0, 0, z1]], [-1, 0, 0], pal);
  face(c, V, [[x1, 0, z0], [x1, h.h, z0], [x1, h.h, z1], [x1, 0, z1]], [1, 0, 0], pal);
  face(c, V, [[x0, 0, z0], [x1, 0, z0], [x1, h.h, z0], [x0, h.h, z0]], [0, 0, -1], pal);
  face(c, V, [[x0, 0, z1], [x1, 0, z1], [x1, h.h, z1], [x0, h.h, z1]], [0, 0, 1], pal);
  // 山墙
  face(c, V, [[x0, h.h, z0], [x0, h.h, z1], [x0, top, zm]], [-1, 0, 0], pal);
  face(c, V, [[x1, h.h, z0], [x1, h.h, z1], [x1, top, zm]], [1, 0, 0], pal);
  // 窗：南墙上两三扇
  const nw = h.w > 80 ? 3 : 2, wy0 = h.h * 0.32, wy1 = h.h * 0.68;
  if (visible(V, [0, 0, 1])) for (let i = 0; i < nw; i++) {
    const u = (i + 0.5) / nw, wx = lerp(x0 + 8, x1 - 8, u), ww = 4.5;
    const on = h.on ? ramp(tau, h.lit + i * 0.37, h.lit + i * 0.37 + 0.5, EASE.sine) : 0;
    poly3(c, V, [[wx - ww, wy0, z1 + 0.2], [wx + ww, wy0, z1 + 0.2], [wx + ww, wy1, z1 + 0.2], [wx - ww, wy1, z1 + 0.2]]);
    c.fillStyle = on > 0 ? mixHex(pal.face[1], C.lamp, on) : pal.face[1]; c.fill(); c.stroke();
    if (on > 0) glowList.push([wx, (wy0 + wy1) / 2, z1 + 1, on]);
  }
  // 屋面：北坡、南坡（远的先画）
  const slopeN = [[x0 - e, h.h - 2, z0 - e], [x1 + e, h.h - 2, z0 - e], [x1 + e, top, zm], [x0 - e, top, zm]];
  const slopeS = [[x0 - e, h.h - 2, z1 + e], [x1 + e, h.h - 2, z1 + e], [x1 + e, top, zm], [x0 - e, top, zm]];
  face(c, V, slopeN, [0, h.d / 2, -h.r], pal, 0, pal.roof);
  face(c, V, slopeS, [0, h.d / 2, h.r], pal, 0, pal.roof);
  // 雪顶：屋脊上一道白
  if (V.F[1] > 0) { c.save(); c.strokeStyle = pal.face[0]; c.lineWidth = Math.max(1, 2.2 * V.z); const a = V.P([x0 - e + 1, top, zm]), b = V.P([x1 + e - 1, top, zm]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.restore(); }
}

// 松树：三层三角，右半边暗一档；没叶的杨树是几根枝
function tree(c, V, t, pal) {
  const b = V.P([t.x, 0, t.z]), s = V.z, h = t.h * s;
  c.lineWidth = Math.max(0.5, 0.9 * Math.min(1.5, s));
  if (t.k === 'pine') {
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0], b[1] - h * 0.18); c.stroke();
    for (let i = 0; i < 3; i++) {
      const y0 = b[1] - h * (0.12 + 0.26 * i), y1 = y0 - h * 0.46, w = h * (0.30 - 0.07 * i);
      c.beginPath(); c.moveTo(b[0] - w, y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.fillStyle = pal.face[0]; c.fill();
      c.beginPath(); c.moveTo(b[0], y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.fillStyle = pal.face[1]; c.fill();
      c.beginPath(); c.moveTo(b[0] - w, y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.stroke();
    }
  } else {
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0], b[1] - h);
    for (let i = 0; i < 4; i++) { const y = b[1] - h * (0.35 + 0.16 * i), d = (i % 2 ? 1 : -1) * h * (0.22 - 0.03 * i); c.moveTo(b[0], y); c.lineTo(b[0] + d, y - h * 0.16); }
    c.stroke();
    c.beginPath(); c.ellipse(b[0], b[1] - h * 0.62, h * 0.2, h * 0.32, 0, 0, TAU); c.fillStyle = rgba(pal.face[1], 0.35); c.fill();
  }
}

// 草垛：圆顶的垛子，左亮右暗
function stack(c, V, k, pal) {
  const b = V.P([k.x, 0, k.z]), s = V.z * k.s, r = 22 * s, h = 34 * s;
  c.lineWidth = Math.max(0.6, 1.1 * Math.min(1.6, V.z));
  const p = new Path2D(); p.moveTo(b[0] - r, b[1]); p.lineTo(b[0] - r, b[1] - h * 0.45); p.bezierCurveTo(b[0] - r, b[1] - h * 1.1, b[0] + r, b[1] - h * 1.1, b[0] + r, b[1] - h * 0.45); p.lineTo(b[0] + r, b[1]);
  p.ellipse(b[0], b[1], r, r * 0.42, 0, 0, Math.PI, false); p.closePath();
  c.fillStyle = pal.face[0]; c.fill(p);
  c.save(); c.clip(p); c.fillStyle = pal.face[1]; c.fillRect(b[0] + r * 0.15, b[1] - h * 1.2, r * 2, h * 1.6); c.restore();
  c.stroke(p);
  c.beginPath(); for (let i = 1; i < 4; i++) { const y = b[1] - h * 0.2 * i; c.moveTo(b[0] - r * 0.9, y + r * 0.2); c.quadraticCurveTo(b[0], y + r * 0.42, b[0] + r * 0.9, y + r * 0.2); } c.strokeStyle = pal.lineSoft; c.stroke(); c.strokeStyle = pal.line;
}

// 小人：头和身子两笔。seat 0→1 坐下（矮一截），walk 是步态相位
function figure(c, V, x, z, seat, walk, pal, a = 1) {
  if (a <= 0) return;
  const b = V.P([x, 0, z]), s = V.z * 1.35, hgt = lerp(15, 10, seat) * s, bob = (1 - seat) * Math.abs(Math.sin(walk)) * 0.8 * s;
  c.save(); c.globalAlpha = a; c.fillStyle = pal.figure;
  const bw = lerp(3.4, 4.2, seat) * s, top = b[1] - hgt - bob;
  c.beginPath(); c.roundRect(b[0] - bw, top + 3.6 * s, bw * 2, hgt - 3.6 * s, bw * 0.9); c.fill();
  c.beginPath(); c.arc(b[0], top + 1.4 * s, 2.3 * s, 0, TAU); c.fill();
  if (seat < 0.5) { c.strokeStyle = pal.figure; c.lineWidth = 1.6 * s; const sw = Math.sin(walk) * 2.2 * s; c.beginPath(); c.moveTo(b[0] - 1.2 * s, b[1] - 4 * s); c.lineTo(b[0] - 1.2 * s + sw, b[1]); c.moveTo(b[0] + 1.2 * s, b[1] - 4 * s); c.lineTo(b[0] + 1.2 * s - sw, b[1]); c.stroke(); }
  c.restore();
}

// 地面上的一块面（河、路、场院）
function ground(c, V, pts2, fill, stroke) {
  c.beginPath(); pts2.forEach(([x, z], i) => { const p = V.P([x, 0, z]); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath();
  c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.stroke(); }
}
function strip(a, b, w) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * w / 2, nz = dx / l * w / 2; return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]; }

// 地上一摊光（灯、窗照在雪上）：在地平面里画圆形渐变，投出来自然是椭圆
function pool(c, V, x, z, r, k, col = C.lamp) {
  if (k <= 0) return;
  onPlane(c, V, [x, 0, z], [1, 0, 0], [0, 0, 1], () => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(col, 0.55 * k)); g.addColorStop(0.35, rgba(C.lampDeep, 0.22 * k)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
  });
}

// 影棚：一间木板棚，正面绷着布（亮子）。灯在棚里，布从背后被照透。
// board === 'dark'：布换成一块不亮的黑板，不发光，只接住场院里的一点环境光（第八轮 B3 用）。
function booth(c, V, pal, K, t, fine, board = null) {
  const { x, z, cw, ch, y0, deep } = BOOTH, x0 = x - cw / 2 - 8, x1 = x + cw / 2 + 8, top = y0 + ch + 14;
  c.lineWidth = Math.max(0.8, 1.2 * Math.min(2, V.z));
  // 棚身：两侧板、顶、后板（布那一面另画）
  box(c, V, [x0, 0, z - deep], [x1, top, z - deep + 4], pal);
  box(c, V, [x0, 0, z - deep], [x0 + 6, top, z], pal);
  box(c, V, [x1 - 6, 0, z - deep], [x1, top, z], pal);
  box(c, V, [x0, top - 6, z - deep], [x1, top, z + 2], pal);
  // 布下面的挡板、布上面的楣板
  box(c, V, [x0, 0, z - 3], [x1, y0, z + 2], pal);
  // 布面：白天是一块素布，夜里灯从背后照透（monolith 在布面平面里画）；board='dark' 时不亮的黑板
  onPlane(c, V, CLOTH_O, [1, 0, 0], [0, -1, 0], () => {
    if (board === 'dark') {
      // 不亮的黑板：不发光，只接住场院里那点环境光。板面比夜略亮一档，一角到另一角有很淡的明暗。
      const g = c.createLinearGradient(0, 0, cw * 0.85, ch);
      g.addColorStop(0, mixHex(C.night, C.screen, 0.8));
      g.addColorStop(0.46, mixHex(C.night, C.bone, 0.075));
      g.addColorStop(1, mixHex(C.night, C.screen, 0.6));
      c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      // 环境光在板面上滑过的一道很淡的斜光，两头都收进去
      c.save(); c.globalCompositeOperation = 'lighter';
      const s = c.createLinearGradient(0, ch, cw, 0);
      s.addColorStop(0, rgba(C.lamp, 0)); s.addColorStop(0.4, rgba(C.lamp, 0.05));
      s.addColorStop(0.6, rgba(C.lamp, 0.02)); s.addColorStop(1, rgba(C.lamp, 0));
      c.fillStyle = s; c.fillRect(0, 0, cw, ch); c.restore();
    } else {
      c.fillStyle = mixHex(pal.face[0], C.cloth, 0.5); c.fillRect(0, 0, cw, ch);
      if (K > 0) monolith(c, t, { rect: [0, 0, cw, ch], lamp: [cw / 2, ch * 0.42], k: K, rr: fine?.rr || 0, pitch: fine?.pitch || 4 });
    }
    c.strokeStyle = pal.line; c.lineWidth = 1.2 / Math.max(1, V.z) * Math.min(2, V.z); c.strokeRect(0, 0, cw, ch);
  });
  // 布外泄的光：棚顶上方、布前地面（不亮的黑板不泄光）
  if (board !== 'dark' && K > 0 && !(fine && fine.rr > 0)) {
    const f = flame(t).k * K * (fine ? 1 - clamp(V.z / 21) : 1);
    pool(c, V, x, z + 70, 190, 0.85 * f);
    const p = V.P([x, y0 + ch / 2, z]);
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], 150 * V.z);
    g.addColorStop(0, rgba(C.lampHot, 0.16 * f)); g.addColorStop(0.4, rgba(C.lampDeep, 0.10 * f)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.fillStyle = g; c.fillRect(p[0] - 150 * V.z, p[1] - 150 * V.z, 300 * V.z, 300 * V.z); c.restore();
  }
}

// ---------- 雪：屏幕空间，位置只由全片时间 t 决定 ----------
function snowfall(c, t, col, a) {
  if (a <= 0) return;
  c.save(); c.fillStyle = col;
  for (let i = 0; i < 260; i++) {
    const sp = 0.03 + 0.07 * hash(i, 12), yf = (((hash(i, 13) + t * sp) % 1) + 1) % 1;
    const x = (((hash(i, 11) * W + (18 + 24 * hash(i, 15)) * Math.sin(t * 0.45 + i * 1.71)) % W) + W) % W;
    c.globalAlpha = a * (0.35 + 0.65 * hash(i, 17));
    c.beginPath(); c.arc(x, -20 + yf * (H + 40), 0.9 + 2.2 * hash(i, 14), 0, TAU); c.fill();
  }
  c.restore();
}

// ---------- 整张图 ----------
// o.dusk：0 白天 → 1 夜；o.screenK：亮子的亮度；o.tau：段内秒（窗、观众用）；o.fine：推到布面时的织纹参数；
// o.snow：雪的浓度；o.labels：地名的显示程度；o.board='dark' 时影棚的布换成一块不亮的黑板。
export function drawTown(c, ctx, cam, o = {}) {
  const { dusk = 0, screenK = 0, tau = 0, fine = null, snow = 1, labels = 0, board = null } = o;
  const V = view(cam), pal = palette(dusk), Wd = world(), t = ctx.t;
  c.fillStyle = pal.ground; c.fillRect(0, 0, W, H);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = pal.line;
  // 地面：河、路、场院
  c.lineWidth = 1.2;
  for (const r of Wd.rivers) {
    ground(c, V, r.poly, pal.water, pal.line);
    // 水纹：沿河心几道短线
    c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = 1; c.beginPath();
    r.pts.forEach((q, i) => { if (!i) return; const p0 = r.pts[i - 1]; for (let k = 1; k < 6; k++) { const u = k / 6, x = lerp(p0[0], q[0], u), z = lerp(p0[1], q[1], u), o = (hash(i * 7 + k, 51) - 0.5) * r.w * 0.5; const a = V.P([x - 9, 0, z + o]), b = V.P([x + 9, 0, z + o]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } });
    c.stroke(); c.restore();
  }
  for (const [a, b, w] of ROADS) ground(c, V, strip(a, b, w), pal.road, null);
  ground(c, V, [[YARD.x - YARD.w / 2, YARD.z - YARD.d / 2], [YARD.x + YARD.w / 2, YARD.z - YARD.d / 2], [YARD.x + YARD.w / 2, YARD.z + YARD.d / 2], [YARD.x - YARD.w / 2, YARD.z + YARD.d / 2]], pal.yard, pal.lineSoft);
  // 立着的东西：按深度从远到近
  const items = [];
  const cull = (x, z, m) => { const p = V.P([x, 0, z]); return p[0] > -m * V.z - 40 && p[0] < W + m * V.z + 40 && p[1] > -m * V.z * 1.6 - 40 && p[1] < H + m * V.z + 40; };
  for (const h of Wd.houses) if (cull(h.x, h.z, h.w)) items.push([V.depth([h.x, 0, h.z]), 'h', h]);
  for (const tr of Wd.trees) if (cull(tr.x, tr.z, 60)) items.push([V.depth([tr.x, 0, tr.z]), 't', tr]);
  for (const k of Wd.stacks) if (cull(k.x, k.z, 40)) items.push([V.depth([k.x, 0, k.z]), 's', k]);
  for (const wl of Wd.walls) { const [a, b] = wl.box, mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2; if (cull(mx, mz, 80)) items.push([V.depth([mx, 0, mz]), 'w', wl]); }
  items.push([V.depth([BOOTH.x, 0, BOOTH.z - BOOTH.deep / 2]), 'b', null]);
  for (const p of PEOPLE) {
    const a = ramp(tau, p.end - p.walk, p.end, EASE.settle), x = lerp(p.fx, p.sx, a), z = lerp(p.fz, p.sz, a);
    const op = ramp(tau, p.end - p.walk, p.end - p.walk + 0.5, EASE.sine);
    if (op > 0) items.push([V.depth([x, 0, z]), 'p', { x, z, op, seat: ramp(tau, p.end, p.end + 0.9, EASE.sine), walk: tau * 7 + p.sx }]);
  }
  items.sort((A, B) => B[0] - A[0]);
  const glows = [];
  for (const [, k, it] of items) {
    c.strokeStyle = pal.line;
    if (k === 'h') house(c, V, it, pal, tau, glows);
    else if (k === 't') tree(c, V, it, pal);
    else if (k === 's') stack(c, V, it, pal);
    else if (k === 'w') { c.lineWidth = Math.max(0.6, 1.1 * Math.min(1.6, V.z)); box(c, V, it.box[0], it.box[1], pal); }
    else if (k === 'b') booth(c, V, pal, screenK, t, fine, board);
    else if (k === 'p') figure(c, V, it.x, it.z, it.seat, it.walk, pal, it.op);
  }
  // 窗光：一小团加在窗上，地上一小摊
  for (const [x, y, z, on] of glows) {
    const p = V.P([x, y, z]), r = 14 * V.z;
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); g.addColorStop(0, rgba(C.lampHot, 0.45 * on)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.fillStyle = g; c.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r); c.restore();
    pool(c, V, x, z + 14, 22, 0.35 * on);
  }
  // 地名：白天在图上标几处
  if (labels > 0) {
    c.save(); c.globalAlpha = labels; c.fillStyle = pal.line; c.font = `24px ${FONT.kai}`; c.textAlign = 'center';
    for (const r of Wd.rivers) { const q = r.pts[3], p = V.P([q[0] + r.w, 0, q[1] - r.w]); c.fillText(r.name, p[0], p[1]); }
    const p = V.P([0, 60, -TOWN.r]); c.fillText('双龙城', p[0], p[1] - 20);
    c.restore();
  }
  snowfall(c, t, dusk > 0.5 ? C.bone : mixHex(C.bone, C.ink, lerp(0.32, 0, dusk * 2)), 0.75 * snow);
  return V;
}
