// 从《三请樊梨花》录音里算 R4c 的节拍表，写进 src/art/R4-song.js（只放数字，录音本身不进仓库）。
//
//   node tools/song-beats.mjs --explore        每秒一行：响度、低/中/高频、打击乐占比、起音数，用来挑选段
//   node tools/song-beats.mjs                  按下面 PICK 的起止，算段落和锣鼓重拍，写 src/art/R4-song.js，
//                                              并用 ffmpeg 把选段裁成 $YING_REFS/audio/r4c-song.wav（带淡入淡出、响度对齐）
//
// 录音在仓库外：$YING_REFS（默认 ~/Project/ying-refs）/audio/望奎皮影_三请樊梨花_张淑荣关海英_BV1xN411b7br.mp3。
// 做法：ffmpeg 解成 22050 Hz 单声道 → 短时傅里叶（1024 点，跳 256）→ 中值滤波把频谱拆成「打击」和「谐波」两份（HPSS，
// 沿频率方向平滑的是打击、沿时间方向平滑的是谐波）→ 打击那份的频谱通量取峰，就是锣鼓的起音；峰值高的算重拍。
// 唱段与锣鼓段按每秒的打击占比分：人声和四弦是谐波，锣钹是宽带噪声。听不了，靠这几个数代替耳朵。
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const REFS = process.env.YING_REFS || resolve(homedir(), 'Project/ying-refs');
const SRC = resolve(REFS, 'audio/望奎皮影_三请樊梨花_张淑荣关海英_BV1xN411b7br.mp3');
const OUT_WAV = resolve(REFS, 'audio/r4c-song.wav');
const FF = process.env.FFMPEG || 'ffmpeg';
const explore = process.argv.includes('--explore');

// 选段（原录音里的秒）。整段录音一直有伴奏，没有真正的静处；唯一一处干净的停顿在 151.0–151.6（-25 dB，前面是三下镲），
// 所以终点卡在这道缝里，往前倒 60 秒，起点落在 91.4：前后是 92.3–94.7 那段较轻的板鼓（响度低 3–5 dB），
// 淡入走完时（92.6）正好落在一下板上。改了这里重跑一遍。
const PICK = { from: 91.4, to: 151.4, fadeIn: 1.2, fadeOut: 0.5 };
// 段落（原录音里的秒），按 --explore / --fine / --tempo 的读数手定：
//   open   91.4–102.0  板鼓按约 1.07 秒一下走，整体比前后轻 2–4 dB，打击和谐波掺着
//   gong  102.0–108.0  锣鼓：打击占比 0.3–0.5，低频（<180 Hz）高出 8–15 dB，105.1、106.4、107.5 三下重的
//   sing  108.0–127.8  唱：打击占比多在 0.25 以下，频谱上是带颤音的谐波，板照 1.07 秒一下
//   push  127.8–145.8  锣鼓和唱交替往上推：打击占比回到 0.3–0.55，143 秒起起音变成每 0.5 秒一下
//   climax 145.8–151.0 三下镲（145.9、147.9、150.2，2.5 kHz 以上一跳 15–20 dB）
//   stop  151.0–151.4  最后一镲之后的空当
const SECTIONS = [['open', 91.4, 102.0], ['gong', 102.0, 108.0], ['sing', 108.0, 127.8], ['push', 127.8, 145.8], ['climax', 145.8, 151.0], ['stop', 151.0, 151.4]];
// 每种段落里两个重拍至少隔多久（唱段里动作收小，所以重拍稀）
const GAP = { open: 2.0, gong: 1.0, sing: 3.2, push: 1.5, climax: 0.9, stop: 9 };
// 选段的响度目标（文件本身）。播放器和出片再乘 1.4 的总增益（+2.9 dB），混出来约 -19 LUFS，
// 和原来 R4c 合成锣鼓那 14 秒的 -18.8 LUFS 持平，是全片最响的一段，但不跳出来。
const TARGET_LUFS = -22;

if (!existsSync(SRC)) { console.error('找不到录音：' + SRC + '（设 YING_REFS=目录）'); process.exit(2); }
const SR = 22050, N = 1024, HOP = 256, FR = SR / HOP;
const raw = execFileSync(FF, ['-v', 'error', '-i', SRC, '-af', 'asetpts=N/SR/TB', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
const nF = Math.floor((x.length - N) / HOP), B = N / 2 + 1;

// ---- STFT ----
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
const S = new Float32Array(nF * B), rms = new Float32Array(nF);
{
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < nF; f++) {
    let e = 0;
    for (let i = 0; i < N; i++) { const v = x[f * HOP + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    rms[f] = Math.sqrt(e / N); fft(re, im);
    for (let k = 0; k < B; k++) S[f * B + k] = Math.hypot(re[k], im[k]);
  }
}
// ---- HPSS：中值滤波 ----
const median = a => { const s = Float32Array.from(a).sort(); return s[s.length >> 1]; };
const L = 17, H2 = L >> 1;
const Hm = new Float32Array(nF * B), Pm = new Float32Array(nF * B);
{
  const buf = new Float32Array(L);
  for (let f = 0; f < nF; f++) for (let k = 0; k < B; k++) {
    for (let j = -H2; j <= H2; j++) buf[j + H2] = S[Math.min(nF - 1, Math.max(0, f + j)) * B + k]; Hm[f * B + k] = median(buf);
    for (let j = -H2; j <= H2; j++) buf[j + H2] = S[f * B + Math.min(B - 1, Math.max(0, k + j))]; Pm[f * B + k] = median(buf);
  }
}
const hz = k => k * SR / N, bin = f => Math.round(f * N / SR);
const perc = new Float32Array(nF), harm = new Float32Array(nF), low = new Float32Array(nF), mid = new Float32Array(nF), high = new Float32Array(nF), flux = new Float32Array(nF);
for (let f = 0; f < nF; f++) {
  let p = 0, h = 0, lo = 0, md = 0, hi = 0, fl = 0;
  for (let k = 1; k < B; k++) {
    const s = S[f * B + k], hv = Hm[f * B + k], pv = Pm[f * B + k], mp = pv * pv / (pv * pv + hv * hv + 1e-12);
    p += (s * mp) ** 2; h += (s * (1 - mp)) ** 2;
    const fq = hz(k); if (fq < 180) lo += s * s; else if (fq < 2500) md += s * s; else hi += s * s;
    if (f) { const ps = S[(f - 1) * B + k] * Pm[(f - 1) * B + k] ** 2 / (Pm[(f - 1) * B + k] ** 2 + Hm[(f - 1) * B + k] ** 2 + 1e-12), cs = s * mp; fl += Math.max(0, Math.log1p(cs * 50) - Math.log1p(ps * 50)); }
  }
  perc[f] = p; harm[f] = h; low[f] = lo; mid[f] = md; high[f] = hi; flux[f] = fl;
}
void bin;
// 起音：打击通量减去局部均值，取局部极大
const onsets = [];
{
  const W0 = Math.round(FR * 0.4);
  for (let f = 2; f < nF - 2; f++) {
    let m = 0, c = 0; for (let j = -W0; j <= W0; j++) { const g = f + j; if (g >= 0 && g < nF) { m += flux[g]; c++; } } m /= c;
    const v = flux[f] - m * 1.5;
    if (v > 0 && flux[f] >= flux[f - 1] && flux[f] >= flux[f + 1] && flux[f] >= flux[f - 2] && flux[f] >= flux[f + 2]) {
      if (onsets.length && f / FR - onsets.at(-1).t < 0.07) { if (flux[f] > onsets.at(-1).v) onsets[onsets.length - 1] = { t: f / FR, v: flux[f], lo: low[f] }; }
      else onsets.push({ t: f / FR, v: flux[f], lo: low[f] });
    }
  }
}
const db = v => 10 * Math.log10(v + 1e-12);
// 每秒一行
const sec = [];
for (let s = 0; s < Math.floor(nF / FR); s++) {
  const a = Math.round(s * FR), b = Math.round((s + 1) * FR);
  let r = 0, p = 0, h = 0, lo = 0, md = 0, hi = 0; for (let f = a; f < b; f++) { r += rms[f] ** 2; p += perc[f]; h += harm[f]; lo += low[f]; md += mid[f]; hi += high[f]; }
  const n = b - a, on = onsets.filter(o => o.t >= s && o.t < s + 1).length;
  sec.push({ s, db: db(r / n), pr: p / (p + h), lo: db(lo / n), md: db(md / n), hi: db(hi / n), on });
}
// --fine a b：a..b 秒之间每 0.1 秒一行，看切点落在哪
const fi = process.argv.indexOf('--fine');
if (fi > 0) {
  const a0 = +process.argv[fi + 1], b0 = +process.argv[fi + 2];
  console.log('秒      响度dB 打击占比 低   高   起音');
  for (let t = a0; t < b0 - 1e-6; t += 0.1) {
    const a = Math.round(t * FR), b = Math.round((t + 0.1) * FR); let r = 0, p = 0, h = 0, lo = 0, hi = 0;
    for (let f = a; f < b; f++) { r += rms[f] ** 2; p += perc[f]; h += harm[f]; lo += low[f]; hi += high[f]; }
    const n = b - a, on = onsets.filter(o => o.t >= t && o.t < t + 0.1).map(o => o.v.toFixed(0)).join(',');
    console.log(`${t.toFixed(1).padStart(6)} ${db(r / n).toFixed(1).padStart(6)} ${(p / (p + h)).toFixed(2).padStart(5)} ${db(lo / n).toFixed(0).padStart(4)} ${db(hi / n).toFixed(0).padStart(4)} ${on}`);
  }
  process.exit(0);
}
if (explore) {
  console.log('秒  响度dB 打击占比 低   中   高   起音');
  for (const r of sec) console.log(`${String(r.s).padStart(3)} ${r.db.toFixed(1).padStart(6)} ${r.pr.toFixed(2).padStart(5)} ${r.lo.toFixed(0).padStart(4)} ${r.md.toFixed(0).padStart(4)} ${r.hi.toFixed(0).padStart(4)} ${'|'.repeat(r.on)}`);
  process.exit(0);
}

// ---- 局部板速：打击通量在 4 秒窗里的自相关，取 0.3–1.5 秒里最强的周期 ----
function period(t0, t1) {
  const a = Math.round(t0 * FR), b = Math.min(nF, Math.round(t1 * FR)), m = flux.slice(a, b), mu = m.reduce((s, v) => s + v, 0) / m.length;
  let best = 0, bl = 0;
  for (let l = Math.round(0.3 * FR); l <= Math.round(1.5 * FR); l++) {
    let s = 0; for (let i = 0; i + l < m.length; i++) s += (m[i] - mu) * (m[i + l] - mu);
    s /= (m.length - l); if (s > best) { best = s; bl = l; }
  }
  return bl / FR;
}
if (process.argv.includes('--tempo')) {
  for (let t = +process.argv.at(-2); t < +process.argv.at(-1); t += 1) console.log(t, period(t, t + 4).toFixed(2));
  process.exit(0);
}

// ---- 选段里的起音、重拍、镲 ----
const { from, to } = PICK, r2 = v => Math.round(v * 100) / 100;
const inWin = onsets.filter(o => o.t >= from + 0.3 && o.t < to - 0.1);
const vs = inWin.map(o => o.v).sort((a, b) => a - b), ref = vs[Math.floor(vs.length * 0.95)];
const strength = o => Math.min(1.5, o.v / ref);
const secOf = t => SECTIONS.find(([, a, b]) => t >= a && t < b)?.[0] || 'stop';
// 镲：2.5 kHz 以上的能量 0.1 秒内跳起 12 dB 以上、并且到 41 dB。只在 climax 段里找——别处单帧也会跳过这道线，
// 但频谱图上整片宽带亮起来的只有这三下（全录音里也只有这三下）
const crashes = [];
for (let f = 2; f < nF; f++) {
  const t = f / FR; if (t < from || t >= to || secOf(t) !== 'climax') continue;
  const now = db(high[f]), before = db(Math.min(high[f - 2], high[f - 1]));
  if (now >= 41 && now - before >= 12 && (!crashes.length || t - crashes.at(-1) > 0.8)) crashes.push(t);
}
// 起音（给小动作）：够强的都留，彼此至少隔 0.2 秒
const hits = [];
for (const o of inWin) if (strength(o) >= 0.45 && (!hits.length || o.t - hits.at(-1).t >= 0.2)) hits.push(o);
// 重拍（给程式动作）：每段里按强弱挑，彼此至少隔 GAP[段]，镲一定算
const cand = inWin.map(o => ({ t: o.t, s: strength(o), k: secOf(o.t) }));
for (const c of crashes) { const o = cand.reduce((b, x) => (Math.abs(x.t - c) < Math.abs(b.t - c) ? x : b)); o.t = Math.min(o.t, c); o.s = 1.5; o.crash = true; }
const beats = [];
for (const o of cand.slice().sort((a, b) => b.s - a.s)) {
  if (o.s < 0.6 && !o.crash) continue;
  if (beats.some(b => Math.abs(b.t - o.t) < Math.min(GAP[o.k], GAP[b.k]))) continue;
  beats.push(o);
}
beats.sort((a, b) => a.t - b.t);

// ---- 裁出选段：重设时间戳（和上面分析一致），淡入淡出，响度对齐 ----
const cut = extra => ['-hide_banner', '-nostats', '-y', '-i', SRC, '-af', `asetpts=N/SR/TB,aresample=44100,atrim=start=${from}:end=${to},asetpts=PTS-STARTPTS,afade=t=in:d=${PICK.fadeIn},afade=t=out:st=${to - from - PICK.fadeOut}:d=${PICK.fadeOut}${extra}`];
const lufsOf = args => { const r = spawnSync(FF, args, { encoding: 'utf8' }).stderr; return +((r.match(/I:\s+(-?[\d.]+) LUFS/g) || []).at(-1) || '').replace(/[^-\d.]/g, ''); };
const rawLufs = lufsOf([...cut(',ebur128'), '-f', 'null', '-']), gainDb = TARGET_LUFS - rawLufs;
execFileSync(FF, [...cut(`,volume=${gainDb.toFixed(2)}dB`), '-loglevel', 'error', '-c:a', 'pcm_s16le', OUT_WAV]);
const outLufs = lufsOf(['-hide_banner', '-nostats', '-i', OUT_WAV, '-af', 'ebur128', '-f', 'null', '-']);
console.log(`选段 ${from}–${to}（${r2(to - from)} 秒）：原响度 ${rawLufs} LUFS，增益 ${gainDb.toFixed(1)} dB → ${outLufs} LUFS，写 ${OUT_WAV}`);
console.log(`起音 ${hits.length} 个，重拍 ${beats.length} 个，镲 ${crashes.map(t => r2(t - from)).join(' ')}`);

// ---- 写节拍表 ----
const rel = t => r2(t - from);
const js = `// 《三请樊梨花》R4c 选段的节拍表。由 tools/song-beats.mjs 从录音算出来，不要手改；改选段请改那份脚本再重跑。
// 录音：${SRC.split('/').pop()}（张淑荣、关海英，B 站 BV1xN411b7br），不进仓库；
// 选段裁成 $YING_REFS/${OUT_WAV.slice(REFS.length + 1)}，页面经 /refs/ 读。下面的秒都是镜内秒（选段第 0 秒 = R4c 第 0 秒）。
export const SONG = {
  file: '${OUT_WAV.slice(REFS.length + 1)}',
  from: ${from}, to: ${to}, len: ${r2(to - from)}, fadeIn: ${PICK.fadeIn}, fadeOut: ${PICK.fadeOut}, lufs: ${outLufs},
  // 段落 [种类, 起, 止]：open 板鼓起、gong 锣鼓、sing 唱、push 锣鼓和唱交替往上推、climax 三下镲、stop 收
  sections: ${JSON.stringify(SECTIONS.map(([k, a, b]) => [k, rel(Math.max(a, from)), rel(Math.min(b, to))]))},
  // 重拍 [秒, 强弱]：程式动作卡在这些点上。强弱以选段里第 95 百分位的起音为 1，镲记 1.5
  beats: ${JSON.stringify(beats.map(o => [rel(o.t), r2(o.s)]))},
  // 镲（高潮那三下）
  crashes: ${JSON.stringify(crashes.map(rel))},
  // 所有够强的起音 [秒, 强弱]：给随板的小动作（点头、旗子抖、灯跳）
  hits: ${JSON.stringify(hits.map(o => [rel(o.t), r2(strength(o))]))},
};
`;
writeFileSync(resolve(ROOT, 'src/art/R4-song.js'), js);
console.log('wrote src/art/R4-song.js');
