'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 权限矩阵 IPC（发展方案 2.1）
 *
 * 三条通道：
 *   permission:status —— 读矩阵 + 每个工具的生效结论（工具目录从 tools.TOOLS 派生，不手抄清单）
 *   permission:set    —— 写矩阵（白名单校验 + persistNow + 审计「AI 权限矩阵变更」），并回最新 status
 *   permission:reset  —— 恢复默认最严（同样审计）
 *
 * 【为什么写矩阵也记审计】矩阵是把「AI 能写什么」放宽/收紧的安全配置，改动必须可追溯（谁、何时、改了什么维度）。
 * 【实时】主进程写完后广播 `permission:changed` 到窗口（state.win），渲染层据此重拉；同时所有判定都是现读 settings，
 *   不缓存 —— 即使广播丢了（无窗口/测试环境），下一次 dispatch 也会用新矩阵。
 */
const aiPermission = require('../services/ai-permission');
const { TOOLS } = require('../api/tools');
const { handle, currentUser, safeAudit } = require('./shared');

/** 广播矩阵变更到主窗口（渲染层 bus.on('permission:changed') 重拉）；无窗口/测试环境静默跳过 */
function broadcastChanged(status) {
  try {
    const st = require('../state');
    if (st && st.win && !st.win.isDestroyed() && st.win.webContents) {
      st.win.webContents.send('permission:changed', status);
    }
  } catch (e) {
    /* 广播失败不影响矩阵本身（判定现读） */
  }
}

function statusOf() {
  return aiPermission.describe(TOOLS.map(t => ({ name: t.name })));
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · permission 域 IPC 注册（status/set/reset）
function registerPermission() {
  handle('permission:status', async () => statusOf());

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · permission:set：写矩阵 + 落盘 + 审计 + 广播 */
  handle('permission:set', async p => {
    const uid = currentUser();
    if (!uid) return statusOf();
    const m = aiPermission.setMatrix(uid, (p && p.matrix) || {});
    safeAudit(uid, 'AI 权限矩阵变更', 'settings', aiPermission.KEY, {
      defaults: m.defaults,
      regions: Object.keys(m.regions).length,
      fields: Object.keys(m.fields).length
    });
    const st = statusOf();
    broadcastChanged(st);
    return st;
  });

  handle('permission:reset', async () => {
    const uid = currentUser();
    if (!uid) return statusOf();
    const m = aiPermission.resetMatrix(uid);
    safeAudit(uid, 'AI 权限矩阵变更', 'settings', aiPermission.KEY, { reset: true, defaults: m.defaults });
    const st = statusOf();
    broadcastChanged(st);
    return st;
  });
}

module.exports = { registerPermission };
