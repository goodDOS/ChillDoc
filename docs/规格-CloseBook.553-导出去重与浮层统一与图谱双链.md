# 规格 · CloseBook.553 · 导出项去重、书写工具栏浮层与全站浮层统一、触摸适配、知识图谱与双链、便签/首页右键、绑定本机文案

> 轮次 Beta.553 ｜ 追溯模型：Tencent Hunyuan Hy（型号 hy4.1-flash）
> 流程：Superpowers（先规格 → 契约先红 → 最小实现 → 全量门禁）
> 概念对齐（concept-web-align，先联网后落笔）：见每节「概念对齐」。

## 一、概念对齐（联网结论 → 本轮落点）

| 概念 | 权威定义 | 本轮落点 |
| --- | --- | --- |
| 触控目标（Tap Target） | WCAG 2.2 SC 2.5.8 AA 最低 24×24 CSS px；Apple HIG 44×44 pt；Material 48×48 dp；相邻目标 ≥8px 间距 | 按钮最小触控区统一走 CSS 变量 `--touch-min: 44px`；宽屏保持原视觉大小，用 `@media (pointer: coarse)` 与 `@media (max-width: 768px)` 把可点区放大到 ≥44px；按钮加 `touch-action: manipulation`；不改变桌面视觉密度（只扩热区/触屏场景尺寸） |
| 双向链接（Bidirectional Link / Backlink） | A 链 B 时，系统自动在 B 上生成「谁引用了我」的反向链接；配合图谱视图（Graph View）把笔记和链接渲染成节点图 | 新增**知识图谱**入口按钮与**常显面板**：文档页查看态常驻「双链与图谱」面板（反链 + 出链 + 图谱），首页/侧栏提供全局「知识图谱」入口；图谱以 SVG 力导向（简易布局）渲染节点与边，可点击跳转 |
| iOS/Android 触控 | 44pt / 48dp | 采用 44px 为默认触控最小尺寸（`--touch-min`），48px 仅用于主 CTA |

## 二、任务与验收

### 1. 删除旧 Markdown 导出（仅保留标准 Markdown）
- 删除 `md:export` / `post:exportMd` IPC 通道、`share:exportDoc` 的 `md` kind、preload `mdExport` / `postMdExport`、`useExports.exportMd` / `usePostExports.exportOneMd`、`ShareMenu` 的 `md` 项与 `export-md` 事件、各页面 `@export-md` 绑定、`post.exportMd` / `menu.exportMdTitle` / `menu.mdFilter` 等 i18n 键（若仅服务于旧 md 导出）。
- 导出菜单只保留：导出文档包 / 导出标准 Markdown / 导出 TXT / 导出 PDF。
- 同步所有引用旧通道的测试与台账锚点。

### 2. 书写工具栏折叠按钮裁切 + 浮层显示
- 折叠按钮 `.tb-more-btn` 被 `.editor-toolbar` 的 `overflow:hidden` 裁切：把「更多」按钮移出 `.editor-toolbar`（作为 `.editor-bar` 的独立 flex 项），不再被工具栏截断。
- 浮层改挂统一 `ctx-menu` 皮肤（`class="tb-more-pop ctx-menu"`），项用 `ctx-item` 语义；不再直接显示说明文案（`title` 仅悬停提示，浮层内只显示图标 + 名称）。
- 浮层定位改为相对 `.editor-bar` 右对齐（`right: 0` 或按折叠按钮位置）。

### 3. 统一所有展开浮层样式，去重
- `.tb-more-pop` 删除自定义皮肤，改挂 `.ctx-menu`；`.tb-more-item` 改挂 `.ctx-item`（保留 `.on` 激活态补充）。
- 排查其他浮层（emoji/color 等）是否已挂 `.ctx-menu`；统一的走 `ctx-menu`/`ctx-item` 单一来源。

### 4. 按钮触摸屏适配
- 新增共享规则：`--touch-min: 44px`；`@media (pointer: coarse), (max-width: 768px)` 下 `.btn, .btn-icon, .tb-btn, .ctx-item, .tb-more-item` 等最小可点区 ≥44px；`touch-action: manipulation`。
- 保持桌面视觉不变（仅触屏/窄屏放大）。

### 5. 知识图谱与双链
- 文档页查看态常显「双链与图谱」面板（只要文档存在就渲染，不因无数据而隐藏）：包含「反向链接（谁引用了我）」「出链（我引用了谁）」「图谱」入口。
- 新增「知识图谱」按钮（工具栏/页头可见），打开全局图谱面板/模态：展示全部文档节点与链接边，可点击跳转。
- 面板常显：无数据时也显示空态文案；反链/出链仍走 `post:backlinks` 与 `getPost(id).links`。

### 6. 便签板右键原生菜单
- `NotesBoard.vue` 的便签卡（textarea 与卡片）右键接入全局自绘菜单（`data-ctx-skip` 或让全局监听接管）；`useContextMenu` 对便签板提供「删除便签 / 复制文本 / 设置颜色」等项，不再弹原生菜单。
- 注意：原生 textarea 的右键在 `useContextMenu` 里默认放行（`closestField`）；需要给便签 textarea 标 `data-ctx-skip` 或自定义菜单。

### 7. 首页文档右键无新标签打开
- `RecentPosts.vue` 的 `.r-item` 增加 `data-newtab-page="post"` + `data-newtab-params`（`{id: p.id}`），使全局右键菜单出现「在新标签页打开」。

### 8. 解除 mac 文案矛盾 + 说明位置
- 修正 `settings.macBindDesc` 措辞矛盾（开启=仅本机；关闭=换机可登录；删除/清空等操作码验证不受影响——两句不能自相矛盾），并把说明文案放到开关行**下方**、与控件对齐的说明位（不再漂在 kv 行外）。

## 三、门禁

- 新增契约 `electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs`
- `node scripts/run-tests.mjs`、`npm run lint`、`npm run build`、归因门禁、i18n、standardize

<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 新建规格（8 项 UI/导出/右键/图谱/文案） -->
