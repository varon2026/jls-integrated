/* JLS 레벨테스트 바탕화면 위젯 (2026-12-22 운영자 요청)
   엣지 '앱으로 설치'로는 그냥 네모난 창이라 '화면 구석에서 스르륵 올라오는 알림'·'손잡이에 마우스를 대면 나오는 패널'이 안 돼서
   작은 프로그램으로 만들었다. 화면 한쪽 끝에 투명한 창을 세워 두고, 그 안에 손잡이·패널·알림을 그린다.
   투명한 부분은 마우스가 통과한다(setIgnoreMouseEvents) — 그래서 뒤의 창을 평소처럼 누를 수 있다.
   설치하면 '컴퓨터 켜면 자동 실행'이 켜져 있다(트레이 메뉴에서 끌 수 있음). */
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const SITE = 'https://varon2026.github.io/jls-integrated/';
const W = 420;                       // 창 폭(패널 372 + 여백)
const POS = [['left','왼쪽'],['right','오른쪽'],['left-low','왼쪽 아래'],['right-low','오른쪽 아래']];

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, tray = null;
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
function readCfg(){ try{ return JSON.parse(fs.readFileSync(cfgPath(),'utf8')); }catch(e){ return {}; } }
function writeCfg(c){ try{ fs.writeFileSync(cfgPath(), JSON.stringify(c)); }catch(e){} }
let cfg = Object.assign({ pos:'right', firstRun:true }, readCfg());

function place(){
  if(!win) return;
  const wa = screen.getPrimaryDisplay().workArea;
  const left = cfg.pos.indexOf('left')===0;
  win.setBounds({ x: left ? wa.x : wa.x + wa.width - W, y: wa.y, width: W, height: wa.height });
  win.webContents.send('pos', cfg.pos);
}

function createWindow(){
  win = new BrowserWindow({
    width: W, height: 800, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true);
  win.setIgnoreMouseEvents(true, { forward: true });   // 처음엔 전부 통과 — 손잡이·패널 위에서만 잡는다
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { place(); win.showInactive(); });
  /* 바깥 링크는 프로그램 안이 아니라 기본 브라우저로 */
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(SITE)) shell.openExternal(url); return { action: 'deny' }; });
}

function buildTray(){
  const auto = app.getLoginItemSettings().openAtLogin;
  const menu = Menu.buildFromTemplate([
    { label: 'JLS 레벨테스트 위젯', enabled: false },
    { type: 'separator' },
    { label: '위치', submenu: POS.map(([k, t]) => ({ label: t, type: 'radio', checked: cfg.pos === k, click: () => { cfg.pos = k; writeCfg(cfg); place(); } })) },
    { label: '지금 새로고침', click: () => win && win.webContents.send('refresh') },
    { label: '홈페이지 열기', click: () => shell.openExternal(SITE) },
    { type: 'separator' },
    { label: '컴퓨터 켜면 자동 실행', type: 'checkbox', checked: auto, click: (m) => { app.setLoginItemSettings({ openAtLogin: m.checked }); buildTray(); } },
    { label: '로그아웃', click: () => win && win.webContents.send('logout') },
    { label: '종료', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
}

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('kr.jls.leveltest-widget');
  /* 처음 실행할 때 한 번 자동 실행을 켠다(운영자: 컴퓨터 켤 때마다 자동으로 떠야 함). 그 뒤엔 트레이에서 끈 값을 존중한다. */
  if (cfg.firstRun) { app.setLoginItemSettings({ openAtLogin: true }); cfg.firstRun = false; writeCfg(cfg); }
  createWindow();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.setToolTip('JLS 레벨테스트 위젯');
  tray.on('click', () => win && win.webContents.send('peek'));
  buildTray();
  screen.on('display-metrics-changed', place);
  screen.on('display-added', place);
  screen.on('display-removed', place);
});
app.on('second-instance', () => win && win.webContents.send('peek'));
app.on('window-all-closed', () => app.quit());

/* 화면 쪽에서 '지금 마우스가 손잡이·패널·알림 위인가'를 알려 준다 — 위면 클릭을 받고, 아니면 통과 */
ipcMain.on('hit', (e, on) => { if (!win) return; win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on('open', (e, url) => { if (typeof url === 'string' && url.startsWith(SITE)) shell.openExternal(url); });
ipcMain.handle('pos', () => cfg.pos);
