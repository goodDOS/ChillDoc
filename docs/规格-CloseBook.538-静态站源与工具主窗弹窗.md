# 规格 · CloseBook.538 · 静态站源（Static Site Source）+ 工具主窗弹窗

> 清单号 `CloseBook.538` = 轮次号 `Beta.538` · 型号 Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户原话：「删除网站导出工具，删除死代码，改为静态网站编辑器的导出源与对应的ai提示词（专业事给专业软件干），重新设计更现代的ui，取贴切名字。所有工具改为主窗内弹窗展示」

## 一、概念联网对齐（concept-web-align，先对齐再动手）

| 概念 | 权威定义（联网结论） | 本轮落点 |
|---|---|---|
| 静态网站生成器（SSG）与 Content Source | SSG（Hugo / Astro / VitePress / Eleventy 等）消费 **内容源**（Markdown + front-matter + 媒体文件夹 + 站点配置）并负责模板渲染、分页、导航、sitemap/robots 等页面生成；内容源是独立职责，不应由文档管理器再渲染一套页面 | 导出产物只保留内容源：`content/posts/<slug>.md`、`content/site.json`、`assets/media/<hash>.<ext>`、`site-manifest.json`；删除 `buildSite / theme.css / site.css / site.js / sitemap / robots / 预览页` 整条 HTML 渲染链 |
| 静态网站编辑器的内容源/配置（Sveltia CMS / Decap CMS） | Sveltia CMS 官方 Getting Started：`admin/index.html` 以普通 `<script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js">` 引入（无 `type=module`、无额外 CSS），`admin/config.yml` 配置 `backend`、`local_backend`、`media_folder`、`collections[].folder`、`fields`；本地仓库模式（Sveltia "Work with Local Repository" / Decap `npx decap-server`）可直接编辑磁盘上的内容 | 导出固定产出 `admin/config.yml`（`folder: content/posts`、`media_folder: assets/media`、frontmatter 字段模型）+ `admin/index.html`（Sveltia 官方引法），本地静态服务器打开 `/admin/index.html` 即可专业编辑 |
| 主窗内弹窗（modal dialog） | WAI-ARIA APG Dialog：`role="dialog"` + `aria-modal="true"`、可读名称（标题/aria-label）、Esc 关闭、焦点返回触发元素、破坏/丢弃操作需确认；视觉上复用全局 `.modal` 设计语言而不是另起独立窗口壳 | 所有工具改为主窗内 `Mask` + `.modal`（`role=dialog`、`aria-modal`、Esc → `Mask.requestClose` → 未保存守卫 `confirm`）；删除 `#tool` 独立工具窗、`#site-preview` 站点预览窗与相关 IPC/窗口控制器 |

> 对齐结论：按「专业事给专业软件干」重构职责边界 —— ChillDoc 负责把文档库**导成标准内容源**，静态网站编辑器负责编辑、静态网站生成器负责生成页面；本程序不再生成 HTML 站点、不再承载站点皮肤/主题/毛玻璃。

## 二、更名与职责边界

| 旧 | 新 | 说明 |
|---|---|---|
| 网站导出工具（`SiteExportPanel`） | **静态站源**（`SiteSourcePanel`，标题「静态站源」/ Static Site Source） | 只导出内容源；名字贴合「导给静态网站编辑器用的源」 |
| 网站导出交接提示词（写 HTML 站点/theme.css/site.css） | **静态站源交接提示词** | 12 节 handoff：目标 / 锁定设置 / 文档清单 / 输出布局 / 权威源与字段模型 / Sveltia·Decap 用法 / AI 建站分工 / 硬约束 / 边界 / 证据 / 停止条件 / 人机分工 |
| 工具独立窗口 `#tool` / 站点预览窗 `#site-preview` | 主窗内弹窗（`ToolsPage` 的 `Mask + .modal`） | 所有工具（MCP 合集、静态站源）在主窗内展示；弹窗宽 800px（MCP）/ 1180px（静态站源，高 88vh） |

## 三、产物布局（`buildSourceExport` 纯函数单一入口）

```
content/posts/<slug>.md        每篇文档：YAML frontmatter（generator 置前）+ 正文 HTML（图片外置相对路径）
content/site.json              站点级设置快照（title/description/navMode/withHome/withCats/showMeta/perPage + labels）
admin/config.yml               Sveltia/Decap 兼容集合配置（posts -> content/posts、media_folder=assets/media）
admin/index.html               Sveltia CMS 静态管理页（unpkg 官方 script 引法）
assets/media/<hash>.<ext>      正文 data URI 图片外置（sha256 前 16 位命名）
site-manifest.json             机器清单（schemaVersion=2、kind=content-source、docs[]、files[]、appVersion/generatedAt）
```

`content/site.json` 不再包含 `useSkin / themeKey / glass`（旧 HTML 站点参数）；`admin/config.yml` 只写编辑所需内容，**不生成 `.html` 站点页面**。

## 四、改动清单（按层）

- **删除旧网站导出与主题 token**：`electron/services/theme-tokens.js`、`site-export-inspect.js`、`SiteExportPanel.vue`、`SiteDirTree.vue`、`ToolOverlay.vue`、`ToolWindow.vue`、`SitePreviewWindow.vue`、`useToolWindow.js`、`useToolOverlays.js`、`electron/ipc/tool-window.js`；`site-export.js` 删 `buildSite / buildSitemap / buildRobots / buildThemeCss / buildSiteCss / buildSiteJs / previewSiteHtml`；MCP 工具删 `export_site / get_theme_tokens`（36→34，只读集合同步移除）。
- **新导出服务**：`site-export.js` 仅留 `buildSourceExport / postSlug / optimizeBodyHtml / extractMedia / tagsOf / navModeOf`；`site-export-source.js` 的 `buildSiteJson` 去掉皮肤/主题/毛玻璃；`site-export-prompt.js` 重写为静态站源交接提示词（12 节）；`ipc/site-export.js` 删巡检/预览窗通道，新增 `siteExport:previewSource`（内存构建，不写盘）；`preload.js` 增 `siteExportPreviewSource`，删工具窗/预览窗事件。
- **现代 UI**：新建 `SiteSourcePanel.vue`（细线分区无卡片框；左设置右导出源实时预览；底部固定操作栏：选目录/进度取消/结果打开目录/导出）；`ToolsPage.vue` 主窗弹窗（Mask + `.modal`、未保存确认、Esc、状态与未保存/已保存标识同源）；图标 `code-block → folder`（内容源目录语义）。
- **关键联动点**（feature-linkage）：面板 `load/status/dirty/saved` expose → 工具卡徽标与弹窗头部；`siteExportPreviewSource` 与 `siteExport:run` 共用 `buildFromPayload`；全局 `refresh` 重取状态并重读打开中的面板；`site.json labels.lang` 与界面语言同源；i18n tools/sys 12 语删死键/补新键，zh-TW 由 `gen-zhtw.mjs` 机械转写。
- **说明页**：`src/pages/guide-doc.js` 入口速览与「静态站源」一节更新为内容源布局；MCP 示例删旧工具。
- **契约**：删除已随功能废弃的 14 份旧契约（beta448/451/457/458/459/515/516-overlay/516-site-editor/518/520/521/525/528/535），改写 beta463/470/488/517/529/533/534 与 mcp-api/450/452/453/464/475，新增 `beta538-static-site-source-tools-modal.test.mjs` 并注册进 `scripts/run-tests.mjs`。
- **归因台账**：清理 264+ 条失效台账条目（引用已删文件/锚点的历史登记），新增 `ROUND_MODEL[538]` 与 `R538` / `R538SysI18n` / `R538ToolsI18n`。

## 五、非目标 / 不做

- 不实现 HTML 站点模板/主题/分页/sitemap/robots（交给专业静态网站生成器）；不做目录巡检与独立站点预览窗；不保留旧数据兼容层。
- 不改动文章编辑器、搜索、本地共享、MCP 的既有能力（工具数 34、只读/写入闸门不变）。
- 本轮不打包、不提交、不做 Electron 实机验证（按项目长期约束，静态校验为准）。
