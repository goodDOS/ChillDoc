/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · 本契约文件：themes.css 纳入打包 + 读取失败降级 */
/**
 * Beta.488 · 用户实测阻断：get_theme_tokens 在打包产物里报
 *   ENOENT src\styles\themes.css not found in ...app.asar
 *
 * 根因：runtime 从 `src/styles/themes.css` 读主题（theme-tokens.js:31 CSS_PATH），
 *   但 package.json 的 electron-builder `build.files` 只含 electron/dist/shared/package.json，
 *   未把 src/styles/themes.css 打进 asar ⇒ 打包后必然 ENOENT，9 套主题全不可用。
 *
 * 修复（双保险，符合报告建议）：
 *   ① 构建配置把 src/styles/themes.css 纳入 files（根治，asar 内可读）；
 *   ② 读取失败降级返回内置最小 token 集（防未来再漏，主题功能至少不整块崩）。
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

section('2. 读取失败降级（防未来再漏）');
const tt = strip(read('electron/services/theme-tokens.js'));
const all = /function allThemes\(\)\s*\{([\s\S]*?)\n\}/.exec(tt);
const body = all ? all[1] : '';
ok(/try\s*\{/.test(body), '★ allThemes 对 readFileSync 包 try（捕获 ENOENT）');
ok(/catch/.test(body), 'allThemes 有 catch 分支');
ok(/FALLBACK|fallback|DEFAULT_TOKENS|内置|降级/.test(body) || /FALLBACK_TOKENS/.test(tt), '★ 读取失败返回内置默认 token（不是直接抛 ENOENT）');
// 默认 token 至少覆盖核心色，导出的 theme.css 才有可用值
ok(/--bg/.test(tt) && /--text/.test(tt) && /--accent/.test(tt), '内置 token 覆盖核心色（--bg/--text/--accent）');

section('3. 正常路径不变');
ok(/fs\.readFileSync\(CSS_PATH, 'utf8'\)/.test(tt), '正常路径仍从 CSS_PATH 读取');
ok(/throw new Error\(i18n\.t\('sys\.mcpThemeNoCss'\)\)/.test(tt), '文件可读但解析空时仍抛 mcpThemeNoCss（fail closed 保留）');

section('4. 源文件存在（打包前置）');
ok(existsSync(path.join(ROOT, 'src/styles/themes.css')), 'src/styles/themes.css 存在于仓库');

section('5. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R488 = \[/.test(ledger), 'R488 段清单存在');
ok(/\.\.\.R487,\s*\.\.\.R488/.test(ledger), 'R488 并入 LEDGER');
ok(/beta488-theme-css-packed\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
