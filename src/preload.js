const { contextBridge, ipcRenderer } = require('electron');

// جسور صغيرة ومحددة: نتيجة النسخة الاحتياطية، ودفع أحدث بيانات لعرض المدير، وعنوان الشبكة
contextBridge.exposeInMainWorld('coldstoreApp', {
  onBackupDone: (callback) => {
    ipcRenderer.removeAllListeners('backup-done');
    ipcRenderer.on('backup-done', (_event, result) => callback(result));
  },
  pushState: (raw) => ipcRenderer.send('push-state', raw),
  getLanInfo: () => ipcRenderer.invoke('get-lan-info')
});
