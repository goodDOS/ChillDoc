# 规格 · CloseBook.542 · MCP 附加式适配（server/discover + 缓存提示）与通知通道（SSE）

> 清单号 `CloseBook.542` = 轮次号 `Beta.542` · 程序版本 `0.9.0-Beta.390`（本轮未打包）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户原话：「A、C做了」（承上一轮「哪些可以做」给出的 A 项 1–3 + C 项触发式准备）

## 一、概念对齐（先联网，后落地）

| 概念 | 对齐到的权威语义 | 本轮落点 |
| --- | --- | --- |
| `server/discover` | MCP **2026-07-28** 规范（SEP-2575）：无握手时代的客户端调它拿能力，不再有 `initialize` 握手 | 新增一个分发分支，`initialize` **原样保留**；能力/serverInfo 与 initialize 一致（同一份 `CAPABILITIES` 对象） |
| 列表缓存提示 | 同规范 **SEP-2549**：`tools/list`、`prompts/list`、`resources/list`、`resources/read` 结果带 `ttlMs` / `cacheScope` | 四个结果统一附 `{ ttlMs: 0, cacheScope: 'private' }`；**取 0 与 private 是因为** `tools/list` 随写开关/账户变化、文案随语言变化，声明正缓存会让客户端读到过期清单 |
| `notifications/progress` / `notifications/cancelled` | MCP 2024-11-05 起各版本均有（非 2026-07-28 新增）；streamable HTTP 的 `GET /mcp` 是服务端向客户端推送通知的通道 | 新建 `electron/api/mcp-stream.js` 单一来源；`GET /mcp` 从 405 放开为可选 SSE 通道；`server.stop()` 销毁全部流 |
| 整体切 2026-07-28 / 撤 `initialize` | 不切：13 种客户端配置多数仍走旧握手，且 516 的前提（CJS / Node 20 / 三道门自写 / 零依赖）未变 | **不做**；`MODERN_PROTOCOL='2026-07-28'` 仅作触发标记常量导出 |

来源：https://blog.modelcontextprotocol.io/posts/2026-07-28/ · https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress · https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/cancellation

## 二、A 项（附加式，不破现有客户端）

1. **516 决策留档**：`选型评估-CloseBook.516` §三.3 的触发条件之一是「需要 resources/prompts」，Beta.541 已加；复核 516 所列约束（Electron 30 内置 Node 20.11 主进程 CJS vs SDK v2 ESM-only、三道安全门换 SDK 后仍须自写、运行时依赖仅 `sql.js`/`sanitize-html`、刻意不做版本协商）**一条未变** → 维持自研协议层，仍不引 v2 SDK；进度通知 / 2026-07-28 信封再单独立项（本轮 C 项只建通道，不切协议族）。
2. **`server/discover`**（`electron/api/mcp.js`）：`case 'server/discover'` 返回 `{ protocolVersion, supportedVersions, capabilities, serverInfo }`；`initialize` 分支保留字面能力对象不动（Beta.541 契约按字面断言），`CAPABILITIES` 对象供 discover 引用，两处结果恒等由契约比对。
3. **缓存提示**（`electron/api/mcp-context.js` + `mcp.js`）：`CACHE_HINTS = { ttlMs: 0, cacheScope: 'private' }` 与 `cacheHints()` 单一来源；`tools/list`、`prompts/list`、`resources/list` 展开 `...mcpContext.cacheHints()`，`readResource()` 自带同值（不在协议层二次拼）。

## 三、C 项（通知通道，触发才做的协议侧准备）

4. **`electron/api/mcp-stream.js`**（新建）：`openStream / broadcast / emitProgress / emitCancelled / streamCount / closeAll`。
   - SSE 帧：`event: message\ndata: <JSON-RPC 通知>\n\n`；连上先发 `: connected`。
   - 按 `progressToken` 精确路由（流带 token 时不收其他 token 的进度；不带 token 的流收全部）。
   - 流最长存活 30 分钟（`STREAM_TTL_MS`，定时器 `unref` 不拖住退出）；客户端断开由 `res.on('close')` 回收。
5. **`electron/api/server.js`**：`GET /mcp` → `mcpStream.openStream(res, { progressToken })`（`?progressToken=` 可选）；其它非 POST 方法仍 405（`Allow: GET, POST`）；**三道门（Host / Origin / 令牌）在到达这里前已判定**，SSE 不另开口子；`stop()` 先 `mcpStream.closeAll()`；`status()` 附 `streams` 计数。
6. **历史契约调整**：`electron/verify/mcp-api.test.mjs` 原断言「GET → 405（不提供推送流）」改为「PUT → 405」+「带令牌 GET → 200 且 Content-Type 为 text/event-stream」（Beta.542 追溯注释就近标注）。

## 四、验证点（新契约 `beta542-mcp-discover-cache-sse.test.mjs`）

1. `server/discover` 可分发，能力与 `initialize` 完全一致，`supportedVersions` 含 `2025-03-26`；`MODERN_PROTOCOL=2026-07-28` 导出。
2. 四个结果带 `ttlMs: 0` + `cacheScope: 'private'`（来自 `mcpContext.CACHE_HINTS`）；`tools/list` 仍带 `tools` 与 `instructions`。
3. `mcp-stream` 源含 `notifications/progress`、`notifications/cancelled`、`text/event-stream`；`emitProgress` 帧含 `progressToken/progress/total/message`，不对别 token 的流失配；`emitCancelled` 带 `requestId`。
4. 真起 HTTP：无令牌 GET → 401；带 Origin GET → 403；带令牌 GET → 200 + `text/event-stream` 且能收到进度帧；`server.stop()` 后流数归零。
5. 规格 / 台账 / run-tests 注册存在。

## 五、影响面与回退

- 受影响历史契约：`mcp-api.test.mjs`（GET 期望按新通道更新，见 §二.6）；`beta541`、`beta455`、`model-attribution-gate` 均通过。
- 回退：`server/discover` 与 `cacheHints` 都是加字段/加分发，删掉即回；SSE 通道若不需要，把 `GET /mcp` 改回 405 并删 `mcp-stream.js` 即可（`server.js` 里只有 3 处引用）。
- 未做：整体切 2026-07-28（无握手 / 强制 `Mcp-Method` 头 / 资源错误码 `-32602`）、Tasks 扩展 —— 等「只认新信封的客户端」或「长任务工具上线」触发。

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 新建规格：A 项（516 留档、server/discover、ttlMs/cacheScope）+ C 项（SSE 通知通道、进度/取消、GET 放开） -->
