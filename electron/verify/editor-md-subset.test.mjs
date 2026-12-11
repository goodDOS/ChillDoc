/**
 * Beta.404 契约 B：7 类不兼容样式三层根除守卫。
 *
 * 用户决策①：「三层彻底根除——编辑器扩展 + 工具栏按钮 + 净化白名单一起移除，
 * 粘贴网页/导入带来的不兼容样式也被剥掉，真正保证所见即 Markdown 所能表达。」
 *
 * 7 类 = 字号 / 下划线 / 上标 / 下标 / 文字颜色 / 高亮 / 对齐。
 * 保留删除线（GFM ~~）与 ColorPicker 组件本体（其它弹窗仍用）。
 *
 * ══════════ 判定口径：stripComments 后扫描，锁根因不锁注释 ══════════
 * 编辑器层锁「import / extensions / TB 命令 / 模板按钮 / computed」五处全清；
 * 白名单层真实调用 sanitize-html，锁这些样式存不进、展示层同口径。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(import.meta.url);
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ B1 编辑器扩展/命令根除 ══════════════ */
section('B1 PostView.vue：7 类不兼容样式的扩展、命令、按钮、computed 全清');
{
  const pv = stripComments(read('src/pages/PostView.vue'));
  /* 扩展 import / 注册 */
  for (const ext of ['TextAlign', 'Superscript', 'Subscript', 'TextStyle', 'Color', 'FontSize', 'HighlightPaste']) {
    ok(!new RegExp(`\\b${ext}\\b`).test(pv), `★ 编辑器不再引用扩展 ${ext}`);
  }
  ok(/underline:\s*false/.test(pv), '★ StarterKit 显式关掉 underline（3.32 已内置）');
  /* TB 命令 */
  for (const cmd of ['toggleUnderline', 'toggleSuperscript', 'toggleSubscript', 'setColor', 'unsetColor', 'setHighlight', 'unsetHighlight', 'setFontSize', 'unsetFontSize', 'setTextAlign']) {
    ok(!new RegExp(`\\b${cmd}\\b`).test(pv), `★ 编辑器不再有命令 ${cmd}`);
  }
  /* computed 回显 */
  for (const c of ['curAlign', 'curFontSize', 'curColor', 'curHighlight']) {
    ok(!new RegExp(`\\b${c}\\b`).test(pv), `★ 编辑器不再有样式回显 computed ${c}`);
  }
  /* 保留项：删除线与 ColorPicker 组件本身 */
  ok(/\bstrike\b|toggleStrike/.test(pv), '★ 保留删除线（GFM 兼容）');
  ok(/ColorPicker/.test(read('src/pages/PostView.vue')), '（说明）ColorPicker 组件本体仍在别处使用可保留，本页绑定已清');
}

/* ══════════════ B2 净化白名单收紧（落库层） ══════════════ */
section('B2 落库白名单 u/mark/sup/sub 与文本样式被剥，文字与删除线存活');
{
  const sanitizeHtml = require('sanitize-html');
  const { HTML_CFG } = require(path.join(ROOT, 'electron/db/core.js'));
  const run = html => sanitizeHtml(html, HTML_CFG);

  /* 标签：不兼容的被剥成纯文本，s/strike 保留 */
  for (const tag of ['u', 'sup', 'sub', 'mark']) {
    ok(!new RegExp(`<${tag}[ >]`).test(run(`<p><${tag}>x</${tag}></p>`)), `★ <${tag}> 标签被剥（不兼容）`);
  }
  ok(/<s>|<strike>/.test(run('<p><s>x</s></p>')), '★ <s> 删除线保留（兼容）');
  /* 文本样式：color / background-color / text-align / font-size 全剥 */
  ok(!/color:/.test(run('<p style="color: #ffffff">x</p>')), '★ 落库剥掉 color');
  ok(!/background-color:/.test(run('<p><span style="background-color: #ffff00">x</span></p>')), '★ 落库剥掉 background-color（高亮）');
  ok(!/text-align:/.test(run('<p style="text-align: center">x</p>')), '★ 落库剥掉 text-align');
  ok(!/font-size:/.test(run('<p style="font-size: 20px">x</p>')), '★ 落库剥掉 font-size');
  /* 图片宽高仍保留（Markdown 图片语法外的合法尺寸，独立特性） */
  ok(/width:\s*100px/.test(run('<img src="x" style="width: 100px" />')), '★ 图片宽高白名单不动');
  /* 危险样式仍拒绝（不放宽就有安全） */
  ok(!/javascript/.test(run('<p><span style="background:url(javascript:alert(1))">x</span></p>')), '★ 危险 url 仍拒绝');
  /* 文字内容不丢 */
  ok(/保留文字/.test(run('<p><mark style="color:red">保留文字</mark></p>')), '★ 去样式后文字仍在');
}

/* ══════════════ B3 渲染层白名单同源 ══════════════ */
section('B3 渲染层 utils/sanitize.js 同口径：只留图片宽高');
{
  const src = stripComments(read('src/utils/sanitize.js'));
  for (const prop of ['color', 'background-color', 'text-align', 'font-size']) {
    // 键可能带引号也可能不带（color: 无引号、'text-align': 带引号）；
    // (?<![-\w]) 防止 color 误匹配 background-color 里的 color 子串。
    const re = new RegExp(`(?<![-\\w])['"]?${prop}['"]?\\s*:`);
    ok(!re.test(src), `★ 渲染层白名单不再含 ${prop}`);
  }
  ok(/width/.test(src) && /height/.test(src), '★ 渲染层仍处理图片宽高');
}

/* ══════════════ B4 i18n 样式键 12 语同步删除 ══════════════ */
section('B4 post.<lang> 15 个样式键 12 语同步删除，保留删除线键');
{
  const removed = ['tbUnderline', 'tbSuper', 'tbSub', 'tbTextColor', 'tbHighlight', 'tbClearColor', 'tbAlign', 'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', 'tbFontSize', 'fontSizeDefault', 'fontSizeCustom', 'fontSizeRange'];
  for (const l of LANGS) {
    const f = `src/i18n/parts/post.${l}.js`;
    if (!fs.existsSync(path.join(ROOT, f))) {
      ok(false, `${l} 缺少 post 字典文件`);
      continue;
    }
    const dict = stripComments(read(f));
    const leaked = removed.filter(k => new RegExp(`\\b${k}\\s*:`).test(dict));
    ok(leaked.length === 0, `★ ${l} 无残留样式键${leaked.length ? '（残留：' + leaked.join(',') + '）' : ''}`);
    ok(/\btbStrike\s*:/.test(dict), `${l} 保留删除线键 tbStrike`);
  }
}

/* ══════════════ B5 图标死数据清理 ══════════════ */
section('B5 gen-icons.mjs 删除样式专用图标，保留删除线/皮肤图标');
{
  const gi = stripComments(read('scripts/gen-icons.mjs'));
  // 键可能带引号（'text-size'）也可能不带（superscript），两种写法都要能检出。
  const hasIcon = id => new RegExp(`(?<![-\\w])['"]?${id}['"]?\\s*:`).test(gi);
  for (const icon of ['superscript', 'subscript', 'underline', 'text-size', 'text-color', 'highlight', 'align-left', 'align-center', 'align-right', 'align-justify']) {
    ok(!hasIcon(icon), `★ 图标 ${icon} 已移除`);
  }
  ok(hasIcon('strikethrough'), '★ 保留删除线图标 strikethrough');
  ok(hasIcon('palette'), '★ 保留皮肤图标 palette');
}

done();
