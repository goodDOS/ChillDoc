// 表单/操作提交封装：自动管理 busy 标志，可选先弹确认框 / 操作码验证，再用 run() 收口异常与成功提示。
// 取代散落的 `if (!confirm(...)) return` + `await run(...)` 组合，统一交互与加载态。
//
// 用法：
//   const { submit, busy } = useSubmit()
//   await submit(() => api.delete({ id }), {
//     confirm: '确认删除？',
//     opCode: true,                            // 删除前输入操作码二次确认
//     opCodeMessage: '删除《X》需要输入操作码。',
//     ok: '已删除',
//     then: () => refresh()
//   })

import { ref } from 'vue';
import { run } from '../feedback';
import { confirm } from './useConfirm';
import { requireOpCode } from './useGuard';
import { t } from '../i18n';

export function useSubmit() {
  const busy = ref(false);

  /**
   * @param {() => Promise} fn        要执行的异步任务
   * @param {Object} [opts]
   * @param {string} [opts.confirm]      若提供，先弹确认框（danger 样式），取消则中止
   * @param {boolean} [opts.opCode]      若为 true，执行前弹操作码验证框（破坏性操作防护），取消则中止
   * @param {string} [opts.opCodeMessage] 验证框中的警示文案
   * @param {string} [opts.opCodeTitle]   验证框标题（默认「操作码验证」）
   * @param {string} [opts.opCodeAction]  确认按钮里的动作名（默认「删除」；恢复场景传「恢复」）
   * @param {string|Function} [opts.ok]       成功提示文案
   * @param {string} [opts.err]               异常兜底文案
   * @param {(r:any)=>void} [opts.then]       成功回调
   * @param {(e:Error)=>void} [opts.catch]    失败回调
   * @returns {Promise<any|undefined>}
   */
  async function submit(fn, opts = {}) {
    // password* 是 Beta.330 之前的旧参数名，保留解构以免仍在传它们的调用点把
    // 这几个键漏进 run() 的 opts（run 不认识 opCodeMessage 之类，但会当作未知键透传）。
    const {
      confirm: msg,
      opCode,
      opCodeMessage,
      opCodeTitle,
      opCodeAction,
      password,
      passwordMessage,
      passwordTitle,
      passwordAction,
      ...runOpts
    } = opts;
    if (msg) {
      const ok = await confirm(msg, { danger: true });
      if (!ok) return;
    }
    if (opCode || password) {
      const ok = await requireOpCode(opCodeMessage || passwordMessage || t('common.guardNeedPass'), {
        title: opCodeTitle || passwordTitle,
        action: opCodeAction || passwordAction
      });
      if (!ok) return;
    }
    return run(fn, { busy, ...runOpts });
  }

  return { busy, submit };
}
