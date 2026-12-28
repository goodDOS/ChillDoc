'use strict';
/**
 * 数据根从 zip 恢复的共享核心（Beta.545，发展方案第 1 阶段任务 1.2）。
 *
 * 【为什么抽出】
 *   「从备份恢复」（storage:restore）与「导入换机迁移包」（migrate:import）做的是
 *   同一件事：校验之后的「留底 → 写索引库事件 → 检查根形态 → 解压覆盖 → 热重载」。
 *   两份实现必然漂移（一份修了留底、另一份没修），故收敛到本服务单一来源。
 *   调用方只负责：选文件、校验完整性（verifyBackupZip）、参数差异（动作名/来源）。
 *
 * 【硬约束】
 *   · 换根只走 keystore.reloadDataDir（唯一入口）。
 *   · reloadDataDir 之后不得再写 safeAudit（db 已关、上下文已清），所以身份事件在覆盖前先写旧索引库。
 *   · checksums.json 与 migration.json 是包内清单，不落数据目录。
 */
const path = require('path');
const fsp = require('fs').promises;
const db = require('../db');
const keystore = require('../keystore');
const datadir = require('./datadir');
const zipRead = require('./zip-read');
const zipBackup = require('./zip-backup');
const { compactStamp } = require('./timefmt');
const i18n = require('../i18n');
const { getLog } = require('./logger');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新建共享恢复核心：storage:restore 与 migrate:import 共用，留底/解压/热重载只一份实现 */
async function restoreRootFromZip(buf, opts = {}) {
  const {
    action = '从备份恢复',
    source = 'storage',
    fileName = '',
    stripNames = ['checksums.json', 'migration.json'],
    onPreBackup
  } = opts || {};
  const dir = keystore.readDataDir();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · reloadDataDir 前 capture 身份写旧索引库事件并落盘（Beta.497 口径保留在此唯一实现） */
  const acc = db.currentAccount();
  if (acc) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · 覆盖前 capture 身份写旧索引库事件并落盘，随即打包进留底 zip 作恢复前凭证（Beta.545 由 storage.js 迁入本共享核心，唯一实现） */
    db.accounts.event(acc.id, acc.name, acc.mac, action, { file: fileName, source });
    db.accounts.persistIdx(keystore.ensureDeviceKey());
  }
  try {
    const preDir = path.join(path.dirname(dir), 'chilldoc-pre-restore');
    await fsp.mkdir(preDir, { recursive: true });
    const preZip = path.join(preDir, `pre-restore_${compactStamp()}.zip`);
    keystore.persistIndex();
    await fsp.writeFile(preZip, zipBackup.backupAll(dir));
    if (typeof onPreBackup === 'function') onPreBackup(path.basename(preZip));
    getLog().info(`[操作] ${action} 前留底 → ${path.basename(preZip)}`);
  } catch (e) {
    getLog().warn(`[操作] ${action} 前留底失败：${e.message}`);
  }
  const entries = zipRead.listStoreEntries(buf);
  const names = entries.map(e => e.name);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 防御：整包加密 zip 未解锁不得直接解压（调用方须传 verifyBackupZip 返回的 inner），否则报「需口令」而非误导性的「不是数据根」 */
  if (names.includes(zipBackup.PAYLOAD_NAME)) throw new Error(i18n.errKey('common.errPackPassRequired'));
  /* 包里必须含索引库，否则「恢复出来的库没有主人」（旧版只含根层 archive.db 的备份） */
  if (!names.includes(datadir.INDEX_FILE)) {
    throw new Error(i18n.errKey('settings.errBackupNotRoot'));
  }
  for (const e of entries) {
    if (stripNames.includes(e.name)) continue; // 校验摘要 / 迁移清单不落数据目录
    const target = path.join(dir, e.name);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, e.data);
  }
  const r = await keystore.reloadDataDir(dir);
  if (!r.ok) throw new Error(r.reason || i18n.errKey('common.errBackupRestoreFailed', { reason: '' }));
  return { ok: true, locked: !!r.locked, dataDir: dir };
}

module.exports = { restoreRootFromZip };
