'use strict';
/**
 * 外部接口访问令牌（MCP / 本地 HTTP 接口的鉴权凭据）。
 *
 * 【为什么存 userData 而不进数据库】
 *   ① 令牌是**本机凭据**，不是业务数据：换数据目录、导备份、导文档包都不该带着它跑；
 *   ② 数据库可能是加密库，而"用令牌换一个能读加密库的口子"必须先于解锁成立 ——
 *      若令牌存在库里，锁着的时候根本读不到，接口就无法返回"请先解锁"这个明确的拒绝；
 *   ③ 审计表会被导出（取证脚本、数据包），令牌落在审计/业务表里有外泄面。
 *   故与 lan-tokens.json 同级放在 userData 根：属于"本机运行时状态"。
 *
 * 【为什么用 randomBytes 而不是 uuid / 时间戳】
 *   令牌是唯一一道门。uuid v4 只有 122 位随机且格式可预测，时间戳更不必说。
 *   这里取 32 字节（256 位）的 CSPRNG 输出，hex 后 64 字符。
 *
 * 【为什么比较要用 timingSafeEqual】
 *   普通 === 会在第一个不同字节处提前返回，攻击者可据响应时间逐字节试出令牌。
 *   虽然本接口只监听 127.0.0.1，但同机上的其它进程（含恶意程序）同样能发起请求，
 *   时间侧信道在这里是真实可达的。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 令牌按账户隔离：
 *   旧版存 userData 根（全局），A 账户的令牌能读 B 账户的库。改复用 account-files.js（账户旁路文件单一来源）：
 *   路径随当前账户目录派生、未登录返回 null（readJson/writeJson 容错降级为「无令牌」= verify 拒绝）。
 *   不再自己拼 userData/accounts/<uid>（那会与 account-files 重复实现，违反 no-duplicate-code）。 */
const crypto = require('crypto');
const { readJson, writeJson } = require('./userdata-store');
const { accountFilePath } = require('./account-files');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · tokenFile 按账户派生：复用 accountFilePath，路径随当前账户目录走 */
/** 当前账户目录下的 mcp-token.json；未登录返回 null。 */
function tokenFile() {
  return accountFilePath('mcp-token.json');
}

/** 当前令牌；未生成过返回空串（不隐式生成：用户没开接口就不该存在凭据） */
function getToken() {
  const j = readJson(tokenFile(), {});
  return typeof j.token === 'string' ? j.token : '';
}

/**
 * 生成新令牌（覆盖旧的）。重置即让所有已配置的客户端立即失效 —— 这是唯一的撤销手段。
 * @returns {string} 新令牌（64 位 hex）
 */
function resetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  writeJson(tokenFile(), { token, createdAt: new Date().toISOString() });
  return token;
}

/** 确保有令牌（首次开启接口时调用）；已有则原样返回，不轮换 */
function ensureToken() {
  return getToken() || resetToken();
}

/**
 * 校验请求带来的 Bearer 令牌。
 * @param {string} got 形如 "Bearer abcd…" 的 Authorization 头
 * @returns {boolean}
 */
function verify(got) {
  const want = getToken();
  if (!want) return false; // 没生成过令牌 = 接口未启用，一律拒绝
  const m = String(got || '').match(/^Bearer\s+([0-9a-f]{64})$/i);
  if (!m) return false;
  const a = Buffer.from(m[1].toLowerCase(), 'hex');
  const b = Buffer.from(want, 'hex');
  // 长度不等时 timingSafeEqual 会抛，先挡掉（令牌格式已由正则约束为 64 hex，理论等长）
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { getToken, resetToken, ensureToken, verify, tokenFile };
