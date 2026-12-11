'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建「确认对象标识」：
 * 把 AI 传来的 (entity, id) 翻成人能看懂的一句话，供确认框显示「它到底要删什么」。
 *
 * 【为什么单独一个模块】
 *   确认框要显示标题，AI 工具要标「已删除 <标题>」，审计要记被删对象 —— 三处都要同一句描述。
 *   若各自拼一遍，改一处文案就会三处不一致，且很容易有一处忘了处理「对象已不存在」。
 *   这里是唯一出口。
 *
 * 【为什么查不到时返回 null 而不是抛错】
 *   restore_version 的「对象」是 postId，而失败原因可能是 versionId 不存在 ——
 *   这些业务校验仍留在各自工具里（各自的错误文案更准确）；本模块只负责描述，不负责判定。
 *   查不到就如实说「找不到」，让确认框照常显示（人可以选择拒绝）。
 */
const db = require('../db');

/** 各实体「用什么函数取标题」。键与 tools-write 里 consumeConfirm 的 entity 一一对应 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 七类实体的标题读取表（与 consumeConfirm 的 entity 一一对应） */
const READERS = {
  post: id => {
    const p = db.getPostRaw(id);
    return p ? String(p.title || '') : '';
  },
  region: id => {
    const rows = db.listRegions() || [];
    const r = rows.find(x => String(x.id) === String(id));
    return r ? String(r.name || '') : '';
  },
  category: id => {
    const rows = db.listCategories() || [];
    const r = rows.find(x => String(x.id) === String(id));
    return r ? String(r.name || '') : '';
  },
  tag: id => {
    const rows = db.listTags() || [];
    const r = rows.find(x => String(x.id) === String(id));
    return r ? String(r.name || '') : '';
  },
  field: id => {
    const rows = db.listFieldDefs() || [];
    const r = rows.find(x => String(x.id) === String(id));
    return r ? String(r.label || r.key || '') : '';
  },
  note: id => {
    const n = (db.listNotes() || []).find(x => String(x.id) === String(id));
    return n ? String(n.content || '').slice(0, 80) : '';
  },
  reminder: id => {
    const r = (db.listReminders() || []).find(x => String(x.id) === String(id));
    /* 提醒本身没有名字，用「宿主标题 + 提醒说明」拼一句人能认出来的话 */
    if (!r) return '';
    const host = String(r.entity_type === 'post' ? r.post_title || '' : r.note_content || '').slice(0, 60);
    const memo = String(r.note || '').slice(0, 40);
    return `${host}${memo ? ' · ' + memo : ''}`;
  }
};

/**
 * 描述一个即将被确认的对象。
 * @param {string} entity post / region / category / tag / field / note / reminder
 * @param {number|string} id
 * @returns {{entity:string, id:string, title:string, found:boolean}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：实体标题唯一来源（确认框/工具回执/审计共用） */
function describe(entity, id) {
  const key = String(entity || '');
  const sid = String(id == null ? '' : id);
  const reader = READERS[key];
  let title = '';
  if (reader) {
    try {
      title = String(reader(id) || '').trim();
    } catch (e) {
      title = '';
    }
  }
  return { entity: key, id: sid, title: title.slice(0, 120), found: !!title };
}

module.exports = { describe, READERS };
