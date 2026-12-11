/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 新建契约：①文档软删除（移入回收站）级联清提醒；②便签来源经事件打开放大浮窗。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 如实改写第 1 节：需求反转为「恢复后提醒自动恢复」，软删除不再物理清，改为查询按宿主状态过滤。
 *
 * Beta.415 契约（第 1 节已按 Beta.418 口径改写）：软删除隐藏提醒 / 恢复自动回来 + 便签来源可打开
 *
 * 为什么真跑 db 而不是 grep 源码：
 *   「删除即隐藏 / 恢复即回来」是跨函数行为（deletePost → reminders 查询过滤 → restoreFromTrash），
 *   grep 只看得到「某处写了过滤」，拦不住「参数错 / 清错实体 / 恢复后没回来」。
 *   这里建临时库、真建文档+提醒、真软删除、真恢复、再查表 —— 行为对不了一律报红。
 *
 * 便签来源打开走静态断言：收发两端是渲染层连接关系，守「事件名单一来源 + 收发齐全」。
 */
import path from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const require = createRequire(import.meta.url);
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 取底层查询助手，验证软删除后记录仍在表里（不是被物理删掉） */
const core = require(path.join(ROOT, 'electron/db/core.js'));

/* 与 account-identity / ai-code 同一夹具口径：
 * pack-sign 先配一次性密钥（db.init / persistNow 会签名，缺密钥会往 stderr 喷）；
 * 用 generateKeyPair()，不读 release-private.pem（那是发布方签名，两套密钥不能混）。 */
const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });

(async () => {
  section('1. 文档软删除隐藏提醒 / 恢复自动回来 —— 真跑 db');
  const TMP = mkdtempSync(path.join(tmpdir(), 'beta415-'));
  let db;
  try {
    db = require(path.join(ROOT, 'electron/db.js'));
    await db.init(TMP);
    const uid = 'u-b415';
    /* 审计与写路径靠账户上下文认人；不必建索引库，setAccountContext 注入即可 */
    db.setAccountContext({ id: uid, name: '测试员', mac: 'A-FAKE-MAC-B415', ip: '10.0.0.1', seq: 1 });
    db.saveRegion({ name: '测试分区', code: 'B415', color: '#3b6df0' }, uid);
    const rid = (db.listRegions().find(r => r.code === 'B415') || {}).id;
    ok(!!rid, `临时库建成分区（id=${rid}）`);

    const saved = db.savePost({
      regionId: rid, title: '待删文档', contentHtml: '<p>正文</p>', contentText: '正文', status: 'published',
      tags: [], fields: {}
    }, uid);
    const pid = saved && saved.id;
    ok(!!pid, `建成文档（id=${pid}）`);

    db.saveReminder({ entityType: 'post', entityId: pid, remindAt: '2099-01-01 09:00:00', note: '测试' }, uid);
    const mine = (rows) => rows.filter(r => r.entity_type === 'post' && Number(r.entity_id) === Number(pid));
    ok(mine(db.listReminders()).length === 1, '★ 软删除前：该文档有且仅有一条提醒');

    db.deletePost(pid, uid);
    const trash = db.listPosts({ trash: true }).find(p => Number(p.id) === Number(pid));
    ok(!!trash, '★ 文档确实进了回收站（trash 视图可见），确认走软删除路径');

    ok(mine(db.listReminders()).length === 0, '★ 软删除后日程视图不再显示该提醒（查询按宿主状态过滤）');
    const raw = core.all("SELECT remind_at,note,fired_at FROM reminders WHERE entity_type='post' AND entity_id=?", [pid]);
    ok(raw.length === 1 && raw[0].remind_at === '2099-01-01 09:00:00' && raw[0].note === '测试',
      '★ 软删除不物理清提醒：记录连同时间/备注原样留在表里（恢复才有数据可用）');
    ok(raw[0].fired_at === null, '★ 软删除不改变触发状态（未触发仍是未触发）');
    ok(mine(db.listDueReminders('2100-01-01 00:00:00', 50)).length === 0,
      '★ 回收站期间的提醒不会被轮询弹出（隐藏判据与日程列表同源）');

    db.restoreFromTrash(pid, uid);
    const restored = mine(db.listReminders());
    ok(restored.length === 1, '★ 恢复后提醒自动回来（无需重新设）');
    ok(restored[0].remind_at === '2099-01-01 09:00:00' && restored[0].note === '测试',
      '★ 恢复的提醒保留原时间与备注（整条配置原样复原）');
    ok(mine(db.listDueReminders('2100-01-01 00:00:00', 50)).length === 1,
      '★ 恢复后轮询也能扫到该提醒（两个查询口径一致）');
  } catch (e) {
    ok(false, 'db 真跑异常：' + (e && e.stack ? e.stack.split('\n')[0] : e));
  } finally {
    try { db && db.closeDb && db.closeDb(); } catch (e) {}
    try { rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }

  section('2. 便签来源经事件打开放大浮窗（渲染层结构）');
  {
    const home = read('src/pages/Home.vue');
    const board = read('src/components/home/NotesBoard.vue');
    const bus = read('src/store/modules/bus.js');

    const fn = (/function openRemindSource\([\s\S]*?\)\s*\{([\s\S]*?)\n\}/.exec(home) || [])[1] || '';
    /* 判据收紧到「事件携带 entity_id」整体：当前实现是 bus.emit('refresh')，
     * 只查 entity_id 会被 post 分支的 r.entity_id 误绿，故查 emit 的参数位置。 */
    ok(/bus\.emit\(\s*OPEN_NOTE_SOURCE[^)]*entity_id/.test(fn),
      '★ Home 便签分支发 open-note-source 事件并携带 entity_id');
    ok(!/bus\.emit\('refresh'\)/.test(fn), '旧口径「便签来源只 refresh」已移除');

    /* on/off 必须带事件名且回调里 openReader：当前只有 refresh→load，不应误绿 */
    const handler = (/function openNoteSource\([\s\S]*?\n\}/.exec(board) || [''])[0];
    ok(/bus\.on\(\s*OPEN_NOTE_SOURCE\s*,\s*openNoteSource/.test(board) && /openReader\(/.test(handler),
      '★ NotesBoard 监听 open-note-source，回调 openNoteSource 调用 openReader 打开浮窗');
    ok(/bus\.off\(\s*OPEN_NOTE_SOURCE/.test(board),
      '★ 卸载时按同一事件名注销监听（不残留）');
    ok(/OPEN_NOTE_SOURCE\s*=/.test(bus), '事件名在 bus 模块登记为常量（单一来源）');
  }

  done();
})().catch((e) => {
  ok(false, '契约顶层异常：' + (e && e.stack ? e.stack.split('\n')[0] : e));
  done();
});
