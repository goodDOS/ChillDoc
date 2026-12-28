/** 主进程 i18n 字典 · menu 域（English）。键集合与 menu.zh-CN.js 一致。 */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: 'Copy "{text}"',
  noCopy: 'Nothing to copy',
  copyImage: 'Copy Image',
  saveImage: 'Save Image As…',
  saveImageTitle: 'Save Image As',
  imgFilter: 'Images',
  errImageBroken: 'The image data could not be parsed',
  errInlineOnly: 'Only inline images are supported',
  errNoWindow: 'The window is not ready',

  /* ---- 原生对话框（保存/选择目录、扩展名过滤器）---- */
  storagePickDir: 'Select a new data storage directory',
  storageBackupTitle: 'Full backup (database + integrity check)',
  storageRestoreTitle: 'Select a backup file to restore',
  storageOpenDbTitle: 'Select the folder containing the database to load',
  zipFilter: 'ZIP archive',
  insertImage: 'Insert image',
  imageFilter: 'Images',
  packExportTitle: 'Export archive package',
  packFileName: 'ArchivePackage_{date}',
  packFilter: 'Archive package (ZIP)',
  packImportTitle: 'Select an archive package to import',
  packImportFilter: 'Archive package',
  backupPickDir: 'Select an off-site backup directory (USB drive, LAN share, OneDrive, etc.)',
  exportMdTitle: 'Export Markdown',
  exportPdfTitle: 'Export PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Export Plain Text',
  exportFileName: 'Export_{date}',
  exportDefaultTitle: 'Document export',
  mdFilter: 'Markdown document',
  pdfFilter: 'PDF document',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Plain Text',
  imgFileName: 'DocumentImage_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Export standard Markdown',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Export migration package',
  migratePickTitle: 'Choose migration package',
};
