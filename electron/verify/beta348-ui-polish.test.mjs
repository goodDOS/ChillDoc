/**
 * Beta.348 收尾四项 UI 契约（先红后绿，经变异验证）
 *
 *  ① 使用时长环比按「每日秒数先 floor 成分钟再跨天求和」计算（#509）。
 *     旧口径直接对秒求和：单位线性缩放不改变比值，1660% 不会消失；
 *     只有按天取整才会让「每天不足 1 分钟」的碎片归零，压掉小基数噪声。
 *     纯计算抽到 src/utils/usagePct.js，本测试真跑数值（不是只 grep 字符串）。
 *  ② 所有 <Modal> 弹窗只保留右上角 ×，footer 里的取消/关闭/返回修改按钮删除（#510）。
 *     右上 × 是唯一关闭入口，故必须保留（closable 默认 true、无调用点关掉它）。
 *     主操作按钮不许被「一刀切」误删；删空了的 footer 整块移除，不留空容器。
 *     ★ 举一反三的反向边界：OpCodeSection 是设置页内联卡片（非 Modal），其取消按钮保留；
 *       6 个轻量浮层（含分享抽屉）的 × 保留 —— 分享抽屉只是换位置，不是删按钮。
 *  ③ 分享抽屉 .sp-head：× 到左、标题到右，避免与窗口右上角系统「关闭程序」按钮重叠（#512）。
 *     头部左右边界与下方「开启局域网共享」卡片对齐：水平内边距抽单一来源 --sp-pad。
 *     用户选「对齐」而非「收窄抽屉」，故 .sp-drawer 宽度保持 420px（反向断言）。
 *  ④ 纠正「截图无 blur / 实机有 blur」的认知（#511）。配方一个字不动，只改因果注释：
 *     webContents.capturePage() 不渲染 backdrop-filter，--shot 像素差分是管线伪影，
 *     不能再当作「浮层没虚化」的证据。数值断言保留，但失败原因要改成「设计参数」口径。
 *
 * 【断言活性】每组的反向边界与变异验证见验收清单-Beta.348 第十三节；
 *  所有模板/CSS 断言都先剥注释，避免「注释里也写着同样的话」造成恒真。
 *
 * 运行：node electron/verify/beta348-ui-polish.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { footBlocks } from './_footblocks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/** 贪婪取 <template>，剥 HTML 注释（嵌套 <template v-if> 不会被截断） */
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? m[1].replace(/<!--[\s\S]*?-->/g, '') : '';
};
/** 取 CSS 块内容（从 { 到配对 }） */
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
const stripJs = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const stripCss = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
/* ============ 1. 使用时长环比：按天取整到分钟（真数值 + 接线） ============ */
section('1. 使用时长环比按天取整到分钟');
{
  const p = 'src/utils/usagePct.js';
  let mod = null;
  if (existsSync(path.join(ROOT, p))) {
    try {
      mod = await import(path.join(ROOT, p));
    } catch {
      mod = null;
    }
  }
  ok(!!mod, '★ src/utils/usagePct.js 存在且可被纯 Node import（纯计算可测，非仅 grep）');

  if (mod) {
    const { sumDayMinutes, deltaPct } = mod;
    ok(
      typeof sumDayMinutes === 'function' && typeof deltaPct === 'function',
      '导出 sumDayMinutes / deltaPct 两个纯函数'
    );

    // 关键反例：7 天各 59 秒。按天 floor = 0；若「先总和再 floor」会得到 413/60 ≈ 6。
    const seven59 = Array.from({ length: 7 }, () => ({ seconds: 59 }));
    ok(sumDayMinutes(seven59) === 0, '★ 每天 59 秒 ×7 → 0 分钟（按天取整，碎片不跨天累加）');
    ok(sumDayMinutes(seven59) !== 6, '★ 不得退化成「先求总秒数再除 60」（那会得到 6 分钟）');
    ok(sumDayMinutes(Array.from({ length: 7 }, () => ({ seconds: 60 }))) === 7, '每天整 60 秒 ×7 → 7 分钟');
    ok(sumDayMinutes([{ seconds: 1440 }, { seconds: 90 }]) === 25, '1440s→24分、90s→1分，合计 25 分钟');
    ok(sumDayMinutes([]) === 0 && sumDayMinutes(null) === 0, '空 / 非数组输入返回 0');
    ok(sumDayMinutes([{ seconds: 'x' }, {}, { seconds: -30 }]) === 0, '脏数据 / 负数不产生负分钟');
    ok(
      sumDayMinutes([{ seconds: Infinity }, { seconds: -Infinity }, { seconds: NaN }]) === 0,
      '★ 非有限值（Infinity / -Infinity / NaN）不把分钟基数污染成 Infinity（评审 Minor）'
    );

    ok(
      deltaPct(10, 0) === null && deltaPct(10, -1) === null,
      '★ 前 7 日为 0（或负）时返回 null，交给调用方走「新增/无环比」而不是除零爆炸'
    );
    ok(
      deltaPct(Infinity, 50) === null && deltaPct(NaN, 50) === null && deltaPct(100, Infinity) === null,
      '★ 现值 / 前值为非有限值时返回 null，不产出 NaN% / Infinity%（评审 Minor）'
    );
    ok(deltaPct(100, 50) === 100, '增长 100%');
    ok(deltaPct(25, 100) === -75, '下降 -75%');
    ok(deltaPct(50, 50) === 0, '持平 0%');
  }

  const stat = read('src/components/home/StatCards.vue');
  const script = stripJs(/<script setup>([\s\S]*?)<\/script>/.exec(stat)?.[1] || '');
  const tmpl = tpl(stat);
  ok(
    /from\s+['"]\.\.\/\.\.\/utils\/usagePct['"]/.test(script),
    '★ StatCards 复用 src/utils/usagePct（不在组件内另写一份环比公式）'
  );
  ok(
    /sumDayMinutes\(s\.usage7\)/.test(script) && /sumDayMinutes\(s\.usagePrev7\)/.test(script),
    '★ 近 7 日与前 7 日都按分钟口径求和'
  );
  ok(/deltaPct\(/.test(script), '环比走共享 deltaPct');
  ok(
    !/\(focus7\s*-\s*focusPrev7\)\s*\/\s*focusPrev7/.test(script),
    '★ 旧口径「秒求和直接相除」已移除（线性换单位不会改变比值，1660% 不会消失）'
  );
  // DRY：文档新增环比逐字相同的公式也收敛到 deltaPct，但篇数没有「秒→分钟」换算
  ok(
    (script.match(/deltaPct\(/g) || []).length >= 2,
    '★ 举一反三：文档新增环比与时长环比共用同一 deltaPct（两处重复公式收敛）'
  );
  ok(
    !/sumDayMinutes\(s\.last7\)/.test(script) && !/sumDayMinutes\(s\.new/.test(script),
    '★ 篇数口径不得误用分钟求和（篇数是整数计数，不是秒）'
  );
  // 反向：显示总量与柱图口径不变（用户只要求「百分比按分钟算」）
  ok(/formatDuration\(d\.focus7\)/.test(tmpl), '显示「近 7 日」总时长仍走 formatDuration(秒)，未被误改成分钟');
  ok(/unit="seconds"/.test(tmpl), '柱图仍以秒为单位，MiniBars 的 floor(n/60) 显示逻辑不变');
}

/* ============ 2. 所有 <Modal> 只留右上角 × ============ */
section('2. Modal 弹窗只保留右上角关闭按钮 ×');
{
  // footer 内出现这些 i18n key 即「其它关闭按钮」，须删除
  const CLOSE_KEY = /t\('(?:common\.cancel|common\.close|post\.backToEdit|ui\.confirmCancel)'\)/;
  const modalUsers = [
    'src/components/taxonomy/TagModal.vue',
    'src/components/taxonomy/CategoryModal.vue',
    'src/components/taxonomy/FieldModal.vue',
    'src/components/RegionModal.vue',
    'src/components/settings/SecurityModal.vue',
    'src/components/PackPassModal.vue',
    'src/components/RebindMacModal.vue',
    'src/components/CopyTargetDialog.vue',
    'src/components/post/TagCloud.vue',
    'src/components/MergeDialog.vue',
    'src/components/ConfirmDialog.vue',
    'src/components/OpCodeGate.vue',
    'src/components/ImportWizard.vue',
    'src/components/post/VersionDiffModal.vue',
    'src/pages/PostView.vue'
  ];
  const offenders = [];
  const emptyFoot = [];
  for (const p of modalUsers) {
    const src = read(p);
    for (const b of footBlocks(src)) {
      if (CLOSE_KEY.test(b)) offenders.push(p);
      if (!/<button\b/.test(b)) emptyFoot.push(p);
    }
  }
  ok(
    offenders.length === 0,
    '★ 所有 <Modal> 的 footer 不再有取消 / 关闭 / 返回修改按钮' +
      (offenders.length ? ' → ' + [...new Set(offenders)].join(' | ') : '')
  );
  ok(
    emptyFoot.length === 0,
    '★ 删除后不得留下空 .modal-foot（空容器应整块移除或用 v-if 收起）' +
      (emptyFoot.length ? ' → ' + [...new Set(emptyFoot)].join(' | ') : '')
  );

  // 正向：右上 × 必须仍是单一可用关闭入口
  const modal = read('src/components/Modal.vue');
  ok(
    /closable:\s*\{\s*type:\s*Boolean,\s*default:\s*true\s*\}/.test(modal),
    '★ Modal 的 closable 默认 true（右上 × 默认渲染）'
  );
  ok(
    /class="modal-close"[\s\S]{0,200}@click="requestClose"/.test(tpl(modal)),
    '★ 右上 × 仍调 requestClose（播完退场动画再关）'
  );
  const noClosableFalse = modalUsers.filter(p => /:closable="false"/.test(read(p)));
  ok(
    noClosableFalse.length === 0,
    '★ 无调用点把 × 关掉（否则删了 footer 按钮就彻底关不掉）' +
      (noClosableFalse.length ? ' → ' + noClosableFalse.join(' | ') : '')
  );

  // ★ 独立只读评审补强：右上 × 是唯一关闭入口（点空白已禁、无 Esc）。若调用点把
  //   :title 去掉 / 置空，或把 closable 绑成可能为 false 的变量，× 会消失 → 彻底关不掉。
  //   Modal.vue 的 v-if="title" / closable 默认 true 上面已锁，这里逐个锁调用点开标签。
  const noTitle = [];
  const dynamicClosable = [];
  for (const p of modalUsers) {
    for (const tag of read(p).match(/<Modal\b[^>]*>/g) || []) {
      if (!/:title=/.test(tag)) noTitle.push(p);
      if (/\bclosable\s*[:=]/.test(tag)) dynamicClosable.push(p);
    }
  }
  ok(
    noTitle.length === 0,
    '★ 每个 <Modal> 调用点都传 :title（右上 × 的渲染前提）' +
      (noTitle.length ? ' → ' + [...new Set(noTitle)].join(' | ') : '')
  );
  ok(
    dynamicClosable.length === 0,
    '★ 无调用点把 closable 绑成变量（可能 false → × 消失且无其它关闭入口）' +
      (dynamicClosable.length ? ' → ' + [...new Set(dynamicClosable)].join(' | ') : '')
  );

  // 语义承接：删掉「取消」后，右上 × 仍能兑现 false / cancel
  const confirmScript = stripJs(
    /<script setup>([\s\S]*?)<\/script>/.exec(read('src/components/ConfirmDialog.vue'))?.[1] || ''
  );
  ok(
    /const result = ref\(false\)/.test(confirmScript) &&
      /@close="onClosed"/.test(read('src/components/ConfirmDialog.vue')),
    'ConfirmDialog：× 触发 @close 时 result 默认 false，取消语义不丢'
  );
  // ★ 举一反三发现的真实缺陷：ConfirmDialog 常驻挂载，result 不会随 open 自动归零。
  //   删掉「取消」后 × 成了唯一否定入口，上次点过「确定」(true) 会污染下次点 × 的结果。
  ok(
    /result\.value\s*=\s*false/.test(confirmScript),
    '★ ConfirmDialog 在弹窗打开/关闭生命周期里把 result 归零（× 恒为否定，不被上次「确定」污染）'
  );
  ok(/@close="cancel"/.test(read('src/components/OpCodeGate.vue')), 'OpCodeGate：× 触发 @close="cancel"，取消语义不丢');

  // 反向（举一反三边界）：主操作按钮不许被一并删掉
  const primary = [
    ['src/components/taxonomy/TagModal.vue', "t('common.save')"],
    ['src/components/MergeDialog.vue', "t('post.forceNew')"],
    ['src/components/MergeDialog.vue', "t('post.mergeInto')"],
    ['src/components/ConfirmDialog.vue', "t('ui.confirmOk')"],
    ['src/components/ImportWizard.vue', "t('settings.startImport'"],
    ['src/components/post/VersionDiffModal.vue', "t('post.showEqual')"],
    ['src/components/post/TagCloud.vue', "t('post.tagCloudApply')"],
    ['src/pages/PostView.vue', "t('post.restoreToThis')"]
  ];
  const lostPrimary = primary.filter(([p, key]) => !read(p).includes(key)).map(([p, key]) => p + ':' + key);
  ok(
    lostPrimary.length === 0,
    '★ 主操作按钮全部保留（只删关闭类，不一刀切）' + (lostPrimary.length ? ' → ' + lostPrimary.join(' | ') : '')
  );

  // ★ Beta.352 条目化：内嵌面板与取消按钮删除，编辑动作收进重置弹窗。
  // ★ CloseBook.403 事实更新：OpCodeResetDialog 已从设置卡片提到 App.vue 顶层
  //   （fixed 遮罩不再被卡片 containing block 困住），OpCodeSection 只调 openOpcodeReset。
  ok(
    /openOpcodeReset/.test(read('src/components/settings/OpCodeSection.vue')) &&
      /<OpCodeResetDialog/.test(read('src/App.vue')),
    '★ OpCodeSection 条目化后编辑动作打开全局 OpCodeResetDialog（App.vue 顶层渲染）'
  );
  // 反向：6 个轻量浮层的 × 不受影响，分享抽屉 × 仍在（只是换了位置）
  const light = [
    'src/components/SkinPopup.vue',
    'src/components/SharePanel.vue',
    'src/components/post/ImageLightbox.vue'
  ];
  const lostX = light.filter(p => !/name="x"/.test(read(p)));
  ok(
    lostX.length === 0,
    '★ 轻量浮层 / 抽屉的 × 保留（本次只换分享抽屉的位置，不删按钮）' + (lostX.length ? ' → ' + lostX.join(' | ') : '')
  );
}

/* ============ 3. 分享抽屉头部：× 到左、标题到右、宽度对齐 ============ */
section('3. 分享抽屉头部按钮互换与左右对齐');
{
  const src = read('src/components/SharePanel.vue');
  const head = block(src, '.sp-head') || '';
  const body = block(src, '.sp-body') || '';
  const drawer = block(src, '.sp-drawer') || '';
  const headTpl = /<div class="sp-head">([\s\S]*?)<\/div>/.exec(tpl(src))?.[1] || '';

  ok(
    /flex-direction:\s*row-reverse/.test(head),
    '★ .sp-head 用 row-reverse：× 视觉到左、标题到右（DOM 顺序仍是标题先、按钮后，读屏顺序不被打乱）'
  );
  ok(/justify-content:\s*space-between/.test(head), '保留 space-between，两端贴齐');
  ok(/name="x"/.test(headTpl) && /<h2>/.test(headTpl), '头部仍含标题与 × 两元素（互换而非删除）');
  ok(
    /:title="t\('common\.close'\)"/.test(headTpl) && /:aria-label="t\('common\.close'\)"/.test(headTpl),
    '★ 纯图标 × 仍同时带 title + aria-label（无障碍硬规矩）'
  );

  // 宽度与下方卡片对齐：水平内边距单一来源 --sp-pad
  ok(/--sp-pad\s*:/.test(drawer), '★ .sp-drawer 定义 --sp-pad（头部/内容区共用同一水平内边距）');
  // ★ Beta.351：原断言「head 与 body 都 16px var(--sp-pad) 即对齐」是假绿 ——
  //   .sp-body 在 base.css 的 scrollbar-gutter: stable 清单里，恒定预留一个滚动条槽位
  //   （--scrollbar-w，见 themes.css :root），右边界比 .sp-head 内缩 8px，标题贴最右、
  //   下方卡片右侧短一截。只比 padding 字符串没算 gutter，是本问题漏网两轮的原因。
  //   正解：.sp-body 保持 var(--sp-pad) 的左右内边距，.sp-head 右侧补偿
  //   calc(--sp-pad + --scrollbar-w)、左侧仍 --sp-pad（左边界本来就对齐）。
  //   新契约见 beta351-share-head-align.test.mjs。
  // ★ CloseBook.401：本断言改为只校验**水平**内边距，不再把纵向值（16px）写进正则。
  //   本轮抽屉重设计把头部纵向从 16px 收到 12px（头部更紧凑），水平对齐关系一点没动，
  //   但旧正则连同纵向一起钉死，导致「纯粹的美观调整」被误判为破坏对齐。
  //   对齐是**水平**几何问题，断言就该只对水平下结论。
  ok(
    /padding:\s*[\d.]+px\s+var\(--sp-pad\)(\s+[\d.]+px)?\s*;/.test(body),
    '★ .sp-body 水平内边距仍是 var(--sp-pad)：滚动内容区带 gutter，不靠改它去凑对齐'
  );
  ok(
    /padding:\s*[\d.]+px\s+calc\(var\(--sp-pad\)\s*\+\s*var\(--scrollbar-w\)\)\s+[\d.]+px\s+var\(--sp-pad\)/.test(
      head
    ),
    '★ .sp-head 右侧按 gutter 槽宽（--scrollbar-w）补偿、左侧仍 --sp-pad → 与下方卡片左右边界对齐'
  );
  ok(!/padding:\s*16px\s+18px/.test(stripCss(head + body)), '不得残留各写一份的 18px 硬编码（否则改一处就错开）');

  // 反向：用户选「对齐」而非「收窄抽屉」
  ok(
    /width:\s*420px/.test(drawer) && /max-width:\s*92vw/.test(drawer),
    '★ .sp-drawer 仍 420px / 92vw（未收窄抽屉、未改整体宽度）'
  );
}

/* ============ 4. 截图 blur 认知纠正（配方不动，只改因果） ============ */
section('4. 纠正「截图无 blur / 实机有 blur」认知');
{
  const css = read('src/styles/themes.css');
  const cssComments = (css.match(/\/\*[\s\S]*?\*\//g) || []).join('\n');
  const test = read('electron/verify/theme-transition.test.mjs');
  const shots = read('electron/shots.js');

  // 正向：明确写出截图管线的局限。
  // ★ 不能只查「文件里出现过 capturePage / backdrop-filter」—— shots.js 本来就有
  //   capturePage() 调用与 backdrop-filter 注释，那样恒真（评审会点破的假阴性）。
  //   改为要求「同一条注释」里同时出现三者：capturePage + backdrop-filter + 不渲染。
  const commentBlocks = s => s.match(/\/\*[\s\S]*?\*\//g) || [];
  const hasCorrection = s =>
    commentBlocks(s).some(c => /capturePage/.test(c) && /backdrop-filter/.test(c) && /不渲染|不合成|不包含/.test(c));
  ok(hasCorrection(css), '★ themes.css 有明确注释：capturePage 截图不渲染 backdrop-filter');
  ok(
    /实机[^。\n]{0,20}(有|存在)[^。\n]{0,20}(blur|虚化|毛玻璃)/.test(cssComments),
    '★ 注释明确写出「实机有 blur」，把截图结论与实机事实分开'
  );
  ok(hasCorrection(shots), '★ shots.js 也有同口径说明（防止后人再用 --shot 截图像素判断虚化）');
  ok(
    hasCorrection(test) && /设计参数|当前参数|不作为.*判据/.test(test),
    '★ theme-transition.test.mjs 说明截图管线局限，数值断言改挂「设计参数」口径'
  );

  // 反向：旧的「截图像素差分＝决定性证据」因果全部退场
  const staleCss = ['第 4 次像素取证', '真实态像素差分', 'numpy', '用户第 4 次报', '决定性证据'].filter(s =>
    cssComments.includes(s)
  );
  ok(
    staleCss.length === 0,
    '★ themes.css 不再把 --shot 像素差分当「浮层没虚化」的根因' + (staleCss.length ? ' → ' + staleCss.join(' | ') : '')
  );
  const staleTest = ['真实态像素差分', '即「浮层没毛玻璃」的根因', '即「浮层没虚化」的根因'].filter(s =>
    test.includes(s)
  );
  ok(
    staleTest.length === 0,
    '★ 数值断言的失败原因不再写「真实态看不出虚化＝根因」' + (staleTest.length ? ' → ' + staleTest.join(' | ') : '')
  );

  // 配方一个字不动（用户选「不动玻璃，只纠正认知」）
  const cssCode = stripCss(css);
  ok(
    /--glass-blur-float:\s*blur\(10px\)\s+saturate\(130%\)/.test(cssCode),
    '★ 玻璃配方不变：blur(10px) saturate(130%)'
  );
  ok(
    /--glass-fill-float:\s*color-mix\(in srgb, var\(--surface\) 22%, transparent\)/.test(cssCode),
    '★ 玻璃配方不变：22% 填充'
  );
  // 4 条数值断言保留
  ok(/Number\(blurFloat\[1\]\)\s*<=\s*12/.test(test), '数值断言保留：浮层 blur 半径 ≤12px');
  ok(/Number\(fillFloat\[1\]\)\s*<=\s*30/.test(test), '数值断言保留：浮层填充 ≤30%');
  ok(/linear-gradient\\\(var\\\(--glass-tint-float\\\)/.test(test), '数值断言保留：不得再叠染色渐变层');
  ok(/两个纯颜色直接逗号分层/.test(test), '数值断言保留：IACVT 双层纯颜色背景反向断言');

  // 验收清单第十三节
  const list = read('验收清单-Beta.348.md');
  ok(/第十三节|十三、/.test(list), '★ 验收清单-Beta.348.md 已追加第十三节记录本轮认知纠正与四项改动');
}

done();
