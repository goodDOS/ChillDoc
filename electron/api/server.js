'use strict';
/**
 * 本地 HTTP 接口（给外部 AI 客户端用的 MCP 端点）。
 *
 * 【传输形态】MCP streamable HTTP：客户端 POST JSON-RPC 到 /mcp，
 *   服务端直接回 application/json。WorkBuddy 的 mcp.json 里对应
 *   `{"type":"streamableHttp","url":"http://127.0.0.1:<port>/mcp","headers":{"Authorization":"Bearer <token>"}}`。
 *
 * 【为什么必须在主进程内起，不能做成独立进程】
 *   数据库是 sql.js：**全库读入内存 + 手动整库回写**。两个进程各持一份内存副本时，
 *   后写的那个会把先写的整库覆盖 —— 不是丢一条记录，是丢整个库。
 *   而且库外面还套着 AES-256-GCM 容器，独立进程没有口令，压根打不开。
 *   所以只有一种正确形态：服务跟着主进程，读写同一份内存数据。
 *
 * 【三道门，缺一不可】
 *   ① 只监听 127.0.0.1 —— 不暴露到局域网。局域网共享是另一个功能（lan-share），
 *      它有自己的一套令牌与审计，不要在这里开一个旁路。
 *   ② 要求 Bearer 令牌 —— 同机上任何进程都能连 localhost，这是唯一的主体校验。
 *   ③ 校验 Host / 拒绝带 Origin 的请求 —— 挡 DNS rebinding：
 *      恶意网页可以把域名解析到 127.0.0.1，让浏览器替它发请求。虽然它拿不到令牌，
 *      但把这两条一起挡住，才能保证"浏览器永远进不来"这件事不依赖单一条件。
 *
 * 【开关与配置的存储（Beta.524 起）】
 *   开关 enabled 是会话级内存态（默认关、退出即关闭、不存盘）；
 *   端口存账户旁路文件 mcp-config.json，令牌存账户旁路文件 mcp-token.json（均按账户隔离，复用 account-files 单一来源）。
 */
const http = require('http');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 显式引入 node:url 的 URLSearchParams（主进程 lint 不认浏览器全局） */
const { URLSearchParams } = require('node:url');
const i18n = require('../i18n');
const { readJson, writeJson } = require('../services/userdata-store');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 引入账户旁路文件单一来源，供 configFile 按账户派生 */
const { accountFilePath } = require('../services/account-files');
const tokenSvc = require('../services/api-token');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代信封：引入 eraOf / modernCheck / rpcError 做现代请求前置校验（旧请求不经过它们，零行为差异） */
const { dispatch, currentUserId, eraOf, modernCheck, rpcError } = require('./mcp');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 引入 isDebug 与 err-detail：HTTP 层异常在调试模式下返回详尽详情、工具失败写运行日志详情 */
const { getLog, isDebug } = require('../services/logger');
const errDetail = require('../services/err-detail');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方身份（程序/版本/模型）+ 操作来源上下文
 *   两者配合：前者负责「显示是谁」，后者负责「让 db 层的署名与审计自动带上是谁」。 */
const mcpPeer = require('../services/mcp-peer');
const actorCtx = require('../services/actor-context');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 最近调用环形缓冲（工具面板「最近调用」唯一来源） */
const mcpRecent = require('../services/mcp-recent');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 引入 MCP 通知通道（SSE 进度通知/取消，单一来源 mcp-stream.js） */
const mcpStream = require('./mcp-stream');

/** 默认端口。选 45871 是为了少撞常见开发端口（3000/5000/8000/8080 那些） */
const DEFAULT_PORT = 45871;
/** 端口占用时最多顺延尝试几个 */
const PORT_TRIES = 10;
/** 请求体上限：单次 tools/call 的参数不可能有这么大，超过即视为异常 */
const MAX_BODY = 1024 * 1024;
/** 单条消息处理最长时间（毫秒）：卡住就断开，防止客户端无限等 */
const REQ_TIMEOUT = 30000;

let server = null;
let actualPort = 0;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · MCP 开关改为会话级内存态：
 *   默认关、重启/重装/退出即关闭，不落盘也不读盘（用户「mcp 改为退出程序即关闭，不存开关」）。
 *   端口配置仍按账户存 mcp-config.json（偏好需保留），令牌仍按账户存 mcp-token.json（客户端配置无需重配）。 */
let sessionEnabled = false;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 开关按账户隔离：
 *   旧版存 userData 根（全局），切账户不切开关。改复用 account-files.js 账户旁路文件单一来源，
 *   路径随当前账户目录派生、未登录返回 null（getConfig 容错降级 enabled=false = 不开服务）。
 *   与 tokenFile 同构（都用 accountFilePath），保证开关与令牌属于同一账户。 */
function configFile() {
  return accountFilePath('mcp-config.json');
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 开关读内存态 sessionEnabled，端口读账户文件：
 *   即使旧 mcp-config.json 里残留 enabled:true 也不再读取（不背旧数据包袱）。 */
function getConfig() {
  const j = readJson(configFile(), {});
  return {
    enabled: sessionEnabled,
    port: Number.isInteger(j.port) && j.port > 0 && j.port < 65536 ? j.port : DEFAULT_PORT
  };
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · setConfig 只把端口落盘，enabled 仅更新内存态：
 *   开关退出即消失，端口/令牌仍持久化。 */
function setConfig(patch) {
  const next = { ...getConfig(), ...patch };
  sessionEnabled = !!next.enabled;
  writeJson(configFile(), { port: next.port });
  return next;
}

/** 组装 CORS/安全响应头。刻意**不发** Access-Control-Allow-Origin —— 浏览器端一律进不来 */
function baseHeaders(extra) {
  return {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra
  };
}

function sendJson(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(
    code,
    baseHeaders({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length })
  );
  res.end(body);
}

/** Host 白名单：只认本机回环。端口必须与实际监听一致，否则是代理/重绑定 */
function hostOk(req) {
  const h = String(req.headers.host || '').toLowerCase();
  const port = actualPort ? `:${actualPort}` : '';
  return h === `127.0.0.1${port}` || h === `localhost${port}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error(i18n.t('sys.mcpBodyTooLarge')));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(new Error(i18n.t('sys.mcpBodyBadJson')));
      }
    });
    req.on('error', reject);
  });
}

/**
 * 外部调用写审计。
 * detail 里必须带 source=mcp —— 否则审计链算得再准，也说不清"这条是 AI 改的还是人点的"。
 * 只读操作也记：用户需要能查"谁在什么时候把整个库读了一遍"。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 审计显式带接入方（程序/模型），与 actor-context 的 by= 后缀同源 */
function auditCall(method, toolName, ok, note) {
  try {
    const uid = currentUserId();
    if (!uid) return;
    const entity = method === 'tools/call' ? `tool:${toolName || ''}` : method;
    /* db 延迟到这一刻才 require：api/server 可能在 app ready 之前就被加载，
     * 而 db 初始化会碰 app.getPath。放在模块顶部会让"require 顺序"变成隐性约束。 */
    const db = require('../db');
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · detail 显式带上接入程序与模型（与 actor-context 自动追加的 by= 同一份事实，
     *   这里写一份是为了让「MCP 调用」这条审计自身可独立 grep，不依赖链上其它记录）。 */
    const mark = actorCtx.auditMark();
    const who = mark ? `；client=${mark.client}；model=${mark.model}` : '';
    db.safeAudit(
      uid,
      'MCP 调用',
      'api',
      null,
      `source=mcp；${entity}；${ok ? 'ok' : 'fail'}${note ? '；' + note : ''}${who}`
    );
  } catch {
    /* 审计失败不影响接口响应 */
  }
}

async function onRequest(req, res) {
  const url = String(req.url || '');
  const pathname = url.split('?')[0];

  /* ---- 门 ③-a：拒绝浏览器发起的请求 ---- */
  /* 带 Origin 的一定来自浏览器（fetch/XHR）。MCP 客户端是原生进程，不发 Origin。
   * 直接 403，不给任何提示 —— 攻击者拿不到"为什么被拒"的信息。 */
  if (req.headers.origin) {
    getLog().warn('[MCP] 拒绝带 Origin 的请求（疑似浏览器/DNS 重绑定）');
    return sendJson(res, 403, { error: 'forbidden' });
  }
  /* ---- 门 ③-b：Host 必须是本机回环 ---- */
  if (!hostOk(req)) {
    getLog().warn(`[MCP] 拒绝异常 Host：${req.headers.host || '(空)'}`);
    return sendJson(res, 403, { error: 'forbidden' });
  }

  /* 探活：同样要令牌。无鉴权的 /health 会变成一个"这个端口有没有 ChillDoc"的扫描器 */
  if (pathname !== '/mcp') {
    return sendJson(res, 404, { error: 'not_found' });
  }

  /* ---- 门 ②：令牌 ---- */
  if (!tokenSvc.verify(req.headers.authorization)) {
    getLog().warn('[MCP] 令牌无效，拒绝访问');
    /* 401 不带 WWW-Authenticate 详情：避免给猜测者任何额外信息 */
    return sendJson(res, 401, { error: 'unauthorized' });
  }

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · GET /mcp 从 405 改为 SSE 通知流（MCP streamable HTTP 的「GET 收到消息」通道）：
   *   进度通知 notifications/progress 与取消 notifications/cancelled 需要一条可主动推送的连接；
   *   三道门（Host / Origin / 令牌）在到达这里之前已经判过，SSE 不另开口子。
   *   除 GET 与 POST 外仍 405。 */
  if (req.method === 'GET') {
    /* 可选 ?progressToken=…：只订阅对应令牌的进度（不传则收全部通知） */
    const qt = (req.url || '').split('?')[1] || '';
    const progressToken = (qt ? new URLSearchParams(qt).get('progressToken') : '') || '';
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · SSE 流交由 mcp-stream 登记 */
    mcpStream.openStream(res, { progressToken });
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405, baseHeaders({ Allow: 'GET, POST' }));
    return res.end();
  }

  let msg;
  try {
    msg = await readBody(req);
  } catch (e) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 请求体解析失败：调试模式下把完整详情放进 error.data，关闭保持原样 */
    return sendJson(res, 400, {
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: e.message,
        ...(isDebug() ? { data: { debug: true, detail: errDetail.formatError(e) } } : {})
      }
    });
  }

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 每条请求先「认人」：
   *   程序名/版本/模型记入 mcp-peer（浮窗与设置页展示），再划入 actor 上下文 ——
   *   dispatch 与 auditCall 都在这个上下文里跑，db 层的署名与审计才会自动带上来路。
   *   放在暂停判断之前：被暂停时用户更需要看到「谁还在敲」。 */
  const peer = mcpPeer.observe(req, msg);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 身份现场日志：仅调试模式写一条脱敏身份快照，
   *   供用户复现后回传、精确定位「模型未声明」是没传还是字段名没对上；[MCP] 前缀使其镜像进 mcp-<date>.log；
   *   关闭调试零输出；describeIdentity 只读 headers/_meta/clientInfo/顶层键名，不碰 arguments 业务参数。 */
  if (isDebug()) getLog().info(`[MCP] 身份现场 ${mcpPeer.describeIdentity(req, msg)}`);
  const ctx = {
    source: 'mcp',
    client: peer.program,
    model: peer.model,
    ua: peer.ua,
    displayName: peer.displayName
  };
  const who = peer.label;

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 双时代信封校验（在识别身份之后、暂停判断之前）：
   *   eraOf 以请求头 MCP-Protocol-Version 或 params._meta 版本识别代际；仅 era='modern' 时调用 modernCheck，
   *   失败按错误分层回 rpcError（-32020/-32022/-32602 用 400，现代 initialize 未知方法用 404），不进入 dispatch、不写最近调用/审计。
   *   era='legacy' 时下列分支不触发，旧客户端响应的码/形状/头均不变。 */
  let era = 'legacy';
  if (msg && typeof msg === 'object' && !Array.isArray(msg) && typeof msg.method === 'string' && msg.method) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 代际判定：头/元数据声明现代版本才算 modern，旧请求保持 legacy 零差异 */
    era = eraOf(req, msg);
    if (era === 'modern') {
      const bad = modernCheck(req, msg);
      if (bad) return sendJson(res, bad.http || 400, rpcError(msg.id, bad.code, bad.message, bad.data));
    }
  }

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 「暂停」升级为**拦整条 MCP 接口**。
   *
   * 【为什么放在这里，而不是工具内部】
   *   Beta.450 的暂停只在 db.savePost 一处生效：AI 仍能读全库、能删文档、能改分类，
   *   用户点「暂停」后看到的是「它还在干活」—— 这不是暂停，是限流。
   *   这里在令牌校验之后、dispatch 之前一刀切断：任何 JSON-RPC 方法（含 initialize / tools/list /
   *   tools/call）都不再进入业务层，回 503 + 明确文案，AI 客户端能读到「被用户暂停」而不是超时。
   *
   * 【为什么回 503 而不是 200 + isError】
   *   503 是「服务暂时不可用」，语义上正是「接口被掐住」；客户端普遍会退避重试而不是把错误当业务结果。
   *   body 仍给 JSON-RPC error 形状，避免客户端解析崩。
   *
   * 恢复（resume）后立即可用：本判断每次请求现读，无缓存。 */
  const wc = require('../services/write-channel');
  if (wc.status().paused) {
    getLog().warn('[MCP] 接口处于暂停状态，拒绝请求');
    return sendJson(res, 503, { jsonrpc: '2.0', id: (msg && msg.id) || null, error: { code: -32000, message: i18n.t('sys.mcpPaused') } });
  }

  const t0 = Date.now();
  let out;
  try {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · dispatch 与「调用日志 + 审计」整体跑在 actor 上下文里：
     *   只包 dispatch 的话，auditCall 在上下文外，db.audit 拿不到 by= 印记（版本署名仍生效，审计缺一半）。 */
    out = await actorCtx.run(ctx, async () => {
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · dispatch 改异步后在此 await（export_site 落盘需等待完成） */
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 把代际 era 传给 dispatch（现代补 resultType / discover _meta.serverInfo / 资源错误码分流） */
      const r = await dispatch(msg, era);
      const method = String((msg && msg.method) || '');
      const toolName = msg && msg.params && msg.params.name;
      const isErr = !!(r && r.result && r.result.isError) || !!(r && r.error);
      const ms = Date.now() - t0;
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式下 MCP 工具失败也写入运行日志详情：
       *   原日志只有 INFO 行尾的「失败」二字，翻日志查不到原因；再写一条 ERROR，内容即响应里的详尽文本（含堆栈/cause/入参摘要）。 */
      if (isErr && isDebug()) {
        const errTxt =
          (r && r.result && r.result.content && r.result.content[0] && r.result.content[0].text) ||
          (r && r.error ? `[${r.error.code}] ${r.error.message}` : '');
        getLog().error(`[MCP] ${method}${toolName ? ' ' + toolName : ''} 失败详情：\n${errTxt || '(无错误文本)'}`);
      }
      getLog().info(
        `[MCP] ${method}${toolName ? ' ' + toolName : ''} (${ms}ms)${isErr ? ' 失败' : ''}${who ? ' peer=' + who : ''}`
      );
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 每次 MCP 调用记入最近调用缓冲（方法/工具/成败/耗时/接入方） */
      mcpRecent.record({ method, tool: toolName ? String(toolName) : '', ok: !isErr, ms, peer: who || peer.program || '' });
      auditCall(method, toolName, !isErr, `${ms}ms`);
      return r;
    });
  } catch (e) {
    getLog().error(`[MCP] 分发异常${who ? '（peer=' + who + '）' : ''}`, e);
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式下把分发异常的原因与堆栈经 error.data 返回（JSON-RPC 规范预留字段）；
     * 关闭时仍只回「内部错误」 */
    const dbg = isDebug();
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id: (msg && msg.id) || null,
      error: {
        code: -32603,
        message: dbg ? `内部错误：${(e && e.message) || e}` : '内部错误',
        ...(dbg ? { data: { debug: true, detail: errDetail.formatError(e) } } : {})
      }
    });
  }

  /* 通知（无 id）：按 JSON-RPC 规范服务端不回 body。MCP 客户端据此认为已处理。 */
  if (out === null) {
    res.writeHead(202, baseHeaders({ 'Content-Length': 0 }));
    return res.end();
  }
  return sendJson(res, 200, out);
}

/**
 * 启动服务。
 * @returns {{ok:boolean, port?:number, error?:string}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · start 支持 exact 模式：端口设置走 exact（冲突不静默顺延，交回明确错误）；默认仍保持旧自动顺延 */
function start(startOpts = {}) {
  const exact = !!(startOpts && startOpts.exact);
  if (server) return Promise.resolve({ ok: true, port: actualPort });
  const cfg = getConfig();
  const basePort = cfg.port;

  return new Promise(resolve => {
    let attempt = 0;

    const tryListen = () => {
      const port = basePort + attempt;
      const s = http.createServer((req, res) => {
        /* 单条请求兜底超时：客户端半开连接会让 socket 一直挂着 */
        req.setTimeout(REQ_TIMEOUT, () => req.destroy());
        onRequest(req, res).catch(e => {
          getLog().error('[MCP] 请求处理异常', e);
          try {
            /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 兜底 500：调试模式下附 data.detail，关闭保持 { error: 'internal' } */
            if (!res.headersSent) {
              sendJson(
                res,
                500,
                isDebug() ? { error: 'internal', data: { debug: true, detail: errDetail.formatError(e) } } : { error: 'internal' }
              );
            } else res.end();
          } catch {
            /* 响应已断，忽略 */
          }
        });
      });

      s.on('error', err => {
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · exact 模式遇端口占用直接失败（不自动顺延），普通启动保持原顺延逻辑 */
        if (!exact && err && err.code === 'EADDRINUSE' && attempt < PORT_TRIES - 1) {
          attempt++;
          tryListen();
          return;
        }
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 把 err 对象一并传给 logger：调试模式可展开 code/cause（此前被模板字符串吃掉） */
        getLog().error(`[MCP] 启动失败：${(err && err.message) || err}`, err);
        server = null;
        actualPort = 0;
        resolve({ ok: false, error: (err && err.message) || String(err), code: (err && err.code) || '' });
      });

      s.listen(port, '127.0.0.1', () => {
        server = s;
        actualPort = port;
        /* 端口顺延过就落盘，否则下次启动又要从默认端口试起，
         * 而用户在客户端里配的是顺延后的那个 —— 会连不上。 */
        if (port !== basePort) setConfig({ port });
        getLog().info(`[MCP] 接口已启动：http://127.0.0.1:${port}/mcp（仅本机）`);
        resolve({ ok: true, port });
      });
    };

    tryListen();
  });
}

/** 停止服务（应用退出、用户在设置里关闭时调用） */
function stop() {
  return new Promise(resolve => {
    if (!server) {
      actualPort = 0;
      return resolve();
    }
    const s = server;
    server = null;
    actualPort = 0;
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 停止服务前关闭全部 SSE 通知流（否则 close() 会等长连接） */
    mcpStream.closeAll();
    s.close(() => {
      getLog().info('[MCP] 接口已停止');
      resolve();
    });
    /* close() 只停止接受新连接，已建立的 keep-alive 可能拖很久；
     * 设为 0 让现有连接尽快断开，避免退出时卡住。 */
    if (typeof s.closeIdleConnections === 'function') s.closeIdleConnections();
  });
}

/** 当前状态（设置页展示用） */
function status() {
  const cfg = getConfig();
  return {
    enabled: cfg.enabled,
    running: !!server,
    port: actualPort || cfg.port,
    url: actualPort ? `http://127.0.0.1:${actualPort}/mcp` : '',
    hasToken: !!tokenSvc.getToken(),
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 状态附当前 SSE 通知流数量（调试/面板可见） */
    streams: mcpStream.streamCount(),
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 状态自带接入方：
     *   工具页与浮窗读同一个快照，不必各自再发一条 IPC（两处若各查一次，会出现一边有、一边空）。 */
    peer: mcpPeer.snapshot()
  };
}

/** 用户开关：写配置并启停 */
async function setEnabled(on) {
  setConfig({ enabled: !!on });
  if (on) {
    tokenSvc.ensureToken();
    return start();
  }
  await stop();
  return { ok: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 端口设置（面板用）：
 *   ① 1–65535 整数校验；② 运行中先停服务，写配置，按 exact 模式重启；③ 失败回滚旧端口并尽量恢复原服务，
 *   返回 ok:false + code（PORT_IN_USE / PORT_INVALID）交由界面给明确提示，不静默改端口。 */
async function setPort(port) {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return { ok: false, code: 'PORT_INVALID' };
  const cfg = getConfig();
  if (cfg.port === n) return { ok: true, port: n, changed: false };
  const wasEnabled = cfg.enabled;
  if (server) await stop();
  setConfig({ port: n });
  if (!wasEnabled) return { ok: true, port: n, changed: true };
  const r = await start({ exact: true });
  if (!r.ok) {
    setConfig({ port: cfg.port });
    const back = await start({ exact: true });
    return { ok: false, code: r.code === 'EADDRINUSE' ? 'PORT_IN_USE' : 'PORT_START_FAILED', restored: back.ok, port: back.ok ? back.port : cfg.port };
  }
  return { ok: true, port: r.port, changed: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 额外导出 onRequest：
 * 「暂停是否真的拦住请求」必须能被行为级断言验证。只断言源码里有 wc.status().paused 的话，
 * 把判断改成 `if (false && ...)` 契约照样全绿（活性变异实测 372/0）—— 那是假绿。 */
module.exports = { start, stop, status, setEnabled, setPort, getConfig, DEFAULT_PORT, onRequest };
