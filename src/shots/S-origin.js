// 二 · 源流（S1–S4）：这门戏怎么到的黑龙江。
// 一幅简化的中国地图，四镜走完一条路：
//   S1 各地的皮影名称一个一个点亮，只亮名字，不分先后、不排优劣。
//   S2 北方的点向冀东收拢成一点，南方两派留在原处。
//   S3 三条通道从冀东出去，一路向北，三省跟着亮起来。
//   S4 三省同色，黑龙江再亮，镜头推下去落到望奎。
// 年份一律不出画面：各地说法不一，片里只给先后（镜头表 S4 的 note2）。
// 地图数据在 src/art/map-S.js，那边只写经纬度，投影与画布换算都在本文件之外。
import { clamp, lerp, ramp, win, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label } from '../engine/paint.js';
import { shotStarts, seqById } from '../plan.js';
import { RINGS, NE, NE_LABELS, EAST, PLACES, ROUTES, GATES, PICK, proj } from '../art/map-S.js';

const SEQ = seqById('S'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// ---------- 路径 ----------
const path = (pts, close = true) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); if (close) p.closePath(); return p; };
const P = (lon, lat) => proj(lon, lat);

// 投影后的几何只算一次
// 数据已经是画布坐标，proj 只是留着给需要补经纬度的时刻用
const RS = RINGS;                                  // 全部省的环（陆地与国界都逐环画）
const NE_P = { liao: NE.liao, jilin: NE.jilin, heilong: NE.heilong };
const EAST_P = EAST;
const PT = PLACES;
const RT = ROUTES;
void P;

// ---------- 地图底板 ----------
// o.xf = [cx, cy, k] 是推镜头：先把整个地图缩放 k 倍，再让 (cx, cy) 落到画面中心。
// o.over(c, k) 在同一个坐标系里画覆盖层（点、名字、路线），k 传出去好把线宽除回去。
// 取景只看主体：南海那些小岛在图上是点缀，把它们算进包围盒会把大陆顶到画面上半部
const MAIN = RS.filter(rg => Math.min(...rg.map(q => q[1])) < 880);
const FIT = pad => {
  const xs = MAIN.flatMap(rg => rg.map(p => p[0])), ys = MAIN.flatMap(rg => rg.map(p => p[1]));
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k: Math.min(W / (x1 - x0), H / (y1 - y0)) };
};
function drawMap(c, o = {}) {
  const { xf = null, land = 1, outline = 1, province = 0, provHi = 0, over = null } = o;
  const f = xf ? { cx: xf[0], cy: xf[1], k: xf[2] } : FIT(150);
  const k = f.k, L = px => px / k;
  c.save();
  // 地图中心略高于画面中心，底下给字幕留一条
  c.translate(CX - f.cx * k, H * 0.47 - f.cy * k); c.scale(k, k);
  // 陆地：比底色亮一档的暖色，从西到东微微提亮，好让轮廓立起来
  if (land > 0) {
    c.save(); c.globalAlpha *= land;
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1a1510'); g.addColorStop(0.6, C.night2); g.addColorStop(1, '#231c14');
    c.fillStyle = g; RS.forEach(rg => c.fill(path(rg)));
    c.restore();
  }
  if (outline > 0) {
    c.save(); c.globalAlpha *= outline;
    c.strokeStyle = rgba(C.bone, 0.42); c.lineWidth = L(1.5); c.lineJoin = 'round'; RS.forEach(rg => c.stroke(path(rg)));
    c.restore();
  }
  // 三省：S3 起填色，S4 亮到琥珀。三省用同一个色，黑龙江再亮一点由 extra 加强。
  // 裁进国界里，免得填色越出海岸线。
  if (province > 0) {
    c.save();
    const fill = (pts2, extra) => {
      c.fillStyle = C.night2; c.globalAlpha = province; c.fill(path(pts2));
      c.globalAlpha = 1; c.fillStyle = rgba(C.lamp, clamp((0.15 + extra) * province)); c.fill(path(pts2));
    };
    const fillR = (rgs, extra) => rgs.forEach(rg => { c.globalAlpha = province; c.fillStyle = C.night2; c.fill(path(rg)); c.globalAlpha = clamp((0.15 + extra) * province); c.fillStyle = rgba(C.lamp, 1); c.fill(path(rg)); });
    fillR(NE_P.liao, 0); fillR(NE_P.jilin, 0); fillR(NE_P.heilong, 0.24 * provHi);
    c.globalAlpha = province * 0.7;
    c.strokeStyle = rgba(C.lamp, 0.5 + 0.35 * provHi); c.lineWidth = L(1.4);
    c.stroke(path(RS.find(rg => rg.length > 100 && rg.some(q => q[1] > 300)), false));
    c.restore();
  }
  if (over) over(c, L);
  c.restore();
}

// ---------- 点与名字 ----------
// appear：0→1 的点亮。点亮是一下子亮起来再落定，不渐变，像被敲了一下。
function pin(c, L, p, u, o = {}) {
  if (u <= 0) return;
  const { r = 6.5, color = C.lamp, ring = 0, name = null, dx = 0, dy = 0, align = 'left', size = 24, nameColor = C.bone, nameAlpha = 1 } = o;
  const pop = 1 + 0.9 * (1 - EASE.settle(clamp(u * 2.2)));
  c.save();
  c.fillStyle = rgba(color, 0.16 * u);
  c.beginPath(); c.arc(p[0], p[1], r * 2.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(p[0], p[1], r * pop, 0, Math.PI * 2); c.fill();
  if (ring > 0) { c.globalAlpha = ring; c.strokeStyle = rgba(color, 0.75); c.lineWidth = L(2); c.beginPath(); c.arc(p[0], p[1], lerp(r * 2, r * 9, 1 - ring), 0, Math.PI * 2); c.stroke(); }
  c.restore();
  if (name && u > 0.4) {
    const t = EASE.settle(clamp((u - 0.4) / 0.5));
    text(c, name, p[0] + dx, p[1] + dy, { size, color: nameColor, align, alpha: nameAlpha * t, tracking: 0.06 });
  }
}

// 引线：名字排成一列摆在空处，点回自己的点。细、短，接在名字靠点的那一侧，
// 不压到字上，也不抢名字。a 跟着名字一起淡入。
function lead(g, L, o, a) {
  const ld = o.lead, gap = 9;
  const ex = ld.align === 'right' ? ld.lx + gap : ld.lx - gap;
  g.save();
  g.globalAlpha = a * 0.5;
  g.strokeStyle = rgba(C.bone, 0.6); g.lineWidth = L(1.1); g.lineCap = 'round';
  g.beginPath(); g.moveTo(o.p[0], o.p[1]); g.lineTo(ex, ld.ly); g.stroke();
  g.restore();
}

// ---------- S1 各地的皮影 ----------
function drawS1(c, tau) {
  const d = 11;                                                      // 设计时长，不是 plan.js 里的实际时长
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  drawMap(c, { land: ramp(tau, 0.0, 1.2, EASE.sine), outline: ramp(tau, 0.2, 1.4, EASE.sine) });
  drawMap(c, {
    land: 0, outline: 0, over: (g, L) => {
      // 引线先画，点压在线头上；只在名字开始长出来时一起出现
      PT.forEach((o, i) => {
        if (!o.lead) return;
        const t0 = PICK.first + PICK.step * i;
        const u = ramp(tau, t0, t0 + 0.22, EASE.enter);
        if (u <= 0.4) return;
        lead(g, L, o, EASE.settle(clamp((u - 0.4) / 0.5)));
      });
      PT.forEach((o, i) => {
        const t0 = PICK.first + PICK.step * i;
        const u = ramp(tau, t0, t0 + 0.22, EASE.enter);
        if (u <= 0) return;
        const name = o.lead
          ? { dx: o.lead.lx - o.p[0], dy: o.lead.ly - o.p[1], align: o.lead.align }
          : { dx: o.dx, dy: o.dy, align: o.align };
        pin(g, L, o.p, u, { name: o.n, ...name, nameColor: C.bone });
      });
    },
  });
  text(c, tx('S1', 'a'), CX, 1006, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 9.6, d - 0.2, 0.4) });
}

// ---------- S2 共同的源头 ----------
// 北方的点向冀东走，南方两派留在原处。收拢用各自的缓动，末尾汇成一点。
function drawS2(c, tau) {
  const d = 9;
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  drawMap(c, { land: 1, outline: 1 });
  const conv = ramp(tau, 0.6, 4.4, EASE.draw);
  drawMap(c, {
    land: 0, outline: 0, over: (g, L) => {
      PT.forEach((o) => {
        const away = o.south ? 0 : conv;               // 南方两派不动
        const p = [lerp(o.p[0], EAST_P[0], away), lerp(o.p[1], EAST_P[1], away)];
        pin(g, L, p, 1, { name: o.south ? o.n : null, dx: o.dx, dy: o.dy, align: o.align, color: o.south ? rgba(C.lamp, 0.75) : C.lamp });
      });
      // 走过的痕迹：北方的点各画一条淡线，收拢时才看得见方向
      g.save(); g.globalAlpha = 0.22 * ramp(tau, 0.6, 1.6, EASE.sine); g.strokeStyle = rgba(C.lamp, 0.5); g.lineWidth = L(1);
      PT.filter(o => !o.south).forEach(o => { g.beginPath(); g.moveTo(o.p[0], o.p[1]); g.lineTo(lerp(o.p[0], EAST_P[0], conv), lerp(o.p[1], EAST_P[1], conv)); g.stroke(); });
      g.restore();
      // 汇成的那一点
      const merged = ramp(tau, 4.0, 4.6, EASE.settle);
      if (merged > 0) {
        pin(g, L, EAST_P, merged, { r: 9, ring: 1 - ramp(tau, 4.6, 5.6, EASE.sine) });
        text(g, '滦州 · 乐亭 · 唐山', EAST_P[0], EAST_P[1] - 40, { size: 34, color: C.lamp, align: 'center', tracking: 0.08, alpha: ramp(tau, 4.8, 5.8, EASE.sine) });
      }
    },
  });
  text(c, tx('S2', 'a'), CX, 976, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 0.8, 6.4, 0.4) });
  label(c, tx('S2', 'src'), CX, 1024, { size: 17, color: C.boneSoft, align: 'center', alpha: win(tau, 6.6, d - 0.2, 0.4) });
}

// ---------- S3 闯关东 ----------
// 三条线从冀东出去，一路向北。线过处三省亮一档，出口名挂在线头上。
function drawS3(c, tau) {
  const d = 11;
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const prov = ramp(tau, 1.6, 4.0, EASE.draw);
  drawMap(c, { land: 1, outline: 1, province: prov * 0.9, over: (g, L) => {
    // 关内这一点留着：所有线都从这里出去
    pin(g, L, EAST_P, 1, { r: 7, color: C.lamp });
    RT.forEach((r, i) => {
      const front = ramp(tau, 1.2 + i * 0.22, 4.0 + i * 0.22, EASE.draw);
      if (front <= 0) return;
      const n = r.p.length, end = front * (n - 1), whole = Math.floor(end), frac = end - whole;
      const pts = r.p.slice(0, whole + 1).map(q => [...q]);
      if (whole < n - 1 && pts.length) pts.push([lerp(r.p[whole][0], r.p[whole + 1][0], frac), lerp(r.p[whole][1], r.p[whole + 1][1], frac)]);
      g.save();
      g.strokeStyle = rgba(C.lamp, 0.85); g.lineWidth = L(3.4); g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); pts.forEach((q, j) => (j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
      g.globalAlpha = 0.35; g.lineWidth = L(9); g.stroke();
      g.restore();
      // 线头上一点亮
      const tip = pts[pts.length - 1];
      if (tip && front < 1) { g.save(); g.globalAlpha = 0.7; g.fillStyle = rgba(C.lampHot, 0.9); g.beginPath(); g.arc(tip[0], tip[1], L(5), 0, Math.PI * 2); g.fill(); g.restore(); }
    });
    // 出口名：线走到哪一个点，哪一个名字亮
    GATES.forEach(G => {
      const ri = G.route, r = RT[ri], gi = RT[ri].gateIdx, at = 1.2 + ri * 0.22 + (gi / (r.p.length - 1)) * 2.8;
      const q = r.p[gi];
      label(g, G.n, q[0] + G.dx, q[1] + G.dy, { size: 17, color: rgba(C.lamp, 0.85), align: G.align, alpha: ramp(tau, at, at + 0.6, EASE.sine) });
    });
    NE_LABELS.forEach(o => { const q = o.p; text(g, o.n, q[0], q[1], { size: 26, color: rgba(C.bone, 0.5), align: 'center', tracking: 0.1, alpha: prov }); });
  } });
  text(c, tx('S3', 'a'), CX, 952, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 0.8, 6.2, 0.4) });
  text(c, tx('S3', 'b'), CX, 1006, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 6.4, d - 0.2, 0.4) });
}

// ---------- S4 三省与望奎 ----------
// 三省同色 → 黑龙江再亮 → 点出望奎 → 推近落定。推镜头用对数插值，越推越快才不闷。
function drawS4(c, tau) {
  const d = 11;
  const HLT = proj(126.60, 45.80), WK = proj(126.50, 46.80);
  const push = ramp(tau, 5.4, 9.4, EASE.draw);
  const base = FIT(150), zk = base.k * Math.pow(2.4, push);
  const xf = [lerp(base.cx, WK[0], push), lerp(base.cy, WK[1], push), zk];
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const prov = ramp(tau, 0.4, 1.6, EASE.draw);
  drawMap(c, {
    xf, land: 1, outline: 1, province: prov, provHi: ramp(tau, 2.6, 4.0, EASE.draw),
    over: (g, L) => {
      const s = L(1);                                  // 推近后点与名字仍按屏幕大小画
      // 辽南、龙江两点：论先后，黑龙江晚于辽南
      const pulse = win(tau, 3.0, 6.2, 0.5, EASE.sine);
      if (pulse > 0) { pin(g, L, proj(122.40, 39.90), 1, { r: 6 * s, color: rgba(C.bone, 0.7) }); pin(g, L, HLT, 1, { r: 6 * s, color: rgba(C.bone, 0.7) }); }
      // 望奎：点一下，露出名字，然后镜头落上去
      const wk = ramp(tau, 5.0, 5.4, EASE.enter);
      if (wk > 0) pin(g, L, WK, wk, { r: 9 * s, ring: 1 - ramp(tau, 5.4, 6.6, EASE.sine), color: C.lampHot, name: '望奎', dx: 22 * s, dy: -20 * s, align: 'left', size: 30 * s, nameAlpha: ramp(tau, 6.2, 7.0, EASE.sine) });
    },
  });
  // 三省上面那句
  const la = win(tau, 1.8, 4.6, 0.5, EASE.sine);
  const MID = NE_P.heilong[0][Math.floor(NE_P.heilong[0].length / 2)];
  if (la > 0) text(c, '彼此差异不大', MID[0], MID[1] + 6, { size: 30, color: rgba(C.lamp, 0.9), align: 'center', tracking: 0.08, alpha: la * (1 - ramp(tau, 5.0, 5.8, EASE.sine)) });
  text(c, tx('S4', 'a'), CX, 890, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 2.0, 6.0, 0.4) });
  text(c, tx('S4', 'b'), CX, 948, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 6.4, d - 0.2, 0.4) });
}

// 重排后每镜都短了（S1 11→8、S2 9→6、S3 11→6、S4 11→6），下面四个函数收到的秒数还是按设计时长写的，
// 所以在入口把镜内秒还原成设计秒：动画快慢不变、只是被压缩，末帧仍是设计末帧，不会半路截断。
const K = { S1: 11 / 8, S2: 9 / 6, S3: 11 / 6, S4: 11 / 6 };
export function drawS(c, tau, ctx) {
  void ctx;
  if (tau < T.S2) return drawS1(c, tau * K.S1);
  if (tau < T.S3) return drawS2(c, (tau - T.S2) * K.S2);
  if (tau < T.S4) return drawS3(c, (tau - T.S3) * K.S3);
  return drawS4(c, (tau - T.S4) * K.S4);
}
