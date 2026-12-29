<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 便签去提醒时间文字/去放大按钮（点空白处放大）、闹钟图标按三态区分 -->
<template>
  <div class="nb-root">
    <div class="section-title">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M4 4h16v12H8l-4 4V4Z" />
      </svg>
      {{ t('home.notesBoard') }}
    </div>
    <div class="notes">
      <!-- 点卡片空白处 → 放大浮窗阅读（Beta.362，用户原话「可以点开浮窗阅读信息（放大版便签）」）。
           卡内的 textarea / 闹钟 / 色点 / 删除都 @click.stop，不会误触发。
           Enter / Space 同样可开（键盘用户），因为整张卡是可聚焦的 role="button"。 -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 便签卡挂 data-ctx-note-id：全局右键监听据此走自绘便签菜单（剪切/复制/粘贴/全选/删除便签），不再弹系统原生菜单 -->
      <div class="note-card" v-for="n in notes" :key="n.id" :data-ctx-note-id="n.id" :style="{ background: n.color }" tabindex="0" role="button" :aria-label="t('home.noteExpand')" @click="openReader(n)" @keydown.enter.prevent="openReader(n)" @keydown.space.prevent="openReader(n)">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 便签 textarea 挂 data-ctx-note-id 让全局监听接管右键（否则原生 textarea 落入 useContextMenu 的「原生输入框保留系统菜单」分支） -->
        <textarea v-model="n.content" maxlength="2000" :data-ctx-note-id="n.id" :placeholder="t('home.notePlaceholder')" :disabled="!store.writable" @blur="saveNote(n)" @click.stop @keydown.stop spellcheck="false" :aria-label="t('home.notePlaceholder')"></textarea>
        <div class="note-foot" @click.stop>
          <!-- ★ Beta.408 需求②：便签不再显示「日程时间」文字（原提醒时间 note-remind-at 已删），
               也不再有独立放大按钮（原 note-expand 已删，改回点卡片空白处放大）。
               底栏只留：左组 = 闹钟按钮（三态图标，见下），右组 = 色点 · 删除。
               整卡 role=button + @click 打开放大浮窗，点卡片留白即可放大。 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「便签要显示创建日期」：底栏左组闹钟后补创建日期（dateOnly） -->
          <div class="note-lead">
            <button
              type="button"
              class="note-remind-btn"
              :class="remindClass(n)"
              :disabled="!store.writable"
              :aria-label="remindOf(n) ? remindTitle(n) : t('post.remindTitle')"
              :title="remindOf(n) ? remindTitle(n) : t('post.remindTitle')"
              @click.stop="openRemind(n)"
            >
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 已设提醒改用 PhaseIcon（闹钟 + 独立徽章），不再把装饰画进闹钟画布 -->
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 未设置也走 PhaseIcon（phase='none'，灰空心）：四态同源，便签卡不再单独渲染一枚库图标（尺寸统一 14） -->
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 传 paper：便签卡固定浅纸底，四态色继承按钮固定墨色而非主题 token（深色主题下 --text 变浅白会看不见） -->
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 注入 --paper=n.color：paper 模式实心盘反白感叹号取便签底色，不用主题 --surface -->
              <PhaseIcon :phase="remindPhase(n) || 'none'" :size="14" paper :style="{ '--paper': n.color }" />
            </button>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 便签创建日期（dateOnly） -->
            <span class="note-date" :title="t('home.noteCreated', { date: dateOnly(n.created_at) })">{{ dateOnly(n.created_at) }}</span>
          </div>
          <div class="note-actions">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「色选按钮浓缩为一个展开面板」：6 个常显色点收进一个色板按钮，点击展开小面板选色（面板沿用 .ctx-menu 皮肤） -->
            <div class="color-wrap">
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 色板按钮（点击展开/收起色板面板） -->
              <button type="button" class="note-color-btn" :disabled="!store.writable" :aria-label="t('home.noteColorPick')" :title="t('home.noteColorPick')" :aria-expanded="colorOpenId === n.id" @click.stop="toggleColor(n)">
                <span class="note-color-swatch" :style="{ background: n.color }"></span>
              </button>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 色板展开面板（6 色） -->
              <div v-if="colorOpenId === n.id" class="color-pop" role="listbox" :aria-label="t('home.noteColorPick')" @click.stop>
                <button
                  v-for="c in NOTE_COLORS"
                  :key="c"
                  type="button"
                  class="d"
                  :class="{ on: n.color === c }"
                  :style="{ background: c }"
                  :aria-label="c"
                  @click.stop="pickColor(n, c)"
                ></button>
              </div>
            </div>
            <button
              class="note-del"
              @click.stop="delNote(n)"
              :disabled="!store.writable"
              :title="t('home.noteDeleteTitle')"
              :aria-label="t('home.noteDeleteTitle')"
            >
              ✕
            </button>
          </div>
        </div>
      </div>
      <button class="note-add" @click="addNote" :disabled="!store.writable">{{ t('home.addNote') }}</button>
    </div>

    <!-- 阅读浮窗（Beta.362 放大阅读；Beta.405 改为可编辑）：点卡片空白处打开。
         @save 复用卡片同一套 saveNote（单一写入点，不另写保存逻辑）。 -->
    <NoteReader
      v-if="readerTarget"
      :note="readerTarget"
      :remind="remindOf(readerTarget)"
      @save="saveNote"
      @close="readerTarget = null"
    />

    <!-- 时间提醒（Beta.398）：一个便签一条，改期覆盖 -->
    <ReminderDialog
      v-if="remindTarget"
      entity-type="note"
      :entity-id="remindTarget.id"
      :initial="remindOf(remindTarget)"
      @saved="onRemindSaved"
      @close="remindTarget = null"
    />
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 引入事件名常量（接收日程卡「打开来源」，与 Home 同源）
import { store, bus, OPEN_NOTE_SOURCE } from '../../store';
import { run } from '../../feedback';
import { A } from '../../api';
import { requireOpCode } from '../../composables/useGuard';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 注册便签自绘右键菜单动作 */
import { registerNoteCtx } from '../../composables/useContextMenu';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · dateOnly 用于便签创建日期 */
import { localMinuteTz, localTime, dateOnly } from '../../utils/timefmt';
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 不再引入 PHASE_ICON（图标键映射只在 PhaseIcon 内使用）
import { phaseOf } from '../../utils/schedule';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 Icon 导入：未设置态改走 PhaseIcon 后，本文件已无 <Icon> 用点 */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 引入 PhaseIcon（三态图标的唯一渲染入口） */
import PhaseIcon from '../PhaseIcon.vue';
import ReminderDialog from '../ReminderDialog.vue';
import NoteReader from './NoteReader.vue';
import { t } from '../../i18n';

const notes = ref([]);
const NOTE_COLORS = ['#ffe58f', '#d3f9d8', '#d0ebff', '#ffe3e3', '#e5dbff', '#f0f0f0'];
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 当前展开色板的便签 id（null=未展开）；点色后换色并收起 */
const colorOpenId = ref(null);
function toggleColor(n) {
  if (!store.writable) return;
  colorOpenId.value = colorOpenId.value === n.id ? null : n.id;
}
function pickColor(n, c) {
  colorOpenId.value = null;
  if (store.writable) recolor(n, c);
}
/** 点空白关闭色板 */
function closeColorPop(e) {
  if (colorOpenId.value == null) return;
  if (e.target && e.target.closest && e.target.closest('.color-wrap')) return;
  colorOpenId.value = null;
}

/** 正在阅读的便签（null = 浮窗关闭）。存对象而不是 id：便签可被删除，
 *  存 id 还要处理「已删但浮窗还开着」的空档，存对象直接跟着 notes 一起失效即可。 */
const readerTarget = ref(null);
function openReader(n) {
  readerTarget.value = n;
}

/* ★ Beta.408 需求④：便签闹钟图标三态（未到/准备到/过期）。
 * nowStr 随便签列表一同刷新（挂载/全局 refresh），与 Home 的口径一致；
 * 提醒弹窗保存后广播 refresh 也会重取，相位跟着更新。 */
const nowStr = ref(localTime());
function remindPhase(n) {
  const r = remindOf(n);
  return r ? phaseOf(r.remind_at, nowStr.value) : '';
}
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · remindIcon 删除：图标键映射已收归 PhaseIcon，这里只提供相位 */
/** 三态语义色 class（颜色之外还有图标形状线索）；未设提醒时不加任何相位类 */
function remindClass(n) {
  const p = remindPhase(n);
  return p ? { ['phase-' + p]: true } : {};
}

/* ★ 时间提醒（Beta.398）★
 * 提醒数据与便签分开取：便签列表来自 notes:list（内容/颜色），提醒来自 reminders:list。
 * 不把 remind_at 塞进 notes 表 —— 那会被「便签保存」这条高频链路反复覆盖，
 * 且 fired_at 这类运行态不属于便签内容（详见 electron/db/core.js 建表处注释）。 */
const reminders = ref([]);
const remindTarget = ref(null);

function remindOf(n) {
  return reminders.value.find(r => r.entity_type === 'note' && r.entity_id === n.id) || null;
}
/** 悬停/读屏文案：把「哪天几点」说全，只给时分在跨天的提醒上会误导 */
function remindTitle(n) {
  const r = remindOf(n);
  return r ? `${t('post.remindBadge')} · ${localMinuteTz(r.remind_at)}` : t('post.remindTitle');
}
function openRemind(n) {
  if (!store.writable) return;
  remindTarget.value = n;
}
function onRemindSaved(list) {
  reminders.value = list || [];
  // 日程卡与首页统计都依赖提醒/便签，广播一次让它们重取
  bus.emit('refresh');
}

async function loadReminders() {
  try {
    reminders.value = (await A.reminders()) || [];
  } catch (e) {}
  // Beta.408：相位判定依赖「现在几点」，与提醒数据一同刷新（跨零点后图标态跟着走）
  nowStr.value = localTime();
}

async function load() {
  try {
    notes.value = await A.notes();
  } catch (e) {}
  await loadReminders();
}
// 便签数量计入首页「内容构成」卡（由 Home 持有 stats）。
// NotesBoard 是 Home 的子组件，自身改不到父组件的 stats，
// 故增删后必须广播 refresh 让 Home 重取统计，否则该卡计数滞后。
async function addNote() {
  await run(() => A.noteSave({ content: '', color: NOTE_COLORS[notes.value.length % NOTE_COLORS.length] }), {
    ok: t('home.noteAdded'),
    then: r => {
      notes.value = r;
      bus.emit('refresh');
    }
  });
}
async function saveNote(n) {
  await run(() => A.noteSave({ id: n.id, content: n.content, color: n.color }));
}
async function recolor(n, c) {
  n.color = c;
  await saveNote(n);
}
async function delNote(n) {
  const ok = await requireOpCode(t('home.noteDelPwd'));
  if (!ok) return;
  await run(() => A.noteDelete({ id: n.id }), {
    ok: t('home.noteDeleted'),
    then: r => {
      notes.value = r;
      bus.emit('refresh');
    }
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 注册便签自绘右键动作（cut/paste/selectAll/del）到全局右键菜单；卸载时注销 */
let unregisterNoteCtx = null;
function onNoteCtxRegister() {
  unregisterNoteCtx = registerNoteCtx({
    cut(id, sel) {
      const idNum = Number(id);
      const n = notes.value.find(x => Number(x.id) === idNum);
      if (!n || !sel) return;
      n.content = String(n.content || '').replace(sel, '');
      saveNote(n);
      A.copyText({ text: sel }).catch(() => {});
    },
    paste(id, text) {
      const idNum = Number(id);
      const n = notes.value.find(x => Number(x.id) === idNum);
      if (!n || !text) return;
      n.content = String(n.content || '') + text;
      saveNote(n);
    },
    selectAll(id) {
      const idNum = Number(id);
      const card = document.querySelector(`[data-ctx-note-id="${idNum}"]`);
      const ta = card && card.querySelector('textarea');
      if (ta) {
        ta.focus();
        ta.select();
      }
    },
    del(id) {
      const idNum = Number(id);
      const n = notes.value.find(x => Number(x.id) === idNum);
      if (n) delNote(n);
    }
  });
}
onMounted(() => {
  onNoteCtxRegister();
  load();
  document.addEventListener('pointerdown', closeColorPop, true);
});
// 订阅全局刷新（标题栏刷新按钮）：其它视图改数据后回到首页需同步
bus.on('refresh', load);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 日程卡「打开来源」→ 便签放大浮窗：按 id 定位便签后 openReader。
 * 找不到（便签已删/尚未加载）时静默：来源已不存在，不该弹一个空浮窗。 */
function openNoteSource(noteId) {
  const n = notes.value.find(x => Number(x.id) === Number(noteId));
  if (n) openReader(n);
}
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 注册「打开来源」监听（事件名常量，与 Home 同源）
bus.on(OPEN_NOTE_SOURCE, openNoteSource);
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeColorPop, true);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 卸载注销便签右键动作 */
  if (unregisterNoteCtx) { unregisterNoteCtx(); unregisterNoteCtx = null; }
  bus.off('refresh', load);
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 卸载时注销监听，不残留
  bus.off(OPEN_NOTE_SOURCE, openNoteSource);
});
</script>

<style scoped>
/* 便签板根容器：弹性列。
 * ★ Beta.405：取消 Beta.362 的「列表区吃掉剩余高度」。两列布局下卡片是内容高度，
 *   不再与日程卡强行等高，故网格与按钮都改回自然高度，「+ 便签」不再拉成巨型虚线框。 */
.nb-root {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.notes {
  display: grid;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 便签闹钟与圆点同行：最小列宽 150→180px —— 150 时卡片内宽 126px，装不下「闹钟20+6圆点97+删除16+间距」约 147px，note-foot 被 flex-wrap 折成两行（闹钟一行、圆点一行）；180 内宽 156px 容得下，底栏强制一行。 */
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  /* 行高由便签内容决定（min 130px），不再用 1fr 分配剩余高度 */
  grid-auto-rows: minmax(130px, auto);
}
/* 便签卡片始终是浅色纸底（NOTE_COLORS 全为浅色 pastel，由用户选择且随卡片持久化），
 * 不随主题翻转 —— 因此卡片内的墨色/分隔线/色点环必须固定为深色系，
 * 不能使用 --text / --border 等主题 token，否则暗色主题下会变成「浅底浅字」不可读。
 * 这里把散落的 rgba/#hex 收敛为局部命名变量，便于统一调整且自解释。 */
.note-card {
  --note-ink: #333; /* 正文墨色 */
  --note-ink-soft: rgba(0, 0, 0, 0.45); /* 日期等次要信息 */
  --note-ink-faint: rgba(0, 0, 0, 0.35); /* 删除按钮常态 */
  --note-hairline: rgba(0, 0, 0, 0.06); /* 卡片描边 */
  --note-dot-ring: rgba(0, 0, 0, 0.15); /* 取色点描边 */
  --note-danger: #c0392b; /* 删除按钮 hover */
  border-radius: var(--radius);
  padding: 10px 12px;
  min-height: 130px;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow);
  border: 1px solid var(--note-hairline);
  /* ★ Beta.362：整张卡可点开阅读浮窗，故给 hover/焦点反馈，
   *   否则用户不知道「这块能点」。只改描边与投影，不动纸底颜色。 */
  cursor: pointer;
  transition:
    box-shadow 0.16s ease,
    border-color 0.16s ease;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 便签 hover 阴影改走 --hover-shadow（cs16 等深色主题此前浅阴影不可见） */
.note-card:hover {
  box-shadow: var(--hover-shadow);
}
.note-card:focus-visible {
  outline: 2px solid rgba(0, 0, 0, 0.5);
  outline-offset: 2px;
}
/* 卡内可操作控件各自恢复对应指针，否则在闹钟/删除上也会显示「整张卡可点」的手型 */
.note-remind-btn,
.note-del,
.d {
  cursor: pointer;
}
.note-card textarea {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  resize: none;
  font-size: 13px;
  line-height: 1.6;
  color: var(--note-ink);
  cursor: text;
}
.note-foot {
  /* ★ Beta.362：底栏回到「一行两组」，与用户截图的要求一致 ——
   *   左组 = 日期 + 闹钟 + （已设时）提醒时间，右组 = 色点 + 删除。
   *   旧版是纵向两行（日期一行、控件一行），用户明确要求把提醒并回日期那一行；
   *   参考图的错乱其实来自「每个元素都占独立行」，并回来后反而更省高度。
   *   空间不够时允许换行（flex-wrap），但默认排成一行。 */
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 6px;
  padding-top: 6px;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 便签闹钟与圆点同行：去掉 flex-wrap，底栏强制一行；配合 grid 最小列宽 180px 保证放得下，闹钟与色点不再折成两行。 */
  border-top: 1px solid var(--note-hairline);
}
/* 左组：Beta.408 起只剩闹钟按钮一个动作入口（日期与提醒时间文字已删）。 */
.note-lead {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 0 1 auto;
}
/* 提醒入口按钮：20px 见方，与色点同尺度，不撑高卡片。
   :focus-visible 必须可见（无障碍），但不能用主题环 —— 纸底是固定的浅色。 */
.note-remind-btn {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 4px;
  color: var(--note-ink-faint);
  cursor: pointer;
}
.note-remind-btn:hover {
  color: var(--note-ink);
  background: rgba(0, 0, 0, 0.06);
}
/* Beta.408 需求④：已设提醒三态色。纸底固定浅色，故用固定深色系（理由见 .note-card 注释）：
   准备到=琥珀（快到）、过期=红（已过）、未到=常规墨色（还早，不特别强调）。
   颜色之外，图标形状也不同（alarm/warn/clock），色盲可辨。 */
.note-remind-btn.phase-soon {
  color: #8a6d00;
}
.note-remind-btn.phase-overdue {
  color: var(--note-danger);
}
.note-remind-btn.phase-future {
  color: var(--note-ink-soft);
}
.note-remind-btn:focus-visible {
  outline: 2px solid rgba(0, 0, 0, 0.55);
  outline-offset: 1px;
}
.note-remind-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.note-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  /* 右组：色点 + 删除。margin-left:auto 保证它始终贴在右缘 ——
   * 左组（日期 + 提醒）长短不一时，色点不会跟着左右漂移。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 便签闹钟与圆点同行：去掉 flex-wrap，右组不换行 */
  margin-left: auto;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 色点收进色板按钮 + 弹出面板（原 .dots 六色点常显已改为点按钮展开） */
.color-wrap {
  position: relative;
  display: inline-flex;
}
.note-color-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(0, 0, 0, 0.16);
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.5);
  cursor: pointer;
}
.note-color-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 色板面板皮肤 */
.color-pop {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  z-index: var(--z-dropdown);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 8px;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-lg);
}
.note-color-swatch {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid var(--note-dot-ring);
}
/* 展开色板里的色点：沿用 .d 但加在面板内，尺寸不变 */
.color-pop .d.on {
  outline: 1.5px solid var(--text);
  outline-offset: 1px;
}
/* 便签创建日期（底栏左组，闹钟按钮后） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 便签创建日期样式 */
.note-date {
  font-size: 10px;
  color: var(--note-ink-soft);
  white-space: nowrap;
}
/* 删除按钮在右组末尾：颜色点之后，靠 margin-left 与色点拉开一点距离 */
.note-del {
  margin-left: 2px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--note-ink-faint);
  font-size: 12px;
  /* 触摸目标下限 44px 做不到（卡片只有 130px 高），但至少给到 20px 见方并留内距，
   * 与提醒按钮同尺度，避免两个 12px 的小控件挨太近误点。 */
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 4px;
}
.d {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  cursor: pointer;
  border: 1px solid var(--note-dot-ring);
}
.d.disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.note-del:hover {
  color: var(--note-danger);
  background: rgba(0, 0, 0, 0.06);
}
.note-del:focus-visible {
  outline: 2px solid rgba(0, 0, 0, 0.55);
  outline-offset: 1px;
}
.note-del:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.note-add {
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius);
  min-height: 130px;
  background: transparent;
  cursor: pointer;
  color: var(--text-3);
  font-size: 13px;
}
.note-add:hover {
  color: var(--accent);
  border-color: var(--accent);
}
</style>
