# 功能缺口 · CloseBook.515 · MCP 工具 / 网站导出工具「还有哪些需要补完」

> 轮次 Beta.515，型号 deepseek-v4.1-flash。对应问题：「mcp工具、网站导出工具还有哪些功能需要补完？」
> 口径：只列**现状代码里确实没有 / 不完整**的能力，每条给证据位置与补完方式；不把「已实现」写成缺口。
> 本轮（Beta.515）已随 UI 重构顺手修掉的联动项单独标 ★，不计入待补。

## 一、MCP 工具

### 已具备（盘点基线，不重复做）

- 36 个 MCP 工具（`electron/api/tools.js`）：文档搜索/读取/增删改/回收站/版本/合并、分区/分类/标签/字段/便签/提醒 CRUD、主题 token 读取、`export_site`、`ui_navigate`/`ui_open_post`/`ui_controls`/`ui_click` 远程界面操作。
- 安全门：仅 127.0.0.1、Bearer 令牌、Host/Origin 校验、写通道归属 + 暂停/终止、删除类一次性确认票、AI 专用操作码、审计。
- 接入管理：启停开关、令牌复制/重置、13 个客户端配置片段（WorkBuddy/Codex/Cursor/Claude/VS Code/DSH…）、全权身份只读说明、工作浮窗（身份/日志/控制）。
- 接入方身份：`mcp-peer` 解析 header > clientInfo > UA 兜底，`tool`/`declared` 快照（Beta.513/514）。
- ★ 本轮已修：工具面板的接入方/模型展示与工作浮窗同源（`tool || program`、`declared`）；`apiDesc`/`apiLimitBody`/`apiConfigTip`/`fullIdentityTip` 过时文案。

### 待补功能（按优先级）

| 优先级 | 缺口 | 现状证据 | 补完建议 |
| --- | --- | --- | --- |
| **P1** | **端口不可自定义 / 冲突只看 toast**：`server.getConfig()` 读取 `mcp-config.json` 的 `port`，端口被占自动顺延并落盘（`server.js start()`），但没有任何 IPC / UI 可查看或修改端口；顺延后客户端配置需重新复制，用户不知情。 | `electron/api/server.js`（`getConfig` / `start`）、`electron/ipc/api.js`（无 setPort 通道）、`ApiSection.vue`（只显示只读端点） | 工具面板「高级」区提供端口输入（1–65535，保存即重启服务并提示新地址），冲突时给明确错误（而非自动顺延后静默变化）；同步更新端点展示与配置片段。 |
| **P1** | **无连接自检 / 测试按钮**：面板只有 running 徽标；服务是否真正可达、令牌是否有效、当前账户是否登录/锁定、写通道是否暂停，只能等 AI 客户端报错。 | `ApiSection.vue` 无自检动作；`server.status()` 只回字段 | 加「自检」按钮：主进程内做一轮检查（回环端口 / `initialize` 回包 / 令牌校验 / 账户登录态 / 写通道 owner+paused / 工具数），以清单展示每项通过/失败与修复提示。 |
| **P1** | **工具清单与权限边界不可见**：36 个工具（只读/写/删/需确认票/UI 远程操作）只存在于 `tools/list` 与代码，工具面板没有「AI 现在能做什么」的只读目录，用户无法核对最小权限。 | `electron/api/tools.js` `TOOLS`、`NEEDS_CONFIRM`；`ApiSection.vue` 仅有泛化文字说明 | 面板加只读「工具目录」：按 只读 / 写入 / 删除（需确认票） / 界面操作 分组，显示启用条件（是否需 AI 码），数据从 `TOOLS` 与 `NEEDS_CONFIRM` 派生，不手抄清单。 |
| **P1** | **MCP 调用记录与审计筛选缺失**：工作浮窗只滚动当日运行日志（刷新读当天日志）；工具面板没有本会话「谁在何时调了什么、耗时、成功/失败」列表，也无按 `source=mcp` 的审计快捷入口。 | `McpWorkFloat.vue`（日志区取 `A.logRead`）、`electron/api/server.js auditCall` 写审计但无专用消费入口 | 面板加「最近调用」区（主进程内存环形缓冲或从审计/日志按 source 过滤）与「查看审计」直达入口；排查类问题（如 list_fields 空返回）不再靠人工开调试日志 grep。 |
| **P1** | **写入通道状态未在工具面板显示**：暂停/恢复/终止只在工作浮窗底部（`McpWorkFloat.vue`）；工具面板只显示 running/stopped，不知道当前 `owner/paused`，容易误以为「运行中就能写」。 | `ipc/api.js` 有 `api:writeChannelStatus`，仅 `McpWorkFloat` 消费；`ApiSection.vue` 未调用 | 工具面板状态块读同一 `api:writeChannelStatus` 快照，显示「归属人/AI · 已暂停/可写」并给快捷暂停/恢复动作（与浮窗同源，不另起状态）。 |
| **P2** | **单令牌、无会话/权限分级**：只有一枚账户级令牌，不能给不同客户端发独立令牌、限制只读/可写或设置过期；`mcp-peer` 只保留最近一个接入方快照，无法查看并发连接/会话列表。 | `electron/services/api-token.js`（单文件）、`electron/services/mcp-peer.js`（单 `state` 对象） | 若有多客户端隔离需求：多令牌表（名称/权限档/过期/吊销）+ 会话列表；属安全模型改动，建议先确认需求再立项，勿在本轮 UI 层假造。 |
| **P2** | **客户端配置不能一键写入/打开目录**：13 个客户端只生成文本供复制；不显示目标配置文件是否存在，也不提供「打开配置目录」或写入建议。 | `electron/services/mcp-config.js`（只返回 text/note）、`ApiSection.vue` 只有复制按钮 | 先加只读「文件是否存在」与「打开所在目录」（复用主进程 shell.openPath，需新增窄 IPC），写入配置文件风险较高可后置并加确认。 |
| **P2** | **模型字段长期「未声明」缺引导**：MCP 协议本身不带模型字段，当前依赖 AI 自报（`instructions` 已有 `mcpSelfIntro`），但实际多数客户端不填 `x-mcp-model`，面板永远显示未声明。 | `mcp.js` initialize instructions、`mcp-peer.parse`（只读 `x-mcp-model`/`_meta.model`） | 在客户端配置/面板里明确「模型声明方式」（如 WorkBuddy 侧自定义 header `x-mcp-model` 的填法）；不改「绝不猜模型」原则。 |

## 二、网站导出工具

### 已具备（盘点基线）

- 纯函数生成：语义化 HTML、meta/OG/canonical、sitemap/robots（有域名时）、响应式、prefers-reduced-motion、skip link、图片外置 `assets/media`、分页、首页/详情路径模型、渐进增强 JS。
- 皮肤：主题 key → 主进程从 `themes.css` 现场解析全量 token 写 `theme.css`（按 site.css 引用裁剪，`themeKeys` 可覆盖全量）。
- 范围：全库 / 选中文档树 / 单篇（`site-export-data.loadPosts`，IPC 与 MCP `export_site` 共用）。
- 导航：平铺 / 按分类 / 按分区 / 标签云（含 `tag-*.html` 聚合页）。
- 方案存取（`site-export-plans.json`）、交接提示词生成/复制/保存 `.md`、写入清理旧生成文件（MARK 判定）。
- ★ 本轮已改：面板 UI/排版重构、输入框统一 `.input`、方案项与底部执行区、提示词图标 `star → message`。

### 待补功能（按优先级）

| 优先级 | 缺口 | 现状证据 | 补完建议 |
| --- | --- | --- | --- |
| **P1** | **主题色 / 字体自定义 UI 缺失（服务端仍支持）**：`buildThemeCss` 仍吃 `opts.accent` / `opts.fontBody` / `opts.fontHeading`，提示词也列这些字段，但 Beta.464 把该表单删了；现在用户只能选整套皮肤，不能覆盖站点主色/字体。 | `electron/services/site-export.js` 162–171、`site-export-prompt.js` 表格；`SiteExportPanel.vue` 无对应控件（beta464 契约锁「模板不含 cfg.accent/fontBody/fontHeading」） | 以「外观 → 高级覆盖（折叠）」形式恢复三项：默认空=跟随皮肤，填写才覆盖；同时把 beta464 的旧断言按新需求改写，并在提示词/导出里保证同源。 |
| **P1** | **导出后无结果摘要 / 打开导出目录 / 预览**：`runExport` 只 toast「已导出到…」；IPC 返回 `{outDir,count,files,removed}` 未被界面消费；没有「打开导出目录」按钮，也不能一键用浏览器预览 `index.html`；批量导出后用户要自己去文件管理器找。 | `SiteExportPanel.vue runExport`（只 `toastOk`）、`electron/ipc/site-export.js` 返回结果、无 shell.openPath 窄 IPC | 增加导出结果区（篇数/文件数/清理旧文件数/入口路径）+「打开导出目录」「预览站点」按钮（主进程 `shell.openPath`，沿用 runlog 打开目录的既有做法）；失败时保留错误原因与重试。 |
| **P1** | **草稿/模板范围口径不一致**：`loadPosts('all'/'ids')` 走 `db.postsWithFields({})`（默认仅 published），但 `scope='one'` 及按 id 的 `ids` 用 `db.getPost` 不校验 status → AI 传草稿 id 可导出草稿/模板；UI 树只列已发布，用户无从得知。 | `electron/services/site-export-data.js` 14–36、`electron/db/posts.js` `buildWhere`（默认 `status='published'`） | 在 `loadPosts` 统一状态过滤（默认仅已发布；如需导出草稿则提供显式开关 `includeDrafts` 并在 UI/提示词/MCP 参数同源标注），补单测锁三种 scope。 |
| **P1** | **大批量导出无进度/取消**：一次 IPC 同步生成全部文件（含正文 base64 图片提取外置），界面只有按钮文案「正在导出…」；几百篇/大图时无阶段反馈、无法取消。 | `electron/ipc/site-export.js` `siteExport:run`、`site-export.js buildSite`、`site-export-fs.js` | 至少加阶段进度事件（取数→拼页面→写媒体→写 HTML→清理）与导出篇数/当前文件名提示；如需取消可走 Abort/任务 id。 |
| **P2** | **方案管理偏简**：方案不保存输出目录 `outDir`；无重命名/覆盖确认；删除无二次确认（与业务数据删除需验密的规矩不同层级，但误删方案会丢配置）。 | `SiteExportPanel.vue currentConfig()`（无 outDir）、`ipc/site-export.js` save/list/load/delete | 方案内保存 `outDir`（可选），删除加轻量确认，方案名可重命名/覆盖提示。 |
| **P2** | **站点增值能力未覆盖**：无 RSS/Atom、无 404 页、无暗色模式切换（仅单一皮肤 token）、无站内搜索；导出后没有自动断链/资源自检报告（提示词却要求 AI 报告）。 | `electron/services/site-export.js` 文件清单（无 feed/404/search）、`site-export-prompt.js` 第 1 节要求 broken-link self-check | 按优先补 RSS + 404 + 导出后自检摘要（检查所有相对链接/media 是否存在、统计条目数）；暗色/搜索作为独立需求评估成本。 |
| **P2** | **部分输入缺少校验/辅助**：favicon 只收 URL 不支持本地文件选择/生成；`analytics`/`customHead` 只有 `</head>` 防提前闭合，不提示脚本合法性；`domain` 未校验 URL 格式（只去尾斜杠拼绝对地址）。 | `site-export.js` `safeHead/safeAnalytics/absUrl`；`SiteExportPanel.vue` 纯文本框 | 加 favicon 本地文件选择（转 base64/复制到 assets）、domain 格式即时校验（非法时提示但不阻断），head/analytics 给示例占位与说明。 |

## 三、建议排序（若只做下一轮）

1. **MCP：连接自检 + 写入通道状态显示 + 端口可配置**（把「看不见的状态」变成可见可操作，直接减少排障成本）。
2. **网站导出：导出结果摘要 + 打开目录/预览 + 草稿口径统一**（导出闭环与数据一致性，风险低、收益直接）。
3. **两边共同的「工具目录/调用记录」**（MCP 工具清单可视化 + 最近调用；网站导出断链自检摘要），把黑盒变透明。
4. 主题色/字体高级覆盖、方案增强、RSS/404 等增量能力再做。

> 以上均为基于当前仓库代码的静态核对结论；未实现项未在本轮偷偷加进 UI（遵守「主题只改色」与 beta464 既有契约，待用户拍板后单轮推进）。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 功能缺口盘点：对照 electron/api/tools.js、server.js、ipc/api.js、services/site-export*.js 与现有面板源码逐项核对。
