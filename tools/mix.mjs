// 只出声音：把整片（或 --from/--to 一段）离线混成 WAV，量响度用（ffmpeg -af ebur128）。
//   node tools/mix.mjs [--cut poc] [--from 0 --to 30] [--out out/mix.wav]
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { openFilm, ROOT, arg } from './browser.mjs';
const cut = arg('cut', 'poc'), out = resolve(ROOT, arg('out', `out/mix-${cut}.wav`));
const f = await openFilm('cut=' + cut), from = +arg('from', 0), to = +arg('to', f.info.DUR);
console.log('录音：' + ((await f.page.evaluate(() => __film.songs)).join('、') || '没读到'));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(await f.page.evaluate(({ a, d }) => __film.mixdown(a, d), { a: from, d: to - from }), 'base64'));
console.log(out);
if (f.errors.length) console.error(f.errors.join('\n'));
await f.close();
