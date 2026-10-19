// R1（二 · 望奎）的等轴测县城：雪原、两条河、村屯和杨树林带，双龙城的土城墙、城门楼、十字街、院落和铺面，
// 十字街口空场上的影戏台。照 Inkline Town 那种淡色线稿：纸白的面、细墨线、一侧略暗。全图单色，夜里只有窗和亮子是琥珀。
//
// 布局（全按真实尺寸，一米 = 31 单位）在 R1-town.js，戏台在 R1-stage.js。世界坐标沿用 src/engine/space.js：y 朝上，地面 y=0，
// +x 东、+z 南。每帧按镜头重新投影、按深度排序后画，不缓存像素。
import { clamp, lerp, ramp, EASE, TAU, hash } from '../engine/time.js';
import { C, W, H, FONT, rgba, mixHex } from '../engine/tokens.js';
import { view, poly3 } from '../engine/space.js';
import { BOOTH, CLOTH_O, stage, face, box, visible, pool } from './R1-stage.js';
import { M, TOWN, GATE, world, wallPt, OUT, PEOPLE, WORKERS, WALKERS } from './R1-town.js';

export { BOOTH, CLOTH_O, M };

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
    lineFaint: rgba(m(mixHex(C.ink, C.bone, 0.3), mixHex(C.bone, C.night, 0.62)), 0.22),
    water: m(mixHex(C.bone, C.screen, 0.2), mixHex(C.night, C.screen, 0.7)),                // 冻住的河面，比雪地暗一档、偏冷
    road: m(mixHex(C.bone, C.ink, 0.05), mixHex(C.night2, C.night, 0.3)),
    yard: m(mixHex(C.bone, C.hide, 0.16), mixHex(C.night2, C.hideThick, 0.12)),
    figure: m(mixHex(C.ink, C.bone, 0.15), C.ink),
    hole: m(mixHex(C.bone, C.ink, 0.42), mixHex(C.night, C.ink, 0.5)),       // 门洞、门、檐下的暗处
    glass: m(mixHex(C.bone, C.ink, 0.18), mixHex(C.night2, C.night, 0.5)),
    // 木料（板障子、柴火垛、戏台）、黑边幕、苇席、席棚顶
    wood: [m(mixHex(C.bone, C.hide, 0.22), mixHex(C.night2, C.hideThick, 0.10)), m(mixHex(C.bone, C.hideThick, 0.22), mixHex(C.night2, C.night, 0.35)), m(mixHex(C.bone, C.hideThick, 0.34), C.night)],
    drape: [m(mixHex(C.ink, C.bone, 0.30), mixHex(C.night, C.ink, 0.6)), m(mixHex(C.ink, C.bone, 0.22), C.night)],
    mat: [m(mixHex(C.bone, C.hide, 0.30), mixHex(C.night2, C.hideThick, 0.16)), m(mixHex(C.bone, C.hide, 0.40), mixHex(C.night2, C.night, 0.3)), m(mixHex(C.bone, C.hideThick, 0.30), C.night)],
    roofMat: [m(mixHex(C.bone, C.hide, 0.20), mixHex(C.night2, C.bone, 0.10)), m(mixHex(C.bone, C.hide, 0.32), mixHex(C.night2, C.night, 0.2)), m(mixHex(C.bone, C.hideThick, 0.30), C.night)],
  };
}

const S = v => v * M;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// 线宽跟着放大倍数走：全图时细到半像素，推到街口一点几像素
const LW = (V, k = 1) => k * clamp(0.42 + 0.9 * V.z, 0.5, 1.6);
// 一块平面（凸多边形）按法向朝外：hint 指向体外
function facePts(c, V, pts, hint, pal, fills) {
  let n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
  if (dot(n, hint) < 0) n = [-n[0], -n[1], -n[2]];
  face(c, V, pts, n, pal, fills);
}

// ---------- 房子：坐北朝南的正房、东西厢房、沿街铺面 ----------
// 屋脊沿 b.ax（'x' 东西、'z' 南北），门窗开在 b.front 那面；烟囱是立在山墙外一米的跨海烟囱
const FRONT = { S: [0, 0, 1], N: [0, 0, -1], E: [1, 0, 0], W: [-1, 0, 0] };
function chimney(c, V, b, pal) {
  const { x0, x1, z0, z1 } = b, w = b.chim.w, zm = (z0 + z1) / 2, gap = S(0.9);
  const cx = b.chim.side === 'W' ? x0 - gap - w / 2 : x1 + gap + w / 2;
  box(c, V, [cx - w / 2, 0, zm - w / 2], [cx + w / 2, b.chim.hgt, zm + w / 2], pal);
  // 烟道：贴地一截横着通进山墙
  const fx0 = b.chim.side === 'W' ? cx + w / 2 : x1, fx1 = b.chim.side === 'W' ? x0 : cx - w / 2;
  box(c, V, [fx0, 0, zm - S(0.3)], [fx1, S(0.7), zm + S(0.3)], pal);
}
function building(c, V, b, pal, tau, glows, ga) {
  const { x0, x1, z0, z1, h, r } = b, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, top = h + r, lw = LW(V);
  c.lineWidth = lw;
  let chimFront = false;
  if (b.chim) {
    const cx = b.chim.side === 'W' ? x0 - S(1.35) : x1 + S(1.35);
    chimFront = V.depth([cx, 0, zm]) < V.depth([xm, 0, zm]);
    if (!chimFront) chimney(c, V, b, pal);
  }
  face(c, V, [[x0, 0, z0], [x0, h, z0], [x0, h, z1], [x0, 0, z1]], [-1, 0, 0], pal);
  face(c, V, [[x1, 0, z0], [x1, h, z0], [x1, h, z1], [x1, 0, z1]], [1, 0, 0], pal);
  face(c, V, [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [0, 0, -1], pal);
  face(c, V, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], [0, 0, 1], pal);
  if (b.ax === 'x') {
    face(c, V, [[x0, h, z0], [x0, h, z1], [x0, top, zm]], [-1, 0, 0], pal);
    face(c, V, [[x1, h, z0], [x1, h, z1], [x1, top, zm]], [1, 0, 0], pal);
  } else {
    face(c, V, [[x0, h, z0], [x1, h, z0], [xm, top, z0]], [0, 0, -1], pal);
    face(c, V, [[x0, h, z1], [x1, h, z1], [xm, top, z1]], [0, 0, 1], pal);
  }
  // 门窗：开在正面，一间一个；夜里窗按 lit 的时刻一扇扇亮
  const n = FRONT[b.front];
  if (visible(V, n)) {
    const along = b.ax === 'x' ? [x0, x1] : [z0, z1], off = S(0.03);
    const at = (u, y) => b.front === 'S' ? [u, y, z1 + off] : b.front === 'N' ? [u, y, z0 - off] : b.front === 'E' ? [x1 + off, y, u] : [x0 - off, y, u];
    const shop = b.kind === 'shop';
    b.bays.forEach((bay, i) => {
      const u = lerp(along[0], along[1], bay.u), hw = bay.w / 2;
      const y0 = bay.door ? 0 : S(shop ? 0.75 : 0.9), y1 = bay.door ? S(2.05) : S(shop ? 2.35 : 2.15);
      poly3(c, V, [at(u - hw, y0), at(u + hw, y0), at(u + hw, y1), at(u - hw, y1)]);
      if (bay.door) { c.fillStyle = pal.hole; c.fill(); c.stroke(); return; }
      const on = b.on ? ramp(tau, b.lit + i * 0.37, b.lit + i * 0.37 + 0.5, EASE.sine) : 0;
      c.fillStyle = on > 0 ? mixHex(pal.glass, C.lamp, on) : pal.glass; c.fill(); c.stroke();
      // 窗棂：近了才画，一横两竖
      if (V.z > 0.45) {
        c.save(); c.lineWidth = lw * 0.6; c.beginPath();
        for (const [p, q] of [[at(u, y0), at(u, y1)], [at(u - hw, (y0 + y1) / 2), at(u + hw, (y0 + y1) / 2)], [at(u - hw / 2, y0), at(u - hw / 2, y1)], [at(u + hw / 2, y0), at(u + hw / 2, y1)]]) { const a = V.P(p), d = V.P(q); c.moveTo(a[0], a[1]); c.lineTo(d[0], d[1]); }
        c.stroke(); c.restore();
      }
      if (on > 0) glows.push([at(u, (y0 + y1) / 2), on * ga, n]);
    });
    // 铺面门楣上一块匾
    if (b.sign) {
      const d = b.bays.find(q => q.door) || b.bays[0], u = lerp(along[0], along[1], d.u), hw = S(1.15);
      poly3(c, V, [at(u - hw, S(2.35)), at(u + hw, S(2.35)), at(u + hw, S(2.85)), at(u - hw, S(2.85))]);
      c.fillStyle = pal.wood[1]; c.fill(); c.stroke();
    }
  }
  // 屋面：远的一坡先画
  const e = S(0.4), eg = S(0.3), drop = S(0.22);
  let slopes;
  if (b.ax === 'x') {
    const d2 = (z1 - z0) / 2;
    slopes = [[[[x0 - eg, h - drop, z0 - e], [x1 + eg, h - drop, z0 - e], [x1 + eg, top, zm], [x0 - eg, top, zm]], [0, d2, -r]],
      [[[x0 - eg, h - drop, z1 + e], [x1 + eg, h - drop, z1 + e], [x1 + eg, top, zm], [x0 - eg, top, zm]], [0, d2, r]]];
  } else {
    const d2 = (x1 - x0) / 2;
    slopes = [[[[x0 - e, h - drop, z0 - eg], [x0 - e, h - drop, z1 + eg], [xm, top, z1 + eg], [xm, top, z0 - eg]], [-r, d2, 0]],
      [[[x1 + e, h - drop, z0 - eg], [x1 + e, h - drop, z1 + eg], [xm, top, z1 + eg], [xm, top, z0 - eg]], [r, d2, 0]]];
  }
  for (const [pts, nn] of slopes) {
    face(c, V, pts, nn, pal, pal.roof);
    // 苫房草一层层压着：近了在坡上画几道顺檐的线
    if (V.z > 0.32 && visible(V, nn)) {
      c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = lw * 0.6; c.beginPath();
      for (let k = 1; k < 4; k++) { const u = k / 4, a = V.P(lerp3(pts[0], pts[3], u)), d = V.P(lerp3(pts[1], pts[2], u)); c.moveTo(a[0], a[1]); c.lineTo(d[0], d[1]); }
      c.stroke(); c.restore();
    }
  }
  // 屋脊上一道雪
  if (V.F[1] > 0) {
    const a = b.ax === 'x' ? V.P([x0 - eg + 1, top, zm]) : V.P([xm, top, z0 - eg + 1]), d = b.ax === 'x' ? V.P([x1 + eg - 1, top, zm]) : V.P([xm, top, z1 + eg - 1]);
    c.save(); c.strokeStyle = pal.face[0]; c.lineWidth = Math.max(1, 0.25 * M * V.z); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(d[0], d[1]); c.stroke(); c.restore();
  }
  if (b.chim && chimFront) chimney(c, V, b, pal);
}
const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

// ---------- 院墙：土墙是厚的一道；板障子是薄的，近了看得见一块块板 ----------
function yardWall(c, V, w, pal) {
  const [a, b] = w.box;
  c.lineWidth = LW(V, 0.85);
  box(c, V, a, b, pal, pal.face);
  if (w.fence && V.z > 0.4) {
    const n = w.along === 'x' ? [0, 0, V.F[2] > 0 ? 1 : -1] : [V.F[0] > 0 ? 1 : -1, 0, 0];
    if (!visible(V, n)) return;
    const len = w.along === 'x' ? b[0] - a[0] : b[2] - a[2], k = Math.floor(len / S(0.32));
    c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = LW(V, 0.5); c.beginPath();
    for (let i = 1; i < k; i++) {
      const u = i / k, p = w.along === 'x' ? [lerp(a[0], b[0], u), 0, n[2] > 0 ? b[2] : a[2]] : [n[0] > 0 ? b[0] : a[0], 0, lerp(a[2], b[2], u)];
      const q = V.P(p), t = V.P([p[0], b[1] - (i % 2) * S(0.08), p[2]]); c.moveTo(q[0], q[1]); c.lineTo(t[0], t[1]);
    }
    c.stroke(); c.restore();
  }
}
// 柴火垛：一长条，近了顺着码的方向画几道
function woodpile(c, V, p, pal) {
  const [a, b] = p.box; c.lineWidth = LW(V, 0.8);
  box(c, V, a, b, pal, pal.wood);
  if (V.z > 0.5 && visible(V, [V.F[0] > 0 ? 1 : -1, 0, 0])) {
    const x = V.F[0] > 0 ? b[0] : a[0];
    c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = LW(V, 0.5); c.beginPath();
    for (let k = 1; k < 4; k++) { const y = lerp(a[1], b[1], k / 4), q = V.P([x, y, a[2]]), t = V.P([x, y, b[2]]); c.moveTo(q[0], q[1]); c.lineTo(t[0], t[1]); }
    c.stroke(); c.restore();
  }
}

// ---------- 土城墙 ----------
// 垛墙：A→B 一道竖着的墙，高 P、厚 th，nOut 朝城外；顶上按 pitch 开垛口（从 origin 量起，段与段接得上）
const CREN = { pitch: S(2.6), w: S(0.9), d: S(0.7) };
function parapet(c, V, A, B, y0, P, th, nOut, origin, pal) {
  const dir = sub(B, A), L = Math.hypot(dir[0], dir[2]), ud = [dir[0] / L, 0, dir[2] / L];
  const vis = visible(V, nOut), off = vis ? [0, 0, 0] : [-nOut[0] * th, 0, -nOut[2] * th];
  const pt = (u, y) => [A[0] + ud[0] * u + off[0], y, A[2] + ud[2] * u + off[2]];
  const cuts = [];
  for (let k = Math.floor(origin / CREN.pitch) - 1; ; k++) {
    const cc = k * CREN.pitch - origin; if (cc - CREN.w / 2 > L) break;
    const a = Math.max(0, cc - CREN.w / 2), b = Math.min(L, cc + CREN.w / 2); if (b > a) cuts.push([a, b]);
  }
  const top = y0 + P, bot = top - CREN.d, outline = [pt(0, y0), pt(0, top)];
  for (const [a, b] of cuts) outline.push(pt(a, top), pt(a, bot), pt(b, bot), pt(b, top));
  outline.push(pt(L, top), pt(L, y0));
  face(c, V, outline, vis ? nOut : [-nOut[0], 0, -nOut[2]], pal);
  // 垛子顶：一块块窄条
  if (V.F[1] > 0 && V.z > 0.12) {
    const tp = (u, k) => [A[0] + ud[0] * u - nOut[0] * th * k, top, A[2] + ud[2] * u - nOut[2] * th * k];
    const p = new Path2D(); let u = 0;
    for (const [a, b] of [...cuts, [L, L]]) { if (a > u) { const q = [tp(u, 0), tp(a, 0), tp(a, 1), tp(u, 1)].map(V.P); p.moveTo(...q[0]); q.slice(1).forEach(s => p.lineTo(...s)); p.closePath(); } u = b; }
    c.fillStyle = pal.face[0]; c.fill(p); c.stroke(p);
  }
}
function wallSeg(c, V, sg, pal) {
  const { side, t0, t1 } = sg, B = TOWN.base / 2, T = TOWN.top / 2, Hh = TOWN.wallH, out = OUT[side];
  const Q = (t, a, y) => wallPt(side, t, a, y);
  c.lineWidth = LW(V);
  face(c, V, [Q(t0, -B, 0), Q(t1, -B, 0), Q(t1, -T, Hh), Q(t0, -T, Hh)], [out[0] * Hh, B - T, out[2] * Hh], pal);
  face(c, V, [Q(t0, B, 0), Q(t1, B, 0), Q(t1, T, Hh), Q(t0, T, Hh)], [-out[0] * Hh, B - T, -out[2] * Hh], pal);
  face(c, V, [Q(t0, -T, Hh), Q(t1, -T, Hh), Q(t1, T, Hh), Q(t0, T, Hh)], [0, 1, 0], pal);
  // 墙身上几道夯土的版筑线，近了才画
  if (V.z > 0.15 && visible(V, out)) {
    c.save(); c.strokeStyle = pal.lineFaint; c.lineWidth = LW(V, 0.6); c.beginPath();
    for (let k = 1; k < 5; k++) { const y = Hh * k / 5, a = lerp(-B, -T, k / 5), p = V.P(Q(t0, a, y)), q = V.P(Q(t1, a, y)); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
    c.stroke(); c.restore();
  }
  // 垛墙在外沿
  const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
  parapet(c, V, Q(lo, -T, Hh), Q(hi, -T, Hh), S(Hh), S(TOWN.par), S(0.6), out, lo, pal);
}
function corner(c, V, k, pal) {
  const h = S(6), y = S(TOWN.wallH + 0.6);
  c.lineWidth = LW(V);
  box(c, V, [k.x - h, 0, k.z - h], [k.x + h, y, k.z + h], pal);
  const sx = Math.sign(k.x), sz = Math.sign(k.z);
  // 外面两边的垛墙
  parapet(c, V, [k.x - h, y, k.z + sz * h], [k.x + h, y, k.z + sz * h], y, S(TOWN.par), S(0.6), [0, 0, sz], k.x - h, pal);
  parapet(c, V, [k.x + sx * h, y, k.z - h], [k.x + sx * h, y, k.z + h], y, S(TOWN.par), S(0.6), [sx, 0, 0], k.z - h, pal);
}
// 城门：城台中间一个拱门洞，台上一座三间的门楼，四坡顶
function gate(c, V, g, pal) {
  const side = g.side, out = OUT[side], hw = GATE.w / 2, hd = GATE.d / 2, gh = GATE.h;
  const Q = (t, a, y) => wallPt(side, S(t), a, y);
  const bx = (t0, t1, a0, a1, y0, y1, fills) => { const p = Q(t0, a0, y0), q = Q(t1, a1, y1); box(c, V, [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2])], [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])], pal, fills); };
  c.lineWidth = LW(V);
  bx(-hw, hw, -hd, hd, 0, gh);
  // 门洞：城外、城里两面各一个拱
  for (const sg of [-1, 1]) {
    const n = [out[0] * -sg, 0, out[2] * -sg];
    if (!visible(V, n)) continue;
    const a = sg * hd + (sg < 0 ? -0.02 : 0.02), pts = [];
    pts.push(Q(-2.2, a, 0)); for (let k = 0; k <= 12; k++) { const th = Math.PI * (1 - k / 12); pts.push(Q(2.2 * Math.cos(th), a, 3.2 + 2.2 * Math.sin(th))); } pts.push(Q(2.2, a, 0));
    poly3(c, V, pts); c.fillStyle = pal.hole; c.fill(); c.stroke();
  }
  parapet(c, V, Q(-hw, -hd, gh), Q(hw, -hd, gh), S(gh), S(1.2), S(0.5), out, S(-hw), pal);
  // 门楼：墙身三间，中间开门、两边开窗
  const b0 = gh, b1 = gh + 3.4;
  bx(-5.5, 5.5, -3, 3, b0, b1);
  for (const sg of [-1, 1]) {
    const n = [out[0] * -sg, 0, out[2] * -sg]; if (!visible(V, n)) continue;
    const a = sg * 3.02;
    for (const [t, w, y0, y1] of [[-3.4, 1.6, b0 + 1.0, b0 + 2.6], [0, 1.6, b0, b0 + 2.8], [3.4, 1.6, b0 + 1.0, b0 + 2.6]]) { poly3(c, V, [Q(t - w / 2, a, y0), Q(t + w / 2, a, y0), Q(t + w / 2, a, y1), Q(t - w / 2, a, y1)]); c.fillStyle = pal.hole; c.fill(); c.stroke(); }
  }
  // 四坡顶：檐口 b1，出檐 1.4 米，脊长 7 米
  const ey = b1 - 0.1, ry = b1 + 3.0, et = 7.0, ea = 4.4, rt = 3.6, cen = Q(0, 0, (ey + ry) / 2);
  const E = (t, a) => Q(t, a, ey), Rr = t => Q(t, 0, ry);
  for (const pts of [[E(-et, -ea), E(et, -ea), Rr(rt), Rr(-rt)], [E(-et, ea), E(et, ea), Rr(rt), Rr(-rt)], [E(-et, -ea), E(-et, ea), Rr(-rt)], [E(et, -ea), E(et, ea), Rr(rt)]]) {
    const mid = pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0]);
    facePts(c, V, pts, sub(mid, cen), pal, pal.roof);
  }
  if (V.F[1] > 0) { const a = V.P(Rr(-rt)), d = V.P(Rr(rt)); c.save(); c.strokeStyle = pal.face[0]; c.lineWidth = Math.max(1, 0.3 * M * V.z); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(d[0], d[1]); c.stroke(); c.restore(); }
}

// ---------- 树：钻天杨（冬天光枝、细高）、榆树（冠子散开）、樟子松 ----------
function tree(c, V, t, pal) {
  const b = V.P([t.x, 0, t.z]), vx = V.z, hp = t.h * V.z * V.U[1];
  c.lineWidth = Math.max(0.5, Math.min(1.3, 0.06 * M * vx));
  if (t.k === 'pine') {
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0], b[1] - hp * 0.18); c.stroke();
    for (let i = 0; i < 3; i++) {
      const y0 = b[1] - hp * (0.12 + 0.26 * i), y1 = y0 - hp * 0.46, w = hp * (0.27 - 0.06 * i);
      c.beginPath(); c.moveTo(b[0] - w, y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.fillStyle = pal.face[0]; c.fill();
      c.beginPath(); c.moveTo(b[0], y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.fillStyle = pal.face[1]; c.fill();
      c.beginPath(); c.moveTo(b[0] - w, y0); c.lineTo(b[0], y1); c.lineTo(b[0] + w, y0); c.closePath(); c.stroke();
    }
    return;
  }
  const poplar = t.k === 'poplar', wk = poplar ? 0.11 : 0.3, seed = (t.x * 0.013 + t.z * 0.007) | 0;
  // 一团枝梢的淡影
  c.beginPath(); c.ellipse(b[0], b[1] - hp * (poplar ? 0.6 : 0.62), hp * wk * 1.1, hp * (poplar ? 0.36 : 0.3), 0, 0, TAU); c.fillStyle = rgba(pal.face[1], 0.32); c.fill();
  c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0], b[1] - hp);
  const nb = poplar ? 6 : 5;
  for (let i = 0; i < nb; i++) {
    const y = b[1] - hp * (0.28 + 0.6 * i / nb), d = (i % 2 ? 1 : -1) * hp * wk * (0.7 + 0.5 * hash(i, seed)), up = hp * (poplar ? 0.2 : 0.14);
    c.moveTo(b[0], y); c.lineTo(b[0] + d, y - up);
    if (!poplar) { c.moveTo(b[0] + d * 0.5, y - up * 0.5); c.lineTo(b[0] + d * 0.4, y - up * 1.3); }
  }
  c.stroke();
}

// 草垛：圆垛子，直径约 4 米、高 3.8 米，左亮右暗
function stack(c, V, k, pal) {
  const b = V.P([k.x, 0, k.z]), r = S(2) * k.s * V.z, h = S(3.8) * k.s * V.z * V.U[1], ry = r * V.F[1];
  c.lineWidth = LW(V, 0.8);
  const p = new Path2D(); p.moveTo(b[0] - r, b[1]); p.lineTo(b[0] - r, b[1] - h * 0.42); p.bezierCurveTo(b[0] - r, b[1] - h * 1.12, b[0] + r, b[1] - h * 1.12, b[0] + r, b[1] - h * 0.42); p.lineTo(b[0] + r, b[1]);
  p.ellipse(b[0], b[1], r, ry, 0, 0, Math.PI, false); p.closePath();
  c.fillStyle = pal.face[0]; c.fill(p);
  c.save(); c.clip(p); c.fillStyle = pal.face[1]; c.fillRect(b[0] + r * 0.15, b[1] - h * 1.2, r * 2, h * 1.6); c.restore();
  c.stroke(p);
  if (V.z > 0.2) { c.beginPath(); for (let i = 1; i < 4; i++) { const y = b[1] - h * 0.2 * i; c.moveTo(b[0] - r * 0.9, y + ry * 0.5); c.quadraticCurveTo(b[0], y + ry, b[0] + r * 0.9, y + ry * 0.5); } c.strokeStyle = pal.lineSoft; c.stroke(); c.strokeStyle = pal.line; }
}

// ---------- 人：1.7 米，穿着棉袄、戴棉帽。走路、站着、坐在自己带的小马扎上 ----------
// p: { x, z, seat 0→1, walk 步态相位, op, kid, fd: 朝向（xz 单位向量）}。坐下时膝盖朝着 fd 伸出去，背对镜头只看见肩背和帽子。
function figure(c, V, p, pal) {
  if (p.op <= 0.01) return;
  const k = p.kid ? 0.68 : 1, s = clamp(p.seat), st = 1 - s, fd = p.fd || [0, -1];
  const P = (f, y, side = 0) => V.P([p.x + (fd[0] * f - fd[1] * side) * M * k, y * M * k, p.z + (fd[1] * f + fd[0] * side) * M * k]);
  const px = M * k * V.z, sw = Math.sin(p.walk) * st;
  c.save(); c.globalAlpha *= p.op; c.fillStyle = pal.figure; c.strokeStyle = pal.figure; c.lineCap = 'round'; c.lineJoin = 'round';
  // 马扎：坐下以后只露出棉袄下摆底下两条短腿
  if (s > 0.5) {
    c.lineWidth = Math.max(0.5, 0.03 * px); c.beginPath();
    for (const sd of [-0.13, 0.13]) { const q = P(-0.08, 0, sd), r = P(0.06, 0.3, sd); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); }
    c.stroke();
  }
  const hipY = lerp(0.86, 0.36, s), shoY = lerp(1.40, 0.96, s), headY = lerp(1.56, 1.12, s), bob = st * Math.abs(Math.sin(p.walk)) * 0.02;
  // 腿：站着两条直腿走路；坐下膝盖朝前、小腿垂下，大半让身子挡着
  c.lineWidth = lerp(0.13, 0.11, s) * px;
  for (const side of [-0.08, 0.08]) {
    const sg = side > 0 ? 1 : -1;
    const hip = P(0, hipY, side), knee = P(lerp(0.1 * sw * sg, 0.3, s), lerp(0.46, 0.42, s), side), foot = P(lerp(0.22 * sw * sg, 0.34, s), 0.04, side);
    c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo(knee[0], knee[1]); c.lineTo(foot[0], foot[1]); c.stroke();
  }
  // 身子：棉袄，溜肩，下摆略宽
  const hemY = lerp(0.72, 0.3, s) + bob, sy = shoY + bob;
  const L0 = P(0, hemY, -0.25), L1 = P(0, sy - 0.08, -0.23), L2 = P(0, sy, -0.15), R2 = P(0, sy, 0.15), R1 = P(0, sy - 0.08, 0.23), R0 = P(0, hemY, 0.25);
  c.beginPath(); c.moveTo(...L0); c.lineTo(...L1); c.quadraticCurveTo(...P(0, sy, -0.22), ...L2); c.lineTo(...R2); c.quadraticCurveTo(...P(0, sy, 0.22), ...R1); c.lineTo(...R0); c.closePath(); c.fill();
  // 棉袄前后也有厚度：再立一片前后向的，侧身对着镜头时不会缩成一根棍
  c.beginPath(); c.moveTo(...P(-0.15, hemY, 0)); c.lineTo(...P(-0.13, sy - 0.04, 0)); c.lineTo(...P(0.13, sy - 0.04, 0)); c.lineTo(...P(0.17, hemY, 0)); c.closePath(); c.fill();
  // 头和棉帽：帽顶圆、两边耳扇垂下来
  const hd = P(0, headY + bob, 0), hr = 0.12 * px;
  c.beginPath(); c.arc(hd[0], hd[1], hr, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(hd[0], hd[1] - hr * 0.25, hr * 1.2, hr * 1.05, 0, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(hd[0] + hr * 1.15, hd[1] + hr * 0.55); c.lineTo(hd[0] - hr * 1.15, hd[1] + hr * 0.55); c.closePath(); c.fill();
  // 脖子：头和肩连上
  c.fillRect(hd[0] - hr * 0.55, hd[1], hr * 1.1, Math.max(1, (L2[1] - hd[1]) + 1));
  c.restore();
}

// ---------- 地面 ----------
function ground(c, V, pts2, fill, stroke) {
  c.beginPath(); pts2.forEach(([x, z], i) => { const p = V.P([x, 0, z]); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath();
  c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.stroke(); }
}
function stripPts(a, b, w) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * w / 2, nz = dx / l * w / 2; return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]; }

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

// ---------- 观众、搭台的人、白天的行人：段内秒 tau 时各在哪 ----------
function along(path, len, a) {
  let s = a * len;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (s <= l || i === path.length - 1) { const u = l ? clamp(s / l) : 1; return { x: lerp(p[0], q[0], u), z: lerp(p[1], q[1], u), d: l ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : [0, -1] }; }
    s -= l;
  }
}
function people(tau) {
  const out = [];
  for (const p of PEOPLE) {
    const t0 = p.end - p.walk, op = ramp(tau, t0, t0 + 0.4, EASE.sine);
    if (op <= 0) continue;
    const a = ramp(tau, t0, p.end, EASE.draw), q = along(p.path, p.len, a), seat = p.seat ? ramp(tau, p.end, p.end + 0.8, EASE.sine) : 0;
    // 到了以后转身：坐马扎的成排朝北对着布，站着的朝戏台；按角度转，不跳
    const sit = ramp(tau, p.end, p.end + 0.8, EASE.sine), aim = p.seat ? -Math.PI / 2 : Math.atan2(BOOTH.z - q.z, BOOTH.x - q.x);
    const a0 = Math.atan2(q.d[1], q.d[0]), da = ((aim - a0 + 3 * Math.PI) % TAU) - Math.PI, an = a0 + da * sit;
    const fd = [Math.cos(an), Math.sin(an)];
    out.push({ x: q.x, z: q.z, op, seat, walk: (a * p.len / M) * 4.6 + p.ph, kid: p.kid, fd });
  }
  for (const w of WORKERS) {
    const g = ramp(tau, 13.0, 14.0, EASE.draw), op = 1 - ramp(tau, 13.55, 14.05, EASE.sine);
    if (op > 0) { const x = lerp(w[0], w[2], g), z = lerp(w[1], w[3], g), d = [w[2] - w[0], w[3] - w[1]], l = Math.hypot(...d); out.push({ x, z, op, seat: 0, walk: g > 0 && g < 1 ? g * 9 : 0, fd: [d[0] / l, d[1] / l] }); }
  }
  for (const [i, w] of WALKERS.entries()) {
    const op = Math.min(ramp(tau, 4.5, 5.2, EASE.sine), 1 - ramp(tau, 12.4, 13.4, EASE.sine)); if (op <= 0) continue;
    const u = clamp((tau - 4.5) / 9), x = lerp(w[0], w[2], u), z = lerp(w[1], w[3], u), d = [w[2] - w[0], w[3] - w[1]], l = Math.hypot(...d);
    out.push({ x, z, op, seat: 0, walk: u * l / M * 4.6 + i, fd: [d[0] / l, d[1] / l], kid: i === 3 });
  }
  return out;
}

// ---------- 整张图 ----------
// o.dusk：0 白天 → 1 夜；o.screenK：亮子的亮度；o.tau：段内秒（搭台、窗、人）；o.fine：推到布面时的织纹参数；
// o.snow：雪的浓度；o.labels：地名的显示程度；o.board='dark' 时戏台的亮子换成一块不亮的黑板；
// o.clip = { at, near, far }：R1f 转到布的正面时，比对准点近 near 以上、远 far 以上的东西淡掉
// （正交镜头没有近裁面，不淡掉的话台前的房子会挡在布前头）。
export function drawTown(c, ctx, cam, o = {}) {
  const { dusk = 0, screenK = 0, tau = 0, fine = null, snow = 1, labels = 0, board = null, clip = null } = o;
  const V = view(cam), pal = palette(dusk), Wd = world(), t = ctx.t;
  c.fillStyle = pal.ground; c.fillRect(0, 0, W, H);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = pal.line;
  // 地面：田埂、河、护城河、路、街、场院
  c.save(); c.strokeStyle = pal.lineFaint; c.lineWidth = 1; c.beginPath();
  for (const [a, b] of Wd.ground.lines) { const p = V.P([a[0], 0, a[1]]), q = V.P([b[0], 0, b[1]]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
  c.stroke(); c.restore();
  c.lineWidth = LW(V, 1.1);
  for (const r of Wd.rivers) {
    ground(c, V, r.poly, pal.water, pal.line);
    // 河岸：外面再描一道淡线，像图上的双线河
    c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = 1; c.beginPath();
    for (const sd of [-1, 1]) r.pts.forEach((q, i) => { const a = r.pts[Math.min(r.pts.length - 1, i + 1)], b = r.pts[Math.max(0, i - 1)], l = Math.hypot(a[0] - b[0], a[1] - b[1]), o = sd * (r.w * 0.5 + S(9)); const p = V.P([q[0] - (a[1] - b[1]) / l * o, 0, q[1] + (a[0] - b[0]) / l * o]); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
    c.stroke(); c.restore();
    // 冰面上几道裂纹似的短线
    c.save(); c.strokeStyle = pal.lineSoft; c.lineWidth = 1; c.beginPath();
    r.pts.forEach((q, i) => { if (!i) return; const p0 = r.pts[i - 1]; for (let k = 1; k < 9; k++) { const u = k / 9, x = lerp(p0[0], q[0], u), z = lerp(p0[1], q[1], u), of = (hash(i * 11 + k, 51) - 0.5) * r.w * 0.55, l = r.w * 0.22; const a = V.P([x - l, 0, z + of]), b = V.P([x + l, 0, z + of]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } });
    c.stroke(); c.restore();
  }
  for (const q of Wd.moat) ground(c, V, q, pal.water, pal.lineSoft);
  for (const rd of Wd.roads) for (let i = 1; i < rd.pts.length; i++) ground(c, V, stripPts(rd.pts[i - 1], rd.pts[i], rd.w), pal.road, null);
  for (const q of Wd.ground.road) ground(c, V, q, pal.road, null);
  for (const q of Wd.ground.yard) ground(c, V, q, pal.yard, pal.lineSoft);
  // 桥：路面压过冰面，两边一道栏杆
  c.lineWidth = LW(V, 0.9);
  for (const br of Wd.bridges) {
    const l = Math.hypot(...br.dir), u = [br.dir[0] / l, br.dir[1] / l], n = [-u[1], u[0]], hs = br.span / 2;
    const A = [br.at[0] - u[0] * hs, br.at[1] - u[1] * hs], B = [br.at[0] + u[0] * hs, br.at[1] + u[1] * hs];
    ground(c, V, stripPts(A, B, br.w * 1.1), pal.road, pal.line);
    c.beginPath();
    for (const sg of [-1, 1]) { const o2 = br.w * 0.55 * sg, p = V.P([A[0] + n[0] * o2, S(1), A[1] + n[1] * o2]), q = V.P([B[0] + n[0] * o2, S(1), B[1] + n[1] * o2]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
    c.stroke();
  }

  // 立着的东西：按深度从远到近
  const items = [];
  const cull = (x, z, rad, hgt) => { const p = V.P([x, 0, z]), r = rad * V.z + 6, up = hgt * V.z * V.U[1]; return p[0] > -r && p[0] < W + r && p[1] + r > 0 && p[1] - up - r < H; };
  const dAt = clip ? V.depth(clip.at) : 0;
  const fade = (x, z) => {
    if (!clip) return 1;
    const d = dAt - V.depth([x, 0, z]);
    return d > 0 ? 1 - ramp(d, clip.near, clip.near * 1.35 + S(1), EASE.sine) : 1 - ramp(-d, clip.far, clip.far * 1.6, EASE.sine);
  };
  const push = (x, z, k, it, rad, hgt) => { if (!cull(x, z, rad, hgt)) return; const a = fade(x, z); if (a > 0.004) items.push([V.depth([x, 0, z]), k, it, a]); };
  for (const b of Wd.blds) push((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 'h', b, Math.max(b.x1 - b.x0, b.z1 - b.z0), b.h + b.r + S(1.5));
  for (const w of Wd.walls) { const [a, b] = w.box; push((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 'y', w, Math.max(b[0] - a[0], b[2] - a[2]), b[1]); }
  for (const p of Wd.posts) { const [a, b] = p.box; push((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 'o', p, S(1), b[1]); }
  for (const p of Wd.piles) { const [a, b] = p.box; push((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 'l', p, Math.max(b[0] - a[0], b[2] - a[2]), b[1]); }
  for (const tr of Wd.trees) push(tr.x, tr.z, 't', tr, tr.h * 0.35, tr.h);
  for (const k of Wd.stacks) push(k.x, k.z, 's', k, S(2.5), S(4));
  for (const sg of Wd.segs) { const m = wallPt(sg.side, (sg.t0 + sg.t1) / 2, 0, 0); push(m[0], m[2], 'w', sg, Math.abs(sg.t1 - sg.t0), S(7)); }
  for (const k of Wd.corners) push(k.x, k.z, 'c', k, S(9), S(8));
  for (const g of Wd.gates) { const m = wallPt(g.side, 0, 0, 0); push(m[0], m[2], 'g', g, S(12), S(13)); }
  push(BOOTH.x, BOOTH.z - BOOTH.deep / 2, 'b', null, S(4), S(3.5));
  for (const p of people(tau)) push(p.x, p.z, 'p', p, S(1), S(1.8));
  items.sort((A, B) => B[0] - A[0]);
  const glows = [];
  for (const [, k, it, a] of items) {
    c.strokeStyle = pal.line; c.globalAlpha = a;
    if (k === 'h') building(c, V, it, pal, tau, glows, a);
    else if (k === 'y') yardWall(c, V, it, pal);
    else if (k === 'o') { c.lineWidth = LW(V, 0.8); box(c, V, it.box[0], it.box[1], pal, pal.wood); }
    else if (k === 'l') woodpile(c, V, it, pal);
    else if (k === 't') tree(c, V, it, pal);
    else if (k === 's') stack(c, V, it, pal);
    else if (k === 'w') wallSeg(c, V, it, pal);
    else if (k === 'c') corner(c, V, it, pal);
    else if (k === 'g') gate(c, V, it, pal);
    else if (k === 'b') stage(c, V, pal, { K: screenK, t, tau, fine, board });
    else if (k === 'p') figure(c, V, it, pal);
  }
  c.globalAlpha = 1;
  // 窗光：一小团加在窗上，窗前地上一小摊
  for (const [p3, on, n] of glows) {
    const p = V.P(p3), r = S(1.5) * V.z;
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); g.addColorStop(0, rgba(C.lampHot, 0.45 * on)); g.addColorStop(1, rgba(C.lampDeep, 0));
    c.fillStyle = g; c.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r); c.restore();
    pool(c, V, p3[0] + n[0] * S(1.8), p3[2] + n[2] * S(1.8), S(2.4), 0.35 * on);
  }
  // 地名：白天在图上标几处
  if (labels > 0) {
    c.save(); c.globalAlpha = labels; c.fillStyle = pal.line; c.font = `24px ${FONT.kai}`; c.textAlign = 'center';
    for (const r of Wd.rivers) { const q = r.pts[r.name === '通肯河' ? 3 : 4], p = V.P([q[0] + r.w * 1.6, 0, q[1] - r.w * 1.6]); c.fillText(r.name, p[0], p[1]); }
    const p = V.P(wallPt('S', 0, 0, 13.5)); c.fillText('双龙城', p[0], p[1] - 16);
    c.restore();
  }
  snowfall(c, t, dusk > 0.5 ? C.bone : mixHex(C.bone, C.ink, lerp(0.32, 0, dusk * 2)), 0.75 * snow);
  return V;
}
