'use strict';
/**
 * 存储管理通道：迁移数据存储目录、打开目录、全量备份（数据库 + 完整性签名）。
 */
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { shell } = require('electron');
const db = require('../db');
const keystore = require('../keystore');
const zipBackup = require('../services/zip-backup');
const datadir = require('../services/datadir');
const { pickDirectory, pickFile, saveFile } = require('../services/dialog');
const { APP_DIR_NAME, DATA_SUBDIR } = require('../services/appinfo');
const { compactStampMinute, compactStamp } = require('../services/timefmt');
const diskusage = require('../services/diskusage');
const { formatBytes } = require('../services/fs-utils');
const state = require('../state');
const i18n = require('../i18n');
const { handle, currentUser, safeAudit, getLog, S } = require('./shared');

function registerStorage() {
  handle('storage:choose', async () => {
    const selectedDir = await pickDirectory({ title: i18n.t('menu.storagePickDir'), create: true });
    if (!selectedDir) return null;
    /* ★ Beta.335：迁移的单位是**数据根**（不是某个账户的库目录）★
     *   数据根下是 accounts.idx.db + accounts/<uid>/ 整棵树。
     *   固定落在用户所选目录下的「ChillDoc/data」子文件夹：
     *   ① 避免把数据直接丢在盘符根目录；
     *   ② 避免原数据目录恰好是根目录时，整目录递归复制变成「拷贝整个硬盘」而卡死。
     *   命名真相只有一个来源：services/appinfo.js 的 APP_DIR_NAME，不得在此另写字面量。 */
    const dir = path.join(selectedDir, APP_DIR_NAME, DATA_SUBDIR);
    const from = keystore.readDataDir();
    if (path.resolve(dir) === path.resolve(from)) throw new Error(i18n.errKey('common.errSameDir'));
    // 探测目标目录可写性（统一探针：datadir.assertWritable）
    datadir.assertWritable(dir, '目标数据目录');
    // 先把内存中的库落盘，保证拷贝的是最新状态
    db.persistNow();
    /* 迁移策略（子目录上移优先，整目录优先，根目录兜底白名单）：
     * A. 目标在源目录**内部** → 原地移入。
     *    典型场景：旧结构 `D:\ChillDoc`（archive.db 直接在这层）迁到同盘，
     *    新目标 = `D:\ChillDoc\data`，恰好是源的子目录。
     *    `fsp.cp(from, dir, {recursive:true})` 在 Windows 会直接抛
     *    `EINVAL (cannot copy \\?\D:\ChillDoc to a subdirectory of self …)`
     *    —— 把一个目录递归复制进它自己的子目录在语义上就不成立（会无限递归）。
     *    但用户意图完全正当（"把数据收进 data 子文件夹"），故不能报错了事：
     *    改为把源目录里的数据文件**逐个移入**子目录（同盘 rename，不产生副本、不占额外空间）。
     *    ★ 同一目录树下没必要再留一份「原目录备份」（那等于把数据翻倍），故这里是 move 不是 copy。
     * B. 常规数据目录 → 整目录递归复制。把现在及未来版本产生的所有数据文件
     *    （accounts.idx.db / accounts/<uid>/** / 未来新增）一并带走，
     *    不依赖白名单维护，新增数据文件天然不漏。
     * C. 当前数据目录是盘符根目录（如 D:\）→ 「整个文件夹」=「整块磁盘」，
     *    递归复制会把全盘拖进子文件夹（假死 / 空间耗尽），退回白名单文件级复制。
     *    白名单来自 datadir.rootFileNames() + accounts/ 子树枚举（单一数据源）。
     *
     * ★ listFiles 是递归的（fs-utils.listFiles）★
     *   所以 B 分支的整目录复制天然带上 accounts/<uid>/ 整棵子树，
     *   不需要为「账户目录」单独写一套遍历逻辑。 */
    const fromAbs = path.resolve(from);
    const dirAbs = path.resolve(dir);
    /** 目标是否位于源目录内部（含跨盘时 path.relative 返回绝对路径的情况） */
    const relFromToDest = path.relative(fromAbs, dirAbs);
    const destInsideSrc = relFromToDest !== '' && !relFromToDest.startsWith('..') && !path.isAbsolute(relFromToDest);

    if (destInsideSrc) {
      // A. 原地移入子目录：逐条 rename。用 listFiles 递归枚举（含 accounts/<uid>/** 全部数据文件），
      //    排除目标目录自身，避免把刚建出来的 data/ 又搬进 data/。
      const files = datadir.listFiles(from);
      for (const rel of files) {
        if (rel === DATA_SUBDIR || rel.startsWith(DATA_SUBDIR + '/')) continue;
        const src = path.join(from, rel);
        const dst = path.join(dir, rel);
        try {
          await fsp.mkdir(path.dirname(dst), { recursive: true });
          await fsp.rename(src, dst);
        } catch (e) {
          // rename 跨设备会 EXDEV（同盘不会）；此时退回「复制 + 删源」，语义仍是移入
          if (e && e.code === 'EXDEV') {
            try {
              await fsp.cp(src, dst, { recursive: true });
              await fsp.rm(src, { recursive: true, force: true });
            } catch (e2) {
              throw new Error(i18n.errKey('common.errMoveInFailed', { rel, msg: e2.message }));
            }
          } else {
            throw new Error(i18n.errKey('common.errMoveInFailed', { rel, msg: e.message }));
          }
        }
      }
      /* ★ 清掉因本次搬迁而变成空壳的源目录 ★
       * rename 文件不会自动删空目录，于是 from/accounts/<uid>/ 与 from/accounts/
       * 这些被搬空的目录会挂在原地 —— 既像「数据翻倍」又会让「旧位置残留」断言失败。
       * 自底向上 rmdir：仅当目录确实为空才成功，非空（如用户其它数据）会抛错被 catch 停下，
       * 绝不误删数据。严格不碰 dir（新根 data/）子树与 from 根本身。 */
      for (const rel of files) {
        if (rel === DATA_SUBDIR || rel.startsWith(DATA_SUBDIR + '/')) continue;
        let cur = path.dirname(path.join(from, rel));
        while (cur !== from && !cur.startsWith(dirAbs + path.sep)) {
          try {
            await fsp.rmdir(cur);
            cur = path.dirname(cur);
          } catch (e) {
            break; // 非空或不可删 → 停止上溯，保留其余结构
          }
        }
      }
      getLog().info(`[操作] 迁移存储路径：原地移入子目录（${from} → ${dir}，共 ${files.length} 项）`);
    } else if (fromAbs === path.parse(fromAbs).root) {
      // C. 盘符根目录：只搬「白名单文件 + accounts/ 子树」，绝不整盘复制。
      //    根层白名单 = datadir.rootFileNames()（索引库本体 + 它的签名）；
      //    accounts/ 下面是各账户的库目录，整棵子树都要带走（用 listFiles 递归枚举）。
      const moves = datadir.rootFileNames().slice();
      const accDir = path.join(from, datadir.ACCOUNTS_DIR);
      for (const rel of datadir.listFiles(accDir)) {
        moves.push(path.join(datadir.ACCOUNTS_DIR, rel));
      }
      for (const rel of moves) {
        const src = path.join(from, rel);
        if (!fs.existsSync(src)) continue;
        const dst = path.join(dir, rel);
        try {
          await fsp.mkdir(path.dirname(dst), { recursive: true });
          await fsp.copyFile(src, dst);
        } catch (e) {
          throw new Error(i18n.errKey('common.errMigrateFileFailed', { file: rel, msg: e.message }));
        }
      }
      getLog().info(`[操作] 迁移存储路径：盘符根目录兜底复制（${moves.length} 项）`);
    } else {
      try {
        await fsp.cp(from, dir, { recursive: true });
      } catch (e) {
        throw new Error(i18n.errKey('common.errCopyDirFailed', { msg: e.message }));
      }
    }
    /* ★ Beta.335：迁移搬的是**数据根**（accounts.idx.db + accounts/<uid>/ 整棵树），
       搬完后运行库必须指向新根下的**当前账户目录**，而不是新根本身。
       旧实现调 db.setDataDir(dir) 把 core 的 dataDir 指到根 —— 于是 dbPath 变成
       <新根>/archive.db，而真实库在 <新根>/accounts/<uid>/archive.db：
       下次 persistNow() 会把内存里的库另存一份到根目录，凭空多出一个假库，
       而 accounts/<uid>/archive.db 再也不更新。 */
    const acc = db.currentAccount();
    if (acc) {
      const accDir = keystore.accountDir(dir, acc.id);
      db.setDataDir(accDir);
      db.persistNow();
    }
    /* ★ 索引库也必须跟着搬 ★
       索引库是 sql.js 实例，idxPath 在内存里指着旧文件。不换指向的话，
       下一次 persistIdx 会把索引写回旧目录 —— 症状是「迁移后新建的账户重启就没了」。
       keystore.migrateDataRoot 统一处理：落盘 → closeIndex → 重开索引库到新根。 */
    const mr = await keystore.migrateDataRoot(dir);
    if (!mr.ok) throw new Error(mr.reason || i18n.errKey('settings.errOpenDbFailed'));
    state.writable = db.checkWritable();
    safeAudit(currentUser(), '迁移存储路径', 'storage', '', { to: dir });
    getLog().info(`[操作] 迁移存储路径 完成 → ${dir}（可写: ${state.writable}）`);
    return { dataDir: dir, writable: state.writable };
  });
  handle('storage:open', async () => {
    /* ★ 打开的是**数据根** ★
     *   用户设置里配的就是根目录（指针指向它），打开它才与「数据目录」这一说法一致。
     *   旧实现打开 db.dataDirPath()（旧模型下恰好等于根；一账户一库后那是账户目录，
     *   打开后用户只看到自己那个 accounts/<uid>/ 子目录，找不到其它账户与索引库）。 */
    shell.openPath(keystore.readDataDir());
    return true;
  });
  handle('storage:backup', async p => {
    db.persistNow();
    const pass = p && p.pass ? String(p.pass) : '';
    const filePath = await saveFile({
      title: i18n.t('menu.storageBackupTitle'),
      defaultPath: `archive-full-backup_${compactStampMinute()}.zip`,
      filters: [{ name: i18n.t('menu.zipFilter'), extensions: ['zip'] }]
    });
    if (!filePath) return null;
    /* ★ 备份基准 = **数据根** ★
     *   备份/恢复的单位必须一致（备账户目录、恢复到根 = 文件落错位置，
     *   恢复出来的库没有主人）。索引库（账号体系）也必须一起带走，
     *   否则换机后库还在、账号却全没了。
     *   datadir.listFiles 是递归的 → accounts/<uid>/ 整棵子树自动进包。 */
    const root = keystore.readDataDir();
    /* 索引库是内存态 sql.js，备份前必须显式落盘，否则包里是旧索引 */
    keystore.persistIndex();
    const zipBuf = zipBackup.backupAll(root, pass || undefined);
    await fsp.writeFile(filePath, zipBuf);
    /* 数据库体积口径 = 数据根下所有 .db 之和（索引库 + 各账户业务库 + 副本库）。
     * 旧实现只量单个 archive.db —— 一账户一库后那是「某一个账户的库」，
     * 与「整个数据根的备份」不是一个量级。 */
    const dbSize = diskusage
      .dbFilesOf(root)
      .reduce((s, f) => s + f.bytes, 0);
    // 全量备份（storage:backup）为手动操作，不更新 backup.lastAt——
    // 否则会与自动异地备份调度共用同一时间戳，且原覆盖写把数字改写成字符串（db.nowIso()）
    // 导致 auto-backup.maybe 的 now - last 得 NaN、自动备份调度失效。
    safeAudit(currentUser(), '全量备份', 'storage', '', {
      file: path.basename(filePath),
      dbBytes: dbSize,
      protected: !!pass
    });
    getLog().info(
      `[操作] 全量备份 完成 → ${path.basename(filePath)}（数据库 ${formatBytes(dbSize)}，口令保护：${!!pass}）`
    );
    return filePath;
  });

  // 从备份 zip 恢复：校验完整性 → 覆盖前先留底 → 解压覆盖数据目录 → 热重载数据库
  // ★ noLockGuard：dbError 屏（数据库损坏）与加密库未解锁（locked）态都需要能恢复，
  //   故绕过锁定守卫；身份安全靠「备份口令」+「覆盖前自动留底」保障。
  handle(
    'storage:restore',
    async p => {
      const pass = (p && p.pass) || '';
      const fp = await pickFile({
        title: i18n.t('menu.storageRestoreTitle'),
        filters: [{ name: i18n.t('menu.zipFilter'), extensions: ['zip'] }]
      });
      if (!fp) return null;
      const buf = await fsp.readFile(fp);

      // 1) 校验完整性（L1 哈希 + CRC32；口令加密则 L2 解密）
      const v = zipBackup.verifyBackupZip(buf, pass || undefined);
      if (!v.ok) throw new Error(v.reason || i18n.errKey('common.errBackupVerifyFail'));

      // 1.5) 覆盖前留底：先把当前数据目录打包一份，防误覆盖丢数据。
      //   存 <数据目录父级>/chilldoc-pre-restore/pre-restore_<秒级时间戳>.zip，不加密。
      //   ★ 留底的基准也必须是数据根 ★：备账户目录、恢复数据根 = 备恢复基准不一致。
      const dir = keystore.readDataDir();
      /* Beta.497：从备份恢复审计改在覆盖/重载前写旧索引库（旧写法在 reloadDataDir 后 safeAudit(currentUser(),…)，
       * 此时 db 已关、上下文已清、索引库已换新根 → 抛 errDbNotReady 被吞成 WARN，整条动作没留痕）。 */
      const acc = db.currentAccount();
      if (acc) {
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · 覆盖前 capture 身份写旧索引库事件并落盘，随即打包进留底 zip 作恢复前凭证 */
        db.accounts.event(acc.id, acc.name, acc.mac, '从备份恢复', { file: path.basename(fp), source: 'storage' });
        db.accounts.persistIdx(keystore.ensureDeviceKey());
      }
      try {
        const preDir = path.join(path.dirname(dir), 'chilldoc-pre-restore');
        await fsp.mkdir(preDir, { recursive: true });
        const preZip = path.join(preDir, `pre-restore_${compactStamp()}.zip`);
        /* 留底前先把索引库落盘，否则留底里的是旧索引（新建的账户会凭空消失） */
        keystore.persistIndex();
        await fsp.writeFile(preZip, zipBackup.backupAll(dir));
        safeAudit(currentUser(), '恢复前留底', 'storage', '', { file: path.basename(preZip) });
        getLog().info(`[操作] 从备份恢复 前留底 → ${path.basename(preZip)}`);
      } catch (e) {
        // 留底失败不应阻断恢复主流程，但记录警告
        getLog().warn(`[操作] 从备份恢复 前留底失败：${e.message}`);
      }

      // 2) 解压覆盖到**数据根**
      //   ★ 基准一致性 ★：备份的基准与恢复的目标必须是同一个层级（都是数据根）。
      //   若备份来自旧版本（只含根层 archive.db 而无 accounts/ 树），
      //   解压出来的文件会落在根层 —— 那样恢复出来的库没有主人（索引库里没这个账户）。
      //   故这里显式检查：包里必须含 accounts.idx.db，否则拒绝恢复并说清原因。
      const zipRead = require('../services/zip-read');
      const entries = zipRead.listStoreEntries(buf);
      const names = entries.map(e => e.name);
      if (!names.includes(datadir.INDEX_FILE)) {
        throw new Error(i18n.errKey('settings.errBackupNotRoot'));
      }
      for (const e of entries) {
        if (e.name === 'checksums.json') continue; // 校验摘要不落数据目录
        const target = path.join(dir, e.name);
        await fsp.mkdir(path.dirname(target), { recursive: true });
        await fsp.writeFile(target, e.data);
      }

      // 3) 热重载数据库（关闭当前库 → 写指针 → 重新打开）
      //   ★ reloadDataDir 内建「关旧库 → 关索引库 → 写指针 → 重开索引库 → 回登录门」★
      //   恢复的是一整套账户体系（含索引库），所以必须回到登录门重新选人。
      const r = await keystore.reloadDataDir(dir);
      if (!r.ok) throw new Error(r.reason || i18n.errKey('common.errBackupRestoreFailed', { reason: '' }));

      getLog().info(`[操作] 从备份恢复 完成 → ${path.basename(fp)}（locked: ${!!r.locked}）`);
      return { ok: true, locked: !!r.locked, dataDir: dir };
    },
    { noLockGuard: true }
  );

  // 探测备份 zip 是否口令加密（无需口令，供前端决定是否弹口令框）
  handle('storage:backupEncrypted', async p => {
    const buf = await fsp.readFile(S(p.path));
    return zipBackup.backupEncrypted(buf);
  });

  /* 加载另一个数据库：浏览目录 → 校验是**数据根** → 热切换数据目录并重载库。
   * 场景：跨机迁移 / 打开历史留底（chilldoc-pre-restore）/ 打开任意已备份的数据根。
   * ★ 复用 keystore.reloadDataDir：它已内建「关旧库 → 写指针 → 重开新库 → 清 session」，
   *   换库后强制重新登录（不同库的账号体系 / mac 绑定各自独立），无需在此重复实现。
   *
   * ★ 判定对象从 archive.db 改成「数据根」★
   *   一账户一库后，数据根下**没有** archive.db，只有 accounts.idx.db 与 accounts/ 树。
   *   旧判定 `fs.existsSync(<dir>/archive.db)` 恒为 false —— 「加载另一个数据库」
   *   这个功能在 Beta.335 之后完全不可用，且报的还是「未找到 archive.db」这种
   *   与用户所选目录无关的错。
   *   现统一走 datadir.checkDataRoot（单一判定入口，boot 的「修复数据目录」同源）：
   *     · reason 'not-root' → 用户选到了 accounts/<uid>/ 子目录 → 明确告诉他
   *     · reason 'empty'   → 目录里既没有索引库也没有 accounts/ → 明确告诉他
   */
  handle('storage:openDb', async () => {
    const cur = keystore.readDataDir();
    const dir = await pickDirectory({ title: i18n.t('menu.storageOpenDbTitle'), defaultPath: cur });
    if (!dir) return null;
    const chk = datadir.checkDataRoot(dir);
    if (!chk.ok) {
      throw new Error(
        chk.reason === 'not-root'
          ? i18n.errKey('settings.errNotDataRoot')
          : i18n.errKey('settings.errOpenDbNoFile', { dir })
      );
    }
    if (path.resolve(dir) === path.resolve(cur)) {
      throw new Error(i18n.errKey('common.errSameDir'));
    }
    // 切换前把内存中的库落盘，保证旧目录留下最新状态（persistNow 内部已有 !db 守卫）
    db.persistNow();
    /* Beta.497：切换数据库审计改在 reloadDataDir 前写旧索引库（旧写法在其后 safeAudit(currentUser(),…)，
     * 而 reloadDataDir 已 closeDb+clearAccountContext+closeIndex 并回登录门 → currentUser()=null、db=null → 抛 errDbNotReady 被吞成 WARN，整条动作没留痕）。 */
    const acc = db.currentAccount();
    if (acc) {
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · 切库前 capture 身份写旧索引库事件（谁从旧库切走，语义同退出登录） */
      db.accounts.event(acc.id, acc.name, acc.mac, '切换数据库', { to: dir, source: 'storage' });
      db.accounts.persistIdx(keystore.ensureDeviceKey());
    }
    const r = await keystore.reloadDataDir(dir);
    if (!r.ok) throw new Error(r.reason || i18n.errKey('settings.errOpenDbFailed'));
    getLog().info(`[操作] 加载另一个数据库 → ${dir}（locked: ${!!r.locked}）`);
    return { ok: true, dataDir: dir, locked: !!r.locked };
  });

  /**
   * 存储占用统计（Beta.328 · 「数据存储」页顶部统计块）。
   *
   * 【用户需求】「顶部添加统计板块，用横条统计当前数据储存盘与所有数据库的体积占比」。
   *
   * 【为什么要两级占比】单看"数据库 / 磁盘"这个比例没有信息量：500 GB 的盘上
   *   放 12 MB 的库，占比 0.002%，横条上连 1px 都画不出来。所以同时给：
   *     dbOfVolume —— 数据库在本盘占多少（回答"我占了多少盘"）
   *     dbOfDir    —— 数据库在数据目录里占多少（回答"目录里谁在占地方"）
   *   前者配"本盘已用/剩余"，后者配各 .db 文件明细，两级才讲得通。
   *
   * 【为什么放 storage 域】与 storage:choose / backup 同一个"存储位置"话题，
   *   界面上也在同一张卡里；挂到 cleanup 会让「数据清洗」这个破坏性栏目
   *   多出一个纯查询接口，语义不搭。
   *
   * 【只读，不写审计】统计每秒都可能被刷新（页签来回切），写审计会把日志刷满，
   *   而它不改任何状态。
   *
   * ★ Beta.335：统计基准 = **当前账户目录**，不是数据根 ★
   *   数据根下是 accounts/<uid>/ 整棵树，扫全根会把**其它账户**的库也列进
   *   「明细」里 —— 用户 A 能看到用户 B 有几个库、各占多大。
   *   隔离不是只挡读文档，体量信息也是账户间的边界。
   *   扫当前账户目录：自己看得全（主库 + 副本库 + 整理前备份都在这一层），
   *   别人的一概看不到。磁盘分区信息（volume）来自 statfs，与目录无关，照旧。
   */
  handle('storage:volume', async () => diskusage.storageStats(db.currentAccountDir() || keystore.readDataDir()));
}

module.exports = { registerStorage };
