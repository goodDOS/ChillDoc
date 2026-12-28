/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新建契约：txt 导出 + 网站交接提示词 + 唯一编辑通道 + MCP 全权调试
 *
 * 【用户反馈 2026-12-03（四条）】
 *   1. 文档导出新增 txt 格式
 *   2. 网站导出工具新增总设置提示词生成，可交给 mcp 导出网站，人机思路对齐，方便后续人机修改网站
 *   3. 从底层锁死唯一编辑通道，避免 mcp 与 mcp、人与 mcp 同时编辑；MCP 模式显示工作过程浮窗（暂停/终止）
 *   4. 调试模式详细错误码同等暴露给 mcp；新增 MCP 全权调试模式（独立账户，关闭即清除）
 *
 * 【联网对齐】
 *   - 唯一编辑通道 = Single Writer Principle（Thompson/Fowler）+ fencing token（Kleppmann）：
 *     单一 owner 写入，交接用递增 epoch 拒绝陈旧 owner；交接提示词 = handoff prompt
 *     （目标/权威源/范围排除/硬约束/边界/交付证据/停止条件/人机分工，决定与开放问题分离）。
 *
 * 【本契约守什么】
 *   A. txt 导出：service buildTxt/htmlToPlainText 存在且去 Markdown 标记；三通道 + 菜单 + 图标 + 12 语 i18n。
 *   B. 交接提示词：buildHandoffPrompt 纯函数产出十节结构，含停止条件与人机分工；IPC + UI + i18n 接线。
 *   C. 唯一编辑通道：writeChannel 真实行为——handoff 递增 epoch、exclusive 期间互斥、暂停拒 MCP、
 *      陈旧 epoch 被拒；db.savePost 入口过闸；MCP 浮窗含暂停/终止按钮。
 *   D. 调试错误码 + 全权调试：mcp.js debug 模式附 _meta.debug；mcp-debug 开关开启生成身份、关闭清除；
 *      gate 全权旁路；登出清除。
 *
 * 运行：node electron/verify/beta450-txt-prompt-writechannel-debug.test.mjs
 */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新建本轮契约 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

/* ============ A. txt 导出 ============ */
section('A. 文档导出新增 txt 格式');
{
  const txt = require('../services/export-text.js');
  ok(typeof txt.buildTxt === 'function', '★ export-text 导出 buildTxt 纯函数');
  ok(typeof txt.htmlToPlainText === 'function', '★ 导出 htmlToPlainText（从 htmlToMarkdown 派生）');
  const plain = txt.htmlToPlainText('<h2>标题</h2><p>这是 <strong>加粗</strong> 和 `代码`</p><ul><li>一</li></ul>');
  ok(!/[#*`]/.test(plain), '★ 纯文本去掉 Markdown 标记（#/*/` 不残留）');
  ok(plain.includes('标题') && plain.includes('加粗') && plain.includes('一'), '★ 正文文字与层级保留');
  const built = txt.buildTxt([{ title: '文档A', content_html: '<p>正文</p>', status: 'published' }], [], { title: '导出' });
  ok(built.includes('文档A') && built.includes('正文') && built.includes('导出'), '★ buildTxt 输出含标题/正文/导出标题');

  const expIpc = strip(read('electron/ipc/exports.js'));
  ok(/handle\('txt:export'/.test(expIpc), '★ 批量 txt 通道 txt:export');
  ok(/handle\('post:exportTxt'/.test(expIpc), '★ 单篇 txt 通道 post:exportTxt');
  ok(/'txt'/.test(expIpc) && /builders/.test(expIpc), '★ 共享导出 kind 白名单派发含 txt');
  const menu = strip(read('src/components/post/ShareMenu.vue'));
  ok(/export-txt/.test(menu) && /DOC_FORMAT_ICON\.txt/.test(menu), '★ 导出菜单含 txt 项且图标取自单一来源');
  ok(/emit\('export-' \+ a\.key\)/.test(menu), '★ 事件名按 key 派生（新增格式不再改 if 分支）');
  const icons = strip(read('src/utils/docFormatIcons.js'));
  ok(/txt:\s*'file-text'/.test(icons), '★ DOC_FORMAT_ICON 含 txt → file-text');
  const langs = ['zh-CN', 'zh-TW', 'en', 'ar', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru'];
  for (const l of langs) {
    const post = read(`src/i18n/parts/post.${l}.js`);
    const menuI18n = read(`electron/i18n/parts/menu.${l}.js`);
    ok(/exportTxt\s*:/.test(post), `post.${l} 含 exportTxt`);
    ok(/exportTxtTitle\s*:/.test(menuI18n) && /txtFilter\s*:/.test(menuI18n), `menu.${l} 含 txt 对话框文案`);
  }
}

/* ============ B. 交接提示词 ============ */
section('B. 静态站源交接提示词生成');
{
  const svc = exists('electron/services/site-export-prompt.js') ? require('../services/site-export-prompt.js') : null;
  ok(svc && typeof svc.buildHandoffPrompt === 'function', '★ 提示词生成器为独立纯函数');
  const prompt = svc.buildHandoffPrompt(
    { scope: 'all', cfg: { siteTitle: 'My Site', perPage: 10, withHome: true } },
    { docs: [{ id: 1, title: 'Doc One' }], labels: { lang: 'en' } }
  );
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 提示词改为「静态站源交接」十二节结构（含内容源布局与专业软件分工） */
  for (const h of ['## 1. Goal', '## 2. Locked settings', '## 4. Output layout', '## 5. Authoritative sources', '## 8. Hard constraints', '## 9. Edge cases', '## 10. Delivery evidence', '## 11. Stop conditions', '## 12. Human-AI split']) {
    ok(prompt.includes(h), `★ 交接提示词含「${h}」节`);
  }
  ok(/content\/posts\/<slug>\.md/.test(prompt) && /admin\/config\.yml/.test(prompt) && /site-manifest\.json/.test(prompt), '★ 提示词列出静态站源内容源布局');
  ok(prompt.includes('My Site') && prompt.includes('Doc One'), '★ 提示词注入当前配置与文档清单');
  ok(/STOP|Stop conditions|ask the human/i.test(prompt), '★ 停止条件明确「先问人」');
  const ipc = strip(read('electron/ipc/site-export.js'));
  ok(/handle\('siteExport:buildPrompt'/.test(ipc), '★ 提示词生成 IPC 通道');
  ok(/handle\('siteExport:savePrompt'/.test(ipc), '★ 提示词保存为 .md 通道');
  const panel = strip(read('src/components/tools/SiteSourcePanel.vue'));
  ok(/siteExportBuildPrompt/.test(panel) && /promptText/.test(panel), '★ 静态站源面板接入提示词生成与展示');
  const langs = ['zh-CN', 'zh-TW', 'en', 'ar', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru'];
  for (const l of langs) ok(/promptTitle\s*:/.test(read(`src/i18n/parts/tools.${l}.js`)), `tools.${l} 含提示词文案`);
}

/* ============ C. 唯一编辑通道 ============ */
section('C. 唯一编辑通道（Single Writer + fencing epoch）');
{
  const wc = require('../services/write-channel.js');
  // 复位到初始态（测试内直接改单例 state，模拟进程启动）
  wc.state.owner = 'human'; wc.state.epoch = 1; wc.state.paused = false; wc.state.exclusive = false;
  ok(wc.assertCanWrite({ actor: 'human', epoch: 1 }).ok, '★ 常态 human 可写');
  ok(wc.assertCanWrite({ actor: 'mcp', epoch: 1 }).ok, '★ 常态（MCP 未启用）mcp 工具可写');
  const e2 = wc.handoff('mcp', 'test');
  ok(e2 === 2 && wc.status().exclusive === true, '★ handoff 到 mcp 递增 epoch 且进入 exclusive');
  ok(!wc.assertCanWrite({ actor: 'human', epoch: 2 }).ok, '★ MCP 模式期间 human 写入被拒');
  ok(wc.assertCanWrite({ actor: 'mcp', epoch: 2 }).ok, '★ MCP 模式期间 mcp 可写');
  ok(!wc.assertCanWrite({ actor: 'mcp', epoch: 1 }).ok && wc.assertCanWrite({ actor: 'mcp', epoch: 1 }).code === 'STALE_OWNER', '★ 陈旧 epoch（fencing）被拒');
  wc.pause();
  ok(wc.assertCanWrite({ actor: 'mcp', epoch: 2 }).code === 'MCP_PAUSED', '★ 暂停期间 MCP 写入被拒');
  wc.resume();
  ok(wc.assertCanWrite({ actor: 'mcp', epoch: 2 }).ok, '★ 恢复后 MCP 可写');
  wc.handoff('human', 'test');
  ok(wc.status().exclusive === false && wc.assertCanWrite({ actor: 'human', epoch: 3 }).ok, '★ 交回 human 后解除互斥');

  const posts = strip(read('electron/db/posts.js'));
  ok(/assertCanWrite\(writer\)/.test(posts), '★ db.savePost 唯一写入口过闸');
  ok(/opts\.writer/.test(posts), '★ 调用方须显式传 writer token');
  const uiIpc = strip(read('electron/ipc/posts.js'));
  ok(/writerToken\('human'\)/.test(uiIpc), '★ UI post:save 注入 human 令牌');
  const tools = strip(read('electron/api/tools.js'));
  ok(/writerToken\(/.test(tools), '★ MCP save_post 注入写入令牌');
  const apiIpc = strip(read('electron/ipc/api.js'));
  ok(/api:mcpPause/.test(apiIpc) && /api:mcpResume/.test(apiIpc) && /api:mcpTerminate/.test(apiIpc), '★ 暂停/恢复/终止 IPC 通道齐全');
  const float = exists('src/components/McpWorkFloat.vue') ? read('src/components/McpWorkFloat.vue') : '';
  ok(/apiMcpPause/.test(float) && /apiMcpTerminate/.test(float), '★ MCP 工作浮窗含暂停/终止控制');
  ok(/onLogLine/.test(float) && /\[MCP\]/.test(float), '★ 浮窗订阅日志并过滤 [MCP] 详细过程');
  ok(/<McpWorkFloat/.test(strip(read('src/App.vue'))), '★ 浮窗挂载到 App');
}

/* ============ D. 调试错误码 + 全权身份（Beta.471：开关删除，能力并入 AI 测试账户）============ */
section('D. 调试错误码暴露 + MCP 全权身份（AI 测试账户）');
{
  /* Beta.471：全权不再是内存开关，改为「当前登录账户 kind==='ai-test'」判据。
     无账户上下文时 isActive=false、debugId=null（单一来源，不再有 enable/disable）。 */
  const dbg = require('../services/mcp-debug.js');
  ok(typeof dbg.enable !== 'function' && typeof dbg.disable !== 'function', '★ 全权开关 enable/disable 已删除（无独立开关）');
  ok(!dbg.isActive() && dbg.debugId() === null, '★ 未登录 AI 账户时无全权身份');
  const dbgSrc = strip(read('electron/services/mcp-debug.js'));
  ok(/kind\s*===\s*'ai-test'/.test(dbgSrc), '★ 全权判据 = 当前账户 kind 为 ai-test');
  ok(/require\(['"]\.\.\/db['"]\)/.test(dbgSrc), '★ 判据来源为 db.currentAccount（单一来源）');

  const aw = strip(read('electron/services/ai-write.js'));
  ok(/mcpDebug\.isActive\(\)/.test(aw), '★ aiWrite.gate 含全权身份旁路判定（下游未断链）');
  ok(/ALLOWED\.includes/.test(aw), '★ 全权旁路仍限制在白名单工具内（删除类不可达）');
  const mcp = strip(read('electron/api/mcp.js'));
  ok(/logger\.isDebug\(\)/.test(mcp), '★ MCP 错误响应按调试模式判定');
  ok(/meta\.debug/.test(mcp) && /meta\.stack/.test(mcp), '★ 调试模式暴露详细错误码/堆栈到 _meta');
  ok(/mcpDebug\.isActive\(\)/.test(mcp) && /mcpDebug\.debugId\(\)/.test(mcp), '★ 全权身份作为审计主体（下游未断链）');
  const logger = require('../services/logger.js');
  ok(typeof logger.isDebug === 'function', '★ logger 导出 isDebug');
  const apiIpc = strip(read('electron/ipc/api.js'));
  ok(/api:fullDebugStatus/.test(apiIpc) && !/api:setFullDebug/.test(apiIpc), '★ 全权只剩状态读取通道，开关通道已删');
  const apiSection = strip(read('src/components/settings/ApiSection.vue'));
  ok(!/toggleFullDebug/.test(apiSection), '★ 工具页 MCP 区已删全权调试开关');
  ok(/fullIdentityTip/.test(apiSection), '★ 工具页改为只读的 AI 全权身份说明');
  const langs = ['zh-CN', 'zh-TW', 'en', 'ar', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru'];
  for (const l of langs) ok(/fullIdentityTip\s*:/.test(read(`src/i18n/parts/settings.${l}.js`)), `settings.${l} 含 AI 全权身份文案`);
}

done();
