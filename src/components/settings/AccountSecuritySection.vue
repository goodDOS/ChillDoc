<template>
  <div class="card sec">
    <h3>{{ t('settings.acctSecurityTitle') }}</h3>

    <!-- ★ Beta.352 条目化（用户拍板：条目行 + 弹窗编辑）★
         修改密码 / 安全问答 / 忘记密码三项各自成为一行条目（名称 + 状态 + 编辑按钮），
         表单收进对应弹窗 —— 页面不再平铺长表单，与操作码板块同节奏。
         原「板块化（Beta.349）」的三段 h4 平铺结构由条目行替代。 -->
    <div class="as-item">
      <div class="as-item-main">
        <span class="as-name">{{ t('settings.changePwdTitle') }}</span>
        <span class="as-desc dim">{{ t('settings.changePwdDesc') }}</span>
      </div>
      <button class="btn btn-sm" @click="openPassword()">{{ t('common.edit') }}</button>
    </div>

    <div class="as-item">
      <div class="as-item-main">
        <span class="as-name">{{ t('settings.qaTitle') }}</span>
        <span class="as-desc dim">{{ t('settings.qaDesc') }}</span>
        <span class="badge" :class="hasSec ? 'ok' : 'warn'">{{ hasSec ? t('settings.qaSet') : t('settings.qaUnset') }}</span>
      </div>
      <button class="btn btn-sm" @click="openQa({ onDone: loadHasSec })">{{ t('common.edit') }}</button>
    </div>

    <p class="dim as-forgot">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
      {{ t('settings.forgotPwd') }}<a @click="openRecover()" v-agent-click :aria-label="t('settings.recoverByQA')">{{ t('settings.recoverByQA') }}</a>
    </p>

    <!-- ★ CloseBook.403：改密码 / 安全问答 / 找回密码三个弹窗已全局化到 App.vue 顶层
         （不再嵌在本卡片内，否则 fixed 遮罩被祖先 containing block 困住）。
         这里只通过 composable 发起；问答成功后仍需 loadHasSec 刷新徽标。 -->
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { openPassword, openQa, openRecover } from '../../composables/useGlobalDialogs';
import { t } from '../../i18n';

/* ★ CloseBook.403：条目容器只管「发起哪个全局浮窗」，表单动作在浮窗组件里，
 * 浮窗渲染统一在 App.vue 顶层（useGlobalDialogs 单一来源）。
 * 本文件不再持有任何 Dialog 实例，也不再出现 changePassword / setSecurity 调用点。 */
const hasSec = ref(false);

async function loadHasSec() {
  try {
    hasSec.value = !!(store.user && (await A.hasSecurity({ userId: store.user.id })));
  } catch (e) {
    hasSec.value = false;
  }
}

onMounted(loadHasSec);
</script>

<style scoped>
/* 条目行：与操作码板块 .sec-status 同一 flex + 10px 节奏（styles 各分区同源），
   只补「名称/说明左、编辑按钮右」的分栏，不另起一套间距。 */
.as-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
  border-bottom: 1px dashed var(--border);
  padding-bottom: 12px;
}
.as-item-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.as-name {
  font-size: 13px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.as-desc {
  font-size: 12px;
}
.as-forgot {
  margin-top: 12px;
}
.as-forgot a {
  color: var(--accent);
  cursor: pointer;
}
</style>
