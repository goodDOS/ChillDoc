import { onMounted, onBeforeUnmount } from 'vue';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 「下一个可选索引」的算法抽到 menuIndex.js（纯函数，可直接用例验证）
import { nextMenuIndex } from './menuIndex';

/**
 * 菜单式浮层的公共行为：键盘导航 + 关闭时机 + 监听器生命周期。
 *
 * 为什么抽：ContextMenu、侧栏「更多」、用户菜单三个组件原来各有一份 moveHighlight /
 * onDocKey / onDocMouseDown / onMounted 监听注册，逻辑同构但**细节已分叉** ——
 * 例如只有右键菜单对 Tab 调了 preventDefault，另两个没有；三处的跳过判据也各写一遍
 * （右键菜单跳 disabled+sep，另两个只跳 sep）。改一处忘两处是必然的。
 *
 * 这里只做「菜单」这一种语义，不试图兼容 Dropdown（它有自己的滚动定位与焦点归还）。
 *
 * @param {object} opts
 * @param {() => boolean} opts.isOpen        当前是否展开
 * @param {() => Array} opts.items           菜单项数组
 * @param {import('vue').Ref<number>} opts.highlight  高亮索引（-1 = 无）
 * @param {(item: any) => boolean} opts.isSelectable 该项能否被高亮 / 执行
 * @param {(index: number) => void} opts.onActivate   Enter / 点击时执行高亮项
 * @param {() => void} opts.onClose          请求关闭
 * @param {import('vue').Ref} opts.panelRef  面板根元素（判断「点在面板内」）
 * @param {(target: EventTarget) => boolean} [opts.isInside] 额外算作内部的目标（触发按钮等）
 * @param {boolean} [opts.preventTab=false]  Tab 是否阻止默认（右键菜单要，普通菜单不要）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 三份菜单浮层（ContextMenu / NavPopupMenu / UserMenu）各写一遍「方向键移动 + Enter 执行 + Esc/Tab 关闭 + 外点关闭 + 滚轮/resize 关闭 + 四监听器注册注销」，抽成这一份，差异改为显式参数 */
export function usePopupMenu({
  isOpen,
  items,
  highlight,
  isSelectable,
  onActivate,
  onClose,
  panelRef,
  isInside,
  preventTab = false
}) {
  function move(delta) {
    const next = nextMenuIndex(items(), highlight.value, delta, isSelectable);
    if (next >= 0) highlight.value = next;
  }

  function onKey(e) {
    if (!isOpen()) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlight.value >= 0) onActivate(highlight.value);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      // Escape 无浏览器默认动作；Tab 的默认动作是移动焦点。
      // 右键菜单（编辑器内）要拦住 Tab，普通浮层放行让焦点自然离开。
      if (e.key === 'Escape' || preventTab) e.preventDefault();
      onClose();
    }
  }

  function onDocMouseDown(e) {
    if (!isOpen()) return;
    if (panelRef.value && panelRef.value.contains(e.target)) return;
    if (isInside && isInside(e.target)) return;
    onClose();
  }

  function onWheel() {
    if (isOpen()) onClose();
  }

  function onResize() {
    if (isOpen()) onClose();
  }

  onMounted(() => {
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocMouseDown, true);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', onResize);
  });
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('mousedown', onDocMouseDown, true);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('resize', onResize);
  });

  return { move, onKey, onDocMouseDown };
}
