'use strict';
/**
 * 「业务库就绪后」的一次性动作（Beta.335 引入的统一入口）。
 *
 * ★ 为什么需要这个模块 ★
 *   一账户一库之后，程序启动**不再打开业务库** —— 启动只开索引库，
 *   业务库要等用户在登录门选完账户才开。
 *   于是原先挂在启动流程里的那一串「库就绪后」动作全部落空了：
 *     · 界面语言从业务库 settings 表读（display.lang）
 *     · 数据完整性告警（L1+L2+CRC32 启动校验）
 *     · 日志调试标志（debug.captureStack）
 *     · 局域共享按设置自动拉起
 *     · 使用时长计时
 *   它们都写在 main.js 的 `if (!state.locked) { ... }` 里，
 *   而 account-gate 态下 state.locked **恒为 true** —— 一个都不执行。
 *   症状：切到英文界面后主进程弹窗仍是中文；篡改过的库不告警；
 *   开了共享不自动拉起；用量一直不累计。
 *
 * ★ 为什么不挂在 keystore.openAccount 里 ★
 *   openAccount 是「开库」这一件事，混进「开库后要做什么」会让它职责不纯
 *   （且测试里开库不需要触发弹窗）。故独立成模块，由登录通道显式调用。
 *
 * ★ 为什么要求幂等 ★
 *   登录 / 切账户 / 从备份恢复都可能走到这里；重复执行不能叠加副作用
 *   （比如重复弹完整性告警）。故每一项都自己判「该不该做」。
 */
const db = require('../db');
const state = require('../state');
const i18n = require('../i18n');
const { getLog } = require('./logger');

/**
 * 业务库就绪后的收尾动作。
 *
 * @param {object} opts
 * @param {boolean} [opts.silent] true = 不弹任何对话框（后台/无头场景）
 * @returns {Promise<{integrityWarn:string|null, lanStarted:boolean, quitRequested:boolean}>}
 */
async function onBusinessDbReady(opts = {}) {
  const out = { integrityWarn: null, lanStarted: false, quitRequested: false };
  const log = getLog();

  /* ① 界面语言：业务库的 settings 表里才有 display.lang。
     登录门那屏用的是索引库里的镜像值（accounts.ui_lang），登录后才切到本账户的设置。 */
  try {
    i18n.initFromSettings(k => db.getSetting(k));
  } catch (e) {
    /* 读不到就沿用当前语言，不阻断 */
  }

  /* ② 数据完整性告警：读后即清（getPendingIntegrityWarn 的语义），
     所以同一次启动里不会被弹两次。 */
  try {
    const warn = db.getPendingIntegrityWarn();
    if (warn) {
      out.integrityWarn = warn;
      log.warn('数据库完整性校验告警：' + warn);
      /* ★ ① 先落审计链，再弹窗 ★
         顺序不能反：弹窗可能被用户直接杀掉进程（或攻击者脚本化结束），
         而审计链是「有迹可循」的唯一载体，必须最先写下去。
         recordIntegrityIncident 每次启动都会追加一条，因此「被改过」这件事
         不会因为用户点了一次「我知道了」就被清除。 */
      try {
        db.recordIntegrityIncident();
      } catch (e) {
        log.error('完整性事件入审计链失败: ' + e.message);
      }
      if (!opts.silent) {
        // 只读附注随 writable 是否成立决定取舍；文案本身走字典（语言已在上面定好）
        const readOnlyNote = state.writable ? '' : i18n.t('sys.dbReadOnlyNote');
        try {
          const { dialog } = require('electron');
          /* ★ ② 阻断式告警：不再只给一个「继续」按钮 ★
             旧实现是 showMessageBoxSync + 单按钮 ['我知道了，继续']，
             用户唯一能做的就是继续 —— 等于没有选择，被改这件事被一笔带过。
             现在提供明确的两条路：去设置里处理 / 退出程序。
             默认项是「前往设置」而不是「继续使用」，让用户必须先做决定。 */
          const choice = dialog.showMessageBoxSync(null, {
            type: 'warning',
            noLink: true,
            title: i18n.t('sys.dbIntegrityTitle'),
            message: i18n.t('sys.dbIntegrityMsg'),
            detail: warn + readOnlyNote + i18n.t('sys.dbAuditNote'),
            buttons: [i18n.t('sys.dbGotoSettings'), i18n.t('sys.dbQuit')],
            defaultId: 0,
            cancelId: 1
          });
          if (choice === 1) {
            require('electron').app.quit();
            out.quitRequested = true;
          } else {
            // 记下「用户已知悉」这一动作本身，避免后续只看到告警、看不到处置
            try {
              db.safeAudit(null, '完整性告警已确认', 'integrity', 'archive.db', {
                reason: warn,
                writable: state.writable
              });
            } catch (e) {}
          }
        } catch (e) {
          log.error('完整性告警弹窗失败: ' + e.message);
        }
      }
    }
  } catch (e) {
    /* 完整性检查本身抛错不应阻断登录 */
  }

  /* ③ 日志调试标志：与设置页的开关同源 */
  try {
    require('./logger').setDebug(!!db.getSetting('debug.captureStack'));
  } catch (e) {}

  /* ③b 程序文件自检结果的后续处置。
   * 业务库此刻才打开，审计链才写得进去（recordAppIntegrityIncident 依赖业务库）。
   * 与数据完整性告警的区别：程序文件被改通常意味着「换了程序」，
   * 这种情况更严重，但也不能直接把用户挡在门外（有可能是杀软静默改文件、
   * 或用户自己替换了文件想改行为）。所以策略是：
   *   一律记录（审计链 + 日志），一律提示，但写入能力不由它决定 ——
   *   决定只读的是「数据」完整性（state.writable），避免把两件事混淆。
   *
   * ★ 这里只可能报 unpacked 层 ★
   *   程序主体在 app.asar 内，由 exe 二进制里的 Electron 校验守护：
   *   被改则该进程根本起不来（无窗口、无日志、无弹窗，直接退出）。
   *   所以能走到这段代码，说明 app.asar 是原样的，出问题的只可能是
   *   app.asar.unpacked 下的文件。文案必须说清这个层级，避免用户误解
   *   成「主程序被换了」而白白恐慌。 */
  try {
    const ai = state.appIntegrity;
    if (ai && !ai.ok && !ai.missingManifest) {
      try {
        db.recordAppIntegrityIncident(ai);
      } catch (e) {
        log.error('程序文件事件入审计链失败: ' + e.message);
      }
      if (!opts.silent) {
        try {
          const { dialog } = require('electron');
          dialog.showMessageBoxSync(null, {
            type: 'warning',
            noLink: true,
            title: i18n.t('sys.appIntegrityTitle'),
            message: i18n.t('sys.appIntegrityMsg'),
            detail: i18n.t('sys.appIntegrityDetail', {
              scope: ai.scope || 'asar-unpacked',
              reason: ai.reason
            }),
            buttons: [i18n.t('sys.appIntegrityOk')],
            defaultId: 0
          });
        } catch (e) {
          log.error('程序文件告警弹窗失败: ' + e.message);
        }
      }
    }
  } catch (e) {
    log.error('程序文件自检后续处置异常: ' + e.message);
  }

  /* ④ 局域共享：按设置自动拉起（用户在设置里开了共享就应当开机即生效）。
     这是「按账户起」的服务，切账户/登出时由 account-scope 停掉。 */
  try {
    await require('../ipc').lanStartIfEnabled();
    out.lanStarted = true;
  } catch (e) {
    log.warn('局域共享自动启动失败: ' + e.message);
  }

  /* ⑤ 使用时长：只统计解锁后的在线时长 */
  try {
    require('./usage').start();
  } catch (e) {}

  return out;
}

module.exports = { onBusinessDbReady };
