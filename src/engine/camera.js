// 镜头：看向世界坐标 (x, y)，缩放 z，转角 r。画面中心对准 (x, y)。
import { CX, CY } from './tokens.js';

export const camMatrix = ({ x, y, z, r = 0 }) => {
  const co = Math.cos(r) * z, si = Math.sin(r) * z;
  return [co, si, -si, co, CX - (co * x - si * y), CY - (si * x + co * y)];
};
export const toScreen = (cam, [px, py]) => { const m = camMatrix(cam); return [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]]; };
// 在镜头下画：scale 是输出缩放（出片 1，高清屏 2）
export function withCam(c, cam, scale, fn) {
  const m = camMatrix(cam);
  c.save(); c.setTransform(m[0] * scale, m[1] * scale, m[2] * scale, m[3] * scale, m[4] * scale, m[5] * scale); fn(); c.restore();
}
