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

   ⚠️ 실제 데이터로 확인하기 전까지 메뉴를 엄윤경 계정에만 보여준다(SYL_PUBLIC=false).
      전 계정에 열 때는 SYL_PUBLIC 만 true 로 바꾼다.
   ============================================================================ */
const SYL_PUBLIC = false;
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
const SYL={tab:'plan', tk:'', ci:0, events:[], plans:new Map(), missing:false, mi:0, M:null, brId:'', semId:''};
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
      books:L.items.filter(i=>!i.none && i.a!=='해설' && i.a!=='스토리북').map(i=>[i.a,i.n]), days:days});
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

async function renderSyllabus(){
  try{ await renderSyllabusInner(); }
  catch(e){
    console.error('실라버스 화면 오류', e);
    el('content').innerHTML='<div class="page-head"><h2>실라버스</h2></div><div class="tb-warn tb-bad" style="margin-top:14px"><b>화면을 불러오지 못했습니다.</b> Ctrl+Shift+R 로 새로고침해 보고, 그래도 안 되면 아래 내용을 알려 주세요.<br><code style="font-size:12px">'+esc(String(e&&e.message||e))+'</code></div>';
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
  }catch(e){ console.error('실라버스 표 불러오기 실패', e); SYL.missing=true; }
}
async function renderSyllabusInner(){
  tbCss(); sylCss();
  const brId=tbBranchId(), semId=state.semId;
  crumbs([{label:'실라버스'}]);
  el('content').innerHTML='<div style="padding:40px;color:var(--ink-3)">불러오는 중…</div>';
  /* 잠금 판정은 항상 서버의 최신 배부 상태로 — 관리자가 다른 컴퓨터에서 방금 배부했을 수 있다 */
  TB.loadedFor=null;
  await tbLoad(brId, semId);
  TB.model = tbBuild(brId, semId);
  await sylLoad(brId, semId);
  SYL.M=TB.model; SYL.brId=brId; SYL.semId=semId; SYL.range=sylRange(semId);
  const t0=new Date(), r=SYL.range;
  SYL.mi=0; if(r){ const k=r.months.findIndex(x=>x.y===t0.getFullYear()&&x.m===t0.getMonth()+1); SYL.mi = k>=0?k:Math.min(1,r.months.length-1); }
  SYL.ci=0;
  if(sylIsMgr()){ SYL.tab='plan'; SYL.tk=(SYL.M.teachers[0]||{}).key||''; }
  else SYL.tk=teacherKey(session.teacherName||'');
  sylPaint();
  if(sylIsMgr()) sylIntroPopup("go('textbook')");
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

function sylPaint(){
  const mgr=sylIsMgr(), M=SYL.M; let h=sylHead()+sylMemo()+sylMissingBanner();
  if(!SYL.range){ el('content').innerHTML=h+emptyState('학기를 읽지 못했습니다','학기 id 가 sem_연도_계절 모양이 아니면 날짜를 만들 수 없습니다.'); return; }
  if(mgr){
    h+=`<div class="sy-tabs">${[['plan','교재 배부 현황'],['cal','학사일정'],['view','담임 실라버스']].map(x=>`<button class="sy-tab ${SYL.tab===x[0]?'on':''}" onclick="SYL.tab='${x[0]}';sylPaint()">${x[1]}</button>`).join('')}</div>`;
    if(SYL.tab==='plan') h+=sylPanePlan();
    else if(SYL.tab==='cal') h+=sylPaneEvents();
    else h+=sylPaneTeacher(true);
  } else h+=sylPaneTeacher(false);
  el('content').innerHTML=h;
}

/* 관리자 › 교재 배부 현황 (1단계 그대로) */
function sylPanePlan(){
  const M=SYL.M;
  if(!M.teachers.length) return emptyState('이번 학기 전체명단이 없습니다','전체명단이 올라오면 담임별로 나옵니다.');
  const rows=M.teachers.map(t=>{
    const s=sylTeacherState(t), cls=t.levels.reduce((n,L)=>n+L.classes.length,0), pl=sylClassesOf(t).filter(c=>SYL.plans.get(t.key+'|'+c.cn)).length;
    return `<tr><td><b>${esc(t.name)}</b></td><td>${cls}개</td><td>${s.all}권</td><td>${s.del} / ${s.all}</td>
      <td>${s.done?'<span class="sy-pill ok">실라버스 열림</span>':'<span class="sy-pill no">배부 전 · 잠김</span>'}</td>
      <td>${pl} / ${cls}</td>
      <td><button class="btn sm" onclick="TB.sel='${esc(t.key).replace(/'/g,'')}';go('textbook')">교재리스트에서 설정</button></td></tr>`;
  }).join('');
  return `<table class="sy-tbl"><tr><th>담임</th><th>반</th><th>교재</th><th>학원 배부</th><th>실라버스</th><th>올린 반</th><th></th></tr>${rows}</table>`;
}

/* 캘린더 틀 — cellFn(iso) → {cls, html} */
function sylCalHtml(cellFn){
  const r=SYL.range, mo=r.months[SYL.mi]; if(!mo) return '';
  const first=new Date(mo.y,mo.m-1,1), last=new Date(mo.y,mo.m,0);
  const mon=new Date(first); mon.setDate(first.getDate()-((first.getDay()+6)%7));
  let rows='';
  for(let w=new Date(mon); w<=last; w.setDate(w.getDate()+7)){
    let tds='', any=false;
    for(let k=0;k<5;k++){
      const d=new Date(w); d.setDate(w.getDate()+k); const iso=sylIso(d);
      const inRange = d.getMonth()===mo.m-1 && iso>=r.startISO && iso<=r.endISO;
      if(!inRange){ tds+='<td class="sy-c off"></td>'; continue; }
      any=true; const c=cellFn(iso)||{};
      tds+=`<td class="sy-c ${c.cls||''}" onclick="${c.click||''}"><div class="dn">${d.getDate()}</div>${c.html||''}</td>`;
    }
    if(any) rows+='<tr>'+tds+'</tr>';
  }
  return `<div class="sy-mnav"><button onclick="SYL.mi=Math.max(0,SYL.mi-1);sylPaint()">◀</button><span>${mo.y}년 ${mo.m}월</span><button onclick="SYL.mi=Math.min(${r.months.length-1},SYL.mi+1);sylPaint()">▶</button></div>
    <table class="sy-cal"><tr>${SYL_WD.map(x=>`<th>${x}</th>`).join('')}</tr>${rows}</table>`;
}
function sylEvChips(list, showDow){
  return list.map(e=>`<span class="sy-ev k-${e.kind}" title="${esc(e.title)}">${esc(e.title)}${showDow&&e.dow!=='ALL'?' <small>('+(e.dow==='MWF'?'월수금':'화목')+')</small>':''}${showDow&&!e.branch_id?' <small>·본사</small>':''}</span>`).join('');
}

/* 관리자 › 학사일정 — 날짜를 눌러 추가·삭제 */
function sylPaneEvents(){
  const none=!SYL.events.length, can2026=/^sem_2026_winter$/.test(SYL.semId);
  return `<div class="sy-bar"><span style="font-size:13px;color:var(--ink-3)">날짜를 눌러 개강·방학·공휴일·몰입·시험 일정을 추가합니다. 양식 엑셀과 담임 실라버스 캘린더에 그대로 반영됩니다.</span><span class="sp"></span>
    ${none&&can2026?`<button class="btn sm" onclick="sylSeedWinter()">2026 겨울학기 기본 일정 넣기</button>`:''}</div>`
    + sylCalHtml(iso=>({click:`sylEvOpen('${iso}')`, html:sylEvChips(sylEventsOn(iso,null),true)}));
}
function sylEvOpen(iso){
  if(!sylCanEditEvents()){ sylDayView(iso); return; }
  const list=sylEventsOn(iso,null), isAdmin=session.role==='admin', d=sylD(iso);
  const rows=list.map(e=>{
    const mine=isAdmin || e.branch_id===SYL.brId;
    return `<div class="sy-evrow"><span class="sy-ev k-${e.kind}" style="margin:0">${esc(e.title)}</span><small>${e.dow==='ALL'?'전체':(e.dow==='MWF'?'월수금':'화목')} · ${e.branch_id?'이 분원':'본사 공통'}</small><span class="sp"></span>${mine?`<button class="btn sm" onclick="sylEvDel('${e.id}','${iso}')">삭제</button>`:'<small>🔒</small>'}</div>`;
  }).join('') || '<div style="color:var(--ink-3);font-size:13px">등록된 일정이 없습니다.</div>';
  openModal(`<div class="modal-head"><div><h3>${d.getMonth()+1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) 학사일정</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body sy-form">${rows}
      <label>새 일정 이름</label><input id="syEvTitle" placeholder="예: 몰입 시작 · 설날 대체 공휴일 · 학기말 평가(DT)">
      <label>종류</label><select id="syEvKind">${Object.keys(SYL_KIND).map(k=>`<option value="${k}">${SYL_KIND[k]}</option>`).join('')}</select>
      <label>적용 요일반</label><select id="syEvDow"><option value="ALL">전체</option><option value="MWF">월수금반만</option><option value="TTH">화목반만</option></select>
      ${isAdmin?`<label>적용 범위</label><select id="syEvScope"><option value="all">전 분원 공통</option><option value="br">이 분원만</option></select>`:''}
    </div>
    <div class="modal-foot"><button class="btn" onclick="closeModal()">닫기</button><button class="btn primary" onclick="sylEvAdd('${iso}')">추가</button></div>`);
}
async function sylEvAdd(iso){
  if(SYL.missing){ toast('실라버스 표가 없습니다 — sql/syllabus.sql 을 먼저 실행해 주세요','err'); return; }
  const title=(el('syEvTitle').value||'').trim(); if(!title){ toast('일정 이름을 적어 주세요','err'); return; }
  const scopeEl=document.getElementById('syEvScope'), scope=scopeEl?scopeEl.value:'br';
  const row={branch_id:scope==='all'?null:SYL.brId, semester_id:SYL.semId, day:iso, title:title, kind:el('syEvKind').value, dow:el('syEvDow').value, updated_by:session.username};
  const r=await sb.from('syl_events').insert(row).select('*');
  if(r.error){ console.error(r.error); toast('저장하지 못했습니다','err'); return; }
  await sylReloadEvents(); closeModal(); sylPaint(); toast('추가했습니다');
}
async function sylEvDel(id,iso){
  const r=await sb.from('syl_events').delete().eq('id',id);
  if(r.error){ console.error(r.error); toast('삭제하지 못했습니다','err'); return; }
  await sylReloadEvents(); sylPaint(); sylEvOpen(iso);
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

/* 담임 실라버스 화면 (담임 본인 · 관리자는 담임을 골라서 본다) */
function sylPaneTeacher(mgr){
  const M=SYL.M; let h='';
  if(mgr){
    h+=`<div class="sy-bar"><select onchange="SYL.tk=this.value;SYL.ci=0;sylPaint()" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px">${M.teachers.map(t=>`<option value="${esc(t.key)}" ${t.key===SYL.tk?'selected':''}>${esc(t.name)}</option>`).join('')}</select></div>`;
  }
  const t=M.teachers.find(x=>x.key===SYL.tk);
  if(!t) return h+emptyState('이번 학기 담당 반이 없습니다','전체명단이 올라오면 내 실라버스가 열립니다.');
  const s=sylTeacherState(t);
  if(!mgr && !s.done){
    return h+`<div class="sy-lock"><b>아직 열리지 않았어요</b>
      <p>분원 관리자가 <b>교재 배부</b>를 하면(한 권이라도) 실라버스 화면이 열리고 양식 업로드도 할 수 있습니다.<br>(지금 ${s.del} / ${s.all}권 배부됨)</p></div>`;
  }
  if(mgr && !s.done) h+=`<div class="tb-warn" style="margin-bottom:10px">이 담임은 아직 <b>교재 배부 전</b>이라 담임 화면은 잠겨 있습니다. (교재 ${s.del} / ${s.all}권) 관리자는 미리 볼 수 있어요.</div>`;
  const cl=sylClassesOf(t); SYL.cls=cl; if(SYL.ci>=cl.length) SYL.ci=0;
  const c=cl[SYL.ci], plan=SYL.plans.get(t.key+'|'+c.cn);
  h+=`<div class="sy-bar">${cl.map((x,i)=>`<button class="sy-cls ${i===SYL.ci?'on':''}" onclick="SYL.ci=${i};sylPaint()">${esc(x.dowLabel)} · ${esc(x.label)}${x.gradeKo?' · '+x.gradeKo:''}${SYL.plans.get(t.key+'|'+x.cn)?' ✓':''}</button>`).join('')}</div>
    <div class="sy-bar"><span style="font-size:12.5px;color:var(--ink-3)">${esc(c.cn)} · ${c.n}명 · ${plan?'마지막 업로드 '+esc(String(plan.updated_at||'').slice(0,10)):'아직 올리지 않았습니다'}</span><span class="sp"></span>
      <button class="btn sm" onclick="sylDownload('${esc(t.key).replace(/'/g,'')}')">양식 다운로드 (엑셀)</button>
      <button class="btn primary sm" onclick="document.getElementById('syFile').click()">양식 올리기</button>
      <input type="file" id="syFile" accept=".xlsx" style="display:none" onchange="sylUpload(this,'${esc(t.key).replace(/'/g,'')}')"></div>`;
  h+=sylCalHtml(iso=>{
    const isDay=c.days.indexOf(iso)>=0, evs=sylEventsOn(iso,c.dowGroup).filter(e=>e.dow==='ALL'||e.dow===c.dowGroup);
    let chips='';
    if(plan){ const d=(plan.days||[]).find(x=>x.d===iso); if(d){ const vs=[]; d.v.forEach((v,j)=>{ if(v) vs.push([plan.cols[j],v]); });
      chips=vs.slice(0,4).map(x=>{ const a=sylAreaOf(x[0].h1); return `<span class="sy-pc" style="background:${SYL_AREA_BG[a]||SYL_AREA_BG['기타']}" title="${esc(x[0].h1+' · '+x[0].h2+' — '+x[1])}">${esc(a==='기타'?x[0].h1:a)} ${esc(x[1])}</span>`; }).join('')+(vs.length>4?`<span class="sy-more">+${vs.length-4}개</span>`:''); } }
    return {cls:isDay?'':'dim', click:isDay||evs.length?`sylDayView('${iso}')`:'', html:sylEvChips(evs,false)+chips};
  });
  return h;
}
function sylDayView(iso){
  const t=SYL.M.teachers.find(x=>x.key===SYL.tk), c=(SYL.cls||[])[SYL.ci], d=sylD(iso);
  const evs=sylEventsOn(iso,null).filter(e=>!c||e.dow==='ALL'||e.dow===c.dowGroup), plan=c&&t?SYL.plans.get(t.key+'|'+c.cn):null;
  const day=plan&&(plan.days||[]).find(x=>x.d===iso);
  const lines=day?day.v.map((v,j)=>v?`<div class="sy-evrow"><span class="sy-pc" style="background:${SYL_AREA_BG[sylAreaOf(plan.cols[j].h1)]||SYL_AREA_BG['기타']};flex:none;max-width:none">${esc(plan.cols[j].h1)}</span><small style="color:var(--ink-3)">${esc(plan.cols[j].h2)}</small><span class="sp"></span><b style="font-size:13px">${esc(v)}</b></div>`:'').join(''):'';
  openModal(`<div class="modal-head"><div><h3>${d.getMonth()+1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">${evs.length?`<div style="margin-bottom:10px">${sylEvChips(evs,false)}</div>`:''}${lines||'<div style="color:var(--ink-3);font-size:13px">이 날 입력된 진도가 없습니다.</div>'}</div>
    <div class="modal-foot"><button class="btn" onclick="closeModal()">닫기</button></div>`);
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
