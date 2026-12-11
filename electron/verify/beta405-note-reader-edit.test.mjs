/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 放大便签改为可编辑+滚动，并去掉重复的关闭按钮
 *
 * 【用户报障】
 *   ①「有重复关闭按钮，老问题」——放大便签浮窗头部 Modal 自带 ×，footer 又有一个「关闭」按钮。
 *   ②「放大的便签应当同样可编辑，有滚动」——放大态正文是只读 div，用户想直接在大字号浮窗里改内容。
 *
 * 【根因 / 决策】
 *   beta362 当时为保证「单一编辑入口」把浮窗做成只读（契约第245行锁死「不放 textarea」）。
 *   需求变更后：便签对象 note 是同一个响应式引用，卡片 textarea 与浮窗 textarea 都 v-model
 *   绑 note.content，天然同步、不会各持一份；且浮窗是遮罩态，卡片 textarea 此时不可见、不会
 *   并发 blur。故浮窗内放 textarea 是安全的，旧「双编辑竞态」担忧不再成立。
 *   保存仍走宿主 saveNote（单一写入点）：浮窗 @blur / 关闭时 emit('save', note)。
 *   ★ 这是需求变更后的契约同步，与 beta398 处理同构，不是掩盖 bug。
 *
 * 【守护意图】谁把浮窗改回只读 div、去掉限高滚动、或加回第二个关闭按钮 → 报红。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const rule = (css, sel) => {
  const m = new RegExp(`\\.${sel}\\b\\s*\\{([\\s\\S]*?)\\}`).exec(css);
  return m ? m[1] : '';
};

const readerRaw = read('src/components/home/NoteReader.vue');
const src = stripComments(readerRaw);
const tpl = (/<template[\s\S]*<\/template>/.exec(src) || [''])[0];
const style = stripComments((/<style[\s\S]*<\/style>/.exec(readerRaw) || [''])[0]);

section('1. B2 放大便签可编辑：正文用 textarea 绑 note.content');
ok(/<textarea[\s\S]*?v-model="note\.content"/.test(tpl), '★ 正文 textarea v-model 绑 note.content（与卡片同一响应式对象，天然同步）');
ok(/<textarea/.test(tpl), '★ 浮窗内有 textarea（推翻 beta362「不放 textarea」的旧只读决策）');
ok(/@blur="[^"]+"/.test(tpl), '★ textarea 失焦触发保存/收尾（flush → emit save，单一写入点）');
ok(/defineEmits\(\[[^\]]*'save'/.test(src), '★ 组件 emit save 事件，把保存交回宿主（宿主调 saveNote）');
ok(/<textarea[\s\S]*?:placeholder/.test(tpl) || /placeholder/.test(tpl), '空便签用 textarea placeholder 兜底（不再是只读 div 的占位文字）');

section('2. B2 滚动保留：textarea 限高且自身可滚');
const nrBody = rule(style, 'nr-body');
ok(/max-height:\s*\d+vh/.test(nrBody), '★ .nr-body 保留 max-height 限高（长便签不撑破浮窗）');
ok(/overflow-y:\s*auto/.test(nrBody), '★ .nr-body 保留 overflow-y:auto（长便签内部滚动）');
ok(/white-space:\s*pre-wrap/.test(nrBody), '保留 pre-wrap（便签换行即排版）');

section('3. B1 去掉重复关闭按钮');
const footTemplates = [...tpl.matchAll(/<template\s+#foot[\s\S]*?<\/template>/g)].map((m) => m[0]);
ok(footTemplates.length === 0, '★ 不再有 #foot 模板里的第二个「关闭」按钮（Modal 头部 × / 遮罩双击 / Esc 已足够关闭）');
ok(!/common\.close/.test(tpl), '★ 浮窗模板内不再出现 common.close 关闭按钮文案');

section('4. 宿主接住 save 事件，复用既有 saveNote（no-duplicate-code）');
const board = stripComments(read('src/components/home/NotesBoard.vue'));
ok(/<NoteReader[\s\S]*?@save="saveNote/.test(board), '★ 宿主把 NoteReader 的 @save 接到既有 saveNote（不另写保存逻辑）');

done();
