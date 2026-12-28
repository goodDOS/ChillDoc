# CloseBook.509 · 接入身份现场日志（抓 AI 工具与模型样本）

> 用户原话：**「未能正确显示接入的ai工具与模型」**（2026-12-14，附截图：左侧「● 上次接入：executor-mcp 0.1.0」、右侧「模型：未声明」）
> 用户决策：**先抓真实请求样本**（不猜字段、不先改显示逻辑）。
> 轮次：Beta.509 · 模型：Tencent Hunyuan Hy（型号 hy4flash-free）

## 0. 一句话

**不改显示逻辑、不猜模型藏在哪个字段。** 先给软件加一个调试模式下的「身份现场日志」：把每条 MCP 请求里所有身份候选字段（全部请求头、`_meta` 全部键、`clientInfo`、`params` 顶层键、解析结果）脱敏后写进运行日志。用户真机复现一次、把日志发回，据此精确定位 executor-mcp 到底把模型塞在哪（或根本没传），下一轮再改解析/显示。

## 1. 概念对齐（联网依据）

| 概念 | 权威定义 | 本轮落点 |
| --- | --- | --- |
| MCP `clientInfo` | MCP 2026-07-28 无状态规范：`params._meta["io.modelcontextprotocol/clientInfo"] = { name, version }`；客户端**应在每个请求**自报；与 `serverInfo` 一样「自报、不验证，只用于显示/日志/调试」。来源：[MCP 规范 changelog](https://modelcontextprotocol.org/specification/latest/changelog)、[MCP 基础协议](https://mcp-docs.cn/specification/latest/basic/index)、[skyao 架构解读](https://skyao.net/learning-ai-agent-protocol/mcp/architecture) | 工具名 `executor-mcp 0.1.0` 来自这里 —— 显示正确 |
| 模型名如何拿到 | **MCP 协议没有任何标准字段传模型**；业界做法是调用方用自定义头（`x-mcp-model`）或 `_meta.model` 显式声明。来源：Beta.454 已对齐（Cloudflare MCP 遥测、X-Honcho-Plugin）；本轮复验仍成立 | 模型「未声明」= 请求里没带模型字段，属**数据缺失**非显示 bug |
| executor-mcp | PyPI `executor-mcp 0.1.0`：管理交互式 CLI 进程的 MCP **server**，stdio 传输。它是桥接层，不一定透传上游 AI 的模型名。来源：[PyPI](https://pypi.org/project/executor-mcp/0.1.0) | 需现场日志确认它实际发出的头/`_meta`，不能凭名字推断 |
| 诊断日志脱敏 | 抓样本时只脱敏敏感值（令牌/密码/操作码），保留字段名与非敏感值 —— 否则看不到「模型藏在哪个键」 | 复用 `err-detail.describeArgs`（Beta.508 单一来源），不新写脱敏 |

## 2. 现状与判断

| 项 | 事实 | 判断 |
| --- | --- | --- |
| 工具名 | 截图「上次接入：executor-mcp 0.1.0」= `clientInfo.name/version` | ✅ 正确，无需改 |
| 模型 | 截图「模型：未声明」= `state.model` 为空 | ⚠️ 请求里**没带**模型字段，或带了但字段名不在已支持的三种里（`x-mcp-model` / `_meta.model` / `_meta['io.modelcontextprotocol/model']`）|
| 已支持的解析 | `mcp-peer.parse()` 只读三种模型来源 | 若 executor-mcp 用别的键（如 `_meta.modelName`、`clientInfo.model`、`params.model`）就会漏 |
| 沙箱复现 | 无真实请求样本，无法判断是「没传」还是「传了没解析」 | **必须先抓真实请求**，否则改解析就是猜 |

**结论**：本轮只做「抓样本」基础设施，不改 `parse()`、不改浮窗/设置页显示。拿到日志后再决定补哪个字段或确认是接入方未声明。

## 3. 设计

### 3.1 单一来源：`electron/services/mcp-peer.js` 新增 `describeIdentity(req, msg)`

纯函数，输入一次 HTTP 请求 + 已解析的 JSON-RPC 消息，输出一段**脱敏可读文本**，覆盖所有身份候选位置：

```
method=tools/call
parsed={"name":"executor-mcp","version":"0.1.0","model":"","via":"clientInfo"}
headers={"host":"127.0.0.1:xxxx","user-agent":"...","authorization":"***","x-mcp-client":"...","x-mcp-model":"...","mcp-protocol-version":"..."}
_meta={"io.modelcontextprotocol/protocolVersion":"...","io.modelcontextprotocol/clientInfo":{...},"model":"..."}
clientInfo={"name":"executor-mcp","version":"0.1.0"}
topParams=["name","arguments","_meta", ...]
```

- 全部请求头：`authorization` / `cookie` / `x-api-key` 等敏感键的值 → `***`（键名保留）；
- `_meta` 全部键（含 `io.modelcontextprotocol/*`）原样列出（值脱敏）—— 这是定位「模型藏在哪个键」的关键；
- `clientInfo`、`params` 顶层键名、当前 `parse()` 结果；
- 复用 `err-detail.describeArgs` 做脱敏与截断（no-duplicate-code：脱敏判据只此一份）；
- 不写盘、不改状态、不引第三方依赖，契约可直接喂样本纯函数测试。

### 3.2 消费端：`electron/api/server.js`

在 `mcpPeer.observe(req, msg)` 之后，**仅调试模式**（`logger.isDebug()`）写一条 `[MCP] 身份现场` INFO 日志（带 `[MCP]` 前缀 → 同时镜像进 `mcp-<date>.log`，便于单独交付）。关闭调试模式时**一行都不写**，日常日志零噪声。

- 用 `getLog().info()`（身份现场是观察数据，不是错误，级别 INFO）；
- 日志只写脱敏后的 `describeIdentity` 文本，不写原始 `arguments`（业务参数可能含文档正文/敏感数据）。

### 3.3 安全边界

- 令牌、Cookie、API Key、`code`/`oldCode`/`qa` 等凭据值一律 `***`；
- 不记录 `params.arguments`（工具业务参数）全文，只记其键名；
- 调试模式关闭时完全不输出，避免把请求头结构暴露给普通用户。

## 4. 联动点（改一处查所有消费端）

| 产出 | 消费端 | 处理 |
| --- | --- | --- |
| `describeIdentity(req,msg)` | server.js（调试写日志） | 接上 |
| `describeArgs` | err-detail.js（既有） | 复用，不复制脱敏逻辑 |
| `round_model[509]` | attribution-ledger.mjs | 登记本轮型号 |
| 契约 | run-tests.mjs | 注册 |

## 5. 门禁

- RED 契约 `beta509-mcp-identity-trace.test.mjs`：先写后实现，覆盖纯函数字段覆盖、脱敏、server 调试写入/关闭不写、不记录 arguments 全文、台账注册；
- 归因门禁、`npm test`、`npm run lint`、`npm run build` 全绿；
- 不打包、不 commit/push、不做真机验证（用户自己复现抓日志）。

## 6. 用户复现步骤（交付后）

1. 设置 → 运行日志 → 打开「调试模式（记录报错堆栈）」；
2. 让 AI 通过 executor-mcp 正常调用一次本软件（读写任意文档即可）；
3. 打开运行日志浮窗 / `mcp-<date>.log`，找到 `[MCP] 身份现场` 开头的行；
4. 把该行整行（已脱敏）发回 —— 据此确定模型字段名，下一轮精确补解析。

## 7. 边界

- 本轮**不保证**修好「模型未声明」显示 —— 那是拿到样本后的下一轮；
- 若日志显示请求里确实没有模型字段，则显示「未声明」是**诚实且正确**的，需要 AI 接入方按 `mcpSelfIntro` 指引声明模型，软件侧无从得知。

<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 规格：接入身份现场日志（先抓样本，不猜不改显示） -->
