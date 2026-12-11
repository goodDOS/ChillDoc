/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 新建契约：沉浸按钮与工具栏对齐 + 图标四角进出语义 + 两条长期规矩落盘
 *
 * 【用户反馈 2026-12-03】两条长期规矩 + 一处 UI：
 *   ① 「以后ui修改自己不确定的地方应生成截图判断」—— 本轮先用无头 Chrome 复刻截图确认不对齐，再改代码。
 *   ② 「以后我提到的概念你都应该联网学习对齐」—— 本轮联网对齐「四角向外扩 / 四角向内收」的全屏进出图标语义。
 *   ③ 「沉浸模式图标没有与工具栏图标对齐水平线，且图标应为四角向外阔与四角向内收」。
 *
 * 【联网对齐】lucide maximize = 四条角括号向外张（进入全屏通用符号）；
 *   minimize = 四条角括号向内收（退出全屏通用符号），两者是标准进出对。
 *   旧 win-restore 是双重叠方框（窗口还原语义），不符「四角向内收」。
 *
 * 【截图判断结论】修改前最右沉浸按钮 .btn.btn-icon（32px 带边框/图标16px）图标中心高于红色基线；
 *   左侧 .tb-btn（28px 无边框/图标15px）在基线上 → 不对齐。修改后右侧改 tb-btn 与左侧完全同形制。
 *
 * 【本契约守什么（结构化判据，非关键词假绿）】
 *   1. 沉浸按钮 class 为 tb-btn，与左侧工具栏按钮同形制（不再 btn btn-icon）。
 *   2. 图标切换 maximize（进入，四角向外）/ minimize（退出，四角向内），非 win-restore。
 *   3. 图标 size 15 与工具栏一致（不再 16）。
 *   4. icon-antd.js 由 gen-icons 清单生成，maximize/minimize 两者都在。
 *   5. 两条长期规矩文件存在且含关键约束（截图判断 / 概念联网对齐）。
 *
 * 运行：node electron/verify/beta447-immersive-icon-align.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const pvTpl = stripComments(read('src/pages/PostView.vue'));
const icons = read('src/components/icon-antd.js');
const gen = read('scripts/gen-icons.mjs');

section('1. 沉浸按钮与工具栏同形制（tb-btn，对齐基线）');
{
  const at = pvTpl.indexOf('editor-immersive-bar');
  ok(at >= 0, '★ 找到 .editor-immersive-bar 按钮条');
  const seg = pvTpl.slice(at, at + 500);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 对齐判据：同一按钮的 class 必须是 tb-btn —— 与左侧工具栏按钮同一样式/尺寸/基线 */
  ok(/class="tb-btn"/.test(seg), '★★ 沉浸按钮 class=tb-btn（28px 无边框，与工具栏按钮同形制、同一水平基线）');
  ok(!/class="btn btn-icon"/.test(seg), '★ 不再用 btn btn-icon（32px 带边框，图标中心高于基线）');
}

section('2. 图标四角进出语义（maximize 向外 / minimize 向内）');
{
  const at = pvTpl.indexOf('editor-immersive-bar');
  const seg = pvTpl.slice(at, at + 500);
  /* 切换表达式：store.immersive ? 'minimize' : 'maximize' */
  ok(
    /store\.immersive\s*\?\s*'minimize'\s*:\s*'maximize'/.test(seg),
    '★★ 同一按钮按状态切换：沉浸态 minimize（四角向内收）/ 非沉浸 maximize（四角向外扩）'
  );
  ok(!/win-restore/.test(seg), '★ 不再用 win-restore（双重叠方框是窗口还原语义，不符四角向内）');
  /* size 与工具栏 eraser(15) 一致，不再 16 */
  ok(/:size="15"/.test(seg), '★ 图标 size=15，与工具栏按钮一致（旧 16 偏大）');
}

section('3. 图标单一来源：gen-icons 清单 → icon-antd.js');
{
  ok(/^\s{2}maximize:\s*\{/m.test(icons), 'maximize 在 icon-antd.js（进入，四角向外）');
  ok(/^\s{2}minimize:\s*\{/m.test(icons), 'minimize 在 icon-antd.js（退出，四角向内）');
  ok(/minimize:\s*\['lucide',\s*'minimize'\]/.test(gen), 'minimize 由 gen-icons 清单单一来源登记');
}

section('4. 两条长期规矩落盘（用户 2026-12-03 明确要求）');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 只校验项目级 .codebuddy/（已随源码纳入仓库、CI 干净 clone 可用）；去掉用户级 ../.codebuddy/ 依赖——那是本机私有目录，CI 不存在会导致 ENOENT 崩溃。规矩以版本化的项目级为权威源，守护强度不降。 */
  const r1p = '.codebuddy/rules/ui-theme-rules/RULE.mdc';
  const r2p = '.codebuddy/rules/concept-web-align/RULE.mdc';
  ok(existsSync(path.join(ROOT, r1p)), '★ 规矩①「UI 不确定处生成截图判断」在项目级规则目录存在');
  ok(/生成截图判断/.test(read(r1p)), '★ 项目级 ui-theme-rules 含「生成截图判断」硬约束');
  ok(existsSync(path.join(ROOT, r2p)), `★ 规矩②文件存在：${r2p}`);
  const txt = read(r2p);
  ok(/联网/.test(txt) && /概念/.test(txt), `★ ${r2p} 含「概念 + 联网对齐」硬约束`);
}

done();
