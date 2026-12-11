/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.496 · 新建契约：i18n 引用完整性——补 cardMcpTitle 裸 key + 全仓静态 t() 引用门禁。
 *
 * 【联网对齐概念】i18n 缺键回退（vue-i18n 官方 Fallbacking 文档）：所有语言都查不到 key 时，
 *   翻译函数返回 key 字面量本身（本项目 src/i18n/index.js t() 的 `if (v === undefined) return key`）。
 *   标准是 missing handler 告警或完整性门禁拦截，绝不能让裸 key 出现在界面。
 *
 * 【本轮根因】工具卡 titleKey='tools.cardMcpTitle'（Beta.470 引入），但 12 语字典从未定义该 key，
 *   descKey='tools.cardMcpDesc' 有定义故副标题正常 → 标题栏/卡片标题裸显示 tools.cardMcpTitle。
 *   现有 i18n-completeness 只校验「已定义键三语一致」，不校验「源码引用的键是否存在」——方向盲区。
 *
 * 【根治门禁】扫描全仓静态 t('domain.key') 字面量引用，断言每个 key 在 zh-CN 字典存在；
 *   智能排除动态拼接前缀（key 以 _ 结尾，如 tools.mcpEntity_ + 变量）。
 *
 * 运行：node electron/verify/beta496-i18n-ref-integrity.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

const load = async p => (await import(pathToFileURL(p).href)).default;

/* ============ 1. cardMcpTitle 12 语齐全且非裸 key ============ */
section('1. cardMcpTitle 12 语齐全');
{
  const langs = fs.readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[a-zA-Z-]+\.js$/.test(f))
    .map(f => f.match(/^tools\.([a-zA-Z-]+)\.js$/)[1]);
  ok(langs.length === 12, `tools 域 12 语文件齐全（实得 ${langs.length}）`);
  let missing = [];
  let bare = [];
  for (const l of langs) {
    const d = await load(path.join(ROOT, `src/i18n/parts/tools.${l}.js`));
    if (typeof d.cardMcpTitle !== 'string' || !d.cardMcpTitle.trim()) missing.push(l);
    else if (d.cardMcpTitle === 'tools.cardMcpTitle' || d.cardMcpTitle.startsWith('tools.')) bare.push(l);
  }
  ok(missing.length === 0, '★ cardMcpTitle 12 语全部定义' + (missing.length ? ' → 缺 ' + missing.join(',') : ''));
  ok(bare.length === 0, '★ cardMcpTitle 12 语值均非裸 key' + (bare.length ? ' → ' + bare.join(',') : ''));
  const cn = await load(path.join(ROOT, 'src/i18n/parts/tools.zh-CN.js'));
  ok(cn.cardMcpTitle === 'MCP 本地接口', '★ 简体中文字案 = 「MCP 本地接口」（Beta.470 验收口径）');
}

/* ============ 2. 工具卡 titleKey / descKey 全部有定义 ============ */
section('2. 工具卡引用 key 全部有定义');
{
  const toolsSrc = read('src/pages/ToolsPage.vue');
  const cn = await load(path.join(ROOT, 'src/i18n/parts/tools.zh-CN.js'));
  const refKeys = [...toolsSrc.matchAll(/(?:titleKey|descKey):\s*'tools\.([A-Za-z0-9_]+)'/g)].map(m => m[1]);
  ok(refKeys.length >= 4, `工具卡 titleKey/descKey 引用 ${refKeys.length} 个`);
  const undef = [...new Set(refKeys)].filter(k => typeof cn[k] !== 'string');
  ok(undef.length === 0, '★ 所有工具卡引用 key 在 zh-CN 有定义' + (undef.length ? ' → ' + undef.join(',') : ''));
}

/* ============ 3. 全仓静态 t() 引用完整性门禁（根治：裸 key 无法再溜上线） ============ */
section('3. 全仓静态 t() 引用完整性门禁');
{
  const gateSrc = read('electron/verify/beta496-i18n-ref-integrity.test.mjs');
  ok(/dynamicPrefix|endsWith\('_'\)|\[_\$?\]/.test(gateSrc), '★ 门禁含动态拼接前缀排除逻辑（避免误报 tools.mcpEntity_）');

  // 汇总 zh-CN 各域字典 key（两侧权威源都扫：渲染层 src/ + 主进程 electron/，与 listI18nTargets 同类教训——漏扫主进程会误报 sys.* 142 处）
  const dict = {};
  for (const base of ['src/i18n/parts', 'electron/i18n/parts']) {
    const dir = path.join(ROOT, base);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const m = f.match(/^([a-zA-Z-]+)\.zh-CN\.js$/);
      if (!m) continue;
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      dict[m[1]] = new Set([
        ...(dict[m[1]] || []),
        ...[...src.matchAll(/^\s{2}([A-Za-z_][A-Za-z0-9_]*)\s*:/gm)].map(x => x[1])
      ]);
    }
  }

  // 递归收集源码
  const walk = (d, out = []) => {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist', 'release'].includes(e.name)) continue;
      const rel = path.join(d, e.name);
      if (e.isDirectory()) walk(rel, out);
      else if (/\.(js|vue)$/.test(e.name)) out.push(rel);
    }
    return out;
  };
  const files = walk('src').concat(walk('electron'));
  const missing = [];
  let total = 0;
  for (const f of files) {
    if (f.includes('i18n/parts/') || f.includes('/verify/')) continue;
    const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return; // 跳过注释行
      for (const m of line.matchAll(/\bt\(\s*'([a-zA-Z_]+\.[A-Za-z0-9_.]+)'/g)) {
        const full = m[1];
        const dot = full.indexOf('.');
        const dom = full.slice(0, dot);
        const rest = full.slice(dot + 1);
        // 动态拼接前缀：末段以 _ 结尾（如 tools.mcpEntity_ + id）
        if (rest.split('.').pop().endsWith('_')) continue;
        total++;
        if (!dict[dom]) { missing.push(`${f}:${i + 1} 域未定义 ${full}`); return; }
        if (!dict[dom].has(rest.split('.')[0])) missing.push(`${f}:${i + 1} ${full}`);
      }
    });
  }
  ok(total > 1000, `扫描静态 t() 引用 ${total} 处（规模足够，非空跑）`);
  ok(missing.length === 0, '★ 全仓静态 t() 引用在 zh-CN 全部有定义' + (missing.length ? ' → 裸 key ' + missing.length + ' 处：' + missing.slice(0, 6).join(' | ') : ''));
}

/* ============ 4. 台账 / 注册 ============ */
section('4. 台账与注册');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  const runTests = read('scripts/run-tests.mjs');
  ok(/496: 'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 496 轮型号');
  ok(/const R496 = \[/.test(ledger), 'R496 段清单存在');
  ok(/\.\.\.R495,[\s\S]{0,80}\.\.\.R496/.test(ledger), 'R496 并入 LEDGER');
  ok(/beta496-i18n-ref-integrity\.test\.mjs/.test(runTests), '契约已注册到 run-tests');
}

done();
