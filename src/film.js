// 时间线：把镜头表按剪辑版本排好，给出 renderAt(c, t)。播放器、出片、联系表、检查脚本都只调这一个函数。
// 第 0 帧是纯黑（A0 起手）且片尾暗回纯黑，首尾同一个像素，可以在展位上无缝循环。
import { W, H, FPS } from './engine/tokens.js';
import { reset, layer } from './engine/paint.js';
import { Projector } from './engine/light.js';
import { SEQS, CUTS, SCORE, PHRASES, SCALE, tone, shotStatus, shotStarts, realDur, toReal, toDesign } from './plan.js';
import { DRAW } from './shots/registry.js';
import { drawSlate } from './shots/slate.js';

export function compile(cut = 'poc') {
  let t = 0, shots = [];
  const T = (CUTS[cut] || cut.split(',')).map(id => {
    const seq = SEQS.find(s => s.id === id);
    // poc 只放已施工的镜头；full 全放。段和镜都可以标已施工
    const use = seq.shots.filter(s => cut !== 'poc' || shotStatus(seq, s) === 'poc');
    if (!use.length) return null;
    // start/dur 是真实秒（含 hold）；d0 是这一镜在段内的设计秒起点，段模块按设计秒画
    const D0 = shotStarts(seq), r = { seq, start: t, dur: use.reduce((a, s) => a + realDur(s), 0), shots: [] }; let u = t;
    for (const s of use) { r.shots.push({ shot: s, start: u, dur: realDur(s), d0: D0[s.id], status: shotStatus(seq, s) }); u += realDur(s); }
    t += r.dur; return r;
  }).filter(Boolean);
  return { cut, T, DUR: t, FPS, shots: T.flatMap(x => x.shots.map(s => ({ id: s.shot.id, seq: x.seq.id, start: s.start, dur: s.dur, status: s.status, beat: s.shot.beat }))) };
}

export function locate(film, t) {
  t = Math.max(0, Math.min(film.DUR - 1e-6, t));
  const e = film.T.find(x => t < x.start + x.dur) || film.T.at(-1);
  const s = e.shots.find(x => t < x.start + x.dur) || e.shots.at(-1), tShot = t - s.start;
  // tau 是段内设计秒：hold 放慢的那几段在这里换回去
  return { e, s, tau: s.d0 + toDesign(s.shot, tShot), tShot };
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
    if (draw) draw(c, tau, ctx); else drawSlate(c, e.seq, s.shot, tShot / s.dur, tShot);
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
  // cue 的秒是镜内设计秒，按 hold 的曲线挪到真实秒；带 dur 的持续音跟着拉长
  for (const e of film.T) for (const s of e.shots) for (const [t, kind, p = {}] of s.shot.cues || []) {
    const at = toReal(s.shot, t);
    out.push([s.start + at, kind, p.dur && kind !== 'song' && kind !== 'clip' ? { ...p, dur: toReal(s.shot, t + p.dur) - at } : p]);
  }
  // 配乐底子：SCORE 每一节按镜号起止换成真实秒，筝和箫各自把乐句一遍遍轮下去，铺到止点为止（箫的音要在止点前吹完）
  const at = (id, d) => { for (const e of film.T) for (const s of e.shots) if (s.shot.id === id) return s.start + (d == null ? s.dur : toReal(s.shot, d)); return null; };
  for (const sc of SCORE) {
    const a = at(sc.from, sc.at || 0), b = at(sc.to, sc.until); if (a == null || b == null) continue;
    for (const kind of ['pluck', 'xiao']) {
      const names = sc[kind] || []; let t0 = a;
      for (let k = 0; names.length && t0 < b; k++) {
        const ph = PHRASES[names[k % names.length]];
        for (const [bt, d, len] of ph[kind] || []) {
          const t = t0 + bt * sc.beat, dur = (len || 0) * sc.beat;
          if (t + dur < b) out.push([t, kind, kind === 'xiao' ? { n: tone(SCALE.xiao, d), dur, g: sc.g } : { n: tone(SCALE.pluck, d), g: sc.g * 0.8 }]);
        }
        t0 += ph.len * sc.beat;
      }
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}
