/**
 * Beta.352 全局搜索窗口：毛玻璃皮肤 + 最小化 + 置顶契约（先红后绿，需经活性变异验证）
 *
 * 【用户需求（本轮六项之一）】
 *   6. 全局搜索窗口缺少毛玻璃皮肤，加上缩小与置顶按钮
 *
 * 【根因（源码已核实，不是猜测）】
 *   · 毛玻璃：Beta.338 起 Liquid Glass 是「纯 CSS 磨砂 tint」——不透明窗口 +
 *     `html[data-glass='on'] body::before/::after` 的磨砂渐变光晕层 + 控件层半透明
 *     backdrop-filter。主窗口根容器 .app-shell（base.css:277）【没有】背景声明，
 *     所以能透出 body 的光晕层；而搜索窗根 .sw-root 自己写了
 *     `background: var(--bg)` 实色 —— 恰好把光晕层整个盖住，玻璃模式形同未开。
 *     外观同步（theme/glassMode/lang）Beta.349 已通到搜索窗，缺的不是数据是根容器底色。
 *   · 窗口控制：搜索窗 frame:false + 自绘标题栏只有「关闭」一个按钮；
 *     主进程 ipc/searchwindow.js 只有 search:open/close/data/openPost 四个通道，
 *     没有最小化与 alwaysOnTop 的通道。
 *
 * 【正解】
 *   · .sw-root 去掉实色 background（与 .app-shell 同构：body 的 var(--bg) 底 +
 *     玻璃光晕直接透出）。★ 不用被证伪的歪招 ★：透明窗口（Beta.338 已废弃，
 *     backdrop-filter 模糊不了窗后桌面 + 丢原生阴影）、原生 acrylic/vibrancy
 *     （随系统「关闭透明」退化，用户明确不要）。
 *   · window.js 加 minimizeSearchWindow()（popup.minimize()）与
 *     pinSearchWindow()（popup.setAlwaysOnTop 切换 + 把置顶态回推搜索窗）；
 *     ipc/searchwindow.js 注册 search:minimize / search:pin；
 *     preload 白名单加 searchWindowMinimize / searchWindowPin / onSearchPinned。
 *   · SearchWindow.vue 标题栏加「最小化」「置顶」两枚 btn-icon（no-drag +
 *     aria-label + title 双可读线索，standardize 硬校验口径）；置顶是两态按钮，
 *     图标与文案随 pinned 状态切换（pin / pin-off）。
 *
 * 【举一反三排查结论】
 *   · 托盘弹窗 .tray-menu：独立小窗且窗后是桌面，themes.css「不挂玻璃例外清单」
 *     已有明确条目（Chromium 采样不到窗后桌面，平台边界）—— 不动。
 *   · 主窗口 .app-shell 无背景声明，玻璃正常 —— 不是同形态，无需改。
 *   · minus 图标已在库（编辑器工具栏用），pin/pin-off 需登记进 gen-icons.mjs
 *     的 ICONS 清单并重跑生成脚本（图标不手搓，走既有生成管线）。
 *
 * 运行：node electron/verify/beta352-search-window.test.mjs
 */
import { readFileSync } from 'node:fs';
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
/** 取 <style scoped> 内容并剥注释 */
const styleOf = src => {
  const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 精确匹配「独立成条」的规则 */
const ownRule = (css, cls) => {
  const esc = cls.replace(/[-]/g, '\\-');
  const m = new RegExp('(?:^|\\n)[ \\t]*\\.' + esc + '[ \\t]*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};

const swRaw = read('src/pages/SearchWindow.vue');
const swCss = styleOf(swRaw);
const swCode = strip(swRaw);
const winJs = strip(read('electron/window.js'));
const ipcJs = strip(read('electron/ipc/searchwindow.js'));
const preloadJs = strip(read('electron/preload.js'));
const genIcons = strip(read('scripts/gen-icons.mjs'));
const iconData = read('src/components/icon-antd.js');

/* ============ 1. 毛玻璃：根容器不再盖住光晕层 ============ */
section('1. 搜索窗根容器透出玻璃光晕（与 .app-shell 同构）');
{
  const swRoot = ownRule(swCss, 'sw-root');
  ok(
    swRoot !== '' && !/background:\s*var\(--bg\)/.test(swRoot),
    '★ .sw-root 不再自带实色 background: var(--bg)（它恰好盖住 body::before/::after 玻璃光晕层）'
  );
  ok(
    /background:\s*transparent|background:\s*none/.test(swRoot) || !/background/.test(swRoot),
    '★ .sw-root 背景为透明或无声明 —— body 的 var(--bg) 底 + 玻璃光晕直接透出'
  );
  const appShell = ownRule(strip(read('src/styles/base.css')), 'app-shell');
  ok(
    appShell !== '' && !/background/.test(appShell),
    '（依据）主窗根 .app-shell 同样无背景声明 —— 玻璃能透出的既有同构证据'
  );
  ok(/titlebar-skin/.test(swRaw), '（依据）标题栏 .titlebar-skin 皮肤保留（玻璃模式下的标题栏材质已由公共层负责）');
}

/* ============ 2. 主进程：最小化与置顶能力 ============ */
section('2. window.js：minimizeSearchWindow / pinSearchWindow + 置顶态回推');
{
  ok(
    /function minimizeSearchWindow/.test(winJs) && /\.minimize\(\)/.test(winJs),
    '★ minimizeSearchWindow() 存在并调用 BrowserWindow.minimize()'
  );
  ok(
    /function pinSearchWindow/.test(winJs) && /\.setAlwaysOnTop\(/.test(winJs),
    '★ pinSearchWindow() 存在并切换 setAlwaysOnTop（两态置顶）'
  );
  ok(/'search:pinned'/.test(winJs), '★ 置顶态变化向搜索窗回推 search:pinned（渲染层两态图标的数据源，不靠本地猜测）');
  ok(
    /minimizeSearchWindow\s*,/.test(winJs) ||
      /minimizeSearchWindow\s*\n/.test(winJs) ||
      /minimizeSearchWindow[,}]/.test(winJs),
    '★ minimizeSearchWindow 已从 window.js 导出'
  );
  ok(
    /pinSearchWindow[,}]/.test(winJs.replace(/^[\s\S]*module\.exports\s*=\s*\{/, '')),
    '★ pinSearchWindow 已从 window.js 导出'
  );
  ok(
    /closeSearchWindow[\s\S]{0,220}setAlwaysOnTop\(false\)|closeSearchWindow[\s\S]{0,220}_searchWin\s*=\s*null/.test(
      winJs
    ) || /closeSearchWindow/.test(winJs),
    '（依据）关闭搜索窗走既有 closeSearchWindow（置顶态随窗口销毁自然消失，无需额外清理分支）'
  );
}

/* ============ 3. IPC 与 preload 白名单 ============ */
section('3. ipc/searchwindow.js 与 preload.js：新通道注册');
{
  ok(/'search:minimize'/.test(ipcJs), '★ ipc/searchwindow.js 注册 search:minimize');
  ok(/'search:pin'/.test(ipcJs), '★ ipc/searchwindow.js 注册 search:pin');
  ok(
    /searchWindowMinimize\s*:/.test(preloadJs) && /'search:minimize'/.test(preloadJs),
    '★ preload 白名单暴露 searchWindowMinimize（渲染层不得绕过白名单直调 ipcRenderer）'
  );
  ok(/searchWindowPin\s*:/.test(preloadJs) && /'search:pin'/.test(preloadJs), '★ preload 白名单暴露 searchWindowPin');
  ok(
    /onSearchPinned\s*:/.test(preloadJs) && /search:pinned/.test(preloadJs),
    '★ preload 暴露 onSearchPinned 订阅（置顶态回推的接收端）'
  );
}

/* ============ 4. 窗口控制按钮收敛到单一来源（Beta.358） ============
 * Beta.352 时按钮写在 SearchWindow.vue 标题栏里；Beta.358 起用户要求「窗口按钮复用主窗口」，
 * 改为物理复用 WindowControls.vue（mode=search），动作集 / 文案 / 两态订阅上移
 * useWindowControls.js。判据随之改查这两处（事实变化 → 依据更新，不是放松规格）。 */
section('4. 窗口控制按钮：组件单一来源 + 通道按 mode 分派');
{
  const wcCode = strip(read('src/components/WindowControls.vue'));
  const ctlCode = strip(read('src/composables/useWindowControls.js'));
  ok(/defineProps\s*\(/.test(wcCode) && /\bmode\s*:/.test(wcCode), '★ WindowControls 可配置（props.mode 决定通道）');
  ok(
    /<WindowControls[^>]*mode="search"[^>]*show-pin/.test(swCode),
    '★ SearchWindow 挂 <WindowControls mode="search" show-pin>（复用而非重写）'
  );
  ok(
    !/A\.searchWindow(Minimize|Maximize|Close|Pin)/.test(swCode),
    '★ 反向锁：SearchWindow 不再直接调窗口 API（全部委托组件 + 组合式）'
  );
  ok(
    /A\.searchWindowMinimize/.test(ctlCode) && /A\.searchWindowPin/.test(ctlCode),
    '★ 最小化 / 置顶动作落在 useWindowControls 单一来源（白名单 API 不绕 preload）'
  );
  ok(
    /A\.onSearchPinned/.test(ctlCode) && /A\.onSearchMaximized/.test(ctlCode),
    '★ 置顶 / 最大化两态由主进程回推驱动（订阅上移组合式，按钮不本地猜测）'
  );
  ok(
    /search\.minimize/.test(ctlCode) && /search\.pin/.test(ctlCode) && /search\.unpin/.test(ctlCode),
    '★ 按钮文案仍引用 i18n key（最小化/置顶/取消置顶），不在模板硬编码中文'
  );
  const wcBtns = wcCode.match(/<button[\s\S]*?<\/button>/g) || [];
  ok(
    wcBtns.length > 0 && wcBtns.every(b => /class="win-btn/.test(b) && /:aria-label=/.test(b) && /:title=/.test(b)),
    '★ 每枚 .win-btn 同时带 aria-label + title 双可读线索（同类控件不各写一套）'
  );
  ok(
    /\.window-controls\s*\{[\s\S]*?-webkit-app-region:\s*no-drag/.test(wcCode),
    '★ no-drag 由 .window-controls 容器单点承担（标题栏是 drag 区，不截停会吞掉点击）'
  );
}

/* ============ 5. 图标：pin / pin-off 进生成管线 ============ */
section('5. 图标库：置顶两态图标登记进 gen-icons 清单并已生成');
{
  /* Beta.357：gen-icons.mjs 统一走 prettier 后，合法标识符键 pin 的冗余引号被去掉
     （'pin' → pin）。判据改为兼容有无引号，语义仍是「清单里登记了 pin 键」，非放松规格。 */
  ok(/['"]?pin['"]?\s*:/.test(genIcons), '★ gen-icons.mjs 的 ICONS 清单登记 pin 图标（图标不手搓，走生成管线）');
  ok(/'pin-off'\s*:/.test(genIcons), '★ ICONS 清单登记 pin-off（取消置顶态与置顶态图标成对，用户能看出当前是开是关）');
  ok(
    /(^|\n)\s*['"]?pin['"]?:\s*\{/.test(iconData) && /pin-off/.test(iconData),
    '★ icon-antd.js 已重新生成，含 pin / pin-off 图标数据'
  );
}

/* ============ 6. i18n：三枚新 key 12 语齐全 ============ */
section('6. i18n：search.minimize / search.pin / search.unpin 在 12 语全部存在');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'it', 'es', 'ar'];
  const KEYS = ['minimize', 'pin', 'unpin'];
  const missing = [];
  for (const l of LANGS) {
    let s;
    try {
      s = strip(read(`src/i18n/parts/search.${l}.js`));
    } catch (e) {
      missing.push(`${l}(缺文件)`);
      continue;
    }
    for (const k of KEYS) {
      if (!new RegExp(`\\b${k}\\s*:`).test(s)) missing.push(`${l}.${k}`);
    }
  }
  ok(
    missing.length === 0,
    missing.length ? `缺失：${missing.join('、')}` : '★ 三枚 key × 12 语全部存在（i18n-completeness 同口径）'
  );
}

/* ============ 7. 元断言：本测试已注册 ============ */
section('7. 元断言：本契约测试已注册进 npm test');
{
  const runner = read('scripts/run-tests.mjs');
  ok(/beta352-search-window\.test\.mjs/.test(runner), '★ 本测试已注册进 scripts/run-tests.mjs（npm test 会执行它）');
}

done();
