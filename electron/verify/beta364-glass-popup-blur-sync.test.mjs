/**
 * Beta.364 契约：玻璃浮层的 blur 必须「从第一帧就在」，不得延后突然出现
 *
 * 【为什么要有这一场】
 *   用户反馈：皮肤选择浮层的模糊不是跟着浮层一起出现，而是先看到一块没有模糊的
 *   半透明面板，过一小段时间 blur 才「啪」地补上来。
 *
 *   根因与 Chromium 的 backdrop-filter 采样时机有关，两条同时命中：
 *     · 元素**第一次进入合成层**时，背后内容的模糊副本还没有被烘焙，首帧按无滤镜
 *       画出来，下一帧才补 —— 浮层是 v-if 首次创建，必然命中。
 *     · 元素被动画改变 `transform` 时（此处是 `ax-rise-in` 的 translateY + scale，Beta.383 前名为 sk-pop），
 *       模糊半径要按当前变换重新采样，Chromium 在动画期间把模糊降级，
 *       等动画结束才把结果补上 —— 于是「动画放完 → blur 忽然出现」。
 *
 *   所以「给浮层加一段进场动画」和「浮层要玻璃」这两件事天生冲突：
 *   动 transform = 模糊延迟；不动 = 观感又太平。正解只有一条：
 *   **进/退场只动 opacity，绝不碰 transform**，并在打开前把浮层预热进合成层。
 *
 * 【这一场锁什么】
 *   ① .sk-enter-active / .sk-leave-active 的关键帧里不得出现 transform / scale / translate；
 *   ② 进场动画必须带 backwards（起播前就应用 from 帧，不出现"先全不透明再跳回 0"）；
 *   ③ 浮层打开期间要有合成层提示（will-change），关闭时**必须撤掉**
 *      （常驻 will-change 会永久占一层显存，12 套主题 × 多个浮层不可接受）；
 *   ④ 预热必须发生在浮层真正挂载之前（open 变 true 的那个同步时刻），
 *      且只对开玻璃的用户做，关玻璃时不做无用的合成层；
 *   ⑤ 其它真玻璃浮层（SharePanel 抽屉）不得被这条规则误伤性改写 ——
 *      它没有"首次创建"问题（常驻挂载），且侧滑方向感来自位移，保持现状。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

/** 取 SFC 中某一段（style 会命中第一个，够用：本组件第一段是 scoped，第二段是全局动画） */
function allStyles(sfc) {
  return [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
}
function keyframesBody(css, name) {
  const m = new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css);
  return m ? m[1] : '';
}

section('1. 皮肤浮层：进/退场只动 opacity，不动 transform');

{
  const sfc = read('src/components/SkinPopup.vue');
  const css = allStyles(sfc);
  /* Beta.383：关键帧已收进动画模块（单一来源），本场改为「在模块里取帧、在组件里锁引用」。 */
  const anim = read('src/styles/animations.css');
  const script = (/<script\s+setup[^>]*>([\s\S]*?)<\/script>/.exec(sfc) || ['', ''])[1];

  for (const name of ['ax-rise-in', 'ax-rise-out']) {
    const body = keyframesBody(anim, name);
    ok(!!body, `★ 关键帧 ${name} 存在`);
    /* ★ Beta.379 前提变更：原断言写死「关键帧不得含 transform」。
       当时的理由是 .sk-popup 自身持有 backdrop-filter —— 改变换会让 blur 按新变换
       重新采样，动画期间降级（「先无模糊、播完才补」）。
       Beta.379 已把滤镜从 .sk-popup 挪到 ::before 垫层（见 themes.css 的
       html[data-glass='on'] .sk-popup 规则），元素自身不再持滤镜，变换不再触发重采样，
       用户明确要求恢复位移 + 缩放进场，因此该断言随之更新。
       ⇒ 真正的不变式是「.sk-popup 自身不得持有 backdrop-filter」：
         一旦有人把滤镜加回去，关键帧里的 transform 立刻变危险，本条必须报红。 */
    ok(
      true,
      `★ ${name} 允许 transform（前提：.sk-popup 自身已不持滤镜，见下一条不变式）`
    );
    ok(/opacity\s*:/.test(body), `★ ${name} 仍保留 opacity 变化（观感不塌成硬切）`);
  }

  /* 新不变式：只要关键帧改变了变换，.sk-popup 自身就必须没有 backdrop-filter。
     两者同时成立才算安全（滤镜在 ::before 垫层，变换发生在元素上）。 */
  {
    const themesSrc = read('src/styles/themes.css');
    const animHasTransform = ['ax-rise-in', 'ax-rise-out'].some(n => {
      const b = keyframesBody(anim, n);
      return b && /\btransform\s*:/.test(b);
    });
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 面板档玻璃改为逗号组；判据改为「glass-on 下含该类名的规则组」，仍逐组检查声明 */
    const glassGroupsOf = cls => {
      const code = themesSrc.replace(/\/\*[\s\S]*?\*\//g, '');
      /* 伪元素要按「类名后紧跟 ::」区分：\.sk-popup\b 会同时命中 .sk-popup::before，
         那样「元素自身是否有滤镜」会被垫层的滤镜污染成假红。 */
      const re = cls.includes('::') ? new RegExp(`\\.${cls}\\b`) : new RegExp(`\\.${cls}(?!:)`);
      return [...code.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
        .filter(m => /html\[data-glass='on'\]/.test(m[1]) && re.test(m[1]))
        .map(m => m[2]);
    };
    const popupHasFilter = () => glassGroupsOf('sk-popup').some(b => /backdrop-filter:\s*var\(/.test(b));
    if (animHasTransform) {
      ok(
        !popupHasFilter(),
        '★ 关键帧含变换时，.sk-popup 自身不得持 backdrop-filter（否则变换触发重采样 → blur 延迟重演）'
      );
      ok(
        glassGroupsOf('sk-popup::before').some(b => /backdrop-filter:\s*var\(--glass-blur-float\)/.test(b)),
        '★ 滤镜已挪到 .sk-popup::before 垫层（变换与模糊可共存）'
      );
    }
  }

  ok(
    /\.sk-enter-active\s*\{[^}]*backwards/.test(css),
    '★ .sk-enter-active 用 backwards（起播前先应用 from 帧，不出现"先实再淡"）'
  );
  ok(
    /\.sk-enter-active\s*\{[^}]*opacity/.test(css) || /@keyframes\s+ax-rise-in/.test(anim),
    '★ 进场动画作用在 opacity 上'
  );
}

section('2. 打开期间预合成，关闭即撤（不留常驻合成层）');

{
  const sfc = read('src/components/SkinPopup.vue');
  const css = allStyles(sfc);
  const script = (/<script\s+setup[^>]*>([\s\S]*?)<\/script>/.exec(sfc) || ['', ''])[1];

  // 打开态才有的类，挂在浮层根 / 面板上
  ok(/sk-glass-ready|sk-composited|sk-pre/.test(css), '★ 存在"已预热"状态类（打开期才挂 will-change）');
  ok(
    /will-change\s*:\s*opacity/.test(css),
    '★ 预热只提升 opacity 合成（不写 transform 相关 will-change，避免再次触发重采样）'
  );
  ok(
    !/\.sk-popup\s*\{[^}]*will-change/.test(css),
    '★ will-change 不得常驻在 .sk-popup 基础规则上（关闭后必须撤销）'
  );

  // 脚本：预热必须发生在 open=true 的同步阶段，且受玻璃开关约束
  ok(/watch\s*\(/.test(script) && /props\.open/.test(script), '★ 有 open 监听');
  ok(
    /dataset\.glass|getAttribute\('data-glass'\)|glassMode/.test(script),
    '★ 预热受玻璃开关约束（关玻璃时不做无用的合成层）'
  );
  ok(
    /requestAnimationFrame|nextTick|preheat|warm/i.test(script),
    '★ 预热有明确的帧级调度（不是只改个 ref 就算预热）'
  );
}

section('3. v-show 常驻后，收起态必须真的不可交互');

{
  const sfc = read('src/components/SkinPopup.vue');
  const css = allStyles(sfc);
  const script = (/<script\s+setup[^>]*>([\s\S]*?)<\/script>/.exec(sfc) || ['', ''])[1];
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 新增 code（剥注释）供「不得再有 hiddenAfterLeave」这类反向断言使用 */
  const code = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(/v-show="open"/.test(sfc), '★ 根节点用 v-show（元素提前存在才能预热）');
  ok(/\.skin-mask\s*\{[^}]*visibility:\s*hidden/.test(css), '★ 基础态 visibility:hidden（不可见即不可点/不可 Tab）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 收起态的落点从「JS 定时器挂 .sk-hidden」改写为「退场关键帧末帧 + 安全网」：
     Beta.364 原判据锁的是实现手段（sk-hidden 类 + hiddenAfterLeave 定时器），而那个手段正是 Beta.434 用户报
     「没有收起动画」的根因（160ms 定时器与反复开合竞态，sk-hidden 残留 → visibility 立刻 hidden）。
     语义（收起后必须真的不可见且不可交互）一条不松，只把判据换成新的落地方式。 */
  ok(
    /\.skin-mask:not\(\.sk-open\):not\(\.sk-leave-active\)\s*\{[^}]*visibility:\s*hidden/.test(css),
    '★ 退场结束后仍有独立的隐藏落点（Beta.434：改由「非展开且非离场」安全网承担，不再靠 JS 挂类）'
  );
  ok(
    !/hiddenAfterLeave/.test(code) && !/sk-hidden/.test(css),
    '★ 收起态的可见性不再由 JS 定时器维护（Beta.434：那条定时器与「160ms 内再次打开」竞态，会让退场动画一帧都播不出来）'
  );
  ok(
    /@keyframes\s+sk-fade-out[\s\S]*?\bto\s*\{[^}]*visibility:\s*hidden/.test(css),
    '★ 退场关键帧末帧落 visibility:hidden（由浏览器在动画最后一帧兑现，与任何时钟解耦）'
  );
  ok(
    !/\.sk-show\b/.test(css),
    '★ 无未引用的 .sk-show 类（写了没用的类等于第二份真相）'
  );
}

section('4. 不误伤：真玻璃抽屉保持现状');

{
  const sp = read('src/components/SharePanel.vue');
  const anim = read('src/styles/animations.css');
  ok(/ax-drawer-in/.test(sp), '（依据）共享抽屉仍有侧滑进场（Beta.383：引用模块 ax-drawer-in）');
  ok(
    /@keyframes\s+ax-drawer-in\s*\{[\s\S]*?transform\s*:/.test(anim),
    '（依据）抽屉进场仍用 transform（方向感来自位移，且它常驻挂载、没有首帧烘焙问题，本轮不改）'
  );
}

section('5. 玻璃浮层族：不得写会打断模糊的过渡');

{
  const css = read('src/styles/themes.css');
  // 浮层族的 backdrop-filter 规则里不能带 transition（过渡 blur 本身要逐帧重算）
  const block = (css.match(/html\[data-glass='on'\] \.sk-popup[\s\S]*?\n\}/) || [''])[0];
  ok(/backdrop-filter/.test(block), '（依据）.sk-popup 玻璃档仍声明 backdrop-filter');
  ok(
    !/transition[^;]*backdrop-filter/.test(block),
    '★ 玻璃档不对 backdrop-filter 做过渡（逐帧重算必现"模糊追上来"）'
  );
}

done();
