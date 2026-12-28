'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 网站导出「内容源」形态（纯函数）：
 *   为导出形态 site-source / source 产出可被外部静态网站编辑器（Sveltia CMS，兼容 Decap CMS 配置）本地编辑的内容源：
 *     content/posts/<slug>.md   frontmatter（全部来自既有 getPost 字段）+ 正文 HTML（base64 图片已外置为 assets/media/）
 *     content/site.json         站点级设置快照（标题/描述/导航/结构/标签文案）
 *     admin/config.yml          Sveltia/Decap 兼容集合配置（folder: content/posts、字段、media_folder）
 *     admin/index.html          静态管理页（官方引法：unpkg 的 sveltia-cms.js，无 type=module、无额外 CSS）
 *   纯函数：只把「文档 + 配置」变换成文件清单，不碰 fs / IPC / UI（与 site-export.js 同层，落盘仍由 site-export-fs 负责）。
 *   联网对齐（2026-12）：Sveltia CMS 官方 Getting Started 的 index.html/config.yml 示例与 script 地址；
 *   Decap 本地代理 local_backend（decap-server fs 模式）与 config 的 collections/folder/fields 口径。 */

/** YAML 标量：JSON 字符串即合法的 YAML 双引号标量（转义、换行、引号都随 JSON 规则），不引第三方 YAML 库 */
function yamlQuote(v) {
  return JSON.stringify(String(v == null ? '' : v));
}

/** 文档 frontmatter（JSON 兼容的 YAML；generator 置前，保证文件头 400 字节内可被清理/冲突检查看到 MARK） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 文档 frontmatter：JSON 兼容 YAML，generator 置前（文件头 400 字节内含 MARK） */
function frontmatterOf(p, ctx) {
  const f = p && p.fields && typeof p.fields === 'object' ? p.fields : {};
  const tags = typeof ctx.tagsOf === 'function' ? ctx.tagsOf(p) : [];
  const no = Number(p && p.no);
  return [
    '---',
    `generator: ${yamlQuote(ctx.mark)}`,
    `id: ${yamlQuote(p && p.id != null ? p.id : '')}`,
    `title: ${yamlQuote((p && p.title) || 'Untitled')}`,
    `slug: ${yamlQuote(ctx.slugOf(p))}`,
    `date: ${yamlQuote(p && p.created_at ? p.created_at : '')}`,
    `updated: ${yamlQuote(p && p.updated_at ? p.updated_at : '')}`,
    `status: ${yamlQuote(p && p.status ? p.status : 'published')}`,
    `author: ${yamlQuote(p && p.author_name ? p.author_name : '')}`,
    `region: ${yamlQuote(p && p.rname ? p.rname : '')}`,
    `category: ${yamlQuote(p && p.cname ? p.cname : '')}`,
    `tags: ${JSON.stringify(tags)}`,
    `order: ${Number.isFinite(no) ? no : 0}`,
    `fields: ${JSON.stringify(f)}`,
    '---',
    ''
  ].join('\n');
}

/** 单篇内容源 md：frontmatter + MARK 注释 + 正文 HTML（保真，不做 HTML→Markdown 转换） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 单篇内容源 md：frontmatter + MARK 注释 + 正文 HTML（保真，不做有损转换） */
function buildPostMarkdown(p, ctx) {
  const body = typeof ctx.bodyHtmlOf === 'function' ? String(ctx.bodyHtmlOf(p) || '') : String((p && p.content_html) || '');
  return `${frontmatterOf(p, ctx)}\n<!-- ${ctx.mark} -->\n${body}\n`;
}

/** 站点级设置快照（content/site.json）：generator 置首，保证 JSON 文件头含 MARK */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · content/site.json：站点设置与标签文案快照（generator 置首） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · site.json 去掉 useSkin/themeKey/glass（皮肤渲染属旧 HTML 站点，静态站源不再承载） */
function buildSiteJson(ctx) {
  return (
    JSON.stringify(
      {
        generator: ctx.mark,
        app: 'ChillDoc',
        appVersion: ctx.appVersion || '',
        generatedAt: ctx.exportedAt || '',
        site: {
          title: ctx.siteTitle || '',
          description: ctx.siteDesc || '',
          navMode: ctx.navMode || 'flat',
          withHome: ctx.withHome !== false,
          withCats: ctx.withCats === true,
          showMeta: ctx.showMeta !== false,
          perPage: Number(ctx.perPage) || 20
        },
        labels: ctx.labels || {},
        paths: { postsDir: 'content/posts', mediaDir: 'assets/media' }
      },
      null,
      2
    ) + '\n'
  );
}

/** Sveltia / Decap 兼容配置：本地目录即可编辑（Sveltia 选 Work with Local Repository；Decap 走 local_backend + decap-server） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 自定义字段定义 → Sveltia/Decap object widget：fieldDefs 由调用方（IPC buildFromPayload）从 db.listFieldDefs() 传入，单一口径；
 * 仅在有定义时输出 fields 对象，无定义保持旧 config.yml 不变。类型映射与 FIELD_TYPES 对齐：text/url→string、textarea→text、number→number、date→datetime、select→select+options */
function fieldsWidgetBlock(ctx) {
  const defs = Array.isArray(ctx && ctx.fieldDefs) ? ctx.fieldDefs : [];
  const lines = [];
  for (const d of defs) {
    const code = String((d && d.code) || '').trim();
    if (!code) continue;
    const label = yamlQuote(String((d && d.name) || code));
    const t = String((d && d.type) || 'text');
    let widget = 'string';
    let extra = '';
    if (t === 'textarea') widget = 'text';
    else if (t === 'number') widget = 'number';
    else if (t === 'date') widget = 'datetime';
    else if (t === 'select') {
      widget = 'select';
      const opts = Array.isArray(d.options) ? d.options.map(v => JSON.stringify(String(v))) : [];
      extra = `, options: [${opts.join(', ')}]`;
    }
    lines.push(`          - { label: ${label}, name: ${code}, widget: ${widget}${extra}, required: ${d && d.required ? 'true' : 'false'} }`);
  }
  if (!lines.length) return '';
  return [
    '',
    '      - label: "Custom fields"',
    '        name: fields',
    '        widget: object',
    '        required: false',
    '        fields:',
    ...lines
  ].join('\n');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · admin/config.yml：Sveltia/Decap 兼容集合配置（content/posts、body=markdown、media_folder） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · admin/config.yml 末尾追加动态自定义字段 object widget（fieldsWidgetBlock） */
function buildAdminConfig(ctx) {
  return `# ${ctx.mark}
# External static-site editor config (Sveltia CMS / Decap CMS compatible).
# Local editing: serve this export folder over a local static server and open /admin/index.html
#   - Sveltia CMS: open in a Chromium-based browser and choose "Work with Local Repository".
#   - Decap CMS: run \`npx decap-server\` in the export root, then open /admin/index.html.
# Replace the placeholder repo below only if you want Git-backed publishing.
backend:
  name: github
  repo: your-account/your-repo
  branch: main
local_backend: true
media_folder: "assets/media"
public_folder: "/assets/media"
collections:
  - name: posts
    label: Posts
    label_singular: Post
    folder: content/posts
    create: true
    extension: md
    format: frontmatter
    fields:
      - { label: Title, name: title, widget: string }
      - { label: Date, name: date, widget: datetime, required: false }
      - { label: Updated, name: updated, widget: datetime, required: false }
      - { label: Status, name: status, widget: select, options: [published, draft, template], default: published }
      - { label: Author, name: author, widget: string, required: false }
      - { label: Region, name: region, widget: string, required: false }
      - { label: Category, name: category, widget: string, required: false }
      - { label: Tags, name: tags, widget: list, required: false }
      - { label: Order, name: order, widget: number, required: false }
      - { label: Body, name: body, widget: markdown }${fieldsWidgetBlock(ctx)}
`;
}

/** 静态管理页：官方引法（unpkg sveltia-cms.js，无 type=module、无额外 CSS） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · admin/index.html：Sveltia 官方 script 引法（unpkg、无 type=module、无额外 CSS） */
function buildAdminHtml(ctx) {
  return `<!doctype html>
<!-- ${ctx.mark} -->
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Site Content Editor</title>
</head>
<body>
<!-- Loads the Sveltia CMS app from unpkg (needs network once). Serve this folder over a local static server
     (e.g. \`npx serve .\` or \`python -m http.server\`), open /admin/index.html in a Chromium-based browser,
     then choose "Work with Local Repository" to edit the Markdown files under content/posts on disk. -->
<script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js"></script>
</body>
</html>
`;
}

/**
 * 生成内容源文件清单。
 * @param {Array} posts 文档数组
 * @param {object} ctx 与 buildSite 同源的上下文：mark/appVersion/exportedAt/labels/site* + slugOf/tagsOf/bodyHtmlOf
 * @returns {{files: Array<{path:string, content:string}>, docs: Array<{id:any, source:string}>}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · buildContentSource：内容源文件清单总装（每篇 md + site.json + admin/*） */
function buildContentSource(posts, ctx) {
  const list = Array.isArray(posts) ? posts : [];
  const files = [];
  const docs = [];
  for (const p of list) {
    const slug = ctx.slugOf(p);
    const source = `content/posts/${slug}.md`;
    files.push({ path: source, content: buildPostMarkdown(p, ctx) });
    docs.push({ id: p && p.id, source });
  }
  files.push({ path: 'content/site.json', content: buildSiteJson(ctx) });
  files.push({ path: 'admin/config.yml', content: buildAdminConfig(ctx) });
  files.push({ path: 'admin/index.html', content: buildAdminHtml(ctx) });
  return { files, docs };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · Gridea Pro 兼容 slug：ASCII 名清洗为小写，非 ASCII 名用确定性 FNV-1a 哈希（标签/分类 slug 需 URL 友好且可复现） */
function grideaSlug(name) {
  const s = String(name == null ? '' : name).trim() || 'item';
  if (/^[a-z0-9_-]+$/i.test(s)) return s.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 8);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · Gridea Pro frontmatter：官方口径 title/createdAt/updatedAt/tags/categories（名称，Gridea Pro 启动迁移自动转 tagIDs/categoryIDs）+ published/hideInList/feature/isTop；generator 置前保证文件头含 MARK */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · cover/top 映射：自定义字段 fields.cover → frontmatter feature、fields.top 真值(1/true/yes/是/on) → isTop:true，缺省保持 feature:""、isTop:false */
function grideaFrontmatterOf(p, ctx) {
  const f = p && typeof p === 'object' ? p : {};
  const fields = f.fields && typeof f.fields === 'object' ? f.fields : {};
  const tags = typeof ctx.tagsOf === 'function' ? ctx.tagsOf(p) : [];
  const categories = String(f.cname || '').trim() ? [String(f.cname).trim()] : [];
  const published = f.status ? String(f.status) === 'published' : true;
  const cover = String((fields.cover != null ? fields.cover : f.cover) || '').trim();
  const rawTop = fields.top;
  const isTop = rawTop === true || rawTop === 1 || /^(1|true|yes|on|y|\u662f)$/i.test(String(rawTop == null ? '' : rawTop).trim());
  return [
    '---',
    `generator: ${yamlQuote(ctx.mark)}`,
    `title: ${yamlQuote(f.title || 'Untitled')}`,
    `createdAt: ${yamlQuote(f.created_at || '')}`,
    `updatedAt: ${yamlQuote(f.updated_at || '')}`,
    `tags: ${JSON.stringify(tags)}`,
    `categories: ${JSON.stringify(categories)}`,
    `published: ${published ? 'true' : 'false'}`,
    'hideInList: false',
    `feature: ${yamlQuote(cover)}`,
    `isTop: ${isTop ? 'true' : 'false'}`,
    '---',
    ''
  ].join('\n');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · Gridea Pro 单篇 md：frontmatter + MARK 注释 + 正文 HTML（图片相对 ../post-images/，保真不转 Markdown） */
function buildGrideaPostMarkdown(p, ctx) {
  const body = typeof ctx.bodyHtmlOf === 'function' ? String(ctx.bodyHtmlOf(p) || '') : String((p && p.content_html) || '');
  return `${grideaFrontmatterOf(p, ctx)}\n<!-- ${ctx.mark} -->\n${body}\n`;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · Gridea Pro config/*.json：标签/分类/菜单按官方迁移口径输出（名称 + slug，无 id，由 Gridea Pro 启动时补 6 位 NanoID 并建立 tagIDs/categoryIDs 映射） */
function buildGrideaConfigs(ctx, posts) {
  const list = Array.isArray(posts) ? posts : [];
  const tagCount = new Map();
  const catCount = new Map();
  for (const p of list) {
    for (const raw of (typeof ctx.tagsOf === 'function' ? ctx.tagsOf(p) : [])) {
      const name = String(raw || '').trim();
      if (name) tagCount.set(name, (tagCount.get(name) || 0) + 1);
    }
    const cat = String((p && p.cname) || '').trim();
    if (cat) catCount.set(cat, (catCount.get(cat) || 0) + 1);
  }
  const tags = [...tagCount].map(([name, count]) => ({ name, slug: grideaSlug(name), used: true, count }));
  const categories = [...catCount].map(([name]) => ({ name, slug: grideaSlug(name), description: '' }));
  const menus = [
    { name: 'Home', link: '/', openType: 'Internal' },
    { name: 'Archives', link: '/archives', openType: 'Internal' },
    { name: 'Tags', link: '/tags', openType: 'Internal' }
  ];
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · grideaMenus（每行「名称|链接」）解析后追加到默认 3 项之后；未配置时不改变默认菜单 */
  for (const raw of String((ctx && ctx.grideaMenus) || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf('|');
    const name = (i >= 0 ? line.slice(0, i) : line).trim();
    const link = (i >= 0 ? line.slice(i + 1) : '').trim() || '/';
    if (name) menus.push({ name, link, openType: 'Internal' });
  }
  return [
    { path: 'config/tags.json', content: JSON.stringify({ generator: ctx.mark, tags }, null, 2) + '\n' },
    { path: 'config/categories.json', content: JSON.stringify({ generator: ctx.mark, categories }, null, 2) + '\n' },
    { path: 'config/menus.json', content: JSON.stringify({ generator: ctx.mark, menus }, null, 2) + '\n' }
  ];
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · buildGrideaContentSource：Gridea Pro 内容源文件清单总装（post/*.md + config/*.json），与 Sveltia 分支同为纯函数 */
function buildGrideaContentSource(posts, ctx) {
  const list = Array.isArray(posts) ? posts : [];
  const files = [];
  const docs = [];
  for (const p of list) {
    const slug = ctx.slugOf(p);
    const source = `post/${slug}.md`;
    files.push({ path: source, content: buildGrideaPostMarkdown(p, ctx) });
    docs.push({ id: p && p.id, source });
  }
  files.push(...buildGrideaConfigs(ctx, list));
  return { files, docs };
}

module.exports = {
  buildContentSource, buildPostMarkdown, buildSiteJson, buildAdminConfig, buildAdminHtml, frontmatterOf,
  grideaSlug, grideaFrontmatterOf, buildGrideaPostMarkdown, buildGrideaConfigs, buildGrideaContentSource
};
