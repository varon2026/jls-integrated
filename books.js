/* ==========================================================================
   books.js — 총무 › 교재 재고관리 모듈
   ① 총무 첫 화면 = 교재비 입금현황 카드 (admin=6분원 컴팩트 리스트 / 분원=자기분원 요약)
   ② "교재 시스템 열기" → 교재 앱(로컬 사본) 전체화면 임베드 + 분원별 자동로그인
   교재 데이터는 메인 DB(jls-counseling)의 bk_ 테이블로 통합됨(2026-08 이전 완료).
   ========================================================================== */

const BOOKS_APP_URL = 'books-app/index.html';
const VENDOR_APP_URL = 'vendor-app/index.html';
let chongmuView = 'hub';   // 'hub' | 'books' | 'expense' | 'vendor'
function chongmuGo(v){ chongmuView = v; if(state.view==='chongmu') render(); window.scrollTo(0,0); }

/* ===== 6개 분원 (교재코드 ↔ 이름) ===== */
const BOOKS_BRANCHES = [
  {code:'seosuwonjls',  name:'서수원'},
  {code:'suwonjls2009', name:'장안'},
  {code:'suwon_jls',    name:'수원'},
  {code:'unjeongjls',   name:'운정1'},
  {code:'unjeongjls2',  name:'운정2'},
  {code:'namdongtanjls',name:'남동탄'},
  {code:'asantangjeongjls',name:'탕정분원'}
];
const BOOKS_NAME = (code)=>{ const b=BOOKS_BRANCHES.find(x=>x.code===code); return b?b.name:code; };

/* 통합 분원 → 교재 앱 분원코드 (이름 기준, 공백·"분원" 제거 후 매칭) */
/* 통합 분원 id → 교재 앱 분원코드 (이름 기준). 교재 앱 코드는 분원 이름과 따로 정해져 있다. */
function booksCodeByBranchId(brId){
  const nm = String((typeof bName==='function'?bName(brId):'')||'').replace(/\s/g,'').replace(/분원$/,'');
  const map = {'서수원':'seosuwonjls','장안':'suwonjls2009','수원':'suwon_jls','운정1':'unjeongjls','운정2':'unjeongjls2','남동탄':'namdongtanjls','바론':'baronbooks','아산탕정':'asantangjeongjls','탕정':'asantangjeongjls'};
  return map[nm] || '';
}
function booksBranchCode(){
  if(session.role==='admin') return 'varon';            // 관리자 = 전체
  return booksCodeByBranchId(session.branchId);
}
/* 이 계정이 입금현황에서 볼 분원 코드들 (admin=6개 / 분원=자기 1개) */
function booksScopeCodes(){
  if(session.role==='admin') return BOOKS_BRANCHES.map(b=>b.code);
  const c = booksBranchCode();
  return (c && c!=='varon' && c!=='baronbooks') ? [c] : [];
}

/* ===== 교재 Supabase 직접 조회 (입금현황 집계용) ===== */
const BOOKS_SB_URL='https://hplndiuoohantbalixwu.supabase.co/rest/v1';
const BOOKS_SB_KEY='sb_publishable_xO8KB46SzMx8KeuEE-OVSw_su22mv9X';
const BOOKS_SB_HEADERS={'apikey':BOOKS_SB_KEY,'Authorization':'Bearer '+BOOKS_SB_KEY};
async function booksSb(table, params){
  const t = (table.indexOf('bk_')===0) ? table : ('bk_'+table);   // 메인 통합: 교재 테이블은 bk_ 접두어
  const all=[]; let from=0; const size=1000;                        // 페이지 단위로 전량 읽기(데이터 많아도 누락 방지)
  while(true){
    const r=await fetch(BOOKS_SB_URL+'/'+t+'?'+params, {headers:Object.assign({},BOOKS_SB_HEADERS,{'Range-Unit':'items','Range':from+'-'+(from+size-1)})});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const rows=await r.json();
    if(Array.isArray(rows)) all.push(...rows); else return rows;
    if(!Array.isArray(rows) || rows.length<size) break;
    from+=size;
  }
  return all;
}

/* 학기 문자열("26년가을" 등)을 정렬 가능한 순번으로 바꾼다. 형식이 다르거나
   비어있으면(예전에 학기 태그 없이 저장된 옛날 자료) 가장 오래된 것으로 쳐서
   "이번 학기"로 잘못 뽑히지 않게 한다. */
function bkSemRank(s){
  /* 겨울학기 이름은 '26-27년겨울' 꼴이다(2026-12-10 변경). 예전 정규식은 '26년겨울'만 알아서
     겨울학기가 '형식 다름 = 가장 오래된 것'으로 밀려, 겨울 출고가 있는 분원도 계속 가을학기로 떴다
     (입금현황 카드에서 탕정만 겨울, 나머지는 가을에 멈춰 보임). 앞의 연도(26)만 순번에 쓴다. */
  const m = String(s||'').match(/^(\d+)(?:-\d+)?년(봄|여름|가을|겨울)$/);
  if(!m) return -1;
  const order = {'봄':0,'여름':1,'가을':2,'겨울':3};
  return Number(m[1])*10 + order[m[2]];
}

/* ===== 집계 (순수함수 · 테스트 대상) =====
   분원마다 지금 진행 중인 학기가 다르므로(장안은 아직 여름학기 자료뿐인데 서수원은
   이미 가을학기가 시작됨), "이번 학기"는 분원별로 그 분원 자료에서 가장 최근 학기를
   찾아서 정한다. 청구·입금·미수금은 그 학기 것만 집계해서, 이미 끝난 학기 미납이
   이번 학기 것과 섞여 보이지 않게 한다.
   그 직전 학기(딱 한 학기 전)에 남은 미납은 pastUnpaid에 참고용으로 대략만 따로 담아둔다.
   학생별: 청구 c = Σ sales.total, 입금 p = Σ payments.paid_amount
   분원 집계: charged += c, paid += min(c,p), unpaid += max(0,c-p)  → 항상 charged = paid + unpaid */
function aggBooksPayments(sales, payments, branchCodes, stockIn){
  const sidOf=(id,name)=> (id&&id!=='null'&&id!=='')?('#'+id):('@'+(name||'__no__'));
  const keyOf=(b,id,name)=> b+'||'+sidOf(id,name);

  // 분원별로 등장한 학기 중 가장 최근 것 = 이번 학기, 그 다음이 직전 학기
  const semsByBranch={};
  branchCodes.forEach(b=>{ semsByBranch[b]=new Set(); });
  sales.forEach(r=>{ if(branchCodes.indexOf(r.branch)>=0 && r.semester) semsByBranch[r.branch].add(r.semester); });
  payments.forEach(p=>{ if(branchCodes.indexOf(p.branch)>=0 && p.semester) semsByBranch[p.branch].add(p.semester); });
  /* 입고(교재를 들여온 기록)에 붙은 학기도 '이번 학기' 후보다(2026-12-15 운영자 요청). 겨울 교재를 입고했으면
     학생에게 아직 못 나눠줬어도(출고 전) 뱃지는 겨울로 바뀐다. 예전엔 출고만 봐서 장안이 입고까지 하고도 가을에 머물렀다.
     청구·입금은 그대로 '출고·입금' 기준이라 겨울 숫자는 0 이고, 가을에 남은 미납은 '지난 학기 미납'으로 내려간다. */
  (stockIn||[]).forEach(r=>{ if(branchCodes.indexOf(r.branch)>=0 && r.semester) semsByBranch[r.branch].add(r.semester); });
  const curSemOf={}, prevSemOf={};
  branchCodes.forEach(b=>{
    const sorted = Array.from(semsByBranch[b]).sort((x,y)=>bkSemRank(y)-bkSemRank(x));
    curSemOf[b]=sorted[0]||'';
    prevSemOf[b]=sorted[1]||'';
  });

  const charged={}, paid={};
  sales.forEach(r=>{
    const b=r.branch; if(branchCodes.indexOf(b)<0 || r.semester!==curSemOf[b]) return;
    const k=keyOf(b,r.student_id,r.student_name);
    charged[k]=(charged[k]||0)+Number(r.total||0);
  });
  payments.forEach(p=>{
    const b=p.branch; if(branchCodes.indexOf(b)<0 || p.semester!==curSemOf[b]) return;
    const k=keyOf(b,p.student_id,p.student_name);
    paid[k]=(paid[k]||0)+Number(p.paid_amount||0);
  });

  // 직전 학기(딱 한 학기 전)만 따로 — 그보다 더 옛날 것은 안 봄(참고용 "대략" 수치라 단순하게)
  const pastCharged={}, pastPaid={};
  sales.forEach(r=>{
    const b=r.branch; if(branchCodes.indexOf(b)<0 || !prevSemOf[b] || r.semester!==prevSemOf[b]) return;
    const k=keyOf(b,r.student_id,r.student_name);
    pastCharged[k]=(pastCharged[k]||0)+Number(r.total||0);
  });
  payments.forEach(p=>{
    const b=p.branch; if(branchCodes.indexOf(b)<0 || !prevSemOf[b] || p.semester!==prevSemOf[b]) return;
    const k=keyOf(b,p.student_id,p.student_name);
    pastPaid[k]=(pastPaid[k]||0)+Number(p.paid_amount||0);
  });

  const per={};
  branchCodes.forEach(b=>{ per[b]={code:b, name:BOOKS_NAME(b), sem:curSemOf[b], charged:0, paid:0, unpaid:0, students:0, unpaidStudents:0, pastSem:prevSemOf[b], pastUnpaid:0}; });
  Object.keys(charged).forEach(k=>{
    const b=k.split('||')[0]; if(!per[b]) return;
    const c=charged[k], p=paid[k]||0;
    per[b].charged += c;
    per[b].paid    += Math.min(c,p);
    const bal=Math.max(0,c-p);
    per[b].unpaid  += bal;
    per[b].students++;
    if(bal>0) per[b].unpaidStudents++;
  });
  branchCodes.forEach(b=>{ per[b].rate = per[b].charged>0 ? Math.round(per[b].paid/per[b].charged*100) : null; });

  const pastKeys = new Set([...Object.keys(pastCharged), ...Object.keys(pastPaid)]);
  pastKeys.forEach(k=>{
    const b=k.split('||')[0]; if(!per[b]) return;
    per[b].pastUnpaid += Math.max(0, (pastCharged[k]||0)-(pastPaid[k]||0));
  });

  return branchCodes.map(b=>per[b]);
}

/* ===== 입금현황 로드(비동기) + 캐시 (스코프 바뀌면 자동 재조회) ===== */
let booksPay = { status:'idle', rows:null, error:null, scopeKey:null };   // idle|loading|ok|error
function loadBooksPay(force){
  const codes = booksScopeCodes();
  const key = codes.join(',');
  if(!codes.length){ booksPay={status:'error', rows:null, error:'분원코드 매핑 없음', scopeKey:key}; return Promise.resolve(); }
  // 같은 스코프면 재요청 안 함(로딩/완료/에러 모두) — 에러 시 무한 재조회 방지. 새로고침(force)만 재시도
  if(!force && booksPay.scopeKey===key && booksPay.status!=='idle') return Promise.resolve();
  booksPay={status:'loading', rows:null, error:null, scopeKey:key};
  const inList = '('+codes.join(',')+')';
  const salesP = booksSb('sales_history','select=branch,semester,sale_date,student_id,student_name,total&type=eq.'+encodeURIComponent('출고')+'&branch=in.'+inList);
  const pmtsP  = booksSb('payments','select=branch,semester,student_id,student_name,paid_amount&branch=in.'+inList);
  const inP    = booksSb('sales_history','select=branch,semester&type=eq.'+encodeURIComponent('입고')+'&semester=not.is.null&branch=in.'+inList).catch(()=>[]);   // 입고 학기(실패해도 카드는 뜬다)
  return Promise.all([salesP, pmtsP, inP]).then(([sales, pmts, stockIn])=>{
    booksPay={ status:'ok', rows:aggBooksPayments(sales||[], pmts||[], codes, Array.isArray(stockIn)?stockIn:[]), error:null, scopeKey:key };
  }).catch(e=>{
    booksPay={ status:'error', rows:null, error:(e&&e.message)||'조회 실패', scopeKey:key };
  }).then(()=>{ if(state.view==='chongmu' && chongmuView==='hub') render(); });
}
function refreshBooksPay(){ loadBooksPay(true); render(); }

/* ===== 화면 조각 ===== */
const won = n => (typeof fmt==='function'?fmt(Math.round(n||0)):Math.round(n||0).toLocaleString())+'원';
/* 파스텔 쿨톤 스케일 (높음=소프트블루 → 보라 → 오키드 → 로즈), 초록·쨍한 색 제거 */
function payColor(r){ if(r==null) return '#cfc8dd'; if(r>=80) return '#8fb4e6'; if(r>=55) return '#a892e2'; if(r>=30) return '#c59fd4'; return '#e0a7b9'; }

/* ===== 운영비 요약 (자체 Supabase ktizqd 직접 조회) ===== */
const EXP_SB_URL='https://hplndiuoohantbalixwu.supabase.co/rest/v1';
const EXP_SB_KEY='sb_publishable_xO8KB46SzMx8KeuEE-OVSw_su22mv9X';
const EXP_SB_HEADERS={'apikey':EXP_SB_KEY,'Authorization':'Bearer '+EXP_SB_KEY};
function expSb(table, params){
  return fetch(EXP_SB_URL+'/'+table+'?'+params, {headers:Object.assign({},EXP_SB_HEADERS,{'Range-Unit':'items','Range':'0-99999'})})
    .then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); });
}
function expCurYM(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
/* 운영비 앱은 entries.branch 에 "분원 표시명"(코드 아님)을 저장한다 */
const EXP_BRANCHES=[
  {key:'남동탄 분원', name:'남동탄'},
  {key:'수원 분원',   name:'수원'},
  {key:'장안 분원',   name:'장안'},
  {key:'서수원 분원', name:'서수원'},
  {key:'운정 1분원',  name:'운정1'},
  {key:'운정 2분원',  name:'운정2'}
];
const EXP_NAME=(key)=>{ const b=EXP_BRANCHES.find(x=>x.key===key); return b?b.name:key; };
/* 통합 분원 → 운영비 분원 표시명 */
function expBranchKey(){
  const nm=String((typeof bName==='function'?bName(session.branchId):'')||'').replace(/\s/g,'').replace(/분원$/,'');
  const map={'남동탄':'남동탄 분원','수원':'수원 분원','장안':'장안 분원','서수원':'서수원 분원','운정1':'운정 1분원','운정2':'운정 2분원'};
  return map[nm]||'';
}
function expScopeKeys(){
  if(session.role==='admin') return EXP_BRANCHES.map(b=>b.key);
  const k=expBranchKey(); return k?[k]:[];
}
/* 집계(순수함수): 분원별 현재시재(누적 입금-지출) + 이번달 지출·입금. branch=표시명 */
function aggExpEntries(entries, keys, ym){
  const per={}; keys.forEach(k=>{ per[k]={code:k, name:EXP_NAME(k), balance:0, monthExp:0, monthInc:0, ym:ym}; });
  entries.forEach(e=>{
    const b=e.branch; if(!per[b]) return;
    const amt=Number(e.amt)||0;
    if(e.kind==='입금') per[b].balance+=amt; else if(e.kind==='지출') per[b].balance-=amt;
    if(String(e.date||'').slice(0,7)===ym){
      if(e.kind==='지출') per[b].monthExp+=amt;
      else if(e.kind==='입금') per[b].monthInc+=amt;
    }
  });
  return keys.map(k=>per[k]);
}
let expSummary={status:'idle', rows:null, error:null, scopeKey:null};
function loadExpSummary(force){
  const keys=expScopeKeys(); const scopeKey=keys.join('|');
  if(!keys.length){ expSummary={status:'error', rows:null, error:'분원 매핑 없음', scopeKey}; return Promise.resolve(); }
  if(!force && expSummary.scopeKey===scopeKey && expSummary.status!=='idle') return Promise.resolve();  // 에러 시 무한 재조회 방지
  expSummary={status:'loading', rows:null, error:null, scopeKey};
  // admin=전체 조회 후 집계 / 분원=자기 표시명만 (표시명에 공백 있어 eq로 인코딩 조회)
  const params = (session.role==='admin')
    ? 'select=branch,date,kind,amt'
    : 'select=branch,date,kind,amt&branch=eq.'+encodeURIComponent(keys[0]);
  return expSb('exp_entries',params)
    .then(rows=>{ expSummary={status:'ok', rows:aggExpEntries(rows||[], keys, expCurYM()), error:null, scopeKey}; })
    .catch(e=>{ expSummary={status:'error', rows:null, error:(e&&e.message)||'조회 실패', scopeKey}; })
    .then(()=>{ if(state.view==='chongmu' && chongmuView==='hub') render(); });
}
function refreshExpSummary(){ loadExpSummary(true); render(); }

function renderExpCard(){
  loadExpSummary(false);   // 스코프(계정) 바뀌면 자동 재조회
  let h=`<div class="bkpay-card clickable" onclick="chongmuGo('expense')" title="클릭하면 운영비 관리 시스템이 열려요">
    <div class="bkpay-hd">
      <div class="bkpay-ic exp">${icon('unyoung',22)}</div>
      <div class="bkpay-tt"><h3>운영비 현황 <span class="bkpay-open">운영비 시스템 열기 ›</span></h3><p>현재 잔여 시재 · 이번 달 지출 한눈에 · 카드를 누르면 운영비 시스템으로</p></div>
      <button class="bkpay-refresh" onclick="event.stopPropagation();refreshExpSummary()">↻ 새로고침</button>
    </div>`;
  if(expSummary.status==='loading'){
    h+=`<div class="bkpay-loading"><span class="spin-sm"></span> 불러오는 중…</div>`;
  } else if(expSummary.status==='error'){
    h+=`<div class="bkpay-err">운영비 현황을 불러오지 못했어요 <span class="e">(${esc(expSummary.error||'')})</span><button onclick="event.stopPropagation();refreshExpSummary()">다시 시도</button></div>`;
  } else if(expSummary.status==='ok'){
    h+=renderExpBody(expSummary.rows, session.role==='admin');
  } else {
    h+=`<div class="bkpay-loading"><span class="spin-sm"></span> 준비 중…</div>`;
  }
  h+=`</div>`;
  return h;
}
function renderExpBody(rows, isAdmin){
  const tot=rows.reduce((a,r)=>({monthExp:a.monthExp+r.monthExp, monthInc:a.monthInc+r.monthInc, balance:a.balance+r.balance}), {monthExp:0,monthInc:0,balance:0});
  const ymLabel=(rows[0]&&rows[0].ym)?rows[0].ym.replace('-','.'):'';
  let h='';
  h+=`<div class="bkpay-legend"><span class="lg"><i style="background:#8fb4e6"></i>현재 시재</span><span class="lg"><i style="background:#e3a08f"></i>이번 달 지출</span><span class="bkpay-mo">${esc(ymLabel)} · 분원별 · 같은 척도</span></div>`;
  // 시재(위)·지출(아래) 두 막대를 "최대 시재" 같은 척도로 → 지출이 작으면 주황도 짧게
  const maxBal=Math.max(1, ...rows.map(r=>Math.max(Math.abs(r.balance), r.monthExp)));
  const sorted=rows.slice().sort((a,b)=> b.balance-a.balance);
  h+=`<div class="bkpay-list">`;
  sorted.forEach(r=>{
    const has=(r.monthExp>0 || r.balance!==0);
    const wBal=r.balance!==0?Math.max(3, Math.round(Math.abs(r.balance)/maxBal*100)):0;
    const wExp=r.monthExp>0?Math.max(3, Math.round(r.monthExp/maxBal*100)):0;
    const balColor=r.balance<0?'#cf7d97':'#8fb4e6';
    h+=`<div class="bp-row${has?'':' empty'}">
      <div class="bp-nm">${esc(r.name)}${ymLabel?`<span class="bp-sem">${esc(ymLabel)}</span>`:''}</div>
      <div class="bp-track">
        <div style="position:absolute;left:0;top:3px;height:7px;border-radius:5px;background:${balColor};width:${wBal}%;transition:width .5s ease"></div>
        <div style="position:absolute;left:0;bottom:3px;height:7px;border-radius:5px;background:#e3a08f;width:${wExp}%;transition:width .5s ease"></div>
      </div>
      <div class="bp-right">
        <span class="bp-bal${r.balance<0?' neg':''}">시재 ${won(r.balance)}</span>
        <span class="bp-sub">이번 달 지출 ${won(r.monthExp)}</span>
      </div>
    </div>`;
  });
  h+=`</div>`;
  h+=`<div class="bkpay-foot">
    <span class="bf-l">이번 달 총 지출 <b class="exp">${won(tot.monthExp)}</b></span>
    <span class="bf-r">전체 현재 시재 <b class="${tot.balance<0?'neg':'bal'}">${won(tot.balance)}</b></span>
  </div>`;
  return h;
}

function renderChongmu(c){
  if(chongmuView==='books'){ renderBooks(c); return; }
  if(chongmuView==='expense'){ renderExpense(c); return; }
  if(chongmuView==='vendor'){ renderVendorApp(c); return; }

  const isAdmin = session.role==='admin';
  const canBooks   = (typeof hasMenu==='function') ? hasMenu('chongmu') : true;
  const canExpense = (typeof hasMenu==='function') ? hasMenu('unyoung') : true;
  let h = `<div class="page-h"><div><h2><span class="h-ic">${icon('chongmu',24)}</span><span class="em">총무</span></h2><p>교재 · 운영비 · 소모품 — 항목을 골라 들어가세요</p></div></div>`;

  h += `<div class="cm-wrap">`;

  // 교재비 입금현황 카드 (교재 권한) — 카드 자체가 교재 시스템 진입
  if(canBooks){
    loadBooksPay(false);   // 스코프(계정) 바뀌면 자동 재조회
    h += `<div class="bkpay-card clickable" onclick="chongmuGo('books')" title="클릭하면 교재 재고관리 시스템이 열려요">
      <div class="bkpay-hd">
        <div class="bkpay-ic">${icon('unyoung',22)}</div>
        <div class="bkpay-tt"><h3>교재비 입금현황 <span class="bkpay-open">교재 시스템 열기 ›</span></h3><p>청구 · 입금 · 미입금 한눈에 · 카드를 누르면 교재 시스템으로</p></div>
        <button class="bkpay-refresh" onclick="event.stopPropagation();refreshBooksPay()">↻ 새로고침</button>
      </div>`;
    if(booksPay.status==='loading'){
      h += `<div class="bkpay-loading"><span class="spin-sm"></span> 불러오는 중…</div>`;
    } else if(booksPay.status==='error'){
      h += `<div class="bkpay-err">입금현황을 불러오지 못했어요 <span class="e">(${esc(booksPay.error||'')})</span><button onclick="event.stopPropagation();refreshBooksPay()">다시 시도</button></div>`;
    } else if(booksPay.status==='ok'){
      h += renderBkPayBody(booksPay.rows, isAdmin);
    } else {
      h += `<div class="bkpay-loading"><span class="spin-sm"></span> 준비 중…</div>`;
    }
    h += `</div>`;   // .bkpay-card
  }

  // 운영비 현황 카드 (교재비 입금현황과 같은 요약 형태, 카드 클릭 = 운영비 시스템)
  if(canExpense){
    h += renderExpCard();
  }

  // 거래업체 관리 카드 — 본사(admin)만. 그래프 없이 요약 숫자만 (이세진 대리 요청, 2026-09)
  if(isAdmin){
    loadVendorSummary(false);
    h += `<div class="bkpay-card clickable" onclick="chongmuGo('vendor')" title="클릭하면 거래업체 관리 화면이 열려요">
      <div class="bkpay-hd">
        <div class="bkpay-ic" style="background:linear-gradient(135deg,#8b6ee8,#a892e2)">${icon('unyoung',22)}</div>
        <div class="bkpay-tt" style="flex:1"><h3>거래업체 관리 <span class="bkpay-open">목록 보기 ›</span></h3><p>수리·설비 업체 연락처와 서류 보관 · 본사 전용</p></div>
      </div>`;
    if(vendorSummary.status==='loading'){
      h += `<div class="bkpay-loading"><span class="spin-sm"></span> 불러오는 중…</div>`;
    } else if(vendorSummary.status==='error'){
      h += `<div class="bkpay-err">불러오지 못했어요 <span class="e">(${esc(vendorSummary.error||'')})</span><button onclick="event.stopPropagation();refreshVendorSummary()">다시 시도</button></div>`;
    } else if(vendorSummary.status==='ok'){
      h += `<div class="vd-mini">
        <span>등록된 거래처 <b>${vendorSummary.count}곳</b></span>
        <span>서류 미비 <b class="${vendorSummary.missing?'warn':''}">${vendorSummary.missing}곳</b></span>
      </div>`;
    } else {
      h += `<div class="bkpay-loading"><span class="spin-sm"></span> 준비 중…</div>`;
    }
    h += `</div>`;
  }

  // 준비중 항목 (교재 권한)
  h += `<div class="cm-grid">`;
  if(canBooks){
    ['청소업체','A/S 관리'].forEach(t=>{
      h += `<div class="cm-card off"><div class="cm-ic">${icon('chongmu',24)}</div><div class="cm-tt">${esc(t)}</div><div class="cm-sub">준비 중</div></div>`;
    });
  }
  h += `</div>`;
  h += `</div>`;   // .cm-wrap
  c.innerHTML = h;
}

function renderBkPayBody(rows, isAdmin){
  const tot = rows.reduce((a,r)=>({charged:a.charged+r.charged, paid:a.paid+r.paid, unpaid:a.unpaid+r.unpaid, unpaidStudents:a.unpaidStudents+r.unpaidStudents}), {charged:0,paid:0,unpaid:0,unpaidStudents:0});
  const totRate = tot.charged>0 ? Math.round(tot.paid/tot.charged*100) : null;

  let h='';
  // 범례
  h += `<div class="bkpay-legend"><span class="lg"><i style="background:#a892e2"></i>입금</span><span class="lg"><i style="background:#e9e3f6"></i>미입금</span><span class="bkpay-mo">이번 학기 · 분원별</span></div>`;

  // 분원별 컴팩트 리스트 (미입금 큰 순)
  const sorted = rows.slice().sort((a,b)=> b.unpaid-a.unpaid);
  h += `<div class="bkpay-list">`;
  sorted.forEach(r=>{
    const has = r.charged>0;
    const rate = r.rate;
    h += `<div class="bp-row${has?'':' empty'}">
      <div class="bp-nm">${esc(r.name)}${r.sem?`<span class="bp-sem">${esc(r.sem)}</span>`:''}</div>
      <div class="bp-track"><div class="bp-fill" style="width:${has?(rate||0):0}%;background:${payColor(rate)}"></div><span class="bp-rate">${has?(rate==null?'–':rate+'%'):'출고 전'}</span></div>
      <div class="bp-right">
        ${has?`<span class="bp-unpaid${r.unpaid>0?' hot':''}">미입금 ${won(r.unpaid)}${r.unpaidStudents?` <b>(${r.unpaidStudents}명)</b>`:''}</span>
        <span class="bp-sub">청구 ${won(r.charged)} · 입금 ${won(r.paid)}</span>`
        :`<span class="bp-sub">이번 학기 출고 전 · 청구 없음</span>`}
        ${r.pastUnpaid>0?`<span class="bp-past">지난 학기(${esc(r.pastSem)}) 미납 약 ${won(r.pastUnpaid)}</span>`:''}
      </div>
    </div>`;
  });
  h += `</div>`;

  // 합계 푸터
  h += `<div class="bkpay-foot">
    <span class="bf-l">총 청구 <b>${won(tot.charged)}</b> · 입금 <b class="pos">${won(tot.paid)}</b></span>
    <span class="bf-r">미입금 <b class="neg">${won(tot.unpaid)}</b>${tot.unpaidStudents?` <span class="bf-cnt">${tot.unpaidStudents}명</span>`:''} · 입금률 <b style="color:${payColor(totRate)}">${totRate==null?'–':totRate+'%'}</b></span>
  </div>`;
  return h;
}

/* 엄윤경 계정의 분원 전환을 총무 전체화면(교재·운영비·거래업체) 위 막대에도 둔다(2026-12-23 대장).
   전체화면이 위쪽 학기·분원 막대를 덮어서 다른 분원으로 가려면 총무 홈 → 대시보드까지 나가야 했다.
   바꾸면 setOpBranch(app.js)가 지금 화면을 다시 그려 iframe 이 새 분원 코드로 다시 열린다. */
function opBrFsSelect(){
  if(typeof canSwitchBranch!=='function'||!canSwitchBranch()) return '';
  const home=opHomeBranchId();
  const list=(db.branches||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  return `<select class="bk-fs-br${session.branchId!==home?' away':''}" onchange="setOpBranch(this.value)" title="분원 바꾸기">${list.map(b=>`<option value="${b.id}"${b.id===session.branchId?' selected':''}>${esc(b.name)}${b.id===home?' (내 분원)':''}</option>`).join('')}</select>`;
}

/* ===== 교재 앱 전체화면 임베드 ===== */
function renderBooks(c){
  const code = booksBranchCode();
  if(!code){
    c.innerHTML = `<div class="lt-back" onclick="chongmuGo('hub')">‹ 총무 홈</div>
      <div class="empty-msg">이 분원은 교재 시스템 분원코드가 연결되지 않았어요.<br>관리자에게 문의해주세요.</div>`;
    return;
  }
  try{
    sessionStorage.setItem('jls_branch', code); // 같은 origin → 자동 로그인
    /* 엄윤경 계정은 서수원분원 소속으로 보이는 화면(분원 범위)은 그대로 두되, 교재
       등록·가격수정·매입업체수정만 열어준다(요청: "서수원만 보이는데 교재등록은
       되게"). 분원코드 자체를 admin으로 바꾸면 화면 범위까지 전체로 넓어져버려서
       분원코드는 그대로 두고, books-app이 따로 확인하는 플래그만 별도로 심는다
       (app.js의 canUnlockPast()·canSwitchBranch()와 같은 특례 판정 방식). */
    if(session.username==='엄윤경') sessionStorage.setItem('jls_books_reg_override','1');
    else sessionStorage.removeItem('jls_books_reg_override');
    /* 교재 매입 단가는 본사 + 엄윤경·한다슬만(2026-12-22) — books-app 의 bkCost() 가 본다 */
    if(session.role==='admin'||['엄윤경','한다슬'].includes(session.username)) sessionStorage.setItem('jls_books_cost','1');
    else sessionStorage.removeItem('jls_books_cost');
  }catch(e){}
  /* 허브 미리보기(hub-morph.js)에서 탭을 골라 들어오면 그 탭으로 연다 — 한 번 쓰고 비운다 */
  const _tab = window.BOOKS_START_TAB || ''; window.BOOKS_START_TAB = '';
  c.innerHTML = `<div class="bk-fs">
      <div class="bk-fs-bar">
        <button class="bk-fs-back" onclick="chongmuGo('hub')">‹ 총무 홈</button>${opBrFsSelect()}
        <span class="bk-fs-title">교재 재고관리 · ${esc(session.role==='admin'?'전체':(BOOKS_NAME(code)||'분원'))}</span>
        <a class="bk-fs-open" href="${BOOKS_APP_URL}" target="_blank" rel="noopener">새 탭으로 열기 ↗</a>
      </div>
      <iframe class="bk-fs-frame" id="booksFrame" src="${BOOKS_APP_URL}?embed=1${_tab?'&tab='+encodeURIComponent(_tab):''}" title="교재 재고관리" allow="clipboard-write"></iframe>
    </div>`;
  booksHookSso(code);
  booksAutoSyncRoster();
}
/* ===== 교재 명단 자동 등록 =====
   교재 시스템은 학생 명단(bk_students)을 따로 들고 있어서, 통합관리에 중도신규(11월 등)가 들어와도
   분원이 교재 쪽에 손으로 다시 넣기 전엔 교재비 입금현황·출고에 안 떴다(운정2 이예원·이아린 건).
   그래서 분원 계정이 교재 시스템을 열 때, 이번 학기 정규반 재원생 중 **교재 쪽에 아직 없는 학생만** 채워 넣는다.
   · 이미 교재 쪽에 있는 학생(퇴원 포함)은 절대 안 건드린다 — 총무가 손본 학기·반·상태·연락처를 덮어쓰면 안 되기 때문(ignore-duplicates).
   · 회원코드가 없는 학생(임시-…)은 교재 쪽 학생ID로 쓸 수 없어 건너뛴다(명단에 진짜 코드가 올라오면 다음에 들어간다).
   · 관리자(본사)는 분원이 여러 곳이라 하지 않는다 — 각 분원이 자기 교재 시스템을 열 때 채운다. */
function bkSemLabel(semId){
  const m=String(semId||'').match(/^sem_(\d+)_(spring|summer|fall|winter)$/); if(!m) return '';
  /* 겨울은 해를 걸친다 — 2026 겨울학기(12~2월)는 '26-27년겨울'. 교재관리 학기 이름을 이 꼴로 통일했다(2026-12-10). */
  if(m[2]==='winter'){ const y=Number(m[1]); return String(y).slice(2)+'-'+String(y+1).slice(2)+'년겨울'; }
  return String(m[1]).slice(2)+'년'+({spring:'봄',summer:'여름',fall:'가을'})[m[2]];
}
function bkDivision(grade, cls){
  const cn=String(cls||'').toUpperCase(), bm=cn.match(/\[([A-Z0-9]+)\]/), lv=bm?bm[1]:cn.trim();
  const CH=['DSA','DSB','DSC','DSD','LSA','LSB','LSC','LSD','MSA','MSB','IS'], AC=['HB','PA1','PA2','A1','A2','MA','HM','HA'];
  if(CH.some(x=>lv.startsWith(x))) return 'CHESS';
  if(lv==='B'||AC.some(x=>lv.startsWith(x))) return 'ACE';
  const g=String(grade||'');
  if(g.includes('중')||g.includes('초6')||g.includes('초등6')) return 'ACE';
  return 'CHESS';
}
let _bkSyncBusy=false;
async function booksAutoSyncRoster(){
  if(_bkSyncBusy || session.role==='admin') return;
  const code=booksBranchCode(); if(!code || code==='varon' || code==='baronbooks') return;
  _bkSyncBusy=true;
  try{
    const semId=currentSemester().id, label=bkSemLabel(semId); if(!label) return;
    const recs=(db.semesterRecords||[]).filter(r=>r.branchId===session.branchId && r.semesterId===semId
      && (r.kind||'regular')!=='exam' && r.status==='active');
    if(!recs.length) return;
    const bkRows=await booksSb('students','select=student_id,school,grade,created_at&branch=eq.'+encodeURIComponent(code));
    const have=new Set(bkRows.map(x=>x.student_id));
    /* 학교·학년은 통합관리 학생정보가 원본이다. 예전엔 한 번 넣은 뒤로 안 고쳐서, 통합관리에서 산내초→산내중으로 바로잡아도
       교재관리엔 산내초로 남았다(운정2 이예원). 단 총무가 손으로 쓴 표기(학교 이름 줄임말 등)를 전 학생 일괄로 덮어쓰면 안 되니
       **최근 30일 안에 교재 쪽에 들어온 학생**의 학교·학년만 맞춘다(자동 등록·중도신규가 여기 해당). 반·학기·상태는 안 건드린다. */
    const bkBy=new Map(bkRows.map(x=>[x.student_id,x])), recent=Date.now()-30*86400000;
    const fixes=[];
    recs.forEach(r=>{
      const st=(db.students||[]).find(x=>x.id===r.studentId); if(!st) return;
      const sid=String(st.code||'').trim(), b=bkBy.get(sid); if(!b) return;
      if(!b.created_at || new Date(b.created_at).getTime()<recent) return;
      const g=(typeof gradeTxt==='function'?gradeTxt(st.grade):st.grade)||'', sc=String(st.school||'').trim(), patch={};
      if(sc && sc!==(b.school||'')) patch.school=sc;
      if(g && g!==(b.grade||'')) patch.grade=g;
      if(Object.keys(patch).length) fixes.push({sid,patch});
    });
    if(fixes.length && fixes.length<=30){
      const hp=Object.assign({},BOOKS_SB_HEADERS,{'Content-Type':'application/json','Prefer':'return=minimal'});
      for(const f of fixes) await fetch(BOOKS_SB_URL+'/bk_students?student_id=eq.'+encodeURIComponent(f.sid)+'&branch=eq.'+encodeURIComponent(code),{method:'PATCH',headers:hp,body:JSON.stringify(Object.assign({updated_at:new Date().toISOString()},f.patch))});
      const fr=document.getElementById('booksFrame'); if(fr) fr.src=fr.src;
    }
    /* 전체명단 하나만 올리면 교재관리가 알아서 따라오게 한다(2026-12-10 운영자 요청).
       ① 학기 — 이번 학기 이름이 교재 쪽 학기 목록에 없으면 넣는다(예전엔 분원이 '등록설정'에서 손으로 쳐서 '26년겨울' 같은 제각각 이름이 생겼다).
       ② 선생님 — 명단의 담임 중 교재 쪽 선생님 표에 없는 사람을 넣는다(한글 이름으로 같은 사람인지 본다 — 'Rachel이정희'='Rachel 이정희').
       ③ 학생 — 교재 쪽에 없는 학생은 넣고, **지난 학기에 머물러 있는 학생은 이번 학기·반·담임으로 넘긴다**(학기초 일괄 업로드 때 총무가 하던 일).
          이번 학기로 이미 되어 있는 학생(총무가 손본 것)은 절대 안 건드린다. */
    const bkKey=n=>{ const k=String(n||'').replace(/[^가-힣]/g,''); return k||String(n||'').replace(/\s/g,'').toLowerCase(); };
    const hJson=Object.assign({},BOOKS_SB_HEADERS,{'Content-Type':'application/json'});
    let semAdded=false, teAdded=0;
    try{
      const sems=await booksSb('semesters','select=name&branch=eq.'+encodeURIComponent(code));
      if(!sems.some(x=>x.name===label)){
        const r=await fetch(BOOKS_SB_URL+'/bk_semesters',{method:'POST',headers:Object.assign({},hJson,{'Prefer':'return=minimal'}),body:JSON.stringify({name:label,branch:code})});
        semAdded=r.ok;
      }
    }catch(e){ if(window.console) console.warn('교재 학기 자동 등록 실패',e); }
    try{
      const tRows=await booksSb('teachers','select=teacher_id,name&branch=eq.'+encodeURIComponent(code));
      const haveT=new Set(tRows.map(x=>bkKey(x.name))), usedIds=new Set(tRows.map(x=>x.teacher_id)), newT=new Map();
      recs.forEach(r=>{
        String(r.teacher||'').split(/[,/、]/).map(x=>x.trim()).filter(Boolean).forEach(nm=>{
          const k=bkKey(nm); if(!k||haveT.has(k)||newT.has(k)) return;
          const div=bkDivision(null,r.className);
          let tid; do{ tid='T'+String(Math.floor(Math.random()*900000)+100000); }while(usedIds.has(tid)); usedIds.add(tid);
          newT.set(k,{teacher_id:tid,name:nm,subject:div,branch:code});
        });
      });
      if(newT.size){
        const r=await fetch(BOOKS_SB_URL+'/bk_teachers',{method:'POST',headers:Object.assign({},hJson,{'Prefer':'return=minimal'}),body:JSON.stringify([...newT.values()])});
        if(r.ok) teAdded=newT.size;
      }
    }catch(e){ if(window.console) console.warn('교재 선생님 자동 등록 실패',e); }

    const bkSemOf=new Map((await booksSb('students','select=student_id,semester&branch=eq.'+encodeURIComponent(code))).map(x=>[x.student_id,x.semester]));
    const seen=new Set(), rows=[]; let noCode=0, moved=0;
    recs.forEach(r=>{
      const st=(db.students||[]).find(x=>x.id===r.studentId); if(!st) return;
      const sid=String(st.code||'').trim();
      if(!sid || /^임시/.test(sid)){ noCode++; return; }
      if(seen.has(sid)) return;
      const has=bkSemOf.has(sid);
      if(has && bkSemOf.get(sid)===label) return;      // 이번 학기로 이미 되어 있음 — 총무가 손봤을 수 있어 그대로 둔다
      seen.add(sid);
      if(has) moved++;
      const grade=(typeof gradeTxt==='function'?gradeTxt(st.grade):st.grade)||null;
      rows.push({ student_id:sid, name:st.name, semester:label, grade, class_name:r.className||null, school:st.school||null,
        note:r.teacher||null, branch:code, status:'재원', division:bkDivision(grade, r.className), updated_at:new Date().toISOString() });
    });
    /* 안전장치 — ① 교재 쪽 학생과 통합관리 회원코드가 하나도 안 겹치면(ID 표기가 다르다는 뜻) 전원을 새 학생으로 넣어 명단이 두 배가 되므로 멈춘다.
       (예전엔 여기에 '한 번에 20명 초과면 멈춤'도 있었는데, 학기초 전체명단을 올리면 알아서 되게 하려고 뺐다.) */
    const overlap=recs.some(r=>{ const st=(db.students||[]).find(x=>x.id===r.studentId); return st && bkSemOf.has(String(st.code||'').trim()); });
    if(rows.length && bkSemOf.size>0 && recs.length>=10 && !overlap){ if(window.console) console.warn('교재 명단 자동 등록 건너뜀(ID 불일치)',rows.length); rows.length=0; }
    let added=0;
    if(rows.length){
      const h=Object.assign({},hJson,{'Prefer':'resolution=merge-duplicates,return=representation'});
      for(let i=0;i<rows.length;i+=50){
        const r=await fetch(BOOKS_SB_URL+'/bk_students?on_conflict=student_id,branch',{method:'POST',headers:h,body:JSON.stringify(rows.slice(i,i+50))});
        if(r.ok){ const j=await r.json(); added+=Array.isArray(j)?j.length:0; }
      }
    }
    if(added>0||semAdded||teAdded>0){
      if(typeof toast==='function'){
        const parts=[];
        if(semAdded) parts.push('학기 '+label);
        if(teAdded) parts.push('선생님 '+teAdded+'명');
        if(added) parts.push('학생 '+added+'명'+(moved?'(이번 학기로 넘김 '+moved+')':''));
        toast('교재 시스템에 자동 반영: '+parts.join(' · '));
      }
      const f=document.getElementById('booksFrame'); if(f) f.src=f.src;   // 명단이 이미 읽힌 뒤에 들어갔으면 다시 불러온다
    }
  }catch(e){ if(window.console) console.warn('교재 명단 자동 등록 실패(교재 시스템은 그대로 열립니다)',e); }
  finally{ _bkSyncBusy=false; }
}
function booksHookSso(code){
  if(window.__booksSsoHooked) return;
  window.__booksSsoHooked = true;
  window.addEventListener('message', function(e){
    if(e.origin !== location.origin) return;
    const d = e.data || {};
    if(d.type==='jls-books-logout'){ chongmuView='hub'; if(state.view==='chongmu') render(); return; }
    if(d.type==='jls-books-ready'){
      const f = document.getElementById('booksFrame');
      const cur = booksBranchCode() || code;
      if(f && f.contentWindow && cur){ f.contentWindow.postMessage({ type:'jls-books-branch', branch:cur }, location.origin); }
    }
  });
}

/* ===== 운영비 관리 전체화면 임베드 (자체 Supabase ktizqdrhndefvoeltjko) ===== */
const EXPENSE_APP_URL = 'expense-app/index.html';
/* 통합 세션 → 운영비 앱 curUser 주입 (admin=super/6분원, 분원=user/자기분원) */
function expenseCurUser(){
  const keys = expScopeKeys();   // 운영비 분원 표시명 (admin→6개, 분원→1개)
  if(!keys.length) return null;
  if(session.role==='admin') return { id:'admin', role:'super', branches:keys };
  return { id:'branch', role:'user', branches:keys };
}
function renderExpense(c){
  const u = expenseCurUser();
  if(!u){
    c.innerHTML = `<div class="lt-back" onclick="chongmuGo('hub')">‹ 총무 홈</div>
      <div class="empty-msg">이 분원은 운영비 시스템 분원코드가 연결되지 않았어요.<br>관리자에게 문의해주세요.</div>`;
    return;
  }
  try{ sessionStorage.setItem('jls_expense_user', JSON.stringify(u)); }catch(e){}   // 자동로그인용 주입
  c.innerHTML = `<div class="bk-fs">
      <div class="bk-fs-bar">
        <button class="bk-fs-back" onclick="chongmuGo('hub')">‹ 총무 홈</button>${opBrFsSelect()}
        <span class="bk-fs-title">운영비 관리${session.role==='admin'?' · 전체':''}</span>
        <a class="bk-fs-open" href="${EXPENSE_APP_URL}" target="_blank" rel="noopener">새 탭으로 열기 ↗</a>
      </div>
      <iframe class="bk-fs-frame" id="expenseFrame" src="${EXPENSE_APP_URL}?embed=1" title="운영비 관리" allow="clipboard-write"></iframe>
    </div>`;
  expenseHookSso(u);
}
function expenseHookSso(u){
  if(window.__expenseSsoHooked) return;
  window.__expenseSsoHooked = true;
  window.addEventListener('message', function(e){
    if(e.origin !== location.origin) return;
    const d = e.data || {};
    if(d.type==='jls-expense-logout'){ chongmuView='hub'; if(state.view==='chongmu') render(); return; }
    if(d.type==='jls-expense-ready'){
      const f = document.getElementById('expenseFrame');
      const cur = expenseCurUser() || u;
      if(f && f.contentWindow && cur){ f.contentWindow.postMessage({ type:'jls-expense-user', user:cur }, location.origin); }
    }
  });
}

/* ===== 거래업체 관리 (본사 전용) — 자체 Supabase(ktizqd, 교재·운영비와 같은 프로젝트) =====
   분원 계정은 이 카드 자체가 안 보인다(총무 화면에서 hasMenu 여부와 무관하게 admin만).
   자세한 화면은 별도 화면(vendor-app)에서, 이 카드는 요약 숫자 두 개만 보여준다. */
let vendorSummary = { status:'idle', count:0, missing:0, error:null };
function loadVendorSummary(force){
  if(!force && vendorSummary.status!=='idle' && vendorSummary.status!=='error') return Promise.resolve();
  vendorSummary = { status:'loading', count:0, missing:0, error:null };
  return expSb('vd_vendors','select=id,biz_doc_url,bank_doc_url')
    .then(rows=>{
      const missing = (rows||[]).filter(v=>!v.biz_doc_url || !v.bank_doc_url).length;
      vendorSummary = { status:'ok', count:(rows||[]).length, missing, error:null };
    })
    .catch(e=>{ vendorSummary = { status:'error', count:0, missing:0, error:(e&&e.message)||'조회 실패' }; })
    .then(()=>{ if(state.view==='chongmu' && chongmuView==='hub') render(); });
}
function refreshVendorSummary(){ loadVendorSummary(true); render(); }

function renderVendorApp(c){
  c.innerHTML = `<div class="bk-fs">
      <div class="bk-fs-bar">
        <button class="bk-fs-back" onclick="chongmuGo('hub')">‹ 총무 홈</button>${opBrFsSelect()}
        <span class="bk-fs-title">거래업체 관리</span>
        <a class="bk-fs-open" href="${VENDOR_APP_URL}" target="_blank" rel="noopener">새 탭으로 열기 ↗</a>
      </div>
      <iframe class="bk-fs-frame" id="vendorFrame" src="${VENDOR_APP_URL}?embed=1" title="거래업체 관리" allow="clipboard-write"></iframe>
    </div>`;
}

window.chongmuGo=chongmuGo; window.renderChongmu=renderChongmu; window.renderBooks=renderBooks;
window.renderExpense=renderExpense; window.refreshBooksPay=refreshBooksPay; window.refreshExpSummary=refreshExpSummary;
window.renderVendorApp=renderVendorApp; window.refreshVendorSummary=refreshVendorSummary;
