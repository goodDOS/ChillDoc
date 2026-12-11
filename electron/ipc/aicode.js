'use strict';
/**
 * AI 专用操作码的设置通道（Beta.332）。
 *
 * 【为什么放在 opcode.js 而不是 api.js】
 *   它操作的是 users 表里的凭据（ai_code），与 api.js 管的 userData 配置、
 *   HTTP 服务生命周期是两类东西。放一起会让「这个文件到底在管什么」变模糊。
 *   但它又确实与「本地接口」强相关 —— 所以在注释里写清关系，而不是物理合并。
 *
 * 【为什么状态里要同时给 has / allowed / canWrite】
 *   界面上「能不能写入」是两个条件的与：
 *   (1) 已设 AI 码；
 *   (2) 本机开关打开。
 *   只给其中一个，前端就得自己再做一次 AND —— 而这次 AND 很容易写错方向
 *   （比如把 || 写成 &&），导致界面显示"可写入"但实际被拒。判定只做在服务端一处。
 */
const db = require('../db');
const i18n = require('../i18n');
const aiWrite = require('../services/ai-write');
const { handle, currentUser } = require('./shared');

function registerAiCode() {
  /** 状态：是否已设、掩码、开关、以及合成后的「能否写入」 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · status 补 canResetByPwd/canResetByAnswers：
   * 弹窗据此决定重置时提供哪几种身份途径，与 opcode:status 同口径，不写第二份判据。 */
  handle('aicode:status', async () => {
    const uid = currentUser();
    if (!uid) return { has: false, mask: '', allowed: false, canWrite: false, canResetByPwd: false, canResetByAnswers: false };
    return {
      ...aiWrite.status(uid),
      canResetByPwd: db.hasPassword(uid),
      canResetByAnswers: db.hasSecurityQuestions(uid)
    };
  });

  /**
   * 生成 / 重置 AI 专用码。
   * @param {object} [p]
   * @param {string} [p.code] 留空则随机生成
   * @returns {{code:string}} 明文（唯一一次完整展示）
   *
   * ★ 刻意不要求任何凭据 ★
   *   见 db/users.js 的 resetAiCode 注释：这个码的影响面只有"新建文档"，
   *   而能坐在设置页点这个按钮的人，本来就能直接改任何文档。
   *   反过来，如果重置 AI 码要先输一次人的操作码，
   *   那么"AI 码可能泄露了"这件事就会变成慌乱中还要先找一个码的阻碍。
   */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 全套移植人工操作码：重置需验身份。
   * by=current 验当前AI码 / password 验登录密码 / answers 验安全问答，三条分支共用 db.resetAiCodeByIdentity
   * （与 opcode:issue 同一套 step-up 模式，凭据判据单一来源）；无 by 且已有码时拒绝，避免绕过验身份。
   * 首次设置（无码）允许直接设，理由同 opcode:issue 末段（已登录即等价验过身份）。 */
  handle('aicode:reset', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    const want = String((p && p.code) || '').trim();
    if (want && !db.normalizeOpCode(want)) throw new Error(i18n.errKey('settings.errOpCodeFormat'));
    const by = String((p && p.by) || '');
    if (by === 'current' || by === 'password' || by === 'answers') {
      const credential =
        by === 'current'
          ? { oldCode: p.oldCode }
          : by === 'password'
            ? { password: p.password }
            : { answers: (p.answers || []).map(a => String(a || '').trim()) };
      return { code: db.resetAiCodeByIdentity(uid, by, credential, want) };
    }
    /* 无 by：仅首次设置（还没有码）允许；已有码必须选一种身份方式 */
    if (db.hasAiCode(uid)) throw new Error(i18n.errKey('settings.errNeedIdentity'));
    return { code: db.resetAiCode(uid, want) };
  });

  /** 撤销：清空列。撤销后 AI 立即无法写入，开关状态保留（用户下次设了新码即可恢复） */
  handle('aicode:revoke', async () => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    db.clearAiCode(uid);
    return true;
  });

  /**
   * 开关。
   * @param {{enabled:boolean}} p
   *
   * ★ 开启前必须已有码 ★
   *   允许"先开开关再设码"会让用户以为开了就能用，而 AI 那边一直收到
   *   「该账号还没有设置 AI 专用操作码」。这里直接拒掉并给出明确原因，
   *   前端据此提示"请先设置 AI 专用操作码"。
   */
  handle('aicode:setEnabled', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    const on = !!(p && p.enabled);
    if (on && !db.hasAiCode(uid)) throw new Error(i18n.errKey('settings.aiCodeNeedSet'));
    aiWrite.setAllowed(uid, on);
    return aiWrite.status(uid);
  });
}

module.exports = { registerAiCode };
