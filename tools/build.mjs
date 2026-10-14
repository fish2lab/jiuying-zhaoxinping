// 构建：把 ES 模块打成一个脚本，连同裁过的字体内联进 dist/index.html。双击就能放，不要网络、不要服务器。
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const r = await build({ entryPoints: [resolve(ROOT, 'src/main.js')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', logLevel: 'warning' });
const js = r.outputFiles[0].text, font = readFileSync(resolve(ROOT, 'fonts/wenkai-subset.woff2')).toString('base64');
const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8').replace('<script type="module" src="src/main.js"></script>', () => `<script>window.__FONT_URL='data:font/woff2;base64,${font}'</script>\n<script>${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync(resolve(ROOT, 'dist'), { recursive: true }); writeFileSync(resolve(ROOT, 'dist/index.html'), html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB（脚本 ${(js.length / 1024).toFixed(0)} KB，字体 ${(font.length * 0.75 / 1024).toFixed(0)} KB）`);
