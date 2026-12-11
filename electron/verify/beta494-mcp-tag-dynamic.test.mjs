/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · 新建契约：MCP 浮窗标题栏状态标签改为随真实状态动态切换。
 *
 * 【联网对齐概念】Status Badge（状态徽章，A3S Lab / Redpanda UI / Swisscom DS，2026-12-09 检索）：
 *   状态徽章用于「随时间变化的状态」，须有明确语义枚举（active 运行中 / neutral 暂停·未启动），
 *   文字始终可见且简短；「静态分类」才用普通 Badge。用户所说「工作中改为动态变化」即此语义——
 *   让标签随 running/paused 真实状态切换，而不是恒显「工作中」。本轮用户选「仅状态文字切换」，不加动画。
 *
 * 【Bug 根因】ownerTag 旧判据 = status.paused ? 已暂停 : 工作中，漏了 status.running：
 *   浮窗可见时 owner==='mcp'，若服务实际没跑（running=false, paused=false）仍误显「工作中」。
 *   而模板 .fl-tag 的 off 判据已正确用 paused || !running —— 样式对、文字错，修复点仅 ownerTag 一处。
 *
 * 【三态模型】
 *   !running            → tools.mcpNoService（未启动，复用现有 12 语 key）
 *   running && paused   → tools.mcpTagPaused（已暂停）
 *   running && !paused  → tools.mcpTagActive（工作中）
 *   判据顺序：!running 最根本（服务没跑就谈不上暂停），必须排在 paused 之前。
 *
 * 运行：node electron/verify/beta494-mcp-tag-dynamic.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · 索引追溯：契约文件头统一承载本轮注释，正文锚点在下方逐条说明 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/* 剥注释：判据断言只看真实代码，注释里写的旧判据会干扰匹配 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const vue = read('src/components/McpWorkFloat.vue');
const code = strip(vue);
const ledger = read('electron/verify/attribution-ledger.mjs');
const runTests = read('scripts/run-tests.mjs');

/* 取 ownerTag 的 computed 表达式（允许跨行），用于判据顺序断言 */
const ownerExpr = (code.match(/const ownerTag = computed\(\(\)\s*=>\s*([\s\S]*?)\);/) || [])[1] || '';

section('1. ownerTag 三态判据（未启动 / 已暂停 / 工作中）');
{
  ok(/const ownerTag = computed/.test(code), 'ownerTag 仍是 computed（保持响应式动态）');
  ok(/!status\.running/.test(ownerExpr), '★ 判据含 !status.running（服务未启动态）');
  ok(/mcpNoService/.test(ownerExpr), '★ 未启动态复用 tools.mcpNoService（12 语已有，不新增 key）');
  ok(/mcpTagPaused/.test(ownerExpr), '判据含 tools.mcpTagPaused（已暂停态）');
  ok(/mcpTagActive/.test(ownerExpr), '判据含 tools.mcpTagActive（工作中态）');
}

section('2. 判据顺序与旧两态退役');
{
  const noRun = ownerExpr.indexOf('!status.running');
  const paused = ownerExpr.indexOf('status.paused');
  ok(noRun > -1 && paused > -1 && noRun < paused, '★★ !status.running 排在 status.paused 之前（服务没跑就谈不上暂停）');
  /* 旧两态 = 最外层直接 paused ? 已暂停 : 工作中；新三态最外层必须是 !running。
   * 不能用子串「paused ? … : …」判旧两态——新三态第 2、3 层恰好含同样子串，会误报。 */
  ok(ownerExpr.trim().startsWith('!status.running'),
    '旧两态判据已退役（最外层判据从 status.paused 改为 !status.running）');
}

section('3. 文字与样式同源（标签 off 态判据仍含 !running）');
{
  ok(/:class="\{ off: status\.paused \|\| !status\.running \}"/.test(code),
    '★ .fl-tag 的 off 判据含 paused || !running（灰点与「未启动」文字一致）');
}

section('4. 就近追溯与台账 / 注册');
{
  const ctx = vue.split('\n');
  const idx = ctx.findIndex(l => l.includes('const ownerTag = computed'));
  const above = ctx.slice(Math.max(0, idx - 6), idx).join('\n');
  ok(/Beta\.494/.test(above), '★ ownerTag 正上方有 Beta.494 就近追溯注释');
  ok(/hy4flash-free/.test(above), 'ownerTag 就近注释含详细型号 hy4flash-free');
  ok(/494:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 494');
  ok(/const R494 = \[/.test(ledger) && /\.\.\.R494/.test(ledger), 'R494 段已定义并并入 LEDGER');
  ok(/'electron\/verify\/beta494-mcp-tag-dynamic\.test\.mjs',/.test(runTests), 'beta494 契约已注册到 run-tests');
}

done();
