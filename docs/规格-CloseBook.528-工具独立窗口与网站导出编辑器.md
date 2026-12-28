# 规格 · CloseBook.528 · 工具独立窗口 + MCP 重设计 + 网站导出编辑器

> 轮次：Beta.528 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-18
> 设计分支：`product`（Devtool / AI workspace，沿用项目既有主题 token 与共享组件）

## 1. 用户诉求（原话）

> 「工具浮层页面后面几次打开点击会闪退，改为独立窗口。mcp工具页面还是太散乱，重新设计（自己截图评估）。网站导出工具页面重构（自己想），实时预览与设置在同一页面，左侧是设置栏，右侧是预览画面（参考 wordpress 区块编辑器）（先选已有方案或新建方案再进入编辑），导出形态合并到导出网站按钮，沿用导出文章的卡片设计代码模块。」

## 2. 概念对齐（concept-web-align，联网结论）

| 概念 | 权威定义（联网） | 本轮落点 |
|---|---|---|
| 区块编辑器布局（WordPress Block Editor） | 三段式：顶部工具栏（全局动作：保存/预览/设置开关）、内容画布、设置侧栏（Settings Sidebar）。侧栏承载文档级与区块级设置；关闭侧栏不丢基本操作（[WordPress 官方 UI 文档](https://developer.wordpress.org/?p=134400)、[Block Editor 文档](https://wordpress.org/support/article/wordpress-editor/)） | 网站导出编辑器 = 左设置栏（文档级设置）+ 右实时预览画布；顶部工具栏=方案名 + 预览刷新 + 「导出网站」（合并导出形态卡片）；设置栏为唯一配置入口 |
| 独立工具窗口（Electron 多窗口） | 单例窗口：`getOrCreate` 已有则 `show()/focus()`；`closed` 时清引用；跨窗口状态用主进程 `webContents.send` 中介；隐藏/销毁策略按「工具窗」语义选择（[Electron 多窗口实践](https://ithelp.ithome.com.tw/articles/10356505)、[单实例窗口模式](https://www.codenow.wiki/single-instance)） | 新增 `#tool` 独立窗口模式；同一时刻只保有一个工具窗（`show`+`focus` 复用）；关闭即销毁（`closed` 清状态）→ 每次打开都是全新渲染，根治多次打开后闪退；主窗与工具窗经主进程通道同步打开态 |
| 渐进披露 | 主视图只放最重要选项，次级内容折叠（NN/g Progressive Disclosure） | MCP 页与导出编辑器均把长文本/诊断/目录编辑收进折叠区 |

## 3. 问题根因与修法（工具闪退）

- **现象**：工具浮层（Beta.516 `ToolOverlay` + `Mask` 常驻挂载）多次打开/点击后闪退。
- **机制**：`Mask` 用 `v-show` 常驻不卸载，两个工具浮层（各含面板）长驻 DOM；`ToolOverlay` 每次打开 `nextTick` 手动 `focus()`、面板内 `watch(previewKey)` 防抖定时器、`onSitePreview*` 订阅等**跨多次开合累积**。虽未在沙箱复现到确定性栈（无实机运行日志），根因面已收敛为「常驻浮层 + 累积监听/定时器 + 同 DOM 复用」。
- **修法（结构上消除，非补丁）**：

| 项 | 做法 |
|---|---|
| 窗口 | 新增 `src/pages/ToolWindow.vue` + `#tool` 模式 + 主进程 `showToolWindow(id)`（`createPaneWindow` 骨架，单例：已开则 show/focus，切 id 时 `webContents.send('toolWindow:switch', id)`） |
| 关闭 | 窗口 `closed` 即销毁实例（`_toolWin = null`），下次打开重新加载 → 每次都是干净渲染，不存在累积态 |
| 工具页 | `ToolsPage.vue` 卡片点击改为 `A.toolWindowOpen({ id })`；删除 `ToolOverlay` 挂载与 `useToolOverlays` 常驻逻辑（保留 `useToolOverlays` 文件作兼容导出） |
| 守卫（单向所有权：窗内 confirm + 主进程仲裁） | 主进程 `_toolWinDirty`（`toolWindow:status` 写入）为真时：① 工具窗关闭按钮 `requestClose()` → `A.toolWindowClose({ dirty, reason })` → 主进程 `requestToolGuard` 向工具窗推 `toolWindow:guard`；② 工具窗 `onToolWindowGuard` → `guardClose()` 本地 `confirm(t('tools.confirmDiscard'), { danger: true })` → `A.toolWindowGuardResult({ token, allow })`；③ 放行才 `closeToolWindow()`。系统关闭（Alt+F4/任务栏）走 `popup.on('close')` 拦截 → 同一 `requestToolGuard` 往返；15s 超时/`closed` 收口一律 `{ allow: false }`（不静默丢改动）。`WindowControls` 新增 `closeFn` prop 让工具窗接管关闭按钮 |
| 联动 | 打开态由主进程 `toolWindow:state` 广播回主窗卡片（`aria-expanded` 与「已打开」同步）；面板 `dirty/saved` 经工具窗 expose → 主窗卡片状态由 `toolWindow:status` 推送 |

## 4. MCP 页面重设计（解决「散乱」）

按「**状态 → 接入（唯一主 CTA）→ AI 写入 → 折叠诊断**」四段，用全宽分隔线与章节标题建立层级：

1. **状态卡**（顶部）：启用开关 + 运行中/未开启徽标 + 一句说明 + 端点/端口摘要（2 列紧凑 grid，不再 6 行 kv 表格铺开）；
2. **接入客户端**：目标客户端下拉 +「复制客户端配置」唯一 `btn-primary`；其下 `details` 折叠「配置文件位置 / 展开字段」内含令牌重置（Beta.527 已并入）；
3. **AI 写入**：`AiCodeSection` 卡片化（启用开关 + 状态 + 重置码按钮），与 MCP 分区一致；
4. **高级诊断**（默认折叠）：连接自检 / 工具目录 / 最近调用 / 模型说明。

## 5. 网站导出编辑器（左设置栏 / 右预览画布）

流程：**方案选择门 → 编辑器**。

- **门（方案列表）**：已有的方案以卡片列出（名称、更新时间、篇数/形态徽标），底部/首位「新建方案」卡；点已有方案 → 载入配置进入编辑器；点新建 → 空白默认配置进入编辑器；无方案时直接显示新建入口。
- **编辑器布局**（参考 WP 区块编辑器，设置栏在左）：
  - 顶部工具栏：`← 方案列表`、方案名（可编辑内联）、脏点/已保存徽标、`刷新预览`、**`导出网站`**（主 CTA，点开导出形态卡片）。
  - 左侧设置栏（固定宽 380px，独立滚动）：站点信息 / 内容范围（DocTree + 导航）/ 站点结构 / 外观 / SEO 与统计 / 高级（折叠）/ 交接提示词 / 目录编辑器（折叠）。
  - 右侧预览画布（flex:1）：`iframe sandbox srcdoc` 内联实时预览，选项变动 300ms 防抖重建（沿用 Beta.521 的 `previewKey` 联动），顶部小工具栏含「在新窗口打开」（调用 Beta.518 独立预览窗）。
  - **导出形态合并到导出网站按钮**：点击「导出网站」弹出卡片（复用 ShareMenu 的 `.ctx-menu` / `.ctx-item` / `pop` 过渡皮肤），卡片内三级可选：完整站点 / 站点 + 内容源 / 仅内容源；选中项带对勾高亮；点选即按该形态导出（选择器与 `cfg.exportForm` 同源）。
- **次级折叠**：目录编辑器、方案另存/删除、交接提示词收进设置栏底部折叠节，不占主路径。

## 6. 联动点检查（feature-linkage / realtime-linkage）

| 产出 | 消费端 | 处理 |
|---|---|---|
| `toolWindow:state`（打开态） | ToolsPage 卡片 `aria-expanded`/`is-open` | 主进程广播 + 初次打开 query |
| `toolWindow:status`（dirty/saved） | 卡片徽标「未保存/已保存」 | 工具窗面板 expose → 主窗订阅 |
| `cfg.exportForm` | 预览（source 形态禁用）、导出按钮卡片默认勾选、MCP export_site、提示词 | 单一来源同 cfg，卡片只改它 |
| `previewKey` | 右侧预览画布 + 独立预览窗 | 沿用 Beta.521 watch/防抖，改为同页 iframe 承载 |
| 方案选中态 | 编辑器门/顶部方案名/另存 | 新增 `activePlan` ref 单一来源 |

## 7. 旧契约处理

- `beta515`/`beta516`/`beta525` 中断言「ToolOverlay 浮层挂载」的部分，随 Beta.528「改为独立窗口」的明确用户指令同步改写（逐条加 Beta.528 追溯）；`ToolOverlay.vue` 保留文件但不再被 ToolsPage 挂载（遗留文件由契约标注），`Mask` 的 `visible/beforeClose` 能力不动。
- `beta518`/`beta521` 的预览窗通道保留；网站导出面板的 `openPreviewWindow` 保留，编辑器里同时提供「在新窗口打开」。

## 8. 验收方式

见 `验收清单-CloseBook.528-工具独立窗口与网站导出编辑器.md`。
