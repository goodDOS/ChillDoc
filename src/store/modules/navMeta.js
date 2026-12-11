/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 新建：导航项元数据单一来源（图标 + 文案 key + 页面名），三处渲染器只读这张表
 *
 * 【为什么要有这个文件】
 *   此前「导航项长什么样」被抄了三份：`CustomNavModal.vue` 一份、`Sidebar.vue` 一份、
 *   `NavMoreMenu.vue` 又是一份（而且第三份只有 favorites/trash 两项）。后果是真实的用户 bug：
 *   把「局域共享」从一级导航拖进「更多」后，它在侧栏消失（因为已不在 primary），
 *   却也不在「更多」浮层里出现 —— 因为 `NavMoreMenu` 的 `META` 只登记了 favorites/trash，
 *   `.filter(id => META[id])` 把未知 id **静默丢弃**。项就这么凭空蒸发，没有任何报错。
 *
 * 【这一版的结构性保证（不是把缺项补上就完事）】
 *   · 元数据从 `navPrefs.NAV_IDS`（合法项的权威来源）派生校验：任何 NAV_IDS 里的 id
 *     若没在这张表登记，**加载即抛错**（`assertMetaCoverage`），不会退化成「悄悄不显示」。
 *   · 渲染器不再各自持表、不再自己 filter 掉未知 id —— 它们只调 `navItemOf(id)`。
 *     于是「多抄一份表」这件事在结构上没有动机：想加项，改 NAV_IDS + 这张表两处，其余自动跟上。
 *   · 文案 key 存 key 不存译文：切语言即时生效（i18n 规矩），且与 TabBar 的 PAGE_LABELS 同源口径。
 */
import { NAV_IDS } from './navPrefs';

/**
 * 导航项元数据（唯一来源）。
 * - icon：图标名，必须是 `scripts/gen-icons.mjs` 里登记过的键（standardize 会扫）；
 * - key：文案 i18n key，使用时 `t()` 求值，不在模块加载时固化译文；
 * - page：路由页名（`goto()` 的目标，同时是 `data-newtab-page` 的值）。
 *   `more` 不是页面，它是浮层入口，故没有 page —— 由渲染器按「按钮开浮层」特判。
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 元数据唯一来源：原先 Sidebar / NavMoreMenu / CustomNavModal 各抄一份
const META = Object.freeze({
  home: { icon: 'home', key: 'shell.navHome', page: 'home' },
  taxonomy: { icon: 'layers', key: 'shell.navTaxonomy', page: 'taxonomy' },
  posts: { icon: 'stack', key: 'shell.navPosts', page: 'posts' },
  lanshare: { icon: 'lan-share', key: 'shell.navLanShare', page: 'lanshare' },
  more: { icon: 'grip', key: 'common.more', page: '' },
  favorites: { icon: 'star', key: 'shell.favTitle', page: 'favorites' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页元数据：tune 图标（与设置页 settings 区分），key 走 shell.navTools */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 图标 tune→wrench（扳手）：用户「工具页图标用锤子或扳手」，联网对齐 wrench 是通用工具菜单标准中性符号（hammer 偏 build/repair），单 path 描边小尺寸更稳 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · wrench→hammer（锤子）：用户「工具图标改为锤子」，按指名执行；图标名单一来源仍是 gen-icons 清单 */
  tools: { icon: 'hammer', key: 'shell.navTools', page: 'tools' },
  trash: { icon: 'trash', key: 'shell.navTrash', page: 'trash' }
});

/**
 * 覆盖性自检：NAV_IDS 里每一项都必须有元数据。
 * 这是「结构性不变量」而非手抄计数 —— 新增导航项时忘了登记，这里直接抛错，
 * 而不是让它在界面上消失（正是本轮用户报的那个 bug 的形态）。
 */
/* 说明：两处报错文案用英文 —— standardize 契约要求「模板/脚本内零汉字」，
   而抛错是运行期字符串（不是注释），写中文会直接报红。 */
export const META_IDS = Object.freeze(Object.keys(META));
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 正向自检：NAV_IDS 每一项都必须在 META 里登记，缺一个就抛错（把「静默消失」变成「启动即炸」）
for (const id of NAV_IDS) {
  if (!META[id]) {
    throw new Error(`[navMeta] nav item "${id}" has no metadata: register it in src/store/modules/navMeta.js (otherwise it silently disappears from both the sidebar and the More popup)`);
  }
}
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 反向自检：META 里不许出现 NAV_IDS 之外的 id（防两处漂移）
for (const id of META_IDS) {
  if (!NAV_IDS.includes(id)) {
    throw new Error(`[navMeta] metadata id "${id}" is not in navPrefs.NAV_IDS: either add it to NAV_IDS or drop it from this table`);
  }
}

/** 取某一项的元数据；未知 id 返回 null（调用方决定如何处理，绝不静默假装存在） */
export function navMetaOf(id) {
  return META[id] || null;
}

/** 是否是可以 goto 的页面项（`more` 是浮层入口，不是页面） */
export function isNavPage(id) {
  return Boolean(META[id] && META[id].page);
}
