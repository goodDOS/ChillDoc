import { store } from './state';
import { guardLeave } from './guard';
import { openSearchWindow } from './searchWindow';
import {
  MAX_HISTORY,
  identityOf,
  findByKey,
  activeTab,
  activateTab,
  applyTabEntry
} from './tabs';
import { clearFindOnNavigate, restoreScroll } from './navDom';

/* ───────── 导航历史栈（浏览器式 前进/后退）─────────
 * ★ Beta.384：原来的模块级 _history / _cursor 已移入每个 Tab 的 stack / cursor。
 *   本文件不再持有全局栈 —— 否则两个 Tab 会共用一条历史，A 退两步、B 也跟着退。
 *   所有栈操作都先取 activeTab()，在它自己的 stack 上做。
 */

/* 页面名 → i18n key（Beta.270：原先直接存中文字面量，切英文后工具栏提示仍是中文）。
 * 存 key 而不是存译文：语言可在设置页随时切换，存译文会让已入栈的历史步定格在旧语言；
 * 渲染处（NavToolbar）调 t() 才能跟着变。分区/文档详情侧栏没有对应项，用 shell.navRegion /
 * shell.navPost；其余复用侧栏同名键，保证「侧栏叫什么、后退提示就叫什么」。
 *
 * ★ 保留在本文件（TabBar 也从这里取）：身份键与页面标签是两件事 ——
 *   前者是去重依据（tabs.js），后者是展示文案（导航/标签栏共用）。
 */
const PAGE_LABELS = {
  home: 'shell.navHome',
  posts: 'shell.navPosts',
  post: 'shell.navPost',
  region: 'shell.navRegion',
  taxonomy: 'shell.navTaxonomy',
  search: 'shell.navSearch',
  settings: 'shell.navSettings',
  about: 'shell.navAbout',
  guide: 'guide.title',
  lanshare: 'shell.navLanShare',
  /* ★ Beta.388：收藏夹由浮层改为页面（用户：「收藏夹应当是页面而非浮窗」）。
     登记在此 = 标签栏标题、后退/前进提示自动跟着语言变，不必另建一份页面名清单。 */
  favorites: 'shell.favTitle',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页标签（标签栏/前进后退提示共用到） */
  tools: 'shell.navTools',
  trash: 'shell.navTrash'
};

function _shallowEqualParams(a, b) {
  if (a === b) return true;
  const ka = Object.keys(a || {});
  const kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}

/**
 * 页面切换时结束上一个查找会话（实现搬到 navDom.js，此处保留符号）。
 *
 * 完整三条路径（Beta.183 补，仍有效）：
 *   ① 导航路径 │ goto / 前进后退 / 点卡片 │ 本函数（清上一个会话）
 *   ② 按键路径 │ Ctrl+F                  │ App.vue onFindKey（非文章页白名单拦截）
 *   ③ 点击路径 │ 页头「页内查找」按钮     │ PostView.vue 按钮（仅查看模式渲染）
 * 删 ② 则非文章页能唤出搜索；删本函数则切页后查找条残留。不要因「都碰查找」误删其一。
 */
function _clearFindOnNavigate() {
  clearFindOnNavigate();
}

/**
 * ★★★ 切页时把主滚动容器归零（Beta.223）★★★
 *
 * 【用户反馈】「关于也划到中间，点击软件说明也定位到了中间，而不是从头开始」
 * 【根因】主滚动容器是 App.vue 的 `main.main`（单页内所有页面共用同一个滚动元素），
 *   切页只换 `<main>` 里的组件、不重置该容器的 scrollTop。
 *
 * 【为什么放在 _applyEntry】
 *   它是 goto / goBack / goForward 的**唯一**统一出口；放在 App.vue 只能覆盖其一，
 *   且会与「回到顶部」按钮的 showTop 状态打架。
 *   ★ Beta.384 起 _applyEntry 多了一个参数（是否回填），但归零仍在这里发生。
 *
 * 【为什么 instant 不是 smooth】这是「换了一页」，不是「同页回到顶部」；
 *   平滑会看到新页面先渲染、再当着用户面滚上去，像抽搐。
 *
 * 【为什么 rAF】store.page 刚改，Vue 尚未 patch 出新页面，此刻高度是旧的；
 *   留一帧等新内容挂载后再归零最稳。
 *
 * 注意：容器选择器 '.main' 与 App.vue 的 `<main class="main" ref="mainRef">` 对应。
 *   nav.js 属 store 层拿不到 ref，只能用 querySelector；改类名时两处需同步
 *   （standardize 有用例守这条契约）。
 */
function _resetScroll() {
  try {
    const el = typeof document !== 'undefined' && document.querySelector('.main');
    if (!el) return;
    const reset = () => {
      el.scrollTop = 0;
    };
    reset(); // 先立即归零：短页面无刷新，直接生效
    if (typeof requestAnimationFrame === 'function') {
      // 再留一帧兜底：长页面 patch 后有新的内容高度，可能把 scrollTop 带偏
      requestAnimationFrame(reset);
    }
  } catch (e) {
    /* 滚动归零失败不应中断导航 */
  }
}

/**
 * 把栈内的一步应用到界面。
 *
 * @param {{page:string, params:object}} entry
 * @param {object} tab 当前 Tab（栈的拥有者）
 * @param {{restore?:boolean}} opts
 *   restore=true → 回填 tab.scrollTop（切回 Tab / 恢复历史位置）
 *   restore=false（默认）→ 归零（正常换页）
 *
 * ★ Beta.384：多实例后「谁的历史位置」必须由 tab 决定，不能再无条件归零；
 *   但归零本身仍走 _resetScroll()（standardize 的 .main / rAF / instant 契约）。
 */
function _applyEntry(entry, tab, opts = {}) {
  _clearFindOnNavigate();
  applyTabEntry(tab, entry);
  if (opts.restore) restoreScroll(tab.scrollTop);
  else _resetScroll();
}

/** 从某个 Tab 的栈派生工具栏的前进/后退状态（S-04：不再读全局栈）。 */
function _updateNav(tab) {
  const stack = (tab && tab.stack) || [];
  const cursor = tab ? tab.cursor : -1;
  const prev = cursor > 0 ? stack[cursor - 1] : null;
  const next = cursor >= 0 && cursor < stack.length - 1 ? stack[cursor + 1] : null;
  store.nav = {
    canBack: !!prev,
    canForward: !!next,
    backKey: prev ? PAGE_LABELS[prev.page] || '' : '',
    forwardKey: next ? PAGE_LABELS[next.page] || '' : ''
  };
}

/**
 * 导航统一出口。
 *
 * ★ Beta.384 的 D11：先做全局身份查重 ——
 *   · 命中**别的** Tab：前台激活（转跳）那个 Tab，不新建、不在当前 Tab 入栈；
 *   · 命中**当前 Tab 自己**：视为非撞车，照常入栈（★ 这条护栏漏了，
 *     posts 页切分类/标签、翻页、进编辑态会全部被吞掉，50+ 处调用受波及）；
 *   · 未命中：当前 Tab 正常入栈。
 *
 * ★ 前进/后退**不经过**本函数（见 goBack/goForward），所以历史链不会被查重劫持。
 */
export async function goto(page, params = {}) {
  // ★ 全局搜索是独立 BrowserWindow，不是主窗口的一个页面（Beta.348 第十六节）★
  //   这一分支必须早于 guardLeave 与导航栈：开窗口不询问「未保存修改」、
  //   不往栈里推一步，否则关掉搜索窗后按后退会回到一个空白 search 页。
  if (page === 'search') {
    openSearchWindow(params);
    return;
  }

  const tab = activeTab();
  if (!tab) return false;

  // ★ 护栏 1：只有「命中别的 Tab」才转跳；命中自己必须继续往下入栈。
  const key = identityOf(page, params);
  const hit = findByKey(key);
  if (hit && hit.id !== tab.id) {
    activateTab(hit.id);
    return true;
  }

  // 与当前项一致：不入栈、也不重写 store 引用
  const cur = tab.stack[tab.cursor];
  if (cur && cur.page === page && _shallowEqualParams(cur.params, params)) return;

  // 离开前守卫：若当前页面有未保存修改，先询问；用户取消则中止跳转
  if (!(await guardLeave(tab.id))) return false;

  // 截断 forward（浏览器式语义）
  tab.stack.length = tab.cursor + 1;
  tab.stack.push({ page, params: { ...params } });
  if (tab.stack.length > MAX_HISTORY) tab.stack.shift();
  tab.cursor = tab.stack.length - 1;
  _applyEntry(tab.stack[tab.cursor], tab);
  _updateNav(tab);
  return true;
}

/**
 * 后退：只动**当前 Tab** 的栈。
 * ★ 不调用 goto、不做身份查重 —— 否则后退到「已在别的 Tab 打开」的历史项时
 *   会跳到那个 Tab，当前 Tab 的历史链断裂（U-07 / 护栏 2）。
 */
export async function goBack() {
  const tab = activeTab();
  if (!tab || tab.cursor <= 0) return false;
  // 离开前守卫：用户取消则不前进
  if (!(await guardLeave(tab.id))) return false;
  tab.cursor--;
  _applyEntry(tab.stack[tab.cursor], tab);
  _updateNav(tab);
  return true;
}

/** 前进：同 goBack，只动当前 Tab 的栈，不经过查重。 */
export async function goForward() {
  const tab = activeTab();
  if (!tab || tab.cursor < 0 || tab.cursor >= tab.stack.length - 1) return false;
  if (!(await guardLeave(tab.id))) return false;
  tab.cursor++;
  _applyEntry(tab.stack[tab.cursor], tab);
  _updateNav(tab);
  return true;
}

/** 安装 Alt+←/Alt+→ 快捷键（前后步），由标题栏调用一次即可 */
export function installNavShortcuts() {
  if (typeof window === 'undefined') return () => {};
  const onKey = e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goBack();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goForward();
    }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** 供 TabBar / 测试读取：固定页标题 key（单一来源仍在 nav.js）。 */
export { PAGE_LABELS };
