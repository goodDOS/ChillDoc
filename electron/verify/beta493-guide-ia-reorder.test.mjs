/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 新建契约：软件说明信息架构按「使用功能远近」重排 + 清理多余按钮。
 *
 * 【联网对齐概念】NN/g 渐进披露（progressive disclosure）：按使用频率分层——高频/核心任务前置，
 *   高级/技术/边界内容后置；层级 ≤ 2；导航标签用业务语言。用户所说「按使用功能远近顺序」即此语义，
 *   不是按内部能力清单顺序（现状），也不是简单倒序。
 *
 * 【重排目标（5 层）】
 *   L1 上手：quickstart → credentials
 *   L2 日常能力：capabilities → search → backup
 *   L3 扩展能力：share → site → mcp → ai-test
 *   L4 技术参考：paths（归位）→ security
 *   L5 排障与边界：troubleshoot → boundary
 *
 * 【多余按钮清理】
 *   · TOC 首项 h1「软件说明」点击＝回顶，与右下角 BackToTop 重复 → headings 只取 h2
 *   · 正文末尾 gd-logbar「打开日志目录」与故障排查 c5 文案 + 设置页重复 → 连同 openLogDir 死代码一并删
 *
 * 【约束】beta465 只锁 id 存在 + 块类型齐全，不锁顺序 → 重排不破坏 beta465。
 * 运行：node electron/verify/beta493-guide-ia-reorder.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 索引追溯：契约文件头统一承载本轮注释，正文锚点在下方逐条说明 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/* 剥注释：块顺序断言只看真实代码，注释里写的章节名会干扰顺序提取 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const doc = strip(read('src/pages/guide-doc.js'));
const render = strip(read('src/components/guide/GuideDoc.vue'));
const ledger = read('electron/verify/attribution-ledger.mjs');
const runTests = read('scripts/run-tests.mjs');

section('1. 章节按使用功能远近重排（L1 上手 → L5 边界）');
{
  const ids = [...doc.matchAll(/t:\s*'h2',\s*id:\s*'([^']+)'/g)].map(m => m[1]);
  const expected = ['quickstart', 'credentials', 'capabilities', 'search', 'backup', 'share', 'site', 'mcp', 'ai-test', 'security', 'troubleshoot', 'boundary'];
  ok(JSON.stringify(ids) === JSON.stringify(expected), `★★ h2 顺序 = ${expected.join(' → ')}（实际 ${ids.join(' → ')}）`);
  ok(ids.indexOf('search') < ids.indexOf('mcp'), '★ 全局搜索（日常）在 MCP（扩展）之前');
  ok(ids.indexOf('backup') < ids.indexOf('mcp'), '★ 备份迁移（日常）在 MCP（扩展）之前');
  ok(ids.indexOf('security') > ids.indexOf('ai-test'), '★ 安全完整性（技术参考）在扩展能力之后');
  ok(ids.indexOf('troubleshoot') > ids.indexOf('security'), '★ 故障排查在技术参考之后');
  ok(ids.indexOf('boundary') === ids.length - 1, '★ 适用边界在最后');
}

section('2. paths 技术规格归位到技术参考区');
{
  const pathsIdx = doc.indexOf("t: 'paths'");
  const aiIdx = doc.indexOf("id: 'ai-test'");
  const secIdx = doc.indexOf("id: 'security'");
  const shareIdx = doc.indexOf("id: 'share'");
  const between = doc.slice(shareIdx, pathsIdx);
  ok(pathsIdx > aiIdx && pathsIdx < secIdx, '★ paths 位于 ai-test 之后、security 之前（技术参考区）');
  ok(['site', 'mcp', 'ai-test'].every(id => between.includes(`id: '${id}'`)), '★★ share 与 paths 之间隔着 site/mcp/ai-test（不再 share 后直接悬挂 paths）');
}

section('3. TOC 只取 h2（去掉与返回顶部重复的首项 h1）');
{
  ok(/props\.blocks\.filter\(b => b\.t === 'h2'\)/.test(render), '★★ headings 只 filter h2，不再把 h1 列入目录');
  ok(!/props\.blocks\.filter\(b => b\.t === 'h1'/.test(render), 'headings 不再包含 h1 首项');
}

section('4. 删除正文末尾多余「打开日志目录」按钮与死代码');
{
  ok(!/gd-logbar/.test(render), '★ 按钮容器 gd-logbar 已删除');
  ok(!/openLogDir/.test(render), '★ openLogDir 函数已删除');
  ok(!/A\.logOpen/.test(render), 'A.logOpen 调用已删除');
  ok(!/from '\.\.\/\.\.\/api'/.test(render), '死 import（A）已清理');
  ok(!/toastInfo|toastErr/.test(render), '死 import（toast）已清理');
}

section('5. 追溯台账与契约注册');
{
  ok(/493: 'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 493 轮型号');
  ok(/const R493 = \[/.test(ledger), 'R493 段清单存在');
  ok(/\.\.\.R492,[\s\S]{0,80}\.\.\.R493/.test(ledger), 'R493 并入 LEDGER');
  ok(/beta493-guide-ia-reorder\.test\.mjs/.test(runTests), '契约已注册到 run-tests');
}

done();
