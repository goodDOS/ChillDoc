# 规格 · CloseBook.523 · MCP/AI 码逻辑修正 + 模型识别 + 作者名 + 标签保存态图标化

> 用户原话（2026-12-17）：「取消风险确认，且每次重装新版本 mcp 按钮是关的，但实质是开启的，而且重装后 ai 码会被重置，取消撤销 ai 码，不然改码还要验证干嘛？逻辑问题很大！ 依旧无法识别接入模型。 ai 创建的文档作者名没对齐实际创建者。 标签栏的标签保存态改为纯图标，且排在标题右边，文档预览态不应显示，只有编辑态显示。」

本轮六项改动，逐项列出根因、修法与联动点。

---

## 一、取消 AI 码「风险确认」勾选与「撤销 AI 专用码」按钮

**需求**：去掉风险确认（不解勾不能开开关的拦路），去掉撤销按钮（已有重置验身份，撤销属多余路径）。

- `AiCodeSection.vue`：
  - 删除 `.ai-ack` 风险确认勾选行及 `acked` 状态；开关禁用条件从 `busy || (!st.allowed && (!st.has || !acked))` 改为 `busy || (!st.allowed && !st.has)`（没码不能开，有码直接开）。
  - 删除「撤销 AI 专用码」按钮、`revoke()`、`A.aiCodeRevoke()` 调用；风险说明列表保留但改为纯提示（`.warn-box role=note`，不再拦路）。
- `electron/preload.js` / `electron/ipc/aicode.js`：保留 `aicode:revoke` 通道（契约/兼容不删）但界面不再暴露；`aiCodeRevoke` 保留为内部接口。
- **不改**：`aicode:setEnabled` 仍要求 `hasAiCode` 才能开（防「开了却无码」）。
- 旧契约影响：`beta487` 断言 `ai-ack` 与 `acked` 存在 → 同步改断言并加 Beta.523 追溯。

## 二、重装新版本后「MCP 开关显示关、实质开」

**现象**：重装/升级后打开工具页，MCP 开关视觉是关的（或状态徽标显示停止），但服务实际在跑、AI 能调用。

**根因（代码核查）**：
1. `electron/db/accounts.js` 的 `writeCode()` / `clearCode()` 改索引库（`accounts.idx.db`，sql.js 纯内存）**后没有调用 `persistIdx()`** —— AI 码/操作码写进去只在内存，退出即丢（这是「重装后 AI 码被重置」的直接根因，见第三节）。
2. `electron/main.js` 的 `before-quit` 只调用了 `db.persistNow()`（业务库 `archive.db`），**没有落索引库**（`keystore.persistIndex()`）—— 退出时索引库里的一切改动丢失。
3. 登录自动恢复 MCP 在 `keystore.js` 里用 `setImmediate` 启动服务并 `handoff('mcp')`，但渲染层的 `ApiSection.vue` 挂载时 `A.apiStatus()` 读的是 `server.status()` 的 `enabled/running`；若服务已启动而配置的 `mcp-config.json` 写入时序/账户目录派生失败（`configFile()` 返回 null → `getConfig()` 回退 `enabled:false`），开关与实质会分叉。**且 `api.allowAiCode` 开关存在业务库 settings，属于另一枚锁，界面两处开关（MCP 服务开关 vs AI 码开关）状态来源不同**——用户说的「mcp 按钮」对应 `ApiSection` 的 `apiEnable` 开关，其状态来自 `server.status()`。

**修法（同源根因一次修）**：
- `writeCode()` / `clearCode()` 末尾调用 `persistIdx()`（存量索引库有 idxPath 才写，纯 Node 测试 no-op 安全）。
- `main.js` `before-quit` 补 `keystore.persistIndex()`（try/catch 包裹）。
- `ApiSection.vue`：`load()` 改为并行取 `apiStatus` 与写通道状态，保证 `st.enabled/running` 与服务实际状态同源；若 `apiStatus` 报失败保留上次值不显示假关。
- 增加 `api:status` 一致性兜底：`server.status()` 的 `enabled` 由 `getConfig()`（账户旁路文件）派生；若 `configFile()` 为 null（未登录），返回 `enabled:false` 并在 `ApiSection` 提示未登录——但登录态下 `accountFilePath` 必非空（已核查 `account-files.js:39`）。

**结论**：重装后「开关关但实质开」的根因链 = 退出未落索引库 → `mcp-config.json` 与索引库旧状态不一致（`enabled` 在 mcp-config，`allowAiCode` 在业务库，AI 码在索引库三处不同步；退出只落了业务库，索引库丢 AI 码，mcp-config.json 写入却靠 `writeJson` 立即落盘，形成「文件说开、界面读旧」）。修法是：**三处存储各自在修改后立即落盘 + 退出统一 flush（业务库 + 索引库）**。

## 三、重装后 AI 码被重置

**根因**：`accounts.js` 的 `writeCode()` 写 `ai_code` 列后没有 `persistIdx()`（见上）；退出时 `before-quit` 未落索引库。故设置 AI 码后若没有触发过别的 `persistIdx()`（如登录/改密/meta 写入），重启/重装后索引库还是旧版本 → 码消失。

**修法**：
- `writeCode()` 与 `clearCode()` 末尾 `persistIdx();`（单点，覆盖 AI 码、人工操作码、重置、清除所有写码路径）。
- `main.js` `before-quit` 增 `keystore.persistIndex()`。
- 契约断言：`writeCode` 函数体内含 `persistIdx()`；`before-quit` 含 `persistIndex()`。

## 四、依旧无法识别接入模型

**现象**：WorkBuddy 接入时 `parse()` 得到 `model=''`，浮窗显示「模型：未声明」。截图日志里请求头/params 有 `modelId":"hy4flashdev-exp1"`（traceparent/baggage 里 `modelId`），但现有 `parse()` 只认 `x-mcp-model` 头、`_meta['io.modelcontextprotocol/model']`、`meta.model`。

**概念对齐（MCP 协议）**：MCP 协议本身不传模型；客户端若声明，用的是自定义 HTTP 头或 `_meta` 字段。WorkBuddy 实际把模型 ID 放在 OTel `baggage`/`traceparent` 的 `modelId` 项里（截图可见 `baggage: buddyId=…, modelId=hy4flashdev-exp1, …`），此前 `parse()` 未解析 → 永远「未声明」。

**修法（不猜、可溯源）**：
- `mcp-peer.js` 的 `parse()` 增第 4 个来源：`traceparent`/`baggage` 头里的 `modelId=...`（W3C Baggage 标准 `key=value` 对，官方规范可查）；优先级：`x-mcp-model` > `_meta.model` > `io.modelcontextprotocol/model` > `baggage.modelId` > 空。
- 在 `parse()` 返回 `model` 时原样记录候选来源（不改 `via` 语义，不破坏 beta454 断言 `model===''` 在无声明时成立——因为无这些头时仍返回空）。
- 浮窗/设置页显示不变（`model` 非空即显示）。
- beta454/beta509 断言核查：`a.model === ''` 的样例请求头里没有 `baggage`，仍为空 ✓；`parse 模型来源未被改动（仍三种）` 断言需同步放宽（加 Beta.523 追溯注释：新增 baggage 来源）。

## 五、AI 创建的文档作者名没对齐实际创建者

**现象**：截图里 AI 创建的文档作者显示「MCP-executor-mcp 0.1.0」——这是桥接层的 `clientInfo.name`，不是用户实际用的接入工具 WorkBuddy。

**根因**：`mcp-peer.js` `displayName()` 用 `program()` = `state.name + state.version`；而 `observe()` 在 `via=ua`（WorkBuddy 真实 UA）时只写 `state.tool`，不改 `state.name`（beta454 锁定 `state.name` 语义以防旧断言破），导致 `displayName()` 仍取桥接层 `executor-mcp 0.1.0`。

**修法**：
- `displayName()` 中程序名优先取 `state.tool`（真实接入工具，如 `WorkBuddy 5.13.1`），空则回落 `program()`；模型取 `state.model`。
- 这样 `author_name` 变为 `MCP·WorkBuddy 5.13.1`（或带 `/model`）。
- beta454 断言 `mcpPeer.displayName() === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5'` 样例里 `tool` 为空（via=clientInfo）→ 回落 `program()` 不变 ✓；
  `mcpPeer.displayName() === 'MCP·Cursor 1.0'` 同理 ✓；
  `mcpPeer.displayName() === 'MCP·unknown'` ✓；
  新增行为：via=ua 且 UA=WorkBuddy 时 `displayName()` → `MCP·WorkBuddy ...`（写新断言）。

## 六、标签栏保存态改纯图标、排在标题右边、仅编辑态显示

**需求**：把 Beta.520 的「未保存/已保存」文字徽标改为**纯图标**，位置放到**标题右边**（原在标题左边首列），且**文档预览态（查看态 `!editing`）不显示，只有编辑态（`editing=true`）显示**。

**修法**：
1. `dirty.js` `tabSaveState(tab)`：加编辑态判据 —— `tab.editing` 为真才参与。`tab.editing` 由 `PostView` 在 `editing.value` 变化时同步写入（`patchTabParams` 或新 `setTabEditing`）。
   - 保存态判据保持「dirty→unsaved / saved→saved / 否则 ''」。
   - 非编辑态返回 `''`（查看态不显示）。
2. `tabs.js`：`createTab` 增 `editing: false`；`applyTabEntry` 重置 `tab.editing = false`；新增 `setTabEditing(tabId, on)` 导出。
3. `PostView.vue`：所有 `editing.value = true/false` 赋值点统一经 `syncTabEditing()` 同步到 tab（`enterEdit`/`newPostMode` → true；`cancelEdit`/`saveDoc`/`onMerge` → false）——单一来源 `setTabEditing`，不散写。
4. `TabBar.vue`：
   - 主列表模板：把保存态移到 `.tab-title` 之后（标题右边）；由文字 span 改为纯图标 `<Icon :name="stateOf(tab) === 'unsaved' ? 'mark-dot' : 'check'" ...>`（需确认图标库有 `mark-dot`/`check`；`check` 已在库）。
   - 保持 `title`/`aria-label` 提供文字语义（无障碍：纯图标必须有可读线索，沿用 ui-theme-rules §8）。
   - 溢出列表同改造：图标在标题右边。
   - `.tab` 栅格列：由 `auto minmax(0,1fr) 20px`（原首列徽标位）改为 `minmax(0,1fr) auto 20px`（标题/图标/关闭），图标列放标题之后。
5. `tabs.css`：`.tab-state` 文字徽标样式改为纯图标样式（宽 14px、圆点/对勾色走 warn/ok token），移除 `.badge::before` 形状 hack。
6. i18n：`shell.tabDirty`/`shell.tabSaved` 仍作为 aria-label/title 文案保留（12 语已有）。
7. beta520 契约断言同步（徽标→图标、位置、编辑态判据），加 Beta.523 追溯。

## 七、联动点检查（feature-linkage）

| 产出 | 消费端 | 结论 |
|---|---|---|
| `tab.editing` 字段 | `dirty.js tabSaveState` → `TabBar` 主列表 + 溢出列表 + `aria-label` | 三处同判据；查看态统一不显示 |
| `setTabEditing` | `PostView` 5 处 editing 赋值点（enterEdit/newPostMode/cancelEdit/save/onMerge） | 统一同步，无漏点 |
| `writeCode/clearCode` 内 `persistIdx()` | 索引库 → 重启后 `hasAiCode`/`verifyAiCode`/`aicode:status` | 码不再丢 |
| `before-quit persistIndex()` | 退出 → 下次启动 `accounts.idx.db` | 开关/码/偏好均保留 |
| `parse()` 新 baggage 来源 | `observe()` → `state.model` → `snapshot()` → 浮窗/设置页/`actorCtx.auditMark()` | 模型显示与审计一致 |
| `displayName()` 改取 `state.tool` | `db/posts.js authorName()` → `posts.author_name` / `post_versions.user_name` | AI 文档作者对齐真实工具 |
| `AiCodeSection` 去风险确认/撤销 | `aicode:setEnabled` 仍验 `hasAiCode`；无 `acked` 消费端残留 | 无断链 |

## 八、验证点（新契约 `beta523-mcp-ai-tab-fixes.test.mjs`）

1. AiCodeSection：无 `ai-ack`/`acked`，无撤销按钮/`aiCodeRevoke` 调用；开关禁用条件只依赖 `busy || (!st.allowed && !st.has)`；风险列表 `.warn-box` 仍在。
2. 落盘：`writeCode`/`clearCode` 含 `persistIdx()`；`main.js before-quit` 含 `keystore.persistIndex()`。
3. 模型：`parse()` 支持 `baggage` 里的 `modelId`（新单测样本：WorkBuddy UA + `baggage: ...,modelId=hy4flashdev-exp1,...` → `model==='hy4flashdev-exp1'`）；无声明仍空。
4. 作者名：`displayName()` 优先 `state.tool`（via=ua WorkBuddy）→ `MCP·WorkBuddy x.y`；clientInfo 路径行为不变。
5. TabBar：保存态为纯 `Icon`（非文字 span），在 `.tab-title` 之后；`tabSaveState` 在 `!tab.editing` 返回 ''；`PostView` 统一经 `setTabEditing`；`tabs.css` 栅格列 `minmax(0,1fr) auto 20px`，无 hex。
6. 台账 R523 并入 LEDGER；文档存在。
