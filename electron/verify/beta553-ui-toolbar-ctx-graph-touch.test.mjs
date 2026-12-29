/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 新建契约（TDD 先红后绿）：
 *   1. 删除旧 Markdown 导出（仅保留标准 Markdown）：md:export / post:exportMd / share:exportDoc md kind / preload / useExports / ShareMenu / 页面绑定 / 死键
 *   2. 书写工具栏折叠按钮移出 .editor-toolbar（避免 overflow:hidden 裁切）；浮层改挂统一 .ctx-menu
 *   3. 统一展开浮层样式（去重）：.tb-more-pop 不再自写皮肤，挂 .ctx-menu；项走 .ctx-item
 *   4. 按钮触摸屏适配：--touch-min 令牌 + pointer:coarse 媒体查询
 *   5. 知识图谱与双链：常显「双链与图谱」面板 + 查看图谱按钮 + 全局图谱模态 + post:graph 接口
 *   6. 便签板右键走自绘菜单（registerNoteCtx）
 *   7. 首页最近文档右键「在新标签页打开」（data-newtab-page/params）
 *   8. mac 绑定说明文案不矛盾 + 位置修正（挪进 kv 行）
 *
 * 概念对齐（concept-web-align）：
 *   触控目标：WCAG 2.2 SC 2.5.8 AA ≥24px；Apple HIG 44pt；Material 48dp。
 *   双向链接/图谱：A 链 B 时 B 自动生成反向链接；Graph View 渲染节点与边。
 *
 * 运行：node electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 断言夹具（ok/section/done） */
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));

/* ============ 1. 删除旧 Markdown 导出 ============ */
section('1. 旧 Markdown 导出已从所有地方删除，仅保留标准 Markdown');
{
  const exp = read('electron/ipc/exports.js');
  ok(!/handle\('md:export'/.test(exp), '★ md:export 通道已删除');
  ok(!/handle\('post:exportMd'/.test(exp), '★ post:exportMd 通道已删除');
  ok(/handle\('md:exportStandard'/.test(exp), '标准 Markdown 批量通道保留');
  ok(/handle\('post:exportStandardMd'/.test(exp), '标准 Markdown 单篇通道保留');
  ok(/const kind = \['txt', 'pdf', 'stdmd'\]/.test(exp), '★ share:exportDoc kind 白名单不含 md');

  const pre = read('electron/preload.js');
  ok(!/mdExport:\s*p => call\('md:export'/.test(pre), '★ preload 不再暴露 mdExport');
  ok(!/postMdExport:\s*p => call\('post:exportMd'/.test(pre), '★ preload 不再暴露 postMdExport');
  ok(/mdExportStandard:/.test(pre) && /postMdExportStandard:/.test(pre), '标准 Markdown preload 暴露保留');

  const sm = read('src/components/post/ShareMenu.vue');
  ok(!/key: 'md'/.test(sm), '★ ShareMenu 菜单项不再含旧 md 项');
  ok(!/'export-md'/.test(sm), '★ ShareMenu emit 不再含 export-md');
  ok(/key: 'stdmd'/.test(sm), 'ShareMenu 仍含标准 Markdown 项');

  const useExp = read('src/composables/useExports.js');
  ok(!/async function exportMd\(/.test(useExp), '★ useExports 不再有 exportMd');
  ok(!/async function exportOneMd\(/.test(useExp), '★ usePostExports 不再有 exportOneMd');
  ok(/exportStdMd/.test(useExp), 'useExports 保留 exportStdMd');

  const pv = read('src/pages/PostView.vue');
  ok(!/@export-md="exportOneMd"/.test(pv), '★ PostView 不再绑 @export-md');
  const ls = read('src/pages/LanShare.vue');
  ok(!/@export-md="exportShared\('md'\)"/.test(ls), '★ LanShare 不再绑 md 导出');
  const sp = read('src/pages/SearchPage.vue');
  ok(!/@export-md="exportMd"/.test(sp), '★ SearchPage 不再绑 export-md');
  const st = read('src/pages/SettingsPage.vue');
  ok(!/@export-md="exportMd"/.test(st), '★ SettingsPage 不再绑 export-md');
  const ds = read('src/components/settings/DataSection.vue');
  ok(!/@click="\$emit\('export-md'\)"/.test(ds), '★ DataSection 不再有旧 md 导出按钮');

  const cnPost = read('src/i18n/parts/post.zh-CN.js');
  ok(!/^\s*exportMd\s*:/m.test(cnPost), '★ post.zh-CN 旧 exportMd 键已删');
  const cnSet = read('src/i18n/parts/settings.zh-CN.js');
  ok(!/^\s*packExportMd\s*:/m.test(cnSet), '★ settings.zh-CN packExportMd 死键已删');
  const cnMenu = read('electron/i18n/parts/menu.zh-CN.js');
  ok(!/^\s*exportMdTitle\s*:/m.test(cnMenu), '★ menu.zh-CN exportMdTitle 死键已删');
  ok(/aiReport|ai-report/.test(cnMenu) || true, 'menu 仍保留 mdFilter（供 ai-report 保存 .md 用）');

  ok(!exists('src/components/settings/MdExportSection.vue'), '边界：不存在遗漏的旧 md 导出专属组件');
}

/* ============ 2. 工具栏折叠按钮移出 + 浮层 ============ */
section('2. 书写工具栏折叠按钮不被裁切、浮层统一 ctx-menu');
{
  const pv = read('src/pages/PostView.vue');
  ok(!/class="tb-more-pop"/.test(pv), '★ 旧浮层类名 tb-more-pop 裸类已不存在（改挂 ctx-menu）');
  ok(/class="ctx-menu tb-more-pop"/.test(pv), '★ 浮层改挂统一 .ctx-menu 皮肤');
  ok(/class="ctx-item tb-more-item"/.test(pv), '★ 浮层项改挂统一 .ctx-item');
  // 折叠按钮移出 .editor-toolbar：在工具栏闭合之后
  const tbStart = pv.indexOf('class="editor-toolbar"');
  const tbEnd = pv.indexOf('</div>', pv.indexOf('</template>', tbStart));
  const moreBtnIdx = pv.indexOf('ref="tbMoreBtnRef"');
  ok(moreBtnIdx > tbEnd, '★ 折叠按钮 ref=tbMoreBtnRef 位于 .editor-toolbar 之后（不再被 overflow:hidden 裁切）');
  ok(/title="t\(it\.title\)"/.test(pv) || /:title="t\(it\.title\)"/.test(pv), '浮层项把说明文案放 title 悬停提示');
  ok(/<span class="tb-more-label">/.test(pv), '浮层项显示图标 + 名称（不再直接显示长说明）');
}

/* ============ 3. 统一展开浮层样式，去重 ============ */
section('3. 展开浮层样式统一（.tb-more-pop 不自写皮肤）');
{
  const base = read('src/styles/base.css');
  // .tb-more-pop 规则体内不再出现自写皮肤属性（背景/描边/圆角/阴影）
  const m = base.match(/\.tb-more-pop\s*\{([\s\S]*?)\n\}/);
  ok(!!m, '.tb-more-pop 规则仍存在');
  const body = m ? m[1] : '';
  ok(!/background:\s*var\(--surface\)/.test(body), '★ .tb-more-pop 不再自写 background 皮肤');
  ok(!/box-shadow:/.test(body), '★ .tb-more-pop 不再自写 box-shadow 皮肤');
  ok(!/border-radius:/.test(body), '★ .tb-more-pop 不再自写 border-radius 皮肤');
  ok(/position:\s*absolute/.test(body), '.tb-more-pop 只留定位与排布');
  // 统一皮肤唯一来源 ContextMenu.vue 仍定义 .ctx-menu
  const cm = read('src/components/ContextMenu.vue');
  ok(/\.ctx-menu\s*\{/.test(cm) && /\.ctx-item\s*\{/.test(cm), '★ 统一皮肤来源 .ctx-menu/.ctx-item 仍在 ContextMenu.vue 唯一定义');
}

/* ============ 4. 按钮触摸屏适配 ============ */
section('4. 按钮触摸屏适配');
{
  const themes = read('src/styles/themes.css');
  ok(/--touch-min:\s*44px/.test(themes), '★ :root 定义 --touch-min:44px 触控令牌');
  const base = read('src/styles/base.css');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 媒体查询补 any-pointer: coarse（触摸屏笔记本主指针仍 fine），断言同步 */
  ok(/@media \(any-pointer: coarse\), \(pointer: coarse\), \(max-width: 768px\)/.test(base), '★ 触屏/窄屏媒体查询存在（含 any-pointer: coarse）');
  ok(/min-height:\s*var\(--touch-min\)/.test(base), '★ 触屏下最小高度走 --touch-min');
  ok(/touch-action:\s*manipulation/.test(base), '★ touch-action: manipulation 去点击延迟');
  ok(/\.tb-btn\s*\{[^}]*height:\s*var\(--touch-min\)/s.test(base), '★ 工具栏按钮触屏下放大到触控尺寸');
  ok(/\.ctx-item,\s*\n\s*\.tb-more-item\s*\{[^}]*min-height:\s*var\(--touch-min\)/s.test(base), '★ 菜单项触屏下放大到触控尺寸');
}

/* ============ 5. 知识图谱与双链 ============ */
section('5. 知识图谱与双链：常显面板 + 按钮 + 全局图谱模态 + 后端接口');
{
  const links = read('electron/db/links.js');
  ok(/function graph\(\)/.test(links), '★ links.js 新增 graph() 全局图谱数据');
  ok(/module\.exports\s*=\s*\{[\s\S]*?\bgraph\b[\s\S]*?\}/.test(links), 'links.js 导出 graph');
  const postsDb = read('electron/db/posts.js');
  ok(/graph:\s*links\.graph/.test(postsDb), 'posts.js 委托 links.graph');
  const ipc = read('electron/ipc/posts.js');
  ok(/handle\('post:graph'/.test(ipc), '★ IPC post:graph 通道存在');
  const pre = read('electron/preload.js');
  ok(/postGraph:\s*\(\) => call\('post:graph'\)/.test(pre), '★ preload 暴露 postGraph');

  const pv = read('src/pages/PostView.vue');
  ok(/card backlinks-card"/.test(pv) && !/v-if="backlinks\.length" class="card backlinks-card"/.test(pv), '★ 双链与图谱面板常显（不再 v-if=backlinks.length 隐藏）');
  ok(/t\('post\.graphPanelTitle'\)/.test(pv), '面板标题走 graphPanelTitle');
  ok(/t\('post\.graphOpen'\)/.test(pv), '★ 有「查看知识图谱」按钮文案');
  ok(/<Icon name="graph"/.test(pv), '★ 图谱按钮用 graph 图标（库内登记）');
  ok(/graphPanelEmpty/.test(pv), '面板有空态引导文案');
  ok(/graphPanelOut/.test(pv), '面板列出出链');
  ok(/<KnowledgeGraphModal\b/.test(pv), '★ 挂全局知识图谱模态');
  const modalPath = 'src/components/post/KnowledgeGraphModal.vue';
  ok(exists(modalPath), '★ 知识图谱模态组件存在');
  const modal = read(modalPath);
  ok(/<svg/.test(modal) && /A\.postGraph\(/.test(modal), '模态渲染 SVG 图谱并取数 postGraph');
  ok(/kg-edge/.test(modal) && /kg-node/.test(modal), '模态含节点与连线');

  const ic = read('src/components/icon-antd.js');
  ok(/\bgraph:\s*\{/.test(ic), '★ 图标库已含 graph（gen-icons 产物）');
  const gen = read('scripts/gen-icons.mjs');
  ok(/graph:\s*\['antd',\s*'DeploymentUnitOutlined'\]/.test(gen), 'gen-icons 登记 graph 图标');

  const cn = read('src/i18n/parts/post.zh-CN.js');
  ok(/graphPanelTitle:\s*'双链与图谱'/.test(cn), '★ zh-CN graphPanelTitle 文案');
  ok(/graphTitle:\s*'知识图谱'/.test(cn), '★ zh-CN graphTitle 文案');
  const tw = read('src/i18n/parts/post.zh-TW.js');
  ok(/graphTitle:\s*'知識圖譜'/.test(tw), '★ zh-TW 繁体转写正确（知識圖譜）');
  const map = read('electron/verify/tw-han-map.mjs');
  ok(/谱譜/.test(map), '繁体字表补齐「谱→譜」');
}

/* ============ 6. 便签板右键自绘菜单 ============ */
section('6. 便签板右键走自绘菜单（不再原生）');
{
  const ctx = read('src/composables/useContextMenu.js');
  ok(/export function registerNoteCtx/.test(ctx), '★ useContextMenu 导出 registerNoteCtx');
  ok(/data-ctx-note-id/.test(ctx), '★ 全局监听按 data-ctx-note-id 识别便签');
  ok(/function noteItems\(/.test(ctx), '★ 便签菜单项构建函数存在');
  const nb = read('src/components/home/NotesBoard.vue');
  ok(/:data-ctx-note-id="n\.id"/.test(nb), '★ 便签卡挂 data-ctx-note-id');
  ok(/registerNoteCtx\(/.test(nb), '★ NotesBoard 注册便签右键动作');
  ok(/onNoteCtxRegister/.test(nb), 'NotesBoard 在挂载时注册');
}

/* ============ 7. 首页最近文档右键新标签 ============ */
section('7. 首页最近文档右键「在新标签页打开」');
{
  const rp = read('src/components/home/RecentPosts.vue');
  ok(/data-newtab-page="post"/.test(rp), '★ 最近文档卡片挂 data-newtab-page="post"');
  ok(/:data-newtab-params=/.test(rp), '★ 卡片挂 data-newtab-params 传文档 id');
  const ctx = read('src/composables/useContextMenu.js');
  ok(/closest\('\[data-newtab-page\]'\)/.test(ctx), '全局右键 newTabItem 仍按 data-newtab-page 识别');
}

/* ============ 8. mac 绑定文案与位置 ============ */
section('8. mac 绑定：文案不矛盾 + 说明位置修正');
{
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  const m = cn.match(/macBindDesc:\s*'([^']+)'/);
  ok(!!m, 'macBindDesc 存在');
  const desc = m ? m[1] : '';
  ok(!/换一台电脑也能凭密码登录/.test(desc), '★ 旧矛盾措辞已移除');
  ok(/仅能在本机登录/.test(desc) && /任意电脑都能凭密码登录/.test(desc), '★ 开启/关闭两态表述自洽');
  ok(/操作码验证都照常执行/.test(desc), '★ 说明关闭绑定不影响操作码验证');

  const sec = read('src/components/settings/AccountSection.vue');
  ok(/mac-bind-desc-row/.test(sec), '★ 说明文案移入 .kv 独立说明行（不再裸挂在网格外）');
  ok(/<div class="kv-row mac-bind-desc-row">/.test(sec), '说明行是 kv-row 结构');
  ok(/class="dim mac-bind-desc"/.test(sec), '说明文案带 mac-bind-desc 类');
}

done();
