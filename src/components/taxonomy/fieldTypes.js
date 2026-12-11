/**
 * 自定义字段的六种类型：值 → i18n key。
 *
 * 【为什么单独一份】字段编辑弹窗（类型下拉）与字段列表（类型列）原来各写一份
 * 逐字相同的 6 条映射。分叉的后果是「弹窗里叫『多行文本』、列表里叫别的」——
 * 用户会以为是两种类型。收成一份，两处 import。
 *
 * 顺序即下拉顺序（Object.keys 的插入序）。
 *
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 从 FieldModal 与 Taxonomy 两处重复映射合并（6 条逐字相同） */
export const FIELD_TYPE_KEYS = {
  text: 'taxonomy.fieldTypeText',
  textarea: 'taxonomy.fieldTypeTextarea',
  number: 'taxonomy.fieldTypeNumber',
  date: 'taxonomy.fieldTypeDate',
  select: 'taxonomy.fieldTypeSelect',
  url: 'taxonomy.fieldTypeUrl'
};
