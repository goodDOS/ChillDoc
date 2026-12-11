'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新建「唯一编辑通道」：进程级写入所有权 + fencing epoch
 *
 * 【联网对齐「唯一编辑通道 / Single Writer Principle」】
 *   Martin Thompson/Fowler 定义：任一可变状态只有一个 owner 执行写入，其他人只能请求、
 *   不能直接写。所有权交接必须用 fencing token（递增 epoch）拒绝旧 owner 的迟到写入，
 *   否则「暂停的旧 owner 醒来又写」会破坏互斥（ Kleppmann 的 fencing token 论述）。
 *   Cognition 2026 多智能体结论：多 agent 只在「写入单线程」时才可靠，其余 agent 只贡献智能。
 *   来源：tacnode.io/glossary/single-writer-principle、ones.com.cn 文档冲突预防。
 *
 * 【为什么在 db.savePost 这一唯一写入口加闸门，而不是在 MCP / UI 各自加 if】
 *   人和 MCP 的写入最终都汇聚到 db.posts.savePost。把互斥判定放在这个唯一入口，
 *   新增任何写入方（未来的工具）都自动受约束；放调用方则漏一个就开一个并发口子。
 *
 * 【模型】
 *   owner: 'human' | 'mcp' | null —— 当前唯一允许写入者
 *   epoch: 单调递增整数 —— 每次交接 +1，作为 fencing token
 *   paused: boolean —— MCP 工作浮窗的「暂停」按钮置位；暂停时 MCP 写被拒，人可恢复
 *   human 默认持有；MCP 模式开启 → handoff('mcp') 转移所有权；关闭/终止 → handoff('human')
 *   写入调用必须带 { actor, epoch }；epoch < 当前 epoch 视为陈旧 owner → STALE_OWNER 拒绝。
 */

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 进程级单例状态（不落盘：这是运行时会话态，重启回到 human） */
const state = {
  owner: 'human',
  epoch: 1,
  paused: false,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · exclusive：仅 MCP 模式开启期间为 true，此时严格互斥；
   * 常态（MCP 服务未启用，如测试夹具直接调工具）不互斥——没有并发 MCP 客户端就没有并发写风险。 */
  exclusive: false,
  // 最近一次交接原因（审计 / 浮窗展示用）
  reason: 'boot'
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 票据签发（AI 删除经确认后由系统直写 db） */
const opTicket = require('./op-ticket');

/** 事件订阅：浮窗据此实时显示所有权变化 / 暂停 / 终止（与 logger.onWrite 同款轻量 sink） */
const sinks = new Set();
function onChange(cb) {
  sinks.add(cb);
  return () => sinks.delete(cb);
}
function emit(event) {
  const snap = status();
  for (const s of sinks) {
    try {
      s({ ...snap, event });
    } catch (e) {}
  }
}

function status() {
  return { owner: state.owner, epoch: state.epoch, paused: state.paused, exclusive: state.exclusive, reason: state.reason };
}

/**
 * 交接所有权。返回新的 epoch。
 * 只有目标 owner 与当前不同（或强制重取）时才 +1，避免幂等调用刷高 epoch。
 */
function handoff(to, reason) {
  if (!['human', 'mcp'].includes(to)) throw new Error('INVALID_OWNER');
  if (state.owner === to && !state.paused) {
    state.reason = reason || state.reason;
    emit('keep');
    return state.epoch;
  }
  state.owner = to;
  state.epoch += 1;
  state.paused = false;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · exclusive 随owner切换：仅 mcp 持有期间严格互斥 */
  state.exclusive = to === 'mcp';
  state.reason = reason || 'handoff';
  emit('handoff');
  return state.epoch;
}

/**
 * 暂停 / 恢复。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 去掉「owner 必须是 mcp」的前置判断。
 *   旧实现在 owner!=='mcp' 时直接返回 false（浮窗按钮置灰），可「暂停整条 MCP 接口」与谁持有编辑权无关：
 *   用户即便已把编辑权交回人，只要 MCP 服务还开着，就应该能一键掐住它。
 *   现在 pause 只置位状态，由 api/server.js 的请求入口统一执行拦截。
 */
function pause() {
  if (state.paused) return true;
  state.paused = true;
  state.reason = 'paused';
  emit('pause');
  return true;
}
function resume() {
  if (!state.paused) return true;
  state.paused = false;
  state.reason = 'resumed';
  emit('resume');
  return true;
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 写入闸门 assertCanWrite：exclusive 期间严格互斥 + fencing epoch
 * 写入闸门：assertCanWrite({ actor, epoch })。
 * 无 epoch（旧调用点未升级）视为陈旧 → 拒绝，逼迫所有写入方显式带 token。
 * @returns {{ ok: true } | { ok:false, code:string, message:string }}
 */
function assertCanWrite(writer) {
  const actor = writer && writer.actor;
  const ep = writer && writer.epoch;
  if (actor !== 'human' && actor !== 'mcp' && actor !== 'system') {
    return err('NO_ACTOR', 'Write missing edit-channel actor');
  }
  /* 系统内部链路（导入 / 拷贝 / seed）不参与人机互斥，但仍受 epoch 校验防陈旧；
   * 用当前 epoch 注入，见 db/posts.js 的 systemWriter()。 */
  if (actor === 'system') {
    if (ep !== state.epoch) return err('STALE_OWNER', 'common.errWriteChannelStale');
    return { ok: true };
  }
  /* NO_ACTOR / NO_EPOCH 是内部调用契约违反（调用方漏传 token），保留英文原文供排查：
   * 这类错误不该出现在用户正常操作路径里，翻成界面文案反而掩盖了程序缺陷。 */
  if (!Number.isInteger(ep)) return err('NO_EPOCH', 'Write missing fencing token (epoch)');
  if (ep !== state.epoch) return err('STALE_OWNER', 'common.errWriteChannelStale');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 仅 MCP 模式（exclusive）期间严格互斥；常态放行人/mcp 写入（无并发客户端）
   * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 三类用户可见业务错误（占用/陈旧/暂停）改抛 i18n key，
   * 由渲染层 errText() 用当前语言翻；杜绝日志与界面出现英文硬编码（用户实测：reminders:save 占用时报英文）。 */
  if (state.exclusive) {
    if (state.owner !== actor) return err('NOT_OWNER', 'common.errWriteChannelOwner');
    if (actor === 'mcp' && state.paused) return err('MCP_PAUSED', 'common.errWriteChannelPaused');
  }
  return { ok: true };
}

function err(code, message) {
  return { ok: false, code, message };
}

/** 当前持有者的写入令牌（供 UI / MCP 注入到 savePost） */
function writerToken(actor) {
  return { actor, epoch: state.epoch };
}

/**
 * 现场签一枚操作码票据（服务端自用）。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：AI 删除经人确认后，由系统直写 db，
 *   而 db 层的删除类写函数是 guarded（要求 __opTicket）。这里不复用用户那枚票据 ——
 *   那枚可能根本不存在（用户没在界面上验过码），也可能被人持有到别处。
 *   改为「此刻新签一枚、只用于这一次写入」：作用域最小，且与人的票据互不干扰。
 * @returns {string} 票据字符串（拿不到 uid 时为空）
 */
function mintTicket(uid) {
  return opTicket.issue(uid);
}

module.exports = {
  state,
  status,
  handoff,
  pause,
  resume,
  assertCanWrite,
  writerToken,
  mintTicket,
  onChange
};
