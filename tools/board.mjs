// 分镜表：从镜头表生成，写进《叙事与分镜.md》的 <!-- board:start --> 和 <!-- board:end --> 之间。
// 已施工的镜头各取中间一帧做缩略图（docs/board/<镜号>.jpg），未施工的写「场记板」。
//   node tools/board.mjs          文档和片子永远是同一份数据，不会对不上
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFilm, ROOT } from './browser.mjs';
import { SEQS, ROUNDS, CUTS, shotStatus, realDur, toReal, shotById } from '../src/plan.js';

const doc = resolve(ROOT, '叙事与分镜.md'), dir = resolve(ROOT, 'docs/board'); mkdirSync(dir, { recursive: true });
const { page, info, close } = await openFilm('cut=full');
const at = Object.fromEntries(info.shots.map(s => [s.id, s]));
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const esc = s => String(s || '').replace(/\|/g, '｜').replace(/\n/g, ' ');
const pocDur = SEQS.reduce((a, seq) => a + seq.shots.filter(s => shotStatus(seq, s) === 'poc').reduce((x, y) => x + realDur(y), 0), 0);
const done = SEQS.map(seq => { const k = seq.shots.filter(s => shotStatus(seq, s) === 'poc').length; return k ? `${seq.id}（${k}/${seq.shots.length}）` : null; }).filter(Boolean);
const allDone = SEQS.every(seq => seq.shots.every(s => shotStatus(seq, s) === 'poc'));
let md = `全片 ${mmss(info.DUR)}，${info.shots.length} 镜；${allDone ? '全部已施工，定稿' : `已施工 ${done.join('、')} 段，已施工部分 ${mmss(pocDur)}`}。表由 \`npm run board\` 从 \`src/plan.js\` 生成，改表请改那份文件。\n\n`;
for (const seq of SEQS) {
  const r = ROUNDS.find(x => x.id === seq.round), first = at[seq.shots[0].id];
  const rn = /^[一二三四五六七八九]$/.test(seq.round) ? `第${seq.round}轮` : seq.round;
  const n = seq.shots.length, k = seq.shots.filter(s => shotStatus(seq, s) === 'poc').length;
  const st = seq.status === 'poc' ? '已施工' : k ? `已施工 ${k}／${n} 镜，其余是场记板` : '未施工（播放时是场记板）';
  md += `### ${rn}「${r.name}」：${r.gloss}\n\n段 ${seq.id}，${mmss(first.start)} 起，${st}。下一段怎么接：${seq.link}。\n\n`;
  md += `| 镜 | 时刻 | 拍 | 画面 | 声音 | 屏幕上的字 |\n|---|---|---|---|---|---|\n`;
  for (const s of seq.shots) {
    const a = at[s.id]; let pic = esc(s.picture);
    if (shotStatus(seq, s) === 'poc') {
      const url = await page.evaluate(t => __film.frame(t, 0.25, 'image/jpeg', 0.82), a.start + a.dur * 0.62);
      writeFileSync(resolve(dir, `${s.id}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      pic = `![${s.id}](docs/board/${s.id}.jpg)<br>${pic}`;
    }
    const words = Object.values(s.text || {}).map(esc).join('<br>');
    md += `| ${s.id} | ${mmss(a.start)}，${+a.dur.toFixed(1)}s | ${esc(s.beat)} | ${pic} | ${esc(s.sound)} | ${words} |\n`;
  }
  md += '\n';
}
await close();
// 关键帧，文档开头和「2001」一节引用：[镜号, 镜内设计秒]，按 hold 换成真实秒
const KEYS = { title: ['A3', 2.6], rod: ['A0', 5.93], cursor: ['A1', 0.4], map: ['S1', 1.1], card: ['S5', 10.6], orbit: ['P1', 2.0] };
const P = await openFilm('cut=poc'); mkdirSync(resolve(ROOT, 'docs/key'), { recursive: true });
const keyAt = ([id, d]) => P.info.shots.find(s => s.id === id).start + toReal(shotById(id), d);
for (const [k, t] of Object.entries(KEYS).map(([k, v]) => [k, keyAt(v)])) writeFileSync(resolve(ROOT, `docs/key/${k}.jpg`), Buffer.from((await P.page.evaluate(tt => __film.frame(tt, 0.5, 'image/jpeg', 0.86), t)).split(',')[1], 'base64'));
await P.close();
const src = readFileSync(doc, 'utf8'), A = '<!-- board:start -->', B = '<!-- board:end -->';
writeFileSync(doc, src.slice(0, src.indexOf(A) + A.length) + '\n' + md + src.slice(src.indexOf(B)));
console.log(`board → 叙事与分镜.md（${info.shots.length} 镜）`);
