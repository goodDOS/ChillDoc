/**
 * 「字段定义 + 值」→ 表格行 的唯一转换。
 *
 * 为什么单独一个文件：这段映射（code → { name, type, value }，以及"未填不显示"）
 * 原本在 PostView 里写了两遍（详情页 fieldList、历史版本预览 previewFieldList），
 * 加上编辑预览那一段共三处。三处的差异只有"数据从哪来"（落库值 / 快照值 / 表单值），
 * 但过滤口径必须完全一致 —— 否则"预览里的字段"比"查看里的字段"多一条空行，
 * 用户会怀疑预览是不是读了别的数据。
 *
 * ★ 口径：value 为空的字段一律不返回 ★
 *   空字符串、纯空白都算未填。这条是详情页原有的行为，现在成为全站唯一口径。
 *
 * ★ 字段定义已被删除时不静默丢弃 ★
 *   defs 里找不到的 code 用 code 本身当名字、type 留空。历史快照的价值就在于完整，
 *   用户当年填过的字段即使定义后来被删，也必须能看到 —— 只是名字退化成 code。
 */

/**
 * @param {Object} values  { [code]: value }
 * @param {Array}  defs    字段定义 [{ code, name, type, unique_field, ... }]
 * @returns {Array} [{ code, name, type, value, unique_field }]
 */
export function fieldRowsOf(values, defs) {
  const src = values && typeof values === 'object' ? values : {};
  const list = Array.isArray(defs) ? defs : [];
  const out = [];
  for (const code of Object.keys(src)) {
    const raw = src[code];
    const value = raw == null ? '' : String(raw);
    if (value.trim() === '') continue;
    const d = list.find(x => x.code === code);
    out.push({
      code,
      name: d ? d.name : code,
      type: d ? d.type : '',
      value,
      unique_field: !!(d && d.unique_field)
    });
  }
  return out;
}
