<template>
  <!--
    数据清洗（Beta.317 起为独立栏目，位置在「数据加密」下方）。

    【为什么是独立栏目而不是塞进数据加密卡片】
      Beta.316 曾把它挂在 security 分区的 card-stack 里。菜单上点不到、切换语言后
      也搜不到，用户看到的是数据加密下面挂着两张卡片 —— 与「独立成一个栏目」的
      意图不符。清洗与加密是两件事：加密管「谁能读」，清洗管「删了没用的之后占多少」。

    【为什么是一个"容器"而不是只有一个按钮】
      用户明确的定位是「除了图片还可以拓展到其它方面」。所以这里的结构刻意做成
      **清洗项列表**：每个 item 一行，各自有预检数字与执行按钮。后续加新项只需往
      CLEANUP_ITEMS 里加一项 + 后端 cleanup.js 加一个分支，界面与交互完全复用。

    【Beta.326：为什么从「空标签」改成「数据库整理」】
      用户原话「把空标签扫描升级为数据库整理」。空标签清不掉体积：SQLite 删行只把页
      标为可复用，文件一个字节都不缩（实测删 200 篇 4KB 文档，文件仍 2.7 MB）——
      得 VACUUM 重建库文件才真还空间。所以这一项的主语从"标签"换成"库文件"，
      空标签与孤儿关联只是整理时顺手做的两件小事。

    【为什么每项自带 found/last/ask/ok 四个函数，而不是共用一套 {} 模板】
      每项口径本来就不同：图片讲「可清理 N 项（X MB）」，整理讲「当前 12 MB，可回收 3 MB」。
      硬套一个模板就得在模板里写 if，加第三项时又得回来改 —— 用户已明确要求「加项改一处」。

    【为什么必须先预检再执行】
      清洗是破坏性操作。直接给按钮，用户点下去只看到一个不知后果的确认框；
      先显示「可清理 N 项 / Y MB」，用户才能判断"这个数字值不值得动手"。
      预检（cleanup:stats）与实际执行（cleanup:run）在后端共用同一个扫描函数，
      两个数字不会漂移。

    【密码校验】与删除文档/清空回收站同一把尺子（ui-theme-rules 第 7 节：
      破坏性操作必须验密码）。走 useSubmit 的 password 选项，不另写一套。
  -->
  <div class="card sec">
    <h3>
      {{ t('settings.cleanupTitle') }}
      <span class="badge">{{ t('settings.cleanupBadge') }}</span>
    </h3>
    <p class="dim">{{ t('settings.cleanupDesc') }}</p>

    <!-- ★ Beta.328：主数据库当前体积（用户要求「数据清理页显示当前主数据库体积」）★
         为什么单列一条而不是只放在 compactDb 那一项的小字里：
           用户来这一页的第一个问题就是"我的库现在多大"，这个数字要能一眼看到，
           而不是滚到第二项、读一句"当前 12 MB，碎片页占 3%"再从里面抠出来。
         数据来源与 compactDb 的预检同一次请求（stats.compactDb.sizeBytes），
         不另外查一次 —— 两个数字若是两次查询，中间被别的操作改过就会对不上。
         未测量完成时显示占位省略号，不显示 0 B（0 会被读成"库是空的"）。 -->
    <div class="cl-dbsize">
      <span class="cl-dbsize-k">{{ t('settings.cleanupDbSizeLabel') }}</span>
      <b class="cl-dbsize-v">{{ dbSizeText }}</b>
    </div>

    <!-- ★ Beta.324：图片文件清单已移出本卡，独立成「数据清洗」之下的第二张卡
         （用户原话「图片文件应独立在数据清洗板块之下」）。本卡只保留清洗项本身；
         清理完成后经 @cleaned 通知父层刷新清单 —— 清完数字不跟着变，用户会以为没成功。
         耦合方向：父层（SettingsPage）持有清单引用，本卡不发消息、不直接摸别人的 ref。 -->
    <div class="cl-list">
      <div class="cl-item" v-for="it in CLEANUP_ITEMS" :key="it.key">
        <div class="cl-main">
          <b>{{ t(it.titleKey) }}</b>
          <span class="dim cl-desc">{{ t(it.descKey) }}</span>
          <!-- 预检结果：加载中 / 可整理多少 / 上次执行结果。
               Beta.326：文案由各 item 自己的 found/last 函数产出，模板不做任何分支 ——
               每一项的口径都不同（图片是体积、整理是"当前多大/能省多少"），
               用一套通用模板必然要 if，加第三项时又得回来改。 -->
          <span class="cl-stat">
            <template v-if="busy[it.key]">{{ t('settings.cleanupScanning') }}</template>
            <template v-else-if="last[it.key]">{{ it.last(last[it.key]) }}</template>
            <template v-else-if="stats[it.key]">
              <span :class="{ warn: stats[it.key].runnable }">{{ it.found(stats[it.key]) }}</span>
            </template>
          </span>
          <!-- 附加说明（Beta.326）：整理项才有。三件事必须让用户看见——
               ① 库坏了不许整理（否则他不知道按钮为什么灰）；
               ② 整理前会备份到哪（用户要能自己去找回退路）；
               ③ auto_vacuum 开没开（"以后删东西会不会自己缩"是用户最关心的一句）。
               统一由 item.notes(stats) 返回字符串数组，模板不做 if。 -->
          <ul class="cl-notes" v-if="it.notes && stats[it.key] && !busy[it.key]">
            <li v-for="(n, i) in it.notes(stats[it.key])" :key="i" :class="{ warn: n.warn }">{{ n.text }}</li>
          </ul>
        </div>
        <div class="cl-btns">
          <button class="btn btn-sm" :disabled="!!busy[it.key]" @click="scan(it.key)">
            {{ t('settings.cleanupScan') }}
          </button>
          <button
            class="btn btn-sm btn-danger"
            :disabled="!!busy[it.key] || !stats[it.key] || !stats[it.key].runnable"
            @click="runItem(it)"
          >
            {{ t(it.runKey || 'settings.cleanupRun') }}
          </button>
        </div>
      </div>
    </div>

    <!-- 口径说明：用户最关心的"会不会把我要的东西删掉"要写清楚，而不是藏在注释里 -->
    <div class="tip-box">
      <b><Icon name="info" :size="14" /> {{ t('settings.cleanupScopeTitle') }}</b>
      <span class="dim">{{ t('settings.cleanupScopeBody') }}</span>
    </div>
  </div>
</template>

<script setup>
import { reactive, computed, onMounted } from 'vue';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
import { A } from '../../api';
import { toastErr } from '../../feedback';
import { useSubmit } from '../../composables/useSubmit';

/**
 * 清洗项清单（前端唯一来源）。
 * 后端 electron/ipc/cleanup.js 的 ITEMS 必须与这里的 key 一一对应——
 * 加项时两处同改，否则调不通（后端会抛「未知的清洗项」）。
 *
 * 字段约定：模板只读 titleKey / descKey / runKey，其余全是「把后端返回的数字变成一句话」
 * 的函数。为什么不共用一套 {} 占位符模板：每项的口径本来就不同（图片讲体积、整理讲
 * "现在多大/能省多少"），硬套一个模板就得在模板里写 if，加项时又回来改。
 *   found(stats)          → 扫描后的一句话
 *   last(result)          → 执行后的一句话
 *   ask(stats, title)     → 验密弹窗的正文
 *   ok(result)            → 成功 toast
 *   runKey                → 按钮文字，缺省「清理」（整理项用「整理」）
 */
const CLEANUP_ITEMS = [
  {
    key: 'images',
    titleKey: 'settings.cleanupImagesTitle',
    descKey: 'settings.cleanupImagesDesc',
    found: s =>
      s.removable ? t('settings.cleanupFound', { n: s.removable, size: s.removableText }) : t('settings.cleanupClean'),
    last: r => t('settings.cleanupLastResult', { n: r.removed, size: r.freedText }),
    ask: (s, title) => t('settings.cleanupPwdMsg', { title, n: s.removable, size: s.removableText }),
    ok: r => t('settings.cleanupDone', { n: r.removed })
  },
  {
    // Beta.326：由「空标签」升级为「数据库整理」（用户原话「把空标签扫描升级为数据库整理」）。
    // 空标签清不掉体积 —— 删行只把页标为可复用，文件一个字节都不少。VACUUM 才真正回收。
    //
    /* ★ 预检不再承诺"可回收 X"（Beta.326 二次修正）★
     *
     * 【用户报的现象】「明明提示可清理 2m，却说让出 0b」。
     * 【根因】预检的 freeBytes 是 freelist 里**完全空闲的整页**，而 VACUUM 实际能省的
     *   是「空闲页 + 页内空隙」。两者不等，而且在 auto_vacuum 已开启的库上，
     *   删数据时文件已经自己缩过，此刻 freelist 就是 0 —— 预检说 2 MB 只能是
     *   上一次会话留下的旧数字，这次整理自然"省 0"。
     * 【改法】预检只回答「值不值得整理」，给当前体积 + 碎片页占比（定性），
     *   不给会被当成承诺的金额；真实省下多少**只在整理完成后**报（实测差值）。
     *   这样界面永远不会出现「说省 X、实际省 Y」的自相矛盾。
     */
    key: 'compactDb',
    titleKey: 'settings.cleanupCompactTitle',
    descKey: 'settings.cleanupCompactDesc',
    runKey: 'settings.cleanupCompactRun',
    found: s => {
      if (!s.runnable) return t('settings.cleanupCompactClean', { size: s.sizeText });
      // 碎片页占比：给"值不值得动手"的判断依据，不是收益承诺
      const pct = Math.round((s.freeRatio || 0) * 100);
      const parts = [t('settings.cleanupCompactFound', { size: s.sizeText, pct })];
      if (s.emptyTags > 0) parts.push(t('settings.cleanupCompactFoundTags', { n: s.emptyTags }));
      return parts.join('，');
    },
    last: r => t('settings.cleanupCompactLast', { before: r.beforeText, after: r.afterText, saved: r.savedText }),
    // Beta.326：整理项独有的三条附加说明。返回 [{text, warn}]，模板只负责渲染，
    // 不需要知道"哪一项才有说明"——没有 notes 的项直接不渲染这个 ul。
    notes: s => {
      const out = [];
      if (s.integrityOk === false)
        out.push({ text: t('settings.cleanupCompactIntegrityBad', { msg: s.integrityText }), warn: true });
      if (s.autoVacuum === 1) out.push({ text: t('settings.cleanupCompactAutoOn') });
      else out.push({ text: t('settings.cleanupCompactAutoOff'), warn: s.runnable });
      // 空闲页字节只作为"下限参考"单独说明，措辞里明确它**不是**预计收益
      if (s.runnable && s.freeBytes > 0)
        out.push({ text: t('settings.cleanupCompactFreeHint', { free: s.freeText, n: s.freePages }) });
      if (s.backupDir) out.push({ text: t('settings.cleanupCompactBackup', { dir: s.backupDir }) });
      return out;
    },
    // 确认弹窗同样不能承诺金额：只说"当前多大、会重建文件"，实际省多少整理完再报。
    ask: (s, title) =>
      t('settings.cleanupCompactPwdMsg', {
        title,
        size: s.sizeText,
        n: s.emptyTags
      }),
    ok: r => t('settings.cleanupCompactDone', { saved: r.savedText })
  }
];

const stats = reactive({});
const busy = reactive({});
const last = reactive({});

/* 主库当前体积：与 compactDb 预检共享同一个 stats 对象（同一次请求的两个字段），
 * 不另开一次 IPC —— 两次查询之间库可能被别的操作改过，两个数字就对不上了。
 * 未测量完成时给省略号而不是 0：0 B 会被读成「库是空的」。 */
const dbSizeText = computed(() => {
  const s = stats.compactDb;
  return s && s.sizeText ? s.sizeText : '…';
});

/** 清理完成事件（Beta.324）：父层据此刷新独立的图片文件清单。
 *  为什么不自己持有清单组件的 ref —— 清单已是另一张卡，由父层平铺渲染，
 *  子组件跨过去摸别人的 ref 会把两棵子树耦成一张网，父层一个 @cleaned 就够。 */
const emit = defineEmits(['cleaned']);

const { submit } = useSubmit();
/** 预检：只统计，不写库 */
async function scan(key) {
  busy[key] = true;
  try {
    stats[key] = await A.cleanupStats({ item: key });
  } catch (e) {
    toastErr(e);
  } finally {
    busy[key] = false;
  }
}

/** 执行清洗：破坏性操作，先验操作码 */
function runItem(it) {
  busy[it.key] = true;
  const s = stats[it.key] || {};
  submit(() => A.cleanupRun({ item: it.key }), {
    opCode: true,
    opCodeTitle: t('settings.cleanupPwdTitle'),
    opCodeAction: t(it.runKey || 'settings.cleanupRun'),
    // 确认文案也由各项自己给：口径不同，套统一模板会让「整理」说成「删除 N 项」
    opCodeMessage: it.ask(s, t(it.titleKey)),
    // ★ 成功提示只在这一处出（run() 内部统一 toast）：
    //   此前 then 里另调了一次 toast，导致「已清理 N 项」弹两遍。
    //   用函数形态是为了拿到真实结果——写成字符串会在弹窗前就求值成 n:0。
    ok: r => it.ok(r || {}),
    then: r => {
      last[it.key] = r;
      // 清完立刻重扫：数字归零才是"真的清干净了"的证据，比一句 toast 可信
      scan(it.key);
      // 通知父层刷新图片文件清单：清掉的图不应还挂在列表里，否则用户以为没删干净。
      // 整理项也发一次 —— 它不影响图片，但父层刷新是无害的，多一条分支反而容易漏。
      emit('cleaned');
    }
  }).finally(() => {
    busy[it.key] = false;
  });
}

// 进页面即预检一次：用户不必先点「扫描」才知道有没有可清的
onMounted(() => {
  CLEANUP_ITEMS.forEach(it => scan(it.key));
});
</script>

<style scoped>
/* .sec / .btns / .dim 见 styles/components.css，此处仅保留本区块特有样式 */

/* 主库体积（Beta.328）：一行大数字，紧跟说明文字，扫一眼就知道"库多大"。
 * 用等宽数字（tabular-nums）避免刷新后数字宽度跳变；单位已含在 sizeText 里。 */
.cl-dbsize {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
}
.cl-dbsize-k {
  font-size: var(--fs-sm);
  color: var(--text-2);
}
.cl-dbsize-v {
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--text);
  font-variant-numeric: tabular-nums;
  letter-spacing: var(--tracking-tight);
}

.cl-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}
.cl-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.cl-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.cl-main b {
  font-size: var(--fs-base);
}
.cl-desc {
  font-size: 12px;
  line-height: 1.6;
}
.cl-stat {
  font-size: 12px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.cl-stat .warn {
  color: var(--warn);
}
.cl-notes {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--fs-xs);
  color: var(--text-3);
}
.cl-notes .warn {
  color: var(--warn);
}
.cl-btns {
  display: flex;
  gap: 8px;
  flex: none;
}
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · .tip-box 上收 components.css（三处同一份），主题覆盖仍按全局类生效 */
</style>
