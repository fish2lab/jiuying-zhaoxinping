// 抽帧。
//   node tools/frames.mjs                         POC 全片 36 格联系表 → out/frames/poc-grid.jpg
//   node tools/frames.mjs --cut A --grid 24       只看序段
//   node tools/frames.mjs --at 9.5,12.3           整帧 → out/frames/poc-9.5.png
//   node tools/frames.mjs --from 5 --to 17        只在这段时间里均匀取
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFilm, ROOT, arg } from './browser.mjs';
const cut = arg('cut', 'poc'), grid = +arg('grid', 36), at = arg('at', ''), from = +arg('from', 0), to = arg('to', '');
const dir = resolve(ROOT, 'out/frames'); mkdirSync(dir, { recursive: true });
const { page, errors, info, close } = await openFilm('cut=' + cut);
console.log(`${cut}: ${info.DUR.toFixed(1)}s, ${info.shots.length} shots`);
const b64 = u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
if (at) for (const t of at.split(',').map(Number)) { const f = resolve(dir, `${cut}-${t}.png`); writeFileSync(f, b64(await page.evaluate(tt => __film.frame(tt), t))); console.log('wrote', f); }
else {
  const end = to ? +to : info.DUR, times = Array.from({ length: grid }, (_, k) => from + ((end - from - 0.04) * k) / Math.max(1, grid - 1));
  const f = resolve(dir, `${cut}-grid${from || to ? `-${from}-${end}` : ''}.jpg`); writeFileSync(f, b64(await page.evaluate(ts => __film.sheet(ts), times))); console.log('wrote', f);
}
await close();
if (errors.length) { console.error('page errors:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
