/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 新建契约：软件说明 Markdown 风格独立窗口
 *
 * 【用户需求】把软件说明界面改成 Markdown 风格的新开窗口；根据当前软件功能极客风重写说明；
 *   方便用户一边看说明一边操作软件；套用全局搜索窗口框架。
 *
 * 【联网对齐概念】
 *   · Markdown 文档阅读器：标题层级 / 代码块 / 列表 / 表格 / Callout 提示块 / 目录锚点跳转。
 *   · 极客风（developer-friendly）：等宽字体、命令式表达、快捷键、sticky 目录。
 *   · 独立工具窗（side-by-side）：frame:false 自绘标题栏、置顶/最小化/最大化、外观跟随主窗。
 *
 * 【架构决策】
 *   · 文档 = 声明式块树（guide-doc.js），渲染器（GuideDoc.vue）只做「类型→标记」，零业务判断。
 *   · 正文单一事实源 = 既有 i18n 域（guide/tools/search），不手抄第二份中文。
 *   · 窗口框架套用 SearchWindow.vue：WindowControls mode=guide + 外观同步 + 两件套浮层。
 *
 * 运行：node electron/verify/beta465-guide-window.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
/* 剥注释：注释里会写「非 v-html」「旧版 goto('guide')」这类说明文字，
 * 若不清掉会被自身断言误伤（假红），与 beta464 契约同口径。 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const wm = read('src/utils/windowMode.js');
const win = read('electron/window.js');
const ipcGuide = read('electron/ipc/guide.js');
const ipc = read('electron/ipc.js');
const preload = read('electron/preload.js');
const ctl = read('src/composables/useWindowControls.js');
const winCtl = read('src/components/WindowControls.vue');
const main = read('src/main.js');
const guideWin = read('src/pages/GuideWindow.vue');
const guideDoc = read('src/pages/guide-doc.js');
const docRender = read('src/components/guide/GuideDoc.vue');
const inline = read('src/components/guide/InlineText.vue');
const about = read('src/pages/AboutPage.vue');

section('1. 窗口模式判据：#guide 第四种模式');
{
  ok(/rawHash === '#guide'/.test(wm), '★★ windowMode.js 识别 #guide → guide 模式');
  ok(/IS_GUIDE_WINDOW\s*=\s*WINDOW_MODE === 'guide'/.test(wm), '导出 IS_GUIDE_WINDOW 判据');
  ok(/const isGuide = WINDOW_MODE === 'guide'/.test(main), '★★ main.js 由 WINDOW_MODE 派生 isGuide（不叠裸 hash 判断）');
  ok(/isGuide \? GuideWindow/.test(main), '★★ #guide 挂载 GuideWindow 根组件');
  ok(/import GuideWindow from '\.\/pages\/GuideWindow\.vue'/.test(main), 'main.js 引入 GuideWindow');
}

section('2. 主进程说明窗：独立 BrowserWindow + 共用骨架');
{
  ok(/const GUIDE_W = 860/.test(win) && /const GUIDE_H = 760/.test(win), '说明窗尺寸常量');
  ok(/const GUIDE_MIN_W = 640/.test(win) && /const GUIDE_MIN_H = 460/.test(win), '说明窗最小尺寸常量');
  ok(/function createPaneWindow\(/.test(win), '★★ 抽出 createPaneWindow 共用骨架（不复制 showSearchWindow 函数体）');
  ok(/function showGuideWindow\(/.test(win), 'showGuideWindow 存在');
  ok(/setBackgroundThrottling\(false\)/.test(win.slice(win.indexOf('function createPaneWindow'), win.indexOf('function showGuideWindow'))), '共用骨架停帧防白屏');
  ok(/hash: 'guide'/.test(win), '说明窗以 #guide hash 加载同一产物');
  ok(/function toggleGuideWindowMaximize\(/.test(win), '说明窗最大化开关');
  ok(/function pinGuideWindow\(/.test(win), '说明窗置顶开关');
  ok(/function minimizeGuideWindow\(/.test(win), '说明窗最小化');
  ok(/showGuideWindow,[\s\S]{0,300}getGuideWindow,/.test(win), '说明窗控制器已导出');
}

section('3. 说明窗 IPC + preload 全链路（noLockGuard）');
{
  ok(/registerGuide\(\)/.test(ipc), 'ipc.js 注册说明窗域');
  ok(/const \{ registerGuide \} = require\('\.\/ipc\/guide'\)/.test(ipc), 'ipc.js 引入 registerGuide');
  for (const ch of ['guide:data', 'guide:open', 'guide:close', 'guide:minimize', 'guide:pin', 'guide:maximize']) {
    ok(ipcGuide.includes(`'${ch}'`), `IPC 通道 ${ch} 存在`);
  }
  const noLockCount = (ipcGuide.match(/noLockGuard:\s*true/g) || []).length;
  ok(noLockCount >= 6, `说明窗通道全部绕过锁定守卫（${noLockCount} 处 noLockGuard）`);
  for (const api of ['guideWindowOpen', 'guideWindowClose', 'guideWindowData', 'guideWindowMinimize', 'guideWindowPin', 'guideWindowMaximize']) {
    ok(preload.includes(`${api}:`), `preload 暴露 ${api}`);
  }
  ok(/onGuidePinned:/.test(preload) && /onGuideMaximized:/.test(preload), 'preload 订阅说明窗置顶/最大化回推');
}

section('4. 窗口控制按钮：mode=guide 走独立通道，物理复用组件');
{
  ok(/const guide = \{/.test(ctl), 'useWindowControls 有 guide 通道对象');
  ok(/A\.guideWindowMinimize\(\)/.test(ctl) && /A\.guideWindowMaximize\(\)/.test(ctl), 'guide 通道最小化/最大化走本窗');
  ok(/A\.guideWindowPin\(\)/.test(ctl) && /A\.guideWindowClose\(\)/.test(ctl), 'guide 通道置顶/关闭走本窗');
  ok(/A\.onGuideMaximized/.test(ctl) && /A\.onGuidePinned/.test(ctl), 'guide 两态订阅走本窗回推');
  ok(/isGuide \? guide : isSearch \? search : main/.test(ctl), '三模式分派互斥（guide 不误控主窗/搜索窗）');
  ok(/mode: \{ type: String, default: 'main' \}/.test(winCtl), 'WindowControls 保持通用 mode prop（组件零改动复用）');
  ok(/mode="guide" show-pin/.test(guideWin), '★ 说明窗标题栏用 WindowControls mode=guide + show-pin');
}

section('5. 说明窗框架：套用全局搜索窗同构骨架');
{
  ok(/class="gw-bar titlebar titlebar-skin"/.test(guideWin), '自绘标题栏套用 titlebar-skin');
  ok(/<AppTooltip \/>/.test(guideWin) && /<ToastHost \/>/.test(guideWin), '主窗两件套浮层（AppTooltip + ToastHost）');
  ok(/installAppearanceSync\(\)/.test(guideWin), '外观实时跟随主窗广播');
  ok(/A\.guideWindowData\(\)/.test(guideWin), '挂载时取说明窗快照');
  ok(/applyTheme\(\)/.test(guideWin) && /applyGlassMode\(\)/.test(guideWin) && /applyColorBlind\(\)/.test(guideWin), '主题/毛玻璃/色盲三通道落地');
  ok(/applyLang\(/.test(guideWin), '语言落地');
  ok(/'guide:data'/.test(ipcGuide) && /noLockGuard/.test(ipcGuide), '数据通道存在且绕过锁');
}

section('6. Markdown 风格渲染：块树 + 全类型 + sticky 目录 + 极客风');
{
  ok(exists('src/pages/guide-doc.js'), '声明式文档树模块存在');
  ok(exists('src/components/guide/GuideDoc.vue'), 'Markdown 渲染器存在');
  ok(exists('src/components/guide/InlineText.vue'), '行内 code 渲染器存在');
  ok(/export function buildGuideDoc/.test(guideDoc), 'buildGuideDoc 导出块树构造器');
  // 全部正文从既有 i18n 域派生，不手抄第二份中文
  ok(/t\('guide\./.test(guideDoc) && /t\('tools\./.test(guideDoc) && /t\('search\./.test(guideDoc), '★★ 正文从 guide/tools/search 三域派生（单一事实源）');
  ok(!/introP1:\s*'/.test(guideDoc), '★ 文档树不内嵌硬编码中文正文');
  // 覆盖当前功能
  for (const kw of ['mcp', 'site', 'search', 'security', 'backup', 'share', 'boundary']) {
    ok(guideDoc.includes(`id: '${kw}'`), `说明覆盖当前功能分节：${kw}`);
  }
  // Markdown 块类型：标题层级/代码块/列表/表格/callout
  ok(/t: 'h2'/.test(guideDoc) && /t: 'h3'/.test(guideDoc), 'h2/h3 标题层级');
  ok(/t: 'code'/.test(guideDoc), '代码块块类型');
  ok(/t: 'ol'/.test(guideDoc) && /t: 'ul'/.test(guideDoc), '有序/无序列表');
  ok(/t: 'kv'/.test(guideDoc) && /t: 'paths'/.test(guideDoc), '键值表/路径表');
  const levels = ['note', 'warn', 'danger', 'tip'];
  ok(levels.every(l => guideDoc.includes(`level: '${l}'`)), 'Callout 四态（note/warn/danger/tip）齐全');
  // 渲染器：类型→标记 + sticky 目录 + scroll-spy + 免疫 XSS
  ok(/b\.t === 'h2'/.test(docRender) && /gd-h2/.test(docRender), '渲染器映射 h2 块');
  ok(/gd-callout/.test(docRender) && /v-else-if="b\.t === 'callout'"/.test(docRender), '渲染器映射 callout 块');
  ok(/position: sticky/.test(docRender), '★★ 目录 sticky 固定');
  ok(/data-anchor/.test(docRender) && /root\.scrollTop/.test(docRender), 'scroll-spy 高亮跟随滚动');
  ok(/querySelectorAll\('\[data-anchor\]'\)/.test(docRender), '锚点从 DOM 派生（非手抄章节清单）');
  ok(/font-family: var\(--font-mono\)/.test(docRender), '极客风：等宽字体');
  ok(!/v-html/.test(strip(docRender)) && !/v-html/.test(strip(inline)), '★★ 正文非 v-html（免疫 XSS）');
  ok(/`\(\[\^`\]\+\)`/.test(inline) || /\[\^`\]/.test(inline), '行内 `code` 反引号切分');
}

section('7. 入口改造：关于页按钮打开独立窗（不再页内跳）');
{
  ok(/@click="openGuide"/.test(about), '★ 关于页说明按钮改调 openGuide');
  ok(/async function openGuide\(\)/.test(about), 'openGuide 函数存在');
  ok(/A\.guideWindowOpen\(\)/.test(about), 'openGuide 调主进程开窗');
  ok(!/goto\('guide'\)/.test(strip(about)), '★ 不再页内 goto(guide)');
}

section('8. 追溯台账登记');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/465: 'hy4flash'/.test(ledger), 'ROUND_MODEL 登记 465 轮型号');
  ok(/const R465 = \[/.test(ledger), 'R465 段清单存在');
  ok(/\.\.\.R464, \.\.\.R465[,]/.test(ledger), 'R465 并入 LEDGER');
}

done();
