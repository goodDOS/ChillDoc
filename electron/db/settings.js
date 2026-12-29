'use strict';
/**
 * 业务设置（每个账户库一份）。
 *
 * ★ 为什么这个文件从 users.js 改名而来 ★
 *   一账户一库之前，这里装着「用户 + 设置」两件事：createUser / login / 改密 / 操作码
 *   与 getSetting / setSetting 挤在一起。改库之后身份全部搬去 accounts.idx.db
 *   （见 db/accounts.js），剩下只有设置 —— 沿用 users 这个名字会让后来者以为
 *   这里还能查到用户，所以改名 settings.js，职责与文件名对齐。
 *
 * ★ session.user_id 已删除 ★
 *   旧模型把「当前登录的是谁」写进 settings 表的一行。新模型下每个库只有一个人，
 *   「我是谁」由 keystore.openAccount 注入 core.setAccountContext，不再落库 ——
 *   落库意味着可以被伪造，而进程内上下文不能。
 */
const core = require('./core');
const i18n = require('../i18n');

const { all, get, run, audit, persist } = core;

/* ---------------- 设置 ---------------- */
function getSetting(k, def = null) {
  const r = get('SELECT value FROM settings WHERE key=?', [k]);
  if (!r) return def;
  try {
    return JSON.parse(r.value);
  } catch (e) {
    return def;
  }
}
function setSetting(k, v) {
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [
    k,
    JSON.stringify(v)
  ]);
  persist();
}
/* 可写设置项白名单：不在此列的 key 一律拒绝（防渲染层越权写任意配置）。
 *
 * ★ display.lang 曾经漏在这里（Beta.271 修复）★
 *   语言选择从 Beta.233 起就走 settings:set 持久化，但白名单没跟上 ——
 *   setSettingSafe 抛「不支持的设置项」，而渲染层的 setLang 把异常静默吞掉
 *   （注释写的是「内存态已生效」），于是：界面上语言切了、库下一个字没写，
 *   重启回到中文，而主进程的 display.lang 读取分支永远拿不到值。
 *   这类"错在另一侧、现象在这一侧"的缺陷只能靠白名单与渲染层写入点的交叉核对发现。 */
const SETTING_KEYS = [
  'theme',
  'themeCustom',
  'editor.snippet',
  'security.deleteSkipAuth',
  'backup.targetDir',
  'backup.schedule',
  'backup.onExit',
  'backup.retain',
  'backup.lastAt',
  'display.pageSize',
  'display.lang',
  'ui.floatLog',
  'debug.captureStack',
  /* AI 凭码写入的总闸（Beta.332）。默认不存在 = 关。
   * ★ 必须登记在这里，否则设置页打开开关时会抛「不支持的设置项」，
   *   而界面若吞掉异常就会出现「开关看着打开了、实际没生效」——
   *   对一个安全开关来说，这是最危险的一类假象。 */
  'api.allowAiCode',
  /* 浏览记录 / 收藏夹（Beta.386）。两者都是**每账户一份**的文档引用列表，
   * 落业务库 settings 才能做到「换账户物理上看不到」。
   * ★ 必须登记：渲染端把它们当普通设置项写，漏登记会抛「不支持的设置项」，
   *   而写入方是 fire-and-forget（.catch 静默），现象就是「当时有、重启没了」。 */
  'browseHistory',
  'favorites',
  /* 「更多」菜单的自定义排序（Beta.397）。存的是菜单项 id 数组。
   * ★ 必须登记：渲染端的保存是 fire-and-forget（.catch 静默），漏登记的现象是
   *   「拖完顺序对、重启回到默认」，而且控制台一个字都没有。
   * ★ Beta.399：形状从扁平数组改为 { primary: [...], more: [...] }。
   *   旧 key 不再读取（用户放弃旧数据兼容），这里直接换成新 key ——
   *   两个都登记会让老库里那份死数据继续被镜像进索引库，纯属垃圾。 */
  'nav.layout',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.507 · 书写设置三键入白名单 —— Beta.502/503 引入 writing.autoSave / writing.autoSaveInterval / writing.typewriter 时漏登记，设置页每次切换都抛 settings.errUnsupportedSetting、界面乐观赋值造成「看着切了、实际没落库」；三键与渲染端 WritingSection 常量同源 */
  'writing.autoSave',
  'writing.autoSaveInterval',
  'writing.typewriter',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · AI 权限矩阵（settings 表一条 JSON）：分区 × 字段 × 操作 × 确认票，不新开表；默认最严由 ai-permission.normalize 兜底 */
  'ai.permissionMatrix',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 首页状态卡拖拽排序（存盘卡片 key 顺序数组）；不登记会被 setSettingSafe 拒「不支持的设置项」→ 顺序看着能拖、重启却丢 */
  'home.cardOrder'
];

/**
 * 列表型设置项：审计详情只记条数，不展开内容。
 *
 * 浏览记录每次翻页都会整体重写，收藏夹也常在批量整理时连写；
 * 把几百条 { id, title } 原样塞进审计详情会有三个后果：
 *   ① 审计库被同类记录撑爆（每条都存一份完整数组）；
 *   ② 真正的安全事件（删档、改密、切库）被这些噪音冲淡；
 *   ③ 审计详情里的文档标题会随快照过期，读者无法判断当时到底是哪一篇。
 * 记「条数」已足够回答「什么时候动过」，需要具体条目时数据本身就在 settings 里。
 * （导航布局同属数组，但只有个位数 id，展开也无害，故不列入。）
 */
const LIST_SETTING_KEYS = ['browseHistory', 'favorites'];

/**
 * 写设置（带白名单与审计）。
 *
 * ★ 顺带把界面偏好镜像进账户索引库 ★
 *   登录门在业务库打开之前就要渲染 —— 那一刻读不到这里的 settings，
 *   主题和语言只能来自 accounts.ui_*。不镜像的话，多账户用户每次登出都会
 *   看到门页闪一下默认配色再跳回自己的（Beta.334 之后的观感问题）。
 *   镜像失败绝不阻断设置写入：门页用默认色是小事，设置没存上才是大事。
 */
function setSettingSafe(k, v, userId) {
  if (!SETTING_KEYS.includes(k)) throw new Error(i18n.errKey('settings.errUnsupportedSetting'));
  setSetting(k, v);
  mirrorToIndex(k, v);
  const detail = LIST_SETTING_KEYS.includes(k) ? { count: Array.isArray(v) ? v.length : 0 } : { value: v };
  audit(userId, '修改设置', 'settings', k, detail);
}

/** 把 theme / display.lang 同步到索引库（供登录门首屏）。
 *
 * ★ Beta.348 第十六节：theme 在这里完成「账户级 + 设备级」双写 ★
 *   setUiPrefs 写的是**本人账户**的 ui_theme（个人数据，每人一份）；
 *   setLastTheme 写的是**设备级** meta.lastTheme（程序记住最后一次使用的皮肤，
 *   登录前与独立窗口可读）。两者必须在同一个写入点完成：
 *   若分散到 settings:set 与别处，任何一条新换肤路径漏写设备级，
 *   登录门就会退回旧配色，且现象只在「未登录时」出现，极难定位。
 *   写失败一律不阻断：皮肤是外观偏好，设置本身已经落业务库才算数。 */
function mirrorToIndex(k, v) {
  const uid = core.currentAccount() && core.currentAccount().id;
  if (!uid) return;
  try {
    const accounts = require('./accounts');
    if (k === 'theme') {
      accounts.setUiPrefs(uid, { theme: v });
      accounts.setLastTheme(String(v));
    } else if (k === 'display.lang') accounts.setUiPrefs(uid, { lang: v });
  } catch (e) {
    /* 索引库未打开（如测试环境只开了业务库）：静默跳过 */
  }
}

function allSettings() {
  const out = {};
  all('SELECT key,value FROM settings').forEach(r => {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch (e) {
      out[r.key] = r.value;
    }
  });
  return out;
}

module.exports = {
  getSetting,
  setSetting,
  setSettingSafe,
  allSettings,
  SETTING_KEYS
};
