// 全局浮窗状态的单一来源（CloseBook.403）。
//
// 【为什么需要它】重置操作码 / 修改密码 / 安全问答 / 找回密码这四个浮窗，
//   原先都嵌在设置页的 .card 里，Mask 基类是 position:fixed ——祖先一旦成为
//   containing block（transform / filter / isolation），fixed 遮罩就被困在卡片内：
//   截图实证「重置操作码」弹窗的遮罩只盖住半屏、底部被卡片边界截断。
//   ConfirmDialog / OpCodeGate 挂在 App.vue 顶层是已被验证的正例：浮层必须脱离
//   业务页面树，在顶层渲染才能铺满视口、层级正确。
//
// 【单一来源，而不是四个 ref 散在各处】四个浮窗的 open / 参数 / 完成回调统一收在
//   这里，App.vue 顶层读同一份 state 渲染；设置页与验证门只调 openXxx 发起，
//   不再各自持有 <Dialog> 实例。这样「浮窗在哪渲染」只有一个答案。
//
// 【done 回调为什么存函数】各浮窗成功后要做的事不同且属于调用方：
//   · 操作码重置 → 刷新徽标 + toast（OpCodeSection）或 markVerified 放行（OpCodeGate）；
//   · 问答 → 刷新「已设置」徽标（AccountSecuritySection）。
//   组件本身只 emit('done')，由 App.vue 顶层调用这里登记的回调，业务逻辑不搬进浮窗。
//   与 useConfirm 存 resolve 是同一套范式——回调在 open 时按本次意图覆盖。
//
// 用法：
//   import { openOpcodeReset, useGlobalDialogsState } from './composables/useGlobalDialogs'
//   openOpcodeReset({ mode: 'reset', context: 'settings', onDone: onDialogDone })
//   const gd = useGlobalDialogsState()   // App.vue：<OpCodeResetDialog :open="gd.opcode.open" ...>

import { reactive } from 'vue';

const state = reactive({
  /* 重置 / 首次设置操作码。mode: 'reset'（验身份后重设）| 'set'（首次直接设）
   * context: 'settings'（设置页主色按钮）| 'gate'（验证门内危险主按钮） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · opcode 状态加 kind（opcode=人工码 | aicode=AI 专用码），
   * 一套 OpCodeResetDialog 服务两种码；默认 opcode 保持人工码行为不变。 */
  opcode: { open: false, mode: 'reset', context: 'settings', kind: 'opcode', onDone: null },
  password: { open: false, onDone: null },
  qa: { open: false, onDone: null },
  /* 找回密码（RecoverForm），举一反三一并全局化：它与前三者同嵌在账户安全卡片内 */
  recover: { open: false, onDone: null }
});

/** 打开操作码重置/设置浮窗 */
export function openOpcodeReset({ mode = 'reset', context = 'settings', kind = 'opcode', onDone } = {}) {
  state.opcode.mode = mode;
  state.opcode.context = context;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 写入 kind：AI 码设置复用本弹窗时传 kind='aicode' */
  state.opcode.kind = kind === 'aicode' ? 'aicode' : 'opcode';
  state.opcode.onDone = typeof onDone === 'function' ? onDone : null;
  state.opcode.open = true;
}

/** 打开修改密码浮窗 */
export function openPassword({ onDone } = {}) {
  state.password.onDone = typeof onDone === 'function' ? onDone : null;
  state.password.open = true;
}

/** 打开安全问答浮窗 */
export function openQa({ onDone } = {}) {
  state.qa.onDone = typeof onDone === 'function' ? onDone : null;
  state.qa.open = true;
}

/** 打开找回密码浮层（举一反三） */
export function openRecover({ onDone } = {}) {
  state.recover.onDone = typeof onDone === 'function' ? onDone : null;
  state.recover.open = true;
}

/** 供 App.vue 顶层组件读取共享状态 */
export function useGlobalDialogsState() {
  return state;
}

/** 关闭某一路浮窗（供 @close 使用）。key 必须是 state 的四块之一。 */
export function closeGlobalDialog(key) {
  const slot = state[key];
  if (slot) slot.open = false;
}

/** 取出并清空某一路的完成回调（防止下次打开误用上一次的回调）。 */
export function takeDone(key) {
  const slot = state[key];
  if (!slot || typeof slot.onDone !== 'function') return null;
  const fn = slot.onDone;
  slot.onDone = null;
  return fn;
}
