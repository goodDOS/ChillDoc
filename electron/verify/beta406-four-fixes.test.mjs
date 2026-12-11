/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.406 · 四项修复：浮窗不显示更多 / 标签标题回落 / 弹窗图标不跳 / 移除段落按钮
 * Beta.406 二次修正：第 1 项由「锁定 more」改为「显示层过滤掉 more」（用户澄清：不要显示，而非仅锁定）。
 *
 * 守护四件事：
 *  1. 自定义导航浮窗里根本不显示「更多」入口（显示层过滤；数据层 layout 仍保留，Sidebar 靠它渲染入口）；
 *  2. 标签标题「打开文档后一直是文档标题」——切到非文档页时必须回落，且切回文档 tab 要回填；
 *  3. 弹窗图标拖动重排不再瞬间跳位（TransitionGroup + FLIP move 动画）；
 *  4. 工具栏移除「段落 / 添加段落」两个冗余按钮。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const navModal = read('src/components/CustomNavModal.vue');
const navModalNoC = stripComments(navModal);
const tabsSrc = stripComments(read('src/store/modules/tabs.js'));
const tabBarSrc = stripComments(read('src/components/TabBar.vue'));
const toolbar = stripComments(read('src/pages/PostView.vue'));

section('1. 自定义导航浮窗不显示「更多」（显示层过滤，数据层保留）');
{
  // 用户在显示层不想看到 more 这一行 → toRows 的 filter 必须排除 id==='more'。
  // 注意：navPrefs 的 layout.primary 仍必须含 more（Sidebar 靠它渲染「更多」按钮），
  //   所以只能过滤「显示」，不能从 NAV_IDS / normalizeLayout 删除（那会让入口消失）。
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · toRows 已内联进 groups 的 computed（写法变了，语义没变）；
     判据改为直接锁「groups 里对 id !== 'more' 的过滤」这一不变量，而不是某个已不存在的局部函数名。 */
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 判据落到 groups 的过滤不变量（toRows 已内联，旧函数名不存在）
  const rowsFilter = /\.filter\(\s*id\s*=>\s*navMetaOf\(id\)\s*&&\s*id\s*!==\s*'more'\s*\)/.exec(navModalNoC);
  ok(!!rowsFilter, '找到「按元数据过滤 + 排除 more」这一处（groups 的 toRows）');
  ok(/id\s*!==\s*['"]more['"]/.test(navModalNoC),
    '★ 浮窗不显示「更多」（显示层过滤 id !== more）');
  // 数据层：navMeta.more 与 navPrefs 的 MORE_ID 必须保留（入口不能消失）
  ok(/more:\s*\{[^}]*\}/.test(stripComments(read('src/store/modules/navMeta.js'))),
    'navMeta 仍保留 more 元数据（数据层需要，≠ 显示）');
  ok(/MORE_ID\s*=\s*'more'/.test(stripComments(read('src/store/modules/navPrefs.js'))),
    'navPrefs 仍保留 MORE_ID（layout 里 more 入口不删，Sidebar 正常渲染）');
  // 反向守护：fixed 判据不再专门锁 more（more 已被过滤，无需再锁 → 撤销上轮锁定改法）
  const fixedAt = /fixed:\s*([^\n,}]+)/.exec(navModalNoC);
  ok(!/more/.test(fixedAt?.[1] || ''),
    `★ fixed 判据不再包含 more（上轮「锁定」改法已撤销，实得：${(fixedAt?.[1] || '').trim()}）`);
}

section('2. 标签标题回落：离开文档页必须清空，切回文档要回填');
{
  const applyBody = (/(?:export )?function applyTabEntry\(tab, entry, opts = \{\}\)\s*\{[\s\S]*?\n\}/.exec(tabsSrc) || [''])[0];
  ok(applyBody !== '', '找到 applyTabEntry');
  ok(applyBody.includes("tab.title = ''"), '★ applyTabEntry 保留清空标题');
  // ★ 本轮根因：关掉文档后标题残留 —— 保活 PostView 的异步 watch 会把标题写回
  //   正在回退的 tab；activateTab 激活固定页 tab 时没有兜底清残留标题。
  //   修复：activateTab 里对「固定页 tab（非 post/region）却带内容标题」做兜底清空。
  const activateBody = (/(?:export )?function activateTab\(id\)\s*\{[\s\S]*?\n\}/.exec(tabsSrc) || [''])[0];
  ok(activateBody !== '', '找到 activateTab');
  ok(/tab\.title\s*=\s*''/.test(activateBody),
    '★ activateTab 有兜底清空 tab.title（关掉文档后回退到固定页不留文档标题）');
  // 关闭流程掐断异步竞态：closeTab 移除 tab 前主动清标题
  const closeBody = (/(?:export )?async function closeTab\(id\)\s*\{[\s\S]*?\n\}/.exec(tabsSrc) || [''])[0];
  ok(closeBody !== '', '找到 closeTab');
  ok(/tab\.title\s*=\s*''/.test(closeBody),
    '★ closeTab 移除 tab 前清空其标题（掐断保活实例异步 watch 写回的竞态）');
  // TabBar.titleOf 的回落链完整
  const titleFn = (/function titleOf\(tab\)\s*\{[\s\S]*?\n\}/.exec(tabBarSrc) || [''])[0];
  ok(/if\s*\(tab\.title\)\s*return\s+tab\.title/.test(titleFn), 'titleOf 有标题用标题');
  ok(/PAGE_LABELS\[tab\.page\]/.test(titleFn), 'titleOf 无标题回落页面名');
  // 回填：PostView 的 setTabTitle watch 与 RegionView 的回写都必须存在
  ok(/setTabTitle\(props\.tabId/.test(toolbar), '★ PostView 仍有 setTabTitle 回填（切回文档 tab 显示标题）');
  const regionSrc = stripComments(read('src/pages/RegionView.vue'));
  ok(/setTabTitle\(myTabId/.test(regionSrc), '★ RegionView 仍有分区名回填');
}

section('3. 弹窗图标拖动重排不瞬跳（TransitionGroup + FLIP move）');
{
  // cm-list 应由普通 div v-for 改为 TransitionGroup，并对 move 定义过渡
  ok(/<TransitionGroup[\s\S]*?class="cm-list"|class="cm-list"[\s\S]*?TransitionGroup|<transition-group/i.test(navModal),
    '★ cm-list 使用 TransitionGroup（拖动 reorder 才有 FLIP move 过渡，不再瞬间跳位）');
  // 开闭标签配对：只改开标签会让 Vue 编译失败（build 抓得到，但契约单跑不该假绿）
  const openTG = (navModal.match(/<TransitionGroup\b/g) || []).length;
  const closeTG = (navModal.match(/<\/TransitionGroup>/g) || []).length;
  ok(openTG === closeTG && openTG >= 1, `★ TransitionGroup 开闭配对（open=${openTG} close=${closeTG}）`);
  ok(/\.cm-row-move|cm-list-move|-move\s*\{/.test(navModal), '★ 定义 move 过渡类（FLIP 动画本体）');
  ok(/transition:[^;]*transform|transform\s+[\d.]+s/.test(navModal), '★ move 过渡含 transform（位移动画，不是只淡入）');
}

section('4. 移除「段落 / 添加段落」冗余按钮');
{
  ok(!/TB\.paragraph/.test(toolbar), '★ 模板与脚本无 TB.paragraph 调用（段落按钮移除）');
  ok(!/TB\.splitPara/.test(toolbar), '★ 模板与脚本无 TB.splitPara 调用（添加段落按钮移除）');
  ok(!/name="pilcrow"/.test(toolbar), '★ 无 pilcrow（段落）图标按钮');
  ok(!/name="corner-down-left"/.test(toolbar), '★ 无 corner-down-left（添加段落）图标按钮');
  // 其余工具栏按钮与分组不能受影响
  for (const needle of ['TB.undo', 'TB.bold', 'TB.h1', 'TB.ul', '<EmojiPicker', 'TB.clearFormat']) {
    ok(toolbar.includes(needle), `保留既有按钮 ${needle}`);
  }
}

done();
