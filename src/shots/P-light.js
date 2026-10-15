// 一 · 光路（P1–P3）
// 全片的技术前提，三镜用同一张图版讲：
//   P1 一盏灯、一张刻空的皮、一块布排成一条线。光从孔里过去，在布上落成一个影人。
//   P2 镜头推近那张皮：刀走过的地方都留成孔，光只从刻掉的地方过来。
//   P3 同一张皮装在一根滑杆上：离灯近，影子涨大发虚；贴着布，又小又锐。
// 影子不是画上去的，是按几何光学算出来的（src/engine/light.js 的 optics），d 一动它自己变。
import { clamp, lerp, ramp, win, EASE, TAU } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, layer } from '../engine/paint.js';
import { lampGlow, optics } from '../engine/light.js';
import { solve, drawPuppet } from '../puppet/wusheng.js';
import { POSE_STAND } from '../art/stage.js';
import { shotStarts, seqById } from '../plan.js';

const SEQ = seqById('P'), T = shotStarts(SEQ);
const tx = (shot, key) => SEQ.shots.find(s => s.id === shot).text[key];

// 三张卡：灯、皮、布。三个中心一线排开，间距一样，观众一眼看出是一条光路。
const CARD = { w: 320, h: 440, y: 540, lamp: 330, hide: 960, cloth: 1590 };
const round = (x, y, w, h, r) => { const P = new Path2D(); P.roundRect(x, y, w, h, r); return P; };
const cardPath = x => round(x - CARD.w / 2, CARD.y - CARD.h / 2, CARD.w, CARD.h, 12);
// 影人在卡上的宽度：留出余量，好让 P3 里放大 1.8 倍之后还装在布卡里
const FIG_W = 150, FIG_H = 320;

// 皮上和布上必须是同一个影人，所以只画一次图，哪张卡都用它
let figCache = null;
function figure() {
  if (!figCache) {
    const L = layer(FIG_W, FIG_H);
    const M = solve({ x: FIG_W / 2 + 26, y: FIG_H - 14, s: 0.30, a: POSE_STAND });
    drawPuppet(L.c, M, { color: 1 });
    figCache = L.cv;
  }
  return figCache;
}
// 皮上的影人：同一张图压成一块暗形（皮是挡光的，不是透出来给人看颜色的）
let tintCache = null;
function tinted() {
  if (!tintCache) {
    const L = layer(FIG_W, FIG_H), g = L.c;
    g.drawImage(figure(), 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgba(58,36,18,.94)'; g.fillRect(0, 0, FIG_W, FIG_H);
    tintCache = L.cv;
  }
  return tintCache;
}
// 影子：把同一张图按半影宽度 w 做 N 次小偏移叠画，就是几何光学里的模糊圈
function shadow(g, cx, cy, m, w, alpha = 1) {
  const F = figure(), n = w < 0.6 ? 1 : 12, gw = FIG_W * m, gh = FIG_H * m;
  g.save(); g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const r = n === 1 ? 0 : (w / 2) * Math.sqrt((i + 0.5) / n), a = i * 2.39996;
    g.globalAlpha = alpha / n;
    g.drawImage(F, cx - gw / 2 + r * Math.cos(a) * 2.2, cy - gh / 2 + r * Math.sin(a) * 2.2, gw, gh);
  }
  g.restore();
}

// 三张卡一次画完。o.z 是镜头推近的倍数（对着皮卡的中心），o.k 是灯的亮度，o.pShan 是刻孔进度
function cards(c, tau, o = {}) {
  const { z = 1, k = 1, pShan = [], zx = CARD.hide, zy = CARD.y, alpha = 1 } = o;
  c.save();
  c.translate(zx, zy); c.scale(z, z); c.translate(-zx, -zy);   // 推近：三张卡一起放大，接缝不跳
  c.globalAlpha = alpha;
  // 灯：先铺暗底，再在卡里点亮，灯焰看得见
  c.fillStyle = '#1c1710'; c.fill(cardPath(CARD.lamp));
  c.save(); c.clip(cardPath(CARD.lamp)); if (k > 0) lampGlow(c, CARD.lamp, CARD.y, 150, 0.95 * k, { tight: 0.62, core: 0.14 }); c.restore();
  c.strokeStyle = rgba(C.bone, 0.28); c.lineWidth = 1.5; c.stroke(cardPath(CARD.lamp));
  // 皮：一块挡光的膜。影人是皮上的实心部分，压暗；刻掉的孔才透光
  const hx = CARD.hide, hg = c.createLinearGradient(hx - 160, 0, hx + 160, 0);
  hg.addColorStop(0, rgba(C.hideThick, 0.6)); hg.addColorStop(0.5, rgba(C.hide, 0.5)); hg.addColorStop(1, rgba(C.hideThick, 0.6));
  c.save(); c.fillStyle = hg; c.fill(cardPath(hx));
  c.clip(cardPath(hx));
  // 皮上的影人是一块不透光的暗形，不是彩色成品
  c.save(); c.globalAlpha = 0.9;
  c.drawImage(tinted(), hx - FIG_W / 2, CARD.y + 6 - FIG_H / 2, FIG_W, FIG_H);
  c.restore();
  c.restore();
  c.strokeStyle = rgba(C.bone, 0.32); c.lineWidth = 1.5; c.stroke(cardPath(hx));
  // 布：被灯照透的亮子，影人落在上面
  c.save(); c.clip(cardPath(CARD.cloth));
  c.fillStyle = C.night; c.fillRect(CARD.cloth - CARD.w / 2, CARD.y - CARD.h / 2, CARD.w, CARD.h);
  const cg = c.createRadialGradient(CARD.cloth, CARD.y, 0, CARD.cloth, CARD.y, 280);
  cg.addColorStop(0, '#fbf0d6'); cg.addColorStop(0.45, C.cloth); cg.addColorStop(1, C.clothMid);
  c.globalAlpha = alpha * clamp(k); c.fillStyle = cg;
  c.fillRect(CARD.cloth - CARD.w / 2, CARD.y - CARD.h / 2, CARD.w, CARD.h);
  c.save(); c.globalCompositeOperation = 'multiply';
  shadow(c, CARD.cloth + 4, CARD.y + 6, 1.04, 0.8, alpha * clamp(k));
  c.restore(); c.restore();
  c.strokeStyle = rgba(C.bone, 0.32); c.lineWidth = 1.5; c.stroke(cardPath(CARD.cloth));
  // 刻孔：从皮上挖掉，同时布上对应的位置亮一块（都用卡内比例坐标）
  pShan.forEach(([u, v], i) => {
    const p = pShan.p ? null : null; void p;
    const x = hx + u * CARD.w * 0.72, y = CARD.y + v * CARD.h * 0.6;
    const bx = CARD.cloth + u * CARD.w * 0.16, by = CARD.y + v * CARD.h * 0.34;
    c.save(); c.clip(cardPath(hx)); c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill(); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    const lg = c.createRadialGradient(x, y, 0, x, y, 54);
    lg.addColorStop(0, rgba(C.lampHot, 0.55)); lg.addColorStop(1, rgba(C.lamp, 0));
    c.fillStyle = lg; c.beginPath(); c.arc(x, y, 54, 0, TAU); c.fill(); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    const bg = c.createRadialGradient(bx, by, 0, bx, by, 60);
    bg.addColorStop(0, rgba('#fff6e2', 0.9)); bg.addColorStop(0.5, rgba(C.cloth, 0.45)); bg.addColorStop(1, rgba(C.cloth, 0));
    c.fillStyle = bg; c.fillRect(bx - 60, by - 60, 120, 120); c.restore();
    void i;
  });
  c.restore();
  return { hx };
}
// 光路：从灯出发，穿过皮上的孔，落到布上。front 是光往前走的进度
function beams(c, front, k, holes) {
  holes.forEach(([u, v]) => {
    const px = CARD.hide + u * CARD.w * 0.72, py = CARD.y + v * CARD.h * 0.6;
    const seg = (x0, y0, x1, y1, t0, t1) => {
      const s = clamp((front - t0) / (t1 - t0)); if (s <= 0) return;
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(C.lampHot, 0.5 * k)); g.addColorStop(1, rgba(C.lamp, 0.22 * k));
      c.strokeStyle = g; c.lineWidth = 2; c.setLineDash([7, 9]);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(lerp(x0, x1, s), lerp(y0, y1, s)); c.stroke(); c.restore();
    };
    seg(CARD.lamp, CARD.y, px, py, -0.1, 0.55);
    seg(px, py, CARD.cloth + u * CARD.w * 0.16, CARD.y + v * CARD.h * 0.34, 0.5, 1.0);
  });
}
const H1 = [[-0.30, -0.34], [0.16, -0.10], [-0.08, 0.26]];

// ---------- P1 三样东西 ----------
function drawP1(c, tau) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const k = ramp(tau, 1.2, 3.0, EASE.settle);
  cards(c, tau, { k, pShan: H1, alpha: ramp(tau, 0.2, 1.1, EASE.enter) });
  beams(c, ramp(tau, 2.4, 6.4, EASE.draw), k, H1);
  const la = ramp(tau, 6.4, 7.6, EASE.sine);
  [['灯', CARD.lamp], ['刻空的皮', CARD.hide], ['布', CARD.cloth]].forEach(([s, x]) => {
    text(c, s, x, CARD.y + CARD.h / 2 + 52, { size: 34, color: C.bone, align: 'center', alpha: la, tracking: 0.08 });
  });
  label(c, '亮子', CARD.cloth, CARD.y + CARD.h / 2 + 90, { size: 18, color: rgba(C.lamp, 0.8), align: 'center', alpha: la });
  text(c, tx('P1', 'a'), CX, 1010, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 7.4, SEQ.shots[0].dur - 0.2, 0.4) });
}

// ---------- P2 刻掉的地方 ----------
// 镜头对着皮卡推近，皮卡上只有三个孔亮着；刀从旁边走过去，走一处亮一处
const CUT3 = [{ u: -0.30, v: -0.34 }, { u: 0.16, v: -0.10 }, { u: -0.08, v: 0.26 }];
function drawP2(c, tau) {
  c.fillStyle = '#100b07'; c.fillRect(0, 0, W, H);
  const z = 1 + 1.15 * ramp(tau, 0, 2.2, EASE.draw);
  // 孔按刀的进度一个个出现
  const grown = CUT3.filter((_, i) => tau > 1.2 + i * 1.8);
  const holes = CUT3.map((h, i) => [h.u, h.v]).filter((_, i) => tau > 1.2 + i * 1.8);
  cards(c, tau, { z, k: 0.8, pShan: holes });
  // 刀：只有正在刻的那一把在画面上，刻完就收走。刀尖走过的地方留下孔
  CUT3.forEach((h, i) => {
    const t0 = 1.2 + i * 1.8, p = ramp(tau, t0 - 0.9, t0, EASE.draw);
    const gone = 1 - ramp(tau, t0 + 0.15, t0 + 0.9, EASE.sine);
    if (p <= 0 || gone <= 0) return;
    const cx = CARD.hide + h.u * CARD.w * 0.72 * z, cy = CARD.y + h.v * CARD.h * 0.6 * z;
    const dx = 150 * z, dy = -180 * z;
    c.save(); c.globalAlpha = gone; c.lineCap = 'round';
    // 刀尖此刻在孔的位置上，刀身斜着往上出画
    c.strokeStyle = '#1b1410'; c.lineWidth = 16 * z;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + dx * 0.45, cy + dy * 0.45); c.stroke();
    c.strokeStyle = '#efe0c0'; c.lineWidth = 7 * z;
    c.beginPath(); c.moveTo(cx + dx * 0.45, cy + dy * 0.45); c.lineTo(cx + dx, cy + dy); c.stroke();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rgba(C.lampHot, 0.9 * gone * (p < 1 ? 1 : 0.4));
    c.beginPath(); c.arc(cx, cy, 9 * z, 0, TAU); c.fill();
    c.restore();
  });
  void grown;
  text(c, tx('P2', 'a'), CX, 1010, { size: 38, color: C.bone, align: 'center', tracking: 0.04, alpha: win(tau, 6.4, SEQ.shots[1].dur - 0.2, 0.4) });
}

// ---------- P3 离布远近 ----------
// 皮离布的距离：0 → 0.45 → 0，两端各停一会
function dist(tau) {
  const u = tau - T.P3;
  if (u < 1.0) return 0;
  if (u < 3.6) return 0.45 * EASE.draw((u - 1.0) / 2.6);
  if (u < 5.2) return 0.45;
  if (u < 7.6) return 0.45 * (1 - EASE.draw((u - 5.2) / 2.4));
  return 0;
}
function drawP3(c, tau) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const D = 1, d = dist(tau), u = d / 0.45;
  const hx = CARD.hide - 150 * u;                        // 皮往灯那边退
  cards(c, tau, { z: 1, k: 0.85, pShan: [] });
  void hx;
  // 导轨
  c.save(); c.strokeStyle = rgba(C.bone, 0.18); c.lineWidth = 2;
  c.beginPath(); c.moveTo(CARD.lamp - 40, CARD.y + CARD.h / 2 + 30); c.lineTo(CARD.cloth, CARD.y + CARD.h / 2 + 30); c.stroke(); c.restore();
  // 布上重新按 m、w 算一次影子，盖掉 cards() 里那张贴死的
  const { m, w } = optics(D, d, 0.05);
  c.save(); c.beginPath(); c.rect(CARD.cloth - CARD.w / 2, CARD.y - CARD.h / 2, CARD.w, CARD.h); c.clip();
  c.globalCompositeOperation = 'multiply'; shadow(c, CARD.cloth + 4, CARD.y + 6, 1.04 * m, w * 900); c.restore();
  // 读数
  const ra = ramp(tau, 0.6, 1.4, EASE.sine);
  label(c, `d　${d.toFixed(2)}　　D　${D.toFixed(2)}`, 200, 200, { size: 20, color: C.boneSoft, alpha: ra });
  text(c, tx('P3', 'f'), 200, 286, { size: 34, color: C.bone, alpha: ra, tracking: 0.05 });
  label(c, `m　${m.toFixed(2)}　　w　${w.toFixed(3)}`, 200, 340, { size: 20, color: rgba(C.lamp, 0.85), alpha: ra });
  [['灯', CARD.lamp], ['刻空的皮', CARD.hide], ['布', CARD.cloth]].forEach(([s, x]) => {
    text(c, s, x, CARD.y + CARD.h / 2 + 52, { size: 34, color: C.bone, align: 'center', tracking: 0.08, alpha: ra });
  });
  label(c, '示意：影子按几何光学算，不是实拍', W - 150, 1030, { size: 15, color: rgba(C.bone, 0.38), align: 'right', alpha: ramp(tau, 1.2, 2.2) });
}

export function drawP(c, tau) {
  if (tau < T.P2) return drawP1(c, tau);
  if (tau < T.P3) return drawP2(c, tau - T.P2);
  return drawP3(c, tau);
}
