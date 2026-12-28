const { contextBridge, ipcRenderer } = require('electron');

// جسر صغير واحد بس: نتيجة حفظ النسخة الاحتياطية بعد ما حوار الحفظ يخلص فعلاً
contextBridge.exposeInMainWorld('coldstoreApp', {
  onBackupDone: (callback) => {
    ipcRenderer.removeAllListeners('backup-done');
    ipcRenderer.on('backup-done', (_event, result) => callback(result));
  }
});
