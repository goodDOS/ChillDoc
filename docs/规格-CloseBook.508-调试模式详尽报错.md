# CloseBook.508 · 调试模式报错详尽化

> 用户原话：**「开启调试模式后报错应详尽详」**（2026-12-14）
> 轮次：Beta.508 · 模型：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）

## 1. 概念对齐（联网依据）

| 概念 | 业界定义 | 本轮落点 |
| --- | --- | --- |
| 调试模式（debug mode） | 排查用开关：开启后错误输出附加完整堆栈（stack trace）、错误原因链、上下文；关闭时只给简短信息，避免把内部路径/实现细节暴露给普通用户（OWASP Error Handling：内部细节只应在 debug 下出现） | 沿用既有 `debug.captureStack` 开关与 `logger.isDebug()` 唯一判据，不新增第二个开关 |
| 错误原因链（`cause`） | ECMAScript 标准（ES2022）：`new Error(msg, { cause })` 保留原始错误；`AggregateError.errors` 聚合多个失败；逐层展开才能看到根因（MDN：Error cause） | `formatError` 递归展开 `cause` 链与 `errors[]`，带循环保护 |
| 错误上下文（error context） | 错误向上冒泡时逐层补上下文（操作名、参数、耗时、错误码），在边界统一一次性输出，不重复刷屏 | IPC / MCP / HTTP 三个边界各自补上下文（通道/工具/参数摘要/耗时），日志统一由 `logger` 输出 |
| 调用点栈兜底 | 没有 Error 对象时，用 `Error.captureStackTrace` 捕获调用位置，避免只有一句文案、无从定位 | `logger.error(msg)` 在调试模式下无 err 时自动捕获调用点栈 |

## 2. 现状缺口（开着调试模式时仍不「详尽」的地方）

| # | 路径 | 现状 | 缺口 |
| --- | --- | --- | --- |
| 1 | `logger.error(msg, err)` | 仅当调用方传入 `err` 才附 `err.stack` | 大量调用点只传 `msg + e.message` → 连行号都没有；也不输出 `code` / `cause` / 自定义属性 |
| 2 | IPC 边界（`shared.js`） | 调试模式下日志 `IPC ch 失败 (ms): msg` + `err.stack` | 看不出入参是什么；`EXPECTED_ERRORS` 降级 WARN 时完全没有细节 |
| 3 | MCP 工具错误（`mcp.js`） | 详描只放在 `_meta.debug/stack/reason`；`content[0].text` 仍是单句 message | 多数客户端只展示 `content[0].text`，AI 拿不到堆栈/原因链/工具名/参数 |
| 4 | MCP HTTP 异常（`server.js`） | 分发异常一律回 `内部错误`；`readBody` 400 只给 message | 调试模式下客户端仍看不到任何原因 |
| 5 | MCP 失败日志 | 只在 INFO 行尾打 `失败` | 运行日志里查不到工具失败的原因与堆栈 |

## 3. 设计

### 3.1 单一来源：`electron/services/err-detail.js`

- `formatError(err, { context })` → 多行详尽文本：
  - 头行 `Name: message`（非 Error 值降级 `value: ...`）；
  - 常见字段 `code / errno / syscall / path / reason / status`；
  - 其余自有可枚举属性（安全序列化、循环保护、长值截断）；
  - 完整 `stack:`（逐行缩进）；
  - `caused by (n):` 逐层递归（最多 8 层、WeakSet 防环）；
  - `errors[i]:` 展开 `AggregateError`；
  - `context:` 块输出调用方补充的上下文（工具名、参数摘要等）。
- `describeArgs(args)` → 单行脱敏摘要（JSON，≤ 800 字符）：
  - 键名命中 `/pass(word|wd)?|pwd|token|secret|ticket|answer|sec_?qa|op_?code|ai_?code/i` 或精确键 `code / oldCode / newCode / qa`（操作码与安全问答）→ `"***"`；`fieldCode` 等业务参数不误伤；
  - `__opTicket` 等票据一律 `***`；循环引用安全；长字符串 > 200 截断加 `…`。
- 不引第三方依赖，不读文件/不依赖环境，供 logger / IPC / MCP / HTTP 共用（no-duplicate-code）。

### 3.2 各消费端（功能联动点逐一接上）

| 消费端 | 调试模式开启（`logger.isDebug()`） | 调试模式关闭 |
| --- | --- | --- |
| `logger.error(msg, err)` | 输出 `msg + '\n' + formatError(err)`；**无 err 时**追加调用点栈（`Error.captureStackTrace`，排除 logger 自身帧） | 维持现状（只有 msg，不附堆栈） |
| `logger.warn(msg, err)` | 有 err 时附 `formatError(err)` | 只有 msg |
| `ipc/shared.js` | 失败日志首行追加 `· args=<describeArgs(args)>`；`EXPECTED_ERRORS` 降级 WARN 也附 `formatError(err)` | 原样 |
| `api/mcp.js`（tools/call catch） | `content[0].text` = `message + '\n\n[debug]\n' + formatError(err, { context: { tool, args } })`；`_meta` 保留 `debug/stack/reason`，增 `tool/detail` | `text` 仅 message，`_meta` 仅有 `code`（原样） |
| `api/server.js` | 分发异常/兜底 500 响应带 `error.data`（`debug: true`、`detail`）；`readBody` 400 附 detail；工具失败（`isErr`）额外写一条 `[MCP] ... 失败详情` ERROR 日志 | 响应保持 `内部错误` / `internal`；不额外写 ERROR |
| 前端错误捕获（`src/debug.js` / `src/main.js`） | 已始终带 `msg + stack`（Beta.189 起），无需改动 | 同左 |

### 3.3 安全边界

- 脱敏只看键名（`describeArgs` 单一实现），不把密码/操作码/令牌/安全问答写进日志与 MCP 响应；
- 关闭调试模式时行为与 Beta.507 完全一致（不向普通用户/AI 暴露堆栈与内部路径）；
- 调试模式提示文案（`debugStackTip3`）已声明「堆栈可能包含本机路径与用户名」，本轮不放宽该承诺。

## 4. 门禁

- `electron/verify/beta508-debug-verbose-errors.test.mjs`（新增）：
  1. `err-detail` 行为：stack / code / 自定义属性 / cause 链 / 循环 cause / AggregateError / 非 Error 值 / 脱敏摘要；
  2. `logger` 真实实例：debug on 有堆栈+code+cause、无 err 时有调用点栈；debug off 无堆栈；
  3. `mcp.dispatch` 端到端：debug on 时 text 含 `[debug]`、工具名、参数摘要、堆栈；debug off 时不含；`_meta.tool/detail` 存在且 beta450 的 `_meta.debug/_meta.stack` 不被破坏；
  4. 源码级单源断言：`shared.js` / `mcp.js` / `server.js` / `logger.js` 全部 require `err-detail`，不自写第二份堆栈拼接；
  5. 台账 `R508` + `run-tests.mjs` 注册。
- 回归：`npm test`（208/208）、`npm run lint`、`npm run build`、归因门禁 0 失败。

## 5. 边界与不做

- 不改任何 i18n 文案（调试开关文案已覆盖「错误会记录得更详」的语义，且 12 语同步成本与本轮行为改动无关）；
- 不改动关闭调试模式下的任何输出（避免影响既有契约与用户体验）；
- 不做真机验证（按交付规矩，静态门禁 + 行为单测为准）。
