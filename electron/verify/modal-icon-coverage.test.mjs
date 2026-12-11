/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 新增：所有 Modal 字面量 icon 名必须在图标库存在（根因：shield/key 未登记 → 弹窗标题左上角空方块）
 *
 * 用户原话（附三张截图）：「都左上角缺失图标」。
 * 三张截图分别是「通过安全问答找回」「安全问答（找回密码）」「修改密码」，
 * 标题左侧的本该是盾牌/钥匙的方块渲染成纯色空白。
 *
 * 根因：这三个弹窗分别传 icon="shield"（×2）与 icon="key"（×1），但两个名字
 * 从未登记进 scripts/gen-icons.mjs 的 ICONS 清单，icon-antd.js 自然也没有对应键。
 * Icon.vue 对不存在的名字 fallback 成 { ch: [] }（空 SVG）——于是容器方块在、
 * 图形空。这是「写图标名时没核对库」的闭环缺口：编译不报错、肉眼才看得出。
 *
 * 本契约举一反三：扫描全站所有 <Modal ... icon="字面量">，要求每个名字都能在
 * icon-antd.js 的 ICONS 里解析到。今后任何人给弹窗写了个库里没有的图标名，
 * 无需等到肉眼发现，npm test 直接报红。
 *
 * 动态绑定 :icon="变量"（如 StatDetail 的 :icon="icon"）不在此契约范围：
 * 其值由调用方从不同语义的既有键里选，由 StatDetail 自身契约守护。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const { ok, section, done } = createHarness();

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'release') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.vue')) out.push(p);
  }
  return out;
}

const stripComments = s =>
  s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

/* 图标库产物里所有已登记的键（含 CUSTOM 由 Icon.vue 自带，另计） */
const iconSrc = fs.readFileSync(path.join(ROOT, 'src/components/icon-antd.js'), 'utf8');
const libKeys = new Set();
for (const m of iconSrc.matchAll(/^\s{2}'?([A-Za-z0-9-]+)'?\s*:\s*\{/gm)) libKeys.add(m[1]);

/* Icon.vue 的定制图标（不依赖 icon-antd.js） */
const iconVue = stripComments(fs.readFileSync(path.join(ROOT, 'src/components/Icon.vue'), 'utf8'));
const customKeys = new Set();
for (const m of iconVue.matchAll(/^\s*'([A-Za-z0-9-]+)'\s*:\s*\{/gm)) customKeys.add(m[1]);

section('① 图标库产物可读');
ok(libKeys.size > 0, `★ 从 icon-antd.js 解析到图标键（实得 ${libKeys.size} 个）`);

section('② 所有 Modal 的字面量 icon 名都能在图标库解析到');
const files = walk(path.join(ROOT, 'src'));
const seen = new Map(); // iconName -> [相对路径...]
for (const f of files) {
  const code = stripComments(fs.readFileSync(f, 'utf8'));
  // 只取字面量 icon="xxx"；:icon="变量" 由 (^|[^:]) 的负向排除掉
  for (const m of code.matchAll(/(^|[^:])icon="([a-z0-9-]+)"/g)) {
    const name = m[2];
    if (!seen.has(name)) seen.set(name, []);
    seen.get(name).push(path.relative(ROOT, f));
  }
}
ok(seen.size > 0, `★ 扫描到 Modal 字面量图标名（实得 ${[...seen.keys()].join(', ')}）`);

for (const [name, where] of [...seen.entries()].sort()) {
  const known = libKeys.has(name) || customKeys.has(name);
  ok(known, `★ 图标 "${name}" 在图标库中可解析（用于 ${where.join('、')}）`);
}

/* ③ 本次三个弹窗的具体图标回归点：钉住名字，防止有人改成别的名又漏登记 */
section('③ 本次修复的三个弹窗图标');
const recoverModal = stripComments(fs.readFileSync(path.join(ROOT, 'src/App.vue'), 'utf8'));
const qaDialog = stripComments(fs.readFileSync(path.join(ROOT, 'src/components/settings/QaDialog.vue'), 'utf8'));
const pwdDialog = stripComments(fs.readFileSync(path.join(ROOT, 'src/components/settings/PasswordDialog.vue'), 'utf8'));
ok(/v-if="globalDialogs\.recover\.open"[\s\S]{0,200}icon="shield"/.test(recoverModal), '「通过安全问答找回」弹窗用 shield 图标');
ok(/icon="shield"/.test(qaDialog), '「安全问答（找回密码）」弹窗用 shield 图标');
ok(/icon="key"/.test(pwdDialog), '「修改密码」弹窗用 key 图标');
ok(libKeys.has('shield'), '★ 图标库已登记 shield（安全盾）');
ok(libKeys.has('key'), '★ 图标库已登记 key（钥匙）');

/* ④ gen-icons 清单是产物单一来源：库里有键，清单里也要有登记，防手改产物 */
section('④ gen-icons 清单与产物同源');
const genSrc = stripComments(fs.readFileSync(path.join(ROOT, 'scripts/gen-icons.mjs'), 'utf8'));
ok(/^\s*shield\s*:\s*\[/m.test(genSrc), '★ gen-icons 登记 shield');
ok(/^\s*key\s*:\s*\[/m.test(genSrc), '★ gen-icons 登记 key');

done();
