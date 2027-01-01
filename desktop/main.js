const { app, BrowserWindow, session, ipcMain, safeStorage, dialog, clipboard, webContents } = require('electron');
const fs = require('fs'), path = require('path');
const file = () => path.join(app.getPath('userData'), 'vault');
const load = () => { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))); } catch { return []; } };
const store = l => fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(l)));
const origin = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.origin : ''; } catch { return ''; } };
let win, asked = '';

// пароли: origin берётся из самого кадра, страница подделать его не может
ipcMain.on('login', async (e, user, pass) => {
  const o = origin(e.senderFrame.url), key = [o, user, pass].join('\n');
  if (!o || !pass || key === asked || e.sender.session !== session.fromPartition('persist:main')) return;
  asked = key;
  const l = load();
  if (l.some(x => x.o === o && x.u === user && x.p === pass)) return;
  const r = await dialog.showMessageBox(win, { message: 'Сохранить пароль?', detail: o + '\n' + user, buttons: ['Сохранить', 'Нет'], cancelId: 1 });
  if (r.response === 0) store([...l.filter(x => !(x.o === o && x.u === user)), { o, u: user, p: pass }]);
});
const ui = (name, fn) => ipcMain.handle(name, (e, ...a) => e.sender === win.webContents ? fn(...a) : null);
ui('list', () => load().map(x => ({ o: x.o, u: x.u })));
ui('del', i => { const l = load(); l.splice(i, 1); store(l); });
ui('copy', i => clipboard.writeText(load()[i].p));
ui('fill', async id => {
  const wc = webContents.fromId(id), o = origin(wc.getURL()), found = load().filter(x => x.o === o);
  if (!found.length) return 'Для этого сайта нет сохранённого пароля';
  let i = 0;
  if (found.length > 1) i = (await dialog.showMessageBox(win, { message: 'Аккаунт', buttons: found.map(x => x.u) })).response;
  if (origin(wc.getURL()) === o) wc.send('fill', found[i].u, found[i].p);
});
const isolated = u => { try { const h = new URL(u).hostname; return h === 'max.ru' || h.endsWith('.max.ru'); } catch { return false; } };

// Google чаще отклоняет вход, если в User-Agent есть Electron
app.userAgentFallback = app.userAgentFallback.replace(/like Gecko\).*?Chrome/, 'like Gecko) Chrome').replace(/ Electron\/\S+/, '');

app.whenReady().then(() => {
  // изолированный раздел без "persist:" живёт только в памяти; все разрешения запрещены
  const iso = session.fromPartition('iso');
  iso.setPermissionRequestHandler((wc, p, cb) => cb(false));
  iso.setPermissionCheckHandler(() => false);
  iso.on('will-download', e => e.preventDefault());
  win = new BrowserWindow({ width: 1200, height: 800, autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), webPreferences: { webviewTag: true, preload: path.join(__dirname, 'ui.js') } });
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload;
    if (params.partition === 'persist:main') prefs.preload = path.join(__dirname, 'page.js'); prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
  });
  win.loadFile('index.html');
});

app.on('web-contents-created', (e, wc) => {
  if (wc.getType() !== 'webview') return;
  const iso = wc.session === session.fromPartition('iso');
  const send = url => wc.hostWebContents.executeJavaScript(`tab(${JSON.stringify(url)}, ${iso || isolated(url)})`);
  wc.setWindowOpenHandler(({ url, disposition }) => {
    // окно входа Google должно остаться связанным со страницей
    if (!iso && disposition === 'new-window' && !isolated(url)) return { action: 'allow' };
    if (/^https?:/.test(url)) send(url); return { action: 'deny' }; });
  wc.on('will-navigate', (ev, url) => {
    if (!/^https?:/.test(url)) ev.preventDefault();
    else if (!iso && isolated(url)) { ev.preventDefault(); send(url); }
  });
});
app.on('window-all-closed', () => app.quit());
