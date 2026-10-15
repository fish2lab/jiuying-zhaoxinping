// 空间：正交（轴测）镜头。光路、亮子、两副结构这几轮要把灯、皮、布摆进同一个立体空间里看。
//
// 世界坐标：x 是光轴（灯在负 x，布在 x=0，观众在正 x），y 朝上，z 横过布面。单位是像素（z=1 时）。
// 正交投影下平面到屏幕是仿射的，所以一张贴图（影人、布上的影子）用三个角点就能精确贴到斜放的板上，
// 不用逐像素投射。灯的光路在世界里按几何光学算，再投到屏幕上。
import { CX, CY } from './tokens.js';

// cam = { yaw, pitch, z, at: [x, y, z], sx, sy }：yaw 绕 y 轴转（0 是正对光轴侧面看），pitch 俯角；
// at 是画面中心对准的世界点，(sx, sy) 是它落在屏幕上的位置（默认画面中心）。
export function view(cam) {
  const { yaw = 0, pitch = 0.5, z = 1, at = [0, 0, 0], sx = CX, sy = CY } = cam;
  const cy = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // 右向量与上向量（屏幕 x、屏幕 -y），前向量指向画面里面（深度，越大越远）
  const R = [cy, 0, -sy_], U = [-sy_ * sp, cp, -cy * sp], F = [sy_ * cp, sp, cy * cp];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const o = [dot(R, at), dot(U, at)];
  const P = p => [sx + z * (dot(R, p) - o[0]), sy - z * (dot(U, p) - o[1])];
  return { P, depth: p => -dot(F, p), R, U, F, z, cam };
}

// 一张贴图贴到世界里的一块平面上：origin 是贴图 (0,0) 的世界点，eu / ev 是贴图 +x / +y 每像素对应的世界向量。
// 之后在 fn 里按贴图坐标画（drawImage(tex, 0, 0) 就对上了）。
export function onPlane(c, V, origin, eu, ev, fn) {
  const o = V.P(origin), a = V.P([origin[0] + eu[0], origin[1] + eu[1], origin[2] + eu[2]]), b = V.P([origin[0] + ev[0], origin[1] + ev[1], origin[2] + ev[2]]);
  c.save(); c.transform(a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]); fn(); c.restore();
}

// 垂直于光轴、位于 x 处的平面（布、影人、皮都在这种面上）。平面坐标 (u, v)：u 沿 +z，v 向下（贴图惯例），
// (u, v) = (0, 0) 落在世界 (x, top, left)。
export const axisPlane = (c, V, x, left, top, fn) => onPlane(c, V, [x, top, left], [0, 0, 1], [0, -1, 0], fn);

// 平面上的一点 → 世界点（同上的约定）
export const planePt = (x, left, top, u, v) => [x, top - v, left + u];

// 多边形（世界点）
export function poly3(c, V, pts) {
  c.beginPath(); pts.forEach((p, i) => { const s = V.P(p); i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); }); c.closePath();
}
export function line3(c, V, a, b) { const p = V.P(a), q = V.P(b); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }

// 盒子：min/max 角点；返回朝着镜头的三个面（顶、两个侧面），每面带一个用于明暗的法向编号
export function boxFaces(V, [x0, y0, z0], [x1, y1, z1]) {
  const F = V.F, faces = [];
  const P = (x, y, z) => [x, y, z];
  // 法向朝镜头（与 F 点积为正）的面才画
  if (F[1] > 0) faces.push({ n: 'top', pts: [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)] });
  faces.push(F[0] < 0 ? { n: 'x', pts: [P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)] } : { n: 'x', pts: [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)] });
  faces.push(F[2] < 0 ? { n: 'z', pts: [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)] } : { n: 'z', pts: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)] });
  return faces;
}

// 两个镜头之间插值（角度、缩放在对数空间、对准点线性）
export function mixCam(A, B, u) {
  const L = (a, b) => a + (b - a) * u;
  return { yaw: L(A.yaw, B.yaw), pitch: L(A.pitch, B.pitch), z: A.z * Math.pow(B.z / A.z, u), at: A.at.map((v, i) => L(v, B.at[i])), sx: L(A.sx ?? CX, B.sx ?? CX), sy: L(A.sy ?? CY, B.sy ?? CY) };
}
