/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 大纲侧栏：从 doc.descendants 派生 heading，纯读数 */
/**
 * 大纲 / 目录（Beta.503）。
 *
 * 【纯读数】从已有 heading（h1–h4，即 level 1–4）派生目录树，不新增文档节点，
 * 因此对 Markdown 导出零影响。点击条目由调用方用 editor.commands.setTextSelection(pos)
 * 跳转——位置 pos 来自节点在 doc 中的真实偏移。
 */
export function buildOutline(doc) {
  if (!doc) return [];
  const out = [];
  doc.descendants((node, pos) => {
    if (node.type && node.type.name === 'heading') {
      out.push({
        level: node.attrs && node.attrs.level ? node.attrs.level : 1,
        text: node.textContent || '',
        pos
      });
    }
    return true;
  });
  return out;
}

/** 从 editor 实例读大纲（调用方在 onUpdate/onCreate 时取） */
export function readOutline(editor) {
  return editor && !editor.isDestroyed ? buildOutline(editor.state.doc) : [];
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 查看态大纲：正文是 renderedHtml 字符串而非 Tiptap doc，用 DOMParser 解析 h1–h4 派生目录（与 buildOutline 同一出参口径，供查看态 computed 实时派生） */
/**
 * 从渲染后的 HTML 字符串派生大纲（查看态用；编辑态仍走 buildOutline(doc)）。
 * index = 该 heading 在**同层级**中的序号，供查看态按 DOM 定位滚动（无 ProseMirror pos）。
 */
export function buildOutlineFromHtml(html) {
  /* DOMParser 是浏览器全局（查看态在渲染进程跑），ESLint 无 DOM env → 显式取全局，避免 no-undef（Beta.506 lint 修复） */
  const Parser = typeof globalThis !== 'undefined' ? globalThis.DOMParser : undefined;
  if (typeof Parser === 'undefined' || !html) return [];
  try {
    const doc = new Parser().parseFromString(String(html), 'text/html');
    const nodes = doc.querySelectorAll('h1, h2, h3, h4');
    const out = [];
    nodes.forEach(node => {
      const level = Number(node.tagName.slice(1)) || 1;
      out.push({ level, text: (node.textContent || '').trim(), index: out.length });
    });
    return out;
  } catch (e) {
    return [];
  }
}
