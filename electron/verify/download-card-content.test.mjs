/**
 * Beta.357：下载卡片文案解析契约。
 *
 * 背景（真实缺陷，用户发现「打包是不是有问题」引出）：
 *   上一版卡片正文里，「本次更新」是占位句「本次为打包构建，无功能变更」，
 *   「质量自检」却列出了「forest 侧栏改回深色 / 报红 1 条」这类**反向变异状态**
 *   —— 那是验收清单里我故意破坏实现做的变异验证项，被脚本当成真实缺陷展示了；
 *   还混进了上一轮的旧数字 89/89（实际 90/90）。
 *
 * 三层根因（都已修，本文件逐层锁死防复发）：
 *   1. 改动点靠表格抽取 → 清单里改动点是 `### N. 标题` + 段落，抽不到 → 占位句。
 *      修法：从编号标题抽（extractChangeHeadings）。
 *   2. 门禁靠 `/门禁/` 宽泛匹配小节 → 命中「门禁与活性验证」后吞掉变异表/旧契约表。
 *      修法：只认「门禁结果」节下表头含「门禁」的表（extractGateTable + isGateHeader）。
 *   3. 聚合两份清单时旧数字混入 → 新清单优先 + 按 name 去重。
 *
 * ★ 本测试直接把清单原文喂给纯函数 parseChecklistMarkdown，不依赖产物空间 mtime，
 *   也不读真实卡片文件 —— 避免「关键词存在就算过」的假绿（上一版我就这样漏掉的）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';
import { parseChecklistMarkdown } from '../../scripts/gen-download-card.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const md387 = read('验收清单-CloseBook.387-托盘滚动条与五项修复.md');
const md388 = read('验收清单-CloseBook.388-收藏夹页面化与标签栏视觉.md');

section('1. 改动点从编号标题抽取（本轮 8 条，不落占位句）');
{
  const r = parseChecklistMarkdown([md388]);
  ok(r.changes.length === 8, `本轮改动点抽满 8 条（实测 ${r.changes.length} 条）`);
  const joined = r.changes.map((c) => c.label + c.desc).join('|');
  for (const kw of ['收藏夹', '导航栏改回浅色', '浮窗文字选色', '工具栏图标', '标签卡已选', '首页卡片', '标签栏 blur']) {
    ok(joined.includes(kw), `改动点含「${kw}」`);
  }
  ok(!/同类排查/.test(joined), '改动点不含「同类排查」小节（旧实现把它的表格当成改动）');
  ok(r.changes.every((c) => c.label && c.desc), '每条改动点都有标题与说明，卡片不会出现光秃秃的半句');
}

section('2. 改动点只取最新清单（不堆上一轮的旧改动）');
{
  const r = parseChecklistMarkdown([md387, md388]);
  ok(r.changes.length === 8, `跨两份清单喂入时改动点仍只取最新一轮 8 条（实测 ${r.changes.length} 条）`);
  const joined = r.changes.map((c) => c.label).join('|');
  ok(!/托盘菜单|登录统计|新建文档页面白屏/.test(joined), '改动点不含上一轮 387 的旧条目');
  ok(r.changes.every((c) => c.desc !== '---'), '说明文字不是 Markdown 分隔线');
}

section('3. 门禁只认门禁表（不含变异项、不含旧数字）');
{
  const r = parseChecklistMarkdown([md387, md388]);
  const q = r.quality.map((x) => x.name + x.result).join('|');
  ok(q.includes('90/90'), `质量自检取本轮最新 90/90（实测 ${q}）`);
  ok(!q.includes('89/89'), '质量自检不含上一轮旧数字 89/89');
  ok(!/报红|变异|侧栏改回深色|改回居中|换成 hover 色/.test(q), '质量自检不含任何反向变异状态');
  const names = r.quality.map((x) => x.name);
  ok(names.some((n) => /lint/.test(n)) && names.some((n) => /build/.test(n)), '门禁含 lint 与 build 等关键项');
  ok(names.every((n) => /^npm(\s+run)?\s/.test(n)), '门禁项名均为 npm 命令（含 npm test 内置命令；不是「文件」/「变异」等表头误入）');
}

section('4. 已知限制归一（未实机验证只出现一次）');
{
  const r = parseChecklistMarkdown([md387, md388]);
  const uv = r.warns.filter((w) => /^未实机验证/.test(w));
  ok(uv.length === 1, `「未实机验证」归一为 1 条（实测 ${uv.length} 条）`);
  ok(r.warns.every((w) => !/未打包|如需发布|npm run pack/.test(w)), '已知限制已剔除打包状态句（卡片是打包产物，那些句子在卡片语境是假话）');
}

section('5. 空输入退回空结果（不产生伪文案）');
{
  const empty = parseChecklistMarkdown([]);
  ok(empty.changes.length === 0 && empty.quality.length === 0 && empty.warns.length === 0, '空清单输入 → 三段皆空，由调用方决定兜底');
}

section('6. 改动小节措辞兼容「本次改动 / 改动」（Beta.358 真 bug）');
{
  /* 真实缺陷：Beta.358 打包时，最新清单（393）的小节标题写的是「三、改动」，
   * 而脚本只认「改动点」——结果 changes 为空，卡片正文回退到
   * 「本次为打包构建，无功能变更」，明明这一版含三轮功能改动。
   * 388 之前都写「本次改动点」所以一直没暴露；措辞一变就断裂，说明匹配面太窄。
   * 三种措辞都必须能抽到编号条目。 */
  const md390 = read('验收清单-CloseBook.390-收藏夹结构对齐大区页.md');
  const md391 = read('验收清单-CloseBook.391-登录折线图节点提示.md');
  const md392 = read('验收清单-CloseBook.392-星标移位与导出面板毛玻璃与点击被吞.md');
  const md393 = read('验收清单-CloseBook.393-工具栏与标签栏垂直对齐.md');

  const r390 = parseChecklistMarkdown([md390]);
  ok(r390.changes.length > 0, `「本次改动点」措辞仍可解析（390 → ${r390.changes.length} 条）`);

  const r391 = parseChecklistMarkdown([md391]);
  ok(r391.changes.length > 0, `★「本次改动」措辞可解析（391 → ${r391.changes.length} 条，旧实现为 0）`);

  const r392 = parseChecklistMarkdown([md392]);
  ok(r392.changes.length > 0, `★「本次改动」措辞可解析（392 → ${r392.changes.length} 条，旧实现为 0）`);

  const r393 = parseChecklistMarkdown([md393]);
  ok(r393.changes.length > 0, `★「改动」措辞可解析（393 → ${r393.changes.length} 条，旧实现为 0 —— 这正是 Beta.358 卡片落占位句的根因）`);
  const j393 = r393.changes.map((c) => c.label + c.desc).join('|');
  ok(/margin-top|补偿|算式|单一来源/.test(j393), '★ 393 改动点确实抽到工具栏补偿/算式内容（不是抽到别的节）');
  ok(r393.changes.every((c) => c.label && c.desc), '393 每条改动点都有标题+说明');
  /* ★ 说明不能是代码围栏语言标记：393 改动点 1 标题下紧跟 ```css，
     旧实现把语言标记「css」当说明，卡片显示成「…：css」。 */
  ok(r393.changes.every((c) => !/^(css|js|json|bash|html|vue|ts)$/i.test(c.desc.trim())),
    `★ 说明不含代码围栏语言标记（实测 desc: ${r393.changes.map((c) => c.desc).join(' / ')}）`);

  /* 门禁段不受措辞放宽影响：仍只认门禁表，不吞变异表。
     393 有「门禁结果」表，应抽到 lint/test/build，且不含变异项。 */
  const q393 = r393.quality.map((x) => x.name + x.result).join('|');
  ok(/lint|test|build/.test(q393), '措辞放宽后门禁仍抽到 lint/test/build');
  ok(!/报红|变异/.test(q393), '措辞放宽后门禁仍未混入变异状态');
}

section('7. CloseBook.<N> 清单的带括号后缀标题可解析（Beta.363 打包实测缺陷）');
{
  /* 真实缺陷：Beta.403/404 把改动点小节写成「改动点（根因 → 方案）」，
   * 旧解析器要求标题精确等于「改动点」，导致改动点抽 0 条、卡片退化成
   * 「本次为打包构建，无功能变更」。同时清单命名从 CloseBook.<N> 切到
   * Beta.<N>，readChecklists 旧正则只认 CloseBook 会把本轮清单全过滤掉。
   * 本节锁定「括号后缀标题」这一半（纯函数可测）；命名过滤那一半由
   * pack-dist-space / 打包后卡片内容实测守护。 */
  const md404 = read('验收清单-CloseBook.404-富文本样式收敛与Markdown保真.md');
  const r = parseChecklistMarkdown([md404]);
  ok(r.changes.length >= 5, `★「改动点（根因 → 方案）」标题可解析出改动点（实测 ${r.changes.length} 条，旧实现为 0）`);
  // 说明文字为可选：Beta.404 的 2.2/2.3/2.4 标题下直接跟列表（无段落），解析器跳过列表项属正确行为。
  // 只要求 label 齐全且至少两条带段落说明，避免把「标题下用列表书写」误判为解析缺陷。
  ok(r.changes.every((c) => c.label), '每条改动点都有标题，卡片不出现光秃半句');
  ok(r.changes.filter((c) => c.desc).length >= 2, '至少两条改动点带段落说明（标题下用列表书写的允许无 desc）');
  const joined = r.changes.map((c) => c.label + c.desc).join('|');
  ok(/Markdown/.test(joined) && /白名单|编辑器/.test(joined), '★ 抽到的是 Beta.404 真实改动（Markdown/白名单/编辑器），非占位句');
  ok(r.quality.length >= 4, '门禁表仍可抽到（Beta.363 实测 6 条）');
  ok(r.warns.length >= 1, '已知限制仍可抽到（Beta.363 实测 3 条）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 新增小节：字母分组标题 + 表格行也要能抽出改动点 */
/* 真实缺陷（Beta.427 打包实测）：426/427 两份清单把改动点写成
 *   `### A. 直接需求：…` 分组标题 + `| # | 改动 | 文件 | 做法 |` 表格，
 * 旧解析器只认 `### N.` 数字标题、并整行跳过 `|` 开头的表格，
 * 结果改动点抽 0 条 → 卡片正文退化成「本次为打包构建，无功能变更」，
 * 而这一版实际含「时间弹层补毛玻璃」等功能修复。
 * 语义：字母标题是**分组名**，不单独成条；该组的条目来自其下的表格行，
 * 且每条带分组名前缀（卡片里能看出归属）。 */
{
  const mdA = ['## 一、本次改动点', '### A. 直接需求：某某修复', '',
    '| # | 改动 | 文件 | 做法 |', '|---|------|------|------|',
    '| 1 | 底色改走玻璃变量 | `a.vue` | 写 var() 回落值 |',
    '| 2 | 登记到浮层档 | `b.css` | 补选择器 |'].join('\n');
  const rA = parseChecklistMarkdown([mdA]);
  ok(rA.changes.length === 2, `★「### A. 分组」下的表格行逐条抽出（实测 ${rA.changes.length} 条，旧实现为 0 条且卡片写「无功能变更」）`);
  ok(rA.changes.some(c => /底色改走玻璃变量/.test(c.label)), '★ 表格行抽出的是「改动」列，不是序号或文件名');
  ok(rA.changes.some(c => /var\(\) 回落值/.test(c.desc)), '★ 表格行抽出的是「做法」列作为说明');
  ok(rA.changes.every(c => /^直接需求：某某修复 · /.test(c.label)), '★ 每条带字母分组名前缀（可看出归属）');
  ok(!rA.changes.some(c => c.label === '直接需求：某某修复'), '分组标题不单独成条（避免与首行内容重复）');
}

/* 真实缺陷（Beta.377 打包实测）：443/444 清单把改动点大节写成
 *   `## 一、这轮到底改了什么`，旧措辞正则只认「改动/改动点/本次改动」，
 *   changes 抽 0 条 → 卡片正文退化成「本次为打包构建，无功能变更」，
 *   而这一版实际含「回退编辑页 / 便签闹钟同行 / 纸底配色」等功能修复。
 * 语义：把措辞模式统一为「(本次|这轮|这次)? + (改动点|改动|改了什么|到底改了什么)」，
 * 一处放宽、所有措辞清单受益；收束条件不变，不会误吞「逐条怎么验/门禁/同类排查」。 */
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 新增小节：大节标题措辞「这轮到底改了什么 / 这次改了什么」也要能抽出改动点 */
  const md444 = read('验收清单-CloseBook.444-回退编辑页与便签闹钟同行.md');
  const md443 = read('验收清单-CloseBook.443-便签闹钟纸底配色.md');
  const r444 = parseChecklistMarkdown([md444]);
  const r443 = parseChecklistMarkdown([md443]);
  ok(r444.changes.length >= 3, `★「这轮到底改了什么」大节抽出 444 改动点（实测 ${r444.changes.length} 条，旧实现为 0 → 卡片写「无功能变更」）`);
  ok(r443.changes.length >= 3, `★ 443 改动点同样抽出（实测 ${r443.changes.length} 条）`);
  const j444 = r444.changes.map(c => c.label + c.desc).join('|');
  ok(/回退|闹钟|圆点/.test(j444), '★ 抽到的是 444 真实改动（回退编辑页 / 闹钟同行），非占位句');
  const j443 = r443.changes.map(c => c.label + c.desc).join('|');
  ok(/纸底|配色|PhaseIcon|对比度/.test(j443), '★ 抽到的是 443 真实改动（纸底配色），非占位句');
  ok(!/逐条怎么验|已知限制|门禁结果|同类排查/.test(j444 + j443), '措辞放宽后仍未误吞「逐条怎么验/门禁/同类排查」等节');
  ok(r444.quality.length >= 3, '措辞放宽后门禁表仍可抽到（含 npm test / 追溯 / build）');
}

done();
