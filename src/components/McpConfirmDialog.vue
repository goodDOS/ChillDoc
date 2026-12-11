<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建：MCP 删除确认框（人在应用内点头，AI 才删得掉） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 删除确认用 alertdialog，破坏性操作语义明确 -->
  <Modal
    v-if="req"
    :title="t('tools.mcpConfirmTitle')"
    icon="warn"
    danger
    role="alertdialog"
    :aria-label="t('tools.mcpConfirmTitle')"
    max-width="460px"
    :closable="false"
    @close="answer(false)"
  >
    <template #default="{ requestClose }">
      <div class="mc-body">
        <!-- 谁要删：接入方程序 + 模型（与浮窗、设置页同一来源，见 services/mcp-peer.js） -->
        <div class="mc-row">
          <span class="mc-k">{{ t('tools.mcpConfirmWhere') }}</span>
          <span class="mc-v" dir="ltr">{{ req.peer || t('tools.mcpPeerUnset') }}</span>
        </div>
        <div class="mc-row">
          <span class="mc-k">{{ t('tools.mcpConfirmModel') }}</span>
          <span class="mc-v" dir="ltr">{{ req.model || t('tools.mcpPeerUnset') }}</span>
        </div>
        <!-- 删什么：对象类型 + 标题。标题由主进程从库里读，不接受 AI 自述 ——
             模型可以说「这是一篇测试文档」，人看到的必须是库里那篇的真名。 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 修正 Beta.455 遗留：template 内误写成 JS 注释会被当文本渲染。
        同时把被删对象标为 group，AI 快照能读出「这是要删的那一条」 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 被删对象整块高亮：标题来自主进程读库，不接受 AI 自述 -->
        <div class="mc-target" role="group" :aria-label="t('tools.mcpEntity_' + req.entity) + '：' + (req.title || t('tools.mcpTargetGone'))">
          <span class="mc-tag">{{ t('tools.mcpEntity_' + req.entity) }}</span>
          <span class="mc-title" :class="{ gone: !req.found }">{{ req.title || t('tools.mcpTargetGone') }}</span>
        </div>
        <div class="mc-tool" dir="ltr">{{ req.tool }}</div>
        <div class="mc-note">{{ t('tools.mcpConfirmNeed') }}</div>
      </div>
      <div class="modal-foot">
        <!-- 两个按钮都先走 requestClose 播退场动画，动画完再回执（Beta.299 的时序约定）：
             结果存进 pending 局部变量，close 回调里统一 read。 -->
        <button class="btn" type="button" :data-mcp-id="'mcp-confirm-deny'" @click="(pending = false), requestClose()">
          {{ t('tools.mcpConfirmDeny') }}
        </button>
        <button
          class="btn btn-danger"
          type="button"
          :data-mcp-id="'mcp-confirm-allow'"
          @click="(pending = true), requestClose()"
        >
          {{ t('tools.mcpConfirmOk') }}
        </button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import Modal from './Modal.vue';
import { t } from '../i18n';
import { toastInfo } from '../feedback';
import { A } from '../api';

/* 当前待确认的请求（同一时刻只显示一条；多条排队时主进程侧仍有 8 条上限） */
const req = ref(null);
/* 本次点击的结果：true=允许 / false=拒绝。取消（× / 遮罩）恒为拒绝 */
let pending = false;
/* 组件卸载时注销监听（App.vue 常驻挂载，这里仍要成对，防热重载重复订阅） */
let off = null;

/** 回执并清空：只回 approved 布尔值，票据由主进程自己签 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 回执：只回 requestId + 布尔值，票据由主进程自己签 */
function answer(approved) {
  const cur = req.value;
  req.value = null;
  pending = false;
  if (!cur) return;
  try {
    A.confirmResult(cur.requestId, !!approved);
  } catch (e) {}
  toastInfo(approved ? t('tools.mcpConfirmLog', { tool: cur.tool }) : t('tools.mcpConfirmDenyLog', { tool: cur.tool }));
}

/* 模块级只有一个 Modal：新请求到达时若已有一条在显示，先按拒绝收掉旧的，
   再显示新的 —— 绝不让两个人看着同一条确认框点出两种结果。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 收到确认请求：先按拒绝收掉旧的，再显示新的 */
function onRequest(d) {
  if (!d || !d.requestId) return;
  if (req.value) answer(false);
  pending = false;
  req.value = {
    requestId: String(d.requestId),
    tool: String(d.tool || ''),
    entity: String(d.entity || ''),
    id: String(d.id == null ? '' : d.id),
    title: String(d.title || ''),
    found: !!d.found,
    peer: String(d.peer || ''),
    model: String(d.model || '')
  };
}

onMounted(() => {
  if (A.onConfirmRequest) off = A.onConfirmRequest(onRequest);
});
onBeforeUnmount(() => {
  if (typeof off === 'function') off();
});
</script>

<style scoped>
.mc-body {
  font-size: var(--fs-base);
  color: var(--text-2);
  line-height: 1.7;
}
.mc-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
}
.mc-k {
  color: var(--text-3);
  flex: none;
  min-width: 64px;
}
.mc-v {
  color: var(--text);
  word-break: break-all;
}
/* 被删对象：整块高亮，一眼看清「就是这一条」 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 对象块样式（走主题 token） */
.mc-target {
  margin: 12px 0 6px;
  padding: 10px 12px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--surface-2);
  display: flex;
  gap: 10px;
  align-items: baseline;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 截图实证：flex 子项默认 min-width:auto 会让长对象名撑破容器被裁。
   显式 min-width:0 告诉它「可以缩」，配合 word-break 才真正换行。 */
.mc-tag {
  flex: none;
  font-size: var(--fs-sm);
  color: var(--text-3);
}
.mc-title {
  color: var(--text);
  font-weight: var(--fw-semibold);
  word-break: break-word;
  min-width: 0;
}
.mc-title.gone {
  color: var(--text-3);
  font-weight: var(--fw-normal);
  font-style: italic;
}
.mc-tool {
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--text-3);
}
.mc-note {
  margin-top: 10px;
  color: var(--text-3);
  font-size: var(--fs-sm);
}
</style>
