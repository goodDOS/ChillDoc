/**
 * Beta.365 契约：输入法合成期不检索 + 搜索按钮有加载态
 *
 * 【为什么要有这一场】
 *   ① 用户反馈过「打字打到一半就跳出半截拼音的结果」。Vue 的 `v-model` 本身带合成期防护
 *      （compositionstart 期间 input 事件被忽略，compositionend 才赋值），
 *      但 SearchFilters 的关键字框是手写的 `:value` + `@input`，绕过了这层防护 ——
 *      拼音还没上屏，watch 就已经 schedule 了一次查询。
 *      其余五个页面的搜索框都是 `v-model`，只有这一处是手写绑定 —— 正是要锁的点。
 *   ② 方案 §4.1 要求主按钮有 loading 态（`aria-busy` + refresh 图标旋转）。
 *      搜索是异步的，按钮却始终可点、没有任何「正在查」的反馈，用户会重复点。
 *
 * 【这一场锁什么】
 *   · 关键字框必须回到 v-model（或显式 composition 守卫），不得再手写 @input 赋值；
 *   · 其余五个页面的搜索框保持 v-model（依据锁，防止以后又被改成手写）；
 *   · SearchFilters 声明 busy prop，按钮带 :disabled + aria-busy，且 busy 时显示旋转图标；
 *   · 旋转动效走全局唯一 .spin-icon，不得在本组件再写一份 @keyframes；
 *   · NavToolbar 的旧本地旋转实现收敛到同一个全局类（不留第二份）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const seg = (s, tag) => {
  if (tag === 'script') {
    const setup = /<script\s+setup[^>]*>([\s\S]*?)<\/script>/.exec(s);
    if (setup) return setup[1];
  }
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(s);
  return m ? m[1] : '';
};

section('1. 输入法合成期不触发检索');

{
  const sf = read('src/components/SearchFilters.vue');
  const tpl = seg(sf, 'template');
  const script = seg(sf, 'script');

  ok(/v-model="q"/.test(tpl), '★ 关键字框走 v-model（Vue 内置合成期防护：compositionend 前不赋值）');
  ok(
    !/:value="q"/.test(tpl) && !/@input="onInput"/.test(tpl),
    '★ 反向锁：不再手写 :value + @input（手写绑定绕过了 v-model 的合成期守卫）'
  );
  ok(!/function\s+onInput/.test(script), '★ 反向锁：手写的 onInput 已删（不留孤儿函数）');
  ok(
    /v-model="fieldValue"/.test(tpl),
    '（依据）字段值输入框仍是 v-model，同样受合成期防护'
  );

  // 其余五个接自动搜索的页面：搜索框必须仍走 v-model
  const pages = [
    ['src/components/settings/AuditSection.vue', 'v-model="auditQ"'],
    ['src/components/settings/ImageInventory.vue', 'v-model="q"'],
    ['src/pages/LanShare.vue', 'v-model="q"'],
    ['src/pages/RegionView.vue', 'v-model="filter.q"']
  ];
  for (const [file, binding] of pages) {
    ok(read(file).includes(binding), `★ ${path.basename(file)} 搜索框仍走 ${binding}（依据锁）`);
  }
}

section('2. 搜索按钮的加载态');

{
  const sf = read('src/components/SearchFilters.vue');
  const tpl = seg(sf, 'template');
  const script = seg(sf, 'script');
  const style = seg(sf, 'style');

  ok(/busy:\s*\{\s*type:\s*Boolean/.test(script), '★ SearchFilters 声明 busy prop（默认 false）');
  ok(/:disabled="busy"/.test(tpl), '★ busy 时按钮禁用（重复点击不再叠加查询）');
  ok(/aria-busy/.test(tpl), '★ 按钮带 aria-busy（读屏能知道正在检索）');
  ok(/spin-icon/.test(tpl), '★ busy 时显示旋转图标（复用全局 .spin-icon）');
  ok(!/@keyframes/.test(style), '★ 反向锁：本组件不新写 @keyframes（旋转动效全局唯一）');

  const sp = read('src/pages/SearchPage.vue');
  const spTpl = seg(sp, 'template');
  const spScript = seg(sp, 'script');
  ok(
    /const searching = ref\(false\)/.test(spScript),
    '★ SearchPage 持有 searching 状态（查询生命周期在本页）'
  );
  ok(/:busy="searching"/.test(spTpl), '★ SearchPage 把 searching 传给筛选器');
  ok(
    /searching\.value = true[\s\S]{0,400}finally[\s\S]{0,120}searching\.value = false/.test(spScript),
    '★ searching 在 try/finally 里收口（失败也要复位，不永久卡在忙碌态）'
  );
}

section('3. 旋转动效全局唯一');

{
  const css = read('src/styles/components.css');
  ok(
    /\.spin-icon\s*\{[^}]*animation:\s*ax-spin/.test(css),
    '★ 全局 .spin-icon 唯一来源（Beta.383 起指向动画模块 ax-spin）'
  );
  ok(
    /@keyframes\s+ax-spin/.test(read('src/styles/animations.css')),
    '★ 关键帧 ax-spin 在动画模块定义一次'
  );
  ok(
    /prefers-reduced-motion[\s\S]{0,160}\.spin-icon/.test(css),
    '★ 降低动效时停转（不转但状态仍正确）'
  );

  const nav = read('src/components/NavToolbar.vue');
  ok(/spin-icon/.test(nav), '★ NavToolbar 刷新按钮改用同一个全局类');
  ok(
    !/@keyframes\s+tb-spin/.test(nav),
    '★ 反向锁：NavToolbar 不再保留第二份旋转关键帧'
  );
}

done();
