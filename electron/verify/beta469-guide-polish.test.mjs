'use strict';
/**
 * Beta.469 契约：软件说明收尾（左上角不明文字 / 玻璃背景 / 内容准确丰富）
 * + 举一反三修正「AI 能力」同源旧口径（Beta.452 已全量开放，文案仍停留在 Beta.332「只能新建」）。
 *
 * 【为什么要静态源码断言】这些是声明式文案与 CSS 契约，不依赖真机渲染；
 *   与 beta465 / beta466 同构，静态锁定「说法与代码事实一致」，避免说明误导用户。
 *
 * 【AI 能力事实来源（勿凭记忆改本契约）】
 *   electron/services/ai-write.js  ALLOWED 白名单 = 全量写工具（含 delete/modify/分类/便签/提醒）；
 *                                  NEEDS_CODE 删除类即便全权调试也不豁免；
 *   electron/api/tools.js          删除类额外要求 confirm_token（人的一次性确认票）；
 *   electron/services/mcp-debug.js 全权调试仅内存态、关闭即清除；
 *   白名单无「切换数据库」工具 —— 该限制仍成立。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 新建契约：软件说明左上角文字/玻璃背景/内容准确丰富 + AI 能力同源文案纠正 + 沉浸胶囊防御加固 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
/* 追溯注释按 model-attribution 规矩必须写明「把什么旧字面量改成了什么」，其中会含 $ TOC / ## 等旧符号。
 * 断言只看真实代码，不看注释，否则「改掉旧符号」这件事本身会被旧符号的注释判红。 */
const stripComments = s => s
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|\s)\/\/[^\n]*/g, '$1');

section('1. 软件说明左上角不明文字已清除');
{
  const doc = stripComments(read('src/components/guide/GuideDoc.vue'));
  ok(!doc.includes('$ TOC'), '不再出现终端提示符装饰「$ TOC」');
  ok(!/gd-prompt/.test(doc), '不再有 .gd-prompt 死样式');
  ok(!/gd-mark/.test(doc), '不再有 .gd-mark 死样式');
  ok(/Icon name="list"/.test(doc) && /t\('guide\.tocTitle'\)/.test(doc), '目录标题改为语义图标 + 本地化文案');
  ok(/b\.t === 'h2'/.test(doc) && /{{ b\.text }}/.test(doc), 'h2 只渲染可读标题，无「##」字面前缀');
  ok(!/##\s|\$\s*TOC|^\s*###/m.test(doc), '渲染模板正文不含 Markdown 源码标记');
  ok(/\.gd-h3::before/.test(doc) && /\.gd-h2\s*\{/.test(doc), '标题层级由 CSS 竖线/短横线表达');
}

section('2. guide.tocTitle 12 语齐全且繁体机械转写');
{
  let all = true;
  for (const l of LANGS) {
    const p = `src/i18n/parts/guide.${l}.js`;
    if (!existsSync(join(ROOT, p)) || !/tocTitle\s*:/.test(read(p))) all = false;
  }
  ok(all, '12 个 guide 域均含 tocTitle');
  ok(/tocTitle:\s*'目录'/.test(read('src/i18n/parts/guide.zh-CN.js')), '简体 = 目录');
  ok(/tocTitle:\s*'目錄'/.test(read('src/i18n/parts/guide.zh-TW.js')), '繁体 = 目錄（机械转写）');
}

section('3. 说明窗禁用玻璃模式背景（与全局搜索观感一致）');
{
  const gw = read('src/pages/GuideWindow.vue');
  const rootBlock = gw.match(/\.gw-root\s*\{([^}]*)\}/s);
  ok(!!rootBlock, '.gw-root 规则块存在');
  const b = rootBlock ? rootBlock[1] : '';
  ok(/position:\s*relative/.test(b), '.gw-root 用 position:relative 建立层叠上下文');
  ok(/z-index:\s*1/.test(b), '.gw-root z-index:1 盖住 body::after 玻璃流光层');
  ok(/background:\s*var\(--surface\)/.test(b), '.gw-root 铺 --surface 实底');
}

section('4. 说明内容准确且丰富（MCP 段纠错 + AI 沙盒小节）');
{
  const gd = stripComments(read('src/pages/guide-doc.js'));
  const mcpH2 = gd.indexOf("id: 'mcp'");
  const mcpEnd = gd.indexOf("id: 'ai-test'");
  const mcpSeg = gd.slice(mcpH2, mcpEnd);
  ok(mcpH2 >= 0 && mcpEnd > mcpH2 && /t\('tools\.cardMcpDesc'\)/.test(mcpSeg), 'MCP 段含 tools.cardMcpDesc（MCP 真正定义）');
  const firstP = mcpSeg.match(/\{ t: 'p', text: ([^\n]+?) \}/);
  ok(firstP && /cardMcpDesc/.test(firstP[1]) && !/pwAiCodeBody/.test(firstP[1]), 'MCP 段首个正文段用 cardMcpDesc，不再把「AI 专用操作码」文案当主描述');
  ok(/tools\.mcpConfirmWhere|tools\.mcpFloatTitle/.test(mcpSeg), 'MCP 段含浮窗/确认机制说明');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户小节改述正常账户化：旧「免密进入/一键清空」文案已删 */
  ok(/id: 'ai-test'/.test(gd) && /settings\.aiTestCreate/.test(gd), 'AI 测试账户小节存在（标题用 aiTestCreate）');
  ok(/settings\.aiTestDeleteBody/.test(gd) && /settings\.aiCreateDesc/.test(gd), '小节含创建说明与删除警示（Beta.474 完全免密口径）');
}

section('5. 举一反三：AI 能力旧口径（Beta.332「只能新建」）已清零');
{
  const guideZh = read('src/i18n/parts/guide.zh-CN.js');
  const setZh = read('src/i18n/parts/settings.zh-CN.js');
  const staleRe = /只能新建|永远不能删除或修改|永远不能删除任何内容|永远不对 AI 开放/;

  const val = (src, key) => {
    const m = src.match(new RegExp(`${key}:\\s*'([^']*)'`));
    return m ? m[1] : '';
  };

  for (const key of ['pwAiCodeBody']) {
    ok(!staleRe.test(val(guideZh, key)), `guide.${key} 不再宣称 AI 只能新建/永不删除`);
  }
  for (const key of ['apiReadOnlyTip', 'apiLimitBody', 'aiCodeDesc', 'aiCodeWarn3', 'aiCodeErrToolDenied']) {
    ok(!staleRe.test(val(setZh, key)), `settings.${key} 不再宣称 AI 只能新建/永不删除`);
  }
  // 正向断言：准确表述必须出现（用肯定式句式，避免旧文案「不能删除或修改」里的字样假绿）
  const pw = val(guideZh, 'pwAiCodeBody');
  ok(/可.{0,30}新建.{0,30}(修改|删除)|新建、修改|新建、修改、删除/.test(pw) && !/只能新建/.test(pw),
    'guide.pwAiCodeBody 肯定式写明 AI 可新建/修改/删除');
  ok(/确认票|一次性确认/.test(pw), 'guide.pwAiCodeBody 写明删除类需人的确定性确认票');
  ok(/(不能|无法)切换数据库/.test(pw), 'guide.pwAiCodeBody 保留「不能切换数据库」真实边界');
  const w3 = val(setZh, 'aiCodeWarn3');
  ok(/(可|能).{0,20}(修改|删除)|新建、修改/.test(w3) && !/只对「新建文档」生效/.test(w3),
    'settings.aiCodeWarn3 肯定式写明 AI 可修改/删除');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 本节口径反转：用户要求「写作工具栏改为换行，取消横滚」。
 *   Beta.469 的 flex:none + min-width:auto + width:max-content 是为「单行横滚」服务的 —— 按内容撑开、父级再窄也不换行；
 *   换行方案必须让子工具栏可收缩（flex:1 + min-width:0），故断言反转为「可收缩 + 不锁内容宽」，overflow:visible 保留。 */
section('6. 沉浸胶囊子工具栏：可收缩以触发换行（Beta.477 反转 Beta.469）');
{
  const css = read('src/styles/base.css');
  const m = css.match(/\.app-shell\.immersive \.editor-bar \.editor-toolbar\s*\{([^}]*)\}/);
  ok(!!m, '沉浸态 editor-toolbar 覆盖规则存在');
  const b = m ? m[1] : '';
  ok(/flex:\s*1/.test(b) && !/flex:\s*none/.test(b), 'flex:1 可收缩 —— 父级限宽后按钮才会换行（Beta.477）');
  ok(/min-width:\s*0/.test(b), 'min-width:0 —— 允许收缩到内容宽以下，否则撑破胶囊（Beta.477）');
  ok(!/width:\s*max-content/.test(b), 'width:max-content 已撤销 —— 固定内容宽永不换行（Beta.477）');
  ok(/overflow:\s*visible/.test(b), 'overflow:visible 不裁按钮（Beta.464 保留）');
}

section('7. 护栏：AI 实际读取的工具描述未被误改（仍准确）');
{
  const sysZh = read('electron/i18n/parts/sys.zh-CN.js');
  ok(/mcpDescUpdatePost:\s*'[^']*修改/.test(sysZh), 'mcpDescUpdatePost 仍描述「修改」能力');
  ok(/mcpDescDeletePost:\s*'[^']*删除/.test(sysZh), 'mcpDescDeletePost 仍描述「删除」能力');
  ok(/mcpDescDeletePost:\s*'[^']*全权调试/.test(sysZh), 'mcpDescDeletePost 仍标注「全权调试不豁免」');
}

done();
