/**
 * 窗口控制动作集 / 文案 key / 两态订阅的单一来源（Beta.358）。
 *
 * 【为什么要有这一层】
 *   主窗口与全局搜索窗是两个独立 BrowserWindow：
 *     · 主窗按钮走 win:*        → 控制 state.win
 *     · 搜索窗按钮走 search:*   → 控制 _searchWin
 *   若把主窗口的 WindowControls 直接挂到搜索窗，点「最小化」会去最小化主窗口。
 *   所以窗口控制按钮可以「物理复用同一份组件代码」，但**通道必须按 mode 注入**，
 *   组件内不得出现任何 A.win* / A.searchWindow* 硬编码（见 beta358 契约 §2 反向锁）。
 *
 * 【 Zero-new 口径】
 *   · 图标复用 gen-icons 既有键；Beta.360 起窗口最大化 / 还原改用 win-maximize（□）/
 *     win-restore（❐）两个窗口专用键，不再复用图片查看器的全屏符号 maximize；
 *   · 文案 key 复用 ui.win* 与 search.* 两域既有 12 语，零新增 i18n；
 *   · 主窗（mode 默认 main）行为与 Beta.357 之前逐一同源，零变化。
 *
 * 用法：const ctl = useWindowControls(props.mode);  // 'main' | 'search' | 'guide'
 *
 * ★ Beta.465：说明窗 mode='guide' 走 guide:* 通道，与搜索窗同构但独立，
 *   绝不误控主窗 / 搜索窗；文案沿用 search.* 域（零新增 i18n）。
 */
import { ref, onMounted } from 'vue';
import { A } from '../api';

/** 兜底：桥不可用（preload 未注入 / 窗口已销毁）时静默，不把未处理拒绝抛给 console。 */
function call(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** 主窗口通道：win:*（TitleBar / GateTitleBar 走这一支，行为与改造前一致）。 */
const main = {
  minimize: () => call(() => A.winMin(), undefined),
  toggleMax: async () => {
    try {
      const v = await A.winMax();
      return typeof v === 'boolean' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  close: () => call(() => A.winClose(), undefined),
  queryMax: async () => {
    try {
      return await A.winIsMax();
    } catch {
      return false;
    }
  },
  subscribe: setMax => {
    A.onWinState && A.onWinState(s => setMax(!!(s && s.maximized)));
  }
};

/** 搜索窗通道：search:*（独立 BrowserWindow，绝不误控主窗口）。 */
const search = {
  minimize: () => call(() => A.searchWindowMinimize(), undefined),
  toggleMax: async () => {
    try {
      const v = await A.searchWindowMaximize();
      return typeof v === 'boolean' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  togglePin: async () => {
    try {
      const v = await A.searchWindowPin();
      return typeof v === 'boolean' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  close: () => call(() => A.searchWindowClose(), undefined),
  /* 搜索窗初始非最大化；真实态由 search:maximized 回推，不本地猜测。 */
  queryMax: async () => false,
  subscribe: (setMax, setPin) => {
    A.onSearchMaximized && A.onSearchMaximized(d => setMax(!!(d && d.maximized)));
    A.onSearchPinned && A.onSearchPinned(d => setPin(!!(d && d.pinned)));
  }
};

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 说明窗通道 guide:*：
 * 与搜索窗同构的独立 BrowserWindow。togglePin 传空走主进程 toggle；置顶/最大化态
 * 由 guide:pinned / guide:maximized 回推，初始非最大化，不本地猜测。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 说明窗通道对象 guide:*，与搜索窗同构独立成组 */
const guide = {
  minimize: () => call(() => A.guideWindowMinimize(), undefined),
  toggleMax: async () => {
    try {
      const v = await A.guideWindowMaximize();
      return typeof v === 'boolean' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  togglePin: async () => {
    try {
      const v = await A.guideWindowPin();
      return typeof v === 'boolean' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  close: () => call(() => A.guideWindowClose(), undefined),
  queryMax: async () => false,
  subscribe: (setMax, setPin) => {
    A.onGuideMaximized && A.onGuideMaximized(d => setMax(!!(d && d.maximized)));
    A.onGuidePinned && A.onGuidePinned(d => setPin(!!(d && d.pinned)));
  }
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除 sitePreview / toolWindow 两个独立窗通道（两窗已移除） */

/** 文案 key 随 mode 分派：主窗 ui.win* / 搜索窗 search.* / 说明窗沿用 search.*（三域 12 语已齐全）。 */
const LABELS = {
  main: {
    min: 'ui.winMin',
    max: 'ui.winMax',
    restore: 'ui.winRestore',
    close: 'ui.winClose'
  },
  search: {
    min: 'search.minimize',
    max: 'search.maximize',
    restore: 'search.restore',
    close: 'common.close'
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · LABELS 增 guide 分支，复用 search.* 文案零新增 i18n */
  guide: {
    min: 'search.minimize',
    max: 'search.maximize',
    restore: 'search.restore',
    close: 'common.close'
  }
};

/** 置顶文案只用搜索窗域（主窗不显示置顶按钮，但 key 仍复用既有字典）。 */
const PIN_LABELS = { on: 'search.pin', off: 'search.unpin' };

/**
 * @param {string} mode 'main' | 'search' | 'guide'
 * @returns 组件模板直接解构使用的动作集、标签与两态 ref
 */
export function useWindowControls(mode) {
  const isSearch = mode === 'search';
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · mode 增 guide 分支，分派到独立说明窗通道 */
  const isGuide = mode === 'guide';
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 分派去掉 site-preview / tool-window 两支（两窗已移除） */
  const api = isGuide ? guide : isSearch ? search : main;
  const labels = isGuide ? LABELS.guide : isSearch ? LABELS.search : LABELS.main;
  const pinned = ref(false);
  const maximized = ref(false);

  function setMax(v) {
    maximized.value = !!v;
  }
  function setPin(v) {
    pinned.value = !!v;
  }

  async function toggleMax() {
    const v = await api.toggleMax();
    if (typeof v === 'boolean') setMax(v);
  }
  async function togglePin() {
    if (!api.togglePin) return;
    const v = await api.togglePin();
    if (typeof v === 'boolean') setPin(v);
  }

  onMounted(async () => {
    api.subscribe(setMax, setPin);
    const v = await api.queryMax();
    if (typeof v === 'boolean') setMax(v);
  });

  return {
    pinned,
    maximized,
    labels,
    pinLabels: PIN_LABELS,
    minimize: api.minimize,
    close: api.close,
    toggleMax,
    togglePin
  };
}
