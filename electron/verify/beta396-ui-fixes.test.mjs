/**
 * Beta.396：三条用户反馈。
 *
 * ① 筛选面板的「+ 展开」按钮 → 简化成一个向下的钝角箭头，落在卡片底部中间。
 * ② 标签栏右键出现**双重卡片**（自绘全局菜单 + 标签菜单叠在一起），且层叠错乱。
 * ③ 「更多」菜单的快捷键要取消 —— 就它有，搞特殊。
 *
 * ── ① 展开按钮 ──
 *   现状：`.btn.btn-sm.sf-c-toggle` = 加号图标 + 「展开」文字，靠右（Beta.374 改的
 *   justify-self:end）。用户要「一个向下的钝角箭头在中间底部」：
 *   去掉文字与按钮外观（边框/底色），只留 chevron-down；DOM 移到折叠区之后，
 *   网格里整行居中。展开后箭头转 180°（否则「向下的箭头」在已展开时无意义）。
 *   纯图标按钮必须同时有 aria-label 与 title（无障碍规矩），文案走 i18n。
 *
 * ── ② 标签栏右键双重卡片 ──
 *   根因：useContextMenu 的 window 监听是**捕获阶段**（installContextMenu 文件头写明），
 *   它在 TabBar 模板的 @contextmenu.prevent **之前**执行。标签卡右键因此同时：
 *     · 全局监听 → 打开自绘 ContextMenu（只读文本项，截图里那条「未选中文本」）
 *     · TabBar 自己的 openMenu → 打开标签菜单（关闭/关闭其他/关闭右侧）
 *   两个面板都定位在鼠标处，于是叠成两层，标签菜单被压住半边。
 *   修法：全局监听支持 `[data-ctx-skip]` 宿主跳过（扩展点，不只给标签栏用），
 *   TabBar 根节点标记该属性 —— 标签栏内的右键由标签栏自己负责。
 *   注意：必须 preventDefault 后再 return，否则标签栏空白处的右键会弹系统原生菜单。
 *
 * ── ③ 更多菜单快捷键 ──
 *   只有这个按钮的 title 写着「悬停展开菜单（也可按 Enter 或 ↓ 键）」，并且额外绑了
 *   @keydown.down。其它导航项都没有这层特殊化。取消：删 ↓ 绑定与函数、12 语文案去掉
 *   括注的快捷键说明。保留 @focus 与 @click —— 那是「打开菜单」的正常入口（Enter 是
 *   button 原生行为），不是独占快捷键。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ ① 展开按钮：向下箭头 + 底部居中 ══════════════ */
section('① 展开按钮：纯箭头、底部居中');

const filtersCode = stripComments(read('src/components/SearchFilters.vue'));

const toggleIdx = filtersCode.indexOf('sf-c-toggle');
const moreIdx = filtersCode.indexOf('id="sf-c-more"');
const toggleTagStart = filtersCode.lastIndexOf('<button', toggleIdx);
const toggleTagEnd = filtersCode.indexOf('</button>', toggleIdx);
const toggleBlock = toggleTagStart >= 0 && toggleTagEnd > toggleTagStart ? filtersCode.slice(toggleTagStart, toggleTagEnd) : '';

ok(!!toggleBlock, '模板里找到紧凑版展开按钮块');
ok(
  toggleIdx > moreIdx,
  '★ 按钮 DOM 排在折叠区（#sf-c-more）之后 —— 收起时它落在卡片底部，展开时自然被推到最后'
);

/* ★ CloseBook.401：紧凑筛选器的折叠按钮已抽成全局 <CollapseToggle>（用户要求
 *   「分区页字段统计的折叠按钮与全局搜索筛选的折叠按钮同设计」）。
 *   本节原先把断言全部锚在 .sf-c-toggle 自绘实现的**内部细节**上：
 *   箭头 name、aria-label 表达式、aria-expanded 字符串、无边框/无底色、rotate 规则……
 *   实现搬进组件后这些细节一个都不在调用点，整节会集体判红 —— 那不是退步，是位置变了。
 *   判定因此改为三段，仍然守得住原来的承诺：
 *     ① 调用点：只传状态与文案，不再自己画按钮（反向锁：不得回到自绘）；
 *     ② 组件本体：纯图标（无文字插值）、chevron-down、aria-expanded/controls、aria-label+title 同源；
 *     ③ 全局样式：40×26、无边框无底色、展开 rotate(180deg) 且有过渡。
 *   「收起时才向下、展开翻 180°」这条语义仍在组件里，只是从 scoped 搬到了 components.css。 */

/* ---- ① 调用点 ---- */
ok(
  /<CollapseToggle[\s\S]{0,320}?class="sf-c-toggle"/.test(toggleBlock),
  '★ 调用点用的是共享 <CollapseToggle>（不是又写了一个 <button>）'
);
ok(
  !/<button[\s\S]{0,120}?sf-c-toggle/.test(toggleBlock),
  '★ 反向：调用点不得再自绘 button（自绘一份就是两处外观的开始）'
);
ok(
  /:open="moreOpen"/.test(toggleBlock),
  '★ 展开态由调用方的 moreOpen 控制（受控组件不自持状态）'
);
ok(
  /:label="moreOpen\s*\?\s*t\('common\.collapse'\)\s*:\s*t\('common\.expand'\)"/.test(toggleBlock),
  '★ 文案随展开态在「展开/收起」间切换（走 t()，不硬编码）'
);
ok(/controls="sf-c-more"/.test(toggleBlock), '★ controls 指向折叠区（aria-controls 的落点）');
ok(!/class="btn[^"]*sf-c-toggle/.test(filtersCode), '★ 不再用 .btn / .btn-sm 类（去掉边框与底色）');

/* ---- ② 组件本体 ---- */
const ctSrc = read('src/components/CollapseToggle.vue');
const ctTpl = stripComments((/<template>([\s\S]*)<\/template>/.exec(ctSrc) || ['', ''])[1]);

ok(
  !/>\s*\{\{/.test(ctTpl.replace(/<Icon[\s\S]*?\/>/, '')),
  '图标之外没有文字插值节点（仍是一个纯箭头）'
);
ok(/<Icon[^>]*name="chevron-down"/.test(ctTpl), '★ 图标是 chevron-down（向下的钝角箭头）');
ok(!/name="plus"|name="minus"/.test(ctTpl), '加号 / 减号图标已不再使用');
ok(/aria-expanded=/.test(ctTpl), 'aria-expanded 仍在（读屏能说出当前开合态）');
ok(/aria-controls=/.test(ctTpl), 'aria-controls 仍指向折叠区');
ok(
  /:aria-label="label"/.test(ctTpl) && /:title="label"/.test(ctTpl),
  '★ title 与 aria-label 同源（纯图标按钮的悬停线索；文案由调用方 t() 求值）'
);

/* ---- ③ 全局样式 ---- */
const compCss = read('src/styles/components.css');

function rule(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  const start = src.indexOf('{', i);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, j);
    }
  }
  return '';
}

const ctRule = rule(compCss, '.collapse-toggle {');
ok(ctRule !== '', '★ 全局 .collapse-toggle 规则存在（外观单一来源）');
ok(/border:\s*(?:none|0)/.test(ctRule), '★ 无边框（去掉按钮外观）');
ok(/background:\s*transparent/.test(ctRule), '★ 无底色');
ok(/width:\s*40px/.test(ctRule) && /height:\s*26px/.test(ctRule), '尺寸仍是 40×26（与分区页同一套）');
const ctOpen = rule(compCss, '.collapse-toggle.open svg');
ok(/transform:\s*rotate\(180deg\)/.test(ctOpen), '★ 展开后箭头旋转 180°（收起时才向下）');
ok(
  /transition:[\s\S]*?transform/.test(rule(compCss, '.collapse-toggle svg')),
  '箭头翻转有过渡（不硬跳）'
);

/* ---- 调用点仍只在网格里居中 ---- */
const sfToggleCss = rule(filtersCode, '.sf-c-toggle {');
ok(/justify-self:\s*center/.test(sfToggleCss), '★ 在网格里居中（原 Beta.374 是 end 右对齐）');
ok(/grid-column:\s*1\s*\/\s*-1/.test(sfToggleCss), '占满整行，居中才有「底部中间」的参照');
ok(!/justify-self:\s*end/.test(sfToggleCss), '不再右对齐');
ok(!/rotate|width|height/.test(sfToggleCss), '★ 调用点不重复定义外观（只留布局定位）');

/* ══════════════ ② 标签栏右键：不再叠两层菜单 ══════════════ */
section('② 标签栏右键不再与全局菜单叠成两层');

const ctxCode = stripComments(read('src/composables/useContextMenu.js'));
const tabbarCode = stripComments(read('src/components/TabBar.vue'));

ok(
  tabbarCode.includes('data-ctx-skip'),
  '★ TabBar 根节点标记 data-ctx-skip（标签栏的右键由自己负责）'
);
const rootTag = (/<div[^>]*class="tabbar"[\s\S]*?>/.exec(tabbarCode) || [''])[0];
ok(/ref="rootEl"/.test(rootTag), '根标签就是 .tabbar（含 ref="rootEl"）');
ok(/data-ctx-skip/.test(rootTag), '★ data-ctx-skip 落在 .tabbar 根节点上（不是内部某个子元素）');

const skipIdx = ctxCode.indexOf('data-ctx-skip');
/* 找**调用**而不是函数定义（`function openAt(e, items)` 也在文件里，会误判成"更早"） */
const firstOpenAt = ctxCode.indexOf('openAt(e, withPostExtras');
ok(skipIdx > 0, '★ useContextMenu 支持 data-ctx-skip 宿主跳过（通用扩展点，不只服务标签栏）');
ok(
  skipIdx > 0 && firstOpenAt > skipIdx,
  '★ 跳过判定排在打开菜单之前（捕获阶段先拦住，否则两个面板还是会一起弹）'
);
const skipBlock = skipIdx > 0 ? ctxCode.slice(skipIdx, skipIdx + 260) : '';
ok(/preventDefault\(\)/.test(skipBlock), '★ 跳过时仍 preventDefault（否则标签栏空白处右键会弹系统原生菜单）');
ok(/return/.test(skipBlock), '跳过分支直接 return（不再走 c.ctx / 图片 / 只读文本这三条构建路径）');

/* 标签栏自己的菜单不能因此消失：右键仍要打开「关闭 / 关闭其他 / 关闭右侧」 */
ok(/@contextmenu\.prevent="openMenu\(\$event, tab\)"/.test(tabbarCode), '★ 标签卡自己的右键菜单仍在（修复的是叠加，不是禁用）');
ok(/tabbar-menu-item/.test(tabbarCode), '标签菜单三项仍在模板里');

/* ══════════════ ③ 更多菜单：取消独占快捷键 ══════════════ */
section('③ 更多菜单不再有独占快捷键');

const sidebarCode = stripComments(read('src/components/Sidebar.vue'));
ok(!/@keydown\.down/.test(sidebarCode), '★ 删掉 @keydown.down（只有这个按钮有，属特殊化）');
ok(!/function onMoreKeyDown/.test(sidebarCode), '★ onMoreKeyDown 函数一并删除（不留死代码）');
ok(/@click="onMoreClick"/.test(sidebarCode), '点击仍能打开（主路径不变）');
ok(/@focus="onMoreFocus"/.test(sidebarCode), '聚焦展开保留（键盘用户相当于 hover，不是快捷键）');
ok(/:aria-expanded="moreOpen"/.test(sidebarCode), 'aria-expanded 仍在');
ok(/aria-haspopup="menu"/.test(sidebarCode), 'aria-haspopup 仍在');

for (const l of LANGS) {
  const src = read(`src/i18n/parts/shell.${l}.js`);
  const m = /^\s*menuHoverHint:\s*'([^']*)'/m.exec(src);
  ok(!!m, `shell.${l} 仍有 menuHoverHint（键不删，只改文案）`);
  const v = m ? m[1] : '';
  ok(!/Enter|↓|Entrée|Invio|ýttu|pulsa|اضغط|キー|키도/.test(v), `★ shell.${l} 的提示不再提快捷键（「${v}」）`);
}

/* ══════════════ ④ 元断言 ══════════════ */
section('④ 本契约已注册');
ok(read('scripts/run-tests.mjs').includes('beta396-ui-fixes.test.mjs'), '★ 已注册进 scripts/run-tests.mjs');

done();
