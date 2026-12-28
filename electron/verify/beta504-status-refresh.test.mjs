/**
 * Beta.504 契约：写作状态栏四段常驻提示 + 自动保存后等待刷新历史版本。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 口径：
 *  - 状态栏（Status Bar）= 底部常驻区域，持续显示模式/统计/保存状态，随设置实时更新（联网对齐 LibreOffice/Inkbreaker）。
 *  - 自动保存产出（新版本）→ 消费端（versions）必须立即、传对：用 await Promise.allSettled 坐实刷新，不留 fire-and-forget。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(import.meta.url);
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const PV = 'src/pages/PostView.vue';
const LEDGER = 'electron/verify/attribution-ledger.mjs';
const RUNNER = 'scripts/run-tests.mjs';

const pv = read(PV);

/* 从模板里精确切出状态条这一段，避免整文件正则误命中别处的同名文案 */
function statusBlock(src) {
  const i = src.indexOf('class="editor-status"');
  if (i < 0) return '';
  return src.slice(i, src.indexOf('</div>', i) + 6);
}
const status = statusBlock(pv);

section('1. 状态栏四段常驻文案（Status Bar）');
{
  ok(/class="editor-status"/.test(pv), '★★ 存在 .editor-status 常驻状态条');
  ok(/v-if="editing"/.test(status), '★★ 状态条 v-if="editing" 常驻（编辑态一直在，非 hover/临时）');

  // ① 打字机模式：状态源 + 文案 key + 开/关
  ok(/writing\.typewriter/.test(status), '★★ 状态条读 store.settings writing.typewriter');
  ok(/t\('settings\.writingTypewriter'\)/.test(status), '★★ 打字机段走 t(settings.writingTypewriter)');
  ok(/common\.on/.test(status) && /common\.off/.test(status), '★★ 打字机段显示 on/off 开关态');

  // ② 字数（既有，回归守）
  ok(/t\('settings\.writingWordCount'\)/.test(status), '★★ 字数段走 t(settings.writingWordCount)（既有不破坏）');
  // ③ 段落（既有，回归守）
  ok(/t\('settings\.writingParagraphs'\)/.test(status), '★★ 段落段走 t(settings.writingParagraphs)（既有不破坏）');

  // ④ 自动保存：状态源 + 文案 key + 开/关 + 间隔
  ok(/autoSaveEnabled\(\)/.test(status), '★★ 自动保存段读 autoSaveEnabled()（单一状态源）');
  ok(/t\('settings\.writingTitle'\)/.test(status), '★★ 自动保存段走 t(settings.writingTitle)');
  ok(/autoSaveIntervalMs\(\)/.test(status), '★★ 自动保存开启时显示间隔（autoSaveIntervalMs）');
  ok(/t\('settings\.autoSaveIntervalUnit'\)/.test(status), '★★ 间隔单位走 t(settings.autoSaveIntervalUnit)');
}

section('2. 状态栏不新增 i18n key（复用现有 12 语）');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];
  // 状态条用到的 key 在简体中必须都已存在（本轮不新增 key）
  const zh = read('src/i18n/parts/settings.zh-CN.js');
  for (const k of ['writingTypewriter', 'writingTitle', 'writingWordCount', 'writingParagraphs', 'autoSaveIntervalUnit']) {
    ok(new RegExp('\\b' + k + ':').test(zh), `★★ settings.zh-CN 已有 key ${k}（复用，无需新增）`);
  }
  const common = read('src/i18n/parts/common.zh-CN.js');
  ok(/\bon:/.test(common) && /\boff:/.test(common), '★★ common 已有 on/off key');
  // 12 语 key 集合一致性由 standardize 全量契约守，这里只确认状态条未引用不存在的 key 命名
  ok(!/autoSaveStatus|statusBar|typewriterStatus/.test(pv), '状态条未自造新 key 名（全部复用既有）');
}

section('3. 自动保存后立即刷新历史版本（feature-linkage）');
{
  // 精确切出 autoSave 函数体
  const i = pv.indexOf('async function autoSave()');
  ok(i >= 0, '★★ 存在 async function autoSave()');
  const body = i >= 0 ? pv.slice(i, pv.indexOf('\n}', i) + 2) : '';

  ok(/await\s+Promise\.allSettled\(bus\.emit\('refresh'\)\)/.test(body),
    '★★★ autoSave 成功后 await Promise.allSettled(bus.emit(refresh)) 坐实刷新（非 fire-and-forget）');
  ok(!/^\s*bus\.emit\('refresh'\);\s*$/m.test(body),
    '★★ 不再有裸 bus.emit(refresh) 不等待（避免刷新悬空）');

  // 保持 Beta.502 语义：不踢出编辑态、不重载编辑器
  ok(!/editing\.value\s*=\s*false/.test(body), '★★ autoSave 不踢出编辑态（Beta.502 语义保持）');
  ok(!/\bload\(/.test(body), '★★ autoSave 不调用 load()（不重置编辑器上下文）');

  // 消费端：reloadCurrent 更新 versions（既有链路，回归守）
  ok(/bus\.on\('refresh',\s*reloadCurrent\)/.test(pv), '★★ refresh 事件绑定 reloadCurrent');
  const ri = pv.indexOf('async function reloadCurrent()');
  const rbody = ri >= 0 ? pv.slice(ri, pv.indexOf('\n}', ri) + 2) : '';
  ok(/versions\.value\s*=\s*p\.versions/.test(rbody), '★★ reloadCurrent 重新赋值 versions（版本立即刷新落地）');
}

section('4. 台账与编排注册');
{
  const ledger = read(LEDGER);
  ok(/502:\s*'hy4flash-free'/.test(ledger) || /ROUND_MODEL/.test(ledger), '台账 ROUND_MODEL 存在（前置）');
  ok(/\b504:\s*'/.test(ledger), '★★ ROUND_MODEL 登记 504 型号');
  ok(/const R504\b/.test(ledger), '★★ 台账存在 R504 段');
  ok(/\.\.\.R503,\s*\.\.\.R504/.test(ledger), '★★ R504 并入 LEDGER');
  const runner = read(RUNNER);
  ok(/beta504-status-refresh\.test\.mjs/.test(runner), '★★ 契约注册进 run-tests.mjs');
}

done();
