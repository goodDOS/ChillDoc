'use strict';
/**
 * 设置与搜索历史通道：全局设置读写、调试模式实时同步日志系统，
 * 以及按账户隔离的搜索历史词持久化（落账户目录，规避 file:// 沙盒）。
 */
const path = require('path');
const db = require('../db');
const keystore = require('../keystore');
const sysdrive = require('../services/sysdrive');
const { setDebug, logDir } = require('../services/logger');
const { readAccountFile, writeAccountFile } = require('../services/account-files');
const datadir = require('../services/datadir');
const win = require('../window');
const { handle, currentUser } = require('./shared');

/** 当前「外观三件套」快照：皮肤 / 毛玻璃 / 语言。
 *
 * ★ Beta.348 第十六节：换肤要实时同步所有窗口 ★
 *   主窗口、搜索窗、托盘弹窗是三个独立渲染进程，各自 store 不通。
 *   任一个窗口改了设置，主进程把这份快照广播出去，其余窗口只读应用。
 *   载荷在这里组装成单一来源，settings:set 与 settings:setGlassMode 都用它，
 *   不各拼一份（少一个字段就会出现「主题同步了、毛玻璃没同步」）。 */
function appearanceSnapshot() {
  let lang = 'zh-CN';
  let theme = null;
  try {
    lang = db.getSetting('display.lang') || 'zh-CN';
    /* ★ 皮肤必须先取「本人账户」的业务库设置 ★
     *   设备级 meta.lastTheme 语义是「最后一次使用的皮肤」，登出后仍留着上一个
     *   账户的值。若广播直接取它，A 深色 → 登出 → B 浅色登录 之后，B 只是切了
     *   毛玻璃，三个窗口就会被翻成 A 的深色（而 search:data / tray:data /
     *   currentThemeKey 三处都用账户级值，唯独广播不一致，最难定位）。
     *   业务库没开（登录门 / error 态）时才退回设备级，那是它存在的意义。 */
    theme = db.getSetting('theme') || null;
  } catch (e) {
    /* 业务库未开（登录门 / error 态）：语言用默认值，皮肤由设备级兜底 */
  }
  return {
    theme: theme || db.accounts.getLastTheme() || 'light',
    glassMode: db.accounts.getGlassMode(),
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 外观快照纳入色盲模式（与毛玻璃同为设备级全窗口一致外观，缺此字段则同步时色盲态丢失） */
    colorBlind: db.accounts.getColorBlind(),
    lang
  };
}

function registerSettings() {
  /* ★ Beta.335：设置页要展示的是**数据根**，不是某个账户的库目录 ★
   *   「数据目录」是用户能配置、能迁移的那个位置（storage:choose 搬的就是它），
   *   在一账户一库之后它下面才有 accounts/<uid>/。
   *   若把账户目录当「数据目录」显示，用户按它去找 accounts.idx.db 会找不到 ——
   *   而那才是真正的数据根标志物。
   *   故这里同时给出三个值：
   *     dataDir    数据根（= 存储指针指向的位置）
   *     accountDir 当前账户的库目录
   *     dbFile/dbSigFile 当前账户库与它的签名（前端直接显示，不再自己拼路径） */
  handle('settings:getAll', async () => ({
    ...db.allSettings(),
    dataDir: keystore.readDataDir(),
    accountDir: db.currentAccountDir() || '',
    dbFile: db.currentAccountDir() ? path.join(db.currentAccountDir(), 'archive.db') : '',
    dbSigFile: db.currentAccountDir() ? path.join(db.currentAccountDir(), 'archive.db.sig') : '',
    // 日志目录与数据目录同级而非其子目录，说明页要给出完整路径（见 services/logger.logDir 注释）
    logDir: logDir(),
    dataDirOnSystemDrive: sysdrive.isOnSystemDrive(keystore.readDataDir()),
    systemDrive: sysdrive.systemDrive(),
    mac: keystore.getMac(),
    /* 设备级毛玻璃模式：跨账户、登录前可读（索引库 meta，见 db/accounts.js） */
    glassMode: db.accounts.getGlassMode(),
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · settings:getAll 返回色盲模式（设置页首屏按设备级值渲染开关） */
    colorBlind: db.accounts.getColorBlind()
  }));
  handle('settings:set', async p => {
    const k = String(p.k).slice(0, 50);
    db.setSettingSafe(k, p.v, currentUser());
    // 调试模式开关变更时，实时同步到日志系统（控制是否记录报错堆栈）
    if (k === 'debug.captureStack') setDebug(!!p.v);
    /* 皮肤 / 语言属于「全窗口一致」的外观：写完后广播一次，让搜索窗与托盘弹窗
     * 跟上。setSettingSafe 内部已把 theme 双写进账户镜像 + 设备级 meta，
     * 故 appearanceSnapshot() 读到的就是刚落地的新值。 */
    if (k === 'theme' || k === 'display.lang') win.broadcastAppearance(appearanceSnapshot());
    return true;
  });

  /* ★ Beta.348 第十七节：登录门切语言（设备级，与 lastTheme 对称）★
   *
   * ★ 为什么不能复用 settings:set ★
   *   它走 db.setSettingSafe → 业务库 settings 表，而登录门阶段业务库根本没开，
   *   handle 的锁守卫会直接拒绝（ipc/shared.js: `state.mode !== 'app'` 且非
   *   noLockGuard → 抛 errDbLocked）。渲染层 setLang 又把这个错静默吞掉，
   *   于是表现为「门页切了、本次会话也变了，重启回到旧语言」。
   *   门页是首次注册 / 换人时唯一能自救的地方，必须真的存得住。
   *
   * ★ 存哪儿 ★ 索引库 meta.lastLang（设备级，登录前可读）。
   *   不写 accounts.ui_lang：那是**某个账户**的镜像，而此时没有「当前账户」，
   *   猜一个是错的（会把门页的临时选择污染成别人的个人设置）。
   *
   * ★ 为什么不广播 ★ 门页是唯一可见窗口（主窗此刻就是这个渲染进程，
   *   已由 applyLang 就地更新）；托盘弹窗下次打开时从 tray:data 取 lang，
   *   搜索窗在门页阶段打不开。多广播一次只会让各窗口互相覆盖。
   *
   * ★ 不校验语言 key ★ LANG_KEYS 是渲染层单一来源，主进程不抄第二份；
   *   非法值只落进 meta，渲染层 boot 时用 LANG_KEYS.includes() 过滤后才应用。 */
  handle(
    'lang:gateSet',
    async p => {
      if (!db.accounts.isOpen()) return false;
      const v = p && typeof p.lang === 'string' ? p.lang.trim() : '';
      if (!v) return false;
      db.accounts.setLastLang(v);
      return true;
    },
    { noLockGuard: true }
  );

  /* ★ Beta.340：毛玻璃模式写「设备级」索引库 meta，不写账户级 settings ★
   *   用户要求「取消账户级设计，所有页面毛玻璃化」——登录门/启动屏/托盘都要
   *   读到同一个值，而业务库 settings 要登录后才打开，做不到。
   *   noLockGuard：本通道不依赖业务库；索引库都没开（error 态）时返回 false。 */
  handle(
    'settings:setGlassMode',
    async p => {
      if (!db.accounts.isOpen()) return false;
      db.accounts.setGlassMode(p && (p.on === true || p.on === 'on'));
      // 毛玻璃与皮肤/语言同属「全窗口一致」的外观：写入后同样广播一次，
      // 让搜索窗与托盘弹窗跟上。载荷仍由 appearanceSnapshot 单一来源组装。
      win.broadcastAppearance(appearanceSnapshot());
      return true;
    },
    { noLockGuard: true }
  );

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式设备级写入通道：与 setGlassMode 完全同形——索引库 meta、noLockGuard、写入后广播（搜索窗/托盘/登录门同跟随），载荷由 appearanceSnapshot 单一来源组装 */
  /* ★ Beta.422：色盲模式写「设备级」索引库 meta，不写账户级 settings ★
   *   理由同 glassMode：登录门/托盘/搜索窗都要读到同一个值，而业务库要登录后才打开。
   *   wire 无效不在这里判（主进程不抄主题白名单），由渲染层 colorBlindEffective 排除。 */
  handle(
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · settings:setColorBlind 通道名（就近锚点，与上方块注释同轮） */
    'settings:setColorBlind',
    async p => {
      if (!db.accounts.isOpen()) return false;
      db.accounts.setColorBlind(p && (p.on === true || p.on === 'on'));
      win.broadcastAppearance(appearanceSnapshot());
      return true;
    },
    { noLockGuard: true }
  );

  /* 全局搜索历史词：持久化到**当前账户目录**下的 search-history.json。
   * ★ 为什么不再用 userData 根的「一张大 map」★
   *   ① 它不随数据目录迁移/备份走 —— 迁了目录、换了机器，搜索历史就断了，
   *      而业务数据好好地跟着走，同一份「用户状态」被拆成两处；
   *   ② 它是整机一张表、键为 userId，删账户不删文件 → 旧账户的搜索词留在盘上。
   *   落进账户目录后：跟着账户走、跟着备份走、随账户一起消失。
   *   详见 services/account-files.js 的说明。
   *
   * 不依赖 localStorage —— file:// 协议下被浏览器沙盒禁用，持久化会静默失败、重启即丢。
   *
   * ★ 返回结构保持 map 形态（{ [账户id]: list }）★
   *   渲染层 searchHistory.js 按 store.user.id 取值；改成裸数组要同步改前端，
   *   而 map 形态对前端是「零改动」。文件本身已经是每账户一份，
   *   map 只是为了兼容既有调用形状。
   */
  handle('searchHistory:get', async () => {
    const list = readAccountFile(datadir.FILES.SEARCH_HISTORY, []);
    const uid = currentUser();
    if (!uid) return {};
    return { [uid]: Array.isArray(list) ? list : [] };
  });
  handle('searchHistory:set', async p => {
    const list = Array.isArray(p.list) ? p.list.filter(x => typeof x === 'string').slice(0, 50) : [];
    writeAccountFile(datadir.FILES.SEARCH_HISTORY, list);
    return true;
  });
}

module.exports = { registerSettings };
