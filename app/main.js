const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('disable-pinch');
let win;
function open() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 960, minHeight: 600, fullscreen: !process.env.OUTER_LOOP_TEST, backgroundColor: '#ff4d2d', title: 'Outer Loop', show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  win.once('ready-to-show', () => win.show()); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'index.html'), process.env.OUTER_LOOP_TEST ? { query: { test: '1', q: 'low' } } : undefined);
}
Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'Outer Loop', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
  { label: 'Window', submenu: [{ role: 'togglefullscreen' }, { role: 'minimize' }, { role: 'close' }] }]));
ipcMain.on('quit', () => app.quit()); ipcMain.on('fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));
if (!app.requestSingleInstanceLock()) app.quit(); else { app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.whenReady().then(open); }
app.on('window-all-closed', () => app.quit());
