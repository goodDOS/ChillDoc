// 破坏性操作的操作码验证弹窗状态机。
// 与 useConfirm 同源设计：视图层由 <OpCodeGate />（在 App.vue 挂载一次）消费 state。
// 用法：
//   import { requireOpCode } from '../composables/useGuard'
//   const ok = await requireOpCode('删除《X》需要输入操作码。')
//   if (!ok) return
//
// 返回的 Promise 在用户「验证通过」时兑现 true，在「取消」或「无法验证」时兑现 false。
//
// 【为什么是操作码而不是密码】
//   密码回答「你是谁」，操作码回答「这一步真的要跑吗」。两者轮换节奏不同：
//   用户可能愿意把码交给同事帮忙清一批文档，却不想交出登录密码。
//   故本模块一律只调 `opcode:*` 通道，绝不回退到 `user:verify`。
//
// 【为什么旧名 requirePassword 还留着】
//   改名旨在让调用点语义正确，但同一时刻改 10 处容易改漏。留别名可让改名分步进行，
//   调用点全部迁完后（grep 应只剩本文件的别名定义）再删。

import { reactive } from 'vue';
import { store, toast } from '../store';
import { t } from '../i18n';
import { errText } from '../feedback';

const state = reactive({
  open: false,
  title: '',
  message: '',
  error: '', // 操作码错误等可重试提示
  busy: false,
  /** null | 'no-opcode' | 'no-login'
   *  no-opcode：账号尚无操作码，弹窗切「设置操作码」双输入流程
   *  no-login ：取不到会话用户，连设置都做不了，只能放弃本次操作 */
  reason: null,
  /** 'set' 表示当前处于「首次设置操作码」流程（成功即视为本次验证通过） */
  mode: 'verify',
  action: '', // 确认按钮与提示语里的动作名（删除 / 恢复）
  hint: '', // 操作码掩码提示（AB••••XY），供「忘了是哪一个码」时对照
  /** 可重置途径（opcode:status 返回）：供 OpCodeGate 的浮层内就地重置
   *  决定「密码 / 安全问答」哪些方式可用，没有途径时给明确指引而非空白面板。 */
  canResetByPwd: false,
  canResetByAnswers: false,
  resolve: null
});

// 会话级「删除验证」缓存：开启开关后，5 分钟内重复删除免重复输入操作码
const SKIP_WINDOW = 5 * 60 * 1000;
let lastVerifiedAt = 0;

/** 删除验证成功后调用，记录本次通过时间（用于「5 分钟内免重复输入」） */
export function markVerified() {
  lastVerifiedAt = Date.now();
}

/** 记录一次会话级免验时间：AI 凭码写入等「已在上游验过」的场景也复用它 */
export function markVerifiedNow() {
  lastVerifiedAt = Date.now();
}

/**
 * 弹出操作码验证框，返回 Promise<boolean>。
 * @param {string} message  警示文案（危险样式）
 * @param {Object} [opts]
 * @param {string} [opts.title]   弹窗标题
 * @param {string} [opts.action]  动作名，用于确认按钮文案（默认「删除」）。
 *                                恢复历史版本等非删除场景传 '恢复'，
 *                                否则按钮会写着「确认删除」却执行恢复 —— 语义错位。
 */
export function requireOpCode(message, opts = {}) {
  return new Promise(resolve => {
    // 开关已开启且 5 分钟内已验证过：直接放行，不再弹窗
    const skipAuth = store.settings && store.settings['security.deleteSkipAuth'];
    if (skipAuth && lastVerifiedAt && Date.now() - lastVerifiedAt < SKIP_WINDOW) {
      toast(t('common.guardPassed'), 'info');
      resolve(true);
      return;
    }
    // 标题/动作名/警示文案都在弹窗打开时求值：与 useConfirm 同一口径，
    // 存续期间切语言（设置页在弹窗下层）不会让弹窗定格在旧语言上。
    state.message = message || t('common.guardNeedPass');
    state.title = opts.title || t('settings.delVerifyTitle');
    state.action = opts.action || t('common.delete');
    state.error = '';
    state.busy = false;
    state.reason = null;
    state.mode = 'verify';
    state.hint = '';
    state.canResetByPwd = false;
    state.canResetByAnswers = false;
    state.open = true;
    // 打开即查一次状态：拿到掩码提示，并事先知道「这个账号还没有操作码」，
    // 免得用户先输一个空码再被弹回「去设置」。
    loadStatus();
    // ★ 不在这里关 state.open ★（Beta.337 对齐 useConfirm 的退场时序范式）
    // 之前 resolve 一进来就 state.open = false，把还在播退场动画的 Modal 瞬间
    // 卸载——表现为「取消/确认关闭弹窗没有过渡动画，直接消失」。
    // 现在 open 的关闭由 OpCodeGate 在退场动画播完（Modal @close）后负责，
    // resolve 只负责兑现 Promise 的值。
    state.resolve = ok => {
      resolve(!!ok);
    };
  });
}

/** 兼容别名：调用点尚未迁移完成时用，行为与 requireOpCode 完全一致 */
export const requirePassword = requireOpCode;

/** 查账号的操作码状态；无码则把弹窗切到「设置」流程 */
async function loadStatus() {
  try {
    const { A } = await import('../api');
    const s = await A.opcodeStatus();
    if (!s || !state.open) return;
    if (!s.has) {
      state.reason = s.canSet === false ? 'no-login' : 'no-opcode';
      state.mode = state.reason === 'no-opcode' ? 'set' : 'verify';
    } else {
      state.hint = s.mask || '';
      state.canResetByPwd = !!s.canResetByPwd;
      state.canResetByAnswers = !!s.canResetByAnswers;
    }
  } catch (e) {
    // 状态查询失败不影响主流程：当作「已有码」，让用户直接输，错了有 errText 兜底
  }
}

/** 供视图组件读取共享状态 */
export function useGuardState() {
  return state;
}

/** 供视图组件在「设置成功后」切回验证成功语义 */
export function guardErrText(e, fallback) {
  return errText(e, fallback);
}
