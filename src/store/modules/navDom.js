import { store } from './state';
import { findClose, findState } from './find';
import { clear as clearFindMarks } from '../../utils/postFind';

/**
 * 导航的 DOM 副作用（单一来源）。
 *
 * 【为什么单独一个文件】
 *   nav.js 与 tabs.js 都要在「页面真正换了」时做三件事：
 *     ① 结束上一个页内查找会话；② 归零/回填主滚动容器；③ 把 page/params 同步到全局。
 *   若各自写一份，就是同一逻辑两处实现（违反 no-duplicate-code），
 *   而且一边改了另一边不改，会出现「切 Tab 归零、点卡片不归零」这类不对称 bug。
 *   放在这里，nav.js（栈内导航）与 tabs.js（切 Tab）共用同一口径。
 *
 * 【依赖方向】
 *   tabs.js → navDom.js ← nav.js
 *   本文件**不引入** nav.js / tabs.js，避免循环依赖。
 */

/** 主滚动容器（App.vue 的 <main class="main">）；与 standardize 的 .main 契约对应。 */
function mainEl() {
  try {
    return typeof document !== 'undefined' ? document.querySelector('.main') : null;
  } catch (e) {
    return null;
  }
}

/** 读当前主容器滚动位置（切走时记到 Tab 上）。 */
export function readMainScrollTop() {
  const el = mainEl();
  return el ? el.scrollTop : 0;
}

/**
 * 切回 Tab 时回填滚动位置。
 *
 * 【为什么两段 rAF】切回时页面组件可能是刚挂载的（列表页走快照、文档页首次激活），
 *   内容高度在第一次 rAF 时可能还不够高，直接赋值会被截断。留两帧覆盖绝大多数情况。
 *   极长列表首次切回仍可能有几十像素误差 —— 这是会话快照路线的已知代价，已在验收清单登记。
 */
export function restoreScroll(top) {
  const el = mainEl();
  if (!el) return;
  const value = Number.isFinite(top) ? top : 0;
  const apply = () => {
    el.scrollTop = value;
  };
  apply();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(apply);
    });
  }
}

/**
 * 结束上一个页内查找会话（Beta.179/184 原逻辑搬家，行为不变）。
 *
 * 原注释的结论仍然成立且必须保留：
 *   · 查找条开着 → findClose()（复位计数 + 撤掉 .post-main 内的 <mark> 高亮）；
 *   · 查找条没开但仍有残留 <mark>（异常路径）→ postFind.clear() 兜底（幂等）。
 *   · 本函数只在「页面真换了」时触发；当前页按 Ctrl+F/点按钮不经过导航，故不进这里。
 */
export function clearFindOnNavigate() {
  try {
    if (findState.open) findClose();
    else clearFindMarks();
  } catch (e) {
    /* 导航不应因查找清理失败而中断 */
  }
}

/**
 * 应用一次页面切换（同步全局 page/params，可选回填滚动）。
 *
 * ★ 本函数**不归零**：归零仍由 nav.js 的 `_resetScroll()` 负责 ——
 *   standardize 契约明确要求「归零发生在 _applyEntry，且用瞬时非 smooth」。
 *   这里只做「同步 + 回填」，切 Tab 与栈内导航各取所需，不重复实现归零策略。
 */
export function applyPage(entry, opts = {}) {
  store.page = entry.page;
  store.params = { ...(entry.params || {}) };
  if (opts.restore) restoreScroll(opts.scrollTop);
}
