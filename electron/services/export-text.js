'use strict';
const i18n = require('../i18n');
/**
 * 纯文本/版式导出：Markdown（.md）与 PDF（.pdf）
 * - Markdown：纯字符串拼接，零依赖，利于二次编辑与版本管理
 * - PDF：借助 Electron 渲染进程 Chromium 的 printToPDF，中文与图片由浏览器内核处理，零额外依赖
 * 正文 contentHtml 中的图片已是 base64 内联（data: URI），PDF 由浏览器内核直接渲染，其余 HTML 标签转为可读文本
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出：图片改落 assets/ 相对路径，文件名按内容 sha256 去重，需 crypto */
const crypto = require('crypto');
const { stamp, withTz } = require('./timefmt');
const { APP_NAME, EXPORT_FONT_STACK, appVersion } = require('./appinfo');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 导出落款统一带程序版本号：md / pdf / txt 三处落款都传 ver=appVersion()，文案由 sys.exportFooter 的 {ver} 占位渲染 */
const exportVer = () => appVersion();

/** 正文图片已是 base64 内联（data: URI），浏览器内核打印 PDF 时直接渲染，无需再处理 */
function embedImages(html) {
  return html || '';
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------- 把正文 HTML 转为 Markdown 片段 ----------
 * ★ Beta.404：编辑器样式收敛到 Markdown 子集后，导出要「所见即所得」——
 *   凡是 Markdown 能表达的语义（删除线、列表编号、代码块语言、行内格式）一律零丢失。
 *   根因是旧实现用 stripTags 一锅端，把 <s>/<code>/<strong> 连同标签里的格式信息
 *   全剥了，且 ol/ul 都拍平成「- 」。本轮按语义逐类转，任何"套一层就丢"的地方
 *   都改走 inlineToMd 单一来源，杜绝第二份行内转换。 */
function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '');
}
/** 解码常见 HTML 实体（块级/行内共用的最后一步） */
function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * 行内格式 → Markdown 的**唯一**入口。
 * 处理范围：strong/b、em/i、s/strike（GFM ~~）、code、a、img、br。
 * 引用、表格单元格、列表项凡含行内格式，一律调它，不再各自 stripTags。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 新增 decode 参数：
 * htmlToMarkdown 内部各块先只剥标签、最后由外层统一解码一次；
 * 若各块各自解码，`&lt;tag&gt;` 会先变 `<tag>`、再被兜底 stripTags 当真标签剥掉（用户实测「尖括号：<tag>」读回丢内容）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · inlineToMd 增 opts.onImage 回调（标准 Markdown 把 base64 图换成 assets/ 相对路径；不传则保持原样，旧导出零变化） */
function inlineToMd(html, decode = true, opts) {
  let s = String(html || '');
  // 行内代码先抽出来占位：避免内部的 < > 被当成标签剥掉，也避免里面的 * 被当强调
  const codes = [];
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (m, c) => {
    codes.push(decodeEntities(stripTags(c)));
    return `§CODE${codes.length - 1}§`;
  });
  // 图片（data: 内联原样保留）
  s = s.replace(/<img[^>]*\ssrc=["']([^"']+)["'][^>]*>/gi, (m, src) => {
    const altM = m.match(/alt=["']([^"']*)["']/i);
    const alt = altM ? altM[1] : '';
    const next = opts && opts.onImage ? opts.onImage(src, alt) : src;
    return `![${alt}](${next})`;
  });
  // 链接
  s = s.replace(/<a[^>]*\shref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
  // 粗体 / 斜体 / 删除线（顺序：先长标签后短标签，避免 b 抢先匹配 strong 的 b）
  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  s = s.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  s = s.replace(/<(s|strike|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  // 其余标签（u/sup/sub/mark/span style 等不兼容样式）剥掉，文字保留
  s = stripTags(s);
  if (decode) s = decodeEntities(s);
  // 代码占位还原（反引号包裹）
  s = s.replace(/§CODE(\d+)§/g, (m, i) => '`' + codes[Number(i)] + '`');
  return s;
}

/** 代码块 → 带语言围栏（从 language-x class 提取） */
function codeBlockToMd(html) {
  const langM = /<code[^>]*\bclass=["'][^"']*language-([\w+#.-]+)/i.exec(html);
  const inner = /<code[^>]*>([\s\S]*?)<\/code>/i.exec(html);
  const body = (inner ? inner[1] : stripTags(html)).replace(/&nbsp;/g, ' ');
  const lang = langM ? langM[1] : '';
  const cleaned = decodeEntities(stripTags(body)).trim();
  return '\n\n```' + lang + '\n' + cleaned + '\n```\n\n';
}

/** 列表块 → Markdown：ol 保留 1./2. 编号，ul 用 -；支持嵌套层级（缩进 2 空格/层） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 嵌套列表还原：旧实现用非贪婪 <li> 匹配，
 * 嵌套 <ul> 会被 inlineToMd 剥掉、层级永久丢失（用户实测四个平级项）。
 * 改栈式扫描 <ul>/<ol>/<li>：按列表栈深度给每项 2 空格缩进，父项在子列表开始时先收口。
 * 仍不走 DOM（主进程无 document），纯正则标签扫描。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · GFM 任务列表导出：识别 ul data-type="taskList" 与 li data-checked="true"，输出 - [ ] / - [x] */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 列表项行内转换透传 opts（标准 Markdown 图片相对路径） */
function listToMd(listHtml, opts) {
  const html = String(listHtml || '');
  const tagRe = /<(\/?)(ul|ol|li)\b([^>]*)>/gi;
  /* Beta.503：字面量匹配，与编辑器 taskList/taskItem 产出及落库白名单同源 */
  const isTaskList = a => a.indexOf('data-type="taskList"') >= 0 || a.indexOf("data-type='taskList'") >= 0;
  const isTaskItem = a => a.indexOf('data-type="taskItem"') >= 0 || a.indexOf("data-type='taskItem'") >= 0;
  const isChecked = a => a.indexOf('data-checked="true"') >= 0 || a.indexOf("data-checked='true'") >= 0;
  const items = []; // { depth, ordered, task, checked, text }
  const stack = []; // { tag, task }
  let cur = null;
  let lastIndex = 0;
  let m;
  const flush = () => {
    if (cur) {
      items.push(cur);
      cur = null;
    }
  };
  while ((m = tagRe.exec(html))) {
    const closing = !!m[1];
    const kind = m[2].toLowerCase();
    const attrs = m[3] || '';
    const between = html.slice(lastIndex, m.index);
    if (cur) cur.text += between;
    lastIndex = tagRe.lastIndex;
    if (kind === 'li') {
      if (closing) flush();
      else {
        flush(); // 上一个 li 未收口时兜底
        const parent = stack[stack.length - 1];
        cur = {
          depth: Math.max(0, stack.length - 1),
          ordered: !!(parent && parent.tag === 'ol'),
          task: !!(parent && parent.task) || isTaskItem(attrs),
          checked: isChecked(attrs),
          text: ''
        };
      }
      continue;
    }
    // ul / ol
    if (!closing) {
      flush();
      stack.push({ tag: kind, task: isTaskList(attrs) });
    } else {
      flush();
      stack.pop();
    }
  }
  flush();
  if (!items.length) return '';
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 有序列表按同层递增编号（旧实现所有项都输出 1.） */
  const counters = [];
  return items
    .map(it => {
      let marker = '-';
      if (it.ordered) {
        counters.length = it.depth + 1; // 丢弃更深层的计数，回到本层重新计
        counters[it.depth] = (counters[it.depth] || 0) + 1;
        marker = counters[it.depth] + '.';
      } else {
        counters.length = it.depth;
        counters[it.depth] = 0;
      }
      // Beta.503：任务列表在 marker 后补 GFM 勾选框 [x] / [ ]
      if (it.task) marker += ' ' + (it.checked ? '[x]' : '[ ]');
      /* taskItem 结构 = <label><input><span>副本文字</span></label><div><p>正文</p></div>。
       * label 里的 span 是 checkbox 的显示副本，与 div 正文重复。落库白名单会剥掉 <label>
       * 但留下其中文字，所以这里不能只删 label 标签——改为：task 项若含 <div>，只取 div 正文。 */
      let body = it.text;
      if (it.task) {
        const div = body.match(/<div\b[^>]*>([\s\S]*?)<\/div>/i);
        if (div) body = div[1];
        else body = body.replace(/<label\b[\s\S]*?<\/label>/gi, '');
      }
      const indent = '  '.repeat(it.depth);
      return indent + marker + ' ' + inlineToMd(body, false, opts).replace(/\n+/g, ' ').trim();
    })
    .join('\n');
}

/** 表格 → Markdown（单元格内行内格式走 inlineToMd，不再 stripTags） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 表格单元格行内转换透传 opts（标准 Markdown 图片相对路径） */
function tableToMd(tb, opts) {
  const rows = [...tb.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  if (!rows.length) return '';
  const cellsOf = r =>
    [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m =>
      inlineToMd(m[1], false, opts).replace(/\n/g, ' ').trim()
    );
  const out = [];
  rows.forEach((r, i) => {
    const cells = cellsOf(r);
    out.push('| ' + cells.join(' | ') + ' |');
    if (i === 0) out.push('| ' + cells.map(() => '---').join(' | ') + ' |');
  });
  return '\n' + out.join('\n') + '\n';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · htmlToMarkdown 增 opts 透传（onImage 图片改写）；缺省行为与原实现完全一致 */
function htmlToMarkdown(html, opts) {
  if (!html) return '';
  let s = String(html);

  // 先抽代码块占位（内部行内含 < >，不能被后续规则碰）
  const blocks = [];
  s = s.replace(/<pre[^>]*>[\s\S]*?<\/pre>/gi, m => {
    blocks.push(codeBlockToMd(m));
    return `§BLOCK${blocks.length - 1}§`;
  });

  // 标题（h1-h4；h5/h6 编辑器不产出、白名单不放行）
  s = s.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (m, c) => '\n\n# ' + inlineToMd(c, false, opts).trim() + '\n\n');
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (m, c) => '\n\n## ' + inlineToMd(c, false, opts).trim() + '\n\n');
  s = s.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (m, c) => '\n\n### ' + inlineToMd(c, false, opts).trim() + '\n\n');
  s = s.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (m, c) => '\n\n#### ' + inlineToMd(c, false, opts).trim() + '\n\n');

  // 引用（内部走 inlineToMd，粗斜体/删除线不丢）
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (m, c) => {
    const body = inlineToMd(c.replace(/<\/?p[^>]*>/gi, '\n'), false, opts).trim();
    return '\n\n' + body.split('\n').map(l => '> ' + l.trim()).join('\n') + '\n\n';
  });

  // 表格
  s = s.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (m, tb) => tableToMd(tb, opts));

  // 列表：逐个 <ol>/<ul> 块转换（用占位保护，避免内部 <li> 被全局规则再处理）
  s = s.replace(/<(ol|ul)[^>]*>([\s\S]*?)<\/\1>/gi, m => {
    const mdList = listToMd(m, opts);
    return '\n\n' + mdList + '\n\n';
  });

  // 段落 / 换行 / 分隔线
  s = s.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (m, c) => '\n\n' + inlineToMd(c, false, opts).trim() + '\n\n');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<hr[^>]*>/gi, '\n\n---\n\n');

  // 兜底：剩余任意标签走行内转换（剥掉不兼容样式标签、保留文字与合法格式）
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 兜底不二次解码：decode=false 只剥标签，
   * 之后统一 decodeEntities 一次。旧实现此处 decode 会把已转义的 &lt;tag&gt; 还原成 <tag> 又被当真标签剥掉。 */
  s = inlineToMd(s, false, opts);
  s = decodeEntities(s);

  // 代码块占位还原
  s = s.replace(/§BLOCK(\d+)§/g, (m, i) => blocks[Number(i)]);

  // 清理空白：行尾空格、3+ 连续换行压成 2
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return s;
}

function fieldRowsMd(p, defs) {
  const lines = [];
  for (const fd of defs || []) {
    const val = (p.fields && p.fields[fd.code]) || '';
    if (!val) continue;
    lines.push(`- **${fd.name}**（\`${fd.code}\`）：${val}`);
  }
  return lines.join('\n');
}

/** 生成 Markdown 文档（纯文本） */
function buildMd(posts, defs, options = {}) {
  const title = options.title || i18n.t('sys.exportTitle');
  const exportedAt = stamp();

  const blocks = posts
    .map((p, i) => {
      const tags = (p.tnames || '').split('；').filter(Boolean);
      const tagLine = tags.length ? `\n- ${i18n.t('sys.tagsLabel')}: ${tags.map(t => '#' + t).join(' ')}` : '';
      const fields = fieldRowsMd(p, defs);
      const fieldBlock = fields ? `\n\n**${i18n.t('sys.fieldsBlock')}**\n\n` + fields : '';
      const content = htmlToMarkdown(p.content_html || '');
      const contentBlock = content ? '\n\n' + content : '';
      return `## ${i + 1}. ${p.title}

- ${i18n.t('sys.metaStatus')}: ${p.status === 'draft' ? i18n.t('sys.statusDraft') : i18n.t('sys.statusPublished')}
- ${i18n.t('sys.metaRegion')}: ${p.rname || ''}
- ${i18n.t('sys.metaCategory')}: ${p.cname || i18n.t('sys.uncategorized')}${tagLine}
- ${i18n.t('sys.metaCreated')}: ${withTz(p.created_at)}${p.updated_at ? '　' + i18n.t('sys.metaUpdated') + ': ' + withTz(p.updated_at) : ''}${p.author_name ? '　' + i18n.t('sys.metaAuthor') + ': ' + p.author_name : ''}${fieldBlock}${contentBlock}`;
    })
    .join('\n\n---\n\n');

  return `# ${title}

> ${i18n.t('sys.exportFooter', { time: exportedAt, n: posts.length, app: APP_NAME, ver: exportVer() })}

${blocks}
`;
}

/** 生成用于打印为 PDF 的自包含 HTML（含内嵌图片） */
function buildPdfHtml(posts, defs, options = {}) {
  const title = options.title || i18n.t('sys.exportTitle');
  const exportedAt = stamp();

  const cards = posts
    .map((p, i) => {
      const fieldRows = (defs || [])
        .map(fd => {
          const val = (p.fields && p.fields[fd.code]) || '';
          if (!val) return '';
          return `<tr><td class="fk">${escHtml(fd.name)}<code class="fc">${escHtml(fd.code)}</code></td><td>${escHtml(val)}</td></tr>`;
        })
        .filter(Boolean)
        .join('');
      const tags = (p.tnames || '')
        .split('；')
        .filter(Boolean)
        .map(t => `<span class="tag">#${escHtml(t)}</span>`)
        .join('');
      const content = embedImages(p.content_html || '');
      return `
    <article class="card">
      <header>
        <span class="idx">${i + 1}</span>
        <h2>${escHtml(p.title)}</h2>
        <span class="status ${p.status === 'draft' ? 'draft' : 'pub'}">${p.status === 'draft' ? i18n.t('sys.statusDraft') : i18n.t('sys.statusPublished')}</span>
      </header>
      <div class="meta">
        <span class="chip">${escHtml(p.rname)}</span>
        <span class="chip">${escHtml(p.cname || i18n.t('sys.uncategorized'))}</span>
        ${tags}
      </div>
      ${fieldRows ? `<table class="ftbl"><tbody>${fieldRows}</tbody></table>` : ''}
      <div class="body">${content}</div>
      <footer><span>${i18n.t('sys.metaCreated')}: ${escHtml(withTz(p.created_at))}</span><span>${i18n.t('sys.metaUpdated')}: ${escHtml(withTz(p.updated_at))}</span>${p.author_name ? `<span>${i18n.t('sys.metaAuthor')}: ${escHtml(p.author_name)}</span>` : ''}</footer>
    </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>${escHtml(title)} - ${exportedAt}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: ${EXPORT_FONT_STACK}; background: #f4f5f7; color: #1a1a1a; line-height: 1.6; padding: 24px; }
  .doc-head { max-width: 900px; margin: 0 auto 24px; }
  .doc-head h1 { font-size: 22px; }
  .doc-head .info { color: #888; font-size: 13px; margin-top: 4px; }
  .container { max-width: 900px; margin: 0 auto; }
  .card { background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding: 20px 24px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.04); }
  .card header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
  .card .idx { width: 26px; height: 26px; border-radius: 50%; background: #3b6df0; color: #fff; display: grid; place-items: center; font-size: 13px; font-weight: 600; flex: none; }
  .card h2 { font-size: 16px; flex: 1; }
  .status { font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .status.pub { background: #d3f9d8; color: #2da44e; }
  .status.draft { background: #fff3cd; color: #997404; }
  .meta { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
  .chip, .tag { font-size: 12px; padding: 2px 9px; border-radius: 999px; background: #eef1f6; color: #555; }
  .tag { background: #e8f0ff; color: #3b6df0; }
  .ftbl { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 13px; }
  .ftbl td { padding: 7px 10px; border-bottom: 1px solid #f0f0f0; }
  .ftbl .fk { width: 200px; color: #888; }
  .fc { background: #f0f2f5; padding: 0 5px; border-radius: 4px; font-size: 11px; margin-left: 4px; }
  .body { line-height: 1.85; color: #222; user-select: text; }
  .body p { margin: 8px 0; }
  .body h2, .body h3, .body h4 { margin: 14px 0 6px; }
  .body img { max-width: 100%; border-radius: 8px; border: 1px solid #e4e7ec; margin: 8px 0; }
  .body blockquote { border-left: 3px solid #3b6df0; padding: 4px 14px; color: #666; margin: 10px 0; background: #f8f9fb; border-radius: 0 8px 8px 0; }
  .body ul, .body ol { padding-left: 24px; margin: 6px 0; }
  .body hr { border: none; border-top: 1px dashed #ccc; margin: 12px 0; }
  .body a { color: #3b6df0; }
  .body table { border-collapse: collapse; width: 100%; margin: 8px 0; }
  .body th, .body td { border: 1px solid #ddd; padding: 6px 10px; }
  .card footer { margin-top: 12px; padding-top: 10px; border-top: 1px dashed #eee; font-size: 12px; color: #aaa; display: flex; gap: 16px; }
  @media print { body { background: #fff; padding: 12px; } .card { box-shadow: none; page-break-inside: avoid; } }
</style>
</head>
<body>
<div class="doc-head">
  <h1>${escHtml(title)}</h1>
  <div class="info">${i18n.t('sys.exportFooter', { time: exportedAt, n: posts.length, app: APP_NAME, ver: exportVer() })}</div>
</div>
<div class="container">
${cards}
</div>
</body>
</html>`;
}

/* ★ Beta.331：htmlToMarkdown 对外导出 ★
 *   MCP 接口把正文交给 AI 时需要纯文本/Markdown，而不是带内联 base64 的 HTML。
 *   本文件已有一份完整的转换（代码块/标题/引用/列表/表格/行内格式都覆盖），
 *   再写第二份必然走偏 —— 导出复用即可。
 *   （它原本是 buildMd 的内部工具，导出不改变任何现有行为。） */
/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · txt 导出：从 htmlToMarkdown 派生的纯文本正文（单一来源，不重写 HTML 解析）
 *
 * 为什么要派生而不是另写一份 stripTags：
 *   htmlToMarkdown 已经把标题/列表/表格/代码块/行内格式按语义转好，
 *   txt 只需把 Markdown 的"标记符号"去掉、保留人类可读的层级与符号。
 *   另起一份 HTML→文本解析会与 Markdown 口径漂移（Beta.404 的旧坑）。
 */
function htmlToPlainText(html) {
  const md = htmlToMarkdown(html);
  return (
    md
      // 标题：去掉 # 前缀，保留文字；用空行维持段落层级
      .replace(/^#{1,4}\s+/gm, '')
      // 引用：去掉 > 前缀
      .replace(/^>\s?/gm, '')
      // 分隔线：txt 不需要
      .replace(/^---$/gm, '')
      // 行内标记：粗体/斜体/删除线/行内代码 → 纯文字
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      // 链接：[文字](url) → 文字（url 另起一行由 Markdown 源决定，txt 只留可读文字）
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // 无序列表符号 → 中文居中点，视觉上仍是可读列表
      .replace(/^[-+]\s+/gm, '· ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/** 字段 → txt 行（与 fieldRowsMd 同源，仅去标记） */
function fieldRowsTxt(p, defs) {
  return fieldRowsMd(p, defs)
    .split('\n')
    .filter(Boolean)
    .map(line => line.replace(/^-\s+\*\*(.+?)\*\*（`(.+?)`）：/, '$1（$2）：'))
    .join('\n');
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 buildTxt 纯文本导出
 * 生成纯文本 .txt（无 Markdown 标记，保留标题/列表/元信息的可读层级）。
 * 与 buildMd 共用同一套 post 遍历与字段/元信息口径，只是正文走 htmlToPlainText。
 */
function buildTxt(posts, defs, options = {}) {
  const title = options.title || i18n.t('sys.exportTitle');
  const blocks = posts
    .map((p, i) => {
      const tags = (p.tnames || '').split('；').filter(Boolean);
      const tagLine = tags.length ? `\n${i18n.t('sys.tagsLabel')}: ${tags.map(t => '#' + t).join(' ')}` : '';
      const fields = fieldRowsTxt(p, defs);
      const fieldBlock = fields ? `\n\n${i18n.t('sys.fieldsBlock')}\n\n` + fields : '';
      const content = htmlToPlainText(p.content_html || '');
      const contentBlock = content ? '\n\n' + content : '';
      return `${i + 1}. ${p.title}\n\n` +
        `${i18n.t('sys.metaStatus')}: ${p.status === 'draft' ? i18n.t('sys.statusDraft') : i18n.t('sys.statusPublished')}\n` +
        `${i18n.t('sys.metaRegion')}: ${p.rname || ''}\n` +
        `${i18n.t('sys.metaCategory')}: ${p.cname || i18n.t('sys.uncategorized')}${tagLine}\n` +
        `${i18n.t('sys.metaCreated')}: ${withTz(p.created_at)}` +
        (p.updated_at ? ` ${i18n.t('sys.metaUpdated')}: ${withTz(p.updated_at)}` : '') +
        (p.author_name ? ` ${i18n.t('sys.metaAuthor')}: ${p.author_name}` : '') +
        fieldBlock + contentBlock;
    })
    .join('\n\n──────────\n\n');
  return `${title}\n\n${i18n.t('sys.exportFooter', { time: stamp(), n: posts.length, app: APP_NAME, ver: exportVer() })}\n\n${blocks}\n`;
}

/* ===== 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（发展方案 1.3）=====
 * 目标：导出物能被 Obsidian / Hugo 等直接读 —— 每篇一个 .md（不再拼成合集）、
 * 自定义字段与标题/日期/分区/分类/标签进 YAML front matter、正文 base64 图片落
 * assets/<sha256 前 12 位>.<ext> 并以相对路径引用（同一图片全包只落一份）。
 * 复用 htmlToMarkdown（onImage 回调），不重写 HTML→Markdown。 */
function yamlScalar(v) {
  return JSON.stringify(String(v == null ? '' : v));
}
function stdMdName(title, used) {
  const base =
    String(title || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || i18n.t('sys.exportTitle');
  let name = base + '.md';
  let n = 2;
  while (used.has(name)) name = `${base}-${n++}.md`;
  used.add(name);
  return name;
}
function frontMatterMd(p, defs) {
  const L = [];
  L.push('title: ' + yamlScalar(p.title || ''));
  if (p.created_at) L.push('date: ' + yamlScalar(String(p.created_at)));
  if (p.updated_at) L.push('updated: ' + yamlScalar(String(p.updated_at)));
  if (p.rname) L.push('region: ' + yamlScalar(p.rname));
  if (p.cname) L.push('category: ' + yamlScalar(p.cname));
  const tags = String(p.tnames || '')
    .split('；')
    .map(x => x.trim())
    .filter(Boolean);
  if (tags.length) L.push('tags: [' + tags.map(yamlScalar).join(', ') + ']');
  if (p.author_name) L.push('author: ' + yamlScalar(p.author_name));
  const fv = (defs || [])
    .map(fd => [fd.code, p.fields ? p.fields[fd.code] : ''])
    .filter(([code, v]) => code && v != null && String(v) !== '');
  if (fv.length) {
    L.push('fields:');
    for (const [code, v] of fv) L.push('  ' + code + ': ' + yamlScalar(v));
  }
  return L;
}
/** @returns {{files: Array<{name:string, content:string}>, assets: Array<{name:string, buffer:Buffer}>}} */
function buildStandardMd(posts, defs) {
  const assets = new Map();
  const used = new Set();
  const files = [];
  const pickImage = src => {
    const m = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(String(src || ''));
    if (!m) return src;
    let ext = m[1].toLowerCase();
    if (ext === 'svg+xml') ext = 'svg';
    if (ext === 'jpeg') ext = 'jpg';
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length) return src;
    const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12) + '.' + ext;
    if (!assets.has(name)) assets.set(name, buf);
    return 'assets/' + name;
  };
  for (const p of posts || []) {
    const body = htmlToMarkdown(p.content_html || '', { onImage: src => pickImage(src) });
    const fm = frontMatterMd(p, defs);
    files.push({
      name: stdMdName(p.title, used),
      content: '---\n' + fm.join('\n') + '\n---\n\n' + body + '\n'
    });
  }
  return {
    files,
    assets: [...assets.entries()].map(([name, buffer]) => ({ name, buffer }))
  };
}

module.exports = { buildMd, buildPdfHtml, embedImages, htmlToMarkdown, htmlToPlainText, buildTxt, buildStandardMd };
