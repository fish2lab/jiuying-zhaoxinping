# AGENTS.md

《电影为什么叫电影：从黑龙江望奎皮影说起》的纯代码短片。给人看的只有一份：`叙事与分镜.md`（目的、主线、取舍、分镜表、事实表）。先读它，再读 `src/plan.js`。

- 镜头表 `src/plan.js` 是唯一的数据源。字幕、时长、声音 cue 只改这里。改完跑 `npm run font`（裁字体）和 `npm run board`（重写文档里的分镜表），文档 board 标记之间不要手改。
- 画面只由 t 决定：不读时钟，不用 `Math.random`（用 `hash`/`rng`），逐帧绘制不用 `ctx.filter`。缓存可以有，不能影响像素。`npm run check` 会顺序、倒序、冷启动各画一遍比哈希。
- 待机的小动作（灯焰、呼吸、飘带）按 `ctx.t`（全片时间）走，不按段内时间，否则段与段相接会跳。这条是 check 抓出来的。
- 已施工的是 A 序（抛签 → 硬切光标 → 影人贴上亮子 → 片名）和 B 六·尾（两摞薄板 → 对影）。片名在 A3 末尾自己退掉；首尾共用一片黑（A0 第 0 帧是纯黑，B1 末帧暗回它），`npm run check` 比这两处的像素。新段的首帧照 `src/art/stage.js` 的 `LAMP`、`STAND`、`POSE_STAND` 画。
- 中段（一至五轮）接不上现在的片头，计划要重做；`src/plan.js` 里那五段是旧计划，别照抄。
- 颜色和字只从 `src/engine/tokens.js` 取，缓动只用 `EASE` 里起了名的几条。全片只有影人有彩色。
- 新一轮：新建 `src/shots/R*.js`，在 `src/film.js` 的 `DRAW` 登记，`plan.js` 里该段 `status` 改 `'poc'`。一轮一个 worktree，只改自己的文件。
- 验收靠看图：`node tools/frames.mjs --cut R2 --grid 24`，整帧用 `--at`。不搭 E2E。
- 参考图不进仓库。事实先进 `叙事与分镜.md` 的事实表，标明「已核/二手/待核」，再进字幕。
