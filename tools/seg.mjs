// 单段预览：不用改 src/film.js 的 DRAW，直接 import 一个段模块，把它画成联系表或整帧。
// 并行施工时每个 worktree 都用它，谁也不碰共享文件。
//   node tools/seg.mjs --file A-open --cut A --fn drawA --grid 24
//   node tools/seg.mjs --file R2-fan --cut R2 --at 20,40
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFilm, ROOT, arg } from './browser.mjs';
import { seqById, shotStarts } from '../src/plan.js';

const file = arg('file', ''), seqId = arg('cut', ''), grid = +arg('grid', 24), at = arg('at', ''), fn = arg('fn', 'draw');
if (!file || !seqId) { console.error('用法：node tools/seg.mjs --file <段模块名> --cut <段id> [--grid 24 | --at 12,20]'); process.exit(2); }
const seq = seqById(seqId);
if (!seq) { console.error(`镜头表里没有段 ${seqId}`); process.exit(2); }
const dur = seq.shots.reduce((a, s) => a + s.dur, 0), T = shotStarts(seq);
const dir = resolve(ROOT, 'out/seg'); mkdirSync(dir, { recursive: true });

// 借播放器的离屏画布和 Projector，只换成这个段的 draw
const { page, errors, close } = await openFilm('cut=poc');
const b64 = u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
await page.evaluate(async ({ f, d, fn }) => {
  const mod = await import(`/src/shots/${f}.js`);
  if (typeof mod[fn] !== 'function') throw new Error(`${f}.js 里没有导出 ${fn}；用 --fn 指定（A-open 是 drawA）`);
  const film = await import('/src/film.js'), paint = await import('/src/engine/paint.js'), light = await import('/src/engine/light.js');
  const tokens = await import('/src/engine/tokens.js');
  const cv = document.createElement('canvas'); cv.width = tokens.W; cv.height = tokens.H;
  const c = cv.getContext('2d');
  const P = new light.Projector(tokens.W, tokens.H), scratch = paint.layer(tokens.W, tokens.H);
  window.__seg = {
    dur: d, shots: [],
    frame(tt, scale = 0.5, type = 'image/jpeg', q = 0.85) {
      const W = tokens.W, H = tokens.H;
      cv.width = W * scale; cv.height = H * scale;
      paint.reset(c); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(scale, 0, 0, scale, 0, 0);
      const ctx = { scale, P, scratch, t: tt, dur: d };
      c.save(); mod[fn](c, tt, ctx); c.restore();
      return cv.toDataURL(type, q);
    },
  };
}, { f: file, d: dur, fn });
const frame = (t, scale = 0.5, type = 'image/jpeg', q = 0.85) => page.evaluate(a => window.__seg.frame(a.t, a.s, a.y, a.q), { t, s: scale, y: type, q });

if (at) for (const t of at.split(',').map(Number)) {
  const f = resolve(dir, `${seqId}-${t}.png`);
  writeFileSync(f, b64(await frame(t, 0.5, 'image/png'))); console.log('wrote', f);
} else {
  const times = Array.from({ length: grid }, (_, k) => (dur - 0.05) * k / Math.max(1, grid - 1));
  // 段内时刻拼成联系表，标题写镜头号，方便对着镜头表看
  const html = await page.evaluate(async ({ ts, id, d }) => {
    const imgs = []; for (const t of ts) imgs.push(await window.__seg.frame(t, 0.32));
    const cols = 6, cell = 320, ch = Math.round(cell * 9 / 16), pad = 22, rows = Math.ceil(ts.length / cols);
    const S = document.createElement('canvas'); S.width = cols * cell; S.height = rows * (ch + pad);
    const g = S.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, S.width, S.height); g.font = '13px Menlo, monospace';
    for (let k = 0; k < ts.length; k++) {
      const im = new Image(); await new Promise(r => { im.onload = r; im.src = imgs[k]; });
      const x = (k % cols) * cell, y = Math.floor(k / cols) * (ch + pad);
      g.drawImage(im, x, y, cell, ch); g.fillStyle = '#ccc';
      const shot = shotAt(ts[k]);
      g.fillText(`${ts[k].toFixed(2)}s ${shot}`, x + 4, y + ch + 15);
    }
    function shotAt(t) { let acc = 0; for (const s of id.shots) { if (t < acc + s.dur) return s.id; acc += s.dur; } return id.shots.at(-1).id; }
    return S.toDataURL('image/jpeg', 0.9);
  }, { ts: times, id: seq, d: dur });
  const f = resolve(dir, `${seqId}-grid.jpg`); writeFileSync(f, b64(html)); console.log('wrote', f);
}
await close();
if (errors.length) { console.error('页面报错：\n' + [...new Set(errors)].join('\n')); process.exit(1); }
