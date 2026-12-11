'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除「MCP 全权调试模式」独立开关，能力并入 AI 测试账户：
 * 用户原话「删除 MCP 全权模式（已有 AI 测试账户）…说白就是个正常账户 + mcp 全权 + 可删除账户」。
 *
 * 【概念对齐：能力跟着身份走，不再跟着内存开关走】
 *   旧实现是一枚内存态开关（enable/disable + 随机 debug-id）：开=提权、关=清除。
 *   新模型里 AI 测试账户本身就是「正常账户 + 全权」，登录该账户即具备全权能力，
 *   登出即消失 —— 身份是最自然的凭据边界，无需再维护一份可能漂移的开关状态。
 *
 * 【为什么保留 mcp-debug 这个模块名与 isActive/debugId 接口】
 *   下游 8 处（ai-write 的码校验旁路、tools/tools-write 的作者标记、mcp 的审计主体）
 *   都调用 isActive()/debugId()。把判据收敛在这一处，下游一行不改，
 *   杜绝「删开关却漏改某处判据」的能力断链（见 feature-linkage 规矩）。
 *   模块名沿用是历史兼容（语义已从「调试开关」变为「全权身份判据」），不新增第二份判据。
 */
const db = require('../db');

/** 当前会话是否具备全权能力 = 登录的是 AI 测试账户 */
function isActive() {
  try {
    const acc = db.currentAccount();
    return !!acc && acc.kind === 'ai-test';
  } catch (e) {
    return false;
  }
}

/** 全权身份 id：AI 测试账户本身就是作者/审计主体，直接返回其账户 id */
function debugId() {
  try {
    const acc = db.currentAccount();
    return acc ? acc.id : null;
  } catch (e) {
    return null;
  }
}

function snapshot() {
  const active = isActive();
  return { active, id: active ? debugId() : null };
}

module.exports = { isActive, debugId, snapshot };
