/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 改写契约：旧网站导出与 MCP 主题参数（theme-tokens.js）已删除，本契约只保留仍生效的「themes.css 纳入打包」根因防线与台账登记 */
/**
 * Beta.488 契约（Beta.538 收敛版）：themes.css 纳入打包（旧 theme-tokens.js 读取降级断言
 * 随 Beta.538 删除 MCP get_theme_tokens / 主题 token 模块而移除，不再守已不存在的文件）。
 *
 * 保留的根本防线：
 *   ① package.json 的 electron-builder build.files 必须包含 src/styles/themes.css
 *      （asar 下模板与样式资源才能被打包读取）；
 *   ② asar 保持启用，不靠整体关 asar 绕过；
 *   ③ 源文件存在于仓库（打包前置）。
 */
import { readFileSync, existsSync } from 'node:fs';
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

section('1. 构建配置纳入 themes.css（根治）');
const pkg = JSON.parse(read('package.json'));
const files = (pkg.build && pkg.build.files) || [];
ok(files.includes('src/styles/themes.css'), '★ build.files 含 src/styles/themes.css');
ok(!files.some(f => f === '!src/**/*'), '没有排除 src 的反向规则把主题排除');
ok(pkg.build && pkg.build.asar === true, 'asar 仍启用（只补单个文件，不整体关 asar）');

section('2. 源文件存在（打包前置）');
ok(existsSync(path.join(ROOT, 'src/styles/themes.css')), 'src/styles/themes.css 存在于仓库');

section('3. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R488 = \[/.test(ledger), 'R488 段清单存在');
ok(/\.\.\.R488\b/.test(ledger), 'R488 并入 LEDGER');
ok(/beta488-theme-css-packed\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
