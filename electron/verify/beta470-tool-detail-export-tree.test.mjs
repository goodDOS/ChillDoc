/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 新建契约：工具卡换页 + AI 码并入 MCP 详情 + 文章多选结构树 + 导航三模式（含标签云）
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 按新形态改写：
 *   工具入口改为主窗内弹窗（Mask + .modal）；网站导出 → 静态站源（SiteSourcePanel），不再生成 HTML 站点/标签聚合页，
 *   导航模式作为配置写进 content/site.json 交由专业静态网站生成器消费；AI 码仍并入 MCP；文档树/文档选择浮层保持不变。
 *
 * 运行：node electron/verify/beta470-tool-detail-export-tree.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const require = createRequire(import.meta.url);

const tools = read('src/pages/ToolsPage.vue');
const toolsCode = stripComments(tools);
const sitePanel = read('src/components/tools/SiteSourcePanel.vue');
const sitePanelCode = stripComments(sitePanel);
const siteExport = read('electron/services/site-export.js');
const siteExportCode = stripComments(siteExport);
const siteSource = read('electron/services/site-export-source.js');
const siteSourceCode = stripComments(siteSource);
const siteExportIpc = read('electron/ipc/site-export.js');
const treeExists = existsSync(path.join(ROOT, 'src/components/tools/DocTree.vue'));
const nodeExists = existsSync(path.join(ROOT, 'src/components/tools/DocTreeNode.vue'));
/* 树语义分散在容器（tree 角色/键盘）与递归节点（treeitem 三态）两处，拼合作断言源 */
const tree = (treeExists ? read('src/components/tools/DocTree.vue') : '') + (nodeExists ? read('src/components/tools/DocTreeNode.vue') : '');
const treeCode = stripComments(tree);
const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
const readI18n = (lang) => stripComments(read(`src/i18n/parts/tools.${lang}.js`));

section('1. 工具卡去齿轮 + 主窗内弹窗');
{
  ok(!/tool-enter/.test(toolsCode), '卡片不再有齿轮入口 span（tool-enter）');
  ok(!/name=["']settings["']/.test(toolsCode), '工具卡不再渲染 settings 齿轮图标');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 卡点由独立工具窗改回主窗弹窗（Mask + .modal） */
  ok(/@click="openTool\(tool\.id\)"/.test(toolsCode) && /function openTool\(id\)/.test(toolsCode), '点击卡片打开工具弹窗（openTool）');
  ok(/<Mask v-if="activeId"[\s\S]{0,400}class="modal tool-modal"/.test(toolsCode), '弹窗用 Mask + .modal 挂在主窗内');
  ok(!/A\.toolWindowOpen|store\.params\.detail/.test(toolsCode), '不再使用独立工具窗或主窗换页');
  ok(/<div class="tool-grid">/.test(toolsCode), '卡片网格常驻（不再与详情互斥）');
}

section('2. AI 操作码并入 MCP 详情');
{
  const defsBlock = toolsCode.slice(toolsCode.indexOf('const toolDefs'), toolsCode.indexOf('const tools'));
  const idCount = (defsBlock.match(/\bid:\s*'/g) || []).length;
  ok(idCount === 2, `工具定义收敛为 2 项（mcp + site），实际 ${idCount}`);
  ok(!/\bid:\s*'aicode'/.test(defsBlock), '不再有独立 aicode 入口卡');
  ok(/id:\s*'mcp'/.test(defsBlock) && /id:\s*'site'/.test(defsBlock), '两张卡：mcp / site');
  const tpl = stripComments(tools.slice(tools.indexOf('<template>'), tools.lastIndexOf('</template>')));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 三块收敛进 McpPanel（左栏三块细分），改为校验 ToolsPage 挂 McpPanel 且 McpPanel 内 ApiSection + AiCodeSection 同屏 */
  const mcpPanel = read('src/components/tools/McpPanel.vue');
  ok(/activeTool\.id === 'mcp'[\s\S]{0,260}<McpPanel/.test(tpl) && /<ApiSection[\s\S]{0,200}<AiCodeSection/.test(mcpPanel), 'mcp 弹窗同屏含 ApiSection + AiCodeSection（经 McpPanel 左栏）');
  ok(/<SiteSourcePanel v-else/.test(tpl), 'site 弹窗挂载 SiteSourcePanel（静态站源）');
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
  ok(/siteExportListPosts/.test(sitePanelCode), '静态站源面板调用 siteExportListPosts 取树数据');
  ok(/pickedIds/.test(sitePanelCode), '面板维护 pickedIds 选中集');
  ok(/scope:\s*picked\.length\s*\?\s*'ids'\s*:\s*'all'/.test(sitePanelCode), '导出按选中集推导 scope（空=all，非空=ids）');
  ok(/ids:\s*picked\b/.test(sitePanelCode), '导出传 ids=picked（选中集单一来源）');
  const docPickerSrc = read('src/components/tools/DocPicker.vue');
  ok(/<DocPicker\b/.test(sitePanelCode) && /import DocTree from '\.\/DocTree\.vue'/.test(docPickerSrc) && /<DocTree\b/.test(docPickerSrc), '面板经 DocPicker 挂载 DocTree 组件');
  ok(/pickedIds/.test(sitePanelCode.slice(sitePanelCode.indexOf('function currentConfig'))), '方案保存记录 pickedIds');
  ok(/pickedIds/.test(sitePanelCode.slice(sitePanelCode.indexOf('function applyConfig'))), '方案载入恢复 pickedIds');
  ok(/tnames/.test(siteExportIpc), 'siteExport:listPosts 返回 tnames（标签数据源）');
}

section('5. 导航模式配置（交专业静态网站生成器消费）');
{
  ok(/navMode/.test(siteExportCode), 'site-export.js 归一化 navMode 配置');
  ok(/['"]region['"]/.test(siteExportCode) && /['"]tagcloud['"]/.test(siteExportCode), 'navMode 支持 flat / category / region / tagcloud');
  ok(/navMode:\s*ctx\.navMode/.test(siteSourceCode), 'content/site.json 写入 navMode 供静态站生成器消费');
  ok(/function navModeOf\(opts\)/.test(siteExportCode), 'navModeOf 单一来源归一化函数存在');
  const nav = require(ROOT + '/electron/services/site-export.js').navModeOf;
  ok(nav({ navMode: 'region' }) === 'region' && nav({ navMode: 'tagcloud' }) === 'tagcloud' && nav({ navMode: 'bogus', withCats: true }) === 'category', 'navModeOf 行为正确（合法透传 / 非法按 withCats 回落）');
  ok(/navMode/.test(sitePanelCode), '静态站源面板暴露导航模式选择');
  ok(!/tag-\$\{|buildSitemap|buildRobots/.test(siteExportCode + siteSourceCode), '旧 HTML 站点渲染（标签聚合页/sitemap/robots）已删除（交给专业生成器）');
}

section('6. 12 语 i18n 新增 key');
{
  const keys = ['docTreeTitle', 'selectAll', 'clearAll', 'selectedCount', 'navMode', 'navFlat', 'navCategory', 'navRegion', 'navTagCloud', 'tagArchive'];
  for (const lang of LANGS) {
    const src = readI18n(lang);
    for (const k of keys) ok(src.includes(`${k}:`), `${lang}.tools.${k} 存在`);
  }
}

section('7. 护栏：静态站源核心能力不回退');
{
  ok(/function buildSourceExport\(/.test(siteExportCode), 'buildSourceExport 为静态站源唯一构建入口');
  ok(/function optimizeBodyHtml\(/.test(siteExportCode), '图片优化（loading/width/height/alt）仍在');
  ok(/function extractMedia\(/.test(siteExportCode), '正文图片外置仍在');
  ok(/content\/posts\/\$\{slug\}\.md/.test(siteSourceCode), '文档落 content/posts/<slug>.md 布局仍在');
  ok(/scope/.test(read('electron/services/site-export-data.js')), 'scope 取数仍在');
  ok(/defineExpose/.test(sitePanelCode) && /status:/.test(sitePanelCode), '面板 status 仍暴露（卡片徽标单一来源）');
}

done();
