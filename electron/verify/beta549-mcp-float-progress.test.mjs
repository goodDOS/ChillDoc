/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 新建契约（TDD 先红后绿）：
 *   「check_archive 的桌面浮窗消费未做（仅 MCP SSE 通道）」→ 把长任务进度接入桌面 MCP 运行浮窗
 *   （src/components/McpWorkFloat.vue），显示进度条 / 完成状态 / toast，而不是只给外部 MCP 客户端看 SSE。
 *
 * 概念对齐（concept-web-align）：
 *   · MCP notifications/progress：https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress
 *     （Beta.542/548 已按协议推 SSE；本轮不改协议帧，只加桌面消费端）
 *   · 同源双消费：SSE 流（外部客户端）与桌面渲染进程（McpWorkFloat）消费同一份 emitProgress 产出，
 *     一次 emit 两处都收，不允许两套进度各自计算（避免「SSE 有、桌面没有」的漂移）。
 *   · IPC 事件命名 mcp:progress；预加载暴露 onMcpProgress(cb) 返回退订函数（与 onPermissionChanged 同形）。
 *
 * 功能联动点（feature-linkage）：
 *   产出 = mcp-stream.emitProgress（进度帧）/ emitProgressEnd（收尾帧）→ 消费端 ① SSE ② 主窗口 IPC → McpWorkFloat。
 *   断链形态 = 只广播 SSE 没发 IPC（本轮修的正是这个）；或收尾帧未发导致进度条永不结束。
 *
 * 运行：node electron/verify/beta549-mcp-float-progress.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 新建：桌面浮窗消费长任务进度契约（夹具 + 六节断言） */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 契约测试驱动：createHarness ok/section/done */
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

const require = createRequire(import.meta.url);

/* ---------------- 夹具：fake electron，其余全走真实源码 ---------------- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b549-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class {}
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

const mcpStream = require(path.join(ROOT, 'electron/api/mcp-stream.js'));
const state = require(path.join(ROOT, 'electron/state.js'));

/* ================= 1. 主进程：emitProgress 同源双消费（SSE + mcp:progress IPC） ================= */
section('1. mcp-stream：进度帧同步发到主窗口 IPC（mcp:progress），与 SSE 同一来源');
{
  const src = strip(read('electron/api/mcp-stream.js'));
  ok(/function broadcastToWin\(channel, payload\)/.test(src), '★ 有 broadcastToWin（懒加载 state、无窗口静默）');
  ok(/webContents\.send\(channel, payload\)/.test(src), '确实调 webContents.send 发 IPC');
  ok(/broadcastToWin\('mcp:progress'/.test(src), '★ 通道名 mcp:progress');

  /* 真实调用：注入一个假窗口接收 send */
  const got = [];
  const prevWin = state.win;
  state.win = {
    isDestroyed: () => false,
    webContents: {
      send: (ch, payload) => {
        got.push({ ch, payload });
      }
    }
  };
  try {
    const n = mcpStream.emitProgress('tok-b549', 3, 10, 'check_archive 3/10');
    ok(n === 0, '无 SSE 订阅者时 broadcast 返回 0（不影响）');
    ok(got.length === 1, '★ 桌面窗口收到 1 帧 mcp:progress');
    ok(got[0].ch === 'mcp:progress', '帧通道是 mcp:progress');
    ok(got[0].payload.progressToken === 'tok-b549', '帧带 progressToken');
    ok(got[0].payload.progress === 3 && got[0].payload.total === 10, '帧带 progress / total');
    ok(/check_archive 3\/10/.test(got[0].payload.message), '帧带 message');
    ok(mcpStream.activeToken() === 'tok-b549', 'activeToken 记下最近一次进度令牌');

    /* 收尾帧：done / error */
    got.length = 0;
    mcpStream.emitProgressEnd('done', 'check_archive');
    ok(got.length === 1, '★ emitProgressEnd 发 1 帧收尾');
    ok(got[0].payload.phase === 'done' && got[0].payload.tool === 'check_archive', '收尾帧带 phase=done + tool');
    got.length = 0;
    mcpStream.emitProgressEnd('error', 'check_archive');
    ok(got[0].payload.phase === 'error', '收尾帧带 phase=error');

    /* closeAll 清空令牌：重启后不串任务 */
    mcpStream.closeAll();
    ok(mcpStream.activeToken() === '', 'closeAll 清空 activeProgressToken（防重启后 done 帧关联旧任务）');
    got.length = 0;
    mcpStream.emitProgressEnd('done', 'check_archive');
    ok(got.length === 0, '令牌清空后不再发收尾帧');
  } finally {
    state.win = prevWin;
  }
}

/* ================= 2. mcp.js：tools/call 成功/失败发收尾帧 ================= */
section('2. mcp.js：tools/call 成功 / 失败时给桌面浮窗发收尾帧');
{
  const src = strip(read('electron/api/mcp.js'));
  ok(/emitProgressEnd\('done', name\)/.test(src), '★ 成功分支调 emitProgressEnd(done, name)');
  ok(/emitProgressEnd\('error', name\)/.test(src), '★ 失败分支调 emitProgressEnd(error, name)');
  ok(/require\('\.\/mcp-stream'\)/.test(read('electron/api/mcp.js')), 'mcp.js 引入 mcp-stream');
}

/* ================= 3. preload：暴露 onMcpProgress 订阅 ================= */
section('3. preload：暴露 onMcpProgress(cb) 订阅 mcp:progress（返回退订函数）');
{
  const src = strip(read('electron/preload.js'));
  ok(/onMcpProgress:\s*cb\s*=>/.test(src), '★ 暴露 onMcpProgress');
  ok(/ipcRenderer\.on\('mcp:progress', fn\)/.test(src), '监听 mcp:progress');
  ok(/ipcRenderer\.removeListener\('mcp:progress', fn\)/.test(src), '返回退订函数（卸载不留监听）');
}

/* ================= 4. McpWorkFloat.vue：进度条 + 完成 toast + 订阅/退订 ================= */
section('4. 桌面浮窗：进度区（progressbar）、完成 toast、订阅与卸载退订');
{
  const raw = read('src/components/McpWorkFloat.vue');
  const src = strip(raw);
  ok(/class="mcp-task"[^>]*role="progressbar"/.test(src) || /role="progressbar"/.test(src), '★ 有 role=progressbar 进度区');
  ok(/aria-valuemin|aria-valuenow|aria-valuemax/.test(src), '带 aria-valuemin/now/max（无障碍进度值）');
  ok(/\.pbar\s*mcp-task-bar|class="pbar mcp-task-bar"/.test(raw), '进度条复用全站 .pbar 几何（不另起一套）');
  ok(/class="pg-fill"/.test(src), '填充复用 .pg-fill');
  ok(/onMcpProgress\(onProgress\)/.test(src), '★ 挂载时订阅 onMcpProgress(onProgress)');
  ok(/unsubProgress/.test(src), '保存退订句柄');
  ok(/unsubProgress\(\)/.test(src), '卸载时退订');
  ok(/function onProgress\(d\)/.test(src), '定义 onProgress 帧消费函数');
  ok(/d\.phase === 'done'/.test(src) && /d\.phase === 'error'/.test(src), '区分 done / error 收尾帧');
  ok(/toastInfo\(/.test(src) && /toastErr\(/.test(src), '完成用 toastInfo、失败用 toastErr');
  ok(/scheduleTaskHide|taskHideTimer/.test(src), '收尾后自动收起（定时器）');
  ok(/clearTimeout\(taskHideTimer\)/.test(src), '卸载/新任务时清定时器（不留悬挂）');
}

/* ================= 5. i18n：12 语齐备 7 键 + 繁体机械转写 ================= */
section('5. i18n：tools 域 12 语含 7 个 mcpTask* 键');
{
  const KEYS = [
    'mcpTaskProgress',
    'mcpTaskChecking',
    'mcpTaskDone',
    'mcpTaskFailed',
    'mcpTaskDoneToast',
    'mcpTaskDoneLog',
    'mcpTaskFailedLog'
  ];
  const parts = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^tools\.[^.]+\.js$/.test(f));
  ok(parts.length === 12, `tools 域 12 语文件齐备（${parts.length}）`);
  for (const f of parts) {
    const s = read(`src/i18n/parts/${f}`);
    const miss = KEYS.filter(k => !new RegExp(`\\b${k}\\s*:`).test(s));
    ok(miss.length === 0, `${f} 7 键齐备${miss.length ? '（缺 ' + miss.join(',') + '）' : ''}`);
  }
  /* 繁体：与简体同键，且由 toTw 转写（不手写意译）——按权威表重算比对 */
  const zhCN = read('src/i18n/parts/tools.zh-CN.js');
  const zhTW = read('src/i18n/parts/tools.zh-TW.js');
  ok(/mcpTaskProgress\s*:\s*'长任务进度'/.test(zhCN), '简体源键值正确');
  ok(/mcpTaskChecking\s*:\s*'整库体检中：\{done\}\/\{total\}'/.test(zhCN), '简体计数模板正确');
  ok(/mcpTaskProgress\s*:\s*'長任務進度'/.test(zhTW), '繁体由简体重算（長任務進度）');
  ok(/mcpTaskDoneToast\s*:\s*'長任務完成：\{tool\}'/.test(zhTW), '繁体模板保 {tool} 占位');
}

/* ================= 6. 台账 / 注册 / 文档 ================= */
section('6. 台账 / i18n / 注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/549:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 549 型号');
  ok(/const R549\s*=/.test(ledger), 'R549 台账段存在');
  ok(/const R549ToolsI18n\s*=/.test(ledger), 'R549ToolsI18n 索引段存在');
  ok(/\.\.\.R549,/.test(ledger) && /\.\.\.R549ToolsI18n/.test(ledger), 'R549 段挂入 LEDGER');
  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta549-mcp-float-progress.test.mjs'), '新契约注册进 run-tests');
  ok(exists('验收清单-CloseBook.549-桌面浮窗消费长任务进度.md'), '验收清单 CloseBook.549 存在');
  ok(exists('docs/规格-CloseBook.549-桌面浮窗消费长任务进度.md'), '规格文档 CloseBook.549 存在');
}

done();
fs.rmSync(TMP, { recursive: true, force: true });
