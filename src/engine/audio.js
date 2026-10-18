// 声音：WebAudio 现场合成，噪声用固定种子。播放器（AudioContext）和出片（OfflineAudioContext）走同一个 schedule，
// 听到的一样。噪声用固定种子生成，所以同一个 cue 每次出来的波形相同。
// 只有一处用录音：R4c《三请樊梨花》的唱段（乐器 song）。录音不进仓库，页面开起来时经 /refs/ 读一次（loadSongs），
// 读到了播放器和出片都放这段录音；读不到（dist 单文件双击打开、没有 refs/ 里的录音）就按节拍表用合成锣鼓顶上。
//
// 乐器按望奎皮影的伴奏来定：唢呐、大锣、堂鼓、梆子、四弦（拉弦）。片头那三个长音是向 2001 片头《查拉图斯特拉如是说》的
// 致意：主音、属音、高八度主音，再一个大三和弦换小三和弦，鼓两音交替。只借这个结构，不用原曲的音色和配器。
import { rng } from './time.js';

const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const noiseBufs = new WeakMap();
function noise(ac) {
  if (!noiseBufs.has(ac)) {
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0), R = rng(4242);
    for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    noiseBufs.set(ac, b);
  }
  return noiseBufs.get(ac);
}
function env(ac, g, t, a, peak, rel, hold = 0) {
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
  if (hold) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}
function osc(ac, type, f, t, dur, dst) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dst); o.start(t); o.stop(t + dur + 0.05); return o; }
function noiseSrc(ac, t, dur, dst, off = 0) { const s = ac.createBufferSource(); s.buffer = noise(ac); s.loop = true; s.connect(dst); s.start(t, off % 1.9); s.stop(t + dur + 0.05); return s; }
function filt(ac, type, f, q, dst) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dst); return b; }
function gainNode(ac, v, dst) { const g = ac.createGain(); g.gain.value = v; g.connect(dst); return g; }

// 乐器表：每个乐器 (ac, out, t, p) → 在 t 时刻发声。返回发声时长，调度器用它判断要不要排。
export const INSTR = {
  // 黑场里的低音：一簇失谐的正弦，像远处的风
  drone(ac, out, t, p) {
    const dur = p.dur || 20, g = gainNode(ac, 0, out), lp = filt(ac, 'lowpass', 420, 0.5, g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 * (p.gain || 1), t + 5); g.gain.setValueAtTime(0.06 * (p.gain || 1), t + dur - 6); g.gain.linearRampToValueAtTime(0, t + dur);
    [33, 33.07, 40, 39.94, 45, 45.1, 52].forEach((n, i) => osc(ac, i % 2 ? 'triangle' : 'sine', hz(n), t, dur, lp));
    const nb = filt(ac, 'bandpass', 180, 0.7, gainNode(ac, 0.5, g)); noiseSrc(ac, t, dur, nb);
    return dur;
  },
  // 唢呐：两只锯齿波，过两道共振峰，起音时音高往上一挑，延迟颤音
  suona(ac, out, t, p) {
    const f = hz(p.n), d = p.d || 1.5, g = gainNode(ac, 0, out);
    env(ac, g, t, 0.07, 0.16 * (p.g || 1), 0.35, d);
    const f1 = filt(ac, 'bandpass', 1150, 2.2, g), f2 = filt(ac, 'bandpass', 2700, 3, gainNode(ac, 0.7, g)), sh = filt(ac, 'highshelf', 3000, 0, g); sh.gain.value = -8;
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + 0.6); vib.connect(vg); vib.start(t); vib.stop(t + d + 0.5);
    for (const det of [0, 4]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); o.detune.value = det;
      vg.connect(o.frequency); o.connect(f1); o.connect(f2); o.start(t); o.stop(t + d + 0.5);
    }
    return d + 0.5;
  },
  // 大和弦：唢呐和笙的合奏味，用几只唢呐叠
  chord(ac, out, t, p) { for (const n of p.ns) INSTR.suona(ac, out, t, { n, d: p.d, g: (p.g || 1) * 0.55 }); return (p.d || 1) + 0.5; },
  // 大锣：不谐和的分音，长衰减，音高微微往下滑
  gong(ac, out, t, p) {
    const g = gainNode(ac, 0.22 * (p.g || 1), out), base = 92;
    [1, 1.47, 2.09, 2.56, 3.16, 3.9, 4.8].forEach((r, i) => {
      const e = gainNode(ac, 0, g), o = osc(ac, 'sine', base * r, t, 6, e);
      o.frequency.exponentialRampToValueAtTime(base * r * 0.985, t + 4);
      env(ac, e, t, 0.01 + i * 0.004, 0.5 / (1 + i * 0.5), 5.5 - i * 0.5);
    });
    const ne = gainNode(ac, 0, g); env(ac, ne, t, 0.003, 0.5, 0.6); noiseSrc(ac, t, 0.8, filt(ac, 'bandpass', 600, 0.8, ne), 0.3);
    return 6;
  },
  // 堂鼓：正弦掉音高 + 一点皮面噪声
  drum(ac, out, t, p) {
    const f = hz(p.n || 40), e = gainNode(ac, 0, out), o = osc(ac, 'sine', f * 1.6, t, 0.6, e);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08); env(ac, e, t, 0.004, 0.5 * (p.g || 1), 0.45);
    const ne = gainNode(ac, 0, out); env(ac, ne, t, 0.002, 0.18 * (p.g || 1), 0.06); noiseSrc(ac, t, 0.1, filt(ac, 'lowpass', 1800, 0.7, ne), 0.7);
    return 0.6;
  },
  // 梆子：两块木头的共振，很短
  bangzi(ac, out, t, p) {
    const e = gainNode(ac, 0, out); env(ac, e, t, 0.001, 0.45 * (p.g || 1), 0.16);
    osc(ac, 'sine', 1180, t, 0.2, e); osc(ac, 'sine', 1870, t, 0.2, gainNode(ac, 0.5, e));
    const ne = gainNode(ac, 0, out); env(ac, ne, t, 0.001, 0.25 * (p.g || 1), 0.03); noiseSrc(ac, t, 0.05, filt(ac, 'bandpass', 2500, 2, ne), 1.1);
    return 0.25;
  },
  // 刻刀刮皮：一段带通噪声，中心频率往上走
  knife(ac, out, t, p) {
    const e = gainNode(ac, 0, out); env(ac, e, t, 0.05, 0.22, 0.25, 0.45);
    const b = filt(ac, 'bandpass', 900, 4, e); b.frequency.setValueAtTime(900, t); b.frequency.exponentialRampToValueAtTime(3200, t + 0.7);
    noiseSrc(ac, t, 0.8, b, 0.5); return 0.8;
  },
  click(ac, out, t) { const e = gainNode(ac, 0, out); env(ac, e, t, 0.001, 0.3, 0.05); osc(ac, 'triangle', 2300, t, 0.08, e); noiseSrc(ac, t, 0.03, filt(ac, 'highpass', 3000, 0.7, gainNode(ac, 0.4, e)), 0.2); return 0.1; },
  key(ac, out, t) { const e = gainNode(ac, 0, out); env(ac, e, t, 0.001, 0.16, 0.04); noiseSrc(ac, t, 0.05, filt(ac, 'bandpass', 4200, 1.5, e), 1.3); return 0.06; },
  tick(ac, out, t) { const e = gainNode(ac, 0, out); env(ac, e, t, 0.001, 0.12, 0.3); osc(ac, 'sine', 2637, t, 0.3, e); return 0.3; },
  whoosh(ac, out, t, p) {
    const d = p.dur || 3, e = gainNode(ac, 0, out); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.08, t + d * 0.6); e.gain.linearRampToValueAtTime(0.0, t + d);
    const b = filt(ac, 'bandpass', 300, 1.2, e); b.frequency.setValueAtTime(300, t); b.frequency.exponentialRampToValueAtTime(1400, t + d);
    noiseSrc(ac, t, d, b, 0.9); return d;
  },
  hum(ac, out, t, p) { const d = p.dur || 8, e = gainNode(ac, 0, out); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.05, t + 1.5); e.gain.setValueAtTime(0.05, t + d - 1.5); e.gain.linearRampToValueAtTime(0, t + d); osc(ac, 'sine', 55, t, d, e); osc(ac, 'sine', 110.3, t, d, gainNode(ac, 0.3, e)); return d; },
  // 四弦：拉弦，锯齿波过低通，颤音，弓噪。phrase 'end' 是片尾的一句五声音阶
  fiddle(ac, out, t, p) {
    const PH = { end: [[67, 0, 1.2], [69, 1.2, 0.6], [72, 1.8, 1.4], [69, 3.2, 0.7], [67, 3.9, 0.7], [64, 4.6, 1.0], [62, 5.6, 0.8], [64, 6.4, 2.4]] }[p.phrase || 'end'];
    for (const [n, dt, d] of PH) {
      const tt = t + dt, f = hz(n - 12), g = gainNode(ac, 0, out); env(ac, g, tt, 0.12, 0.09, 0.4, d - 0.1);
      const lp = filt(ac, 'lowpass', 2000, 0.8, g), bp = filt(ac, 'peaking', 900, 1.5, lp); bp.gain.value = 6;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.985, tt); o.frequency.linearRampToValueAtTime(f, tt + 0.12);
      const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, tt); vg.gain.linearRampToValueAtTime(f * 0.01, tt + 0.4); vib.connect(vg); vg.connect(o.frequency);
      o.connect(bp); o.start(tt); o.stop(tt + d + 0.5); vib.start(tt); vib.stop(tt + d + 0.5);
      const ne = gainNode(ac, 0.012, g); noiseSrc(ac, tt, d, filt(ac, 'bandpass', 2400, 1, ne), dt);
    }
    return 9;
  },
  // 人声：望奎影腔「两合水」是冀东小调加双城影的外调，唱法高亢明亮、字少腔长。
  // 这里用共振峰合成唱一个短句，不是录音，也不是拟真的方言——是把唱腔的骨架唱出来：
  // 基频按五声音阶走，三到四个共振峰决定开口度，字与字之间带滑音和颤音。
  // p.phrase 选句子，p.syl 是音节数（默认按句子），p.g 是音量。
  voice(ac, out, t, p = {}) {
    // 句子：每个音节 [音高（MIDI）, 起始, 时长, 元音]
    const A = ['a', 'e', 'i', 'o', 'u'];
    const PHRASES = {
      // R3d 幕后的那一句：高起、拖长、落下来
      hands: [[69, 0, 0.5, 0], [72, 0.55, 0.45, 1], [74, 1.05, 0.9, 0], [72, 2.0, 0.4, 3], [69, 2.45, 1.5, 0]],
      // R4c《三请樊梨花》武戏那一句：起得更冲，中间一顿，最后一字拖长
      battle: [[72, 0, 0.4, 0], [74, 0.45, 0.35, 2], [77, 0.85, 0.8, 0], [74, 1.7, 0.3, 3], [72, 2.05, 0.35, 1], [69, 2.45, 1.8, 0]],
    };
    const ph = PHRASES[p.phrase] || PHRASES.hands, g0 = p.g || 1;
    const total = ph.at(-1)[1] + ph.at(-1)[2];
    const g = gainNode(ac, 1, out);                // 原来这里是 0、后面又没人把它推起来，人声一直是哑的
    // 三个共振峰：a / e / i / o / u 的开口度不同，用中心频率和带宽区分
    const FORMANTS = { a: [[800, 90], [1200, 110], [2600, 170]], e: [[500, 80], [1800, 120], [2500, 180]], i: [[300, 70], [2200, 130], [3000, 200]], o: [[500, 80], [900, 100], [2400, 170]], u: [[350, 70], [700, 90], [2300, 160]] };
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.4;
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(4.5, t + 0.7);
    vib.connect(vg); vib.start(t); vib.stop(t + total + 0.4);
    let prev = null;
    for (const [n, at, d, vi] of ph) {
      const tt = t + at, f = hz(n), v = A[vi % A.length];
      // 声门源：锯齿波加一点噪声，过三共振峰
      const e = gainNode(ac, 0, g); env(ac, e, tt, 0.05 + d * 0.08, 0.13 * g0, 0.18, d * 0.6);
      const o = ac.createOscillator(); o.type = 'sawtooth';
      // 滑音：从上一个音滑过来，落在本音上；句中带一点上挑
      o.frequency.setValueAtTime(prev ? prev * 0.94 : f * 0.9, tt);
      o.frequency.linearRampToValueAtTime(f, tt + Math.min(0.14, d * 0.4));
      o.frequency.linearRampToValueAtTime(f * (1 + 0.012 * Math.sin(at * 3)), tt + d);
      vg.connect(o.frequency);
      let node = o;
      for (const [fc, bw] of FORMANTS[v]) { const bp = filt(ac, 'bandpass', fc, fc / bw, e); node.connect(bp); }
      const sh = filt(ac, 'highshelf', 3200, 0, e); sh.gain.value = -6;
      const nb = gainNode(ac, 0.06, e); noiseSrc(ac, tt, d, filt(ac, 'bandpass', 2600, 0.9, nb), at);
      o.connect(sh); o.start(tt); o.stop(tt + d + 0.3);
      prev = f;
    }
    return total + 0.5;
  },
};
// 录音：R4c 的唱段。p.file 是 $YING_REFS 下的相对路径，p.dur 是选段长，p.off 是从选段第几秒开始放（播放器中途开播时），
// p.beats 是节拍表里的重拍 [秒, 强弱]——录音没读到时，按这些点敲合成的堂鼓和大锣。录音直接进限幅器，不过混响（录音里自带场子的声音）。
// p.env 是音量包络 [[选段里的秒, 倍数], ...]：唱段画面收掉以后录音还接着放，压在尾声下面慢慢弱下去。
// 包络按选段里的秒写，中途开播（off > 0）时从当时的音量接上，所以播放器和出片听到的一样。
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
    INSTR.drum(ac, g, at, { n: k >= 1 ? 36 : 43, g: 0.45 + 0.35 * Math.min(1, k) });
    if (k >= 1.2) INSTR.gong(ac, g, at, { g: 0.55 });
  }
  return len;
};
INSTR.song.dry = true;
// 页面开起来时把镜头表里用到的录音读进来。base 是 /refs/ 的地址；读不到的静默跳过（不报错，退回合成）
export async function loadSongs(cueList, base) {
  const files = [...new Set(cueList.filter(c => c[1] === 'song').map(c => c[2].file))];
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
const LONG = 10;   // 最长的乐器响多久，调度时往前多看这么多秒（带 dur 的持续音按自己的 dur 看）

// 合成混响的脉冲响应（固定种子）
function reverb(ac, out) {
  const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), R = rng(77 + ch); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const cv = ac.createConvolver(); cv.buffer = ir; const wet = gainNode(ac, 0.28, out); cv.connect(wet); return cv;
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
    // 从中途开播时，已经开始的持续音（带 dur 的）用剩下的时长接上，off 是已经过去的秒数（录音从这里接着放）；短音就不补了
    else if (p.dur && at + p.dur > from + 0.5) f(ac, to, t0, { ...p, dur: at + p.dur - from, off: from - at });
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
