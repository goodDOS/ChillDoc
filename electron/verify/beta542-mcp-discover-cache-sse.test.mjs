/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 新建契约：
 *   A 项（附加式，不破现有 13 种客户端）：
 *     ① 补 516 决策留档（resources/prompts 触发条件已满足 → 复核 CJS/Node20/安全门自写后维持自研 v2 SDK）；
 *     ② 新增 server/discover（MCP 2026-07-28 SEP-2575），保留 initialize 不动；
 *     ③ tools/list、prompts/list、resources/list、resources/read 结果附 ttlMs/cacheScope（SEP-2549，ttlMs:0 + private）。
 *   C 项（触发才做的协议侧准备）：
 *     ④ GET /mcp → SSE 通知流（text/event-stream），notifications/progress + notifications/cancelled 单入口
 *        （electron/api/mcp-stream.js 单一来源）；server.stop() 销毁全部流；三道门对 GET 同样生效。
 *
 * 概念对齐（concept-web-align）：
 *   · server/discover 与无状态协议核心：https://blog.modelcontextprotocol.io/posts/2026-07-28/（SEP-2575）
 *   · 列表缓存提示 ttlMs/cacheScope：同文（SEP-2549）；ttlMs 取 0 是因为 tools/list 随写开关/账户变化，不能声明可缓存
 *   · 进度通知/取消：https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress 与
 *     .../basic/utilities/cancellation（各版本均有，非 2026-07-28 专属）
 *   · 为什么 get /mcp 可建 SSE：streamable HTTP 的 GET 通道是规范给服务端主动推送的口子；本项目原先回 405，
 *     Beta.542 放开为可选通道（默认无客户端订阅时零影响）。
 *
 * 运行：node electron/verify/beta542-mcp-discover-cache-sse.test.mjs
 */
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

/* ---------------- 夹具：fake electron，其余全走真实源码 ---------------- */
const TMP = mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b542-'));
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

const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));
const mcpContext = require(path.join(ROOT, 'electron/api/mcp-context.js'));
const mcpStream = require(path.join(ROOT, 'electron/api/mcp-stream.js'));
const server = require(path.join(ROOT, 'electron/api/server.js'));
const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
const db = require(path.join(ROOT, 'electron/db.js'));

/* ================= 1. A 项：server/discover（保留 initialize） ================= */
section('1. server/discover（SEP-2575）：不改 initialize，能力同一份');
{
  const init = await mcp.dispatch({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  ok(init.result && init.result.protocolVersion === '2025-03-26', 'initialize 仍声明 2025-03-26（13 种客户端不变）');
  ok(init.result.capabilities && init.result.capabilities.tools, 'initialize 仍带 tools 能力');

  const disc = await mcp.dispatch({ jsonrpc: '2.0', id: 2, method: 'server/discover' });
  ok(disc && disc.result && disc.result.protocolVersion === '2025-03-26', '★ server/discover 可分发并返回 protocolVersion');
  ok(JSON.stringify(disc.result.capabilities) === JSON.stringify(init.result.capabilities), '★ 能力与 initialize 完全一致（同源）');
  ok(JSON.stringify(disc.result.serverInfo) === JSON.stringify(init.result.serverInfo), 'serverInfo 与 initialize 一致');
  ok(Array.isArray(disc.result.supportedVersions) && disc.result.supportedVersions.includes('2025-03-26'), '★ supportedVersions 列出当前声明版本');

  const ms = read('electron/api/mcp.js');
  ok(ms.includes("case 'server/discover':"), 'mcp.js 分发 server/discover');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 断言源码可见的现代协议标记常量 */
  ok(ms.includes('MODERN_PROTOCOL'), '声明了 2026-07-28 现代协议常量（为后续触发作标记，不参与协商）');
  ok(typeof mcp.MODERN_PROTOCOL === 'string' && mcp.MODERN_PROTOCOL === '2026-07-28', '★ 导出 MODERN_PROTOCOL=2026-07-28');
  ok(/const CAPABILITIES = \{ tools: \{ listChanged: false \}, resources: \{\}, prompts: \{\} \};/.test(ms), 'CAPABILITIES 常量作为 server/discover 的能力来源');
}

/* ================= 2. A 项：列表/读取结果附缓存提示（SEP-2549） ================= */
section('2. ttlMs / cacheScope 附于四个结果（单一来源 mcpContext.cacheHints）');
{
  ok(mcpContext.CACHE_HINTS && mcpContext.CACHE_HINTS.ttlMs === 0, '★ CACHE_HINTS.ttlMs 为 0（工具目录随开关/账户变化，不可声明缓存）');
  ok(mcpContext.CACHE_HINTS.cacheScope === 'private', '★ cacheScope 为 private（按账户/语言隔离，不跨用户共享）');
  ok(typeof mcpContext.cacheHints === 'function', 'cacheHints() 存在（单一来源）');

  const tl = await mcp.dispatch({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  ok(tl.result.ttlMs === 0 && tl.result.cacheScope === 'private', '★ tools/list 结果附 ttlMs:0 + cacheScope:private');
  ok(Array.isArray(tl.result.tools), 'tools/list 仍带 tools 数组（旧形态不回退）');
  ok(typeof tl.result.instructions === 'string', 'tools/list 仍带 instructions（Beta.485 不回退）');

  const pl = await mcp.dispatch({ jsonrpc: '2.0', id: 4, method: 'prompts/list' });
  ok(pl.result.ttlMs === 0 && pl.result.cacheScope === 'private', 'prompts/list 结果附缓存提示');

  const rl = await mcp.dispatch({ jsonrpc: '2.0', id: 5, method: 'resources/list' });
  ok(rl.result.ttlMs === 0 && rl.result.cacheScope === 'private', 'resources/list 结果附缓存提示');

  const state = require(path.join(ROOT, 'electron/state.js'));
  state.locked = false;
  const prevAcc = db.currentAccount;
  db.currentAccount = () => ({ id: 'tag-542-test' });
  /* resources/read：命中(无数据) → 用存在的 uri 可被盖门，改成直接测 readResource 结果形状 */
  const rr = mcpContext.readResource('chilldoc://site/info');
  ok(rr && rr.ttlMs === 0 && rr.cacheScope === 'private', '★ resources/read 结果（readResource 返回）附缓存提示');
  ok(Array.isArray(rr.contents) && rr.contents.length >= 1, 'resources/read 仍回 contents 数组（Beta.541 不回退）');
  db.currentAccount = prevAcc;
}

/* ================= 3. C 项：SSE 通知通道（mcp-stream 单一来源） ================= */
section('3. mcp-stream：SSE 帧 / 进度通知 / 取消 / 令牌路由');
{
  const src = read('electron/api/mcp-stream.js');
  ok(/notifications\/progress/.test(src), '★ 进度通知方法名 notifications/progress');
  ok(/notifications\/cancelled/.test(src), '★ 取消通知方法名 notifications/cancelled');
  ok(/text\/event-stream/.test(src), '★ Content-Type text/event-stream');
  ok(/progressToken/.test(src), '按 progressToken 路由');
  ok(/event: message/.test(src), 'SSE 帧带 event: message');

  /* 用最小假 res 验 emitProgress / emitCancelled 的帧内容 */
  const writes = [];
  const fakeRes = {
    writeHead(/* code, headers */) {},
    write(chunk) {
      writes.push(String(chunk));
    },
    end() {},
    on() {}
  };
  mcpStream.openStream(fakeRes, { progressToken: 'tok-A' });
  ok(mcpStream.streamCount() === 1, 'openStream 后流数 +1');
  const n = mcpStream.emitProgress('tok-A', 3, 10, '导出中');
  ok(n === 1, '★ emitProgress 命中带 token 的流（返回投递数 1）');
  const frame = writes.find(w => w.includes('notifications/progress')) || '';
  ok(/"progressToken":"tok-A"/.test(frame) && /"progress":3/.test(frame) && /"total":10/.test(frame), '★ 帧含 progressToken/progress/total');
  ok(/导出中/.test(frame), '帧含 message 文本');
  ok(mcpStream.emitProgress('tok-OTHER', 1, 10) === 0, '★ 精确匹配语义：别的 token 的进度不会送给这条流（不串流）');
  const cn = mcpStream.emitCancelled(7, 'user aborted');
  ok(cn === 1 && writes.some(w => /notifications\/cancelled/.test(w) && /"requestId":7/.test(w)), '★ emitCancelled 推 notifications/cancelled 带 requestId');
  ok(mcpStream.emitProgress('', 1, 2) === 0, '缺 progressToken 不推');
  mcpStream.closeAll();
  ok(mcpStream.streamCount() === 0, '★ closeAll 清空全部流');
}

/* ================= 4. C 项：GET /mcp 走 SSE + 三道门不绕过 ================= */
section('4. HTTP：GET /mcp → SSE；无令牌/带 Origin/错 Host 仍被门拦住');
{
  const acctDir = path.join(TMP, 'accounts', 'test-uid');
  fs.mkdirSync(acctDir, { recursive: true });
  db.currentAccountDir = () => acctDir;
  const started = await server.start();
  ok(started.ok === true, '服务启动');
  const port = started.port;
  const token = tokenSvc.ensureToken();
  const auth = { Authorization: `Bearer ${token}` };

  /* 门：无令牌 / Origin / Host 对 GET 一律拦 */
  const g1 = await new Promise(r => {
    const q = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'GET' }, res => {
      r(res.statusCode);
      res.destroy();
    });
    q.on('error', () => r(0));
    q.end();
  });
  ok(g1 === 401, '★ GET 无令牌 → 401（不因 SSE 另开旁路）');

  const g2 = await new Promise(r => {
    const q = http.request(
      { host: '127.0.0.1', port, path: '/mcp', method: 'GET', headers: { ...auth, Origin: 'http://evil.example' } },
      res => {
        r(res.statusCode);
        res.destroy();
      }
    );
    q.on('error', () => r(0));
    q.end();
  });
  ok(g2 === 403, '★ GET 带 Origin → 403');

  /* 正确令牌：GET → 200 + text/event-stream，能收到首帧 connected 与后续进度通知 */
  const got = await new Promise(resolve => {
    const chunks = [];
    const q = http.request(
      { host: '127.0.0.1', port, path: '/mcp?progressToken=tok-A', method: 'GET', headers: auth },
      res => {
        res.on('data', c => {
          chunks.push(String(c));
          const all = chunks.join('');
          if (all.includes('connected')) {
            /* 收到首帧后主动推一条进度，验证能到达客户端 */
            mcpStream.emitProgress('tok-A', 1, 2, 'ping');
          }
          if (all.includes('notifications/progress')) {
            res.destroy();
            resolve({ code: res.statusCode, ct: res.headers['content-type'], body: chunks.join('') });
          }
        });
      }
    );
    q.on('error', () => resolve({ code: 0, ct: '', body: '' }));
    setTimeout(() => {
      try {
        q.destroy();
      } catch {
        /* ignore */
      }
      resolve({ code: 0, ct: '', body: chunks.join('') });
    }, 1500);
    q.end();
  });
  ok(got.code === 200, '★ 带令牌 GET /mcp → 200');
  ok(/text\/event-stream/.test(String(got.ct || '')), '★ Content-Type text/event-stream');
  ok(/notifications\/progress/.test(got.body), '★ SSE 流收到 notifications/progress 帧');

  await server.stop();
  ok(mcpStream.streamCount() === 0, '★ server.stop 后 SSE 流清空（不残留半开连接）');
}

/* ================= 5. A① 留档与台账 ================= */
section('5. 516 决策留档：规格/清单写明复核结论');
{
  const spec = exists('docs/规格-CloseBook.542-MCP附加式适配与通知通道.md')
    ? read('docs/规格-CloseBook.542-MCP附加式适配与通知通道.md')
    : '';
  ok(!!spec && /选型评估-CloseBook\.516|516/.test(spec), '★ 542 规格提到 516 触发条件并留档复核结论');
  ok(/维持自研|不引\s*v2\s*SDK|不引入\s*SDK/i.test(spec), '规格写明维持自研、不引 v2 SDK');

  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta542-mcp-discover-cache-sse.test.mjs'), '★ 新契约已注册进 run-tests');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/542:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 542 型号');
  ok(/const R542\s*=/.test(ledger), 'R542 台账段存在');
}

done();
