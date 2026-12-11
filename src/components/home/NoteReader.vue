<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 放大便签改为可编辑(textarea绑note.content)+限高滚动，删掉与头部×重复的footer关闭按钮 -->
<template>
  <!-- ★ 复用 Modal 而不是自造浮层（no-duplicate-code）：
       Modal 已带遮罩模糊、遮罩双击关闭、退场动画、Esc 关闭、焦点回收，
       自造一份等于把这些都要重写一遍，且日后改退场时序会漏这处。 -->
  <Modal :title="t('home.noteReaderTitle')" icon="message" max-width="640px" @close="onClose">
    <template #default>
      <!-- 变量挂在 .nr 根上：正文区与后续元素都继承，不必逐个透传 -->
      <div class="nr" :style="{ '--note-bg': note.color }">
        <!-- ★ Beta.405：放大态改为可编辑。用户原话「放大的便签应当同样可编辑，有滚动」。
             textarea 直接 v-model 绑 note.content —— 与卡片 textarea 是同一个响应式对象的
             同一字段，天然同步、不会各持一份；浮窗是遮罩态，卡片 textarea 此时不可见、不会
             并发 blur，故 beta362「双编辑竞态」的旧担忧不再成立（需求已变）。
             失焦即 emit('save') 交回宿主 saveNote（单一写入点），关闭时也 flush 一次。 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
        <textarea
          class="nr-body"
          v-model="note.content"
          :placeholder="t('home.notePlaceholder')"
          @blur="flush"
          @keydown.stop
         :aria-label="t('home.notePlaceholder')"></textarea>
        <div class="nr-foot">
          <span class="nr-date">{{ dateOnly(note.created_at) }}</span>
          <span class="nr-remind" v-if="remindText">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 已设提醒改用 PhaseIcon（闹钟 + 独立徽章），与其它展示点同源 -->
            <!-- Beta.408 需求④：放大浮窗里的已设提醒也按三态换图标，与其它展示点同源 -->
            <PhaseIcon v-if="remindText" :phase="remindPhase" :size="14" />{{ remindText }}
          </span>
        </div>
      </div>
    </template>
    <!-- ★ Beta.405：删掉原 #foot 里的第二个「关闭」按钮（老问题：与 Modal 头部 × 重复）。
         关闭统一走头部 × / 遮罩双击 / Esc，由 Modal 统一提供。 -->
  </Modal>
</template>

<script setup>
/**
 * 便签阅读浮窗（Beta.362）。
 *
 * 用户原话：「可以点开浮窗阅读信息（放大版便签）」。
 * 便签卡在首页只有 150~200px 宽，长便签被 textarea 的滚动条切得七零八落，
 * 于是给出一个「只读、大字号、整段铺开」的阅读视图。
 *
 * 【★ Beta.405：浮窗改为可编辑（推翻 beta362 的「只读」决策）】
 *   用户原话「放大的便签应当同样可编辑，有滚动」。beta362 当时担心「两个 textarea 绑
 *   note.content 会双编辑竞态」，但 note 是同一个响应式对象引用，两处 v-model 绑同一
 *   字段天然同步、不会各持一份；且浮窗是遮罩态，卡片 textarea 此时不可见、不会并发 blur。
 *   故浮窗内 textarea 安全，失焦/关闭都 emit('save') 交回宿主 saveNote（单一写入点）。
 *   保存时序：input 实时改 note.content → blur / 关闭时 flush → 宿主 A.noteSave 落库。
 *
 * 【为什么提醒文字在这里也显示】
 *   便签卡上提醒时间只显示到分钟（跨天带月日）；浮窗空间足够，给出完整带时区的时间，
 *   用户核对「我到底定的是几点」时有唯一可信的一处。
 *
 * 【墨色为什么是写死的深色，而不是主题 token】
 *   纸底是 NOTE_COLORS 里的浅色 pastel（由用户选择并随卡片持久化，不随主题翻转）。
 *   dark / 蓝调黄昏这类暗主题的 --text 是浅色，配上浅色纸底就是「浅底浅字」。
 *   ⇒ 墨色集合与纸底集合一样，属于「便签这套固定材质」的一部分。
 *   ⚠ 那套墨色目前是 NotesBoard.vue 的 `.note-card` 上的**局部**变量（--note-ink 等），
 *     scoped 样式不外泄，本组件读不到 —— 故这里不能写 var(--note-ink) 却不定义它
 *     （standardize 的「无死 token」会报红，且真实渲染会拿到空值）。
 *     等这套材质再多一个消费者时，应把它提升到 themes.css 做成全局 token；
 *     现阶段只有一个消费者，按「先查重、够两处才抽」的规矩不提前抽。
 */
import { computed } from 'vue';
/* 本文件在 src/components/home/ 下，公共件都在上一级 —— 路径写 './' 会让打包
 * 在 rollup 解析阶段直接失败（Could not resolve "./Icon.vue"）。
 * lint 不查模块解析，故这类错误只有 build 能拦住，改完 import 必须跑一次 build。 */
import Modal from '../Modal.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 删除 Icon import：本文件唯一的 Icon 用点已改用 PhaseIcon，留着即未使用导入 */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 引入 PhaseIcon（三态图标的唯一渲染入口） */
import PhaseIcon from '../PhaseIcon.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 已设提醒图标按三态（未到/准备到/过期）换图标 */
import { dateOnly, localMinuteTz, localTime } from '../../utils/timefmt';
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 不再引入 PHASE_ICON（图标键映射只在 PhaseIcon 内使用）
import { phaseOf } from '../../utils/schedule';
import { t } from '../../i18n';

const props = defineProps({
  /** 便签对象：{ id, content, color, created_at } */
  note: { type: Object, required: true },
  /** 该便签的提醒记录（没有则 null）——由宿主持有，浮窗不自己拉数据 */
  remind: { type: Object, default: null }
});
const emit = defineEmits(['close', 'save']);

/** 失焦/关闭都把保存交回宿主（宿主调既有 saveNote，不在此重复一份写入逻辑）。
 *  v-model 已实时更新 note.content，这里只是通知宿主「可以落库了」。 */
function flush() {
  emit('save', props.note);
}
/** 关闭前先 flush 一次：用户可能改完直接点 × / 遮罩 / Esc 而没触发 textarea 的 blur。
 *  再 emit close，宿主把 readerTarget 置空。 */
function onClose() {
  flush();
  emit('close');
}

/** 完整时间（含时区）：与提醒弹窗预览同一口径 */
const remindText = computed(() => (props.remind ? localMinuteTz(props.remind.remind_at) : ''));
/* Beta.408 需求④：浮窗内已设提醒按三态换图标（与便签卡/日程行/文档/文档卡同源） */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 只提供相位；图标键映射与徽章定位都在 PhaseIcon */
const remindPhase = computed(() => (props.remind ? phaseOf(props.remind.remind_at, localTime()) : 'future'));
</script>

<style scoped>
.nr {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
/* 正文区继承便签自己的纸色：一眼能对上「这是哪张便签」。
 * 纸底是浅色 pastel（NOTE_COLORS），故墨色固定深色系，不用主题 token ——
 * 见文件头「墨色为什么是写死的深色」。 */
.nr-body {
  display: block;
  width: 100%;
  box-sizing: border-box;
  background: var(--note-bg, var(--surface-2));
  border: 1px solid transparent;
  border-radius: var(--radius);
  padding: 18px 20px;
  min-height: 160px;
  max-height: 52vh;
  overflow-y: auto;
  font-family: var(--font-ui);
  font-size: 16px;
  line-height: 1.85;
  color: #333;
  /* textarea 默认可拖拽调整大小，会破坏浮窗版式 —— 关掉，滚动用 overflow */
  resize: none;
  /* 保留用户敲过的换行与多余空格（便签是随手记，换行本身就是排版） */
  white-space: pre-wrap;
  word-break: break-word;
}
.nr-body:focus {
  outline: none;
  border-color: var(--accent);
}
/* 空便签占位：比正文淡一档，斜体区分「这是占位不是内容」（复用 notePlaceholder 文案） */
.nr-body::placeholder {
  color: rgba(0, 0, 0, 0.45);
  font-style: italic;
}
.nr-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: var(--fs-sm);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.nr-remind {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent);
}
</style>
