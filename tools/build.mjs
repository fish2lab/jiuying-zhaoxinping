// 构建：把 ES 模块打成一个脚本，连同裁过的字体内联进 dist/index.html。双击就能放，不要网络、不要服务器。
//   node tools/build.mjs [--songs] [--out dist/index.html]
//   --songs：把 refs/audio/ 里的录音也内联进去（多十几 MB），双击打开时唱段是真录音，不再退回合成锣鼓
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REFS } from './serve.mjs';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const flag = k => process.argv.includes('--' + k), i = process.argv.indexOf('--out'), out = resolve(i < 0 ? resolve(ROOT, 'dist/index.html') : process.argv[i + 1]);
const r = await build({ entryPoints: [resolve(ROOT, 'src/main.js')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', logLevel: 'warning' });
const js = r.outputFiles[0].text, font = readFileSync(resolve(ROOT, 'fonts/wenkai-subset.woff2')).toString('base64');
const MIME = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg' }, refs = {};
if (flag('songs')) for (const f of readdirSync(resolve(REFS, 'audio')).filter(f => MIME[extname(f)])) refs['audio/' + f] = `data:${MIME[extname(f)]};base64,` + readFileSync(resolve(REFS, 'audio', f)).toString('base64');
const head = `<script>window.__FONT_URL='data:font/woff2;base64,${font}'</script>\n` + (flag('songs') ? `<script>window.__REFS=${JSON.stringify(refs)}</script>\n` : '');
const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8').replace('<script type="module" src="src/main.js"></script>', () => `${head}<script>${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html);
console.log(`${out} ${(html.length / 1024).toFixed(0)} KB（脚本 ${(js.length / 1024).toFixed(0)} KB，字体 ${(font.length * 0.75 / 1024).toFixed(0)} KB${flag('songs') ? `，录音 ${Object.keys(refs).length} 份` : ''}）`);
