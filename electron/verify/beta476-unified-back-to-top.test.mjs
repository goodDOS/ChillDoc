/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 新建契约：统一返回顶部按钮 + 沉浸模式可见
 *
 * 【用户诉求（本轮消息）】
 *   「统一top按钮，沉浸模式应有top按钮」。
 *
 * 【联网对齐（concept-web-align）】
 *   - Back-to-Top（回到顶部）：滚过阈值才淡入、固定右下角、键盘可达、纯图标必须 aria-label、平滑滚动、
 *     短页面/顶部时隐藏。参考 thepace.io Lexicon <Back to top>、skillselion UX Patterns、Vibulary 回到頁首。
 *   - 沉浸模式滚动容器特殊：.main 在沉浸态 overflow:hidden，真正滚动的是 .editor-area → 统一按钮必须监听当前活跃滚动源。
 *
 * 【本契约守什么】
 *   1. 单一实现：主程序 App.vue 不再内联 <button class="back-top">，改用共享 BackToTop.vue；删除 showTop/scrollTop/onScroll 与 .fade/.back-top 样式。
 *   2. 共享组件支持动态滚动源：target 函数在常态/沉浸态返回不同元素（.main / .editor-area），组件既有 rebind 探测自动换绑。
 *   3. 沉浸模式可见：base.css 沉浸隐藏选择器不再含 .back-top。
 *   4. 样式/文案/无障碍统一：共享组件带 back-top 类（延续 base.css 焦点样式）、wire 主题覆盖在组件内（对所有窗口生效）、z-index 走 --z-hint、aria-label/title 走 i18n。
 *   5. 契约同步：beta424 隐藏断言改、beta475 第 4 节改语义、台账新建 R476 并纳入 LEDGER。
 *
 * 运行：node electron/verify/beta476-unified-back-to-top.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

section('1. 单一实现：主程序改用共享 BackToTop.vue');
{
  const app = read('src/App.vue');
  const code = strip(app);
  ok(/<BackToTop\b/.test(code), '★ App.vue 挂载共享 BackToTop 组件');
  ok(/import\s+BackToTop\s+from\s+['"]\.\/components\/BackToTop\.vue['"]/.test(code),
    '★ App.vue import 共享组件');
  ok(!/<button[^>]*class="[^"]*back-top/.test(code), '★ App.vue 不再内联 back-top button（消除重复实现）');
  ok(!/const\s+showTop\b/.test(code) && !/function\s+scrollTop\s*\(/.test(code),
    '★ App.vue 删除 showTop/scrollTop 本地逻辑（滚动/显隐归共享组件单一来源）');
  ok(!/name="fade"/.test(code), '★ App.vue 删除仅服务于返回顶部的 fade transition');
}

section('2. 动态滚动源：target 函数在常态/沉浸态返回不同元素');
{
  const app = read('src/App.vue');
  const code = strip(app);
  ok(/:target="[^"]+"/.test(code), '★ 主程序给共享组件传 target（取滚动元素的函数）');
  ok(/immersive/.test(code) && /editor-area/.test(code),
    '★ App.vue 的 target 逻辑同时识别沉浸态与 .editor-area（沉浸态真正滚动源）');
  ok(/:threshold=/.test(code), '★ 主程序传 threshold（保留原 320 手感，组件默认 240）');
  const bt = strip(read('src/components/BackToTop.vue'));
  ok(/props\.target\(\)/.test(bt), '共享组件每次取值都调 target()（动态源，兼容延迟挂载）');
  ok(/removeEventListener/.test(bt) && /addEventListener/.test(bt), '共享组件 rebind 换绑监听（滚动源切换自动跟上）');
}

section('3. 沉浸模式可见：隐藏选择器移除 .back-top');
{
  const base = strip(read('src/styles/base.css'));
  const m = /\.app-shell\.immersive\s+:is\(([^)]*)\)\s*\{[^}]*display:\s*none/.exec(base);
  ok(!!m, '沉浸隐藏 :is() 规则存在');
  ok(!/\.back-top/.test(m ? m[1] : ''), '★★ 沉浸 :is() 隐藏列表不含 .back-top（沉浸态保留返回顶部按钮）');
  ok(/\.sidebar/.test(m ? m[1] : '') && /\.tabbar/.test(m ? m[1] : ''), '沉浸仍隐藏侧栏/标签栏（只放开了 back-top）');
  /* 截图测量：默认 bottom:28px 的按钮与贴底图片尺寸条（高 40px）重叠约 12px → 沉浸态上移让位 */
  const up = /\.app-shell\.immersive \.back-top\s*\{([^}]*)\}/.exec(base);
  ok(!!up && /bottom:\s*76px/.test(up[1]), '★ 沉浸态返回顶部按钮上移（bottom:76px），不与贴底图片尺寸条重叠');
}

section('4. 样式/文案/无障碍统一到共享组件');
{
  const bt = read('src/components/BackToTop.vue');
  const code = strip(bt);
  ok(/class="[^"]*back-top/.test(code), '★ 共享组件带 back-top 类（延续 base.css 无障碍焦点样式单一来源）');
  ok(/aria-label=":t\('[^']+'\)"|:\s*aria-label="t\('[^']+'\)"/.test(bt), '★ 纯图标按钮有 i18n aria-label（ui-theme-rules §8）');
  ok(/:title="t\('/.test(bt), '★ 纯图标按钮有 i18n title');
  ok(/z-index:\s*var\(--z-hint\)/.test(bt), '★ z-index 走 --z-hint 令牌（主程序原值，避免被浮层盖住）');
  ok(/\[data-theme='wire'\]/.test(bt), '★ wire 主题覆盖在组件内（对所有窗口生效，不再依赖 App.vue scoped）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 新增观感守护（用户「返回按钮太小了，调回上一版大小，沿用上一版hover变色」）：
   * 锁 44×44 / 20px 图标 / 实心 --accent / --accent-text / 无描边 / hover brightness(1.06)，
   * 防止再次退回 Beta.476 的「浅灰底 + 描边 + 16px 图标」而显得按钮变小。 */
  const btnRule = /\.btt-btn\s*\{([^}]*)\}/.exec(strip(bt));
  const hoverRule = /\.btt-btn:hover\s*\{([^}]*)\}/.exec(strip(bt));
  const rb = btnRule ? btnRule[1] : '';
  const rh = hoverRule ? hoverRule[1] : '';
  ok(/width:\s*44px/.test(rb) && /height:\s*44px/.test(rb), '★★ 按钮 44×44（上一版大小，不退回 .btn-icon 的 32）');
  ok(/<Icon name="arrow-up"\s+:size="20"/.test(code), '★ 图标 20px（上一版尺寸；16px 在 44px 圆里显小）');
  ok(/background:\s*var\(--accent\)/.test(rb), '★★ 实心主色底（上一版观感，不再浅灰描边）');
  ok(/color:\s*var\(--accent-text\)/.test(rb), '★ 图标用 --accent-text 保证对比度');
  ok(/border:\s*none/.test(rb), '★ 无描边（上一版实心圆）');
  ok(/filter:\s*brightness\(1\.06\)/.test(rh), '★★ hover 沿用上一版 filter:brightness(1.06) 变色');
  ok(/background:\s*var\(--accent\)/.test(rh) && /color:\s*var\(--accent-text\)/.test(rh),
    '★★ hover 显式写回实心底与图标色（压住全局 .btn:hover 的 ghost 底，否则 hover 会褪成浅灰）');
  const app = strip(read('src/App.vue'));
  ok(!/\[data-theme='wire'\][\s\S]{0,80}\.back-top/.test(app), '★ App.vue 删除 scoped wire back-top 覆盖（归共享组件）');
  /* 文案单一来源：共享组件用 common.backToTop，12 语齐备 */
  const cn = read('src/i18n/parts/common.zh-CN.js');
  ok(/backToTop\s*:/.test(cn), 'common 域有 backToTop 文案 key');
}

section('5. 契约与台账同步');
{
  const b424 = strip(read('electron/verify/beta424-editor-immersive.test.mjs'));
  ok(!/const hideSel = '\.app-shell\.immersive :is\(\.sidebar, \.tabbar, \.back-top\)'/.test(b424),
    '★ beta424 隐藏断言已去掉 .back-top（不再锁死沉浸隐藏按钮）');
  ok(/沉浸态不再隐藏返回顶部按钮/.test(b424) && /Beta\.476/.test(b424),
    '★ beta424 就近说明沉浸态保留返回顶部（Beta.476 标注）');
  const b475 = strip(read('electron/verify/beta475-ui-fixes.test.mjs'));
  ok(!/\.back-top:hover\s*\{/.test(b475) && /<BackToTop\b/.test(b475) && /共享/.test(b475),
    '★ beta475 第 4 节改为共享组件语义（不再锁 App.vue 内联 hover）');
  const led = read('electron/verify/attribution-ledger.mjs');
  ok(/const R476\s*=/.test(led), '★ 台账新建 R476');
  ok(/475:\s*'hy4flash-free'\s*,\s*476:\s*'hy4flash-free'/.test(led),
    '★ ROUND_MODEL 注册 476 型号');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 断言放宽为「R476 在 LEDGER 里」：
   * 原断言锁死了「...R476] 必须是数组结尾」，后续轮次（Beta.477 追加 ...R477）必然误红；
   * 守护意图是「R476 已纳入」，与是否还有后续轮次无关。 */
  ok(/\.\.\.R476,/.test(led) || /\.\.\.R476\s*\]/.test(led), '★ LEDGER 纳入 ...R476（允许后续轮次继续追加）');
  const rt = strip(read('scripts/run-tests.mjs'));
  ok(/beta476-unified-back-to-top\.test\.mjs/.test(rt), '★ beta476 契约注册进 npm test 编排');
}

done();
