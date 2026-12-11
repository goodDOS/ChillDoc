/**
 * Beta.357 主窗从任务栏弹出白屏 + 搜索窗高度 720 / 最大化两态按钮 契约测试
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（两项）】
 *   1. 「为什么主窗口从任务栏弹出时的动画是白屏，动画结束后才显示界面内容」
 *   2. 「全局搜索窗口高度改为 720，在窗口栏关闭按钮左侧加入放大按钮」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 白屏场景 = 「两种都有」→ 主进程链路（最小化还原）＋ 渲染层链路（启动/打开首帧）一起修
 *   q-1 放大按钮 = 「窗口最大化/还原（两态）」→ 与置顶同款两态按钮、真实态回推
 *   默认：按钮顺序 置顶 → 最小化 → 放大 → 关闭（放大紧邻关闭左侧）；宽度仍 760，MIN 不动
 *
 * 【根因（源码已核实，不是猜测）】
 *   ① 主进程：全仓零命中 disable-backgrounding-occluded-windows / setBackgroundThrottling。
 *      Chromium 在窗口最小化/被遮挡时后台化 renderer、停止提交帧；Windows DWM 还原动画
 *      那 0.2~0.4s 只显示 backgroundColor（TRAY_BG 浅色系 #f4f5f7，接近白），动画结束
 *      renderer 恢复绘制才出现界面。标准解法 = 三条 Chromium 开关 + setBackgroundThrottling(false)，
 *      且主窗与搜索窗是同类独立窗口，必须一并覆盖（举一反三）。
 *   ② 渲染层：base.css @keyframes app-fade-in 的 from 是 opacity:0，配合 backwards 让首帧
 *      整屏透明、只露 body 浅灰白底，0.36s 淡入结束才看到内容。
 *      ★ 不可删动画（theme-transition.test.mjs:537 硬锁声明 + 用户 2026-11-05 要「恢复开屏动画」）；
 *      ★ 不可加 transform（.app-shell 有 fixed 后代，Beta.356 刚修过 transform 改包含块的坑）。
 *      ⇒ 最小正解：只把 from 的 opacity:0 提到 0.72，首帧即有可见内容，声明与 to 一字不改。
 *
 * 【断言活性】负向锁跑在剥注释文本上；§2 的 keyframes 用独立正则取 from/to 块，
 *   避免把注释里的「opacity: 0」字面量当成生效声明误报。
 *
 * 运行：node electron/verify/beta357-window-restore-maximize.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥 CSS/JS 块注释 + HTML 注释 + // 行注释（负向断言必须跑在剥注释文本上） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const tplOf = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};

const mainJs = strip(read('electron/main.js'));
const winJs = strip(read('electron/window.js'));
const baseCss = strip(read('src/styles/base.css'));
const swRaw = read('src/pages/SearchWindow.vue');
const swTpl = tplOf(swRaw);
const swCode = strip(swRaw);
const ipcJs = strip(read('electron/ipc/searchwindow.js'));
const preloadJs = strip(read('electron/preload.js'));
const genIcons = strip(read('scripts/gen-icons.mjs'));
const iconSrc = read('src/components/icon-antd.js');
const runTests = read('scripts/run-tests.mjs');
const beta356 = read('electron/verify/beta356-search-window-ui.test.mjs');

/* ============ 1. 主进程：最小化/还原白屏链路（含举一反三） ============ */
section('1. 主进程白屏：三条 Chromium 开关 + 主窗与搜索窗都禁后台节流');
{
  const switches = [
    'disable-backgrounding-occluded-windows',
    'disable-renderer-backgrounding',
    'disable-background-timer-throttling'
  ];
  for (const s of switches) {
    ok(
      new RegExp(`app\\.commandLine\\.appendSwitch\\(['"]${s}['"]\\)`).test(mainJs),
      `★ electron/main.js 注册 ${s}（renderer 后台化是还原动画白屏的根因）`
    );
  }
  const idxReady = mainJs.indexOf('app.whenReady()');
  const idxSwitch = [...mainJs.matchAll(/app\.commandLine\.appendSwitch\(/g)].map(m => m.index);
  ok(
    idxReady > 0 && idxSwitch.length >= 3 && idxSwitch.every(i => i < idxReady),
    '★ 三条开关都在 app.whenReady() 之前注册（Chromium 启动参数必须在 ready 前给）'
  );

  const throttleCount = (winJs.match(/setBackgroundThrottling\(false\)/g) || []).length;
  ok(
    throttleCount >= 2,
    `★ window.js 至少两处 setBackgroundThrottling(false)（主窗 + 搜索窗，同类一并覆盖；实得 ${throttleCount}）`
  );
  ok(
    /createWindow[\s\S]{0,2000}setBackgroundThrottling\(false\)/.test(winJs),
    '★ 主窗 createWindow 链路里禁节流（不是只给某个弹窗做）'
  );
  ok(
    /showSearchWindow[\s\S]{0,1400}setBackgroundThrottling\(false\)/.test(winJs),
    '★ 搜索窗 showSearchWindow 链路里也禁节流（举一反三：同类独立窗口同根因）'
  );
}

/* ============ 2. 渲染层：首帧不再整屏透明留白 ============ */
section('2. 渲染层首帧：app-fade-in 的 from 不再 opacity:0，动画声明原样保留');
{
  const fromM = /@keyframes\s+app-fade-in\s*\{[\s\S]*?from\s*\{([^}]*)\}/.exec(baseCss);
  const toM = /@keyframes\s+app-fade-in\s*\{[\s\S]*?to\s*\{([^}]*)\}/.exec(baseCss);
  const fromBody = fromM ? fromM[1] : '';
  const toBody = toM ? toM[1] : '';
  ok(fromM !== null && toM !== null, '（依据）找到 @keyframes app-fade-in 的 from / to 块');
  ok(/opacity:\s*0\.72/.test(fromBody), '★ from 改为 opacity:0.72（首帧即能看见界面内容，不再整屏透明露白底）');
  ok(!/opacity:\s*0(?:\s|;|$)/.test(fromBody), '★ 反向锁：from 不得是 opacity:0（backwards 下这就是白屏首帧）');
  ok(/opacity:\s*1/.test(toBody), '（能力不丢）to 仍是 opacity:1，淡入完整收口');
  ok(
    !/transform/.test(fromBody),
    '★ 反向锁：from 不得加 transform（.app-shell 有 fixed 后代，transform 会改其包含块）'
  );
  ok(
    /animation:\s*app-fade-in 0\.36s ease-out backwards;/.test(baseCss) &&
      /animation:\s*app-fade-in 0\.36s ease-out backwards;/.test(strip(read('src/App.vue'))),
    '（保留）base.css 与 App.vue 的开屏动画声明一字未改（theme-transition 断言不动）'
  );
}

/* ============ 3. 搜索窗高度 720，宽度与 MIN 保持 ============ */
section('3. 搜索窗：高度 600 → 720，宽度 760 / MIN 680×460 不动');
{
  const num = name => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(\\d+)`).exec(winJs);
    return m ? Number(m[1]) : -1;
  };
  ok(num('SEARCH_W') === 760, `★ SEARCH_W 仍 760（用户只改高度；实得 ${num('SEARCH_W')}）`);
  ok(num('SEARCH_H') === 720, `★ SEARCH_H = 720（原 600；实得 ${num('SEARCH_H')}）`);
  ok(num('SEARCH_MIN_W') === 680, `（保持）SEARCH_MIN_W 仍 680（实得 ${num('SEARCH_MIN_W')}）`);
  ok(num('SEARCH_MIN_H') === 460, `（保持）SEARCH_MIN_H 仍 460（实得 ${num('SEARCH_MIN_H')}）`);
  ok(num('SEARCH_MIN_H') < num('SEARCH_H'), '（依据）MIN_H 仍小于默认高度，窗口可再缩一点');
}

/* ============ 4. 窗口控制按钮：四枚定义收敛到 WindowControls（Beta.358） ============ */
section('4. 窗口按钮：置顶 → 最小化 → 放大 → 关闭（改查组件单一来源）');
{
  const wcTpl357 = tplOf(read('src/components/WindowControls.vue'));
  const iPin = wcTpl357.search(/v-if="showPin"/);
  const iMin = wcTpl357.search(/name="minus"/);
  const iMax = wcTpl357.search(/win-maximize/);
  const iClose = wcTpl357.search(/class="win-btn close"/);
  ok(
    iPin >= 0 && iMin >= 0 && iMax >= 0 && iClose >= 0 && iPin < iMin && iMin < iMax && iMax < iClose,
    '★ 顺序 置顶 → 最小化 → 放大 → 关闭（放大在关闭按钮左侧，用户字面）'
  );
  const wcBtns357 = wcTpl357.match(/<button[\s\S]*?<\/button>/g) || [];
  ok(
    wcBtns357.length > 0 &&
      wcBtns357.every(b => /class="win-btn/.test(b) && /:aria-label=/.test(b) && /:title=/.test(b)),
    '★ 四枚都复用 .win-btn + aria-label/title 双线索（同类控件不各写一套）'
  );
  ok(
    /maximized\s*\?\s*'win-restore'\s*:\s*'win-maximize'/.test(wcTpl357),
    '★ 放大按钮两态图标 win-maximize（□）↔ win-restore（❐）（与置顶两态同款）'
  );
  ok(/:class="\{[^}]*maximized[^}]*\}"/.test(wcTpl357), '★ 放大态有与置顶态同款的强调 class（当前状态一眼可见）');
}

/* ============ 5. 最大化链路五环 + 图标 + 12 语 i18n ============ */
section('5. 最大化/还原：主进程 → IPC → preload → 渲染层 → 图标 → i18n');
{
  ok(
    /function toggleSearchWindowMaximize/.test(winJs),
    '★ window.js 提供 toggleSearchWindowMaximize（两态切换单一入口）'
  );
  ok(
    /\.isMaximized\(\)/.test(winJs) && /\.unmaximize\(\)/.test(winJs) && /\.maximize\(\)/.test(winJs),
    '★ 两态由 isMaximized/unmaximize/maximize 真实窗口态决定，不本地猜测'
  );
  ok(
    /popup\.on\('maximize'/.test(winJs) && /popup\.on\('unmaximize'/.test(winJs),
    '★ 主进程监听 maximize/unmaximize 事件回推（系统侧改态也能同步按钮）'
  );
  ok(
    /search:maximized/.test(winJs) && /\.send\('search:maximized'/.test(winJs),
    '★ 真实态经 search:maximized 回推渲染层（与置顶 pushSearchPinned 同口径）'
  );
  ok(
    /toggleSearchWindowMaximize/.test(winJs.split('module.exports')[1] || ''),
    '★ 新函数已导出到 module.exports（否则 IPC 拿到 undefined）'
  );

  ok(/handle\(\s*['"]search:maximize['"]/.test(ipcJs), '★ IPC 注册 search:maximize（noLockGuard，与其它窗口控制同款）');
  ok(
    /searchWindowMaximize:/.test(preloadJs) && /onSearchMaximized:/.test(preloadJs),
    '★ preload 暴露 searchWindowMaximize + onSearchMaximized'
  );

  const ctl357 = strip(read('src/composables/useWindowControls.js'));
  ok(
    /A\.onSearchMaximized/.test(ctl357) && /A\.searchWindowMaximize/.test(ctl357),
    '★ 真实态回推订阅 + 放大动作上移 useWindowControls 单一来源（SearchWindow 不再自写）'
  );
  ok(
    /<WindowControls[^>]*mode="search"/.test(swTpl),
    '★ SearchWindow 挂 <WindowControls mode="search">（复用同一组件，通道按 mode 隔离）'
  );
  ok(
    /search\.maximize/.test(ctl357) && /search\.restore/.test(ctl357),
    '★ 放大按钮 aria-label/title 走 i18n 两态文案（key 落在组合式，不在模板硬编码中文）'
  );
  ok(!/A\.searchWindowMaximize/.test(swCode), '★ 反向锁：SearchWindow 不再直接调窗口 API（动作已上移组合式）');

  ok(
    /['"]win-restore['"]\s*:\s*\[\s*['"]lucide['"]/.test(genIcons),
    '★ gen-icons.mjs 登记 win-restore（Beta.360 方框语义，图标单一来源，禁止手改产物）'
  );
  ok(/["']win-restore["']\s*:/.test(iconSrc), '★ 产物 icon-antd.js 已生成 win-restore（重跑 gen-icons 的证据）');
  ok(/maximize\s*:/.test(iconSrc), '（依据）maximize 图标已在产物中（Beta.322 既有，不另写近义图标）');

  const langs = readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^search\..+\.js$/.test(f))
    .map(f => f.replace(/^search\.|\.js$/g, ''));
  ok(langs.length === 12, `（依据）搜索域共 ${langs.length} 语字典`);
  const missing = [];
  for (const lang of langs) {
    const s = strip(read(`src/i18n/parts/search.${lang}.js`));
    if (!/\bmaximize\s*:/.test(s) || !/\brestore\s*:/.test(s)) missing.push(lang);
  }
  ok(missing.length === 0, `★ 12 语 maximize/restore 齐全${missing.length ? ' → 缺失：' + missing.join('、') : ''}`);
}

/* ============ 6. 元断言：注册 + 既有断言如实改写 ============ */
section('6. 元断言');
ok(
  /beta357-window-restore-maximize\.test\.mjs/.test(runTests),
  '★ scripts/run-tests.mjs 已注册本契约测试（否则 npm test 不会跑它）'
);
ok(
  /WindowControls\.vue/.test(beta356) && /H === 720/.test(beta356),
  '★ beta356 契约已如实改写为「顺序改查 WindowControls 单一来源」/ 高度 720'
);
ok(
  !/btns\.length === 4/.test(beta356) && !/--sw-pad:\s*16px/.test(beta356),
  '★ 反向锁：beta356 不再残留「四枚自写按钮 / 私有间距刻度」的过时断言（避免假绿或恒红）'
);

done();
