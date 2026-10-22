// 播放器。URL 参数：?cut=poc|full|A|B（默认 poc），?t=秒，?bare 只要画布（出片、抽帧用），?autoplay
import { W, H, FPS } from './engine/tokens.js';
import { compile, renderAt, locate, cues } from './film.js';
import { schedule, mixdown, loadSongs } from './engine/audio.js';

const Q = new URLSearchParams(location.search);
const film = compile(Q.get('cut') || 'poc');
const cv = document.getElementById('c'), c = cv.getContext('2d');
const bare = Q.has('bare'), dpr = bare ? 1 : Math.min(2, devicePixelRatio || 1);
cv.width = W * dpr; cv.height = H * dpr;
let t = +Q.get('t') || 0, playing = false, last = 0;
const CUES = cues(film);

const audio = {
  ac: null, master: null, t0: 0, from: 0, on: true,
  play(from) {
    this.stop(); if (!this.on) return;
    this.ac = this.ac || new AudioContext(); this.ac.resume();
    this.master = this.ac.createGain(); this.master.gain.value = 1.4; this.master.connect(this.ac.destination);
    this.t0 = this.ac.currentTime + 0.05; this.from = from; schedule(this.ac, this.master, CUES, this.t0, from, film.DUR - from);
  },
  now() { return this.master ? this.from + Math.max(0, this.ac.currentTime - this.t0) : null; },
  stop() { if (this.master) { const m = this.master; m.gain.setTargetAtTime(0, this.ac.currentTime, 0.03); setTimeout(() => m.disconnect(), 300); this.master = null; } },
};

function draw() { renderAt(film, c, t, dpr); ui && ui.sync(); }
function loop(now) {
  if (!playing) return;
  const at = audio.now(); t = at !== null ? at : t + (now - last) / 1000; last = now;
  if (t >= film.DUR) { t = 0; audio.play(0); }      // 循环播放：片尾暗回片头的黑
  draw(); requestAnimationFrame(loop);
}
function toggle() { playing = !playing; if (playing) { last = performance.now(); audio.play(t); requestAnimationFrame(loop); } else audio.stop(); ui && ui.sync(); }
function seek(v) { t = Math.max(0, Math.min(film.DUR - 1e-3, v)); if (playing) audio.play(t); draw(); }

let ui = null;
if (!bare) ui = (() => {
  const bar = document.getElementById('bar'), fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  bar.innerHTML = `<button id="pp">播放</button><span id="tm"></span><div id="track"><div id="fill"></div>${film.shots.map(s => `<i title="${s.id} ${s.beat}" style="left:${(s.start / film.DUR) * 100}%" class="${s.status}"></i>`).join('')}</div>
    <select id="cut"><option value="poc">成片</option><option value="full">全片动态分镜</option></select><button id="snd" class="on">声音</button><div id="shot"></div>`;
  const $ = s => bar.querySelector(s), track = $('#track');
  $('#cut').value = film.cut; $('#cut').onchange = e => { Q.set('cut', e.target.value); Q.delete('t'); location.search = Q.toString(); };
  $('#pp').onclick = toggle; $('#snd').onclick = e => { audio.on = !audio.on; e.target.classList.toggle('on', audio.on); if (playing) audio.play(t); };
  let drag = false; const pos = e => { const r = track.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * film.DUR); };
  track.onpointerdown = e => { drag = true; track.setPointerCapture(e.pointerId); pos(e); }; track.onpointermove = e => drag && pos(e); track.onpointerup = () => (drag = false);
  addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); toggle(); } if (e.code === 'ArrowRight') seek(t + (e.shiftKey ? 1 / FPS : 2)); if (e.code === 'ArrowLeft') seek(t - (e.shiftKey ? 1 / FPS : 2)); });
  cv.onclick = toggle;
  return { sync() { const { s } = locate(film, t); $('#pp').textContent = playing ? '暂停' : '播放'; $('#tm').textContent = `${fmt(t)} / ${fmt(film.DUR)}`; $('#fill').style.width = (t / film.DUR) * 100 + '%'; $('#shot').textContent = `${s.shot.id}　${s.shot.beat}　—　${s.shot.picture}`; } };
})();

// 给 tools/*.mjs 的钩子
window.__film = {
  W, H, FPS, DUR: film.DUR, shots: film.shots,
  frame(tt, scale = 1, type = 'image/png', q) { if (cv.width !== W * scale) { cv.width = W * scale; cv.height = H * scale; } renderAt(film, c, tt, scale); return cv.toDataURL(type, q); },
  sheet(times, cell = 320) {
    const cols = 6, ch = Math.round((cell * 9) / 16), pad = 22, rows = Math.ceil(times.length / cols), S = document.createElement('canvas'), g = S.getContext('2d');
    S.width = cols * cell; S.height = rows * (ch + pad); g.fillStyle = '#111'; g.fillRect(0, 0, S.width, S.height); g.font = '13px Menlo, monospace';
    const F = document.createElement('canvas'); F.width = W / 2; F.height = H / 2; const fc = F.getContext('2d');
    times.forEach((tt, k) => { const r = renderAt(film, fc, tt, 0.5), x = (k % cols) * cell, y = Math.floor(k / cols) * (ch + pad); g.drawImage(F, x, y, cell, ch); g.fillStyle = '#ccc'; g.fillText(`${tt.toFixed(2)}s ${r.shot}`, x + 4, y + ch + 15); });
    return S.toDataURL('image/jpeg', 0.88);
  },
  // RGBA 字节，base64（几十万个数走 JSON 太慢，tools/check.mjs 用 Buffer 解开）
  pixels(tt, scale = 0.25) { const F = document.createElement('canvas'); F.width = W * scale; F.height = H * scale; const fc = F.getContext('2d', { willReadFrequently: true }); renderAt(film, fc, tt, scale); const d = fc.getImageData(0, 0, F.width, F.height).data; let s = ''; for (let k = 0; k < d.length; k += 32768) s += String.fromCharCode.apply(null, d.subarray(k, k + 32768)); return btoa(s); },
  // 这一帧画了哪些字：[字, 透明度, 显现比例, 字号]（tools/read.mjs 量字幕停留时间）
  probe(tt) { const F = this._pf || (this._pf = document.createElement('canvas')); F.width = W / 10; F.height = H / 10; globalThis.__textLog = []; renderAt(film, F.getContext('2d'), tt, 0.1); const r = globalThis.__textLog; globalThis.__textLog = null; return r; },
  mixdown: (from, dur) => mixdown(CUES, from, dur),
  songs: [],   // 读到了的录音（空 = 用合成锣鼓顶上）
};

// 录音（R4c 的唱段）经开发服务器的 /refs/ 读；`build --songs` 打出的单文件把录音内联在 __REFS 里；
// 别的 file:// 单文件读不到，直接退回合成，不去碰网络
const songs = window.__REFS ? loadSongs(CUES, f => window.__REFS[f]).catch(() => [])
  : location.protocol === 'file:' ? Promise.resolve([]) : loadSongs(CUES, new URL('refs/', document.baseURI)).catch(() => []);

const fontURL = window.__FONT_URL || new URL('fonts/wenkai-subset.woff2', document.baseURI).href;
const font = new FontFace('LXGW WenKai', `url(${fontURL})`).load().then(f => document.fonts.add(f)).catch(e => console.warn('font', e));
Promise.all([font, songs]).then(([, got]) => { window.__film.songs = got; }).finally(() => { draw(); window.__ready = true; if (Q.has('autoplay')) toggle(); });
