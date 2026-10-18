// 段 S「一 · 源流」用的中国地图：轮廓来自公开行政区边界（tools/geo.mjs 生成 map-data.js），
// 不是手画的。本文件只把那份数据整理成画这幅图需要的样子：一圈圈的省界、三省的多边形、
// 十八个点和三条通道。坐标一律先写经纬度，投影在 map-data.js 里算，本文件的坐标都是画布坐标。
import { PROVINCES, CITY, ROUTE, NE as NE_PT, project } from './map-data.js';

// 投影：保持老签名 proj(lon, lat)，段模块照旧调用
export const proj = (lon, lat) => project([lon, lat]);

// 所有省的环：画陆地和国界都靠它。陆地的外轮廓就是这些环并集，直接逐环填充即得。
export const RINGS = PROVINCES.flatMap(p => p.rings);
const RING_OF = name => (PROVINCES.find(p => p.name === name) || { rings: [] }).rings;

// 东北三省：一个省可能有多段环（本土 + 岛），所以是「环的数组」
export const NE = { liao: RING_OF('辽宁省'), jilin: RING_OF('吉林省'), heilong: RING_OF('黑龙江省') };

// 故事的中心：冀东。所有线从这里出去，S2 里北方的点也往这里收。
export const EAST = CITY['冀东'];

// 汴京（开封）：Y2 那块亮子往后拉，缩成这一点。各地的点从这里一圈圈往外亮。
export const KAIFENG = project([114.35, 34.79]);

// 各地的点：只用国家级名录「皮影戏 Ⅳ-91」下列着的地方（2006 第一批、2008 扩展，国发〔2006〕18号、〔2008〕19号），
// 名字取短的地名。点亮的先后按离汴京的远近排，一圈圈往外走（只是画法，不是传播年代）。
// dx/dy 是名字相对点位的小偏移（画布单位），align 是名字贴在偏移的哪一边。
// 冀东三个（唐山/乐亭/滦州）挨得太近，名字排成一竖列摆到西北边（内蒙古那片空处），每个一条短引线连回点位；
// 盖州、复州同样摆到黄海那边。
// east：冀东本家；ne：东北各地（S2 里从冀东牵线过去）。
const LL = {
  华县: [109.76, 34.51], 环县: [107.30, 36.57], 青海: [101.78, 36.62], 孝义: [111.78, 37.14], 阆中: [105.97, 31.58],
  衡山: [112.70, 27.25], 江汉: [113.45, 30.36], 冀南: [114.50, 37.07], 泰山: [117.10, 36.20], 海宁: [120.68, 30.51],
  陆丰: [115.65, 22.95], 凌源: [119.40, 41.25], 盖州: [122.35, 40.40],
};
const AT = n => (LL[n] ? project(LL[n]) : CITY[n]);
const OFF = {
  华县: [16, 26, 'left'], 环县: [-14, 8, 'right'], 青海: [-16, 8, 'right'], 孝义: [0, -16, 'center'], 阆中: [-16, 8, 'right'],
  衡山: [16, 8, 'left'], 江汉: [-16, 8, 'right'], 冀南: [16, -8, 'left'], 泰山: [16, 22, 'left'], 海宁: [16, 8, 'left'],
  陆丰: [16, 8, 'left'], 凌源: [16, -8, 'left'], 望奎: [16, -18, 'left'],
};
const LEAD = {
  滦州: { lx: 1040, ly: 256, align: 'right' },
  唐山: { lx: 1040, ly: 287, align: 'right' },
  乐亭: { lx: 1040, ly: 318, align: 'right' },
  盖州: { lx: 1202, ly: 338, align: 'left' },
  复州: { lx: 1202, ly: 366, align: 'left' },
};
const EASTS = ['唐山', '乐亭', '滦州'], NES = ['凌源', '盖州', '复州', '望奎'];
const NAMES = ['华县', '环县', '青海', '孝义', '阆中', '衡山', '江汉', '冀南', '泰山', '海宁', '陆丰', '唐山', '乐亭', '滦州', '凌源', '盖州', '复州', '望奎'];
const dist = n => Math.hypot(AT(n)[0] - KAIFENG[0], AT(n)[1] - KAIFENG[1]);
export const PLACES = NAMES.slice().sort((a, b) => dist(a) - dist(b)).map(n => {
  const base = { n, p: AT(n), ...(EASTS.includes(n) ? { east: true } : {}), ...(NES.includes(n) ? { ne: true } : {}) };
  return LEAD[n] ? { ...base, lead: LEAD[n] } : { ...base, dx: OFF[n][0], dy: OFF[n][1], align: OFF[n][2] };
});

// 三条通道。gateIdx 是这条路线上的哪一个点挂出口名。
// map-data 里按关隘名（山海关/冷口/喜峰口）存，这里给成带「出」字的路线名，和分镜表一致。
const routeOrder = [['出山海关', '山海关', 1], ['出冷口', '冷口', 2], ['出喜峰口', '喜峰口', 2]];
export const ROUTES = routeOrder.map(([n, key, gateIdx]) => ({ n, gateIdx, p: ROUTE[key] }));

// 三个出口名的摆位
export const GATES = [
  { n: '出冷口', route: 1, dx: -14, dy: 38, align: 'right' },
  { n: '出喜峰口', route: 2, dx: 0, dy: -26, align: 'center' },
  { n: '出山海关', route: 0, dx: 16, dy: 34, align: 'left' },
];

// 三个省名落在哪
export const NE_LABELS = [['辽宁', NE_PT['辽宁']], ['吉林', NE_PT['吉林']], ['黑龙江', NE_PT['黑龙江']]]
  .map(([n, p]) => ({ n, p }));

// 点亮的节奏在 plan.js 的 S1_PICK（梆子 cue 跟着它排），这里转一手，段模块照旧从这里取
export { S1_PICK as PICK } from '../plan.js';
