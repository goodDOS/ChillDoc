<template>
  <Modal :title="t('post.remindTitle')" icon="clock" max-width="420px" @close="$emit('close')">
    <template #default="{ requestClose }">
      <div class="rm">
        <label class="rm-row">
          <span class="rm-label">{{ t('post.remindAt') }}</span>
          <div class="rm-pick">
            <!-- 复用既有 DatePicker（全站唯一日期选择器），只到日 -->
            <DatePicker v-model="date" :placeholder="t('post.remindAt')" />
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 原生 time 的输入框可染色，但弹出的时间滚轮由 Chromium 绘制、主题管不到（截图实证）；改自建 TimePicker，复用 DatePicker 已验证的弹出机制 -->
            <TimePicker v-model="time" :aria-label="t('post.remindAt')" />
          </div>
        </label>
        <label class="rm-row">
          <span class="rm-label">{{ t('post.remindNote') }}</span>
          <input class="input rm-note" type="text" maxlength="200" v-model="note" :placeholder="t('post.remindNote')" />
        </label>
        <p class="rm-hint" v-if="date && time">{{ preview }}</p>
      </div>
    </template>
    <template #foot="{ requestClose }">
      <!-- 有提醒时才给「清除」：没有提醒时这个按钮点下去等于无事发生，摆着只是噪音 -->
      <button v-if="initial && initial.id" type="button" class="btn rm-clear" @click="onClear(requestClose)">
        {{ t('post.remindClear') }}
      </button>
      <!-- showOpen 只由日程卡弹窗传：文档页/便签页的提醒弹窗不显示它（那里本来就在来源文档上） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 新增「打开来源」入口：日程卡点行进编辑而非直接跳转，跳文档的能力挪到这里显式触发 -->
      <button v-if="showOpen && initial && initial.id" type="button" class="btn rm-open-source" @click="$emit('open-source')">
        {{ t('post.remindOpenSource') }}
      </button>
      <div class="spacer"></div>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="onSave(requestClose)">
        {{ t('common.save') }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
/**
 * 时间提醒弹窗（Beta.398）。
 *
 * 【为什么一个实体只一条】
 *   用户要的是「这个文档/便签何时提醒我」，不是待办清单。一条的交互最省：
 *   定好时间保存即可，改期就是再点一次覆盖。数据层也因此按
 *   (entity_type, entity_id) 做 upsert，而不是插入。
 *
 * 【为什么改期要清 fired_at】
 *   弹过一次后再改到明天，若不清 fired_at，「已触发」标记还在 → 明天不会响，
 *   而且界面上看不出任何异常。清空由 db.saveReminder 负责（唯一落库处）。
 *
 * 【时间怎么存】
 *   日期 + 时间在渲染层拼成 'YYYY-MM-DD HH:MM:SS' 本地串，主进程只做格式校验。
 *   不在渲染层存带时区的 ISO 串 —— 全站口径是「库里存本地墙钟时间，
 *   展示层再加时区标注」（timefmt.js 头部注释）。
 *
 * 【为什么「清除」也要先验操作码】
 *   reminders:delete 是 guarded 通道（删除类铁律，后端强制）。票据只能由
 *   OpCodeGate 弹窗经 opcode:verify 取得，故渲染层必须先弹框：
 *   少了这一步，用户点「清除提醒」只会看到一句「操作失败」，
 *   既不知道为什么、也没有任何地方能输码 —— Beta.362 前就是这个状态。
 */
import { ref, computed } from 'vue';
import Modal from './Modal.vue';
import DatePicker from './DatePicker.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 引入自建时间选择器，替掉原生 <input type="time"> */
import TimePicker from './TimePicker.vue';
import { A } from '../api';
import { run } from '../feedback';
import { requireOpCode } from '../composables/useGuard';
import { t } from '../i18n';
import { dateOnly, localDate, localMinuteTz, localTime, minuteOf } from '../utils/timefmt';

const props = defineProps({
  entityType: { type: String, default: 'post' },
  entityId: { type: [Number, String], default: 0 },
  /* 已存在的提醒（没有则 null）：用来预填与决定「清除」按钮出不出 */
  initial: { type: Object, default: null },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · showOpen 控制「打开来源」按钮：仅日程卡点行进编辑的场景需要，文档/便签页不传 */
  showOpen: { type: Boolean, default: false }
});
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · emits 新增 open-source：日程卡弹窗里显式跳到来源文档/便签 */
const emit = defineEmits(['saved', 'close', 'open-source']);

/* 默认值 =「现在 + 1 分钟」：不默认整点、不默认当前分钟，避免用户点了保存
 * 才发现提醒时间已经过去了。两个分量都走 timefmt，不在组件里内联 pad/slice。 */
const now = new Date();
const fallbackDate = localDate(now);
const fallbackTime = localTime(new Date(now.getTime() + 60000)).slice(11, 16);

const initialAt = String((props.initial && props.initial.remind_at) || '');
const date = ref(initialAt ? dateOnly(initialAt) : fallbackDate);
const time = ref(initialAt ? minuteOf(initialAt) : fallbackTime);
const note = ref((props.initial && props.initial.note) || '');
const busy = ref(false);

/* 预览用 localMinuteTz：与全站其余时间展示同一口径，带上「(UTC+8)」时区标注 ——
 * 用户在这里核对的就是本地时间，不带时区标注会让人怀疑自己选的是哪个时区。
 * 不用 withTz：那只追加标注、不处理解析失败；localMinuteTz 对非法值返回空串，
 * 日期/时间半填时不会渲染出 "Invalid Date"。 */
const preview = computed(() => {
  if (!date.value || !time.value) return '';
  return localMinuteTz(`${date.value} ${time.value}:00`);
});

async function onSave(requestClose) {
  if (busy.value) return;
  /* 日期或时间缺一个就不提交：宁可不存，也不要存一个「今天 00:00」这种猜出来的时间。
   * 提示走 run 的 err 选项（同一套 toastErr 链路），不自己拼 toast。 */
  if (!date.value || !time.value) {
    run(
      () => {
        const e = new Error('errKey:post.errRemindTime');
        e.errKey = 'post.errRemindTime';
        throw e;
      },
      { err: t('post.errRemindTime') }
    );
    return;
  }
  busy.value = true;
  const remindAt = `${date.value} ${time.value}:00`;
  const r = await run(
    () =>
      A.reminderSave({
        entityType: props.entityType,
        entityId: Number(props.entityId),
        remindAt,
        note: note.value
      }),
    { ok: t('post.remindSaved') }
  );
  busy.value = false;
  if (r !== undefined) {
    emit('saved', r);
    requestClose();
  }
}

async function onClear(requestClose) {
  if (!props.initial || !props.initial.id) return;
  /* ★ Beta.362：清除提醒必须**先在这里验操作码**（用户原话「删除提醒功能不完善」）。
   *
   * 主进程的 reminders:delete 是 guarded 通道：没有票据就直接抛 OP_NEED_CODE。
   * 但渲染层此前没有弹验密框 —— 用户点「清除提醒」得到的是一个「操作失败」的报错，
   * 既不知道要输什么码，也没有任何入口去输。症状就是「点了删不掉」。
   *
   * 为什么不能靠主进程那句报错兜底：票据只有 opcode:verify 成功后才写进 preload，
   * 而 opcode:verify 只能由 OpCodeGate 弹窗触发。没有前端这一句 requireOpCode，
   * 就永远没有票据，也就永远删不掉 —— 这是「功能不完善」的根因，不是偶发失败。
   *
   * 与 notes:delete / post:delete 的删除口径一致：破坏性操作先验码再执行。 */
  if (!props.initial.id || busy.value) return;
  const passed = await requireOpCode(t('post.remindClearPwd'), {
    title: t('settings.delVerifyTitle'),
    action: t('post.remindClear')
  });
  if (!passed) return;
  const r = await run(() => A.reminderDelete({ id: props.initial.id }), { ok: t('post.remindCleared') });
  if (r !== undefined) {
    emit('saved', r);
    requestClose();
  }
}
</script>

<style scoped>
.rm {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.rm-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rm-label {
  font-size: var(--fs-sm);
  color: var(--text-2);
}
/* 日期 + 时间一行：时间框定宽，日期框吃掉剩余宽度（窄弹窗下仍不挤） */
.rm-pick {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 112px;
  gap: 8px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 原生 .rm-time 样式整块删除：时间控件改由 TimePicker 自绘，配色/尺寸走组件内主题 token */
.rm-note {
  width: 100%;
  box-sizing: border-box;
}
.rm-hint {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.rm-clear {
  color: var(--danger);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 「打开来源」按钮样式：与清除按钮同为幽灵按钮，不抢主按钮视觉 */
.rm-open-source {
  color: var(--text-2);
}
.rm-open-source:hover {
  color: var(--accent);
}
</style>
