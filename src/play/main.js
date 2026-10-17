// 「你来耍签」：全屏一块被灯照透的亮子，一个望奎影人站在布上，观众自己耍。
//   拖签：画面底下露出三根签的下端，拖哪根，哪根的上端就带着影人走（物理在 rig.js）。
//   离布远近：滑块、滚轮或双指把影人往灯那边拉，optics 算放大和半影，Projector 投到布上。
//   换头：点影人的头或「换头」，在生旦净丑四类角的头茬之间换，影身不动。
// 坐标：逻辑画幅 W×H（同片子）。屏幕 CSS 像素 = 逻辑 × k + (tx, ty)；画布按 dpr 放大。
import { clamp, lerp, EASE } from '../engine/time.js';
import { C, W, H, FONT, rgba } from '../engine/tokens.js';
import { cloth, flame, optics, Projector } from '../engine/light.js';
import { reset, apply } from '../engine/paint.js';
import { LAMP, STAND, POSE_STAND, ROD_FOOT, rod, project } from '../art/stage.js';
import { rodAnchors } from '../puppet/wusheng.js';
import { ROLES, ROLE_ORDER, SHENG, solveT, drawT } from '../puppet/roles.js';
import { Rig, sideOf } from './rig.js';
import { TXT } from './text.js';

const KEYS = ['neck', 'handFront', 'handBack'], D_MAX = 0.5;
// 这一页的站位：灯焰宽同片子（LAMP.s），灯的垂足落在影人腰上、影人比片子小一号，
// 拉到 d = 0.5（m = 2）时影子绕腰放大一倍，头还在画面里。片子里灯在影人左上方，那是为了构图。
const LAMPP = { x: 1200, y: 650, s: LAMP.s }, STANDP = { x: 1236, y: 1000, s: 0.6 }, STAGE_X = 1230;
const $ = s => document.querySelector(s);

// ---------- 页面：颜色和字只从 tokens 取 ----------
const root = document.documentElement.style;
for (const [k, v] of Object.entries({ night: C.night, ink: C.ink, inkSoft: C.inkSoft, cloth: C.cloth, clothMid: C.clothMid })) root.setProperty('--' + k, v);
root.setProperty('--kai', FONT.kai); root.setProperty('--mono', FONT.mono);
$('#title').textContent = TXT.title; $('#hint').textContent = TXT.hint;
$('#near').textContent = TXT.near; $('#far').textContent = TXT.far; $('#swap').textContent = TXT.swapBtn;

const cv = $('#c'), c = cv.getContext('2d'), slider = $('#d'), read = $('#read'), cap = $('#cap');
const rig = new Rig(STANDP);

// ---------- 视口：横屏装下整幅 1920×1080；竖屏至少装下影人和三根签那一片（宽 760），底边对齐 ----------
let vw, vh, dpr, k, tx, ty, vis, P;
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(1.5, devicePixelRatio || 1);
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  const Wn = clamp((vw / vh) * H, 760, W), cx = lerp(STAGE_X, W / 2, (Wn - 760) / (W - 760));
  k = Math.min(vw / Wn, vh / H); tx = vw / 2 - cx * k; ty = vh - H * k;
  vis = [-tx / k, -ty / k, vw / k, vh / k];
  P = new Projector(cv.width, cv.height);
  rig.bounds = [vis[0] + 150, 400, vis[0] + vis[2] - 150, 620];
}
const toLogical = (x, y) => [(x - tx) / k, (y - ty) / k];
const toCSS = p => [p[0] * k + tx, p[1] * k + ty];

// ---------- 状态 ----------
let dT = 0, dS = 0, role = 0, prevRole = 0, swapAt = -9, touched = false, last = null, now = 0;
let L = { x: LAMPP.x, y: LAMPP.y }, m = 1, view = null;    // 上一帧的灯位、放大、各根签的端点（命中检测用）
const rods = {};
{
  // 签的方向和长短照片子：片子站位下「着力点 → 下端」的向量，按比例缩
  const A = rodAnchors(rig.M), A0 = rodAnchors(solveT(SHENG, { x: STAND.x, y: STAND.y, s: STAND.s, a: POSE_STAND })), q = STANDP.s / STAND.s;
  for (const key of KEYS) rods[key] = { mode: 'held', V: [(ROD_FOOT[key][0] - A0[key][0]) * q, (ROD_FOOT[key][1] - A0[key][1]) * q], ptr: null, off: null, footOff: null, phi: 0, phiV: 0, len: 0, id: null };
}

// ---------- 输入 ----------
const ptrs = new Map();     // pointerId → { kind: 'rod'|'head'|'pinch', key, x, y, x0, y0 }
let pinch = null;
const hitR = () => Math.max(34, 26 / k);
function hitRod(p) {
  if (!view) return null;
  let best = null;
  for (const key of KEYS) {
    if (rods[key].id !== null) continue;
    const { top, foot } = view.rods[key], dx = foot[0] - top[0], dy = foot[1] - top[1];
    const u = clamp(((p[0] - top[0]) * dx + (p[1] - top[1]) * dy) / (dx * dx + dy * dy));
    if (u < 0.22) continue;     // 上段让给头
    const q = [top[0] + dx * u, top[1] + dy * u], e = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (e < hitR() && (!best || e < best.e)) best = { key, e };
  }
  return best && best.key;
}
const hitHead = p => view && Math.hypot(p[0] - view.head[0], p[1] - view.head[1]) < view.headR;

cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  const p = toLogical(e.clientX, e.clientY), key = hitRod(p);
  cv.setPointerCapture(e.pointerId);
  if (key) {
    const R = rods[key], { top, foot } = view.rods[key];
    R.id = e.pointerId; R.mode = key === 'neck' ? 'held' : 'drag'; R.ptr = p;
    R.off = [top[0] - p[0], top[1] - p[1]]; R.footOff = [foot[0] - p[0], foot[1] - p[1]];
    rig.grab(key); touched = true;
    ptrs.set(e.pointerId, { kind: 'rod', key });
  } else if (hitHead(p)) ptrs.set(e.pointerId, { kind: 'head', x0: e.clientX, y0: e.clientY });
  else {
    ptrs.set(e.pointerId, { kind: 'pinch', x: e.clientX, y: e.clientY });
    const ps = [...ptrs.values()].filter(q => q.kind === 'pinch');
    if (ps.length === 2) pinch = { d0: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), v0: dT };
  }
});
cv.addEventListener('pointermove', e => {
  const q = ptrs.get(e.pointerId), p = toLogical(e.clientX, e.clientY);
  if (!q) { cv.style.cursor = hitRod(p) ? 'grab' : hitHead(p) ? 'pointer' : 'default'; return; }
  if (q.kind === 'rod') rods[q.key].ptr = p;
  else if (q.kind === 'pinch') {
    q.x = e.clientX; q.y = e.clientY;
    const ps = [...ptrs.values()].filter(r => r.kind === 'pinch');
    if (pinch && ps.length === 2) setD(pinch.v0 + (Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) - pinch.d0) / 600);
  }
});
function up(e) {
  const q = ptrs.get(e.pointerId); if (!q) return;
  ptrs.delete(e.pointerId);
  if (q.kind === 'rod') {
    const R = rods[q.key]; R.id = null; R.ptr = null; rig.release(q.key);
    if (sideOf(q.key)) {
      const { top, foot } = view.rods[q.key];
      R.mode = 'free'; R.len = Math.hypot(foot[0] - top[0], foot[1] - top[1]); R.phi = Math.atan2(foot[0] - top[0], foot[1] - top[1]); R.phiV = 0;
    }
  } else if (q.kind === 'head') { if (e.type === 'pointerup' && Math.hypot(e.clientX - q.x0, e.clientY - q.y0) < 12) swapHead(); }
  else pinch = null;
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); setD(dT + e.deltaY * 0.0006); }, { passive: false });
slider.max = D_MAX;
slider.addEventListener('input', () => { dT = +slider.value; });
function setD(v) { dT = clamp(v, 0, D_MAX); slider.value = dT; }
$('#swap').addEventListener('click', swapHead);
let capTimer = 0;
function swapHead() {
  prevRole = role; role = (role + 1) % ROLE_ORDER.length; swapAt = now;
  cap.textContent = `${TXT.roles[ROLE_ORDER[role]]}　${TXT.swap}`; cap.classList.add('on');
  clearTimeout(capTimer); capTimer = setTimeout(() => cap.classList.remove('on'), 3200);
}
addEventListener('resize', layout);

// ---------- 一帧 ----------
// 头茬换下来往上提、新头茬落下；整串头茬的矩阵一起平移
function lift(T, M, dy) { if (!dy) return M; const out = { ...M }; for (const key of T.headSet) { const q = [...M[key]]; q[5] += dy; out[key] = q; } return out; }

function frame(ms) {
  now = ms / 1000; const dt = last === null ? 0 : clamp(now - last, 0, 0.1); last = now;
  dS += (dT - dS) * (1 - Math.exp(-dt * 12)); if (Math.abs(dT - dS) < 1e-4) dS = dT;
  const f = flame(now); L = { x: LAMPP.x + f.dx, y: LAMPP.y + f.dy };
  const o = optics(1, dS, LAMPP.s); m = o.m;
  // 签头要去的地方：屏上（布上）的点，按 m 反投回影人平面
  for (const key of KEYS) { const R = rods[key]; if (R.ptr) rig.aim(key, [L.x + (R.ptr[0] + R.off[0] - L.x) / m, L.y + (R.ptr[1] + R.off[1] - L.y) / m]); }
  rig.step(dt, now);

  reset(c);
  const K = k * dpr, TX = tx * dpr, TY = ty * dpr;
  c.setTransform(K, 0, 0, K, TX, TY);
  // 布的亮斑半径同片子；竖屏画面高，放大到最远的角落在中间调上，左上角的字还压得住
  const far = Math.max(...[[vis[0], vis[1]], [vis[0] + vis[2], vis[1]], [vis[0], vis[1] + vis[3]], [vis[0] + vis[2], vis[1] + vis[3]]].map(([x, y]) => Math.hypot(x - L.x, y - L.y)));
  cloth(c, L.x, L.y, f.k, vis, { spread: Math.max(1.15 * 0.62 * Math.hypot(W, H), 1.2 * far) / (0.62 * Math.hypot(vis[2], vis[3])) });

  // 影人：生的影身 + 当前角的头茬，画进透过率层，再按 m、w 投到布上。离布越远颜色越灰
  const g = P.begin(1); g.setTransform(K, 0, 0, K, TX, TY);
  const color = 1 - 0.75 * clamp(dS / D_MAX), M = rig.M;
  drawT(g, SHENG, M, { only: 'body', color });
  const u = clamp((now - swapAt) / 0.5), showing = u < 0.5 ? prevRole : role, T = ROLES[ROLE_ORDER[showing]];
  const dy = u >= 1 ? 0 : u < 0.5 ? -110 * EASE.lift(u * 2) : -110 * (1 - EASE.settle((u - 0.5) * 2));
  const MH = lift(T, solveT(T, rig.pose), dy);
  drawT(g, T, MH, { only: 'head', color, ribbon: rig.ribbon, orn: { ribbon: 1 }, alpha: u >= 1 ? 1 : u < 0.5 ? 1 - 0.7 * u * 2 : 0.3 + 0.7 * (u - 0.5) * 2 });
  P.project(c, { lx: L.x + TX / K, ly: L.y + TY / K, m, w: o.w, scale: K });

  // 签：上端是着力点在布上的像，下端伸出画面底边
  c.setTransform(K, 0, 0, K, TX, TY);
  const A = rodAnchors(M), out = {}, wk = Math.max(1, 0.55 / k);
  for (const key of KEYS) {
    const R = rods[key], top = project(A[key], m, L);
    let foot;
    if (R.mode === 'drag' && R.ptr) foot = [R.ptr[0] + R.footOff[0], R.ptr[1] + R.footOff[1]];
    else if (R.mode === 'free') {
      const w = Math.PI * 2 * 0.7, z = 0.25, a = -w * w * R.phi - 2 * z * w * R.phiV;
      R.phiV += a * dt; R.phi += R.phiV * dt;
      foot = [top[0] + R.len * Math.sin(R.phi), top[1] + R.len * Math.cos(R.phi)];
    } else foot = [top[0] + R.V[0], top[1] + R.V[1]];
    // 签往上举时下端会进到画面里；签比画面长，顺着方向接到底边以外
    const yEnd = vis[1] + vis[3] + 40;
    if (foot[1] > top[1] + 1 && foot[1] < yEnd) { const u = (yEnd - top[1]) / (foot[1] - top[1]); foot = [top[0] + (foot[0] - top[0]) * u, yEnd]; }
    rod(c, top, foot, { w0: 5 * wk, w1: 11 * wk });
    out[key] = { top, foot };
  }
  // 握处：每根签离底边不远处一个小圈，没人碰过之前轻轻闪
  const yb = vis[1] + vis[3] - 64 / k, ring = touched ? 0.22 : 0.3 + 0.22 * Math.sin(now * 3.2);
  c.save(); c.strokeStyle = rgba(C.ink, ring); c.lineWidth = 2 / k;
  for (const key of KEYS) {
    const { top, foot } = out[key]; if (foot[1] <= top[1]) continue;
    const uu = clamp((yb - top[1]) / (foot[1] - top[1])), x = lerp(top[0], foot[0], uu), y = lerp(top[1], foot[1], uu);
    out[key].grip = [x, y];
    c.beginPath(); c.arc(x, y, 15 / k, 0, Math.PI * 2); c.stroke();
  }
  c.restore();

  // 头的位置（点头换头茬）
  const hb = T.headBox, hc = project(apply(MH.head, [(hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2]), m, L);
  view = { rods: out, head: hc, headR: 0.45 * Math.max(hb[2] - hb[0], hb[3] - hb[1]) * rig.s * m };

  const txt = `d  ${dS.toFixed(2)} D\nm = D/(D−d)    ${o.m.toFixed(2)}\nw = s·d/(D−d)  ${o.w.toFixed(1)}`;
  if (read.textContent !== txt) read.textContent = txt;
  requestAnimationFrame(frame);
}

// ---------- 给 tools/play-shot.mjs 的钩子：各处在屏幕上的 CSS 坐标、当前读数 ----------
window.__play = {
  ready: false,
  grip: key => toCSS(view.rods[key].grip || view.rods[key].foot),
  head: () => toCSS(view.head),
  state: () => ({ d: dS, m, role: ROLE_ORDER[role], arms: Object.fromEntries(Object.entries(rig.arm).map(([sd, a]) => [sd, { mode: a.mode, u: a.u, f: a.f }])), neck: rig.neck, rot: rig.rot }),
};

layout();
const fontURL = window.__FONT_URL || new URL('fonts/wenkai-subset.woff2', document.baseURI).href;
new FontFace('LXGW WenKai', `url(${fontURL})`).load().then(ff => document.fonts.add(ff)).catch(() => {}).finally(() => {
  requestAnimationFrame(ms => { frame(ms); requestAnimationFrame(() => { window.__play.ready = true; }); });
});
