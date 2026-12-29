/* ============================================================================
   몰입 보강 일정 (학사관리 › 실라버스 › 몰입보강일정 탭) — 2026-12-29

   몰입 기간에 수업이 빈 선생님(서수원 James 선생님 — 화목 공강)이 다른 반 학생의 체스 몰입을 보강해 준다.
   · 보강 시간표 : 보강 선생님 한 명의 한 주를 30분 칸으로. 그 선생님 수업 시간은 회색으로 막아 누를 수 없다.
   · 보강 신청   : 담임이 자기 반 학생·시간·교재·진도를 적어 신청한다(남의 반 보강도 시간표에서 다 보임).
   · 전체 목록   : 확정·보강 완료 체크.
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
const IMK={key:'',rows:[],missing:false,loading:false,view:'tt',T:'',day:'',open:'',f:null,err:''};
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
  if(imkOff(day)) return [[IMK_START,imkClose(day)]];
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

/* ── 화면 ─────────────────────────────────────────── */
function sylPaneImk(){
  imkCss();
  const k=SYL.brId+'|'+SYL.semId;
  if(IMM.key!==k||!IMM.data||IMK.key!==k){
    if(!IMK.loading){ IMK.loading=true; Promise.all([IMM.key!==k||!IMM.data?immLoad():null,imkLoad()]).then(()=>{ if(SYL.tab==='imk') sylPaint(); }); }
    return '<div style="padding:40px;color:#9a9aa4">불러오는 중…</div>';
  }
  const dates=imkDates(), T0=imkTeachers();
  if(!IMK.T||!T0.some(n=>teacherKey(n)===teacherKey(IMK.T))) IMK.T=T0.find(n=>/james/i.test(n))||T0[0]||'';
  if(!dates.includes(IMK.day)) IMK.day=dates[0]||'';
  let h='<div class="mk">';
  if(IMK.missing) h+='<div class="mk-warn"><b>몰입 보강 표(imm_makeups)를 못 읽었어요.</b> Supabase SQL Editor 에서 <code>sql/immersion_makeup.sql</code> 을 한 번 실행해 주세요. 그 전에는 신청이 저장되지 않아요.</div>';
  if(IMK.err) h+=`<div class="mk-warn">${imkEsc(IMK.err)}</div>`;
  if(!dates.length) return h+'<div class="mk-card mk-empty">몰입 기간을 모르겠어요. 시험 캘린더 › 학사일정에 <b>몰입 시작</b>·<b>몰입 종료</b> 날짜를 넣어 주세요.</div></div>';
  const nt=imkNoTime(); if(nt) h+=`<div class="mk-note">몰입시간표에서 시작 시간을 안 넣은 부가 ${nt}개 있어요. 그 부 수업 시간은 막히지 않아요 — 몰입시간표 › 시간 설정.</div>`;
  h+=`<div class="mk-bar"><div class="mk-seg">${[['tt','보강 시간표'],['req','보강 신청'],['list','전체 목록']].map(x=>`<b class="${IMK.view===x[0]?'mk-on':''}" onclick="imkTab('${x[0]}')">${x[1]}</b>`).join('')}</div>
    <span class="mk-sub">몰입 기간 ${imkMD(dates[0])} ~ ${imkMD(dates[dates.length-1])} · 30분 단위</span></div>`;
  h+=IMK.view==='req'?imkReq(dates,T0):IMK.view==='list'?imkList():imkGrid(dates,T0);
  h+=imkSheet()+'</div>';
  return h;
}
function imkTab(v){ IMK.view=v; IMK.open=''; sylPaint(); }
function imkStrip(dates,T,sel,fn){
  let h='<div class="mk-dates">', prev=null;
  dates.forEach(d=>{ const w=imkDow(d); if(prev!=null&&w<prev) h+='<span class="mk-gap"></span>'; prev=w;
    const has=imkRowsOf(T,d).length, off=imkOff(d);
    h+=`<div class="mk-dt ${d===sel?'mk-on':''} ${off?'mk-off':''}" onclick="${fn}('${d}')" title="${off?imkEsc(off.title):''}"><small>${IMK_DOW[w]}</small>${+d.split('-')[2]}<i class="${has?'mk-y':''}"></i></div>`; });
  return h+'</div>'; }
function imkGoDay(d){ IMK.day=d; IMK.open=''; sylPaint(); }
function imkSetT(v){ IMK.T=v; IMK.open=''; sylPaint(); }
function imkTsel(T0,cur,fn){ return `<select class="mk-sel" onchange="${fn}(this.value)">${T0.map(n=>`<option${teacherKey(n)===teacherKey(cur)?' selected':''}>${imkEsc(n)}</option>`).join('')}</select>`; }

function imkGrid(dates,T0){
  const T=IMK.T, i=dates.indexOf(IMK.day);
  /* 고른 날짜가 들어 있는 주(월~금) */
  const wk=[]; for(let j=i;j>=0&&(j===i||imkDow(dates[j])<imkDow(dates[j+1]));j--) wk.unshift(dates[j]);
  for(let j=i+1;j<dates.length&&imkDow(dates[j])>imkDow(dates[j-1]);j++) wk.push(dates[j]);
  const PX=28, y=t=>(t-IMK_START)/30*PX, END=19*60+30, canReq=!IMK.missing&&imkMyClasses().length>0;
  let h=`<div class="mk-card"><div class="mk-head">${imkTsel(T0,T,'imkSetT')}${imkStrip(dates,T,IMK.day,'imkGoDay')}</div>`;
  h+=`<div class="mk-grid" style="grid-template-columns:48px repeat(${wk.length},1fr)"><div></div>`;
  wk.forEach(d=>h+=`<div class="mk-gh ${d===IMK.day?'mk-on':''}">${IMK_DOW[imkDow(d)]}<b>${imkMD(d)}</b>${imkOff(d)?`<small>${imkEsc(imkOff(d).title)}</small>`:''}</div>`);
  h+='<div>'; for(let t=IMK_START;t<END;t+=30) h+=`<div class="mk-tc">${t%60?'':imkFm(t)}</div>`; h+='</div>';
  wk.forEach(d=>{
    h+='<div class="mk-col">';
    for(let t=IMK_START;t<END;t+=30){ const s=imkState(T,d,t);
      h+=s==='free'&&canReq?`<div class="mk-slot ${t%60?'mk-h':''}" onclick="imkFromGrid('${d}',${t})">+ ${imkFm(t)}</div>`:`<div class="mk-slot mk-x ${t%60?'mk-h':''}"></div>`; }
    imkBusy(T,d).forEach(([a,b])=>h+=`<div class="mk-blk mk-no" style="top:${y(a)}px;height:${y(Math.min(b,END))-y(a)-2}px"></div>`);
    imkRowsOf(T,d).forEach(r=>{ const sh=r.end_min-r.start_min<=30, nm=(r.students||[]).map(s=>s.name).join(' · ');
      h+=`<div class="mk-blk mk-bk mk-${r.status} ${IMK.open===r.id?'mk-cur':''}" onclick="imkOpen('${r.id}')" style="top:${y(r.start_min)}px;height:${y(r.end_min)-y(r.start_min)-2}px"><b>${imkEsc(nm)}</b>${sh?'':`<span>${imkEsc(banLevel(r.class_name||'')||r.class_name||'')} · ${imkFm(r.start_min)}</span>`}</div>`; });
    h+='</div>'; });
  h+=`</div><div class="mk-key"><span><i style="background:#f3f3f5"></i>보강 불가</span><span><i style="background:#f1eefb"></i>보강</span><span><i style="background:#e0a15e;border-radius:50%"></i>확정 전</span><span><i style="background:#eef6f0"></i>완료</span>${canReq?'<span class="mk-sp"></span><span>빈 칸을 누르면 그 시간으로 신청해요</span>':''}</div></div>`;
  return h;
}
function imkOpen(id){ IMK.open=IMK.open===id?'':id; sylPaint(); }
function imkSheet(){
  const r=IMK.rows.find(x=>x.id===IMK.open); if(!r) return '';
  const nm=(r.students||[]).map(s=>s.name).join(' · '), pg=[r.prog_from,r.prog_to].filter(Boolean).join(' ~ ');
  let b='';
  if(imkCanDecide(r)){
    if(r.status==='wait') b+=`<button class="mk-btn" onclick="imkSet('${r.id}','ok')">확정</button>`;
    else if(r.status==='ok') b+=`<button class="mk-btn mk-go" onclick="imkSet('${r.id}','done')">보강 완료</button>`;
    else b+=`<button class="mk-btn mk-lt" onclick="imkSet('${r.id}','ok')">완료 취소</button>`; }
  if(imkCanCancel(r)) b+=`<button class="mk-btn mk-lt" onclick="imkDel('${r.id}')">신청 취소</button>`;
  return `<div class="mk-sheet"><button class="mk-xb" onclick="imkOpen('')">×</button>
    <h3>${imkEsc(nm)}</h3><div class="mk-when">${imkLbl(r.day)} ${imkFm(r.start_min)} ~ ${imkFm(r.end_min)}</div>
    <div class="mk-row"><span>상태</span><b class="mk-st mk-${r.status}">${IMK_ST[r.status]||r.status}</b></div>
    <div class="mk-row"><span>보강 선생님</span>${imkEsc(r.teacher)}</div>
    <div class="mk-row"><span>담임 · 반</span>${imkEsc(r.homeroom||'')} · ${imkEsc(banLevel(r.class_name||'')||r.class_name||'')}</div>
    <div class="mk-row"><span>교재</span>${imkEsc(r.book||'-')}</div>
    <div class="mk-row"><span>진도</span>${imkEsc(pg||'-')}</div>
    ${r.memo?`<div class="mk-row"><span>메모</span>${imkEsc(r.memo)}</div>`:''}
    ${b}</div>`;
}

/* ── 신청 ─────────────────────────────────────────── */
function imkForm(){
  const cl=imkMyClasses();
  if(!IMK.f) IMK.f={cn:'',stu:[],T:'',day:'',pick:[],from:'',to:'',memo:''};
  const f=IMK.f; if(!cl.some(c=>c.cn===f.cn)){ f.cn=(cl[0]||{}).cn||''; f.stu=[]; }
  return f;
}
function imkFromGrid(d,t){ const f=imkForm(); f.T=IMK.T; f.day=d; f.pick=[t]; IMK.view='req'; IMK.open=''; sylPaint(); }
function imkReq(dates,T0){
  const cl=imkMyClasses();
  if(!cl.length) return '<div class="mk-card mk-empty">신청할 수 있는 내 반이 없어요. 담임이거나 몰입 선생님으로 지정된 반만 신청할 수 있어요.</div>';
  const f=imkForm(); if(!f.T||!T0.some(n=>teacherKey(n)===teacherKey(f.T))) f.T=IMK.T; if(!dates.includes(f.day)) f.day=IMK.day;
  const c=cl.find(x=>x.cn===f.cn), bk=immBook(c), book=bk[0]+(bk[1]?' · '+bk[1]:'');
  let h='<div class="mk-card mk-form">';
  h+=`<div class="mk-q"><h4>반</h4><select class="mk-sel mk-w" onchange="imkF('cn',this.value)">${cl.map(x=>`<option value="${imkEsc(x.cn)}"${x.cn===f.cn?' selected':''}>${imkEsc(x.lv)} · ${x.d} ${x.bu?x.bu+'부':''} · ${imkEsc(x.tch)}</option>`).join('')}</select></div>`;
  h+=`<div class="mk-q"><h4>학생</h4><div class="mk-chips">${c.students.map(s=>`<span class="mk-chip ${f.stu.includes(s.code)?'mk-on':''}" onclick="imkStu('${imkEsc(s.code)}')">${imkEsc(s.name)}</span>`).join('')}</div></div>`;
  h+=`<div class="mk-q"><h4>보강 선생님</h4>${imkTsel(T0,f.T,"imkFT")}</div>`;
  h+=`<div class="mk-q"><h4>날짜</h4>${imkStrip(dates,f.T,f.day,'imkFD')}</div>`;
  let tm=''; for(let t=IMK_START;t<imkClose(f.day);t+=30) if(imkState(f.T,f.day,t)==='free') tm+=`<div class="mk-tm ${f.pick.includes(t)?'mk-on':''}" onclick="imkPick(${t})">${imkFm(t)}</div>`;
  h+=`<div class="mk-q"><h4>시간 <small>· 비어 있는 시간만 보여요</small></h4><div class="mk-times">${tm||'<span class="mk-mut">이 날은 빈 시간이 없어요</span>'}</div><div class="mk-hint">이어진 칸을 더 누르면 30분씩 늘어나요</div></div>`;
  h+=`<div class="mk-q"><h4>교재 · 진도</h4><div class="mk-book">${imkEsc(book)}<small>몰입시간표에서 자동</small></div>
    <div class="mk-two"><input class="mk-in" placeholder="어디부터  예: Unit 2 · p.14" value="${imkEsc(f.from)}" oninput="IMK.f.from=this.value"><input class="mk-in" placeholder="어디까지  예: p.21" value="${imkEsc(f.to)}" oninput="IMK.f.to=this.value"></div></div>`;
  h+=`<div class="mk-q"><h4>메모</h4><input class="mk-in" placeholder="예: 1/11 결석" value="${imkEsc(f.memo)}" oninput="IMK.f.memo=this.value"></div>`;
  let sum='학생과 시간을 고르세요', ok=false;
  if(f.pick.length&&f.stu.length){ const a=Math.min(...f.pick), b=Math.max(...f.pick)+30; sum=`<b>${imkLbl(f.day)} ${imkFm(a)} ~ ${imkFm(b)}</b> · ${b-a}분 · ${imkEsc(f.T)}`; ok=!IMK.missing; }
  h+=`<div class="mk-sum"><div>${sum}</div><button class="mk-btn mk-inl" ${ok?'':'disabled'} onclick="imkSubmit()">신청</button></div></div>`;
  const me=imkMe(), mine=IMK.rows.filter(r=>imkMgr()||teacherKey(r.homeroom||'')===me).sort((a,b)=>(a.day+a.start_min).localeCompare(b.day+b.start_min));
  h+=`<div class="mk-card mk-form mk-mine"><div class="mk-t">${imkMgr()?'신청된 보강':'내가 신청한 보강'}</div>${mine.length?mine.map(r=>`<div class="mk-li" onclick="IMK.view='tt';IMK.T=${JSON.stringify(r.teacher).replace(/"/g,'&quot;')};IMK.day='${r.day}';IMK.open='${r.id}';sylPaint()"><span class="mk-d">${imkLbl(r.day)} ${imkFm(r.start_min)}~${imkFm(r.end_min)}</span><span class="mk-n">${imkEsc((r.students||[]).map(s=>s.name).join(', '))} <span class="mk-mut">· ${imkEsc(r.teacher)}</span></span><span class="mk-st mk-${r.status}">${IMK_ST[r.status]||''}</span></div>`).join(''):'<div class="mk-mut" style="padding:10px 0">아직 없어요</div>'}</div>`;
  return h;
}
function imkF(k,v){ IMK.f[k]=v; if(k==='cn') IMK.f.stu=[]; sylPaint(); }
function imkFT(v){ IMK.f.T=v; IMK.f.pick=[]; sylPaint(); }
function imkFD(d){ IMK.f.day=d; IMK.f.pick=[]; sylPaint(); }
function imkStu(code){ const s=IMK.f.stu, i=s.indexOf(code); if(i>=0) s.splice(i,1); else s.push(code); sylPaint(); }
function imkPick(t){ const p=IMK.f.pick;
  if(p.includes(t)){ /* 끝 칸만 뺄 수 있다 — 가운데를 빼면 시간이 둘로 갈라진다 */ if(t===Math.min(...p)||t===Math.max(...p)) p.splice(p.indexOf(t),1); else IMK.f.pick=[t]; }
  else if(p.length&&(t===Math.max(...p)+30||t===Math.min(...p)-30)) p.push(t);
  else IMK.f.pick=[t];
  sylPaint(); }
async function imkSubmit(){
  const f=IMK.f, c=imkMyClasses().find(x=>x.cn===f.cn); if(!c||!f.stu.length||!f.pick.length) return;
  const a=Math.min(...f.pick), b=Math.max(...f.pick)+30;
  await imkLoad();   /* 다른 선생님이 방금 같은 시간을 잡았을 수 있어서 다시 읽고 본다 */
  for(let t=a;t<b;t+=30) if(imkState(f.T,f.day,t)!=='free'){ if(typeof toast==='function') toast('그 시간은 방금 다른 보강이 들어갔어요. 다시 골라 주세요','err'); f.pick=[]; sylPaint(); return; }
  const bk=immBook(c), row={branch_id:SYL.brId,semester_id:SYL.semId,teacher:f.T,homeroom:c.tch,class_name:c.cn,
    students:c.students.filter(s=>f.stu.includes(s.code)).map(s=>({code:s.code,name:s.name})),day:f.day,start_min:a,end_min:b,
    book:bk[0]+(bk[1]?' · '+bk[1]:''),prog_from:f.from.trim(),prog_to:f.to.trim(),memo:f.memo.trim(),status:'wait',created_by:imkWho(),updated_by:imkWho()};
  const r=await sb.from('imm_makeups').insert(row).select('*');
  if(r.error){ console.error(r.error); if(typeof toast==='function') toast('신청을 저장하지 못했어요','err'); return; }
  IMK.rows.push(r.data[0]); IMK.f={cn:f.cn,stu:[],T:f.T,day:f.day,pick:[],from:'',to:'',memo:''};
  if(typeof toast==='function') toast('보강을 신청했어요');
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
  const rows=IMK.rows.slice().sort((a,b)=>(a.day+String(a.start_min).padStart(4,'0')).localeCompare(b.day+String(b.start_min).padStart(4,'0')));
  if(!rows.length) return '<div class="mk-card mk-empty">아직 신청된 보강이 없어요</div>';
  const n=s=>rows.filter(r=>r.status===s).length;
  let h=`<div class="mk-card"><div class="mk-cnt">전체 <b>${rows.length}</b> · 확정 전 <b>${n('wait')}</b> · 확정 <b>${n('ok')}</b> · 완료 <b>${n('done')}</b></div>
    <table class="mk-tb"><thead><tr><th>날짜</th><th>시간</th><th>보강 선생님</th><th>담임 · 반</th><th>학생</th><th>교재 · 진도</th><th>상태</th><th>완료</th></tr></thead><tbody>`;
  rows.forEach(r=>{ const pg=[r.prog_from,r.prog_to].filter(Boolean).join(' ~ ');
    h+=`<tr><td>${imkLbl(r.day)}</td><td>${imkFm(r.start_min)}~${imkFm(r.end_min)}</td><td>${imkEsc(r.teacher)}</td><td>${imkEsc(r.homeroom||'')} · ${imkEsc(banLevel(r.class_name||'')||'')}</td>
      <td>${imkEsc((r.students||[]).map(s=>s.name).join(', '))}</td><td>${imkEsc(r.book||'')}${pg?' · '+imkEsc(pg):''}</td>
      <td><span class="mk-st mk-${r.status}">${IMK_ST[r.status]||''}</span></td>
      <td>${imkCanDecide(r)&&r.status!=='wait'?`<input type="checkbox" class="mk-chk" ${r.status==='done'?'checked':''} onchange="imkSet('${r.id}',this.checked?'done':'ok')">`:(r.status==='done'?'✓':'')}</td></tr>`; });
  return h+'</tbody></table></div>';
}

function imkCss(){
  if(document.getElementById('mk-css')) return;
  const s=document.createElement('style'); s.id='mk-css';
  s.textContent=`.mk{--mp:#6b5fb5;--mp2:#f1eefb;--mi:#26262c;--ms:#5c5c66;--mm:#9a9aa4;--ml:#efeff3;--mbg:#f7f7f9;--mok:#2f7d4a;color:var(--mi);font-size:14px}
.mk-warn{background:#fdecec;color:#a33;border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:13px}
.mk-note{background:#fdf6ea;color:#9a6a2a;border-radius:12px;padding:10px 14px;margin-bottom:12px;font-size:13px}
.mk-bar{display:flex;align-items:center;gap:14px;margin-bottom:14px}
.mk-seg{display:flex;gap:2px;background:#f0f0f4;border-radius:10px;padding:3px}
.mk-seg b{font-weight:400;padding:6px 14px;border-radius:8px;cursor:pointer;color:var(--ms);font-size:13px}
.mk-seg b.mk-on{background:#fff;color:var(--mi);font-weight:700}
.mk-sub{color:var(--mm);font-size:12px}
.mk-card{background:#fff;border-radius:18px;padding:24px;margin-bottom:14px}
.mk-empty{color:var(--mm);text-align:center;padding:48px}
.mk-sel{font:inherit;border:1px solid var(--ml);border-radius:10px;padding:8px 12px;background:#fff;color:var(--mi)}
.mk-sel.mk-w{width:100%}
.mk-head{display:flex;align-items:center;gap:16px;margin-bottom:20px}
.mk-dates{display:flex;gap:2px;flex:1;flex-wrap:wrap}
.mk-head .mk-dates{justify-content:flex-end}
.mk-gap{width:14px}
.mk-dt{width:44px;padding:6px 0;border-radius:10px;text-align:center;cursor:pointer;color:var(--ms)}
.mk-dt small{display:block;font-size:10px;color:var(--mm)}
.mk-dt:hover{background:var(--mbg)}
.mk-dt.mk-on{background:var(--mi);color:#fff}.mk-dt.mk-on small{color:#cfcfd6}
.mk-dt.mk-off{color:#c4c4cc}
.mk-dt i{display:block;width:4px;height:4px;border-radius:50%;margin:3px auto 0}
.mk-dt i.mk-y{background:var(--mp)}
.mk-grid{display:grid}
.mk-gh{text-align:center;padding-bottom:12px;font-size:13px;color:var(--ms)}
.mk-gh b{display:block;font-size:15px;color:var(--mi);margin-top:2px}
.mk-gh small{display:block;font-size:11px;color:var(--mm)}
.mk-gh.mk-on b{color:var(--mp)}
.mk-tc{font-size:11px;color:var(--mm);text-align:right;padding-right:10px;height:28px;transform:translateY(-7px)}
.mk-col{position:relative;margin:0 3px}
.mk-slot{height:28px;border-top:1px solid var(--ml);cursor:pointer;font-size:11px;color:transparent;padding-left:8px;line-height:27px}
.mk-slot.mk-h{border-top-color:transparent}
.mk-slot:hover{background:var(--mp2);color:var(--mp);border-radius:6px}
.mk-slot.mk-x{cursor:default}.mk-slot.mk-x:hover{background:none;color:transparent}
.mk-blk{position:absolute;left:0;right:0;border-radius:8px;padding:5px 9px;font-size:12px;line-height:1.4;overflow:hidden;white-space:nowrap}
.mk-no{background:#f3f3f5;cursor:not-allowed}
.mk-bk{background:var(--mp2);color:var(--mp);cursor:pointer}
.mk-bk b{display:block;overflow:hidden;text-overflow:ellipsis}
.mk-bk span{display:block;color:#8c84c4;font-size:11px}
.mk-bk.mk-done{background:#eef6f0;color:var(--mok)}.mk-bk.mk-done span{color:#7aa98a}
.mk-bk.mk-wait::before{content:'';position:absolute;right:8px;top:9px;width:6px;height:6px;border-radius:50%;background:#e0a15e}
.mk-bk.mk-cur{box-shadow:0 0 0 2px var(--mp) inset}
.mk-key{display:flex;gap:16px;font-size:12px;color:var(--mm);margin-top:16px;padding-left:48px}
.mk-key i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.mk-sp{flex:1}
.mk-sheet{position:fixed;top:110px;right:24px;width:340px;background:#fff;border-radius:18px;box-shadow:0 12px 40px rgba(20,20,40,.12);padding:26px;z-index:50}
.mk-xb{position:absolute;top:18px;right:18px;border:0;background:none;font-size:20px;color:var(--mm);cursor:pointer}
.mk-sheet h3{margin:0 0 4px;font-size:18px}
.mk-when{color:var(--mm);font-size:13px;margin-bottom:18px}
.mk-row{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--ml);font-size:13px;text-align:right}
.mk-row span{color:var(--mm);text-align:left;white-space:nowrap}
.mk-st{display:inline-block;font-size:12px;padding:3px 10px;border-radius:999px;background:var(--mbg);color:var(--ms);font-weight:400}
.mk-st.mk-wait{background:#fdf1e4;color:#b8742f}.mk-st.mk-ok{background:var(--mp2);color:var(--mp)}.mk-st.mk-done{background:#eef6f0;color:var(--mok)}
.mk-btn{width:100%;border:0;border-radius:12px;padding:13px;font:inherit;font-weight:700;cursor:pointer;background:var(--mi);color:#fff;margin-top:18px}
.mk-btn+.mk-btn{margin-top:8px}
.mk-btn.mk-go{background:var(--mok)}
.mk-btn.mk-lt{background:var(--mbg);color:var(--ms);font-weight:400}
.mk-btn:disabled{background:#e4e4e9;cursor:not-allowed}
.mk-btn.mk-inl{width:auto;margin:0;padding:12px 28px}
.mk-form{max-width:760px;margin-left:auto;margin-right:auto}
.mk-q{margin-bottom:26px}
.mk-q h4{margin:0 0 12px;font-size:14px;color:var(--ms);font-weight:400}
.mk-q h4 small{color:var(--mm);font-size:12px}
.mk-chips{display:flex;flex-wrap:wrap;gap:6px}
.mk-chip{border:1px solid var(--ml);border-radius:999px;padding:7px 14px;cursor:pointer;background:#fff}
.mk-chip.mk-on{background:var(--mi);border-color:var(--mi);color:#fff}
.mk-times{display:flex;flex-wrap:wrap;gap:6px}
.mk-tm{width:76px;border:1px solid var(--ml);border-radius:10px;padding:8px 0;text-align:center;cursor:pointer;background:#fff}
.mk-tm:hover{border-color:#cfc8ef}
.mk-tm.mk-on{background:var(--mp);border-color:var(--mp);color:#fff;font-weight:700}
.mk-hint,.mk-mut{font-size:12px;color:var(--mm)}
.mk-hint{margin-top:10px}
.mk-book{color:var(--ms);margin-bottom:10px}.mk-book small{color:var(--mm);margin-left:8px;font-size:12px}
.mk-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mk-in{font:inherit;border:1px solid var(--ml);border-radius:10px;padding:9px 12px;width:100%;box-sizing:border-box}
.mk-sum{display:flex;align-items:center;justify-content:space-between;gap:16px;border-top:1px solid var(--ml);padding-top:20px;color:var(--ms)}
.mk-sum b{color:var(--mi)}
.mk-t{font-weight:700;margin-bottom:4px}
.mk-li{display:flex;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid var(--ml);cursor:pointer}
.mk-li:last-child{border:0}
.mk-d{width:190px;white-space:nowrap;color:var(--ms)}.mk-n{flex:1}
.mk-cnt{color:var(--ms);margin-bottom:14px;font-size:13px}
.mk-tb{width:100%;border-collapse:collapse}
.mk-tb th{font-weight:400;color:var(--mm);font-size:12px;text-align:left;padding:0 8px 12px}
.mk-tb td{padding:13px 8px;border-top:1px solid var(--ml)}
.mk-chk{width:18px;height:18px;accent-color:var(--mok)}`;
  document.head.appendChild(s);
}
