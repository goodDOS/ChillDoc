'use strict';
/**
 * IPC 通道总入口（薄编排层）。
 *
 * 本文件不再内联任何业务 handler，仅按业务域聚合各子模块注册的通道。
 * 各域的实现见 electron/ipc/*.js：
 *   boot / auth / settings / taxonomy / posts / stats / audit /
 *   pack / exports / media / storage / backup / cleanup / security / runlog /
 *   window / find / contextmenu / api（本地 MCP 接口）/ opcode（操作码）/
 *   aicode（AI 专用操作码）
 * 公共封装（统一通道注册器、参数清洗、用户注入、审计静默、流程日志、锁定守卫）
 * 见 electron/ipc/shared.js，由子模块直接复用。
 *
 * 对外接口保持不变：module.exports = { registerIpc }
 */
const { registerBoot } = require('./ipc/boot');
const { registerAuth } = require('./ipc/auth');
const { registerSettings } = require('./ipc/settings');
const { registerTaxonomy } = require('./ipc/taxonomy');
const { registerPosts } = require('./ipc/posts');
const { registerStats } = require('./ipc/stats');
const { registerAudit } = require('./ipc/audit');
const { registerPack } = require('./ipc/pack');
const { registerExports } = require('./ipc/exports');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出 IPC */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 网站导出 IPC 保留（改为静态站源）；工具独立窗口 IPC 域已删（工具改主窗内弹窗） */
const { registerSiteExport } = require('./ipc/site-export');
const { registerMedia } = require('./ipc/media');
const { registerStorage } = require('./ipc/storage');
const { registerBackup } = require('./ipc/backup');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导 IPC 域 */
const { registerMigrate } = require('./ipc/migrate');
const { registerCleanup } = require('./ipc/cleanup');
const { registerSecurity } = require('./ipc/security');
const { registerRunlog } = require('./ipc/runlog');
const { registerLanShare, startIfEnabled, autoSyncIfNeeded, stopLan } = require('./ipc/lanshare');
const { registerWindow } = require('./ipc/window');
const { registerContextMenu } = require('./ipc/contextmenu');
const { registerTray } = require('./ipc/tray');
const { registerSearchWindow } = require('./ipc/searchwindow');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 注册软件说明独立窗口 */
const { registerGuide } = require('./ipc/guide');
const { registerApi } = require('./ipc/api');
const { registerOpcode } = require('./ipc/opcode');
const { registerAiCode } = require('./ipc/aicode');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · AI 权限矩阵 IPC 域（发展方案 2.1） */
const { registerPermission } = require('./ipc/permission');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · AI 操作报告 IPC 域（发展方案 2.2） */
const { registerAiReport } = require('./ipc/ai-report');

function registerIpc() {
  registerBoot();
  registerAuth();
  registerSettings();
  registerTaxonomy();
  registerPosts();
  registerStats();
  registerAudit();
  registerPack();
  registerExports();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 注册网站导出 */
  registerSiteExport();
  registerMedia();
  registerStorage();
  registerBackup();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 注册换机迁移向导 */
  registerMigrate();
  registerCleanup();
  registerSecurity();
  registerRunlog();
  registerLanShare();
  registerWindow();
  registerContextMenu();
  registerTray();
  registerSearchWindow();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 注册说明窗 IPC 域 */
  registerGuide();
  registerApi();
  registerOpcode();
  registerAiCode();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 注册 AI 权限矩阵（2.1）与 AI 操作报告（2.2）IPC 域 */
  registerPermission();
  registerAiReport();
}

module.exports = { registerIpc, lanStartIfEnabled: startIfEnabled, lanAutoSync: autoSyncIfNeeded, lanStop: stopLan };
