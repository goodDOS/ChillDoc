/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · AI 结构化无障碍门禁：
 * 全站 must be clean，且判据本身要能被故意破坏的实现抓红（活性变异）。 */
import path from 'path';
import fs from 'fs';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 门禁：全站零违规 + 活性变异
import { ok, section, done } from './_harness.mjs';
import { ROOT, vueFiles, scanVue, scanAll, templateLineOffset, templateOf } from './agent-a11y-rules.mjs';

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

section('1. 单一来源');
{
  ok(exists('electron/verify/agent-a11y-rules.mjs'), '判据模块存在（扫描与测试共用一份实现）');
  ok(exists('src/directives/agentClick.js'), 'v-agent-click 唯一实现存在');
  const main = read('src/main.js');
  ok(/app\.directive\('agent-click',\s*agentClick\)/.test(main), '★ 全局注册（不是每个页面各写一套）');
  const dir = read('src/directives/agentClick.js');
  ok(/setAttribute\('role'/.test(dir) && /setAttribute\('tabindex', '0'\)/.test(dir), '指令补 role 与 tabindex');
  ok(/el\.click\(\)/.test(dir), '★ 键盘事件复用 Vue 已绑定的 click，不复制业务逻辑');
  ok(/if \(!el\.hasAttribute\('role'\)\)/.test(dir), '不覆盖已有的 option/menuitem/tab 语义');
  ok(exists('docs/design-system/local-first/MASTER.md'), '设计系统 MASTER 存在');
  ok(exists('docs/design-system/local-first/pages/mcp.md'), 'MCP 页面覆盖存在（页面优先，未定义回落 MASTER）');
  ok(exists('.codebuddy/rules/agent-a11y/RULE.mdc'), '规矩文件存在（长期有效）');
}

section('2. 全站零违规（从磁盘派生文件，不手抄清单）');
{
  const files = vueFiles();
  ok(files.length > 100, `扫描到 ${files.length} 个 Vue 文件（新增页面自动纳入）`);
  const all = scanAll();
  const by = {};
  for (const f of all) for (const i of f.issues) (by[i.kind] ||= []).push(`${f.file}:${i.line} ${i.detail}`);
  const total = Object.values(by).reduce((a, b) => a + b.length, 0);
  ok(total === 0, `★ 全站可访问性树违规为 0（实得 ${total}）` + (total ? '\n' + Object.entries(by).map(([k, v]) => `${k}:\n  ${v.slice(0, 8).join('\n  ')}`).join('\n') : ''));
}

section('3. MCP 页面重设计的结构性断言');
{
  const float = read('src/components/McpWorkFloat.vue');
  ok(/FloatShell/.test(float) && !/\.float-log\s*\{/.test(float), '浮窗仍复用共享外壳（皮肤唯一来源）');
  ok(/data-mcp-id="mcp-toggle-pause"/.test(float), '暂停按钮的 AI 可点标记保留');
  ok(/role="log"/.test(float) && /aria-live="polite"/.test(float), '★ 工作日志进可访问性树且实时播报');
  ok(/role="group"/.test(float) && /peerAria/.test(float), '身份卡有名字：程序+模型一次读全');
  ok(/parsedLines/.test(float) && /lv-error/.test(float) && /lv-warn/.test(float), '日志按级别分层（ERROR/WARN 一眼可见）');

  const settings = read('src/components/settings/ApiSection.vue');
  ok(/role="region"/.test(settings) && /role="status"/.test(settings), '设置页有区域与状态语义');
  ok(/role="switch"/.test(settings) && /aria-checked/.test(settings), '★ 开关暴露 checked 状态');
  ok(/role="list"/.test(settings) && /role="listitem"/.test(settings), '连接信息成列表（AI 读出结构）');

  const modal = read('src/components/Modal.vue');
  ok(/:role="role"/.test(modal) && /aria-modal="true"/.test(modal), '★ 所有弹窗默认 dialog + aria-modal（全局式修复）');
  const confirm = read('src/components/McpConfirmDialog.vue');
  ok(/role="alertdialog"/.test(confirm), '删除确认框用 alertdialog（破坏性操作）');
  ok(!/\/\* 改动追溯/.test(templateOf(confirm)), '★ template 里不再有被当文本渲染的 JS 注释（script/style 里的正常注释不算）');
}

section('4. 活性变异：判据必须能抓红');
{
  /* ① 非原生可点物 */
  const bad = '<template>\n<div @click="go">删除</div>\n</template>';
  const issues = scanVue(bad);
  ok(issues.some(i => i.kind === 'generic-clickable'), '★ 无 role/tabindex 的可点 div 被抓到');

  /* ② 用指令声明的合规路径不该误报 */
  const good = '<template>\n<div v-agent-click :aria-label="t(\'x\')" @click="go">删</div>\n</template>';
  ok(scanVue(good).length === 0, 'v-agent-click + 名称 = 合规（不误报）');

  /* ③ 无名称输入框 */
  const badInput = '<template>\n<input v-model="kw" />\n</template>';
  ok(scanVue(badInput).some(i => i.kind === 'unnamed-field'), '★ 无 label 的输入框被抓到');

  /* ④ 断链的 aria-labelledby：看起来写了 ARIA，实际没有名字 */
  const broken = '<template>\n<input aria-labelledby="a11y-missing" />\n</template>';
  ok(scanVue(broken).some(i => i.kind === 'broken-labelledby'), '★ aria-labelledby 断链被抓到（结构性不变量，不是自证计数）');

  /* ⑤ role=menu 缺状态 */
  const badMenu = '<template>\n<div v-if="open" role="menu"></div>\n</template>';
  ok(scanVue(badMenu).some(i => i.kind === 'missing-state'), '★ menu 缺 aria-expanded 被抓到');

  /* ⑥ aria-hidden 包住可点元素 */
  const hidden = '<template>\n<div aria-hidden="true" @click="go">x</div>\n</template>';
  ok(scanVue(hidden).some(i => i.kind === 'hidden-interactive'), '★ 被 aria-hidden 藏起来的可点元素被抓到');

  /* ⑦ 行号必须是文件真实行号（注释不能压缩行号，否则定位不到） */
  const withComment = '<template>\n<!-- 一行注释\n  第二行 -->\n<div @click="go">x</div>\n</template>';
  const i2 = scanVue(withComment)[0];
  ok(i2 && i2.line === 4, `★ 报告行号指向真实代码行（实得 ${i2 && i2.line}）`);
  ok(templateLineOffset('<template>\n<div/>\n</template>') === 0, 'template 在首行时偏移为 0');
}

section('5. 权威依据落档');
{
  const master = read('docs/design-system/local-first/MASTER.md');
  ok(/WAI-ARIA/.test(master) && /web\.dev/.test(master) && /aria snapshot/i.test(master), '设计系统记录联网对齐来源');
  const rule = read('.codebuddy/rules/agent-a11y/RULE.mdc');
  ok(/role.*name.*state/i.test(rule) && /aria-live/.test(rule), '规矩写明三元组不变量与动态内容要求');
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

done();
