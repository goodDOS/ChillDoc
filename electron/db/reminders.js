'use strict';
/**
 * 时间提醒（Beta.398）：文档与便签共用的「到点提醒一次」。
 *
 * 【为什么独立成表而不是给 posts/notes 加列】
 *   见 core.js 里 reminders 建表处的注释：post:save 是整条覆盖式保存，
 *   加列会被保存链路冲掉；fired_at 这种运行态也不属于文档内容。
 *
 * 【为什么标题要联表取】
 *   日程卡要显示「提醒的是什么」。标题只在 posts.title / notes.content 里，
 *   若渲染层再逐条去取，就要 N 次 IPC；联表一次带回来最省，也让「标题为空」
 *   的兜底只在一处。
 *
 * 【为什么时间比较用字符串】
 *   remind_at 是定长的 'YYYY-MM-DD HH:MM:SS'，字典序即时间序，可直接 <= 比较，
 *   不必进 SQLite 的 datetime() 解析 —— 后者对格式异常会静默返回 NULL，
 *   边界数据会变成「永远不触发」且没有任何报错。
 *
 * 【为什么软删除不物理清提醒（Beta.418）】
 *   提醒配置（时间/备注）属于用户设定，宿主只是暂时进了回收站，不是永远没了。
 *   若在软删除时 DELETE 掉，恢复时便无数据可复原。改为记录常驻、查询按宿主状态过滤，
 *   「已删来源不显示」与「恢复后自动回来」都成为查询的派生结果，不需要任何恢复逻辑。
 */
const core = require('./core');

const { all, run, insert, audit, persist, nowIso } = core;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 写入闸门统一取 core.guardWrite */
const { guardWrite } = core;

/** 便签没有标题，取正文前 N 字代标题；空内容时返回空串，由渲染层回退「便签」文案 */
const NOTE_TITLE_LEN = 40;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 活跃来源判据抽为单一 SQL 常量，两处查询共用，避免隐藏/弹窗口径分叉 */
/**
 * 活跃来源判据：提醒只对「宿主仍存在且未进回收站」的记录生效。
 * ★ 单一来源 ★ listReminders 与 listDueReminders 共用这一段。
 * 判据从实体类型派生（post 看 deleted_at / note 看行存在），不硬编码任何 ID。
 */
const ACTIVE_SOURCE_SQL = `((r.entity_type='post' AND p.id IS NOT NULL AND p.deleted_at IS NULL)
   OR (r.entity_type='note' AND n.id IS NOT NULL))`;

/**
 * 全量提醒（按时间升序），带宿主的可读标题。
 * 已触发（fired_at 非空）的也返回 —— 日程卡要区分「今天」与「已提醒」，
 * 是否展示由渲染层决定，不在这里替它裁剪。
 * 只返回活跃来源的提醒：进回收站的文档被过滤，恢复后自动重新出现。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 日程列表查询接入活跃来源判据（回收站隐藏 / 恢复自动回来） */
function listReminders() {
  const rows = all(
    `SELECT r.id, r.entity_type, r.entity_id, r.remind_at, r.fired_at, r.note, r.created_at,
            p.title AS post_title, n.content AS note_content
       FROM reminders r
       LEFT JOIN posts p ON r.entity_type='post' AND p.id = r.entity_id
       LEFT JOIN notes n ON r.entity_type='note' AND n.id = r.entity_id
      WHERE ${ACTIVE_SOURCE_SQL}
      ORDER BY r.remind_at ASC, r.id ASC`
  );
  return rows.map(r => {
    const title =
      r.entity_type === 'post'
        ? r.post_title || ''
        : String(r.note_content || '').trim().slice(0, NOTE_TITLE_LEN);
    return {
      id: r.id,
      entity_type: r.entity_type,
      entity_id: r.entity_id,
      remind_at: r.remind_at,
      fired_at: r.fired_at,
      note: r.note || '',
      title,
      created_at: r.created_at
    };
  });
}

/**
 * 一个实体只保留一条提醒（产品口径：用户选的是「这个文档/便签何时提醒我」，
 * 不是待办清单）。已存在则改期，**同时清空 fired_at** —— 改了时间就该重新提醒，
 * 否则「弹过一次后再改到明天」会永远不响，而且没有任何提示。
 */
function saveReminder(p, userId, opts) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建/修改提醒属写入，首行过闸 */
  guardWrite(opts);
  const type = p.entityType === 'note' ? 'note' : 'post';
  const entityId = parseInt(p.entityId, 10) || 0;
  const remindAt = String(p.remindAt || '').trim();
  const note = String(p.note || '').slice(0, 200);
  if (!entityId || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(remindAt)) {
    /* 抛 errKey 由渲染层 errText() 翻译（主进程不拼中文，全站同一机制） */
    throw Object.assign(new Error('errKey:post.errRemindTime'), { errKey: 'post.errRemindTime' });
  }
  const exist = all("SELECT id FROM reminders WHERE entity_type=? AND entity_id=?", [type, entityId]);
  if (exist.length) {
    run('UPDATE reminders SET remind_at=?, note=?, fired_at=NULL WHERE id=?', [remindAt, note, exist[0].id]);
    audit(userId, '修改提醒', type, entityId, { remindAt });
  } else {
    const newId = insert(
      'INSERT INTO reminders(entity_type,entity_id,remind_at,fired_at,note,created_at) VALUES(?,?,?,NULL,?,?)',
      [type, entityId, remindAt, note, nowIso()]
    );
    audit(userId, '新建提醒', type, entityId, { remindAt, id: newId });
  }
  persist();
  return listReminders();
}

function deleteReminder(id, userId, opts) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 删除提醒属写入，首行过闸 */
  guardWrite(opts);
  const rows = all('SELECT entity_type, entity_id FROM reminders WHERE id=?', [id]);
  run('DELETE FROM reminders WHERE id=?', [id]);
  if (rows.length) audit(userId, '删除提醒', rows[0].entity_type, rows[0].entity_id, {});
  persist();
  return listReminders();
}

/**
 * 级联：宿主被**物理删除**时清掉它的提醒。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 「删除即清」：软删除与彻底删除都调这里，恢复后需重新设提醒。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 需求反转「恢复后提醒自动恢复」：软删除不再调这里，只有彻底删除（purgePost）与便签物理删除才清，避免留孤儿。
 * 软删除路径故意不调用：记录要留着，等宿主从回收站恢复时自动重新出现在日程里。
 */
function deleteRemindersFor(entityType, entityId) {
  run('DELETE FROM reminders WHERE entity_type=? AND entity_id=?', [entityType, parseInt(entityId, 10) || 0]);
}

/**
 * 到点且未触发的提醒（主进程轮询用）。
 * `remind_at <= nowStr` 是字符串比较，见文件头说明。
 * 与日程列表共用 ACTIVE_SOURCE_SQL：回收站里的来源不会被弹，恢复后无需额外设置即可恢复提醒。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 轮询查询接入活跃来源判据，与日程列表同源 */
function listDueReminders(nowStr, limit = 20) {
  return all(
    `SELECT r.id, r.entity_type, r.entity_id, r.remind_at, r.note
       FROM reminders r
       LEFT JOIN posts p ON r.entity_type='post' AND p.id = r.entity_id
       LEFT JOIN notes n ON r.entity_type='note' AND n.id = r.entity_id
      WHERE r.fired_at IS NULL AND r.remind_at <= ? AND ${ACTIVE_SOURCE_SQL}
      ORDER BY r.remind_at ASC
      LIMIT ?`,
    [String(nowStr), parseInt(limit, 10) || 20]
  );
}

/**
 * 原子占位：只有「仍未触发」时才写 fired_at。
 * ★ `AND fired_at IS NULL` 不能省 ★ 轮询间隔内若同一批被处理两次（上一轮慢、
 *   本轮又扫到），没有这条就会重复弹；这是数据库层的幂等，比内存 Set 更可靠
 *   （内存 Set 挡不住「两个窗口进程」这类将来可能出现的情况）。
 * nowStr 省略时取 `nowIso()` —— 时间只能有一个来源，调用方不必各自拼格式。
 * 返回是否「当前已是已触发态」（已被别处标过则调用方应跳过派发）。
 */
function markFired(id, nowStr) {
  const at = nowStr || nowIso();
  run('UPDATE reminders SET fired_at=? WHERE id=? AND fired_at IS NULL', [String(at), parseInt(id, 10) || 0]);
  persist();
  const left = all('SELECT fired_at FROM reminders WHERE id=?', [id]);
  return !!(left.length && left[0].fired_at);
}

module.exports = {
  listReminders,
  saveReminder,
  deleteReminder,
  deleteRemindersFor,
  listDueReminders,
  markFired
};
