'use strict';
/**
 * 数据库整理（Beta.326）。
 *
 * 【为什么独立于 taxonomy】整理的主体是 VACUUM —— 把整个库文件重写一遍、回收空闲页。
 *   清空名标签只是顺手做的一件小事（它的空间要等 VACUUM 才真正还回来）。把它挂在
 *   标签模块下，会让人以为"整理标签"就是全部。职责是「库文件维护」，另起一个文件。
 *
 * 【为什么必须 VACUUM 才叫"整理"】
 *   SQLite 删行只是把页标为可复用，文件不会变小：实测删掉 200 篇 4KB 文档后，
 *   page_count 仍是 679 页、磁盘上 2,781,184 字节一个都没少。VACUUM 会建一个新库、
 *   把活数据搬过去、再用它替换原库，实测 679 → 276 页、2.78 MB → 1.13 MB。
 *
 * 【完整的整理流程（六步，顺序不可换）】
 *   ① 体检   integrity_check —— 坏库先别碰，直接报出来
 *   ② 备份   把 archive.db 与 .sig 复制到 <数据目录>/backup/
 *   ③ 清脏   空名标签、孤儿关联（VACUUM 清不掉它们，得先删）
 *   ④ 压实   VACUUM
 *   ⑤ 自动   打开 auto_vacuum（此后删数据文件自己缩，不必再手动整理）
 *   ⑥ 统计   ANALYZE（重算索引统计，文档上千后查询计划才不会退化成全表扫）
 *
 * 【为什么 VACUUM 之前必须备份】VACUUM 是原地重写：中途断电 / 内存不足会留下半个库。
 *   sql.js 的库全在内存里，VACUUM 一失败内存库也可能处于中间态，再 persistNow 出去
 *   就是坏文件。备份的是**磁盘上那份已知完好的字节**（persistNow 之后的），所以顺序
 *   是「先落盘 → 再备份 → 再动内存库」。
 *
 * 【「库大小」的口径】page_count × page_size，等于 db.export() 出来的字节数（SQLite
 *   导出就是整页复制）。不读磁盘文件大小有两个原因：
 *     ① 加密模式下文件是密文（AES-256-GCM + IV + salt），比逻辑大小多几十字节头部，
 *        两个口径混用会让"整理前/整理后"不可比；
 *     ② sql.js 是内存库，磁盘文件只在 persistNow 时整体重写，读它得到的是"上次落盘
 *        时刻"的大小，不是当前逻辑状态。
 *
 * 【VACUUM 的两个硬约束】
 *   ① 不能在事务里执行 —— 本模块直接 core.run('VACUUM')，不包事务；
 *   ② 峰值内存约 2×库大小（新旧两份短暂共存）。库到上百 MB 时这一下会比较吃内存，
 *      故界面文案要提示"整理期间不要关闭程序"。
 *
 * 【落盘与审计不在本模块】与 dbImages / taxonomy 的清洗函数同构：只改内存库，谁调度
 *   谁负责 persistNow + audit（IPC 层 cleanup:run），避免同一次整理写两条审计。
 *   例外：备份（②）必须在动内存库之前落盘一次，那次写文件由本模块自己做（persistExport，
 *   不重签 —— 重签要等最终字节写出去之后）。
 */
const fs = require('fs');
const path = require('path');
const core = require('./core');
const taxonomy = require('./taxonomy');
const timefmt = require('../services/timefmt');

/** 备份子目录名（相对数据目录）。放在数据目录内部而不是外面：
 *  数据目录是用户自己指定的位置，换机迁移时整目录带走，备份跟着走才不会丢。 */
const BACKUP_SUBDIR = 'backup';
/** 整理前备份的保留份数：足够覆盖"连着整理几次都出问题"的场景，又不会堆积 */
const BACKUP_KEEP = 3;

/** 读一个单值 PRAGMA（sql.js 返回对象，键名即 PRAGMA 名） */
function pragmaNumber(name) {
  const row = core.get(`PRAGMA ${name}`);
  if (!row) return 0;
  return Number(Object.values(row)[0]) || 0;
}

/** 页级体检：页大小 / 总页数 / 空闲页 → 逻辑字节数 */
function pageMetrics() {
  const pageSize = pragmaNumber('page_size');
  const pageCount = pragmaNumber('page_count');
  const freePages = pragmaNumber('freelist_count');
  return {
    pageSize,
    pageCount,
    freePages,
    bytes: pageSize * pageCount,
    freeBytes: pageSize * freePages
  };
}

/** 孤儿关联：post_tags 指向了已不存在的标签行。
 *  正常链路不会产生（deleteTag / purgeEmptyTags 都先断关联），只可能是历史残留或
 *  手改库；VACUUM 不会清它，得自己删。 */
function orphanTagLinks() {
  return core.get(`SELECT COUNT(*) n FROM post_tags pt WHERE NOT EXISTS (SELECT 1 FROM tags t WHERE t.id=pt.tag_id)`).n;
}

/** 当前 auto_vacuum 模式（0=NONE 1=FULL 2=INCREMENTAL） */
function autoVacuumMode() {
  return pragmaNumber('auto_vacuum');
}

/**
 * 预检：库多大、其中多少是碎片、有多少空标签与孤儿关联、auto_vacuum 是否已开。
 *
 * 【runnable 为什么要另算】干净库刚打开时 freelist 就是 0，但 VACUUM 依然能缩小文件
 *   （SQLite 的页从不 100% 填充，零散空隙在页内部而不在 freelist 里）。所以"可回收"
 *   的字节数在预检阶段算不准 —— 不能拿它当按钮开关，只能用「有碎片 / 有脏行 /
 *   auto_vacuum 未开」来判断值不值得跑一次。
 *
 * @returns {{pageSize:number,pageCount:number,freePages:number,bytes:number,freeBytes:number,
 *            emptyTags:number,emptyLinked:number,orphanLinks:number,
 *            autoVacuum:number,runnable:boolean}}
 */
function dbStats() {
  const m = pageMetrics();
  const t = taxonomy.emptyTagStats();
  const orphanLinks = orphanTagLinks();
  const autoVacuum = autoVacuumMode();
  return {
    ...m,
    emptyTags: t.empty,
    emptyLinked: t.linked,
    orphanLinks,
    autoVacuum,
    // auto_vacuum 未开也算"值得整理一次"：那一次会顺带把它打开，之后就不必再手动整理了
    runnable: m.freeBytes > 0 || t.empty > 0 || orphanLinks > 0 || autoVacuum !== 1
  };
}

/**
 * 完整性校验（PRAGMA integrity_check）：返回 { ok, messages }。
 * 坏页连读都读不出来时 integrity_check 会抛错，这里按不通过处理 —— 报出原因比崩掉强。
 */
function integrityCheck() {
  try {
    const rows = core.all('PRAGMA integrity_check');
    const messages = rows.map(r => String(Object.values(r)[0] || '')).filter(Boolean);
    // SQLite 在完全正常时只回一行 'ok'；出现任何其它文本都说明有问题
    const ok = messages.length === 1 && messages[0].toLowerCase() === 'ok';
    return { ok, messages };
  } catch (e) {
    return { ok: false, messages: [(e && e.message) || 'integrity_check failed'] };
  }
}

/** 整理前备份的目录（不存在则创建）；数据目录未初始化时返回 null */
function backupDir() {
  const dir = core.dataDirPath ? core.dataDirPath() : null;
  if (!dir) return null;
  const out = path.join(dir, BACKUP_SUBDIR);
  fs.mkdirSync(out, { recursive: true });
  return out;
}

/** 时间戳（供备份文件名）：YYYYMMDD_HHMMSS，取本地时间以免跨时区看文件名出错。
 *  统一走 services/timefmt 的 compactStamp —— 不自己拼 padStart（no-duplicate-code
 *  + 时间格式化单一来源：全仓只有 timefmt 一处做时间补零）。 */
function backupStamp() {
  return timefmt.compactStamp();
}

/**
 * 把当前**磁盘上**的 archive.db（及伴随的 .sig）复制一份到 backup/，并按份数清理旧备份。
 * 必须在 persistNow / persistExport 之后调用 —— 备份的是落盘后的已知完好字节。
 *
 * @returns {{file:string, sizeBytes:number, pruned:number}|null} 无数据目录或无库文件时返回 null
 */
function backupBeforeCompact() {
  const src = core.dbFilePath ? core.dbFilePath() : null;
  const dir = backupDir();
  if (!src || !dir || !fs.existsSync(src)) return null;
  // 同一秒内连点两次会重名，加 4 位随机后缀
  const name = `archive-before-compact_${backupStamp()}_${Math.random().toString(36).slice(2, 6)}.db`;
  const dest = path.join(dir, name);
  fs.copyFileSync(src, dest);
  // 伴随签名一起带走：恢复时才有据可查。没有就跳过（明文库尚未签名时属正常）。
  const sigSrc = src + '.sig';
  if (fs.existsSync(sigSrc)) {
    try {
      fs.copyFileSync(sigSrc, dest + '.sig');
    } catch (e) {
      /* 签名复制失败不影响数据本体，忽略 */
    }
  }
  // 只清理本程序生成的整理前备份，保留最近 BACKUP_KEEP 份
  let pruned = 0;
  const olds = fs
    .readdirSync(dir)
    .filter(f => /^archive-before-compact_.*\.db$/.test(f))
    .map(f => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  olds.slice(BACKUP_KEEP).forEach(x => {
    try {
      fs.unlinkSync(path.join(dir, x.f));
      pruned++;
      const s = path.join(dir, x.f + '.sig');
      if (fs.existsSync(s)) fs.unlinkSync(s);
    } catch (e) {
      /* 清理失败不影响本次备份 */
    }
  });
  return { file: dest, sizeBytes: fs.statSync(dest).size, pruned };
}

/** 备份目录的绝对路径（供界面在确认弹窗里预告"会先备份到哪"）；数据目录未初始化时为空串 */
function backupPreviewPath() {
  const dir = core.dataDirPath ? core.dataDirPath() : null;
  return dir ? path.join(dir, BACKUP_SUBDIR) : '';
}

/**
 * 执行整理。
 *
 * @returns {{
 *   before:object, after:object,
 *   removedTags:number, removedOrphanLinks:number,
 *   savedBytes:number, pageDelta:number,
 *   backup:{file:string,sizeBytes:number,pruned:number}|null,
 *   autoVacuum:{before:number,after:number},
 *   integrity:{ok:boolean,messages:string[]}
 * }}
 * @throws Error 完整性校验不通过时（code='DB_INTEGRITY_FAILED'）直接中止，一行都不删
 */
function compactDb() {
  // ① 体检：坏库不动。此时内存库可能读得出来，但写出去就是坏文件。
  const integrity = integrityCheck();
  if (!integrity.ok) {
    const err = new Error(integrity.messages.join('; '));
    err.code = 'DB_INTEGRITY_FAILED';
    throw err;
  }

  // ② 先落盘再备份：备份的必须是磁盘上的字节（含尚未落盘的改动，故先写一次）。
  //    这里只写文件不重签 —— 重签交给调用方的 persistNow，它签的才是最终字节。
  if (core.exportBytes) core.persistExport(core.exportBytes());
  const backup = backupBeforeCompact();

  // ③ 清脏：空名标签 + 孤儿关联。VACUUM 只回收页，不清行，必须自己删。
  const before = dbStats();
  const removedTags = taxonomy.purgeEmptyTags();
  const removedOrphanLinks = orphanTagLinks();
  if (removedOrphanLinks > 0) {
    core.run('DELETE FROM post_tags WHERE NOT EXISTS (SELECT 1 FROM tags t WHERE t.id=post_tags.tag_id)');
  }

  // ④ 压实
  core.run('VACUUM');

  // ⑤ 打开 auto_vacuum：此后删数据文件自己缩，用户不必再手动整理。
  //    注意 enableAutoVacuum 内部会再 VACUUM 一次（SQLite 只允许在重建库时改这个设置），
  //    所以在 ④ 之后调用没有浪费 —— ④ 已经压过一遍，⑤ 的 VACUUM 只需搬极少数据。
  const avBefore = autoVacuumMode();
  core.enableAutoVacuum();

  // ⑥ 重算索引统计
  core.run('ANALYZE');

  const after = dbStats();
  return {
    before,
    after,
    removedTags,
    removedOrphanLinks,
    // 理论上 VACUUM 后只会更小；取 max(0) 防止极小的库因页对齐出现负数，展示成「-1 KB」很难看
    savedBytes: Math.max(0, before.bytes - after.bytes),
    pageDelta: before.pageCount - after.pageCount,
    backup,
    autoVacuum: { before: avBefore, after: after.autoVacuum },
    integrity
  };
}

module.exports = { dbStats, compactDb, integrityCheck, backupPreviewPath, BACKUP_SUBDIR };
