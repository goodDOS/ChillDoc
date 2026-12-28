# 规格 · CloseBook.529 · 导出编辑器样式复用 + 文档选择浮层

> 轮次：Beta.529 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-19
> 设计分支：`product`（Devtool / AI workspace；沿用项目主题 token 与共享样式类，不新造皮肤）
> 技能：`ui-ux-design-system`（数据驱动设计系统）+ `ui-ux-design-router`（路由 product · Devtool · AI workspace）

## 1. 用户诉求（原话）

> 「导出网站的文章选择结构树改为点击弹出浮层且加入搜索功能，当前导出网站的样式太丑了，不能直接沿用本程序的结构样式吗？」

拆成两条：

1. **文章选择**：常驻左栏的 `DocTree` → 点击触发按钮弹出**非模态浮层**，浮层内提供**搜索过滤**。
2. **导出网站样式**：不再自写 `.se-*` 皮肤，**直接复用本程序既有结构样式**（设置分区的 `card sec` / `kv kv--form` / `tool-row` / `switch` / `badge` / `page-head` / `grid` / `btn` / `input` 等）。

## 2. 概念对齐（concept-web-align，联网结论）

| 概念 | 权威定义 | 本轮落点 |
|---|---|---|
| **Filterable tree picker** | 过滤是**视图**：过滤时不改底层数据；保留命中节点及其祖先；命中路径自动展开；命中片段高亮；过滤态展开与持久展开分离，清空查询后恢复原状 | `DocTree`：`displayTree = computed()` 派生视图；`filterNode` 保留命中 + 祖先；`filterExpanded` 与 `expanded` 分表；`<mark>` 高亮；`q` 清空即恢复 |
| **Non-modal dialog**（WAI-ARIA APG Dialog） | 非模态弹层：`role="dialog"` **不加** `aria-modal`；可用 Escape 或点击外部关闭；不锁死其余页面交互；关闭后焦点归还触发元素；触发按钮带 `aria-haspopup` / `aria-expanded` / `aria-controls`；弹层带 `aria-labelledby` 指向标题 | `DocPicker`：`role="dialog"` + `:aria-labelledby="titleId"`（无 aria-modal）；外点 / Escape 关闭；焦点开层进搜索框、关层回触发按钮；可见关闭按钮带 `aria-label` |
| **Progressive disclosure**（NN/g） | 主视图只露主入口，次级操作收进浮层/折叠，不把一整块常驻面板塞进表单 | 左栏只留一行触发按钮（当前已选计数摘要），树本体收进浮层 |

**不复制的东西**：不照搬模板库/电商的 tree picker 视觉（彩色标签、多列、勾选徽章），也不给浮层叠装饰渐变；只沿用项目 `--surface / --border / --accent / --radius` token 与 `.pop-sheet` 弹层皮肤。

## 3. 文章选择：`DocTree` + `DocPicker`

### 3.1 `DocTree.vue`（可搜索模式）

- 新 props：`searchable: Boolean=false`、`embedded: Boolean=false`。
- 搜索框：`<div v-if="searchable" class="field-inline doc-tree-search">` + `Icon name="search"` + `input.input`，`v-model="q"`，`placeholder/aria-label` 同为 `tools.docSearchPlaceholder`。
- 过滤：
  - `query = computed(() => q.value.trim().toLowerCase())`（大小写不敏感）。
  - `matchParts(label, needle)` → `[{ text, hit }]` 片段数组（给节点渲染 `<mark>`）。
  - `filterNode(node, needle)`：文档命中 → 返回带 `parts` 的节点；分组标签命中 → 保留整枝并标记 parts；否则递归子节点，有命中才保留祖先（祖先 `parts: null`）。
  - `displayTree = computed(() => query ? filtered : tree.value)`。
  - `viewExpanded = computed(() => query ? filterExpanded : expanded)`；`watch(query)` 清空 `filterExpanded`（新查询匹配路径全部自动展开）；**不触碰**持久 `expanded`、**不触碰** `modelValue`。
- 全选 / 清空：`visibleLeafIds`（当前 `displayTree` 的全部叶子）；`selectAll()` = 已选 ∪ 可见叶子；`clearAll()` = 已选 − 可见叶子；无过滤时等价于旧「全选/清空」。
- 键盘：`onKeydown` 走 `displayTree` 与 `isExpanded(key)`；焦点查找限定 `rootEl.value || document`（多实例不串焦点）。
- `onSearchKeydown`：`Escape` 且 `q` 非空 → `preventDefault + stopPropagation`，清空查询并保暖层打开；查询为空时不拦截，交给弹层关闭。
- 空态：`query && posts.length` 且无匹配 → `tools.docSearchEmpty`；否则 `tools.noDocs`。
- 对外 `defineExpose({ focusSearch, resetSearch })`。
- 嵌入态 `.doc-tree-wrap.is-embedded`：去边框/底色/内边距（皮肤由弹层卡片提供），`.doc-tree` 高度 300px。

### 3.2 `DocTreeNode.vue`（高亮）

- 节点带 `parts` 时逐片段渲染，命中片段包 `<mark class="dt-hl">`；否则回落到 `node.label`。
- `.dt-hl`：`background: color-mix(in srgb, var(--accent) 22%, transparent)`（主题强调色弱底，零硬编码）。

### 3.3 `DocPicker.vue`（新建）

- **触发按钮**：`<button class="dd-trigger picker-trigger">`（复用 Dropdown 触发器皮肤），内容 = `file-text` 图标 + 摘要（`pickDocs` 或 `pickDocs · selectedCount`）+ `chevron-down`；`aria-haspopup="dialog"`、`:aria-expanded`、`:aria-controls="popId"`、`:aria-label`。
- **浮层**：`<Teleport to="body"><Transition name="pop">` → `div.doc-picker-pop.pop-sheet`，`role="dialog"`、`:aria-labelledby="titleId"`，`position: fixed` + `computeFixedPosition(triggerRect, {width, height:460, margin:6})` + `zIndex: var(--z-dropdown)`。
- 结构：标题行（`pickDocs` + `btn btn-sm btn-icon` 关闭按钮，`aria-label/title = common.close`）→ `<DocTree ref="treeRef" searchable embedded :posts :model-value @update:model-value>` → 底部（`selectedCount` 摘要 + `common.done`）。
- 行为：
  - 开：`open=true` → `nextTick` 定位 + `treeRef.focusSearch()`。
  - 关（`close(restoreFocus)`）：`open=false`；`treeRef.resetSearch()`；`restoreFocus` 时 `triggerRef.focus()`。
  - 外点：`document mousedown` 不在 `popRef` 也不在 `triggerRef` → 关闭。
  - Escape：`onPopKeydown` 关闭并归还焦点（搜索框非空时已由 `DocTree` 先清查询并拦截）。
  - Tab 移出浮层：关闭；scroll/resize：重新定位；`onBeforeUnmount` 移除监听。
- 选中集**单一来源**：`modelValue/update:modelValue` 透传，DocPicker 不保存第二份选中状态。

## 4. 导出网站样式复用（SiteExportPanel）

| 区域 | 旧（自写） | 新（复用程序结构） |
|---|---|---|
| 方案门 | `.se-gate-head` + 自写 `h3.tool-head`、`.se-plan-card` 自写边框/底色/阴影 | `.page-head` 页头（`h3` + `.tool-desc`）+ `.grid.grid-2` 网格 + `.card.se-plan-card`（视觉全部来自 `.card`）；新建卡 `card` + 虚线 |
| 顶栏 | `.se-topbar` 自写 border-bottom | `.card.se-topbar`（卡片皮肤 + 内部 flex 布局） |
| 左栏分区 | `.section-title` + 分割线 + `field-inline.se-inline` 平铺 | `.se-side.card-stack` 内多张 `.card.sec`（间隔走 `.card-stack > .card + .card`）；`h3` 走 `.sec h3`；表单行 `.kv.kv--form > .kv-row`（首列标签 + `.ctrl` 控件列）；开关行 `tool-row` + `switch`；提示 `.dim.tip` |
| 折叠（提示词 / 目录编辑） | `details.se-adv.se-secondary` | `details.card.sec.se-adv.se-secondary`（保留语义类，叠 `.card` 皮肤） |
| 预览面板 | `.se-preview` 自写边框/圆角/底色 | `.card.se-preview`（与左栏卡片同一圆角/描边/阴影），内部 `.se-preview-bar` 保留 |
| 底部执行区 | `.se-result` 自写边框卡片 | `.tool-row.se-result`（沿用 `tool-row` 卡片行皮肤），进度条保留必要布局 |
| 目录巡检结论 | `.se-verdict.ok/.warn/.bad` 自写着色边框 | `.badge.ok / .warn / .danger`（共享徽标状态色） |

**布局类保留**（结构性而非皮肤）：`.se-gate / .se-gate-grid / .se-plan-card / .se-plan-card-main / .se-plan-card-actions / .se-plan-new / .se-plan-name / .se-editor / .se-topbar / .se-name / .se-editor-body / .se-side / .se-preview / .se-preview-bar / .se-preview-frame / .se-preview-empty / .se-adv / .se-adv summary / .se-runbar / .se-progress / .se-progress-bar / .se-dir / .se-prompt / .se-dir-editor / .se-verdict / .se-issues / .se-tree / .se-dir-docs / .se-dir-doc / .se-dir-doc-idx / .se-dir-doc-title / .se-export-menu / .se-result / .se-result-head / .se-stamp / .ctrl`。

**零硬编码 hex**：样式色值全部走 token；`ctrl` 为设置分区重复出现的「控件列」定义（DisplaySection 同款 flex 居中 + gap 10），本轮在 SiteExportPanel 局部补全（全局样式无此定义，见验收清单已知限制）。

**响应式**：`@media (max-width: 720px)` 单列回落（左栏在上、预览在下）。

## 5. i18n（12 语，3 键）

`src/i18n/parts/tools.{zh-CN,zh-TW,en,ja,de,fr,es,it,ko,ru,ar,is}.js` 新增：

| 键 | zh-CN | en |
|---|---|---|
| `exportScopeAll` | 全部文档 | All documents |
| `docSearchPlaceholder` | 搜索文档标题、分区或分类 | Search by title, region or category |
| `docSearchEmpty` | 没有匹配的文档 | No matching documents |

- 每文件 `export default {` 后首行放 Beta.529 索引追溯注释（由文件头索引行承载，不逐键标注）。
- zh-TW 由 `node scripts/gen-zhtw.mjs --write` 重算（繁体 = 简体逐字转写）：`全部文檔 / 搜索文檔標題、分區或分類 / 沒有匹配的文檔`。
- 其余 9 语为真译，不与 en 雷同（`standardize` 约束）。

## 6. 契约与台账

- 新建 `electron/verify/beta529-doc-picker-and-site-style.test.mjs`（8 节：契约与概念对齐 / DocTree 过滤 / DocTreeNode 高亮 / DocPicker 结构 / DocPicker 行为 / SiteExportPanel 样式复用 / i18n / 台账文档注册），注册进 `scripts/run-tests.mjs`。
- `electron/verify/attribution-ledger.mjs`：`ROUND_MODEL[529]`、`R529`（18 个锚点）、`R529I18n`（12 语 `docSearchPlaceholder:`），并入 `LEDGER`；R463 的 `<h3 class="tool-head">` 与 R470 的 `<DocTree :posts v-model>` 旧锚点因本轮模板替换失效，已改取现存行并把变更登记到 R529。
- 同步旧契约（均加 Beta.529 追溯注释）：
  - `beta515`：`!/class="card sec/` → 正向断言复用结构样式；DocTree 接线断言 → DocPicker 接线；`section-title` 断言 → `<h3>` 卡标题。
  - `beta525`：`<details class="se-adv se-secondary">` → 含 `se-adv se-secondary`（叠了 `.card.sec`）。
  - `beta528`：`class="se-topbar"` → `\bse-topbar\b`（叠了 `.card`）。

## 7. 未执行 / 已知限制

- 沙箱内未启动 Electron 实机（遵守「不擅自实机验证」），视觉只用 headless Chrome 高保真复刻截图评估（见验收清单「截图判断结论」）。
- `ctrl` 为局部补定义（与 DisplaySection 同款但未上收全局），若后续有第三处分区使用建议再上收 `components.css`。
