/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 本契约文件：Markdown 嵌套列表/代码块/尖括号往返 */
/**
 * Beta.491 · 用户实测【严重/中】三组正文结构丢失：
 *   ④ 嵌套列表变四个平级项、项间插空行；有序列表逐项插空行。
 *   ⑤ 「尖括号：<tag>」读回变「尖括号：」—— 尖括号内容被剥离。
 *   ⑥ 代码块（围栏 + 4 空格缩进）内容与缩进丢失。
 *
 * 根因：
 *   · 写入口 markdownToHtmlLite 只认 `^[-*+]\s+`（不认缩进 ⇒ 嵌套项变段落）、不认围栏/缩进代码块；
 *   · 读出口 htmlToMarkdown 的兜底 `inlineToMd(s)` 对已含解码实体的整串**二次解码**：
 *     `&lt;tag&gt;` → `<tag>` 后被 stripTags 当真标签剥掉（内容丢失）。
 *
 * 修复：
 *   ① markdownToHtmlLite 支持嵌套 ul/ol（按缩进层级、规范 li 嵌套）、围栏代码块、4 空格缩进代码块；
 *   ② htmlToMarkdown 兜底改为「只剥标签不二次解码」，最后统一解码一次（先剥后解码 ⇒ 不会再造出标签）。
 */
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
const { setupAccount } = await import('./_acct-fixture.mjs');
const db = require(path.join(ROOT, 'electron/db.js'));
const W = require(path.join(ROOT, 'electron/api/tools-write.js'));
const ET = require(path.join(ROOT, 'electron/services/export-text.js'));

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const section = t => console.log('\n== ' + t + ' ==');

const acct = await setupAccount(db, { name: 'md结构', mac: 'A-FAKE-MAC-B491A', prefix: 'b491a-' });
const uid = acct.uid;
db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
const rid = db.listRegions().find(r => r.name === '华东').id;

/** 完整往返：markdown → HTML → 落库 → 读回 → markdown */
function roundtrip(md) {
  const html = W.markdownToHtmlLite(md);
  const p = db.savePost({ title: 'T', regionId: rid, categoryId: null, no: '', contentHtml: html, fields: {}, tags: [] }, uid);
  return { html, back: ET.htmlToMarkdown(db.getPost(p.id).content_html) };
}

section('1. 尖括号往返（⑤）');
{
  const { html, back } = roundtrip('尖括号：<tag>');
  ok(html.includes('&lt;tag&gt;'), '写入时尖括号被转义成实体（不当标签）');
  ok(back.includes('<tag>'), `★ 读回保留 <tag>（实得 ${JSON.stringify(back)}）`);
}

section('2. 嵌套列表往返（④）');
{
  const { html, back } = roundtrip('- 第二项\n  - 嵌套子项 A\n  - 嵌套子项 B');
  ok(/<li>[^<]*第二项[\s\S]{0,80}<ul>/.test(html), '★ 写入生成嵌套 <ul>（父 li 内）');
  ok(/^ {2}- 嵌套子项 A$/m.test(back), `★ 读回保留嵌套缩进与层级（实得 ${JSON.stringify(back)}）`);
  ok(!/\n\n- 嵌套子项/.test(back), '读回嵌套项之间没有多余空行');
}

section('3. 有序列表（④）');
{
  const { html, back } = roundtrip('1. 有序一\n2. 有序二');
  ok(/<ol>/.test(html), '★ 写入生成 <ol>');
  ok(/^1\. 有序一$/m.test(back) && /^2\. 有序二$/m.test(back), `★ 读回有序列表逐项单行（实得 ${JSON.stringify(back)}）`);
  ok(!/\n\n2\. 有序二/.test(back), '有序列表项之间没有空行');
}

section('4. 围栏代码块（⑥）');
{
  const { html, back } = roundtrip('```\nconst a = 1 < 2;\n  indented();\n```');
  ok(/<pre><code>/.test(html), '★ 写入生成 <pre><code>');
  ok(html.includes('&lt;'), '代码块内 < 被转义（不当标签）');
  ok(/```[\s\S]*1 < 2[\s\S]*```/.test(back), `★ 读回还原围栏代码块（实得 ${JSON.stringify(back)}）`);
  ok(/^ {2}indented\(\);$/m.test(back), '代码块内缩进保留');
}

section('5. 4 空格缩进代码块（⑥）');
{
  const { html, back } = roundtrip('    缩进代码块测试');
  ok(/<pre><code>/.test(html), '★ 写入生成 <pre><code>');
  /* 读回形态：缩进代码块 ↔ 围栏代码块是 Markdown 等价语法（同为代码块、内容不做行内解析），
   * 只要内容完整保留在代码块里即算还原；不强制读回仍是 4 空格形态。 */
  ok(
    /```[\s\S]*缩进代码块测试[\s\S]*```/.test(back) || /^ {4}缩进代码块测试$/m.test(back),
    `★ 读回保留为代码块且内容完整（实得 ${JSON.stringify(back)}）`
  );
}

section('6. 兜底不二次解码（⑤ 根因）');
{
  // 直接验证 htmlToMarkdown：已解码实体不会再被 stripTags 当标签
  const out = ET.htmlToMarkdown('<p>a &lt;b&gt; c</p>');
  ok(out.includes('<b>'), `htmlToMarkdown 保留实体解码后的尖括号（实得 ${JSON.stringify(out)}）`);
  // 裸文本里的 & 不丢
  ok(ET.htmlToMarkdown('<p>x &amp; y</p>').includes('&'), '& 实体解码为 &');
}

section('7. 台账与编排');
const fsmod = await import('node:fs');
const ledger = fsmod.readFileSync(path.join(ROOT, 'electron/verify/attribution-ledger.mjs'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
ok(/const R491 = \[/.test(ledger), 'R491 段清单存在');
ok(/\.\.\.R490,\s*\.\.\.R491/.test(ledger), 'R491 并入 LEDGER');
ok(/beta491-markdown-structure\.test\.mjs/.test(fsmod.readFileSync(path.join(ROOT, 'scripts/run-tests.mjs'), 'utf8')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
