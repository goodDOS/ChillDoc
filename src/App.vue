<template>
  <!-- 分区顺序即优先级，**不可调换**：
       ① 未 booted → 加载屏（此时 store.mode 还是初值 'boot'，任何分支都不可信）
       ② mode==='error' → 索引库不可用（此时既无账户列表也无业务数据，只能给处置入口）
       ③ 登录门 / 业务界面，二选一
       原先的 `store.locked` / `store.dbError` 两条已下线：
       「解锁」不再是独立步骤（登录即开库），它们只剩派生字段身份，见 store/modules/state.js。 -->
  <div v-if="!store.booted" class="boot-screen">
    <div class="boot-logo">{{ t('shell.logoChar') }}</div>
    <div class="boot-name">{{ t('shell.appName') }}</div>
    <div class="boot-tip">{{ t('shell.bootLoading') }}</div>
  </div>

  <div v-else-if="store.mode === 'error'" class="boot-screen db-error-screen">
    <div class="boot-logo err">!</div>
    <div class="boot-name">{{ t('shell.appName') }}</div>
    <div class="boot-tip err-title">{{ t('shell.dbUnavailable') }}</div>
    <div class="db-error-msg">{{ store.dbErrorMessage }}</div>
    <div class="db-error-actions">
      <button class="btn" @click="recoverDataDir">{{ t('shell.chooseOtherDir') }}</button>
      <button class="btn" @click="restoreFromBackup">{{ t('shell.restoreFromBackup') }}</button>
      <button class="btn ghost" @click="quitApp">{{ t('shell.quit') }}</button>
    </div>
    <div class="db-error-hint">{{ t('shell.dbUnavailableHint') }}</div>
  </div>

  <UserGate v-else-if="store.mode === 'account-gate'" />

  <!-- Beta.220：原先这里还挂过一个 seeking 状态类（由 findState.open 驱动，
       把侧栏/标题栏淡化到 opacity .45）。已移除 —— Beta.184 起查找由渲染端 postFind
       只扫「标题+字段数据+正文」，侧栏本就不在扫描范围，那套弱化已是纯装饰。
       查找条自身的可见性只看 findState.open（FindBar.vue 的 v-if），与此无关。 -->
  <!-- mode==='app'：已登录且业务库已开。最后一条兜底分支不能再放宽，
       任何非 app 的未知 mode 都应留在登录门或错误屏，而不是掉进业务界面。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · app-shell 绑定 immersive:store.immersive，一个布尔驱动全局周边显隐 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · MCP 模式标记：MCP 接口工作时给 app-shell 挂 mcp-active，供 CSS 滤镜派生强视觉区分（NN/g Modes：模式激活必须可辨识） -->
  <div v-else-if="store.mode === 'app'" class="app-shell" :class="{ readonly: !store.writable, immersive: store.immersive, 'mcp-active': mcpActive }">
    <TitleBar />
    <Sidebar />
    <TabBar />
    <main class="main" ref="mainRef">
      <!-- ★ Beta.384：文档页改为「每个保活 Tab 一个实例 + v-show」。
           切 Tab 只切显示、不销毁实例 —— 这正是 D1「切回不重载」的落点。
           其余 9 个页面仍走 v-if 单实例（会话快照 + scrollTop 回填）。
           注意 v-show 用 display:none，实例仍在 DOM 里：postFind/editFind
           已改为只挑可见节点，否则查找会命中隐藏标签里的文档（见 utils/postFind）。 -->
      <PostView
        v-for="tab in postAliveTabs"
        :key="tab.id"
        v-show="tab.id === store.activeTabId"
        :tab-id="tab.id"
        :tab-params="tab.params"
      />
      <Home v-if="store.page === 'home'" />
      <RegionView v-else-if="store.page === 'region'" />
      <Taxonomy v-else-if="store.page === 'taxonomy'" />
      <!-- Beta.348 第十六节：全局搜索已迁到独立 BrowserWindow，主窗口不再渲染它。
           goto('search') 由 nav.js 转发到 openSearchWindow，不会把 store.page 设为 search。 -->
      <PostsPage v-else-if="store.page === 'posts'" />
      <TrashPage v-else-if="store.page === 'trash'" />
      <!-- ★ Beta.388：收藏夹是页面（原先挂在侧栏「更多」浮层里） -->
      <FavoritesPage v-else-if="store.page === 'favorites'" />
      <LanShare v-else-if="store.page === 'lanshare'" />
      <SettingsPage v-else-if="store.page === 'settings'" />
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页：MCP 本地接口 + 网站导出工具 -->
      <ToolsPage v-else-if="store.page === 'tools'" />
      <AboutPage v-else-if="store.page === 'about'" />
      <GuidePage v-else-if="store.page === 'guide'" />
    </main>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 统一返回顶部：主程序内联 button 迁入共享 BackToTop.vue（全应用唯一实现）。
     * target 返回「当前活跃滚动源」：常态滚 .main（主滚动容器）；沉浸态 .main overflow:hidden 不滚、真正滚动的是
     * .editor-area（PostView 内），故按 store.immersive 切换。共享组件既有 300ms rebind 探测会自动换绑监听，无需改其 API。
     * threshold 传 320 保留主程序原手感（组件默认 240）。 -->
    <BackToTop :target="topScrollTarget" :threshold="320" />
    <RegionModal
      v-if="regionModal !== null"
      :value="regionModal.id ? regionModal : null"
      @close="onRegionModalClose"
      @saved="onRegionSaved"
    />
    <!-- 数据库不可写警告气泡（左上角悬浮）
         ★ 这个气泡属于「页内查找范围限定」的**范围外区域**，其文字必须退出查找树。
           现 Beta.184 已改用渲染端 postFind 引擎，气泡在文章标题/正文范围之外，
           本就不会被扫描。尝试过的旧写法与实测：
             · 对气泡自身 content-visibility → 377x55，浮层崩了
             · 对子元素 cv + cis 的 auto 宽度 → 宽度退化成最小宽，377 → 71
             · 对子元素 cv + cis 的百分比宽度 → 循环依赖，52x32 / 0x0
             · 包一层块级容器再对子元素 cv → 宽度问题仍在（本文件曾经加过 .rb-body，
               实测证明救不了 —— 气泡是 fixed + shrink-to-fit，宽度**唯一来源就是内容**，
               内容一退出布局，宽度就没有来源了）
           ★ 结论：改用 visibility:hidden 打在气泡自身 —— 盒尺寸 377x37 一个像素不变，
             文字退出查找树，且它本来就是纯提示浮层，查找期间不可见无功能损失。
           故这里**不需要**任何专用类名或额外结构，保持最简 DOM。 -->
    <!-- 完整性告警条（数据文件被改动）：常驻显示、需人工处置，不做一次性提示。
         与下面的 readonly-bubble 的区别：
           - 本条的触发原因是「文件被改过」，必须给出明确处置路径（重建基准 / 从备份恢复）；
           - readonly-bubble 只说明「现在是只读」，可能是目录不可写等无害原因。
         两条可同时出现（被改 → 只读），此时本条负责解释「为什么」。 -->
    <div class="integrity-alert" v-if="dbTampered || appTampered">
      <div class="ia-row" v-if="dbTampered">
        <Icon name="warn" :size="15" />
        <span class="ia-text">
          <strong>{{ t('shell.integrityDbTitle') }}</strong
          >：{{ store.integrity.db.reason }}。
          {{ t('shell.integrityDbBody') }}
        </span>
        <button class="ia-btn" :disabled="integrityBusy" @click="rebuildBaseline">
          {{ t('shell.rebuildBaseline') }}
        </button>
      </div>
      <!-- 程序文件层告警：只可能来自 app.asar 之外的 unpacked 文件。
           程序主体（app.asar）由可执行文件内部嵌的 Electron 校验守护，
           被改则该进程根本起不来（无窗口无日志直接退出）——所以能走到这里，
           说明主程序是原样的。文案必须说清层级，否则用户会误以为「主程序被换」。 -->
      <div class="ia-row" v-if="appTampered">
        <Icon name="warn" :size="15" />
        <span class="ia-text">
          <strong>{{ t('shell.integrityAppTitle') }}</strong
          >：{{ store.integrity.app.reason }}
          <template v-if="appTamperedDetail">（{{ appTamperedDetail }}）</template>。
          <template v-if="appAsarGuarded">
            {{ t('shell.integrityAppScope') }}
          </template>
          {{ t('shell.integrityAppAdvice') }}
        </span>
      </div>
      <button class="ia-close" @click="dismissIntegrity">{{ t('common.collapse') }}</button>
    </div>
    <div class="readonly-bubble" v-if="!store.writable">
      <Icon name="warn" :size="14" />
      <span>{{ store.writableReason }}</span>
    </div>
    <!-- 系统时钟异常告警条（时间回拨/异常时显示，提示审计与加密时间戳可能不可信） -->
    <div class="clock-alert" v-if="clockAlert">
      <Icon name="warn" :size="15" />
      <span class="ca-text">{{ t('shell.clockAlert', { reason: reasonText(clockAlert.reason) }) }}</span>
      <button class="ca-close" @click="clockAlert = null">{{ t('shell.clockAlertDismiss') }}</button>
    </div>
    <!-- ★ Beta.353：toast 宿主抽成 ToastHost.vue（搜索窗也要挂同一个），
         这里不再保留内联副本 —— 收敛单一来源，改一处两边同时生效。 -->
    <ToastHost />
    <ConfirmDialog />
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · MCP 删除确认框：主进程请求「AI 要删某物」时由本组件问人；与 ConfirmDialog 同级（Mask 是 fixed，不能嵌在页面卡片里）。 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.462 · 移除误写在 template 内、被当普通文本渲染到界面左下角的块注释追溯行；追溯合并在上方 Beta.455 行，一处职责一处实现。 -->
    <McpConfirmDialog />
    <!-- ★ CloseBook.403：重置操作码 / 修改密码 / 安全问答 / 找回密码四个浮窗，
         从设置页深层 .card 提到这里（.app-shell 顶层、所有页面组件之外），与
         ConfirmDialog 同一层级。根因：Mask 基类是 position:fixed，嵌在设置卡片里
         会被祖先 containing block 困住（截图实证遮罩只盖半屏、弹窗被卡片截断）。
         四个浮窗的开合/参数/完成回调由 useGlobalDialogs 单一来源驱动；这里只负责
         渲染并把 done/close 转发给 composable 登记的回调——业务逻辑仍在各调用方。 -->
    <OpCodeResetDialog
      :open="globalDialogs.opcode.open"
      :mode="globalDialogs.opcode.mode"
      :context="globalDialogs.opcode.context"
      :kind="globalDialogs.opcode.kind"
      @close="closeGlobal('opcode')"
      @done="onGlobalDone('opcode')"
    />
    <PasswordDialog
      :open="globalDialogs.password.open"
      @close="closeGlobal('password')"
      @done="onGlobalDone('password')"
    />
    <QaDialog
      :open="globalDialogs.qa.open"
      @close="closeGlobal('qa')"
      @done="onGlobalDone('qa')"
    />
    <!-- 找回密码（举一反三）：保留原 Modal 包装，RecoverForm 需要登录用户的 id/name -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 找回密码浮窗 elevated：与其它全局目标浮窗同层，避免被遮挡 -->
    <Modal
      v-if="globalDialogs.recover.open"
      elevated
      :title="t('settings.recoverByQA')"
      icon="shield"
      max-width="460px"
      @close="closeGlobal('recover')"
    >
      <RecoverForm
        :user-id="store.user ? store.user.id : ''"
        :user-name="store.user ? store.user.name : ''"
        :none-text="t('settings.noQANoneText')"
        @cancel="closeGlobal('recover')"
        @done="onGlobalDone('recover')"
      />
    </Modal>
    <!-- 页面内查找条（Ctrl+F 唤起，右上角按钮亦可） -->
    <FindBar />
    <!-- 自建右键面板（Beta.325 / #434，全站覆盖）：
         菜单项由 useContextMenu.js 构建，剪贴板动作经 IPC 回主进程执行。
         除 <input>/<textarea> 原生输入框（撤销栈在浏览器内部，自绘会丢撤销）外，
         全站右键都由这里承接。 -->
    <ContextMenu
      :open="ctxMenuState.open"
      :x="ctxMenuState.x"
      :y="ctxMenuState.y"
      :items="ctxMenuState.items"
      @pick="ctxPick"
      @close="closeCtxMenu"
    />
    <!-- 运行过程悬浮窗：设置中开启后显示，实时展示运行日志 -->
    <FloatLog />
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 工作过程浮窗：MCP 模式开启后显示，底部暂停/终止 -->
    <McpWorkFloat />
  </div>

  <!-- 数据库不可用屏的「从备份恢复」口令弹窗（独立于业务界面，dbError 态也能用） -->
  <PackPassModal
    v-if="restoreModal"
    mode="unlock"
    :title-override="restoreModal.title"
    :desc-override="restoreModal.desc"
    @submit="restoreModal.action"
    @close="restoreModal = null"
  />

  <!-- 操作码验证门（全站单例）。
       ★ 挂在所有分支之外，不放进 .app-shell 里 ★
         原先 <PasswordGate /> 写在 v-else 的 app-shell 内，登录前/解锁屏/库故障屏
         三条分支上都挂不到 —— 那三处若有动作需要验证，弹窗根本不出现，
         Promise 也不会兑现，调用方会永久 await。本组件是纯浮层、无业务依赖，
         移到这里让任何界面状态下都能弹。 -->
  <OpCodeGate />

  <!-- 自建悬停提示层（Beta.324 / #437）：全站单例，挂在所有分支之外，
       连登录门禁、数据库故障屏上的按钮也能用。事件在 document 上委托，
       模板里各处 title 无需改动。 -->
  <AppTooltip />
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 移除 toggleImmersive 导入（退出控件已移入书写模块，App 不再直接切沉浸） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 引入 MCP_STATUS 事件名，浮窗广播工作态 → App 挂 mcp-active 模式类 */
import { store, bootApp, goto, setTheme, findOpen, findClose, findState, bus, MCP_STATUS, installSearchWindowState, initTabs, installImmersiveKeys } from './store';
import { installTabShortcuts } from './composables/useTabShortcuts';
import { requestNewPost, resumePendingNewPost, cancelPendingNewPost } from './composables/useNewPost';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 界面操作执行端（白名单动作 + 白名单按钮） */
import { runUiAct } from './composables/useUiAct';
import { toast, toastInfo, errText, errRaw } from './feedback';
import { t } from './i18n';
import { A } from './api';
import Icon from './components/Icon.vue';
import TitleBar from './components/TitleBar.vue';
import Sidebar from './components/Sidebar.vue';
import TabBar from './components/TabBar.vue';
import UserGate from './components/UserGate.vue';
import RegionModal from './components/RegionModal.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · MCP 删除确认框（AI 删除必须由人在应用内点允许） */
import McpConfirmDialog from './components/McpConfirmDialog.vue';
import ToastHost from './components/ToastHost.vue';
import OpCodeGate from './components/OpCodeGate.vue';
import Modal from './components/Modal.vue';
import OpCodeResetDialog from './components/OpCodeResetDialog.vue';
import PasswordDialog from './components/settings/PasswordDialog.vue';
import QaDialog from './components/settings/QaDialog.vue';
import RecoverForm from './components/RecoverForm.vue';
import {
  useGlobalDialogsState,
  closeGlobalDialog,
  takeDone
} from './composables/useGlobalDialogs';
import FindBar from './components/FindBar.vue';
import ContextMenu from './components/ContextMenu.vue';
import FloatLog from './components/FloatLog.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 挂载 MCP 工作浮窗 */
import McpWorkFloat from './components/McpWorkFloat.vue';
import PackPassModal from './components/PackPassModal.vue';
import AppTooltip from './components/AppTooltip.vue';
import { installErrorCapture } from './debug';
import { confirm } from './composables/useConfirm';
import { installContextMenu, ctxMenuState, ctxPick, closeCtxMenu } from './composables/useContextMenu';
import { installAppearanceSync } from './composables/useAppearanceSync';
import Home from './pages/Home.vue';
import RegionView from './pages/RegionView.vue';
import PostView from './pages/PostView.vue';
import Taxonomy from './pages/Taxonomy.vue';
import PostsPage from './pages/PostsPage.vue';
import TrashPage from './pages/TrashPage.vue';
import LanShare from './pages/LanShare.vue';
import SettingsPage from './pages/SettingsPage.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 引入工具页 */
import ToolsPage from './pages/ToolsPage.vue';
import AboutPage from './pages/AboutPage.vue';
/* ★ Beta.388：收藏夹页面（由浮层改造而来，用户：「收藏夹应当是页面而非浮窗」） */
import FavoritesPage from './pages/FavoritesPage.vue';
import GuidePage from './pages/GuidePage.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 统一返回顶部：import 共享组件；
 * 主程序原内联 showTop/scrollTop/onScroll 与 .fade/.back-top 样式一并删除，滚动/显隐/动画归共享组件单一来源。 */
import BackToTop from './components/BackToTop.vue';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 动态滚动源：常态 .main，沉浸态 .editor-area。
 * 共享组件每次调 target() 重新取值 + 300ms rebind，切沉浸后自动换绑到新的滚动容器。 */
const mainRef = ref(null);
function topScrollTarget() {
  if (store.immersive) {
    /* Beta.384 保活 Tab 会同时存在多个 .editor-area（v-show 切换），querySelector 会取到第一个（可能是隐藏 Tab 的）。
     * 用 offsetParent 过滤出真正可见的那个滚动源；找不到时回退 mainRef，避免按钮失效。 */
    const areas = document.querySelectorAll('.app-shell .editor-area');
    for (const el of areas) if (el.offsetParent !== null) return el;
    return mainRef.value;
  }
  return mainRef.value;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · MCP 工作态：由浮窗广播（单一来源，不重复轮询服务），驱动全局滤镜 */
const mcpActive = ref(false);
function onMcpStatus(s) {
  mcpActive.value = !!(s && s.running);
}

/* 文档页保活实例清单（Beta.384）：只渲染「已激活过且未被 LRU 淘汰」的 post Tab。
 * 过滤条件必须同时看 page === 'post'：一个 Tab 可能在文档页与列表页之间导航，
 * 它变成列表页后就不该再占着一个 PostView 实例。 */
const postAliveTabs = computed(() => store.tabs.filter(t => t.alive && t.page === 'post'));

/* 进入业务界面（登录成功 / 自动恢复）才初始化 Tab。
 * 登录门阶段不能建：否则会给「尚未登录的用户」造一个首页 Tab，
 * 换用户时又得先清一遍，等于把账户隔离交给清理逻辑兜底。 */
watch(
  () => store.mode,
  m => {
    if (m === 'app') initTabs();
  },
  { immediate: true }
);
// 分区弹窗（侧栏流程）本地状态：null=关闭，{}=新建，{id,...}=编辑。
// ★ 原 store.ui.regionModal/regionEdit 双路径已收敛为纯 props/emit：
//   打开由 RegionNav/RegionView 通过 bus 事件「region-modal:open」请求，
//   关闭/保存在本组件持有并广播「region-modal:closed」供 RegionView 刷新。
const regionModal = ref(null);
function onRegionModalClose() {
  regionModal.value = null;
  bus.emit('region-modal:closed');
  /* ★ Beta.385：用户关掉了分区弹窗 —— 本次「新建文档」的意图必须作废。
     不作废的后果很隐蔽：下次他从侧栏主动建一个分区，保存成功后会被
     resumePendingNewPost() 突然拽进文档编辑页（那是他此刻并不想干的事）。 */
  cancelPendingNewPost();
}
function onRegionSaved() {
  regionModal.value = null;
  bus.emit('region-modal:closed');
  // 新建分区后不跳转页面：侧栏流程常发生在「文档编辑中」，一跳到 RegionView 就会丢掉
  // 用户正在写的草稿位置。列表刷新已由 RegionModal 内部 await refreshRegions() 完成，
  // 新分区会直接出现在侧栏，用户需要进入时自行点击即可。
  //
  // ★ Beta.385 例外：若这次建分区是「点新建文档却没分区」被拦下来的续体，
  //   保存后要接着把那次新建完成（用户的本意就是新建文档）。
  //   没有待续意图时此调用是空转，不影响上面的既有行为。
  resumePendingNewPost();
}
// 打开分区弹窗的请求入口（RegionNav 新建 / RegionView 编辑走此事件）
function onRegionModalOpen(v) {
  regionModal.value = v || {};
}
// 编辑脏状态实时上报主进程，供「退出」菜单询问未保存修改
watch(
  () => store.dirty,
  v => {
    try {
      A.setUnsaved(!!v);
    } catch (e) {}
  },
  { immediate: true }
);
// 系统时钟异常告警（主进程检测到时间回拨/异常时填充）
const clockAlert = ref(null);
// 完整性告警条的「收起」状态：仅在本次会话内隐藏，下次启动仍会重新显示
// （这是刻意的 —— 若重启后就不再提示，等于给了攻击者一个「点掉就干净」的窗口）
const integrityDismissed = ref(false);
const integrityBusy = ref(false);
const dbTampered = computed(
  () => !integrityDismissed.value && !!(store.integrity && store.integrity.db && store.integrity.db.compromised)
);
const appTampered = computed(
  () => !integrityDismissed.value && !!(store.integrity && store.integrity.app && store.integrity.app.ok === false)
);
// 程序主体（app.asar）是否由可执行文件内部嵌的 Electron 校验守护。
// asar 部署下恒为 true：此时本模块的自检只覆盖 app.asar 之外的 unpacked 文件，
// 文案需据此声明「主体那一层不由这里负责」，避免用户误读成「主程序被换了」。
const appAsarGuarded = computed(() => {
  const a = store.integrity && store.integrity.app;
  if (!a) return false;
  return a.asarGuarded !== false && a.scope !== 'app-files';
});
// 程序文件差异的简要说明（被改/被删/被增，各取前几个文件名，避免告警条过高）
const appTamperedDetail = computed(() => {
  const a = store.integrity && store.integrity.app;
  if (!a) return '';
  const parts = [];
  if (a.modified && a.modified.length)
    parts.push(t('shell.integrityModified', { n: a.modified.length, list: a.modified.slice(0, 3).join('、') }));
  if (a.missing && a.missing.length)
    parts.push(t('shell.integrityMissing', { n: a.missing.length, list: a.missing.slice(0, 3).join('、') }));
  if (a.added && a.added.length)
    parts.push(t('shell.integrityAdded', { n: a.added.length, list: a.added.slice(0, 3).join('、') }));
  return parts.join('；');
});
function dismissIntegrity() {
  integrityDismissed.value = true;
}
/**
 * 人工确认「接受当前数据内容为签名基准」。
 * 这是唯一能清除数据完整性告警的路径，且动作本身会写进审计链 ——
 * 因此「谁把基准挪了」同样有迹可循。二次确认不可省：
 * 一旦重建，此前「库被改过」的哈希证据就再也对不上了。
 */
async function rebuildBaseline() {
  const yes = await confirm(t('shell.integrityRebuildConfirmBody'), {
    title: t('shell.integrityRebuildConfirmTitle'),
    danger: true
  });
  if (!yes) return;
  integrityBusy.value = true;
  try {
    const r = await A.acceptIntegrityBaseline(store.user ? store.user.id : null);
    // 后端已收敛为纯数据返回（成功 {writable}，失败走 throw 进 catch），故此处判 `if (r)`
    if (r) {
      toast(t('shell.integrityRebuilt'), 'ok');
      integrityDismissed.value = true;
      await bootApp(); // 重新拉取状态，让只读态与横幅同步刷新
    } else {
      toast(t('shell.integrityRebuildFailed'), 'err');
    }
  } catch (e) {
    toast(t('shell.integrityRebuildFailed') + '：' + errText(e), 'err');
  } finally {
    integrityBusy.value = false;
  }
}
/* ---------- Ctrl+F 页面内查找 ----------
 * 为什么必须自己装监听：Electron 的 BrowserWindow 默认【没有】 Chromium 自带的
 * 查找条（那是 Chrome 浏览器的 UI，不是渲染引擎的能力），不装的话 Ctrl+F 什么都不发生。
 *
 * 与 installNavShortcuts（Alt+←/→）的键位互不冲突：那边遇到 ctrlKey/metaKey 直接 return。
 * 但仍要在**捕获阶段之外的冒泡路径**上 preventDefault，否则在某些平台上会触发
 * 宿主窗口的默认行为（本应用 frame:false，虽无原生菜单栏，保险起见仍拦下）。
 *
 * Escape 的关闭不在这里做 —— 由 FindBar 输入框上的 @keydown.esc 负责（焦点在输入框内），
 * 这样用户在页面里按 Esc 不会误关查找框（正文点击后焦点在 body 上）。
 *
 * ============================ #FIND_WHITELIST ============================
 * ★★★ Beta.183：查找只在「文章页面」可用 —— 非文章页面按 Ctrl+F 静默无反应 ★★★
 * ★★★ Beta.219：白名单扩至「局域共享文档详情页」（.post-read 只读视图）★★★
 * ★★★ Beta.315（#418）：白名单再扩至「文档编辑态」（.edit-layout）★★★
 *
 * 【为什么补这一刀】
 *   查找条挂在 .app-shell 内、所有页面共用，可见性只看 findState.open，
 *   与当前是哪一页**完全无关**（FindBar.vue 的 v-if）。
 *   用户 Beta.179 反馈过「其它页面也能唤出搜索」，当时的处置是在 nav.js 里加
 *   _clearFindOnNavigate() —— 那只能治**切页后残留**，治不了「在新页面上直接按 Ctrl+F」，
 *   因为后者根本不经过导航栈、没有触发点。需求从未真正满足，本轮补齐。
 *
 * 【什么算「文章页面」】
 *   Beta.183 口径：文档详情页的**查看模式**。首页 / 全局搜索 / 所有文档 / 分区详情 /
 *   聚合管理 / 回收站 / 设置 / 关于 / 软件说明 一律禁止。
 *   Beta.219 扩围：**局域共享文档详情页**（.post-read 只读视图）也允许 ——
 *   它与本机查看模式同构（标题 + 字段数据 + 正文），在那里查找同样有意义。
 *   共享页的**列表视图**仍禁止（与所有文档页同口径：卡片列表无正文可查）——
 *   .post-read 只在详情分支（v-else）渲染，列表视图天然没有这个锚点。
 *   全局搜索页与所有文档页虽然**显示文档标题**，但只用 PostCard 卡片渲染，
 *   没有正文、没有 .post-main、也没有 [data-find-scope] —— 在那里"查找"没有意义。
 *   Beta.315（#418）再扩围：**编辑态**（.edit-layout）也允许 —— 用户在改稿时要
 *   在「标题 / 字段 / 正文」里定位文字，需求与查看态同样成立。编辑态的查找范围
 *   与引擎在 utils/postFind.js（转调 utils/editFind.js 混合引擎）实现，此处只放行。
 *
 * ★ 判据用 DOM 锚点（.post-main / .post-read / .edit-layout），**不是** store.page。
 *   三者在查看模式下都与 page==='post' 等价，但**编辑模式**下只有 .edit-layout 认得
 *   （编辑态仍是 store.page === 'post'，但 .post-main 不渲染）。三个锚点并置即
 *   「查看本机 / 查看共享 / 编辑」三态全放行，其余页面三者皆无 → 自动静默。
 *   editing 是 PostView.vue 的**局部** ref，App.vue 读不到也不必读——锚点自治。
 *
 * ★ DOM 锚点只用于判定「当前是不是文章页」：
 *     · 前端查找条（src/components/FindBar.vue）靠它决定要不要渲染；
 *     · 查找引擎（src/utils/postFind.js）查看态把范围限定为
 *       `.page-head .title-selectable`（标题）+ `.post-main .fields-card`（字段数据）+
 *       `.post-main .post-content`（正文）；共享详情页对应 `.post-read` 下的
 *       pr-title / pr-fields / pr-body（同口径）；编辑态对应 editFind 的
 *       「标题输入框 + 字段填写框 + 正文（PM 装饰）」三类目标；
 *     · 历史取证脚本 electron/verify/findscope.js 的 SNAP 也曾用同一锚点（已随方案废弃归档）。
 *   用同一组锚点判页面类型，三条路径共享一份口径，不会各判各的、日后漂移。
 *
 * ★ 反例留档：不要写成 `store.page === 'post' && !editing`。理由见上。
 *   共享详情页同理：不要写成 `store.page === 'lan' && !!post`——post 是 LanShare.vue 的
 *   局部 ref，App.vue 读不到；.post-read 锚点让「只在详情视图可用」自动成立。
 *
 * ★ 与本函数同级的还有两条路径，**三条缺一不可**（详见 nav.js:48 的注释）：
 *     · 导航路径（切页）→ nav.js 的 _clearFindOnNavigate 负责收尾
 *     · 按键路径（Ctrl+F）→ 就是下面这段
 *     · 点击路径（页头按钮）→ PostView.vue 的按钮只在 !editing 分支渲染；
 *       共享详情页的按钮在 LanShare.vue 的 .pr-bar 内（只读视图无编辑态，直接渲染）
 *       （Beta.315 起编辑态无此按钮，入口统一走 Ctrl+F）
 */
function canFindHere() {
  // Beta.219：.post-read = 局域共享文档详情页（LanShare.vue 只读视图，v-else 分支）。
  // 共享列表视图不渲染 .post-read → Ctrl+F 仍静默，与「所有文档页禁止」口径一致。
  // Beta.315（#418）：.edit-layout = 文档编辑态（标题/字段/正文混合查找）。
  return !!(
    document.querySelector('.post-main') ||
    document.querySelector('.post-read') ||
    document.querySelector('.edit-layout')
  );
}

/* 数据库不可用屏：让用户重新指向含有效 archive.db 的目录（如从备份恢复后）。
 *
 * ★ 主进程 app:repairDataDir 现在会在**当前进程内重新打开数据库**并重置
 *   state.dbError，因此这里拿到 ok 后直接用 bootApp() 重跑启动流程即可进入界面，
 *   无需重启进程。此前只 reload 页面 —— 重载的是同一个损坏进程，用户看到的
 *   还是同一张错误屏，必须手动杀进程重启（本次修复的核心问题）。
 *   不做复制，避免覆盖好库。 */
async function recoverDataDir() {
  try {
    const r = await A.repairDataDir();
    // 用户取消选择：静默保持错误屏
    if (!r) return;
    if (!r.ok) {
      // 选中目录的库仍打不开（同样损坏 / 被占用）：留在错误屏并说明原因
      store.dbErrorMessage = r.reason || t('shell.dbStillUnavailable');
      return;
    }
    // 重载成功：重跑启动流程，直接进入业务界面（若库已加密则进入解锁门）
    await bootApp();
  } catch (e) {
    store.dbErrorMessage = errText(e);
  }
}
function quitApp() {
  try {
    A.appQuit();
  } catch (e) {
    window.close();
  }
}

/* ---------- 数据库不可用屏：从备份恢复 ---------- */
const restoreModal = ref(null);
function restoreFromBackup() {
  restoreModal.value = {
    title: t('settings.restoreTitle'),
    desc: t('settings.restoreDesc'),
    action: async pass => {
      try {
        const r = await A.storageRestore({ pass: pass || '' });
        if (r) {
          toast(t('settings.restoreDone', { n: 1 }));
          restoreModal.value = null;
          await bootApp(); // 重跑启动流程：恢复成功则进入界面/解锁门/登录门
        }
      } catch (e) {
        store.dbErrorMessage = errText(e);
      }
    }
  };
}

function onFindKey(e) {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F')) {
    // ★ 非文章页面：静默无反应。
    //   连 preventDefault 也不做 —— 本应用 frame:false、无原生菜单栏，
    //   Electron 侧不存在「默认查找」可触发（见本函数上方注释的论证），
    //   不拦不会有副作用；而拦了反而"假装处理了"，掩盖行为差异。
    //   ★ 但**已打开的**查找条必须关掉：否则在文档页开着查找、再通过页面内链接
    //     （如卡片点击 / 作者链接）跳到列表页后，查找条会跟着过来 ——
    //     这类跳转同样走 goto()，会被 nav.js 兜住；这里是防御性的第二道。
    if (!canFindHere()) {
      if (findState.open) findClose();
      return;
    }
    e.preventDefault();
    // 已打开时再按一次 Ctrl+F：视为「重新输入关键词」。FindBar 的 watch 会重新
    // focus + select，用户直接打字即替换旧词，符合浏览器习惯。
    findOpen();
  }
}

/* 右键菜单的卸载句柄（onMounted 里赋值，onBeforeUnmount 里调用） */
let uninstallCtxMenu = null;
/* 标签快捷键的卸载函数（同上） */
let uninstallTabKeys = null;
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 沉浸 Escape 监听卸载句柄（onMounted 装、onBeforeUnmount 注销） */
let uninstallImmersiveKeys = null;

// 主进程的 reason 是 errKey 编码串（'sys.clockRollback|{"n":3}'），翻译逻辑收在 feedback.errRaw。
// 必须声明在 <script setup> 顶层，模板第 112 行以函数形式调用 reasonText(clockAlert.reason)。
const reasonText = errRaw;

/* ---------- 全局浮窗（CloseBook.403）----------
 * 四个浮窗的统一渲染宿主。状态来自 useGlobalDialogs 单一来源；这里只做两件事：
 * ① close —— 关闭对应一路；
 * ② done —— 先关窗，再调用发起方登记的业务回调（刷新徽标 / markVerified 等）。
 * 回调取一次即清（takeDone），防止下次打开误用上一次的回调。 */
const globalDialogs = useGlobalDialogsState();
function closeGlobal(key) {
  closeGlobalDialog(key);
}
function onGlobalDone(key) {
  closeGlobalDialog(key);
  const fn = takeDone(key);
  if (fn) fn();
}

bootApp()
  .then(() => {
    // 启动校验审计链：异常立即告警
    if (store.auditChain && !store.auditChain.ok) {
      toast(t('shell.auditChainBad', { detail: store.auditChain.detail }), 'err');
    }
  })
  .catch(e => {
    console.error(e);
    store.booted = true;
  });

onMounted(() => {
  // 跨窗口外观实时同步 + 独立搜索窗口开关状态（侧栏搜索项 active 态）
  installAppearanceSync();
  installSearchWindowState();
  // 调试模式开启时，捕获前端运行错误并上报完整堆栈到运行日志
  installErrorCapture();
  // 分区弹窗（侧栏流程）打开请求：RegionNav/RegionView 通过 bus 事件请求
  bus.on('region-modal:open', onRegionModalOpen);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 订阅 MCP 工作态，驱动界面滤镜 */
  bus.on(MCP_STATUS, onMcpStatus);
  // Ctrl+F 页面内查找（详见 onFindKey 注释）
  window.addEventListener('keydown', onFindKey);
  /* 右键菜单（Beta.169 需求 3）：非按钮文字与图片可选择后右键复制。
   * 菜单位于主进程（原生 Menu.popup），这里只负责上报"右击了什么"。
   * 捕获阶段监听 —— 见 installContextMenu 注释。 */
  uninstallCtxMenu = installContextMenu();
  // 标签页快捷键（Ctrl+T/W/Tab/1..9）。主进程已拦一层，这里是渲染端那层，两处同一套判定。
  uninstallTabKeys = installTabShortcuts();
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 安装沉浸态 Escape 退出监听（返回注销函数）
  uninstallImmersiveKeys = installImmersiveKeys();
  // 启动后异步拉一次局域网共享状态，写入全局 store，
  // 供 RegionNav/RegionView 等其他组件读取「已共享分区」徽标。失败静默降级。
  A.lanStatus()
    .then(s => {
      if (s) {
        store.lanEnabled = !!s.enabled;
        // ★ Beta.168：关闭态一律写空。后端 lan:getStatus 已按 enabled 收口，
        // 这里再兜一道 —— store.lanShared 是徽标的唯一数据源，一旦残留，
        // 侧栏分区上的「已共享」标记在关闭共享后不会消失。
        store.lanShared = s.enabled && Array.isArray(s.sharedRegions) ? s.sharedRegions.slice() : [];
      }
    })
    .catch(() => {});
  // 订阅主进程时钟异常告警（系统时间回拨/异常）
  if (A.onClockAlert)
    A.onClockAlert(d => {
      clockAlert.value = d;
    });
  /* 时间提醒到点（Beta.398）。
   * 主进程只在**窗口已聚焦**时才推这个事件（不聚焦时它自己发系统通知），
   * 所以这里不必再判窗口状态：收到就是要弹站内提示。
   * 不在这里再调 reminderAck —— 主进程在派发前已经 markFired 占位，
   * 渲染层再 ack 一次只是重复写同一行。 */
  if (A.onReminderDue)
    A.onReminderDue(d => {
      try {
        if (!d) return;
        const when = String(d.remind_at || '').slice(11, 16);
        toastInfo(t('post.remindDueMsg', { t: when }));
        // 提醒可能刚被用户在别的设备/窗口改过，重拉一次首页与便签数据
        bus.emit('refresh');
      } catch (e) {}
    });
  /* 用户点了系统通知 → 跳到对应实体。
   * 跳转写法照抄下方 onTrayNavigate：同样走 goto('post', {id})，
   * 便签没有独立页面，回首页并把便签板拉起来即可。 */
  if (A.onReminderJump)
    A.onReminderJump(d => {
      try {
        if (!d) return;
        if (d.entityType === 'post' && d.entityId) {
          goto('post', { id: d.entityId });
          return;
        }
        goto('home');
        bus.emit('refresh');
      } catch (e) {
        console.warn('reminder jump', e);
      }
    });
  // 主进程请求「未保存修改」确认（点关闭按钮 / 托盘「退出」）。
  // 原先主进程用 dialog.showMessageBoxSync —— 系统级同步阻塞模态，在 frame:false 的
  // 无边框窗口上关闭后不归还焦点，会导致键盘输入失效（必须重开窗口）。
  // 现改为渲染进程用应用内 ConfirmDialog 询问，再把结果回执给主进程。
  if (A.onConfirmClose)
    A.onConfirmClose(async d => {
      // 文案按 kind 在渲染层取本地化文本：主进程只发 kind（见 window.js askRendererThen），
      // 不在主进程拼中文 —— 那边拿不到 i18n 字典，拼了就是三语切换后的漏网文本。
      const kind = d && d.kind;
      const message =
        kind === 'quit'
          ? t('shell.confirmQuit')
          : kind === 'hide'
            ? t('shell.confirmHide')
            : (d && d.message) || t('shell.unsavedFallback');
      let ok;
      try {
        ok = await confirm(message, { title: t('shell.unsavedTitle'), danger: true });
      } catch (e) {
        ok = false;
      }
      try {
        A.confirmCloseResult(ok);
      } catch (e) {}
    });
  // 截图/自动化测试钩子：主进程 send('e2e:goto', 'home' | 'region:1' | 'post:1' | 'post:new:1' | 'search:kw' | 'taxonomy' | 'settings' | 'about' | 'theme:dark')
  //
  // ★ readonly:1 / readonly:0 —— 切换只读态，让 .readonly-bubble 真的渲染出来。
  //   存在的理由：`--verify` 验证脚本必须在**真实渲染的 DOM** 上测该气泡的
  //   范围排除行为。曾试图用「手工 createElement 合成一个同样 class 的 div」代替，
  //   结果连续两轮得出互相矛盾的结论 —— 合成元素复刻不出
  //   「Vue 组件 + scoped 样式 + 真实父级布局」的组合，子元素的计算 display
  //   会变（inline vs block），而 content-visibility 对 inline 是**静默失效**的。
  //   ★ 教训：验证生产行为时，被测对象必须是生产真正渲染出来的那个东西。
  A.onE2e &&
    A.onE2e(async cmd => {
      try {
        if (cmd.startsWith('theme:')) {
          await setTheme(cmd.slice(6));
          return;
        }
        if (cmd.startsWith('search:')) {
          goto('search', { q: cmd.slice(7), auto: true });
          return;
        }
        if (cmd.startsWith('post:new:')) {
          // 无分区时 requestNewPost 会拦下并弹新建分区（Beta.385）
          requestNewPost({ regionId: Number(cmd.slice(9)) });
          return;
        }
        if (cmd.startsWith('post:')) {
          goto('post', { id: Number(cmd.slice(5)) });
          return;
        }
        if (cmd.startsWith('region:')) {
          goto('region', { id: Number(cmd.slice(7)) });
          return;
        }
        if (cmd.startsWith('settings:')) {
          goto('settings', { sec: cmd.split(':')[1] });
          return;
        }
        if (cmd.startsWith('readonly:')) {
          store.writable = cmd.slice(9) !== '1';
          return;
        }
        if (cmd === 'lanshare') {
          goto('lanshare', {});
          return;
        }
        goto(cmd, {});
      } catch (e) {
        console.warn('e2e', e);
      }
    });
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 界面操作：
   * 白名单动作（navigate / open_post / new_post / click），执行完必须回执。
   * 不回执的后果是主进程等 5s 超时、AI 以为没做成而反复重试（一次点击变成连点）。 */
  if (A.onUiAct)
    A.onUiAct(async d => {
      const pages = { home: 'home', search: 'search', taxonomy: 'taxonomy', tools: 'tools', settings: 'settings', about: 'about', lanshare: 'lanshare' };
      const r = await runUiAct(d, { goto, requestNewPost, pages });
      try {
        A.uiActResult(d && d.requestId, r);
      } catch (e) {}
    });
  // 托盘菜单导航意图：用户点击托盘弹窗的「最近浏览」项或「新建文档」时，
  // 由主进程转发（electron/ipc/tray.js → window.sendTrayNavigate）。
  // 锁定态下主进程根本不转发（主窗口停在解锁页，意图无人消费），故此处无需再判。
  if (A.onTrayNavigate)
    A.onTrayNavigate(d => {
      try {
        if (!d || d.page !== 'post') return;
        if (d.id) {
          goto('post', { id: d.id });
          return;
        }
        if (d.editing) requestNewPost({ regionId: d.regionId || null });
      } catch (e) {
        console.warn('tray navigate', e);
      }
    });
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onFindKey);
  if (uninstallCtxMenu) uninstallCtxMenu();
  if (uninstallTabKeys) uninstallTabKeys();
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 注销沉浸 Escape 监听（防残留）
  if (uninstallImmersiveKeys) uninstallImmersiveKeys();
  bus.off('region-modal:open', onRegionModalOpen);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 注销 MCP 工作态订阅 */
  bus.off(MCP_STATUS, onMcpStatus);
});
</script>

<style scoped>
.boot-screen {
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  /* Beta.289：boot 屏内容渐显（关键帧 app-fade-in 定义在 base.css 全局，此处仅引用）。
   * Beta.344：不能用 fill-mode: both —— 会让 Chromium 维持特殊合成状态、破坏后代
   * backdrop-filter 采样。
   * 2026-11-05：用户要求「恢复开屏动画」。默认 none 时首帧以 opacity:1 绘制、
   * 起播才跳回 0，观感是闪一下而不是淡入 —— 改用 backwards 同时满足两件事：
   * 起播前应用 from（看得到淡入），结束后不保留合成状态（不破坏玻璃采样）。
   * 与 .app-shell / .gate 三屏口径一致。 */
  animation: app-fade-in 0.36s ease-out backwards;
}
.boot-logo {
  width: 64px;
  height: 64px;
  border-radius: var(--radius-lg);
  display: grid;
  place-items: center;
  background: var(--accent);
  color: var(--accent-text);
  font-size: 28px;
  font-weight: var(--fw-bold);
}
.boot-name {
  font-weight: var(--fw-semibold);
  font-size: 16px;
}
.boot-tip {
  color: var(--text-3);
  font-size: 12px;
}
.db-error-screen {
  gap: 14px;
  padding: 0 32px;
}
.boot-logo.err {
  background: var(--danger);
}
.boot-tip.err-title {
  color: var(--danger);
  font-size: 15px;
  font-weight: var(--fw-semibold);
}
.db-error-msg {
  max-width: 520px;
  text-align: center;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.6;
  background: var(--surface-3);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px 16px;
  word-break: break-all;
}
.db-error-actions {
  display: flex;
  gap: 12px;
}
.db-error-hint {
  max-width: 520px;
  text-align: center;
  color: var(--text-3);
  font-size: 12px;
  line-height: 1.6;
}

/* 完整性告警条（数据/程序文件被改动）。放在只读气泡上方，避免两者重叠。
   与 .clock-alert 同一视觉语言（danger 系），但支持多行与操作按钮 —— 
   因为这条不是「知道了」就能收场的提示，用户需要读原因并做出处置。 */
.integrity-alert {
  position: fixed;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--z-modal);
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(720px, 92vw);
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--danger-weak);
  color: var(--danger);
  border: 1px solid var(--danger);
  font-size: 13px;
  line-height: 1.6;
  box-shadow: 0 8px 24px color-mix(in srgb, var(--danger) 30%, transparent);
}
.integrity-alert .ia-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.integrity-alert .ia-row :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.integrity-alert .ia-text {
  flex: 1;
}
.integrity-alert .ia-btn {
  flex: none;
  align-self: center;
  padding: 5px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--danger);
  background: transparent;
  color: var(--danger);
  font-size: 12px;
  font-weight: var(--fw-semibold);
  cursor: pointer;
}
.integrity-alert .ia-btn:hover:not(:disabled) {
  background: var(--danger);
  color: var(--accent-text);
}
.integrity-alert .ia-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.integrity-alert .ia-close {
  align-self: flex-end;
  padding: 3px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--danger);
  background: transparent;
  color: var(--danger);
  font-size: 12px;
  cursor: pointer;
}
.integrity-alert .ia-close:hover {
  background: var(--danger);
  color: var(--accent-text);
}

/* 只读模式悬浮气泡 */
.readonly-bubble {
  position: fixed;
  top: 52px;
  left: 16px;
  z-index: var(--z-hint);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: var(--radius);
  background: var(--danger-weak);
  color: var(--danger);
  border: 1px solid var(--danger);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 统一阴影向浅对齐：只读气泡硬编码投影改用共享浅阴影 token（保留 danger 语义辉光动画） */
  box-shadow: var(--shadow);
  animation: ax-pulse-glow 2s ease-in-out infinite;
}
/* 系统时钟异常告警条 */
.clock-alert {
  position: fixed;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--z-hint);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 92vw;
  padding: 9px 14px;
  border-radius: var(--radius);
  background: var(--danger-weak);
  color: var(--danger);
  border: 1px solid var(--danger);
  font-size: 13px;
  font-weight: var(--fw-medium);
  box-shadow: 0 6px 20px color-mix(in srgb, var(--danger) 28%, transparent);
}
.clock-alert .ca-text {
  flex: 1;
}
.clock-alert .ca-close {
  flex: none;
  border: 1px solid var(--danger);
  background: transparent;
  color: var(--danger);
  border-radius: var(--radius-sm);
  padding: 4px 12px;
  cursor: pointer;
  font-size: var(--fs-sm);
}
.clock-alert .ca-close:hover {
  background: var(--danger);
  color: var(--accent-text);
}
/* 只读模式下所有编辑按钮禁用样式 */
.app-shell.readonly .btn:not(:disabled)[data-edit-btn] {
  opacity: 0.4;
  pointer-events: none;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 删除主程序内联 .back-top / .fade-* 样式：
 * 返回顶部按钮已迁入共享组件 BackToTop.vue，样式（定位/动效/wire 覆盖）随之收敛到该组件单一来源；
 * 保留 Beta.475 的位移动效语义（共享组件已有 opacity+translateY 显隐与 hover translateY）。 */

/* 黑白线框主题：启动 logo 原本是实心色块（--accent 在本主题 = 墨色 #111），
 * Beta.341 用户要求「图标不要斜线」，故改白底 + 墨色描边，不再铺 --fill-line。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 返回顶部按钮 wire 覆盖已迁共享组件 BackToTop.vue（scoped 对所有窗口生效），
 * 本条只保留 boot-logo；原 .back-top 选择器移除，避免与共享组件重复实现。 */
[data-theme='wire'] .boot-logo {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--text);
}
[data-theme='wire'] .boot-logo.err {
  background: var(--surface);
  color: var(--text);
}
</style>
