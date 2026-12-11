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
 * 【为什么开关状态存 userData 而不是数据库 settings】
 *   加密库锁着的时候读不到数据库 settings —— 那就无法判断该不该起服务，
 *   也就无法在锁定时给出"请先在 ChillDoc 内解锁"这句明确提示（只能表现为连不上）。
 *   开关是"本机能力开关"，不是"业务数据"，与 token 同级放在 userData 更合适，
 *   顺带也符合"换数据目录不该把接口开关状态带走"。
 */
const http = require('http');
const i18n = require('../i18n');
const { readJson, writeJson } = require('../services/userdata-store');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 引入账户旁路文件单一来源，供 configFile 按账户派生 */
const { accountFilePath } = require('../services/account-files');
const tokenSvc = require('../services/api-token');
const { dispatch, currentUserId } = require('./mcp');
const { getLog } = require('../services/logger');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方身份（程序/版本/模型）+ 操作来源上下文
 *   两者配合：前者负责「显示是谁」，后者负责「让 db 层的署名与审计自动带上是谁」。 */
const mcpPeer = require('../services/mcp-peer');
const actorCtx = require('../services/actor-context');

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

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 开关按账户隔离：
 *   旧版存 userData 根（全局），切账户不切开关。改复用 account-files.js 账户旁路文件单一来源，
 *   路径随当前账户目录派生、未登录返回 null（getConfig 容错降级 enabled=false = 不开服务）。
 *   与 tokenFile 同构（都用 accountFilePath），保证开关与令牌属于同一账户。 */
function configFile() {
  return accountFilePath('mcp-config.json');
}
function getConfig() {
  const j = readJson(configFile(), {});
  return {
    enabled: j.enabled === true,
    port: Number.isInteger(j.port) && j.port > 0 && j.port < 65536 ? j.port : DEFAULT_PORT
  };
}
function setConfig(patch) {
  const next = { ...getConfig(), ...patch };
  writeJson(configFile(), next);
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

  if (req.method !== 'POST') {
    /* MCP streamable HTTP 的 GET 用于建立服务端推送流，本项目不提供 */
    res.writeHead(405, baseHeaders({ Allow: 'POST' }));
    return res.end();
  }

  let msg;
  try {
    msg = await readBody(req);
  } catch (e) {
    return sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: e.message } });
  }

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 每条请求先「认人」：
   *   程序名/版本/模型记入 mcp-peer（浮窗与设置页展示），再划入 actor 上下文 ——
   *   dispatch 与 auditCall 都在这个上下文里跑，db 层的署名与审计才会自动带上来路。
   *   放在暂停判断之前：被暂停时用户更需要看到「谁还在敲」。 */
  const peer = mcpPeer.observe(req, msg);
  const ctx = {
    source: 'mcp',
    client: peer.program,
    model: peer.model,
    ua: peer.ua,
    displayName: peer.displayName
  };
  const who = peer.label;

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
      const r = await dispatch(msg);
      const method = String((msg && msg.method) || '');
      const toolName = msg && msg.params && msg.params.name;
      const isErr = !!(r && r.result && r.result.isError) || !!(r && r.error);
      const ms = Date.now() - t0;
      getLog().info(
        `[MCP] ${method}${toolName ? ' ' + toolName : ''} (${ms}ms)${isErr ? ' 失败' : ''}${who ? ' peer=' + who : ''}`
      );
      auditCall(method, toolName, !isErr, `${ms}ms`);
      return r;
    });
  } catch (e) {
    getLog().error(`[MCP] 分发异常${who ? '（peer=' + who + '）' : ''}`, e);
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id: (msg && msg.id) || null,
      error: { code: -32603, message: '内部错误' }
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
function start() {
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
            if (!res.headersSent) sendJson(res, 500, { error: 'internal' });
            else res.end();
          } catch {
            /* 响应已断，忽略 */
          }
        });
      });

      s.on('error', err => {
        if (err && err.code === 'EADDRINUSE' && attempt < PORT_TRIES - 1) {
          attempt++;
          tryListen();
          return;
        }
        getLog().error(`[MCP] 启动失败：${(err && err.message) || err}`);
        server = null;
        actualPort = 0;
        resolve({ ok: false, error: (err && err.message) || String(err) });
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

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 额外导出 onRequest：
 * 「暂停是否真的拦住请求」必须能被行为级断言验证。只断言源码里有 wc.status().paused 的话，
 * 把判断改成 `if (false && ...)` 契约照样全绿（活性变异实测 372/0）—— 那是假绿。 */
module.exports = { start, stop, status, setEnabled, getConfig, DEFAULT_PORT, onRequest };
