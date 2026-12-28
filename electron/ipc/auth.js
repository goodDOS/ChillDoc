'use strict';
/**
 * 账户通道：注册 / 登录 / 登出 / 改密 / 改绑设备 / 安全问答。
 *
 * ★★ 一账户一库后这个文件是最关键的一处 ★★
 *   身份全部在索引库（accounts.idx.db），业务库在 `accounts/<uid>/archive.db`。
 *   于是「登录」这件事不再只是「校验密码然后写一行 session」，
 *   而是「校验密码 → 打开那个人的库 → 注入账户上下文」。
 *   三步任一步失败都必须回到登录门，绝不能留下「密码对了但库没开」的半成品 ——
 *   那种情况下前端会进入业务界面，然后每个通道都在 null 库上炸。
 */
const fs = require('fs');
const crypto = require('crypto');
const db = require('../db');
const keystore = require('../keystore');
const cryptoSvc = require('../services/crypto');
const arp = require('../services/arp-lookup');
const i18n = require('../i18n');
const state = require('../state');
const { S, handle, currentUser } = require('./shared');

const ACC = () => db.accounts;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.467 · 沙盒账户名固定 ASCII 常量：
 *   Beta.466 曾用 i18n.t('sys.aiTestName') 取名，随界面语言漂移（AI Test / AI テスト / AI 测试…），
 *   而账户名是落库身份标识，不该随 UI 语言变；kind='ai-test' 才是唯一性判据，名字仅供显示。
 *   已有沙盒账户保留原名（不为旧数据背包袱），不影响复用（getAiTest 按 kind 查）。 */
const AI_TEST_ACCOUNT_NAME = 'AI Test Account';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 randPassword/PW_ALPHABET：
 *   Beta.466 沙盒随机密码已废除（AI 账户改由用户自设密码+问答，全权身份靠 kind 判据），
 *   函数无引用即死代码，按 no-duplicate-code 直接删除，不留"暂时保留"的副本。 */

function registerAuth() {
  /* ---------- 注册 ----------
   * 顺序：建索引行 → 建目录 → 开库（空目录会 migrate 出完整表结构）。
   * 任一步失败要**整体回滚**：删索引行 + 删目录。
   * 不这么做的话，用户会看到一个能登录、但库开不了的账户，
   * 而且再也注册不了同名账号（名字被那行占着）。 */
  handle(
    'users:register',
    async p => {
      const mac = keystore.getMac();
      const password = String(p.password || '');
      /* 新账户默认开启加密：密钥由登录密码派生，用户零额外成本，
       * 而且「数据在盘上是密文」这件事不该是个需要用户理解的选项。
       * 需要明文库里做迁移/排障时，设置页可关闭。 */
      const encrypted = p.encrypted === false ? 0 : 1;
      const dek = encrypted ? crypto.randomBytes(32) : null;
      const kekSalt = encrypted ? cryptoSvc.randomSalt() : null;
      /* 操作码：注册时引导用户自己填一个。
       * ★ 必须在这里显式校验，不能依赖 writeCode 的兜底 ★
       *   writeCode 遇到非法输入会**静默生成一个随机码**（见 db/accounts.js）。
       *   若不校验，用户以为自己设了 AB3K9XQZ，实际生效的却是另一个随机码，
       *   而他永远不知道那个码是什么 —— 表现为「操作码怎么输都不对」。
       *   格式判定复用 accounts.normalizeOpCode（唯一口径：去分隔符后正好 8 位字母数字）。 */
      const rawOpCode = String(p.opCode || '').trim();
      if (!rawOpCode) throw new Error(i18n.errKey('settings.errOpCodeRequired'));
      if (!ACC().normalizeOpCode(rawOpCode)) throw new Error(i18n.errKey('settings.errOpCodeFormat'));
      const acc = ACC().createAccount({
        name: S(p.name),
        mac,
        password,
        secQa: p.secQa,
        encrypted,
        dek,
        kekSalt,
        /* ★ Beta.348：注册时记下本机 IP ★
         *   同机多账户 MAC/IP 完全相同，光靠它们分不清是谁；
         *   IP 仍要记 —— 它配合「注册序号」才能拼出完整身份
         *   （同一台机器上第 2 个账户：MAC 相同、IP 相同、序号 2）。
         *   取不到 IP（离线）时记空串，不编造。 */
        ip: arp.localIp()
      });
      const dir = keystore.accountDir(keystore.readDataDir(), acc.id);
      try {
        fs.mkdirSync(dir, { recursive: true });
        const row = ACC().getAccount(acc.id);
        const r = await keystore.openAccount(row, password);
        if (!r.ok) throw new Error(r.reason || i18n.errKey('sys.dbOpenFailed'));
        ACC().touchLogin(acc.id);
        /* 落操作码：必须早于 persistIdx —— setOpCode 只改索引库内存态，
         * 索引库落盘后才算真的写进去了。 */
        ACC().setOpCode(acc.id, rawOpCode);
        ACC().event(acc.id, acc.name, mac, '注册新用户', {});
        ACC().persistIdx(keystoreDeviceKey());
        // 新库要立刻有一条自己写的审计：空的审计链在界面上看起来像「功能坏了」
        db.safeAudit(acc.id, '注册新用户', 'user', acc.id, { name: acc.name });
        if (dek) dek.fill(0);
        return { id: acc.id, name: acc.name, mac: acc.mac };
      } catch (e) {
        // 回滚：先关可能半开的库，再删目录与索引行
        try {
          db.closeDb();
          db.clearAccountContext();
          state.mode = 'account-gate';
          state.locked = true;
          state.account = null;
        } catch (err) {
          /* 复位失败不掩盖原始错误 */
        }
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch (err) {
          /* 目录删不掉（被占用）也比留一个打不开的账户好 */
        }
        try {
          ACC().deleteAccount(acc.id);
          ACC().persistIdx(keystoreDeviceKey());
        } catch (err) {
          /* 同上 */
        }
        throw e;
      }
    },
    { noLockGuard: true }
  );

  /* ---------- AI 测试账户（Beta.466 建，Beta.471 正常账户化，Beta.474 完全免密）----------
   * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 用户要求「取消 AI 测试账户登录密码体系 — 完全免密」：
   *   不收用户密码/问答（主进程内部生成强凭据满足 DB 不变量），进入走 users:aiTestEnter 免密直进，
   *   删除走 users:aiTestDelete 不验密。Beta.471 的「创建密码+问答 / 进入输密码 / 删除验密」口径反转。
   *
   * 不变量（Beta.474）：
   *   ① 全机唯一：kind='ai-test' 只允许一个，已存在则拒绝再建；
   *   ② DB 凭据不变量零改动：createAccount 仍要密码≥6 + 3组问答，由主进程内部随机生成满足，用户不接触；
   *   ③ 不加密：全权能力来自 kind='ai-test'（mcp-debug.isActive 判据），无需操作码；
   *   ④ 登录收尾单一来源：users:login 与 users:aiTestEnter 共用 finishLogin，审计/票据/皮肤全照常；
   *   ⑤ 删除连同文档数据一起删（删库目录 + 删索引行 + 审计），仅免「验密码」一步。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.473 · 纠正旧口径：全权靠 kind 判据、不设操作码（setOpCode('')）。 */
  handle(
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 创建 AI 账户：用户设密码+问答，全机唯一，不再返回明文凭据 */
    'users:aiTestCreate',
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 参数名改 `_p`：Beta.474 起创建 AI 账户完全免密、
     * 不再读任何入参，lint no-unused-vars 报错；语义不变（IPC 仍接收调用方参数，只是不消费） */
    async _p => {
      const mac = keystore.getMac();
      if (ACC().getAiTest()) throw new Error(i18n.errKey('settings.errAiTestExists'));
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 账户不向用户要密码/问答，
       * 由主进程内部生成强凭据满足 createAccount 的既有不变量（密码≥6、3组问答），凭据不入界面、不回显。
       * 用户无需记忆——进入/删除都按 kind 免密完成，口令仅用于填 DB 必填字段。 */
      const password = crypto.randomBytes(24).toString('hex');
      const internalSecQa = [0, 1, 2].map(i => ({
        q: `internal-${i}-${crypto.randomBytes(8).toString('hex')}`,
        a: crypto.randomBytes(24).toString('hex')
      }));
      const acc = ACC().createAccount({
        name: AI_TEST_ACCOUNT_NAME,
        mac,
        password,
        secQa: internalSecQa,
        encrypted: false,
        ip: arp.localIp(),
        kind: 'ai-test'
      });
      const dir = keystore.accountDir(keystore.readDataDir(), acc.id);
      try {
        fs.mkdirSync(dir, { recursive: true });
        const fresh = ACC().getAccount(acc.id);
        const r = await keystore.openAccount(fresh, password);
        if (!r.ok) throw new Error(r.reason || i18n.errKey('sys.dbOpenFailed'));
        ACC().setOpCode(acc.id, ''); // 全权靠 kind 判据，不设操作码（Beta.471 口径）
        ACC().event(acc.id, acc.name, mac, '注册新用户', { kind: 'ai-test' });
        ACC().persistIdx(keystoreDeviceKey());
        db.safeAudit(acc.id, '注册新用户', 'user', acc.id, { name: acc.name, kind: 'ai-test' });
      } catch (e) {
        /* 回滚：关半开的库 → 删目录 → 删索引行（与 users:register 同一手法） */
        try {
          db.closeDb();
          db.clearAccountContext();
          state.mode = 'account-gate';
          state.locked = true;
          state.account = null;
        } catch (err) {
          /* 复位失败不掩盖原始错误 */
        }
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch (err) {
          /* 目录删不掉也比留一个打不开的账户好 */
        }
        try {
          ACC().deleteAccount(acc.id);
          ACC().persistIdx(keystoreDeviceKey());
        } catch (err) {
          /* 同上 */
        }
        throw e;
      }
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 创建后关库回门禁态：
       * 完全免密不等于自动登录——创建完成后仍停在登录门，用户点账户行走 aiTestEnter 免密进入。 */
      try {
        keystore.closeAccount();
      } catch (e) {
        /* 已经是门禁态时忽略 */
      }
      return { id: acc.id, name: acc.name, mac: acc.mac, kind: 'ai-test' };
    },
    { noLockGuard: true }
  );

  /* ---------- AI 测试账户：免密进入（Beta.474 完全免密）----------
   * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 用户要求取消 AI 账户登录密码体系：
   *   按 kind 取全机唯一的 ai-test 账户 → 开库（不加密，内部口令不参与解密）→ 走统一登录收尾 finishLogin。
   *   不验任何用户密码；MAC 绑定仍由 getAiTest 的行 + openAccount 上下文保证（本机物理身份）。 */
  handle(
    'users:aiTestEnter',
    async () => {
      const mac = keystore.getMac();
      const row = ACC().getAiTest();
      if (!row) throw new Error(i18n.errKey('settings.errUserNotFound'));
      /* AI 账户 encrypted:false —— openAccount 的 password 参数不参与解密，传空串即可 */
      const r = await keystore.openAccount(row, '');
      if (!r.ok) {
        const e = new Error(r.reason || i18n.errKey('sys.dbOpenFailed'));
        e.code = 'ACCOUNT_OPEN_FAILED';
        throw e;
      }
      return finishLogin(row, mac);
    },
    { noLockGuard: true }
  );

  /* ---------- AI 测试账户：免验密删除（Beta.474 完全免密）----------
   * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 用户「完全免密」：删除不再验密码。
   *   保留 Beta.471 的「连同文档数据一起删」（关库 → 删库目录 → 删索引行 → 审计）；按 kind 判据收口，
   *   人类账户在结构上不可达。 */
  handle(
    'users:aiTestDelete',
    async () => {
      const row = ACC().getAiTest();
      if (!row) return { deleted: false };
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：删除不验密码。
       * 用户明确选择「完全免密」覆盖默认验密口径；人类账户删除仍走验密通道，不受影响。 */
      /* 防御：若当前登录的恰好是它，先按登出语义关库，绝不能在库开着时 rm 它的目录 */
      if (state.account && state.account.id === row.id) keystore.closeAccount();
      const dir = keystore.accountDir(keystore.readDataDir(), row.id);
      fs.rmSync(dir, { recursive: true, force: true });
      /* 先审计再删行：删行后 currentUser 关联没了，故用 row 的快照信息 */
      ACC().event(row.id, row.name, keystore.getMac(), '删除 AI 测试账户', {});
      ACC().deleteAccount(row.id);
      ACC().persistIdx(keystoreDeviceKey());
      db.safeAudit(row.id, '删除 AI 测试账户', 'user', row.id, { kind: 'ai-test' });
      return { deleted: true };
    },
    { noLockGuard: true }
  );

  /* ---------- 账户列表（登录门用） ----------
   * 刻意**不返回** password / sec_qa / op_code / ai_code 等任何凭据字段。
   * ★ Beta.348：补 seq（注册顺序序号）与 ip（注册时 IP）★
   *   同机多账户时 MAC 与 IP 完全相同，只靠它们无法区分"这台机器上是谁"，
   *   序号就是那把唯一的钥匙，故必须一并返回、由界面显示在 ID / MAC 之后。 */
  handle(
    'accounts:list',
    async () => {
      const lastId = ACC().getMeta('lastAccount');
      return ACC()
        .listAccounts()
        .map(a => ({
          id: a.id,
          name: a.name,
          mac: a.mac,
          seq: a.register_seq,
          ip: a.register_ip,
          createdAt: a.created_at,
          lastLogin: a.last_login,
          encrypted: !!a.encrypted,
          theme: a.ui_theme,
          lang: a.ui_lang,
          hasOpCode: !!a.has_op,
          hasAiCode: !!a.has_ai,
          /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 列表带 kind（同 boot gate 载荷口径） */
          kind: a.kind === 'ai-test' ? 'ai-test' : 'human',
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · accounts:list 带 macBound（同 boot gate 载荷口径） */
          macBound: ACC().isMacBound(a),
          last: a.id === lastId
        }));
    },
    { noLockGuard: true }
  );

  /* ---------- 登录 ----------
   * 校验在索引库；开库在 keystore。两步都在此函数内完成，
   * 前端只需在成功后重新拉一次 app:boot。 */
  handle(
    'users:login',
    async p => {
      const mac = keystore.getMac();
      const password = String(p.password || '');
      // 允许按 id 或 name 登录：登录门点击的是某个账户卡片，带的是 id
      const row = p.id ? ACC().getAccount(S(p.id)) : ACC().getAccountByName(S(p.name));
      const acc = ACC().verifyLogin(row ? row.name : S(p.name), mac, password);
      const r = await keystore.openAccount(acc, password);
      if (!r.ok) {
        const e = new Error(r.reason || i18n.errKey('sys.dbOpenFailed'));
        e.code = 'ACCOUNT_OPEN_FAILED';
        throw e;
      }
      return finishLogin(acc, mac);
    },
    { noLockGuard: true }
  );

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · finishLogin 单一来源：
   *   把「开库后的登录收尾」（审计 / db-ready / 皮肤同步 / 返回身份载荷）从 users:login 抽出，
   *   供 users:login（验密）与 users:aiTestEnter（免密）共用。免密只是省掉 verifyLogin，
   *   开库之后的一切动作必须与真人登录完全一致 —— 收尾若各写一份，必然 drift（功能联动点）。
   *   函数声明提升，故定义放在 users:login 之后仍可被前面的 aiTestEnter 调用；
   *   位置选在 login→logout 之间是刻意的：beta348 皮肤同步契约按该区间截取校验。 */
  async function finishLogin(acc, mac) {
    ACC().touchLogin(acc.id);
    ACC().setMeta('lastAccount', acc.id);
    ACC().event(acc.id, acc.name, mac, '登录', {});
    ACC().persistIdx(keystoreDeviceKey());
    // 业务库里的审计链也要有一条，否则「谁登录了」只在索引库里查得到
    db.safeAudit(acc.id, '登录', 'user', acc.id, {});
    /* ★ Beta.335：业务库此刻才第一次打开，「库就绪后」的动作必须在这里补做 ★
       语言按本账户设置、完整性告警、调试标志、局域共享自动拉起、用量计时。 */
    try {
      await require('../services/db-ready').onBusinessDbReady();
    } catch (e) {
      /* 收尾动作失败不得让登录失败 */
    }
    /* ★ Beta.348：登录 = 本人皮肤成为「设备级最后一次」；失败不影响登录 */
    try {
      const own = db.getSetting('theme') || (ACC().getAccount(acc.id) || {}).ui_theme || 'light';
      ACC().setLastTheme(String(own));
    } catch (e) {
      /* 索引库 / 业务库异常：保持既有 lastTheme，不阻断登录 */
    }
    return {
      id: acc.id,
      name: acc.name,
      mac: acc.mac,
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 登录载荷带 macBound（账户级绑定开关状态，前端据此显示） */
      macBound: ACC().isMacBound(ACC().getAccount(acc.id) || acc),
      encrypted: !!acc.encrypted,
      /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · kind 归一（Beta.474 随 finishLogin 抽出保留） */
      kind: acc.kind === 'ai-test' ? 'ai-test' : 'human'
    };
  }

  /* ---------- 登出 ----------
   * ★ 顺序要紧 ★
   *   先停所有「按账户起」的服务（LAN 共享、API/MCP），再关库。
   *   反过来的话，服务还会拿着一份已关闭的库去响应请求，表现为
   *   「登出了，局域网里还能翻到上一个账户的文档」。 */
  handle(
    'users:logout',
    async () => {
      const uid = currentUser();
      const name = state.account ? state.account.name : null;
      try {
        require('./lanshare').stopForLogout();
      } catch (e) {
        /* 未启用共享时模块可能未初始化，忽略 */
      }
      try {
        require('./api').stopForLogout();
      } catch (e) {
        /* 同上 */
      }
      try {
        require('../services/usage').stop();
      } catch (e) {
        /* ignore */
      }
      keystore.closeAccount();
      /* ★ Beta.348 第十六节：登出即关掉独立搜索窗 ★
       * 搜索窗渲染进程有自己的 store 与检索结果，若在切账户后留着，
       * 它显示的还是上一个账户的文档标题与筛选状态 —— 与「一账户一库」的
       * 物理隔离相悖，而且窗口不在登录门里、没人会想到去刷新它。
       * 主进程在关库这一步顺手收掉，比让渲染层自己监听登出可靠。 */
      try {
        require('../window').closeSearchWindow();
      } catch (e) {
        /* 窗口模块未初始化（截图/单测环境）：忽略 */
      }
      if (uid) {
        ACC().event(uid, name, keystore.getMac(), '退出登录', {});
        ACC().persistIdx(keystoreDeviceKey());
      }
      return true;
    },
    { noLockGuard: true }
  );

  /* ---------- 改密 ----------
   * 索引库改哈希 + 重包 DEK；两者必须同一个动作，分开做就是「密码改了、库打不开」。 */
  handle('users:changePass', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInChangePass'));
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户正常账户化：允许改密。
     *   Beta.467 曾禁改密（随机密码仅展示一次、无问答，改后旧密码失效→库锁死）；
     *   现 AI 账户由用户自设密码+问答，改密与普通账户同口径（changePassword 内部验旧密码）。
     *   唯一保留的限制是「不可切换加密」（见 security.js），那是为了 MCP 无人值守开库，非凭据缺陷。 */
    ACC().changePassword(uid, String(p.oldPass || ''), String(p.newPass || ''));
    ACC().persistIdx(keystoreDeviceKey());
    db.safeAudit(uid, '修改密码', 'user', uid, {});
    return true;
  });

  /* ---------- 改密后的「记住的密钥」要跟着换 ----------
   * 若旧设计里存过 DPAPI 包裹的 DEK，改密后那份仍是旧密码派的 KEK 的产物；
   * 现在我们存的是 DEK 本身（与密码无关），所以无需更新 —— 这条注释是给
   * 后来者的护栏：别“顺手”在这里加一次 writeKeyFile，会引入一份不一致的副本。 */

  /* ---------- 删除前的二次身份校验 ---------- */
  handle('user:verify', async p => {
    const uid = currentUser();
    if (!uid) return { ok: false, reason: 'no-login' };
    const a = ACC().getAccount(uid);
    if (!a) return { ok: false, reason: 'no-login' };
    return { ok: ACC().verifyPassword(uid, String(p.pass || '')), reason: null };
  });

  /* ---------- 安全问答 ---------- */
  handle('users:setSecurity', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInSetQA'));
    ACC().setSecurityQuestions(uid, String(p.oldPass || ''), p.qa);
    ACC().persistIdx(keystoreDeviceKey());
    return true;
  });
  handle(
    'users:getSecurity',
    async p => ACC().securityQuestions(String(p.userId || '')),
    { noLockGuard: true }
  );
  handle(
    'users:hasSecurity',
    async p => ACC().hasSecurityQuestions(String(p.userId || '')),
    { noLockGuard: true }
  );

  /** 找回密码：凭问答重置 + 用恢复通道解出 DEK 并把库重新加密到新密码下 */
  handle(
    'users:recover',
    async p => {
      const id = String(p.userId || '');
      const acc = ACC().getAccount(id);
      if (!acc) throw new Error(i18n.errKey('settings.errUserNotFound'));
      const dek = ACC().recoverByAnswers(id, p.answers, String(p.newPass || ''));
      ACC().persistIdx(keystoreDeviceKey());
      if (dek) {
        dek.fill(0);
      }
      return true;
    },
    { noLockGuard: true }
  );

  /* ---------- 改绑设备 ----------
   * 登录门场景（没打开任何业务库），因此 noLockGuard 且身份自证。 */
  handle(
    'users:rebindMac',
    async p => {
      const v = p.verify || {};
      const verify =
        v.type === 'answers'
          ? { type: 'answers', answers: (v.answers || []).map(a => String(a || '').trim()) }
          : { type: 'password', password: String(v.password || '') };
      const row = p.id ? ACC().getAccount(S(p.id)) : ACC().getAccountByName(S(p.name));
      if (!row) throw new Error(i18n.errKey('settings.errUserNotFound'));
      const acc = ACC().rebindMac(row.id, keystore.getMac(), verify);
      ACC().persistIdx(keystoreDeviceKey());
      return { id: acc.id, name: acc.name, mac: acc.mac };
    },
    { noLockGuard: true }
  );

  handle('users:getMacHistory', async p => ACC().macHistory(S(p.userId) || currentUser()), {
    noLockGuard: true
  });

  /* ---------- 账户级可选「登录绑定本机」（Beta.543） ----------
   * 关掉后该账户换机也能登录（只验密码）；开着时保持原 MAC 校验。
   * 读：登录前要能读（登录门展示每账户的绑定状态）→ noLockGuard；
   * 写：只能在已登录的本人账户里改（currentUser 来自进程内上下文），且必须验当前密码。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · users:getMacBound：按 userId 查绑定开关（登录门/设置页共用；缺省 true 与列语义同源） */
  handle(
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · users:getMacBound 通道名（行内紧邻锚点） */
    'users:getMacBound',
    async p => {
      const row = p && p.id ? ACC().getAccount(S(p.id)) : p && p.name ? ACC().getAccountByName(S(p.name)) : null;
      return { id: row ? row.id : null, macBound: row ? ACC().isMacBound(row) : true };
    },
    { noLockGuard: true }
  );

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · users:setMacBound：本人账户切换绑定开关（验当前密码 → setMacBound → 落索引库 → 业务库审计） */
  handle('users:setMacBound', async p => {
    const uid = currentUser();
    if (!uid) throw new Error(i18n.errKey('settings.errNotLoggedInChangePass'));
    const pass = String((p && p.password) || '');
    if (!ACC().verifyPassword(uid, pass)) throw new Error(i18n.errKey('settings.errOldPwdWrong'));
    const want = !!(p && p.macBound);
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：在换机登录后点「开启绑定」必须绑到**当前这台机器**（旧实现只翻开关不改 mac，下次在本机登录立刻 MAC_BOUND 还要再改绑）；密码已在本处理器验过，直接复用 rebindMac 写入口 */
    let rebound = false;
    if (want) {
      const cur = ACC().getAccount(uid);
      if (cur && cur.mac !== keystore.getMac()) {
        ACC().rebindMac(uid, keystore.getMac(), { type: 'password', password: pass });
        rebound = true;
      }
    }
    const row = ACC().setMacBound(uid, want);
    ACC().persistIdx(keystoreDeviceKey());
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 业务审计 action 用固定中文落库标识（与 accounts.event 同口径） */
    if (want) db.safeAudit(uid, '开启本机绑定', 'user', uid, { macBound: want, rebound });
    else db.safeAudit(uid, '关闭本机绑定', 'user', uid, { macBound: want });
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 回执带 mac 与 rebound（前端就地刷新绑定 MAC 与提示是否改绑到当前设备） */
    return { id: row.id, macBound: ACC().isMacBound(row), mac: row.mac, rebound };
  });
}

/**
 * 索引库重写时要用的设备密钥。
 *
 * ★ 不能再「没有就随机生成一把」★
 *   旧实现 `k || crypto.randomBytes(32)`：safeStorage 不可用（少数 Linux 无 keyring）
 *   时 readDeviceKey() 恒为 null，于是每次调用都现生成一把随机密钥去加密索引库，
 *   而这把密钥**从不落盘** → 下次启动换一把新的 → 解不开旧索引库 → 数据根报废。
 *   正确做法：直接用 keystore.ensureDeviceKey()（无 safeStorage 时返回 null，
 *   索引库落成明文，与 openIndexDb 的警告口径一致）。
 */
function keystoreDeviceKey() {
  return keystore.ensureDeviceKey();
}

module.exports = { registerAuth };
