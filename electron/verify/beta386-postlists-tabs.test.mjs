/**
 * Beta.386：浏览记录 / 收藏夹 / 标签下滑列表 / 拖动排序。
 *
 * 这一版有四样东西容易「看着能用、其实会丢数据或点不到」，故逐条锁：
 *
 *  ① 浏览记录只记文档页 —— 记了别的页，列表里全是无法回跳的死条目。
 *     记录点必须在 tabs.js 而**不是** PostView：只有 tabs 知道「什么时候真的到了
 *     某篇文档」（切回保活标签不重跑 init、导航走 applyTabEntry，两条路径）。
 *  ② 落盘必须能 flush —— 400ms 节流下「打开文档后立刻登出」会丢最后一条，
 *     故 logout 必须先 flushPostLists() 再 await A.logout()。
 *  ③ reactive 代理过不了结构化克隆 —— 送 IPC 前必须 map 成普通对象，
 *     否则抛错被 catch 静默吞掉，表现为「当时有、重启没了」。
 *  ④ settings 有白名单 —— key 不登记就是「写入被拒、静默」。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const postList = read('src/store/modules/postList.js');
const tabs = read('src/store/modules/tabs.js');
const auth = read('src/store/modules/auth.js');
const boot = read('src/store/modules/boot.js');
const settingsDb = read('electron/db/settings.js');
const storeJs = read('src/store.js');
const popup = read('src/components/PostListPopup.vue');
const toolbar = read('src/components/NavToolbar.vue');
const moreMenu = read('src/components/NavMoreMenu.vue');
const postView = read('src/pages/PostView.vue');
const tabBar = read('src/components/TabBar.vue');
const tabsCss = read('src/styles/tabs.css');
const themes = read('src/styles/themes.css');
const ctxMenu = read('src/composables/useContextMenu.js');

/** 取一个函数的函数体（花括号配对）。断言必须限定在函数内，否则「同名调用」会跨函数误命中。 */
function braceBlock(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  const start = src.indexOf('{', i + header.length);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  return '';
}

/* ────────────────────────────────────────────────────────────────── */
section('1. 浏览记录只记文档页，且记录点在 tabs.js');

ok(/export function recordVisit\s*\(/.test(postList), 'recordVisit 是记录访问的唯一入口');
ok(
  /if \(!Number\.isInteger\(pid\) \|\| pid <= 0\) return;/.test(postList),
  'recordVisit 拒绝非正整数 id（避免记成 NaN / -1 的死条目）'
);

const noteVisit = braceBlock(tabs, 'function noteVisit(');
ok(noteVisit.length > 0, 'tabs.js 有 noteVisit（记录点放在 tabs，不在 PostView）');
ok(/tab\.page !== 'post'/.test(noteVisit), 'noteVisit 只认 page === post（分区页/首页/搜索页不记）');
/* 锁行为不锁写法：id 取自 params.id，且为 null 时提前返回（post:new 没有 id，不该记） */
ok(
  /const id = tab\.params && tab\.params\.id;/.test(noteVisit) && /if \(id == null\) return;/.test(noteVisit),
  'noteVisit 要求 params.id 存在（post:new 没有 id，不该记）'
);
ok(
  /recordVisit\(id,\s*withTitle \? tab\.title : ''\)/.test(noteVisit),
  '无标题时刻意传空串（导航瞬间 tab.title 还是上一篇的，真相由 syncPostTitle 回填）'
);
// 两条路径都必须调 noteVisit：切回保活标签（不下发导航）+ 新导航
ok(/noteVisit\(tab, true\)/.test(tabs), 'activateTab（切回保活标签）记一次');
ok(/noteVisit\(tab, false\)/.test(tabs), 'applyTabEntry（导航落位）记一次');
ok(
  !/recordVisit\(/.test(read('src/pages/PostView.vue')),
  'PostView 不直接 recordVisit（放这里会漏掉「切回标签不重跑 init」的场景）'
);

/* ────────────────────────────────────────────────────────────────── */
section('2. 去重语义与上限：与浏览器一致，不叠第二条');

const recordBody = braceBlock(postList, 'export function recordVisit(');
ok(
  /const i = list\.findIndex\(x => x\.id === pid\);/.test(recordBody) &&
    /list\.splice\(i, 1\)\[0\]/.test(recordBody) &&
    /list\.unshift\(hit\)/.test(recordBody),
  '已存在 → 摘出来再 unshift 到最前（不是原地不动，也不是插一条新的）'
);
ok(/hit\.at = Date\.now\(\)/.test(recordBody), '重复访问刷新时间戳');
ok(
  /if \(name\) hit\.title = name;/.test(recordBody),
  '空标题不覆盖已有标题（否则导航瞬间一次空串就把标题洗掉）'
);
ok(
  /if \(list\.length > HISTORY_LIMIT\) list\.length = HISTORY_LIMIT;/.test(recordBody),
  '超上限裁剪而非拒绝写入'
);
ok(
  /export const HISTORY_LIMIT = 50;/.test(postList) && /export const FAVORITES_LIMIT = 300;/.test(postList),
  '两个上限来自同一文件的常量（不散落硬编码）'
);

/* ────────────────────────────────────────────────────────────────── */
section('3. 持久化：节流 + 可 flush + 普通对象 + 白名单');

ok(/const FLUSH_DELAY = 400;/.test(postList), '落盘有 400ms 合并窗口（不是每次翻页一次 IPC）');
ok(/export function flushPostLists\(\)/.test(postList), 'flushPostLists 是立即落盘的唯一入口');
ok(
  /const plain = list\.map\(x => \(\{ id: x\.id, title: x\.title, at: x\.at \}\)\);/.test(postList),
  '★ 送 IPC 前 map 成普通对象（reactive 代理过不了结构化克隆，且报错会被 catch 吞掉）'
);
ok(
  /store\.settings\[key\] = plain;/.test(postList),
  '同时同步回 store.settings（同会话内换库再换回时读到的是新值）'
);
ok(
  /if \(!store\.user\) return;/.test(postList),
  '未登录不落盘（换账户时不能把记录写进别人库里）'
);

// logout 必须先 flush 再关库
const logoutBody = braceBlock(auth, 'export async function logout(');
const iFlush = logoutBody.indexOf('flushPostLists()');
const iAwaitLogout = logoutBody.indexOf('await A.logout()');
ok(iFlush >= 0, 'logout() 内调用 flushPostLists()');
ok(iFlush >= 0 && iAwaitLogout >= 0 && iFlush < iAwaitLogout, '★ flush 在 await A.logout() 之前（否则最后 0.4 秒的记录随库关闭丢失）');

// 白名单
/* 必须取 SETTING_KEYS 数组**本体**再逐个精确比对：直接对整文件搜 /'favorites'/
   会被 LIST_SETTING_KEYS 那一处（第 83 行）命中 —— 白名单被改坏也照样绿。 */
const keyListBody = (() => {
  const i = settingsDb.indexOf('const SETTING_KEYS = [');
  if (i < 0) return '';
  const s0 = settingsDb.indexOf('[', i);
  const e0 = settingsDb.indexOf(']', s0);
  return s0 >= 0 && e0 > s0 ? settingsDb.slice(s0, e0 + 1) : '';
})();
const keyList = [...keyListBody.matchAll(/'([^']+)'/g)].map(m => m[1]);
ok(
  keyList.includes('browseHistory') && keyList.includes('favorites'),
  `SETTING_KEYS 精确登记 browseHistory / favorites（不登记则 setSettingSafe 越权抛错；实得 ${JSON.stringify(keyList.slice(-4))}…）`
);
// 列表型条目必须同时在 LIST_SETTING_KEYS 里（审计只记条数），否则审计库被整数组撑爆
const listKeysBody = (() => {
  const i = settingsDb.indexOf('const LIST_SETTING_KEYS = [');
  if (i < 0) return '';
  const s0 = settingsDb.indexOf('[', i);
  const e0 = settingsDb.indexOf(']', s0);
  return s0 >= 0 && e0 > s0 ? settingsDb.slice(s0, e0 + 1) : '';
})();
const listKeys = [...listKeysBody.matchAll(/'([^']+)'/g)].map(m => m[1]);
ok(
  listKeys.includes('browseHistory') && listKeys.includes('favorites'),
  'LIST_SETTING_KEYS 同时收录两者（审计详情只记 count）'
);
ok(
  /LIST_SETTING_KEYS/.test(settingsDb) && /\{ count:/.test(settingsDb),
  '列表型设置在审计里只记条数（整数组塞进审计库会撑爆）'
);
// key 名字必须三处一致
const kh = postList.match(/export const KEY_HISTORY = '([^']+)'/)[1];
const kf = postList.match(/export const KEY_FAVORITES = '([^']+)'/)[1];
ok(new RegExp(`'${kh}'`).test(settingsDb) && new RegExp(`'${kf}'`).test(settingsDb), 'KEY_* 常量与主进程白名单字面一致');

// 载入 / 清空时机
ok(/loadPostLists\(\)/.test(boot), 'boot 载入账户 settings 后 loadPostLists');
ok(/clearPostLists\(\)/.test(boot), '登出到 gate 时 clearPostLists（下一个账户不会闪到上一个人的记录）');

/* ────────────────────────────────────────────────────────────────── */
section('4. 批量移除必须倒序删');

const rmBody = braceBlock(postList, 'export function removeFavorites(');
ok(
  /for \(let i = store\.favorites\.length - 1; i >= 0; i--\)/.test(rmBody),
  '★ 倒序遍历 splice（正序会让下标前移，漏删一半）'
);
ok(/const removed = before - store\.favorites\.length;/.test(rmBody), '返回实际移除数（浮层据它决定提示文案）');

/* ────────────────────────────────────────────────────────────────── */
section('5. 工具栏入口位置：浏览记录在刷新右边；收藏夹在回收站之上');

const iRefresh = toolbar.indexOf('tb-btn');
ok(/PostListPopup[^>]*mode="history"|mode="history"/.test(toolbar), 'NavToolbar 挂载了 mode="history" 的浮层');
const iRefreshBtn = toolbar.indexOf('navRefresh');
const iHistoryBtn = toolbar.indexOf('navHistory');
ok(iRefreshBtn >= 0 && iHistoryBtn >= 0 && iRefreshBtn < iHistoryBtn, '★ 浏览记录按钮排在刷新按钮之后');
ok(!/mode="favorites"/.test(moreMenu), '★ 反向锁：「更多」菜单不再挂 mode="favorites" 的浮层（Beta.388 已页面化）');
/* ★ Beta.399：项集改为按 navPrefs 的 more 分组动态渲染，
 *   `key: 'favorites'` / `key: 'trash'` 两个字面量已经不在项集里（只剩元数据表）。
 *   原意是「收藏夹排在回收站之上」—— 现在这条顺序由 navPrefs 的默认布局决定，
 *   故判据搬到那里去（默认布局里 favorites 在 trash 之前），
 *   而不是继续在本文件里找已经不存在的字面量。 */
const navPrefsSrc = read('src/store/modules/navPrefs.js');
/* 只在 defaultLayout 函数体里找 more 数组 —— navPrefs 顶部注释里也写着 `more: [...]`，
 * 全文正则的第一处命中会落在注释上（那样断言永远拿不到真实布局）。 */
const defFnBody = (() => {
  const i = navPrefsSrc.indexOf('export function defaultLayout');
  if (i < 0) return '';
  const start = navPrefsSrc.indexOf('{', i);
  let depth = 0;
  for (let k = start; k < navPrefsSrc.length; k++) {
    if (navPrefsSrc[k] === '{') depth++;
    else if (navPrefsSrc[k] === '}') {
      depth--;
      if (depth === 0) return navPrefsSrc.slice(i, k + 1);
    }
  }
  return '';
})();
const defMore = (/more:\s*\[([^\]]*)\]/.exec(defFnBody) || [])[1] || '';
const defIds = defMore.split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
ok(defIds.includes('favorites') && defIds.includes('trash'), '★ 默认布局的 more 组含收藏夹与回收站');
ok(
  defIds.indexOf('favorites') >= 0 && defIds.indexOf('favorites') < defIds.indexOf('trash'),
  '★ 收藏夹排在回收站之上（用户原话；顺序现在由默认布局表达）'
);

/* ────────────────────────────────────────────────────────────────── */
section('6. 浮层：Teleport 出层级陷阱 + 复用右键「新标签页打开」');

ok(/Teleport to="body"/.test(popup), '★ 浮层 Teleport 到 body（#app 有永久层叠上下文，侧栏内 fixed 赢不了 .main）');
ok(/computeFixedPosition/.test(popup), '定位走共享的 computeFixedPosition，不自算坐标');
ok(
  /data-newtab-page="post"/.test(popup) && /data-newtab-params/.test(popup),
  '列表项带 data-newtab-* → 复用全局右键的「在新标签页打开」'
);
ok(!/<style scoped>/.test(popup), '样式非 scoped（scoped 属性不随 Teleport 过去，会全部失效）');
/* Teleport 到 body 后浮层与触发按钮在 DOM 上已不相邻：不拦 Tab 就会从弹层
   跑到背后页面，而这个浮层是 role="dialog" —— 对话框里能 Tab 出去等于把用户丢在半路。 */
ok(/e\.key === 'Tab'[\s\S]{0,80}trapTab/.test(popup), '★ Tab 在浮层内回环（Teleport 后不拦会跑到背后页面）');
ok(/function trapTab\(e\)/.test(popup), '有 trapTab 实现（首尾回环）');
ok(
  /returnFocusEl = act && typeof act\.focus === 'function'/.test(popup) && /returnFocusEl\.focus\(/.test(popup),
  '★ 关闭后把焦点归还触发按钮（否则键盘用户要从头 Tab 回工具栏）'
);
ok(/role="dialog"/.test(popup) && /aria-label/.test(popup), '浮层有 role=dialog 且有可读标签');
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 皮肤上收后规则体变短，注释里也有 outline 字样：先剥注释再判，避免假绿
const stripCssComments = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 焦点环断言改在剥注释后的文本上判
ok(/\.plp-popup \{[\s\S]{0,600}outline: none;/.test(stripCssComments(popup)), '容器以 tabindex=-1 接收焦点时不画焦点环（边界由 border+shadow 表达）');

ok(/\.plp-popup/.test(popup), '类名统一 plp- 前缀（非 scoped 下不污染全局）');
ok(
  /ok !== false/.test(braceBlock(popup, 'async function openDoc(')),
  '★ 导航被守卫取消（未保存确认点「取消」）时不关浮层'
);

/* ────────────────────────────────────────────────────────────────── */
section('7. 收藏夹：星标 + 右键双入口，且两态共用一张图标');

ok(/const favorite = computed\(/.test(postView), 'PostView 有 favorite 计算属性');
ok(/\.btn-fav\.is-fav svg \{\s*fill: currentColor/.test(postView), '★ 星标两态共用同一张图标（靠 fill 切换实心/描边，不引第二张图）');
ok(/data-fav-post/.test(postView) && /data-fav-title/.test(postView), '查看态容器带 data-fav-*（右键收藏靠它识别）');
ok(/function favoriteItem\(el\)/.test(ctxMenu), '右键「收藏」项是单一来源 favoriteItem');
ok(/function withPostExtras\(items, el\)/.test(ctxMenu), '两个文档页专属项在同一处拼装（否则分隔线会插两条）');
ok(
  /withPostExtras\(imageItems\(src\), el\)/.test(ctxMenu) &&
    /withPostExtras\(editorItems\(/.test(ctxMenu) &&
    /withPostExtras\(readonlyItems\(/.test(ctxMenu),
  '三个右键分支都挂文档页专属项'
);
// 编辑态不挂收藏：那里右键是剪切/粘贴语境
ok(
  !/data-fav-post/.test(braceBlock(postView, 'class="editor') || '~'),
  '编辑区不挂 data-fav-post（编辑态右键要留给剪切/粘贴）'
);

/* ────────────────────────────────────────────────────────────────── */
section('8. 标签栏：拖动排序 + 下拉列表');

ok(/draggable="true"/.test(tabBar), '标签可拖动');
ok(/@dragstart=/.test(tabBar) && /@dragover\.prevent=/.test(tabBar) && /@drop\.prevent=/.test(tabBar), '三个拖拽事件齐全且 prevent 默认行为');
ok(
  /e\.clientX > r\.left \+ r\.width \/ 2/.test(tabBar),
  '★ 按指针在标签左半/右半决定插前还是插后（否则只能落到两端）'
);
ok(
  /setTimeout\(\(\) => \{\s*suppressClick = false;\s*\}, 0\)/.test(tabBar),
  '★ 拖放后清 click 抑制要推到下一轮宏任务（Chromium 的 dragend→click 顺序不保证）'
);
ok(/moveTab/.test(tabBar), '落位调 moveTab（store 层实现，不在组件里直接 splice tabs）');

const moveBody = braceBlock(tabs, 'export function moveTab(');
ok(/if \(to > from\) to -= 1;/.test(moveBody), '★ 先摘后插：to > from 时目标下标要减一（否则总是差一位）');
ok(
  /Math\.max\(0, Math\.min\(Math\.round\(Number\(toIndex\) \|\| 0\), store\.tabs\.length\)\)/.test(moveBody),
  'toIndex 做上下限钳制并取整（拖拽传入的可能越界/带小数）'
);
ok(/if \(to === from\) return false;/.test(moveBody), '原地不动视为无变化（不触发重渲染）');

ok(/ArrowDown/.test(tabBar) && /ArrowUp/.test(tabBar), '下拉列表支持 ↑/↓');
ok(/e\.key === 'Enter'/.test(tabBar) && /e\.key === 'Delete'/.test(tabBar), '下拉列表支持 Enter 激活 / Delete 关闭');
ok(/e\.key === 'Escape'/.test(tabBar), '下拉列表支持 Esc 关闭');
ok(/scrollIntoView/.test(tabBar), '列表超长时把高亮项滚进视口');
ok(/onlyHome\.value/.test(tabBar), '只剩首页标签时 Delete 不关（首页不可关）');

/* ────────────────────────────────────────────────────────────────── */
section('9. 样式：浮层登记进三组主题 + 拖拽反馈 + 减动效');

ok(/\.tab\.dragging/.test(tabsCss), '有拖拽中的视觉态');
ok(/\.tab\.drop-before/.test(tabsCss) && /\.tab\.drop-after/.test(tabsCss), '有落位指示线（前/后两态）');
ok(/var\(--accent\)/.test(tabsCss), '落位线用 --accent（随主题变，不写死颜色）');
ok(
  /\.tabbar-list-pick/.test(tabsCss) && /\.tabbar-list-close/.test(tabsCss),
  '★ 列表项拆成「选择按钮 + 关闭按钮」两段（button 不能套 button）'
);
ok(
  /\.tabbar-list-pick,\s*\.tabbar-list-close,/.test(tabsCss),
  '两段都登记进 prefers-reduced-motion 组（漏了会有动的按钮）'
);

// 三组主题登记：wire 降级 / 玻璃 on / reduced-transparency 降级
ok(/html\[data-theme='wire'\][\s\S]{0,400}\.plp-popup/.test(themes), '.plp-popup 在 wire 降级组（线框主题不给玻璃）');
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 垫层选择器改为与 .share-popup 并列（两者合并成同一档），判据同步
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 浏览记录浮窗改归面板档：垫层与 .sk-popup 同组同档（不再是 .share-popup），判据同步
ok(/html\[data-glass='on'\] \.sk-popup::before,\nhtml\[data-glass='on'\] \.plp-popup::before\s*\{/.test(themes),
  '★ .plp-popup 与 .sk-popup 共用同一段 ::before 垫层（同组 = 同档，自身 backdrop-filter 会成为 Backdrop Root）');
/* 降级组的选择器列表长 20 余行，窗口写死会误报；直接取 @media 块本身判。 */
const rtBlock = themes.slice(themes.indexOf('@media (prefers-reduced-transparency: reduce)'), themes.length);
ok(/\n {2}html\[data-glass='on'\] \.plp-popup,/.test(rtBlock), '.plp-popup 在 prefers-reduced-transparency 降级组');
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 档位从极透档（blur-float 10px）改为阅读档（thick 24px）：用户报导出卡片与文档列表浮层不统一
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 435 的错分类纠正：浏览记录是面板不是导出菜单，回到与皮肤浮窗同档（blur-float 10px + fill-float 22%）
/* 窗口要覆盖整段规则体：本轮在垫层里补了就近追溯注释，200 字符装不下（Beta.434 同样的坑）。
   断言仍锚在同一段并列规则内，不允许跨规则命中。 */
ok(
  /html\[data-glass='on'\] \.plp-popup::before\s*\{[\s\S]{0,600}?var\(--glass-blur-float\)/.test(themes),
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 断言行就近标注：面板档与皮肤浮窗同档（A 档 blur-float）
  '★ 玻璃档位用 --glass-blur-float（面板档，与皮肤浮窗逐项同值）'
);

/* ────────────────────────────────────────────────────────────────── */
section('10. i18n：12 语言齐平，繁体逐字转字形');

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
const NEW_KEYS = [
  'navHistory',
  'historyTitle',
  'historyEmpty',
  'historyClear',
  'historyClearConfirm',
  'favTitle',
  'favEmpty',
  'favAdd',
  'favRemoveOne',
  'favAdded',
  'favRemovedOne',
  'favManage',
  'favSelectNone',
  'favRemoveN',
  'favRemoveConfirm',
  'favRemoved'
];
const shellOf = lang => read(`src/i18n/parts/shell.${lang}.js`);
const missing = [];
for (const lang of LANGS) {
  const s = shellOf(lang);
  for (const k of NEW_KEYS) {
    if (!new RegExp(`^\\s*${k}:`, 'm').test(s)) missing.push(`${lang}.${k}`);
  }
}
ok(missing.length === 0, `16 个新 key 在 12 语言里齐全（缺：${missing.join(',') || '无'}）`);

// 含 {n} 的文案必须带占位符，否则用户看到「已移除 项」
ok(
  LANGS.every(l => /\{n\}/.test(shellOf(l).match(/favRemoveN:.*/)[0])),
  'favRemoveN 全语言都含 {n} 占位符'
);
ok(
  LANGS.every(l => /\{n\}/.test(shellOf(l).match(/favRemoveConfirm:.*/)[0])),
  'favRemoveConfirm 全语言都含 {n} 占位符'
);
ok(
  LANGS.every(l => /\{n\}/.test(shellOf(l).match(/favRemoved:.*/)[0])),
  'favRemoved 全语言都含 {n} 占位符'
);

/* ────────────────────────────────────────────────────────────────── */
section('11. 转发：store.js 是对外唯一出口');

for (const name of [
  'loadPostLists',
  'clearPostLists',
  'flushPostLists',
  'recordVisit',
  'removeVisit',
  'clearHistory',
  'isFavorite',
  'toggleFavorite',
  'removeFavorites',
  'syncPostTitle',
  'moveTab',
  'HISTORY_LIMIT',
  'FAVORITES_LIMIT'
]) {
  ok(new RegExp(`\\b${name}\\b`).test(storeJs), `store.js 转发 ${name}`);
}

done();
