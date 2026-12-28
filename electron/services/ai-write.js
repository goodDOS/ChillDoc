'use strict';
/**
 * AI 凭码写入的闸（Beta.332）。
 *
 * 【为什么单独成模块，而不是写在 api/tools.js 里】
 *   这是本功能**唯一**的安全判定点，需要同时被三处引用：
 *     ① api/tools.js 里的写工具（真正的执行路径）；
 *     ② ipc/api.js 的开关与状态（界面要如实反映"现在到底能不能写"）；
 *     ③ verify 测试（要能独立断言每一条拒绝理由，而不必真起 HTTP）。
 *   三处各写一遍 if 判断，必然有一处漏掉某个条件 —— 而漏掉的那个就是漏洞。
 *
 * 【三道闸，缺一不可】
 *   ① 该账号已设 AI 专用码（ai_code 列非空）—— 没有钥匙，谈不上开锁；
 *   ② 本机开关 api.allowAiCode 为 true —— 用户明确点开过并勾了风险确认；
 *   ③ 请求里带的 code 与该列 hash 匹配 —— 钥匙对。
 *   三者任一不满足 → 拒绝，并把「是哪一条不满足」写进 reason，
 *   因为对用户要说的话完全不同：去设码 / 去开开关 / 码打错了。
 *
 * 【为什么拒绝理由要区分得这么细】
 *   AI 会把错误文案原样转述给用户。若统一回"未授权"，
 *   用户会去翻 mcp.json 找配置问题，实际只要在设置页点一下开关。
 *   这与 api/mcp.js 里 precondition() 写"请在 ChillDoc 内…"是同一个道理。
 */
const db = require('../db');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试模式：开启后 gate 跳过码校验（仅内存态、关闭即清除） */
const mcpDebug = require('./mcp-debug');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵单一判定点（发展方案 2.1）：gate 先问矩阵，再走既有三闸 */
const aiPermission = require('./ai-permission');

/** settings 表里的开关键。默认关闭 —— 未写过即为关 */
const KEY_ALLOW = 'api.allowAiCode';

/**
 * 允许 AI 做的事，逐条列举。
 * ★ 这里是白名单，不是"除了删除都能干" ★
 *   用黑名单（禁 delete/purge/...）会在新增能力时默认放行，
 *   而新增能力的人未必想到"这也会被 AI 用到"。
 *   列白名单则相反：不加进来就不许，忘记更新的后果是"少一个能力"，不是"多一个漏洞"。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · ALLOWED 增列 export_site：它是「写产物」而非「写库」，但同样能写用户目录，按写能力同等凭码；仍不含任何删除/覆盖类工具
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 用户要求 MCP「全量权力」后，白名单扩为全部写工具（含删除/彻底删除/合并/还原版本/
 *   分类体系/便签提醒）。ALLOWED 仍是唯一权威清单，且新增了 ALLOWED_HUMAN_ONLY —— 两档分开，
 *   因为「AI 能删东西」与「AI 能绕过操作码删东西」是两件事，前者的开关是 api.allowAiCode，后者是全权调试。 */
const ALLOWED = Object.freeze([
  /* 文档 */
  'save_post',
  'update_post',
  'delete_post',
  'purge_post',
  'restore_post',
  'restore_version',
  'merge_post',
  /* 分类体系 */
  'save_region',
  'delete_region',
  'save_category',
  'delete_category',
  'save_tag',
  'delete_tag',
  'save_field',
  'delete_field',
  /* 便签 / 提醒 */
  'save_note',
  'delete_note',
  'save_reminder',
  'delete_reminder',
  /* 产物与界面 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 白名单去掉 export_site（旧网站导出 MCP 工具已删） */
  'ui_navigate',
  'ui_open_post',
  'ui_click'
]);

/**
 * ★ 删除类：仅允许凭 AI 码调用，且**任何情况下都不因全权调试而免码** ★
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 用户选择「普通模式下也开放删除，靠操作码」。
 *   既然删除要凭码，那这枚码就是删除的唯一闸门；若全权调试能绕过它，等于用户亲手拆掉了自己设的闸。
 *   「全权调试」的定位是「省掉反复输码的调试摩擦」，不是「删库不留凭据」，
 *   所以删除类在调试模式下仍要码 —— 这类操作的代价不可逆，多输一次码是合理成本。
 */
const NEEDS_CODE = Object.freeze(new Set(['delete_post', 'purge_post', 'delete_region', 'delete_category', 'delete_tag', 'delete_field', 'delete_note', 'delete_reminder']));

/** 本机开关是否打开 */
function isAllowed() {
  try {
    /* getSetting 在库锁着时可能抛（settings 表在加密库里）。
     * 抛 = 读不到 = 当作关闭：安全判定里"读不到"绝不能等于"放行"。 */
    const v = db.getSetting(KEY_ALLOW);
    return v === true || v === 'true' || v === 1 || v === '1';
  } catch {
    return false;
  }
}

/** 写开关（只经 IPC 设置页调用，走 setSettingSafe 以便落审计） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 写开关后立即落盘（persistNow）：总闸只靠 500ms debounce 落盘，退出/强杀/重装会丢 → 重装后开关显示关；安全开关不允许丢 */
function setAllowed(uid, on) {
  db.setSettingSafe(KEY_ALLOW, !!on, uid);
  try {
    db.persistNow();
  } catch (e) {
    /* 落盘失败不阻断开关本身（内存态已生效，下次写入或退出再落） */
  }
  return !!on;
}

/**
 * 当前状态：给设置页展示"到底能不能写"以及哪些条件还没满足。
 * @param {string} uid
 */
function status(uid) {
  const has = uid ? db.hasAiCode(uid) : false;
  const allowed = isAllowed();
  return {
    has,
    mask: uid ? db.currentAiCodeMask() : '',
    allowed,
    /* 「能否写入」是两者的与：设置页据此显示一个真实的总开关状态，
     * 而不是让用户自己脑内做一次 AND 运算 */
    canWrite: has && allowed
  };
}

/**
 * 核心判定：这把钥匙能不能开这扇门。
 * @param {string} uid       当前登录用户（外部接口没有"会话"，由调用方传入）
 * @param {string} tool      工具名，必须在 ALLOWED 里
 * @param {string} code      AI 填的码
 * @returns {{ok:true} | {ok:false, reason:string, msgKey:string}}
 */
function gate(uid, tool, code, meta) {
  const name = String(tool || '');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵判定（单一判定点 ai-permission.decide）：
   *   判定顺序 = 主体/白名单（既有语义：未登录 → no-login，未登记工具 → tool-denied）→ 权限矩阵（默认最严写/删关 → matrix-denied）
   *   → 全权旁路 → 写总开关/码/码校验。矩阵放行后三闸一个不少，矩阵只在其上收窄/放行。
   *   meta 可由调用方传 regionId/fieldCode（不传时按全局默认判：分区级细分在工具层传）。 */
  if (!uid) return deny('no-login', 'settings.aiCodeErrNoLogin');
  if (!ALLOWED.includes(name)) return deny('tool-denied', 'settings.aiCodeErrToolDenied');
  const kind = aiPermission.kindOfTool(name);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵判定：默认最严写/删关 → matrix-denied；放行后走既有三闸 */
  const pm = aiPermission.decide(uid, { tool: name, kind, regionId: meta && meta.regionId != null ? meta.regionId : null, fieldCode: meta && meta.fieldCode });
  if (!pm.allow) return deny('matrix-denied', 'settings.aiCodeErrToolDenied');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试旁路：仅当 mcp 全权调试开关打开且工具在白名单内，跳过码校验（不放宽白名单本身——删除类操作仍不可达）
   * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 旁路排除 NEEDS_CODE（删除类）：
   *   用户选择「普通模式也开放删除、靠操作码」，既然码是删除的唯一闸门，全权调试就不得绕过它。
   *   其余写工具（新建/修改/分类体系/便签/界面操作）在调试模式下免码，省掉调试时的反复输码。 */
  if (mcpDebug.isActive() && ALLOWED.includes(name) && !NEEDS_CODE.has(name)) return { ok: true, fullDebug: true };
  /* 开关先于码：开关是用户的明确意图，先告诉他"你没开"比"你码错了"更有用
   * （后者会让他怀疑自己抄错了码，实际是根本没启用） */
  if (!isAllowed()) return deny('switch-off', 'settings.aiCodeErrOff');
  if (!db.hasAiCode(uid)) return deny('no-code', 'settings.aiCodeErrNoSet');
  const r = db.verifyAiCode(uid, String(code || ''));
  if (!r.ok) return deny('wrong-code', 'settings.aiCodeErrWrong');
  return { ok: true };
}

function deny(reason, msgKey) {
  return { ok: false, reason, msgKey };
}

module.exports = { KEY_ALLOW, ALLOWED, NEEDS_CODE, isAllowed, setAllowed, status, gate };
