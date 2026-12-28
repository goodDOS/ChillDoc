'use strict';
/**
 * 自动异地备份服务
 * - 复用 zip-backup 的全量打包（数据目录下全部数据文件），写入用户指定的「异地」目录
 *   （可指向 U 盘 / 局域网共享 / OneDrive 等云同步目录，实现物理异地）
 * - 自动按保留份数清理旧备份，避免目录无限膨胀
 * - 调度判断（maybe）由主进程 ticker 调用；执行（perform）同时供「立即备份」与退出前备份复用
 */
const fs = require('fs');
const path = require('path');
const { compactStamp } = require('./timefmt');
const datadir = require('./datadir');
const i18n = require('../i18n');
const { appVersion } = require('./appinfo');

/**
 * 当前**数据根**目录（备份基准）。
 *
 * ★ 为什么惰性 require keystore ★
 *   keystore 顶层 require('electron')，在本文件顶部引入它会让纯 Node 环境
 *   （单测、脚本）直接崩。项目内既有范式就是惰性 require（见 services/account-scope.js）：
 *   运行期拿到的是完整 exports，模块缓存保证只初始化一次。
 */
function dataRoot() {
  return require('../keystore').readDataDir();
}

// 精确到秒 + 4 位随机，避免同一分钟内多次备份（连点「立即备份」/定时与退出撞车）同名覆盖
// 日期部分复用 timefmt.compactStamp（YYYYMMDD_HHMMSS），仅额外追加随机后缀。
function stamp() {
  return `${compactStamp()}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * 执行一次异地备份
 *
 * ★ 备份基准 = 数据根（不是当前账户目录）★
 *   与手动全量备份（ipc/storage.js 的 storage:backup）同源：
 *   异地备份要能在换机后还原出「库 + 账号体系」，故基准必须是数据根。
 *   若按账户目录备，恢复出来的库没有主人（索引库里没有这个账户）。
 *
 * @param {object} db          数据层（需 persistNow / dataDirPath / setSetting）
 * @param {object} zipBackup   zip-backup 服务（backupAll）
 * @param {object} opts        { targetDir, retain }
 * @returns {{file:string,name:string,pruned:number,retain:number}}
 */
function perform(db, zipBackup, { targetDir, retain = 5 }) {
  if (!targetDir || !fs.existsSync(targetDir)) throw new Error(i18n.errKey('common.errBackupDirMissing'));
  // 可写性探测（统一走 datadir.assertWritable，探针名与文案一致）
  datadir.assertWritable(targetDir, '备份目标目录');

  // 先强制落盘，确保备份包含最新数据
  db.persistNow();
  /* 索引库是内存态 sql.js，备份前必须显式落盘，否则包里是旧索引
     （恢复后新建的账户会凭空消失）。 */
  try {
    require('../keystore').persistIndex();
  } catch (e) {
    /* 索引库未就绪时跳过：不影响业务库本身的备份 */
  }
  const zipBuf = zipBackup.backupAll(dataRoot());
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 自动备份文件名带程序版本号（版本 + 日期时间 + 随机），便于识别 */
  const name = `archive-auto-backup_v${appVersion()}_${stamp()}.zip`;
  const out = path.join(targetDir, name);
  fs.writeFileSync(out, zipBuf);

  // 仅清理本程序生成的自动备份；保留最近 retain 份
  const keep = Math.max(1, parseInt(retain, 10) || 5);
  const files = fs
    .readdirSync(targetDir)
    .filter(f => /^archive-auto-backup_.*\.zip$/.test(f))
    .map(f => ({ f, t: fs.statSync(path.join(targetDir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  let pruned = 0;
  files.slice(keep).forEach(x => {
    try {
      fs.unlinkSync(path.join(targetDir, x.f));
      pruned++;
    } catch (e) {}
  });

  db.setSetting('backup.lastAt', Date.now());
  return { file: out, name, pruned, retain: keep };
}

/**
 * 调度判断：根据 backup.schedule 与 backup.lastAt 决定是否执行。
 * 不满足时机 / 未配置 / 已锁定时返回 null（不备份）。
 * @returns {null|{file,name,pruned,retain}}
 */
function maybe(db, zipBackup, { locked } = {}) {
  if (locked) return null;
  const schedule = db.getSetting('backup.schedule', 'off');
  if (schedule !== 'daily' && schedule !== 'weekly') return null;
  const target = db.getSetting('backup.targetDir', '');
  if (!target) return null;
  const raw = db.getSetting('backup.lastAt', 0);
  // 历史脏数据兼容：旧版本曾把 backup.lastAt 写成字符串（ISO），归一化为毫秒数字时间戳，
  // 否则 now - last 得 NaN、调度判断恒 false、自动备份失效。
  const last = typeof raw === 'number' ? raw : Date.parse(raw) || 0;
  const now = Date.now();
  const interval = schedule === 'daily' ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000;
  if (last && now - last < interval) return null;
  try {
    return perform(db, zipBackup, { targetDir: target, retain: db.getSetting('backup.retain', 5) });
  } catch (e) {
    return null;
  }
}

module.exports = { perform, maybe };
