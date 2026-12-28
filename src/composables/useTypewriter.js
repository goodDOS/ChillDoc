/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 打字机模式：光标所在行恒定居中，纯滚动不改文档 */
/**
 * 打字机模式（Typewriter Mode，Beta.503）。
 *
 * 【权威定义】打字时滚动正文，让光标所在行固定在屏幕垂直中央；眼睛停在原地，
 * 刚写的段落就在上方，不丢思路（Typora / TypeTak 官方定义）。
 *
 * 【为什么是纯视图】只调整编辑区 scrollTop，不写 editor 文档、不产出 HTML，
 * 因此对 Markdown 导出零影响，也不触发脏标记 / 自动保存（与 Beta.502 解耦）。
 *
 * 【性能】selection 变化高频，用 requestAnimationFrame 合并到每帧一次；
 * 光标已在中间容差带内时不滚动，避免逐字符输入时的持续微抖。
 *
 * @param {import('vue').Ref} editorRef Tiptap editor 实例 ref
 * @param {Function} isEnabled 返回是否开启的 getter（响应式）
 * @param {Function} getScroller 返回滚动容器 DOM（.editor-area）
 */
import { watch } from 'vue';

const CENTER_TOLERANCE_PX = 8;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 打字机模式主入口，挂 selection 监听居中光标行 */
export function useTypewriter(editorRef, isEnabled, getScroller) {
  let rafId = 0;

  function centerCaret() {
    rafId = 0;
    const editor = editorRef.value;
    const scroller = getScroller && getScroller();
    if (!editor || !scroller || !isEnabled() || !editor.isEditable) return;
    const sel = editor.state.selection;
    if (!sel || sel.empty === false) return; // 拖选时不居中，避免与用户选区滚动冲突
    let y;
    try {
      y = editor.view.coordsAtPos(sel.from).top;
    } catch {
      return;
    }
    const box = scroller.getBoundingClientRect();
    const center = box.top + box.height / 2;
    const delta = y - center;
    if (Math.abs(delta) <= CENTER_TOLERANCE_PX) return;
    scroller.scrollTop += delta;
  }

  function schedule() {
    if (!isEnabled()) return;
    if (rafId) return;
    rafId = window.requestAnimationFrame(centerCaret);
  }

  let attached = false;
  function attach() {
    const editor = editorRef.value;
    if (editor && !editor.isDestroyed && !attached) {
      editor.on('selectionUpdate', schedule);
      attached = true;
    }
  }

  function detach() {
    const editor = editorRef.value;
    if (editor && !editor.isDestroyed && attached) {
      editor.off('selectionUpdate', schedule);
      attached = false;
    }
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // 开关切换时挂/摘监听，关闭即完全停止（不改当前滚动位置）
  watch(isEnabled, on => (on ? attach() : detach()), { immediate: true });

  return { attach, detach, schedule };
}
