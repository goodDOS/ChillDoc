'use strict';
/**
 * 本地接口（MCP）的设置通道：开关、状态、令牌、一键生成客户端配置。
 *
 * 【为什么单独一个 ipc 域，而不塞进 settings.js】
 *   这几条通道操作的是 userData 里的本机凭据与 HTTP 服务生命周期，
 *   与 settings.js 那套「数据库 settings 表读写」是完全不同的存储与语义。
 *   混在一起会让「设置改完为什么没落库」这类排查变得困难。
 *
 * 【为什么令牌要能明文读回】
 *   用户必须把它复制到 WorkBuddy 的 mcp.json 里。这是唯一用途，除此之外不落任何地方：
 *   不进数据库、不进备份、不进导出包、不写日志。
 */
const { handle, currentUser } = require('./shared');
const db = require('../db');
const server = require('../api/server');
const tokenSvc = require('../services/api-token');
const mcpConfig = require('../services/mcp-config');
const accountScope = require('../services/account-scope');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 唯一编辑通道：MCP 模式开启即交接所有权给 mcp，暂停/终止受控 */
const writeChannel = require('../services/write-channel');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 全权调试模式（内存态独立账户，关闭即清除） */
const mcpDebug = require('../services/mcp-debug');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方身份：浮窗/工具页要显示当前接入的程序与模型 */
const mcpPeer = require('../services/mcp-peer');
const logger = require('../services/logger');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 自检 / 最近调用 / 工具目录（只读派生） */
const mcpSelfCheck = require('../services/mcp-selfcheck');
const mcpRecent = require('../services/mcp-recent');
const toolsApi = require('../api/tools');

function registerApi() {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 删除启动自启 handoff：MCP 开关改为会话级内存态，
   *   注册 IPC 时必为关；编辑通道由 api:setEnabled(true) 唯一交接（与退出 setEnabled(false) 成对）。 */

  handle('api:status', async () => server.status());

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 编辑通道状态查询（浮窗实时显示 owner/epoch/暂停态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 状态查询补 running：浮窗据此判断「接口在跑就允许暂停」，不再用 owner 作禁用条件 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 状态查询补 running：浮窗据此判断「接口在跑就允许暂停」，不再用 owner 作禁用条件 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 状态查询补 peer：浮窗据此显示「谁在接入、哪个模型」 */
  handle('api:writeChannelStatus', async () => ({
    ...writeChannel.status(),
    running: !!(server.status() || {}).running,
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方快照（与 server.status 同一份事实） */
    peer: mcpPeer.snapshot()
  }));

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权调试模式已删除（能力并入 AI 测试账户）。
   * 保留 api:fullDebugStatus 通道但语义改为「读取当前会话的全权身份态」——它现在反映「是否登录 AI 账户」，
   * 不再有开关。保留通道名是为了兼容可能的旧调用方与契约，返回值结构不变（active/id/debugErrors）。 */
  handle('api:fullDebugStatus', async () => ({ ...mcpDebug.snapshot(), debugErrors: logger.isDebug() }));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 暂停写入（浮窗底部暂停按钮；所有权仍归 mcp） */
  handle('api:mcpPause', async () => ({ ok: writeChannel.pause(), ...writeChannel.status() }));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 恢复写入（浮窗底部继续按钮） */
  handle('api:mcpResume', async () => ({ ok: writeChannel.resume(), ...writeChannel.status() }));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 终止：关闭服务 + 所有权交回人（fencing epoch++ 使陈旧 MCP 请求失效） */
  handle('api:mcpTerminate', async () => {
    await server.setEnabled(false);
    writeChannel.handoff('human', 'mcp-terminated');
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 变量名 debugUid：不占用 R448 锚点 */
    const debugUid = currentUser();
    if (debugUid) db.safeAudit(debugUid, 'MCP 调用', 'api', null, 'source=tools;mcp-terminated');
    return writeChannel.status();
  });

  handle('api:setEnabled', async p => {
    const on = !!p.enabled;
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除「关闭接口时清除全权账户」逻辑：
     * 全权现是 AI 测试账户的身份属性（mcp-debug.isActive 读账户 kind），不再有独立开关可清除。
     * AI 账户登出时身份自然消失，无需在接口关闭时额外清理，避免两套状态源。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 开关 MCP 即交接唯一编辑通道：开→mcp，关→human */
    writeChannel.handoff(on ? 'mcp' : 'human', on ? 'mcp-enabled' : 'mcp-disabled');
    const r = await server.setEnabled(on);
    /* 开关本身是安全相关的动作：谁在什么时候把这台机器的文档库开给了外部程序，
     * 必须留痕。detail 里带 source 标识便于和 MCP 自身的调用区分。
     * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · source 从 settings 改 tools（MCP 入口已从设置页移到工具页，标识跟着归位；历史记录仍是 settings，不影响） */
    const uid = currentUser();
    if (uid) {
      /* detail 用 ASCII 标识，不做本地化：审计记录要能跨语言、跨版本被 grep 到。 */
      db.safeAudit(uid, 'MCP 调用', 'api', null, `source=tools;${on ? 'enabled' : 'disabled'}`);
    }
    return r;
  });

  /* 令牌明文：仅供界面显示/复制。不写审计 —— 用户点开面板看自己的令牌是常态操作，
   * 每次都记一条会把审计淹没，反而掩盖真正的异常访问。 */
  handle('api:token', async () => ({ token: tokenSvc.getToken() }));

  handle(
    'api:resetToken',
    async () => {
      const token = tokenSvc.resetToken();
      const uid = currentUser();
      if (uid) {
        /* 重置令牌会让所有已配置的客户端立即失效 —— 这是唯一的撤销手段，必须留痕 */
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · source settings→tools（MCP 归位工具页） */
        db.safeAudit(uid, 'MCP 调用', 'api', null, 'source=tools;reset-token');
      }
      /* 重置后服务若在跑，令牌已换，无需重启：verify() 每次都读文件 */
      return { token };
    },
    /* 重置令牌 = 把此前所有配了该令牌的 AI 客户端踢下线。
     * 这个动作本身是"撤销授权"，若能被无票调用，攻击者可以把用户的正常配置打断。 */
    { guarded: true }
  );

  /* 客户端清单：前端按下拉框渲染，顺序即展示顺序 */
  handle('api:clients', async () => mcpConfig.CLIENTS.map(c => ({ id: c.id, file: c.file, gui: c.gui })));

  /**
   * 生成指定客户端的配置片段。
   *
   * 【为什么放主进程生成】
   *   端口与令牌的唯一来源都在主进程，渲染层只负责显示与复制。
   *   在渲染层拼字符串会出现"面板显示 A 端口、配置里写 B 端口"这类错位，
   *   而且每加一个客户端就要改一遍前端 —— 现在只改 services/mcp-config.js。
   *
   * 不传 client 时退回 workbuddy（历史调用点 api:configText 的等价行为）。
   */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · MCP 补完通道：端口设置（失败带明确 code，不静默改）/ 连接自检 / 工具目录 / 最近调用 */
  handle('api:setPort', async p => server.setPort(p && p.port));
  handle('api:selfCheck', async () => mcpSelfCheck.runSelfCheck());
  handle('api:toolCatalog', async () => toolsApi.catalog());
  handle('api:recentCalls', async () => mcpRecent.recent());

  handle('api:clientConfig', async p => {
    const st = server.status();
    const url = st.url || `http://127.0.0.1:${st.port}/mcp`;
    const client = String((p && p.client) || 'workbuddy');
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 透传当前账户 name 给配置生成器：
     * 生成的客户端配置 server 名带用户名后缀，多账户可区分。未登录时 currentAccount() 返回 null，
     * 降级为无后缀（历史行为）。SERVER_NAME 协议名不受影响。 */
    const acc = db.currentAccount && db.currentAccount();
    const cfg = mcpConfig.build(client, {
      url,
      token: tokenSvc.getToken(),
      port: st.port,
      name: acc && acc.name
    });
    return { ...cfg, running: st.running, url, port: st.port };
  });
}

/**
 * 登出 / 切账户时停止 MCP（本地接口）服务。
 *
 * ★ Beta.335：这个导出此前根本不存在 ★
 *   ipc/auth.js 的登出流程里调 `require('./api').stopForLogout()`，但本文件只导出了
 *   registerApi —— 抛 TypeError 被 auth.js 的 catch 静默吞掉，后果是：
 *   A 登出后 MCP 服务继续在跑，A 在 AI 客户端里配的令牌仍能读写 —— 而此时
 *   库已经被 B 打开，读到的是 **B 的文档**。这是最危险的一条串味路径。
 *
 *   停止逻辑走 account-scope 单一来源（与 LAN 共享共用同一套停服顺序）。
 *
 * @returns {Promise<void>}
 */
function stopForLogout() {
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 mcpDebug.disable()：全权已是账户身份属性，
   * 登出时 accountCtx 由 keystore 清除，mcp-debug.isActive() 随之返回 false，无需（也不能）再调开关清理。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 切账户即清接入身份：上一个账户的 MCP 客户端不得显示在下一个账户眼前 */
  mcpPeer.reset();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 切账户即把所有「等人确认的删除」按拒绝收尾：
   * 悬着的确认框属于上一个账户的请求，不能让它跨账户被点成「允许」。 */
  require('../services/confirm-bridge').cancelAll('logout');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 删除此处重复 handoff：
   * owner 交回已收敛到 stopMcpServer()（所有停服路径必经），此处再交一次会多刷 epoch。
   * 登出仍走 stopMcpServer，编辑权由唯一来源统一交回 human。 */
  return accountScope.stopMcpServer();
}

module.exports = { registerApi, stopForLogout };
