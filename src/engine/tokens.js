// 设计 token：颜色、字、画幅。所有镜头只从这里取，不在镜头文件里写色值。
// 规则来自《高级感拆解》5.3：带色偏的近黑和近白，不用纯黑纯白；字最多两种；画面里只有影人身上有彩色。

export const W = 1920, H = 1080, CX = W / 2, CY = H / 2, FPS = 30;

export const C = {
  // 黑：暖黑是灯熄着的屋子，蓝黑是屏幕（第六轮之后）
  night: '#120f0c', night2: '#1d1813', screen: '#11171a',
  // 灯：琥珀火焰，火芯偏白
  lamp: '#f0a94e', lampHot: '#ffe2a8', lampDeep: '#b8621f',
  // 亮子：被灯照透的布，中心到四角
  cloth: '#efe2c4', clothMid: '#c9b48c', clothEdge: '#4a3b2a',
  // 驴皮：刮薄后的琥珀色，厚处发褐
  hide: '#d6ae74', hideThick: '#7a5130',
  // 影人的四种透明色（矿物颜料泡过的皮），只在影人身上出现
  red: '#b8352b', yellow: '#dcae2c', green: '#2f7d50', black: '#2a211a',
  // 字
  ink: '#1e1914', inkSoft: 'rgba(30,25,20,.62)', bone: '#e7e4dc', boneSoft: 'rgba(231,228,220,.55)',
};

// 字：标题和字幕用霞鹜文楷（OFL，仓库自带），标签和读数用等宽。
export const FONT = {
  kai: '"LXGW WenKai", "Kaiti SC", KaiTi, serif',
  mono: 'Menlo, "SF Mono", ui-monospace, monospace',
};

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function mixHex(a, b, u) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), ch = (n, s) => (n >> s) & 255;
  const m = s => Math.round(ch(A, s) + (ch(B, s) - ch(A, s)) * u);
  return '#' + [16, 8, 0].map(s => m(s).toString(16).padStart(2, '0')).join('');
}
