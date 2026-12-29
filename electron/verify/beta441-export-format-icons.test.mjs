/**
 * CloseBook.441：导出菜单用「对应格式」的图标，且格式→图形只有一份
 *
 * 用户原话（附截图）：「应当使用对应格式图标」
 *
 * 【看到的症状】导出菜单三项：文档包=文件夹（对），Markdown 与 PDF 两枚都是「一张白纸」，
 *   14px 下彼此不可辨 —— file 连内文线条都没有，与 file-text 只差三条横线。
 *
 * 【根因不是「图标选得不好看」，是同一个对应关系写了两份】
 *   · src/components/post/ShareMenu.vue 的 ACTIONS：md→file-text、pdf→file
 *   · src/components/settings/DataSection.vue 的模板：同样是 file-text、file
 *   两处各写一遍，谁改了另一处也不会报错；而且两处都挑了「通用文件」形，
 *   于是一起错成「两枚白纸」。
 *   ⇒ 440 的同一课：不要维护第二份，挂到同一个来源上。本轮把「格式 → 图形」收进
 *     src/utils/docFormatIcons.js，两处 import；图形本身取库里的格式形
 *     （antd FileMarkdownOutlined / FilePdfOutlined，页内分别是 M 与 PDF 徽标）。
 *
 * 本契约锁四件事：
 *   ① 三项图形各是什么（文档包仍是 folder，MD/PDF 用格式形且互不相同）
 *   ② 对应关系只有一份，两个调用点都从它取、且自己不留字面量
 *   ③ 图形来自图标库的格式形（不是通用 file，也不是手绘）
 *   ④ 生成产物与清单同步（清单里有，产物里就得有，避免「登记了没生成」）
 *
 * 运行：node electron/verify/beta441-export-format-icons.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const shareMenu = read('src/components/post/ShareMenu.vue');
const dataSection = read('src/components/settings/DataSection.vue');
const mapSrc = read('src/utils/docFormatIcons.js');
const genIcons = read('scripts/gen-icons.mjs');
const iconData = read('src/components/icon-antd.js');

/* ══════════════════════════════════════════════════════════════
   1. 菜单三项：文档包 = folder，Markdown / PDF = 各自的格式形
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 菜单三项图形：pack 仍 folder，md/pdf 走 DOC_FORMAT_ICON
section('1. 菜单三项：文档包仍是文件夹，MD / PDF 各用格式形');

const actionsBlock = (/const ACTIONS = computed\(\(\) => \[([\s\S]*?)\]\);/.exec(shareMenu) || ['', ''])[1];
ok(actionsBlock !== '', '取到 ACTIONS 定义（取不到时下面会假绿）');
ok(/key: 'pack',[^}]*icon: 'folder'/.test(actionsBlock), '★ 文档包仍是 folder（包是容器，不是文档格式）');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 key:'md' 项已删除；标准 Markdown 项（stdmd）走 DOC_FORMAT_ICON.stdmd，Markdown 导出格式图形唯一来源不变 */
ok(
  /key: 'stdmd',[^}]*icon: DOC_FORMAT_ICON\.stdmd/.test(actionsBlock),
  '★★ 标准 Markdown 项图形取自 DOC_FORMAT_ICON.stdmd（不再自己写白纸）'
);
ok(
  /key: 'pdf',[^}]*icon: DOC_FORMAT_ICON\.pdf/.test(actionsBlock),
  '★★ PDF 项图形取自 DOC_FORMAT_ICON.pdf（不再自己写 file）'
);

/* 反向守卫：菜单里不许再出现「通用文件」两枚白纸 */
ok(!/icon:\s*'file-text'/.test(strip(shareMenu)), '★ 菜单不再把 Markdown 绑到 file-text（通用白纸形）');
ok(!/icon:\s*'file'/.test(strip(shareMenu)), '★ 菜单不再把 PDF 绑到 file（连内文线条都没有，与 file-text 几乎同形）');

/* ══════════════════════════════════════════════════════════════
   2. 格式→图形只有一份：两个调用点都从这里取
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 单一来源：DOC_FORMAT_ICON 定义一处，ShareMenu / DataSection 各自 import，均不留字面量
section('2. 格式→图形单一来源（本轮真正修的根因）');

ok(/export const DOC_FORMAT_ICON\s*=\s*\{/.test(mapSrc), '★ src/utils/docFormatIcons.js 导出 DOC_FORMAT_ICON');
ok(/md:\s*'file-markdown'/.test(mapSrc), "★ md → 'file-markdown'");
ok(/pdf:\s*'file-pdf'/.test(mapSrc), "★ pdf → 'file-pdf'");

/* 两个调用点都必须 import（少一处就退回「各写一份」） */
ok(
  /import \{ DOC_FORMAT_ICON \} from '\.\.\/\.\.\/utils\/docFormatIcons'/.test(shareMenu),
  '★ ShareMenu 从唯一来源 import'
);
ok(
  /import \{ DOC_FORMAT_ICON \} from '\.\.\/\.\.\/utils\/docFormatIcons'/.test(dataSection),
  '★ 设置页 DataSection 从同一来源 import（举一反三：导出按钮两处同形）'
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 设置页旧 Markdown 按钮（DOC_FORMAT_ICON.md）已删除，仅保留标准 Markdown 按钮（DOC_FORMAT_ICON.stdmd） */
ok(/<Icon :name="DOC_FORMAT_ICON\.stdmd"/.test(dataSection), '★ 设置页标准 Markdown 按钮用来源里的图形');
ok(/<Icon :name="DOC_FORMAT_ICON\.pdf"/.test(dataSection), '★ 设置页 PDF 按钮用来源里的图形');

/* 反向守卫：两个调用点都不得残留字面量（残留 = 又出现第二份） */
ok(!/name="file-text"/.test(strip(dataSection)), '★ 设置页不再写死 file-text');
ok(!/name="file"/.test(strip(dataSection)), '★ 设置页不再写死 file（不带 -text 的那个）');

/* ══════════════════════════════════════════════════════════════
   3. 图形来自图标库的「格式形」，不是通用文件、不是手绘
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 库内格式形：antd FileMarkdownOutlined / FilePdfOutlined，非通用 file、非 CUSTOM 手绘
section('3. 图形取库内格式形（对应格式，不是「随便一枚文件」）');

ok(/'file-markdown': \['antd', 'FileMarkdownOutlined'\]/.test(genIcons), '★ 清单：file-markdown ← antd FileMarkdownOutlined');
ok(/'file-pdf': \['antd', 'FilePdfOutlined'\]/.test(genIcons), '★ 清单：file-pdf ← antd FilePdfOutlined');

/* 不许退化成通用 file / 手绘：格式形的库内名必须带 Markdown / Pdf */
const fmtName = key => (new RegExp(`'${key}': \\['(\\w+)', '([\\w-]+)'\\]`).exec(genIcons) || [])[2] || '';
ok(/Markdown/i.test(fmtName('file-markdown')), `★ file-markdown 的库内名含 Markdown（实得 ${fmtName('file-markdown') || '无'}）`);
ok(/Pdf/i.test(fmtName('file-pdf')), `★ file-pdf 的库内名含 Pdf（实得 ${fmtName('file-pdf') || '无'}）`);

/* ══════════════════════════════════════════════════════════════
   4. 生成产物与清单同步（登记了就必须真生成）
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 产物同步：icon-antd.js 里两键存在且各含图元（防空占位）
section('4. 生成产物已同步（清单 ≠ 产物的坑）');

const bodyOf = key => {
  const i = iconData.indexOf(`'${key}': {`);
  if (i < 0) return '';
  const b = iconData.indexOf('\n  },', i);
  return b < 0 ? '' : iconData.slice(i, b);
};
for (const key of ['file-markdown', 'file-pdf']) {
  const body = bodyOf(key);
  ok(body !== '', `★ icon-antd.js 含 ${key}`);
  ok(/\bt: '(path|circle|rect)'/.test(body), `★ ${key} 有真实图元（不是空占位）`);
  ok(/vb: '64 64 896 896'/.test(body), `★ ${key} 与同族 file-text 同一 viewBox（同族同尺度）`);
}

/* 两枚格式形必须互不相同，也都不能等于「文档包」的 folder */
ok(
  /md:\s*'file-markdown'[\s\S]*pdf:\s*'file-pdf'/.test(mapSrc) &&
    !/md:\s*'file-pdf'/.test(mapSrc) &&
    !/pdf:\s*'file-markdown'/.test(mapSrc),
  '★ MD 与 PDF 两枚图形互不相同（同形即等于没改）'
);
ok(!/(?:md|pdf):\s*'folder'/.test(mapSrc), '★ 格式项不得回落到文档包的 folder（三项同形比两枚白纸更糟）');

/* ══════════════════════════════════════════════════════════════
   5. 元断言：本契约已注册进 npm test
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 元断言：本契约必须已注册进 npm test
section('5. 元断言：本契约已注册进 npm test');
const runner = read('scripts/run-tests.mjs');
ok(runner.includes("'electron/verify/beta441-export-format-icons.test.mjs'"), '★ run-tests.mjs 已注册本契约');

done();
