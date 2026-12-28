/**
 * Beta.403 契约：令牌定宽横向滚动 / 三个浮窗全局化 / 标签右键层级。
 *
 * 用户三条原话 + 三张截图：
 *   ① 「令牌框宽度不变，长文在框内，就像是输入框宽度不变，内部长文可以往后拉选。
 *       文案：复制令牌、刷新令牌。」—— 截图里 64 位 hex 折行把框撑高，按钮写着
 *       「重新生成令牌」。
 *   ② 「重置操作码、密码、问答的浮窗有问题，应当是全局浮窗。」—— 截图里重置操作码
 *       弹窗的遮罩只盖住设置卡片、底部被卡片边界截断。
 *   ③ 「标签右键卡片层次排序有问题，举一反三。」—— 截图里右键菜单被「文档概览」
 *       卡片穿插遮住。
 *
 * ══════════ 判定口径：锁根因，不锁表象 ══════════
 * ① 根因是 .tf-value 用 normal + overflow-wrap:anywhere + break-all 折行：令牌要像
 *    「宽度固定的输入框、长文在框内横向拖选」，故断言锁 nowrap + overflow-x:auto +
 *    flex:1/min-width:0，反向锁折行三件套清零。文案锁「四个调用点引用同一个 common
 *    键」而不是散落的字符串，防止「改了一处三处仍旧」。
 * ② 根因是三个 Dialog 嵌在设置页深层 .card 内，祖先若成 containing block 会把
 *    position:fixed 的 .mask 困住（截图实证遮罩只盖半屏）。正例是 ConfirmDialog /
 *    OpCodeGate 挂 App.vue 顶层。故断言锁「App 顶层挂载 + composable 单一来源 +
 *    设置页不再持有实例」，不写死坐标/颜色，换实现（Teleport 或顶层渲染）都放行。
 * ③ 根因是 .tabbar 的 isolation:isolate 建立局部层叠上下文，.tabbar-pop 的 z-index:60
 *    只在栏内排序，压不过全局浮层。故断言锁「Teleport 出栏 + 视口坐标 + 全局刻度
 *    --z-dropdown」，并举一反三锁 tabbar-list 同跳出。
 *
 * 本轮打破的旧断言（beta402 第③节的「令牌折行」）已在原文件按新行为改写，
 * 第 ④ 节反向守住「是改写不是删掉」。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ ① 令牌定宽横向滚动 + 文案统一 ══════════════ */
section('① 令牌框定宽，长文在框内横向拖选；文案「复制令牌 / 刷新令牌」');

{
  const comp = stripComments(read('src/styles/components.css'));
  const tfRule = (/\.tf-value\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(tfRule !== '', '找到 .tf-value 规则体');
  /* 目标：定宽框内单行 + 横向可滚 —— 用户原话「像输入框宽度不变、内部长文往后拉选」 */
  ok(/white-space:\s*nowrap/.test(tfRule), '★ .tf-value 单行不折行（white-space:nowrap）');
  ok(/overflow-x:\s*auto/.test(tfRule), '★ 横向可滚动/拖选（overflow-x:auto）');
  ok(/overflow-y:\s*hidden/.test(tfRule), '★ 纵向不滚（高度固定，overflow-y:hidden）');
  /* 反向：折行三件套是旧根因，必须清零 */
  ok(!/overflow-wrap:\s*anywhere/.test(tfRule), '★ 反向：不再任意断行（overflow-wrap:anywhere 清零）');
  ok(!/word-break:\s*break-all/.test(tfRule), '★ 反向：不再逐字折行（word-break:break-all 清零）');
  ok(!/white-space:\s*normal/.test(tfRule), '★ 反向：不再 normal 折行');
  /* 定宽机制：值区 flex:1 + min-width:0，按钮 flex:none —— 长文挤不走按钮 */
  ok(/flex:\s*1/.test(tfRule), '★ 值区 flex:1（占满剩余宽度，框宽固定）');
  ok(/min-width:\s*0/.test(tfRule), '★ 值区 min-width:0（长文不撑破 flex 容器）');
  ok(/user-select:\s*all/.test(tfRule), '★ 保留整串可选中（点一下选中整个令牌）');
  const actRule = (/\.tf-act\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(/flex:\s*none/.test(actRule), '★ 按钮 flex:none（长文不挤走复制/刷新按钮）');

  /* 文案：新增 common.copyToken / common.refreshToken，12 语齐备 */
  const cn = read('src/i18n/parts/common.zh-CN.js');
  ok(/copyToken:\s*'复制令牌'/.test(cn), '★ common.zh-CN.copyToken = 复制令牌');
  ok(/refreshToken:\s*'刷新令牌'/.test(cn), '★ common.zh-CN.refreshToken = 刷新令牌');
  const missing = LANGS.filter(l => {
    const f = `src/i18n/parts/common.${l}.js`;
    if (!exists(f)) return true;
    const s = read(f);
    return !/copyToken:/.test(s) || !/refreshToken:/.test(s);
  });
  ok(missing.length === 0, '★ 12 语都有 copyToken / refreshToken 两个键' + (missing.length ? ' → 缺：' + missing.join(',') : ''));

  /* 四个调用点统一引用这两个 common 键（文案单一来源） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · AiCodeSection 一次性码复制委托给全局
   * OpCodeResetDialog（kind=aicode），本清单移除 AiCodeSection；复制入口单一来源仍是该弹窗。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · ApiSection 令牌整合进目标客户端配置：
   *   复制走 settings.apiCopyConfig（主 CTA），不再有 TokenField 的 copy-label/refresh-label props；
   *   两处 TokenField 调用方（SharePanel / OpCodeResetDialog）的文案单一来源断言不变。 */
  const callers = [
    'src/components/SharePanel.vue',
    'src/components/OpCodeResetDialog.vue'
  ];
  for (const f of callers) {
    const s = stripComments(read(f));
    ok(/\bcopy-label="t\('common\.copyToken'\)"/.test(s), `★ ${path.basename(f)} 复制按钮用 common.copyToken`);
    ok(!/copy-label="t\('common\.copy'\)"/.test(s), `★ 反向：${path.basename(f)} 不再用笼统的 common.copy`);
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · SharePanel 用 TokenField refresh-label，
   *   ApiSection 的重置令牌按钮整合进目标客户端折叠详情，仍复用 common.refreshToken（文案单一来源） */
  const shareSrc = stripComments(read('src/components/SharePanel.vue'));
  const apiSrc = stripComments(read('src/components/settings/ApiSection.vue'));
  ok(/refresh-label="t\('common\.refreshToken'\)"/.test(shareSrc), '★ SharePanel 刷新按钮用 common.refreshToken');
  ok(/\{\{ t\('common\.refreshToken'\) \}\}/.test(apiSrc), '★ ApiSection 令牌重置按钮仍用 common.refreshToken');
  ok(!/regenTokenTitle/.test(shareSrc + apiSrc) && !/apiResetToken'\)/.test(shareSrc),
    '★ 反向：不再用 regenTokenTitle / apiResetToken 旧键（ApiSection 的 A.apiResetToken() 为整合后功能所需）');
}

/* ══════════════ ② 三个浮窗全局化 ══════════════ */
section('② 重置操作码 / 密码 / 问答浮窗改为全局浮窗（composable 单一来源）');

{
  /* composable 单一来源存在 */
  const gdPath = 'src/composables/useGlobalDialogs.js';
  ok(exists(gdPath), '★ 新建 useGlobalDialogs.js（三个浮窗状态单一来源）');
  const gd = exists(gdPath) ? stripComments(read(gdPath)) : '';
  for (const fn of ['openOpcodeReset', 'openPassword', 'openQa', 'openRecover', 'useGlobalDialogsState']) {
    ok(new RegExp(`export function ${fn}\\b`).test(gd), `★ composable 导出 ${fn}`);
  }
  /* 状态机数据：三个（含举一反三的找回密码）浮窗各有 open 位 */
  ok(/opcode:\s*\{/.test(gd) && /password:\s*\{/.test(gd) && /qa:\s*\{/.test(gd), '★ 状态机含 opcode/password/qa 三块');
  ok(/recover:\s*\{/.test(gd), '★ 举一反三：找回密码浮层也纳入全局状态');

  /* App.vue 顶层挂三个 Dialog（正例：ConfirmDialog / OpCodeGate）—— 不在设置页卡片内 */
  const app = stripComments(read('src/App.vue'));
  for (const comp of ['OpCodeResetDialog', 'PasswordDialog', 'QaDialog']) {
    ok(new RegExp(`<${comp}\\b`).test(app), `★ App.vue 顶层挂 <${comp}>`);
  }
  ok(/useGlobalDialogsState|from '\.\/composables\/useGlobalDialogs'/.test(app), '★ App.vue 从 composable 读浮窗状态');
  ok(/<RecoverForm\b/.test(app), '★ 举一反三：App.vue 顶层也挂 RecoverForm（找回密码）');

  /* 设置页不再持有这些浮窗实例（只调 composable） */
  const opp = stripComments(read('src/components/settings/OpCodeSection.vue'));
  ok(!/<OpCodeResetDialog\b/.test(opp), '★ 反向：OpCodeSection 不再持有 <OpCodeResetDialog> 实例');
  ok(/openOpcodeReset/.test(opp), '★ OpCodeSection 改调 openOpcodeReset');
  const acc = stripComments(read('src/components/settings/AccountSecuritySection.vue'));
  ok(!/<PasswordDialog\b/.test(acc) && !/<QaDialog\b/.test(acc), '★ 反向：AccountSecuritySection 不再持有密码/问答 Dialog 实例');
  ok(/openPassword/.test(acc) && /openQa/.test(acc), '★ AccountSecuritySection 改调 openPassword / openQa');
  ok(!/<RecoverForm\b/.test(acc) && !/showRecover/.test(acc), '★ 举一反三：AccountSecuritySection 不再持有 RecoverForm 本地实例');

  /* gate 场景的重置也走同一 composable（单一来源，不另起第二份浮窗） */
  const gate = stripComments(read('src/components/OpCodeGate.vue'));
  ok(!/<OpCodeResetDialog\b/.test(gate), '★ 反向：OpCodeGate 也不再自带 <OpCodeResetDialog>（全站只 App 一份）');
  ok(/openOpcodeReset/.test(gate), '★ OpCodeGate 重置也走 openOpcodeReset');
}

/* ══════════════ ③ 标签右键菜单跳出 isolation 层 ══════════════ */
section('③ 标签右键卡片层级：跳出 isolation + 视口坐标 + 全局 z-index');

{
  const tab = stripComments(read('src/components/TabBar.vue'));
  /* Teleport 出 .tabbar —— 这是打破 isolation:isolate 局部层的唯一根治手段 */
  const teleports = [...tab.matchAll(/<Teleport[^>]*>([\s\S]*?)<\/Teleport>/g)].map(m => m[1]).join('\n');
  ok(/<Teleport\s+to="body"/.test(tab), '★ TabBar 用 Teleport to="body" 把浮层送出标签栏');
  ok(/tabbar-menu/.test(teleports), '★ 右键菜单在 Teleport 块内');
  ok(/tabbar-list/.test(teleports), '★ 举一反三：全部标签列表也在 Teleport 块内（同一个 isolation 陷阱）');

  /* 视口坐标：Teleport 到 body 后不能用相对标签栏的坐标 */
  const openMenuFn = (/function openMenu\([\s\S]*?\n\}/.exec(tab) || ['', ''])[0];
  ok(openMenuFn !== '', '找到 openMenu 函数');
  ok(/clientX/.test(openMenuFn) && /clientY/.test(openMenuFn), '★ 右键菜单用视口坐标 clientX/clientY');
  ok(!/rect\.left/.test(openMenuFn) && !/rect\.height/.test(openMenuFn), '★ 反向：不再用相对标签栏的 rect.left/height 坐标');

  /* 全局 z-index 刻度：不再用栏内局部 60 */
  const tcss = stripComments(read('src/styles/tabs.css'));
  const popRule = (/\.tabbar-pop\s*\{([\s\S]*?)\}/.exec(tcss) || ['', ''])[1];
  ok(/z-index:\s*var\(--z-dropdown\)/.test(popRule), '★ .tabbar-pop 用全局刻度 --z-dropdown（5000，与 .dd-popup 同级）');
  ok(/position:\s*fixed/.test(popRule), '★ .tabbar-pop 改 fixed（视口坐标基准）');
  ok(!/z-index:\s*60\b/.test(tcss), '★ 反向：栏内局部 z-index:60 已清除');
}

/* ══════════════ ④ 旧断言改写登记 + 注册 ══════════════ */
section('④ 旧契约按新行为改写（不删断言）+ 注册');

{
  /* beta402 第③节原「令牌折行 + 任意断行」断言必须被改写为横向滚动 */
  const b402 = stripComments(read('electron/verify/beta402-button-token-secret.test.mjs'));
  ok(!/令牌折行 \+ 任意断行/.test(b402), '★ beta402 旧「令牌折行」断言已改写（不再断言折行是对的）');
  ok(/white-space:\s*nowrap|横向|nowrap/.test(b402), '★ beta402 令牌断言改认新行为（横向滚动/nowrap）');
  ok(/CloseBook\.40[23]|Beta\.403/.test(b402), '★ beta402 注明改写原因（本轮 New 依据）');

  /* 注册到统一入口 */
  const runner = stripComments(read('scripts/run-tests.mjs'));
  ok(/beta403-token-global-dialogs\.test\.mjs/.test(runner), '★ 新契约已注册到 scripts/run-tests.mjs');
}

done();
