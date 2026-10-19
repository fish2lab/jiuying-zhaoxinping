// 从自然资源部标准地图服务系统的官方矢量数据生成 src/art/map-data.js：省级轮廓 + 南海诸岛 + 画布坐标 + 地名 + 通道线。
//
// 数据源（2026-10-19 核过）：
//   标准地图服务系统 http://bzdt.ch.mnr.gov.cn/（自然资源部主办，地图技术审查中心承办）
//   「自助制图」用的 1:6000万 中国地图底图，TopoJSON：http://bzdt.ch.mnr.gov.cn/data/topodata/chinatopo.json
//   它和同站下载的标准地图「中国地图 1:6000万 64开 分省设色 界线版 无邻国 线划一」审图号 GS(2019)1698号 是同一份底图
//   （逐层对过：省界、国界、未定国界、南海断续线十段、39 个重要岛点的位置一致）。
//   坐标是 CGCS2000 椭球上的正轴等积割圆锥投影（Albers），标准纬线 25°N、47°N，中央经线 110°E，原点纬度 0°，
//   不加东伪偏移和北伪偏移：拿经纬网（经线、纬线两层）反算出来，岛点和已知经纬度对得上（钓鱼岛、赤尾屿、黄岩岛等，差 3–25 km，
//   是 1:6000万 小比例尺上为了看得见把岛点符号挪开的量）。
//
//   node tools/geo.mjs <chinatopo.json>
// 原始数据不进仓库（下载到临时目录即可），这里只把要用的层换成画布坐标写进源文件。
// 省界按原样搬过来，不做抽稀：标准地图的边界线一个点都不改，只做投影坐标到画布的等比缩放和平移。
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('用法：node tools/geo.mjs <chinatopo.json>'); process.exit(2); }
const topo = JSON.parse(readFileSync(src, 'utf8'));
if (topo.transform) { console.error('这份 TopoJSON 带 transform（量化过），和 2026-10 核过的那份不一样，先看一眼再改脚本'); process.exit(2); }

// ---------- TopoJSON 解码（这份数据没有量化，arcs 里就是绝对坐标）----------
const ARCS = topo.arcs;
const arc = i => (i >= 0 ? ARCS[i] : ARCS[~i].slice().reverse());
const line = ids => ids.reduce((pts, i) => { const s = arc(i); return pts.length ? pts.concat(s.slice(1)) : s.slice(); }, []);
const layer = name => topo.objects[name].geometries;
const polysOf = g => (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(poly => poly.map(line));

// ---------- 投影：CGCS2000 Albers(25°N, 47°N, 中央经线 110°E)，和官方数据同一个投影 ----------
const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), E = Math.sqrt(E2), RAD = Math.PI / 180;
const qf = p => { const s = Math.sin(p); return (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E)); };
const mf = p => { const s = Math.sin(p); return Math.cos(p) / Math.sqrt(1 - E2 * s * s); };
const P1 = 25 * RAD, P2 = 47 * RAD, LON0 = 110;
const N = (mf(P1) ** 2 - mf(P2) ** 2) / (qf(P2) - qf(P1)), CC = mf(P1) ** 2 + N * qf(P1), RHO0 = A * Math.sqrt(CC - N * qf(0)) / N;
const albers = ([lon, lat]) => { const r = A * Math.sqrt(CC - N * qf(lat * RAD)) / N, t = N * (lon - LON0) * RAD; return [r * Math.sin(t), RHO0 - r * Math.cos(t)]; };

// ---------- 投影坐标（米，北向上）→ 画布（像素，y 向下）：只做等比缩放和平移 ----------
// 比例按主图（不含南海诸岛）的高度定，主图高 MAIN_H 个画布单位，和换数据前的地图一样大，镜头文件里的字号、点径不用跟着改。
const MAIN_H = 843, PAD = 40;
const PROV_RAW = layer('省级政区').map(g => ({ name: g.properties['省级政区名'], polys: polysOf(g) }));
const allPts = PROV_RAW.flatMap(p => p.polys.flat(2));
const X0 = Math.min(...allPts.map(p => p[0])), X1 = Math.max(...allPts.map(p => p[0]));
const Y0 = Math.min(...allPts.map(p => p[1])), Y1 = Math.max(...allPts.map(p => p[1]));
const S = MAIN_H / (Y1 - Y0);
const W = Math.ceil((X1 - X0) * S + PAD * 2), H = Math.ceil(MAIN_H + PAD * 2);
const OX = PAD - X0 * S, OY = PAD + Y1 * S;            // 画布 x = OX + X·S，y = OY − Y·S
const r1 = n => Math.round(n * 10) / 10;
const toCanvas = ([x, y]) => [r1(OX + x * S), r1(OY - y * S)];
const project = ll => toCanvas(albers(ll));

// 省：每个省是若干环（本土 + 岛），环按原样搬，只去掉缩放取整后重合的相邻点
const dedupe = pts => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
const PROVINCES = PROV_RAW.map(p => ({ name: p.name, rings: p.polys.flatMap(poly => poly.map(r => dedupe(r.map(toCanvas)))) }));
// 重要岛点：钓鱼岛、赤尾屿、东沙、西沙、中沙、南沙群岛、黄岩岛、曾母暗沙等，标准地图上画成小点
const ISLANDS = layer('重要岛点').map(g => toCanvas(g.coordinates));
// 南海断续线：「中国国界」层里那十段短线（陆地国界那两条长线由省界的外环画出来，不重复存）
const DASHES = layer('中国国界').map(g => line(g.arcs)).filter(l => l.length < 12).map(l => l.map(toCanvas));
// 南海诸岛附图的取景：照《公开地图内容表示规范》第六条，东到马尼拉、西到河内、北到北回归线、南到曾母暗沙以南，
// 再把十段线和岛点都包进去，四边留一点海
const LL_BOX = [[105.85, 23.44], [120.98, 23.44], [105.85, 3.0], [120.98, 3.0], [112.28, 3.0]];
const boxPts = [...LL_BOX.map(project), ...DASHES.flat(), ...ISLANDS.filter(p => p[1] > project([110, 23.44])[1])];
const m = 10;
const NANHAI = [Math.min(...boxPts.map(p => p[0])) - m, Math.min(...boxPts.map(p => p[1])) - m, Math.max(...boxPts.map(p => p[0])) + m, Math.max(...boxPts.map(p => p[1])) + m].map(r1);
// 主图里画的岛点：海南岛最南端以北的（钓鱼岛、赤尾屿、东沙这些），再往南的归附图
const HAINAN_S = Math.max(...PROVINCES.find(p => p.name === '海南省').rings.flat().map(p => p[1]));

// 地名与通道：只写经纬度，投影在这里算完，段模块只读坐标
// 冀东：故事的中心，S2 里冀东三处并成的那一点，S3 的三条线从这里出去（各地的点在 src/art/map-S.js 里）
const PLACES = { '冀东': [118.6, 39.6] };
const ROUTES = {
  '山海关': [[119.0, 39.4], [119.75, 40.0], [121.1, 41.1], [123.4, 41.8], [125.3, 43.9], [126.6, 45.8]],
  '冷口': [[118.7, 39.7], [118.9, 40.4], [120.5, 42.0], [123.0, 43.5], [125.3, 45.0], [126.5, 46.8]],
  '喜峰口': [[118.6, 39.6], [118.3, 40.5], [119.0, 42.2], [121.5, 44.0], [124.0, 45.5], [126.6, 45.8]],
};
// 三个省名落在省里、又让开 S3 那三条线走的走廊
const NE_LONLAT = { 辽宁: [124.90, 40.70], 吉林: [127.70, 43.30], 黑龙江: [125.10, 48.80] };
const CITY = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, project(v)]));
const ROUTE = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [k, v.map(project)]));
const NE = Object.fromEntries(Object.entries(NE_LONLAT).map(([k, v]) => [k, project(v)]));

const f6 = n => Number(n.toPrecision(12));
writeFileSync('src/art/map-data.js', `// 中国省级轮廓：自然资源部标准地图服务系统的 1:6000万 中国地图底图（与 GS(2019)1698号 同一份），只留画布坐标。
// 生成：node tools/geo.mjs <chinatopo.json>（原始数据不进仓库，来源与核对见 tools/geo.mjs 头注释）。
// 投影：CGCS2000 正轴等积割圆锥（Albers，25°N / 47°N，中央经线 110°E），和标准地图同一个；投影坐标到画布只做等比缩放和平移。
// 画布 ${W}×${H}。省界环按原样搬，没有抽稀。
export const CANVAS = { w: ${W}, h: ${H} };
export const PROVINCES = ${JSON.stringify(PROVINCES)};
// 重要岛点（钓鱼岛、赤尾屿、南海诸岛各群岛与黄岩岛、曾母暗沙等）
export const ISLANDS = ${JSON.stringify(ISLANDS)};
// 南海断续线十段
export const DASHES = ${JSON.stringify(DASHES)};
// 南海诸岛附图的取景框 [x0, y0, x1, y1]（画布坐标）；主图只画到海南岛最南端（y = HAINAN_S），往南的岛点归附图
export const NANHAI = ${JSON.stringify(NANHAI)};
export const HAINAN_S = ${HAINAN_S};
export const CITY = ${JSON.stringify(CITY)};
export const ROUTE = ${JSON.stringify(ROUTE)};
export const NE = ${JSON.stringify(NE)};
// 段模块要补别的经纬度点时用它：和上面的数据同一个投影、同一个画布
const E2 = ${f6(E2)}, E = Math.sqrt(E2), RAD = Math.PI / 180;
const qf = p => { const s = Math.sin(p); return (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E)); };
export const project = ([lon, lat]) => {
  const r = ${A} * Math.sqrt(${f6(CC)} - ${f6(N)} * qf(lat * RAD)) / ${f6(N)}, t = ${f6(N)} * (lon - ${LON0}) * RAD;
  return [${f6(OX)} + r * Math.sin(t) * ${f6(S)}, ${f6(OY)} - (${f6(RHO0)} - r * Math.cos(t)) * ${f6(S)}];
};
`);
const nPts = PROVINCES.reduce((a, p) => a + p.rings.reduce((b, r) => b + r.length, 0), 0);
console.log(`src/art/map-data.js：${PROVINCES.length} 个省级单位，${PROVINCES.reduce((a, p) => a + p.rings.length, 0)} 条环，${nPts} 个点；${ISLANDS.length} 个岛点，${DASHES.length} 段断续线`);
console.log(`画布 ${W}×${H}，${(1 / S / 1000).toFixed(2)} km/画布单位；南海附图取景 ${NANHAI.join(', ')}；海南岛最南 y=${HAINAN_S}`);
