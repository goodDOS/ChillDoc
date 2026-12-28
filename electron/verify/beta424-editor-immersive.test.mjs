/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 编辑器三项 UI 契约：编辑页头吸顶复用 + 书写框滚动条 + 沉浸式满屏（方案B）
 *
 * 【用户需求】
 *   1. 文档编辑页顶部按钮栏应当像文章页的标题栏一样吸顶跟随滚动，应当使用相同尺寸规格与代码；
 *   2. 文档编辑页的书写框应加入滚动条，并加入满屏模式图标按钮；
 *   3. 满屏模式选方案 B —— 沉浸式专注编辑：隐藏导航/侧栏/按钮栏，只留书写框与一个退出控件，
 *      需处理焦点与多条恢复路径。
 *
 * 【为什么单独一场】三项改动都属"编辑态呈现"，不报编译错、只靠静态断言盯住：
 *   · 吸顶必须复用 .page-head.sticky-head 单一来源，不能另起一套 sticky 样式；
 *   · 滚动条必须配 max-height，否则 overflow-y:auto 无高度约束不会生效；
 *   · 沉浸态是跨组件状态（App 壳层隐藏周边 + PostView 隐藏页头 + 焦点），
 *     且离开编辑态有多条路径，清理若不收敛到 watch(editing) 一处就会残留。
 *
 * 【守护意图】谁把吸顶改成新增样式、把沉浸状态散落各处、漏掉恢复路径或退出控件双线索 → 报红。
 *
 * 运行：node electron/verify/beta424-editor-immersive.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { toTw } from './tw-han-map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const pvRaw = read('src/pages/PostView.vue');
const pv = stripComments(pvRaw);
const tpl = pv.slice(0, pv.indexOf('<script setup>'));
const codeOnly = pv.slice(pv.indexOf('<script setup>'));
const base = stripComments(read('src/styles/base.css'));
const appRaw = read('src/App.vue');
const app = stripComments(appRaw);
const stateRaw = read('src/store/modules/state.js');
const storeEntry = read('src/store.js');

/* 行首锚定（^ + m）：否则 `\.editor-area\s*\{` 会匹配到 `.app-shell.immersive .editor-area {`，
 * 导致删掉主块 max-height 后契约仍读到沉浸块的 max-height:none 而假绿（M2 变异实测踩过）。 */
const rule = (sel, css = base) => {
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(css);
  return m ? m[1] : '';
};

section('1. 编辑态页头吸顶：复用 .page-head.sticky-head 单一来源');
{
  /* 编辑态页头必须挂 sticky-head（与查看态同一个 class）。模板里查看态页头也带此 class，
   * 故用 data-edit-head 标记精确锁定编辑态那枚，避免与查看态串味。 */
  ok(/<div class="page-head sticky-head"[^>]*data-edit-head/.test(tpl), '★ 编辑态页头挂 page-head sticky-head + data-edit-head（吸顶复用查看态同一实现）');
  const viewHead = /<div class="page-head sticky-head"[^>]*data-fav-post/.test(tpl);
  ok(viewHead, '查看态页头仍为 sticky-head（编辑态与它同源，非另起一套）');
  /* 零新增样式：base.css 里 .page-head.sticky-head 规则块只此一处 */
  const blocks = base.match(/\.page-head\.sticky-head\s*\{/g) || [];
  ok(blocks.length === 1, `★ .page-head.sticky-head 样式块只有 1 处（实际 ${blocks.length}）—— 吸顶规格单一来源，编辑态不另写`);
  const sticky = rule('.page-head.sticky-head');
  ok(/position:\s*sticky/.test(sticky) && /top:/.test(sticky), '复用块本身含 position:sticky + top');
  /* 返回按钮尺寸：编辑态首按钮由 btn-sm 改为 btn-icon，与页头其余图标按钮同规格 */
  const headStart = tpl.indexOf('data-edit-head');
  const headSeg = tpl.slice(headStart, headStart + 500);
  ok(/class="btn btn-icon"/.test(headSeg), '★ 返回按钮改 btn-icon（与页头其余按钮同 32px 规格，不再 btn-sm）');
  ok(/name="chevron-left"/.test(headSeg), '返回按钮用 chevron-left 图标（纯图标按钮，图标库无 arrow-left）');
}

section('2. 书写框滚动条：max-height + overflow-y:auto');
{
  const ea = rule('.editor-area');
  ok(/overflow-y:\s*auto/.test(ea), '★ .editor-area overflow-y:auto（书写框独立滚动条）');
  ok(/max-height:/.test(ea), '★ .editor-area 有 max-height（无高度约束则 overflow 不生效）');
  /* 沉浸态铺满：.immersive 下 editor-area 高度撑满、内部滚动 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：恢复 437 语义 —— editor-area 自己当滚动框（overflow-y:auto），滚动不在 .main 一处；438 把它改 visible + 上收到 .main，随 438 整轮回退 */
  const immersiveEa = rule('.app-shell.immersive .editor-area');
  ok(/height:\s*auto/.test(immersiveEa), '沉浸态 editor-area 高度随内容（不再自设固定高度去当滚动框）');
  ok(/overflow-y:\s*auto/.test(immersiveEa), '★ 沉浸态 editor-area 自己滚（437 语义：滚动框在写作区，非 .main）');
  /* beta421 守护不回退：编辑态不得被 72ch 行宽误伤 */
  ok(!/72ch/.test(ea), '编辑态 .editor-area 未被 72ch 行宽误伤（保持铺满）');
}

section('3. 沉浸状态单一来源：store.immersive + immersive.js 模块');
{
  ok(/\bimmersive:\s*false\b/.test(stateRaw), '★ state.js 有 immersive:false 单一状态');
  /* 模块存在且导出 apply/set/toggle/install 四个入口 */
  const mod = (() => {
    try {
      return read('src/store/modules/immersive.js');
    } catch {
      return '';
    }
  })();
  ok(!!mod, '★ src/store/modules/immersive.js 存在（沉浸逻辑单一来源）');
  for (const fn of ['applyImmersive', 'setImmersive', 'toggleImmersive', 'installImmersiveKeys']) {
    ok(new RegExp(`export function ${fn}\\b`).test(mod), `immersive.js 导出 ${fn}`);
  }
  ok(/dataset\.immersive\s*=/.test(mod), '★ 只有 immersive.js 写 <html data-immersive>（单一写入点）');
  ok(/store\.immersive\s*=/.test(mod), 'immersive.js 是 store.immersive 唯一写入处');
  ok(/installImmersiveKeys[\s\S]{0,800}Escape/.test(mod), 'installImmersiveKeys 监听 Escape（键盘退出）');
  ok(/setImmersive\(false\)/.test(mod), 'Escape 分支调用 setImmersive(false)');
  /* 聚合出口 re-export */
  ok(/export \{[^}]*\bsetImmersive\b[^}]*\} from '\.\/store\/modules\/immersive'/.test(storeEntry), 'store.js re-export 沉浸 API');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 第 4 节语义改写并就近标注：原断言「整条隐藏 .titlebar」，用户要求保留窗口最小化/最大化/关闭 → 改为只隐藏 .brand */
section('4. 全局显隐：App 壳层绑 immersive class + 隐藏周边（Beta.425 保留窗口控制）');
{
  ok(/:class="\{[^"]*immersive:\s*store\.immersive/.test(app), '★ app-shell 绑定 immersive:store.immersive');
  const shell = rule('.app-shell.immersive');
  ok(!!shell, 'base.css 有 .app-shell.immersive 块');
  /* Beta.425 需求变更：沉浸不再隐藏整条标题栏（要保留窗口最小化/最大化/关闭），
   * 改为隐藏侧栏/标签栏 + 标题栏里的品牌区。栅格保留 tb 行。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 用户「沉浸模式应有top按钮」：隐藏列表移除 .back-top，
   * 沉浸态保留返回顶部按钮（滚动源由 App.vue topScrollTarget 切到 .editor-area）。旧断言锁死含 .back-top，须同步改。 */
  const hideSel = '.app-shell.immersive :is(.sidebar, .tabbar)';
  const hideAt = base.indexOf(hideSel);
  const hideRule = hideAt >= 0 ? base.slice(hideAt, base.indexOf('}', hideAt)) : '';
  ok(/display:\s*none/.test(hideRule), '★ 沉浸态隐藏侧栏/标签栏（返回顶部按钮保留，Beta.476 放开）');
  ok(!/\.app-shell\.immersive\s+:is\([^)]*\.back-top/.test(base), '★ 沉浸态不再隐藏返回顶部按钮');
  /* 关键：不得把 .titlebar 整条藏掉（否则窗口按钮一起消失） */
  ok(!/\.app-shell\.immersive\s+:is\([^)]*\.titlebar/.test(base), '★ 沉浸态不整条隐藏 .titlebar（窗口按钮必须保留）');
  const brandHide = rule('.app-shell.immersive .titlebar .brand');
  ok(/display:\s*none/.test(brandHide), '沉浸态只隐藏标题栏品牌区');
  ok(/grid-template-areas:\s*'tb tb'\s*'main main'/.test(shell), '★ 栅格保留 tb 行（标题栏在，主区吃满剩余）');
  ok(/<WindowControls\s*\/>/.test(read('src/components/TitleBar.vue')), 'TitleBar 仍挂 WindowControls（最小化/最大化/关闭三键在位）');
  /* 编辑态页头在沉浸态隐藏 */
  const headHide = rule('.app-shell.immersive .page-head');
  ok(/display:\s*none/.test(headHide), '★ 沉浸态隐藏编辑态页头按钮栏');
  /* 退出控件已移入书写模块，App 不再有独立退出按钮 */
  ok(!/immersive-exit/.test(app), 'App 不再持有独立沉浸退出控件（已移入书写模块）');
}

section('5. 书写模块内的沉浸入口/退出按钮（Beta.425：按钮放进书写模块）');
{
  const barAt = tpl.indexOf('editor-immersive-bar');
  const barSeg = barAt >= 0 ? tpl.slice(barAt, barAt + 900) : '';
  ok(barAt >= 0, '★ 书写模块内有 .editor-immersive-bar 按钮条');
  ok(/@click="toggleImmersive"/.test(barSeg), '入口/退出共用一按钮切 toggleImmersive');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 图标语义：进入 maximize（四角向外）/ 退出 minimize（四角向内），旧 win-restore 双框窗口还原语义不符，已换 */
  ok(/name="maximize"/.test(barSeg) || /'maximize'/.test(barSeg), '进入态图标 maximize（四角向外）');
  ok(/minimize/.test(barSeg), '退出态图标 minimize（四角向内，同一按钮按状态切换）');
  ok(/:title="t\(store\.immersive \? 'post\.immersiveExit' : 'post\.immersiveEnter'\)"/.test(barSeg),
    '★ title 按状态在 immersiveExit/immersiveEnter 间切换');
  ok(/:aria-label="t\(store\.immersive \? 'post\.immersiveExit' : 'post\.immersiveEnter'\)"/.test(barSeg),
    '★ aria-label 同源切换（纯图标双线索）');
  /* 页头不再有沉浸入口（已移入书写模块），避免两处入口 */
  const headStart = tpl.indexOf('data-edit-head');
  const headSeg = tpl.slice(headStart, headStart + 3000);
  ok(!/@click="toggleImmersive"/.test(headSeg), '编辑态页头不再持有沉浸入口（唯一位于书写模块）');
}

section('6. 恢复路径收敛：watch(editing) 一处清 + onBeforeUnmount 兜底');
{
  /* 关键：离开编辑态有多条路径（cancelEdit/doSave/onMerge/切tab/newPostMode），
   * 清理必须收敛到 watch(editing) 一处，不能每个出口各写一句 setImmersive(false)。 */
  ok(/watch\(editing,\s*async\s*\(\)\s*=>\s*\{[\s\S]{0,400}setImmersive\(false\)/.test(codeOnly), '★ watch(editing) 内调用 setImmersive(false)（离开编辑态统一清）');
  ok(/if\s*\(!editing\.value[\s\S]{0,120}setImmersive\(false\)/.test(codeOnly), '★ 仅在 editing 转 false 时清（有 !editing.value 判据）');
  /* 焦点：watch 监听 store.immersive，进入聚焦编辑器 */
  ok(/watch\(\s*\(\)\s*=>\s*store\.immersive/.test(codeOnly), '★ PostView watch store.immersive（焦点归持有 editor 的组件）');
  ok(/commands\.focus\(\)/.test(codeOnly), '进入沉浸聚焦编辑器（commands.focus）');
  /* 卸载兜底：PostView 与 App 均清一次，防 tab 关闭后残留 */
  ok(/onBeforeUnmount\([\s\S]{0,600}setImmersive\(false\)/.test(codeOnly), 'PostView onBeforeUnmount 兜底清沉浸');
  ok(/onBeforeUnmount\([\s\S]{0,600}uninstallImmersiveKeys/.test(app), 'App onBeforeUnmount 注销 Escape 监听');
}

section('7. i18n：新 key 12 语同步 + 繁体逐字转写');
{
  const fresh = ['immersiveEnter', 'immersiveExit'];
  const LANGS = [
    ...read('src/i18n/index.js')
      .match(/export const LANGS = \[([\s\S]*?)\];/)[1]
      .matchAll(/key:\s*'([^']+)'/g)
  ].map((m) => m[1]);
  const langs = readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .map((f) => /^post\.(.+)\.js$/.exec(f))
    .filter(Boolean)
    .map((m) => m[1]);
  ok(
    LANGS.every((l) => langs.includes(l)) && langs.length === LANGS.length,
    `post 域语言包与 LANGS 一致（${LANGS.length} 语，磁盘 ${langs.length} 个）`
  );
  for (const lang of langs) {
    const txt = read(`src/i18n/parts/post.${lang}.js`);
    const miss = fresh.filter((k) => !new RegExp(`\\b${k}:`).test(txt));
    ok(miss.length === 0, `${lang}：新 key 齐全${miss.length ? `（缺 ${miss}）` : ''}`);
  }
  const zhCN = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-CN.js'))).default;
  const zhTW = (await import(path.join(ROOT, 'src/i18n/parts/post.zh-TW.js'))).default;
  for (const k of fresh) {
    ok(
      typeof zhCN[k] === 'string' && typeof zhTW[k] === 'string' && zhTW[k] === toTw(zhCN[k]),
      `${k}：繁体逐字转写一致（${zhTW[k] || '缺失'}）`
    );
  }
}

section('8. 图标单一来源：maximize / minimize 已在库（Beta.447 四角进出）');
{
  const icons = read('src/components/icon-antd.js');
  ok(/^\s{2}maximize:\s*\{/m.test(icons), 'maximize 图标已存在（进入沉浸，四角向外）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 退出图标换 minimize（四角向内）：清单唯一来源在 gen-icons.mjs，由脚本生成到 icon-antd.js */
  ok(/^\s{2}minimize:\s*\{/m.test(icons), 'minimize 图标已存在（退出沉浸，四角向内）');
  const gen = read('scripts/gen-icons.mjs');
  ok(/minimize:\s*\['lucide',\s*'minimize'\]/.test(gen), 'minimize 由 gen-icons 清单单一来源登记（lucide 四角向内形）');
}

section('9. 不回退：既有吸顶/工具栏/编辑器契约锚点仍在');
{
  ok(/page-head sticky-head/.test(pvRaw), '查看态页头 sticky-head 仍在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏加 ref="tbRef" 用于溢出测量，锚点放宽为前缀匹配 */
  ok(/<div class="editor-toolbar"/.test(pv), '编辑器工具栏仍在（沉浸隐藏的是页头，不是工具栏 DOM）');
  ok(/class="editor-area"/.test(pv), '.editor-area 仍在（滚动条是加约束，不是替换容器）');
  ok(/@click="toggleImmersive"/.test(app) || /@click="toggleImmersive"/.test(tpl), 'toggleImmersive 至少一处接线');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 新增第 10 节：闹钟三态可辨识度（比例 / 描边分离 / 三态配色各不同），守护用户「闹钟图标看不清区别」的诉求 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 第 10 节如实改写：用户拍板「不如直接把图标加在闹钟旁边」，
// 覆盖式角标 / 并排双图标（比例 + 描边环 + 第二枚）整体废弃，改为单枚闹钟 + 三态配色
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：第 10 节守「单枚闹钟 + 三色互不相同」
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 再次如实改写：用户要求四态用形状区分（灰空心/空心/实心+感叹号/红空心+大叉），
//   「三态只靠颜色」被推翻。本节保留 436 真正的结构诉求（只有一枚图形、无覆盖/并排），配色扩展为四态。
section('10. 闹钟四态可辨识度：单枚闹钟 + 四色互不相同（Beta.439 改写）');
{
  const phaseRaw = read('src/components/PhaseIcon.vue');
  const phase = stripComments(phaseRaw);
  const tpl = (/<template>([\s\S]*?)<\/template>\s*<script/.exec(phaseRaw) || ['', ''])[1];
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 439 起是自绘单枚 SVG（不再嵌 <Icon>），判据改为「只有一个 svg 根」 */
  ok((tpl.match(/<svg\b/g) || []).length === 1, '★ 模板恒为单枚闹钟（结构上不可能撞图标）');
  ok(!/position:\s*absolute|gap:/.test(phase), '★ 无覆盖 / 无并排补丁');
  const colorOf = (ph) => {
    const m = new RegExp('\\.phase-ico\\.phase-' + ph + '\\s+\\.phase-svg\\s*\\{\\s*color:\\s*var\\((--[\\w-]+)\\)').exec(phase);
    return m ? m[1] : '';
  };
  const cols = { none: colorOf('none'), overdue: colorOf('overdue'), soon: colorOf('soon'), future: colorOf('future') };
  for (const [ph, c] of Object.entries(cols)) {
    ok(!!c, `★ 相位 ${ph} 有独立配色（${c || '缺失'}）`);
  }
  ok(new Set(Object.values(cols)).size === 4, `★ 四态配色两两不同（none=${cols.none} overdue=${cols.overdue} soon=${cols.soon} future=${cols.future}）`);
  ok(!/PHASE_ICON|mark-clock|markSize/.test(phase), '★ 旧图标映射与比例常量已清除');
}

done();
