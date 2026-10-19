// 起本地服务器 + 无头 Chromium，打开播放器（?bare），等 __ready。页面报错收集起来，调用方决定退出码。
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
export { ROOT } from './serve.mjs';
export async function openFilm(query = '') {
  const { srv, port } = await serve();
  // CHROMIUM=路径：用现成的 Chromium（版本和 playwright 自带的对不上时，比如云端 /opt/pw-browsers/chromium）
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?bare${query ? '&' + query : ''}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const info = await page.evaluate(() => ({ DUR: __film.DUR, FPS: __film.FPS, shots: __film.shots }));
  const close = async () => { await browser.close(); srv.close(); };
  return { browser, page, errors, info, close };
}
export const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
export const flag = k => process.argv.includes('--' + k);
