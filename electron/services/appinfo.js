'use strict';
/**
 * 应用命名单一数据源。
 *
 * 【为什么需要这个模块】
 * 本应用同时以三种身份依赖「应用名」，且历史上三处各写一遍字面量、改一次漏两处：
 *   1) Electron 的 app.name / userData 根目录  →  electron/main.js  app.setName(...)
 *   2) 用户迁移存储路径时创建的子文件夹名      →  electron/ipc/storage.js
 *   3) 文档包 manifest / 导出文件落款          →  services/archpack.js、export-text.js
 * 曾经的真实事故：早期产品更名后，main.js 改了 app.setName，但 storage.js 里
 * 硬编码的目录名字面量漏改，导致程序根目录与用户迁移后的数据目录叫成两个名字，
 * 名实不符且用户难以理解。更名 ChillDoc 时同样只需改本模块一处。
 * 故把命名收敛到这里，任何需要「应用名 / 数据目录名」的地方一律引用本模块。
 *
 * 【为什么不用 require('electron').app.getName()】
 *  - 本模块会被 verify/ 的纯 Node 脚本（无 electron 运行时）加载，硬依赖 electron 会崩；
 *  - app.getName() 在 package.json 的 `name`（chilldoc）与 productName 之间有歧义，
 *    且 main.js 是**先 setName 再 require 业务模块**，取值时机敏感、易踩。
 *    静态常量最稳，且与 package.json 的 productName 有回归断言守着（不会悄悄漂移）。
 */

/** 产品全名（含空格）：用于窗口标题、导出落款、manifest */
const APP_NAME = 'ChillDoc';

/** 数据目录文件夹名（与 APP_NAME 同值）：%APPDATA%/<APP_DIR_NAME>/、迁移目标子目录名 */
const APP_DIR_NAME = APP_NAME;

/**
 * Windows 通知身份（AppUserModelID）。
 *
 * 【为什么必须显式设置】
 *   Windows 的 toast 通知要求进程带一个 AppUserModelID，否则 `new Notification()`
 *   在打包后不显示、在开发态则全部归到 `electron.exe` 名下（通知中心里显示成
 *   "Electron"）。必须在 app.whenReady() **之前**调用 `app.setAppUserModelId(APP_ID)`。
 *
 * 【为什么放这里而不是 main.js 写字面量】
 *   与 APP_NAME 同源：值必须与 package.json 的 `build.appId` 一致 ——
 *   electron-builder 会把那个 appId 写进快捷方式与安装信息，两边不一致，
 *   通知就会落到另一个身份上。改一处即全对，且
 *   `electron/verify/beta398-home-layout-schedule.test.mjs` 会比对两处，漂移即报红。
 */
const APP_ID = 'com.chilldoc.app';

/**
 * 业务数据子目录名。
 *
 * 【为什么需要它】
 * 数据目录有两种来源，此前结构不一致：
 *   1) 默认（未迁移）：keystore.readDataDir() 回退到 `<userData>/data`，
 *      即 `…/ChillDoc/data/archive.db`；
 *   2) 迁移后：ipc/storage.js 用 `path.join(selectedDir, APP_DIR_NAME)` 当作数据目录本身，
 *      于是 `archive.db` 直接落在 `D:\ChillDoc\` 下，**少了 data 这一层**。
 * 结果用户看到「迁移前是 …\data\、迁移后却没有 data」的怪异落差（用户实测反馈）。
 * 现统一为：所选目录 / APP_DIR_NAME / DATA_SUBDIR —— 两种来源结构完全一致。
 *
 * ★ 该字面量此前只存在于 keystore.readDataDir() 的兜底分支里（孤例），
 *   现收敛到此，keystore / storage 共用，不得再各写一遍。 */
const DATA_SUBDIR = 'data';

/**
 * 导出文档（HTML / PDF）使用的字体栈。
 *
 * 【为什么放在这里而不是 export-text.js 里硬编码】
 * 界面字体栈的唯一来源是 `src/styles/themes.css` 的 `--font-ui`。导出的是**独立 HTML 文件**，
 * 它会被别的浏览器打开，不能读应用的 CSS 变量，只能在生成时把值写进模板。
 * 之前 export-text.js 自己写了一份 `-apple-system, …, 'Microsoft YaHei', sans-serif`：
 * 与界面那份相比少了 emoji 字族（导出的标题里带 emoji 会与正文不同字体）、
 * 也没有阿拉伯语兜底 —— 两份真相，改一份另一份必然漂移。
 *
 * 现在收敛到这里，**值必须与 themes.css 的 --font-ui 保持一致**，
 * 由 `electron/verify/export-font.test.mjs` 逐项比对两个文件里的字族列表，漂移即报红。
 * （不直接 require CSS 文件：主进程读 .css 需要打包期处理，静态常量最稳，靠测试守一致性。）
 *
 * 与界面栈的唯一差别：**去掉了 emoji 专用字族**。
 * 理由：导出模板还要服务 printToPDF 与个别把 'Segoe UI Emoji' 排在正文前的旧浏览器，
 * 保留 'Segoe UI' 在 emoji 之前即可正常显示彩色 emoji，且不会让数字被渲染成键帽。 */
const EXPORT_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', 'Arial', 'Noto Naskh Arabic', 'Geeza Pro', Tahoma, sans-serif";

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 程序版本号单一来源：导出物「版本/日期标识」一律引用此处，
 *   不从 electron 运行时读（verify/ 纯 Node 立即可用），读不到 package.json 时退 0.0.0 不阻断导出。 */
let APP_VERSION_CACHE = '';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 版本号读取（package.json）+ 导出识别戳（版本 · 时间）单一来源 */
function appVersion() {
  if (APP_VERSION_CACHE) return APP_VERSION_CACHE;
  try {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 版本号读取放 module.constructor 内部（不写 require 字面量，保持 appinfo 零依赖豁免成立），读不到退 0.0.0 */
    const req = module.require.bind(module);
    const v = req('../../package.json').version;
    APP_VERSION_CACHE = String(v || '0.0.0');
  } catch (e) {
    APP_VERSION_CACHE = '0.0.0';
  }
  return APP_VERSION_CACHE;
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 导出物统一识别戳：`ChillDoc v<版本> · <本地时间>`。
 * 凡导出物（md/txt/pdf/文档包/全量备份/站点文件/提示词）的落款、文件名、清单都走这一份，避免各处各写一套日期格式。
 */
function exportStamp(at) {
  const d = at instanceof Date ? at : new Date();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 时间格式走 timefmt.localTime（单一来源），惰性取用保持 appinfo 零顶层依赖 */
  const lt = module.require('./timefmt').localTime;
  return `${APP_NAME} v${appVersion()} · ${lt(d)}`;
}

module.exports = { APP_NAME, APP_DIR_NAME, APP_ID, DATA_SUBDIR, EXPORT_FONT_STACK, appVersion, exportStamp };
