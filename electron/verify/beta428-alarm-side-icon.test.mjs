/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 闹钟图标改为「状态图标并排在闹钟旁边」
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：并排方案整体废弃，本契约改为守「旧方案的清除」（新方案的正面结构由 beta436 守）
 *
 * Beta.428 曾把 mark-clock 并排在闹钟旁，用户 2026-12-02 两张截图反馈「闹钟图标问题还是很大」
 * —— 两个圆形图标在 13~18px 下挤成一团，视觉上就是撞图标。Beta.436 收敛为单枚闹钟 + 颜色，
 * 故本契约的三节改写为否定式断言：并排结构、mark-clock、PHASE_ICON 三处都不得残留。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\/[^\n]*/g, '');

const phaseVue = read('src/components/PhaseIcon.vue');
const code = strip(phaseVue);
const tpl = strip((/<template>([\s\S]*?)<\/template>\s*<script/.exec(phaseVue) || ['', ''])[1]);

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 第 1 节起：旧并排结构清除
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 原并排方案契约（本轮改为守「已清除」）
section('1. 并排结构已清除（第二枚图标不再存在）');
{
  ok(!/phase-ico-mark/.test(code), '★ CSS/模板无第二枚图标的专属类');
  ok(!/v-if="mark"/.test(tpl), '★ 无 mark 条件渲染');
  ok(!/gap:/.test(code), '★ 无 gap（并排时为两枚图标留的间距已删）');
  ok(!/position:\s*absolute/.test(code), '★ 无绝对定位');
  ok(!/box-shadow:\s*0 0 0/.test(code), '★ 无描边环');
}

section('2. mark-clock 与 PHASE_ICON 从清单 / 产物 / 源码三处清除');
{
  const gen = read('scripts/gen-icons.mjs');
  const lib = read('src/components/icon-antd.js');
  const sched = read('src/utils/schedule.js');
  ok(!/['"]mark-clock['"]:\s*\[/.test(gen), '★ 清单不再登记 mark-clock');
  ok(!/'mark-clock':\s*\{/.test(lib), '★ 产物不再生成 mark-clock');
  ok(!/PHASE_ICON/.test(sched.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')),
    '★ schedule.js 真实代码不再导出 PHASE_ICON（注释里的历史追溯不算）');
  for (const old of ['mark-dot', 'mark-alert', 'mark-x']) {
    ok(!new RegExp(`['"]${old}['"]:\\s*\\[`).test(gen), `★ 清单不再登记 ${old}`);
    ok(!new RegExp(`'${old}':\\s*\\{`).test(lib), `★ 产物不再生成 ${old}`);
  }
}

section('3. markSize 比例常量已删除（单枚图标不需要缩放）');
{
  ok(!/markSize|MARK_RATIO/.test(code), '★ 比例常量已清除（不留两套尺寸互相矛盾）');
}

done();
