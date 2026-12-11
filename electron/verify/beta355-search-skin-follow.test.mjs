/**
 * Beta.355 搜索窗跟随主窗皮肤：撤销 Beta.353 误解加上的皮肤按钮，锁定既有跟随链路
 * （先红后绿；反向锁 + 链路锁定，无新实现）
 *
 * 【用户澄清（Beta.355）】
 *   「我说的是全局搜索窗口要跟随主窗口的皮肤变化，不是要添加皮肤按钮」
 *   —— Beta.353 把「皮肤」误解为「给搜索窗加皮肤入口」；原始诉求是跟随。
 *
 * 【摸底结论（源码级证据，本轮零新实现）】
 *   跟随链路 Beta.348 起完整存在：
 *     ① 主进程广播 window.js broadcastAppearance 遍历所有窗口发 appearance:changed
 *     ② 触发点 settings.js：theme/lang（:77）与 glassMode（:123）变更即广播
 *     ③ preload.js onAppearanceChanged 白名单（:303）
 *     ④ SearchWindow.vue onMounted installAppearanceSync()（useAppearanceSync 应用
 *        theme/glassMode/lang）+ applyAppearance 裸应用快照
 *     ⑤ 首开快照 search:data 返回 theme（searchwindow.js，已登录优先本人 settings.theme）
 *
 * 【断言活性】§1 反向锁跑在剥注释源码上；§2 逐环锁源码结构，防跟随链路被无声拆掉。
 *
 * 运行：node electron/verify/beta355-search-skin-follow.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const stripJs = s => strip(s).replace(/^\s*\/\/.*$/gm, '');

const swRaw = read('src/pages/SearchWindow.vue');
const swCode = stripJs(swRaw);
const winJs = stripJs(read('electron/window.js'));
const settingsJs = stripJs(read('electron/ipc/settings.js'));
const preloadJs = stripJs(read('electron/preload.js'));
const syncJs = stripJs(read('src/composables/useAppearanceSync.js'));
const searchIpcJs = stripJs(read('electron/ipc/searchwindow.js'));
const navRaw = read('src/components/NavToolbar.vue');

/* ============ 1. 反向锁：搜索窗不放换肤入口（Beta.355 撤销 Beta.353 误解改动） ============ */
section('1. SearchWindow：无皮肤入口（跟随主窗皮肤即可）');
ok(
  !/SkinPopup/.test(swCode) && !/toggleSkin/.test(swCode),
  '★ 反向锁：SearchWindow 不挂 SkinPopup、无 toggleSkin（换肤入口是主窗 NavToolbar 的能力；import 残留也算违例）'
);
ok(
  !/skinOpen/.test(swCode) && !/skinBtnRef/.test(swCode),
  '★ 反向锁：skinOpen / skinBtnRef 会话状态一并撤净（不留死代码）'
);
ok(
  !/skin-on/.test(swCode),
  '★ 反向锁：.skin-on 高亮样式类一并撤净（无对应按钮即无样式残骸）'
);
ok(
  !/shell\.navSkin/.test(swCode) && !/name="palette"/.test(swCode),
  '★ 反向锁：不再引用 shell.navSkin / palette 图标（避免读屏把搜索窗标题栏当成换肤处）'
);

/* ============ 2. 跟随链路五环锁定（Beta.348 既有能力，防无声拆掉） ============ */
section('2. 跟随链路：主窗换肤 → 搜索窗实时变色（五环全在位）');
ok(
  /function broadcastAppearance/.test(winJs) &&
    /getAllWindows\(\)/.test(winJs) &&
    /appearance:changed/.test(winJs),
  '★ ① 主进程 broadcastAppearance 遍历所有窗口广播 appearance:changed（含搜索窗/托盘）'
);
ok(
  /k === 'theme'[\s\S]{0,80}broadcastAppearance/.test(settingsJs),
  '★ ② 主窗换肤落库即广播（settings:set 内 k===theme 分支）'
);
ok(
  /settings:setGlassMode[\s\S]{0,400}broadcastAppearance/.test(settingsJs),
  '★ ②b 毛玻璃开关同样广播（glassMode 与皮肤同属全窗口一致外观）'
);
ok(
  /onAppearanceChanged/.test(preloadJs) && /appearance:changed/.test(preloadJs),
  '★ ③ preload 暴露 onAppearanceChanged（渲染进程接收通道）'
);
ok(
  /installAppearanceSync\(\)/.test(swRaw),
  '★ ④a SearchWindow onMounted 装 installAppearanceSync（任一窗口换肤本窗口实时跟随）'
);
ok(
  /applyTheme\(\)/.test(swCode) && /applyGlassMode\(\)/.test(swCode),
  '★ ④b SearchWindow applyAppearance 真正落地主题与毛玻璃（不只写 store）'
);
ok(
  /applyTheme\(\)/.test(syncJs),
  '★ ④c installAppearanceSync 收到广播后 applyTheme（应用而非只改状态）'
);
ok(
  /'search:data'/.test(searchIpcJs) && /theme/.test(searchIpcJs),
  '★ ⑤ 首开快照 search:data 携带 theme（开窗即与主窗同肤，不等下一次广播）'
);

/* ============ 3. 主窗换肤入口保留（SkinPopup 是 NavToolbar 的能力） ============ */
section('3. 主窗换肤入口不动：SkinPopup 组件与 NavToolbar 接入保留');
ok(existsSync(path.join(ROOT, 'src/components/SkinPopup.vue')), '★ SkinPopup.vue 组件本体保留（退场动画等 Beta.353 改进随之保留）');
ok(/<SkinPopup/.test(navRaw) && /toggleSkin/.test(navRaw), '★ 主窗 NavToolbar 仍挂 SkinPopup（用户在主窗换肤）');

/* ============ 4. 元断言 ============ */
section('4. 本契约测试已注册进 npm test');
ok(
  read('scripts/run-tests.mjs').includes('beta355-search-skin-follow.test.mjs'),
  '★ 本测试已注册进 scripts/run-tests.mjs（npm test 会执行它）'
);

done();
