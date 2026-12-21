/* 허브 카드 '변신' 미리보기 (2026-12-21 대장 요청: "마우스를 가져다 대면 멋있게 움직이면서 안에 뭐가 있고 무슨 기능을 쓸 수 있는지 뜨게")
   신규·학사관리·시험·총무 허브에서 카드 어디든 마우스를 올리면(0.05초)
   카드가 펼쳐지면서 그 안의 기능 칸들이 튀어나와 자리를 잡는다. 칸을 누르면 그 화면으로 바로 들어간다.
   · 카드 몸통(막대·숫자)에서는 안 열린다 — 본사 화면은 분원 막대를 읽다가 가려지면 안 되기 때문.
   · 마우스가 아닌 손가락(태블릿·폰)·좁은 화면·'움직임 줄이기' 설정에서는 아예 안 뜬다. 카드 자체 클릭은 예전 그대로.
   · 칸의 숫자는 카드에 이미 적힌 숫자를 읽어 온다(새로 계산하지 않음). 못 읽으면 숫자 없이 둔다.
   · 기능이 2개 이하인 카드(신입생 안내·교재리스트·시상관리·ACE 진급시험)는 펼칠 게 없어 그대로 둔다.
   기능 목록을 바꾸려면 아래 HM_FEATS 만 고치면 된다. 칸이 가리키는 화면 이름(route 등)이 바뀌면 같이 고칠 것. */
(function(){
const ICON={
 dash:'<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',
 seat:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
 sheet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
 up:'<path d="M12 19V7M6.5 12.5L12 7l5.5 5.5"/><path d="M5 4h14"/>',
 flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
 file:'<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
 cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
 pen:'<path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z"/><path d="M13.5 7l3.5 3.5"/>',
 grid:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>',
 chart:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
 key:'<circle cx="8" cy="12" r="3.5"/><path d="M11.5 12H20M17 12v3M20 12v2"/>',
 redo:'<path d="M20 7v5h-5"/><path d="M19.5 12A7.5 7.5 0 1 1 17 6.5"/>',
 check:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 slide:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M12 17v3M8 20h8"/>',
 book:'<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/>',
 box:'<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
 cart:'<path d="M3 4h2l2.2 10.5h10.6L20 7H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
 cash:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>',
 bank:'<path d="M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18"/>',
 search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
 barcode:'<path d="M4 5v14M7 5v14M11 5v14M14 5v14M18 5v14M20 5v14"/>'
};
function num(card,re){ const m=(card.textContent||'').replace(/\s+/g,' ').match(re); return m?m[1]:''; }
function brName(){ try{ const b=(typeof getBranch==='function')?getBranch(session.branchId):null; return (b&&b.name)||''; }catch(e){ return ''; } }
/* 각 카드의 기능 칸: [아이콘, 이름, 한 줄 설명, 숫자(없으면 ''), 누르면 할 일] */
function lt(tab,bulk){ return ()=>{ wonmuState.ltEntry=null; wonmuState.ltBulk=bulk?{exam:null,sub:'iv'}:null; wonmuState.ltTab=tab; wonmuGo('leveltest'); }; }
function iw(route){ return ()=>{ window.INWON_START=route; wonmuGo('inwon'); }; }
function sy(tab){ return ()=>{ window.SYL_START_TAB=tab; wonmuGo('syllabus'); }; }
function ex(start,v){ return ()=>{ window.EXAM_START=start+(v?'|'+v:''); openExam(); }; }
function bk(tab){ return ()=>{ window.BOOKS_START_TAB=tab; chongmuGo('books'); }; }
const HM_FEATS={
 '레벨테스트':card=>[
  ['cal','TEST 예약','캘린더 · 새 예약 · 예약 명단',num(card,/예약 (\d+)/)?num(card,/예약 (\d+)/)+'건':'',lt('status')],
  ['pen','성적 입력 · 성적표','인터뷰 · 지필 · Writing · 결과','',lt('score')],
  ['grid','일괄 입력','설명회처럼 한꺼번에 · 엑셀로 올리기','',lt('score',true)],
  ['search','조회','학생별 등록 여부 · 취약점 · 상담',num(card,/등록률 (\d+%)/),lt('analysis')],
  ['chart','분석','학년별 배정 레벨 · 작년과 비교','',lt('stats')]
 ],
 '인원현황':card=>{
  if(session.role==='admin') return [
   ['dash','통합 대시보드','전 분원 재원 · 신규 · 퇴원',num(card,/현재 재원 ([\d,]+명)/),iw('admin')],
   ['list','신규·퇴원 명단','이번 학기 들어오고 나간 학생',num(card,/신규 (\+\d+)/),iw('roster')],
   ['sheet','인원마감표','월별 마감 · 퇴원율 · 기간별 엑셀',num(card,/퇴원율 ([\d.]+%)/),iw('closing')],
   ['user','계정 관리','분원 · 선생님 계정','',iw('accounts')]
  ];
  const f=[
   ['dash','분원 대시보드','재원 · 신규 · 퇴원 · 상담률',num(card,/현재 재원 ([\d,]+명)/),iw('branch')],
   ['seat','반배정표','부 · 반별 학생 자리 · 엑셀','',iw('ban')],
   ['list','신규·퇴원 명단','이번 학기 들어오고 나간 학생',num(card,/신규 (\+\d+)/),iw('roster')],
   ['sheet','인원마감표','월별 마감 · 퇴원율 · 검산',num(card,/퇴원율 ([\d.]+%)/),iw('closing')],
   ['up','ACE 진급생','체스 → 에이스 진급 확정','',iw('acemove')],
   ['user','학생관리','정보 수정 · 퇴원 · 복귀','',iw('students')]
  ];
  if(/서수원/.test(brName())) f.push(['flag','미통과 관리','재시험 · 조치 기록','',iw('retest')]);
  f.push(['file','데이터관리','전체명단 · 퇴원생 업로드','',iw('data')]);
  return f;
 },
 '실라버스':()=>[
  ['cal','시험 캘린더','날짜별 단어 · 문인시 · DT','',sy('cal')],
  ['grid','담임별 실라버스','반마다 진도 달력 · 수정','',sy('syl')],
  ['check','문법 인증 범위','교재별 인증시험 범위','',sy('cert')],
  ['seat','몰입시간표','시간 설정 · 교재 라인업 · 엑셀','',sy('imm')]
 ],
 '진급 OT 안내':()=>['B','HB','PA1','PA2','A1','MA1'].map(c=>['slide',c+'반','시간표 · 첫 주 일정 · 인쇄','',()=>openOt(c.toLowerCase())]),
 '시험채점':()=>[
  ['pen','DT 답안입력','CHESS · 반별 즉시 채점','',ex('DT','answer')],
  ['pen','AT 답안입력','ACE · 독해 · 문법','',ex('AT','answer')],
  ['pen','내신모의고사','초등6 · 중등1 답안입력','',ex('내신모의고사','answer')],
  ['redo','재시험관리','미통과 학생 · 재시험 점수','',ex('retest')],
  ['key','DT 정답등록','레벨별 정답키','',ex('DT','key')],
  ['key','AT 정답등록','시험지별 정답키','',ex('AT','key')]
 ],
 '교재비 입금현황':()=>[
  ['book','대여·반납','바코드로 빌려주고 돌려받기','',bk('loan')],
  ['cart','판매 입출고','입고 · 출고 · 견적서 PDF','',bk('sales')],
  ['list','반별 일괄출고','반 학생에게 한 번에 출고','',bk('bulk')],
  ['cash','납입 내역','입금처리 · 미납 확인','',bk('unpaid')],
  ['box','재고 현황','교재별 남은 수량','',bk('stock')],
  ['bank','계좌 내역','통장 업로드 · 입금 짝 맞추기','',bk('finance')]
 ]
};
function titleOf(card){
  const h=card.querySelector('.hc-t h3, .bkpay-tt h3'); if(!h) return '';
  return String(h.childNodes[0]&&h.childNodes[0].textContent||'').trim();
}
function featsOf(card){ const fn=HM_FEATS[titleOf(card)]; if(!fn) return null; try{ const f=fn(card); return f&&f.length>=3?f:null; }catch(e){ return null; } }

const css=`
.hm-dim{position:fixed;inset:0;background:rgba(247,245,251,.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);opacity:0;z-index:400}
.hm{position:fixed;z-index:401;background:#fff;border:1px solid #cbbcf5;border-radius:20px;box-shadow:0 30px 70px rgba(110,90,190,.22);overflow:hidden}
.hm-h{position:absolute;left:24px;top:22px;right:24px;display:flex;align-items:center;gap:13px}
.hm-h h3{font-size:18px;font-weight:800;letter-spacing:-.3px;color:#3a3742}
.hm-h p{font-size:11.5px;color:#7b7488;margin-top:2px}
.hm-h .hm-all{margin-left:auto;font-size:12px;font-weight:800;color:#9f88e8;cursor:pointer;background:none;border:0;font-family:inherit;padding:4px 0}
.hm-h .hm-all:hover{color:#8b6ee8}
.hm-ic{width:50px;height:50px;border-radius:15px;background:#f0ebfe;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.hm-g{position:absolute;left:24px;right:24px;top:92px;display:grid;gap:12px;perspective:900px}
.hm-t{position:relative;display:flex;gap:12px;align-items:center;padding:14px;border:1px solid #eee9f6;border-radius:14px;background:#fcfbfe;cursor:pointer;text-align:left;font-family:inherit;transition:border-color .2s,background .2s,transform .25s}
.hm-t:hover,.hm-t:focus-visible{border-color:#cbbcf5;background:#f6f2ff;transform:translateY(-2px);outline:none}
.hm-t i{width:38px;height:38px;flex-shrink:0;border-radius:11px;background:#f0ebfe;display:flex;align-items:center;justify-content:center}
.hm-t i svg{width:20px;height:20px;stroke:#8b6ee8;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.hm-t b{display:block;font-size:14px;font-weight:800;color:#3a3742}
.hm-t span{display:block;font-size:11.5px;color:#7b7488;margin-top:2px;word-break:keep-all}
.hm-t em{position:absolute;right:12px;top:10px;font-style:normal;font-size:12px;font-weight:800;color:#9f88e8;font-variant-numeric:tabular-nums}
.hm-scan{position:absolute;left:0;right:0;height:70px;top:-70px;background:linear-gradient(180deg,transparent,rgba(159,136,232,.16) 85%,rgba(139,110,232,.5) 100%);pointer-events:none}
.hm-c{position:absolute;width:18px;height:18px;border-color:#8b6ee8;border-style:solid;border-width:0;pointer-events:none}
.hm-c.a{left:8px;top:8px;border-left-width:2px;border-top-width:2px;border-top-left-radius:8px}
.hm-c.b{right:8px;top:8px;border-right-width:2px;border-top-width:2px;border-top-right-radius:8px}
.hm-c.c{left:8px;bottom:8px;border-left-width:2px;border-bottom-width:2px;border-bottom-left-radius:8px}
.hm-c.d{right:8px;bottom:8px;border-right-width:2px;border-bottom-width:2px;border-bottom-right-radius:8px}
.hm-foot{position:absolute;left:24px;right:24px;bottom:16px;font-size:11.5px;color:#a9a2b6;font-weight:700}
`;
const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);

const SP='cubic-bezier(.34,1.4,.64,1)', OUT='cubic-bezier(.22,1,.36,1)';
let open=null, timer=null;
function canMorph(){
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if(innerWidth<900) return false;
  return typeof Element!=='undefined' && !!Element.prototype.animate;
}
function build(card){
  const feats=featsOf(card); if(!feats) return;
  const r=card.getBoundingClientRect(), wrap=card.parentElement.getBoundingClientRect();
  const cols=feats.length<=4?2:3, rows=Math.ceil(feats.length/cols);
  const W=Math.max(r.width,wrap.width), H=Math.max(r.height,92+rows*84+44);
  const L=wrap.left; let T=r.top; if(T+H>innerHeight-16) T=Math.max(16,innerHeight-16-H);
  const dim=document.createElement('div'); dim.className='hm-dim'; document.body.appendChild(dim);
  const box=document.createElement('div'); box.className='hm'; box.setAttribute('role','dialog'); box.setAttribute('aria-label',titleOf(card)+' 기능');
  box.style.cssText='left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px';
  const icEl=card.querySelector('.hc-ic, .bkpay-ic');
  const icHtml=icEl?icEl.outerHTML:'<div class="hm-ic"></div>';
  const esc2=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  box.innerHTML='<div class="hm-c a"></div><div class="hm-c b"></div><div class="hm-c c"></div><div class="hm-c d"></div><div class="hm-scan"></div>'
   +'<div class="hm-h">'+icHtml+'<div><h3>'+esc2(titleOf(card))+'</h3><p>이 안에서 할 수 있는 일 '+feats.length+'가지</p></div><button class="hm-all" type="button">전체 열기 ›</button></div>'
   +'<div class="hm-g" style="grid-template-columns:repeat('+cols+',1fr)">'+feats.map((f,i)=>'<button class="hm-t" type="button" data-i="'+i+'"><i><svg viewBox="0 0 24 24">'+(ICON[f[0]]||'')+'</svg></i><div><b>'+esc2(f[1])+'</b><span>'+esc2(f[2])+'</span></div>'+(f[3]?'<em>'+esc2(f[3])+'</em>':'')+'</button>').join('')+'</div>'
   +'<div class="hm-foot">원하는 칸을 누르면 그 화면으로 바로 들어가요</div>';
  document.body.appendChild(box);
  card.style.visibility='hidden';
  dim.animate([{opacity:0},{opacity:1}],{duration:160,fill:'forwards'});
  box.querySelectorAll('.hm-c').forEach(c=>c.animate([{transform:'scale(2.2)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:180,easing:OUT,fill:'both'}));
  box.animate([{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'},{left:L+'px',top:T+'px',width:W+'px',height:H+'px'}],{duration:260,delay:0,easing:SP,fill:'forwards'});
  box.querySelector('.hm-scan').animate([{top:'-70px'},{top:(H+10)+'px'}],{duration:340,delay:60,easing:'cubic-bezier(.5,0,.3,1)',fill:'both'});
  const icR=icEl?icEl.getBoundingClientRect():r, cw=(W-48-(cols-1)*12)/cols;
  box.querySelectorAll('.hm-t').forEach((t,i)=>{
    const col=i%cols,row=Math.floor(i/cols);
    const tx=(icR.left-(L+24))-col*(cw+12)-20, ty=(icR.top-(T+92))-row*84;
    t.animate([
      {transform:'translate('+tx+'px,'+ty+'px) scale(.25) rotateY(-90deg)',opacity:0},
      {transform:'translate('+(tx*.15)+'px,'+(ty*.15)+'px) scale(1.04) rotateY(12deg)',opacity:1,offset:.7},
      {transform:'none',opacity:1}],{duration:300,delay:60+i*18,easing:OUT,fill:'both'});
  });
  /* 숫자 올라가기 — '+38'·'331명'·'3.6%' 같은 꼴만. 소수는 자릿수를 지킨다 */
  box.querySelectorAll('.hm-t em').forEach((e,i)=>{
    const m=e.textContent.match(/^([+−-]?)([\d,]+(?:\.\d+)?)(.*)$/); if(!m) return;
    const raw=m[2].replace(/,/g,''), n=parseFloat(raw), dp=(raw.split('.')[1]||'').length, t0=performance.now()+90+i*18;
    (function tick(now){ const k=Math.min(1,Math.max(0,(now-t0)/350)), v=n*(1-Math.pow(1-k,3));
      e.textContent=m[1]+(dp?v.toFixed(dp):Math.round(v).toLocaleString())+m[3]; if(k<1&&box.isConnected) requestAnimationFrame(tick); })(performance.now());
  });
  box.querySelectorAll('.hm-t').forEach(t=>t.addEventListener('click',()=>{ const f=feats[+t.dataset.i]; close(true); try{ f[4](); }catch(err){ console.warn('hub-morph',err); card.click(); } }));
  box.querySelector('.hm-all').addEventListener('click',()=>{ close(true); card.click(); });
  box.addEventListener('pointerleave',()=>close());
  dim.addEventListener('pointerdown',()=>close());
  open={card,box,dim,r};
}
function close(now){
  if(!open) return; const o=open; open=null; hot=o.card; armed=false;
  const done=()=>{ o.box.remove(); o.dim.remove(); o.card.style.visibility=''; };
  if(now){ done(); return; }
  const b=o.box.getBoundingClientRect(), r=o.card.isConnected?o.card.getBoundingClientRect():o.r;
  o.box.querySelectorAll('.hm-t').forEach((t,i)=>t.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.6) rotateY(60deg)'}],{duration:150,delay:i*8,easing:OUT,fill:'forwards'}));
  o.dim.animate([{opacity:1},{opacity:0}],{duration:160,fill:'forwards'});
  const a=o.box.animate([{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'},{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',opacity:.4}],{duration:200,delay:20,easing:OUT,fill:"forwards"});
  a.onfinish=done; setTimeout(done,500);   // 탭이 숨겨져 애니메이션이 안 끝나도 카드가 사라진 채 남지 않게
}
/* 카드 어디든(2026-12-21 대장: 글씨가 아니라 네모칸에 올리면 바로) — 예전엔 머리 줄(아이콘·제목)만 봤다 */
function headOf(t){ return t&&t.closest&&t.closest('.hub-card, .bkpay-card'); }
/* 마우스 위치로 판단한다(2026-12-21 대장: 레벨테스트 카드가 안 열림 · 한 번 열고 닫으면 다시 안 열림 · 반응이 느림).
   예전엔 pointerover 로 '머리 줄에 들어온 순간'만 봤는데, 카드가 :hover 로 2px 떠오르거나 닫히는 상자가 사라지는 동안
   그 순간을 놓치면 마우스를 빼고 다시 넣기 전까지 안 열렸다. 지금은 마우스가 움직일 때마다 '머리 줄 위에 있나'를 다시 보고,
   한 번 닫힌 카드는 마우스가 머리 줄 밖으로 한 번 나갔다 오면 다시 열린다(닫자마자 같은 자리에서 또 열리는 것 방지). */
let hot=null, armed=true, lastTouch=0;
/* 반응 속도(2026-12-21 대장: 너무 느림, 두 번째): 머무는 시간 0.26→0.14→0.05초, 상자 펼침 0.42→0.26초, 칸 0.48→0.3초 */
addEventListener('touchstart',()=>{ lastTouch=Date.now(); },{passive:true,capture:true});
document.addEventListener('mousemove',e=>{
  if(open||Date.now()-lastTouch<800) return;
  const h=headOf(e.target);
  const card=h&&!e.target.closest('button')?h.closest('.hub-card, .bkpay-card'):null;
  if(card!==hot){ hot=card; armed=true; clearTimeout(timer); timer=null; }
  if(!card||!armed||timer) return;
  if(!canMorph()||!featsOf(card)) return;
  timer=setTimeout(()=>{ timer=null; if(!open && hot===card && card.isConnected){ armed=false; build(card); } },50);
},true);
document.addEventListener('mouseleave',()=>{ hot=null; clearTimeout(timer); timer=null; });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
addEventListener('scroll',()=>close(true),true);
addEventListener('resize',()=>close(true));
/* 화면이 다시 그려져 카드가 사라졌으면 펼친 것도 치운다 */
setInterval(()=>{ if(open && !open.card.isConnected) close(true); },500);
})();
