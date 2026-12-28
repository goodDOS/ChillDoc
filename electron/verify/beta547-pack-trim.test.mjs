/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.547 · 新建契约：打包产物裁剪无必要文件（白名单 + 排除 + 精确解包 + 原生语言包裁剪），并固化为项目规矩。
 * 概念对齐（electron-builder 官方《Application Contents》https://www.electron.build/docs/contents/）：
 *   files 白名单模式决定 asar 内容；package.json 与生产 node_modules 默认总被纳入，
 *   但 files 中所有 `!` 排除模式同样作用于 node_modules（getNodeModuleFileMatcher）；
 *   electronLanguages 精确控制 win-unpacked/locales/*.pak 的保留集合；
 *   asarUnpack 决定 app.asar.unpacked 解包范围（本项目仅 sql-wasm.wasm 需从归档外读 wasmBinary）。
 * 据此决策：不打包 devDependencies / 测试 / 验收清单 / 私有规矩 / 种子数据 / sourcemap / 依赖文档，
 * 不把 sql.js 的 debug/asm/worker/zip 变体与配置文件整包解包，只保留运行时真正读取的 4 个文件。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);
const { Minimatch } = require('minimatch');

const pkg = JSON.parse(read('package.json'));
const build = pkg.build || {};
const files = build.files || [];

/** 按 electron-builder out/util/filter.js 的 minimatchAll 顺序语义模拟过滤 */
function included(rel, patterns) {
  let match = false;
  for (const p of patterns) {
    const m = new Minimatch(p, { dot: true });
    if (match !== m.negate) continue;
    match = m.match(rel, false);
  }
  return match;
}

section('1. files 白名单：运行时必需项一个不少，开发/私有产物一个不进');
{
  const required = ['electron/**/*', 'dist/**/*', 'shared/**/*', 'src/styles/themes.css', 'package.json'];
  for (const p of required) ok(files.includes(p), `★ 白名单含运行时必需项：${p}`);
  ok(files.includes('!electron/verify/**'), '★ 排除 electron/verify 契约测试');

  const excludes = [
    '!**/*.map',
    '!node_modules/**/*.md',
    '!node_modules/sql.js/dist/!(sql-wasm.js|sql-wasm.wasm)',
    '!node_modules/sql.js/.*',
    '!node_modules/sql.js/.devcontainer/**',
    '!node_modules/sql.js/*.svg',
    '!node_modules/sql.js/AUTHORS',
    '!node_modules/sql.js/eslint.config.cjs'
  ];
  for (const p of excludes) ok(files.includes(p), `★ 含裁剪排除规则：${p}`);

  /* 主应用 matcher 按 files 原始顺序应用包含与排除（verify 目录排除紧跟 electron 通配包含） */
  const appPatterns = files;
  for (const rel of ['electron/main.js', 'electron/services/pack-protect.js', 'dist/index.html', 'shared/doc-code-rules.json', 'src/styles/themes.css', 'package.json']) {
    ok(included(rel, appPatterns), `★ 运行时文件被纳入：${rel}`);
  }
  for (const rel of ['electron/verify/beta547-pack-trim.test.mjs', '验收清单-CloseBook.546-迁移包整包加密与工具栏折叠及源码视图.md', '.codebuddy/rules/delivery-process/RULE.mdc', 'seed-data/x.db', 'release-private.pem', 'src/pages/PostView.vue']) {
    ok(!included(rel, appPatterns), `★ 无必要/私有文件不入包：${rel}`);
  }
}

section('2. node_modules 裁剪：sql.js 只留运行时 4 个文件，其余 22 MB 变体全裁');
{
  /* electron-builder getNodeModuleFileMatcher 只取 files 中的 `!` 排除模式，前置 **\/* */
  const nmPatterns = ['**/*', ...files.filter(p => p.startsWith('!'))];
  const keep = [
    'node_modules/sql.js/package.json',
    'node_modules/sql.js/LICENSE',
    'node_modules/sql.js/dist/sql-wasm.js',
    'node_modules/sql.js/dist/sql-wasm.wasm',
    'node_modules/sanitize-html/index.js'
  ];
  for (const rel of keep) ok(included(rel, nmPatterns), `★ 运行时依赖文件被保留：${rel}`);

  const drop = [
    'node_modules/sql.js/dist/sql-asm-debug.js',
    'node_modules/sql.js/dist/worker.sql-asm-debug.js',
    'node_modules/sql.js/dist/sql-asm-memory-growth.js',
    'node_modules/sql.js/dist/sql-wasm-debug.wasm',
    'node_modules/sql.js/dist/sql-wasm-browser.wasm',
    'node_modules/sql.js/dist/sqljs-all.zip',
    'node_modules/sql.js/dist/sqljs-wasm.zip',
    'node_modules/sql.js/.devcontainer/Dockerfile',
    'node_modules/sql.js/.eslintrc.js',
    'node_modules/sql.js/CONTRIBUTING.md',
    'node_modules/sql.js/logo.svg',
    'node_modules/sql.js/AUTHORS',
    'node_modules/sql.js/eslint.config.cjs',
    'node_modules/sanitize-html/README.md',
    'node_modules/postcss/lib/postcss.js.map'
  ];
  for (const rel of drop) ok(!included(rel, nmPatterns), `★ 无必要依赖文件已裁剪：${rel}`);
}

section('3. asarUnpack 精确化：只解包 wasmBinary，不整包解出 sql.js');
{
  const unpack = build.asarUnpack || [];
  ok(build.asar === true, '★ asar:true 保持（exe 内头哈希校验对象）');
  ok(unpack.length === 1 && unpack[0] === 'node_modules/sql.js/dist/sql-wasm.wasm', '★ asarUnpack 仅保留 sql-wasm.wasm');
  ok(!unpack.some(p => /sql\.js\/\*\*/.test(p)), '★ 不再整包解包 node_modules/sql.js');

  const core = read('electron/db/core.js');
  ok(/require\.resolve\('sql\.js\/dist\/sql-wasm\.wasm'\)/.test(core), '★ 运行时通过 require.resolve 定位 sql-wasm.wasm');
  ok(/wasmBinary:\s*fs\.readFileSync\(resolveWasm\(\)\)/.test(core), '★ 以 wasmBinary 读入，无需 sql.js 其它 dist 变体');
  const sqlPkg = JSON.parse(read('node_modules/sql.js/package.json'));
  ok(sqlPkg.main === './dist/sql-wasm.js', '★ sql.js 主入口即保留的 sql-wasm.js');
}

section('4. electronLanguages：原生语言包只留应用实际覆盖的语言');
{
  const langs = build.electronLanguages;
  ok(Array.isArray(langs) && langs.length > 0, '★ 配置 electronLanguages 裁剪 Chromium locales');
  ok(langs.includes('zh-CN') && langs.includes('en-US'), '★ 保留简体中文与英文兜底');
  ok(langs.includes('zh-TW'), '★ 保留繁体中文（与 12 语 i18n 一致）');
  const parts = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^post\.[^.]+\.js$/.test(f));
  ok(parts.length === 12, `★ 应用 12 语仍在 asar 内（${parts.length} 个 post 域文件），不依赖 Chromium locales`);
}

section('5. 裁剪不破坏三层防篡改、产物空间与打包流程');
{
  const afterPack = read('scripts/afterPack.js');
  const buildScript = read('scripts/build-win-unpacked.mjs');
  ok(/EnableEmbeddedAsarIntegrityValidation\]: true/.test(afterPack), '★ asar 头哈希 fuse 未因裁剪关闭');
  ok(/OnlyLoadAppFromAsar\]: true/.test(afterPack), '★ OnlyLoadAppFromAsar fuse 未关闭');
  ok(/writeManifest\(unpackedDir, version\)/.test(afterPack), '★ unpacked 签名清单仍生成（现仅覆盖 wasm）');
  ok(/fs\.copyFileSync\(zipPath, distZip\)/.test(buildScript), '★ 产物空间复制规矩保留');
  ok(/generateCardForPack\(/.test(buildScript), '★ 下载卡片随打包生成保留');
  ok(/zip 校验通过/.test(buildScript), '★ zip 完整性校验保留');
  ok(/^\s*"pack": "node scripts\/build-win-unpacked\.mjs",/m.test(read('package.json')), '★ 打包入口仍为 npm run pack');
}

section('6. 打包前门禁脚本齐备且繁体转义根因已修');
{
  const s = pkg.scripts || {};
  ok(s['i18n:sync:dry'] === 'node scripts/gen-zhtw.mjs', '★ package.json 挂 i18n:sync:dry（打包流程 SOP 可执行）');
  ok(s['i18n:sync'] === 'node scripts/gen-zhtw.mjs --write', '★ package.json 挂 i18n:sync');
  const gen = read('scripts/gen-zhtw.mjs');
  const line = gen.split('\n').find(l => l.startsWith('const literal ='));
  ok(/replace\(\/\\\\\/g, '\\\\\\\\'\)\.replace\(\/'\/g, "\\\\'"\)/.test(line || ''), '★ literal() 先转义反斜杠再转义单引号（不生成双反斜杠）');
}

done();
