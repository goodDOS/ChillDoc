# 规格 · CloseBook.506 · 编辑态大纲与查看态对齐

> 轮次 Beta.506，型号 deepseek-v4.1-flash。用户原话：「编辑态大纲与查看态对齐」。
> 按 Superpowers 方法论：规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 1. 现状盘点（代码事实）

| 维度 | 查看态（Beta.505） | 编辑态（Beta.503 遗留） | 差异 |
|---|---|---|---|
| 入口 | 页头 `<OutlineMenu :items="viewOutline" @pick="jumpToViewHeading" />` | 页头一枚普通 `<button class="btn btn-icon">`，`@click="showOutline = !showOutline"` | 形态不同：一个是 hover 卡片组件，一个是「开关」 |
| 交互 | hover 130ms 展开 / 移开 180ms 宽限 / 点击/键盘/触屏兜底；点外部、Esc、滚动跟随定位 | 点击切换 `showOutline`，正文右侧出现 `<aside class="outline-side">` 侧栏 | **完全两套**：卡片 vs 侧栏 |
| 无障碍 | `aria-haspopup="menu"` + `aria-expanded` | `aria-pressed`（把大纲当开关按压态） | 语义不一致；且违背「一义一形」 |
| 数据 | `viewOutline = computed(() => buildOutlineFromHtml(renderedHtml.value))` | `outline = ref([])`，`onUpdate`/`onCreate` 时 `readOutline(editor.value)`（已实时） | 数据源不同但各自实时；可共用展示组件 |
| 外观 | `.ctx-menu` 皮肤 + `pop` 过渡（与导出卡同款） | `.outline-side` 卡片式侧栏（`base.css` 专属样式） | 与「导出卡片」样式不统一 |

## 2. 概念联网对齐（concept-web-align 规矩）

| 概念 | 权威定义 | 本轮决策 |
|---|---|---|
| Menu Button Pattern（菜单按钮） | W3C WAI-ARIA APG：触发器是 `button` + `aria-haspopup="menu"` + `aria-expanded`（开 true / 关 false）；弹出层 `role="menu"`，项 `role="menuitem"`；可选 `aria-controls` 指向弹出层；Enter/Space/↓ 打开、Esc 关闭并回焦、Tab 关闭 | 编辑态入口与查看态**共用 `OutlineMenu.vue`**（同一份 aria/键盘/hover 逻辑），不再自己写第二套开关按钮 |
| 一致性（Consistent interaction，同一功能同一形态） | 同一语义的动作在应用内各处应呈现同一交互形态，避免「同样叫大纲，文章页是悬浮卡、编辑页却变侧栏」 | 编辑态删除 `<aside class="outline-side">` 侧栏 + 开关状态，统一为 hover 悬浮卡；**删除即清理**（ui-theme-rules §1 / no-duplicate-code：旧的侧栏模板、状态、样式一并删除，不留副本） |
| Single Source of Truth（展示组件单一来源） | 同一个 UI 只实现一份，调用方传数据 | `OutlineMenu.vue` 是唯一的大纲卡片实现；查看态传 `viewOutline` + `jumpToViewHeading`，编辑态传 `outline` + `item => jumpToHeading(item.pos)`（编辑态的点击跳转仍走 ProseMirror `setTextSelection(pos)`，位置来自 `buildOutline` 的 `pos`；查看态按 `index` 在 DOM 里定位） |

## 3. 联动点检查（feature-linkage 规矩）

| 产出 | 消费端 | 处理 |
|---|---|---|
| 编辑态 `outline`（`items`） | `OutlineMenu` 的 `:items` | 模板改为 `:items="outline"`；项结构 `{ level, text, pos }` 与查看态 `{ level, text, index }` 字段集兼容（组件只读 `level` / `text`，`:key` 改用 `item.index ?? item.pos ?? i` 以免编辑态无 `index` 时 key 冲突） |
| 点击 `pick(item)` | 编辑态 `jumpToHeading(item.pos)` / 查看态 `jumpToViewHeading(item)` | `OutlineMenu` 只 emit 原样的 `item`，宿主各自取字段；编辑态保留 `setTextSelection(pos)`（beta503 契约断言 `setTextSelection` 仍在） |
| `showOutline` 状态 | 模板开关按钮 / `<aside>` / `jumpToHeading` | 全部删除（不再有「开/合侧栏」状态） |
| `jumpToHeading(pos)` 函数签名 | 旧模板 `jumpToHeading(item.pos)` | 模板改 `@pick="item => jumpToHeading(item.pos)"`，函数本体不变 |
| `base.css` 的 `.outline-side/.outline-head/.outline-list` | 原编辑态侧栏 | `OutlineMenu` 自带 scoped 样式，侧栏样式删除；
`.outline-list` 若被其他契约引用则保留 — 经 grep 确认无其他引用，随侧栏一起删 |

## 4. OutlineMenu 补齐（对齐 APG）

- 触发按钮：`aria-haspopup="menu"`、`:aria-expanded="open"`、`:aria-controls="popupId"`（弹层 id 用实例 uid，避免两处实例同时存在时 id 冲突）。
- 弹出层：`role="menu"`、`:id="popupId"`、`:aria-labelledby` 指向触发按钮 id（可选，按 APG 推荐）。
- 列表项 `li` 加 `role="none"`（APG：`menuitem` 在 `button` 上时 `li` 去语义），`button[role="menuitem"]` 已有。
- 键盘：Enter/Space/↓ 打开、Esc/Tab 关闭（已有 `onKey`）；**焦点打开**：`onTriggerFocus` 仅在「由键盘 Tab 进入」或点击后保持原逻辑——保留现有 `openPopup()`（与 ShareMenu 同口径，不另造）。
- 空态：`outline-popup-empty` 仅当 `!items.length`（已有）。

## 5. 验收点（契约 beta506）

1. 编辑态页头使用 `<OutlineMenu :items="outline" @pick="…jumpToHeading(item.pos)…" />`，不再有 `showOutline` 开关按钮、不再有 `<aside class="outline-side">`。
2. 编辑态大纲数据仍由 `readOutline(editor.value)` 在 `onUpdate`/`onCreate` 刷新（实时）；点击跳转仍用 `setTextSelection(pos)`。
3. 查看态一切不变（`viewOutline` computed + `jumpToViewHeading`）。
4. `OutlineMenu.vue` 含 `aria-haspopup="menu"`、`aria-expanded`、`aria-controls`、`role="menu"`、`role="none"`、`role="menuitem"`、`useHoverPopup`、`.ctx-menu`、`Teleport`、`name="pop"`。
5. `base.css` 不再有 `.outline-side` / `.outline-head`；台账 R506 + `ROUND_MODEL[506]` 登记；契约注册进 `run-tests.mjs`。
