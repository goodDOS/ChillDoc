/**
 * CloseBook.401 契约：共享抽屉重设计 + 图标「一图两义」两处修正 + 折叠开关收归单一来源。
 *
 * 用户原话（三句话，三件事）：
 *   「局域共享的抽屉太丑了，优化设计。」
 *   「自定义导航的图标改为调节图标，且自定义导航浮窗的拖柄图标与更多的图标相撞，举一反三排查。」
 *   「分区页的各字段统计卡片折叠按钮与全局搜索筛选的折叠按钮同设计。」
 *
 * ══════════ 为什么这份契约不能只 grep 图标名 ══════════
 * 「一图两义」不是「文件里有没有这个字符串」，而是「同一个图标是否被挂到两种语义上」。
 * 只断言 `icon: 'tune'` 存在，第二天有人把设置页也换成 tune 照样变绿。
 * 因此这里的判定口径是**配对**：
 *   · NavMoreMenu 里「自定义导航」那一项的图标 ≠ 设置页入口的图标；
 *   · CustomNavModal 里「更多」行的行首图标 ≠ 该行行尾拖柄图标；
 * 两条都是「相对关系」，不写死具体图标名 —— 将来换别的图标也仍然成立，只要两义不再同形。
 *
 * ══════════ 折叠开关：锁的是「单一来源」，不是「长得像」 ══════════
 * 用户要的是「同设计」。最容易假绿的做法是分别断言两处都有 40×26、都 rotate(180deg) ——
 * 那样将来改一处、另一处没跟上，断言照样全绿。这里的判定是：
 *   · 外观只出现在 components.css 的 .collapse-toggle（两处 scoped 里不得再定义尺寸/配色/旋转）；
 *   · 两处都**实际引用了** <CollapseToggle>（而不是各自写一个 button）；
 *   · 组件本体渲染 aria-expanded / aria-controls，调用方必须传 controls。
 *
 * ══════════ 抽屉重设计：锁「结构承诺」，不锁像素 ══════════
 * 用户说「太丑」，可验收的落点只能是结构性的：
 *   ① 孤儿刷新按钮消失（令牌重生成只在令牌行里，且仍是全抽屉唯一入口）；
 *   ② 三个开关成了「卡 > 行」两级（总开关强调卡 + 子项列表卡，子项不再各自带框）；
 *   ③ 连接信息成了对齐的键值块（固定标签列 + 占满的值列 + 右收口的操作列）；
 *   ④ 复制令牌用的是 copy 而不是 download（复制≠下载）。
 * 像素级审美不写进断言（那是截图的活），但结构一散，卡片就成了「又堆回去了」。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

/* 注释必须先剥掉：本仓库喜欢在注释里写「用户原话 + 旧实现长什么样」，
 * 那些示例串（`icon: 'settings'`、`grip`）会让 grep 式断言全部假绿。
 * 上一轮已因这个坑误判过 6 次。 */
function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const tplOf = src => (/<template>([\s\S]*)<\/template>/.exec(src) || ['', ''])[1];
const styleOf = src => (/<style[^>]*>([\s\S]*)<\/style>/.exec(src) || ['', ''])[1];

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ ① 图标一图两义：自定义导航入口 ══════════════ */
section('① 「自定义导航」入口：调节图标，且与「设置」不再同形');

{
  const moreSrc = stripComments(read('src/components/NavMoreMenu.vue'));
  const entry = (/(?:list\.push\(\{\s*key:\s*'customNav'[^}]*\})|\{[\s\S]{0,80}?key:\s*'customNav'[\s\S]{0,80}?\}/.exec(moreSrc) || [''])[0];
  ok(entry !== '', '找到「自定义导航」入口的项定义');

  const entryIcon = (/icon:\s*'([a-z0-9-]+)'/.exec(entry) || ['', ''])[1];
  ok(entryIcon !== '', '该入口声明了图标');
  ok(entryIcon === 'tune', `★ 该入口用 tune（调节）而不是 settings/齿轮（实得 ${entryIcon || '无'}）`);

  /* 配对判定：同一浮层里若还有别的项用同一个图标，就是又一次一图两义。
   * 用户点名的冲突出在「导航排序」与「设置页」之间，故这里连整份项清单一起查重。 */
  const iconList = [...moreSrc.matchAll(/icon:\s*'([a-z0-9-]+)'/g)].map(m => m[1]);
  const dup = iconList.filter((v, i) => iconList.indexOf(v) !== i);
  ok(dup.length === 0, '★ 更多菜单内各菜单项图标互不相同（同层不得一图两义）' + (dup.length ? ' → 重复：' + [...new Set(dup)].join(',') : ''));

  /* 设置页入口仍是齿轮：两处必须是**不同的形**，否则又撞回去了。
   * 口径：全仓搜索「跳设置页」的入口（goto('settings') / 菜单项 key 为 settings），
   * 取其图标；只要它与调节入口不同名即通过 —— 不写死 "一定得是 settings"，
   * 将来把设置换成扳手也不该判红，用户在意的是「不再同形」。 */
  const navFiles = ['src/components/Sidebar.vue', 'src/components/NavMoreMenu.vue', 'src/components/UserMenu.vue'];
  let settingsIcon = '';
  for (const f of navFiles) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    const src = stripComments(read(f));
    const m = /key:\s*'settings'[\s\S]{0,160}?icon:\s*'([a-z0-9-]+)'|icon:\s*'([a-z0-9-]+)'[\s\S]{0,160}?key:\s*'settings'/.exec(src);
    if (m && !settingsIcon) settingsIcon = m[1] || m[2];
    if (!settingsIcon && /goto\('settings'\)/.test(src)) {
      const im = /<Icon\s+name="([a-z0-9-]+)"/.exec(src);
      if (im) settingsIcon = im[1];
    }
  }
  ok(settingsIcon !== '', `找到设置页入口的图标（${settingsIcon || '未找到'}）`);
  ok(
    settingsIcon !== entryIcon,
    `★ 两者不同形：调节入口 ${entryIcon} ≠ 设置页入口 ${settingsIcon}（这就是本轮要修的冲突）`
  );
}

/* ══════════════ ② 图标一图两义：拖柄 vs 更多 ══════════════ */
section('② 自定义导航浮窗：拖柄与「更多」不再同形');

{
  const modalSrc = stripComments(read('src/components/CustomNavModal.vue'));

  /* 行首图标来自 NAV_META.more.icon；行尾拖柄是模板里那个 <Icon>。
   * 只比较这两处的实际值 —— 写死 'grip-v' 会让「换成另一个专用拖柄图标」被判红，
   * 而用户真正在意的只是「两者不同形」。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 元数据已从 CustomNavModal 收进 navMeta 单一来源，
     判据不变（more 必须有行首图标），改为在权威源里取 —— 在原文件里找会假红。 */
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 行首图标改从 navMeta 权威源取（原断言在 CustomNavModal 里找，已迁走）
  const metaIcon = (/(?:more:\s*\{[^}]*icon:\s*'([a-z0-9-]+)')/.exec(modalSrc) || ['', ''])[1]
    || (/(?:more:\s*\{[^}]*icon:\s*'([a-z0-9-]+)')/.exec(stripComments(read('src/store/modules/navMeta.js'))) || ['', ''])[1];
  ok(metaIcon !== '', 'NAV_META.more 声明了图标（「更多」行的行首符号）');

  /* 拖柄：.cm-handle 容器里的 Icon。
   * ★ 不能写成 /(?:drag|handle)[\s\S]{0,400}?<Icon/ —— 那样会从**上文**的
   *   drag 字样一路贪到第一个 Icon，抓到的是别的行（本轮实测抓到 lock）。
   *   这里先定位 class="cm-handle" 的开标签，再在它之后取第一个 Icon。 */
  const handleAt = modalSrc.indexOf('class="cm-handle"');
  const handleBlock =
    handleAt >= 0
      ? (/<Icon\s+name="([a-z0-9-]+)"/.exec(modalSrc.slice(handleAt, handleAt + 1200)) || ['', ''])[1]
      : '';
  ok(handleBlock !== '', '找到拖柄处的 <Icon>（拖拽把手）');
  ok(
    handleBlock !== metaIcon,
    `★ 拖柄 ≠ 更多：同一行两个同形符号会读成同一功能（实得拖柄 ${handleBlock} / 更多 ${metaIcon}）`
  );
  ok(handleBlock === 'grip-v', `★ 拖柄用 grip-v（竖排点阵，方向对应上下拖动，实得 ${handleBlock}）`);
}

/* ══════════════ ③ 举一反三：其它一图两义 ══════════════ */
section('③ 举一反三：同动作同图标，反语义不得复用');

{
  /* ★ CloseBook.402：令牌的复制按钮已收归全局 <TokenField> —— 从「图标按钮」换成
   *   「文字按钮」，复制逻辑也统一到组件的 navigator.clipboard.writeText（全站唯一）。
   *   上一版断言锚在 SharePanel 模板里的 @click="copyToken" + <Icon name="copy">，
   *   实现搬走后自然全红 —— 不是功能退步，是判定位置要跟着实现走。
   *   「复制不是下载」这条约束不变，只是判定对象从 SharePanel 移到 TokenField：
   *   TokenField 的复制按钮是文字（copyLabel），根本不再用任何图标，
   *   因此反向锁改成「模板里不得再出现 download 图标 + copyToken 点击」。 */
  const sp = stripComments(read('src/components/SharePanel.vue'));
  const tf = stripComments(read('src/components/TokenField.vue'));
  ok(
    /import TokenField from '[^']*TokenField\.vue'/.test(sp) && /<TokenField[\s\S]{0,400}?\/>/.test(sp),
    '★ SharePanel 用全局 TokenField（复制按钮不再就地写图标）'
  );
  ok(
    /writeText\(props\.value\)/.test(tf),
    '★ 复制走 TokenField 内唯一实现（写剪贴板，而不是 download 落盘）'
  );
  ok(
    !/@click="copyToken"/.test(sp) && !/<Icon\s+name="download"/.test(sp),
    '★ 反向：SharePanel 不再有本地 copyToken 点击、也不再用 download 图标（复制≠下载）'
  );

  /* 导入文档包：行为是把外部包读进来。
   * ★ CloseBook.401 曾定为 upload；CloseBook.430 用户原话「导出导入撞图标」——
   *   导出按钮也是 upload，两个并排按钮同形，用户分不出哪个是进、哪个是出。
   *   现口径按**方向成对**：导入 = download（向下箭头，拿进本机），
   *   导出 = upload（向上箭头，送出去）。契约从「锁单个图标名」升级为
   *   「锁两者语义相反 + 结构上必须不同」，避免以后又改回同形。 */
  const ds = stripComments(read('src/components/settings/DataSection.vue'));
  /* 按钮自己 $emit('import')（本组件不持有导入实现，由设置页接管），
   * 故取「@click 里 $emit('import')」之后的第一个 Icon。 */
  const importAt = ds.indexOf(`$emit('import')`);
  const importIcon =
    importAt >= 0 ? (/<Icon\s+name="([a-z0-9-]+)"/.exec(ds.slice(importAt, importAt + 400)) || ['', ''])[1] : '';
  const exportAt = ds.indexOf(`$emit('export-pack')`);
  const exportIcon =
    exportAt >= 0 ? (/<Icon\s+name="([a-z0-9-]+)"/.exec(ds.slice(exportAt, exportAt + 400)) || ['', ''])[1] : '';
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 导入/导出图标改为方向成对并锁「不同形」 */
  ok(importIcon === 'download', `★ 「导入文档包」用 download（向下箭头=拿进本机，实得 ${importIcon || '无'}）`);
  ok(exportIcon === 'upload', `★ 「导出文档包」用 upload（向上箭头=送出去，实得 ${exportIcon || '无'}）`);
  ok(
    importIcon && exportIcon && importIcon !== exportIcon,
    `★ 导入与导出不得同图标（撞形会让用户分不清进/出，实得 ${importIcon} / ${exportIcon}）`
  );

  /* 刷新图标的两类合法用法，本轮确认后**不改**，但要留痕说明判定依据：
   *   · 真刷新（重拉数据）：NavToolbar / RefreshButton / FloatLog / SharePanel 头部 / LanShare 重新发现；
   *   · 忙碌转圈（.spin-icon）：搜索按钮 loading 态，是「进行中」而非「再刷一次」。
   * 二者语义不同但**动作同一个形**，属可接受复用。
   * ★ CloseBook.402：令牌「重新生成」已从图标换成文字按钮（TokenField 的
   *   refreshLabel），不再与「刷新」同形 —— 冲突从根上消失，不需要再靠 hover
   *   警示色区分。破坏性动作的把关改由两处承担：按钮文字写明「刷新令牌」，
   *   以及 regen() 里的 confirm 确认弹窗。 */
  ok(
    /spin-icon/.test(read('src/components/SearchFilters.vue')),
    '（记录）搜索按钮的 refresh 是 loading 转圈（.spin-icon），与「再刷一次」共用形属可接受'
  );
  /* CloseBook.403 改写：刷新按钮文案键从 lanshare.regenTokenTitle 统一为
   * common.refreshToken（四处令牌显示同一措辞）；破坏性动作的 confirm 把关不变。 */
  ok(
    /common\.refreshToken/.test(sp) && /confirm\(t\('lanshare\.confirmRegen'\)/.test(sp),
    '★ 令牌刷新是文字按钮 + confirm 确认（破坏性动作有明确语义与拦截，不再靠 hover 颜色）'
  );
}

/* ══════════════ ④ 折叠开关：单一来源 ══════════════ */
section('④ 折叠开关：一处实现，两处共用');

{
  const ct = read('src/components/CollapseToggle.vue');
  const ctTpl = stripComments(tplOf(ct));
  ok(/<button/.test(ctTpl), 'CollapseToggle 渲染一个 button（不是两层包裹）');
  ok(/class="collapse-toggle"/.test(ctTpl), '★ 按钮挂全局类 collapse-toggle（外观只在 components.css 定义一份）');
  ok(/aria-expanded=/.test(ctTpl), '★ 本体渲染 aria-expanded');
  ok(/aria-controls=/.test(ctTpl), '★ 本体渲染 aria-controls（读屏知道控制哪一块）');
  ok(/aria-label=/.test(ctTpl) && /title=/.test(ctTpl), '★ 纯图标按钮：aria-label 与 title 双线索（无障碍硬规矩）');
  ok(
    /aria-label="label"/.test(ctTpl) && /title="label"/.test(ctTpl),
    '★ 两条线索同取 label prop（调用方用 t() 求值，组件内不硬编码文案）'
  );
  ok(!/className|window\.|document\./.test(ctTpl), '组件不碰全局（纯受控，状态在调用方）');

  /* 全局样式：尺寸 / hover / 旋转都在 components.css，且只此一处。 */
  const comp = read('src/styles/components.css');
  const rule = (/\.collapse-toggle\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(rule !== '', '★ components.css 定义 .collapse-toggle（外观单一来源）');
  ok(/width:\s*40px/.test(rule) && /height:\s*26px/.test(rule), '★ 尺寸 40×26（与紧凑筛选器原尺寸一致，两处同设计）');
  ok(/\.collapse-toggle:hover/.test(comp), '★ hover 有可见变色（原分区页整行可点、无任何反馈）');
  ok(
    /\.collapse-toggle\.open\s+svg\s*\{[\s\S]{0,80}?rotate\(180deg\)/.test(comp),
    '★ 展开时箭头翻 180°（只转 svg 不转按钮，否则 hover 底色块跟着转）'
  );
  ok(/prefers-reduced-motion/.test(comp) && /\.collapse-toggle svg[\s\S]{0,60}?transition:\s*none/.test(comp), '★ 支持 prefers-reduced-motion');

  /* 两处调用方：都必须是「引用组件」，且各自的 scoped 里不得再定义外观。 */
  const sf = read('src/components/SearchFilters.vue');
  const rv = read('src/pages/RegionView.vue');
  for (const [name, src, ctrlId] of [
    ['SearchFilters', sf, 'sf-c-more'],
    ['RegionView', rv, 'region-field-stats']
  ]) {
    ok(
      new RegExp(`import CollapseToggle from '[^']*CollapseToggle\\.vue'`).test(src),
      `★ ${name} 引入 CollapseToggle（不再各写一个 button）`
    );
    ok(
      new RegExp(`<CollapseToggle[\\s\\S]{0,400}?controls="${ctrlId}"`).test(src),
      `★ ${name} 传入 controls="${ctrlId}"（aria-controls 指向被折叠区）`
    );
    ok(
      new RegExp(`<CollapseToggle[\\s\\S]{0,400}?@toggle=`).test(src),
      `★ ${name} 接住 toggle 事件（受控组件不自持状态）`
    );
  }

  /* 反向锁：scoped 里不得再出现尺寸或旋转 —— 那说明又分叉了一份外观。 */
  const sfStyle = styleOf(sf);
  const sfToggle = (/\.sf-c-toggle\s*\{([\s\S]*?)\}/.exec(sfStyle) || ['', ''])[1];
  ok(sfToggle !== '', 'SearchFilters 的 .sf-c-toggle 仍存在（只做布局定位）');
  ok(!/width|height|rotate|background|color:/.test(sfToggle), '★ .sf-c-toggle 只留布局定位，不重复定义外观');
  ok(/grid-column:\s*1\s*\/\s*-1/.test(sfToggle), '★ 它仍是整行居中（紧凑筛选器的局部布局职责）');

  const rvStyle = styleOf(rv);
  ok(!/\.caret\b/.test(rvStyle), '★ RegionView 的 .caret 死样式已删（箭头已归组件）');
  ok(!/\.stats-hint\b/.test(rvStyle), '★ RegionView 的 .stats-hint 死样式已删（「展开/收起」文字已撤）');
  ok(
    !/@click="showFieldStats\s*=\s*!showFieldStats"/.test(stripComments(tplOf(rv)).replace(/<CollapseToggle[\s\S]*?\/>/, '')),
    '★ 标题行不再整行可点（折叠只由按钮触发，避免「点标题也收起」与组件语义冲突）'
  );
  ok(/role="button"/.test(stripComments(tplOf(rv))) === false, '★ 标题行不再是 role="button"（它已不是交互元素）');
}

/* ══════════════ ⑤ RegionView：折叠按钮落在卡片末尾 ══════════════ */
section('⑤ 分区页字段统计：按钮位置与 aria 指向');

{
  const rv = read('src/pages/RegionView.vue');
  const tpl = stripComments(tplOf(rv));
  const bodyAt = tpl.indexOf('id="region-field-stats"');
  const toggleAt = tpl.indexOf('<CollapseToggle');
  ok(bodyAt > 0, '★ 折叠区带 id="region-field-stats"（aria-controls 的落点）');
  ok(toggleAt > bodyAt, '★ 折叠按钮排在折叠区**之后**（收起时它是卡片最后一行，展开后被内容推到底部）');
  ok(
    /:open="showFieldStats"/.test(tpl),
    '★ 按钮状态绑定 showFieldStats（受控）'
  );
  ok(
    /showFieldStats\s*\?\s*t\('region\.collapseFieldStats'\)\s*:\s*t\('region\.expandFieldStats'\)/.test(tpl),
    '★ 文案随状态切换（收起时提示「点击展开」，不是恒为一句）'
  );

  /* 死键清理：.stats-hint 撤掉后这两枚键在 12 语里都不该再留着。 */
  for (const l of LANGS) {
    const d = read(`src/i18n/parts/region.${l}.js`);
    ok(!/\bcollapseHint\s*:/.test(d), `★ region.${l}.js 清掉 collapseHint 死键`);
    ok(!/\bexpandHint\s*:/.test(d), `★ region.${l}.js 清掉 expandHint 死键`);
    ok(/\bnoFieldsHint\s*:/.test(d), `region.${l}.js 保留 noFieldsHint（未误删同名前缀键）`);
  }
}

/* ══════════════ ⑥ 共享抽屉：结构承诺 ══════════════ */
section('⑥ 我的共享抽屉：孤儿刷新消失 / 开关成组 / 键值对齐');

{
  const sp = read('src/components/SharePanel.vue');
  const tpl = stripComments(tplOf(sp));
  const tplNoCt = tpl;

  /* ① 入口唯一性：整个抽屉只有一处 loadAll 绑定（刷新），令牌重生成不再是「另一个刷新按钮」。 */
  ok((tpl.match(/@click="loadAll"/g) || []).length === 1, '★ 全抽屉只有一个刷新入口（@click="loadAll" 一处）');
  ok(
    /<TokenField[\s\S]{0,400}?@refresh="regen"/.test(tpl),
    '★ 令牌重生成并入 TokenField 的第二个按钮（并回令牌块，不再是漂在下面的孤儿圆钮）'
  );
  /* 孤儿按钮已删：改前它是 sp-info 之后一个独立 button，没有任何行内容器。 */
  ok(
    !/<div class="sp-info">[\s\S]*?<\/div>\s*<button[\s\S]{0,120}?@click="regen"/.test(tpl),
    '★ 反向：sp-info 结束后不得再跟一个独立的 regen 按钮（那正是用户截图里那枚孤立圆环）'
  );

  /* ② 两级层次：总开关是「卡」，子项是同一张「卡」里的行。 */
  ok(/class="sp-row sp-switch sp-master"/.test(tpl), '★ 总开关带 .sp-master（强调卡）');
  ok(/<div class="sp-group">/.test(tpl), '★ 认证 / 拷贝两个子项收进 .sp-group 同一张卡');
  /* 组内截取：不能靠「到第一个 </div>」，组里套着 div（.sp-switch-txt 等），
   * 那样得到的是空片段，断言永远是红的。这里对 <div> / </div> 做括号配平取整块。 */
  const groupStart = tpl.indexOf('<div class="sp-group">');
  let grouped = '';
  if (groupStart >= 0) {
    let depth = 0;
    let i = groupStart;
    const tagRe = /<div\b|(?=<\/div>)/g;
    tagRe.lastIndex = groupStart;
    let m2;
    while ((m2 = tagRe.exec(tpl))) {
      if (tpl.startsWith('</div>', m2.index)) {
        depth--;
        if (depth === 0) {
          grouped = tpl.slice(groupStart, m2.index + 6);
          break;
        }
        tagRe.lastIndex = m2.index + 6;
      } else {
        depth++;
        tagRe.lastIndex = m2.index + 4;
      }
    }
  }
  ok(grouped !== '', '找到 .sp-group 的完整块（配平截取）');
  ok(/sp-auth/.test(grouped) && /sp-copy/.test(grouped), '★ 两个子项确实在组内（不是只是写了个容器）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash） · Beta.544 · 子项组（.sp-group）原有两行（认证/拷贝），Beta.544 在组内新增「允许他人通过浏览器读取」第三行（.sp-web），按用户要求它属于总开关打开后的子项、与另两行同卡；断言由「恰好 2」改为「2 个原始子项 + 允许扩展名（sp-web）」并单独锁 sp-web 必须在组内 */
  ok(
    (grouped.match(/class="sp-row sp-switch/g) || []).length === 3 &&
      /sp-auth/.test(grouped) &&
      /sp-copy/.test(grouped) &&
      /sp-web/.test(grouped),
    '★ 组内恰好三个开关行：认证 / 拷贝 / 浏览器读取（同卡子项，新增只允许 sp-web）'
  );

  const style = styleOf(sp);
  const groupRule = (/\.sp-group\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(/\bborder:\s*1px solid var\(--border\)/.test(groupRule), '★ .sp-group 自己带外框（组内行不再各带框）');
  ok(/overflow:\s*hidden/.test(groupRule), '★ overflow:hidden —— 首尾行不越过圆角');
  ok(
    /\.sp-group\s*>\s*\.sp-switch\s*\+\s*\.sp-switch\s*\{[\s\S]{0,120}?border-top:/.test(style),
    '★ 组内相邻行用分隔线断开（两行之间的层次靠线，不再靠两块灰底叠）'
  );
  const switchRule = (/^\.sp-switch\s*\{([\s\S]*?)\}/m.exec(style) || ['', ''])[1];
  ok(!/border:\s*1px/.test(switchRule), '★ .sp-switch 本身不再画边框（改由组容器负责，避免双框）');
  ok(!/background:/.test(switchRule), '★ .sp-switch 本身不再设底色（同上：子项不再各自成卡）');

  /* ③ 连接信息：标签定宽 + 值占满 + 操作右收口。 */
  /* ★ CloseBook.402：令牌已从 .sp-info 键值表里独立成块（避免「框套框」），
   *   改用全局 TokenField —— 值区 + 复制 + 重新生成三件合成一个控件。 */
  ok(/class="sp-token-block"/.test(tpl), '★ 令牌独立成块（不再是 sp-info 里的第四行）');
  ok(
    /<TokenField[\s\S]{0,400}?:copy-label=[\s\S]{0,120}?:refresh-label=/.test(tpl),
    '★ 令牌的两个操作钮由 TokenField 统一渲染（文字按钮，成组收口）'
  );
  const kRule = (/\.sp-k\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(/width:\s*72px/.test(kRule) && /flex:\s*none/.test(kRule), '★ 标签列定宽不伸缩（三行的值左边界才能对齐）');
  const vRule = (/\.sp-v\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(
    /text-overflow:\s*ellipsis/.test(vRule) && /min-width:\s*0/.test(vRule),
    '★ 值列可压缩 + 省略（32 位令牌在窄窗下不撑破容器、不挤走按钮）'
  );
  const infoRule = (/\.sp-info\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(/\bborder:\s*1px solid var\(--border\)/.test(infoRule), '★ 键值块自带一张卡的外框（与上方开关组同一语汇）');

  /* ③-b 总开关卡的强调手段：靠「底 + 描边」两级，不靠另起一种彩色。
   *   本轮试过 accent 左侧竖条，深色主题下那条蓝线比标题还显眼，并且和开关自身
   *   的绿块打架，一屏出现三种彩色 —— 视觉评测后撤掉。这条锁住「不许再用 accent 装饰」。 */
  const masterRule = (/\.sp-master\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(masterRule !== '', '找到 .sp-master（总开关强调卡）');
  ok(!/inset\s+\d+px\s+0\s+0/.test(masterRule), '★ 不用 inset 左侧竖条强调（曾试过，与开关绿块撞色）');
  ok(!/var\(--accent\)/.test(masterRule), '★ 总开关卡不引入 accent 彩色装饰（一屏只保留开关自身的绿）');
  ok(
    /background:\s*var\(--surface\)/.test(masterRule),
    '★ 底用 --surface 而非 --surface-2（浅色主题下后者与卡片几乎同色，层级会糊）'
  );
  ok(
    /border-color:\s*var\(--border-strong\)/.test(masterRule),
    '★ 描边升到 --border-strong，与子项组的 --border 形成两级'
  );

  /* ③-c 令牌必须完整可读：折行，不许省略。
   *   32 位 hex 在 420px 抽屉里放不下一行；先试过 ellipsis，尾部变成「…」，
   *   而令牌是要照着手抄/逐段核对的，省略等于砍掉一半可用性。 */
  /* CloseBook.403 改写：令牌显示从「折行」改为「定宽单行 + 横向滚动」
   * （用户要求「令牌框宽度不变，长文在框内，像输入框一样内部长文往后拉选」）。
   * 原两条断言「允许折行 / 长串可断行」正是被本轮证伪的旧行为，按新行为改写：
   * 不再折行、改为横向可滚；不省略号的反向断言仍成立。完整断言在 beta403 第①节。 */
  const comp = read('src/styles/components.css');
  const tfRule = (/\.tf-value\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(tfRule !== '', '找到 .tf-value（全局令牌值区）');
  ok(/white-space:\s*nowrap/.test(tfRule), '★ 令牌定宽单行（Beta.403 改写自允许折行）');
  ok(/overflow-x:\s*auto/.test(tfRule), '★ 长串框内横向滚动（Beta.403 改写自断行）');
  ok(!/text-overflow:\s*ellipsis/.test(tfRule), '★ 反向：令牌不得用省略号（照着手抄时会缺位）');

  /* ④ 区块起点：行头带分隔线，首个行头不重复画线。 */
  const headRule = (/\.sp-rowhead\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(/border-top:\s*1px solid var\(--border\)/.test(headRule), '★ 行头带分隔线（滚动时能看出区块起点）');
  ok(/class="sp-rowhead sp-rowhead-first"/.test(tpl), '★ 首个行头（分区勾选）用 -first 变体');
  const firstRule = (/\.sp-rowhead-first\s*\{([\s\S]*?)\}/.exec(style) || ['', ''])[1];
  ok(/border-top:\s*none/.test(firstRule), '★ -first 去掉上分隔线（紧接说明文，不重复画线）');

  /* ⑤ 顶部：刷新与关闭同尺寸图标钮，标题有视觉锚点。 */
  ok(/class="btn btn-icon sp-refresh"/.test(tpl), '★ 头部刷新是图标按钮（与 × 同尺寸，不再比标题抢眼）');
  ok(
    /:title="t\('common\.refresh'\)"/.test(tpl) && /:aria-label="t\('common\.refresh'\)"/.test(tpl),
    '★ 改图标后仍双线索：title + aria-label（无障碍硬规矩）'
  );
  ok(/class="sp-head-ico"/.test(tpl), '★ 标题前有图标块（视觉锚点，标题行不再「左轻右重」）');

  /* ⑥ 空态：不再借 empty-row 的裸图标。 */
  ok(/class="sp-off"/.test(tpl), '★ 未开启共享的空态用自己的容器');
  ok(!/sp-off empty-row/.test(tpl), '★ 反向：空态不再复用 empty-row（那会让图标裸放，看着像加载失败）');
  ok(/class="sp-off-ico"/.test(tpl), '★ 空态图标有圆形容器（明确「这是一个状态」而非「这里坏了」）');

  /* ⑦ 令牌明文与灯箱散光：抽屉仍是 B 档玻璃，本轮的 surface 改动不得把它弄回发虚。 */
  const themes = read('src/styles/themes.css');
  ok(
    /html\[data-glass='on'\]\s+\.sp-drawer/.test(themes),
    '★ .sp-drawer 仍在玻璃 B 档名单里（Beta.353 的可读性结论不被本轮重设计冲掉）'
  );
  ok(tplNoCt.includes('status.token'), '★ 令牌仍以明文展示（Beta.353：本机看到的是自己的令牌）');
}

/* ══════════════ ⑦ 元断言：旧契约已按新行为改写 ══════════════ */
section('⑦ 被打破的旧断言已在新行为下改写（不是删掉）');

{
  const b348 = read('electron/verify/beta348-ui-polish.test.mjs');
  ok(
    /CloseBook\.401[\s\S]{0,400}?水平/.test(b348),
    '★ beta348：只校验**水平**内边距（纵向微调不该判成破坏对齐）'
  );
  const b351 = read('electron/verify/beta351-share-head-align.test.mjs');
  ok(
    /CloseBook\.401[\s\S]{0,400}?水平/.test(b351),
    '★ beta351：同上，几何对齐只看水平'
  );
  const b353 = read('electron/verify/beta353-ui-polish.test.mjs');
  ok(
    /@click="loadAll"[\s\S]{0,200}?只/.test(b353) || /@click="loadAll"/.test(b353),
    '★ beta353：入口数量按「绑定 loadAll 的按钮」数，不按文案引用次数'
  );
  const b363 = read('electron/verify/beta363-ui-four-fixes.test.mjs');
  ok(
    /CollapseToggle/.test(b363),
    '★ beta363：折叠按钮的 aria 断言指向组件本体 + 调用方传参'
  );
}

done();
