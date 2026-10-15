// 声音：全部用 WebAudio 现场合成，噪声用固定种子，不用录音素材。播放器（AudioContext）和出片（OfflineAudioContext）走同一个 schedule，
// 听到的一样。噪声用固定种子生成，所以同一个 cue 每次出来的波形相同。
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
};
const LONG = 10;   // 最长的乐器响多久，调度时往前多看这么多秒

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
    if (at < from - LONG || at >= from + dur) continue;
    const f = INSTR[kind]; if (!f) continue;
    if (at >= from) f(ac, bus, t0 + (at - from), p);
    // 从中途开播时，已经开始的持续音（带 dur 的）用剩下的时长接上；短音就不补了
    else if (p.dur && at + p.dur > from + 0.5) f(ac, bus, t0, { ...p, dur: at + p.dur - from });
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
