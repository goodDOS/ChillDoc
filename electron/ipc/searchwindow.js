'use strict';
/**
 * 全局搜索独立窗口通道（Beta.348 第十六节）。
 *
 * 数据与窗口控制通道都绕过锁定守卫（noLockGuard）：窗口本身要在「未登录 / 索引库故障」
 * 时也能打开并渲染出提示界面，而不是 IPC 直接抛错、窗口一片空白。
 * 具体检索（post:list）仍走既有锁定守卫，未登录时由那道门拦住，不在这里放宽。
 *
 * 跨窗口约定：渲染进程之间**不直连**。搜索窗点结果 → 本域 search:openPost →
 * 主进程 window.openPostInMainWindow → 主窗口的 tray:navigate（App.vue 消费）。
 * 与托盘「最近浏览」复用同一条转发链路，不另造第二套导航事件。
 */
const db = require('../db');
const state = require('../state');
const win = require('../window');
const i18n = require('../i18n');
const { I, handle } = require('./shared');

function registerSearchWindow() {
  /** 窗口挂载后一次性取全：外观 / 语言 / 初始检索参数 / 锁定态。
   *
   * ★ 皮肤取值顺序 ★ 已登录时业务库 settings.theme 是**本人**的皮肤（个人数据），
   *   优先用它；未登录或库没开时退回设备级 meta.lastTheme（程序记住的最后一次）。
   *   这样多账户各用各的，登录前的窗口也不会闪默认配色。 */
  handle(
    'search:data',
    async () => {
      const locked = !!(state.locked || state.dbError);
      /* 锁定态没有业务库可读语言，但主进程自己有一份当前语言 —— 原生对话框与
       * 「库打不开」屏用的就是它。硬编码 zh-CN 会让英文界面下的搜索窗变中文。 */
      let lang = i18n.currentLang();
      let theme = null;
      if (!locked) {
        try {
          lang = db.getSetting('display.lang') || 'zh-CN';
          theme = db.getSetting('theme') || null;
        } catch (e) {
          /* 业务库未开：保持默认，由设备级值兜底 */
        }
      }
      return {
        theme: theme || db.accounts.getLastTheme() || 'light',
        glassMode: db.accounts.getGlassMode(),
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · search:data 带色盲模式（独立搜索窗口首帧按设备级值渲染） */
        colorBlind: db.accounts.getColorBlind(),
        lang,
        params: win.getSearchParams(),
        locked,
        // 独立窗口的 store 是全新实例：把当前账户带过去，搜索历史（按账户隔离）
        // 才读得到、也写得出。锁定态没有账户，给 null 让前端走空历史。
        user: locked ? null : state.account || null
      };
    },
    { noLockGuard: true }
  );

  /** 打开 / 聚焦搜索窗。参数经 window.cleanSearchParams 清洗后暂存，窗口来取。 */
  handle(
    'search:open',
    async p => {
      win.showSearchWindow(p || {});
      return true;
    },
    { noLockGuard: true }
  );

  handle('search:close', async () => win.closeSearchWindow(), { noLockGuard: true });

  /* 窗口控制（Beta.352）：frame:false 自绘标题栏，最小化/置顶由主进程代办 */
  handle('search:minimize', async () => win.minimizeSearchWindow(), { noLockGuard: true });
  handle('search:pin', async p => win.pinSearchWindow(p && typeof p.on === 'boolean' ? p.on : undefined), {
    noLockGuard: true
  });
  /* ★ Beta.357：放大 / 还原两态，与上面几个窗口控制同款 noLockGuard。
     返回值是主进程读到的真实最终态（boolean），渲染层据此即时纠正按钮。 */
  handle('search:maximize', async () => win.toggleSearchWindowMaximize(), { noLockGuard: true });

  /** 结果点击：只收一个数字 id，主进程负责置前主窗口并转发打开文档。 */
  handle(
    'search:openPost',
    async p => {
      const id = I(p && p.id);
      if (!id) return false;
      return win.openPostInMainWindow(id);
    },
    { noLockGuard: true }
  );
}

module.exports = { registerSearchWindow };
