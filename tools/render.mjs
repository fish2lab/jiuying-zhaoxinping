// 出片：N 个无头页面各画一段帧，交给 ffmpeg，配上离线混好的声音。
//   node tools/render.mjs [--cut poc] [--jobs 4] [--scale 1] [--from 0 --to 20] [--out out/ying-poc.mp4]
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { openFilm, ROOT, arg } from './browser.mjs';
const cut = arg('cut', 'poc'), jobs = +arg('jobs', 4), scale = +arg('scale', 1), out = resolve(ROOT, arg('out', `out/ying-${cut}.mp4`)), FF = process.env.FFMPEG || 'ffmpeg';
try { execFileSync(FF, ['-version'], { stdio: 'ignore' }); } catch { console.error('找不到 ffmpeg（设 FFMPEG=路径）'); process.exit(2); }
const tmp = resolve(ROOT, 'out/render-tmp'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const pages = [await openFilm('cut=' + cut)];
const { DUR, FPS } = pages[0].info, from = +arg('from', 0), to = +arg('to', DUR), F0 = Math.round(from * FPS), N = Math.round(to * FPS) - F0;
console.log(`${cut}: ${N} 帧 × ${jobs} 路 → ${out}`);
// 唱段录音读没读到（读不到就是合成锣鼓顶上，片子照样出，但要让人知道）
const songs = await pages[0].page.evaluate(() => __film.songs);
console.log(songs.length ? `录音：${songs.join('、')}` : '录音：没读到（$YING_REFS 下没有），R4c 用合成锣鼓');
writeFileSync(resolve(tmp, 'audio.wav'), Buffer.from(await pages[0].page.evaluate(({ a, d }) => __film.mixdown(a, d), { a: from, d: N / FPS }), 'base64'));
for (let j = 1; j < jobs; j++) pages.push(await openFilm('cut=' + cut));
const t0 = Date.now(); let done = 0;
const files = await Promise.all(pages.map(async ({ page }, j) => {
  const a = F0 + Math.floor((N * j) / jobs), b = F0 + Math.floor((N * (j + 1)) / jobs), file = resolve(tmp, `seg${j}.mp4`);
  const ff = spawn(FF, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((ok, no) => ff.on('close', c => (c ? no(new Error('ffmpeg ' + c)) : ok())));
  for (let i = a; i < b; i++) {
    const url = await page.evaluate(({ t, s }) => __film.frame(t, s, 'image/jpeg', 0.95), { t: i / FPS, s: scale });
    if (!ff.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    if (++done % 300 === 0) console.log(`${done}/${N}，${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await closed; return file;
}));
writeFileSync(resolve(tmp, 'list.txt'), files.map(f => `file '${f}'`).join('\n'));
execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', resolve(tmp, 'list.txt'), '-i', resolve(tmp, 'audio.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
const errors = pages.flatMap(p => p.errors); for (const p of pages) await p.close();
console.log(`done ${out}（${((Date.now() - t0) / 1000).toFixed(0)}s）`);
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
