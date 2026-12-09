/* 교재 슬라이드쇼 (학사관리 › 교재리스트 › 교재 옆 [슬라이드] 버튼) — 2026-12-09
   교사용 PDF 로 수업하던 선생님들을 위한 화면. 문제만 크게 띄우고, 키를 누르면 답이 나온다.
   · 자료는 tools/slides_pack.py 가 만든 .slides 파일 하나(Supabase Storage 'textbook-pdf' 비공개 폴더). 쪽마다 '문제 그림'과 '답 그림'이 따로 들어 있어서
     답을 화면 위에 겹쳐 그리는 방식이다(PDF 를 그대로 띄우면 답이 보인다).
   · 답 나오는 방식은 선생님이 고른다: 한 번에 / 한 문제씩(번호별). 번호를 못 찾은 쪽은 한 번에만 나온다(meta.mode==='all').
   · 이어하기: 닫을 때 마지막 쪽을 저장(slide_progress, 선생님 계정×교재). 답까지 다 봤으면 다음 쪽부터, 아니면 그 쪽부터 다시 연다.
     담임 계정은 읽기 전용이라 saveDB 를 안 쓰고 표에 직접 쓴다(미통과 관리·실라버스와 같은 이유). 표가 없으면 이 브라우저(localStorage)에만 기억한다.
   · 클래스 이름은 전부 ss- 로 시작(사이트의 흔한 이름과 겹쳐 화면이 사라진 적이 있어서). */
const SLIDE = { ov:null, d:null, i:0, s:0, mode:'each', imgs:new Map(), urls:new Map(), cur:null, saveT:0, hideT:0, tableOk:true };

function slideUserKey(){ try{ return String((session && (session.userId||session.username)) || 'anon'); }catch(e){ return 'anon'; } }
function slideLsKey(bk){ return 'jls_slide_'+slideUserKey()+'_'+bk; }

async function slideLoadPack(file){
  const { data, error } = await sb.storage.from(TB_PDF.bucket).createSignedUrl(file, 600);
  if(error||!data||!data.signedUrl) throw (error||new Error('주소를 못 만들었어요'));
  const r=await fetch(data.signedUrl); if(!r.ok) throw new Error('파일을 못 받았어요 ('+r.status+')');
  const buf=await r.arrayBuffer(); const dv=new DataView(buf);
  const hl=dv.getUint32(0,false);
  const head=JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buf,4,hl)));
  head.base=4+hl; head.buf=buf; return head;
}
function slideImg(pi,kind){            // kind 'q'|'a' — 쪽 그림을 처음 필요할 때 한 번만 풀어서 캐시
  const k=pi+kind; if(SLIDE.imgs.has(k)) return SLIDE.imgs.get(k);
  const e=SLIDE.d.pages[pi][kind]; if(!e) return Promise.resolve(null);
  const blob=new Blob([new Uint8Array(SLIDE.d.buf,SLIDE.d.base+e[0],e[1])],{type:'image/webp'});
  const u=URL.createObjectURL(blob); SLIDE.urls.set(k,u);
  const p=new Promise(res=>{ const im=new Image(); im.onload=()=>res(im); im.onerror=()=>res(null); im.src=u; });
  SLIDE.imgs.set(k,p); return p;
}
function slideSteps(pg){ return !pg.a ? 0 : (pg.mode==='each' && SLIDE.mode==='each' ? pg.g.length : 1); }

async function slideOpen(file, label){
  slideCss();
  const bk=tbPdfKey(file);
  const ov=document.createElement('div'); ov.className='ss-ov'; ov.innerHTML='<div class="ss-load">슬라이드를 불러오는 중…</div>';
  document.body.appendChild(ov); SLIDE.ov=ov;
  try{ if(ov.requestFullscreen) ov.requestFullscreen().catch(()=>{}); }catch(e){}
  try{ SLIDE.mode=localStorage.getItem('jls_slide_mode')||'each'; }catch(e){ SLIDE.mode='each'; }
  try{
    SLIDE.d=await slideLoadPack(file);
  }catch(e){ console.error('슬라이드 열기 실패',e); ov.remove(); SLIDE.ov=null; toast('슬라이드를 열지 못했어요 — 잠시 뒤 다시 눌러 주세요','err'); return; }
  SLIDE.cur={file,bk,label:label||SLIDE.d.title||file}; SLIDE.i=0; SLIDE.s=0; SLIDE.imgs=new Map(); SLIDE.urls=new Map();
  const prog=await slideProgGet(bk);
  slideBuild();
  if(prog && prog.page>0){
    const pg=Math.min(prog.page,SLIDE.d.pages.length);
    const next=prog.done ? Math.min(pg+1,SLIDE.d.pages.length) : pg;
    slideAsk(pg, next);
  } else slideGo(0);
}
function slideAsk(pg,next){
  const m=document.createElement('div'); m.className='ss-ask';
  m.innerHTML='<div class="ss-askbox"><b>지난번에 '+pg+'쪽까지 했어요</b><div>'+(next!==pg?'다음 '+next+'쪽부터 이어서 할까요?':pg+'쪽부터 이어서 할까요?')+'</div>'
    +'<button class="ss-b pri" data-a="r">'+next+'쪽부터 이어서</button><button class="ss-b" data-a="s">처음부터</button></div>';
  m.onclick=e=>{ const a=e.target.getAttribute&&e.target.getAttribute('data-a'); if(!a) return; m.remove(); slideGo(a==='r'?next-1:0); };
  SLIDE.ov.appendChild(m);
}
function slideBuild(){
  const ov=SLIDE.ov, d=SLIDE.d;
  const chap=(d.chapters||[]).map(c=>'<option value="'+c.p+'">'+slideEsc(c.t)+'</option>').join('');
  ov.innerHTML=
   '<div class="ss-stage"><div class="ss-pg"><img class="ss-q" alt=""><canvas class="ss-ac"></canvas></div></div>'
  +'<div class="ss-bar"><div class="ss-l"><button class="ss-b" data-c="first" title="첫 쪽 (Home)">⏮ 처음</button>'
  +'<button class="ss-b" data-c="prev" title="이전 (←)">◀</button>'
  +'<span class="ss-no"><input class="ss-in" type="text" inputmode="numeric" value="1"> / '+d.pages.length+'</span>'
  +'<button class="ss-b" data-c="next" title="다음 (스페이스 · →)">▶</button>'
  +(chap?'<select class="ss-sel" title="챕터로 이동"><option value="">목차</option>'+chap+'</select>':'')+'</div>'
  +'<div class="ss-t">'+slideEsc(SLIDE.cur.label)+'</div>'
  +'<div class="ss-r"><button class="ss-b" data-c="mode" title="답 나오는 방식 (M)"></button><button class="ss-b" data-c="reveal" title="답 보기·숨기기 (R)">답 보기</button><button class="ss-b" data-c="close" title="닫기 (Esc)">✕ 닫기</button></div></div>'
  +'<div class="ss-hint">스페이스·→ 답 / 다음 쪽 · ← 이전 · R 답 전체 · M 방식 · Home 처음 · Esc 닫기</div>';
  ov.onclick=e=>{
    const c=e.target.getAttribute&&e.target.getAttribute('data-c');
    if(c){ e.stopPropagation(); slideCmd(c); return; }
    if(e.target.closest('.ss-bar')||e.target.closest('.ss-ask')) return;
    const x=e.clientX/window.innerWidth; if(x<0.18) slideBack(); else slideNext();
  };
  const inp=ov.querySelector('.ss-in');
  inp.onclick=e=>{ e.stopPropagation(); inp.select(); };
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter'){ const n=parseInt(inp.value,10); if(n>=1&&n<=d.pages.length) slideGo(n-1); inp.blur(); } if(e.key==='Escape'){ inp.blur(); } };
  const sel=ov.querySelector('.ss-sel'); if(sel){ sel.onclick=e=>e.stopPropagation(); sel.onchange=()=>{ if(sel.value) slideGo(parseInt(sel.value,10)-1); sel.value=''; sel.blur(); }; }
  document.addEventListener('keydown',slideKey,true);
  ov.addEventListener('mousemove',slideShowBar); ov.addEventListener('touchstart',slideShowBar,{passive:true});
  window.addEventListener('resize',slideFit);
  slideShowBar(); slideModeLabel();
}
function slideShowBar(){ const ov=SLIDE.ov; if(!ov) return; ov.classList.add('bar'); clearTimeout(SLIDE.hideT); SLIDE.hideT=setTimeout(()=>{ if(SLIDE.ov && !document.activeElement.classList.contains('ss-in')) SLIDE.ov.classList.remove('bar'); },2800); }
function slideEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function slideModeLabel(){ const b=SLIDE.ov&&SLIDE.ov.querySelector('[data-c="mode"]'); if(b) b.textContent='답: '+(SLIDE.mode==='each'?'한 문제씩':'한 번에'); }
function slideCmd(c){
  if(c==='first') slideGo(0); else if(c==='prev') slideBack(); else if(c==='next') slideNext();
  else if(c==='close') slideClose(); else if(c==='reveal') slideToggleAll();
  else if(c==='mode'){ SLIDE.mode=SLIDE.mode==='each'?'all':'each'; try{ localStorage.setItem('jls_slide_mode',SLIDE.mode); }catch(e){} slideModeLabel(); SLIDE.s=Math.min(SLIDE.s,slideSteps(SLIDE.d.pages[SLIDE.i])); slidePaintAns(); slideSave(); }
}
function slideKey(e){
  if(!SLIDE.ov) return;
  if(e.target&&e.target.classList&&e.target.classList.contains('ss-in')) return;
  const k=e.key; let used=true;
  if(k===' '||k==='ArrowRight'||k==='Enter'||k==='PageDown') slideNext();
  else if(k==='ArrowLeft'||k==='Backspace'||k==='PageUp') slideBack();
  else if(k==='Home') slideGo(0); else if(k==='End') slideGo(SLIDE.d.pages.length-1);
  else if(k==='r'||k==='R'||k==='ㄱ') slideToggleAll();
  else if(k==='m'||k==='M'||k==='ㅡ') slideCmd('mode');
  else if(k==='Escape') slideClose();
  else used=false;
  if(used){ e.preventDefault(); e.stopPropagation(); slideShowBar(); }
}
function slideNext(){
  const pg=SLIDE.d.pages[SLIDE.i], n=slideSteps(pg);
  if(SLIDE.s<n){ SLIDE.s++; slidePaintAns(); slideSave(); }
  else if(SLIDE.i<SLIDE.d.pages.length-1) slideGo(SLIDE.i+1);
}
function slideBack(){
  if(SLIDE.s>0){ SLIDE.s--; slidePaintAns(); slideSave(); }
  else if(SLIDE.i>0) slideGo(SLIDE.i-1);
}
function slideToggleAll(){ const n=slideSteps(SLIDE.d.pages[SLIDE.i]); if(!n) return; SLIDE.s=SLIDE.s>=n?0:n; slidePaintAns(); slideSave(); }
async function slideGo(i){
  const d=SLIDE.d; i=Math.max(0,Math.min(d.pages.length-1,i)); SLIDE.i=i; SLIDE.s=0;
  const q=await slideImg(i,'q'); if(!SLIDE.ov) return;
  const im=SLIDE.ov.querySelector('.ss-q'); im.src=SLIDE.urls.get(i+'q');
  SLIDE.ov.querySelector('.ss-in').value=String(d.pages[i].p);
  await slidePaintAns(); slideFit();
  if(i+1<d.pages.length){ slideImg(i+1,'q'); slideImg(i+1,'a'); }       // 다음 쪽을 미리 풀어 둔다
  slideSave();
}
async function slidePaintAns(){
  const pg=SLIDE.d.pages[SLIDE.i], cv=SLIDE.ov&&SLIDE.ov.querySelector('.ss-ac'); if(!cv) return;
  cv.width=pg.w; cv.height=pg.h; const cx=cv.getContext('2d'); cx.clearRect(0,0,pg.w,pg.h);
  const btn=SLIDE.ov.querySelector('[data-c="reveal"]');
  if(!pg.a){ btn.style.visibility='hidden'; return; } btn.style.visibility='visible';
  const n=slideSteps(pg); btn.textContent=SLIDE.s>=n?'답 숨기기':'답 보기';
  if(!SLIDE.s) return;
  const a=await slideImg(SLIDE.i,'a'); if(!a) return;
  if(SLIDE.mode==='each' && pg.mode==='each'){
    for(let k=0;k<Math.min(SLIDE.s,pg.g.length);k++){ const g=pg.g[k]; const x=Math.max(0,g[0]),y=Math.max(0,g[1]),w=Math.min(pg.w,g[2])-x,h=Math.min(pg.h,g[3])-y; if(w>0&&h>0) cx.drawImage(a,x,y,w,h,x,y,w,h); }
  } else cx.drawImage(a,0,0);
}
function slideFit(){
  const ov=SLIDE.ov; if(!ov||!SLIDE.d) return; const pg=SLIDE.d.pages[SLIDE.i], box=ov.querySelector('.ss-pg'); if(!pg||!box) return;
  const W=window.innerWidth, H=window.innerHeight, r=Math.min(W/pg.w,H/pg.h);
  box.style.width=Math.floor(pg.w*r)+'px'; box.style.height=Math.floor(pg.h*r)+'px';
}
/* 이어하기 — 표 slide_progress(sql/slide_progress.sql). 표가 없으면 localStorage 만 쓴다. */
async function slideProgGet(bk){
  let rec=null;
  try{ const r=await sb.from('slide_progress').select('page,done,mode').eq('user_key',slideUserKey()).eq('book_key',bk).maybeSingle();
       if(r.error) throw r.error; SLIDE.tableOk=true; if(r.data) rec=r.data; }
  catch(e){ SLIDE.tableOk=false; console.warn('slide_progress 표를 못 읽음 — 이 브라우저에만 기억해요',e); }
  if(!rec){ try{ const j=JSON.parse(localStorage.getItem(slideLsKey(bk))||'null'); if(j) rec=j; }catch(e){} }
  return rec;
}
function slideSave(){
  const c=SLIDE.cur, d=SLIDE.d; if(!c||!d) return;
  const pg=d.pages[SLIDE.i], n=slideSteps(pg);
  const rec={ page:pg.p, done: n===0 || SLIDE.s>=n };
  try{ localStorage.setItem(slideLsKey(c.bk),JSON.stringify(rec)); }catch(e){}
  clearTimeout(SLIDE.saveT);
  SLIDE.saveT=setTimeout(()=>slideSaveNow(rec),700);
}
async function slideSaveNow(rec){
  const c=SLIDE.cur; if(!c||!SLIDE.tableOk) return;
  try{ const r=await sb.from('slide_progress').upsert([{user_key:slideUserKey(),book_key:c.bk,page:rec.page,done:rec.done,mode:SLIDE.mode,updated_at:new Date().toISOString()}],{onConflict:'user_key,book_key'});
       if(r.error) throw r.error; }
  catch(e){ SLIDE.tableOk=false; console.warn('이어하기 저장 실패(표가 없을 수 있음)',e); }
}
function slideClose(){
  const ov=SLIDE.ov; if(!ov) return;
  clearTimeout(SLIDE.saveT);
  try{ const pg=SLIDE.d.pages[SLIDE.i], n=slideSteps(pg); slideSaveNow({page:pg.p,done:n===0||SLIDE.s>=n}); }catch(e){}
  document.removeEventListener('keydown',slideKey,true); window.removeEventListener('resize',slideFit);
  try{ if(document.fullscreenElement) document.exitFullscreen(); }catch(e){}
  SLIDE.urls.forEach(u=>URL.revokeObjectURL(u)); SLIDE.urls=new Map(); SLIDE.imgs=new Map();
  ov.remove(); SLIDE.ov=null; SLIDE.d=null;
}
function slideCss(){
  if(document.getElementById('ssCss')) return;
  const s=document.createElement('style'); s.id='ssCss';
  s.textContent=`
  .ss-ov{position:fixed;inset:0;z-index:100000;background:#1d1b24;display:flex;align-items:center;justify-content:center;font-family:inherit;user-select:none}
  .ss-load{color:#fff;font-size:18px}
  .ss-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
  .ss-pg{position:relative;background:#fff;box-shadow:0 4px 30px rgba(0,0,0,.4)}
  .ss-q,.ss-ac{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
  .ss-bar{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:rgba(40,36,52,.92);color:#fff;transform:translateY(-100%);transition:transform .2s;z-index:2}
  .ss-ov.bar .ss-bar{transform:none}
  .ss-l,.ss-r{display:flex;align-items:center;gap:8px}
  .ss-t{flex:1;text-align:center;font-size:14px;color:#cfc8e6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ss-b{background:#3a3550;color:#fff;border:0;border-radius:9px;padding:8px 14px;font-size:14px;cursor:pointer;font-family:inherit}
  .ss-b:hover{background:#4b4568}.ss-b.pri{background:#8b6fe0}
  .ss-no{color:#fff;font-size:14px}.ss-in{width:46px;text-align:center;border:0;border-radius:7px;padding:6px;font-size:14px;font-family:inherit}
  .ss-sel{background:#3a3550;color:#fff;border:0;border-radius:9px;padding:8px 10px;font-size:14px;max-width:220px;font-family:inherit}
  .ss-hint{position:absolute;left:0;right:0;bottom:8px;text-align:center;color:#8f89a8;font-size:12px;opacity:0;transition:opacity .2s;pointer-events:none}
  .ss-ov.bar .ss-hint{opacity:1}
  .ss-ask{position:absolute;inset:0;background:rgba(20,18,28,.6);display:flex;align-items:center;justify-content:center;z-index:3}
  .ss-askbox{background:#fff;border-radius:16px;padding:26px 30px;text-align:center;min-width:300px;color:#2b2540}
  .ss-askbox b{font-size:18px}.ss-askbox div{margin:10px 0 18px;color:#6b6585}
  .ss-askbox .ss-b{margin:0 5px;background:#ece8f8;color:#4a3d8f}.ss-askbox .ss-b.pri{background:#8b6fe0;color:#fff}
  `;
  document.head.appendChild(s);
}
