// 场记板：未施工的镜头画成一张卡片，时长是真的。全片动态分镜（?cut=full）就是这些卡片加已施工的段。
import { clamp, ramp, EASE } from '../engine/time.js';
import { C, W, H, rgba } from '../engine/tokens.js';
import { text, label, measure } from '../engine/paint.js';
import { ROUNDS } from '../plan.js';

// 中文按字折行
export function wrap(c, str, size, maxW, font = 'kai') {
  const lines = []; let cur = '';
  for (const ch of str) { if (measure(c, cur + ch, size, font) > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
  if (cur) lines.push(cur);
  return lines;
}

export function drawSlate(c, seq, shot, u, tShot) {
  const r = ROUNDS.find(x => x.id === seq.round);
  c.fillStyle = C.night2; c.fillRect(0, 0, W, H);
  c.strokeStyle = rgba(C.bone, 0.12); c.lineWidth = 1; c.strokeRect(80.5, 80.5, W - 161, H - 161);
  label(c, `${shot.id}  ·  ${/^[一二三四五六七八九]$/.test(seq.round) ? `第${seq.round}轮` : seq.round}「${r.name}」  ·  未施工`, 120, 140, { size: 20, color: C.boneSoft });
  label(c, r.gloss, W - 120, 140, { size: 20, color: C.boneSoft, align: 'right' });
  text(c, shot.beat, 120, 300, { size: 84, color: C.bone, tracking: 0.08 });
  wrap(c, shot.picture, 34, W - 360).forEach((l, i) => text(c, l, 124, 400 + i * 54, { size: 34, color: rgba(C.bone, 0.82) }));
  let y = 760;
  if (shot.sound) { label(c, '声音  ' + shot.sound, 124, y, { size: 18, color: rgba(C.lamp, 0.75) }); y += 34; }
  for (const [k, v] of Object.entries(shot.text || {})) { label(c, `字幕.${k}  ${v}`, 124, y, { size: 18, color: C.boneSoft }); y += 30; if (y > 960) break; }
  c.fillStyle = rgba(C.bone, 0.1); c.fillRect(120, H - 120, W - 240, 4);
  c.fillStyle = rgba(C.lamp, 0.8); c.fillRect(120, H - 120, (W - 240) * clamp(u), 4);
  label(c, `${tShot.toFixed(1)} / ${shot.dur.toFixed(1)} s`, W - 120, H - 132, { size: 16, color: C.boneSoft, align: 'right' });
}
