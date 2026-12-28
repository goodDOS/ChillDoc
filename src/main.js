import { createApp } from 'vue';
import App from './App.vue';
import TrayMenu from './pages/TrayMenu.vue';
import SearchWindow from './pages/SearchWindow.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 软件说明独立窗口根组件 */
import GuideWindow from './pages/GuideWindow.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除 SitePreviewWindow / ToolWindow 根组件引入（两窗已移除，工具改主窗内弹窗） */
import { WINDOW_MODE } from './utils/windowMode';
import { A } from './api';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素的无障碍语义补全（唯一实现处） */
import { agentClick } from './directives/agentClick';
import './styles/animations.css';
import './styles/base.css';
import './styles/components.css';
import './styles/tabs.css';
import './styles/themes.css';
import './styles/bars.css';

// ★ 托盘弹窗模式：主进程以 dist/index.html#tray 加载同一个入口。
//   为什么共用入口而不是单做一个 tray.html：样式、主题变量、图标、i18n
//   全在主包内，再造一个入口就意味着两套产物可能漂移；而托盘界面要的
//   「皮肤跟随主题」恰恰要求它与主界面同源。哈希即模式开关 ——
//   主界面（无哈希）走完整启动流程，托盘界面只挂一个菜单根组件。
//   ★ Beta.348 第十六节：#search 是第三种模式 —— 全局搜索独立窗口。
//     同样复用这份产物与主题/语言/图标，只是根组件换成 SearchWindow（精简根，
//     不走 App.vue 的启动门禁与侧栏）。判据从 utils/windowMode.js 取，
//     不在这里再写一遍 location.hash。
const isTray = location.hash === '#tray';
const isSearch = WINDOW_MODE === 'search';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · #guide 挂载说明窗：
 * 与 #search 同构的第四种根组件，走精简窗口框架而非 App.vue 的门禁/侧栏。 */
const isGuide = WINDOW_MODE === 'guide';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除 isSitePreview / isToolWindow 分支（两独立窗已移除） */

/* ★ Beta.356：把窗口模式写到 <html>，供 CSS 只针对搜索窗关流光 ★
   复用 windowMode.js 的 WINDOW_MODE 单一来源，不在这里再写一遍 hash 判断；
   主窗 'main' / 托盘 'tray' / 搜索窗 'search' / 说明窗 'guide'，themes.css 据此限定。
   写在 createApp 之前：首帧渲染时 data-win 已就位，不会出现流光闪一下再消失。 */
document.documentElement.dataset.win = WINDOW_MODE;

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · createApp 三元增 site-preview 分支（其余模式顺序不变） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · createApp 调用：isTray 分支之外嵌套 site-preview 分支（本行锚点） */
const app = createApp(
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 根组件选择：在 isTray 之外优先判 site-preview 再走 guide/search/App */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 根组件选择增 tool-window 分支（其余模式顺序不变） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 根组件选择去掉 site-preview / tool-window 两分支（工具改主窗内弹窗） */
  isTray ? TrayMenu : isGuide ? GuideWindow : isSearch ? SearchWindow : App
);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 全局注册 v-agent-click：
 * 非原生可点元素的 role/tabindex/键盘等价操作由一处实现，所有页面共用。 */
app.directive('agent-click', agentClick);

// ★ 渲染层未捕获错误（组件渲染 / 生命周期 / hook 内抛错）统一写入本地日志，
//   与 src/debug.js 的 window 级监听互补，确保前端崩溃必有本地记录可查。
app.config.errorHandler = (err, instance, info) => {
  const msg = err && err.stack ? err.stack : String(err);
  try {
    A.logWrite({ level: 'ERROR', msg: `[vue:${info || 'render'}] ${msg}` });
  } catch (e) {}
  console.error(err);
};

app.mount('#app');
