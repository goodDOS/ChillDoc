/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.406 · 关闭/切回固定页 tab 时兜底清空残留标题，修复「关掉文档后标签残留文档标题」 */
import { store } from './state';
import { guardLeave, clearAllLeaveGuards } from './guard';
import { syncActiveDirty } from './dirty';
import { applyPage, readMainScrollTop, clearFindOnNavigate } from './navDom';
import { recordVisit } from './postList';

/**
 * 浏览器式多标签页 —— 唯一数据入口（Beta.384，一期）。
 *
 * 【边界纪律】
 *   · 只有本模块可以增删 store.tabs；页面组件一律不碰（U-02：其余 9 页一行不改）。
 *   · 不直接操作 DOM —— 滚动/查找清理走 navDom.js，避免与 nav.js 各写一份。
 *   · 身份键只有 identityOf 一处定义；左键（nav.goto）与右键（openInNewTab）
 *     共用 findByKey，不得各写一份查重（no-duplicate-code）。
 *
 * 【为什么 store.page / store.params 保留不动】
 *   9 个页面组件与 50+ 处 goto 调用都读全局 page/params。切 Tab 时把激活 Tab
 *   单向同步过去，这些代码一行都不用改 —— 这是 R3 路线能落地的关键。
 */

/** 每个 Tab 独立历史栈的上限（原全局一个 100） */
export const MAX_HISTORY = 100;

/** 文档页保活实例上限；超出按 LRU 淘汰，但跳过 dirty（X-04） */
export const MAX_ALIVE = 5;

let _seq = 0;

/**
 * 身份键（全局去重的唯一依据）。
 *
 * ★ 禁止读取 editing / params.editing —— 文章页的「查看」与「编辑」是同一个 Tab（D5）。
 *   进编辑态只改内容状态，不改身份；否则进一次编辑就会多出一个 Tab。
 */
export function identityOf(page, params = {}) {
  if (page === 'post') {
    // 无 id = 未落库的新建态，全局只允许一个（否则两篇空白草稿分不清谁存了）
    return params && params.id != null ? `post:${params.id}` : 'post:new';
  }
  if (page === 'region') {
    return params && params.id != null ? `region:${params.id}` : 'region';
  }
  return page;
}

/** 按身份键查重：左键与右键共用这一处（D4/D11）。 */
export function findByKey(key) {
  return store.tabs.find(t => t.key === key) || null;
}

export function findById(id) {
  return store.tabs.find(t => t.id === id) || null;
}

export function activeTab() {
  return findById(store.activeTabId);
}

/**
 * 记一次浏览（Beta.386）。
 *
 * 放在 tabs.js 而不是 PostView：**只有这里知道「什么时候真的到了某篇文档」**——
 * 切回标签（activateTab）、导航到新文档（applyTabEntry）两条路径都经过本模块。
 * 放到 PostView 的 init 里会漏掉「切回已保活的标签」那种情况（init 不重跑）。
 *
 * ★ 只记 id 是正整数的文档页：post:new（还没落库的空白草稿）没有 id，
 *   记进去也无法回跳，只会在列表里留一堆打不开的「未命名」。
 * ★ 标题可能为空（applyTabEntry 时标题还是上一篇的，故刻意传空）——
 *   空串会让已有条目保留原标题，新条目等 PostView 加载完由 syncPostTitle 回填。
 */
function noteVisit(tab, withTitle) {
  if (!tab || tab.page !== 'post') return;
  const id = tab.params && tab.params.id;
  if (id == null) return;
  recordVisit(id, withTitle ? tab.title : '');
}

function createTab(page, params, key) {
  _seq += 1;
  return {
    id: 't' + _seq,
    key,
    page,
    params: { ...params },
    // ★ 每 Tab 独立导航栈：原先全局 _history/_cursor 直接搬进来
    stack: [{ page, params: { ...params } }],
    cursor: 0,
    scrollTop: 0,
    title: '',
    // 固定页的 i18n key 由 TabBar 从 nav.js 的 PAGE_LABELS 现取（不在这里存一份，避免两处清单漂移）。
    // 文档/分区页有内容标题，不需要 titleKey。
    titleKey: '',
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 新增 saved 字段：已载入/已保存标记（TabBar 已保存标识来源） */
    saved: false,
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 新增 editing 字段：文档页是否处于编辑态（PostView 经 setTabEditing 同步）；保存态图标仅编辑态显示 */
    editing: false,
    dirty: false,
    alive: false,
    lastUsed: Date.now()
  };
}

/** 把激活 Tab 的 page/params 单向同步到全局（9 个页面靠它照旧读 store.page/params）。 */
export function syncActiveGlobals() {
  const tab = activeTab();
  if (!tab) return;
  store.page = tab.page;
  store.params = { ...tab.params };
  // 全局 dirty 也按激活 Tab 同步：切到未修改的 Tab 不应继承上一个 Tab 的脏状态
  syncActiveDirty();
}

/**
 * 初始化：保证至少有一个 home Tab。
 * 登录成功 / 切换数据库 / 换用户后调用（E-10），旧 Tab 一律丢弃。
 */
export function initTabs() {
  if (store.tabs.length === 0) {
    const tab = createTab('home', {}, 'home');
    store.tabs.push(tab);
    store.activeTabId = tab.id;
  } else if (!findById(store.activeTabId)) {
    store.activeTabId = store.tabs[0].id;
  }
  syncActiveGlobals();
  return store.tabs;
}

/** 清空全部 Tab 并重建单个 home（E-10）。 */
export function clearAllTabs() {
  // 旧用户的守卫闭包必须一起清：否则下次登录、Tab id 复用后会取到上一个账户的守卫
  clearAllLeaveGuards();
  store.tabs.length = 0;
  const tab = createTab('home', {}, 'home');
  store.tabs.push(tab);
  store.activeTabId = tab.id;
  syncActiveGlobals();
}

/**
 * 新开 Tab —— 唯一的显式新建动作（D2：只有右键菜单能到这里）。
 *
 * D4：命中已有身份键 → 激活那个 Tab，不新建第二个。
 * D7：未命中 → 插在当前 Tab 右侧（不是末尾）。
 * D3：新建后**后台激活** —— 不改 activeTabId、不改 store.page/params、不动焦点；
 *     标签栏里多一个标签本身就是可见反馈，抢焦点反而打断「连点几篇攒着看」的用法。
 */
export function openInNewTab(page, params = {}) {
  const key = identityOf(page, params);
  const hit = findByKey(key);
  if (hit) {
    activateTab(hit.id);
    return hit;
  }
  const tab = createTab(page, params, key);
  const idx = store.tabs.findIndex(t => t.id === store.activeTabId);
  store.tabs.splice(idx + 1, 0, tab);
  return tab;
}

/** 保活池 LRU 淘汰：只淘汰「非激活且非 dirty」的最久未用实例（X-04）。 */
function evictAlive() {
  const alive = store.tabs.filter(t => t.alive && t.page === 'post');
  if (alive.length <= MAX_ALIVE) return;
  const victims = alive
    .filter(t => t.id !== store.activeTabId && !t.dirty)
    .sort((a, b) => a.lastUsed - b.lastUsed);
  while (alive.length > MAX_ALIVE && victims.length) {
    const victim = victims.shift();
    victim.alive = false;
    const i = alive.indexOf(victim);
    if (i >= 0) alive.splice(i, 1);
  }
}

/**
 * 激活 / 转跳到一个 Tab（切 Tab 与左键撞车转跳共用）。
 *
 * 1) 先把**旧** Tab 的滚动位置记下来（主容器只有一个，不记就丢）；
 * 2) 改 activeTabId（不是 push，不是新建）；
 * 3) 文档页标 alive → App.vue 的 v-show 会显示它；已 alive 的实例不销毁、不重新 load；
 * 4) applyPage 回填该 Tab 的滚动位置（不是归零）。
 */
export function activateTab(id) {
  const tab = findById(id);
  if (!tab) return null;
  const prev = activeTab();
  if (prev && prev.id !== id) prev.scrollTop = readMainScrollTop();

  store.activeTabId = id;
  tab.lastUsed = Date.now();
  if (tab.page === 'post') tab.alive = true;
  /* ★ Beta.406：兜底清残留标题（「关掉文档后标签一直是文档标题」）。
   * 固定页（非 post / region）不该带内容标题；保活 PostView 的异步 watch 在关闭竞态中
   * 可能把标题写回正在回退的 tab。这里在激活时统一清掉固定页 tab 的残留标题，
   * titleOf 随后回落 PAGE_LABELS。post/region 的标题是文档名/分区名，必须保留。 */
  if (tab.page !== 'post' && tab.page !== 'region' && tab.title) tab.title = '';

  // 切回一个保活的文档标签 = 又一次访问（init 不会重跑，故只能在这里记）
  noteVisit(tab, true);

  // 切 Tab 也是一次「换页」：旧页面的查找会话必须结束，
  // 否则查找条停在旧页的 n/m 计数上，用户看到「1/63」却在新标签里。
  clearFindOnNavigate();
  applyPage({ page: tab.page, params: tab.params }, { restore: true, scrollTop: tab.scrollTop });
  syncActiveDirty();
  evictAlive();
  return tab;
}

/**
 * 把一次导航结果写进某个 Tab（nav.js 的 _applyEntry 调用）。
 *
 * ★ 身份键必须跟着更新：Tab 从 A 文档导航到 B 文档后，它的身份键要变成 post:B；
 *   否则 findByKey 还认为它占着 post:A，会重复开一份 A。
 */
export function applyTabEntry(tab, entry, opts = {}) {
  if (!tab) return;
  /* ★ Beta.399：换页时清空标题（用户原话：「标签栏名称一直停留在文档名称状态」）。
   *
   * 【现象】从文档 A 回到首页，「首页」那个标签仍然显示 A 的标题。
   *
   * 【根因】TabBar.titleOf 的逻辑是「有 tab.title 就用它」，而 tab.title 只由
   *   PostView / RegionView 载入完后回填，**换页时没有任何一处清空它**。
   *   旧注释甚至写了「此刻 tab.title 还是**上一篇**的」，却只把 noteVisit 的
   *   标题参数传成 false（不记访问），没有清掉字段本身。
   *
   * 【为什么只清 post → 非 post】
   *   · post → post：同一篇文档重导航（锚点、换版本）时清空会让标题闪成「未命名」；
   *   · post → 固定页：这里不存在内容标题，必须清空，否则 titleOf 永远不回落到
   *     PAGE_LABELS，首页就一直顶着上一篇文档名；
   *   · 非 post → 非 post：由 RegionView 的 watch 自己回写分区名，无需在这里插手
   *     （它会按「进入时的 tab id」写自己那一个，不会串标签）。
   *   故判据是「原来在 post，现在不在 post」—— 一个足够窄、可解释的条件。
   *
   * 【为什么在赋值 tab.page 之前算】
   *   改完 page 就分不清「原来在哪个页面」了。 */
  if (tab.page === 'post' && entry.page !== 'post') {
    tab.title = '';
  }
  tab.page = entry.page;
  tab.params = { ...entry.params };
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 换页重置保存态：新内容未载入（PostView.load 成功后 markTabSaved） */
  tab.saved = false;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 换页重置编辑态（新内容载入先为查看态，进编辑由 PostView 再置） */
  tab.editing = false;
  tab.key = identityOf(entry.page, entry.params);
  /* 导航到一篇文档也算访问。★ 这里刻意不传标题：此刻 tab.title 还是**上一篇**的，
     带上去会把新文档记成旧标题；等 PostView 载入完由 syncPostTitle 回填。 */
  noteVisit(tab, false);
  applyPage(entry, opts);
  /* ★ Beta.387：文档页必须在这里标 alive ★
   *
   * 【现象】点「新建文档」（以及从首页/分区/搜索点开任何文档）后主区域整块白屏，
   *   左侧栏与标签栏都正常，标签标题显示「（无标签）」。
   *
   * 【根因】App.vue 的渲染条件是
   *     v-for="tab in store.tabs.filter(t => t.alive && t.page === 'post')"
   *   而 alive 原先**只在 activateTab 里设**。goto('post', …)（新建、首页最近文档、
   *   分区卡片、搜索结果、托盘跳转全都走它）走的是 applyPage → applyTabEntry，
   *   不经过 activateTab，于是 tab.page 已经是 'post' 但 alive 仍是 false：
   *     · PostView 的 v-for 过滤不到它 → 不渲染；
   *     · Home 的 v-if="store.page === 'home'" 也已为 false → 也不渲染。
   *   两者的空档正好是整个 .main —— 用户看到的就是纯白。
   *
   * 【为什么放这里而不是各调用点】applyTabEntry 是 goto / goBack / goForward 的
   *   唯一落地口；在各调用点补 alive 就是 N 份同样的赋值，新增入口必漏。
   *   「到了文档页就占一个保活实例」是对所有入口都成立的语义。
   *   evictAlive 紧随其后：保活池上限（MAX_ALIVE）必须在这里也生效，
   *   否则连续 goto 不同文档会把实例数顶穿。 */
  if (tab.page === 'post') {
    tab.alive = true;
    evictAlive();
  }
}

/** 标题回写（E-09）。空标题保留空串，由 TabBar 回落占位文案（S-03）。 */
export function setTabTitle(id, title) {
  const tab = findById(id);
  if (!tab) return;
  const next = String(title == null ? '' : title);
  if (tab.title === next) return;
  tab.title = next;
}

/**
 * 就地补写某个 Tab 的参数（模板套用分区、新建态上下文）。
 *
 * ★ 必须**就地** Object.assign，不能替换 tab.params 的对象引用 ——
 *   PostView 的 `watch(() => props.tabParams, init)` 按引用比较，
 *   替换引用会让「只是补一个 regionId」变成一次完整 init（自激循环）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · setTabEditing：PostView 编辑态切换（enterEdit/newPostMode/cancelEdit/save/onMerge）唯一写入入口；
 *   写入 tab.editing 后 tabSaveState 才会在编辑态显示保存态图标（查看态不显示）。所有赋值点必须经此，不许散写 tab.editing。 */
export function setTabEditing(tabId, on) {
  const tab = findById(tabId) || activeTab();
  if (tab) tab.editing = !!on;
}
export function patchTabParams(tabId, patch) {
  const tab = findById(tabId) || activeTab();
  if (!tab || !patch) return;
  Object.assign(tab.params, patch);
  if (tab.id === store.activeTabId) Object.assign(store.params, patch);
}

/**
 * 就地删除某个 Tab 的一个参数（用于清掉「已兑现的一次性导航意图」如 editing）。
 * 同样是就地 delete，理由见 patchTabParams。
 */
export function deleteTabParam(tabId, key) {
  const tab = findById(tabId) || activeTab();
  if (!tab) return;
  delete tab.params[key];
  if (tab.id === store.activeTabId) delete store.params[key];
}

/** 关闭一个 Tab（单个关闭，dirty 走完整守卫询问）。 */
export async function closeTab(id) {
  const idx = store.tabs.findIndex(t => t.id === id);
  if (idx < 0) return false;
  const tab = store.tabs[idx];

  // X-01：唯一剩下的是首页 → 不可关。
  // 放在 dirty 询问之前：首页不可能是 dirty，先返回可让 Ctrl+W 立即 no-op，不弹多余框。
  if (store.tabs.length === 1 && tab.page === 'home') return false;

  // X-02：有未保存修改 → 复用现有守卫（取消则留在原 Tab）
  if (tab.dirty && !(await guardLeave(tab.id))) return false;

  /* ★ Beta.406：移除前先清空标题，掐断保活 PostView 异步 watch 在关闭/回退竞态中
   * 把旧标题写回的风险（用户报「关掉文档后标签还残留文档标题」）。 */
  tab.title = '';
  store.tabs.splice(idx, 1);

  if (store.activeTabId === id) {
    if (store.tabs.length === 0) {
      initTabs(); // E-06：最后的非首页关掉后落回首页，不留零 Tab 空白态
      return true;
    }
    // D6：右邻 → 左邻（浏览器语义，不是「最近用过」）
    const next = store.tabs[idx] || store.tabs[idx - 1];
    activateTab(next.id);
  }
  return true;
}

/**
 * 批量关闭（关闭其他 / 关闭右侧）。
 *
 * X-03：多个 dirty 只汇总成**一次**确认 —— 由调用方（TabBar）先 confirm，
 * 再调本函数。本函数不再逐个 await guardLeave，否则会连弹多个框。
 */
export function closeMany(ids, keepId) {
  const drop = new Set(ids);
  if (!drop.size) return;
  const keepIdx = store.tabs.findIndex(t => t.id === keepId);
  const remaining = store.tabs.filter(t => !drop.has(t.id));
  store.tabs.length = 0;
  store.tabs.push(...remaining);

  if (store.tabs.length === 0) {
    initTabs();
    return;
  }
  if (!store.tabs.some(t => t.id === store.activeTabId)) {
    const anchor = store.tabs.find(t => t.id === keepId) || store.tabs[Math.min(keepIdx, store.tabs.length - 1)];
    activateTab(anchor.id);
  }
}

/** 按方向取相邻 Tab（快捷键 Ctrl+Tab / Ctrl+Shift+Tab 用，循环）。 */
export function stepTab(delta) {
  if (!store.tabs.length) return null;
  const i = store.tabs.findIndex(t => t.id === store.activeTabId);
  const n = store.tabs.length;
  const next = store.tabs[((i + delta) % n + n) % n];
  return next ? activateTab(next.id) : null;
}

/** 跳到第 n 个 Tab（Ctrl+1..9，9 = 最后一个；浏览器语义）。 */
export function activateIndex(n) {
  if (!store.tabs.length) return null;
  const i = n === 9 ? store.tabs.length - 1 : Math.min(n - 1, store.tabs.length - 1);
  const tab = store.tabs[i];
  return tab ? activateTab(tab.id) : null;
}

/** 是否「只剩一个首页」——供 TabBar 置灰关闭钮、快捷键判 no-op（X-01）。 */
export function isOnlyHome() {
  return store.tabs.length === 1 && store.tabs[0].page === 'home';
}

/**
 * 拖动重排（Beta.386）：把 id 移到「第 toIndex 个位置之前」。
 *
 * ★ toIndex 是**删除源之前**的插入下标（TabBar 按指针落在标签左半/右半算出），
 *   故源在目标左侧时必须先减一 —— 否则「把第一个拖到最后一个之后」会稳定少一格，
 *   表现为「怎么拖都差一位」，而这类差一位最难靠肉眼复现。
 * ★ 只改 store.tabs 的顺序：不碰 activeTabId / alive / params / dirty。
 *   重排是纯视觉操作，选中项与保活实例都不该被打断；列表 key 是 tab.id，
 *   Vue 按 key 复用 DOM 与组件实例，顺序变化不会重建 PostView。
 */
export function moveTab(id, toIndex) {
  const from = store.tabs.findIndex(t => t.id === id);
  if (from < 0) return false;
  let to = Math.max(0, Math.min(Math.round(Number(toIndex) || 0), store.tabs.length));
  if (to > from) to -= 1;
  if (to === from) return false;
  const [tab] = store.tabs.splice(from, 1);
  store.tabs.splice(to, 0, tab);
  return true;
}
