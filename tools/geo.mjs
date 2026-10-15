// 从公开的中国省级边界数据生成 src/art/map-data.js：简化后的省级轮廓 + 投影好的画布坐标。
// 数据源：阿里云 DataV 的公开行政区边界（areas_v3/bound/100000_full.json）。
//   node tools/geo.mjs <边界.json>        # 生成 src/art/map-data.js
// 数据不进仓库（边界.json 放在临时目录即可），只把简化后的坐标写进源文件。
// 简化用 Douglas–Peucker，容差按画布像素给，保证肉眼看不出折线化。
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('用法：node tools/geo.mjs <边界.json>'); process.exit(2); }

// 画布和投影：等距圆柱，按北纬 40 度做标准纬线（中国大部分面积在这一带）
export const W = 1680, H = 1180, PAD = 40;
export const LON0 = 73.4, LON1 = 135.2, LAT0 = 53.6, LAT1 = 3.3;
const kx = Math.cos((40 * Math.PI) / 180);
const usableW = W - PAD * 2, usableH = H - PAD * 2;
const spanLon = (LON1 - LON0) * kx, spanLat = LAT0 - LAT1;
const s = Math.min(usableW / spanLon, usableH / spanLat);
const ox = PAD + (usableW - spanLon * s) / 2, oy = PAD + (usableH - spanLat * s) / 2;
export const project = ([lon, lat]) => [ox + (lon - LON0) * kx * s, oy + (LAT0 - lat) * s];

// Douglas–Peucker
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
const round1 = n => Math.round(n * 10) / 10;
function clean(ring, eps) {
  // 先投影到画布、再简化（容差按像素）
  const pts = dp(ring.map(project), eps).map(([x, y]) => [round1(x), round1(y)]);
  return pts.length >= 4 ? pts : null;
}

const geo = JSON.parse(readFileSync(src, 'utf8'));
const OUT = [];
let kept = 0, dropped = 0;
for (const f of geo.features) {
  const name = f.properties.name || '', adcode = f.properties.adcode;
  // 香港、澳门太小，画在主图上看不见，跳过；其余全留
  if (adcode === 810000 || adcode === 820000) { dropped++; continue; }
  const g = f.geometry, polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
  const rings = [];
  for (const poly of polys) for (const ring of poly) {
    // 太小的岛不画（面积小于约 0.02 平方度的环），否则点会碎成一团
    if (ringArea(ring) < 0.02) { dropped++; continue; }
    const c = clean(ring, 0.6);
    if (c) { rings.push(c); kept++; }
  }
  if (rings.length) OUT.push({ name, adcode, rings });
}

const body = `// 中国省级边界：从公开行政区边界数据简化而来，只保留画布坐标，不做地理计算。
// 生成：node tools/geo.mjs <边界.json>（原始数据不进仓库）。投影见 tools/geo.mjs。
// 画布 ${W}×${H}，等距圆柱，标准纬线 40°N。每条 rings 是一串 [x, y]，已按画布像素简化。
export const CANVAS = { w: ${W}, h: ${H} };
export const PROVINCES = ${JSON.stringify(OUT)};
export const CITY = null;   // 占位，下面替换
`;
// 地名的画布坐标：经纬度直接换算，写进同一个文件，段模块只读坐标不碰地理
const PLACES = {
  '陕西': [109.0, 34.3], '华县': [109.8, 34.5], '唐山': [118.2, 39.6], '乐亭': [119.0, 39.4],
  '滦州': [118.7, 39.7], '潮州': [116.6, 23.7], '台湾': [121.0, 23.7], '辽南': [122.1, 39.5],
  '复州': [122.0, 39.6], '岫岩': [123.3, 40.3], '龙江': [126.6, 45.8], '望奎': [126.5, 46.8],
  '冀东': [118.6, 39.6],
};
const cityCoords = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, project(v).map(round1)]));

// 三条通道：冀东 → 关隘 → 省（都写经纬度，段模块只管画线）
const ROUTES = {
  '山海关': [[119.0, 39.4], [119.75, 40.0], [121.1, 41.1], [123.4, 41.8], [125.3, 43.9], [126.6, 45.8]],
  '冷口': [[118.7, 39.7], [118.9, 40.4], [120.5, 42.0], [123.0, 43.5], [125.3, 45.0], [126.5, 46.8]],
  '喜峰口': [[118.6, 39.6], [118.3, 40.5], [119.0, 42.2], [121.5, 44.0], [124.0, 45.5], [126.6, 45.8]],
};
const routeCoords = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [k, v.map(p => project(p).map(round1))]));

writeFileSync('src/art/map-data.js', body.replace('export const CITY = null;   // 占位，下面替换',
  `export const CITY = ${JSON.stringify(cityCoords)};\nexport const ROUTE = ${JSON.stringify(routeCoords)};`));
console.log(`src/art/map-data.js：${OUT.length} 个省，${kept} 条环，丢掉 ${dropped} 个小环`);
console.log(`投影：画布 ${W}×${H}，缩放 ${s.toFixed(2)} px/度`);
