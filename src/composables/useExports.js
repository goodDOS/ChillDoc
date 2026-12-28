// 文档导出组合式：文档包 / Markdown / 纯文本 TXT / PDF 四种导出在各文档页与设置页逐字重复，
// 统一收敛到此组合式。传入 getParams() 返回导出所需的查询参数对象
// （PostsPage/SearchPage 用本地 params()，SettingsPage 传 () => ({})）。
import { run } from '../feedback';
import { toastOk, okMsg } from '../feedback';
import { A } from '../api';

export function useExports(getParams) {
  async function exportPack(pass) {
    const params = { ...(getParams() || {}) };
    if (pass) params.pass = pass;
    await run(() => A.packExport(params), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  async function exportMd() {
    await run(() => A.mdExport(getParams()), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  async function exportPdf() {
    await run(() => A.pdfExport(getParams()), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 批量 txt 导出：与 md/pdf 同一 run 封装 */
  async function exportTxt() {
    await run(() => A.txtExport(getParams()), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 批量标准 Markdown 导出（zip：每篇 md + front matter + assets/） */
  async function exportStdMd() {
    await run(() => A.mdExportStandard(getParams()), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  return { exportPack, exportMd, exportTxt, exportPdf, exportStdMd };
}

/**
 * 单篇文档的分享导出（详情页用）。
 *
 * 为什么不塞进上面的 useExports(getParams)：
 * 那个组合式的约定是「传一组筛选条件，导出一批」；
 * 单篇导出传的是 id，语义不同，混在一起会让调用方误以为
 * 「导出一条」和「导出一批」是同一种操作的两个参数形态。
 * 后端也是两条独立通道（post:exportMd / post:exportPdf）。
 */
export function usePostExports(postId) {
  async function exportOneMd() {
    await run(() => A.postMdExport({ id: postId.value }), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  async function exportOnePdf() {
    await run(() => A.postPdfExport({ id: postId.value }), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 单篇 txt 导出 */
  async function exportOneTxt() {
    await run(() => A.postTxtExport({ id: postId.value }), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 单篇标准 Markdown 导出 */
  async function exportOneStdMd() {
    await run(() => A.postMdExportStandard({ id: postId.value }), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  return { exportOneMd, exportOneTxt, exportOnePdf, exportOneStdMd };
}

/**
 * 单篇文档包导出（Beta.370）：文档页 / 局域共享页 / 全局搜索页三处共用。
 *
 * 与 useExports(getParams) 的区别：那个是「传一组筛选条件，导出一批」；
 * 这里是「传当前这一篇」，走 pack:exportPost 通道。故不塞进上面那个组合式，
 * 语义不同不能混（同 post:exportMd/Pdf 与批量通道分开的理由）。
 *
 * getPayload() 由调用方提供，返回 { id }（本机文档）或 { post }（共享文档载荷）。
 * pass 来自统一口令框（可留空 = 不加密），原样透传给主进程。
 */
export function usePostPackExport(getPayload) {
  async function exportPostPack(pass) {
    // 统一净化：getPayload() 里可能含 Vue 响应式 Proxy（共享文档的 post 就是 ref），
    // IPC 走 structuredClone 无法克隆 Proxy —— 先 JSON 深拷贝成纯对象。
    // PostView 传 { id }、LanShare 传 { post }，两者共用这一处净化，不各写一份。
    const payload = JSON.parse(JSON.stringify(getPayload() || {}));
    await run(() => A.packExportPost({ ...payload, pass: pass || '' }), {
      then: p => {
        if (p) toastOk(okMsg.exported(p));
      }
    });
  }
  return { exportPostPack };
}
