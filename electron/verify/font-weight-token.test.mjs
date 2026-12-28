/**
 * 字重 token 单一来源契约（Beta.337 新增，补全 Step 5 / T3）。
 *
 * 【为什么要有这一场】
 *   之前字重令牌 `--fw-normal/medium/semibold/bold` 已定义在 themes.css 的 :root，
 *   但全站 70 处仍写死 `font-weight: 600` 这类字面量 —— 令牌形同虚设，
 *   且「改一处字重」无法全局生效。
 *
 *   本测试把约定钉死：源码里除两处**物理上无法用 var()** 的特例外，
 *   不得再出现 `font-weight: <数字>` 字面量；所有字重必须走 `--fw-*`。
 *
 * 【两处合法例外（不是漏改，是改不了）】
 *   1. themes.css 注释里那句「Beta.337 之前 StatCards 有一处 font-weight: 800」——
 *      是说明文字，不是 CSS 声明，不能改为 var()。
 *   2. electron/services/export-text.js 的导出 HTML 模板 `.card .idx` 那行——
 *      导出物是**独立静态文档**，不继承应用 :root，var(--fw-*) 会解析失败，
 *      必须保留字面量 600。
 */

import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

section('字重 token 定义与取值');

const themes = read('src/styles/themes.css');
const rootBlocks = [...themes.matchAll(/:root[^{]*\{([\s\S]*?)\n\}/g)].map((m) => m[1]);
const inRoot = (decl) => rootBlocks.some((b) => new RegExp(`${decl}:`).test(b));

for (const [tok, val] of [
  ['--fw-normal', 400],
  ['--fw-medium', 500],
  ['--fw-semibold', 600],
  ['--fw-bold', 700],
]) {
  ok(inRoot(tok), `字重 token ${tok} 定义在 :root（全站任意选择器可用）`);
  ok(new RegExp(`${tok}:\\s*${val}`).test(themes), `${tok} = ${val}`);
}

section('源码字重字面量清零（除物理例外）');

function walk(dir, exts, base, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    const rel = path.join(base, e.name);
    if (e.isDirectory()) walk(full, exts, rel, out);
    else if (exts.includes(path.extname(e.name))) out.push(rel);
  }
  return out;
}

const files = [
  ...walk(path.join(root, 'src'), ['.vue', '.css'], 'src'),
  ...walk(path.join(root, 'electron'), ['.js'], 'electron'),
].filter((f) => !f.includes(path.join('electron', 'verify'))); // 测试目录不审查

const litPat = /font-weight:\s*\d+/;
const varPat = /var\(--fw-/;
let literalCount = 0;
let varUses = 0;
const offenders = [];

for (const f of files) {
  const rel = f.replace(/\\/g, '/');
  const lines = read(f).split('\n');
  lines.forEach((line, i) => {
    if (varPat.test(line)) varUses++;
    if (!litPat.test(line)) return;
    const isComment = rel.endsWith('themes.css') && line.includes('Beta.337 之前 StatCards');
    const isExportTemplate = rel.endsWith('export-text.js') && line.includes('.card .idx');
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash） · Beta.544 · 独立页面例外：lan-web.js 的 PAGE_CSS 是发给外部浏览器单独渲染的静态资源，不加载主题 tokens.css，字面量 600 无法替换 var(--fw-*)，已改用页面内自定义属性 --lw-fw-semibold 单一来源；本豁免只认该文件 */
    const isLanWeb = rel.endsWith('electron/services/lan-web.js') && line.includes('font-weight:');
    if (isComment || isExportTemplate || isLanWeb) return;
    literalCount++;
    if (offenders.length < 10) offenders.push(`${rel}:${i + 1}`);
  });
}

ok(
  literalCount === 0,
  `★ 除导出模板/注释外，源码无 font-weight 字面量（残留 ${literalCount}${offenders.length ? '：' + offenders.join(', ') : ''}）`
);
ok(varUses > 0, `字重 token 已被实际使用（${varUses} 处 var(--fw-*)）`);

done();
