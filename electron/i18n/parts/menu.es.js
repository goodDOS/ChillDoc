/** Diccionario i18n del proceso principal · dominio menu (español). Claves como menu.zh-CN.js. */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: 'Copiar "{text}"',
  noCopy: 'Nada que copiar',
  copyImage: 'Copiar imagen',
  saveImage: 'Guardar imagen como…',
  saveImageTitle: 'Guardar imagen como',
  imgFilter: 'Imágenes',
  errImageBroken: 'No se pudieron analizar los datos de la imagen',
  errInlineOnly: 'Solo se admiten imágenes en línea',
  errNoWindow: 'La ventana no está lista',

  /* ---- Diálogos nativos (guardar/elegir carpeta, filtros de extensión) ---- */
  storagePickDir: 'Selecciona una nueva carpeta de almacenamiento de datos',
  storageBackupTitle: 'Copia completa (base de datos + verificación de integridad)',
  storageRestoreTitle: 'Selecciona un archivo de copia para restaurar',
  storageOpenDbTitle: 'Selecciona la carpeta que contiene la base de datos a cargar',
  zipFilter: 'Archivo ZIP',
  insertImage: 'Insertar imagen',
  imageFilter: 'Imágenes',
  packExportTitle: 'Exportar paquete de archivo',
  packFileName: 'ArchivePackage_{date}',
  packFilter: 'Paquete de archivo (ZIP)',
  packImportTitle: 'Selecciona un paquete de archivo para importar',
  packImportFilter: 'Paquete de archivo',
  backupPickDir: 'Selecciona una carpeta de copia externa (USB, recurso compartido en LAN, OneDrive, etc.)',
  exportMdTitle: 'Exportar Markdown',
  exportPdfTitle: 'Exportar PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Exportar texto plano',
  exportFileName: 'Export_{date}',
  exportDefaultTitle: 'Exportación de documento',
  mdFilter: 'Documento Markdown',
  pdfFilter: 'Documento PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Texto plano',
  imgFileName: 'DocumentImage_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Exportar Markdown estándar',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Exportar paquete de migración',
  migratePickTitle: 'Elegir paquete de migración',
};
