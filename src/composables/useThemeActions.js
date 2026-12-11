import { store } from '../store';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · useThemeActions 引入 setColorBlind（色盲模式切换 + 反馈单一来源） */
import { setTheme, setGlassMode, setColorBlind, THEME_META } from '../store/modules/theme';
import { toastInfo } from '../feedback';
import { t } from '../i18n';

/**
 * 主题 / 毛玻璃的「切换 + 反馈」组合动作（单一来源）。
 *
 * 此前这套逻辑散在两处，逐字相同：
 *   · SettingsPage.chooseTheme / toggleGlass（设置页皮肤区）
 *   · NavToolbar.cycleTheme（导航栏循环切换）
 * 现在导航栏改为「皮肤」浮层，浮层里也要切主题与毛玻璃 —— 若不收口就会出现第三份。
 * 故统一到这里：调用方只负责把事件转发进来，不再各自拼 toast 文案。
 */

/** 切换配色主题：落盘 + 提示当前主题名（内置与自定义一视同仁） */
export async function applyTheme(key) {
  await setTheme(key);
  const meta = THEME_META.find(x => x.key === key);
  toastInfo(t('shell.themeSwitched', { theme: meta ? t(meta.nameKey) : key }));
}

/** 切换毛玻璃材质（与配色正交）：落盘 + 提示开/关 */
export async function toggleGlassMode() {
  await setGlassMode(!store.glassMode);
  toastInfo(t(store.glassMode ? 'settings.glassModeOnToast' : 'settings.glassModeOffToast'));
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · toggleColorBlind：色盲模式切换 + toast 反馈，与 toggleGlassMode 同形收口到 composable（设置页/皮肤浮层共用，不各写一份） */
/** 切换色盲模式（Okabe-Ito 辅助调色板）：落盘 + 提示开/关 */
export async function toggleColorBlind() {
  await setColorBlind(!store.colorBlind);
  toastInfo(t(store.colorBlind ? 'settings.colorBlindModeOnToast' : 'settings.colorBlindModeOffToast'));
}
