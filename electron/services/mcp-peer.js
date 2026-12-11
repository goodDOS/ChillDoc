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

/** 判定「当前接入」的活跃窗口：超过这个时间没请求，浮窗显示「最近接入」而不是「当前」 */
const ACTIVE_MS = 2 * 60 * 1000;
const MAX_FIELD = 60;

const EMPTY = {
  name: '',
  version: '',
  model: '',
  ua: '',
  firstSeen: 0,
  lastSeen: 0,
  calls: 0
};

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
  state = {
    ...EMPTY,
    name: str(j.name),
    version: str(j.version),
    model: str(j.model),
    ua: str(j.ua, 200),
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
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：解析优先级集中在此（header > clientInfo/_meta > UA） */
function parse(req, msg) {
  const h = (req && req.headers) || {};
  const p = (msg && msg.params) || {};
  const meta = (p && p._meta) || {};
  const ci = p.clientInfo || meta['io.modelcontextprotocol/clientInfo'] || {};
  const ua = str(h['user-agent'], 200);
  const headerName = str(h['x-mcp-client']);
  const headerModel = str(h['x-mcp-model']);
  const metaModel = str(meta['io.modelcontextprotocol/model']) || str(meta.model);
  return {
    name: headerName || str(ci.name),
    version: headerName ? '' : str(ci.version),
    model: headerModel || metaModel,
    ua,
    via: headerName ? 'header' : str(ci.name) ? 'clientInfo' : ua ? 'ua' : 'none'
  };
}

/**
 * 记录一次接入活动。
 * @returns {object} 快照（同 snapshot()）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：合并规则放在这里 —— clientInfo 非空才覆盖，
 * 避免后续 tools/call 只带 UA 时把 initialize 拿到的程序名冲掉。 */
function observe(req, msg) {
  ensureLoaded();
  const info = parse(req, msg);
  const now = Date.now();
  if (!state.firstSeen) state.firstSeen = now;
  state.lastSeen = now;
  state.calls += 1;
  if (info.ua) state.ua = info.ua;
  let changed = false;
  if (info.name) {
    if (state.name !== info.name || state.version !== info.version) changed = true;
    state.name = info.name;
    state.version = info.version;
  }
  if (info.model && state.model !== info.model) {
    state.model = info.model;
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
function displayName() {
  ensureLoaded();
  const p = program() || 'unknown';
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
    program: p,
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

module.exports = { parse, observe, snapshot, displayName, reset, ACTIVE_MS };
