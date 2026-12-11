'use strict';
/**
 * 「按账户起」的服务与旁路文件 —— 统一停止口（Beta.335）。
 *
 * ★ 为什么要这个模块 ★
 *   一账户一库之后，有一批东西是**跟着当前账户走的**，不属于全局：
 *     · 局域网共享的 HTTP 服务 + UDP 信标（services/lan-share.js）
 *     · 局域网共享的副本库 share.db（db/share.js）
 *     · MCP / 本地接口服务（api/server.js）
 *   它们都是「用当前账户的库」在跑。若切账户 / 登出时不停止，
 *   就会出现最典型的串味：
 *     A 登出后 LAN 服务还在跑 → 局域网里仍能翻到 A 的文档（还带着 A 的作者名）；
 *     B 登录后 MCP 服务还在跑 → A 配置的 AI 客户端拿着 A 的令牌直接读 B 的库。
 *
 * ★ 为什么用「惰性 require」★
 *   lan-share.js / api/server.js 都会 require keystore，而 keystore 又要在
 *   切账户时喊它们停下 —— 直接顶层 require 会形成循环依赖。
 *   这里一律在函数体内 require：Node 的模块缓存保证运行期拿到的是完整 exports，
 *   循环不存在，同时把「停服务」这件事收敛成单一来源，调用方不必各写一遍 try/catch。
 */

/**
 * 停止局域网共享（HTTP 服务 + UDP 信标）。
 * 访客/拷贝日志此时已随进程结束而落盘，无需额外处理。
 */
function stopLanShare() {
  try {
    require('./lan-share').stopShare();
  } catch (e) {
    /* 模块未初始化 / 未启用共享：忽略 */
  }
}

/**
 * 关闭局域网共享副本库。
 *
 * ★ 必须在切账户时关闭 ★
 *   share.db 是模块级单例（SqlJs 实例 + 磁盘句柄），里面有上一个账户的文档副本
 *   与作者名。新账户按新路径重开后会读不到它，但内存里的实例仍持有那些数据 ——
 *   一旦有代码路径误用旧实例就会漏出去。显式关闭 + 置 null，让
 *   「当前没有副本库」成为明确状态。
 */
function closeShareDb() {
  try {
    require('../db/share').closeShare();
  } catch (e) {
    /* 忽略 */
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 停服唯一来源交回编辑权：owner 与 running 曾是两套各改各的状态，
 *   切账户/切数据根走这里停服却漏交 owner → 幽灵浮窗（running=false 仍 owner=mcp）。把 handoff(human) 收敛到此，
 *   登出/切账户/切数据根/终止/关开关所有停服路径必经，杜绝「服务停了编辑权还在 mcp」。 */
/** 停止 MCP / 本地接口服务（127.0.0.1:port 的 JSON-RPC 端点）。 */
function stopMcpServer() {
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · handoff 收敛点：任何停服都把唯一编辑权交回人 */
  try {
    require('../services/write-channel').handoff('human', 'server-stopped');
  } catch (e) {
    /* 忽略：write-channel 尚未初始化时无编辑权可交 */
  }
  try {
    require('../api/server').stop();
  } catch (e) {
    /* 忽略 */
  }
}

/**
 * 持久化局域网共享副本库。
 *
 * 必须在停服务前落盘：副本库是独立文件（sql.js 实例），主库 closeDb 不会带走它。
 * 不落盘的话，局域网里读到的还是上一轮同步的旧内容。
 */
function persistShareDb() {
  try {
    require('../db/share').persistShare();
  } catch (e) {
    /* 副本库从未初始化过（没开过共享）：忽略 */
  }
}

/**
 * 停止**全部**按账户起的服务与旁路库。
 *
 * ★ 调用时机（唯一来源，调用方不要再各写一遍 try/catch）★
 *   · 登出（keystore.closeAccount）
 *   · 切换账户前（keystore.openAccount）
 *   · 切换数据根目录前（keystore.reloadDataDir）
 *   · 应用退出（ipc/lanshare.js 的 stopLan）
 *
 * 顺序：先落盘副本库 → 再停对外服务（别让外面的人再读到）→
 *       最后关副本库（释放内存里的旧数据）。
 *
 * @param {string} [why] 停止原因，仅用于日志
 */
function stopAccountScopedServices(why) {
  persistShareDb();
  stopLanShare();
  stopMcpServer();
  closeShareDb();
  try {
    require('./logger').getLog().info(`[账户] 已停止按账户起的服务与副本库${why ? '（' + why + '）' : ''}`);
  } catch (e) {
    /* 日志不可用不影响停止流程 */
  }
}

module.exports = { stopAccountScopedServices, stopLanShare, stopMcpServer, closeShareDb };
