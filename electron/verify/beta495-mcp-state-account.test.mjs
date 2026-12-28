/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 新建契约：MCP 状态机根治（幽灵浮窗/终止死锁）+ 开关与令牌按账户隔离。
 *
 * 【用户三问】① MCP 没工作为何有弹窗 ② 为何无法终止 ③ 开关是否每账户独立
 * 【诊断】三套状态各改各的（enabled / running / owner），停服漏交 owner → 幽灵浮窗；running=false → 终止按钮 disabled → 死锁；
 *   开关与令牌存全局 userData 根 → A 账户令牌可读 B 账户库。
 *
 * 【联网对齐概念】2026-12-09：
 *   · 单一事实源 / 状态机审计（网硕、Remis #224）：多套状态各自读写必然不同步；由状态机统一维护生命周期，
 *     业务不再各自改布尔字段；状态记「已确认事实」不记「意图」。
 *   · iT邦 Day29：同一 runtime 多份状态各有 scope 才合理，关键在写路径收敛到唯一 owner。
 *   据此：把 handoff('human') 收敛到停服唯一来源 stopMcpServer()，所有停服路径必经；token/config 按账户 uid 派生路径。
 *
 * 【约束】以下 beta 契约锁定旧行为，本轮不得破坏：beta450/452/455/464（owner、epoch、终止、浮窗）。
 * 运行：node electron/verify/beta495-mcp-state-account.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 索引追溯：契约文件头统一承载本轮注释，正文锚点在下方逐条说明 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const scope = read('electron/services/account-scope.js');
const api = read('electron/ipc/api.js');
const server = read('electron/api/server.js');
const token = read('electron/services/api-token.js');
const main = read('electron/main.js');
const vue = read('src/components/McpWorkFloat.vue');
const ledger = read('electron/verify/attribution-ledger.mjs');
const runTests = read('scripts/run-tests.mjs');
const cScope = strip(scope), cApi = strip(api), cServer = strip(server), cToken = strip(token), cMain = strip(main), cVue = strip(vue);

section('1. 状态机根治：停服唯一来源交回 owner');
{
  /* stopMcpServer 函数体内必须有 handoff('human') —— 所有停服路径收敛点 */
  const fn = (cScope.match(/function stopMcpServer\(\)\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  ok(/handoff\(\s*'human'/.test(fn), '★ stopMcpServer() 内含 handoff(human)：任何停服都交回编辑权');
  /* api.js stopForLogout 里不再重复 handoff（收敛到单一来源，避免 epoch 多刷） */
  const logout = (cApi.match(/function stopForLogout\(\)\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  ok(!/handoff\(\s*'human'/.test(logout), '★ stopForLogout 删除重复 handoff（由 stopMcpServer 统一交回）');
  ok(/stopMcpServer\(\)/.test(logout), 'stopForLogout 仍走 stopMcpServer 单一停服来源');
}

section('2. 终止死锁解除');
{
  /* 按 @click 反查最近的 <button>（不能用 <button[\s\S]*?@click 非贪婪——会从第一个按钮一路吞到 terminate） */
  const btnOf = click => {
    const at = cVue.indexOf(`@click="${click}"`);
    if (at < 0) return '';
    const start = cVue.lastIndexOf('<button', at);
    const end = cVue.indexOf('</button>', at);
    return start >= 0 && end > at ? cVue.slice(start, end + '</button>'.length) : '';
  };
  const termBtn = btnOf('terminate');
  ok(termBtn.length > 0, '找到终止按钮');
  ok(!/:disabled="!status\.running"/.test(termBtn), '★★ 终止按钮不再被 !running 禁用（幽灵浮窗可关掉）');
  /* 暂停按钮保留 !running 禁用（服务没跑确实无法暂停，属正确语义） */
  ok(/:disabled="!status\.running"/.test(btnOf('togglePause')), '暂停按钮仍禁用 !running（语义正确，未被误改）');
}

section('3. 令牌按账户隔离（复用 account-files 单一来源）');
{
  /* 不自己拼 userData/accounts/<uid> 路径（那会与 account-files.js 重复实现）。
   * 复用 accountFilePath()：它已按当前账户目录派生、未登录返回 null、随账户走。 */
  ok(/account-files/.test(cToken), '★ api-token.js 复用 account-files（账户隔离单一来源）');
  const tokenFn = (cToken.match(/function tokenFile\(\)\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  ok(/accountFilePath/.test(tokenFn), '★ tokenFile() 用 accountFilePath 派生，不再在 userData 根');
  ok(/mcp-token\.json/.test(tokenFn), 'token 用账户级独立文件名 mcp-token.json');
  ok(/function tokenFile\(\)/.test(cToken), 'tokenFile() 仍是路径单一入口（所有消费端走它）');
  ok(/module\.exports[\s\S]*tokenFile/.test(cToken), 'tokenFile 仍导出供 configText 等消费端复用');
}

section('4. 开关按账户隔离（复用 account-files 单一来源）');
{
  /* 收紧：不能只验「引入 currentUser」（server.js 本就有审计用 currentUserId，会假绿）。
   * 验 configFile() 复用 accountFilePath，而非自己拼路径。 */
  ok(/account-files/.test(cServer), '★ server.js 复用 account-files（账户隔离单一来源）');
  const cfgFn = (cServer.match(/function configFile\(\)\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  ok(/accountFilePath/.test(cfgFn), '★ configFile() 用 accountFilePath 派生（不是只引入 currentUser 做审计）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · MCP 开关改会话级内存态：mcp-config.json 仅存端口配置，不再存 enabled */
  ok(/mcp-config\.json/.test(cfgFn), '★ 端口配置仍用账户级独立文件名 mcp-config.json（开关已不存盘）');
  ok(/function configFile\(\)/.test(cServer), 'configFile() 仍是账户级端口配置路径单一入口');
  /* 启动自启：main.js 不再在登录前直接按全局 enabled 拉起（登录前拿不到账户目录）。 */
  ok(!/if\s*\(\s*apiServer\.getConfig\(\)\.enabled\s*\)/.test(cMain),
    '★★ main.js 不在登录前按全局 enabled 自启（避免读到错误账户的开关）');
  /* 联动点：删了启动自启，必须在登录成功后按当前账户 enabled 恢复，否则切账户后开关状态断链。 */
  const keystore = strip(read('electron/keystore.js'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 开关改为会话级（退出即关闭、不存盘）：登录不再自动恢复 MCP */
  ok(!/apiServer\.getConfig\(\)\.enabled/.test(keystore) && !/apiServer\.start\(\)/.test(keystore),
    '★★ keystore 不再登录后自启 MCP（会话级开关，退出即关闭、不存盘）');
}

section('5. 就近追溯与台账 / 注册');
{
  const checkAbove = (txt, anchor) => {
    const lines = txt.split('\n');
    const i = lines.findIndex(l => l.includes(anchor));
    return i < 0 ? '' : lines.slice(Math.max(0, i - 6), i).join('\n');
  };
  ok(/Beta\.495/.test(checkAbove(scope, 'function stopMcpServer')), 'stopMcpServer 上方有 Beta.495 追溯');
  ok(/Beta\.495/.test(checkAbove(token, 'function tokenFile')), 'tokenFile 上方有 Beta.495 追溯');
  ok(/Beta\.495/.test(checkAbove(server, 'function configFile')), 'configFile 上方有 Beta.495 追溯');
  ok(/495:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 495');
  ok(/const R495 = \[/.test(ledger) && /\.\.\.R495/.test(ledger), 'R495 段已定义并并入 LEDGER');
  ok(/'electron\/verify\/beta495-mcp-state-account\.test\.mjs',/.test(runTests), 'beta495 契约已注册');
}

done();
