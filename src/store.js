'use strict';
/**
 * 全局状态与前端协同逻辑（聚合 re-export 层）。
 *
 * 本文件不再内联任何具体实现，仅按职责聚合各子模块的导出，
 * 对外暴露与原 store.js 完全一致的符号，故所有 `from '.../store'` 的 import 零改动。
 *
 * 子模块见 src/store/modules/：
 *   state（响应式根） / bus（事件总线） / dirty（未保存标记） / guard（离开守卫） /
 *   toast（轻提示） / searchHistory（搜索历史持久化） / nav（导航历史栈） /
 *   theme（主题） / boot（启动/刷新） / auth（登录/改密/登出） / find（页面内查找）
 */
export { store } from './store/modules/state';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 转出事件名常量：收发两端从 store 单一入口 import */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 转出 MCP 状态事件名，供 App/浮窗共用（单一来源） */
export { bus, OPEN_NOTE_SOURCE, MCP_STATUS } from './store/modules/bus';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · re-export 标签保存态判据（TabBar 徽标单一来源） */
export { markDirty, clearDirty, isTabDirty, syncActiveDirty, markTabSaved, tabSaveState } from './store/modules/dirty';
export { setLeaveGuard, clearLeaveGuard, clearAllLeaveGuards } from './store/modules/guard';
export { toast } from './store/modules/toast';
export { loadSearchHistory, persistSearchHistory } from './store/modules/searchHistory';
export { goto, goBack, goForward, installNavShortcuts, PAGE_LABELS } from './store/modules/nav';
// 浏览器式多标签（Beta.384）：唯一数据入口在 tabs.js，组件不直接改 store.tabs（U-02）。
export {
  identityOf,
  findByKey,
  activeTab,
  initTabs,
  clearAllTabs,
  openInNewTab,
  activateTab,
  closeTab,
  closeMany,
  stepTab,
  activateIndex,
  setTabTitle,
  patchTabParams,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 导出 setTabEditing（TabBar 保存态仅编辑态显示的写入单一来源） */
  setTabEditing,
  deleteTabParam,
  isOnlyHome,
  moveTab
} from './store/modules/tabs';
// 独立搜索窗口状态与动作（Beta.348 第十六节）：侧栏 active 态、goto(search) 转发共用。
export { searchWindowOpen, openSearchWindow, installSearchWindowState } from './store/modules/searchWindow';
// 浏览记录 / 收藏夹（Beta.386）：两者共用一套去重与持久化，故只此一个模块。
export {
  HISTORY_LIMIT,
  FAVORITES_LIMIT,
  loadPostLists,
  clearPostLists,
  flushPostLists,
  recordVisit,
  removeVisit,
  clearHistory,
  isFavorite,
  toggleFavorite,
  removeFavorites,
  syncPostTitle
} from './store/modules/postList';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · re-export 色盲模式应用/写入函数（与 glassMode 同处聚合出口） */
export { applyTheme, setTheme, applyGlassMode, setGlassMode, applyColorBlind, setColorBlind } from './store/modules/theme';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · re-export 沉浸模式 API（App 装键盘/退出控件、PostView 写入口，均从聚合出口取） */
export { applyImmersive, setImmersive, toggleImmersive, installImmersiveKeys } from './store/modules/immersive';
export { refreshRegions, bootApp } from './store/modules/boot';
export { doLogin, changePassword, logout, enterAs, switchAccount } from './store/modules/auth';
export { findState, findOpen, findClose, findSet, findJump, findToggleCase } from './store/modules/find';
