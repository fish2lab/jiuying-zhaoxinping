// 段 S「一 · 源流」用的中国地图：轮廓是自然资源部标准地图服务系统的 1:6000万 中国地图底图（与 GS(2019)1698号 同一份，
// tools/geo.mjs 生成 map-data.js；来源、投影和合规的结论写在 src/shots/S-origin.js 头注释）。
// 本文件只把那份数据整理成画这幅图需要的样子：一圈圈的省界、三省的多边形、主图和南海诸岛附图的岛点、十个点和三条通道。
// 坐标一律先写经纬度，投影在 map-data.js 里算，本文件导出的都是画布坐标。
import { PROVINCES, CITY, ROUTE, NE as NE_PT, ISLANDS, DASHES, NANHAI, HAINAN_S, project } from './map-data.js';

// 投影：保持老签名 proj(lon, lat)，段模块照旧调用
export const proj = (lon, lat) => project([lon, lat]);

// 所有省的环：画陆地和国界都靠它。陆地的外轮廓就是这些环的并集，逐环填充即得。
export const RINGS = PROVINCES.flatMap(p => p.rings);
const RING_OF = name => (PROVINCES.find(p => p.name === name) || { rings: [] }).rings;

// 东北三省：一个省可能有多段环（本土 + 岛），所以是「环的数组」
export const NE = { liao: RING_OF('辽宁省'), jilin: RING_OF('吉林省'), heilong: RING_OF('黑龙江省') };

// 岛点：主图画海南岛最南端以北的（钓鱼岛、赤尾屿、东沙群岛等），南海诸岛全部进右下角的附图，附图里还有断续线十段
export const ISLES_MAIN = ISLANDS.filter(p => p[1] <= HAINAN_S);
export { ISLANDS, DASHES, NANHAI };

// 故事的中心：冀东。所有线从这里出去，S2 里冀东的三个点也往这里收。
export const EAST = CITY['冀东'];

// 开封（北宋汴京）：Y2 那块亮子往后拉，缩成这一点。各地的点从这里一圈圈往外亮。
export const KAIFENG = project([114.35, 34.79]);

// 各地的点：国家级名录「皮影戏 Ⅳ-91」下列着的地方里挑十处（2006 年第一批起历次公布，申报地区见中国非遗网项目页；
// 滦州没有单列的项目，它是唐山市辖的县级市，唐山皮影戏又称滦州影，所以和唐山、乐亭一组亮），
// 地图上一律写今天的县级行政区名（规则见 S-origin.js 头注释），经纬度取县市政府驻地。
// 冀东三处（唐山、乐亭、滦州）是后面叙事的源头，辽宁挑凌源、盖州两处，望奎是落点；另挑四处离得远的，显出「遍及全国」。
// 点亮的先后按离开封的远近排，一圈圈往外走（只是画法，不是传播年代），最后一个落在望奎。
// dx/dy 是名字相对点位的小偏移（画布单位），align 是名字贴在偏移的哪一边。
// 冀东三处挨得太近，名字排成一竖列摆到西南边（冀中平原上、开封以北），每个一条短引线连回点位；凌源的名字摆在它点位的左上，
// 让开 S2 里从冀东牵到望奎的那条弧。
// east：冀东本家；ne：东北各地（S2 里从冀东牵线过去）。
const LL = {
  唐山: [118.18, 39.63], 乐亭: [118.91, 39.43], 滦州: [118.70, 39.74],
  凌源: [119.40, 41.25], 盖州: [122.35, 40.40], 望奎: [126.48, 46.83],
  环县: [107.30, 36.57], 阆中: [105.97, 31.58], 海宁: [120.68, 30.51], 陆丰: [115.65, 22.95],
};
const OFF = {
  凌源: [-12, -14, 'right'], 盖州: [16, 10, 'left'], 望奎: [16, -18, 'left'],
  环县: [-20, 8, 'right'], 阆中: [-18, 8, 'right'], 海宁: [16, 8, 'left'], 陆丰: [16, 8, 'left'],
};
const LEAD = {
  滦州: { lx: 790, ly: 395, align: 'right' },
  唐山: { lx: 790, ly: 428, align: 'right' },
  乐亭: { lx: 790, ly: 461, align: 'right' },
};
const EASTS = ['唐山', '乐亭', '滦州'], NES = ['凌源', '盖州', '望奎'];
const AT = n => project(LL[n]);
const dist = n => Math.hypot(AT(n)[0] - KAIFENG[0], AT(n)[1] - KAIFENG[1]);
export const PLACES = Object.keys(LL).sort((a, b) => dist(a) - dist(b)).map(n => {
  const base = { n, p: AT(n), ...(EASTS.includes(n) ? { east: true } : {}), ...(NES.includes(n) ? { ne: true } : {}) };
  return LEAD[n] ? { ...base, lead: LEAD[n] } : { ...base, dx: OFF[n][0], dy: OFF[n][1], align: OFF[n][2] };
});

// 三条通道。gateIdx 是这条路线上的哪一个点挂出口名。
// map-data 里按关隘名（山海关/冷口/喜峰口）存，这里给成带「出」字的路线名，和分镜表一致。
const routeOrder = [['出山海关', '山海关', 1], ['出冷口', '冷口', 2], ['出喜峰口', '喜峰口', 2]];
export const ROUTES = routeOrder.map(([n, key, gateIdx]) => ({ n, gateIdx, p: ROUTE[key] }));

// 三个出口名的摆位：三条线挤在一条窄走廊里，冷口、喜峰口两个名字摆到走廊左边，山海关摆到右下，都不压线
export const GATES = [
  { n: '出冷口', route: 1, dx: -44, dy: 30, align: 'right' },
  { n: '出喜峰口', route: 2, dx: -18, dy: -4, align: 'right' },
  { n: '出山海关', route: 0, dx: 16, dy: 34, align: 'left' },
];

// 三个省名落在哪
export const NE_LABELS = [['辽宁', NE_PT['辽宁']], ['吉林', NE_PT['吉林']], ['黑龙江', NE_PT['黑龙江']]]
  .map(([n, p]) => ({ n, p }));

// 点亮的节奏在 plan.js 的 S1_PICK（筝声跟着它排），这里转一手，段模块照旧从这里取
export { S1_PICK as PICK } from '../plan.js';
