/**
 * Beta.348 第十五节：账户页重构 / 操作码浮层就地重置 / 左下角用户菜单
 *
 * 用户规格（经 AskUserQuestion 钉死，结构选「三块：信息 / 操作码 / 安全」）：
 *   ① 账户页拆 3 张卡：账户与设备绑定 → 操作码 → 账户安全。
 *      「移交我的文档」按用户决定「取消这个」不实现（一账户一库后后端已无移交能力）。
 *      当前两张裸 .card 并列、没有 .card-stack 包裹 —— 这是它们视觉上糊成一张大卡的
 *      根因：.card-stack > .card + .card 才是全站卡片间距的唯一来源（base.css）。
 *   ② 「数据储存的操作码验证」整卡从 DataSection 移进 OpCodeSection（含 delSkipAuth
 *      开关与 security.deleteSkipAuth 读写），同一逻辑只允许存在一处。
 *   ③ 操作码输入浮层 OpCodeGate 有可点「重置操作码」入口，浮层内就地重置
 *      （密码 / 安全问答 + 新码双输入），成功即视为本次验证通过。
 *      payload 组装与三条必填校验收敛到 src/utils/opcodeIssue.js 单一来源。
 *   ④ 左下角用户按钮由「点击直接登出」改为「点击弹出用户菜单」，菜单含
 *      消息（带未读红点占位）/ 设置 / 关于 / 登出；侧栏原位置的设置、关于入口删除。
 *   ⑤ 12 语字典同步（shell / settings 两域），key 集合逐语一致。
 *
 * 【断言活性】模板 / JS 断言一律先剥注释，避免「注释里也写着同样的话」造成恒真；
 *  函数级断言用配对大括号提取函数体，不用全文裸 grep（防止被别处同名写法骗绿）。
 *
 * 运行：node electron/verify/beta348-account-usermenu.test.mjs
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();


const read = p => (existsSync(path.join(ROOT, p)) ? readFileSync(path.join(ROOT, p), 'utf8') : '');
const strip = s =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** 贪婪取最外层 <template>，剥注释（嵌套 <template v-if> 不会被截断） */
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取 <script setup> 内容，剥注释 */
const script = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取账户分区容器（attrs + body）：非贪婪到第一个 </div> */
function accountBlock(sp) {
  const m = /<div([^>]*v-if="sec === 'account'"[^>]*)>([\s\S]*?)<\/div>/.exec(sp);
  return m ? { attrs: m[1], body: m[2] } : { attrs: '', body: '' };
}

/* ★ Beta.352 ★ 重置 UI 唯一来源 = OpCodeResetDialog（设置页与验证弹窗共用），
   旧「浮层内就地面板」断言全部改指该弹窗的 script / 模板。
   定义在顶层（helpers 之后）：多个 section 块各自引用（块级作用域互不可见）。 */
const dlgRaw = read('src/components/OpCodeResetDialog.vue');
const dlgT = tpl(dlgRaw);
const dlgS = script(dlgRaw);
/** 取具名函数体（配对大括号），取不到返回空串 */
function jsFn(src, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start + 1, i);
  }
  return '';
}
/** 字典顶层 key 集合（两空格缩进、裸标识符键），用于 12 语一致性比对 */
const dictKeys = s =>
  [...s.matchAll(/^\s{2}([A-Za-z][A-Za-z0-9]*)\s*:/gm)].map(m => m[1]).sort().join('|');

const PARTS = path.join(ROOT, 'src/i18n/parts');
const langs = readdirSync(PARTS)
  .filter(f => /^shell\.[A-Za-z-]+\.js$/.test(f))
  .map(f => /^shell\.(.+)\.js$/.exec(f)[1])
  .sort();

/* ============ 1. 账户页拆 3 卡 + card-stack 容器 ============ */
section('1. 账户页 3 张卡与间距容器');
{
  const sp = tpl(read('src/pages/SettingsPage.vue'));
  const spScript = script(read('src/pages/SettingsPage.vue'));
  const ab = accountBlock(sp);

  ok(/card-stack/.test(ab.attrs), '★ 账户分区外层容器带 .card-stack（旧版两张裸 .card 零间距相贴，是「糊成一张大卡」的根因）');

  const iA = ab.body.indexOf('<AccountSection');
  const iO = ab.body.indexOf('<OpCodeSection');
  const iS = ab.body.indexOf('<AccountSecuritySection');
  ok(iA >= 0, '账户分区含 <AccountSection>（板块①账户与设备绑定）');
  ok(iO > iA && iA >= 0, '★ <OpCodeSection> 紧跟 <AccountSection> 之后（板块②在①正下方）');
  ok(iS > iO && iO >= 0, '★ <AccountSecuritySection> 排在 <OpCodeSection> 之后（板块③账户安全）');
  ok(
    /import\s+AccountSecuritySection\s+from\s+'\.\.\/components\/settings\/AccountSecuritySection\.vue'/.test(spScript),
    'SettingsPage 显式 import 新组件 AccountSecuritySection'
  );
  // 反向边界：其它分区的 .card-stack 不能被顺手删掉
  const stackCount = (sp.match(/class="card-stack"/g) || []).length;
  ok(stackCount >= 4, `★ 举一反三：display/security/cleanup/account 四处 .card-stack 都在（实测 ${stackCount} 处）`);
}

/* ============ 2. AccountSection 拆分内容归属 ============ */
section('2. 账户信息与账户安全拆分');
{
  const acct = read('src/components/settings/AccountSection.vue');
  const sec = read('src/components/settings/AccountSecuritySection.vue');
  const acctT = tpl(acct);
  const secT = tpl(sec);

  ok(sec.length > 0, '★ 新组件 src/components/settings/AccountSecuritySection.vue 存在');
  ok(/acctTitle/.test(acctT) && /acctColUser/.test(acctT), 'AccountSection 保留「账户与设备绑定」信息 + 本机用户表');
  ok(/macHistory/.test(acctT), 'AccountSection 保留历史设备（属绑定设备信息，不随改密拆走）');

  ok(!/changePwdTitle|qaTitle/.test(acctT), '★ AccountSection 不再含「修改密码 / 安全问答」标题（已拆出）');
  ok(!/RecoverForm|PasswordReqHint/.test(acct), '★ AccountSection 不再含找回密码 / 密码要求组件');
  ok(!/function\s+changePwd|function\s+saveSecQA/.test(script(acct)), '★ AccountSection 不再含改密 / 存问答的实现');

  ok(/acctSecurityTitle/.test(secT), '★ 新板块标题用 i18n key settings.acctSecurityTitle');
  ok(/changePwdTitle/.test(secT) && /qaTitle/.test(secT), '★ 账户安全板块含「修改密码 + 安全问答」两个原 h3');
  /* ★ CloseBook.403 事实更新 ★ 找回浮层已全局化到 App.vue 顶层（<Modal>+<RecoverForm>），
     AccountSecuritySection 只保留 openRecover() 发起入口；PasswordReqHint 在 PasswordDialog。 */
  ok(
    /openRecover/.test(sec) && /<RecoverForm/.test(read('src/App.vue')),
    '账户安全板块保留找回入口 openRecover（Beta.403 起浮层在 App.vue 顶层渲染）'
  );
  ok(/PasswordReqHint/.test(read('src/components/settings/PasswordDialog.vue')), '密码要求提示 PasswordReqHint 随改密码表单迁入 PasswordDialog（Beta.352 条目化）');
  ok(!/acctTitle|acctColUser|macHistory/.test(secT), '★ 反向边界：账户安全板块不重复账户信息 / 用户表 / 历史设备');
}

/* ============ 3. 删除验证整卡移位（单一来源） ============ */
section('3. 数据储存的操作码验证移进操作码板块');
{
  const data = read('src/components/settings/DataSection.vue');
  const op = read('src/components/settings/OpCodeSection.vue');
  const dataT = tpl(data);
  const opT = tpl(op);
  const dataS = script(data);
  const opS = script(op);

  ok(!/delVerifyTitle|delSkipAuth/.test(dataT), '★ DataSection 模板不再有「操作码验证」卡');
  ok(!/security\.deleteSkipAuth|saveDelSkip/.test(dataS), '★ DataSection 脚本不再读写删除验证开关（同一逻辑只留一处）');
  ok(/dataTitle|autoBackupTitle|packTitle/.test(dataT), '★ 反向边界：数据页其余 4 张卡（存储信息/自动备份/文档包/占用统计）保留');

  ok(/delVerifyTitle/.test(opT) && /delSkipAuth/.test(opT), '★ OpCodeSection 含「操作码验证」子板块 + 复选框');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 历史契约反转：saveDelSkip 函数改为可写 computed setter，
   * setSetting 读写与 store.settings 同步逻辑保留（移到 setter 内），行为不变。 */
  ok(/security\.deleteSkipAuth/.test(opS) && (/saveDelSkip/.test(opS) || /delSkipAuth\s*=\s*computed/.test(opS)), '★ OpCodeSection 承接 setSetting 读写与 store.settings 同步（Beta.498 可为 computed setter）');
  ok(/opSectionTitle/.test(opT), '★ 反向边界：操作码主板块仍在，不是把整卡换成删除验证');

  // 顺带修掉过时文案：验证的是操作码，不是密码
  const zh = read('src/i18n/parts/settings.zh-CN.js');
  const m = /delSkipOff:\s*'([^']*)'/.exec(zh);
  ok(!!m && /操作码/.test(m[1]) && !/验证密码/.test(m[1]), '★ delSkipOff 过时文案「验证密码」改为「验证操作码」');
}

/* ============ 4. 浮层内就地重置 + payload 单一来源（含纯函数行为断言） ============ */
section('4. 操作码浮层就地重置');
{
  const p = 'src/utils/opcodeIssue.js';
  let mod = null;
  if (existsSync(path.join(ROOT, p))) {
    try {
      mod = await import(path.join(ROOT, p));
    } catch {
      mod = null;
    }
  }
  ok(!!mod && typeof mod.buildIssuePayload === 'function', '★ src/utils/opcodeIssue.js 可纯 Node import 且导出 buildIssuePayload');

  if (mod && typeof mod.buildIssuePayload === 'function') {
    const f = mod.buildIssuePayload;
    const first = f({ has: false, code: ' ABCD ' });
    ok(first.payload && first.payload.code === 'ABCD' && !('by' in first.payload), '首次设置（无码）：payload 只有去空白的 code，不带 by');

    const missCur = f({ has: true, code: 'X', by: 'current', oldCode: '' });
    ok(missCur.error === 'settings.opFillRequired' && !missCur.payload, '已有码 + 当前码为空 → 返回未填专用文案，不组装 payload');
    const missPwd = f({ has: true, code: 'X', by: 'password', password: '' });
    ok(missPwd.error === 'settings.opFillRequired', '已有码 + 密码为空 → 返回未填专用文案（不是「密码不正确」）');
    const missAns = f({ has: true, code: 'X', by: 'answers', answers: ['a', '', 'c'] });
    ok(missAns.error === 'settings.opFillRequired', '已有码 + 安全问答有空答案 → 返回未填专用文案');

    const byPwd = f({ has: true, code: 'X', by: 'password', password: 'pw' });
    ok(byPwd.payload && byPwd.payload.by === 'password' && byPwd.payload.password === 'pw', '密码分支：payload 带 by/password，不夹带 oldCode/answers');
    const byAns = f({ has: true, code: 'X', by: 'answers', answers: ['a', 'b', 'c'] });
    ok(byAns.payload && Array.isArray(byAns.payload.answers) && byAns.payload.answers.length === 3, '问答分支：payload 带 answers 数组');
    const byCur = f({ has: true, code: 'X', by: 'current', oldCode: 'OLD' });
    ok(byCur.payload && byCur.payload.oldCode === 'OLD' && !('password' in byCur.payload), '当前码分支：payload 带 oldCode');
  }

  const gate = read('src/components/OpCodeGate.vue');
  const gateT = tpl(gate);
  const gateS = script(gate);
  const opS = script(read('src/components/settings/OpCodeSection.vue'));
  const guard = read('src/composables/useGuard.js');

  /* ★ Beta.352 事实更新 ★ doIssue 随内嵌面板迁入 OpCodeResetDialog（单一来源） */
  ok(!/buildIssuePayload/.test(opS), '★ OpCodeSection 不再自己组 payload（Beta.352 迁出）');
  ok(/buildIssuePayload/.test(dlgS), '★ OpCodeResetDialog 组 payload 走 buildIssuePayload（三处入口单一来源）');
  ok(/buildIssuePayload/.test(gateS), '★ OpCodeGate 首次设置提交也走 buildIssuePayload（两处收敛到单一来源）');

  ok(/gateResetLink/.test(gateT), '★ 浮层含可点「重置操作码」入口（不再是纯文字提示）');
  // 取文案之前最近的交互开标签，要求它带 @click 且闭合标签包住该文案。
  // 不用「前后 N 字符」魔法窗口：模板属性多行展开时 <button 会落在窗口外造成假红
  // （实测 <button 距 gateResetLink 236 字符，200 窗口刚好漏掉），但断言意图是
  // 「入口是可点控件」，与属性排布无关。变异验证：开标签改成 <p> 或去掉 @click 必须报红。
  const linkIdx = gateT.indexOf('gateResetLink');
  const before = linkIdx >= 0 ? gateT.slice(0, linkIdx) : '';
  const bPos = before.lastIndexOf('<button');
  const aPos = before.lastIndexOf('<a ');
  const tagPos = Math.max(bPos, aPos);
  const tagEnd = tagPos >= 0 ? gateT.indexOf('>', tagPos) : -1;
  const openTag = tagEnd > tagPos && tagEnd < linkIdx ? gateT.slice(tagPos, tagEnd + 1) : '';
  const afterLink = linkIdx >= 0 ? gateT.slice(linkIdx, linkIdx + 300) : '';
  const isClickable =
    /<(?:button|a)\b[^>]*@click[^>]*>/.test(openTag) &&
    (openTag.startsWith('<button') ? /<\/button>/.test(afterLink) : /<\/a>/.test(afterLink));
  ok(isClickable, '★ 重置入口是真正的可点控件（<a>/<button> + @click），不是 <p> 里的静态文案');
  /* ★ CloseBook.403 事实更新 ★ OpCodeResetDialog 已全局化到 App.vue 顶层，
     OpCodeGate 通过 openReset → openOpcodeReset 发起（context:'gate'）。 */
  ok(
    /openReset/.test(gateT) && /<OpCodeResetDialog/.test(read('src/App.vue')),
    '★ 验证弹窗经 openReset 打开全局 OpCodeResetDialog（Beta.403：App.vue 顶层渲染）'
  );
  ok(/opByPassword/.test(dlgS) && /opByAnswers/.test(dlgS), '统一弹窗提供「登录密码 / 安全问答」两种身份证明');
  ok(/gateSetMismatch/.test(gateS) && /gateSetMismatch/.test(dlgS), '重置双输入不一致时复用既有 gateSetMismatch 文案');

  const doReset = jsFn(dlgS, 'submit');
  ok(doReset.length > 0, '★ OpCodeResetDialog 有具名提交函数 submit');
  ok(/buildIssuePayload/.test(doReset), '★ submit 函数体内真调 buildIssuePayload（不是全文别处蹭到）');
  ok(/A\.opcodeIssue\(/.test(doReset), '★ submit 函数体内真调 A.opcodeIssue');
  ok(!/emit\('done'\)/.test(doReset) && /issued\.value\s*=/.test(doReset), '★ 重置成功先切到明文码展示面板，不立即退场（评审 Major 1：丢弃明文码会让下次删除卡死）');
  ok(/canResetByPwd/.test(guard) && /canResetByAnswers/.test(guard), '★ useGuard 暴露可重置途径，供浮层决定身份方式可用性');

  // 反向边界：首次设置 / 正常校验流程不能被重置面板挤掉
  ok(/mode === 'set'/.test(gateT), '★ 反向边界：无码「就地设置」流程仍在');
  ok(/function\s+verify\s*\(/.test(gateS) && /function\s+doSet\s*\(/.test(gateS), '★ 反向边界：verify / doSet 两个原流程都保留');
}

/* ============ 5. 左下角用户菜单浮层 + 侧栏改造 ============ */
section('5. 用户菜单浮层与侧栏入口');
{
  const menu = read('src/components/UserMenu.vue');
  const menuT = tpl(menu);
  const menuS = script(menu);
  const sb = read('src/components/Sidebar.vue');
  const sbT = tpl(sb);
  const sbS = script(sb);

  ok(menu.length > 0, '★ 新组件 src/components/UserMenu.vue 存在');
  ok(/<Teleport\s+to="body">/.test(menuT), '★ 用户菜单 Teleport 到 body（脱离侧栏 overflow，浮层不被裁）');
  ok(/<Transition\s+name="ctx">/.test(menuT), '★ 复用既有 ctx 弹出/收回动画（不另起一套动效）');
  ok(/ctx-menu/.test(menuT) && /ctx-item/.test(menuT), '★ 复用 .ctx-menu/.ctx-item 全局样式（风格统一，不各写一套）');
  ok(/role="menu"/.test(menuT) && /role="menuitem"/.test(menuT), '★ 语义化：role=menu / menuitem');
  ok(/aria-label/.test(menuT), '★ 菜单带 aria-label（读屏可辨）');

  for (const k of ['message', 'settings', 'about', 'logout']) {
    // 只认 script 里的 key: 'k'，不用「全文出现 'k'」的宽松分支 —— 后者近乎恒真
    ok(new RegExp(`key:\\s*'${k}'`).test(menuS), `用户菜单含「${k}」项`);
  }
  // 同样只认剥注释后的 template：menu 全文（含注释）会把这条断言骗绿
  ok(/um-dot|unread/.test(menuT), '★ 「消息」带未读红点占位（纯 CSS 状态点，不手搓图标）');
  ok(/computeFixedPosition/.test(menuS), '★ 定位复用 computeFixedPosition（与右键菜单同源）');
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 三条关闭/键盘断言改查公共实现 usePopupMenu，组件侧只查「是否接上」，避免三份菜单各写一遍同类逻辑
  const popupMenuSrc = read('src/composables/usePopupMenu.js');
  ok(/usePopupMenu\(\{/.test(menuS), '★ 用户菜单接公共菜单行为（usePopupMenu，与右键菜单 / 更多浮层同一份）');
  ok(
    /onDocMouseDown/.test(popupMenuSrc) && /addEventListener\('mousedown'/.test(popupMenuSrc),
    '★ 点面板外关闭：capture 阶段 mousedown 监听（公共实现）'
  );
  ok(/Escape/.test(popupMenuSrc) && /keydown/.test(popupMenuSrc), '★ 键盘可达：keydown 含 Escape 关闭（公共实现）');
  ok(/wheel/.test(popupMenuSrc) && /resize/.test(popupMenuSrc), '★ 滚轮 / resize 关闭（公共实现）');

  ok(!/navSettings|navAbout/.test(sbT), '★ 侧栏原位置「设置 / 关于」nav-item 已去除');
  /* ★ Beta.380 位置变更（如实记录，不是被删）：
     «回收站» 从侧栏独立 nav-item 搬进「更多」浮层（用户原话「把回收站移进去」）。
     本条原本想守的是「回收站入口不许消失」，故改成跨文件守这个**不变量**：
     侧栏挂 NavMoreMenu，回收站在该浮层里。若哪天两边都没有了，本条立刻报红。 */
  ok(
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 浮层项集改从 navMeta 派生，故「回收站还在」的判据落到权威源（trash 在元数据里登记）+ 侧栏仍挂浮层 */
    /NavMoreMenu/.test(sbT) && /trash:\s*\{[^}]*'shell\.navTrash'/.test(read('src/store/modules/navMeta.js')),
    '★ 反向边界：回收站入口保留（Beta.380 起从侧栏 nav-item 移入「更多」浮层）'
  );
  ok(/<UserMenu/.test(sbT), '★ Sidebar 挂载 <UserMenu>');
  ok(!/function\s+switchUser\s*\(/.test(sbS), '★ .sb-user 不再「点击即登出」（原 switchUser 直接 logout 已移除）');
  ok(/toggleUserMenu|openUserMenu/.test(sbS), '★ .sb-user 改为 toggle 用户菜单');
  ok(/logout/.test(sbS) && /goto/.test(sbS), '★ 反向边界：logout / goto 仍由菜单动作分发复用，没有绕过既有 store 入口');
  ok(/role="button"|<button[^>]*class="sb-user"|tabindex="0"/.test(sbT), '★ 无障碍：用户按钮键盘可达（button 或 role=button + tabindex）');
  ok(/userMenuMessageEmpty/.test(sbS), '★ 消息占位点击走 toast 提示（不是静默无反应）');

  // 反向边界：页面标题映射与其它入口不能跟着删
  const nav = read('src/store/modules/nav.js');
  ok(/settings:\s*'shell\.navSettings'/.test(nav) && /about:\s*'shell\.navAbout'/.test(nav), '★ 举一反三：nav.js 的页面标题映射保留（删侧栏入口 ≠ 删页面名）');
  const sp = tpl(read('src/pages/SettingsPage.vue'));
  ok(/t\('shell\.navSettings'\)/.test(sp), '★ 举一反三：设置页 h1 仍用 shell.navSettings');
}

/* ============ 6. 12 语字典同步 ============ */
section('6. 12 语 i18n 同步');
{
  ok(langs.length === 12, `语言数实测 12（当前 ${langs.length}）`);
  const shellNew = ['userMenuMessage', 'userMenuMessageEmpty', 'userMenuLogout', 'userMenuLabel'];
  const settingsNew = [
    'acctSecurityTitle',
    'gateResetLink',
    'gateResetHint',
    'gateResetSubmit',
    'gateResetDone',
    'gateResetNoWay'
  ];

  let shellOk = 0;
  let settingsOk = 0;
  const shellSets = [];
  const settingsSets = [];
  for (const l of langs) {
    const sh = read(`src/i18n/parts/shell.${l}.js`);
    const st = read(`src/i18n/parts/settings.${l}.js`);
    if (shellNew.every(k => new RegExp(`\\b${k}\\s*:`).test(sh))) shellOk++;
    if (settingsNew.every(k => new RegExp(`\\b${k}\\s*:`).test(st))) settingsOk++;
    shellSets.push(dictKeys(sh));
    settingsSets.push(dictKeys(st));
  }
  ok(shellOk === langs.length, `★ shell 域 ${shellNew.length} 个新 key 在 ${shellOk}/${langs.length} 语齐全`);
  ok(settingsOk === langs.length, `★ settings 域 ${settingsNew.length} 个新 key 在 ${settingsOk}/${langs.length} 语齐全`);
  ok(new Set(shellSets).size === 1, '★ shell 域 12 语 key 集合完全一致');
  ok(new Set(settingsSets).size === 1, '★ settings 域 12 语 key 集合完全一致');

  const zh = read('src/i18n/parts/shell.zh-CN.js');
  const sw = /switchUser:\s*'([^']*)'/.exec(zh);
  ok(!!sw && /菜单/.test(sw[1]), '★ switchUser 悬停文案随交互改为「打开用户菜单」（不再写「点击切换用户」）');
}

/* ============ 7. 反向边界：不该被顺手改掉的既有能力 ============ */
section('7. 举一反三 / 反向边界');
{
  const ctx = read('src/components/ContextMenu.vue');
  ok(!/userMenu|UserMenu/.test(ctx), '★ 用户菜单是独立组件，没有把职责塞进 ContextMenu');
  // Beta.349 已把用户菜单从「纯文字」升级为「库图标 + 文字」，并扩了图标清单；
  // 旧断言锁的是已被否决的实现，改为锁新规格（仍守「图标只用库、不手搓」）。
  const iconSrc = read('src/components/icon-antd.js');
  ok(
    /['"]?message['"]?\s*:/.test(iconSrc) && /['"]?logout['"]?\s*:/.test(iconSrc),
    '★ Beta.349：图标库已扩出 message / logout（菜单改为库图标+文字，仍不手搓）'
  );
  const app = read('src/App.vue');
  ok(/<OpCodeGate\s*\/>/.test(app), '★ 全站单例 OpCodeGate 仍挂在 App.vue（浮层重置不新增全局弹窗）');
  const guard = read('src/composables/useGuard.js');
  ok(/requireOpCode/.test(guard) && /requirePassword\s*=\s*requireOpCode/.test(guard), '★ 破坏性操作验密入口与兼容别名保留');
}

/* ============ 8. 验收清单第十五节 ============ */
section('8. 交付记录');
{
  const acc = read('验收清单-Beta.348.md');
  // 只认真正的二级节标题：全文匹配「第十五节」会被本节正文里的自述骗绿
  ok(/^##\s*十五、/m.test(acc), '★ 验收清单-Beta.348.md 已追加第十五节（改动点 / 可怎么验 / 已知限制）');
}

/* ============ 9. 独立只读评审补强：重置链路真实可用 ============
 * 评审 Major 1：后端丢 want、浮层丢明文码 → 用户填的新码被静默换成随机码，
 * 浮层还直接放行，下次删除必卡死。Major 2：状态异步窗口内可点入口。 */
section('9. 评审补强：新码与明文码');
{
  const ipc = read('electron/ipc/opcode.js');
  const accounts = read('electron/db/accounts.js');
  const gate = read('src/components/OpCodeGate.vue');
  const gateT = tpl(gate);
  const gateS = script(gate);
  const opS = script(read('src/components/settings/OpCodeSection.vue'));
  const sbT = tpl(read('src/components/Sidebar.vue'));
  const menuT = tpl(read('src/components/UserMenu.vue'));

  // ① 后端：两条凭据分支必须把用户填的 want 一路传到 writeCode
  const pwdLine = ipc.split('\n').filter(l => l.includes('resetOpCodeByPassword(')).join('\n');
  const ansLine = ipc.split('\n').filter(l => l.includes('resetOpCodeByAnswers(')).join('\n');
  ok(/want/.test(pwdLine), '★ opcode:issue 的 password 分支透传 want（否则静默生成随机码）');
  ok(/want/.test(ansLine), '★ opcode:issue 的 answers 分支透传 want');
  ok(/function\s+resetOpCodeByPassword\s*\([^)]*want\)/.test(accounts), '★ db.resetOpCodeByPassword 接收 want');
  ok(/function\s+resetOpCodeByAnswers\s*\([^)]*want\)/.test(accounts), '★ db.resetOpCodeByAnswers 接收 want');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · want 透传的写码动作收敛到 resetCodeByIdentity
   * 单一来源（人工码与 AI 码共用），原断言绑定「writeCode 写在各 resetXxx 函数体内」已失效；
   * 改验单一来源函数体把 want 交给 writeCode，且两个入口都调用它，语义不变。 */
  ok(/writeCode\(id, col, hintCol, want \|\| ''\)/.test(jsFn(accounts, 'resetCodeByIdentity')), '★ 单一来源把 want 交给 writeCode');
  ok(/resetCodeByIdentity/.test(jsFn(accounts, 'resetOpCodeByPassword')) && /resetCodeByIdentity/.test(jsFn(accounts, 'resetOpCodeByAnswers')), '★ 两条重置入口都走单一来源');

  // ② 统一弹窗：重置成功后必须展示一次明文码再放行
  const dr = jsFn(dlgS, 'submit');
  ok(/issued|plain/.test(dr) && /\.code/.test(dr), '★ submit 消费 A.opcodeIssue 返回的明文码');
  ok(!/emit\('done'\)/.test(dr), '★ submit 不立即退场');
  ok(/issued\.value\s*=/.test(dlgS), '★ 弹窗有「展示明文码」面板态（issued ref）');
  ok(/opShowOnceTitle/.test(dlgT) && /opSaved/.test(dlgT), '★ 展示面板复用既有 opShowOnceTitle / opSaved（12 语已有，不新增 key）');
  ok(/function\s+finishIssued\s*\(/.test(dlgS), '★ 有「我已抄下」收尾函数');
  const fin = jsFn(dlgS, 'finishIssued');
  ok(/emit\('done'\)/.test(fin), '★ 收尾才 emit done 交回父级（gate 场景凭此兑现验证通过并退场）');

  // ③ doSet 也走单一来源（评审 Minor 3：原断言只查全文出现，会被别处蹭绿）
  ok(/buildIssuePayload/.test(jsFn(gateS, 'doSet')), '★ doSet 函数体内真调 buildIssuePayload');

  // ④ 时序：入口在状态查回前不可点；watch 跟随 canResetBy* 修正 resetBy
  // 只认「入口按钮自己的 v-if」：全文出现 hasResetWay 会被重置面板的
  // <template v-if="hasResetWay"> 骗绿，必须定位到 gateResetLink 所在的开标签。
  const li = gateT.indexOf('gateResetLink');
  const bp = li >= 0 ? gateT.slice(0, li).lastIndexOf('<button') : -1;
  const be = bp >= 0 ? gateT.indexOf('>', bp) : -1;
  const linkTag = be > bp ? gateT.slice(bp, be + 1) : '';
  ok(/v-if[^>]*hasResetWay/.test(linkTag), '★ 重置入口按钮的 v-if 带 hasResetWay（loadStatus 异步窗口不可点）');
  /* ★ Beta.352 事实更新 ★ 状态异步回填后的身份纠正 watch 随面板迁入统一弹窗 */
  const watchDep = /watch\(\s*\(\)\s*=>\s*\[([^\]]*)\]/.exec(dlgS);
  ok(!!watchDep && /canResetByPwd/.test(watchDep[1]) && /canResetByAnswers/.test(watchDep[1]), '★ 统一弹窗 watch 依赖数组含 canResetByPwd / canResetByAnswers（状态回来后纠正不可用身份）');

  // ⑤ 未填提示不再复用「…不正确」（评审 Minor 4）
  const issueSrc = strip(read('src/utils/opcodeIssue.js'));
  ok(/opFillRequired/.test(issueSrc) && !/opResetByPwdFailed|opResetByAnswersFailed|opCodeWrong/.test(issueSrc), '★ buildIssuePayload 三条必填统一返回未填专用文案');
  const fillOk = langs.filter(l => /\bopFillRequired\s*:/.test(read(`src/i18n/parts/settings.${l}.js`))).length;
  ok(fillOk === langs.length, `★ opFillRequired 在 ${fillOk}/${langs.length} 语齐全`);

  // ⑥ hasWay 口径（评审 Minor 5）
  const hasWayLine = opS.split('\n').find(l => l.includes('const hasWay')) || '';
  ok(!/\|\|\s*st\.has/.test(hasWayLine), '★ OpCodeSection.hasWay 不再含 || st.has（否则 opNoWayToReset 永不显示）');

  // ⑦ 键盘与无障碍（评审 Minor 6）
  ok(/@keydown\.enter\.prevent\.stop|@keydown\.enter\.stop\.prevent/.test(sbT), '★ 侧栏用户按钮 Enter 带 .stop，避免与菜单 onDocKey 双触发');
  ok(/aria-activedescendant/.test(menuT), '★ 用户菜单带 aria-activedescendant（键盘高亮可读）');
}

done();
