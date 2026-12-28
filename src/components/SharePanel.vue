<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 头部按钮成组：自动外边距从刷新移到标题，消除刷新孤立在左的割裂布局 -->
<template>
  <Mask mask-class="sp-mask" @close="$emit('close')">
    <template #default="{ requestClose }">
      <div class="sp-drawer">
        <!-- ★ Beta.348：× 从右上角换到左上角。抽屉贴窗口右缘、顶到标题栏，
           右上角的 × 与窗口系统「关闭程序」按钮几乎重叠，点它容易误关整个程序。
           DOM 顺序仍是「标题 → 按钮」（读屏先读标题），用 CSS row-reverse 只换视觉，
           不牺牲可访问性；标题随之靠右。 -->
        <div class="sp-head">
          <h2>
            <span class="sp-head-ico"><Icon name="lan-share" :size="15" /></span>
            <span class="sp-head-txt">{{ t('lanshare.myShare') }}</span>
          </h2>
          <!-- ★ Beta.353：全局唯一刷新按钮 ★
               原来 5 个分区各挂一个「刷新」（其中拷贝记录与被拷排行调的是同一个
               loadCopies，纯重复），且都藏在各自行头里、想刷全量要逐个点。
               收敛为头部一个：loadAll 一次重拉状态 + 分区 + 全部榜单流水。
               head 是 row-reverse（× 贴左、标题贴右），刷新与 × 相邻成组在左。
               ★ Beta.414：DOM 顺序改为 标题 → 刷新 → 关闭，视觉即 左→右：关闭 | 刷新 | 标题（用户要求两者互换）。
                 读屏顺序也更顺：先「刷新」后「关闭」。
               ★ Beta.405：分组推力由标题的 margin-inline-start:auto 承担（不再是刷新
                 自己的 margin-inline-end:auto —— 那会把刷新单独甩到最左、与 ×/标题割裂）。
               ★ CloseBook.401：仍保持全抽屉唯一，只是改成纯图标（.btn-icon 32×32）。
                 原先是带「刷新」二字的 .btn-sm，在 420px 抽屉里比标题还抢眼，
                 图标化后与旁边的 × 尺寸一致、成对收口。 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 刷新钮与关闭钮互换 DOM 顺序（标题 → 刷新 → 关闭） -->
          <button class="btn btn-icon sp-refresh"
            :disabled="busy"
            :title="t('common.refresh')"
            :aria-label="t('common.refresh')"
            @click="loadAll"
          >
            <Icon name="refresh" :size="15" />
          </button>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 关闭钮与刷新钮互换 DOM 顺序（标题 → 刷新 → 关闭），视觉 关闭在最左、刷新其右 -->
          <!-- requestClose 先播退场动画再真正关闭抽屉 -->
          <button class="btn btn-icon" @click="requestClose" :title="t('common.close')" :aria-label="t('common.close')">
            <Icon name="x" :size="16" />
          </button>
        </div>

        <div class="sp-body">
          <!-- 总开关 -->
          <div class="sp-row sp-switch sp-master">
            <div class="sp-switch-txt">
              <b>{{ t('lanshare.enableSwitch') }}</b>
              <p class="sp-sub">{{ t('lanshare.enableDesc') }}</p>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="status.enabled"
                :disabled="busy"
                @change="toggleShare($event.target.checked)"
              />
              <span class="slider"></span>
            </label>
          </div>

          <div v-if="status.enabled" class="sp-section">
            <!-- ★ CloseBook.401：三个开关收成一张「设置组」。
                 改动前是两张独立卡片（总开关、认证、拷贝各一张，各自 12/14 内边距
                 + 独立边框），叠起来三段几乎等重的灰块，眼睛分不出主次，
                 也看不出「后两个是总开关打开后才有的子项」。
                 现在总开关独占一张强调卡，子项落进同一张列表卡里、用分隔线断开：
                 层级靠「卡 > 行」两级，不靠三段边框堆叠。 -->
            <div class="sp-group">
              <!-- 认证开关：开 = 需手工输入访问令牌；关 = 回到自动发现 -->
              <div class="sp-row sp-switch sp-auth">
                <div class="sp-switch-txt">
                  <b>{{ t('lanshare.authSwitch') }}</b>
                  <p class="sp-sub">
                    {{ t('lanshare.authDesc1') }}<b>{{ t('lanshare.authDescRotate') }}</b
                    >{{ t('lanshare.authDesc2') }}
                  </p>
                </div>
                <label class="switch">
                  <!--
                【为什么需要 ref + 手动回滚】
                这个 input 是受控的（:checked 绑 status.authEnabled），但用户在弹窗点「取消」时
                status.authEnabled 根本没变，Vue 对比新旧 vnode 发现值相同就不打补丁，
                于是浏览器里那个被手动点过的勾会留在 DOM 上 —— 开关显示「开」而实际认证仍是关。
                加 :key 也没用：key 变了要触发 patch 才生效，而父组件本就没进入 patch。
                因此取消时用 ref 把 DOM 的 checked 直接按回真实状态。
              -->
                  <input
                    ref="authSwitchEl"
                    type="checkbox"
                    :checked="status.authEnabled"
                    :disabled="busy"
                    @change="toggleAuth($event.target.checked)"
                  />
                  <span class="slider"></span>
                </label>
              </div>

              <!-- 拷贝开关：是否允许他人把本机共享的文档整篇拷走 -->
              <div class="sp-row sp-switch sp-copy">
                <div class="sp-switch-txt">
                  <b>{{ t('lanshare.copySwitch') }}</b>
                  <p class="sp-sub">
                    {{ t('lanshare.copyDesc1') }}<b>{{ t('lanshare.copyDescTo') }}</b
                    >{{ t('lanshare.copyDesc2') }}
                  </p>
                </div>
                <label class="switch">
                  <!-- 同 authSwitchEl：受控开关取消时需手动把 DOM 勾回真实状态 -->
                  <input
                    ref="copySwitchEl"
                    type="checkbox"
                    :checked="status.allowCopy"
                    :disabled="busy"
                    @change="toggleAllowCopy($event.target.checked)"
                  />
                  <span class="slider"></span>
                </label>
              </div>

              <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 「允许他人通过浏览器读取」开关行：开=根路径发阅读页并生成带令牌分享链接；关=仅说明页 -->
              <div class="sp-row sp-switch sp-web">
                <div class="sp-switch-txt">
                  <b>{{ t('lanshare.webReadSwitch') }}</b>
                  <p class="sp-sub">{{ t('lanshare.webReadDesc') }}</p>
                </div>
                <label class="switch">
                  <!-- 同 authSwitchEl：受控开关取消时需手动把 DOM 勾回真实状态 -->
                  <input
                    ref="webSwitchEl"
                    type="checkbox"
                    :checked="status.browserRead"
                    :disabled="busy"
                    @change="toggleBrowserRead($event.target.checked)"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>

            <!-- ★ CloseBook.401：连接信息收成一张「键值表」。
                 改动前是三条 flex 行各写各的：标签固定 64px、值随内容长短漂移，
                 主机名称那行还混排了输入框 + 保存按钮，视觉上根本不成列。
                 现在统一为「标签列（固定 72px）+ 值列（占满）+ 操作列（右收口）」，
                 三行的值左边界落在同一条竖线上；令牌行独占整行给值，两枚操作钮贴右。 -->
            <div class="sp-info">
              <!-- ★ CloseBook.402：接入全局 .field-inline，输入框与「保存」等高 -->
              <div class="sp-info-item field-inline">
                <span class="sp-k">{{ t('lanshare.hostNameLabel') }}</span>
                <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
                <input
                  class="input sp-hostname"
                  v-model="hostName"
                  :disabled="busy"
                  maxlength="64"
                  :placeholder="t('lanshare.hostNamePlaceholder')"
                  @keyup.enter="saveName"
                :aria-label="t('lanshare.hostNamePlaceholder')" />
                <button
                  class="btn btn-sm sp-save"
                  :disabled="busy || !hostName.trim() || hostName.trim() === status.name"
                  @click="saveName"
                >
                  {{ t('common.save') }}
                </button>
              </div>
              <div class="sp-info-item">
                <span class="sp-k">{{ t('lanshare.localAddr') }}</span>
                <span class="sp-v mono">{{ status.lanIp || '—' }}:{{ status.port }}</span>
              </div>
            </div>
            <!-- ★ CloseBook.402：令牌从键值卡里独立出来，改用全局 TokenField。
                 为什么不留在 .sp-info 内：令牌控件自带外框，嵌在卡片里是「框套框」；
                 更实际的问题是 420px 抽屉扣掉标签列与卡内边距后只剩约 270px，
                 两个文字按钮一挤，令牌值区被压得很窄。独立成块后它占满整宽，
                 标签移到上方作小标题，值区宽度翻倍。
                 ★ CloseBook.403：值区改为定宽单行 + 横向滚动，长令牌在框内往后拉选，
                 不再折行撑高；按钮文案统一为 common.copyToken / common.refreshToken。
                 复制逻辑收归 TokenField（全站唯一），这里只给 toast 反馈；
                 重置仍走本页既有的 regen()（带确认弹窗），不绕过封装。 -->
            <div class="sp-token-block">
              <span class="sp-k sp-token-label">{{ t('lanshare.token') }}</span>
              <TokenField
                :value="status.token"
                :copy-label="t('common.copyToken')"
                :refresh-label="t('common.refreshToken')"
                :busy="busy"
                @copied="toastOk(t('lanshare.tokenCopied'))"
                @copy-failed="toastErr(friendlyErr($event, t('lanshare.copyTokenFailed')))"
                @refresh="regen"
              />
            </div>
            <p class="sp-note" v-if="status.authEnabled">
              {{ t('lanshare.noteAuthOn') }}
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
              <span class="sp-link" @click="clearCached" v-agent-click :aria-label="t('lanshare.clearCached')">{{ t('lanshare.clearCached') }}</span>
            </p>
            <p class="sp-note" v-else>
              {{ t('lanshare.noteAuthOff1') }}<b>{{ t('lanshare.noteAuthOffWarn') }}</b
              >{{ t('lanshare.noteAuthOff2') }}
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
              <span class="sp-link" @click="clearCached" v-agent-click :aria-label="t('lanshare.clearCached')">{{ t('lanshare.clearCached') }}</span>
            </p>

            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 浏览器分享链接块：仅开启「允许他人通过浏览器读取」后显示；链接列表由后端 browserLinks() 单一口径下发，复制复用 TokenField -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 浏览器分享链接块（续）：块内补有效期选择与撤销链接 -->
            <div v-if="status.browserRead" class="sp-token-block sp-weblink">
              <span class="sp-k sp-token-label">{{ t('lanshare.webLinkTitle') }}</span>
              <div v-if="status.browserLinks && status.browserLinks.length" class="sp-weblinks">
                <TokenField
                  v-for="(link, i) in status.browserLinks"
                  :key="i"
                  :value="link"
                  :copy-label="t('lanshare.copyLink')"
                  @copied="toastOk(t('lanshare.linkCopied'))"
                  @copy-failed="toastErr(t('lanshare.copyLinkFailed'))"
                />
              </div>
              <p class="sp-note">{{ t('lanshare.webLinkHint') }}</p>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 分享链接有效期选择 + 过期提示 + 撤销链接（撤销即轮换令牌） -->
              <div class="sp-linkctl">
                <span class="sp-k sp-token-label">{{ t('lanshare.linkExpire') }}</span>
                <div class="sp-expire-sel">
                  <Dropdown :model-value="expireChoice" :options="expireOptions" @change="onExpirePick" />
                </div>
                <button type="button" class="btn btn-sm" :disabled="busy" @click="revokeLink">
                  {{ t('lanshare.revokeLink') }}
                </button>
              </div>
              <p v-if="status.linkExpired" class="sp-note sp-expired">{{ t('lanshare.linkExpiredTip') }}</p>
            </div>

            <!-- 分区勾选（★ Beta.363：行首「更新全部」已撤。同步广播语义并入抽屉头部
                 唯一的总刷新按钮 loadAll —— 见脚本段；两个按钮做同一件事徒增困惑） -->
            <div class="sp-rowhead sp-rowhead-first">
              <span>{{ t('lanshare.pickRegionsTitle') }}</span>
            </div>

            <div class="sp-regions">
              <label v-for="r in regions" :key="r.id" class="sp-region" :class="{ shared: isShared(r.id) }">
                <input type="checkbox" :checked="isShared(r.id)" :disabled="busy" @change="toggleRegion(r)" />
                <!-- 共享标识：与右侧分区色块对齐（同高、垂直居中） -->
                <span v-if="isShared(r.id)" class="share-flag"><Icon name="lan-share" :size="12" /></span>
                <span class="region-dot" :style="{ background: r.color }"></span>
                <span class="sp-rname">{{ r.name }}</span>
                <!-- ★ Beta.286 删掉每行一个「更新」：lanSyncNow 本就是无参数全量同步，
                     挂在单个分区旁会误导成「只更新这一个」。
                     ★ Beta.363 行首「更新全部」也一并撤：同步广播并入头部唯一的总刷新，
                     全抽屉只剩一个刷新入口，语义不再有歧义。 -->
                <span v-if="!isShared(r.id)" class="sp-unshared">{{ t('lanshare.unshared') }}</span>
              </label>
              <div v-if="!regions.length" class="sp-empty empty-row">{{ t('lanshare.noRegionsEmpty') }}</div>
            </div>

            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 访问聚合（近 7 天按日计数 + 来源 IP Top）：安全巡检用 -->
            <div v-if="visitorSummary && visitorSummary.total" class="sp-visitors sp-summary">
              <div class="sp-rowhead">
                <span>{{ t('lanshare.visitorSummaryTitle') }}</span>
              </div>
              <div v-for="d in visitorSummary.byDay" :key="d.day" class="sp-sum-row">
                {{ t('lanshare.summaryLine', { day: d.day, total: d.total, ok: d.ok, denied: d.denied }) }}
              </div>
              <div v-if="visitorSummary.topIp && visitorSummary.topIp.length" class="sp-sum-ips">
                <span v-for="x in visitorSummary.topIp" :key="x.ip" class="sp-sum-ip mono">{{ x.ip }} × {{ x.count }}</span>
              </div>
            </div>

            <!-- 访客排行（近 7 天 · 7 名）。刷新已收敛到抽屉头部（Beta.353） -->
            <div class="sp-rowhead">
              <span>{{ t('lanshare.visitorRankTitle') }}</span>
            </div>
            <div class="sp-visitors sp-rank">
              <div v-if="!rank.length" class="sp-empty empty-row">{{ t('lanshare.noVisitors') }}</div>
              <div v-for="(r, i) in rank" :key="r.ip" class="sp-vis sp-vis-peer">
                <span class="sp-rank-no">{{ i + 1 }}</span>
                <div class="sp-peer-main">
                  <span class="sp-peer-line1">
                    <span class="sp-vis-act">{{ r.host || t('lanshare.unknownHost') }}</span>
                    <span class="sp-vis-ip mono">{{ r.ip }}</span>
                  </span>
                  <span class="sp-peer-line2">
                    <span class="sp-peer-label">MAC</span>
                    <span class="mono" :class="{ 'sp-peer-dim': !r.mac }">{{ r.mac || t('lanshare.macUnknown') }}</span>
                    <span
                      v-if="r.mac"
                      class="sp-mac-from"
                      :class="'mf-' + (r.macFrom || 'unk')"
                      :title="macTip(r.macFrom)"
                      >{{ macLabel(r.macFrom) }}</span
                    >
                  </span>
                </div>
                <span class="sp-vis-ip mono">{{ t('lanshare.countTimes', { n: r.count }) }}</span>
                <span class="sp-vis-time">{{ fmtTime(r.lastTs) }}</span>
              </div>
            </div>

            <!-- 文档查看排行（近 7 天 · 7 篇）。刷新已收敛到抽屉头部（Beta.353） -->
            <div class="sp-rowhead">
              <span>{{ t('lanshare.postRankTitle') }}</span>
            </div>
            <div class="sp-visitors sp-rank">
              <div v-if="!postRank.length" class="sp-empty empty-row">{{ t('lanshare.noPostRank') }}</div>
              <div v-for="(r, i) in postRank" :key="r.postId" class="sp-vis">
                <span class="sp-rank-no">{{ i + 1 }}</span>
                <span class="sp-vis-act">{{ r.postTitle || '#' + r.postId }}</span>
                <span class="sp-vis-ip mono">{{ t('lanshare.countTimes', { n: r.count }) }}</span>
                <span class="sp-vis-time">{{ fmtTime(r.lastTs) }}</span>
              </div>
            </div>

            <!-- 文档被拷排行：谁拷得最多、几次、什么时候。刷新已收敛到抽屉头部（Beta.353） -->
            <div class="sp-rowhead">
              <span>{{ t('lanshare.copyRankTitle', { n: copyRank.length }) }}</span>
            </div>
            <div class="sp-visitors sp-rank sp-copyrank">
              <div v-if="!copyRank.length" class="sp-empty empty-row">{{ t('lanshare.noCopyRank') }}</div>
              <div v-for="(r, i) in copyRank" :key="r.postId" class="sp-cp">
                <span class="sp-rank-no">{{ i + 1 }}</span>
                <div class="sp-cp-main">
                  <span class="sp-vis-act">{{ r.postTitle || '#' + r.postId }}</span>
                  <span class="sp-cp-sub">
                    <template v-if="r.no">{{ r.no }} · </template>
                    {{ r.regionName || '—' }} · {{ t('lanshare.firstTime') }} {{ fmtTime(r.firstTs) }} ·
                    {{ t('lanshare.lastTime') }} {{ fmtTime(r.lastTs) }}
                  </span>
                  <span v-if="r.actors && r.actors.length" class="sp-cp-sub">{{
                    t('lanshare.copiers', { who: r.actors.join('、') })
                  }}</span>
                  <span v-if="r.macs && r.macs.length" class="sp-cp-sub">
                    <span class="sp-peer-label">MAC</span>
                    <span class="mono">{{ r.macs.join('、') }}</span>
                  </span>
                </div>
                <span class="sp-vis-ip mono">{{ t('lanshare.countTimes', { n: r.count }) }}</span>
              </div>
            </div>

            <!-- 拷贝记录（明细流水：谁、何时、拷走哪篇）。刷新已收敛到抽屉头部（Beta.353，
                 原按钮与「被拷排行」调的是同一个 loadCopies，属纯重复） -->
            <div class="sp-rowhead">
              <span>{{ t('lanshare.copyLogTitle', { n: copyLog.length }) }}</span>
            </div>
            <div class="sp-visitors" ref="copyEl">
              <div v-if="!copyLog.length" class="sp-empty empty-row">{{ t('lanshare.noCopyLog') }}</div>
              <div v-for="(c, i) in copyLog" :key="i" class="sp-vis sp-vis-peer">
                <span class="sp-vis-dot" :class="c.ok === false ? 'fail' : 'ok'"></span>
                <div class="sp-peer-main">
                  <span class="sp-peer-line1">
                    <span class="sp-vis-act">{{ c.host || t('lanshare.unknownHost') }}</span>
                    <span class="sp-vis-ip mono">{{ c.ip }}</span>
                  </span>
                  <span class="sp-peer-line2">
                    <span class="sp-peer-label">MAC</span>
                    <span class="mono" :class="{ 'sp-peer-dim': !c.mac }">{{ c.mac || t('lanshare.macUnknown') }}</span>
                    <span
                      v-if="c.mac"
                      class="sp-mac-from"
                      :class="'mf-' + (c.macFrom || 'unk')"
                      :title="macTip(c.macFrom)"
                      >{{ macLabel(c.macFrom) }}</span
                    >
                    <span class="sp-peer-sep">·</span>
                    <span class="sp-peer-quiet">{{
                      t('lanshare.tookAway', { title: c.postTitle || '#' + c.postId })
                    }}</span>
                  </span>
                </div>
                <span class="sp-vis-time">{{ fmtTime(c.ts) }}</span>
              </div>
            </div>

            <!-- 访客浏览记录。刷新已收敛到抽屉头部（Beta.353） -->
            <div class="sp-rowhead">
              <span>{{ t('lanshare.visitorLogTitle', { n: visitors.length }) }}</span>
            </div>
            <div class="sp-visitors" ref="visitorsEl">
              <div v-if="!visitors.length" class="sp-empty empty-row">{{ t('lanshare.noVisitorLog') }}</div>
              <div v-for="(v, i) in visitors" :key="i" class="sp-vis sp-vis-peer" :class="{ 'sp-vis-self': isSelf(v) }">
                <span class="sp-vis-dot" :class="v.ok ? 'ok' : 'fail'"></span>
                <div class="sp-peer-main">
                  <span class="sp-peer-line1">
                    <span class="sp-vis-act">{{ v.host || t('lanshare.unknownHost') }}</span>
                    <span class="sp-vis-ip mono">{{ v.ip }}</span>
                    <span v-if="isSelf(v)" class="sp-vis-tag">{{ t('lanshare.self') }}</span>
                  </span>
                  <span class="sp-peer-line2">
                    <span class="sp-peer-label">MAC</span>
                    <span class="mono" :class="{ 'sp-peer-dim': !v.mac }">{{ v.mac || t('lanshare.macUnknown') }}</span>
                    <span
                      v-if="v.mac"
                      class="sp-mac-from"
                      :class="'mf-' + (v.macFrom || 'unk')"
                      :title="macTip(v.macFrom)"
                      >{{ macLabel(v.macFrom) }}</span
                    >
                    <span class="sp-peer-sep">·</span>
                    <span class="sp-peer-quiet">{{ vLabel(v) }}</span>
                  </span>
                </div>
                <span class="sp-vis-time">{{ fmtTime(v.ts) }}</span>
              </div>
            </div>
          </div>

          <div v-else class="sp-off">
            <span class="sp-off-ico"><Icon name="lan-share" :size="26" /></span>
            <p>{{ t('lanshare.offDesc') }}</p>
          </div>
        </div>
      </div>
    </template>
  </Mask>
</template>

<script setup>
import { ref, reactive, computed, onMounted, nextTick } from 'vue';
import { A } from '../api';
import { store } from '../store';
import Mask from './Mask.vue';
import { toastOk, toastErr, friendlyErr } from '../feedback';
import { confirm } from '../composables/useConfirm';
import Icon from './Icon.vue';
import TokenField from './TokenField.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 有效期选择复用全站 Dropdown（禁原生 <select>） */
import Dropdown from './Dropdown.vue';
import { withTz } from '../utils/timefmt';
import { t } from '../i18n';

const emit = defineEmits(['close', 'updated']);

const busy = ref(false);
// 认证开关的 DOM 引用：取消确认时需手动把勾按回真实状态（见 toggleAuth 注释）
const authSwitchEl = ref(null);
// 拷贝开关同理
const copySwitchEl = ref(null);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 浏览器读取开关 DOM 引用（取消确认时把勾按回真实状态） */
const webSwitchEl = ref(null);
const hostName = ref('');
const status = reactive({
  enabled: false,
  name: '',
  port: 47373,
  token: '',
  authEnabled: true,
  allowCopy: false,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · browserRead/browserLinks 随 lan:getStatus 映射进面板状态（开关与分享链接块的数据源） */
  browserRead: false,
  browserLinks: [],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 有效期状态随 lan:getStatus 映射（linkExpireAt/linkExpired） */
  linkExpireAt: 0,
  linkExpired: false,
  sharedRegions: [],
  lanIp: '',
  lanIps: []
});
const regions = ref([]);
const visitors = ref([]);
const visitorsEl = ref(null);
const rank = ref([]);
const postRank = ref([]);
const copyLog = ref([]);
const copyRank = ref([]);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 访问聚合 / 有效期选择本地态 */
const visitorSummary = ref(null);
const expireChoice = ref(0);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 有效期下拉选项（值=小时数，0 永不过期） */
const expireOptions = computed(() => [
  { value: 0, label: t('lanshare.expireNever') },
  { value: 1, label: t('lanshare.expire1h') },
  { value: 24, label: t('lanshare.expire24h') },
  { value: 168, label: t('lanshare.expire7d') }
]);
const copyEl = ref(null);
const sharedSet = computed(() => new Set(status.sharedRegions || []));

function isShared(id) {
  return sharedSet.value.has(Number(id));
}
function vLabel(v) {
  if (v.kind === 'posts')
    return v.regionName ? t('lanshare.browseRegion', { name: v.regionName }) : t('lanshare.browseRegionPlain');
  if (v.kind === 'post')
    return v.postTitle ? t('lanshare.viewPost', { title: v.postTitle }) : t('lanshare.viewPostNo', { id: v.postId });
  if (v.kind === 'regions') return t('lanshare.browseSourcesOverview');
  if (v.kind === 'stats') return t('lanshare.viewStats');
  return v.path || t('lanshare.access');
}
// 浏览记录只展示「真正有浏览意义」的两类：浏览分区（posts）与查看文档（post）。
// regions / stats / other 仍由后端照常写入日志（保留排查能力），但不在流水里展示，
// 否则一条「查看统计」会被误读成有人看过文档。
const BROWSE_KINDS = ['posts', 'post'];
// 本机自浏览条目：后端经 HTTP 回环访问自己的共享，同样记入日志。
// 流水层保留展示（便于诊断令牌与路由问题）并加「本机」标识；仅聚合统计侧排除。
function isSelf(v) {
  return !!(v && v.self);
}

/* ---- MAC 可信度标注 ----
 * 后端 resolvePeer 会标注 mac 的来源：
 *   'arp'  本机内核邻居表实测 —— 同网段时可信
 *   'self' 对端请求头自报     —— 跨网段时的唯一来源，但**可被对端随意伪造**
 *   ''/其他 未知
 * 必须把两者在视觉上区分开，否则用户会把「自报」当成「实测」当成实锤证据。 */
function macLabel(from) {
  if (from === 'arp') return t('lanshare.macArp');
  if (from === 'self') return t('lanshare.macSelf');
  return t('common.unknown');
}
function macTip(from) {
  if (from === 'arp') return t('lanshare.macTipArp');
  if (from === 'self') return t('lanshare.macTipSelf');
  return t('lanshare.macTipUnknown');
}
// 访客时间展示：后端已统一写本地时间字符串（YYYY-MM-DD HH:MM:SS），补时区标注与全应用一致。
// 已放弃兼容历史 UTC 数据（早期 toISOString 的 'T'/'Z' 形态），只走一层直通。
function fmtTime(ts) {
  if (!ts) return '';
  return withTz(ts);
}

/**
 * 全局唯一刷新入口（Beta.353 收敛五个分区刷新 / Beta.363 合并「更新全部」）：
 *   ① 若本机已有共享分区，先调 lan:syncNow 触发后端 share.rebuild(ids) 把最新数据广播出去；
 *   ② 再重拉状态 + 分区 + 全部榜单流水。
 * 原行首「更新全部」只做 ①、头部「刷新」只做 ②，两个按钮让人误以为是两件事；
 * 合并后一个按钮诚实承担「同步 + 刷新」完整语义，且**不丢失后端 rebuild 广播能力**。
 * 同步失败不阻断刷新：仍继续 load()，并如实弹错（不静默吞掉）。
 */
async function loadAll() {
  if (sharedSet.value.size) {
    try {
      await A.lanSyncNow({});
      toastOk(t('lanshare.allUpdated'));
    } catch (e) {
      toastErr(friendlyErr(e));
    }
  }
  await load();
}

async function load() {
  try {
    status.enabled = false;
    Object.assign(status, await A.lanStatus());
    hostName.value = status.name || '';
    regions.value = await A.lanListRegions();
    if (status.enabled) {
      await loadVisitors();
      await loadRanks();
      await loadPostRanks();
      await loadCopies();
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 载入后拉访问聚合 + 按 linkExpireAt 回填有效期选择 */
      await loadSummary();
      if (status.linkExpireAt) {
        const rem = Math.round((status.linkExpireAt - Date.now()) / 3600000);
        expireChoice.value = rem >= 72 ? 168 : rem >= 12 ? 24 : 1;
      } else {
        expireChoice.value = 0;
      }
    }
  } catch (e) {
    toastErr(friendlyErr(e));
  }
}
async function loadVisitors() {
  try {
    const r = await A.lanVisitorLog();
    const all = (r && r.list) || [];
    // 只留浏览分区 / 查看文档两类；regions/stats/other 仍入库但不在此展示
    visitors.value = all.filter(v => BROWSE_KINDS.includes(v && v.kind));
  } catch (e) {
    visitors.value = [];
  }
  // 列表最新一条在底部：加载后自动滚到底，默认呈现最新访客记录
  await nextTick();
  const el = visitorsEl.value;
  if (el) el.scrollTop = el.scrollHeight;
}
async function loadRanks() {
  try {
    const r = await A.lanVisitorRank();
    rank.value = (r && r.list) || [];
  } catch (e) {
    rank.value = [];
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 访问聚合加载 + 有效期切换 + 撤销链接（轮换令牌） */
async function loadSummary() {
  try {
    visitorSummary.value = await A.lanVisitorSummary({ days: 7 });
  } catch (e) {
    visitorSummary.value = null;
  }
}
async function onExpirePick(v) {
  if (busy.value) return;
  const hours = Number(v) || 0;
  busy.value = true;
  try {
    const r = await A.lanSetLinkExpire({ hours });
    status.linkExpireAt = (r && r.expireAt) || 0;
    status.linkExpired = !!(r && r.expired);
    status.browserLinks = (r && r.browserLinks) || [];
    expireChoice.value = hours;
    toastOk(t('lanshare.linkExpire') + ' · ' + (hours === 168 ? t('lanshare.expire7d') : hours === 24 ? t('lanshare.expire24h') : hours === 1 ? t('lanshare.expire1h') : t('lanshare.expireNever')));
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}
async function revokeLink() {
  if (busy.value) return;
  const ok = await confirm(t('lanshare.revokeLink'), { danger: true });
  if (!ok) return;
  busy.value = true;
  try {
    const r = await A.lanRevokeLink();
    status.token = (r && r.token) || status.token;
    status.browserLinks = (r && r.browserLinks) || [];
    status.linkExpired = false;
    status.linkExpireAt = 0;
    expireChoice.value = 0;
    toastOk(t('lanshare.linkRevoked'));
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}
async function loadPostRanks() {
  try {
    const r = await A.lanPostViewRank();
    postRank.value = (r && r.list) || [];
  } catch (e) {
    postRank.value = [];
  }
}
/** 拷贝记录 + 被拷排行（一次拉两路；明细默认滚到最新一条） */
async function loadCopies() {
  try {
    const r = await A.lanCopyLog();
    copyLog.value = (r && r.list) || [];
  } catch (e) {
    copyLog.value = [];
  }
  try {
    const r = await A.lanCopyRank();
    copyRank.value = (r && r.list) || [];
  } catch (e) {
    copyRank.value = [];
  }
  await nextTick();
  const el = copyEl.value;
  if (el) el.scrollTop = el.scrollHeight;
}

async function toggleShare(v) {
  busy.value = true;
  try {
    const r = await A.lanSetEnabled({ enabled: v });
    Object.assign(status, r);
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 开关共享回执带 browserRead/browserLinks（首次开启生成令牌后链接同步刷新） */
    status.browserRead = !!r.browserRead;
    status.browserLinks = (r && r.browserLinks) || [];
    // 同步到全局 store，供 RegionNav/RegionView 读取
    store.lanEnabled = !!status.enabled;
    if (Array.isArray(status.sharedRegions)) store.lanShared = status.sharedRegions.slice();
    toastOk(v ? t('lanshare.enabledOn') : t('lanshare.enabledOff'));
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

async function toggleRegion(r) {
  busy.value = true;
  try {
    const r2 = isShared(r.id) ? await A.lanRemoveRegion({ regionId: r.id }) : await A.lanAddRegion({ regionId: r.id });
    status.sharedRegions = r2.sharedRegions || [];
    // 同步到全局 store，供 RegionNav/RegionView 读取
    store.lanShared = status.sharedRegions.slice();
    toastOk(
      r2.sharedRegions && r2.sharedRegions.includes(r.id)
        ? t('lanshare.regionShared', { name: r.name })
        : t('lanshare.regionUnshared', { name: r.name })
    );
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

/* Beta.363：「更新全部」按钮与其同步函数已并入头部 loadAll，此处不留孤儿实现。
   后端 lan:syncNow → share.rebuild(ids) 的广播语义由 loadAll 在有共享分区时承担。 */

async function toggleAuth(v) {
  // 开关是受控的，但取消分支下 status 不变 → Vue 不会回写 DOM，需手动把勾按回真实状态。
  const rollback = () => {
    const el = authSwitchEl.value;
    if (el) el.checked = !!status.authEnabled;
  };
  // 确认框是异步的，期间用户可能重复点开关，用 busy 挡掉重入
  if (busy.value) return rollback();
  busy.value = true;
  try {
    // 【必须用应用内 confirm，不能用 window.confirm】
    // 窗口是 frame:false 的无边框窗口，Chromium 在这种窗口上关闭原生同步模态后
    // 不把焦点归还给网页内容 —— 结果是窗口还在前台，但键盘输入再也进不去任何输入框，
    // 必须重开窗口才恢复（用户上报的「开关令牌后搜索页/新建文档页无法输入文字」）。
    // 项目其余确认弹窗早已迁到 useConfirm，这里原先漏改，Beta.161 补齐。

    // 关掉认证 = 令牌重新随广播明文分发，等于把安全等级降回加固前，必须显式确认
    if (!v) {
      const ok = await confirm(t('lanshare.confirmAuthOff'), { danger: true });
      if (!ok) return rollback();
    }
    // 关 → 开 会换发新令牌，已在连接的终端立即失效、需重新输入，故先确认。
    // 与「重新生成」按钮同一套语义：凡是让已连接终端失效的动作都要用户点头。
    const willRotate = v && !status.authEnabled;
    if (willRotate) {
      const ok = await confirm(t('lanshare.confirmAuthOn'), { danger: true });
      if (!ok) return rollback();
    }
    const r = await A.lanSetAuth({ enabled: v });
    status.authEnabled = !!r.authEnabled;
    // 关→开 时后端会换发令牌（关闭期间旧令牌可能已明文扩散），此处同步面板显示
    if (r.tokenRotated) {
      status.token = r.token || status.token;
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 换发令牌后同步刷新分享链接（旧链接含旧令牌已失效） */
      status.browserLinks = (r && r.browserLinks) || status.browserLinks;
      toastOk(t('lanshare.authOnRotated'));
    } else {
      toastOk(v ? t('lanshare.authOn') : t('lanshare.authOffNote'));
    }
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

/**
 * 切换「允许他人拷贝文档」。
 * 开启是**授予一项新的危险能力**（对方可把共享文档整篇搬走），必须显式确认；
 * 关闭无风险，直接执行不打扰用户。
 */
async function toggleAllowCopy(v) {
  // 同 toggleAuth：受控开关在取消分支下 status 不变 → Vue 不回写 DOM，需手动按回
  const rollback = () => {
    const el = copySwitchEl.value;
    if (el) el.checked = !!status.allowCopy;
  };
  if (busy.value) return rollback();
  busy.value = true;
  try {
    // 必须用应用内 confirm：无边框窗口下原生 window.confirm 会丢失焦点（见 toggleAuth 注释）
    if (v) {
      const ok = await confirm(t('lanshare.confirmCopyOn'), { danger: true });
      if (!ok) return rollback();
    }
    const r = await A.lanSetAllowCopy({ enabled: v });
    status.allowCopy = !!r.allowCopy;
    toastOk(v ? t('lanshare.copyOn') : t('lanshare.copyOff'));
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 切换「允许他人通过浏览器读取」。
 * 开启是新增暴露面（根路径发阅读页 + 分享链接内含令牌），必须显式确认；关闭直接执行不打扰。
 */
async function toggleBrowserRead(v) {
  // 同 toggleAuth：受控开关在取消分支下 status 不变 → Vue 不回写 DOM，需手动按回
  const rollback = () => {
    const el = webSwitchEl.value;
    if (el) el.checked = !!status.browserRead;
  };
  if (busy.value) return rollback();
  busy.value = true;
  try {
    if (v) {
      const ok = await confirm(t('lanshare.confirmWebReadOn'), { danger: true });
      if (!ok) return rollback();
    }
    const r = await A.lanSetBrowserRead({ enabled: v });
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 开关回执映射到本地状态：开→保存链接列表；关→清空链接块 */
    status.browserRead = !!(r && r.browserRead);
    status.browserLinks = r.browserRead ? r.browserLinks || [] : [];
    toastOk(v ? t('lanshare.webReadOn') : t('lanshare.webReadOff'));
  } catch (e) {
    toastErr(friendlyErr(e));
    rollback();
  } finally {
    busy.value = false;
  }
}

async function regen() {
  if (busy.value) return;
  // 认证开启时换令牌会让已在使用的终端立刻失联，需确认；关闭时令牌本就公开，无需打扰。
  // 同 toggleAuth：这里也必须用应用内 confirm，原生 window.confirm 在无边框窗口上会丢焦点。
  if (status.authEnabled) {
    const ok = await confirm(t('lanshare.confirmRegen'), { danger: true });
    if (!ok) return;
  }
  busy.value = true;
  try {
    const r = await A.lanRegenToken();
    status.token = r.token;
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 重生令牌后分享链接随回执刷新（旧链接失效） */
    status.browserLinks = (r && r.browserLinks) ? r.browserLinks : [];
    toastOk(t('lanshare.tokenRegenerated'));
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

/**
 * 清除本机（作为客户端时）缓存的远端共享源访问令牌。
 * 缓存由 LanShare.vue 的「凭令牌连接远端源」流程写入，键为 `ip:port`，
 * 持久化在主进程 userData/lan-tokens.json（写侧同样在 LanShare.vue）。
 * 之前直接读 localStorage 清空，但打包版 file:// 下访问 localStorage 会被拒
 * （Access is denied for this document），于是这里成了唯一把错误弹出的地方。
 */
async function clearCached() {
  try {
    const all = (await A.lanGetTokenCache()) || {};
    const n = Object.keys(all).length;
    await A.lanSetTokenCache({ map: {} });
    toastOk(n ? t('lanshare.clearedTokens', { n }) : t('lanshare.noCachedTokens'));
  } catch (e) {
    toastErr(friendlyErr(e, t('lanshare.clearFailed')));
  }
}

/* ★ CloseBook.402：原 copyToken() 已删。
   复制动作收归 TokenField（全站唯一实现，见组件注释），本页只通过
   @copied / @copy-failed 给各自语种的 toast 反馈；不再各写一份
   navigator.clipboard.writeText，也不留「名不副实」的空壳函数。 */

async function saveName() {
  const name = hostName.value.trim();
  if (!name) {
    toastErr(t('lanshare.hostNameRequired'));
    return;
  }
  if (name === status.name) return;
  busy.value = true;
  try {
    const r = await A.lanSetName({ name });
    status.name = r.name;
    hostName.value = r.name;
    toastOk(t('lanshare.nameSet', { name: r.name }));
    emit('updated');
  } catch (e) {
    toastErr(friendlyErr(e));
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
/* ★ Beta.286：侧滑抽屉遮罩与弹窗遮罩同源 —— 变暗 + 背景模糊 + 入退场动画。
 * 暗度/模糊/动画的通用定义已上收到 base.css（.modal-mask 与 .sp-mask 共用一套
 * 入退场 keyframes），这里只保留抽屉特有的差异：层级、暗度、右对齐、抽屉滑入。 */
/* ★ Beta.429：.sp-mask / ::before / .is-leaving 三条已迁到 base.css ——
   遮罩根节点由 Mask.vue Teleport 到 body 后，使用方的 scopeId 不再落到该节点，
   scoped 规则会整条失效。剩余规则都以 .sp-drawer 收尾（插槽内容仍属本组件作用域）。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 遮罩根节点样式迁出 scoped（Teleport 后 scopeId 不再落到根节点） */
/* 抽屉内容从右侧滑入；退场时反向滑出。与弹窗的「位移+缩放」区分开 ——
 * 侧滑抽屉的方向感来自「滑」，而不是「弹」。 */
.sp-drawer {
  /* 头部与内容区共用同一水平内边距 --sp-pad，不各写一份 18px（改一处错一处）。
     ★ Beta.351：但「padding 相同」并不等于「边界对齐」—— .sp-body 在
       base.css 的 scrollbar-gutter: stable 清单里，会恒定预留一个滚动条槽位，
       右边界比 .sp-head 内缩 --scrollbar-w。故 .sp-head 右侧需补偿这一个槽宽
       （见 .sp-head 的 padding），否则标题贴到右边缘、下方卡片右侧短 8px。
       用户要的是「对齐」而非「收窄抽屉」，故宽度仍 420px / 92vw，不动整体尺寸。 */
  --sp-pad: 18px;
  width: 420px;
  max-width: 92vw;
  height: 100%;
  background: var(--surface);
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 统一阴影向浅对齐：抽屉方向性浓投影改用共享浅阴影 token（高层级用 --shadow-lg） */
  box-shadow: var(--shadow-lg);
  /* 入场用 backwards 而非 both：both 结束后仍保持合成状态，
   * 会干扰抽屉内部 .sp-visitors 等玻璃层的 backdrop 采样（同 .app-shell 的踩坑）。 */
  animation: ax-drawer-in 0.2s var(--ax-ease-out) backwards;
}
.sp-mask.is-leaving .sp-drawer {
  animation: ax-drawer-out var(--mask-out) var(--ax-ease-in) forwards;
}
.sp-head {
  display: flex;
  /* ★ Beta.348：row-reverse 把 × 换到左、标题换到右，远离窗口右上角系统关闭按钮。
     DOM 顺序不变（h2 在前、button 在后），读屏顺序仍是「标题 → 关闭」，
     只改视觉方向，避免误关程序同时不牺牲可访问性。 */
  flex-direction: row-reverse;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  /* ★ Beta.351：右侧比内容区多补一个滚动条槽宽，才能让「我的共享」标题的
     右边界与下方「开启局域网共享」卡片右边界落在同一条竖线上。
     .sp-body 带 scrollbar-gutter: stable（恒定内缩 --scrollbar-w），头部不带；
     左侧不补（左边界本来就对齐，补了反而错开）。槽宽取自 :root 单一来源，
     不在这里写死 8px，也不用负 margin / 删 gutter 等被证伪的做法。 */
  padding: 12px calc(var(--sp-pad) + var(--scrollbar-w)) 12px var(--sp-pad);
  border-bottom: 1px solid var(--border);
  /* ★ CloseBook.401：头部原本 translucent 会露出下方滚动内容（抽屉是 flex 列，
     头部不滚动，玻璃采样到的是 body 滚过去的文字），故给一层不透明底。 */
  background: var(--surface);
  flex: none;
}
.sp-head h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 14px;
  font-weight: var(--fw-semibold);
  color: var(--text);
  /* ★ Beta.405：把「自动外边距」从刷新钮移到标题。
   * 原来给 .sp-refresh 加 margin-inline-end:auto，row-reverse 下把刷新单独甩到最左
   * （实测 左→右：刷新@27 | ×@338 | 标题@369），刷新与 ×/标题割裂成两段，正是用户
   * 截图说的「按钮位置太诡异」。改为标题吃自动外边距后，两个按钮相邻成组在左、
   * 标题独立在右（实测 左→右：刷新@27 | ×@81 | 标题@369）；× 仍在左半区，
   * 远离窗口右上角系统关闭按钮，Beta.348 防误关约束不破。 */
  margin-inline-start: auto;
}
/* 标题前的图标块：给标题一个视觉锚点，也让 15px 图标与 14px 字有共同的居中基线。
   改前是裸图标 + 文字，图标略小时标题行看着「左轻右重」。 */
.sp-head-ico {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 共享徽标圆角 6px 归一到 --radius-xs */
  height: 22px;
  flex: none;
  border-radius: var(--radius-xs);
  color: var(--accent);
  background: var(--accent-weak);
}
.sp-head-txt {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* ★ Beta.336：.sp-x 关闭钮已并入全局 .btn.btn-icon（32×32，本文件顶部的「✕」），
 * 旧的自绘样式随实现一起删除，不再保留「暂时没用」的死样式。
 * ★ Beta.405：原 .sp-refresh{margin-inline-end:auto} 已删除——它把刷新甩到最左
 * 与 ×/标题割裂。分组推力改由 .sp-head h2{margin-inline-start:auto} 承担。 */

.sp-body {
  padding: 16px var(--sp-pad) 20px;
  overflow-y: auto;
  flex: 1;
}

.sp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
/* ★ CloseBook.401：开关从「各一张独立卡」改为「总开关一张强调卡 + 子项一张列表卡」。
   改前三张卡各自 12/14 内边距 + 独立边框 + 同色底，叠起来三段等重的灰块：
     · 分不出主次 —— 总开关和「允许拷走文档」一样重，可前者是整块功能的闸门；
     · 看不出归属 —— 后两张其实是总开关打开后才存在的子项，视觉上却与它平级。
   现在两层：.sp-master 是「卡」，.sp-group 是「卡」而内部行靠分隔线断开，
   子项不再各自带框。 */
.sp-master {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  /* 总开关是本抽屉的主动作。改前曾用 accent 左侧竖条强调，但深色主题下
     那条蓝线比标题还醒目、且与开关自身的绿色块打架（一屏三种彩色）。
     现改为「实底 + 强描边」制造重量差：
       · 底用 --surface（抽屉主色）而非 --surface-2 —— 浅色主题里这两个值只差
         几个明度级，两张卡会糊成一片；用主色底反而让它浮在页面底色之上；
       · 描边升到 --border-strong，与下方子项组的 --border 形成两级。
     层级靠「底的明度 + 描边深浅」，不靠另起一种颜色。 */
  background: var(--surface);
  border-color: var(--border-strong);
  padding-left: 16px;
}
.sp-group {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  overflow: hidden;
}
.sp-switch {
  padding: 12px 14px;
}
/* 组内相邻行之间用分隔线断行（不画外框，外框由 .sp-group 负责） */
.sp-group > .sp-switch + .sp-switch {
  border-top: 1px solid var(--border);
}
.sp-switch-txt {
  min-width: 0;
  flex: 1;
}
/* 认证开关位于 sp-section 内，与上方总开关拉开距离，避免两个开关视觉粘连 */
.sp-auth {
  margin-bottom: 0;
}
/* 拷贝开关与认证开关同为带边框卡片，与下方「连接信息」区块之间需留同等的间隔。
 * 漏了这条会让绿框与「主机名称」行紧贴，视觉上像粘在一起（Beta.208 修复）。
 * ★ CloseBook.401：现在两者同处 .sp-group 内、共用外框，行底距改由组自身负责，
 *   卡片间的 14px 由 .sp-info 的 margin-top 承担（见下）。 */
.sp-copy {
  margin-bottom: 0;
}
.sp-sub {
  font-size: 12px;
  color: var(--text-3);
  margin-top: 4px;
  line-height: 1.5;
  max-width: 280px;
}

/* 开关 */
.switch {
  position: relative;
  width: 42px;
  height: 24px;
  flex: none;
}
.slider {
  position: absolute;
  inset: 0;
  background: var(--surface-3);
  border-radius: 24px;
  transition: 0.15s;
  cursor: pointer;
}
.slider::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 3px;
  width: 18px;
  height: 18px;
  background: var(--surface);
  border-radius: 50%;
  transition: 0.15s;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 统一阴影向浅对齐：开关滑块硬编码投影改用共享浅阴影 token */
  box-shadow: var(--shadow);
}
.switch input:checked + .slider {
  background: var(--c-green);
}
.switch input:checked + .slider::before {
  transform: translateX(18px);
}

.sp-section {
  margin-top: 16px;
}
/* ★ CloseBook.401：连接信息从「三条各写各的 flex 行」收成一张对齐的键值表。
   改前每行独立 flex、标签固定 64px、值随内容漂移，主机名称那行还混排了输入框 +
   保存按钮 —— 三行的值起点不在同一条竖线上，看着像随手堆的。
   现在统一三列：标签（固定 72px）/ 值（占满）/ 操作（右收口）。
   令牌字符长，单独一行给它整列宽 + 两个操作钮贴右。 */
.sp-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 16px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
}
.sp-info-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 34px;
  padding: 2px 0;
}
.sp-k {
  font-size: 12px;
  color: var(--text-3);
  width: 72px;
  flex: none;
}
.sp-hostname {
  flex: 1;
  min-width: 110px;
  width: auto;
  padding: 5px 9px;
}
.sp-save {
  flex: none;
  min-width: 52px;
}
.sp-v {
  font-size: 13px;
  color: var(--text);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mono {
  font-family: var(--font-mono);
}
/* ★ CloseBook.402：令牌独立块。
   值、复制、重置三件事已收进全局 TokenField 组合控件（.token-field），
   旧的 .sp-token / .sp-token-v / .sp-token-acts / .sp-regen 四段随实现一起删除，
   不留「暂时没用」的死样式。这里只管它在抽屉里的落位与上方小标题。 */
.sp-token-block {
  margin-top: 12px;
}
.sp-token-label {
  display: block;
  width: auto;
  margin-bottom: 6px;
}
.sp-note {
  font-size: var(--fs-xs);
  color: var(--text-3);
  line-height: 1.55;
  margin: 10px 2px 0;
}
/* 行内文字按钮：清除缓存令牌等次要操作，避免喧宾夺主 */
.sp-link {
  color: var(--accent);
  cursor: pointer;
  margin-left: 6px;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.sp-link:hover {
  opacity: 0.8;
}

/* ★ CloseBook.401：行头原本只是「加粗的小字 + 18px 上距」，四个榜单行头与分区行头
   长得一样重，用户在 420px 抽屉里滚动时看不出「这里是新的一块」。
   现在补一条贯穿到右缘的细线 + 统一上距，让每个区块有明确起点；
   首个行头（分区勾选）紧接说明文，上距收窄，避免大片空白。 */
.sp-rowhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 20px 0 8px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  letter-spacing: var(--tracking-wide);
}
.sp-rowhead-first {
  padding-top: 0;
  border-top: none;
  margin-top: 18px;
}

.sp-regions {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sp-region {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.sp-region:hover {
  background: var(--btn-ghost-hover);
}
.sp-region.shared {
  background: var(--c-green-weak);
}
/* 共享标识：固定尺寸、垂直居中，与分区色块（.region-dot）对齐。样式已抽到全局 components.css .share-flag */
/* .region-dot 基础形制见 components.css；本处用默认 10px，无需覆盖 */
.sp-rname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* .sp-update 随「每行一个更新按钮」一并删除（Beta.286）。若要恢复，
 * 请先确认后端 lanSyncNow 能按分区定向同步 —— 它现在是无参数全量同步。 */
.sp-unshared {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-3);
}
.sp-empty {
  padding: 14px;
  font-size: var(--fs-sm);
} /* 灰字来自 .empty-row */

.sp-visitors {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  padding: 6px;
  max-height: 200px;
  overflow-y: auto;
}
.sp-vis {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
}
.sp-rank-no {
  width: 18px;
  flex: none;
  text-align: center;
  font-size: 12px;
  font-weight: var(--fw-bold);
  color: var(--text-3);
}
.sp-vis:hover {
  background: var(--btn-ghost-hover);
}
.sp-vis-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 访问成功/失败圆点形状双编码：成功=圆、失败=方块斜切，颜色之外靠形状区分（色盲可辨） */
/* ★ Beta.419 P0：成功=圆、失败=方，不再只靠绿/红两色区分（红绿色盲不可辨）。 */
.sp-vis-dot.ok {
  background: var(--c-green);
  border-radius: 50%; /* 圆 = 成功 */
}
.sp-vis-dot.fail {
  background: var(--danger);
  border-radius: 1px; /* 方 = 失败（与成功圆区分） */
  transform: rotate(45deg); /* 菱形化，进一步拉开差异 */
}
.sp-vis-ip {
  font-size: 12px;
  color: var(--text-2);
  flex: none;
}
/* 被拷排行条目：文档标题 + 两行次要信息（编号/分区/时间、拷贝者），故用纵向排版 */
.sp-cp {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
}
.sp-cp:hover {
  background: var(--btn-ghost-hover);
}
.sp-cp-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.sp-cp-sub {
  font-size: 11px;
  color: var(--text-3);
}
/* 本机自浏览标识：仅流水层展示用，聚合统计（首页卡片 / 排行）已排除本机 */
.sp-vis-self {
  opacity: 0.72;
}
.sp-vis-tag {
  flex: none;
  font-size: var(--fs-2xs);
  line-height: 1.5;
  padding: 0 6px;
  border-radius: 999px;
  color: var(--text-3);
  background: var(--surface-3);
}
.sp-vis-act {
  font-size: var(--fs-sm);
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sp-vis-time {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-3);
  flex: none;
}

/* ---- 对端身份（主机名 / IP / MAC）----
 * 三要素必须「同一条记录内成组出现」，故用两行结构：上行=主机名+IP，下行=MAC+可信度。
 * 若把 MAC 塞进同一行，窄窗口下会被挤到看不见——而它正是甄别同名不同机的关键。 */
.sp-vis-peer {
  align-items: flex-start;
}
.sp-peer-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.sp-peer-line1 {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.sp-peer-line2 {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--text-3);
}
.sp-peer-label {
  flex: none;
  font-size: 10px;
  letter-spacing: var(--tracking-wide);
  color: var(--text-3);
  opacity: 0.8;
}
.sp-peer-dim {
  opacity: 0.45;
}
.sp-peer-quiet {
  color: var(--text-3);
}
.sp-peer-sep {
  opacity: 0.5;
}

/* MAC 可信度标签：实测（arp）= 中性绿；自报（self）= 警示橙。
 * ★ 刻意让「自报」看起来更弱、更可疑 ★ —— 该值可被对端伪造，
 * 视觉上若与实测同等醒目，用户会把它当成实锤证据。 */
.sp-mac-from {
  flex: none;
  font-size: 10px;
  line-height: 1.5;
  padding: 0 5px;
  border-radius: 999px;
  border: 1px solid transparent;
  cursor: help;
}
.sp-mac-from.mf-arp {
  color: var(--c-green);
  border-color: var(--c-green);
  background: var(--c-green-weak);
}
.sp-mac-from.mf-self {
  color: var(--c-orange);
  border-color: var(--c-orange);
  background: var(--c-orange-weak);
}
.sp-mac-from.mf-unk {
  color: var(--text-3);
  border-color: var(--border);
}

/* 文档被拷排行：同一条目可能有多个 MAC（多人拷同一篇），逐个换行排 */
.sp-copyrank .sp-cp-sub {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

/* 未开启共享时的空态：原先借 .empty-row.center.pad-lg 的灰字居中，
   图标直接裸放着，看着像页面加载失败。现在给图标一层淡底圆形容器，
   与头部图标块呼应，明确「这里是一个状态说明」而不是「这里坏了」。 */
.sp-off {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 56px 20px;
}
.sp-off-ico {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  color: var(--text-3);
  background: var(--surface-2);
  border: 1px solid var(--border);
}
.sp-off p {
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-3);
  margin-top: 14px;
  max-width: 280px;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 浏览器分享链接块：多条链接纵向排布、留出间距（TokenField 自带外框，复用其结构与复制动作） */
.sp-weblinks {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sp-weblink {
  margin-top: 10px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 有效期选择行 / 过期提示 / 访问聚合样式 */
.sp-linkctl {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}
.sp-expire-sel {
  width: auto;
  min-width: 110px;
}
.sp-expired {
  color: var(--danger);
}
.sp-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sp-sum-row {
  font-size: var(--fs-xs);
  color: var(--text-2);
}
.sp-sum-ips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
.sp-sum-ip {
  font-size: var(--fs-xs);
  color: var(--text-3);
}
</style>
