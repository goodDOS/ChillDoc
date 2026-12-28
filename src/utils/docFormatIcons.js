/**
 * 文档导出格式 → 图标名的单一来源。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 新建。
 *   用户原话：「应当使用对应格式图标」——导出菜单里 Markdown / PDF 两项原本各写一枚
 *   「一张白纸」（file-text / file），14px 下彼此不可辨；更要紧的是**这个对应关系写了两份**：
 *   ShareMenu 的 ACTIONS 一份、设置页 DataSection 的模板一份，形状各自漂移也不会有任何地方报错。
 *   故把「格式 → 图形」收敛到这里，两处 import 同一份；换图标只改这一个对象。
 *
 * 为什么不含「文档包」：文档包是容器（.chilldocpack 整包），不是文档格式。
 *   菜单里它用 folder、设置页里它用 upload（导出动作方向），两处语义本就不同，
 *   硬塞进同一张映射表反而会强迫其中一处用错形。
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 格式→图形单一来源：两处调用点原先各写一枚白纸，此处一次定义、双方 import
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · txt 纯文本格式加入图标单一来源（file-text = 无标记纯文本） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · stdmd（标准 Markdown）加入单一来源：同为 Markdown 文档格式，沿用 file-markdown */
export const DOC_FORMAT_ICON = {
  md: 'file-markdown',
  txt: 'file-text',
  pdf: 'file-pdf',
  stdmd: 'file-markdown'
};
