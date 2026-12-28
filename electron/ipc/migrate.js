'use strict';
/**
 * 换机迁移向导通道（Beta.545，发展方案第 1 阶段任务 1.2）。
 *
 * 三条通道：
 *   migrate:export  —— 导出迁移包（数据根 + migration.json 清单；文件含版本号 + 日期）
 *   migrate:pick    —— 选包并探测（格式/版本校验在此显式拒绝；记下待导入文件，renderer 拿不到路径）
 *   migrate:import  —— 导入（完整性校验 → 共享恢复核心 restore-root → 回登录门）
 *
 * noLockGuard：首次换机时数据根是空的、处于登录门（locked），也必须能导入。
 * 路径不信任渲染层：pick 选中的文件记在主进程闭包里，import 不带路径参数。
 */
const fsp = require('fs').promises;
const path = require('path');
const db = require('../db');
const keystore = require('../keystore');
const migratePack = require('../services/migrate-pack');
const zipBackup = require('../services/zip-backup');
const { restoreRootFromZip } = require('../services/restore-root');
const { pickFile, saveFile } = require('../services/dialog');
const { compactStamp } = require('../services/timefmt');
const { appVersion } = require('../services/appinfo');
const i18n = require('../i18n');
const { handle, currentUser, safeAudit, getLog } = require('./shared');

let pendingMigrate = null; // { file, kind, needPass } —— 只存在主进程，一次性

function registerMigrate() {
  /* 导出迁移包（改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 强制口令：迁移包整包 AES-256-GCM 加密，无口令/少于 8 位显式拒绝） */
  handle('migrate:export', async p => {
    const pass = p && p.pass ? String(p.pass) : '';
    if (!pass) throw new Error(i18n.errKey('common.errMigratePassRequired'));
    if (pass.length < 8) throw new Error(i18n.errKey('settings.errPassMin8'));
    db.persistNow();
    keystore.persistIndex();
    const root = keystore.readDataDir();
    let rows;
    try {
      rows = db.accounts.listAccounts() || [];
    } catch (e) {
      rows = [];
    }
    const accounts = rows.map(a => ({ id: a.id, name: a.name }));
    const hasEncryptedDb = rows.some(a => !!a.encrypted);
    const zipBuf = migratePack.buildMigrationZip(root, { accounts, hasEncryptedDb }, pass);
    const filePath = await saveFile({
      title: i18n.t('menu.migrateExportTitle'),
      defaultPath: `chilldoc-migration_v${appVersion()}_${compactStamp()}.zip`,
      filters: [{ name: i18n.t('menu.zipFilter'), extensions: ['zip'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, zipBuf);
    safeAudit(currentUser(), '导出迁移包', 'storage', '', {
      file: path.basename(filePath),
      accounts: accounts.length,
      encryptedDb: hasEncryptedDb,
      encrypted: true
    });
    getLog().info(`[操作] 导出迁移包 完成 → ${path.basename(filePath)}（${accounts.length} 个账户）`);
    return { path: filePath, accounts: accounts.length };
  });

  /* 选包 + 探测：不认识的格式/更新的版本在这里就拒绝，不等到解压才发现 */
  handle(
    'migrate:pick',
    async () => {
      const fp = await pickFile({
        title: i18n.t('menu.migratePickTitle'),
        filters: [{ name: i18n.t('menu.zipFilter'), extensions: ['zip'] }]
      });
      if (!fp) return null;
      const buf = await fsp.readFile(fp);
      const info = migratePack.inspectMigrationZip(buf);
      let kind;
      if (info.manifest) {
        const m = info.manifest;
        if (m.__broken || m.format !== migratePack.MIGRATION_FORMAT) {
          throw new Error(i18n.errKey('common.errMigrateUnknownFormat'));
        }
        if (Number(m.formatVersion) > migratePack.MIGRATION_FORMAT_VERSION) {
          throw new Error(
            i18n.errKey('common.errMigrateNewerVersion', { ver: String(m.appVersion || m.formatVersion) })
          );
        }
        kind = 'migration';
      } else if (info.hasChecksums) {
        kind = 'backup'; // 旧的全量备份：同一恢复核心，兼容导入
      } else {
        throw new Error(i18n.errKey('common.errMigrateNotPackage'));
      }
      pendingMigrate = { file: fp, kind, needPass: info.needPass };
      return {
        file: path.basename(fp),
        kind,
        needPass: info.needPass,
        appVersion: (info.manifest && info.manifest.appVersion) || '',
        exportedAt: (info.manifest && info.manifest.exportedAt) || '',
        accounts: info.manifest
          ? Array.isArray(info.manifest.accounts)
            ? info.manifest.accounts.length
            : Number(info.manifest.accountCount) || 0
          : 0,
        hasEncryptedDb: !!(info.manifest && info.manifest.hasEncryptedDb)
      };
    },
    { noLockGuard: true }
  );

  /* 导入：用 pick 记下的文件；一次性，失败/成功后都要重新选 */
  handle(
    'migrate:import',
    async p => {
      const cur = pendingMigrate;
      if (!cur || !cur.file) throw new Error(i18n.errKey('common.errMigratePickFirst'));
      const buf = await fsp.readFile(cur.file);
      const pass = p && p.pass ? String(p.pass) : '';
      const v = zipBackup.verifyBackupZip(buf, pass || undefined);
      if (!v.ok) throw new Error(v.reason || i18n.errKey('common.errBackupVerifyFail'));
      /* 成功后才清待导入状态：口令输错 / 校验失败时保留，用户可改口令直接重试（不必重新选包） */
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 解压用 verify 解出的内层 zip（整包加密包先解密；明文包 inner 即原 buf） */
      const r = await restoreRootFromZip(v.inner || buf, {
        action: '换机迁移导入',
        source: 'migrate',
        fileName: path.basename(cur.file)
      });
      pendingMigrate = null;
      getLog().info(`[操作] 换机迁移导入 完成 → ${path.basename(cur.file)}（${cur.kind}，locked: ${!!r.locked}）`);
      return { ok: true, locked: !!r.locked, dataDir: r.dataDir, kind: cur.kind };
    },
    { noLockGuard: true }
  );
}

module.exports = { registerMigrate };
