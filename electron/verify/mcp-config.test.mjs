/**
 * mcp-config 单测：锁住各 AI 客户端的字段名与传输类型写法。
 *
 * 【为什么这些断言值得写】
 *   客户端配置写错的表现不是报错，而是「界面上服务不出现」或「连上了但 401」，
 *   用户完全看不出是哪个字段的问题。下面每条断言都对应一个实测踩过的坑：
 *     · Cursor 多了 type 字段 → 服务被跳过
 *     · Cherry 用了 url 而不是 baseUrl → 连接为空
 *     · Windsurf 用了 url 而不是 serverUrl → 同上
 *     · Codex 用了 headers 而不是 http_headers → 鉴权头不生效
 *     · VS Code 用了 mcpServers 而不是 servers → 整个文件不被识别
 *     · Claude 旧版桥接的 Authorization 冒号后带空格 → Windows 上被拆成两个参数
 *   这些改回去都是「看起来更统一」的诱惑，所以必须由测试守住。
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..');
const cfg = require(path.join(ROOT, 'electron/services/mcp-config.js'));

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) {
    pass++;
    console.log('  ✓', msg);
  } else {
    fail++;
    console.log('  ✗', msg);
  }
};

const CTX = { url: 'http://127.0.0.1:45871/mcp', token: 'deadbeef', port: 45871 };
const get = id => cfg.build(id, CTX);

console.log('\n[1] 客户端清单');
{
  const ids = cfg.IDS;
  ok(ids.includes('codex'), '清单包含 Codex CLI');
  ok(ids.includes('qwen') && ids.includes('doubao'), '清单包含千问与豆包');
  ok(ids.includes('workbuddy'), '清单仍包含 WorkBuddy（历史入口不丢）');
  ok(ids.length >= 11, `客户端数量 ≥ 11（实际 ${ids.length}）`);
  ok(new Set(ids).size === ids.length, '清单无重复 id');
  const gui = cfg.CLIENTS.filter(c => c.gui).map(c => c.id);
  ok(
    gui.length === 2 && gui.includes('qwen') && gui.includes('doubao'),
    '只有千问与豆包标为界面填写（gui: true）'
  );
}

console.log('\n[2] 每个客户端都能生成、且带令牌');
{
  let bad = [];
  for (const id of cfg.IDS) {
    const r = get(id);
    if (!r || r.id !== id) bad.push(id);
    /* gui 客户端没有 text（改用逐项表格），其余必须含令牌 */
    if (!r.gui && !String(r.text).includes(CTX.token)) bad.push(id + ':no-token');
    if (!r.gui && !String(r.text).includes(CTX.url)) bad.push(id + ':no-url');
  }
  ok(bad.length === 0, '全部客户端配置含 URL 与令牌' + (bad.length ? ' → ' + bad.join(', ') : ''));
}

console.log('\n[3] 字段名陷阱（改回"统一写法"会立刻红）');
{
  const cursor = get('cursor');
  ok(!/"type"\s*:/.test(cursor.text), 'Cursor 配置不含 type 字段（多写会让它跳过该服务）');
  ok(/"url"/.test(cursor.text), 'Cursor 用 url');

  const cherry = get('cherry');
  ok(/"baseUrl"/.test(cherry.text), 'Cherry Studio 用 baseUrl');
  ok(!/"url"\s*:/.test(cherry.text), 'Cherry Studio 不得出现 url 字段');

  const windsurf = get('windsurf');
  ok(/"serverUrl"/.test(windsurf.text), 'Windsurf 用 serverUrl');
  ok(!/"url"\s*:/.test(windsurf.text), 'Windsurf 不得出现 url 字段');

  const vscode = get('vscode');
  ok(/"servers"\s*:/.test(vscode.text), 'VS Code 顶层键是 servers');
  ok(!/"mcpServers"\s*:/.test(vscode.text), 'VS Code 不得用 mcpServers');

  const wb = get('workbuddy');
  ok(/"streamableHttp"/.test(wb.text), 'WorkBuddy 用驼峰 streamableHttp');
  ok(/"mcpServers"\s*:/.test(wb.text), 'WorkBuddy 用 mcpServers');

  const claude = get('claude');
  ok(/"type"\s*:\s*"http"/.test(claude.text), 'Claude Desktop 新版 type 为 http');
}

console.log('\n[4] Codex 用 TOML 而非 JSON');
{
  const c = get('codex');
  ok(/\[mcp_servers\.chilldoc\]/.test(c.text), 'Codex 有 [mcp_servers.chilldoc] 段');
  ok(/http_headers/.test(c.text), 'Codex 用 http_headers 而非 headers');
  ok(/url\s*=\s*"/.test(c.text), 'Codex 用 TOML 的 url = "…" 写法');
  ok(!/^\s*\{/m.test(c.text), 'Codex 配置不是 JSON 对象');
  ok(c.file.includes('config.toml'), 'Codex 配置文件为 config.toml');
}

console.log('\n[5] Claude 旧版桥接（mcp-remote）');
{
  const b = get('claudeBridge');
  const parsed = JSON.parse(b.text);
  const srv = parsed.mcpServers.chilldoc;
  ok(srv.command === 'npx', '桥接用 npx 启动');
  ok(srv.args.includes('mcp-remote'), 'args 含 mcp-remote');
  /* ★ 关键：冒号后不能有空格。带空格时 Windows 会把它拆成两个 argv，
   *   服务端只收到空的 Authorization，表现为「连上了但 401」。 */
  const authArg = srv.args.find(a => a.startsWith('Authorization'));
  ok(!!authArg, 'args 含 Authorization 参数');
  ok(authArg === 'Authorization:${AUTH_HEADER}', 'Authorization 冒号后无空格，且引用环境变量');
  ok(srv.env && srv.env.AUTH_HEADER === `Bearer ${CTX.token}`, '真实令牌放在 env.AUTH_HEADER 里');
  ok(!JSON.stringify(srv.args).includes(CTX.token), '令牌不出现在 args（否则会因空格被拆断）');
}

console.log('\n[6] 界面型客户端不给假配置');
{
  for (const id of ['qwen', 'doubao']) {
    const r = get(id);
    ok(r.gui === true, `${id} 标记为 gui: true`);
    ok(!r.text, `${id} 不产出配置文本（避免用户拿到一份贴不进任何文件的 JSON）`);
    ok(r.note, `${id} 带专属说明（要讲清云端不可达，否则用户会以为配置写错）`);
  }
  const q = get('qwen').note;
  const d = get('doubao').note;
  ok(q === 'Qwen' && d === 'Doubao', 'note 后缀与 i18n key 命名一致（apiNoteQwen / apiNoteDoubao）');
}

console.log('\n[7] 未知客户端不崩、退回 WorkBuddy 口径');
{
  let threw = false;
  let r = null;
  try {
    r = get('no-such-client');
  } catch (e) {
    threw = true;
  }
  ok(!threw, '传未知 id 不抛异常');
  ok(r && /streamableHttp/.test(r.text), '未知 id 退回 WorkBuddy 的驼峰写法');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 当前用户名后缀：
 * 多账户共用 chilldoc 无法区分，配置 server 名改为 chilldoc_<safeSlug(name)>；
 * 协议层 SERVER_NAME 不变（工具名前缀契约）。未传 name 时保持无后缀历史行为。 */
console.log('\n[8] 配置名带当前用户名后缀（Beta.498）');
{
  ok(typeof cfg.safeSlug === 'function' && typeof cfg.serverKey === 'function', '导出 safeSlug/serverKey');
  ok(cfg.safeSlug('张三') === 'user', '纯中文用户名兜底为 user（不破坏配置语法）');
  ok(cfg.safeSlug('Al Ice') === 'al-ice', '空格折叠为连字符、统一小写');
  ok(cfg.serverKey({}) === 'chilldoc', '未传 name 时退回基础名 chilldoc（历史兼容）');
  const NAMED = { ...CTX, name: 'Alice' };
  ok(cfg.serverKey(NAMED) === 'chilldoc_alice', '带 name 时 server key 为 chilldoc_alice');
  const wb = cfg.build('workbuddy', NAMED);
  ok(wb.serverKey === 'chilldoc_alice', 'build 返回 serverKey');
  ok(/"chilldoc_alice"\s*:/.test(wb.text), 'WorkBuddy JSON key 带用户后缀');
  const codex = cfg.build('codex', NAMED);
  ok(/\[mcp_servers\.chilldoc_alice\]/.test(codex.text), 'Codex TOML 段名带用户后缀');
  const bridge = JSON.parse(cfg.build('claudeBridge', NAMED).text);
  ok(!!bridge.mcpServers.chilldoc_alice, 'Claude Bridge server key 带用户后缀');
  const dsh = cfg.build('dsh', NAMED).text;
  ok(/id: mcp-chilldoc_alice/.test(dsh), 'DSH 条目 id 带用户后缀');
  ok(/serverName: chilldoc\b/.test(dsh), '★ DSH serverName 仍为 chilldoc（工具名前缀不变）');
  // 令牌/URL 不因后缀丢失
  ok(wb.text.includes(CTX.token) && codex.text.includes(CTX.url), '加后缀后仍含令牌与 URL');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
