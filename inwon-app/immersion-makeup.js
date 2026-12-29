/* ============================================================================
   몰입 보강 일정 (학사관리 › 실라버스 › 몰입보강일정 탭) — 2026-12-29

   몰입 기간에 수업이 빈 선생님(서수원 James 선생님 — 화목 공강)이 다른 반 학생의 체스 몰입을 보강해 준다.
   · 달력에서 화·목을 누르면 오른쪽에 보강 선생님의 그날 시간표(30분 칸). 그 선생님 수업 시간은 회색으로 막혀 못 누른다.
   · 빈 칸을 누르면 오른쪽이 신청 화면 — 담임이 자기 반 학생·시간·진도를 적는다(남의 반 보강도 시간표에서 다 보임).
   · 전체 목록 : 표로 보고 완료 체크. 로그인 팝업은 맨 아래 imkLoginPopup.
   흐름: 신청(확정 전) → 보강 선생님이 확정 → 끝나면 보강 완료.

   · 선생님 수업 시간은 몰입시간표(immersion.js)의 '시간 설정' + 반별 몰입 선생님에서 계산한다.
     담임은 정규 수업 시간, 몰입 선생님은 몰입 수업 시간이 막힌다(한 사람이 둘 다면 둘 다).
     30분 칸 기준으로 바깥쪽으로 넓혀 막는다(13:10~15:30 → 13:00~15:30). 시작 시간을 안 넣은 부는 못 막아서 맨 위에 알린다.
   · 몰입 기간은 학사일정의 '몰입 시작'·'몰입 종료' 날짜로 읽는다. 학사일정의 휴일(off)은 그날 통째로 막는다.
   · 저장은 표 imm_makeups(sql/immersion_makeup.sql) 에 직접 쓴다 — 담임 계정은 saveDB 가 막혀 있어서(미통과 관리와 같은 이유).
     표가 없으면 맨 위에 빨간 안내가 뜨고 신청이 막힌다.
   · 확정·완료는 보강 선생님 본인과 분원 관리자, 신청 취소는 신청한 담임과 분원 관리자만.
   · 클래스 이름은 사이트의 흔한 이름과 겹치지 않게 전부 mk- 로 시작한다.
   ============================================================================ */
const IMK={key:'',rows:[],missing:false,loading:false,view:'tt',T:'',day:'',open:'',f:null,flt:null};
const IMK_ST={wait:'확정 전',ok:'확정',done:'완료'};
const IMK_DOW=['일','월','화','수','목','금','토'];
const IMK_START=9*60;
function imkEsc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function imkFm(m){ return Math.floor(m/60)+':'+String(m%60).padStart(2,'0'); }
function imkMe(){ return (typeof session!=='undefined'&&session&&session.role==='teacher')?teacherKey(session.teacherName||''):''; }
function imkMgr(){ return typeof sylIsMgr==='function'&&sylIsMgr(); }
function imkWho(){ return (typeof session!=='undefined'&&session&&(session.teacherName||session.username))||''; }
function imkDow(day){ const [y,m,d]=day.split('-').map(Number); return new Date(y,m-1,d).getDay(); }
function imkTT(day){ const w=imkDow(day); return w===2||w===4; }
function imkClose(day){ return imkTT(day)?19*60+30:19*60; }     /* 월수금 ~19:00, 화목 ~19:30 */
function imkMD(day){ const p=day.split('-'); return (+p[1])+'/'+(+p[2]); }
function imkLbl(day){ return imkMD(day)+'('+IMK_DOW[imkDow(day)]+')'; }

/* ── 불러오기 ─────────────────────────────────────────── */
async function imkLoad(){
  IMK.loading=true; IMK.missing=false;
  try{
    const r=await sb.from('imm_makeups').select('*').eq('branch_id',SYL.brId).eq('semester_id',SYL.semId);
    if(r.error) throw r.error;
    IMK.rows=r.data||[];
  }catch(e){ console.error('몰입 보강 불러오기 실패',e); IMK.missing=true; IMK.rows=[]; }
  IMK.key=SYL.brId+'|'+SYL.semId; IMK.loading=false;
}

/* 몰입 기간 날짜(평일) — 학사일정의 '몰입 시작'~'몰입 종료'. 없으면 빈 목록 */
function imkDates(){
  const ev=(SYL.events||[]).filter(e=>!e.branch_id||e.branch_id===SYL.brId);
  const st=ev.filter(e=>/몰입\s*시작/.test(e.title||'')).map(e=>e.day).sort()[0];
  const en=ev.filter(e=>/몰입\s*종료/.test(e.title||'')).map(e=>e.day).sort().pop();
  if(!st||!en||st>en) return [];
  const out=[]; const [y,m,d]=st.split('-').map(Number); const t=new Date(y,m-1,d);
  for(let i=0;i<60;i++){ const s=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
    if(s>en) break; const w=t.getDay(); if(w>=1&&w<=5) out.push(s); t.setDate(t.getDate()+1); }
  return out;
}
function imkOff(day){
  const tt=imkTT(day);
  return (SYL.events||[]).find(e=>e.kind==='off'&&e.day===day&&(!e.branch_id||e.branch_id===SYL.brId)&&(e.dow==='ALL'||!e.dow||(tt?e.dow==='TTH':e.dow==='MWF')));
}

/* 선생님별 막힌 시간 [[시작,끝],...] — 몰입시간표 기준 */
function imkBusy(T,day){
  const tk=teacherKey(T), tt=imkTT(day), M=immModel(true), out=[];
  if(imkOff(day)||!imkTT(day)) return [[IMK_START,imkClose(day)]];   /* 월수금은 정규 수업이라 보강 안 받음(운영자 2026-12-29) */
  M.secs.forEach(s=>{ if(s.d!==(tt?'화목':'월수금')) return;
    const sd=immSec(s); if(immTmin(sd.st)==null) return;
    s.cls.forEach(c=>{ const segs=immSegs(sd,immC(c).o);
      segs.forEach(g=>{ if((g.k==='g'&&teacherKey(c.tch)===tk)||(g.k==='m'&&teacherKey(immMt(c))===tk))
        out.push([Math.floor(g.s/30)*30,Math.ceil((g.s+g.l)/30)*30]); }); }); });
  out.sort((a,b)=>a[0]-b[0]); const mg=[];
  out.forEach(r=>{ const l=mg[mg.length-1]; if(l&&r[0]<=l[1]) l[1]=Math.max(l[1],r[1]); else mg.push(r.slice()); });
  return mg;
}
function imkNoTime(){ const M=immModel(true); return M.secs.filter(s=>immTmin(immSec(s).st)==null).length; }
function imkTeachers(){ const M=immModel(true), set=new Map();
  M.list.forEach(c=>{ [c.tch,immMt(c)].forEach(n=>{ if(n&&n!=='담임 미지정'&&!set.has(teacherKey(n))) set.set(teacherKey(n),n); }); });
  return [...set.values()].sort((a,b)=>a.localeCompare(b,'ko')); }
function imkRowsOf(T,day){ const tk=teacherKey(T); return IMK.rows.filter(r=>teacherKey(r.teacher)===tk&&r.day===day); }
function imkState(T,day,t){
  if(t>=imkClose(day)) return 'out';
  if(imkBusy(T,day).some(([a,b])=>t>=a&&t<b)) return 'no';
  return imkRowsOf(T,day).find(r=>t>=r.start_min&&t<r.end_min)||'free';
}
/* 내가 신청할 수 있는 반 — 관리자는 전부, 담임은 자기 반(담임 또는 몰입 선생님) */
function imkMyClasses(){ const M=immModel(true), me=imkMe();
  return M.list.filter(c=>imkMgr()||(me&&(teacherKey(c.tch)===me||teacherKey(immMt(c))===me))); }
function imkCanDecide(r){ return imkMgr()||(imkMe()&&teacherKey(r.teacher)===imkMe()); }
function imkCanCancel(r){ return r.status!=='done'&&(imkMgr()||(imkMe()&&teacherKey(r.homeroom||'')===imkMe())); }

/* ── 화면 (2026-12-29 시안 v6·v7) ───────────────────────────
   위: 보강 선생님 · 상태 거르기 · 전체 목록 / 숫자 카드 5개 / 큰 달력(월~금) + 오른쪽 그날 시간표.
   · 예전엔 15일짜리 날짜 줄(월 화 수 목 금 …)을 썼는데 지저분하다는 지적으로 시험 캘린더와 같은 달력으로 바꿨다.
   · 월·수·금은 정규 수업이라 보강을 아예 안 받는다(운영자) — 달력에서 흐리게 '정규 수업', 눌리지 않는다.
   · 오른쪽 시간표의 빈 칸을 누르면 그 자리가 신청 화면으로 바뀐다. 날짜·보강 선생님은 이미 골랐으니 다시 안 묻는다.
   · 진도는 칸 하나에 한 번에 적는다(운영자: '어디부터/어디까지' 두 칸 싫음) — prog_from 에 넣고 prog_to 는 비운다. */
const IMK_SCOL=[['wait','확정 전'],['ok','확정'],['done','완료']];
function sylPaneImk(){
  imkCss();
  const k=SYL.brId+'|'+SYL.semId;
  if(IMM.key!==k||!IMM.data||IMK.key!==k){
    if(!IMK.loading){ IMK.loading=true; Promise.all([IMM.key!==k||!IMM.data?immLoad():null,imkLoad()]).then(()=>{ if(SYL.tab==='imk') sylPaint(); }); }
    return '<div style="padding:40px;color:#9a9aa4">불러오는 중…</div>';
  }
  const all=imkDates(), dates=all.filter(d=>imkTT(d)&&!imkOff(d)), T0=imkTeachers();
  if(!IMK.T||!T0.some(n=>teacherKey(n)===teacherKey(IMK.T))) IMK.T=T0.find(n=>/james/i.test(n))||T0[0]||'';
  if(!dates.includes(IMK.day)) IMK.day=dates.find(d=>imkRowsOf(IMK.T,d).length)||dates[0]||'';
  if(!IMK.flt) IMK.flt={wait:true,ok:true,done:true};
  let h='<div class="mk">';
  if(IMK.missing) h+='<div class="mk-warn"><b>몰입 보강 표(imm_makeups)를 못 읽었어요.</b> Supabase SQL Editor 에서 <code>sql/immersion_makeup.sql</code> 을 한 번 실행해 주세요. 그 전에는 신청이 저장되지 않아요.</div>';
  if(!all.length) return h+'<div class="mk-card mk-empty">몰입 기간을 모르겠어요. 시험 캘린더 › 학사일정에 <b>몰입 시작</b>·<b>몰입 종료</b> 날짜를 넣어 주세요.</div></div>';
  const nt=imkNoTime(); if(nt) h+=`<div class="mk-note">몰입시간표에서 시작 시간을 안 넣은 부가 ${nt}개 있어요. 그 부 수업 시간은 막히지 않아요 — 몰입시간표 › 시간 설정.</div>`;
  const tk=teacherKey(IMK.T), mine=IMK.rows.filter(r=>teacherKey(r.teacher)===tk);
  h+=`<div class="mk-bar">${imkTsel(T0,IMK.T,'imkSetT')}
    ${IMK_SCOL.map(([s,n])=>`<button class="mk-pill mk-${s} ${IMK.flt[s]?'':'mk-offp'}" onclick="IMK.flt.${s}=!IMK.flt.${s};sylPaint()">${n}</button>`).join('')}
    <span class="mk-sp"></span>
    <button class="mk-pill ${IMK.view==='list'?'mk-lon':''}" onclick="imkTab('${IMK.view==='list'?'tt':'list'}')">${IMK.view==='list'?'달력으로':'전체 목록'}</button></div>`;
  const n=s=>mine.filter(r=>r.status===s).length;
  h+=`<div class="mk-stats"><div><b>${mine.length}</b><span>이번 몰입 보강</span></div><div class="mk-bl"><b>${new Set(mine.map(r=>r.day)).size}</b><span>보강 있는 날</span></div>
    <div class="mk-wa"><b>${n('wait')}</b><span>확정 전</span></div><div class="mk-pp"><b>${n('ok')}</b><span>확정</span></div><div class="mk-gr"><b>${n('done')}</b><span>완료</span></div></div>`;
  if(IMK.view==='list') return h+imkList()+'</div>';
  h+=`<div class="mk-main"><div>${imkCal(all)}</div><div class="mk-side">${IMK.f&&IMK.f.on?imkReq():imkDay()}</div></div>`;
  return h+'</div>';
}
function imkTab(v){ IMK.view=v; IMK.open=''; if(IMK.f) IMK.f.on=false; sylPaint(); }
function imkSetT(v){ IMK.T=v; IMK.open=''; if(IMK.f) IMK.f.on=false; sylPaint(); }
function imkTsel(T0,cur,fn){ return `<select class="mk-sel" onchange="${fn}(this.value)">${T0.map(n=>`<option${teacherKey(n)===teacherKey(cur)?' selected':''}>${imkEsc(n)}</option>`).join('')}</select>`; }
function imkYmd(t){ return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'); }

/* 달력 — 몰입 기간이 걸친 달마다 월~금 표. 몰입 기간 밖·월수금은 흐리게 */
function imkCal(all){
  const set=new Set(all), ev=(SYL.events||[]).filter(e=>!e.branch_id||e.branch_id===SYL.brId);
  const months=[...new Set(all.map(d=>d.slice(0,7)))];
  let h='';
  months.forEach(ym=>{
    const [y,m]=ym.split('-').map(Number), ds=all.filter(d=>d.startsWith(ym));
    const f=new Date(y,m-1,+ds[0].slice(8)); f.setDate(f.getDate()-(f.getDay()+6)%7);   /* 그 주 월요일 */
    const l=new Date(y,m-1,+ds[ds.length-1].slice(8));
    h+=`<div class="mk-ttl"><b>${m}월</b><span>${y}</span></div><div class="mk-cal">${['월','화','수','목','금'].map(x=>`<div class="mk-dw">${x}</div>`).join('')}`;
    for(const t=new Date(f);t<=l||t.getDay()!==1;t.setDate(t.getDate()+1)){
      const w=t.getDay(); if(w===0||w===6) continue;
      const d=imkYmd(t), inP=set.has(d), off=inP&&imkOff(d), open=inP&&imkTT(d)&&!off, other=t.getMonth()!==m-1;
      let b=`<div class="mk-n">${t.getDate()}</div>`;
      ev.filter(e=>e.day===d&&/몰입/.test(e.title||'')).forEach(e=>b+=`<span class="mk-tag">${imkEsc(e.title)}</span>`);
      if(off) b+=`<span class="mk-tag mk-tr">${imkEsc(off.title)}</span>`;
      if(open){ const L=imkRowsOf(IMK.T,d).filter(r=>IMK.flt[r.status]);
        IMK_SCOL.forEach(([s,nm])=>{ const c=L.filter(r=>r.status===s).length; if(c) b+=`<div class="mk-ln mk-${s}"><i></i>${nm} ${c}건</div>`; }); }
      else if(inP&&!off) b+='<span class="mk-lk">정규 수업</span>';
      h+=`<div class="mk-d ${open?'mk-tt':'mk-fd'} ${other?'mk-ot':''} ${open&&d===IMK.day?'mk-on':''}" ${open?`onclick="imkGoDay('${d}')"`:''}>${b}</div>`;
    }
    h+='</div>';
  });
  return h;
}
function imkGoDay(d){ IMK.day=d; IMK.open=''; if(IMK.f) IMK.f.on=false; sylPaint(); }

/* 오른쪽 — 그날 시간표 */
function imkDay(){
  const d=IMK.day, T=IMK.T; if(!d) return '<div class="mk-mut">보강 받을 수 있는 화·목이 없어요</div>';
  const R=24, END=imkClose(d), y=t=>(t-IMK_START)/30*R, L=imkRowsOf(T,d), canReq=!IMK.missing&&imkMyClasses().length>0;
  let h=`<h3 class="mk-h3">${imkLbl2(d)}</h3><div class="mk-tl"><div>`;
  for(let t=IMK_START;t<END;t+=30) h+=`<div class="mk-tc">${t%60?'':imkFm(t)}</div>`;
  h+='</div><div class="mk-col">';
  for(let t=IMK_START;t<END;t+=30){ const free=imkState(T,d,t)==='free';
    h+=`<div class="mk-slot ${t%60?'mk-h':''} ${free&&canReq?'':'mk-x'}" ${free&&canReq?`onclick="imkFromSlot(${t})" title="${imkFm(t)} 보강 신청"`:''}></div>`; }
  imkBusy(T,d).forEach(([a,b])=>h+=`<div class="mk-blk mk-no" style="top:${y(a)}px;height:${y(Math.min(b,END))-y(a)-2}px">수업</div>`);
  L.forEach(r=>{ const nm=(r.students||[]).map(s=>s.name).join(', ');
    h+=`<div class="mk-blk mk-bk mk-${r.status} ${IMK.open===r.id?'mk-cur':''}" onclick="imkOpen('${r.id}')" style="top:${y(r.start_min)}px;height:${y(r.end_min)-y(r.start_min)-2}px">${imkFm(r.start_min)}~${imkFm(r.end_min)} · ${imkEsc(banLevel(r.class_name||'')||'')} · ${imkEsc(nm)}</div>`; });
  h+='</div></div>';
  const r=L.find(x=>x.id===IMK.open)||(L.length===1?L[0]:null);
  if(r) h+=imkDetail(r);
  else h+=`<div class="mk-det mk-mut">${L.length?'보강을 누르면 내용이 나와요':'아직 보강이 없어요'}${canReq?' · 빈 칸을 누르면 신청':''}</div>`;
  return h;
}
function imkLbl2(d){ return (+d.slice(5,7))+'월 '+(+d.slice(8))+'일 ('+IMK_DOW[imkDow(d)]+')'; }
function imkOpen(id){ IMK.open=IMK.open===id?'':id; sylPaint(); }
function imkProg(r){ return [r.prog_from,r.prog_to].filter(Boolean).join(' ~ '); }
function imkDetail(r){
  const nm=(r.students||[]).map(s=>s.name).join(', '), pg=imkProg(r);
  let b='';
  if(imkCanDecide(r)){
    if(r.status==='wait') b+=`<button class="mk-b mk-b1" onclick="imkSet('${r.id}','ok')">확정</button>`;
    else if(r.status==='ok') b+=`<button class="mk-b mk-b2" onclick="imkSet('${r.id}','done')">보강 완료</button>`;
    else b+=`<button class="mk-b mk-b3" onclick="imkSet('${r.id}','ok')">완료 취소</button>`; }
  if(imkCanCancel(r)) b+=`<button class="mk-b mk-b3" onclick="imkDel('${r.id}')">신청 취소</button>`;
  /* 학생 이름을 누르면 그 아래에 보강 범위(교재·진도·메모)가 펼쳐진다(운영자 2026-12-29).
     진도는 신청 한 건에 하나라 같이 신청한 학생은 같은 범위가 뜬다. 진도를 안 적은 신청은 담임·관리자가 여기서 바로 적는다. */
  const ss=r.students||[], so=IMK.stu&&IMK.stu.id===r.id?IMK.stu.code:'';
  const cur=ss.find(s=>s.code===so), canPg=imkCanCancel(r)||imkCanDecide(r);
  let rng='';
  if(cur) rng=`<div class="mk-rng"><div class="mk-rk">${imkEsc(cur.name)} 보강 범위</div>
      <div class="mk-rr"><span>교재</span><b>${imkEsc(r.book||'-')}</b></div>
      <div class="mk-rr"><span>진도</span>${pg?`<b>${imkEsc(pg)}</b>`:canPg?`<span class="mk-pe"><input id="mk-pg" class="mk-in" placeholder="예: Unit 2 p.14~21"><button class="mk-b mk-b1" onclick="imkSaveProg('${r.id}')">저장</button></span>`:'<b class="mk-mm">안 적음</b>'}</div>
      ${r.memo?`<div class="mk-rr"><span>메모</span><b>${imkEsc(r.memo)}</b></div>`:''}</div>`;
  return `<div class="mk-det"><div class="mk-dt1"><small class="mk-st mk-${r.status}">${IMK_ST[r.status]||''}</small>${imkFm(r.start_min)}~${imkFm(r.end_min)} · ${imkEsc(banLevel(r.class_name||'')||'')}</div>
    <div class="mk-dt2">담임 ${imkEsc(r.homeroom||'')} · 이름을 누르면 범위가 보여요</div>
    <div class="mk-chips mk-sn">${ss.map(s=>`<button class="mk-chip ${so===s.code?'mk-on':''}" onclick="imkStu('${r.id}','${imkEsc(s.code)}')">${imkEsc(s.name)}</button>`).join('')}</div>${rng}
    ${r.status==='wait'?'<div class="mk-dt2">보강 선생님이 확정을 누르면 확정돼요</div>':''}${b?`<div class="mk-act">${b}</div>`:''}</div>`;
}
function imkStu(id,code){ IMK.stu=IMK.stu&&IMK.stu.id===id&&IMK.stu.code===code?null:{id,code}; sylPaint(); }
async function imkSaveProg(id){
  const r=IMK.rows.find(x=>x.id===id); if(!r||!(imkCanCancel(r)||imkCanDecide(r))) return;
  const v=((document.getElementById('mk-pg')||{}).value||'').trim(); if(!v) return;
  const q=await sb.from('imm_makeups').update({prog_from:v,prog_to:'',updated_by:imkWho(),updated_at:new Date().toISOString()}).eq('id',id).select('id');
  if(q.error||!q.data||!q.data.length){ console.error(q.error); if(typeof toast==='function') toast('저장하지 못했어요','err'); return; }
  r.prog_from=v; r.prog_to=''; sylPaint();
}

/* ── 신청 (오른쪽 칸) ─────────────────────────────────── */
function imkForm(){
  const cl=imkMyClasses();
  if(!IMK.f) IMK.f={on:false,cn:'',stu:[],pick:[],prog:'',memo:''};
  const f=IMK.f; if(!cl.some(c=>c.cn===f.cn)){ f.cn=(cl[0]||{}).cn||''; f.stu=[]; }
  return f;
}
function imkFromSlot(t){ const f=imkForm(); f.on=true; f.pick=[t]; IMK.open=''; sylPaint(); }
function imkReq(){
  const cl=imkMyClasses(), f=imkForm(), d=IMK.day, T=IMK.T;
  if(!cl.length) return '<div class="mk-mut">신청할 수 있는 내 반이 없어요</div>';
  const c=cl.find(x=>x.cn===f.cn), bk=immBook(c), book=bk[0]+(bk[1]?' · '+bk[1]:'');
  const a=f.pick.length?Math.min(...f.pick):null, b=f.pick.length?Math.max(...f.pick)+30:null;
  let h=`<button class="mk-back" onclick="IMK.f.on=false;sylPaint()">‹ 시간표로</button><h3 class="mk-h3">${imkLbl2(d)}${a!=null?' '+imkFm(a)+'~'+imkFm(b):''}</h3>`;
  h+=`<div class="mk-q"><h4>반</h4><select class="mk-sel mk-w" onchange="imkF('cn',this.value)">${cl.map(x=>`<option value="${imkEsc(x.cn)}"${x.cn===f.cn?' selected':''}>${imkEsc(x.lv)} · ${x.d} ${x.bu?x.bu+'부':''} · ${imkEsc(x.tch)}</option>`).join('')}</select></div>`;
  h+=`<div class="mk-q"><h4>학생</h4><div class="mk-chips">${c.students.map(s=>`<span class="mk-chip ${f.stu.includes(s.code)?'mk-on':''}" onclick="imkStu('${imkEsc(s.code)}')">${imkEsc(s.name)}</span>`).join('')}</div></div>`;
  /* 고른 칸 앞뒤 1시간 안의 빈 칸만 — 길게 늘어놓으면 오른쪽 칸이 넘친다 */
  let tm=''; const lo=a!=null?a-60:IMK_START, hi=b!=null?b+60:imkClose(d);
  for(let t=Math.max(IMK_START,lo);t<Math.min(imkClose(d),hi);t+=30) if(imkState(T,d,t)==='free') tm+=`<span class="mk-tm ${f.pick.includes(t)?'mk-on':''}" onclick="imkPick(${t})">${imkFm(t)}</span>`;
  h+=`<div class="mk-q"><h4>시간 · 이어진 칸을 누르면 30분씩 늘어나요</h4><div class="mk-times">${tm||'<span class="mk-mut">빈 시간이 없어요</span>'}</div></div>`;
  h+=`<div class="mk-q"><h4>교재 · 진도</h4><div class="mk-book">${imkEsc(book)}<small>몰입시간표에서 자동</small></div>
    <input class="mk-in" placeholder="진도  예: Unit 2 p.14~21" value="${imkEsc(f.prog)}" oninput="IMK.f.prog=this.value"></div>`;
  h+=`<div class="mk-q"><h4>메모</h4><input class="mk-in" placeholder="예: 1/11 결석" value="${imkEsc(f.memo)}" oninput="IMK.f.memo=this.value"></div>`;
  const ok=f.stu.length&&f.pick.length&&!IMK.missing;
  h+=`<div class="mk-sum"><span>${f.stu.length&&a!=null?f.stu.length+'명 · '+(b-a)+'분 · '+imkEsc(T):'학생과 시간을 고르세요'}</span><button class="mk-b mk-b1" ${ok?'':'disabled'} onclick="imkSubmit()">신청</button></div>`;
  return h;
}
function imkF(k,v){ IMK.f[k]=v; if(k==='cn') IMK.f.stu=[]; sylPaint(); }
function imkStu(code){ const s=IMK.f.stu, i=s.indexOf(code); if(i>=0) s.splice(i,1); else s.push(code); sylPaint(); }
function imkPick(t){ const p=IMK.f.pick;
  if(p.includes(t)){ /* 끝 칸만 뺄 수 있다 — 가운데를 빼면 시간이 둘로 갈라진다 */ if(t===Math.min(...p)||t===Math.max(...p)){ if(p.length>1) p.splice(p.indexOf(t),1); } else IMK.f.pick=[t]; }
  else if(p.length&&(t===Math.max(...p)+30||t===Math.min(...p)-30)) p.push(t);
  else IMK.f.pick=[t];
  sylPaint(); }
async function imkSubmit(){
  const f=IMK.f, c=imkMyClasses().find(x=>x.cn===f.cn), d=IMK.day, T=IMK.T; if(!c||!f.stu.length||!f.pick.length) return;
  const a=Math.min(...f.pick), b=Math.max(...f.pick)+30;
  await imkLoad();   /* 다른 선생님이 방금 같은 시간을 잡았을 수 있어서 다시 읽고 본다 */
  for(let t=a;t<b;t+=30) if(imkState(T,d,t)!=='free'){ if(typeof toast==='function') toast('그 시간은 방금 다른 보강이 들어갔어요. 다시 골라 주세요','err'); f.pick=[]; sylPaint(); return; }
  const bk=immBook(c), row={branch_id:SYL.brId,semester_id:SYL.semId,teacher:T,homeroom:c.tch,class_name:c.cn,
    students:c.students.filter(s=>f.stu.includes(s.code)).map(s=>({code:s.code,name:s.name})),day:d,start_min:a,end_min:b,
    book:bk[0]+(bk[1]?' · '+bk[1]:''),prog_from:f.prog.trim(),prog_to:'',memo:f.memo.trim(),status:'wait',created_by:imkWho(),updated_by:imkWho()};
  const r=await sb.from('imm_makeups').insert(row).select('*');
  if(r.error){ console.error(r.error); if(typeof toast==='function') toast('신청을 저장하지 못했어요','err'); return; }
  IMK.rows.push(r.data[0]); IMK.f={on:false,cn:f.cn,stu:[],pick:[],prog:'',memo:''}; IMK.open=r.data[0].id;
  if(typeof toast==='function') toast('보강을 신청했어요. 보강 선생님이 확정하면 확정돼요');
  sylPaint();
}
async function imkSet(id,st){
  const r=IMK.rows.find(x=>x.id===id); if(!r||!imkCanDecide(r)) return;
  const q=await sb.from('imm_makeups').update({status:st,updated_by:imkWho(),updated_at:new Date().toISOString()}).eq('id',id).select('id');
  if(q.error||!q.data||!q.data.length){ console.error(q.error); if(typeof toast==='function') toast('저장하지 못했어요','err'); return; }
  r.status=st; sylPaint();
}
async function imkDel(id){
  const r=IMK.rows.find(x=>x.id===id); if(!r||!imkCanCancel(r)) return;
  if(!confirm('이 보강 신청을 취소할까요?')) return;
  const q=await sb.from('imm_makeups').delete().eq('id',id).select('id');
  if(q.error||!q.data||!q.data.length){ console.error(q.error); if(typeof toast==='function') toast('취소하지 못했어요','err'); return; }
  IMK.rows=IMK.rows.filter(x=>x.id!==id); IMK.open=''; sylPaint();
}

/* ── 전체 목록 ─────────────────────────────────────────── */
function imkList(){
  const rows=IMK.rows.filter(r=>IMK.flt[r.status]).sort((a,b)=>(a.day+String(a.start_min).padStart(4,'0')).localeCompare(b.day+String(b.start_min).padStart(4,'0')));
  if(!rows.length) return '<div class="mk-card mk-empty">아직 신청된 보강이 없어요</div>';
  let h=`<div class="mk-card"><table class="mk-tb"><thead><tr><th>날짜</th><th>시간</th><th>보강 선생님</th><th>담임 · 반</th><th>학생</th><th>교재 · 진도</th><th>상태</th><th>완료</th></tr></thead><tbody>`;
  rows.forEach(r=>{ const pg=imkProg(r);
    h+=`<tr><td>${imkLbl(r.day)}</td><td>${imkFm(r.start_min)}~${imkFm(r.end_min)}</td><td>${imkEsc(r.teacher)}</td><td>${imkEsc(r.homeroom||'')} · ${imkEsc(banLevel(r.class_name||'')||'')}</td>
      <td>${imkEsc((r.students||[]).map(s=>s.name).join(', '))}</td><td>${imkEsc(r.book||'')}${pg?' · '+imkEsc(pg):''}</td>
      <td><span class="mk-st mk-${r.status}">${IMK_ST[r.status]||''}</span></td>
      <td>${imkCanDecide(r)&&r.status!=='wait'?`<input type="checkbox" class="mk-chk" ${r.status==='done'?'checked':''} onchange="imkSet('${r.id}',this.checked?'done':'ok')">`:(r.status==='done'?'✓':'')}</td></tr>`; });
  return h+'</tbody></table></div>';
}

/* ── 로그인 팝업 (2026-12-29 운영자 요청) ─────────────────────
   담임 계정이 로그인하면, 그 사람이 담임이거나 보강 선생님인 몰입 보강 중
   ① 오늘 보강 ② 날짜가 지났는데 '보강 완료'를 안 누른 보강 을 띄운다.
   · 학사관리(inwon-app) 의 enterApp 끝에서 부른다 — 담임은 통합관리로 들어와도 바로 학사관리 화면(iframe)으로 간다.
   · 로그인 한 번에 한 번만(sessionStorage). '오늘은 그만 보기'를 누르면 그날은 이 브라우저에서 다시 안 뜬다(localStorage).
   · 지난 보강의 '보강 완료' 버튼은 보강 선생님 본인에게만(완료를 누를 수 있는 사람). 담임에게는 글자로만 알린다.
   · 표가 없거나 못 읽으면 조용히 넘어간다(로그인을 막으면 안 되므로). */
async function imkLoginPopup(){
  try{
    if(typeof session==='undefined'||!session||session.role!=='teacher') return;
    const me=teacherKey(session.teacherName||''); if(!me) return;
    const today=imkYmd(new Date()), sk='jls_imk_pop_'+today+'_'+(session.userId||session.username||me);
    if(sessionStorage.getItem(sk)||localStorage.getItem(sk+'_stop')) return;
    const q=await sb.from('imm_makeups').select('*').eq('branch_id',session.branchId).lte('day',today);
    if(q.error||!q.data) return;
    const rel=q.data.filter(r=>teacherKey(r.teacher||'')===me||teacherKey(r.homeroom||'')===me);
    const todayL=rel.filter(r=>r.day===today).sort((a,b)=>a.start_min-b.start_min);
    const late=rel.filter(r=>r.day<today&&r.status!=='done').sort((a,b)=>(a.day+a.start_min).localeCompare(b.day+b.start_min));
    if(!todayL.length&&!late.length) return;
    sessionStorage.setItem(sk,'1');
    imkCss();
    const row=(r,showDay)=>{ const nm=(r.students||[]).map(s=>s.name).join(', '), pg=imkProg(r), isT=teacherKey(r.teacher||'')===me;
      return `<div class="mk-pi" data-id="${r.id}"><div class="mk-pt"><span>${showDay?imkLbl(r.day)+' ':''}${imkFm(r.start_min)} ~ ${imkFm(r.end_min)}</span>
        ${showDay&&isT?`<button class="mk-b mk-b2" onclick="imkPopDone('${r.id}',this)">보강 완료</button>`:`<small>${isT?'담임 '+imkEsc(r.homeroom||''):'보강 '+imkEsc(r.teacher||'')}</small>`}</div>
        <div class="mk-pm">${imkEsc(banLevel(r.class_name||'')||'')} · ${imkEsc(nm)}${r.book?' · '+imkEsc(r.book):''}${pg?' '+imkEsc(pg):''}</div>
        ${showDay&&!isT?'<div class="mk-pm mk-pw">보강 선생님이 아직 완료를 안 눌렀어요</div>':''}${!showDay&&r.status==='wait'?'<div class="mk-pm mk-pw">아직 확정 전이에요</div>':''}</div>`; };
    let h=`<div class="mk-pop"><h3>${todayL.length?'오늘 몰입 보강 '+todayL.length+'건':'완료를 안 누른 몰입 보강'}</h3><div class="mk-psub">${imkLbl2(today)}</div>`;
    h+=todayL.map(r=>row(r,false)).join('');
    if(late.length) h+=`<div class="mk-pg">완료를 안 누른 지난 보강 ${late.length}건</div>`+late.map(r=>row(r,true)).join('');
    h+=`<div class="mk-pbtn"><button class="mk-b mk-b3" onclick="imkPopClose(true)">오늘은 그만 보기</button><button class="mk-b mk-b1" onclick="imkPopGo()">보강 일정 보기</button></div></div>`;
    const ov=document.createElement('div'); ov.id='mkPopOv'; ov.className='mk-pov'; ov.innerHTML=h;
    ov.addEventListener('click',e=>{ if(e.target===ov) imkPopClose(false); });
    ov._sk=sk; document.body.appendChild(ov);
  }catch(e){ console.warn('몰입 보강 알림을 못 띄웠어요',e); }
}
function imkPopClose(stop){ const ov=document.getElementById('mkPopOv'); if(!ov) return; if(stop) localStorage.setItem(ov._sk+'_stop','1'); ov.remove(); }
function imkPopGo(){ imkPopClose(false); window.SYL_START_TAB='imk'; if(location.hash==='#/syllabus'&&typeof render==='function') render(); else location.hash='#/syllabus'; }
async function imkPopDone(id,btn){
  btn.disabled=true;
  const q=await sb.from('imm_makeups').update({status:'done',updated_by:imkWho(),updated_at:new Date().toISOString()}).eq('id',id).select('id');
  if(q.error||!q.data||!q.data.length){ btn.disabled=false; if(typeof toast==='function') toast('저장하지 못했어요','err'); return; }
  const r=IMK.rows.find(x=>x.id===id); if(r) r.status='done';
  const it=btn.closest('.mk-pi'); if(it){ it.style.opacity='.45'; btn.outerHTML='<small>완료</small>'; }
}

function imkCss(){
  if(document.getElementById('mk-css')) return;
  const s=document.createElement('style'); s.id='mk-css';
  s.textContent=`.mk{--mp:#6b5fb5;--mp2:#f1eefb;--mi:#26262c;--ms:#5c5c66;--mm:#9a9aa4;--ml:#ecebf2;--mbg:#f6f5fa;--mno:#f3f3f6;--mok:#2f8a55;--mok2:#e5f5ec;--mwa:#c27a35;--mwa2:#fdeedd;--mbl:#4a86c5;--mbl2:#e4effa;color:var(--mi);font-size:14px}
.mk-pov{--mp:#6b5fb5;--mp2:#f1eefb;--mi:#26262c;--ms:#5c5c66;--mm:#9a9aa4;--ml:#ecebf2;--mbg:#f6f5fa;--mok:#2f8a55;--mok2:#e5f5ec;--mwa:#c27a35;--mwa2:#fdeedd}
.mk-warn{background:#fdecec;color:#a33;border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:13px}
.mk-note{background:#fdf6ea;color:#9a6a2a;border-radius:12px;padding:10px 14px;margin-bottom:12px;font-size:13px}
.mk-mut{font-size:13px;color:var(--mm)}
.mk-card{background:#fff;border:1px solid var(--ml);border-radius:16px;padding:22px;margin-bottom:14px}
.mk-empty{color:var(--mm);text-align:center;padding:48px}
.mk-sel{font:inherit;font-size:13px;border:1px solid var(--ml);border-radius:999px;padding:7px 14px;background:#fff;color:var(--mi)}
.mk-sel.mk-w{width:100%;border-radius:10px}
.mk-bar{display:flex;align-items:center;gap:8px;margin-bottom:16px}
.mk-sp{flex:1}
.mk-pill{border:0;border-radius:999px;padding:7px 16px;font:inherit;font-size:13px;cursor:pointer;background:#fff;color:var(--ms)}
.mk-pill.mk-wait{background:var(--mwa2);color:var(--mwa)}.mk-pill.mk-ok{background:var(--mp2);color:var(--mp)}.mk-pill.mk-done{background:var(--mok2);color:var(--mok)}
.mk-pill.mk-offp{background:#fff;color:#c4c3cc}
.mk-pill.mk-lon{background:var(--mi);color:#fff}
.mk-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin-bottom:24px}
.mk-stats>div{background:#fff;border:1px solid var(--ml);border-radius:16px;text-align:center;padding:14px 0 12px}
.mk-stats b{display:block;font-size:30px;font-weight:300;line-height:1.2}
.mk-stats span{font-size:13px;color:var(--mm)}
.mk-stats .mk-bl b{color:var(--mbl)}.mk-stats .mk-wa b{color:var(--mwa)}.mk-stats .mk-pp b{color:var(--mp)}.mk-stats .mk-gr b{color:var(--mok)}
.mk-main{display:grid;grid-template-columns:1fr 440px;gap:20px;align-items:start}
.mk-ttl{display:flex;align-items:baseline;gap:12px;margin:0 0 18px 6px}
.mk-ttl b{font-size:52px;font-weight:300;letter-spacing:-1px;line-height:1}
.mk-ttl span{font-size:17px;color:var(--mm);letter-spacing:3px}
.mk-cal{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:28px}
.mk-dw{text-align:center;font-size:13px;color:var(--ms)}
.mk-d{min-height:132px;border-radius:14px;background:#fff;border:1px solid var(--ml);padding:12px 14px}
.mk-n{font-size:22px;font-weight:300;color:var(--ms)}
.mk-d.mk-fd{background:#faf9fc}.mk-d.mk-fd .mk-n{color:#c9c8d2}
.mk-d.mk-ot{visibility:hidden}
.mk-lk{display:block;font-size:12px;color:#c9c8d2;margin-top:8px}
.mk-d.mk-tt{cursor:pointer;transition:border-color .15s}
.mk-d.mk-tt:hover{border-color:#cfc8ef}
.mk-d.mk-on{border-color:var(--mp);box-shadow:0 0 0 1px var(--mp) inset}
.mk-tag{display:inline-block;font-size:12px;padding:2px 10px;border-radius:999px;margin-top:8px;background:var(--mbl2);color:var(--mbl)}
.mk-tag.mk-tr{background:#fbe8ec;color:#c65b73}
.mk-ln{display:flex;align-items:center;gap:7px;font-size:13px;margin-top:8px}
.mk-ln i{width:8px;height:8px;border-radius:50%}
.mk-ln.mk-wait{color:var(--mwa)}.mk-ln.mk-wait i{background:#e5a46a}
.mk-ln.mk-ok{color:var(--mp)}.mk-ln.mk-ok i{background:#9b8fdc}
.mk-ln.mk-done{color:var(--mok)}.mk-ln.mk-done i{background:#6cc092}
.mk-side{background:#fff;border:1px solid var(--ml);border-radius:16px;padding:22px 22px 18px;margin-top:70px;position:sticky;top:12px}
.mk-h3{margin:0 0 16px;font-size:19px}
.mk-tl{display:grid;grid-template-columns:44px 1fr;column-gap:10px;margin-bottom:14px}
.mk-tc{font-size:11px;color:var(--mm);text-align:right;height:24px;transform:translateY(-7px)}
.mk-col{position:relative}
.mk-slot{height:24px;border-top:1px solid var(--ml);cursor:pointer}
.mk-slot.mk-h{border-top-color:transparent}
.mk-slot:hover{background:var(--mp2);border-radius:6px}
.mk-slot.mk-x{cursor:default}.mk-slot.mk-x:hover{background:none}
.mk-blk{position:absolute;left:0;right:0;border-radius:8px;padding:3px 10px;font-size:12px;line-height:18px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mk-no{background:var(--mno);color:#b9b8c2;cursor:not-allowed}
.mk-bk{cursor:pointer}
.mk-bk.mk-wait{background:var(--mwa2);color:var(--mwa)}.mk-bk.mk-ok{background:var(--mp2);color:var(--mp)}.mk-bk.mk-done{background:var(--mok2);color:var(--mok)}
.mk-bk.mk-cur{box-shadow:0 0 0 1.5px currentColor inset}
.mk-det{border-top:1px solid var(--ml);padding-top:14px}
.mk-sn{margin-top:10px}.mk-sn .mk-chip{font:inherit;font-size:13px}
.mk-rng{margin-top:10px;background:var(--mbg);border-radius:12px;padding:12px 14px}
.mk-rk{font-size:12px;color:var(--mm);margin-bottom:6px}
.mk-rr{display:flex;gap:12px;font-size:13px;line-height:1.9;align-items:center}.mk-rr>span:first-child{color:var(--mm);width:30px;flex:none}.mk-rr b{font-weight:500}
.mk-pe{display:flex;gap:6px;flex:1}.mk-pe .mk-in{padding:6px 10px}.mk-mm{color:var(--mm)}
.mk-dt1{font-size:15px}
.mk-dt2{font-size:13px;color:var(--mm);margin-top:5px;line-height:1.6}
.mk-st{display:inline-block;font-size:12px;padding:2px 9px;border-radius:999px;margin-right:6px;vertical-align:1px;background:var(--mbg);color:var(--ms)}
.mk-st.mk-wait{background:var(--mwa2);color:var(--mwa)}.mk-st.mk-ok{background:var(--mp2);color:var(--mp)}.mk-st.mk-done{background:var(--mok2);color:var(--mok)}
.mk-act{margin-top:10px;display:flex;gap:6px}
.mk-b{border:0;border-radius:8px;padding:7px 14px;font:inherit;font-size:13px;cursor:pointer}
.mk-b1{background:var(--mp);color:#fff;font-weight:700}.mk-b2{background:var(--mok2);color:var(--mok)}.mk-b3{background:var(--mbg);color:var(--mm)}
.mk-b:disabled{background:#e4e4e9;color:#fff;cursor:not-allowed}
.mk-back{border:0;background:none;color:var(--mm);font:inherit;font-size:13px;cursor:pointer;padding:0;margin-bottom:10px}
.mk-back:hover{color:var(--mp)}
.mk-q{margin-bottom:16px}
.mk-q h4{margin:0 0 8px;font-size:13px;color:var(--ms);font-weight:400}
.mk-chips,.mk-times{display:flex;flex-wrap:wrap;gap:6px}
.mk-chip{border:1px solid var(--ml);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;background:#fff;user-select:none}
.mk-chip.mk-on{background:var(--mi);border-color:var(--mi);color:#fff}
.mk-tm{width:64px;text-align:center;border:1px solid var(--ml);border-radius:10px;padding:7px 0;font-size:13px;cursor:pointer}
.mk-tm.mk-on{background:var(--mp);border-color:var(--mp);color:#fff}
.mk-book{font-size:13px;margin-bottom:8px}.mk-book small{color:var(--mm);margin-left:6px}
.mk-in{width:100%;box-sizing:border-box;font:inherit;font-size:13px;border:1px solid var(--ml);border-radius:10px;padding:9px 12px}
.mk-in:focus{outline:none;border-color:#cfc8ef}
.mk-sum{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--ml);padding-top:14px;font-size:13px;color:var(--ms)}
.mk-sum .mk-b{padding:10px 22px}
.mk-tb{width:100%;border-collapse:collapse}
.mk-tb th{font-weight:400;color:var(--mm);font-size:12px;text-align:left;padding:0 8px 12px}
.mk-tb td{padding:13px 8px;border-top:1px solid var(--ml)}
.mk-chk{width:18px;height:18px;accent-color:var(--mok)}
.mk-pov{position:fixed;inset:0;background:rgba(30,30,45,.28);display:flex;align-items:center;justify-content:center;z-index:9999;font-size:14px;color:var(--mi)}
.mk-pop{width:440px;max-width:92vw;max-height:86vh;overflow:auto;background:#fff;border-radius:20px;box-shadow:0 16px 48px rgba(20,20,40,.14);padding:28px}
.mk-pop h3{margin:0 0 4px;font-size:18px}
.mk-psub{color:var(--mm);font-size:13px;margin-bottom:16px}
.mk-pi{padding:13px 0;border-top:1px solid var(--ml)}
.mk-pt{display:flex;justify-content:space-between;align-items:center;font-weight:700;gap:8px}
.mk-pt small{font-weight:400;color:var(--mm);font-size:12px}
.mk-pm{color:var(--ms);font-size:13px;margin-top:4px}
.mk-pm.mk-pw{color:var(--mwa);font-size:12px}
.mk-pg{font-size:12px;color:var(--mwa);margin:16px 0 2px}
.mk-pbtn{display:flex;gap:8px;margin-top:18px}
.mk-pbtn .mk-b{flex:1;padding:12px;border-radius:12px}`;
  document.head.appendChild(s);
}
