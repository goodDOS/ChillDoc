<template>
  <!-- ★ 没有全屏遮罩（Beta.347 实测后重做）
       ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
       第一版是「全屏透明遮罩 + 浮层」，思路是"点外面收起"。截图实测发现浮层右半截
       被主内容盖住、完全看不见 —— 查明根因不是 z-index 不够，而是：
         html[data-glass='on'] #app { position: relative; z-index: 1 }
       这条（themes.css 的流光背景层）给了 #app 一个**永久**的层叠上下文。
       侧栏在 #app 内部、主内容也从 #app 内部（.main 之后绘制），于是两棵子树
       各自层叠 —— 来自侧栏的 z-index:5000 被 #app 关在门内，赢不了"更晚绘制"的 .main，
       与 5000 这个数完全无关。
       ⇒ 全屏遮罩要修好，就得把 #app 整体抬到流光之上，那又会让流光被遮住，
         等于毁掉毛玻璃的前提。取舍：**浮层用贴身的实心背板，不铺全屏**。
       背板不透光，主内容不会从浮层里穿出来；点背板外任意位置仍可收起
       （用 document 级 mousedown 监听，不依赖遮罩盖满屏）。
       这与「切皮肤要能当场看到页面变化」也更一致：遮罩压暗会让判断失准。 -->
  <!-- ★ Beta.364：v-if 改 v-show + 预合成（首帧模糊同步）
       ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
       用户反馈：模糊跟不上浮层，先见到一块没模糊的半透明面板，blur 过一会儿才「啪」地补上。
       根因是 Chromium 的 backdrop-filter 采样时机，两条同时命中：
         · 元素**首次进入合成层**时，背后内容的模糊副本还没烘焙，首帧按无滤镜画，下一帧才补；
         · 元素被动画改变 transform 时，模糊半径要按新变换重新采样，动画期间降级，
           等动画结束才把结果补上（旧 sk-pop 的 translateY + scale 正好命中）。
       解法：
         · 进/退场只动 opacity，关键帧里没有任何 transform（否则必然重采样）；
         · 打开时先让面板以「透明但已合成」的状态存在一两帧，再淡入 —— 模糊在淡入前就已经就位。
       所以这里用 v-show 而不是 v-if：元素必须在 open 之前就已经在 DOM 里、已经合成过，
       v-if 每次新建一个元素，就永远逃不过"首帧无模糊"。收起时只 opacity:0 /
       visibility:hidden（见样式段），既不接点击也不进无障碍树。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 根节点类去掉 sk-hidden 这一位状态：退场收尾改由 CSS 承担，弹层不再有需要 JS 复位的隐藏标记 -->
  <Transition name="sk">
    <div
      class="skin-mask"
      v-show="open"
      ref="rootRef"
      :class="{ 'sk-pre': preheating, 'sk-open': open }"
      :style="maskStyle"
    >
      <div class="sk-popup" :style="popupStyle" role="dialog" :aria-label="t('shell.skinPopupTitle')">
        <div class="sk-head">
          <b>{{ t('shell.skinPopupTitle') }}</b>
          <button
            class="sk-close"
            type="button"
            :title="t('common.close')"
            :aria-label="t('common.close')"
            @click="$emit('close')"
          >
            <Icon name="x" :size="14" :stroke="2" />
          </button>
        </div>
        <!-- ★ 内容不是「照着设置页再画一遍」，而是直接复用设置页那张卡本身（ThemeSection flat）。
           用户要求「把设置页的这个皮肤页面样式搬进去就行」，因此卡片网格、预览缩略图、
           毛玻璃开关、当前主题角标全部是同一份组件实例，样式零复制、改一处两边同时生效。 -->
        <div class="sk-body">
          <ThemeSection
            flat
            :themes="THEME_META"
            :glass-mode="store.glassMode"
            :color-blind="store.colorBlind"
            @choose="applyTheme"
            @toggle-glass="toggleGlassMode"
            @toggle-colorblind="toggleColorBlind"
          />
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
/**
 * 导航栏「皮肤」浮层（Beta.347）。
 *
 * 【为什么要它】
 *   原来导航栏那个按钮是「循环切主题」：点一次换一套，四套轮一圈。用户要看清
 *   八套皮肤各长什么样、想直接跳到某一套，只能点最多三次盲切，看不出来当前是哪个。
 *   改为：按钮 → 弹出皮肤浮层 → 一眼看全 8 张皮肤卡，点哪套就是哪套。
 *
 * 【弹层为什么不走 Dropdown.vue】
 *   Dropdown 的定位宽度是「以触发器宽度为基准，下限 160」（见其 updatePopupPosition），
 *   而皮肤浮层要放 2 列卡片（约 400px）。硬塞进去就得给 Dropdown 加一个
 *   「宽度由内容撑开」的分支，等于给通用下拉加一个只有一处用的模式；
 *   且它的选项行结构（.dd-option / listbox 语义）与卡片网格完全不同。
 *   故这里复用**定位算法**（utils/positionPopup，与 Dropdown 同一份），
 *   只重画外壳。定位算法仍是单一来源，没有第二份 getBoundingClientRect 计算。
 *
 * 【为什么不复用 .dd-popup 的类名拿玻璃】
 *   玻璃档规则确实按 `.dd-popup` 选择器写在 themes.css —— 沿用类名等于「蹭别人的样式」，
 *   哪天 Dropdown 改名，这里会静默失去玻璃且无人察觉。故登记本组件自己的 `.sk-popup`，
 *   与 `.dd-popup` 并列进同一组（见 themes.css 第三节 + 降级组）。
 *
 * 【遮罩为什么不模糊】
 *   本轮刚把浮层的 backdrop-filter 修对（Chromium Backdrop Root：带 backdrop-filter
 *   的祖先会让后代 backdrop-filter 全部失效，故遮罩外观挪到了 ::before）。
 *   皮肤浮层若也做成全屏模糊遮罩，就等于给浮层套了个 Backdrop Root，
 *   浮层自身的 --glass-blur-thick 立刻失效 —— 刚修好的问题会在新组件上重演。
 *   所以这里遮罩完全不带滤镜，只留透明点击区。
 */
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import ThemeSection from './settings/ThemeSection.vue';
import { store } from '../store';
import { THEME_META } from '../store/modules/theme';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 皮肤浮层引入 toggleColorBlind 并接 ThemeSection 的 toggle-colorblind（浮层与设置页共用同一张卡，两处开关都要能用） */
import { applyTheme, toggleGlassMode, toggleColorBlind } from '../composables/useThemeActions';
import { computeFixedPosition } from '../utils/positionPopup';
import { t } from '../i18n';

const props = defineProps({
  open: { type: Boolean, default: false },
  /* 触发器元素。由 NavToolbar 传入，浮层据此对齐到按钮左缘下方，
     并与侧栏左缘取齐（见 updatePosition 的注释）。 */
  anchor: { type: Object, default: null }
});
const emit = defineEmits(['close']);

/* ★ Beta.356：坐标拆成两份，定位职责上移到「动画根」★
   maskStyle 给根 .skin-mask（position/top/left/width/zIndex）—— 它正是
   <Transition> 施加 transform 的那一层；popupStyle 只留 maxHeight 给 .sk-popup。
   为什么必须这样拆：CSS 规范里，祖先只要带着非 none 的 transform，就会成为
   后代 position:fixed 元素的包含块。旧版把坐标写在 .sk-popup（fixed）上，
   而 transform 在它祖先 .skin-mask 上 → 动画一启停，坐标基准在「视口」与
   「.skin-mask」之间切换，开、关各瞬移一次。把 fixed 上移到动画根后，
   根自身就是 fixed：transform 作用在元素自己身上不会改变它自己的包含块，
   坐标基准始终一致；.sk-popup 变流内，再无 fixed 后代可被切换。 */
const maskStyle = ref({});
const popupStyle = ref({});
const rootRef = ref(null);

/** 浮层与视口边缘的安全距离，与 computeFixedPosition 内部一致 */
const EDGE = 8;

function updatePosition() {
  const el = props.anchor;
  if (!el || !el.getBoundingClientRect) return;
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // 宽度按视口给，不用 offsetWidth 反推：首次 layout 前 offsetWidth 为 0，
  // 会算出一个贴在左上角的坐标再跳回来（Dropdown.vue 有同一条踩坑注释）。
  const w = Math.min(420, vw - EDGE * 2);
  /* 初始高度估计：浮层是"标题栏 + 2 列卡片"的结构，内容高度约 620。
   * 取 620 而不是更小的值，是为了让 computeFixedPosition 判断"下方放不放得下"时
   * 走保守分支（宁可翻上去，也不要在底部被切掉），真实高度由 maxHeight 兜。 */
  const h = 620;
  // ★ 水平对齐：优先让浮层**左缘与侧栏内缘齐平**（即触发器左缘 − 侧栏左 padding），
  //   这样它跟导航项、分区列表同一条竖线，看起来是侧栏的一部分，而不是飘在侧栏外的框。
  //   超出视口右界时退回用通用算法（贴触发器左缘 / 向左收），见下方三元判断。
  const left = Math.max(EDGE, r.left - 10);
  const pos = computeFixedPosition(r, { width: w, height: h, margin: 4 }, { vw, vh });
  const finalLeft = left + w > vw - EDGE ? pos.left : left;
  const topPx = pos.top;
  /* 坐标只写在根上：根是动画层，自身 fixed；transform 不会改它自己的包含块。 */
  maskStyle.value = {
    position: 'fixed',
    top: `${topPx}px`,
    left: `${finalLeft}px`,
    width: `${w}px`,
    // 层级走全局刻度（themes.css），与 .dd-popup 同一档：都在 --z-dropdown。
    // 内联样式里写 var() 是合法的，浏览器会解析 —— 与 Dropdown.vue 的写法一致。
    zIndex: 'var(--z-dropdown)'
  };
  /* 高度用 max-height 兜（内容短时自然收窄）。根已带坐标和确定宽度，
   * .sk-popup 是流内子元素（width:100% 跟随父宽），这里只管高度上限。 */
  popupStyle.value = {
    maxHeight: `${Math.min(vh - topPx - EDGE, Math.max(240, h))}px`
  };
  /* 背板与浮层同盒：背板是 .skin-mask（持坐标），浮层是它的子元素且 width:100%。
   * 故只需要给背板坐标，浮层跟着走 —— 不会出现"背板在 A、浮层在 B"的错位。 */
}

/* 收起判定改为 document 级：浮层不再铺全屏遮罩，没有"遮罩本体"可点。
 * 点在浮层内部（含触发按钮本身，它由 NavToolbar 负责 toggle）以外的任何地方都收。 */
function onDocMouseDown(e) {
  const root = rootRef.value;
  if (root && root.contains(e.target)) return;
  emit('close');
}

function onDocKey(e) {
  if (e.key === 'Escape') emit('close');
}

function bind() {
  document.addEventListener('keydown', onDocKey);
  /* 延迟一帧再挂 mousedown：打开浮层的那次点击仍在冒泡路径上，
   * 立刻挂监听会被自己这一下关掉（Dropdown.vue 用 mousedown 同样踩过）。 */
  setTimeout(() => document.addEventListener('mousedown', onDocMouseDown), 0);
  window.addEventListener('resize', updatePosition);
  window.addEventListener('scroll', updatePosition, true);
}
function unbind() {
  document.removeEventListener('keydown', onDocKey);
  document.removeEventListener('mousedown', onDocMouseDown);
  window.removeEventListener('resize', updatePosition);
  window.removeEventListener('scroll', updatePosition, true);
}

/* ★ Beta.364：预合成 —— 让「首次进合成层」发生在用户点按钮之前 ★
 *
 * 背景：skin-mask 从 v-show 常驻后，元素第一次显示仍要经历一次「进入合成层」；
 * 那一次合成里 backdrop-filter 的模糊副本还没烘焙，首帧会是无滤镜的。
 * 做法：组件挂载时若已开玻璃，先以 skin-pre 类（完全透明、visibility:hidden、
 * 不可交互）把它渲染一帧，逼 Chromium 先把模糊烘焙好，之后任何一次展开都直接命中缓存。
 *
 * 为什么只对开玻璃的用户做：关玻璃时没有 backdrop-filter，预热纯属浪费一层显存。
 * 为什么先 nextTick 再 requestAnimationFrame：nextTick 只保证 DOM 落位、此时才读得到
 * 计算样式（判断到底有没有滤镜）；raf 保证那一帧真的合成过一次。预热帧完全不可见，
 * 撤类只延后 32ms，用户看到的第一次可见画面就已经是有模糊的。
 * 为什么切玻璃开关也要重来一次：从关闭切到开启是新出现的滤镜，同样没有缓存。 */
/* 为什么不再有 hiddenAfterLeave / hideTimer（Beta.434）：
     旧实现靠「收起后 160ms 定时器挂 sk-hidden」收尾，而用户常在 160ms 内再次打开 ——
     sk-hidden 一旦残留，下次收起时 sk-open 与它同时挂着，visibility 立刻 hidden，退场动画一帧都看不见
     （这正是用户报的「皮肤浮窗没有收起动画」）。收起态的 visibility 现由 CSS 填充模式负责。 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 删除 hiddenAfterLeave 与 hideTimer：退场状态不再由计时器维护
const preheating = ref(false);
let preheatTimer = 0;

/* 以浮层实际计算出的 backdrop-filter 为准（比读 data-glass 更准：
 * 降级组 / wire / prefers-reduced-transparency 都会把滤镜关掉，那时预热只是白占一层显存）。 */
function glassOn() {
  const el = rootRef.value;
  if (!el) return typeof document !== 'undefined' && document.documentElement.dataset.glass === 'on';
  const cs = getComputedStyle(el.querySelector('.sk-popup') || el);
  const bf = cs.backdropFilter || cs.webkitBackdropFilter || '';
  return !!bf && bf !== 'none';
}

function preheat() {
  clearTimeout(preheatTimer);
  // 先确认真的会有 backdrop-filter 再预热：读计算样式要等 DOM 落位，故放在 nextTick 里判
  nextTick(() => {
    if (props.open || !glassOn()) return; // 已展开就不必预热（展开路径自己会撤预热类）
    preheating.value = true;
    // 一帧让元素带 skin-pre 完成「首次合成 + 模糊烘焙」，随即撤类（用户看不到这一帧）
    const raf =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : cb => setTimeout(cb, 16);
    raf(() => {
      preheatTimer = setTimeout(() => {
        preheating.value = false;
      }, 32);
    });
  });
}

watch(
  () => store.glassMode,
  () => {
    if (!props.open) preheat();
  }
);

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 开合分支改为无状态位：打开不再复位隐藏标记，收起不再起定时器
watch(
  () => props.open,
  v => {
    // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 打开分支：删掉「复位 hiddenAfterLeave」一步（该状态已不存在）
    if (v) {
      /* 展开时若仍处在预热帧，立刻撤掉 —— 否则 enter 动画会被 skin-pre 的
         visibility:hidden 吃掉，用户点完按钮什么也看不见，等预热结束才忽然出现。 */
      preheating.value = false;
      /* ★ Beta.356：同步定位，不再等到 DOM 渲染后才写坐标 ★
         Vue watch 默认 flush:'pre' —— 回调在组件 DOM 更新之前执行，
         这里算好 top/left 后首帧渲染就带着坐标，不会先落在静态位置再跳。 */
      updatePosition();
      bind();
    } else {
      unbind();
      /* 收起不再用 JS 定时器落 visibility（那是「动画播到一半被掐」的根源）：
         退场全程由 CSS 的 .sk-leave-active 负责 —— opacity + 位移缩放播 130ms，
         关键帧末帧写 visibility:hidden、填充模式 forwards 把它保持到动画结束（见样式段）。
         这条路径不依赖任何时钟，所以「反复快速开合」也不会留下错位的类。 */
      // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 收起分支删掉 160ms 定时器（保留 unbind 的监听清理）
    }
  }
);

onMounted(preheat);
onBeforeUnmount(() => {
  unbind();
  clearTimeout(preheatTimer);
});
</script>

<style scoped>
/* 背板：坐标 / 宽度由 JS 的 maskStyle 写成内联样式（Beta.356 起上移到动画根），
 * 下面这条 position:fixed + z-index 是 JS 未落地时的静态兜底，值与之同源。
 * 本身不铺全屏、不画任何东西、不带滤镜。
 * ★ 为什么不能带 backdrop-filter：带滤镜的祖先会成为 Backdrop Root，
 *   其内部所有后代的 backdrop-filter 一律失效（Chromium 行为，见 base.css 的
 *   .modal-mask::before 注释）。背板一旦有滤镜，浮层自己的厚模糊就白写了。
 * ★ 为什么必须"贴身"而非 inset:0：见模板段注释 —— #app 有永久层叠上下文，
 *   来自侧栏的浮层赢不了更晚绘制的 .main，全屏遮罩解决不了问题。 */
.skin-mask {
  position: fixed;
  z-index: var(--z-dropdown);
  display: flex;
  flex-direction: column;
  /* ★ Beta.364：收起时彻底退出合成层。
     visibility 参与可继承性：隐藏后子元素也不再接收指针 / 不进无障碍树，
     比单纯 opacity:0 干净（否则浮层虽看不见，Tab 仍能走进去）。 */
  visibility: hidden;
  opacity: 0;
}
/* ★ Beta.375：展开态必须翻回可见。
   .skin-mask 基础态是 visibility:hidden + opacity:0（beta364 §3 锁的收起不可交互），
   而 open 时只靠 v-show 解开 display，visibility:hidden 是硬性隐藏、enter 动画 sk-pop
   结束后 opacity 还会落回基础的 0 —— 若无此复合选择器覆盖，浮层永远不可见（点击不显示）。
   用 .skin-mask.sk-open 复合选择器，特异性 (0,3,0) 压过基础 .skin-mask (0,2,0)，
   展开态必胜；且不影响 beta364 §3 已锁的基础 hidden（收起仍不可交互）。 */
.skin-mask.sk-open {
  visibility: visible;
  opacity: 1;
}
/* 预热帧：元素已在 DOM 但完全不可见，只为让 Chromium 先把 backdrop 模糊烘焙一次。
 * 只提升 opacity 合成，不碰 transform —— 写 transform 的 will-change 会重新触发采样，
 * 等于把要解决的问题又请回来。 */
.sk-pre {
  visibility: hidden;
  will-change: opacity;
}
.sk-popup {
  /* ★ Beta.356：不再 position:fixed —— 变流内子元素，坐标全由父 .skin-mask 给。
     祖先 transform 因此不再切换任何 fixed 后代的包含块，开合不再瞬移。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 皮肤五项与 wire 特例上收到 components.css 面板档（与 .plp-popup 同一出处），此处只留布局 */
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 100%;
  /* 底色 / 边框 / 圆角 / 阴影由 components.css 的 `.sk-popup, .plp-popup` 面板档给
     （与浏览记录浮窗逐项同值）；玻璃 / wire 覆盖同理在 themes.css 与面板档里。
     这里不得再写 background / border / border-radius / box-shadow / padding。 */
  overflow: hidden;
}
.sk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  flex: none;
  /* ★ Beta.379：标题栏吸顶 —— 内容区滚很长时，标题与关闭按钮始终在手边。
     玻璃模式下其 backdrop-filter 的「更强一档」由 themes.css 定义
     （须先把 .sk-popup 的滤镜挪到 ::before，否则会被 Backdrop Root 吃掉）。
     非玻璃模式下这里保持普通实底，不引入半透明，避免与主题实色叠加变色。 */
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--surface);
}
.sk-head b {
  font-size: var(--fs-base);
}
.sk-close {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  flex: none;
}
.sk-close:hover {
  background: var(--btn-ghost-hover);
  color: var(--text);
}
.sk-close:focus-visible {
  border-color: var(--accent);
  outline: none;
}
.sk-body {
  padding: 12px;
  overflow-y: auto;
  min-height: 0;
}
/* 浮层里的毛玻璃开关行不再重复上边距：它是浮层第一块内容，贴着标题栏即可 */
.sk-body :deep(.glass-row) {
  margin-bottom: 12px;
}
</style>

<style>
/* 弹入/弹出动画（Beta.353 → Beta.364 纯 opacity → Beta.379 恢复位移缩放）
 * ★ Beta.364 的历史教训：关键帧里不能有 transform ★
 *   当时 .sk-popup 自身带 backdrop-filter，改变换会让 blur 按新变换重新采样，
 *   Chromium 在动画期间降级、播完才补 —— 用户看到「先无模糊、过一会儿忽然补上」。
 *   故那版被迫退化成只做 opacity。
 * ★ Beta.379 为什么可以重新加回位移缩放：
 *   本版已把 .sk-popup 的 backdrop-filter 挪到 ::before 垫层（见 themes.css），
 *   元素自身不再持滤镜 → 变换它不再触发任何模糊重采样 → 位移缩放与模糊可以共存。
 *   模糊仍在进场第一帧就位（.skin-mask 的预合成 + 伪元素不受 transform 重采样影响）。
 *
 * 分层：外层 .skin-mask 负责任务的「显隐」（opacity），内层 .sk-popup 负责
 *   位移 + 缩放（ax-rise-in，关键帧见 src/styles/animations.css），
 *   形成「浮层从锚点下方轻轻浮起」的观感。
 *   backwards 而非 both：both 结束后仍保持合成状态，会干扰浮层自身 backdrop 采样
 *   （Beta.297 / Beta.344 都踩过）。
 * ★ 退场（ax-rise-out）同理：位移 + 缩放让「收起」有方向感，不再原地淡没。 */
.sk-enter-active {
  animation: ax-fade-in 0.18s var(--ax-ease-out) backwards;
}
.sk-enter-active .sk-popup {
  transform-origin: top left;
  animation: ax-rise-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}
/* 退场由 CSS 自己收尾（Beta.434）：填充模式从 both 换 forwards，并在动画末帧写 visibility:hidden ——
   收起后既不可见也接不到点击，不再依赖「Vue 在 160ms 后挂一个类」（那个定时器正是动画被掐掉的根源）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · .sk-leave-active 换自有 sk-fade-out + forwards 自收尾 */
.sk-leave-active {
  /* 自有 keyframes 而非复用 ax-fade-out：退场末帧必须同时写上 visibility:hidden，
     forwards 才会把它保持到「用户看见的最后一帧」。ax-fade-out 收尾只到 opacity 0，
     visibility 不变 —— 光有 forwards 也没人把 hidden 落地。
     ★ 说明文字里不得出现注释终止符：Beta.434 实测，之前那句括注带了终止符，
       整条 .sk-leave-active 规则被吞进注释，退场当场失效（探针里查 CSSOM 才看见规则凭空消失）。 */
  animation: sk-fade-out 0.13s var(--ax-ease-in) forwards;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 新增退场专用关键帧：末帧同时落 visibility:hidden，forwards 才真正完成收尾 */
@keyframes sk-fade-out {
  from {
    opacity: 1;
    visibility: visible;
  }
  to {
    opacity: 0;
    visibility: hidden;
  }
}
.sk-leave-active .sk-popup {
  transform-origin: top left;
  animation: ax-rise-out 0.13s var(--ax-ease-in) forwards;
}
/* 撤掉 leave 类之后的收尾：v-show 已把 display 设为 none；这里再钉一次
   visibility:hidden 作为「非动画时刻」的安全网（例如 prefers-reduced-motion 关掉动画时）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 新增安全网选择器：既非展开也非离场时必须 hidden */
.skin-mask:not(.sk-open):not(.sk-leave-active) {
  visibility: hidden;
}
/* 内层位移 + 微缩放已收进动画模块 ax-rise-in/out：
   位移 6px、缩放 0.97 —— 克制，不与「模糊承担浮起信号」的设计意图打架。 */
@media (prefers-reduced-motion: reduce) {
  .sk-enter-active,
  .sk-leave-active,
  .sk-enter-active .sk-popup,
  .sk-leave-active .sk-popup {
    animation: none;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 动画关掉后必须立刻落 hidden —— 退化路径也不能留一块看不见却可点的面板 */
  .skin-mask.sk-leave-active {
    visibility: hidden;
  }
}
</style>
