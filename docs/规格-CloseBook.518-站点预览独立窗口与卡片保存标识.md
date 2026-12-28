# 规格 · CloseBook.518 · 网站编辑器独立窗口预览与工具卡片保存标识

> 轮次 Beta.518，型号 deepseek-v4.1-flash。
> 用户原话（2026-12-16）：「网站编辑器加入独立窗口预览功能、标签卡片要有改动未保存/已保存的标识」

## 一、背景

- 网站导出面板（工具页「网站导出」）此前只有「导出到目录 → 用系统浏览器打开 index.html」的旧预览（`siteExport:previewSite`，shell.openPath），必须先落盘、且离开应用。
- 工具页卡片（MCP / 网站导出）能看出运行状态，但面板里改了配置有没有保存，卡片上看不出来（浮层底栏才有 `dirtyBadge`）。

## 二、需求

1. 网站编辑器（导出面板）提供「独立窗口预览」：
   - 点按钮即以当前面板配置生成「草稿预览」，在独立窗口里呈现，不写磁盘、不要求先导出；
   - 预览窗可最小化/最大化/置顶/关闭，可与主窗并排；
   - 预览窗内点「重新生成预览」→ 用主窗面板最近一次配置重建（配置源只有主窗面板一份）；
   - 预览承载站点的页面结构与样式（内联 theme.css / site.css / site.js），iframe sandbox 隔离。
2. 工具卡片带「未保存 / 已保存」标识：
   - 该工具下有任意面板存在未保存改动 → 卡片显示「未保存」（warn）；
   - 无未保存改动、且本会话内已保存/载入/应用过 → 显示「已保存」（ok）；
   - 两者互斥；面板尚未就绪时不显示任一标识。

## 三、概念联网对齐（concept-web-align）

| 概念 | 权威语义（参考） | 本实现决策 |
|---|---|---|
| 独立窗口（multi-window desktop） | Electron `BrowserWindow` 每窗独立渲染进程；工程惯例是同一入口 + hash/query 路由不同根组件（本项目已有 `#tray`/`#search`/`#guide`） | 新增第五种模式 `#site-preview`，汇入 `src/utils/windowMode.js` 单一判据，复用 `createPaneWindow` 骨架与 `WindowControls` |
| 预览隔离（Electron Security Checklist） | 渲染外部/用户可控 HTML 不得开 `nodeIntegration`；`iframe sandbox` 剥离能力，`srcdoc` 不产生同源文档 | iframe `sandbox="allow-scripts allow-forms allow-popups"` + `srcdoc` + `referrerpolicy="no-referrer"`，不开 `allow-same-origin` |
| 草稿预览（draft preview / dirty state） | 编辑器「与基线快照比较」判脏；未保存即与基线不同，保存后重置基线 | 沿用 Beta.516 已建的 `snapshot()/cleanSnap/dirty`；新增 `savedOnce` 得 `saved = !dirty && savedOnce` |

## 四、数据流（功能联动点，feature-linkage）

```
主窗 SiteExportPanel（唯一配置源）
  └─ openPreviewWindow()
       ├─ lastPreviewPayload = { scope, ids, opts(+labels,navMode), themeKey }
       ├─ IPC siteExport:previewGenerate ──► 主进程：siteData.loadPosts → resolveThemeTokens
       │                                    → siteExport.previewSiteHtml（同一 buildSite + 内联资源，不落盘）
       │                                    → win.setSitePreviewHtml(html)（仅内存 _sitePreviewHtml）
       └─ IPC siteExport:previewWindow ──► win.showSitePreviewWindow()（createPaneWindow hash=site-preview）

预览窗 SitePreviewWindow（#site-preview）
  ├─ 挂载：IPC siteExport:previewData → 外观快照 + 语言 + html → iframe srcdoc
  ├─ 订阅：onSitePreviewData（主进程 setSitePreviewHtml 时 push）
  ├─ 订阅：onSitePreviewPinned / onSitePreviewMaximized（WindowControls 两态）
  └─ 「重新生成」：IPC siteExport:previewRegenerate
        → 主进程 win.requestSitePreviewRegenerate() → 主窗 webContents.send('sitePreview:regenerate-request')
        → SiteExportPanel onSitePreviewRegenerate → regeneratePreview()（用 lastPreviewPayload）
        → siteExport:previewGenerate → setSitePreviewHtml → push sitePreview:data → 预览窗刷新

工具卡片 ToolsPage
  ├─ dirty: dirtyFor(id)  ← 各面板 expose.dirty（ApiSection 端口草稿 / SiteExportPanel 快照脏）
  ├─ saved: savedFor(id)  ← 各面板 expose.saved（ApiSection 已应用端口 / SiteExportPanel 保存或载入方案后）
  └─ 卡片徽标：v-if tool.dirty → cardUnsaved（warn）；v-else-if tool.saved → cardSaved（ok）
```

## 五、接口与被改文件

| 层 | 文件 | 变动 |
|---|---|---|
| 模式判据 | `src/utils/windowMode.js` | `WINDOW_MODE` 增 `'site-preview'`；`IS_SITE_PREVIEW_WINDOW` |
| 入口分派 | `src/main.js` | `import SitePreviewWindow`；`isSitePreview`；`createApp` 增分支 |
| 主进程窗口 | `electron/window.js` | 预览窗控制器：`showSitePreviewWindow / closeSitePreviewWindow / minimizeSitePreviewWindow / pinSitePreviewWindow / toggleSitePreviewWindowMaximize / pushSitePreviewMaximized / pushSitePreviewPinned / getSitePreviewWindow / setSitePreviewHtml / getSitePreviewHtml / requestSitePreviewRegenerate` |
| 主进程 IPC | `electron/ipc/site-export.js` | `siteExport:previewData / previewWindow / previewGenerate / previewSiteFiles / previewRegenerate / previewClose / previewMinimize / previewPin / previewMaximize`（全 `noLockGuard`）；旧 `previewSite` 保留 |
| 主进程纯函数 | `electron/services/site-export.js` | `previewSiteHtml()`；`pageHtml` 依 `opts.previewInline` 内联三份资源（普通导出不受影响） |
| preload | `electron/preload.js` | `siteExportPreviewData / … / siteExportPreviewRegenerate`；`onSitePreviewPinned / Maximized / Data / Regenerate` |
| 窗口控制 | `src/composables/useWindowControls.js` | `sitePreview` 控制器 + `LABELS['site-preview']` + mode 分派 |
| 预览窗根组件 | `src/pages/SitePreviewWindow.vue`（新建） | 标题栏（`WindowControls mode="site-preview" show-pin`）、来源徽标（草稿/已导出目录）、空态、iframe sandbox srcdoc、重新生成 |
| 导出面板 | `src/components/tools/SiteExportPanel.vue` | 「独立窗口预览」按钮、`openPreviewWindow / regeneratePreview`、`lastPreviewPayload`、`saved` 态、订阅 `onSitePreviewRegenerate` |
| MCP 面板 | `src/components/settings/ApiSection.vue` | `savedOnce` + `saved` expose |
| 工具页 | `src/pages/ToolsPage.vue` | `savedFor`；卡片 `is-dirty/is-saved` class + 两枚互斥徽标（`cardUnsaved`/`cardSaved`，`role=status`） |
| i18n | `src/i18n/parts/tools.*.js`（12 语） | 新增 11 键；zh-TW 由 `gen-zhtw.mjs --write` 机械转写 |
| 台账 / 契约 | `electron/verify/attribution-ledger.mjs`、`electron/verify/beta518-site-preview-window.test.mjs`、`scripts/run-tests.mjs` | ROUND_MODEL[518]、R518 段（36 锚点）、新契约注册 |

## 六、验收标准（可测断言）

1. `#site-preview` 模式判据在 `windowMode.js`，无 DOM 环境回退 `main`。
2. 主进程所有预览窗通道均 `noLockGuard`；`setSitePreviewHtml` 只存内存并 push `sitePreview:data`。
3. `previewSiteHtml` 不写盘、不改 `manifest`；`previewInline` 仅内联预览用的 `<style>`×2 与 `<script>`。
4. 预览窗 iframe 具备 `sandbox="allow-scripts allow-forms allow-popups"` 与 `srcdoc`，**不含** `allow-same-origin`。
5. 重新生成链路：预览窗 → `siteExport:previewRegenerate` → 主进程 → 主窗 `sitePreview:regenerate-request` → 面板 `regeneratePreview()` → 主进程 `setSitePreviewHtml` → 预览窗刷新。
6. 卡片标识互斥：`v-if="tool.dirty"`（未保存）与 `v-else-if="tool.saved"`（已保存）；`savedFor` 在 `dirtyFor` 为真时返回 false。
7. 12 语 11 键非空；zh-TW 与 zh-CN 机械转写一致（i18n-completeness）。
8. 归因门禁 0 失败；`standardize` 0 失败；`npm test` 全绿；`npm run lint` / `npm run build` 通过。

## 七、非目标（本轮不做）

- 不替换旧 `siteExport:previewSite`（shell.openPath），延续 Beta.516 契约。
- 不做站点内多页跳转的本地解析（iframe 仅展示单页 `srcdoc`，相对链接不拦截、不解析）。
- 不新增 `nodeIntegration` 或任何远程内容加载。
- 不改主题结构/布局（仅新增卡片标识描边与徽标，颜色走 token）。

## 八、改动追溯

- 本规格：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.518（Beta.518）
