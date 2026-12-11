import { store } from './state';
import { A } from '../../api';

/**
 * 当前有效主题 key 列表（9 套配色）。
 *
 * ★ Beta.340：移除 glass / glass-dark 两套「玻璃主题」★
 *   用户要求「移除 liquid glass 明暗主题，改为全主题一键切换普通/毛玻璃模式」。
 *   玻璃不再是「一套配色」，而是与配色正交的**材质开关**（data-glass）：
 *   主题决定颜色从哪来，毛玻璃只决定容器有多透、有没有光影、背后糊不糊。
 *   因此这里只剩纯配色主题；旧用户若存了 glass/glass-dark，因不在表内会在
 *   boot 时回退 light（用户明确「不管」旧数据迁移）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：THEME_KEYS 回到 9 套（用户要求删掉幽蓝雨夜主题） */
export const THEME_KEYS = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];

/**
 * 「标准主题」键集合——内置固定配色，其余（cs16 等）视为可被主题按钮
 * 记忆为「自定义」态的配色。此前 theme.js 与 boot.js 各写了一遍 ['light','dark','wire']，
 * 收敛为单一导出，避免两处不同步。
 */
export const STANDARD = ['light', 'dark', 'wire'];

/**
 * 主题显示名 → i18n 字典 key 的映射（单一数据源）。
 * 此前 NavToolbar.vue 内联一份 THEME_LABEL_KEYS，与 SettingsPage 的 THEMES.nameKey
 * 各自维护、易不同步，现统一由本模块派生。
 */
export const THEME_LABEL_KEYS = {
  light: 'themeLight',
  dark: 'themeDark',
  wire: 'themeWire',
  cs16: 'themeCs16',
  halflife: 'themeHalflife',
  dusk: 'themeDusk',
  forest: 'themeForest',
  latte: 'themeLatte',
  aqua: 'themeAqua'
};

/**
 * 主题元数据（名称/描述的 i18n 字典 key）——供设置页主题预览卡派生。
 * 顺序即设置页展示顺序；只放 key 不放译文，切换语言时预览卡随之更新。
 * 此前 SettingsPage.vue 内联一份 THEMES（nameKey/descKey），与 THEME_LABEL_KEYS
 * 各自维护、易不同步，现统一由本模块派生（显式字面量，便于契约静态校验）。
 */
export const THEME_META = [
  { key: 'light', nameKey: 'shell.themeLight', descKey: 'shell.themeDescLight' },
  { key: 'dark', nameKey: 'shell.themeDark', descKey: 'shell.themeDescDark' },
  { key: 'wire', nameKey: 'shell.themeWire', descKey: 'shell.themeDescWire' },
  { key: 'halflife', nameKey: 'shell.themeHalflife', descKey: 'shell.themeDescHalflife' },
  { key: 'cs16', nameKey: 'shell.themeCs16', descKey: 'shell.themeDescCs16' },
  { key: 'dusk', nameKey: 'shell.themeDusk', descKey: 'shell.themeDescDusk' },
  { key: 'forest', nameKey: 'shell.themeForest', descKey: 'shell.themeDescForest' },
  { key: 'latte', nameKey: 'shell.themeLatte', descKey: 'shell.themeDescLatte' },
  { key: 'aqua', nameKey: 'shell.themeAqua', descKey: 'shell.themeDescAqua' }
];

/** 默认强调色（单一数据源）：RegionModal / ColorPicker / ThemeSection 预览引用，禁止另写字面量 */
export const DEFAULT_ACCENT = '#3b6df0';

/** 分区预设标识色盘（单一数据源）：RegionModal 引用 */
export const REGION_COLORS = [
  '#3b6df0',
  '#2da44e',
  '#d29922',
  '#e5484d',
  '#8a63d2',
  '#0f9b8e',
  '#9a86fd',
  '#c2571a',
  '#6b7383'
];

/**
 * 毛玻璃是否真正生效。
 *
 * ★ 线框主题不做毛玻璃版本（用户明确要求）★
 *   wire 只有「黑白线稿」一种形态，透明与模糊会破坏墨线语汇。
 *   判定收敛在这一处：applyTheme / applyGlassMode 都走它，避免两处各写一遍。
 *   偏好本身仍保留在 store.glassMode（设备级 meta），切回其它主题会自动恢复。
 */
function glassEffective() {
  return store.glassMode && store.theme !== 'wire';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式生效判据：与 glassEffective 完全同形——线框主题（黑白线稿）下 Okabe-Ito 彩色覆盖会破坏墨线语汇，故排除 wire；偏好本身仍留在 store.colorBlind，切回其它主题自动恢复 */
/** 色盲模式（Okabe-Ito 调色板）是否真正生效。wire 无效，理由同 glassEffective。 */
function colorBlindEffective() {
  return store.colorBlind && store.theme !== 'wire';
}

/** 应用当前主题到 <html data-theme>，供多套配色主题切换。
 * 同时重算 data-glass 与 data-colorblind：切到 / 切离 wire 会改变毛玻璃与色盲模式是否生效。 */
export function applyTheme() {
  document.documentElement.dataset.theme = store.theme;
  applyGlassMode();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 切主题时同步重算 data-colorblind（切到/切离 wire 立即生效） */
  applyColorBlind();
}

/**
 * 应用毛玻璃模式到 <html data-glass="on|off">。
 *
 * ★ Beta.340：玻璃从「两套配色主题」改为「与主题正交的材质开关」★
 *   主题（data-theme）决定颜色从哪来；毛玻璃（data-glass）只决定容器有多透、
 *   边缘有没有高光、背后糊不糊。两者互不干扰，因此 9 套主题 × 2 种材质 = 18 种组合，
 *   不必再为每种配色各做一套玻璃主题。
 *
 * ★ wire 例外：线框主题不输出 on（见 glassEffective），所以实际是 8 × 2 + 1 种。
 */
export function applyGlassMode() {
  document.documentElement.dataset.glass = glassEffective() ? 'on' : 'off';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 应用色盲模式到 <html data-colorblind="on|off">：只写一个属性，CSS 端以单选择器 html[data-colorblind='on'] 整组覆盖语义色为 Okabe-Ito；wire 由 colorBlindEffective 排除，恒输出 off，故无需 CSS wire 例外 */
/** 应用色盲模式到 <html data-colorblind="on|off">（wire 恒 off）。 */
export function applyColorBlind() {
  document.documentElement.dataset.colorblind = colorBlindEffective() ? 'on' : 'off';
}

/**
 * 带视图过渡的属性应用：对整页快照做交叉淡入（View Transitions API，Chromium ≥111，
 * 本项目 Electron 30.3.1 = Chromium 124 原生支持）。使换肤在「逐属性 transition 不可行」
 * （CSS 变量不过渡、渐变不插值、backdrop-filter 过渡闪）的前提下，仍能平滑渐变。
 *
 * 守卫（用户明确选择「进行中不重复触发」）：
 *   1) 特性检测：无 startViewTransition 时直接应用，零回归。
 *   2) 尊重 prefers-reduced-motion：系统关动效时退化为瞬时切换。
 *   3) 进行中不重复触发：已有过渡进行时，不叠加新快照，直接同步落地，
 *      避免「连续切换把窗口卡在半透明快照」的观感故障。
 *
 * 主题切换与毛玻璃开关共用同一把守卫（同一个 viewTransitioning 标志），
 * 否则两个动画叠在一起会互相抢整页快照。
 */
let viewTransitioning = false;
function runWithViewTransition(applyFn) {
  if (typeof document.startViewTransition !== 'function') {
    applyFn();
    return;
  }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    applyFn();
    return;
  }
  if (viewTransitioning) {
    applyFn();
    return;
  }
  viewTransitioning = true;
  const vt = document.startViewTransition(applyFn);
  const reset = () => {
    viewTransitioning = false;
  };
  if (vt && vt.finished && typeof vt.finished.finally === 'function') {
    vt.finished.finally(reset).catch(reset);
  } else {
    // 部分环境无 finished Promise，下一帧即复位守卫
    Promise.resolve().then(reset);
  }
}

/** 仅用于用户主动切换主题；启动/托盘弹窗初始化仍调裸 applyTheme（避免启动淡入闪屏） */
export function applyThemeAnimated() {
  runWithViewTransition(applyTheme);
}

/** 仅用于用户主动切换毛玻璃模式；启动时调裸 applyGlassMode */
export function applyGlassModeAnimated() {
  runWithViewTransition(applyGlassMode);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式用户主动切换走同一把 View Transition 守卫（与主题/毛玻璃共用 viewTransitioning，避免抢整页快照）；启动/托盘初始化仍调裸 applyColorBlind */
/** 仅用于用户主动切换色盲模式；启动时调裸 applyColorBlind */
export function applyColorBlindAnimated() {
  runWithViewTransition(applyColorBlind);
}

export async function setGlassMode(on) {
  store.glassMode = !!on;
  applyGlassModeAnimated();
  try {
    /* ★ Beta.340：设备级写入（索引库 meta），不再是账户级 settings ★
     * 这样登录门、启动屏、错误屏与托盘都能读到同一个值。 */
    await A.setGlassMode({ on: store.glassMode });
  } catch (e) {
    /* 静默 */
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · setColorBlind：色盲模式唯一写入口，与 setGlassMode 完全同形——先落内存 + 带动画应用，再写设备级 meta（A.setColorBlind），让登录门/启动屏/托盘/搜索窗读到同一个值 */
export async function setColorBlind(on) {
  store.colorBlind = !!on;
  applyColorBlindAnimated();
  try {
    /* 设备级写入（索引库 meta），不是账户级 settings —— 与 glassMode 同理由。 */
    await A.setColorBlind({ on: store.colorBlind });
  } catch (e) {
    /* 静默 */
  }
}

export async function setTheme(t) {
  // 防御：无效主题 key（如升级后旧设置残留）回退到 cs16，避免应用无效 data-theme 导致页面无样式
  if (!THEME_KEYS.includes(t)) t = 'cs16';
  store.theme = t;
  applyThemeAnimated();
  try {
    await A.setSetting({ k: 'theme', v: t });
  } catch (e) {
    /* 静默 */
  }
  // 记录最后选择的非标准主题，供导航栏主题按钮「自定义」态记住并切回
  if (!STANDARD.includes(t)) {
    store.themeCustom = t;
    try {
      await A.setSetting({ k: 'themeCustom', v: t });
    } catch (e) {
      /* 静默 */
    }
  }
}
