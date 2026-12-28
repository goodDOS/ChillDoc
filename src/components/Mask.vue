<template>
  <!--
    遮罩层（Beta.286）：变暗 + 背景模糊 + 入场/退场动画。弹窗与抽屉共用同一套。

    ★ Beta.350：带虚焦的浮层改为「双击空白处才关闭」，单击仍不关闭 ★
      Beta.348 曾完全禁掉点空白关闭；本轮按用户要求只放开**双击**：
      遮罩本体挂 @dblclick.self（.self 保证只有点在遮罩本身、而非弹窗/抽屉/
      图片等内容才触发），单击一次不会误关。
      关闭仍保留明确入口：右上 ×（经 slot 透传的 requestClose）与各弹窗自己的 Esc；
      requestClose 先播退场动画、播完才 emit close 的时序不变。
      三类虚焦遮罩（modal-mask 通用弹窗 / iv-mask 看图器 / sp-mask 共享抽屉）
      全部复用本组件，故一处即全覆盖；看图器的 .iv-wrap 铺满整个遮罩，
      遮罩本体点不到，故 .iv-stage 另挂一处双击 .self 绑定（ImageLightbox.vue）。
      透明遮罩 .pop-mask 与 6 个 A 档毛玻璃浮层**不属于**虚焦遮罩，仍在各自组件里
      保留点外部关闭，不要在这里做一刀切。

    ★ 两个 class 的分工 ★
      `.mask`      —— 仅做"铺满视口 + 脱离文档流"，与主题无关；
      `maskClass`  —— 决定暗度、模糊半径、层级、动画：'modal-mask' 或 'sp-mask'，
                      这两套具体样式在 base.css，因为它们要跟主题覆盖规则放在一起。

    ★ Beta.429：整个遮罩 Teleport 到 body ★
      用户报「导出文档包的弹窗位置有问题」（弹窗跑到窗口左上、标题被顶边切掉）。
      根因不是定位数值，而是 **fixed 的包含块被祖先改写**：
      CSS Filter Effects 规定 `filter` / `backdrop-filter` 不为 none 的元素
      会成为其后代 fixed 元素的包含块。本项目的毛玻璃模式恰好给
      `.page-head.sticky-head`（吸顶页头）与 `.card` 都挂了 backdrop-filter，
      于是一个从页头里打开的弹窗，`.mask { position: fixed; inset: 0 }`
      量的不是视口，而是那条 43px 高的页头 —— 遮罩只有一条横带，
      弹窗在带子里居中装不下，就溢出到视口上方，呈现"贴左上 + 顶部被切"。
      修法只有一条是结构性的：浮层不留在任何可能带滤镜的祖先里。
      Mask 是全部五类浮层（通用弹窗 / 看图器 / 共享抽屉 / 自定义导航弹窗 /
      首页日程全列表）的唯一遮罩来源，在这里 Teleport 一次即全覆盖；
      日后再有页头、卡片里开弹窗，也不会重新踩坑。
  -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 遮罩整体 Teleport 到 body，fixed 的包含块不再由祖先决定（一处修好五类浮层） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 支持常驻挂载 + 关闭前拦截：
       *   visible=false 只隐藏（v-show）不卸载插槽 → 工具浮层收起后表单状态/面板实例仍在；
       *   beforeClose 返回 false 可拦下关闭（未保存改动确认），双击遮罩与点 × 走同一条拦截路径。 -->
  <Teleport to="body">
    <div
      ref="rootEl"
      v-show="visible"
      class="mask"
      :class="[maskClass, { 'is-leaving': leaving }]"
      @animationend="onAnimEnd"
      @dblclick.self="requestClose"
    >
      <!-- slot 把 requestClose 透给内容：右上 × 与需要主动关窗的主操作按钮走同一条退场路径 -->
      <slot :requestClose="requestClose" />
    </div>
  </Teleport>
</template>

<script setup>
/**
 * 遮罩层组件。
 *
 * 【为什么要单独做成组件，而不是各弹窗自己写一层 div】
 *   Beta.286 给遮罩加了模糊和淡入淡出。入场好办（把 animation 挂在元素上即可），
 *   退场却不行 —— Chromium 移除节点的瞬间动画立即中断。常规解法是 <Transition> 包裹，
 *   但本项目 15 处弹窗各自 `v-if` 独立组件，逐个改成 Transition 等于写 15 份重复钩子，
 *   以后新增弹窗还极容易漏。所以把退场时序收敛到这一处：
 *
 *     1. 任何"明确关闭意图"（点右上 × / 需关窗的主操作按钮 / 双击遮罩空白）→ 调 requestClose()
 *        （Beta.350 起单击空白不关闭、双击才关，见模板注释）
 *     2. requestClose() 先挂 `.is-leaving` 播退场动画
 *     3. 动画播完（animationend）或超时兜底后才 emit('close')
 *     4. 父组件的 v-if 这时才移除整块 —— 动画已经完整播完
 *
 * 【时长只有一个真相】
 *   JS 不写死 140ms，而是读 getComputedStyle 的 animation-duration，
 *   改动画时长只需改 base.css 一处。读不到（jsdom / 极端环境）退回 180ms 兜底：
 *   宁可多等一帧，也不能提前把元素删掉导致动画被切。
 *
 * 【重复点击必须幂等】
 *   退场那 140ms 里用户完全可能再点一次"确定"。若不拦，
 *   emit('close') 会执行两次，父组件若带副作用（记脏、清草稿）就执行两遍。
 */
import { ref, onMounted } from 'vue';

const props = defineProps({
  /** 'modal-mask'（弹窗）| 'sp-mask'（侧滑抽屉）。对应 base.css 里的两套遮罩样式 */
  maskClass: { type: String, default: 'modal-mask' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · visible：false 时仅 display:none 隐藏（插槽常驻不卸载） */
  visible: { type: Boolean, default: true },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · beforeClose：可选异步守卫，返回 false 阻止关闭（默认不拦截） */
  beforeClose: { type: Function, default: null }
});
const emit = defineEmits(['close']);

const rootEl = ref(null);
const leaving = ref(false);
// 用普通变量而非 ref：它只用于幂等判定，不需要触发视图更新
let finished = false;
let timer = null;

const FALLBACK_MS = 180; // 读不到 CSS 时的退场时长
const MAX_WAIT_MS = 260; // 最长等待：任何情况下不超过它，避免动画事件丢失导致"关不掉"

/** 从 CSS 读退场时长（ms）。animation-duration 可能形如 "0.14s" 或 "140ms" */
function leaveMs() {
  try {
    const raw = rootEl.value ? getComputedStyle(rootEl.value).animationDuration : '';
    const first = String(raw).split(',')[0].trim();
    const n = parseFloat(first);
    if (!isFinite(n) || n <= 0) return FALLBACK_MS;
    return /ms$/.test(first) ? n : n * 1000;
  } catch (e) {
    return FALLBACK_MS;
  }
}

function finish() {
  if (finished) return;
  finished = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  emit('close');
}

/** 请求关闭。重复调用直接忽略（见文件头「重复点击必须幂等」） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 关闭前先 await beforeClose 守卫（未保存确认等），被拒则不播退场动画 */
async function requestClose() {
  if (finished || leaving.value) return;
  if (typeof props.beforeClose === 'function') {
    let allow;
    try { allow = await props.beforeClose(); } catch (e) { allow = false; }
    if (allow === false) return;
  }
  if (finished || leaving.value) return;
  leaving.value = true;
  // 先挂 class 让动画起跑，再按实际时长排兜底定时器
  const ms = Math.min(leaveMs() + 40, MAX_WAIT_MS);
  timer = setTimeout(finish, ms);
}

/** 只认遮罩自己播完的动画；弹窗内部元素的动画（如过渡）冒泡上来不算 */
function onAnimEnd(e) {
  if (e.target !== e.currentTarget) return;
  if (leaving.value) finish();
}

// 首帧把 backdrop-filter 的变量先算一遍，避免出现"先不模糊、下一帧突然模糊"的跳变
onMounted(() => {
  if (rootEl.value) void rootEl.value.offsetHeight;
});

defineExpose({ requestClose });
</script>

<style scoped>
/* 只管"铺满视口、脱离文档流 + 标题栏 drag 豁免"。暗度 / 模糊 / 层级 / 动画
 * 都在 base.css —— 那里才有主题覆盖（各主题的遮罩颜色各不相同），放 scoped
 * 里会被拆散。
 * ★ Beta.350：.titlebar-skin 是 44px 的 -webkit-app-region: drag 区，共享抽屉
 *   height:100% 贴视口顶、左上 × 正落在这条 drag 带里，Electron 会吞掉点击
 *   （用户报「我的共享抽屉关闭按钮无法点击」）。三类虚焦遮罩全复用本组件，
 *   故在共用 .mask 基类一处挂 no-drag 即全覆盖，不在各弹窗里散着写。 */
.mask {
  position: fixed;
  inset: 0;
  -webkit-app-region: no-drag;
}
</style>
