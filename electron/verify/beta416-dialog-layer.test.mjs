/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 新建契约：目标浮窗独立层级，验证门内打开的重置浮窗不再被盖住。
 *
 * Beta.416 契约：验证弹窗内打开的重置浮窗置顶
 *
 * 根因：所有 .modal-mask 共用 --z-modal(3000)，层级完全靠 App.vue 的 DOM 顺序决定。
 *   OpCodeGate（操作码验证门）渲染在四个全局浮窗之后 → 点「忘了操作码？重置操作码」
 *   打开的 OpCodeResetDialog 被验证门盖住（用户报「重置弹窗跑后面去了」）。
 *
 * 全局解（不是给重置弹窗单独打补丁）：新增 --z-modal-top(3100) 一档，
 *   四个全局目标浮窗统一经 Modal 的 elevated 属性抬到这一层。层级由数据决定，
 *   不再依赖脆弱的 DOM 顺序；日后任何「浮窗内再开浮窗」都不会被入口弹窗遮挡。
 *
 * 契约守住三件事：刻度 ordering 正确、elevated 机制贯通、入口弹门仍在普通层。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

section('1. 层级刻度：目标浮窗有独立一档，夹在普通 modal 与查找条之间');
{
  const t = read('src/styles/themes.css');
  const top = (t.match(/--z-modal-top:\s*(\d+)\s*;/) || [])[1];
  const modal = (t.match(/--z-modal:\s*(\d+)\s*;/) || [])[1];
  const find = (t.match(/--z-find:\s*(\d+)\s*;/) || [])[1];
  ok(!!top, '★ themes.css 定义了 --z-modal-top 刻度（不再所有 modal 挤同一层）');
  if (top && modal && find) {
    ok(Number(top) > Number(modal), `★ 目标浮窗层(${top}) 高于普通 modal(${modal})，才能盖住验证门`);
    ok(Number(top) < Number(find), `目标浮窗层(${top}) 低于查找条(${find})，不破坏既有层序`);
  } else {
    ok(false, '无法解析 z-index 刻度，无法核对 ordering');
  }
}

section('2. Modal 分层机制：elevated → modal-elevated 类 → 独立 z-index');
{
  const modalSrc = read('src/components/Modal.vue');
  ok(
    /elevated\s*\?\s*'modal-mask modal-elevated'\s*:\s*'modal-mask'/.test(modalSrc),
    '★ Modal 遮罩按 elevated 切换 modal-elevated 类（透传给 Mask）'
  );
  ok(
    /elevated:\s*\{\s*type:\s*Boolean,\s*default:\s*false\s*\}/.test(modalSrc),
    'Modal 声明 elevated prop，默认 false —— 存量弹窗渲染零变化'
  );
  const base = read('src/styles/base.css');
  ok(
    /\.modal-mask\.modal-elevated\s*\{[^}]*z-index:\s*var\(--z-modal-top\)/.test(base),
    '★ base.css 把 modal-elevated 抬到 --z-modal-top'
  );
}

section('3. 四个全局目标浮窗统一 elevated（同类举一反三，不留一个漏网）');
{
  const cases = [
    ['src/components/OpCodeResetDialog.vue', /<Modal\s+v-if="open"\s+elevated\b/, '重置操作码'],
    ['src/components/settings/PasswordDialog.vue', /<Modal\s+v-if="open"\s+elevated\b/, '修改密码'],
    ['src/components/settings/QaDialog.vue', /<Modal\s+v-if="open"\s+elevated\b/, '安全问答'],
    ['src/App.vue', /<Modal\s+v-if="globalDialogs\.recover\.open"\s+elevated\b/, '找回密码']
  ];
  for (const [file, re, label] of cases) {
    ok(re.test(read(file)), `★ ${label}浮窗启用 elevated：${file}`);
  }
}

section('4. 入口弹窗仍在普通层（反向：验证门若也抬高，等于没分层）');
{
  const gate = read('src/components/OpCodeGate.vue');
  const gateModal = gate.match(/<Modal\b[^>]*>/);
  ok(!!gateModal, 'OpCodeGate 用 Modal 渲染验证门');
  ok(gateModal && !/\belevated\b/.test(gateModal[0]), '★ 操作码验证门保持普通层（入口必须低于目标浮窗）');
  ok(/openOpcodeReset\s*\(/.test(gate), '验证门确有「重置操作码」入口（本次叠加场景的链路起点）');
}

done();
