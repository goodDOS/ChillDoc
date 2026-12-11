/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 新建契约：恢复后提醒自动恢复 —— 单一活跃来源判据 + 软删除不物理清 + 彻底删除/便签删除仍真清。
 *
 * Beta.418 契约：日程来源恢复后提醒自动恢复
 *
 * 需求反转：Beta.415 的「删除即清」把提醒配置物理 DELETE，恢复时无数据可复原。
 * 本轮改为「记录常驻 + 查询按宿主状态过滤」：回收站里的来源自然隐藏，
 * 恢复后过滤自动解除，提醒连时间/备注一起回来 —— 恢复函数一行都不用改。
 *
 * 与改写后的 beta415 契约互补：那份真跑「软删除隐藏 → 恢复回来」的完整行为链，
 * 本份守「判据单一来源、软删除不再物理清、无恢复路径仍真清（不留孤儿）」。
 */
import path from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';
/* 判据是代码事实，注释里提到旧口径不算回归 —— 复用 stripCmt 单一实现剥注释后再断言 */
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const require = createRequire(import.meta.url);
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const core = require(path.join(ROOT, 'electron/db/core.js'));

const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });

(async () => {
  section('1. 活跃来源判据单一来源（静态，剥注释）');
  {
    const rsrc = stripCmt(read('electron/db/reminders.js'));
    const postSrc = stripCmt(read('electron/db/posts.js'));

    ok(/const ACTIVE_SOURCE_SQL\s*=/.test(rsrc), '★ 活跃来源判据抽成单一 SQL 常量');
    const uses = (rsrc.match(/\$\{ACTIVE_SOURCE_SQL\}/g) || []).length;
    ok(uses === 2, `★ 两个查询共用同一判据（日程列表 + 轮询，实测 ${uses} 处）`);
    ok(/p\.deleted_at IS NULL/.test(rsrc) && /n\.id IS NOT NULL/.test(rsrc),
      '★ 判据按宿主状态派生：post 看回收站标记，note 看行存在（不硬编码 ID）');
    ok(/LEFT JOIN posts p/.test(rsrc) && /LEFT JOIN notes n/.test(rsrc),
      '★ 两个查询都联了宿主表（否则判据无从取值）');

    const calls = (postSrc.match(/deleteRemindersFor\('post', id\)/g) || []).length;
    ok(calls === 1, `★ 只有彻底删除这一处清提醒（实测 ${calls} 处，软删除不再物理清）`);
    const purgeBody = (new RegExp('function purgePost\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n\\}').exec(postSrc) || [])[1] || '';
    ok(/deleteRemindersFor\('post', id\)/.test(purgeBody), '★ 清理调用落在 purgePost 内（彻底删除真清）');
    ok(/deleteRemindersFor\('note', id\)/.test(stripCmt(read('electron/db/notes.js'))),
      '★ 便签物理删除路径仍真清（便签无回收站，不留孤儿）');
  }

  section('2. 无恢复路径仍真清 —— 真跑 db');
  const TMP = mkdtempSync(path.join(tmpdir(), 'beta418-'));
  let db;
  try {
    db = require(path.join(ROOT, 'electron/db.js'));
    await db.init(TMP);
    const uid = 'u-b418';
    db.setAccountContext({ id: uid, name: '测试员', mac: 'A-FAKE-MAC-B418', ip: '10.0.0.2', seq: 1 });
    db.saveRegion({ name: '测试分区', code: 'B418', color: '#3b6df0' }, uid);
    const rid = (db.listRegions().find(r => r.code === 'B418') || {}).id;
    ok(!!rid, `临时库建成分区（id=${rid}）`);

    /* 便签：存在时提醒应可见，物理删除后提醒应真清 */
    db.saveNote({ content: '待删便签', color: '#ffe58f' }, uid);
    const note = db.listNotes().find(n => n.content === '待删便签');
    ok(!!note, `建成便签（id=${note && note.id}）`);
    db.saveReminder({ entityType: 'note', entityId: note.id, remindAt: '2099-03-03 11:00:00', note: '便签提醒' }, uid);
    ok(db.listReminders().some(r => r.entity_type === 'note' && Number(r.entity_id) === Number(note.id)),
      '★ 便签存在时其提醒在日程列表可见');
    db.deleteNote(note.id, uid);
    ok(core.all("SELECT id FROM reminders WHERE entity_type='note' AND entity_id=?", [note.id]).length === 0,
      '★ 便签物理删除后提醒真清（无恢复可能，留着只会是孤儿）');

    /* 文档彻底删除：宿主物理消失，提醒应真清 */
    const saved = db.savePost({
      regionId: rid, title: '待彻底删', contentHtml: '<p>x</p>', contentText: 'x', status: 'published',
      tags: [], fields: {}
    }, uid);
    const pid = saved && saved.id;
    ok(!!pid, `建成文档（id=${pid}）`);
    db.saveReminder({ entityType: 'post', entityId: pid, remindAt: '2099-04-04 12:00:00', note: '文档提醒' }, uid);
    ok(db.listReminders().some(r => r.entity_type === 'post' && Number(r.entity_id) === Number(pid)),
      '★ 文档存在时其提醒在日程列表可见');
    db.purgePost(pid, uid);
    ok(core.all("SELECT id FROM reminders WHERE entity_type='post' AND entity_id=?", [pid]).length === 0,
      '★ 彻底删除文档后提醒真清（宿主已不存在，避免孤儿）');
  } catch (e) {
    ok(false, 'db 真跑异常：' + (e && e.stack ? e.stack.split('\n')[0] : e));
  } finally {
    try { db && db.closeDb && db.closeDb(); } catch (e) {}
    try { rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }

  done();
})().catch((e) => {
  ok(false, '契约顶层异常：' + (e && e.stack ? e.stack.split('\n')[0] : e));
  done();
});
