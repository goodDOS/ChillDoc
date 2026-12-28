# 规格 · CloseBook.520 · 标签栏保存标识与网站导出形态（对接外部静态网站编辑器）

> 轮次 Beta.520，型号 deepseek-v4.1-flash。
> 用户原话（2026-12-16）：「标签栏卡片要有改动未保存/已保存的标识，网站导出添加多种形态选项」
> 口径确认：用户进一步指明形态选项的方向为「对接外部静态网站编辑器」（承上一轮 `docs/选型评估-CloseBook.519-导出产物接入静态网站编辑器.md` 路线 A）。

## 一、概念对齐（concept-web-align）

| 概念 | 权威语义（参考） | 本实现决策 |
|---|---|---|
| 保存状态标识（dirty/saved indicator） | 编辑器/浏览器标签的保存态指示：有未保存改动显示未保存（dirty），保存后转为已保存（clean/saved）。状态与文档数据分离、单一来源派生 | 沿用 Beta.516 `dirty.js`（按 Tab 的脏态单一来源）扩展 `saved` 字段与 `tabSaveState(tab)`：「有改动 → 未保存」「无改动且已持久化 → 已保存」「非文档页/未持久化空白新文档 → 不显示」 |
| Git/文件型 headless CMS 内容源 | Sveltia CMS 官方文档：`admin/index.html` + `admin/config.yml`（collection `folder: /content/posts`、`fields` 含 title/date/body 等）+ `content/posts/*.md`（frontmatter + 正文）；官方 script 为 `https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js`（不带 `type="module"`、不需要额外 CSS）；本地目录模式用浏览器 File System Access API（Chromium） | 导出形态 `site-source`/`source` 生成 `content/posts/*.md` + `content/site.json` + `admin/config.yml` + `admin/index.html`，配置与 Sveltia/Decap 兼容（`local_backend: true` 供 Decap 本地代理，`backend` 为占位 GitHub 配置） |
| 导出形态（output form） | 同一份数据可有多种交付形态：成品站点（HTML）/ 成品站点 + 可编辑内容源 / 仅内容源 | `exportForm`: `site`（默认）/ `site-source` / `source`；贯穿 IPC、MCP、方案、提示词、清单、目录巡检、清理规则 |
| Markdown 内嵌 HTML | CommonMark 允许内联 HTML 块；Hugo Goldmark 默认 `unsafe=false` 不渲染（需 `unsafe=true`），Sveltia/Decap 的 markdown widget 按文本保存 | 正文保真优先：正文原样保留 HTML（`content_html`，图片相对路径重写为 `../../assets/media/…`），不做 HTML→Markdown 有损转换 |

## 二、需求 1：标签栏卡片「未保存 / 已保存」标识

1. 文档标签（`tab.page === 'post'`）显示保存态徽标：
   - `tab.dirty === true` → 「未保存」（`shell.tabDirty`，warn 徽标）；
   - 无改动且该标签内容已持久化（`tab.saved === true`）→ 「已保存」（`shell.tabSaved`，ok 徽标）；
   - 非文档标签（首页/设置/工具/分区等）与未持久化的空白新文档 → 不显示。
2. 两态互斥；复用全局 `.badge` 语义色 + Beta.419 形状双编码（未保存=三角，已保存=对勾），不靠颜色单独表意。
3. 溢出下拉列表（全部标签页）同样显示徽标。
4. 数据：`createTab` 增 `saved: false`；`applyTabEntry` 换页时重置 `saved=false`；`dirty.js` 增 `markTabSaved(tabId)` 与 `tabSaveState(tab)`；PostView `load()` 成功载入已存在文档时调用 `markTabSaved`（保存成功后 `doSave`→`load(r.id)` 自动落为已保存）。

## 三、需求 2：网站导出「导出形态」选项（对接外部静态网站编辑器）

### 3.1 形态枚举（`opts.exportForm`，默认 `site`）

| 值 | UI | 产物 |
|---|---|---|
| `site` | 完整站点（HTML） | 现状不变：HTML 页面 + `assets/theme.css|site.css|site.js` + `assets/media/*` + sitemap/robots + `site-manifest.json` |
| `site-source` | 站点 + 内容源 | 上述完整站点 **+** `content/posts/<slug>.md`、`content/site.json`、`admin/config.yml`、`admin/index.html` |
| `source` | 仅内容源 | 只产 `content/posts/<slug>.md`、`content/site.json`、`admin/config.yml`、`admin/index.html`、`assets/media/*`（正文引用的图片）+ `site-manifest.json`；**不产** HTML 页面与站点 CSS/JS |

### 3.2 内容源文件规格（单一来源模块 `electron/services/site-export-source.js`，纯函数）

- `content/posts/<postSlug>.md`：YAML frontmatter（JSON 兼容的 YAML 标量，全部来自既有 `getPost` 字段）+ 正文 HTML（`content_html`，base64 图片已外置为 `assets/media/`，相对路径前缀 `../../`）。
  - frontmatter 键：`id`、`title`、`slug`、`date`（created_at）、`updated`（updated_at）、`status`、`author`、`region`、`category`、`tags`（按全角「；」拆分，与 `tagsOf` 同口径）、`order`（no）、`fields`（自定义字段对象）、`generator`（= `MARK`）。
- `content/site.json`：`generator`、`app`、`appVersion`、`generatedAt`、`site{title,description,navMode,useSkin,themeKey,glass,withHome,withCats,showMeta,perPage}`、`labels{lang,skip,uncategorized,footer,tagArchive}`。
- `admin/config.yml`：Sveltia/Decap 兼容配置：`backend{name,repo,branch}`、`local_backend: true`、`media_folder: assets/media`、`public_folder: /assets/media`、`collections[posts]`（`folder: content/posts`、`extension: md`、`format: frontmatter`、字段：title/date/updated/status/author/region/category/tags/order/body）。
- `admin/index.html`：Sveltia CMS 官方引法（`<script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js"></script>`，无 `type=module`、无额外 CSS）；首部含 `MARK` 注释与开启说明。

### 3.3 清单 / 巡检 / 清理联动

- `site-manifest.json` 增 `form`（`'site' | 'site-source' | 'source'`）；`site-source`/`source` 时增 `contentSource{format,postsDir,admin,config}`；`docs[]` 在含内容源时增 `source: 'content/posts/<slug>.md'`；`source` 形态下 `docs[].path` = md 路径（无 HTML 页）。
- `site-export-inspect.validateManifest`：按 `form` 决定必需入口——`source` 需 `content/site.json` + `admin/config.yml`；其余仍为 `index.html` + `assets/site.css` + `assets/site.js`（缺 `form` 字段按 `site` 处理，向后兼容）。
- `site-export-fs`：`CLEAN_EXT` 补 `.md/.yml/.yaml`；`cleanStale` 递归白名单补 `content`、`content/posts`、`admin`（只删带 `MARK` 的旧文件）。
- `previewSiteHtml` 强制 `exportForm:'site'`（网页预览只预览 HTML 站点形态）。
- IPC `siteExport:run` 返回 `form`；`source` 形态 `entry` 为空串；UI 在 `source` 形态禁用「独立窗口预览」与结果区「预览站点」。
- MCP `export_site`：`opts.exportForm` 透传，返回 `form`；`entry` 在 source 形态为空串；`opts` 描述补 `exportForm` 说明。
- 交接提示词 `site-export-prompt`：Locked settings 增 `Export form` 行；LAYOUT 增内容源四行说明。
- 面板 `cfg.exportForm` 进 `CFG_DEFAULTS`（方案保存/载入/脏态快照自动覆盖）、`exportFormOptions`、顶部下拉 + hint。

## 四、涉及文件

- 标签栏：`src/components/TabBar.vue`、`src/styles/tabs.css`、`src/store/modules/dirty.js`、`src/store/modules/tabs.js`、`src/store.js`、`src/pages/PostView.vue`
- 导出形态：`electron/services/site-export-source.js`（新建）、`electron/services/site-export.js`、`electron/services/site-export-fs.js`、`electron/services/site-export-inspect.js`、`electron/services/site-export-prompt.js`、`electron/ipc/site-export.js`、`electron/api/tools.js`、`src/components/tools/SiteExportPanel.vue`
- i18n：`src/i18n/parts/shell.*.js`（+`tabSaved`）、`src/i18n/parts/tools.*.js`（+6 键），zh-TW 由 `gen-zhtw` 转写
- 台账/契约/文档：`attribution-ledger.mjs`（ROUND_MODEL[520]+R520）、`electron/verify/beta520-tab-state-export-form.test.mjs`、`scripts/run-tests.mjs`、本规格、`验收清单-CloseBook.520-…`

## 五、验收标准

1. `tabSaveState` 四态判据（非文档页空/脏=unsaved/已持久化且无改动=saved/空白新文档空）；TabBar 与溢出列表都渲染徽标；`shell.tabSaved` 12 语存在。
2. `buildSite` 三种形态产物断言：`site` 与旧行为一致（文件集合不变）；`site-source` = `site` + 4 类内容源；`source` 无 HTML 页、无 site.css/js。
3. 内容源：frontmatter 键齐全、`tags` 与 `tagsOf` 同口径、`generator` 含 `MARK`、正文图片路径 `../../assets/media/…`；`admin/config.yml` 含 `folder: content/posts`、`widget: markdown`、`media_folder`；`admin/index.html` 含官方 Sveltia script 且无 `type="module"`。
4. `manifest.form/contentSource/docs[].source` 正确；`manifest.files.length === built.files.length`。
5. 巡检：`source` 形态目录 `chilldoc-ok`；缺 `content/site.json` → drift；旧清单无 `form` 仍按 `site` 校验。
6. 清理：`CLEAN_EXT` 含 `.md/.yml`，`cleanStale` 递归白名单覆盖 `content/posts`、`admin`。
7. UI：`CFG_DEFAULTS.exportForm='site'`、三选项、source 形态禁用独立预览、结果区隐藏「预览站点」。
8. 台账 R520 / 归因门禁 / `standardize` / `npm test` / `lint` / `build` 全通过。

## 六、非目标

- 不做 HTML→Markdown 转换（正文保真保留 HTML；转换留给后续按需）。
- 不内嵌 Sveltia/Decap 的 JS 到 Electron 渲染层；不向导出目录写任何令牌/本机路径。
- 不出图形/版式形态（本轮确认的口径是「对接外部静态网站编辑器」的导出产物形态）。
- 不实现「外部编辑后回写加密库」的导入器（单向导出，回写属后续单独立项）。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.520（Beta.520）· 规格：标签栏保存标识（dirty.js 单一来源 + TabBar 徽标）+ 导出形态（site/site-source/source，内容源对接 Sveltia/Decap 本地编辑）。
