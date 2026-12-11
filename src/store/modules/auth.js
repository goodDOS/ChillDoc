import { store } from './state';
import { A } from '../../api';
import { refreshRegions, bootApp } from './boot';
import { loadSearchHistory } from './searchHistory';
import { clearAllTabs, initTabs } from './tabs';
import { flushPostLists } from './postList';

/**
 * 登录：主进程在这一步完成「校验密码 → 解 DEK → 打开该账户专属库 → 注入账户上下文」。
 * 前端拿到 user 之后只需把业务数据拉起来。
 *
 * ★ Beta.335：登录不再分两步（先 unlock 再 login）★
 *   一账户一个库之后，「打开库」与「验证身份」是同一件事 —— 密码解出的 DEK
 *   就是那个库的钥匙，解不开就是密码错。原先的 UnlockGate 已随之删除。
 */
export async function doLogin(name, password) {
  const user = await A.login({ name, password });
  /* ★ Beta.384：登录前先清空标签。上一个账户残留的 Tab 带着它的文档 id / 分区 id，
     不清掉的话新账户进 app 后：(a) 标签栏还显示着别人的文档标题；
     (b) 按 id 去重会命中残留 Tab，点进去打到已关闭的库。 */
  clearAllTabs();
  store.user = user;
  store.accounts = [user];
  store.users = store.accounts;
  store.lastUser = user;
  store.mode = 'app';
  store.locked = false;
  // 主进程已开好库，重跑 bootApp 把 settings / regions / 审计链一次拉全 ——
  // 免得登录路径与启动路径各写一套「加载哪些数据」，日后必然漂移。
  store.booted = false;
  await bootApp();
  await loadSearchHistory();
  initTabs();
  return user;
}

/** 直接进入（重新绑定设备后）：主进程已写会话并验证身份，前端仅写入用户并刷新 */
export async function enterAs(user) {
  clearAllTabs();
  store.user = user;
  store.accounts = [user];
  store.users = store.accounts;
  store.lastUser = user;
  store.mode = 'app';
  store.locked = false;
  store.booted = false;
  await bootApp();
  await loadSearchHistory();
  initTabs();
  return user;
}

export async function changePassword(oldPass, newPass) {
  return A.changePassword({ oldPass, newPass });
}

/**
 * 登出：回到登录门。
 * ★ 顺序不能反 ★ 必须先等主进程把业务库真正关掉（closeAccount），再切前端状态 ——
 *   先切前端会有一小段「界面已回登录门、主进程还开着上一个人的库」的窗口，
 *   期间任何残留 IPC（定时刷新、托盘转发、API 桥）都能读到上一个人的数据。
 *   与账户隔离的目标直接冲突，故这里是 await 而非 fire-and-forget。
 */
export async function logout() {
  try {
    /* ★ Beta.386：先把浏览记录/收藏夹的合并窗口落盘，再关库。
       反过来的话，「打开文档后 0.4 秒内点登出」会丢掉最后一条 —— 有延迟不可怕，
       可怕的是丢得随机、事后无法复现。 */
    flushPostLists();
    await A.logout();
  } finally {
    /* ★ Beta.384：登出必须清空标签。不清的后果是标签栏留着上一个人的文档标题，
       重登后按 id 去重还会命中那条残留 Tab，点进去打到已关闭的库。 */
    clearAllTabs();
    store.user = null;
    store.settings = {};
    store.regions = [];
    store.page = 'home';
    store.params = {};
    store.searchCache = null;
    store.dirty = false;
    store.booted = false;
    await bootApp();
  }
}

/** 切换账户 = 登出后回登录门重选（不存在「不关库原地切换」，那正是数据串户的来源） */
export const switchAccount = logout;

export { refreshRegions };
