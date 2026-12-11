import { store } from './state';
import { A } from '../../api';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · boot 引入 applyColorBlind（色盲模式设备级值首帧落地，与 applyGlassMode 同处） */
import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS, STANDARD } from './theme';
import { applyLang, LANG_KEYS } from '../../i18n';
import { t } from '../../i18n';
import { loadPostLists, clearPostLists } from './postList';

/** 登录前（error / account-gate）用哪套皮肤：设备级「最后一次」→ 账户镜像 → 默认。
 *
 * ★ Beta.348 第十六节 ★ 皮肤本身是用户个人数据（各账户业务库 settings），
 *   但「程序记住最后一次使用的皮肤」是设备级事实。此刻业务库还没打开，
 *   没有「当前账户」，故优先读 app:boot 带回的 lastTheme；没有则退回上一个
 *   账户的 ui_theme 镜像（老数据/首次换肤前的兜底），再退回 light。
 *   两个分支共用本函数，避免「错误屏与登录门各判一遍、日后漂移」。
 *   ★ 登录后（app 分支）刻意不调它 —— 那里以本人 settings.theme 为准。 */
function resolveGateTheme(d) {
  return THEME_KEYS.includes(d.lastTheme)
    ? d.lastTheme
    : THEME_KEYS.includes(d.theme) ? d.theme : 'light';
}

/** 登录前（error / account-gate）用哪套语言：设备级「最后一次」→ 账户镜像 → 默认。
 *
 * ★ Beta.348 第十七节 ★ 与 resolveGateTheme 完全同形，理由也一样：
 *   业务库没开时读不到 settings['display.lang']，门页只能靠设备级 lastLang
 *   （门页语言下拉写入的，见 ipc/settings.js 的 lang:gateSet）或上一个账户的
 *   ui_lang 镜像。顺序必须「设备级优先」—— 用户刚在门页选的语言不能被
 *   上一个账户的镜像盖回去，否则又是「选了没反应」。
 *   ★ 登录后（app 分支）刻意不调它 —— 那里以本人 settings 为准。 */
function resolveGateLang(d) {
  return LANG_KEYS.includes(d.lastLang)
    ? d.lastLang
    : LANG_KEYS.includes(d.lang) ? d.lang : 'zh-CN';
}

/** 拉取分区列表写入 store（启动、登录、增删分区后均会调用） */
export async function refreshRegions() {
  try {
    store.regions = await A.regions();
  } catch (e) {
    store.regions = [];
  }
}

/**
 * 应用启动：按主进程返回的 mode 决定停在哪一屏。
 *
 * ★ Beta.335（账户完全隔离）重写：`mode` 四态取代 `locked` ★
 *   旧模型是「一个库 + 库可能加密 → 先解锁再选用户」，两步。
 *   新模型是「索引库常开 + 一账户一个库」，登录 = 选账户 + 输密码 + 打开它的库，
 *   一步完成。所以界面只剩三种停留态：
 *     error        索引库打不开（选目录 / 从备份恢复 / 退出）
 *     account-gate 登录门（账户列表来自索引库，此时业务库还没开）
 *     app          已登录，业务数据全部可用
 *
 * 【必须按 mode 分支且**先返回再读字段】**
 *   account-gate 载荷里没有 settings / regions / stats —— 那些要业务库才读得到。
 *   任何在这些字段上的无保护读取都会抛 TypeError，而 App.vue 的 .catch() 会把它
 *   吞成「界面状态错误」（Beta.329 的「加密库重启→显示注册页」就是这么来的）。
 *   故本函数结构固定为：先落地全局字段 → 按 mode 立刻 return → 再走 app 分支。
 */
export async function bootApp() {
  const d = await A.boot();
  store.mac = d.mac;
  store.versions = d.versions || {};
  store.writable = d.writable !== false;
  store.integrity = d.integrity || null;
  store.booted = true;

  /* —— 1) 索引库故障：停在这一屏，不碰任何业务字段 —— */
  if (d.mode === 'error') {
    store.mode = 'error';
    store.locked = true;
    store.dbError = true;
    store.dbErrorMessage = d.message || t('common.dbOpenFailed');
    store.gateError = '';
    store.user = null;
    // 「数据库不可用」屏本身也要能看，不能是裸 HTML：主题取设备级最后一次皮肤。
    store.theme = resolveGateTheme(d);
    applyTheme();
    /* Beta.340：毛玻璃是**设备级**偏好（索引库 meta），boot 三种模式都会带上，
     * 所以登录门/启动屏/错误屏也能直接按用户的选择渲染。 */
    store.glassMode = d.glassMode === 'on';
    applyGlassMode();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · error 态读设备级色盲模式并落地 */
    store.colorBlind = d.colorBlind === 'on';
    applyColorBlind();
    applyLang(resolveGateLang(d));
    return;
  }

  /* —— 2) 登录门：索引库已开，业务库未开 —— */
  if (d.mode === 'account-gate') {
    store.mode = 'account-gate';
    store.locked = true;
    store.dbError = false;
    store.dbErrorMessage = '';
    store.gateError = d.gateError || '';
    store.user = null;
    store.settings = {};
    store.regions = [];
    store.accounts = Array.isArray(d.accounts) ? d.accounts : [];
    store.users = store.accounts;
    store.lastUser = (d.lastAccountId && store.accounts.find(x => x.id === d.lastAccountId)) || null;
    /* 登录门主题取设备级「最后一次使用的皮肤」（app:boot 的 lastTheme）；
     * 没有时回落 lastAccount.ui_theme 镜像，再回落默认 light。见 resolveGateTheme。 */
    store.theme = resolveGateTheme(d);
    store.themeCustom = THEME_KEYS.includes(d.themeCustom)
      ? d.themeCustom
      : STANDARD.includes(store.theme)
        ? 'cs16'
        : store.theme || 'cs16';
    applyTheme();
    /* 登录门同样读设备级 glassMode：用户开了毛玻璃，登录门就该是毛玻璃。 */
    store.glassMode = d.glassMode === 'on';
    applyGlassMode();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 登录门读设备级色盲模式并落地（开关开了色盲辅助，登录门也跟着） */
    store.colorBlind = d.colorBlind === 'on';
    applyColorBlind();
    /* 登录门语言：设备级「最后一次」→ 上一个账户镜像 → 默认。见 resolveGateLang。 */
    applyLang(resolveGateLang(d));
    return;
  }

  /* —— 3) 已登录：业务库已开，加载完整数据 —— */
  store.mode = 'app';
  store.locked = false;
  store.dbError = false;
  store.dbErrorMessage = '';
  store.gateError = '';
  store.settings = d.settings || {};
  // ★ Beta.386：浏览记录 / 收藏夹存在 settings 里，必须紧跟 settings 落地就载入 ——
  //   晚于首帧渲染会让浮层先显示「还没有记录」再忽然填满。
  loadPostLists();
  const st = store.settings;
  // 界面语言必须先落地：下面 writableReason 的兜底文案要走 t()，
  // 若晚于此，英文用户看到的只读原因会是中文字面量。
  applyLang(LANG_KEYS.includes(st['display.lang']) ? st['display.lang'] : 'zh-CN');
  // 只读原因的文案分流：完整性不通过导致的只读，与目录物理不可写，处置方式完全不同，
  // 不能共用一句「数据目录不可写」——那会让用户去改权限，而真正要处理的是数据可信度。
  const dbTamperedNow = !!(d.integrity && d.integrity.db && d.integrity.db.compromised);
  store.writableReason = dbTamperedNow ? t('common.readonlyTampered') : t('common.readonlyNotWritable');
  store.theme = THEME_KEYS.includes(st.theme) ? st.theme : 'light';
  // 恢复「自定义」主题记忆：仅采用有效主题 key；否则若上次停在某个非标准主题则直接用该主题，否则回退 cs16
  store.themeCustom = THEME_KEYS.includes(st.themeCustom)
    ? st.themeCustom
    : (STANDARD.includes(store.theme) ? 'cs16' : store.theme) || 'cs16';
  applyTheme();
  /* 毛玻璃模式：设备级 index meta 存 'on'/'off'；历史值缺失/异常一律视为关闭。 */
  store.glassMode = d.glassMode === 'on';
  applyGlassMode();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · app 态读设备级色盲模式并落地 */
  store.colorBlind = d.colorBlind === 'on';
  applyColorBlind();
  store.user = d.user || null;
  store.accounts = d.user ? [d.user] : [];
  store.users = store.accounts;
  store.lastUser = d.user || null;
  await refreshRegions();
  // 启动时校验审计链完整性
  try {
    store.auditChain = await A.auditVerify();
  } catch (e) {
    store.auditChain = null;
  }
}

/**
 * 登出：回到登录门。
 * ★ 顺序不能反 ★ 必须等主进程把业务库真正关掉（closeAccount）之后再切前端状态 ——
 *   先切前端会有一小段「界面已回登录门、主进程还开着上一个人的库」的窗口，
 *   期间任何残留 IPC（定时刷新、托盘转发）都能读到上一个人的数据。
 */
export async function logoutToGate() {
  await A.logout();
  store.user = null;
  store.settings = {};
  clearPostLists();
  store.regions = [];
  store.page = 'home';
  store.params = {};
  store.searchCache = null;
  store.dirty = false;
  store.booted = false;
  await bootApp();
}
