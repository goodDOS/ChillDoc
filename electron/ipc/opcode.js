'use strict';
/**
 * 操作码通道：状态查询、校验发票、设置/重置。
 *
 * 【为什么设置和重置合并成一个 opcode:issue】
 *   两者的差别只有两处：「用哪个凭据证明自己」（当前码 / 密码 / 安全问答）
 *   和「要不要指定新码」。拆成多个通道会让"首次设置"与"忘记后重置"
 *   各写一遍校验分支，而这两条路最终都落到同一个 writeOpCode。
 *   用 by 参数区分来源，校验逻辑各自一段，落库只有一处。
 *
 * 【为什么明文码只在这里返回一次】
 *   前端拿到后立刻展示给用户抄录，不写进任何 store / settings / 日志。
 *   之后设置页只能拿到掩码（opcode:status 的 mask 字段）。
 *   返回后再无处可查 —— 这是「码不完全展示」的实现方式。
 *   代价是忘记时必须重置，但重置本身有密码与安全问答两条出路，不会锁死。
 */
const db = require('../db');
const i18n = require('../i18n');
const opTicket = require('../services/op-ticket');
const { S, handle, currentUser } = require('./shared');

/** 连续输错的计数（仅用于审计升级，不做锁定 —— 锁定会让攻击者能靠试错把用户锁在门外） */
const failCount = new Map();

function registerOpcode() {
  /* 设置页展示用：是否已设、掩码、是否需要引导去设置 */
  handle('opcode:status', async () => {
    const uid = currentUser();
    if (!uid) return { has: false, mask: '', canSet: false, canResetByPwd: false, canResetByAnswers: false };
    return {
      has: db.hasOpCode(uid),
      mask: db.currentOpCodeMask(),
      /* canSet 与 canResetBy* 是给「弹窗里发现自己没有码」这条路的：
       * 只要已登录就能设首个码（首次设置不需要凭据，理由见 opcode:issue 末段）。
       * 前端据此决定是走「直接设一个」还是「先重置再设」。 */
      canSet: true,
      /* 告诉前端"忘记码时有哪些出路"，避免弹出一个两条路都点不通的死胡同 */
      canResetByPwd: db.hasPassword(uid),
      canResetByAnswers: db.hasSecurityQuestions(uid)
    };
  });

  /**
   * 校验操作码并发票。
   * 校验通过 → 返回 ticket，前端缓存后由 preload 自动附加到后续请求。
   * 失败 → 抛错，前端按 reason 分支（no-opcode 引导设置 / 其他提示重输）。
   */
  handle('opcode:verify', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    const r = db.verifyCurrentOpCode(S(p.code));
    if (r.ok) {
      failCount.delete(uid);
      return { ticket: opTicket.issue(uid), ttl: opTicket.TTL };
    }
    if (r.reason === 'no-opcode') {
      const err = new Error(i18n.errKey('settings.errNoOpCode'));
      err.code = 'NO_OP_CODE';
      throw err;
    }
    if (r.reason === 'no-login') throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    /* 输错：记审计。连续 3 次以上标"疑似猜测"，与 lan 令牌的处理口径一致 ——
     * 单次输错是手滑（尤其 8 位手抄码），连续错才是异常。 */
    const n = (failCount.get(uid) || 0) + 1;
    failCount.set(uid, n);
    db.safeAudit(uid, '操作码校验失败', 'user', uid, { count: n, suspected: n >= 3 });
    const err = new Error(i18n.errKey('settings.errOpCodeWrong'));
    err.code = 'OP_CODE_WRONG';
    throw err;
  });

  /**
   * 设置 / 重置操作码。
   * @param {object} p
   * @param {'current'|'password'|'answers'} p.by   用什么证明身份
   * @param {string} [p.code]        新码（留空则随机生成，用于"设一个我自己想的"）
   * @param {string} [p.oldCode]     by='current' 时的当前码
   * @param {string} [p.password]    by='password' 时的登录密码
   * @param {string[]} [p.answers]   by='answers' 时的 3 组问答
   * @returns {{code:string}} 明文新码（唯一一次完整展示的机会）
   */
  handle('opcode:issue', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInOp'));
    const by = String(p.by || '');
    /* 用户自填的新码：长度与字符集由 db.normalizeOpCode 在落库前把关，
     * 这里只在填写了的情况下做一次提前校验，给出"格式不对"而不是静默生成随机码 */
    const want = String(p.code || '').trim();
    if (want && !db.normalizeOpCode(want)) throw new Error(i18n.errKey('settings.errOpCodeFormat'));

    const has = db.hasOpCode(uid);
    let plain;
    if (by === 'current') {
      if (!has) throw new Error(i18n.errKey('settings.errNoOpCode'));
      const r = db.verifyCurrentOpCode(S(p.oldCode));
      if (!r.ok) throw new Error(i18n.errKey('settings.errOpCodeWrong'));
      plain = db.setOpCode(uid, want);
    } else if (by === 'password') {
      /* ★ want 必须透传 ★ 早期这两条分支只把凭据交给 db，db 内部 writeCode(...,'')
       * 随机生成，用户自填的新码被静默作废；而这里是明文码唯一一次返回的机会，
       * 前端会把随机码当「请抄下」展示。三条分支现在都尊重同一个 want。 */
      plain = db.resetOpCodeByPassword(uid, String(p.password || ''), want);
    } else if (by === 'answers') {
      plain = db.resetOpCodeByAnswers(uid, (p.answers || []).map(a => String(a || '').trim()), want);
    } else {
      /* 首次设置：还没有码，也就没有"当前码"可验。此时允许直接设 ——
       * 前提是已登录（handle 的锁定守卫 + 登录门已经保证）。这不算漏洞：
       * 能走到这里的人已经用密码登录过了，与他用密码再验一次等价。 */
      if (has) throw new Error(i18n.errKey('settings.errOpCodeExists'));
      plain = db.setOpCode(uid, want);
    }
    /* 换了码，旧票据必须作废：否则攻击者在用户改码后仍能用旧票执行 2 分钟 */
    opTicket.revokeUser(uid);
    return { code: plain };
  });
}

module.exports = { registerOpcode };
