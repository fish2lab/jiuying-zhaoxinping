// 箱（R5）用的四类角，和影箱右格里那一族头茬。
//
// 四类角都照望奎影人的形制刻，用同一套家什（kit.js）和同一副影身（wusheng.js 的 buildBody），换的是头茬、配色和衣形：
//   生：武生，就是 wusheng.js 那一个（照薛丁山），阳刻空脸、帅盔、翎子；
//   旦：照樊梨花，阳刻空脸、凤冠立三只凤头、冠下垂珠；绿袄，长裙落地，裙上两圈同心纹、裙脚一片网；
//   净：阴刻实脸、七分像，整张红脸、刻空大眼和腮纹，满髯；腰系一条青玉带；
//   丑：阴刻实脸，眼鼻之间刻空一块豆腐块；小毡帽，头大身矮。
// R5 那边按表画：solveT / drawT / placePose / neckOf，以及 familyTable（第 i 颗头茬）。由来那一段（Y）借的是旦。
import { lerp } from '../engine/time.js';
import { C, mixHex } from '../engine/tokens.js';
import { S, disc, makeTable, solveTable, drawTable, mapPart } from './kit.js';
import { makeHead, hatSpec, beard, NECK } from './heads.js';
import { TABLE, PARTS as SHENG_PARTS, buildBody, WAIST } from './wusheng.js';

export const SHENG = TABLE;

// 长裙：从腰一路张到脚面，前后各一圈同心纹，裙脚一片网、一排齿，脚尖从裙下露一点
function longSkirt(main, alt, seed) {
  const poly = S([[-56, WAIST - 8], [50, WAIST - 8], [60, -320], [92, -170], [132, -30], [120, -14], [40, -10], [-60, -10], [-142, -16], [-150, -34], [-104, -170], [-70, -320]], 4);
  const rings = (c, r) => [
    { color: C.red, poly: disc(c[0], c[1], r, 40), iw: 4 },
    { color: C.green, poly: disc(c[0], c[1], r * 0.74, 36), iw: 4 },
    { color: C.yellow, poly: disc(c[0], c[1], r * 0.48, 30), iw: 4 },
    { color: C.red, poly: disc(c[0], c[1], r * 0.24, 24), iw: 4, cuts: [{ kind: 'flower', c, r: r * 0.2, n: 6, free: true }] },
  ];
  const R1 = [-54, -150], R2 = [50, -138];
  return {
    parent: 'chest', pivot: [0, WAIST], color: main, order: 6, poly,
    zones: [
      { color: alt, poly: S([[-56, WAIST - 6], [50, WAIST - 6], [54, -350], [-62, -350]], 3), iw: 4.4, cuts: [{ kind: 'dashes', path: [[-50, -372], [46, -372]], gap: 10, len: 16, w: 3.4, margin: 3 }] },
      ...rings(R1, 56), ...rings(R2, 48),
      { color: C.green, poly: S([[-148, -40], [-128, -86], [118, -84], [130, -36], [120, -14], [-140, -16]], 3), cuts: [{ kind: 'net', cell: 8.6, r: 2.6, margin: 3 }] },
    ],
    cuts: [
      { kind: 'arcs', c: R1, radii: [50, 36], seg: 0.34, gap: 0.2, w: 4, free: true },
      { kind: 'arcs', c: R2, radii: [43, 31], seg: 0.34, gap: 0.2, w: 4, free: true },
      { kind: 'scale', size: 11, seed, margin: 4, region: S([[-64, -340], [56, -340], [70, -260], [-80, -260]], 2) },
    ],
    // 两只鞋尖都从裙下露出来：前脚在裙摆前沿，后脚错半步落在裙摆当中（原来只刻了前脚，旦缺一只脚）
    subs: [
      { color: C.black, ow: 3, poly: S([[-110, -14], [-112, 0], [-168, 0], [-176, -8], [-150, -16]], 3) },
      { color: C.black, ow: 3, poly: S([[24, -14], [22, 0], [-36, 0], [-44, -8], [-20, -16]], 3) },
    ],
  };
}

// 旦（樊梨花的头）：凤冠、阳刻空脸；绿袄红袖，长裙落地；胸前护心镜换成一朵大牡丹
export const DAN = (() => {
  const b = buildBody({ robe: C.green, apron: C.red, arm: C.red, cuff: C.yellow });
  delete b.legFront; delete b.legBack;
  b.skirt = longSkirt(C.yellow, C.red, 65);
  const z = b.chest.zones.find(q => q.cuts?.[0]?.kind === 'flower');
  z.color = C.red; z.poly = disc(-20, -492, 34, 36); z.cuts = [{ kind: 'flower', c: [-20, -492], r: 30, n: 12, thin: 0.4, free: true }];
  return makeTable('dan', { ...b, head: makeHead('dan', 'phoenix') });
})();

// 净：阴刻红脸、满髯；绿蟒红甲，腰系青玉带
export const JING = (() => {
  const b = buildBody({ robe: C.green, apron: C.red, arm: C.green, cuff: C.red, legs: C.red });
  const belt = b.chest.zones.find(q => q.color === C.black && q.iw === 0);
  belt.color = mixHex(C.green, C.bone, 0.45); belt.iw = 4;
  b.chest.zones.push({ color: mixHex(C.green, C.bone, 0.75), poly: S([[-26, -430], [14, -430], [14, -400], [-26, -400]], 2), iw: 3.6 });   // 玉牌
  const head = makeHead('jing', { ...hatSpec('helmet', { k: 0.3 }), lance: 0, colors: [C.black, C.red, C.yellow] }, { more: [beard()] });
  return makeTable('jing', { ...b, head });
})();

// 丑：影身整体缩到八成（头大身矮），头茬不缩、落在缩过的领口上；黄袄绿袖，小毡帽
export const CHOU = (() => {
  const k = 0.8, b = buildBody({ robe: C.yellow, apron: C.green, arm: C.yellow, cuff: C.green, legs: C.red }), p = {};
  for (const [key, part] of Object.entries(b)) p[key] = mapPart(part, ([x, y]) => [x * k, y * k], k);
  const neck = [NECK[0] * k, NECK[1] * k];
  p.head = mapPart(makeHead('chou', 'cap'), ([x, y]) => [x - NECK[0] + neck[0], y - NECK[1] + neck[1]]);
  return makeTable('chou', p);
})();

export const ROLES = { sheng: SHENG, dan: DAN, jing: JING, chou: CHOU };
export const ROLE_ORDER = ['sheng', 'dan', 'jing', 'chou'];

export const solveT = (T, pose) => solveTable(T, pose);
// only: null 全画 | 'head' 只画头茬 | 'body' 只画影身；orn.ribbon 要不要挂盔后飘带
export function drawT(g, T, M, o = {}) {
  const { orn = {} } = o;
  drawTable(g, T, M, { ...o, ribbons: !!orn.ribbon });
}

// 让表空间里的点 at 落在屏幕坐标 target 上时的位姿（d = 0 时表空间与屏幕同尺度）
export function placePose(T, at, target, s = 1, a = {}) {
  return { x: target[0] - s * at[0], y: target[1] - s * at[1], s, a };
}
// 头的接点（脖子）在表空间的位置
export const neckOf = T => T.parts.head.pivot;
// 头茬贴片在屏幕上的宽高（按 s 缩放），排层时用来算间距
export const headSize = (T, s = 1) => [(T.headBox[2] - T.headBox[0]) * s, (T.headBox[3] - T.headBox[1]) * s];

// ---------- 一族头茬：128 颗头（原来 R5c「一路刀法」逐颗翻，现在只给 R5a 影箱右格摆十二颗）----------
// 同一张脸（生 的阳刻空脸、同一道眉眼）、同一副刀法（额子一串珠、护耳一片网、盔顶一片圆点、团花）；
// 只有帽子是序号 i 的连续函数：五种帽（盔、冠、巾、纱帽、罗帽）轮着来，段内帽高、帽深、团花大小连续变。
// 第 128 颗（i=127）就是生 本人那颗帅盔。
const FAM_HATS = ['helmet', 'crown', 'scarf', 'official', 'cap'];
const FAM_END = [25, 50, 76, 102, 127];
const famCache = new Map();
function famBlock(i) {
  for (let b = 0; b < 5; b++) if (i < FAM_END[b]) return { kind: FAM_HATS[b], start: b ? FAM_END[b - 1] : 0, end: FAM_END[b] };
  return { kind: FAM_HATS[4], start: FAM_END[3], end: FAM_END[4] };
}
export function familyTable(i) {
  if (i >= 127) return SHENG;
  if (!famCache.has(i)) {
    const { kind, start, end } = famBlock(i), hu = (i - start) / (end - start), gu = i / 126;
    const spec = hatSpec(kind, { k: hu });
    spec.h *= lerp(0.92, 1.08, gu);
    famCache.set(i, makeTable('sheng', { chest: SHENG_PARTS.chest, head: makeHead('sheng', spec) }));
  }
  return famCache.get(i);
}
