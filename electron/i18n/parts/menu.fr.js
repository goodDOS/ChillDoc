/** Dictionnaire i18n du processus principal · domaine menu (français). L'ensemble des clés est identique à menu.zh-CN.js. */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: 'Copier « {text} »',
  noCopy: 'Rien à copier',
  copyImage: "Copier l'image",
  saveImage: "Enregistrer l'image sous…",
  saveImageTitle: "Enregistrer l'image sous",
  imgFilter: 'Images',
  errImageBroken: "Impossible d'analyser les données de l'image",
  errInlineOnly: 'Seules les images en ligne sont prises en charge',
  errNoWindow: "La fenêtre n'est pas prête",

  /* ---- Boîtes de dialogue natives (enregistrement / sélection de dossier, filtres d'extension) ---- */
  storagePickDir: 'Sélectionner un nouveau répertoire de stockage des données',
  storageBackupTitle: "Sauvegarde complète (base de données + vérification d'intégrité)",
  storageRestoreTitle: 'Sélectionner un fichier de sauvegarde à restaurer',
  storageOpenDbTitle: 'Sélectionner le dossier contenant la base de données à charger',
  zipFilter: 'Archive ZIP',
  insertImage: 'Insérer une image',
  imageFilter: 'Images',
  packExportTitle: 'Exporter un paquet de documents',
  packFileName: 'PaquetDocuments_{date}',
  packFilter: 'Paquet de documents (ZIP)',
  packImportTitle: 'Sélectionner un paquet de documents à importer',
  packImportFilter: 'Paquet de documents',
  backupPickDir:
    'Sélectionner un répertoire de sauvegarde hors site (clé USB / partage réseau / OneDrive ou autre répertoire de synchronisation cloud)',
  exportMdTitle: 'Exporter en Markdown',
  exportPdfTitle: 'Exporter en PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Exporter en texte brut',
  exportFileName: 'ExportDocuments_{date}',
  exportDefaultTitle: 'Export de documents',
  mdFilter: 'Document Markdown',
  pdfFilter: 'Document PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Texte brut',
  imgFileName: 'ImageDocument_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Exporter en Markdown standard',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Exporter le paquet de migration',
  migratePickTitle: 'Choisir le paquet de migration',
};
