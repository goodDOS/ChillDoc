/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 沉浸式专注编辑单一来源：状态写入 + <html data-immersive> 派生 + Escape 键盘退出，全部集中在本模块
 *
 * 【职责边界】
 *   沉浸态是「编辑页只留书写框」的呈现状态。状态本体在 state.js 的 store.immersive，
 *   本模块是它唯一的写入口，且是 <html data-immersive> 唯一写入点。
 *   UI 显隐由 App/base.css 的 .app-shell.immersive 派生，本模块不碰 DOM 结构。
 *
 * 【为什么不各组件各存一份】沉浸式跨 App 壳层（隐藏 titlebar/sidebar/tabbar）
 *   与 PostView（隐藏编辑页头、聚焦编辑器）两处，状态散落必然不同步。
 *   收敛到 store.immersive 一个布尔：写一处，两处响应式读取。
 *
 * 【恢复路径】
 *   · 主动退出：退出控件 toggleImmersive/setImmersive(false)
 *   · 键盘退出：installImmersiveKeys 监听 Escape
 *   · 离开编辑态：由 PostView 的 watch(editing) 统一调 setImmersive(false)
 *     （覆盖 cancelEdit/doSave/onMerge/切 tab 全部路径，不在这里逐条枚举）
 */
import { store } from './state';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · applyImmersive 唯一写 <html data-immersive>，把状态派生给 CSS 与调试共用 */
/** 把 store.immersive 派生到 <html data-immersive>，CSS 与调试共用这一个开关。 */
export function applyImmersive() {
  document.documentElement.dataset.immersive = store.immersive ? 'on' : 'off';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · setImmersive 为 store.immersive 唯一写入口（设值后立即派生 DOM） */
/** 唯一写入口：设置沉浸态并立即派生到 DOM。 */
export function setImmersive(on) {
  store.immersive = !!on;
  applyImmersive();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · toggleImmersive 供入口与退出控件共用切换 */
/** 切换沉浸态（编辑页头入口按钮 / 退出控件共用）。 */
export function toggleImmersive() {
  setImmersive(!store.immersive);
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · installImmersiveKeys：Escape 键盘退出，仅在沉浸态生效，返回注销函数
 * 安装 Escape 退出监听，返回注销函数（App onBeforeUnmount 调用）。
 * 仅在沉浸态生效；非沉浸态的 Escape 交给查找条/弹窗等各自处理，不抢事件。
 */
export function installImmersiveKeys() {
  const onKey = (e) => {
    if (store.immersive && (e.key === 'Escape' || e.key === 'Esc')) {
      setImmersive(false);
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
