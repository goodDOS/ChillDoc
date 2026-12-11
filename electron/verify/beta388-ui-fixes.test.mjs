/**
 * Beta.388：八项用户反馈修复的契约。
 *
 * ① 收藏夹应当是页面而非浮窗
 * ② 森林/拿铁/碧水导航栏改回浅色
 * ③ 浮窗文字选色错误（白底浅字）
 * ④ 浏览记录浮窗标题栏的 blur 与皮肤浮窗一致
 * ⑤ 工具栏图标 x 轴与标签栏对齐
 * ⑥ 标签卡片已选/未选底色要区分
 * ⑦ 首页卡片加 hover 动画
 * ⑧ 标签栏要有 blur
 *
 * ★ ③ 的根因不是"选错了一个颜色"，而是**继承链错位**：Beta.379 在 .sidebar 上重绑了
 *   全局文字 token 让侧栏变深，而 .skin-mask / .plp-popup 都吃到这份重绑值，
 *   面板底却仍是 var(--surface) —— 白底 + 深色主题用的浅字 = 对比度不足。
 *   故本文件除了断言"现在是对的"，还断言**那条防线在**（浮层复位 + 页面级快照），
 *   且快照必须排在所有主题块之后（放前面会抓到旧值，实测会退化）。
 * ★ ⑧ 的坑：.tabbar 一旦自己持 backdrop-filter 就成为 Backdrop Root，
 *   它的后代 .tabbar-pop（溢出列表 / 右键菜单）会被压进已模糊的画布。
 *   故断言必须是 "::before 垫层 + .tabbar 自身背景 transparent + 不持滤镜"，
 *   而不是"有 blur 就算过"。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
const { ok, section, done } = createHarness();

/* 剥离注释再断言。
 * ★ 本文件大量断言「不要再出现某个写法」，而那些写法的解释恰恰就写在注释里
 *   （例如「不复位成自引用 `--text: var(--text)`，因为它无效」）。
 *   不剥注释的话，断言会被自己的说明文字打成红灯 —— 上一次就踩过这个坑，
 *   当时是把注释改写了绕过去的；诚实的做法是断言前先剥注释，
 *   而不是为了迁就测试去削弱说明。 */
function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '') /* HTML 注释：.vue 的 <template> 里用它，初版漏了，导致「已删除」的说明文字被当成残留代码 */
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*(\/\/|\*)[^\n]*$/gm, '');
}

const themes = read('src/styles/themes.css');
const themesCode = stripComments(themes);
const tabsCss = read('src/styles/tabs.css');
const tabsCode = stripComments(tabsCss);
const navToolbar = read('src/components/NavToolbar.vue');
const navToolbarCode = stripComments(navToolbar);
const tabBar = read('src/components/TabBar.vue');
const plp = read('src/components/PostListPopup.vue');
const navMore = read('src/components/NavMoreMenu.vue');
const navMoreCode = stripComments(navMore);
const appVue = read('src/App.vue');
const navJs = read('src/store/modules/nav.js');
const statCards = read('src/components/home/StatCards.vue');
const statCardsCode = stripComments(statCards);
const themeSection = read('src/components/settings/ThemeSection.vue');

/* 取一条 CSS 规则体：selector 之后（允许任意空白/换行）紧跟 `{`，取配对 `}` 之间的内容。
 * ★ 选择器常写成多行（`.skin-mask,\n.dd-popup,\n… {`），所以把 selector 的每个逗号
 *   之间也放宽成 `\s*`，整体再允许换行 —— 不能把换行写死进锚点。
 * ★ 必须要求**紧跟 `{`**：`.tab` 是 `.tabbar` 的前缀，只做 indexOf 会命中错的那条。 */
function rule(src, selector) {
  const parts = selector
    .split(',')
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(parts.join('\\s*,\\s*') + '\\s*\\{');
  const m = re.exec(src);
  if (!m) return '';
  let depth = 0;
  for (let j = m.index + m[0].length - 1; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(m.index + m[0].length, j);
    }
  }
  return '';
}

/* ───────────────────────── ① 收藏夹是页面 ───────────────────────── */
section('① 收藏夹改为独立页面（不再是浮窗）');
ok(exists('src/pages/FavoritesPage.vue'), 'FavoritesPage.vue 存在');
const favPage = exists('src/pages/FavoritesPage.vue') ? read('src/pages/FavoritesPage.vue') : '';
ok(/usePageSize/.test(favPage), '收藏页分页复用 usePageSize（不另写一套）');
ok(/from '\.\.\/components\/Pager\.vue'/.test(favPage), '收藏页用共享 Pager 组件');
const pagerTag = (/<Pager[\s\S]{0,200}?\/>/.exec(favPage) || [''])[0];
ok(/:pages=/.test(pagerTag) && /@navigate=/.test(pagerTag), 'Pager 用 pages + navigate（真实接口，不是编的 props）');
ok(!/:page-size|:total=/.test(favPage), 'Pager 不传并不存在的 page-size / total');
ok(/PAGE_LABELS/.test(navJs) && /favorites:\s*'shell\.favTitle'/.test(navJs), 'nav.js 登记 favorites 页标题（页面注册单一来源）');
ok(/FavoritesPage/.test(appVue) && /page === 'favorites'/.test(appVue), 'App.vue 主区渲染 FavoritesPage');
ok(/page === 'favorites'[\s\S]{0,400}?TrashPage|TrashPage[\s\S]{0,400}?page === 'favorites'/.test(appVue), 'FavoritesPage 与 TrashPage 同为平级页面分支');
/* 收藏夹必须从浮窗里彻底退场，否则两套互不相通的批量选中态会让用户困惑 */
ok(!/mode === 'favorites'|'favorites' === mode/.test(plp), 'PostListPopup 不再有 favorites 分支');
/* ★ Beta.399：项集改为按 navPrefs 的 more 分组动态渲染，
 *   `newTabPage: 'favorites'` 这个字面量搬到了元数据表（page: 'favorites' + 渲染时映射）。
 *   原意是「收藏夹在更多菜单里是页面，不是浮窗」—— 判据跟着改到新结构上，
 *   而不是继续找已经不存在的字面量拼写。 */
/* 元数据收进 navMeta 单一来源，判据不变（收藏夹必须带页面名），只是改为在权威源里找 —— 在 NavMoreMenu 里找会假红 */
ok(
  /page:\s*'favorites'/.test(read('src/store/modules/navMeta.js')) ||
    /page:\s*'favorites'/.test(navMore) ||
    /newTabPage:\s*'favorites'/.test(navMore),
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 收藏夹 page 判据改指 navMeta 权威源（原在 NavMoreMenu 里找）
  '更多菜单里收藏夹改为跳页（goto / newTabPage 由页面名映射而来）'
);
ok(!/PostListPopup/.test(navMoreCode), '更多菜单不再挂 PostListPopup（模板与 import 均已清除）');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 图标定义在元数据（权威源），渲染处按 meta.icon 取 */
ok(
  /'star'/.test(navMore) || /favorites:\s*\{[^}]*icon:\s*'star'/.test(read('src/store/modules/navMeta.js')),
  '收藏夹菜单项有图标'
);

/* ─────────────────── ② 三主题侧栏改回浅色 ─────────────────── */
section('② 森林 / 拿铁 / 碧水导航栏改回浅色');
for (const [name, bg] of [['forest', '#f2f7ec'], ['latte', '#faf5ee'], ['aqua', '#eff9f7']]) {
  const body = rule(themesCode, `[data-theme='${name}']`);
  ok(body.length > 0, `${name} 主题块存在`);
  ok(new RegExp(`--sidebar-bg:\\s*${bg}`).test(body), `${name} 的 --sidebar-bg 为浅色 ${bg}`);
  ok(!/--side-text/.test(body), `${name} 块内不再有 --side-text* 重绑（深色侧栏残留）`);
  ok(!/--side-border|--side-hover|--side-active/.test(body), `${name} 块内不再有 --side-* 一整套重绑`);
}
ok(!/\[data-theme='forest'\] \.sidebar,\s*[\r\n]+\s*\[data-theme='latte'\] \.sidebar/.test(themes), '三主题联合的 .sidebar 整体重绑规则已删除');
ok(!/--side-accent/.test(themesCode), '全文件不再有 --side-accent 残留');

/* ─────────────────── ③ 浮窗文字选色（对比度防线） ─────────────────── */
section('③ 浮窗文字选色：复位 + 页面级快照');
/* 快照必须定义在：所有主题块之后。放中间会抓到更早主题的值（实测会退化）。 */
const snapIdx = themes.indexOf('--pg-text:');
ok(snapIdx > 0, '定义了页面级快照 --pg-text');
const lastThemeIdx = Math.max(
  themes.lastIndexOf("[data-theme='forest'] {"),
  themes.lastIndexOf("[data-theme='latte'] {"),
  themes.lastIndexOf("[data-theme='aqua'] {"),
  themes.lastIndexOf("[data-theme='halflife'] {"),
  themes.lastIndexOf("[data-theme='dusk'] {")
);
ok(snapIdx > lastThemeIdx, '快照声明排在所有主题块之后（否则取到旧值）');
/* ★ 必须使用独立变量名。写 `--text: var(--text)` 在 Chromium 里是无效值，
 *   color 会退回初始黑色 —— 比不修更糟。这条断言就是拦这个。 */
ok(!/--text:\s*var\(--text\)/.test(themesCode), '不写自引用 --text: var(--text)（Chromium 视为无效值 → 退回黑色）');
ok(!/--text-2:\s*var\(--text-2\)/.test(themesCode), '不写自引用 --text-2: var(--text-2)');
/* 浮窗层复位：所有可能挂在侧栏里的浮层都要登记 */
const RESET_SEL = '.skin-mask, .dd-popup, .ctx-menu, .nav-pop, .cp-popup, .dp-popup, .plp-popup, .tabbar-pop';
const resetBody = rule(themesCode, RESET_SEL);
ok(resetBody.length > 0, '浮窗层 token 复位规则存在');
ok(/--text:\s*var\(--pg-text\)/.test(resetBody), '浮层 --text 指回快照');
ok(/--text-2:\s*var\(--pg-text-2\)/.test(resetBody), '浮层 --text-2 指回快照');
ok(/--border:\s*var\(--pg-border\)/.test(resetBody), '浮层 --border 指回快照');
/* ★ 注意：resetBody 是规则**体**（不含选择器），所以「覆盖哪些选择器」要回到原文查。
 *   初版在这里写成 resetBody.includes(sel)，必然全红 —— 断言对象选错了。 */
const resetHead = new RegExp(
  RESET_SEL.split(',').map(x => x.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*,\\s*') + '\\s*\\{'
);
ok(resetHead.test(themesCode), '复位段的选择器清单完整（8 个浮层族都在同一处）');
for (const sel of ['.skin-mask', '.plp-popup', '.dd-popup', '.ctx-menu', '.nav-pop', '.cp-popup', '.dp-popup', '.tabbar-pop']) {
  ok(RESET_SEL.includes(sel), `复位覆盖 ${sel}`);
}

/* ──────────── ④ 浏览记录标题栏 blur 与皮肤浮层一致 ──────────── */
section('④ 浏览记录浮窗标题栏 blur 对齐皮肤浮层');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 两个面板档标题栏合并成一组；取规则体改为「含该类名的规则组」（rule 的紧跟花括号形态已不适用） */
function headGlassOf(cls) {
  const re = new RegExp(`([^{}]*\\.${cls}\\b[^{}]*)\\{([^{}]*)\\}`);
  const m = re.exec(themesCode);
  return m ? m[2] : '';
}
const skHeadGlass = headGlassOf('sk-head');
const plpHeadGlass = headGlassOf('plp-head');
ok(skHeadGlass.length > 0, '皮肤标题栏玻璃规则存在');
ok(plpHeadGlass.length > 0, '浏览记录标题栏玻璃规则存在');
/* 同一档：模糊必须都是 --glass-blur，填充必须同式样（用户要的就是"一致"） */
const blurOf = s => ((/backdrop-filter:\s*([^;]+);/.exec(s) || [])[1] || '').trim();
ok(blurOf(skHeadGlass) === blurOf(plpHeadGlass), `两者模糊同值（${blurOf(skHeadGlass)}）`);
ok(blurOf(plpHeadGlass) === 'var(--glass-blur)', '浏览记录标题栏用"更强一档"的 --glass-blur，不是浮层本体的 blur-float');
const bgOf = s => ((/background:\s*([^;]+);/.exec(s) || [])[1] || '').trim();
ok(bgOf(skHeadGlass) === bgOf(plpHeadGlass), '两者填充同式样');
/* 结构前提：标题栏要吸顶 + 有非玻璃兜底底色，否则"一致"只存在于玻璃模式 */
const plpHeadRule = rule(plp, '.plp-head');
ok(/position:\s*sticky/.test(plpHeadRule), '.plp-head 吸顶（长列表滚动时标题在手边）');
ok(/background:\s*var\(--surface\)/.test(plpHeadRule), '.plp-head 有非玻璃模式的实底');
ok(/z-index:\s*2/.test(plpHeadRule), '.plp-head 吸顶层级与 .sk-head 同档');
/* 浮层本体必须把滤镜交给 ::before（否则标题栏的 blur 会被 Backdrop Root 吃掉） */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 垫层与 .share-popup 并列成同一档，判据容纳并列选择器
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 垫层改为与 .sk-popup 同组（面板档），判据同步
ok(/html\[data-glass='on'\] \.sk-popup::before,\nhtml\[data-glass='on'\] \.plp-popup::before\s*\{/.test(themes),
  '.plp-popup 用 ::before 垫层承载模糊（与 .sk-popup 同组同档）');

/* ───────────── ⑤ 工具栏那一排与菜单项等宽 ───────────── */
/* ★ Beta.395 需求变更（如实记录，勿当成回归）★
 *   Beta.388/389 这条守的是「首图标左缘 = 标签栏 padding-left 24px」。
 *   用户本轮改为要求「工具栏图标（选中状态）排列要与下面菜单选中状态等宽」：
 *   .nav-item 是 100% 铺满侧栏内容区，而工具栏有左右 7px，按钮组窄了 14px。
 *   两者在「等分按钮 + 图标居中」前提下数学上不可兼得（首图标 24 需按钮宽 43px，
 *   6 个 258px > 内容区 207px），以用户最新诉求为准：左右归零、等宽优先。
 *   断言随之从「四边 7px」改为「上 7 / 左右 0 / 下 7」，等宽细节由 beta395 深锁。 */
section('⑤ 工具栏按钮组与菜单项等宽');
const tbBtn = rule(navToolbarCode, '.tb-btn');
ok(/justify-content:\s*center/.test(tbBtn), '图标在按钮内居中（用户主诉「歪」的解法：等分按钮里居中）');
ok(/min-width:\s*0/.test(tbBtn), '显式 min-width:0（否则被 base.css 编辑器工具栏那套 .tb-btn{min-width:30px} 卡住，6 个按钮列不满容器、右侧空一截）');
ok(!/justify-content:\s*flex-start/.test(tbBtn), '不再用 Beta.388 的「贴左」方案（那会让图标偏在 hover 色块一侧）');

const navTb = rule(navToolbarCode, '.nav-toolbar');
ok(/padding:\s*7px\s+0px\s+7px/.test(navTb), '工具栏 padding 为「上 7 / 左右 0 / 下 7」（Beta.395：左右归零才能与菜单项等宽）');

const tabbarRule = rule(tabsCode, '.tabbar');
ok(/padding:\s*0 24px/.test(tabbarRule), '标签栏 padding-left 仍是 24px（标签栏自身的基线，不受工具栏改动影响）');
/* 侧栏与工具栏的内距必须还在原值，否则等式另一端被悄悄改掉 */
const sidebarCss = read('src/styles/base.css');
ok(/\.sidebar\s*\{[\s\S]*?padding:\s*10px 10px 12px/.test(sidebarCss), '侧栏 padding 仍为 10px（等式左端）');

/* 数值自检（Beta.395）：工具栏按钮组宽必须等于菜单项宽。
 *   侧栏 236(border-box) − padding 20 − 滚动条 9 = 207（内容宽 = .nav-item 宽）
 *   按钮组 = 207 − 左右 0 × 2 = 207
 *   按钮宽 = (207 − 5×4) / 6 = 31.17，首图标左缘 = 10 + 0 + (31.17 − 15)/2 = 18.08
 *   （Beta.389 的 24px 基线已让位：等分按钮下要 43px 宽才够，6 个放不下。） */
{
  const SIDEBAR_W = 236;
  const SB_PAD = 10;
  const SCROLLBAR = 9;
  const GAP = 4;
  const ICON = 15;
  const N = 6;
  const pad3 = navTb.match(/padding:\s*([\d.]+)px\s+([\d.]+)px\s+([\d.]+)px/);
  const TB_PAD_X = pad3 ? parseFloat(pad3[2]) : parseFloat((navTb.match(/padding:\s*([\d.]+)px/) || [])[1] || '0');
  const inner = SIDEBAR_W - SB_PAD * 2 - SCROLLBAR;
  const groupW = inner - TB_PAD_X * 2;
  const btnW = (groupW - GAP * (N - 1)) / N;
  const iconLeft = SB_PAD + TB_PAD_X + (btnW - ICON) / 2;
  ok(Math.abs(groupW - inner) < 0.01, `工具栏按钮组 ${groupW}px == 菜单项 ${inner}px（左右边缘重合）`);
  ok(btnW > 0, `按当前 padding 算出的按钮宽为正（${btnW.toFixed(2)}px，否则 6 个按钮放不下）`);
  ok(Math.abs(iconLeft - 18.08) < 0.01, `首图标左缘 ${iconLeft.toFixed(2)}px（居中于 31.17px 按钮内，落在菜单项图标 20px 附近）`);
}

/* ──────────── ⑥ 标签卡已选/未选底色区分 ──────────── */
section('⑥ 标签卡已选 / 未选底色区分');
const tabActive = rule(tabsCode, '.tab.active');
ok(/background:\s*var\(--surface\)/.test(tabActive), '已选卡用 --surface（最实的一档，与内容区同色）');
ok(/box-shadow:\s*var\(--shadow\)/.test(tabActive), '已选卡补阴影；用真实存在的 --shadow（不是不存在的 --shadow-sm）');
ok(!/--shadow-sm/.test(tabsCode), '不引用不存在的 --shadow-sm');
const tabHover = rule(tabsCode, '.tab:hover');
ok(/accent-weak/.test(tabHover), 'hover 用 accent-weak');
/* 已选底不能也用 accent-weak，否则 hover 与选中撞车、会误读成"切过去了" */
ok(!/accent-weak/.test(tabActive), '已选底不与 hover 同色（避免误读）');
/* ★ 区分不能只靠底色：实测「已选 #fff vs 栏底」在 wire 是 1.00:1（栏底也是纯白），
 *   其余浅色主题 1.05~1.14:1。故必须有 1px 边框这条不依赖色差的线索。
 *   ★ Beta.389 更新：边框色由 --border 改为 --accent —— 未选卡自本轮起也有 --border 边框，
 *     若选中卡仍用 --border，wire（bg/surface/border 全是白系）就完全分不出。 */
ok(/border-color:\s*var\(--accent\)/.test(tabActive), '已选卡边框用 --accent（与未选卡的 --border 拉开，wire 下也能区分）');
const tabBase = rule(tabsCode, '.tab');
ok(/border:\s*1px solid transparent/.test(tabBase), '.tab 基态预留 1px 透明 border（选中时零位移，不抖）');
ok(/border-color var\(--ax-dur-fast\)/.test(tabBase), 'border-color 在过渡列表里（切换不硬跳）');

/* ── Beta.389：标签栏与未选卡的底色层次 ──
 * 用户原话「标签卡片未选的怎么与背景融为了一体」「标签栏也没有blur」。
 * 根因是 Beta.388 选的 --surface-2 在多个主题与侧栏几乎同色：
 *   forest Δ=4 / aqua Δ=2 / light Δ=7 / wire Δ=0（九套主题逐色核对，见 tabs.css 注释）。
 * 现改为：栏底 --bg、未选卡 color-mix(surface 70%, bg) + --border 边框、已选 --surface + --accent 边框。
 * 三层关系 bg(栏) < 混合底(未选) < surface(已选) 用 color-mix 算出，主题自适配。 */
ok(/background:\s*var\(--bg\)/.test(tabbarRule), '标签栏底色用 --bg（不用 --surface-2：它在多主题与侧栏近乎同色）');
ok(!/background:\s*var\(--surface-2\)/.test(tabbarRule), '标签栏不再用 --surface-2（forest/aqua/light/wire 与侧栏撞色）');
ok(!/background:\s*transparent/.test(tabbarRule), '标签栏不再全透明');
ok(/color-mix\(in srgb, var\(--surface\) 70%, var\(--bg\)\)/.test(tabBase), '未选卡有实底（surface 70% 与 bg 混合），不再 transparent 融进背景');
ok(/border-color:\s*var\(--border\)/.test(tabBase), '未选卡有 --border 边框（wire 的 bg 与 surface 同为纯白，只靠底色无法区分）');
/* wire 主题：bg/surface/surface-2 全白、--border 与 --accent 同为 #111，
 *   tabs.css 那套「混合底 + 边框色差」在它那里三处全部退化，必须有专用规则。 */
ok(
  /\[data-theme='wire'\] \.tabbar \.tab\.active/.test(themesCode),
  'wire 主题对激活标签有专用规则（该主题底色与边框色全部同值，通用方案无法区分）'
);
/* ★ CloseBook.402：用户拍板「毛玻璃模式下不修改按钮配色，所有按钮都不改」，
 *   .tab 已从材质层整类摘出（与 .input 同款处理），这条旧的「玻璃档半透明覆盖」
 *   断言与新要求冲突，按新行为改写成**保留原意图**（已选/未选必须可区分），
 *   但判定对象改到 tabs.css 自身：
 *     · 未选 .tab = color-mix(surface 70%, bg) 实底 + --border 边框；
 *     · 已选 .tab.active = --surface 实底 + --accent 边框；
 *   玻璃档与降级档都不再给 .tab 改色，所以「两种模式逐像素一致」自动成立。 */
ok(
  /html\[data-glass='on'\] \.tabbar \.tab \{[^}]*backdrop-filter:\s*none/.test(themesCode),
  '★ 玻璃档 .tab 并入「取消玻璃」组（只清模糊、不改配色）'
);
ok(
  !/html\[data-glass='on'\] \.tabbar \.tab:not\(\.active\)/.test(stripComments(themesCode)),
  '★ 反向：材质层不再给未选标签刷半透明覆盖（按钮不参与材质层）'
);
const tabsSrc402 = read('src/styles/tabs.css');
ok(
  /\.tab\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--surface\) 70%, var\(--bg\)\)/.test(stripComments(tabsSrc402)),
  '（依据）未选标签的实底与边框由 tabs.css 自己定义（区分不依赖玻璃档补丁）'
);
/* ★ 本轮实测发现的关键回归（举一反三抓到的第二处）：
 *   themes.css 里有两组会把 .tab 一起刷成同色的玻璃规则 ——
 *     ① 「页签/分段器/提示条做玻璃」主组：html[data-glass='on'] .tab { background: --glass-fill-2 }
 *     ② prefers-reduced-transparency 降级组：html[data-glass='on'] .tab { background: --surface-2 }
 *   两者特指度都是 0-2-1，都压过 .tab.active（0-2-0），结果是已选与未选**颜色完全相同**
 *   ——「用户说看不出区别」的根因就在这里，而且只在玻璃档 / 降级档才暴露。
 *   ★ 断言必须扫全文件：初版只查主组，改完主组测试就绿了，降级组里的同款漏网
 *     （这正是举一反三要防的那种"修一处漏一处"）。 */
ok(!/html\[data-glass='on'\] \.tab\b/.test(themesCode), '.tab 不出现在任何 glass 规则里（主组与降级组都必须摘出，否则 0-2-1 压过 .tab.active）');
ok(!/html\[data-glass='on'\] \.tab\s*\{/.test(themesCode), '没有单独的 html[data-glass=on] .tab 规则（带 backdrop-filter 会让每个标签成为 Backdrop Root）');
ok((themesCode.match(/html\[data-glass='on'\] \.tab\b/g) || []).length === 0, '.tab 玻璃规则计数为 0（主组 + 降级组两处均已清理）');

/* ──────────── ⑦ 首页卡片 hover 动画 ──────────── */
section('⑦ 首页卡片 hover 动画');
/* ★ .panel 在本文件出现了两条规则（第一条只给外观，第二条补 cursor 与过渡）。
 *   rule() 只取第一条 —— 初版据此断言「过渡包含 transform」必然失败。
 *   取该选择器的**全部**规则体拼接后再断言，才符合「这个类的样式」这一语义。 */
function allRules(src, selector) {
  const parts = selector
    .split(',')
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp('(?:^|\\})\\s*' + parts.join('\\s*,\\s*') + '\\s*\\{', 'g');
  let out = '';
  let m;
  while ((m = re.exec(src))) {
    let depth = 0;
    const startBrace = src.indexOf('{', m.index);
    for (let j = startBrace; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') {
        depth--;
        if (depth === 0) {
          out += src.slice(startBrace + 1, j) + '\n';
          re.lastIndex = j;
          break;
        }
      }
    }
  }
  return out;
}
const panelBase = allRules(statCardsCode, '.panel');
ok(/transform/.test(panelBase), '面板过渡包含 transform');
const panelHover = rule(statCardsCode, '.panel:hover');
ok(/transform:\s*translateY\(-1px\)/.test(panelHover), 'hover 有 -1px 位移（不再是纯变色）');
ok(!/scale\(/.test(panelHover), '不用 scale（文字会重采样发虚）');
/* 与收藏页同一语言：同 -1px，不是又发明一种动效。
 * ★ Beta.390 起收藏页改为文档卡片（PostCard + .lift），位移由共享类承担，
 *   本页不再自带一份 —— 断言随之改为「不另写位移」，比匹配字面量更能防第三套参数。 */
ok(!/translateY\(/.test(favPage) && /<PostCard/.test(favPage), '收藏页 hover 交给共享 .lift / PostCard（不另写位移）');
ok(/prefers-reduced-motion:\s*reduce/.test(statCards), 'prefers-reduced-motion 下位移归零');
ok(/\.panel:hover\s*\{\s*transform:\s*none/.test(statCards.replace(/\s+/g, ' ')), '减弱动效时明确取消位移');

/* ──────────── ⑧ 标签栏有 blur（不成为 Backdrop Root） ──────────── */
section('⑧ 标签栏 blur（走 ::before 垫层，不吃后代浮层）');
const tabbarGlass = rule(themes, "html[data-glass='on'] .tabbar");
const tabbarBefore = rule(themes, "html[data-glass='on'] .tabbar::before");
ok(tabbarBefore.length > 0, '标签栏玻璃用 ::before 垫层');
ok(/backdrop-filter:\s*var\(--glass-blur\)/.test(tabbarBefore), '垫层承载 --glass-blur');
ok(/--glass-fill-shell/.test(tabbarBefore), '填充与标题栏同档（--glass-fill-shell）');
ok(/background:\s*transparent/.test(tabbarGlass), '玻璃档下 .tabbar 自身背景透出垫层');
/* ★ 这条是全轮最关键的一条：.tabbar 自己绝不能持 backdrop-filter */
ok(!/backdrop-filter/.test(tabbarGlass), '.tabbar 自身不持 backdrop-filter（否则成 Backdrop Root，后代浮层被吃掉）');
ok(/isolation:\s*isolate/.test(tabbarRule), '.tabbar 显式开层叠上下文（::before 的 z-index:-1 才留在栏内）');
/* CloseBook.403 改写：原断言「.tabbar-pop 无 Teleport、是 .tabbar 后代」曾是本轮
 * 「.tabbar 不持 backdrop-filter」论证的前提。但 Beta.403 已把浮层 Teleport 到 body
 * （解决右键菜单被全局浮层穿插的层级问题），前提随之改变。断言跟着新事实走：
 *   · .tabbar 自身不持 backdrop-filter 仍保留（垫层方案与 ::before z-index:-1 仍需要）；
 *   · tabbar-pop 现在已 Teleport 出栏，不再受栏内 Backdrop Root / isolation 影响。 */
ok(/tabbar-pop/.test(tabBar) && /Teleport\s+to="body"/.test(tabBar), '.tabbar-pop 已 Teleport 到 body（Beta.403 改写自「无 Teleport」）');
ok(/z-index:\s*-1/.test(tabbarBefore), '垫层 z-index:-1（压在内容之下、垫在栏上）');
ok(/pointer-events:\s*none/.test(tabbarBefore), '垫层不吃指针事件');

/* ──────────── 皮肤卡选中底色（③同类问题，举一反三） ──────────── */
section('⑨ 皮肤卡选中 / 未选底色区分（同类排查）');
const cardBase = rule(stripComments(themeSection), '.theme-card');
const cardOn = rule(stripComments(themeSection), '.theme-card.on');
ok(/background:\s*var\(--surface-2\)/.test(cardBase), '未选卡有 --surface-2 底（不再透出面板底）');
ok(/background:\s*var\(--accent-weak\)/.test(cardOn), '选中卡用 accent-weak（与全站"选中"同一语义）');
ok(/border-color:\s*var\(--accent\)/.test(cardOn), '选中仍有边框色差');
ok(/border-width:\s*2\.5px/.test(cardOn), '选中仍有边框加粗（wire 主题下唯一不依赖色相的线索）');

/* ──────────── 注释不得被扫描器当成"活 token" ──────────── */
section('⑩ 注释不制造假 token');
ok(!/var\(--x\)/.test(themes), '注释里不写 var(--x)（会被死 token 检查当真实引用）');

done();
