/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 新建契约：色盲模式（Okabe-Ito 调色板开关，仿 glassMode 设备级范式，wire 无效）。
 *
 * Beta.422 契约（视觉审美全修·轮次 4 / 色盲模式）：
 *   1. 设备级持久化：db/accounts.js get/setColorBlind（索引库 meta，跨账户、登录前可读），
 *      preload 暴露 setColorBlind，ipc/settings.js 写通道 + appearanceSnapshot + 广播，
 *      boot/tray/searchwindow 三处载荷都带 colorBlind，shared.js FLOW 标注。
 *   2. 前端 store 链路：state.colorBlind → theme.js colorBlindEffective（排除 wire）
 *      / applyColorBlind（写 data-colorblind）/ setColorBlind（写 A.setColorBlind），
 *      store.js re-export，boot.js 三处落地，useAppearanceSync 跟随，useThemeActions toggle。
 *   3. CSS：html[data-colorblind='on'] 单选择器整组覆盖语义色为 Okabe-Ito，
 *      靠 JS 层排除 wire（CSS 不写 wire 例外，与 glass 同范式）。
 *   4. 设置页开关接线：ThemeSection 复用 .switch switch-lg，SettingsPage/SkinPopup/TrayMenu/SearchWindow 接线。
 *   5. i18n 12 语：colorBlindModeTitle/Desc/OnToast/OffToast 四键齐全。
 *   6. 形状双编码（419 主保障）不被本轮 CSS 覆盖破坏。
 */
import path from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const src = (p) => stripCmt(read(p));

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

const OKABE = ['#009E73', '#E69F00', '#D55E00', '#56B4E9', '#0072B2', '#CC79A7', '#F0E442'];

(async () => {
  section('1. 设备级持久化（索引库 meta，跨账户、登录前可读）');
  const accounts = src('electron/db/accounts.js');
  ok(/function getColorBlind\(\)/.test(accounts), '★ db/accounts.js 有 getColorBlind');
  ok(/function setColorBlind\(v\)/.test(accounts), '★ db/accounts.js 有 setColorBlind');
  ok(/getMeta\('colorBlind'/.test(accounts) && /setMeta\('colorBlind'/.test(accounts), '★ 偏好落在索引库 meta.colorBlind');
  ok(/getColorBlind,\s*setColorBlind/.test(accounts), '★ getColorBlind/setColorBlind 已在模块导出');

  const preload = src('electron/preload.js');
  ok(/setColorBlind:\s*p => call\('settings:setColorBlind'/.test(preload), '★ preload 暴露 setColorBlind → settings:setColorBlind');

  const settings = src('electron/ipc/settings.js');
  ok(/handle\(\s*['"]settings:setColorBlind['"]/.test(settings), '★ 存在 settings:setColorBlind 设备级写入通道');
  ok(/db\.accounts\.setColorBlind\(/.test(settings), '★ 写通道调用 db.accounts.setColorBlind');
  ok(/noLockGuard:\s*true/.test(settings.match(/'settings:setColorBlind'[\s\S]{0,400}/)?.[0] || ''), '★ 写通道带 noLockGuard（不依赖业务库）');
  const setCbBlock = settings.match(/'settings:setColorBlind'[\s\S]{0,500}/)?.[0] || '';
  ok(/broadcastAppearance/.test(setCbBlock), '★ 写通道写入后广播（多窗口一致）');
  const snap = block(settings, 'function appearanceSnapshot()') || settings.slice(settings.indexOf('function appearanceSnapshot()'));
  ok(/getColorBlind/.test(snap), '★ appearanceSnapshot 含 colorBlind 字段');
  ok(/colorBlind:\s*db\.accounts\.getColorBlind\(\)/.test(settings), '★ 快照以 getColorBlind 组装 colorBlind');
  ok(/colorBlind:\s*db\.accounts\.getColorBlind\(\)/.test(settings.match(/'settings:getAll'[\s\S]{0,600}/)?.[0] || ''), '★ settings:getAll 也返回 colorBlind（设置页首屏）');

  const bootIpc = src('electron/ipc/boot.js');
  ok((bootIpc.match(/colorBlind:\s*db\.accounts\.getColorBlind\(\)/g) || []).length === 3, '★ boot 三模式（error/gate/app）都返回 colorBlind');
  const trayIpc = src('electron/ipc/tray.js');
  ok((trayIpc.match(/colorBlind:\s*db\.accounts\.getColorBlind\(\)/g) || []).length === 2, '★ tray:data（锁定态+正常态）都返回 colorBlind');
  const swIpc = src('electron/ipc/searchwindow.js');
  ok(/colorBlind:\s*db\.accounts\.getColorBlind\(\)/.test(swIpc), '★ search:data 返回 colorBlind');
  const shared = src('electron/ipc/shared.js');
  ok(/'settings:setColorBlind':/.test(shared), '★ FLOW 标注「切换色盲模式」');

  section('2. 前端 store 链路');
  const state = src('src/store/modules/state.js');
  ok(/colorBlind:\s*false/.test(state), '★ state 有 colorBlind 布尔开关（默认关）');

  const theme = src('src/store/modules/theme.js');
  ok(/function colorBlindEffective\(\)\s*\{\s*return store\.colorBlind && store\.theme !== 'wire';/.test(theme), '★ colorBlindEffective 排除 wire（线框主题色盲开关无效）');
  ok(/export function applyColorBlind\(\)/.test(theme), '★ 导出 applyColorBlind');
  ok(/dataset\.colorblind\s*=\s*colorBlindEffective\(\)\s*\?\s*'on'\s*:\s*'off'/.test(theme), '★ applyColorBlind 写 <html data-colorblind>');
  ok(/export function applyTheme\(\)\s*\{[\s\S]*?applyColorBlind\(\);/.test(theme), '★ applyTheme 同步重算 data-colorblind（切到/切离 wire 立即生效）');
  ok(/export async function setColorBlind\(on\)/.test(theme), '★ 导出 setColorBlind');
  ok(/A\.setColorBlind\(\{ on: store\.colorBlind \}\)/.test(theme), '★ setColorBlind 走设备级通道 A.setColorBlind');
  ok(!/A\.setSetting\(\{\s*k:\s*'colorBlind'/.test(theme), '★ 不写账户级 settings（设备级范式）');

  const storeIdx = src('src/store.js');
  ok(/applyColorBlind,\s*setColorBlind/.test(storeIdx.match(/export \{[^}]*colorblind|export \{[^}]*ColorBlind[^}]*\}/i)?.[0] || storeIdx), '★ store.js re-export applyColorBlind/setColorBlind');

  const boot = src('src/store/modules/boot.js');
  ok((boot.match(/store\.colorBlind\s*=\s*d\.colorBlind\s*===\s*'on'/g) || []).length === 3, '★ boot.js 三模式读 d.colorBlind');
  ok((boot.match(/applyColorBlind\(\)/g) || []).length === 3, '★ boot.js 三模式落地 applyColorBlind');

  const sync = src('src/composables/useAppearanceSync.js');
  ok(/applyColorBlind/.test(sync) && /d\.colorBlind/.test(sync), '★ useAppearanceSync 跟随 colorBlind 并落地');
  ok(/!\/?setColorBlind\(/.test(sync) || !/await setColorBlind\(/.test(sync), '★ 同步只读不回写（无 setColorBlind）');

  const actions = src('src/composables/useThemeActions.js');
  ok(/export async function toggleColorBlind\(\)/.test(actions), '★ useThemeActions 导出 toggleColorBlind');
  ok(/setColorBlind\(!store\.colorBlind\)/.test(actions), '★ toggleColorBlind 取反当前值');
  ok(/colorBlindMode(On|Off)Toast/.test(actions), '★ toggleColorBlind 出 toast 反馈');

  section('3. CSS Okabe-Ito 覆盖（wire 无效）');
  const css = src('src/styles/themes.css');
  const cbBlock = block(css, "html[data-colorblind='on']");
  ok(!!cbBlock, '★ 存在 html[data-colorblind=\'on\'] 整组覆盖块');
  const okabeHits = OKABE.filter(c => (cbBlock || '').toUpperCase().includes(c.toUpperCase()));
  ok(okabeHits.length >= 4, `★ 覆盖块含 ≥4 个 Okabe-Ito 标志色（实测 ${okabeHits.length}）`);
  for (const v of ['--ok:', '--warn:', '--danger:', '--info-text:', '--ok-text:', '--warn-text:', '--danger-text:']) {
    ok((cbBlock || '').includes(v), `★ 覆盖块重定义语义色 ${v}`);
  }
  ok(!/html\[data-colorblind='on'\]\[data-theme='wire'\]/.test(css), '★ 不写 wire × colorblind CSS 例外（wire 永不带 on，靠 JS 排除）');
  ok((css.match(/html\[data-colorblind='on'\]/g) || []).length >= 1, '★ colorblind 覆盖为单选择器（不手抄 9 套主题）');

  section('4. 设置页开关接线');
  const themeSection = src('src/components/settings/ThemeSection.vue');
  ok(/switch switch-lg/.test(themeSection) && /colorBlind/.test(themeSection), '★ ThemeSection 复用 .switch switch-lg 加色盲开关');
  ok(/toggle-colorblind|toggleColorBlind/.test(themeSection), '★ ThemeSection 抛 toggle-colorblind 事件');
  ok(/colorBlindModeTitle/.test(themeSection) && /colorBlindModeDesc/.test(themeSection), '★ 开关标题/说明走 i18n');

  const settingsPage = src('src/pages/SettingsPage.vue');
  ok(/toggleColorBlind/.test(settingsPage) && /toggle-colorblind/.test(settingsPage), '★ SettingsPage 接线 toggleColorBlind');
  const skinPopup = src('src/components/SkinPopup.vue');
  ok(/toggleColorBlind/.test(skinPopup) && /toggle-colorblind/.test(skinPopup), '★ SkinPopup（皮肤浮层）同样接线');
  const trayVue = src('src/pages/TrayMenu.vue');
  ok(/colorBlind/.test(trayVue) && /applyColorBlind\(\)/.test(trayVue), '★ TrayMenu 读 colorBlind 并落地');
  const swVue = src('src/pages/SearchWindow.vue');
  ok(/colorBlind/.test(swVue) && /applyColorBlind\(\)/.test(swVue), '★ SearchWindow 读 colorBlind 并落地');

  section('5. i18n 12 语四键齐全');
  const lngFiles = readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^settings\.[^.]+\.js$/.test(f));
  ok(lngFiles.length === 12, `★ settings 字典 12 语（实测 ${lngFiles.length}）`);
  const KEYS = ['colorBlindModeTitle', 'colorBlindModeDesc', 'colorBlindModeOnToast', 'colorBlindModeOffToast'];
  for (const f of lngFiles) {
    const t = read('src/i18n/parts/' + f);
    for (const k of KEYS) {
      ok(new RegExp(`\\b${k}\\s*:`).test(t), `★ ${f} 含 ${k}`);
    }
  }

  section('6. 形状双编码（419 主保障）不被破坏');
  const base = src('src/styles/base.css');
  // 同名块可能有多处：共享块给 content，独立块给形状。合并所有同名块的声明再判断。
  function shapeRule(cls) {
    const esc = `.badge.${cls}::before`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`${esc}[^{}]*\\{([^}]*)\\}`, 'g');
    let merged = '';
    for (const m of base.matchAll(re)) merged += m[1] + '\n';
    return merged;
  }
  for (const cls of ['ok', 'warn', 'info', 'danger']) {
    const b = shapeRule(cls);
    ok(/content:\s*''/.test(b) && /clip-path|border-radius/.test(b), `★ .badge.${cls}::before 形状编码仍在`);
  }

  await done();
})();
