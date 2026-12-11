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
const { TOOLS, TOOL_MAP } = require('./tools');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试身份 + 调试错误码暴露 */
const mcpDebug = require('../services/mcp-debug');
const logger = require('../services/logger');

/** 声明的协议版本。streamableHttp 自 2025-03-26 起支持，故以此为基准 */
const PROTOCOL = '2025-03-26';
/** 服务标识：客户端在 UI 上显示这个名字 */
const SERVER_NAME = 'chilldoc';

/** JSON-RPC 错误码 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增 CONFIRM_REQUIRED：删除类工具缺确认票时的机器可读错误码 */
const E = {
  PARSE: -32700,
  INVALID_REQ: -32600,
  NO_METHOD: -32601,
  BAD_PARAMS: -32602,
  INTERNAL: -32603,
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增错误码：删除类缺确认且问不到人时返回 */
  CONFIRM_REQUIRED: -32001
};

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } };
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
async function dispatch(msg) {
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

  switch (method) {
    case 'initialize':
      /* 不校验客户端版本：客户端可能发更老/更新的版本号，服务端只需声明自己支持的。
       * 真做版本协商会让"客户端升级后连不上"变成常见故障，而本服务用的都是
       * 最基础的 tools 能力，各版本差异不影响。 */
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version: appVersion() }
        }
      };

    case 'ping':
      /* 规范定义的保活方法。必须回空 result，不能报"方法不存在" */
      return { jsonrpc: '2.0', id, result: {} };

    case 'tools/list':
      /* 只给元数据，不把 run 函数序列化出去 */
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · instructions：MCP 规范里 server 给 AI 的自然语言指引，
       * AI 客户端连接时读进上下文——据此要求接入模型自报家门（程序名+模型名），
       * 解决「无法准确识别接入工具与模型」。程序名协议可自动取，模型名只能靠 AI 显式声明。 */
      return {
        jsonrpc: '2.0',
        id,
        result: {
          /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · instructions = MCP 规范里给 LLM 的自然语言指引，AI 连接时读取 */
          instructions: i18n.t('sys.mcpSelfIntro'),
          tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))
        }
      };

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
      try {
        const args = (msg.params && msg.params.arguments) || {};
        /* 第二个参数是当前登录用户：写工具需要它作为「作者」与审计主体。
         * ★ 绝不能让它来自 args ★ —— 那等于让调用方自己声明"我是谁"，
         *   外部接口没有会话，用户的身份只能取自主进程内存里的登录态。 */
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 统一 await：同步工具返回值 await 后仍是原值，异步工具（export_site）才拿得到结果 */
        const data = await tool.run(args, currentUserId());
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
        };
      } catch (err) {
        /* 工具内部失败（参数缺失、文档不存在、码不对）统一走 isError，
         * 不抛协议错误：AI 需要看到原因是"文档 12 不存在"，而不是 -32603。
         * 错误体里额外带 code —— 机器可读的标识让客户端能做分支
         * （例如 AI_CODE_DENIED 时应当转告用户"去设置页开启"，而不是重试）。 */
        const text = String((err && err.message) || err);
        const code = err && err.code ? String(err.code) : '';
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 调试模式开启时把详细错误码（含堆栈/来源）同等暴露给 MCP：与人从运行日志看到的信息一致 */
        const meta = {};
        if (code) meta.code = code;
        if (logger.isDebug()) {
          meta.debug = true;
          if (err && err.reason) meta.reason = String(err.reason);
          if (err && err.stack) meta.stack = String(err.stack);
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
}

/** 应用版本号：延迟 require，避免协议层在 electron app 尚未 ready 时被加载就崩 */
function appVersion() {
  try {
    return require('electron').app.getVersion();
  } catch {
    return '0.0.0';
  }
}

module.exports = { dispatch, precondition, currentUserId, PROTOCOL, SERVER_NAME };
