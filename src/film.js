// 时间线：把镜头表按剪辑版本排好，给出 renderAt(c, t)。播放器、出片、联系表、检查脚本都只调这一个函数。
import { W, H, FPS } from './engine/tokens.js';
import { reset, layer } from './engine/paint.js';
import { Projector } from './engine/light.js';
import { SEQS, CUTS } from './plan.js';
import { drawA } from './shots/A-jing.js';
import { drawB } from './shots/B-screen.js';
import { drawSlate } from './shots/slate.js';

const DRAW = { A: drawA, B: drawB };

export function compile(cut = 'poc') {
  let t = 0;
  const T = (CUTS[cut] || cut.split(',')).map(id => {
    const seq = SEQS.find(s => s.id === id), dur = seq.shots.reduce((a, s) => a + s.dur, 0);
    const r = { seq, start: t, dur, shots: [] }; let u = t;
    for (const s of seq.shots) { r.shots.push({ shot: s, start: u }); u += s.dur; }
    t += dur; return r;
  });
  return { cut, T, DUR: t, FPS, shots: T.flatMap(x => x.shots.map(s => ({ id: s.shot.id, seq: x.seq.id, start: s.start, dur: s.shot.dur, status: x.seq.status, beat: s.shot.beat }))) };
}

export function locate(film, t) {
  t = Math.max(0, Math.min(film.DUR - 1e-6, t));
  const e = film.T.find(x => t < x.start + x.dur) || film.T.at(-1);
  const s = e.shots.find(x => t < x.start + x.shot.dur) || e.shots.at(-1);
  return { e, s, tau: t - e.start, tShot: t - s.start };
}

// 离屏层按输出像素大小缓存（只是缓存，画面仍只由 t 决定）
const pools = new Map();
function pool(pw, ph) {
  const k = pw + 'x' + ph;
  if (!pools.has(k)) pools.set(k, { P: new Projector(pw, ph), scratch: layer(pw, ph) });
  return pools.get(k);
}

export function renderAt(film, c, t, scale = 1) {
  const { e, s, tau, tShot } = locate(film, t), pw = Math.round(W * scale), ph = Math.round(H * scale), { P, scratch } = pool(pw, ph);
  reset(c); c.fillStyle = '#000'; c.fillRect(0, 0, pw, ph); c.setTransform(scale, 0, 0, scale, 0, 0);
  const ctx = { scale, P, scratch, t, dur: film.DUR, thumb: (tt, w, h) => thumb(film, tt, w, h) };
  const draw = e.seq.status === 'poc' && DRAW[e.seq.id];
  try {
    c.save();
    if (draw) draw(c, tau, ctx); else drawSlate(c, e.seq, s.shot, tShot / s.shot.dur, tShot);
    c.restore();
  } catch (err) {
    reset(c); c.fillStyle = '#400'; c.fillRect(0, 0, pw, ph); c.fillStyle = '#fff'; c.font = '28px monospace'; c.fillText(`${s.shot.id}: ${err.message}`, 40, 60); console.error(err);
  }
  reset(c);
  return { seq: e.seq.id, shot: s.shot.id };
}

// 片中引用自己的画面（B2 联系表）：按 POC 版的时刻画，缩略图缓存
const thumbs = new Map();
let pocFilm = null;
function thumb(film, t, w, h) {
  const k = `${t}|${w}`;
  if (!thumbs.has(k)) {
    pocFilm = pocFilm || compile('poc');
    const L = layer(w * 2, h * 2); renderAt(pocFilm, L.c, t, (w * 2) / W); thumbs.set(k, L.cv);
  }
  return thumbs.get(k);
}

// 全片的声音事件：[绝对秒, 乐器, 参数]
export function cues(film) {
  const out = [];
  for (const e of film.T) for (const s of e.shots) for (const [t, kind, p] of s.shot.cues || []) out.push([s.start + t, kind, p || {}]);
  return out.sort((a, b) => a[0] - b[0]);
}
