/* 화면(index.html)이 쓸 수 있는 것만 열어 둔다 — 마우스 통과, 설정 읽기·저장, 파일·주소 열기, 최근 파일, 아이콘, 파일 고르기 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('jv', {
  hit: (on) => ipcRenderer.send('hit', !!on),
  cfg: () => ipcRenderer.invoke('cfg'),
  save: (c) => ipcRenderer.send('save', c),
  open: (t) => ipcRenderer.invoke('open', t),
  recent: (d) => ipcRenderer.invoke('recent', d),
  isDir: (p) => ipcRenderer.invoke('isDir', p),
  icon: (p) => ipcRenderer.invoke('icon', p),
  pick: (k) => ipcRenderer.invoke('pick', k),
  focus: () => ipcRenderer.invoke('focus'),
  pathOf: (f) => { try { return webUtils.getPathForFile(f); } catch (e) { return ''; } },
  on: (ch, fn) => { if (['pos','refresh','logout','peek'].includes(ch)) ipcRenderer.on(ch, (e, v) => fn(v)); }
});
