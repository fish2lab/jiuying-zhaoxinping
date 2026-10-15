// 方案文档的 PDF：把 docs/plan/方案.html 用无头 Chromium 打成 A4 PDF。
//   node tools/pdf.mjs
// 打印样式在页面自带的 @media print 里，这里只调页边距和背景。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const src = resolve(process.argv[2] || 'docs/plan/方案.html');
const out = resolve(process.argv[3] || 'docs/plan/方案.pdf');
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(pathToFileURL(src).href, { waitUntil: 'networkidle' });
await page.emulateMedia({ media: 'print' });
// 打印时去掉屏幕上的交互部件与多余留白，让一页装得下更多
await page.addStyleTag({ content: `
  @page { size: A4; margin: 11mm 10mm; }
  html, body { background: #fff !important; }
  /* 屏幕上的交互件与回复栏不上纸 */
  .am-remark-pop, .am-reply, .am-reply-actions, .am-comment-btn, button { display: none !important; }
  /* 左侧目录和页头右上的元信息在纸上没有意义，正文放满整页 */
  .am-doc-layout { display: block !important; }
  .am-toc, .am-head-meta, .am-toolbar { display: none !important; }
  .am-head { padding-inline-end: 0 !important; margin-bottom: 12px !important; }
  /* 长面板（分镜表）允许跨页，短的与图、待定项保持整块 */
  .am-panel { box-shadow: none !important; break-inside: auto; }
  .am-ask, .am-figure, figure, .am-limits, .am-kv { break-inside: avoid; }
  .am-panel + .am-panel { margin-top: 8px !important; }
  .am-table-wrap { overflow: visible !important; }
  .am-table th, .am-table td { padding: 3px 6px !important; font-size: 9.5pt !important; }
  .am-table { font-size: 9.5pt !important; }
  .am-md { font-size: 10.5pt !important; line-height: 1.5 !important; }
  /* 表格跨页时重复表头 */
  thead { display: table-header-group; }
  .am-panel-head { break-after: avoid; }
` });
await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log('pdf →', out);
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
