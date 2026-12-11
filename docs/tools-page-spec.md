# 规格：工具页 + 网站导出工具（Beta.448）

> 用户原话（2026-12-03）：「新增#工具#页面，把MCP功能移进去，并新增网站导出工具，可以根据极优网站标准把文档结构导出为完整网站，可选套用当前程序皮肤，该可自定义的都提供自定义，工具ui设计要对齐当前设计」
> 状态：规格已确认（AskUserQuestion 四问），进入实施。

## 1. 三件事

1. **新增「工具」页**（`store.page === 'tools'`），侧栏可导航。
2. **MCP 功能从设置页完全移走** → 工具页。含本地接口开关/Token/客户端配置 + AI 专用操作码（后者存在的唯一理由就是该接口，一并迁移）。审计 source 从 `settings` 改中性。
3. **新增网站导出工具**：按「极优网站标准」把文档结构导出为完整静态网站。

## 2. 已联网对齐的概念

**极优网站标准**（Google Core Web Vitals + SEO + 无障碍 + 响应式）：
- LCP ≤ 2.5s：关键 CSS 内联、图片懒加载（首屏除外）、无渲染阻塞框架
- INP ≤ 200ms：纯静态 HTML、无重型 JS
- CLS ≤ 0.1：图片必带 width/height、字体 font-display:swap
- SEO：语义化标签（header/nav/main/article/section/footer）、`<title>`/`<meta description>`、canonical、og 标签、规范 heading 层级
- 无障碍：alt 文本、aria-label、足够对比度、skip link
- 响应式：viewport meta + 媒体查询

来源：web.dev / Google Search Central 的 Core Web Vitals 官方文档（LCP/INP/CLS 三指标，75 分位达标）。

## 3. 规格确认结果（AskUserQuestion）

| 决策点 | 用户选择 |
|---|---|
| 导出范围 | **三者均可**：整库 / 选一批 / 单篇；且**方案可保存、载入后继续编辑** |
| 皮肤套用 | **勾选框 + 可选主题**：默认套当前主题，可关闭走中立默认；主题下拉可任选 9 套 |
| 自定义项 | **全开放**：①站点标题+描述 ②站点结构开关 ③SEO与统计 ④主题色+字体 |
| MCP 迁移 | **完全移走**：设置页删除，只在工具页保留 |

## 4. 网站导出工具规格

### 4.1 导出范围（`scope`）
- `all`：全库（按当前可见/可写范围，`db.listPosts`）
- `ids`：勾选的一批（工具页内多选列表）
- `one`：单篇

### 4.2 方案持久化（`siteExport:plan` IPC）
- 保存：把配置（scope/选中 id/各自定义项/皮肤设置）序列化到数据目录 `site-export-plans.json`
- 载入：列出已存方案，加载回表单继续编辑
- 多方案：按名称存储，可覆盖/删除

### 4.3 皮肤（`skin`）
- `useSkin: boolean`（默认 true）
- `theme: key | 'current'`（默认 current = 当前主题）
- Beta.458 起套用时不内联：主进程从 `src/styles/themes.css` 现场解析该主题 token，写入独立 `assets/theme.css`（最先加载）；不套用走中立 token。前端只传 theme key，不再手抄 8 项白名单。
- Beta.459 起 `theme.css` 默认只写 `site.css` 实际 `var()` 引用的 token（usage analysis，体积最小；核心 8 项为 safelist 保底）；`opts.themeKeys` 可覆盖：数组=手动指定保留集，`'all'`/`'*'`=全量。AI 侧 `export_site({ theme, opts: { themeKeys } })` 同口径；`get_theme_tokens` 与导出共用同一份 CSS 解析实现。

### 4.4 自定义项（四类）
1. `siteTitle` / `siteDesc` — 站点标题与描述
2. 结构开关：`withHome`（生成首页）/`withCats`（按分类分组导航）/`perPage`（每页篇数）/`showMeta`（显示作者/时间/标签）
3. SEO/统计：`favicon`(URL或base64)/`domain`(canonical)/`analytics`(统计脚本位)/`customHead`(自定义 head 代码)
4. 主题色+字体：`accent` / `fontBody` / `fontHeading`

### 4.5 站点输出结构
```
<输出目录>/
  index.html          首页（scope=all/ids 且 withHome）
  posts/<slug>.html   每篇详情（语义化 article + 正文）
  assets/theme.css    主题 token（:root，最先加载；默认取 site.css 引用集，opts.themeKeys 可覆盖）
  assets/site.css     站点布局样式（只 var() 引用 token，无硬编码颜色）
  assets/site.js      无框架渐进增强（图片放大 + 回到顶部，defer 加载）
```
- 零内联：HTML 不含 `<style>` / 内联 `<script>`，资源全部走独立文件 + `<link>` / `<script defer>`。
- 安全：正文 HTML 走现有 sanitize 管线（`safeHtml`）；自定义 head 代码需校验（禁止 script 里的危险内容？——作为本地导出工具，用户自己写，允许但转义引号防破坏结构）
- 文件名 slug：文档 id + 标题清洗（去非法字符），保证唯一（id 前缀）

### 4.6 极优标准落地清单（导出 HTML 必含）
- `<!doctype html>` + `<html lang>`
- `<meta charset>` + `<meta name="viewport">`
- `<title>` + `<meta name="description">` + canonical + og:title/description
- 语义化：`<header>/<nav>/<main>/<article>/<section>/<footer>`
- 图片：`loading="lazy"`（非首屏）+ width/height（从 data-src 或默认 800x450）
- CSS：`font-display:swap`、媒体查询、`prefers-reduced-motion`
- skip link（跳转到 main）
- 无框架 JS

## 5. 分层实现（Superpowers：先建模型）

- **service**（主进程，纯函数）：`electron/services/site-export.js`
  - `buildSite(posts, opts, themeTokens)` → `{ files: [{path, content}] }`
  - 纯数据变换，不碰 UI/IPC，可单测
- **IPC**（`electron/ipc/site-export.js`）：
  - `siteExport:listPosts`（取可选文档列表）
  - `siteExport:run`（生成站点到用户选的目录）
  - `siteExport:savePlan` / `siteExport:listPlans` / `siteExport:loadPlan` / `siteExport:deletePlan`
- **preload** / **api.js**：映射通道
- **UI**（`src/pages/ToolsPage.vue`）：工具页骨架 + 两张卡（MCP 区 + 网站导出区）
  - 网站导出子组件 `src/components/tools/SiteExportPanel.vue`
- **i18n**：新建 `tools` 域，12 语同步（繁体逐字转写）；`shell` 域加 `navTools`
- **导航登记**：`NAV_IDS` / `DEFAULT_GROUP` / `defaultLayout` / `META` / `nav.js PAGE_LABELS`

## 6. 测试（TDD）
- `electron/verify/beta448-tools-page.test.mjs`：工具页登记 + MCP 迁移 + 网站导出 service 行为（语义化标签/meta/图片属性/皮肤内联/方案持久化）
- 先写测试看红，再实现看绿

## 7. 已知边界
- 导出为**离线静态站点**（file:// 可开）；不含后端、不带搜索/评论
- 自定义 head 代码由用户自己输入，本地工具不做沙箱（写入前转义引号防结构破坏）
- 图片 `chilldoc-img://` 协议需转成相对路径或 data URI（本地图片内联 base64，遵循「图片 base64 内联」规矩）
- 未实机验证，静态校验为准
