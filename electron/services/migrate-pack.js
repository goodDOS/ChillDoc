'use strict';
/**
 * 换机迁移包格式（Beta.545，发展方案第 1 阶段任务 1.2）。
 *
 * 形态：与全量备份完全相同的 zip（数据根全部文件 + checksums.json 摘要），
 * 额外带一份 migration.json 清单（写入 checksums，校验链一致）。
 *   - 复用 zip-backup.backupAll / verifyBackupZip：不另写压缩、不另写校验；
 *   - 清单显式携带 format / formatVersion / appVersion：版本不认识就拒绝，不猜、不硬读；
 *   - 旧的全量备份（无 migration.json）按 kind='backup' 兼容导入（同一恢复核心）。
 */
const zipBackup = require('./zip-backup');
const zipRead = require('./zip-read');
const packProtect = require('./pack-protect');
const { APP_NAME, appVersion, exportStamp } = require('./appinfo');

const MIGRATION_FORMAT = 'chilldoc-migration';
const MIGRATION_FORMAT_VERSION = 1;
const MANIFEST_NAME = 'migration.json';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 迁移包必须加密（用户要求）：口令存在时整包（数据根 + checksums + 完整清单）整体封进 PACKZIP1，外层只留 migration.json 信封（不含账户名）；无口令仍返回明文内层 zip（兼容旧包与测试） */
function buildMigrationZip(dataDir, meta = {}, pass) {
  const manifest = {
    format: MIGRATION_FORMAT,
    formatVersion: MIGRATION_FORMAT_VERSION,
    app: APP_NAME,
    appVersion: appVersion(),
    exportedAt: exportStamp(),
    accounts: Array.isArray(meta.accounts) ? meta.accounts : [],
    hasEncryptedDb: !!meta.hasEncryptedDb
  };
  const inner = zipBackup.backupAll(dataDir, undefined, [
    { relPath: MANIFEST_NAME, content: JSON.stringify(manifest, null, 2) }
  ]);
  if (!pass) return inner;
  /* 信封：只放格式/版本/时间/账户数量/是否加密库；账户名等明细只存在加密内层，明文侧不泄漏 */
  const envelope = {
    format: manifest.format,
    formatVersion: manifest.formatVersion,
    app: manifest.app,
    appVersion: manifest.appVersion,
    exportedAt: manifest.exportedAt,
    encrypted: true,
    accountCount: manifest.accounts.length,
    hasEncryptedDb: manifest.hasEncryptedDb
  };
  return zipBackup.buildZip([
    { absPath: null, relPath: zipBackup.PAYLOAD_NAME, buffer: packProtect.encryptZip(inner, pass) },
    { absPath: null, relPath: MANIFEST_NAME, buffer: Buffer.from(JSON.stringify(envelope, null, 2), 'utf8') }
  ]);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 读取清单（缺失/损坏返回 null/__broken，由调用方显式拒绝） */
function readManifest(buf) {
  for (const e of zipRead.listStoreEntries(buf)) {
    if (e.name !== MANIFEST_NAME) continue;
    try {
      return JSON.parse(Buffer.from(e.data).toString('utf8'));
    } catch (e) {
      return { __broken: true };
    }
  }
  return null;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导入前探测：兼容整包加密迁移包（外层 payload.enc + 信封 manifest，needPass=true）与旧明文迁移包 / 旧全量备份 */
function inspectMigrationZip(buf) {
  const names = zipRead.listStoreEntries(buf).map(e => e.name);
  const hasPayload = names.includes(zipBackup.PAYLOAD_NAME);
  return {
    manifest: readManifest(buf),
    hasChecksums: names.includes('checksums.json') || hasPayload,
    needPass: hasPayload || zipBackup.backupEncrypted(buf),
    encrypted: hasPayload
  };
}

module.exports = {
  MIGRATION_FORMAT,
  MIGRATION_FORMAT_VERSION,
  MANIFEST_NAME,
  buildMigrationZip,
  inspectMigrationZip
};
