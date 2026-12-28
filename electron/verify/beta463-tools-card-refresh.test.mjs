/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 新建契约：工具页卡片化 + 全局刷新联动 + 图标语义不重复
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 契约按新形态改写：工具全部在主窗弹窗展示（Mask + .modal），
 *   网站导出面板更名为静态站源（SiteSourcePanel）；独立工具窗/预览窗通道已删，卡片点击改为 openTool；图标语义
 *   terminal（MCP 本地接口）/ folder（静态站源内容源目录）继续一形一义。
 *
 * 运行：node electron/verify/beta463-tools-card-refresh.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, section, done } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');

section('1. 工具页卡片式入口 + 主窗内弹窗');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/class="tool-grid"/.test(tools), '★ 工具页改为卡片网格（tool-grid）');
  ok(/class="tool-card"/.test(tools), '★ 每张工具是独立卡片');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 独立工具窗改回主窗内弹窗：Mask v-if + .modal + 卡片点击 openTool */
  ok(/<Mask v-if="activeId"/.test(tools) && /class="modal tool-modal"/.test(tools), '★ 工具面板在主窗内弹窗展示（Mask + .modal）');
  ok(/@click="openTool\(tool\.id\)"/.test(tools) && /function openTool\(id\)/.test(tools), '★ 卡片点击打开对应工具弹窗（openTool）');
  ok(!/A\.toolWindowOpen|A\.onToolWindowStatus|useToolWindow/.test(tools), '★ 不再依赖独立工具窗通道（toolWindowOpen/状态推送）');
  ok(!/<ApiSection[\s/]/.test(tools.split('<script')[0].split('<Mask')[0]), '卡片区不常驻挂载 ApiSection 长表单（弹窗内挂载）');
}

section('2. 全局刷新联动（修复按钮状态不更新）');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/bus\.on\('refresh',\s*onGlobalRefresh\)/.test(tools), '★★ 工具页监听全局 refresh 广播');
  ok(/bus\.off\('refresh',\s*onGlobalRefresh\)/.test(tools), '卸载时退订，避免重复监听');
  ok(/async function loadStatuses\(\)[\s\S]{0,260}Promise\.allSettled\(\[A\.apiStatus\(\), A\.siteExportListPlans\(\)\]\)/.test(tools), '主窗自取两卡状态（MCP / 静态站源计划数）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 三块收敛进 McpPanel（ref=mcpRef），刷新改读 mcpRef.value.load；断言随之改锚点 */
  ok(/async function onGlobalRefresh\(\)[\s\S]{0,160}await loadStatuses\(\)/.test(tools) && /mcpRef\.value\.load\(\)/.test(tools) && /siteRef\.value\.load\(\)/.test(tools), '★ 全局刷新同时重取状态与打开中面板数据');
  ok(/bus\.on\('refresh',\s*onGlobalRefresh\)/.test(tools), '刷新广播订阅保持');
}

section('3. 面板 expose 状态单一来源');
{
  for (const [f, label] of [
    ['src/components/settings/ApiSection.vue', 'MCP'],
    ['src/components/settings/AiCodeSection.vue', 'AI 操作码'],
    ['src/components/tools/SiteSourcePanel.vue', '静态站源']
  ]) {
    const s = read(f);
    ok(/defineExpose\(\{/.test(s), `${label} 面板 expose（${f}）`);
    ok(/state:\s*toolStatus/.test(f) || /status:\s*(computed|toolStatus)/.test(s.split('defineExpose')[1] || s), `${label} 暴露 status 供卡片徽标读取`);
  }
}

section('4. 图标一形一义、不重复');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/icon:\s*'terminal'/.test(tools), 'MCP 卡用 terminal（命令行/本地接口）');
  ok(!/icon:\s*'key'/.test(tools), 'AI 操作码并入 MCP 弹窗（无独立 key 卡）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 网站导出卡 code-block → folder（静态站源 = 内容源目录，与「生成站点代码」旧语义区分） */
  ok(/icon:\s*'folder'/.test(tools), '静态站源卡用 folder（内容源目录语义）');
  ok(!/icon:\s*'code-block'/.test(tools), '卡片不再用 code-block（生成站点代码，旧完整站点语义）');
  const icons = [...tools.matchAll(/icon:\s*'([^']+)'/g)].map(m => m[1]);
  ok(new Set(icons).size === icons.length, `卡片图标无重复（${icons.join('/')}）`);
}

section('5. 无同形多义');
{
  const float = read('src/components/McpWorkFloat.vue');
  ok(/status\.paused \? 'rotate-cw' : 'pause'/.test(float), '★★ MCP 恢复运行用 rotate-cw，不与全局 refresh 同形多义');
  ok(!/status\.paused \? 'refresh'/.test(float), 'MCP 不再拿 refresh 表恢复');
  const site = read('src/components/tools/SiteSourcePanel.vue');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源面板图标语义：download 只用于导出主按钮，保存提示词用 save、复制用 copy、打开目录用 folder-open */
  const dlCount = (site.match(/name="download"/g) || []).length;
  ok(dlCount === 1, `静态站源面板 download 仅 1 处（导出主按钮），实测 ${dlCount}`);
  ok(/name="save"/.test(site) && /name="copy"/.test(site) && /name="folder-open"/.test(site), '保存提示词/复制/选目录各有语义图标');
  ok(/name="trash"/.test(site) && /name="folder-open"/.test(site), '删除方案用 trash（与删除语义一致）');
}

section('6. 图标语义规矩落地');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 公开仓库适配：按 public-repo-rules §4，规矩落在仓库内 AGENTS.md，不依赖 .codebuddy 私有目录 */
  const rule = read('AGENTS.md');
  ok(/一形一义/.test(rule) && /一义一形/.test(rule), '仓库内 AGENTS.md 图标语义规矩含一形一义 + 一义一形');
}

done();
