# ying · 旧影照新屏：望奎皮影非遗数字化科普

从黑龙江望奎皮影讲到用代码画的影。画面和声音全部由 JavaScript 现场生成。

- 设计文档：[叙事与分镜.md](叙事与分镜.md)
- 播放：`npm install && npm run dev`，打开 http://127.0.0.1:5175/ （`?cut=full` 看全片动态分镜，`?t=19` 跳到片名，`?t=7.5` 看那一刀）
- 离线：`npm run build` 后双击 `dist/index.html`
- 抽帧：`npm run frames -- --grid 36`；整帧：`npm run frames -- --at 6.2`
- 验收：`npm run check`
- 出片：`npm run render`（要 ffmpeg）→ `out/ying-poc.mp4`
- 改了字幕：`npm run font`（需要完整的 `fonts/LXGWWenKai-Regular.ttf`，不进仓库）和 `npm run board`

| 目录 | 内容 |
|---|---|
| `src/plan.js` | 镜头表，唯一的数据源 |
| `src/film.js` | 时间线和 `renderAt(film, ctx, t)` |
| `src/engine/` | 时间与缓动 token、设计 token、光学投影、镜头、声音合成 |
| `src/puppet/` | 武生的部件表、镂空生成 |
| `src/art/` | 亮子舞台（灯位、站位、签） |
| `src/shots/` | 已施工的段（A 序、B 段第一镜）和场记板 |
| `tools/` | 本地服务器、抽帧、验收、分镜表、出片、构建、字体裁剪 |

字体：霞鹜文楷（SIL OFL 1.1，见 `fonts/LXGWWenKai-OFL.txt`），按片中用到的字裁剪。代码 MIT。
