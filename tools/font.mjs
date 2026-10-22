// 按镜头表里出现的字裁剪霞鹜文楷：25 MB 的 TTF → 几十 KB 的 woff2，构建产物才能单文件离线播放。
//   node tools/font.mjs   需要 fonts/LXGWWenKai-Regular.ttf（完整字体不进仓库；从 https://github.com/lxgw/LxgwWenKai 取）
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { SEQS, ROUNDS } from '../src/plan.js';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url))), src = resolve(ROOT, 'fonts/LXGWWenKai-Regular.ttf');
if (!existsSync(src)) { console.error('缺 fonts/LXGWWenKai-Regular.ttf'); process.exit(2); }
const strings = [JSON.stringify(SEQS), JSON.stringify(ROUNDS), '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ（）《》「」·，。、：；！？—()=+×/ '];
const chars = [...new Set(strings.join(''))].join('');
const out = await subsetFont(readFileSync(src), chars, { targetFormat: 'woff2' });
writeFileSync(resolve(ROOT, 'fonts/wenkai-subset.woff2'), out);
console.log(`${[...chars].length} 字 → fonts/wenkai-subset.woff2 (${(out.length / 1024).toFixed(0)} KB)`);
