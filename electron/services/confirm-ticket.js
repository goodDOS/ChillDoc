'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建「删除确认」：把 AI 的删除请求转成人在应用内的确认框，
 * 确认后由系统（而非 AI）用**改密后的新操作码**签一张一次性票据，票据只能花在被确认的那一次操作上。
 *
 * 【概念联网对齐：破坏性 MCP 工具的人机协同（HITL）】
 *   参考 ① MCP 规范与 OWASP MCP 安全清单：敏感操作 SHOULD 由 client 向人确认，
 *           且「确认界面不能被模型编造的回答绕过」；
 *   参考 ② Cloudflare Agents / Google Workspace MCP 的 elicitation 实践：
 *           server 在工具处理函数里发起一次「人是否同意」的往返，只有 accept 才执行；
 *           decline / cancel 一律不执行，并在返回文本里明确「不要重试」；
 *   参考 ③ alivemcp / rightshold 的实施要点：**闸门必须在工具处理函数里**（system prompt 是软约束），
 *           确认要绑定「调用参数」而不是模型的转述，批准要短时效、一次性、可审计。
 *   故本模块的口径：
 *     - 闸门位置：delete_* / purge_* 工具内（NEEDS_CODE 集合那几处），不是提示词；
 *     - 确认内容：人在应用内看到「谁（程序/模型）要删什么」，点确认即为同意；
 *     - 凭证：确认不释放 AI 已知的码 —— 现场改密后签发，AI 手里那枚旧码立即失效；
 *     - 绑定：票据绑定 (uid, tool, entity, id)，换一个对象就作废。
 *
 * 【为什么不是「把码交给 AI」】
 *   把码写进 mcp.json 等于把凭据长期放在 AI 的配置里：提示注入、日志、配置同步都会把它带走，
 *   而且 AI 一旦持有它，删除就再也回不到「人点头」这一步。用户真正要的是「AI 能删，但我知道它删了什么」，
 *   不是「AI 永久拥有删库钥匙」。所以这里给的是「一次确认 = 一次删除」，不是长期凭据。
 */
const crypto = require('crypto');

/** 确认有效期：2 分钟。够人看清弹窗点一下，不够让 AI 攒着以后用 */
const TTL = 2 * 60 * 1000;
/** 上限：防异常循环把内存撑大 */
const MAX = 32;

/** token → { uid, tool, entity, id, exp } */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 票表：内存态，不落盘（进程结束即失效） */
const grants = new Map();

function prune() {
  const now = Date.now();
  for (const [k, v] of grants) if (v.exp <= now) grants.delete(k);
}

/** 确认对象归一：同一实体 id 的不同写法（'12' / 12）必须命中同一张票 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 对象归一键：数字/字符串两种 id 命中同一张票 */
function keyOf(entity, id) {
  return `${String(entity || '')}:${String(id == null ? '' : id)}`;
}

/**
 * 签发一张「一次删除许可」。
 * @param {{uid:string, tool:string, entity:string, id:string|number}} p
 * @returns {string} token；缺 uid 返回空串（没有主体就没有授权）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：确认后签发（只在渲染层确认回调里调用） */
function issue(p) {
  const uid = String((p && p.uid) || '');
  if (!uid) return '';
  prune();
  if (grants.size >= MAX) {
    const oldest = grants.keys().next();
    if (!oldest.done) grants.delete(oldest.value);
  }
  const token = crypto.randomBytes(24).toString('hex');
  grants.set(token, {
    uid,
    tool: String((p && p.tool) || ''),
    entity: String((p && p.entity) || ''),
    id: String(p && p.id == null ? '' : p.id),
    exp: Date.now() + TTL
  });
  return token;
}

/**
 * 校验并**消费**（一次性）。
 * 删除是不可逆动作：允许重放的那 2 分钟里，一次确认能删多条 —— 那就不叫「一次确认一次删除」了。
 * @returns {boolean}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：消费型校验（票据一次性） */
function consume(uid, tool, entity, id, token) {
  const t = String(token || '');
  if (!t) return false;
  prune();
  const rec = grants.get(t);
  if (!rec) return false;
  grants.delete(t);
  if (rec.exp <= Date.now()) return false;
  if (rec.uid !== String(uid || '')) return false;
  if (rec.tool !== String(tool || '')) return false;
  return keyOf(rec.entity, rec.id) === keyOf(entity, id);
}

/** 当前有效票据数（测试与排障用，不参与业务） */
function size() {
  prune();
  return grants.size;
}

module.exports = { TTL, issue, consume, size };
