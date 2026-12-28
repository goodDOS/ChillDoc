/**
 * 本地接口（MCP）的协议与访问控制（Beta.331）。
 *
 * 【为什么要单独一场，而且必须真起 HTTP】
 *   这个功能把"读全库"的能力开给了本机任意程序。它的正确性不在于"能返回数据"，
 *   而在于**三道门一道都不能漏**：
 *     ① 只监听 127.0.0.1；
 *     ② 必须带对令牌；
 *     ③ 拒绝任何带 Origin 的请求（浏览器/DNS 重绑定）。
 *   这三条全部是"漏了也不影响功能、只影响安全"的那类缺陷 —— 静态读代码看不出问题，
 *   必须真起服务、发真请求、看真状态码。
 *
 * 【为什么不需要真数据库】
 *   本场验证的是"门"和"协议"，不是查询结果。查询结果由 db 层既有测试与 UI 保证，
 *   接口层只是转调。未登录 / 已锁定这两条拒绝路径，恰恰发生在碰数据库**之前**，
 *   所以空库环境下反而是最干净的验证条件。
 *
 * 运行：node electron/verify/mcp-api.test.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

/* ---------------- 环境夹具：用假的 electron 顶替 ----------------
 * 本环境装不上 Electron 二进制，但被测模块只需要 app.getPath / app.getVersion。
 * 用 Module._resolveFilename 把 'electron' 指向一个两行的替身，
 * 其余全部走真实源码 —— 这是"尽量少 mock"的边界：只 mock 宿主 API，不 mock 业务。 */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-mcp-'));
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

const server = require(path.join(ROOT, 'electron/api/server.js'));
const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));
const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
const state = require(path.join(ROOT, 'electron/state.js'));
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 令牌改按账户目录存（account-files），
 * 本场 [3] 未登录路径要求 db 无账户上下文，故只在 [1] 令牌段临时 stub currentAccountDir，用完恢复。 */
const db = require(path.join(ROOT, 'electron/db.js'));

/** 发一个原始 HTTP 请求（不用 fetch：需要能自定义 Host 头，fetch 不让改） */
function req(port, { method = 'POST', path: p = '/mcp', headers = {}, body, raw } = {}) {
  return new Promise(resolve => {
    const data = raw !== undefined ? raw : body === undefined ? '' : JSON.stringify(body);
    const r = http.request(
      {
        host: '127.0.0.1',
        port,
        path: p,
        method,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers
        }
      },
      res => {
        let b = '';
        res.on('data', c => (b += c));
        res.on('end', () => resolve({ code: res.statusCode, body: b, headers: res.headers }));
      }
    );
    r.on('error', e => resolve({ code: 0, body: String(e.message) }));
    r.end(data);
  });
}

console.log('[1] 令牌：生成、持久化、常量时间比对');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 令牌按账户目录存：
   * 临时 stub currentAccountDir 给一个账户级目录，只在本段有效；[3] 未登录路径前恢复为 null。 */
  const acctDir = path.join(TMP, 'accounts', 'test-uid');
  fs.mkdirSync(acctDir, { recursive: true });
  db.currentAccountDir = () => acctDir;

  /* 未生成过时必须是空串：用户没开接口就不该存在凭据 */
  ok(tokenSvc.getToken() === '', '未生成时令牌为空（不隐式创建凭据）');

  const t = tokenSvc.ensureToken();
  ok(/^[0-9a-f]{64}$/.test(t), `令牌为 64 位 hex（256 位随机），实得长度 ${t.length}`);
  ok(tokenSvc.getToken() === t, '令牌落盘并能读回');
  ok(tokenSvc.ensureToken() === t, 'ensureToken 不轮换已有令牌（否则每次调用都让客户端失效）');

  /* Beta.495 反转：存当前账户目录（account-files 单一来源），不进数据库：换库/导包不该把凭据带走。 */
  const tokSrc = read('electron/services/api-token.js');
  ok(/accountFilePath\(/.test(tokSrc), '★ 令牌走 accountFilePath（按账户隔离，不进数据库）');
  ok(/mcp-token\.json/.test(tokSrc), '★ 令牌文件名为 mcp-token.json（账户级独立文件）');
  ok(/randomBytes\(32\)/.test(tokSrc), '★ 用 CSPRNG 32 字节，不用 uuid/时间戳');
  ok(/timingSafeEqual/.test(tokSrc), '★ 常量时间比对（=== 会因提前返回泄漏前缀）');

  ok(tokenSvc.verify(`Bearer ${t}`) === true, '正确 Bearer 通过');
  ok(tokenSvc.verify(`Bearer ${t.toUpperCase()}`) === true, '大小写不敏感（hex 归一）');
  ok(tokenSvc.verify(`bearer ${t}`) === true, 'scheme 大小写不敏感');
  ok(tokenSvc.verify('Bearer ' + '0'.repeat(64)) === false, '错误令牌被拒');
  ok(tokenSvc.verify(t) === false, '缺 Bearer 前缀被拒');
  ok(tokenSvc.verify('') === false && tokenSvc.verify(null) === false, '空值被拒');

  const t2 = tokenSvc.resetToken();
  ok(t2 !== t && tokenSvc.verify(`Bearer ${t}`) === false, '★ 重置令牌让旧令牌立即失效（唯一撤销手段）');

  /* 令牌文件不能被当成"设置"写进库：那会被备份/导出带走 */
  const ipcSrc = read('electron/ipc/api.js');
  ok(!/settings:set|setSetting/.test(ipcSrc), '★ 接口开关与令牌不走数据库 settings');

  /* 账户目录 stub 保持到本契约结束（后续 HTTP 段也要用令牌）；[3] 未登录段内部临时置 null。 */
}

console.log('[2] 协议层：JSON-RPC 分发');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · dispatch 改 async（export_site 落盘），协议层断言一律 await */
  const init = await mcp.dispatch({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  ok(init.result.protocolVersion === '2025-03-26', 'initialize 声明 streamableHttp 基准版本');
  ok(init.result.serverInfo.name === 'chilldoc', 'serverInfo.name = chilldoc（客户端界面上显示这个）');
  ok(init.result.capabilities && init.result.capabilities.tools, '声明 tools 能力');

  const ping = await mcp.dispatch({ jsonrpc: '2.0', id: 2, method: 'ping' });
  ok(ping.result && Object.keys(ping.result).length === 0, 'ping 回空 result（不能报"方法不存在"）');

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 写能力未开启时 tools/list 只暴露只读 12 个；
   * 本段要验证完整工具目录（34）与归属，故调用前临时让 aiWrite.isAllowed() 读到开启、该段检查结束后恢复（默认只读由 beta541 契约守）。 */
  const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));
  const origIsAllowed = aiWrite.isAllowed;
  aiWrite.isAllowed = () => true;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵默认最严（写关）会过滤写工具：本段只验工具目录完整性，临时让矩阵放行写（默认只读由 beta541/beta548 契约守） */
  const aiPermission = require(path.join(ROOT, 'electron/services/ai-permission.js'));
  const origDecide = aiPermission.decide;
  aiPermission.decide = () => ({ allow: true, confirm: false, reason: 'ok', kind: 'write' });
  const tl = await mcp.dispatch({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  aiPermission.decide = origDecide;
  aiWrite.isAllowed = origIsAllowed;
  const names = tl.result.tools.map(t => t.name);
  /* 7 个读 + 2 个写（save_post Beta.332 / export_site Beta.451）。数量写死是为了"新增工具必须显式改这里"，
   * 从而逼着改的人同时想一遍：这个新工具该不该在 ai-write 的 ALLOWED 里。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 用户要求 MCP 全量权力后，工具从 9 个扩到 30 个。
   * 数量仍写死（新增工具必须显式改这里，逼着改的人想一遍它该不该进 ai-write 的 ALLOWED）；
   * 但判据从「一共几个」升级为「每个工具名都能在 ALLOWED 或只读清单里找到归属」——
   * 单纯数数量挡不住「漏登记」，归属校验才挡得住。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 补四张列表 + ui_controls，工具 30 → 35。
   * 数字仍写死：新增工具必须显式改这里并想清楚它归只读还是 ALLOWED。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 新增只读工具 get_theme_tokens，工具 35 → 36。
   * 数字仍按既有约定写死：新增工具必须显式改这里，并想清楚它归只读清单还是 ALLOWED。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具数 36 → 34：删除 export_site 与 get_theme_tokens（旧网站导出工具随功能移除） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新增只读长任务 check_archive，工具数 34 → 35（13 读 + 22 写/操作） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新增只读长任务 export_library，工具数 35 → 36（14 读 + 22 写/操作） */
  ok(names.length === 36, `tools/list 返回 36 个工具（14 读 + 22 写/操作，实得 ${names.length}）`);
  for (const n of ['search_posts', 'get_post', 'list_posts', 'list_regions', 'list_tags', 'list_fields', 'get_stats', 'save_post']) {
    ok(names.includes(n), `工具 ${n} 已登记`);
  }
  ok(!names.includes('export_site') && !names.includes('get_theme_tokens'), '旧网站导出工具 export_site / get_theme_tokens 已从清单移除');
  /* 改动追溯（同上）：delete_post 现在是合法工具（用户明确要求），
   * 但不存在的名字（如 drop_database）仍必须不在清单里 —— 白名单不是"名字里带 post 就放行"。 */
  ok(names.includes('delete_post'), 'delete_post 已登记（Beta.452 全量权力）');
  ok(!names.includes('drop_database'), '不存在的工具名不在清单里（白名单不是前缀匹配）');
  /* schema 必须齐：AI 靠 description 决定调不调、靠 inputSchema 决定怎么调 */
  for (const t of tl.result.tools) {
    ok(!!t.description && t.description.length > 10, `工具 ${t.name} 有可读的 description`);
    ok(!!t.inputSchema && t.inputSchema.type === 'object', `工具 ${t.name} 的 inputSchema 是 object`);
  }
  /* run 函数不能被序列化出去（它不可 JSON 化，且是实现细节） */
  ok(tl.result.tools.every(t => !('run' in t)), '★ tools/list 不泄漏 run 实现');

  /* 通知：无 id，规范要求不回 body */
  ok((await mcp.dispatch({ jsonrpc: '2.0', method: 'notifications/initialized' })) === null, '通知返回 null（HTTP 层据此回 202）');

  /* 未知方法 / 未知工具必须走 JSON-RPC 错误，不是 isError ——
   * 那是"你调错了"，AI 应据此修正调用，而不是把文案当结果继续推理 */
  const unknownMethod = await mcp.dispatch({ jsonrpc: '2.0', id: 4, method: 'nope/x' });
  ok(unknownMethod.error && unknownMethod.error.code === -32601, '未知方法 → -32601');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · delete_post 现已登记，改用确实不存在的名字验证同一条规则 */
  const unknownTool = await mcp.dispatch({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'drop_database' } });
  ok(unknownTool.error && unknownTool.error.code === -32601, '★ 未登记的工具名（如 drop_database）被拒为 -32601');
  const badVer = await mcp.dispatch({ id: 6, method: 'initialize' });
  ok(badVer.error && badVer.error.code === -32600, '缺 jsonrpc 字段 → -32600');
}

console.log('[3] 守卫：锁定态与未登录都不得出数据');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 未登录路径临时置空账户目录，验证 precondition 在无上下文时拒绝 */
  db.currentAccountDir = () => null;
  /* 锁定态 */
  state.locked = true;
  const locked = await mcp.dispatch({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'get_stats', arguments: {} } });
  ok(locked.result && locked.result.isError === true, '★ 加密库未解锁时 tools/call 返回 isError');
  ok(/解锁/.test(locked.result.content[0].text), '提示文案明确要求"解锁"（不是含糊的"未授权"）');
  state.locked = false;

  /* 未登录：db 未初始化时 getSetting 会抛，precondition 应把它当成未登录而不是向外抛异常 */
  const noUser = await mcp.dispatch({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'get_stats', arguments: {} } });
  ok(noUser.result && noUser.result.isError === true, '★ 未登录时 tools/call 返回 isError');
  ok(/登录/.test(noUser.result.content[0].text), '提示文案明确要求"先登录"');

  /* 前提不满足也**不能**让 initialize / tools/list 失败 ——
   * 否则客户端连工具清单都拿不到，用户根本看不到"要解锁"这句话 */
  ok(!!(await mcp.dispatch({ jsonrpc: '2.0', id: 12, method: 'initialize' })).result, '锁定态下 initialize 仍可用');
  ok(!!(await mcp.dispatch({ jsonrpc: '2.0', id: 13, method: 'tools/list' })).result, '锁定态下 tools/list 仍可用');
}

console.log('[4] HTTP 层：三道门（真起服务、真发请求）');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 恢复账户目录（[3] 临时置 null 后），本段令牌鉴权需要它 */
  db.currentAccountDir = () => path.join(TMP, 'accounts', 'test-uid');
  const started = await server.start();
  ok(started.ok === true, `服务启动成功（端口 ${started.port}）`);
  const port = started.port;
  const token = tokenSvc.ensureToken();
  const auth = { Authorization: `Bearer ${token}` };
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize' };

  /* 门② 令牌 */
  ok((await req(port, { body: init })).code === 401, '★ 无令牌 → 401');
  ok((await req(port, { body: init, headers: { Authorization: 'Bearer ' + '0'.repeat(64) } })).code === 401, '★ 错令牌 → 401');

  /* 门③ 浏览器与 DNS 重绑定 */
  ok(
    (await req(port, { body: init, headers: { ...auth, Origin: 'http://evil.example' } })).code === 403,
    '★ 带 Origin 一律 403（MCP 客户端不发 Origin，带的一定是浏览器）'
  );
  ok(
    (await req(port, { body: init, headers: { ...auth, Host: 'evil.example' } })).code === 403,
    '★ 非本机 Host 一律 403（挡 DNS 重绑定）'
  );

  /* 放行路径 */
  const okInit = await req(port, { body: init, headers: auth });
  ok(okInit.code === 200, '正确令牌 + initialize → 200');
  ok(JSON.parse(okInit.body).result.protocolVersion === '2025-03-26', '响应体是合法 JSON-RPC');

  const tl = await req(port, { body: { jsonrpc: '2.0', id: 2, method: 'tools/list' }, headers: auth });
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · HTTP 层工具数 9→30（全量权力）。
   * 与协议层那一处同源：直接读工具清单长度，不重复写一个数字，避免两处数字不同步。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · tools/list 改按 visibleTools() 过滤（写能力未开只给只读），
   * HTTP 层同源改读 visibleTools().length，不再直接取 TOOLS.length（否则两端口径不同步）。 */
  const toolCount = require(path.join(ROOT, 'electron/api/tools.js')).visibleTools().length;
  ok(JSON.parse(tl.body).result.tools.length === toolCount, `tools/list 经 HTTP 返回 ${toolCount} 个可见工具（与过滤口径同源）`);

  /* 通知：202 且无 body。MCP 客户端据此认为初始化完成 */
  const noti = await req(port, { body: { jsonrpc: '2.0', method: 'notifications/initialized' }, headers: auth });
  ok(noti.code === 202 && noti.body === '', '★ 通知回 202 空体（回 body 可能被当成意料外的消息）');

  /* 边界：错路径 / 错方法 / 坏 JSON / 超大体积 */
  ok((await req(port, { path: '/other', body: init, headers: auth })).code === 404, '非 /mcp 路径 → 404');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · GET /mcp 由 405 改为 SSE 通知流（进度通知/取消，Beta.542）；其它方法仍 405 */
  ok((await req(port, { method: 'PUT', headers: auth })).code === 405, 'PUT → 405（只接受 GET 建通知流 / POST 调协议）');
  {
    /* GET 走 SSE：只验头与首帧，不读到底（流保持打开） */
    const sseHead = await new Promise(resolve => {
      const r = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'GET', headers: auth }, res => {
        resolve({ code: res.statusCode, headers: res.headers });
        res.destroy();
      });
      r.on('error', e => resolve({ code: 0, headers: {}, err: String(e.message) }));
      r.end();
    });
    ok(sseHead.code === 200, '★ 带令牌 GET /mcp → 200（SSE 通知流）');
    ok(/text\/event-stream/.test(String(sseHead.headers['content-type'] || '')), '★ Content-Type 为 text/event-stream');
  }
  const bad = await req(port, { raw: '{oops', headers: auth });
  ok(bad.code === 400 && JSON.parse(bad.body).error.code === -32700, '坏 JSON → 400 + -32700');

  /* 响应头不得含 CORS 放行：浏览器端凭什么进来都进不来 */
  ok(!('access-control-allow-origin' in okInit.headers), '★ 不返回 Access-Control-Allow-Origin');
  ok(okInit.headers['cache-control'] === 'no-store', '响应禁缓存（读的是实时数据）');

  await server.stop();
  const st = server.status();
  ok(st.running === false, 'stop 后 running=false');
  ok(st.url === '', 'stop 后不再给出 url（避免界面显示一个已失效的地址）');
}

/* 检查"不得出现某标识"时必须先剥注释：注释里写着「不要'顺便'把 savePost 加进来」
 * 这类反面清单，那是给后人看的护栏说明，不是生效代码。不剥会把说明当违约。 */
const stripNotes = src =>
  String(src)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

console.log('[5] 只监听回环，不广播到局域网');
{
  const src = stripNotes(read('electron/api/server.js'));
  ok(/listen\(port, '127\.0\.0\.1'/.test(src), '★ 显式绑定 127.0.0.1（不绑 0.0.0.0）');
  ok(!/0\.0\.0\.0/.test(src), '★ 源码里不出现 0.0.0.0');
  /* 局域网共享是另一个功能，有自己的一套令牌与审计；接口层不能变成它的旁路 */
  ok(!/lan-constants|lan-share/.test(src), '不与局域共享共用实现（两套权限模型不混）');
}

console.log('[6] 写边界：只开一扇门，且门后有码闸');
{
  const toolsSrc = stripNotes(read('electron/api/tools.js'));
  /* Beta.332 起不再"完全只读"：save_post 是唯一允许的写工具。
   * 断言因此从"不得出现任何写函数名"改为两条：
   *   ① 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 旧口径「除 savePost 外不许写」已被用户推翻
   *      （要求全量权力）。新口径：**每个写调用都必须伴随一次 gateFor(...)**，且 gateFor 在写调用之前。
   *      判据从「不许出现」升级为「出现就必须带闸」—— 这才是安全性的真实来源。
   *   ② 写实现体在 api/tools-write.js（tools.js 只留清单），故两处都扫。 */
  const WRITES = [
    'deletePost',
    'purgePost',
    'mergePost',
    'restoreVersion',
    'restorePost',
    'saveRegion',
    'deleteRegion',
    'saveCategory',
    'deleteCategory',
    'saveTag',
    'deleteTag',
    'saveFieldDef',
    'deleteFieldDef',
    'saveNote',
    'deleteNote',
    'saveReminder',
    'deleteReminder'
  ];
  const writeSrc = stripNotes(read('electron/api/tools-write.js'));
  for (const fn of WRITES) {
    const used = new RegExp(`\\b${fn}\\b`).test(writeSrc);
    ok(used, `写工具实现覆盖 ${fn}`);
  }
  ok(/\bgateFor\(/.test(writeSrc), '★ 写工具走统一闸门 gateFor');
  /* 每个导出函数体内都必须先 gateFor 再碰 db —— 用「函数块内含 gateFor」做结构性校验 */
  for (const fn of ['deletePost', 'purgePost', 'mergePost', 'restoreVersion', 'deleteRegion', 'deleteCategory', 'deleteTag', 'deleteField', 'deleteNote', 'deleteReminder']) {
    const re = new RegExp(`function ${fn}\\([\\s\\S]*?\\n\\}`, 'm');
    const m = writeSrc.match(re);
    ok(!!m && /gateFor\(/.test(m[0]), `★ ${fn} 函数体内先过 gateFor`);
  }
  ok(/\bsavePost\(/.test(toolsSrc), '工具层调用 savePost');
  ok(/aiWrite\.gate\(/.test(toolsSrc), '★ savePost 前必须过 aiWrite.gate（无闸即无凭据直写）');
  /* 顺序：验码必须在落库调用之前。反过来就是"先写了再验"，等于没验。 */
  const gateAt = toolsSrc.indexOf('aiWrite.gate(');
  const saveAt = toolsSrc.indexOf('db.savePost(');
  ok(gateAt > 0 && saveAt > 0 && gateAt < saveAt, '★ 闸在落库之前（顺序反了等于没验）');
  ok(!/SELECT\s+/i.test(toolsSrc), '★ 接口层不写 SQL（全部转调 db 层既有函数）');
  ok(!/SELECT\s+/i.test(writeSrc), '★ 写工具实现也不写 SQL');
  ok(/require\('\.\.\/db'\)/.test(toolsSrc), '复用 db 聚合入口');
  ok(/htmlToMarkdown/.test(toolsSrc), '★ 正文转 Markdown 复用 services/export-text');
  /* 白名单是硬边界 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 用户要求全量权力，delete_post/update_post/merge_post 现在**应该**在白名单里。
   * 新不变量（比「不含某个名字」强）：① 白名单冻结；② 删除类全部登记在 NEEDS_CODE，
   * 即使全权调试也不免码 —— 这才是用户「靠操作码管删除」的落点。 */
  const awSrc = stripNotes(read('electron/services/ai-write.js'));
  ok(/ALLOWED\s*=\s*Object\.freeze\(\s*\[/.test(awSrc), '★ ALLOWED 是冻结白名单');
  ok(/NEEDS_CODE\s*=\s*Object\.freeze\(\s*new Set\(/.test(awSrc), '★ NEEDS_CODE 是冻结集合（删除类码闸）');
  for (const name of ['delete_post', 'update_post', 'merge_post']) {
    ok(awSrc.includes(`'${name}'`), `白名单含 ${name}（Beta.452 全量权力）`);
  }
}

console.log('[9] AI 凭码写入：三道闸逐条验证');
{
  const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));
  /* 纯逻辑断言（不碰库）：未登记的工具一律拒 —— 这是防"新加了个写工具忘了登记" */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · delete_post 已登记，改用不存在名字验证同一条规则 */
  const g1 = aiWrite.gate('u1', 'drop_database', 'ABCD2345');
  ok(g1.ok === false && g1.reason === 'tool-denied', '★ 未登记的工具名被拒（防新增写工具漏登记）');
  const g2 = aiWrite.gate('', 'save_post', 'ABCD2345');
  ok(g2.ok === false && g2.reason === 'no-login', '无登录用户被拒');
  /* 开关默认关：没写过 settings 就是关，不能因为"读不到"而放行 */
  ok(aiWrite.isAllowed() === false, '★ 开关默认关闭（未配置 ≠ 放行）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 闸门顺序变为「矩阵先判 → 三闸」：
   * 本段验既有三闸，先临时让矩阵放行写（默认最严的 matrix-denied 由 beta548 契约单独验） */
  const aiPermission2 = require(path.join(ROOT, 'electron/services/ai-permission.js'));
  const origDecide2 = aiPermission2.decide;
  aiPermission2.decide = () => ({ allow: true, confirm: false, reason: 'ok', kind: 'write' });
  const g3 = aiWrite.gate('u1', 'save_post', 'ABCD2345');
  aiPermission2.decide = origDecide2;
  ok(g3.ok === false && g3.reason === 'switch-off', '★ 开关关闭时即使码正确也拒绝');
  /* ALLOWED 与工具层白名单必须同源，否则会出现"工具在，闸不认识"或反之 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 同源校验改为遍历 ALLOWED 逐个对工具层匹配 + 结构性禁止删除/覆盖类名字 */
  const toolsSrc = stripNotes(read('electron/api/tools.js'));
  ok(Array.isArray(aiWrite.ALLOWED) && aiWrite.ALLOWED.length >= 1, 'ALLOWED 非空');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 旧判据「名字里不能有 delete」已被全量权力推翻。
   * 新判据是结构性的：凡是**删除类语义**的工具名，必须登记在 NEEDS_CODE（免码的唯一例外被消灭）。 */
  for (const n of aiWrite.ALLOWED) {
    ok(toolsSrc.includes(`name: '${n}'`), `ALLOWED 的 ${n} 在工具层存在（一一对应）`);
    if (/^delete_|^purge_/.test(n)) ok(aiWrite.NEEDS_CODE.has(n), `${n} 是删除类，必须登记在 NEEDS_CODE（调试也不免码）`);
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 只读分类改用工具层导出的单一来源 READ_ONLY（不再在测试里手抄一份） */
  const { READ_ONLY } = require(path.join(ROOT, 'electron/api/tools.js'));
  for (const n of toolsSrc.matchAll(/name: '([a-z_]+)'/g)) {
    const name = n[1];
    ok(aiWrite.ALLOWED.includes(name) || READ_ONLY.has(name), `工具 ${name} 在 ALLOWED 或只读清单内（无漏网写工具）`);
  }

  /* 数据库层：AI 码与人工码必须是两列、两套哈希
   * ★ Beta.335：码随身份前移到索引库（db/accounts.js）★
   *   操作码/AI 码本来就是「谁能操作这个账户」的身份凭据，
   *   而一账户一库之后它们必须住在索引库 —— 业务库里没有第二个账户可管了。 */
  const accountsSrc = stripNotes(read('electron/db/accounts.js'));
  ok(/ai_code\s+TEXT/.test(accountsSrc) && /op_code\s+TEXT/.test(accountsSrc), '★ AI 码与人工码分列存储');
  ok(
    !/op_code\s*=\s*ai_code|ai_code\s*=\s*op_code/.test(accountsSrc),
    '★ 两者不互相赋值（否则一枚泄露等于两枚都丢）'
  );
  ok(/function verifyCode/.test(accountsSrc) && /verifyAiCode/.test(accountsSrc), 'AI 码有独立校验函数');
  /* 默认关：两处都要关。只有开关没有码 = 过不了；只有码没开关 = 也过不了 */
  const settingsSrc = stripNotes(read('electron/db/settings.js'));
  ok(/SETTING_KEYS[\s\S]{0,400}'api\.allowAiCode'/.test(settingsSrc), '开关键已登记（否则设置页会抛「不支持」）');
}

console.log('[7] 审计：外部调用必须能与人工操作区分');
{
  const src = read('electron/api/server.js');
  ok(/source=mcp/.test(src), '★ detail 里写 source=mcp（否则审计链说不清谁改的）');
  ok(/safeAudit/.test(src), '调用 db.safeAudit（审计失败不影响响应）');
  ok(/MCP 调用/.test(src), 'action 用固定中文原值（与 auditText 映射一致）');
  /* 只读也要记：用户需要能查"谁在什么时候把整个库读了一遍" */
  ok(/auditCall\(method/.test(src), '只读调用同样落审计');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · MCP 开关改会话级内存态：退出即关闭、不存盘、登录不自启 */
console.log('[8] 启动/退出时机：会话级开关，退出即关闭（Beta.524）');
{
  const mainSrc = read('electron/main.js');
  const ksSrc = read('electron/keystore.js');
  const srvSrc = read('electron/api/server.js');
  const apiSrc = read('electron/ipc/api.js');
  ok(!/if\s*\(\s*apiServer\.getConfig\(\)\.enabled\s*\)/.test(mainSrc),
    '★ main 不在登录前按全局 enabled 自启');
  ok(/apiServer\.setEnabled\(false\)/.test(mainSrc), '★ 退出调 setEnabled(false) 清会话开关并停服（端口立刻还回去）');
  ok(!/apiServer\.start\(\)/.test(ksSrc) && !/apiServer\.getConfig\(\)\.enabled/.test(ksSrc),
    '★ 登录后不再自动恢复 MCP（会话级开关，不存盘）');
  ok(/handoff\(on \? 'mcp' : 'human'/.test(apiSrc), '开关手动打开时交接编辑权（与关闭交回 human 成对）');
  ok(/let sessionEnabled = false;/.test(srvSrc) && /enabled: sessionEnabled/.test(srvSrc),
    '★ server.enabled 为内存态（默认 false，不读写磁盘 enabled）');
}

fs.rmSync(TMP, { recursive: true, force: true });
done();
