const { app, BrowserWindow, Menu, dialog, session, screen, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { createServer } = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

app.setName('Digital Life');
let child, win, quitting = false, compact = false, original;
const root = path.resolve(__dirname, '..');
const packaged = app.isPackaged;
const brain = packaged ? path.join(process.resourcesPath, 'brain') : root;

async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function launch() {
  const port = await reservePort();
  const origin = 'http://127.0.0.1:' + port;
  const python = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const binary = packaged ? path.join(brain, 'DigitalLifeServer.exe') : python;
  const index = path.join(brain, packaged ? 'web' : 'Digital_Body_Web/dist', 'index.html');
  if (!existsSync(binary) || !existsSync(index)) throw new Error('启动文件不完整。请完整解压，开发版请先安装依赖并构建前端。');
  const env = { ...process.env, PYTHONUTF8: '1', PORT: String(port) };
  if (packaged) env.DIGITAL_LIFE_DB = path.join(app.getPath('userData'), 'data', 'digital_life.sqlite3');
  child = spawn(binary, packaged ? [] : [path.join(root, 'main.py')], {
    cwd: brain, env, windowsHide: true, stdio: 'ignore',
  });
  let failed = false;
  child.once('error', () => { failed = true; });
  child.once('exit', () => {
    failed = true;
    if (!quitting && win && !win.isDestroyed()) {
      dialog.showErrorBox('服务已停止', '本机服务意外退出，请重启 Digital Life。');
      app.quit();
    }
  });
  for (let n = 0; n < 120 && !failed; n++) {
    await delay(200);
    try {
      const res = await fetch(origin + '/health', { signal: AbortSignal.timeout(700), redirect: 'error' });
      const status = await res.json();
      if (status.app === 'digital-life' && status.version === '2.0.0' && !failed) return origin;
    } catch { /* local server still starting */ }
  }
  throw new Error('无法启动本机服务，请检查安装目录、配置与数据库写入权限。');
}

function switchSize() {
  if (!win || win.isDestroyed()) return;
  compact = !compact;
  if (compact) {
    if (win.isMaximized()) win.unmaximize();
    original = win.getBounds();
    const area = screen.getDisplayMatching(original).workArea;
    const width = Math.min(area.width, 426), height = Math.min(area.height, 620);
    win.setBounds({ width, height, x: area.x + area.width - width - 12, y: area.y + area.height - height - 12 });
  } else win.setBounds(original);
  win.setAlwaysOnTop(compact);
  win.setTitle(compact ? '小晴 · Ctrl+Shift+Space 展开' : 'Digital Life 2.0');
}

async function open() {
  const origin = await launch();
  if (quitting) return;
  const local = (contents, permission) => permission === 'media' && contents && contents === win?.webContents && contents.getURL().startsWith(origin + '/');
  const allowed = new Set();
  session.defaultSession.setPermissionCheckHandler((contents, permission, _, details) =>
    !!local(contents, permission) && allowed.has(details.mediaType));
  session.defaultSession.setPermissionRequestHandler(async (contents, permission, callback, info) => {
    const type = info.mediaTypes?.[0];
    if (!local(contents, permission) || info.mediaTypes?.length !== 1 || !['audio', 'video'].includes(type)) return callback(false);
    if (!allowed.has(type)) {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question', buttons: ['拒绝', '本次运行允许'], defaultId: 0, cancelId: 0,
        message: type === 'audio' ? '允许使用麦克风输入语音吗？' : '允许使用摄像头作为本地实景背景吗？',
      });
      if (response === 1) allowed.add(type);
    }
    callback(allowed.has(type));
  });
  win = new BrowserWindow({
    width: 1220, height: 820, minWidth: 386, minHeight: 550, show: false,
    autoHideMenuBar: true, title: 'Digital Life 2.0', backgroundColor: '#f6faff',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ipcMain.on('toggle-size', event => {
    if (event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame) switchSize();
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.code === 'Space' && (input.control || input.meta) && input.shift && !input.alt) {
      event.preventDefault();
      if (!input.isAutoRepeat) switchSize();
    }
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('page-title-updated', event => event.preventDefault());
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '窗口', submenu: [
      { label: '切换悬浮窗    Ctrl+Shift+Space', click: switchSize },
      { role: 'minimize' }, { role: 'quit', label: '退出' },
    ] },
    { label: '编辑', submenu: [{ role: 'undo' }, { role: 'redo' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }
  ]));
  await win.loadURL(origin);
  if (process.argv.includes('--compact')) switchSize();
  win.show();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.restore(); win.show(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { quitting = true; child?.kill(); });
  app.whenReady().then(open).catch(error => {
    if (!quitting) dialog.showErrorBox('Digital Life', error.message);
    app.quit();
  });
}
