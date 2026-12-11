/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 新建契约：MCP 工作浮窗补齐「刷新 + 自动刷新到最新」，与运行浮窗同源
 *
 * 【用户诉求（本轮消息）】
 *   「mcp运行浮窗缺少刷新按钮、自动刷新到最新，应移植运行日志功能」
 *
 * 【概念联网对齐（concept-web-align）】
 *   - Manual refresh：「用户主动触发重新读取数据源」；运行浮窗的实现是 log:read 拉当日日志尾部 + 成功后 600ms 绿色对勾 +
 *     失败抖动/红色反馈，区别于「实时流」。
 *   - Auto-follow / tail -f：「视图始终跟随最新输出滚动到底部，用户向上翻看历史时暂停跟随」。
 *     运行浮窗的 onLogLine 推送 = 向 tail 追加；MCP 浮窗原本也 push 了就 scrollToBottom，但缺「手动重读历史」这一半
 *     → 用户认为「缺少刷新、不能自动到最新」（例如浮窗打开前已产生的 [MCP] 行、或浮窗被折叠/切走后积压）。
 *   - Log tail with pause on scroll：DevTools Console / Datadog Live Tail / docker logs -f 的共同交互——
 *     底部时不打断；用户滚上去看历史就不抢滚动位置（不打断阅读）。
 *
 * 【功能联动点（feature-linkage）】
 *   产出 = 「日志读取与订阅」能力（A.logRead / A.onLogLine / FloatShell.scrollToBottom）。
 *   消费端 = ① 运行浮窗（本来就有）② MCP 浮窗（本轮补齐）③ 两处必须同口径（同一 IPC、同一滚动容器、同一空态判定）。
 *   断链形态 = 只有推送没有重读 → 打开浮窗看不到此前已有的工作记录；只 scrollToBottom 不看用户是否在底部 → 抢滚动。
 *
 * 【本契约守什么】
 *   1. 刷新按钮：MCP 浮窗 #actions 有 refresh 图标的按钮（一形一义：refresh=重新读取，不做「恢复运行」），
 *      带 spin/ok/err 三态（与运行浮窗同一套语义），i18n 标题走 settings.refreshNow。
 *   2. 挂载即拉历史：setup 阶段 refresh()，不只依赖 onMounted（推送与重读同源，打开即可见已有记录）。
 *   3. 自动刷新到最新：追加行后 scrollToBottom；但仅当用户视图在底部附近才跟随（auto-follow），向上翻看时不抢滚动。
 *   4. 空态判据单一来源：日志列与「是否已加载」分离，避免「重读覆盖后误报等待中」。
 *   5. 计数与尾注同口径：条数、跟随状态（实时 / 已暂停跟随）一次读全。
 *   6. 台账 R480 登记并入 LEDGER、run-tests 注册本契约。
 *
 * 运行：node electron/verify/beta480-mcp-float-refresh.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

const mcp = read('src/components/McpWorkFloat.vue');
const mcpCode = strip(mcp);
const run = read('src/components/FloatLog.vue');
const runCode = strip(run);
const shell = read('src/components/FloatShell.vue');
const zh = read('src/i18n/parts/tools.zh-CN.js');

section('1. 刷新按钮：MCP 浮窗标题栏有「重新读取」按钮（一形一义）');
{
  ok(/<template\s+#actions>/.test(mcpCode), '#actions 插槽仍然存在');
  ok(/@click="refresh"/.test(mcpCode), '★ 刷新按钮绑 refresh()');
  ok(/name="refresh"/.test(mcpCode), '★ 图标用 refresh（刷新语义；恢复运行仍是 rotate-cw）');
  ok(/t\('settings\.refreshNow'\)/.test(mcpCode), '按钮 title 复用 settings.refreshNow（与运行浮窗同一文案键）');
  ok(
    /:class="\{[^}]*spin/.test(mcpCode) && /:class="\{[^}]*ok/.test(mcpCode) && /:class="\{[^}]*err/.test(mcpCode),
    '★ 刷新三态类 spin/ok/err 与运行浮窗同口径'
  );
  ok(
    /\.fl-btn\.spin\s+:deep\(svg\)/.test(mcp) && /\.fl-btn\.ok\s*\{/.test(mcp) && /\.fl-btn\.err\s*\{/.test(mcp),
    '三态样式（旋转/成功/失败）本组件自带'
  );
}

section('2. 刷新实现同源：同一 IPC、同一滚动容器、同一反馈');
{
  ok(/async function refresh\(\)/.test(mcpCode), '★ 定义了 refresh()');
  ok(/A\.logRead\(\)/.test(mcpCode), '★ 走 A.logRead()（与运行浮窗同一通道，不新写 IPC）');
  ok(/shell\.value\.scrollToBottom\(\)|scrollToBottom\(\)/.test(mcpCode), '刷新后滚到底（自动到最新）');
  ok(/toastErr\(e, t\('settings\.runlogRefreshFailed'\)\)/.test(mcpCode), '失败提示复用 settings.runlogRefreshFailed');
  ok(
    /refreshing/.test(mcpCode) && /justOk/.test(mcpCode) && /justErr/.test(mcpCode),
    '三个状态位齐全（防重复点击 / 成功 / 失败）'
  );
  // 与运行浮窗同口径：同样过滤/截断，不各写一套解析
  ok(/A\.logRead\(\)/.test(runCode), '运行浮窗同样走 A.logRead()（两处同源）');
}

section('3. 自动刷新到最新：追加即跟随，但用户翻看历史时不抢滚动');
{
  ok(/function atBottom\(/.test(mcpCode), '★ 有「视图是否贴底」判据函数');
  ok(
    /el\.scrollHeight\s*-\s*el\.scrollTop\s*-\s*el\.clientHeight/.test(mcpCode),
    '判据用 scrollHeight-scrollTop-clientHeight（贴底容差）'
  );
  ok(/follow/.test(mcpCode), '★ 用跟随开关控制是否抢滚动');
  const pushBody = /function pushLine\(entry\)\s*\{([\s\S]*?)\n\}\n/.exec(mcpCode);
  ok(Boolean(pushBody), 'pushLine 存在');
  ok(
    pushBody && /scrollIfFollow/.test(pushBody[1]),
    '★ pushLine 追加后走 scrollIfFollow（仅在跟随态滚到底，不打断向上翻看）'
  );
  ok(
    /function scrollIfFollow\(\)\s*\{([\s\S]*?)\n\}/.test(mcpCode) &&
      /follow\.value/.test(/function scrollIfFollow\(\)\s*\{([\s\S]*?)\n\}/.exec(mcpCode)[1]),
    'scrollIfFollow 以 follow 为闸门'
  );
  ok(/@scroll=/.test(mcpCode) || /onBodyScroll/.test(mcpCode), '★ 监听日志容器滚动以更新跟随状态');
}

section('4. 挂载即拉历史 + 空态与已加载分离');
{
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 时序口径收紧：
  //   Beta.480 原文要求「setup 顶层同步 refresh()」，但那时组件未挂载、shell 为 null，滚不到底（真机上等于没做）。
  //   Beta.492 改为与运行浮窗同序：onMounted 内 await refresh() 先于订阅推送。断言随之从「setup 顶层」改为「onMounted 内 + 先于订阅」。
  const mount = /onMounted\(async \(\) => \{([\s\S]*?)\n\}\);/.exec(mcpCode);
  const mountBody = mount ? mount[1] : '';
  ok(/await refresh\(\);/.test(mountBody), '★ onMounted 内先 await 拉一次历史（打开即可见已有记录，且此时已挂载可滚到底）');
  ok(
    mountBody.indexOf('await refresh();') < mountBody.indexOf('onLogLine'),
    '拉历史先于订阅推送（Beta.492 与运行浮窗同序）'
  );
  ok(
    /onScrollThrough|handleBodyScroll/.test(mcpCode) || /function onBodyScroll/.test(mcpCode),
    '滚动处理函数存在且具名'
  );
  ok(
    /:role="follow \? 'log' : 'log'"/.test(mcpCode) || /role="log"/.test(mcpCode),
    '日志区仍是 role=log（无障碍不回退）'
  );
  ok(/aria-live="polite"/.test(mcpCode), 'aria-live 保留');
}

section('5. 文案：i18n 键齐（简体唯一源，其余语由同步脚本产出）');
{
  ok(/mcpFollowOn:/.test(zh), '★ 新增 mcpFollowOn（跟随中）');
  ok(/mcpFollowOff:/.test(zh), '★ 新增 mcpFollowOff（已暂停跟随）');
  ok(/mcpFloatFoot:/.test(zh), '★ 新增 mcpFloatFoot（尾注：条数 · 模式）');
  ok(/mcpLogCount:/.test(zh), '条数文案键沿用 mcpLogCount（不另立新键）');
  ok(/mcpReloadedLog:/.test(zh), '重读成功写入一条工作记录（用户能对上「我点的那一下」）');
  ok(/mcpReloadedLog/.test(mcpCode), '重读成功后 push 一行（与暂停/终止同口径）');
}

section('6. 共享外壳：滚动容器暴露给内容侧（能力不断链）');
{
  ok(/function scrollToBottom\(\)/.test(shell), '外壳仍暴露 scrollToBottom');
  ok(/const body = ref\(null\)/.test(shell), '外壳持有 .fl-body 引用');
  ok(/defineExpose\(\{/.test(shell), '外壳暴露方法给内容侧');
}

section('7. 共享外壳与台账');
{
  ok(
    /function bodyEl\(\)/.test(strip(shell)) && /defineExpose\(\{\s*scrollToBottom,\s*bodyEl/.test(strip(shell)),
    '★ 外壳暴露 bodyEl()（贴底判据走外壳唯一出口，内容侧不抓 DOM）'
  );
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/const R480 = \[/.test(ledger), '★ 台账新增 R480');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 'refresh();' 段随迁移退役（由 R492 的 'await refresh();' 段承载），
   * R480 数组直接移除该段、仍以 ...R480 整体并入；本断言恢复常规写法与 beta481 的相邻断言兼容。 */
  ok(/\.\.\.R480\n\]|\.\.\.R480\];|\.\.\.R480,/.test(ledger), 'R480 并入 LEDGER');
  ok(/480:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 480 轮型号');
  const rt = read('scripts/run-tests.mjs');
  ok(/'electron\/verify\/beta480-mcp-float-refresh\.test\.mjs'/.test(rt), '★ run-tests 注册本契约');
}

done();
