/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.534 · 契约：网站编辑器对齐主程序界面 + 工具窗尺寸对齐主程序 + 删重复 useSkin 开关
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 按新形态改写：独立工具窗已删除，工具改为主窗弹窗（.tool-modal，静态站源 maxWidth 1180px + 88vh）；
 *   面板改为 SiteSourcePanel（左设置右预览细线去框）；皮肤/useSkin/themeKey/glass 字段随旧 HTML 站点删除。 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

const siteRaw = read('src/components/tools/SiteSourcePanel.vue');
const siteTpl = strip(siteRaw.slice(siteRaw.indexOf('<template>'), siteRaw.lastIndexOf('</template>')));
const siteCode = strip(siteRaw.slice(siteRaw.indexOf('<script setup>'), siteRaw.indexOf('</script>')));
const siteStyle = strip(siteRaw.slice(siteRaw.lastIndexOf('<style')));
const toolsRaw = read('src/pages/ToolsPage.vue');
const toolsStyle = strip(toolsRaw.slice(toolsRaw.lastIndexOf('<style')));
const toolsCode = strip(toolsRaw.slice(toolsRaw.indexOf('<script setup>'), toolsRaw.lastIndexOf('</script>')));

section('1. 静态站源面板去框化：对齐主界面「简线、少框」');
{
  ok(/<div class="ss">/.test(siteTpl), '★ 面板根 .ss（纵向三段：主体双栏 / 底部操作栏）');
  ok(/<div class="ss-main">/.test(siteTpl) && /class="ss-pane ss-form"/.test(siteTpl) && /class="ss-pane ss-preview"/.test(siteTpl), '★ 主体双栏：设置栏 + 导出源预览栏');
  ok(!/class="card/.test(siteTpl), '★ 模板无 card 外框/阴影');
  ok(/\.ss-form\s*\{[^}]*border-right:\s*1px solid var\(--border\)/.test(siteStyle), '左右栏用 1px 细线分隔（--border）');
  ok(/\.ss-sec \+ \.ss-sec\s*\{[^}]*border-top:\s*1px solid var\(--border\)/.test(siteStyle), '左栏分区之间用 1px 细线分隔');
  ok(!/box-shadow/.test(siteStyle), '面板样式不自写投影（统一阴影规矩）');
  ok(!/#[0-9a-fA-F]{3,6}\b/.test(siteStyle), '面板样式零硬编码色值（只用主题 token）');
}

section('2. 工具弹窗尺寸：主窗内弹窗承载双栏面板');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 也两栏化，宽度由 800px → 1180px（同静态站源），断言跟着改 */
  ok(/maxWidth:\s*'1180px'/.test(toolsCode) && !/maxWidth:\s*'800px'/.test(toolsCode), '★ 工具弹窗宽度：静态站源与 MCP 均 1180px（单一来源 toolDefs）');
  ok(/:style="\{ maxWidth: activeTool\.maxWidth \}"/.test(toolsRaw), '模板按 toolDefs.maxWidth 设弹窗宽度');
  ok(/\.tool-modal-site\s*\{[^}]*height:\s*88vh/.test(toolsStyle), '★ 静态站源弹窗高 88vh（左设置右预览有足够空间）');
  ok(/\.tool-modal-site \.tool-modal-body\s*\{[^}]*overflow:\s*hidden/.test(toolsStyle) && /\.ss\s*\{[^}]*flex:\s*1/.test(siteStyle), '弹窗正文锁定高度（overflow:hidden），面板 .ss flex:1 撑满剩余高度');
  ok(!existsSync(path.join(ROOT, 'src/pages/ToolWindow.vue')) && !existsSync(path.join(ROOT, 'electron/ipc/tool-window.js')), '独立工具窗页面与 IPC 已删除');
  ok(!/toolWindow|#tool\b/.test(toolsCode), 'ToolsPage 不再依赖独立工具窗');
}

section('3. 删重复皮肤项：配置不再含 useSkin/themeKey/glass（旧 HTML 站点语义已删）');
{
  ok(!/useSkin/.test(siteTpl) && !/useSkin/.test(siteCode), '★ 面板无 useSkin 开关/字段（主题下拉已表意，且静态站源不再渲染页面）');
  ok(!/themeKey/.test(siteTpl) && !/themeKey/.test(siteCode), '面板不再有 themeKey 站点主题');
  ok(!/cfg\.glass|glass:/.test(siteTpl + siteCode), '面板不再有毛玻璃开关（旧站点渲染参数）');
  const siteExport = strip(read('electron/services/site-export.js'));
  ok(!/useSkin|themeKey|glass/.test(siteExport), '导出服务不再写皮肤/主题/毛玻璃字段');
  const siteSource = strip(read('electron/services/site-export-source.js'));
  ok(!/useSkin|themeKey|glass/.test(siteSource), 'site.json 内容源不含皮肤/主题/毛玻璃字段');
}

section('4. 弹窗底部不被遮挡 + 窄窗回落');
{
  ok(/\.ss-foot\s*\{[^}]*border-top:\s*1px solid var\(--border\)/.test(siteStyle), '底部操作栏以 1px 细线与主体分隔（固定于弹窗底部）');
  ok(/\.ss\s*\{[^}]*flex:\s*1;\s*min-height:\s*0;\s*display:\s*flex;\s*flex-direction:\s*column/.test(siteStyle), '面板纵向弹性撑满弹窗正文（操作栏不被裁掉）');
  ok(/@media \(max-width:\s*860px\)\s*\{[\s\S]{0,160}\.ss-main\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/.test(siteStyle), '窄窗双栏回落纵向堆叠');
  ok(/@media \(max-width:\s*860px\)/.test(toolsStyle), '窄窗弹窗尺寸有回退规则');
}

section('5. i18n / 台账 / 文档');
{
  const zh = read('src/i18n/parts/tools.zh-CN.js');
  ok(!/applySkin:/.test(zh), 'tools 域无 applySkin 死键（12 语由 i18n-completeness 全量校验）');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/534:\s*'deepseek-v4\.1-flash'/.test(ledger) && /const R534 = \[/.test(ledger) && /\.\.\.R534\b/.test(ledger), '台账登记 534 型号 / R534 段 / 并入 LEDGER');
  const runner = read('scripts/run-tests.mjs');
  ok(/beta534-site-editor-mainstyle\.test\.mjs/.test(runner), '本契约已注册进 run-tests.mjs');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.534-网站编辑器对齐主界面.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.534-网站编辑器去框化与工具窗尺寸.md')), '验收清单存在');
}

done();
