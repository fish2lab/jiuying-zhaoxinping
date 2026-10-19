// 段模块登记表：段 id → 画这个段的函数 f(c, tau, ctx)。tau 是段内秒，ctx 里有用时间、投影器、缓存层。
// 新段写好后只在这里加一行，film.js 不用动。并行施工时这一行由主会话加，各 worktree 不碰这个文件。
//
// 约定：段内到段内的时间用 shotStarts(seqById(id))。一个镜头文件可以画好几段（R3-rods.js 画 R3 和后台 H，
// R4-scroll.js 画 R4 和幕前的唱 X），每段各导出一个函数。只读工具 tools/seg.mjs 能直接 import 段模块画预览，不需要登记。
import { drawA } from './A-open.js';
import { drawY } from './Y-legend.js';
import { drawS } from './S-origin.js';
import { drawR1 } from './R1-cloth.js';
import { drawR2 } from './R2-hide.js';
import { drawR3, drawH } from './R3-rods.js';
import { drawR5 } from './R5-box.js';
import { drawP } from './P-light.js';
import { drawR4, drawX } from './R4-scroll.js';
import { drawZ } from './Z-lamp.js';

export const DRAW = { A: drawA, Y: drawY, S: drawS, R1: drawR1, R2: drawR2, R3: drawR3, H: drawH, R5: drawR5, P: drawP, R4: drawR4, X: drawX, Z: drawZ };
