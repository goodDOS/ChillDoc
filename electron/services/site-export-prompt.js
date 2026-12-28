'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 「静态站源」AI 提示词生成纯函数（替换原网站导出交接提示词）：
 *   ChillDoc 只负责把文档库整理成静态网站编辑器可直接编辑的内容源（Markdown + frontmatter + Sveltia/Decap 配置）；
 *   页面渲染、站点生成交给专业静态网站生成器/编辑器（「专业事给专业软件干」）。
 *   提示词沿用十节 handoff 结构（目标 / 锁定设置 / 文档清单 / 权威源与布局 / 约束 / 边界 / 证据 / 停止条件 / 人机分工）。
 *   纯函数：输入配置 + 文档列表 + 文案，输出 Markdown 字符串，不碰 fs/IPC/UI。
 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源输出布局单一来源（与 site-export.js / site-export-source.js 同口径） */
const LAYOUT = [
  'content/posts/<slug>.md     One Markdown file per document: YAML front-matter + body HTML',
  'content/site.json          Site-level settings snapshot (title/description/navMode/structure/labels)',
  'admin/config.yml            Sveltia CMS / Decap CMS compatible collection config (posts -> content/posts)',
  'admin/index.html            Static admin page that loads Sveltia CMS from unpkg',
  'assets/media/<hash>.<ext>   Body images extracted from data URIs (referenced as ../../assets/media/...)',
  'site-manifest.json          Machine-readable manifest (kind/contentSource/docs/files/appVersion/generatedAt)'
];

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · frontmatter 字段模型（与 site-export-source.js 写入字段一一对应） */
const FRONTMATTER_FIELDS = [
  ['generator', 'string', 'generation mark — identifies files owned by this export; never edit'],
  ['id', 'string', 'original document id in ChillDoc (stable key)'],
  ['title', 'string', 'document title'],
  ['slug', 'string', 'file/slug identifier (matches the .md filename)'],
  ['date / updated', 'ISO string', 'created / last updated time (may be empty)'],
  ['status', 'published | draft | template', 'document status at export time'],
  ['author', 'string', 'author display name (may be empty)'],
  ['region / category', 'string', 'region and category names (may be empty)'],
  ['tags', 'string[]', 'tag names'],
  ['order', 'number', 'document order (from document number, 0 if unset)'],
  ['fields', 'object', 'extra custom fields from ChillDoc (key -> value)']
];

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 声明支持的静态博客编辑器清单（单一来源：提示词与规格/验收文档同源；Gridea Pro 口径对齐官方技术文档 https://gridea.pro/docs/） */
const SUPPORTED_EDITORS = [
  'Sveltia CMS (recommended) - open /admin/index.html and choose "Work with Local Repository"; edits content/posts/*.md on disk directly',
  'Decap CMS - run `npx decap-server` in the export root (local_backend: true), then open /admin/index.html',
  'Gridea Pro - desktop static blog client; point its site source path at this export (post/ + config/*.json + post-images/). It auto-migrates name-based tags/categories into tagIDs/categoryIDs on first launch. See https://gridea.pro/docs/',
  'Static site generators (Hugo / Astro / VitePress / Eleventy / Next static export) - consume content/posts/*.md + content/site.json as the content source'
];

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · Gridea Pro 目标布局（与 site-export-source.js 的 buildGrideaContentSource 同口径） */
const GRIDEA_LAYOUT = [
  'post/<slug>.md             One Markdown file per document: Gridea Pro front-matter + body HTML',
  'config/tags.json           Tag names + URL slugs (Gridea Pro migrates them to tagIDs on first launch)',
  'config/categories.json     Category names + URL slugs (migrated to categoryIDs on first launch)',
  'config/menus.json          Home / Archives / Tags navigation entries',
  'post-images/<hash>.<ext>   Body images extracted from data URIs (referenced as ../post-images/...)',
  'site-manifest.json         Machine-readable manifest (kind=content-source, target=gridea-pro, docs/files)'
];

const f = n => String(n == null ? '' : n);

/**
 * 生成「静态站源」AI 提示词。
 * @param {object} config UI 配置：{ scope:'all'|'ids', picked:number[], outDir?:string, cfg:{...} }
 * @param {object} ctx    { docs:[{id,title,cname,rname}], labels:{lang} }
 * @returns {string} markdown prompt
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 交接提示词主函数（十节 handoff 结构） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 提示词改写为静态站源：删 export_site/get_theme_tokens 旧路径与皮肤/HTML 站点口径，改述内容源布局 + 静态网站编辑器用法 + AI 建站分工 */
function buildHandoffPrompt(config, ctx) {
  const cfg = (config && config.cfg) || {};
  const docs = Array.isArray(ctx && ctx.docs) ? ctx.docs : [];
  const scope = (config && config.scope) || 'all';
  const picked = Array.isArray(config && config.picked) ? config.picked.map(String) : [];
  const lang = (ctx && ctx.labels && ctx.labels.lang) || 'zh-CN';
  const outDir = f(config && config.outDir);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 按目标编辑器切换布局与编辑步骤（默认 Sveltia/Decap，可选 Gridea Pro） */
  const target = cfg.target === 'gridea' ? 'gridea' : 'sveltia';
  const layout = target === 'gridea' ? GRIDEA_LAYOUT : LAYOUT;

  const chosen = scope === 'all' ? docs : docs.filter(d => picked.includes(String(d.id)));
  const scopeText = scope === 'all' ? `entire library (${docs.length} docs)` : `${chosen.length} selected docs`;

  const navMode = ['flat', 'category', 'region', 'tagcloud'].includes(cfg.navMode) ? cfg.navMode : (cfg.withCats ? 'category' : 'flat');
  const docList = chosen.length
    ? chosen.map(d => `- id ${d.id} · ${d.title}${d.cname ? ` · category ${d.cname}` : ''}${d.rname ? ` · region ${d.rname}` : ''}`).join('\n')
    : '- (selection empty; confirm with the user which docs to export before proceeding)';

  return `# Static Site Source Handoff Prompt (ChillDoc)

> Purpose: this folder is a **content source** exported by ChillDoc for a static website editor / generator.
> Division of labour ("professional tools do professional work"): ChillDoc manages and organizes content only. Editing content is done in a
> ${target === 'gridea' ? 'Gridea Pro static blog client (point its site source path at this export)' : 'static-site editor (Sveltia CMS / Decap CMS, already configured under admin/)'}, and rendering/building the website is
> done by a static site generator or by you (AI). Anything conflicting with the user's spoken request, or marked
> "Stop conditions", must be confirmed with the human first.

## 0. Supported editors (declared compatibility)
${SUPPORTED_EDITORS.map(s => `- ${s}`).join('\n')}
- Current export target: **${target === 'gridea' ? 'Gridea Pro' : 'Sveltia CMS / Decap CMS'}**. Other editors consume the same content source with their own tooling.

## 1. Goal (observable result)
- Source folder: ${outDir || '(the folder the user exported to)'}
- Content scope: ${scopeText}
- Deliverable: the user can (a) edit content locally with the bundled static-site editor at \`admin/index.html\`, and/or
  (b) have a static website generated from \`content/\` by a professional static site generator — without ChillDoc
  rendering any pages itself.

## 2. Locked settings (user-confirmed, execute as-is)
| Item | Value |
|---|---|
| Scope | ${scopeText} |
| Site title | ${f(cfg.siteTitle) || '(blank; use library default)'} |
| Site description | ${f(cfg.siteDesc) || '(blank)'} |
| Navigation mode | ${navMode} (flat / category / region / tagcloud) |
| Generate home page | ${cfg.withHome !== false ? 'yes' : 'no'} |
| Group by category | ${cfg.withCats ? 'yes' : 'no'} |
| Show metadata | ${cfg.showMeta !== false ? 'yes' : 'no'} |
| Articles per page | ${f(cfg.perPage || 20)} |
| Include drafts/templates | ${cfg.includeDrafts ? 'yes (explicitly requested)' : 'no (published docs only)'} |
| Content language | ${lang} |

## 3. Documents included (authoritative list)
${docList}

## 4. Output layout (already generated — do not rename)
\`\`\`
${layout.join('\n')}
\`\`\`

## 5. Authoritative sources & field model
- \`${target === 'gridea' ? 'post' : 'content/posts'}/*.md\`: front-matter (YAML, JSON-compatible) + body HTML. Field contract:
${target === 'gridea'
  ? '- `title` (string): document title\n- `createdAt` / `updatedAt` (string): created / last updated time\n- `tags` / `categories` (string[]): NAME arrays; Gridea Pro auto-migrates them into tagIDs / categoryIDs on first launch\n- `published` / `hideInList` / `feature` / `isTop`: Gridea Pro post flags\n- `generator` (string): ChillDoc generation mark, never edit'
  : FRONTMATTER_FIELDS.map(([k, type, desc]) => `  - \`${k}\` (${type}): ${desc}`).join('\n')}
${target === 'gridea'
  ? '- `config/tags.json`, `config/categories.json`, `config/menus.json`: Gridea Pro data registry (names + URL slugs; Gridea Pro adds 6-char NanoIDs at startup). Read site identity from these, never hardcode.'
  : '- `content/site.json`: snapshot of the locked settings above (`site.title`, `site.description`, `site.navMode`,\n  `site.withHome`, `site.withCats`, `site.showMeta`, `site.perPage`, `labels`) — read site settings from here, never hardcode.\n- `admin/config.yml` + `admin/index.html`: Sveltia CMS (Decap CMS-compatible) config for the `posts` collection;\n  `media_folder` is `assets/media`, `public_folder` `/assets/media`.'}
- Body images are external files under \`${target === 'gridea' ? 'post-images' : 'assets/media'}/\` referenced from Markdown as \`${target === 'gridea' ? '../post-images' : '../../assets/media'}/<hash>.<ext>\`
  (relative to \`${target === 'gridea' ? 'post' : 'content/posts'}/\`). Never re-inline them as base64 or move them.
- \`site-manifest.json\`: identity (\`kind=content-source\`, \`generator\`, \`appVersion\`, \`generatedAt\`${target === 'gridea' ? ', `target=gridea-pro`' : ''}), \`docs[]\` (id/title/slug/source),
  and \`files[]\`. Use it to recognize a ChillDoc export; never edit its \`generator\`.

## 6. Editing content with the target editor (professional tool)
${target === 'gridea'
  ? '1. In Gridea Pro, open Settings and set the site source path to this exported folder.\n2. Launch/refresh Gridea Pro: its built-in DataMigrator adds 6-char NanoIDs to config/*.json and converts name-based tags/categories in post/*.md to tagIDs/categoryIDs (docs: https://gridea.pro/docs/getting-started/migration).\n3. Preview and publish from Gridea Pro. Do not edit body HTML outside the app.'
  : '1. Serve the export folder over a local static server (e.g. `npx serve .` or `python -m http.server`).\n2. Open `/admin/index.html` in a Chromium-based browser.\n   - Sveltia CMS: choose "Work with Local Repository" to edit `content/posts/*.md` on disk directly (no backend needed).\n   - Decap CMS: run `npx decap-server` in the export root first (it uses `local_backend: true`), then open `/admin/index.html`.\n3. Git-backed publishing is optional: replace the placeholder `repo` in `admin/config.yml` only when the user asks to publish.'}

## 7. If the user asks you (AI) to build the website from this source
- Pick a professional static site generator appropriate to the request (Hugo / Astro / VitePress / Eleventy / Next static export …);
  if the user did not name one, ask before scaffolding.
- Read documents from \`content/posts/*.md\` (front-matter is the data model) and site settings from \`content/site.json\`.
- Render according to the locked settings: home (with \`withHome\`), pagination (\`perPage\`), category grouping (\`withCats\`),
  metadata (\`showMeta\`), and navigation per \`navMode\` (flat list / by category / by region / tag cloud).
- Never rewrite \`content/\` or \`admin/\` files while building the site; treat them as the input source of truth.
- Provide run/build commands and state where output is written.

## 8. Hard constraints
1. Never change the meaning of existing front-matter fields or drop \`generator\` from generated content files.
2. Never overwrite or delete user files that lack the ChillDoc generation mark (\`${'generated by ChillDoc site export'}\`).
3. Escape all user-visible text in any template you generate (XSS); never inject raw HTML from Markdown without sanitizing.
4. Keep \`${target === 'gridea' ? 'post' : 'content/posts'}/<slug>.md\` paths stable — slugs are referenced by \`site-manifest.json\`${target === 'gridea' ? '' : ' and `site.json`'}.
5. Keep images as files under \`${target === 'gridea' ? 'post-images' : 'assets/media'}/\`; do not move them or convert to base64.
6. Do not duplicate content into a second source; the exported \`content/\` folder is the single source of truth.

## 9. Edge cases
- Empty library: report to the user first; do not fabricate documents or an empty site.
- Docs without region/category: render them under the localized "uncategorized" label from \`content/site.json\` \`labels\`.
- \`navMode=tagcloud\`: derive tags from front-matter \`tags\`; a tag with zero posts must not break the build.
- \`withHome=false\`: still provide an entry route (e.g. first document or list) instead of a blank home page.
- Draft entries must only appear if the user explicitly enabled \`includeDrafts\` at export time.

## 10. Delivery evidence (report when done)
- List of files created or changed (relative paths).
- Where the site output/build goes, and the exact command to run it.
- Self-check result: every document rendered or listed, navigation matches \`navMode\`, images resolve under \`${target === 'gridea' ? 'post-images' : 'assets/media'}/\`.
- If you changed \`admin/config.yml\` (e.g. real repo), state exactly what changed.

## 11. Stop conditions (ask the human first)
- The document list is empty or the selection is ambiguous.
- The requested site generator is unspecified (ask which one) or conflicts with existing project files.
- You would overwrite files not generated by ChillDoc (no generation mark).
- The request would modify the ChillDoc application itself — this task only consumes the exported content source.

## 12. Human-AI split
- Human decides: scope, site title/description, navigation mode, structure switches, target generator, publishing backend.
- You (AI) decide: implementation details of the website/template as long as sections 4–9 hold.
- You do NOT decide: adding/removing documents, changing locked settings, or editing content semantics — ask first.
`;
}

module.exports = { buildHandoffPrompt, LAYOUT, FRONTMATTER_FIELDS, SUPPORTED_EDITORS, GRIDEA_LAYOUT };
