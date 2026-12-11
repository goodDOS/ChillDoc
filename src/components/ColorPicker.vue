<template>
  <!-- ★ Beta.328：@mousedown.prevent 是必须的，不是可选优化 ★
   *
   * 【用户报的缺陷】「文字颜色修改保存后实则不生效」。
   *   根因就在这里：工具栏上另外 20 个按钮都写了 @mousedown.prevent，
   *   唯独两个取色器触发器没写。于是 mousedown 走默认行为 ——
   *   浏览器把 DOM 选区折叠到点击处，ProseMirror 收到 selectionchange 后
   *   把 state.selection 也折叠成光标。等弹层里选完颜色回调 setColor(c) 时，
   *   「选中的那几个字」已经不在选区里了，命令只能落到 storedMarks 上
   *   （即"接下来输入的字符会是这个颜色"），**已选文字一点不变**。
   *   用户看到的就是：颜色面板调了、保存了，字还是原来的颜色。
   *
   * 为什么不能靠 chain().focus() 兜住：
   *   focus() 只恢复焦点，不恢复选区 —— 选区在 mousedown 那一刻就已经被改写了，
   *   editor.chain().focus().setColor() 作用的正是被折叠后的空选区。
   *
   * 为什么不影响键盘可达性：
   *   preventDefault 只拦"鼠标按下引起的聚焦"，Tab 键聚焦照旧，
   *   空格/回车触发 click 也照旧（click 不因 mousedown.preventDefault 而失效），
   *   与工具栏其余按钮的行为完全一致。 -->
  <button
    type="button"
    class="cp-trigger"
    ref="rootBtn"
    :title="t(titleKey)"
    :aria-label="t(titleKey)"
    @mousedown.prevent
    @click="toggle"
  >
    <!-- 图标按用途区分（用户给定口径）：
           · 文字颜色 = 左侧粗体 A + 右侧色块（色块是当前文字色）
           · 背景高亮 = 粗体 A **嵌在色块里**：色块填高亮背景色，A 本身用当前文字色
         两者颜色联动：高亮按钮的 A 取 curColor、底色取 curHighlight，
         所以用户能一眼看出「这段字是什么色、底是什么色」，与 Word / WPS 的直觉一致。

         为什么自绘而不复用 AntD 图标：
           FontColorsOutlined 是「A + 下压一条横线」，横线只能表达一种颜色，
           无法同时显示「字的色 + 底的色」；而高亮要的正是这两个色同框。
           自绘一个 svg 反而更简单可控（两个 rect + 一个 text，全部走 CSS 变量）。 -->
    <span v-if="compact" class="cp-icon" :style="iconWrapStyle" aria-hidden="true">
      <template v-if="purpose === 'highlight'">
        <!-- A 嵌在色块正中：色块 = 高亮背景，A = 当前文字色 -->
        <span class="cp-hl-box" :class="{ 'cp-unset': !isSet }" :style="hlBoxStyle">
          <span class="cp-hl-a" :style="{ color: textColorForIcon }">A</span>
        </span>
      </template>
      <template v-else>
        <!-- A + 右侧色块：A 恒为正文色（它是「字」），色块才是当前文字色 -->
        <span class="cp-a">A</span>
        <span class="cp-swatch" :class="{ 'cp-unset': !isSet }" :style="swatchStyle"></span>
      </template>
    </span>
    <span v-else class="cp-ico" :style="{ color: displayColor }">✦</span>
    <Teleport to="body">
      <Transition name="pop-mask">
        <div v-if="open" class="pop-mask" @mousedown.self="open = false"></div>
      </Transition>
      <Transition name="pop">
        <div v-if="open" class="cp-popup pop-sheet" ref="popupRef" :style="posStyle" @mousedown.stop>
          <!-- 饱和度-明度面板：白→色相 的横向渐变叠 黑色纵向渐变 -->
          <div class="cp-sv" ref="svRef" :style="{ background: svBackground }" @mousedown.prevent @pointerdown="onSvDown">
            <span class="cp-thumb" :style="{ left: s * 100 + '%', top: (1 - v) * 100 + '%' }"></span>
          </div>

          <!-- 色相条 -->
          <div class="cp-hue" ref="hueRef" @mousedown.prevent @pointerdown="onHueDown">
            <span class="cp-thumb cp-hue-thumb" :style="{ left: (h / 360) * 100 + '%' }"></span>
          </div>

          <div class="cp-row">
            <button
              v-if="hasEyedropper"
              type="button"
              class="cp-drop"
              :title="t('settings.regionEyedropper')"
              @click="pickScreen"
            >
              <Icon name="dropper" :size="14" />
            </button>
            <span class="cp-preview" :style="{ background: modelValue }"></span>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
            <input
              class="cp-hex mono"
              v-model="hexInput"
              maxlength="7"
              spellcheck="false"
              @change="commitHex"
              @keyup.enter="commitHex"
            aria-label="HEX" />
          </div>

          <!-- 清除：回到「未设置」。此前只能靠手动选白色绕过——
               但深色主题下白色高亮会把字压成一片死白，等于换个方式出错。
               没有可清除的内容时不显示，避免一个点了没反应的按钮。
               不用图标：图标库只有 28 枚、没有"橡皮"这类语义，
               文字按钮在这个尺寸下更直白，也不需要 aria-label 兜底。 -->
          <!-- Beta.404：编辑器已移除「文字颜色/高亮」样式，本组件保留给分区标识色等场景。
               清除按钮改用通用 common.clear，与 DatePicker 的清除按钮同类同文案；
               原先误用编辑器专用的 post.tbClearColor（已随样式收敛删除）。 -->
          <button v-if="isSet" type="button" class="cp-clear" @click="clearColor">
            {{ t('common.clear') }}
          </button>
        </div>
      </Transition>
    </Teleport>
  </button>
</template>

<script setup>
/**
 * 自建取色器（Beta.303）：取代原生 <input type="color">。
 *
 * 为什么自建：原生取色弹窗是 Chromium 绘制的独立窗口，颜色固定系统蓝灰、
 * 完全不吃主题 CSS 变量——与原生日历弹层是同一类「无皮肤」问题（日历已自建）。
 *
 * 结构：饱和度-明度（SV）面板 + 色相（H）条 + HEX 输入 + 屏幕取色（EyeDropper API）。
 * 交互：面板/色相条按住拖动实时 emit；点击外部或 Esc 关闭；滚动时重新定位。
 * 弹层定位、遮罩、进出动画与 DatePicker 同一套做法（Teleport + fixed + JS 计算）。
 */
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import { DEFAULT_ACCENT } from '../store/modules/theme';
import { computeFixedPosition } from '../utils/positionPopup';
import { t } from '../i18n';

const props = defineProps({
  modelValue: { type: String, default: DEFAULT_ACCENT }, // '#rrggbb'
  active: { type: Boolean, default: false }, // 选中态描边（宿主传入）
  titleKey: { type: String, default: 'settings.regionColorCustom' }, // 触发器悬停文案（i18n key，使用时求值）
  compact: { type: Boolean, default: false }, // 紧凑皮肤：供编辑器工具栏等小按钮场景复用
  /**
   * 用途：'text'（文字颜色）| 'highlight'（高亮）。
   * 只影响紧凑皮肤的图标形态 —— 二者共用同一套取色器逻辑，
   * 但必须让用户一眼看出「这个改字色、那个刷底色」。
   */
  purpose: { type: String, default: 'text' },
  /**
   * 当前文字色（仅高亮用途用）。
   *
   * 高亮按钮的图标是「A 嵌在色块里」：色块取 modelValue（高亮底色），
   * A 本身取这个值（当前字色）—— 两个色同框，用户不用来回切就能看清组合效果。
   * 不传时回落到正文色，图标仍然成立。
   */
  textColor: { type: String, default: '' }
});
const emit = defineEmits(['update:modelValue']);

const popupRef = ref(null);
const svRef = ref(null);
const hueRef = ref(null);
const open = ref(false);
const hexInput = ref(props.modelValue);

/* HSV 内部状态（h: 0-360，s/v: 0-1） */
const h = ref(210);
const s = ref(0.8);
const v = ref(0.9);

/* EyeDropper API（Chromium 95+ / Electron 可用），不支持则不显示按钮 */
const hasEyedropper = typeof window !== 'undefined' && 'EyeDropper' in window;

/* ---------- 颜色换算 ---------- */
function hsvToHex(hh, ss, vv) {
  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;
  let r = 0,
    g = 0,
    b = 0;
  if (hh < 60) {
    r = c;
    g = x;
  } else if (hh < 120) {
    r = x;
    g = c;
  } else if (hh < 180) {
    g = c;
    b = x;
  } else if (hh < 240) {
    g = x;
    b = c;
  } else if (hh < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const to = n => {
    const s = Math.round((n + m) * 255).toString(16);
    return s.length < 2 ? '0' + s : s;
  };
  return `#${to(r)}${to(g)}${to(b)}`;
}

function hexToHsv(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  let hh = 0;
  if (d !== 0) {
    if (mx === r) hh = 60 * (((g - b) / d) % 6);
    else if (mx === g) hh = 60 * ((b - r) / d + 2);
    else hh = 60 * ((r - g) / d + 4);
  }
  if (hh < 0) hh += 360;
  return { h: hh, s: mx === 0 ? 0 : d / mx, v: mx };
}

const normHex = x =>
  String(x || '')
    .trim()
    .toLowerCase();

/**
 * 当前是否真的设了颜色（modelValue 为空串表示「跟随默认」，即未设置）。
 * 工具栏场景下，编辑器光标落在没有字色/高亮的文字里就会传空串进来。
 */
const isSet = computed(() => !!normHex(props.modelValue));

/**
 * 触发器上「实时显示」用的颜色。
 *
 * ★ 为什么未设置时也要给一个具体颜色，而不是留空/画灰条：
 *   用户指的是「按钮应当实时显示当前颜色」——光标在正文里移动时，
 *   这两个按钮要像 Word / 石墨那样一直显示「现在这段文字是什么色」。
 *   若未设置就画一条灰边，视觉上等于「颜色未知」，反而不如实反映状态。
 *   所以未设置时回落到该用途的默认渲染色：
 *     · 文字颜色 → 继承正文色 --text
 *     · 高亮     → 透明（没有底色），用棋盘格表示「无」而不是画一块假色
 *   这两个值只影响触发器观感，不写回 modelValue，也不会污染文档内容。
 */
const displayColor = computed(() => {
  if (isSet.value) return normHex(props.modelValue);
  return props.purpose === 'highlight' ? 'transparent' : 'var(--text)';
});

/* ---------- 紧凑皮肤图标（A + 色块 / A 嵌色块）---------- */

/** 高亮按钮里那个 A 的颜色：当前文字色；未设置则用正文色 */
const textColorForIcon = computed(() => {
  const c = props.textColor;
  return c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : 'var(--text)';
});

/** 高亮色块：未设置时走棋盘格（.cp-unset 类），而不是画一块假色 */
const hlBoxStyle = computed(() => (isSet.value ? { background: normHex(props.modelValue) } : {}));

/** 文字颜色按钮右侧的色块 */
const swatchStyle = computed(() => (isSet.value ? { background: normHex(props.modelValue) } : {}));

/** 图标外层不做特殊样式，保留给将来按用途微调（样式集中在 CSS 里） */
const iconWrapStyle = computed(() => ({}));

/**
 * 清除当前颜色（把它设为「未设置」）。
 *
 * 为什么要有这个入口：
 *   清完直接 cancel 会把字变成没有颜色（继承），但用户要的是「回到默认」，
 *   而不是「变成另一个我能确定的值」—— 尤其高亮，去掉底色是高频操作，
 *   此前只能手动去选白色，白色会把深色主题下的字压成一片死白。
 *
 * 用空串而不是 undefined/null：宿主（PostView 的 setColor / setHighlight）
 * 按「空串 = 未设置」处理，与 curColor / curHighlight 的回显口径一致。
 */
function clearColor() {
  emit('update:modelValue', '');
  open.value = false;
}

/* 内部状态 → hex */
const internalHex = computed(() => hsvToHex(h.value, s.value, v.value));

/* 外部值变化（如点预设色块）→ 回写内部状态。与内部结果相同则不回写（避免拖动回环） */
watch(
  () => props.modelValue,
  val => {
    if (normHex(val) === normHex(internalHex.value)) return;
    const hsv = hexToHsv(val);
    if (hsv) {
      h.value = hsv.h;
      s.value = hsv.s;
      v.value = hsv.v;
    }
    hexInput.value = val;
  },
  { immediate: true }
);

function emitColor() {
  hexInput.value = internalHex.value;
  emit('update:modelValue', internalHex.value);
}

/* ---------- SV / 色相条拖动（Pointer Events） ---------- */
function bindDrag(e, el, fn) {
  el.setPointerCapture(e.pointerId);
  fn(e);
  const move = ev => fn(ev);
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function ratioFromEvent(e, el, vertical) {
  const r = el.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  return vertical ? y : x;
}

function onSvDown(e) {
  bindDrag(e, svRef.value, ev => {
    s.value = ratioFromEvent(ev, svRef.value, false);
    v.value = 1 - ratioFromEvent(ev, svRef.value, true);
    emitColor();
  });
}
function onHueDown(e) {
  bindDrag(e, hueRef.value, ev => {
    h.value = ratioFromEvent(ev, hueRef.value, false) * 360;
    emitColor();
  });
}

/* ---------- HEX 输入 ---------- */
function commitHex() {
  const hsv = hexToHsv(hexInput.value);
  if (!hsv) {
    hexInput.value = internalHex.value;
    return;
  }
  h.value = hsv.h;
  s.value = hsv.s;
  v.value = hsv.v;
  emit('update:modelValue', internalHex.value);
  hexInput.value = internalHex.value;
}

/* ---------- 屏幕取色（EyeDropper） ---------- */
async function pickScreen() {
  try {
    const res = await new window.EyeDropper().open();
    const hsv = hexToHsv(res.sRGBHex);
    if (hsv) {
      h.value = hsv.h;
      s.value = hsv.s;
      v.value = hsv.v;
      emit('update:modelValue', hsvToHex(hsv.h, hsv.s, hsv.v));
    }
  } catch (e) {
    /* 用户按 Esc 取消，静默 */
  }
}

/* ---------- 开/关 + 定位（与 DatePicker 同一套） ---------- */
const posStyle = ref({ top: '0px', left: '0px' });
function positionPopup() {
  if (!rootBtn.value || !popupRef.value) return;
  const r = rootBtn.value.getBoundingClientRect();
  const pos = computeFixedPosition(r, { width: 236, height: popupRef.value.offsetHeight || 230, margin: 6 });
  posStyle.value = { top: pos.top + 'px', left: pos.left + 'px' };
}
const rootBtn = ref(null);
function toggle() {
  if (open.value) {
    open.value = false;
    return;
  }
  const hsv = hexToHsv(props.modelValue);
  if (hsv) {
    h.value = hsv.h;
    s.value = hsv.s;
    v.value = hsv.v;
  }
  hexInput.value = props.modelValue;
  open.value = true;
  nextTick(positionPopup);
}
function onScrollOrResize(e) {
  if (!open.value) return;
  if (popupRef.value && e && e.target && popupRef.value.contains(e.target)) return;
  positionPopup();
}
function onDocKey(e) {
  if (open.value && e.key === 'Escape') open.value = false;
}
onMounted(() => {
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize);
  document.addEventListener('keydown', onDocKey);
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScrollOrResize, true);
  window.removeEventListener('resize', onScrollOrResize);
  document.removeEventListener('keydown', onDocKey);
});

/* SV 面板背景：底色随色相变 */
const svBackground = computed(
  () => `linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, ${hsvToHex(h.value, 1, 1)})`
);
</script>

<style scoped>
.cp-trigger {
  position: relative;
  width: 100%;
  height: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}

/* ★ 紧凑皮肤图标：A + 色块 / A 嵌色块（用户指定口径）
 *
 * 两种用途的形状必须一眼可分，且都要能同时表达"两个颜色"：
 *   · 文字颜色：左侧 A（恒为正文色，它表示"字"）+ 右侧色块（当前文字色）
 *   · 背景高亮：A 嵌在色块正中，色块 = 高亮底色，A = 当前文字色
 * 这样用户切到高亮按钮时，能直接看到"字色 + 底色"的组合，不必来回切两个按钮。
 *
 * 全部用 em 而不是 px：图标要在 .tb-btn（28~32px）与设置页大号场景下都成立，
 * 跟着触发器的 font-size 缩放，不用为两处各写一套。
 */
.cp-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  line-height: 1;
  color: currentColor;
}

/* 单独那个 A：字重 700 让它像个"字体"按钮；字号略小于按钮，与色块等高 */
.cp-a,
.cp-hl-a {
  font-size: 13px;
  font-weight: var(--fw-bold);
  line-height: 1;
  font-family: var(--font-ui);
}

/* 文字颜色按钮右侧的色块：实心小方块，颜色 = 当前文字色。
 * 与左侧 A 等高（13px），底边留 1px 让它看起来"压在基线上"。 */
.cp-swatch {
  display: block;
  width: 7px;
  height: 13px;
  border-radius: 1.5px;
  flex: none;
}

/* 高亮按钮：A 嵌在色块里。色块略大于 A，四周留 1px 内边距，
 * 让人看到的是"字被底色包住"而不是"字上面盖了个方块"。 */
.cp-hl-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 15px;
  border-radius: 2px;
  flex: none;
  /* 深浅底色都可能出现：给一圈极淡描边，浅黄底在浅色主题下才不会"没有边界" */
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
}

.cp-hl-a {
  /* 嵌在色块里的 A 不跟着按钮变色：它的颜色由 textColor 单独给出 */
  font-size: 11px;
}

/* 未设置（无高亮 / 无自定义字色）：画棋盘格表示"没有"，而不是一块假色。
   文字颜色的右侧色块与高亮的色块框共用这一个类，两处表现保持一致。 */
.cp-unset {
  background-color: transparent !important;
  background-image:
    linear-gradient(45deg, var(--border-strong) 25%, transparent 25%),
    linear-gradient(-45deg, var(--border-strong) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--border-strong) 75%),
    linear-gradient(-45deg, transparent 75%, var(--border-strong) 75%);
  background-size: 4px 4px;
  background-position:
    0 0,
    0 2px,
    2px -2px,
    -2px 0;
  box-shadow: inset 0 0 0 1px var(--border);
}

.cp-ico {
  font-size: 20px;
  line-height: 1;
}
/* 紧凑皮肤（编辑器工具栏）：与 .tb-btn 同尺寸语境，不抢焦点 */
.cp-ico-compact {
  font-size: 13px;
}
.cp-trigger.on {
  border-color: var(--text);
}

/* 取色弹层里的「清除」按钮：整行宽度、低对比，不与"确定"类动作抢视觉 */
.cp-clear {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  margin-top: 6px;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 清除按钮圆角 6px 归一到 --radius-xs */
  padding: 5px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}
.cp-clear:hover {
  background: var(--surface-3);
  color: var(--text);
  border-color: var(--border-strong);
}

/* 透明遮罩与弹出/收回动画已上收 components.css（.pop-mask / .pop-* + keyframes pop-in/pop-out），
 * 与 DatePicker 共用同一套，此处不再重复定义。 */

/* 弹层：主题变量驱动，与 DatePicker 同款定位/动画 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 皮肤（底 / 字色 / 描边 / 圆角 / 阴影 / 不可选中 / 变换原点）与 wire 方角上收 components.css 的 .pop-sheet，本组件只留定位与尺寸 */
.cp-popup {
  position: fixed;
  z-index: var(--z-dropdown);
  width: 236px;
  padding: 10px;
  box-sizing: border-box;
}

.cp-sv {
  position: relative;
  height: 150px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  cursor: crosshair;
  touch-action: none;
}
.cp-thumb {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: transparent;
  border: 2px solid #fff;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.55),
    inset 0 0 0 1px rgba(0, 0, 0, 0.35);
  transform: translate(-50%, -50%);
  pointer-events: none;
  box-sizing: border-box;
}
.cp-hue {
  position: relative;
  height: 12px;
  margin-top: 10px;
  border-radius: 999px;
  background: linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%);
  cursor: pointer;
  touch-action: none;
}
.cp-hue-thumb {
  top: 50%;
  width: 14px;
  height: 14px;
}

.cp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.cp-drop {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: none;
  background: var(--surface-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  color: var(--text-2);
  cursor: pointer;
  transition:
    color 0.12s ease,
    border-color 0.12s ease,
    background 0.12s ease;
}
.cp-drop:hover {
  color: var(--text);
  border-color: var(--accent);
  background: var(--accent-weak);
}
.cp-preview {
  width: 26px;
  height: 26px;
  flex: none;
  border-radius: var(--radius-dot);
  border: 1px solid var(--border-strong);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · hex 输入框高度走 --ctrl-h、底色收敛到 var(--surface) 与搜索框同源 */
.cp-hex {
  flex: 1;
  min-width: 0;
  height: var(--ctrl-h);
  padding: 0 8px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: var(--fs-sm);
  text-transform: uppercase;
}
.cp-hex:focus {
  border-color: var(--accent);
  outline: none;
}
</style>
