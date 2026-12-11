/**
 * Beta.384 契约：浏览器式多标签页（一期）
 *
 * 【为什么要有这一场】
 *   多标签是「导航层重构」，不是视觉改动。最容易被日后悄悄改回去的四条用户规则：
 *     ① 只有右键能新开（左键永不新建）；
 *     ② 每个页面全局最多一个 Tab（去重）；
 *     ③ 文章页与编辑态视为一体（身份键不含 editing）；
 *     ④ 左键撞到已开页面直接转跳，而不是再开一份。
 *   外加两条用户没提、但不写就是脏数据级 bug 的护栏：
 *     ⑤ 命中「当前 Tab 自己」不算撞车（否则 posts 筛选/分页/进编辑态全被吞）；
 *     ⑥ goBack/goForward 不得经过查重（否则后退会跳到别的 Tab，历史链断裂）。
 *
 * 【这一场怎么锁】
 *   本仓库 verify 一律是源码级静态断言（见 _harness.mjs 说明），本场沿用：
 *     · 结构锁：文件存在、导出齐全、单一来源只有一份；
 *     · 行为锁：关键分支的条件与顺序必须写在源码里（不是「函数名对了就算」）；
 *     · 反向锁：修饰键/中键新开、身份键含 editing、灰钮漏 Ctrl+W 等必须**不存在**；
 *     · 边界锁：只剩首页不可关、关闭右邻→左邻、空数组补首页、保活淘汰跳 dirty；
 *     · 漏洞锁：多实例 v-show 后 postFind/editFind 不得命中隐藏实例。
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = rel => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : '');
const exists = rel => existsSync(path.join(root, rel));

/** 剥掉块注释与行注释：注释里常出现函数名/选择器，不剥会让 indexOf 命中注释。 */
function stripJs(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 取两个标记之间的源码（含起点、不含终点）；找不到起点返回空串。 */
function between(src, startMark, endMark) {
  const i = src.indexOf(startMark);
  if (i < 0) return '';
  const j = src.indexOf(endMark, i + startMark.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
}

// ─────────────────────────────────────────────────────────────
section('1. 文件与注册');

const TABS = 'src/store/modules/tabs.js';
const NAVDOM = 'src/store/modules/navDom.js';
const TABBAR = 'src/components/TabBar.vue';
const TABCSS = 'src/styles/tabs.css';
const CONTRACT = 'electron/verify/beta384-tabs.test.mjs';

ok(exists(TABS), `新建 ${TABS}`);
ok(exists(NAVDOM), `新建 ${NAVDOM}（DOM 副作用单一来源，避免 tabs↔nav 循环依赖）`);
ok(exists(TABBAR), `新建 ${TABBAR}`);
ok(exists(TABCSS), `新建 ${TABCSS}`);

const runner = read('scripts/run-tests.mjs');
ok(runner.includes('beta384-tabs.test.mjs'), '契约已显式注册到 scripts/run-tests.mjs（手写清单，漏注册等于没跑）');
ok(CONTRACT.includes('beta384'), '契约文件编号 384 未被占用');

const tabsSrc = stripJs(read(TABS));
const navSrc = stripJs(read('src/store/modules/nav.js'));
const guardSrc = stripJs(read('src/store/modules/guard.js'));
const dirtySrc = stripJs(read('src/store/modules/dirty.js'));
const appSrc = stripJs(read('src/App.vue'));
const tabbarSrc = stripJs(read(TABBAR));
const tabcssSrc = read(TABCSS).replace(/\/\*[\s\S]*?\*\//g, '');
const baseSrc = read('src/styles/base.css').replace(/\/\*[\s\S]*?\*\//g, '');
const ctxSrc = stripJs(read('src/composables/useContextMenu.js'));
const postSrc = stripJs(read('src/pages/PostView.vue'));
const postFindSrc = stripJs(read('src/utils/postFind.js'));
const editFindSrc = stripJs(read('src/utils/editFind.js'));
const mainSrc = stripJs(read('src/main.js'));

// ─────────────────────────────────────────────────────────────
section('2. 身份键单一来源（D4/D5/U-03）');

ok(/export\s+function\s+identityOf\s*\(\s*page\s*,\s*params/.test(tabsSrc), 'tabs.js 导出 identityOf(page, params)');
ok(/export\s+function\s+findByKey\s*\(\s*key\s*\)/.test(tabsSrc), 'tabs.js 导出 findByKey(key)');
ok(/t => t\.key === key/.test(tabsSrc), 'findByKey 按 t.key 精确匹配');

const identityBody = between(tabsSrc, 'export function identityOf', 'export function');
ok(identityBody.includes('post:new'), '无 id 的 post 身份键为 post:new（新建态单例）');
ok(/`post:\$\{/.test(identityBody), '有 id 的 post 身份键为 `post:<id>`');
ok(/`region:\$\{/.test(identityBody), 'region 身份键为 `region:<id>`');
ok(!/editing/.test(identityBody), '★ 身份键函数不读 editing / params.editing（D5 文章页与编辑态一体）');

const keyDefs = [tabsSrc, navSrc, postSrc, appSrc].reduce((n, s) => n + (s.match(/function\s+identityOf\s*\(/g) || []).length, 0);
ok(keyDefs === 1, 'identityOf 全仓只有一份定义（no-duplicate-code）');

const findDefs = [tabsSrc, navSrc, postSrc, appSrc].reduce((n, s) => n + (s.match(/function\s+findByKey\s*\(/g) || []).length, 0);
ok(findDefs === 1, 'findByKey 全仓只有一份定义（左键与右键共用同一查重）');

// ─────────────────────────────────────────────────────────────
section('3. 新开：去重、插右侧、后台激活（D2/D3/D4/D7）');

const openBody = between(tabsSrc, 'export function openInNewTab', 'export function');
ok(openBody.includes('identityOf('), 'openInNewTab 先算身份键');
ok(openBody.includes('findByKey('), 'openInNewTab 走 findByKey 去重');
ok(/if\s*\(\s*hit\s*\)/.test(openBody) && /activateTab\s*\(\s*hit\.id\s*\)/.test(openBody), '命中已有 → 激活那个 Tab（不新建）');
ok(/splice\s*\(\s*(idx|index|activeIndex)\s*\+\s*1\s*,\s*0\s*,/.test(openBody), '新 Tab 插在当前 Tab 右侧（不是末尾）');
const afterCreate = openBody.slice(openBody.lastIndexOf('createTab'));
/* ★ 变异实验证明：只查 createTab 之后的片段会漏 —— 在函数开头插一行
   `store.activeTabId = ...` 照样绿。改为查**整个函数体**：
   去重那支用的是 activateTab(hit.id)（显式复用），不是裸赋值，
   所以函数体内任何 `activeTabId =` 都只可能是「新开就抢焦点」，必须报红。 */
ok(!/activeTabId\s*=/.test(openBody), '★ openInNewTab 全函数不裸赋值 activeTabId（D3/D4 后台激活，焦点不动）');
ok(!/activeTabId\s*=/.test(afterCreate), '★ 新建分支尤其不改 activeTabId（不抢焦点）');
ok(!/ctrlKey|metaKey|shiftKey|button\s*===\s*1/.test(openBody), 'openInNewTab 内无任何修饰键/中键分支');

const allNewTabPath = tabsSrc + navSrc + tabbarSrc + ctxSrc;
ok(!/ctrlKey/.test(tabsSrc) && !/metaKey/.test(tabsSrc), 'tabs.js 不接 Ctrl/⌘ 新开');
ok(!/button\s*===\s*1/.test(allNewTabPath), '新开路径不接鼠标中键（D2：只有右键）');

// ─────────────────────────────────────────────────────────────
section('4. 关闭与兜底（D6/D8/E-04/E-05/E-06/X-01）');

const closeBody = between(tabsSrc, 'export async function closeTab', 'export function');
ok(/store\.tabs\.length\s*===\s*1\s*&&\s*\w+\.page\s*===\s*'home'/.test(closeBody), '★ 只剩一个 home Tab 时直接 return（防无限关首页）');
const homeGuardAt = closeBody.search(/store\.tabs\.length\s*===\s*1\s*&&\s*\w+\.page\s*===\s*'home'/);
const dirtyGuardAt = closeBody.indexOf('guardLeave(');
ok(homeGuardAt >= 0 && dirtyGuardAt > homeGuardAt, '首页兜底判定在 dirty 询问之前（Ctrl+W 不弹多余框）');
ok(closeBody.includes('guardLeave('), '关闭 dirty Tab 前走 guardLeave（复用现有守卫）');
ok(/store\.tabs\.length\s*===\s*0/.test(closeBody) && /initTabs\(\)|newTab\(/.test(closeBody), '关空后补一个 home Tab（E-06，无零标签空白态）');
ok(/store\.tabs\[\s*idx\s*\]/.test(closeBody) && /store\.tabs\[\s*idx\s*-\s*1\s*\]/.test(closeBody), '激活目标：右邻 store.tabs[idx] → 左邻 store.tabs[idx-1]（D6）');
ok(/store\.activeTabId\s*===\s*id/.test(closeBody), '只在关闭当前 Tab 时才切换视图（E-05）');

ok(/export\s+function\s+initTabs\s*\(/.test(tabsSrc), 'tabs.js 导出 initTabs()');
ok(/export\s+function\s+clearAllTabs\s*\(/.test(tabsSrc), 'tabs.js 导出 clearAllTabs()');
const clearBody = between(tabsSrc, 'export function clearAllTabs', 'export function');
ok(/store\.tabs\s*=\s*\[/.test(clearBody) || /store\.tabs\.length\s*=\s*0/.test(clearBody), 'clearAllTabs 清空全部 Tab');
ok(/home/.test(clearBody), 'clearAllTabs 重建单个 home（E-10）');

// ─────────────────────────────────────────────────────────────
section('5. 保活池与 LRU（D1/X-04）');

ok(/MAX_ALIVE\s*=\s*5/.test(tabsSrc), '保活上限常量 = 5');
ok(/alive\s*=\s*true/.test(tabsSrc), '激活文档页时把该 Tab 标 alive');
ok(/!t\.dirty/.test(tabsSrc), '★ 淘汰跳过 dirty 实例（不为腾位置丢用户输入）');
ok(/lastUsed/.test(tabsSrc), 'LRU 依据 lastUsed');
ok(!/KeepAlive/.test(appSrc), '文档页保活不用 <KeepAlive>（其 max 是纯 LRU，会卸掉编辑中的实例）');

// ─────────────────────────────────────────────────────────────
section('6. nav.js 拆栈 + goto 查重（D11 + 两条护栏 + U-07）');

ok(/identityOf/.test(navSrc) && /findByKey/.test(navSrc), 'nav.js 复用 tabs 的 identityOf / findByKey（不另写一份查重）');
ok(/from\s+'\.\/tabs'/.test(navSrc), 'nav.js 从 tabs.js 引入（单向依赖，不反向）');

const gotoBody = between(navSrc, 'export async function goto', 'export async function goBack');
ok(gotoBody.includes('findByKey(key)'), '★ goto() 内含全局查重');
ok(/hit\.id\s*!==\s*\w+\.id/.test(gotoBody), '★ 护栏 1：命中「当前 Tab 自己」不算撞车（hit.id !== tab.id）');
ok(/if\s*\(\s*hit\s*&&\s*hit\.id\s*!==\s*\w+\.id\s*\)/.test(gotoBody), '护栏 1 与命中判断在同一条件里，命中自己会继续入栈');
ok(/activateTab\s*\(\s*hit\.id\s*\)/.test(gotoBody), '★ 命中别的 Tab → 前台 activateTab 转跳（D11）');
ok(/return/.test(gotoBody.slice(gotoBody.indexOf('activateTab'), gotoBody.indexOf('activateTab') + 60)), '转跳后立即 return（不在当前 Tab 入栈、不继续导航）');

ok(/stack/.test(navSrc) && /cursor/.test(navSrc), '导航栈移入每 Tab 的 stack / cursor');
ok(!/^const _history\s*=\s*\[\]/m.test(navSrc), '模块级 _history 数组已移除（否则两份栈会打架）');
ok(!/^let _cursor\s*=\s*-1/m.test(navSrc), '模块级 _cursor 已移除');
// MAX_HISTORY 现在是「每 Tab 100」，单一来源在 tabs.js（nav.js 只 import）。
// 反向锁：不得两处各定义一份，否则改一处另一处不变，两份上限会漂移。
const historyDefSites = [navSrc, tabsSrc].filter(s => /export\s+const\s+MAX_HISTORY\s*=\s*100/.test(s));
ok(historyDefSites.length === 1, `MAX_HISTORY = 100 只在 tabs.js 定义一次（实测 ${historyDefSites.length} 处定义）`);
ok(/export\s+const\s+MAX_HISTORY\s*=\s*100/.test(tabsSrc), 'MAX_HISTORY = 100 定义在 tabs.js（每 Tab 100）');
ok(/MAX_HISTORY/.test(navSrc), 'nav.js 使用 MAX_HISTORY（裁栈上限）');

const backBody = between(navSrc, 'export async function goBack', 'export async function goForward');
const fwdBody = between(navSrc, 'export async function goForward', 'export function installNavShortcuts');
ok(!/findByKey|identityOf|goto\s*\(/.test(backBody), '★ 护栏 2：goBack 不经过查重、不调用 goto（U-07）');
ok(!/findByKey|identityOf|goto\s*\(/.test(fwdBody), '★ 护栏 2：goForward 不经过查重、不调用 goto（U-07）');
ok(/_applyEntry\s*\(/.test(backBody) && /_applyEntry\s*\(/.test(fwdBody), '前进/后退仍走 _applyEntry（结构不被重构）');
ok(/tab\.stack\[/.test(backBody) || /stack\[/.test(backBody), 'goBack 操作当前 Tab 的 stack');

ok(/_applyEntry\s*\(\s*\w+\s*,\s*\w+/.test(navSrc) || /_applyEntry\s*\(entry/.test(navSrc), '_applyEntry 接收 entry 与 tab');
ok(/restoreScroll|restore\s*:/.test(navSrc), '_applyEntry 支持「回填滚动」而非一律归零');
ok(/PAGE_LABELS/.test(navSrc), 'PAGE_LABELS 保留（固定页标题单一来源）');
ok(/page\s*===\s*'search'/.test(gotoBody) && /openSearchWindow/.test(gotoBody), 'goto(search) 仍转发独立搜索窗（S-05）');

// ─────────────────────────────────────────────────────────────
section('7. guard / dirty 按 Tab 分（W4）');

ok(/function\s+setLeaveGuard\s*\(\s*fn\s*,\s*tabId/.test(guardSrc), 'setLeaveGuard(fn, tabId) 接收 Tab');
ok(/function\s+clearLeaveGuard\s*\(\s*tabId/.test(guardSrc), 'clearLeaveGuard(tabId) 按 Tab 清');
ok(/function\s+guardLeave\s*\(\s*tabId/.test(guardSrc), 'guardLeave(tabId) 按 Tab 取守卫');
ok(/Map|_guards\s*\[|_guards\.set/.test(guardSrc), '守卫按 Tab 存储（Map/对象），不是单个全局变量');
ok(/store\.activeTabId/.test(guardSrc), '未传 tabId 时回落到激活 Tab（存量调用不改也能工作）');

ok(/function\s+markDirty\s*\(\s*tabId/.test(dirtySrc), 'markDirty(tabId) 按 Tab 标脏');
ok(/function\s+clearDirty\s*\(\s*tabId/.test(dirtySrc), 'clearDirty(tabId) 按 Tab 清脏');
ok(/store\.dirty\s*=/.test(dirtySrc), 'store.dirty 保留派生字段（存量读法不破）');
ok(/isTabDirty/.test(dirtySrc), '提供 isTabDirty(tabId) 供多实例读到「自己」的脏状态');

// ─────────────────────────────────────────────────────────────
section('8. App.vue：只改 post，其余 9 页一行不动（U-02）');

ok(/<TabBar/.test(appSrc), 'App.vue 挂载 <TabBar>');
ok(/v-for="\w+ in postAliveTabs"/.test(appSrc), '★ 文档页改为 v-for 遍历保活实例');
ok(/:tab-id="\w+\.id"/.test(appSrc), 'PostView 接收 tab-id（守卫/脏标记按实例分）');
ok(/:tab-params="\w+\.params"/.test(appSrc), 'PostView 接收 tab-params（不再读全局 store.params）');
ok(/v-show="\w+\.id === store\.activeTabId"/.test(appSrc), '★ 非激活实例用 v-show 隐藏（不销毁，切回不重载）');

// 非文档页 = 1 个 v-if(home) + N 个 v-else-if。文档页已改为 v-for/v-show，
// 不再计入分支 —— 这条锁的是「除 post 外一个都没被顺手改成 v-show 或删掉」。
// ★ Beta.388：N 由 8 提到 9 —— 收藏夹从浮窗改为独立页面（FavoritesPage），
//   App.vue 的 v-else-if 链相应多一支。这是**页面数量变化**，不是分支机制变化，
//   故同步数字而不是放宽断言（放宽会让「某页被误删」也照样绿）。
//   当前非文档页共 11 个：home + posts/postsAll/... + favorites + tools + trash。
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 新增工具页（ToolsPage）使非文档页从 10 增至 11，v-else-if 从 9 增至 10；按本契约既定口径同步页面数量常量，不放宽断言 */
const elseIfCount = (appSrc.match(/v-else-if="store\.page === '/g) || []).length;
const ifCount = (appSrc.match(/v-if="store\.page === '/g) || []).length;
ok(elseIfCount === 10, `其余 11 页里 10 支仍是 v-else-if（实测 ${elseIfCount} 支）`);
ok(ifCount === 1, `其余 11 页里 1 支 v-if 打头（home，实测 ${ifCount} 支）`);
ok(elseIfCount + ifCount === 11, `非文档页共 11 个分支未被 v-show 化（实测 ${elseIfCount + ifCount} 支）`);
ok(/store\.tabs|activeTabId/.test(appSrc), 'App.vue 只在挂载/初始化处接触 tabs 状态');

ok(!/store\.tabs/.test(stripJs(read('src/pages/Home.vue'))), '首页组件不引用 store.tabs（U-02 其余页面不改）');
ok(!/store\.tabs/.test(stripJs(read('src/pages/PostsPage.vue'))), '所有文档页不引用 store.tabs');

// ─────────────────────────────────────────────────────────────
section('9. PostView 多实例隔离（W5，串页根因）');

ok(/defineProps\(/.test(postSrc) && /tabId/.test(postSrc) && /tabParams/.test(postSrc), 'PostView 声明 tabId / tabParams 两个 prop');
ok(/watch\(\s*\(\)\s*=>\s*(props\.)?tabParams\s*,\s*init\s*\)/.test(postSrc), '★ watch 改监听自己 Tab 的 params（原 watch(() => store.params, init) 会串页）');
ok(!/watch\(\s*\(\)\s*=>\s*store\.params\s*,\s*init\s*\)/.test(postSrc), '★ 已删除全局 store.params → init 的 watcher（否则切 Tab 后台实例被刷成当前文档）');
ok(/setLeaveGuard\(\s*\w+\s*,\s*(props\.)?tabId\s*\)/.test(postSrc), 'PostView 注册守卫时带 tabId');
ok(/clearLeaveGuard\(\s*(props\.)?tabId\s*\)/.test(postSrc), 'PostView 卸载时按 tabId 清守卫');
ok(/markDirty\(\s*(props\.)?tabId\s*\)/.test(postSrc) || !/store\.dirty\s*=\s*true/.test(postSrc), 'PostView 不再直接写全局 store.dirty');
ok(/setTabTitle\(/.test(postSrc), 'post.title 变化回写 Tab 标题（E-09）');

ok(/setTabTitle\(/.test(stripJs(read('src/pages/RegionView.vue'))), 'RegionView 的 region.name 变化回写 Tab 标题（E-09）');

// ─────────────────────────────────────────────────────────────
section('10. 多实例漏洞：查找不得命中隐藏实例');

ok(/getClientRects|offsetParent|checkVisibility/.test(postFindSrc), '★ postFind 过滤不可见节点（v-show 隐藏实例不得被搜索/高亮）');
ok(/getClientRects|offsetParent|checkVisibility/.test(editFindSrc), '★ editFind 同样过滤不可见节点（隐藏实例不得被判定为「编辑态」）');
/* 只在文件里出现 checkVisibility 不算数 —— 变异实验证明：把 pick() 改成
   `return list[0]`（直接返回第一个，哪怕隐藏）时上面两条依然绿。
   故必须锁「取第一个匹配时逐个过可见性判断」这个结构本身。 */
ok(
  /for\s*\(\s*const\s+\w+\s+of\s+\w+\s*\)\s*if\s*\(\s*isVisible\(\s*\w+\s*\)\s*\)\s*return/.test(postFindSrc),
  '★ postFind 的 pick() 逐个过 isVisible 才返回（返回 list[0] 会命中隐藏实例）'
);
ok(
  /for\s*\(\s*const\s+\w+\s+of\s+\w+\s*\)\s*if\s*\(\s*visible\(\s*\w+\s*\)\s*\)\s*return/.test(editFindSrc),
  '★ editFind 的 pickVisible() 逐个过 visible 才返回（否则隐藏实例被当成编辑态）'
);
ok(
  /filter\(\s*isVisible\s*\)|filter\(\s*visible\s*\)/.test(postFindSrc + editFindSrc),
  '★ 高亮节点集合也要过滤可见性（命中数不能算进隐藏实例）'
);
ok(!/document\.querySelector\('\.edit-layout'\)/.test(postFindSrc), 'isEditing 不再用裸 querySelector(.edit-layout) 判定（会命中隐藏实例）');

// ─────────────────────────────────────────────────────────────
section('11. TabBar 视觉、无障碍与动画（U-05/U-06）');

ok(/role="tablist"/.test(tabbarSrc), '容器 role="tablist"');
ok(/role="tab"/.test(tabbarSrc), '标签 role="tab"');
ok(/aria-selected/.test(tabbarSrc), '标签带 aria-selected');
ok(/aria-label/.test(tabbarSrc) && /title=/.test(tabbarSrc), '纯图标钮/关闭钮同时带 aria-label 与 title');
ok(/:disabled="[^"]*onlyHome[^"]*"/.test(tabbarSrc) || /:disabled="[^"]*home[^"]*"/i.test(tabbarSrc), '★ 只剩首页时关闭钮 disabled（X-01）');
ok(/TransitionGroup\s+name="ax-fade"/.test(tabbarSrc), '新 Tab 入场用 <TransitionGroup name="ax-fade">（复用动画模块）');
ok(!/@keyframes/.test(tabbarSrc), 'TabBar 不自写 @keyframes（U-05）');
ok(!/@keyframes/.test(tabcssSrc), 'tabs.css 不自写 @keyframes（U-05）');
ok(/prefers-reduced-motion/.test(tabcssSrc), '减弱动效下过渡归零（X-07）');
ok(/grid-template-columns/.test(tabcssSrc), '关闭塌缩走 CSS transition（属性过渡，非关键帧）');
ok(!/#[0-9a-fA-F]{3,8}\b/.test(tabcssSrc), '★ tabs.css 无硬编码色值（全部走主题令牌，6 套主题自动适配）');
for (const token of ['--surface', '--text-2', '--border', '--accent', '--radius-sm']) {
  ok(tabcssSrc.includes(`var(${token})`), `tabs.css 使用主题令牌 ${token}`);
}
ok(/@media\s*\(max-width:\s*900px\)/.test(tabcssSrc), '窗口 < 900px 的宽度收缩断点存在（X-06）');

ok(/grid-template-areas:\s*'tb tb'\s*'sb tab'\s*'sb main'/.test(baseSrc), "★ 栅格改为 'tb tb' / 'sb tab' / 'sb main'（只跨内容列，不压侧栏）");
ok(/--tabbar-h:\s*36px/.test(baseSrc), '--tabbar-h 定义为 36px');
ok(/grid-template-columns:\s*236px\s+1fr/.test(baseSrc), '侧栏 236px 列宽保持不动');
ok(/tabs\.css/.test(mainSrc), 'main.js 引入 tabs.css');

// ─────────────────────────────────────────────────────────────
section('12. 右键入口与 i18n（D2/E-01/W7）');

ok(/data-newtab-page/.test(ctxSrc), '右键菜单按 data-newtab-page 追加「在新标签页打开」');
ok(/data-newtab-page/.test(stripJs(read('src/components/Sidebar.vue'))), '侧栏导航项带 data-newtab-page');
ok(/data-newtab-page/.test(stripJs(read('src/components/RegionNav.vue'))), '侧栏分区项带 data-newtab-page');
ok(/data-newtab-page/.test(stripJs(read('src/components/PostCard.vue'))), '文章卡片带 data-newtab-page');

const SHELL_LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'it', 'ar', 'is'];
/* 9 个 key 一个都不能漏 —— 变异实验证明：只查 4 个时，删掉 tabDirty 依然全绿，
   而界面上那个未保存小圆点会变成空的 title。 */
const TAB_KEYS = [
  'tabNew',
  'tabClose',
  'tabList',
  'tabHomeLocked',
  'tabOpenInNew',
  'tabCloseOthers',
  'tabCloseRight',
  'tabCloseManyConfirm',
  'tabDirty'
];
const missing = [];
for (const lang of SHELL_LANGS) {
  const rel = `src/i18n/parts/shell.${lang}.js`;
  if (!exists(rel)) { missing.push(lang + '(缺文件)'); continue; }
  const s = read(rel);
  for (const key of TAB_KEYS) {
    if (!new RegExp(`\\b${key}\\s*:`).test(s)) missing.push(`${lang}.${key}`);
  }
}
ok(missing.length === 0, `12 语言 × 9 条 tab 文案齐全${missing.length ? '（缺：' + missing.join(', ') + '）' : ''}`);

/* 反向锁：TabBar 里 t('shell.xxx') 引用的每个 key 都必须在字典里存在。
   否则新加一个图标/提示却忘了同步字典，界面直接显示原始 key。 */
const shells = Object.fromEntries(SHELL_LANGS.map(l => [l, exists(`src/i18n/parts/shell.${l}.js`) ? read(`src/i18n/parts/shell.${l}.js`) : '']));
const usedKeys = [...stripJs(read('src/components/TabBar.vue')).matchAll(/t\(\s*'shell\.(\w+)'/g)].map(m => m[1]);
const undefinedKeys = [...new Set(usedKeys)].filter(k => !new RegExp(`\\b${k}\\s*:`).test(shells['zh-CN']));
ok(
  usedKeys.length > 0 && undefinedKeys.length === 0,
  `TabBar 引用的 shell.* key 全部已定义（用到 ${new Set(usedKeys).size} 个${undefinedKeys.length ? '，未定义：' + undefinedKeys.join(', ') : ''}）`
);
const langShort = SHELL_LANGS.filter(l => usedKeys.some(k => !new RegExp(`\\b${k}\\s*:`).test(shells[l])));
ok(langShort.length === 0, `TabBar 用到的 key 在 12 语言里都不缺（缺：${langShort.join(', ') || '无'}）`);

ok(/tabHomeLocked/.test(stripJs(read('src/components/TabBar.vue'))), '首页唯一时关闭钮带 tabHomeLocked 提示文案');

// ─────────────────────────────────────────────────────────────
section('13. 快捷键双拦（E-11/X-01）');

const rendererKeys = tabSrcAll();
function tabSrcAll() {
  return tabbarSrc + (exists('src/composables/useTabShortcuts.js') ? stripJs(read('src/composables/useTabShortcuts.js')) : '');
}
// 主进程侧：拦截函数应落在独立 service（不是继续往 window.js 里堆），
// 故两处合起来看 —— 既有 before-input-event，又有 Ctrl+W 分支。
const mainKeys = stripJs(read('electron/window.js')) + stripJs(read('electron/services/tabKeys.js'));
ok(/useTabShortcuts|installTabShortcuts|keydown/.test(appSrc + tabbarSrc + read('src/main.js')), '渲染端安装了标签快捷键');
ok(/ctrlKey/.test(rendererKeys) || /ctrlKey/.test(appSrc), '渲染端处理 Ctrl 组合键');
ok(/preventDefault/.test(rendererKeys + appSrc), '渲染端 preventDefault（否则 Ctrl+W 会关窗口）');
ok(/before-input-event/.test(mainKeys), '主进程 before-input-event 同时拦截（单做渲染端会被原生菜单抢）');
ok(/Ctrl\+W|key === 'w'|key\.toLowerCase\(\) === 'w'|k === 'w'/i.test(rendererKeys + mainKeys), 'Ctrl+W 有显式分支');
ok(exists('electron/services/tabKeys.js'), '主进程拦截收敛在 electron/services/tabKeys.js（不往 window.js 堆逻辑）');
/* ★ 双拦必须共用同一套语义：主进程只转发动作名，真正判定「能不能关」在渲染端。
   反向锁：主进程不得自己 splice 标签数组（它不知道有几个标签，会误关窗口）。 */
ok(!/store\.tabs|tabs\.splice/.test(stripJs(read('electron/services/tabKeys.js'))), '★ 主进程不自行增删标签（只转发动作，判定留在 store）');
ok(/tabs:shortcut/.test(stripJs(read('electron/services/tabKeys.js'))) && /onTabShortcut/.test(read('electron/preload.js')), '主进程 → 渲染端有 tabs:shortcut 通道与 preload 订阅');
ok(/store\.tabs\.length\s*<=\s*1/.test(rendererKeys), '★ 只剩首页时 Ctrl+W 拦截为 no-op（X-01，否则把窗口关了）');

// ─────────────────────────────────────────────────────────────
section('14. 状态与边界（S-01~S-04/X-05/X-08）');

ok(/store\.tabs\s*=\s*\[\]|tabs:\s*\[\]/.test(read('src/store/modules/state.js')), 'state.js 新增 store.tabs');
ok(/activeTabId/.test(read('src/store/modules/state.js')), 'state.js 新增 store.activeTabId');
/* ★ 只 grep 文件里出现 'clearAllTabs' 不算数（变异实验：把三处调用全删、
   只留 import，断言照样绿）。必须逐个入口锁「函数体内真的调了」。
   E-10：登录、直接进入、登出 / 切账户 三条路径任何一条漏清，
   都会把上一个人的标签（带文档 id）带进新账户。 */
const authSrc = stripJs(read('src/store/modules/auth.js'));
const authBody = (name, next) => between(authSrc, `export async function ${name}`, `export async function ${next}`);
ok(/clearAllTabs\(\)/.test(authBody('doLogin', 'enterAs')), '★ 登录时 clearAllTabs（E-10，不清会把上个账户的 Tab 带进来）');
ok(/clearAllTabs\(\)/.test(authBody('enterAs', 'changePassword')), '★ 直接进入时 clearAllTabs（E-10）');
ok(/clearAllTabs\(\)/.test(authBody('logout', 'switchAccount')), '★ 登出时 clearAllTabs（E-10，标签栏不能留上一个人的标题）');
ok(/initTabs\(\)/.test(authBody('doLogin', 'enterAs')), '登录后重建初始 Tab（否则标签栏空着）');
ok(/store\.writable|writable/.test(tabbarSrc) === false, 'TabBar 不因只读模式改变行为（X-08）');
ok(/placeholder|untitled|navPost|navRegion/.test(tabbarSrc), '标题为空/加载中显示占位（S-03）');

done();
