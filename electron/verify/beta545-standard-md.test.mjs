/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新建契约：
 *   发展方案 CloseBook.544 第 1 阶段任务 1.3 —— 标准 Markdown 无损导出（1 周）。
 *
 * 验收口径：
 *   · 每篇一个 .md（不再拼合集），front matter 承载 title/date/updated/region/category/tags/author/fields，
 *     可被 Obsidian / Hugo 直接读取（YAML front matter 业界标准）。
 *   · 正文 base64 图片转 assets/<sha256 前 12 位>.<ext>（同一张图全包只落一份），正文里用相对路径引用。
 *   · 复用 export-text.htmlToMarkdown 的 onImage 回调实现，不重写 HTML→Markdown（旧默认行为不变）。
 *   · 导出入口：批量（md:exportStandard）、单篇（post:exportStandardMd）、共享（share:exportDoc kind=stdmd）。
 *
 * 运行：node electron/verify/beta545-standard-md.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);

/* ============ 1. buildStandardMd 单测（实测） ============ */
section('1. buildStandardMd 单测：front matter / assets / 去重 / 文件名');
{
  const exportText = require(path.join(ROOT, 'electron/services/export-text.js'));
  ok(typeof exportText.buildStandardMd === 'function', 'exportText 导出 buildStandardMd');

  /* 一张 1x1 透明 PNG（base64） */
  const PNG_B64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const imgHtml = `<p>图片：<img src="data:image/png;base64,${PNG_B64}" alt="图"></p>`;
  const posts = [
    {
      title: '测试/标题:含*非法?字符',
      created_at: '2026-01-01 10:00:00',
      updated_at: '2026-01-02 11:00:00',
      rname: '工作',
      cname: '笔记',
      tnames: '标签A；标签B',
      author_name: '张三',
      fields: { f1: '值1', f2: '' },
      content_html: `<h2>小节</h2><p>正文 <a href="https://example.com/x%7Cy">链接</a></p>${imgHtml}<p>第二个图：<img src="data:image/png;base64,${PNG_B64}" alt="图2"></p><ul><li>项目</li></ul>`
    },
    {
      title: '测试/标题:含*非法?字符',
      content_html: '<p>第二篇</p>'
    }
  ];
  const defs = [{ code: 'f1', name: '字段一' }, { code: 'f2', name: '字段二' }];
  const r = exportText.buildStandardMd(posts, defs);
  ok(Array.isArray(r.files) && r.files.length === 2, `每篇一个 .md（${r.files.length} 个）`);
  ok(Array.isArray(r.assets) && r.assets.length === 1, `同图去重：两张同图只落 1 个资产（${r.assets.length}）`);

  const f0 = r.files[0];
  ok(/^---\n/.test(f0.content), 'front matter 以 --- 开头');
  ok(/^---\n[\s\S]*?\n---\n\n/.test(f0.content), 'front matter 以 --- 块闭合且有正文');
  ok(/title: "测试\/标题:含\*非法\?字符"/.test(f0.content), 'title 进 front matter（YAML 双引号转义）');
  ok(/date: "2026-01-01 10:00:00"/.test(f0.content), 'date 进 front matter');
  ok(/updated: "2026-01-02 11:00:00"/.test(f0.content), 'updated 进 front matter');
  ok(/region: "工作"/.test(f0.content), 'region 进 front matter');
  ok(/category: "笔记"/.test(f0.content), 'category 进 front matter');
  ok(/tags: \["标签A", "标签B"\]/.test(f0.content), 'tags 数组进 front matter');
  ok(/author: "张三"/.test(f0.content), 'author 进 front matter');
  ok(/fields:\n {2}f1: "值1"/.test(f0.content), 'fields.f1 进 front matter');
  ok(!/f2:/.test(f0.content), '空字段值不写进 front matter');

  ok(/!\[图\]\(assets\/[0-9a-f]{12}\.png\)/.test(f0.content), 'base64 图片转为 assets/<sha256 前 12 位>.png 相对路径');
  ok(!/data:image\/png;base64/.test(f0.content), '正文不再残留 data:image base64');
  ok(/\[链接\]\(https:\/\/example\.com\/x\\\|y\)/.test(f0.content) || /\[链接\]\(https:\/\/example\.com\/x/.test(f0.content),
    '外链保留为 [文本](url) Markdown 链接');
  ok(/- 项目/.test(f0.content), '列表转为 Markdown 列表');
  ok(/## 小节/.test(f0.content), 'h2 转为 ## 小节');
  ok(/assets\/[0-9a-f]{12}\.png/.test(r.files[0].content) && r.files[0].content.includes('assets/' + r.assets[0].name),
    '正文引用与资产文件名一致');

  ok(/^[^/]+\.md$/.test(f0.name), `文件名不含路径分隔（${f0.name}）`);
  ok(!/[\\/:*?"<>|]/.test(f0.name), `非法字符已替换（${f0.name}）`);
  ok(r.files[1].name !== r.files[0].name && /-2\.md$/.test(r.files[1].name), `同名标题加 -2 去重（${r.files[1].name}）`);
  ok(f0.name.length <= 66, `文件名长度受控（${f0.name.length}）`);

  const hash = crypto.createHash('sha256').update(Buffer.from(PNG_B64, 'base64')).digest('hex').slice(0, 12);
  ok(r.assets[0].name === hash + '.png', '资产文件名 = sha256 前 12 位 + 扩展名');
  ok(Buffer.isBuffer(r.assets[0].buffer) && r.assets[0].buffer.length > 0, '资产内容为 Buffer 且非空');

  /* 旧 htmlToMarkdown 默认行为不变（不传 opts 时 data:image 保留原样） */
  const legacy = exportText.htmlToMarkdown(imgHtml);
  ok(legacy.includes('data:image/png;base64,'), '旧 htmlToMarkdown 默认行为不变（data:image 原样保留）');
}

/* ============ 2. 导出链路（IPC / preload / composable / UI） ============ */
section('2. 导出链路接线');
{
  const exportsSrc = read('electron/ipc/exports.js');
  ok(/require\('\.\.\/services\/zip-backup'\)/.test(exportsSrc), 'exports.js 引入 zip-backup（打 zip）');
  ok(/function stdMdZip\(posts, defs\)/.test(exportsSrc), 'stdMdZip 打包 md + assets/');
  ok(/'md:exportStandard'/.test(exportsSrc), '批量通道 md:exportStandard');
  ok(/'post:exportStandardMd'/.test(exportsSrc), '单篇通道 post:exportStandardMd');
  ok(/'stdmd'/.test(exportsSrc) && /stdmd:\s*\(\)\s*=>\s*stdMdZip/.test(exportsSrc), 'share:exportDoc 白名单含 stdmd');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 分支已删，extOf 不再有 md 键；stdmd 仍落盘 zip */
  ok(/extOf\s*=\s*\{\s*txt:\s*'txt',\s*pdf:\s*'pdf',\s*stdmd:\s*'zip'\s*\}/.test(exportsSrc),
    'stdmd 落盘扩展名 = zip');
  ok(/kind==='stdmd'|kind === 'stdmd'/.test(exportsSrc), 'stdmd 走 zip 写盘分支');

  const pre = read('electron/preload.js');
  ok(/mdExportStandard:/.test(pre), 'preload 暴露 mdExportStandard');
  ok(/postMdExportStandard:/.test(pre), 'preload 暴露 postMdExportStandard');

  const api = read('src/api.js');
  void api;
  const ue = read('src/composables/useExports.js');
  ok(/function exportStdMd\(\)/.test(ue), 'useExports 提供 exportStdMd');
  ok(/function exportOneStdMd\(\)/.test(ue), 'usePostExports 提供 exportOneStdMd');

  const sm = read('src/components/post/ShareMenu.vue');
  ok(/'export-stdmd'/.test(sm), 'ShareMenu emits 含 export-stdmd');
  ok(/key:\s*'stdmd'/.test(sm), "ShareMenu ACTIONS 含 { key:'stdmd' }");
  ok(/exportStdMd/.test(sm), 'ShareMenu 文案键 exportStdMd');

  for (const [pg, name] of [
    ['src/pages/PostView.vue', 'PostView'],
    ['src/pages/SearchPage.vue', 'SearchPage'],
    ['src/pages/SettingsPage.vue', 'SettingsPage'],
    ['src/pages/LanShare.vue', 'LanShare']
  ]) {
    const s = read(pg);
    ok(/export-stdmd|exportShared\('stdmd'\)/.test(s), `${name} 接 export-stdmd`);
  }

  const ds = read('src/components/settings/DataSection.vue');
  ok(/@click="\$emit\('export-stdmd'\)"/.test(ds), 'DataSection 有标准 Markdown 导出按钮');
  ok(/'export-stdmd'/.test(ds), 'DataSection emits 含 export-stdmd');

  const icons = read('src/utils/docFormatIcons.js');
  ok(/stdmd:\s*'file-markdown'/.test(icons), 'DOC_FORMAT_ICON.stdmd 单一来源');
}

/* ============ 3. i18n 3 键 12 语 ============ */
section('3. i18n：exportStdMd / packExportStdMd / exportStdTitle 12 语');
{
  const langs = fs
    .readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^post\.[^.]+\.js$/.test(f))
    .map(f => f.replace(/^post\./, '').replace(/\.js$/, ''));
  ok(langs.length === 12, `12 语盘上 post 文件（${langs.length}）`);
  for (const lg of langs) {
    ok(new RegExp(`\\bexportStdMd:`).test(read(`src/i18n/parts/post.${lg}.js`)), `post.${lg} 有 exportStdMd`);
    ok(new RegExp(`\\bpackExportStdMd:`).test(read(`src/i18n/parts/settings.${lg}.js`)), `settings.${lg} 有 packExportStdMd`);
    ok(new RegExp(`\\bexportStdTitle:`).test(read(`electron/i18n/parts/menu.${lg}.js`)), `menu.${lg} 有 exportStdTitle`);
  }
}

done();
