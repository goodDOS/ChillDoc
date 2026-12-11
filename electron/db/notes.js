'use strict';
/**
 * 便签：CRUD（列表返回由 save/delete 复用）
 * 依赖 core 的查询助手与审计。
 */
const core = require('./core');

const { all, run, insert, audit, persist, nowIso } = core;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 写入闸门统一取 core.guardWrite */
const { guardWrite } = core;

function listNotes() {
  return all('SELECT * FROM notes ORDER BY sort,id');
}
function saveNote(p, userId, opts) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建/修改便签属写入，首行过闸 */
  guardWrite(opts);
  const content = String(p.content || '').slice(0, 2000);
  const color = /^#[0-9a-fA-F]{6}$/.test(p.color || '') ? p.color : '#ffe58f';
  if (p.id) {
    run('UPDATE notes SET content=?,color=?,updated_at=? WHERE id=?', [content, color, nowIso(), p.id]);
  } else {
    const newId = insert('INSERT INTO notes(content,color,sort,created_at,updated_at) VALUES(?,?,?,?,?)', [
      content,
      color,
      parseInt(p.sort || 0, 10) || 0,
      nowIso(),
      nowIso()
    ]);
    audit(userId, '新建便签', 'note', newId, {});
  }
  persist();
  return listNotes();
}
function deleteNote(id, userId, opts) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 删除便签属写入，首行过闸 */
  guardWrite(opts);
  run('DELETE FROM notes WHERE id=?', [id]);
  /* ★ Beta.398：级联清掉这条便签的提醒 ★
   * 不删的话日程卡会留下一条「提醒：<已删除便签的正文>」，
   * 点进去找不到任何东西 —— 提醒是宿主的一次性事件，宿主没了它就没有意义。 */
  // 直接 require 提醒模块：core 只是「查询助手 + schema」，提醒的 CRUD 不在它身上
  require('./reminders').deleteRemindersFor('note', id);
  audit(userId, '删除便签', 'note', id, {});
  persist();
  return listNotes();
}

module.exports = {
  listNotes,
  saveNote,
  deleteNote
};
