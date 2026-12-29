/* ============================================================================
   실라버스 (학사관리 › 실라버스)

   1단계: 버튼 · 안내 팝업 · '교재 배부가 끝나야 열린다'는 잠금.
   2단계: 학사일정(관리자가 캘린더에서 입력) · 담임별 실라버스 캘린더 · 양식 엑셀 다운로드 · 업로드.
          표 두 개 — sql/syllabus.sql (syl_events · syl_plans). 양식 만들기·읽기는 syllabus-xlsx.js.

   왜 교재 배부를 먼저 묻나
     실라버스 양식의 열 이름(독해·듣기·문법…)과 교재명은 교재리스트에서 가져온다.
     분원이 교재리스트를 안 맞춰 놓은 채 담임이 양식을 받으면 틀린 교재명이 찍힌다.
     그래서 분원 관리자가 ① 교재리스트에서 담임별 교재를 맞추고 ② '교재 배부'를 눌러야
     그 담임에게 실라버스 화면과 업로드가 열린다. (운영자 요청 2026-12-04)

   '열림'의 기준 (운영자 변경 2026-12-04: 전부 → 하나라도)
     그 담임의 교재(활용없음 제외) 중 하나라도 tb_checks.delivered=true.
     예전엔 전부 배부해야 열렸는데, 교재가 한 권이라도 배부되면 열리게 바꿨다.
     따로 표를 만들지 않는다 — 교재리스트의 '학원 배부' 체크를 그대로 읽는다.
     담임별로 따로 판정한다(한 담임이 배부 끝났다고 다른 담임까지 열리지 않음).

   전 계정에 열려 있다(2026-12-04 운영자 결정, SYL_PUBLIC=true). 되돌릴 때는 SYL_PUBLIC=false + app.js 허브 카드에 엄윤경 조건.
   ============================================================================ */
const SYL_PUBLIC = true;
function sylVisible(){
  if(!session) return false;
  if(!SYL_PUBLIC) return session.username==='엄윤경';
  return session.role==='admin' || session.role==='branch' || session.role==='teacher';
}
function sylIsMgr(){ return !!session && (session.role==='admin' || session.role==='branch'); }

/* 담임 한 명의 교재 배부 상태 — 교재리스트(textbook.js)와 같은 계산이라 숫자가 어긋나지 않는다 */
function sylTeacherState(t){
  const s=tbDeliverState(t);
  return {all:s.all, del:s.del, done: s.del>0};
}


/* ── 상태 ─────────────────────────────────────────────────────── */
const SYL={host:null, tab:'cal', tk:'', ci:0, events:[], plans:new Map(), missing:false, mi:0, M:null, brId:'', semId:''};
/* 자주 넣는 학사일정 — 눌러서 이름·종류를 채운다. 기간(몰입·방학·내신)은 끝나는 날까지 넣으면 날마다 한 줄씩 들어가고,
   선생님 양식의 학사일정 칸에 그 날짜마다 같은 글자가 미리 적힌다. */
const SYL_PRESETS=[['몰입 기간','info'],['겨울방학','off'],['쉬는 날','off'],['DT','exam'],['AT','exam'],['모의고사','exam'],['내신 시작','info'],['내신 종료','info'],['Prep Day','info'],['영능 수능모의고사','exam']];
function syPreset(t,k){ el('syEvTitle').value=t; el('syEvKind').value=k; }
const SYL_KIND={off:'방학·공휴일', exam:'시험', info:'안내(개강·몰입 등)'};
const SYL_AREA_BG={'단어':'#FFE8D9','문법':'#E9E3FB','독해':'#DCEBFA','듣기':'#D6F3EA','활용':'#FDF0C9','몰입':'#F1E6F8','CHESS':'#DCEBFA','말하기':'#D6F3EA','쓰기':'#FDF0C9','시험':'#FFE8D9','기타':'#ECEAF3'};
const SYL_GRADE_KO={E5:'초5',E6:'초6',M1:'중1',M2:'중2',M3:'중3'};
const SYL_DOW={MWF:[1,3,5], TT:[2,4], MW:[1,3], WF:[3,5], MWTF:[1,2,3,5], MTWTF:[1,2,3,4,5]};
const SYL_WD=['월','화','수','목','금'];
function sylCanEditEvents(){ return !!session && (session.role==='admin' || session.role==='branch'); }
function sylIso(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function sylD(iso){ return new Date(iso+'T00:00:00'); }

/* 학기 날짜 범위 — 학기는 첫 달 1일이 아니라 '전달 말일'에 시작한다(겨울학기 11/30). 끝은 마지막 달 말일 + 3일(학기말·Prep Day) */
function sylRange(semId){
  const mt=/^sem_(\d{4})_/.exec(semId||''); if(!mt) return null;
  const Y=+mt[1], ms=semesterMonths(semId), m1=ms[0], m3=ms[2];
  const start=new Date(Y,m1-1,0), yEnd=m1>m3?Y+1:Y, end=new Date(yEnd,m3,3);
  const months=[]; let y=start.getFullYear(), m=start.getMonth()+1;
  while(y<end.getFullYear() || (y===end.getFullYear() && m<=end.getMonth()+1)){ months.push({y:y,m:m}); m++; if(m>12){ m=1; y++; } }
  return {start:start, end:end, startISO:sylIso(start), endISO:sylIso(end), months:months};
}
function sylAreaOf(h1){
  h1=String(h1||'');
  if(/단어/.test(h1)) return '단어'; if(/활용/.test(h1)) return '활용'; if(/독해/.test(h1)) return '독해'; if(/듣기/.test(h1)) return '듣기';
  if(/문법|CHESS\+/.test(h1)) return '문법'; if(/SPEAKING|말하기/i.test(h1)) return '말하기'; if(/Portfolio|쓰기/i.test(h1)) return '쓰기';
  if(/TEST|시험/i.test(h1)) return '시험'; if(/CHESS/.test(h1)) return 'CHESS'; if(/몰입/.test(h1)) return '몰입'; return '기타';
}
function sylGroupOf(cn){ const code=banParts(cn).map(banDayCode).find(Boolean)||''; return {code:code, group: code==='MWF'?'MWF':(code==='TT'?'TTH':'ALL')}; }
function sylEventsOn(iso, group){ return SYL.events.filter(e=>e.day===iso && (!group || e.dow==='ALL' || e.dow===group || group==='ALL')); }
function sylNoteOf(iso, group){ return sylEventsOn(iso, group==='ALL'?'ALL':group).filter(e=>e.dow==='ALL'||e.dow===group).map(e=>e.title).join(' / '); }

/* 같은 레벨인데 반마다 문법책이 다른 경우(서수원 Lia PA2(1-3): 화목 초6 = Basic A, 월수금 중1 = Basic B-1).
   교재 목록은 레벨 하나에 하나만 저장돼서 두 권이 다 들어 있고, 예전엔 두 반 모두에 전부(또는 첫 권만) 붙었다.
   문법책 '시리즈'(Workbook·기본편·심화편을 뗀 이름)가 둘 이상이고 그 레벨 반들의 학년 종류 수와 같으면,
   시리즈 이름 순(A < B-1 < B-2)과 학년 순(초5<초6<중1<…)을 짝지어 그 반의 학년에 맞는 시리즈만 붙인다.
   개수가 안 맞으면(같은 학년 반끼리 다른 책 등) 어느 책이 어느 반인지 알 수 없으니 예전처럼 전부 보여준다. */
function sylGrammarSeries(n){ return String(n).replace(/Workbook|WB|워크북|기본편|심화편/gi,' ').replace(/\s+/g,' ').trim(); }   /* 'GRAMMAR MAP Workbook Basic B-1 기본편' 처럼 Workbook 이 가운데 있는 이름도 책 본체와 같은 시리즈로 */
function sylBooksFor(L, grade){
  const all=L.items.filter(i=>!i.none && i.a!=='해설' && i.a!=='스토리북'), gram=all.filter(i=>i.a==='문법');
  /* 교재리스트에서 분원이 '초6용/중1용' 딱지(g)를 붙여 뒀으면 그게 가장 확실하다 — 아래 추정은 딱지가 하나도 없을 때만 */
  if(grade && gram.some(i=>i.g)) return all.filter(i=>i.a!=='문법' || !i.g || i.g===grade).map(i=>[i.a,i.n]);
  const series=[]; gram.forEach(i=>{ const k=sylGrammarSeries(i.n); if(series.indexOf(k)<0) series.push(k); });
  const sk=x=>x.replace(/^\(?NEW\)?\s*/i,'');   /* 'NEW' 가 붙고 안 붙고가 순서를 뒤집지 않게 */
  series.sort((a,b)=>sk(a).localeCompare(sk(b),'en',{numeric:true}));
  const gr=[]; L.classes.forEach(c=>{ const g=banParts(c.cn).map(banGrade).find(Boolean)||''; if(g&&gr.indexOf(g)<0) gr.push(g); });
  const ORD=['E5','E6','M1','M2','M3']; gr.sort((a,b)=>ORD.indexOf(a)-ORD.indexOf(b));
  if(series.length>1 && series.length===gr.length && grade){
    const mine=series[gr.indexOf(grade)];
    return all.filter(i=>i.a!=='문법' || sylGrammarSeries(i.n)===mine).map(i=>[i.a,i.n]);
  }
  return all.map(i=>[i.a,i.n]);
}

/* 담임 한 명 → 양식·화면이 쓰는 반 목록 (교재는 교재리스트에서) */
function sylClassesOf(t){
  const out=[]; const r=SYL.range;
  t.levels.forEach(L=>L.classes.forEach(c=>{
    const g=sylGroupOf(c.cn), parts=banParts(c.cn), grade=parts.map(banGrade).find(Boolean)||'';
    const ace=L.lk.indexOf('|')>=0, lv=L.lk.split('|')[0];
    const label=ace? lv+'('+(L.lk.split('|')[1]==='4'?'4-6':'1-3')+')' : L.lk;
    const set=SYL_DOW[g.code]||[1,2,3,4,5], days=[];
    for(let d=new Date(r.start); d<=r.end; d.setDate(d.getDate()+1)) if(set.indexOf(d.getDay())>=0) days.push(sylIso(d));
    out.push({cn:c.cn, n:c.n, lk:L.lk, track:ace?'ace':'chess', label:label, level:lv, dow:g.code, dowGroup:g.group,
      dowLabel:g.code==='TT'?'TTH':(g.code||'요일미상'), grade:grade, gradeKo:SYL_GRADE_KO[grade]||'', bu:(c.cn.match(/(?:WI|FA|SU|SP)(\d)/)||[])[1]||'',
      books:sylBooksFor(L, grade), days:days});
  }));
  return out;
}

function sylCss(){
  if(document.getElementById('sylCss')) return;
  const s=document.createElement('style'); s.id='sylCss';
  s.textContent=`
  .sy-note{background:var(--brand-soft);border:1.5px solid #cebef4;border-radius:12px;padding:14px 18px;margin:0 0 16px;font-size:14px;line-height:1.75;color:var(--ink)}
  .sy-note b{color:var(--brand)}
  .sy-tbl{width:100%;border-collapse:collapse;font-size:13.5px;background:var(--surface);border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .sy-tbl th{font-size:11.5px;font-weight:600;color:var(--ink-3);text-align:left;padding:9px 12px;background:#faf9fd;border-bottom:1px solid var(--line-2)}
  .sy-tbl td{padding:11px 12px;border-bottom:1px solid var(--line-2)}
  .sy-pill{display:inline-block;border-radius:999px;padding:2px 11px;font-size:12px;font-weight:700}
  .sy-pill.ok{background:#e3f5ec;color:#1f7a53}.sy-pill.no{background:var(--warn-soft);color:#c9761f}
  .sy-lock{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:34px 30px;text-align:center;max-width:560px;margin:30px auto}
  .sy-lock b{font-size:17px}.sy-lock p{color:var(--ink-3);font-size:13.5px;line-height:1.7;margin:10px 0 0}
  .sy-pop li{margin:6px 0}
  .sy-tabs{display:flex;gap:6px;margin:0 0 14px}
  .sy-tab{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:6px 16px;font-size:13px;cursor:pointer;color:var(--ink-3)}
  .sy-tab.on{background:var(--brand);border-color:var(--brand);color:#fff;font-weight:700}
  .sy-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}
  .sy-bar .sp{flex:1}
  .sy-cls{border:1px solid var(--line);background:var(--surface);border-radius:12px;padding:6px 12px;font-size:12.5px;cursor:pointer}
  .sy-cls.on{border-color:var(--brand);background:var(--brand-soft);color:var(--brand);font-weight:700}
  .sy-mnav{display:flex;align-items:center;gap:10px;margin:0 0 8px;font-weight:700;font-size:16px}
  .sy-mnav button{border:1px solid var(--line);background:var(--surface);border-radius:8px;width:30px;height:30px;cursor:pointer}
  .sy-cal{width:100%;border-collapse:separate;border-spacing:6px;table-layout:fixed}
  .sy-cal th{font-size:12px;color:var(--ink-3);font-weight:600;padding:2px}
  .sy-c{background:var(--surface);border:1px solid var(--line-2);border-radius:12px;vertical-align:top;height:112px;padding:6px 7px;cursor:pointer;overflow:hidden}
  .sy-c:hover{border-color:#cebef4}
  .sy-c.off{background:transparent;border-color:transparent;cursor:default}
  .sy-c.dim{background:#faf9fd;color:#b9b6c9}
  .sy-c .dn{font-size:12.5px;font-weight:700;margin-bottom:3px}
  .sy-ev{display:block;font-size:11px;line-height:1.35;border-radius:6px;padding:1px 6px;margin:2px 0;white-space:normal}
  .sy-ev.k-off{background:#fde6ec;color:#c4566f}.sy-ev.k-exam{background:#fff0d9;color:#b36a12}.sy-ev.k-info{background:#e6f0ff;color:#3563b5}
  .sy-pc{display:block;font-size:10.5px;line-height:1.3;border-radius:5px;padding:1px 5px;margin:2px 0;color:#2b2840;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .sy-more{font-size:10.5px;color:var(--ink-3)}
  .sy-form label{display:block;font-size:12px;color:var(--ink-3);margin:10px 0 4px}
  .sy-form input,.sy-form select{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font-size:14px;box-sizing:border-box}
  .sy-evrow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line-2);font-size:13px}
  .sy-evrow .sp{flex:1}`;
  document.head.appendChild(s);
}

/* 관리자가 실라버스 버튼을 누르자마자 뜨는 안내 — 누를 때마다 뜬다(운영자 요청: '그만 보기'는 두지 않음) */
function sylIntroPopup(go){
  openModal(`
    <div class="modal-head"><div><h3>실라버스를 쓰기 전에 확인해 주세요</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body sy-pop" style="font-size:14px;line-height:1.7">
      <p style="margin:0 0 8px">실라버스 양식의 <b>교재명</b>은 <b>교재리스트</b>에서 가져옵니다. 아래 순서로 먼저 끝내 주세요.</p>
      <ol style="padding-left:20px;margin:0">
        <li><b>교재리스트</b>에서 담임별 교재 설정을 끝냅니다. (분원에 맞게 활용·문법·몰입교재 선택)</li>
        <li>담임별로 <b>교재 배부</b> 버튼을 누릅니다.</li>
        <li>그러면 그 담임에게 <b>실라버스 화면</b>이 열리고, <b>엑셀 양식 다운로드 → 작성 → 업로드</b>를 할 수 있습니다.</li>
      </ol>
      <p style="margin:12px 0 0;color:var(--ink-3);font-size:12.5px">교재가 한 권도 배부되지 않은 담임에게는 실라버스 화면과 업로드가 열리지 않습니다.</p>
    </div>
    <div class="modal-foot"><button class="btn" onclick="closeModal()">나중에</button><button class="btn primary" onclick="closeModal();${go}">교재리스트로 가기</button></div>`);
}

/* 어디에 그릴지 — 학사관리 앱은 #content, 통합관리는 wonmuBody(레벨테스트처럼 그 자리에) */
function sylHost(){ return SYL.host||el('content'); }
async function renderSyllabus(){
  try{ await renderSyllabusInner(); }
  catch(e){
    console.error('실라버스 화면 오류', e);
    sylHost().innerHTML='<div class="page-head"><h2>실라버스</h2></div><div class="tb-warn tb-bad" style="margin-top:14px"><b>화면을 불러오지 못했습니다.</b> Ctrl+Shift+R 로 새로고침해 보고, 그래도 안 되면 아래 내용을 알려 주세요.<br><code style="font-size:12px">'+esc(String(e&&e.message||e))+'</code></div>';
  }
}
async function sylLoad(brId, semId){
  SYL.events=[]; SYL.plans=new Map(); SYL.missing=false;
  try{
    const a=await sb.from('syl_events').select('*').eq('semester_id',semId);
    const b=await sb.from('syl_plans').select('*').eq('branch_id',brId).eq('semester_id',semId);
    if(a.error) throw a.error; if(b.error) throw b.error;
    SYL.events=(a.data||[]).filter(e=>!e.branch_id || e.branch_id===brId).map(e=>({id:e.id,branch_id:e.branch_id||null,day:String(e.day).slice(0,10),title:e.title,kind:e.kind||'info',dow:e.dow||'ALL'}));
    (b.data||[]).forEach(p=>SYL.plans.set(p.teacher_key+'|'+p.class_name,p));
    tbPendingChanges(brId, semId).forEach(c=>{ const fk=teacherKey(c.fromTeacher), tk=teacherKey(c.toTeacher), src=SYL.plans.get(fk+'|'+c.className);
      if(src && !SYL.plans.has(tk+'|'+c.className)) SYL.plans.set(tk+'|'+c.className, Object.assign({},src,{teacher_key:tk})); });   // 담임 변경 예약 — 새 담임이 미리 볼 때 이전 담임 실라버스를 보여 줌
  }catch(e){ console.error('실라버스 표 불러오기 실패', e); SYL.missing=true; }
}
async function renderSyllabusInner(){
  tbCss(); sylCss();
  if(session.role==='admin' && !state.tbBranch){ const sw=db.branches.find(b=>/서수원/.test(b.name)); state.tbBranch=(sw||db.branches[0]||{}).id; }
  const brId=tbBranchId(), semId=state.semId;
  if(!SYL.host) crumbs([{label:'실라버스'}]);
  sylHost().innerHTML='<div style="padding:40px;color:var(--ink-3)">불러오는 중…</div>';
  /* 잠금 판정은 항상 서버의 최신 배부 상태로 — 관리자가 다른 컴퓨터에서 방금 배부했을 수 있다 */
  TB.loadedFor=null;
  await tbLoad(brId, semId);
  TB.model = tbBuild(brId, semId);
  await sylLoad(brId, semId);
  SYL.M=TB.model; SYL.brId=brId; SYL.semId=semId; SYL.range=sylRange(semId);
  const t0=new Date(), r=SYL.range;
  SYL.mi=0; if(r){ const k=r.months.findIndex(x=>x.y===t0.getFullYear()&&x.m===t0.getMonth()+1); SYL.mi = k>=0?k:Math.min(1,r.months.length-1); }
  SYL.ci=-1; SYL.sel=''; SYL.tab=(typeof window!=='undefined'&&window.SYL_START_TAB)||'cal'; if(typeof window!=='undefined') window.SYL_START_TAB='';   // 허브 미리보기에서 고른 탭으로 바로 연다
  if(sylIsMgr()) SYL.tk=''; else SYL.tk=teacherKey(session.teacherName||'');
  sylPaint();
  /* 안내 팝업은 이 분원에서 교재 배부를 한 담임이 한 명도 없을 때만 — 이미 설정을 시작했으면 매번 띄우지 않는다(운영자 요청 2026-12-04) */
  if(sylIsMgr() && !SYL.M.teachers.some(t=>sylTeacherState(t).del>0)) sylIntroPopup(SYL.host?"wonmuGo('textbook')":"go('textbook')");
}

function sylHead(){
  const b=getBranch(SYL.brId)||{}, sem=(db.semesters.find(s=>s.id===SYL.semId)||{}).name||'';
  return `<div class="page-head"><div><h2>실라버스</h2><div class="sub">${esc(b.name||'')} · ${esc(sem)}</div></div></div>`;
}
function sylMemo(){
  return `<div class="sy-note"><b>실라버스 양식을 다운받아 작성한 뒤 업로드</b>하면 됩니다.<br>양식의 반 시트와 교재명은 교재리스트에서, 날짜·방학·공휴일은 학사일정에서 자동으로 채워집니다. 교재가 배부된 담임부터 쓸 수 있습니다.</div>`;
}
function sylMissingBanner(){
  return (TB.missing?`<div class="tb-warn tb-bad"><b>교재리스트 표가 아직 만들어지지 않았습니다.</b> Supabase → SQL Editor 에서 <b>sql/textbook_list.sql</b> 을 한 번 실행한 뒤 새로고침해 주세요.</div>`:'')
    + (SYL.missing?`<div class="tb-warn tb-bad"><b>실라버스 표가 아직 만들어지지 않았습니다.</b> Supabase → SQL Editor 에서 <b>sql/syllabus.sql</b> 을 한 번 실행한 뒤 새로고침해 주세요. (그 전에는 학사일정·업로드 저장이 막힙니다)</div>`:'');
}

/* ── 화면 (목업 v25 디자인) ─────────────────────────────────────
   시험 캘린더 = 실라버스에서 시험만 뽑아 보여준다(단어·문인시·CHAT·DT). 담임별 실라버스 = 수업 진도를 캘린더 줄글로. */
const SYL_TYPES=['단어','문인시','CHAT','DT'], SYL_TC={'단어':'c0','문인시':'c1','CHAT':'c2','DT':'c3'};
Object.assign(SYL,{trk:'all', types:{'단어':true,'문인시':true,'CHAT':true,'DT':false}, sel:'', tk:'', ci:-1});
function sylDowL(c){ return c.dow==='MWF'?'월수금':(c.dow==='TT'?'화목':c.dow); }
function sylTrackLabel(c){ return c.label; }
/* 시험 뽑기 — 선생님이 적은 글에서 읽는다. 에이스: 성과 단어범위·활용 단어범위 칸 + '문인시'가 적힌 칸 / 체스: TEST 줄의 Lesson·CHAT·DT·문인시 */
function sylBookOf(c,area){ const l=c.books.filter(b=>b[0]===area && !/Workbook|WB|워크북/.test(b[1])); return (l[0]||c.books.find(b=>b[0]===area)||[0,''])[1]; }
function sylExamsOf(c, day, cols){
  const ex=[], items=[]; day.v.forEach((v,j)=>{ if(v) items.push([String((cols[j]||{}).h1||''),String(v)]); });
  if(c.track==='ace'){
    items.forEach(([h,t])=>{
      if(/성과\s*단어/.test(h)) ex.push({t:'단어',tx:t.replace(/\n/g,' '),bk:sylBookOf(c,'단어')});
      else if(/활용\s*단어/.test(h)) ex.push({t:'단어',tx:'활용 '+t.replace(/\n/g,' '),bk:sylBookOf(c,'활용')});
    });
    const seen={};
    items.forEach(([h,t])=>t.split(/\s*\/\s*|\n/).forEach(seg=>{
      if((seg.indexOf('문인시')>=0 || (seg.indexOf('문법인증시험')>=0 && seg.indexOf('대비')<0)) && !seen[seg]){
        seen[seg]=1; ex.push({t:'문인시',tx:seg.trim(),bk:sylBookOf(c,'문법'),rev:/review|REVIEW|Review|전 /.test(seg)});
      }
    }));
  } else {
    items.forEach(([h,t])=>{
      if(h!=='TEST') return; const tt=t.replace(/\n/g,' '); let m;
      const rl=/Lesson\s*(\d+)/g; while((m=rl.exec(tt))) ex.push({t:'단어',tx:'Lesson '+m[1],bk:c.level});
      const chatEx=n=>{ const lst=(typeof SYL_CHAT!=='undefined'&&SYL_CHAT[c.level])||[], per=(lst.length&&lst[0][0])?2:1, grp=lst.slice((n-1)*per,n*per);
        const e={t:'CHAT',tx:'CHAT '+n,bk:c.level}; if(grp.length){ e.label='CHAT '+n+' · '+grp.map(x=>x[1]).join(' / '); if(per===2) e.sub='Lesson '+grp[0][0]+'~'+grp[grp.length-1][0]; } return e; };
      const rc=/CHAT\s*(\d+)/g; while((m=rc.exec(tt))) ex.push(chatEx(+m[1]));
      /* 올리비아 쌤 표기: 'L13 Vocabulary Test'(= Lesson 13 단어시험) · 'L1 & 2 CHAT'(= 1·2과 CHAT, 번호는 과 2개당 1번).
         예전엔 'Lesson 13' · 'CHAT 1' 꼴만 읽어서 이 표기는 TEST 칸에 있어도 시험 캘린더에 안 떴다. */
      const rv=/\bL\s*(\d+)\s*(?:Vocabulary|Vocab|단어)\s*Test/gi; while((m=rv.exec(tt))) ex.push({t:'단어',tx:'Lesson '+m[1],bk:c.level});
      const rp=/\bL\s*(\d+)\s*&\s*(\d+)\s*CHAT/gi; while((m=rp.exec(tt))) ex.push(chatEx(Math.ceil(+m[2]/2)));
      if(/^\s*DT\s*$/.test(tt)) ex.push({t:'DT',tx:'DT',bk:''});
      const left=tt.replace(/Lesson\s*\d+\s*(단어\s*시험)?|CHAT\s*\d+|\bL\s*\d+\s*(?:&\s*\d+\s*)?(?:Vocabulary|Vocab|단어)?\s*(?:Test|CHAT)/gi,'').replace(/^[\s,&]+|[\s,&]+$/g,'');
      if(left.indexOf('문인시')>=0) ex.push({t:'문인시',tx:left,bk:sylBookOf(c,'문법'),rev:false});
    });
    /* 올리비아 쌤처럼 문법 인증시험을 'CH1 1차 문법인증시험'(문인시 아님)으로, TEST 줄이 아닌 다른 줄에 적은 반도 시험으로 읽는다.
       예전엔 TEST 줄의 '문인시' 글자만 봐서 이런 반은 문인시가 하나도 안 잡혔다. '문법인증시험 대비'는 시험이 아니라 준비 수업이라 뺀다. */
    if(!ex.some(e=>e.t==='DT') && items.some(([h,t])=>/^\s*DT\s*$/.test(t))) ex.push({t:'DT',tx:'DT',bk:''});   /* DT 를 TEST 칸이 아닌 첫 칸에 적은 반 */
    const seenC={};
    items.forEach(([h,t])=>t.split(/\s*\/\s*|\n/).forEach(seg=>{
      const hasT=seg.indexOf('문법인증시험')>=0&&seg.indexOf('대비')<0, hasM=h!=='TEST'&&seg.indexOf('문인시')>=0;
      if((hasT||hasM) && !seenC[seg]){ seenC[seg]=1; ex.push({t:'문인시',tx:seg.trim(),bk:sylBookOf(c,'문법'),rev:/review|REVIEW|Review|전 /.test(seg)}); }
    }));
  }
  return ex;
}
/* ── 문인시 이름 통일: "N차 문인시(Chap 1~2)" · 에이스 Pre-Intermediate 는 Unit ──────────────────
   선생님이 엑셀에 적은 말이 제각각이다('문인시 ①' · '1차 문인시 (Unit 1~2)' · 'CH 4&5 문인시').
   그래서 몇 차인지는 시험 보는 날짜 순서로, 범위(챕터)는 본사 인증시험 현황표(syllabus-cert.js)에서 가져온다.
   목업 v25(syl/build2.py)의 규칙을 그대로 옮긴 것 */
function sylCertSections(c, cols){
  const hd=cols.map(x=>(x.h1||'')+' '+(x.h2||''));
  const names=c.books.filter(b=>b[0]==='문법' && (!/Workbook|WB|워크북/.test(b[1]) || /Starter Grammar Workbook/.test(b[1]))).map(b=>b[1]);
  let out=[];
  names.forEach(n=>{
    if(/Starter Grammar Workbook B-1/.test(n)){ out.push('Starter B-1'); return; }
    const mm=n.trim().match(/GRAMMAR MAP Basic ([AB])\s*$/);
    if(mm){ out.push('Basic(합본) '+mm[1]); return; }
    const m=n.match(/(Pre[ -]?Intermediate|Basic|Intermediate|Advanced) ([AB]-\d)/); if(!m) return;
    const fam=m[1].replace('Pre Intermediate','Pre-Intermediate');
    if(fam==='Basic' && hd.some(h=>/합권|합본/.test(h))) return;
    out.push(fam+' '+m[2]);
  });
  hd.forEach(h=>{ const m=h.match(/Basic ([AB])\b.*(합권|합본)/); if(m) out.push('Basic(합본) '+m[1]); });
  for(let i=0;i<hd.length;i++){ if(/WB|Workbook|워크북/.test(hd[i])) continue; const m=hd[i].match(/G[ -]?map Basic (A|B-\d)\b/i); if(m){ out=[m[1]==='A'?'Basic(합본) A':'Basic '+m[1]]; break; } }
  return out.filter((x,i)=>SYL_CERT[x] && out.indexOf(x)===i);
}
function sylSectionOf(book){
  const b=String(book).toUpperCase(), P=[[/JOY PLUS (\d)/,'JOY PLUS '],[/JOY EARLY START (\d)/,'JOY EARLY START '],[/JOY START (\d)/,'JOY START '],[/JOY (\d)/,'JOY ']];
  for(let i=0;i<P.length;i++){ const m=b.match(P[i][0]); if(m) return P[i][1]+m[1]; }
  return null;
}
function sylChessNums(e){
  const t=e.tx, m=t.match(/^\s*문인시\s*\d\s*-\s*Chapter\s*([\d,\s]+)/);
  let ns=(m?m[1]:t.replace(/\d+\s*차/g,'').replace(/문법인증시험|문인시|Chapter|Ch\.?/gi,'')).match(/\d+/g)||[];   // 'CH1 1차 문법인증시험' 의 '1차'(몇 번째)를 챕터로 읽지 않는다
  if(!m && ns.length===1 && ns[0].length===2) ns=ns[0].split('');
  return ns.map(Number);
}
function sylCertAce(c, cols, tests){
  const secs=sylCertSections(c,cols), groups=[];
  secs.forEach(sec=>SYL_CERT[sec].forEach(g=>{ if(g.cert) groups.push({sec:sec,g:g}); }));
  const exact=groups.length>0 && tests.length===groups.length, set=(e,x)=>{ e.cert=x; };
  if(exact) tests.forEach((e,i)=>set(e,groups[i]));
  /* 선생님이 적은 챕터 제목이 인증표 묶음 이름과 딱 하나만 맞으면 그 묶음을 우선 — 표 순서와 반대로 보는 반도 있다 */
  tests.forEach(e=>{ const cand=groups.filter(x=>x.g.nm.split('·').some(tk=>{ tk=tk.trim(); return tk && e.tx.indexOf(tk)>=0; })); if(cand.length===1) set(e,cand[0]); });
  tests.forEach(e=>{ if(!e.cert) return; const ch=e.cert.g.ch, k=e.cert.sec.indexOf('Pre-Intermediate')===0?'Unit':'Chap';
    e.certRange=k+' '+(ch.length===1?ch[0]:ch[0]+'~'+ch[ch.length-1]); e.certTxt=e.cert.sec+' · '+e.cert.g.nm; });
}
function sylCertChess(c, tests){
  if(typeof SYL_CERTC==='undefined') return;
  const gb=c.books.filter(b=>b[0]==='문법').map(b=>b[1]);
  /* 문인시가 하나도 안 적힌 반(올리비아 쌤 CHESS 반: 문법인증을 '1차 문법인증시험'으로 적음)은 배정할 시험이 없다.
     예전엔 이때 asg[-1] 에 push 하다가 '실라버스 화면을 불러오지 못했습니다(reading push)'로 화면 전체가 죽었다. */
  if(gb.length && tests.length){
    const sec=sylSectionOf(gb[0]);
    if(sec && SYL_CERTC[sec]){
      const reds=SYL_CERTC[sec].filter(x=>x.must), T=tests.map(sylChessNums), asg=tests.map(()=>[]);
      if(/^JOY EARLY START/.test(sec)) T.forEach((ts,i)=>{ asg[i]=reds.filter(x=>ts.indexOf(x.ch)>=0); });   // 의무 단원 3개 중 선생님이 2개를 골라 시험 본다
      else reds.forEach(x=>{ const dist=T.map(ts=>ts.length?Math.min.apply(null,ts.map(t=>Math.abs(x.ch-t))):99); asg[dist.indexOf(Math.min.apply(null,dist))].push(x); });
      tests.forEach((e,i)=>{ if(asg[i].length){ e.certRange='Chap '+asg[i].map(x=>x.ch).join(', '); e.certTxt=asg[i].map(x=>'Ch.'+x.ch+' '+x.nm).join(' · '); } });
    } else if(SYL_CERTC[gb[0].trim()]){
      const nm={}; SYL_CERTC[gb[0].trim()].forEach(x=>{ nm[x.ch]=x.nm; });
      tests.forEach(e=>{ const ns=sylChessNums(e).filter(n=>nm[n]); if(ns.length){ e.certRange='Chap '+ns.join(', '); e.certTxt=ns.map(n=>'Ch.'+n+' '+nm[n]).join(' · '); } });
    }
  }
  tests.forEach(e=>{ if(!e.certRange){ const ns=sylChessNums(e); if(ns.length) e.certRange='Chap '+ns.join(', '); } });
}
/* 한 반의 올린 실라버스 → 날짜별 시험 목록(문인시에 '몇 차(범위)' 이름을 붙임). 올릴 때마다 plan.days 가 새로 만들어지므로 그걸로 캐시를 구분 */
function sylExamsAll(c, plan){
  if(plan._exFor===plan.days && plan._exC===c.cn) return plan._ex;
  const cols=plan.cols||[], days=(plan.days||[]).slice().sort((a,b)=>a.d<b.d?-1:1), map={}, tests=[];
  days.forEach(d=>{ map[d.d]=sylExamsOf(c,d,cols); map[d.d].forEach(e=>{ if(e.t==='문인시' && !e.rev) tests.push(e); }); });
  if(c.track==='ace') sylCertAce(c,cols,tests); else sylCertChess(c,tests);
  tests.forEach((e,i)=>{ e.label=(i+1)+'차 문인시'+(e.certRange?'('+e.certRange+')':''); });
  plan._exFor=plan.days; plan._exC=c.cn; plan._ex=map;
  return map;
}

/* 지금 보고 있는 담임·반들 → [{t,c,plan}] (올린 실라버스가 있는 반만) */
function sylScope(){
  const out=[], teachers=SYL.M.teachers.filter(t=>!SYL.tk||t.key===SYL.tk);
  teachers.forEach(t=>sylClassesOf(t).forEach((c,i)=>{
    if(SYL.trk!=='all' && c.track!==SYL.trk) return;
    if(SYL.tk && SYL.ci>=0 && i!==SYL.ci) return;
    out.push({t:t,c:c,i:i,plan:SYL.plans.get(t.key+'|'+c.cn)||null});
  }));
  return out;
}
function sylExamList(scope){
  const out=[]; scope.forEach(x=>{ if(!x.plan) return; { const mp=sylExamsAll(x.c,x.plan); Object.keys(mp).forEach(dd=>mp[dd].forEach(e=>{ if(SYL.types[e.t] && !e.rev) out.push({d:dd,e:e,c:x.c,t:x.t}); })); } });
  return out;
}
function sylMonthKey(){ const r=SYL.range, m=r.months[SYL.mi]; return m.y+'-'+String(m.m).padStart(2,'0'); }
function sylViewCss(){
  if(document.getElementById('sylCss2')) return;
  const s=document.createElement('style'); s.id='sylCss2';
  s.textContent=`
  .syv{--pri:#6f5fd0;--pri2:#efebff;--mut:#8b88a0;--line:#e8e5f1;--t0:#b5693f;--b0:#ffe8d9;--t1:#6b56b8;--b1:#e9e3fb;--t2:#3b78b0;--b2:#dcebfa;--t3:#7d7a92;--b3:#eceaf3;--hol:#c4566f;--holb:#fde6ec;color:#2b2840}
  .syv{max-width:1320px;margin:0}
  .syv h1{font-size:28px;font-weight:800;letter-spacing:-1px;margin:0}.syv .sv-sub0{font-size:12.5px;color:var(--mut);margin:4px 0 0}
  .syv .sv-hd{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}
  .syv .sv-seg{display:inline-flex;background:#fff;border:1px solid var(--line);border-radius:999px;padding:3px}
  .syv .sv-seg button{border:0;background:none;padding:6px 18px;border-radius:999px;font:inherit;color:var(--mut);cursor:pointer}.syv .sv-seg button.on{background:var(--pri);color:#fff}
  .syv .sv-tabs{display:flex;gap:22px;border-bottom:1px solid var(--line);margin-bottom:14px}
  .syv .sv-tabs button{border:0;background:none;padding:8px 2px;font:inherit;font-weight:600;color:var(--mut);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}
  .syv .sv-tabs button.on{color:var(--pri);border-color:var(--pri)}
  .syv .sv-stats{display:flex;gap:10px;margin:4px 0 16px}.syv .sv-stats>div{flex:1;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px;text-align:center}
  .syv .sv-stats b{font-size:26px;font-weight:300;display:block;line-height:1.15}.syv .sv-stats span{font-size:12px;color:var(--mut)}
  .syv .sv-stats .c0 b{color:var(--t0)}.syv .sv-stats .c1 b{color:var(--t1)}.syv .sv-stats .c2 b{color:var(--t2)}
  .syv .sv-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
  .syv select{font:inherit;padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;color:#2b2840}
  .syv .sv-chip{border:1px solid var(--line);background:#fff;border-radius:999px;padding:5px 14px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--mut)}
  .syv .sv-chip.on{font-weight:600}
  .syv .sv-chip.on.c0{background:var(--b0);color:var(--t0);border-color:#f6cdb3}.syv .sv-chip.on.c1{background:var(--b1);color:var(--t1);border-color:#d3c9f3}.syv .sv-chip.on.c2{background:var(--b2);color:var(--t2);border-color:#bcd9f2}.syv .sv-chip.on.c3{background:var(--b3);color:var(--t3);border-color:#d9d6e6}
  .syv .sv-chip.pri{background:var(--pri);color:#fff;border-color:var(--pri);font-weight:700}
  .syv .sv-mn{display:flex;align-items:center;gap:6px;margin-left:auto}.syv .sv-mn button{border:1px solid var(--line);background:#fff;border-radius:999px;width:32px;height:32px;cursor:pointer;font:inherit}.syv .sv-mn b{min-width:92px;text-align:center}
  .syv .sv-mh{font-size:48px;font-weight:200;letter-spacing:-2px;margin:0 0 6px 2px}.syv .sv-mh small{font-size:14px;letter-spacing:3px;font-weight:500;color:var(--mut);margin-left:8px}
  .syv .sv-lay{display:grid;grid-template-columns:minmax(0,1fr) 380px;column-gap:14px;align-items:stretch}
  .syv .sv-dows{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  .syv .sv-cal{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  .syv .sv-pw{position:relative;min-height:340px}
  .syv .sv-pw .sv-panel{position:absolute;inset:0}
  .syv .sv-dow{text-align:center;font-size:12px;font-weight:700;color:var(--mut);padding:4px 0;letter-spacing:2px}
  .syv .sv-d{height:136px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:9px 10px;cursor:pointer;overflow:hidden}
  .syv .sv-d:hover{border-color:var(--pri)}.syv .sv-d.sel{border-color:var(--pri);box-shadow:0 0 0 2px var(--pri2)}
  .syv .sv-d.out{background:transparent;border-style:dashed;cursor:default;opacity:.4}.syv .sv-d.dim{background:#fbfaff}
  .syv .sv-dn{font-size:20px;font-weight:300;color:#3b3752}
  .syv .sv-hol{font-size:11px;color:var(--hol);background:var(--holb);border-radius:999px;padding:1px 8px;margin:4px 3px 0 0;display:inline-block}
  .syv .sv-hol.imm{background:#d6f3ea;color:#1f7a63}.syv .sv-hol.ex{background:#fff0d9;color:#b36a12}
  .syv .sv-dots{display:flex;flex-direction:column;gap:3px;margin-top:8px}
  .syv .sv-dl{font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px}.syv .sv-dl i{width:9px;height:9px;border-radius:50%;flex:none}
  .syv .sv-dl.c0{color:var(--t0)}.syv .sv-dl.c1{color:var(--t1)}.syv .sv-dl.c2{color:var(--t2)}.syv .sv-dl.c3{color:var(--t3)}
  .syv .sv-dl i.c0{background:#f2b48d}.syv .sv-dl i.c1{background:#a898e8}.syv .sv-dl i.c2{background:#86b8e6}.syv .sv-dl i.c3{background:#c9c6d9}
  .syv .sv-panel{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;overflow:auto;box-sizing:border-box}
  .syv .sv-panel h3{margin:0 0 10px;font-size:17px;font-weight:800}
  .syv .sv-acad{background:#f6f3ff;border:1px solid #e1d9fa;border-radius:12px;padding:10px 12px;margin-bottom:12px}
  .syv .sv-pre{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 8px}
  .syv .sv-acad h4{margin:0 0 8px;font-size:13px;color:var(--pri)}.syv .sv-acad h4 small{color:var(--mut);font-weight:500;margin-left:6px}
  .syv .sv-acad select,.syv .sv-acad input{width:100%;margin:0 0 6px;padding:8px 11px;border:1px solid var(--line);border-radius:10px;font:inherit;box-sizing:border-box;background:#fff}
  .syv .sv-acad .sv-row{display:flex;gap:6px}.syv .sv-acad .sv-row>*{flex:1}
  .syv .sv-act{background:#f6f3ff;border:1px solid #e1d9fa;border-radius:12px;padding:10px 12px;margin-top:12px}
  .syv .sv-act h4{margin:12px 0 6px;font-size:13px;color:var(--pri)}
  .syv .sv-act select,.syv .sv-act textarea{width:100%;margin:0 0 6px;padding:7px 10px;border:1px solid var(--line);border-radius:10px;font:inherit;box-sizing:border-box;background:#fff}
  .syv .sv-f label{display:block;font-size:11.5px;color:var(--mut);margin-bottom:2px}
  .syv .sv-btnp{width:100%;border:0;background:var(--pri);color:#fff;border-radius:999px;padding:10px;font:inherit;font-weight:700;cursor:pointer}
  .syv .sv-evr{display:flex;align-items:center;gap:6px;font-size:12.5px;padding:3px 0}.syv .sv-evr .sp{flex:1}.syv .sv-evr button{border:0;background:none;color:var(--mut);cursor:pointer}
  .syv .sv-sec{margin-top:12px;font-weight:700;font-size:12.5px}.syv .sv-sec.c0{color:var(--t0)}.syv .sv-sec.c1{color:var(--t1)}.syv .sv-sec.c2{color:var(--t2)}.syv .sv-sec.c3{color:var(--t3)}
  .syv .sv-e{padding:9px 0;border-top:1px solid var(--line)}
  .syv .sv-tt{white-space:nowrap;font-size:11.5px;font-weight:600;border-radius:999px;padding:1px 9px;margin-right:6px}
  .syv .sv-tt.c0{background:var(--b0);color:var(--t0)}.syv .sv-tt.c1{background:var(--b1);color:var(--t1)}.syv .sv-tt.c2{background:var(--b2);color:var(--t2)}.syv .sv-tt.c3{background:var(--b3);color:var(--t3)}
  .syv .sv-cl{font-size:12px;color:var(--mut)}.syv .sv-empty{color:var(--mut);font-size:13px;padding:6px 0}
  .syv .sv-sm{font-size:22px;font-weight:800;margin:18px 0 8px;letter-spacing:-.5px}.syv .sv-sm small{font-size:12px;color:var(--mut);margin-left:6px;font-weight:600}
  .syv .sv-sr{display:flex;gap:14px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin-bottom:6px;align-items:flex-start}
  .syv .sv-sd{flex:none;width:44px;text-align:center}.syv .sv-sd b{display:block;font-size:22px;font-weight:300;line-height:1.1}.syv .sv-sd span{font-size:11px;color:var(--mut)}
  .syv .sv-sb{flex:1;min-width:0}.syv .sv-its{display:flex;flex-wrap:wrap;gap:4px 14px}.syv .sv-it{font-size:13px}
  .syv .sv-it em{font-style:normal;font-size:11px;font-weight:600;border-radius:999px;padding:0 8px;margin-right:6px}
  .syv .sv-note{font-size:12px;color:var(--mut);margin-top:10px}
    .syv .sv-d.no{background:#fcfbff;cursor:default;opacity:.55}
  .syv .sv-xs{float:right;display:flex;gap:3px}.syv .sv-xs i{font-style:normal;font-size:10px;font-weight:700;border-radius:999px;padding:0 7px}
  .syv .sv-xs i.c1{background:var(--b1);color:var(--t1)}.syv .sv-xs i.c2{background:var(--b2);color:var(--t2)}.syv .sv-xs i.c3{background:var(--b3);color:var(--t3)}
  .syv .sv-si{display:flex;gap:5px;align-items:baseline;font-size:11.5px;line-height:1.35;margin-top:4px}
  .syv .sv-si em,.syv .sv-ri em{flex:none;font-style:normal;font-size:10px;font-weight:700;border-radius:999px;padding:0 6px}
  .syv .sv-si span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .syv em.k0{background:#ffe8d9;color:#b5693f}.syv em.k1{background:#dcebfa;color:#3b78b0}.syv em.k2{background:#d6f3ea;color:#1f7a63}.syv em.k3{background:#fdf0c9;color:#9a7416}.syv em.k4{background:#f1e6f8;color:#8a52ad}
  .syv .sv-more{font-size:10.5px;color:var(--mut);margin-top:3px}
  .syv .sv-ri{display:flex;gap:8px;align-items:baseline;padding:7px 0;border-top:1px solid var(--line);font-size:13px}.syv .sv-ri em{font-size:11px;padding:1px 9px;min-width:54px;text-align:center}.syv .sv-ri b{font-weight:600;white-space:pre-line}
  .syv .sv-cls{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
  .syv .sv-cls button{border:1px solid var(--line);background:#fff;border-radius:14px;padding:8px 14px;font:inherit;text-align:left;cursor:pointer;color:#2b2840}
  .syv .sv-cls button b{display:block;font-size:13px}.syv .sv-cls button span{font-size:11.5px;color:var(--mut)}
  .syv .sv-cls button.on{border-color:var(--pri);background:var(--pri2)}
  .syv .sv-bk{display:flex;flex-wrap:wrap;gap:6px 16px;margin:0 0 14px;font-size:12.5px}.syv .sv-bk em{font-style:normal;font-size:11px;font-weight:700;border-radius:999px;padding:1px 9px;margin-right:6px}
  .syv .sv-panel0{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
  .syv .sv-cg{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
  .syv .sv-cb{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px}.syv .sv-cb h4{margin:0 0 8px;font-size:14px}
  .syv .sv-gr{display:flex;gap:8px;align-items:baseline;padding:4px 0;font-size:12.5px}
  .syv .sv-k{flex:none;font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 9px}.syv .sv-k.y{background:var(--b1);color:var(--t1)}.syv .sv-k.n{background:#fdf0c9;color:#9a7416}
  /* 수정 모드(2026-12-07) — 사이트 보라 톤만 쓰고 이모지는 안 쓴다 */
  .syv .sv-eb{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
  .syv .sv-eb h4{margin:0 0 6px;font-size:13px;color:var(--pri)}.syv .sv-eb .sv-help{font-size:12px;color:var(--mut);margin-bottom:8px}
  .syv .sv-sec2{font-size:12px;font-weight:700;color:var(--mut);margin:12px 0 6px}
  .syv .sv-ck{border:1px solid var(--line);border-radius:12px;padding:8px 10px;margin-bottom:6px;font-size:12.5px;background:#fff}
  .syv .sv-ckh{display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px}.syv .sv-ckn{font-weight:700;margin-bottom:4px;word-break:keep-all}
  .syv .sv-ck textarea{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:6px 8px;font:inherit;font-size:12.5px;resize:vertical;background:#fff;min-height:32px}
  .syv .sv-ck.on{border-color:var(--pri);background:var(--pri2)}.syv .sv-ck b{font-weight:700;min-width:70px}.syv .sv-ck .v{color:var(--mut);font-size:11.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .syv .sv-ck em{flex:none;font-style:normal;font-size:10px;font-weight:700;border-radius:999px;padding:0 8px}
  .syv .sv-chk{width:16px;height:16px;border:1.5px solid #c9c3e3;border-radius:5px;flex:none;position:relative;background:#fff}
  .syv .sv-ck.on .sv-chk{background:var(--pri);border-color:var(--pri)}.syv .sv-ck.on .sv-chk:after{content:"";position:absolute;left:4px;top:0;width:4px;height:9px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
  .syv .sv-step{display:flex;align-items:center;gap:8px}.syv .sv-step button{width:30px;height:30px;border-radius:999px;border:1px solid var(--line);background:#fff;cursor:pointer;font:inherit}
  .syv .sv-step b{min-width:34px;text-align:center;font-size:16px}
  .syv .sv-dirs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}.syv .sv-dirs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:9px;font:inherit;font-size:13px;color:var(--mut);cursor:pointer}
  .syv .sv-dirs button.go{background:var(--pri);color:#fff;border-color:var(--pri);font-weight:700}
  .syv .sv-sum{background:var(--pri2);border-radius:12px;padding:9px 12px;margin-top:10px;font-size:12.5px;font-weight:700;color:var(--pri)}.syv .sv-sum small{display:block;font-weight:400;color:var(--mut)}
  .syv .sv-si[draggable=true],.syv .sv-ri[draggable=true]{cursor:grab}.syv .sv-d.dropok{border:2px dashed var(--pri);background:#faf8ff}
  .syv .sv-si.chg{background:#f6f3ff;border-radius:6px}
@media(max-width:860px){.syv .sv-lay{grid-template-columns:1fr}.syv .sv-pw .sv-panel{position:static}.syv .sv-dows0{display:none}.syv .sv-cal,.syv .sv-dows{grid-template-columns:1fr 1fr}.syv .sv-dow{display:none}.syv .sv-stats{flex-wrap:wrap}.syv .sv-stats>div{flex:1 1 30%}}`;
  document.head.appendChild(s);
}
const SYL_IT_BG={'단어':'#ffe8d9;color:#b5693f','활용':'#fdf0c9;color:#9a7416','독해':'#dcebfa;color:#3b78b0','듣기':'#d6f3ea;color:#1f7a63','문법':'#e9e3fb;color:#6b56b8','말하기':'#d6f3ea;color:#1f7a63','쓰기':'#fdf0c9;color:#9a7416','CHESS':'#dcebfa;color:#3b78b0','몰입':'#f1e6f8;color:#8a52ad','시험':'#ffe8d9;color:#b5693f','기타':'#eceaf3;color:#7d7a92'};

function sylPaint(){
  sylViewCss();
  const mgr=sylIsMgr(); let h=sylMissingBanner();
  if(!SYL.range){ sylHost().innerHTML=h+emptyState('학기를 읽지 못했습니다','학기 id 가 sem_연도_계절 모양이 아니면 날짜를 만들 수 없습니다.'); return; }
  const b=getBranch(SYL.brId)||{}, sem=(db.semesters.find(s=>s.id===SYL.semId)||{}).name||'';
  const tabs=[['cal','시험 캘린더'],['syl','담임별 실라버스'],['cert','문법 인증 범위'],['imm','몰입시간표'],['imk','몰입보강일정']];
  h+=`<div class="syv"><div class="sv-hd"><div><h1>시험·실라버스 캘린더</h1><div class="sv-sub0">${esc(b.name||'')} · ${esc(sem)}</div></div>
    <div class="sv-seg">${[['all','전체'],['ace','ACE'],['chess','CHESS']].map(x=>`<button class="${SYL.trk===x[0]?'on':''}" onclick="SYL.trk='${x[0]}';SYL.ci=-1;sylPaint()">${x[1]}</button>`).join('')}</div></div>
    <div class="sv-tabs">${tabs.map(x=>`<button class="${SYL.tab===x[0]?'on':''}" onclick="SYL.tab='${x[0]}';${x[0]==='cal'?'SYL.ci=-1;':''}sylPaint()">${x[1]}</button>`).join('')}</div>`;
  /* 담임 자기 화면은 잠금이 먼저 — 교재가 한 권도 배부 안 됐으면 막는다 */
  if(!mgr){ const t=SYL.M.teachers.find(x=>x.key===SYL.tk);
    if(!t){ sylHost().innerHTML=h+emptyState('이번 학기 담당 반이 없습니다','전체명단이 올라오면 내 실라버스가 열립니다.')+'</div>'; return; }
    const s=sylTeacherState(t);
    if(!s.done){ sylHost().innerHTML=h+`<div class="sy-lock"><b>아직 열리지 않았어요</b><p>분원 관리자가 <b>교재 배부</b>를 하면(한 권이라도) 실라버스 화면이 열리고 양식 업로드도 할 수 있습니다.<br>(지금 ${s.del} / ${s.all}권 배부됨)</p></div></div>`; return; } }
  if(SYL.tab==='cert') h+=sylPaneCert();
  else if(SYL.tab==='imk') h+=(typeof sylPaneImk==='function'?sylPaneImk():'<div class="sv-empty">몰입보강 파일을 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 해 주세요.</div>');
  else if(SYL.tab==='imm') h+=(typeof sylPaneImm==='function'?sylPaneImm():'<div class="sv-empty">몰입시간표 파일을 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 해 주세요.</div>');
  else { if(SYL.tab==='syl') sylSylPick(); /* 수정 버튼이 '지금 보는 반'을 알아야 해서 오른쪽 내용을 먼저 만든다 */ const pane=SYL.tab==='syl'?sylPaneSyl():sylPaneCal(); h+=sylTools()+pane; }
  h+='</div>';
  sylHost().innerHTML=h;
}
/* 담임별 실라버스는 한 반씩 본다 — 담임·반이 안 골라져 있으면 올려 둔 실라버스가 있는 첫 반으로 */
function sylSylPick(){
  const M=SYL.M, okC=(t,c)=>SYL.trk==='all'||c.track===SYL.trk;
  let t=M.teachers.find(x=>x.key===SYL.tk);
  if(!t){ t=M.teachers.find(x=>sylClassesOf(x).some(c=>okC(x,c)&&SYL.plans.get(x.key+'|'+c.cn))) || M.teachers.find(x=>sylClassesOf(x).some(c=>okC(x,c))) || M.teachers[0]; if(t) SYL.tk=t.key; }
  if(!t) return;
  const cl=sylClassesOf(t).map((c,i)=>({c:c,i:i})).filter(x=>okC(t,x.c));
  if(!cl.some(x=>x.i===SYL.ci)){ const f=cl.find(x=>SYL.plans.get(t.key+'|'+x.c.cn))||cl[0]; SYL.ci=f?f.i:-1; }
}
function sylTools(){
  const mgr=sylIsMgr(), M=SYL.M; let h='<div class="sv-tools">';
  if(session.role==='admin' && db.branches.length>1) h+=`<select onchange="state.tbBranch=this.value;SYL.tk='';SYL.ci=-1;renderSyllabus()">${db.branches.map(b=>`<option value="${esc(b.id)}" ${b.id===SYL.brId?'selected':''}>${esc(b.name)}</option>`).join('')}</select>`;
  if(mgr) h+=`<select onchange="SYL.tk=this.value;SYL.ci=-1;sylPaint()">${SYL.tab==='syl'?'':'<option value="">담임 전체</option>'}${M.teachers.map(t=>`<option value="${esc(t.key)}" ${t.key===SYL.tk?'selected':''}>${esc(t.name)}</option>`).join('')}</select>`;
  const t=M.teachers.find(x=>x.key===SYL.tk);
  if(t && SYL.tab==='cal'){ const cl=sylClassesOf(t); h+=`<select onchange="SYL.ci=+this.value;sylPaint()"><option value="-1">반 전체</option>${cl.map((c,i)=>`<option value="${i}" ${i===SYL.ci?'selected':''}>${esc(c.dowLabel+' · '+c.label+(c.gradeKo?' · '+c.gradeKo:''))}</option>`).join('')}</select>`; }
  if(SYL.tab==='cal') SYL_TYPES.forEach(k=>{ h+=`<button class="sv-chip ${SYL.types[k]?'on '+SYL_TC[k]:''}" onclick="SYL.types['${k}']=!SYL.types['${k}'];sylPaint()">${k}</button>`; });
  /* 버튼은 항상 보인다. 담임 전체 상태에서는 어느 담임 양식인지 정할 수 없어서 누르면 담임부터 고르라고 알려 준다 */
  const tk=t?esc(t.key).replace(/'/g,''):'';
  h+=`<button class="sv-chip" onclick="${t?`sylDownload('${tk}')`:`toast('위에서 담임을 먼저 골라 주세요','err')`}">실라버스 양식 다운로드</button>`
    +`<button class="sv-chip pri" onclick="${t?`document.getElementById('syFile').click()`:`toast('위에서 담임을 먼저 골라 주세요','err')`}">작성한 양식 올리기</button>`
    +(t?`<input type="file" id="syFile" accept=".xlsx" style="display:none" onchange="sylUpload(this,'${tk}')">`:'');
  if(SYL.tab==='syl' && sylCanEditPlan()) h+=`<button class="sv-chip ${SYL.editMode?'pri':''}" onclick="SYL.editMode=!SYL.editMode;SYL.edit=false;SYL.selCols=[];SYL.shN=1;SYL.textEdit='';sylPaint()">${SYL.editMode?'수정 끝내기':'수정'}</button>`;
  if(mgr && /^sem_2026_winter$/.test(SYL.semId) && SYL.brId==='br_seosuwon') h+=`<button class="sv-chip" onclick="sylSeed()">서수원 겨울 실라버스 불러오기</button>`;
  const r=SYL.range, mo=r.months[SYL.mi];
  h+=`<div class="sv-mn"><button onclick="SYL.mi=Math.max(0,SYL.mi-1);sylPaint()">‹</button><b>${mo.m}월 · ${mo.y}</b><button onclick="SYL.mi=Math.min(${r.months.length-1},SYL.mi+1);sylPaint()">›</button></div></div>`;
  return h;
}
/* 달 격자 + 오른쪽 상세 — 상세 박스는 날짜 칸이 놓인 줄(요일 머리글 아래)과 같은 위·아래에 맞춘다(운영자 요청).
   칸이 높이를 정하고 상세는 그 안에서 스크롤한다(position:absolute) — 안 그러면 내용이 길 때 상세가 칸보다 길어진다. */
function sylGrid(cell, panel){
  const r=SYL.range, mo=r.months[SYL.mi], first=new Date(mo.y,mo.m-1,1), last=new Date(mo.y,mo.m,0);
  const mon=new Date(first); mon.setDate(first.getDate()-((first.getDay()+6)%7));
  let cells='';
  for(let w=new Date(mon); w<=last; w.setDate(w.getDate()+7)){
    let row='', any=false;
    for(let k=0;k<5;k++){
      const d=new Date(w); d.setDate(w.getDate()+k); const iso=sylIso(d);
      const inR=d.getMonth()===mo.m-1 && iso>=r.startISO && iso<=r.endISO;
      if(!inR){ row+='<div class="sv-d out"></div>'; continue; }
      any=true; const c=cell(iso)||{};
      row+=`<div class="sv-d ${c.cls||''} ${SYL.sel===iso?'sel':''}" ${(SYL.editMode&&SYL.tab==='syl')?`ondragover="event.preventDefault();this.classList.add('dropok')" ondragleave="this.classList.remove('dropok')" ondrop="sylDrop(event,'${iso}')"`:''} onclick="SYL.sel='${iso}';SYL.addOpen=false;SYL.edit=false;sylPaint()"><div class="sv-dn">${d.getDate()}</div>${c.html||''}</div>`;
    }
    if(any) cells+=row;
  }
  return `<div class="sv-mh">${mo.m}월<small>${mo.y}</small></div><div class="sv-lay"><div class="sv-dows">${SYL_WD.map(x=>`<div class="sv-dow">${x}</div>`).join('')}</div><div class="sv-dows0"></div><div class="sv-cal">${cells}</div><div class="sv-pw"><div class="sv-panel">${panel}</div></div></div>`;
}
function sylHolPills(iso, group){
  return sylEventsOn(iso, group||null).filter(e=>!group||e.dow==='ALL'||e.dow===group)
    .map(e=>`<span class="sv-hol ${e.kind==='info'?'imm':(e.kind==='exam'?'ex':'')}" title="${esc(e.title)}">${esc(e.title)}</span>`).join('');
}
function sylPaneCal(){
  const scope=sylScope(), list=sylExamList(scope), mk=sylMonthKey(), byDay={};
  list.forEach(x=>(byDay[x.d]=byDay[x.d]||[]).push(x));
  const inM=list.filter(x=>x.d.slice(0,7)===mk), days=new Set(inM.map(x=>x.d)).size, cnt=k=>inM.filter(x=>x.e.t===k).length;
  const noPlan=scope.filter(x=>!x.plan).length;
  let h=`<div class="sv-stats"><div><b>${inM.length}</b><span>이번 달 시험</span></div><div><b>${days}</b><span>시험 있는 날</span></div><div class="c1"><b>${cnt('문인시')}</b><span>문인시</span></div><div class="c2"><b>${cnt('CHAT')}</b><span>CHAT</span></div><div class="c0"><b>${cnt('단어')}</b><span>단어</span></div></div>`;
  h+=sylGrid(iso=>{
    const ex=byDay[iso]||[], g={}; ex.forEach(x=>g[x.e.t]=(g[x.e.t]||0)+1);
    const dots=SYL_TYPES.filter(k=>g[k]).map(k=>`<span class="sv-dl ${SYL_TC[k]}"><i class="${SYL_TC[k]}"></i>${k} ${g[k]}건</span>`).join('');
    return {html:sylHolPills(iso,null)+(dots?`<div class="sv-dots">${dots}</div>`:'')};
  }, sylPanel(byDay));
  h+=`<div class="sv-note">${scope.length&&noPlan?`※ 실라버스를 아직 올리지 않은 반 ${noPlan}개는 시험이 안 나옵니다. 담임이 양식을 올리면 같은 화면에 들어가요.`:(scope.length?'':'※ 이번 학기 반이 없습니다.')}</div>`;
  return h;
}
/* 학사일정 입력칸 — 본사·분원 관리자만(담임은 못 봄·못 고침) */
function sylAcadBox(iso){
  if(!sylCanEditEvents()) return '';
  const isAdmin=session.role==='admin', list=sylEventsOn(iso,null);
  /* 입력칸은 '학사일정 추가'를 눌렀을 때만 펼친다 — 날짜만 보고 싶을 때 계속 떠 있어서 거슬린다는 운영자 요청 */
  const rows=list.map(e=>{ const mine=isAdmin||e.branch_id===SYL.brId; return `<div class="sv-evr"><span class="sv-hol ${e.kind==='info'?'imm':(e.kind==='exam'?'ex':'')}" style="margin:0">${esc(e.title)}</span><small class="sv-cl">${e.dow==='ALL'?'전체':(e.dow==='MWF'?'월수금':'화목')} · ${e.branch_id?'이 분원':'본사 공통'}</small><span class="sp"></span>${mine?`<button onclick="sylEvDel('${e.id}')">✕</button>`:'🔒'}</div>`; }).join('');
  if(!SYL.addOpen) return `<div style="margin-bottom:10px">${rows}<button class="sv-chip" style="margin-top:4px" onclick="SYL.addOpen=true;sylPaint()">+ 학사일정 추가</button> <button class="sv-chip" style="margin-top:4px" onclick="sylEvManage()">등록한 일정 관리·삭제</button></div>`;
  return `<div class="sv-acad"><h4>학사일정 추가 <small>관리자만 수정 · 담임은 못 고쳐요</small></h4>
    ${rows}
    <div class="sv-pre">${SYL_PRESETS.map(x=>`<button class="sv-chip" onclick="syPreset('${x[0]}','${x[1]}')">${x[0]}</button>`).join('')}</div>
    <select id="syEvKind">${Object.keys(SYL_KIND).map(k=>`<option value="${k}">${SYL_KIND[k]}</option>`).join('')}</select>
    <input id="syEvTitle" placeholder="일정 이름 (예: 몰입 시작 · 설날 대체 공휴일)">
    <div class="sv-row"><select id="syEvDow"><option value="ALL">전체 요일반</option><option value="MWF">월수금반만</option><option value="TTH">화목반만</option></select>
    ${isAdmin?`<select id="syEvScope"><option value="all">전 분원 공통</option><option value="br">이 분원만</option></select>`:''}</div>
    <div class="sv-row"><label style="font-size:12px;color:#8b88a0">끝나는 날(기간일 때만) <input type="date" id="syEvEnd" style="margin-left:4px"></label></div>
    <button class="sv-btnp" onclick="sylEvAdd('${iso}')">이 일정 추가</button>
    <button class="sv-chip" style="margin-top:6px;width:100%" onclick="SYL.addOpen=false;sylPaint()">닫기</button></div>`;
}
function sylPanel(byDay){
  const iso=SYL.sel, canEdit=sylCanEditEvents();
  if(!iso) return `<h3>날짜를 눌러 보세요</h3><div class="sv-empty">${canEdit?'학사일정(방학·공휴일·몰입·시험)을 추가하거나 ':''}그날의 시험을 확인할 수 있어요.</div>${canEdit&&SYL.events.length?`<button class="sv-chip" onclick="sylEvManage()">등록한 일정 관리·삭제</button>`:''}${canEdit&&!SYL.events.length&&/^sem_2026_winter$/.test(SYL.semId)?`<button class="sv-btnp" onclick="sylSeedWinter()">2026 겨울학기 기본 일정 넣기</button>`:''}`;
  const d=sylD(iso);
  let h=`<h3>${d.getMonth()+1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) 시험</h3>`;
  if(canEdit) h+=sylAcadBox(iso);
  else { const pills=sylHolPills(iso,null); if(pills) h+=`<div style="margin-bottom:8px">${pills}</div>`; }
  const ex=(byDay[iso]||[]);
  if(!ex.length) h+='<div class="sv-empty">이 날 시험이 없습니다.</div>';
  SYL_TYPES.forEach(k=>{
    const g=ex.filter(x=>x.e.t===k); if(!g.length) return;
    h+=`<div class="sv-sec ${SYL_TC[k]}">${k} · ${g.length}건${(k==='문인시'||k==='CHAT')?' · 응시 '+g.reduce((n,x)=>n+(x.c.n||0),0)+'명':''}</div>`;
    g.forEach(x=>{ h+=`<div class="sv-e"><span class="sv-tt ${SYL_TC[k]}">${k}</span><b>${esc(x.e.label||(k==='문인시'?'문인시':x.e.tx))}</b>${x.e.certTxt?`<div class="sv-cl">${esc(x.e.certTxt)}</div>`:''}<div class="sv-cl">${esc(x.c.label)} ${esc(sylDowL(x.c))} · ${esc(x.t.name)}${(k==='문인시'||k==='CHAT')?' · '+(x.c.n||0)+'명':''}</div>${x.e.sub?`<div class="sv-cl">${esc(x.e.sub)}</div>`:(x.e.bk&&k!=='CHAT'?`<div class="sv-cl">${esc(x.e.bk)}</div>`:'')}</div>`; });
  });
  return h;
}
/* 담임별 실라버스 — 한 반의 수업 진도를 달력으로. 날짜 칸에 과목별 한 줄, 누르면 오른쪽에 그날 전체 */
function sylStrip(v){ return String(v).split(/\s*\/\s*|\n/).filter(x=>!(/문인시|문법인증시험/.test(x)&&!/대비/.test(x))).join(' · ').trim(); }
function sylPaneSyl(){
  const M=SYL.M, t=M.teachers.find(x=>x.key===SYL.tk);
  if(!t) return `<div class="sv-panel0"><div class="sv-empty">이번 학기 담당 반이 없습니다.</div></div>`;
  const cl=sylClassesOf(t).map((c,i)=>({c:c,i:i})).filter(x=>SYL.trk==='all'||x.c.track===SYL.trk);
  if(!cl.length) return `<div class="sv-panel0"><div class="sv-empty">이 담임은 ${SYL.trk==='ace'?'ACE':'CHESS'} 반이 없습니다.</div></div>`;
  const cur=cl.find(x=>x.i===SYL.ci)||cl[0], c=cur.c, plan=SYL.plans.get(t.key+'|'+c.cn)||null;
  SYL.cur={t:t,c:c,plan:plan};
  { const ck=t.key+'|'+c.cn; if(SYL.curKey!==ck){ SYL.curKey=ck; SYL.editMode=false; SYL.edit=false; SYL.selCols=[]; SYL.shN=1; SYL.textEdit=''; SYL.undo=null; } }
  let h=`<div class="sv-cls">${cl.map(x=>{ const has=!!SYL.plans.get(t.key+'|'+x.c.cn); return `<button class="${x.i===cur.i?'on':''}" onclick="SYL.ci=${x.i};sylPaint()"><b>${esc(x.c.label)} · ${esc(sylDowL(x.c))}${x.c.gradeKo?' · '+x.c.gradeKo:''}</b><span>${x.c.n}명 · ${has?'실라버스 있음':'아직 안 올림'}</span></button>`; }).join('')}</div>`;
  const g={}; c.books.forEach(b=>(g[b[0]]=g[b[0]]||[]).push(b[1]));
  h+=`<div class="sv-bk">${Object.keys(g).map(a=>`<span><em style="background:${SYL_IT_BG[a]||SYL_IT_BG['기타']}">${esc(a)}</em>${g[a].map(esc).join(' · ')}</span>`).join('')}</div>`;
  if(!plan) return h+`<div class="sv-panel0"><div class="sv-empty">이 반의 실라버스를 아직 올리지 않았습니다. 위의 [실라버스 양식 다운로드]로 양식을 받아 채운 뒤 올려 주세요.</div></div>`;
  const cols=plan.cols||[], byD={}; (plan.days||[]).forEach(d=>byD[d.d]=d);
  const order=[]; cols.forEach(x=>{ const a=String(x.h1||''); if(order.indexOf(a)<0) order.push(a); });
  const kOf=a=>'k'+(Math.max(0,order.indexOf(String(a)))%5);
  const itemsOf=d=>{ const o=[]; if(d) d.v.forEach((v,j)=>{ const s=sylStrip(v); if(s){ const hd=cols[j]||{}, a=sylAreaOf(hd.h1); o.push({j:j,h:hd.h1||'',a:a==='기타'?(hd.h1||'기타'):a,t:s}); } }); return o; };
  const exMap=sylExamsAll(c,plan), exOf=d=>d?(exMap[d.d]||[]).filter(e=>!e.rev):[];
  h+=sylGrid(iso=>{
    const d=byD[iso], its=itemsOf(d), ex=exOf(d), g2={}; ex.forEach(e=>g2[e.t]=(g2[e.t]||0)+1);
    const badge=SYL_TYPES.filter(k=>g2[k]&&k!=='단어').map(k=>`<i class="${SYL_TC[k]}">${k}</i>`).join('');
    if(!d && !sylNoteOf(iso,c.dowGroup)) return {cls:'no'};
    return {cls:d?'':'dim', html:(badge?`<span class="sv-xs">${badge}</span>`:'')+sylHolPills(iso,c.dowGroup)+its.slice(0,4).map(x=>`<div class="sv-si"${(SYL.editMode&&d)?` draggable="true" ondragstart="sylDragStart(event,'${iso}',${x.j})"`:''}><em class="${kOf(x.h)}">${esc(x.a)}</em><span>${esc(x.t)}</span></div>`).join('')+(its.length>4?`<div class="sv-more">외 ${its.length-4}개</div>`:'')};
  }, sylSylPanel(c, byD[SYL.sel], itemsOf, exOf, kOf));
  return h;
}
function sylSylPanel(c, d, itemsOf, exOf, kOf){
  const iso=SYL.sel;
  if(!iso) return `<h3>날짜를 눌러 보세요</h3><div class="sv-empty">그날 수업 진도와 시험을 볼 수 있어요.</div>`;
  const dd=sylD(iso); let h=`<h3>${dd.getMonth()+1}월 ${dd.getDate()}일 (${'일월화수목금토'[dd.getDay()]})</h3>`;
  if(sylCanEditEvents()) h+=sylAcadBox(iso); else { const p=sylHolPills(iso,c.dowGroup); if(p) h+=`<div style="margin-bottom:8px">${p}</div>`; }
  /* '단어' 시험은 위의 진도 줄(성과 단어범위·TEST 칸)과 같은 글자를 한 번 더 뽑은 것이라 여기서는 뺀다(시험 캘린더 탭에서만 씀).
     예전엔 날짜를 누르면 'TEST Lesson 13 ch & sh' 와 '단어 Lesson 13' 이 둘 다 떠서 같은 시험이 두 개로 보였다. */
  const its=itemsOf(d), ex=exOf(d).filter(e=>e.t!=='단어');
  if(!its.length && !ex.length) h+='<div class="sv-empty">이 날 입력된 진도가 없습니다.</div>';
  /* 오른쪽 상세의 과목 줄도 달력 칸처럼 끌어서 다른 날짜로 옮길 수 있다. 칸 안에는 4개까지만 보여서 내용이 많으면 못 끌던 것을 보완. */
  its.forEach(x=>{ h+=`<div class="sv-ri"${(SYL.editMode&&d&&sylCanEditPlan())?` draggable="true" ondragstart="sylDragStart(event,'${iso}',${x.j})"`:''}><em class="${kOf(x.h)}">${esc(x.a)}</em><b>${esc(x.t)}</b></div>`; });
  ex.forEach(e=>{ h+=`<div class="sv-e"><span class="sv-tt ${SYL_TC[e.t]}">${e.t}</span><b>${esc(e.label||(e.t==='문인시'?'문인시':e.tx))}</b>${e.sub?`<div class="sv-cl">${esc(e.sub)}</div>`:''}</div>`; });
  return h+(SYL.editMode?sylActBox(iso,kOf):'');
}

/* ── 홈페이지에서 바로 고치기 · 진도 밀기/당기기 (2026-12-07 운영자 요청) ──────────────────
   선생님이 엑셀을 다시 올리지 않고 화면에서 고친다. 진도가 밀리면 날짜마다 옮겨 적을 수 없어서
   '이 날부터 N회차 뒤로 밀기 / 앞으로 당기기' 로 한 번에 처리한다.
   · 밀기: 이 날(포함) 진도를 N회차 뒤로. 이 날 칸은 비고, 그 뒤 진도가 다음 수업일로 한 칸씩 내려간다.
   · 당기기: 이 날부터 N회차 분량 진도를 빼고 뒤 진도를 앞으로 당긴다.
   · 진도는 '수업일 순서'로 옮기고 날짜는 수업 요일(월수금·화목)대로 다시 붙인다. 학사일정의 방학·공휴일(kind=off) 날짜는 건너뛴다.
   · 담임 계정은 읽기 전용이라 saveDB 를 안 쓰고 syl_plans 에 직접 쓴다(양식 업로드와 같은 이유). */
function sylCanEditPlan(){
  const cu=SYL.cur; if(!cu||!cu.plan) return false;
  return sylIsMgr() || sylTeacherState(cu.t).done;
}
function sylActBox(iso,kOf){
  const cu=SYL.cur; if(!cu||!cu.plan||!sylCanEditPlan()) return '';
  const plan=cu.plan, cols=plan.cols||[], d=(plan.days||[]).find(x=>x.d===iso);
  let h='<div class="sv-eb"><h4>수정 중'+(SYL.undo?'<button class="sv-chip" style="float:right" onclick="sylUndo()">되돌리기</button>':'')+'</h4>';
  if(!d) return h+'<div class="sv-cl">이 날은 이 반의 수업일이 아니에요. 수업이 있는 날짜를 눌러 주세요.</div></div>';
  const sel=SYL.selCols||[], N=SYL.shN||1;
  h+='<div class="sv-help">달력의 글자나 위쪽 진도 줄을 끌어서 다른 날짜에 놓을 수도 있어요.</div><div class="sv-sec2" style="margin-top:6px">과목별 내용 — 글자를 바로 고치거나, 체크해서 밀 수 있어요</div>';
  h+=cols.map((c,j)=>{ const a=sylAreaOf(c.h1); let nm=a==='기타'?(c.h1||'기타'):a, on=sel.includes(j);
    /* 단어 뱃지는 '성과 단어'/'활용 단어'로 구분해 보여 준다(둘 다 '단어'라 헷갈림). 뱃지와 같은 글자가 이름 줄에 또 나오면 뺀다(운영자 요청) */
    if(nm==='단어') nm=/활용/.test(c.h1||'')?'활용 단어':(/성과/.test(c.h1||'')?'성과 단어':'단어');
    const full=c.h2?(c.h1||'')+' · '+c.h2:(c.h1||''), z=x=>String(x).replace(/\s/g,''), same=!full||z(full).indexOf(z(nm))>=0||z(nm).indexOf(z(full))>=0;
    return `<div class="sv-ck ${on?'on':''}"><div class="sv-ckh" onclick="sylToggleCol(${j})"><span class="sv-chk"></span><em class="${kOf?kOf(c.h1||nm):'k0'}">${esc(nm)}</em></div>${same?'':`<div class="sv-ckn">${esc(full)}</div>`}<textarea id="syEd${j}" rows="1" oninput="sylTxDirty()" onclick="event.stopPropagation()">${esc(d.v[j]||'')}</textarea></div>`; }).join('');
  h+=`<button class="sv-btnp" id="syTxSave" style="display:none;margin-top:2px" onclick="sylEditSave('${iso}')">글자 수정 저장</button>`;
  h+=`<div style="display:flex;gap:6px;margin-top:4px"><button class="sv-chip" onclick="SYL.selCols=${JSON.stringify(cols.map((_,j)=>j))};sylPaint()">전체 선택</button><button class="sv-chip" onclick="SYL.selCols=[];sylPaint()">모두 해제</button></div>`
   +`<div class="sv-sec2">수업 몇 번?</div><div class="sv-step"><button onclick="SYL.shN=Math.max(1,${N}-1);sylPaint()">−</button><b>${N}번</b><button onclick="SYL.shN=Math.min(10,${N}+1);sylPaint()">+</button><span class="sv-cl">1번 = 다음 수업일</span></div>`
   +`<div class="sv-dirs"><button class="go" onclick="sylShiftBtn(1)">뒤로 밀기</button><button onclick="sylShiftBtn(-1)">앞으로 당기기</button></div>`
   +`<div class="sv-sum">${sel.length?esc(sel.map(j=>{const c=cols[j]; return c.h2||c.h1||'';}).join(' · '))+' · '+iso.slice(5).replace('-','/')+'부터 · '+N+'번':'위에서 밀 과목을 체크해 주세요'}<small>체크하지 않은 과목은 그대로 두어요.</small></div>`
   +`<div style="display:flex;gap:6px;margin-top:10px"><button class="sv-chip" onclick="sylAllOff()">이 날 전체 휴강</button></div></div>`;
  return h;
}
function sylTxDirty(){ const b=el('syTxSave'); if(b) b.style.display='block'; }
function sylToggleCol(j){ const s=SYL.selCols||[]; SYL.selCols=s.includes(j)?s.filter(x=>x!==j):s.concat(j); sylPaint(); }
async function sylPlanWrite(plan){
  if(SYL.missing){ toast('실라버스 표가 없습니다 — sql/syllabus.sql 을 먼저 실행해 주세요','err'); return false; }
  const key=plan.teacher_key+'|'+plan.class_name, prev=SYL.plans.get(key);
  const row={branch_id:SYL.brId,semester_id:SYL.semId,teacher_key:plan.teacher_key,class_name:plan.class_name,track:plan.track,cols:plan.cols,days:plan.days,updated_by:session.username,updated_at:new Date().toISOString()};
  const r=await sb.from('syl_plans').upsert([row],{onConflict:'branch_id,semester_id,teacher_key,class_name'});
  if(r.error){ console.error(r.error); toast('저장하지 못했습니다','err'); return false; }
  /* 방금 바꾼 것을 한 번 되돌릴 수 있게 이전 날짜 목록을 들고 있는다(밀기·당기기·수정 공통) */
  if(prev) SYL.undo={key:key,days:JSON.parse(JSON.stringify(prev.days||[]))};
  SYL.plans.set(key,Object.assign({},plan,row)); return true;
}
async function sylUndo(){
  const u=SYL.undo, cu=SYL.cur; if(!u||!cu||!cu.plan) return;
  const plan=SYL.plans.get(u.key); if(!plan) return;
  if(await sylPlanWrite(Object.assign({},plan,{days:u.days}))){ SYL.undo=null; sylPaint(); toast('되돌렸습니다'); }
}
async function sylEditSave(iso){
  const cu=SYL.cur; if(!cu||!cu.plan||!sylCanEditPlan()) return;
  const plan=cu.plan, v=(plan.cols||[]).map((c,j)=>String((el('syEd'+j)||{}).value||'').trim());
  const days=(plan.days||[]).map(d=>d.d===iso?{d:d.d,v:v}:d);
  if(await sylPlanWrite(Object.assign({},plan,{days:days}))){ SYL.textEdit=''; sylPaint(); toast('저장했습니다'); }
}
/* 수업 요일(월수금=1,3,5 · 화목=2,4). 반 이름에서 못 읽으면 이미 있는 날짜의 요일로 */
function sylClassDows(c, days){
  const known=SYL_DOW[c.dow]; if(known) return known;
  const set=new Set(days.map(d=>sylD(d.d).getDay())); return [...set];
}
function sylIsOff(iso, group){ return SYL.events.some(e=>e.day===iso && e.kind==='off' && (e.dow==='ALL'||e.dow===group||group==='ALL')); }
/* 고른 과목(열)만 밀고 당긴다. 다른 과목은 제자리 — 단어시험만 밀리는 경우가 흔해서(운영자 요청 2026-12-07).
   날짜 목록은 그대로 두고 '고른 과목의 내용만' 수업일 칸을 따라 옮긴다. 학기 끝을 넘으면 뒤에 수업일을 더 만든다.
   방학·공휴일(kind=off)로 등록된 날은 건너뛴다. 전체 과목을 고르면 예전 '전부 밀기'와 같다. */
function sylShiftCols(dir, colSet, iso, N){
  const cu=SYL.cur; if(!cu||!cu.plan) return null;
  const plan=cu.plan, c=cu.c, ncol=(plan.cols||[]).length;
  const days=(plan.days||[]).slice().sort((a,b)=>a.d<b.d?-1:1), idx=days.findIndex(d=>d.d===iso);
  if(idx<0){ toast('이 날은 수업일이 아니에요','err'); return null; }
  const S=new Set(colSet), dows=sylClassDows(c,days), grp=c.dowGroup||'ALL';
  const tail=days.slice(idx);
  let seq=tail.map(d=>d.v.map((x,j)=>S.has(j)?x:null));          /* 고른 열만 */
  const keep=tail.map(d=>d.v.map((x,j)=>S.has(j)?'':x));         /* 안 고른 열(제자리) */
  const blank=()=>(plan.cols||[]).map((_,j)=>S.has(j)?'':null);
  if(dir>0){ for(let k=0;k<N;k++) seq.unshift(blank()); }
  else{ if(N>seq.length){ toast('뒤에 남은 수업이 '+seq.length+'번뿐이에요','err'); return null; } seq=seq.slice(N); }
  /* 놓을 수업일 칸: iso 부터 수업 요일마다, 휴일 제외 */
  const slots=[]; const cur=sylD(iso);
  for(let g=0; slots.length<seq.length && g<800; g++, cur.setDate(cur.getDate()+1)){
    const di=sylIso(cur); if(!dows.includes(cur.getDay())||sylIsOff(di,grp)) continue; slots.push(di);
  }
  const keepBy={}; tail.forEach((d,i)=>keepBy[d.d]=keep[i]);
  const out=days.slice(0,idx); const used=new Set();
  slots.forEach((di,n)=>{
    const base=keepBy[di]||(plan.cols||[]).map(()=>'');
    const mv=seq[n]||[];
    out.push({d:di,v:base.map((x,j)=>S.has(j)?(mv[j]==null?'':mv[j]):x)}); used.add(di);
  });
  /* 휴일이라 칸을 못 받은 옛 날짜: 안 고른 과목에 내용이 있으면 그대로 둔다 */
  tail.forEach(d=>{ if(!used.has(d.d)){ const kv=keepBy[d.d]; if(kv.some(x=>String(x||'').trim())) out.push({d:d.d,v:kv}); } });
  out.sort((a,b)=>a.d<b.d?-1:1);
  const spill=out.filter(d=>SYL.range&&d.d>SYL.range.endISO&&d.v.some(x=>String(x||'').trim())).length;
  return {plan:plan,out:out,spill:spill};
}
async function sylShiftApply(dir,colSet,iso,N,what){
  const r=sylShiftCols(dir,colSet,iso,N); if(!r) return;
  if(r.spill && !confirm('학기 마지막 날 ('+SYL.range.endISO+') 을 넘는 진도가 생겨요. 달력에는 안 보입니다.\n그래도 '+(dir>0?'밀까요?':'당길까요?'))) return;
  if(await sylPlanWrite(Object.assign({},r.plan,{days:r.out}))){ sylPaint(); toast((what||'')+N+'번 '+(dir>0?'뒤로 밀었습니다':'앞으로 당겼습니다')); }
}
function sylShiftBtn(dir){
  const cu=SYL.cur, iso=SYL.sel; if(!cu||!cu.plan||!iso||!sylCanEditPlan()) return;
  const sel=(SYL.selCols||[]).slice(); if(!sel.length){ toast('밀 과목을 먼저 체크해 주세요','err'); return; }
  sylShiftApply(dir,sel,iso,SYL.shN||1,'');
}
function sylAllOff(){
  const cu=SYL.cur, iso=SYL.sel; if(!cu||!cu.plan||!iso||!sylCanEditPlan()) return;
  if(!confirm('이 날 수업을 쉬어요 — 모든 과목을 수업 1번씩 뒤로 밀까요?')) return;
  sylShiftApply(1,(cu.plan.cols||[]).map((_,j)=>j),iso,1,'전체 과목 ');
}
/* 끌어서 옮기기: 과목 글자를 다른 날짜 칸에 놓으면 묻는다 */
function sylDragStart(e,iso,j){ SYL.drag={iso:iso,j:j}; try{ e.dataTransfer.setData('text/plain',iso+'|'+j); e.dataTransfer.effectAllowed='move'; }catch(_){} }
function sylDrop(e,toIso){
  e.preventDefault(); document.querySelectorAll('.sv-d.dropok').forEach(x=>x.classList.remove('dropok'));
  const f=SYL.drag, cu=SYL.cur; SYL.drag=null; if(!f||!cu||!cu.plan||!sylCanEditPlan()||f.iso===toIso) return;
  if(toIso<f.iso){ toast('앞 날짜로는 끌 수 없어요 — 앞으로 당기기를 써 주세요','err'); return; }
  const plan=cu.plan, days=(plan.days||[]).slice().sort((a,b)=>a.d<b.d?-1:1);
  if(!days.some(d=>d.d===f.iso)||!days.some(d=>d.d===toIso)){ toast('수업이 있는 날짜에만 놓을 수 있어요','err'); return; }
  const dows=sylClassDows(cu.c,days), grp=cu.c.dowGroup||'ALL'; let n=0; const cur=sylD(f.iso);
  for(let g=0;g<800;g++){ cur.setDate(cur.getDate()+1); const di=sylIso(cur); if(!dows.includes(cur.getDay())||sylIsOff(di,grp)) continue; n++; if(di===toIso) break; if(di>toIso){ n=0; break; } }
  if(!n){ toast('그 날짜는 수업일이 아니에요','err'); return; }
  const cols=[...new Set([f.j].concat(SYL.selCols||[]))], nm=cols.map(j=>{const c=plan.cols[j]||{}; return c.h2||c.h1||'';}).join(' · ');
  SYL.dropReq={from:f.iso,to:toIso,n:n,cols:cols};
  openModal(`<div style="padding:22px 24px;min-width:320px"><div style="font-weight:800;font-size:15px;margin-bottom:12px">${esc(nm)} · ${f.iso.slice(5).replace('-','/')} → ${toIso.slice(5).replace('-','/')} (수업 ${n}번 뒤)</div>
    <label style="display:flex;gap:8px;align-items:center;border:1px solid #6f5fd0;background:#efebff;border-radius:10px;padding:9px 12px;margin-bottom:6px;cursor:pointer"><input type="radio" name="sylDm" value="all" checked> 이 뒤 진도도 전부 같이 밀기</label>
    <label style="display:flex;gap:8px;align-items:center;border:1px solid #e8e5f1;border-radius:10px;padding:9px 12px;margin-bottom:12px;cursor:pointer"><input type="radio" name="sylDm" value="swap"> 이 칸과 서로 바꾸기 (뒤는 그대로)</label>
    <div style="display:flex;gap:8px"><button class="btn" style="flex:1" onclick="closeModal()">취소</button><button class="btn primary" style="flex:1" onclick="sylDropGo()">적용</button></div></div>`);
}
async function sylDropGo(){
  const r=SYL.dropReq, cu=SYL.cur; if(!r||!cu||!cu.plan) return;
  const m=(document.querySelector('input[name=sylDm]:checked')||{}).value||'all'; closeModal();
  if(m==='all'){ await sylShiftApply(1,r.cols,r.from,r.n,''); return; }
  const plan=cu.plan, S=new Set(r.cols);
  const days=(plan.days||[]).map(d=>{ if(d.d===r.from){ const o=(plan.days||[]).find(x=>x.d===r.to); return {d:d.d,v:d.v.map((x,j)=>S.has(j)?(o.v[j]||''):x)}; }
    if(d.d===r.to){ const o=(plan.days||[]).find(x=>x.d===r.from); return {d:d.d,v:d.v.map((x,j)=>S.has(j)?(o.v[j]||''):x)}; } return d; });
  if(await sylPlanWrite(Object.assign({},plan,{days:days}))){ sylPaint(); toast('서로 바꿨습니다'); }
}
/* 문법 인증 범위 — 본사 '인증시험 현황표'(syllabus-cert.js). 문인시(문법 인증시험)가 어느 챕터까지인지 */
function sylChL(a,sec){ return (/^Pre-Intermediate/.test(sec||'')?'Unit ':'Chap ')+(a.length>1?a[0]+'~'+a[a.length-1]:a[0]); }
function sylPaneCert(){
  if(typeof SYL_CERT==='undefined') return '<div class="sv-empty">인증 범위 자료를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 해 주세요.</div>';
  let h=`<div class="sv-sub0" style="margin-bottom:10px">문법 교재별로 인증시험(문인시)을 보는 챕터예요. <span class="sv-tt c1">인증</span> = 시험 있음, <span class="sv-tt c3">개념만</span> = 인증시험 없음. Pre-Intermediate는 챕터가 아니라 유닛이에요. 이미지가 흐려 일부 글자는 추정이에요.</div><div class="sv-cg">`;
  h+=Object.keys(SYL_CERT).map(k=>`<div class="sv-cb"><h4>${esc(k)}</h4>${SYL_CERT[k].map(g=>`<div class="sv-gr"><span class="sv-k ${g.cert?'y':'n'}">${g.cert?'인증':'개념만'}</span><span><b>${sylChL(g.ch,k)}</b> <span class="sv-cl">${esc(g.nm)}</span></span></div>`).join('')}</div>`).join('')+'</div>';
  if(typeof SYL_CERTC!=='undefined'){
    h+=`<h3 style="margin:22px 0 8px;font-size:15px">초등(CHESS) 문법교재 챕터 <small style="color:var(--mut);font-weight:500">Grammar Joy는 인증 의무 단원 표시, 제대로 영작문은 챕터 이름만</small></h3><div class="sv-cg">`
      +Object.keys(SYL_CERTC).map(k=>`<div class="sv-cb"><h4>${/^JOY/.test(k)?'Grammar ':''}${esc(k.replace(/^JOY/,'Joy').replace('EARLY START','Early Start').replace('START','Start').replace('PLUS','Plus'))}</h4>${/^JOY EARLY/.test(k)?'<div class="sv-cl" style="margin:-4px 0 6px">의무 3개 중 선생님이 2개를 골라 시험 봐요 (학기마다 달라질 수 있어요)</div>':''}${SYL_CERTC[k].map(g=>`<div class="sv-gr">${g.must===null?'':`<span class="sv-k ${g.must?'y':'n'}">${g.must?'인증 의무':'—'}</span>`}<span><b>Chap ${g.ch}</b> <span class="sv-cl">${esc(g.nm)}</span></span></div>`).join('')}</div>`).join('')+'</div>';
  }
  return h;
}
/* 학사일정 추가·삭제 (오른쪽 패널) */
async function sylEvAdd(iso){
  if(SYL.missing){ toast('실라버스 표가 없습니다 — sql/syllabus.sql 을 먼저 실행해 주세요','err'); return; }
  const title=(el('syEvTitle').value||'').trim(); if(!title){ toast('일정 이름을 적어 주세요','err'); return; }
  const scopeEl=document.getElementById('syEvScope'), scope=scopeEl?scopeEl.value:'br';
  const endIso=(el('syEvEnd')&&el('syEvEnd').value)||'', days=[iso];
  if(endIso){ if(endIso<iso){ toast('끝나는 날이 시작일보다 빨라요','err'); return; }
    for(let d=new Date(iso+'T00:00:00'); days.length<150; ){ d.setDate(d.getDate()+1); const x=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); if(x>endIso) break; days.push(x); } }
  const rows=days.map(day=>({branch_id:scope==='all'?null:SYL.brId, semester_id:SYL.semId, day:day, title:title, kind:el('syEvKind').value, dow:el('syEvDow').value, updated_by:session.username}));
  const r=await sb.from('syl_events').insert(rows).select('*');
  if(r.error){ console.error(r.error); toast('저장하지 못했습니다','err'); return; }
  await sylReloadEvents(); SYL.addOpen=false; sylPaint(); toast('추가했습니다');
}
/* 등록한 학사일정을 이름별로 묶어서 보여주고 한 번에 지운다.
   기간으로 넣은 일정(개강을 2월 말까지 넣으면 날마다 한 줄씩 들어감)을 하루씩 지우지 않아도 된다. 본사 공통은 본사만, 분원 일정은 그 분원이 지운다. */
function sylEvManage(){
  const isAdmin=session.role==='admin', g={};
  SYL.events.slice().sort((a,b)=>a.day<b.day?-1:1).forEach(e=>{ const k=[e.branch_id||'',e.title,e.kind,e.dow].join('|'); (g[k]=g[k]||{e:e,days:[]}).days.push(e); });
  const keys=Object.keys(g), fm=iso=>iso.slice(5).replace('-','/');
  const rows=keys.map((k,i)=>{ const x=g[k], e=x.e, n=x.days.length, mine=isAdmin||e.branch_id===SYL.brId;
    return `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #ece8f5"><div style="flex:1;min-width:0"><b>${esc(e.title)}</b> <small style="color:#8b88a0">${SYL_KIND[e.kind]||e.kind} · ${e.dow==='ALL'?'전체':(e.dow==='MWF'?'월수금':'화목')} · ${e.branch_id?'이 분원':'본사 공통'}</small><div style="font-size:12px;color:#8b88a0">${n===1?fm(x.days[0].day):fm(x.days[0].day)+' ~ '+fm(x.days[n-1].day)+' ('+n+'일)'}</div></div>${mine?`<button class="sv-chip" style="color:#c4566f" onclick="sylEvDelGroup(${i})">${n>1?'전체 삭제':'삭제'}</button>`:'<span style="font-size:12px;color:#b3adc4">잠김</span>'}</div>`; }).join('');
  SYL._evGroups=keys.map(k=>g[k].days.map(e=>e.id));
  openModal(`<div class="modal-head"><div><h3>등록한 학사일정</h3></div><button class="modal-x" onclick="closeModal()">×</button></div><div style="padding:6px 22px 20px">${rows||'<div style="padding:20px 0;color:#8b88a0">등록한 일정이 없어요.</div>'}</div>`);
}
async function sylEvDelGroup(i){
  const ids=(SYL._evGroups||[])[i]; if(!ids||!ids.length) return;
  if(!confirm(ids.length+'일치 일정을 지울까요?')) return;
  const r=await sb.from('syl_events').delete().in('id',ids);
  if(r.error){ console.error(r.error); toast('삭제하지 못했습니다','err'); return; }
  await sylReloadEvents(); sylPaint(); sylEvManage(); toast('지웠습니다');
}
async function sylEvDel(id){
  /* 기간으로 넣은 일정(같은 이름·종류·요일반이 여러 날)은 한 번에 지울 수 있게 묻는다 */
  const me=SYL.events.find(e=>String(e.id)===String(id)); let ids=[id];
  if(me){ const same=SYL.events.filter(e=>String(e.id)!==String(id)&&e.title===me.title&&e.kind===me.kind&&e.dow===me.dow&&e.branch_id===me.branch_id);
    if(same.length && confirm('"'+me.title+'" 이 '+same.length+'일 더 있어요.\n확인 = 전부 지움 / 취소 = 이 날만 지움')) ids=ids.concat(same.map(e=>e.id)); }
  const r=await sb.from('syl_events').delete().in('id',ids);
  if(r.error){ console.error(r.error); toast('삭제하지 못했습니다','err'); return; }
  await sylReloadEvents(); sylPaint();
}
async function sylReloadEvents(){
  const a=await sb.from('syl_events').select('*').eq('semester_id',SYL.semId);
  if(!a.error) SYL.events=(a.data||[]).filter(e=>!e.branch_id||e.branch_id===SYL.brId).map(e=>({id:e.id,branch_id:e.branch_id||null,day:String(e.day).slice(0,10),title:e.title,kind:e.kind||'info',dow:e.dow||'ALL'}));
}
/* 2026 겨울학기 일정(운영자가 알려 준 것) — 처음 한 번 넣어 두면 편하게 고칠 수 있다. 몰입·학기말 평가 날짜는 내 가정이라 확인 필요 */
async function sylSeedWinter(){
  if(!confirm('2026 겨울학기 기본 일정(개강·성탄절·겨울방학·몰입·설날·학기말 평가·삼일절)을 넣을까요?\n넣은 뒤 날짜를 눌러 고치거나 지울 수 있어요.')) return;
  const br=session.role==='admin'?null:SYL.brId;
  const S=[['2026-11-30','개강','info','MWF'],['2026-12-25','성탄절','off','MWF'],['2026-12-30','JLS 겨울방학','off','MWF'],['2027-01-01','JLS 겨울방학&신정','off','MWF'],
    ['2027-01-11','몰입 시작','info','MWF'],['2027-01-29','몰입 종료','info','MWF'],['2027-02-08','설날 대체 공휴일','off','MWF'],['2027-02-10','학기말 평가(DT)','exam','MWF'],['2027-03-01','삼일절','off','MWF'],['2027-03-03','봄학기 개강','info','MWF'],
    ['2026-12-31','JLS 겨울방학','off','TTH'],['2027-01-12','몰입 시작','info','TTH'],['2027-01-28','몰입 종료','info','TTH'],['2027-02-09','설날 대체 공휴일','off','TTH'],['2027-02-11','학기말 평가(DT)','exam','TTH'],['2027-03-02','Prep Day(봄학기 준비)','info','TTH']];
  const rows=S.map(x=>({branch_id:br,semester_id:SYL.semId,day:x[0],title:x[1],kind:x[2],dow:x[3],updated_by:session.username}));
  const r=await sb.from('syl_events').insert(rows);
  if(r.error){ console.error(r.error); toast('넣지 못했습니다','err'); return; }
  await sylReloadEvents(); sylPaint(); toast('기본 일정을 넣었습니다');
}
/* 서수원 2026 겨울 실라버스 불러오기 — 운영자가 준 선생님 엑셀(6명)을 읽어 둔 데이터를 syl_plans 에 넣는다.
   같은 반이 이미 올라가 있으면 그 반은 이 데이터로 바뀐다(그래서 먼저 묻는다) */
async function sylSeed(){
  if(SYL.missing){ toast('실라버스 표가 없습니다 — sql/syllabus.sql 을 먼저 실행해 주세요','err'); return; }
  if(!confirm('서수원 2026 겨울학기 실라버스(Rachel·Mark·Lia·Lily·Sonya·Victoria 6명 · 21개 반 + Olivia 4개 반)를 불러올까요?\n이미 올라간 같은 반은 이 데이터로 바뀝니다.')) return;
  try{
    if(typeof SYL_SEED_SEOSUWON==='undefined' || typeof SYL_SEED_OLIVIA==='undefined') await new Promise((ok,no)=>{ const sc=document.createElement('script'); sc.src=(SYL.host?'inwon-app/':'')+'syllabus-seed.js?v='+Date.now(); sc.onload=ok; sc.onerror=no; document.head.appendChild(sc); });
    const known=new Set(); SYL.M.teachers.forEach(t=>t.levels.forEach(L=>L.classes.forEach(c=>known.add(t.key+'|'+c.cn))));
    const rows=[], skip=[];
    /* 올리비아 쌤 파일은 반 이름·담임 표기가 엑셀에 없다(시트 이름이 'MWF_1부_DSA2' 꼴) — 담임 영문이름 Olivia 의 반 중
       레벨·부(WI1…)·요일이 같은 반을 명단에서 찾아 붙인다. 못 찾거나 둘 이상이면 건너뛰고 알린다(엉뚱한 반에 넣느니 비움). */
    const oli=[];
    if(typeof SYL_SEED_OLIVIA!=='undefined'){
      SYL_SEED_OLIVIA.forEach(o=>{
        const hit=[]; SYL.M.teachers.forEach(t=>{ if(!/olivia/i.test(t.name||'')) return; t.levels.forEach(L=>L.classes.forEach(c=>{
          if(new RegExp('^\\['+o.level+'(\\([^)]*\\))?\\]?\\s*[A-Za-z]{2}'+o.bu+'\\s*/\\s*'+o.day+'\\s*/','i').test(c.cn)) hit.push({t:t,cn:c.cn}); })); });
        if(hit.length!==1){ skip.push('Olivia '+o.level+' '+o.day+' '+o.bu+'부('+(hit.length?'반이 '+hit.length+'개 맞음':'명단에 없음')+')'); return; }
        oli.push({teacher_key:hit[0].t.key,class_name:hit[0].cn,track:o.track,cols:o.cols,days:o.days});
      });
    }
    SYL_SEED_SEOSUWON.concat(oli).forEach(p=>{ if(!known.has(p.teacher_key+'|'+p.class_name)){ skip.push(p.class_name); return; }
      rows.push({branch_id:SYL.brId,semester_id:SYL.semId,teacher_key:p.teacher_key,class_name:p.class_name,track:p.track,cols:p.cols,days:p.days,updated_by:session.username,updated_at:new Date().toISOString()}); });
    if(rows.length){ const r=await sb.from('syl_plans').upsert(rows,{onConflict:'branch_id,semester_id,teacher_key,class_name'}); if(r.error) throw r.error; rows.forEach(p=>SYL.plans.set(p.teacher_key+'|'+p.class_name,p)); }
    sylPaint(); toast(rows.length+'개 반을 불러왔습니다'+(skip.length?' · 건너뜀 '+skip.length+'개 — '+skip.join(', '):''));
  }catch(e){ console.error(e); toast('불러오지 못했습니다','err'); }
}

/* 양식 내려받기 */
function sylTemplateData(t){
  const sem=(db.semesters.find(s=>s.id===SYL.semId)||{}).name||'';
  return {teacher:t.name, semName:sem, startISO:SYL.range.startISO, classes:sylClassesOf(t), noteOf:(iso,g)=>sylNoteOf(iso,g)};
}
async function sylDownload(tk){
  const t=SYL.M.teachers.find(x=>x.key===tk); if(!t) return;
  if(typeof ExcelJS==='undefined' || typeof sylxBuild!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  try{
    const D=sylTemplateData(t), wb=sylxBuild(ExcelJS,D), buf=await wb.xlsx.writeBuffer();
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download='실라버스양식_'+D.semName.replace(/\s+/g,'')+'_'+t.name+'.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}

/* 양식 올리기 — 시트 맨 위 A1 의 '… · 반이름' 으로 어느 반인지 맞춘다 */
async function sylUpload(inp, tk){
  const f=inp.files&&inp.files[0]; inp.value=''; if(!f) return;
  const t=SYL.M.teachers.find(x=>x.key===tk); if(!t) return;
  if(!sylIsMgr() && !sylTeacherState(t).done){ toast('교재 배부가 되어야 올릴 수 있습니다','err'); return; }
  if(SYL.missing){ toast('실라버스 표가 없습니다 — sql/syllabus.sql 을 먼저 실행해 주세요','err'); return; }
  if(typeof ExcelJS==='undefined'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침 후 다시 눌러 주세요','err'); return; }
  const cl=sylClassesOf(t), ok=[], bad=[], rows=[];
  try{
    const wb=new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
    const sy=SYL.range.start.getFullYear(), sm=SYL.range.start.getMonth()+1;
    wb.eachSheet(ws=>{
      if(ws.name==='안내') return;
      const a1=String(ws.getCell(1,1).text||'').replace(/\r/g,''), nm=a1.split('·').pop().trim();
      const c=cl.find(x=>x.cn===nm) || cl.find(x=>x.cn.replace(/\s/g,'')===nm.replace(/\s/g,''));
      if(!c){ bad.push(ws.name+' — 이 담임의 반 이름과 안 맞습니다 (A1: '+(nm||'비어 있음')+')'); return; }
      const p=sylxParseSheet(ws,sy,sm,iso=>sylNoteOf(iso,c.dowGroup));
      if(!p){ bad.push(ws.name+' — 양식 모양을 못 알아봤습니다'); return; }
      rows.push({branch_id:SYL.brId, semester_id:SYL.semId, teacher_key:t.key, class_name:c.cn, track:p.track, cols:p.cols, days:p.days, updated_by:session.username, updated_at:new Date().toISOString()});
      ok.push(c.cn+' — '+p.days.length+'일 입력');
    });
  }catch(e){ console.error(e); toast('엑셀을 읽지 못했습니다 (.xlsx 파일인지 확인)','err'); return; }
  if(rows.length){
    const r=await sb.from('syl_plans').upsert(rows,{onConflict:'branch_id,semester_id,teacher_key,class_name'});
    if(r.error){ console.error(r.error); toast('저장하지 못했습니다','err'); return; }
    rows.forEach(p=>SYL.plans.set(p.teacher_key+'|'+p.class_name,p));
    sylPaint();
  }
  openModal(`<div class="modal-head"><div><h3>업로드 결과</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body" style="font-size:13.5px;line-height:1.7">${ok.length?'<b>올라간 반</b><ul>'+ok.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<b>올라간 반이 없습니다.</b>'}
    ${bad.length?'<b style="color:#c9761f">건너뛴 시트</b><ul>'+bad.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}
    <div style="color:var(--ink-3);font-size:12px;margin-top:8px">같은 반을 다시 올리면 그 반만 통째로 바뀝니다. 값이 빈 날짜는 저장하지 않습니다.</div></div>
    <div class="modal-foot"><button class="btn primary" onclick="closeModal()">확인</button></div>`);
}
