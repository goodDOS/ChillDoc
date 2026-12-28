# 规格 · CloseBook.503 · 写作增强（打字机 / 字数 / 大纲 / 任务列表 / 表格 / Markdown 快捷输入）

> 轮次 Beta.503，型号 hy4flash-free。用户诉求原话：
> 「添加：打字机模式（可开关）、字数 / 段落统计、大纲 / 目录侧栏、任务列表：- [ ] 待办复选框、表格插入、Markdown 快捷输入，格式与 markdown 对齐」。
> 按 Superpowers 方法论：本规格 = 头脑风暴产物，先规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 0. 贯穿全轮的第一约束：格式与 Markdown 对齐

项目在 Beta.404 已确立「所见即 Markdown 所能表达」——7 类无 Markdown 对应的样式（字号/下划线/上标/下标/颜色/高亮/对齐）已从编辑器、工具栏、落库白名单、渲染白名单、i18n、图标六层根除。本轮六项功能的每一条都必须回答：**它产生的内容能被 Markdown（含 GFM）表达吗？**

| 功能 | 是否产出内容 | Markdown 对应 | 对齐结论 |
|---|---|---|---|
| 打字机模式 | 否（纯视图） | — | 无格式风险，只动滚动行为，不碰文档 HTML |
| 字数 / 段落统计 | 否（纯读数） | — | 只读 editor 文档，不写回 |
| 大纲 / 目录侧栏 | 否（纯读数） | — | 从已有 h1–h4 派生，不新增节点 |
| 任务列表 | 是 | GFM `- [ ]` / `- [x]` | **全链路必须补**：编辑器扩展 + 落库白名单 data 属性 + 导出 listToMd + 渲染白名单，缺一即断链 |
| 表格插入 | 是 | GFM pipe table | 落库白名单已放行 table 全套标签、导出已有 `tableToMd`，**只需补编辑器扩展 + 按钮 + 快捷输入** |
| Markdown 快捷输入 | 是（触发格式转换） | `# `→h1、`- `→ul、`1. `→ol、`> `→quote、`---`→hr、`- [ ] `→taskList | StarterKit 已内置大部分；**任务列表快捷输入需自定义**（`- [ ] `） |

## 1. 概念联网对齐（concept-web-align 规矩）

| 概念 | 权威定义（联网检索结论） | 本轮据此的决策 |
|---|---|---|
| Typewriter Mode（打字机模式） | Typora / TypeTak 官方定义：打字时滚动正文，让**光标所在行固定在屏幕垂直中央**；眼睛停在原地、刚写的段落就在上方，不丢思路。 | 只调整编辑区滚动，使光标行居中；不改内容、不新增节点。开关默认关（可开关是本轮硬要求）。与 Beta.501 的顶部渐隐 mask 共存——打字机滚动时渐隐仍生效。 |
| Focus Mode（专注模式） | Typora：淡化当前行/段落以外的所有内容。 | **本轮不做**——用户未点名，且与打字机是不同维度；避免一个模式塞两种语义（沉浸模式的历史教训）。 |
| GFM Task list items | [GitHub Flavored Markdown Spec §5.3](https://github.github.com/gfm/)：任务列表项是列表项以 `[ ]`（未完成）/ `[x]`（已完成）开头，后跟空格与内容。 | 导出严格输出 `- [ ] ` / `- [x] `；编辑器内用 Tiptap taskList/taskItem（`data-type=taskList`、`data-checked`），落库白名单放行这些 data 属性，渲染层同源。 |
| GFM Tables | [GFM Spec §4.10](https://github.github.com/gfm/)：表格用 pipe 分隔单元格，第二行为 `---` 分隔行。 | 复用现有 `tableToMd`（已输出 `| a | b |` + `| --- | --- |`），不重写导出。 |
| Tiptap Markdown shortcuts | [Tiptap Text blocks](https://tiptap.dev/docs/editor/extensions/text-blocks)：行首输入 `# ` 起标题、`> ` 起引用、`---` 起分隔线；StarterKit v3 内置 heading/blockquote/hr/bulletList/orderedList 的 input rules。 | 确认既有快捷输入可用；补 `- [ ] ` → 任务列表的 input rule；不重复造已有的。 |

## 2. 现状事实（代码探查结论）

- 编辑器：`useEditor` 注册 `StarterKit.configure({ link:false, underline:false })` + `ImageSized` + `Placeholder` + `EditorFind`（PostView.vue:1362）。
- 落库白名单 `HTML_CFG.allowedTags`（core.js:59）**已含** table/thead/tbody/tr/td/th，**不含** input，**未放行**任何 `data-*` 属性。
- 导出 `htmlToMarkdown`（export-text.js:171）：`tableToMd` 已支持表格；`listToMd`（Beta.491 栈式扫描）只输出 `-` / `1.` 两种 marker，**不识别任务列表**。
- 渲染层 `sanitize.js`：DOMPurify 默认放行 table 标签族；任务列表的 `data-type` / `data-checked` / `input[checkbox]` 需确认放行。
- 依赖：`@tiptap/core` 当前 3.32.0；`@tiptap/extension-table`、`@tiptap/extension-task-list`、`@tiptap/extension-task-item` **未安装**，registry 可装 3.35.2（将按 3.32.0 锁定版本对齐）。
- 图标库 `gen-icons.mjs` 现有 `list` / `list-ul` / `list-ol` / `check` / `x` / `table`（无）——表格按钮图标需新增 `table` 到库（`gen-icons.mjs` 的 ICONS 清单 + 重跑生成），禁止手搓 SVG。
- 设置页「书写」分区（WritingSection.vue，Beta.502 建）：自动保存开关 + 间隔；打字机开关的开关状态也落此分区，键 `writing.typewriter`（默认关）。

## 3. 逐项设计

### 3.1 打字机模式（可开关）
- 状态：`writing.typewriter`（settings，默认 false），WritingSection 加 seg 开关，写后同步 store.settings。
- 行为：编辑态且开启时，监听 `onSelectionUpdate`，用 `editor.view.coordsAtPos(selection.from)` 取光标 y，与编辑区可视中点比较，设 `editorArea.scrollTop += 差值`，使光标行居中；用 `requestAnimationFrame` 合并，避免高频抖动。
- 边界：只读态不启用；关闭时停止监听、不改滚动；退出编辑态清理。与沉浸渐隐 mask 共存（共用一个 `.editor-area`，不新增包装层）。
- 落位：`src/composables/useTypewriter.js`（可复用前端逻辑）+ PostView 接线。

### 3.2 字数 / 段落统计
- 读数：字符数 = `editor.getText()` 去空白后长度；段落数 = doc 顶层 `paragraph` + `heading` 节点数（对比 editor.getText().split(/\n+/)）。中文按字符、西文按空白词——本轮统一用「字符数」单一口径，避免中英双口径争议。
- 展示：编辑区底部状态条（`.editor-status`），「N 字 · M 段」，随时区/语言无关，走 `t()` 文案。
- 落位：`useWritingStats.js` composable + PostView 模板 + CSS；不写回文档。

### 3.3 大纲 / 目录侧栏
- 派生：`editor.state.doc.descendants` 收集 h1–h4（即 level 2/3/4 的 heading + 可能的 h1），输出 `{ level, text, pos }`。
- 展示：编辑态右侧可开合侧栏（复用 `.versions` 侧栏形制，不另起一套），点击条目 `editor.commands.setTextSelection(pos)` + 滚动到该节点。
- 落位：`useOutline.js` composable + PostView 模板 + CSS。

### 3.4 任务列表（GFM `- [ ]`）
- 依赖：装 `@tiptap/extension-task-list`、`@tiptap/extension-task-item`（锁定 3.32.0）。
- 编辑器：注册 Two 扩展；工具栏加按钮（图标 `list` 复用或新增语义图标，按 icon-semantics 查重）。
- 落库白名单：放行 `ul[data-type]`、`li[data-checked]`、`input[type=checkbox][disabled][checked]`；core.js `HTML_CFG.allowedAttributes` 增补。
- 导出：`listToMd` 识别 `data-type="taskList"` 的 ul 与其 li 的 `data-checked`，marker 输出 `- [ ]` / `- [x]`（嵌套保持 2 空格缩进口径）。
- 渲染层：DOMPurify 放行上述属性，任务列表复选框可见。
- 快捷输入：`- [ ] ` 行首 → taskList（自定义 input rule）。

### 3.5 表格插入
- 依赖：装 `@tiptap/extension-table`、`-table-row`、`-table-cell`、`-table-header`（锁定 3.32.0）。
- 编辑器：注册扩展（header 开关按 GFM 首行表头）；工具栏加按钮（新增 `table` 图标到 gen-icons）。
- 落库/导出/渲染：白名单已支持，无需改；导出复用 tableToMd。
- 快捷输入：Tiptap 表格无行首 markdown 快捷输入惯例，仅按钮插入（避免与 GFM pipe 语法解析冲突）。

### 3.6 Markdown 快捷输入
- 既有：StarterKit 的 `# `、`## `、`> `、`- `、`1. `、`---`、`**`/`*`/`` ` ``/`~~` 已由 input rules 支持——以契约确认其存在，不重复实现。
- 新增：`- [ ] ` → 任务列表（见 3.4）。
- 对齐校验：契约断言「快捷输入产出的 HTML 结构」能被 `htmlToMarkdown` 还原成对应 GFM 语法。

## 4. 功能联动点（feature-linkage 规矩）

任务列表是跨层联动最重的一项，任一处漏改即断链：

```
工具栏按钮 → TB.taskList 命令 → 编辑器 taskList/taskItem 扩展 → HTML(data-type/data-checked)
   ├─→ 落库白名单 core.js HTML_CFG（放行 data 属性）→ 存库
   ├─→ 导出 export-text.js listToMd（输出 - [ ] / - [x]）→ Markdown 文件
   └─→ 渲染 sanitize.js DOMPurify（放行 data 属性 + checkbox）→ 查看态显示
```

消费端逐一验：存库后读回复选框状态不丢、导出 md 是 GFM 任务语法、查看态能看见勾选框、快捷输入能触发。表格链路：编辑器 → 已有白名单 → 已有 tableToMd → 查看态，只需验证不回归。

## 5. 复用与单一来源（no-duplicate-code / global-thinking-code）

- 开关状态、统计、大纲各一个 composable，PostView 只接线，不内联大段逻辑。
- 导出 `listToMd` 是唯一 Markdown 列表转换处，任务列表 marker 在此一处加，不另写转换器。
- 白名单在 core.js 一处加，渲染层 sanitize.js 同口径，不各写一套属性集。
- 图标只从 `icon-antd.js`（gen-icons 生成）取，新增走gen-icons 清单重跑。

## 6. 质量门禁（每项是契约断言）

- 六项功能锚点存在且对齐；任务列表全链路四处（编辑器/白名单/导出/渲染）齐备。
- 12 语 i18n key 集合一致、繁体=简体机械转写；standardize 无英文原文残留。
- 纯图标按钮 `aria-label`+`title` 双线索齐全（ui-theme-rules §8）。
- 打字机/字数/大纲不写回文档（不破坏 Beta.499/501 沉浸与渐隐、Beta.502 自动保存）。
- 归因台账 R503 + 就近追溯注释；契约注册 run-tests.mjs。
- `npm test` / `npm run lint` / `npm run build` 全绿。

## 7. 已知边界

- 按 delivery-process §4 不做真机验证，静态门禁为准。
- 不打包（用户未说「打包」）、不 commit/push（用户明确「不要每次自动提交 github」）、不自动同步公开仓库。
- 版本仍为 0.9.0-Beta.384（打包时脚本递增）。

## 改动追溯

Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 写作增强规格（concept-web-align：Typewriter/GFM task list/GFM table/Tiptap input rules）。
