import { ref } from 'vue';
import { A } from '../api';

/**
 * 加载某用户的安全问答「问题列表」（用于找回密码 / 改绑设备的问答验证）。
 *
 * ★ 收敛 RecoverForm 与 RebindMacModal 里重复的「hasSecurity → getSecurity → 填问题」
 *   三段式加载：此前两处各写一遍，加载失败/未设置的兜底口径也各自分叉，
 *   改为单一实现，避免未来某处漏改导致两处行为漂移。
 *
 * 返回：
 *   - questions: 问题列表 [{ q }]（仅问题，无答案哈希）——★ 归一化后的统一形态，见下方 load() 说明
 *   - state: 'loading' | 'list' | 'none'（none = 未设置或加载失败）
 *   - load(userId): 重新加载（切换用户时用）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 问答「缺少问题」根因修复：
 *   后端 accounts.js 的 securityQuestions() 返回 .map(x => x.q)，即**字符串数组** ['q1','q2','q3']；
 *   IPC/preload 原样透传。但本 composable 的文档与四个消费端（OpCodeResetDialog / RecoverForm /
 *   RebindMacModal / settings/QaDialog）全部按 [{ q }] 对象数组读取 q.q —— 字符串没有 .q 属性，
 *   渲染成 undefined → 用户截图里「问题文字全空白，只剩答案框」。
 *   修法：在唯一入口把两种形态都归一化成 { q }（字符串项包一层、对象项原样保留），四个消费端零改动自动修好。
 *   这是功能联动点（产出源 API → 四个消费端）的一次性修复，不在四个组件各写一遍兼容判断。 */
/** 把 getSecurity 的返回值统一成 [{ q }]：兼容后端当前的字符串数组与历史/未来可能的对象数组 */
function normalizeQuestions(qs) {
  if (!Array.isArray(qs)) return [];
  return qs.map(x => (typeof x === 'string' ? { q: x } : x && typeof x === 'object' ? { q: String(x.q || '') } : { q: '' }));
}

export function useSecurityQuestions() {
  const questions = ref([]);
  const state = ref('loading'); // loading | list | none

  async function load(userId) {
    if (!userId) {
      state.value = 'none';
      questions.value = [];
      return;
    }
    state.value = 'loading';
    try {
      const has = await A.hasSecurity({ userId });
      if (!has) {
        state.value = 'none';
        questions.value = [];
        return;
      }
      const qs = await A.getSecurity({ userId });
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 归一化后再交给四个消费端（修问题文字空白） */
      questions.value = normalizeQuestions(qs);
      state.value = questions.value.length ? 'list' : 'none';
    } catch (e) {
      state.value = 'none';
      questions.value = [];
    }
  }

  return { questions, state, load };
}
