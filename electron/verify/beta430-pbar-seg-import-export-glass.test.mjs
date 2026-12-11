/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 新建契约：
 *   ① 数据条段内直角（段类名不得与全局 .seg 撞车）
 *   ② 导入 / 导出图标方向成对，不得同形
 *   ③ 导出卡片毛玻璃在深色页面上可见（22% 极透档 → 阅读档 72% + 24px）
 *
 * 用户三条原话：
 *   「数据条之间不要有圆角」
 *   「导出导入撞图标」
 *   「文章页导出卡片没毛玻璃」
 *
 * 三件事的共性：**不是少写一条样式，而是归属放错了层**。
 *   ① 进度段叫 .seg → 命中「分段切换器」的 border-radius / border；
 *   ② 导入用 upload → 与导出的 upload 同形，并排时无法区分；
 *   ③ 导出卡片用 22% 极透档 → 深色页面上与背景同色，blur 在跑也看不见底板。
 *
 * 本契约全部锚定**代码实体**（模板 class / CSS 规则体 / 规则先后顺序），
 * 不锚变量名或注释 —— 注释里写满这些词也不会让断言变绿。
 */
import path from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥掉注释再判定：说明文字里会引用历史类名 / 反例串，不能当代码 */
function strip(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const usage = read('src/components/settings/StorageUsage.vue');
const usageCode = strip(usage);
const base = read('src/styles/base.css');
const themes = read('src/styles/themes.css');
const themesCode = strip(themes);
const dataSection = read('src/components/settings/DataSection.vue');
const wizard = read('src/components/ImportWizard.vue');
const shareMenu = read('src/components/post/ShareMenu.vue');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 引入浮层族共同出处（导出菜单皮肤已上收） */
const componentsCss = read('src/styles/components.css');
const emojiPicker = read('src/components/post/EmojiPicker.vue');
const timePicker = read('src/components/TimePicker.vue');

/* ══════════════════════════════════════════════════════════════
   ① 数据条：段与段之间必须是直角，且不再借分段切换器的类名
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 第①节：数据条段内直角（段类名与全局 .seg 解耦）
section('① 数据条段内直角：段类名与全局 .seg 解耦');

/** 取某个 class 容器的整个模板块（到匹配的 </div> 之前的粗略切片即可：两处 pbar 内只有 span） */
const pbarBlocks = [...usageCode.matchAll(/<div class="pbar"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]);
ok(pbarBlocks.length >= 2, `能取到两处数据条的内容（实得 ${pbarBlocks.length} 处）`);

const segClasses = pbarBlocks.flatMap((b) =>
  [...b.matchAll(/<span class="([^"]+)"/g)].map((m) => m[1].trim())
);
ok(segClasses.length >= 5, `两处数据条共 ${segClasses.length} 个段（上条 3 + 下条 2）`);
ok(
  segClasses.every((c) => c.split(/\s+/).includes('pbar-seg')),
  `每个段都挂 pbar-seg（实得：${segClasses.join(' / ')}）`
);
/* ★ 根因断言：段不得再用全局 .seg —— 那是「分段切换器」的类名，
 *   components.css 给 .seg 配了 border-radius:8px + 1px 描边，进度条的 10px 高
 *   被 8px 圆角一切，每段都成胶囊、段间还多一条描边缝（用户看到的「圆角」）。
 *   ★ 判词边界：pbar-seg 里也含 "seg" 子串，必须按**独立类名**判（前后是空白）。 */
ok(
  !segClasses.some((c) => /(?:^|\s)seg(?:$|\s)/.test(c)),
  `段类名不得含 .seg（撞车会带回圆角 + 描边，实得：${segClasses.join(' / ')}）`
);
/* 全站同类扫描：任何「进度条轨道」里都不许再出现全局 seg。
 * 从磁盘派生（不是手抄组件清单）：扫所有 .vue 的 class="pbar" 区块。 */
const vueFiles = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.vue')) vueFiles.push(p);
  }
})(path.join(ROOT, 'src'));
const offenders = [];
for (const f of vueFiles) {
  const code = strip(readFileSync(f, 'utf8'));
  for (const m of code.matchAll(/<div class="pbar"[^>]*>([\s\S]*?)<\/div>/g)) {
    for (const cm of m[1].matchAll(/class="([^"]*)"/g)) {
      /* pbar-seg 本身含 "seg" 子串，只按独立类名判 */
      if (/(?:^|\s)seg(?:$|\s)/.test(cm[1])) {
        offenders.push(path.relative(ROOT, f));
        break;
      }
    }
  }
}
ok(offenders.length === 0, `全站 .pbar 内不得再用 .seg（违规：${offenders.join(', ') || '无'}）`);

/* 几何归 .pbar：外层裁形 + 子元素直角（这两条缺一不可） */
const pbarRule = (/\.pbar \{[^}]*\}/.exec(base) || [''])[0];
ok(/overflow:\s*hidden/.test(pbarRule), '★ .pbar 外层 overflow:hidden（两端圆角靠裁形，不靠每段自己圆）');
ok(/border-radius:\s*var\(--radius-sm\)/.test(pbarRule), '.pbar 外层用统一圆角令牌');
const pbarChild = (/\.pbar > \* \{[^}]*\}/.exec(base) || [''])[0];
ok(/border-radius:\s*0\b/.test(pbarChild), '★ .pbar 子元素 border-radius:0（接缝直角）');
/* 按**声明值**判，不用负向前瞻（`border-radius: 0` 的空格会被前瞻当成「非 0」误报） */
const pbarChildRadii = [...pbarChild.matchAll(/border-radius:\s*([^;]+)/g)].map((m) => m[1].trim());
ok(pbarChildRadii.length > 0 && pbarChildRadii.every((v) => v === '0'), '★ .pbar 子元素的圆角声明必须全是 0（接缝直角）');

/* 配色三段仍在（改名不能把配色丢了） */
for (const [cls, v] of [
  ['pbar-seg.db', '--c-blue'],
  ['pbar-seg.other', '--c-green'],
  ['pbar-seg.rest', '--surface-3']
]) {
  ok(new RegExp(`\\.${cls.replace('.', '\\.')} \\{[^}]*${v}`).test(usageCode), `★ ${cls} 用 ${v}`);
}
ok(
  /\[data-theme='wire'\] \.pbar-seg\.db \{[^}]*var\(--fill-line\)/.test(usageCode),
  '线框主题：数据库段仍走 --fill-line 斜线填充'
);
/* 反向：components.css 的 .seg 仍是分段切换器的几何，不能被改掉（改了会把切换器弄坏） */
const comp = read('src/styles/components.css');
ok(/\.seg \{[^}]*border-radius:\s*var\(--radius-sm\)/.test(comp), '（依据）.seg 仍是分段切换器容器（有圆角），所以进度条不能借它');

/* ══════════════════════════════════════════════════════════════
   ② 导入 / 导出：图标方向成对
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 第②节：导入/导出图标方向成对
section('② 导入 / 导出图标方向成对，不得同形');

const dsCode = strip(dataSection);
const iconAfter = (src, marker) => {
  const i = src.indexOf(marker);
  if (i < 0) return '';
  return (/<Icon\s+name="([a-z0-9-]+)"/.exec(src.slice(i, i + 400)) || ['', ''])[1];
};
const importIcon = iconAfter(dsCode, `$emit('import')`);
const exportIcon = iconAfter(dsCode, `$emit('export-pack')`);
ok(importIcon === 'download', `★ 导入 = download（向下箭头，拿进本机；实得 ${importIcon || '无'}）`);
ok(exportIcon === 'upload', `★ 导出 = upload（向上箭头，送出去；实得 ${exportIcon || '无'}）`);
ok(importIcon !== exportIcon, '★ 两者不得同图标（并排时用户分不清进/出）');

/* 全站口径：导入向导的标题图标与投放区也走 download（同一个「导入」语义一套方向） */
const wizCode = strip(wizard);
ok(/<Modal[^>]*icon="download"/.test(wizCode), '导入向导标题图标 = download');
ok(
  /<div class="drop"[^>]*>[\s\S]{0,120}<Icon name="download"/.test(wizCode),
  '导入向导投放区大图标 = download'
);
/* 反向：导入向导里不得再出现 upload（否则「导入」出现两种方向） */
ok(!/<Icon name="upload"/.test(wizCode), '导入向导内不得再用 upload');

/* 导出侧唯一实现：ShareMenu 的 upload 不动（单篇 / 批量三处共用） */
ok(/<Icon name="upload"/.test(strip(shareMenu)), 'ShareMenu 导出触发器仍用 upload');

/* ══════════════════════════════════════════════════════════════
   ③ 导出卡片毛玻璃：阅读档，深色页面上看得见底板
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 第③节：导出卡片阅读档毛玻璃
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 第③节整节重写：导出面板挂 .ctx-menu，不再单独成档
section('③ 导出卡片（.share-popup）毛玻璃：与「更多」浮层同档');

/* ★ CloseBook.440 重写（用户原话：「导出卡片应当使用更多浮窗同一样式」）★
 *
 * 【430 / 435 / 437 三轮都在为一个不该存在的问题调配方】
 *   这个面板被当成「独立浮层」，于是必须有自己的档位：22% 时用户说「深色页面上看不见底板」，
 *   改成 72% + 24px 后它又与旁边的「更多」浮层（22%）不是同一种观感。
 *   两轮之间数值来回换，根因却没动：**它本来就不该有自己的一档**。
 *
 * 【现在的结构】导出面板挂 `.ctx-menu` —— 与「更多」浮层（.ctx-menu.nav-pop）、右键菜单
 *   同一个类。于是档位、配方、wire 回退、降级回退全部由 `.ctx-menu` 那一份给出，
 *   本契约改为断言「它没有自己的档位」——这是唯一不会随下次调色失效的判据。
 */
const ctxMenuSrc = read('src/components/ContextMenu.vue');
const ctxMenuBody = (strip(ctxMenuSrc).match(/\.ctx-menu \{([\s\S]*?)\n\}/) || ['', ''])[1];
ok(ctxMenuBody !== '', '取到 .ctx-menu 的规则体（菜单档唯一出处，取不到时下一条会假绿）');
ok(
  /background:\s*var\(--surface\)\s*;/.test(ctxMenuBody),
  '★ 菜单档非玻璃态用实底 var(--surface)（导出面板随之，不再自己写一份）'
);

const shareCls = (/class="([^"]*share-popup[^"]*)"/.exec(shareMenu) || ['', ''])[1];
ok(/\bctx-menu\b/.test(shareCls), '★ 导出面板挂 .ctx-menu（同一个类，不是抄一份同值皮肤）');

/* 反向守卫：themes.css 里不得再出现任何 `.share-popup` 选择器 —— 出现即意味着又开了一档。 */
const shareSels = [...themesCode.matchAll(/([^{}]+)\{/g)]
  .map((m) => m[1].replace(/\s+/g, ' ').trim())
  .filter((sel) => /\.share-popup\b/.test(sel));
ok(
  shareSels.length === 0,
  `★ themes.css 不再为 .share-popup 单独开档（多出 ${shareSels.length} 处：${shareSels.join(' | ') || '无'}）`
);

/* A 档：22% 填充 + 10px 模糊，组里必须真的收着 .ctx-menu。 */
const aTier = (() => {
  const i = themesCode.indexOf("html[data-glass='on'] .dd-popup");
  if (i < 0) return '';
  const end = themesCode.indexOf('\n}', i);
  return end > i ? themesCode.slice(i, end + 2) : '';
})();
ok(aTier !== '', '能定位到浮层档 A 的选择器组（取不到时下面几条会假绿）');
ok(/\.ctx-menu/.test(aTier), '★ 浮层档 A 含 .ctx-menu（导出面板经它进档）');
ok(
  /var\(--glass-fill-float\)/.test(aTier) && /var\(--glass-blur-float\)/.test(aTier),
  '★ A 档配方是 22% + --glass-blur-float（与「更多」浮层逐项同值）'
);
ok(!/\.share-popup/.test(aTier), '.share-popup 不单独列进 A 档（靠 .ctx-menu 继承，不维护第二份名单）');

/* wire：线框语汇靠实底，导出面板随 .ctx-menu 进同一组。 */
const wireBody = (() => {
  const i = themesCode.indexOf("html[data-theme='wire'] .dd-popup");
  if (i < 0) return '';
  const end = themesCode.indexOf('\n}', i);
  return end > i ? themesCode.slice(i, end + 2) : '';
})();
ok(/\.ctx-menu/.test(wireBody), '★ wire 实底组含 .ctx-menu');
ok(/background:\s*var\(--surface\)/.test(wireBody), 'wire 下菜单档走实底 --surface（不靠半透明分层）');

/* 降级组：prefers-reduced-transparency 下回实底。 */
const dqIdx = themesCode.indexOf('@media (prefers-reduced-transparency: reduce)');
ok(dqIdx > 0, '存在 prefers-reduced-transparency 降级组');
ok(
  dqIdx > 0 && /html\[data-glass='on'\] \.ctx-menu/.test(themesCode.slice(dqIdx, dqIdx + 8000)),
  '★ 降级组里有 .ctx-menu（关掉透明度时面板回实底，不靠 .share-popup 单独登记）'
);

/* 组件侧：不得再出现「失效的 fallback 写法」。
 * 根因前提：--glass-fill-float 自 Beta.349 已提升到 :root，`var(..., --surface)`
 * 的回落永远不会触发 —— 关了毛玻璃也是 22% 半透明且没有 blur。 */
ok(/:root \{[^}]*--glass-fill-float/.test(themesCode), '（依据）--glass-fill-float 定义在 :root（fallback 失效的前提）');
for (const [label, src] of [
  ['ShareMenu（导出卡片）', shareMenu],
  ['EmojiPicker（表情浮层）', emojiPicker],
  ['TimePicker（时间弹层）', timePicker]
]) {
  const code = strip(src);
  ok(!/var\(--glass-fill-float,\s*var\(--surface\)\)/.test(code), `${label} 不得再写失效的 fallback 写法`);
}
/* 导出面板的实底由 .ctx-menu 给；上一条循环里它只需满足「没有失效 fallback」。 */
ok(
  /background:\s*var\(--surface\)\s*;/.test(ctxMenuBody) && /\bctx-menu\b/.test(shareCls),
  '★ ShareMenu（导出卡片）非玻璃态用实底 var(--surface)（经 .ctx-menu，不再自己写）'
);

done();
