# 规格 · CloseBook.548 · 发展方案第 2 阶段：AI 权限矩阵 + 可验操作报告 + 长任务进度通知

> 清单号 `CloseBook.548` = 轮次号 `Beta.548` · 程序版本 `0.9.0-Beta.391`（本轮不打包，仅代码 + 契约）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 依据 `docs/发展方案-CloseBook.544.md`「四、阶段与任务 · 第 2 阶段（L2 差异化，约 40% 投入）」
> 用户原话：「执行#发展方案-closebook.544.md#的#四、阶段与任务#的第2阶段 @skill#superpowers-engineering-methodology:"Superpowers 工程方法论"」
> 方法：Superpowers —— 先头脑风暴成规格（本文件）→ 契约测试先红后绿 → 函数边界职责单一 → 对照规格两段式评审（规格符合度 / 代码质量）

## 一、概念对齐（先联网，后落地；与第 1 阶段同口径）

| 概念 | 权威语义 | 本轮落点 |
| --- | --- | --- |
| 权限矩阵（AI permission matrix，capability × resource × operation × confirm） | 把「AI 能对哪个对象做什么操作、是否需要人确认」显式建模成可读写的规则表；默认最严（deny by default），矩阵是**判定唯一来源**，调用点不再各写 if 链 | 新增 `electron/services/ai-permission.js`：`settings` 表一条 JSON（`ai.permissionMatrix`），维度 = 分区 × 字段 × 操作（读/写/删）× 是否需确认；`decide(uid, {tool, target, regionId})` 单一判定函数；`ai-write.gate`、`tools.visibleTools`、`tools-write.gateFor` 全调它 —— 三处只消费结果，不再各自判断 |
| 实时联动（Reactivity / UI = f(State)） | 状态变化后消费端同一交互内自动反映，无需刷新/重开页；跨窗口经广播同步 | 矩阵改变 → 主进程立即写 settings（`setSettingSafe`）+ `persistNow`，并广播 `permission:changed`（IPC `permission:status`）；前端 `store.permission` 响应式 + 工具页「AI 工具目录」重算；`tools/list` 每次调用现读矩阵（不缓存） |
| 审计链（audit chain，sha256 前向哈希） | 每条审计记录绑定前一条 `self_hash`，删除/插入/改字段都使后续链断；链校验可定位 `brokenAt` | 复用既有 `audit_log`（不新开表）+ `verifyAuditChain()`；AI 报告按 `action` 前缀「AI 」与 `detail` 中 `source=mcp`/`by=mcp`/`tool=` 过滤，回执字段取 `confirmed:{via,title}`、`tool=…`、`client/model` 印记 |
| MCP 进度通知（notifications/progress + SSE） | MCP streamable HTTP 的 `GET /mcp`（`text/event-stream`）通道推 `notifications/progress`（`progressToken/progress/total/message`），客户端用 `_meta.progressToken` 关联 | 复用 Beta.542 `electron/api/mcp-stream.js`；新增长耗时 MCP 工具 `check_archive`（整库体检），执行中多次 `emitProgress`，桌面端 `McpWorkFloat` 显示进度条 + 完成 toast |

> 参考：https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress ·
> OWASP Top 10 LLM（LLM06 Excessive Agency，权限最小化）· Ndjson MCP streamable HTTP（GET 通道）。

## 二、任务 2.1 AI 权限矩阵（把「可配」做成「一眼可审计」）

### 目标
在现有 `ai-write.js` 两步确认之上，把权限做成**矩阵**：分区 × 字段 × 操作（读/写/删）× 是否需确认票。默认最严（只读可见既有 12 个工具，写入一律需确认票）。

### 数据模型（一条 settings JSON —— 唯一权威）
```json
{
  "version": 1,
  "defaults": { "read": true, "write": false, "delete": false, "confirmWrite": true, "confirmDelete": true },
  "regions": { "<regionId>": { "read": true, "write": false, "delete": false, "confirmWrite": true } },
  "fields":  { "<fieldCode>": { "write": false, "confirmWrite": true } }
}
```
- 缺省值 = `DEFAULT_MATRIX`（默认最严：读开、写关、删关、写/删必确认）。
- `regions` 按分区 id 覆写；`fields` 按字段 code 覆写（为真的字段写权限）。
- 写矩阵规则：`mergeMatrix(partial)` 只合并已知维度并做白名单校验（未知 key 忽略），返回规范化矩阵；`setMatrix(uid, matrix)` 经 `db.setSettingSafe('ai.permissionMatrix', normalized, uid)` + `persistNow()`，并广播变更事件。

### 单一判定实现（禁止两处各判）
- `electron/services/ai-permission.js` 导出：
  - `KEY = 'ai.permissionMatrix'`、`DEFAULT_MATRIX`
  - `getMatrix()`：读 settings JSON → 规范化（读失败/未设 = 默认最严）
  - `setMatrix(uid, matrix)`：规范化 + 落库 + `persistNow`
  - `decide(uid, { tool, meta })` → `{ allow, confirm }`：唯一判定函数。`meta` 由 `TOOL_META[tool]`（`tools.js` 派生自 `READ_ONLY` / `NEEDS_CODE` / 字段参数）给出；`regionId` 从入参取，字段 code 从入参/字段列表取。
  - `describe()`：给 UI 的矩阵只读快照 + 计算后的工具级生效表（供设置页渲染）。
- 判据来源延续已有：`READ_ONLY`（读）、`ai-write.ALLOWED`（写）、`NEEDS_CODE`（删）、`NEEDS_CONFIRM`（写/删是否需确认票）。矩阵只**收窄或放行**：`write=false` 的默认下写工具拒绝（原因 `matrix-denied`），`write=true` 且 `confirmWrite=true` 仍须确认票；`delete=true` + `confirmDelete=true` 仍须确认票。
- 三处消费端统一改调 `ai-permission.decide`（只在服务层实现一次）：
  1. `ai-write.gate(uid, tool, code)` —— 写工具闸门：矩阵先判（`matrix-denied`），再原码/开关判定；
  2. `tools.visibleTools()` —— `tools/list` 可见性：读工具恒可见；写工具须 `matrix.write` **且** 写总开关；`mcpDebug` 全权身份仍可见全量。
  3. `tools-write.gateFor`（已走 `ai-write.gate`）；`mcp.js` 的 `NEEDS_CONFIRM` 前置拦截读 `ai-permission.decide(...).confirm` 决定是否放行「带票路径」。

### IPC / preload / UI / 实时
- `electron/ipc/permission.js`（新）：`permission:status` → `{ matrix, tools: [{name, group, allow, confirm}] }`；`permission:set` `{ matrix }` → 规范化写库 + 返回最新 status + 写审计「AI 权限矩阵变更」；`permission:reset` → 恢复默认 + 审计。
- `electron/preload.js`：`permissionStatus / permissionSet / permissionReset`。
- 新前端组件 `src/components/settings/AiPermissionMatrix.vue`（放「工具 → MCP」面板内 `AiCodeSection` 之下）：一张矩阵表（列：操作/分组、行：分区 × 字段 × 操作、确认列开关）；每行 checkbox 均带 `aria-label`，改动即 `A.permissionSet({matrix})` 并 `toastOk`；
- 实时联动：主进程 `api/server.js` 加 `GET /events`? 不，使用既有窗口广播 `state.win.webContents.send('permission:changed', status)`；前端全局 `bus.on('permission:changed')` 重拉 `permission:status`；`ToolsPage` 的 `AiCodeSection` 重算工具目录徽标 `expose.load()`；任何 `tools/list` 直接现读矩阵（`Cache-Control: ttlMs:0` 已保证不缓存）。

### 验收
- 默认矩阵（最严）：`tools/list` 只返回 12 只读工具；写工具 `gate` 返回 `matrix-denied`。
- 改一条矩阵（如 `regions.R.write=true` + `confirmWrite=false`）→ 不刷新页面，同一 `dispatch` 立刻 `tools/list` 出现写工具、`gate` 放行；改回 `write=false` → 立刻拒绝且 `tools/list` 收回该工具。
- 越权调用被拒（`AI_DENIED` / `matrix-denied`）且写审计（`AI 权限拒绝`），审计里带 `tool=…;reason=…`。

## 三、任务 2.2 AI 行为可验报告

### 目标
新页面/区块「AI 操作报告」：按时间列出 AI 起草 / 写入 / 被拒 / 被用户确认的操作，每条带确认票回执（谁确认、何时、改了哪份文档、diff 摘要）；数据来自 `audit_log` 的 AI 专属 action，**单一来源，不新开表**；可导出 Markdown；审计链损坏时红字告警。

### 数据来源与口径（单一来源）
- 来源 = `db.listAudit` / `audit_log` 全表（按时间倒序、分页），过滤 `action` 命中 `AI ` 前缀（`AI 凭码写入` / `AI 修改文档` / `AI 删除*` / `AI 恢复*` / `AI 合并文档` / `AI 保存*` / `AI 界面操作` / `AI 权限拒绝` / `AI 删除被拦下` / `AI 删除已确认` 等），或 `detail` 含 `source=mcp` / `by=mcp`。
- 每条记录规范化为：`{ id, time, action, tool, entity, entityId, detailRaw, receipt: { via, title } | null, client, model }`；
  - `tool` 从 `detail` 的 `tool=…` 提取；
  - `receipt` 从 `detail` 中 `confirmed: { via, title }` 的 JSON 片段或 `by=user-confirm` 提取；
  - `client`/`model` 从 `detail` 的 `client=…`/`model=…` 提取。
- 链完整性：复用 `db.verifyAuditChain()`；报告页顶部显示链状态条（ok/损坏）——损坏时红字告警 + 显示 `brokenAt/detail`，不遮掩。
- `electron/services/ai-report.js`（新）：`buildReport({ page, pageSize, q })` → `{ rows, total, page, chain, summary: { writes, deletes, confirmations, denials }, generatedAt }`；`exportMarkdown(report)` → Markdown 文本；`matchAiAudit(row)` 单一过滤判据。

### IPC / preload / UI / 导出
- `electron/ipc/ai-report.js`（新）：`aiReport:list`、`aiReport:export`（写临时 Markdown 到 `dialog.saveFile` 由用户选路径，或走既有导出面板模式；返回路径）。
- `preload`：`aiReportList(p)`、`aiReportExport(p)`。
- 新组件 `src/components/settings/AiReportSection.vue`：在设置页 `audit` 栏目顶部或独立的「AI 操作报告」卡片（`AuditSection` 之下），展示链状态、汇总四格（写入/删除/确认/拒绝）、报告表格（时间/AI动作/工具/对象/回执 via/title）、导出 Markdown 按钮、搜索框。
- i18n 新增键（12 语）。

### 验收
- AI 写一次文档 → 报告出现一条含文档标题、字段、回执（via/title）的条目；AI 被拒 → 报告出现拒绝条；
- 篡改审计记录 → 报告与全局告警一致（`chain.ok=false`，红字）；
- 导出 Markdown 可读（标题、汇总、表格）。

## 四、任务 2.3 长任务进度通知（挂到 Beta.542 已建的 SSE 通道）

### 目标
出现「长耗时工具」时用 `mcp-stream` 发 `notifications/progress`；桌面端用既有 toast / 浮窗。只做「通道接通 + 至少一个真实长任务」，不做完整 Tasks 扩展。

### 设计
- 新增长耗时 MCP 工具 `check_archive`（整库体检，只读）：遍历全库文档统计数量/字段完整度/标签/图片内嵌体积/审计链状态，分批执行，执行中每批 `mcpStream.emitProgress(token, done, total, msg)`；
  - `progressToken` 从 `msg.params._meta.progressToken` 取（`mcp.dispatch` 把 `_meta.progressToken` 传进工具运行上下文——为了不破历史签名，在 `server.js` 调用 `dispatch` 前把 progressToken 注入 `ctx`？具体见实现：`mcp.js` 在 `tools/call` 分支把 `_meta.progressToken` 作为第 3 参数传给 `tool.run(args, uid, { progressToken })`，旧工具 2 参调用不受影响）。
  - 工具返回 `{ scanned, total, issues: [...], chain }`。
- `electron/ipc/api.js` 暴露 `api:emitProgress`? 不：桌面端由 `mcp-stream` 广播；`McpWorkFloat` 现有 `MCP_STATUS` 事件外，新增 `MCP_PROGRESS` 事件（主进程广播，或前端经 `api:recentCalls`/SSE 读）。为最小改动：`mcp-stream.emitProgress` 同时把最近进度写入内存环形（`mcpStream.recentProgress()`），`api:recentCalls` 不变，新增 `api:progress` IPC 返回最近一条进度；`McpWorkFloat` 在 1.5s 兜底轮询里顺带读 `apiProgress()` 显示进度条（合规：SSE 即时给 MCP 客户端，桌面端 1.5s 轮询是既有合规例外的延伸——也可走事件，实施时以事件广播为主 + 轮询兜底）。
- 审计：`check_archive` 调用落 `AI 界面操作`? 不落，只读工具已在 `server.js` 记 `MCP 调用` 审计；进度通知不写审计（非写操作）。

### 验收
- 对 `check_archive` 带 `_meta.progressToken` 调用 → `GET /mcp?progressToken=…` 的 SSE 流收到多条 `notifications/progress` 帧（含 progress/total/message，progressive 递增，最终 progress=total）；
- 无 progressToken 调用 → 不炸、不推帧、仍返回结果；
- 历史契约（`mcp-api`、`beta542`、`beta455`、`beta523`、`beta541`）保持全绿；`server/discover` 契约不变。

## 五、测试与台账（Superpowers TDD 顺序）

1. 先写 `electron/verify/beta548-ai-permission-matrix-report-progress.test.mjs`（红）。
2. 实现 `ai-permission.js` / `ai-report.js` / `check_archive` / IPC / preload / UI / i18n。
3. 测试转绿；注册 `scripts/run-tests.mjs`（235 → 236）；台账 `attribution-ledger.mjs`（`ROUND_MODEL[548]`、`R548`、i18n 派生段）。
4. `npm run lint`、`node scripts/run-tests.mjs`、`npm run build` 全绿。
5. 两段式评审：①规格符合度（对照本文件逐条）②代码质量（DRY/YAGNI/单一来源/命名/复杂度）；Critical 阻断项即修并复跑。
6. 不打包（等用户指令）、不提交 GitHub。

## 六、不做

- 不做 Tasks 扩展、不切 MCP 2026-07-28 信封（`MODERN_PROTOCOL` 仅常量）。
- 不新开权限表（矩阵存 settings JSON）、不引入新运行时依赖。
- 不改变默认三闸（AI 码 / 写总开关 / 确认票）的既有行为，矩阵只在其上做收窄/放行。
- 不做独立的 AI 报告详情路由（放审计设置区内 + 导出 Markdown）。

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建规格：发展方案 CloseBook.544 第 2 阶段三项（2.1 AI 权限矩阵 / 2.2 AI 行为可验报告 / 2.3 长任务进度通知），含 Superpowers 先规格再 TDD 顺序 -->
