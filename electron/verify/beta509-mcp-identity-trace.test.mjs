/**
 * Beta.509 契约：接入身份现场日志（用户原话「未能正确显示接入的ai工具与模型」，决策「先抓真实请求样本」）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 覆盖：
 *  ① mcp-peer.describeIdentity(req,msg) 纯函数：覆盖 method / parsed / 全部 headers / _meta 全键 / clientInfo / 顶层 params 键
 *  ② 脱敏：authorization/cookie/x-api-key 值 ***；不记录 arguments 业务参数全文（只记键名）
 *  ③ server.js 仅在调试模式写 [MCP] 身份现场日志；关闭时零输出
 *  ④ 单一来源：describeIdentity 复用 err-detail.describeArgs，不另写脱敏
 *  ⑤ 台账 R509 + run-tests 注册；本轮不改 parse()/显示逻辑
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const mcpPeer = require(ROOT + '/electron/services/mcp-peer.js');
const errDetail = require(ROOT + '/electron/services/err-detail.js');
/* 文件缺失函数时用占位，让 RED 阶段跑完其余断言而不是中途崩溃 */
if (typeof mcpPeer.describeIdentity !== 'function') mcpPeer.describeIdentity = () => '';

/* ---------- 样本：模拟 executor-mcp 经桥接后可能发出的请求 ---------- */
function req(headers) {
  return { headers };
}
function msg(overrides = {}) {
  return {
    method: 'tools/call',
    params: {
      name: 'list_fields',
      arguments: { secretNote: '这是一段不该落日志的正文', id: 3 },
      _meta: {
        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        'io.modelcontextprotocol/clientInfo': { name: 'executor-mcp', version: '0.1.0' },
        model: 'claude-sonnet-4.5'
      },
      ...overrides
    }
  };
}

section('1. describeIdentity 存在且为纯函数');
{
  ok(typeof mcpPeer.describeIdentity === 'function', '★★ mcp-peer 导出 describeIdentity(req,msg)');
  if (typeof mcpPeer.describeIdentity !== 'function') {
    console.error('describeIdentity 缺失，后续字段断言无法进行');
  } else {
    const out = mcpPeer.describeIdentity(
      req({ host: '127.0.0.1:1234', 'user-agent': 'executor-mcp/0.1.0', 'x-mcp-model': 'gpt-5' }),
      msg()
    );
    ok(typeof out === 'string' && out.length > 0, '★ 返回非空字符串');
    ok(/method=tools\/call/.test(out), '★ 含 method');
  }
}

section('2. 覆盖所有身份候选位置（抓样本的关键）');
{
  const out = mcpPeer.describeIdentity(
    req({
      host: '127.0.0.1:1234',
      'user-agent': 'executor-mcp/0.1.0',
      'x-mcp-client': 'executor-mcp',
      'x-mcp-model': 'header-model-x',
      'mcp-protocol-version': '2026-07-28'
    }),
    msg()
  );
  ok(/parsed=/.test(out), '★ 含当前解析结果 parsed');
  ok(/"name":"executor-mcp"/.test(out) && /"version":"0.1.0"/.test(out), '★ parsed 含 name/version');
  ok(/headers=/.test(out), '★ 含全部请求头 headers');
  ok(/x-mcp-model/.test(out) && /header-model-x/.test(out), '★ 保留 x-mcp-model 头名与值（模型候选）');
  ok(/user-agent/.test(out), '★ 保留 user-agent');
  ok(/mcp-protocol-version/.test(out), '★ 保留 Mcp 规范新头');
  ok(/_meta=/.test(out), '★ 含 _meta 全部键');
  ok(/io\.modelcontextprotocol\/protocolVersion/.test(out), '★ 保留 io.modelcontextprotocol/protocolVersion');
  ok(/io\.modelcontextprotocol\/clientInfo/.test(out), '★ 保留 io.modelcontextprotocol/clientInfo');
  ok(/claude-sonnet-4\.5/.test(out), '★ 保留 _meta.model 值（另一模型候选）');
  ok(/clientInfo=/.test(out), '★ 含 clientInfo');
  ok(/topParams=/.test(out), '★ 含 params 顶层键名');
}

section('3. 脱敏与不记录业务参数');
{
  const out = mcpPeer.describeIdentity(
    req({
      authorization: 'Bearer super-secret-token-value',
      cookie: 'session=abcdef',
      'x-api-key': 'key-123456',
      'x-mcp-model': 'ok-model'
    }),
    msg()
  );
  ok(!/super-secret-token-value/.test(out), '★★ authorization 值脱敏');
  ok(!/session=abcdef/.test(out), '★★ cookie 值脱敏');
  ok(!/key-123456/.test(out), '★★ x-api-key 值脱敏');
  ok(/authorization/.test(out) && /cookie/.test(out) && /x-api-key/.test(out), '★ 敏感键名保留（便于核对上下文）');
  ok(/\*\*\*/.test(out), '★ 脱敏值以 *** 呈现');
  ok(!/这是一段不该落日志的正文/.test(out), '★★ 不记录 arguments 业务参数全文');
  ok(!/secretNote/.test(out), '★★ 连 arguments 的键名也不进 topParams');
  ok(/ok-model/.test(out), '★ 非敏感头值照常保留');
}

section('4. 复用 err-detail.describeArgs（单一来源，不另写脱敏）');
{
  const src = read('electron/services/mcp-peer.js');
  ok(/err-detail/.test(src), '★ mcp-peer 引入 err-detail');
  ok(/describeArgs/.test(src), '★★ 复用 describeArgs 做脱敏序列化');
  /* 不应出现自造的脱敏正则（如 replace(/token/...) 之类）—— 粗粒度检查：没有独立的敏感正则常量 */
  ok(!/SENSITIVE_(KEY|HEADER)\s*=/.test(src), '★ 未在 mcp-peer 另造敏感键判据');
  ok(typeof errDetail.describeArgs === 'function', '★ err-detail.describeArgs 可用');
}

section('5. server.js 仅在调试模式写身份现场日志');
{
  const src = read('electron/api/server.js');
  ok(/mcpPeer\.describeIdentity\(/.test(src), '★★ server 调 describeIdentity');
  ok(/isDebug\(\)/.test(src), '★ server 有调试判据');
  /* 调试判据与写日志要在同一逻辑块：取 observe 之后一段，确认 isDebug 包着 describeIdentity 日志 */
  const block = /mcpPeer\.observe\(req, msg\)([\s\S]{0,900})/.exec(src);
  const near = block ? block[1] : '';
  ok(/isDebug\(\)/.test(near), '★★ 身份现场写日志紧邻 observe 且受 isDebug 守护');
  ok(/\[MCP\]/.test(near) && /身份现场/.test(near), '★ 日志带 [MCP] 前缀与「身份现场」标识（镜像进 mcp log）');
  ok(/getLog\(\)\.info/.test(near), '★ 用 INFO 级（观察数据非错误）');
  /* 关闭调试不写：写入必须在 if(isDebug()) 同一行/紧邻块内，而非无条件写。
   * 不能用 indexOf('describeIdentity')——追溯注释里也含该词会误判，直接匹配代码行。 */
  ok(/if \(isDebug\(\)\)[^\n]*describeIdentity/.test(src), '★★ describeIdentity 调用被 if(isDebug()) 包住（关闭时零输出）');
}

section('6. 不改 parse()/显示逻辑（先抓样本，不猜）');
{
  const src = read('electron/services/mcp-peer.js');
  /* parse 的模型来源仍是原来三种，未擅自新增字段 */
  const parseBlock = /function parse\(req, msg\)([\s\S]*?)\n\}/.exec(src);
  ok(!!parseBlock, '★ parse 函数仍在');
  ok(/x-mcp-model/.test(parseBlock[1]) && /meta\.model/.test(parseBlock[1]), '★ parse 模型来源未被改动（仍三种）');
  const float = read('src/components/McpWorkFloat.vue');
  ok(/status\.peer\.model/.test(float) && /mcpPeerUnset/.test(float), '★ 浮窗显示逻辑未改（仍读 model + 未声明兜底）');
}

section('7. 台账与编排');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/\b509:\s*'hy4flash-free'/.test(ledger), '★★ ROUND_MODEL 登记 509 型号 hy4flash-free');
  ok(/const R509\b/.test(ledger), '★★ 台账存在 R509 段');
  ok(/\.\.\.R508,\s*\.\.\.R509/.test(ledger), '★★ R509 并入 LEDGER');
  ok(/beta509-mcp-identity-trace\.test\.mjs/.test(read('scripts/run-tests.mjs')), '★★ 契约注册进 run-tests.mjs');
}

done();
