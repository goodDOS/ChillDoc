<template>
  <div class="card sec">
    <h3>{{ t('settings.acctTitle') }}</h3>
    <div class="kv">
      <div class="kv-row">
        <span>{{ t('settings.acctCurrentUser') }}</span
        ><code>{{ store.user.name }}</code>
      </div>
      <div class="kv-row">
        <span>{{ t('settings.acctUserId') }}</span
        ><code
          >{{ store.user.id
          }}<i class="seq-no">#{{ store.user.seq == null ? '—' : store.user.seq }}</i></code
        >
      </div>
      <div class="kv-row">
        <span>{{ t('settings.acctMacBound') }}</span
        ><code
          >{{ store.user.mac
          }}<i class="seq-no">#{{ store.user.seq == null ? '—' : store.user.seq }}</i></code
        >
      </div>
      <!-- 当前 IP vs 注册 IP 必须分开标：前者是「现在这台机器的地址」，后者是「注册那一刻的地址」。
           共用一个标签会让人以为表格里的值与上方一致，而老账户没有注册 IP 时就对不上。 -->
      <div class="kv-row">
        <span>{{ t('settings.acctCurIp') }}</span
        ><code class="mono">{{ store.user.ip || '—' }}</code>
      </div>
      <div class="kv-row">
        <span>{{ t('settings.acctMacLocal') }}</span
        ><code class="mono">{{ store.mac }}</code>
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 账户级可选「登录绑定本机」开关：开=换机登录被 MAC 校验拦住；关=换机只凭密码可登录。切换前验当前密码 -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 用户「解除 mac 文案存在矛盾，且说明文案位置错误」：说明从 .kv 网格外的裸 <p> 移进 .kv 作为一条独立说明行（左对齐标签列、跨列），文案改为不矛盾的表述 -->
      <div class="kv-row mac-bind-row">
        <span>
          {{ t('settings.macBindTitle') }}
          <em class="badge" :class="store.user && store.user.macBound === false ? 'warn' : 'ok'">
            {{ store.user && store.user.macBound === false ? t('settings.macBindOff') : t('settings.macBindOn') }}
          </em>
        </span>
        <span class="mac-bind-ctl">
          <button class="btn btn-sm" :disabled="macBindBusy || !store.user" @click="askToggleMacBind">
            {{ store.user && store.user.macBound === false ? t('settings.macBindEnable') : t('settings.macBindDisable') }}
          </button>
        </span>
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 说明文案独立 kv 行 -->
      <div class="kv-row mac-bind-desc-row">
        <p class="dim mac-bind-desc">{{ t('settings.macBindDesc') }}</p>
      </div>
      <div class="kv-row" v-if="macHistory && macHistory.history.length">
        <span>{{ t('settings.macHistoryTitle') }}</span>
        <code class="dim">{{ macHistory.history.map(x => x.mac).join('、') }}</code>
      </div>
      <p class="dim" v-if="macHistory && macHistory.history.length" style="margin-top: 4px">
        {{ t('settings.macHistoryHint') }}
      </p>
    </div>
    <label class="field-label">{{ t('settings.acctLocalUsers', { n: users.length }) }}</label>
    <div class="x-scroll">
      <table class="tbl">
        <thead>
          <tr>
            <th>{{ t('settings.acctColUser') }}</th>
            <th>{{ t('settings.acctColId') }}</th>
            <th>{{ t('settings.acctColIp') }}</th>
            <th>{{ t('settings.acctColRegAt') }}</th>
            <th>{{ t('settings.acctColLastLogin') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u.id" :class="{ cur: u.id === store.user.id }">
            <td>
              <b>{{ u.name }}</b>
              <span class="badge acc" v-if="u.id === store.user.id">{{ t('settings.currentTag') }}</span>
            </td>
            <td>
              <!-- ID 后紧接序号：同机多账户 MAC 与 IP 都相同，ID + 序号才是唯一身份 -->
              <code class="code">{{ u.id }}<i class="seq-no">#{{ u.seq == null ? '—' : u.seq }}</i></code>
            </td>
            <td class="dim mono">{{ u.ip || '—' }}</td>
            <td class="dim">{{ withTz(u.createdAt) }}</td>
            <td class="dim">{{ withTz(u.lastLogin) || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="dim" style="margin-top: 10px">{{ t('settings.acctSeqTip') }}</p>
    <p class="dim" style="margin-top: 6px">{{ t('settings.acctIpLegacyTip') }}</p>
    <p class="dim" style="margin-top: 6px">{{ t('settings.acctSwitchTip') }}</p>
    <!-- ★ 修改密码 / 安全问答已拆到 AccountSecuritySection.vue（账户页板块③）。
         本卡只留「账户与设备绑定」信息 —— 一张卡一个 h3，不再叠三段标题。 -->

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 切换绑定开关前弹「验证当前密码」；通过后调 users:setMacBound -->
    <VerifyPassModal
      v-if="macBindConfirm"
      :title="t('settings.macBindVerifyTitle')"
      :desc="t('settings.macBindVerifyDesc')"
      ref="verifyRef"
      @confirmed="submitMacBind"
      @close="closeMacBindConfirm"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { withTz } from '../../utils/timefmt';
import { t } from '../../i18n';
import { toastOk, errText } from '../../feedback';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 引入密码验证弹窗（切换「登录绑定本机」前验当前密码） */
import VerifyPassModal from './VerifyPassModal.vue';

/* 本机账户列表（来自索引库 accounts:list）。
 * ★ 一账户一库后，业务库里没有「用户表」 ★
 *   这里列的是**本机注册过的所有账户**，不是「文档作者集合」——
 *   两者在旧设计里是同一张表，改造后必须区分，否则会误以为「能查到别人的文档」。
 *
 * 写法沿用本目录既有惯例（SettingsNav / ThemeSection / SecuritySection）：
 * defineProps 不赋值，模板里直接用 prop 名。
 * ★ 不可写成 `const { users } = defineProps(...)` ★
 *   响应式 props 解构是 Vue 3.5 才有的能力，本项目 Vue 3.4 ——
 *   解构出来的是**快照**，换账户后 users 换了引用，模板还拿着旧的。
 */
defineProps({ users: { type: Array, required: true } });

/* ---------- 历史设备（mac 变更留底） ---------- */
const macHistory = ref(null);

async function loadMacHistory() {
  if (!store.user) return;
  try {
    macHistory.value = await A.getMacHistory({ userId: store.user.id });
  } catch (e) {
    macHistory.value = null;
  }
}

/* ---------- 账户级「登录绑定本机」开关（Beta.543） ----------
 * 状态来自 store.user.macBound（boot 载荷 / 登录载荷带入，与主进程 accounts.mac_bound 单一来源）。
 * 切换必须验当前密码（验不过不翻开关），成功后就地更新 store.user.macBound 与 toast。 */
const macBindBusy = ref(false);
const macBindConfirm = ref(false);
const verifyRef = ref(null);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：点击时即锁定本次意图（开启/关闭），提交时不再据当前状态反推，避免弹窗期间状态变化把开关翻反 */
const pendingMacBind = ref(null);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 点开关先弹验证密码框 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：点开关时记录目标状态（当前关→true 开；当前开→false 关） */
function askToggleMacBind() {
  if (macBindBusy.value || !store.user) return;
  pendingMacBind.value = store.user.macBound === false;
  macBindConfirm.value = true;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 关闭/取消验密弹窗时清空待定意图 */
function closeMacBindConfirm() {
  macBindConfirm.value = false;
  macBindBusy.value = false;
  pendingMacBind.value = null;
  verifyRef.value && verifyRef.value.reset && verifyRef.value.reset();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 验密后调 users:setMacBound 并刷新 store.user.macBound */
async function submitMacBind(password) {
  if (macBindBusy.value) return;
  macBindBusy.value = true;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：用点击时锁定的意图，不再按当前状态反推 */
  const want = pendingMacBind.value !== null ? pendingMacBind.value : !!(store.user && store.user.macBound === false);
  try {
    const r = await A.setMacBound({ macBound: want, password });
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：开启绑定已把 MAC 改绑到当前设备，就地刷新 store.user.mac 让页面显示的绑定地址同步 */
    if (store.user) {
      store.user.macBound = !!(r && r.macBound);
      if (r && r.mac) store.user.mac = r.mac;
    }
    macBindConfirm.value = false;
    pendingMacBind.value = null;
    toastOk(want ? t('settings.macBindEnabledToast') : t('settings.macBindDisabledToast'));
  } catch (e) {
    if (verifyRef.value) verifyRef.value.setError(errText(e));
  } finally {
    macBindBusy.value = false;
  }
}

onMounted(loadMacHistory);
</script>

<style scoped>
/* .sec / .kv 等复合模式见 styles/components.css，此处仅保留本区块特有样式 */
tr.cur td {
  background: var(--accent-weak);
}
/* 序号徽记的通用外观定义在 styles/components.css（.acct-row .uinfo .seq-no 附近），
   这里只补表格单元格里的间距 —— 表格不是 .uinfo 容器，需要各自的 margin。 */
.tbl .seq-no {
  margin-left: 4px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 绑定开关行：首列标签栏去掉定宽（共用 .kv-row 会限宽），按钮推到行尾 */
.mac-bind-row {
  align-items: center;
  justify-content: space-between;
}
.mac-bind-row > span:first-child {
  width: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.mac-bind-ctl {
  margin-left: auto;
}
</style>
