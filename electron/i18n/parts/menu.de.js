/** i18n-Wörterbuch des Hauptprozesses · Domäne menu (Deutsch). Schlüsselmenge identisch mit menu.zh-CN.js. */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: '„{text}“ kopieren',
  noCopy: 'Nichts zu kopieren',
  copyImage: 'Bild kopieren',
  saveImage: 'Bild speichern unter…',
  saveImageTitle: 'Bild speichern unter',
  imgFilter: 'Bilder',
  errImageBroken: 'Bilddaten konnten nicht gelesen werden',
  errInlineOnly: 'Nur Inline-Bilder werden unterstützt',
  errNoWindow: 'Fenster ist nicht bereit',

  /* ---- Native Dialoge (Speichern / Ordnerauswahl, Erweiterungsfilter) ---- */
  storagePickDir: 'Neues Datenspeicherverzeichnis auswählen',
  storageBackupTitle: 'Vollsicherung (Datenbank + Integritätsprüfung)',
  storageRestoreTitle: 'Sicherungsdatei zur Wiederherstellung auswählen',
  storageOpenDbTitle: 'Ordner mit der zu ladenden Datenbank auswählen',
  zipFilter: 'ZIP-Archiv',
  insertImage: 'Bild einfügen',
  imageFilter: 'Bilder',
  packExportTitle: 'Dokumentenpaket exportieren',
  packFileName: 'Dokumentenpaket_{date}',
  packFilter: 'Dokumentenpaket (ZIP)',
  packImportTitle: 'Zu importierendes Dokumentenpaket auswählen',
  packImportFilter: 'Dokumentenpaket',
  backupPickDir:
    'Ausgelagertes Sicherungsverzeichnis auswählen (USB-Laufwerk / Netzwerkfreigabe / OneDrive oder anderes Cloud-Synchronisierungsverzeichnis)',
  exportMdTitle: 'Markdown exportieren',
  exportPdfTitle: 'PDF exportieren',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Klartextexport',
  exportFileName: 'DokumentExport_{date}',
  exportDefaultTitle: 'Dokumentexport',
  mdFilter: 'Markdown-Dokument',
  pdfFilter: 'PDF-Dokument',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Klartext',
  imgFileName: 'DokumentBild_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Standard-Markdown exportieren',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Migrationspaket exportieren',
  migratePickTitle: 'Migrationspaket wählen',
};
