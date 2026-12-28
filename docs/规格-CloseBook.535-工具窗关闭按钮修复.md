# 规格 · CloseBook.535 · 工具窗关闭按钮失效修复

> 清单号 `CloseBook.535` = 轮次号 `Beta.535` · 型号 Tencent Hunyuan Hy（`hy4flash-free`）· 分支 `product`
> 用户反馈：「导出网站工具窗口关闭按钮失效」

## 一、根因（证据链）

1. 工具窗是独立 Vue 应用（`src/main.js` 的 `isToolWindow` 分支挂载 `ToolWindow.vue`），其模板只挂 `AppTooltip` / `ToastHost`，**未挂 `<ConfirmDialog />`**（全局确认框视图只在 `App.vue` 挂载一次）。
2. dirty 时 `guardClose()` 调用 `confirm()`（`useConfirm.js` 返回 Promise，靠 `<ConfirmDialog>` 兑现）。工具窗内无该视图 → Promise **永不 resolve/reject**。
3. 主进程 `requestToolGuard()` 推 `toolWindow:guard` 后等待回执，15s 超时按「不关闭」处理 → 用户看到「点关闭按钮无反应」。
4. Beta.534 把 `useSkin` 序列化恒 true 且删开关行，使 `dirty` 更易为 true，放大触发概率。

## 二、架构冗余（同源根因的另一半）

- `electron/preload.js` 的 `toolWindowClose: () => call('toolWindow:close')` **不转发参数**。
- 原 IPC `toolWindow:close` 依赖 `p.dirty` 调 `requestToolGuard`，恒拿到 `dirty=false` → 该守卫恒放行（失效）。
- 真正生效的守卫只有 `window.js` 的 `popup.on('close')`。形成「两处守卫、一处永假」的坏味道。

## 三、修复模型（单一守卫点）

**不变量**：任何关闭路径（标题栏按钮 / Alt+F4 / 系统菜单 / 外部程序）都只经一个守卫裁决；dirty 必须弹一次确认，clean 直接关。

| 职责 | 落点 | 变化 |
|---|---|---|
| 确认框视图 | `ToolWindow.vue` 挂 `<ConfirmDialog />` | 新增（独立窗口就近挂载，不依赖主窗 App.vue） |
| 发起关闭 | `requestClose()` → `A.toolWindowClose()` | 简化，不再透传 dirty/reason |
| close 通道 | IPC `toolWindow:close` → `win.closeToolWindow()` | 退化为纯发起，删失效守卫 |
| 唯一守卫 | `window.js` `popup.on('close')` → `requestToolGuard` → 窗内 `guardClose` → `toolWindowGuardResult` 回执 | 保持不变，成为单点 |

## 四、举一反三（同类排查）

- **MCP 工具窗**：同一 `ToolWindow.vue`，`ApiSection` dirty 时关闭，同样修复。
- **网站导出「删除方案」确认**（`SiteExportPanel.vue` 第 497 行 `confirm(...)`）：同在工具窗内、同依赖全局 confirm，现一并可兑现，无需各自挂框。
- **其它独立窗**（说明窗 / 全局搜索窗 / 站点预览窗）：经排查不调用 `confirm()`，不受此缺陷影响（证据：`grep confirm( src/pages/{GuideWindow,SearchWindow,SitePreviewWindow}.vue` 无命中）。

## 五、对齐说明（概念联网）

- 参考 **Single Source of Truth（单一事实源）** 与 **观察者/回执仲裁**：确认结果由 `ConfirmDialog` 唯一兑现、关闭裁决由 `popup.on('close')` 唯一持有，消除双守卫。据此把「两处守卫」收敛为「一处守卫 + 一个视图兑现点」。

## 六、验收与证据

见 `验收清单-CloseBook.535-工具窗关闭按钮失效修复.md`。门禁：`beta535-tool-window-close.test.mjs` + 归因门禁 + 全量 `npm test` / `npm run lint` / `npm run build`。
