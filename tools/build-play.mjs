// 构建「你来耍签」：src/play/main.js 打成一个脚本，连同按页面上的字裁过的霞鹜文楷，内联进 dist/play.html。双击就能玩。
//   node tools/build-play.mjs   需要 fonts/LXGWWenKai-Regular.ttf（在 worktree 里没有时，去主仓库的 fonts/ 找）
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { execSync } from 'node:child_process';
import subsetFont from 'subset-font';
import { TXT } from '../src/play/text.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const fontSrc = (() => {
  const here = resolve(ROOT, 'fonts/LXGWWenKai-Regular.ttf');
  if (existsSync(here)) return here;
  try { const common = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd: ROOT }).toString().trim(); return resolve(dirname(common), 'fonts/LXGWWenKai-Regular.ttf'); } catch { return here; }
})();
if (!existsSync(fontSrc)) { console.error('缺 fonts/LXGWWenKai-Regular.ttf'); process.exit(2); }

const chars = [...new Set(JSON.stringify(TXT) + '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ（）《》「」·，。、：；！？—()=+−/ 　')].join('');
const font = (await subsetFont(readFileSync(fontSrc), chars, { targetFormat: 'woff2' })).toString('base64');
const r = await build({ entryPoints: [resolve(ROOT, 'src/play/main.js')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', logLevel: 'warning' });
const js = r.outputFiles[0].text;
const html = readFileSync(resolve(ROOT, 'play.html'), 'utf8').replace('<script type="module" src="src/play/main.js"></script>', () => `<script>window.__FONT_URL='data:font/woff2;base64,${font}'</script>\n<script>${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync(resolve(ROOT, 'dist'), { recursive: true }); writeFileSync(resolve(ROOT, 'dist/play.html'), html);
console.log(`dist/play.html ${(html.length / 1024).toFixed(0)} KB（脚本 ${(js.length / 1024).toFixed(0)} KB，字体 ${[...chars].length} 字 ${(font.length * 0.75 / 1024).toFixed(0)} KB）`);
