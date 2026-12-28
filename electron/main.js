'use strict';
/**
 * Electron 主进程入口（精简编排层）。
 * 职责边界已拆分到：
 *   - state.js            共享状态单例（win/tray/quitting/locked/writable）
 *   - services/logger.js  运行日志
 *   - keystore.js         数据目录指针 / 密钥文件 / 启动引导
 *   - window.js           窗口 + 托盘
 *   - ipc.js              IPC 通道注册（原 ~50 个 handler）
 *   - shots.js            截图模式
 * 本文件只负责按生命周期把这些模块串起来，安全加固与对外行为与原实现一致。
 */
const { app, session, Notification } = require('electron');
const path = require('path');

/* 产品数据根目录：%APPDATA%/ChillDoc/
 *
 * ★ 必须在任何 require 之前执行，且必须「先改名、再解析 userData」★
 *
 * 两个坑叠在一起：
 *  1) Electron 的 userData 默认 = %APPDATA%/<app.name>，而 app.name 取自 package.json
 *     的 `name`（本项目为 chilldoc），**不是** productName。旧写法「先 getPath('userData')
 *     把旧路径 pin 住、再 setName」，会让 userData 永远停在 %APPDATA%/ChillDoc。
 *  2) 子模块会在**模块作用域**立刻调 app.getPath('userData')（如 ipc/lanshare.js 的
 *     TOKEN_CACHE_FILE、ipc/settings.js 的 SEARCH_HISTORY_FILE）。一旦某个 require
 *     先跑了，那条路径就被钉死在旧根上，后设的名字再也修不回来。
 * 故本段必须位于所有业务 require 之上：先把 app.name 设成产品名，
 * 再让全进程依赖它解析 userData = %APPDATA%/ChillDoc/，
 * 作为指针/密钥/日志/搜索历史/令牌/数据目录的统一根。
 *
 * ★ 老用户不做自动迁移（产品决定）★
 * 路径变更后，老装置的 storage.json 指针仍指向 %APPDATA%/ChillDoc/data，
 * 但新进程再也读不到它 —— 用户会看到「数据库不可用」屏，需通过
 * 「选择其它数据目录」手动指回旧目录（或选择新目录）。这是预期行为，不是故障。
 * 手动指回后指针写入新根下的 storage.json，此后一切正常。
 */
// ★ 名字取自单一数据源（services/appinfo.js），不得在此另写字面量 ★
//   appinfo 是零依赖模块（只导出字符串常量，不碰 app/BrowserWindow），
//   故可在此最早期安全 require —— 它不会触发任何 userData 解析。
//   注意：这条 require 是**有意**排在最前的，风格检查里「setName 早于所有本地 require」
//   的断言已为它留白（它不解析 userData，不会把旧根钉死）。
try {
  const info = require('./services/appinfo');
  app.setName(info.APP_NAME);
  /* ★ Beta.398：Windows 通知身份必须在 whenReady 之前设定 ★
   * 不设的话 new Notification() 在打包后静默不显示、开发态全部归到 electron.exe，
   * 「时间提醒到点弹通知」这条需求等于没做。值取自 appinfo（与 build.appId 同源）。 */
  if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') {
    app.setAppUserModelId(info.APP_ID);
  }
} catch (e) {}

/* ★ Beta.357：主窗口从任务栏弹出（最小化 → 还原）时 DWM 动画白屏 ★
   根因：Chromium 在窗口被最小化 / 遮挡时会把渲染进程后台化、停止提交帧，
   Windows 还原动画那 0.2~0.4s 只能显示 backgroundColor（TRAY_BG 浅色系 #f4f5f7，
   接近白），动画结束 renderer 恢复绘制才出现界面 —— 即用户反馈的
   「动画是白屏，动画结束后才显示界面内容」。
   三条开关 + window.js 的 webContents.setBackgroundThrottling(false) 让 renderer
   在后台也持续提交帧，DWM 动画期间就有内容可显示（主窗与搜索窗同类一并覆盖）。
   ★ 必须在 app.whenReady() 之前注册 ★ Chromium 启动参数在 ready 之后追加不生效。 */
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

const state = require('./state');
const logger = require('./services/logger');
const keystore = require('./keystore');
const windowMgr = require('./window');
const { registerIpc, lanAutoSync, lanStop } = require('./ipc');
const apiServer = require('./api/server');
const { runShots } = require('./shots');
const db = require('./db');
const usage = require('./services/usage');
const zipBackup = require('./services/zip-backup');
const autoBackup = require('./services/auto-backup');
const clock = require('./services/clock');
/* 时间提醒到点判定（Beta.398）：纯函数，便于契约测试直接喂时间串验边界 */
const remindersDue = require('./services/reminders-due');
const i18n = require('./i18n');

const isDev = process.argv.includes('--dev');
const isShot = process.argv.includes('--shot');
const isSeed = process.argv.includes('--seed');
/* 验证模式：--verify=find-scope 等在**真实主进程 + 真实 IPC** 里跑功能取证。
 * ★ 为什么单元测试不够：本项目最惨烈的两次事故（Beta.170 的范围限定失效、
 *   Beta.172 的"38/38 全绿但功能没生效"）都发生在"被测路径 ≠ 生产路径"上。
 *   验证必须打真通道、用真输入、看真像素，故把驱动器放进主进程。 */
const verifyArg = (process.argv.find(a => a.startsWith('--verify=')) || '').slice(9) || '';

/* 演示账号（仅 --seed / --shot 两个开发路径使用）。
 *
 * ★ 为什么是常量而不是就地写字面量 ★
 * 密码在【两个地方】必须完全一致：① 建号时写进库；② 自动登录时校验。
 * 分开写字面量迟早会漂移一个字符，而症状是「演示数据静默变成空的截图」，
 * 排查成本远高于这行常量。
 *
 * ★ 为什么必须有密码 ★
 * db/users.js 的 createUser 对空密码直接 throw「密码至少 6 位」，
 * login 对已设密码的账号也会强制校验。演示账号必须是个"能正常登录"的合法账号，
 * 否则 --shot 会卡在登录门（见下方 ensureDemoUser 注释）。 */
const DEMO_USER = '演示用户';
const DEMO_PASS = 'demo123456';

/* ★★ 安全问答也必须给，而且必须正好 3 组 ★★
 *
 * db/users.js 的 normalizeSecQa 对入参是**强校验**：
 *     if (!Array.isArray(qa) || qa.length !== 3) throw new Error(i18n.errKey('settings.errQANone'))
 * 所以 createUser(name, mac, password) 这种"少传最后一个参数"的写法会直接抛错。
 *
 * ★ 为什么这个参数被漏了这么久却没人发现 ★
 *   因为它排在 password 校验【之后】：修复前 password 为空时先炸在
 *   「密码至少 6 位」，第 4 个参数的问题被前一个异常完全掩盖。
 *   补上 password 之后才浮出水面 —— 这是"一次只暴露一个缺陷"的典型，
 *   也是为什么本轮必须真机跑一次 --seed，而不是只做完静态断言就收工：
 *   静态断言只看得见我想到要查的东西。 */
const DEMO_SECQA = [
  { q: '本项目的演示目的是什么', a: '功能演示' },
  { q: '演示数据的存放位置', a: '本地数据库' },
  { q: '演示账号由谁创建', a: '系统自动创建' }
];

/* 为 true 时窗口进入无头自动化模式：跳过「有未保存修改」的关闭确认。
 *
 * ★ 为什么必须跳过 ★
 * 那个确认走的是「主进程拦下 close → 发 win:confirmClose 给渲染层 → 前端弹
 * 应用内确认框 → 回执 win:confirmResult」的往返（见 window.js 的 askRendererThen）。
 * 截图模式的主循环在 runShots 里，界面上没有任何人来点那个确认框，
 * 于是 _closePending 会【永久保持 true】—— 它只在收到回执或真正关闭时才复位。
 * 后果不只是"关不掉"：用户随后手动关窗也会被 askRendererThen 开头的
 * if (_closePending) return 直接吞掉，表现为"点关闭按钮毫无反应"。
 * 截图模式本来就是短生命周期的无头进程，没有未保存修改可言，直接放行。 */
function headlessMode() {
  return isShot;
}

/* ---------- 时间提醒轮询（Beta.398）---------- */
// 本进程已派发过的提醒 id（第一层去重，见定时器那里的三段说明）
const reminderFiredIds = new Set();

/**
 * 扫一次到点提醒并派发。
 *
 * 「派发」分两条路，取决于用户此刻在不在看应用：
 *   · 窗口已聚焦 → 只发 `reminder:due`，渲染层弹站内提示。不弹系统横幅：
 *     正盯着屏幕还被系统通知打断是打扰。
 *   · 窗口没聚焦（最小化 / 在后台） → 主进程直接发系统通知，点了跳回该文档。
 *
 * 无论哪条路，派发前都先 markFired 占位：占位失败（已被标过）就跳过，
 * 保证同一条提醒在任意路径下只生效一次。
 */
function pollReminders() {
  if (state.mode !== 'app') return;
  let rows;
  try {
    rows = db.listDueReminders(db.nowIso(), 50);
  } catch (e) {
    // 库未开 / 锁定：静默（用户在看登录页时不该有一串报错）
    return;
  }
  const clockOk = clock.checkDrift().ok;
  const due = remindersDue.pickDue(rows, db.nowIso(), reminderFiredIds, clockOk);
  if (!due.length) return;
  const win = state.win;
  const focused = !!(win && !win.isDestroyed() && win.isFocused());
  for (const r of due) {
    try {
      if (!db.markFired(r.id)) continue; // 已被别处标过 → 跳过，不重复弹
      reminderFiredIds.add(r.id);
      if (focused) {
        send(win, 'reminder:due', r);
        continue;
      }
      const n = new Notification({
        title: reminderTitleOf(r),
        body: r.note || r.remind_at,
        silent: false
      });
      n.on('click', () => {
        try {
          windowMgr.showWindow();
          send(state.win, 'reminder:jump', { entityType: r.entity_type, entityId: r.entity_id });
        } catch (e) {}
      });
      n.show();
    } catch (e) {
      logger.getLog().error('提醒派发失败: ' + (e && e.message));
    }
  }
}

/**
 * 系统通知标题。主进程拿不到富文本标题也不必拿 —— 通知只需点明「有提醒了」，
 * 具体是什么由点进去的界面说。文案走 i18n（主进程有初始化过的字典，
 * 与托盘菜单同一个口径），不在这里写死中文。
 */
function reminderTitleOf(r) {
  return r.entity_type === 'note' ? i18n.t('post.remindDueNote') : i18n.t('post.remindDuePost');
}

function send(win, channel, payload) {
  try {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  } catch (e) {}
}

function startReminderPolling() {
  setInterval(() => {
    try {
      pollReminders();
    } catch (e) {
      logger.getLog().error('提醒检查失败: ' + (e && e.message));
    }
  }, 20 * 1000);
}

/**
 * 准备演示账号并写入演示数据（仅 --seed / --shot）。
 *
 * ★★ Beta.335：一账户一库之后，本函数整体重写 ★★
 *   旧实现调的是 db.createUser / db.listUsers / db.setSetting('session.user_id')
 *   —— 这三个 API 已随 electron/db/users.js 一同删除（身份全搬进索引库了）。
 *   于是 --seed / --shot 这两条开发路径在 Beta.335 之后**必然抛 TypeError**：
 *   "db.createUser is not a function"。抛在 whenReady 里 → 打断启动 →
 *   createWindow 永不执行 → DevTools 端口通但 /json/list 恒空，
 *   看着像 CDP 故障，实为窗口根本没建出来。**最阴的一类故障。**
 *
 * ★ 现在的三步（每步都对应新的 API）★
 *
 * 1) 【建号】在**索引库**里建一行账户（db.accounts.createAccount）。
 *    密码必须给足 6 位（createAccount 强校验），安全问答必须正好 3 组。
 *    幂等：先按名字查，查到就不重复建（第二次跑 --shot 走的是这一支）。
 *
 * 2) 【开库】keystore.openAccount —— 这一步以前不存在。
 *    一账户一库之后，"有账号"不等于"能读数据"：业务库在
 *    <数据根>/accounts/<uid>/archive.db，必须显式打开它，
 *    否则 db.seed() 写的是一个不存在的库（assertDb 抛错）。
 *    这一步同时把账户上下文注入进程内存（core.setAccountContext），
 *    于是 seed 出来的文档有正确的作者（不再是空作者名）。
 *
 * 3) 【写种子】db.seed()。
 *
 * ★ 为什么不再有「自动登录」这一步 ★
 *   旧实现靠写 settings['session.user_id'] 让渲染层以为已登录。
 *   新模型里账户上下文只活在**进程内存**（core.setAccountContext），
 *   没有"写进库就能当登录凭证"这种事了 ——
 *   那正是本轮改造要消灭的（落库的会话可以被伪造）。
 *   渲染层要进业务界面，走真实的 users:login 通道即可：
 *     · --shot 的无头流程见 shots.js 的 ensureLoggedIn（点用户行 → 输密码 → 提交）；
 *     · 手工跑 --shot 弹真窗口时，登录门会预选本机账户，敲一次密码即可。
 *
 * @returns {Promise<object|null>} 演示账户（失败时为 null，绝不抛出：
 *                        宁可没有演示数据，也不能像原来那样把整个 whenReady 打断）
 */
async function ensureDemoUser(log) {
  const mac = keystore.getMac();
  let acc;
  try {
    // 幂等：先查已有演示账户（按名字），查到就不重复建
    acc = db.accounts.getAccountByName(DEMO_USER);
    if (!acc) {
      acc = db.accounts.createAccount({
        name: DEMO_USER,
        mac,
        password: DEMO_PASS,
        secQa: DEMO_SECQA,
        encrypted: 0
      });
      db.accounts.persistIdx(keystore.ensureDeviceKey());
      log.info(`演示账号已创建（${DEMO_USER}）`);
    }
  } catch (e) {
    // 用户名被占（索引库里已有一个叫「演示用户」但绑定别的 mac 的账号）：
    // 不阻断，退化为"没有演示账号"，后面 seed() 仍可用 author 为空的方式写入。
    log.warn(`演示账号准备失败，跳过：${e.message}`);
    acc = null;
  }
  if (!acc) return null;
  // 开库：业务库在 accounts/<uid>/ 下，不开库 seed() 就没有落点
  try {
    const row = db.accounts.getAccount(acc.id) || acc;
    const r = await keystore.openAccount(row, DEMO_PASS);
    if (!r.ok) {
      log.warn(`演示账号开库失败，跳过种子数据：${r.reason || '未知原因'}`);
      return null;
    }
  } catch (e) {
    log.warn(`演示账号开库失败，跳过种子数据：${e.message}`);
    return null;
  }
  try {
    const wrote = db.seed();
    log.info(wrote ? '演示数据已写入' : '演示数据已存在，跳过写入');
  } catch (e) {
    log.error(`演示数据写入失败: ${e.message}`, e);
  }
  return acc;
}

if (isShot || isSeed) {
  if (!process.env.SHOT_GPU) app.disableHardwareAcceleration();
  // 临时实验：SHOT_GPU=1 时不关硬件加速，用于验证 backdrop-filter 表现是否依赖 GPU 合成
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // 重复启动：单实例锁已拒绝新进程（!gotLock 时直接 app.quit()），
  // 此处仅把已运行的实例（可能收在托盘）提到前台，绝不新建窗口
  app.on('second-instance', () => {
    logger.getLog().info('收到重复启动请求，已忽略并激活现有实例');
    windowMgr.showWindow();
  });

  app.whenReady().then(async () => {
    const log = logger.initLogger(app, isDev);
    clock.initClock(app);
    // 系统时钟检查：检测时间回拨/异常，影响审计与加密时间戳可信度时通知前端告警
    function maybeAlertClock() {
      const r = clock.checkDrift();
      if (!r.ok && state.win) state.win.webContents.send('clock:alert', r);
    }
    log.info(`======== ChillDoc 启动 v${app.getVersion()} ========`);
    log.info(
      `Electron ${process.versions.electron} / Chromium ${process.versions.chrome} / Node ${process.versions.node}`
    );
    log.info(`平台: ${process.platform} ${process.arch} / PID: ${process.pid}`);
    log.info(`UserData: ${app.getPath('userData')}`);
    log.info(`数据目录: ${keystore.readDataDir()}`);

    // ---------- 程序文件自检（防「程序自身被改」）----------
    // 放在数据库之前：这是纯文件比对，不依赖数据目录可写/加密状态，
    // 先行跑完可以让「程序被人换过」这件事在日志里出现在最靠前的位置，
    // 避免被后面的数据库告警淹没。结果通过 state.appIntegrity 传给渲染层展示。
    //
    // ★ 自检目标 = resources/app.asar.unpacked，不是 app.asar ★
    //   程序主体（electron/*.js、dist/index.html、package.json）全部在
    //   resources/app.asar 内，由 **Electron 原生 asar 完整性校验**守护：
    //   头哈希写进 ChillDoc.exe 的 PE 资源，校验逻辑在 exe 二进制内部，
    //   不匹配时 Electron 直接 process.exit(1) —— 那件事发生在 main.js 之前，
    //   本文件根本执行不到，也就不需要（也无法）在这里处理。
    //   所以这里要守的是 asar 照不到的真空地带：asarUnpack 解出来的文件
    //   （node_modules/sql.js/dist/* 等），它们在 app.asar 之外，头哈希不覆盖。
    //
    // 开发态/未走打包钩子时清单不存在，verifyAppFiles 会返回 missingManifest=true，
    // 视为「未启用」而非「被篡改」——绝不能因为开发环境没清单就报红。
    try {
      const integrity = require('./services/integrity');
      // app.getAppPath() 在 asar 下返回 .../resources/app.asar，其同级目录即 resources/
      const resourcesDir = path.dirname(app.getAppPath());
      const unpackedDir = path.join(resourcesDir, integrity.UNPACKED_NAME);
      const r = integrity.verifyAppFiles(unpackedDir);
      r.target = unpackedDir;
      state.appIntegrity = r;
      if (r.missingManifest) {
        log.info('程序文件自检：未启用（' + r.reason + '）');
      } else if (r.ok) {
        log.info(`程序文件自检通过（scope=${r.scope}，比对 ${r.checked} 个文件，全部与签名清单一致）`);
      } else if (r.dirMissing) {
        // 与「某个文件被改」区分开：这是整个 unpacked 目录不见了的矛盾态
        // （asar 头声明了实体应有，却找不到目录）——程序大概率也起不来，
        // 日志里直接点明，便于用户/支持人员一眼归因。
        log.warn('程序文件目录整体缺失：' + r.reason);
      } else {
        log.warn('程序文件自检未通过：' + r.reason);
        // 程序文件被改的事件同样要入审计链：这是「有迹可循」的核心承诺，
        // 而且必须在数据库可用时才写（此时 db 可能尚未初始化，故延后到就绪后）。
        // 这里只记录日志，落审计与弹窗统一放在数据库就绪之后。
      }
    } catch (e) {
      log.error('程序文件自检异常: ' + e.message, e);
      state.appIntegrity = { ok: true, missingManifest: true, reason: '自检异常，已跳过：' + e.message };
    }

    // 主进程 CSP 覆盖：file:// 协议下允许 ES module + asar 资源加载
    // 必须在 app.ready 之后执行（session.defaultSession 此时才可用）
    //
    // ★ Beta.178：只对应用自身的页面下发这份宽松策略 ★
    //   onHeadersReceived 是 session 级的，对**所有**请求生效 —— 包括
    //   用户拖进来 / 导航过去的外部本地文件。若不加区分地下发
    //   `script-src … 'unsafe-eval'`，那些外来页面也会拿到执行权限。
    //   它们本来就被 will-navigate 拦在外面（第一道闸），这里是纵深防御：
    //   万一将来某条路径漏过，外来页面拿不到我们的宽松策略，执行不了脚本。
    //   判据用 file:// 前缀 + 结尾 index.html 双重限定，避免误放行同目录其它文件。
    const _isAppPage = u => {
      const s = String(u || '');
      if (!s.startsWith('file://')) return false;
      const clean = s.split('#')[0].split('?')[0];
      return /\/index\.html$/.test(clean);
    };
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...details.responseHeaders };
      if (_isAppPage(details.url)) {
        headers['Content-Security-Policy'] = [
          "default-src 'self' file: data: blob:; " +
            "script-src 'self' file: 'unsafe-inline' 'unsafe-eval'; " +
            "style-src 'self' file: 'unsafe-inline'; " +
            "img-src 'self' file: data: blob:; " +
            "font-src 'self' file: data:; " +
            "connect-src 'self' file: ws: http://127.0.0.1:5173 http://localhost:5173"
        ];
      } else {
        // 外来页面（非应用入口）：最严策略，禁脚本、禁远程资源
        headers['Content-Security-Policy'] = [
          "default-src 'self'; script-src 'none'; object-src 'none'; " + "frame-ancestors 'none'; base-uri 'none'"
        ];
      }
      callback({ responseHeaders: headers });
    });
    log.info('CSP 覆盖已注册');
    registerIpc();
    log.info('IPC 通道已注册');
    // 自动异地备份调度：每 60s 检查一次是否到备份时机（按 backup.schedule / backup.lastAt 判断）
    setInterval(() => {
      try {
        const r = autoBackup.maybe(db, zipBackup, { locked: state.locked });
        if (r) log.info(`自动异地备份完成：${r.file}（清理 ${r.pruned} 个旧备份）`);
      } catch (e) {
        log.error(`自动备份检查失败: ${e.message}`, e);
      }
    }, 60 * 1000);
    log.info('自动异地备份调度已启动');
    // 系统时钟检查：每 30 秒比对单调时钟锚点，异常则通知前端
    setInterval(maybeAlertClock, 30000);
    log.info('系统时钟检查已启动（每 30 秒）');
    // 局域网共享自动同步：每 30 秒比对共享分区 latest updated_at，有变更则重建副本库
    setInterval(() => {
      try {
        lanAutoSync();
      } catch (e) {
        log.error('局域共享自动同步异常: ' + e.message, e);
      }
    }, 30000);
    log.info('局域网共享自动同步已启动（每 30 秒）');
    /* ---------- 时间提醒轮询（Beta.398）----------
     *
     * 每 20 秒扫一次：提醒精度到分钟，20s 保证最多晚 20s 弹出；开销是一条走
     * (fired_at, remind_at) 索引的查询，与上面 30s 的共享同步同量级。
     *
     * 【三层去重，缺一不可】
     *   ① 内存 firedIds —— 本进程内已派发过的 id，挡住「上一轮慢、这一轮又扫到」；
     *   ② 查询条件 fired_at IS NULL —— 跨重启（重启后不会把历史提醒再弹一遍）；
     *   ③ markFired 的 `AND fired_at IS NULL` —— 数据库层原子占位，
     *      连 ①② 都没挡住时（例如将来出现第二个窗口进程）它仍能保证只生效一次。
     *
     * 【时钟回拨】
     *   交给 shouldFire：clock.checkDrift() 不 ok 时本轮整批不派发。回拨会让
     *   nowStr 变小 —— 已弹过的判成「还没到」会再弹，历史提醒也会一起变「已到点」，
     *   一次刷出几十个通知。宁可等时钟恢复。
     *
     * 【库没开 / 锁定】
     *   all() 会抛 assertDb，与上面的自动备份同样包 try/catch 静默跳过，
     *   不往日志里刷错误（用户看到登录页时不该有一串「提醒检查失败」）。 */
    startReminderPolling();
    log.info('时间提醒轮询已启动（每 20 秒）');
    try {
      await keystore.tryBootDb();
      /* ★ 界面语言必须在任何主进程文案之前定下来（Beta.271）★
       *
       * ★ Beta.335：这里只能读**缓存**，不能读业务库设置 ★
       *   一账户一库之后，启动只开索引库、业务库要等登录后才开，
       *   此时 db.getSetting('display.lang') 会抛 assertDb。
       *   登录门那一屏的语言由 ipc/boot.js 从索引库的 accounts.ui_lang 镜像给出；
       *   登录之后才由 services/db-ready.js 按本账户的设置切换。
       *   故此处固定走缓存（userData/main-lang.json），
       *   它记的是用户上次选的语言，语义正确。 */
      try {
        i18n.initFromCache();
      } catch (e) {
        i18n.initFromCache();
      }
      log.info('账户索引库已就绪，等待登录（可写: ' + state.writable + '）');
      /* ---------- 程序文件自检结果的后续处置 ----------
       * 业务库此刻还没开，审计链写不进去（recordAppIntegrityIncident 依赖业务库）。
       * 故这一段挪到 services/db-ready.js —— 登录、业务库打开之后再做。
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
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 删除登录前全局自启：
       *   开关与令牌已按账户存（account-files），登录前无账户目录、getConfig().enabled 恒 false，
       *   这段本就不会生效。MCP 服务改为「登录成功后由 keystore 按当前账户开关恢复」，
       *   避免 A 账户的启用状态被误用于 B 账户。app 退出时仍由本文件的 apiServer.stop() 收尾。 */
    } catch (e) {
      // 启动链路整体失败（连 tryBootDb 都没能返回）：语言尚未初始化，
      // 补一次缓存回退，保证随后出现的 dbError 屏文案是用户上次选的语言。
      try {
        i18n.initFromCache();
      } catch (e2) {}
      log.error(`数据库启动失败: ${i18n.logText(e.message)}`, e);
    }
    /* ★ Beta.335：调用条件从「库已解锁」改成「这几个开发模式」★
     * 旧条件 `!state.locked && (isSeed || isShot || verifyArg)`：
     *   一账户一库之后，启动只开索引库、业务库要等用户登录，
     *   state.locked 在 account-gate 态**恒为 true** → 这个条件永远不成立
     *   → ensureDemoUser 永远不跑 → --seed 写不进任何数据、--shot 拍到空库。
     *   现在这三个模式本来就该建演示账户并开它自己的库，与「是否已解锁」无关。 */
    if (isSeed || isShot || verifyArg) {
      try {
        await ensureDemoUser(log);
      } catch (e) {
        log.error(`演示账号准备失败: ${e.message}`, e);
      }
    }
    if (isSeed) {
      log.info('演示数据已写入，退出');
      app.quit();
      return;
    }
    // 截图模式为无头运行：窗口的关闭确认无法得到渲染层回执，必须跳过（详见 window.js）
    windowMgr.setHeadless(headlessMode());
    windowMgr.createWindow({ isDev, isShot });
    log.info('主窗口已创建');
    maybeAlertClock();
    if (state.win) {
      state.win.on('focus', () => {
        usage.setFocused(true);
        maybeAlertClock();
      });
      state.win.on('blur', () => usage.setFocused(false));
      // 创建后按窗口真实聚焦态同步，避免"未真正聚焦却已计数"
      usage.setFocused(state.win.isFocused());
      // 实时日志推送：logger 每次写入都通过 webContents 推到渲染层，实现运行过程悬浮窗的"流动"输出
      const disposeLogSink = logger.onWrite(entry => {
        if (state.win && !state.win.isDestroyed()) {
          try {
            state.win.webContents.send('log:line', entry);
          } catch (e) {}
        }
      });
      state.win.on('closed', () => {
        try {
          disposeLogSink();
        } catch (e) {}
      });
    }
    if (isShot) {
      state.win.show();
      log.info('截图模式启动');
      runShots().catch(e => {
        log.error(`截图失败: ${e.message}`, e);
        app.quit();
      });
    }
    if (verifyArg) {
      state.win.show();
      log.info(`验证模式启动：${verifyArg}`);
      const runners = {
        // Beta.184 起，页面内查找已迁移到渲染端 postFind 引擎（src/utils/postFind.js），
        // 旧方案的 findInPage 取证脚本（electron/verify/*）随方案废弃一并归档删除；
        // 白屏根因与弱化强度（opacity .45）已固化于 src/styles/base.css 注释与验收清单。
        // 如需接入新的 Electron 级验证，在此注册入口即可。
      };
      const runner = runners[verifyArg];
      if (!runner) {
        log.error(`未知的验证项：${verifyArg}`);
        app.quit();
      } else
        runner().catch(e => {
          log.error(`验证失败: ${e.message}`, e);
          app.quit();
        });
    }
  });

  app.on('window-all-closed', () => {
    if (!state.quitting) return;
    logger.getLog().info('所有窗口关闭，退出应用');
    app.quit();
  });
  app.on('before-quit', () => {
    state.quitting = true;
    if (state.tray) {
      try {
        state.tray.destroy();
      } catch (e) {}
      state.tray = null;
    }
    try {
      usage.stop();
    } catch (e) {
      logger.getLog().error(`使用时长持久化失败: ${e.message}`, e);
    }
    logger.getLog().info('应用即将退出，持久化数据库');
    try {
      db.persistNow();
    } catch (e) {
      logger.getLog().error(`退出持久化失败: ${e.message}`, e);
    }
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 退出时一并落索引库（AI 码/操作码/设备偏好都在 accounts.idx.db）：此前 before-quit 只落业务库，索引库改动退出即丢 → 重装/重启后 AI 码消失、开关状态回退 */
    try {
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 退出落索引库 */
      require('./keystore').persistIndex();
    } catch (e) {
      logger.getLog().error(`退出索引库持久化失败: ${e.message}`, e);
    }
    // 退出前持久化共享副本库并停止只读服务（如在运行）
    try {
      lanStop();
    } catch (e) {
      logger.getLog().error(`局域网共享退出清理失败: ${e.message}`, e);
    }
    try {
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 退出即关闭 MCP（setEnabled(false) 清会话内存态并停服，端口立刻还回去，不写入 mcp-config.json） */
      apiServer.setEnabled(false);
    } catch (e) {
      logger.getLog().error(`本地接口退出清理失败: ${e.message}`, e);
    }
    // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 退出时把挂着的「等人确认的删除」全部按拒绝收尾，
    // 否则那条工具调用会悬到进程结束（Promise 永不 resolve，日志里也看不到结局）。
    try {
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 退出时把挂起的确认按拒绝收尾 */
      require('./services/confirm-bridge').cancelAll('quit');
    } catch (e) {
      logger.getLog().error(`删除确认队列退出清理失败: ${e.message}`, e);
    }
    // 退出前自动异地备份（若用户开启了 backup.onExit 且已配置目标目录）
    try {
      if (!state.locked && db.getSetting('backup.onExit') && db.getSetting('backup.targetDir')) {
        const r = autoBackup.perform(db, zipBackup, {
          targetDir: db.getSetting('backup.targetDir'),
          retain: db.getSetting('backup.retain', 5)
        });
        logger.getLog().info(`退出前自动备份完成：${r.file}（清理 ${r.pruned} 个旧备份）`);
      }
    } catch (e) {
      logger.getLog().error(`退出前自动备份失败: ${e.message}`, e);
    }
  });

  // 全局未捕获异常写入日志
  process.on('uncaughtException', err => {
    logger.getLog().error(`未捕获异常: ${err.stack || err.message}`);
  });
  process.on('unhandledRejection', reason => {
    logger.getLog().error(`未处理 Promise 拒绝: ${reason}`, reason);
  });
}
