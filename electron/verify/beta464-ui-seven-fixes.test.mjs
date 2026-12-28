/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 新建契约：用户七项 UI/功能修复
 *
 * 【用户反馈 2026-12-04】七项：
 *   1. 写作工具栏按钮分隔线/图标/外框不在一条水平线 → .editor-toolbar 缺 align-items:center。
 *   2. 沉浸模式「书写工具胶囊显示错误」→ .editor-bar(width:max-content) 内 .editor-toolbar
 *      flex:1 + min-width:0 + overflow-x:auto → 在 max-content 父级里宽度塌缩为 0，
 *      按钮全被裁掉，只剩沉浸按钮 → 胶囊里只有一个四角图标（截图实证）。
 *   3. MCP 悬浮窗：只能缩小不能关闭（用户 2026-12-04 拍板，贴合原话）→ X 关闭按钮结构上不渲染；
 *      退出走底部「终止」；每次启动读 MCP 状态，owner=mcp 自动显示；给界面加滤镜（NN/g：模式需强视觉区分）。
 *   4. reminders:save 被 MCP 占用时报英文「Edit channel owned by mcp」→ 缺 i18n 文案。
 *   5. 工具页卡片改 WorkBuddy 连接器卡片风格（平铺入口卡片，非手风琴折叠）。
 *   6. 网站导出去除两栏：「选中的文档/单篇文档」重复且无结构树、「主题色与字体」多余。
 *   7. MCP 主从开关：启用接口(1级)/全权调试(2级)需有主从依赖，2级依赖1级。
 *
 * 【联网对齐】NN/g「Modes」：模式必须有强视觉区分（支撑滤镜）；
 *   NN/g「Zen/Focus mode」：隐藏无关 UI 聚焦内容，且必须有清晰退出方式 —— 此处退出走「终止」而非关闭浮窗。
 *
 * 运行：node electron/verify/beta464-ui-seven-fixes.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const base = read('src/styles/base.css');
const pv = read('src/pages/PostView.vue');
const tools = read('src/pages/ToolsPage.vue');
const apiSec = read('src/components/settings/ApiSection.vue');
const mcpFloat = read('src/components/McpWorkFloat.vue');
const floatShell = read('src/components/FloatShell.vue');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 面板文件由 SiteExportPanel 改为静态站源 SiteSourcePanel（旧工具已删除） */
const sitePanel = read('src/components/tools/SiteSourcePanel.vue');
const writeChannel = read('electron/services/write-channel.js');
const cn = read('src/i18n/parts/common.zh-CN.js');
const sysCn = read('electron/i18n/parts/sys.zh-CN.js');

/* 取基础规则块（行首锚定，避开沉浸派生规则） */
const rule = (css, sel) => {
  const m = new RegExp('^' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};

section('1. 写作工具栏对齐：.editor-toolbar 垂直居中');
{
  const r = rule(base, '.editor-toolbar');
  ok(/align-items:\s*center/.test(r), '★★ .editor-toolbar align-items:center（按钮/分隔线/图标同一水平线）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 第 2 节判据反转：
 * Beta.464 的「工具条宽度=0、按钮全被裁」根因是父级 width:max-content 与子项 flex:1 + min-width:0 的组合；
 * Beta.477 用户要求换行，父级已改 width:fit-content + max-width:calc(100% - 28px)（不再按 max-content 收缩），
 * 塌缩前提消失，子项恢复 flex:1 + min-width:0 以支持换行。本条改守真正的根因条件「父级不得是 max-content」，
 * 而非锁死子项的 flex 写法 —— 否则换行方案无法成立。 */
section('2. 沉浸模式书写胶囊：不再塌缩（Beta.477 改守父级根因）');
{
  const imm = rule(base, '.app-shell.immersive .editor-bar .editor-toolbar');
  const barRule = rule(base, '.app-shell.immersive .editor-bar');
  ok(!/width:\s*max-content/.test(barRule), '★ 胶囊父级不再是 width:max-content（塌缩根因消除，Beta.477）');
  ok(/min-width:\s*0/.test(imm), '★★ 子工具栏 min-width:0（可收缩以换行，且不会塌成 0）');
  ok(/overflow:\s*visible|overflow-x:\s*visible/.test(imm), '★★ 沉浸工具栏 overflow:visible（按钮不被裁掉）');
}

section('3. MCP 悬浮窗：只能缩小不能关闭 + 启动检查 + 滤镜');
{
  /* FloatShell 提供 closable 开关（默认 true），MCP 浮窗显式关闭它 → 结构上不渲染 X 按钮 */
  ok(/closable/.test(floatShell), '★★ FloatShell 有 closable 开关（控制关闭按钮渲染）');
  ok(/v-if="[^"]*closable/.test(floatShell), '★★ 关闭按钮由 closable 控制渲染');
  /* MCP 浮窗传 closable=false（贴合用户原话「只能缩小不能关闭」） */
  ok(/:closable="false"/.test(mcpFloat), '★★ MCP 浮窗传 closable=false（不能关闭，只能缩小）');
  /* 不再有本地 hidden 状态：可见性单一来源 = owner===mcp，杜绝关闭导致浮窗与 MCP 状态分叉 */
  ok(!/hidden\.value\s*=\s*true/.test(mcpFloat), '★★ MCP 浮窗无本地关闭态（可见性单一来源，不与 MCP 状态分叉）');
  /* 有清晰的替代退出方式：底部终止按钮 */
  ok(/mcpTerminate/.test(mcpFloat), '退出走底部「终止」按钮（NN/g：模式需清晰退出）');
  /* 每次启动检查 MCP 状态：onMounted 调 refreshStatus，owner=mcp 自动显示 */
  ok(/onMounted[\s\S]{0,200}refreshStatus\(\)/.test(mcpFloat), '★★ 启动时检查 MCP 状态（onMounted → refreshStatus）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 取消 MCP 运行滤镜：模式标记保留、滤镜断言反转为「已移除」 */
  const appVue = read('src/App.vue');
  const cssAll = base + read('src/styles/themes.css');
  ok(/mcp[- ]?(active|mode)/i.test(appVue) || /data-mcp/.test(appVue), '★★ App.vue 有 MCP 模式标记（状态用，不派生滤镜）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 滤镜断言就近标注：R475 纳入 LEDGER 后本行需紧邻追溯（不再隔着 appVue/cssAll 两行） */
  ok(!/\.app-shell\.mcp-active \.main\s*\{[^}]*filter:/.test(base) && !/\.app-shell\.mcp-active::after/.test(base), '★★ MCP 运行滤镜已取消（Beta.475 用户要求）');
}

section('4. reminders:save 英文错误改 i18n 文案');
{
  /* write-channel 不再硬编码英文 message，改用 i18n key */
  ok(/NOT_OWNER/.test(writeChannel), 'NOT_OWNER 错误码仍在');
  ok(/common\.|err\.|error\./.test(writeChannel) || /t\(/.test(writeChannel), '★★ NOT_OWNER message 走 i18n key 而非硬编码英文');
  /* 12 语有对应文案 */
  ok(/writeChannel|mcpOwner|notOwner|channelOwner/i.test(cn), '★★ common.zh-CN 有编辑权占用文案 key');
  const sys = read('electron/i18n/parts/sys.zh-CN.js');
  ok(/writeChannel|mcpOwner|notOwner|channelOwner/i.test(cn + sys), '文案 key 在 common 或 sys 域');
}

section('5. 工具页卡片：WorkBuddy 连接器风格（平铺入口，非折叠）');
{
  ok(/tool-grid/.test(tools), '工具卡片网格存在');
  /* 不再有手风琴折叠：无 v-show 展开面板 / chevron 折叠 */
  ok(!/tool-body/.test(tools) || !/v-show/.test(tools), '★★ 不再是手风琴折叠（无 v-show 折叠面板）');
  ok(!/chevron-(up|down)/.test(tools), '★★ 卡片无折叠箭头（改平铺入口）');
  /* 状态徽标仍在 */
  ok(/status|badge/.test(tools), '卡片仍显示工具状态');
}

section('6. 静态站源面板精简：保留站点结构与方案管理，去除皮肤/高级外观等旧栏');
{
  const tpl = sitePanel.slice(0, sitePanel.indexOf('<script setup>'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 旧「网站导出」的 scope 单选/主题色与字体/皮肤/毛玻璃等栏随功能一并移除，
   *   改为断言静态站源的核心设置仍在（文档范围 DocPicker、站点信息、站点结构、方案管理、导出源预览）。 */
  ok(!/tools\.skinLabel|tools\.typography|tools\.appearanceAdvanced|useSkin/.test(tpl), '★★ 皮肤与高级外观栏已移除（静态站源不渲染站点）');
  ok(/<DocPicker\b/.test(tpl), '文档范围走 DocPicker 选择');
  ok(/tools\.siteSettings/.test(tpl) && /tools\.structure/.test(tpl), '保留站点信息与站点结构栏');
  ok(/tools\.savePlan/.test(tpl) && /tools\.deletePlan/.test(tpl), '保留方案管理（保存/删除方案）');
  ok(/tools\.previewSourceTitle/.test(tpl), '新形态：右侧导出源实时预览');
}

section('7. MCP 全权调试开关已删除（Beta.471：能力并入 AI 测试账户）');
{
  const tpl = apiSec.slice(0, apiSec.indexOf('<script setup>'));
  /* Beta.471：用户要求删除 MCP 全权调试模式。全权已是 AI 账户身份属性（mcp-debug 读 kind），
     不再有 2 级开关，故原「主从依赖/锁定态样式」断言整体作废，改为验证开关确实清除干净。 */
  ok(!/function\s+toggleFullDebug/.test(apiSec) && !/apiSetFullDebug/.test(apiSec), '★★ 全权调试开关处理函数已删除（注释里的追溯说明不算）');
  ok(!/full-debug/.test(tpl), '全权调试块已从模板移除');
  ok(!/full-debug\.locked/.test(base + apiSec), 'full-debug 主从禁用态样式已删除');
  ok(/full-identity/.test(tpl), '改为只读的 AI 全权身份说明');
}

done();
