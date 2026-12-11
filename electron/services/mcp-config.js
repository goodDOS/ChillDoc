'use strict';
/**
 * 各 AI 客户端的 MCP 配置片段生成器。
 *
 * 【为什么单独成模块】
 *   客户端数量会持续增长（已 13 个），每个的字段名、文件位置、传输类型写法都不同。
 *   若留在 ipc/api.js 里，那个文件会从 76 行涨到 400 行，且每加一个客户端都要改动
 *   IPC 层的 diff。这里只做「给定 url + token，产出该客户端能直接用的文本」，
 *   不碰 IPC、不碰文件系统。
 *
 * ---------- 字段名陷阱（都是实测踩过的，不要\"统一一下\"）----------
 *   · WorkBuddy / Trae / Cline：传输类型字段叫 `streamableHttp`（驼峰），不是 `http`
 *   · Cursor：**不写** `type` 字段，它靠 url 推断
 *   · Cherry Studio：URL 字段叫 **`baseUrl`**，不是 `url`
 *   · Windsurf：URL 字段叫 **`serverUrl`**，不是 `url`
 *   · Claude Desktop ≥ 2025.6：`type: 'http'`
 *   · Claude Desktop 旧版：只认 stdio，必须经 `mcp-remote` 桥接
 *   · VS Code Copilot：配置在 `.vscode/mcp.json`，键叫 `servers` 而非 `mcpServers`
 *   · DeepSeek Harness：**不是 JSON**，配置是 YAML `cordis.patch.yml` 的 `- insert:` 块；
 *     传输类型写 `streamable-http`（连字符），条目名是 `@deepseek-ai/dsh-mcp-client`
 *
 * 【千问 / 豆包为什么标「电脑客户端」】
 *   它们的**桌面版**支持自定义 MCP 并能访问 127.0.0.1；
 *   而手机 App 与云端平台（百炼 / 火山方舟）是**厂商服务器**发起连接，
 *   永远到不了用户本机 —— 那不是配置问题，是网络拓扑不可达。
 *   文案必须把这条说清，否则用户会一直以为是配置写错了。
 */

/** 客户端清单。gui: true 表示只能通过界面表单填，没有可粘贴的配置文件 */
const CLIENTS = [
  { id: 'workbuddy', file: 'mcp.json', gui: false },
  { id: 'codex', file: '~/.codex/config.toml', gui: false },
  { id: 'qwen', file: '', gui: true },
  { id: 'doubao', file: '', gui: true },
  { id: 'trae', file: 'mcp.json', gui: false },
  { id: 'cursor', file: '~/.cursor/mcp.json', gui: false },
  { id: 'cherry', file: 'mcp.json', gui: false },
  { id: 'windsurf', file: '~/.codeium/windsurf/mcp_config.json', gui: false },
  { id: 'cline', file: 'cline_mcp_settings.json', gui: false },
  { id: 'claude', file: 'claude_desktop_config.json', gui: false },
  { id: 'claudeBridge', file: 'claude_desktop_config.json', gui: false },
  { id: 'vscode', file: '.vscode/mcp.json', gui: false },
  { id: 'dsh', file: '~/.dsh/cordis.patch.yml', gui: false }
];

const IDS = CLIENTS.map(c => c.id);

/** 统一取出服务地址与令牌：两者都由调用方给，避免本模块反查全局状态 */
function pick(ctx) {
  return { url: ctx.url, token: ctx.token };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 当前账户名 → 安全 slug：
 * 用户名可能含中文/空格/标点，直接塞进 JSON key / TOML 段名 / YAML id 会破坏配置语法。
 * 只保留 [a-z0-9_-]，其余折叠为 '-'，去首尾 '-'，限长 24；纯中文名（slug 为空）用 'user' 兜底。
 * 大小写统一小写，保证同一账户每次生成一致后缀。 */
function safeSlug(name) {
  const s = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return s || 'user';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 配置 server 名 = 基础名 + 当前用户后缀：
 * 多账户共用默认名 chilldoc，AI 客户端里无法区分连的是哪个账户。加当前用户名后缀即可区分。
 * 注意：这里只改「给客户端粘贴的配置片段」里的 server key，不改 electron/api/mcp.js 的 SERVER_NAME
 * （那是协议 initialize.serverInfo.name 与 DSH 工具名前缀，历史契约锁定，改了会破坏工具调用）。
 * 未传 name（未登录/兼容旧调用）时返回基础名 chilldoc，保持历史行为。 */
function serverKey(ctx) {
  const base = 'chilldoc';
  return ctx && ctx.name ? `${base}_${safeSlug(ctx.name)}` : base;
}

/**
 * Claude Desktop 旧版走 mcp-remote 桥接。
 *
 * 【为什么 Authorization 是 `Authorization:${AUTH}` 且冒号后无空格】
 *   Claude Desktop 在 Windows 上启动子进程时**不对参数做引号转义**，
 *   写成 `Authorization: Bearer xxx` 会被拆成两个 argv，服务端收到的是
 *   只有 `Authorization:` 一个头 —— 报 401 却看不出原因。
 *   把整串放进 env，再用 `${AUTH_HEADER}` 引用，就把空格关进了环境变量里。
 *
 * 【为什么 args 里写 npx.cmd 的绝对路径占位】
 *   Windows 的 CreateProcess 不解析 `.cmd`，直接写 `npx` 会 ENOENT。
 *   这里给 `npx`，在配置说明里提示 Windows 用户换成 `npx.cmd` 全路径 ——
 *   写死 `C:\Program Files\nodejs\npx.cmd` 在别人的机器上更常见是错的。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 桥接配置 server key 用外部传入的 key（含用户后缀） */
function claudeBridgeCfg({ url, token }, key) {
  return {
    mcpServers: {
      [key]: {
        command: 'npx',
        args: ['-y', 'mcp-remote', url, '--header', 'Authorization:${AUTH_HEADER}'],
        env: { AUTH_HEADER: `Bearer ${token}` }
      }
    }
  };
}

/**
 * 生成指定客户端的配置。
 * @param {string} id  见 CLIENTS
 * @param {{url:string, token:string, port:number}} ctx
 * @returns {{id:string, file:string, gui:boolean, text:string, note:string}}
 */
function build(id, ctx) {
  const { url, token } = pick(ctx);
  const key = serverKey(ctx);
  const meta = CLIENTS.find(c => c.id === id) || CLIENTS[0];
  const auth = { Authorization: `Bearer ${token}` };

  /* qwen/doubao 走 gui 分支，text 留空（前端改渲染逐项填写的表格） */
  let text;
  switch (id) {
    case 'codex':
      /* Codex CLI 用 TOML，字段名与 JSON 版完全不同：
       * `[mcp_servers.名]` + `http_headers`。写成 mcpServers 它读不出来。 */
        text = [
          '# ~/.codex/config.toml',
          `[mcp_servers.${key}]`,
          `url = "${url}"`,
          '',
          `[mcp_servers.${key}.http_headers]`,
          `Authorization = "Bearer ${token}"`,
          ''
        ].join('\n');
      break;

    case 'dsh':
      /* DeepSeek Harness 用 cordis.patch.yml（YAML），不是 JSON：
       *   · 顶层 `- insert:` 是 Cordis patch 语法，缺了这一行整条会被**静默跳过**、
       *     工具不会出现（官方 crosswalk 教程明确警告）—— 片段注释里也要提醒别删；
       *   · transport 是连字符写法，不是其它客户端的驼峰写法，也不是 http；
       *   · name 必须是官方客户端包，serverName 决定模型可见的工具名前缀，别改；
       *   · 规格 q-0：令牌明文内嵌（粘贴即用），note 里警告勿把该文件提交进仓库。
       * 这是「追加到已有文件」的补丁片段，不是整份替换，故开头写明保留原有内容。
       * ★ 片段里的注释刻意用英文：standardize ⑥-8 要求 electron/ 下用户可见中文零残留，
       *   本地化说明由 12 语 settings.apiNoteDsh 在设置页提供；配置片段本身是技术文本，
       *   不该随 ChillDoc 的界面语言变化。 */
      text = [
        '# ~/.dsh/cordis.patch.yml  (Windows: the .dsh folder under your home directory)',
        '# Append this block to the end of the file; keep existing content. Never remove the - insert: line.',
        '- insert:',
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · DSH 条目 id 加用户后缀以区分账户；
         * serverName 仍为 chilldoc —— 它是模型可见工具名前缀，属协议契约（同 SERVER_NAME），不得改。 */
        `    - id: mcp-${key}`,
        "      name: '@deepseek-ai/dsh-mcp-client'",
        '      config:',
        '        serverName: chilldoc',
        '        transport: streamable-http',
        `        url: ${url}`,
        '        headers:',
        `          Authorization: Bearer ${token}`,
        ''
      ].join('\n');
      break;

    case 'cursor':
      /* Cursor 不认 type 字段，多写一个会让它判定为未知类型而跳过该 server */
      text = json({ mcpServers: { [key]: { url, headers: auth } } });
      break;

    case 'cherry':
      /* Cherry Studio 的字段名是 baseUrl */
      text = json({ mcpServers: { [key]: { type: 'streamableHttp', baseUrl: url, headers: auth } } });
      break;

    case 'windsurf':
      /* Windsurf 的字段名是 serverUrl */
      text = json({ mcpServers: { [key]: { serverUrl: url, headers: auth } } });
      break;

    case 'claude':
      /* Claude Desktop 新版：type 固定 'http' */
      text = json({ mcpServers: { [key]: { type: 'http', url, headers: auth } } });
      break;

    case 'claudeBridge':
      text = json(claudeBridgeCfg({ url, token }, key));
      break;

    case 'vscode':
      /* VS Code 的键是 servers，不是 mcpServers */
      text = json({ servers: { [key]: { type: 'http', url, headers: auth } } });
      break;

    case 'qwen':
    case 'doubao':
      /* 这两个没有可粘贴的文件，只给逐项填写指引（值由前端按 apiField* 渲染） */
      text = '';
      break;

    default:
      /* WorkBuddy / Trae / Cline：驼峰 streamableHttp */
      text = json({ mcpServers: { [key]: { type: 'streamableHttp', url, headers: auth } } });
  }

  return { id, file: meta.file, gui: meta.gui, text, note: noteOf(id), serverKey: key };
}

/** 补充说明的 i18n key 后缀（前端拼 `settings.apiNote${Note}`） */
function noteOf(id) {
  const map = {
    qwen: 'Qwen',
    doubao: 'Doubao',
    claude: 'Claude',
    claudeBridge: 'ClaudeBridge',
    cursor: 'Cursor',
    cherry: 'Cherry',
    windsurf: 'Windsurf',
    vscode: 'Vscode',
    codex: 'Codex',
    dsh: 'Dsh'
  };
  return map[id] || '';
}

function json(o) {
  return JSON.stringify(o, null, 2);
}

module.exports = { CLIENTS, IDS, build, safeSlug, serverKey };
