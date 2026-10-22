// 开发用静态服务器（ES 模块不能走 file://）。node tools/serve.mjs [端口]
// /refs/… 映射到素材目录 $YING_REFS（默认仓库里的 refs/），R4c 的唱段录音从这里读。
// 素材不在时回 204（空），页面当作没有录音、退回合成，控制台不出 404。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const REFS = resolve(process.env.YING_REFS || resolve(ROOT, 'refs'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };
export function serve(port = 0) {
  const srv = createServer(async (req, res) => {
    // URL 路径一律按 / 切（Windows 的 normalize 会改成 \，/refs/ 就认不出来了）
    const p = posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.startsWith('/refs/')) {
      const ref = resolve(REFS, '.' + p.slice(5));
      if (!ref.startsWith(REFS + sep)) { res.writeHead(403).end(); return; }
      try { const b = await readFile(ref); res.writeHead(200, { 'content-type': TYPES[extname(ref)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); }
      catch { res.writeHead(204).end(); }
      return;
    }
    const file = resolve(ROOT, '.' + (p === '/' ? '/index.html' : p));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try { const b = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); }
    catch { res.writeHead(404).end('not found'); }
  });
  return new Promise(ok => srv.listen(port, '127.0.0.1', () => ok({ srv, port: srv.address().port })));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const { port } = await serve(+process.argv[2] || 5175); console.log(`http://127.0.0.1:${port}/`); }
