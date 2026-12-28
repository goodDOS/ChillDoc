# 规格 · CloseBook.516 · 工具浮窗改浮层 + MCP/网站导出功能补完

> 清单号 CloseBook.516，轮次 Beta.516，型号 deepseek-v4.1-flash。用户原话：
> 「把工具浮窗改为浮层（检查改动是否保存，沿用文章编辑器逻辑），工具功能补完按你给的方案做，网站导出加入毛玻璃选项、已有方案的可视化网站目录编辑器（识别是否为本程序导出，目录结构是否符合本程序标准，避免乱导入乱改）。」
> 按 Superpowers：联网对齐概念 → 规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 一、概念对齐（concept-web-align）

| 概念 | 对齐结论 | 本轮回响 |
| --- | --- | --- |
| 浮层（modal dialog / overlay） | 模态对话框 + 遮罩（`role=dialog` `aria-modal=true`），背后页面不可操作；关闭入口含右上 ×、Esc、双击遮罩空白 | 工具改由 `ToolOverlay` 复用共享 `Mask` 承载，替代 Beta.515 的可拖动非模态 `FloatShell`；同一时刻只开一个浮层 |
| 未保存改动检查（沿用文章编辑器） | 文章编辑器 `leaveGuard` / `cancelEdit`：脏状态与基线比较，离开/放弃前 `confirm(..., { danger: true })` 二次确认 | 工具面板 expose `dirty`；关闭/切换浮层前 `guardClose` 走全局 `confirm(t('tools.confirmDiscard'), { danger: true })`；取消则保持不动 |
| 本程序导出识别与目录标准 | 由机器可读清单（schemaVersion + generator）与文件清单校验，不靠猜、不写外来目录 | 导出新增 `site-manifest.json`；`site-export-inspect` 给出三态：`chilldoc-ok` / `chilldoc-drift` / `foreign`（只读，不含 writeFile） |
| 毛玻璃（glassmorphism） | 半透明表面 + `backdrop-filter` 模糊，需提供不支持模糊与减少透明度偏好的实色回退 | 导出 `site.css` 内 `opts.glass=true` 时追加毛玻璃规则（仅主题 token + color-mix） |

## 二、改动点

### A. 工具浮窗 → 浮层 + 未保存守卫
- `src/components/Mask.vue`：新增 `visible`（`v-show`，隐藏不卸载插槽）与 `beforeClose`（异步守卫，返回 `false` 不播退场不关闭，默认不拦截存量弹窗）。
- 新增 `src/components/tools/ToolOverlay.vue`：复用 `Mask`，`role=dialog` + `aria-modal`，标题区图标/标题/状态徽标/关闭按钮，正文 `tool-panel` 常驻，底栏提示 + 未保存徽标 + 关闭按钮，Esc 走 `requestClose` 先守卫再退场，打开时焦点移入面板。
- 新增 `src/composables/useToolOverlays.js`：`toolOverlayOpen` 单一来源（互斥，同时仅一个浮层）；删除旧 `ToolFloat.vue` / `useToolFloats.js`（不保留两套壳）。
- `src/pages/ToolsPage.vue`：卡片 `aria-controls="tool-panel-<id>"`、`aria-haspopup="dialog"`；`dirtyFor(id)` 汇总该工具下所有面板 expose 的 `dirty`；`guardClose(id)` 复用全局 `confirm`（文章编辑器同款放弃确认）；`handleToggle` 切工具前先守卫当前面板。
- 未保存判据：
  - `SiteExportPanel`：`snapshot()` 序列化 `useSkin/themeKey/pickedIds/outDir/cfg` 与基线 `cleanSnap` 比较；保存方案/载入方案后 `markClean()`。
  - `ApiSection`：端口草稿与当前端口不同即脏（未点「应用」前关闭会确认）。

### B. MCP 工具补完（按 CloseBook.515 缺口清单 P1）
| 能力 | 实现 | 文件 |
| --- | --- | --- |
| 端口可配置 | `server.setPort(port)` 校验 1–65535；运行中先停服务再按 `exact` 模式重启，端口占用不静默顺延；失败回滚旧端口并尽力恢复，返回 `PORT_IN_USE` / `PORT_START_FAILED` | `electron/api/server.js`、`electron/ipc/api.js`（`api:setPort`）、`ApiSection.vue` |
| 连接自检 | 新增 `mcp-selfcheck.js`：`summarize(ctx)` 纯判据六项（运行/令牌/账户/写通道/工具/回环）+ `httpProbe` 向 `127.0.0.1:/mcp` 发 initialize 验证可达与令牌 + `runSelfCheck` 现场汇总 | `electron/services/mcp-selfcheck.js`、`api:selfCheck` |
| 工具目录 | `tools.js` 导出 `catalog()`：`groupOf` 从 `READ_ONLY` / `NEEDS_CONFIRM` / `ui_*` 派生四组与计数，不手抄清单；面板 `<details>` 只读展示 | `electron/api/tools.js`、`api:toolCatalog`、`ApiSection.vue` |
| 最近调用 | 新增 `mcp-recent.js` 环形缓冲（上限 30，方法/工具/成败/耗时/接入方）；`server.js` 每次调用记录；面板展示 + 「查看审计」跳设置页审计分节 `goto('settings',{sec:'audit'})` | `electron/services/mcp-recent.js`、`server.js`、`api:recentCalls` |
| 写通道进面板 | `ApiSection.load()` 同步 `apiWriteChannelStatus`，显示可写/已暂停徽标 + 暂停/恢复按钮（复用 `apiMcpPause`/`apiMcpResume`） | `ApiSection.vue` |
| 模型声明引导 | 面板提示模型名来自请求头 `x-mcp-model` 或 `_meta.model`，未传如实显示未声明不猜 | `ApiSection.vue`、`settings.apiModelTip` |

### C. 网站导出补完
- **毛玻璃选项**：`cfg.glass` → `buildSiteCss` 追加 `glassCss`（`backdrop-filter: blur(16px)`、`color-mix` 半透明表面、`@supports not` 实色回退、`prefers-reduced-transparency` 关闭模糊），无硬编码 hex。
- **高级外观覆盖恢复**：`details.se-adv` 折叠区恢复 `accent / fontBody / fontHeading` 三项（留空跟随皮肤；服务端原本支持，提示词本就列出）；更新 Beta.464 过时断言。
- **草稿/模板口径统一**：`site-export-data.loadPosts(scope, ids, { includeDrafts })` 三种 scope 统一默认仅 `published`；`includeDrafts=true` 时 `all` 走 `postsWithFields({ anyStatus: true })`；IPC 与 MCP `export_site` 均新增同名显式开关；面板加复选框与提示。
- **进度与取消**：`writeSite` 支持 `onProgress(done,total)` 与 `shouldCancel()`（写入前检查，取消抛 `SITE_EXPORT_CANCELLED`）；IPC 通过 `e.sender.send('siteExport:progress')` 推送阶段/进度，`ipcMain.on('siteExport:cancel')` 按 `taskId` 取消；面板进度条与取消按钮。
- **导出结果闭环**：返回 `{outDir,count,files,removed,entry}`；面板结果区展示篇数/文件数/清理数 + 「打开导出目录」`siteExport:openDir` + 「预览站点」`siteExport:previewSite`（`shell.openPath` 窄通道）。
- **方案管理**：方案保存 `outDir`、删除前 `confirm` 二次确认；载入重置未保存基线。
- **可视化网站目录编辑器**：
  - 导出写入 `site-manifest.json`（`schemaVersion:1`、`generator:MARK`、`app`、`generatedAt`、`site` 快照、`docs` 映射、`files` 清单）；文件名常量 `MANIFEST_FILE` 生成/校验共用。
  - 新增 `site-export-inspect.js`：`walkFiles`（跳过符号链接）、`validateManifest`（身份/版本/必需入口/清单文件存在性/文档页/未登记 warn）、`buildTree`（目录→文件/文档树）、`inspectSiteDir` 三态。只读，无 writeFile。
  - 面板新增「网站目录编辑器」：`siteExport:inspectDir` 巡检 → 结论徽标（ok/drift/foreign）+ issues 列表 + 递归目录树 `SiteDirTree.vue`；仅 `chilldoc-ok` 显示文档顺序列表（上移/下移）与「按此顺序应用到当前方案」（写入 `pickedIds`，不触碰磁盘）；非本程序目录只显示拒绝结论与说明。

### D. 配套
- 12 语 `tools` / `settings` 新键（繁体由 `gen-zhtw --write` 机械转写）。
- 更新旧契约：`beta448/463/464/470/475/515` 中过时断言（浮窗→浮层、高级覆盖恢复），文件内均标注 Beta.516；台账移除已删除文件条目、更新锚点并新增 `ROUND_MODEL[516]` 与 `R516` 段；`scripts/run-tests.mjs` 注册三份新契约。

## 三、不变量
1. 工具面板始终挂载（`Mask v-show`），卡片状态/全局刷新不断链。
2. 关闭工具浮层有未保存改动 → 必定先确认；取消不改变显隐。
3. `site-manifest.json` 是「本程序导出」唯一机器判据；`foreign` 目录不出现任何写入口。
4. 三种 scope 默认只导出 `published`；只有显式 `includeDrafts=true` 才含草稿/模板。
5. 端口失败必定回滚旧端口（服务尽量恢复），不静默改端口。

## 四、验收
见 `验收清单-CloseBook.516-浮层与工具补完.md`（含逐条验证方式与实测门禁）。

## 改动追溯
Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 工具浮窗改浮层（Mask 常驻+守卫）、MCP P1 补完、网站导出毛玻璃/清单/巡检/草稿口径/进度取消/目录编辑器。
