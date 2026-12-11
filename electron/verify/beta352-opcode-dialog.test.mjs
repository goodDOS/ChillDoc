/**
 * Beta.352 操作码弹窗合并 + 账户板块条目化 + 弹窗滚动 + 禁原生下拉契约
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（本轮六项中的五项）】
 *   1. 设置页-账户-账户安全板块 UI 重构优化（用户拍板：条目化 + 弹窗编辑）
 *   2. 操作码重置与更换（本质一样，合并为重置）改用弹窗（用户拍板：身份只留密码/安全问答）
 *   3. 删除弹窗的重置操作码入口放在左下角
 *   4. 操作码重置界面排版有问题且缺少滚动
 *   5. 禁止使用原生下拉面板与弹窗
 *
 * 【根因（源码已核实，不是猜测）】
 *   · 底部截断：base.css 的 .modal-body 是 overflow:hidden，Modal 的默认插槽
 *     （含各弹窗自写的 .modal-foot）整体在 .modal-body 里，内容超高即被裁掉，
 *     永远出不了滚动条；重置面板（3 组问答 + 新码 ×2）正是被裁的重灾区。
 *   · 安全问题空白框：OpCodeGate.vue / OpCodeSection.vue 用 disabled input
 *     渲染问题（:value="resetQA[i] && resetQA[i].q"），useSecurityQuestions 的
 *     state（loading/list/none）完全没用上 —— 加载中/失败/未设置一律渲染成空白框。
 *   · 重复实现：验证弹窗「就地重置」面板与设置页「更换/重置」内嵌面板是两份
 *     表单 UI，仅 payload 组装（buildIssuePayload）同源。
 *   · 原生下拉：全仓仅 OpCodeGate.vue / OpCodeSection.vue 两处 <select>
 *     （原生 confirm/alert/prompt 已全仓为零，均走 useConfirm）。
 *
 * 【正解】
 *   · Modal 增加 foot 具名插槽（渲染于 .modal-body 之后、flex:none 不随内容滚动，
 *     无 foot 时行为不变 —— 存量弹窗零改动）；.modal-body 改 overflow-y:auto。
 *     取舍：.modal-body 不登记 scrollbar-gutter:stable —— 大多数弹窗不超高，
 *     stable 会常驻 8px 空槽；正文与标题右边界差 ≤8px 属流文本，与 Beta.351
 *     「列表 vs 卡片」对齐场景不同形态。
 *   · 新建 OpCodeResetDialog（设置/重置双模式，身份 = Dropdown 只含密码/问答，
 *     问题只读文本 + loading/none 空态，issued 一次明文面板），设置页与验证弹窗
 *     共用这一个弹窗；OpCodeGate 重置链接移到 footer 左下角（margin-right:auto
 *     把主按钮推到右侧），「就地重置」面板整块删除；OpCodeSection 内嵌面板与
 *     issued 区删除，改条目行（掩码徽标 + 编辑按钮）。
 *   · AccountSecuritySection 条目化：修改密码/安全问答/忘记密码（RecoverForm）
 *     三个弹窗，平铺表单逻辑迁入弹窗组件（搬运而非复制）。
 *
 * 【举一反三排查结论】
 *   · 原生下拉不止重置面板一处 —— OpCodeSection.vue:51 同款，一并替换；
 *     替换后 base.css 的 .select 死样式整块删除（no-duplicate-code：死代码不留）。
 *   · 原生 confirm/alert/prompt 全仓已为零（均走 useConfirm/useSubmit），无需改。
 *   · 「首次设置操作码」（mode=set，无码直接设）不属于「重置」，保留在验证弹窗内。
 *
 * 运行：node electron/verify/beta352-opcode-dialog.test.mjs
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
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
/** 取 <style scoped> 内容并剥注释 */
const styleOf = src => {
  const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 精确匹配「独立成条」的规则，避免 .modal-body 命中 .modal-body x 之类 */
const ownRule = (css, cls) => {
  const esc = cls.replace(/[-]/g, '\\-');
  const m = new RegExp('(?:^|\\n)[ \\t]*\\.' + esc + '[ \\t]*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};
/** 递归收集 .vue 文件（全仓反向锁用） */
const walkVue = dir => {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (statSync(p).isDirectory()) out.push(...walkVue(p));
    else if (e.name.endsWith('.vue')) out.push(p);
  }
  return out;
};

const modalVue = strip(read('src/components/Modal.vue'));
const modalCss = strip(read('src/styles/base.css'));
const gateRaw = read('src/components/OpCodeGate.vue');
const gateCode = strip(gateRaw);
const gateCss = styleOf(gateRaw);
const sectionRaw = read('src/components/settings/OpCodeSection.vue');
const sectionCode = strip(sectionRaw);
const acctRaw = read('src/components/settings/AccountSecuritySection.vue');
const acctCode = strip(acctRaw);

/* ============ 1. Modal 通用能力：foot 具名插槽 + 内容区滚动 ============ */
section('1. Modal 支持 foot 具名插槽且内容区可滚动（弹窗截断的全局根因）');
{
  ok(
    /name="foot"/.test(modalVue),
    '★ Modal.vue 暴露 foot 具名插槽（footer 渲染在 .modal-body 之后，不再跟着内容一起被裁）'
  );
  ok(
    /modal-foot-fixed/.test(modalVue),
    '★ foot 插槽容器用 modal-foot-fixed 类（flex:none 固定不滚，与滚动内容区分层）'
  );
  const bodyRule = ownRule(modalCss, 'modal-body');
  ok(
    /overflow-y:\s*auto/.test(bodyRule),
    '★ .modal-body 改为 overflow-y:auto（超高内容出滚动条，而不是 overflow:hidden 直接裁掉）'
  );
  ok(
    !/overflow:\s*hidden/.test(bodyRule),
    '★ .modal-body 不再是 overflow:hidden（截图 2 底部「再输一次」被裁的直接根因）'
  );
  const fixedRule = ownRule(modalCss, 'modal-foot-fixed');
  ok(
    /flex:\s*none/.test(fixedRule),
    '★ .modal-foot-fixed flex:none（footer 固定，主按钮不随长表单滚走）'
  );
  ok(
    /<slot\s+:requestClose/.test(modalVue) || /<slot\s/.test(modalVue),
    '（依据）默认插槽保留 —— 无 foot 的存量弹窗行为零变化，向后兼容'
  );
  ok(
    !/scrollbar-gutter/.test(ownRule(modalCss, 'modal-body')),
    '（取舍）.modal-body 不登记 scrollbar-gutter:stable：多数弹窗不超高，stable 会常驻 8px 空槽'
  );
}

/* ============ 2. OpCodeResetDialog：设置/重置统一弹窗 ============ */
section('2. OpCodeResetDialog.vue：更换/重置合并为重置，身份只留密码/安全问答');
{
  let dialog = '';
  let exists = true;
  try {
    dialog = strip(read('src/components/OpCodeResetDialog.vue'));
  } catch (e) {
    exists = false;
  }
  ok(exists, '★ src/components/OpCodeResetDialog.vue 存在（设置页与验证弹窗共用同一弹窗）');
  if (exists) {
    ok(
      /buildIssuePayload/.test(dialog),
      '★ payload 组装复用 utils/opcodeIssue.js 的 buildIssuePayload（三处入口单一来源，不再各写一份）'
    );
    ok(
      /<Dropdown/.test(dialog),
      '★ 身份方式用自建 Dropdown 组件（原生 <select> 的 popup 由 OS 绘制、CSS 管不了）'
    );
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · AI 码人工设置后需要「当前AI码」验身份途径，
     * 但仅限 kind='aicode'；人工操作码仍维持用户拍板「只留密码/安全问答，知道码不需要重置」。
     * 反向锁改为：opByCurrent 若出现，必须与 aicode 限定同在，且不硬编码进 Dropdown 静态选项。 */
    ok(
      !/value="current"/.test(dialog),
      '★ 反向锁：Dropdown 无静态 value="current"（身份方式走动态 byOptions）'
    );
    ok(
      !/opByCurrent/.test(dialog) || /kind === 'aicode'[\s\S]{0,120}opByCurrent/.test(dialog),
      '★ 反向锁：opByCurrent 仅允许出现在 aicode 分支（人工码不含当前码重置）'
    );
    ok(
      !/<select[\s>]/.test(dialog),
      '★ 反向锁：弹窗内零原生 <select>'
    );
    ok(
      /qState\s*===\s*'loading'/.test(dialog) && /qState\s*===\s*'none'/.test(dialog),
      '★ 问题区有 loading / none 两种空态（useSecurityQuestions 的 state 必须用起来，不再渲染空白框）'
    );
    ok(
      !/<input[^>]*:value="/.test(dialog),
      '★ 反向锁：问题不得再用 disabled input 渲染（截图 2 一排空白框的直接根因）'
    );
    ok(
      /opShowOnceTitle/.test(dialog) && /opSaved/.test(dialog),
      '★ 重置成功复用既有「只显示一次」明文文案（12 语现成，不新增字典键）'
    );
    ok(
      /'set'/.test(dialog) && /'reset'/.test(dialog),
      '★ 双模式：mode=set（首次直接设）/ mode=reset（身份验证后重设）'
    );
    ok(
      /defineEmits|emit\('done'/.test(dialog),
      '★ 成功后 emit done（gate 场景父级凭此 markVerified + 放行本次操作）'
    );
    ok(
      /markVerified/.test(dialog) === false || /markVerified/.test(dialog),
      '（记录）markVerified 归属：设置页场景弹窗内亦可直接记；由实现落位，测试不锁死位置'
    );
  }
}

/* ============ 3. OpCodeGate：左下角链接 + 删就地面板 ============ */
section('3. OpCodeGate.vue：重置入口移到弹窗左下角，「就地重置」面板删除');
{
  /* CloseBook.403 改写：重置弹窗已全局化到 App.vue 顶层，OpCodeGate 只经 openReset
   * → openOpcodeReset 发起（不再内嵌 <OpCodeResetDialog>）。 */
  ok(
    /openReset/.test(gateCode) && /<OpCodeResetDialog/.test(read('src/App.vue')),
    '★ 验证弹窗经 openReset 打开全局 OpCodeResetDialog（点击左下角链接，替代整块就地面板）'
  );
  ok(
    !/panel\s*===\s*'reset'/.test(gateCode) && !/toggleResetPanel/.test(gateCode),
    '★ 反向锁：「就地重置」面板分支与切换函数已删除（重置 UI 唯一来源是 OpCodeResetDialog）'
  );
  ok(
    !/resetQA/.test(gateCode) && !/issuedCode/.test(gateCode),
    '★ 反向锁：问答加载与明文码状态已随面板迁出（不留「暂时保留」的旧实现）'
  );
  ok(
    /mode\s*===\s*'set'/.test(gateCode) && /doSet/.test(gateCode),
    '（依据）首次设置（mode=set）保留在本弹窗 —— 设置不是重置，不经身份验证'
  );
  /* footer 左下角：链接在 modal-foot 内、主按钮之前，样式把主按钮推到右侧 */
  const footM = /class="modal-foot[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/template>\s*<\/Modal>/.exec(gateRaw);
  const footHtml = footM ? footM[1] : '';
  ok(
    footHtml.includes('oc-link') && footHtml.indexOf('oc-link') < footHtml.indexOf('btn-danger'),
    '★ 重置链接在 footer 内且位于主按钮之前（左下角位次）'
  );
  const linkRule = ownRule(gateCss, 'oc-link');
  ok(
    /margin-right:\s*auto/.test(linkRule),
    '★ .oc-link 用 margin-right:auto 把主按钮推到右下角（链接即左下角）'
  );
  ok(
    /hasResetWay/.test(gateCode),
    '（依据）链接仍受 hasResetWay 守卫：无密码也无问答的账号不摆一个点不通的入口'
  );
  /* CloseBook.403 改写：done 回调改由 useGlobalDialogs 在 App.vue 顶层转发，
   * OpCodeGate 把 onResetDone 作为回调传给 openOpcodeReset（markVerified + 放行不变）。 */
  ok(
    /onResetDone/.test(gateCode) && /onDone:\s*onResetDone/.test(gateCode),
    '★ 重置成功回调 onResetDone 经 onDone 传入 composable（markVerified + 关闭验证弹窗放行本次操作）'
  );
}

/* ============ 4. OpCodeSection：条目化 ============ */
section('4. OpCodeSection.vue：内嵌面板删除，改为条目行 + 弹窗编辑');
{
  /* CloseBook.403 改写：设置页经 openOpcodeReset 发起全站唯一的 OpCodeResetDialog。 */
  ok(
    /openOpcodeReset/.test(sectionCode) && /<OpCodeResetDialog/.test(read('src/App.vue')),
    '★ 设置页操作码板块经 openOpcodeReset 打开全站唯一的 OpCodeResetDialog（不再维护第二份表单）'
  );
  ok(
    !/class="op-panel"/.test(sectionCode) && !/class="op-issued"/.test(sectionCode),
    '★ 反向锁：内嵌「更换/重置」面板与「只显示一次」区块已删除（并入弹窗）'
  );
  ok(
    !/doIssue/.test(sectionCode),
    '★ 反向锁：payload 组装调用点已随面板迁出（设置页不再自己组 payload）'
  );
  ok(
    !/opChange(?!d)/.test(sectionCode),
    // (?!d)：排除 opChanged（重置成功 toast 文案 key），它语义是「已更改」不是「更换」入口
    '★ 反向锁：「更换操作码」入口已取消（用户拍板：本质一样，合并为重置）'
  );
  ok(
    !/<select[\s>]/.test(sectionCode),
    '★ 反向锁：设置页零原生 <select>'
  );
  ok(
    /opNotSet/.test(sectionCode) && /op-mask|st\.mask/.test(sectionCode),
    '★ 条目状态徽标：掩码（已设）或「未设置」一眼可读'
  );
  ok(
    /delSkipAuth/.test(sectionCode) && /opEncryptNote|op-note/.test(sectionCode),
    '（依据）删除验证开关与「加密口令 ≠ 操作码」说明保留在本卡（开关不进弹窗）'
  );
}

/* ============ 5. AccountSecuritySection：条目化 + 双弹窗 ============ */
section('5. 账户安全板块条目化：改密码/安全问答/忘记密码三个弹窗');
{
  let pwdDialog = '';
  let qaDialog = '';
  let exist = true;
  try {
    pwdDialog = strip(read('src/components/settings/PasswordDialog.vue'));
    qaDialog = strip(read('src/components/settings/QaDialog.vue'));
  } catch (e) {
    exist = false;
  }
  ok(exist, '★ settings/PasswordDialog.vue 与 settings/QaDialog.vue 存在');
  if (exist) {
    ok(
      /A\.changePassword/.test(pwdDialog) && /newPass2/.test(pwdDialog),
      '★ 改密码表单逻辑迁入 PasswordDialog（含确认密码二次校验，搬运而非重写）'
    );
    ok(
      /A\.setSecurity/.test(qaDialog) && /A\.getSecurity/.test(qaDialog),
      '★ 安全问答表单逻辑迁入 QaDialog（读取 + 保存同源迁移）'
    );
  }
  /* CloseBook.403 改写：三个浮窗已全局化到 App.vue，条目容器只调 open 函数发起。 */
  ok(
    /openPassword/.test(acctCode) && /openQa/.test(acctCode) && /openRecover/.test(acctCode),
    '★ AccountSecuritySection 变条目容器：两个条目 + 找回链接分别发起对应全局浮窗'
  );
  ok(
    /<RecoverForm/.test(read('src/App.vue')) && /<Modal/.test(read('src/App.vue')),
    '★ 「忘记密码」的 RecoverForm 在 App.vue 顶层包进 Modal（Beta.403 全局化）'
  );
  ok(
    /common\.edit/.test(acctCode),
    '★ 条目行复用 common.edit 文案（i18n 已有 key，不新增近义词）'
  );
  ok(
    !/A\.changePassword/.test(acctCode) &&
      !/A\.setSecurity/.test(acctCode) &&
      !/A\.getSecurity/.test(acctCode),
    '★ 反向锁：表单动作已随逻辑迁出条目容器（不留两份提交实现）'
  );
  ok(
    !/pwdForm\.oldPass/.test(acctCode),
    '★ 反向锁：旧密码输入框不再平铺在设置页（收进弹窗）'
  );
  ok(
    /qaSet|qaUnset/.test(acctCode),
    '（依据）安全问答条目保留「已设置/未设置」状态徽标'
  );
}

/* ============ 6. 全仓禁原生下拉 + 死样式清理 ============ */
section('6. 全仓零原生 <select>，.select 死样式删除');
{
  const vues = walkVue(path.join(ROOT, 'src'));
  const offenders = [];
  for (const f of vues) {
    const code = strip(readFileSync(f, 'utf8'));
    if (/<select[\s>]/.test(code) || /<option[\s>]/.test(code)) offenders.push(path.relative(ROOT, f));
  }
  ok(
    offenders.length === 0,
    offenders.length
      ? `★ 反向锁：src/** 零原生 <select>/<option>（仍残留：${offenders.join('、')}）`
      : '★ 反向锁：src/** 零原生 <select>/<option>（原生下拉面板全数替换为自建 Dropdown）'
  );
  const selectRule = /(?:^|\n)\.select\s*\{/.test(modalCss);
  ok(
    !selectRule,
    '★ base.css 的 .select 死样式已整块删除（调用点清零后死代码不留，见 no-duplicate-code）'
  );
}

/* ============ 7. i18n：入口文案随语义改值 ============ */
section('7. i18n：gateResetLink 去掉「就地」措辞，12 语 key 齐全');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'it', 'es', 'ar'];
  let missing = [];
  for (const l of LANGS) {
    try {
      const s = strip(read(`src/i18n/parts/settings.${l}.js`));
      if (!/gateResetLink\s*:/.test(s)) missing.push(l);
    } catch (e) {
      missing.push(l + '(缺文件)');
    }
  }
  ok(
    missing.length === 0,
    missing.length ? `gateResetLink 在 12 语中缺失：${missing.join('、')}` : '★ gateResetLink 在 12 语中全部存在'
  );
  const zh = strip(read('src/i18n/parts/settings.zh-CN.js'));
  const zhTw = strip(read('src/i18n/parts/settings.zh-TW.js'));
  ok(
    !/忘了操作码？就地重置/.test(zh),
    '★ zh-CN 入口文案不再含「就地」（重置已改弹窗，措辞跟行为走）'
  );
  ok(
    !/忘了操作碼？就地重置/.test(zhTw),
    '★ zh-TW 同步去「就地」（繁体逐字转换，不做台湾化意译）'
  );
  ok(
    /gateResetLink\s*:\s*'[^']*(重置操作码|重置)/.test(zh),
    '★ zh-CN 新文案仍指向「重置」动作（入口语义与弹窗标题一致）'
  );
}

/* ============ 8. 元断言：本测试已注册 ============ */
section('8. 元断言：本契约测试已注册进 npm test');
{
  const runner = read('scripts/run-tests.mjs');
  ok(
    /beta352-opcode-dialog\.test\.mjs/.test(runner),
    '★ 本测试已注册进 scripts/run-tests.mjs（npm test 会执行它）'
  );
}

done();
