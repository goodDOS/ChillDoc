/**
 * 编辑态页头按钮专项回归（Beta.325，对应用户需求「另存为前加预览按钮、预览前加页内搜索按钮」）。
 *
 * 【为什么单独一场】本轮是「在既有页头上加两枚按钮 + 一个弹层」的增量改动：
 *   · 页内搜索按钮从工具栏移除（Beta.325）后，编辑态入口一度只剩 Ctrl+F，
 *     用户明确要求把入口搬回页头（预览按钮之前）；
 *   · 预览按钮渲染的是「正在编辑、尚未保存」的内容，与历史版本预览
 *     （previewVer，落库快照）是两份数据，不能共用同一个弹层状态；
 *   · 净化链路必须与查看态同源（safeHtml + markSelectableMedia），
 *     否则弹层成了 XSS 旁路。这类回归不报编译错，只能靠静态断言盯住。
 *
 * 覆盖：
 *   [1] 编辑态页头：页内搜索按钮（findOpen + search 图标 + findInPage 双 key）
 *   [2] 编辑态页头：预览按钮（editPreviewOpen + eye 图标 + previewEditTip）
 *   [3] 顺序：搜索 → 预览 → 保存组（另存为/保存）
 *   [4] 编辑预览弹层：独立状态、title/icon、pv 形制、note、不带 data-find-scope
 *   [5] script：状态与净化链路声明齐全
 *   [6] i18n：新 key 14 语言同步 + 繁体逐字转写
 *   [7] 查看态注释已随 Beta.325 更新（旧注释声称「编辑态不设此按钮」）
 *
 * 运行：node electron/verify/editor-head-buttons.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'url';
import { toTw } from './tw-han-map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
let fail = 0;
function ok(cond, msg) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${msg}`);
  } else {
    fail++;
    console.log(`  ✗ ${msg}`);
  }
}

const postView = read('src/pages/PostView.vue');
const tpl = postView.slice(0, postView.indexOf('<script setup>'));
const codeOnly = postView
  .slice(postView.indexOf('<script setup>'))
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 编辑态页头锚点如实改写：sticky-head 吸顶 + data-edit-head 标记，旧锚点已不存在，改为 data-edit-head 精确定位
 * 编辑态页头段：v-else 分支的 .page-head（带 data-edit-head 标记；查看态那枚带 data-fav-post，不会误命中）
 * 到保存组之前。按钮断言只在这段里比，避免与查看态页头（也有 search 按钮）串味。 */
const headStart = tpl.indexOf('data-edit-head');
const saveGroupPos = tpl.indexOf('<div class="save-group">', headStart);
const editHead = tpl.slice(headStart, saveGroupPos);
/* 编辑预览弹层段：Beta.325 注释锚点到版本对比注释之前 */
const modalStart = tpl.indexOf('<!-- 编辑内容预览（Beta.325');
const modalEnd = tpl.indexOf('<!-- 版本对比（只读并排）');
const previewModal = tpl.slice(modalStart, modalEnd);
/* 负向断言（「不碰 X」「不带 Y」）必须在剥掉注释的绑定段上测：
   注释里会字面提到被否定的对象（如「刻意不带 data-find-scope」），
   直接在原文上测会被自己的设计文档误伤（Beta.325 实测踩过）。 */
const modalBind = previewModal.replace(/<!--[\s\S]*?-->/g, '');

console.log('[1] 编辑态页头：页内搜索按钮（Beta.325 从工具栏移除后迁回此处）');
{
  ok(headStart > 0 && saveGroupPos > headStart, '编辑态页头段可定位（page-head → save-group）');
  ok(/@click="findOpen"/.test(editHead), '编辑态页头有 findOpen 按钮');
  /* ★ Beta.348（用户 2026-11-06）★
   *   第一轮：「搜索图标搞错了，用回原图标，改的是页内搜索图标」→ 全站改回 search；
   *   第二轮：「文档页的页内搜索图标也要改」→ 文档页两处页内搜索按钮要用「字」。
   *   最终口径：页内搜索（FindBar + 文档页查看/编辑态页头）用 search-text；
   *   侧栏「全局搜索」/ 分区筛选 / 局域共享是普通搜索，用原版 search。 */
  ok(/name="search-text"/.test(editHead), '★ 编辑态页头的页内搜索用 search-text（「字」）');
  ok(!/name="search"/.test(editHead), '★ 不得残留原版 search（同一功能两处图标要一致）');
  ok(/:title="t\('post\.findInPageTitle'\)"/.test(editHead), 'title 走 post.findInPageTitle');
  ok(/:aria-label="t\('post\.findInPageAria'\)"/.test(editHead), 'aria-label 走 post.findInPageAria');
}

console.log('[2] 编辑态页头：预览按钮（另存为之前）');
{
  ok(/@click="editPreviewOpen = true"/.test(editHead), '编辑态页头有预览按钮，开编辑预览态');
  ok(/name="eye"/.test(editHead), '预览图标为 eye');
  ok(/:title="t\('post\.previewEditTip'\)"/.test(editHead), 'title 走 post.previewEditTip（悬停说明）');
  ok(/:aria-label="t\('common\.preview'\)"/.test(editHead), 'aria-label 复用 common.preview（名称不新造 key）');
  // 预览同为读操作，不绑 disabled
  ok(!/:disabled/.test(editHead), '编辑态页头两枚新按钮均不绑 disabled（读操作，只读态可用）');
  // 纯图标按钮双线索：standardize 全局扫描兜底，这里再盯一次编辑态局部
  const iconBtns = editHead.match(/class="btn btn-icon"[\s\S]*?<\/button>/g) || [];
  ok(
    iconBtns.every(b => /:title="t\(/.test(b) && /:aria-label="t\(/.test(b)),
    `编辑态页头 ${iconBtns.length} 个纯图标按钮 title/aria-label 全部走 t()`
  );
}

console.log('[3] 顺序：搜索 → 预览 → 保存组');
{
  const searchPos = editHead.indexOf('@click="findOpen"');
  const previewPos = editHead.indexOf('@click="editPreviewOpen = true"');
  ok(searchPos > 0 && previewPos > searchPos, `搜索在预览之前（search@${searchPos} < preview@${previewPos}）`);
  ok(previewPos < editHead.length, '预览在保存组之前（本段截到 save-group 即止）');
  // 保存组内部仍是「另存为 → 保存」（Beta.324 形制不因新增按钮而变）
  ok(/post\.saveAs/.test(tpl.slice(saveGroupPos, saveGroupPos + 2000)), '保存组仍含另存为下拉');
}

console.log('[4] 编辑预览弹层：独立状态 + 同源净化 + pv 形制');
{
  ok(modalStart > 0 && modalEnd > modalStart, '编辑预览弹层段可定位');
  ok(/v-if="editPreviewOpen"/.test(previewModal), '弹层开关是 editPreviewOpen（不复用 previewVer 快照态）');
  ok(!/previewVer/.test(modalBind), '弹层绑定不碰历史版本快照状态（两份数据互不污染）');
  ok(/:title="t\('common\.preview'\)"/.test(previewModal), '标题为「预览」');
  ok(/icon="eye"/.test(previewModal), '图标为 eye（与触发按钮一致）');
  ok(/v-html="editPreviewHtml"/.test(previewModal), '正文渲染 editPreviewHtml');
  ok(/class="pv-body post-content"/.test(previewModal), '正文容器复用 pv-body + post-content（与查看态正文同样式）');
  // 查找范围口径：编辑态查找恒为「正在编辑的内容」（editFind 扫 .edit-layout，
  // 不读 data-find-scope），弹层是正文静态副本，圈进去只会误导
  ok(!/data-find-scope/.test(modalBind), '弹层刻意不带 data-find-scope（编辑态查找不按容器圈范围）');
  ok(/t\('post\.editPreviewNote'\)/.test(previewModal), '底部说明走 post.editPreviewNote');
  /* ★ Beta.348 契约同步：用户要求「所有浮层只留右上角 ×，其它关闭按钮去除」。
   * 编辑预览弹层 footer 里唯一的「关闭」按钮已删、整块 .modal-foot 一并移除，
   * 原断言（段内出现 requestClose + common.close）随按钮一起失效 —— 这是需求变更
   * 导致的断言过时，不是业务 bug、也不是脚本 bug。新判据仍有反向活性：
   * 脱离 <Modal>（右上 × 消失）或把「关闭」按钮加回 footer，任一回归都会报红。 */
  ok(
    /<Modal\b/.test(previewModal) && !/t\('common\.close'\)/.test(modalBind),
    '编辑预览只靠 Modal 右上 × 关闭（footer 不再自带「关闭」按钮）'
  );
  // 元信息行 = 即将保存的值（表单当前选中），不是页头徽章口径
  ok(/editPreviewRegionName/.test(previewModal), '分区名按表单当前值（用户切了分区，预览必须跟着变）');
  ok(/editPreviewCatName/.test(previewModal), '分类名按表单当前值');
  ok(/editPreviewRegionColor/.test(previewModal), '分区色点按表单当前值');
  ok(!/regionName \|\|/.test(modalBind), '元信息行不直接用页头徽章的 regionName');
}

console.log('[4b] 编辑预览显示全部信息（Beta.326：用户报「应当显示全部信息」）');
{
  /* 【用户原话】「编辑态文档预览应当显示全部信息」。
   * 上一版预览只有 标题/分区/分类/编号/状态/正文，比查看态少三块：
   * 自定义字段、标签、作者与时间。点预览本来就是为了"存之前确认整篇长什么样"，
   * 缺一半等于这个功能只对正文有效。
   *
   * 这里锁的是「查看态有的三块，预览也要有」，而不是具体措辞：
   * 措辞会随语言变，块的有无才是功能。 */
  ok(/editPreviewTags/.test(previewModal), '★ 预览显示标签（与查看态同形制 chip）');
  ok(/v-for="tag in editPreviewTags"/.test(previewModal), '★ 标签逐个渲染（不是只报个数）');
  /* ★ Beta.328：字段表改为走 FieldTable 组件（四处重复实现合并为一份）。
   *   断言不能再找 `editPreviewFieldList` 与 `v-for="f in ..."` 这类内联写法，
   *   改为锁"用组件 + 传的是哪份数据"，语义反而更贴近需求：
   *   ① 预览里必须有字段表（组件在、且带 v-if 按数量显隐）；
   *   ② 传进去的 rows 必须来自 form.fields（编辑中的值），不是落库值。 */
  ok(/<FieldTable/.test(previewModal), '★ 预览显示自定义字段表（走 FieldTable 组件）');
  ok(
    /:rows="editPreviewFieldRows"/.test(previewModal),
    '★ 字段逐个渲染（rows 绑定 editPreviewFieldRows，由组件内部成行）'
  );
  ok(/editPreviewAuthor/.test(previewModal), '★ 预览显示作者');
  ok(/editPreviewCreated/.test(previewModal) && /editPreviewUpdated/.test(previewModal), '★ 预览显示创建/更新时间');
  ok(/t\('post\.metaDocId'\)/.test(previewModal), '★ 预览显示文档 ID');
  /* 合并需求：字段表与正文同处 .pv-sheet（同一张纸、同一个滚动容器），
   * 不再各自成卡 —— 旧断言"字段区不参与正文滚动"的口径已被用户要求推翻。 */
  /* 从 .pv-sheet 的 class 属性处开始找，避开注释里提前出现的字面量 */
  const sheetAt = tpl.indexOf('class="pv-scroll"', modalStart);
  const sheetSeg = sheetAt >= 0 ? tpl.slice(sheetAt, modalEnd) : '';
  ok(
    sheetSeg.includes('pv-sheet') &&
      sheetSeg.includes('<FieldTable') &&
      sheetSeg.indexOf('<FieldTable') < sheetSeg.indexOf('editPreviewHtml'),
    '★ 字段表与正文同处 .pv-sheet（合并一块，先字段后正文）'
  );

  /* 数据口径：字段必须读 form.fields（正在编辑的值），不能读 post.value.fields。
   * 读错的话「刚填的字段在预览里看不见」—— 恰恰是最需要确认的部分。 */
  ok(
    /const editPreviewFieldRows = computed\(\(\) => fieldRowsOf\(form\.fields/.test(codeOnly),
    '★ 字段列表读 form.fields（编辑中的值），不是 post.value.fields'
  );
  ok(/cleanTags\(form\.tags/.test(codeOnly), '★ 标签走 cleanTags（预览的标签数 = 保存后看到的标签数）');
}

console.log('[5] script：状态与净化链路声明齐全');
{
  ok(/const editPreviewOpen = ref\(false\)/.test(codeOnly), 'editPreviewOpen 状态声明');
  ok(
    /const editPreviewHtml = computed\(\(\) => markSelectableMedia\(safeHtml\(contentHtml\.value\)\)\)/.test(codeOnly),
    'editPreviewHtml = safeHtml + markSelectableMedia（与查看态 renderedHtml 同源，防 XSS 旁路）'
  );
  ok(/function closeEditPreview\(\)/.test(codeOnly), 'closeEditPreview 存在（@close 接线）');
  ok(/const editPreviewRegionName = computed/.test(codeOnly), 'editPreviewRegionName computed');
  ok(/const editPreviewCatName = computed/.test(codeOnly), 'editPreviewCatName computed');
  ok(/const editPreviewRegionColor = computed/.test(codeOnly), 'editPreviewRegionColor computed');
  // 预览数据源必须实时跟随编辑器，不能是进入编辑时的静态副本
  ok(
    /contentHtml\.value = editor\.value \? editor\.value\.getHTML\(\) : ''/.test(codeOnly),
    'onUpdate 实时刷新 contentHtml（预览所见即所编）'
  );
}

console.log('[6] i18n：新 key 14 语言同步 + 繁体逐字转写');
{
  const fresh = ['previewEditTip', 'editPreviewNote'];
  /* 语言清单从 LANGS 派生（单一来源），不写死数量 —— 见 editor-toolbar 同名注释 */
  const LANGS = [
    ...read('src/i18n/index.js')
      .match(/export const LANGS = \[([\s\S]*?)\];/)[1]
      .matchAll(/key:\s*'([^']+)'/g)
  ].map(m => m[1]);
  const langs = readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .map(f => /^post\.(.+)\.js$/.exec(f))
    .filter(Boolean)
    .map(m => m[1]);
  ok(
    LANGS.every(l => langs.includes(l)) && langs.length === LANGS.length,
    `post 域语言包与 LANGS 一致（${LANGS.length} 语，磁盘 ${langs.length} 个）`
  );
  /* Beta.324 时 it/es 走渐进补齐（standardize 的 PARTIAL_LANGS），post 域整块回退中文；
   * 现已补齐全部业务域，豁免取消，逐语核对。 */
  for (const lang of langs) {
    const txt = read(`src/i18n/parts/post.${lang}.js`);
    const miss = fresh.filter(k => !new RegExp(`\\b${k}:`).test(txt));
    ok(miss.length === 0, `${lang}：新 key 齐全${miss.length ? `（缺 ${miss}）` : ''}`);
  }
  const zhCN = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-CN.js'))).default;
  const zhTW = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-TW.js'))).default;
  for (const k of fresh) {
    ok(zhTW[k] === toTw(zhCN[k]), `${k}：繁体逐字转写一致（${zhTW[k]}）`);
  }
}

console.log('[7] 查看态注释已随 Beta.325 更新');
{
  // 旧注释声称「编辑态不设此按钮」，与 Beta.325 新决策矛盾，必须改写而非留着误导
  ok(!/编辑态不设此按钮/.test(postView), '「编辑态不设此按钮」旧注释已清除');
  ok(/Beta\.325（用户需求「预览前加页内搜索按钮」）/.test(postView), '查看态查找按钮注释已记录 Beta.325 决策变化');
}

console.log('[8] 全站图标口径：只页内搜索用「字」，其它搜索用原版');
{
  /* ★ 用户口径（2026-11-06 两轮）★
   *   第一轮：「搜索图标搞错了，用回原图标，改的是页内搜索图标」
   *   第二轮：「文档页的页内搜索图标也要改」
   *   → 「字」属于**页内搜索**语义：FindBar + 文档页查看态/编辑态页头（都是 @click="findOpen"）。
   *     侧栏「全局搜索」、分区筛选、局域共享是普通搜索，必须用库里的原版 search。
   *   这条断言把边界钉死：以后加新搜索框，要么落进 findOpen（用 search-text），
   *   要么用 search，不允许"顺手统一"。 */
  const { readdirSync } = await import('node:fs');
  const walk = dir => {
    const out = [];
    for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) out.push(...walk(rel));
      else if (/\.(vue|js)$/.test(e.name) && !rel.endsWith('Icon.vue')) out.push(rel);
    }
    return out;
  };
  const users = walk('src').filter(f => /name="search-text"/.test(read(f)));
  const wanted = ['FindBar.vue', 'pages/PostView.vue'];
  ok(
    users.length === 2 && wanted.every(w => users.some(u => u.endsWith(w))),
    `search-text 只出现在 FindBar 与文档页（实际 ${users.length} 处：${users.join(', ') || '无'}）`
  );

  /* 文档页两处都必须带 findOpen —— 防止把「字」贴到别的按钮上 */
  const pvSrc = read('src/pages/PostView.vue');
  const usages = pvSrc.match(/@click="findOpen"[\s\S]{0,200}?<Icon name="(search-text|search)"/g) || [];
  ok(usages.length === 2, `文档页两处页内搜索按钮都定位到（实际 ${usages.length} 处）`);
  ok(
    usages.every(u => /search-text/.test(u)),
    '文档页两处页内搜索按钮都用 search-text'
  );

  /* 反向：普通搜索必须用原版 search —— 逐处核对，避免"顺手也换成字"
   * ★ Beta.380：侧栏（含 NavToolbar）的全局搜索入口从 Sidebar.vue 搬到 NavToolbar.vue，
     故这里的位置清单跟着换，判据（普通搜索 = 原版 search）完全不变。 */
  for (const f of [
    'src/components/NavToolbar.vue',
    'src/components/RegionNav.vue',
    'src/pages/LanShare.vue'
  ]) {
    ok(/name="search"/.test(read(f)), `${f} 用原版 search`);
    ok(!/name="search-text"/.test(read(f)), `${f} 不得用 search-text（它不是页内搜索）`);
  }
}

console.log('[9] 「字」的构图契约：字在圈外 + 右上角被裁 + 圆环干净');
{
  /* ★ 用户原话（2026-11-06）★
   *   「字字要在圆圈外面，字字紧贴放大镜左下方，
   *     字字的右上角与放大镜圆圈重叠，重叠的字字裁切掉，要干净的圆圈」
   *
   *   四条逐条锁住，防止下次调图标时退回「字在圈内」那一版。 */
  const iconSrc = read('src/components/Icon.vue');
  const block = iconSrc.slice(iconSrc.indexOf("'search-text':"), iconSrc.indexOf('const props'));

  ok(/clipPath/.test(block), '★ 有 clipPath 定义（汉字墨迹与字体相关，只能按几何硬边界切）');

  /* 「字在圆圈外面」= clipPath 保留圆**外**，即 evenodd + 整块画布挖掉圆。
   * 若退回「圆内」，视觉上字会把镜片填满 —— 那正是被用户否掉的 Beta.348 首版。 */
  ok(/clip-rule="evenodd"/.test(block), '★ 裁切用 evenodd 挖洞（保留圆外，字在圈外）');
  ok(
    /M-4 -4H28V28H-4Z/.test(block),
    '★ 裁切区含整块画布（只挖圆、不缩边，否则字会被画布边缘二次裁切）'
  );

  /* 挖洞半径必须是**描边外缘** r+1，不是内缘 r-1：
   * 取内缘的话字会压进描边环，圈就"不干净"了（用户明确要干净的圆圈）。 */
  const circleM = block.match(/t: 'circle', a: \{ cx: '([\d.]+)', cy: '([\d.]+)', r: '([\d.]+)' \}/);
  ok(!!circleM, '★ 圆环图元可解析');
  const [cx, cy, r] = circleM ? [Number(circleM[1]), Number(circleM[2]), Number(circleM[3])] : [0, 0, 0];
  ok(r > 0 && r < 8, `★ 圆半径收小到 ${r}（原版 search 是 8，圈外加字必须让位）`);
  const holeM = block.match(/m-(\d+(?:\.\d+)?) 0a/);
  const holeR = holeM ? Number(holeM[1]) : NaN;
  ok(
    Math.abs(holeR - (r + 1)) < 0.001,
    `★ 挖洞半径 ${holeR} = 圆 ${r} + 描边一半 1（取外缘：字到描边前就被切断，圈描边不被压）`
  );

  ok(/'clip-path': 'url\(#/.test(block), '★ 「字」元素真的应用了裁切（定义了却没用等于没做）');
  ok(/'clip-path': 'url\(#%ID%\)'/.test(block), '★ 裁切引用的是实例占位符 %ID%（写死 id 会在多实例时重复）');
  ok(/%ID%/.test(block) && /customId/.test(iconSrc),
    '★ Icon.vue 提供 customId 做替换（占位符要有地方兑现，否则 clip-path 指向不存在的 id）');

  /* 「紧贴左下方」：字心 x < 圆心、y > 圆心（SVG y 向下 = 下方） */
  const textBlock = block.slice(block.indexOf("t: 'text'"));
  const mx = textBlock.match(/x: '([\d.]+)'/);
  const my = textBlock.match(/y: '([\d.]+)'/);
  ok(!!mx && parseFloat(mx[1]) < cx, `★ 字心在圆左侧（x=${mx ? mx[1] : '?'} < 圆心 ${cx}）`);
  ok(!!my && parseFloat(my[1]) > cy, `★ 字心在圆下方（y=${my ? my[1] : '?'} > 圆心 ${cy}）`);

  /* 字号：太小看不清、太大出画布或压满。锁有效区间，不锁精确值 */
  const mf = textBlock.match(/'font-size': '([\d.]+)'/);
  const fs = mf ? parseFloat(mf[1]) : NaN;
  ok(fs >= 8 && fs <= 12, `★ 字号在 8~12 之间（实际 ${fs}）：小于 8 圈外看不清，大于 12 会出画布`);

  /* 汉字必须关描边，否则外层 stroke 会把它描胖一圈、糊住裁切边缘 */
  ok(/'stroke-width': '0'/.test(textBlock), '★ 汉字显式关描边（外层 svg 开着 stroke，不关会发胖）');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
