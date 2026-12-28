/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 字数/段落统计：只读 editor 文档，单一字符口径 */
/**
 * 字数 / 段落统计（Beta.503）。
 *
 * 【口径】纯读数，绝不写回文档——对 Markdown 导出零影响，不触发脏标记。
 * 字符数：editor.getText() 去空白后的长度（中英统一按字符，避免中英双口径争议）。
 * 段落数：doc 顶层 paragraph + heading 节点数（空段落不计）。
 */
export function countWriting(doc, plainText) {
  if (!doc) return { chars: 0, paragraphs: 0 };
  const text = plainText || doc.textContent || '';
  const chars = text.replace(/\s/g, '').length;
  let paragraphs = 0;
  doc.descendants(node => {
    if (node.type && (node.type.name === 'paragraph' || node.type.name === 'heading') && node.content && node.content.size > 0) {
      paragraphs += 1;
    }
    return true;
  });
  return { chars, paragraphs };
}

/** 从 editor 实例读当前统计（调用方在 onUpdate/onCreate 时取） */
export function readStats(editor) {
  if (!editor || editor.isDestroyed) return { chars: 0, paragraphs: 0 };
  return countWriting(editor.state.doc, editor.getText());
}
