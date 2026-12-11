/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 新建契约：AI 可主动读取主题库样式参数（网站导出用）。
 *
 * 【守住的五件事】
 *   ① 单一来源：主题 key 与 token 全部从 themes.css 现场解析，不手抄主题名；
 *   ② 免码只读：get_theme_tokens 在 READ_ONLY，schema 不含 code，绝不写库；
 *   ③ 按需三档：list→get→css，避免一次把 9 套上百 token 倒给 AI（省 token）；
 *   ④ fail closed：未知主题/未知 token/读不到 CSS 一律报错，不返回空表让 AI 猜；
 *   ⑤ 提示词打通：网站导出交接提示词引导 AI 自己调工具，白名单从 site-export 派生。
 *
 * 运行：node electron/verify/beta457-theme-tokens.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ok, section, done } from './_harness.mjs';

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 契约从磁盘派生权威源，不写死主题清单
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const tt = require(path.join(ROOT, 'electron/services/theme-tokens.js'));
const siteExport = require(path.join(ROOT, 'electron/services/site-export.js'));
const prompt = require(path.join(ROOT, 'electron/services/site-export-prompt.js'));
const { TOOLS, TOOL_MAP, READ_ONLY } = require(path.join(ROOT, 'electron/api/tools.js'));

section('1. 单一来源：主题与 token 从 CSS 派生');
{
  const css = read('src/styles/themes.css');
  /* 权威源：严格形如 [data-theme='X'] 的块头，排除 [data-theme='wire'] .card 这类元素级覆盖 */
  const fromCss = [...new Set([...css.matchAll(/^\[data-theme\s*=\s*['"]([\w-]+)['"]\]\s*(?:,|\{)/gm)].map(m => m[1]))];
  const listed = tt.list().themes.map(t => t.key);
  ok(fromCss.length >= 9, `CSS 里解析到 ${fromCss.length} 套主题`);
  ok(listed.length === fromCss.length && listed.every(k => fromCss.includes(k)), `★ 工具主题集合 ≡ CSS 权威源（实得 ${listed.join(',')}）`);

  const src = read('electron/services/theme-tokens.js');
  ok(!/THEME_KEYS\s*=\s*\[/.test(src), '★ 源码没有手抄主题清单（新增/删除主题自动生效）');
  ok(src.includes('src/styles/themes.css'), '路径指向 CSS 权威源');
  ok(!/--tp-/.test(JSON.stringify(tt.get('light').css)), '★ 预览卡虚构示意色 --tp-* 未混进主题参数');
}

section('2. 三档读取与 fail closed');
{
  const list = tt.list();
  ok(list.themes.every(t => t.tokenCount > 20 && t.preview['--accent']), 'list 给主题 key、token 数与关键色，不倒全量');
  ok(list.exportWhitelist.length === 8, 'list 带出网站导出的 8 项白名单');
  ok(/mode:\s*"get"/.test(list.next), 'list 明确告诉 AI 下一步怎么取');

  const full = tt.get('dark');
  ok(full.count > 50 && full.css['--bg'] === '#101216', 'get 取到 dark 真实 CSS 变量值');
  ok(full.cssText.startsWith(':root {') && full.cssText.includes('--accent:'), 'css 形态可直接粘贴到网站');
  const part = tt.get('dark', ['--bg', '--accent']);
  ok(Object.keys(part.css).length === 2, 'keys 过滤按需返回（省 token）');
  ok(tt.cssText('wire').cssText.includes('--bg:'), 'css 档只给文本');

  let threw = 0;
  /* 断言只查参数值，不查中文措辞：错误文案走 i18n，12 语都能报出主题名/token 名。 */
  try { tt.get('no-such-theme'); } catch (e) { threw += /no-such-theme/.test(e.message) ? 1 : 0; }
  try { tt.get('light', ['--no-such-token']); } catch (e) { threw += /--no-such-token/.test(e.message) ? 1 : 0; }
  ok(threw === 2, '★ 未知主题 / 未知 token 都报错，不让 AI 误以为「没有这个东西」');
}

section('3. DTCG 交换形状（$value/$type，按名字判类型不猜值）');
{
  const g = tt.get('light');
  const bg = g.dtcg.color && g.dtcg.color['--bg'];
  ok(bg && bg.$type === 'color' && bg.$value === g.css['--bg'], '颜色 token 有 $value/$type 且值同源');
  ok(g.dtcg.dimension && g.dtcg.dimension['--radius'], '字号/圆角归入 dimension');
  ok(g.dtcg.fontFamily && g.dtcg.fontFamily['--font-ui'], '字体族归入 fontFamily');
  ok(g.dtcg.number && g.dtcg.number['--z-toast'], '层级归入 number');
  const alias = Object.entries(g.css).find(([, v]) => /^var\(--[\w-]+\)$/.test(v));
  if (alias) {
    const group = Object.values(g.dtcg).find(o => o[alias[0]]);
    ok(group && group[alias[0]].$value.startsWith('{--'), '★ 纯 var() 引用转成 DTCG 花括号别名');
    ok(g.aliases[alias[0]] && g.aliases[alias[0]].length, 'alias 表列出被引用变量');
  } else {
    ok(false, '★ CSS 里应有纯 var() 引用可供别名测试');
  }
}

section('4. MCP 注册：只读、免码、无副作用');
{
  const t = TOOLS.find(x => x.name === 'get_theme_tokens');
  ok(!!t && TOOL_MAP.get('get_theme_tokens') === t, 'get_theme_tokens 已注册到白名单');
  ok(READ_ONLY.has('get_theme_tokens'), '★ 在只读集合（不凭操作码）');
  ok(!('code' in t.inputSchema.properties), '★ schema 没有 code 字段（读主题不该要写权限）');
  ok(t.inputSchema.properties.mode.enum.join(',') === 'list,get,css', '三档模式写进 schema，AI 不必猜参数');
  ok(t.run({ mode: 'list' }).themes.length === tt.list().themes.length, 'run 走同一份解析实现');
  let bad = 0;
  try { t.run({ mode: 'explode' }); } catch (e) { bad = /list/.test(e.message) ? 1 : 0; }
  ok(bad === 1, '非法 mode 明确报错');
  const dispatch = require(path.join(ROOT, 'electron/api/mcp.js'));
  ok(typeof dispatch.dispatch === 'function', 'MCP 分发器可加载（工具已接入真实协议面）');
}

section('5. 网站导出交接提示词打通');
{
  const text = prompt.buildHandoffPrompt(
    { cfg: {}, scope: 'all' },
    { docs: [], labels: { lang: 'zh-CN' }, themeTokens: { '--bg': '#fff' } }
  );
  ok(text.includes('get_theme_tokens'), '★ 提示词引导 AI 主动读主题库，而不是用 8 个 token 猜全貌');
  ok(text.includes('mode: "css"') && text.includes('mode: "list"'), '提示词写清三档调用方式');
  ok(!text.includes('改动追溯'), '源码注释没有漏进给 AI 的提示词');
  const white = text.split('\n').find(l => l.includes('Skin token authority'));
  ok(white && siteExport.THEME_TOKEN_KEYS.every(k => white.includes(k)), '★ 核心预览键从 site-export.js 派生');
  /* 3b 节也有一份白名单说明。第一版契约只查第 4 节，活性变异把 3b 改回手抄竟全绿 ——
   * 「同一事实在提示词里出现两次」也必须两处都派生，否则改皮肤时必分叉。 */
  const s3b = text.split('## 3b.')[1].split('## 4.')[0];
  ok(siteExport.THEME_TOKEN_KEYS.every(k => s3b.includes(k)), '★ 3b 节的白名单同样来自权威源（不是第二份手抄）');
  const promptSrc = read('electron/services/site-export-prompt.js');
  ok((promptSrc.match(/\$\{THEME_TOKEN_KEYS\.join\(' '\)}/g) || []).length >= 2, '★ 提示词两处白名单都走派生表达式');
  const noTokens = prompt.buildHandoffPrompt({ cfg: {}, scope: 'all' }, { docs: [], labels: {} });
  ok(noTokens.includes('get_theme_tokens'), '没拿到 UI token 时仍引导读主题库（不依赖 UI 先跑）');
}

section('6. 12 语文案齐全');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
  const keys = ['mcpDescThemeTokens', 'mcpArgThemeMode', 'mcpArgThemeName', 'mcpArgThemeKeys', 'mcpThemeBadMode'];
  let miss = 0;
  for (const l of langs) {
    const m = require(path.join(ROOT, `electron/i18n/parts/sys.${l}.js`));
    const d = m.default || m;
    for (const k of keys) if (typeof d[k] !== 'string' || !d[k]) { miss++; console.log('  缺', l, k); }
  }
  ok(miss === 0, `★ 12 语 × 5 键齐全（缺 ${miss}）`);
}

section('7. 活性变异：给判据喂坏输入必须抓红');
{
  /* ① 预览卡虚构色：直接喂给 parseDecls，过滤分支必须真的执行 */
  const decls = tt.parseDecls('--bg:#fff; --tp-light-card:#e9ecf0; --accent:#123;');
  ok(decls['--bg'] === '#fff' && decls['--accent'] === '#123' && !('--tp-light-card' in decls), '★ 假装漏进 --tp-* 会被过滤掉');
  /* ② 元素级覆盖不能算主题：选择器严格匹配 */
  ok(tt.themeKeyOf("[data-theme='wire'] .card") === '' && tt.themeKeyOf("[data-theme='dark']") === 'dark', '★ 元素级覆盖不会被误认成新主题');
  /* ③ 类型按名字判，不按值猜 */
  ok(tt.typeOf('--bg') === 'color' && tt.typeOf('--radius') === 'dimension' && tt.typeOf('--fw-bold') === 'fontWeight', '★ 命名约定映射生效（不是从 #hex 猜颜色）');
  /* ④ 复合 var() 不该被伪造成 DTCG 引用 */
  const g = tt.get('light');
  const complex = Object.entries(g.unmapped).find(([, v]) => v.includes('var(') && !/^var\(--[\w-]+\)$/.test(v));
  ok(!!complex && !complex[1].startsWith('{'), '★ rgb(from var(...)) 之类复合式保留原值进 unmapped，不伪造 DTCG 别名');
  /* ⑤ 白名单若被复制成硬编码，第 5 节断言会红：这里再验一次两处同源 */
  ok(JSON.stringify(tt.list().exportWhitelist) === JSON.stringify(siteExport.THEME_TOKEN_KEYS), '★ 白名单与 buildSite 内联集合逐项相同');
}

done();
