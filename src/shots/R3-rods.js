// 段 R3 的占位。真正的内容由这一轮的工作树写进本文件，只覆盖这一个文件。
// 段内时间基准：const SEQ = seqById('R3'), T = shotStarts(SEQ)；子镜用 tau - T.<镜号> 换算。
import { seqById, shotStarts } from '../plan.js';

const SEQ = seqById('R3'), T = shotStarts(SEQ);
void T;

export function drawR3(c, tau) {
  // 未施工：画成黑场。tools/seg.mjs --file R3-rods --cut R3 --fn drawR3 可以预览。
  void c; void tau;
}
