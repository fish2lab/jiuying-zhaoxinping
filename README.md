# ying · 旧影照新屏：望奎县皮影戏数字化科普

讲明黑龙江望奎皮影戏：从哪来、怎么到的望奎、怎么做怎么演、今天怎样。画面和声音全部由 JavaScript 现场生成，唯一的录音是《三请樊梨花》唱段。

- 设计文档：[叙事与分镜.md](叙事与分镜.md)
- 播放：`npm install && npm run dev`，打开 http://127.0.0.1:5175/ （`?cut=full` 看全片动态分镜，`?t=17.5` 跳到片名，`?t=7.5` 看那一刀）
- 离线：`npm run build` 后双击 `dist/index.html`（唱段退回合成锣鼓）；`node tools/build.mjs --songs` 把 `refs/audio/` 的录音也内联进去，双击打开就是真唱
- 抽帧：`npm run frames -- --grid 36`；整帧：`npm run frames -- --at 6.2`
- 验收：`npm run check`（确定性、2001 那一刀、首尾同一个像素、每个镜头接口连着拍；Playwright 自带的浏览器版本对不上时设 `CHROMIUM=/opt/pw-browsers/chromium` 之类的路径）
- 出片：`npm run render`（要 ffmpeg 和 `npx playwright install chromium`）→ `out/ying-poc.mp4`；4K 加 `-- --scale 2`
- 改了字幕：`npm run font`（读仓库里完整的 `fonts/LXGWWenKai-Regular.ttf`）和 `npm run board`

| 目录 | 内容 |
|---|---|
| `src/plan.js` | 镜头表，唯一的数据源 |
| `src/film.js` | 时间线和 `renderAt(film, ctx, t)` |
| `src/engine/` | 时间与缓动 token、设计 token、光学投影、镜头、声音合成 |
| `src/puppet/` | 武生的部件表、镂空生成 |
| `src/art/` | 亮子舞台（灯位、站位、签） |
| `src/shots/` | 十二段的画法（A 序、Y 由来、S 源流与名录、R1 望奎、R2 皮、R3 签、R5 箱、P 光、R4 卷、H 幕后、X 唱、Z 尾声）和场记板 |
| `tools/` | 本地服务器、抽帧、验收、分镜表、出片、构建、字体裁剪 |

字体：霞鹜文楷（SIL OFL 1.1，见 `fonts/LXGWWenKai-OFL.txt`），按片中用到的字裁剪。代码 MIT。
