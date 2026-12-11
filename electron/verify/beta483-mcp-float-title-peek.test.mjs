/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.483 · 本契约文件：MCP 浮窗标题改 MCP连接器 + 状态栏贴顶 */
/**
 * Beta.483 · 用户两项 MCP 浮窗诉求：
 *  ① 浮窗标题「MCP 工作过程」改为「MCP连接器」（12 语）；
 *  ② 模型接入状态栏（身份卡 mcp-peer）贴顶：日志滚动时不随内容滚走，始终可见接入方与模型。
 *
 * 概念对齐（concept-web-align）：Sticky Header —— position:sticky + top:0 让元素在滚动容器内钉在顶部，
 *   必须给 z-index 防止后续兄弟盖住，且需有不透明/半透明背景兜底。
 *   来源：https://codefronts.com/layouts/css-sticky-elements/css-sticky-header-on-scroll-example
 *
 * 单一来源：标题走 tools.mcpFloatTitle（浮窗 #title 槽），日志区小标题 mcpLogTitle 不动（语义不同）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const section = t => console.log('\n== ' + t + ' ==');

section('1. 浮窗标题文案 = MCP连接器（12 语）');
const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
for (const l of langs) {
  const s = read(`src/i18n/parts/tools.${l}.js`);
  const m = /mcpFloatTitle:\s*'([^']*)'/.exec(s);
  ok(Boolean(m) && !/工作过程|工作記錄|Job|Process|作業記録|작업/.test(m ? m[1] : ''),
    `${l}: mcpFloatTitle 不再含「工作过程」（当前 ${m ? m[1] : 'MISSING'}）`);
}
const cn = /mcpFloatTitle:\s*'([^']*)'/.exec(read('src/i18n/parts/tools.zh-CN.js'));
ok(cn && cn[1] === 'MCP连接器', '★ 简体 = MCP连接器');
const tw = /mcpFloatTitle:\s*'([^']*)'/.exec(read('src/i18n/parts/tools.zh-TW.js'));
ok(tw && tw[1] === 'MCP連接器', '★ 繁体 = MCP連接器（机械转写）');

section('2. 日志区小标题不受影响（语义不同）');
const logTitle = /mcpLogTitle:\s*'([^']*)'/.exec(read('src/i18n/parts/tools.zh-CN.js'));
ok(logTitle && /工作记录|工作記錄/.test(logTitle[1]), 'mcpLogTitle 保持「工作记录」不变');

section('3. 状态栏贴顶（sticky）');
const css = strip(read('src/components/McpWorkFloat.vue'));
const peer = /\.mcp-peer\s*\{([\s\S]*?)\}/.exec(css);
ok(Boolean(peer), '.mcp-peer 规则存在');
const body = peer ? peer[1] : '';
ok(/position:\s*sticky/.test(body), '★ mcp-peer 加 position:sticky（日志滚动时贴顶不滚走）');
ok(/top:\s*0/.test(body), '★ sticky top:0');
ok(/z-index:/.test(body), '★ 有 z-index 防止被日志行盖住');
ok(/background:/.test(body), '★ 有背景兜底（sticky 元素需不透明背景，否则文字被透出）');

section('4. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R483 = \[/.test(ledger), 'R483 段清单存在');
ok(/\.\.\.R482,\s*\.\.\.R483/.test(ledger), 'R483 并入 LEDGER');
ok(/beta483-mcp-float-title-peek\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
