import { onBeforeUnmount } from 'vue';

/**
 * 搜索筛选器的「自动搜索」统一实现（Beta.328）。
 *
 * 【用户要求】「所有搜索筛选器都应该自动搜索」——不再需要点「搜索」按钮或按回车。
 *
 * 【为什么防抖，而不是每次输入就发请求】
 *   一个中文词平均 3-6 个字符，逐字发请求等于一次搜索打出 6 次查询；
 *   后端还要跑 LIKE + 分页 + 计数，前端列表会连续重绘 6 次，
 *   滚动位置与焦点都可能被重置。300ms 是「打字停顿」的经验值：
 *   正常连续输入不会触发中间查询，停手即出结果。
 *
 * 【为什么保留 flush】
 *   回车 / 点按钮仍要立即执行，不能等 300ms —— 用户明确按了回车，
 *   再等一等就是"反应慢"。flush 会取消待执行的定时器并立刻跑一次，
 *   不会叠加成两次请求（这正是直接用 setTimeout 最容易踩的坑）。
 *
 * 【为什么有 suspend】
 *   表单回填（初始参数、跳转带入、重置）也会改变绑定的变量，
 *   若不加区分，一次回填会额外打一遍查询，甚至把"重置为空"变成一次空搜索。
 *   调用方在批量赋值前后 suspend(true) / suspend(false) 即可。
 *
 * @param {Function} fn 真正执行搜索的函数
 * @param {{delay?: number}} opts delay 防抖间隔，默认 300ms
 * @returns {{schedule: Function, flush: Function, cancel: Function, suspend: Function}}
 */
export function useAutoSearch(fn, { delay = 300 } = {}) {
  let timer = 0;
  let suspended = false;

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };

  /** 输入变化后延迟执行（连续输入只跑最后一次） */
  const schedule = () => {
    if (suspended) return;
    cancel();
    timer = setTimeout(() => {
      timer = 0;
      fn();
    }, delay);
  };

  /** 立即执行（回车 / 点按钮 / 下拉变更）：先撤掉待执行的那次，避免连发两次 */
  const flush = () => {
    cancel();
    fn();
  };

  /** 暂停（批量回填 / 重置期间），true 时 schedule 与 flush 都不触发 */
  const suspend = v => {
    suspended = !!v;
    if (suspended) cancel();
  };

  // 组件卸载时一定清掉定时器：否则切页后回调仍会执行一次，
  // 打到已卸载组件的 ref 上（列表刷新于看不见的页面，纯属浪费且可能报错）
  onBeforeUnmount(cancel);

  return { schedule, flush, cancel, suspend };
}
