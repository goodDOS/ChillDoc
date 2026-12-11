<template>
  <!-- ★ 字段数据表的唯一实现（Beta.328）★
   *
   * 改造前这段「字段名 + code + 值（url 走链接）+ 唯一标记」的表格在四处各写了一遍：
   *   ① 详情页 .fields-card        —— 卡片 + 表头 + 表格
   *   ② 历史版本预览 .pv-fields     —— 只留标题 + 表格
   *   ③ 编辑预览 .pv-fields         —— 同 ②，但 class 名不同（fc-title / pv-fields-title）
   *   ④ 局域共享预览 .pr-fields     —— 又是另一套 class
   * 四份实现除了外层容器，表格体逐字相同。改一处样式要改四处，且已经出现过
   * 「预览里有字段、共享预览里没有唯一标记」这类不一致（唯一标记只写了一份）。
   * 现在收敛到这里：容器由调用方给（detail 传 card，弹层里用 bare），表格体只此一份。
   *
   * 为什么容器不在这里定死：
   *   详情页需要的是 .card（自带边框与内边距），弹层里已经有边框层级、再套一层卡片
   *   会显得局促（见 PostView 原注释）。所以 mode='card' | 'bare' 由调用方选，
   *   组件只负责"字段表长什么样"。 -->
  <div :class="mode === 'card' ? 'card fld-card post-block--table' : 'fld-bare post-block--flush'">
    <!-- ★ Beta.329：标题可选 ★
     *   用户看到预览弹层顶部孤零零一行「字段数据（12）」问「这是不是最近加的」。
     *   查证：这是项目初版就有的标签，不是新加的；但它在预览里确实没有信息量 ——
     *   字段表本身一眼就认得出，数字也不用标（滚动条和行数已经说明一切）。
     *   而文章页（查看态）同样有这一行，为了让「预览 = 存好后的样子」成立，
     *   两边必须一致：要么都有、要么都没有。取后者：字段表不需要标题。
     *   所以 title 改为可选，调用方不传就不渲染，DOM 里连空 div 都不留。 -->
    <div class="fld-title" v-if="title">{{ title }}</div>
    <div class="x-scroll">
      <table class="tbl">
        <tbody>
          <tr v-for="f in items" :key="f.code">
            <td class="fld-name">
              {{ f.name }} <code class="fcode">{{ f.code }}</code>
            </td>
            <td>
              <template v-if="f.type === 'url' && f.value">
                <a :href="f.value" target="_blank" rel="noopener">{{ f.value }}</a>
              </template>
              <b v-else>{{ f.value || '—' }}</b>
              <!-- 唯一标记只在查看态出现：预览/共享里标"唯一"没有意义（不是编辑现场），
                   且共享预览给外人看唯一约束属于信息暴露。 -->
              <span
                class="badge warn"
                v-if="showUnique && f.unique_field && f.value"
                :title="t('post.uniqueFieldTip')"
                >{{ t('post.uniqueField') }}</span
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { t } from '../../i18n';
import { fieldRowsOf } from '../../utils/fieldRows';

const props = defineProps({
  /* 1) 传 values（{ code: value }）+ defs（字段定义）→ 组件自己拼行；
   * 2) 或直接传 rows（[{code,name,type,value,unique_field}]）→ 用现成的。
   *    两者取其一，rows 优先（历史快照、共享副本已是行结构，不必再查 defs）。 */
  values: { type: Object, default: null },
  defs: { type: Array, default: () => [] },
  rows: { type: Array, default: null },
  /* 标题：可选。传则显示（信息密度高的地方仍可用），不传则整行不渲染。
   * 详情页与预览弹层目前都不传 —— 见模板处注释。 */
  title: { type: String, default: '' },
  /* card = 自带 .card 外框（详情页）；bare = 只有内层（弹层里用，外层已有边框） */
  mode: { type: String, default: 'bare' },
  /* 是否显示「唯一」标记，仅详情查看态为 true */
  showUnique: { type: Boolean, default: false }
});

const items = computed(() => (Array.isArray(props.rows) ? props.rows : fieldRowsOf(props.values || {}, props.defs)));
</script>

<style scoped>
/* 字段名列定宽：字段名长短不一时右侧值列起点仍对齐，扫读才成列。
 * 200px 是原详情页的取值，两种 mode 共用同一宽度，视觉一致。 */
.fld-name {
  width: 200px;
  color: var(--text-2);
}
.fld-title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  margin-bottom: 6px;
}
.fld-card .fld-title {
  font-size: var(--fs-base);
  padding: 0 0 8px;
}
.fld-bare {
  flex: none;
}
/* ★ Beta.331：bare 模式不再自画边框 ★
 *   原来这里是「1px 边框 + 圆角 + 左右 2px」，而 bare 的唯一使用场景是预览弹层的
 *   .pv-sheet 内部 —— sheet 本身已经是白纸 + 圆角，再套一层边框就成了"纸中纸"，
 *   且 2px + td 的 10px 让字段名比正文首字右移 12px，两块内容左边对不齐。
 *   现在留白全部交给 .pv-sheet（.post-block--flush 归零），字段表只贡献表格横线。
 *   首末行的 10px 上下留白保留：那是为了让表格不贴 sheet 的上下边缘。 */
.fld-bare .x-scroll {
  padding: 0;
}
/* bare 模式的首列去掉左内边距：容器已归零，若再保留 td 的 10px，
   字段名会比同一张纸上的正文首字右移 10px（.post-block--table 之所以能对齐，
   是因为它把这 10px 从容器 padding 里减掉了；bare 没有容器 padding 可减）。 */
.fld-bare .tbl td:first-child {
  padding-left: 0;
}
/* 首行与末行不要贴边：表格自带 td padding 已经够了，这里只补容器上下的一点呼吸 */
.fld-bare > .x-scroll > .tbl > tbody > tr:first-child > td {
  padding-top: 10px;
}
.fld-bare > .x-scroll > .tbl > tbody > tr:last-child > td {
  border-bottom: none;
  padding-bottom: 10px;
}
</style>
