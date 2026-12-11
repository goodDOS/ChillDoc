/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · 本契约文件：MCP 写工具独立 AI 码入参（code 撞名修复） */
/**
 * Beta.489 · 用户实测【高】：save_field 的 code 同时作 AI 码与字段编码。
 *   save_field({code:'tech_area'}) → aiCodeErrWrong（拿字段编码当 AI 码校验）；
 *   把 code 填成 AI 操作码 → 鉴权过，但字段编码被写成 AI 码；再建第二个字段 → errFieldCodeTaken。
 *
 * 同类：save_region / save_category 的 code 是分区/分类短码，同样撞名；
 *   save_tag / ui_navigate / ui_open_post 的 schema 根本没声明 code，AI 按 schema 调用必然鉴权失败。
 *
 * 修复（全局单一来源）：写工具统一支持独立入参 `aiCode`，鉴权优先读它；
 *   - 业务 code 冲突的工具（save_field/save_region/save_category）鉴权**只读 aiCode**，
 *     绝不回落到业务 code（否则又把字段编码当码）；
 *   - 无业务 code 的工具（save_tag、ui_ 系列、update_post 等）兼容 `aiCode || code`（旧客户端不破）。
 *   schema 同步声明 aiCode，做到「按 schema 调用即可成功」。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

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

const tw = strip(read('electron/api/tools-write.js'));
const tools = strip(read('electron/api/tools.js'));

section('1. 鉴权码 helper（单一来源）');
ok(/function authCodeOf\s*\(/.test(tw), '★ tools-write 有 authCodeOf 单一来源');
ok(/aiCode/.test(tw) && /args\.code/.test(tw), 'authCodeOf 兼容 aiCode / code');

section('2. 业务 code 冲突的工具：鉴权只读 aiCode');
// saveField / saveRegion / saveCategory 的 gateFor 不得再传 args.code
const sf = /function saveField\(args, uid\)\s*\{([\s\S]*?)\n\}/.exec(tw);
ok(sf && /gateFor\('save_field', uid, str\(args\.aiCode/.test(sf[1]), '★ save_field 鉴权只读 aiCode（不拿字段编码当码）');
ok(sf && /str\(args\.code, 20\)/.test(sf[1]), '字段编码仍取 args.code（业务参数不被污染）');
const sr = /function saveRegion\(args, uid\)\s*\{([\s\S]*?)\n\}/.exec(tw);
ok(sr && /gateFor\('save_region', uid, str\(args\.aiCode/.test(sr[1]), '★ save_region 鉴权只读 aiCode');
const sc = /function saveCategory\(args, uid\)\s*\{([\s\S]*?)\n\}/.exec(tw);
ok(sc && /gateFor\('save_category', uid, str\(args\.aiCode/.test(sc[1]), '★ save_category 鉴权只读 aiCode');

section('3. schema 与鉴权一致：声明 aiCode');
/* 注意：save_field 的 properties 里也有一个名为 required 的布尔属性，故外层 required 数组要匹配 `required: [` */
for (const [name, re] of [
  ['save_field', /name: 'save_field'[\s\S]*?required: \[/],
  ['save_region', /name: 'save_region'[\s\S]*?required: \[/],
  ['save_category', /name: 'save_category'[\s\S]*?required: \[/],
  ['save_tag', /name: 'save_tag'[\s\S]*?required: \[/],
  ['ui_navigate', /name: 'ui_navigate'[\s\S]*?required: \[/],
  ['ui_open_post', /name: 'ui_open_post'[\s\S]*?required: \[/]
]) {
  const blk = re.exec(tools);
  ok(blk && /aiCode:/.test(blk[0]), `★ ${name} schema 声明 aiCode`);
}
// required 里含 aiCode（按 schema 调用必然成功）
ok(/name: 'save_field'[\s\S]*?required: \[[^\]]*'aiCode'/.test(tools), '★ save_field required 含 aiCode');
ok(/name: 'ui_navigate'[\s\S]*?required: \[[^\]]*'aiCode'/.test(tools), '★ ui_navigate required 含 aiCode');

section('4. 旧客户端兼容（无业务 code 的工具仍认 code）');
ok(/function updatePost\(args, uid\)[\s\S]{0,600}gateFor\('update_post', uid, authCodeOf\(args\)\)/.test(tw), 'update_post 走 authCodeOf（aiCode 优先、code 兜底）');
ok(/function saveTag\(args, uid\)[\s\S]{0,400}authCodeOf\(args\)/.test(tw), 'save_tag 走 authCodeOf');

section('5. i18n：aiCode 入参说明 12 语');
ok(/mcpArgAiCode:/.test(read('electron/i18n/parts/sys.zh-CN.js')), 'sys.zh-CN 有 mcpArgAiCode');
for (const l of ['zh-TW','en','ja','ko','ru','fr','de','is','ar','it','es']) {
  ok(/mcpArgAiCode:/.test(read(`electron/i18n/parts/sys.${l}.js`)), `${l} 有 mcpArgAiCode`);
}

section('6. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R489 = \[/.test(ledger), 'R489 段清单存在');
ok(/\.\.\.R488,\s*\.\.\.R489/.test(ledger), 'R489 并入 LEDGER');
ok(/beta489-mcp-auth-code\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
