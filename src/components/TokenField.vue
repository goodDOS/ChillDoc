<template>
  <!--
    令牌显示（CloseBook.402）：全站唯一的「值 + 复制 + 重置」组合控件。

    用户原话「所有令牌显示改为这种结构」，附的示意图是：
      一个带边框的整体，左半是完整的值，右侧两个**文字**按钮，用竖线分隔，三者等高。
    改动前全站有四种长相：
      · SharePanel 访问令牌 —— 纯文本值 + 两个 .btn-icon 图标按钮（散着，不成控件）；
      · ApiSection API 令牌 —— readonly input + 两个 .btn 文字按钮（最接近，但各自独立无外框）；
      · AiCodeSection / OpCodeResetDialog 一次性新码 —— 一个 .op-code / .oc-plain 裸 div，
        连「复制」都没有，用户只能手抄 11 位码。
    同一个「把凭据交到用户手上」的动作长成四样，且两处根本没给复制入口。

    ★ 复制在这里是唯一实现（「使用同一套功能代码」）：改前 SharePanel.copyToken 与
      ApiSection.copy 各调一次 navigator.clipboard.writeText，两处一次性新码若再各写一遍
      就是第四份。组件成功后 emit('copied')、失败 emit('copy-failed', err)，
      由调用方用各自的 i18n key 给 toast —— 反馈文案不绑死在组件里。
    ★ 重置不改由组件实现：它会让所有已连接终端立刻失效，各场景的确认弹窗与
      后端调用都不同（SharePanel 走 confirm + lanRegenToken，ApiSection 走 resetToken），
      组件只 emit('refresh')，复用调用方既有实现，不绕过封装。
  -->
  <div class="token-field" :class="{ 'tf-hero': hero }">
    <div class="tf-value mono" :title="value || placeholder">{{ value || placeholder }}</div>
    <button
      class="tf-act"
      type="button"
      :aria-label="copyLabel"
      :title="copyLabel"
      @click="doCopy"
    >
      {{ copyLabel }}
    </button>
    <button
      v-if="refreshLabel"
      class="tf-act"
      type="button"
      :disabled="busy"
      :aria-label="refreshLabel"
      :title="refreshLabel"
      @click="$emit('refresh')"
    >
      {{ refreshLabel }}
    </button>
  </div>
</template>

<script setup>
/**
 * 令牌显示（受控、纯展示）。
 *
 * 为什么按钮是**文字**而不是图标：
 *   示意图给的就是文字。更重要的是这两个动作后果不同（复制无害 / 重置会让所有
 *   已连接终端失效），纯图标按钮只能靠 title 分辨，风险动作不该只靠悬停提示。
 *   文字按钮同时给 aria-label 与 title，读屏与悬停都能拿到完整语义。
 *
 * 为什么值用 div 而不是 readonly input：
 *   CloseBook.403 起值区是「定宽单行 + overflow-x:auto」——输入框宽度不变、
 *   长文在框内横向拖选（用户原话）。用 div 是为了保留 user-select:all：
 *   点一下就能整串选中，比 readonly input 的拖选更好用；overflow-x:auto 让
 *   64 位 hex 的每一位都能滚到可见处，既不折行撑高、也不省略藏位。
 *   （上一版用折行 + overflow-wrap:anywhere，框高会随令牌长度变，已废弃。）
 */
const props = defineProps({
  /** 令牌值（调用方保证已是明文；为空时显示 placeholder） */
  value: { type: String, default: '' },
  /** 空值占位符 */
  placeholder: { type: String, default: '—' },
  /** 「复制」按钮文案，调用方用 t() 求值后传入（组件内不硬编码中文） */
  copyLabel: { type: String, required: true },
  /** 「重置 / 重新生成」按钮文案；不传则只显示复制按钮（一次性新码用） */
  refreshLabel: { type: String, default: '' },
  /** 重置进行中：禁用重置按钮，避免连点换发出两个令牌 */
  busy: { type: Boolean, default: false },
  /**
   * 强调变体：用于「只显示一次、必须抄下」的操作码。
   * 这类码的长度只有 11 位，且用户此刻的核心动作就是看清并抄下来，
   * 用常规 12px 令牌字号会削弱提示；hero 只放大值区字号，结构与事件完全一致。
   */
  hero: { type: Boolean, default: false }
});
const emit = defineEmits(['copied', 'copy-failed', 'refresh']);

/** 复制：全站唯一实现。空值不复制（避免把占位符写进剪贴板）。 */
async function doCopy() {
  if (!props.value) return;
  try {
    await navigator.clipboard.writeText(props.value);
    emit('copied');
  } catch (e) {
    emit('copy-failed', e);
  }
}
</script>
