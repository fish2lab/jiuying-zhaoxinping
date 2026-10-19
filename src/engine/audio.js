// 声音：播放器（AudioContext）和出片（OfflineAudioContext）走同一个 schedule，听到的一样。
//
// 第四轮重做（docs/下一轮重做.md）。三层：
//   1. 配乐：一层低音量、连着不断的底子，筝（Karplus-Strong 拨弦，过两道琴身共振）和箫（带气声的吹管），D 宫五声。
//      谱子在 plan.js 的 SCORE（按镜号起止），film.js 把它展开成 pluck / xiao 两种 cue。
//   2. 打击和拟音：梆子、大锣、堂鼓、签、箱都是模态模型（几条按实测比例排的衰减正弦，加一下敲击的噪声）；
//      刮皮、刷色、熨、翻页、风是滤过的噪声。只在画面真有这个动作的地方响，比底子高 6–10 dB。
//   3. 录音：同一份授权录音《三请樊梨花》（张淑荣、关海英）。R4c 的唱段（song，裁好的 r4c-song.wav），
//      R4a、R3d 的两句真唱（clip，直接从原 mp3 里取）。录音不进混响。
// 所有波形都是在 JS 里按固定种子算出来的缓冲（按采样率缓存），所以同一个 cue 每次出来的样本一样。
// 录音读不到（dist 单文件双击打开、没有 refs/）：song 按节拍表敲堂鼓和大锣顶上，clip 不出声。
import { rng } from './time.js';

const hz = n => 440 * Math.pow(2, (n - 69) / 12);
function gainNode(ac, v, dst) { const g = ac.createGain(); g.gain.value = v; g.connect(dst); return g; }
function filt(ac, type, f, q, dst, gain = 0) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; b.connect(dst); return b; }
function pan(ac, x, dst) { const p = ac.createStereoPanner(); p.pan.value = x; p.connect(dst); return p; }
function play(ac, buf, t, dst, rate = 1) { const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(dst); s.start(t); return s; }

// 算好的单声道缓冲，按 (采样率, 名字) 缓存。fn(d, sr) 往 d 里填样本
const BUFS = new Map();
function made(ac, key, sec, fn) {
  const k = ac.sampleRate + ':' + key;
  if (!BUFS.has(k)) {
    const sr = ac.sampleRate, d = new Float32Array(Math.ceil(sec * sr)); fn(d, sr);
    BUFS.set(k, d);
  }
  const d = BUFS.get(k), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); return b;
}
// 二阶带通（RBJ），给 JS 里的噪声塑形
function bandpass(d, sr, f, q) {
  const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i], y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
  return d;
}
function noiseInto(d, seed, a = 0, b = d.length) { const R = rng(seed); for (let i = a; i < b; i++) d[i] = R() * 2 - 1; return d; }
// 模态模型：modes = [[频率, 振幅, T60 秒], ...]。glide 是起振后音高往下滑的比例（大锣的「嗡——」往下走）
function modal(d, sr, modes, { glide = 0, glideT = 0.3, click = 0, clickF = 3000, seed = 1 } = {}) {
  for (const [f, a, t60] of modes) {
    let ph = 0; const k = Math.log(1000) / (t60 * sr);
    for (let i = 0; i < d.length; i++) {
      const fi = f * (1 + glide * Math.exp(-i / (glideT * sr)));
      ph += 2 * Math.PI * fi / sr; d[i] += a * Math.exp(-k * i) * Math.sin(ph);
    }
  }
  if (click) {
    const n = Math.floor(0.006 * sr), c = bandpass(noiseInto(new Float32Array(n), seed), sr, clickF, 0.8);
    for (let i = 0; i < n; i++) d[i] += click * c[i] * (1 - i / n);
  }
  for (let i = 0; i < 24; i++) d[i] *= i / 24;   // 起音不咔哒
  return d;
}

// 乐器表：每个乐器 (ac, out, t, p) → 在 t 时刻发声。返回发声时长。
export const INSTR = {
  // 筝：Karplus-Strong。一段按弹奏位置梳过的噪声做激励，进一条调好长度的延迟线，环里一个两点平均做弦的高频损耗。
  // 出来再过两道琴身共振（约 200、450 Hz 的峰），按音高左右摆一点。p.n 是 MIDI 音高，p.g 是力度
  pluck(ac, out, t, p) {
    const n = p.n, f = hz(n), T60 = 4.2 - (n - 50) * 0.06;
    const buf = made(ac, 'pluck' + n, 4.5, (d, sr) => {
      const P = sr / f, L = P - 0.5, k = Math.floor(L), fr = L - k, rho = Math.pow(10, -3 / (f * T60)), N = Math.ceil(P);
      const ex = noiseInto(new Float32Array(N), 900 + n), pos = Math.max(1, Math.round(N * 0.18));
      for (let i = N - 1; i >= pos; i--) ex[i] -= ex[i - pos];          // 弹在弦长约 1/5 处
      for (let i = 1; i < N; i++) ex[i] = 0.55 * ex[i] + 0.45 * ex[i - 1]; // 指肉（不是甲片）弹，激励软一点
      let prev = 0;
      for (let i = 0; i < d.length; i++) {
        const a = i - k >= 0 ? d[i - k] : 0, b = i - k - 1 >= 0 ? d[i - k - 1] : 0, r = a + (b - a) * fr;
        d[i] = (i < N ? ex[i] : 0) + rho * 0.5 * (r + prev); prev = r;
      }
      let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= pk;
    });
    const body = filt(ac, 'peaking', 210, 1.2, filt(ac, 'peaking', 460, 1.6, filt(ac, 'highshelf', 3500, 0.7, pan(ac, Math.max(-0.5, Math.min(0.5, (n - 62) / 30)), gainNode(ac, 0.3 * (p.g || 1), out)), -6), 4), 5);
    play(ac, buf, t, body); return 4.5;
  },
  // 箫：基频加少量二、三次谐波，起音慢、句尾收；颤音晚半拍才来；一路带着气声（噪声过一道调在基频上的带通，再加一层宽的）。
  // p.n 音高，p.dur 时长，p.g 音量
  xiao(ac, out, t, p) {
    const n = p.n, dur = Math.max(0.4, p.dur || 1.5), key = 'xiao' + n + ':' + Math.round(dur * 20);
    const buf = made(ac, key, dur + 0.5, (d, sr) => {
      const f = hz(n), A = Math.min(0.22, dur * 0.3), R = 0.35, len = dur + 0.35;
      const br = bandpass(noiseInto(new Float32Array(d.length), 300 + n), sr, f, 6), air = bandpass(noiseInto(new Float32Array(d.length), 700 + n), sr, 2400, 0.7);
      let ph = 0;
      for (let i = 0; i < d.length; i++) {
        const s = i / sr, e = s < A ? Math.sin(0.5 * Math.PI * s / A) : s < dur ? 1 : s < len ? Math.cos(0.5 * Math.PI * (s - dur) / R) : 0;
        const vib = 1 + 0.004 * Math.min(1, Math.max(0, (s - 0.5) / 0.6)) * Math.sin(2 * Math.PI * 4.8 * s);
        ph += 2 * Math.PI * f * vib / sr;
        const breath = 1 + 0.06 * Math.sin(2 * Math.PI * 0.7 * s);
        d[i] = e * breath * (0.62 * Math.sin(ph) + 0.12 * Math.sin(2 * ph) + 0.05 * Math.sin(3 * ph) + 0.5 * br[i] + 0.05 * air[i] * (0.4 + 0.6 * (s < A ? 1 : 0.5)));
      }
    });
    play(ac, buf, t, filt(ac, 'lowpass', 4200, 0.6, pan(ac, 0.15, gainNode(ac, 0.05 * (p.g || 1), out)))); return dur + 0.5;
  },
  // 大锣：圆板的几阶不谐和振型，低阶长、高阶短，起振后整体往下滑一点；软槌，高阶弱
  gong(ac, out, t, p) {
    const buf = made(ac, 'gong', 6, (d, sr) => modal(d, sr, [[98, 1, 5.5], [144, 0.55, 4.2], [205, 0.4, 3.4], [251, 0.25, 2.6], [310, 0.18, 2], [382, 0.1, 1.5], [470, 0.06, 1.1]], { glide: 0.025, glideT: 1.2, click: 0.3, clickF: 600, seed: 31 }));
    play(ac, buf, t, gainNode(ac, 0.11 * (p.g || 1), out)); return 6;
  },
  // 堂鼓：膜的振型比 1 : 1.59 : 2.14 : 2.30 : 2.65，打下去瞬间绷紧、音高先高后落
  drum(ac, out, t, p) {
    const n = p.n || 40, buf = made(ac, 'drum' + n, 0.8, (d, sr) => { const f = hz(n + 7); modal(d, sr, [[f, 1, 0.45], [f * 1.59, 0.45, 0.25], [f * 2.14, 0.3, 0.18], [f * 2.3, 0.2, 0.15], [f * 2.65, 0.12, 0.12]], { glide: 0.12, glideT: 0.04, click: 0.35, clickF: 1500, seed: 50 + n }); });
    play(ac, buf, t, gainNode(ac, 0.4 * (p.g || 1), out)); return 0.8;
  },
  // 梆子：硬木棒，自由梁的振型比 1 : 2.76 : 5.40，衰减很快
  bangzi(ac, out, t, p) {
    const buf = made(ac, 'bangzi', 0.35, (d, sr) => modal(d, sr, [[820, 1, 0.16], [2263, 0.35, 0.07], [4428, 0.1, 0.03]], { click: 0.25, clickF: 3500, seed: 7 }));
    play(ac, buf, t, filt(ac, 'lowpass', 5000, 0.7, gainNode(ac, 0.33 * (p.g || 1), out))); return 0.35;
  },
  // 签：竹签碰竹签，细、短、高
  rod(ac, out, t, p) {
    const buf = made(ac, 'rod', 0.15, (d, sr) => modal(d, sr, [[1650, 1, 0.05], [4500, 0.3, 0.02]], { click: 0.4, clickF: 5000, seed: 11 }));
    play(ac, buf, t, gainNode(ac, 0.25 * (p.g || 1), out)); return 0.15;
  },
  // 按键：片头声明卡逐字打出来时，一个字一下。键帽的几阶塑料振型加一下尖的敲击，8 毫秒后键程到底再闷一下；
  // p.v 是 0–3 四把键（音高差一点、左右摆一点），'space' 是空格，低、闷
  key(ac, out, t, p) {
    const v = p.v ?? 0, sp = v === 'space', f = sp ? 1 : 1 + 0.06 * (v - 1.5);
    const buf = made(ac, 'key' + v, 0.14, (d, sr) => {
      modal(d, sr, sp ? [[170, 1, 0.07], [420, 0.5, 0.04], [1250, 0.25, 0.02]] : [[540 * f, 0.5, 0.03], [1900 * f, 0.7, 0.022], [3300 * f, 0.3, 0.012]], { click: 0.6, clickF: sp ? 2000 : 4200, seed: 60 + (sp ? 9 : v) });
      const o = Math.floor(0.008 * sr), e = modal(new Float32Array(d.length - o), sr, [[sp ? 120 : 260 * f, 0.5, 0.025]], { click: 0.25, clickF: 1500, seed: 70 + (sp ? 9 : v) });
      for (let i = 0; i < e.length; i++) d[o + i] += e[i];
      let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] /= pk;
    });
    play(ac, buf, t, filt(ac, 'lowpass', 7000, 0.7, pan(ac, sp ? 0 : 0.06 * (v - 1.5), gainNode(ac, 0.2 * (p.g || 1), out)))); return 0.14;
  },
  // 箱：木箱扣上、木格放下，闷的一下
  box(ac, out, t, p) {
    const buf = made(ac, 'box', 0.4, (d, sr) => modal(d, sr, [[165, 1, 0.14], [380, 0.5, 0.08], [640, 0.25, 0.05]], { click: 0.5, clickF: 1200, seed: 13 }));
    play(ac, buf, t, gainNode(ac, 0.25 * (p.g || 1), out)); return 0.4;
  },
  // 刮皮、刻刀：刀刃在皮上一下一下地走，带通噪声加颗粒（细的振幅起伏）
  knife(ac, out, t, p) {
    const dur = p.dur || 0.7, buf = made(ac, 'knife' + Math.round(dur * 10), dur, (d, sr) => {
      noiseInto(d, 21); bandpass(d, sr, 2600, 1.4); const R = rng(22);
      let g = 0, tgt = 0;
      for (let i = 0; i < d.length; i++) {
        if (i % Math.floor(sr * 0.012) === 0) tgt = 0.4 + 0.6 * R();
        g += (tgt - g) * 0.01; const s = i / d.length; d[i] *= g * Math.sin(Math.PI * Math.min(1, s * 1.3)) ** 0.6 * (1 - s) ** 0.3;
      }
    });
    play(ac, buf, t, gainNode(ac, 0.27 * (p.g || 1), out)); return dur;
  },
  // 刷色：毛刷扫过，软的低通噪声，一起一落
  brush(ac, out, t, p) {
    const buf = made(ac, 'brush', 0.7, (d, sr) => { noiseInto(d, 41); bandpass(d, sr, 1400, 0.6); for (let i = 0; i < d.length; i++) d[i] *= Math.sin(Math.PI * i / d.length) ** 2; });
    play(ac, buf, t, gainNode(ac, 0.18 * (p.g || 1), out)); return 0.7;
  },
  // 熨：热铁压在湿皮上的一口嘶声
  iron(ac, out, t, p) {
    const buf = made(ac, 'iron', 0.9, (d, sr) => { noiseInto(d, 43); bandpass(d, sr, 5200, 1.2); for (let i = 0; i < d.length; i++) { const s = i / d.length; d[i] *= Math.min(1, s * 8) * (1 - s) ** 1.5; } });
    play(ac, buf, t, gainNode(ac, 0.16 * (p.g || 1), out)); return 0.9;
  },
  // 翻页：纸翻过去，几下快的颤动
  page(ac, out, t, p) {
    const buf = made(ac, 'page', 0.5, (d, sr) => { noiseInto(d, 45); bandpass(d, sr, 3000, 0.9); for (let i = 0; i < d.length; i++) { const s = i / d.length; d[i] *= Math.sin(Math.PI * s) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * s * s)); } });
    play(ac, buf, t, gainNode(ac, 0.21 * (p.g || 1), out)); return 0.5;
  },
  // 风：低通噪声，慢慢起来、慢慢下去，中间有两三次起伏。p.dur 时长
  wind(ac, out, t, p) {
    const dur = Math.max(1, p.dur || 4), buf = made(ac, 'wind' + Math.round(dur * 4), dur, (d, sr) => {
      noiseInto(d, 47); bandpass(d, sr, 500, 0.5);
      for (let i = 0; i < d.length; i++) { const s = i / sr, u = i / d.length; d[i] *= Math.sin(Math.PI * u) ** 1.5 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.37 * s + 1)); }
    });
    play(ac, buf, t, filt(ac, 'lowpass', 1200, 0.5, gainNode(ac, 0.36 * (p.g || 1), out))); return dur;
  },
};

// 录音：R4c 的唱段（song）和 R4a、R3d 的两句真唱（clip）。p.file 是 $YING_REFS 下的相对路径。
// song：p.dur 是选段长，p.off 是从选段第几秒开始放（播放器中途开播时），p.beats 是节拍表里的重拍 [秒, 强弱]——
// 录音没读到时，按这些点敲堂鼓和大锣。p.env 是音量包络 [[选段里的秒, 倍数], ...]：唱段画面收掉以后录音还接着放，
// 压在尾声下面慢慢弱下去。包络按选段里的秒写，中途开播（off > 0）时从当时的音量接上，所以播放器和出片听到的一样。
// clip：p.from 是原录音里的起点秒，p.dur 是取多长，首尾各淡 p.fade 秒。
const SONGS = new Map();
const envAt = (E, x) => { if (x <= E[0][0]) return E[0][1]; for (let i = 1; i < E.length; i++) if (x < E[i][0]) { const [a, u] = E[i - 1], [b, v] = E[i]; return u + (v - u) * (x - a) / (b - a); } return E.at(-1)[1]; };
function songGain(ac, out, t, off, p) {
  const g0 = p.g || 1, E = p.env, g = gainNode(ac, g0 * (E ? envAt(E, off) : 1), out);
  if (E) { g.gain.setValueAtTime(g0 * envAt(E, off), t); for (const [x, v] of E) if (x > off) g.gain.linearRampToValueAtTime(g0 * v, t + x - off); }
  return g;
}
INSTR.song = function song(ac, out, t, p) {
  const off = p.off || 0, len = (p.dur || 0), buf = SONGS.get(p.file), g = songGain(ac, out, t, off, p);
  if (buf) {
    const s = ac.createBufferSource(); s.buffer = buf; s.connect(g);
    s.start(t, off, Math.max(0, Math.min(len, buf.duration - off))); return len;
  }
  for (const [bt, k] of p.beats || []) {
    if (bt < off || bt >= off + len) continue;
    const at = t + bt - off;
    INSTR.drum(ac, g, at, { n: k >= 1 ? 36 : 43, g: 0.6 + 0.4 * Math.min(1, k) });
    if (k >= 1.2) INSTR.gong(ac, g, at, { g: 1.4 });
  }
  return len;
};
INSTR.clip = function clip(ac, out, t, p) {
  const buf = SONGS.get(p.file), off = p.off || 0, len = p.dur || 0, fd = p.fade || 0.3, g0 = 0.27 * (p.g || 1);
  if (!buf || off >= len) return len;
  const E = [[0, 0], [fd, g0], [len - fd, g0], [len, 0]], g = gainNode(ac, envAt(E, off), out);
  g.gain.setValueAtTime(envAt(E, off), t); for (const [x, v] of E) if (x > off) g.gain.linearRampToValueAtTime(v, t + x - off);
  const s = ac.createBufferSource(); s.buffer = buf; s.connect(g); s.start(t, p.from + off, len - off); return len;
};
INSTR.song.dry = INSTR.clip.dry = true;
INSTR.song.rec = INSTR.clip.rec = true;   // 录音：dur 是录音的秒，不跟着 hold 拉长
// 页面开起来时把镜头表里用到的录音读进来。base 是 /refs/ 的地址；读不到的静默跳过（不报错，退回合成或不出声）
export async function loadSongs(cueList, base) {
  const files = [...new Set(cueList.filter(c => INSTR[c[1]]?.rec).map(c => c[2].file))];
  await Promise.all(files.map(async f => {
    try {
      const r = await fetch(new URL(f, base));
      if (!r.ok || r.status === 204) return;
      const ab = await r.arrayBuffer(); if (!ab.byteLength) return;
      SONGS.set(f, await new OfflineAudioContext(2, 1, 44100).decodeAudioData(ab));
    } catch { /* 没有录音：用合成锣鼓 */ }
  }));
  return files.filter(f => SONGS.has(f));
}
const LONG = 6;   // 最长的乐器响多久，调度时往前多看这么多秒（带 dur 的持续音按自己的 dur 看）

// 混响：一间不大的屋子，固定种子的噪声按指数衰减，左右两道各一个种子
function reverb(ac, out) {
  const len = Math.floor(ac.sampleRate * 2.2), ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), R = rng(77 + ch); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.exp(-6.9 * i / len) * Math.min(1, i / 400); }
  const cv = ac.createConvolver(); cv.buffer = ir; const wet = gainNode(ac, 0.22, filt(ac, 'lowpass', 5000, 0.5, out)); cv.connect(wet); return cv;
}

// schedule：把 [from, from+dur) 内的声音排到 ac 的 t0 时刻。播放器从中途开始播时，已经开始的长音从中间切进去。
export function schedule(ac, dst, cueList, t0, from, dur) {
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.2; lim.connect(dst);
  const bus = gainNode(ac, 1, lim), rv = reverb(ac, lim); bus.connect(rv);
  for (const [at, kind, p] of cueList) {
    if (at < from - Math.max(LONG, p.dur || 0) || at >= from + dur) continue;
    const f = INSTR[kind]; if (!f) continue;
    const to = f.dry ? lim : bus;
    if (at >= from) f(ac, to, t0 + (at - from), p);
    // 从中途开播时，已经开始的录音从中间接着放（off 是已经过去的秒数）；合成的音就不补了
    else if (f.rec && at + p.dur > from + 0.5) f(ac, to, t0, { ...p, off: from - at });
  }
}

// 离线混音：返回 16-bit 立体声 WAV 的 base64（出片用）
export async function mixdown(cueList, from, dur, sr = 48000) {
  const oac = new OfflineAudioContext(2, Math.ceil(sr * dur), sr), g = oac.createGain(); g.gain.value = 1.4; g.connect(oac.destination);
  schedule(oac, g, cueList, 0, from, dur);
  const buf = await oac.startRendering(), n = buf.length, dv = new DataView(new ArrayBuffer(44 + n * 4));
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let o = 44;
  for (let i = 0; i < n; i++) { dv.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true); dv.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true); o += 4; }
  const u = new Uint8Array(dv.buffer); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode.apply(null, u.subarray(k, k + 32768));
  return btoa(s);
}
