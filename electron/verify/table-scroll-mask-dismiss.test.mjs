/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 「断点同源」两条断言适配首页两列新布局（home-cols 不再有窄屏断点，r-list 断点独立保留），断言语义改为防单列裸 1fr 横滚
 *
 * 两条 UI 契约（Beta.348 追加；经独立代码评审收紧断言）：
 *
 *  ① 含宽表格 / 长正文的栅格列必须允许收缩，横滚只在容器内发生。
 *     根因：裸 `1fr` 是 `minmax(auto, 1fr)` 的简写，弹性列最小尺寸取 min-content，
 *     会被 `.audit-scroll .tbl { min-width: 720px }` 撑开 → 整页横滚；
 *     容器自己的 `overflow: auto` 因为「没溢出」反而不出滚动条。
 *     正解 `minmax(0, 1fr)`：允许列收缩到 0，溢出交给容器消化。
 *     ★ 举一反三：PostView 的 .post-layout / .edit-layout 窄屏单列、Home 的
 *       .home-cols 窄屏单列，都是同一形态，本轮一并补齐。
 *     ★ .app-shell（base.css:280）的 `236px 1fr` 是例外：.main 自身有
 *       `min-width: 0`（base.css:307），主区已被约束，故不在本清单内。
 *
 *  ② 带虚焦遮罩的浮层「双击空白处才关闭」，单击仍禁止（Beta.350）。
 *     虚焦 = 遮罩 ::before 的 `backdrop-filter: blur(var(--mask-blur))`，
 *     由 mask-animation.test.mjs 守护，此处不重复断言。
 *     三类虚焦遮罩（modal-mask 通用弹窗 / iv-mask 看图器 / sp-mask 共享抽屉）
 *     全部复用 Mask.vue，故双击 .self 绑定只在这一处；看图器 .iv-wrap 铺满
 *     遮罩、遮罩本体点不到，故 .iv-stage 另挂一处（同类排查）。
 *     × 与 slot 透传的 requestClose 必须保留 —— 否则弹窗关不掉
 *     （Beta.348 起 footer 的取消/关闭按钮已删，右上 × 是唯一明确关闭入口）。
 *     透明遮罩 .pop-mask 与 6 个 A 档毛玻璃浮层**不属于**虚焦遮罩，
 *     继续保留点外部关闭（反向断言，防止后人「一刀切」误删）。
 *
 * 【断言活性说明】初版有三处被独立评审点破的弱断言，均已收紧：
 *   · 只查「文件里出现过 minmax(0,」→ 会被两栏态恒真、放过单列裸 1fr；
 *   · 读整份 Mask.vue 查 emit('close')/is-leaving → 注释里也有，恒真；
 *   · 只禁 `@click.self="requestClose"` 字面量 → 换个表达式就漏报。
 *   变异测试逐项验证过这些收紧后的断言确实会报红。
 *
 * 运行：node electron/verify/table-scroll-mask-dismiss.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/** 只取 <template> 段：script / style 与注释里常写着「不要点空白关闭」等说明，会误判。
 *  必须用贪婪匹配 —— ColorPicker / DatePicker 的模板里嵌套了 <template v-if>，
 *  非贪婪会在第一个内层 </template> 处截断，漏掉后面的 .pop-mask（与
 *  settings-card-gap.test.mjs 的 tpl 写法一致）。 */
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? m[1].replace(/<!--[\s\S]*?-->/g, '') : '';
};
/** 取某个 CSS 块的内容（从 { 到配对的 }），支持选择器与 @media at-rule */
const block = (css, selector) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[},])\\s*${esc}\\s*\\{`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  const start = css.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start + 1, i);
  }
  return null;
};
/** 裸 1fr 栅格列：值以 `1fr` 或 `<固定px> 1fr` 开头且不含 minmax —— 会被 min-content 撑宽 */
const hasBareFr = css => /grid-template-columns\s*:\s*(?:\d+(?:\.\d+)?px\s+)?1fr\s*[;!]/.test(css);

/* ============ 1. 表格内横滚（含同类栅格举一反三） ============ */
section('1. 操作日志只在表格容器内横滚');
{
  const settings = read('src/pages/SettingsPage.vue');
  const setLayout = block(settings, '.set-layout') || '';
  const media = block(settings, '@media (max-width: 1100px)') || '';

  ok(!!setLayout, '.set-layout 规则存在');
  ok(
    /grid-template-columns\s*:\s*210px\s+minmax\(0,\s*1fr\)/.test(setLayout),
    '★ 两栏弹性列写成 minmax(0, 1fr)：允许列收缩，溢出交给表格容器'
  );
  ok(
    !/grid-template-columns\s*:\s*210px\s+1fr\s*;/.test(setLayout),
    '★ 不得残留裸 `210px 1fr`（这是「整页横滚」的根因写法）'
  );
  ok(!!media, '窄屏 @media 规则存在');
  ok(
    /grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/.test(media),
    '★ 窄屏单列用 minmax(0, 1fr)（单列 1fr 同样会被表格撑宽）'
  );
  ok(!hasBareFr(media), '★ 窄屏块内不得残留裸 1fr');

  const audit = read('src/components/settings/AuditSection.vue');
  const scrollBlock = block(audit, '.audit-scroll') || '';
  ok(
    /overflow\s*:\s*auto|overflow-x\s*:\s*auto/.test(scrollBlock),
    '.audit-scroll 保留 overflow，横向滚动由它承载而非整页'
  );
  ok(
    /\.audit-scroll\s+\.tbl\s*\{[^}]*min-width\s*:/.test(audit),
    '.audit-scroll .tbl 保留 min-width（列不被挤压换行，才有可横滚的内容）'
  );

  // 举一反三：逐条锁「具体的栅格规则」，不靠「文件里出现过 minmax(0,」这种恒真判据。
  const gridGuards = [
    ['Home .home-cols 两栏', 'src/pages/Home.vue', /minmax\(0,\s*1\.4fr\)\s+minmax\(300px,\s*1fr\)/],
    ['LanShare 两栏', 'src/pages/LanShare.vue', /300px\s+minmax\(0,\s*1fr\)/],
    [
      'PostView .post-layout 单列',
      'src/pages/PostView.vue',
      /\.post-layout\s*\{[^}]*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/
    ],
    ['PostView with-versions 两栏', 'src/pages/PostView.vue', /minmax\(0,\s*1fr\)\s+300px/],
    ['PostView .edit-layout 两栏', 'src/pages/PostView.vue', /minmax\(0,\s*1\.6fr\)\s+minmax\(300px,\s*1fr\)/]
  ];
  const lostGuard = gridGuards.filter(([, p, re]) => !re.test(read(p))).map(([n]) => n);
  ok(
    lostGuard.length === 0,
    '举一反三：Home / LanShare / PostView 的宽内容栅格列均受 minmax(0,…) 保护' +
      (lostGuard.length ? ' → 缺：' + lostGuard.join(' | ') : '')
  );

  // 反向兜底：这四个承载宽内容的页面里，不许再出现任何裸 1fr 栅格列。
  // 单列 media 块同样受这条约束，堵住「两栏修了、单列漏了」的回归。
  // ★ Beta.398：把首页的 RecentPosts 也纳入扫描 —— 它的 .r-list 单列曾经写成裸 1fr，
  //   因为组件不在本文件的原扫描名单里而漏网。凡有「两栏→单列」media 块的列表都要管。
  const bare = [
    'src/pages/SettingsPage.vue',
    'src/pages/Home.vue',
    'src/pages/LanShare.vue',
    'src/pages/PostView.vue',
    'src/components/home/RecentPosts.vue'
  ].filter(p => hasBareFr(read(p)));
  ok(
    bare.length === 0,
    '★ 承载宽内容的页面与首页列表不得残留裸 1fr 栅格列（含窄屏单列）' +
      (bare.length ? ' → ' + bare.join(' | ') : '')
  );

  /* ★ Beta.405：断点语义随首页两列布局更新 ★
   * Beta.398 时：.home-cols 与 .r-list 两处断点必须同源（1280 整页单列），
   *   根因是两处断点不同步会让文章区在窄版式里仍是双列窄卡。
   * Beta.405 用户否掉三列等高、要求「左右两列」：Home.vue 已删除 .home-cols
   *   的窄屏断点（窗口最小宽 960px，两列恒成立），不再有「整页单列」这一态；
   *   近期文章的单列显示改由 RecentPosts.vue 自己的 .r-list 断点独立负责。
   * 故断言语义更新为：
   *   · .home-cols 不得再出现窄屏断点（防止有人偷偷恢复「整页单列」旧布局）；
   *   · .r-list 仍必须有自己的窄屏单列断点（保住「近期文章窄屏单栏」用户诉求）。
   * 下面 .r-list 窄屏单列受 minmax(0,1fr) 保护的断言继续守「不横滚」根因。 */
  const bp = (src, sel) => {
    const m = new RegExp(`@media\\s*\\(max-width:\\s*(\\d+)px\\)\\s*\\{[\\s\\S]{0,200}?${sel}`).exec(src);
    return m ? Number(m[1]) : 0;
  };
  const homeSrc = read('src/pages/Home.vue');
  const rpSrc = read('src/components/home/RecentPosts.vue');
  const bpHome = bp(homeSrc, '\\.home-cols');
  const bpList = bp(rpSrc, '\\.r-list');
  ok(bpHome === 0, `★ 首页不再有 .home-cols 整页单列断点（Beta.405 两列恒成立，实得 home-cols ${bpHome}px）`);
  ok(bpList > 0, `★ 近期文章 .r-list 仍保留自己的窄屏单列断点（实得 r-list ${bpList}px）`);
  /* ★ 断言前先剥注释 ★
   * 上一条最初写成「@media{] .r-list {…grid-template-columns}」的紧凑正则，
   * 结果因为本轮在 .r-list 里写了 12 行说明注释、字符窗口被撑爆而假红。
   * 这与 Beta.397 在 focus-glow 上踩的是同一类坑：**判据不能依赖注释长度**。
   * 取值一律在剥掉 /* *\/ 后的文本上做，注释写多长都不影响语义断言。 */
  const rpNoCmt = rpSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(
    /@media\s*\(max-width:\s*\d+px\)\s*\{\s*\.r-list\s*\{\s*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/.test(rpNoCmt),
    '★ .r-list 窄屏单列受 minmax(0,1fr) 保护'
  );
}

/* ============ 2. 虚焦遮罩：双击空白才关闭（单击仍禁） ============ */
section('2. 虚焦遮罩双击空白才关闭，单击仍禁');
{
  const maskTpl = tpl(read('src/components/Mask.vue'));
  const lightboxTpl = tpl(read('src/components/post/ImageLightbox.vue'));
  const modalTpl = tpl(read('src/components/Modal.vue'));
  const shareTpl = tpl(read('src/components/SharePanel.vue'));
  // 禁止任何「单击」.self 绑定，不限定表达式字面量 —— 换个写法也漏不掉。
  // 双击绑定前缀不同，不落在本判据内；二者边界分别锁。
  const selfBind = s => /@(?:click|mousedown)\.self\s*=/.test(s);

  ok(!selfBind(maskTpl), '★ Mask.vue 不再有任何 @click.self / @mousedown.self（单击空白不关闭）');
  ok(!selfBind(lightboxTpl), '★ 看图器 .iv-wrap / .iv-stage 不再有任何单击 .self 关闭');
  ok(!selfBind(modalTpl) && !selfBind(shareTpl), '★ Modal / SharePanel 模板也不得把「单击空白关闭」搬进去（同类排查）');

  // Beta.350 正向：双击空白才是新规格，三类虚焦遮罩全覆盖。
  // 遮罩本体 + 看图器舞台（.iv-wrap 铺满遮罩，遮罩本体点不到）各一处。
  ok(/@dblclick\.self="requestClose"/.test(maskTpl), '★ Beta.350：Mask.vue 遮罩本体双击空白才关闭（.self 排除内容区）');
  ok(/@dblclick\.self="requestClose"/.test(lightboxTpl), '★ Beta.350：看图器 .iv-stage 舞台空白也支持双击关闭');

  // 正向：明确关闭入口与退场动画路径必须保留，否则「禁了点空白」等于关不掉
  const mask = read('src/components/Mask.vue');
  const modal = read('src/components/Modal.vue');
  const share = read('src/components/SharePanel.vue');
  const lightbox = read('src/components/post/ImageLightbox.vue');

  ok(/defineExpose\(\{\s*requestClose\s*\}\)/.test(mask), 'Mask 仍 defineExpose requestClose（供父组件 ref 调用）');
  ok(/<slot\s+:requestClose="requestClose"/.test(mask), 'Mask 仍把 requestClose 透传给 slot（右上 × 走这条退场路径）');
  ok(/@click="requestClose"/.test(modal), 'Modal 头部 × 仍调 requestClose');
  ok(/@click="requestClose"/.test(share), '共享抽屉关闭按钮仍调 requestClose');
  ok(/@click\.stop="requestClose"/.test(lightbox), '看图器右上 × 仍调 requestClose');

  // 只查 script 段、且剥掉 JS 注释：文件头的 /** … */ 里也写着 emit('close') /
  // .is-leaving，只缩范围到 script 仍会恒真（独立评审 + 变异测试两次验证过）。
  const stripJs = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const maskScript = stripJs(/<script setup>([\s\S]*?)<\/script>/.exec(mask)?.[1] || '');
  ok(
    /function finish\s*\(/.test(maskScript) &&
      /emit\('close'\)/.test(maskScript) &&
      /leaving\.value\s*=\s*true/.test(maskScript),
    '退场动画时序（finish → emit close、leaving 置位）在 script 里真实存在，非注释恒真'
  );

  // 反向（举一反三的核心）：非虚焦浮层继续保留点外部关闭，不得被一刀切。
  // 6 个 A 档毛玻璃浮层分两组实现，透明遮罩第三组，都要继续保留。
  const docOutside = [
    'src/components/SkinPopup.vue',
    'src/components/Dropdown.vue',
    'src/components/ContextMenu.vue',
    'src/components/post/ShareMenu.vue'
  ];
  const maskOutside = [
    'src/components/ColorPicker.vue',
    'src/components/DatePicker.vue',
    'src/components/post/EmojiPicker.vue'
  ];
  // 两处都要锁：函数定义 + 真的把 onDocMouseDown 注册到 document 的 mousedown。
  // 只查「标识符出现过」会被死代码骗过（变异测试验证过：函数改名但注册行残留时恒真）。
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 关窗处理也可由公共实现 usePopupMenu 提供
     （右键菜单等三处已合一）；但公共实现本身必须真的有函数 + 注册行，否则 viaShared 会变成空口白话。 */
  const popupMenuSrc = read('src/composables/usePopupMenu.js');
  ok(
    /function onDocMouseDown\s*\(/.test(popupMenuSrc) &&
      /addEventListener\('mousedown', onDocMouseDown, true\)/.test(popupMenuSrc),
    '★ 公共实现 usePopupMenu 仍有 document mousedown 关窗处理（capture 阶段）'
  );
  const lostDoc = docOutside.filter(p => {
    const s = read(p);
    const own =
      /function onDocMouseDown\s*\(/.test(s) && /addEventListener\(\s*'mousedown'\s*,\s*onDocMouseDown\b/.test(s);
    const viaShared = /usePopupMenu\(\{/.test(s) && /onClose:/.test(s);
    return !own && !viaShared;
  });
  const lostMask = maskOutside.filter(p => !/@mousedown\.self=/.test(tpl(read(p))));
  ok(
    lostDoc.length === 0 && lostMask.length === 0,
    '6 个 A 档毛玻璃浮层 + Emoji 仍保留点外部关闭' +
      (lostDoc.length ? ' → 文档监听缺：' + lostDoc.join(' | ') : '') +
      (lostMask.length ? ' → 透明遮罩缺：' + lostMask.join(' | ') : '')
  );
}

done();
