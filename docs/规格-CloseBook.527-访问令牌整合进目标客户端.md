# 规格 · CloseBook.527 · MCP 访问令牌整合进目标客户端

> 轮次：Beta.527 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-18

## 1. 用户诉求与判断

用户原话：「把 mcp 的访问令牌整合到目标客户端里，功能上来讲无需单独展示，你想想」。

核对实现：`electron/services/mcp-config.js` 生成的各类客户端配置（`headers.Authorization = "Bearer ${token}"` / `AUTH_HEADER` / `mcp.json` 的 `Authorization = "Bearer ${token}"`）**本身已包含访问令牌**；GUI 客户端的字段明细也已有 `Bearer {{ token }}` 一行。Beta.525 第四段式任务流里再单列「步骤 2 访问令牌」的 `<TokenField>` 明文块，属于同一凭据在主视图重复展示。

## 2. 概念对齐（联网结论）

参考 [Nielsen Norman Group · Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)：

> 「Initially, show users only a few of the most important options. Offer a larger set of specialized options upon request.」
> 「Defer advanced or rarely used features to a secondary screen... place the advanced features button in a clearly visible spot... label the button or link in a way that sets clear expectations for what users will find.」

据此决策：主路径只保留**一个任务「选择目标客户端 → 复制客户端配置」**；令牌的明文字段与「重置令牌」操作归入该步骤的折叠详情（与配置片段、配置文件位置同源），不另设独立步骤或独立明文块。

## 3. 变更契约

| 文件 | 改动 |
|---|---|
| `src/components/settings/ApiSection.vue` | 删除独立「步骤 2 访问令牌」区块及 `TokenField` 引用/导入；步骤 1 编号标唯一；在步骤 1 的 `<details class="api-disclosure">` 折叠详情内增加「重置令牌」次要按钮（`common.refreshToken`）与 `apiTokenTip` 后果说明；`resetToken()` 成功后同步 `genConfig()` 刷新配置片段中的 Bearer；`token` ref 继续由 `cfg.gui` 的 `Bearer {{ token }}` 行消费 |
| `electron/verify/beta527-token-in-client.test.mjs` | 新契约：单步骤主路径、无独立 TokenField、折叠内令牌查看/重置、重置后刷新配置、旧 TokenField 单一来源仍由 SharePanel/OpCodeResetDialog 守住 |
| 旧断言同步 | `beta353` / `beta402` / `beta515` / `beta525` 中锁死「ApiSection 用 TokenField 显示令牌」的断言按 Beta.527 改写并加逐条追溯 |
| `electron/verify/attribution-ledger.mjs`、`scripts/run-tests.mjs` | `ROUND_MODEL[527]` + `R527` 并入 LEDGER，注册新契约 |

**保留的能力（feature-linkage §3）**：
- 令牌生成、校验、按账户隔离（`api-token.js`）全部不变；
- 「重置令牌」仍可调 `A.apiResetToken()`，且重置后重新生成 `cfg`，折叠内的 `Bearer` 与复制配置同步为新令牌；
- 后果提示 `settings.apiTokenTip`（重置后已配置客户端失效、需重新复制配置）保留，紧邻重置按钮；
- `TokenField` 组件仍是 SharePanel / OpCodeResetDialog 的令牌显示单一来源，组件本身不删不改。

## 4. 联动点检查

| 产出 | 消费端 | 一致性 |
|---|---|---|
| `token` ref（`A.apiToken()` / `A.apiResetToken()`） | `cfg.gui` 的 `Bearer {{ token }}`、折叠详情内重置按钮的后果提示 | 重置后调 `genConfig()` 重读 `cfg`（其内 Bearer 由主进程取最新令牌） |
| `cfg`（`A.apiClientConfig()`） | 主 CTA `copyConfig()`、折叠详情 JSON / 字段明细 | 重置令牌后重新生成，避免复制旧令牌 |
| `apiTokenTip` / `common.refreshToken` | 折叠详情 | 文案键复用 12 语既有键，无新增 i18n |

## 5. 验收方式

见 `验收清单-CloseBook.527-访问令牌整合进目标客户端.md`。
