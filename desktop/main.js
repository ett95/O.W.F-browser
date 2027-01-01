const { app, BrowserWindow, session } = require('electron');
const isolated = u => { try { const h = new URL(u).hostname; return h === 'max.ru' || h.endsWith('.max.ru'); } catch { return false; } };

app.whenReady().then(() => {
  // изолированный раздел без "persist:" живёт только в памяти; все разрешения запрещены
  const iso = session.fromPartition('iso');
  iso.setPermissionRequestHandler((wc, p, cb) => cb(false));
  iso.setPermissionCheckHandler(() => false);
  iso.on('will-download', e => e.preventDefault());
  const win = new BrowserWindow({ width: 1200, height: 800, autoHideMenuBar: true, webPreferences: { webviewTag: true } });
  win.webContents.on('will-attach-webview', (e, prefs) => {
    delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
  });
  win.loadFile('index.html');
});

app.on('web-contents-created', (e, wc) => {
  if (wc.getType() !== 'webview') return;
  const iso = wc.session === session.fromPartition('iso');
  const send = url => wc.hostWebContents.executeJavaScript(`tab(${JSON.stringify(url)}, ${iso || isolated(url)})`);
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) send(url); return { action: 'deny' }; });
  wc.on('will-navigate', (ev, url) => {
    if (!/^https?:/.test(url)) ev.preventDefault();
    else if (!iso && isolated(url)) { ev.preventDefault(); send(url); }
  });
});
app.on('window-all-closed', () => app.quit());
