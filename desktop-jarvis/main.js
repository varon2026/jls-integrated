/* JARVIS 런처 (2026-12-28 대장 요청)
   대장은 큰 모니터에 홈페이지를 반씩 띄워 쓰기 때문에 바탕화면에 버튼을 깔면 안 보인다.
   그래서 화면 맨 위 가운데에 작은 띠 하나를 '항상 위'로 띄우고, 마우스를 올리면 판이 펼쳐지게 했다(클릭 없이).
   판 안의 폴더·바로가기·이번 주 일정은 대장이 직접 넣고 빼고 이름을 바꾼다 — 설정은 이 컴퓨터의 config.json 에만 저장.
   창은 투명하고, 띠·판 위가 아니면 마우스가 통과한다(setIgnoreMouseEvents) — 뒤의 창을 평소처럼 누를 수 있다. */
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const SITE = 'https://varon2026.github.io/jls-integrated/';
const W = 1040, H = 640;
const TRAY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA00lEQVR4nO1XQQ6AMAibxof4M9/mz/zJPGnMNqCdkBiVo5a2YTgwpa/HwCYsW87a+3UeKE4YbAn3GjFBrDBrRH0piUukLF41UJKxZ4vmjxHirRypOpUBD3HGRLMCHuIoh+jQSmQrJXFPWhIiXD5nq3YeAfK9R2CaPeBx9iin2oTXYG5EBgsbiIrfAGyAaUwGC80CjzBnAeI6AkPfhEey19Cqkph5gIbGqTahRy9YHJUBdJHoEW9VFJoFPSbQHnnuUmqRonFrLb9jxO3HhDUSsUu8O3a5fZgy5x67pgAAAABJRU5ErkJggg==';

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, tray = null;
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
function readCfg(){ try{ return JSON.parse(fs.readFileSync(cfgPath(),'utf8')); }catch(e){ return null; } }
function writeCfg(c){ try{ fs.writeFileSync(cfgPath(), JSON.stringify(c, null, 1)); }catch(e){} }

/* 처음 켤 때만 기본값을 만든다 — 바탕화면 폴더 + 바탕화면·공용 바탕화면의 바로가기(.lnk) + 홈페이지 주소.
   그 뒤에는 대장이 고친 값만 쓴다. */
function defaults(){
  const desk = app.getPath('desktop');
  const pub = path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop');
  const folders = [], shortcuts = [
    { name: '통합관리', target: SITE },
    { name: '교재관리', target: SITE + 'books-app/' },
    { name: 'Supabase', target: 'https://supabase.com/dashboard/project/hplndiuoohantbalixwu/sql/new' }
  ];
  const skip = /^(desktop\.ini|lively wallpaper|microsoft edge|jarvis)/i;
  [desk, pub].forEach((dir, i) => {
    let names = []; try { names = fs.readdirSync(dir); } catch(e) {}
    names.sort((a,b)=>a.localeCompare(b,'ko')).forEach(n => {
      if (skip.test(n)) return;
      const full = path.join(dir, n);
      let st; try { st = fs.statSync(full); } catch(e) { return; }
      if (st.isDirectory() && i === 0) folders.push({ name: n.replace(/^(\d+)\s*/, '$1 ').trim(), path: full });
      else if (/\.lnk$/i.test(n)) shortcuts.push({ name: n.replace(/\.lnk$/i,'').replace(/^윤경 - /,''), target: full });
    });
  });
  folders.push({ name: '바탕화면', path: desk });
  return { pos: 'center', firstRun: true, folders, shortcuts, events: [] };
}
let cfg = readCfg() || defaults();
if (!readCfg()) writeCfg(cfg);

function place(){
  if(!win) return;
  const wa = screen.getPrimaryDisplay().workArea;
  const x = cfg.pos === 'left' ? wa.x + 24 : cfg.pos === 'right' ? wa.x + wa.width - W - 24 : Math.round(wa.x + (wa.width - W) / 2);
  win.setBounds({ x, y: wa.y, width: W, height: Math.min(H, wa.height) });
  win.webContents.send('pos', cfg.pos);
}

function createWindow(){
  win = new BrowserWindow({
    width: W, height: H, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true);
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { place(); win.showInactive(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  /* 화면 밖으로 파일을 끌어다 놓았을 때 그 파일로 창이 넘어가 버리지 않게 */
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

function buildTray(){
  const auto = app.getLoginItemSettings().openAtLogin;
  const P = [['center','가운데 위'],['left','왼쪽 위'],['right','오른쪽 위']];
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'JARVIS', enabled: false },
    { type: 'separator' },
    { label: '위치', submenu: P.map(([k,t]) => ({ label: t, type: 'radio', checked: cfg.pos === k, click: () => { cfg.pos = k; writeCfg(cfg); place(); } })) },
    { label: '지금 새로고침', click: () => win && win.webContents.send('refresh') },
    { label: '설정 파일 위치 열기', click: () => shell.showItemInFolder(cfgPath()) },
    { type: 'separator' },
    { label: '컴퓨터 켜면 자동 실행', type: 'checkbox', checked: auto, click: (m) => { app.setLoginItemSettings({ openAtLogin: m.checked }); buildTray(); } },
    { label: '레벨테스트 로그아웃', click: () => win && win.webContents.send('logout') },
    { label: '종료', click: () => app.quit() }
  ]));
}

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('kr.jls.jarvis');
  if (cfg.firstRun) { app.setLoginItemSettings({ openAtLogin: true }); cfg.firstRun = false; writeCfg(cfg); }
  createWindow();
  tray = new Tray(nativeImage.createFromDataURL(TRAY));
  tray.setToolTip('JARVIS');
  tray.on('click', () => win && win.webContents.send('peek'));
  buildTray();
  screen.on('display-metrics-changed', place);
  screen.on('display-added', place);
  screen.on('display-removed', place);
});
app.on('second-instance', () => win && win.webContents.send('peek'));
app.on('window-all-closed', () => app.quit());

/* 화면 쪽이 '지금 마우스가 띠·판 위인가'를 알려 준다 — 위면 클릭을 받고, 아니면 통과 */
ipcMain.on('hit', (e, on) => { if (win) win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.handle('cfg', () => cfg);
ipcMain.on('save', (e, c) => { if (c && typeof c === 'object') { cfg = Object.assign(cfg, { folders: c.folders||[], shortcuts: c.shortcuts||[], events: c.events||[] }); writeCfg(cfg); } });
/* 열기 — 홈페이지 주소면 기본 브라우저, 아니면 탐색기가 여는 것처럼(폴더·엑셀·바로가기 다 됨) */
ipcMain.handle('open', async (e, t) => {
  if (typeof t !== 'string' || !t) return '';
  if (/^https?:\/\//i.test(t)) { await shell.openExternal(t); return ''; }
  return shell.openPath(t);
});
/* 폴더에 마우스를 올리면 최근에 바뀐 파일 6개 */
ipcMain.handle('recent', (e, dir) => {
  try {
    return fs.readdirSync(dir).filter(n => !/^(desktop\.ini|~\$)/i.test(n) && n[0] !== '.').map(n => {
      const full = path.join(dir, n); let st; try { st = fs.statSync(full); } catch(err) { return null; }
      return { name: n, full, t: st.mtimeMs, dir: st.isDirectory() };
    }).filter(Boolean).sort((a,b) => b.t - a.t).slice(0, 6);
  } catch(err) { return null; }
});
ipcMain.handle('isDir', (e, p) => { try { return fs.statSync(p).isDirectory(); } catch(err) { return null; } });
/* 바로가기 아이콘 — .lnk 를 그대로 물으면 윈도우가 '바로가기 파일' 아이콘(흰 종이+화살표)을 돌려줘서,
   바로가기가 가리키는 실제 프로그램(.exe)의 아이콘을 큰 크기로 가져온다. 홈페이지 주소는 화면 쪽이 선 아이콘을 그린다. */
ipcMain.handle('icon', async (e, p) => {
  try {
    if (/^https?:/i.test(p)) return '';
    let t = p;
    if (/\.lnk$/i.test(p)) { try { const l = shell.readShortcutLink(p); t = l.icon && fs.existsSync(l.icon) ? l.icon : (l.target || p); } catch(err) {} }
    return (await app.getFileIcon(t, { size: 'large' })).toDataURL();
  } catch(err) { return ''; }
});
ipcMain.handle('pick', async (e, kind) => {
  const r = await dialog.showOpenDialog(win, { properties: kind === 'dir' ? ['openDirectory'] : ['openFile'], defaultPath: app.getPath('desktop') });
  return r.canceled ? '' : r.filePaths[0];
});
ipcMain.handle('focus', () => { if (win) win.focus(); });
