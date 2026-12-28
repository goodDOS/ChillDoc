/** Dizionario i18n del processo principale · dominio menu (italiano). Chiavi come menu.zh-CN.js. */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: 'Copia "{text}"',
  noCopy: 'Niente da copiare',
  copyImage: 'Copia immagine',
  saveImage: 'Salva immagine con nome…',
  saveImageTitle: 'Salva immagine con nome',
  imgFilter: 'Immagini',
  errImageBroken: "Impossibile analizzare i dati dell'immagine",
  errInlineOnly: 'Sono supportate solo le immagini inline',
  errNoWindow: 'La finestra non è pronta',

  /* ---- Finestre di dialogo native (salva/seleziona cartella, filtri estensione) ---- */
  storagePickDir: 'Seleziona una nuova cartella di archiviazione dati',
  storageBackupTitle: 'Backup completo (database + verifica di integrità)',
  storageRestoreTitle: 'Seleziona un file di backup da ripristinare',
  storageOpenDbTitle: 'Seleziona la cartella contenente il database da caricare',
  zipFilter: 'Archivio ZIP',
  insertImage: 'Inserisci immagine',
  imageFilter: 'Immagini',
  packExportTitle: 'Esporta pacchetto archivio',
  packFileName: 'ArchivePackage_{date}',
  packFilter: 'Pacchetto archivio (ZIP)',
  packImportTitle: 'Seleziona un pacchetto archivio da importare',
  packImportFilter: 'Pacchetto archivio',
  backupPickDir: 'Seleziona una cartella di backup fuori sede (chiavetta USB, condivisione LAN, OneDrive ecc.)',
  exportMdTitle: 'Esporta Markdown',
  exportPdfTitle: 'Esporta PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Esporta testo semplice',
  exportFileName: 'Export_{date}',
  exportDefaultTitle: 'Esportazione documento',
  mdFilter: 'Documento Markdown',
  pdfFilter: 'Documento PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Testo semplice',
  imgFileName: 'DocumentImage_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Esporta Markdown standard',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Esporta pacchetto di migrazione',
  migratePickTitle: 'Scegli pacchetto di migrazione',
};
