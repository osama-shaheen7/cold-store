const { app, BrowserWindow, Menu, dialog, session, ipcMain } = require('electron');
const { createManagerServer } = require('./manager-server');
const path = require('path');

let mainWindow = null;
/* أحدث نسخة بيانات من الجهاز الأساسي، لعرض المدير على الشبكة الداخلية */
let managerSnapshot = null;
let managerServer = null;
const indexPath = path.join(__dirname, 'index.html');

function safeFileName(name) {
  const clean = String(name || 'نسخة-التلاجة.json')
    .replace(/[\\/:*?"<>|]/g, '-')
    .trim();
  return clean.toLowerCase().endsWith('.json') ? clean : clean + '.json';
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0e2f4c',
    title: 'ثلاجة التبريد - برنامج التلاجة',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  Menu.setApplicationMenu(null);

  // مفيش صلاحيات متصفح خالص: لا كاميرا ولا إشعارات ولا موقع
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  // النسخة الاحتياطية اليدوية: حوار حفظ باسم عربي صح، والنتيجة بترجع للبرنامج بعد ما تخلص فعلاً
  session.defaultSession.on('will-download', (_event, item) => {
    const name = safeFileName(item.getFilename());
    let sent = false;
    const notify = (result) => {
      if (sent) return;
      sent = true;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('backup-done', result);
      }
    };
    item.once('done', (_e, state) => {
      notify({
        ok: state === 'completed',
        cancelled: state === 'cancelled',
        name: path.basename(item.getSavePath() || name)
      });
    });
    item.pause();
    dialog.showSaveDialog(mainWindow, {
      title: 'حفظ النسخة الاحتياطية',
      defaultPath: path.join(app.getPath('downloads'), name),
      filters: [{ name: 'نسخة احتياطية', extensions: ['json'] }]
    }).then(({ canceled, filePath }) => {
      if (canceled || !filePath) {
        item.cancel();
        notify({ ok: false, cancelled: true, name });
        return;
      }
      item.setSavePath(filePath);
      item.resume();
    }).catch(() => {
      item.cancel();
      notify({ ok: false, cancelled: false, name });
    });
  });

  mainWindow.loadFile(indexPath);
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // مفيش تنقل بره صفحة البرنامج، ومفيش نوافذ جديدة
  mainWindow.webContents.on('will-navigate', (event, url) => {
    let allowed = false;
    try {
      const u = new URL(url);
      let target = decodeURIComponent(u.pathname);
      if (/^\/[a-zA-Z]:/.test(target)) target = target.slice(1); // ويندوز: /C:/...
      allowed = u.protocol === 'file:' &&
        path.normalize(target).toLowerCase() === path.normalize(indexPath).toLowerCase();
    } catch (_e) { allowed = false; }
    if (!allowed) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.on('push-state', (_event, raw) => {
  try {
    const data = JSON.parse(String(raw));
    managerSnapshot = { raw: String(raw), viewAuth: data.viewAuth || null };
  } catch (_e) { /* نسخة بايظة متبدلش اللي قبلها */ }
});
ipcMain.handle('get-lan-info', () => {
  const listening = !!(managerServer && managerServer.listening());
  return {
    urls: listening ? managerServer.urls() : [], /* عنوان ميت ميتعرضش لو السيرفر مش شغال */
    listening,
    port: managerServer ? managerServer.port : 8734,
    enabled: !!(managerSnapshot && managerSnapshot.viewAuth)
  };
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    createWindow();
    managerServer = createManagerServer({
      indexPath,
      getSnapshot: () => managerSnapshot
    });
    managerServer.listen();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
