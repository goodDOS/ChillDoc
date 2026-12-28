/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 契约：工具卡片状态不再卡「加载中…」（主窗自取初始状态 + 状态派生单一来源 utils/toolStatus）
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 按新形态改写：独立工具窗（useToolWindow/推送）已删除，工具改为主窗弹窗；
 *   状态派生函数更名 siteSourceStatusDef / siteSourceCardStatus（静态站源）；弹窗开关与面板 expose.status 同源，关弹窗后重取状态。 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

const apiRaw = read('src/components/settings/ApiSection.vue');
const apiCode = stripComments(apiRaw.slice(apiRaw.indexOf('<script setup>'), apiRaw.indexOf('</script>')));
const siteRaw = read('src/components/tools/SiteSourcePanel.vue');
const siteCode = stripComments(siteRaw.slice(siteRaw.indexOf('<script setup>'), siteRaw.indexOf('</script>')));
const siteTplCode = stripComments(siteRaw.slice(siteRaw.indexOf('<template>'), siteRaw.lastIndexOf('</template>')));
const toolsRaw = read('src/pages/ToolsPage.vue');
const toolsCode = stripComments(toolsRaw.slice(toolsRaw.indexOf('<script setup>'), toolsRaw.lastIndexOf('</script>')));
const toolsTpl = stripComments(toolsRaw.slice(toolsRaw.indexOf('<template>'), toolsRaw.lastIndexOf('</template>')));

section('1. 共享状态派生（纯函数，单一来源）');
{
  const ts = await import(pathToFileURL(path.join(ROOT, 'src/utils/toolStatus.js')).href);
  ok(typeof ts.mcpCardStatus === 'function' && typeof ts.siteSourceCardStatus === 'function', '导出 mcpCardStatus / siteSourceCardStatus');
  ok(typeof ts.siteCardStatus === 'undefined', '旧名 siteCardStatus 已更名（不保留双份实现）');
  const tr = (k, p) => k + (p && p.n ? '#' + p.n : '');
  const on = ts.mcpCardStatus(true, tr);
  const off = ts.mcpCardStatus(false, tr);
  ok(on.on === true && on.label === 'settings.apiRunning', '★ MCP 运行中 → { on:true, label:settings.apiRunning }');
  ok(off.on === false && off.label === 'settings.apiStopped', '★ MCP 未启动 → { on:false, label:settings.apiStopped }');
  const none = ts.siteSourceCardStatus([], tr);
  const some = ts.siteSourceCardStatus([{ name: 'a' }, { name: 'b' }], tr);
  ok(none.on === false && none.label === 'tools.cardPlansNone', '★ 静态站源无方案 → 暂无方案（on:false）');
  ok(some.on === true && some.label === 'tools.cardPlansReady#2', '★ 静态站源有方案 → 方案就绪（带数量参数 n=2）');
  ok(ts.siteSourceCardStatus(3, tr).label === 'tools.cardPlansReady#3', '数量入参同样支持数字');
  ok(ts.statusView(null, tr).label === '' && ts.statusView({ on: true, key: 'x' }).label === 'x', 'statusView 空/无 translate 安全回落');
  ok(/export function mcpStatusDef/.test(read('src/utils/toolStatus.js')) && /export function siteSourceStatusDef/.test(read('src/utils/toolStatus.js')), '定义与展示拆分（mcpStatusDef/siteSourceStatusDef + statusView）');
}

section('2. 面板 expose.status 与主窗共用同一派生（旧口径不变）');
{
  ok(/import \{ mcpCardStatus \} from '\.\.\/\.\.\/utils\/toolStatus';/.test(apiCode), 'ApiSection 引入 mcpCardStatus');
  ok(/status: computed\(\(\) => mcpCardStatus\(st\.running, t\)\)/.test(apiCode), '★ ApiSection expose.status 走共享派生');
  ok(!/st\.running \? t\('settings\.apiRunning'\) : t\('settings\.apiStopped'\)/.test(apiCode.slice(apiCode.indexOf('defineExpose'))), 'expose 不再自写运行中/未启动三元判据');
  ok(/import \{[^}]*siteSourceStatusDef[^}]*\} from '\.\.\/\.\.\/utils\/toolStatus';/.test(siteCode), 'SiteSourcePanel 引入 siteSourceStatusDef/statusView');
  ok(/status: computed\(\(\) => statusView\(siteSourceStatusDef\(plans\.value\), t\)\)/.test(siteCode), '★ SiteSourcePanel expose.status 走共享派生');
  ok(!/plans\.value\.length \? t\('tools\.cardPlansReady'/.test(siteCode.slice(siteCode.indexOf('defineExpose'))), 'expose 不再自写方案就绪/暂无方案三元');
}

section('3. 主窗 ToolsPage：挂载自取状态 + 刷新重取 + 关弹窗重取（不再卡「加载中…」）');
{
  ok(/import \{ mcpCardStatus, siteSourceCardStatus \} from '\.\.\/utils\/toolStatus';/.test(toolsCode), '引入共享状态派生');
  ok(/async function loadStatuses\(\) \{[\s\S]{0,260}Promise\.allSettled\(\[A\.apiStatus\(\), A\.siteExportListPlans\(\)\]\)/.test(toolsCode), '★ loadStatuses 并发取 A.apiStatus + A.siteExportListPlans');
  ok(/if \(mcp\.status === 'fulfilled'\) state\.mcp = !!/.test(toolsCode) && /state\.mcp = !!\(mcp\.value && mcp\.value\.running\)/.test(toolsCode), 'MCP 原始 running → state.mcp');
  ok(/state\.site = Array\.isArray\(site\.value\) \? site\.value : \[\]/.test(toolsCode), '方案数组 → state.site');
  ok(/onMounted\(\(\) => \{[\s\S]{0,120}void loadStatuses\(\);/.test(toolsCode), '★ onMounted 立即取两卡状态（不等工具弹窗打开）');
  ok(/async function onGlobalRefresh\(\) \{[\s\S]{0,200}await loadStatuses\(\);/.test(toolsCode), '★ 全局刷新 await loadStatuses');
  ok(/function onMaskClose\(\) \{[\s\S]{0,120}activeId\.value = '';\s*void loadStatuses\(\);/.test(toolsCode), '关闭弹窗后重取状态保证最新');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 面板 ref 并入 McpPanel（mcpRef），状态仍从 expose.status 读（单一来源） */
  ok(/function statusOf\(id\) \{[\s\S]{0,260}mcpRef\.value\.status[\s\S]{0,260}siteRef\.value\.status/.test(toolsCode), '★ 弹窗打开时状态直接读面板 expose.status（单一来源）');
  ok(/if \(state\.site === null\) return \{ on: false, label: t\('tools\.cardStatusLoading'\) \};/.test(toolsCode), '卡片状态兜底加载文案（未读取时）');
  ok(/v-if="tool\.status\.label"/.test(toolsTpl), '模板只在有 label 时渲染徽标（无裸三角）');
  ok(/activeTool\.status\.label/.test(toolsTpl), '弹窗头部状态徽标读同一 status');
}

section('4. 无独立工具窗残留 + 关弹窗清 panel 引用');
{
  ok(!existsSync(path.join(ROOT, 'src/composables/useToolWindow.js')), '★ useToolWindow 独立窗口 composable 已删除');
  ok(!/useToolWindow|toolWindowOpen|onToolWindowStatus/.test(toolsCode), 'ToolsPage 不再引用独立工具窗通道');
  ok(/onBeforeUnmount\(\(\) => \{[\s\S]{0,160}window\.removeEventListener\('keydown', onKeydown\);[\s\S]{0,80}bus\.off\('refresh', onGlobalRefresh\);/.test(toolsCode), '卸载时移除键盘与刷新监听（不泄漏）');
}

section('5. 台账 / 注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/533:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 533');
  ok(/const R533 = \[/.test(ledger) && /\.\.\.R533\b/.test(ledger), 'R533 并入 LEDGER');
  ok(read('scripts/run-tests.mjs').includes('beta533-tool-card-status.test.mjs'), 'run-tests 注册本契约');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.533-工具卡片状态获取修复.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.533-工具卡片状态获取修复.md')), '验收清单存在');
}

done();
