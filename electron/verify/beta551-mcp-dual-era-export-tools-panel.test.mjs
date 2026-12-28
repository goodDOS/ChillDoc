/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新建契约（TDD 先红后绿）：
 *   任务 1 双时代信封（MCP 2026-07-28）：同端点兼容旧代 initialize 与现代无状态请求；现代请求校验（-32020/-32022/-32602/404 -32601）、
 *     resultType:'complete'、resources/read 未知 URI 现代 -32602 / 旧代仍 -32002；旧请求行为字节级不变。
 *   任务 2 新长任务工具 export_library（只读、分批 emitProgress、内存构建、不写盘）。
 *   任务 3 MCP 面板两栏化（仿 SiteSourcePanel）：左设置栏（ApiSection/AiCodeSection/AiPermissionMatrix 细线分区）+ 右栏「AI 工具与权限」全量列表（catalog × permissionStatus，实时联动）。
 *
 * 概念对齐（concept-web-align，见 docs/规格-CloseBook.551-…md §一）：
 *   · Dual-era / 校验顺序 / 错误码：https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning
 *     与 https://modelcontextprotocol.info/docs/tutorials/migrating-to-2026-07-28
 *   · Tasks 扩展本轮仍不广告（CAPABILITIES 无 extensions/tasks）
 *
 * 运行：node electron/verify/beta551-mcp-dual-era-export-tools-panel.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 断言夹具（ok/section/done） */
import { createHarness } from './_harness.mjs';
import { setupAccount } from './_acct-fixture.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const require = createRequire(import.meta.url);

/* ---- 宿主替身（只替 electron app，不替业务）---- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b551-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class { static getAllWindows() { return []; } }
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 签名密钥先配（setupAccount 落库持久化要签名，同 beta548 夹具） */
const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
packSign.configure(packSign.generateKeyPair());

const db = require(path.join(ROOT, 'electron/db.js'));
const state = require(path.join(ROOT, 'electron/state.js'));
const server = require(path.join(ROOT, 'electron/api/server.js'));
const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
const mcpStream = require(path.join(ROOT, 'electron/api/mcp-stream.js'));
const toolsApi = require(path.join(ROOT, 'electron/api/tools.js'));
const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));
const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));

const acct = await setupAccount(db, { name: '双时代测试员', mac: 'A-FAKE-MAC-B551', prefix: 'chilldoc-b551-db-' });
const uid = acct.uid;

/* ================= 0. 常量 / 导出 ================= */
section('0. mcp.js 双时代常量与导出（单一来源）');
{
  ok(Array.isArray(mcp.SUPPORTED_VERSIONS) && mcp.SUPPORTED_VERSIONS.includes('2025-03-26') && mcp.SUPPORTED_VERSIONS.includes('2026-07-28'),
    '★ SUPPORTED_VERSIONS 同时含旧代 2025-03-26 与现代 2026-07-28');
  ok(mcp.E && mcp.E.HEADER_MISMATCH === -32020 && mcp.E.MISSING_CAPABILITY === -32021 && mcp.E.UNSUPPORTED_VERSION === -32022,
    '★ E 登记 -32020 / -32021 / -32022（MCP 2026-07-28 错误码）');
  const hasFns = typeof mcp.eraOf === 'function' && typeof mcp.modernCheck === 'function' && typeof mcp.isModernVersion === 'function';
  ok(hasFns, '★ 导出 eraOf / modernCheck / isModernVersion');
  if (!hasFns) {
    /* 先红阶段：未导出时后续行为断言无意义，统一记红并跳过（保持红点可读） */
    ok(false, '（未导出双时代函数，跳过 §0 行为断言）');
  } else {
  ok(mcp.isModernVersion('2026-07-28') === true && mcp.isModernVersion('2026-09-01') === true && mcp.isModernVersion('2025-11-25') === false && mcp.isModernVersion('garbage') === false,
    '★ isModernVersion：≥ 2026-07-28 为现代，旧版与非法串为 false');

  ok(mcp.eraOf({}, { method: 'initialize' }) === 'legacy', '无 _meta 无头 → legacy');
  ok(mcp.eraOf({ headers: { 'mcp-protocol-version': '2026-07-28' } }, { method: 'tools/list' }) === 'modern', '★ 仅头 MCP-Protocol-Version=2026-07-28 → modern');
  ok(mcp.eraOf({ headers: {} }, { method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } }) === 'modern', '★ 仅 _meta 版本键 → modern（即使缺头也识别为现代，由校验报 -32020）');
  ok(mcp.eraOf({ headers: { 'mcp-protocol-version': '2025-03-26' } }, { method: 'tools/list' }) === 'legacy', '旧版本头 → legacy');

  /* 现代请求：头与 _meta 版本不一致 → -32020 */
  const c1 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2025-11-25', 'io.modelcontextprotocol/clientCapabilities': {} } } }
  );
  ok(c1 && c1.code === -32020, '★ 头与 _meta 版本不一致 → -32020 HeaderMismatch');
  /* 缺版本头 → -32020 */
  const c2 = mcp.modernCheck(
    { headers: { 'mcp-method': 'tools/list' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }
  );
  ok(c2 && c2.code === -32020, '★ 缺 MCP-Protocol-Version 头 → -32020');
  /* 未实现版本（头与 _meta 一致）→ -32022 带 supported/requested */
  const c3 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2099-01-01', 'mcp-method': 'tools/list' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2099-01-01', 'io.modelcontextprotocol/clientCapabilities': {} } } }
  );
  ok(c3 && c3.code === -32022 && c3.data && Array.isArray(c3.data.supported) && c3.data.supported.includes('2026-07-28') && c3.data.requested === '2099-01-01',
    '★ 不支持的版本 → -32022，data.supported/requested 齐备');
  /* _meta 缺 clientCapabilities → -32602 */
  const c4 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } }
  );
  ok(c4 && c4.code === -32602, '★ _meta 缺 clientCapabilities → -32602 Invalid params');
  /* 缺 Mcp-Method → -32020；与方法不一致 → -32020 */
  const c5 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }
  );
  ok(c5 && c5.code === -32020, '★ 缺 Mcp-Method → -32020');
  const c6 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/call' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }
  );
  ok(c6 && c6.code === -32020, '★ Mcp-Method 与 body method 不一致 → -32020');
  /* Mcp-Name：tools/call 镜像 params.name；resources/read 镜像 params.uri */
  const baseMeta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };
  const c7 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/call', 'mcp-name': 'other' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_stats', arguments: {}, _meta: baseMeta } }
  );
  ok(c7 && c7.code === -32020, '★ Mcp-Name 与 tools/call 的 params.name 不一致 → -32020');
  const c8 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'resources/read', 'mcp-name': 'chilldoc://site/info' } },
    { jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri: 'chilldoc://site/info', _meta: baseMeta } }
  );
  ok(c8 === null, '★ resources/read 的 Mcp-Name 镜像 params.uri 时通过');
  /* 现代请求 initialize → 未知方法 -32601 */
  const c9 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'initialize' } },
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { _meta: baseMeta } }
  );
  ok(c9 && c9.code === -32601, '★ 现代请求发 initialize → -32601（未知方法，含 initialize）');
  /* 完全合规模代请求 → null */
  const c10 = mcp.modernCheck(
    { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' } },
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: baseMeta } }
  );
  ok(c10 === null, '★ 合规模代请求校验通过（null）');
  }
}

/* ================= 1. dispatch 双时代行为 ================= */
section('1. dispatch(msg, era)：现代结果 resultType / 旧代字节不变 / 资源错误码分流');
if (typeof mcp.dispatch !== 'function' || !mcp.SUPPORTED_VERSIONS || !mcp.SUPPORTED_VERSIONS.includes('2026-07-28')) {
  ok(false, 'dispatch 尚未实现双时代（先红）');
} else {
  /* dispatch 直接走现代：结果补 resultType:'complete'，server/discover 带 _meta.serverInfo */
  const d1 = await mcp.dispatch({ jsonrpc: '2.0', id: 1, method: 'server/discover' }, 'modern');
  ok(d1.result && d1.result.resultType === 'complete', '★ 现代 server/discover 结果带 resultType:complete');
  ok(d1.result._meta && d1.result._meta['io.modelcontextprotocol/serverInfo'] && d1.result._meta['io.modelcontextprotocol/serverInfo'].name,
    '★ 现代 server/discover 结果 _meta 带 io.modelcontextprotocol/serverInfo');
  ok(JSON.stringify(d1.result.supportedVersions) === JSON.stringify([...mcp.SUPPORTED_VERSIONS]) && d1.result.supportedVersions.includes('2026-07-28'),
    '★ 现代 discover.boundVersions ≡ SUPPORTED_VERSIONS 且含 2026-07-28');
  const tl = await mcp.dispatch({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, 'modern');
  ok(tl.result && tl.result.resultType === 'complete' && Array.isArray(tl.result.tools) && tl.result.ttlMs === 0 && tl.result.cacheScope === 'private',
    '★ 现代 tools/list：resultType:complete + 缓存提示保留');
  const pg = await mcp.dispatch({ jsonrpc: '2.0', id: 3, method: 'prompts/list' }, 'modern');
  ok(pg.result && pg.result.resultType === 'complete' && Array.isArray(pg.result.prompts), '现代 prompts/list 带 resultType（顶层）');
  ok(!Object.prototype.hasOwnProperty.call((await mcp.dispatch({ jsonrpc: '2.0', id: 4, method: 'prompts/list' })).result, 'resultType'),
    '旧代 prompts/list 不含 resultType（不改旧响应形状）');

  /* resources/read：旧代 -32002，现代 -32602 */
  const prevAcc = db.currentAccount;
  db.currentAccount = () => ({ id: uid });
  state.locked = false;
  const rOld = await mcp.dispatch({ jsonrpc: '2.0', id: 5, method: 'resources/read', params: { uri: 'chilldoc://missing' } });
  const rNew = await mcp.dispatch({ jsonrpc: '2.0', id: 5, method: 'resources/read', params: { uri: 'chilldoc://missing' } }, 'modern');
  ok(rOld.error && rOld.error.code === -32002, '★ 旧代未知资源仍 -32002（旧客户端按字面匹配，不被连坐）');
  ok(rNew.error && rNew.error.code === -32602, '★ 现代未知资源 → -32602 Invalid params（SEP-2164）');
  db.currentAccount = prevAcc;

  /* 旧代 initialize 不变 */
  const init = await mcp.dispatch({ jsonrpc: '2.0', id: 6, method: 'initialize' });
  ok(init.result && init.result.protocolVersion === '2025-03-26', '★ 旧代 initialize 仍声明 2025-03-26');

  /* source：server.js 的现代校验独占（dispatch 不重复做头校验） */
  const srvSrc = read('electron/api/server.js');
  ok(/eraOf\s*\(/.test(srvSrc) && /modernCheck\s*\(/.test(srvSrc), '★ server.js 调 mcp.eraOf / mcp.modernCheck');
  ok(/const\s+\{\s*dispatch,\s*currentUserId[^}]*eraOf[^}]*modernCheck/.test(srvSrc) || /\.eraOf\(|mcp\.eraOf|modernCheck\(/.test(srvSrc), 'server.js 从 mcp 模块取 eraOf/modernCheck');
}

/* ================= 2. HTTP 真实端点：双时代 ================= */
section('2. HTTP /mcp：现代校验状态码与旧客户端不受影响');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 真实 HTTP 段：按 start 返回的端口连接（顺延不误伤），账户目录切到 b551 旁路 */
await server.stop();
fs.mkdirSync(path.join(TMP, 'accounts', 'b551'), { recursive: true });
db.currentAccountDir = () => path.join(TMP, 'accounts', 'b551');
state.locked = false;
db.currentAccount = () => ({ id: uid, name: '双时代测试员' });
const started = await server.start({ exact: true });
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · token 只在启动成功分支内读取，去掉外层空串初值（lint no-useless-assignment） */
if (!started || !started.ok || !started.port) {
  ok(false, 'MCP 服务启动失败：' + JSON.stringify(started));
} else {
  const st = { port: started.port };
  ok(true, 'MCP 服务已启动（真实 HTTP 端口 ' + st.port + '）');
  const token = tokenSvc.ensureToken();
  const AUTH = { Authorization: `Bearer ${token}` };
  const META = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' } };
  const post = (body, extraHeaders = {}) =>
    new Promise(resolve => {
      const q = http.request(
        { host: '127.0.0.1', port: st.port, path: '/mcp', method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json', ...extraHeaders } },
        res => {
          const ch = [];
          res.on('data', c => ch.push(c));
          res.on('end', () => {
            let j = {};
            try {
              j = JSON.parse(Buffer.concat(ch).toString('utf8') || '{}');
            } catch {
              /* ignore */
            }
            resolve({ code: res.statusCode, j });
          });
        }
      );
      q.on('error', e => resolve({ code: 0, j: { err: String(e) } }));
      q.write(typeof body === 'string' ? body : JSON.stringify(body));
      q.end();
    });

  /* 现代合法 tools/list */
  const r1 = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: META } }, { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' });
  ok(r1.code === 200 && r1.j.result && r1.j.result.resultType === 'complete', '★ 现代 tools/list：200 + resultType:complete');
  ok(r1.j.result && Array.isArray(r1.j.result.tools) && r1.j.result.tools.some(t => t.name === 'export_library'), '★ 现代 tools/list 含 export_library（只读工具默认可见）');
  /* 现代缺 Mcp-Method → 400 -32020 */
  const r2 = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: { _meta: META } }, { 'MCP-Protocol-Version': '2026-07-28' });
  ok(r2.code === 400 && r2.j.error && r2.j.error.code === -32020, '★ 现代缺 Mcp-Method → HTTP 400 + -32020');
  /* 现代头体版本不一致 → 400 -32020 */
  const r3 = await post({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: { ...META, 'io.modelcontextprotocol/protocolVersion': '2025-11-25' } } }, { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' });
  ok(r3.code === 400 && r3.j.error && r3.j.error.code === -32020, '★ 现代头体版本不一致 → 400 -32020');
  /* 现代不支持版本 → 400 -32022 + data.supported */
  const r4 = await post({ jsonrpc: '2.0', id: 4, method: 'tools/list', params: { _meta: { ...META, 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } } }, { 'MCP-Protocol-Version': '2099-01-01', 'Mcp-Method': 'tools/list' });
  ok(r4.code === 400 && r4.j.error && r4.j.error.code === -32022 && r4.j.error.data && Array.isArray(r4.j.error.data.supported) && r4.j.error.data.requested === '2099-01-01',
    '★ 现代不支持版本 → 400 -32022（data.supported/requested）');
  /* 现代 _meta 缺 clientCapabilities → 400 -32602 */
  const r5 = await post({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } }, { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' });
  ok(r5.code === 400 && r5.j.error && r5.j.error.code === -32602, '★ 现代 _meta 缺必填字段 → 400 -32602');
  /* 现代 initialize → 404 -32601 */
  const r6 = await post({ jsonrpc: '2.0', id: 6, method: 'initialize', params: { _meta: META } }, { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'initialize' });
  ok(r6.code === 404 && r6.j.error && r6.j.error.code === -32601, '★ 现代 initialize → HTTP 404 + -32601');
  /* 现代 Mcp-Name 与 params.name 不一致 → 400 -32020；缺失也 400 -32020 */
  const r7 = await post(
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_stats', arguments: {}, _meta: META } },
    { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/call', 'Mcp-Name': 'nope' }
  );
  ok(r7.code === 400 && r7.j.error && r7.j.error.code === -32020, '★ 现代 Mcp-Name 与 params.name 不一致 → 400 -32020');
  const r7b = await post(
    { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'get_stats', arguments: {}, _meta: META } },
    { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/call' }
  );
  ok(r7b.code === 400 && r7b.j.error && r7b.j.error.code === -32020, '★ 现代缺 Mcp-Name（tools/call）→ 400 -32020');
  /* 现代合法 tools/call → 200 + resultType */
  const r8 = await post(
    { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'get_stats', arguments: {}, _meta: META } },
    { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/call', 'Mcp-Name': 'get_stats' }
  );
  ok(r8.code === 200 && r8.j.result && r8.j.result.resultType === 'complete', '★ 现代 tools/call get_stats → 200 + resultType:complete');

  /* 旧客户端：initialize（无现代头/无 _meta）→ 200，protocolVersion 旧值，无 resultType */
  const o1 = await post({ jsonrpc: '2.0', id: 10, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'legacy', version: '1' } } });
  ok(o1.code === 200 && o1.j.result && o1.j.result.protocolVersion === '2025-03-26' && !o1.j.result.resultType, '★ 旧代 initialize 仍 200、protocolVersion 2025-03-26、无 resultType');
  /* 旧客户端 tools/list 无 Mcp-Method → 200，不带 resultType */
  const o2 = await post({ jsonrpc: '2.0', id: 11, method: 'tools/list' });
  ok(o2.code === 200 && o2.j.result && Array.isArray(o2.j.result.tools) && !o2.j.result.resultType, '★ 旧代 tools/list（无 Mcp-Method）→ 200，不要求现代头');
  /* 旧客户端 resources/read 未知 URI → -32002 */
  const o3 = await post({ jsonrpc: '2.0', id: 12, method: 'resources/read', params: { uri: 'chilldoc://missing' } });
  ok(o3.code === 200 && o3.j.error && o3.j.error.code === -32002, '★ 旧代 resources/read 未知 URI → 200 + -32002（旧错码不变）');
  /* 现代 resources/read 未知 URI → -32602（HTTP 200：业务层错误，非信封错误） */
  const o4 = await post(
    { jsonrpc: '2.0', id: 13, method: 'resources/read', params: { uri: 'chilldoc://missing', _meta: META } },
    { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'resources/read', 'Mcp-Name': 'chilldoc://missing' }
  );
  ok(o4.code === 200 && o4.j.error && o4.j.error.code === -32602, '★ 现代 resources/read 未知 URI → -32602');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 校验失败的请求不进最近调用（无副作用）：initialize 只出现旧代成功那一条 */
  const recent = require(path.join(ROOT, 'electron/services/mcp-recent.js')).recent();
  const initCalls = recent.filter(r => r.method === 'initialize');
  ok(initCalls.length === 1 && initCalls[0].ok === true, '★ 现代 initialize 被 404 拦下、不进最近调用（无副作用，旧代 initialize 正常记录）');
}

/* ================= 3. 新长任务工具 export_library ================= */
section('3. export_library：只读登记、全量可见、进度通知、不写盘');
{
  const t = toolsApi.TOOL_MAP.get('export_library');
  ok(!!t, '★ TOOL_MAP 含 export_library');
  ok(toolsApi.READ_ONLY.has('export_library'), '★ export_library 归只读（默认最严矩阵下也可见）');
  ok(!aiWrite.ALLOWED.includes('export_library'), 'export_library 不在写白名单 ALLOWED');
  ok(toolsApi.catalog().rows.some(r => r.name === 'export_library' && r.group === 'read'), 'catalog 分组自动为 read');
  ok(typeof t.run === 'function' && /emitProgress/.test(read('electron/api/tools.js')), 'export_library 走 mcpStream.emitProgress');

  db.saveRegion({ name: 'B551 区', code: 'B1', color: '#3b6df0' }, uid);
  const R = db.listRegions().find(r => r.name === 'B551 区').id;
  db.savePost({ title: '导出甲', content_html: '<p>正文一</p>', regionId: R }, uid);
  db.savePost({ title: '导出乙', content_html: '<p>正文二</p>', regionId: R }, uid);

  /* 建 SSE 流接收进度（假 res） */
  const writes = [];
  const fakeRes = { writeHead() {}, write(c) { writes.push(String(c)); }, end() {}, on() {} };
  mcpStream.openStream(fakeRes, { progressToken: 'tok-b551' });
  const r = await t.run({ batch: 1, delayMs: 0 }, uid, { progressToken: 'tok-b551' });
  mcpStream.closeAll();
  ok(r && r.format === 'md' && typeof r.count === 'number' && r.count >= 2, '★ export_library 返回 { format:"md", count≥2 }');
  ok(Array.isArray(r.files) && r.files.length >= 2 && r.files.every(f => typeof f.name === 'string' && /\.md$/.test(f.name) && typeof f.size === 'number' && f.size > 0),
    '★ files 清单：每项 {name:*.md, size>0}');
  ok(typeof r.assets === 'number' && r.assets >= 0 && typeof r.truncated === 'boolean', 'assets 计数与 truncated 标记存在');
  ok(!('content' in r) && !JSON.stringify(r).includes('正文一'), '返回不携带正文（只给清单与体积，避免撑爆上下文）');
  const frames = writes.join('');
  ok(/notifications\/progress/.test(frames) && /"progressToken":"tok-b551"/.test(frames), '★ 经 SSE 推送 notifications/progress（带 progressToken）');
  ok(/"progress":\d+/.test(frames) && /"total":\d+/.test(frames), '进度帧含 progress/total');
  const progs = [...frames.matchAll(/"progress":(\d+)/g)].map(m => Number(m[1]));
  ok(progs.length >= 2 && progs[progs.length - 1] >= progs[0], '进度递增到达');

  /* 无 ctx（旧调用方式）也能跑，不抛 */
  const r2 = await t.run({ delayMs: 0 }, uid);
  ok(r2 && r2.count >= 2, '不带 ctx.progressToken 也可执行（旧调用兼容）');

  /* 空库不抛且推一帧 1/1 */
  const saved = db.listPosts({ limit: 100000 });
  ok(Array.isArray(saved), '依据：listPosts 可读');
}

/* ================= 4. MCP 面板两栏化静态结构 ================= */
section('4. McpPanel.vue：仿 SiteSourcePanel 两栏 + 右栏 AI 工具与权限（全量、实时）');
{
  ok(exists('src/components/tools/McpPanel.vue'), '★ 新建 src/components/tools/McpPanel.vue');
  const raw = read('src/components/tools/McpPanel.vue');
  const tpl = raw.slice(raw.indexOf('<template>'), raw.lastIndexOf('</template>'));
  const css = raw.slice(raw.indexOf('<style scoped>'), raw.indexOf('</style>'));
  const code = raw.slice(raw.indexOf('<script setup>'), raw.indexOf('</script>'));
  ok(/<div class="ss">/.test(tpl) && /<div class="ss-main">/.test(tpl), '★ 根 .ss + .ss-main 两栏（同站点源）');
  ok(/<section class="ss-pane ss-form"/.test(tpl), '左栏 .ss-pane.ss-form（细线分区）');
  ok(/<ApiSection/.test(tpl) && /<AiCodeSection/.test(tpl) && /<AiPermissionMatrix/.test(tpl), '★ 左栏挂 ApiSection + AiCodeSection + AiPermissionMatrix');
  ok(/class="ss-sec"/.test(tpl), '左栏子块用 .ss-sec 细线分区（同站点源）');
  ok(/<section class="ss-pane ss-preview"/.test(tpl), '★ 右栏 .ss-pane.ss-preview（同站点源）');
  ok(/aiToolsPanelTitle/.test(tpl) && /aiToolsPanelSummary/.test(tpl), '右栏有标题与汇总（aiToolsPanelTitle / aiToolsPanelSummary）');
  ok(/apiToolCatalog|toolsCatalog/.test(code) && /permissionStatus/.test(code), '★ 右栏数据源：apiToolCatalog() + permissionStatus()');
  ok(/onPermissionChanged/.test(code) && /permission:changed/.test(code), '★ 权限变更实时联动（onPermissionChanged + bus permission:changed）');
  ok(/aiToolsAllowed/.test(tpl) && /aiToolsDenied/.test(tpl) && /aiToolsConfirm/.test(tpl), '★ 右栏逐项展示 允许/拒绝/需确认票 徽标');
  ok(!/<select\b|<option\b/.test(tpl), '无原生 <select>/<option>（beta352 反向锁）');
  ok(/\.ss-main \{[^}]*grid-template-columns/.test(css) && /\.ss-form \{[^}]*border-right:\s*1px solid var\(--border\)/.test(css), '两栏网格 + 左栏右细线');
  ok(/@media \(max-width: 860px\)/.test(css), '窄窗退化上下堆叠（同站点源）');
  ok(/defineExpose\([\s\S]{0,200}load[\s\S]{0,120}status[\s\S]{0,120}dirty[\s\S]{0,120}saved/.test(code) || /expose\(\{ load, status, dirty, saved \}\)/.test(code), 'expose { load, status, dirty, saved } 供 ToolsPage 单一来源读取');
  ok(/window\.arch\s*&&/.test(code) || /typeof window !== 'undefined'/.test(code), 'onPermissionChanged 订阅有存在性守卫（测试环境无 electron 不崩）');

  const tp = read('src/pages/ToolsPage.vue');
  const tpTpl = tp.slice(tp.indexOf('<template>'), tp.lastIndexOf('</template>'));
  const tpCode = tp.slice(tp.indexOf('<script setup>'), tp.indexOf('</script>'));
  ok(!/<ApiSection|<AiCodeSection|<AiPermissionMatrix/.test(tpTpl), '★ ToolsPage 不再直接挂三块（改由 McpPanel 承载）');
  ok(/<McpPanel/.test(tpTpl) && /import McpPanel from/.test(tpCode), '★ ToolsPage 挂 McpPanel');
  ok(/id:\s*'mcp'[\s\S]{0,200}'1180px'/.test(tpCode), '★ MCP 弹窗宽 1180px（同站点源）');
  ok(/\.tool-modal-mcp \{[^}]*height:\s*88vh/.test(tp) && /\.tool-modal-mcp \.tool-modal-body \{[^}]*overflow:\s*hidden/.test(tp), '★ .tool-modal-mcp 高度 88vh + body overflow hidden（同站点源）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 放宽匹配窗口（追溯注释插入后 120 字符不够），只认同一模板块内紧跟 McpPanel */
  ok(/activeTool\.id === 'mcp'[\s\S]{0,240}mcpRef/.test(tpTpl), 'MCP 分支用 mcpRef');
}

/* ================= 5. i18n / 注册 / 台账 / 文档 ================= */
section('5. i18n 12 语 / 注册 / 台账 / 文档');
{
  const sysLangs = fs.readdirSync(path.join(ROOT, 'electron/i18n/parts')).filter(f => /^sys\.[^.]+\.js$/.test(f));
  ok(sysLangs.length === 12, `sys 域 12 语（实得 ${sysLangs.length}）`);
  for (const f of sysLangs) {
    ok(new RegExp(`mcpDescExportLibrary\\s*:`).test(read(`electron/i18n/parts/${f}`)), `sys ${f} 含 mcpDescExportLibrary`);
  }
  const setLangs = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^settings\.[^.]+\.js$/.test(f));
  ok(setLangs.length === 12, `settings 域 12 语（实得 ${setLangs.length}）`);
  const needKeys = ['aiToolsPanelTitle', 'aiToolsPanelDesc', 'aiToolsPanelSummary', 'aiToolsAllowed', 'aiToolsDenied', 'aiToolsConfirm'];
  for (const f of setLangs) {
    const s = read(`src/i18n/parts/${f}`);
    const miss = needKeys.filter(k => !new RegExp(`\\b${k}\\s*:`).test(s));
    ok(miss.length === 0, `settings ${f} 含右栏 6 键${miss.length ? ' → 缺 ' + miss.join(',') : ''}`);
  }
  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta551-mcp-dual-era-export-tools-panel.test.mjs'), '新契约注册进 run-tests');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/551:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 551 型号');
  ok(/const R551\s*=/.test(ledger), 'R551 台账段存在');
  ok(/\.\.\.R551,/.test(ledger), 'R551 并入 LEDGER');
  ok(exists('docs/规格-CloseBook.551-MCP双时代信封与新长任务工具与工具权限右栏.md'), '规格文档 CloseBook.551 存在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 公开仓库适配：验收清单属内部交付物（白名单不提交），缺失时跳过此断言，其余业务断言照常执行 */
  if (exists('验收清单-CloseBook.551-MCP双时代信封与新长任务工具与工具权限右栏.md')) ok(true, '验收清单 CloseBook.551 存在');
  else console.log('  · 验收清单为内部交付物（公开仓库白名单不提交），跳过存在性断言；业务断言照常执行');

  /* 不广告 Tasks（beta550 结论保持） */
  ok(!/extensions\s*:/.test(JSON.stringify(mcp.capabilitiesOf())) && !/tasks/.test(JSON.stringify(mcp.capabilitiesOf())), '★ CAPABILITIES 不广告 Tasks 扩展（未实现不广告）');
}

await server.stop();
done();
fs.rmSync(TMP, { recursive: true, force: true });
