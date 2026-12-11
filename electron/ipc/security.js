'use strict';
/**
 * 账户库加密通道：状态查询、启用、关闭、修改口令、查询加密算法。
 *
 * ★ Beta.335（账户完全隔离）重写 ★
 *
 * 旧模型：整个 archive.db 加密，口令 scrypt 派生 AES 密钥，salt 存在文件头里，
 *         解锁时再派一次。「记住口令」把口令经 safeStorage 写进 enc.key。
 * 新模型：**每个账户一个库**，密钥体系改为 DEK + KEK 两层（见 db/accounts.js）：
 *   · DEK：32 字节随机数，真正用来加密该账户的 archive.db；
 *   · KEK：由**登录密码** scrypt 派生，只负责包裹 DEK（存 accounts.idx.db 的 dek_wrap）；
 *   · dek_wrap_recovery：由 3 组安全问答派生第二把 KEK，包同一个 DEK。
 *
 * 因此本文件不再自己派生/保存密钥 —— 全部委托给 keystore.openAccount 与 accounts.js。
 * 保留的三个通道语义对应关系：
 *   security:status   → 当前账户库是否加密（读索引库的 encrypted 标记）
 *   security:enable   → 把当前账户库切到加密（随机 DEK + 当前密码作 KEK）
 *   security:disable  → 解包验证密码后，把库以明文落盘并清掉 dek_wrap
 *
 * ★ 为什么这里没有「改密码」通道 ★
 *   改密码的唯一入口是「设置 → 账户」（users:changePass，见 ipc/auth.js），
 *   它同时更新 pass_hash 与 dek_wrap。两处各写一份必然漂移 ——
 *   一旦某一处只改了一半，就会得到「新密码能解库但登不进」或反之的割裂状态。
 *
 * ★ 为什么改密码不重加密全库 ★
 *   DEK 只有 32 字节，重包一次是 O(1)；重加密整个库是 O(库大小)，
 *   大库要几秒且中途崩溃会留下半个文件。两层密钥的全部意义就在这里。
 *
 * ★ 「记住密码」与 DEK 无关 ★
 *   accounts.encrypted 为 1 时，登录必须输密码解 KEK。
 *   不做「免密登录」，因为一账户一库之后，密码是那个库唯一的开门钥匙 ——
 *   把它缓存在磁盘上等于宣布「隔离只防君子」。
 */
const db = require('../db');
const cryptoSvc = require('../services/crypto');
const { algoLabel } = require('../services/crypto-params');
const i18n = require('../i18n');
const { handle, currentUser, safeAudit } = require('./shared');

/** 取当前登录账户在索引库里的记录（未登录返回 null） */
function currentAccountRow() {
  const ctx = db.currentAccount();
  if (!ctx) return null;
  return db.accounts.getAccount(ctx.id);
}

function registerSecurity() {
  handle(
    'security:status',
    async () => {
      const acc = currentAccountRow();
      return {
        // 新版没有「锁定」态：能走到这里就已登录、库已开。
        locked: false,
        encrypted: !!(acc && acc.encrypted),
        // 保留字段名供旧设置页读取；一账户一库后它就是「该账户库文件是否加密」
        fileEncrypted: !!(acc && acc.encrypted),
        keyFileExists: false, // 免密登录已取消，密钥文件不再存在
        safeStorage: true,
        algo: algoLabel()
      };
    },
    { noLockGuard: true }
  );

  /* 启用加密：为当前账户生成随机 DEK，用**账户登录密码**包一层 KEK 存进索引库，
   * 然后把库重写成密文。
   *
   * ★ 为什么不再有「独立的数据库口令」★
   *   一账户一库之后，账户库的密钥只能由该账户的登录密码派生（见 keystore.openAccount）。
   *   若这里另设一个独立口令去包 DEK，用户下次用登录密码登录就解不开库 ——
   *   数据等于永久锁死，且没有任何提示。所以「启用加密」这一步只做身份确认：
   *   输入当前登录密码，验证通过即用它派生 KEK。
   *
   * ★ 顺序：先把 dek_wrap 写进索引库，再让库落盘为密文 ★
   *   反过来的话，中间崩溃会得到一个「已加密但没人知道钥匙」的库 —— 数据等于丢了。
   *   按这个顺序，最坏情况是「索引库说加密了、库其实还是明文」，
   *   下次登录照样能开（明文分支），只是加密没生效，用户可重试。 */
  handle('security:enable', async p => {
    const ctx = db.currentAccount();
    if (!ctx) throw new Error(i18n.errKey('settings.errNotLoggedInChangePass'));
    const pass = String(p.pass || '');
    const row = currentAccountRow();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户禁切换加密：
     *   Beta.467 的理由（随机密码遗忘→库锁死）已随正常账户化消失；现保留禁加密是因为
     *   AI 账户供 MCP 无人值守开库，加密会让每次开库依赖密码派生 DEK，破坏自动化。
     *   改密已放开（见 auth.js users:changePass），此处仅限加密开关，二者职责分离。 */
    if (row && row.kind === 'ai-test') throw new Error(i18n.errKey('settings.errAiTestNoEncryptionChange'));
    if (row && row.encrypted) throw new Error(i18n.errKey('settings.errAlreadyEncrypted'));
    /* 身份确认：必须能用这个口令解开账户的登录哈希，否则派生出的 KEK 开不了库 */
    if (!db.accounts.verifyPassword(ctx.id, pass)) {
      throw new Error(i18n.errKey('settings.errPassWrong'));
    }
    const dek = cryptoSvc.randomDek();
    db.accounts.setEncrypted(ctx.id, pass, dek);
    try {
      db.enableEncryption({ key: dek });
    } finally {
      dek.fill(0);
    }
    safeAudit(currentUser(), '启用账户库加密', 'security', '', {});
    return { encrypted: true };
  });

  /* 关闭加密：先把库写成明文，再清索引库的 dek_wrap。
   * 这个顺序同样是为了「中途崩溃也不丢数据」：先清 wrap 再写明文，
   * 崩溃后就是一个标着未加密、实际是密文的文件 —— 打不开了。 */
  handle('security:disable', async p => {
    const ctx = db.currentAccount();
    if (!ctx) throw new Error(i18n.errKey('settings.errNotLoggedInChangePass'));
    const pass = String(p.pass || '');
    const row = currentAccountRow();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户禁关加密（与 enable 同口径；本就未加密，堵住状态绕道） */
    if (row && row.kind === 'ai-test') throw new Error(i18n.errKey('settings.errAiTestNoEncryptionChange'));
    if (!row || !row.encrypted) throw new Error(i18n.errKey('settings.errNotEncrypted'));
    // 用密码解一次 DEK 即验证身份（解不开就是密码错）
    const dek = db.accounts.unwrapAccountDek(row, pass);
    if (!dek) throw new Error(i18n.errKey('settings.errPassWrong'));
    dek.fill(0);
    db.disableEncryption();
    db.accounts.clearEncrypted(ctx.id);
    safeAudit(currentUser(), '关闭账户库加密', 'security', '', {});
    return { encrypted: false };
  });
}

module.exports = { registerSecurity };
