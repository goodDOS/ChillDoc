# 规格 · CloseBook.524 · MCP 开关改为退出程序即关闭，不存开关

> 用户原话（2026-12-17）：「mcp改为退出程序即关闭，不存开关」

## 一、概念与模型

MCP 本地接口的 `enabled` 由「账户旁路文件持久化」改为**会话级内存态（session-only / in-memory state）**：

| 状态 | 存储 | 生命周期 |
|---|---|---|
| `enabled`（接口总开关） | 进程内存变量 `sessionEnabled`（默认 `false`） | 随进程退出归零；不读盘、不写盘；重启/重装必为关 |
| `port`（监听端口） | 账户旁路文件 `mcp-config.json` | 持久化（配置偏好；顺延端口也会落盘，避免客户端配置失联） |
| `token`（Bearer 令牌） | 账户旁路文件 `mcp-token.json` | 持久化（客户端 mcp.json 无需每次重配） |
| `api.allowAiCode`（AI 凭码写入总闸） | 业务库 `settings` | 不变（与 MCP 接口开关是两枚不同的锁） |

会话级语义：程序运行时用户可手动开/关；关闭程序或重启后必须重新在工具页 MCP 面板手动开启。

## 二、改动点

| 文件 | 改动 |
|---|---|
| `electron/api/server.js` | 新增 `let sessionEnabled = false;`；`getConfig().enabled` 读内存态（不再读旧文件的 `j.enabled`）；`setConfig()` 仅把 `{ port }` 落盘、`enabled` 只写内存变量；顶部存储说明更新 |
| `electron/keystore.js` | 删除登录后 `setImmediate` 读 `getConfig().enabled` 自动 `apiServer.start()` + `handoff('mcp')` 的恢复链路 |
| `electron/main.js` | `before-quit` 从 `apiServer.stop()` 改为 `apiServer.setEnabled(false)`，显式清内存态并停服、立刻还回端口 |
| `electron/ipc/api.js` | 删除 `registerApi()` 中启动自启 `handoff('mcp', 'mcp-autostart')` 的死代码；手动开关仍由 `api:setEnabled` 交接编辑权 |
| `electron/verify/beta524-mcp-switch-session-only.test.mjs` | 新契约（静态 + 行为级：开→关→模拟重启仍关） |
| `electron/verify/beta495-mcp-state-account.test.mjs`、`mcp-api.test.mjs`、`beta523-*.test.mjs` | 同步旧断言并加 Beta.524 追溯；台账 R495 中已删除代码的失效锚点同步移除（新锚点在 R524） |

**未改**：`ApiSection.vue`（状态仍读 `server.status()` 的 `enabled`/`running`，与实质服务同源）、12 语 i18n、`api.allowAiCode`（AI 写入总闸）、令牌与端口持久化。

## 三、联动点检查（feature-linkage）

| 产出 | 消费端 | 结论 |
|---|---|---|
| `sessionEnabled` 内存态 | `getConfig()` → `status()` → `api:status` → ApiSection 开关 | 显示与实质同源，不出现「显示关但服务在跑」 |
| `setEnabled(false)` | `before-quit` | 退出即关闭、清内存态、端口释放 |
| 删除登录自启 | `keystore.js` | 启动后服务必为关；用户手动开启 |
| `mcp-config.json` 仅写 `port` | `setPort()` / 顺延端口 `start()` | 端口持久化不受影响；旧文件若残留 `enabled` 不再读取 |
| `mcp-token.json` 不变 | `api-token.js` / 客户端配置生成 | 令牌仍有效，手动开开关即可恢复连接 |

## 四、验证点

1. 静态：`sessionEnabled` 默认 false；`getConfig().enabled` 读内存；`setConfig` 只写 `{ port }`；无登录自启；退出调 `setEnabled(false)`。
2. 行为级（新契约）：初始关 → `setEnabled(true)` 开且 running → `setEnabled(false)` 关且停 → 清 require cache 模拟重启仍为关。
3. 全量门禁：`npm test`、归因门禁、`standardize`、lint、build。

## 五、已知限制

- 每次重启/重装程序后需手动开启 MCP 接口；令牌与端口保留，打开后客户端无需重新配置。
- `getConfig()` 不再读取旧 `mcp-config.json` 里的 `enabled`，旧文件残留字段不影响行为（不写迁移兼容层）。
- 未实机验证、未打包（版本仍 `0.9.0-Beta.387`，说「打包」才走 388）、未 commit/push。
