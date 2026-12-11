'use strict';
/**
 * 托盘通道：自绘托盘弹窗的数据源（tray:data）、动作执行（tray:action）、
 * 尺寸回报（tray:resize），以及「最近浏览」打点（view:mark）。
 *
 * 为什么「最近浏览」不用 posts.updated_at 顶替：
 *   updated_at 只在保存时变，仅仅打开看过一篇文档并不会留下痕迹 ——
 *   托盘要的是「我刚才在看什么」，所以另存一份浏览历史。落地方式与
 *   search-history 完全一致（落账户目录，按账户隔离）：file:// 下
 *   localStorage 被沙盒禁用会静默丢失，不能碰。
 */
const { app } = require('electron');
const db = require('../db');
const state = require('../state');
const win = require('../window');
const i18n = require('../i18n');
const { localTime } = require('../services/timefmt');
const { readAccountFile, writeAccountFile } = require('../services/account-files');
const datadir = require('../services/datadir');
const { S, I, handle } = require('./shared');

const MAX_VIEWS = 12; // 每用户保留条数：托盘只展示前 8 条，多留几条兜底切换用户后的回看
const TRAY_SHOW = 8; // 托盘弹窗展示条数


/* ★ Beta.335：浏览历史落**账户目录**下的 view-history.json ★
   理由与 search-history 相同（详见 services/account-files.js）：
   旧做法是把它放在 userData 根：既不随数据目录迁移/备份走，
   又是整机一张表、删账户不删文件 —— 现改为落账户目录，这些问题一并消除。 */
function readViews() {
  const list = readAccountFile(datadir.FILES.VIEW_HISTORY, []);
  return Array.isArray(list) ? list : [];
}
function writeViews(list) {
  writeAccountFile(datadir.FILES.VIEW_HISTORY, Array.isArray(list) ? list : []);
}

/** 当前用户的浏览历史（最新的在前）；未登录/无历史返回空数组 */
function userViews() {
  return readViews().filter(x => x && typeof x.id === 'number');
}

function registerTray() {
  /* 浏览打点：PostView 打开一篇已存在文档时调用（fire-and-forget，失败静默） */
  handle('view:mark', async p => {
    const id = I(p.id);
    if (!id) return false;
    const title = S(p.title).slice(0, 120) || `#${id}`;
    /* 落当前账户自己的 view-history.json（不再按 userId 分桶：
       文件本身已经是每账户一份，账户之间物理上就看不到对方的浏览记录） */
    const list = readViews().filter(x => x && x.id !== id);
    list.unshift({ id, title, at: localTime() });
    writeViews(list.slice(0, MAX_VIEWS));
    return true;
  });

  /* 托盘弹窗数据。noLockGuard：锁定/数据库异常时也要能弹出菜单
   * （至少「打开ChillDoc」「退出」可用），只是不返回最近浏览。 */
  handle(
    'tray:data',
    async () => {
      if (state.locked || state.dbError) {
        // 锁定/异常态读不到设置表：主题取设备级「最后一次」（与登录门、搜索窗同一
        // 取值口径，见 ipc/settings.js 的 appearanceSnapshot）。写死 light 会让
        // 深色用户看到「登录门深色、托盘弹窗浅色」，像是皮肤没被记住。
        // 语言不能写死 zh-CN —— 主进程此时已由 initFromCache/initFromSettings 定好
        // 用户上次选的语言（Beta.271），弹窗文案才跟得上界面。
        return {
          locked: true,
          dbError: !!state.dbError,
          theme: db.accounts.getLastTheme() || 'light',
          glassMode: db.accounts.getGlassMode(),
          /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · tray:data 锁定态带色盲模式（与主题/毛玻璃同口径） */
          colorBlind: db.accounts.getColorBlind(),
          lang: i18n.currentLang(),
          ver: app.getVersion(),
          recent: []
        };
      }
      const theme = db.getSetting('theme') || 'light';
      const lang = db.getSetting('display.lang') || 'zh-CN';
      let list = userViews();
      if (list.length) {
        // 洗掉已删除文档的死链，并顺手落盘（文件不会无限堆积）
        const alive = new Set(db.aliveIds(list.map(x => x.id)));
        list = list.filter(x => alive.has(x.id));
        writeViews(list);
      }
      return {
        locked: false,
        theme,
        glassMode: db.accounts.getGlassMode(),
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · tray:data 正常态带色盲模式 */
        colorBlind: db.accounts.getColorBlind(),
        lang,
        ver: app.getVersion(),
        recent: list.slice(0, TRAY_SHOW)
      };
    },
    { noLockGuard: true }
  );

  /* 弹窗内容挂载后回报真实高度 → 主进程校正尺寸与位置 */
  handle(
    'tray:resize',
    async p => {
      win.resizeTrayPopup(p && p.height);
      return true;
    },
    { noLockGuard: true }
  );

  /* 菜单项动作。全部 noLockGuard：锁定态下「打开ChillDoc」「退出」必须可用 */
  handle(
    'tray:action',
    async p => {
      const type = S(p && p.type);
      if (type === 'open') {
        win.showWindow();
      } else if (type === 'openPost') {
        const id = I(p.id);
        win.showWindow();
        // 锁定态不转发导航：主窗口此时停在解锁页，导航意图无人消费，纯属丢失
        if (id && !state.locked && !state.dbError) win.sendTrayNavigate({ page: 'post', id });
      } else if (type === 'newPost') {
        win.showWindow();
        if (!state.locked && !state.dbError) {
          /* ★ Beta.385：不带 regionId。默认分区与「没有分区时先建分区」的判定
             统一在渲染端 useNewPost.requestNewPost() 一处做 —— 原先这里也取
             rs[0].id 当默认值，与渲染端形成两份同义逻辑，且主进程读不到
             「用户此刻看到的分区列表」，早晚漂移。 */
          win.sendTrayNavigate({ page: 'post', editing: true });
        }
      } else if (type === 'quit') {
        win.requestQuit();
      } else {
        return false;
      }
      win.hideTrayPopup();
      return true;
    },
    { noLockGuard: true }
  );
}

module.exports = { registerTray };
