/**
 * Beta.380 契约：导航区块收敛（用户 2026-11-13 原话）
 *
 *   「把全局搜索按钮移到导航栏顶部的工具栏里，以图标的形式放在皮肤按钮左边。
 *    导航栏菜单按钮后面添加"更多"按钮，hover 自动弹出浮层列表，把回收站移进去。
 *    导出按钮也改为 hover 弹出列表。」
 *
 * 【这一场锁什么】
 *   ① 全局搜索从侧栏 nav-item 搬进 NavToolbar 工具栏，必须以**纯图标**形态落在
 *      皮肤按钮**左侧**，且 title / aria-label / 高亮态（搜索窗开着就亮）齐备；
 *      走的仍是 store 的唯一入口（searchWindowOpen + goto('search')），不另开窗口通道。
 *   ② 侧栏菜单末项（局域共享）**后面**新增「更多」按钮，hover 自动弹出浮层列表，
 *      回收站移进该浮层；同时留点击 / 键盘路径 —— hover-only 会让触摸与键盘用户
 *      **完全够不到回收站**，这是本场最不能退让的一条。
 *   ③ 导出下拉（ShareMenu，全站唯一导出模块）由「点击开」改为「hover 开」，
 *      键盘与触摸仍可按激活；目标元素放大（滚轮 / 走神）时不立刻收起，留宽限窗口。
 *   ④ 浮层展开方向：Beta.380 为朝上，Beta.382 起按用户要求改为**侧向**
 *      （贴按钮右缘外侧）。方向规格见 beta382 契约。
 *   ⑤ 12 语新增文案齐备（common.more 复用既有键，为零新增；本场新增的是
 *      「因悬停展开、必须可键盘打开」的读屏提示）。
 *   ⑥ 本契约已注册进 scripts/run-tests.mjs。
 *
 * 【断言活性】本契约必须能被「回潮旧结构」的活性变异打红：
 *   把搜索项塞回 Sidebar、把回收站放回侧栏、把 hover 改回 click、把浮层改到下方，
 *   每一种都应对应至少一条断言失败。纯源码断言，读剥注释后的文本。
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

/** 剥注释：静态断言只看代码，不看注释里为解释「为什么」而写的同名文字 */
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const tpl = s => (/<template>([\s\S]*)<\/template>/.exec(s) || ['', ''])[1];
const scriptOf = s => (/<script setup>([\s\S]*)<\/script>/.exec(s) || ['', ''])[1];
const styleOf = s => [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

const NAV = 'src/components/NavToolbar.vue';
const SIDE = 'src/components/Sidebar.vue';
const HOVER = 'src/composables/useHoverPopup.js';
const MENU = 'src/components/NavMoreMenu.vue';
const POPUP_MENU = 'src/components/NavPopupMenu.vue';
const SHARE = 'src/components/post/ShareMenu.vue';
const POS = 'src/utils/positionPopup.js';

const navSrc = read(NAV);
const navTpl = strip(tpl(navSrc));
const navScript = strip(scriptOf(navSrc));
const navCss = strip(styleOf(navSrc));

const sideSrc = read(SIDE);
const sideTpl = strip(tpl(sideSrc));

/* ══════════ 1. 全局搜索：搬进工具栏、纯图标、在皮肤按钮左侧 ══════════ */
section('1. 全局搜索搬进 NavToolbar：纯图标 + 在皮肤按钮左边');

{
  // 位置：搜索按钮在模板中必须先于皮肤按钮出现（用户原话「放在皮肤按钮左边」）
  const iSearch = navTpl.indexOf('tb-btn-search');
  const iSkin = navTpl.indexOf('tb-btn-skin');
  ok(iSearch >= 0, '★ NavToolbar 有搜索按钮（class 含 tb-btn-search）');
  ok(iSearch >= 0 && iSkin >= 0 && iSearch < iSkin, '★ 搜索按钮排在皮肤按钮**左侧**（模板顺序即 flex 顺序）');
  // 紧邻：两者之间不得再插入别的 <button>，否则视觉上就不再是「皮肤按钮左边」
  if (iSearch >= 0 && iSkin >= 0) {
    /* 取两段之间的文本：起点在搜索按钮**开标签之后**，终点在皮肤按钮**开标签的 < 之前**。
       然后先把自己那两端的残片剪掉，再数剩下的 <button。
       ★ 这里踩过三次同一个坑（都是把元素自己数了进去：从 i 起算 / 从第一个 > 起算 /
         终点取 class 值而非元素起点）。故改成「用正则定位两端元素的起点再切」，
         并且断言里打印区间，失败时一眼能看出切歪在哪。 */
    const btnStart = idx => navTpl.lastIndexOf('<button', idx);
    const searchBtnStart = btnStart(iSearch);
    const skinBtnStart = btnStart(iSkin);
    const searchOpenTag = (/^<button\b[^>]*>/.exec(navTpl.slice(searchBtnStart)) || [''])[0];
    const from = searchBtnStart + searchOpenTag.length;
    const to = skinBtnStart;
    const between = from > 0 && to > from ? navTpl.slice(from, to) : '';
    const extraBtns = (between.match(/<button\b/g) || []).length;
    ok(
      extraBtns === 0,
      '★ 搜索与皮肤按钮之间无其它按钮（相邻，不被别的控件隔开）' +
        (extraBtns ? ` → 区间内多出 ${extraBtns} 个` : '')
    );
  }

  // 纯图标：不得有可见文字（插值或 <span> 文案），图标用搜索放大镜
  const searchBtnTag = (/<button\b[^>]*tb-btn-search[\s\S]*?>/.exec(navTpl) || [''])[0];
  const searchBtnInner = (() => {
    const i = navTpl.indexOf(searchBtnTag);
    if (!searchBtnTag || i < 0) return '';
    const j = navTpl.indexOf('</button>', i);
    return j > 0 ? navTpl.slice(i + searchBtnTag.length, j) : '';
  })();
  ok(/<Icon\s+name="search"/.test(searchBtnInner), '★ 搜索按钮用放大镜图标（Icon name="search"，Lucide/AntD 本义）');
  ok(!/\{\{\s*t\(/.test(searchBtnInner), '★ 纯图标：按钮内无可见文字插值');
  ok(!/<span/.test(searchBtnInner), '★ 纯图标：按钮内无文字容器');

  if (searchBtnTag) {
    ok(/:title="searchLabel"/.test(searchBtnTag), '★ title 绑 searchLabel（悬停可见）');
    ok(/:aria-label="searchLabel"/.test(searchBtnTag), '★ aria-label 绑 searchLabel（纯图标唯一读屏线索）');
    ok(
      /@click="openSearch"/.test(searchBtnTag),
      '★ 点击走组件的 openSearch（内部转发 store 唯一入口，不在模板里直调 api）'
    );
  }
  ok(
    /const searchLabel = computed\(\(\) => t\('shell\.navSearch'\)\)/.test(navScript),
    '★ searchLabel 单一 computed（title 与 aria-label 同源，不各写一句）'
  );
  // 高亮态：独立搜索窗开着就点亮（与侧栏原来 active 的口径一致）
  ok(/searchWindowOpen/.test(navScript), '★ 读 searchWindowOpen（搜索窗开着即点亮，状态来源不变）');
  ok(
    /:class="\{[^}]*on:\s*searchWindowOpen/.test(searchBtnTag) ||
      /:class="\{[^}]*'on':\s*searchWindowOpen/.test(searchBtnTag),
    '★ 搜索按钮带 :class 的 on 绑定（复用 .on 高亮，与皮肤按钮同一套视觉语言）'
  );
  // 走的仍是唯一入口：goto('search') 由 nav.js 转发到 openSearchWindow
  ok(
    /goto\('search'\)/.test(navScript) && /import \{[^}]*goto[^}]*\} from '\.\.\/store'/.test(navScript),
    "★ 打开搜索仍走 store 的 goto('search')（唯一转发点，不直调 A.searchWindowOpen）"
  );
  ok(!/\bsearchWindowOpen\b.*=\s*true/.test(navScript), '★ 不本地乐观置位（状态由主进程推送，避免「窗口关了还亮着」）');

  // 反向：侧栏不再有搜索 nav-item（搬走即搬走，不留第二个入口）
  ok(!/navSearch/.test(sideTpl), '★ 反向锁：侧栏不再有搜索 nav-item（已搬到工具栏，不留重复入口）');
  ok(!/searchWindowOpen/.test(sideSrc), '★ 反向锁：Sidebar 不再引 searchWindowOpen（搬走后是死引用）');
}

/* ══════════ 2. 侧栏「更多」按钮：菜单末项之后、回收站移入浮层 ══════════ */
section('2. 侧栏「更多」按钮：在菜单按钮之后，回收站移进浮层');

{
  /* ★ Beta.399：导航项不再硬编码，`goto('lanshare')` 这个字面量已不存在 ——
   *   模板改成按 navPrefs 的 primary 分组循环渲染（用户要求「自定义导航可跨区域移动」）。
   *   本节的意图是「『更多』按钮在导航项之后、分区列表之前」，与「导航项是不是循环出来的」
   *   无关，故判据改为找**结构位置**而不是找一个写死的 goto 调用：
   *     navBeforeMore 循环 < 更多按钮 < navAfterMore 循环 < <RegionNav />
   *   这样既守住原意，也不会因为渲染方式变化就假红。 */
  const iBefore = sideTpl.indexOf('navBeforeMore');
  const iMore = sideTpl.indexOf('sb-more-btn');
  const iAfter = sideTpl.indexOf('navAfterMore');
  ok(iBefore >= 0, '★ 侧栏仍渲染「更多」之前的导航项（navBeforeMore 循环）');
  ok(iMore >= 0, '★ 侧栏有「更多」按钮（class 含 sb-more-btn）');
  ok(
    iBefore >= 0 && iMore >= 0 && iMore > iBefore,
    '★ 「更多」按钮排在前置导航项之后（用户原话：菜单按钮后面添加）'
  );
  ok(
    iAfter >= 0 && iMore >= 0 && iAfter > iMore,
    '★ 「更多」之后还有一段导航项容器（navAfterMore，跨组拖动的落点）'
  );
  /* 位置锚：原「局域共享」是导航末项，现在由元数据决定文案与图标；
   * 它是否仍在 primary 里由 navPrefs 的默认布局保证（见 beta399 契约）。
   * 元数据已从 Sidebar 收进 navMeta 单一来源，判据不变（lanshare 必须仍有图标定义），
   *   只是改为在权威源里找 —— 在 Sidebar 里找会假红。 */
  ok(
    /lanshare:\s*\{[^}]*icon:\s*'lan-share'/.test(read('src/store/modules/navMeta.js')),
    // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · lanshare 图标判据改指 navMeta 权威源（原在 Sidebar 里找）
    '★ 导航项元数据里仍有「局域共享」（lanshare）'
  );

  /* ★ Beta.381：位置修正为「局域共享正下方、分区列表之前」。
     原有断言只要求 iMore > iLan（在菜单末项之后），**分区列表在中间也能通过** ——
     首版就是这样把「更多」放到 RegionNav 之后、用户复核时才发现的。
     现在补上上界：更多必须在第一个 <RegionNav /> 之前，否则用户在分区里要往下滚
     才能看到它，与「紧接导航菜单」的意图不符。 */
  const iRegion = sideTpl.indexOf('<RegionNav');
  ok(iRegion >= 0, '找到 <RegionNav /> 在侧栏中的位置');
  ok(
    iMore >= 0 && iRegion >= 0 && iMore < iRegion,
    '★ 「更多」在分区列表之前（局域共享正下方）—— 不得被 <RegionNav /> 隔开' +
      (iMore > iRegion ? ' → 当前在分区之后' : '')
  );

  // 回收站移入浮层：侧栏不再单独渲染回收站 nav-item，改由 NavMoreMenu 承载
  ok(!/navTrash/.test(sideTpl), '★ 反向锁：侧栏不再有回收站 nav-item（已移进「更多」浮层）');
  ok(/<NavMoreMenu\b/.test(sideTpl), '★ Sidebar 挂载 <NavMoreMenu>（浮层组件，不在侧栏里手写一份菜单）');

  // 按钮本身：可见文字 + 图标 + aria 声明（它是「展开浮层」的按钮，与皮肤按钮同口径）
  const moreBtnTag = (/<button\b[^>]*sb-more-btn[\s\S]*?>/.exec(sideTpl) || [''])[0];
  ok(!!moreBtnTag, '找到「更多」按钮标签');
  if (moreBtnTag) {
    ok(
      /:aria-expanded="moreOpen"/.test(moreBtnTag),
      '★ 声明 aria-expanded（浮层开合状态；不声明读屏不知道现在是否已展开）'
    );
    ok(/aria-haspopup="menu"/.test(moreBtnTag), '★ 声明 aria-haspopup="menu"（告诉读屏「按下会出菜单」）');
    ok(
      /@click="onMoreClick"/.test(moreBtnTag) || /@click="toggleMore"/.test(moreBtnTag),
      '★ 点击可开合（hover 之外必须留点击路径：触摸屏没有 hover）'
    );
  }

  /* ★ 本场最不能退让的一条：
     hover 自动弹出只是**增强**，不能成为唯一入口。触摸设备与键盘用户没有 hover，
     若只挂 mouseenter，回收站入口对他们就是彻底不存在（而回收站里有待恢复的数据）。 */
  ok(
    /@mouseenter="onMoreEnter"/.test(moreBtnTag) || /@mouseenter="openMore"/.test(moreBtnTag),
    '★ mouseenter 自动弹出（用户要求的 hover 行为）'
  );
  ok(
    /@mouseleave="onMoreLeave"/.test(moreBtnTag) || /@mouseleave="scheduleClose"/.test(moreBtnTag),
    '★ mouseleave 走延时收起（不是立刻关，见下节宽限窗口）'
  );
  ok(
    /@focus|@keydown/.test(moreBtnTag),
    '★ 键盘可达：focus / keydown 也能展开（Tab 到按钮即出菜单，不需要鼠标）'
  );

  // 浮层组件本身：复用既有菜单结构与动画，不新造一套
  ok(existsSync(path.join(root, MENU)), '★ 新建 NavMoreMenu.vue（浮层列表组件）');
  const menuSrc = read(MENU);
  const menuTpl = strip(tpl(menuSrc));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 浮层不再各自持表：判据改为「项集由元数据派生 + trash 在元数据里登记」，
     比原先「源码里出现过 navTrash 字样」更强（原判据在项集写死时能过，在按布局渲染时则依赖字面量残留，属脆弱判据）。 */
  ok(
    /isNavPage\(id\)|navMetaOf\(id\)/.test(strip(scriptOf(menuSrc))) &&
      /trash:\s*\{[^}]*page:\s*'trash'/.test(read('src/store/modules/navMeta.js')),
    '★ 浮层里有回收站项（项集从元数据派生 + trash 已登记 page）'
  );
  ok(/<NavPopupMenu\b/.test(menuTpl), '★ NavMoreMenu 复用 NavPopupMenu 底座（外壳只此一份，不各写一套）');
  /* ★ Beta.388：本条原先写成 `/goto\('trash'\)/` 的字面量匹配。
   *   收藏夹改页面后，两项的行为已经统一成 goto(key)（onPick 里没有写死的 key），
   *   字面量 'trash' 自然消失 —— 但**语义没变**（回收站仍走 store 的 goto）。
   *   若继续按字面量断言，会把一次正当的收敛判成回归；若直接删掉，则「有人改成直调 api」
   *   也没人拦。故改为断言三件事：① 从 store 引入 goto；② onPick 里调用 goto；
   *   ③ 整个组件不出现 api/ipc 直调。 */
  const menuScript = strip(scriptOf(menuSrc));
  ok(/import\s*\{[^}]*\bgoto\b[^}]*\}\s*from\s*'\.\.\/store'/.test(menuScript), "★ NavMoreMenu 从 store 引入 goto（既有入口）");
  ok(/goto\(/.test(menuScript), '★ 选中项走 goto（不直调 api）');
  ok(!/from '\.\.\/api'|window\.api\.|ipcRenderer\.invoke/.test(menuScript), '★ 不直调 api / ipc（页面导航一律经 store）');
  /* ★ Beta.399：项集改为按 navPrefs 的 more 分组渲染（用户要求自定义导航可跨组移动），
   *   故「哪一项带 newTabPage」不再是两行写死的字面量，而是元数据表里的一条。
   *   原意是「两项都是页面，右键新标签可直达」，判据改为：元数据里两项都给了 page，
   *   且渲染时把 page 映射成 newTabPage —— 换渲染方式不会误报，漏掉映射则会红。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 三处「在 menuScript 里找 page」改为在 navMeta.js（权威源）里找 page，
     末端「page → newTabPage 的映射」仍锁在 NavMoreMenu 的脚本里（那是渲染责任，不能外移）。 */
  const metaSrc380 = read('src/store/modules/navMeta.js');
  ok(
    /favorites:\s*\{[^}]*page:\s*'favorites'/.test(metaSrc380),
    "★ 收藏夹在元数据里声明了页面名（右键新标签可直达）"
  );
  ok(/trash:\s*\{[^}]*page:\s*'trash'/.test(metaSrc380), "★ 回收站在元数据里声明了页面名");
  ok(
    /newTabPage:\s*meta\.page|newTabPage:\s*META\[id\]\.page/.test(menuScript),
    '★ 渲染时把元数据里的 page 映射为 newTabPage（否则右键无处可去）'
  );

  /* 外壳能力（Teleport / 动画 / 语义 / 定位）落在共用底座上 —— 断言跟着落到那里，
     而不是复述一遍 NavMoreMenu 的模板。这样外壳改坏时本条一样会红。 */
  ok(existsSync(path.join(root, POPUP_MENU)), '★ 新建 NavPopupMenu.vue（侧栏浮层菜单共用底座）');
  const popupSrc = read(POPUP_MENU);
  const popupTpl = strip(tpl(popupSrc));
  const popupScript = strip(scriptOf(popupSrc));
  ok(/<Teleport\s+to="body">/.test(popupTpl), '★ 浮层 Teleport 到 body（脱离侧栏 overflow，不被裁）');
  ok(/<Transition\s+name="ctx">/.test(popupTpl), '★ 复用既有 ctx 弹出/收回动画（不另起一套动效）');
  ok(/ctx-menu/.test(popupTpl) && /ctx-item/.test(popupTpl), '★ 复用 .ctx-menu/.ctx-item 全局样式（风格统一）');
  ok(/role="menu"/.test(popupTpl) && /role="menuitem"/.test(popupTpl), '★ 语义化：role=menu / menuitem');
  ok(
    /computeFixedPosition/.test(popupScript),
    '★ 定位复用 utils/positionPopup（与右键菜单/用户菜单同一算法）'
  );
  ok(
    /@mouseenter="\$emit\('panel-enter'\)"/.test(popupTpl) && /@mouseleave="\$emit\('panel-leave'\)"/.test(popupTpl),
    '★ 面板自身暴露 panel-enter / panel-leave（指针进入面板即撤销收起，穿过间隙不掉菜单）'
  );
}

/* ══════════ 3. 悬停浮层的行为契约（唯一实现，三处共用） ══════════ */
section('3. useHoverPopup：hover 开 / 宽限关 / 点外面关 / 触摸与键盘可用');

{
  ok(existsSync(path.join(root, HOVER)), '★ 新建 composables/useHoverPopup.js（三处共用的唯一实现）');
  const hSrc = read(HOVER);
  const hCode = strip(hSrc);

  ok(/export function useHoverPopup/.test(hCode), '★ 导出 useHoverPopup（供 NavMoreMenu / ShareMenu 复用，不各写一套计时器）');
  ok(
    /DELAY|GRACE|grace/i.test(hCode) && /\d{2,}/.test(hCode),
    '★ 有明确的收起宽限时长（常量，不是散落的魔法数字）'
  );
  /* 不锁具体 DOM 事件名（mouseenter / pointerenter 都算合格），
     锁的是「有一对准入/离开的成对回调」+「有设备闸门」。
     早前一版要求出现字面量 mouseenter，结果注释里解释为什么用 mouseenter 反而让它变绿 ——
     这类「注释自证」的断言没有约束力，故换成功能性判据。 */
  ok(/function onEnter\s*\(/.test(hCode), '★ 提供 hover 打开回调 onEnter');
  /* ★ Beta.392：scheduleClose 现在带一个「来源」入参（'trigger-leave' / 'panel-leave'），
     用来给 lastCloseReason 记来源 —— 判据从 `scheduleClose()` 收紧为「允许带实参」。
     锁的仍是同一件事：离开时走的是**延时收起**，而不是立刻 close()。
     写成 /scheduleClose\(\s*[^)]*\)/ 不会被注释骗绿（它要求真实存在一次调用）。 */
  ok(
    /function onLeave\s*\(/.test(hCode) && /scheduleClose\(\s*[^)]*\)/.test(hCode),
    '★ 提供 hover 关闭回调 onLeave（延时收起，不是立刻关）'
  );
  ok(
    /if \(!hasHover\(\)\) return;/.test(hCode),
    '★ 每个 hover 回调入口都有 hasHover() 闸门（粗指针设备上整套逻辑停用，不吃掉那次 tap）'
  );
  ok(/function scheduleClose/.test(hCode) || /function requestClose/.test(hCode), '★ 有关闭调度函数');
  ok(/function cancelClose/.test(hCode) || /function keepOpen/.test(hCode), '★ 有取消关闭的函数');
  ok(
    /setTimeout/.test(hCode) && /clearTimeout/.test(hCode),
    '★ 用 setTimeout/clearTimeout 实现宽限（进入面板即撤销关闭，指针穿过 4px 间隙不掉菜单）'
  );
  ok(
    /onBeforeUnmount/.test(hCode) && /clearTimeout/.test(hCode),
    '★ onBeforeUnmount 清掉计时器（组件卸载后不留下一个会改状态的定时器）'
  );
  /* 触摸兜底：没有 hover 的设备上，第一次 tap 会同时触发 mouseenter，
     若把 tap 也当成「已打开」，用户就永远点不开（第一下被 hover 吃掉）。
     故这里要求显式看过「粗指针 / 无 hover」这一层。 */
  ok(
    /matchMedia/.test(hCode) && /hover:\s*hover/.test(hCode.replace(/'/g, '')),
    '★ 用 matchMedia(hover: hover) 判设备能力（触摸设备不吃 hover 态）'
  );
}

/* ══════════ 4. 导出按钮：click 改 hover ══════════ */
section('4. ShareMenu：导出改 hover 弹出（键盘/触摸仍可开）');

{
  const shSrc = read(SHARE);
  const shTpl = strip(tpl(shSrc));
  const shScript = strip(scriptOf(shSrc));
  const triggerTag = (/<button\b[^>]*ref="triggerRef"[\s\S]*?>/.exec(shTpl) || [''])[0];

  ok(!!triggerTag, '找到导出触发器按钮');
  if (triggerTag) {
    ok(
      /@mouseenter="onEnter"/.test(triggerTag),
      '★ mouseenter 自动弹出（用户原话：导出按钮也改为 hover 弹出列表）'
    );
    ok(/@mouseleave="onLeave"/.test(triggerTag), '★ mouseleave 延时收起（不是立刻关）');
    ok(/@click="onTriggerClick"/.test(triggerTag), '★ 保留点击开合（触摸与不想用 hover 的用户仍能点开）');
  }
  ok(/useHoverPopup/.test(shScript), '★ 复用 useHoverPopup（与「更多」浮层同一套计时逻辑，不第二份实现）');
  ok(
    /onEnter,?\s*$/m.test(shScript) || /\bonEnter\b/.test(shScript) && /\bonLeave\b/.test(shScript),
    '★ 触发器模板引用的 onEnter / onLeave 由 composable 提供（同一份计时，不各写一套）'
  );

  // 面板悬停不掉：鼠标从触发器移进面板时也要 cancelClose
  ok(
    /@mouseenter="onPanelEnter"/.test(shTpl) || /@mouseenter="onEnter"/.test(shTpl),
    '★ 面板自身也挂 mouseenter（指针进入面板即撤销关闭，否则穿过间隙就掉）'
  );
  ok(
    /@mouseleave="onLeave"/.test(shTpl) || /@mouseleave="onPanelLeave"/.test(shTpl),
    '★ 面板自身也挂 mouseleave（离开面板才延时收起）'
  );

  // 反向：不得退回「只有 click」的旧行为（去掉 hover 绑定即为回潮）
  ok(
    /@mouseenter/.test(triggerTag) && /@mouseleave/.test(triggerTag),
    '★ 反向锁：触发器上 hover 绑定不得被删（删掉即退回「点一下才开」的旧行为）'
  );
}

/* ══════════ 5. 侧向展开：Beta.382 起改在按钮旁边 ══════════ */
section('5. 侧向展开（Beta.382 改规格：不再朝上）');

{
  /* 历史：Beta.380 这一节锁的是「朝上展开」，理由是按钮在侧栏底部、下方没有空间。
     Beta.381 把按钮上移到「局域共享」正下方；Beta.382 用户要求「展开在旁边，且加上动画」，
     于是改为侧向。规格本体（贴右缘 / 翻边 / 垂直夹紧 / 侧向动画）落在 beta382 契约，
     这里只留跨文件不变量，避免两份契约各说一套。 */
  ok(
    /placement="right"/.test(strip(tpl(read(MENU)))),
    '★ NavMoreMenu 显式 placement="right"（展开在按钮旁边）'
  );
  ok(
    /prefer:\s*props\.placement === 'right'\s*\?\s*'right'\s*:\s*'bottom'/.test(
      strip(scriptOf(read(POPUP_MENU)))
    ),
    '★ NavPopupMenu 把 placement 映射成 prefer（侧向/朝下同一套算法，不写第二份定位）'
  );

  // 默认方向回归：右键菜单 / 用户菜单 / 各类下拉全走同一函数，本场改动不得带歪
  const { computeFixedPosition } = await import(pathToFileURL(path.join(root, POS)).href);
  const a = { top: 200, bottom: 230, left: 10, width: 226 };
  const down = computeFixedPosition(a, { width: 200, height: 120, margin: 6 }, { vw: 1200, vh: 600 });
  ok(down.top === 236 && down.left === 10, `★ 默认仍朝下且左对齐（top=${down.top}, left=${down.left}）`);
}

/* ══════════ 5b. 主题：新浮层底座必须进三组（举一反三） ══════════ */
section('5b. 主题覆盖：线框实底 / 玻璃档 / 减少透明降级三组都含新浮层');

{
  /* 为什么单独锁这一节：项目里「浮层族」靠在 themes.css 里**逐个列选择器**维护，
     新增一个浮层底座却漏登记，症状是「某些主题下这个浮层是实底、别的主题下透明」——
     而且只有肉眼切主题才看得出来，静态门禁一律不会红。
     这里把当前的三组规则各查一遍，新增底座漏登记就直接报红。 */
  const themes = read('src/styles/themes.css');
  const wireGroup = (/html\[data-theme='wire'\] \.dd-popup,[\s\S]*?\n\}/.exec(themes) || [''])[0];
  ok(!!wireGroup, '找到 wire 浮层实底组');
  ok(/\.nav-pop/.test(wireGroup), '★ wire（线框）主题下 .nav-pop 走实底（不靠透光分层）');

  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · A 档组首行改为 .dd-popup（.sk-popup 已归面板档），锚点跟随
  const glassGroup = (/html\[data-glass='on'\] \.dd-popup,[\s\S]*?\{/.exec(themes) || [''])[0];
  ok(!!glassGroup, '找到玻璃档「浮层 A：弹出面板」组');
  ok(/\.nav-pop/.test(glassGroup), '★ 玻璃档浮层组含 .nav-pop（与 .ctx-menu 同档，背后是页面内容）');
  ok(
    (themes.match(/\.nav-pop/g) || []).length >= 3,
    '★ .nav-pop 在 themes.css 出现 ≥3 次（wire / 玻璃档 / 减少透明降级三组都在）'
  );
}

/* ══════════ 6. i18n：新增文案 12 语齐备 ══════════ */
section('6. i18n：本场新增 key 12 语齐备');

{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];
  // 「更多」复用既有 common.more（12 语早已齐备），本场零新增 —— 先锁这一点，
  // 防止有人另写一份 shell.navMore 造成同义双键。
  for (const l of LANGS) {
    const v = read(`src/i18n/parts/common.${l}.js`);
    ok(/^\s*more:\s*'/m.test(v), `common.${l} 有 more（复用既有键，「更多」不新增同义键）`);
    const sh = read(`src/i18n/parts/shell.${l}.js`);
    ok(!/^\s*navMore:/m.test(sh), `shell.${l} 无 navMore（不另造同义键）`);
  }
  // hover 展开的读屏提示：hover 用户不会被告知「还能按 Enter / 空格」，
  // 但对读屏与键盘用户必须说清，故单独一个 hint 键。
  const hintKey = 'menuHoverHint';
  for (const l of LANGS) {
    const sh = read(`src/i18n/parts/shell.${l}.js`);
    ok(new RegExp(`^\\s*${hintKey}:\\s*'`, 'm').test(sh), `shell.${l} 有 ${hintKey}（hover 浮层的键盘提示）`);
  }
}

/* ══════════ 7. 元断言：本契约已注册 ══════════ */
section('7. 本契约已注册进 npm test');

{
  ok(
    read('scripts/run-tests.mjs').includes('beta380-nav-toolbar-more-hover.test.mjs'),
    '★ 已注册进 scripts/run-tests.mjs（npm test 会执行它）'
  );
}

done();
