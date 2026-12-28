# 规格 · CloseBook.522 · 浮窗与标题栏重叠时拖拽被主窗吞掉

## 一、问题

运行浮窗 / MCP 工作浮窗拖到主窗顶部 44px 标题栏（控制栏）范围内时，按住浮窗标题栏拖动，结果是主窗口被拖动，浮窗纹丝不动；浮窗覆盖标题栏区域内的按钮、滚动条也一并失效。

## 二、概念联网对齐（Electron 官方文档）

来源：[Electron · Custom Window Interactions · Custom draggable regions](https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions#custom-draggable-regions)

> "It is important to note that draggable areas ignore all pointer events. For example, a button element that overlaps a draggable region will not emit mouse clicks or mouse enter/exit events within that overlapping area. Setting `app-region: no-drag` reenables pointer events by excluding a rectangular area from a draggable region."

对齐结论：

| 概念 | 权威定义 | 本项目落点 |
|---|---|---|
| draggable region（`-webkit-app-region: drag`） | 标记为可拖动窗口的矩形区，**忽略全部 pointer 事件**（点击/进入/离开都不派发） | 主窗顶部 `.titlebar-skin`（44px 高，全宽）是 drag 区 |
| no-drag 豁免（`-webkit-app-region: no-drag`） | 把一个矩形区从 drag 区中**排除**，使该区域恢复指针事件 | 标题栏按钮 `.window-controls`、遮罩 `.mask` 都靠它恢复点击 |

推论：任何覆盖在 44px 标题栏之上的可交互浮层，**自身必须有生效的 no-drag 声明**，否则其矩形内的指针事件会被 drag 区吞掉——拖它的标题栏就变成了拖主窗。

## 三、根因（定位到文件行）

| 位置 | 现状 | 问题 |
|---|---|---|
| `src/styles/base.css:660` | `.titlebar-skin .no-drag { -webkit-app-region: no-drag; }` | 豁免规则**限定在 `.titlebar-skin` 后代内**才生效 |
| `src/components/FloatShell.vue:8` | 根节点 `class="float-log no-drag"`，`position: fixed` 挂在 App 根 | 类名挂了，但浮窗**不是** `.titlebar-skin` 的后代 → 规则命中不到 → 实际没有任何 `no-drag` |
| 结果 | `.fl-head` 的 `@pointerdown.prevent="startDrag"` 在重叠区收不到事件 | Electron 把该区域当 drag 区处理，走系统窗口拖动 → 拖主窗而非浮窗 |

同类缺口（举一反三，同一个失效模式）：

| 组件 | 现状 | 结论 |
|---|---|---|
| `src/components/FindBar.vue:3` | `.find-bar no-drag`，`position: fixed` 挂在根下 | 同上失效；`.no-drag` 全局化后一并修复 |
| `src/components/Mask.vue` | `.mask { position: fixed; inset: 0; -webkit-app-region: no-drag; }`（scoped 直接声明，不经 `.no-drag` 类） | 已正确，不动 |
| `ToastHost` / 提示条 / 弹层类 | `top: 52px+` 或在触发元素下方弹出，不与 44px drag 带重叠；`.app-tip` 为 `pointer-events: none` | 无需改动 |

## 四、修法（全局思维，不打补丁）

**不让「no-drag 是否生效」依赖元素在 DOM 里的位置**：`.no-drag` 的语义就是「此元素不参与窗口拖拽」，应作为全局基类规则存在；非 drag 区上的 `no-drag` 是空操作，无副作用。

1. `src/styles/base.css`：把 `.titlebar-skin .no-drag` 规则改为合并选择器 `.no-drag, .titlebar-skin .no-drag { -webkit-app-region: no-drag; }`（保留旧选择器文本兼容既有引用），加 Beta.522 逐段追溯注释。
2. `FloatShell.vue` / `FindBar.vue` 的类名不动（单一来源：豁免只在 `.no-drag` 基类一处，不在各组件重复声明）。
3. 不改浮窗拖拽实现（`startDrag/onDrag/endDrag` 逻辑本身正确，只是事件此前到不了）。

## 五、联动点检查（feature-linkage）

| 产出 | 消费端 | 结论 |
|---|---|---|
| `base.css` 全局 `.no-drag` 规则 | `FloatShell.vue`（运行浮窗 `FloatLog`、MCP 工作浮窗 `McpWorkFloat` 共用根 `float-log no-drag`） | 两浮窗同时修复（同一外壳同一根类） |
| 同上 | `FindBar.vue` `.find-bar no-drag` | 一并恢复浮层自身指针事件 |
| 同上 | `TitleBar.vue` / `BrandMark.vue` / `NavToolbar.vue` / `AboutPage.vue` / `GateTitleBar` / `WindowControls.vue` 的 `no-drag` | 原本就靠该规则；全局化后行为不变（选择器更宽，匹配同一批元素外加根下浮层） |
| `.titlebar-skin` 的 drag 区 | 窗口拖动能力 | 不变：浮窗之外仍可拖主窗；浮窗矩形内部恢复交互 |

## 六、验证点

- 新契约 `electron/verify/beta522-float-drag-region.test.mjs`：静态解析断言 `.no-drag` 规则为全局选择器（不带祖先限定）、声明 `-webkit-app-region: no-drag`；`.titlebar-skin` 仍是 44px drag 区；`FloatShell` 根带 `no-drag` 且是固定定位；`FindBar` 带 `no-drag`；`Mask .mask` 仍自带 no-drag；两个浮窗都走 `FloatShell`；R522 台账并入 LEDGER。
- 全量门禁：`npm test`、归因门禁、`standardize`、`npm run lint`、`npm run build`。
- 实机验证（用户 Windows 环境）：把运行浮窗/MCP 浮窗拖到顶部标题栏范围内，再拖浮窗标题栏应只动浮窗，主窗不动；浮窗内按钮可正常点击。

## 七、限制

- 未实机运行 Electron（按交付流程不擅自启动真机）；`-webkit-app-region` 为 Electron 专有属性，静态契约只能校验规则语义与选择器结构，最终交互由用户实机确认。
- 浮窗出现/消失的 180ms 淡入淡出过渡使用 transform，过渡瞬间 drag 区矩形按布局盒计算，可能有亚像素偏差，结束后即精确。
