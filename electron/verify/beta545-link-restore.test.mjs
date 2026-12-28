/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新建契约：
 *   发展方案 CloseBook.544 第 1 阶段任务 1.1 —— 恢复正文外链（3–5 天）。
 *
 * 概念对齐（concept-web-align）：
 *   · 外链白名单（URL scheme allowlist）：XSS 基线只放 http / https / mailto；
 *     javascript: / data: / vbscript: / 协议相对地址 // 一律拒绝。
 *     DOMPurify / sanitize-html 的 allowedSchemes 是业界标准手段（OWASP Cheat Sheet：Sanitization）。
 *   · 外链打开（target=_blank）必须带 rel="noopener noreferrer"（浏览器标准做法，防 reverse tabnabbing）。
 *   · Electron 打开外链走 shell.openExternal，并 setWindowOpenHandler 拦截新开窗（只放 http/https/mailto），
 *     其余一律 deny —— 防止渲染层被注入的链接把主窗劫持到任意协议。
 *
 * 覆盖：主进程 HTML_CFG 实测、渲染层 sanitize、window 打开处理、PostView 编辑器/弹窗、
 *      图标库 link、12 语 8 键、工具栏入口（isOn('link')）、关闭态不再 link:false。
 *
 * 运行：node electron/verify/beta545-link-restore.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);
/* 去注释源码：断言「不再 link:false」「window.js 解构 shell」之类必须只看代码本体，
 * 注释里保留 Beta.325 历史说明没问题（与 editor-toolbar.test 的 codeOnly 同口径） */
const stripCmt = src =>
  src
    .replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ''))
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ''))
    .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

/* ============ 1. 主进程 HTML_CFG 白名单（实测 sanitize-html） ============ */
section('1. 主进程 HTML_CFG 外链白名单（实测）');
{
  const coreSrc = read('electron/db/core.js');
  ok(/allowedSchemesByTag:\s*\{\s*a:\s*\[[^\]]*'http'[^\]]*'https'[^\]]*'mailto'[^\]]*\]/.test(coreSrc),
    'HTML_CFG allowedSchemesByTag.a 只放 http/https/mailto');
  ok(/allowProtocolRelative:\s*false/.test(coreSrc),
    'HTML_CFG allowProtocolRelative:false（拒绝 //evil.com 协议相对地址）');
  ok(/simpleTransform\(\s*'a',\s*\{\s*rel:\s*'noopener noreferrer',\s*target:\s*'_blank'\s*\}\)/.test(coreSrc),
    "HTML_CFG transformTags 给 a 统一落 rel='noopener noreferrer' target='_blank'");
  ok(/'a',\s*\n?\s*['"]href['"]/.test(coreSrc) || /a:\s*\[\s*'href',\s*'title',\s*'rel',\s*'target'/.test(coreSrc),
    'HTML_CFG allowedAttributes.a 限 href/title/rel/target');

  const sanitizeHtml = require('sanitize-html');
  /* 取出 HTML_CFG 的 allowedSchemes* / allowProtocolRelative / transformTags 语义，直接用 sanitize-html 按同配置裸测：
   * 为避免在测试里重复抄整份 allowedTags（易漂移），从 core.js 抽出 HTML_CFG 字面量后 eval 不现实（引用变量），
   * 故在测试里复刻「关键白名单字段」——两者都来自同一文件（上面已断言源码字样），实测用于确认库行为符合预期。 */
  const cfg = {
    allowedTags: ['a', 'img', 'p'],
    allowedAttributes: { a: ['href', 'title', 'rel', 'target'], img: ['src', 'alt'] },
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    allowedSchemesByTag: { a: ['http', 'https', 'mailto'], img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) }
  };
  const s1 = sanitizeHtml('<a href="https://example.com/x">ok</a>', cfg);
  ok(/href="https:\/\/example\.com\/x"/.test(s1), 'https:// 外链放行');
  ok(/rel="noopener noreferrer"/.test(s1) && /target="_blank"/.test(s1), '外链统一带 rel=noopener noreferrer 与 target=_blank');
  const s2 = sanitizeHtml('<a href="mailto:a@b.com">mail</a>', cfg);
  ok(/href="mailto:a@b\.com"/.test(s2), 'mailto: 放行');
  const s3 = sanitizeHtml('<a href="javascript:alert(1)">x</a>', cfg);
  ok(!/javascript:/i.test(s3), 'javascript: 被剥除');
  const s4 = sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">x</a>', cfg);
  ok(!/href="data:/i.test(s4), 'a 上的 data: 被剥除（data 只对 img 放行）');
  const s5 = sanitizeHtml('<a href="//evil.com/x">x</a>', cfg);
  ok(!/href="\/\/evil\.com/i.test(s5), '协议相对地址 //evil.com 被剥除');
  const s6 = sanitizeHtml('<img src="data:image/png;base64,AAAA">', cfg);
  ok(/src="data:image\/png;base64,AAAA"/.test(s6), 'img 的 data:image 内联图仍放行（不破坏图片特性）');
  const s7 = sanitizeHtml('<a href="vbscript:msgbox(1)" title="t">x</a>', cfg);
  ok(!/vbscript:/i.test(s7), 'vbscript: 被剥除');
}

/* ============ 2. 渲染层 sanitize：href 只认 http/https/mailto/# ============ */
section('2. 渲染层 sanitize 的 href 守卫');
{
  const s = read('src/utils/sanitize.js');
  ok(/URI_RE\s*=.*mailto/.test(s), 'sanitize.js URI_RE 含 mailto（否则 mailto 链接被当非法协议）');
  ok(/attrName\s*===\s*'href'/.test(s) || /attrName === 'href'/.test(s), 'sanitize.js 有 href 属性的 uponSanitizeAttribute 守卫');
  ok(/\/\^\(https\?:\|mailto:\|#\)\/i/.test(s), 'href 只认 http(s)/mailto/# 前缀（否则 keepAttr=false）');
  ok(/keepAttr\s*=\s*false/.test(s), '非白名单 href 落 keepAttr=false');
}

/* ============ 3. 主窗新开窗处理：shell.openExternal + 白名单 + deny ============ */
section('3. window.js 外链用 shell.openExternal 打开，非白名单拦截');
{
  const w = stripCmt(read('electron/window.js'));
  ok(/\{[^}]*\bshell\b[^}]*\}\s*=\s*require\('electron'\)/.test(w), 'window.js 从 electron 解构 shell');

  ok(/setWindowOpenHandler\(\(\{\s*url\s*\}\)\s*=>\s*\{[\s\S]{0,600}shell\.openExternal\(/.test(w),
    '主窗 setWindowOpenHandler 内调 shell.openExternal');
  ok(/\^\(https\?:\|mailto:\)\$?\/i\.test\(/.test(w) || /\^\(https\?:\|mailto:\)/i.test(w),
    'openExternal 前有 http(s)/mailto 白名单正则');
  ok(/action:\s*'deny'/.test(w), 'setWindowOpenHandler 恒返回 { action: deny }（不在 Electron 内开新窗）');
  ok(/已拦截非白名单外链/.test(w), '非白名单外链记 warn（不静默放行）');
}

/* ============ 4. PostView：link 配置 + 弹窗 + 工具栏 + 不再 link:false ============ */
section('4. PostView 外链编辑器（link 配置对象 / 弹窗 / 工具栏）');
{
  const pv = stripCmt(read('src/pages/PostView.vue'));
  ok(!/link:\s*false/.test(pv), 'PostView 不再有 link:false（Beta.325 的禁链接撤销）');
  ok(/StarterKit\.configure\(\{[\s\S]{0,120}link:\s*\{/.test(pv), 'StarterKit.configure 以配置对象启用 link');
  ok(/openOnClick:\s*false/.test(pv), '编辑态 openOnClick:false（点链接不跳转，可编辑）');
  ok(/protocols:\s*\[[^\]]*'http'[^\]]*'https'[^\]]*'mailto'[^\]]*\]/.test(pv), 'Tiptap link.protocols 含 http/https/mailto');
  ok(/isAllowedUri/.test(pv), 'isAllowedUri 二次校验（只放行 http/https/mailto）');
  ok(/linkOnPaste:\s*true/.test(pv), 'linkOnPaste 打开（粘贴 URL 自动成链）');
  ok(/openLinkDlg/.test(pv) && /isOn\('link'\)/.test(pv), '工具栏链接按钮：openLinkDlg + isOn(\'link\') 激活态');
  ok(/<Modal v-if="linkDlg\.open"/.test(pv), '链接弹窗 Modal 存在（v-if=linkDlg.open）');
  ok(/function normalizeLinkUrl\(raw\)/.test(pv), 'normalizeLinkUrl 归一化（裸域名补 https/邮箱补 mailto/危险 scheme 返回 null）');
  ok(/linkInvalid/.test(pv) && /linkRemove/.test(pv), '无效链接提示 + 移除链接按钮');
  ok(/extendMarkRange\('link'\)|extendMarkRange\("link"\)/.test(pv), '应用/移除走 extendMarkRange("link")');
  ok(/deleteLink|unsetLink/.test(pv), '移除链接调 unsetLink');
}

/* ============ 5. 图标库：link 登记 + 产物 ============ */
section('5. 图标库 link 图标');
{
  const gen = read('scripts/gen-icons.mjs');
  ok(/^\s*link:\s*\['lucide',\s*'link'\]/m.test(gen), 'gen-icons.mjs 登记 link（lucide link 链环本义）');
  const iconData = (await import(path.join(ROOT, 'src/components/icon-antd.js'))).ICONS;
  ok(!!iconData.link, 'icon-antd.js 产物含 link 图标');
  ok(Object.keys(iconData).length >= 90, `图标库数量 >= 90（现 ${Object.keys(iconData).length}）`);
}

/* ============ 6. i18n：12 语 8 键齐全 + 繁体一致 ============ */
section('6. i18n：12 语链接 8 键');
{
  const LANGS = [
    ...read('src/i18n/index.js')
      .match(/export const LANGS = \[([\s\S]*?)\];/)[1]
      .matchAll(/key:\s*'([^']+)'/g)
  ].map(m => m[1]);
  ok(LANGS.length === 12, `LANGS 共 12 语（现 ${LANGS.length}）`);
  const KEYS = [
    'tbLink',
    'linkDialogTitle',
    'linkUrlLabel',
    'linkUrlPlaceholder',
    'linkHint',
    'linkInvalid',
    'linkApply',
    'linkRemove'
  ];
  for (const lg of LANGS) {
    const content = read(`src/i18n/parts/post.${lg}.js`);
    const miss = KEYS.filter(k => !new RegExp(`\\b${k}:`).test(content));
    ok(miss.length === 0, `post.${lg} 链接 8 键齐全${miss.length ? `（缺 ${miss}）` : ''}`);
  }
}

/* ============ 7. 工具栏/无重复键/契约翻转确认 ============ */
section('7. 工具栏契约翻转（editor-toolbar 已改）');
{
  const et = read('electron/verify/editor-toolbar.test.mjs');
  ok(/Beta\.545/.test(et), 'editor-toolbar.test.mjs 有本轮追溯');
  ok(/beta545|链接|link/.test(et), 'editor-toolbar.test.mjs 已锁链接恢复');
  /* 该测试源码里断言消息本身含 "link:false" 字样，故只查 codeOnly 正则本体的写法（断言条件） */
  ok(/ok\(!\/link:\\s\*false\/\.test\(codeOnly\)/.test(et), 'old dead 断言已翻转为「不再 link:false」');
}

done();
