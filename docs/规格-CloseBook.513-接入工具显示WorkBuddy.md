# 规格 · CloseBook.513 · 接入工具显示 WorkBuddy（UA 自报工具与桥接层 clientInfo 分栏）

> 清单号 CloseBook.513，轮次 Beta.513，型号 hy4flash-free。用户原话：「工具名显示是对的：截图里的 executor-mcp 0.1.0 来自请求的 clientInfo.name/version。可我用的是workbuddy」；选 **① 显示 WorkBuddy**。
> 按 Superpowers：概念对齐 → 证据 → 规格 → RED 契约 → GREEN → 门禁。

## 概念对齐 / 证据

| 项 | 事实 | 来源 |
| --- | --- | --- |
| 真机身份现场日志 | `parsed={"name":"","version":"","model":"","ua":"WorkBuddy/5.13.1","via":"ua"}`，`headers.user-agent="WorkBuddy/5.13.1"`，`clientInfo={}`，`_meta={}` | 用户真机 `[MCP] 身份现场`（Beta.509） |
| 为什么显示 executor-mcp 0.1.0 | `observe()` 中 `if (info.name)` 为空不覆盖 `state.name`；`program()` 优先 `state.name` → 显示的是上次 initialize 的桥接层 clientInfo | `electron/services/mcp-peer.js` |
| beta454 已锁约束 | UA 不冒充 `name`；后续只带 UA 的请求不覆盖已识别程序名；`program` 仍走 `UA …` 前缀 | `electron/verify/beta454-mcp-peer.test.mjs` 第 75/94/100 行 |

**结论**：不改 `state.name`/`program()`（保住 beta454 全部断言），新增「接入工具 `tool`」与「桥接层 `bridge`」两个**派生**字段，浮窗优先展示 `tool`。

## 设计

- `uaTool(ua)`：UA 首段名/版本解析（与 `uaLabel` 同口径），不硬编码工具清单——UA 首段名即工具名。
- `observe()`：
  - `via==='ua'` 且 `state.name` 非空（存在桥接层）→ `tool = uaTool(info.ua)` 的 `name version`；
  - 同源判定：`uaTool.name === state.name`（clientInfo 与 UA 自报同一工具）→ `tool` 留空，UI 走 `program` 原路，不重复显示「UA WorkBuddy…」；
  - 无桥接层（只有 UA / 同源自报）→ `tool` 留空；
  - 之后请求带 clientInfo（`via≠ua`）→ `tool` 清空，回单层显示。
- `snapshot()` 新增：`tool`（state.tool）、`bridge`（仅 `tool` 非空时 `state.name + ' ' + state.version`，同源自报留空）；`program`/`label`/`displayName` 一字不动。
- 持久化：`persist()`/`ensureLoaded()` 增 `tool`；`bridge` 为 `state.name/version` 派生展示，不另存（避免双源）。
- 浮窗 `McpWorkFloat.vue` `peerText`：`(p.tool || p.program)` 优先 `tool`，空则回退 `program`（桥接层或 UA 兜底原样）。
- 署名/审计：`displayName()` 仍为 `MCP·<program>/<model>`，**不改**（署名口径与展示口径分离，保 beta454；`program` 原语义不动）。

## 不变量

1. beta454：`name` 只来自 clientInfo/header；`program` 在 `name` 存在时等于 `name version`，否则 `UA <uaLabel>`。
2. `tool` 非空 ⇒ 必有桥接层（`state.name` 非空且 `via==='ua'` 且 UA 名 ≠ `state.name`）。
3. `bridge` 非空 ⇔ `tool` 非空且 `state.name` 非空。
4. 浮窗显示顺序：`tool` → `program` → `mcpPeerNone`。

## 改动点

| # | 改动 | 文件 |
| --- | --- | --- |
| 1 | **新增** `uaTool(ua)`；`EMPTY` 增 `tool`；`observe()` 写入 `tool`（同源/无桥接层留空，clientInfo 自报清空）；`persist`/`ensureLoaded` 带 `tool` | `electron/services/mcp-peer.js` |
| 2 | `snapshot()` 输出 `tool`、`bridge`（`bridge` 仅 `tool` 非空时派生） | `electron/services/mcp-peer.js` |
| 3 | 浮窗 `peerText` 优先 `status.peer.tool`，回退 `program` | `src/components/McpWorkFloat.vue` |
| 4 | 台账 `ROUND_MODEL[513]` + `R513`（6 锚点）；契约 `beta513-mcp-tool-from-ua.test.mjs`（19 条）注册 | `electron/verify/attribution-ledger.mjs`、`scripts/run-tests.mjs` |

## 验收

见 `验收清单-CloseBook.513-接入工具显示WorkBuddy.md`。

## 改动追溯

Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 接入工具显示 WorkBuddy：UA 自报工具 `tool` 与桥接层 `bridge` 分栏派生，浮窗优先 `tool`，beta454 约束零破坏。
