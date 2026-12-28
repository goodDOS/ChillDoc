# 规格 · CloseBook.533 · 工具卡片「加载中… / 状态获取失败」修复

> 轮次：Beta.533 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-19
> 程序版本：`0.9.0-Beta.389`（未再打包）· 分支 `product`
> 反馈：用户截图工具页两张卡（MCP 本地接口 / 网站导出）徽标都停在「▲ 加载中…」，配文「状态获取失败」

## 1. 根因（三处叠加，缺一都仍会卡）

| # | 位置 | 问题 |
|---|---|---|
| 1 | `src/pages/ToolsPage.vue` | Beta.528 把面板从主窗迁进独立工具窗后，主窗不再有面板实例可读 `expose.status`；卡片状态只等工具窗推送，**挂载时没有任何取数** → 从未打开工具窗就是「加载中…」 |
| 2 | `src/composables/useToolWindow.js` `markToolWindowState()` | 工具窗关闭回广播 `open:false` 时，把 `:status` 连同 `:dirty/:saved` 一起 `delete` → 关窗后已拿到的状态被清空，卡片退回「加载中…」 |
| 3 | `electron/window.js` `pushToolWindowStatus()` | 工具窗经 `toolWindow:status` 发来 `{ on, label, dirty, saved }`，主进程转发给主窗时**只转发 `{ id, dirty, saved }`，丢掉 `on/label`** → 即使打开过工具窗，主窗卡片也拿不到 label（`v-if="tool.status.label"` 不渲染/或 blank） |

附带：`ToolWindow.vue` 的面板状态 `watch` 首帧如推空 label 会写入空状态；`setToolWindowStatus` 无保护。

## 2. 修法（单一来源，非各自打补丁）

1. **状态派生收进纯函数 `src/utils/toolStatus.js`**（不 import i18n/组件，Node 可直接测）：
   - `mcpStatusDef(running)` → `{ on, key: settings.apiRunning|apiStopped }`
   - `siteStatusDef(plans)` → 方案数 >0 `{on:true,key:'tools.cardPlansReady',params:{n}}` 否则 `{on:false,key:'tools.cardPlansNone'}`
   - `statusView(def, translate)` → `{ on, label }`；`mcpCardStatus / siteCardStatus` 便捷入口。
   - `ApiSection.vue` 与 `SiteExportPanel.vue` 的 `expose.status` 改用此入口（口径不变）；`ToolsPage.vue` 自取状态也用它，**判据只一份**。
2. **主窗自取初始状态**（`ToolsPage.vue`）：
   - `loadToolStatuses()` 用 `Promise.allSettled([A.apiStatus(), A.siteExportListPlans()])`：MCP 取 `running`，站点取方案数组，经共享派生 `setToolStatus(id, {on,label})` 写入镜像表。
   - `onMounted` 立即 `void loadToolStatuses()`；`onGlobalRefresh` 改为 `await loadToolStatuses()`（原先空转 `return true`）；`toolWindow:state` 收到 `open:false` 时再取一次保证最新。
   - 保留 `toolWinState[id:status] || {on:false,label:cardStatusLoading}` 兜底表达式（既有无面板期安全态）。
3. **镜像表**（`useToolWindow.js`）：
   - `markToolWindowState('')` 只清 `:dirty/:saved`，**保留 `:status`**（状态是数据态，不是窗口态）。
   - 新增 `setToolStatus(id, status)`：只写 status、空 label 不写、不动 dirty/saved。
   - `setToolWindowStatus`：空 label 的推送不覆盖已有状态（防窗口挂载首帧把好状态抹掉）。
4. **主进程转发补全**（`electron/window.js` `pushToolWindowStatus`）：payload 增 `on`、`label`（字符串化），保留 `id/dirty/saved`。

## 3. 联动点（feature-linkage）

| 产出 | 消费端 | 保证 |
|---|---|---|
| `A.apiStatus().running` | 主窗 MCP 卡片徽标 | 挂载/刷新/关窗重取 + 面板 expose 同用 `mcpCardStatus` |
| `A.siteExportListPlans()` | 主窗网站导出卡片徽标 | 同上（`siteCardStatus`） |
| 面板 `status` → `toolWindow:status` | 主进程 → 主窗 `setToolWindowStatus` | 转发补 on/label；只更新对应 `id` |
| 工具窗关闭 `toolWindow:state(open:false)` | `markToolWindowState('')` | 清 dirty/saved、保 status 并重取 |

## 4. 旧契约影响

- `beta515` 断言卡片状态读取表达式与 `A.onToolWindowStatus` 订阅 —— 表达式保持原样，应继续通过。
- `beta463`/`beta528` 断言 `toolWindow:status` 通道与 `main.webContents.send` —— 字段增补不删原字段，契约检查通道名/参数结构，若失败按实现同步并加 Beta.533 追溯。

## 5. 边界

- 主窗卡片状态现为「首次加载一次 + 全局刷新 + 关窗重取 + 工具窗内变更即时推送」；MCP 服务状态由程序内 UI 控制、方案数由导出面板增删，均有推送或重取覆盖，无轮询。
- 语言切换后已缓存的徽标 label 字符串不会自动重译（沿用 Beta.528 既有推送字符串口径，本次未改）。
- 自取失败（IPC 异常）保持兜底加载文案，不崩页面；下次刷新/开窗会重试。
