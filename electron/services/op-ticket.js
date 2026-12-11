'use strict';
/**
 * 操作码票据：让「后端强制」成为可能的那一层。
 *
 * 【要解决的问题】
 *   在此之前，删除等破坏性操作的安全性完全靠前端自觉：
 *   `useGuard` 弹窗校验通过后，业务 IPC（post:delete 等）根本不知道这次校验
 *   发生过 —— 载荷里没有任何凭据。任何能在渲染层执行 JS 的东西（或直接
 *   invoke 的进程）都能跳过弹窗直接删库。
 *   前端弹窗是「提示」，不是「门」。
 *
 * 【为什么用票据而不是让每个业务通道自带明文码】
 *   ① 明文码一旦进载荷，就会出现在 IPC 日志、错误堆栈、异常上报里 —— 一次删除
 *      能在五处日志留下可用的凭据；
 *   ② 每次删除都让用户重输码，等于把「操作确认」退化成「打字练习」。
 *   票据把「验码」和「执行」解耦：验一次发一张票，后续请求凭票通行。
 *
 * 【为什么存在内存而不落盘】
 *   票据是会话级能力，进程重启后必须失效 —— 落盘的票据等于一枚永不过期的万能钥匙。
 *   而且本机单用户、TTL 只有 2 分钟，内存 Map 足够。
 *
 * 【为什么 check 不消费票据】
 *   一次「确认删除」之后，用户常常紧接着删第二条（勾选多行批量删）。
 *   若一次一票，第二张就要再弹窗 —— 与现有的「5 分钟内免重复输入」开关直接冲突。
 *   代价是 2 分钟的重放窗口；考虑到票据绑定 uid、只在主进程内存、
 *   且攻击者要能用它得先能在渲染层执行 JS（那时他已能做别的），这个折中可接受。
 */
const crypto = require('crypto');

/** 票据有效期：2 分钟。够用户连点两三次删除，又不至于长时间挂着一个通行证 */
const TTL = 2 * 60 * 1000;
/** 上限：防止某个异常循环不断签发把内存撑大 */
const MAX_TICKETS = 64;

/** ticket → { uid, exp } */
const tickets = new Map();

/** 清掉过期项。每次 issue/check 都会顺手调一次，避免额外的定时器 */
function prune() {
  const now = Date.now();
  for (const [k, v] of tickets) {
    if (v.exp <= now) tickets.delete(k);
  }
}

/**
 * 签发一张票据。
 * @param {string} uid 用户 id（票据绑定到人，换账号立即失效）
 * @returns {string} 票据字符串
 */
function issue(uid) {
  const id = String(uid || '');
  if (!id) return '';
  prune();
  /* 超上限时先踢掉最旧的：Map 按插入顺序迭代，第一个就是最旧的 */
  if (tickets.size >= MAX_TICKETS) {
    const oldest = tickets.keys().next();
    if (!oldest.done) tickets.delete(oldest.value);
  }
  const token = crypto.randomBytes(24).toString('hex');
  tickets.set(token, { uid: id, exp: Date.now() + TTL });
  return token;
}

/**
 * 校验票据。
 * @param {string} uid     当前登录用户
 * @param {string} token   票据
 * @returns {boolean}
 */
function check(uid, token) {
  const id = String(uid || '');
  const t = String(token || '');
  if (!id || !t) return false;
  prune();
  const rec = tickets.get(t);
  if (!rec) return false;
  if (rec.exp <= Date.now()) {
    tickets.delete(t);
    return false;
  }
  /* 票据必须属于当前用户：A 的票不能替 B 删东西。
   * 用 timingSafeEqual 是多余的 —— 票据本身是随机的，比较的是 uid 而非秘密。 */
  return rec.uid === id;
}

/** 作废某个用户的全部票据（登出、切换用户时调用） */
function revokeUser(uid) {
  const id = String(uid || '');
  for (const [k, v] of tickets) if (v.uid === id) tickets.delete(k);
}

/**
 * 全部清空（数据库锁定时调用）。
 * 锁定态下不能执行任何破坏性操作，留着票等于留了一个绕过锁的缝隙。
 */
function clear() {
  tickets.clear();
}

/** 当前有效票据数（单测与诊断用） */
function size() {
  prune();
  return tickets.size;
}

module.exports = { issue, check, revokeUser, clear, size, TTL };
