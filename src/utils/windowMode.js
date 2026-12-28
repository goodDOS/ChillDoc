/**
 * 窗口模式判据（单一来源）。
 *
 * 同一个 dist/index.html 会被多种 BrowserWindow 加载，靠 URL hash 区分根组件：
 *   无 hash         → 主界面 App.vue
 *   #tray           → 托盘自绘弹窗 TrayMenu.vue
 *   #search         → 全局搜索独立窗口 SearchWindow.vue
 *   #guide          → 软件说明独立窗口 GuideWindow.vue
 *   （Beta.538：工具独立窗口 #tool 与站点预览窗 #site-preview 已随新形态删除，工具改为主窗内弹窗）
 *
 * 为什么放在 utils 而不是各组件自己读 location.hash：
 *   「当前是不是搜索窗口」会被 SearchPage 用来分流结果点击、被 SearchWindow 用来
 *   决定要不要取初始参数、被外观同步用来决定是否回推语言。三处各写一遍 hash 判断，
 *   加第四种窗口时必然漏改一处。这里给一份常量，各调用点只引用。
 *
 * ★ src/main.js 里 `isTray = location.hash === '#tray'` 是既有契约，
 *   standardize.test.mjs 明确锁住那一行字面量（防止托盘模式被误删），故保留不动；
 *   新增的 isSearch 走本模块的 WINDOW_MODE，不再叠第四份裸判断。
 *
 * ★ 读 typeof 而非直接 location.hash：本模块也会被纯 Node 守护测试动态 import，
 *   那里没有 DOM。缺 location 时按主窗口处理（'' → main），行为可预期。
 */
const rawHash = typeof location === 'undefined' ? '' : location.hash || '';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 新增 #guide 软件说明独立窗口：
 * 与 #tray/#search 同构的第四种模式。说明窗套用搜索窗框架（自绘标题栏 + WindowControls + 外观同步），
 * 独立成窗以便用户放在旁边一边看说明一边操作主程序。判据仍收敛在这一处，各调用点只引用。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 新增 #site-preview 网站导出站点预览独立窗口：
 *   与前几种模式同构（自绘标题栏 + WindowControls + 外观同步），判据仍收敛在这一处，各调用点只引用。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除 #site-preview 与 #tool 模式（站点预览窗/工具独立窗已移除，工具改主窗内弹窗） */
export const WINDOW_MODE =
  rawHash === '#tray'
    ? 'tray'
    : rawHash === '#search'
      ? 'search'
      : rawHash === '#guide'
        ? 'guide'
        : 'main';

/** 当前是否运行在「全局搜索独立窗口」里。 */
export const IS_SEARCH_WINDOW = WINDOW_MODE === 'search';

/** 当前是否运行在「软件说明独立窗口」里。 */
export const IS_GUIDE_WINDOW = WINDOW_MODE === 'guide';
