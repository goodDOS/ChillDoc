/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 抓取失败不再静默：暴露 error 态 + console.error 记 ERROR 日志，成功时清空
 *
 * 提醒清单的前端单一来源（Beta.362）。
 *
 * 【为什么需要它】
 *   文档列表卡片要显示「这篇文档设了提醒」，而提醒数据此前**只在三个组件里各拉一遍**：
 *   NotesBoard（便签卡的提醒）、PostView（当前这篇的提醒）、Home（日程卡）。
 *   若列表卡片再加第四处，就是同一份数据四处拉、四处订阅刷新 ——
 *   将来「提醒到期后回写 fired_at」这类变化必然漏掉某一处。
 *
 * 【为什么是「一次性加载 + 订阅 refresh」而不是每张卡片自己问】
 *   列表页可能同时渲染 60 张卡片。每张卡片 invoke 一次 reminders:list 是 60 次 IPC，
 *   且每次刷新要各自重拉。这里只留一份响应式数组，卡片读的是同一个 computed。
 *
 * 【为什么不做成 store/modules】
 *   它不持久化、不跨账户、不参与路由，纯粹是「主进程数据的一份前端缓存」；
 *   放进 store 会让 state.js 多一份「其实只是缓存」的字段。放在 composables 里
 *   与 useAutoSearch 等同一层，语义更准。
 *
 * 【fired_at 的语义】
 *   已触发的提醒仍留在列表里（用户可能还没看），卡片角标不过滤 fired_at ——
 *   「设过提醒」是事实，不是「还没响」。到期与否由日程卡自己分组判断。
 */
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { A } from '../api';
import { bus } from '../store';

/** 模块级单例：整个渲染进程共用一份，组件卸载不会清空（下次挂载立刻可用） */
const list = ref([]);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 新增模块级 error ref，暴露抓取失败态
 * ★ Beta.409：抓取失败态。此前 catch 空吞，用户只看到空态却无从知道
 *   是「真没提醒」还是「抓取失败」（库未就绪 / 表缺失 / IPC 失败）。
 *   error 暴露给日程卡：失败态显示独立文案 + 重试入口，不再伪装成「暂无日程」。 */
const error = ref('');
let refCount = 0;
let loadedAt = 0;
/** 缓存有效期：同一秒内多个组件同时挂载只发一次 IPC */
const TTL = 800;

async function load(force = false) {
  if (!force && Date.now() - loadedAt < TTL && list.value.length) return list.value;
  try {
    list.value = (await A.reminders()) || [];
    loadedAt = Date.now();
    // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 抓取成功时清空 error，失败态可恢复
    error.value = '';
  } catch (e) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 抓取失败置 error 并 console.error，不再静默吞错
     * 读失败保持上一份：列表角标宁可显示旧状态，也不要把已有标记全部清空。
     * ★ 但必须留痕：console.error 在渲染进程会被转发为主进程 ERROR 级日志
     *   （前端报错因此高亮），不再让抓取失败无声无息地退化成空态。 */
    error.value = String((e && e.message) || e || 'reminders load failed');
    console.error('[useReminders] 提醒清单抓取失败：', error.value);
  }
  return list.value;
}

function onRefresh() {
  load(true);
}

/**
 * 在组件里使用提醒清单。
 * 返回值：
 *   list            响应式数组（{ id, entity_type, entity_id, remind_at, fired_at, title, note }）
 *   byEntity(t, id) 取某条实体（'post' | 'note'）的提醒，没有则 null
 */
export function useReminders() {
  onMounted(() => {
    refCount += 1;
    if (refCount === 1) bus.on('refresh', onRefresh);
    load();
  });
  onBeforeUnmount(() => {
    refCount -= 1;
    if (refCount <= 0) {
      refCount = 0;
      bus.off('refresh', onRefresh);
    }
  });

  function byEntity(entityType, id) {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) return null;
    return list.value.find(r => r.entity_type === entityType && Number(r.entity_id) === n) || null;
  }

  /** 手动失效（提醒弹窗保存/清除后由调用方触发，避免等下一次 refresh 广播） */
  function reload() {
    return load(true);
  }

  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 返回值暴露 error 供调用方读取失败态
  return { list, error, byEntity, reload };
}
