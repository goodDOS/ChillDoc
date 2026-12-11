/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 新建契约：工具页卡片化 + 全局刷新联动 + 图标语义不重复
 *
 * 【联网对齐】NN/g Cards（卡片=异构内容分组 + 通往详情的入口点，适合 dashboard 概览）与
 *   progressive disclosure（默认概览、按需展开，避免一次全展开杂乱）——据此重构工具页为
 *   「三卡概览 + 手风琴展开」。NN/g Bad Icons（同形多义/同义多形会让人困惑）据此立图标语义规矩。
 *
 * 【守住六件事】
 *   ① 工具页卡片式：三张卡默认概览，component :is 按需展开，不再平铺三个长表单；
 *   ② 全局刷新联动：ToolsPage 监听 bus.refresh 并调用面板 load（修复「刷新页面按钮状态不更新」）；
 *   ③ 面板 expose：三个面板各自暴露 load + status，状态单一来源；
 *   ④ 图标一形一义：卡片 terminal/key/download 各一，不重复；
 *   ⑤ 无同形多义：MCP 恢复运行用 rotate-cw 而非全局刷新的 refresh；download 不再一词三用；
 *   ⑥ 规矩落地：图标语义规矩用户级+项目级各一份。
 *
 * 运行：node electron/verify/beta463-tools-card-refresh.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, section, done } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');

section('1. 工具页卡片式入口');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/class="tool-grid"/.test(tools), '★ 工具页改为卡片网格（tool-grid）');
  ok(/class="tool-card"/.test(tools), '★ 每张工具是独立卡片');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · Beta.470 已把手风琴（open + v-show）换成主窗内换页（detailId），
   * 旧三条断言锁死废弃架构；Beta.475 再改常驻挂载（:hidden），统一校正为现状。 */
  ok(/<component\s+v-for=[\s\S]{0,80}:is="comp"/.test(tools), '★ 面板经 component :is 常驻挂载');
  ok(/:hidden="detailId !== d\.id"/.test(tools), '★ 面板仅 hidden 切换（详情换页，非手风琴）');
  ok(/const detailId = computed/.test(tools), '详情判据来自 detailId（主窗内换页单一来源）');
  ok(!/<ApiSection[\s/>]/.test(tools.split('<script')[0]), '模板里不再平铺 ApiSection 长表单');
}

section('2. 全局刷新联动（修复按钮状态不更新）');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/bus\.on\('refresh',\s*onGlobalRefresh\)/.test(tools), '★★ 工具页监听全局 refresh 广播');
  ok(/bus\.off\('refresh',\s*onGlobalRefresh\)/.test(tools), '卸载时退订，避免重复监听');
  ok(/list\.map\(p => p\.load\(\)\)/.test(tools), '★ 刷新时调用各面板 load 重读状态');
  ok(/Promise\.allSettled/.test(tools), '刷新判定各面板成败（供 bus 汇总）');
}

section('3. 面板 expose 状态单一来源');
{
  for (const [f, label] of [
    ['src/components/settings/ApiSection.vue', 'MCP'],
    ['src/components/settings/AiCodeSection.vue', 'AI 操作码'],
    ['src/components/tools/SiteExportPanel.vue', '网站导出']
  ]) {
    const s = read(f);
    ok(/defineExpose\(\{/.test(s), `${label} 面板 expose（${f}）`);
    ok(/status:\s*computed/.test(s), `${label} 暴露 status 供卡片徽标读取`);
  }
}

section('4. 图标一形一义、不重复');
{
  const tools = read('src/pages/ToolsPage.vue');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · AI 操作码卡 Beta.470 已并入 MCP 详情（无独立卡），
   * 旧 key 断言失效；网站导出卡 download→code-block（语义：生成静态站点）。 */
  ok(/icon:\s*'terminal'/.test(tools), 'MCP 卡用 terminal（命令行/本地接口）');
  ok(!/icon:\s*'key'/.test(tools), 'AI 操作码已并入 MCP 详情（无独立 key 卡）');
  ok(/icon:\s*'code-block'/.test(tools), '网站导出卡用 code-block（生成静态站点）');
  const icons = [...tools.matchAll(/icon:\s*'([^']+)'/g)].map(m => m[1]);
  ok(new Set(icons).size === icons.length, `卡片图标无重复（${icons.join('/')}）`);
}

section('5. 无同形多义');
{
  const float = read('src/components/McpWorkFloat.vue');
  ok(/status\.paused \? 'rotate-cw' : 'pause'/.test(float), '★★ MCP 恢复运行用 rotate-cw，不与全局 refresh 同形多义');
  ok(!/status\.paused \? 'refresh'/.test(float), 'MCP 不再拿 refresh 表恢复');
  const site = read('src/components/tools/SiteExportPanel.vue');
  const dlCount = (site.match(/name="download"/g) || []).length;
  ok(dlCount === 1, `网站导出面板 download 仅 1 处（标题/保存已拆 code-block/save），实测 ${dlCount}`);
  ok(/name="code-block"/.test(site), '标题用 code-block（生成站点代码）');
  ok(/name="save"/.test(site), '保存提示词用 save');
}

section('6. 图标语义规矩落地');
{
  ok(existsSync(path.join(ROOT, '.codebuddy/rules/icon-semantics-rules/RULE.mdc')), '项目级图标语义规矩存在');
  ok(existsSync('/workspace/.codebuddy/rules/icon-semantics-rules/RULE.mdc'), '用户级图标语义规矩存在');
  const rule = read('.codebuddy/rules/icon-semantics-rules/RULE.mdc');
  ok(/一形一义/.test(rule) && /一义一形/.test(rule), '规矩含一形一义 + 一义一形');
}

done();
