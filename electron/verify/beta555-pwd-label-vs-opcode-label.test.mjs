/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 新建契约：
 *   用户截图反馈「验证当前密码」弹窗里的字段标签显示成「操作码」。
 *   根因：settings.pwdLabel 被 5 处密码表单共用，但 zh-CN 把它写成「操作码」（其余 11 语都是 Password 语义）。
 *   修复：zh-CN pwdLabel → '密码'（繁体机械转写为 '密碼'）；操作码校验弹窗 OpCodeGate 改用专用键 settings.opGatePwdLabel。
 *
 * 运行：node electron/verify/beta555-pwd-label-vs-opcode-label.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 断言夹具（ok/section/done） */
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'it', 'ar', 'is'];

/* ============ 1. 密码标签 ============ */
section('1. settings.pwdLabel 回到「密码」语义');
{
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  const tw = read('src/i18n/parts/settings.zh-TW.js');
  ok(/^\s*pwdLabel:\s*'密码',/m.test(cn), '★ zh-CN pwdLabel = 密码');
  ok(!/^\s*pwdLabel:\s*'操作码',/m.test(cn), '★ 反向锁：zh-CN pwdLabel 不再是「操作码」');
  ok(/^\s*pwdLabel:\s*'密碼',/m.test(tw), '★ zh-TW pwdLabel 由简体机械转写为「密碼」');

  for (const l of LANGS) {
    const src = read(`src/i18n/parts/settings.${l}.js`);
    ok(new RegExp(`^\\s*pwdLabel:\\s*['"][^'"]+['"],?\\s*$`, 'm').test(src), `settings.${l} pwdLabel 存在`);
  }
}

/* ============ 2. 5 处密码表单继续用 pwdLabel ============ */
section('2. 密码表单消费点保持 pwdLabel');
{
  const vpm = read('src/components/settings/VerifyPassModal.vue');
  ok(/t\('settings\.pwdLabel'\)/.test(vpm), '★ VerifyPassModal（验证当前密码）标签用 pwdLabel');
  const rebind = read('src/components/RebindMacModal.vue');
  ok(/t\('settings\.pwdLabel'\)/.test(rebind), '★ RebindMacModal（输入密码）标签用 pwdLabel');
  const gate = read('src/components/UserGate.vue');
  const hits = (gate.match(/t\('settings\.pwdLabel'\)/g) || []).length;
  ok(hits >= 2, `★ UserGate 注册/登录密码标签用 pwdLabel（实得 ${hits} 处）`);
}

/* ============ 3. 操作码弹窗改用专用键 ============ */
section('3. OpCodeGate 用专用操作码键 opGatePwdLabel');
{
  const oc = read('src/components/OpCodeGate.vue');
  ok(/t\('settings\.opGatePwdLabel'\)/.test(oc), '★ OpCodeGate 校验字段标签用 opGatePwdLabel');
  ok(!/t\('settings\.pwdLabel'\)/.test(oc), '★ 反向锁：OpCodeGate 不再借用密码键 pwdLabel');
  ok(/t\('settings\.pwdPh'\)/.test(oc), '操作码占位仍用 pwdPh（8 位操作码）');
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  ok(/^\s*opGatePwdLabel:\s*'操作码',/m.test(cn), '★ zh-CN opGatePwdLabel = 操作码（原已有键，非新增）');
  for (const l of LANGS) {
    const src = read(`src/i18n/parts/settings.${l}.js`);
    ok(new RegExp(`^\\s*opGatePwdLabel:\\s*['"]`, 'm').test(src), `settings.${l} opGatePwdLabel 存在`);
  }
}

done();
