/** 主进程 i18n 字典 · menu 域（繁體中文）。键集合与 menu.zh-CN.js 一致。 */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: '複製「{text}」',
  noCopy: '沒有可複製的內容',
  copyImage: '複製圖片',
  saveImage: '圖片另存為…',
  saveImageTitle: '圖片另存為',
  imgFilter: '圖片',
  errImageBroken: '圖片數據無法解析',
  errInlineOnly: '僅支持內聯圖片',
  errNoWindow: '窗口未就緒',

  /* ---- 原生对话框（保存/选择目录、扩展名过滤器）---- */
  storagePickDir: '選擇新的數據存儲目錄',
  storageBackupTitle: '全量備份（數據庫 + 完整性校驗）',
  storageRestoreTitle: '選擇要恢復的備份文件',
  storageOpenDbTitle: '選擇要加載的數據庫所在文件夾',
  zipFilter: 'ZIP 壓縮包',
  insertImage: '插入圖片',
  imageFilter: '圖片',
  packExportTitle: '導出文檔包',
  packFileName: '文檔包_{date}',
  packFilter: '文檔包（ZIP）',
  packImportTitle: '選擇要導入的文檔包',
  packImportFilter: '文檔包',
  backupPickDir: '選擇異地備份目錄（可指向 U 盤 / 局域網共享 / OneDrive 等雲同步目錄）',
  exportMdTitle: '導出 Markdown',
  exportPdfTitle: '導出 PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: '導出純文本',
  exportFileName: '文檔導出_{date}',
  exportDefaultTitle: '文檔導出',
  mdFilter: 'Markdown 文檔',
  pdfFilter: 'PDF 文檔',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: '純文本文檔',
  imgFileName: '文檔圖片_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: '導出標準 Markdown',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: '導出遷移包',
  migratePickTitle: '選擇遷移包',
};
