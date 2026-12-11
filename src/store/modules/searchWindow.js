/**
 * 独立全局搜索窗口的前端状态与动作（Beta.348 第十六节）。
 *
 * 检索内容已迁到独立 BrowserWindow，主窗口不再把 search 当成一个页面。
 * 这里只管「窗口开没开」与「怎么开」两件事：
 *   - searchWindowOpen：由主进程 search:windowState 推送，供侧栏点亮搜索项；
 *   - openSearchWindow：所有「打开搜索」入口的唯一转发点（nav.goto('search') 走这里）。
 *
 * ★ 为什么状态由主进程推、而不是本地 toggle ★
 *   窗口可以被标题栏 X 关掉、被登出关掉、也可能创建失败；只有主进程的
 *   closed 事件是准确的「关了」。本地乐观置 true 只用于点开瞬间的高亮反馈，
 *   最终以推送为准，不会出现「窗口早关了、侧栏还亮着」。
 */
import { ref } from 'vue';
import { A } from '../../api';

/** 独立搜索窗口是否打开（响应式，侧栏搜索项 active 态读它）。 */
export const searchWindowOpen = ref(false);

/**
 * 打开 / 聚焦独立搜索窗口。
 * 参数只透传给主进程，由 window.cleanSearchParams 清洗，渲染层不信任自己的入参。
 */
export async function openSearchWindow(params = {}) {
  searchWindowOpen.value = true;
  try {
    await A.searchWindowOpen(params || {});
  } catch (e) {
    /* 创建失败（如索引库未就绪）：乐观高亮必须**回滚**。
     * 主进程若在创建阶段就抛错，不会走到 search:windowState(true)，也不会有
     * closed 事件来复位 —— 只置 true 不复位，侧栏搜索项就会永久亮着，
     * 而窗口根本不存在。 */
    searchWindowOpen.value = false;
    return false;
  }
  return true;
}

/** 订阅主进程推送的窗口开关状态；App.vue 挂载时调用一次。 */
export function installSearchWindowState() {
  if (!A.onSearchWindowState) return;
  A.onSearchWindowState(d => {
    searchWindowOpen.value = !!(d && d.open);
  });
}
