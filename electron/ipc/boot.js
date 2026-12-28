'use strict';
/**
 * 启动引导通道：app:boot 按 state.mode 返回三种载荷（error / account-gate / app），
 * 渲染层据此决定展示修复屏、登录门还是主界面。锁定守卫绕过（noLockGuard）。
 */
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const keystore = require('../keystore');
const state = require('../state');
const datadir = require('../services/datadir');
const { pickDirectory } = require('../services/dialog');
const i18n = require('../i18n');
const { handle } = require('./shared');


/**
 * 从 package.json 读取某个依赖的**已安装**版本。
 *
 * 为什么不写死在渲染层：关于页要展示「引用了哪些开源组件」，
 * 手工维护的版本号一定会过期（Beta.318 时就出现过 README 还写着 0.1.0 的情况）。
 * 这里直接读锁文件里解析后的版本；读不到就返回 ''（渲染层不显示该行），
 * 不猜、不编。
 *
 * @param {string} name 包名
 * @returns {string} 形如 '3.6.5'；未安装时为空串
 */
function depVersion(name) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
    const raw = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }[name];
    // manifest 里是 '^3.6.5' 这种范围写法，去掉前缀只留版本号
    return String(raw || '').replace(/^[\^~>=<\s]+/, '');
  } catch {
    return '';
  }
}

function versions() {
  return {
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    // 关于页「开源组件」用：编辑器内核与两个图标库
    tiptap: depVersion('@tiptap/vue-3'),
    antdIcons: depVersion('@ant-design/icons-svg'),
    lucide: depVersion('lucide-static')
  };
}

/**
 * 完整性状态快照（供渲染层展示）。
 *
 * 【为什么要拆成 db / app 两块，而不是一个布尔】
 *   两者后果完全不同，前端的提示文案与处置建议也不同：
 *     - db 不通过 → 数据被改过：已强制只读，建议从备份恢复；
 *     - app 不通过 → 程序被改过：数据仍可写，但「这份程序是否可信」存疑。
 *   混成一个 integrityOk 会让前端说不出「哪里不对」。
 *
 * 【为什么 db 侧要读 getIntegrityReason 而不是 getPendingIntegrityWarn】
 *   后者是「读后即清」的一次性弹窗载体，主进程启动时已消费掉（用于弹窗）。
 *   这里要的是常驻状态，故必须用 reason + isIntegrityCompromised 组合。
 *   （db 为 null 时——锁定态/打开失败——调用会抛错，故全部包在 try 里。）
 */
function integritySnapshot() {
  const out = {
    db: { compromised: false, reason: null },
    app: null
  };
  try {
    out.db.compromised = !!db.isIntegrityCompromised();
    out.db.reason = out.db.compromised ? db.getIntegrityReason() : null;
  } catch (e) {
    /* db 未就绪：保持默认的「无问题」，避免把「没打开」误报成「被篡改」 */
  }
  const ai = state.appIntegrity;
  if (ai) {
    out.app = {
      ok: ai.ok !== false,
      missingManifest: !!ai.missingManifest,
      // scope 标注本次自检覆盖的是哪一层：
      //   'asar-unpacked' = 只守 app.asar 之外的文件（asar 本体由 exe 内 Electron 校验守护）
      //   'app-files'     = 全量守 app 目录（asar:false 的旧部署方式）
      // 前端据此把文案说准，避免用户把「附带运行时文件被改」误读成「主程序被换」。
      scope: ai.scope || 'asar-unpacked',
      // 程序主体是否由 exe 内部的 Electron 校验守护（asar 部署恒为 true）。
      // 供前端在文案里声明「主程序那一层由可执行文件自身保证，被改则根本起不来」。
      asarGuarded: ai.scope !== 'app-files',
      reason: ai.reason || null,
      checked: ai.checked || 0,
      modified: ai.modified || [],
      missing: ai.missing || [],
      added: ai.added || []
    };
  }
  return out;
}

function registerBoot() {
  handle(
    'app:boot',
    async () => {
      /* ★ 三种返回形态，取代原来的「锁定 / 完整」两态 ★
       *
       *   ① error     索引库打不开（数据根损坏/被占用）→ 前端显示修复屏
       *   ② account-gate 已开索引库、尚未选人       → 前端显示登录门
       *   ③ app       某账户的业务库已打开          → 前端显示主界面
       *
       * 之所以把「账户列表」放在 gate 载荷里而不是让前端单独调 accounts:list：
       * 登录门首屏要同时渲染「账户列表 + 上一个账户的主题/语言」，
       * 分两次 IPC 会先白一帧再上色；一次给全就没有这个闪烁。
       */
      if (state.mode === 'error' || state.indexError) {
        return {
          mode: 'error',
          scope: 'index',
          glassMode: db.accounts.getGlassMode(),
          /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · boot 载荷带设备级色盲模式（登录门/错误屏首屏也要按用户选择渲染） */
          colorBlind: db.accounts.getColorBlind(),
          lastTheme: db.accounts.getLastTheme(),
          /* Beta.348 第十七节：语言也有设备级「最后一次」（meta.lastLang），
             与 lastTheme 对称 —— 索引库都开不了时也要尽量用对语言。 */
          lastLang: db.accounts.getLastLang(),
          message: state.indexError || state.dbError,
          mac: keystore.getMac(),
          writable: false,
          versions: versions(),
          integrity: integritySnapshot()
        };
      }

      if (state.mode !== 'app') {
        // 登录门：账户列表 + 上一次的主题/语言（供门页首屏直接用对配色）
        const list = db.accounts.isOpen()
          ? db.accounts.listAccounts().map(a => ({
              id: a.id,
              name: a.name,
              mac: a.mac,
              createdAt: a.created_at,
              lastLogin: a.last_login,
              encrypted: !!a.encrypted,
              theme: a.ui_theme,
              lang: a.ui_lang,
              hasOpCode: !!a.has_op,
              hasAiCode: !!a.has_ai,
              /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 登录门列表带 kind：渲染「AI 测试」徽标与免密进入 */
              kind: a.kind === 'ai-test' ? 'ai-test' : 'human',
              /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 登录门列表带 macBound（已在另一台设备关闭绑定的账户一眼可辨） */
              macBound: db.accounts.isMacBound(a),
              last: a.id === db.accounts.getMeta('lastAccount')
            }))
          : [];
        const lastId = db.accounts.isOpen() ? db.accounts.getMeta('lastAccount') : null;
        const lastAcc = lastId ? list.find(x => x.id === lastId) : null;
        return {
          mode: 'account-gate',
          glassMode: db.accounts.getGlassMode(),
          /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · boot 载荷带设备级色盲模式（登录门/错误屏首屏也要按用户选择渲染） */
          colorBlind: db.accounts.getColorBlind(),
          lastTheme: db.accounts.getLastTheme(),
          /* ★ 语言：设备级优先，账户镜像兜底 ★
             lastLang = 上次在**登录门**选的语言（lang:gateSet 写的，登录前唯一的持久化出口）；
             ui_lang = 上一个登录账户的个人语言镜像。
             门页顺序必须是「设备级 → 镜像」：用户在门页刚选过的语言不能被上一个账户的
             镜像盖回去，否则「选了没反应」的观感又回来了。
             登录后（app 分支）仍以本人 settings['display.lang'] 为准，此处不参与。 */
          lastLang: db.accounts.getLastLang(),
          accounts: list,
          lastAccountId: lastId,
          theme: lastAcc ? lastAcc.theme : null,
          lang: lastAcc ? lastAcc.lang : null,
          gateError: state.accountError || null,
          mac: keystore.getMac(),
          writable: false,
          versions: versions(),
          integrity: integritySnapshot()
        };
      }

      const settings = db.allSettings();
      return {
        mode: 'app',
        glassMode: db.accounts.getGlassMode(),
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · boot 载荷带设备级色盲模式（app 态） */
        colorBlind: db.accounts.getColorBlind(),
        lastTheme: db.accounts.getLastTheme(),
        user: state.account,
        settings,
        mac: keystore.getMac(),
        writable: state.writable,
        encrypted: db.isEncryptedMode(),
        versions: versions(),
        dataDir: db.dataDirPath(),
        integrity: integritySnapshot()
      };
    },
    { noLockGuard: true }
  );

  /**
   * 人工确认「接受当前数据内容为签名基准」——唯一的洗白出口。
   *
   * 场景：用户确认那次「不一致」是自己造成的（如手工修过库、或从别处拷来了
   * 一个内容正确但签名对不上的库），愿意以现状为新基准。
   * 该动作本身会进审计链（action='重建完整性基准'），因此「谁在什么时候把基准挪了」
   * 同样有迹可循 —— 这是唯一允许主动清除告警的路径，绝不做静默自动清除。
   */
  handle('security:acceptIntegrityBaseline', async userId => {
    const okDone = db.acceptCurrentAsBaseline();
    if (!okDone) throw new Error(i18n.errKey('common.errBaselineNoDb'));
    state.writable = db.checkWritable() && !db.isIntegrityCompromised();
    try {
      db.safeAudit(userId || null, '重建完整性基准', 'integrity', 'archive.db', { writable: state.writable });
    } catch (e) {}
    return { writable: state.writable };
  });

  /**
   * 数据根不可用时的修复通道：重新指向一个**含 accounts.idx.db 的根目录**。
   *
   * ★ 必须拒绝账户子目录 ★
   *   用户很容易选到 `accounts/<uid>/` —— 那里确实有 archive.db，看着像数据目录。
   *   可是它不是根：写进去的 accounts/ 会嵌在那个人账户里，
   *   索引库与其余账户当场失联，而且很难解释、很难修回来。
   *   所以这里显式识别「自己就在 accounts/ 下面」并给出明确理由。
   */
  handle(
    'app:repairDataDir',
    async () => {
      const dir = await pickDirectory({ title: i18n.t('sys.pickDataDirTitle'), create: true });
      if (!dir) return null;
      datadir.assertWritable(dir);
      const inAccounts = path.basename(path.dirname(path.resolve(dir))) === 'accounts';
      if (inAccounts) {
        throw new Error(i18n.errKey('settings.errNotDataRoot'));
      }
      const hasIdx = fs.existsSync(path.join(dir, 'accounts.idx.db'));
      if (!hasIdx && !fs.existsSync(path.join(dir, 'accounts'))) {
        throw new Error(i18n.errKey('settings.errNoArchiveDb', {}));
      }
      const r = await keystore.reloadDataDir(dir);
      if (!r.ok) return { ok: false, dataDir: dir, reason: r.reason || i18n.t('sys.dbStillCantOpen') };
      return { ok: true, dataDir: dir };
    },
    { noLockGuard: true }
  );

  /** 退出应用（数据根不可用屏等场景，绕过锁定守卫） */
  handle(
    'app:quit',
    async () => {
      app.quit();
    },
    { noLockGuard: true }
  );
}

module.exports = { registerBoot };
