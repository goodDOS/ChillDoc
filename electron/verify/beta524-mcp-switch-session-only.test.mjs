/**
 * Beta.524 契约：MCP 开关改为退出程序即关闭，不存开关（会话级内存态）
 *
 * 用户原话（2026-12-17）：「mcp改为退出程序即关闭，不存开关」
 *
 * 【模型】
 *   · enabled：进程内存态（默认 false），不读盘不写盘；重启/重装/退出即关闭。
 *   · port：账户旁路文件 mcp-config.json（端口是配置偏好，仍需持久化）。
 *   · token：账户旁路文件 mcp-token.json（客户端配置无需每次重配）。
 *   · 登录不再自动恢复 MCP；退出走 apiServer.setEnabled(false) 清内存态并停服。
 *
 * 验证点：
 *   1. server.js 静态：sessionEnabled 内存变量、getConfig().enabled 读内存、setConfig 只写 { port }
 *   2. 行为级：初始关 → setEnabled(true) 开且运行 → setEnabled(false) 关且停 → 模拟重启（清 require cache）仍关
 *   3. 联动点：keystore 不再自启、main before-quit 调 setEnabled(false)、ipc/api 无启动 handoff
 *   4. 台账 R524 并入 LEDGER；文档存在
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');
const { ok, section, done } = createHarness();

section('1. server.js：enabled 内存态，端口才落盘');
{
  const raw = read('electron/api/server.js');
  const src = strip(raw);
  ok(/let sessionEnabled = false;/.test(src), '★ 新增会话级内存变量 sessionEnabled，默认 false');
  const getFn = /function getConfig\(\) \{[\s\S]*?\n\}/.exec(src);
  ok(!!getFn && /enabled: sessionEnabled/.test(getFn[0]), '★ getConfig().enabled 读内存态（不读 j.enabled）');
  ok(!!getFn && !/j\.enabled/.test(getFn[0]), '旧 mcp-config.json 里的 enabled 字段不再读取（不背旧数据）');
  const setFn = /function setConfig\(patch\) \{[\s\S]*?\n\}/.exec(src);
  ok(!!setFn && /sessionEnabled = !!next\.enabled;/.test(setFn[0]), '★ setConfig 把 enabled 仅写入内存变量');
  ok(!!setFn && /writeJson\(configFile\(\), \{ port: next\.port \}\);/.test(setFn[0]), '★ setConfig 只把 port 落盘（mcp-config.json 不再写 enabled）');
  ok(/async function setEnabled\(on\) \{([\s\S]{0,180})/.test(src), 'setEnabled 保持原入口（写内存态并启停服务）');
}

section('2. 行为级：开关开/关 + 模拟重启后仍关');
{
  const srvPath = path.join(ROOT, 'electron/api/server.js');
  delete require.cache[srvPath];
  const srv1 = require(srvPath);
  ok(srv1.getConfig().enabled === false && srv1.status().running === false, '★ 初始态：关且未运行（未读任何持久化开关）');

  /* 内存中开 → 服务起；不依赖登录/账户目录（configFile 返回 null 时写盘 no-op） */
  let onRes;
  try {
    onRes = await srv1.setEnabled(true);
    ok(srv1.getConfig().enabled === true, '★ setEnabled(true) 后内存态 enabled=true');
    ok(srv1.status().enabled === true && srv1.status().running === true, '★ status 与实质服务同源（开且运行中）');
    ok(onRes && onRes.ok === true, '服务启动成功');
  } finally {
    await srv1.setEnabled(false);
  }
  ok(srv1.getConfig().enabled === false && srv1.status().running === false, '★ setEnabled(false) 后关且停');

  /* 模拟退出重启：清 require cache 后重新载入模块（内存态归零），磁盘没有 enabled 可恢复 */
  delete require.cache[srvPath];
  const srv2 = require(srvPath);
  ok(srv2.getConfig().enabled === false && srv2.status().running === false,
    '★★ 模拟重启后仍为关（退出程序即关闭，不存开关）');
}

section('3. 联动点：登录不自启 / 退出即关闭 / 无启动残留');
{
  const ks = strip(read('electron/keystore.js'));
  ok(!/apiServer\.getConfig\(\)\.enabled/.test(ks) && !/apiServer\.start\(\)/.test(ks),
    '★ keystore 登录后不再自动恢复 MCP（删除 Beta.495 自启链路）');

  const main = read('electron/main.js');
  const bq = main.slice(main.indexOf("app.on('before-quit'"));
  ok(/apiServer\.setEnabled\(false\)/.test(bq), '★ before-quit 调 setEnabled(false)：清会话开关并停服');
  ok(!/apiServer\.stop\(\)/.test(bq), '退出不再只调 stop()（那样内存态未显式清）');

  const api = strip(read('electron/ipc/api.js'));
  ok(!/mcp-autostart/.test(api), '★ 删除注册 IPC 时的启动自启 handoff（会话级默认关，死代码清除）');
  ok(/writeChannel\.handoff\(on \? 'mcp' : 'human'/.test(api), '手动开关仍交接编辑权（与关闭交回 human 成对）');

  /* 令牌与端口仍持久化（不因开关改内存态而断链） */
  const token = strip(read('electron/services/api-token.js'));
  ok(/accountFilePath\('mcp-token\.json'\)/.test(token), '令牌仍按账户存 mcp-token.json（客户端配置不失效）');
  ok(/accountFilePath\('mcp-config\.json'\)/.test(read('electron/api/server.js')), '端口配置仍按账户存 mcp-config.json');
}

section('4. 台账与文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/524:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 524');
  ok(/const R524 = \[/.test(ledger), 'R524 台账段存在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · R524 之后并入 R525：放宽「必须最后一段」为「R523 之后已并入 R524」 */
  ok(/\.\.\.R523,\s*\n\s*\.\.\.R524\b/.test(ledger), 'R524 并入 LEDGER');
  ok(exists('docs/规格-CloseBook.524-MCP开关会话级.md'), '规格文档存在');
  ok(exists('验收清单-CloseBook.524-MCP开关会话级.md'), '验收清单存在');
  ok(/beta524-mcp-switch-session-only\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');
}

done();
