<template>
  <div :class="flat ? 'skin-flat' : 'card sec'">
    <h3 v-if="!flat">{{ t('settings.themeTitle') }}</h3>

    <!-- 毛玻璃模式总开关（Beta.340）：与主题正交的材质开关，9 套主题通用。
         放在主题卡上方，因为它作用于「所有主题」，不是某一套主题的变体。 -->
    <label class="glass-row">
      <!-- 复用全站 .switch 单一实现（components.css）：大号用 .switch-lg，
           开态由 .on 类表达。此前这里是自写的 <i> + ::before 一套，
           与 RunlogSection / SharePanel 各不相同（用户 2026-11-05 要求统一）。 -->
      <span class="switch switch-lg" :class="{ on: glassMode }">
        <input
          type="checkbox"
          :checked="glassMode"
          @change="$emit('toggle-glass')"
          :aria-label="t('settings.glassModeTitle')"
        />
        <span class="ball"></span>
      </span>
      <span class="glass-text">
        <b>{{ t('settings.glassModeTitle') }}</b>
        <span class="dim">{{ t('settings.glassModeDesc') }}</span>
      </span>
    </label>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式总开关（Okabe-Ito 辅助调色板）：与毛玻璃同形、复用 .glass-row/.switch switch-lg 单一实现，放在毛玻璃行下方；形状双编码才是主保障，此处文案标注「辅助」 -->
    <label class="glass-row colorblind-row">
      <span class="switch switch-lg" :class="{ on: colorBlind }">
        <input
          type="checkbox"
          :checked="colorBlind"
          @change="$emit('toggle-colorblind')"
          :aria-label="t('settings.colorBlindModeTitle')"
        />
        <span class="ball"></span>
      </span>
      <span class="glass-text">
        <b>{{ t('settings.colorBlindModeTitle') }}</b>
        <span class="dim">{{ t('settings.colorBlindModeDesc') }}</span>
      </span>
    </label>

    <div class="themes">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
      <div
        class="theme-card"
        v-for="th in themes"
        :key="th.key"
        :class="{ on: store.theme === th.key }"
        @click="$emit('choose', th.key)" v-agent-click :aria-label="t(th.nameKey)">
        <div class="t-preview" :data-t="th.key" :data-theme="th.key">
          <span class="tp-bar"></span><span class="tp-side"></span> <span class="tp-block"></span
          ><span class="tp-block"></span><span class="tp-accent"></span>
        </div>
        <b>{{ t(th.nameKey) }}</b>
        <span class="dim">{{ t(th.descKey) }}</span>
        <span class="badge acc" v-if="store.theme === th.key">{{ t('settings.currentTag') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { store } from '../../store';
import { t } from '../../i18n';
defineProps({
  themes: { type: Array, required: true },
  glassMode: { type: Boolean, default: false },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · ThemeSection 收 colorBlind prop（设置页与皮肤浮层两处复用同一张卡，开关状态由外部单一来源注入） */
  colorBlind: { type: Boolean, default: false },
  /* flat：供导航栏「皮肤」浮层复用同一份卡片样式。
   * 只去掉外层 .card / .sec 的卡片底与标题，卡片网格、预览缩略图、毛玻璃开关全部照旧 ——
   * 用户要求「把设置页的这个皮肤页面样式搬进去就行」，故不复制样式，直接复用本组件。 */
  flat: { type: Boolean, default: false }
});
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 增加 toggle-colorblind 事件（与 toggle-glass 同层，调用方接线到 useThemeActions 单一来源） */
defineEmits(['choose', 'toggle-glass', 'toggle-colorblind']);
</script>

<style scoped>
/* .sec 见 styles/components.css，此处仅保留本区块特有样式 */

/* 毛玻璃模式开关行：轨道/滑块规格已上收 components.css（.switch / .switch-lg），
 * 本文件只保留「这个开关在大行里需要下沉 1px 对齐文字基线」这一处布局差异。 */
.glass-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  cursor: pointer;
}
.glass-row .switch {
  margin-top: 1px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲开关行与毛玻璃行拉开 8px 间距，避免两条同款大行紧贴被误读成一个控件组 */
.colorblind-row {
  margin-top: -4px;
}
.glass-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.glass-text b {
  font-size: var(--fs-base);
}
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 14px;
}
/* 浮层（flat）里可用宽度更窄：列宽下限降到 160，仍是 2 列，卡片比例不变 */
.skin-flat .themes {
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}
.theme-card {
  border: 1.5px solid var(--border);
  border-radius: var(--radius);
  padding: 12px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  position: relative;
  /* ★ Beta.388：未选中卡给一层 --surface-2 底 ——
   *   用户要求「标签卡片已选和未选的背景颜色要区分」（泛指所有"卡片选中"场景，
   *   皮肤卡是同一类问题）。原先卡没有自己的 background，直接透出设置面板的底，
   *   与选中卡除了边框之外毫无差别；九张卡平铺时整块区域读作"一堆预览图"，
   *   而不是"九张可选卡片"。
   *   用 --surface-2（各主题都有、比面板底再进一档）把每张卡"立"成独立面，
   *   选中态才有可言的"换底色"。 */
  background: var(--surface-2);
  transition:
    background-color 0.15s,
    border-color 0.15s;
}
.theme-card.on {
  /* ★ Beta.348：选中态只用「同一盒」的 border 表达，不叠第二层描边 ★
     旧写法是 outline(2px) + outline-offset:-1px，在 1.5px border 内侧又画一圈
     内缩描边 —— 两线之间露出卡片白色填充，放大看是「外一条线 + 白缝 + 内一条线」
     的双层高光。用户点名的「高光」正是这个 inset 描边没与填充色背景对齐。
     border 与 background 属于同一个盒、天然对齐，故改为单层：只让边框变色，
     不产生第二层线、不夹白缝。

     ★ 为什么还要加粗（独立只读评审 Major 1）：wire 主题下 --border 与 --accent
     同为 #111111，只改 border-color 会与未选中卡一模一样 —— 9 张卡边框全同，
     选中态退化到只剩「当前」角标。加粗 1px 是**不依赖色差**的可辨线索，
     且仍是同一条线（不是第二层描边），不会重新引入白缝。其余主题
     border/accent 本就不同色，加粗让选中态更明确，风格统一、无主题特例。

     ★ 为什么补 padding 12→11px：全局 box-sizing:border-box，border 加粗 1px
     会把内容区挤窄 1px，选中/取消时卡片内文字会微跳。补回 1px padding 后
     内容区尺寸与未选中卡完全一致，布局零位移（评审确认本次不改布局）。
     选中态另有「当前」角标，视觉与读屏线索都还在。 */
  border-color: var(--accent);
  border-width: 2.5px;
  padding: 11px;
  /* ★ Beta.388：选中态换底色（--accent-weak）——
   *   与全站"选中 = accent-weak 底"同一语义（.nav-item.active / .seg-btn.on /
   *   .tabbar-list-item.highlight 都走这个色），不新造一套。
   *   于是选中/未选在**三个**维度上同时可辨：边框色、边框粗细、底色。
   *   此前只有前两个，且 wire 主题下 --border 与 --accent 同为 #111111，
   *   真正起作用的只剩粗细 —— 加底色后 wire 也有了不依赖色相的区分。
   *   持续时间与未选卡一致（0.15s），切换不"跳"。 */
  background: var(--accent-weak);
}
.theme-card b {
  font-size: var(--fs-base);
}
.t-preview {
  height: 84px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  display: grid;
  grid-template: 14px 1fr / 44px 1fr;
  gap: 4px;
  padding: 6px;
  margin-bottom: 4px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 主题预览卡 4 处孤立 3px 圆角归一到 --radius-xs(4px) */
.tp-bar {
  grid-column: 1/3;
  border-radius: var(--radius-xs);
}
.tp-side {
  border-radius: var(--radius-xs);
}
.tp-block {
  border-radius: var(--radius-xs);
}
.tp-accent {
  border-radius: var(--radius-xs);
  height: 10px;
  align-self: end;
}
/* 各主题预览卡：读**自己那套主题**的真实 token（--surface / --border / --accent 等），
 * 而不是「当前激活主题」的 token。
 *
 * 机制（Beta.338 修正）：预览卡 `.t-preview` 上同时带 `data-t` 与 `data-theme`（都 = 本卡主题 key）。
 *   themes.css 里每个主题的 token 块选择器是 `[data-theme='X'] { --surface:…; --accent:… }`，
 *   于是带 `data-theme='X'` 的预览卡**自身**就被该 token 块定义了主题 X 的变量，并继承给卡内
 *   .tp-bar/.tp-block/.tp-accent —— var(--surface) 解析到的是本卡主题的值，与激活主题无关。
 *   `data-t` 仍保留，供下方预览卡专用样式（卡面底 --tp-*-card、深色块 --tp-*-block、wire 线框）使用。
 *
 * ★ 为什么不能用 color-scheme 干这件事（Beta.337 的错认知，本次 bug 根因）★
 *   color-scheme 只影响 UA 原生控件 / 滚动条 / light-dark()，**不改变 CSS 自定义属性的解析**。
 *   Beta.337 误以为「设了 color-scheme，var(--surface) 就会按目标主题解析」，
 *   结果所有预览卡都读了激活主题的 token：玻璃主题下一水半透明白，候选卡全部洗白、失去辨识度。
 *
 * ★ 为什么不动 token 块选择器、而是给预览卡加 data-theme ★
 *   theme-single-source.test.mjs 按 `[data-theme='X'] {` 解析 token 块；给该选择器追加 `[data-t]`
 *   会破坏解析。改为预览卡自带 data-theme，token 块一字不动，契约测试与单一来源同时成立。
 *
 * 只有三样东西是「预览卡专用、主题里没有的」，仍取 --tp-*：
 *   · 卡面底 --tp-*-card（代表「该主题下设置页卡片的样子」，主题里无对应 token）
 *   · 深色主题的内容块 --tp-*-block（比 --surface 再亮一档，小尺寸才看得出层次）
 *   · wire 的线色与斜线填充（沿用 --text / --fill-line 语义，无填充） */

.t-preview {
  height: 84px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  display: grid;
  grid-template: 14px 1fr / 44px 1fr;
  gap: 4px;
  padding: 6px;
  margin-bottom: 4px;
}
/* 卡内的顶条/侧栏/内容块一律读预览卡所属主题的 --surface */
.t-preview .tp-bar,
.t-preview .tp-side,
.t-preview .tp-block {
  background: var(--surface);
  border: 1px solid var(--border);
}
.t-preview .tp-accent {
  background: var(--accent);
}

/* light 商务明亮 */
.t-preview[data-t='light'] {
  color-scheme: light;
  background: var(--tp-light-card);
}
/* dark 商务暗黑 */
.t-preview[data-t='dark'] {
  color-scheme: dark;
  background: var(--tp-dark-card);
}
.t-preview[data-t='dark'] .tp-block {
  background: var(--tp-dark-block);
}
/* wire 黑白线框：线即结构，区块无填充、方角，强调条用斜线（与全站 --fill-line 同一语汇） */
.t-preview[data-t='wire'] {
  color-scheme: light;
  background: var(--tp-wire-card);
}
.t-preview[data-t='wire'] .tp-bar,
.t-preview[data-t='wire'] .tp-side,
.t-preview[data-t='wire'] .tp-block {
  background: transparent;
  border: 1.2px solid var(--text);
  border-radius: 0;
}
/* 线框主题预览：强调条不铺斜线（用户 2026-11-05：除进度条外一律空心边框），
 * 只留 1px 墨边表达「这里有一条强调线」。 */
.t-preview[data-t='wire'] .tp-accent {
  background: transparent;
  border: 1px solid var(--text);
  border-radius: 0;
}
/* cs16 军绿 */
.t-preview[data-t='cs16'] {
  color-scheme: dark;
  background: var(--tp-cs16-card);
}
.t-preview[data-t='cs16'] .tp-block {
  background: var(--tp-cs16-block);
}
/* forest 森林（浅苔绿） */
.t-preview[data-t='forest'] {
  color-scheme: light;
  background: var(--tp-forest-card);
}
/* latte 拿铁（暖米棕） */
.t-preview[data-t='latte'] {
  color-scheme: light;
  background: var(--tp-latte-card);
}
/* aqua 碧水（青碧） */
.t-preview[data-t='aqua'] {
  color-scheme: light;
  background: var(--tp-aqua-card);
}
/* halflife 半条命（HEV 橙） */
.t-preview[data-t='halflife'] {
  color-scheme: dark;
  background: var(--tp-halflife-card);
}
.t-preview[data-t='halflife'] .tp-block {
  background: var(--tp-halflife-block);
}
/* dusk 蓝调黄昏·莫兰迪（冷蓝灰底 + 霞金强调）：深色块比 --surface 再亮一档，小尺寸才看得出有几个块 */
.t-preview[data-t='dusk'] {
  color-scheme: dark;
  background: var(--tp-dusk-card);
}
.t-preview[data-t='dusk'] .tp-block {
  background: var(--tp-dusk-block);
}
</style>
