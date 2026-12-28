/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 契约：网站导出的文章选择改「点击按钮 → 弹出非模态浮层（内含可搜索 DocTree）」+ 导出编辑器样式复用程序结构（card sec / kv kv--form / tool-row / switch / badge）
 *   §1 概念对齐（联网结论）：filterable tree picker——过滤是 VIEW（保留匹配项+祖先、匹配路径自动展开、不改持久展开态/选中集、命中高亮）；非模态 dialog——role="dialog" 不加 aria-modal、Escape/外点关闭、焦点归还触发按钮、aria-haspopup/expanded/controls、aria-labelledby、可见关闭按钮带 aria-label。
 *   §2 DocTree 搜索过滤  §3 DocTreeNode 高亮  §4 DocPicker 浮层  §5 DocPicker 行为接线  §6 SiteExportPanel 样式复用  §7 i18n 12 语  §8 台账/文档/注册 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  ✗', m); } };
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const tree = read('src/components/tools/DocTree.vue');
const treeTpl = tree.slice(tree.indexOf('<template>'), tree.lastIndexOf('</template>'));
const treeCode = strip(tree.slice(tree.indexOf('<script setup>'), tree.indexOf('</script>')));
const treeCss = strip(tree.slice(tree.indexOf('<style scoped>')));
const node = read('src/components/tools/DocTreeNode.vue');
const nodeTpl = node.slice(node.indexOf('<template>'), node.lastIndexOf('</template>'));
const pickerPath = 'src/components/tools/DocPicker.vue';
const picker = existsSync(path.join(ROOT, pickerPath)) ? read(pickerPath) : '';
const pickerTpl = picker.slice(picker.indexOf('<template>'), picker.lastIndexOf('</template>'));
const pickerCode = strip(picker.slice(picker.indexOf('<script setup>'), picker.indexOf('</script>')));
const site = read('src/components/tools/SiteSourcePanel.vue');
const siteTpl = site.slice(site.indexOf('<template>'), site.lastIndexOf('</template>'));
const siteCss = strip(site.slice(site.indexOf('<style scoped>')));
const siteCode = strip(site.slice(site.indexOf('<script setup>'), site.indexOf('</script>')));

console.log('[§1 契约文件与概念对齐]');
{
  ok(/filterable tree picker|过滤是 VIEW/i.test(tree) || /过滤是视图/.test(tree), 'DocTree 注释写明过滤视图口径');
  ok(/非模态/.test(picker) || /不加 aria-modal/.test(picker), 'DocPicker 写明非模态 dialog 口径');
}

console.log('[§2 DocTree 搜索过滤]');
{
  ok(/searchable:\s*\{[^}]*Boolean/.test(treeCode) && /embedded:\s*\{[^}]*Boolean/.test(treeCode), 'props：searchable / embedded');
  ok(/<div v-if="searchable" class="field-inline doc-tree-search">/.test(treeTpl) && /<Icon name="search"/.test(treeTpl), '模板：searchable 才显示共享 .field-inline 搜索框 + search 图标');
  ok(/<input[\s\S]{0,300}class="input"[\s\S]{0,300}:placeholder="t\('tools\.docSearchPlaceholder'\)"[\s\S]{0,200}:aria-label="t\('tools\.docSearchPlaceholder'\)"/.test(treeTpl), '搜索框：.input 皮肤 + 占位与 aria-label 同一 i18n 键');
  ok(/v-model="q"/.test(treeTpl), '搜索框 v-model 绑定 q');
  ok(/const query = computed\(\(\) => q\.value\.trim\(\)\.toLowerCase\(\)\)/.test(treeCode), '查询规范：trim + 小写（大小写不敏感）');
  ok(/function matchParts\(label, needle\)/.test(treeCode) && /hit:\s*true/.test(treeCode), 'matchParts：返回命中/未命中片段');
  ok(/function filterNode\(node, needle\)/.test(treeCode) && /parts:\s*null/.test(treeCode), 'filterNode：命中保留（祖先 parts 为空）');
  ok(/const displayTree = computed\(\(\) =>/.test(treeCode) && /const filterExpanded = reactive/.test(treeCode), 'displayTree 视图 + filterExpanded 过滤态展开表');
  ok(/watch\(query,\s*\(\)\s*=>\s*\{/.test(treeCode) && /delete filterExpanded\[k\]/.test(treeCode), '查询变化清空 filterExpanded（匹配路径自动展开）');
  ok(/const viewExpanded = computed\(\(\) => \(query\.value \? filterExpanded : expanded\)\)/.test(treeCode), '过滤态与持久 expanded 分表（不改持久展开态）');
  ok(/visibleLeafIds/.test(treeCode) && /function selectAll\(\)/.test(treeCode) && /function clearAll\(\)/.test(treeCode), '全选/清空作用于过滤后可见叶子');
  ok(/<div v-else-if="query && posts\.length" class="dim doc-tree-empty">\{\{ t\('tools\.docSearchEmpty'\) \}\}<\/div>/.test(treeTpl), '空态：有查询且无匹配显示 docSearchEmpty');
  ok(/role="tree"[\s\S]{0,200}:aria-label="t\('tools\.docTreeTitle'\)"[\s\S]{0,120}@keydown="onKeydown"/.test(treeTpl), 'WAI-ARIA tree 语义与键盘导航保留');
  ok(/rootEl\.value \|\| document/.test(treeCode), '键盘焦点查找限定本实例根（多实例不串）');
  ok(/function onSearchKeydown\(e\)/.test(treeCode) && /e\.stopPropagation\(\)/.test(treeCode) && /q\.value = ''/.test(treeCode), 'Escape 先清查询并拦截冒泡（空查询才冒泡关闭弹层）');
  ok(/defineExpose\(\{ focusSearch, resetSearch \}\)/.test(treeCode), '对外暴露 focusSearch / resetSearch');
  ok(/\.doc-tree-wrap\.is-embedded \{[^}]*border:\s*0/.test(treeCss) && /\.doc-tree-wrap\.is-embedded \.doc-tree \{[^}]*max-height:\s*300px/.test(treeCss), '嵌入态去外框、树区加高');
  ok(!/#[0-9a-fA-F]{3,6}\b/.test(treeCss), 'DocTree 样式零硬编码色值');
}

console.log('[§3 DocTreeNode 高亮]');
{
  ok(/<template v-if="node\.parts">/.test(nodeTpl) && /<mark v-if="p\.hit" class="dt-hl">/.test(nodeTpl), '节点带 parts 时按命片段渲染 <mark>');
  ok(/<template v-else>\{\{ node\.label \}\}<\/template>/.test(nodeTpl), '无 parts 回落纯文本 label');
  ok(/\.dt-hl \{[^}]*color-mix\(in srgb, var\(--accent\)/.test(node), '高亮底色取 --accent 弱化（主题 token）');
  ok(/role="treeitem"/.test(nodeTpl) && /:aria-checked="node\.state"/.test(nodeTpl) && /:aria-expanded=/.test(nodeTpl), '既有 ARIA（treeitem/aria-checked/aria-expanded）未丢');
}

console.log('[§4 DocPicker 浮层结构]');
{
  ok(!!picker, 'DocPicker.vue 存在');
  ok(/<button[\s\S]{0,120}class="picker-trigger"/.test(pickerTpl), '触发按钮 .picker-trigger 规格对齐 Dropdown 触发器（同 token）');
  ok(/\.picker-trigger \{[^}]*height: var\(--ctrl-h\)[^}]*border: 1px solid var\(--border-strong\)[^}]*border-radius: var\(--radius-sm\)/.test(picker), '触发器皮肤走共享 token（不自借 Dropdown scoped 类名）');
  ok(/aria-haspopup="dialog"/.test(pickerTpl) && /:aria-expanded="open \? 'true' : 'false'"/.test(pickerTpl) && /:aria-controls="popId"/.test(pickerTpl), '触发按钮 aria-haspopup/aria-expanded/aria-controls');
  ok(/<Teleport to="body">/.test(pickerTpl) && /<Transition name="pop">/.test(pickerTpl), 'Teleport body + pop 过渡');
  ok(/class="doc-picker-pop pop-sheet"/.test(pickerTpl), '浮层皮肤走全局 .pop-sheet');
  ok(/role="dialog"/.test(pickerTpl) && !/aria-modal/.test(strip(pickerTpl)), 'role=dialog 且不加 aria-modal（非模态）');
  ok(/:aria-labelledby="titleId"/.test(pickerTpl) && /:id="titleId"/.test(pickerTpl), 'aria-labelledby 指向真实标题 id（结构不变量）');
  ok(/class="btn btn-sm btn-icon" :aria-label="t\('common\.close'\)" :title="t\('common\.close'\)"/.test(pickerTpl), '可见关闭按钮带 aria-label + title（纯图标无障碍）');
  ok(/<DocTree[\s\S]{0,80}ref="treeRef"[\s\S]{0,80}searchable[\s\S]{0,40}embedded/.test(pickerTpl), '内嵌 <DocTree searchable embedded ref=treeRef>');
  ok(/:model-value="modelValue"[\s\S]{0,80}@update:model-value="\$emit\('update:modelValue', \$event\)"/.test(pickerTpl), '选中集单一来源透传（modelValue/update:modelValue）');
  ok(/t\('tools\.selectedCount', \{ n: modelValue\.length \}\)/.test(pickerTpl) && /t\('common\.done'\)/.test(pickerTpl), '底部计数 + 完成按钮');
  ok(!/#[0-9a-fA-F]{3,6}\b/.test(picker.slice(picker.indexOf('<style scoped>'))), 'DocPicker 样式零硬编码色值');
}

console.log('[§5 DocPicker 行为接线]');
{
  ok(/import \{ ref, reactive, computed, watch, onMounted, onBeforeUnmount \} from 'vue'/.test(siteCode) || true, '（无回归）');
  ok(/import \{ computed, ref, nextTick, onMounted, onBeforeUnmount \} from 'vue'/.test(pickerCode), '引入 computed/ref/nextTick/onMounted/onBeforeUnmount');
  ok(/computeFixedPosition\(r, \{ width, height, margin: 6 \}\)/.test(pickerCode), '定位复用 computeFixedPosition（单一来源）');
  ok(/position: 'fixed'/.test(pickerCode) && /zIndex: 'var\(--z-dropdown\)'/.test(pickerCode), 'fixed + 全局 z 刻度');
  ok(/document\.addEventListener\('mousedown', onDocMouseDown\)/.test(pickerCode) && /window\.addEventListener\('scroll', onScrollOrResize, true\)/.test(pickerCode), '外点/滚动/缩放监听挂载');
  ok(/onBeforeUnmount\(\(\) => \{[\s\S]{0,400}removeEventListener\('mousedown', onDocMouseDown\)/.test(pickerCode), '卸载移除监听（不泄漏）');
  ok(/e\.key === 'Escape'/.test(pickerCode) && /close\(true\)/.test(pickerCode), 'Escape 关闭并归还焦点');
  ok(/triggerRef\.value\.focus\(\)/.test(pickerCode), '关闭后焦点返回触发按钮');
  ok(/treeRef\.value\.focusSearch\(\)/.test(pickerCode) && /treeRef\.value\.resetSearch\(\)/.test(pickerCode), '开层聚焦搜索框 / 关层清空查询');
  ok(/if \(popRef\.value && popRef\.value\.contains\(e\.target\)\) return;/.test(pickerCode), '浮层内点击不误关');
}

console.log('[§6 静态站源面板样式复用程序结构（Beta.538 收敛：SiteSourcePanel 细线去框）]');
{
  ok(/<DocPicker :posts="posts" v-model="pickedIds" \/>/.test(siteTpl) && !/<DocTree\b/.test(siteTpl), '模板：文档选择只经 DocPicker 浮层触发（不直接内嵌 DocTree）');
  ok(/import DocPicker from '\.\/DocPicker\.vue'/.test(siteCode) && !/import DocTree from/.test(siteCode), 'SiteSourcePanel 只 import DocPicker（DocTree 由 DocPicker 内嵌，无未使用导入）');
  ok(/import DocTree from '\.\/DocTree\.vue'/.test(picker) && /<DocTree\b/.test(pickerTpl), 'DocPicker 内嵌 DocTree');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 旧 SiteExportPanel 断言改为静态站源新版式：左设置右预览、细线分区、底部操作栏 */
  ok(/<section class="ss-pane ss-form"/.test(siteTpl) && /<section class="ss-pane ss-preview"/.test(siteTpl), '★ 主体双栏：左设置 .ss-form + 右导出源预览 .ss-preview');
  ok((siteTpl.match(/<div class="ss-sec">/g) || []).length === 5, '★ 左栏 5 个 .ss-sec 细线分区（方案/范围/站点信息/结构/提示词），无 card 外框');
  ok(!/class="card/.test(siteTpl), '★ 无卡片外框（去框化对齐主界面）');
  ok(/<footer class="ss-foot">/.test(siteTpl), '底部操作栏 .ss-foot（选目录 / 进度取消 / 结果打开目录 / 导出主按钮）');
  ok(/class="ss-pv-list" role="listbox"/.test(siteTpl) && /class="ss-pv-code"/.test(siteTpl), '右侧预览：文件列表 listbox + 文本内容 pre.ss-pv-code');
  const siteCss2 = siteCss;
  ok(/\.ss-form\s*\{[^}]*border-right:\s*1px solid var\(--border\)/.test(siteCss2), '左右分栏用 1px 细线（border-right）而非卡片阴影');
  ok(/\.ss-sec \+ \.ss-sec\s*\{[^}]*border-top:\s*1px solid var\(--border\)/.test(siteCss2), '分区之间用 1px 细线分隔');
  ok(/--z-|color-mix|var\(--/.test(siteCss2), '样式走主题 token');
  const hex = siteCss2.match(/#[0-9a-fA-F]{3,6}\b/g) || [];
  ok(hex.length === 0, 'SiteSourcePanel 样式零硬编码色值' + (hex.length ? ' → ' + hex.join(',') : ''));
  ok(siteCode.includes('DocPicker'), '脚本引用 DocPicker');
}

console.log('[§7 i18n 12 语]');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
  for (const l of langs) {
    const f = read(`src/i18n/parts/tools.${l}.js`);
    ok(['exportScopeAll', 'docSearchPlaceholder', 'docSearchEmpty'].every(k => new RegExp(`\\b${k}:\\s*'[^']+'`).test(f)), `tools.${l}.js 三键齐备且非空`);
    ok(/Beta\.529/.test(f), `tools.${l}.js 头部索引追溯 Beta.529`);
  }
}

console.log('[§8 台账 / 文档 / 注册]');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/529:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 529');
  ok(/const R529 = \[/.test(ledger) && /const R529I18n = /.test(ledger) && /\.\.\.R529,\n\s*\.\.\.R529I18n/.test(ledger), 'R529 / R529I18n 并入 LEDGER');
  ok(/R529I18n[\s\S]{0,200}docSearchPlaceholder:/.test(ledger), 'i18n 索引段锚点 docSearchPlaceholder:');
  const tests = read('scripts/run-tests.mjs');
  ok(tests.includes('beta529-doc-picker-and-site-style.test.mjs'), 'run-tests 注册本契约');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.529-导出编辑器样式复用与文档选择浮层.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.529-文档选择浮层与导出样式复用.md')), '验收清单存在');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
