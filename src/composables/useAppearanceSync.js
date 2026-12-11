/**
 * 外观实时同步（Beta.348 第十六节）。
 *
 * 主窗口 / 全局搜索独立窗口 / 托盘弹窗是三个**独立渲染进程**，各自持有一份
 * store 实例。用户在设置页换肤、切毛玻璃、切语言时，主进程 settings:set /
 * settings:setGlassMode 会把 appearanceSnapshot() 广播成 appearance:changed，
 * 本模块订阅后让每个窗口只读地把外观落到自己的 <html> 与内存态。
 *
 * ★ 为什么「只读」★
 *   广播是发给**所有**窗口的，包括发起改动的那一个。订阅里若再走写设置入口，
 *   会形成「写 → 广播 → 再写 → 再广播」的回环。故这里只改内存态 + 裸 apply*()，
 *   不落库、不触发任何写入通道。
 *
 * ★ 为什么用裸 applyTheme()/applyGlassMode() 而不是带动画的版本 ★
 *   动画是用户主动切换的反馈；被动跟随不应再起一次 View Transition 抢整页快照，
 *   三个窗口同时抢快照更会互相打架。语言同理用 applyLang()（立即生效、不落库）。
 *
 * ★ 为什么用 THEME_KEYS / LANG_KEYS 校验 ★
 *   载荷来自主进程内存，可能残留旧值或异常值；白名单与启动流程同源，
 *   避免把无效 data-theme 写进 <html> 导致整页失去配色。
 */
import { store } from '../store/modules/state';
import { A } from '../api';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 外观同步引入 applyColorBlind（色盲模式同为全窗口一致外观，跟随广播落地） */
import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';
import { applyLang, LANG_KEYS } from '../i18n';

let bound = false;

export function installAppearanceSync() {
  // 每个渲染进程只装一次监听：窗口根组件的重复挂载（HMR 等）不应叠加监听器。
  if (bound) return;
  if (!A.onAppearanceChanged) return;
  bound = true;
  A.onAppearanceChanged(d => {
    if (!d || typeof d !== 'object') return;
    if (THEME_KEYS.includes(d.theme)) {
      store.theme = d.theme;
      applyTheme();
    }
    // glassMode 在设备级 meta 里是 'on'/'off' 字符串，store 里是布尔。
    store.glassMode = d.glassMode === 'on' || d.glassMode === true;
    applyGlassMode();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 跟随设备级 colorBlind 并裸 apply 落地（只读不回写，避免广播风暴） */
    store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;
    applyColorBlind();
    if (LANG_KEYS.includes(d.lang)) applyLang(d.lang);
  });
}
