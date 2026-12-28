# 规格 · CloseBook.512 · 浮窗默认停靠视口钳制（修复「运行浮窗跑出画面外」）

> 清单号 CloseBook.512，轮次 Beta.512，型号 hy4flash-free。用户真机截图：MCP 运行浮窗顶部标题栏被裁、贴画面上缘（截图中显示「上次接入：executor-mcp 0.1.0 模型：未声明」）。
> 按 Superpowers：定位根因 → 规格 → RED 契约 → GREEN → 门禁。

## 现场与根因

| 事实 | 证据 | 含义 |
| --- | --- | --- |
| 浮窗默认停靠用 CSS `right/bottom` 定位，`pos = null` | `FloatShell.vue`：`defaultRight` / `defaultBottom`，未拖过时不写 `pos` | 默认位置是「相对视口右下角偏移」，不是显式坐标 |
| MCP 浮窗默认 `bottom: 340px`、尺寸 440×300 | `McpWorkFloat.vue` 的 `<FloatShell :default-bottom="'340px'" size-key="mcp">`，`FloatShell` 默认 `size = {w:440,h:300}` | 顶边 = `vh - 340 - 300 = vh - 640`；视口高度 < 640px 时顶边为负 → 被上缘裁掉 |
| `onViewportResize` 只在 `pos.x != null`（拖过）时才 `clampPos` | `FloatShell.vue` `onViewportResize()` | **默认停靠态从不被钳制** → 窗口变小/启动时高度不足就冲出去 |
| 运行浮窗默认 `bottom: 20px`，同样走这条未钳制路径 | `FloatLog.vue` | 同类问题一并覆盖 |

**按 `debug-fix-method §1 举一反三`**：不是只修 MCP 浮窗 —— 凡是 `FloatShell` 默认停靠（`pos=null`）的浮窗（MCP 浮窗、运行浮窗）统一在挂载与视口变化时把默认停靠解析为视口内显式坐标。

## 设计（全局模型，不打补丁）

- **单一来源** `src/utils/floatPos.js`：`resolveDockPos({ vw, vh, w, h, right, bottom, edge })` 把「右下停靠 + 尺寸」解析为显式 `{x,y}`，并钳在 `[edge, vw - w - edge]` / `[edge, vh - h - edge]`（`edge = 4px`）。纯函数、可单测、不依赖 DOM。
- `FloatShell`：
  - 挂载时 `loadSize()` 后 `dockToViewport()`；
  - `onViewportResize()`：先 `clampSize()`，再**无条件** `dockToViewport()`（覆盖默认停靠态与已拖动态），最后 `clampPos()`；
  - 不新增位置持久化（按 Beta.505 约定位置不落盘），仍不写 `float-pos:`。
- 语义：默认停靠 = 视口右下角向内偏移 `right/bottom`，视口缩小时保持可见、不被裁。

## 不变量

1. 任何视口下浮窗坐标都满足 `edge ≤ x ≤ vw - w - edge`、`edge ≤ y ≤ vh - h - edge`。
2. 视口高度 < `bottom + h + edge` 时，`y` 被钳到 `edge`（不出现负坐标）。
3. 默认停靠位置由 `resolveDockPos` 一处计算，不在组件里重复手写 clamp。

## 改动点

| # | 改动 | 文件 |
| --- | --- | --- |
| 1 | **新增** `src/utils/floatPos.js`：`parsePx` + `resolveDockPos`（纯函数） | `src/utils/floatPos.js` |
| 2 | `FloatShell.vue` 引入 `resolveDockPos`；新增 `dockToViewport()`；`onMounted` 与 `onViewportResize` 调用 | `src/components/FloatShell.vue` |
| 3 | 台账 `ROUND_MODEL[512]=hy4flash-free` + `R512` 段；契约 `beta512-float-dock-clamp.test.mjs`（25 条）注册 | `electron/verify/attribution-ledger.mjs`、`scripts/run-tests.mjs` |

## 验收

见 `验收清单-CloseBook.512-浮窗跑出画面外.md`。

## 改动追溯

Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 浮窗默认停靠视口钳制：`resolveDockPos` 单一来源把右下停靠解析为视口内显式坐标，`FloatShell` 挂载与视口变化无条件 `dockToViewport`，举一反三覆盖全部默认停靠浮窗。
