# 选型评估 · CloseBook.519 · 导出网站产物接入其它静态网站编辑器的可能性

> 轮次 Beta.519（前置调研，未改业务代码），型号 deepseek-v4.1-flash。
> 用户问：「探索导出网站产物接入其它静态网站编辑器的可能性」
> 口径：联网核对 2026-12 公开资料 + 对照本仓库实际代码；不编造能力/版本数据，未核实处明确标注。

## 一、结论速览

| 问题 | 结论 |
| --- | --- |
| 现有导出物能否被主流「静态网站编辑器」**直接**接管编辑？ | **不能直接。** 主流静态站编辑器（Decap CMS、Sveltia CMS、Keystatic、TinaCMS、Front Matter CMS、Publii）是**内容源驱动**的：它们编辑 Markdown / JSON / YAML + frontmatter，再交给静态站点生成器（SSG）或渲染管线出 HTML。当前导出目录只有渲染好的成品 HTML，没有任何内容源文件。 |
| 怎么改才可接入？ | **导出时旁挂内容源**：同一次导出增产 `content/posts/<slug>.md`（frontmatter + 正文）+ `admin/config.yml`（Decap/Sveltia 兼容配置），并全部登记进 `site-manifest.json.files`。这是纯文件产出，**不向产品引入第三方依赖**。 |
| 推荐路径 | **路线 A（推荐）**：内容源旁挂 + Decap/Sveltia 兼容配置（浏览器内本地目录即可编辑）；**路线 B（可选）**：导出 SSG 内容包（Hugo/Astro 的 content 目录）；**路线 C（不推荐）**：把成品 HTML 交给 GrapesJS/Silex 类可视化页面构建器重建。 |
| 最大边界 | **单向**：外部编辑器改的是导出目录里的副本，回写到不了加密库（sql.js）；且导出后目录被外部改动，重新导出/目录巡检会按现有规则报 `untracked-file` / `file-missing`（见 §5 联动点）。 |

## 二、概念对齐（concept-web-align）

「静态网站编辑器」不是单一品类，按**内容真源**分三类，接入条件完全不同：

| 类别 | 定义（权威口径） | 代表 | 对 ChillDoc 导出物的含义 |
| --- | --- | --- | --- |
| **Git/文件型 headless CMS**（Git-based CMS） | 内容以静态 Markdown/JSON/YAML/TOML 存在仓库/目录里，无第三方数据库或 API；CMS 只负责原始数据的编辑，最终页面由你选的框架渲染（Sveltia CMS 官网「Git-based / Headless」定义） | Decap CMS、Sveltia CMS、Keystatic、TinaCMS | 编辑的对象是**内容源文件**，不是渲染产物 → 导出目录必须有内容源 |
| **本地 CMS / 本地模式** | 同一类 CMS 的本地工作流：Decap 用 `local_backend: true` + `npx decap-server`（Node 20+，默认 fs 模式，不走 Git、无鉴权仅本机 127.0.0.1）；Sveltia 用浏览器 File System Access API 直接选本地目录（Chrome/Edge，无需代理）；Front Matter CMS 是 VS Code 扩展，对本地文件夹注册内容类型后直接编辑（`frontmatter.json`，纯本地） | 同上三例 | 「单机离线」并不构成障碍：Decap 的 fs 模式 / Sveltia 的本地仓库模式 / Front Matter 都能不依赖 Git 托管 |
| **桌面整站 CMS / 可视化页面构建器** | 自带存储与主题的完整桌面产品（Publii，GPL-3.0）；或把 HTML 解析成自有组件/样式模型的可视化构建器（GrapesJS，BSD-3-Clause） | Publii、GrapesJS、Silex | 前者不能“接管一个已有 HTML 目录”（其内容模型是自有库+主题）；后者会丢掉 `buildSite` 纯函数与 `MARK`/token 模型 → 路线 C 不推荐 |

另一个已核实的事实：**Markdown 里直接嵌 HTML 不是所有 SSG 都默认渲染**——Hugo 的 Goldmark 默认 `markup.goldmark.renderer.unsafe = false`（raw HTML 不渲染），需要显式打开 `unsafe = true` 才原样输出内联 HTML。这决定「正文保真方案」的配置要求（§4）。

## 三、当前导出产物画像（证据）

| 事实 | 证据（位置） |
| --- | --- |
| 产物文件：`index.html`、分页 `index-<k>.html`、详情页 `posts/<id>-<标题>.html`、标签页 `tag-<编码>.html`（标签云模式）、`assets/theme.css`、`assets/site.css`、`assets/site.js`、外置图片 `assets/media/<sha16>.<ext>`、`sitemap.xml`/`robots.txt`（填域名才生成）、`site-manifest.json` | `electron/services/site-export.js` `buildSite`（files.push 各处） |
| 所有页面都是**成品 HTML**（`pageHtml` + `articleHtml`），目录里**没有任何 `.md`/内容 JSON** | `buildSite` 无内容源产出；`postSlug`/`postHref` 只生成 `.html` 路径 |
| 库里有 `content_html`（正文 HTML）与 `content_text`，**没有 Markdown 原文列** | `electron/db/posts.js` `getPost`、`UPDATE posts SET …content_html=?,content_text=…` |
| 元数据：`id`、`no`、`title`、`status`（published/draft/template）、`author_name`、`created_at`、`updated_at`、`rname`（大区）、`cname`（分类）、`tnames`（标签，**全角分号「；」分隔**）、`fields`（自定义字段 `{code: value}`） | `electron/db/posts.js` `getPost`；`electron/services/site-export.js` `tagsOf`/`metaHtml` |
| 正文里的 base64 图片导出时外置为 `assets/media/<sha256前16位>.<ext>`，正文 `src` 改相对路径（详情页带 `../` 前缀） | `extractMedia`、`optimizeBodyHtml`（Beta.471） |
| 机器可读身份：「是否本程序导出」= `site-manifest.json.generator === MARK`；`schemaVersion:1`、`app:'ChillDoc'`、`appVersion`、`generatedAt`、`site{…}`、`docs[{id,title,path,region,category,tags}]`、`files[]` | `site-export.js` 清单段（Beta.516/517） |
| 目录校验（`site-export-inspect.js`）：必需入口 `index.html`/`assets/site.css`/`assets/site.js`；缺失/未登记分别判 `file-missing`/`manifest-incomplete`（error）与 `untracked-file`（**warn**）；`verdict = errors.length ? 'chilldoc-drift' : 'chilldoc-ok'` | `validateManifest`、`inspectSiteDir` |
| 清理规则（`site-export-fs.js`）：`cleanStale` 只删「扩展名在 `CLEAN_EXT` 且文件头含 `MARK`」的文件 → `.md`/`.yml` **不在清理范围** | `CLEAN_EXT`、`cleanStale` |

**结论**：数据侧够用（标题/时间/分类/标签/正文都有），缺的是「内容源文件 + 外部编辑器的配置文件」这两件**派生输出**，不是新数据。

## 四、外部编辑器逐项对照（2026-12 公开资料）

| 工具 | 许可 | 内容真源 / 配置 | 本地离线可用性 | 能直接吃现有 HTML 导出吗 | 接入需 ChillDoc 产出 | 判断 |
| --- | --- | --- | --- | --- | --- | --- |
| **Decap CMS** | MIT | Markdown/YAML + `admin/config.yml`（collection/fields） | `local_backend: true` + `npx decap-server`（Node 20+，默认 `MODE=fs` 直接写盘、无需 Git；仅本机监听、**无鉴权**）；也可 Git 后端 | 否（要 `content/*.md`） | `content/posts/*.md`、`content/site.json`、`admin/config.yml`（+ `admin/index.html` 引 app，可指向本地文件） | **推荐（兼容面最大，Sveltia 可直接复用同一份 config）** |
| **Sveltia CMS** | MIT | 与 Decap 同一 `config.yml` 格式（换一行 script 即可迁移） | 本地仓库模式：浏览器 File System Access API 直接选目录（Chrome/Edge，无需代理）；单文件 JS（官方称 <250 KB gzip） | 否 | 同 Decap（一份 config 两边用） | **推荐（省掉 proxy 进程；注意浏览器限制与 0.x 版本状态）** |
| **Front Matter CMS** | MIT | VS Code 扩展；`frontmatter.json` + 内容类型；对已有内容文件夹注册后直接编辑本地 MD | **纯本地**（VS Code 内，无账号/云） | 否 | `content/posts/*.md` + 一份可选 `frontmatter.json` | **可选（面向用 VS Code 的开发者，无需起任何服务）** |
| **Keystatic** | MIT | TypeScript 配置文件 + 框架集成（Next/Astro 等）；Markdown/YAML/JSON | 本地模式但**需要框架 dev server** 承载管理界面 | 否 | 不只是内容源，还要给导出目录配一套 JS 工程 | **不优先**（对「导出目录即成品」的形态过重） |
| **TinaCMS** | Apache-2.0 | Markdown/MDX/JSON + GraphQL 内容层；需 React/Node 服务端或云 | 需服务端/框架工程 | 否 | 同上，且更重 | **不推荐**（与「单机、离线、无服务端」边界冲突） |
| **Publii** | GPL-3.0 | 完整桌面 CMS：自有数据模型 + Handlebars 主题 | 桌面应用可离线 | 未检索到「导入任意已有静态 HTML 目录」的官方能力（未实测） | — | **不作接入目标**（它是另一套完整产品，不是可接管目录的编辑器） |
| **GrapesJS / Silex 类页面构建器** | BSD-3 / AGPL-3.0 | 自有组件 JSON 模型，可解析 HTML 进入画布 | 视产品而定 | 理论可「导入 HTML」，但解析成组件/样式模型后原模板语义与类名体系易损，输出不再受 `MARK`/主题 token/清理规则约束 | 无需内容源，但会产出**第二套内容真源** | **不推荐（路线 C）** |

> 说明：许可与能力按 2026-12 检索到的公开资料归类；Sveltia 处于 0.x 公共 beta（官网/对比资料），版本行为以官方文档为准。

## 五、三条路线（含改动点与联动点）

### 路线 A（推荐）：导出旁挂内容源 + Decap/Sveltia 兼容配置

同一次 `buildSite` 额外产出（开关控制，如导出选项 `withContentSource`）：

```
<导出目录>/
  index.html / posts/*.html / tag-*.html / assets/...        ← 现有成品页面（不动）
  site-manifest.json                                          ← files[] 追加登记下面这些新文件
  content/
    site.json                                                 ← 站点级：title/desc/navMode/themeKey/glass/perPage/labels
    posts/<postSlug>.md                                       ← 每篇文档一份（slug 与 posts/<postSlug>.html 一一对应）
  admin/
    index.html                                                ← 引 Decap 或 Sveltia 的 app（可用本地文件或 CDN，离线场景需本地化）
    config.yml                                                ← collections: posts（folder: content/posts）+ 字段定义
```

单篇内容源示意（frontmatter 字段全部来自既有 `db.getPost`，无新数据）：

```md
---
id: "12"
title: "示例文档"
slug: "12-示例文档"
date: "2026-01-02T03:04:05.000Z"      # created_at
updated: "2026-02-03T04:05:06.000Z"   # updated_at
status: "published"                   # published / draft / template
author: "作者名"
region: "大区"
category: "分类"
tags: ["标签一", "标签二"]             # tnames 按全角「；」拆分
order: 3                              # no
fields: { 自定义字段码: "值" }         # post_fields（code → value）
---

<!-- 正文：方案 A1 保真（原 HTML 块）或 A2 转 Markdown -->
<div class="body"> …原始正文 HTML（图片 src 指向外链化后的 assets/media/…）… </div>
```

- **正文保真两选一（需拍板）**：
  - **A1 保真**：正文原样放 HTML。多数 Markdown 允许内联 HTML 块，但 **Hugo 必须 `markup.goldmark.renderer.unsafe = true`** 才渲染（官方配置文档已核实）；Decap/Sveltia 的 markdown widget 能存能改文本，富文本体验差。
  - **A2 转 Markdown**：需要「HTML→Markdown」转换（`turndown` 类实现或自研），表格/内联样式/自定义属性/`data:` 等会**降级**；但换来外部编辑器的富文本与 SSG 原生渲染。建议转换后保留原 HTML 作为 `<details>` 折叠区或以 `content_html` 备份字段。
- **必改的联动点（feature-linkage 逐条）**：
  1. `site-manifest.json.files` 必须包含 `content/**`、`admin/**`，否则 `inspectSiteDir` 报 `untracked-file`（warn）；
  2. `docs[].path` 指向的仍是 `posts/*.html`（不动）；可另加 `docs[].source` 指向 `content/posts/<slug>.md` 便于外部编辑器映射；
  3. **重导出与外部修改的冲突策略**：`cleanStale` 不碰 `.md/.yml`（不在 `CLEAN_EXT`、无 `MARK`）——外部编辑器改过的 `.md` 在「再次导出」时会被新生成内容**覆盖**还是**保留**，必须定义；若外部编辑器**新增**文档，下次导出后该文件成为无主文件（inspect 仍只报 warn，`cleanStale` 不清理），需约定「保留外部新增 / 导出前提示」；
  4. **图片路径**：导出时图片在 `assets/media/`；`content/posts/<slug>.md` 相对它要写 `../../assets/media/…`，而 Decap/Sveltia 的 `public_folder` 通常以 `/` 开头映射站点根——要么 `public_folder: /assets/media` 让外部编辑器用根路径，要么内容源里保留相对路径并说明由外部侧自行解析；
  5. **版本/日期戳语义**：`site-manifest.appVersion/generatedAt` 与页脚 `ChillDoc v… · YYYY-MM-DD` 只说明「首次导出」；外部编辑器重建 HTML 后该戳不会自动更新（外部侧没有本程序的 `siteStamp`），需在文档/说明里讲清，避免被误当成本程序后续版本；
  6. **安全/许可**：`admin/index.html` 若引 CDN 脚本在离线环境不可用（需提供本地副本或说明）；`config.yml` 不含任何令牌/本机绝对路径；导出目录不再只有本程序产物，需在「目录编辑器」的识别结论旁注明「本目录另有外部编辑器可写内容源」。

### 路线 B（可选）：导出 SSG 内容包（Hugo / Astro / Eleventy）

- 只导出 `content/posts/*.md` + frontmatter（+ 一份示例 `hugo.toml` 片段/`content.config` 说明），**不带** ChillDoc 的模板与主题。
- 适用：用户希望把内容长期交给 Hugo/Astro 等 SSG 维护，用其生态的主题/插件。
- 代价：本程序的皮肤（`theme.css` 主题 token、毛玻璃、`site.css` 布局、`site.js`、`MARK` 清理、页脚版本戳）**全部不带过去**，站点外观会分叉；适合「内容迁移」而非「同一站点的编辑增强」。

### 路线 C（不推荐）：把成品 HTML 交给可视化页面构建器

- GrapesJS 可解析 HTML 进画布，但产出是它自己的组件/样式模型再导出 HTML——等于把 `buildSite` 的纯函数输出「拆了重搭」。
- 破坏点：`MARK`/清理保护/主题 token 单一来源/目录巡检标准全部失效；再次回到 ChillDoc「可视化目录编辑器」时会被判 drift 或外部产物。
- 仅当未来做「自由拖拽自定义落地页」时另立项，不属本轮接入范畴。

## 六、字段映射表（ChillDoc → frontmatter，路线 A/B 共用）

| 来源（`db.getPost` 等） | frontmatter 字段 | 说明 |
| --- | --- | --- |
| `id` | `id` | 字符串；同时进 slug 前缀保证唯一 |
| `title` | `title` | — |
| `created_at` | `date` | ISO 字符串原样 |
| `updated_at` | `updated` | — |
| `status` | `status` | `draft`/`template` 外部侧可映射为草稿；当前导出默认只含 `published`（`includeDrafts` 才含） |
| `author_name` | `author` | 可为空 |
| `rname` | `region` | 可为空 |
| `cname` | `category` | 可为空 |
| `tnames`（全角「；」分隔） | `tags[]` | `split('；').map(trim).filter(Boolean)`，与 `tagsOf()` 同口径 |
| `no` | `order` | 序号 |
| `fields`（`{code: value}`） | `fields`（对象） | 自定义字段原样嵌套 |
| `content_html` | `body` | A1：HTML 原样；A2：转换后的 Markdown |
| `assets/media/<hash>.<ext>` | 正文图片引用 | 路径按 route 规则调整（§5 联动点 4） |

## 七、如果将来实施：最小切片与验收建议

- **最小切片（建议先做）**：导出选项开 `withContentSource` → 产出 `content/posts/*.md` + `content/site.json` + `admin/config.yml` + `admin/index.html`；`manifest.files` 登记全部新文件；不改现有 HTML 产物与清理规则（先「重导出覆盖同名 .md」并在确认框提示）。
- **建议新增契约**（未来轮次）：`content/` 文件数 = `docs[]` 篇数；每篇 md frontmatter 字段齐全且 `tags` 与 `tagsOf` 同口径；`site-manifest.files` 含全部新文件；`inspectSiteDir` 在带内容源的目录上仍 `chilldoc-ok`；`.md/.yml` 的 `.gitignore`/清理策略断言。
- **不做**：不把 Decap/Sveltia 的 JS 打包进 Electron 渲染层（它们运行在浏览器，不是本程序 UI）；不给导出目录写任何令牌/本机路径；不改加密库存储格式。

## 八、决策点（需产品拍板，各有明确取舍）

1. **接入目标**：Decap/Sveltia 兼容配置（一份 config 两边用，浏览器打开 `admin/index.html`）为主；Front Matter（VS Code）作可选附赠（同一份 md 即可，不需要额外成本）；SSG 内容包（Hugo/Astro）另行立项。
2. **正文策略**：A1 保真保留 HTML（要求外部侧 `unsafe=true`）vs A2 转 Markdown（编辑体验好、有保真损失）。建议默认 A1，转换作为可选开关。
3. **单向边界**：接受「导出目录是副本、外部编辑不回写加密库」；若未来要回写，需单独设计「外部内容源导入器」（验密、审计、版本、冲突合并），不在本轮。

## 九、限制与未核实项

- 本轮仅做代码静态核对 + 公开资料检索，**未实机导出、未用任何外部编辑器实际打开验证**；Decap/Sveltia/Front Matter 的具体字段控件名与行为以各自当前官方文档为准。
- Sveltia CMS 处于 0.x 公共 beta（资料所述），商用前需以最新版本自测；其本地模式依赖 File System Access API（Chrome/Edge），Firefox/Safari 不支持（资料所述）。
- Publii 是否支持导入任意已有 HTML 目录未核实到官方能力，本文不据此下结论。
- 未新增/修改任何业务代码、未加测试、未打包。

## 十、参考来源（2026-12 核对）

- Decap CMS：本地仓库代理 `local_backend` / `decap-server` — https://decapcms.org/docs/decap-proxy 、https://www.npmjs.com/package/decap-server
- Decap CMS：配置项（media_folder/public_folder/collections）— https://decapcms.org/docs/configuration-options/
- Sveltia CMS 官网（Git-based headless CMS 定义、本地仓库免代理、单文件体积）— https://sveltiacms.app/en/
- Sveltia 本地仓库模式（File System Access API，Chrome/Edge）— 社区本地开发指南 https://github.com/mps-team-cn/Multiple_personality_system_wiki/blob/main/docs/dev/LOCAL_DEV_SERVER.md
- Front Matter CMS（VS Code 扩展、`frontmatter.json`、注册内容文件夹）— https://beta.frontmatter.codes/docs/ssg-and-frameworks/hugo-configuration
- Hugo 标记配置：`markup.goldmark.renderer.unsafe` 默认 false（raw HTML 默认不渲染）— https://gohugo.io/configuration/markup/
- Keystatic/Tina 对比（许可、本地/框架依赖）— https://selfhostindex.com/compare/keystatic-vs-tina-cms 、https://zairalabs.ai/guide/compare/sveltia-cms-vs-tinacms-oss
- 本仓库证据：`electron/services/site-export.js`、`electron/services/site-export-fs.js`、`electron/services/site-export-inspect.js`、`electron/services/site-export-data.js`、`electron/db/posts.js`

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.519（Beta.519）· 导出产物接入外部静态网站编辑器可行性评估：联网核对 Decap/Sveltia/Keystatic/Tina/Front Matter/Publii/GrapesJS 与 Hugo raw HTML 规则，对照本站导出实现给出「纯 HTML 不能直连、旁挂内容源（路线 A）可行、SSG 包可选、HTML 构建器不推荐」的结论与联动点清单；仅新增本文档，未改业务代码。
