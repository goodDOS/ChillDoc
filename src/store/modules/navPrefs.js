import { store } from './state';
import { A } from '../../api';

/**
 * 侧栏导航布局（Beta.399）。
 *
 * 【为什么从「一个顺序数组」改成「两个分组数组」】
 *   Beta.397 存的是扁平 `nav.menuOrder`，只能表达「谁排在谁前面」，无法表达
 *   「这一项属于侧栏还是属于更多浮层」。于是那个顺序**没有任何地方消费** ——
 *   弹窗里拖完，侧栏一动不动，用户看到的就是「拖拽无效」。
 *   Beta.399 起布局是 `{ primary: [...], more: [...] }`：
 *     · primary = 侧栏可见项（含 more 入口本身）
 *     · more    = 「更多」浮层里的项
 *   跨组拖动 = 改变项的归属，侧栏与浮层同时跟着变，拖拽才真的「有效」。
 *
 * 【两条硬不变量（normalizeLayout 每次读都强制）】
 *   ① home 永远在 primary[0]：用户原话「除首页不可移动外，其它可跨区域移动」。
 *      「不可移动」若只靠 UI 禁拖，手改库 / 旧数据照样能破坏，故读写两侧都夹住。
 *   ② more 入口永远在 primary：它是浮层容器的入口，被拖进 more 组就等于
 *      「把打开抽屉的把手锁进抽屉里」，浮层再也打不开。
 *
 * 【为什么落 settings 不用 localStorage】
 *   与 postList 同一个坑：file:// 下 localStorage 被沙盒禁用，写入静默失败、
 *   重启回到默认（Beta.335 searchHistory 踩过）。落账户 settings 还顺带满足
 *   「换账户各排各的」。
 */
export const KEY_NAV_LAYOUT = 'nav.layout';

/** 固定首位、不可移动 */
export const LOCKED_FIRST = 'home';
/** 浮层入口：可在 primary 内换位置，但不可进 more 组 */
export const MORE_ID = 'more';

/** 全部合法导航项（两份分组的并集；新增导航项时改这一处 + 默认布局） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 新增 tools 导航项（工具页：MCP + 网站导出） */
export const NAV_IDS = ['home', 'taxonomy', 'posts', 'lanshare', 'more', 'favorites', 'tools', 'trash'];

/** 各项「没被用户移动过」时的默认归属 */
const DEFAULT_GROUP = {
  home: 'primary',
  taxonomy: 'primary',
  posts: 'primary',
  lanshare: 'primary',
  more: 'primary',
  favorites: 'more',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页归入 more 组（非高频，与收藏夹/回收站同组） */
  tools: 'more',
  trash: 'more'
};

/** 默认布局（恢复默认顺序 = 回到它） */
export function defaultLayout() {
  return {
    primary: ['home', 'taxonomy', 'posts', 'lanshare', 'more'],
    more: ['favorites', 'tools', 'trash']
  };
}

/**
 * 把任意输入清洗成合法布局。规则顺序即优先级：
 *   ① 只认 NAV_IDS 里的 id，非字符串 / 未知 id / 重复（跨组重复也算）一律丢弃；
 *   ② home 强制进 primary 且排第一（从 more 组里拽回来）；
 *   ③ more 强制进 primary（从 more 组里拽回来，追加到末尾——无法还原它原来的位置，
 *      但「入口不能消失」比「保住一个位置」重要）；
 *   ④ 缺项的按默认归属补到对应组末尾（新增导航项不会在侧栏「消失」）。
 *
 * @param {unknown} saved 存下来的布局（可能是任何脏数据）
 * @returns {{primary: string[], more: string[]}}
 */
export function normalizeLayout(saved) {
  const src = saved && typeof saved === 'object' ? saved : {};
  const known = new Set(NAV_IDS);
  const seen = new Set();
  const take = (list) => {
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const id = typeof raw === 'string' ? raw : '';
      if (!id || !known.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  };

  /* ★ home 与 more 入口的「去重」要在过滤阶段就完成，且**必须手动登记进 seen**。
   *   反例（本函数改版前的真实 bug）：`take()` 已把 home 记进 seen，
   *   下一行又无条件 `[LOCKED_FIRST, ...primary]` —— 于是只要存过的数据里
   *   primary 含 home，输出就是 ['home', 'home', ...]，侧栏出现两个「首页」。
   *   正确做法：把这两个受控 id 先剔出候选、稍后各自精确插入一次。 */
  const controlled = new Set([LOCKED_FIRST, MORE_ID]);
  const rest = list =>
    take(list).filter(id => {
      if (!controlled.has(id)) return true;
      /* 受控项在任一位置出现都被吞掉（它们的位置由函数决定，不由存档决定） */
      return false;
    });

  const primaryRest = rest(src.primary);
  const moreRest = rest(src.more);

  /* ② home 恒第一；③ more 入口补到 primary 末尾（无法还原它原来的位置，
   *    但「入口不能消失」比「保住一个位置」重要）。 */
  const primary = [LOCKED_FIRST, ...primaryRest];

  // ④ 补缺项：新增导航项不会在界面上「消失」
  for (const id of NAV_IDS) {
    if (controlled.has(id) || seen.has(id)) continue;
    seen.add(id);
    if (DEFAULT_GROUP[id] === 'more') moreRest.push(id);
    else primary.push(id);
  }
  primary.push(MORE_ID);

  return { primary, more: moreRest };
}

/**
 * 移动一项到目标分组的指定下标。
 *
 * @param {{primary:string[],more:string[]}} layout 当前布局
 * @param {string} id 被移动的项
 * @param {'primary'|'more'} toGroup 目标分组
 * @param {number} toIndex 落点：**被拖到的那一行在下标列表里的位置**（摘除前的下标，即
 *        `v-for` 拿到的 index）。向后拖时与目标行交换；向前拖时插到目标行之前；
 *        越界夹到组末。
 * @returns {{primary:string[],more:string[]}} 新布局；不可移动时返回清洗后的原布局
 */
export function moveItem(layout, id, toGroup, toIndex) {
  const cur = normalizeLayout(layout);
  if (!NAV_IDS.includes(id)) return cur;
  /* 用户原话「除首页不可移动外」——首页连落点都不该变。 */
  if (id === LOCKED_FIRST) return cur;
  /* 「更多」是浮层入口，不能把自己藏进浮层里。 */
  if (id === MORE_ID && toGroup === 'more') return cur;

  /* 目标组：非法值一律当 primary（弹窗只传 'primary'|'more'，但库里的脏数据可能给出别的） */
  const group = toGroup === 'more' ? 'more' : 'primary';

  // 先摘
  const next = { primary: cur.primary.filter(x => x !== id), more: cur.more.filter(x => x !== id) };
  const list = next[group];

  let at = Number.isFinite(Number(toIndex)) ? Math.round(Number(toIndex)) : list.length;
  /* 同组落点修正（本函数最易错的一处，逐字说明）。
   *
   * 约定：toIndex = 用户拖到的那一行的下标（`v-for` 的 index，**摘除前**的列表）。
   * 语义「拖到哪一行就占哪一行」：
   *   向后拖到第 j 行 → 与那一行交换（占它的位置）；
   *   向前拖到第 j 行 → 插到它前面（把它顶下去）。
   *
   * 摘掉自己后，自己之后的元素整体前移一位：
   *   目标行的新下标 = j - 1（当 j > fromIndex）。
   *   · 向后拖：「交换」= 插到目标行**之后** → 落点 = (j - 1) + 1 = j = 原 at，**不减**；
   *   · 向前拖：目标行未移位 → 「插到它前面」= j = 原 at，**也不减**。
   * 两种情况落点都等于原 at，所以这里唯一的修正是「拖回自己那一行」：
   *   j === fromIndex 时摘除后再按 j 插回，结果与原布局等价（无需特殊处理）。
   *
   * ★ 反例（本函数改版前的一版）：无条件 `if (fromIndex < at) at -= 1`。
   *   那条式子把「摘除后位移」和「插到目标前/后」两件事各算了一半，
   *   于是向后拖与目标行交换变成了「插到目标行前面」= 原地不动 ——
   *   表现正是用户报的「往下拖没反应」。
   * ★ 变异记录：把下面这一行改成 `at -= 1`（去掉 `<` 判据的等价写法），
   *   `拖到第 4 行应落在第 4 位` 立刻变红（taxonomy 会停在 posts 前面）。 */
  at = Math.max(0, Math.min(at, list.length));
  /* 首页固定第一：primary 里任何落点都不能插到它前面。
   * ★ 与 normalizeLayout 的「home 恒首位」是同一条不变量的两个入口 ——
   *   只在这里夹不够（手改库可绕过），只在那里夹也不够（落点会先错再被纠正，
   *   用户看到的仍是「拖到最上面却回到第二」）。两边都夹。 */
  if (group === 'primary' && at === 0) at = 1;

  list.splice(at, 0, id);
  return normalizeLayout(next);
}

/**
 * 移动到「槽位」——拖拽专用，比 moveItem 多一档落点精度。
 *
 * @param {{primary:string[],more:string[]}} layout 当前布局
 * @param {string} id 被移动的项
 * @param {'primary'|'more'} toGroup 目标分组
 * @param {number} slot 落点 = 目标行的**原下标** + 落在该行上半 ? 0 : 1。
 *        即「插到该行之前」或「插到该行之后」，以摘除前的列表下标表示。
 *        传 list.length 表示落到组末。
 *
 * 【为什么另起一个函数，而不是继续用 moveItem】
 *   moveItem 的语义是「拖到哪一行就占哪一行」（只有一个落点），
 *   于是目标行的上半与下半对应同一个结果。实测（Beta.362 修复前）：
 *     · 在目标行下方 1/3 处松手，drop 根本不触发 —— 用户以为「拖不动」；
 *     · 在目标行上边框外 4px 松手，项会多跑一格。
 *   槽位模型把每一行拆成「前/后」两个落点，行与行之间不再有死区：
 *   在 A、B 之间的任何位置松手，结果都在 A 与 B 之间。
 *
 * 与 moveItem 的差异只在「向后拖一格的交换」表达方式：moveItem 用「占位」，
 * 这里用「插到之后」，落点更贴近指针，但两者都不改不变量（home 首位 / more 入口）。
 */
export function moveToSlot(layout, id, toGroup, slot) {
  const cur = normalizeLayout(layout);
  if (!NAV_IDS.includes(id)) return cur;
  if (id === LOCKED_FIRST) return cur;
  if (id === MORE_ID && toGroup === 'more') return cur;

  const group = toGroup === 'more' ? 'more' : 'primary';
  const fromGroup = cur.primary.includes(id) ? 'primary' : 'more';
  const fromIndex = cur[fromGroup].indexOf(id);

  // 摘除自己
  const next = { primary: cur.primary.filter(x => x !== id), more: cur.more.filter(x => x !== id) };
  const list = next[group];

  /* slot 的含义：**摘除前**目标列表里的插入边界下标。
   * 例：primary = [home, taxonomy, posts, lanshare, more]，拖 taxonomy 到 posts 之后：
   *   posts 摘除前下标 = 2 → 「之后」边界 = 3。
   *
   * 换算到摘除后的列表：自己若原本在这个边界之前，摘掉后一切后移一位，边界要 -1。
   * 判据用 **fromIndex < slot**（严格小于）：
   *   · fromIndex=1、slot=3（posts 之后）→ 1<3 成立，at=2 ✓（posts 摘除后在下标 1，插到其后再 +1 = 2）
   *   · fromIndex=1、slot=1（插到自己原位之前）→ 1<1 不成立，at=1 ✓（原地不动）
   *   · fromIndex=1、slot=2（插到 posts 之前）→ 1<2 成立，at=1 ✓（原地不动，正确）
   * ★ 反例（本函数上一版）：改用 fromIndex <= at 或对「之后」再额外减 1，
   *   都会让「拖到目标行下半部」变成原地不动 —— 用户看到的就是「拖了没反应」。 */
  let at = Number.isFinite(Number(slot)) ? Math.round(Number(slot)) : list.length;
  if (fromGroup === group && fromIndex >= 0 && fromIndex < at) at -= 1;

  at = Math.max(0, Math.min(at, list.length));
  // 首页固定首位：任何落点都不能插到它前面（与 normalizeLayout 双夹）
  if (group === 'primary' && at === 0) at = 1;

  list.splice(at, 0, id);
  return normalizeLayout(next);
}

/** 当前账户已保存的布局（未保存过返回默认布局） */
export function loadNavLayout() {
  const raw = (store.settings || {})[KEY_NAV_LAYOUT];
  return normalizeLayout(raw);
}

/**
 * 保存布局：先同步回内存 settings（同一会话内再次读到的就是新值，
 * 与 postList 的 flush 同口径），再 fire-and-forget 落库。
 * 写失败不打断用户 —— 只读库 / 关闭中都可能失败，内存态仍可用。
 */
export function saveNavLayout(layout) {
  const clean = normalizeLayout(layout);
  store.settings[KEY_NAV_LAYOUT] = clean;
  try {
    const p = A.setSetting({ k: KEY_NAV_LAYOUT, v: clean });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {
    /* 库关闭中 / 只读：内存态仍可用 */
  }
  return clean;
}

/** 恢复默认：写回默认布局 */
export function resetNavLayout() {
  return saveNavLayout(defaultLayout());
}
