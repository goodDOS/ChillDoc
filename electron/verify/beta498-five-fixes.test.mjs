/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 新建契约：完成五项未竟之事。
 *
 * 【联网对齐概念】
 *   ① 开关联动：Vue 官方推荐「可写 computed（get/set 指向同一响应式源）」实现 v-model，
 *      getter 只读源、setter 写源；本地 ref 拷贝 + onMounted 一次性同步会造成跨写入源状态漂移。
 *      来源：Vue 官方文档「可写计算属性」https://cn.vuejs.org/guide/essentials/computed.html
 *   ② 沉浸态浮窗：Distraction-Free / Zen Mode 隐藏的是「与当前内容无关的常驻壳层 UI」，
 *      用户主动唤出的浮窗（字数/参考/AI 助手面板）属必要工具，不违背定义，不应隐藏。
 *   ③ MCP 配置名：多账户共用默认名 chilldoc 无法区分，加当前用户安全 slug 后缀；协议层
 *      SERVER_NAME 是 serverInfo.name / 工具名前缀，历史契约锁定，不得改。
 *
 * 【五项】
 *   1. 浮窗关闭按钮 ↔ 设置开关联动（RunlogSection 改可写 computed，举一反三 debugStack/delSkipAuth）
 *   2. 版本对比弹窗滚动条位置错误（df-meta 与正文收敛到单一滚动容器）
 *   3. 沉浸模式写作工具栏/滚动/对齐 + 允许浮窗（高度链 post-root + flex，不新增浮窗隐藏规则）
 *   4. MCP 配置名加当前用户名后缀（mcp-config.build 接收 name，safeSlug，协议名不变）
 *   5. 软件说明 → 帮助文档改名 + 5 处文案纰漏修正（12 语）
 *
 * 运行：node electron/verify/beta498-five-fixes.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log('  ✓ ' + m); }
  else { fail++; console.log('  ✗ ' + m); }
};
const section = n => console.log('\n[' + n + ']');
const done = () => {
  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exitCode = fail ? 1 : 0;
};

/* ============================================================
 * 项 1：浮窗关闭按钮 ↔ 设置开关联动
 * ============================================================ */
section('1. 浮窗关闭按钮与设置开关联动（可写 computed 单一事实源）');
{
  const src = read('src/components/settings/RunlogSection.vue');
  ok(/const\s+floatLog\s*=\s*computed\s*\(\s*\{/.test(src),
    '★ floatLog 改为可写 computed（不再是本地 ref 拷贝）');
  ok(/const\s+debugStack\s*=\s*computed\s*\(\s*\{/.test(src),
    '★ debugStack 举一反三，也改为可写 computed');
  const body = src.slice(src.indexOf('<script setup>'), src.indexOf('</script>'));
  const flBlock = body.slice(body.indexOf('const floatLog'), body.indexOf('const debugStack'));
  ok(/get\s*:/.test(flBlock) && /set\s*:/.test(flBlock),
    'floatLog 同时提供 get/set');
  ok(/store\.settings\s*\[?['"]?ui\.floatLog/.test(flBlock),
    'floatLog getter/setter 读写 store.settings（单一事实源）');
  ok(!/onMounted\s*\(\s*\(\s*\)\s*=>\s*\{[\s\S]*?floatLog\.value\s*=/.test(body),
    '★ 删除 onMounted 里对 floatLog 的一次性拷贝');
  // 举一反三：OpCodeSection.delSkipAuth 同类拷贝态
  const op = read('src/components/settings/OpCodeSection.vue');
  ok(/const\s+delSkipAuth\s*=\s*computed\s*\(\s*\{/.test(op),
    '★ 举一反三：OpCodeSection.delSkipAuth 也改为可写 computed');
}

/* ============================================================
 * 项 2：版本对比弹窗滚动条位置错误
 * ============================================================ */
section('2. 版本对比弹窗收敛为单一滚动容器');
{
  const src = read('src/components/post/VersionDiffModal.vue');
  // 字段差异块必须进入 .df-scroll 内（单一滚动容器），不再悬浮在滚动容器外
  const dfScrollAt = src.indexOf('class="df-scroll"');
  const dfMetaAt = src.indexOf('class="df-meta"');
  const dfHdAt = src.indexOf('class="df-hd"');
  ok(dfScrollAt > 0 && dfMetaAt > 0, 'df-scroll 与 df-meta 均存在');
  ok(dfMetaAt > dfScrollAt && dfMetaAt < dfHdAt,
    '★ 字段差异 df-meta 位于 df-scroll 内、表头 df-hd 之前（同容器同滚动流）');
  // CSS：df-scroll 不再独立限高+overflow，滚动统一交给 modal-body
  const style = src.slice(src.indexOf('<style scoped>'));
  const dfScrollCss = style.slice(style.indexOf('.df-scroll {'), style.indexOf('.df-hd {'));
  ok(!/max-height\s*:\s*56vh/.test(dfScrollCss), '★ df-scroll 移除 max-height:56vh 独立限高');
  ok(!/overflow\s*:\s*auto/.test(dfScrollCss), '★ df-scroll 移除 overflow:auto（单一滚动归属）');
  // 表头保留 sticky（贴顶仍可见）
  ok(/position\s*:\s*sticky/.test(style.slice(style.indexOf('.df-hd {'))),
    'df-hd 保留 position:sticky（滚动时表头贴顶）');
}

/* ============================================================
 * 项 3：沉浸模式工具栏/滚动/对齐 + 允许浮窗
 * ============================================================ */
section('3. 沉浸模式高度链修复 + 允许浮窗');
{
  const pv = read('src/pages/PostView.vue');
  ok(/<div\s+v-else-if="loaded"\s+class="post-root"/.test(pv),
    '★ 编辑态根 div 加 post-root class（高度链起点）');
  const css = read('src/styles/base.css');
  ok(/\.app-shell\.immersive\s+\.main\s*\{[^}]*display\s*:\s*flex/.test(css),
    '★ 沉浸态 .main 改 flex 纵向容器');
  ok(/\.app-shell\.immersive\s+\.main\s*>\s*\.post-root\s*\{[^}]*min-height\s*:\s*0/.test(css),
    '★ .main > .post-root flex:1 + min-height:0（百分比高度可解析）');
  ok(/\.app-shell\.immersive\s+\.edit-layout\s*\{[^}]*height\s*:\s*auto/.test(css),
    '★ 沉浸态 .edit-layout 改 height:auto，由 flex:1 撑满（不再失效的 height:100%）');
  // 允许浮窗：沉浸隐藏列表不得包含浮窗
  const hideBlock = css.slice(css.indexOf('.app-shell.immersive :is('), css.indexOf('.app-shell.immersive .back-top'));
  ok(!/float-log|float-shell|mcp-float|mcp-work/.test(hideBlock),
    '★ 沉浸态隐藏列表不含浮窗类（用户拍板：允许浮窗）');
}

/* ============================================================
 * 项 4：MCP 配置名加当前用户名后缀
 * ============================================================ */
section('4. MCP 配置名加当前用户名安全 slug 后缀');
{
  const cfg = read('electron/services/mcp-config.js');
  ok(/function\s+safeSlug|function\s+userSlug|function\s+serverName/.test(cfg),
    '★ 存在用户名 → 安全 slug 派生函数');
  ok(/build\s*\(\s*id\s*,\s*ctx\s*\)/.test(cfg) && /ctx\.name|\.name\b/.test(cfg),
    'build() 从 ctx 读取账户 name');
  ok(/\$\{base\}_\$\{/.test(cfg) || /chilldoc_\$\{/.test(cfg) || /_`\$\{/.test(cfg),
    '★ 配置 server 名由基础名 + 用户名后缀拼成');
  // 协议层 SERVER_NAME 不变
  const api = read('electron/api/mcp.js');
  ok(/const\s+SERVER_NAME\s*=\s*['"]chilldoc['"]/.test(api),
    '★ 协议层 SERVER_NAME 仍为 chilldoc（工具名前缀契约不变）');
  // IPC 透传账户 name
  const ipc = read('electron/ipc/api.js');
  ok(/currentAccount\(\)[\s\S]{0,120}name|name\s*:\s*.*currentAccount/.test(ipc) || /userName|accountName/.test(ipc),
    '★ api:clientConfig 透传当前账户 name 给 mcp-config.build');
  // 单测反转：契约用带 name 的 CTX，断言后缀
  const ct = read('electron/verify/mcp-config.test.mjs');
  ok(/name\s*:\s*['"]/.test(ct), '★ mcp-config.test CTX 带账户 name');
}

/* ============================================================
 * 项 5：软件说明 → 帮助文档改名 + 文案纰漏
 * ============================================================ */
section('5. 帮助文档改名 + 5 处文案纰漏');
{
  const zh = read('src/i18n/parts/guide.zh-CN.js');
  const en = read('src/i18n/parts/guide.en.js');
  ok(/title:\s*'帮助文档'/.test(zh), '★ 简体 guide.title 改为「帮助文档」');
  ok(/title:\s*'Help/.test(en) || /title:\s*'User Guide'/.test(en),
    '★ 英文 guide.title 改为 Help 语义');
  const aboutZh = read('src/i18n/parts/about.zh-CN.js');
  ok(/guideTitle:\s*'帮助文档'/.test(aboutZh), '★ about.guideTitle 同步「帮助文档」');
  // 12 语 guide.title 均为新语义（无「软件说明/Software Guide/Softwarehinweise」旧值）
  const langs = ['ar','de','en','es','fr','is','it','ja','ko','ru','zh-CN','zh-TW'];
  const stale = [];
  for (const L of langs) {
    const s = read(`src/i18n/parts/guide.${L}.js`);
    const m = s.match(/^\s*title:\s*'([^']+)'/m);
    if (!m || /软件说明|軟件說明|Software Guide|Softwarehinweise/.test(m[1])) stale.push(L + ':' + (m ? m[1] : '?'));
  }
  ok(stale.length === 0, '★ 12 语 guide.title 无「软件说明/Software Guide」旧值' + (stale.length ? ' → ' + stale.join(', ') : ''));
  // 文案纰漏：英文 pwAiCodeBody 不再写「只能新建、不能删改」
  ok(!/can only create documents[^.]*never delete or modify/.test(en),
    '★ 英文 pwAiCodeBody 纠正「只能新建不能删改」功能错误');
  ok(/delete|modify|edit/i.test(en.slice(en.indexOf('pwAiCodeBody'), en.indexOf('pwDb:'))),
    '英文 pwAiCodeBody 反映可增删改口径');
  // f5Body 反映最新版禁用对比
  ok(/最新|latest|current version/i.test(zh.slice(zh.indexOf('f5Body'), zh.indexOf('f5Limit'))),
    '★ 中文 f5Body 反映「最新版不可作对比源」');
  // introP2 不再绝对化「所有离机路径均关闭」
  ok(!/所有可能导致数据离开本机的路径均已被关闭/.test(zh),
    '★ introP2 去除绝对化表述（与 AI 码离机口径一致）');
}

/* ============================================================
 * 台账 / 注册（约束本身写在源码，这里只验存在）
 * ============================================================ */
section('台账与注册');
{
  const led = read('electron/verify/attribution-ledger.mjs');
  ok(/498\s*:\s*'hy4std'/.test(led), 'ROUND_MODEL[498] = hy4std 已登记');
  ok(/\.\.\.R498\b/.test(led), 'R498 段并入 LEDGER');
  const rt = read('scripts/run-tests.mjs');
  ok(/beta498-five-fixes\.test\.mjs/.test(rt), 'beta498 契约已注册到 run-tests');
}

done();
