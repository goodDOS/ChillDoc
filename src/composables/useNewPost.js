/**
 * 「新建文档」的唯一入口。
 *
 * ============================ 为什么要收敛 ============================
 * 改前有 5 个入口各自 `goto('post', { editing: true })`：
 *   首页按钮 / 分区页按钮 / post:new 命令 / 托盘「新建文档」/ 托盘 IPC。
 * 需求「分区为 0 时不得进入文档编辑页」若逐入口加判断，就是 5 份同样的 if ——
 * 将来新增第 6 个入口（快捷键、右键菜单）必然漏掉一条，于是「有时能进、有时不能」。
 * 故收敛为本模块：所有入口只调 requestNewPost()，规则只有一处。
 *
 * ============================ 无分区时怎么拦 ============================
 * 不是简单 toast 一句就完 —— 用户点「新建文档」的意图是**要有文档**，
 * 直接打发走等于让他自己再找一遍入口。这里做「先建分区，建完自动继续」：
 *   ① 记下本次意图（pending），弹出新建分区弹窗；
 *   ② 分区保存成功 → resumePendingNewPost() 接着进编辑页；
 *   ③ 用户取消弹窗 → cancelPendingNewPost()，意图作废（否则下次随便建个分区
 *      会莫名跳进文档编辑页 —— 那是最难查的一类 bug）。
 *
 * 为什么 pending 存在模块级变量而不是 store：
 *   它是「一次点击的续体」，不参与渲染、不该进响应式状态，也不需要持久化。
 *   进程重启后本来就没有「刚才那次点击」。
 */
import { store, goto, bus, refreshRegions } from '../store';
import { t } from '../i18n';
import { toastWarn } from '../feedback';

/** 待续的新建意图；null 表示没有。 */
let pending = null;

/**
 * 请求新建文档。
 * @param {object} [params] 额外导航参数（regionId / categoryId）
 * @returns {Promise<boolean>} true=已进入编辑页；false=被拦下（已弹出新建分区）
 */
export async function requestNewPost(params = {}) {
  /* 「列表为空」有两种可能：真的一个分区都没有，或刚登录、列表还在路上。
     直接拦会误伤后者（用户点了没反应、反而弹出建分区）—— 故先兜底刷一次再判。
     doLogin 里 store.mode='app' 早于 await bootApp()，这段窗口真实存在。
     仅当列表为空时才多这一次 IPC；正常情况零成本。 */
  if (!store.regions.length) {
    try {
      await refreshRegions();
    } catch (e) {
      /* 刷不出来就按「确实没有分区」处理，下面的拦截仍然正确 */
    }
  }
  /* 分区为 0：不进编辑页。 */
  if (!store.regions.length) {
    pending = { ...params };
    // 文案复用既有的 noRegionGuide（「还没有分区，先新建一个分区…」），
    // 不新造 key：12 种语言里这句话早就有了，语义完全一致。
    toastWarn(t('post.noRegionGuide'));
    bus.emit('region-modal:open', null);
    return false;
  }
  goto('post', { ...params, editing: true });
  return true;
}

/**
 * 分区建好后接着完成刚才那次「新建文档」。
 * 由 App.vue 的 onRegionSaved 调用（分区弹窗保存成功的唯一汇聚点）。
 * @returns {boolean} 是否真的续上了
 */
export function resumePendingNewPost() {
  if (!pending) return false;
  const params = pending;
  pending = null;
  if (!store.regions.length) return false;
  /* 拦截的前提是「当时一个分区都没有」，所以此刻列表里的第一个就是刚建的那个
     （弹窗保存一次即关闭，不存在同一次里连建多个）。带着它进编辑页，
     用户不必在下拉里再选一遍 —— 与托盘入口原先「落到第一个分区」的行为一致，
     那段主进程取值逻辑已随本模块收敛删除。 */
  const regionId = params.regionId || (store.regions[0] && store.regions[0].id) || null;
  goto('post', { ...params, regionId, editing: true });
  return true;
}

/** 用户放弃了这次新建（关掉了分区弹窗）—— 意图作废，绝不留给下一次。 */
export function cancelPendingNewPost() {
  pending = null;
}

/** 是否还有待续意图（App.vue 用它判断弹窗关闭该不该清理）。 */
export function hasPendingNewPost() {
  return !!pending;
}
