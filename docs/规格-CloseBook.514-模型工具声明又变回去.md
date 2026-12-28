# 规格 · CloseBook.514 · 修复「模型工具声明又变回去」

> 清单号 CloseBook.514，轮次 Beta.514，型号 hy4flash-free。用户反馈：「模型工具声明又变回去了」+ 截图「上次接入：executor-mcp 0.1.0　模型：未声明」。

## 证据（不是猜测）

1. **产物时序**：`release/ChillDoc-win-unpacked-0.9.0-Beta.386.zip` mtime 21:19；Beta.513 代码修改于 22:2x 之后（`dist/index.html` 22:27）。解析 386 asar：`mcp-peer.js` 无 `tool: state.tool` / `uaTool`；`dist/index.html` 的 peerText 仍是 `{name:F.program}` → **用户装的 386 里没有 513 代码**。
2. **513 设计缺陷**：tool 只在「已有桥接层 state.name」时记录；重启后先到的 `tools/list`（only-UA）→ state.name 为空 → tool='' → UI 退回 `program`（旧 executor-mcp）。

## 设计（不变量）

- `UA_NOISE`：底层库/运行时 UA 名单（data-driven 常量）→ 不作 tool。
- `toolLabel(ua, name)` 单一派生：`ua首段名 && !UA_NOISE && ua首段名 ≠ name` → `"<name> <version>"`，否则空。
- `tool`：observe 时 `via=ua ? toolLabel(info.ua, state.name) : ''`（**不再要求 state.name 非空**）；读取 386 旧数据（`j.tool` 非字符串）时回退 `toolLabel(j.ua, j.name)`，保证首启不先显示桥接层旧名；`j.tool` 为字符串时不反推。
- `declared`：`via≠ua`（clientInfo/header 明确自报）且 name 或 model 非空 → true，持久化；快照输出。
- 浮窗：`modelDeclared = peer.declared && peer.model`；未 declared → 「未声明」+ `dim`；已 declared 且有 model → 高亮 `ok`。
- `peerText`：`p.tool || p.program`（513 规则保留）。
- 署名口径 `displayName()`/`program()` 不动（beta454 锁死）。

## 验收

见 `验收清单-CloseBook.514-模型工具声明又变回去.md`。

## 改动追溯

Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 修复「模型工具声明又变回去」：UA_NOISE + declared + tool 不再依赖桥接层，并在验收清单记录 386 打包时序证据。
