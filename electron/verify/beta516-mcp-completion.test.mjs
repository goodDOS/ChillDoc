/**
 * Beta.516 契约②：MCP 工具功能补完（按 CloseBook.515 缺口清单 P1：端口自定义 / 连接自检 / 工具目录 / 最近调用 / 写通道显示）
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

section('1. 主进程服务：最近调用环形缓冲 / 自检判据 / 工具目录');
{
  const rc = require(ROOT + '/electron/services/mcp-recent.js');
  rc.clear();
  for (let i = 0; i < rc.MAX + 5; i++) rc.record({ method: 'tools/call', tool: 't' + i, ok: i % 2 === 0, ms: i, peer: 'WorkBuddy' });
  const list = rc.recent();
  ok(rc.MAX === 30 && list.length === rc.MAX, `★ 最近调用上限 ${rc.MAX} 条（超出截断）`);
  ok(list[0].tool === 't' + (rc.MAX + 4), '最新调用排在前面');
  rc.record({ method: 'tools/call', tool: 'fail', ok: false, ms: 9 });
  ok(rc.recent()[0].ok === false && rc.recent()[0].time > 0 && list[0].ok === true, '记录含成败（未传 ok 默认成功）与时间戳');
  rc.clear();
  ok(rc.recent().length === 0, 'clear 清空');

  const sc = require(ROOT + '/electron/services/mcp-selfcheck.js');
  const good = sc.summarize({ running: true, hasToken: true, loggedIn: true, paused: false, owner: 'mcp', toolCount: 36, httpOk: true, httpDetail: 'ok' });
  ok(good.ok === true && good.items.length === 6 && good.items.every(i => i.ok), '★ 自检判据：六项全过 → ok=true');
  const bad = sc.summarize({ running: false, hasToken: false, loggedIn: true, paused: true, owner: 'mcp', toolCount: 0, httpOk: false });
  ok(bad.ok === false && bad.items.filter(i => !i.ok).length === 5, '★ 缺服务/令牌/写通道暂停/无工具/回环失败逐项判失败');

  const tools = require(ROOT + '/electron/api/tools.js');
  const cat = tools.catalog();
  ok(cat.total === tools.TOOLS.length && cat.rows.length === cat.total, '★ 工具目录总数 = TOOLS.length（实时派生）');
  ok(cat.counts.read + cat.counts.write + cat.counts.confirm + cat.counts.ui === cat.total, '四组计数之和 = 总数（无漏分）');
  ok(cat.rows.every(r => r.name && r.group && typeof r.description === 'string'), '每项含名称/描述/分组');
  ok(cat.rows.filter(r => r.group === 'confirm').every(r => tools.NEEDS_CONFIRM.has(r.name)) && cat.rows.filter(r => r.group === 'confirm').length === tools.NEEDS_CONFIRM.size, '确认组 ≡ NEEDS_CONFIRM（不手抄清单）');
  ok(cat.rows.some(r => r.group === 'ui' && r.name.startsWith('ui_')), 'ui_* 归界面操作组');
}

section('2. 回环探测行为：initialize 成功 / 401 失败 / 超时失败（本地 HTTP 桩）');
{
  const sc = require(ROOT + '/electron/services/mcp-selfcheck.js');
  const srv = http.createServer((req, res) => {
    if (req.headers.authorization !== 'Bearer good-token') { res.writeHead(401); return res.end('unauthorized'); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 'selfcheck', result: { protocolVersion: '2024-11-05' } }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const okRes = await sc.httpProbe(port, 'good-token', 800);
  ok(okRes.ok === true && okRes.detail === 'ok', '★★ httpProbe：令牌正确 + initialize 回包 → ok');
  const badRes = await sc.httpProbe(port, 'bad-token', 800);
  ok(badRes.ok === false && badRes.detail === 'unauthorized', '★ 令牌错误（401）→ unauthorized');
  await new Promise(r => srv.close(r));
  const dead = await sc.httpProbe(port, 'good-token', 300);
  ok(dead.ok === false && !!dead.detail, '服务已关 → 探测失败并有原因');
}

section('3. 端口设置：exact 模式失败不静默顺延，失败回滚原端口');
{
  const serverSrc = strip(read('electron/api/server.js'));
  ok(/async function setPort\(port\)/.test(serverSrc) && /module\.exports = \{ start, stop, status, setEnabled, setPort/.test(serverSrc), '★ server 导出 setPort');
  ok(/function start\(startOpts = \{\}\)/.test(serverSrc) && /const exact = !!\(startOpts && startOpts\.exact\)/.test(serverSrc), '★ start 支持 exact 模式');
  ok(/if \(!exact && err && err\.code === 'EADDRINUSE'/.test(serverSrc), 'exact 模式端口占用不自动顺延');
  ok(/setConfig\(\{ port: cfg\.port \}\)[\s\S]{0,160}start\(\{ exact: true \}\)/.test(serverSrc), '★ 新端口失败回滚旧端口并尝试恢复服务');
  ok(/code: r\.code === 'EADDRINUSE' \? 'PORT_IN_USE' : 'PORT_START_FAILED'/.test(serverSrc), '失败返回明确 code（端口占用 / 启动失败）');
  const ipc = strip(read('electron/ipc/api.js'));
  ok(/handle\('api:setPort'/.test(ipc) && /handle\('api:selfCheck'/.test(ipc) && /handle\('api:toolCatalog'/.test(ipc) && /handle\('api:recentCalls'/.test(ipc), '★ IPC 四条新通道齐全');
  const preload = read('electron/preload.js');
  for (const k of ['apiSetPort:', 'apiSelfCheck:', 'apiToolCatalog:', 'apiRecentCalls:']) ok(preload.includes(k), `preload 映射 ${k}`);
  ok(/mcpRecent\.record\(\{ method, tool:/.test(strip(read('electron/api/server.js'))), '★ 每次 MCP 调用的成败/耗时/接入方写入最近调用');
}

section('4. MCP 面板补完 UI：端口 / 写通道 / 自检 / 工具目录 / 最近调用 / 模型引导');
{
  const api = strip(read('src/components/settings/ApiSection.vue'));
  ok(/applyPort\(\)/.test(api) && /A\.apiSetPort\(\{ port: n \}\)/.test(api), '★ 端口输入 + 应用调用 apiSetPort');
  ok(/apiPortInUse/.test(api) && /apiPortStartFailed/.test(api), '端口失败按 code 给出「被占用 / 启动失败」明确提示');
  ok(/A\.apiWriteChannelStatus\(\)/.test(api) && /togglePause\(\)/.test(api) && /apiMcpPause|apiMcpResume/.test(api), '★ 写通道状态进面板，可暂停/恢复');
  ok(/runCheck\(\)/.test(api) && /A\.apiSelfCheck\(\)/.test(api) && /selfCheck\.items/.test(api), '★ 连接自检按钮 + 逐项结果清单');
  ok(/catalogGroups/.test(api) && /apiToolCatalog/.test(api) && /apiCatalogTitle/.test(api), '★ 工具目录（只读分组展示）');
  ok(/A\.apiRecentCalls\(\)/.test(api) && /apiRecentTitle/.test(api) && /openAudit\(\)/.test(api) && /goto\('settings', \{ sec: 'audit' \}\)/.test(api), '★ 最近调用区 + 查看审计直达');
  ok(/apiModelTip/.test(api), '模型声明引导文案在面板中');

  const settings = read('src/i18n/parts/settings.zh-CN.js');
  for (const k of ['apiPort', 'apiSelfCheck', 'apiCatalogTitle', 'apiRecentTitle', 'apiModelTip', 'apiWcPaused']) {
    ok(new RegExp(`\\n  ${k}:`).test(settings), `settings.zh-CN 含 ${k}`);
  }
}

done();
