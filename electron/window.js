'use strict';
/**
 * 窗口与托盘管理：无边框窗口、关闭到托盘、系统托盘。v3 起图片 base64 内联，无自定义协议。
 * 依赖：electron、db、共享状态、日志。窗口/托盘显隐统一读写 state。
 *
 * 托盘菜单是**自绘弹窗**（frameless BrowserWindow 加载 #tray），不是原生 Menu：
 * 原生菜单由操作系统绘制，CSS 一行都碰不到，主题皮肤无从谈起；且菜单项要动态
 * （最近浏览列表），原生 template 每次重建也会闪烁。自绘弹窗复用主界面的
 * dist/index.html 与 data-theme，皮肤/语言/列表全部天然一致。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 引入 shell：查看态外链（<a target=_blank>）改由系统浏览器打开 */
const { BrowserWindow, nativeImage, Tray, ipcMain, app, screen, shell } = require('electron');
const path = require('path');
const { APP_NAME } = require('./services/appinfo');
const { pathToFileURL } = require('url');
const db = require('./db');
const state = require('./state');
const { getLog } = require('./services/logger');
const { installTabKeys } = require('./services/tabKeys');
const i18n = require('./i18n');

// 渲染进程上报的「未保存修改」标记：编辑页面有改动时置 true，离开/清空后置 false
let _unsaved = false;
ipcMain.on('win:setUnsaved', (e, v) => {
  _unsaved = !!v;
});

/* ---------- 未保存确认：改为应用内弹窗 ----------
 * 原实现用 dialog.showMessageBoxSync —— 系统级**同步阻塞**模态。窗口是 frame:false，
 * Chromium 在无边框窗口上关闭原生模态后不把焦点归还网页内容，键盘输入会失效，
 * 必须重开窗口才恢复（与 SharePanel 那三处 window.confirm 是同一个根因）。
 * 现在改成：主进程只发一个「请确认」事件，由渲染进程用应用内 ConfirmDialog 询问后回调。
 *
 * 时序：close → 拦下 → 问前端 → 前端 confirm() → 回执 win:confirmResult → 真正关闭
 * 用 _closePending 防重入（前端弹窗期间用户可能狂点关闭按钮）。 */
let _closePending = false;
/**
 * 无头（截图）模式：跳过"请渲染层确认"这一步，直接执行动作。
 *
 * ★ 不跳会怎样 ★
 * 截图模式的主循环在 runShots 里，界面上无人点确认框，win:confirmResult
 * 永远不会回执，于是 _closePending 卡在 true 不再复位 —— 它只在收到回执时复位。
 * 后果是"此后所有关闭请求都被这里的 if (_closePending) return 静默吞掉"，
 * 表现为点关闭按钮毫无反应。且该标志在整个进程生命周期内都是脏的。
 *
 * 截图进程是短生命周期的无头进程，不存在"用户有未保存修改"这一情形，
 * 因此这里直接放行，同时保证 _closePending 永不被置脏。
 */
let _headless = false;
function setHeadless(v) {
  _headless = !!v;
}

function askRendererThen(kind, onConfirm) {
  const w = state.win;
  if (!w || w.isDestroyed()) {
    // 窗口已不在：无头模式下仍执行，否则截图模式的收尾动作会被吞掉
    if (_headless) onConfirm();
    return;
  }
  if (_headless) {
    onConfirm();
    return;
  }
  if (_closePending) return;
  _closePending = true;
  const done = ok => {
    ipcMain.removeListener('win:confirmResult', done);
    _closePending = false;
    if (ok) onConfirm();
  };
  ipcMain.once('win:confirmResult', (e, ok) => done(!!ok));
  // 只发 kind，不发文案：确认文本由渲染层按 kind 取本地化字典（见 App.vue onConfirmClose）。
  // 不走主进程字典是对的：这是应用内弹窗，由渲染层绘制，语言必然最新。
  w.webContents.send('win:confirmClose', { kind });
}

const DEV_URL = 'http://127.0.0.1:5173';
// 是否 dev 环境：createWindow 时由 main.js 传入，托盘弹窗加载 URL 时要用
let _isDev = false;

/* ---------- 退出请求（托盘菜单「退出」与旧原生菜单共用） ----------
 * 有未保存修改时先问：取消则中止，确认则丢弃并退出。
 * 窗口此时可能处于隐藏态（从托盘退出时主窗口就是隐藏的），必须先 showWindow
 * 再询问 —— 否则应用内确认弹窗画在一个看不见的窗口里，用户点了没反应。 */
function requestQuit() {
  if (_unsaved) {
    showWindow();
    askRendererThen('quit', () => {
      state.quitting = true;
      app.quit();
    });
    return;
  }
  state.quitting = true;
  app.quit();
}

function showWindow() {
  if (!state.win) return;
  if (state.win.isMinimized()) state.win.restore();
  state.win.setSkipTaskbar(false);
  state.win.show();
  state.win.focus();
}
function hideWindow() {
  if (!state.win) return;
  state.win.setSkipTaskbar(true);
  state.win.hide();
}
function toggleWindow() {
  if (!state.win) return;
  if (state.win.isVisible()) hideWindow();
  else showWindow();
}

/* ---------- 系统托盘 ---------- */
/* 托盘弹窗（自绘菜单）：
 * 左键单击 = 切换主窗口显隐（沿用既有习惯）；右键 = 弹出自绘菜单。
 * 不用原生 setContextMenu —— 系统绘制的菜单无法跟随主题皮肤，且它会把
 * 右键事件吃掉，与自绘弹窗只能二选一。 */
const TRAY_W = 264;
// 主题 → 弹窗预绘背景色。来源：src/styles/themes.css 各主题的 --bg。
// 仅用于 CSS 生效前的第一帧，避免深色主题下闪一道白；与主题漂移时后果
// 仅是那一帧颜色不一致，故允许在此留一份映射而不强行实时解析 CSS。
const TRAY_BG = {
  light: '#f4f5f7',
  dark: '#101216',
  wire: '#ffffff',
  cs16: '#4c5844',
  halflife: '#0a0a0f',
  dusk: '#1b2029',
  forest: '#eef2e9',
  latte: '#f5efe6',
  aqua: '#eef6f5',
  glass: '#e9edf4',
  'glass-dark': '#14161c'
};
let _trayPopup = null;

/** 读取当前主题 key（业务库未开时回退设备级「最后一次」，再回退 light）。仅主进程侧调用。 */
function currentThemeKey() {
  try {
    const t = db.getSetting && db.getSetting('theme');
    if (t && TRAY_BG[t]) return t;
  } catch (e) {
    /* 业务库未开（登录门 / error 态）：走下面的设备级回退 */
  }
  /* 举手之劳的一致性：backgroundColor 只影响首帧，但登录门是深色、弹窗先闪一帧
   * 浅色同样刺眼。设备级 lastTheme 正是「程序记住最后一次」的用途。 */
  const last = db.accounts.getLastTheme();
  return last && TRAY_BG[last] ? last : 'light';
}

/** 按托盘图标位置摆放弹窗：图标在屏幕上半（macOS 菜单栏）→ 放下方；下半（Windows 任务栏）→ 放上方 */
function positionTrayPopup(popup, height) {
  if (!state.tray || popup.isDestroyed()) return;
  const b = state.tray.getBounds();
  const wa = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea;
  let x = Math.round(b.x + b.width / 2 - TRAY_W / 2);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - TRAY_W - 8));
  const fromTop = b.y < wa.y + wa.height / 2;
  let y = fromTop ? b.y + b.height + 6 : b.y - height - 6;
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - height - 8));
  popup.setBounds({ x, y, width: TRAY_W, height });
}

function hideTrayPopup() {
  if (_trayPopup && !_trayPopup.isDestroyed()) _trayPopup.hide();
}

function toggleTrayPopup() {
  if (_trayPopup && !_trayPopup.isDestroyed() && _trayPopup.isVisible()) {
    hideTrayPopup();
    return;
  }
  showTrayPopup();
}

/**
 * 打开托盘弹窗。**每次打开都新建、关闭即销毁**，不缓存隐藏实例：
 * 主题、语言、最近浏览列表都要求「此刻最新」，复用实例就得自己实现一套
 * 失效刷新；而本地 file:// 加载一份 index.html 只要一两百毫秒，
 * 用一次性的成本换掉整类状态漂移问题，是这里更划算的交易。
 */
function showTrayPopup() {
  if (_trayPopup && !_trayPopup.isDestroyed()) {
    _trayPopup.close();
    _trayPopup = null;
  }
  const theme = currentThemeKey();
  const popup = new BrowserWindow({
    width: TRAY_W,
    height: 420, // 预估值：内容真实高度由渲染层 tray:resize 回报后校正
    show: false,
    frame: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: TRAY_BG[theme] || TRAY_BG.light,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  });
  _trayPopup = popup;
  // 失焦即收起：菜单类弹窗的通用交互，不依赖点空白处关闭
  popup.on('blur', () => hideTrayPopup());
  popup.on('closed', () => {
    if (_trayPopup === popup) _trayPopup = null;
  });
  // Esc 关闭：走 before-input-event 比让渲染层再发一次 IPC 更直接
  popup.webContents.on('before-input-event', (e, input) => {
    if (input.key === 'Escape') {
      hideTrayPopup();
    }
  });
  popup.once('ready-to-show', () => {
    positionTrayPopup(popup, 420);
    popup.show();
    // 主动取焦点：不拿焦点的窗口不会触发 blur，「点外面收起」与 Esc 关闭全都会失灵
    popup.focus();
  });
  const entry = path.join(__dirname, '../dist/index.html');
  if (_isDev) popup.loadURL(DEV_URL + '#tray');
  else popup.loadFile(entry, { hash: 'tray' });
  return popup;
}

/** 渲染层内容挂载后回报真实高度 → 校正弹窗尺寸与位置 */
function resizeTrayPopup(height) {
  if (!_trayPopup || _trayPopup.isDestroyed() || !_trayPopup.isVisible()) return;
  const h = Math.max(160, Math.min(560, parseInt(height, 10) || 0));
  if (!h) return;
  positionTrayPopup(_trayPopup, h);
}

/** 托盘动作转发给主窗口渲染层（打开某篇文档 / 以新建态打开）。窗口隐藏时其渲染进程仍在跑，send 可达。 */
function sendTrayNavigate(payload) {
  const w = state.win;
  if (!w || w.isDestroyed()) return false;
  w.webContents.send('tray:navigate', payload);
  return true;
}

/* 托盘悬停提示：文案由渲染层按当前语言经 'tray:tooltip' 推过来（品牌名属于渲染层
 * shell 域，主进程字典里没有也不需要复制一份）。
 * 模块级暂存一份：启动时渲染层的推送可能早于 createTray 到达（建托盘在窗口 ready-to-show
 * 之后），暂存后由 createTray 读取，两条时序都不会丢。 */
let _trayTooltip = '';

function createTray() {
  if (state.tray) return;
  let img;
  try {
    img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  } catch (e) {
    img = null;
  }
  if (!img || img.isEmpty()) {
    // 兜底：无图标文件时用纯色方块，保证托盘可用
    img = nativeImage.createFromBuffer(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAJklEQVR42u3OMQEAAAgDoJk/aRZw0gJ6mUm3bdu2bdu2bdu2D9sHQwgBgQ9V4xQAAAAASUVORK5CYII=',
        'base64'
      )
    );
  }
  state.tray = new Tray(img);
  const tray = state.tray;
  // 兜底名走应用常量（品牌名不随语言变），避免这里再写一份「ChillDoc」
  tray.setToolTip(_trayTooltip || APP_NAME);
  tray.on('click', () => toggleWindow());
  tray.on('double-click', () => showWindow());
  tray.on('right-click', () => toggleTrayPopup());
  getLog().info('系统托盘已创建');
}

/* 渲染层语言切换 / 启动时推送悬停提示；托盘已建则立即应用，未建则暂存 */
ipcMain.on('tray:tooltip', (_e, text) => {
  _trayTooltip = String(text || '');
  if (state.tray && !state.tray.isDestroyed()) state.tray.setToolTip(_trayTooltip);
});

/* 界面语言：渲染层 applyLang/setLang 时推过来（Beta.271）。
 *
 * ★ 为什么主进程还要靠渲染层推一遍 ★
 *   主进程自己能从 settings 表读 display.lang，但只在启动那一刻读一次。
 *   用户切语言时主进程若不知道，下一次弹原生对话框（右键菜单「图片另存为…」、
 *   完整性告警）就会用旧语言 —— 界面上明明是英文，弹窗是中文。
 *   这里不落库：语言持久化仍由渲染层的 settings:set 负责（单一写入点，
 *   否则同一次切换会产生两条「修改设置」审计记录）。setLang 只负责更新内存态
 *   与 userData 缓存（那份缓存是 dbError 屏场景的唯一语言来源）。
 *
 * fire-and-forget（ipcMain.on 而非 handle）：语言切换是本地状态，不需要回执，
 * 与 tray:tooltip 同一模式。 */
ipcMain.on('lang:set', (_e, lang) => {
  try {
    i18n.setLang(String(lang || ''));
  } catch (e) {}
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 界面操作的回执通道。
 * 渲染层执行完 ui:act 后经此回送结果；主进程据此 resolve 那个挂着的 Promise，
 * 超时（5s）则让 AI 明确知道「界面没响应」，而不是以为成功。 */
ipcMain.on('ui:actResult', (_e, d) => {
  if (!d) return;
  try {
    require('./services/ui-bridge').settle(d.requestId, d.result);
  } catch (e) {}
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除确认的回执通道。
 * 渲染层点「允许/拒绝」后回送；主进程据此把结果交回 confirm-bridge，
 * 工具那边才拿到「人到底同不同意」。回执里不带任何可伪造的授权信息 ——
 * 允许只回 true，确认票由主进程自己签（见 api/tools-write.js consumeConfirm）。 */
ipcMain.on('confirm:result', (_e, d) => {
  if (!d) return;
  try {
    require('./services/confirm-bridge').settle(d);
  } catch (e) {}
});

/* ---------- 图片：v3 起一律 base64 内联 ---------- */
// v3 起文章图片一律 base64 内联进正文（data: URI），浏览器原生渲染，
// 不再使用自定义图片协议 / attachments 分储，旧文档包格式亦不再兼容。

/* ---------- 导航防护：只允许留在应用自己的页面上 ----------
 *
 * ★★★ 为什么必须收窄，而不是"拦非 file:// 就够了" ★★★
 *
 * 原实现是：
 *     if (url !== DEV_URL && !url.startsWith('file://')) e.preventDefault()
 *
 * 即**无条件放行所有 file://**。当时的心智模型是"file:// 就是我们自己的页面"，
 * 这在生产下不成立 —— 任何本地文件都是 file://。
 *
 * 后果（Beta.177 用户上报的"白屏"）：
 *   窗口被导航到应用之外的 file:// 页面后，**应用界面被整个替换掉**。
 *   窗口外壳还在、backgroundColor #f4f5f7 露出来，看起来就是一片空白；
 *   用户在那个外来页面上按 Ctrl+F，弹出的是 **Chromium 原生查找栏**
 *   （浅绿配色），与本应用 FindBar.vue 的蓝色查找条外观完全不同 ——
 *   这正是用户截图里那条绿栏的来历。
 *   重启能恢复，因为重启会重新 loadFile 回 dist/index.html。
 *
 * ★ 已实测确认的放行事实（复现脚本）：
 *     初始 URL: file:///…/dist/index.html
 *     did-start-navigation: file:///tmp/xxx.png   ← 未拦截
 *     最终 URL: file:///tmp/xxx.png               ← 导航成功
 *
 * ★ 修法：把"放行所有 file://"收窄为"只放行应用自身的入口页面"。
 *   用 pathToFileURL 生成基准，与 loadFile 的解析结果一致（含盘符/转义/空格处理），
 *   再比对上 hash —— 应用自身靠 hash 做路由（#/post/1 等），必须允许。
 *
 * ★ 为什么用 pathToFileURL 而不是手拼 'file://' + p：
 *   Windows 盘符要转成 file:///C:/…，路径里的空格与中文要百分号转义。
 *   手拼在中文路径（本应用默认目录就叫「ChillDoc」）上必错。
 *
 * ★ 为什么只对主框架生效：
 *   will-navigate 对主框架与子框架**都会**触发。子框架（如 fields 里的
 *   <a target="_blank">）导航被拦下是无害的，但把主框架的放行规则套给子框架
 *   会在将来引入 iframe 时误伤。这里显式只放行主框架，子框架一律收口。 */
//
// ★ asar 下基准必须按「Electron 实际报告的页面 URL」取，不能手拼 ★
//   __dirname 在 asar 下是 .../resources/app.asar/electron，手拼出来是
//   file:///.../resources/app.asar/dist/index.html；
//   而 Chromium 里真实的 document URL 未必逐字符相同（盘符大小写、转义等）。
//   一旦不等，主框架的「应用自身页面」就成了永假条件 —— 表现为**每一次页面内
//   跳转都被判为站外导航并拦下**（比白屏更隐蔽：首屏能显示，点哪都走不动）。
//   故改为在 did-finish-load 后用 webContents.getURL() 校准一次真实值。
function installNavGuard(wc, isDev) {
  let APP_ENTRY_URL = pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
  if (!isDev) {
    wc.once('did-finish-load', () => {
      try {
        const real = String(wc.getURL() || '').split('#')[0];
        if (/\/index\.html$/i.test(real)) APP_ENTRY_URL = real;
      } catch (e) {}
    });
  }
  wc.on('will-navigate', (e, url, isInPlace, isMainFrame) => {
    // Electron 30 的签名：will-navigate(event, url, isInPlace, isMainFrame)
    // 兼容老签名（只给 2 个参数）：缺省按主框架处理。
    const main = isMainFrame === undefined ? true : isMainFrame;
    if (!main) {
      e.preventDefault();
      return;
    }
    // 应用自身的入口页面（忽略 hash —— 应用靠 hash 路由）
    const ok = isDev ? url === DEV_URL || url.startsWith(DEV_URL + '#') : url.split('#')[0] === APP_ENTRY_URL;
    if (!ok) {
      e.preventDefault();
      getLog().warn(`已拦截站外导航：${url}`);
    }
  });
  /* 拖放兜底：把外部文件拖进窗口时，Chromium 默认会导航到该 file:// 并替换界面。
   * will-navigate 已经能拦住它，但在此之前窗口会闪一下；这里在渲染层装一个
   * dragover/drop 的全局拦截，把它挡在导航之前，彻底消除闪烁。
   * 用 executeJavaScript 而不是 preload：preload 走 contextIsolation，改不了页面级
   * 默认行为；且这段逻辑必须早于任何用户操作，故放在 did-finish-load。 */
  wc.on('did-finish-load', () => {
    wc.executeJavaScript(
      `(() => {
      if (window.__navGuardInstalled) return
      window.__navGuardInstalled = true
      const stop = (e) => { e.preventDefault(); e.stopPropagation(); return false }
      window.addEventListener('dragover', stop, true)
      window.addEventListener('drop', stop, true)
      window.addEventListener('dragenter', stop, true)
    })()`,
      true
    ).catch(() => {});
  });
}

function createWindow({ isDev, isShot }) {
  _isDev = !!isDev;
  /* ---------- 窗口底色：按主题取，避免启动闪白/闪黑 ----------
   * Beta.338 起 Liquid Glass 改为「纯 CSS 磨砂 tint」，**不再使用透明窗口**。
   * 为什么放弃透明窗口：
   *   · Windows 透明窗口的 backdrop-filter 无法模糊「窗后桌面」（Chromium 不采样桌面），
   *     结果是「只透、不糊」，文字直透桌面难读 —— 即用户反馈的核心问题；
   *   · 原生材质（Win11 acrylic / macOS vibrancy）虽能真模糊桌面，但会随系统「关闭透明」退化，
   *     用户明确不希望效果被系统设置左右。
   * 新做法：不透明窗口 + 玻璃主题的磨砂渐变底 + 控件层半透明 backdrop-filter。
   *   backdrop-filter 模糊的是「窗口自己的背景渐变」（这是它唯一能可靠模糊的），
   *   于是得到稳定、可读、不随系统设置变化的磨砂观感，且跨平台一致。
   * 附带收益：不透明窗口让所有主题**恢复原生窗口阴影**（transparent:true 会丢阴影）。
   * backgroundColor 只影响首帧，按当前主题取，避免深色主题启动闪一道白。 */
  state.win = new BrowserWindow({
    width: isShot ? 1440 : 1280,
    height: isShot ? 900 : 840,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    show: false,
    backgroundColor: TRAY_BG[currentThemeKey()] || '#f4f5f7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  });
  state.win.once('ready-to-show', () => state.win.show());
  const wc = state.win.webContents;
  /* ★ Beta.357：主窗从任务栏弹出（最小化 → 还原）时 DWM 动画白屏的根治。
     Chromium 在窗口最小化 / 被遮挡时会把 renderer 后台化、停止提交帧，
     Windows 还原动画那 0.2~0.4s 只能显示 backgroundColor（TRAY_BG 浅色系
     #f4f5f7，接近白），动画结束 renderer 恢复绘制才出现界面内容。
     与 main.js 三条 app.commandLine 开关配套，让 renderer 在后台也持续提交帧。
     ★ 举一反三 ★ 搜索窗是同类独立窗口，showSearchWindow 里同样补一处。 */
  wc.setBackgroundThrottling(false);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 外链恢复：仍拒绝新开 Electron 窗口（action:'deny' 不变），只把 http/https/mailto 交给系统浏览器；其它协议仍只拒绝不打开 */
  wc.setWindowOpenHandler(({ url }) => {
    const target = String(url || '').trim();
    if (/^(https?:|mailto:)/i.test(target)) {
      shell.openExternal(target).catch(e => getLog().warn(`打开外链失败：${e && e.message}`));
    } else if (target) {
      getLog().warn(`已拦截非白名单外链：${target}`);
    }
    return { action: 'deny' };
  });
  // 转发渲染进程 console 到主进程日志（便于诊断版本号等问题）；按真实级别写入，ERROR/WARN 才标红/标黄
  wc.on('console-message', (e, level, msg, _line, _src) => {
    const lv = ['DEBUG', 'INFO', 'WARN', 'ERROR'][level] || 'INFO';
    const text = `[renderer ${lv}] ${msg}`;
    const log = getLog();
    if (lv === 'ERROR') log.error(text);
    else if (lv === 'WARN') log.warn(text);
    else if (lv === 'DEBUG') log.debug(text);
    else log.info(text);
  });
  installNavGuard(wc, isDev);
  /* ★ Beta.384：标签快捷键的主进程侧拦截（Ctrl+T/W/Tab/1..9）。
     这些键在 Chromium 属原生快捷键，只拦渲染端会出现「标签关了、窗口也关了」。
     主进程只把按键转给渲染端，做不做、能不能做（只剩首页时 Ctrl+W 必须 no-op）
     由渲染端 store 判定 —— 主进程不知道当前有几个标签。 */
  installTabKeys(wc);
  state.win.on('maximize', () => wc.send('win:state', { maximized: true }));
  state.win.on('unmaximize', () => wc.send('win:state', { maximized: false }));
  /* 关闭窗口：默认仅隐藏到系统托盘，不退出程序（quitting=true 时才真正退出）。
   *
   * 截图模式是例外：无头运行，没有托盘（createWindow 里 !isShot 才建托盘），
   * 界面已被撤走，只能"关闭即真退"。不这么做的后果很具体：
   * hideWindow() 之后 isShot 分支的收尾按不到 state.win，runShots 里的
   * app.quit() 便无从触发，截图进程会一直挂到外部超时才被杀。
   *
   * ★ 实现上把两种模式写在【同一个】close 监听器里，而不是挂两个监听器。
   *   两个监听器有两个真实风险：① 将来有人只改其中一个，两个分支的行为会打架；
   *   ② `state.quitting = true` 与 `e.preventDefault()` 的执行先后依赖监听器注册顺序，
   *   一旦顺序变了就变成"该退的没退、该拦的没拦"。合成一个，顺序是显式的。 */
  state.win.on('close', e => {
    if (isShot) {
      state.quitting = true;
      return;
    }
    if (!state.quitting) {
      // 编辑中有未保存修改时，隐藏到托盘前也先询问，避免误关编辑页。
      // 用应用内弹窗（见 askRendererThen 注释）：先拦下本次关闭，等前端确认后再隐藏。
      if (_unsaved) {
        e.preventDefault();
        askRendererThen('hide', () => {
          hideWindow();
          getLog().info('窗口已关闭到托盘（程序继续运行）');
        });
        return;
      }
      e.preventDefault();
      hideWindow();
      getLog().info('窗口已关闭到托盘（程序继续运行）');
    }
  });
  state.win.on('closed', () => {
    state.win = null;
  });
  if (isDev) state.win.loadURL(DEV_URL);
  else state.win.loadFile(path.join(__dirname, '../dist/index.html'));
  // 非截图模式下创建系统托盘（关闭后保留托盘图标，可从此恢复窗口）
  if (!isShot) createTray();
}

/* ---------- 全局搜索独立窗口（Beta.348 第十六节） ----------
 * 用户规格：检索内容在**独立窗口**显示；点结果后文档在**主程序窗口**打开，
 * 且「主窗置前 · 搜索窗保留」—— 所以这里不做「点结果即关窗」的动作。
 *
 * 与托盘弹窗的取舍差异：托盘弹窗是「一次性」的（每次打开重建、关闭即销毁），
 * 因为菜单内容要求此刻最新；搜索窗口相反，用户会连续检索、反复点结果，
 * 复用同一个实例既省一次 loadFile，也保住筛选条件与滚动位置。
 * 故这里缓存实例、再次打开只 show + focus，并把新参数推给它。
 */
/* ★ Beta.356：窗口宽度收窄到 760（用户拍板 q-1）★
   原 1000 让搜索窗看起来像第二个主窗；且流光层在小视口里密度更高、
   显得比主窗浓（见 themes.css 第九节：搜索窗已关流光）。
   MIN 同步下调且仍小于默认值，窗口可再缩一点，但不至于把两列卡片挤成一列。
   ★ Beta.357：高度按用户新要求回到 720；宽度 760 与 MIN 680×460 保持不动。 */
const SEARCH_W = 760;
const SEARCH_H = 720;
const SEARCH_MIN_W = 680;
const SEARCH_MIN_H = 460;
let _searchWin = null;
let _searchParams = {};

/** 只放行 SearchFilters 认识的字段：渲染层传来的对象不可整体信任 */
function cleanSearchParams(p) {
  const src = p && typeof p === 'object' ? p : {};
  const out = {};
  if (typeof src.q === 'string') out.q = src.q.slice(0, 200);
  for (const k of ['regionId', 'categoryId', 'tagId']) {
    const n = Number(src[k]);
    if (Number.isFinite(n) && n > 0) out[k] = Math.floor(n);
  }
  return out;
}

/** 把「搜索窗是否开着」推给主窗口渲染层（侧栏据此点亮搜索项） */
function searchWindowState(open) {
  const w = state.win;
  if (w && !w.isDestroyed()) w.webContents.send('search:windowState', { open: !!open });
}

function getSearchWindow() {
  return _searchWin && !_searchWin.isDestroyed() ? _searchWin : null;
}

function getSearchParams() {
  return { ..._searchParams };
}

function showSearchWindow(params) {
  const p = cleanSearchParams(params);
  _searchParams = p;
  const existing = getSearchWindow();
  if (existing) {
    existing.show();
    existing.focus();
    if (Object.keys(p).length) existing.webContents.send('search:params', p);
    searchWindowState(true);
    return existing;
  }
  const theme = currentThemeKey();
  const popup = new BrowserWindow({
    width: SEARCH_W,
    height: SEARCH_H,
    minWidth: SEARCH_MIN_W,
    minHeight: SEARCH_MIN_H,
    show: false,
    frame: false,
    backgroundColor: TRAY_BG[theme] || TRAY_BG.light,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  });
  _searchWin = popup;
  /* ★ Beta.357：与主窗同根因、同一解法 —— 搜索窗最小化还原时同样会白屏，
     举一反三一并覆盖（renderer 后台化停提交帧 → DWM 动画只显示 backgroundColor）。 */
  popup.webContents.setBackgroundThrottling(false);
  /* 系统侧改最大化态（双击标题栏 / 任务栏操作）也要回推，避免按钮态与真实窗口脱节。
     与置顶 pushSearchPinned 同口径：主进程读真实态，渲染层只读应用。 */
  popup.on('maximize', pushSearchMaximized);
  popup.on('unmaximize', pushSearchMaximized);
  // ★ Beta.350：setWindowOpenHandler 属于 webContents，不属于 BrowserWindow 实例。
  //   旧写法把 handler 挂在 popup（BrowserWindow）上，抛 "... is not a function"，
  //   search:open 直接失败、全局搜索窗打不开；与主窗口 wc 写法保持同源。
  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  /* 与主窗口同一套导航防护：拖外部文件进来不会把搜索窗导航成 file:// 白屏。
   * 两处必须同源 —— 各写一套的结果是主窗修好了、独立窗还是白屏。 */
  installNavGuard(popup.webContents, _isDev);
  popup.once('ready-to-show', () => {
    popup.show();
    popup.focus();
  });
  popup.on('closed', () => {
    if (_searchWin === popup) _searchWin = null;
    _searchPinned = false; // 置顶态随窗口销毁自然消失
    searchWindowState(false);
  });
  const entry = path.join(__dirname, '../dist/index.html');
  if (_isDev) popup.loadURL(DEV_URL + '#search');
  else popup.loadFile(entry, { hash: 'search' });
  searchWindowState(true);
  return popup;
}

function closeSearchWindow() {
  const w = getSearchWindow();
  if (!w) return false;
  w.close();
  _searchWin = null;
  _searchPinned = false;
  searchWindowState(false);
  return true;
}

/* ---------- 搜索窗窗口控制（Beta.352）：最小化 + 两态置顶 ----------
 * 标题栏自绘（frame:false），最小化/置顶必须由渲染层经 IPC 请主进程代办。
 * 置顶态不靠渲染层本地猜测：setAlwaysOnTop 后把真实状态回推搜索窗。 */
let _searchPinned = false;

/** 置顶态回推（渲染层两态按钮图标/文案的数据源） */
function pushSearchPinned() {
  const w = getSearchWindow();
  if (w && !w.isDestroyed()) w.webContents.send('search:pinned', { pinned: _searchPinned });
}

function minimizeSearchWindow() {
  const w = getSearchWindow();
  if (!w) return false;
  w.minimize();
  return true;
}

/** 切换搜索窗 alwaysOnTop；传入 boolean 直接置态，否则取反当前态。返回最终态 */
function pinSearchWindow(on) {
  const w = getSearchWindow();
  if (!w) return false;
  _searchPinned = typeof on === 'boolean' ? on : !w.isAlwaysOnTop();
  w.setAlwaysOnTop(_searchPinned);
  pushSearchPinned();
  return _searchPinned;
}

/* ★ Beta.357：搜索窗「放大 / 还原」两态（用户拍板 q-1）★
   frame:false 窗口仍可 maximize()/unmaximize()。真实态一律由 BrowserWindow 决定，
   不设本地镜像变量、不靠渲染层猜测 —— 与置顶 pushSearchPinned 同一口径。
   系统侧改态（双击标题栏等）经 maximize/unmaximize 事件回推 search:maximized，
   保证按钮两态图标 / 文案始终与窗口一致。 */
function pushSearchMaximized() {
  const w = getSearchWindow();
  if (w && !w.isDestroyed()) {
    w.webContents.send('search:maximized', { maximized: w.isMaximized() });
  }
}

function toggleSearchWindowMaximize() {
  const w = getSearchWindow();
  if (!w) return false;
  if (w.isMaximized()) w.unmaximize();
  else w.maximize();
  // 真实态由 maximize/unmaximize 事件回推；这里返回最终态给 IPC 调用者即时纠正，
  // 不重复推送（一次动作只发一回 state）。
  return w.isMaximized();
}

/**
 * 搜索窗点结果 → 主窗口置前并打开文档。
 * 复用 sendTrayNavigate（它发的 tray:navigate 已由 App.vue 的 onTrayNavigate 消费），
 * 不另造一套「搜索窗专用」导航事件 —— 两条链路最终都是「让主窗口 goto(post)」。
 * 搜索窗本身不动：用户要能接着看剩下的结果。
 */
function openPostInMainWindow(id) {
  const n = Number(id);
  if (!Number.isFinite(n) || n <= 0) return false;
  showWindow();
  return sendTrayNavigate({ page: 'post', id: Math.floor(n) });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 软件说明独立窗口骨架：新增说明窗常量/控制器与共用 createPaneWindow */
/* ---------- 软件说明独立窗口（Beta.465）----------
 * 与搜索窗同构的第四种独立窗口：#guide，套用同一套自绘标题栏 / WindowControls /
 * 外观同步。目的：用户可把说明窗放在旁边，一边看软件说明一边操作主程序。
 *
 * ★ 为什么不复用 showSearchWindow ★ 搜索窗函数体被多份契约逐字锁定
 *   （showSearchWindow 链路里要有 setBackgroundThrottling/SEARCH_W 等字面量），
 *   改动它等于改整片回归面。这里抽一个共用的 createPaneWindow 骨架，说明窗调用它；
 *   搜索窗暂保持原实现（零回归），两者共用 TRAY_BG/currentThemeKey/installNavGuard 单一来源。 */
const GUIDE_W = 860;
const GUIDE_H = 760;
const GUIDE_MIN_W = 640;
const GUIDE_MIN_H = 460;

let _guideWin = null;

function getGuideWindow() {
  return _guideWin && !_guideWin.isDestroyed() ? _guideWin : null;
}

/** 创建一扇无边框工具窗的共用骨架（说明窗用；搜索窗因契约逐字锁定暂保留原实现）。 */
function createPaneWindow({ hash, width, height, minWidth, minHeight }) {
  const theme = currentThemeKey();
  const popup = new BrowserWindow({
    width,
    height,
    minWidth,
    minHeight,
    show: false,
    frame: false,
    backgroundColor: TRAY_BG[theme] || TRAY_BG.light,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  });
  /* 与主窗/搜索窗同一根因：还原动画只显示 backgroundColor，后台停帧会白屏 */
  popup.webContents.setBackgroundThrottling(false);
  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  installNavGuard(popup.webContents, _isDev);
  popup.once('ready-to-show', () => {
    popup.show();
    popup.focus();
  });
  const entry = path.join(__dirname, '../dist/index.html');
  if (_isDev) popup.loadURL(DEV_URL + '#' + hash);
  else popup.loadFile(entry, { hash });
  return popup;
}

function showGuideWindow() {
  const existing = getGuideWindow();
  if (existing) {
    existing.show();
    existing.focus();
    return existing;
  }
  const popup = createPaneWindow({
    hash: 'guide',
    width: GUIDE_W,
    height: GUIDE_H,
    minWidth: GUIDE_MIN_W,
    minHeight: GUIDE_MIN_H
  });
  _guideWin = popup;
  popup.on('maximize', pushGuideMaximized);
  popup.on('unmaximize', pushGuideMaximized);
  popup.on('closed', () => {
    if (_guideWin === popup) _guideWin = null;
    _guidePinned = false;
  });
  return popup;
}

function closeGuideWindow() {
  const w = getGuideWindow();
  if (!w) return false;
  w.close();
  _guideWin = null;
  _guidePinned = false;
  return true;
}

function minimizeGuideWindow() {
  const w = getGuideWindow();
  if (!w) return false;
  w.minimize();
  return true;
}

/* 置顶态与最大化态同搜索窗口径：真实态由 BrowserWindow 决定，不设本地镜像猜测。 */
let _guidePinned = false;
function pushGuidePinned() {
  const w = getGuideWindow();
  if (w && !w.isDestroyed()) w.webContents.send('guide:pinned', { pinned: _guidePinned });
}
function pinGuideWindow(on) {
  const w = getGuideWindow();
  if (!w) return false;
  _guidePinned = typeof on === 'boolean' ? on : !w.isAlwaysOnTop();
  w.setAlwaysOnTop(_guidePinned);
  pushGuidePinned();
  return _guidePinned;
}
function pushGuideMaximized() {
  const w = getGuideWindow();
  if (w && !w.isDestroyed()) w.webContents.send('guide:maximized', { maximized: w.isMaximized() });
}
function toggleGuideWindowMaximize() {
  const w = getGuideWindow();
  if (!w) return false;
  if (w.isMaximized()) w.unmaximize();
  else w.maximize();
  return w.isMaximized();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除站点预览独立窗口与工具独立窗口控制器（旧「网站导出」与工具独立窗随新形态移除，工具改主窗内弹窗） */
/* ---------- 外观广播：换肤实时同步所有窗口（Beta.348 第十六节） ----------
 * 一个进程里可能有主窗口 / 搜索窗口 / 托盘弹窗 / 说明窗四个渲染进程，各自 store 独立。
 * 用户在设置页换肤时，只有那一个窗口会走 setTheme()，其余若不同步，
 * 就会出现「主窗深色、说明窗浅色」。这里由主进程统一广播一次，各窗口只读应用。
 */
function broadcastAppearance(patch) {
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed() || !w.webContents) continue;
    w.webContents.send('appearance:changed', patch);
  }
}

module.exports = {
  showWindow,
  hideWindow,
  toggleWindow,
  createTray,
  createWindow,
  setHeadless,
  requestQuit,
  showTrayPopup,
  hideTrayPopup,
  toggleTrayPopup,
  resizeTrayPopup,
  sendTrayNavigate,
  showSearchWindow,
  closeSearchWindow,
  minimizeSearchWindow,
  pinSearchWindow,
  toggleSearchWindowMaximize,
  pushSearchMaximized,
  getSearchWindow,
  getSearchParams,
  openPostInMainWindow,
  /* Beta.465 软件说明独立窗口 */
  showGuideWindow,
  closeGuideWindow,
  minimizeGuideWindow,
  pinGuideWindow,
  toggleGuideWindowMaximize,
  pushGuideMaximized,
  pushGuidePinned,
  getGuideWindow,
  broadcastAppearance
};
