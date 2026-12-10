/* 교재 슬라이드쇼 (학사관리 › 교재리스트 › 교재 옆 [슬라이드] 버튼) — 2026-12-09
   교사용 PDF 로 수업하던 선생님들을 위한 화면. 문제만 크게 띄우고, 키를 누르면 답이 나온다.
   · 자료는 tools/slides_pack.py 가 만든 .slides 파일 하나(Supabase Storage 'textbook-pdf' 비공개 폴더). 쪽마다 '문제 그림'과 '답 그림'이 따로 들어 있어서
     답을 화면 위에 겹쳐 그리는 방식이다(PDF 를 그대로 띄우면 답이 보인다).
   · 쪽이 세로라 가로 화면에 그대로 띄우면 글씨가 작다 → 기본은 '반쪽씩'(위 절반 → 아래 절반)으로 화면 폭에 꽉 채운다(선생님이 '한 장 전체'로 바꿀 수 있음).
     반으로 가르는 높이(sy)는 tools/slides_pack.py 가 가운데 근처의 빈 띠에서 잡아 둔다. 표지처럼 글이 적은 쪽은 sy=0 이라 안 나눈다.
   · 답(파란 글씨·동그라미 등)은 처음엔 없고 키를 누를 때마다 묶음(문제 번호별 / 번호 없는 쪽은 위아래 붙은 줄 덩어리)이 하나씩 나온다. '한 번에'로 바꾸면 보이는 화면의 답이 한꺼번에 나온다.
   · 이어하기: 닫을 때 마지막 쪽을 저장(slide_progress, 선생님 계정×교재). 답까지 다 봤으면 다음 쪽부터, 아니면 그 쪽부터 다시 연다.
     담임 계정은 읽기 전용이라 saveDB 를 안 쓰고 표에 직접 쓴다(미통과 관리·실라버스와 같은 이유). 표가 없으면 이 브라우저(localStorage)에만 기억한다.
   · 클래스 이름은 전부 ss- 로 시작(사이트의 흔한 이름과 겹쳐 화면이 사라진 적이 있어서). */
const SLIDE = { ov:null, d:null, vs:[], vi:0, s:0, mode:'each', split:true, imgs:new Map(), urls:new Map(), cur:null, saveT:0, hideT:0, tableOk:true };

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
/* 화면(view) = 쪽의 위 절반 / 아래 절반 / 한 장 전체. 답 묶음은 가운데 높이가 그 화면 안에 있는 것만 그 화면의 몫이다. */
/* 쪽을 화면 크기에 맞춰 몇 조각으로 나눌지 정한다(slidePartsFor): 가로가 꽉 차는 글씨 크기의 72% 이상이 되는 가장 적은 조각 수.
   16:9 화면이면 보통 2조각(위·아래 절반), 세로로 긴 화면이면 1조각. 나누는 높이는 자료에 적힌 '잘라도 되는 빈 띠'(cuts) 중 가장 가까운 곳 —
   문제·그림·답이 중간에 잘리지 않게(예전엔 빈 띠를 못 가려서 03·04번 답이 다음 화면으로 넘어갔다). 표지(cover)는 안 나눈다. */
function slidePartsFor(pg,W,H){
  if(!SLIDE.split || pg.cover || !pg.cuts || !pg.cuts.length) return [0,pg.h];
  const pad=Math.round(pg.h*0.012), rlim=W/pg.w; let k=1;
  for(k=1;k<=4;k++){ const r=Math.min(rlim,H/(pg.h/k+2*pad)); if(r>=0.72*rlim) break; }
  if(k>4) k=4; if(k<=1) return [0,pg.h];
  const b=[0];
  for(let j=1;j<k;j++){
    const t=pg.h*j/k; let best=null;
    /* 조각이 너무 짧으면(표지 띠만 한 조각 · 맨 아래 한 줄만 한 조각) 그 자리는 안 쓴다. 쪽 높이의 18% 이상씩 남는 곳만.
       그런 자리가 없으면 한가운데를 그냥 자르지 말고 쪽을 통째로 보여준다 — 예전엔 못 찾으면 t 에서 그냥 잘라 표 한가운데·그림 위가 잘렸다(GRAMMAR MENTOR JOY 1, 2026-12-10) */
    pg.cuts.forEach(c=>{ if(c>=b[b.length-1]+pg.h*0.18 && c<=pg.h-pg.h*0.18*(k-j) && Math.abs(c-t)<pg.h*0.2 && (best===null||Math.abs(c-t)<Math.abs(best-t))) best=c; });
    if(best===null) return [0,pg.h];
    b.push(best);
  }
  b.push(pg.h); return b;
}
function slideViews(){
  const vs=[], W=window.innerWidth, H=window.innerHeight;
  SLIDE.d.pages.forEach((pg,pi)=>{
    const bd=slidePartsFor(pg,W,H), pad=Math.round(pg.h*0.012);
    for(let k=0;k<bd.length-1;k++){
      const y0=bd[k], y1=bd[k+1], v={pi,part:k,y0,y1,d0:k?Math.max(0,y0-pad):0,d1:k<bd.length-2?Math.min(pg.h,y1+pad):pg.h,whole:bd.length===2,g:[]};
      (pg.g||[]).forEach((g,gi)=>{ const cy=(g.u[1]+g.u[3])/2; if(cy>=y0&&(cy<y1||y1>=pg.h)) v.g.push(gi); });
      vs.push(v);
    }
  });
  return vs;
}
function slideView(){ return SLIDE.vs[SLIDE.vi]; }
function slideSteps(v){ v=v||slideView(); return !v||!v.g.length ? 0 : (SLIDE.mode==='each' ? v.g.length : 1); }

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
  SLIDE.cur={file,bk,label:label||SLIDE.d.title||file}; SLIDE.vi=0; SLIDE.s=0; SLIDE.imgs=new Map(); SLIDE.urls=new Map();
  try{ SLIDE.split=localStorage.getItem('jls_slide_split')!=='0'; }catch(e){ SLIDE.split=true; }
  SLIDE.vs=slideViews();
  const prog=await slideProgGet(bk);
  slideBuild();
  if(prog && prog.page>0){
    const pi=Math.max(0,Math.min(prog.page,SLIDE.d.pages.length)-1);
    let vi=SLIDE.vs.findIndex(v=>v.pi===pi && (v.part===(prog.part||0) || v.whole));
    if(vi<0) vi=SLIDE.vs.findIndex(v=>v.pi===pi); if(vi<0) vi=0;
    const next=prog.done ? Math.min(vi+1,SLIDE.vs.length-1) : vi;
    slideAsk(prog.page, vi, next);
  } else slideGo(0);
}
function slideDesc(vi){ const v=SLIDE.vs[vi], pg=SLIDE.d.pages[v.pi]; const n=SLIDE.vs.filter(x=>x.pi===v.pi).length; return pg.p+'쪽'+(n>1?' ('+(v.part+1)+'/'+n+')':''); }
function slideAsk(pgNo,vi,next){
  const m=document.createElement('div'); m.className='ss-ask';
  m.innerHTML='<div class="ss-askbox"><b>지난번에 '+slideDesc(vi)+'까지 했어요</b><div>'+slideDesc(next)+'부터 이어서 할까요?</div>'
    +'<button class="ss-b pri" data-a="r">'+slideDesc(next)+'부터 이어서</button><button class="ss-b" data-a="s">처음부터</button></div>';
  m.onclick=e=>{ const a=e.target.getAttribute&&e.target.getAttribute('data-a'); if(!a) return; m.remove(); slideGoView(a==='r'?next:0); };
  SLIDE.ov.appendChild(m);
}
function slideBuild(){
  const ov=SLIDE.ov, d=SLIDE.d;
  const chap=(d.chapters||[]).map(c=>'<option value="'+c.p+'">'+slideEsc(c.t)+'</option>').join('');
  ov.innerHTML=
   '<div class="ss-stage"><div class="ss-view"><div class="ss-pg"><img class="ss-q" alt=""><canvas class="ss-ac"></canvas></div></div></div>'
  +'<div class="ss-bar"><div class="ss-l"><button class="ss-b" data-c="first" title="첫 쪽 (Home)">⏮ 처음</button>'
  +'<button class="ss-b" data-c="prev" title="이전 (←)">◀</button>'
  +'<span class="ss-no"><input class="ss-in" type="text" inputmode="numeric" value="1"> / '+d.pages.length+'</span>'
  +'<button class="ss-b" data-c="next" title="다음 (스페이스 · →)">▶</button>'
  +(chap?'<select class="ss-sel" title="챕터로 이동"><option value="">목차</option>'+chap+'</select>':'')+'</div>'
  +'<div class="ss-t">'+slideEsc(SLIDE.cur.label)+'</div>'
  +'<div class="ss-r"><button class="ss-b" data-c="mode" title="답 나오는 방식 (M)"></button><button class="ss-b" data-c="split" title="화면 나누기 (S)"></button><button class="ss-b" data-c="reveal" title="답 보기·숨기기 (R)">답 보기</button><button class="ss-b" data-c="close" title="닫기 (Esc)">✕ 닫기</button></div></div>'
  +'<div class="ss-hint">스페이스·→ 답 / 다음 쪽 · ← 이전 · R 답 전체 · M 방식 · Home 처음 · Esc 닫기</div>';
  ov.onclick=e=>{
    const c=e.target.getAttribute&&e.target.getAttribute('data-c');
    if(c){ e.stopPropagation(); slideCmd(c); return; }
    if(e.target.closest('.ss-bar')||e.target.closest('.ss-ask')) return;
    const x=e.clientX/window.innerWidth; if(x<0.18) slideBack(); else slideNext();
  };
  const inp=ov.querySelector('.ss-in');
  inp.onclick=e=>{ e.stopPropagation(); inp.select(); };
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter'){ const n=parseInt(inp.value,10); if(n>=1&&n<=d.pages.length) slideGoPage(n-1); inp.blur(); } if(e.key==='Escape'){ inp.blur(); } };
  const sel=ov.querySelector('.ss-sel'); if(sel){ sel.onclick=e=>e.stopPropagation(); sel.onchange=()=>{ if(sel.value) slideGoPage(parseInt(sel.value,10)-1); sel.value=''; sel.blur(); }; }
  document.addEventListener('keydown',slideKey,true);
  ov.addEventListener('mousemove',slideShowBar); ov.addEventListener('touchstart',slideShowBar,{passive:true});
  window.addEventListener('resize',slideResize);
  slideShowBar(); slideModeLabel();
}
function slideShowBar(){ const ov=SLIDE.ov; if(!ov) return; ov.classList.add('bar'); clearTimeout(SLIDE.hideT); SLIDE.hideT=setTimeout(()=>{ if(SLIDE.ov && !document.activeElement.classList.contains('ss-in')) SLIDE.ov.classList.remove('bar'); },2800); }
function slideEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function slideModeLabel(){ const o=SLIDE.ov; if(!o) return; const b=o.querySelector('[data-c="mode"]'); if(b) b.textContent='답: '+(SLIDE.mode==='each'?'하나씩':'한 번에'); const c=o.querySelector('[data-c="split"]'); if(c) c.textContent='화면: '+(SLIDE.split?'나눠서':'한 장'); }
function slideCmd(c){
  if(c==='first') slideGoView(0); else if(c==='prev') slideBack(); else if(c==='next') slideNext();
  else if(c==='close') slideClose(); else if(c==='reveal') slideToggleAll();
  else if(c==='mode'){ SLIDE.mode=SLIDE.mode==='each'?'all':'each'; try{ localStorage.setItem('jls_slide_mode',SLIDE.mode); }catch(e){} slideModeLabel(); SLIDE.s=Math.min(SLIDE.s,slideSteps()); slidePaintAns(); slideSave(); }
  else if(c==='split'){ const pi=slideView().pi; SLIDE.split=!SLIDE.split; try{ localStorage.setItem('jls_slide_split',SLIDE.split?'1':'0'); }catch(e){} SLIDE.vs=slideViews(); slideModeLabel(); slideGoPage(pi); }
}
function slideKey(e){
  if(!SLIDE.ov) return;
  if(e.target&&e.target.classList&&e.target.classList.contains('ss-in')) return;
  const k=e.key; let used=true;
  if(k===' '||k==='ArrowRight'||k==='Enter'||k==='PageDown') slideNext();
  else if(k==='ArrowLeft'||k==='Backspace'||k==='PageUp') slideBack();
  else if(k==='Home') slideGoView(0); else if(k==='End') slideGoView(SLIDE.vs.length-1);
  else if(k==='r'||k==='R'||k==='ㄱ') slideToggleAll();
  else if(k==='m'||k==='M'||k==='ㅡ') slideCmd('mode');
  else if(k==='s'||k==='S'||k==='ㄴ') slideCmd('split');
  else if(k==='Escape') slideClose();
  else used=false;
  if(used){ e.preventDefault(); e.stopPropagation(); slideShowBar(); }
}
function slideNext(){
  if(SLIDE.s<slideSteps()){ SLIDE.s++; slidePaintAns(); slideSave(); }
  else if(SLIDE.vi<SLIDE.vs.length-1) slideGoView(SLIDE.vi+1);
}
function slideBack(){
  if(SLIDE.s>0){ SLIDE.s--; slidePaintAns(); slideSave(); }
  else if(SLIDE.vi>0) slideGoView(SLIDE.vi-1);
}
function slideToggleAll(){ const n=slideSteps(); if(!n) return; SLIDE.s=SLIDE.s>=n?0:n; slidePaintAns(); slideSave(); }
function slideGoPage(pi){ const vi=SLIDE.vs.findIndex(v=>v.pi===pi); slideGoView(vi<0?0:vi); }
function slideGo(pi){ slideGoPage(pi); }
async function slideGoView(vi){
  vi=Math.max(0,Math.min(SLIDE.vs.length-1,vi)); SLIDE.vi=vi; SLIDE.s=0;
  const v=SLIDE.vs[vi], pi=v.pi, d=SLIDE.d;
  await slideImg(pi,'q'); if(!SLIDE.ov) return;
  SLIDE.ov.querySelector('.ss-q').src=SLIDE.urls.get(pi+'q');
  SLIDE.ov.querySelector('.ss-in').value=String(d.pages[pi].p);
  slideFit(); const vw=SLIDE.ov.querySelector('.ss-view'); vw.classList.remove('ss-in'); void vw.offsetWidth; vw.classList.add('ss-in'); await slidePaintAns();
  const nx=SLIDE.vs[vi+1]; if(nx){ slideImg(nx.pi,'q'); slideImg(nx.pi,'a'); }       // 다음 화면 그림을 미리 풀어 둔다
  slideSave();
}
async function slidePaintAns(){
  const v=slideView(), pg=SLIDE.d.pages[v.pi], cv=SLIDE.ov&&SLIDE.ov.querySelector('.ss-ac'); if(!cv) return;
  cv.width=pg.w; cv.height=pg.h; const cx=cv.getContext('2d'); cx.clearRect(0,0,pg.w,pg.h);
  const btn=SLIDE.ov.querySelector('[data-c="reveal"]'), n=slideSteps(v);
  if(!n){ btn.style.visibility='hidden'; return; } btn.style.visibility='visible';
  btn.textContent=SLIDE.s>=n?'답 숨기기':'답 보기';
  if(!SLIDE.s) return;
  const a=await slideImg(v.pi,'a'); if(!a) return;
  const upto=SLIDE.mode==='each' ? SLIDE.s : v.g.length;
  const NOTE=1.5;       // 작은 파란 힌트 글씨는 1.5배로 키워 보여 준다(운영자: 애들이 잘 안 보인다)
  for(let k=0;k<Math.min(upto,v.g.length);k++){
    const g=pg.g[v.g[k]];
    const put=(r,f)=>{ const x=Math.max(0,r[0]),y=Math.max(0,r[1]),w=Math.min(pg.w,r[2])-x,h=Math.min(pg.h,r[3])-y; if(w<=0||h<=0) return;
      if(!f||f<=1){ cx.drawImage(a,x,y,w,h,x,y,w,h); return; }
      const ff=Math.max(1,Math.min(f,(pg.w-10-x)/w)), dh=h*ff, dy=Math.max(0,Math.min(pg.h-dh,y)); cx.drawImage(a,x,y,w,h,x,dy,w*ff,dh); };
    if(g.m&&g.m.length) g.m.forEach(r=>put(r,1)); else if(g.b) put(g.b,1);
    (g.n||[]).forEach(r=>put(r,NOTE));
  }
}
function slideResize(){
  if(!SLIDE.ov||!SLIDE.d) return; clearTimeout(SLIDE.rsT);
  SLIDE.rsT=setTimeout(()=>{ const pi=slideView().pi, part=slideView().part; SLIDE.vs=slideViews(); let vi=SLIDE.vs.findIndex(v=>v.pi===pi&&v.part===part); if(vi<0) vi=SLIDE.vs.findIndex(v=>v.pi===pi); SLIDE.vi=Math.max(0,vi); SLIDE.s=0; slideFit(); slidePaintAns(); },200);
}
function slideFit(){
  const ov=SLIDE.ov; if(!ov||!SLIDE.d) return; const v=slideView(); if(!v) return; const pg=SLIDE.d.pages[v.pi];
  const vw=ov.querySelector('.ss-view'), box=ov.querySelector('.ss-pg'); if(!vw||!box) return;
  const hv=v.d1-v.d0, W=window.innerWidth, H=window.innerHeight, r=Math.min(W/pg.w,H/hv);
  vw.style.width=Math.floor(pg.w*r)+'px'; vw.style.height=Math.floor(hv*r)+'px';
  box.style.width=Math.floor(pg.w*r)+'px'; box.style.height=Math.floor(pg.h*r)+'px'; box.style.top=(-Math.round(v.d0*r))+'px';
}
/* 이어하기 — 표 slide_progress(sql/slide_progress.sql). 표가 없으면 localStorage 만 쓴다. */
async function slideProgGet(bk){
  let rec=null;
  try{ const r=await sb.from('slide_progress').select('page,part,done,mode').eq('user_key',slideUserKey()).eq('book_key',bk).maybeSingle();
       if(r.error) throw r.error; SLIDE.tableOk=true; if(r.data) rec=r.data; }
  catch(e){ SLIDE.tableOk=false; console.warn('slide_progress 표를 못 읽음 — 이 브라우저에만 기억해요',e); }
  if(!rec){ try{ const j=JSON.parse(localStorage.getItem(slideLsKey(bk))||'null'); if(j) rec=j; }catch(e){} }
  return rec;
}
function slideRec(){ const v=slideView(), n=slideSteps(v); return { page:SLIDE.d.pages[v.pi].p, part:v.part, done: n===0 || SLIDE.s>=n }; }
function slideSave(){
  const c=SLIDE.cur, d=SLIDE.d; if(!c||!d) return;
  const rec=slideRec();
  try{ localStorage.setItem(slideLsKey(c.bk),JSON.stringify(rec)); }catch(e){}
  clearTimeout(SLIDE.saveT);
  SLIDE.saveT=setTimeout(()=>slideSaveNow(rec),700);
}
async function slideSaveNow(rec){
  const c=SLIDE.cur; if(!c||!SLIDE.tableOk) return;
  try{ const r=await sb.from('slide_progress').upsert([{user_key:slideUserKey(),book_key:c.bk,page:rec.page,part:rec.part||0,done:rec.done,mode:SLIDE.mode,updated_at:new Date().toISOString()}],{onConflict:'user_key,book_key'});
       if(r.error) throw r.error; }
  catch(e){ SLIDE.tableOk=false; console.warn('이어하기 저장 실패(표가 없을 수 있음)',e); }
}
function slideClose(){
  const ov=SLIDE.ov; if(!ov) return;
  clearTimeout(SLIDE.saveT);
  try{ slideSaveNow(slideRec()); }catch(e){}
  document.removeEventListener('keydown',slideKey,true); window.removeEventListener('resize',slideResize);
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
  .ss-view{position:relative;overflow:hidden;background:#fff}
  @keyframes ssin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  .ss-in{animation:ssin .22s ease-out}
  .ss-bar{pointer-events:auto}
  .ss-pg{position:absolute;left:0;background:#fff}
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
