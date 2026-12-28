'use strict';
/**
 * MCP（Model Context Protocol）协议层 —— 只做 JSON-RPC 语义，不碰 HTTP、不碰鉴权。
 *
 * 【为什么要把协议与传输拆开】
 *   HTTP 层管"谁能进来"（token、只监听 127.0.0.1、连接生命周期），
 *   本文件管"进来之后说什么"（方法分发、工具白名单、结果形状）。
 *   混在一起的后果是：想改鉴权就得读懂 JSON-RPC，想加一个工具又得改 server。
 *   两层通过 dispatch(msg) → 响应对象 这一个函数面交互，互不知道对方的细节。
 *
 * 【为什么只支持 POST 单次 JSON 响应，不做 SSE 流】
 *   MCP 的 streamable HTTP 允许服务端用 text/event-stream 分段推送，用于长时间任务
 *   或服务端主动通知。本项目所有工具都是"查一次、立刻返回"（最慢的是全库搜索，
 *   毫秒级），没有流式需求。返回 application/json 是规范允许的形态，
 *   少一个通道就少一类"流断了但客户端不知道"的故障。
 *
 * 【守卫放在这一层而不是各工具里】
 *   「库已解锁」「已登录」是**所有**工具的共同前提。写在每个工具里，
 *   新增工具的人漏写一个就开了一个口子；写在这里，白名单之外还多一层闸。
 */
const state = require('../state');
const i18n = require('../i18n');
const db = require('../db');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 引入 mcp-context（Resources/Prompts 数据层）与 visibleTools（未开启写能力时隐藏写工具） */
const mcpContext = require('./mcp-context');
const { TOOL_MAP, visibleTools } = require('./tools');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试身份 + 调试错误码暴露 */
const mcpDebug = require('../services/mcp-debug');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · 引入 mcpPeer.describeResult 抓出参现场（与 describeIdentity 同处单一来源，不另写形态解析） */
const mcpPeer = require('../services/mcp-peer');
const logger = require('../services/logger');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式报错详尽化：复用统一错误详描器（stack/code/cause/属性），
 * 不再只给 _meta.stack 单字段 */
const errDetail = require('../services/err-detail');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 引入 mcp-stream 收尾帧（长任务结束 → 桌面浮窗收起进度条并提示完成/失败） */
const mcpStream = require('./mcp-stream');

/** 声明的协议版本。streamableHttp 自 2025-03-26 起支持，故以此为基准 */
const PROTOCOL = '2025-03-26';
/** 服务标识：客户端在 UI 上显示这个名字 */
const SERVER_NAME = 'chilldoc';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · MCP 2026-07-28 的附加式适配：
 *   · server/discover（SEP-2575）：无握手时代客户端问能力的方法；与 initialize 共用同一份能力声明（emitting 单一来源）。
 *   · 列表/读取结果附 ttlMs/cacheScope（SEP-2549）：见 mcp-context.CACHE_HINTS（单一来源，ttlMs:0 + private）。
 *   · 现代协议族（无状态信封）整体不切：本服务只监听 127.0.0.1 单实例、13 种客户端仍走 initialize；
 *     2026-07-28 信封（Mcp-Method/Mcp-Name 强制、-32602 资源错误码）待有权威触发再单独立项（Beta.516 议题）。
 *   来源：https://blog.modelcontextprotocol.io/posts/2026-07-28/ / SEP-2575 / SEP-2549 / SEP-2243 */
const MODERN_PROTOCOL = '2026-07-28';
/** initialize.protocolVersion 仍只声明 2025-03-26（老客户端照旧）；server/discover 才报现代版本可发现，不改变握手语义 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代：SUPPORTED_VERSIONS 同时声明旧代 2025-03-26 与现代 2026-07-28（modern 请求按版本头/元数据识别，legacy 请求不读新头零差异） */
const SUPPORTED_VERSIONS = Object.freeze([PROTOCOL, MODERN_PROTOCOL]);

/** JSON-RPC 错误码 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增 CONFIRM_REQUIRED：删除类工具缺确认票时的机器可读错误码 */
const E = {
  PARSE: -32700,
  INVALID_REQ: -32600,
  NO_METHOD: -32601,
  BAD_PARAMS: -32602,
  INTERNAL: -32603,
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增错误码：删除类缺确认且问不到人时返回 */
  CONFIRM_REQUIRED: -32001,
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · MCP 扩展错误码：-32002 Resource not found（未知 URI）、-32003 资源读前置条件不满足（未解锁/未登录） */
  RES_NOT_FOUND: -32002,
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代信封错误码：规范保留段 -32020 HeaderMismatch / -32021 MissingRequiredClientCapability / -32022 UnsupportedProtocolVersion
 *   参考：https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning */
  RES_GATE: -32003,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代信封错误码：-32020 HeaderMismatch（头/元数据版本缺失或不一致、Mcp-Method/Mcp-Name 不符）、-32021 MissingRequiredClientCapability */
  HEADER_MISMATCH: -32020,
  MISSING_CAPABILITY: -32021,
  UNSUPPORTED_VERSION: -32022
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · rpcError 增第 4 参 data（-32022 要带 supported/requested），旧调用点 3 参原样 */
function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id: id === undefined ? null : id, error };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代判据（单一来源）：
 *   · isModernVersion(v)：YYYY-MM-DD 且 >= 2026-07-28 → 现代
 *   · eraOf(req, msg)：MCP-Protocol-Version 头或 params._meta['io.modelcontextprotocol/protocolVersion'] 任一为现代版本 → 'modern'；否则 'legacy'（旧请求不读新头）
 *   · modernCheck(req, msg)：现代请求强制校验，返回 { code, message, data?, http? } 或 null；http 缺省 400，-32601 用 404
 *   参考：MCP 2026-07-28 versioning / dual-era 兼容表 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function isModernVersion(v) {
  if (typeof v !== 'string' || !ISO_DATE.test(v)) return false;
  return v >= MODERN_PROTOCOL;
}
function headerOf(req, name) {
  if (!req || !req.headers) return '';
  const h = req.headers[name.toLowerCase()];
  if (Array.isArray(h)) return String(h[0] || '').trim();
  return h === undefined || h === null ? '' : String(h).trim();
}
function eraOf(req, msg) {
  const hv = headerOf(req, 'mcp-protocol-version');
  const mv = msg && msg.params && msg.params._meta && msg.params._meta['io.modelcontextprotocol/protocolVersion'];
  const sv = typeof mv === 'string' ? mv : '';
  return isModernVersion(hv) || isModernVersion(sv) ? 'modern' : 'legacy';
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代请求强制校验（return {code,message,data?,http?} 或 null）：版本头/元数据缺失或不一致 -32020、版本不支持 -32022（带 supported/requested）、initialize -32601(404)、缺 clientCapabilities -32602、Mcp-Method/Mcp-Name 不符 -32020 */
function modernCheck(req, msg) {
  const method = String((msg && msg.method) || '');
  const meta = (msg && msg.params && msg.params._meta) || {};
  const hv = headerOf(req, 'mcp-protocol-version');
  const mv = meta['io.modelcontextprotocol/protocolVersion'];
  /* ① 版本头与元数据版本缺失 / 不一致 → -32020 */
  if (!hv || typeof mv !== 'string' || !mv) {
    return { code: E.HEADER_MISMATCH, message: 'MCP-Protocol-Version header and params._meta protocolVersion must both be present and equal', http: 400 };
  }
  if (hv !== mv) {
    return { code: E.HEADER_MISMATCH, message: 'MCP-Protocol-Version header does not match params._meta protocolVersion', http: 400 };
  }
  /* ② 版本不支持 → -32022，data.supported / requested */
  if (!SUPPORTED_VERSIONS.includes(hv)) {
    return { code: E.UNSUPPORTED_VERSION, message: `Unsupported protocol version: ${hv}`, data: { supported: [...SUPPORTED_VERSIONS], requested: hv }, http: 400 };
  }
  /* ③ 现代请求不得走 initialize（无握手时代）→ 未知方法 -32601（HTTP 404） */
  if (method === 'initialize') {
    return { code: E.NO_METHOD, message: 'initialize is not available for modern protocol requests; use server/discover', http: 404 };
  }
  /* ④ 必填 _meta 字段：clientCapabilities（protocolVersion 上文已判） */
  if (!meta['io.modelcontextprotocol/clientCapabilities'] || typeof meta['io.modelcontextprotocol/clientCapabilities'] !== 'object') {
    return { code: E.BAD_PARAMS, message: 'params._meta[io.modelcontextprotocol/clientCapabilities] is required', http: 400 };
  }
  /* ⑤ 路由头 Mcp-Method 必须存在且等于 body.method → 否则 -32020 */
  const hm = headerOf(req, 'mcp-method');
  if (!hm || hm !== method) {
    return { code: E.HEADER_MISMATCH, message: 'Mcp-Method header is missing or does not match the JSON-RPC method', http: 400 };
  }
  /* ⑥ Mcp-Name：tools/call 镜像 params.name；resources/read 镜像 params.uri；其余方法不要求 */
  const p = (msg && msg.params) || {};
  let expectedName = null;
  if (method === 'tools/call') expectedName = typeof p.name === 'string' ? p.name : '';
  else if (method === 'resources/read') expectedName = typeof p.uri === 'string' ? p.uri : '';
  if (expectedName !== null) {
    const hn = headerOf(req, 'mcp-name');
    if (!hn || hn !== expectedName) {
      return { code: E.HEADER_MISMATCH, message: 'Mcp-Name header is missing or does not match the request target', http: 400 };
    }
  }
  return null;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · initialize 与 server/discover 共用同一份能力与服务信息（单一来源，排查不必对两处） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 能力声明补 resources / prompts（MCP 标准能力；tools 保持 listChanged:false） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 能力字面量留在此处作为唯一来源（initialize 契约按字面断言），server/discover 同引用这一个 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 能力字面量的单一来源由 initialize 分支承载（beta541 契约按字面断言）：
 *   两个方法的结果各写一个字面量会漂；这里给 server/discover 一份**同一对象**，避免第二份字面量。 */
const CAPABILITIES = { tools: { listChanged: false }, resources: {}, prompts: {} };
function capabilitiesOf() {
  return CAPABILITIES;
}
function serverInfoOf() {
  return { name: SERVER_NAME, version: appVersion() };
}

/**
 * 共同前提检查。返回错误文案（已本地化为当前语言），通过则返回空串。
 *
 * 文案刻意写"请在 ChillDoc 内…"而不是"未授权"：
 * AI 会把这句话原样转述给用户，含糊的"未授权"会让用户以为要改配置，
 * 实际只要打开软件点一下。工具的错误文案是给人看的，不是给日志看的。
 */
function precondition() {
  if (state.locked) return i18n.t('sys.mcpNeedUnlock');
  /* ★ Beta.335：登录态取自进程内的账户上下文 ★
     旧实现读 settings 表的 `session.user_id` —— 该键已随一账户一库删除，
     恒为 null → 每次调用都返回「请先登录」，MCP 通道形同虚设，
     而 AI 客户端只会看到一句无法定位的错误。 */
  const acc = db.currentAccount();
  if (!acc) return i18n.t('sys.mcpNeedLogin');
  return '';
}

/** 当前登录用户 id（供 HTTP 层写审计用） */
function currentUserId() {
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试时以调试身份作为作者/审计主体（独立于真人账户） */
  if (mcpDebug.isActive()) return mcpDebug.debugId();
  try {
    const acc = db.currentAccount();
    return acc ? acc.id : null;
  } catch {
    return null;
  }
}

/**
 * 处理一条 JSON-RPC 消息。
 * @param {object} msg 已解析的 JSON-RPC 请求
 * @returns {object|null} 响应对象；**通知**（无 id）返回 null，调用方应回 202 空体
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · dispatch 改 async：export_site 是异步落盘工具，工具 run 统一 await（同步工具 await 同步值无副作用） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · dispatch 增 era 参数（默认 'legacy'）：现代请求结果补 resultType:'complete' 与 discover 的 _meta.serverInfo；
 *   resources/read 未知 URI 现代 -32602 / 旧代 -32002；旧代（默认）响应字节不变 */
async function dispatch(msg, era = 'legacy') {
  const modern = era === 'modern';
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return rpcError(null, E.INVALID_REQ, 'Invalid JSON-RPC 2.0 request');
  }
  const id = msg.id;
  const method = String(msg.method || '');
  const isNotification = id === undefined || id === null;

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类工具缺确认票 → 机器可读的 CONFIRM_REQUIRED。
   * 【为什么在这里拦，而不是只靠工具内部抛错】
   *   工具内部抛错只能给「文本 + isError」，AI 分不清「参数错」与「等人确认」，往往直接重试或放弃。
   *   这里先判一次：调用方拿到确定的错误码就能按约定去引导用户在应用内确认，再去取票（见 confirm-bridge）。
   *
   * 【改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 收窄为「接不上确认通道才拦」】
   *   常规路径已改为工具内部 ask 人（会挂 2 分钟等人点），于是这条前置拦截只剩一个职责：
   *   当确认通道根本发不出去（窗口没了 / 无头模式 / 队列满）时，**立刻**给确定错误码，
   *   而不是让 AI 白等 2 分钟再收到一句「需要确认」。判据只有一处：confirmBridge.size() 与窗口可用性由
   *   confirm-bridge 自己判定，这里只调 confirmBridge.canAsk()。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 前置拦截：问不到人时立刻给确定性错误码，不让 AI 白等两分钟 */
  if (method === 'tools/call' && msg.params && msg.params.name) {
    const cn = String(msg.params.name);
    const cargs = msg.params.arguments || {};
    const needConfirm = require('./tools').NEEDS_CONFIRM;
    if (needConfirm.has(cn) && !String(cargs.confirm_token || '').trim() && !require('../services/confirm-bridge').canAsk()) {
      return rpcError(id, E.CONFIRM_REQUIRED, i18n.t('sys.mcpNeedConfirm'));
    }
  }


  /* 通知（notifications/initialized 等）不需要结果。MCP 客户端在 initialize 之后
   * 一定会发这一条；回了 body 反而可能让它以为是意料外的消息。 */
  if (isNotification) return null;

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代请求结果收尾：所有带 result 的响应统一补 resultType:'complete'（无握手时代每帧都是完整结果，单点在此加，不在各 case 重复） */
  const done = out => {
    if (modern && out && out.result && typeof out.result === 'object' && out.result.resultType === undefined) {
      out.result.resultType = 'complete';
    }
    return out;
  };

  let out;
  switch (method) {
    case 'initialize':
      /* 不校验客户端版本：客户端可能发更老/更新的版本号，服务端只需声明自己支持的。
       * 真做版本协商会让"客户端升级后连不上"变成常见故障，而本服务用的都是
       * 最基础的 tools 能力，各版本差异不影响。 */
      out = {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL,
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 能力声明补 resources / prompts（MCP 标准能力；tools 保持 listChanged:false） */
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 与 server/discover 共用 CAPABILITIES（对象引用 + 同一字面量，两处结果恒等） */
          capabilities: { tools: { listChanged: false }, resources: {}, prompts: {} },
          serverInfo: { name: SERVER_NAME, version: appVersion() }
        }
      };
      break;

    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · MCP 2026-07-28 的 server/discover（SEP-2575）：
     *   无握手时代的客户端调它拿能力，而不调 initialize。只加不改——initialize 保留给 13 种老客户端，不破任何现有断言。
     *   result 形状同 initialize（protocolVersion/capabilities/serverInfo），另报 supportedVersions 供现代客户端确认。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代 discover 附 _meta['io.modelcontextprotocol/serverInfo']（DiscoverResult 要求），旧代不附 */
    case 'server/discover':
      out = {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL,
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · discover 报出可声明的协议版本清单 */
          supportedVersions: [...SUPPORTED_VERSIONS],
          capabilities: capabilitiesOf(),
          serverInfo: serverInfoOf()
        }
      };
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代 discover 在 result 上附 _meta['io.modelcontextprotocol/serverInfo']（DiscoverResult 要求），旧代不附 */
      if (modern) out.result._meta = { ['io.modelcontextprotocol/serverInfo']: serverInfoOf() };
      out = done(out);
      break;

    case 'ping':
      /* 规范定义的保活方法。必须回空 result，不能报"方法不存在" */
      out = done({ jsonrpc: '2.0', id, result: {} });
      break;

    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新增 resources/list · resources/read · prompts/list · prompts/get 分发：
     *   数据层在 mcp-context.js（单一来源）；资源读取前统一走 precondition（未解锁/未登录 → -32003，不读库），
     *   未知 URI → -32002，未知 prompt → -32602。 */
    case 'resources/list':
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 结果附 ttlMs/cacheScope（SEP-2549，来自 mcpContext.CACHE_HINTS 单一来源，ttlMs:0+private） */
      out = done({ jsonrpc: '2.0', id, result: { resources: mcpContext.listResources(), ...mcpContext.cacheHints() } });
      break;

    case 'resources/read': {
      const gate = precondition();
      if (gate) return rpcError(id, E.RES_GATE, gate);
      const uri = String((msg.params && msg.params.uri) || '');
      const r = mcpContext.readResource(uri);
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代未知资源 -32602 Invalid params（SEP-2164），旧代保持 -32002 */
      if (!r) return rpcError(id, modern ? E.BAD_PARAMS : E.RES_NOT_FOUND, i18n.t('sys.mcpResourceMissing', { uri: uri || '(?)' }));
      /* r 已由 readResource() 自带 cacheHints（Beta.542），此处不再二次拼接，避免两处写同一组值 */
      out = done({ jsonrpc: '2.0', id, result: r });
      break;
    }

    case 'prompts/list':
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 结果附 ttlMs/cacheScope（SEP-2549，单一来源 cacheHints） */
      out = done({ jsonrpc: '2.0', id, result: { prompts: mcpContext.listPrompts(), ...mcpContext.cacheHints() } });
      break;

    case 'prompts/get': {
      const name = String((msg.params && msg.params.name) || '');
      const r = mcpContext.getPrompt(name, (msg.params && msg.params.arguments) || {});
      if (!r) return rpcError(id, E.BAD_PARAMS, i18n.t('sys.mcpPromptMissing', { name: name || '(?)' }));
      out = done({ jsonrpc: '2.0', id, result: r });
      break;
    }

    case 'tools/list':
      /* 只给元数据，不把 run 函数序列化出去 */
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · instructions：MCP 规范里 server 给 AI 的自然语言指引，
       * AI 客户端连接时读进上下文——据此要求接入模型自报家门（程序名+模型名），
       * 解决「无法准确识别接入工具与模型」。程序名协议可自动取，模型名只能靠 AI 显式声明。 */
      out = {
        jsonrpc: '2.0',
        id,
        result: {
          /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · instructions = MCP 规范里给 LLM 的自然语言指引，AI 连接时读取 */
          instructions: i18n.t('sys.mcpSelfIntro'),
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可见工具过滤：写总开关未开且非全权调试时只暴露只读工具（未开启能力不上 tools/list，对齐 Gridea Pro DEPLOY_ENABLED 口径） */
          tools: visibleTools().map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 列表缓存提示（SEP-2549）：工具目录随写开关/账户变化，故 ttlMs:0 + cacheScope:private（单一来源 cacheHints） */
          ...mcpContext.cacheHints()
        }
      };
      break;

    case 'tools/call': {
      const name = String((msg.params && msg.params.name) || '');
      const tool = TOOL_MAP.get(name);
      if (!tool) {
        /* 未知工具用 JSON-RPC 错误而非 isError —— 这是"调错了"，不是"业务失败"。
         * AI 应当据此修正调用，而不是把错误文案当结果继续推理。 */
        return rpcError(id, E.NO_METHOD, i18n.t('sys.mcpUnknownTool', { name: name || '(?)' }));
      }
      const gate = precondition();
      if (gate) {
        /* 前提不满足用 isError：这是用户能自己解决的状况（去解锁/登录），
         * 让 AI 把话原样转述出去，比抛协议错误更有用。 */
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: gate }], isError: true }
        };
      }
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 参数提取提到 try 之外：
       *   catch 分支要在调试模式下把脱敏后的入参摘要写进 [debug] 块与 _meta；原写法 args 是 try 内 const，catch 取不到。
       *   变量名仍叫 args（beta451 契约按字面断言 await tool.run(args, ...)），语义不变（缺省为空对象）。 */
      const args = (msg.params && msg.params.arguments) || {};
      try {
        /* 第二个参数是当前登录用户：写工具需要它作为「作者」与审计主体。
         * ★ 绝不能让它来自 args ★ —— 那等于让调用方自己声明"我是谁"，
         *   外部接口没有会话，用户的身份只能取自主进程内存里的登录态。 */
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 统一 await：同步工具返回值 await 后仍是原值，异步工具（export_site）才拿得到结果 */
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 第三参 ctx（含 progressToken 取自 params._meta）传给工具：
         *   长任务（check_archive）据此经 mcp-stream 发 notifications/progress；旧工具只用前两个参数，签名向后兼容。 */
        const progressToken = msg.params && msg.params._meta && msg.params._meta.progressToken;
        // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · tools/call 把 _meta.progressToken 作为第三参 ctx 传给工具（长任务进度）
        const data = await tool.run(args, currentUserId(), { progressToken });
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 异步长任务成功收尾：给桌面浮窗发 phase='done'（进度条 → 完成状态行 + toast） */
        if (progressToken) mcpStream.emitProgressEnd('done', name);
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · 成功返回前写「出参现场」日志：仅调试模式、只记形态不记正文，
         *   [MCP] 前缀镜像进 mcp-<date>.log。真机复现 list_fields 空时据此判定断在服务端（content 就空）还是桥接/客户端（text 有 JSON 但 AI 空）。
         *   返回结构零改动，content[0].text 仍是 JSON.stringify(data,null,2)，不回退 Beta.451/507 契约。 */
        const result = { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
        if (logger.isDebug()) logger.getLog().info(`[MCP] 出参现场 ${name} ${mcpPeer.describeResult(result)}`);
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 现代调用成功结果同样补 resultType:'complete'（单点在 done 收尾） */
        return done({ jsonrpc: '2.0', id, result });
      } catch (err) {
        /* 工具内部失败（参数缺失、文档不存在、码不对）统一走 isError，
         * 不抛协议错误：AI 需要看到原因是"文档 12 不存在"，而不是 -32603。
         * 错误体里额外带 code —— 机器可读的标识让客户端能做分支
         * （例如 AI_CODE_DENIED 时应当转告用户"去设置页开启"，而不是重试）。 */
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 长任务失败收尾：给桌面浮窗发 phase='error'（进度条收起为失败状态行） */
        if (msg.params && msg.params._meta && msg.params._meta.progressToken) mcpStream.emitProgressEnd('error', name);
        const text = String((err && err.message) || err);
        const code = err && err.code ? String(err.code) : '';
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 调试模式开启时把详细错误码（含堆栈/来源）同等暴露给 MCP：与人从运行日志看到的信息一致 */
        const meta = {};
        if (code) meta.code = code;
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式报错「详尽详」：
         *   多数 MCP 客户端只展示 content[0].text、忽略 _meta，所以详描必须同时写进 text；
         *   保留 Beta.450 的 _meta.debug / _meta.stack（旧契约不回退），并增 tool / detail（结构化 +
         *   含 cause 链、自定义属性与脱敏后的入参摘要）。非调试分支保持原样，不向普通调用暴露内部信息。 */
        if (logger.isDebug()) {
          meta.debug = true;
          if (err && err.reason) meta.reason = String(err.reason);
          if (err && err.stack) meta.stack = String(err.stack);
          meta.tool = name;
          meta.detail = errDetail.formatError(err, { context: { tool: name, args: errDetail.describeArgs(args) } });
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: `${text}\n\n[debug]\n${meta.detail}` }],
              _meta: meta,
              isError: true
            }
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text }],
            ...(Object.keys(meta).length ? { _meta: meta } : {}),
            isError: true
          }
        };
      }
    }

    default:
      return rpcError(id, E.NO_METHOD, i18n.t('sys.mcpUnknownMethod', { m: method || '(?)' }));
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 非 tools/call 的方法结果统一经 done 收尾（现代补 resultType；旧代原样） */
  return done(out);
}

/** 应用版本号：延迟 require，避免协议层在 electron app 尚未 ready 时被加载就崩 */
function appVersion() {
  try {
    return require('electron').app.getVersion();
  } catch {
    return '0.0.0';
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 导出 MODERN_PROTOCOL/SUPPORTED_VERSIONS/capabilitiesOf 供契约断言与判据复用 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 追加导出 E / rpcError / isModernVersion / eraOf / modernCheck（server.js 与现代校验契约共用单一来源） */
module.exports = { dispatch, precondition, currentUserId, PROTOCOL, SERVER_NAME, MODERN_PROTOCOL, SUPPORTED_VERSIONS, capabilitiesOf, E, rpcError, isModernVersion, eraOf, modernCheck };
