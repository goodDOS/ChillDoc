# 规格 · CloseBook.549 · 桌面浮窗消费长任务进度（MCP `check_archive` 进度接入 `McpWorkFloat`）

> 清单号 `CloseBook.549` = 轮次号 `Beta.549` · 程序版本 `0.9.0-Beta.391`（本轮不打包，仅代码 + 契约 + 文档）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）
> 用户原话：「check_archive 的桌面浮窗消费未做（仅 MCP SSE 通道）什么意思，没做近mcp运行浮窗吗？那就做」
> 方法（Superpowers）：先规格（本文件）→ 契约先红 → 最小实现 → 两段式评审（规格符合度 / 代码质量）

## 一、背景与问题

CloseBook.548 的第 2 阶段任务 2.3 让 `check_archive` 长任务经 `mcp-stream.emitProgress` 推 `notifications/progress`，但只推了 **MCP SSE 流**（`GET /mcp` → `text/event-stream`），
桌面端渲染层的 `src/components/McpWorkFloat.vue`（MCP 运行浮窗）**拿不到 SSE**，因此桌面用户点长任务时看不到任何进度。本轮把桌面浮窗接上。

## 二、概念对齐（先联网，后落地）

| 概念 | 权威语义 | 本轮落点 |
| --- | --- | --- |
| MCP `notifications/progress` | `GET /mcp` 的 SSE 通道推 `{progressToken, progress, total?, message?}`，客户端以 `_meta.progressToken` 关联 | 协议帧**不变**；`emitProgress` 仍是唯一产出点 |
| 同源双消费（single source, two consumers） | 同一份进度产出同时送到两个消费端，互不各自计算，避免漂移 | `emitProgress` 原来只 `broadcast`（SSE，外部客户端）；现追加 `broadcastToWin('mcp:progress', …)`（IPC，桌面渲染层）。**一次 emit 两处同时收** |
| 进度终态（terminal state） | 进度不能只增不收；必须有 `done` / `error` 终态把进度条收束 | `mcp-stream.emitProgressEnd(phase, tool)` 发收尾帧；`mcp.js` 在 `tools/call` 成功/失败时各调一次 |
| 实时联动（Reactivity / UI = f(State)） | 状态一变消费端同帧反映，无需手刷 | 渲染层经 `onMcpProgress(cb)` 订阅 IPC 事件（推送模型，无轮询） |

> 参考：https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress
> · Electron IPC `webContents.send` / `ipcRenderer.on`（事件推送）· 项目 `realtime-linkage` 规矩（A 级事件驱动）。

## 三、设计

### 3.1 主进程：`electron/api/mcp-stream.js`（单一产出点）
- 新增 `activeProgressToken`：最近一次调用过 `emitProgress` 的 token（`closeAll()` 清空，防重启后 `done` 帧串到旧任务）。
- 新增 `broadcastToWin(channel, payload)`：**懒** `require(path.join(__dirname,'..','state.js'))`（不依赖 cwd / 测试 mock），`state.win` 存在且未销毁才 `webContents.send`；无窗口/测试环境静默（不抛错、不影响 MCP 客户端）。
- `emitProgress(progressToken, progress, total, message)`：除原 `broadcast(...)`，追加 `broadcastToWin('mcp:progress', { progressToken, progress, total, message })`。
- 新增 `activeToken()`、`emitProgressEnd(phase, tool)`：`phase` 归一为 `'done' | 'error'`，`tool` 可选；`activeProgressToken` 为空时不发。
- 导出增加 `activeToken, emitProgressEnd`。

### 3.2 主进程：`electron/api/mcp.js`
- 头部 `const mcpStream = require('./mcp-stream');`。
- `tools/call`：`await tool.run(...)` 成功且带了 `progressToken` → `mcpStream.emitProgressEnd('done', name)`；`catch` 分支带了 `progressToken` → `mcpStream.emitProgressEnd('error', name)`。

### 3.3 预加载：`electron/preload.js`
- 暴露 `onMcpProgress(cb)`：`ipcRenderer.on('mcp:progress', fn)`，返回退订函数 `() => ipcRenderer.removeListener(...)`（同 `onPermissionChanged` 形）。

### 3.4 渲染层：`src/components/McpWorkFloat.vue`
- 模板 `#body` 顶部（`.mcp-log-wrap` 之前）新增 `.mcp-task` 进度区：`v-if="task"`、`role="progressbar"`、`:aria-label` / `:aria-valuemin="0"` / `:aria-valuemax="task.total || 100"` / `:aria-valuenow="task.done || 0"`；
  进度条复用全站 `.pbar` + `.pg-fill`（`height:6px`、`background: var(--c-blue)`；`[data-theme='wire']` 走 `--fill-line`）。
- 状态 `task: { phase:'running'|'done'|'error', tool, done, total, percent, message }`。
- `taskLabel` computed：running 且 `tool==='check_archive'` → `tools.mcpTaskChecking`（`整库体检中：{done}/{total}`）；其它 → `message || tools.mcpTaskProgress`；done/error → `tools.mcpTaskDone` / `tools.mcpTaskFailed`。
- `onProgress(d)`：`phase==='done'|'error'` → 置终态 + 往 `lines` 推一条日志 + `toastInfo` / `toastErr` + `scheduleTaskHide()`（8s 自动收起）；否则计算 `percent = round(done/total*100)` 并清掉隐藏定时器。
- `onMounted` 订阅 `A.onMcpProgress(onProgress)`（`unsubProgress`）；`onBeforeUnmount` 退订并 `clearTimeout(taskHideTimer)`。

### 3.5 i18n（12 语 · `tools` 域 7 键）
`mcpTaskProgress`、`mcpTaskChecking`、`mcpTaskDone`、`mcpTaskFailed`、`mcpTaskDoneToast`、`mcpTaskDoneLog`、`mcpTaskFailedLog`；
简体为权威源，繁体由 `node scripts/gen-zhtw.mjs --write` 重算（不手写意译）。

## 四、功能联动点（feature-linkage）

| 产出源 | 消费端 | 本轮动作 |
| --- | --- | --- |
| `mcp-stream.emitProgress` 进度 | ① SSE（外部 MCP 客户端）② IPC `mcp:progress` → `McpWorkFloat` | 补齐 ②（本轮核心），①不动 |
| `mcp-stream.emitProgressEnd` 终态 | `McpWorkFloat.onProgress`（done/error 分支） | 新增终态 → 进度条收束 + toast |
| `preload.onMcpProgress` | `McpWorkFloat` 挂载订阅 / 卸载退订 | 新增订阅句柄，防悬挂监听 |
| `tools.mcpTask*` 7 键 | `McpWorkFloat` `t(...)` 调用点 | 12 语齐备，繁体由脚本转 |

## 五、不变式（契约 `beta549-mcp-float-progress.test.mjs` 守）

1. `emitProgress` 真实调用 → 注入的假 `state.win` 收到 `mcp:progress` 帧（progressToken/progress/total/message 带齐），且 SSE `broadcast` 返回值不受影响（无订阅者时为 0）。
2. `emitProgressEnd('done'|'error', tool)` 发终态帧；`closeAll()` 清空令牌后不再发（防重启串任务）。
3. `mcp.js` 成功/失败分支各调 `emitProgressEnd`（带工具名）。
4. `preload.onMcpProgress` 订阅并返回退订。
5. `McpWorkFloat.vue` 有 `role="progressbar"` + aria 值 + `.pbar`/`.pg-fill` + `onMcpProgress(onProgress)` + 退订 + done/error 分支 + toast + 定时收起/清理。
6. `tools` 域 12 语都含 7 键；简繁键值正确。
7. 台账 `ROUND_MODEL[549]`、`R549`、`R549ToolsI18n` 挂入 `LEDGER`；`run-tests.mjs` 注册；规格与验收清单存在。

## 六、范围外

- 不改协议帧、不改 SSE 行为、不动现有 `check_archive` 逻辑；不新增运行依赖。
- 本轮**不打包、不提交 GitHub、不做实机验证**（按项目规矩）。
