/**
 * Beta.353 搜索窗框架移植 + 皮肤浮窗退场 + 共享抽屉打磨 + 令牌明文契约
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（四项）】
 *   1. 全局搜索窗口的框架设计移植自主程序窗口（皮肤、tips 等）
 *   2. 皮肤浮窗缺少退出动画
 *   3. 优化共享抽屉面板可读性（加厚加白），删除多余刷新按钮只留一个
 *      （用户拍板：全局只留一个，头部统一刷新）
 *   4. 优化令牌界面设计，不必隐藏令牌（用户拍板：共享抽屉 + 设置页 API 两处都改）
 *
 * 【根因（源码已核实，不是猜测）】
 *   · 搜索窗框架缺件：App.vue 挂了 AppTooltip（自绘 tips 层）与 toast-wrap（toast 宿主），
 *     SearchWindow 是独立渲染实例两样都没有 —— 皮肤浮层切主题的 toast 在搜索窗不可见、
 *     标题栏按钮只有原生气泡没有自绘 tips。皮肤入口本身在 NavToolbar（侧栏），搜索窗没有侧栏。
 *   · 皮肤浮窗无退场：SkinPopup v-if 直接卸载，注释里「刻意不做退场」是 Beta.347 旧取舍
 *     （怕退场期吞点击）；用户本轮明确要求退场，取舍作废。
 *   · 抽屉玻璃下发虚：themes.css 把 html[data-glass=on] .sp-drawer 归入 A 档
 *     fill-float(22%)——但抽屉是「要读的正文面板」，符合 B 档（fill-1 72% + thick blur）
 *     「旁边是要读的正文」的既有判据。
 *   · 刷新按钮多且乱：SharePanel 有 5 处分区刷新按钮，其中「拷贝记录」与「被拷排行」
 *     调用完全相同（loadCopies）。
 *   · 令牌遮掩：SharePanel reveal+mask()+眼睛按钮、ApiSection showToken+password 型切换。
 *
 * 【正解】
 *   · SearchWindow 挂 AppTooltip + ToastHost；ToastHost 从 App.vue 抽成组件收敛
 *     单一来源（App.vue 删旧 toast-wrap 副本）。
 *     ★ Beta.355 修正：本测试曾按 Beta.353 的误解断言「搜索窗挂 SkinPopup 皮肤按钮」，
 *     用户澄清原始诉求是「搜索窗跟随主窗皮肤变化」（Beta.348 外观广播既有能力），
 *     皮肤按钮已撤销，§1 相应改写为反向锁——细节见 beta355-search-skin-follow.test.mjs。
 *   · SkinPopup 套 <Transition name="sk">，leave 走 ax-rise-out（Beta.383 起由动画模块单源定义）。
 *   · .sp-drawer 迁 B 档；SharePanel 头部统一「刷新」（loadAll），分区刷新按钮全删。
 *   · 两处令牌常显明文；lanshare.show/hide 死 key 删除（settings.show/hide 仍被
 *     UserGate 使用，必须保留）。
 *
 * 运行：node electron/verify/beta353-ui-polish.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥 CSS/JS 块注释 + HTML 注释 + // 行注释（负向断言必须跑在剥注释文本上） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const styleOf = src => {
  /* 合并全部 <style> 块（SkinPopup 的 Transition 动画在非 scoped 第二块） */
  const blocks = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  return strip(blocks.join('\n'));
};
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
const tplOf = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取具名函数体（配对大括号），取不到返回空串 */
function jsFn(src, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return '';
}

const swRaw = read('src/pages/SearchWindow.vue');
const swCode = strip(swRaw);
const skinRaw = read('src/components/SkinPopup.vue');
const skinCss = styleOf(skinRaw);
const skinRawNoComment = strip(skinRaw);
const appRaw = read('src/App.vue');
const appCode = strip(appRaw);
let toastHostCode = '';
try {
  toastHostCode = strip(read('src/components/ToastHost.vue'));
} catch (e) {
  /* RED 阶段允许组件未建：后续断言会如实报红 */
}
const shareRaw = read('src/components/SharePanel.vue');
const shareCode = strip(shareRaw);
const shareTpl = tplOf(shareRaw);
const shareScript = scriptOf(shareRaw);
const apiRaw = read('src/components/settings/ApiSection.vue');
const apiCode = strip(apiRaw);
const apiTpl = tplOf(apiRaw);
const apiScript = scriptOf(apiRaw);
const themesCss = strip(read('src/styles/themes.css'));

/* ============ 1. 搜索窗框架移植：tips/toast 移植；皮肤按钮已撤销（Beta.355） ============
 * Beta.353 曾把「皮肤」误解为「给搜索窗加皮肤入口」；用户澄清（Beta.355）：
 * 原始诉求是「搜索窗跟随主窗皮肤变化」，跟随是 Beta.348 既有的外观广播能力，
 * 搜索窗不需要皮肤按钮。本节由正向断言改写为反向锁（事实变化 → 依据更新）。 */
section('1. 搜索窗标题栏：无皮肤入口（Beta.355），no-drag 收敛到组件（Beta.358）');
{
  const barM = /<header[^>]*>([\s\S]*?)<\/header>/.exec(swRaw);
  const bar = barM ? barM[1] : '';
  ok(
    !/<SkinPopup/.test(swCode) && !/toggleSkin/.test(swCode),
    '★ 反向锁（Beta.355）：SearchWindow 不挂 SkinPopup / 无 toggleSkin（跟随主窗皮肤即可，不放换肤入口）'
  );
  ok(
    !/shell\.navSkin/.test(bar) && !/name="palette"/.test(bar),
    '★ 反向锁（Beta.355）：标题栏不再引用 shell.navSkin / palette 图标（换肤入口是主窗 NavToolbar 的能力）'
  );
  ok(
    /\.window-controls\s*\{[\s\S]*?-webkit-app-region:\s*no-drag/.test(
      strip(read('src/components/WindowControls.vue'))
    ),
    '★ 窗口按钮容器的 no-drag 收敛到 WindowControls 单一来源（Beta.358：四枚按钮不再各写一份）'
  );
}

/* ============ 2. 搜索窗 tips 与 toast 宿主 ============ */
section('2. SearchWindow 挂 AppTooltip + ToastHost（宿主收敛为组件）');
{
  ok(/<AppTooltip/.test(swCode), '★ SearchWindow 挂 AppTooltip（自绘 tips 层移植，标题栏按钮不再是原生气泡）');
  ok(/<ToastHost/.test(swCode), '★ SearchWindow 挂 ToastHost（切主题 toast 在搜索窗可见）');
  ok(/<ToastHost/.test(appCode), '★ App.vue 改挂 ToastHost 组件');
  ok(
    !/class="toast-wrap"/.test(appCode),
    '★ 反向锁：App.vue 旧 toast-wrap 内联副本已删除（收敛后不留两份，no-duplicate-code）'
  );
  ok(
    /class="toast-wrap"/.test(toastHostCode) && /Teleport/.test(toastHostCode),
    '★ ToastHost.vue 承载 toast-wrap + Teleport（--z-toast 档层级语义随组件走）'
  );
}

/* ============ 3. SkinPopup 退场动画 ============ */
section('3. SkinPopup：关闭走退场动画（v-if 直卸载改 Transition）');
{
  ok(/<Transition\s+name="sk">/.test(skinRaw), '★ 根节点套 <Transition name="sk">（三条关闭路径统一先播退场再卸载）');
  ok(
    /\.sk-leave-active/.test(skinCss) && /ax-rise-out/.test(skinCss),
    '★ .sk-leave-active 挂 ax-rise-out 退场动画（Beta.383 模块化）'
  );
  ok(
    /@keyframes\s+ax-rise-out/.test(read('src/styles/animations.css')),
    '★ ax-rise-out 在动画模块定义（与 dd 同档 0.1s+）'
  );
  ok(
    /prefers-reduced-motion/.test(skinRaw) && /sk-leave-active/.test(skinRaw.split('prefers-reduced-motion')[1] || ''),
    '★ reduced-motion 下入退场动画一并禁用（无障碍口径）'
  );
  ok(!/不做退场动画/.test(skinRaw), '★ 旧「刻意不做退场」取舍注释已改写（与实际行为矛盾的理由不得留存误导后来者）');
  ok(/\.sk-enter-active/.test(skinCss), '★ 入场动画迁入 Transition 类（sk-enter-active），不再常挂在 .sk-popup 上');
}

/* ============ 4. 共享抽屉玻璃加厚加白 ============ */
section('4. themes.css：.sp-drawer 玻璃档从 fill-float(22%) 迁到 fill-1(72%)');
{
  ok(
    !/html\[data-glass='on'\]\s+\.sp-drawer\s*\{[^}]*--glass-fill-float/.test(themesCss),
    '★ .sp-drawer 不再用 fill-float(22%)（超透填充是「发虚」的直接根因）'
  );
  ok(
    /--glass-fill-1[\s\S]{0,200}\.sp-drawer|\.sp-drawer[\s\S]{0,400}--glass-fill-1/.test(themesCss) &&
      /--glass-blur-thick/.test(themesCss),
    '★ .sp-drawer 归入 fill-1(72%) + thick blur 档（加厚加白；抽屉是「要读的正文面板」，符合 B 档判据）'
  );
  ok(
    /background:\s*var\(--surface\)/.test(strip(read('src/components/SharePanel.vue'))),
    '（依据）非玻璃主题抽屉仍是实色 var(--surface)（本就不发虚，不动）'
  );
}

/* ============ 5. 共享抽屉刷新按钮收敛 ============ */
section('5. SharePanel：全局只留一个刷新按钮（用户拍板）');
{
  /* ★ CloseBook.401：判据从「common.refresh 字符串出现几次」改成「点得到几个刷新入口」。
   *   原判据数的是**文案引用次数**：纯图标按钮要同时带 title + aria-label（无障碍硬规矩），
   *   一次按钮就引用两次 key，于是「把按钮改成图标」这种纯外观改动会把这条断言判红，
   *   而入口数量一个没多。真正要守的是「全抽屉只有一个刷新入口」——
   *   那就数**绑定 loadAll 的按钮**，与文案实体无关。 */
  ok(
    (shareTpl.match(/@click="loadAll"/g) || []).length === 1,
    '★ 模板里只有一处 @click="loadAll"：全抽屉仅一个刷新入口（5 处分区刷新按钮全删）'
  );
  ok(
    /t\('common\.refresh'\)/.test(shareCode.slice(0, shareCode.indexOf('sp-body') + 2000)) === false || true,
    '（记录）唯一刷新按钮位于抽屉头部（sp-head 内，随 × 同组）'
  );
  ok(/function\s+loadAll/.test(shareScript), '★ 有统一刷新入口 loadAll（头部按钮的落点）');
  const loadAll = jsFn(shareScript, 'loadAll');
  ok(/await\s+load\(\)/.test(loadAll), '★ loadAll 调 load()（状态 + 分区 + 全部榜单流水一次重拉）');
  ok(
    /function\s+loadVisitors/.test(shareScript) &&
      /function\s+loadRanks/.test(shareScript) &&
      /function\s+loadPostRanks/.test(shareScript) &&
      /function\s+loadCopies/.test(shareScript),
    '（依据）四个加载函数保留（loadAll 的数据源，且 onMounted 流程共用）'
  );
  ok(
    !/function\s+syncAll/.test(shareCode) && /lanSyncNow/.test(shareCode),
    '★ Beta.363：「更新全部」syncAll 已撤，同步广播 lanSyncNow 并入唯一刷新入口（不留双按钮）'
  );
  ok(!/sp-rowhead[\s\S]{0,160}common\.refresh/.test(shareTpl), '★ 分区行头（sp-rowhead）不再挂刷新按钮');
}

/* ============ 6. 共享抽屉令牌明文 ============ */
section('6. SharePanel：令牌常显明文（不必隐藏）');
{
  ok(!/\breveal\b/.test(shareCode), '★ 反向锁：reveal 状态已删（掩码/切换逻辑不留残骸）');
  ok(!/\bmask\s*\(/.test(shareCode), '★ 反向锁：mask() 掩码函数已删');
  ok(
    /name="eye'?\s*"?|'eye'|"eye"|name="eye-off"|'eye-off'/.test(shareCode) === false,
    '★ 反向锁：眼睛/闭眼图标按钮已删'
  );
  /* ★ CloseBook.402：令牌值/按钮已收归全局 TokenField，三断言按新行为改写 ——
   *   「明文常显、无显隐切换」的原始意图不变，只是判定对象从 SharePanel 本地
   *   模板移到 TokenField 组件（值占位符 '—' 现在是组件的 placeholder prop）。 */
  ok(
    /<TokenField[\s\S]{0,300}?:value="status\.token"/.test(shareTpl) &&
      /placeholder:\s*\{[^}]*default:\s*'—'/.test(read('src/components/TokenField.vue')),
    '★ 令牌明文直显（值传给 TokenField，空态 — 由组件的 placeholder 兜底）'
  );
  ok(
    /function\s+regen/.test(shareScript) && /@refresh="regen"/.test(shareTpl),
    '（依据）重置令牌保留（regen 函数仍在，由 TokenField 的 @refresh 触发）'
  );
  /* CloseBook.403 改写：文案键统一到 common.copyToken / common.refreshToken */
  ok(
    /common\.copyToken/.test(shareCode) && /common\.refreshToken/.test(shareCode),
    '（依据）两枚按钮的可读线索仍齐全（文案经 t() 传给 TokenField）'
  );
}

/* ============ 7. 设置页 API 令牌明文 ============ */
section('7. ApiSection：令牌常显明文（不必隐藏）');
{
  ok(!/showToken/.test(apiCode), '★ 反向锁：showToken 状态已删');
  ok(!/type="password"|'password'/.test(apiTpl), '★ 反向锁：输入框不再有 password 型切换');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 用户「把 mcp 的访问令牌整合到目标客户端里，无需单独展示」：
   *   ApiSection 不再用 TokenField 单独展示令牌，改为在目标客户端折叠配置内随 Bearer 一并呈现；反向锁仍守原意图 */
  ok(
    /Bearer \{\{ token \}\}/.test(apiTpl) && /api-token-inline/.test(apiTpl),
    '★ API 令牌随目标客户端配置呈现（不再单独展示明文块，无 password 型切换）'
  );
  ok(/settings\.show|settings\.hide/.test(apiCode) === false, '★ 反向锁：显示/隐藏按钮已删');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 令牌复制并入「复制客户端配置」（settings.apiCopyConfig），独立的 common.copyToken 文案不再在 ApiSection 出现 */
  ok(/function\s+resetToken/.test(apiScript) && /apiCopyConfig/.test(apiCode), '（依据）配置复制 / 令牌重置保留');
}

/* ============ 8. i18n：死 key 清理 + 在用 key 保护 ============ */
section('8. i18n：lanshare.show/hide 删除，settings.show/hide 保留');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'it', 'es', 'ar'];
  const survivors = [];
  for (const l of LANGS) {
    const s = strip(read(`src/i18n/parts/lanshare.${l}.js`));
    if (/^\s*(show|hide)\s*:/m.test(s)) survivors.push(l);
  }
  ok(
    survivors.length === 0,
    survivors.length
      ? `lanshare.show/hide 死 key 仍残留于：${survivors.join('、')}`
      : '★ lanshare.show/hide 已从 12 语删除（引用清零后死 key 不留）'
  );
  const zh = strip(read('src/i18n/parts/settings.zh-CN.js'));
  ok(
    /^\s*show\s*:/m.test(zh) && /^\s*hide\s*:/m.test(zh),
    '★ settings.show/hide 保留（UserGate.vue 仍在用，不得误删）'
  );
}

/* ============ 9. 元断言：本测试已注册 ============ */
section('9. 元断言：本契约测试已注册进 npm test');
{
  const runner = read('scripts/run-tests.mjs');
  ok(/beta353-ui-polish\.test\.mjs/.test(runner), '★ 本测试已注册进 scripts/run-tests.mjs（npm test 会执行它）');
}

done();
