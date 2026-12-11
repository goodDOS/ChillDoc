'use strict';
/**
 * 数据层聚合入口：保持 `require('./db')` 路径与原有导出签名完全不变，
 * 内部实现按职责拆分到 ./db/* 各模块（core/users/taxonomy/posts/notes/stats/share/seed）。
 * 纯结构重构，行为零变更。
 */
const core = require('./db/core');
const settings = require('./db/settings');
const accounts = require('./db/accounts');
const taxonomy = require('./db/taxonomy');
const posts = require('./db/posts');
const notes = require('./db/notes');
const reminders = require('./db/reminders');
const stats = require('./db/stats');
const maintenance = require('./db/maintenance');
const seed = require('./db/seed');
const { getLog } = require('./services/logger');

/**
 * 安全审计写入（单一入口）：审计失败不应影响主流程（如导出已成功写盘）。
 *
 * 此前 IPC 层（ipc/shared.js）与 service 层（services/lan-share.js）各写了一份
 * 语义相同的 try/catch 包装，风格不一（一个用 getLog().warn、一个内联 warn）。
 * 收敛到此——db 层自带 logger（无 electron 依赖），IPC 与 service 都可直接复用，
 * 避免 ipc/shared 因依赖 electron 而无法被 service 引用。
 */
function safeAudit(userId, action, entity, entityId, detail) {
  try {
    core.audit(userId, action, entity, entityId, detail);
  } catch (e) {
    getLog().warn('audit 写入失败: ' + (e && e.message));
  }
}

module.exports = {
  /* core 公开 API */
  init: core.init,
  closeDb: core.closeDb,
  persist: core.persist,
  persistNow: core.persistNow,
  persistExport: core.persistExport,
  exportBytes: core.exportBytes,
  enableAutoVacuum: core.enableAutoVacuum,
  dbFilePath: core.dbFilePath,
  setDataDir: core.setDataDir,
  dataDirPath: core.dataDirPath,
  checkWritable: core.checkWritable,
  verifyDbIntegrity: core.verifyDbIntegrity,
  getPendingIntegrityWarn: core.getPendingIntegrityWarn,
  writeDbSignature: core.writeDbSignature,
  markIntegrityCompromised: core.markIntegrityCompromised,
  isIntegrityCompromised: core.isIntegrityCompromised,
  getIntegrityReason: core.getIntegrityReason,
  acceptCurrentAsBaseline: core.acceptCurrentAsBaseline,
  recordIntegrityIncident: core.recordIntegrityIncident,
  recordAppIntegrityIncident: core.recordAppIntegrityIncident,
  isEncryptedMode: core.isEncryptedMode,
  isDbFileEncrypted: core.isDbFileEncrypted,
  enableEncryption: core.enableEncryption,
  disableEncryption: core.disableEncryption,
  verifyPass: core.verifyPass,
  nowIso: core.nowIso,
  resetIntegrityState: core.resetIntegrityState,
  setAccountContext: core.setAccountContext,
  clearAccountContext: core.clearAccountContext,
  currentAccount: core.currentAccount,
  currentAccountDir: core.currentAccountDir,
  todayStr: core.todayStr,
  uid: core.uid,
  rnd6: core.rnd6,
  cleanHtml: core.cleanHtml,
  listAudit: core.listAudit,
  verifyAuditChain: core.verifyAuditChain,
  audit: core.audit,
  safeAudit,

  /* 设置（每个账户库一份；身份已移到 db/accounts.js） */
  ...settings,
  /* settings 的命名空间形式：与 accounts 对称，便于按域取用而不必记住平铺了哪些名字 */
  settings,

  /* 分区 / 分类 / 标签 / 字段 */
  ...taxonomy,

  /* 文档 */
  ...posts,

  /* 便签 */
  ...notes,

  /* 时间提醒（Beta.398）：文档与便签共用一张表 */
  ...reminders,

  /* 统计 */
  ...stats,

  /* 库文件维护（VACUUM 整理） */
  ...maintenance,

  /* 演示数据 */
  ...seed,

  /* 账户索引库（身份/密钥元数据，独立于业务库） */
  accounts,

  /* 操作码 / AI 码（住索引库，但按旧的平铺风格暴露，ipc/opcode.js 等照旧调用）
   *
   * ★ 为什么不平铺全部 accounts ★
   *   accounts 里有一堆「索引库生命周期」函数（openIndex / closeIndex / persistIdx /
   *   listAccounts …），那些是 keystore 与 ipc/auth 的内部工具，
   *   平铺出来会让 db.xxx 变成一个什么都有的杂物袋。
   *   这里只平铺「凭据操作」这一族 —— 它们语义上是「用户操作」而非「库管理」，
   *   调用方（ipc/opcode.js、ipc/aicode.js、services/ai-write.js）按 db.hasOpCode 这类
   *   名字调用，与改造前 users.js 的暴露方式一致，不必逐处改。 */
  hasOpCode: accounts.hasOpCode,
  hasAiCode: accounts.hasAiCode,
  verifyOpCode: accounts.verifyOpCode,
  verifyAiCode: accounts.verifyAiCode,
  setOpCode: accounts.setOpCode,
  verifyCurrentOpCode: accounts.verifyCurrentOpCode,
  currentOpCodeMask: accounts.currentOpCodeMask,
  currentAiCodeMask: accounts.currentAiCodeMask,
  resetOpCode: accounts.resetOpCode,
  resetAiCode: accounts.resetAiCode,
  resetOpCodeByPassword: accounts.resetOpCodeByPassword,
  resetOpCodeByAnswers: accounts.resetOpCodeByAnswers,
  revokeOpCode: accounts.revokeOpCode,
  revokeAiCode: accounts.revokeAiCode,
  clearAiCode: accounts.clearAiCode,
  opCodeMask: accounts.opCodeMask,
  aiCodeMask: accounts.aiCodeMask,
  normalizeOpCode: accounts.normalizeOpCode,
  hasPassword: accounts.hasPassword,
  hasSecurityQuestions: accounts.hasSecurityQuestions,
  verifyAnswersOrThrow: accounts.verifyAnswersOrThrow,
  changePassword: accounts.changePassword,
  recoverByAnswers: accounts.recoverByAnswers,
  rebindMac: accounts.rebindMac,
  macHistory: accounts.macHistory,
  securityQuestions: accounts.securityQuestions,
  setSecurityQuestions: accounts.setSecurityQuestions,
  getAccount: accounts.getAccount,
  getAccountByName: accounts.getAccountByName,
  listAccounts: accounts.listAccounts,
  touchLogin: accounts.touchLogin,
  deleteAccount: accounts.deleteAccount,
  unwrapAccountDek: accounts.unwrapAccountDek
};
