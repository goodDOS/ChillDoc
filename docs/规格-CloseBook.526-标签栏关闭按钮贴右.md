# 规格 · CloseBook.526 · 标签栏关闭按钮贴右

> 轮次：Beta.526 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-17

## 1. 用户诉求与现象

用户原话：「标签栏关闭按钮坍塌，没固定在最右边」，附图为仅含「首页」的标签：`✕` 紧贴标题文字之后，标签右侧空出一段空白；而编辑态文档标签（带保存态图标）的 `✕` 位置正常。

## 2. 概念对齐（联网结论）

参考 [MDN · Auto-placement in CSS grid layout](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Auto-placement_in_CSS_grid_layout)：

> 「If you don't give the items placement information, they automatically position themselves on the grid, placing one grid item in each grid cell... in source-code order.」
> 「The first thing grid will do is place any items that have a position... then auto-place items in the spaces.」

据此决策：`.tab` 是三列 grid（标题 `1fr` / 保存态 `auto` / 关闭 `20px`），其中第 2 列的 `.tab-state` 为 `v-if="stateOf(tab)"` 可选元素（Beta.523 起仅编辑态显示）。「首页」等非文档/查看态标签没有该元素，自动放置按源码顺序把 `.tab-title` 放第 1 列、`.tab-close` 补进第 2 列，第 3 列空置，于是关闭按钮向左坍塌。

修法：**显式列定位**——给 `.tab-title` / `.tab-state` / `.tab-close` 分别写 `grid-column: 1 / 2 / 3`。显式定位先于自动放置，关闭按钮的列号与可选图标是否存在彻底解耦；三列轨道本身不变，Beta.384 的「三列压 0」关闭塌缩过渡也无需改动。

## 3. 变更契约

| 文件 | 改动 |
|---|---|
| `src/styles/tabs.css` | `.tab-title` / `.tab-state` / `.tab-close` 分别加 `grid-column: 1 / 2 / 3`，逐段就近留 Beta.526 追溯注释；`.tab` 三列定义、`.tab-leave-to` 塌缩过渡、主题 token 全部不变 |
| `electron/verify/beta526-tab-close-align.test.mjs` | 新契约：显式列断言 + 基于 CSS 解析值的两形态布局模拟（2 子元素首页 / 3 子元素编辑态文档）+ 关闭塌缩兼容 + 台账/文档 |
| `electron/verify/attribution-ledger.mjs` | `ROUND_MODEL[526]` + `R526` 段并入 LEDGER |
| `scripts/run-tests.mjs` | 注册新契约 |

## 4. 联动点检查（feature-linkage / realtime-linkage）

- **产出**：`.tab-title` / `.tab-state` / `.tab-close` 的列归属。
- **消费端**：① 非文档页与查看态（无 `.tab-state`）→ 关闭钮仍在最右；② 编辑态文档页（有 `.tab-state`）→ 图标在标题右、关闭钮仍在最右；③ `tabSaveState(tab)` 判据与 `v-if="stateOf(tab)"` 编辑态门不变，不新增占位 DOM；④ 溢出下拉列表 `.tabbar-list-pick` 为 flex 布局（标题 + 可选图标 + 独立关闭钮），无同类坍塌；⑤ 关闭塌缩动画 `.tab-leave-active` / `.tab-leave-to` 的三列压 0 逻辑不变。
- **举一反三**：全仓排查 `grid-template-columns` 使用点，其余为固定表单/日历/两栏容器或日志三固定字段（`.mcp-line`），均无「可选子元素 + 自动放置」组合，不属于同类缺陷。

## 5. 验收方式

见 `验收清单-CloseBook.526-标签栏关闭按钮贴右.md`。
