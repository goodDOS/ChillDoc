/**
 * 编辑工具栏重构专项回归（Beta.325，对应用户七点要求）。
 *
 * 【为什么单独一场】工具栏是「删功能 + 改顺序 + 换图标 + 加能力」的混合改动，
 *   且其中「禁止插入链接」必须从 schema 层根除——只删按钮的话，
 *   粘贴网页里的 <a> 照样能在正文里造出链接标记。这类回归不报编译错，
 *   只能靠静态断言盯住。
 *
 * 覆盖：
 *   [1] 页内查找按钮已从工具栏移除（查看态页头入口仍在）
 *   [2] 行内代码按钮已移除（Code 标记保留在 schema，存量内容照常渲染）
 *   [3] 链接：Beta.545 恢复（link 配置对象 + http/https/mailto 白名单 + 编辑态不跳转）
 *   [4] emoji 位于插入图片之前
 *   [5] 分组顺序符合主流文字工具（撤销 → 字号/行内 → 字色高亮 → 段落 → 插入 → 清除）
 *   [6] 颜色/高亮图标为 WPS/Office 样式（FontColorsOutlined + 荧光笔）
 *   [7] 字号框显示当前字号且可自定义（Dropdown triggerLabel + #extra 插槽）
 *   [8] 失效 i18n key 已从 14 语言全部移除，新 key 三语同增
 *
 * 运行：node electron/verify/editor-toolbar.test.mjs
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
const dropdown = read('src/components/Dropdown.vue');
const colorPicker = read('src/components/ColorPicker.vue');
const icons = read('scripts/gen-icons.mjs');

/* 工具栏模板段（editor-toolbar 开 div 到紧随其后的 EditorContent 之前）——
   顺序断言只在这段里比，避免与查看态页头（也有查找/保存等按钮）串味。
   不能按 </div> 配对截取：下拉的 #extra 插槽里也有 div，第一个 </div>
   会把工具栏拦腰截断（Beta.325 实测踩过）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏改数据驱动：顺序/图标/文案 key/命令在 script 的 tbItems（单一来源），下面顺序断言改对 tbItems，模板断言只查结构 */
const tbBlock = (() => {
  const a = postView.indexOf('const tbItems = [');
  const b = postView.indexOf('function tbItemDisabled', a);
  return a > 0 && b > a ? postView.slice(a, b) : '';
})();
const tbStart = tpl.indexOf('<div class="editor-toolbar"');
const toolbar = tpl.slice(tbStart, tpl.indexOf('<EditorContent'));

console.log('[1] 页内查找按钮：工具栏已移除，查看态入口保留');
{
  ok(!/@click="findOpen"/.test(toolbar), '工具栏内不再有 findOpen 按钮');
  ok(!/name="search"/.test(toolbar), '工具栏内不再有 search 图标');
  // 查看态页头（v-if="!editing" 分支）仍保留查找按钮，Ctrl+F 之外的点击路径不断
  ok(/@click="findOpen"/.test(tpl), '查看态页头仍保留页内查找按钮（点击路径）');
  ok(/findOpen/.test(codeOnly), 'findOpen 函数仍在（编辑态 Ctrl+F 与查看态共用）');
}

console.log('[2] 行内代码按钮：已移除，Code 标记保留在 schema');
{
  ok(!/isOn\('code'\)/.test(toolbar), '工具栏无行内代码按下态');
  ok(!/TB\.code\b/.test(toolbar), '工具栏无行内代码命令');
  ok(!/^\s*code:/.test(codeOnly), 'TB 对象无 code 命令');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · code 图标改表「源码视图」模式切换按钮（一形一义：行内代码按钮仍不存在）；改断言不再用 name="code" 泛匹配 */
  ok(!/isOn\('code'\)/.test(toolbar) && !/tbCode\b/.test(tpl), '模板/工具栏无行内代码按钮（code 图标仅用于源码视图切换）');
  // StarterKit 的 Code 标记不摘：存量正文的行内代码要照常渲染（清除格式可去标记）
  ok(!/code:\s*false/.test(codeOnly), 'StarterKit 未摘 Code 标记（存量内容兼容）');
  ok(/toggleCodeBlock\(/.test(codeOnly), '代码块按钮保留（块级代码不受影响）');
}

console.log('[3] 链接：Beta.545 恢复（白名单 http/https/mailto，编辑态不点击跳转）');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 发展方案第 1 阶段任务 1.1 恢复外链：本段契约随需求翻转 —— 不再断言 link:false，改锁「白名单 + 入口 + 图标回补」，并保留原有的定位 import 清理断言 */
  ok(!/link:\s*false/.test(codeOnly), 'StarterKit 不再 link:false（Beta.325 的禁链接已按第 1 阶段方案撤销）');
  ok(/StarterKit\.configure\(\{\s*link:\s*\{/.test(codeOnly), 'link 以配置对象启用（不是删配置）');
  ok(/openOnClick:\s*false/.test(codeOnly), '编辑态点击链接不跳转（openOnClick:false）');
  ok(/protocols:\s*\[[^\]]*'http'[^\]]*'https'[^\]]*'mailto'[^\]]*\]/.test(codeOnly), 'protocols 白名单含 http/https/mailto');
  ok(/isAllowedUri/.test(codeOnly), 'isAllowedUri 只放行 http/https/mailto（逐次校验）');
  ok(/setLink\(/.test(codeOnly) && /unsetLink\(/.test(codeOnly), '链接弹窗有 setLink / unsetLink 入口');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 链接项改由 tbItems 描述（图标 link + 命令 openLinkDlg），按钮由统一 v-for 模板渲染 */
  ok(/id: 'link'/.test(tbBlock) && /icon: 'link'/.test(tbBlock) && /openLinkDlg\(\)/.test(tbBlock), '工具栏有链接按钮（tbItems link 项 + openLinkDlg 命令）');
  ok(!/computeFixedPosition/.test(codeOnly), '本文件不再自算弹层坐标（链接弹窗走共享 Modal）');
  // 图标回补：一形一义
  ok(/^\s*link:\s*\['lucide',\s*'link'\],?/m.test(icons), '图标库登记 link（lucide link 链环本义）');
  const iconData = (await import(path.join(ROOT, 'src/components/icon-antd.js'))).ICONS;
  ok(!!iconData.link, '产物 icon-antd.js 含 link 图标');
}

console.log('[4] emoji 在插入图片之前');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 顺序改查 tbItems（emoji/id 与 image/id 的声明次序），模板只查 EmojiPicker 仍在统一循环里 */
  const emojiPos = tbBlock.indexOf("id: 'emoji'");
  const imgPos = tbBlock.indexOf("id: 'image'");
  ok(emojiPos > 0 && imgPos > 0, '工具栏同时含 emoji 与图片按钮');
  ok(emojiPos < imgPos, `emoji 位于图片之前（emoji@${emojiPos} < image@${imgPos}）`);
  ok(/<EmojiPicker/.test(toolbar), '模板渲染 EmojiPicker（v-for 的 emoji 分支）');
}

console.log('[5] 分组顺序符合主流文字工具（Beta.404：样式收敛后的精简工具栏）');
{
  /* ★ Beta.404：字号/字色高亮/对齐三组随样式收敛移除，工具栏只剩
   *   撤销/重做 → 行内格式 → 段落块级 → 插入 → 清除格式。锚点与竖线同步改写。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 顺序锚点改对 tbItems（数据驱动后的唯一来源），八项语义与 Beta.404 口径一致 */
  const at = s => tbBlock.indexOf(s);
  const order = [
    ['撤销', at('run: () => TB.undo()')],
    ['行内-粗', at('run: () => TB.bold()')],
    ['行内-删除线', at('run: () => TB.strike()')],
    ['段落-H1', at('run: () => TB.h1()')],
    ['段落-列表', at('run: () => TB.ul()')],
    ['插入-emoji', at("id: 'emoji'")],
    ['插入-图片', at('run: () => insertImage()')],
    ['清除格式', at('run: () => TB.clearFormat()')]
  ];
  const allFound = order.every(([, pos]) => pos > 0);
  ok(allFound, `八个锚点全部找到（${order.map(([n, p]) => `${n}:${p}`).join(' ')}）`);
  let mono = true;
  for (let i = 1; i < order.length; i++) if (order[i][1] < order[i - 1][1]) mono = false;
  ok(mono, '按撤销→行内→段落→插入→清除 单调排列');
  /* 已移除的样式锚点必须归零 */
  for (const [name, needle] of [['字号', 'curFontSize'], ['字色', 'purpose="text"'], ['对齐', 'curAlign']]) {
    ok(!toolbar.includes(needle), `★ 工具栏已无「${name}」入口`);
  }
  // 分组竖线数量 = 组数 - 1（撤销 │ 行内 │ 段落 │ 插入 │ 清除 = 4 条）
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 分隔线改由 tbItems 的 sep 项声明（模板统一渲染 .tb-sep），数量仍为 4 */
  const seps = (tbBlock.match(/sep: true/g) || []).length;
  ok(seps === 4, `分组竖线 4 条（实际 ${seps}）`);
  ok(/class="tb-sep"/.test(toolbar), '模板渲染 .tb-sep（v-for 的 sep 分支）');
}

console.log('[6] 颜色/高亮图标：A+色块 / A 嵌色块（用户指定口径）');
{
  /* 用户明确要求的两种形态：
   *   文字颜色 —— 左边 A，右边色块（色块 = 当前文字色）
   *   背景高亮 —— A 嵌在色块里（色块 = 高亮底色，A = 当前文字色，两者联动）
   *
   * ★ 为什么不再复用 AntD 的 FontColorsOutlined ★
   *   它是「A + 下压一条厚横线」：整枚图标只能表达**一种**颜色。
   *   而高亮按钮恰恰要同时表达两个色（字色 + 底色），横线做不到。
   *   自绘一个 span 组合反而更简单：两个元素、各自的 background/color 独立控制，
   *   还不用为 64×64 的 AntD viewBox 做缩放适配。 */
  ok(/class="cp-swatch"/.test(colorPicker), '文字颜色图标：A 右侧带色块（.cp-swatch）');
  ok(
    /class="cp-hl-box"[\s\S]{0,200}class="cp-hl-a"/.test(colorPicker),
    '高亮图标：A 嵌在色块容器内（.cp-hl-box > .cp-hl-a）'
  );
  ok(
    /v-if="purpose === 'highlight'"/.test(colorPicker) || /purpose === 'highlight' \?/.test(colorPicker),
    '图标按 purpose 分流（两种用途形态不同）'
  );
  ok(/textColorForIcon/.test(colorPicker), '★ 高亮里的 A 用当前文字色（与文字颜色联动）');
  ok(/props\.textColor/.test(colorPicker), '（依据）联动值来自 textColor prop，不是写死');
  ok(/cp-unset/.test(colorPicker), '未设置时用棋盘格表示「无」，不画假色');
  ok(!/cp-bar\b/.test(colorPicker), '旧的下沿色条 .cp-bar 已彻底移除（新结构不再需要）');
  /* ★ Beta.404：文字颜色/高亮已从编辑器移除，PostView 侧三条联动/清除命令断言
   *   随之改写为「确认已清除」。ColorPicker 组件自身的形态与联动实现保留（上面组件级断言不动），
   *   因为其它弹窗仍用它——这是需求收敛，不是删组件。 */
  ok(!/purpose="highlight"/.test(postView), '★ PostView 已无高亮取色器绑定');
  ok(!/setColor:|unsetColor\(/.test(postView), '★ PostView 已无 setColor/unsetColor 命令');
  ok(!/setHighlight:|unsetHighlight\(/.test(postView), '★ PostView 已无 setHighlight/unsetHighlight 命令');
}

console.log('[6b] 取色器必须阻止 mousedown 默认行为（否则改颜色不生效）');
{
  /* 【用户报的缺陷】「文字颜色修改保存后实则不生效」。
   *
   * 【根因】工具栏上 20 个按钮都写了 @mousedown.prevent，唯独两个取色器触发器没写。
   *   于是 mousedown 走默认行为：浏览器把 DOM 选区折叠到点击位置，
   *   ProseMirror 收到 selectionchange 后把 state.selection 也折叠成光标。
   *   等弹层里选完颜色回调 setColor(c) 时，原本选中的那几个字已经不在选区里，
   *   命令只能落到 storedMarks 上（"接下来输入的字符是这个颜色"），
   *   已选文字一点不变 —— 用户看到的就是"调了颜色、保存了，字还是原来的色"。
   *
   * 为什么 chain().focus() 兜不住：focus() 只恢复焦点，不恢复选区；
   *   选区在 mousedown 那一刻就已经被改写了。
   *
   * 这三条断言锁住"触发器和拖动区都不能抢走选区"，改回无 prevent 立即报红。 */
  ok(
    /class="cp-trigger"[\s\S]{0,400}@mousedown\.prevent/.test(colorPicker),
    '★ 取色器触发器有 @mousedown.prevent（否则点击折叠选区 → setColor 只写 storedMarks）'
  );
  ok(
    /class="cp-sv"[\s\S]{0,300}@mousedown\.prevent/.test(colorPicker),
    '★ 饱和度-明度面板有 @mousedown.prevent（拖动时不抢焦点）'
  );
  ok(
    /class="cp-hue"[\s\S]{0,300}@mousedown\.prevent/.test(colorPicker),
    '★ 色相条有 @mousedown.prevent（同上）'
  );
  /* 负向：prevent 不能加到弹层容器上 —— 那会让 HEX 输入框点不到、拿不到焦点 */
  ok(
    !/class="cp-popup"[^>]*@mousedown\.prevent/.test(colorPicker),
    '★ 弹层容器不得整体 prevent（HEX 输入框需要能聚焦）'
  );
  /* 与工具栏其余按钮口径一致：凡是改选区的命令按钮，都必须 prevent
   * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 数据驱动后全站只有一个格式按钮模板与一个浮层菜单项模板：
   *   改为断言「模板按钮与浮层项都带 @mousedown.prevent」（计数比较对多实例模板节点无意义） */
  ok(/class="tb-btn"[\s\S]{0,900}@mousedown\.prevent/.test(toolbar), '★ 数据驱动格式按钮带 @mousedown.prevent（点击不丢选区）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 浮层项改挂统一皮肤 ctx-item（类名成 ctx-item tb-more-item），断言同步 */
  ok(/tb-more-item[\s\S]{0,600}@mousedown\.prevent/.test(toolbar), '★ 折叠浮层菜单项也带 @mousedown.prevent（执行命令前不丢选区）');
}

console.log('[7] 字号框已移除（Beta.404：字号无 Markdown 对应）；Dropdown 通用能力保留');
{
  /* ★ Beta.404：字号下拉整块移除。Dropdown 的 triggerLabel / #extra 插槽是通用能力，
   *   其它下拉仍可能用，故组件级断言保留；PostView 侧的字号专用断言改写为「确认已清除」。 */
  ok(/triggerLabel:\s*\{\s*type:\s*String/.test(dropdown), 'Dropdown 仍提供 triggerLabel 属性（通用能力）');
  ok(/v-else-if="triggerLabel"/.test(dropdown), 'Dropdown 仍渲染 triggerLabel 覆盖层');
  ok(/<slot name="extra" \/>/.test(dropdown), 'Dropdown 弹出层仍提供 #extra 插槽（通用能力）');
  ok(/if \(open\.value\) closePopup\(\);/.test(dropdown), 'Dropdown 值被外部改掉时收起弹层');
  /* PostView 侧字号实现已归零 */
  ok(!/fontSizeTriggerLabel|curFontSize|fontSizeOptions/.test(codeOnly), '★ PostView 字号相关 computed 已清除');
  ok(!/applyCustomFontSize|FONT_SIZE_MIN|FONT_SIZE_MAX/.test(codeOnly), '★ PostView 自定义字号实现已清除');
  ok(!/triggerLabel:/.test(tpl) && !/fontSize/.test(tpl), '★ 工具栏模板已无字号下拉');
  ok(!/@mousedown\.stop/.test(toolbar), '★ 工具栏已无字号自定义行的 mousedown 截停');
  ok(!/fontSizeDefault|fontSizeCustom|fontSizeRange/.test(codeOnly), '★ 代码不再引用字号文案 key');
}

console.log('[8] i18n：失效 key 全清（Beta.404：15 个样式 key 12 语同步删除）');
{
  /* Beta.404：样式收敛移除 15 个 key，加入 dead 清单逐语核对其已消失。
   * 保留 tbStrike / tbClearFormat（删除线与清除格式仍可用）。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 外链恢复：tbLink 从失效清单移出（重新启用），本轮新 key 列表改为链接 8 键，12 语逐语核对仍然生效 */
  const dead = [
    'tbCode',
    'tbUnlink',
    'linkPlaceholder',
    'linkEmpty',
    'tbLinkHint',
    'fontSizeSmall',
    'fontSizeNormal',
    'fontSizeLarge',
    'fontSizeXLarge',
    'tbUnderline',
    'tbSuper',
    'tbSub',
    'tbTextColor',
    'tbHighlight',
    'tbClearColor',
    'tbAlign',
    'alignLeft',
    'alignCenter',
    'alignRight',
    'alignJustify',
    'tbFontSize',
    'fontSizeDefault',
    'fontSizeCustom',
    'fontSizeRange'
  ];
  const fresh = [
    'tbLink',
    'linkDialogTitle',
    'linkUrlLabel',
    'linkUrlPlaceholder',
    'linkHint',
    'linkInvalid',
    'linkApply',
    'linkRemove',
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏溢出折叠与双视图：3 键 12 语同步 */
    'tbMore',
    'tbRichMode',
    'tbSourceMode'
  ]; // Beta.545：链接 8 键 + Beta.546：折叠/双视图 3 键（12 语同步）
  /* 语言清单从 src/i18n/index.js 的 LANGS 派生（单一来源）：
   * 原先这里写死数量，每加/删一门语言就得回来改一次，且改漏了报错信息还会误导。
   * 实际存在的文件仍单独核对 —— 派生清单与磁盘文件必须对得上。 */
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
  /* Beta.324 时 it/es 曾走「渐进补齐」（standardize 的 PARTIAL_LANGS），
   * post 域整块回退中文，故当时豁免了这两门语言。
   * 现在 9 个业务域均已补齐，豁免随之取消 —— 全语言逐语核对，缺一个就会露 raw key。 */
  for (const lang of langs) {
    const txt = read(`src/i18n/parts/post.${lang}.js`);
    const left = dead.filter(k => new RegExp(`\\b${k}:`).test(txt));
    const miss = fresh.filter(k => !new RegExp(`\\b${k}:`).test(txt));
    ok(
      left.length === 0 && miss.length === 0,
      `${lang}：失效 key 已清、新 key 齐全${left.length ? `（残留 ${left}）` : ''}${miss.length ? `（缺 ${miss}）` : ''}`
    );
  }
  /* 保留的样式相关 key（删除线/清除格式）必须仍在，且繁体满足 zh-TW = toTw(zh-CN)，
   * 防止删样式 key 时误删这两个，或繁体漂移。 */
  const zhCN = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-CN.js'))).default;
  const zhTW = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-TW.js'))).default;
  for (const k of ['tbStrike', 'tbClearFormat']) {
    ok(!!zhCN[k], `保留 key ${k} 仍在（12 语同步）`);
    ok(zhTW[k] === toTw(zhCN[k]), `${k}：繁体逐字转写一致（${zhTW[k]}）`);
  }
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
