<template>
  <div class="gate">
    <GateTitleBar />
    <div class="gate-card-wrap">
      <div class="gate-card card">
        <div class="gate-logo">{{ t('shell.logoChar') }}</div>
        <!-- 更名后 gateTitle 已含完整产品名，不再拼第二段分色 -->
        <h1>{{ t('settings.gateTitle') }}</h1>
        <p class="sub" v-if="!recovering">{{ t('settings.gateSub') }}</p>
        <p class="sub" v-else>{{ t('settings.gateRecoverSub') }}</p>

        <!-- 找回密码流程 -->
        <template v-if="recovering">
          <!-- 步骤 1：选择账号 -->
          <template v-if="!recUser">
            <p class="dim" style="margin-bottom: 10px">{{ t('settings.pickRecUser') }}</p>
            <div class="user-list">
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
              <div v-for="u in users" :key="u.id" class="user-row acct-row" @click="pickRecUser(u)" v-agent-click :aria-label="u.name">
                <span class="avatar">{{ (u.name || '?').slice(0, 1) }}</span>
                <div class="uinfo">
                  <b>{{ u.name }}</b
                  ><i>{{ u.id }}</i>
                </div>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </div>
            </div>
          </template>
          <!-- 步骤 2：安全问答验证 + 重置密码（共享组件） -->
          <RecoverForm
            v-else
            :user-id="recUser.id"
            :user-name="recUser.name"
            :show-header="true"
            :cancel-text="t('settings.backToLogin')"
            :show-success="false"
            :stacked="true"
            @done="onRecoverDone"
            @cancel="cancelRecover"
          />
        </template>

        <!-- 首次使用：注册
             改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 创建模式复用此表单，隐藏用户名/操作码、改走 doAiCreate
             改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 创建模式连密码/确认/3组问答一并隐藏，主进程内部生成凭据；真人注册表单原样保留 -->
        <template v-else-if="mode === 'register'">
          <div class="gate-form">
            <p class="dim" v-if="aiCreateMode" style="margin: 0 0 14px">{{ t('settings.aiCreateDesc') }}</p>
            <template v-if="!aiCreateMode">
              <label class="field-label" id="a11y-UserGate-49">{{ t('settings.userName') }}<span class="req">*</span></label>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
              <input
                class="input"
                v-model.trim="name"
                maxlength="30"
                :placeholder="t('settings.userNamePh')"
                @keyup.enter="submitRegister"
              aria-labelledby="a11y-UserGate-49" />
            </template>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：密码/确认/问答整块仅真人注册显示，AI 创建由主进程内部生成凭据 -->
            <template v-if="!aiCreateMode">
            <label class="field-label" style="margin-top: 10px"
              >{{ t('settings.pwdLabel') }}<span class="req">*</span></label
            >
            <SecretInput
              v-model="password"
              :maxlength="64"
              :placeholder="t('settings.passMin6')"
              @enter="submitRegister"
            />
            <label class="field-label" style="margin-top: 10px"
              >{{ t('settings.confirmPass') }}<span class="req">*</span></label
            >
            <!-- ★ CloseBook.402：确认密码也走 SecretInput，与密码框同一套功能代码 -->
            <SecretInput
              v-model="password2"
              :maxlength="64"
              :placeholder="t('settings.passAgainPwd')"
              @enter="submitRegister"
            />
            <PasswordReqHint />
            <div class="sec-qa-box">
              <div class="sec-qa-title">{{ t('settings.qaRegTitle') }}<span class="req">*</span></div>
              <p class="dim" style="margin: 4px 0 8px">{{ t('settings.qaRegDesc') }}</p>
              <div v-for="(qa, i) in secQa" :key="i" class="sec-qa-item">
                <input
                  class="input"
                  v-model.trim="qa.q"
                  maxlength="60"
                  :placeholder="t('settings.questionN', { n: i + 1 })"
                />
                <input
                  class="input"
                  v-model.trim="qa.a"
                  maxlength="60"
                  :placeholder="t('settings.answerN', { n: i + 1 })"
                />
              </div>
            </div>
            </template>
            <!-- 操作码：注册时引导填写（Beta.336）
                 放在安全问答之后、机器信息之前：它是「日后少输一次密码」的凭证，
                 不是身份凭证，所以不与密码/问答混在一格里。 -->
            <div class="sec-qa-box op-reg-box" v-if="!aiCreateMode">
              <div class="sec-qa-title">{{ t('settings.opTitle') }}<span class="req">*</span></div>
              <p class="dim" style="margin: 4px 0 8px">{{ t('settings.opRegDesc') }}</p>
              <input
                class="input op-mono"
                v-model.trim="opCode"
                maxlength="11"
                :placeholder="t('settings.opGatePwdPh')"
                @keyup.enter="submitRegister"
              />
              <p class="dim" style="margin: 6px 0 0">{{ t('settings.opFormatTip') }}</p>
            </div>
            <div class="mac-box" v-if="!aiCreateMode">
              <div>
                <b>{{ t('settings.macLocalLabel') }}</b
                ><span>{{ store.mac }}</span>
              </div>
              <div>
                <b>{{ t('settings.userIdLabel') }}</b
                ><span>{{ t('settings.userIdRandom') }}</span>
              </div>
              <div>
                <b>{{ t('settings.opLogLabel') }}</b
                ><span>{{ t('settings.opLogDesc') }}</span>
              </div>
            </div>
            <button
              class="btn btn-primary"
              style="width: 100%; padding: 10px; margin-top: 14px"
              :disabled="!canRegister || busy"
              @click="submitRegister"
            >
              {{ busy ? t('settings.creating') : aiCreateMode ? t('settings.aiTestCreate') : t('settings.registerAndEnter') }}
            </button>
            <p class="tip" v-if="users.length">
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
              {{ t('settings.hasAccount') }}<a @click="backToLogin" v-agent-click :aria-label="t('settings.backToPickUser')">{{ t('settings.backToPickUser') }}</a>
            </p>
          </div>
        </template>

        <!-- ★ Beta.329：读不到账号 ≠ 没有账号 ★
             accounts:list 在索引库故障时会被守卫拒绝（errDbLocked）。原先 catch 里
             直接退化成空数组，接着 `if (!users.length) mode='register'` ——
             于是「索引库还没打开」被显示成「这台机器没有账号，请注册」。
             用户一旦真去注册，就会往一个已经存在但没打开的账户集里插第二个账号。
             现在把这两种情况分开：读失败显示原因 + 重试，绝不提供注册入口。 -->
        <template v-else-if="loadFailed">
          <div class="warn-box warn-box--warn">
            <b><Icon name="warn" :size="14" /> {{ t('settings.userListFailed') }}</b>
            <span>{{ loadError }}</span>
          </div>
          <button class="btn btn-primary" style="width: 100%; padding: 10px; margin-top: 14px" @click="reloadUsers">
            {{ t('common.retry') }}
          </button>
        </template>

        <!-- 登录：选择用户 -->
        <template v-else-if="!selected">
          <div class="user-list">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 账户行按 kind 分派（Beta.473 曾纠正为统一密码步） -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.473 · 纠正 Beta.466「免密直进」旧口径（Beta.474 再次反转，见下） -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 行点击走 aiTestEnter 免密直进，真人行走密码步；kind 仍是唯一分派判据 -->
            <div
              v-for="u in users"
              :key="u.id"
              class="user-row acct-row"
              :class="{ 'ai-row': u.kind === 'ai-test' }"
              @click="pickUser(u)"
              v-agent-click
              :aria-label="u.name"
            >
              <span class="avatar">{{ (u.name || '?').slice(0, 1) }}</span>
              <div class="uinfo">
                <b
                  >{{ u.name }}
                  <!-- 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · AI 测试文字徽标：图标库无 bot/robot，生造近义形会撞语义（icon-semantics 规矩） -->
                  <em v-if="u.kind === 'ai-test'" class="badge-ai">{{ t('settings.aiTestBadge') }}</em>
                  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 已关闭「登录绑定本机」的账户在登录门打「本机未绑定」徽标（换机可直接登） -->
                  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：改用中性的 .badge-off，不再借用 AI 测试徽标类 .badge-ai（类名语义与配色不符） -->
                  <em v-if="u.kind === 'human' && u.macBound === false" class="badge-off">{{ t('settings.macBindOff') }}</em></b>
                <!-- ID 后接序号：同机多人 MAC 与 IP 都相同，序号是唯一能区分它们的线索 -->
                <i>
                  {{ u.id }}<em class="seq-no">#{{ u.seq == null ? '—' : u.seq }}</em> ·
                  {{ t('settings.lastLoginAt') }} {{ withTz(u.lastLogin) || '—' }}
                </i>
              </div>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 垃圾桶删除账户（Beta.474 免验密）：仅 AI 行渲染，stop 防止冒泡进入。 -->
              <button
                v-if="u.kind === 'ai-test'"
                class="btn btn-icon ai-wipe"
                :aria-label="t('settings.aiTestDelete')"
                :title="t('settings.aiTestDelete')"
                @click.stop="askDeleteAi(u)"
              >
                <Icon name="trash" :size="14" />
              </button>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </div>
          </div>
          <button class="btn" style="width: 100%; margin-top: 14px" @click="startHumanRegister">
            + {{ t('settings.registerNewUser') }}
          </button>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 账户入口：未建过走一键创建；已建过则提示从上方账户行点击免密进入 -->
          <button
            class="btn ai-entry"
            style="width: 100%; margin-top: 8px"
            :disabled="aiBusy || !!aiTestUser"
            @click="startAiCreate"
          >
            {{ aiTestUser ? t('settings.aiTestExistsTip') : t('settings.aiTestCreate') }}
          </button>
          <p class="tip ai-desc">{{ t('settings.aiTestDesc') }}</p>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移：新机上首次启动（空库/注册态）也能直接导入迁移包 -->
          <button class="btn" style="width: 100%; margin-top: 8px" @click="openMigrate">
            {{ t('settings.migrateGateEntry') }}
          </button>
        </template>

        <!-- 登录：输入密码 -->
        <template v-else>
          <div class="gate-form">
            <div class="login-as acct-row">
              <span class="avatar">{{ (selected.name || '?').slice(0, 1) }}</span>
              <div class="uinfo">
                <b>{{ selected.name }}</b>
                <i>{{ selected.id }}<em class="seq-no">#{{ selected.seq == null ? '—' : selected.seq }}</em></i>
              </div>
            </div>
            <label class="field-label" style="margin-top: 14px"
              >{{ t('settings.pwdLabel') }}<span class="req">*</span></label
            >
            <SecretInput
              v-model="password"
              :maxlength="64"
              ref="passEl"
              :placeholder="t('settings.pwdPh2')"
              @enter="doLogin"
            />
            <p class="err" v-if="error && selected && !recovering">{{ error }}</p>
            <p class="dim" style="margin-top: 8px">
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
              {{ t('settings.forgotPwdQ') }}<a @click="startRecover" v-agent-click :aria-label="t('settings.recoverByQA')">{{ t('settings.recoverByQA') }}</a>
            </p>
            <button
              class="btn btn-primary"
              style="width: 100%; padding: 10px; margin-top: 12px"
              :disabled="busy"
              @click="doLogin"
            >
              {{ busy ? t('settings.loggingIn') : t('settings.login') }}
            </button>
            <button class="btn" style="width: 100%; margin-top: 8px" @click="cancelLogin">
              {{ t('settings.backToPickUser') }}
            </button>
          </div>
        </template>

        <p class="err" v-if="error && (!selected || recovering)">{{ error }}</p>
      </div>
    </div>

    <!-- 右下角语言选项（Beta.348 第十七节）。
         ★ 为什么必须在门页、且必须在卡片之外 ★
           语言是账户级个人数据，门页读的是「上一个登录账户」的镜像（ui_lang）。
           首次使用、换人、或上一个人用的是别的语言时，门页语言就是错的 ——
           而这里恰好是唯一能自救的地方：进不去界面就改不了设置。
           放在 .gate 直属层而不是 .gate-card 内：注册表单很长，卡内会被内容推走；
           绝对定位钉在右下角，任何模式下（选账号 / 输密码 / 注册 / 找回）位置都不动。
           ★ 为什么用 toolbar 模式 + triggerLabel 覆盖 ★
           icon-btn 模式是 32px 定宽、padding:0（border-box），只装得下「一个图标 +
           折叠箭头」；而图标库里没有 language / globe（见 scripts/gen-icons.mjs 的
           清单），硬塞近义图标（settings / info）会「看着像别的东西」。
           toolbar 模式是 28px 高、宽度自适应、内距 0 22px 0 8px，正好放得下
           「图标 + 当前语言名 + 折叠箭头」；它本就是「紧凑幽灵纽」的定位，
           与登录门这个次要设置的地位相符，也不会抢卡片主按钮的视觉权重。
         ★ 触发器显示语言**自名** ★（简体中文 / English …）一行就认得出「现在是
           什么语言」；全称（「界面语言」）走 title / aria-label 给读屏与悬停。
         ★ 持久化只走 setLang ★ 它内部就是 applyLang + settings:set('display.lang')，
           与设置页是同一个写入点，不在这里直调 A.setSetting。 -->
    <div class="gate-lang">
      <Dropdown
        class="lang-dd"
        variant="toolbar"
        :model-value="lang"
        :options="langOptions"
        :trigger-label="langName"
        :label-key="'settings.gateLangAria'"
        @change="pickGateLang"
      />
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导（登录门入口：导入后重载账户列表） -->
    <MigrateModal v-if="migrateOpen" @close="migrateOpen = false" @done="onMigrateDone" />

    <!-- 跨机重新绑定设备：验证密码或安全问答后绑定本机 -->
    <RebindMacModal
      v-if="rebindTarget"
      :target="rebindTarget"
      :local-mac="store.mac"
      @done="onRebindDone"
      @close="onRebindClose"
    />

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 验密删除 AI 账户（连同文档数据，必须验密码）
         改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：删除不再要密码，Modal 只保留「不可撤销」确认；point of no return 仍在，取消键与危险键都保留 -->
    <Modal
      v-if="deleteTarget"
      :title="t('settings.aiTestDelete')"
      icon="trash"
      role="alertdialog"
      :aria-label="t('settings.aiTestDelete')"
      @close="deleteTarget = null"
    >
      <p class="dim" style="margin: 0">{{ t('settings.aiTestDeleteBody') }}</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <template #foot>
        <button class="btn" @click="deleteTarget = null">{{ t('common.cancel') }}</button>
        <button class="btn btn-danger" :disabled="aiBusy" @click="confirmDeleteAi">
          {{ t('settings.aiTestDelete') }}
        </button>
      </template>
    </Modal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import Dropdown from './Dropdown.vue';
import Modal from './Modal.vue';
import { store, doLogin as storeLogin, enterAs } from '../store';
import { toast, errText } from '../feedback';
import { A } from '../api';
import Icon from './Icon.vue';
import SecretInput from './SecretInput.vue';
import GateTitleBar from './GateTitleBar.vue';
import RecoverForm from './RecoverForm.vue';
import RebindMacModal from './RebindMacModal.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导 */
import MigrateModal from './settings/MigrateModal.vue';
import PasswordReqHint from './PasswordReqHint.vue';
import { withTz } from '../utils/timefmt';
import { t, lang, LANGS, applyLang } from '../i18n';

/* ---------- 门页语言选项（Beta.348 第十七节） ----------
 * 选项文案与设置页同一口径：自名 + (当前界面语言对它的称呼)。
 * 前半 LANGS.name 是各语言自己的写法（不随界面语言翻译），后半走
 * common.langNames.<key> —— 这样「中文界面看 English (英语)、英文界面看
 * 简体中文 (Simplified Chinese)」，既认出语言自名，也知道它在本语言里叫什么。
 * ★ 不在这里另拼一份文案 ★ 与 DisplaySection.vue 的 langOptions 完全同构，
 *   日后若要改（例如去掉括号称呼），两处必须一起改 —— 这是刻意保留的重复：
 *   抽成共享常量会把「设置页要显示什么」绑到「门页要显示什么」，而两者
 *   在窄窗口下的可读宽度并不相同。 */
const langOptions = computed(() =>
  LANGS.map(l => ({ value: l.key, label: `${l.name} (${t('common.langNames.' + l.key)})` }))
);

/* 触发器上显示的语言**自名**：LANGS.name 是各语言自己的写法，不随界面语言变化。
   当前语言切换后 lang 变 → 这里立刻跟着变，用户能确认「切成功了」。 */
const langName = computed(() => (LANGS.find(x => x.key === lang.value) || {}).name || lang.value);

/** 门页切换语言：先落设备级 lastLang，再 applyLang。
 *
 * ★ 为什么不能直接调 i18n 的 setLang ★
 *   setLang 内部是 applyLang + A.setSetting({k:'display.lang'})，而 settings:set
 *   走业务库 —— 门页阶段业务库根本没开，主进程 handle 的锁守卫会直接拒绝
 *   （ipc/shared.js 判 state.mode !== 'app'），错误又被 setLang 的 catch 静默吞掉。
 *   结果是「看着切了、本次会话也变了，重启回到旧语言」—— 用户会以为设过。
 *   故这里走专用通道 A.setGateLang（lang:gateSet，noLockGuard），写索引库
 *   meta.lastLang：设备级、登录前可读，与皮肤的 meta.lastTheme 完全对称。
 *
 * ★ 顺序：先写库、再切界面 ★
 *   写失败时不切界面比「切了但没存住」更诚实 —— 用户会重试，而不是被骗一次。
 *   但写库只依赖索引库（登录门时它一定是开的），实际几乎不会失败；
 *   catch 里仍 applyLang，保证界面至少有反应（宁可这次生效、下次丢，
 *   也不要点了完全没动静）。
 *
 * ★ 为什么不改账户的个人语言 ★
 *   此刻没有「当前账户」，猜一个是错的 —— 那会把门页的临时选择污染成别人的
 *   个人设置。登录后由 store/modules/boot.js 的 app 分支以本人 settings 为准。 */
async function pickGateLang(l) {
  if (lang.value === l) return;
  try {
    await A.setGateLang(l);
    applyLang(l);
  } catch (e) {
    /* 索引库异常：界面仍切换，避免「点了没反应」；持久化交给下次登录后设置页 */
    applyLang(l);
  }
}

const users = ref([]);
const mode = ref('login');
/* ★ Beta.329：区分「读不到账号列表」与「没有任何账号」★
 *   `A.accounts()` 抛错（索引库未就绪）时，绝不能退化成注册模式，
 *   否则用户会以为账号丢了、去「重新注册」—— 而数据其实完好，只是没解锁。
 *   失败时置 loadFailed，模板显示原因 + 重试按钮，不提供注册入口。 */
const loadFailed = ref(false);
const loadError = ref('');
const name = ref('');
const password = ref('');
const password2 = ref('');
const secQa = ref([
  { q: '', a: '' },
  { q: '', a: '' },
  { q: '', a: '' }
]);
/* 操作码（注册时引导填写）：8 位字母数字，可带连字符。
   格式判定不在前端复刻 —— 唯一口径是主进程的 db/accounts.js normalizeOpCode，
   前端只校验「非空」，格式错误由主进程返回可翻译的错误码。 */
const opCode = ref('');
const selected = ref(null);
/* ★ CloseBook.402：原共享 show ref 已删 —— 显隐由 SecretInput 自持，
   两个密码框各自独立揭示，注册时不会误把确认密码一起露出来。 */
const busy = ref(false);
const error = ref('');
const passEl = ref(null);

/* ---------- 找回密码 ---------- */
const recovering = ref(false);
const recUser = ref(null);

/* ---------- 跨机重新绑定设备 ---------- */
const rebindTarget = ref(null); // 触发改绑的目标账号 { id, name, mac }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导：登录门入口状态 + 导入完成后重载账户列表 */
const migrateOpen = ref(false);
function openMigrate() {
  migrateOpen.value = true;
}
async function onMigrateDone() {
  migrateOpen.value = false;
  selected.value = null;
  error.value = '';
  await reloadUsers();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户正常账户化（Beta.474 反转）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：aiCreateMode 仅切表单文案（无密码/问答/用户名/操作码）；
 *   deleteTarget=确认删除的一次性状态；deletePass 已删（不再验密）。 */
const aiBusy = ref(false);
const aiCreateMode = ref(false);
const deleteTarget = ref(null);
const aiTestUser = computed(() => users.value.find(u => u.kind === 'ai-test') || null);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 账户行统一进密码步（Beta.474 反转）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 行点击直接走 aiTestEnter 免密进入，
 *   不走 selected → 密码步；真人账户仍 selected → 密码输入 → doLogin。busy 复用防重复点击。 */
async function pickUser(u) {
  if (u.kind === 'ai-test') {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    try {
      const user = await A.aiTestEnter();
      await enterAs(user);
    } catch (e) {
      error.value = errText(e);
    } finally {
      busy.value = false;
    }
    return;
  }
  selected.value = u;
  password.value = '';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：进入「创建 AI 账户」表单只显示说明文案，
 *   不再清空密码/问答字段（AI 模式不渲染它们，真人注册字段保持独立）。 */
function startHumanRegister() {
  aiCreateMode.value = false;
  mode.value = 'register';
  error.value = '';
}
function startAiCreate() {
  aiCreateMode.value = true;
  mode.value = 'register';
  error.value = '';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：创建不收密码/问答，
 *   主进程内部生成强凭据满足 DB 不变量；前端零校验、零参数，一键创建。 */
/** 创建 AI 账户：主进程全机唯一、内部生成凭据，前端不接触任何密码/问答。 */
async function doAiCreate() {
  error.value = '';
  aiBusy.value = true;
  try {
    await A.aiTestCreate();
    toast(t('settings.aiTestCreatedTip'));
    aiCreateMode.value = false;
    await reloadUsers();
    backToLogin();
  } catch (e) {
    error.value = errText(e);
  } finally {
    aiBusy.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 验密删除（Beta.474 反转）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：垃圾桶 → 确认 Modal →
 *   A.aiTestDelete()（主进程按 kind 删库+删行+审计，不验密码）。deletePass 状态删除。 */
function askDeleteAi(u) {
  deleteTarget.value = u;
  error.value = '';
}
async function confirmDeleteAi() {
  if (!deleteTarget.value || aiBusy.value) return;
  aiBusy.value = true;
  error.value = '';
  try {
    await A.aiTestDelete();
    deleteTarget.value = null;
    toast(t('settings.aiTestDeletedTip'));
    await reloadUsers();
  } catch (e) {
    error.value = errText(e);
  } finally {
    aiBusy.value = false;
  }
}

const canRegister = computed(() => {
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：AI 创建模式零字段校验（一键创建）；
   * 真人注册口径不变（用户名 + 密码≥6 + 确认 + 操作码 + 3组问答）。 */
  if (aiCreateMode.value) return true;
  if (!name.value) return false;
  if (password.value.length < 6 || password.value !== password2.value) return false;
  if (!opCode.value.trim()) return false;
  return secQa.value.length === 3 && secQa.value.every(x => x.q.trim() && x.a.trim());
});

/** 注册表单提交分流：AI 创建走 doAiCreate，真人注册走 doRegister（同一按钮、两种口径）。 */
function submitRegister() {
  if (aiCreateMode.value) doAiCreate();
  else doRegister();
}

onMounted(reloadUsers);

/**
 * 拉取账号列表。失败与"空"必须分开处理（见 loadFailed 注释）。
 * 重试入口与首屏共用这一个函数，避免两套判定漂移。
 */
async function reloadUsers() {
  loadFailed.value = false;
  loadError.value = '';
  try {
    users.value = await A.accounts();
  } catch (e) {
    loadFailed.value = true;
    loadError.value = errText(e) || t('settings.userListFailedTip');
    // 保底留一份主进程上一轮给的列表（可能为空），但**不据此判断"没有账号"**
    users.value = Array.isArray(store.users) ? store.users : [];
    return;
  }
  if (!users.value.length) mode.value = 'register';
  /* ★ Beta.288：多用户启动停在「用户选择页」；仅单账户时自动选中。
   *   改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户已有密码+问答，可作唯一账户自动选中并落密码步，
   *   Beta.467「排除沙盒」的死锁根因（免密+随机密码遗忘+无问答）已随正常账户化消失，故恢复单一口径。 */
  else if (users.value.length === 1) selected.value = users.value[0];
}

async function doRegister() {
  error.value = '';
  if (!name.value) {
    error.value = t('settings.errNameRequired');
    return;
  }
  if (password.value.length < 6) {
    error.value = t('settings.errPassMin6');
    return;
  }
  if (password.value !== password2.value) {
    error.value = t('settings.errPassMismatch');
    return;
  }
  const qa = secQa.value.map(x => ({ q: x.q.trim(), a: x.a.trim() }));
  if (qa.length !== 3 || qa.some(x => !x.q || !x.a)) {
    error.value = t('settings.errQARegFill');
    return;
  }
  const op = opCode.value.trim();
  if (!op) {
    error.value = t('settings.errOpCodeRequired');
    return;
  }
  busy.value = true;
  try {
    const u = await A.register({ name: name.value, password: password.value, secQa: qa, opCode: op });
    toast(t('settings.registerDone', { id: u.id }));
    storeLogin(u.name, password.value);
  } catch (e) {
    error.value = errText(e);
  } finally {
    busy.value = false;
  }
}

async function doLogin() {
  if (!selected.value || busy.value) return;
  error.value = '';
  busy.value = true;
  try {
    await storeLogin(selected.value.name, password.value);
  } catch (e) {
    // 跨机：账号绑定的是另一台设备的 MAC，引导重新绑定（验证密码或问答）
    // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 账户级可选绑定：关闭绑定后此分支不会再触发（verifyLogin 跳过 MAC 校验）
    if (e && e.code === 'MAC_BOUND') {
      rebindTarget.value = selected.value;
      busy.value = false;
      password.value = '';
      return;
    }
    error.value = errText(e);
  } finally {
    busy.value = false;
    password.value = '';
  }
}

/* ---------- 跨机重新绑定设备 ---------- */
function onRebindDone(u) {
  rebindTarget.value = null;
  password.value = '';
  toast(t('settings.rebindDone'));
  // rebindMac 已在主进程验证身份并写好 session，这里直接进入界面（无需再走 login）
  enterAs(u);
}
function onRebindClose() {
  rebindTarget.value = null;
  password.value = '';
}

function cancelLogin() {
  selected.value = null;
  password.value = '';
  error.value = '';
}
function backToLogin() {
  mode.value = 'login';
  aiCreateMode.value = false;
  error.value = '';
}

/* ---------- 找回密码流程 ---------- */
function startRecover() {
  recovering.value = true;
  error.value = '';
  recUser.value = null;
  if (selected.value) recUser.value = selected.value; // 已选定用户则直接进入问答
}
function cancelRecover() {
  recovering.value = false;
  recUser.value = null;
  selected.value = null;
  password.value = '';
}
function pickRecUser(u) {
  recUser.value = u;
}
function onRecoverDone() {
  selected.value = recUser.value;
  recovering.value = false;
  password.value = '';
  toast(t('settings.pwdResetDone'));
}
</script>

<style scoped>
/* .gate（含布局）、.gate-card-wrap、.gate-card 的公共部分、.gate-logo 基线、
   顶栏结构均见公共层 / GateTitleBar.vue。
   此处只留 UserGate 独有差异 —— 删净公共层已收录的类名是硬性要求，
   否则 scoped 的 [data-v-*] 会以更高特异性静默压过全局，埋下「改了不生效」的坑。 */

/* ---------- 右下角语言选项（Beta.348 第十七节） ----------
 * ★ 为什么是绝对定位而非底部栏 ★
 *   .gate 是 flex 列（顶栏 + 可滚动的卡片区）。插一条底部栏会永久占掉高度，
 *   而语言是「偶尔改一次」的次要设置，不该挤占主任务的垂直空间；
 *   绝对定位浮在卡片区之上，卡片仍能在窗口不够高时自由滚动。
 * ★ 为什么必须 no-drag ★
 *   .gate 里的可点区域需要显式豁免拖拽，否则整块被 -webkit-app-region: drag
 *   覆盖后点不动（与 .gate-card-wrap 同理）。 */
.gate-lang {
  position: absolute;
  right: 16px;
  bottom: 14px;
  z-index: 5;
  -webkit-app-region: no-drag;
}
/* 窄窗口兜底：卡片右下角与语言项在极窄时会重叠，收小内距把语言项压到边角，
   不隐藏 —— 登录门是唯一能改语言的地方，任何宽度下都必须可达。 */
@media (max-width: 460px) {
  .gate-lang {
    right: 8px;
    bottom: 8px;
  }
}

.gate-card {
  --gate-card-w: 420px;
} /* 用户列表比口令卡窄 20px，收窄避免文字行过长 */
/* 字形光学修正：58px 方块内放汉字「档」，比图标形态需略小字号 + 加粗才不显臃肿。
   与公共层的 26px 不统一是刻意的，不是漂移。 */
.gate-logo {
  font-size: 25px;
  font-weight: var(--fw-bold);
}
/* h1 是元素选择器（不属公共层收录范围，该层只收类名）；且 .en 为本页独有修饰，
   提全局会波及主界面所有 h1，得不偿失。 */
h1 {
  font-size: 20px;
}
h1 .en {
  font-size: 13px;
  color: var(--text-3);
  font-weight: var(--fw-normal);
}
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · .mac-box 上收 components.css（两处同一份） */
.tip {
  margin-top: 12px;
  font-size: 12px;
  color: var(--text-3);
}
.tip a {
  color: var(--accent);
  cursor: pointer;
}
.user-list {
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 可点账户行：布局/配色来自 .acct-row（components.css），此处仅补「可点」交互 */
.user-row {
  cursor: pointer;
}
.user-row:hover {
  border-color: var(--accent);
  background: var(--accent-weak);
}
[data-theme='wire'] .user-row:hover {
  background: var(--surface);
}
/* 登录页头像比侧栏默认大一档；形制/描边/对齐见 base.css .avatar */
.avatar {
  --av: 34px;
}
.dim a {
  color: var(--accent);
  cursor: pointer;
}
.sec-qa-box {
  text-align: left;
  font-size: 12px;
  background: var(--surface-2);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  padding: 12px 14px;
  margin: 14px 0;
}
.sec-qa-title {
  font-size: 13px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.sec-qa-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.sec-qa-item .input {
  width: 100%;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · AI 测试行与凭据层样式：
 * .badge-ai 已上收 components.css（登录门/侧栏共用一份）；名字防换行也在共享层统一，
 * 此处只剩「清空按钮靠右」这一登录门独有差异（侧栏没有该按钮） */
.ai-wipe {
  margin-left: auto;
}
.ai-desc {
  text-align: center;
  margin-top: 6px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 cred-row/cred-label/cred-val：
 * Beta.466/468 一次性凭据层已废除（AI 账户密码由用户自设，无需回显），样式无引用即删。 */
</style>
