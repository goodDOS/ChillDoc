'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新建网站导出「总设置提示词生成」纯函数
 *
 * 【联网对齐「人机思路对齐 / handoff prompt」】
 *   Reference: fenbs.ai "AI Handoff Prompt", techyorker "dual prompt", ONES engineering handoff:
 *   a transferable prompt must separate observable goal / authoritative sources / scope & exclusions /
 *   hard constraints / edge cases / delivery evidence / stop conditions / human-AI split,
 *   and must keep "confirmed decisions" apart from "open questions" (never let AI treat a suggestion
 *   as a user decision). This module emits that structure.
 *
 * 【Why a service pure function】
 *   Same layer as buildSite: input config + doc list + site labels, output a markdown string,
 *   no fs/IPC/UI. The MCP client feeds this prompt to the AI to export the site to the same standard.
 *   "human and AI share one standard" is guaranteed by this module and site-export.js sharing the
 *   same spec (docs/tools-page-spec.md is the authority).
 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 白名单从 site-export 派生：提示词不再手抄 8 个 key，
 * 改一处即两处同步（旧做法是提示词与 buildCss 各写一份，改皮肤时必分叉）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 突破 8 项白名单：token 由主进程从 themes.css 现场解析全量，
 * 写入独立 theme.css；提示词改述「全量 + 独立资源」，THEME_TOKEN_KEYS 仅作核心预览键说明，不再是内联上限。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 提示词改述 usage 裁剪：theme.css 默认只写 site.css 引用的 token，
 * opts.themeKeys（数组/'all'）可手动覆盖；3b/4/11 节与 LAYOUT 同步，AI 不再被暗示必须倒出全量。 */
const { THEME_TOKEN_KEYS } = require('./site-export');

/** Excellent-web standard: same source as buildSite / docs/tools-page-spec.md */
const STANDARD = [
  'LCP <= 2.5s: external CSS (theme.css first, site.css after), defer non-critical JS, lazy-load images (except above-the-fold), no render-blocking framework',
  'INP <= 200ms: pure static HTML, no heavy JS (no frontend framework)',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 删 font-display 要求：站点零外部字体（系统字体栈），该声明无对象；与 buildCss 实现保持一致 */
  'CLS <= 0.1: explicit width/height on every image (system font stack, no external font files)',
  'Semantic HTML: header / nav / main / article / section / footer; valid heading order (single h1)',
  'SEO: doctype, html lang, meta charset/viewport, title, meta description, canonical, og:title/description',
  'Accessibility: image alt, aria-label on icon-only buttons, sufficient contrast, skip link to main, prefers-reduced-motion',
  'Responsive: viewport meta + media queries'
];

/** Site output layout (matches site-export.js path model) */
const LAYOUT = [
  'index.html                 Home page (scope=all/ids and withHome=true; otherwise first article)',
  'index-N.html               Pagination (perPage articles/page, N from 1)',
  'posts/<id>-<slug>.html     Each article: semantic article + body',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · LAYOUT 改述 usage 裁剪（不再宣称写入全量 token） */
  'assets/theme.css           Theme tokens referenced by site.css (:root), loaded first (opts.themeKeys overrides)',
  'assets/site.css            Site layout styles (var() references only, no hardcoded colors)',
  'assets/site.js             Framework-free progressive enhancement (lightbox, back-to-top), defer-loaded',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 布局补 assets/media：正文图片外置为独立二进制文件，与 buildSite 同口径 */
  'assets/media/<hash>.<ext>  Body images extracted from data URIs (content-hash filename, de-duplicated), referenced by relative src',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 布局补 sitemap/robots：buildSite 已生成，提示词必须同口径 */
  'sitemap.xml                URL set for home pages + all articles (only when a canonical domain is set)',
  'robots.txt                 Allow all + point to sitemap.xml (only when a canonical domain is set)'
];

const f = n => String(n == null ? '' : n);

/**
 * Build the handoff prompt.
 * @param {object} config UI config: { scope, picked:[id], useSkin, themeKey, cfg:{...} }
 * @param {object} ctx   { docs:[{id,title,cname,rname}], labels:{lang} }
 * @returns {string} markdown prompt
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 交接提示词主函数：十节 handoff 结构（目标/权威源/约束/边界/证据/停止条件/人机分工） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 图片外置口径：第 4 节改述 assets/media + 相对路径（原「base64 inline never split」已删），与 buildSite 行为同源，避免 AI 按旧口径内联 */
function buildHandoffPrompt(config, ctx) {
  const cfg = (config && config.cfg) || {};
  const docs = Array.isArray(ctx && ctx.docs) ? ctx.docs : [];
  const scope = (config && config.scope) || 'all';
  const picked = Array.isArray(config && config.picked) ? config.picked : [];
  const lang = (ctx && ctx.labels && ctx.labels.lang) || 'zh-CN';

  const chosen = scope === 'all' ? docs : docs.filter(d => picked.includes(d.id));
  const scopeText =
    scope === 'all' ? `entire library (${docs.length} docs)` :
    scope === 'one' ? `single doc: ${chosen[0] ? chosen[0].title : '(none selected)'}` :
    `${chosen.length} selected docs`;

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 提示词带上皮肤 token 实际值：AI 调 export_site 时原样回传，导出站点与程序皮肤 1:1 对齐 */
  const tokens = (ctx && ctx.themeTokens && typeof ctx.themeTokens === 'object') ? ctx.themeTokens : {};
  const tokenKeys = Object.keys(tokens).filter(k => /^--[\w-]+$/.test(k));
  const tokenTable = tokenKeys.length
    ? `| Token | Value |\n|---|---|\n${tokenKeys.map(k => `| \`${k}\` | \`${f(tokens[k])}\` |`).join('\n')}`
    : '(not collected; export_site falls back to the neutral palette)';

  const docList = chosen.length
    ? chosen.map(d => `- id ${d.id} · ${d.title}${d.cname ? ` · category ${d.cname}` : ''}${d.rname ? ` · region ${d.rname}` : ''}`).join('\n')
    : '- (selection empty; confirm with the user which docs to export before proceeding)';

  return `# Site Export Handoff Prompt (ChillDoc · human-AI aligned)

> Purpose: hand the "master settings" to you (MCP / AI) to export the site. The human keeps final say: anything that conflicts with your judgment, or marked "Open questions" below, STOP and ask — do not decide on the user's behalf.

## 1. Goal (observable result)
Generate an offline-openable static site in the user-chosen output directory: ${scopeText}. On completion, report the file list and broken-link self-check result.

## 2. Locked settings (user-confirmed, execute as-is)
| Item | Value |
|---|---|
| Scope | ${scopeText} |
| Site title | ${f(cfg.siteTitle) || '(blank; use library default)'} |
| Site description | ${f(cfg.siteDesc) || '(blank)'} |
| Generate home page | ${cfg.withHome ? 'yes' : 'no'} |
| Group nav by category | ${cfg.withCats ? 'yes' : 'no'} |
| Show metadata | ${cfg.showMeta ? 'yes' : 'no'} |
| Articles per page | ${f(cfg.perPage || 20)} |
| Apply app skin | ${config && config.useSkin ? `yes${config.themeKey ? ` (theme ${f(config.themeKey)})` : ' (current theme)'}` : 'no (neutral palette)'} |
| Accent color | ${f(cfg.accent) || '(default)'} |
| Body font | ${f(cfg.fontBody) || '(system default)'} |
| Heading font | ${f(cfg.fontHeading) || '(system default)'} |
| Canonical domain | ${f(cfg.domain) || '(blank)'} |
| Favicon | ${f(cfg.favicon) || '(blank)'} |
| Analytics script | ${cfg.analytics ? '(filled; inject into head verbatim)' : '(blank)'} |
| Custom head | ${cfg.customHead ? '(filled; inject into head verbatim)' : '(blank)'} |
| Site language | ${lang} |

## 3. Documents to export (authoritative list)
${docList}

## 3b. Skin tokens (read them yourself — never invent palette values)
${tokenTable}

The table above previews a few core keys (${THEME_TOKEN_KEYS.join(' ')}). \`export_site\` no longer stops at these ${THEME_TOKEN_KEYS.length} keys: give it a \`theme\` key and it resolves that theme's stylesheet from themes.css. By default \`assets/theme.css\` keeps only the tokens actually referenced by \`site.css\` (usage analysis — smallest output); set \`opts.themeKeys\` to an array for a manual keep-list, or to \`'all'\` to write every token. To inspect **any theme** or the full style library, call the read-only MCP tool \`get_theme_tokens\` (no access code needed):
- \`get_theme_tokens({ mode: "list" })\` → theme keys with a compact preview (call this first).
- \`get_theme_tokens({ mode: "get", theme: "<key>", keys: ["--bg", "--accent"] })\` → raw CSS values plus DTCG-shaped tokens; omit \`keys\` for every token.
- \`get_theme_tokens({ mode: "css", theme: "<key>" })\` → paste-ready \`:root{...}\` CSS if you hand-write sites.

## 4. Authoritative sources & path model
- Spec and implementation authority: \`electron/services/site-export.js\` (buildSite / pageHtml / postHref), \`docs/tools-page-spec.md\`.
- Skin token authority: the app resolves the selected theme from \`src/styles/themes.css\` at export time; \`assets/theme.css\` keeps the tokens \`site.css\` references (safelist: \`${THEME_TOKEN_KEYS.join(' ')}\`), overridable via \`opts.themeKeys\` (array / 'all').
- All internal links go through \`postHref(post, prefix)\`: root page prefix='', detail pages prefix='../'; filenames encodeURIComponent per segment so Chinese names and file:// work.
- Body images: extract each data:image/...;base64 into a separate binary file under assets/media/ (content-hash filename, de-duplicated); rewrite the <img src> to a relative path with the correct page prefix (root pages 'assets/media/...', detail pages '../assets/media/...'). Keep loading="lazy" and explicit width/height. Never leave base64 inline in the HTML.

## 5. Output layout
\`\`\`
${LAYOUT.join('\n')}
\`\`\`

## 6. Hard constraints (satisfy every one)
${STANDARD.map((s, i) => `${i + 1}. ${s}`).join('\n')}
8. Custom head / analytics: strip \`</head>\` first to avoid breaking document structure, then inject verbatim.
9. Escape all user-visible text (XSS); bind all SQL parameters.

## 7. Edge cases (do not miss)
- With scope=all/ids and withHome=false: index.html must still contain the first article + nav, never an empty shell.
- Uncategorized docs go to "Uncategorized"; an empty library produces no site — report to the user first.
- Chinese titles in filenames must be encodeURIComponent with an id prefix for on-disk uniqueness.
- When perPage creates multiple pages: index.html first, then index-1.html…; page nav links back to index.html.

## 8. Delivery evidence (self-check and report when done)
- File list (relative path of each file).
- Broken-link check: every internal href/src points to an existing file (detail pages use ../ for CSS/nav).
- Excellent-standard checklist hit-by-hit (especially meta, image width/height, skip link, responsive).
- Headless screenshot or render check if available: no blank screen, styles loaded.

## 9. Stop conditions (ask the human first, do not guess)
- Two config sources conflict (this prompt vs the user's spoken request).
- The document list is empty, or you are unsure which docs "selected" refers to.
- You would delete / overwrite existing files in the user's output directory.
- Anything asking you to modify program source (this task only generates static site files, not the app itself).

## 10. Human-AI split
- Human decides: scope, title/description, theme, structure switches, SEO/analytics code, whether to overwrite existing files.
- You (AI/MCP) decide: implementation specifics (HTML structure, CSS approach, filename slug details) as long as sections 4-8 hold.
- You do NOT decide: adding/deleting documents, or changing any locked setting above — ask first.

## 11. Execution path (prefer the MCP tool over hand-writing files)
Recommended first step: call \`get_theme_tokens\` (section 3b) so the CSS you write uses the app's real values instead of invented ones.
Call the MCP tool \`export_site\` with:
- \`outDir\`: absolute path of the output directory chosen by the user (required; relative paths are rejected).
- \`code\`: the AI access code the user gives you (required; ask for it, never echo it, never reuse an old one).
- \`scope\`: ${scope}${picked.length ? `; \`ids\`: [${picked.join(', ')}]` : ''}.
- \`opts\`: the locked settings in section 2, same field names (siteTitle, siteDesc, withHome, withCats, showMeta, perPage, domain, favicon, analytics, customHead, accent, fontBody, fontHeading, useSkin, labels). Add \`themeKeys\` only to override the default usage-based pruning: array = manual keep-list, 'all' = every token.
- \`theme\`: the theme key to apply (from \`get_theme_tokens({mode:"list"})\`); \`export_site\` resolves it and writes only the tokens \`site.css\` references into \`assets/theme.css\` (unless \`opts.themeKeys\` overrides). Omit to use a neutral palette.
- \`clean\`: true — removes only pages previously generated by this tool (identified by its generation mark), never user files.
Then check the returned \`{ outDir, count, files, removed }\` and run the section 8 self-check.
If the tool is unavailable, fall back to writing the files yourself under the exact path model in section 4.
`;
}

module.exports = { buildHandoffPrompt, STANDARD, LAYOUT };
