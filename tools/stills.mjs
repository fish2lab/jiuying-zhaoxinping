// 方案文档用的静帧：把 POC 里已施工的镜头各取一帧，压成 JPG 放进 docs/plan/。
//   node tools/stills.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFilm, ROOT } from './browser.mjs';

// 键 → [POC 版时刻, 说明]；时刻对着 src/plan.js 的镜头表
const STILLS = {
  'a0-rod': [4.4, '抛签：签脱手，翻着升向灯，胳膊垂下来荡'],
  'a1-cursor': [7.6, '硬切：同一位置、同一长度，成了一根文本光标'],
  'a2-land': [16.0, '影人从灯那边贴向亮子，影子由大而虚缩成小而锐'],
  'a3-title': [21.5, '片名落在静止的画面上'],
  'b1-stack': [33.0, '第六轮：两摞薄板沿导轨拉开'],
};
const dir = resolve(ROOT, 'docs/plan'); mkdirSync(dir, { recursive: true });
const { page, errors, close } = await openFilm('cut=poc');
for (const [name, [t]] of Object.entries(STILLS)) {
  const url = await page.evaluate(tt => __film.frame(tt, 0.5, 'image/jpeg', 0.88), t);
  const f = resolve(dir, `${name}.jpg`); writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', f);
}
// 开头四格拼成一条，横着放进文档
const sheet = await page.evaluate(ts => __film.sheet(ts, 480), [1.0, 4.4, 7.6, 16.0]);
writeFileSync(resolve(dir, 'opening-strip.jpg'), Buffer.from(sheet.split(',')[1], 'base64'));
await close();
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
