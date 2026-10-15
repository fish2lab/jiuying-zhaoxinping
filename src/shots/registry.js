// 段模块登记表：段 id → 画这个段的函数 f(c, tau, ctx)。tau 是段内秒，ctx 里有用时间、投影器、缓存层。
// 新段写好后只在这里加一行，film.js 不用动。并行施工时这一行由主会话加，各 worktree 不碰这个文件。
//
// 约定：一个段模块只导出它自己的 draw 函数；段内到段内的时间用 shotStarts(seqById(id))。
// 只读工具 tools/seg.mjs 能直接 import 段模块画预览，不需要登记。
import { drawA } from './A-open.js';
import { drawP } from './P-light.js';
import { drawS } from './S-origin.js';
import { drawR1 } from './R1-cloth.js';
import { drawR2 } from './R2-hide.js';
import { drawR3 } from './R3-rods.js';
import { drawR4 } from './R4-scroll.js';
import { drawR5 } from './R5-box.js';
import { drawB } from './B-screen.js';
import { drawZ } from './Z-lamp.js';

export const DRAW = { A: drawA, P: drawP, S: drawS, R1: drawR1, R2: drawR2, R3: drawR3, R4: drawR4, R5: drawR5, B: drawB, Z: drawZ };
