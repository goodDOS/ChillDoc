# 规格 · CloseBook.511 · MCP 出参现场抓形态（定位 list_fields 空返回）

> 轮次 Beta.511，型号 hy4flash-free。用户报告：**「list_fields 返回空，但字段实际存在」**（2026-12-14 21:31 对照实验补充）。

## 1. 用户报告与对照实验

| 工具 | 同一客户端、同一时刻的结果 |
| --- | --- |
| `list_tags` | 5 条，正常 |
| `list_regions` | 2 条，正常 |
| `get_stats` | 完整 JSON，fields=4 |
| `list_fields` | **无任何输出**（连 `[]` 都未渲染） |

- 排除了"客户端整体吞掉 MCP 返回"——只有 `list_fields` 独有地空。
- 沙箱复现不出来（调用返回 4 条正常）。
- AI 侧限制：不暴露底层 MCP 原始消息，无法提供 `content[0].text` 原文。
- 用户建议：真机抓包重点检查 `result.content` 与 `result.structuredContent` 的实际形态。

## 2. 静态定位（定位优先于动手）

排查三个列表工具的产出链路，得到**反直觉但关键**的结论：

| 证据 | 文件行 | 含义 |
| --- | --- | --- |
| `list_regions`/`list_tags`/`list_fields` 都返回 `{ count, rows }` | `tools.js` 153–178 | 三工具**完全同构**，服务端无独有分支 |
| 统一包装：`content: [{ type:'text', text: JSON.stringify(data,null,2) }]` | `mcp.js` 187 | 所有工具走同一条 `content[0].text` 路径 |
| Beta.507 已把裸数组改成对象 | `tools.js` 152/166/172 注释 | 改形态后真机依旧 → **"改返回形态"方向已被证伪** |

**结论**：服务端代码层面不可能独有地让 `list_fields` 返回空。按 `debug-fix-method §2`（同一 bug 改过没解决就回根因、禁止小修小补），**不再猜着改形态**，改为抓现场证据。

## 3. 概念对齐（联网）

MCP `CallToolResult`：`content`（必填，人类/LLM 可读文本块）与 `structuredContent`（可选，UI 渲染用 JSON）是两条独立返回路径；为了兼容只读 content 的旧客户端，规范建议**返回结构化内容时同时把 JSON 序列化进 TextContent**（[MCP 2025-06 tools 规范](https://modelcontextprotocol.org/specification/2025-06-18/server/tools)、[工具结果说明](https://mcp.okfn.org/docs/plugins/tool-results/)）。客户端常见做法是只渲染 `content[0].text`（[structuredContent 兼容性讨论](https://www.zyweb.vip/zh-CN/2026/12/01/mcp-tool-structured-content-compatibility)）。因此 must 抓住 `result.content` 与 `result.structuredContent` 两侧真实形态，才能定位差异。

## 4. 本轮交付（不改业务返回形态）

新增**出参现场日志**，与 Beta.509 入参"身份现场"配套：

- `mcp-peer.js` 新增纯函数 `describeResult(result)`：记录 `content.len` / `content[i].type` / `textLen` / `structured` 有无及其键名 / `isError` / `code`。
- **只记形态与长度，绝不记 text 全文**（可能是文档正文/敏感数据），与 Beta.509 不记 `arguments` 值同口径。
- `mcp.js` 成功分支在 return 前、仅调试模式写一条 `[MCP] 出参现场 <name> …`；`[MCP]` 前缀使其镜像进 `mcp-<date>.log`。常态零输出。
- 成功返回结构零改动，`content[0].text` 仍是 `JSON.stringify(data,null,2)`（不回退 Beta.451/507）。

## 5. 真机复现判据（把问题切两半）

真机开启调试模式后复现一次 `list_fields`，在 `mcp-<date>.log` 找 `[MCP] 出参现场 list_fields` 行：

| 现场形态 | 判定 | 下一步 |
| --- | --- | --- |
| `content.len=1 … textLen>0 structured=no` | 服务端正常产出了 JSON 文本 | 空返回断在**桥接层/客户端渲染**——本软件无 bug，需查 executor-mcp 如何转发 `content`/是否只读 `structuredContent` |
| `content.len=0` | 服务端返回了空 content | 断在**服务端**（虽三工具同构，则查该次调用是否走到成功分支） |
| `structured=yes` 且 `content.len=0` | 结果放进了 `structuredContent` | 印证用户推测——客户端只读 content，需按规范补 `content[0].text` 兜底 |

## 6. 验收口径

- 契约 `beta511` 22/0，覆盖正常/空 content/structured/isError/code/正文不落日志/容错/台账注册。
- 全量门禁与归因门禁无回归；零业务返回形态改动。
