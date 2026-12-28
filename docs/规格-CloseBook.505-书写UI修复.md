# 规格 · CloseBook.505 · 书写 UI 修复（图标缺失 / 设置分组 / 大纲悬浮卡 / 浮窗重置位置）

> 轮次 Beta.505，型号 deepseek-v4.1-flash。用户诉求原话：
> 「书写工具图标缺失。开关分类有问题，文案位置有问题。大纲按钮在文章页也应当显示，且 hover 后展开大纲卡片，
>  沿用"导出"卡片功能样式，大纲内容随编辑实时更新。或者说本程序所有联动最好都实时更新。
>  运行浮窗每次开启要重置位置，免得跑出区域外」。
> 按 Superpowers 方法论：规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 1. 五条诉求逐条拆解

| # | 原话 | 根因（代码探查） | 修法 |
|---|---|---|---|
| 1 | 书写工具图标缺失 | 工具栏有 `task-list` / `table` 两个按钮，但 `src/components/icon-antd.js` 只有 86 个图标、**不含这两个 name**（Beta.503 时 gen-icons 清单加了，但图标资源包缺失、生成没成功）→ `Icon` 找不到 name 返回空，**按钮空白** | 临时装 `lucide-static` + `@ant-design/icons-svg`（`--no-save`，不污染 package.json），重跑 `node scripts/gen-icons.mjs` → 88 图标含 `task-list` / `table` |
| 2 | 开关分类有问题，文案位置有问题 | `WritingSection.vue` 把「自动保存开关 / 保存间隔 / 打字机模式」三个 `.kv-row` 塞在**同一张卡同一 kv 块**里，两条 tip（自动保存 + 打字机）堆在卡片最底部，开关与标签归属不清 | 拆成两段**独立分组**：① 自动保存组（开关 + 间隔 + 该组 tip）② 打字机模式组（开关 + 该组 tip）。每组内自洽，标签在左开关在右一一对应 |
| 3 | 大纲按钮文章页也显示，hover 后展开大纲卡片，沿用"导出"卡片功能样式 | 大纲按钮目前**只在编辑态页头**（`PostView.vue` 编辑分支），查看（文章）页没有；大纲是 `ref` 靠手点开合，不是 hover 弹出卡 | 查看态页头加同款大纲按钮（纯图标+双线索），**hover 展开卡片**：复用 `useHoverPopup`（130ms 开/180ms 关）+ Teleport 到 body + `.ctx-menu`（与导出卡同皮肤）+ `<Transition name="pop">`（同动画） |
| 4 | 大纲内容随编辑实时更新（本程序所有联动最好都实时更新） | 编辑态 outline 已随 `onUpdate` 刷新；**查看态没有 outline 数据**（查看态正文是 `renderedHtml` 字符串，不是 Tiptap 编辑器的 doc） | 新增 `buildOutlineFromHtml(html)`（同一 `useOutline.js` 单一来源里），查看态用一个 computed 从 `renderedHtml` **实时派生** outline —— post 变则大纲变 |
| 5 | 运行浮窗每次开启要重置位置，免得跑出区域外 | Beta.500 做了 `float-pos:*` 持久化（`loadPos` 挂载读回），**用户现在要反过来：每次开启都重置**到默认停靠位置 | 移除 `loadPos` 读回（不读 localStorage）——挂载时 `pos.x/y = null` → 走 `defaultRight/Bottom` 停靠；**保留 `clampPos`**（拖拽/视口变化仍钳在视口内，防拖出区域） |

## 2. 概念联网对齐（concept-web-align 规矩）

| 概念 | 权威定义 | 本轮决策 |
|---|---|---|
| Hover popup / menu（悬停弹出卡片） | 参照项目既有 `useHoverPopup`（Beta.380）：悬停 130ms 展开、移开留 180ms 宽限、指针进入面板撤销关闭、触屏禁用 hover 走点击 | 大纲卡片**直接复用** `useHoverPopup`，与导出菜单同一份计时与设备判断，不另写一套 |
| Status/Outline 实时派生（derived state） | 派生状态 = 由唯一数据源**计算**得出、不另存副本（Vue computed 即此模型） | 查看态 outline = `computed(() => buildOutlineFromHtml(renderedHtml.value))`，不从别处复制一份 |
| Reset-on-open（每次打开重置） | 浮窗/面板每次打开回到默认位置：避免上次拖到屏外或角落挡住主内容 | 挂载不读回旧坐标 → 走默认 `right/bottom` 停靠；保留 viewport clamp |

## 3. 逐项设计细节

### 3.1 书写工具图标（已修，待门禁）
- `node scripts/gen-icons.mjs` 产出 88 图标，`table` / `task-list` 键在 `src/components/icon-antd.js`。
- 资源包是构建期一次性工具，**未写入 package.json**（保持 `dependencies` 白名单 = sanitize-html + sql.js 不变）。

### 3.2 WritingSection 分组结构
- 两个 `<div class="card sec">`？——不，同属「书写」一个设置分区（`SettingsPage` 的 `writing` 项）。
- 改为：卡片内两段带标题的小节（`.writing-group`），各自标题 + 说明 + 控件行：
  - ① 自动保存：`writingTitle` 小标题、`writingDesc` 说明、开关行、间隔行、`autoSaveIntervalTip`
  - ② 打字机模式：`writingTypewriter` 小标题、开关行、`writingTypewriterTip`
- 开关行沿用现有 `.kv-row` 结构（标签左、`.seg` 右），但**归入各自小节**，不再三行混排 + 两条 tip 混堆底部。
- 不改 i18n key（全部复用现有 12 语）。

### 3.3 大纲 hover 卡片（大纲按钮查看态 + 编辑态统一）
- 查看态页头（版本按钮附近 / 与导出同排）加 `outline-trigger` 按钮：`btn btn-icon`，`aria-label`+`title` 双线索，`aria-haspopup`、`aria-expanded`。
- 触发交互：`useHoverPopup({ onOpen, onClose })` + 点击可开合（与 ShareMenu 同口径：hover 自动展开，点击也开合，Esc 关，focus/blur 收）。
- 浮层：`<Teleport to="body"><Transition name="pop"><div class="ctx-menu outline-popup">…</div></Transition></Teleport>`，`position:fixed` 坐标由 JS 依 trigger 的 rect 计算（同 ShareMenu `popupStyle`）。
- 内容：`outline` 列表（只读）；点击条目 → 查看态用 `document.querySelector` 定位 `.post-content` 里第 N 个 heading 并 `scrollIntoView`（编辑态仍用 `jumpToHeading(pos)`）。
- 卡片样式继承 `.ctx-menu`（导出卡同皮肤）——不再自写一套。

### 3.4 大纲实时派生
- `useOutline.js` 新增 `buildOutlineFromHtml(html)`：用 `DOMParser` 解析 `h1..h4`，输出 `[{ level, text, index }]`（index = 该 level 在 heading 列表里的序号，供 DOM 查找）。
- 查看态：`const viewOutline = computed(() => buildOutlineFromHtml(renderedHtml.value))`——post 变即变。
- 编辑态维持 `readOutline(editor)` + `onUpdate`（既有）。
- 两者共用一个渲染列表组件/模板段，避免两套 UI。

### 3.5 FloatShell 每次开启重置位置
- 删 `loadPos()` 调用（`onMounted` 里那行）；`pos.x/y` 初始 `null` → 用默认停靠 `defaultRight/Bottom`。
- 保留 `clampPos`、拖拽 clamp、`onViewportResize` clamp。
- `savePos()` 写 localStorage 也无意义 → 删除（连带 `posStorageKey` 若只为此用）。**注意**：删除 `posStorageKey` 可能牵连其它（前面 grep 确认仅 FloatShell 内用）。
- 结果：重启 / 重开浮窗，位置回默认、不会跑出区域。

## 4. 功能联动点（feature-linkage 规矩）

```
① 图标：gen-icons.mjs ICONS → icon-antd.js → Icon.vue ICONS[name] → 工具栏按钮 <Icon name="task-list"/"table">
② 查看态大纲：post.content_html → renderedHtml(computed) → buildOutlineFromHtml(computed) → hover 卡片列表 → 点击滚动 DOM heading
③ 编辑态大纲：editor doc → readOutline(onUpdate) → 同一渲染列表 → 点击 jumpToHeading(pos)
④ 浮窗位置：onMounted（不读旧值）→ pos null → 默认停靠 → 拖拽 clampPos → 不持久化
```

## 5. 复用与单一来源（no-duplicate-code / global-thinking-code）

- 大纲派生函数集中 `useOutline.js`（编辑 doc 与查看 HTML 两条派生入口，同一出参形状）。
- hover 展开/关闭计时复用 `useHoverPopup`，不新写计时。
- 卡片外观复用 `.ctx-menu` + `Transition name="pop"`，不新写皮肤。
- 位置 clamp 复用 `clampPos`。

## 6. 质量门禁（契约断言）

- `icon-antd.js` 含 `task-list` / `table` 键（**运行时可用**，非仅清单里有）。
- WritingSection 含两个分组小节（各带自己的标题/tip），三开关不混在同一 kv 块。
- PostView 查看态页头有大纲按钮，带 `useHoverPopup`、`Teleport`、`ctx-menu`、`pop`。
- `useOutline.js` 含 `buildOutlineFromHtml`；查看态 outline 是 computed 派生（`renderedHtml`）。
- FloatShell 无 `loadPos` 调用（不读旧位置），保留 `clampPos`。
- 台账 R505 + 就近追溯注释；契约注册 run-tests。
- `npm test` / `lint` / `build` 全绿；归因门禁绿；standardize 绿。

## 7. 已知边界

- 按 delivery-process §4 不做真机验证，静态门禁 + 高保真截图为准。
- 不打包（用户未说「打包」）、不 commit/push（用户「不要每次自动提交 github」）。
- 图标资源包仅构建期一次性使用，未写入 package.json；`icon-antd.js` 为生成产物，已提交可离线使用。
- 版本号仍 `0.9.0-Beta.385`（上轮打包递增到 385）。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 书写 UI 修复规格。
