/**
 * Beta.404 契约 A：导出 Markdown 保真（能兼容 Markdown 的语义零丢失）。
 *
 * 用户决策③：「有些语义是 Markdown 支持、但当前导出器没转好（删除线 ~~、有序列表
 * 编号、代码块语言、引用/表格内的粗斜体被误剥）。这些要一并修吗？」→ 一并修复。
 *
 * ══════════ 判定口径：真实调用转换函数，锁输出而非锁实现 ══════════
 * 不 grep 正则写法，而是 require 真实 export-text.js 的 htmlToMarkdown(html)，
 * 断言输出含正确的 Markdown 标记。这样换任何等价实现都放行，只要输出对。
 *
 * 本契约在 GREEN 前应为 RED（这些语义当前全丢）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const { htmlToMarkdown } = require(path.join(ROOT, 'electron/services/export-text.js'));
const md = html => htmlToMarkdown(html);

/* ══════════════ A1 删除线 → GFM ~~ ══════════════ */
section('A1 删除线 s/strike → ~~text~~（GFM 支持，必须保留）');
{
  ok(/~~已删除~~/.test(md('<p><s>已删除</s></p>')), '★ <s> 转 ~~已删除~~');
  ok(/~~已删除~~/.test(md('<p><strike>已删除</strike></p>')), '★ <strike> 转 ~~已删除~~');
  ok(/保留 ~~删~~ 混排/.test(md('<p>保留 <s>删</s> 混排</p>')), '★ 行内混排中删除线不丢');
}

/* ══════════════ A2 有序/无序列表编号 ══════════════ */
section('A2 列表：ol 保留 1./2. 编号，ul 用 -（编号是 Markdown 语义）');
{
  const ol = md('<ol><li><p>第一</p></li><li><p>第二</p></li><li><p>第三</p></li></ol>');
  ok(/1\.\s*第一/.test(ol), '★ ol 第 1 项带「1.」编号');
  ok(/2\.\s*第二/.test(ol), '★ ol 第 2 项带「2.」编号');
  ok(/3\.\s*第三/.test(ol), '★ ol 第 3 项带「3.」编号');
  const ul = md('<ul><li><p>甲</p></li><li><p>乙</p></li></ul>');
  ok(/-\s*甲/.test(ul), '★ ul 用「- 」项目符号');
  ok(!/1\.\s*甲/.test(ul), '★ 反向：ul 不得冒充有序编号');
}

/* ══════════════ A3 代码块语言 ══════════════ */
section('A3 代码块：从 language-* 提取语言写到围栏');
{
  const js = md('<pre><code class="language-js">const a = 1;</code></pre>');
  ok(/```js/.test(js), '★ language-js → ```js 围栏带语言');
  ok(/const a = 1;/.test(js), '★ 代码内容保留');
  const plain = md('<pre><code>纯文本</code></pre>');
  ok(/```\s*\n?纯文本/.test(plain), '★ 无语言时仍输出裸围栏 ```');
}

/* ══════════════ A4 引用 / 表格内的行内格式 ══════════════ */
section('A4 引用与表格单元格内的粗体/斜体/删除线/行内代码不被 stripTags 误剥');
{
  const bq = md('<blockquote><p>这是<strong>粗</strong>和<em>斜</em>与<code>码</code></p></blockquote>');
  ok(/> .*\*\*粗\*\*/.test(bq), '★ 引用内粗体保留 **粗**');
  ok(/> .*\*斜\*/.test(bq), '★ 引用内斜体保留 *斜*');
  ok(/> .*`码`/.test(bq), '★ 引用内行内代码保留 `码`');
  const tbl = md('<table><tbody><tr><td><strong>头</strong></td><td><em>值</em></td></tr></tbody></table>');
  ok(/\*\*头\*\*/.test(tbl), '★ 表格单元格内粗体保留');
  ok(/\*值\*/.test(tbl), '★ 表格单元格内斜体保留');
}

/* ══════════════ A5 不兼容样式不得出现在导出结果 ══════════════ */
section('A5 不兼容样式（即使 HTML 里残留）导出时连标签带样式清除');
{
  const dirty = md('<p><u>下</u><sup>上</sup><sub>下标</sub><mark>高</mark><span style="color:red;font-size:20px">色</span></p>');
  ok(!/<u>/.test(dirty), '★ 导出无 <u> 标签');
  ok(!/<mark>/.test(dirty), '★ 导出无 <mark> 标签');
  ok(!/<sup>/.test(dirty), '★ 导出无 <sup> 标签');
  ok(!/<sub>/.test(dirty), '★ 导出无 <sub> 标签');
  ok(!/style=/.test(dirty), '★ 导出无 style 属性');
  /* 文字本身一字不丢 —— 去样式不等于删内容 */
  ok(/下/.test(dirty) && /高/.test(dirty) && /色/.test(dirty), '★ 去样式后文字内容仍在');
}

done();
