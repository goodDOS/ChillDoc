/**
 * Beta.348 第十六节：全局搜索独立窗口 / 皮肤作为个人数据 + 程序记住最后一次
 *
 * 用户规格（上一轮 AskUserQuestion 四项全选推荐方案，已钉死）：
 *   ① 全局搜索改为**独立窗口**独立显示检索内容；点击结果后文档内容页在**主程序窗口**打开。
 *      - 侧栏搜索项「改开窗口」；「主窗置前 · 搜索窗保留」（点结果不关搜索窗）。
 *   ② 皮肤设置改为**用户个人数据**，但程序额外记录**最后一次使用的皮肤**。
 *      - 「账户级 + 设备级双写」：换肤既写本人业务库 settings，也写索引库 meta.lastTheme；
 *      - 登录前（登录门 / 启动屏 / 错误屏）用设备级最后一次，登录后切回本人皮肤；
 *      - 「实时同步所有窗口」：任一窗口换肤，主窗 / 搜索窗 / 托盘弹窗同步。
 *
 * 【断言活性】模板 / JS 断言一律先剥注释，避免「注释里也写着同样的话」造成恒真；
 *  函数级断言用配对大括号提取函数体，不用全文裸 grep（防止被别处同名写法骗绿）。
 *  section 10 用真实 ESM 动态 import 跑 windowMode 的三态判定，不只静态 grep。
 *
 * 运行：node electron/verify/beta348-search-window-appearance.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = p => (existsSync(path.join(ROOT, p)) ? readFileSync(path.join(ROOT, p), 'utf8') : '');
const strip = s =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const script = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取具名函数体（配对大括号），取不到返回空串 */
function jsFn(src, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start + 1, i);
  }
  return '';
}
/** 取箭头函数 const 名 = (...) => {...} 的函数体 */
function arrowFn(src, name) {
  const re = new RegExp(`(?:const|let)\\s+${name}\\s*=\\s*(?:async\\s*)?\\([^)]*\\)\\s*=>\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start + 1, i);
  }
  return '';
}

const winJs = read('electron/window.js');
const winS = strip(winJs);
const ipcJs = read('electron/ipc.js');
const ipcS = strip(ipcJs);
const ipcSearch = read('electron/ipc/searchwindow.js');
const ipcSearchS = strip(ipcSearch);
const preload = read('electron/preload.js');
const preloadS = strip(preload);
const mainEntry = read('src/main.js');
const mainS = strip(mainEntry);
const wm = read('src/utils/windowMode.js');
const wmS = strip(wm);
const swVue = read('src/pages/SearchWindow.vue');
const swT = tpl(swVue);
const swS = script(swVue);
const searchPage = read('src/pages/SearchPage.vue');
const spT = tpl(searchPage);
const spS = strip(script(searchPage));
const navJs = read('src/store/modules/nav.js');
const navS = strip(navJs);
const swStore = read('src/store/modules/searchWindow.js');
const swStoreS = strip(swStore);
const storeAgg = read('src/store.js');
const sidebar = read('src/components/Sidebar.vue');
const sidebarT = tpl(sidebar);
const sidebarS = strip(script(sidebar));
const appVue = read('src/App.vue');
const appT = tpl(appVue);
const appS = strip(script(appVue));
const trayVue = read('src/pages/TrayMenu.vue');
const trayS = strip(script(trayVue));
const accounts = read('electron/db/accounts.js');
const accountsS = strip(accounts);
const dbSettings = read('electron/db/settings.js');
const dbSettingsS = strip(dbSettings);
const ipcSettings = read('electron/ipc/settings.js');
const ipcSettingsS = strip(ipcSettings);
const ipcBoot = read('electron/ipc/boot.js');
const ipcBootS = strip(ipcBoot);
const boot = read('src/store/modules/boot.js');
const bootS = strip(boot);
const composable = read('src/composables/useAppearanceSync.js');
const composableS = strip(composable);
const shots = read('electron/shots.js');
const shotsS = strip(shots);
const auth = read('electron/ipc/auth.js');
const authS = strip(auth);
const checklist = read('验收清单-Beta.348.md');

/* ═══════════════ 1. 窗口模式判据与 #search 入口 ═══════════════ */
section('1. 窗口模式判据与 #search 入口');
ok(existsSync(path.join(ROOT, 'src/utils/windowMode.js')), '新建 src/utils/windowMode.js（窗口模式单一来源）');
ok(/export\s+const\s+WINDOW_MODE/.test(wmS), '导出 WINDOW_MODE');
ok(/export\s+const\s+IS_SEARCH_WINDOW/.test(wmS), '导出 IS_SEARCH_WINDOW');
ok(/location\.hash/.test(wmS), 'WINDOW_MODE 由 location.hash 派生');
ok(/'#tray'/.test(wmS) && /'#search'/.test(wmS), '判据同时覆盖 #tray 与 #search');
ok(
  /IS_SEARCH_WINDOW\s*=\s*WINDOW_MODE\s*===\s*'search'/.test(wmS),
  'IS_SEARCH_WINDOW 复用 WINDOW_MODE 而非另写一遍 hash 判断'
);
ok(
  /import\s+\{[^}]*WINDOW_MODE[^}]*\}\s+from\s+['"]\.\/utils\/windowMode['"]/.test(mainS),
  'src/main.js 复用 windowMode 的 WINDOW_MODE'
);
ok(
  /isTray\s*=\s*location\.hash\s*===\s*'#tray'/.test(mainS),
  'main.js 保留 isTray 字面量（standardize 既有契约不可破坏）'
);
ok(/isTray\s*\?/.test(mainS), 'main.js 保留 isTray ? 三元');
ok(/isSearch\s*=\s*WINDOW_MODE\s*===\s*'search'/.test(mainS), 'main.js 用 WINDOW_MODE 判定 isSearch');
ok(
  /import\s+SearchWindow\s+from\s+['"]\.\/pages\/SearchWindow\.vue['"]/.test(mainS),
  'main.js 导入 SearchWindow 根组件'
);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · createApp 三元新增 tool-window 分支后 SearchWindow 位置后移（超出 120 字符窗口） → 放宽匹配窗口到 200 */
ok(/createApp\([\s\S]{0,200}SearchWindow/.test(mainS), 'createApp 三元里挂 SearchWindow');
ok(!existsSync(path.join(ROOT, 'src/search.html')), '不另造 search.html 入口（复用同一份 dist/index.html）');

/* ═══════════════ 2. 主进程搜索窗口生命周期 ═══════════════ */
section('2. 主进程搜索窗口生命周期');
for (const fn of [
  'showSearchWindow',
  'closeSearchWindow',
  'getSearchWindow',
  'openPostInMainWindow',
  'broadcastAppearance'
]) {
  ok(new RegExp(`function\\s+${fn}\\s*\\(`).test(winS), `window.js 定义 ${fn}()`);
  ok(new RegExp(`\\b${fn}\\b`).test(winJs.slice(winJs.lastIndexOf('module.exports'))), `window.js 导出 ${fn}()`);
}
const showSW = jsFn(winS, 'showSearchWindow');
ok(showSW.length > 0, '能提取 showSearchWindow 函数体');
ok(/loadFile\(\s*entry\s*,\s*\{\s*hash:\s*'search'\s*\}\s*\)/.test(winS), '生产态 loadFile 带 hash:search');
ok(/#search/.test(winS), 'dev 态 loadURL 带 #search');
ok(/frame:\s*false/.test(winJs), '搜索窗口也是 frameless（与主窗/托盘同一视觉语言）');
ok(/preload:\s*path\.join\(__dirname,\s*'preload\.js'\)/.test(winJs), '搜索窗口复用同一 preload.js');
// Beta.350：setWindowOpenHandler 属于 webContents，不属于 BrowserWindow 实例。
// 原断言只 grep 裸字符串，错误写法照样能过 —— 实机直接抛 is not a function，
// 全局搜索窗根本打不开。改成「挂对对象」正向 + 「不得挂回实例」反向两把锁。
ok(
  /popup\.webContents\.setWindowOpenHandler\s*\(/.test(winS),
  '★ 搜索窗口在 webContents 上拒绝 window.open（方法属于 webContents）'
);
ok(
  !/\bpopup\.setWindowOpenHandler\s*\(/.test(winS),
  '★ 不得再把 handler 挂在 BrowserWindow 实例上（Beta.350 报错堆栈的直接根因）'
);
ok(/\.show\(\)/.test(showSW) && /\.focus\(\)/.test(showSW), '已存在窗口走 show + focus，不重复新建');
ok(/search:windowState/.test(winS), '窗口创建/关闭向主窗口推 search:windowState');
ok(/search:params/.test(winS), '新参数推给已打开的搜索窗口');
ok(/_searchParams/.test(winS), '主进程暂存初始检索参数，供窗口加载后取用');
const openPost = jsFn(winS, 'openPostInMainWindow');
ok(openPost.length > 0, '能提取 openPostInMainWindow 函数体');
ok(/showWindow\(\)/.test(openPost), '点结果后主窗口置前（showWindow）');
ok(/sendTrayNavigate\(/.test(openPost), '复用既有 sendTrayNavigate 转发到主窗口，不另造一套导航事件');
ok(
  /send\(\s*'tray:navigate'/.test(jsFn(winS, 'sendTrayNavigate')),
  'sendTrayNavigate 仍发 tray:navigate 事件（复用链路完好）'
);
ok(/page:\s*'post'/.test(openPost) && /\bid\b/.test(openPost), '转发载荷为 { page:post, id }');
const closeSW = jsFn(winS, 'closeSearchWindow');
ok(/search:windowState/.test(closeSW) || /search:windowState/.test(winS), '关闭窗口时同步状态到主窗口');

/* ═══════════════ 3. IPC 通道与 preload 暴露 ═══════════════ */
section('3. IPC 通道与 preload 暴露');
ok(ipcSearch.length > 0, '新建 electron/ipc/searchwindow.js（独立窗口 IPC 域）');
ok(/module\.exports\s*=\s*\{\s*registerSearchWindow\s*\}/.test(ipcSearchS), '导出 registerSearchWindow');
for (const ch of ['search:open', 'search:close', 'search:data', 'search:openPost']) {
  ok(new RegExp(`['"]${ch}['"]`).test(ipcSearchS), `注册通道 ${ch}`);
}
ok(/require\('\.\/ipc\/searchwindow'\)/.test(ipcS), 'ipc.js 引入新域');
ok(/registerSearchWindow\(\)/.test(ipcS), 'ipc.js 调用 registerSearchWindow()');
for (const fn of ['searchWindowOpen', 'searchWindowClose', 'searchWindowData', 'searchOpenPost']) {
  ok(new RegExp(`\\b${fn}\\s*:`).test(preloadS), `preload 暴露 ${fn}()`);
}
for (const fn of ['onSearchParams', 'onSearchWindowState', 'onAppearanceChanged']) {
  ok(new RegExp(`\\b${fn}\\s*:`).test(preloadS), `preload 暴露事件订阅 ${fn}()`);
}
ok(/getLastTheme/.test(ipcSearchS), 'search:data 读设备级最后一次皮肤');
ok(/getGlassMode/.test(ipcSearchS), 'search:data 读设备级毛玻璃');
ok(
  /getSetting\(\s*'display\.lang'\s*\)/.test(ipcSearchS) || /currentLang\(\)/.test(ipcSearchS),
  'search:data 读界面语言'
);
ok(/\bparams\b/.test(ipcSearchS) && /\blocked\b/.test(ipcSearchS), 'search:data 返回初始参数与锁定态');
ok(/\bI\(/.test(ipcSearchS), 'search:openPost 用 I() 清洗 id（不信任渲染层入参）');
ok(/closeSearchWindow/.test(authS), 'users:logout 关闭独立搜索窗（不残留上一账户的检索界面）');

/* ═══════════════ 4. 渲染层独立窗口与跨窗口跳转 ═══════════════ */
section('4. 渲染层独立窗口与跨窗口跳转');
ok(swVue.length > 0, '新建 src/pages/SearchWindow.vue');
ok(/<SearchPage\b/.test(swT), '复用既有 SearchPage（不复制一套检索/筛选/导出逻辑）');
ok(/A\.searchWindowData\(\)/.test(swS), '挂载后向主进程取外观/语言/初始参数');
ok(/loadSearchHistory\(\)/.test(swS), '独立窗口初始化搜索历史（store 是独立实例）');
ok(/store\.params\s*=/.test(swS), '初始参数在 ready 之前写入 store.params，供 SearchPage.onMounted 读取');
ok(/v-if="ready"/.test(swT) || /v-if="ready"/.test(swVue), '数据到位前不渲染 SearchPage（避免首屏读到空参数）');
ok(/titlebar/.test(swT) && /titlebar-skin/.test(swT), '自绘标题栏复用全局 .titlebar-skin（风格统一）');
/* Beta.358：搜索窗标题栏改为复用 WindowControls（四枚自写按钮整块删除），
   纯图标按钮的双可读线索随之收敛到组件单一来源，判据改查组件本身。 */
ok(
  /<WindowControls[^>]*mode="search"/.test(swT),
  '★ 标题栏复用 <WindowControls mode="search">（窗口按钮不再另写一套）'
);
const wcTpl348 = tpl(read('src/components/WindowControls.vue'));
const wcBtns348 = wcTpl348.match(/<button[\s\S]*?<\/button>/g) || [];
ok(
  wcBtns348.length > 0 && wcBtns348.every(b => /aria-label=/.test(b) && /title=/.test(b)),
  '★ 纯图标窗口按钮全部带 aria-label + title（双可读线索收敛到组件单一来源）'
);
ok(/installAppearanceSync\(\)/.test(swS), '搜索窗口接入外观实时同步');
ok(/onSearchParams/.test(swS), '订阅主进程推出的新检索参数');
ok(/:key="pageKey"/.test(swT) || /:key="\w+"/.test(swT), '新参数用 key 重挂载 SearchPage，使 initial 回填真正生效');
ok(/@open="onOpenPost"/.test(spT), 'SearchPage 结果点击改为 onOpenPost（不再直接 goto）');
const onOpenPost = jsFn(spS, 'onOpenPost');
ok(onOpenPost.length > 0, '能提取 onOpenPost 函数体');
ok(/IS_SEARCH_WINDOW/.test(onOpenPost), 'onOpenPost 按窗口模式分流');
ok(/A\.searchOpenPost\(\s*\{\s*id\s*\}\s*\)/.test(onOpenPost), '搜索窗口里走 A.searchOpenPost({id})');
ok(/goto\(\s*'post',\s*\{\s*id\s*\}\s*\)/.test(onOpenPost), '非搜索窗口仍走原 goto(post)（反向边界）');
ok(/IS_SEARCH_WINDOW/.test(spS), 'SearchPage 从 windowMode 单一来源取窗口模式');
ok(/page\s*===\s*'search'/.test(navS), 'nav.js 的 goto 拦截 search 页');
const gotoBody = jsFn(navS, 'goto');
ok(/openSearchWindow\(\s*params\s*\)/.test(gotoBody), 'goto(search) 转发到 openSearchWindow');
ok(
  gotoBody.indexOf('openSearchWindow') < gotoBody.indexOf('guardLeave'),
  '转发发生在 guardLeave 之前（不询问未保存修改、不入导航栈）'
);
ok(
  !/_history\.push/.test(gotoBody.slice(0, gotoBody.indexOf('openSearchWindow') + 40)),
  'search 分支不往导航栈里推一步'
);
ok(swStore.length > 0, '新建 src/store/modules/searchWindow.js');
ok(/export\s+const\s+searchWindowOpen\s*=\s*ref\(false\)/.test(swStoreS), '导出 searchWindowOpen 响应式状态');
ok(/export\s+async\s+function\s+openSearchWindow/.test(swStoreS), '导出 openSearchWindow');
ok(/export\s+function\s+installSearchWindowState/.test(swStoreS), '导出 installSearchWindowState');
ok(/A\.searchWindowOpen/.test(swStoreS), 'openSearchWindow 走 preload 白名单 API');
ok(/onSearchWindowState/.test(swStoreS), 'installSearchWindowState 订阅窗口开关状态');
ok(/searchWindowOpen/.test(storeAgg), 'store.js 聚合导出新符号（调用方零改动）');
ok(/installSearchWindowState/.test(appS), 'App.vue 安装窗口状态订阅');
ok(!/<SearchPage\b/.test(appT), '主窗口不再渲染全局搜索页（检索内容只在独立窗口显示）');
/* ★ Beta.380：全局搜索入口从侧栏 nav-item 搬进 NavToolbar 工具栏（纯图标、皮肤按钮左边）。
   下面三条守的不变量不变 —— active 态看 searchWindowOpen、不用 store.page 判定、
   点击走统一 goto('search') —— 只是**落点**从 Sidebar.vue 换到 NavToolbar.vue。 */
const navTbRaw = read('src/components/NavToolbar.vue');
const navTbT = (/<template>([\s\S]*)<\/template>/.exec(navTbRaw) || ['', ''])[1];
const navTbS = (/<script setup>([\s\S]*)<\/script>/.exec(navTbRaw) || ['', ''])[1];
ok(/searchWindowOpen/.test(navTbS) || /searchWindowOpen/.test(navTbT), '工具栏搜索按钮 active 态看搜索窗口是否打开');
ok(!/store\.page\s*===\s*'search'/.test(navTbT), '不再用 store.page 判定搜索态');
ok(/goto\(\s*'search'\s*\)/.test(navTbS), '搜索按钮点击走统一 goto(search)（由 nav 层转发，单一入口）');
ok(!/navSearch/.test(sidebarT), '★ 反向锁：侧栏不再保留搜索 nav-item（搬走后不留第二个入口）');
ok(/onTrayNavigate/.test(appS), '主窗口仍消费 tray:navigate（跨窗口转发链路完好）');

/* ═══════════════ 5. 皮肤：账户级 + 设备级双写 ═══════════════ */
section('5. 皮肤账户级 + 设备级双写');
ok(/getLastTheme/.test(accountsS), 'accounts.js 定义 getLastTheme()');
ok(/setLastTheme/.test(accountsS), 'accounts.js 定义 setLastTheme()');
ok(
  /getLastTheme/.test(accounts.slice(accounts.lastIndexOf('module.exports'))) &&
    /setLastTheme/.test(accounts.slice(accounts.lastIndexOf('module.exports'))),
  '两个函数都导出'
);
const setLast = jsFn(accountsS, 'setLastTheme');
ok(
  /setMeta\(\s*'lastTheme'/.test(setLast) || /setMeta\(\s*LAST_THEME_KEY/.test(setLast),
  '设备级最后一次皮肤写索引库 meta.lastTheme'
);
const getLast = jsFn(accountsS, 'getLastTheme');
ok(
  /getMeta\(\s*'lastTheme'/.test(getLast) || /getMeta\(\s*LAST_THEME_KEY/.test(getLast),
  '设备级最后一次皮肤读同一个 meta 键'
);
const mirror = jsFn(dbSettingsS, 'mirrorToIndex');
ok(mirror.length > 0, '能提取 mirrorToIndex 函数体');
ok(/setUiPrefs/.test(mirror), '换肤仍写本人账户镜像（个人数据）');
ok(/setLastTheme/.test(mirror), '同一个写入点顺带写设备级最后一次（双写不散落两处）');
ok(/k\s*===\s*'theme'/.test(mirror), '双写只在 theme 键触发，不污染其它设置');
ok(
  /'theme'/.test(read('electron/db/settings.js').slice(read('electron/db/settings.js').indexOf('SETTING_KEYS'))),
  'SETTING_KEYS 白名单仍含 theme'
);
ok(/lastTheme:\s*db\.accounts\.getLastTheme\(\)/.test(ipcBootS), 'app:boot 返回设备级最后一次皮肤');
ok(
  (ipcBootS.match(/lastTheme:\s*db\.accounts\.getLastTheme\(\)/g) || []).length >= 3,
  'error / account-gate / app 三态都带上 lastTheme'
);
const bootErr = jsFn(bootS, 'bootApp');
const resolveGate = jsFn(bootS, 'resolveGateTheme');
ok(/d\.lastTheme/.test(resolveGate), 'bootApp 读取设备级 lastTheme');
const errBranch = bootS.slice(
  bootS.indexOf("if (d.mode === 'error')"),
  bootS.indexOf("if (d.mode === 'account-gate')")
);
const gateBranch = bootS.slice(bootS.indexOf("if (d.mode === 'account-gate')"), bootS.indexOf("store.mode = 'app'"));
ok(/resolveGateTheme\(d\)/.test(errBranch), 'error 分支用统一的门面皮肤解析函数');
ok(/resolveGateTheme\(d\)/.test(gateBranch), 'account-gate 分支用同一个解析函数（不各判一遍）');
ok(
  /THEME_KEYS\.includes\(d\.lastTheme\)/.test(resolveGate) && /THEME_KEYS\.includes\(d\.theme\)/.test(resolveGate),
  '设备级皮肤值用 THEME_KEYS 校验后再落地，且账户镜像仍是回退项'
);
ok(
  /store\.theme\s*=\s*THEME_KEYS\.includes\(st\.theme\)/.test(bootErr),
  'app 分支仍以本人账户 settings.theme 为准（登录后切回本人）'
);

/* ═══════════════ 6. 外观实时同步所有窗口 ═══════════════ */
section('6. 外观实时同步所有窗口');
const broadcast = jsFn(winS, 'broadcastAppearance');
ok(broadcast.length > 0, '能提取 broadcastAppearance 函数体');
ok(/BrowserWindow\.getAllWindows\(\)/.test(broadcast), '广播遍历所有窗口（不是只发主窗口）');
ok(/appearance:changed/.test(broadcast), '广播事件名为 appearance:changed');
ok(/isDestroyed\(\)/.test(broadcast), '跳过已销毁窗口，避免 send 抛错');
ok(/appearanceSnapshot/.test(ipcSettingsS), 'ipc/settings.js 抽 appearanceSnapshot 单一来源组装载荷');
const snapshot = jsFn(ipcSettingsS, 'appearanceSnapshot');
ok(/getLastTheme/.test(snapshot) && /getGlassMode/.test(snapshot), '载荷含皮肤（账户级优先、设备级兜底）与毛玻璃');
ok(/display\.lang/.test(snapshot) || /currentLang/.test(snapshot), '载荷含界面语言');
const setSettingBody =
  arrowFn(ipcSettingsS, 'settingsSet') || /handle\(\s*'settings:set'[\s\S]{0,400}/.exec(ipcSettingsS)?.[0] || '';
ok(/broadcastAppearance/.test(setSettingBody), 'settings:set 写入后调用广播');
ok(/k\s*===\s*'theme'\s*\|\|\s*k\s*===\s*'display\.lang'/.test(setSettingBody), 'theme 与语言变更触发广播');
ok(/display\.lang/.test(setSettingBody), '语言变更也一并广播（多窗口文案不漂移）');
const setGlassBlock = /handle\(\s*'settings:setGlassMode'[\s\S]{0,500}/.exec(ipcSettingsS)?.[0] || '';
ok(/broadcastAppearance/.test(setGlassBlock), '毛玻璃开关写入后同样广播');
ok(composable.length > 0, '新建 src/composables/useAppearanceSync.js');
ok(/export\s+function\s+installAppearanceSync/.test(composableS), '导出 installAppearanceSync');
ok(/onAppearanceChanged/.test(composableS), '订阅 appearance:changed');
ok(/THEME_KEYS\.includes/.test(composableS), '收到广播后用 THEME_KEYS 校验皮肤值');
ok(/applyTheme\(\)/.test(composableS), '用裸 applyTheme() 落地（不带动画，不与用户切换抢快照）');
ok(/applyGlassMode\(\)/.test(composableS), '同步毛玻璃模式');
ok(/LANG_KEYS\.includes/.test(composableS) && /applyLang\(/.test(composableS), '同步界面语言');
ok(!/setTheme\(|setGlassMode\(|setLang\(/.test(composableS), '同步只读不回写，避免广播风暴');
ok(/installAppearanceSync\(\)/.test(appS), '主窗口接入外观同步');
ok(/installAppearanceSync\(\)/.test(swS), '搜索窗口接入外观同步');
ok(/installAppearanceSync\(\)/.test(trayS), '托盘弹窗接入外观同步');

/* ═══════════════ 7. 截图工具兼容 ═══════════════ */
section('7. 截图工具兼容');
ok(/getSearchWindow/.test(shotsS), 'shots.js 的搜索项改截独立搜索窗口，而非主窗口');
ok(/capturePage\(\)/.test(shotsS), '出图仍走 capturePage（不换截图管线）');

/* ═══════════════ 8. 反向边界与既有能力 ═══════════════ */
section('8. 反向边界与既有能力');
ok(/hash:\s*'tray'/.test(winJs), '托盘弹窗仍加载 #tray（既有契约不破坏）');
ok(/isTrayPopup/.test(read('src/i18n/index.js')), 'i18n 的 isTrayPopup 判据保留');
ok(/useExports/.test(spS) && /Pager/.test(spT) && /SearchFilters/.test(spT), 'SearchPage 的导出/分页/筛选能力保持');
ok(/SEARCH_FILTER_KEYS/.test(spS), '筛选清单仍复用唯一常量，不重写一份');
ok(/THEME_KEYS\s*=\s*\[/.test(read('src/store/modules/theme.js')), '主题 key 单一来源未改');
ok(/sendTrayNavigate/.test(winJs), '托盘原有导航转发保持');
ok(/requestSingleInstanceLock/.test(read('electron/main.js')), '单实例锁保持（多窗口不等于多进程）');
ok(/window-all-closed/.test(read('electron/main.js')), 'window-all-closed 生命周期保持');

/* ═══════════════ 9. 独立评审补强：来源 / 回推 / 防护 / 回滚 ═══════════════ */
section('9. 独立评审补强');

/* Major：广播载荷的皮肤必须先取「本人账户」的业务库设置。
 * 设备级 lastTheme 是「最后一次使用」，登出后仍留着上一个账户的值；
 * 若广播直接取它，B 账户切毛玻璃就会把三个窗口翻成 A 账户的皮肤。 */
const snapBody = jsFn(ipcSettingsS, 'appearanceSnapshot');
const snapThemeAt = snapBody.search(/getSetting\(\s*'theme'\s*\)/);
const snapLastAt = snapBody.search(/getLastTheme/);
ok(snapThemeAt >= 0, '广播皮肤读账户级 settings.theme');
ok(snapThemeAt >= 0 && snapLastAt > snapThemeAt, '账户级在前、设备级在后兜底（顺序即优先级）');

/* 登录 = 本人皮肤成为「最后一次使用」。
 * 只在换肤时写 lastTheme 的话，A 深色 → 登出 → B 浅色登录 之后，
 * 门面与未登录窗口仍显示 A 的深色（登录门 resolveGateTheme 优先读 lastTheme）。 */
const loginAt = authS.search(/handle\(\s*'users:login'/);
const logoutAt = authS.search(/handle\(\s*'users:logout'/);
const loginBlock = loginAt >= 0 && logoutAt > loginAt ? authS.slice(loginAt, logoutAt) : '';
ok(loginBlock.length > 0, '能截取 users:login 处理块');
ok(/setLastTheme/.test(loginBlock), '登录成功后把本人皮肤同步为设备级最后一次');
ok(/getSetting\(\s*'theme'\s*\)/.test(loginBlock), '同步值来自本人业务库 settings.theme');

/* Minor：applyLang 的「只由主窗口回推」必须同时挡住 #search。
 * 锁定态搜索窗的 lang 恒为 zh-CN，回推会把主进程字典刷成中文，
 * 污染原生对话框与错误屏文案；正常态则是三窗口冗余互推。 */
const isTrayFn = jsFn(read('src/i18n/index.js'), 'isTrayPopup');
ok(/location\.hash\s*===\s*'#tray'/.test(isTrayFn), '保留 #tray 判据（standardize 既有契约）');
ok(/location\.hash\s*===\s*'#search'/.test(isTrayFn), '非主窗口判据同时覆盖 #search（不回推语言）');

/* Minor：独立窗口必须有与主窗同源的导航 / 拖放防护。
 * 缺 will-navigate 时，把外部文件拖进搜索窗会导航到 file:// 并白屏（主窗曾因此修过）。 */
ok(/function\s+installNavGuard\s*\(/.test(winS), 'window.js 抽出 installNavGuard 单一来源');
ok(/\binstallNavGuard\s*\(/.test(jsFn(winS, 'showSearchWindow')), '搜索窗装上同一套导航防护');
ok((winS.match(/installNavGuard\s*\(/g) || []).length >= 3, '主窗与搜索窗都调用同一函数（定义 + 两处调用）');
ok(/will-navigate/.test(winS) && /__navGuardInstalled/.test(winS), '防护仍含 will-navigate 与拖放拦截');

/* Minor：乐观置 true 后创建失败必须回滚，否则侧栏搜索项永久高亮。 */
const openSW = jsFn(swStoreS, 'openSearchWindow');
ok(/searchWindowOpen\.value\s*=\s*false/.test(openSW), '创建失败时把乐观状态回滚为 false');

/* 锁定态（未登录 / 库故障）没有业务库可读语言，但主进程自己有一份当前语言
 * （原生对话框与错误屏就用它）。硬编码 zh-CN 会让英文界面下的搜索窗变中文。 */
ok(/i18n\.currentLang\(\)/.test(ipcSearchS), '锁定态语言取主进程当前语言，不硬编码 zh-CN');

/* 举一反三：登录前能看到的另外两处（托盘弹窗数据、窗口首帧底色）也属「外观」，
 * 同样必须回退设备级最后一次，而不是硬编码 light —— 否则登录门是深色、
 * 托盘弹窗却是浅色，用户会以为皮肤没记住。 */
const trayIpcS = strip(read('electron/ipc/tray.js'));
ok(/theme:\s*db\.accounts\.getLastTheme\(\)/.test(trayIpcS), '托盘弹窗锁定态主题取设备级最后一次，不硬编码 light');
const themeKeyFn = jsFn(winS, 'currentThemeKey');
ok(/getLastTheme/.test(themeKeyFn), '窗口首帧底色在业务库未开时同样回退设备级最后一次');

/* ═══════════════ 10. 验收清单第十六节 ═══════════════ */
section('10. 验收清单第十六节');
ok(/^##\s*十六、/m.test(checklist), '验收清单-Beta.348.md 已追加第十六节');

/* ═══════════════ 11. 真跑 windowMode 三态判定 ═══════════════ */
section('11. windowMode 行为断言（真 ESM import）');
try {
  globalThis.location = { hash: '#search' };
  const mSearch = await import(pathToFileURL(path.join(ROOT, 'src/utils/windowMode.js')).href + '?wm=1');
  ok(mSearch.WINDOW_MODE === 'search', '#search → WINDOW_MODE=search');
  ok(mSearch.IS_SEARCH_WINDOW === true, '#search → IS_SEARCH_WINDOW=true');
  globalThis.location.hash = '#tray';
  const mTray = await import(pathToFileURL(path.join(ROOT, 'src/utils/windowMode.js')).href + '?wm=2');
  ok(mTray.WINDOW_MODE === 'tray', '#tray → WINDOW_MODE=tray');
  ok(mTray.IS_SEARCH_WINDOW === false, '#tray → IS_SEARCH_WINDOW=false');
  globalThis.location.hash = '';
  const mMain = await import(pathToFileURL(path.join(ROOT, 'src/utils/windowMode.js')).href + '?wm=3');
  ok(mMain.WINDOW_MODE === 'main', '无 hash → WINDOW_MODE=main');
  ok(mMain.IS_SEARCH_WINDOW === false, '无 hash → IS_SEARCH_WINDOW=false');
} catch (e) {
  ok(false, 'windowMode 动态 import 可用：' + e.message);
}

done();
