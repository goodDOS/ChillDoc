# 规格 · CloseBook.531 · MCP「当前接入」数据修正 + 连接概况版面重做

> 轮次：Beta.531 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-19
> 程序版本：`0.9.0-Beta.389`（本轮未再打包）· 分支 `product`（沿用既有 token 与共享组件）
> 反馈来源：用户两张截图 + 「红框是数据问题，绿框是版面设计问题。1字标是多余的」

## 1. 问题定位（证据）

| # | 用户标记 | 现象 | 根因（代码证据） |
|---|---|---|---|
| 1 | 红框（右上浮窗） | `MCP连接器` 浮窗显示「当前接入 **chilldoc-selfcheck 1**」 | `electron/services/mcp-selfcheck.js` 的 `httpProbe` 向本机 `/mcp` 发 `initialize`，`clientInfo.name = 'chilldoc-selfcheck'`；`electron/api/server.js` 每条请求先 `mcpPeer.observe(req, msg)`，自检回环请求被当成真实接入方写入 `state.name/version` 并把 `tool` 清空、`declared` 置真。浮窗每 1.5s 轮询读到被污染的快照 → 显示自检名 |
| 2 | 红框（面板概况） | 面板「当前接入」显示 **WorkBuddy 5.13.2**，与浮窗不一致 | ① 同上是自检污染源；② 面板 `load()` 只在挂载/动作后读一次 `A.apiStatus()`，没有随接入方变化更新（浮窗 1.5s 轮询已变，面板停留在挂载时的 WorkBuddy）。两者同时成立造成同屏两个「当前接入」对不上 |
| 3 | 绿框（概况区） | 连接概况两列网格版面阅读别扭 | `ApiSection.vue` Beta.528 把 6 个字段塞进 `grid auto-fit minmax(320px,1fr)`：标签与值分列两端、`code` 右对齐、写入通道徽标+按钮却左对齐 → 左右锯齿；条件行「接入模型」`v-if` 让第三行缺格；端口输入/按钮在窄格内挤 |
| 4 | 绿圈「1」字标 | 步骤标题「① 目标客户端」的圆形编号多余 | Beta.525 起主路径只有一步（令牌已并入配置折叠），编号失去分步意义；`ApiSection.vue` 的 `.api-step-num` 与样式属装饰残留 |

## 2. 数据修正方案（单一来源，不打补丁）

### 2.1 自检探针不进接入身份（根因层）

- `electron/services/mcp-peer.js` 新增常量 `SELFCHECK_HEADER = 'x-chilldoc-selfcheck'`、`SELFCHECK_CLIENT = 'chilldoc-selfcheck'`（唯一来源）。
- 新增纯判据 `isSelfCheck(req, msg)`：请求头 `x-chilldoc-selfcheck: 1` **或** `params.clientInfo.name === SELFCHECK_CLIENT` → 内部自检请求。
- `observe(req, msg)` 首行 `if (isSelfCheck(req, msg)) return snapshot();`：不写 `state`、不累计 `calls`、不改 `lastSeen`、不置 `declared`。
- `electron/services/mcp-selfcheck.js`：从 `mcp-peer` 取常量发头 `[SELFCHECK_HEADER]: '1'`，clientInfo 名称用 `SELFCHECK_CLIENT`（不再手写字面量）。

### 2.2 旧持久化数据净化

- `mcp-peer.ensureLoaded()` 读盘后：若 `j.name === SELFCHECK_CLIENT`（旧版本已被污染的 `mcp-peer.json`），按「无自报」处理：清 `name/version`、`declared=false`；`tool` 为空时置 `undefined` 走既有「按 UA 派生 tool」逻辑，立即恢复 `WorkBuddy 5.13.2`，模型显示「未声明」，不再显示自检名。

### 2.3 换接入程序时清旧模型

- `observe()` 中当 `info.name` 非空且与 `state.name` 不同（接入程序换人）时，先清 `state.model` 与 `declared`，再按本次请求写入新模型（若带）。避免「新程序 + 旧客户端模型」拼成假身份（自检污染时也产生同类 `declared=true` 假象）。

### 2.4 面板当前接入实时同步

- `ApiSection.vue` 引入 `usePolling`（单一来源，卸载自动清定时器），`PEER_POLL_MS = 1500`（与 `McpWorkFloat` 同节奏），`refreshPeer()` 调 `A.apiStatus()`，仅当 `peer` 变化时写 `st.peer`（不整页重读，不覆盖端口草稿/焦点）。
- 口径与浮窗一致：展示值仍是 `peer.tool || peer.program`（`McpWorkFloat.peerText` 与 `ApiSection` 同表达式）。
- 属 realtime-linkage §4 合规例外：接入方是程序外 HTTP 客户端，目前无推送通道；周期具名 + `usePolling` 收尾。

## 3. 版面重做（连接概况）

- 保留容器 `class="kv api-overview api-stats" role="list"`（锚点不破）。
- 删除 `.api-stats` 的 `grid-template-columns / auto-fit`、右对齐 `code`、负 margin 拼缝等全部补丁；改为**单列纵向 `kv`**：一列一项、标签走 `.kv` 默认 130px、值统一左对齐、行内垂直居中（`align-items:center`，控件与标签同中线）。
- 项序按语义三段：
  1. 接口：`服务地址`（URL，可换行）→ `访问范围`（仅 127.0.0.1）
  2. 通道：`端口`（96px 输入 + 应用按钮同行）→ `写入通道`（状态徽标 + 暂停/恢复按钮同行）
  3. 身份：`当前接入`（`tool || program`）→ `接入模型`（`declared && model` 否则「未声明」，无接入时按条件不显示）
- 删除 `.api-step-num` 模板节点与样式；`.api-step-head` 只保留 `field-label`「目标客户端」。
- 不新增 i18n 键（全部复用既有 `settings.*`）。

## 4. 旧契约同步（均带 Beta.531 追溯）

- `beta525` / `beta527` / `beta528`：`api-step-num` 数量由 1 改为 0，改断言只保留 `api-step-head` + `apiClientLabel`；`beta525` 顺序锚点改用 `api-step-head`；`beta528` 概况卡描述更新为「单列纵向 kv 行」。
- `attribution-ledger.mjs`：`ROUND_MODEL[531] = 'deepseek-v4.1-flash'`；新增 `R531`（13 个锚点）并入 `LEDGER`。

## 5. 已知边界

- 自检请求仍执行 `observe` 的短路返回快照（用于后续 dispatch 的 actorCtx 需要字段），但不再改变身份状态；自检期间也不会累计 `calls`。
- 面板实时同步只有 `peer`；`running / paused` 等仍由操作后 `load()` 刷新（既有多处由浮窗/主进程事件承担，本次不改）。
- 未新增自动化 UI 渲染测试：版面对照采用 headless Chrome 高保真复刻截图（见验收清单）。
