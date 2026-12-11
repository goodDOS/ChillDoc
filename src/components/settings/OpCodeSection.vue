<template>
  <div class="card sec">
    <h3>{{ t('settings.opSectionTitle') }}</h3>
    <p class="dim" style="margin-bottom: 10px">{{ t('settings.opSectionDesc') }}</p>

    <!-- ★ Beta.352 条目化 ★ 掩码徽标 + 单一「重置/设置」按钮，编辑动作收进弹窗。
         「更换」入口取消（用户拍板：更换与重置本质一样，合并为重置）。 -->
    <div class="sec-status">
      <div class="op-mask" :class="st.has ? 'set' : 'unset'">{{ st.has ? mask : t('settings.opNotSet') }}</div>
      <div class="op-actions">
        <button class="btn" :disabled="busy" @click="openDialog">
          {{ st.has ? t('settings.opReset') : t('settings.opSet') }}
        </button>
      </div>
    </div>
    <p class="dim op-mask-tip">{{ t('settings.opMaskTip') }}</p>
    <p class="dim" v-if="st.has && !hasWay" style="color: var(--warn)">
      {{ t('settings.opNoWayToReset') }}
    </p>

    <!-- 关键区分：加密口令 ≠ 操作码。放同一张卡里用户极易以为它们是一回事，
         从而把加密口令改成 8 位码 —— 那会让 AES 密钥空间塌掉。 -->
    <p class="op-note">{{ t('settings.opEncryptNote') }}</p>

    <!-- 删除验证策略（从「数据储存」整卡移入）。
         它是「操作码验证」的一个开关，与操作码同卡才讲得通；
         留在只管路径/备份的数据页，用户会去错栏目找「要不要验码」。 -->
    <div class="op-delverify">
      <h4>{{ t('settings.delVerifyTitle') }}</h4>
      <p class="dim">{{ t('settings.delVerifyDesc') }}</p>
      <label class="field-label op-switch-row">
        <span class="switch" :class="{ on: delSkipAuth }">
          <input type="checkbox" v-model="delSkipAuth" />
          <span class="ball"></span>
        </span>
        <span>{{ t('settings.delSkipAuth') }}</span>
      </label>
    </div>

    <!-- ★ CloseBook.403：重置/设置弹窗已全局化到 App.vue 顶层（不再嵌在本卡片内，
         否则 fixed 遮罩被祖先 containing block 困住）。这里只通过 openOpcodeReset 发起。 -->
  </div>
</template>

<script setup>
import { reactive, ref, computed, onMounted } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { toastOk, toastInfo, toastErr } from '../../feedback';
import { openOpcodeReset } from '../../composables/useGlobalDialogs';
import { t } from '../../i18n';

/* 当前账号的操作码状态：has / mask / canResetByPwd / canResetByAnswers / canSet */
const st = reactive({ has: false, mask: '', canResetByPwd: false, canResetByAnswers: false });
const mask = computed(() => st.mask || '');

const busy = ref(false);

/* 「忘记码」后的重置出路只有密码 / 安全问答两条。
   ★ 不含 st.has ★ 有码时走弹窗重置；早期把 st.has 也算进来，hasWay 恒真，
   opNoWayToReset 提示永远不显示，还把一个点不通的重置入口摆在无出路的账号面前。 */
const hasWay = computed(() => st.canResetByPwd || st.canResetByAnswers);

/* ---------- 删除验证开关（从数据储存整卡移入，全站唯一实现） ----------
 * 读写口径与 DataSection 原先完全一致：setSetting 持久化 + 同步 store.settings，
 * 后者供 useGuard.requireOpCode 判断「5 分钟内免重复输入」时即时读取。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 举一反三：删除验证开关改为可写 computed（同 RunlogSection）：
 * 旧实现 ref 本地拷贝 + saveDelSkip 只同步本页，切账户后 store.settings 被整体替换时开关会显示旧值。
 * 改为读写单一事实源 store.settings；保留原有开/关 toast 语义（移到 setter 成功回调）。 */
const delSkipAuth = computed({
  get: () => !!(store.settings && store.settings['security.deleteSkipAuth']),
  set: v => {
    const on = !!v;
    A.setSetting({ k: 'security.deleteSkipAuth', v: on })
      .then(() => {
        if (!store.settings) store.settings = {};
        store.settings['security.deleteSkipAuth'] = on;
        toastInfo(on ? t('settings.delSkipOn') : t('settings.delSkipOff'));
      })
      .catch(e => toastErr(e, t('common.saveFailed')));
  }
});

async function load() {
  try {
    const s = await A.opcodeStatus();
    Object.assign(st, s || {});
  } catch (e) {
    /* 状态查不到不影响设置动作；出错时按「未设置」呈现，用户点了会走首次设置分支 */
  }
}

/** 打开全局重置/设置弹窗：已有码 → 重置（身份验证）；无码 → 首次设置。
 *  ★ CloseBook.403：浮窗本体在 App.vue 顶层，这里只发起；done 回调由 composable
 *  在成功后调起（关窗由 App 统一做，不再有本地 dialog ref）。 */
function openDialog() {
  openOpcodeReset({ mode: st.has ? 'reset' : 'set', context: 'settings', onDone: onDialogDone });
}

/** 弹窗「我已抄下」后回调：刷新状态徽标并按语义提示 */
async function onDialogDone() {
  const wasSet = st.has; // load() 之后 st.has 恒为 true，提示语义要在刷新前取
  await load();
  toastOk(wasSet ? t('settings.opChanged') : t('settings.opSetDone'));
}

onMounted(load);
</script>

<style scoped>
/* ── 状态区（Beta.349 结构 + Beta.352 条目化）──
   .sec-status 沿用其它设置分区的 flex + 10px 节奏（AccountSecuritySection 同源），
   只补「掩码左、按钮右」的分栏；不另起一套间距，避免各页面各写一套。 */
.sec-status {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
  flex-wrap: wrap;
}
/* 8 位定长码是视觉主角：等宽 + 大字 + 字距，便于逐字符核对。
   未设置态不是码，退回界面字体与次要色，避免被误读成「已有一串码」。 */
.op-mask {
  font-family: var(--font-mono);
  font-size: 22px;
  letter-spacing: var(--tracking-code);
  color: var(--text);
  user-select: all;
}
.op-mask.set {
  font-weight: var(--fw-semibold);
}
.op-mask.unset {
  font-family: var(--font-ui);
  font-size: 13px;
  letter-spacing: 0;
  color: var(--text-3);
}
.op-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.op-mask-tip {
  margin-top: 8px;
}
/* 开关行复用全站唯一 .switch（components.css），这里只排文字与开关的间距，
   绝不重定义 .switch / .ball —— scoped 特指度更高会静默压过全局单一来源。 */
.op-switch-row {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.op-note {
  font-size: var(--fs-sm);
  line-height: 1.6;
  color: var(--text-2);
  background: var(--surface-2);
  border-left: 3px solid var(--warn);
  border-radius: 0 8px 8px 0;
  padding: 10px 12px;
  margin: 12px 0 0;
}
/* 删除验证子板块：与条目区同一套分隔节奏，
   不新增卡片边框，避免卡片套卡片（settings-card-gap 的同一类坑）。 */
.op-delverify {
  margin-top: 16px;
  border-top: 1px dashed var(--border);
  padding-top: 16px;
}
.op-delverify h4 {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: var(--fw-semibold);
}
.op-delverify .dim {
  margin: 0 0 8px;
}
</style>
