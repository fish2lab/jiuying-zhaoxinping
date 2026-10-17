// 「你来耍签」的验收截图：开页面，截初始帧；拖前手签、把影人拉到 d = 0.5、换一次头，各截一张；
// 再用 390px 宽的手机视口发一串真触摸拖脖子签，查横向滚动。页面有报错、或者拖了没反应，退出码 1。
//   node tools/play-shot.mjs           起本地服务器开 play.html（ES 模块）
//   node tools/play-shot.mjs --dist    以 file:// 开 dist/play.html（先跑 node tools/build-play.mjs）
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve, ROOT } from './serve.mjs';

const dist = process.argv.includes('--dist'), OUT = resolve(ROOT, 'out/play');
mkdirSync(OUT, { recursive: true });
const { srv, port } = dist ? { srv: null } : await serve();
const url = dist ? 'file://' + resolve(ROOT, 'dist/play.html') : `http://127.0.0.1:${port}/play.html`;
const browser = await chromium.launch();
const errors = [], fail = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tag = dist ? '-dist' : '';

async function open(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__play && window.__play.ready, null, { timeout: 30000 });
  return { ctx, page };
}
const state = page => page.evaluate(() => window.__play.state());

// ---------- 桌面 ----------
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 810 } });
  await sleep(400);
  await page.screenshot({ path: `${OUT}/1-start${tag}.png` });
  // 画出来了没有：画布中心附近的像素不能全一样
  const varied = await page.evaluate(() => { const c = document.getElementById('c'), x = document.createElement('canvas'); x.width = 64; x.height = 36; const g = x.getContext('2d'); g.drawImage(c, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } return hi - lo; });
  if (varied < 60) fail.push(`画布几乎是一片（亮度差 ${varied}）`);

  // 拖前手签：往上、往前举
  const s0 = await state(page), [gx, gy] = await page.evaluate(() => window.__play.grip('handFront'));
  await page.mouse.move(gx, gy); await page.mouse.down();
  await page.mouse.move(gx - 60, gy - 260, { steps: 24 }); await sleep(500);
  await page.screenshot({ path: `${OUT}/2-drag-hand${tag}.png` });
  const s1 = await state(page);
  if (Math.abs(s1.arms.Front.u - s0.arms.Front.u) < 0.2) fail.push(`拖前手签后上臂没动（${s0.arms.Front.u.toFixed(2)} → ${s1.arms.Front.u.toFixed(2)}）`);
  await page.mouse.up(); await sleep(1600);
  const s2 = await state(page);
  if (s2.arms.Front.mode !== 'free') fail.push('松手后前手没交给重力');

  // 离布远近：滑块拉到 0.5
  await page.locator('#d').fill('0.5'); await sleep(900);
  await page.screenshot({ path: `${OUT}/3-d05${tag}.png` });
  const s3 = await state(page), rd = await page.locator('#read').textContent();
  if (Math.abs(s3.d - 0.5) > 0.01 || !rd.includes('2.00')) fail.push(`d = 0.5 时读数不对：${JSON.stringify(rd)}`);

  // 换头：点影人的头
  const [hx, hy] = await page.evaluate(() => window.__play.head());
  await page.mouse.click(hx, hy); await sleep(900);
  await page.screenshot({ path: `${OUT}/4-swap-head${tag}.png` });
  const s4 = await state(page);
  if (s4.role === s3.role) fail.push('点头没换头茬');
  await ctx.close();
}

// ---------- 手机：390px 宽，真触摸拖脖子签 ----------
{
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await sleep(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) fail.push(`390px 下横向溢出 ${overflow}px`);
  const cdp = await ctx.newCDPSession(page), s0 = await state(page), [x, y] = await page.evaluate(() => window.__play.grip('neck'));
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([px, py]) => ({ x: px, y: py })) });
  await touch('touchStart', [[x, y]]);
  for (let i = 1; i <= 20; i++) { await touch('touchMove', [[x - 4 * i, y - 2 * i]]); await sleep(16); }
  await sleep(300);
  await page.screenshot({ path: `${OUT}/5-mobile-touch${tag}.png` });
  await touch('touchEnd', []);
  const s1 = await state(page);
  if (Math.hypot(s1.neck[0] - s0.neck[0], s1.neck[1] - s0.neck[1]) < 60) fail.push(`触摸拖脖子签没拖动（脖子移动 ${Math.hypot(s1.neck[0] - s0.neck[0], s1.neck[1] - s0.neck[1]).toFixed(0)}）`);
  await ctx.close();
}

await browser.close(); if (srv) srv.close();
for (const e of errors) console.error('页面报错：', e);
for (const f of fail) console.error('不通过：', f);
console.log(`${url}\n截图在 ${OUT}/（1-start、2-drag-hand、3-d05、4-swap-head、5-mobile-touch${tag}）`);
process.exit(errors.length || fail.length ? 1 : 0);
