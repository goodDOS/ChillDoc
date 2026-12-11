/**
 * 遮罩层「变暗 + 模糊 + 入退场动画」与「分区单行更新按钮移除」单测（Beta.286）。
 *
 * 【为什么值得单独一个测试】
 *   这三件事都属于「改了会静默生效、错了也不报错」的类别：
 *     · min-height 84→40：标签少时多一块空白，只有人眼看得出；
 *     · 删掉分区单行「更新」按钮：删得干净与否，靠 i18n 键残留也查不出来
 *       （syncRegion 函数若没删，只是死代码，不报错）；
 *     · 遮罩模糊/动画：CSS 写了没生效、或 backdrop-filter 被主题覆盖成 0，
 *       构建与控制台都全绿。
 *   断言是唯一低成本守卫。
 *
 * 运行：node electron/verify/mask-animation.test.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { footBlocks } from './_footblocks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');

let pass = 0;
let fail = 0;
const ok = (c, m) => {
  if (c) {
    pass++;
    console.log('  ✓ ' + m);
  } else {
    fail++;
    console.log('  ✗ ' + m);
  }
};
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** 取某个选择器块的内容（从 selector 到配对的 }） */
function block(css, selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[},])\\s*${esc}\\s*\\{`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  const start = css.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (!depth) return css.slice(start + 1, i);
    }
  }
  return null;
}

/* ============ 1. 分区单行「更新」按钮已移除 ============ */
console.log('[1] 共享分区不再有逐行「更新」按钮');
{
  const sp = read('src/components/SharePanel.vue');
  // 模板里不应再渲染 sp-update 按钮（注释里保留删除说明不算渲染）
  ok(
    !/class="sp-update"/.test(sp) && !/\.sp-update\s*\{/.test(sp),
    'SharePanel 不再渲染 .sp-update（逐行更新按钮已删）'
  );
  ok(!/syncRegion\b/.test(sp), 'syncRegion 函数已删（无死代码）');
  ok(!/syncAll\b/.test(sp) && !/syncAllBtn\b/.test(sp), 'Beta.363：「更新全部」按钮与 syncAll 已撤（同步并入头部总刷新）');
  ok(/lanSyncNow/.test(sp), '（依据）lanSyncNow 同步广播语义仍保留在 loadAll 内，未随按钮一起丢失');

  // i18n 三语键残留检查：syncRegionTitle / syncBtn / regionUpdated 都应已删
  const cn = read('src/i18n/parts/lanshare.zh-CN.js');
  const tw = read('src/i18n/parts/lanshare.zh-TW.js');
  const en = read('src/i18n/parts/lanshare.en.js');
  ok(!/syncRegionTitle|syncBtn|regionUpdated/.test(cn), 'zh-CN 已删 syncRegionTitle/syncBtn/regionUpdated');
  ok(!/syncRegionTitle|syncBtn|regionUpdated/.test(tw), 'zh-TW 已删同组废弃键');
  ok(!/syncRegionTitle|syncBtn|regionUpdated/.test(en), 'en 已删同组废弃键');
}

/* ============ 2. 遮罩层：变暗 + 模糊 + 动画 ============ */
console.log('[2] 遮罩层具备模糊与入退场动画');
{
  const base = read('src/styles/base.css');
  const themes = read('src/styles/themes.css');

  // token 已在 themes.css 的 :root 统一定义（避免「使用但未定义」的死 token）
  // :root 可能有多段（z-index 段、等宽字体段、遮罩段），逐段找含 mask 的那段
  const hasMaskToken =
    /--mask-blur\s*:\s*[0-9.]+px/.test(themes) &&
    /--mask-in\s*:\s*0?\.18s/.test(themes) &&
    /--mask-out\s*:\s*0?\.14s/.test(themes);
  ok(hasMaskToken, 'themes.css 定义 --mask-blur/--mask-in/--mask-out（单一数据源）');
  // Beta.286→288：10px（太浓）→ 4px（仍偏浓）→ 1px（极轻）。断言锁住「轻模糊」方向。
  ok(/--mask-blur\s*:\s*1px/.test(themes), '--mask-blur 为 1px（极轻模糊）');

  // .modal-mask 必须用 backdrop-filter 做模糊，而非仅变暗。
  // Beta.322：遮罩外观（fixed/背景/模糊/入场动画）与布局（grid 居中/留白）拆成了两条规则：
  //   `.modal-mask, .iv-mask { …外观… }` + `.modal-mask { display:grid; … }`。
  //   原因是看图器借用 .modal-mask 时把 grid 居中一起继承了，导致关闭按钮位置错乱。
  //   故这里的断言改为「外观族里含 .modal-mask，且该族带模糊与入场动画」，
  //   同时补一条：布局规则里不得再重复写模糊/动画（拆开是为了不再耦合，不是抄两份）。
  const mm = block(base, '.modal-mask');
  ok(!!mm, '.modal-mask 规则存在（布局段）');
  const shared = block(base, '.modal-mask,\n.iv-mask');
  ok(!!shared, '遮罩定位规则为 .modal-mask / .iv-mask 共用（单一来源）');

  /* ★ Beta.347：遮罩的「压暗 + 轻糊 + 入场动画」从遮罩本体挪到了 ::before 伪元素。
   *
   *   原因（用户反馈「浮层面板的 blur 应比失焦 blur 更糊」）：
   *   Chromium 里带 backdrop-filter 的元素会成为新的 Backdrop Root，
   *   **其内部所有后代的 backdrop-filter 一律失效**（浏览器主动阻止嵌套叠加）。
   *   弹窗结构是 .modal-mask > .modal，遮罩一旦自己带滤镜，浮层那条 blur(24px)
   *   就完全不起作用 —— 表现为「浮层比背景还清楚」。
   *   把外观移到没有子元素的伪元素上，遮罩与浮层两层才可能同时生效。
   *
   *   ⇒ 断言从「查 .modal-mask 本体」改为「查 .modal-mask::before」，
   *     并新增一条反向断言：本体不得再挂滤镜/动画（否则问题重演）。
   *     锁的仍是同一个不变量（遮罩必须既有压暗又有轻糊、且有入场动画），
   *     只是承载它的选择器变了。 */
  const maskBefore = block(base, '.modal-mask::before,\n.iv-mask::before');
  ok(!!maskBefore, '遮罩外观为 .modal-mask::before / .iv-mask::before 共用规则（外观唯一来源）');
  ok(
    maskBefore && /backdrop-filter\s*:\s*blur\(var\(--mask-blur\)\)/.test(maskBefore),
    '★ 遮罩 ::before 用 backdrop-filter: blur（不再只是简单变暗）'
  );
  ok(maskBefore && /animation:\s*ax-mask-in/.test(maskBefore), '★ 遮罩 ::before 有入场动画（Beta.383：模块 ax-mask-in）');
  ok(
    !/backdrop-filter|animation:/.test(mm),
    '★ 遮罩本体不挂滤镜/动画（挂上就成为 Backdrop Root，浮层的厚模糊会整层失效）'
  );

  /* ★ Beta.383：关键帧收进 src/styles/animations.css（交互动画单一来源）。
   *   原断言直接查 base.css / SharePanel.vue 里的 @keyframes —— 那是「每个组件各写一份」
   *   时代的判据。现在真正要守的不变量变成两条：① 使用者仍引用同名 ax-*；
   *   ② 该关键帧在模块里确实定义（只引不定义 = 动画不存在）。断言强度不降。 */
  const anim = read('src/styles/animations.css');
  ok(/ax-mask-out/.test(base), '退场仍走 ax-mask-out（.is-leaving 触发）');
  ok(/@keyframes\s+ax-mask-in/.test(anim), '动画模块定义 ax-mask-in');
  ok(/@keyframes\s+ax-mask-out/.test(anim), '动画模块定义 ax-mask-out');

  // 弹窗本身有入退场
  ok(/ax-modal-in/.test(base) && /@keyframes\s+ax-modal-in/.test(anim), '弹窗入场 ax-modal-in（引用 + 模块定义）');
  ok(/ax-modal-out/.test(base) && /@keyframes\s+ax-modal-out/.test(anim), '弹窗退场 ax-modal-out（引用 + 模块定义）');

  // 抽屉滑入滑出
  const sp = read('src/components/SharePanel.vue');
  ok(/ax-drawer-in/.test(sp) && /@keyframes\s+ax-drawer-in/.test(anim), '抽屉入场 ax-drawer-in（引用 + 模块定义）');
  ok(/ax-drawer-out/.test(sp) && /@keyframes\s+ax-drawer-out/.test(anim), '抽屉退场 ax-drawer-out（引用 + 模块定义）');
  /* ★ Beta.429 如实改写：.sp-mask 的压暗/轻糊已随遮罩样式迁到 base.css（遮罩根节点
     Teleport 到 body 后，使用方 scoped 选择器不再命中该节点）。断言改读 base.css 里
     .sp-mask::before 的规则块，「抽屉遮罩同样有模糊」这一语义不变，也不再退化成
     「文件里出现过 blur 字样」。 */
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 断言改读 base.css 的 .sp-mask::before 规则块
  const spBeforeAt = base.indexOf('.sp-mask::before');
  const spBeforeBlock = spBeforeAt < 0 ? '' : base.slice(spBeforeAt, base.indexOf('}', spBeforeAt));
  ok(
    /backdrop-filter\s*:\s*blur\(var\(--mask-blur\)\)/.test(spBeforeBlock),
    '抽屉遮罩同样有模糊（.sp-mask::before，base.css）'
  );

  // wire 主题：遮罩是 80% 白，模糊关成 0
  ok(
    /\[data-theme='wire'\]\s*\.modal-mask[\s\S]*?--mask-blur\s*:\s*0px/.test(base),
    'wire 主题把 --mask-blur 关成 0（白底无需模糊）'
  );

  // reduced-motion：关动画、关模糊，但保留变暗
  ok(/prefers-reduced-motion/.test(base), '有 prefers-reduced-motion 降级');
  const rm = base.slice(base.indexOf('prefers-reduced-motion'));
  ok(/animation:\s*none\s*!important/.test(rm), '减弱动效时动画全关（!important）');
  ok(/--mask-blur\s*:\s*0px/.test(rm), '减弱动效时模糊也关掉');
}

/* ============ 3. Mask 组件：requestClose 透传 ============ */
console.log('[3] Mask 组件与 requestClose 透传');
{
  const mask = read('src/components/Mask.vue');
  const modal = read('src/components/Modal.vue');

  ok(/requestClose/.test(mask), 'Mask 暴露 requestClose');
  ok(/is-leaving/.test(mask), 'Mask 用 .is-leaving 标记退场态');
  ok(/animationend/.test(mask), 'Mask 监听 animationend 以在动画后收尾');
  ok(/emit\('close'\)/.test(mask), 'Mask 在动画结束后 emit close');

  ok(/<slot\s+:requestClose="requestClose"/.test(modal), 'Modal 把 requestClose 透传给内容 slot');
  ok(/@click="requestClose"/.test(modal), 'Modal 头部关闭按钮走 requestClose');

  /* ★ Beta.348 契约同步：用户明确要求「所有浮层只留右上角 ×，其它关闭按钮去除」。
   * 原断言锁「每个弹窗自带 requestClose 关闭按钮」，与新需求直接冲突 —— 不是业务
   * bug、也不是脚本 bug，是需求变更使断言过时。关闭入口现已收敛到 Modal.vue 的
   * 右上 ×（上面两条已锁它走 requestClose 播退场动画），这些弹窗不再自带取消/关闭
   * 按钮，也就不需要 slot 里的 requestClose。新判据锁两件仍必须成立的事：
   *   ① 每个文件确实渲染 <Modal>（否则右上 × 会消失，弹窗关不掉）；
   *   ② footer 内不再出现取消 / 关闭 / 返回修改 / 确认取消这类 i18n key。
   * 断言强度不减：脱离 <Modal> 或把关闭按钮加回 footer，任一回归都报红。 */
  const files = [
    'src/components/RegionModal.vue',
    'src/components/CopyTargetDialog.vue',
    'src/components/ImportWizard.vue',
    'src/components/settings/SecurityModal.vue',
    'src/components/post/TagCloud.vue',
    'src/components/post/VersionDiffModal.vue',
    'src/components/MergeDialog.vue',
    'src/components/taxonomy/FieldModal.vue',
    'src/components/taxonomy/CategoryModal.vue',
    'src/components/taxonomy/TagModal.vue',
    'src/components/OpCodeGate.vue',
    'src/components/ConfirmDialog.vue'
  ];
  const CLOSE_KEY = /t\('(?:common\.cancel|common\.close|post\.backToEdit|ui\.confirmCancel)'\)/;
  const bad = [];
  for (const f of files) {
    const src = read(f);
    // 与 beta348-ui-polish.test.mjs 共用 _footblocks.mjs 的稳健提取：
    // 非贪婪 </div> 会在 footer 内嵌 div 时提前截断，漏掉关闭按钮（评审 Minor）。
    const feet = footBlocks(src);
    if (!/<Modal\b/.test(src)) bad.push(f + '（脱离 <Modal>，右上 × 会消失）');
    else if (feet.some(b => CLOSE_KEY.test(b))) bad.push(f + '（footer 又出现取消/关闭按钮）');
  }
  ok(
    bad.length === 0,
    `${files.length} 处弹窗的关闭统一由 Modal 右上 × 承载（footer 无关闭按钮、都渲染 <Modal>）` +
      (bad.length ? ' → ' + bad.join(' | ') : '')
  );
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
