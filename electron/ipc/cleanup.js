'use strict';
/**
 * 数据清洗通道（Beta.316）。
 *
 * 【为什么不并进 storage.js】storage 是「目录与备份」域；数据清洗是「按规则回收/规整
 *   既有数据」的独立域，后续还会加新项（孤儿字段值、空分类、过期版本快照…）。
 *   分成独立域后，加清洗项只改本文件 + CleanupSection 一项，不动 storage。
 *
 * 【两项接口的口径】
 *   stats —— 只读预检，返回「能清掉多少」，供界面在用户动手前如实展示；
 *   run   —— 真正执行，返回实际清理结果。
 *   两者共用 db-images 的 scanReferences（单一来源），预检数字与实清数字不会漂移。
 *
 * 【为什么只有两项】
 *   图片（删的是没人引用的行 + 释放体积）与数据库整理（VACUUM 回收空闲页）。
 *   2026-10-27 曾加过「未引用标签」，用户随后要求取消：标签表体积很小，单独一项
 *   的收益远不如一次整理，且"未引用"的边界（回收站/草稿算不算在用）解释成本高。
 *   现在它的能力被「数据库整理」吸收 —— 整理顺手清空名标签与孤儿关联。
 *
 * 【数据库整理不是"删数据"，而是"修文件"】它做六件事：完整性体检 → 备份 → 清脏
 *   行 → VACUUM → 打开 auto_vacuum → ANALYZE。前两步是安全网：坏库一律拒绝整理，
 *   好库先复制一份到 <数据目录>/backup/ 再动手。细节见 electron/db/maintenance.js。
 *
 * 【权限】破坏性操作：要求可写（state.writable）且写审计。密码校验由前端统一走
 *   useSubmit 的 password 选项（与删除文档/清空回收站同一把尺子），此处不重复实现。
 */
const db = require('../db');
const dbImages = require('../services/db-images');
const state = require('../state');
const { formatBytes } = require('../services/fs-utils');
const { handle, currentUser, safeAudit, getLog } = require('./shared');
const i18n = require('../i18n');

/** 清洗项白名单：新增项必须同时出现在这里与前端 CleanupSection 的列表里 */
const ITEMS = ['images', 'compactDb'];

function assertWritable() {
  if (!state.writable) throw new Error(i18n.errKey('common.errReadonlyCleanup'));
}

function registerCleanup() {
  /**
   * 预检：不写库，只统计。
   * @param {{item?: string}} p item 缺省为 'images'
   * @returns {{item:string, removable:number, removableBytes:number, removableText:string, total:number, totalText:string}}
   */
  handle('cleanup:stats', async p => {
    const item = (p && p.item) || 'images';
    if (!ITEMS.includes(item)) throw new Error(i18n.errKey('common.errUnknownCleanupItem', { item }));
    if (item === 'compactDb') {
      // Beta.326：由「空标签」升级而来。原文案只报标签数，用户看不到"删了这么多东西
      // 库怎么还是一样大"的原因 —— 根因是 SQLite 删行不缩文件，得 VACUUM 才还回来。
      //
      /* ★ Beta.326 修正：不能再拿 freeBytes 冒充「可回收」★
       *
       * 【用户报的现象】预检说「可回收 2 MB」，整理完却说「省下 0 B」。
       *
       * 【根因】这是两个不同的量，而文案把它们混成了同一个承诺：
       *   freeBytes  = freelist_count × page_size  ——「完全空闲的整页」有多少字节
       *   savedBytes = before.bytes − after.bytes  ——「文件实际缩了多少」字节
       *   VACUUM 能压掉的不只是 freelist 里的空页，还包括**页内空隙**
       *   （SQLite 的页从不 100% 填充，空着的尾巴不记在 freelist 里）。
       *   反过来，若 auto_vacuum 已开启，删数据时文件**已经自己缩过**，
       *   此刻 freelist 就是 0 → 预检说 0，但 VACUUM 仍可能再压一点；
       *   而如果预检数字是上一次会话留下的、这期间数据被删过，就会出现
       *   「说要省 2 MB、实际省 0」——两边都对，只是说的不是一回事。
       *
       * 【结论】预检阶段**无法准确预报**能省多少（页内空隙未做全量扫描前不可知，
       *   而全量扫描的代价远超一次 VACUUM）。所以：
       *     · 预检只回答「值不值得整理」（runnable + 当前体积 + 碎片占比的定性描述），
       *       不再给出"可回收 X MB"这种**会被当成承诺**的数字；
       *     · 真实省下的字节只在整理**完成之后**报（savedBytes，实测差值，不会撒谎）。
       *   freeBytes 仍然返回，但字段名与文案都改成「其中完全空闲页 X」——
       *   它是"下限参考"，不是"预计收益"。
       */
      const s = db.dbStats();
      const integ = db.integrityCheck();
      return {
        item,
        sizeBytes: s.bytes,
        sizeText: formatBytes(s.bytes),
        // 完全空闲页的字节数：VACUUM 至少能回收这么多（页内空隙未计入，实际可能更多）
        freeBytes: s.freeBytes,
        freeText: formatBytes(s.freeBytes),
        freePages: s.freePages,
        pageCount: s.pageCount,
        // 碎片页占全库的比例：给用户一个"值不值得动手"的直观判断，而不是承诺金额
        freeRatio: s.pageCount > 0 ? s.freePages / s.pageCount : 0,
        emptyTags: s.emptyTags,
        emptyDocs: s.emptyLinked,
        orphanLinks: s.orphanLinks,
        // autoVacuum：0=NONE 1=FULL。未开也算「值得整理一次」（那一次会顺带打开）。
        autoVacuum: s.autoVacuum,
        integrityOk: integ.ok,
        integrityText: integ.ok ? '' : integ.messages.join('; '),
        backupDir: db.backupPreviewPath(),
        // removable*：通用组件的历史契约字段。这里**故意不再返回字节数承诺** ——
        // 旧实现把 freeBytes 塞进 removableText，前端顺手就念成"可回收 X"，
        // 这正是本次要修的误导。改为返回空串，强制前端走自己的 found() 文案。
        removable: 0,
        removableBytes: 0,
        removableText: '',
        removableDocs: s.emptyLinked,
        // 完整性不通过时禁止整理：坏库重写只会更坏，必须先让用户处理完整性问题
        runnable: s.runnable && integ.ok,
        total: s.pageCount,
        totalText: ''
      };
    }
    const s = dbImages.imageStatistics();
    return {
      item,
      removable: s.stale,
      removableBytes: s.staleBytes,
      removableText: formatBytes(s.staleBytes),
      total: s.total,
      totalText: formatBytes(s.totalBytes),
      runnable: s.stale > 0
    };
  });

  /**
   * 图片清单（Beta.322 · 「图片文件」板块）。
   *
   * 【为什么只读也放这里】它服务于「数据清洗」的判断：看清哪张图没人用，
   *   才敢点清理。与 stats 同域，前端也同在一个卡片里。
   *
   * 【为什么不返回 base64】图片本体几百 KB 一张，整表拉过来会直接撑爆 IPC 载荷。
   *   清单只给元数据 + 引用关系；缩略图按 id 单张取（cleanup:imageData）。
   *
   * @param {{page?:number, size?:number, q?:string, only?:'unused'|'all'}} p
   */
  handle('cleanup:imageList', async p => dbImages.buildImageInventory(p || {}));

  /**
   * 单张图片的 data URI：清单里点一行看原图时按 id 取。
   * 不做批量 —— 一次一张，内存与载荷都可控。
   * @param {{id:number}} p
   * @returns {{id:number, src:string}|null}
   */
  handle('cleanup:imageData', async p => {
    const id = p && p.id;
    const src = dbImages.imageDataUri(id);
    return src ? { id: parseInt(id, 10), src } : null;
  });

  /**
   * 执行清洗。
   * @param {{item?: string}} p
   * @returns {{item:string, removed:number, freedText:string}}
   */
  /* 数据清洗：删除无引用图片 / VACUUM 重写整库文件。两者都不可逆，属破坏性操作。 */
  handle(
    'cleanup:run',
    async p => {
    const item = (p && p.item) || 'images';
    if (!ITEMS.includes(item)) throw new Error(i18n.errKey('common.errUnknownCleanupItem', { item }));
    assertWritable();
    if (item === 'compactDb') {
      // Beta.326：体检 → 备份 → 清脏 → VACUUM → 开 auto_vacuum → ANALYZE（见 maintenance.js）。
      // 「删了那么多东西库怎么还是一样大」的答案就在 VACUUM 上：删行只把页标为可复用，
      // 文件不缩；VACUUM 才真正把活数据搬进新库、丢掉空闲页。
      let r;
      try {
        r = db.compactDb();
      } catch (e) {
        // 完整性不通过时 maintenance 会抛 DB_INTEGRITY_FAILED：坏库一行都不许动，
        // 直接把原因翻成用户能懂的话，不走通用错误提示（那里的文案是"未知错误"）。
        if (e && e.code === 'DB_INTEGRITY_FAILED') {
          throw new Error(i18n.errKey('common.errDbIntegrityCompact', { reason: e.message }));
        }
        throw e;
      }
      // 落盘 + 重签：整理的最终字节在这里才写出，签名对着它算
      db.persistNow();
      safeAudit(currentUser(), '数据清洗', 'cleanup', '', {
        item,
        removedTags: r.removedTags,
        removedOrphanLinks: r.removedOrphanLinks,
        beforeBytes: r.before.bytes,
        afterBytes: r.after.bytes,
        savedBytes: r.savedBytes,
        backup: r.backup ? r.backup.file : '',
        autoVacuum: r.autoVacuum
      });
      const beforeText = formatBytes(r.before.bytes);
      const afterText = formatBytes(r.after.bytes);
      const savedText = formatBytes(r.savedBytes);
      const backupText = r.backup ? formatBytes(r.backup.sizeBytes) : '';
      getLog().info(
        `[操作] 数据清洗 · 数据库整理 完成：${beforeText} → ${afterText}（省下 ${savedText}，${r.pageDelta} 页）；` +
          `删除空标签 ${r.removedTags} 个、孤儿关联 ${r.removedOrphanLinks} 条；` +
          `auto_vacuum ${r.autoVacuum.before} → ${r.autoVacuum.after}；` +
          (r.backup ? `备份 ${r.backup.file}（${backupText}）` : '未生成备份（无数据目录）')
      );
      return {
        item,
        removed: r.removedTags,
        removedDocs: r.before.emptyLinked,
        removedOrphanLinks: r.removedOrphanLinks,
        beforeText,
        afterText,
        savedText,
        savedBytes: r.savedBytes,
        freedText: savedText,
        // 下面三项供界面在「上次整理」里说清做了什么，而不是只报一个数字
        backupName: r.backup ? r.backup.file.split(/[\\/]/).pop() : '',
        backupText,
        autoVacuum: r.autoVacuum
      };
    }
    const before = dbImages.imageStatistics();
    const removed = dbImages.purgeUnusedImages();
    // 落盘：清洗只改内存中的库，不 persist 的话重启后会从磁盘旧镜像读回来
    db.persistNow();
    safeAudit(currentUser(), '数据清洗', 'cleanup', '', {
      item,
      removed,
      freedBytes: before.staleBytes
    });
    getLog().info(`[操作] 数据清洗 · 图片 完成：删除 ${removed} 张，释放 ${formatBytes(before.staleBytes)}`);
      return { item, removed, freedText: formatBytes(before.staleBytes) };
    },
    { guarded: true }
  );
}

module.exports = { registerCleanup, CLEANUP_ITEMS: ITEMS };
