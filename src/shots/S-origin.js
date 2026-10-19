// 一 · 源流（S1–S5）：皮影戏怎么传遍各地，又怎么到的黑龙江望奎。
// 一幅中国地图，五镜走完一条路：
//   S1 Y2 那块亮子往后拉，缩成地图上开封那一点；列入国家级名录的皮影戏挑十处，从这一点一圈圈往外亮，只亮名字、不排优劣。
//   S2 别处暗下去，冀东三个点并成一点（滦州 · 乐亭 · 唐山），细线从这里牵到东北各地。
//   S3 三条通道从冀东出去，一路向北，三省跟着亮起来。
//   S4 三省同色，黑龙江再亮，镜头推下去落到望奎；望奎停在画面左上，右下给 S5 留地方。
//   S5 名录：画面在望奎那一点上定格、压暗，名录一行一行打出来（打字机），读完闪白，白里接 R1a 的雪原。
// 年份只写名录里的：望奎传入的年代各家说法不一，片里只写「清代」（镜头表 S4 的 src）。
// 地图数据在 src/art/map-S.js，那边只写经纬度，投影与画布换算都在本文件之外。
//
// 地名的写法（地图上的字一律照这一条）：
//   写今天的县级行政区名，去掉「县」「市」「区」这类通名（唐山、乐亭、滦州、凌源、盖州、望奎、阆中、海宁、陆丰）；
//   去掉通名只剩一个字的，通名留着（环县）。滦州、盖州是今天的县级市名（滦州市 2018 年由滦县改设），不是古称。
//   不写古州名、流派名、片区名（不写复州、冀南、江汉、泰山这类；滦州影、乐亭影这些流派名只在字幕里出现）。
//   要提古称的地方写成「今名（古称）」一种格式：开封（汴京）。省名照常写（辽宁、吉林、黑龙江），关隘写原名（出山海关）。
//
// 中国地图合规（2026-10-19 查证）：
//   来源：自然资源部「标准地图服务系统」http://bzdt.ch.mnr.gov.cn/ 。站上的标准地图可以免费下载 JPG 和 EPS，
//     「自助制图」用的底图另有一份矢量 TopoJSON（http://bzdt.ch.mnr.gov.cn/data/topodata/chinatopo.json），
//     就是 1:6000万 中国地图（审图号 GS(2019)1698号）那一份：省界、国界、未定国界、南海断续线十段、39 个重要岛点逐层对过。
//     tools/geo.mjs 读它生成 map-data.js，边界原样搬、不抽稀，投影照官方数据（CGCS2000 Albers 25°N/47°N，中央经线 110°E）。
//     原来用的阿里云 DataV 边界不是官方来源，而且南海诸岛只画出一半、漏了钓鱼岛和赤尾屿，已经换掉。
//   要求（《公开地图内容表示规范》，自然资规〔2023〕2号，https://www.gov.cn/zhengce/zhengceku/2023-02/17/content_5741977.htm）：
//     第五条：中国全图要画出台湾岛、海南岛、南海诸岛、钓鱼岛及其附属岛屿；南海诸岛用附图表示时，主图的南边要画到海南岛最南端。
//       陆地国界和海岸线用同一种线、或者用色块表示领土时，南海断续线可以不画。
//     第六条：附图一律叫「南海诸岛」，范围东到马尼拉、西到河内、北到北回归线、南到曾母暗沙（不画邻国的图）；
//       要表示东沙、西沙、中沙、南沙群岛和曾母暗沙、黄岩岛。第八条：台湾省按省级单位表示。
//     藏南、阿克赛钦按国务院批准的国界画法，官方数据里已经是这样画的，不用另改。
//   这里怎么画的：主图是全部省级单位（含台湾省、香港、澳门）的色块和省界线，海南岛整个在画面里，钓鱼岛、赤尾屿、东沙群岛画成小点；
//     右下角一个「南海诸岛」附图，按第六条的四至取景，画官方数据里的南海岛点和断续线十段。全图出现的镜头（S1–S4 推镜之前）
//     右下角写一行小字注明底图出处和审图号；镜头推近东北以后不再是全图，附图和这行字一起退掉。
//   还差的一步：自然资源部的说法是「直接使用标准地图时需要标注审图号」，「对地图内容编辑（包括放大、缩小和裁切）改动的，
//     公开使用前需要送自然资源主管部门审核」（《人民日报》2023-08-29 第 14 版，2023 版标准地图发布）。
//     这幅图换了配色、加了点和线、推镜放大，属于编辑过的地图，片子公开放映或上网之前，要把含地图的画面送审（全国范围的图归自然资源部审），
//     拿到这幅图自己的审图号以后，把右下角那行字换成它。在那之前那行字只注明底图出处，不冒充本片的审图号。
import { clamp, lerp, ramp, win, logLerp, EASE } from '../engine/time.js';
import { C, W, H, CX, rgba } from '../engine/tokens.js';
import { text, label, overlay, measure } from '../engine/paint.js';
import { shotStarts, seqById, shotById, TYPE, typeEnd } from '../plan.js';
import { RINGS, NE, NE_LABELS, EAST, PLACES, ROUTES, GATES, PICK, KAIFENG, ISLES_MAIN, ISLANDS, DASHES, NANHAI, proj } from '../art/map-S.js';
import { endFrame as yEnd } from './Y-legend.js';

const SEQ = seqById('S'), T = shotStarts(SEQ);
const tx = (shot, key) => shotById(shot).text[key];

// ---------- 路径 ----------
const path = (pts, close = true) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); if (close) p.closePath(); return p; };
const RS = RINGS;                                  // 全部省的环（陆地与国界都逐环画）
const NE_P = { liao: NE.liao, jilin: NE.jilin, heilong: NE.heilong };
const EAST_P = EAST, PT = PLACES, RT = ROUTES;

// ---------- 地图底板 ----------
// o.xf = [cx, cy, k] 是推镜头：先把整个地图缩放 k 倍，再让 (cx, cy) 落到画面中心（CX, MAP_Y）。
// o.over(c, L) 在同一个坐标系里画覆盖层（点、名字、路线），L 把屏幕像素换成地图单位。
// 取景按主图（全部省级单位，南到海南岛最南端）；南海诸岛在右下角的附图里，不进包围盒
const FIT = pad => {
  const xs = RS.flatMap(rg => rg.map(p => p[0])), ys = RS.flatMap(rg => rg.map(p => p[1]));
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k: Math.min(W / (x1 - x0), H / (y1 - y0)) };
};
const MAP_Y = H * 0.47, BASE = FIT(150);
const toScreen = (p, f = BASE) => [CX + (p[0] - f.cx) * f.k, MAP_Y + (p[1] - f.cy) * f.k];
function drawMap(c, o = {}) {
  const { xf = null, land = 1, outline = 1, province = 0, provHi = 0, over = null } = o;
  const f = xf ? { cx: xf[0], cy: xf[1], k: xf[2] } : BASE;
  const k = f.k, L = px => px / k;
  c.save();
  // 地图中心略高于画面中心，底下给字幕留一条
  c.translate(CX - f.cx * k, MAP_Y - f.cy * k); c.scale(k, k);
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
    // 海南岛以北的重要岛点（钓鱼岛、赤尾屿、东沙群岛等）：小比例尺标准地图上就是这样一个个小点
    c.fillStyle = rgba(C.bone, 0.7); ISLES_MAIN.forEach(p => { c.beginPath(); c.arc(p[0], p[1], L(2), 0, Math.PI * 2); c.fill(); });
    c.restore();
  }
  // 三省：S3 起填色，S4 亮到琥珀。三省用同一个色，黑龙江再亮一点由 provHi 加强。
  if (province > 0) {
    c.save();
    const fillR = (rgs, extra) => rgs.forEach(rg => { c.globalAlpha = province; c.fillStyle = C.night2; c.fill(path(rg)); c.globalAlpha = clamp((0.15 + extra) * province); c.fillStyle = rgba(C.lamp, 1); c.fill(path(rg)); });
    fillR(NE_P.liao, 0); fillR(NE_P.jilin, 0); fillR(NE_P.heilong, 0.24 * provHi);
    // 三省的边描一道琥珀线（填色把底下那道骨白的省界盖住了）
    c.globalAlpha = province * 0.7;
    c.strokeStyle = rgba(C.lamp, 0.5 + 0.35 * provHi); c.lineWidth = L(1.4); c.lineJoin = 'round';
    [...NE_P.liao, ...NE_P.jilin, ...NE_P.heilong].forEach(rg => c.stroke(path(rg)));
    c.restore();
  }
  if (over) over(c, L);
  c.restore();
}

// ---------- 南海诸岛附图 ----------
// 照标准地图横版的画法：屏幕右下角一个小框，框里按《公开地图内容表示规范》第六条的四至取景，画陆地、南海岛点和断续线十段，
// 框内右下角写「南海诸岛」。附图是屏幕坐标，不跟主图的推镜走；主图一推近（不再是全图）就和底图出处那行字一起退掉。
const NH = NANHAI, NH_W = 200, NH_K = NH_W / (NH[2] - NH[0]), NH_H = (NH[3] - NH[1]) * NH_K;
const NH_X = W - 60 - NH_W, NH_Y = 940 - NH_H;
function nanhai(c, a) {
  if (a <= 0) return;
  const L = px => px / NH_K;
  c.save(); c.globalAlpha *= a;
  c.fillStyle = C.night; c.fillRect(NH_X, NH_Y, NH_W, NH_H);
  c.save();
  c.beginPath(); c.rect(NH_X, NH_Y, NH_W, NH_H); c.clip();
  c.translate(NH_X - NH[0] * NH_K, NH_Y - NH[1] * NH_K); c.scale(NH_K, NH_K);
  c.fillStyle = C.night2; RS.forEach(rg => c.fill(path(rg)));
  c.strokeStyle = rgba(C.bone, 0.42); c.lineWidth = L(1.1); c.lineJoin = 'round'; RS.forEach(rg => c.stroke(path(rg)));
  c.fillStyle = rgba(C.bone, 0.75); ISLANDS.forEach(p => { c.beginPath(); c.arc(p[0], p[1], L(1.5), 0, Math.PI * 2); c.fill(); });
  c.strokeStyle = rgba(C.bone, 0.8); c.lineWidth = L(2); c.lineCap = 'round';
  DASHES.forEach(d => c.stroke(path(d, false)));
  c.restore();
  c.strokeStyle = rgba(C.bone, 0.38); c.lineWidth = 1; c.strokeRect(NH_X + 0.5, NH_Y + 0.5, NH_W - 1, NH_H - 1);
  c.restore();
  label(c, '南海诸岛', NH_X + NH_W - 10, NH_Y + NH_H - 12, { size: 15, color: rgba(C.bone, 0.62), align: 'right', alpha: a });
}
// 底图出处：全图出现时右下角一行小字。送审拿到本片地图的审图号以后，换成「审图号：GS(年份)号」那一行。
const CREDIT = '底图：自然资源部标准地图 GS(2019)1698号';
const credit = (c, a) => label(c, CREDIT, W - 60, 1060, { size: 14, color: C.boneSoft, align: 'right', alpha: a * 0.85 });
// 全图的这两样一起进出
const fullMap = (c, a) => { nanhai(c, a); credit(c, a); };

// ---------- 点与名字 ----------
// u：0→1 的点亮。点亮是一下子亮起来再落定，不渐变，像被敲了一下。
function pin(c, L, p, u, o = {}) {
  if (u <= 0) return;
  const { r = 6.5, color = C.lamp, ring = 0, name = null, dx = 0, dy = 0, align = 'left', size = 24, nameColor = C.bone, nameAlpha = 1, alpha = 1 } = o;
  const pop = 1 + 0.9 * (1 - EASE.settle(clamp(u * 2.2)));
  c.save(); c.globalAlpha *= alpha;
  c.fillStyle = rgba(color, 0.16 * u);
  c.beginPath(); c.arc(p[0], p[1], r * 2.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(p[0], p[1], r * pop, 0, Math.PI * 2); c.fill();
  if (ring > 0) { c.globalAlpha = ring * alpha; c.strokeStyle = rgba(color, 0.75); c.lineWidth = L(2); c.beginPath(); c.arc(p[0], p[1], lerp(r * 2, r * 9, 1 - ring), 0, Math.PI * 2); c.stroke(); }
  c.restore();
  if (name && u > 0.4) {
    const t = EASE.settle(clamp((u - 0.4) / 0.5));
    text(c, name, p[0] + dx, p[1] + dy, { size, color: nameColor, align, alpha: alpha * nameAlpha * t, tracking: 0.06 });
  }
}
// 引线：名字排成一列摆在空处，点回自己的点。细、短，接在名字靠点的那一侧
function lead(g, L, o, a) {
  const ld = o.lead, gap = 9, ex = ld.align === 'right' ? ld.lx + gap : ld.lx - gap;
  g.save(); g.globalAlpha *= a * 0.5;
  g.strokeStyle = rgba(C.bone, 0.6); g.lineWidth = L(1.1); g.lineCap = 'round';
  g.beginPath(); g.moveTo(o.p[0], o.p[1]); g.lineTo(ex, ld.ly - 8); g.stroke();
  g.restore();
}
const nameOf = o => (o.lead ? { dx: o.lead.lx - o.p[0], dy: o.lead.ly - o.p[1], align: o.lead.align } : { dx: o.dx, dy: o.dy, align: o.align });
const litAt = (tau, i) => ramp(tau, PICK.first + PICK.step * i, PICK.first + PICK.step * i + 0.22, EASE.enter);
// 所有点（S1 末帧的样子，后面几镜接着用）。dim(o) 给每个点一个亮度
function places(g, L, tau, dim = () => 1, named = () => 1) {
  PT.forEach((o, i) => { const u = litAt(tau, i); if (o.lead && u > 0.4) lead(g, L, o, EASE.settle(clamp((u - 0.4) / 0.5)) * dim(o) * named(o)); });
  PT.forEach((o, i) => { const u = litAt(tau, i); if (u > 0) pin(g, L, o.p, u, { name: o.n, ...nameOf(o), size: 26, alpha: dim(o), nameAlpha: named(o) }); });
}
// 开封（汴京）那一点：亮子缩成它，之后一直挂着
function kaifeng(g, L, a, ring = 0) {
  if (a <= 0) return;
  pin(g, L, KAIFENG, 1, { r: 7.5, color: C.lampHot, ring, alpha: a, name: '开封（汴京）', dx: 16, dy: 30, align: 'left', nameColor: rgba(C.lamp, 0.9) });
}

// 地图下沿的字幕：一句，居中；src 是下面一行等宽小字。长句（S4 那句 43 字）按 38 号排会顶到画面两边，超出就等比缩小到留得出边
const CAP_W = W - 200;
const capS = (c, s, a, y = 1006) => { const w = measure(c, s, 38, 'kai', 0.04); return text(c, s, CX, y, { size: w > CAP_W ? 38 * CAP_W / w : 38, color: C.bone, align: 'center', tracking: 0.04, alpha: a }); };
const srcS = (c, s, a, y = 1048) => label(c, s, CX, y, { size: 17, color: C.boneSoft, align: 'center', alpha: a });

// ---------- S1 各地的皮影 ----------
// 0–2.6 秒：Y2 那一帧（亮子上一个上了色的旦）整块往后缩，缩向开封在屏上的位置，地图从四周显出来；
// 缩到十几个像素时化成开封那个亮点。然后各地的点从开封一圈圈往外亮。
const PULL = 2.6;
function drawS1(c, tau, ctx) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const pull = ramp(tau, 0, PULL, EASE.draw), KF = toScreen(KAIFENG);
  const shown = ramp(tau, 0.7, 2.4, EASE.sine);
  drawMap(c, { land: ramp(tau, 0.5, 2.2, EASE.sine), outline: shown });
  fullMap(c, shown);
  drawMap(c, { land: 0, outline: 0, over: (g, L) => { places(g, L, tau); kaifeng(g, L, ramp(tau, PULL - 0.5, PULL, EASE.sine), 1 - ramp(tau, PULL, PULL + 1.2, EASE.sine)); } });
  // 往后缩的那块亮子：缩放在对数里走，中心从画面中心滑到开封
  const s = logLerp(1, 0.008, pull), cx = lerp(CX, KF[0], EASE.settle(pull)), cy = lerp(H / 2, KF[1], EASE.settle(pull));
  const fade = 1 - ramp(tau, PULL - 0.55, PULL - 0.05, EASE.sine);
  if (fade > 0) {
    const w = W * s, h = H * s;
    overlay(c, ctx, g => yEnd(g, ctx), { alpha: fade, rect: [cx - w / 2, cy - h / 2, w, h] });
    // 布边一圈暖光，缩小了看着像一盏亮着的方灯
    c.save(); c.globalAlpha = fade * ramp(tau, 0.3, 1.2, EASE.sine) * 0.5; c.strokeStyle = rgba(C.lamp, 0.8); c.lineWidth = 2; c.strokeRect(cx - w / 2, cy - h / 2, w, h); c.restore();
  }
  // 十个点 2.7–6.8 秒亮完（PICK）；字幕两句各停一段，镜头表 S1 的 hold 按这两段放慢
  capS(c, tx('S1', 'a'), win(tau, 3.0, 7.9, 0.45));
  capS(c, tx('S1', 'b'), win(tau, 8.2, 12.85, 0.45));
  srcS(c, tx('S1', 'src'), win(tau, 8.6, 12.85, 0.45));
}

// ---------- S2 共同的源头 ----------
// 别处暗下去；冀东三个点并成一点，标「滦州 · 乐亭 · 唐山」；细线从这一点牵到东北各地的点。
function drawS2(c, tau) {
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  drawMap(c, { land: 1, outline: 1 });
  fullMap(c, 1);
  const dim = ramp(tau, 0.3, 1.6, EASE.sine), conv = ramp(tau, 0.8, 2.6, EASE.draw), tie = ramp(tau, 2.8, 5.2, EASE.draw);
  drawMap(c, {
    land: 0, outline: 0, over: (g, L) => {
      kaifeng(g, L, 1 - 0.75 * dim);
      // 不是冀东、东北的点暗下去，名字也收掉；冀东三个的名字让给并成的那一个
      const keep = o => (o.east || o.ne ? 1 : 1 - 0.72 * dim);
      const named = o => (o.east ? 1 - ramp(tau, 0.8, 1.6, EASE.sine) : o.ne ? 1 : 1 - dim);
      const moved = PT.map(o => (o.east ? { ...o, p: [lerp(o.p[0], EAST_P[0], conv), lerp(o.p[1], EAST_P[1], conv)] } : o));
      PT.forEach((o, i) => { if (o.lead && o.east) lead(g, L, o, named(o)); else if (o.lead) lead(g, L, o, keep(o)); void i; });
      moved.forEach(o => pin(g, L, o.p, 1, { name: o.n, ...nameOf(PT.find(q => q.n === o.n)), size: 26, alpha: keep(o), nameAlpha: named(o) }));
      // 并成的那一点
      const merged = ramp(tau, 2.2, 2.8, EASE.settle);
      if (merged > 0) {
        pin(g, L, EAST_P, merged, { r: 9, ring: 1 - ramp(tau, 2.8, 3.8, EASE.sine) });
        text(g, '滦州 · 乐亭 · 唐山', EAST_P[0] - 18, EAST_P[1] + 44, { size: 30, color: C.lamp, align: 'right', tracking: 0.08, alpha: ramp(tau, 2.6, 3.4, EASE.sine) });
      }
      ties(g, L, tie, 1);
    },
  });
  capS(c, tx('S2', 'a'), win(tau, 0.8, 7.85, 0.45));
  srcS(c, tx('S2', 'src'), win(tau, 3.4, 7.85, 0.45));
}

// 从冀东牵到东北各地：一条条细弧，弧顶往外拱一点（S2 画出来，S3 起手淡掉）
function ties(g, L, tie, a) {
  if (tie <= 0 || a <= 0) return;
  g.save(); g.globalAlpha *= a; g.strokeStyle = rgba(C.lamp, 0.55); g.lineWidth = L(1.6); g.lineCap = 'round';
  PT.filter(o => o.ne).forEach((o, i) => {
    const u = clamp(tie * 1.4 - i * 0.14); if (u <= 0) return;
    const p = EAST_P, q = o.p, m = [(p[0] + q[0]) / 2 + (q[1] - p[1]) * 0.18, (p[1] + q[1]) / 2 - (q[0] - p[0]) * 0.18];
    g.beginPath(); for (let k = 0; k <= 24 * u; k++) { const s = k / 24, x = (1 - s) ** 2 * p[0] + 2 * s * (1 - s) * m[0] + s * s * q[0], y = (1 - s) ** 2 * p[1] + 2 * s * (1 - s) * m[1] + s * s * q[1]; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  });
  g.restore();
}
// S2 末帧那些暗下去的点：S3 起手接着画，再慢慢收掉
function dimmed(g, L, a) {
  if (a <= 0) return;
  PT.forEach(o => { if (o.lead && !o.east) lead(g, L, o, a); });
  PT.forEach(o => { if (!o.east) pin(g, L, o.p, 1, { name: o.n, ...nameOf(o), size: 26, alpha: (o.ne ? 1 : 0.28) * a, nameAlpha: o.ne ? 1 : 0 }); });
}

// ---------- S3 闯关东 ----------
// 三条线从冀东出去，一路向北。线过处三省亮一档，出口名挂在线头上。
function drawS3(c, tau) {
  const d = 11;
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const prov = ramp(tau, 1.6, 4.0, EASE.draw);
  drawMap(c, { land: 1, outline: 1, province: prov * 0.9, over: (g, L) => {
    kaifeng(g, L, 0.25);
    // S2 留下的点、细弧和「滦州 · 乐亭 · 唐山」先接着亮着，线一出发就收掉；冀东那一点留着，所有线都从这里出去
    const keep = 1 - ramp(tau, 0.6, 1.8, EASE.sine);
    dimmed(g, L, keep); ties(g, L, 1, keep);
    text(g, '滦州 · 乐亭 · 唐山', EAST_P[0] - 18, EAST_P[1] + 44, { size: 30, color: C.lamp, align: 'right', tracking: 0.08, alpha: keep });
    pin(g, L, EAST_P, 1, { r: 9, color: C.lamp });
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
  fullMap(c, 1);
  capS(c, tx('S3', 'a'), win(tau, 0.8, 6.2, 0.4));
  capS(c, tx('S3', 'b'), win(tau, 6.4, d - 0.2, 0.4));
}

// ---------- S4 落到望奎 ----------
// 三省同色 → 黑龙江再亮 → 点出望奎 → 推近落定。望奎最后停在画面左上（WK_AT），右下给 S5 的名录留地方。
const WK = PT.find(o => o.n === '望奎').p, HLT = proj(126.60, 45.80), LIAONAN = proj(122.40, 39.90);
const WK_AT = [470, 330], ZK = BASE.k * 2.4;
const S4_END = [WK[0] + (CX - WK_AT[0]) / ZK, WK[1] + (MAP_Y - WK_AT[1]) / ZK, ZK];
function drawS4(c, tau) {
  const d = 11;
  const push = ramp(tau, 5.4, 9.4, EASE.draw);
  const xf = [lerp(BASE.cx, S4_END[0], push), lerp(BASE.cy, S4_END[1], push), BASE.k * Math.pow(2.4, push)];
  c.fillStyle = C.night; c.fillRect(0, 0, W, H);
  const prov = lerp(0.9, 1, ramp(tau, 0.4, 1.6, EASE.draw));       // S3 已经把三省填到 0.9
  drawMap(c, {
    xf, land: 1, outline: 1, province: prov, provHi: ramp(tau, 2.6, 4.0, EASE.draw),
    over: (g, L) => {
      const s = L(1);                                  // 推近后点与名字仍按屏幕大小画
      // S3 画完的三条线和省名接着挂一会儿再收
      const keep = 1 - ramp(tau, 0.3, 1.8, EASE.sine);
      if (keep > 0) {
        g.save(); g.globalAlpha = keep;
        RT.forEach(r => { g.strokeStyle = rgba(C.lamp, 0.85); g.lineWidth = L(3.4); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); r.p.forEach((q, j) => (j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); g.globalAlpha = 0.35 * keep; g.lineWidth = L(9); g.stroke(); g.globalAlpha = keep; });
        GATES.forEach(G => { const q = RT[G.route].p[RT[G.route].gateIdx]; label(g, G.n, q[0] + G.dx, q[1] + G.dy, { size: 17, color: rgba(C.lamp, 0.85), align: G.align }); });
        g.restore();
        pin(g, L, EAST_P, 1, { r: 7, color: C.lamp, alpha: keep });
      }
      NE_LABELS.forEach(o => text(g, o.n, o.p[0], o.p[1], { size: 26 * s, color: rgba(C.bone, 0.5), align: 'center', tracking: 0.1, alpha: 1 - ramp(tau, 0.3, 1.8, EASE.sine) }));
      // 辽南、龙江两点：论先后，黑龙江晚于辽南
      const pulse = win(tau, 3.0, 6.2, 0.5, EASE.sine);
      if (pulse > 0) { pin(g, L, LIAONAN, 1, { r: 6 * s, color: rgba(C.bone, 0.7) }); pin(g, L, HLT, 1, { r: 6 * s, color: rgba(C.bone, 0.7) }); }
      // 望奎：点一下，露出名字，然后镜头落上去
      const wk = ramp(tau, 5.0, 5.4, EASE.enter);
      if (wk > 0) pin(g, L, WK, wk, { r: 9 * s, ring: 1 - ramp(tau, 5.4, 6.6, EASE.sine), color: C.lampHot, name: '望奎', dx: 22 * s, dy: -20 * s, align: 'left', size: 30 * s, nameAlpha: win(tau, 6.2, 10.6, 0.5) });
    },
  });
  // 推镜一起，画面就不是全图了：南海诸岛附图和底图出处在推镜之前退掉
  fullMap(c, 1 - ramp(tau, 4.6, 5.4, EASE.sine));
  // 三省上面那句：写在黑龙江中部（推镜之前，按全图的屏幕位置）
  const la = win(tau, 1.8, 4.6, 0.5, EASE.sine);
  const MID = toScreen(proj(127.4, 47.6));
  if (la > 0) text(c, '彼此差异不大', MID[0], MID[1] + 6, { size: 30, color: rgba(C.lamp, 0.9), align: 'center', tracking: 0.08, alpha: la * (1 - ramp(tau, 5.0, 5.8, EASE.sine)) });
  capS(c, tx('S4', 'a'), win(tau, 1.2, 5.8, 0.4));
  capS(c, tx('S4', 'b'), win(tau, 6.1, d - 0.25, 0.4));
  srcS(c, tx('S4', 'src'), win(tau, 6.5, d - 0.25, 0.4));
}

// ---------- S5 名录 ----------
// 定格在 S4 的末帧（望奎在左上），整幅压暗；望奎那一点还亮着。名录照 plan.js 的 TYPE 一行一行打出来：
// 项目名挨着那一点，下面两行是两次公布（日期一栏等宽、正文文楷），再一行保护单位与传承人，一道细线，最后一句它是什么。
// 读完闪白：白里接 R1a。
const X0 = 560, XB = X0 + 210;
const ROWS = { t: [X0, 352, 62, 'kai', C.bone], d1: [X0, 470, 26, 'mono', C.lamp], l1: [XB, 470, 32, 'kai', C.bone], d2: [X0, 534, 26, 'mono', C.lamp], l2: [XB, 534, 32, 'kai', C.bone], l3: [XB, 596, 27, 'kai', rgba(C.bone, 0.72)], l4: [X0, 700, 36, 'kai', C.bone] };
const FLASH = 11.0;
function drawS5(c, u, ctx) {
  drawS4(c, 11);
  const dark = ramp(u, 0.05, 0.8, EASE.sine);
  c.fillStyle = rgba(C.night, 0.84 * dark); c.fillRect(0, 0, W, H);
  // 望奎那一点压暗以后重新点亮，名录从它旁边打出来
  const f = 0.85 + 0.15 * Math.sin(ctx.t * 2.2);
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(WK_AT[0], WK_AT[1], 0, WK_AT[0], WK_AT[1], 60); g.addColorStop(0, rgba(C.lampHot, 0.55 * dark * f)); g.addColorStop(1, rgba(C.lamp, 0));
  c.fillStyle = g; c.fillRect(WK_AT[0] - 60, WK_AT[1] - 60, 120, 120); c.restore();
  const S = shotById('S5').text;
  let cur = null;
  for (const [k, at] of TYPE.lines) {
    const [x, y, size, font, color] = ROWS[k], n = [...S[k]].length, p = clamp((u - at) * TYPE.cps / n);
    if (p <= 0) continue;
    text(c, S[k], x, y, { size, font, color, p, tracking: font === 'mono' ? 0.04 : 0.03 });
    cur = { k, w: p * n };                                    // 行按时间排，最后一个开打的就是正在打的
  }
  // 两行之间一道细线：项目名打完以后从左往右画出来
  const rule = ramp(u, typeEnd(S, 't'), typeEnd(S, 't') + 0.6, EASE.draw);
  if (rule > 0) { c.fillStyle = rgba(C.bone, 0.32); c.fillRect(X0, 400, 1140 * rule, 1.5); c.fillRect(X0, 640, 1140 * ramp(u, typeEnd(S, 'l3'), typeEnd(S, 'l3') + 0.5, EASE.draw), 1.5); }
  // 光标：跟在正在打的那一行末尾；全部打完以后在最后一行后面闪
  if (cur && u < FLASH) {
    const done = u > typeEnd(S, 'l4'), blink = !done || ((u - typeEnd(S, 'l4')) % 0.9) < 0.45;
    if (blink) {
      const [x, y, size, font] = ROWS[cur.k], shown = [...S[cur.k]].slice(0, Math.ceil(cur.w)).join('');
      const w = measureRow(c, shown, size, font);
      c.fillStyle = rgba(C.bone, 0.9); c.fillRect(x + w + 6, y - size * 0.82, Math.max(3, size * 0.09), size * 0.98);
    }
  }
  // 闪白：白里接 R1a 的雪原线稿
  const wh = ramp(u, FLASH, FLASH + 0.28, EASE.enter);
  if (wh > 0) { c.fillStyle = rgba(C.bone, wh); c.fillRect(0, 0, W, H); }
}
const measureRow = (c, s, size, font) => measure(c, s, size, font, font === 'mono' ? 0.04 : 0.03);

// 每镜的秒数：S1、S2、S5 按实际时长写；S3、S4 按设计时长（11 秒）写，入口把镜内秒还原成设计秒，末帧仍是设计末帧。
const K = { S3: 11 / 8, S4: 11 / 9 };
export function drawS(c, tau, ctx) {
  if (tau < T.S2) return drawS1(c, tau - T.S1, ctx);
  if (tau < T.S3) return drawS2(c, tau - T.S2);
  if (tau < T.S4) return drawS3(c, (tau - T.S3) * K.S3);
  if (tau < T.S5) return drawS4(c, (tau - T.S4) * K.S4);
  return drawS5(c, tau - T.S5, ctx);
}
void lerp;
