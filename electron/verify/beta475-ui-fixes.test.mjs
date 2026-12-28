/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 新建契约：取消 MCP 滤镜 + 工具卡图标语义 + 状态徽标 + 返回顶主动效 + 浮窗四边 resize + MCP 独立 log
 *
 * 【用户诉求（本轮消息）】
 *   - 卡片图标有问题，且导出网站图标不合语义；
 *   - 独立窗口返回顶部与主程序是否同一组件？主程序为何没动效；
 *   - 取消 MCP 运行滤镜；取消运行窗口右下角大小调节图标，改四边皆可调节；MCP 运行过程单独存一份 log；
 *   - 写作工具栏横滚条（用户推断「受挤压、不换行、有看不见的块在挤压」）。
 *
 * 【联网对齐（concept-web-align）】
 *   - 图标一形一义（icon-semantics-rules）：download = 把文件拉到本地；网站导出 = 生成完整静态站点，应 code-block。
 *   - 骨架/徽标无障碍：状态徽标须「颜色 + 文字」双通道，裸三角读屏与视觉都无法表意。
 *   - 工具栏窄屏排版：联网对齐 Payload/Lexical（PR #17640「toolbar now stays on one line and scrolls horizontally」，
 *     明确换行会 push content down and look broken）、Telerik Kendo FloatingToolbar（overflow:scroll + 滚动按钮
 *     保持单行）、RichTextBox Mobile（toolbar scrolls horizontally, no wrapping）。主流=单行横滚+隐藏原生滚动条，
 *     不换行。Beta.405 契约亦记录用户当时明确要求「窄屏横向滚动，不折成乱行」。
 *   - 像素取证纠正用户推断：截图 829px，15 按钮间距均匀约 45px、全部完整可见（最右沉浸按钮 x=775–789 在视野内），
 *     滚动条滑块 x=43–725 占轨道约 95%，内容仅溢出约 5% → 无隐藏块、无挤压、按钮未被裁，横滚条是
 *     width:max-content 单行兜底的视觉噪音。正解=隐藏原生滚动条视觉、保留 overflow-x:auto 横滚能力。
 *
 * 【Beta.477 转折（推翻上述第 7 节方案，历史保留）】
 *   用户随后明确「写作工具栏改为换行，取消横滚」，选择 MultiRow 而非 Scrollable：
 *   联网补充对齐 Syncfusion Toolbar MultiRow（items wrap to the next row / toolbar height adjusts / no horizontal scrolling）
 *   与 Chrome 官方 CSS 指南（可能溢出即用 flex-wrap:wrap，不带 overflow 的 nowrap 会在窄视口溢出）。
 *   → 第 7 节断言已整节反转为「换行 + 无 overflow-x + 无 scrollbar-width + 无 ::-webkit-scrollbar 规则」，
 *     实现侧见 src/styles/base.css 的 Beta.477 就近注释；本轮契约见 beta477-editor-toolbar-wrap.test.mjs。
 *
 * 【本契约守什么】
 *   1. 取消 MCP 滤镜（beta472 第 1 节已改，本契约守跨文件一致性）。
 *   2. 网站导出卡图标 code-block；MCP 卡 terminal；一形一义不重复。
 *   3. 工具面板常驻挂载（hidden 切换），卡片状态徽标有真实 label，不再裸三角。
 *   4. 主程序返回顶部与独立窗口 BackToTop 动效对齐（淡入 + 位移）。
 *   5. 浮窗四边 resize（上下左右四个把手，不再只有右下角）。
 *   6. MCP 运行日志单独落 mcp-<date>.log（复用 logger 单一来源）。
 *   7. 沉浸胶囊隐藏原生滚动条视觉、保留横滚能力（不换行，证据见上）。
 *
 * 运行：node electron/verify/beta475-ui-fixes.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

section('1. 取消 MCP 滤镜（跨文件一致性）');
{
  const base = strip(read('src/styles/base.css'));
  const themes = strip(read('src/styles/themes.css'));
  ok(!/\.app-shell\.mcp-active \.main\s*\{[^}]*filter:/.test(base), '★ MCP .main 滤镜已移除');
  ok(!/\.app-shell\.mcp-active::after/.test(base), '★ MCP CRT 覆盖层已移除');
  ok(!/--mcp-terminal-green/.test(base + themes), '★ 极客绿 token 已移除');
}

section('2. 工具卡图标：一形一义、语义贴合');
{
  const tools = read('src/pages/ToolsPage.vue');
  ok(/icon:\s*'terminal'/.test(tools), 'MCP 卡 terminal（命令行/本地接口）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源卡图标改为 folder（内容源目录），旧 code-block（生成完整站点）语义已废 */
  ok(/icon:\s*'folder'/.test(tools), '★ 静态站源卡 folder（内容源目录，与面板语义一致）');
  ok(!/icon:\s*'download'/.test(tools), '★ 卡片不再用 download（拉文件到本地，不合「生成站点」语义）');
  const icons = [...tools.matchAll(/icon:\s*'([^']+)'/g)].map(m => m[1]);
  ok(new Set(icons).size === icons.length, `卡片图标无重复（${icons.join('/')}）`);
  /* 导出动作按钮仍可用 download（真·下载文件），只卡片入口语义改 code-block —— 一义一形按场景 */
}

section('3. 状态徽标：面板常驻挂载，label 非空');
{
  const tools = read('src/pages/ToolsPage.vue');
  const code = strip(tools);
  /* Beta.470 用 v-else 把面板塞进详情页 → 卡片列表时面板未挂载 → status.label 空 → 裸三角。
   * 正解：面板 section 常驻，仅用 hidden 切换（Beta.464 原始设计意图），卡片状态有真实来源。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 浮窗化后：面板在 ToolFloat 内常驻挂载（FloatShell v-show），不再有 .tool-detail section */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 浮窗改浮层：面板由 ToolOverlay 承载（Mask v-show 常驻不卸载） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 浮层改独立窗口：ToolOverlay / toolOverlayOpen 已不让主窗挂载 → 断言改为 toolWindowOpen（打开独立工具窗口，单例）+ toggleTool 调用不变 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 独立窗口撤销，工具改主窗内弹窗（Mask + .modal）；状态仍来自已读状态 + 面板 expose 单一来源，卡片徽标有真实 label */
  ok(/<Mask\b/.test(tools) && /class="modal tool-modal"/.test(tools) && !/toolWindowOpen/.test(code), '★ 工具面板在主窗内弹窗展示（Mask + .modal，无独立窗口通道）');
  ok(/state\.mcp === null[\s\S]{0,120}cardStatusLoading/.test(code), '卡片状态兜底走状态未读分支（卡片与弹窗同源派生）');
  /* 兜底 label 非空，避免裸三角（用 i18n key，文案在使用时求值） */
  const fb = /\{\s*on:\s*false,\s*label:\s*t\('([^']+)'\)\s*\}/.exec(code);
  ok(!!fb && fb[1].length > 0, '★ status 兜底 label 走 i18n 非空（读屏与视觉都有文字）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 第 4 节语义改写：
 * 返回顶部已统一到共享组件 BackToTop.vue（主程序内联按钮删除），动效断言从「App.vue 补 .fade/.back-top」
 * 改为「共享组件单一来源 + 主程序挂载共享组件」。Beta.475 当时的对齐诉求已由统一实现彻底满足。 */
section('4. 返回顶部：统一共享组件 + 动效（Beta.476 收敛）');
{
  const app = read('src/App.vue');
  const bt = read('src/components/BackToTop.vue');
  ok(/<BackToTop\b/.test(app), '★ 主程序挂载共享 BackToTop（不再内联）');
  ok(/transform:\s*translateY\(/.test(bt), '共享组件显隐有位移');
  ok(/\.btt-btn:hover\s*\{[^}]*transform/.test(bt), '★ 共享组件 hover 有位移反馈');
  ok(!/name="fade"/.test(app) && !/\.back-top:hover/.test(app),
    '★ App.vue 不再保留内联返回顶部样式/transition（单一来源）');
}

section('5. 浮窗 resize：Beta.475 四边方案已被 Beta.484 撤销，改回右下角单把手');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 用户反馈四边把手挡住滚动手柄，
   *   明确要求改回右下角调整大小。本节原锁 Beta.475 四边方案，现按 Beta.484 反转语义改写：
   *   不再遍历 n/s/e/w，而是单个 data-dir="se" 右下角小方块；图标不与 foot 文字重叠。 */
  const shell = read('src/components/FloatShell.vue');
  const code = strip(shell);
  ok(!/v-for="dir in \['n', 's', 'e', 'w'\]"/.test(code), '★ 四边把手 v-for 已移除（Beta.484 撤销）');
  ok(/data-dir="se"/.test(code), '★ 改为单个右下角把手 data-dir="se"');
  ok(/cursor:\s*nwse-resize/.test(shell), '右下角把手用 nwse-resize 光标');
  ok(/\.fl-foot\s*\{[^}]*padding:\s*[^;]*24px/.test(shell), '★ foot 右侧留白，图标不压文字');
  ok(/\.fl-resize\s*\{[^}]*right:\s*\d+px[^}]*bottom:\s*\d+px/.test(shell), '把手定位右下角小方块');
}

section('6. MCP 运行日志单独落盘');
{
  const logger = read('electron/services/logger.js');
  ok(/mcp-/.test(logger), '★ logger 有 mcp-<date>.log 具名实例分流');
  const float = read('src/components/McpWorkFloat.vue');
  ok(/mcp-|logDir|openLog|openPath/.test(float), '★ MCP 浮窗提供打开独立 log 的入口');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 第 7 节：
 * 沉浸胶囊滚动条是单行横滚兜底的视觉噪音（按钮全可见、仅溢出约 5%），
 * 正解=隐藏原生滚动条视觉、保留 overflow-x:auto 横滚能力，不引入换行。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 第 7 节整节反转：
 * 用户「写作工具栏改为换行，取消横滚」推翻 Beta.475 的「单行横滚 + 隐藏滚动条」——
 * 无横滚即无滚动条可隐藏，故断言改为「换行 + 无 overflow-x + 无 scrollbar-width + 无 ::-webkit-scrollbar 规则」。 */
section('7. 沉浸胶囊：换行、取消横滚（Beta.477 反转 Beta.475）');
{
  const base = strip(read('src/styles/base.css'));
  const bar = /\.app-shell\.immersive \.editor-bar\s*\{([^}]*)\}/.exec(base);
  ok(!!bar, '沉浸胶囊 .editor-bar 规则存在');
  const b = bar ? bar[1] : '';
  ok(!/overflow-x:\s*auto/.test(b), '★★ 无 overflow-x:auto —— 取消横滚（Beta.477）');
  ok(!/scrollbar-width/.test(b), '★★ 无 scrollbar-width —— 已无横滚条可调（Beta.477）');
  ok(!/\.app-shell\.immersive \.editor-bar::-webkit-scrollbar/.test(base),
    '★★ ::-webkit-scrollbar 规则已删除（Beta.477）');
  ok(/flex-wrap:\s*wrap/.test(b), '★★ 胶囊允许换行（Beta.477）');
  const tb = /\.app-shell\.immersive \.editor-bar \.editor-toolbar\s*\{([^}]*)\}/.exec(base);
  ok(!tb || !/flex-wrap:\s*nowrap/.test(tb[1]), '★ 沉浸子工具栏不锁 nowrap');
}

done();
