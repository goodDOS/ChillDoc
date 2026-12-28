'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · MCP 连接自检：
 *   把「服务在跑吗 / 端口通吗 / 令牌对吗 / 账户在吗 / 写通道可写吗 / 工具加载了吗」变成面板上可核对的清单。
 *   纯判据 summarize 与网络探测 httpProbe 分离，单测不依赖真实 HTTP。 */
const http = require('http');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 回环自检的身份常量与通行头取自 mcp-peer 单一来源（不自写第二个 chilldoc-selfcheck 字面量） */
const { SELFCHECK_HEADER, SELFCHECK_CLIENT } = require('./mcp-peer');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 自检判据（纯函数）：输入现状，输出逐项结论 + 总 ok */
function summarize(ctx) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const toolCount = Number(c.toolCount) || 0;
  const items = [
    { id: 'running', ok: !!c.running, detail: c.running ? '' : 'stopped' },
    { id: 'token', ok: !!c.hasToken, detail: '' },
    { id: 'account', ok: !!c.loggedIn, detail: '' },
    { id: 'writeChannel', ok: c.paused !== true, detail: String(c.owner || '') },
    { id: 'tools', ok: toolCount > 0, detail: String(toolCount) },
    { id: 'loopback', ok: !!c.httpOk, detail: String(c.httpDetail || '') }
  ];
  return { ok: items.every(i => i.ok), items };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 回环探测：向本机 MCP 端点发一次 initialize（带令牌与 Host），
 *   验证「端口在听 + 令牌被接受 + JSON-RPC 回包正常」三件事；超时 1.5s，不阻塞面板。 */
function httpProbe(port, token, timeoutMs = 1500) {
  return new Promise(resolve => {
    if (!port || !token) return resolve({ ok: false, detail: 'missing-port-or-token' });
    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: 'selfcheck',
      method: 'initialize',
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 自检 clientInfo 继续用内部名（识别用），但带通行头让 observe 跳过记录：自检 ≠ 当前接入 */
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: SELFCHECK_CLIENT, version: '1' } }
    });
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/mcp',
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Host: `127.0.0.1:${port}`,
          Authorization: `Bearer ${token}`,
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 自检通行头：服务端 mcp-peer.isSelfCheck 据此跳过身份记录（修「当前接入变成 chilldoc-selfcheck 1」） */
          [SELFCHECK_HEADER]: '1'
        }
      },
      res => {
        let raw = '';
        res.on('data', c => { raw += c; });
        res.on('end', () => {
          if (res.statusCode === 401) return resolve({ ok: false, detail: 'unauthorized' });
          if (res.statusCode !== 200) return resolve({ ok: false, detail: `http-${res.statusCode}` });
          try {
            const j = JSON.parse(raw);
            const ok = !!(j && j.result && typeof j.result.protocolVersion === 'string');
            resolve({ ok, detail: ok ? 'ok' : 'bad-response' });
          } catch (e) {
            resolve({ ok: false, detail: 'bad-json' });
          }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, detail: 'timeout' }); });
    req.on('error', err => resolve({ ok: false, detail: (err && err.code) || (err && err.message) || 'error' }));
    req.write(body);
    req.end();
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 现场自检：读取真实状态 + 回环探测，交给 summarize 出清单 */
async function runSelfCheck() {
  const server = require('../api/server');
  const tokenSvc = require('./api-token');
  const writeChannel = require('./write-channel');
  const db = require('../db');
  const { TOOLS } = require('../api/tools');
  const st = server.status();
  const hasToken = !!tokenSvc.getToken();
  const acc = db && typeof db.currentAccount === 'function' ? db.currentAccount() : null;
  let probe = { ok: false, detail: '' };
  if (st.running && hasToken) probe = await httpProbe(st.port, tokenSvc.getToken());
  const wc = writeChannel.status();
  return summarize({
    running: !!st.running,
    hasToken,
    loggedIn: !!acc,
    paused: wc.paused,
    owner: wc.owner,
    toolCount: TOOLS.length,
    httpOk: probe.ok,
    httpDetail: probe.detail
  });
}

module.exports = { summarize, httpProbe, runSelfCheck };
