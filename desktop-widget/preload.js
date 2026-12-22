/* 화면(index.html)이 쓸 수 있는 것만 열어 둔다 — 마우스 통과 켜고 끄기, 홈페이지 열기, 트레이 메뉴 신호 받기 */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jw', {
  hit: (on) => ipcRenderer.send('hit', !!on),
  open: (url) => ipcRenderer.send('open', url),
  pos: () => ipcRenderer.invoke('pos'),
  on: (ch, fn) => { if (['pos','refresh','logout','peek'].includes(ch)) ipcRenderer.on(ch, (e, v) => fn(v)); }
});
