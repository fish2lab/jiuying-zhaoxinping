// 从公开的中国省级边界数据生成 src/art/map-data.js：简化后的省级轮廓 + 画布坐标 + 地名 + 通道线。
// 数据源：阿里云 DataV 的公开行政区边界（areas_v3/bound/100000_full.json）。
//   node tools/geo.mjs <边界.json>
// 原始数据不进仓库（放临时目录即可），只把简化后的坐标写进源文件。
// 简化用 Douglas–Peucker，容差按画布像素给。
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('用法：node tools/geo.mjs <边界.json>'); process.exit(2); }

// ---------- 画布与投影：等距圆柱，标准纬线 40°N（中国大部分面积在这一带）----------
const W = 1680, H = 1180, PAD = 40;
const LON0 = 73.4, LON1 = 135.2, LAT0 = 53.6, LAT1 = 3.3;
const kx = Math.cos((40 * Math.PI) / 180);
const spanLon = (LON1 - LON0) * kx, spanLat = LAT0 - LAT1;
const scale = Math.min((W - PAD * 2) / spanLon, (H - PAD * 2) / spanLat);
const ox = PAD + ((W - PAD * 2) - spanLon * scale) / 2, oy = PAD + ((H - PAD * 2) - spanLat * scale) / 2;
const project = ([lon, lat]) => [ox + (lon - LON0) * kx * scale, oy + (LAT0 - lat) * scale];

// ---------- Douglas–Peucker ----------
function dp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let bi = -1, bd = eps;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
      const d = Math.hypot(px - ax - u * dx, py - ay - u * dy);
      if (d > bd) { bd = d; bi = i; }
    }
    if (bi > 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const ringArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
const r1 = n => Math.round(n * 10) / 10;

const geo = JSON.parse(readFileSync(src, 'utf8'));
const PROVINCES = [];
let rings = 0, dropped = 0;
for (const f of geo.features) {
  const name = f.properties.name || '', adcode = f.properties.adcode;
  if (adcode === 810000 || adcode === 820000) { dropped++; continue; }   // 港澳太小，主图上看不见
  const g = f.geometry, polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
  const out = [];
  for (const poly of polys) for (const ring of poly) {
    if (ringArea(ring) < 0.02) { dropped++; continue; }                  // 碎岛不画，否则点会糊成一团
    const pts = dp(ring.map(project), 0.6).map(([x, y]) => [r1(x), r1(y)]);
    if (pts.length >= 4) { out.push(pts); rings++; }
  }
  if (out.length) PROVINCES.push({ name, adcode, rings: out });
}

// 地名与通道：只写经纬度，投影在这里算完，段模块只读坐标
const PLACES = {
  '陕西': [109.0, 34.3], '华县': [109.8, 34.5], '唐山': [118.2, 39.6], '乐亭': [119.0, 39.4],
  '滦州': [118.7, 39.7], '潮州': [116.6, 23.7], '台湾': [121.0, 23.7], '辽南': [122.1, 39.5],
  '复州': [122.0, 39.6], '岫岩': [123.3, 40.3], '龙江': [126.6, 45.8], '望奎': [126.5, 46.8],
  '冀东': [118.6, 39.6],
};
const ROUTES = {
  '山海关': [[119.0, 39.4], [119.75, 40.0], [121.1, 41.1], [123.4, 41.8], [125.3, 43.9], [126.6, 45.8]],
  '冷口': [[118.7, 39.7], [118.9, 40.4], [120.5, 42.0], [123.0, 43.5], [125.3, 45.0], [126.5, 46.8]],
  '喜峰口': [[118.6, 39.6], [118.3, 40.5], [119.0, 42.2], [121.5, 44.0], [124.0, 45.5], [126.6, 45.8]],
};
const NE_LONLAT = { 辽宁: [123.00, 41.60], 吉林: [126.50, 44.00], 黑龙江: [125.10, 48.80] };
const CITY = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, project(v).map(r1)]));
const ROUTE = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [k, v.map(p => project(p).map(r1))]));
const NE = Object.fromEntries(Object.entries(NE_LONLAT).map(([k, v]) => [k, project(v).map(r1)]));

writeFileSync('src/art/map-data.js', `// 中国省级边界：从公开行政区边界数据简化而来，只留画布坐标，不做地理计算。
// 生成：node tools/geo.mjs <边界.json>（原始数据不进仓库）。投影见 tools/geo.mjs。
// 画布 ${W}×${H}，等距圆柱，标准纬线 40°N。每条 rings 是一串 [x, y]，按画布像素简化过。
export const CANVAS = { w: ${W}, h: ${H} };
export const PROJ = { LON0: ${LON0}, LAT0: ${LAT0}, kx: ${Number(kx.toFixed(6))}, s: ${Number(scale.toFixed(4))}, ox: ${Number(ox.toFixed(2))}, oy: ${Number(oy.toFixed(2))} };
export const PROVINCES = ${JSON.stringify(PROVINCES)};
export const CITY = ${JSON.stringify(CITY)};
export const ROUTE = ${JSON.stringify(ROUTE)};
export const NE = ${JSON.stringify(NE)};
// 段模块要补别的经纬度点时用它
export const project = ([lon, lat]) => [${Number(ox.toFixed(2))} + (lon - ${LON0}) * ${Number(kx.toFixed(6))} * ${Number(scale.toFixed(4))}, ${Number(oy.toFixed(2))} + (${LAT0} - lat) * ${Number(scale.toFixed(4))}];
`);
console.log(`src/art/map-data.js：${PROVINCES.length} 个省，${rings} 条环，丢掉 ${dropped} 个小环`);
console.log(`画布 ${W}×${H}，缩放 ${scale.toFixed(2)} px/度`);
