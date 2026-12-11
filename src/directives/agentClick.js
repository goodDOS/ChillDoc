/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · AI 结构化无障碍：
 * 「可点但非原生」元素的语义补全，唯一实现处。
 *
 * 【为什么是指令，而不是在每个 div 上重复写 role/tabindex/@keydown】
 *   同一样东西写 23 遍必然漏；把 role + 可聚焦 + 键盘等价操作收敛成一个声明，
 *   模板里只写 v-agent-click 与 aria-label，判据模块也只认这一处。
 *
 * 【为什么不用运行时扫描全站自动补】
 *   那是补丁式（看不见、不可审、难追责）。这里是开发者显式声明「此元素可点」，
 *   运行时只负责兑现 WAI-ARIA 的角色与键盘契约 —— 声明在源码，实现只一份。
 *
 * 参考：WAI-ARIA 1.2（role 是类型 / accessible name 是名字 / state 是动态属性）；
 *       web.dev《Build agent-friendly websites》：做不到语义 HTML 时给 role + tabindex。
 */

function apply(el, tag) {
  if (!el.hasAttribute('role')) {
    /* 无 href 的 a 在树里不是 link；其余一律按按钮。已有 role（option/tab 等）绝不覆盖。 */
    el.setAttribute('role', tag === 'A' && !el.hasAttribute('href') ? 'link' : 'button');
  }
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  if (el.dataset.agentClickBound) return;
  el.dataset.agentClickBound = '1';
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    if (e.repeat) return;
    /* 复用 Vue 已绑定的 @click：不重复传 handler，天然不产生两份业务逻辑。 */
    e.preventDefault();
    el.click();
  });
}

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 指令本体：role/tabindex/键盘等价的唯一实现
export const agentClick = {
  mounted(el) {
    apply(el, el.tagName);
  }
};

export default agentClick;
