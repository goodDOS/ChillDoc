'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题库样式参数的唯一读取入口（给 AI / 网站导出用）
 *
 * 【联网对齐「AI 可读的 design token」】
 *   Design Tokens Community Group《Format Module 2025.10》(tr.designtokens.org/format)
 *   要点：token 是带 $value 的对象；$type 必须显式声明或从 group 继承，工具 MUST NOT 从值猜类型；
 *   别名用 {group.token} 花括号引用或 JSON Pointer。该页面自述 preview draft，不是 W3C 正式标准，
 *   所以本模块只采用它的 $value/$type 交换形状，不对外声称「符合 W3C 标准」。
 *   CSS 自定义属性不在 DTCG 规范内 —— 规范把 CSS 归到「消费/导出层」。据此本模块分两栏输出：
 *   · css —— 原样 CSS 变量，AI 生成网站时可直接粘贴；
 *   · dtcg —— $value/$type 交换形状，供设计工具与 AI 推理；值保持 CSS 原文以便落地。
 *   参考：web.dev《Build agent-friendly websites》—— 结构化、可机读的 token 让 AI 不必截图猜色值。
 *
 * 【单一来源，不手抄】
 *   主题 key 与 token 全部从 src/styles/themes.css 现场解析。CSS 改一处，AI 读到的就是新值。
 *   旧做法是把 9 套主题名抄进 JS，结果删掉 rainblue（Beta.426）后清单仍在；本模块杜绝这种双真相。
 *   --tp-* 是设置页预览卡的虚构示意色（见 themes.css 头部注释），不是主题参数，排除。
 *
 * 【为什么要 mode 三档】
 *   9 套 × 每套上百 token 全量返回会吃掉大量上下文，与「减少 AI 猜测/token 消耗」的目标相反。
 *   list 先看有哪些主题，get 按需取一套，css 只要可粘贴文本。
 */

const fs = require('fs');
const path = require('path');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 用户可见文案走 i18n（electron/ 下禁止中文残留） */
const i18n = require('../i18n');
const siteExport = require('./site-export');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · CSS 权威源路径：相对本文件，不依赖 cwd */
const CSS_PATH = path.resolve(__dirname, '../../src/styles/themes.css');

/** 去掉 /* ... *\/ 注释；CSS 里 -- 值不含注释定界符，逐块剥离是安全的 */
function stripComments(src) {
  return String(src).replace(/\/\*[\s\S]*?\*\//g, '');
}

/** 顶层块切分：选择器 + { 声明 }。themes.css 的主题声明都是平铺的，无嵌套规则。 */
function parseBlocks(src) {
  const css = stripComments(src);
  const out = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const close = css.indexOf('}', open + 1);
    if (close < 0) break;
    out.push({ selector: css.slice(i, open).trim(), body: css.slice(open + 1, close) });
    i = close + 1;
  }
  return out;
}

/** 一个块里的 --name: value; 声明；跨行值（如 --font-ui）按分号收口 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 声明解析：按分号收口跨行值，顺手过滤预览卡虚构色 --tp-*
function parseDecls(body) {
  const out = {};
  const re = /--([A-Za-z][\w-]*)\s*:/g;
  let m;
  while ((m = re.exec(body))) {
    const name = '--' + m[1];
    const start = m.index + m[0].length;
    const semi = body.indexOf(';', start);
    if (semi < 0) break;
    const val = body.slice(start, semi).replace(/\s+/g, ' ').trim();
    if (!name.startsWith('--tp-') && val) out[name] = val;
    re.lastIndex = semi + 1;
  }
  return out;
}

/** 选择器拆逗号后严格匹配 [data-theme='X']；带后代类（如 [data-theme='wire'] .card）不算主题级 token */
function themeKeyOf(selector) {
  for (const part of String(selector).split(',')) {
    const m = /^\[data-theme\s*=\s*['"]([\w-]+)['"]\]$/.exec(part.trim());
    if (m) return m[1];
  }
  return '';
}

/** :root 全局层：所有主题共享的底（含 :root, [data-theme='light'] 这一块） */
function baseOf(blocks) {
  const out = {};
  for (const b of blocks) {
    if (String(b.selector).split(',').some(s => s.trim() === ':root')) Object.assign(out, parseDecls(b.body));
  }
  return out;
}

/** 主题表：base + 各主题覆盖。顺序按 CSS 出现次序，不手抄。 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题表：:root 作底 + 各主题块覆盖，key 全部从 CSS 块头派生
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · 打包缺失 themes.css 的降级默认 token：
 * 用户实测打包产物报 ENOENT（build.files 未含 src/styles/themes.css），9 套主题整块不可用。
 * 这里给出最小可用配色集，读取失败时降级返回一套 default 主题——主题功能至少不崩，
 * 具体值取 light 主题的核心色（与 themes.css 同源语义，不引入第二套设计）。
 * 根治仍靠 build.files 纳入 themes.css（双保险）。 */
const FALLBACK_TOKENS = Object.freeze({
  '--bg': '#f6f7f9',
  '--surface': '#ffffff',
  '--surface-2': '#f0f2f5',
  '--text': '#1f2329',
  '--text-2': '#4e5969',
  '--text-3': '#86909c',
  '--border': '#e5e6eb',
  '--accent': '#3b6df0',
  '--accent-text': '#ffffff',
  '--radius': '10px',
  '--fs-sm': '13px'
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题表：:root 作底 + 各主题块覆盖，key 全部从 CSS 块头派生
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · 读取失败降级（ENOENT → default 主题），不把打包遗漏升级成整块功能不可用 */
function allThemes() {
  let src;
  try {
    src = fs.readFileSync(CSS_PATH, 'utf8');
  } catch (e) {
    const fallback = new Map();
    fallback.set('default', { ...FALLBACK_TOKENS });
    return fallback;
  }
  const blocks = parseBlocks(src);
  const base = baseOf(blocks);
  const map = new Map();
  for (const b of blocks) {
    const key = themeKeyOf(b.selector);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { ...base });
    Object.assign(map.get(key), parseDecls(b.body));
  }
  if (!map.size) throw new Error(i18n.t('sys.mcpThemeNoCss'));
  return map;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · DTCG 类型映射：按**名字约定**判类型（规范禁止从值猜），
 * 规则按「先具体后泛化」排列；映射表是数据，不是散落在逻辑里的 if 特判。 */
const TYPE_RULES = [
  [/^--c-/, 'color'],
  [/^--focus-ring-width$/, 'dimension'],
  [/^--(?:fs-|sp-|tracking-|radius)/, 'dimension'],
  [/^(?:--scrollbar-w|--ctrl-h|--mask-blur)$/, 'dimension'],
  [/^--mask-(?:in|out)$/, 'duration'],
  [/^--font-/, 'fontFamily'],
  [/^--fw-/, 'fontWeight'],
  [/^--z-/, 'number'],
  [/^--shadow/, 'shadow'],
  [/^--(?:bg|surface|border|text|accent|danger|ok|warn|sidebar|titlebar|input|mark|focus-ring|scroll-thumb|btn-ghost-hover)/, 'color']
];

function typeOf(name) {
  for (const [re, type] of TYPE_RULES) if (re.test(name)) return type;
  return '';
}

/**
 * 一个 CSS 变量 → DTCG token。
 * 纯 var(--x) 转 {--x} 引用；含 var() 的复合表达式保留原值并列出 alias（不伪造 DTCG 引用语义）。
 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · DTCG 转换：纯 var() 转花括号别名，复合表达式保留原值不伪造
function dtcgOf(name, value) {
  const type = typeOf(name);
  if (!type) return { unmapped: true, alias: varRefs(value) };
  const pure = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value);
  const token = {
    $value: pure ? `{${pure[1]}}` : value,
    $type: type,
    $description: `CSS custom property ${name}${pure ? ` (alias of ${pure[1]})` : ''}`
  };
  return { type, token, alias: pure ? [pure[1]] : varRefs(value) };
}

function varRefs(value) {
  return [...String(value).matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1]);
}

/** 拼成可粘贴的 :root CSS 文本（AI 写网站时最省 token 的形态） */
function toCssText(tokens) {
  const lines = Object.entries(tokens).map(([k, v]) => `  ${k}: ${v};`);
  return `:root {\n${lines.join('\n')}\n}`;
}

/** 主题列表：只给 key、token 数与关键色，够 AI 判断选哪套，不把全量值倒给它。 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · list 档：只给主题 key、token 数与关键色，避免一次倒出全量
function list() {
  const map = allThemes();
  const previewKeys = ['--bg', '--surface', '--text', '--accent', '--radius'];
  return {
    source: 'src/styles/themes.css',
    themes: [...map.entries()].map(([key, tokens]) => ({
      key,
      tokenCount: Object.keys(tokens).length,
      preview: Object.fromEntries(previewKeys.filter(k => k in tokens).map(k => [k, tokens[k]]))
    })),
    /* 白名单从 site-export 派生（不在本模块再抄一份 8 个 key） */
    exportWhitelist: siteExport.THEME_TOKEN_KEYS.slice(),
    next: i18n.t('sys.mcpThemeNext'),
  };
}

/** 取一套主题；keys 可按需过滤，未知 key 直接报错（fail closed，不让 AI 以为该 token 不存在） */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · get 档：按需取一套，未知主题/未知 token 直接报错（fail closed）
function get(theme, keys) {
  const map = allThemes();
  const key = String(theme || '');
  if (!map.has(key)) throw new Error(i18n.t('sys.mcpThemeUnknown', { theme: key || '(empty)', keys: [...map.keys()].join(', ') }));
  let tokens = map.get(key);
  if (Array.isArray(keys) && keys.length) {
    for (const k of keys) if (!(k in tokens)) throw new Error(i18n.t('sys.mcpThemeNoToken', { theme: key, key: k }));
    tokens = Object.fromEntries(keys.map(k => [k, tokens[k]]));
  }
  const dtcg = {};
  const unmapped = {};
  const aliases = {};
  for (const [name, value] of Object.entries(tokens)) {
    const r = dtcgOf(name, value);
    if (r.unmapped) unmapped[name] = value;
    else (dtcg[r.type] ||= {})[name] = r.token;
    if (r.alias && r.alias.length) aliases[name] = r.alias;
  }
  return {
    theme: key,
    source: 'src/styles/themes.css',
    count: Object.keys(tokens).length,
    css: tokens,
    cssText: toCssText(tokens),
    dtcg,
    unmapped,
    aliases
  };
}

/** 只返回可粘贴 CSS：比 get 更省 token，AI 直接内联进导出站点 */
function cssText(theme) {
  const r = get(theme);
  return { theme: r.theme, cssText: r.cssText, count: r.count };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 网站导出专用：按主题 key 返回【全量】CSS 变量对象（非 DTCG/非文本），
 * 供 IPC/MCP 传给 buildSite 写进独立 theme.css。8 项白名单在此彻底取消：站点用到多少 token 就带多少。
 * theme 为空/unknown 时 fail closed 报错（调用方负责在 current 场景先解析出真实 key）。 */
function forExport(theme) {
  const r = get(theme);
  return { theme: r.theme, count: r.count, tokens: r.css };
}

module.exports = { list, get, cssText, forExport, allThemes, parseDecls, themeKeyOf, typeOf, CSS_PATH };
