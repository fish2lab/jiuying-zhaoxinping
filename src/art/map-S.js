// 段 S「二 · 源流」用的中国地图：轮廓来自公开行政区边界（tools/geo.mjs 生成 map-data.js），
// 不是手画的。本文件只把那份数据整理成画这幅图需要的样子：一圈圈的省界、三省的多边形、
// 十二个点和三条通道。坐标一律先写经纬度，投影在 map-data.js 里算，本文件的坐标都是画布坐标。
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

// 十二个点，按点亮的先后排。dx/dy 是名字相对点位的摆位（屏幕像素，不随镜头放大），
// align 是名字贴在摆位的哪一边。南方的两派标 south，S2 里留在原处不动。
const OFF = {
  陕西: [-16, 9, 'right'], 华县: [16, 30, 'left'], 唐山: [-16, -14, 'right'], 乐亭: [18, -4, 'left'],
  滦州: [4, -44, 'left'], 潮州: [-18, 8, 'right'], 台湾: [18, 8, 'left'], 辽南: [16, 36, 'left'],
  复州: [-16, 32, 'right'], 岫岩: [16, -22, 'left'], 龙江: [16, 4, 'left'], 望奎: [16, -18, 'left'],
};
const SOUTH = ['潮州', '台湾'];
export const PLACES = Object.keys(OFF).map(n => ({
  n, p: CITY[n], dx: OFF[n][0], dy: OFF[n][1], align: OFF[n][2], ...(SOUTH.includes(n) ? { south: true } : {}),
}));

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

// 点亮的节奏：每个点名之间隔多久（秒），和 S1 里梆子的节拍一致
export const PICK = { first: 0.90, step: 0.62 };
