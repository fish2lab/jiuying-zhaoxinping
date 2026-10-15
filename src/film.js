// 时间线：把镜头表按剪辑版本排好，给出 renderAt(c, t)。播放器、出片、联系表、检查脚本都只调这一个函数。
// 第 0 帧是纯黑（A0 起手）且片尾暗回纯黑，首尾同一个像素，可以在展位上无缝循环。
import { W, H, FPS } from './engine/tokens.js';
import { reset, layer } from './engine/paint.js';
import { Projector } from './engine/light.js';
import { SEQS, CUTS, shotStatus } from './plan.js';
import { drawA } from './shots/A-open.js';
import { drawP } from './shots/P-light.js';
import { drawB } from './shots/B-screen.js';
import { drawSlate } from './shots/slate.js';

const DRAW = { A: drawA, P: drawP, B: drawB };

export function compile(cut = 'poc') {
  let t = 0, shots = [];
  const T = (CUTS[cut] || cut.split(',')).map(id => {
    const seq = SEQS.find(s => s.id === id);
    // poc 只放已施工的镜头；full 全放。段和镜都可以标已施工
    const use = seq.shots.filter(s => cut !== 'poc' || shotStatus(seq, s) === 'poc');
    if (!use.length) return null;
    const r = { seq, start: t, dur: use.reduce((a, s) => a + s.dur, 0), shots: [] }; let u = t;
    for (const s of use) { r.shots.push({ shot: s, start: u, status: shotStatus(seq, s) }); u += s.dur; }
    t += r.dur; return r;
  }).filter(Boolean);
  return { cut, T, DUR: t, FPS, shots: T.flatMap(x => x.shots.map(s => ({ id: s.shot.id, seq: x.seq.id, start: s.start, dur: s.shot.dur, status: s.status, beat: s.shot.beat }))) };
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
  const ctx = { scale, P, scratch, t, dur: film.DUR };
  const draw = s.status === 'poc' && DRAW[e.seq.id];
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

// 全片的声音事件：[绝对秒, 乐器, 参数]
export function cues(film) {
  const out = [];
  for (const e of film.T) for (const s of e.shots) for (const [t, kind, p] of s.shot.cues || []) out.push([s.start + t, kind, p || {}]);
  return out.sort((a, b) => a[0] - b[0]);
}
