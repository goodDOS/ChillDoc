/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 新建契约：工具卡换页 + AI 码并入 MCP 详情 + 文章多选结构树 + 导航三模式（含标签云）
 *
 * 【用户反馈 2026-12-06】
 *   「取消工具卡片的齿轮，点击卡片进入新页面，ai操作码应与mcp同一合集，
 *     导出网站缺少文章选择功能（可多选，结构树）和导航按分区、分类与标签云。」
 *
 * 【规格确认 AskUserQuestion】
 *   - 卡片入口 = 主窗内换页（非独立窗口）：替换当前内容 + 顶部返回按钮。
 *   - AI 码合集 = 并进 MCP 详情（不再有独立入口卡）。
 *
 * 【联网对齐（概念联网对齐规矩）】
 *   - 标签云 Tag Cloud（WAI ui-patterns / 百度百科）：按权重映射字号的可点击导航链接，
 *     本质是导航界面，20–150 个标签，不用于严格层级分类 → 字号随文章数变化 + 可点击聚合页。
 *   - 多选结构树 Checkbox Tree（W3C WAI-ARIA APG treeview）：role=tree + aria-multiselectable，
 *     父节点 aria-checked=mixed 表示部分子项选中，空格切换、方向键导航，级联反馈。
 *
 * 【本契约守什么】
 *   1. 工具卡去齿轮 + 点击主窗内换页（store.params.detail）+ 返回按钮。
 *   2. AI 码并入 MCP 详情：工具定义收敛为 mcp/site 两项，mcp 含两块面板。
 *   3. 文章多选结构树：DocTree 组件 WAI-ARIA tree 语义、三级派生、ids 传参、方案记录选中集。
 *   4. 导航三模式：site-export.js buildNav 支持 region/category/tagcloud，标签云权重字号 + 标签聚合页。
 *   5. 12 语 i18n 新增 key。
 *   6. 护栏：既有导出能力（sitemap/robots/图片优化/scope）不回退。
 *
 * 运行：node electron/verify/beta470-tool-detail-export-tree.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 新建契约：工具卡换页/AI码并入MCP/文章多选树/导航三模式 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const tools = read('src/pages/ToolsPage.vue');
const toolsCode = stripComments(tools);
const sitePanel = read('src/components/tools/SiteExportPanel.vue');
const sitePanelCode = stripComments(sitePanel);
const siteExport = read('electron/services/site-export.js');
const siteExportCode = stripComments(siteExport);
const siteExportIpc = read('electron/ipc/site-export.js');
const treeExists = existsSync(path.join(ROOT, 'src/components/tools/DocTree.vue'));
const nodeExists = existsSync(path.join(ROOT, 'src/components/tools/DocTreeNode.vue'));
/* 树语义分散在容器（tree 角色/键盘）与递归节点（treeitem 三态）两处，拼合作断言源 */
const tree = (treeExists ? read('src/components/tools/DocTree.vue') : '') + (nodeExists ? read('src/components/tools/DocTreeNode.vue') : '');
const treeCode = stripComments(tree);
const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
const readI18n = (lang) => stripComments(read(`src/i18n/parts/tools.${lang}.js`));

section('1. 工具卡去齿轮 + 主窗内换页');
{
  ok(!/tool-enter/.test(toolsCode), '卡片不再有齿轮入口 span（tool-enter）');
  ok(!/name=["']settings["']/.test(toolsCode), '工具卡不再渲染 settings 齿轮图标');
  ok(/goto\(\s*['"]tools['"]\s*,\s*\{\s*detail:/.test(toolsCode), '点击卡片走 goto(tools,{detail:id}) 主窗内换页');
  ok(/store\.params\.detail/.test(toolsCode), '详情态判据来自 store.params.detail（单一来源）');
  ok(/goto\(\s*['"]tools['"]\s*,\s*\{\s*\}/.test(toolsCode), '返回按钮回工具卡列表 goto(tools,{})');
  ok(/detailId/.test(toolsCode), '详情 id 由 store.params.detail 派生（detailId）');
  ok(/v-if="!detailId"/.test(toolsCode), '卡片网格与详情互斥：无 detailId 才显示网格');
}

section('2. AI 操作码并入 MCP 详情');
{
  const defsBlock = toolsCode.slice(toolsCode.indexOf('const toolDefs'), toolsCode.indexOf('const tools'));
  const idCount = (defsBlock.match(/\bid:\s*'/g) || []).length;
  ok(idCount === 2, `工具定义收敛为 2 项（mcp + site），实际 ${idCount}`);
  ok(!/\bid:\s*'aicode'/.test(defsBlock), '不再有独立 aicode 入口卡');
  ok(/id:\s*'mcp'[\s\S]*panels:/.test(defsBlock), 'mcp 定义带 panels 数组（多面板合集）');
  ok(/ApiSection[\s\S]*AiCodeSection/.test(defsBlock), 'mcp 合集含 ApiSection + AiCodeSection 两块面板');
  ok(/id:\s*'site'[\s\S]*SiteExportPanel/.test(defsBlock), 'site 定义仍含 SiteExportPanel');
}

section('3. 文章多选结构树（WAI-ARIA tree）');
{
  ok(treeExists && nodeExists, '★ 新建 DocTree.vue + DocTreeNode.vue 结构树组件');
  ok(/role=["']tree["']/.test(treeCode), '树容器 role=tree');
  ok(/aria-multiselectable=["']true["']/.test(treeCode), '树 aria-multiselectable=true');
  ok(/aria-checked/.test(treeCode), '树节点 aria-checked 三态');
  ok(/['"]mixed['"]/.test(treeCode), '父节点支持 mixed 态（部分子项选中）');
  ok(/aria-expanded/.test(treeCode), '父节点 aria-expanded 可展开折叠');
  ok(/Space|['"] ['"]|e\.key === ['"] ['"]/.test(treeCode), '空格键切换选中');
  ok(/ArrowDown|ArrowUp|ArrowRight|ArrowLeft/.test(treeCode), '方向键导航');
  ok(/role=["']treeitem["']/.test(treeCode), '节点 role=treeitem');
  ok(/rname/.test(treeCode) && /cname/.test(treeCode), '树按分区(rname)/分类(cname)分组');
}

section('4. 结构树接线：ids 传参 + 方案记录选中集');
{
  ok(/siteExportListPosts/.test(sitePanelCode), '导出面板调用 siteExportListPosts 取树数据');
  ok(/pickedIds/.test(sitePanelCode), '导出面板维护 pickedIds 选中集');
  ok(/picked\.length\s*\?\s*['"]ids['"]\s*:\s*['"]all['"]/.test(sitePanelCode), '导出按选中集推导 scope（空=all，非空=ids）');
  ok(/ids:\s*picked\b/.test(sitePanelCode), '导出传 ids=picked（选中集单一来源）');
  ok(/<DocTree\b|import DocTree/.test(sitePanelCode), '导出面板挂载 DocTree 组件');
  ok(/pickedIds/.test(sitePanelCode.slice(sitePanelCode.indexOf('function currentConfig'))), '方案保存记录 pickedIds');
  ok(/pickedIds/.test(sitePanelCode.slice(sitePanelCode.indexOf('function applyConfig'))), '方案载入恢复 pickedIds');
  ok(/tnames/.test(siteExportIpc), 'siteExport:listPosts 返回 tnames（标签云数据源）');
}

section('5. 导航三模式：分区 / 分类 / 标签云');
{
  ok(/navMode/.test(siteExportCode), 'site-export.js 支持 navMode 配置');
  ok(/['"]region['"]/.test(siteExportCode) && /['"]tagcloud['"]/.test(siteExportCode), 'navMode 含 region 与 tagcloud 分支');
  ok(/rname/.test(siteExportCode.slice(siteExportCode.indexOf('function buildNav'), siteExportCode.indexOf('function dateOnly'))), 'buildNav 按分区(rname)分组');
  ok(/font-size/.test(siteExportCode), '标签云按权重映射 font-size');
  ok(/tag-\$\{|tag-/.test(siteExportCode), '生成标签聚合页 tag-*.html（标签是导航链接）');
  ok(/weight|count|size/.test(siteExportCode), '标签权重来自文章数统计');
  ok(/navMode/.test(sitePanelCode), '导出面板暴露导航模式选择');
}

section('6. 12 语 i18n 新增 key');
{
  const keys = ['detailTitle', 'backToTools', 'docTreeTitle', 'selectAll', 'clearAll', 'selectedCount', 'navMode', 'navFlat', 'navCategory', 'navRegion', 'navTagCloud', 'tagArchive'];
  for (const lang of LANGS) {
    const src = readI18n(lang);
    for (const k of keys) ok(src.includes(`${k}:`), `${lang}.tools.${k} 存在`);
  }
}

section('7. 护栏：既有导出能力不回退');
{
  ok(/buildSitemap/.test(siteExportCode) && /sitemap\.xml/.test(siteExportCode), 'sitemap.xml 仍生成');
  ok(/buildRobots/.test(siteExportCode), 'robots.txt 仍生成');
  ok(/optimizeBodyHtml/.test(siteExportCode), '图片优化仍在');
  ok(/scope === 'one' \|\| scope === 'ids'/.test(siteExportCode.replace(/[\s\S]*?function loadPosts/, 'function loadPosts')) || /scope/.test(read('electron/services/site-export-data.js')), 'scope 取数仍在');
  ok(/defineExpose/.test(sitePanelCode) && /status:/.test(sitePanelCode), '导出面板 status 仍暴露（卡片徽标单一来源）');
}

done();
