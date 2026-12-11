'use strict';
/**
 * 软件说明独立窗口通道（Beta.465）。
 *
 * 与 searchwindow.js 同构：数据与窗口控制通道都绕过锁定守卫（noLockGuard），
 * 因为说明是静态文档，未登录 / 库故障时也应能打开阅读，只是界面语言回退到
 * 主进程当前语言。
 *
 * 渲染进程之间不直连：本域只负责开/关/取外观数据 + 窗口控制（最小化/置顶/最大化），
 * 全部委托给 window.js 的说明窗控制器，绝不误控主窗口或搜索窗。
 */
const db = require('../db');
const state = require('../state');
const win = require('../window');
const i18n = require('../i18n');
const { handle } = require('./shared');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 说明窗 IPC 域注册：数据/开关/控制通道全部 noLockGuard */
function registerGuide() {
  /** 说明窗挂载后一次性取外观：语言 / 主题 / 毛玻璃 / 色盲。锁定时无业务库可读，回退设备级。 */
  handle(
    'guide:data',
    async () => {
      const locked = !!(state.locked || state.dbError);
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
        colorBlind: db.accounts.getColorBlind(),
        lang,
        locked
      };
    },
    { noLockGuard: true }
  );

  /** 打开 / 聚焦说明窗 */
  handle('guide:open', async () => win.showGuideWindow(), { noLockGuard: true });
  handle('guide:close', async () => win.closeGuideWindow(), { noLockGuard: true });

  /* 窗口控制：frame:false 自绘标题栏，最小化 / 两态置顶 / 两态最大化由主进程代办 */
  handle('guide:minimize', async () => win.minimizeGuideWindow(), { noLockGuard: true });
  handle('guide:pin', async p => win.pinGuideWindow(p && typeof p.on === 'boolean' ? p.on : undefined), {
    noLockGuard: true
  });
  handle('guide:maximize', async () => win.toggleGuideWindowMaximize(), { noLockGuard: true });
}

module.exports = { registerGuide };
