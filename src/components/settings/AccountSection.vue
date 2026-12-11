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
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { withTz } from '../../utils/timefmt';
import { t } from '../../i18n';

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
</style>
