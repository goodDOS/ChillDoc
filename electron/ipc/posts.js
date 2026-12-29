'use strict';
/**
 * 文档与便签通道：文档列表（分页+筛选）、详情、保存、查重、合并、删除、版本回溯，
 * 以及便签的列表/保存/删除。
 */
const db = require('../db');
const { S, I, handle, currentUser } = require('./shared');
const { normalizePage } = require('../db/posts');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 人/UI 保存走 human 写入令牌（fencing epoch） */
const writeChannel = require('../services/write-channel');

function registerPosts() {
  handle('post:list', async p => {
    const { limit, offset } = normalizePage(p);
    return {
      total: db.countPosts(p),
      rows: db.listPosts({
        regionId: p.regionId,
        categoryId: p.categoryId,
        tagId: p.tagId,
        q: S(p.q),
        fieldCode: S(p.fieldCode),
        fieldValue: S(p.fieldValue),
        dateFrom: S(p.dateFrom),
        dateTo: S(p.dateTo),
        authorId: S(p.authorId),
        status: S(p.status),
        /* 收藏夹按 id 点名取：ids 由渲染层给（只存了 id 快照），anyStatus 让草稿也能回来。
         * 其余调用方不传这两项，行为与原先完全一致。 */
        ids: p.ids,
        anyStatus: p.anyStatus === true,
        origin: S(p.origin),
        limit,
        offset
      })
    };
  });
  handle('post:get', async p => db.getPost(I(p.id)));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新增 post:backlinks：反链列表（引用方去重、排除删除/模板） */
  handle('post:backlinks', async p => db.backlinks(I(p.id)));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 新增 post:graph：全局知识图谱（节点 + 已解析双链边） */
  handle('post:graph', async () => db.graph());
  handle('post:save', async p =>
    db.savePost(
      {
        id: I(p.id),
        title: p.title,
        regionId: p.regionId,
        categoryId: p.categoryId,
        fields: p.fields,
        tags: p.tags,
        contentHtml: p.contentHtml,
        status: p.status,
        no: S(p.no)
      },
      currentUser(),
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 注入 human 写入令牌：epoch 在调用瞬间取，db.savePost 同步执行无 await 间隙 */
      { writer: writeChannel.writerToken('human') }
    )
  );
  // 编辑态查重必须带上该文档的**当前落库值**（originalFields / originalTitle），
  // 否则历史遗留的重复值会把用户永久锁死：那个字段本次没动，却每次都拦下来。
  // 详见 db/posts.js 的 checkDuplicates 注释。
  handle('post:checkDup', async p =>
    db.checkDuplicates({
      id: p.id,
      fields: p.fields,
      title: p.title,
      regionId: p.regionId,
      categoryId: p.categoryId,
      originalFields: p.originalFields,
      originalTitle: p.originalTitle
    })
  );
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · UI 侧显式标 human（闸门默认 human，但写明意图便于追溯） */
  handle('post:merge', async p =>
    db.mergePost({ targetId: p.targetId, draft: p.draft }, currentUser(), { writer: writeChannel.writerToken('human') })
  );
  handle(
    'post:delete',
    async p => {
      db.deletePost(I(p.id), currentUser(), false, { writer: writeChannel.writerToken('human') });
      return true;
    },
    { guarded: true }
  );
  handle('post:listTrash', async p => db.listTrash({ limit: p && p.limit, offset: p && p.offset }));
  handle('post:restoreTrash', async p => {
    db.restoreFromTrash(I(p.id), currentUser(), { writer: writeChannel.writerToken('human') });
    return true;
  });
  handle(
    'post:purge',
    async p => {
      db.purgePost(I(p.id), currentUser(), { writer: writeChannel.writerToken('human') });
      return true;
    },
    { guarded: true }
  );
  handle('post:versions', async p => db.listVersions(I(p.postId)));
  /* 预览历史版本内容（只读）。归属校验放在 db.getVersionSnapshot 里统一做 ——
     快照可能含草稿/机密修订，不能只因为「能列出元数据」就允许读全文。 */
  handle('post:versionSnapshot', async p => {
    const postId = I(p.postId);
    /* ★ Beta.335：归属校验从 db.assertOwnership 改为 db.requirePost ★
       旧实现在这里调 db.assertOwnership(postId, currentUser()) ——
       那个函数在「删作者筛选与移交文档」那轮就已删除（users 表没了，author 也不再是
       跨用户共享的维度），调用点漏删 → 预览历史版本直接抛
       「db.assertOwnership is not a function」，整个版本面板打不开。
       一账户一库之后「归属」有了新的、更强的含义：
         **这条文档在不在我的库里**（物理上就分开了，别人账户的文档根本读不到）。
       requirePost(id) 正是这个判定：取不到就抛 common.errPostMissing。 */
    db.requirePost(postId);
    return db.getVersionSnapshot(postId, I(p.versionId));
  });
  handle(
    'post:restore',
    async p => {
      db.restoreVersion(I(p.postId), I(p.versionId), currentUser(), { writer: writeChannel.writerToken('human') });
      return db.getPost(I(p.postId));
    },
    { guarded: true }
  );
  handle('notes:list', async () => db.listNotes());
  handle('notes:save', async p =>
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · UI 侧显式标 human */
    db.saveNote({ id: I(p.id), content: p.content, color: S(p.color), sort: p.sort }, currentUser(), {
      writer: writeChannel.writerToken('human')
    })
  );
  handle('notes:delete', async p => db.deleteNote(I(p.id), currentUser(), { writer: writeChannel.writerToken('human') }), {
    guarded: true
  });

  /* ===== 时间提醒（Beta.398）=====
   * 字段必须**逐个显式列出**：notes:save 就是四个字段手挑的写法，
   * 少列一个的表现是「前端选好了时间、保存后库里没有，且一个字都不报」。
   * 这里同理 —— remindAt / entityType / entityId 一个都不能漏。 */
  handle('reminders:list', async () => db.listReminders());
  handle('reminders:save', async p =>
    db.saveReminder(
      {
        id: I(p.id),
        entityType: S(p.entityType),
        entityId: I(p.entityId),
        remindAt: S(p.remindAt),
        note: S(p.note)
      },
      currentUser(),
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · UI 侧显式标 human */
      { writer: writeChannel.writerToken('human') }
    )
  );
  /* 删除是破坏性操作 → 验密码（全站铁律），与 notes:delete 同一档 */
  handle('reminders:delete', async p => db.deleteReminder(I(p.id), currentUser(), { writer: writeChannel.writerToken('human') }), {
    guarded: true
  });
  /* 渲染层确认「已提示过」→ 落 fired_at。不走 guarded：它不是删除，
   * 且由系统轮询触发，弹密码框会打断用户。
   * 不在这里拼时间串：markFired 内部取 nowIso()，时间只有一个来源。 */
  handle('reminders:ack', async p => ({ fired: db.markFired(I(p.id)) }));
}

module.exports = { registerPosts };
