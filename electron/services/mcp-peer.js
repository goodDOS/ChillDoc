'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新建「接入的 MCP 客户端身份」单一来源：
 * 浮窗展示、审计 detail、创建/改动的署名，三处都从这里取，避免各解析一遍导致对不上。
 *
 * 【概念联网对齐：MCP 到底能不能知道「程序」与「模型」】
 *   参考 ① MCP 规范 initialize：params.clientInfo = { name, version }（2026-07-28 无状态版
 *            把同一份 clientInfo 放进每个请求的 params._meta["io.modelcontextprotocol/clientInfo"]）；
 *   参考 ② 规范解读（connector.zone）：MCP 把「主机（含模型）」与「服务器」分层，
 *            **协议不提供任何让 server 知道模型的机制**；
 *   参考 ③ 业界实践（Cloudflare MCP 遥测、honcho 的 X-Honcho-Plugin）：协议缺的标识
 *            由调用方用自定义 HTTP 头显式声明，服务端据此做归因与审计。
 *   故本模块的口径：
 *     - 程序：x-mcp-client 头 > clientInfo.name/version > User-Agent 兜底（标注为 UA，不冒充程序名）；
 *     - 模型：x-mcp-model 头 > _meta 里的 model 字段 > 记空。
 *   **绝不从 User-Agent 猜模型** —— 猜错会被用户当成审计依据，比显示「未声明」更糟。
 *
 * 【为什么落盘 userData】
 *   浮窗关掉再打开、应用重启后，用户仍应看到「上次是哪个程序、哪个模型接过这台机器」。
 *   身份变化才写盘（调用计数不写），避免每次工具调用都碰磁盘。
 */
const path = require('path');
const { readJson, writeJson } = require('./userdata-store');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 引入 err-detail.describeArgs 做身份现场脱敏序列化（单一来源，不另造判据） */
const errDetail = require('./err-detail');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 自检探针通行证（单一来源）：回环自检带 x-chilldoc-selfcheck: 1 头且 clientInfo.name=SELFCHECK_CLIENT；
 *   observe 遇到自检请求只回快照、不写身份 —— 否则自检会把「当前接入」改写成 chilldoc-selfcheck 1（当前接入数据错源）。
 *   mcp-selfcheck.js 从这里取常量发头，不在两处各写一个字面量。 */
const SELFCHECK_HEADER = 'x-chilldoc-selfcheck';
const SELFCHECK_CLIENT = 'chilldoc-selfcheck';

/** 判定「当前接入」的活跃窗口：超过这个时间没请求，浮窗显示「最近接入」而不是「当前」 */
const ACTIVE_MS = 2 * 60 * 1000;
const MAX_FIELD = 60;

const EMPTY = {
  name: '',
  version: '',
  model: '',
  ua: '',
  tool: '',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · declared：本次会话是否带过明确 clientInfo/header 自报（纯 UA 不算声明到位） */
  declared: false,
  firstSeen: 0,
  lastSeen: 0,
  calls: 0
};

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · UA 噪声名单：底层 HTTP 库/运行时 UA 不是「接入工具」，不作 tool 展示
 *   （data-driven 常量；命中仍走 program 的「UA xxx」兜底与 displayName，绝不冒充具体 AI 工具） */
const UA_NOISE = /^(node|undici|axios|fetch|curl|python|python-requests|httpx|okhttp|go-http-client|java|postmanruntime|insomnia|bun|deno|electron|chromium|chrome)$/i;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 接入工具（UA 自报的真实工具，如 WorkBuddy）：
 *   用户现场日志 parsed.name="" via="ua" + user-agent WorkBuddy/5.13.1，clientInfo 为空；显示 executor-mcp 0.1.0 是
 *   上次 initialize 的 clientInfo 桥接层残留。state.name/program() 一字不动（beta454 断言全保），
 *   仅当「本次请求没带 clientInfo（via=ua）且已有桥接层 state.name」时，把 UA 首段名/版本记为接入工具 tool，
 *   供浮窗优先展示「当前接入：WorkBuddy」。不硬编码工具清单：UA 首段名即工具名（与 uaLabel 同口径）。 */
function uaTool(ua) {
  const first = String(ua || '').split(/\s+/)[0] || '';
  const m = first.match(/^([^/]+)\/([^\s;)]+)/);
  return m ? { name: m[1], version: m[2] } : first ? { name: first, version: '' } : { name: '', version: '' };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · tool 派生单一来源：UA 首段名非噪声且不同于已识别程序名 → 「名 版本」；否则空。
 *   observe（via=ua 的请求）与 ensureLoaded（旧数据没有 tool 字段时）共用同一判据，不各写一份。 */
function toolLabel(ua, name) {
  const t = uaTool(ua);
  if (!t.name || UA_NOISE.test(t.name) || t.name === name) return '';
  return t.version ? `${t.name} ${t.version}` : t.name;
}

let state = { ...EMPTY };
let loaded = false;

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · userData 路径延迟解析：测试在纯 Node 下跑时无 electron，
 * 拿不到路径就只保留内存态（不持久化），不让「可测性」反过来要求调用方替身整个 electron 模块。 */
function storeFile() {
  try {
    const { app } = require('electron');
    if (!app || typeof app.getPath !== 'function') return '';
    return path.join(app.getPath('userData'), 'mcp-peer.json');
  } catch {
    return '';
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 首次访问时读回上次身份（lastSeen 不恢复：重启后不存在「当前接入」） */
function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const file = storeFile();
  if (!file) return;
  const j = readJson(file, {});
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 旧数据净化：历史版本自检探针曾把身份写成 chilldoc-selfcheck 1；载入时按「无自报」处理（清 name/version/declared，
   *   空 tool 视作缺省以按 UA 回推真实接入工具），避免升级后「当前接入」仍显示自检名。 */
  if (str(j.name) === SELFCHECK_CLIENT) {
    j.name = '';
    j.version = '';
    j.declared = false;
    if (!str(j.tool, 200)) j.tool = undefined;
  }
  state = {
    ...EMPTY,
    name: str(j.name),
    version: str(j.version),
    model: str(j.model),
    ua: str(j.ua, 200),
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 旧数据无 tool 字段（386 及以前）：按已存 ua 派生 tool，首次启动就显示真实接入工具而不是桥接层旧名；
     *   j.tool 为字符串（哪怕是空串）时不反推，尊重 observe 明确写下的结论（via≠ua 自报会话不该被 UA 猜成工具）。 */
    tool: str(j.tool, 200) || (typeof j.tool === 'string' ? '' : toolLabel(str(j.ua, 200), str(j.name))),
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 读回 declared（布尔，非字符串） */
    declared: j.declared === true,
    firstSeen: Number(j.firstSeen) || 0
  };
}

function str(v, max = MAX_FIELD) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/** UA 首段（`WorkBuddy/1.2.3 (darwin)` → `WorkBuddy 1.2.3`）；只用于兜底展示，不当成程序名写入署名 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增 UA 兜底解析 */
function uaLabel(ua) {
  const first = String(ua || '').split(/\s+/)[0] || '';
  if (!first) return '';
  const m = first.match(/^([^/]+)\/([^\s;)]+)/);
  return m ? `${m[1]} ${m[2]}` : first;
}

/**
 * 从一次 HTTP 请求 + 已解析的 JSON-RPC 消息里提取身份。
 * 纯函数：不读全局状态、不写盘，测试可直接喂样本。
 * @param {object} req Node IncomingMessage（只读 headers）
 * @param {object} msg JSON-RPC 消息
 * @returns {{name:string, version:string, model:string, ua:string, via:string}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 新增 modelFromBaggage：解析 W3C Baggage 头里的 modelId=... 项（WorkBuddy 5.13 把当前模型写在 baggage：baggage: buddyId=..,modelId=hy4flashdev-exp1,..）；
 *   规范依据：W3C Baggage（https://www.w3.org/TR/baggage/）为逗号分隔 key=value 对，value 可带百分号编码；只取模型声明，不做任何猜测。 */
function modelFromBaggage(bag) {
  const raw = String(bag || '');
  if (!raw) return '';
  for (const part of raw.split(',')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const k = part.slice(0, eq).trim();
    if (k !== 'modelId' && k !== 'model_id' && k !== 'model') continue;
    let v = part.slice(eq + 1).trim();
    /* 去掉可能存在的属性格（;prop=1） */
    const semi = v.indexOf(';');
    if (semi >= 0) v = v.slice(0, semi).trim();
    try { v = decodeURIComponent(v); } catch (e) { /* 原样 */ }
    if (v) return str(v);
  }
  return '';
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：解析优先级集中在此（header > clientInfo/_meta > UA） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · parse 模型来源补第 4 顺位 baggage.modelId（修「依旧无法识别接入模型」：WorkBuddy 把 modelId 放 baggage 头） */
function parse(req, msg) {
  const h = (req && req.headers) || {};
  const p = (msg && msg.params) || {};
  const meta = (p && p._meta) || {};
  const ci = p.clientInfo || meta['io.modelcontextprotocol/clientInfo'] || {};
  const ua = str(h['user-agent'], 200);
  const headerName = str(h['x-mcp-client']);
  const headerModel = str(h['x-mcp-model']);
  const metaModel = str(meta['io.modelcontextprotocol/model']) || str(meta.model);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · baggage 模型候选（最低优先级，前三种都没有才取） */
  const bagModel = modelFromBaggage(h['baggage']);
  return {
    name: headerName || str(ci.name),
    version: headerName ? '' : str(ci.version),
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 模型取值补 baggage.modelId 兜底 */
    model: headerModel || metaModel || bagModel,
    ua,
    via: headerName ? 'header' : str(ci.name) ? 'clientInfo' : ua ? 'ua' : 'none'
  };
}

/**
 * 记录一次接入活动。
 * @returns {object} 快照（同 snapshot()）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 自检请求判定（纯函数）：头 x-chilldoc-selfcheck=1 或 clientInfo.name 是内部自检名 → 不是真实接入方。 */
function isSelfCheck(req, msg) {
  const h = (req && req.headers) || {};
  if (String(h[SELFCHECK_HEADER] || '').trim() === '1') return true;
  const p = (msg && msg.params) || {};
  const ci = p.clientInfo || {};
  return str(ci.name) === SELFCHECK_CLIENT;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 自检不记入接入身份：在 ensureLoaded/计数/覆盖 name 之前直接返回当前快照（不碰 state、不置 declared、不累计 calls）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：合并规则放在这里 —— clientInfo 非空才覆盖，
 * 避免后续 tools/call 只带 UA 时把 initialize 拿到的程序名冲掉。 */
function observe(req, msg) {
  if (isSelfCheck(req, msg)) return snapshot();
  ensureLoaded();
  const info = parse(req, msg);
  const now = Date.now();
  if (!state.firstSeen) state.firstSeen = now;
  state.lastSeen = now;
  state.calls += 1;
  let changed = false;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · UA 变化也算身份变化并落盘：下次启动「上次接入」可据此派生 tool（旧数据无 tool 时） */
  if (info.ua && info.ua !== state.ua) {
    state.ua = info.ua;
    changed = true;
  }
  if (info.name) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 接入程序换人时清掉旧客户端的模型/声明态：避免「新程序 + 旧模型」拼成假身份（新请求自带模型则下面重新写入） */
    if (state.name && state.name !== info.name) {
      state.model = '';
      state.declared = false;
      changed = true;
    }
    if (state.name !== info.name || state.version !== info.version) changed = true;
    state.name = info.name;
    state.version = info.version;
  }
  if (info.model && state.model !== info.model) {
    state.model = info.model;
    changed = true;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 自报确认：只有「本次带 clientInfo/header 明确自报」（via≠ua）才算声明到位，
   *   同时把 state.declared 置位；纯 UA 的 tools/list 永远不算 declar（UI 的模型归属依据）。 */
  if (info.via !== 'ua' && (info.name || info.model)) state.declared = true;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 修「又变回去」：v513 只在「有桥接层 state.name」时才记录 tool，
   *   没有桥接层时（只剩 UA，如重启后首次 tools/list）tool=''、UI 退回 program 显示桥接层旧名。改为：
   *   1) 只要本次请求 via=ua，就把 UA 首段名按 toolLabel 记为 tool（不再依赖 state.name；UA_NOISE 噪声名自动排除）；
   *   2) 本次请求带了明确自报（header/clientInfo，via≠ua）→ 清空 tool，回单层显示；
   *   3) state.name/program()/displayName() 一字不动（beta454 署名口径锁定），tool 只作展示优先层（UI 覆盖 program）。 */
  const tool = info.via === 'ua' ? toolLabel(info.ua, state.name) : '';
  if (state.tool !== tool) {
    state.tool = tool;
    changed = true;
  }
  if (changed) persist();
  return snapshot();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 只写身份字段；调用计数与 lastSeen 是运行时态，重启清零合理 */
function persist() {
  const file = storeFile();
  if (!file) return;
  writeJson(file, {
    name: state.name,
    version: state.version,
    model: state.model,
    ua: state.ua,
    tool: state.tool,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · declared 持久化：重启后“上次接入”是否完成自报仍可判断 */
    declared: state.declared === true,
    firstSeen: state.firstSeen
  });
}

/** 展示用程序名：显式名优先，UA 兜底时加 `UA ` 前缀，让人知道这只是进程自报 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：展示名（不写库） */
function program() {
  if (state.name) return state.version ? `${state.name} ${state.version}` : state.name;
  const ua = uaLabel(state.ua);
  return ua ? `UA ${ua}` : '';
}

/**
 * 写库署名：`MCP·WorkBuddy 1.2.3/claude-sonnet-4.5`。
 * 程序名取不到时写 `MCP·unknown`（ASCII，可 grep）；模型未声明时不写 `model-unset`，
 * 避免把「不知道」包装成一个看起来像型号的字符串 —— 审计里有精确的 model=unset。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：署名（写入 author_name / user_name） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 署名优先用真实接入工具 state.tool（UA 自报，如 WorkBuddy 5.13.1），无则回落 program()：
 *   修「AI 创建的文档作者名没对齐实际创建者」——此前 displayName 只取桥接层 clientInfo（executor-mcp 0.1.0），
 *   而与浮窗一致的真实接入工具是 WorkBuddy。clientInfo 路径（tool 空）行为不变（beta454 断言全保）。 */
function displayName() {
  ensureLoaded();
  const p = state.tool || program() || 'unknown';
  return `MCP·${p}${state.model ? '/' + state.model : ''}`.slice(0, 80);
}

/** 当前快照（浮窗 / 设置页展示） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增 */
function snapshot() {
  ensureLoaded();
  const now = Date.now();
  const active = state.lastSeen > 0 && now - state.lastSeen <= ACTIVE_MS;
  const p = program();
  return {
    name: state.name,
    version: state.version,
    model: state.model,
    ua: state.ua,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · program 原样输出（beta454 锁定）；其下新增 tool/bridge 两字段不改变原语义 */
    program: p,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · tool=真实接入工具（UA 自报，桥接层存在时才有）；bridge=桥接层身份（state.name/version 的派生展示，state 不另存避免双源） */
    /* 上下两字段为同一改动段：tool 由 observe 同源判定写入，bridge 仅 tool 非空时派生 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · tool=真实接入工具，bridge=桥接层身份；beta514 起 only-UA 也可非空 */
    tool: state.tool,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · bridge=桥接层身份（state.name/version 派生），仅 tool 非空（确有桥接层分工）才给值，同源自报留空 */
    bridge: state.tool && state.name ? (state.version ? `${state.name} ${state.version}` : state.name) : '',
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · declared：自报确认状态（UI 模型归属判据），与 tool 一样走快照消费 */
    declared: state.declared === true,
    /* label 给人看：`WorkBuddy 1.2.3 · claude-sonnet-4.5`；模型未声明时只给程序，界面自己补「未声明」 */
    label: p ? `${p}${state.model ? ' · ' + state.model : ''}` : '',
    displayName: displayName(),
    firstSeen: state.firstSeen,
    lastSeen: state.lastSeen,
    calls: state.calls,
    connected: state.lastSeen > 0,
    active
  };
}

/** 重置（登出/切账户：上一个账户的接入记录不得留在下一个账户眼前） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：账户切换即清除，避免跨账户串味 */
function reset() {
  state = { ...EMPTY };
  loaded = true;
  persist();
}

/**
 * 身份现场日志文本（调试模式抓样本用）：把一次请求里所有身份候选位置脱敏后拼成一段可读文本。
 * 纯函数：不读状态、不写盘。args 业务参数只记键名（topParams），绝不记值（可能含文档正文/敏感数据）。
 * 敏感头的值由 err-detail.describeArgs 统一脱敏（authorization/cookie/x-api-key 命中键名 → ***），键名保留便于核对。
 * @param {object} req Node IncomingMessage（只读 headers）
 * @param {object} msg JSON-RPC 消息
 * @returns {string}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 新增 describeIdentity：先抓样本再定解析，覆盖 method/parsed/全部 headers/_meta 全键/clientInfo/params 顶层键；
 *   不记录 arguments 全文（只读 Object.keys），脱敏复用 err-detail.describeArgs。 */
function describeIdentity(req, msg) {
  const h = (req && req.headers) || {};
  const p = (msg && msg.params) || {};
  const meta = p._meta || {};
  const ci = p.clientInfo || meta['io.modelcontextprotocol/clientInfo'] || {};
  const method = String((msg && msg.method) || '');
  /* 请求头：全部键保留，值交 describeArgs 脱敏（敏感键 → ***） */
  const headers = {};
  for (const k of Object.keys(h)) headers[k] = h[k];
  /* params 顶层只记键名 —— arguments 的值可能是文档正文，绝不能落日志 */
  const topParams = Object.keys(p);
  const parts = [
    `method=${method}`,
    `parsed=${errDetail.describeArgs(parse(req, msg))}`,
    `headers=${errDetail.describeArgs(headers)}`,
    `_meta=${errDetail.describeArgs(meta)}`,
    `clientInfo=${errDetail.describeArgs(ci)}`,
    `topParams=${errDetail.describeArgs(topParams)}`
  ];
  return parts.join(' ');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · 新增 describeResult：抓「出参真实形态」的现场日志（与 describeIdentity 入参现场配套）。
 * 背景：用户报告 list_fields 空但字段存在，对照实验 list_tags/list_regions/get_stats 正常，沙箱复现不出。
 *   静态证据：三工具在 tools.js 完全同构、统一 JSON.stringify→content[0].text，服务端不可能独有地让 list_fields 空；
 *   Beta.507 已改返回形态（裸数组→对象）真机依旧，故按 debug-fix-method §2 停止猜形态、改抓现场。
 * 口径：只记 content 块数/type/text 长度、structured 有无及键名、isError/code —— 绝不记 text 全文（可能是文档正文/敏感数据），
 *   与 describeIdentity 不记 arguments 值同口径。真机据此把问题切两半：服务端 text 有 JSON 而 AI 空 → 断在桥接/客户端；服务端 content 就空 → 断在服务端。 */
function describeResult(result) {
  const r = result && typeof result === 'object' ? result : {};
  const content = Array.isArray(r.content) ? r.content : [];
  const parts = [`content.len=${content.length}`];
  content.forEach((c, i) => {
    const type = (c && c.type) || '?';
    const text = c && typeof c.text === 'string' ? c.text : '';
    parts.push(`content[${i}].type=${type} textLen=${text.length}`);
  });
  const sc = r.structuredContent;
  parts.push(`structured=${sc !== undefined && sc !== null ? 'yes' : 'no'}`);
  if (sc && typeof sc === 'object' && !Array.isArray(sc)) {
    parts.push(`structuredKeys=${Object.keys(sc).join(',')}`);
  }
  parts.push(`isError=${r.isError === true ? 'true' : 'false'}`);
  const code = (r._meta && r._meta.code) || r.code;
  if (code) parts.push(`code=${String(code)}`);
  return parts.join(' | ');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 导出 modelFromBaggage（纯函数，契约直接断言） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 导出自检判定与常量（mcp-selfcheck 取常量、契约测 isSelfCheck） */
module.exports = { parse, observe, snapshot, displayName, reset, describeIdentity, describeResult, modelFromBaggage, isSelfCheck, SELFCHECK_HEADER, SELFCHECK_CLIENT, ACTIVE_MS };
