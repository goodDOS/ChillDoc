# 规格 · CloseBook.551 · MCP 双时代信封 + 新长任务工具 `export_library` + MCP 面板两栏化（右栏 AI 工具与权限）

> 对应：用户指令「按你方案全量做了，且 mcp 工具页面结构要与站点源工具一样，页面右边列出所有 ai 工具与权限」（2026-12-28）。
> 轮次：Beta.551（台账 `R551`）。追溯模型：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）。
> 关系：本规格**取代** `docs/规格-CloseBook.550-…md` §四「本轮不做 2026-07-28 信封切换」里「不切信封」的结论（用户本轮明确要求做）；**不改** 550 的「不实现 Tasks 扩展、不虚假广告 `io.modelcontextprotocol/tasks`」结论（仍有效）。

## 一、概念对齐（concept-web-align，先联网后落笔）

| 概念 | 权威定义（联网结论） | 本轮落点 |
| --- | --- | --- |
| Dual-era（双时代） | MCP 2026-07-28 版本化页：**Modern** = 每请求带版本/标识/能力元数据（2026-07-28 及更高）；**Legacy** = `initialize` 握手（2025-11-25 及更早）；**Dual-era** = 同一端点同时答复两者 | 同端点 `/mcp` 同时应答 `initialize`（旧代）与带现代标记的请求（现代）；旧代行为**字节级不变** |
| 代际判据（按请求识别） | 现代请求 `params._meta['io.modelcontextprotocol/protocolVersion']` 为现代版本（≥ 2026-07-28）；HTTP 上还必须与 `MCP-Protocol-Version` 头一致。裸 `initialize` / 通知 / 无标记请求 = 旧代 | `mcp.eraOf(req, msg)`：`_meta` 有版本键，**或** 无 `_meta` 版本键但 `MCP-Protocol-Version` 头 ≥ 2026-07-28 → `modern`；否则 `legacy`。只看本请求，零会话状态 |
| 现代请求必填 | 每个 POST 带 `Accept: application/json, text/event-stream`；`MCP-Protocol-Version` 头；`Mcp-Method`（镜像 body method）；`Mcp-Name`（镜像 `params.name`：`tools/call`/`prompts/get`；镜像 `params.uri`：`resources/read`）；`params._meta` 必填 `protocolVersion`、`clientCapabilities`（`clientInfo` 推荐） | 现代请求逐项校验，违规给出规范错误码 + HTTP 状态（下表） |
| 错误分层（校验顺序） | ① body 非 JSON → 400 `-32700`；② 非 JSON-RPC 对象 → 400 `-32600`；③ 版本头缺失或与 `_meta` 不一致 → 400 `-32020 HeaderMismatch`；④ 版本不支持 → 400 `-32022 UnsupportedProtocolVersion`（`data.supported` / `data.requested`）；⑤ `params`/`_meta` 缺必填字段或类型错 → 400 `-32602`；⑥ `Mcp-Method`/`Mcp-Name` 缺失或不一致 → 400 `-32020`；⑦ 未知方法（含 `initialize`）→ 404 `-32601`；⑧ 需要客户端未声明的能力 → 400 `-32021`（本服务不向客户端要任何能力，此码不触发，但常量登记） | `server.js` 的 `modernCheck(req, msg)` 独占这组校验（单一来源）；`dispatch` 只管语义 |
| 成功结果 | 现代结果需 `resultType: 'complete'`；`DiscoverResult` 含 `resultType`、`supportedVersions`、`capabilities`、`ttlMs`/`cacheScope`、`_meta['io.modelcontextprotocol/serverInfo']` | 现代请求的成功 `result` 顶层补 `resultType: 'complete'`；`server/discover` 现代版补 `_meta.serverInfo`（旧代结果不加 `resultType`，保旧契约） |
| 资源不存在 | 2026-07-28：缺失资源的错误码从 MCP 自定义 `-32002` 改为 JSON-RPC 标准 `-32602 Invalid params` | `resources/read` 未知 URI：**旧代仍 `-32002`**（旧客户端按字面匹配），**现代为 `-32602`** |
| 版本协商 | 服务端在 `server/discover.supportedVersions` 报出全部可服务版本；客户端按列表重试 | `SUPPORTED_VERSIONS = ['2025-03-26', '2026-07-28']`（唯一来源，`discover` 与 `-32022.data.supported` 都读它） |
| 兼容性矩阵 | 双时代服务器 × 现代客户端 → 正常运行；× 传统客户端 → 正常运行；传统客户端没有向前兼容机制（见版本化页矩阵） | 旧客户端不经 `Mcp-Method` 等校验；未知方法错误仍 200（不改成 404） |
| Tasks 扩展（`io.modelcontextprotocol/tasks`） | 需客户端声明 `clientCapabilities.extensions` 才可返回任务句柄；服务器不得向未声明扩展的客户端返回 `CreateTaskResult` | **本轮仍不实现、不广告**；`export_library` 仍是「长任务 + SSE `notifications/progress`」的同步结果形态（不返回 `resultType: 'task'`） |
| MCP `notifications/progress` | 带 `progressToken` 的请求，服务端经 `notifications/progress` 推 `progress`/`total`/`message` | 沿用 `mcpStream.emitProgress(token, done, total, msg)`（Beta.548 机制） |

来源：`https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning`（中文镜像 `https://modelcontextprotocol.com.cn/specification/2026-07-28/basic/versioning`）、`…/2026-07-28/basic`（错误码子段 `-32020`–`-32099` 与 `_meta` 键表）、`https://modelcontextprotocol.info/docs/tutorials/migrating-to-2026-07-28`（校验顺序与各错误 HTTP 状态）、`https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/`（`-32002` → `-32602`、`Mcp-Method`/`Mcp-Name`）。

## 二、任务 1：双时代信封（`electron/api/mcp.js` + `electron/api/server.js`）

### 2.1 `mcp.js` 新增（只加不改旧分支）
- 错误码常量：`HEADER_MISMATCH: -32020`、`MISSING_CAPABILITY: -32021`、`UNSUPPORTED_VERSION: -32022`（已有的 `BAD_PARAMS`/`NO_METHOD` 复用）。
- `SUPPORTED_VERSIONS = Object.freeze([PROTOCOL, MODERN_PROTOCOL])`（`discover` 与 `-32022.data.supported` 同一来源）。
- `isModernVersion(v)`：正则 `^\d{4}-\d{2}-\d{2}$` 且字典序 ≥ `MODERN_PROTOCOL`（ISO 日期串可直接比较）。
- `eraOf(req, msg)`：`msg.params._meta['io.modelcontextprotocol/protocolVersion']` 存在 → `'modern'`；否则 `!metaVer` 且请求头 `mcp-protocol-version` 存在且 `>= MODERN_PROTOCOL` → `'modern'`；否则 `'legacy'`。
- `modernCheck(req, msg)`（纯函数，返回 `{ code, message, data? } | null`，**仅供 `server.js` 调用**，`dispatch` 不重复校验）：
  - 版本头 `mcp-protocol-version` 缺失或 ≠ `_meta` 版本 → `-32020`；
  - `!isModernVersion(version)` → `-32022`，`data: { supported: [...SUPPORTED_VERSIONS], requested: version }`；
  - `params` 非对象 / `_meta` 非对象 / 缺 `clientCapabilities`（非对象）或 `clientCapabilities` 不是对象 → `-32602`（`clientInfo` 不强制，规范 SHOULD）；
  - `mcp-method` 缺失或 ≠ body `method` → `-32020`；
  - 镜像名：`tools/call`/`prompts/get` 比 `params.name`，`resources/read` 比 `params.uri`；有则 `mcp-name` 必须存在且相等，否则 `-32020`；
  - 方法白名单 `['server/discover','ping','resources/list','resources/read','prompts/list','prompts/get','tools/list','tools/call']`；不在白名单（含 `initialize`）→ `-32601`（HTTP 404）。
- `dispatch(msg, era = 'legacy')`：第二个参数缺省 `legacy`（既有单测 `dispatch(msg)` 不传 → 旧行为）。仅 `era === 'modern'` 时：
  - 成功结果（`server/discover`/`ping`/列表/`prompts/get`/`tools/list`/`tools/call` 非异常分支）补 `resultType: 'complete'`；
  - `resources/read` 未知 URI → `-32602`（旧代仍 `-32002`）；
  - `server/discover` 结果附 `_meta: { 'io.modelcontextprotocol/serverInfo': serverInfoOf() }`。
- 导出追加：`eraOf`、`modernCheck`、`isModernVersion`、`E`（测试与 server 共用，判据单一来源）。

### 2.2 `server.js` 接入（仅 POST 路径）
- 位置：`readBody` 成功之后、`mcpPeer.observe` 之后、「暂停 503」之前（避免暂停态下的现代请求还被格式校验绕开目标）。只有 `msg` 是 JSON-RPC 对象且 `method` 是非空字符串才走代际识别：
  - `const era = mcp.eraOf(req, msg);`
  - `if (era === 'modern') { const bad = mcp.modernCheck(req, msg); if (bad) return sendJson(res, bad.http, rpcError(msg.id, bad.code, bad.message, bad.data)); }`
  - 校验失败无副作用：不写 `mcpRecent`、不写审计（同 `readBody` 400 的口径）。
  - HTTP 状态：`-32601` → 404；其余现代校验错误 → 400。
- `dispatch(msg, era)`：经 `actorCtx.run` 内调用 `mom.dispatch(msg, era)`。
- 旧请求（`legacy`）：不读任何新头、不改状态码、不改错误码 —— 现有 `mcp-api`/`beta541`/`beta542` 契约全部原样通过。
- 不在现代请求上强查 `Accept`（406）：本项目没有 streamable HTTP 客户端协商需求，用户方案未列；契约不强求。记录为「已知取舍」。

### 2.3 不变式
1. 同一 `msg`、无现代标记时，`dispatch(msg)` 输出与 Beta.550 完全一致（旧契约即证明）。
2. 现代请求任何 `modernCheck` 违规一律先于 `dispatch` 拒绝，且不触碰业务层（不写审计/最近调用）。
3. `-32022.data.supported` 与 `server/discover.supportedVersions` 恒等（同一 `SUPPORTED_VERSIONS`）。

## 三、任务 2：新长任务工具 `export_library`（`electron/api/tools.js`）

- 归属：**只读**（只读库 + 内存构建，不写盘）→ 加入 `READ_ONLY`；不进 ai-write 白名单；`visibleTools` 默认可见；`catalog()` 分组自动为 `read`（不手抄清单）。
- 定义：`name: 'export_library'`，描述 `sys.mcpDescExportLibrary`；`inputSchema.properties`：`batch`（`sys.mcpArgBatch`，复用 check_archive 的键）、`delayMs`（`sys.mcpArgDelayMs`，复用）。
- 实现 `exportLibrary(args, uid, ctx)`（async）：
  - `const token = ctx && ctx.progressToken;`
  - `rows = db.postsWithFields({ limit: 100000 })`；`defs = db.listFieldDefs()`（若 db 未导出则 `[]` 兜底不抛）；
  - 分批 `buildStandardMd([row], defs)` 累进 `files`/`assets`（分批而非一次建全库，便于进度与内存峰值）；
  - 每批 `mcpStream.emitProgress(token, done, total, 'export_library ' + done + '/' + total)`（与 `check_archive` 同形）；`delayMs` 同 clamp（0–200）；空库也推一帧 `1/1`；
  - 返回：`{ format: 'md', count: total, files: [{ name, size }], assets: assets.length, truncated: files.length > fail? }` —— 文件名清单最多 500 条（`truncated: true` 表示还有更多），正文**不**进返回值（只给清单与体积，单篇正文可由 `get_post` 按 id 取）。
  - 不写盘、不调 dialog、不碰网络。
- i18n：`electron/i18n/parts/sys.*.js` 新增 `mcpDescExportLibrary`（12 语 + zh-TW 经 `gen-zhtw` 重算）。

## 四、任务 3：MCP 工具页面结构对齐站点源 + 右栏「AI 工具与权限」

参照：`src/components/tools/SiteSourcePanel.vue` 的 `.ss` 版式（`.ss-main` 双栏 `0.9fr / 1.1fr`、左栏 `.ss-pane.ss-form` 细线分区 `.ss-sec`、右栏 `.ss-pane.ss-preview`、`@media (max-width: 860px)` 纵向堆叠）；`ToolsPage.vue` 中站点源弹窗宽 `1180px`、`.tool-modal-site { height: 88vh }` 且 body `overflow: hidden`。

- 新建 `src/components/tools/McpPanel.vue`：
  - 根 `div.ss` → `div.ss-main` → 左 `section.ss-pane.ss-form`：三个 `.ss-sec` 依次包 `ApiSection`、`AiCodeSection`、`AiPermissionMatrix`（组件只加 `class` 包裹不改组件本体；**仍从「设置 → 工具页」同源挂载**）；
  - 右 `section.ss-pane.ss-preview`（`aria-label = t('settings.aiToolsPanelTitle')`）：头部 `.ss-pv-head` 标题 + 汇总 `aiToolsPanelSummary {total, allow, deny}`；列表 `.ai-tools-list`（`role="list"`）按四组（只读/写入/删除需确认/界面操作）分组显示**全部**工具：
    - 每项：图标（按分组取库内图标：`search`/`edit`/`trash`/`cursor` 之一，一形一义语义为「操作类别」）、`code` 工具名、描述、权限徽标：允许/拒绝（来自 `A.permissionStatus().tools[].allow`）+ 写入/删除且 `confirm=true` 显示「需确认票」徽标；
    - 数据源：`A.apiToolCatalog()`（名称/描述/分组，`tools.catalog()` 单一来源）+ `A.permissionStatus()`（权限结论，`ai-permission.describe(TOOLS)` 单一来源）；两接口未知时回退降级显示 `—`，不伪造放行；
    - 实时联动（Realtime-linkage A 级）：`window.arch.onPermissionChanged` + `bus.on('permission:changed')` 重拉；`onMounted` 拉取；`expose { load, status, dirty, saved }`：`load` 依次重载子面板与右栏；`status` 取 `ApiSection.status`；`dirty = api.dirty || code.dirty`；`saved = !dirty && api.saved`（单一来源，与 ToolsPage 旧聚合口径一致）。
  - 窄窗（≤860px）退化上下堆叠、右栏最小高 320px，与站点源一致。
- `ToolsPage.vue`：
  - MCP 弹窗分支改为 `<McpPanel ref="mcpRef" />`（不再直接挂三个子组件）；
  - `toolDefs` 里 MCP `maxWidth` `'800px'` → `'1180px'`；
  - 样式新增 `.tool-modal-mcp { height: 88vh }` 与 `.tool-modal-mcp .tool-modal-body { overflow: hidden }`，窄窗同 `.tool-modal-site` 高度口径；
  - `activeDirty/activeSaved/onGlobalRefresh` 改读 `mcpRef`（`ToolsPage` 不再 import 三个子组件）。
- `ApiSection.vue` 自带 `<details class="api-catalog">` 工具目录：保持现状（`beta540` 断言 `ApiSection` 唯一 `<details>` 是 `api-catalog`），右栏是「工具 + 权限」视图，左栏折叠目录是「工具说明」视图，两者信息不冲突；不重复拉取（右栏独立调用，互不依赖）。
- 反向锁提醒：`beta352` 禁 `src/**` 原生 `<select>/<option>`；本轮右栏无下拉控件，无需 `Dropdown`。
- i18n `src/i18n/parts/settings.*.js` 新增键（12 语；zh-TW 由 `gen-zhtw` 重算）：`aiToolsPanelTitle`、`aiToolsPanelDesc`、`aiToolsPanelSummary`、`aiToolsAllowed`、`aiToolsDenied`、`aiToolsConfirm`、`aiToolsGroupRead`、`aiToolsGroupWrite`、`aiToolsGroupConfirm`、`aiToolsGroupUi`、`aiToolsEmpty`。

## 五、台账 / 注册 / 门禁
- `scripts/run-tests.mjs` 注册 `electron/verify/beta551-mcp-dual-era-export-tools-panel.test.mjs`（238 → 239）。
- `electron/verify/attribution-ledger.mjs`：`ROUND_MODEL[551]`、`R551`（mcp.js/server.js/tools.js/McpPanel.vue/ToolsPage.vue/run-tests/契约自身/台账自身锚点）、i18n 段（sys 12 语 `mcpDescExportLibrary:`；settings 12 语 `aiToolsPanelTitle:`）并入 `LEDGER`。
- 同步既有计数断言（非测试样板、是业务计数）：`beta453` 35→36、`beta541` 35→36；`beta538` 模板断言改为 `McpPanel` 内含三块（注册关系不变）。

## 六、不变式与范围外
- 不变式：
  1. 旧请求零行为差异（见 §2.3）。
  2. `export_library` 对任何状态不改库：`READ_ONLY.has('export_library')`、`!ALLOWED.includes('export_library')`、`catalog().rows` 中 `group === 'read'`。
  3. 右栏列出的工具集合 ≡ `catalog().rows`（全部 36 个），不靠手抄清单；权限结论 ≡ `permissionStatus().tools`。
  4. 不广告 Tasks：`CAPABILITIES` 无 `extensions` / `tasks`（beta550 静态断言保持通过）。
- 范围外（明确不做）：Tasks 扩展实现与广告、MRTR `input_required`、`subscriptions/listen`、现代请求 `Accept` 406 校验、`initialize` 删除（双时代必须保留）、MCP 工具页左栏目录折叠改动、打包、提交 GitHub、实机验证。
- 回退：`eraOf` 只认请求标记，旧客户端不传标记 ⇒ 整个现代校验路径对其不可达；`export_library` 是新增只读工具；前端两栏是纯布局重组，删除 `McpPanel` 即可回退到旧三块堆叠。

---

*改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新建：双时代信封 + 新长任务工具 export_library + MCP 面板两栏化（右栏 AI 工具与权限）规格*
