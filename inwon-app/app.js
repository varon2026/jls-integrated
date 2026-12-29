/* ============================================================================
   1. 데이터 레이어 (localStorage, 서버 이전 용이한 정규화 구조)
   ============================================================================ */
const STAGES = ['HC1','HC2','MC1','MC2','MC3'];

/* ----- 학기 자동 계산 -----
   월 기준: 12·1·2=겨울, 3·4·5=봄, 6·7·8=여름, 9·10·11=가을
   12월은 다음 해 겨울학기로 귀속 (예: 2026-12 → "2027년 겨울학기") */
const SEASONS = [
  { key:'winter', label:'겨울', months:[12,1,2] },
  { key:'spring', label:'봄',   months:[3,4,5] },
  { key:'summer', label:'여름', months:[6,7,8] },
  { key:'fall',   label:'가을', months:[9,10,11] },
];
function seasonOfMonth(m){ return SEASONS.find(s=> s.months.includes(m)); }
/* 특정 날짜(Date)가 속한 학기 → {id, name, year, key} */
function semesterOfDate(d){
  const month = d.getMonth()+1;
  const day = d.getDate();
  // 학사일정이 밀려 학기 마지막 달의 마지막 주(약 7일)에 다음 학기 수업이 시작하는 경우:
  // 그 날짜는 다음 학기로 귀속시킨다. (예: 반시작일 8/28 → 여름 아닌 가을)
  const SEASON_LAST_MONTH = { winter:2, spring:5, summer:8, fall:11 };
  const season0 = seasonOfMonth(month);
  if(SEASON_LAST_MONTH[season0.key] === month){
    const lastDay = new Date(d.getFullYear(), month, 0).getDate(); // 해당 달 말일
    if(day >= lastDay - 6){ // 마지막 7일
      // 다음 달 1일로 이동시켜 다음 학기로 재판별 (month는 1-based → new Date의 0-based로 넣으면 다음 달)
      return semesterOfDate(new Date(d.getFullYear(), month, 1));
    }
  }
  let year = d.getFullYear();
  const season = seasonOfMonth(month);
  if(season.key==='winter' && (month===1 || month===2)) year -= 1; // 1~2월은 직전 해 겨울(2026.01 → 25-26겨울 = sem_2025_winter)
  return { id:`sem_${year}_${season.key}`, name:winterAwareName(year, season), year, key:season.key };
}
function winterAwareName(year, season){
  if(season.key==='winter'){
    const yy = String(year).slice(2), ny = String(year+1).slice(2);
    return `${yy}-${ny} ${season.label}학기`; // 25-26 겨울학기
  }
  return `${year}년 ${season.label}학기`;
}
function currentSemester(){ return semesterOfDate(new Date()); }
/* 학기 드롭다운에서 '다음 학기 추가' 선택 시 — 가장 최신 학기의 다음 학기를 만들어 전환 */
/* 학기 추가 — 연도·학기를 드롭다운으로 고르는 팝업. 생성 후 빈 상태로 대시보드부터 시작. */
function goAddSemester(){
  const cy = new Date().getFullYear();
  const years = []; for(let y=cy-1; y<=cy+2; y++) years.push(y);
  const yOpts = years.map(y=>`<option value="${y}" ${y===cy?'selected':''}>${y}년</option>`).join('');
  const sOpts = SEASONS.map(s=>`<option value="${s.key}" ${s.key==='fall'?'selected':''}>${s.label}학기</option>`).join('');
  openModal(`
    <div class="modal-head"><div><h3>학기 추가</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <p style="font-size:13px;color:var(--ink-2);line-height:1.6;margin-bottom:14px">추가할 학기를 선택하세요. 생성하면 <b>빈 상태(0명)</b>로 시작하고, 대시보드에서 전체명단 업로드 또는 신규생 등록을 진행하면 됩니다.</p>
      <div style="display:flex;gap:10px">
        <div class="field" style="flex:1"><label>연도</label><select id="addSemYear" onchange="updateAddSemPreview()">${yOpts}</select></div>
        <div class="field" style="flex:1"><label>학기</label><select id="addSemSeason" onchange="updateAddSemPreview()">${sOpts}</select></div>
      </div>
      <div id="addSemPreview" style="margin-top:14px;font-weight:800;color:var(--brand);font-size:14px"></div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="addSemYes" onclick="confirmAddSemester()">학기 생성</button>
    </div>`);
  updateAddSemPreview();
}
function addSemPick(){
  const y = parseInt(el('addSemYear').value,10);
  const key = el('addSemSeason').value;
  const season = SEASONS.find(s=>s.key===key);
  return { id:`sem_${y}_${key}`, name:winterAwareName(y, season), year:y, key };
}
function updateAddSemPreview(){
  const sem = addSemPick();
  const exists = db.semesters.some(s=>s.id===sem.id);
  el('addSemPreview').innerHTML = `→ ${esc(sem.name)}` + (exists?` <span style="color:var(--warn);font-weight:700">(이미 있는 학기 — 생성 대신 전환됩니다)</span>`:'');
  const btn = el('addSemYes'); if(btn) btn.textContent = exists ? '이 학기로 전환' : '학기 생성';
}
function confirmAddSemester(){
  const sem = addSemPick();
  if(!db.semesters.some(s=>s.id===sem.id)){
    db.semesters.push({ id:sem.id, name:sem.name });
    const rk = id=>{ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0;
      const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0); };
    db.semesters.sort((a,b)=>rk(b.id)-rk(a.id));
    saveDB();
    toast(`${sem.name} 생성됨`,'ok');
  } else {
    toast(`${sem.name}(으)로 전환`,'ok');
  }
  state.semId = sem.id;
  state.addSemesterMode = false;
  closeModal();
  buildShell();
  go(session.role==='admin' ? 'admin' : 'branch');   // 첫 화면은 대시보드
}
function addNextSemester(){
  // db.semesters 중 가장 최신(rank 큰) 학기를 기준으로 다음 학기 계산
  const rank = id=>{ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0;
    const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0); };
  const latest = [...db.semesters].sort((a,b)=>rank(b.id)-rank(a.id))[0];
  let base;
  if(latest){ const m=String(latest.id).match(/sem_(\d+)_(\w+)/);
    base={year:parseInt(m[1],10), key:m[2]}; }
  else base=currentSemester();
  const next = semesterForward(base, 1);
  if(db.semesters.some(s=>s.id===next.id)){
    state.semId = next.id;  // 이미 있으면 그냥 전환
    buildShell(); render(); return;
  }
  db.semesters.push({ id:next.id, name:next.name });
  // 최신순 재정렬
  const rk = id=>{ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0;
    const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0); };
  db.semesters.sort((a,b)=>rk(b.id)-rk(a.id));
  state.semId = next.id;
  saveDB();
  buildShell();
  toast(`${next.name} 추가됨 — 신규생 등록 또는 전체명단 업로드로 시작하세요`,'ok');
  render();
}

/* 학기 삭제 — 분원 계정 전용.
   · 데이터 있으면: 자기 분원의 그 학기 데이터만 삭제 (학기는 유지)
   · 빈 학기면: 잘못 만든 거라 보고 학기 자체를 목록에서 제거 (현재 진행 학기는 제외) */
function confirmDeleteSemester(){
  const semId = state.semId;
  const sem = db.semesters.find(s=>s.id===semId);
  if(!sem) return;
  const branchId = session.branchId;
  if(!branchId){ toast('분원 계정만 삭제할 수 있습니다','err'); return; }
  const b = getBranch(branchId);
// 지난 학기는 데이터 유무와 상관없이 삭제 잠금 (빈 미래 학기 제거는 허용)
  if(isPastSemester(semId)){ lockedPastToast(); return; }

  const stuCnt = (db.semesterRecords||[]).filter(r=>r.semesterId===semId && r.branchId===branchId).length;
  const hisCnt = (db.counselingHistories||[]).filter(c=>c.semesterId===semId && c.branchId===branchId).length;

  // 빈 학기(이 분원 데이터 없음) → 학기 목록에서 제거 시도
  if(stuCnt===0 && hisCnt===0){
    const cur = currentSemester();
    if(semId===cur.id){ toast('현재 진행 중인 학기는 목록에서 제거할 수 없습니다','err'); return; }
    // 다른 분원이 이 학기에 데이터를 갖고 있으면 목록에서 빼면 안 됨
    const usedByOthers = (db.semesterRecords||[]).some(r=>r.semesterId===semId)
      || (db.counselingHistories||[]).some(c=>c.semesterId===semId);
    if(usedByOthers){ toast('다른 분원이 이 학기 데이터를 사용 중이라 제거할 수 없습니다','err'); return; }
    openConfirm('학기 제거', `「${sem.name}」을(를) 목록에서 제거할까요?\n\n이 학기엔 데이터가 없습니다 (잘못 추가한 학기). 목록에서 사라집니다.`, ()=>{
      db.semesters = db.semesters.filter(s=>s.id!==semId);
      state.semId = db.semesters.some(s=>s.id===cur.id) ? cur.id : (db.semesters[0]?db.semesters[0].id:null);
      showSaving('학기 제거 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`${sem.name} 제거됨`:'저장 실패, 다시 시도하세요', ok?'ok':'err');
        buildShell(); render();
      });
    }, {yesLabel:'목록에서 제거'});
    return;
  }

  // 데이터 있는 학기 → 자기 분원 데이터만 삭제
  const msg = `정말 「${b?b.name:''} · ${sem.name}」 데이터를 삭제할까요?\n\n이 분원의 이 학기 학생 ${stuCnt}명, 상담이력 ${hisCnt}건, 신규/퇴원·담임변경 기록이 모두 사라집니다. 다른 분원과 다른 학기는 영향받지 않습니다.\n\n복구할 수 없습니다.`;
  openConfirm('학기 데이터 삭제', msg, ()=>{
    const keep = (arr)=> (arr||[]).filter(x=> !(x.semesterId===semId && x.branchId===branchId));
    db.semesterRecords     = keep(db.semesterRecords);
    db.counselingHistories = keep(db.counselingHistories);
    db.studentMovements    = keep(db.studentMovements);
    db.uploadBatches       = keep(db.uploadBatches);
    db.teacherChanges      = keep(db.teacherChanges);
    db.counselRejects      = keep(db.counselRejects);
    db.examClassStages     = keep(db.examClassStages);
    showSaving('학기 데이터 삭제 중…');
    saveDB().then(ok=>{
      hideSaving(); closeModal();
      toast(ok?`${sem.name} 데이터 삭제 완료`:'저장 실패, 다시 시도하세요', ok?'ok':'err');
      render();
    });
  }, {yesLabel:'영구 삭제'});
}
/* 현재 학기에서 n학기 전 */
function semesterBack(base, n){
  const order = ['spring','summer','fall','winter']; // 봄→여름→가을→겨울
  let year = base.year, idx = order.indexOf(base.key);
  for(let i=0;i<n;i++){ idx-=1; if(idx<0){ idx=order.length-1; year-=1; } }
  const key = order[idx];
  const label = SEASONS.find(s=>s.key===key).label;
  return { id:`sem_${year}_${key}`, name:`${year}년 ${label}학기`, year, key };
}
/* 현재 학기에서 n학기 후 */
function semesterForward(base, n){
  const order = ['spring','summer','fall','winter'];
  let year = base.year, idx = order.indexOf(base.key);
  for(let i=0;i<n;i++){ idx+=1; if(idx>=order.length){ idx=0; year+=1; } }
  const key = order[idx];
  const label = SEASONS.find(s=>s.key===key).label;
  return { id:`sem_${year}_${key}`, name:`${year}년 ${label}학기`, year, key };
}
/* db.semesters를 현재 학기 기준으로 최신화 (현재 + 직전 3학기 + 데이터 있는 과거학기 유지) */
function ensureSemesters(){
  if(!db.semesters) db.semesters = [];
  const cur = currentSemester();
  // 현재 학기는 항상 포함 (없으면 추가)
  if(!db.semesters.some(s=>s.id===cur.id)){
    db.semesters.push({ id:cur.id, name:cur.name });
  } else {
    const ex = db.semesters.find(s=>s.id===cur.id);
    if(ex.name!==cur.name) ex.name = cur.name;
  }
  // 실제 데이터(학생 레코드/상담)가 있는 과거 학기 + 현재 + 미래(수동 추가) 학기 유지
  const curRank = (()=>{ const o={spring:0,summer:1,fall:2,winter:3}; return cur.year*10+(o[cur.key]||0); })();
  const rankOf = id=>{ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0;
    const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0); };
  const usedSemIds = new Set([
    cur.id,
    ...((db.semesterRecords||[]).map(r=>r.semesterId)),
    ...((db.counselingHistories||[]).map(c=>c.semesterId)),
  ]);
  db.semesters = db.semesters.filter(s=> usedSemIds.has(s.id) || rankOf(s.id) > curRank);
  // 최신순 정렬
  const rank = id=>{
    const m = String(id).match(/sem_(\d+)_(\w+)/);
    if(!m) return 0;
    const order = {spring:0,summer:1,fall:2,winter:3};
    return parseInt(m[1],10)*10 + (order[m[2]]||0);
  };
  db.semesters.sort((a,b)=> rank(b.id)-rank(a.id));
}

/* ============================================================================
   ★ Supabase 연동 — 여러 컴퓨터에서 같은 데이터 공유
   ============================================================================
   동작 방식:
   - 앱 시작 시 Supabase에서 전체 데이터를 읽어 메모리(db)에 적재
   - 화면 렌더링은 기존처럼 메모리 db를 보고 그림 (렌더 코드 그대로 유지)
   - saveDB() 호출 시, 직전 스냅샷과 비교해 바뀐 행만 서버에 반영(upsert/삭제)
   ============================================================================ */
const SUPABASE_URL = 'https://hplndiuoohantbalixwu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xO8KB46SzMx8KeuEE-OVSw_su22mv9X';
let sb = null;              // supabase client
let dbSnapshot = null;      // 마지막으로 서버와 동기화된 상태(diff 비교용)

/* JS 컬렉션명 ↔ DB 테이블명 ↔ 행 매핑 정의 */
const TABLES = [
  { key:'branches',           table:'branches',             toRow:b=>({id:b.id,name:b.name}),
    fromRow:r=>({id:r.id,name:r.name}) },
{ key:'users', table:'users', toRow:u=>{ const r={id:u.id,username:u.username,role:u.role,branch_id:u.branchId,teacher_name:u.teacherName||null}; if(u.password!==undefined) r.password=u.password; return r; },
    fromRow:r=>({id:r.id,username:r.username,password:r.password,role:r.role,branchId:r.branch_id,teacherName:r.teacher_name,menus:r.menus,active:r.active!==false}) },
  { key:'semesters',          table:'semesters',            toRow:s=>({id:s.id,name:s.name}),
    fromRow:r=>({id:r.id,name:r.name}) },
  { key:'students',           table:'students',
    /* english_name 칸은 sql/student_english_name.sql 을 돌려야 생긴다. 칸이 없는데 보내면 학생 저장이
       통째로 실패하므로, 서버에서 읽어 본 결과 칸이 있을 때(STUDENT_ENG_COL)만 같이 보낸다. */
    toRow:s=>{ const r={id:s.id,code:s.code,name:s.name,school:s.school,grade:s.grade};
      if(STUDENT_ENG_COL && s.englishName!==undefined) r.english_name = s.englishName||null;
      if(STUDENT_PHONE_COL && s.parentPhone!==undefined) r.parent_phone = s.parentPhone||null; return r; },
    fromRow:r=>({id:r.id,code:r.code,name:r.name,school:r.school,grade:r.grade,englishName:r.english_name||'',parentPhone:r.parent_phone||''}) },
{ key:'semesterRecords',    table:'semester_records',     toRow:r=>({id:r.id,student_id:r.studentId,branch_id:r.branchId,semester_id:r.semesterId,class_name:r.className,class_label:r.classLabel,teacher:r.teacher,note:r.note,target_type:r.targetType,status:r.status,origin:r.origin,enroll_date:r.enrollDate,withdraw_date:r.withdrawDate,transfer:!!r.transfer,transfer_in:!!r.transferIn,transfer_to:r.transferTo||null,kind:r.kind||'regular',withdraw_reason:r.withdrawReason||null,withdraw_memo:r.withdrawMemo||null,grade:r.grade||null}),
    fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,className:r.class_name,classLabel:r.class_label,teacher:r.teacher,note:r.note,targetType:r.target_type,status:r.status,origin:r.origin,enrollDate:r.enroll_date,withdrawDate:r.withdraw_date,transfer:!!r.transfer,transferIn:!!r.transfer_in,transferTo:r.transfer_to,kind:r.kind||'regular',withdrawReason:r.withdraw_reason||null,withdrawMemo:r.withdraw_memo||null,grade:r.grade||''}) },
  { key:'counselingHistories',table:'counseling_histories', toRow:c=>({id:c.id,student_id:c.studentId,branch_id:c.branchId,semester_id:c.semesterId,date:c.date,type:c.type,content:c.content,counselor:c.counselor,batch_id:c.batchId,mistag:!!c.mistag}),
    fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,date:r.date,type:r.type,content:r.content,counselor:r.counselor,batchId:r.batch_id,mistag:!!r.mistag}) },
  { key:'studentMovements',   table:'student_movements',    toRow:m=>({id:m.id,student_id:m.studentId,branch_id:m.branchId,semester_id:m.semesterId,type:m.type,date:m.date,memo:m.memo}),
    fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,type:r.type,date:r.date,memo:r.memo}) },
  { key:'uploadBatches',      table:'upload_batches',       toRow:b=>({id:b.id,branch_id:b.branchId,semester_id:b.semesterId,kind:b.kind,file_name:b.fileName,uploaded_at:b.uploadedAt,added:b.added,dup:b.dup,skip:b.skip,payload:b.payload||null}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,kind:r.kind,fileName:r.file_name,uploadedAt:r.uploaded_at,added:r.added,dup:r.dup,skip:r.skip,payload:r.payload||null}) },
  { key:'teacherChanges',     table:'teacher_changes',      toRow:c=>({id:c.id,branch_id:c.branchId,semester_id:c.semesterId,class_name:c.className,from_teacher:c.fromTeacher,to_teacher:c.toTeacher,date:c.date}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,className:r.class_name,fromTeacher:r.from_teacher,toTeacher:r.to_teacher,date:r.date}) },
    { key:'segments', table:'segments', toRow:s=>({id:s.id,branch_id:s.branchId,semester_id:s.semesterId,stage:s.stage,sec1:s.sec1,sec2:s.sec2,sec3:s.sec3,sec4:s.sec4,updated_at:s.updatedAt}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,stage:r.stage,sec1:r.sec1,sec2:r.sec2,sec3:r.sec3,sec4:r.sec4,updatedAt:r.updated_at}) },
   { key:'mcExemptions', table:'mc_exemptions', toRow:e=>({id:e.id,student_id:e.studentId,branch_id:e.branchId,semester_id:e.semesterId,stage:e.stage}),
    fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,stage:r.stage}) },
    { key:'qappScores', table:'qapp_scores', toRow:s=>({id:s.id,branch_id:s.branchId,semester_id:s.semesterId,student_code:s.studentCode,student_name:s.studentName,class_label:s.classLabel,gubun:s.gubun,hoi:s.hoi,lesson:s.lesson,textbook:s.textbook,teacher:s.teacher,jumsu:s.jumsu,baejeom:s.baejeom,eungsi:s.eungsi,tonggwa:s.tonggwa,yeyak:s.yeyak,exam_date:s.examDate,fingerprint:s.fingerprint}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,studentCode:r.student_code,studentName:r.student_name,classLabel:r.class_label,gubun:r.gubun,hoi:r.hoi,lesson:r.lesson,textbook:r.textbook,teacher:r.teacher,jumsu:r.jumsu,baejeom:r.baejeom,eungsi:r.eungsi,tonggwa:r.tonggwa,yeyak:r.yeyak,examDate:r.exam_date,fingerprint:r.fingerprint}) },
    /* 내신반이 몇 회차인지 (사람이 반별로 지정). sql/exam_class_stages.sql — optional */
    { key:'examClassStages', table:'exam_class_stages', optional:true,
    toRow:r=>({id:r.id,branch_id:r.branchId,semester_id:r.semesterId,class_name:r.className,stage:r.stage}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,className:r.class_name,stage:r.stage}) },
    /* 상담 인정 제외(△). sql/counsel_rejects.sql 을 아직 안 돌렸어도 앱이 죽지 않게 optional */
    { key:'counselRejects', table:'counsel_rejects', optional:true,
    toRow:r=>({id:r.id,student_id:r.studentId,branch_id:r.branchId,semester_id:r.semesterId,stage:r.stage,content_key:r.contentKey,created_at:r.createdAt||null}),
    fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,stage:r.stage,contentKey:r.content_key,createdAt:r.created_at}) },
    /* 미통과 관리(서수원 전용). sql/retest.sql 을 아직 안 돌렸어도 앱이 죽지 않게 optional */
    { key:'retestItems', table:'retest_items', optional:true,
    toRow:r=>({id:r.id,branch_id:r.branchId,semester_id:r.semesterId,student_code:r.studentCode,student_name:r.studentName,class_label:r.classLabel,teacher:r.teacher,gubun:r.gubun,hoi:r.hoi,lesson:r.lesson,textbook:r.textbook,exam_date:r.examDate,jumsu:r.jumsu,baejeom:r.baejeom,eungsi:r.eungsi,yeyak:r.yeyak,item_key:r.itemKey}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,studentCode:r.student_code,studentName:r.student_name,classLabel:r.class_label,teacher:r.teacher,gubun:r.gubun,hoi:r.hoi,lesson:r.lesson,textbook:r.textbook,examDate:r.exam_date,jumsu:r.jumsu,baejeom:r.baejeom,eungsi:r.eungsi,yeyak:r.yeyak,itemKey:r.item_key}) },
    { key:'retestActions', table:'retest_actions', optional:true,
    toRow:a=>({id:a.id,branch_id:a.branchId,semester_id:a.semesterId,student_code:a.studentCode,item_key:a.itemKey,kind:a.kind,acted_on:a.actedOn,memo:a.memo||null,teacher:a.teacher||null,actor:a.actor||null}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,studentCode:r.student_code,itemKey:r.item_key,kind:r.kind,actedOn:r.acted_on,memo:r.memo,teacher:r.teacher,actor:r.actor}) },
    { key:'teacherOverrides', table:'teacher_overrides', toRow:o=>({id:o.id,branch_id:o.branchId,semester_id:o.semesterId,class_label:o.classLabel,gubun:o.gubun,teacher:o.teacher}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,classLabel:r.class_label,gubun:r.gubun,teacher:r.teacher}) },
    /* 시상관리 — MIP·BEST BOOK·BEST SPEECH 등록. sql/award_entries.sql 을 아직 안 돌렸어도 앱이 죽지 않게 optional.
       DT·AT 1등은 이 표에 안 남는다 — exam_scores에서 그때그때 계산해서 보여주는 값이라서다. */
    { key:'awardEntries', table:'award_entries', optional:true,
    toRow:e=>({id:e.id,branch_id:e.branchId,semester_id:e.semesterId,student_code:e.studentCode,student_name:e.studentName,class_name:e.className,teacher:e.teacher,category:e.category,reason:e.reason||null,created_by:e.createdBy||null}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,studentCode:r.student_code,studentName:r.student_name,className:r.class_name,teacher:r.teacher,category:r.category,reason:r.reason,createdBy:r.created_by}) },
    /* 베스트 스피치·베스트북 투표. sql/award_votes.sql 을 아직 안 돌렸어도 앱이 죽지 않게 optional.
       (투표자, 후보) 한 짝이 한 줄 — 득표수는 후보별로 줄 수를 세면 된다. */
    { key:'awardVotes', table:'award_votes', optional:true,
    toRow:v=>({id:v.id,branch_id:v.branchId,semester_id:v.semesterId,category:v.category,candidate_code:v.candidateCode,voter_username:v.voterUsername}),
    fromRow:r=>({id:r.id,branchId:r.branch_id,semesterId:r.semester_id,category:r.category,candidateCode:r.candidate_code,voterUsername:r.voter_username}) },
];

const MISSING_TABLES = new Set();   // 아직 Supabase에 안 만든 optional 표
let STUDENT_PHONE_COL = false;      // students 표에 parent_phone 칸이 있는지 (sql/student_parent_phone.sql)
let STUDENT_ENG_COL = false;        // students 표에 english_name 칸이 있는지 (loadDB에서 확인)
function blankDB(){
  return { users:[], branches:[], semesters:[], students:[],
           semesterRecords:[], counselingHistories:[], studentMovements:[],
           uploadBatches:[], teacherChanges:[], segments:[], mcExemptions:[],
           counselRejects:[], examClassStages:[], awardEntries:[], awardVotes:[] };
}
let db = null;

/* Supabase 클라이언트 초기화 */
function initSupabase(){
  if(sb) return sb;
  if(typeof supabase==='undefined' || !supabase.createClient){
    throw new Error('Supabase 라이브러리가 로드되지 않았습니다 (인터넷 연결 확인).');
  }
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  return sb;
}

/* 서버에서 전체 데이터 읽기 → 메모리 db.
   Supabase는 한 요청에 최대 1000행만 주므로, range()로 끝까지 페이지를 넘기며 전부 가져옴. */
/* 표를 전부 끝까지 받아 target 에 채운다. 처음 불러올 때(loadDB)와 자동 새로고침이 같이 쓴다.
   target 을 따로 받는 이유: 자동 새로고침은 받는 동안 화면이 쓰는 db 를 건드리면 안 되기 때문. */
async function fetchAllTables(target, missing){
  const PAGE = 1000;
  /* 표를 하나씩 순서대로 받으면 대기 시간이 전부 더해진다 — 동시에 받고 다 올 때까지 기다린다(통합관리 app.js 와 같은 방식) */
  await Promise.all(TABLES.map(async t=>{
    let all = [];
    let from = 0;
    let gone = false;
    while(true){
      const { data, error } = await sb.from(t.table).select('*').range(from, from+PAGE-1);
      if(error && t.optional){
        // 아직 만들지 않은 표 — 기능만 잠깐 쉬고 나머지는 그대로 쓴다
        console.warn('optional table missing', t.table, error.message||error);
        missing.add(t.key); gone = true; break;
      }
      if(error){ console.error('load fail', t.table, error); throw error; }
      const chunk = data || [];
      all = all.concat(chunk);
      if(chunk.length < PAGE) break;   // 마지막 페이지 (1000개 미만이면 끝)
      from += PAGE;
    }
    if(t.key==='students'){
      STUDENT_ENG_COL = all.length>0 && Object.prototype.hasOwnProperty.call(all[0],'english_name');
      STUDENT_PHONE_COL = all.length>0 && Object.prototype.hasOwnProperty.call(all[0],'parent_phone');
    }
    target[t.key] = gone ? [] : all.map(t.fromRow);
  }));
}
/* 불러온 데이터 후처리 — 처음 불러올 때와 자동 새로고침 때 똑같이 적용해야 화면이 안 달라진다 */
/* 담임 변경 예약 — 변경일이 아직 안 온 변경은 이력만 저장하고 반 담임은 그대로 둔다.
   예전엔 변경일을 미래로 넣어도 저장하는 순간 학생 담임이 바로 바뀌어, 아직 재직 중인
   이전 담임이 자기 반(실라버스·미통과 등)을 못 봤다. 이제 변경일이 오면 불러올 때마다
   '이전 담임으로 남은 학생'의 담임을 새 담임으로 바꿔 준다(저장은 관리자가 다음에 저장할 때 같이).
   · 반마다 변경일이 오늘 이전인 가장 늦은 변경 한 건만 본다(A→B→C 는 C 기준).
   · 이전 담임으로 남은 학생만 바꾼다 — 한 명만 따로 다른 선생님으로 둔 경우는 안 건드린다. */
/* 기존 today() 는 UTC 날짜라 한국 시간 0~9시엔 어제로 나온다 — 예약은 한국 날짜로 본다 */
function kstToday(){ const d=new Date(Date.now()+9*3600*1000); return d.toISOString().slice(0,10); }
function applyDueTeacherChanges(d){
  const td = kstToday();
  const last = new Map();
  /* 새 담임 본인이 들어오면 변경일 전이라도 그 반을 자기 반으로 미리 보여 준다(이 브라우저 메모리에서만 —
     이전 담임·관리자 화면과 DB 는 변경일까지 그대로). 내 반 현황·미통과·시험채점 등 모든 화면이 같은 학생 목록을 쓴다. */
  const me = (typeof session!=='undefined' && session && session.role==='teacher') ? teacherKey(session.teacherName||'') : '';
  (d.teacherChanges||[]).forEach(c=>{
    if(!c.date) return;
    if(c.date>td && !(me && teacherKey(c.toTeacher)===me)) return;
    if(teacherKey(c.fromTeacher)===teacherKey(c.toTeacher)) return;
    const k=c.branchId+'|'+c.semesterId+'|'+c.className, o=last.get(k);
    if(!o || String(c.date)>=String(o.date)) last.set(k,c);
  });
  if(!last.size) return;
  (d.semesterRecords||[]).forEach(r=>{
    const c=last.get(r.branchId+'|'+r.semesterId+'|'+r.className);
    if(c && r.teacher!==c.toTeacher && teacherKey(r.teacher)===teacherKey(c.fromTeacher)){
      r.teacher=c.toTeacher;
      if(String(c.date)<=td) DUE_TC_FIX.set(r.id,{teacher:c.toTeacher, c});   // 변경일이 지난 것만 DB 에 남긴다(미리보기는 제외)
    }
  });
}
/* 변경일이 지난 담임 변경을 DB 에도 써 둔다 — 예전엔 메모리에서만 바꾸고 불러온 직후 스냅샷을 찍어서
   '바뀐 것'으로 안 잡혀 저장이 한 번도 안 됐다. 그래서 학사관리 화면만 새 담임이고, 같은 DB 를 그대로
   읽는 통합관리의 몰입 시간표·실라버스는 계속 옛 담임으로 나왔다(2026-12-18 서수원 Victoria→James 3개 반).
   관리자(본사·분원) 계정이 열 때만 쓰고, 실라버스가 새 담임 몫으로 복사 안 돼 있으면 그때 같이 복사한다. */
const DUE_TC_FIX = new Map();
async function persistDueTeacherChanges(){
  if(!DUE_TC_FIX.size || typeof session==='undefined' || !session || !['admin','branch'].includes(session.role)) return;
  const items=[...DUE_TC_FIX.entries()]; DUE_TC_FIX.clear();
  const byT=new Map(), cls=new Map();
  items.forEach(([id,v])=>{ if(!id) return; (byT.get(v.teacher)||byT.set(v.teacher,[]).get(v.teacher)).push(id); cls.set(v.c.branchId+'|'+v.c.semesterId+'|'+v.c.className, v.c); });
  for(const [t,ids] of byT){
    for(let i=0;i<ids.length;i+=200){
      const { error }=await sb.from('semester_records').update({ teacher:t }).in('id', ids.slice(i,i+200));
      if(error){ console.warn('담임 변경 반영 실패',error); return; }
    }
  }
  if(dbSnapshot) (dbSnapshot.semesterRecords||[]).forEach(r=>{ const v=DUE_TC_FIX_DONE(items,r.id); if(v) r.teacher=v; });
  for(const c of cls.values()){ try{ await inheritTeacherData(c.branchId,c.semesterId,c.className,c.fromTeacher,c.toTeacher); }catch(e){ console.warn(e); } }
}
function DUE_TC_FIX_DONE(items,id){ const f=items.find(x=>x[0]===id); return f?f[1].teacher:null; }
function postProcessLoadedDB(d){
  applyDueTeacherChanges(d);
  /* 반 라벨은 명단을 올린 시점의 규칙으로 굳어 저장된다. 그래서 반이름 읽는 규칙을
     고쳐도(예: TT 를 화목으로 인식) 명단을 다시 올리기 전까지는 옛 라벨이 그대로 보였다.
     → 정규반은 반이름에서 매번 다시 만든다. 내신반·미배정은 이름 그대로 쓰므로 손대지 않는다. */
  (d.semesterRecords||[]).forEach(r=>{
    if((r.kind||'regular')==='exam' && r.className){
      /* 내신반도 이름에서 다시 만든다 — 명단을 다시 올리기 전에도 화면이 정리되게 */
      r.classLabel = examLabel(r.className) || r.classLabel;
    } else if((r.kind||'regular')!=='exam' && r.className && /^\s*\[/.test(r.className)){
      r.classLabel = classLabel(r.className) || r.classLabel;
    } else if(r.classLabel && /^\s*\[/.test(r.classLabel)){
      r.classLabel = classLabel(r.classLabel) || r.classLabel;   // 라벨 자리에 원본 반이름이 들어간 옛 데이터
    }
  });
 // 기존 퇴원생 보정: studentMovements.memo → rec.withdrawMemo 로 1회 이관
  (d.semesterRecords||[]).forEach(r=>{
    if(r.status!=='withdraw') return;
    if(r.withdrawMemo!=null) return;
    const mv = (d.studentMovements||[]).find(m=>m.studentId===r.studentId && m.branchId===r.branchId && m.semesterId===r.semesterId && m.type==='withdraw');
    let memo = (mv && mv.memo) || '';
    memo = memo.replace(/^\[[^\]]*\]\s*/, '').trim();   // [전출→…] / [사유] 접두사 제거
    if(memo==='퇴원 처리') memo='';
    r.withdrawMemo = memo;
  });
  markGapLeavers(d);
}
async function loadDB(){
  initSupabase();
  db = blankDB();
  MISSING_TABLES.clear();
  await fetchAllTables(db, MISSING_TABLES);
  postProcessLoadedDB(db);

  // 학기 자동 보강 (현재+직전 학기). 새로 추가된 학기는 서버에도 저장.
  ensureSemesters();
  dbSnapshot = JSON.parse(JSON.stringify(db));  // 기준 스냅샷
  persistDueTeacherChanges();   // 로그인 정보가 이미 있으면(새로고침) 여기서, 아니면 enterApp 에서
  await saveDB(); // ensureSemesters로 늘어난 학기 등 반영
}

/* ============================================================================
   자동 새로고침 — 다른 사람이 저장한 내용이 새로고침 없이 반영되게 한다.
   이 앱은 로그인할 때 데이터를 통째로 받아 이 브라우저 안에 들고 있어서, 다른 사람이 바꿔도
   내 화면은 그대로였다. 3분마다(그리고 다른 탭에 갔다 돌아왔을 때) 서버에서 다시 받아 바뀐 게
   있을 때만 화면을 다시 그린다.
   ★ 내가 입력·저장하던 걸 덮어쓰면 안 되므로 아래 경우엔 이번 차례를 건너뛴다:
     저장 중 / 팝업이 열려 있음 / 입력칸에 글자를 치는 중 / 내용이 바뀐(아직 안 올린) 입력칸이 있음 /
     저장 안 된 변경이 메모리에 남아 있음. 받아 오는 사이에 내가 저장했거나 입력을 시작했으면
     받은 것을 버린다(서버 응답이 저장 전 옛 값일 수 있어서). */
const AUTO_REFRESH_MS = 3*60*1000;     // 몇 분마다 (3분)
const FOCUS_REFRESH_MS = 60*1000;      // 탭에 돌아왔을 때는 마지막 갱신이 이보다 오래됐으면 바로
let _refreshBusy = false, _lastRefreshAt = Date.now(), _autoRefreshOn = false;
function dbSig(d){ return TABLES.map(t=>JSON.stringify((d&&d[t.key])||[])).join('|'); }
function refreshBlockedReason(){
  if(!session || !db || !dbSnapshot) return 'nodata';
  if(document.hidden) return 'hidden';
  if(SAVE_DEPTH>0) return 'saving';
  const ov = el('savingOverlay'); if(ov && ov.classList.contains('on')) return 'saving';
  const md = el('modalOverlay'); if(md && md.classList.contains('open')) return 'modal';
  const ae = document.activeElement;
  if(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type!=='button' && ae.type!=='submit') return 'typing';
  for(const f of document.querySelectorAll('#content input, #content textarea, #content select')){
    if(f.type==='file'){ if(f.files && f.files.length) return 'dirty'; continue; }
    if(f.type==='checkbox' || f.type==='radio'){ if(f.checked!==f.defaultChecked) return 'dirty'; continue; }
    if(f.tagName==='SELECT'){ if(Array.from(f.options).some(o=>o.selected!==o.defaultSelected)) return 'dirty'; continue; }
    if(f.value!==f.defaultValue) return 'dirty';
  }
  if(dbSig(db)!==dbSig(dbSnapshot)) return 'unsaved';
  return '';
}
async function refreshFromServer(){
  if(_refreshBusy || refreshBlockedReason()) return;
  _refreshBusy = true;
  try{
    const before = dbSig(dbSnapshot);
    const next = blankDB(), missing = new Set();
    await fetchAllTables(next, missing);
    postProcessLoadedDB(next);
    if(refreshBlockedReason()) return;              // 받는 사이에 입력·저장이 시작됨 → 버림
    if(dbSig(dbSnapshot)!==before) return;          // 받는 사이 내가 저장함 → 서버 응답이 옛 값일 수 있어 버림
    let changed = dbSig(next)!==before;
    /* 시험 점수(DT·AT)는 db 밖에 따로 들고 있어서, 시상관리를 보고 있으면 같이 다시 받는다 */
    const root = (parseRoute().parts[0]||'');
    if(root==='award' && AWARD_SCORE_CACHE[state.semId]){
      const old = JSON.stringify(AWARD_SCORE_CACHE[state.semId]);
      await awardLoadExamScores(state.semId);
      if(JSON.stringify(AWARD_SCORE_CACHE[state.semId])!==old) changed = true;
      if(refreshBlockedReason()) return;
    }
    if(!changed) return;                             // 바뀐 게 없으면 화면도 그대로 둔다(깜빡임·스크롤 튐 방지)
    TABLES.forEach(t=>{ db[t.key] = next[t.key]; });
    MISSING_TABLES.clear(); missing.forEach(k=>MISSING_TABLES.add(k));
    dbSnapshot = JSON.parse(JSON.stringify(db));
    const wy = window.scrollY, box = el('content'), cy = box ? box.scrollTop : 0;
    render();
    window.scrollTo(0, wy); if(box) box.scrollTop = cy;
    toast('다른 분이 수정한 내용을 반영했어요','ok');
  }catch(e){ console.warn('자동 새로고침 실패(다음 차례에 다시 시도)', e); }
  finally{ _refreshBusy = false; _lastRefreshAt = Date.now(); }
}
function startAutoRefresh(){
  if(_autoRefreshOn) return; _autoRefreshOn = true; _lastRefreshAt = Date.now();
  setInterval(()=>{ if(Date.now()-_lastRefreshAt >= AUTO_REFRESH_MS) refreshFromServer(); }, 30*1000);
  document.addEventListener('visibilitychange', ()=>{
    if(!document.hidden && Date.now()-_lastRefreshAt >= FOCUS_REFRESH_MS) refreshFromServer();
  });
}

/* ============================================================================
   교재관리(bk_students) 자동 동기화
   - 원무에서 신규 등록(재원) → bk_students upsert(재원)
   - 원무에서 퇴원 처리      → bk_students status='퇴원' (기록·미납은 그대로 유지, 절대 삭제 안 함)
   - 연결 키: bk_students.student_id = 회원코드(students.code)
   - 분원: 교재관리는 자체 코드 사용(아래 매핑). 새 분원을 열면 여기·books.js·books-app/index.html
     BRANCHES 세 곳에 다 추가해야 한다 — 하나라도 빠지면 그 분원만 교재관리에서 조용히 빠진다.
   ============================================================================ */
const BK_BRANCH_BY_NAME = {
  '남동탄':'namdongtanjls', '수원':'suwon_jls', '장안':'suwonjls2009',
  '서수원':'seosuwonjls', '운정1':'unjeongjls', '운정2':'unjeongjls2',
  '아산탕정':'asantangjeongjls', '탕정':'asantangjeongjls'
};
function bkBranchCode(branchId){
  const b=getBranch(branchId); if(!b) return null;
  const key=String(b.name||'').replace(/분원$/,'').trim();
  return BK_BRANCH_BY_NAME[key]||null;
}
function bkSemester(semId){
  const m=String(semId||'').match(/sem_(\d+)_(\w+)/); if(!m) return null;
  const yy=String(m[1]).slice(2), s={spring:'봄',summer:'여름',fall:'가을',winter:'겨울'}[m[2]];
  /* 겨울은 해를 걸친다 — 교재관리 학기 이름은 '26-27년겨울'(2026-12-10, books.js bkSemLabel 과 같게).
     예전엔 여기만 '26년겨울'로 만들어서 학사관리에서 신규생을 저장할 때마다 교재 명단에 옛 이름 학기가 새로 생겼고,
     교재관리 재무 화면 학기 필터에 '26년겨울'이 떠서 고르면 판매·입금처리가 전부 0으로 나왔다(2026-12-22). */
  if(m[2]==='winter') return yy+'-'+String(Number(m[1])+1).slice(2)+'년겨울';
  return s?(yy+'년'+s):null;
}
function bkDivision(grade, className){
  const cn=String(className||'').toUpperCase();
  const mm=cn.match(/\[?\s*([A-Z]+)/); const lv=mm?mm[1]:'';
  if(/^(IS|DS|LS|MS)/.test(lv)) return 'CHESS';
  return 'ACE';
}
/* 바뀐 semesterRecords만 교재관리로 반영 (saveDB 성공 후 호출). 실패해도 원무 저장엔 영향 없음.
   ★ 학기 보존 — bk_students는 (student_id, branch) 한 행 구조라, 학기가 바뀌면 이전 학기가 덮어써진다.
     그래서 덮어쓰기 전에 이전 학기 행을 bk_students_history에 스냅샷으로 남긴다.
     (교재관리 앱의 명단 업로드가 쓰는 방식과 동일. 교재앱 학기별 조회가 현재+history를 합쳐 보므로,
      가을 명단을 올려도 여름 학기 조회는 그대로 남는다.)
     스냅샷에 실패한 학생은 덮어쓰지 않고 건너뛴다 → 지난 학기가 유실되는 일은 없다. */
const BK_SNAP_COLS='student_id,name,contact,grade,class_name,semester,note,created_at,branch,division,status,updated_at,school';
async function mirrorToBooks(records){
  if(!sb || !records || !records.length) return;
  const nowIso=new Date().toISOString();
  const wdByBranch={};
  // 같은 학생이 여러 학기 행으로 한꺼번에 바뀌었으면 최신 학기 1건만 남긴다.
  // (한 배치 안에 (student_id,branch) 중복이 있으면 Supabase upsert가 통째로 실패한다)
  const upMap=new Map();
  for(const r of records){
    if((r.kind||'regular')==='exam') continue;              // 내신반은 교재 대상 아님 — 정규반 반정보를 덮어쓰지 않게 제외
    const st=getStudent(r.studentId); const code=st&&st.code?st.code:null; if(!code) continue;
    const bk=bkBranchCode(r.branchId); if(!bk) continue;   // 교재관리에 없는 분원 제외
    if(r.status==='active'){
      const key=code+'|'+bk, rank=semRank(r.semesterId);
      const prev=upMap.get(key);
      if(prev && prev._rank>rank) continue;                 // 이미 더 최신 학기 행을 잡아둠
      upMap.set(key,{ _rank:rank, row:{ student_id:code, branch:bk, name:st.name||'', grade:st.grade||null, school:st.school||null,
        class_name:r.classLabel||r.className||null, semester:bkSemester(r.semesterId),
        division:bkDivision(st.grade, r.className), status:'재원', updated_at:nowIso } });
    } else if(r.status==='withdraw'){
      (wdByBranch[bk]=wdByBranch[bk]||[]).push(code);
    }
  }
  let upserts=[...upMap.values()].map(v=>v.row);
  let snapFail=0, upFail=0;
  try{
    // ── 학기가 바뀌는 학생은 덮어쓰기 전에 이전 학기를 history로 백업 ──
    const byBranch={};
    upserts.forEach(u=>{ (byBranch[u.branch]=byBranch[u.branch]||[]).push(u); });
    const blocked=new Set();   // 백업 실패 → 덮어쓰지 않을 학생 ('학생코드|분원')
    for(const bk of Object.keys(byBranch)){
      const newSem=new Map(byBranch[bk].map(u=>[u.student_id,u.semester]));
      const ids=[...newSem.keys()]; const olds=[];
      for(let i=0;i<ids.length;i+=200){
        const chunk=ids.slice(i,i+200);
        const { data, error }=await sb.from('bk_students').select(BK_SNAP_COLS).eq('branch',bk).in('student_id',chunk);
        // 기존 행을 못 읽으면 학기가 바뀌는지 알 수 없다 → 안전하게 덮어쓰기 보류
        if(error){ console.error('교재관리 기존 명단 조회 실패', error); chunk.forEach(c=>blocked.add(c+'|'+bk)); snapFail++; continue; }
        if(data) olds.push(...data);
      }
      // 학기가 실제로 달라지는 행만 스냅샷 (같은 학기 재업로드는 백업할 필요 없음)
      const snapRows=olds.filter(o=> o.semester && newSem.get(o.student_id) && o.semester!==newSem.get(o.student_id));
      for(let i=0;i<snapRows.length;i+=200){
        const slice=snapRows.slice(i,i+200);
        const { error }=await sb.from('bk_students_history').insert(slice.map(o=>Object.assign({snapshot_at:nowIso},o)));
        if(error){ console.error('교재관리 학기 스냅샷 실패', error); slice.forEach(o=>blocked.add(o.student_id+'|'+bk)); snapFail++; }
      }
    }
    if(blocked.size) upserts=upserts.filter(u=>!blocked.has(u.student_id+'|'+u.branch));
    for(let i=0;i<upserts.length;i+=200){
      const { error }=await sb.from('bk_students').upsert(upserts.slice(i,i+200),{onConflict:'student_id,branch'});
      if(error){ console.error('교재관리 신규 반영 실패', error); upFail++; }
    }
    for(const bk of Object.keys(wdByBranch)){
      const codes=[...new Set(wdByBranch[bk])];
      for(let i=0;i<codes.length;i+=200){
        // 이미 교재관리에 있는 학생만 퇴원 표시(없으면 아무 행도 안 바뀜) — 기록·미납 그대로 보존
        const { error }=await sb.from('bk_students').update({status:'퇴원',updated_at:nowIso}).eq('branch',bk).in('student_id',codes.slice(i,i+200));
        if(error){ console.error('교재관리 퇴원 반영 실패', error); upFail++; }
      }
    }
  }catch(e){ console.error('교재관리 동기화 오류', e); upFail++; }
  // 조용히 실패하면 모르고 지나가므로, 실패했을 때만 알린다
  if(snapFail||upFail){
    toast(snapFail
      ? '교재관리 반영 일부 실패 — 지난 학기 백업이 안 돼서 해당 학생은 덮어쓰지 않았습니다. 새로고침 후 다시 저장해 주세요.'
      : '교재관리 반영에 일부 실패했습니다. 새로고침 후 다시 저장해 주세요.', 'err');
  }
}

/* 메모리 db를 서버에 동기화 — 직전 스냅샷과 비교해 바뀐 행만 upsert + 삭제된 행 delete.
   대량 데이터는 Supabase 요청 한도를 넘지 않게 잘게 나눠서 보냄(배치). */
/* 저장이 진행 중인지 — 자동 새로고침이 저장 도중에 데이터를 바꿔치기하지 않게 막는 용도 */
let SAVE_DEPTH = 0;
/* 회원코드 비교는 대소문자·공백을 무시한다 — 'u003263611' 과 'U003263611 ' 이 다른 학생으로 만들어져 같은 사람이 둘이 됐다.
   (통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 함수가 있다) */
function codeKey(v){ return String(v==null?'':v).replace(/\s/g,'').toUpperCase(); }
async function saveDB(){
  SAVE_DEPTH++;
  try{ return await _saveDBInner(); } finally{ SAVE_DEPTH--; }
}
async function _saveDBInner(){
  if(session && session.canEdit===false){ toast('뷰어 계정은 수정 권한이 없습니다',false); return false; }  // 읽기전용 게이트
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  /* 안전장치 — 새로 만든 학생이 이미 있는 학생과 같은 회원코드(대소문자·공백 무시)면 저장하지 않는다.
     같은 코드로 학생이 둘 생기면 상담·시험 이력이 갈라지고 한 학생이 두 번 세어진다(2026-12 오이레·운정2 수십 명).
     '임시-…' 코드는 학생마다 따로 발급되는 값이라 건너뛴다. */
  {
    const prevIds=new Set(((dbSnapshot&&dbSnapshot.students)||[]).map(x=>x.id));
    const seenK=new Map();
    (db.students||[]).forEach(s=>{ const k=codeKey(s.code); if(!k||/^임시-/.test(String(s.code||'').trim())) return; if(!seenK.has(k)) seenK.set(k,[]); seenK.get(k).push(s); });
    const bad=[...seenK.entries()].filter(([k,L])=> L.length>1 && L.some(s=>!prevIds.has(s.id)));
    if(bad.length){
      console.error('같은 회원코드 학생 중복 — 저장 막음', bad.map(([k,L])=>[k,L.map(s=>s.id)]));
      toast('같은 회원코드('+bad.slice(0,3).map(([k,L])=>L[0].code+' '+(L[0].name||'')).join(', ')+')의 학생이 이미 있어서 저장을 막았어요. 새로고침 후 다시 해보시고, 계속되면 알려주세요.','err');
      return false;
    }
  }
  const CHUNK = 200;  // 한 번에 보낼 최대 행 수
  let failed = false;
  const bkChangedRecs = [];   // 교재관리로 반영할 바뀐 명단(재원/퇴원) 행
  try{
    for(const t of TABLES){
      if(t.optional && MISSING_TABLES.has(t.key)) continue;   // 표가 아직 없으면 저장도 건너뛴다
      const cur = db[t.key] || [];
      const prev = (dbSnapshot && dbSnapshot[t.key]) || [];
      const curById = new Map(cur.map(x=>[x.id,x]));
      const prevById = new Map(prev.map(x=>[x.id,x]));
      // upsert 대상: 새로 생겼거나 내용이 바뀐 행
      const ups = [];
      for(const [id,row] of curById){
        const before = prevById.get(id);
        if(!before || JSON.stringify(before)!==JSON.stringify(row)){ ups.push(t.toRow(row)); if(t.key==='semesterRecords') bkChangedRecs.push(row); }
      }
      // 삭제 대상: 이전엔 있었는데 지금 없는 행
      const delIds = [];
      for(const id of prevById.keys()){ if(!curById.has(id)) delIds.push(id); }
      // upsert 배치 처리
      for(let i=0;i<ups.length;i+=CHUNK){
        const slice = ups.slice(i, i+CHUNK);
        const { error } = await sb.from(t.table).upsert(slice);
        if(error){ console.error('upsert fail', t.table, error); failed = true; }
      }
      // delete 배치 처리
      for(let i=0;i<delIds.length;i+=CHUNK){
        const slice = delIds.slice(i, i+CHUNK);
        const { error } = await sb.from(t.table).delete().in('id', slice);
        if(error){ console.error('delete fail', t.table, error); failed = true; }
      }
    }
    if(failed){
      toast('일부 데이터 저장에 실패했습니다. 새로고침 후 다시 시도하세요.','err');
      return false;  // 스냅샷 갱신 안 함 → 다음 저장에서 재시도
    }
    dbSnapshot = JSON.parse(JSON.stringify(db));  // 동기화 완료 → 스냅샷 갱신
    mirrorToBooks(bkChangedRecs);  // 교재관리 자동 반영(실패해도 원무 저장 성공엔 영향 없음)
    return true;
  }catch(e){ console.error('saveDB error', e); toast('서버 저장 중 오류가 발생했습니다','err'); return false; }
}

/* 전체 초기화 — 학생/상담/명단/이동/배치 비우고 분원·계정·학기는 유지 */
async function resetDB(){
  // 데이터성 테이블만 비움 (branches/users/semesters 유지)
  for(const key of ['students','semesterRecords','counselingHistories','studentMovements','uploadBatches']){
    db[key] = [];
  }
  ensureSemesters();
  await saveDB();
}
function uid(p){ return p+'_'+Math.random().toString(36).slice(2,9); }

/* ----- 세션 ----- */
const SESSION_KEY = 'jls_session_v1';
let session = null;
function loadSession(){ try{ session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); }catch(e){ session=null; } }
function setSession(s){ session = s; sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
function clearSession(){ session=null; sessionStorage.removeItem(SESSION_KEY); }

/* ---------- 로그인 · 비밀번호 (확인은 전부 서버에서) ----------
   users 표에서 비밀번호를 걷어냈다. sql/auth_stage1.sql 을 아직 안 돌렸으면
   RPC가 없으므로 예전 방식으로 자동 폴백한다. */
function rpcMissing(e){
  const m = String((e && (e.message || e.hint)) || '');
  return (e && e.code === 'PGRST202') || /Could not find the function|schema cache|does not exist/i.test(m);
}
function pwColumnExists(){ return (((db && db.users) || []).some(u => u.password !== undefined)); }
let _actorPw = null;                      // 이번 탭에서만 기억
async function actorPw(){
  if(_actorPw) return _actorPw;
  const p = window.prompt('본인 확인 — 로그인 비밀번호를 입력하세요:');
  if(p == null || !p) return null;
  _actorPw = p; return p;
}
/* 비밀번호 지정 — true / 취소하면 null */
async function setUserPwSafe(targetId, newPw){
  if(!sb){ try{ initSupabase(); }catch(e){ throw e; } }
  const me = db.users.find(u=>u.id===session.userId) || {};
  try{
    const ap = await actorPw(); if(ap == null) return null;
    const { error } = await sb.rpc('jls_set_password', {
      p_actor_login: me.username, p_actor_password: ap,
      p_target_id: String(targetId), p_new: newPw });
    if(error){ _actorPw = null; if(rpcMissing(error)) throw 'legacy'; throw error; }
    return true;
  }catch(e){
    if(e !== 'legacy') throw e;
    const { error } = await sb.from('users').update({ password:newPw }).eq('id', targetId);
    if(error) throw error;
    return true;
  }
}
/* menus 배열 → 인원현황 세부권한 6종. 세부 지정이 전혀 없으면 null(=전체 허용, 기존 동작 유지).
   구버전 키(inwon.hyeon/stu/counsel/set)도 새 6종으로 매핑(하위호환). */
function inwonPermsFromMenus(menusArr){
  let s; try{ s=new Set(Array.isArray(menusArr)?menusArr:JSON.parse(menusArr||'[]')); }catch(e){ s=new Set(); }
  const NEW=['inwon.roster','inwon.closing','inwon.students','inwon.segments','inwon.data','inwon.retest','inwon.retestup'];
  const OLD=['inwon.hyeon','inwon.stu','inwon.counsel','inwon.set'];
  if(!NEW.some(k=>s.has(k)) && !OLD.some(k=>s.has(k))) return null;   // 세부지정 없음 → 전체 허용
  return {
    roster:   s.has('inwon.roster')   || s.has('inwon.hyeon'),
    closing:  s.has('inwon.closing')  || s.has('inwon.hyeon'),
    students: s.has('inwon.students') || s.has('inwon.stu'),
    segments: s.has('inwon.segments') || s.has('inwon.counsel'),
    data:     s.has('inwon.data')     || s.has('inwon.set'),
    /* 미통과 관리는 나중에 생긴 메뉴다. 예전에 세부권한을 지정해 둔 계정에는
       이 키가 없으니, 그런 계정에는 안 열어 준다 (필요하면 계정관리에서 체크). */
    retest:   s.has('inwon.retest'),
    retestUp: s.has('inwon.retestup'),
  };
}
/* 현재 로그인 계정의 인원현황 세부권한 (db.users의 menus에서 계산). null이면 전체 허용 */
function curInwonPerms(){
  const u=(db.users||[]).find(x=> session && (x.id===session.userId || x.username===session.username));
  return inwonPermsFromMenus(u && u.menus);
}
const INWON_PALL={roster:1,closing:1,students:1,segments:1,data:1,retest:1,retestUp:1};

/* ============================================================================
   2. (시드 함수 제거됨 — 분원·계정·학기는 Supabase에서 관리)
   ============================================================================ */


/* ============================================================================
   3. 조회 / 계산 로직
   ============================================================================ */
function getBranch(id){ return db.branches.find(b=>b.id===id); }
function getStudent(id){ return db.students.find(s=>s.id===id); }
function currentSemId(){ return state.semId; }
/* 지난 학기인지 — 보고 있는 학기가 오늘 기준 현재 학기보다 과거면 true.
   과거 학기는 삭제·전체명단 업로드 잠금 (상담이력 추가 업로드는 허용).
   미래 학기(잘못 만든 다음 학기)는 과거가 아니므로 잠그지 않음. */
function semRank(id){
  const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0;
  const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0);
}
function isPastSemester(semId){
  if(state.migrationMode) return false; // 과거 데이터 이관 중엔 잠금 전체 해제
  const cur = currentSemester();
  return semRank(semId) < semRank(cur.id);
}
/* 지난 학기 보호 안내 팝업 — 잠금 해제 안내 포함 */
function lockedPastToast(){
  const tail = canUnlockPast()
    ? '정말 수정해야 하면, 데이터관리 화면 위쪽의 "🔓 지난 학기 잠금 해제"를 눌러 푸신 뒤 진행하세요.'
    : '수정이 필요하면 서수원분원 엄윤경 대리 계정에서만 잠금 해제가 가능합니다.';
  openConfirm('지난 학기는 잠겨 있습니다',
    '이미 마감된 지난 학기 데이터입니다.\n\n삭제와 전체명단 덮어쓰기는 막아두었습니다. (실수로 지난 장부가 날아가는 걸 방지)\n\n'+tail,
    ()=>{ closeModal(); }, {yesLabel:'확인', danger:false});
}
/* 지난 학기 잠금 해제 / 다시 잠그기 (이 세션 한정 — 새로고침하면 자동 재잠금) */
/* 지난 학기 잠금 해제 권한 — 서수원분원 엄윤경 대리(로그인 아이디 '엄윤경')만. 어드민 포함 그 외 전원 불가. */
function canUnlockPast(){ return !!(session && session.username==='엄윤경'); }
/* ── 분원 전환 (운영 담당자 전용) ──────────────────────────────────────────
   지난 학기 잠금을 풀 수 있는 사람은 한 명인데 그 계정이 한 분원에 묶여 있어서,
   다른 분원의 지난 학기를 손볼 방법이 아예 없었다. 그 계정에서만 분원을 바꿀 수 있게 한다.
   바꾼 분원은 이 브라우저 세션에서만 유효하고, 새로고침하면 원래 분원으로 돌아온다. */
let _opHomeBranch;
function opHomeBranchId(){
  if(_opHomeBranch===undefined) _opHomeBranch = (session && session.branchId) || null;
  return _opHomeBranch;
}
function buildOpBranchPick(){
  const box=el('opBranchPick'), sel=el('opBranchSelect');
  if(!box||!sel) return;
  if(!canUnlockPast() || session.role!=='branch'){ box.style.display='none'; return; }
  const home=opHomeBranchId();
  const list=(db.branches||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  box.style.display='flex';
  sel.innerHTML=list.map(b=>`<option value="${b.id}">${esc(b.name)}${b.id===home?' (내 분원)':''}</option>`).join('');
  sel.value=session.branchId;
  box.classList.toggle('away', session.branchId!==home);
  sel.onchange=()=> setOpBranch(sel.value);
}
function setOpBranch(bid){
  if(!canUnlockPast()) return;
  const home=opHomeBranchId();
  const doSwitch=()=>{
    // 세션 저장소는 안 건드린다 → 새로고침하면 원래 분원으로 돌아온다
    session.branchId=bid; state.viewBranchId=null; state.migrationMode=false;
    const cur=currentSemester();
    if(!(db.semesterRecords||[]).some(r=>r.branchId===bid && r.semesterId===state.semId)){
      if((db.semesters||[]).some(x=>x.id===cur.id)) state.semId=cur.id;
    }
    buildShell();
    if(location.hash==='#/branch') render(); else go('branch');   // 해시가 그대로면 hashchange 가 안 난다
    toast((getBranch(bid)||{}).name+' 로 전환했어요','ok');
  };
  if(bid===home){ doSwitch(); return; }
  openConfirm('다른 분원으로 전환할까요?',
    `${(getBranch(bid)||{}).name} 의 자료를 보고 고칠 수 있게 됩니다.\n`
    +'여기서 하는 등록·삭제·업로드는 모두 그 분원 것으로 저장됩니다.\n\n'
    +'(새로고침하면 내 분원으로 돌아옵니다)',
    ()=>{ closeModal(); doSwitch(); }, {yesLabel:'전환', danger:false});
}
function unlockPast(){
  if(!canUnlockPast()){
    openConfirm('권한 없음','지난 학기 잠금 해제는 서수원분원 엄윤경 대리 계정에서만 가능합니다.', ()=>closeModal(), {yesLabel:'확인', danger:false});
    return;
  }
  openConfirm('지난 학기 잠금을 풀까요?',
    '지난 학기 데이터를 삭제·덮어쓸 수 있게 됩니다.\n실수로 지난 명단이 바뀔 수 있으니 주의하세요.\n\n(새로고침하면 자동으로 다시 잠깁니다.)',
    ()=>{ state.migrationMode=true; closeModal(); toast('잠금 해제됨 — 이제 명단을 다시 올릴 수 있어요','ok'); render(); },
    {yesLabel:'잠금 해제', danger:true});
}
function relockPast(){ state.migrationMode=false; toast('다시 잠갔어요','ok'); render(); }

/* 한 학기 한 분원의 학기레코드 — 정규반(regular)만. 내신반(exam)은 인원 집계 전부 제외 */
function recordsOf(branchId, semId){
  return db.semesterRecords.filter(r=>r.branchId===branchId && r.semesterId===semId && (r.kind||'regular')!=='exam');
}
function activeRecordsOf(branchId, semId){
  return recordsOf(branchId,semId).filter(r=>r.status==='active');
}
/* 내신반(exam)만 — 표시용. 인원에 더하지 않고 "현재 내신반 N명"만 보여줄 때 사용 */
function examRecordsOf(branchId, semId){
  return db.semesterRecords.filter(r=>r.branchId===branchId && r.semesterId===semId && (r.kind||'regular')==='exam' && r.status==='active');
}
/* 상담률 계산용 — 정규반 active + 내신반 active 합친 레코드.
   인원/퇴원 집계엔 쓰지 말 것(그건 recordsOf/activeRecordsOf만). 상담률(calcRates) 전용. */
function rateRecordsOf(branchId, semId){
  // 상담률 분모엔 재원생 + 퇴원생(정규반) 모두 포함.
  // 퇴원생은 isTarget이 '퇴원월 이후 회차'를 알아서 제외하므로,
  // 퇴원 전에 했어야 할 회차의 펑크는 정직하게 분모에 잡힌다.
  return recordsOf(branchId, semId).concat(examRecordsOf(branchId, semId));
}
/* 특정 담임의 정규+내신 active 합본 (상담률용) */
function rateRecordsOfTeacher(branchId, semId, teacher){
  return rateRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
}

/* 학기 시작 월 (학기명에서 계절 추출) → [1번째달, 2번째달, 3번째달] */
function semesterMonths(semId){
  const sem = db.semesters.find(s=>s.id===semId);
  const name = sem ? sem.name : '';
  if(name.includes('겨울')) return [12,1,2];
  if(name.includes('봄'))   return [3,4,5];
  if(name.includes('여름')) return [6,7,8];
  if(name.includes('가을')) return [9,10,11];
  return [1,2,3];
}

/* 상담 회차와 실제 상담 날짜를 비교해 어느 학기 상담인지 판정.
   - HC1/HC2: 입학월 기준. (입학월 전달) ~ (학기 마지막 달) 사이면 인정.
              입학일 없으면 학기 첫 달 신규로 보고 첫 달의 전달부터 인정.
              그보다 전이면 이전 학기 상담 → 'prev'.
   - MC1~3: 기존대로 회차-월 비교. */
/* 상담 날짜(월·일) 하나를 놓고 그 회차가 이 학기 상담으로 맞는지 본다.
   'ok' 인정 · 'mistag' 저장은 하되 완료 집계에서 제외(△) · 'prev' 이 학기 상담 아님(미반영) */
function mcTimingAt(type, cMonth, cDay, semId, enrollDate){
  const months = semesterMonths(semId);            // 예: [6,7,8]

  if(type==='HC1' || type==='HC2'){
    // 입학월: 있으면 그 월, 없으면 학기 첫 달(시작신규생)
    const em = String(enrollDate||'').match(/\d{4}-(\d{1,2})/);
    const enrollM = em ? parseInt(em[1],10) : months[0];
    // 인정 시작월 = 입학월의 전달 (단, 학기 첫 달보다 앞서면 학기 첫 달의 전달로 맞춤)
    const baseM = Math.max(enrollM, months[0]);    // 입학월이 학기 첫 달보다 이르면 첫 달 기준
    const prevMonth = baseM===1 ? 12 : baseM-1;    // 그 달의 전달
    // 인정 범위: 전달 + 학기 3개월
    const okMonths = [prevMonth, ...months];
    return okMonths.includes(cMonth) ? 'ok' : 'prev';
  }

  const stageIdx = { MC1:0, MC2:1, MC3:2 }[type];  // 회차의 정상 '몇 번째 달'
  if(stageIdx==null) return 'ok';
  const slot = months.indexOf(cMonth);             // 상담월이 이 학기의 몇 번째 달인지
  if(slot===-1) return 'prev';                     // 학기 3개월에 없음
  const diff = stageIdx - slot;                    // 회차정상위치 - 실제상담위치
  if(diff <= 0) return 'ok';                       // 늦게 한 것 — 인정
  if(diff === 1){
    // 월말(25일 이후)에 다음 달 회차를 미리 한 경우는 정상으로 인정
    if(cDay >= 25) return 'ok';
    return 'mistag';
  }
  return 'prev';
}
/* ────────────────────────────────────────────────────────────────────────────
   달을 못 넘긴 상담 구제 — '그 달 첫 주에 올라온, 그 달과 안 맞는 MC는 전달 회차'

   선생님들이 그 달에 상담을 다 못 끝내고 다음 달 초에 몰아서 올리는 일이 잦다.
   예: 6월 MC1을 못 끝내고 7/1에 [MC1]로 올림 → 6월 상담으로 봐야 한다.

   예전엔 학기 3개월(6·7·8월) 밖 날짜를 무조건 버렸다. 그래서
     · 서수원 Sonya 선생님의 여름 MC3 25건이 전부 9/1자라 통째로 사라졌고
       (DT 성적표 안내 상담을 9/1 낮에 몰아서 올린 것)
     · Victoria 선생님의 MC1 2건도 9/2자라 빠졌다 — 내용엔 '여름학기 DSB1'이라 적혀 있었다
   그래서 그 달 기준 판정이 'prev'로 떨어지면, 상담일이 1~7일일 때만
   '전달 말일에 한 것'으로 보고 한 번 더 판정한다.

   ★ 저장되는 날짜는 원래 날짜(9/1) 그대로다 — 화면에는 실제 상담일이 보여야 한다.
   ★ 'mistag'(회차를 미리 당겨 쓴 것)일 때는 구제하지 않는다.
     전달로 옮기면 오히려 더 어긋난다.
   ★ HC는 입학월 기준이라 그대로 둔다. 9월에 올라온 HC는 가을 신규생 것이라
     여름학기에서 빠지는 게 맞다 (내용이 'Fall, 9/1 첫 등원'이었다).
   ──────────────────────────────────────────────────────────────────────────── */
const MC_GRACE_DAY = 7;                            // 다음 달 며칠까지 구제할지
function stageTimingCheck(type, dateStr, semId, enrollDate){
  const m = String(dateStr||'').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(!m) return 'ok';                              // 날짜 파싱 불가 → 인정
  const cMonth = parseInt(m[2],10), cDay = parseInt(m[3],10);
  const v = mcTimingAt(type, cMonth, cDay, semId, enrollDate);
  if(v !== 'prev') return v;
  if(cDay <= MC_GRACE_DAY && (type==='MC1' || type==='MC2' || type==='MC3')){
    const back = cMonth===1 ? 12 : cMonth-1;       // 전달
    if(mcTimingAt(type, back, 28, semId, enrollDate) === 'ok') return 'ok';  // 전달 말일에 한 것으로 봄
  }
  return 'prev';
}
/* 입학일(enrollDate)에서 월 추출. 없으면 null(=학기초부터 다닌 학생) */
/* 학기는 첫 달 1일이 아니라 '전달 말일'에 시작하기도 한다(2026 겨울학기는 11/30 시작). 그날 입학한 학생의 입학일이 11월로 찍혀
   겨울 학기의 어느 달(12·1·2월)에도 안 걸려, 전형현황은 '입학일 오류'로 띄우고 인원마감표 신규에서는 아예 사라졌다.
   그래서 학기 첫 달의 바로 전달 25일 이후 입학은 첫 달 입학으로 센다(저장된 날짜는 그대로 둔다 — MC_GRACE_DAY 와 같은 방식).
   통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 규칙이 있다. */
function semFirstMonthOf(semId){ const m=String(semId||'').match(/_(spring|summer|fall|winter)$/); return m?({spring:3,summer:6,fall:9,winter:12})[m[1]]:null; }
function enrollMonth(rec){
  if(!rec.enrollDate) return null;
  const m = String(rec.enrollDate).match(/\d{4}-(\d{1,2})/) || String(rec.enrollDate).match(/\d{4}\.(\d{1,2})/);
  if(!m) return null;
  const mo=parseInt(m[1],10);
  const dm=String(rec.enrollDate).match(/\d{4}[-.]\d{1,2}[-.](\d{1,2})/), day=dm?parseInt(dm[1],10):0;
  const first=semFirstMonthOf(rec.semesterId);
  const ym=String(rec.enrollDate).match(/(\d{4})/), lastDay=ym?new Date(+ym[1],mo,0).getDate():31;
  if(first && mo===(first===1?12:first-1) && day>=lastDay-6) return first;   // 마지막 7일 — semesterOfDate 와 같은 기준
  return mo;
}
/* 학기가 끝난 뒤, 다음 학기 명단에 올라가기 전에 나간 학생은 '전 학기 퇴원'으로 센다 (2026-12-14 운영자 결정).
   예전엔 퇴원일이 12월이면 가을학기 어느 달에도 안 걸려서 가을 마감 인원에는 '아직 다니는 사람'으로 남고, 겨울 명단에는 아예 없어
   '전 학기 마감 ≠ 이번 학기 시작' 불일치가 생겼다(운정1 25가을→겨울 20명). 지금은 아래 조건이면 gapLeft 표시를 달고
   withdrawMonth()가 그 학기의 마지막 달을 돌려준다 → 마감표·기간별 엑셀·퇴원 집계가 같이 바뀐다. 저장된 퇴원일은 그대로다.
     조건: 퇴원(전출 포함) · 퇴원월이 그 학기 바로 뒤 3달 안 · 다음 학기 명단이 그 분원에 올라와 있고 · 그 학생이 거기 없음
   다음 학기 명단에 있는 학생(12월에 나갔지만 겨울 명단에 남은 사람)은 겨울 퇴원으로 두니 두 번 세지 않는다.
   다음 학기 명단이 아직 안 올라온 분원은 건드리지 않는다. 통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 함수가 있다. */
function markGapLeavers(d){
  const key = id=>{ const m=String(id||'').match(/_(\d{4})_(spring|summer|fall|winter)$/); return m ? (+m[1])*10 + ({spring:1,summer:2,fall:3,winter:4})[m[2]] : 0; };
  const ids = (d.semesters||[]).map(s=>s.id).filter(id=>key(id)).sort((a,b)=>key(a)-key(b));
  const nextOf = new Map(); ids.forEach((id,i)=>{ if(ids[i+1]) nextOf.set(id, ids[i+1]); });
  const regs = (d.semesterRecords||[]).filter(r=>(r.kind||'regular')!=='exam');
  const inSem = new Set(), brSem = new Set();
  regs.forEach(r=>{ inSem.add(r.branchId+'|'+r.semesterId+'|'+r.studentId); brSem.add(r.branchId+'|'+r.semesterId); });
  const mvs = d.studentMovements||[];
  regs.forEach(r=>{
    r.gapLeft = false;
    if(r.status!=='withdraw') return;
    const ns = nextOf.get(r.semesterId);
    if(!ns || !brSem.has(r.branchId+'|'+ns) || inSem.has(r.branchId+'|'+ns+'|'+r.studentId)) return;
    let dt = r.withdrawDate;
    if(!dt){ const mv = mvs.find(m=>m.studentId===r.studentId && m.branchId===r.branchId && m.semesterId===r.semesterId && m.type==='withdraw'); dt = mv && mv.date; }
    const mm = dt && (String(dt).match(/\d{4}-(\d{1,2})/) || String(dt).match(/\d{4}\.(\d{1,2})/));
    const f = semFirstMonthOf(r.semesterId); if(!mm || !f) return;
    const pos = ((+mm[1]) - f + 12) % 12;
    if(pos >= 3 && pos <= 5) r.gapLeft = true;
  });
}
/* 퇴원월 추출 (withdrawDate 우선, 없으면 이동이력) */
function withdrawMonth(rec){
  if(rec.gapLeft){ const f=semFirstMonthOf(rec.semesterId); if(f) return ((f-1+2)%12)+1; }   // 학기 끝난 뒤 나간 학생 → 그 학기 마지막 달 (markGapLeavers)
  let d = rec.withdrawDate;
  if(!d){
    const mv = db.studentMovements.find(m=>m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw');
    d = mv && mv.date;
  }
  if(!d) return null;
  const m = String(d).match(/\d{4}-(\d{1,2})/) || String(d).match(/\d{4}\.(\d{1,2})/);
  return m ? parseInt(m[1],10) : null;
}
/* 그 달 1일 시점에 재원 중이었는지 — 학기초/월초 인원 계산에 공통으로 쓴다.
   같은 학기 안에서 퇴원했다가 복귀한 경우(퇴원일이 지금 입학일보다 빠름) 주의:
   복귀하면 입학일 칸이 복귀일로 덮어써져서 "학기초부터 있었다"는 기록 자체가
   사라진다. 그러면 원래 있던 첫 구간(~퇴원월)이 통째로 안 잡혀서, 학기초 인원이
   실제보다 1명씩 적게 나온다.
   (2026 여름 서수원 오윤진 — 6/30 퇴원(타학원 이동) 후 8/3 복귀. 입학일이 8월로
    남아서 6월 학기초 인원에서 1명 빠졌었다. 대시보드는 원래 이 문제가 없다 —
    입학일을 안 보고 '재원+퇴원+전출−신규−전입' 공식으로만 학기초를 구하기 때문.) */
/* 달 번호를 '그 학기 안에서 몇 번째 달'로 바꾸는 함수를 돌려준다.
   겨울학기는 12·1·2월이라 숫자로 비교하면 1월 < 12월 이 되어, 1·2월에 들어온 신규생이
   12월 시작 인원에 들어가고 1·2월에 나간 학생은 12월 시작에서 빠졌다
   (서수원 25-26 겨울 CHESS 시작 128이어야 하는데 123으로 나옴 — 마감 135는 맞았음).
   학기 밖 달은 학기 앞(-1)이나 뒤(길이)로 본다. 13월은 1월로 접는다. */
function monthOrdFn(semId){
  const months = semesterMonths(semId);
  return x=>{
    if(x==null) return null;
    x = ((x-1)%12)+1;
    const i = months.indexOf(x);
    if(i>=0) return i;
    return ((x - months[0] + 12) % 12) >= 6 ? -1 : months.length;
  };
}
function presentAtMonthStart(rec, m){
  const ord = monthOrdFn(rec.semesterId);
  const em = ord(enrollMonth(rec)), wm = ord(withdrawMonth(rec)), mm = ord(m);
  if(em!=null && wm!=null && wm<em) return mm<=wm || em<mm;   // 나갔다 돌아온 경우 — 두 구간 중 하나에 걸치면 그 달엔 있었던 것
  return (em==null || em<mm) && (wm==null || wm>=mm);
}
/* 변경월을 변경일(cutDay) 기준으로 앞/뒤 구간 실적으로 쪼갬.
   퇴원 책임: 변경일 당일까지(<=cutDay) = 이전 담임(마지막 수업이 이전 담임),
            변경일 다음날부터(>cutDay) = 새 담임.
   신규/등원: 변경일 당일부터(>=cutDay) = 새 담임이 받음. */
/* 담임 변경 달을 날짜로 쪼갤 때의 퇴원 달·일 — gapLeft 학생은 마지막 달 말일로 본다 */
function wdMonthOf(r){ return r.gapLeft ? withdrawMonth(r) : monthOfDate(r.withdrawDate); }
function wdDayOf(r){ return r.gapLeft ? 31 : dayOfDate(r.withdrawDate); }
function splitMonthForGroup(recs, month, cutDay){
  let monthStart = 0;
  const ordM = monthOrdFn(recs[0] && recs[0].semesterId);
  recs.forEach(r=>{
    const em = r.enrollDate ? monthOfDate(r.enrollDate) : null;
    const wm = r.withdrawDate ? monthOfDate(r.withdrawDate) : null;
    const enrolledBefore = (em==null || ordM(em)<ordM(month));
    const notLeftBefore  = (wm==null || ordM(wm)>=ordM(month));
    if(enrolledBefore && notLeftBefore) monthStart++;
  });
  // 신규: 변경일 전(<cutDay)은 이전 담임, 당일부터(>=cutDay)는 새 담임
  const newBefore = recs.filter(r=> monthOfDate(r.enrollDate)===month && dayOfDate(r.enrollDate)<cutDay).length;
  const newAfter  = recs.filter(r=> monthOfDate(r.enrollDate)===month && dayOfDate(r.enrollDate)>=cutDay).length;
  // 퇴원: 변경일 당일까지(<=cutDay)는 이전 담임, 다음날부터(>cutDay)는 새 담임
  const wdBefore  = recs.filter(r=> wdMonthOf(r)===month && wdDayOf(r)<=cutDay && !r.transfer).length;
  const trBefore  = recs.filter(r=> wdMonthOf(r)===month && wdDayOf(r)<=cutDay && r.transfer).length;
  const wdAfter   = recs.filter(r=> wdMonthOf(r)===month && wdDayOf(r)>cutDay && !r.transfer).length;
  const trAfter   = recs.filter(r=> wdMonthOf(r)===month && wdDayOf(r)>cutDay && r.transfer).length;
  const handover  = monthStart + newBefore - wdBefore - trBefore; // 인계 시점 인원
  return {
    before:{ monthStart, newCnt:newBefore, wd:wdBefore, tr:trBefore },
    after: { monthStart:handover, newCnt:newAfter, wd:wdAfter, tr:trAfter },
  };
}
/* ────────────────────────────────────────────────────────────────────────────
   퇴원율 — 학원 전체가 쓰는 한 가지 규칙
   ----------------------------------------------------------------------------
   퇴원율 = 순수 퇴원 ÷ 그 기간에 우리가 데리고 있던 인원

     · 전출(다른 분원으로 옮김)은 학원을 그만둔 게 아니라서 분자에서 뺀다.
       하지만 한때 우리 인원이었으므로 분모에는 넣는다.
     · 학기 전체 = 퇴원 ÷ (재원 + 퇴원 + 전출)
     · 한 달     = 그 달 퇴원 ÷ (월초 + 그 달 신규 + 그 달 전입)
     · 소수점 한 자리까지 보여준다.

   예전엔 화면마다 공식이 달랐다 — 같은 분원인데 숫자가 서로 안 맞았다.
     · 통합관리 대시보드는 분모에 전출을 넣었고, 학사관리 대시보드는 뺐다.
     · 학사관리 쪽은 정수로 반올림해서 1%p 가까이 벌어져 보였다.
     · 인원마감표의 '평균 퇴원율'은 월별 퇴원율을 그냥 평균내서,
       인원이 적은 달과 많은 달이 같은 무게로 들어갔다.
         학기초 100명 · 6월 1명 퇴원(1.0%) · 7월 0% · 8월 신규 10명 중 1명 퇴원(0.9%)
         → 단순평균은 0.6% 인데, 실제로는 2 ÷ 110 = 1.8% 다.
       그래서 학기 퇴원율은 전부 누적으로 바꿨다.
   ──────────────────────────────────────────────────────────────────────────── */
function wdRatePct(withdraw, base){ return base>0 ? Math.round(withdraw/base*1000)/10 : 0; }
/* 학기 전체 퇴원율 — 재원·퇴원·전출만 있으면 어디서든 같은 값이 나온다 */
function wdRateSem(active, withdraw, transfer){ return wdRatePct(withdraw, active+withdraw+(transfer||0)); }

/* 인원마감 — 한 그룹(강사 또는 레벨)의 월별 월초+신규/퇴원/퇴원율 계산.
   recs: 해당 그룹의 semesterRecords(재원+퇴원 모두 포함). months: [3,4,5] 등.
   첫 달 월초 = 학기초부터 다닌 인원(enrollMonth==null).
   이후 달 월초 = 전달(월초+신규) − 전달 퇴원.
   월별 퇴원율 = 그 달 퇴원 ÷ (월초+신규+전입). 학기 퇴원율은 누적으로 낸다. */
function monthlyClosing(recs, months, activeMonths, splits, moves, recsAt){
  // activeMonths: 담당 월 Set (그 외 빈칸). splits: 변경월 날짜쪼갬 정보 배열.
  // moves: 반이동 보정 {out:Map(month→cnt), in:Map(month→cnt)} — 컬럼엔 안 뜨고 다음달 월초에만 반영(반이동으로 인한 월초 변동).
  /* recsAt(월) → 그 달에 이 그룹이 실제로 맡고 있던 학생만. 학기 도중 담임이 바뀐 반 때문에 필요하다.
     예전엔 그룹 하나가 학기 내내 같은 명단을 쓴다고 보고 계산했다. 그래서 7월에 반을 넘겨받은
     강사의 6월 월초에 아직 남의 반이던 학생이 미리 들어갔고, 넘겨준 강사에게도 같은 학생이
     6월에 잡혀서 강사별 월초 합계가 그 반 인원만큼 분원 합계보다 커졌다.
     (2026 여름 장안 — 류영임 선생님이 6월까지만 근무하고 반 4개를 7/1에 나눠준 건에서 드러났다.
      김세광 선생님 6월 월초에 넘겨받을 반이 미리 얹혀 있었다.)
     안 넘기면(undefined) 예전처럼 학기 내내 같은 명단을 쓴다 — 레벨별·학년별 탭은 담임과 무관하다. */
  const recsOf   = (m)=> (recsAt ? (recsAt(m,false)||recs) : recs);   // 그 달에 하루라도 맡은 명단
  const startsOf = (m)=> (recsAt ? (recsAt(m,true)||recs)  : recs);   // 그 달 1일에 맡고 있던 명단
  const rosterKey = (rs)=> rs.map(r=>r.studentId).join('\u0001');
  /* 그 달 시작 시점에 이미 다니고 있던 사람 수 — splitMonthForGroup 의 월초와 같은 뜻 */
  const startCountAt = (rs, m)=> rs.filter(r=>presentAtMonthStart(r,m)).length;
  const startOfSem = startsOf(months[0]).filter(r=>presentAtMonthStart(r, months[0])).length;
  const splitByMonth = new Map();
  (splits||[]).forEach(sp=>{ if(!splitByMonth.has(sp.month)) splitByMonth.set(sp.month, []); splitByMonth.get(sp.month).push(sp); });
  const mvOut = (moves&&moves.out)||null, mvIn = (moves&&moves.in)||null;
  let carry = 0, prevMoveIn = 0, prevMoveOut = 0;
  /* 넘겨받은 인원 — 신규도 전입도 아닌데 월초가 늘어난 몫.
     담임 변경으로 반을 통째로 넘겨받으면 그 학생들은 '신규' 칸에 안 뜬다.
     그래도 그 달부터는 이 선생님이 데리고 있던 인원이라, 학기 퇴원율 분모에는 들어가야 한다.
     안 넣으면 넘겨받은 반에서 나간 학생까지 원래 반 인원으로만 나눠 퇴원율이 부풀어 오른다.
     (2026 여름 장안 김세광 선생님 — 7월에 12명을 넘겨받았는데 분모에 안 들어가서
      학기퇴원율이 17.2% 대신 21.7% 로 나왔다.) */
  let totGained = 0, seenActive = false, moveAcc = 0;
  const cells = [];
  months.forEach((m, idx)=>{
    const active = !activeMonths || activeMonths.has(m);
    const sp = splitByMonth.get(m);
    const R  = recsOf(m);                      // 이 달에 하루라도 맡은 명단
    const RS = startsOf(m);                    // 이 달 1일에 맡고 있던 명단
    /* 달 중간에 넘겨받은 인원 — 월초 칸엔 안 뜨지만 그 달 퇴원율 분모에는 들어간다.
       (7/15 에 12명을 받았으면 7월 월초는 그대로 두고 분모에만 12를 더한다.
        월초를 넘긴 쪽·받은 쪽 양쪽에 다 띄우면 그 달 강사 줄 합계가 반 인원만큼 커진다.) */
    const gainedThis = Math.max(0, startCountAt(R, m) - startCountAt(RS, m));
    let monthStart = idx===0 ? startOfSem : carry;
    /* 이 달부터 맡는 반이 생겼거나 넘겨준 반이 빠졌으면, 월초는 전달 월말을 그대로
       물려받을 수 없다. 그 달 명단으로 다시 센다. */
    /* moveAcc — 여기까지 쌓인 반이동 증감. 다시 셀 때 R(반 명단)에는 반이동이 안 들어 있어서
       더해 주지 않으면 옮겨 온 학생이 월초에서 사라진다. */
    if(idx>0 && recsAt && rosterKey(RS)!==rosterKey(startsOf(months[idx-1]))) monthStart = Math.max(0, startCountAt(RS, m) + moveAcc);
let newThis, tiThis=0, wdThis, trThis;
    if(sp && sp.length){
      /* 변경월: 담임이 바뀐 '그 반'만 날짜로 쪼갠다. 나머지 반은 평소처럼 센다.
         예전엔 이 선생님의 모든 학생에게 변경일을 들이댔다. 그래서 자기 반이 따로 있는 선생님이
         10/14 에 남의 반을 넘겨받으면, 자기 반에 10/2·10/7 에 들어온 신규생이 '변경일 전'이라며
         신규 칸에서 통째로 사라졌다(2026 가을 서수원 Mark·Lily — 신규 1명씩 빠졌는데 합계는 맞았다.
         그 학생은 어느 선생님 줄에도 안 잡힌 것이다). 전입도 같이 사라지던 것을 함께 바로잡는다.
         한 반이 같은 달에 받고(after) 넘기는(before) 경우를 위해 반마다 [시작일, 끝일) 구간으로 센다. */
      monthStart = Math.max(0, startCountAt(RS, m) + moveAcc);
      const byCls = new Map();
      sp.forEach(x=>{ const o = byCls.get(x.className) || { lo:1, hi:32, loW:0, hiW:32 };
        if(x.side==='after'){ o.lo = x.cutDay; o.loW = x.cutDay; } else { o.hi = x.cutDay; o.hiW = x.cutDay; }
        byCls.set(x.className, o); });
      const rest = R.filter(r=> !byCls.has(r.className));
      newThis = rest.filter(r=> enrollMonth(r)===m && !r.transferIn).length;
      tiThis  = rest.filter(r=> enrollMonth(r)===m && r.transferIn).length;
      wdThis  = rest.filter(r=> withdrawMonth(r)===m && !r.transfer).length;
      trThis  = rest.filter(r=> withdrawMonth(r)===m && r.transfer).length;
      byCls.forEach((o, cn)=>{
        const cr = R.filter(r=> r.className===cn);
        const dEnr = r=> dayOfDate(r.enrollDate), dWd = r=> wdDayOf(r);
        // 신규·전입: 받은 날(포함) ~ 넘긴 날(미포함). 퇴원: 받은 날 다음날 ~ 넘긴 날(포함).
        const inEnr = r=> enrollMonth(r)===m && dEnr(r)>=o.lo && dEnr(r)<o.hi;
        const inWd  = r=> withdrawMonth(r)===m && dWd(r)>o.loW && dWd(r)<=o.hiW;
        newThis += cr.filter(r=> inEnr(r) && !r.transferIn).length;
        tiThis  += cr.filter(r=> inEnr(r) &&  r.transferIn).length;
        wdThis  += cr.filter(r=> inWd(r)  && !r.transfer).length;
        trThis  += cr.filter(r=> inWd(r)  &&  r.transfer).length;
      });
} else {
      newThis = R.filter(r=> enrollMonth(r)===m && !r.transferIn).length;
      tiThis  = R.filter(r=> enrollMonth(r)===m && r.transferIn).length;
      wdThis  = R.filter(r=> withdrawMonth(r)===m && !r.transfer).length;
      trThis  = R.filter(r=> withdrawMonth(r)===m && r.transfer).length;
    }
const baseNew = monthStart + newThis + tiThis + gainedThis;
    const rate = wdRatePct(wdThis, baseNew);
    const moveOutThis = mvOut ? (mvOut.get(m)||0) : 0;   // 이 달 다른 반으로 나감 → 다음달 월초 −
    const moveInThis  = mvIn  ? (mvIn.get(m)||0)  : 0;   // 이 달 다른 반에서 들어옴 → 다음달 월초 +
    // 이 달 월초가 반이동 때문에 바뀐 것(= 전달의 in/out). 하이라이트/툴팁용.
    const startMoveIn  = idx===0 ? 0 : prevMoveIn;
    const startMoveOut = idx===0 ? 0 : prevMoveOut;
    /* 이 달 월초가 전달 월말보다 많으면, 그 차이만큼 신규·전입 아닌 경로로 들어온 것이다.
       담당을 시작한 첫 달은 그 자체가 분모의 출발점(firstStart)이라 세지 않는다. */
    if(active){
      /* 넘겨받은 반(월초가 전달 월말보다 많아진 몫) + 이 달 다른 반에서 옮겨 온 학생.
         둘 다 '신규' 칸엔 안 뜨지만 이 선생님이 데리고 있던 인원이라 분모에 들어가야 한다. */
      if(seenActive) totGained += Math.max(0, monthStart - carry);   // 월초 1일자로 넘겨받은 반
      totGained += moveInThis + gainedThis;                          // 반이동 + 달 중간에 넘겨받은 반
      seenActive = true;
    }
    if(active){
      cells.push({ month:m, monthStart, newThis, transferIn:tiThis, baseNew, withdraw:wdThis, transfer:trThis, rate, blank:false, startMoveIn, startMoveOut });
    } else {
      cells.push({ month:m, monthStart:0, newThis:0, transferIn:0, baseNew:0, withdraw:0, transfer:0, rate:0, blank:true, startMoveIn:0, startMoveOut:0 });
    }
    // 다음 달 월초 — 사람 수라 음수가 될 수 없다. 데이터가 어긋나도 '−1명'은 내보내지 않는다.
    carry = Math.max(0, baseNew - wdThis - trThis + moveInThis - moveOutThis);
    moveAcc += moveInThis - moveOutThis;
    prevMoveIn = moveInThis; prevMoveOut = moveOutThis;
  });
 const totWithdraw = cells.reduce((a,c)=>a+(c.blank?0:c.withdraw),0);
  const totTransfer = cells.reduce((a,c)=>a+(c.blank?0:c.transfer),0);
  const totNew = cells.reduce((a,c)=>a+(c.blank?0:c.newThis),0);
  const totTransferIn = cells.reduce((a,c)=>a+(c.blank?0:c.transferIn),0);
  /* 학기 퇴원율 = 누적. 월별 퇴원율의 평균이 아니다 (위 설명 참고).
     분모는 '이 학기에 이 그룹이 데리고 있던 인원' = 첫 달 월초 + 학기 내내 들어온 신규·전입 */
  const firstStart = cells.length ? (cells.find(c=>!c.blank)||{monthStart:0}).monthStart : 0;
  const avgRate = wdRatePct(totWithdraw, firstStart + totNew + totTransferIn + totGained);
  /* 월평균 퇴원율 — 월별 퇴원율을 그냥 평균낸 값(예전에 쓰던 방식).
     '한 달에 평균 몇 % 빠지나'를 보는 숫자라 학기퇴원율(누적)과 나란히 둔다.
     담당하지 않은 달(빈칸)과 학생이 아예 없던 달은 빼고 평균낸다 —
     넣으면 0% 가 섞여 들어가 실제보다 낮게 나온다. */
  const rated = cells.filter(c=> !c.blank && c.baseNew>0);
  const meanRate = rated.length
    ? Math.round(rated.reduce((a,c)=>a+c.rate,0)/rated.length*10)/10 : 0;
  return { cells, totWithdraw, totTransfer, totNew, totTransferIn, avgRate, meanRate };
}
/* 일별 집계 — 한 달의 날짜별 인원 추적 (퇴원율 집계표용).
   월초인원 = 이 달 전부터 다니고 이 달엔 아직 안 나간 학생.
   각 날짜: 신입(그날)/신입누계/기준학생수/퇴원(그날, 전출제외)/퇴원누계/퇴원율. */
function daysInMonth(year, month){ return new Date(year, month, 0).getDate(); }
function dayOfDate(s){ const m=String(s||'').match(/\d{4}-\d{1,2}-(\d{1,2})/); return m?parseInt(m[1],10):null; }
function monthOfDate(s){ const m=String(s||'').match(/\d{4}-(\d{1,2})-\d{1,2}/); return m?parseInt(m[1],10):null; }
function dailyClosing(recs, year, month){
  const days = daysInMonth(year, month);
  let startCount = 0;
  const ordM = monthOrdFn(recs[0] && recs[0].semesterId);
  recs.forEach(r=>{
    const em = r.enrollDate ? monthOfDate(r.enrollDate) : null;
    const wm = r.withdrawDate ? monthOfDate(r.withdrawDate) : null;
    const enrolledBefore = (em==null || ordM(em)<ordM(month));
    const notLeftBefore  = (wm==null || ordM(wm)>=ordM(month));
    if(enrolledBefore && notLeftBefore) startCount++;
  });
  let running = startCount, newAcc = 0, wdAcc = 0;
  const rows = [];
  for(let d=1; d<=days; d++){
    const newToday = recs.filter(r=> monthOfDate(r.enrollDate)===month && dayOfDate(r.enrollDate)===d).length;
    const wdToday  = recs.filter(r=> monthOfDate(r.withdrawDate)===month && dayOfDate(r.withdrawDate)===d && !r.transfer).length;
    const trToday  = recs.filter(r=> monthOfDate(r.withdrawDate)===month && dayOfDate(r.withdrawDate)===d && r.transfer).length;
    running += newToday;
    const base = running;
    running -= (wdToday + trToday);
    newAcc += newToday; wdAcc += wdToday;
    rows.push({ d, newToday, newAcc, base, wdToday, trToday, wdAcc, rate: base>0?(wdToday/base*100):0 });
  }
  return { startCount, rows, endCount:running };
}
/* 학생이 특정 단계 상담 대상인지 — 입학월 기준
   HC1/HC2: 신규·복귀생이면 입학월 상관없이 대상
   MC1/2/3: 입학월 이후의 MC만 대상 (예: 7월 입학 → MC1 제외, MC2·MC3 대상) */
/* ── 내신반 회차 판정 ────────────────────────────────────────────────────
   내신반은 내신 기간에만 도는 반이라 한 학기에 한 회차만 진행한다.
   그 회차를 '내신반 명단을 올린 달'로 잡는다. 가을학기(9·10·11)에 10월에
   올렸으면 MC2 — 내신반은 MC2만 보고, 그 학생들의 정규반 MC2는 자동으로 빠진다.
   회차를 못 알아내면 아무 회차도 대상이 아니다. 잘못 잡느니 안 잡는다. */
/* 내신반이 몇 회차인지는 '사람이 지정한 값'만 본다.
   추정은 전부 버렸다 —
   · 업로드한 달: 내신반이 열린 달이 아니라 엑셀을 사이트에 올린 날이다.
     8월에 여름학기 명단을 올리면 6월에 돌던 내신반까지 전부 MC3로 잡혔다.
   · 상담 기록: 상담이력이 학생·학기·회차 단위라 정규반 건인지 내신반 건인지
     구분이 안 된다. 정규반에서 한 MC1 때문에 내신반이 MC1로 잡히면
     그 학생들의 정규반 MC1이 통째로 빠져버린다.
   지정 안 한 내신반은 상담률에 아예 안 잡힌다. 정규반도 영향 없다. */
function examStageOf(rec){
  if((rec.kind||'regular')!=='exam') return null;
  const e=(db.examClassStages||[]).find(x=> x.branchId===rec.branchId
    && x.semesterId===rec.semesterId && x.className===rec.className);
  return (e && e.stage) || null;
}
/* 내신반 회차 지정/해제 — 분원 관리자만 */
function setExamStage(branchId, semId, className, stage){
  db.examClassStages = db.examClassStages || [];
  const i=db.examClassStages.findIndex(x=> x.branchId===branchId
    && x.semesterId===semId && x.className===className);
  if(!stage){ if(i>=0) db.examClassStages.splice(i,1); }
  else if(i>=0) db.examClassStages[i].stage=stage;
  else db.examClassStages.push({id:uid('exs'), branchId, semesterId:semId, className, stage});
}
function onExamStageChange(className, stage){
  if(!canEditExempt()){ toast('분원 관리자만 변경할 수 있습니다','err'); return; }
  if(MISSING_TABLES.has('examClassStages')){
    toast('sql/exam_class_stages.sql 을 먼저 실행해 주세요','err'); return; }
  setExamStage(activeBranchId(), state.semId, className, stage||null);
  showSaving('회차 저장 중…');
  saveDB().then(ok=>{ hideSaving(); toast(ok?'내신반 회차 저장됨':'저장 실패', ok?'ok':'err'); render(); });
}
/* 이 학생의 이 회차를 내신반이 맡고 있는가 */
function examCovers(studentId, branchId, semId, stage){
  return (db.semesterRecords||[]).some(x=> x.studentId===studentId && x.branchId===branchId
    && x.semesterId===semId && (x.kind||'regular')==='exam' && examStageOf(x)===stage);
}
function isTarget(rec, stage, semId){
  const sid = semId || (typeof state!=='undefined'?state.semId:null);
  const isExam = (rec.kind||'regular')==='exam';

  // 내신반: 내신 기간에만 도는 반이라 한 학기에 '한 회차'만 본다.
  //   그 회차 = 내신반 명단을 올린 달 (가을학기에 10월에 올렸으면 MC2).
  //   나머지 MC와 HC는 아예 대상이 아니다 → 상담률에 안 잡힌다.
  if(isExam){
    if(stage==='HC1'||stage==='HC2') return false;
    return examStageOf(rec) === stage;
  }

  // 사람이 하이픈으로 내린 회차 — 그냥 제외하고 거기서 끝(HC·MC 공통, 상담률 분모에서 빠짐).
  // 예전엔 MC만 이 처리를 했는데, 해피콜도 똑같이 하이픈으로 내려서 뺄 수 있어야 한다는
  // 요청으로 HC1·HC2도 같이 봄.
  if(isExempt(rec.studentId, rec.branchId, sid, stage)) return false;
  if(stage!=='HC1' && stage!=='HC2'){
    // 이 학생이 그 회차를 내신반에서 하는 중이면 정규반에선 대상 아님 (자동) — HC는
    // 애초에 내신반 자체가 대상이 아니라서(위에서 이미 걸러짐) 이 자동이관 개념이 없다.
    if(examCovers(rec.studentId, rec.branchId, sid, stage)) return false;
  }

  // 퇴원생: 퇴원월 이후의 MC 회차는 다닐 때가 아니었으므로 대상 아님.
  // (HC와 퇴원월 이전/같은 달 MC는 정상 판정 → 안 했으면 미완료로 분모에 잡힘)
  if(rec.status==='withdraw' && (stage==='MC1'||stage==='MC2'||stage==='MC3')){
    const wm = withdrawMonth(rec);
    if(wm!=null){
      const ms = semesterMonths(sid);
      const stgMonth = { MC1:ms[0], MC2:ms[1], MC3:ms[2] }[stage];
      const order = m => ms.indexOf(m);
      if(order(stgMonth) > order(wm)) return false;
    }
  }

  if(stage==='HC1'||stage==='HC2') return rec.targetType==='HCMC';
  const months = semesterMonths(sid);
  const mcMonth = { MC1:months[0], MC2:months[1], MC3:months[2] }[stage];
  const em = enrollMonth(rec);
  if(em==null) return true;
  return em <= mcMonth;
}
/* 이 학생의 이 회차가 정규반에서 면제됐는지 (= 내신반으로 넘어갔는지) */
function isExempt(studentId, branchId, semId, stage){
  return (db.mcExemptions||[]).some(e=>
    e.studentId===studentId && e.branchId===branchId &&
    e.semesterId===semId && e.stage===stage);
}
/* 면제 토글 — 분원관리자만. 있으면 해제, 없으면 추가 */
function toggleExemption(studentId, branchId, semId, stage){
  const ex = (db.mcExemptions||[]).find(e=>
    e.studentId===studentId && e.branchId===branchId &&
    e.semesterId===semId && e.stage===stage);
  if(ex){
    db.mcExemptions = db.mcExemptions.filter(e=>e!==ex);
  } else {
    (db.mcExemptions||(db.mcExemptions=[])).push({
      id:uid('ex'), studentId, branchId, semesterId:semId, stage });
  }
  saveDB();
}
/* ── 상담 인정 제외 (△) ───────────────────────────────────────────
   IMS 상담이력은 대괄호 태그만 있으면 무조건 완료(○)로 잡힌다. 그런데 막상 열어보면
   [MC3]부재중 이거나 기본 양식만 붙여넣은 것도 많다. 사람이 보고 '이건 상담이 아니다'
   라고 표시하면 △ 가 되고 상담률에서 빠진다.

   표시는 '그때 그 내용'에 붙는다(contentKey). 다음 업로드에서 그 단계 내용이 바뀌면
   지문이 달라져 표시가 저절로 풀린다 → 분원이 제대로 다시 쓰면 ○ 로 돌아온다.
   같은 파일을 다시 올려 내용이 그대로면 △ 가 그대로 유지된다. */
function csKey(txt){
  const t = String(txt||'').replace(/\s+/g,' ').trim();
  let h = 5381;
  for(let i=0;i<t.length;i++) h = ((h*33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36) + '.' + t.length;
}
/* 한 단계에는 상담 기록이 한 건만 남는다(업로드가 같은 단계를 덮어쓴다) */
function counselOf(studentId, branchId, semId, stage){
  return (db.counselingHistories||[]).find(c=>
    c.studentId===studentId && c.branchId===branchId &&
    c.semesterId===semId && c.type===stage);
}
function csRejected(studentId, branchId, semId, stage){
  const c = counselOf(studentId, branchId, semId, stage);
  if(!c) return null;
  const k = csKey(c.content);
  return (db.counselRejects||[]).find(r=>
    r.studentId===studentId && r.branchId===branchId &&
    r.semesterId===semId && r.stage===stage && r.contentKey===k) || null;
}
/* 학생이 특정 단계 완료했는지 */
function isDone(studentId, branchId, semId, stage){
  if(csRejected(studentId, branchId, semId, stage)) return false;   // 사람이 인정 안 한 건
  return db.counselingHistories.some(c=>
    c.studentId===studentId && c.branchId===branchId &&
    c.semesterId===semId && c.type===stage && !c.mistag);  // 오기재 의심은 완료로 치지 않음
}
/* 인정 제외는 분원 관리자와 통합관리(원장)가 할 수 있다 */
function canCsJudge(){ return session && (session.role==='branch' || session.role==='admin'); }
async function onCsReject(studentId, stage){
  if(!canCsJudge()){ toast('권한이 없습니다','err'); return; }
  const branchId = activeBranchId(), semId = state.semId;
  const c = counselOf(studentId, branchId, semId, stage);
  if(!c){ toast('상담 기록이 없습니다','err'); return; }
  if(csRejected(studentId, branchId, semId, stage)) return;
  (db.counselRejects||(db.counselRejects=[])).push({
    id:uid('cr'), studentId, branchId, semesterId:semId, stage,
    contentKey:csKey(c.content), createdAt:nowStamp() });
  const ok = await saveDB();
  render();
  toast(ok===false ? '저장에 실패했습니다' : '상담 인정에서 제외했습니다 — 상담률에 안 잡힙니다');
}
async function onCsRestore(studentId, stage){
  if(!canCsJudge()){ toast('권한이 없습니다','err'); return; }
  const branchId = activeBranchId(), semId = state.semId;
  const before = (db.counselRejects||[]).length;
  db.counselRejects = (db.counselRejects||[]).filter(r=> !(
    r.studentId===studentId && r.branchId===branchId &&
    r.semesterId===semId && r.stage===stage));
  if(db.counselRejects.length===before) return;
  const ok = await saveDB();
  render();
  toast(ok===false ? '저장에 실패했습니다' : '다시 상담으로 인정했습니다');
}
/* 학생의 상담 이력(특정 단계) */
function historiesOf(studentId, branchId, semId, stage){
  return db.counselingHistories.filter(c=>
    c.studentId===studentId && c.branchId===branchId &&
    c.semesterId===semId && (!stage || c.type===stage))
    .sort((a,b)=> a.date.localeCompare(b.date));
}

/*
  상담률 계산 — [전체 대상 건수 대비 완료 건수] 방식으로 통일.
  recs: active 학기레코드 배열.
  반환: { stages:{HC1:{target,done,rate}...}, totalTarget, totalDone, totalRate, incompleteStudents }
*/
function calcRates(recs, branchId, semId){
  const out = { stages:{}, totalTarget:0, totalDone:0, totalRate:0, incompleteStudents:0 };
  STAGES.forEach(s=> out.stages[s] = {target:0, done:0, rate:0});
  const incompleteSet = new Set();
  recs.forEach(rec=>{
    STAGES.forEach(stg=>{
      if(!isTarget(rec, stg, semId)) return;
      out.stages[stg].target++;
      out.totalTarget++;
      if(isDone(rec.studentId, branchId, semId, stg)){
        out.stages[stg].done++; out.totalDone++;
      } else {
        incompleteSet.add(rec.studentId);
      }
    });
  });
  STAGES.forEach(s=>{
    const st = out.stages[s];
    st.rate = st.target ? Math.round(st.done/st.target*100) : null;
  });
  out.totalRate = out.totalTarget ? Math.round(out.totalDone/out.totalTarget*100) : 0;
  out.incompleteStudents = incompleteSet.size;
  return out;
}

/* 인원 통계 — 학기초/신규/퇴원/현재/순증감
   학기초 인원 = 전체 명단 - 신규생 (학기 시작 시점 인원)
   현재 재원생 = status가 active 인 인원
   순증감 = 신규 - 퇴원 */
function headcountClean(branchId, semId){
  const recs = recordsOf(branchId, semId);
  const total = recs.length;
  const newRecs      = recs.filter(r=>(r.origin==='new' || r.origin==='return') && !r.transferIn);
  const transferInR  = recs.filter(r=>r.transferIn);
  const withdrawR    = recs.filter(r=>!r.transfer && (r.status==='withdraw' || (r.status==='active' && r.withdrawDate)));
  const transferR    = recs.filter(r=>r.status==='withdraw' && r.transfer);
  const activeR      = recs.filter(r=>r.status==='active');
 
  const newCnt = newRecs.length;
  const transferIn = transferInR.length;
  const withdraw = withdrawR.length;
  const transfer = transferR.length;
  const active = activeR.length;
  // 학기초 = 재원 + 퇴원 + 전출 − 신규 − 전입.
  // (복귀생처럼 학기 시작엔 있다가 중간에 퇴원·복귀한 학생도 학기초에 정확히 포함됨. 항상 재원과 아귀가 맞음)
  const startCount = active + withdraw + transfer - newCnt - transferIn;

  const ca = recs => countChessAce(recs);   // {chess, ace, total}
  const caNew=ca(newRecs), caTI=ca(transferInR), caWd=ca(withdrawR), caTr=ca(transferR), caAc=ca(activeR);
  // 학기초 CHESS/ACE 분리도 같은 식으로 계산 → 합계가 학기초 총원과 항상 일치
  const caStart = {
    chess: caAc.chess + caWd.chess + caTr.chess - caNew.chess - caTI.chess,
    ace:   caAc.ace   + caWd.ace   + caTr.ace   - caNew.ace   - caTI.ace,
    total: caAc.total + caWd.total + caTr.total - caNew.total - caTI.total,
  };

  return {
    start:startCount, newCnt, transferIn, withdraw, transfer, active,
    net:newCnt + transferIn - withdraw - transfer,
    // CHESS/ACE 분리 (각 카드별)
    ca: {
      start:     caStart,
      newCnt:    caNew,
      transferIn:caTI,
      withdraw:  caWd,
      transfer:  caTr,
      active:    caAc,
    }
  };
}

/* ============================================================================
   ACE 이관 (체스→에이스) — 2026 가을학기 신설.
   ----------------------------------------------------------------------------
   · 원래는 가을학기에 이관테스트를 보고 겨울학기부터 초5(예비초6)가 체스에서
     에이스로 넘어간다. 2026년만 예외로 여름→가을에 얼리버드 이관이 있었고,
     그 학생들도 11월 이관테스트를 다시 본다(1차/2차로 안 나눔 — 부장님 확인).
   · "이관했다"를 따로 저장하지 않는다. 학기마다 반 이름은 이미 저장되어 있으니
     "직전에 재원했던 학기엔 체스반, 이번 학기는 에이스반"이면 그게 곧 이관이다.
   · 이관 대상자 = 초5이면서 "체스 트랙"인 학생. 지금 체스반이거나, 이번 학기
     들어 체스→에이스로 이미 넘어간(얼리버드) 학생 둘 다 포함한다 — 얼리버드도
     11월에 다시 시험을 보기 때문. 초5인데 레벨이 높아 원래부터 에이스인 학생
     (예: 서수원 2명)은 체스 기록이 아예 없어서 자동으로 빠진다.
   · 학년 표기가 분원마다 "초등5"/"초5"/"5학년"로 제각각이라 숫자만 본다
     (CLAUDE.md 관습과 동일).
   · 코호트는 '그 가을학기'로 한 번 고정한다(2026-10, 운영자 확인). 겨울학기에
     이 화면을 봐도 같은 가을 명단을 계속 추적한다 — "지금 재원 중인 애들"만
     보면, 9월엔 초5·체스였는데 그 사이 퇴원한 학생이 통째로 안 보이게 된다
     (운영자: "9월부터 초등5학년 기준으로 이관율을 확인한다면서 그때 퇴원
     이미 한 애들은 왜 명단에 없냐"). 퇴원한 학생은 명단에서 빼지 않고
     맨 아래 '퇴원' 구역에 그대로 둔다.
   ============================================================================ */
const ACE_MOVE_SEASONS = ['fall','winter'];   // 대시보드 박스·메뉴는 가을·겨울학기에만 노출
function semSeasonOf(semId){ const m=String(semId||'').match(/sem_\d+_(\w+)/); return m?m[1]:''; }
function semYearOf(semId){ const m=String(semId||'').match(/sem_(\d+)_/); return m?+m[1]:0; }
function aceMoveSeasonOn(semId){ return ACE_MOVE_SEASONS.includes(semSeasonOf(semId)); }
function prevSemId(semId){
  const order=['spring','summer','fall','winter'];
  const y=semYearOf(semId), idx=order.indexOf(semSeasonOf(semId));
  if(idx<0) return null;
  return idx===0 ? `sem_${y-1}_winter` : `sem_${y}_${order[idx-1]}`;
}
function nextSemId(semId){
  const order=['spring','summer','fall','winter'];
  const y=semYearOf(semId), idx=order.indexOf(semSeasonOf(semId));
  if(idx<0) return null;
  return idx===3 ? `sem_${y+1}_spring` : `sem_${y}_${order[idx+1]}`;
}
function isGradeE5(grade){ return /5/.test(String(grade||'')); }
function aceSemName(semId){ const s=(db.semesters||[]).find(x=>x.id===semId); return s?s.name:semId; }
/* 운정1은 에이스(중등)반이 없어서, 초5 체스→에이스로 넘어가는 학생은 반이 아니라
   분원 자체를 운정2로 옮긴다 — 시스템엔 그냥 '전출'로만 남아서, 같은 분원 안에서
   전/후학기를 비교하는 아래 로직으로는 이 학생들이 안 잡힌다(운정1 이관 실적 누락).
   그래서 이 전출-전입 짝만 따로 찾아서 운정1 이관 실적에 얹어준다. */
const ACE_LINKED_TRANSFER = {br_unjeong1:'br_unjeong2'};
/* 코호트 고정 — 겨울학기에 봐도 같은 해 가을학기 기준으로 유지 */
function aceMoveCohortSemId(semId){
  return semSeasonOf(semId)==='winter' ? `sem_${semYearOf(semId)}_fall` : semId;
}
/* 이관 대상자 목록 — {rec, fallRec, withdrawn, early, ...} 배열.
   rec = 표시용 기준 레코드(재원 중이면 지금 학기 것, 퇴원했으면 가을학기 것).
   fallRec = 그 학생의 가을학기(코호트) 레코드 — '가을학기 레벨' 칸에 씀.
   withdrawn=true면 코호트 이후 퇴원. early=true면 이미 체스→에이스로 넘어감. */
function aceMoveCandidates(branchId, semId){
  const cohortSemId = aceMoveCohortSemId(semId);
  const prevId = prevSemId(cohortSemId);   // 가을의 직전 학기(여름) — 얼리버드 판정용
  const prevMap = new Map();
  if(prevId){
    db.semesterRecords.filter(r=>r.branchId===branchId && r.semesterId===prevId && (r.kind||'regular')!=='exam')
      .forEach(r=>prevMap.set(r.studentId, r));
  }
  // 코호트 기준 명단 — 가을학기 레코드는 재원/퇴원 가리지 않고 전부 본다(recordsOf, activeRecordsOf 아님)
  const cohortRecs = recordsOf(branchId, cohortSemId).filter(r=>{
    /* 학기 기록의 학년이 비어 있는 학생(전체명단에 학년 칸이 비었던 경우)이 이 명단에서 통째로 빠졌다 — 지준서(서수원 2026 가을).
       기록 학년이 비면 학생 정보의 학년으로 판단한다. */
    if(!isGradeE5(r.grade || (getStudent(r.studentId)||{}).grade)) return false;
    if(isChess(r.className)) return true;
    /* B레벨은 직전 학기 이력과 무관하게 조기 이관생으로 본다 — 초5 ACE
       진급시험 화면(ace-e5-grading.html)과 같은 기준. 직전 학기 체스
       이력으로만 판정하면, 직전 학기 기록이 아예 없는 신입생(전학·신규
       등록 등)이 이번 학기에 바로 B레벨로 들어와도 명단에서 빠진다 —
       그 화면 쪽은 이미 이 문제를 겪고 고쳐 둔 규칙이라 그대로 맞춘다.
       (A1/A2처럼 원래부터 에이스인 레벨은 여기 안 들어와야 해서 B만 본다.) */
    if(levelAlphaOf(r.className)==='B') return true;
    const prev = prevMap.get(r.studentId);
    return !!(prev && isChess(prev.className));
  });

  // 퇴원 판정은 "이번 학기 명단에 없음"만으로 단정하지 않는다 — 분원이 겨울학기
  // 명단을 아직 안 올렸을 뿐인 재원생까지 퇴원으로 잘못 떨어지기 때문. 가을·겨울
  // 두 학기(이 화면이 보는 범위) 안에서 status='withdraw'로 명시된 기록이 있을
  // 때만 진짜 퇴원으로 본다.
  /* 가을학기를 보는 중이면 가을에 나간 퇴원만 센다. 겨울에 나간 학생까지 넣으면 가을·겨울 숫자가 똑같아진다(2026-12-16). */
  const relevantSemIds = (semId===cohortSemId ? [cohortSemId] : [cohortSemId, nextSemId(cohortSemId)]).filter(Boolean);
  /* 한 학생이 같은 학기에 기록이 둘일 수 있다(9/10 퇴원 → 10/12 복귀 → 11/26 전출: 퇴원 기록 + 복귀·전출 기록, 운정1 변승우).
     진급 대상자는 사람 수라 한 명으로 세고, 기록은 전출(이관) 기록을 우선한다. */
  const cohortByStu = new Map();
  cohortRecs.forEach(r=>{ const p=cohortByStu.get(r.studentId); if(!p || (r.transfer && !p.transfer)) cohortByStu.set(r.studentId, r); });
  const list = [...cohortByStu.values()].map(fallRec=>{
    const curRec = (semId===cohortSemId) ? fallRec
      : db.semesterRecords.find(r=>r.studentId===fallRec.studentId && r.semesterId===semId && (r.kind||'regular')!=='exam');
    const wdRecs = db.semesterRecords.filter(r=>r.studentId===fallRec.studentId && r.branchId===branchId
      && (r.kind||'regular')!=='exam' && r.status==='withdraw' && relevantSemIds.includes(r.semesterId));
    let withdrawRec = wdRecs.find(r=>r.transfer) || wdRecs[0];   // 퇴원 기록이 둘이면 전출(이관) 기록을 먼저 본다
    /* 에이스가 없는 분원(운정1)은 초5 체스 학생을 에이스가 있는 분원(운정2)으로 '이관'한다.
       이관은 IMS 에서 전출로 찍혀(status=withdraw + transfer) 예전엔 그대로 '퇴원'으로 셌다(2026 겨울 운정1 77명 중 67명).
       전출 대상이 연결 분원이고, 그 분원에 이번 학기 정규반 기록이 있으며 거기서 퇴원하지 않았으면 퇴원이 아니라 '이관'으로 본다.
       이관 학생은 '진급'으로 센다(운정1에는 에이스가 없어 담임이 진급여부를 고르는 일이 없고, 이관 자체가 진급이다). */
    let curRecX = curRec, transferred = false;
    const linkedBr = ACE_LINKED_TRANSFER[branchId];
    if(withdrawRec && withdrawRec.transfer && linkedBr && withdrawRec.transferTo===linkedBr){
      const inLinked = db.semesterRecords.find(r=>r.studentId===fallRec.studentId && r.branchId===linkedBr
        && r.semesterId===semId && (r.kind||'regular')!=='exam');
      if(inLinked && inLinked.status!=='withdraw'){ transferred = true; withdrawRec = null; curRecX = inLinked; }
    }
    const withdrawn = !!withdrawRec;
    const dispRec = (curRecX && curRecX.status==='active') ? curRecX : fallRec;
    /* moved = 지금 에이스 반에 있다(겨울에 정식으로 진급한 학생 + 가을에 미리 간 학생 둘 다).
       early = 코호트인 가을학기 때 이미 에이스 반이었다 = 진짜 얼리버드(2026 여름→가을 조기 이관, B레벨 조기 이관).
       예전엔 둘을 한 값(early)으로 써서, 겨울에 정식 진급한 학생까지 전부 '얼리버드'로 보였다(서수원 겨울 62명). */
    const moved = !withdrawn && !isChess(dispRec.className);
    const early = !withdrawn && !isChess(fallRec.className);
    return {rec:dispRec, fallRec, curRec:(withdrawRec||curRecX), withdrawn, moved, early, transferred,
      prevClassName: prevMap.get(fallRec.studentId)?.className||null,
      prevClassLabel: prevMap.get(fallRec.studentId)?.classLabel||null};
  });

  const linkedTo = ACE_LINKED_TRANSFER[branchId];
  if(linkedTo && prevId){
    db.semesterRecords.filter(r=>r.branchId===branchId && r.semesterId===prevId && (r.kind||'regular')!=='exam'
      && r.status==='withdraw' && r.transfer && r.transferTo===linkedTo && isGradeE5(r.grade || (getStudent(r.studentId)||{}).grade) && isChess(r.className)
    ).forEach(prev=>{
      const cur = db.semesterRecords.find(r=>r.studentId===prev.studentId && r.semesterId===semId
        && r.branchId===linkedTo && r.status!=='withdraw' && (r.kind||'regular')!=='exam');
      if(cur && !isChess(cur.className)){
        list.push({rec:cur, fallRec:prev, withdrawn:false, moved:true, early:true,
          prevClassName:prev.className, prevClassLabel:prev.classLabel, movedBranch:true});
      }
    });
  }
  return list;
}
/* 진급 숫자 — 대시보드 카드와 'ACE 진급생' 화면이 같은 기준을 쓴다(둘이 다르게 세서 숫자가 어긋났다).
   · 진급 = 담임이 '진급여부 선택'에서 '진급'으로 확정한 학생(aceMoveStatusOf). 반이 에이스로 바뀐 것(moved)과는 따로다.
   · 진급률 = 진급 ÷ 대상자 전체(퇴원 포함). 퇴원한 학생도 '진급하지 못한 학생'으로 반영된다(운영자 2026-12-02:
     "진급률은 퇴원을 반영해야 됨"). 서수원 겨울 62÷67 = 92.5%. 한때 분모에서 퇴원을 뺐다가(62÷62=100%) 되돌렸다.
   · 진급/진급 안함/선택 전/퇴원 넷을 합치면 항상 대상자 전체가 된다.
   담임이 고른 값(ACE_MOVE_OUTCOMES)은 loadAceMoveOutcomes 로 불러온 뒤에만 맞다 — 안 불러왔으면 loaded=false. */
function aceMoveStats(branchId, semId){ return aceMoveStatsOf(aceMoveCandidates(branchId, semId), semId); }
/* 명단(list)을 받아 세는 쪽 — 담임 화면은 '내 반' 학생만 든 명단(ACE_MOVE_FULLLIST)을 넘기고, 대시보드는 분원 전체를 넘긴다. */
function aceMoveStatsOf(list, semId){
  const cohortSemId = aceMoveCohortSemId(semId);
  const loaded = ACE_MOVE_OUTCOMES_SEM===cohortSemId && ACE_MOVE_OUTCOMES_OK;
  const cnt = {promote:0, hold:0, undecided:0, withdraw:0};
  let wdTested=0, wdNoExam=0, holdTested=0;
  const wdTestedList=[], wdNoExamList=[];   // 퇴원 칸에 마우스를 올리면 누군지 보여주려고 명단도 같이 돌려준다
  const who = x=>{ const st=getStudent(x.rec.studentId)||{}; return [st.name||'', st.school||'', x.rec.teacher||''].filter(Boolean).join(' · '); };
  list.forEach(x=>{
    const st = aceMoveStatusOf(x);
    cnt[st]++;
    const tested = aceMoveTested(x.rec.studentId);
    if(st==='withdraw'){ if(tested){ wdTested++; wdTestedList.push(who(x)); } else { wdNoExam++; wdNoExamList.push(who(x)); } }
    if(st==='hold' && tested) holdTested++;
  });
  const total = list.length;
  return {total, loaded,
    promoted:cnt.promote, held:cnt.hold, heldTested:holdTested, waiting:cnt.undecided,
    withdrawn:cnt.withdraw, withdrawTested:wdTested, withdrawNoExam:wdNoExam, wdTestedList, wdNoExamList,
    early: list.filter(x=>x.early).length, moved: list.filter(x=>x.moved).length,
    rate: total ? Math.round(cnt.promote/total*1000)/10 : 0};
}

/* 담임별 집계 */
function teachersOf(branchId, semId){
  const recs = activeRecordsOf(branchId, semId);
  const allRecs = recordsOf(branchId, semId); // 퇴원 포함 전체
  const map = new Map();
  recs.forEach(r=>{
    if(!map.has(r.teacher)) map.set(r.teacher, []);
    map.get(r.teacher).push(r);
  });
 return [...map.entries()].map(([teacher, trecs])=>{
    const classes = new Set(trecs.map(r=>r.className));
    const rates = calcRates(rateRecordsOfTeacher(branchId, semId, teacher), branchId, semId);
    // 이 담임의 퇴원생 수 (status=withdraw, 같은 담임)
    const withdrawCnt = allRecs.filter(r=>r.teacher===teacher && r.status==='withdraw' && !r.transfer).length;
    const newCnt = trecs.filter(r=>r.origin==='new').length;
    // 퇴원율 — 한때 맡았던 전체 대비. 전출도 한때 맡았던 인원이라 분모에 넣는다
    const transferCnt = allRecs.filter(r=>r.teacher===teacher && r.status==='withdraw' && r.transfer).length;
    const withdrawRate = wdRateSem(trecs.length, withdrawCnt, transferCnt);
    return { teacher, recs:trecs, studentCount:trecs.length,
             classCount:classes.size, rates,
             withdrawCnt, transferCnt, newCnt, withdrawRate };
  }).sort((a,b)=> a.teacher.localeCompare(b.teacher,'ko'));
}

/* 전 분원 통합 담임 목록 — 같은 이름이라도 분원이 다르면 별개로 취급(분원명 병기) */
function allTeachers(semId){
  const out = [];
  db.branches.forEach(b=>{
    teachersOf(b.id, semId).forEach(t=>{
      out.push({ ...t, branchId:b.id, branchName:b.name });
    });
  });
  return out;
}
/* 전출-전입 매칭 검증 — 본사용.
   전출(분원A에서 transfer=true, transferTo=B)에 대응하는 전입(분원B에서 transferIn=true)이 있는지 회원코드로 대조.
   반환: { matched:[], unmatchedOut:[전출했는데 도착분원에 전입 없음], unmatchedIn:[전입인데 출발분원에 전출 없음] } */
function transferMatch(semId){
  const recs = db.semesterRecords.filter(r=>r.semesterId===semId && (r.kind||'regular')!=='exam');
  const outs = recs.filter(r=>r.status==='withdraw' && r.transfer);   // 전출들
  const ins  = recs.filter(r=>r.transferIn);                          // 전입들
  const codeOf = r=>{ const s=getStudent(r.studentId); return s?s.code:''; };

  const matched=[], unmatchedOut=[], unmatchedIn=[];
  const usedIn = new Set();

  outs.forEach(o=>{
    const code = codeOf(o);
    // 이 전출에 대응하는 전입: 도착분원(o.transferTo)에서 같은 회원코드로 전입한 레코드
    const match = ins.find(i=> codeOf(i)===code && i.branchId===o.transferTo && !usedIn.has(i.id));
    if(match){ usedIn.add(match.id); matched.push({out:o, in:match, code}); }
    else unmatchedOut.push({out:o, code});
  });
  // 전입인데 대응 전출 없는 것
  ins.forEach(i=>{
    if(usedIn.has(i.id)) return;
    const code = codeOf(i);
    const match = outs.find(o=> codeOf(o)===code && o.transferTo===i.branchId);
    if(!match) unmatchedIn.push({in:i, code});
  });
  return { matched, unmatchedOut, unmatchedIn };
}

/* 한 담임의 반별 집계 */
/* 반 카드 — 상담률 분모는 퇴원생까지 포함한다.
   담임 전체 진행률(rateRecordsOf)과 반 상세 표가 이미 퇴원생을 넣고 세는데
   반 카드만 재원생으로 세고 있어서, 반 카드가 전부 100%인데 담임 전체는 97%인
   상황이 생겼다. 빠진 학생이 어느 카드에도 안 나와서 화면에서 찾을 수가 없었다.
   학생 수는 그대로 재원생만 센다 — 인원 통계와 어긋나면 안 되므로 퇴원은 따로 적는다. */
function classesOf(branchId, semId, teacher){
  const recs = recordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  const map = new Map();
  recs.forEach(r=>{ if(!map.has(r.className)) map.set(r.className,[]); map.get(r.className).push(r); });
  return [...map.entries()].map(([className, crecs])=>{
    const rates = calcRates(crecs, branchId, semId);
    const act = crecs.filter(r=>r.status==='active');
    const base = act[0] || crecs[0];
    const label = base.classLabel || classLabel(className) || className;
    return { className, label, recs:crecs, studentCount:act.length,
             withdrawCount:crecs.length-act.length, rates };
  }).sort((a,b)=> a.label.localeCompare(b.label,'ko'));
}
/* ============================================================================
   4. 앱 상태 & 라우터
   ============================================================================ */
const state = { semId:null, route:null, branchSort:'active', teacherSort:'rate_desc', classSort:'rate_desc', allTeacherSort:'rate_desc', rosterTab:'new', closingTab:'teacher', closingMonth:null, rosterTeacher:'', rosterQuery:'', segStage:'MC1' };

const el = id => document.getElementById(id);
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fmt(n){ return (n==null?'–':n.toLocaleString()); }
function deltaHtml(n){
  const cls = n>0?'pos':n<0?'neg':'zero';
  const sign = n>0?'+':'';
  return `<span class="delta ${cls} num">${sign}${n}</span>`;
}
function rateColor(r){
  if(r==null) return 'var(--line-2)';
  if(r>=80) return 'var(--pos)';
  if(r>=50) return 'var(--brand)';
  if(r>=30) return 'var(--warn)';
  return 'var(--neg)';
}
function toast(msg, kind){
  const t = el('toast'); t.textContent = msg; t.className = 'show'+(kind?' '+kind:'');
  clearTimeout(t._tm); t._tm = setTimeout(()=> t.className='', kind==='err'?5000:2800);
}

/* 저장 중 전체 화면 오버레이 — 저장 끝나기 전 새로고침/조작 방지 */
function showSaving(msg){
  let ov = el('savingOverlay');
  if(!ov){
    ov = document.createElement('div');
    ov.id = 'savingOverlay';
    ov.innerHTML = `<div class="saving-box"><div class="saving-spin"></div><div class="saving-msg"></div>
      <div class="saving-warn">저장이 끝날 때까지 새로고침하거나 창을 닫지 마세요</div></div>`;
    document.body.appendChild(ov);
  }
  ov.querySelector('.saving-msg').textContent = msg || '저장 중…';
  ov.classList.add('on');
  // 저장 중 페이지 이탈 경고
  window.onbeforeunload = ()=> '저장 중입니다. 지금 나가면 데이터가 사라질 수 있습니다.';
}
function hideSaving(){
  const ov = el('savingOverlay');
  if(ov) ov.classList.remove('on');
  window.onbeforeunload = null;
}

/* 해시 라우트: #/admin , #/admin/branch/:bid , #/branch ,
   #/branch/teacher/:t , #/branch/class/:t/:c , #/data , #/accounts */
function parseRoute(){
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h ? h.split('/') : [];
  return { parts };
}
function go(path){ location.hash = '#/'+path; }
window.addEventListener('hashchange', render);
/* ===== 비밀번호 변경 / 초기화 ===== */
function openPrompt(title, msg, placeholder, onOk, opts={}){
  const type  = opts.inputType || 'text';
  const dval  = opts.defaultValue!=null ? String(opts.defaultValue) : '';
  const label = opts.label ? `<label style="display:block;font-size:12px;font-weight:600;color:var(--ink-2);margin-bottom:7px">${esc(opts.label)}</label>` : '';
  const hint  = opts.hint  ? `<div style="font-size:12px;color:var(--ink-3);margin-top:9px;line-height:1.5">${esc(opts.hint)}</div>` : '';
  openModal(`
    <div class="modal-head"><div><h3>${esc(title)}</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <p style="font-size:13.5px;color:var(--ink-2);line-height:1.65;white-space:pre-line;margin-bottom:16px">${esc(msg)}</p>
      ${label}
      <input id="promptInput" type="${type}" value="${esc(dval)}" placeholder="${esc(placeholder||'')}"
        style="width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:9px;font-size:14px;background:var(--surface-2);box-sizing:border-box;outline:none">
      ${hint}
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="promptOk">${esc(opts.okLabel||'확인')}</button>
    </div>`);
  const inp = el('promptInput');
  if(inp){ inp.focus(); inp.onkeydown = e=>{ if(e.key==='Enter') el('promptOk').click(); }; }
  el('promptOk').onclick = ()=> onOk(el('promptInput').value);
}
// 본인 비밀번호 변경 (현재 비번 확인 후 교체)
function changeMyPassword(){
  const cur = el('pwCur').value;
  const nw  = el('pwNew').value.trim();
  const nw2 = el('pwNew2').value.trim();
  const me = db.users.find(u=>u.id===session.userId);
  if(!me){ toast('세션이 만료되었습니다. 다시 로그인하세요.','err'); return; }
  if(!nw){ toast('새 비밀번호를 입력하세요','err'); return; }
  if(nw.length < 4){ toast('비밀번호는 4자 이상이어야 합니다','err'); return; }
  if(nw !== nw2){ toast('새 비밀번호가 서로 다릅니다','err'); return; }
  if(nw === cur){ toast('현재 비밀번호와 동일합니다','err'); return; }
  showSaving('비밀번호 변경 중…');
  (async ()=>{
    try{
      if(!sb) initSupabase();
      const { error } = await sb.rpc('jls_change_password', { p_login:me.username, p_old:cur, p_new:nw });
      if(error){ if(rpcMissing(error)) throw 'legacy'; throw error; }
      _actorPw = nw; hideSaving(); toast('비밀번호가 변경되었습니다','ok'); render();
    }catch(e){
      if(e==='legacy'){
        if(me.password !== cur){ hideSaving(); toast('현재 비밀번호가 올바르지 않습니다','err'); return; }
        me.password = nw;
        const ok = await saveDB(); hideSaving();
        toast(ok?'비밀번호가 변경되었습니다':'저장 실패, 다시 시도하세요', ok?'ok':'err'); render(); return;
      }
      console.error(e); hideSaving(); toast((e&&e.message)||'변경 실패','err');
    }
  })();
}

// 하위 계정 비밀번호 초기화 (admin→분원, 분원→담임·조교)
function resetAccountPassword(userId){
  const u = db.users.find(x=>x.id===userId);
  if(!u) return;
  const label = u.teacherName || (getBranch(u.branchId)?.name) || u.username;
  openPrompt('비밀번호 초기화', `${esc(label)} 계정의 새 비밀번호를 입력하세요.`, '새 비밀번호', (val)=>{
    const nw = (val||'').trim();
    if(!nw){ toast('비밀번호를 입력하세요','err'); return; }
    if(nw.length < 4){ toast('비밀번호는 4자 이상이어야 합니다','err'); return; }
    showSaving('비밀번호 저장 중…');
    setUserPwSafe(u.id, nw)
      .then(r=>{ hideSaving(); if(r===null) return; toast(`${label} 비밀번호가 변경되었습니다`,'ok'); closeModal(); render(); })
      .catch(e=>{ console.error(e); hideSaving(); toast('저장 실패: '+((e&&e.message)||''),'err'); });
  });
}
function myAccountCard(){
  return `
    <div class="panel" style="margin-bottom:16px">
      <h3 style="font-size:14.5px;font-weight:650;margin-bottom:4px">내 계정 비밀번호 변경</h3>
      <div class="pd" style="margin-bottom:14px">로그인한 본인 계정의 비밀번호를 바꿉니다.</div>
      <div class="acct-add">
        <div class="field"><label>현재 비밀번호</label><input id="pwCur" type="password" placeholder="현재 비밀번호"></div>
        <div class="field"><label>새 비밀번호</label><input id="pwNew" type="password" placeholder="4자 이상"></div>
        <div class="field"><label>새 비밀번호 확인</label><input id="pwNew2" type="password" placeholder="한 번 더"></div>
        <button class="btn primary" onclick="changeMyPassword()">변경</button>
      </div>
    </div>`;
}
function renderMyAccount(){
  crumbs([{label:'계정 관리'}]);
  el('content').innerHTML = `
    <div class="page-head"><h2>계정 관리</h2>
      <div class="sub">로그인한 본인 계정의 비밀번호를 변경할 수 있습니다.</div></div>
    ${myAccountCard()}`;
}
/* ============================================================================
   5. 로그인 / 로그아웃
   ============================================================================ */
async function doLogin(){
  const u = el('loginId').value.trim();
  const p = el('loginPw').value;
  if(!u||!p){ el('loginErr').textContent='아이디와 비밀번호를 입력하세요.'; return; }
  const lb = el('loginBtn');
  if(lb){ lb.disabled=true; lb.textContent='확인 중…'; }
  const done=()=>{ if(lb){ lb.disabled=false; lb.textContent='로그인'; } };
  el('loginErr').textContent='';
  let row=null;
  try{
    if(!sb) initSupabase();
    const { data, error } = await sb.rpc('jls_login', { p_login:u, p_password:p });
    if(error){ if(rpcMissing(error)) throw 'legacy'; throw error; }
    row = data || null;
  }catch(e){
    if(e==='legacy'){
      try{ if(!db) await loadDB(); }
      catch(err){ done(); el('loginErr').textContent='서버 연결에 실패했습니다.'; return; }
      const f=(db.users||[]).find(x=>x.username===u && x.password!=null && x.password===p);
      row = f ? {id:f.id,username:f.username,role:f.role,branch_id:f.branchId,teacher_name:f.teacherName} : null;
    }else{
      done(); el('loginErr').textContent=(e&&e.message)||'로그인에 실패했습니다.'; return;
    }
  }
  if(!row){ done(); el('loginErr').textContent='아이디 또는 비밀번호가 올바르지 않습니다.'; return; }
  try{ if(!db) await loadDB(); }
  catch(e){ done(); el('loginErr').textContent='데이터를 불러오지 못했습니다.'; return; }
  done();
  _actorPw = p;
  setSession({ userId:row.id, username:row.username, role:row.role, branchId:row.branch_id, teacherName:row.teacher_name||null });
  el('loginErr').textContent='';
  el('loginPw').value='';
  enterApp();
}
function logout(){
  if(new URLSearchParams(location.search).has('embed') && window.parent!==window){ try{ window.parent.postMessage({type:'jls-embed-logout'},'*'); }catch(e){} return; }
  clearSession(); location.hash=''; showLogin();
}

function showLogin(){ el('appView').style.display='none'; el('loginView').style.display='flex'; }
function applyReadOnlyBanner(){
  const ro = session && session.canEdit===false;
  let b=el('roBanner');
  if(ro && !b){
    b=document.createElement('div'); b.id='roBanner';
    b.style.cssText='position:sticky;top:0;z-index:60;background:#fff4e5;color:#8a5a00;border-bottom:1px solid #f0d9a8;padding:7px 14px;font-size:12.5px;font-weight:700;text-align:center';
    b.textContent='👁 읽기 전용 계정 — 조회만 가능해요. 수정·업로드·삭제는 되지 않습니다.';
    const av=el('appView'); av.insertBefore(b, av.firstChild);
  } else if(!ro && b){ b.remove(); }
}
function enterApp(){
  applyDueTeacherChanges(db);   // 통합앱 안에서는 DB 를 로그인 정보보다 먼저 받아서, 새 담임 미리보기는 여기서 한 번 더 적용
  persistDueTeacherChanges();
  el('loginView').style.display='none';
  el('appView').style.display='block';
  applyReadOnlyBanner();
  startAutoRefresh();
  const cur = currentSemester();
  // 통합앱 iframe으로 열렸으면 거기서 고른 학기를 그대로 이어받는다 (?sem=...)
  const _qs = new URLSearchParams(location.search).get('sem');
  state.semId = (_qs && db.semesters.some(s=>s.id===_qs)) ? _qs
    : (db.semesters.some(s=>s.id===cur.id) ? cur.id : (db.semesters[0] ? db.semesters[0].id : null));
  buildShell();
 const _P=curInwonPerms()||INWON_PALL;
  const branchHome = (_P.roster||_P.closing)?'#/branch' : _P.students?'#/students' : _P.segments?'#/segments-edit' : _P.data?'#/data' : '#/branch';
  const home = session.role==='admin' ? '#/admin'
    : session.role==='teacher' ? '#/myclasses'
    : session.role==='assistant' ? (canRetest() ? '#/retest' : '#/start')
    : branchHome;
  if(!location.hash || location.hash==='#' || location.hash==='#/'){
    location.hash = home;
  } else {
    // 로그인 계정이 갈 수 없는 경로면 홈으로 강제
    const root = location.hash.replace(/^#\//,'').split('/')[0];
    const allowedRoots = {
      admin:['admin','roster','closing','passrate-hub','accounts','award','textbook','syllabus'],
      teacher:['myclasses','segments','myaccount','branch','passrate','retest','award','textbook','syllabus'],
      assistant:['start','retest','retest-up'],
      branch:['branch','ban','acemove','roster','closing','data','students','start','passrate','segments-edit','teachers','retest','retest-up','award','textbook','syllabus']   // ban·acemove: 사이드바엔 있는데 여기 빠져 있어 주소로 바로 열면 홈으로 튕겼다(2026-12-21 허브 미리보기에서 바로 열기)
    }[session.role]||[];
   if(!allowedRoots.includes(root)) location.hash = home;
    else render();
  }
  /* 몰입 보강 알림 — 오늘 보강·완료 안 누른 지난 보강이 있는 담임에게 로그인 때 한 번(immersion-makeup.js, 2026-12-29) */
  if(typeof imkLoginPopup==='function') setTimeout(imkLoginPopup,800);
}
function openSidebar(){
  document.querySelector('.sidebar')?.classList.add('open');
  el('sbBackdrop')?.classList.add('show');
}
function closeSidebar(){
  document.querySelector('.sidebar')?.classList.remove('open');
  el('sbBackdrop')?.classList.remove('show');
}
/* ============================================================================
   6. 앱 셸 (사이드바, 학기 선택)
   ============================================================================ */
// 담임: 자기반 시험채점 열기 (grader 담임모드 · 자기반만 · 읽기전용)
// 새 탭 대신 같은 화면 안에서 전체화면 오버레이로 열고, 상단에 '‹ 뒤로' 바 제공 (인원현황/교재관리와 동일한 방식)
function openMyGrading(){
  const name = session.teacherName || '';
  if(!name){ toast('선생님 이름 정보가 없어 시험채점을 열 수 없어요','err'); return; }
  const url = '../grader.html?role=teacher'
    + '&branch=' + encodeURIComponent(session.branchId||'')
    + '&sem='    + encodeURIComponent(state.semId||'')
    + '&teacher='+ encodeURIComponent(name)
    + '&user='   + encodeURIComponent(session.username||'');
  let ov = document.getElementById('gradingOverlay');
  if(!ov){ ov = document.createElement('div'); ov.id='gradingOverlay'; document.body.appendChild(ov); }
  ov.setAttribute('style','position:fixed;inset:0;z-index:9000;background:#fff;display:flex;flex-direction:column');
  ov.innerHTML =
      '<div style="flex:0 0 46px;height:46px;display:flex;align-items:center;gap:14px;padding:0 16px;border-bottom:1px solid #ece8f5;background:#faf8fe">'
    +   '<button onclick="closeMyGrading()" style="border:1px solid #e3ddf2;background:#fff;color:#6b6385;font-weight:800;font-size:13px;padding:7px 14px;border-radius:9px;cursor:pointer;font-family:inherit">‹ 뒤로</button>'
    +   '<span style="font-size:13px;font-weight:800;color:#2a2440">시험채점</span>'
    +   '<a href="'+url+'" target="_blank" rel="noopener" style="margin-left:auto;font-size:12px;font-weight:700;color:#8b6ee8;text-decoration:none">새 탭으로 열기 ↗</a>'
    + '</div>'
    + '<iframe src="'+url+'" title="시험채점" allow="clipboard-write" style="flex:1;width:100%;border:0;background:#fff"></iframe>';
  document.body.style.overflow='hidden';
}
function closeMyGrading(){ const ov=document.getElementById('gradingOverlay'); if(ov) ov.remove(); document.body.style.overflow=''; }
function buildShell(){
  const isAdmin = session.role==='admin';
  const isTeacher = session.role==='teacher';
  const branch = isAdmin ? null : getBranch(session.branchId);
  el('sbScope').textContent = isAdmin ? '통합 관리자' : (isTeacher ? (branch?branch.name:'분원')+' 선생님' : (session.role==='assistant' ? (branch?branch.name:'분원')+' 조교' : (branch?branch.name:'분원')));
  el('sbAvatar').textContent = (session.username[0]||'U').toUpperCase();
  el('sbUserName').textContent = isAdmin ? '관리자' : (isTeacher ? (session.teacherName||session.username) : (branch?branch.name:session.username));
  el('sbUserRole').textContent = session.username;

  // 학기 선택 — 분원 계정만 '다음 학기 추가' 옵션 노출 (관리자·선생님은 보기 전용)
  buildOpBranchPick();
  const sel = el('semSelect');
  const isBranch = session.role==='branch';
  // 분원 계정: 자기 분원이 실제 쓰는 학기(데이터 있는 학기) + 현재 선택 + 오늘 학기만 표시 (다른 분원이 만든 빈 학기는 안 보임)
  let semList = db.semesters;
  if(isBranch){
    const keep = new Set(db.semesterRecords.filter(r=>r.branchId===session.branchId).map(r=>r.semesterId));
    if(state.semId) keep.add(state.semId);
    const cur=currentSemester(); if(cur) keep.add(cur.id);
    semList = db.semesters.filter(s=> keep.has(s.id));
    if(!semList.length){ const cur2=currentSemester(); semList = db.semesters.filter(s=> s.id===cur2.id); }
  }
  sel.innerHTML = semList.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')
    + (isBranch ? `<option value="__add_semester__">+ 학기 추가…</option>` : '');
  sel.value = state.semId;
  sel.onchange = ()=>{
    if(sel.value==='__add_semester__'){ sel.value=state.semId; goAddSemester(); return; }
    state.semId = sel.value; render();
  };
  // 학기 삭제 버튼 — 분원 계정만. 관리자·선생님은 숨김.
  const delBtn = el('semDelBtn');
  if(delBtn){
    delBtn.style.display = isBranch ? 'inline-flex' : 'none';
    delBtn.onclick = ()=> confirmDeleteSemester();
  }

  // 네비
  const nav = el('sbNav');
  const I = {
    dash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    data:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>',
    acct:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    stu:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>',
    roster:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
    closing:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7"/><rect x="13" y="6" width="3" height="11"/></svg>',
    teach:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    seg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  };
  if(isAdmin){
    nav.innerHTML = `
      <div class="sb-sect">관리</div>
      <div class="sb-item" data-nav="admin">${I.dash}<span>통합 대시보드</span></div>
      <div class="sb-item" data-nav="ban">${I.roster}<span>반배정표</span></div>
      <div class="sb-item" data-nav="roster">${I.roster}<span>신규·퇴원 명단</span></div>
      <div class="sb-item" data-nav="closing">${I.closing}<span>인원마감표</span></div>
      <div class="sb-item" data-nav="students">${I.stu}<span>학생관리</span></div>
      <div class="sb-sect">교재</div>
      <div class="sb-item" data-nav="textbook">${I.data}<span>교재리스트</span></div>
      ${sylVisible()?`<div class="sb-item" data-nav="syllabus">${I.roster}<span>실라버스</span></div>`:''}`;
} else if(isTeacher){
    nav.innerHTML = `
      <div class="sb-sect">선생님</div>
      <div class="sb-item" data-nav="myclasses">${I.dash}<span>내 반 현황</span></div>
      ${aceMoveSeasonOn(state.semId)?`<div class="sb-item" data-nav="acemove">${I.roster}<span>ACE 진급생</span></div>`:''}
      <div class="sb-item" data-nav="segments">${I.seg}<span>세그먼트</span></div>
      <div class="sb-item" data-nav="textbook">${I.data}<span>내 교재</span></div>
      ${sylVisible()?`<div class="sb-item" data-nav="syllabus">${I.roster}<span>실라버스</span></div>`:''}
      ${canRetest()?`<div class="sb-item" data-nav="retest">${I.roster}<span>미통과 관리</span></div>`:''}
      <div class="sb-item" onclick="openMyGrading()">${I.closing}<span>시험채점</span></div>
      <div class="sb-item" data-nav="award">${I.teach}<span>시상관리</span></div>
      <div class="sb-item" data-nav="myaccount">${I.acct}<span>계정 관리</span></div>`;
  } else if(session.role==='assistant'){
    nav.innerHTML = `
      <div class="sb-sect">조교</div>
      ${canRetest()?`<div class="sb-item" data-nav="retest">${I.roster}<span>미통과 관리</span></div>
      <div class="sb-item" data-nav="retest-up">${I.data}<span>성적 올리기</span></div>`:''}
      <div class="sb-item" data-nav="start">${I.stu}<span>STaRT 관리</span></div>`;
 } else {
    const P = curInwonPerms() || INWON_PALL;   // 세부메뉴 권한 (menus에서 계산, 없으면 전체)
    let nv='<div class="sb-sect">분원</div>';
    if(P.roster||P.closing){
      nv+=`<div class="sb-item" data-nav="branch">${I.dash}<span>Dashboard</span></div>
      <div class="sb-item" data-nav="ban">${I.roster}<span>반배정표</span></div>
      <div class="sb-sect">현황</div>`;
      if(P.roster)  nv+=`<div class="sb-item" data-nav="roster">${I.roster}<span>신규·퇴원 명단</span></div>`;
      if(P.closing) nv+=`<div class="sb-item" data-nav="closing">${I.closing}<span>인원마감표</span></div>`;
      if(P.closing && aceMoveSeasonOn(state.semId)) nv+=`<div class="sb-item" data-nav="acemove">${I.roster}<span>ACE 진급생</span></div>`;
    }
    if(P.students) nv+=`<div class="sb-sect">학생</div><div class="sb-item" data-nav="students">${I.stu}<span>학생관리</span></div>`;
    if(canRetest() && (P.retest||P.retestUp)){
      nv+=`<div class="sb-sect">미통과</div>`;
      if(P.retest)   nv+=`<div class="sb-item" data-nav="retest">${I.roster}<span>미통과 관리</span></div>`;
      if(P.retestUp) nv+=`<div class="sb-item" data-nav="retest-up">${I.data}<span>성적 올리기</span></div>`;
    }
    nv+=`<div class="sb-sect">교재</div><div class="sb-item" data-nav="textbook">${I.data}<span>교재리스트</span></div>`;
    if(sylVisible()) nv+=`<div class="sb-item" data-nav="syllabus">${I.roster}<span>실라버스</span></div>`;
    if(P.segments) nv+=`<div class="sb-sect">상담</div><div class="sb-item" data-nav="segments-edit">${I.seg}<span>세그먼트 공지</span></div>`;
    if(P.data){
      nv+=`<div class="sb-sect">설정</div><div class="sb-item" data-nav="data">${I.data}<span>데이터관리</span></div>`;
    }
    nav.innerHTML = nv;
  }
  nav.querySelectorAll('[data-nav]').forEach(it=>{
    it.onclick = ()=>{ closeSidebar(); go(it.dataset.nav); };
  });
}
function setActiveNav(key){
  document.querySelectorAll('.sb-item').forEach(it=>{
    it.classList.toggle('active', it.dataset.nav===key);
  });
}
function crumbs(items){
  el('crumbs').innerHTML = items.map((it,i)=>{
    const last = i===items.length-1;
    const sep = i>0 ? '<span class="c-sep">›</span>' : '';
    if(last) return sep+`<span class="c-cur">${esc(it.label)}</span>`;
    return sep+`<span class="c-link" data-go="${it.go||''}">${esc(it.label)}</span>`;
  }).join('');
  el('crumbs').querySelectorAll('[data-go]').forEach(c=>{
    c.onclick = ()=>{ if(c.dataset.go) go(c.dataset.go); };
  });
}

/* ============================================================================
   7. 메인 라우팅 — 권한 가드 포함
   ============================================================================ */
function render(){
   el('content').style.maxWidth = '';
  if(!session){ showLogin(); return; }
  const { parts } = parseRoute();
  const root = parts[0] || (session.role==='admin'?'admin':(session.role==='teacher'?'myclasses':(session.role==='assistant'?'start':'branch')));

  // 권한 가드
  // admin은 branch/teacher, branch/class (담임·반 상세)는 볼 수 있으나
  // branch 대시보드/데이터관리는 불가. branch는 admin/accounts 불가.
  if(session.role==='admin'){
    if(root==='branch' && parts[1]!=='teacher' && parts[1]!=='class'){ go('admin'); return; }
   if(root==='data'||root==='segments-edit'||root==='teachers'||root==='start'||root==='passrate'||root==='assistants'||root==='retest'||root==='retest-up'){ go('admin'); return; }
  }
  // 선생님: 자기 반 관련 화면만 (myclasses / branch teacher·class 상세)
if(session.role==='teacher'){
    const allowed = (root==='myclasses')
      || (root==='segments')
      || (root==='myaccount')
      || (root==='passrate')
      || (root==='retest')
      || (root==='acemove')
      || (root==='award')
      || (root==='textbook')
      || (root==='syllabus')
      || (root==='branch' && (parts[1]==='teacher' || parts[1]==='class'));
    if(!allowed){ go('myclasses'); return; }
  }
  if(session.role==='assistant'){
    if(root!=='start' && root!=='retest' && root!=='retest-up'){ go(canRetest()?'retest':'start'); return; }
  }
  if(session.role==='branch' && (root==='admin'||root==='accounts')){ go('branch'); return; }
  if((root==='retest'||root==='retest-up') && !canRetest()){ go(session.role==='admin'?'admin':(session.role==='teacher'?'myclasses':(session.role==='assistant'?'start':'branch'))); return; }
  // 분원 계정은 자기 분원 roster 상세만 (다른 분원 직접 접근 차단)
  if(session.role==='branch' && root==='roster' && parts[1]==='branch' && parts[2] && parts[2]!==session.branchId){ go('roster'); return; }
  if(session.role==='branch' && root==='closing' && parts[1]==='branch' && parts[2] && parts[2]!==session.branchId){ go('closing'); return; }

  const c = el('content');
  if(root==='admin'){
    if(parts[1]==='branch' && parts[2]){ setActiveNav('admin'); renderAdminBranchDetail(parts[2]); }
    else { setActiveNav('admin'); renderAdminDashboard(); }
  } else if(root==='accounts'){ setActiveNav('accounts'); renderAccounts(); }
  else if(root==='branch'){
    if(parts[1]==='teacher' && parts[2]){ setActiveNav('branch'); renderTeacherDetail(decodeURIComponent(parts[2])); }
    else if(parts[1]==='class' && parts[2] && parts[3]){ setActiveNav('branch'); renderClassDetail(decodeURIComponent(parts[2]), decodeURIComponent(parts[3])); }
    else { setActiveNav('branch'); renderBranchDashboard(); }
  } else if(root==='ban'){ setActiveNav('ban'); renderBanTable(); }
  else if(root==='acemove'){ setActiveNav('acemove'); renderAceMove(); }
  else if(root==='data'){ setActiveNav('data'); renderDataManagement(); }
  else if(root==='students'){ setActiveNav('students'); renderStudentManagement(); }
  else if(root==='roster'){
    if(parts[1]==='branch' && parts[2]){ setActiveNav('roster'); renderRosterDetail(parts[2]); }
    else { setActiveNav('roster'); renderRoster(); }
  }
  else if(root==='closing'){
    // 관리자: closing/branch/:id, 분원: closing (자기 분원)
    if(session.role==='admin'){
      if(parts[1]==='branch' && parts[2]){ setActiveNav('closing'); renderClosing(parts[2]); }
      else { setActiveNav('closing'); renderClosingHub(); }
    } else { setActiveNav('closing'); renderClosing(session.branchId); }
  }
  else if(root==='teachers'){ setActiveNav('teachers'); renderTeacherAccounts(); }
else if(root==='segments-edit'){ setActiveNav('segments-edit'); renderSegmentEdit(); }
  else if(root==='segments'){ setActiveNav('segments'); renderSegmentView(); }
  else if(root==='start'){ setActiveNav('start'); renderStart(); }
  else if(root==='passrate'){ setActiveNav('passrate'); renderPassrate(); }
  else if(root==='passrate-hub'){
    if(parts[1]==='branch' && parts[2]){ setActiveNav('passrate-hub'); renderPassrate(parts[2]); }
    else { setActiveNav('passrate-hub'); renderPassrateHub(); }
  }
  else if(root==='retest'){ setActiveNav('retest'); renderRetest(); }
  else if(root==='retest-up'){ setActiveNav('retest-up'); renderRetestUpload(); }
  else if(root==='textbook'){ setActiveNav('textbook'); renderTextbook(); }
  else if(root==='syllabus'){
    /* 메뉴가 안 보이는 계정이 주소로 들어오면 홈으로 — 2단계가 끝나기 전까지는 엄윤경 계정만(syllabus.js) */
    if(!sylVisible()){ go(session.role==='teacher'?'myclasses':'branch'); return; }
    setActiveNav('syllabus'); renderSyllabus();
  }
  else if(root==='myaccount'){ setActiveNav('myaccount'); renderMyAccount(); }
  else if(root==='myclasses'){ setActiveNav('myclasses'); renderTeacherHome(); }
  else if(root==='award'){ setActiveNav('award');
    if(session.role==='teacher' || (awardIsDualRole() && state.awardViewAs==='teacher')) renderTeacherAward();
    else if(session.role==='admin') renderHqAward();
    else renderAdminAward();
  }
  else if(root==='myaccount'){ setActiveNav('myaccount'); renderMyAccount(); }
  else if(root==='segments'){ setActiveNav('segments'); renderSegmentView(); }
  else { go(session.role==='admin'?'admin':(session.role==='teacher'?'myclasses':(session.role==='assistant'?'start':'branch'))); return; }
  el('content').scrollIntoView({block:'start'});
  window.scrollTo(0,0);
}
/* ============================================================================
   8. 공통 컴포넌트 헬퍼
   ============================================================================ */
function kpiCard(label, value, opts={}){
  const cls = opts.accent ? ' accent' : '';
  let v = opts.delta!=null ? deltaHtml(opts.delta) :
          `<span class="num">${esc(value)}</span>${opts.unit?`<small>${opts.unit}</small>`:''}`;
  let badges = '';
  if(opts.ca){
    badges = `<div class="kpi-ca">
      <span class="ca-chess">CHESS ${opts.ca.chess}</span>
      <span class="ca-ace">ACE ${opts.ca.ace}</span>
    </div>`;
  } else if(opts.badgesHtml){
    badges = `<div class="kpi-ca">${opts.badgesHtml}</div>`;
  }
  /* opts.pop = 문자열 배열 — 칸에 마우스를 올리면 그 명단을 말풍선으로 띄운다(ACE 진급생의 퇴원 칸: 누가 나갔는지 보려고). */
  const pop = (opts.pop && opts.pop.length) ? ` data-pop="${esc(JSON.stringify(opts.pop))}" onmouseenter="aceNamePopShow(this)" onmouseleave="aceNamePopHide()" style="cursor:help"` : '';
  return `<div class="kpi${cls}"${pop}><div class="kl">${esc(label)}</div><div class="kv">${v}</div>${badges}</div>`;
}
function aceNamePopHide(){ const d=document.getElementById('aceNamePop'); if(d) d.remove(); }
function aceNamePopShow(elm){
  aceNamePopHide();
  let arr=[]; try{ arr=JSON.parse(elm.getAttribute('data-pop')||'[]'); }catch(e){}
  if(!arr.length) return;
  const MAX=30, shown=arr.slice(0,MAX);
  const d=document.createElement('div'); d.id='aceNamePop';
  d.style.cssText='position:fixed;z-index:9999;background:#fff;border:1px solid #e2dcf2;border-radius:12px;box-shadow:0 8px 28px rgba(80,70,120,.18);padding:10px 14px;font-size:12.5px;line-height:1.75;color:#3a3742;max-width:360px;pointer-events:none';
  d.innerHTML = shown.map(t=>`<div>${esc(t)}</div>`).join('') + (arr.length>MAX?`<div style="color:#a9a2b6">외 ${arr.length-MAX}명</div>`:'');
  document.body.appendChild(d);
  const r=elm.getBoundingClientRect(), pw=d.offsetWidth, ph=d.offsetHeight;
  let x=Math.min(Math.max(8, r.left), window.innerWidth-pw-8), y=r.bottom+8;
  if(y+ph>window.innerHeight-8) y=Math.max(8, r.top-ph-8);
  d.style.left=x+'px'; d.style.top=y+'px';
}

/* 상담 5단계 막대 (카드 안) */
function stageBars(rates){
  return `<div class="stage-bars">`+ STAGES.map(s=>{
    const st = rates.stages[s];
    if(st.rate==null){
      return `<div class="stage na"><span class="sl">${s}</span>
        <div class="strack"></div><span class="sv">–</span></div>`;
    }
    return `<div class="stage"><span class="sl">${s}</span>
      <div class="strack"><div class="sfill" style="width:${st.rate}%;background:${rateColor(st.rate)}"></div></div>
      <span class="sv num">${st.rate}%</span></div>`;
  }).join('')+`</div>`;
}

/* 상담 5단계 패널 (상세 상단, 총계 포함) */
function ratePanel(rates){
  const cells = STAGES.map(s=>{
    const st = rates.stages[s];
    const v = st.rate==null ? '–' : st.rate+'%';
    const meta = st.target ? `${st.done}/${st.target}명` : '대상 없음';
    return `<div class="rate-cell">
      <div class="rcl">${s}</div>
      <div class="rcv num">${v}</div>
      <div class="rcm">${meta}</div>
      <div class="rctrack"><div class="rcfill" style="width:${st.rate||0}%;background:${rateColor(st.rate)}"></div></div>
    </div>`;
  }).join('');
  const tot = `<div class="rate-cell total">
      <div class="rcl">전체 상담률</div>
      <div class="rcv num">${rates.totalRate}%</div>
      <div class="rcm">${rates.totalDone}/${rates.totalTarget}건</div>
      <div class="rctrack"><div class="rcfill" style="width:${rates.totalRate}%;background:var(--brand)"></div></div>
    </div>`;
  return `<div class="rate-panel">${cells}${tot}</div>`;
}

function incompleteTag(n){
  if(n===0) return `<span class="incomplete-tag zero">미완료 0명</span>`;
  return `<span class="incomplete-tag">미완료 ${n}명</span>`;
}

/* 내신반 회차 고르기 — 내신 기간은 학교·학년마다 달라 시스템이 알 수 없다.
   반마다 한 번 골라두면 그 회차만 내신반이 맡고, 그 학생들의 정규반 같은 회차는
   자동으로 빠진다. 안 고르면 이 내신반은 상담률에 아예 안 잡힌다. */
/* 회차를 안 고른 내신반 경고.
   내신반은 회차를 골라야 상담률에 잡힌다. 안 고르면 아예 안 잡히는데,
   반 이름을 바꾸면 골라둔 회차가 끊어져서(회차가 반 이름에 붙어 있다)
   모르는 사이에 상담률에서 빠진다. 그래서 대시보드 맨 위에 띄운다. */
function examStageWarn(branchId, semId){
  if(MISSING_TABLES.has('examClassStages')) return '';
  const recs = (db.semesterRecords||[]).filter(r=>
    r.branchId===branchId && r.semesterId===semId &&
    (r.kind||'regular')==='exam' && r.status==='active');
  if(!recs.length) return '';
  const seen = {}, bad = [];
  recs.forEach(r=>{
    if(seen[r.className]) return; seen[r.className]=1;
    if(!examStageOf(r)) bad.push(r);
  });
  if(!bad.length) return '';
  return '<div style="border:1px solid #f2e2c8;background:var(--warn-soft);border-radius:14px;padding:13px 16px;margin-bottom:16px">'
    + '<div style="font-size:13.5px;font-weight:800;color:#8a6a2f">회차를 안 고른 내신반이 '+bad.length+'개 있습니다 — 상담률에 안 잡힙니다</div>'
    + '<div style="font-size:12px;color:#8a6a2f;margin-top:5px;line-height:1.8">'
    + bad.map(r=>'<span onclick="go(\'branch/class/'+encodeURIComponent(r.teacher||'')+'/'+encodeURIComponent(r.className)+'\')" '
        + 'style="display:inline-block;cursor:pointer;background:var(--surface);border:1px solid #f2e2c8;border-radius:8px;padding:3px 9px;margin:0 5px 5px 0">'
        + esc(examLabel(r.className)) + ' <span style="color:var(--ink-3)">' + esc(r.teacher||'') + '</span></span>').join('')
    + '</div>'
    + '<div style="font-size:11.5px;color:#8a6a2f;opacity:.85">반을 눌러 상담표로 들어가면 위쪽에서 회차를 고를 수 있습니다.</div></div>';
}
function examStagePicker(className, cur){
  const can = canEditExempt() && !MISSING_TABLES.has('examClassStages');
  const opts = [['','회차 지정 안 함 (상담률 제외)'],['MC1','MC1'],['MC2','MC2'],['MC3','MC3']];
  const sel = `<select class="exs-sel" ${can?'':'disabled'} onchange="onExamStageChange('${esc(className).replace(/'/g,"\\'")}',this.value)">`
    + opts.map(o=>`<option value="${o[0]}" ${o[0]===(cur||'')?'selected':''}>${esc(o[1])}</option>`).join('')
    + `</select>`;
  const note = cur
    ? `이 내신반은 <b>${cur}</b> 회차만 봅니다. 이 학생들의 정규반 ${cur} 은 자동으로 빠집니다.`
    : `회차를 안 고르면 <b>상담률에 잡히지 않습니다</b>. 내신을 진행한 회차를 골라주세요.`;
  const why = MISSING_TABLES.has('examClassStages')
    ? ` <span style="color:var(--neg)">· sql/exam_class_stages.sql 을 먼저 실행해야 저장됩니다</span>` : '';
  return `<div class="exs-bar"><span class="exs-l">내신 회차</span>${sel}
    <span class="exs-note">${note}${why}</span></div>`;
}

/* 미완료가 왜 남았는지 한 줄씩 밝힌다.
   반 카드가 전부 100%인데 담임 전체는 94% 같은 상황에서, 빠진 게 누구이고
   왜 그 회차가 대상인지 화면에서 알 방법이 없었다. 물어봐야만 알 수 있으면 안 된다. */
function incompleteWhy(rec, stg, branchId, semId){
  if(csRejected(rec.studentId, branchId, semId, stg)) return '상담 인정 안 함(△) — 사람이 내린 것';
  if((rec.kind||'regular')==='exam')                  return `내신반 ${examStageOf(rec)||''} 회차`;
  if(stg==='HC1'||stg==='HC2')                        return '신규·복귀생이라 HC 대상';
  if(rec.status==='withdraw')                         return `퇴원 ${rec.withdrawDate||'날짜 없음'} — 퇴원한 달까지의 회차는 대상`;
  return '재원생 미완료';
}
/* 이유가 있는 미완료만 모아 보여준다.
   그냥 안 한 것(✕)은 반 상담표에 이미 다 보인다. 그걸 여기 또 늘어놓으면
   상담을 하나도 안 한 담임 화면에 89줄이 깔리고, 정작 설명이 필요한 줄이 묻힌다.
   여기 남기는 건 '반 카드만 봐서는 왜 빠졌는지 모를' 것들뿐이다. */
function incompletePanel(recs, branchId, semId, teacher){
  const PLAIN = '재원생 미완료';
  const map = new Map();
  recs.forEach(rec=>{
    STAGES.forEach(stg=>{
      if(!isTarget(rec, stg, semId)) return;
      if(isDone(rec.studentId, branchId, semId, stg)) return;
      const why = incompleteWhy(rec, stg, branchId, semId);
      if(why === PLAIN) return;                    // 그냥 안 한 건 반 상담표에서 본다
      const st = getStudent(rec.studentId) || {};
      const key = rec.id + '|' + why;
      if(!map.has(key)) map.set(key, { name:st.name||'?',
        label:rec.classLabel || classLabel(rec.className) || rec.className || '',
        className:rec.className||'', status:rec.status, wd:rec.withdrawDate||'', why, stages:[] });
      map.get(key).stages.push(stg);
    });
  });
  const rows = [...map.values()].sort((a,b)=> a.name.localeCompare(b.name,'ko'));
  const cnt = rows.reduce((n,r)=> n + r.stages.length, 0);
  if(!cnt) return '';                              // 설명할 게 없으면 아예 안 그린다
  const CAP = 40;
  const body = rows.slice(0,CAP).map(r=>`<tr class="clickable" onclick="go('branch/class/${encodeURIComponent(teacher)}/${encodeURIComponent(r.className)}')">
      <td class="st-name">${esc(r.name)}</td>
      <td>${esc(r.label)}</td>
      <td>${r.status==='withdraw'
            ? `<span class="status-badge withdraw">퇴원</span>${r.wd?`<div class="st-meta">${esc(r.wd)}</div>`:''}`
            : '<span class="status-badge active">재원</span>'}</td>
      <td><b>${r.stages.join(', ')}</b></td>
      <td style="color:var(--ink-2);font-size:12.5px">${esc(r.why)}</td>
    </tr>`).join('');
  const more = rows.length>CAP ? `<div class="pd" style="padding:8px 2px">외 ${rows.length-CAP}명</div>` : '';
  return `<div class="sect-head"><h3>미완료 사유</h3>
      <span class="cnt">${rows.length}명 · ${cnt}건 — 반 카드만 봐선 모르는 것만 모았습니다</span></div>
    <div class="table-wrap"><div class="table-scroll"><table class="grid">
      <thead><tr><th>학생</th><th>반</th><th>상태</th><th>빠진 회차</th><th>왜 대상인가</th></tr></thead>
      <tbody>${body}</tbody></table></div>${more}</div>`;
}
const goArrow = `<span class="go">상세<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg></span>`;
function backLink(label, target){
  return `<div class="back-link" onclick="go('${target}')">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg>${esc(label)}</div>`;
}

/* ============================================================================
   9. 관리자 — 통합 대시보드
   ============================================================================ */
function renderAdminDashboard(){
  const semId = state.semId;
  crumbs([{label:'통합 대시보드'}]);

// 전체 합산
 let tot = { start:0, newCnt:0, transferIn:0, withdraw:0, transfer:0, active:0, net:0 };
  const CA_KEYS = ['start','newCnt','transferIn','withdraw','transfer','active'];
  const totCa = {};
  CA_KEYS.forEach(k=>{ totCa[k] = {chess:0, ace:0, total:0}; });
const cards = db.branches.map(b=>{
    const hc = headcountClean(b.id, semId);
    const rates = calcRates(rateRecordsOf(b.id, semId), b.id, semId);
tot.start+=hc.start; tot.newCnt+=hc.newCnt; tot.transferIn+=hc.transferIn; tot.withdraw+=hc.withdraw;
    tot.transfer+=hc.transfer; tot.active+=hc.active; tot.net+=hc.net;
    CA_KEYS.forEach(k=>{
      totCa[k].chess += hc.ca[k].chess;
      totCa[k].ace   += hc.ca[k].ace;
      totCa[k].total += hc.ca[k].total;
    });
    const withdrawRate = wdRateSem(hc.active, hc.withdraw, hc.transfer);
    return { b, hc, rates, withdrawRate };
  });
  const totWithdrawRate = wdRateSem(tot.active, tot.withdraw, tot.transfer);

  let html = `
    <div class="page-head">
      <h2>통합 대시보드</h2>
      <div class="sub">6개 분원 통합 현황 · ${esc(db.semesters.find(s=>s.id===semId).name)}</div>
    </div>
<div class="kpi-row c7">
     ${kpiCard('전체 학기초 인원', tot.start, {unit:'명', ca:totCa.start})}
      ${kpiCard('전체 신규생', tot.newCnt, {unit:'명', ca:totCa.newCnt})}
      ${kpiCard('전체 전입', tot.transferIn, {unit:'명', ca:totCa.transferIn})}
      ${kpiCard('전체 퇴원생', tot.withdraw, {unit:'명', ca:totCa.withdraw})}
      ${kpiCard('전체 전출', tot.transfer, {unit:'명', ca:totCa.transfer})}
      ${kpiCard('전체 퇴원율', totWithdrawRate.toFixed(1), {unit:'%'})}
      ${kpiCard('현 재원생', tot.active, {unit:'명', accent:true, ca:totCa.active})}
    </div>`+ xferReconBox() +`
    <div class="sect-head">
      <h3>분원별 현황</h3>
      <div class="sort-bar">
        ${branchSortBtn('active','재원생순')}
        ${branchSortBtn('new','신규순')}
        ${branchSortBtn('withdraw','퇴원순')}
        ${branchSortBtn('wrate','퇴원율순')}
        ${branchSortBtn('rate','상담률순')}
      </div>
    </div>
    <div class="card-grid g3">`;

  // 정렬
  const sortKey = state.branchSort;
  const val = c => sortKey==='active' ? c.hc.active
            : sortKey==='new' ? c.hc.newCnt
            : sortKey==='withdraw' ? c.hc.withdraw
            : sortKey==='wrate' ? c.withdrawRate
            : c.rates.totalRate; // rate
  cards.sort((a,b)=> val(b)-val(a));
  // 상담률순일 때만 최고/최저 강조 (데이터 있는 카드 기준)
  const rated = cards.filter(c=> c.hc.active>0);
  const bestId = (sortKey==='rate' && rated.length) ? rated[0].b.id : null;
  const worstId = (sortKey==='rate' && rated.length>1) ? rated[rated.length-1].b.id : null;

  html += cards.map(({b,hc,rates,withdrawRate}, i)=>{
    const hasData = hc.active>0 || hc.start>0;
    const rank = i+1;
    const rankCls = rank===1?'r1':rank===2?'r2':rank===3?'r3':'';
    const cardCls = b.id===bestId?' best' : b.id===worstId?' worst' : '';
    const wrColor = withdrawRate>=15?'var(--neg)':withdrawRate>=8?'var(--warn)':'var(--ink-2)';
    return `<div class="card clickable${cardCls}" onclick="go('admin/branch/${b.id}')">
      <div class="rank-badge ${rankCls}">${rank}</div>
      <div class="card-top">
        <div>
          <div class="card-name">${esc(b.name)}
            ${b.id===bestId?'<span class="tag-best">최고</span>':b.id===worstId?'<span class="tag-worst">최저</span>':''}</div>
        <div class="card-sub">신규 <b style="color:var(--brand)">${hc.newCnt}</b> · 퇴원 <b style="color:${wrColor}">${hc.withdraw}</b> <span style="color:${wrColor}">(${withdrawRate.toFixed(1)}%)</span> · 상담률 <b style="color:${hasData?rateColor(rates.totalRate):'var(--ink-3)'}">${hasData?rates.totalRate+'%':'–'}</b></div>
          <div class="card-ca"><span class="ca-chess">CHESS ${hc.ca.active.chess}</span><span class="ca-ace">ACE ${hc.ca.active.ace}</span></div>
        </div>
        <div class="card-headcount">
          <div class="hc-num num">${hc.active}</div>
          <div class="hc-label">현재 재원생</div>
        </div>
      </div>
      <div class="mini-stats">
        <div class="mini-stat"><div class="v num">${hc.start}</div><div class="l">학기초</div></div>
        <div class="mini-stat"><div class="v num" style="color:var(--brand)">${hc.newCnt}</div><div class="l">신규</div></div>
        <div class="mini-stat"><div class="v num" style="color:${hc.withdraw>0?'var(--neg)':'var(--ink-2)'}">${hc.withdraw}</div><div class="l">퇴원</div></div>
      </div>
      ${hasData ? stageBars(rates) : `<div style="color:var(--ink-3);font-size:12.5px;padding:8px 0">아직 업로드된 데이터가 없습니다</div>`}
      <div class="card-foot">
        ${hasData?incompleteTag(rates.incompleteStudents):'<span></span>'}
        ${goArrow}
      </div>
    </div>`;
  }).join('');
  html += `</div>`;

  // ===== 전 분원 통합 담임 순위 =====
  const allT = allTeachers(semId);
  html += `
    <div class="sect-head">
      <h3>전 분원 담임 순위</h3>
      <div class="sort-bar">
        ${allTeacherSortBtn('rate_desc','상담률순')}
        ${allTeacherSortBtn('wrate_desc','퇴원율 높은순')}
        ${allTeacherSortBtn('withdraw_desc','퇴원수 많은순')}
        ${allTeacherSortBtn('students_desc','학생수순')}
      </div>
    </div>`;
  if(allT.length===0){
    html += emptyState('아직 데이터가 없습니다','각 분원이 명단을 업로드하면 전체 담임 순위가 표시됩니다.');
  } else {
    const k = state.allTeacherSort;
    if(k==='wrate_desc') allT.sort((a,b)=> b.withdrawRate-a.withdrawRate || b.withdrawCnt-a.withdrawCnt);
    else if(k==='withdraw_desc') allT.sort((a,b)=> b.withdrawCnt-a.withdrawCnt);
    else if(k==='students_desc') allT.sort((a,b)=> b.studentCount-a.studentCount);
    else allT.sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
    html += `<div class="table-wrap"><div class="table-scroll">
      <table class="rank-table">
        <thead><tr>
          <th class="cc">순위</th><th>담임</th><th>분원</th>
          <th class="cc">반</th><th class="cc">학생</th>
          <th class="cc">퇴원</th><th class="rt">퇴원율</th><th class="rt">상담률</th>
        </tr></thead>
        <tbody>
        ${allT.map((t,i)=>{
          const rank=i+1, rk=rank===1?'r1':rank===2?'r2':rank===3?'r3':'';
          const wrColor = t.withdrawRate>=15?'var(--neg)':t.withdrawRate>=8?'var(--warn)':'var(--ink-3)';
          return `<tr onclick="enterTeacher('${t.branchId}','${encodeURIComponent(t.teacher)}')">
            <td class="cc"><span class="rk ${rk}">${rank}</span></td>
            <td class="nm">${esc(t.teacher)}</td>
            <td><span class="branch-chip">${esc(t.branchName)}</span></td>
            <td class="cc">${t.classCount}</td>
            <td class="cc">${t.studentCount}</td>
            <td class="cc"><span class="wd-pill" style="color:${wrColor}">${t.withdrawCnt}</span></td>
            <td class="rt"><span class="wd-pill" style="color:${wrColor}">${t.withdrawRate.toFixed(1)}%</span></td>
            <td class="rt"><div class="cell-rate">
              <div class="mini-track"><div class="mini-fill" style="width:${t.rates.totalRate}%;background:${rateColor(t.rates.totalRate)}"></div></div>
              <span class="pct" style="color:${rateColor(t.rates.totalRate)}">${t.rates.totalRate}%</span>
            </div></td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div></div>
    <div style="margin-top:10px;font-size:12px;color:var(--ink-3)">행을 클릭하면 해당 담임 상세로 이동합니다. 퇴원율 = 퇴원 ÷ (현재 재원 + 퇴원 + 전출).</div>`;
  }

  el('content').innerHTML = html;
}
function branchSortBtn(key, label){
  return `<button class="sb-btn ${state.branchSort===key?'on':''}" onclick="setBranchSort('${key}')">${label}</button>`;
}
function setBranchSort(key){ state.branchSort=key; render(); }
function allTeacherSortBtn(key,label){
  return `<button class="sb-btn ${state.allTeacherSort===key?'on':''}" onclick="setAllTeacherSort('${key}')">${label}</button>`;
}
function setAllTeacherSort(key){ state.allTeacherSort=key; render(); }

/* ============================================================================
   10. 관리자 — 분원 상세 (담임별 현황)
   ============================================================================ */
function renderAdminBranchDetail(branchId){
  const b = getBranch(branchId);
  if(!b){ go('admin'); return; }
  const semId = state.semId;
  crumbs([{label:'통합 대시보드', go:'admin'},{label:b.name}]);

 const hc = headcountClean(branchId, semId);
  const brate = calcRates(rateRecordsOf(branchId, semId), branchId, semId);
  const teachers = teachersOf(branchId, semId);

  let html = `
    ${backLink('통합 대시보드', 'admin')}
    <div class="page-head">
      <h2>${esc(b.name)}</h2>
      <div class="sub">분원 상세 현황 · ${esc(db.semesters.find(s=>s.id===semId).name)}</div>
    </div>
<div class="kpi-row c6">
      ${kpiCard('학기초 인원', hc.start, {unit:'명'})}
      ${kpiCard('신규생', hc.newCnt, {unit:'명'})}
      ${kpiCard('전입', hc.transferIn, {unit:'명'})}
      ${kpiCard('퇴원생', hc.withdraw, {unit:'명'})}
      ${kpiCard('전출', hc.transfer, {unit:'명'})}
      ${kpiCard('현 재원생', hc.active, {unit:'명', accent:true})}
    </div>
    <div class="sect-head"><h3>전체 상담 진행률</h3></div>
    ${ratePanel(brate)}
    <div class="sect-head"><h3>담임별 현황</h3>
      ${teachers.length?teacherCardsSection(teachers, branchId, 'admin').sortBar:''}</div>`;

  if(teachers.length===0){
    html += emptyState('아직 데이터가 없습니다', '해당 분원이 전체명단을 업로드하면 담임별 현황이 표시됩니다.');
  } else {
    html += `<div class="card-grid g3">` + teacherCardsSection(teachers, branchId, 'admin').cards + `</div>`;
  }
  el('content').innerHTML = html;
}

/* 담임 카드 (관리자/분원 공용) — adminMode면 클릭 비활성(관리자는 담임상세 미진입 사양상 선택)
   사양: 관리자 분원상세 "담임 카드 클릭 → 담임 상세". 분원도 동일. 둘 다 진입 허용. */
function teacherCard(t, branchId, ctx, rank, mark){
  const r = t.rates;
  const onclick = ctx==='admin'
    ? `enterTeacher('${branchId}','${encodeURIComponent(t.teacher)}')`
    : `go('branch/teacher/${encodeURIComponent(t.teacher)}')`;
  const rankCls = rank===1?'r1':rank===2?'r2':rank===3?'r3':'';
  const cardCls = mark==='best'?' best' : mark==='worst'?' worst' : '';
  const tag = mark==='best'?'<span class="tag-best">최고</span>' : mark==='worst'?'<span class="tag-worst">최저</span>' : '';
  return `<div class="card clickable${cardCls}" onclick="${onclick}">
    ${rank?`<div class="rank-badge ${rankCls}">${rank}</div>`:''}
    <div class="card-top">
      <div>
        <div class="card-name">${esc(t.teacher)} ${tag}</div>
        <div class="card-sub">학생 ${t.studentCount}명 · 반 ${t.classCount}개${t.withdrawCnt?` · 퇴원 <b style="color:${t.withdrawRate>=15?'var(--neg)':t.withdrawRate>=8?'var(--warn)':'var(--ink-2)'}">${t.withdrawCnt}명 (${t.withdrawRate}%)</b>`:''}</div>
      </div>
      <div class="card-rate">
        <div class="r num" style="color:${rateColor(r.totalRate)}">${r.totalRate}%</div>
        <div class="rl">전체 상담률</div>
      </div>
    </div>
    ${stageBars(r)}
    <div class="card-foot">
      ${incompleteTag(r.incompleteStudents)}
      ${goArrow}
    </div>
  </div>`;
}

/* 담임 카드 묶음 — 정렬 버튼 + 순위 + 최고/최저 강조 */
function teacherCardsSection(teachers, branchId, ctx){
  const sortBar = `<div class="sort-bar">
    ${teacherSortBtn('rate_desc','상담률 높은순')}
    ${teacherSortBtn('rate_asc','낮은순')}
    ${teacherSortBtn('incomplete','미완료 많은순')}
    ${teacherSortBtn('name','이름순')}
  </div>`;
  const key = state.teacherSort;
  const arr = [...teachers];
  if(key==='rate_desc') arr.sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  else if(key==='rate_asc') arr.sort((a,b)=> a.rates.totalRate-b.rates.totalRate);
  else if(key==='incomplete') arr.sort((a,b)=> b.rates.incompleteStudents-a.rates.incompleteStudents);
  else arr.sort((a,b)=> a.teacher.localeCompare(b.teacher,'ko'));
  // 최고/최저는 상담률 기준(정렬 무관하게 고정 표시)
  const byRate = [...teachers].sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  const bestT = byRate.length ? byRate[0].teacher : null;
  const worstT = byRate.length>1 ? byRate[byRate.length-1].teacher : null;
  const cards = arr.map((t,i)=>{
    const rank = (key==='rate_desc') ? i+1 : null; // 상담률 높은순일 때만 1,2,3 표시
    const mark = t.teacher===bestT?'best' : t.teacher===worstT?'worst' : null;
    return teacherCard(t, branchId, ctx, rank, mark);
  }).join('');
  return { sortBar, cards };
}
function teacherSortBtn(key,label){
  return `<button class="sb-btn ${state.teacherSort===key?'on':''}" onclick="setTeacherSort('${key}')">${label}</button>`;
}
function setTeacherSort(key){ state.teacherSort=key; render(); }

/* 관리자 분원상세에서 담임 진입 — 컨텍스트 분원 고정 후 라우트 이동 */
function enterTeacher(branchId, teacherEnc){
  state.viewBranchId = branchId;
  go('branch/teacher/'+teacherEnc);
}
function emptyState(t, s){
  return `<div class="empty"><div class="ei">○</div><div class="et">${esc(t)}</div><div class="es">${esc(s)}</div></div>`;
}
/* 전출-전입 매칭 경고 박스 (통합 대시보드용).
   전출했는데 도착분원에 전입 안 잡힌 건 / 전입인데 출발분원에 전출 없는 건을 빨강으로 경고. */
/* ── 전출입 매칭 현황 (학기를 넘나드는 이동도 회원코드로 짝지어 한 화면에) ── */
function semShort(id){ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return String(id); const yy=String(m[1]).slice(2); const s={spring:'봄',summer:'여름',fall:'가을',winter:'겨울'}[m[2]]||m[2]; return yy+s; }
function _mdShort(d){ const m=String(d||'').match(/\d{4}-(\d{1,2})-(\d{1,2})/); return m?(parseInt(m[1],10)+'/'+parseInt(m[2],10)):''; }
function xferReconMoves(){
  const outs={}, ins={};
  (db.semesterRecords||[]).forEach(r=>{
    const st=getStudent(r.studentId); const code=st&&st.code?st.code:null; if(!code) return;
    if(r.transfer && r.transferTo){ const k=code+'|'+r.branchId+'|'+r.transferTo; if(!outs[k]) outs[k]={code,name:st.name,from:r.branchId,to:r.transferTo,sem:r.semesterId,date:r.withdrawDate}; }
    if(r.transferIn && r.transferTo){ const k=code+'|'+r.transferTo+'|'+r.branchId; if(!ins[k]) ins[k]={code,name:st.name,from:r.transferTo,to:r.branchId,sem:r.semesterId,date:r.enrollDate}; }
  });
  const keys=Object.keys(outs).concat(Object.keys(ins).filter(k=>!outs[k]));
  const moves=keys.map(k=>({o:outs[k]||null,i:ins[k]||null}));
  moves.sort((a,b)=>{ const ma=(a.o&&a.i)?1:0, mb=(b.o&&b.i)?1:0; if(ma!==mb) return ma-mb;  // 미매칭 먼저
    const na=(a.o||a.i).name, nb=(b.o||b.i).name; return String(na).localeCompare(String(nb),'ko'); });
  return moves;
}
function xferReconBox(){
  const moves=xferReconMoves(); if(!moves.length) return '';
  const matched=moves.filter(m=>m.o&&m.i).length, mismatch=moves.length-matched;
  const bn=id=>{ const b=getBranch(id); return b?b.name.replace(/분원$/,''):'?'; };
  const cell=(o,isOut)=>{ if(!o) return '<span style="color:#b7791f;font-weight:800;font-size:12px">— 없음</span>';
    const bg=isOut?'#fdeef0':'#eef2fb', fg=isOut?'#b5405a':'#3a5a86';
    return '<span style="display:inline-flex;align-items:center;gap:7px"><span style="background:'+bg+';color:'+fg+';border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:800">'+esc(bn(o.from))+'→'+esc(bn(o.to))+'</span><span style="font-size:11px;color:var(--ink-3);font-weight:700">'+esc(semShort(o.sem))+' '+esc(_mdShort(o.date))+'</span></span>'; };
  const rows=moves.map(m=>{ const ok=m.o&&m.i; const who=m.o||m.i;
    const stt = ok?'<span style="background:#e8f6ec;color:var(--pos);font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:20px">✓ 짝맞음</span>'
      :'<span style="background:#fff3d6;color:#b7791f;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:20px">⚠ '+(m.i?'전출 없음':'전입 없음')+'</span>';
    return '<tr style="'+(ok?'':'background:#fffaf0')+'">'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa"><b>'+esc(who.name)+'</b> <span style="font-size:10.5px;color:var(--ink-3);font-family:monospace">'+esc(who.code)+'</span></td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa">'+cell(m.o,true)+'</td>'
      +'<td style="padding:9px 4px;border-bottom:1px solid #f4f1fa;color:var(--ink-3)">→</td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa">'+cell(m.i,false)+'</td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa;text-align:right">'+stt+'</td></tr>';
  }).join('');
  return '<style>details.xrecon>summary::-webkit-details-marker{display:none}</style>'
    +'<details class="xrecon" style="margin:14px 0;border:1px solid var(--line);border-radius:var(--radius-sm);background:#fff;overflow:hidden">'
    +'<summary style="list-style:none;cursor:pointer;padding:13px 16px;display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:800;color:var(--ink)">'
    +'<span>전출입 매칭 현황</span>'
    +'<span style="font-size:12px;font-weight:700;color:var(--ink-2)">전출 '+moves.filter(m=>m.o).length+' · 전입 '+moves.filter(m=>m.i).length+' · 짝맞음 '+matched+'</span>'
    +(mismatch>0?'<span style="font-size:12px;font-weight:800;color:var(--neg);background:var(--neg-soft);padding:2px 10px;border-radius:20px">⚠ 미매칭 '+mismatch+'</span>':'<span style="font-size:12px;font-weight:800;color:var(--pos)">✓ 모두 매칭</span>')
    +'<span style="margin-left:auto;font-size:11.5px;color:var(--ink-3);font-weight:700">펼치기 ▾</span>'
    +'</summary>'
    +'<div style="max-height:440px;overflow:auto;border-top:1px solid var(--line)">'
    +'<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:9px 12px;font-size:11px;color:var(--ink-3);font-weight:700;position:sticky;top:0;background:#faf8fe">학생</th><th style="text-align:left;padding:9px 12px;font-size:11px;color:var(--ink-3);font-weight:700;position:sticky;top:0;background:#faf8fe">전출(나간 곳)</th><th style="position:sticky;top:0;background:#faf8fe"></th><th style="text-align:left;padding:9px 12px;font-size:11px;color:var(--ink-3);font-weight:700;position:sticky;top:0;background:#faf8fe">전입(들어간 곳)</th><th style="text-align:right;padding:9px 12px;font-size:11px;color:var(--ink-3);font-weight:700;position:sticky;top:0;background:#faf8fe">상태</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
    +'</details>';
}
function transferWarnBox(semId){
  const { matched, unmatchedOut, unmatchedIn } = transferMatch(semId);
  if(unmatchedOut.length===0 && unmatchedIn.length===0){
    if(matched.length===0) return '';  // 전출입 자체가 없으면 박스 안 띄움
    return `<div style="margin:14px 0;padding:12px 14px;border:1px solid var(--pos-soft);background:var(--pos-soft);border-radius:var(--radius-sm);font-size:12.5px;color:var(--pos)">
      ✓ 전출-전입 ${matched.length}건 모두 정상 매칭됨 (서수원 전출 = 장안 전입 식으로 양쪽 다 잡힘)</div>`;
  }
  const nameOf = bid => { const b=getBranch(bid); return b?b.name:'(분원?)'; };
  const stuOf = rec => { const s=getStudent(rec.studentId); return s?`${s.name}(${s.code})`:rec.studentId; };
  let rows = '';
  unmatchedOut.forEach(({out})=>{
    rows += `<div style="padding:4px 0">⚠ <b>${esc(nameOf(out.branchId))}</b>에서 <b>${esc(nameOf(out.transferTo))}</b>로 전출 처리한 <b>${esc(stuOf(out))}</b> — 도착 분원에 전입 기록이 없습니다.</div>`;
  });
  unmatchedIn.forEach(({in:i})=>{
    rows += `<div style="padding:4px 0">⚠ <b>${esc(nameOf(i.branchId))}</b>에 <b>${esc(nameOf(i.transferTo))}</b>에서 전입 처리한 <b>${esc(stuOf(i))}</b> — 출발 분원에 전출 기록이 없습니다.</div>`;
  });
  return `<div style="margin:14px 0;padding:14px 16px;border:1px solid var(--neg-soft);background:var(--neg-soft);border-radius:var(--radius-sm)">
    <div style="font-size:13px;font-weight:700;color:var(--neg);margin-bottom:6px">전출-전입 불일치 ${unmatchedOut.length+unmatchedIn.length}건 — 분원 간 확인 필요</div>
    <div style="font-size:12.5px;color:var(--ink-2);line-height:1.5">${rows}</div>
    ${matched.length?`<div style="margin-top:8px;font-size:12px;color:var(--pos)">✓ 정상 매칭 ${matched.length}건은 양쪽 다 잡혔습니다.</div>`:''}</div>`;
}
/* ============================================================================
   반배정표 — 현재 재원명단을 부(시간대)/반별로 배치. 신규·복귀는 연두.
   반이름 예: [IS2]SU1/MWF/IS2/J → 레벨 IS2 · 부(SU1+MWF) · 교실 J · (ACE는 끝자락에 학년)
   ============================================================================ */
/* 반이름 앞의 [레벨] 을 떼어낸다. 닫는 대괄호를 빼먹은 반이름이 자주 들어와서
   ']' 가 없으면 첫 '/' 앞까지를 레벨로 보고 떼어낸다 —
   '[MA1(4~6) / FA3 / …' 도 '[MA1(4~6)] / FA3 / …' 과 똑같이 읽힌다. */
function banParts(cn){ return String(cn||'').replace(/^\s*\[[^\]\/]*\]?/,'').split('/').map(x=>x.trim()).filter(Boolean); }
const BAN_NOBU='부 미지정 · 반이름에서 시간대를 못 읽었습니다';
/* 요일 조각 → 표준 코드. 분원마다 표기가 제각각이라 넉넉히 받는다.
   월수금: MWF · M/W/F · 월수금 ·  화목: TT · TTH · TUTH · 화,목 · 화목 */
const BAN_DAY_LABEL={MWF:'월수금', TT:'화목', MW:'월수', WF:'수금', MWTF:'월화수금', MTWTF:'매일'};
function banDayCode(seg){
  const s=String(seg||'').replace(/[\s,.\/·ㆍ&-]/g,'').toUpperCase();
  if(!s) return '';
  if(/^(MWF|MONWEDFRI|월수금)$/.test(s)) return 'MWF';
  if(/^(TT|TTH|TTHS|TUTH|TUETHU|TUESTHURS|화목)$/.test(s)) return 'TT';
  if(/^(MW|월수)$/.test(s)) return 'MW';
  if(/^(WF|수금)$/.test(s)) return 'WF';
  if(/^(MWTF|월화수금)$/.test(s)) return 'MWTF';
  if(/^(MTWTF|매일)$/.test(s)) return 'MTWTF';
  return '';
}
/* 시간대(FA3·SU1)와 요일(MWF·TTH)을 '몇 번째 조각인지'가 아니라 '생김새'로 찾는다.
   반이름에 닫는 대괄호가 빠지면([MA1(4~6) / FA3 / MWF / …) 조각이 한 칸씩 밀려
   예전엔 통째로 못 읽고 '부 미지정'으로 떨어졌다. */
/* 반이름 조각에서 괄호와 그 안 내용을 떼어 낸다. 분원이 같은 이름의 반을 구분하려고
   '(1)FA1' 처럼 붙여 오는 경우가 있어, 시간대·요일을 읽을 때는 떼고 본다. */
function banBare(seg){ return String(seg==null?'':seg).replace(/\([^()]*\)/g,'').trim(); }
/* 수업시간은 전체명단 파일에 적히는 값이 아니다 — 반이름엔 '몇 부'(FA1·SU2 등)만 있고
   실제 시각은 없다. (요일,부)별 시각은 banBu 안의 고정표에서 가져온다. 분원마다 실제
   수업시간이 다르면 여기 분원ID로 추가한다(기본값과 다르게 쓰는 분원만).
   수원분원 — 박미선 대리님 요청, 월수금을 깔끔한 시각으로. */
const BAN_BU_TIME_OVERRIDE = {
  br_suwon: { MWF: {1:'2:30~4:00',2:'4:00~6:00',3:'6:00~8:00',4:'8:00~10:00'} }
};
function banBu(className, branchId){
  const parts=banParts(className);
  /* 시간대 조각은 괄호를 떼고 본다 — 장안이 '[A2(1-3)](1)FA1/TTH/E6/N' 처럼
     대괄호 뒤에 (1) 을 붙여 올려서 'FA1'을 못 읽고 통째로 부 미지정이 됐다. */
  const timeSeg=parts.map(banBare).find(p=>/^[A-Za-z]{2}\d+$/.test(p))||'';   // FA3 · SU1 · SM4
  const dayCode=parts.map(banDayCode).find(Boolean)||'';
  const day = dayCode==='TT' ? 'TT' : (dayCode ? 'MWF' : '');
  const mm = timeSeg.match(/(\d)/); const num = mm?parseInt(mm[1],10):0;
  if(!day||!num) return null;
  // 시간표에 없는 부 번호가 오면(화목인데 3·4부 등) 시간만 비우고 요일·부는 그대로 보여준다.
  const join=a=>a.filter(Boolean).join(' \u00b7 ');
  const ov=(BAN_BU_TIME_OVERRIDE[branchId]||{})[day];
  if(day==='MWF'){ const t=(ov||{1:'2:30~4:10',2:'4:10~5:50',3:'5:50~7:50',4:'7:50~9:50'})[num]||''; return {order:num, label:join([num+'\ubd80','\uc6d4\uc218\uae08',t])}; }
  const t=(ov||{1:'3:30~6:30',2:'6:30~9:30'})[num]||''; return {order:10+num, label:join(['\ud654\ubaa9',t])};
}
/* 닫는 대괄호가 빠진 반이름도 레벨은 읽어준다: '[MA1(4~6) / FA3 / …' → 'MA1(4~6)' */
function banLevel(cn){
  const s=String(cn||'');
  let m=s.match(/\[([^\]]+)\]/); if(m) return m[1].trim();
  m=s.match(/^\s*\[([^/\]]+)/);  if(m) return m[1].trim();
  return s;
}
/* 강의실 = 알파벳 1~2글자만. 요일(MWF/TTH/TT)·숫자·이상한 값은 빈칸.
   내신반은 맨 뒤에 교과서를 괄호로 달기로 했다(…/O(천재이,미래엔문)) — 괄호는 떼고 본다. */
function banRoom(cn){
  const p=banParts(cn);
  let last=(p.length?p[p.length-1]:'').trim().replace(/\([^()]*\)\s*$/,'').trim();
  return (/^[A-Za-z]{1,2}$/.test(last) && !/^(mw|wf|tt)$/i.test(last)) ? last : '';
}
/* 내신반 이름 맨 뒤 괄호 = 교과서 목록. 화면·집계에서는 떼고 본다.
   분원마다 '내신반(동아이/능률김)' '[내신] 중1/천재(이),미래(문)' 제각각이라
   [내신]FA4/MWF/M3/O(천재이,미래엔문) 한 가지로 통일하기로 했다. */
function examBooks(cn){ const m=String(cn||'').match(/\(([^()]*)\)\s*$/); return m ? m[1].trim() : ''; }
function stripBooks(cn){ return String(cn||'').replace(/\([^()]*\)\s*$/,'').trim(); }
/* 내신반 화면 이름 — '내신 · 월수금 4부 · M3 · O' (교과서는 안 넣는다) */
function examLabel(cn){
  const body=stripBooks(cn), parts=banParts(body);
  const dayCode=parts.map(banDayCode).find(Boolean)||'';
  const day=dayCode?(BAN_DAY_LABEL[dayCode]||''):'';
  const tp=parts.map(banBare).find(p=>/^[A-Za-z]{2}\d+$/.test(p));
  const time=tp?(tp.match(/\d+$/)[0]+'부'):'';
  const grade=parts.map(banGrade).find(Boolean)||'';
  const room=banRoom(body);
  const head=[day,time].filter(Boolean).join(' ');
  const tail=[head,grade,room].filter(Boolean).join(' \u00b7 ');
  return tail ? '내신 \u00b7 '+tail : '내신';
}
/* 반이름 안의 학년 조각 → 한 가지 코드로. 초5·E5 / 중1·M1 을 같은 것으로 본다.
   (고등부는 없다 — 초5·초6·중1·중2·중3 다섯 가지뿐) */
const BAN_GRADES={E5:'E5',E6:'E6',M1:'M1',M2:'M2',M3:'M3',
  '초5':'E5','초6':'E6','중1':'M1','중2':'M2','중3':'M3',
  '초등5':'E5','초등6':'E6','중등1':'M1','중등2':'M2','중등3':'M3'};
function banGrade(seg){ const s=String(seg||'').trim().toUpperCase().replace(/\s+/g,''); return BAN_GRADES[s]||''; }
/* 표시용 레벨명 — CHESS는 레벨만(DSA2(1)), ACE는 레벨_학년(PA1(4-6)_E6).
   학년은 '뒤에서 두 번째 조각'이 아니라 생김새로 찾는다. 예전엔 과목 칸(독해&문법)이
   붙었냐 안 붙었냐로 같은 반이 'A1(4~6)_E6' 과 'A1(4~6)' 두 이름으로 갈렸다. */
function banLevelLabel(cn){
  const lv=banLevel(cn);
  if(banIsChess(lv)) return lv;                       // CHESS: 레벨만
  const p=banParts(cn);
  const core=p.find(x=> lv && x.toUpperCase().startsWith(lv.toUpperCase()));
  if(core) return core;                               // 이미 '레벨_학년' 조각이 있으면 그대로
  const g=p.map(banGrade).find(Boolean);
  return g ? lv+'_'+g : lv;
}
function banIsChess(lv){ return /^(IS|DS|LS|MS)/.test(String(lv||'').toUpperCase()); }
function banTeacher(t){ const m=String(t||'').match(/^([A-Za-z]+)/); return m?m[1]:String(t||''); }
function banSchoolGrade(st){ let s=String((st&&st.school)||'').replace('초등학교','초').replace('중학교','중').replace('고등학교','고'); if(s.startsWith('수원')&&s.length>3) s=s.slice(2); const g=String((st&&st.grade)||''); const gm=g.match(/(\d+)/); return s+(gm?gm[1]:''); }
/* 레벨 정렬 순서. 실제 레벨명이 LSA2·DSC1 처럼 글자가 더 붙어 있어서
   예전엔 indexOf가 전부 빗나갔고, CHESS 반이 죄다 '모르는 레벨'로 맨 뒤로 밀렸다.
   → 가장 긴 접두어부터 맞춘다 (LSA1 은 'LS'가 아니라 'LSA'로 잡힘). */
const BAN_LV_ORDER=['IS','DSA','DSB','DSC','DSD','DS','LSA','LSB','LSC','LSD','LS','MSA','MSB','MS','PA','A','MA','HA','HM','HB','B'];
function banLvRank(lv){
  const s=String(lv||'').toUpperCase();
  let oi=-1, pre='';
  BAN_LV_ORDER.forEach((p,i)=>{ if(s.startsWith(p) && p.length>pre.length){ pre=p; oi=i; } });
  const m=s.slice(pre.length).match(/^(\d+)/);
  return (oi<0?99:oi)*100 + (m?parseInt(m[1],10):0);
}
function banBranchId(){ if(session.role!=='admin') return session.branchId; return state.banBranch || (db.branches[0]&&db.branches[0].id); }
function banSetBranch(v){ state.banBranch=v; renderBanTable(); }
/* 학생관리 화면의 분원 — banBranchId()와 같은 방식. 분원 계정은 자기 분원 고정,
   관리자는 화면 안 드롭다운으로 고른 분원(기본은 첫 분원)을 쓴다. */
function stuMgmtBranchId(){ if(session.role!=='admin') return session.branchId; return state.stuMgmtBranch || (db.branches[0]&&db.branches[0].id); }
function stuMgmtSetBranch(v){ state.stuMgmtBranch=v; renderStudentManagement(); }
function renderBanTable(){
  const semId=state.semId; const brId=banBranchId();
  const brName=(getBranch(brId)||{}).name||'분원';
  crumbs([{label:'반배정표'}]);
  const bus=banCollect(brId, semId);
  const recs={ length: bus.reduce((n,[,g])=> n+[...g.classes.values()].reduce((m,c)=>m+c.students.length,0), 0) };   // 아래 '재원 N명' 표시용
  const brSel = session.role==='admin' ? '<span style="font-size:12.5px;font-weight:800;color:var(--ink-3);margin-right:6px">분원</span><select onchange="banSetBranch(this.value)" style="font:inherit;font-weight:700;font-size:13px;border:1px solid var(--line);border-radius:9px;padding:6px 10px;background:#fff;cursor:pointer">'+db.branches.map(b=>'<option value="'+b.id+'" '+(b.id===brId?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select>' : '';
  let gChess=0,gAce=0,gTot=0;
  let h='<div class="page-head" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div><h2>'+esc(brName)+' 반배정표</h2><div class="sub">'+esc((db.semesters.find(s=>s.id===semId)||{}).name||'')+' · 현재 재원 기준 · 신규/복귀 연두</div></div><div style="flex:1"></div>'+brSel+'<button class="btn sm" style="border:1px solid var(--brand);color:var(--brand);background:#fff" onclick="downloadBanXlsx()">⬇ 엑셀</button></div>'+stuSearchPanelHTML()+'<div id="banArea">';
  if(!bus.length){ h+='<div style="padding:40px;text-align:center;color:var(--ink-3)">이 분원·학기에 배정된 반이 없어요. (반이름에 시간대/요일 정보가 있어야 부가 잡혀요)</div>'; }
  bus.forEach(([label,grp])=>{
    const classes=[...grp.classes.entries()].sort((a,b)=> (banLvRank(banLevel(a[0]))-banLvRank(banLevel(b[0]))) || String(a[1].label).localeCompare(String(b[1].label)));
    let bChess=0,bAce=0,bTot=0;
    const ROWS=Math.max(15, ...classes.map(c=>c[1].students.length));
    const lvBg=c2=>c2.chess?'#cfe0f5':'#e6d3f5', tcBg=c2=>c2.chess?'#e5eefb':'#f0e6fb', lvFg=c2=>c2.chess?'#1c4f8a':'#5a2a8a';
    h+='<div style="margin-bottom:22px"><div style="font-weight:800;font-size:13.5px;color:#2a2440;background:'+(label===BAN_NOBU?'#fde8e8':'#e7ecf3')+';padding:6px 12px;border-radius:6px;margin-bottom:6px">'+esc(label)+(label===BAN_NOBU?' — 반이름을 <b>[레벨]시간대/요일/…</b> 형식으로 고치면 제 자리로 들어갑니다':'')+'</div><div style="overflow:auto"><table style="border-collapse:collapse;font-size:11.5px;table-layout:fixed"><colgroup><col style="width:30px">'+classes.map(()=>'<col style="width:66px"><col style="width:46px">').join('')+'</colgroup><tbody>';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:var(--brand)">레벨</th>'+classes.map(c=>'<th colspan="2" style="border:1px solid #cfc9de;background:'+lvBg(c[1])+';color:'+lvFg(c[1])+';padding:3px 4px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(c[1].label)+'</th>').join('')+'</tr>';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:var(--brand)">담임</th>'+classes.map(c=>'<td colspan="2" style="border:1px solid #cfc9de;background:'+tcBg(c[1])+';text-align:center;font-weight:700;padding:3px 8px">'+esc(c[1].teacher)+'</td>').join('')+'</tr>';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:var(--brand)">교실</th>'+classes.map(c=>'<td colspan="2" style="border:1px solid #cfc9de;background:#eef;text-align:center;font-weight:700;padding:3px 8px">'+esc(c[1].room)+'</td>').join('')+'</tr>';
    for(let i=0;i<ROWS;i++){
      h+='<tr><td style="border:1px solid #cfc9de;background:#eee;text-align:center;font-weight:700;color:#999">'+(i+1)+'</td>';
      classes.forEach(c=>{ const s=c[1].students[i];
        if(s){ const bg=s.isNew?'background:#c9f0c0;':''; h+='<td style="border:1px solid #cfc9de;padding:2px 5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'+bg+'">'+esc(s.name)+'</td><td style="border:1px solid #cfc9de;padding:2px 4px;color:#666;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'+bg+'">'+esc(s.sg)+'</td>'; }
        else h+='<td style="border:1px solid #cfc9de"></td><td style="border:1px solid #cfc9de"></td>';
      });
      h+='</tr>';
    }
    h+='<tr><td style="border:1px solid #cfc9de;background:#ddd;text-align:center;font-weight:800">계</td>'+classes.map(c=>{const n=c[1].students.length;bTot+=n;if(c[1].chess)bChess+=n;else bAce+=n;return '<td colspan="2" style="border:1px solid #cfc9de;background:#ddd;text-align:center;font-weight:800">'+n+'명</td>';}).join('')+'</tr>';
    h+='</tbody></table></div><div style="margin-top:5px;font-size:12px;font-weight:800;color:#2a2440">CHESS <span style="color:#c24a4a">'+bChess+'</span> · ACE <span style="color:#356fb2">'+bAce+'</span> · 총 '+bTot+'명</div></div>';
    gChess+=bChess; gAce+=bAce; gTot+=bTot;
  });
  h+='</div>';
  if(bus.length) h+='<div style="margin-top:8px;padding:12px 16px;background:#faf8ff;border:1px solid var(--line);border-radius:12px;font-weight:800;font-size:14px">전체 · CHESS <span style="color:#c24a4a">'+gChess+'</span>명 · ACE <span style="color:#356fb2">'+gAce+'</span>명 · <span style="color:var(--brand)">총 '+gTot+'명</span> <span style="font-weight:700;color:var(--ink-3)">· 이 학기 이 분원 재원 '+recs.length+'명</span></div>';
  el('content').innerHTML=h;
  state.stuSearchBranch = brId;   // 반배정표가 보는 분원 기준으로 검색
  renderStuSearch();
}
/* 반배정표 자료 — 부(시간대) → 반 → 학생. 화면(renderBanDash·renderBanTable)과 엑셀(downloadBanXlsx)이 같이 쓴다.
   (예전엔 화면마다 같은 묶음 코드가 따로 들어 있었다 — 한쪽만 고치면 화면과 엑셀 숫자가 달라질 수 있어 한 곳으로 모았다.) */
function banCollect(brId, semId){
  const recs=db.semesterRecords.filter(r=>r.branchId===brId && r.semesterId===semId && r.status==='active' && (r.kind||'regular')!=='exam');
  const buMap=new Map();   // buLabel → {order, classes:Map(className→{level,label,chess,teacher,room,students[]})}
  recs.forEach(r=>{
    /* 부를 못 읽어도 버리지 않는다 — 예전엔 여기서 return 해버려서 그 반 학생 전원이
       반배정표에서 통째로 사라졌고, 총원만 조용히 줄었다. 이제 '부 미지정'으로 모아 보여준다. */
    const bu=banBu(r.className, brId) || {order:999, label:BAN_NOBU};
    if(!buMap.has(bu.label)) buMap.set(bu.label,{order:bu.order, classes:new Map()});
    const grp=buMap.get(bu.label);
    if(!grp.classes.has(r.className)) grp.classes.set(r.className,{level:banLevel(r.className),label:banLevelLabel(r.className),chess:banIsChess(banLevel(r.className)),teacher:banTeacher(r.teacher),room:banRoom(r.className),students:[]});
    const st=getStudent(r.studentId)||{};
    grp.classes.get(r.className).students.push({name:st.name||'?', sg:banSchoolGrade({...st, grade:(r.grade||st.grade)}), isNew:(r.origin==='new'||r.origin==='return')});
  });
  return [...buMap.entries()].sort((a,b)=>a[1].order-b[1].order);
}
/* 반배정표 → 엑셀 — 시트 한 장에 부를 쌓고 화면과 같은 색(CHESS 파랑·ACE 보라·신규 연두). 만드는 쪽은 ban-xlsx.js */
async function downloadBanXlsx(){
  try{
    if(typeof ExcelJS==='undefined' || typeof banBuildWorkbook!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
    const brId=banBranchId(), semId=state.semId;
    const bus=banCollect(brId, semId);
    if(!bus.length){ toast('내보낼 표가 없어요','err'); return; }
    const brName=(getBranch(brId)||{}).name||'분원';
    const sn=(db.semesters.find(s=>s.id===semId)||{}).name||'';
    const d={ title: brName+' 반배정표'+(sn?' · '+sn:''), bus: bus.map(([label,grp])=>({
      label, noBu: label===BAN_NOBU,
      classes: [...grp.classes.entries()].sort((a,b)=> (banLvRank(a[1].level)-banLvRank(b[1].level)) || String(a[1].label).localeCompare(String(b[1].label))).map(x=>x[1])
    })) };
    const wb=banBuildWorkbook(ExcelJS, d);
    const buf=await wb.xlsx.writeBuffer();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=brName+'_반배정표'+(sn?'_'+sn:'')+'.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    toast('엑셀을 다운로드했습니다','ok');
  }catch(e){ console.error(e); toast('엑셀 생성 실패','err'); }
}
/* ============================================================================
   11. 분원 — Dashboard (요약 + 담임별 현황). 업로드 버튼 없음(보는 화면)
   ============================================================================ */
function activeBranchId(){
  // admin이 분원상세에서 담임/반 진입 시 컨텍스트 분원, branch면 자기 분원
  return state.viewBranchId || (session.role==='branch' ? session.branchId : null);
}

let ACE_MOVE_OUTCOMES_LOADING=false;
function renderBranchDashboard(){
  const branchId = session.branchId;
  state.viewBranchId = branchId;
  /* 진급 카드는 담임이 '진급여부 선택'으로 확정한 값을 쓴다 — 대시보드에서도 한 번 불러와 다시 그린다(실패해도 SEM 이 정해져서 반복하지 않는다) */
  if(aceMoveSeasonOn(state.semId) && !ACE_MOVE_OUTCOMES_LOADING && ACE_MOVE_OUTCOMES_SEM!==aceMoveCohortSemId(state.semId)){
    ACE_MOVE_OUTCOMES_LOADING=true;
    Promise.all([loadAceExamResults(aceMoveCohortSemId(state.semId)), loadAceMoveOutcomes(aceMoveCohortSemId(state.semId))]).finally(()=>{
      ACE_MOVE_OUTCOMES_LOADING=false;
      const p=parseRoute().parts; if((p[0]||'branch')==='branch' && !p[1]) render();
    });
  }
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:`${b.name} Dashboard`}]);

  const hc = headcountClean(branchId, semId);
  const rates = calcRates(rateRecordsOf(branchId, semId), branchId, semId);
  const teachers = teachersOf(branchId, semId);

  let html = examStageWarn(branchId, semId) + `
    <div class="page-head">
      <h2>${esc(b.name)} Dashboard</h2>
      <div class="sub">${esc(db.semesters.find(s=>s.id===semId).name)} 운영 현황</div>
    </div>
<div class="kpi-row ${aceMoveSeasonOn(semId)?'c7':'c6'}">
      ${kpiCard('학기초 인원', hc.start, {unit:'명', ca:hc.ca.start})}
      ${kpiCard('신규생', hc.newCnt, {unit:'명', ca:hc.ca.newCnt})}
      ${kpiCard('전입', hc.transferIn, {unit:'명', ca:hc.ca.transferIn})}
      ${kpiCard('퇴원생', hc.withdraw, {unit:'명', ca:hc.ca.withdraw})}
      ${kpiCard('전출', hc.transfer, {unit:'명', ca:hc.ca.transfer})}
      ${kpiCard('현 재원생', hc.active, {unit:'명', accent:true, ca:hc.ca.active})}
      ${aceMoveSeasonOn(semId) ? (()=>{ const mv=aceMoveStats(branchId, semId);
        /* 숫자는 'ACE 진급생' 화면과 같다 — 진급 = 담임이 확정한 학생. 담임이 고른 값을 아직 못 불러왔으면 … 로 두고, 불러오면 다시 그린다. */
        if(!mv.loaded) return kpiCard('진급 (체스→에이스)', ACE_MOVE_OUTCOMES_OK?'…':'—', {badgesHtml:`<span class="ca-wait">${ACE_MOVE_OUTCOMES_OK?'불러오는 중':'진급 기록을 못 불러왔어요'}</span>`});
        /* 대시보드에는 '가을학기 초5 총 몇 명 중 퇴원 몇 명, 진급 몇 명, 진급률'만 보여준다(운영자 2026-12-02).
           얼리버드·선택 전·진급 안함은 뺐다 — 겨울학기엔 얼리버드라는 말이 맞지 않고, 선택 전은 담임 화면에서 볼 일이다. */
        return kpiCard('진급 (체스→에이스)', mv.promoted, {unit:'명',
          badgesHtml:`<span class="ca-wait" title="가을학기 기준 초등5 체스 학생 전체(퇴원 포함)">초5 ${mv.total}명 중</span><span class="status-badge withdraw">퇴원 ${mv.withdrawn}</span><span class="ca-ace">진급률 ${mv.rate}%</span>`}); })() : ''}
    </div>
    ${stuSearchPanelHTML()}
    <div class="sect-head"><h3>전체 상담률</h3>
    <span class="cnt">단계별 진행 현황</span></div>
    ${ratePanel(rates)}
    <div class="sect-head"><h3>담임별 현황</h3>
      ${teachers.length?teacherCardsSection(teachers, branchId, 'branch').sortBar:''}</div>`;

  if(teachers.length===0){
    html += emptyState('아직 데이터가 없습니다', '데이터관리 메뉴에서 전체명단과 상담이력을 업로드하면 현황이 표시됩니다.');
  } else {
    html += `<div class="card-grid g3">` + teacherCardsSection(teachers, branchId, 'branch').cards + `</div>`;
  }
  el('content').innerHTML = html;
  state.stuSearchBranch = branchId;
  renderStuSearch();
}

/* ============================================================================
   11-1. ACE 이관생 — 체스→에이스 이관 대상자 (분원 전체 / 담임은 자기 반만)
   ----------------------------------------------------------------------------
   점수(E6·단어·해석)·최종레벨은 초등5 ACE 진급시험 채점 화면(ace-e5-grading.html,
   별도 파일)이 ace_e5_exam_results 표에 저장해둔 걸 그대로 읽어온다.
   정답지(40문항 등)는 그 파일 한 곳에만 둬서, 점수는 그쪽이 저장할 때 이미
   계산해서 넣어둔 obj_score/vocab_score/trans_score 칸만 읽는다 — 정답지를
   여기에도 복사해 넣으면 한쪽만 고쳤을 때 서로 다른 점수가 나오는 문제가
   생기기 때문(이 저장소에서 app.js/inwon-app/app.js 함수 중복 때문에 반복됐던
   문제와 같은 함정).

   '진급 안함' 처리 — 기본은 전원 '진급'(행이 없으면 진급)이고, 분원이 예외로
   누른 학생만 사유와 함께 ace_move_outcomes에 저장한다. 미통과 관리·명단 제외
   기능과 같은 방식: saveDB 안 쓰고 이 표에만 직접 쓴다.
   ============================================================================ */
let ACE_EXAM_RESULTS={}, ACE_EXAM_RESULTS_SEM=null;
let ACE_MOVE_OUTCOMES={}, ACE_MOVE_OUTCOMES_SEM=null, ACE_MOVE_OUTCOMES_OK=true;
async function loadAceExamResults(cohortSemId){
  if(ACE_EXAM_RESULTS_SEM===cohortSemId) return;
  try{
    const {data,error}=await sb.from('ace_e5_exam_results')
      .select('student_id,obj_score,vocab_score,trans_score,final_level,obj_answers,vocab_answers,trans_scores').eq('semester_id',cohortSemId);
    if(error) throw error;
    ACE_EXAM_RESULTS={}; (data||[]).forEach(r=>{ if(r.student_id) ACE_EXAM_RESULTS[r.student_id]=r; });
  }catch(e){ ACE_EXAM_RESULTS={}; }
  ACE_EXAM_RESULTS_SEM=cohortSemId;
}
async function loadAceMoveOutcomes(cohortSemId){
  if(ACE_MOVE_OUTCOMES_SEM===cohortSemId) return;
  try{
    const {data,error}=await sb.from('ace_move_outcomes').select('*').eq('cohort_semester_id',cohortSemId);
    if(error) throw error;
    ACE_MOVE_OUTCOMES={}; (data||[]).forEach(r=>{ ACE_MOVE_OUTCOMES[r.student_id]=r; });
    ACE_MOVE_OUTCOMES_OK=true;
  }catch(e){ ACE_MOVE_OUTCOMES={}; ACE_MOVE_OUTCOMES_OK=false; }
  ACE_MOVE_OUTCOMES_SEM=cohortSemId;
}
/* 진급 여부 — 예전엔 이 표에 행이 있으면 무조건 '진급 안함'이었고, 행이
   없으면(기본값) 화면엔 그냥 회색 '진급'으로 떴다. 그런데 "아무도 안 건드려서
   기본값인 것"과 "담임이 직접 '진급'으로 확정한 것"이 구분이 안 된다는
   지적으로, decision 칸을 둬서 둘 다 명시적으로 저장한다
   (sql/ace_move_outcomes_decision.sql 로 칸 추가 — reason도 진급 확정에는
   필요 없어서 nullable로 바꿨다).
   한 명이든 여러 명이든 같은 팝업·같은 함수로 처리한다. */
async function aceMoveSetDecisionBulk(studentIds, cohortSemId, branchId, decision, reason){
  if(!ACE_MOVE_OUTCOMES_OK){ toast('sql/ace_move_outcomes_decision.sql을 먼저 실행해주세요','err'); return; }
  /* 이미 그 상태인 학생만 골라서 눌러도 "n명 표시했어요"라고 뜨면, 뭘 눌러도
     똑같이 성공 토스트만 보이고 뱃지는 그대로였을 뿐인데 안 바뀐다는 오해를
     산다 — 실제로 바뀌는 학생만 센다. */
  const changed = studentIds.filter(id=>{ const o=ACE_MOVE_OUTCOMES[id]; return !o || o.decision!==decision; });
  const label = decision==='promote' ? '진급' : '진급 안함';
  if(!changed.length){
    toast(`선택한 학생은 이미 ${label} 상태였어요(바뀐 게 없어요)`);
    ACE_MOVE_SELECTED.clear(); renderAceMoveBody();
    return;
  }
  const now=new Date().toISOString();
  const payload=changed.map(studentId=>({id:'amo_'+cohortSemId+'_'+studentId, student_id:studentId, cohort_semester_id:cohortSemId,
    branch_id:branchId, decision, reason:(reason&&reason.trim())||null, updated_by:(session.username||session.teacherName||''), updated_at:now}));
  const {error}=await sb.from('ace_move_outcomes').upsert(payload,{onConflict:'student_id,cohort_semester_id'});
  if(error){ toast('저장 실패: '+error.message,'err'); return; }
  payload.forEach(p=>{ ACE_MOVE_OUTCOMES[p.student_id]=p; });
  studentIds.forEach(id=>ACE_MOVE_SELECTED.delete(id));
  toast(`${changed.length}명 ${label}으로 표시했어요`);
  renderAceMoveBody(); /* renderAceMove()는 필터·검색·페이지를 초기화해서 쓰지 않는다 — ACE_MOVE_OUTCOMES는 이미 메모리에 반영됐으니 다시 불러올 필요도 없다 */
}
/* 진급/진급안함을 잘못(또는 임시로) 눌렀을 때 아예 '선택 전'으로 되돌리는 것 —
   진급으로 다시 누르는 것과 다르다(그건 '진급'으로 명시적으로 저장하는 것이고,
   이건 아예 기록 자체를 지워서 기본 상태로 돌리는 것). */
async function aceMoveClearDecisionBulk(studentIds, cohortSemId){
  const target = studentIds.filter(id=>!!ACE_MOVE_OUTCOMES[id]);
  if(!target.length){
    toast('선택한 학생은 이미 선택 전 상태였어요(바뀐 게 없어요)');
    ACE_MOVE_SELECTED.clear(); renderAceMoveBody();
    return;
  }
  const {error}=await sb.from('ace_move_outcomes').delete().eq('cohort_semester_id',cohortSemId).in('student_id',target);
  if(error){ toast('되돌리기 실패: '+error.message,'err'); return; }
  studentIds.forEach(id=>{ delete ACE_MOVE_OUTCOMES[id]; ACE_MOVE_SELECTED.delete(id); });
  toast(`${target.length}명 선택 전으로 되돌렸어요`);
  renderAceMoveBody();
}
/* 진급 여부 선택 팝업 — 한 명 클릭이든, 체크박스로 여러 명 고른 뒤 일괄 버튼이든
   똑같은 팝업으로 들어온다. '진급 안함'을 고르면 그 자리에서 사유를 받는다. */
let ACE_MOVE_CHOICE_CTX=null;
function openAceMoveChoice(studentIds, cohortSemId, branchId, label){
  if(!studentIds.length) return;
  ACE_MOVE_CHOICE_CTX={studentIds, cohortSemId, branchId};
  openModal(`
    <div class="modal-head"><div><h3>진급 여부 선택</h3><div class="mh-sub">${esc(label)}</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div style="display:flex;gap:10px">
        <button class="btn" style="flex:1;padding:18px 10px;font-size:14px;font-weight:700;text-align:center;display:flex;align-items:center;justify-content:center" onclick="aceMoveChoicePick('promote')">진급</button>
        <button class="btn" style="flex:1;padding:18px 10px;font-size:14px;font-weight:700;text-align:center;display:flex;align-items:center;justify-content:center;background:var(--neg-s);color:var(--neg);border-color:#f0b6b8" onclick="aceMoveChoicePick('hold')">진급 안함</button>
      </div>
      <button class="btn" style="width:100%;margin-top:10px;padding:10px;font-size:12.5px;color:var(--ink-3)" onclick="aceMoveChoicePick('clear')">선택 취소 (다시 '선택 전'으로)</button>
    </div>`);
}
function aceMoveChoicePick(choice){
  const ctx=ACE_MOVE_CHOICE_CTX; if(!ctx) return;
  if(choice==='promote'){ closeModal(); aceMoveSetDecisionBulk(ctx.studentIds, ctx.cohortSemId, ctx.branchId, 'promote', null); return; }
  if(choice==='clear'){ closeModal(); aceMoveClearDecisionBulk(ctx.studentIds, ctx.cohortSemId); return; }
  const reason=prompt(`${ctx.studentIds.length>1?ctx.studentIds.length+'명':'1명'} 학생을 '진급 안함'으로 표시하는 사유를 적어주세요.`);
  if(reason===null) return;
  if(!reason.trim()){ toast('사유를 입력해야 해요','err'); return; }
  closeModal();
  aceMoveSetDecisionBulk(ctx.studentIds, ctx.cohortSemId, ctx.branchId, 'hold', reason);
}
/* 체크박스 선택 — 퇴원 확정된 학생은 진급 여부 자체가 의미 없어서 선택 대상에서 뺀다. */
let ACE_MOVE_SELECTED=new Set();
function aceMoveToggleSelect(studentId, checked){
  if(checked) ACE_MOVE_SELECTED.add(studentId); else ACE_MOVE_SELECTED.delete(studentId);
  aceMoveRenderResults();
}
function aceMoveSelectAllVisible(){
  aceMoveFiltered().forEach(x=>{ if(!x.withdrawn) ACE_MOVE_SELECTED.add(x.rec.studentId); });
  aceMoveRenderResults();
}
function aceMoveClearSelection(){ ACE_MOVE_SELECTED.clear(); aceMoveRenderResults(); }
/* 퇴원 아닌 전원을 한 번에 '진급'으로 확정. 담임이 이미 '진급 안함'으로 고른 학생은 덮어쓰지 않는다. */
function aceMovePromoteAll(){
  const all=ACE_MOVE_FULLLIST.filter(x=>!x.withdrawn);
  const hold=all.filter(x=>aceMoveStatusOf(x)==='hold');
  const ids=all.filter(x=>aceMoveStatusOf(x)!=='hold').map(x=>x.rec.studentId);
  if(!ids.length){ toast('진급 처리할 학생이 없어요'); return; }
  openConfirm('전체 진급 처리',
    `퇴원 학생을 뺀 ${ids.length}명을 모두 '진급'으로 확정합니다.`+(hold.length?`\n(이미 '진급 안함'으로 고른 ${hold.length}명은 그대로 둡니다)`:'')+`\n\n진행할까요?`,
    ()=>{ closeModal(); aceMoveSetDecisionBulk(ids, ACE_MOVE_FULLLIST.cohortSemId, (session.role==='teacher'?session.branchId:activeBranchId()), 'promote', null); },
    {yesLabel:'전체 진급', danger:false});
}
function aceMoveBulkOpen(){
  const ids=[...ACE_MOVE_SELECTED];
  if(!ids.length) return;
  openAceMoveChoice(ids, ACE_MOVE_FULLLIST.cohortSemId, (session.role==='teacher'?session.branchId:activeBranchId()), `선택한 ${ids.length}명 일괄 처리`);
}
/* 2페이지로 안 넘어가던 버그 — 전체 render()를 다시 불렀더니 그 안에서 도는
   renderAceMove()가 데이터를 다시 불러오면서 끝에 state.aceMovePage=1을
   무조건 되돌려놔서, 페이지 번호를 2로 바꿔봐야 곧바로 1로 덮어써졌다.
   페이지 번호는 명단 표만 다시 그리면 되므로 aceMoveRenderResults()만 부른다
   (검색창 처리와 같은 이유 — 전체를 다시 그릴 필요가 없다). */
function aceMoveSetPage(n){ state.aceMovePage=n; aceMoveRenderResults(); }
const ACE_MOVE_PER=15;
function aceMovePager(pg, pgN, total){
  if(total<=ACE_MOVE_PER) return `<div style="padding:10px 4px;font-size:12px;color:var(--ink-3)">전체 ${total}명</div>`;
  const btn=(n,lab,dis)=>`<button ${dis?'disabled':''} onclick="aceMoveSetPage(${n})" style="border:1px solid var(--line);background:${n===pg?'var(--brand)':'var(--surface)'};color:${n===pg?'#fff':'var(--ink-2)'};font:inherit;font-weight:700;font-size:12.5px;padding:5px 11px;border-radius:8px;cursor:${dis?'default':'pointer'};opacity:${dis?.4:1}">${lab}</button>`;
  let mid='';
  for(let i=1;i<=pgN;i++){ if(i===1||i===pgN||Math.abs(i-pg)<=2) mid+=btn(i,i,false); else if(mid.slice(-3)!=='...') mid+='<span style="color:var(--ink-3);padding:0 2px">...</span>'; }
  return `<div style="display:flex;gap:6px;align-items:center;justify-content:center;padding:14px 4px;flex-wrap:wrap">${btn(pg-1,'← 이전',pg<=1)}${mid}${btn(pg+1,'다음 →',pg>=pgN)}</div>`;
}
function aceMoveScorePill(value,max,tierUp,tierDown){
  if(value==null) return '<span style="color:var(--ink-3);font-size:12px">-</span>';
  const pct = max? Math.round(value/max*100) : 0;
  const tier = pct>=(tierUp!=null?tierUp:70)?'good':(pct<(tierDown!=null?tierDown:40)?'low':'');
  return `<span class="acemv-scorepill ${tier}">${value}<span class="max">/${max}</span></span>`;
}
/* 실제 응시 여부 — 채점 화면(ace-e5-grading.html)이 저장할 때 화면에 불러온
   반 전체 학생을 통째로 upsert하기 때문에(한 명도 안 건드려도), 행이 있다고
   해서 응시했다는 뜻이 아니다. 안 건드린 학생은 obj_answers/vocab_answers/
   trans_scores가 전부 빈 객체({})로 저장되므로, 그걸로 진짜 응시를 가린다.
   이걸 점수 0점과 구분 못 하면(= 행 존재만으로 판단하면) 얼리버드 이관생을
   빼고 남은 학생 전원이 '응시함'으로 잡혀서 '진급 안함' 수가 크게 부풀었다. */
function aceMoveTested(studentId){
  const ex = ACE_EXAM_RESULTS[studentId];
  if(!ex) return false;
  const hasAny=o=>o && typeof o==='object' && Object.keys(o).length>0;
  return hasAny(ex.obj_answers) || hasAny(ex.vocab_answers) || hasAny(ex.trans_scores);
}
function aceMoveScoreCell(studentId){
  const ex = ACE_EXAM_RESULTS[studentId];
  if(!aceMoveTested(studentId)) return '<span style="color:var(--ink-3);font-size:12px">미응시</span>';
  const row=(label,pill)=>`<span style="display:flex;align-items:baseline;gap:5px"><span style="font-size:10.5px;color:var(--ink-3);width:34px;flex:none">${label}</span>${pill}</span>`;
  return `<div style="display:flex;flex-direction:column;gap:3px;align-items:flex-start">
    ${row('객관식', aceMoveScorePill(ex.obj_score,100))}
    ${row('단어', aceMoveScorePill(ex.vocab_score,40))}
    ${row('해석', aceMoveScorePill(ex.trans_score,100))}
  </div>`;
}
function aceMoveReportLink(branchId, semId, role, studentCode){
  const p=new URLSearchParams();
  p.set('sem',semId); p.set('role',role); if(branchId) p.set('branch',branchId);
  if(studentCode) p.set('report',studentCode);
  return `../ace-e5-grading.html?${p.toString()}`;
}
/* 진급여부 — 통합 상태값 3가지로 정리(퇴원/진급 안함/진급), 필터·배지 둘 다 이걸로 */
/* 'hold'(진급 안함)/'promote'(진급)는 전부 담임이 '진급여부 선택'에서 직접
   고른 것만 해당한다 — 행이 없으면 'undecided'(아직 아무도 안 건드림).
   예전엔 행이 없으면 화면에 그냥 회색 '진급'이 떠서, 기본값인지 담임이
   확인하고 진급으로 둔 건지 구분이 안 됐다. */
function aceMoveStatusOf(x){
  if(x.withdrawn) return 'withdraw';
  const o = ACE_MOVE_OUTCOMES[x.rec.studentId];
  if(!o) return (x.transferred && x.moved) ? 'promote' : 'undecided';   // 에이스 분원으로 이관(에이스 반 배정까지 됨) = 진급
  return o.decision==='promote' ? 'promote' : 'hold';
}
/* 1차(얼리버드: 여름 체스 → 가을 에이스, 진급고사 없이) / 2차(정식: 가을 진급고사 → 겨울 에이스) 구분 — 통합관리 app.js 의 aceMoveWaveOf 와 같은 규칙.
   '1' 1차 · '2' 2차 · 'x' 신규 에이스 입학(가을에 에이스 반인데 여름 체스 기록 없음 — 처음부터 B레벨로 들어와 진급고사를 본 학생, 대상자·진급률에는 포함) · 'wd' 퇴원 · 'p' 아직 겨울 반 없음(가을학기를 보는 중 = 2차는 겨울에 반영).
   2026-12-16: 가을·겨울을 같은 숫자로 보여주지 않으려고 만들었다. 가을학기에는 2차가 0이고 1차만 센다. */
function aceMoveWaveOf(x, semId){
  if(x.withdrawn) return 'wd';
  const cohort = aceMoveCohortSemId(semId);
  if(x.movedBranch){
    const linked = ACE_LINKED_TRANSFER[x.fallRec.branchId];
    const fallInLinked = db.semesterRecords.find(r=>r.studentId===x.fallRec.studentId && r.branchId===linked
      && r.semesterId===cohort && (r.kind||'regular')!=='exam' && !isChess(r.className));
    return fallInLinked ? '1' : '2';
  }
  if(!isChess(x.fallRec.className)){
    return (x.prevClassName && isChess(x.prevClassName)) ? '1' : 'x';
  }
  if(x.moved) return '2';
  return semId===cohort ? 'p' : 'wd';
}
const ACE_WAVE_TAG = {'1':['#fdeedd','#c06a14','1차 얼리버드'],'2':['#e6eafc','#4257c9','2차 정식 진급'],'x':['#eee','#777','신규 에이스 입학'],'wd':['#fdecec','#c0392b','퇴원·미반영'],'p':['#f1f0f6','#8a86a3','겨울 반영 전']};
/* 상태 배지만(클릭 동작 없음) — 선택 버튼·일괄 처리 결과창에서 같이 쓴다. */
function aceMoveStatusBadge(x){
  const status = aceMoveStatusOf(x);
  if(status==='withdraw'){
    const reasonCode = x.curRec && x.curRec.withdrawReason;
    const reasonLabel = reasonCode ? (wdReasonLabel(reasonCode)||reasonCode) : '';
    return `<span class="status-badge withdraw" title="${esc(reasonLabel)}">퇴원</span>`;
  }
  if(status==='hold'){
    const outcome = ACE_MOVE_OUTCOMES[x.rec.studentId];
    return `<span class="ca-early" title="${esc(outcome.reason||'')}" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">진급 안함</span>`;
  }
  if(status==='promote'){
    return `<span class="ca-ace" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">진급</span>`;
  }
  /* undecided — 색깔을 넣으면 '이미 확정된 것'처럼 보인다는 지적으로,
     아직 아무것도 안 고른 상태는 색 없는 중립 배지로만 보여준다. */
  return `<span style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700;background:var(--surface-2);color:var(--ink-3)">선택 전</span>`;
}
/* 진급여부 칸 — 직접 클릭해서 바로 바뀌는 대신(언제 눌러야 하는지 헷갈린다는
   지적), 퇴원 확정된 애 말고는 전부 '진급여부 선택' 버튼을 두고 팝업에서
   진급/진급안함을 고르게 한다. 얼리버드로 이미 반이 바뀐 애도 나중에
   되돌릴 일이 있을 수 있어 버튼은 똑같이 둔다. */
function aceMoveOutcomeCell(x){
  const r=x.rec, st=getStudent(r.studentId);
  const name = esc(st?st.name:'');
  const badge = aceMoveStatusBadge(x);
  if(x.withdrawn) return badge;
  return `<div style="display:flex;flex-direction:column;gap:5px;align-items:flex-start">
    ${badge}
    <button class="btn sm" style="padding:3px 9px;height:auto;font-size:11px"
      onclick="openAceMoveChoice(['${r.studentId}'],'${x.cohortSemId}','${esc(x.branchIdForSave)}','${name}')">진급여부 선택</button>
  </div>`;
}
/* 필터 상태 — 명단 화면 들어올 때마다 초기화(이전에 걸어둔 필터가 다른 분원·학기에서
   그대로 남아있지 않게). 드롭다운·검색창은 re-fetch 없이 renderAceMoveBody만 다시 부른다. */
let ACE_MOVE_FILTER={teacher:'',level:'',status:'',q:''};
let ACE_MOVE_FULLLIST=[];
function aceMoveSetFilter(key,v){ ACE_MOVE_FILTER[key]=v; state.aceMovePage=1; renderAceMoveBody(); }
/* 검색창 한글 입력 — compositionstart/compositionend로 조합 중 렌더를 미루고
   포커스를 되돌려주는 걸로는 안 됐다(조합 세션이 글자 단위로 끊기는 IME가
   있어서, 다시 그릴 때마다 input DOM이 바뀌는 것 자체가 문제였다 — 새 노드로
   포커스를 옮기면 그 사이 IME 조합 상태가 깨져 자음·모음이 안 합쳐지고
   낱자로 떨어졌다). 그래서 검색어를 바꿀 때는 입력창이 있는 필터바는 그대로
   두고, 명단 표(#acemv-results)만 따로 다시 그린다 — input 자체는 한 번도
   다시 만들어지지 않으니 IME가 안 끊긴다. KPI는 전체 인원 기준이라 검색에
   영향 안 받아서 같이 다시 그릴 필요도 없다. */
function aceMoveSearchInput(elm){
  ACE_MOVE_FILTER.q=elm.value; state.aceMovePage=1;
  aceMoveRenderResults();
}
function aceMoveFiltered(){
  const f=ACE_MOVE_FILTER;
  return ACE_MOVE_FULLLIST.filter(x=>{
    if(f.teacher && x.rec.teacher!==f.teacher) return false;
    if(f.level && (x.fallRec.classLabel||x.fallRec.className)!==f.level) return false;
    if(f.status && aceMoveStatusOf(x)!==f.status) return false;
    if(f.q){
      const st=getStudent(x.rec.studentId);
      if(!st || !String(st.name).includes(f.q)) return false;
    }
    return true;
  });
}
/* '이관 대상자 명단' 표 하나만 — 검색어가 바뀔 때 이 함수만 다시 불러서
   #acemv-results 안쪽만 갈아끼운다(필터바·검색창은 그대로 둔 채). */
function aceMoveResultsHtml(isTeacherView, branchId, cohortSemId){
  const list = aceMoveFiltered().sort((a,b)=>{
    const an=(getStudent(a.rec.studentId)||{}).name||'', bn=(getStudent(b.rec.studentId)||{}).name||'';
    return an.localeCompare(bn,'ko');
  });
  const pgN=Math.max(1, Math.ceil(list.length/ACE_MOVE_PER));
  const pg=Math.min(Math.max(1, state.aceMovePage||1), pgN);
  state.aceMovePage=pg;
  const pageList=list.slice((pg-1)*ACE_MOVE_PER, pg*ACE_MOVE_PER);

  const rows = pageList.map((x,i)=>{
    const r = x.rec, st = getStudent(r.studentId);
    const ex = ACE_EXAM_RESULTS[r.studentId];
    const checkCell = x.withdrawn ? '<td></td>'
      : `<td><input type="checkbox" ${ACE_MOVE_SELECTED.has(r.studentId)?'checked':''} onchange="aceMoveToggleSelect('${r.studentId}',this.checked)"></td>`;
    return `<tr>
      ${checkCell}
      <td>${(pg-1)*ACE_MOVE_PER+i+1}</td>
      <td>${esc(st?st.name:'')}</td>
      ${isTeacherView?'':`<td>${esc(r.teacher)}</td>`}
      <td><span class="ca-chess" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${esc(x.fallRec.classLabel||x.fallRec.className)}</span></td>
      <td>${ex&&ex.final_level?esc(ex.final_level):'<span style="color:var(--ink-3)">-</span>'}</td>
      <td>${aceMoveScoreCell(r.studentId)}</td>
      <td><a href="${aceMoveReportLink(branchId, cohortSemId, session.role, st?st.code:'')}" target="_blank" rel="noopener" style="font-size:12px;font-weight:700;color:var(--brand)">성적표 ↗</a></td>
      <td>${(()=>{ const m=ACE_WAVE_TAG[aceMoveWaveOf(x,ACE_MOVE_FULLLIST.semId)]; return `<span style="background:${m[0]};color:${m[1]};padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${m[2]}</span>`; })()}</td>
      <td>${aceMoveOutcomeCell(x)}</td>
    </tr>`;
  }).join('');

  const selN = ACE_MOVE_SELECTED.size;
  return `
    <div class="sect-head"><h3>진급 대상자 명단</h3><span class="cnt">${list.length}명</span></div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--surface-2);border:1px solid var(--line);border-radius:11px;padding:9px 12px;margin-bottom:10px">
      <span style="font-size:12.5px;font-weight:700;color:var(--ink-2)">선택 ${selN}명</span>
      <button class="btn sm primary" ${selN?'':'disabled'} onclick="aceMoveBulkOpen()">선택한 학생 진급여부 일괄 선택</button>
      <button class="btn sm primary" onclick="aceMovePromoteAll()">전체 진급 (퇴원 제외)</button>
      <button class="btn sm" onclick="aceMoveClearSelection()">선택 해제</button>
    </div>
    <div class="table-wrap"><div class="table-scroll"><table class="grid">
      <thead><tr><th style="width:34px"></th><th style="width:44px">번호</th><th style="width:90px">이름</th>${isTeacherView?'':'<th style="width:110px">담임</th>'}<th style="width:110px">가을학기 레벨</th><th style="width:100px">ACE 진급레벨</th><th style="width:110px">점수</th><th style="width:80px">성적표</th><th style="width:110px">구분</th><th style="width:120px">진급 여부</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>${aceMovePager(pg, pgN, list.length)}</div>`;
}
function aceMoveRenderResults(){
  const isTeacherView = session.role==='teacher';
  const branchId = isTeacherView ? session.branchId : activeBranchId();
  const cohortSemId = ACE_MOVE_FULLLIST.cohortSemId;
  const target = document.getElementById('acemv-results');
  if(target) target.innerHTML = aceMoveResultsHtml(isTeacherView, branchId, cohortSemId);
}
function renderAceMoveBody(){
  const isTeacherView = session.role==='teacher';
  const branchId = isTeacherView ? session.branchId : activeBranchId();
  const cohortSemId = ACE_MOVE_FULLLIST.cohortSemId;
  const semId = ACE_MOVE_FULLLIST.semId;

  const teachers=[...new Set(ACE_MOVE_FULLLIST.map(x=>x.rec.teacher).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  const levels=[...new Set(ACE_MOVE_FULLLIST.map(x=>x.fallRec.classLabel||x.fallRec.className).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));

  /* 숫자 정리(2026-12-02) — 대시보드 카드(aceMoveStats)와 같은 기준으로 세고, 넷(진급/진급 안함/선택 전/퇴원)을 합치면 대상자 전체가 되게 했다.
     예전엔 '시험 보고 퇴원'한 학생이 어느 칸에도 없어서 62+4+0=66 ≠ 67 이었다. 진급률은 퇴원생도 분모에 넣는다(퇴원을 반영). 퇴원 칸에 마우스를 올리면 누군지 뜬다. */
  const mv = aceMoveStatsOf(ACE_MOVE_FULLLIST, semId);
  const waveN={'1':0,'2':0,'x':0,'wd':0,'p':0}; ACE_MOVE_FULLLIST.forEach(x=>{ waveN[aceMoveWaveOf(x,semId)]++; });
  const total = mv.total, promoted = mv.promoted, rate = mv.rate;
  const heldAll = mv.held, heldTested = mv.heldTested, undecided = mv.waiting;
  const withdrawNoExam = mv.withdrawNoExam, withdrawTested = mv.withdrawTested;

  let html = `
    <div class="page-head">
      <h2>ACE 진급생</h2>
      <div class="sub">${isTeacherView?'내 반 · ':esc(getBranch(branchId).name)+' · '}초5 · 체스 → 에이스 진급 대상자 · ${esc(aceSemName(semId))}${cohortSemId!==semId?' (가을 '+esc(aceSemName(cohortSemId))+' 명단 기준)':''}</div>
    </div>
    <div class="kpi-row c7">
      ${kpiCard('진급 대상자', total, {unit:'명', badgesHtml:`<span class="ca-wait">퇴원 ${mv.withdrawn}명 포함</span>`})}
      ${kpiCard('전체 진급률', rate, {unit:'%', badgesHtml:`<span class="ca-wait">퇴원 포함 ${total}명 기준</span>`})}
      ${kpiCard('진급으로 선택', promoted, {unit:'명'})}
      ${kpiCard('진급 안함', heldAll, {unit:'명', badgesHtml:`<span class="ca-wait">시험 본 학생 ${heldTested}</span>`})}
      ${kpiCard('선택 전', undecided, {unit:'명'})}
      ${kpiCard('진급시험 안보고 퇴원', withdrawNoExam, {unit:'명', pop:mv.wdNoExamList})}
      ${kpiCard('진급시험 보고 퇴원', withdrawTested, {unit:'명', pop:mv.wdTestedList})}
    </div>
    <div class="kpi-row c2" style="margin-top:10px;grid-template-columns:repeat(3,1fr)">
      ${kpiCard('1차 얼리버드', waveN['1'], {unit:'명', badgesHtml:'<span class="ca-wait">여름 체스 → 가을 에이스(진급고사 없이)</span>'})}
      ${kpiCard('2차 정식 진급', waveN['2'], {unit:'명', badgesHtml:`<span class="ca-wait">${cohortSemId===semId?'겨울학기에 반영돼요':'가을 진급고사 → 겨울 에이스'}</span>`})}
      ${kpiCard('신규 에이스 입학', waveN['x'], {unit:'명', badgesHtml:'<span class="ca-wait">처음부터 B레벨 · 진급고사 봄</span>'})}
    </div>`;

  if(ACE_MOVE_FULLLIST.length===0){
    html += emptyState('대상자가 없습니다', isTeacherView?'내 반에는 초5 체스 진급 대상 학생이 없습니다.':'이 분원에는 초5 체스 진급 대상 학생이 없습니다.');
    el('content').innerHTML = html;
    return;
  }

  const teacherOpts = teachers.map(t=>`<option value="${esc(t)}" ${ACE_MOVE_FILTER.teacher===t?'selected':''}>${esc(t)}</option>`).join('');
  const levelOpts = levels.map(l=>`<option value="${esc(l)}" ${ACE_MOVE_FILTER.level===l?'selected':''}>${esc(l)}</option>`).join('');
  const statusOpts = [['undecided','선택 전'],['promote','진급'],['hold','진급 안함'],['withdraw','퇴원']]
    .map(([v,l])=>`<option value="${v}" ${ACE_MOVE_FILTER.status===v?'selected':''}>${l}</option>`).join('');
  html += `
    <div class="acemv-filterbar">
      ${isTeacherView?'':`<select onchange="aceMoveSetFilter('teacher',this.value)"><option value="">담임 전체</option>${teacherOpts}</select>`}
      <select onchange="aceMoveSetFilter('level',this.value)"><option value="">가을학기 레벨 전체</option>${levelOpts}</select>
      <select onchange="aceMoveSetFilter('status',this.value)"><option value="">진급여부 전체</option>${statusOpts}</select>
      <input type="text" placeholder="이름 검색" value="${esc(ACE_MOVE_FILTER.q)}" oninput="aceMoveSearchInput(this)">
    </div>
    <div id="acemv-results">${aceMoveResultsHtml(isTeacherView, branchId, cohortSemId)}</div>`;

  const earlyList = ACE_MOVE_FULLLIST.filter(x=>x.moved);   // 진급 이력 = 지금 에이스 반에 있는 학생(얼리버드·겨울 진급 모두)
  if(earlyList.length){
    const hrows = earlyList.map(x=>{
      const r=x.rec, st=getStudent(r.studentId);
      return `<tr>
        <td>${esc(st?st.name:'')}</td>
        <td><span class="ca-chess" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${esc(x.prevClassLabel||x.prevClassName||'')}</span></td>
        <td><span class="ca-ace" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${esc(r.classLabel||r.className)}</span></td>
        ${isTeacherView?'':`<td>${esc(r.teacher)}</td>`}
      </tr>`;
    }).join('');
    html += `
      <div class="sect-head" style="margin-top:22px"><h3>진급 이력</h3><span class="cnt">직전 학기 대비 반이 체스→에이스로 바뀐 학생 · ${earlyList.length}명</span></div>
      <div class="table-wrap"><div class="table-scroll"><table class="grid">
        <thead><tr><th>이름</th><th>이전 반</th><th>현재 반</th>${isTeacherView?'':'<th>담임</th>'}</tr></thead>
        <tbody>${hrows}</tbody>
      </table></div></div>`;
  }

  el('content').innerHTML = html;
}
async function renderAceMove(){
  const isTeacherView = session.role==='teacher';
  const branchId = isTeacherView ? session.branchId : activeBranchId();
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs(isTeacherView ? [{label:'ACE 진급생'}] : [{label:`${b.name} Dashboard`, go:'branch'},{label:'ACE 진급생'}]);

  if(!aceMoveSeasonOn(semId)){
    el('content').innerHTML = `<div class="page-head"><h2>ACE 진급생</h2><div class="sub">${esc(aceSemName(semId))}</div></div>`
      + emptyState('가을·겨울학기에만 보여요', '진급은 가을학기 진급테스트를 거쳐 겨울학기부터 반영되는 절차라, 그 외 학기엔 대상자가 없습니다.');
    return;
  }

  el('content').innerHTML = `<div class="page-head"><h2>ACE 진급생</h2><div class="sub">불러오는 중…</div></div>`;
  const cohortSemId = aceMoveCohortSemId(semId);
  await Promise.all([loadAceExamResults(cohortSemId), loadAceMoveOutcomes(cohortSemId)]);

  let fullList = aceMoveCandidates(branchId, semId);
  if(isTeacherView) fullList = fullList.filter(x=>x.rec.teacher===session.teacherName);
  fullList.forEach(x=>{ x.cohortSemId=cohortSemId; x.branchIdForSave=branchId; });
  fullList.cohortSemId=cohortSemId; fullList.semId=semId;
  ACE_MOVE_FULLLIST=fullList;
  ACE_MOVE_FILTER={teacher:'',level:'',status:'',q:''};
  ACE_MOVE_SELECTED.clear();
  state.aceMovePage=1;

  renderAceMoveBody();
}

/* ============================================================================
   12. 담임 상세 — 담당 반 목록
   ============================================================================ */
function renderTeacherDetail(teacher){
  const branchId = activeBranchId();
  if(!branchId){ go(session.role==='admin'?'admin':'branch'); return; }
  const b = getBranch(branchId);
  const semId = state.semId;
  const isAdmin = session.role==='admin';

  // crumbs & back differ by role
  if(isAdmin){
    crumbs([{label:'통합 대시보드', go:'admin'},{label:b.name, go:'admin/branch/'+branchId},{label:teacher}]);
  } else {
    crumbs([{label:`${b.name} Dashboard`, go:'branch'},{label:teacher}]);
  }

const trecs = activeRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  if(trecs.length===0){ el('content').innerHTML = emptyState('해당 담임 데이터가 없습니다',''); return; }
  const rates = calcRates(rateRecordsOfTeacher(branchId, semId, teacher), branchId, semId);
  const classes = classesOf(branchId, semId, teacher);
  const classCount = classes.length;

  const backTarget = isAdmin ? 'admin/branch/'+branchId : 'branch';
  const backLabel = isAdmin ? b.name : `${b.name} Dashboard`;

  let html = `
    ${backLink(backLabel, backTarget)}
    <div class="page-head">
      <h2>${esc(teacher)} <span style="font-size:14px;font-weight:500;color:var(--ink-3)">담임</span></h2>
      <div class="sub">${esc(b.name)} · 학생 ${trecs.length}명 · 반 ${classCount}개</div>
    </div>
    <div class="sect-head"><h3>담임 전체 상담 진행률</h3></div>
    ${ratePanel(rates)}
    <div class="sect-head"><h3>담당 반 목록</h3>
      <div class="sort-bar">
        ${classSortBtn('rate_desc','상담률 높은순')}
        ${classSortBtn('rate_asc','낮은순')}
        ${classSortBtn('name','반이름순')}
      </div></div>
    <div class="card-grid g4">`;

  // 반 정렬
  const ckey = state.classSort;
  const arr = [...classes];
  if(ckey==='rate_desc') arr.sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  else if(ckey==='rate_asc') arr.sort((a,b)=> a.rates.totalRate-b.rates.totalRate);
  else arr.sort((a,b)=> a.label.localeCompare(b.label,'ko'));
  const byRate = [...classes].sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  const bestC = byRate.length?byRate[0].className:null;
  const worstC = byRate.length>1?byRate[byRate.length-1].className:null;

  html += arr.map((cls,i)=>{
    const r = cls.rates;
    const rank = (ckey==='rate_desc')?i+1:null;
    const rankCls = rank===1?'r1':rank===2?'r2':rank===3?'r3':'';
    const mark = cls.className===bestC?'best':cls.className===worstC?'worst':null;
    const cardCls = mark==='best'?' best':mark==='worst'?' worst':'';
    const tag = mark==='best'?'<span class="tag-best">최고</span>':mark==='worst'?'<span class="tag-worst">최저</span>':'';
    return `<div class="card clickable${cardCls}" onclick="go('branch/class/${encodeURIComponent(teacher)}/${encodeURIComponent(cls.className)}')">
      ${rank?`<div class="rank-badge ${rankCls}">${rank}</div>`:''}
      <div class="card-top">
        <div>
          <div class="card-name">${esc(cls.label)} ${tag}</div>
          <div class="card-sub">학생 ${cls.studentCount}명${cls.withdrawCount?`<span style="color:var(--warn)"> · 퇴원 ${cls.withdrawCount}명 포함</span>`:''}</div>
        </div>
        <div class="card-rate">
          <div class="r num" style="color:${rateColor(r.totalRate)}">${r.totalRate}%</div>
          <div class="rl">반 상담률</div>
        </div>
      </div>
      ${stageBars(r)}
      <div class="card-foot">${incompleteTag(r.incompleteStudents)}${goArrow}</div>
    </div>`;
  }).join('');
  html += `</div>`;

  // 이 담임의 내신반 (인원 집계엔 안 들어가지만 상담표 진입용)
  const examTrecs = examRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  if(examTrecs.length>0){
    const examClassMap = new Map();
    examTrecs.forEach(r=>{ if(!examClassMap.has(r.className)) examClassMap.set(r.className,[]); examClassMap.get(r.className).push(r); });
    const examCards = [...examClassMap.entries()].map(([className, crecs])=>{
      const rs = calcRates(crecs, branchId, semId);
      return `<div class="card clickable" onclick="go('branch/class/${encodeURIComponent(teacher)}/${encodeURIComponent(className)}')">
        <div class="card-top">
          <div><div class="card-name">${esc(className)}</div>
            <div class="card-sub">학생 ${crecs.length}명 <span style="color:var(--warn)">(인원 미집계)</span>${examStageOf(crecs[0])?'':'<div style="color:var(--neg);font-weight:700;margin-top:2px">회차 미지정 — 상담률에 안 잡힘</div>'}</div></div>
          <div class="card-rate"><div class="r num" style="color:${rateColor(rs.totalRate)}">${rs.totalTarget?rs.totalRate+'%':'–'}</div>
            <div class="rl">${examStageOf(crecs[0]) ? '내신 '+examStageOf(crecs[0]) : '회차 미지정'}</div></div>
        </div>
        <div class="card-foot"><span class="incomplete-tag">내신반</span>${goArrow}</div>
      </div>`;
    }).join('');
    html += `<div class="sect-head"><h3>내신반</h3><span class="cnt">내신기간 MC 진행 · 정규 인원에는 포함되지 않음</span></div>
      <div class="card-grid g4">${examCards}</div>`;
  }
  html += incompletePanel(rateRecordsOfTeacher(branchId, semId, teacher), branchId, semId, teacher);
  el('content').innerHTML = html;
}
function classSortBtn(key,label){
  return `<button class="sb-btn ${state.classSort===key?'on':''}" onclick="setClassSort('${key}')">${label}</button>`;
}
function setClassSort(key){ state.classSort=key; render(); }

/* ============================================================================
   13. 반 상세 — 엑셀형 상담표
   ============================================================================ */
function renderClassDetail(teacher, className){
  const branchId = activeBranchId();
  if(!branchId){ go(session.role==='admin'?'admin':'branch'); return; }
  const b = getBranch(branchId);
  const semId = state.semId;
  const isAdmin = session.role==='admin';

  const recs = db.semesterRecords
    .filter(r=>r.branchId===branchId && r.semesterId===semId
      && r.teacher===teacher && r.className===className)
    .sort((a,b)=>{
      // 재원생 먼저, 그다음 퇴원생. 같은 상태면 이름순.
      const aw = a.status==='withdraw' ? 1 : 0;
      const bw = b.status==='withdraw' ? 1 : 0;
      if(aw!==bw) return aw-bw;
      return getStudent(a.studentId).name.localeCompare(getStudent(b.studentId).name,'ko');
    });
const isExamClass = recs.length>0 && (recs[0].kind||'regular')==='exam';
  if(recs.length===0){ el('content').innerHTML = emptyState('해당 반 데이터가 없습니다',''); return; }
  const rates = calcRates(recs, branchId, semId);
  const classLbl = recs[0].classLabel || classLabel(className) || className;

  const tBack = isAdmin ? 'admin/branch/'+branchId : 'branch';
  if(isAdmin){
    crumbs([{label:'통합', go:'admin'},{label:b.name, go:'admin/branch/'+branchId},
      {label:teacher, go:'branch/teacher/'+encodeURIComponent(teacher)},{label:classLbl}]);
  } else {
    crumbs([{label:`${b.name} Dashboard`, go:'branch'},
      {label:teacher, go:'branch/teacher/'+encodeURIComponent(teacher)},{label:classLbl}]);
  }

  // 표 행
  const rows = recs.map(rec=>{
    const stu = getStudent(rec.studentId);
    const originBadge = rec.origin==='new' ? '<span class="origin-badge new">신규</span>'
      : rec.origin==='return' ? '<span class="origin-badge return">복귀</span>' : '';
    const statusBadge = rec.status==='active'
      ? '<span class="status-badge active">재원</span>'
      : '<span class="status-badge withdraw">퇴원</span>';
    const _mvRec = (db.studentMovements||[]).find(m=>m.type==='classChange' && m.studentId===rec.studentId && m.branchId===branchId && m.semesterId===semId);
    let moveBadge='';
    if(_mvRec){ let _mi={}; try{_mi=JSON.parse(_mvRec.memo||'{}');}catch(e){}
      moveBadge=`<span class="origin-badge" style="background:#fff3d6;color:#b7791f;margin-left:4px" title="${esc((_mi.fromLabel||_mi.fromClass||'')+' → '+(_mi.toLabel||_mi.toClass||'')+' ('+(_mvRec.date||'')+')')}">🔀 반이동</span>`; }
    const isExam = (rec.kind||'regular')==='exam';
const cells = STAGES.map(stg=>{
      const isMc = (stg==='MC1'||stg==='MC2'||stg==='MC3');
      const isHc = (stg==='HC1'||stg==='HC2');
      const exempt = (isMc||isHc) && isExempt(rec.studentId, branchId, semId, stg);

      if(!isTarget(rec, stg, semId)){
        // 정규반에서 면제된 MC = 내신반으로 넘김. HC는 내신반 개념이 없어서 그냥 '면제 처리'.
        // 분원관리자는 클릭해서 해제 가능.
        if(exempt && !isExam){
          const clk = canEditExempt() ? `onclick="onToggleExempt('${rec.studentId}','${stg}')"` : '';
          const exTitle = isMc ? '내신반으로 이관됨(면제)' : '면제 처리됨';
          return `<td class="cc"><span class="cc-mark exempt ${canEditExempt()?'editable':''}" title="${exTitle}. ${canEditExempt()?'클릭하면 해제':''}" ${clk}>–</span></td>`;
        }
        let why;
        if(stg==='HC1'||stg==='HC2') why = isExam ? '내신반은 HC 대상 아님' : '대상 아님(기존생)';
        else if(isExam){
          const es = examStageOf(rec);
          why = es ? `이 내신반은 ${es} 회차만 봅니다` : '이 내신반은 회차를 알 수 없어 상담률에서 제외됩니다';
        }
        else if(examCovers(rec.studentId, branchId, semId, stg)){
          const ex=(db.semesterRecords||[]).find(x=> x.studentId===rec.studentId && x.branchId===branchId
            && x.semesterId===semId && (x.kind||'regular')==='exam' && examStageOf(x)===stg);
          why = ex ? `${(ex.classLabel||ex.className||'내신반')} 에서 진행하는 회차` : '내신반에서 진행하는 회차';
        }
        else why = '대상 아님(입학 전 회차)';
        /* 대상이 아니어도 상담을 한 기록이 있으면 숨기지 않는다.
           숨기면 '분명히 상담했는데 표에 없다'가 된다. 흐린 ○ 로 보여주되 상담률엔 안 넣는다. */
        const hasLog = (db.counselingHistories||[]).some(c=> c.studentId===rec.studentId
          && c.branchId===branchId && c.semesterId===semId && c.type===stg);
        if(hasLog){
          return `<td class="cc"><span class="cc-mark na-done"
            title="상담 기록 있음 — 이 회차는 상담률에 안 들어갑니다&#10;${why}&#10;클릭: 내용 보기"
            onclick="openCounseling('${rec.studentId}','${stg}','${esc(stu.name)}')">○</span></td>`;
        }
        return `<td class="cc"><span class="cc-mark na" title="${why}">–</span></td>`;
      }
      const dat = `data-sid="${rec.studentId}" data-stg="${stg}" data-nm="${esc(stu.name)}"`;
      // 사람이 '상담 아님'으로 표시한 건 — 상담률에서 빠진다
      if(csRejected(rec.studentId, branchId, semId, stg)){
        return `<td class="cc"><span class="cc-mark reject" ${dat} data-cs="reject"
          title="상담으로 인정하지 않음 — 상담률에서 빠집니다&#10;클릭: 내용 보기 · 우클릭: 다시 인정"
          onclick="openCounseling('${rec.studentId}','${stg}','${esc(stu.name)}')">△</span></td>`;
      }
      const done = isDone(rec.studentId, branchId, semId, stg);
      if(done){
        return `<td class="cc"><span class="cc-mark done" ${dat} data-cs="done"
          title="클릭: 상담 내용 보기 · 우클릭: 메뉴"
          onclick="openCounseling('${rec.studentId}','${stg}','${esc(stu.name)}')">○</span></td>`;
      }
      const hasMistag = db.counselingHistories.some(c=>
        c.studentId===rec.studentId && c.branchId===branchId &&
        c.semesterId===semId && c.type===stg && c.mistag);
      if(hasMistag){
        return `<td class="cc"><span class="cc-mark mistag" ${dat} data-cs="mistag"
          title="대괄호 회차 오기재 의심 — 내용 확인&#10;클릭: 내용 보기 · 우클릭: 메뉴"
          onclick="openCounseling('${rec.studentId}','${stg}','${esc(stu.name)}')">⚠</span></td>`;
      }
      // 미완료(✕). 정규반 MC·HC면 분원관리자가 클릭해서 면제(–)로 바꿀 수 있음.
      // 퇴원생인데 회차가 아직 잡혀 있으면 왜 잡히는지 같이 알려준다.
      const wdWhy = (rec.status==='withdraw' && isMc)
        ? `&#10;퇴원생 — 퇴원한 달(${rec.withdrawDate||'날짜 없음'})까지의 회차는 상담 대상입니다`
        : '';
      if((isMc||isHc) && !isExam && canEditExempt()){
        const exHint = isMc ? '클릭하면 내신반으로 이관(면제)' : '클릭하면 면제 처리';
        return `<td class="cc"><span class="cc-mark undone editable" title="미완료 — ${exHint}${wdWhy}"
          onclick="onToggleExempt('${rec.studentId}','${stg}')">✕</span></td>`;
      }
      return `<td class="cc"><span class="cc-mark undone" title="미완료${wdWhy}">✕</span></td>`;
    }).join('');
    return `<tr>
      <td><div class="st-name">${esc(stu.name)}${originBadge}${moveBadge}</div></td>
      <td><div>${esc(stu.school)}</div><div class="st-meta">${esc(rec.grade||stu.grade)}학년</div></td>
      <td><span class="code-chip">${esc(stu.code)}</span></td>
      <td>${statusBadge}</td>
      <td style="color:var(--ink-2);font-size:12.5px">${esc(rec.note||'–')}</td>
      ${cells}
    </tr>`;
  }).join('');

  // 하단 진행률

  const footCells = STAGES.map(s=>{
    const st = rates.stages[s];
    return `<div class="tf-cell"><div class="tfl">${s}</div>
      <div class="tfv num" style="color:${rateColor(st.rate)}">${st.rate==null?'–':st.rate+'%'}</div></div>`;
  }).join('');
  const footTotal = `<div class="tf-cell total"><div class="tfl">반 총 상담률</div>
      <div class="tfv num">${rates.totalRate}%</div></div>`;

  const backTarget = 'branch/teacher/'+encodeURIComponent(teacher);
  let html = `
    ${backLink(teacher+' 담임', backTarget)}
    <div class="page-head">
      <h2>${esc(classLbl)} <span style="font-size:14px;font-weight:500;color:${isExamClass?'var(--warn)':'var(--ink-3)'}">${isExamClass?'내신반 상담표':'상담표'}</span></h2>
      <div class="sub">${esc(b.name)} · ${esc(teacher)} 담임 · 학생 ${recs.length}명${isExamClass && examBooks(className) ? ` · <span style="color:var(--ink-3);font-size:11.5px">교재 ${esc(examBooks(className))}</span>` : ''}</div>
      ${isExamClass ? examStagePicker(className, examStageOf(recs[0])) : ''}
    </div>
    <div class="table-wrap">
      <div class="table-scroll">
        <table class="grid">
          <thead><tr>
            <th>학생명</th><th>학교/학년</th><th>회원코드</th><th>상태</th><th>특이사항</th>
            <th class="cc">HC1</th><th class="cc">HC2</th><th class="cc">MC1</th><th class="cc">MC2</th><th class="cc">MC3</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="table-foot">${footCells}${footTotal}</div>
    </div>
    <div style="margin-top:14px;font-size:12px;color:var(--ink-3)">
      ○ 완료(클릭 시 상담 내용) · △ 상담 인정 안 함(상담률 제외) · ✕ 미완료 · ⚠ 회차 오기재 의심(대괄호 잘못 표기) · – 상담 대상 아님(기존생은 HC 제외)<br>
      부재중이거나 양식만 붙여넣은 상담은 <b>○ 를 우클릭</b>해서 △ 로 내릴 수 있습니다. 다음 업로드에서 그 내용이 바뀌면 자동으로 ○ 로 돌아옵니다.
    </div>`;
  el('content').innerHTML = html;
}
/* 면제 토글 권한 — 분원관리자만 */
function canEditExempt(){ return session && session.role==='branch'; }
/* 셀에서 면제 토글 클릭 */
function onToggleExempt(studentId, stage){
  if(!canEditExempt()){ toast('분원 관리자만 변경할 수 있습니다','err'); return; }
  const branchId = activeBranchId();
  toggleExemption(studentId, branchId, state.semId, stage);
  render();
}
/* ── 상담 셀 우클릭 메뉴 ─────────────────────────────────────────
   ○ 를 눌러 열어보고 '이건 상담이 아니다' 싶으면 그 자리에서 바로 △ 로 내린다. */
function ccMenuEl(){
  let e = document.getElementById('ccMenu');
  if(!e){ e = document.createElement('div'); e.id='ccMenu'; e.className='cc-menu'; document.body.appendChild(e); }
  return e;
}
function ccMenuClose(){ const e=document.getElementById('ccMenu'); if(e) e.classList.remove('on'); }
function ccMenuOpen(mark, x, y){
  const sid = mark.dataset.sid, stg = mark.dataset.stg, nm = mark.dataset.nm||'';
  const kind = mark.dataset.cs;
  const e = ccMenuEl();
  const rows = [
    `<button class="cc-mi" onclick="ccMenuClose();openCounseling('${sid}','${stg}','${nm}')">상담 내용 보기</button>`
  ];
  if(canCsJudge()){
    rows.push(kind==='reject'
      ? `<button class="cc-mi ok" onclick="ccMenuClose();onCsRestore('${sid}','${stg}')">다시 상담으로 인정</button>`
      : `<button class="cc-mi warn" onclick="ccMenuClose();onCsReject('${sid}','${stg}')">상담 인정 안 함</button>`);
  }
  e.innerHTML = `<div class="cc-mh">${nm} · ${stg}</div>` + rows.join('')
    + (canCsJudge() && kind!=='reject'
        ? '<div class="cc-mn">부재중이거나 양식만 붙여넣은 건 여기서 빼주세요.<br>상담률에 안 잡힙니다.</div>'
        : '');
  e.classList.add('on');
  const r = e.getBoundingClientRect();
  e.style.left = Math.max(8, Math.min(x, innerWidth  - r.width  - 8)) + 'px';
  e.style.top  = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
}
document.addEventListener('contextmenu', ev=>{
  const mark = ev.target.closest && ev.target.closest('.cc-mark[data-cs]');
  if(!mark) return;
  ev.preventDefault();
  ccMenuOpen(mark, ev.clientX, ev.clientY);
});
document.addEventListener('mousedown', ev=>{
  if(!(ev.target.closest && ev.target.closest('#ccMenu'))) ccMenuClose();
});
document.addEventListener('keydown', ev=>{ if(ev.key==='Escape') ccMenuClose(); });
addEventListener('scroll', ccMenuClose, true);
addEventListener('resize', ccMenuClose);
/* 학생 시험 통과/미통과 상세 팝업 (상담표에서 학생명 클릭) */
function openStudentExams(code, name){
  const branchId = activeBranchId();
  const detail = passStudentDetail(code, branchId);
  openModal(`
    <div class="modal-head">
      <div><h3>${esc(name)} · STaRT 시험 결과</h3>
        <div class="mh-sub">시험구분별 통과 현황</div></div>
      <button class="modal-x" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body" style="max-height:60vh;overflow-y:auto">
      ${detail}
    </div>`);
}
/* ============================================================================
   14. 상담 내용 팝업
   ============================================================================ */
function openCounseling(studentId, stage, name){
  const branchId = activeBranchId();
  const list = historiesOf(studentId, branchId, state.semId, stage);
  const records = list.map(c=>`
    <div class="cs-record">
      <div class="cs-meta">
        <span class="cs-tag">${esc(c.type)}</span>
        <span class="cs-date num">${esc(c.date)}</span>
        <span class="cs-by">상담자 ${esc(c.counselor||'–')}</span>
      </div>
      <div class="cs-body">${esc(c.content)}</div>
    </div>`).join('') || `<div class="empty"><div class="et">상담 기록이 없습니다</div></div>`;
  openModal(`
    <div class="modal-head">
      <div><h3>${esc(name)} · ${esc(stage)} 상담 내용</h3>
        <div class="mh-sub">${list.length}건의 상담 기록</div></div>
      <button class="modal-x" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body">${records}</div>
  `);
}
/* ============================================================================
   14-2. 신규·퇴원 명단 (관리자=요약+분원카드, 클릭→분원상세 / 분원=바로 상세)
   ============================================================================ */
/* 한 분원의 신규·퇴원 인원 집계 */
function rosterCount(branchId, semId){
  let newCnt=0, transferInCnt=0, wdCnt=0, transferOutCnt=0;
  recordsOf(branchId, semId).forEach(r=>{
    if((r.origin==='new' || r.origin==='return') && !r.transferIn) newCnt++;
    if(r.transferIn) transferInCnt++;
    if(!r.transfer && (r.status==='withdraw' || (r.status==='active' && r.withdrawDate))) wdCnt++;
    if(r.status==='withdraw' && r.transfer) transferOutCnt++;
  });
  return { newCnt, transferInCnt, wdCnt, transferOutCnt };
}
/* 한 분원의 신규 또는 퇴원 학생 행 목록 */
function rosterRows(branchId, semId, tab){
  const rows = [];
  recordsOf(branchId, semId).forEach(r=>{
    const s = getStudent(r.studentId);
    if(!s) return;
    // 4분류: new(순수신규)/transferIn(전입)/withdraw(순수퇴원)/transferOut(전출)
   if(tab==='new' && !((r.origin==='new' || r.origin==='return') && !r.transferIn)) return;
    if(tab==='transferIn' && !r.transferIn) return;
    if(tab==='withdraw' && !(!r.transfer && (r.status==='withdraw' || (r.status==='active' && r.withdrawDate)))) return;
    if(tab==='transferOut' && !(r.status==='withdraw' && r.transfer)) return;
    const isIn = (tab==='new' || tab==='transferIn');
    const mvType = isIn ? 'new' : 'withdraw';
    const mv = db.studentMovements.find(m=>m.studentId===r.studentId && m.branchId===branchId && m.semesterId===semId && m.type===mvType);
    const date = isIn ? (r.enrollDate || (mv&&mv.date) || '-')
                      : (r.withdrawDate || (mv&&mv.date) || '-');
rows.push({
      name:s.name, code:s.code, school:s.school||'', grade:r.grade||s.grade||'',
      classLabel:r.classLabel||r.className||'-', className:r.className||'', teacher:r.teacher||'-',
date, memo:(mv&&mv.memo)||'',
      recId:r.id, withdrawReason:r.withdrawReason||'', withdrawMemo:r.withdrawMemo||'', transferTo:r.transferTo||'',
    });
  });
  rows.sort((a,b)=> (b.date||'').localeCompare(a.date||''));
  return rows;
}

function renderRoster(){
  const isAdmin = session.role==='admin';
  const semId = state.semId;
  // 분원 계정은 곧장 자기 분원 상세로
  if(!isAdmin){ renderRosterDetail(session.branchId); return; }

  crumbs([{label:'신규·퇴원 명단'}]);

// 전체 요약 + 분원별 카드
  let totNew=0, totIn=0, totWd=0, totOut=0;
  const cards = db.branches.map(b=>{
    const c = rosterCount(b.id, semId);
    totNew+=c.newCnt; totIn+=c.transferInCnt; totWd+=c.wdCnt; totOut+=c.transferOutCnt;
    return { b, ...c };
  });

  let html = `
    <div class="page-head">
      <h2>신규·전입·퇴원·전출 명단</h2>
      <div class="sub">전 분원 · ${esc(db.semesters.find(s=>s.id===semId).name)}</div>
    </div>
    <div class="kpi-row c4">
      ${kpiCard('전체 신규생', totNew, {unit:'명', accent:true})}
      ${kpiCard('전체 전입', totIn, {unit:'명'})}
      ${kpiCard('전체 퇴원생', totWd, {unit:'명'})}
      ${kpiCard('전체 전출', totOut, {unit:'명'})}
    </div>
    <div class="sect-head"><h3>분원별 현황</h3><span class="cnt">카드를 클릭하면 명단 상세로 이동</span></div>
    <div class="card-grid g3">
    ${cards.map(({b,newCnt,transferInCnt,wdCnt,transferOutCnt})=>{
      const total = newCnt+transferInCnt+wdCnt+transferOutCnt;
      return `<div class="card clickable" onclick="go('roster/branch/${b.id}')">
        <div class="card-top">
          <div><div class="card-name">${esc(b.name)}</div>
            <div class="card-sub">${total>0?'클릭해서 명단 보기':'변동 없음'}</div></div>
        </div>
        <div class="roster-mini" style="grid-template-columns:repeat(4,1fr)">
          <div class="rm-box new"><div class="rm-num">${newCnt}</div><div class="rm-label">신규</div></div>
          <div class="rm-box" style="background:var(--pos-soft)"><div class="rm-num" style="color:var(--pos)">${transferInCnt}</div><div class="rm-label">전입</div></div>
          <div class="rm-box wd"><div class="rm-num">${wdCnt}</div><div class="rm-label">퇴원</div></div>
          <div class="rm-box" style="background:var(--warn-soft)"><div class="rm-num" style="color:var(--warn)">${transferOutCnt}</div><div class="rm-label">전출</div></div>
        </div>
        <div class="card-foot"><span></span>${goArrow}</div>
      </div>`;
    }).join('')}
    </div>`;
  el('content').innerHTML = html;
}

/* 분원별 신규·퇴원 명단 상세 (신규/퇴원 탭 + 표) */
function renderRosterDetail(branchId){
  const isAdmin = session.role==='admin';
  const b = getBranch(branchId);
  if(!b){ go('roster'); return; }
  const semId = state.semId;
  const tab = state.rosterTab || 'new';

  if(isAdmin){
    crumbs([{label:'신규·퇴원 명단', go:'roster'},{label:b.name}]);
  } else {
    crumbs([{label:'신규·퇴원 명단'}]);
  }

 const c = rosterCount(branchId, semId);
const isInTab = (tab==='new' || tab==='transferIn' || tab==='transferOut');
  let rows = rosterRows(branchId, semId, tab);

  // 담임 목록 (필터 드롭다운용)
  const teacherSet = [...new Set(rows.map(r=>r.teacher).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));

  // 필터 적용 — 담임은 리렌더로, 검색은 DOM에서(아래 표에 data속성)
  const fTeacher = state.rosterTeacher||'';
  const fQuery = (state.rosterQuery||'').trim().toLowerCase();
  if(fTeacher) rows = rows.filter(r=>r.teacher===fTeacher);
  /* 머리글을 눌러 정렬 — 안 누르면 예전처럼 '최근 순' */
  const rs = state.rosterSort;
  if(rs && rs.key) rows = rosterSortRows(rows, rs.key, rs.dir, tab);
  const TH = (key,label,style)=>{
    const on = rs && rs.key===key;
    return `<th class="rs-th${on?' on':''}" ${style?`style="${style}"`:''} onclick="setRosterSort('${key}')" title="누르면 정렬">${label}<span class="rs-ar">${on?(rs.dir==='desc'?'▼':'▲'):'↕'}</span></th>`;
  };

  let html = `
    ${isAdmin?backLink('신규·퇴원 명단','roster'):''}
    <div class="page-head">
      <h2>${esc(b.name)} 신규·퇴원 명단</h2>
      <div class="sub">${esc(db.semesters.find(s=>s.id===semId).name)}</div>
    </div>
  <div class="sort-bar" style="margin-bottom:12px">
      <button class="sb-btn ${tab==='new'?'on':''}" onclick="setRosterTab('new')">신규생 ${c.newCnt}</button>
      <button class="sb-btn ${tab==='transferIn'?'on':''}" onclick="setRosterTab('transferIn')">전입 ${c.transferInCnt}</button>
      <button class="sb-btn ${tab==='withdraw'?'on':''}" onclick="setRosterTab('withdraw')">퇴원생 ${c.wdCnt}</button>
      <button class="sb-btn ${tab==='transferOut'?'on':''}" onclick="setRosterTab('transferOut')">전출 ${c.transferOutCnt}</button>
    </div>
<div style="margin:0 0 12px;display:flex;gap:8px;align-items:center">
      <span style="font-size:12.5px;font-weight:600;background:#E6F1FB;color:#0C447C;border-radius:6px;padding:3px 10px">CHESS ${countChessAce(rows).chess}</span>
      <span style="font-size:12.5px;font-weight:600;background:#E1F5EE;color:#085041;border-radius:6px;padding:3px 10px">ACE ${countChessAce(rows).ace}</span>
      <span style="font-size:12.5px;color:var(--ink-3)">· 합 ${rows.length}</span>
      <button class="btn sm" style="margin-left:auto;flex:none;white-space:nowrap;border-color:var(--brand);color:var(--brand)" onclick="downloadRosterXlsx('${branchId}')">⬇ 엑셀 다운로드</button>
    </div>
    <div class="roster-filter">
      <select onchange="setRosterTeacher(this.value)">
        <option value="">담임 전체</option>
        ${teacherSet.map(t=>`<option value="${esc(t)}" ${fTeacher===t?'selected':''}>${esc(t)}</option>`).join('')}
      </select>
      <input placeholder="이름·회원코드 검색" value="${esc(state.rosterQuery||'')}" oninput="setRosterQuery(this.value)">
      ${(fTeacher||fQuery)?`<button class="rf-clear" onclick="clearRosterFilter()">필터 해제</button>`:''}
    </div>`;

  if(rows.length===0){
    const emptyMsg = {new:'신규생이 없습니다', transferIn:'전입생이 없습니다', withdraw:'퇴원생이 없습니다', transferOut:'전출생이 없습니다'}[tab] || '없습니다';
    html += emptyState(emptyMsg, '');
  } else {
    html += `<div class="table-wrap"><div class="table-scroll">
      <table class="rank-table" id="rosterTable">
        <thead><tr>
          ${TH('name','학생명')}${TH('code','회원코드')}${TH('cls','반')}${TH('teacher','담임')}
          ${TH('school','학교/학년')}${TH('date',(tab==='new'||tab==='transferIn')?'입학일':'퇴원일')}
          ${isInTab?`${TH('memo','메모')}${tab==='new'?'<th style="width:120px">입학 관리</th>':''}${tab==='transferIn'?'<th style="width:180px">전입 관리</th>':''}${tab==='transferOut'?'<th style="width:180px">전출 관리</th>':''}`:`${TH('reason','사유','width:130px')}${TH('memo','메모','min-width:200px')}`}
        </tr></thead>
        <tbody>
        ${rows.map(r=>{
          const memoShown = (r.memo && r.memo!=='수동 등록' && r.memo!=='퇴원 처리') ? r.memo : '';
          const _canW = !(session&&session.canEdit===false);
          // 전입 '출발분원' / 전출 '도착분원' 목록 — 자기 분원은 뺀다.
          // 자기 분원이 들어가면 '운정1→운정1' 같은 기록이 만들어지고,
          // 어드민 전출입 매칭은 (학생·출발·도착)이 양쪽 같아야 짝지어져서 영영 미매칭으로 남는다.
          // (퇴원·전출 모달은 이미 같은 방식으로 자기 분원을 제외하고 있음)
          const _brOpts = (sel)=>(db.branches||[]).filter(b=>b.id!==branchId).map(b=>`<option value="${b.id}" ${b.id===sel?'selected':''}>${esc(b.name)}</option>`).join('');
          let _act='';
          // 신규생 입학 취소 — 다음학기 대기명단이 비면 거기서 취소할 수 없어 여기에도 둔다
          if(tab==='new') _act = _canW
            ? `<td><button class="btn sm" style="border-color:var(--neg);color:var(--neg);flex:none;white-space:nowrap;padding:0 10px" onclick="cancelEnroll('${r.recId}')">입학 취소</button></td>`
            : `<td></td>`;
          else if(tab==='transferIn') _act = _canW
            ? `<td><div style="display:flex;gap:6px;align-items:center"><button class="btn sm" style="border-color:var(--brand);color:var(--brand);flex:none;white-space:nowrap;padding:0 8px" onclick="convertTransferInToNew('${r.recId}')">일반 신규로</button> <select class="wd-inline-sel" style="width:auto;flex:1;min-width:78px" onchange="setTransferBranch('${r.recId}',this.value)"><option value="">출발분원…</option>${_brOpts(r.transferTo)}</select></div></td>`
            : `<td style="color:var(--ink-3);font-size:12px">${r.transferTo?esc((getBranch(r.transferTo)||{}).name||''):''}</td>`;
          else if(tab==='transferOut') _act = _canW
            ? `<td><div style="display:flex;gap:6px;align-items:center"><button class="btn sm" style="border-color:var(--warn);color:var(--warn);flex:none;white-space:nowrap;padding:0 8px" onclick="cancelTransferOut('${r.recId}')">전출 취소</button> <select class="wd-inline-sel" style="width:auto;flex:1;min-width:78px" onchange="setTransferBranch('${r.recId}',this.value)"><option value="">도착분원…</option>${_brOpts(r.transferTo)}</select></div></td>`
            : `<td style="color:var(--ink-3);font-size:12px">${r.transferTo?esc((getBranch(r.transferTo)||{}).name||''):''}</td>`;
          const tail = isInTab
            ? `<td style="color:var(--ink-3);font-size:12px">${esc(memoShown)}</td>${_act}`
            : `<td>
                 <select class="wd-inline-sel" onchange="setWdReason('${r.recId}', this.value)">
                   <option value="">미분류</option>
                   ${wdReasonOptions(r.withdrawReason)}
                 </select>
               </td>
               <td>
                 <input class="wd-inline-memo" value="${esc(r.withdrawMemo)}" placeholder="메모"
                   onblur="setWdMemo('${r.recId}', this.value)"
                   onkeydown="if(event.key==='Enter')this.blur()">
               </td>`;
          return `<tr data-name="${esc(r.name)}" data-code="${esc(r.code)}">
          <td class="nm">${esc(r.name)}</td>
          <td><span class="code-chip">${esc(r.code)}</span></td>
         <td>${esc(r.classLabel)}</td>
          <td>${esc(r.teacher)}</td>
          <td style="color:var(--ink-3);font-size:12px">${esc(r.school)} ${esc(r.grade)}${r.grade?'학년':''}</td>
          ${(session&&session.canEdit===false)
            ? `<td class="num">${esc(r.date)}</td>`
            : `<td><input type="date" class="wd-inline-date" value="${/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')?r.date:''}" onchange="${(tab==='new'||tab==='transferIn')?'setEnrollDate':'setWdDate'}('${r.recId}',this.value)" style="font-size:12px;padding:2px 5px;border:1px solid var(--line);border-radius:6px"></td>`}
          ${tail}
        </tr>`;}).join('')}
        </tbody>
      </table>
    </div></div>
<div style="margin-top:10px;font-size:12px;color:var(--ink-3)">총 ${rows.length}명${fTeacher?` · ${esc(fTeacher)} 담임`:''} · ${rs&&rs.key?'머리글 정렬 중 (한 번 더 누르면 반대로, 세 번째는 최근 순)':'최근 순'}</div>`;
  }
  el('content').innerHTML = html;
  if(state.rosterQuery) setRosterQuery(state.rosterQuery);
}
/* 명단 표에서 퇴원 사유/메모 인라인 수정 — 리렌더 없이 즉시 저장 */
function setWdReason(recId, code){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  rec.withdrawReason = code || null;
  saveDB().then(ok=>{ if(!ok) toast('저장 실패','err'); });
}
function setWdMemo(recId, val){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const v = (val||'').trim();
  if((rec.withdrawMemo||'') === v) return;   // 변경 없으면 저장 스킵
  rec.withdrawMemo = v;
  saveDB().then(ok=>{ if(!ok) toast('저장 실패','err'); });
}
/* 명단에서 퇴원일 인라인 수정 (수정권한 계정) */
function setWdDate(recId, val){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const m = String(val||'').match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if(!m){ toast('날짜 형식을 확인하세요','err'); return; }
  const d = `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  if((rec.withdrawDate||'') === d) return;
  rec.withdrawDate = d;
  const mv = db.studentMovements.find(x=>x.studentId===rec.studentId && x.branchId===rec.branchId && x.semesterId===rec.semesterId && x.type==='withdraw');
  if(mv) mv.date = d;   // 이동이력 날짜도 맞춤
  saveDB().then(ok=>{ toast(ok?'퇴원일 저장됨 ✓':'저장 실패', ok?'ok':'err'); });
}
/* 명단에서 입학일(신규·전입) 인라인 수정 (수정권한 계정) */
function setEnrollDate(recId, val){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const m = String(val||'').match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if(!m){ toast('날짜 형식을 확인하세요','err'); return; }
  const d = `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  if((rec.enrollDate||'') === d) return;
  rec.enrollDate = d;
  const mv = db.studentMovements.find(x=>x.studentId===rec.studentId && x.branchId===rec.branchId && x.semesterId===rec.semesterId && (x.type==='new'||x.type==='return'));
  if(mv) mv.date = d;   // 신규/복귀 이동이력 날짜도 맞춤
  saveDB().then(ok=>{ toast(ok?'입학일 저장됨 ✓':'저장 실패', ok?'ok':'err'); });
}
function setRosterTab(tab){ state.rosterTab=tab; state.rosterTeacher=''; state.rosterQuery=''; render(); }
/* 머리글 정렬: 누를 때마다 오름차순 → 내림차순 → 정렬 끄기(최근 순) */
function setRosterSort(key){
  const cur=state.rosterSort;
  if(!cur || cur.key!==key) state.rosterSort={key:key, dir:'asc'};
  else if(cur.dir==='asc') state.rosterSort={key:key, dir:'desc'};
  else state.rosterSort=null;
  render();
}
/* 빈 칸은 정렬 방향과 상관없이 맨 아래로. 숫자가 섞인 이름(FA1, FA2, FA10)은 숫자 크기대로. */
function rosterSortRows(rows, key, dir, tab){
  const val=r=>{
    switch(key){
      case 'name': return r.name||'';
      case 'code': return r.code||'';
      case 'cls': return r.classLabel||'';
      case 'teacher': return r.teacher||'';
      case 'school': return ((r.school||'')+' '+(r.grade||'')).trim();
      case 'date': return r.date||'';
      case 'reason': return r.withdrawReason ? wdReasonLabel(r.withdrawReason) : '';
      case 'memo': return (tab==='withdraw' ? r.withdrawMemo : r.memo) || '';
    }
    return '';
  };
  const sign = dir==='desc' ? -1 : 1;
  return rows.map((r,i)=>({r:r,i:i,v:String(val(r))})).sort((a,b)=>{
    if(!a.v && !b.v) return a.i-b.i;
    if(!a.v) return 1;
    if(!b.v) return -1;
    const c=a.v.localeCompare(b.v,'ko',{numeric:true});
    return c ? c*sign : a.i-b.i;
  }).map(x=>x.r);
}
function setRosterTeacher(v){ state.rosterTeacher=v; render(); }
function clearRosterFilter(){ state.rosterTeacher=''; state.rosterQuery=''; render(); }
/* 검색은 전체 리렌더 없이 표 행만 즉시 필터(입력 포커스 유지) */
function setRosterQuery(v){
  state.rosterQuery=v;
  const q=(v||'').trim().toLowerCase();
  document.querySelectorAll('#rosterTable tbody tr').forEach(tr=>{
    const name=(tr.dataset.name||'').toLowerCase();
    const code=(tr.dataset.code||'').toLowerCase();
    tr.style.display = (!q || name.includes(q) || code.includes(q)) ? '' : 'none';
  });
}

/* ── 엑셀 다운로드 공용 ────────────────────────────────────────────── */
function saveXlsx(ws, filename, sheetName){
  if(typeof XLSX==='undefined'){ toast('엑셀 모듈 로드 실패 — 인터넷 연결을 확인하세요','err'); return; }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (sheetName||'Sheet1').slice(0,31));
  XLSX.writeFile(wb, filename);
  toast('엑셀을 다운로드했습니다','ok');
}
/* 신규·퇴원 명단 → 엑셀 (현재 탭·담임·검색 필터 그대로 반영) */
function downloadRosterXlsx(branchId){
  const semId = state.semId;
  const tab = state.rosterTab || 'new';
  let rows = rosterRows(branchId, semId, tab);
  const fTeacher = state.rosterTeacher||'';
  if(fTeacher) rows = rows.filter(r=>r.teacher===fTeacher);
  const fQuery = (state.rosterQuery||'').trim().toLowerCase();
  if(fQuery) rows = rows.filter(r=> (r.name||'').toLowerCase().includes(fQuery) || (r.code||'').toLowerCase().includes(fQuery));
  if(!rows.length){ toast('내보낼 명단이 없습니다','err'); return; }
  const isIn = (tab==='new' || tab==='transferIn');
  const dateLabel = isIn ? '입학일' : '퇴원일';
  const tabLabel = {new:'신규생', transferIn:'전입', withdraw:'퇴원생', transferOut:'전출'}[tab] || '명단';
  const header = ['학생명','회원코드','반','담임','학교','학년',dateLabel];
  if(tab==='new')            header.push('메모');
  else if(tab==='transferIn')header.push('출발분원','메모');
  else if(tab==='withdraw')  header.push('사유','메모');
  else if(tab==='transferOut')header.push('도착분원','메모');
  const aoa = [header];
  rows.forEach(r=>{
    const base = [r.name, r.code, r.classLabel, r.teacher, r.school, r.grade, r.date];
    if(tab==='new')            base.push(r.memo||'');
    else if(tab==='transferIn')base.push((getBranch(r.transferTo)||{}).name||'', r.memo||'');
    else if(tab==='withdraw'){ base.push(wdReasonLabel(r.withdrawReason), r.withdrawMemo||''); }
    else if(tab==='transferOut')base.push((getBranch(r.transferTo)||{}).name||'', r.withdrawMemo||'');
    aoa.push(base);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = header.map((h,i)=> i===2?{wch:24}:(i===0?{wch:14}:(i===1?{wch:14}:{wch:12})));
  const b = getBranch(branchId)||{};
  const semNm = (db.semesters.find(s=>s.id===semId)||{}).name || '';
  saveXlsx(ws, `${b.name||'분원'}_${tabLabel}명단_${semNm}.xlsx`, tabLabel);
}
/* ── 인원마감표 읽기·검산·엑셀 ───────────────────────────────────────────────
   화면 표(DOM)를 칸 단위로 읽어(rowspan·colspan 반영) 두 곳에서 같이 쓴다.
     ① 화면 맨 위 '검산' 줄 — 줄(선생님·레벨·학년)을 세로로 더한 값이 맨 밑 합계와 같은지
     ② 엑셀 — closing-xlsx.js 가 이 읽은 자료로 색·가운데 정렬·% 모양을 입혀 만든다
   예전엔 엑셀이 화면 표를 SheetJS 로 그대로 옮겨서 색도 없고 '2.6%' 가 0.026 으로 나왔다(2026-12-02 운영자 지적). */
function closingGrid(tbl){
  const occ = [], rows = []; let ncols = 0;
  [...tbl.querySelectorAll('tr')].forEach((tr, r)=>{
    occ[r] = occ[r] || []; let c = 0; const cells = [];
    [...tr.children].forEach(td=>{
      while(occ[r][c]) c++;
      const rs = td.rowSpan || 1, cs = td.colSpan || 1;
      for(let i = 0; i < rs; i++){ occ[r+i] = occ[r+i] || []; for(let j = 0; j < cs; j++) occ[r+i][c+j] = true; }
      cells.push({ c, rs, cs, text:(td.textContent||'').replace(/\s+/g,' ').trim(), el:td });
      c += cs;
    });
    ncols = Math.max(ncols, c); rows.push({ tr, cells });
  });
  return { rows, ncols };
}
function closingRead(tbl){
  const g = closingGrid(tbl);
  const rows = g.rows.map(row=>{
    const tr = row.tr; let kind = 'plain', label = '';
    if(tr.parentElement && tr.parentElement.tagName === 'THEAD') kind = 'head';
    else if(tr.classList.contains('closing-total')) kind = tr.classList.contains('clos-ca') ? 'footCA' : 'footMain';
    else if(tr.classList.contains('clos-main')) kind = 'main';
    else if(tr.classList.contains('clos-ca')) kind = 'ca';
    if(kind === 'ca' || kind === 'footCA'){ const t = tr.querySelector('.clos-catag'); label = t ? t.textContent.trim() : ''; }
    row.cells.forEach(cl=>{
      const st = cl.el.getAttribute('style') || '';
      cl.moved = cl.el.classList.contains('cell-split') || /ffe4a3/i.test(st);   // 화면의 노란 칸
      cl.title = cl.el.getAttribute('title') || '';
    });
    return { kind, label, cells:row.cells };
  });
  const colTop = [], colSub = [];
  rows.filter(r=>r.kind==='head').forEach((hr, hi)=> hr.cells.forEach(cl=>{
    for(let k = 0; k < cl.cs; k++){ const c = cl.c + k; if(hi === 0 || cl.rs > 1) colTop[c] = cl.text; if(hi >= 1 || cl.rs > 1) colSub[c] = cl.text; }
  }));
  const ncols = g.ncols;
  const labelCols = Math.max(2, colSub.indexOf('월초'));
  /* 검산 — 줄들을 세로로 더한 값 vs 맨 밑 합계. 퇴원율(%)은 더할 수 없어서 뺀다. */
  const NUM = new Set(['월초','신규','전입','퇴원','전출','총신규','총전입','총퇴원','총전출','현재']);
  const valAt = (row, c)=>{ const cl = row.cells.find(x=> x.c <= c && c < x.c + x.cs); const n = parseFloat(String(cl ? cl.text : '').replace(/[^0-9.\-]/g,'')); return isNaN(n) ? 0 : n; };
  const items = [];
  const footMain = rows.findIndex(r=>r.kind==='footMain');
  const applicable = colSub.includes('월초') && footMain >= 0 && rows.some(r=>r.kind==='main');
  const compare = (part, bodyIdx, footIdx)=>{
    if(footIdx < 0 || !bodyIdx.length) return;
    for(let c = labelCols; c < ncols; c++){
      if(!NUM.has(colSub[c])) continue;
      const sum = bodyIdx.reduce((a,i)=> a + valAt(rows[i], c), 0), total = valAt(rows[footIdx], c);
      if(sum !== total) items.push({ part, month:colTop[c]||'', item:colSub[c], sum, total, r:footIdx, c, el:(rows[footIdx].cells.find(x=>x.c===c)||{}).el });
    }
  };
  if(applicable){
    const idxOf = (kind, label)=> rows.map((r,i)=> (r.kind===kind && (label==null || r.label===label)) ? i : -1).filter(i=>i>=0);
    compare('합계', idxOf('main'), footMain);
    ['CHESS','ACE'].forEach(lb=> compare(lb, idxOf('ca', lb), idxOf('footCA', lb)[0] ?? -1));
  }
  return { rows, ncols, colTop, colSub, labelCols, hasCA: rows.some(r=>r.kind==='ca'), check:{ applicable, items } };
}
/* 화면 맨 위 검산 줄 — 어긋나면 어느 칸이 얼마나 다른지 보여주고 맨 밑 합계 칸을 붉게 칠한다 */
function closingCheckBanner(){
  const tbl = document.querySelector('#content table.closing-table'); if(!tbl) return;
  const old = document.getElementById('closingCheckBox'); if(old) old.remove();
  let d; try{ d = closingRead(tbl); }catch(e){ console.warn('인원마감표 검산 실패', e); return; }
  if(!d.check.applicable) return;
  const it = d.check.items, box = document.createElement('div'); box.id = 'closingCheckBox';
  if(!it.length){
    box.style.cssText = 'margin:0 0 12px;padding:9px 14px;border-radius:10px;background:#eaf6ef;color:#1e7b4f;font-size:12.5px;font-weight:700';
    box.textContent = '✔ 검산: 줄을 세로로 더한 값이 맨 밑 합계와 모두 일치합니다';
  } else {
    box.style.cssText = 'margin:0 0 12px;padding:11px 14px;border-radius:10px;background:#fff1f0;border:1px solid #f3b8b3;color:#b42318;font-size:12.5px;line-height:1.7';
    box.innerHTML = '<b>⚠ 검산: 줄을 세로로 더한 값이 맨 밑 합계와 다른 칸이 ' + it.length + '개 있습니다</b> (맨 밑 합계 칸을 붉게 칠했습니다)<br>'
      + it.slice(0, 12).map(x=> esc(x.part) + ' · ' + esc(x.month) + ' ' + esc(x.item) + ' : 줄 합 <b>' + x.sum + '</b> ↔ 맨 밑 <b>' + x.total + '</b> (차이 ' + (x.total - x.sum) + ')').join('<br>')
      + (it.length > 12 ? '<br>… 외 ' + (it.length - 12) + '개' : '');
    it.forEach(x=>{ if(x.el){ x.el.style.background = '#ffd6d6'; x.el.style.color = '#b42318'; x.el.style.fontWeight = '800'; } });
  }
  const wrap = tbl.closest('.closing-wrap') || tbl; wrap.parentNode.insertBefore(box, wrap);
}
/* 인원마감표 → 엑셀 (색·가운데 정렬·% 모양 + 줄 합계 검산) — 만드는 쪽은 closing-xlsx.js */
async function downloadClosingXlsx(branchId){
  const tbl = document.querySelector('#content table.closing-table, #content table.rank-table');
  if(!tbl){ toast('표를 찾지 못했습니다','err'); return; }
  if(typeof ExcelJS === 'undefined' || typeof closingBuildWorkbook !== 'function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  try{
    const d = closingRead(tbl);
    const b = getBranch(branchId)||{};
    const semNm = (db.semesters.find(s=>s.id===state.semId)||{}).name || '';
    const tabLabel = {teacher:'강사별', level:'레벨별', grade:'학년별', daily:'일별'}[state.closingTab||'teacher'] || '';
    d.title = `${b.name||'분원'} 인원마감표 · ${tabLabel} · ${semNm}`;
    d.notes = d.check.applicable ? [
      '월초+신규 = 그 달 시작 인원 + 그 달 신규 · 한 달 퇴원율 = 그 달 퇴원 ÷ (월초 + 그 달 신규 + 그 달 전입)',
      '학기퇴원율 = 학기 총퇴원 ÷ (학기초 + 총신규 + 총전입) — 이번 학기에 전체의 몇 %가 빠졌는지 · 월평균퇴원율 = 월별 퇴원율의 평균 — 한 달에 평균 몇 % 빠지는지',
      '전출은 퇴원에서 빼고 분모에는 넣습니다 · 노란 칸 = 그 달에 담임이 바뀌었거나 반이동으로 월초가 달라진 칸(칸에 마우스를 올린 설명은 엑셀 메모로 들어 있습니다)'
    ] : [];
    const wb = closingBuildWorkbook(ExcelJS, d);
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `${b.name||'분원'}_인원마감표_${tabLabel}_${semNm}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
    toast(d.check.applicable && d.check.items.length ? ('엑셀을 받았습니다 — 검산에서 어긋난 칸 '+d.check.items.length+'개가 있어요(검산 시트 확인)') : '엑셀을 다운로드했습니다', d.check.applicable && d.check.items.length ? 'err' : 'ok');
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}

/* ============================================================================
   기간별 인원마감표 (본사 제출용 — 2026-12-14 운영자 요청)
   본사가 '작년 12월부터 지금까지 1년치' 마감표를 엑셀로 달라고 해서 만들었다.
     · 기간은 한 학기 단위로만 고른다(시작 학기 ~ 끝 학기). 학기마다 시트 한 장.
     · 분원마다 CHESS · ACE · 합계 세 줄 — 학기초(시작) 인원과 학기말(마감) 인원.
     · 전 학기 마감 인원 ↔ 이번 학기 시작 인원이 다르면 두 칸(전 학기 시트의 마감 · 이번 시트의 시작)을
       붉게 칠하고 사유를 적는다. 사유는 학생 명단을 실제로 비교해서 만든다 —
       CHESS→ACE 이관, 타 분원 이동, 다음 학기 명단에 없음 등. 설명하지 못한 차이는 '집계 기준 차이'로 남긴다(추측해서 메우지 않음).
   숫자는 분원 인원마감표 맨 밑 합계(CHESS·ACE·합계)와 같은 함수(monthlyClosing)로 센다.
   ============================================================================ */
function closingSemKey(id){
  const m = String(id||'').match(/_(\d{4})_(spring|summer|fall|winter)$/);
  return m ? (+m[1]) * 10 + ({spring:1, summer:2, fall:3, winter:4})[m[2]] : 0;   // 겨울(12~2월)은 그 해 가을 다음, 다음 해 봄 앞
}
function closingSemSorted(){ return (db.semesters||[]).slice().sort((a,b)=> closingSemKey(a.id) - closingSemKey(b.id)); }
function closingSemSpan(semId){   // 학기 첫 달 1일 ~ 마지막 달 말일
  const m = String(semId||'').match(/_(\d{4})_/), fm = semFirstMonthOf(semId); if(!m || !fm) return null;
  const y = +m[1]; return { from:new Date(y, fm-1, 1), to:new Date(y, fm+2, 0, 23, 59, 59) };
}
/* 한 학기 명단을 학생 id 로 찾기 쉽게 — 그 학기 시작에 있었나 · 끝에 있었나 · CHESS/ACE */
function closingYearIndex(semId){
  const months = semesterMonths(semId), m0 = months[0], idx = new Map();
  db.semesterRecords.forEach(r=>{
    if(r.semesterId !== semId || (r.kind||'regular') === 'exam') return;
    const em = enrollMonth(r), wm = withdrawMonth(r);
    const atStart = presentAtMonthStart(r, m0);
    const counted = atStart || (em != null && months.includes(em));
    /* 같은 학기 안에서 나갔다가 돌아온 학생(퇴원일이 입학일보다 앞)은 학기 끝에 다니고 있다.
       예전엔 퇴원월이 학기 안이라는 이유만으로 '끝에 없음'으로 봐서, 인원마감표 숫자(퇴원 −1, 복귀 신규 +1 로 계속 재원)와
       한 명씩 어긋나 '집계 기준 차이 (명단 확인 필요)' 가 떴다(서수원 25가을 정하윤 등 전 분원 7건). */
    const ord = monthOrdFn(semId), returned = em != null && wm != null && ord(wm) < ord(em);
    const atEnd = counted && (returned || !(wm != null && months.includes(wm)));
    if(!idx.has(r.studentId)) idx.set(r.studentId, []);
    /* 학기가 끝난 뒤(다음 달)에 나간 학생 — 이 학기 퇴원으로는 안 세어져 마감에 재원으로 남는다.
       그래서 다음 학기 명단에 없으면 '명단에 없음'이 아니라 이 이유로 보여준다(운정1 25가을 12월 퇴원·전출 20명). */
    const leftAfter = wm != null && ord(wm) >= months.length && !months.includes(wm);
    idx.get(r.studentId).push({ branchId:r.branchId, online: /온라인/.test(r.className||''), unassigned: /미배정/.test(r.className||''), div: isChess(r.className) ? 'CHESS' : 'ACE', atStart, atEnd, leftAfter, moved: !!r.transfer });
  });
  return idx;
}
/* 분원 한 곳·한 학기의 숫자 — 인원마감표 맨 밑 합계 줄과 같은 함수로 센다 */
function closingYearStats(branchId, semId){
  const months = semesterMonths(semId), recs = recordsOf(branchId, semId);
  const one = rs=>{
    const r = monthlyClosing(rs, months);
    const f = r.cells.find(c=>!c.blank) || { monthStart:0 }, l = r.cells[r.cells.length-1];
    return { start:f.monthStart, add:r.totNew, ti:r.totTransferIn, wd:r.totWithdraw, tr:r.totTransfer,
             end: Math.max(0, l.baseNew - l.withdraw - l.transfer), rate:r.avgRate };
  };
  return { n:recs.length, 'CHESS':one(recs.filter(r=>isChess(r.className))), 'ACE':one(recs.filter(r=>!isChess(r.className))), '합계':one(recs) };
}
/* 전 학기 마감 ↔ 이번 학기 시작 차이의 사유 — 학생 명단을 실제로 맞춰 본다.
   +는 '시작이 마감보다 많은 쪽', −는 '적은 쪽'. 몇 명이 어느 길로 오갔는지를 센다. */
function closingYearReason(brSet, div, diff, idxP, idxS){
  const inSet = e => brSet.has(e.branchId);
  const match = (arr, f)=> (arr||[]).find(e=> inSet(e) && f(e));
  const tally = new Map(); let explained = 0;
  const add = (label, sign)=>{ tally.set(label, (tally.get(label)||0) + sign); explained += sign; };
  const divOk = e => div === '합계' || e.div === div;
  const ids = new Set([...idxP.keys(), ...idxS.keys()]);
  ids.forEach(id=>{
    const P = idxP.get(id), S = idxS.get(id);
    const inP = !!match(P, e=> e.atEnd && divOk(e)), inS = !!match(S, e=> e.atStart && divOk(e));
    if(inP === inS) return;
    if(inS){   // 시작에는 있는데 전 학기 마감에는 없음 → 시작이 더 많은 쪽(+)
      if(div !== '합계' && match(P, e=> e.atEnd && !divOk(e) && e.unassigned)) add('미배정 → 반 배정', +1);
      else if(div !== '합계' && match(P, e=> e.atEnd && !divOk(e) && e.online)) add('온라인 수강 → 정규반으로 옮김', +1);
      else if(div !== '합계' && match(P, e=> e.atEnd && !divOk(e))) add(div === 'ACE' ? 'CHESS→ACE 이관 (에이스로 진급)' : 'ACE→CHESS 이동', +1);
      else if((P||[]).some(e=> !inSet(e) && e.atEnd)) add('다른 분원에서 이동', +1);
      else if(match(P, e=> !e.atEnd)) add('전 학기 중 퇴원·전출 처리됐다가 이번 학기 학기초로 다시 올라옴', +1);
      else add('전 학기 명단에 없음 (복귀·신규가 학기초로 올라옴)', +1);
    } else {   // 마감에는 있는데 시작에는 없음 → 시작이 더 적은 쪽(−)
      if(div !== '합계' && match(P, e=> e.atEnd && e.unassigned) && match(S, e=> e.atStart && !divOk(e))) add('미배정 → 반 배정', -1);
      else if(div !== '합계' && match(P, e=> e.atEnd && e.online) && match(S, e=> e.atStart && !divOk(e))) add('온라인 수강 → 정규반으로 옮김', -1);
      else if(div !== '합계' && match(S, e=> e.atStart && !divOk(e))) add(div === 'CHESS' ? 'CHESS→ACE 이관 (에이스로 진급)' : 'ACE→CHESS 이동', -1);
      else if((S||[]).some(e=> !inSet(e) && e.atStart)) add('다른 분원으로 이동', -1);
      else if(match(S, e=> !e.atStart)) add('이번 학기 학기초가 아니라 신규·전입으로 잡힘', -1);
      else if(match(P, e=> e.atEnd && e.leftAfter && e.moved)) add('학기 마감 후 다른 분원으로 전출 (전출일이 다음 달)', -1);
      else if(match(P, e=> e.atEnd && e.leftAfter)) add('학기 마감 후 퇴원 (퇴원일이 다음 달)', -1);
      else add('이번 학기 명단에 없음 (미등록·퇴원 미처리 등)', -1);
    }
  });
  const parts = [...tally.entries()].filter(([,n])=>n).sort((a,b)=> Math.abs(b[1]) - Math.abs(a[1]))
    .map(([k,n])=> k + ' ' + (n>0?'+':'−') + Math.abs(n) + '명');
  const rest = diff - explained;
  if(rest) parts.push('집계 기준 차이 ' + (rest>0?'+':'−') + Math.abs(rest) + '명 (명단 확인 필요)');
  return parts.join(' · ');
}
/* 선택한 기간의 자료 모으기 — fromId ~ toId (둘 다 포함), 비교용으로 바로 앞 학기도 읽는다 */
function closingYearCollect(branchIds, fromId, toId, withDetail){
  const all = closingSemSorted();
  const kf = closingSemKey(fromId), kt = closingSemKey(toId);
  const picked = all.filter(s=>{ const k = closingSemKey(s.id); return k >= kf && k <= kt; });
  if(!picked.length) return null;
  const prevOfFirst = all.filter(s=> closingSemKey(s.id) < kf).pop() || null;
  const chain = (prevOfFirst ? [prevOfFirst] : []).concat(picked);
  const idxCache = new Map(); const getIdx = id=>{ if(!idxCache.has(id)) idxCache.set(id, closingYearIndex(id)); return idxCache.get(id); };
  const brs = branchIds.map(id=>getBranch(id)).filter(Boolean);
  const DIVS = ['CHESS','ACE','합계'];
  const now = new Date();
  const sems = chain.map(s=>{
    const span = closingSemSpan(s.id);
    return { id:s.id, name:s.name, shown: s !== prevOfFirst, inProgress: !!(span && now >= span.from && now <= span.to), blocks:[], total:null };
  });
  sems.forEach(S=>{
    const stat = new Map();
    brs.forEach(b=>{ const st = closingYearStats(b.id, S.id); if(st.n) stat.set(b.id, st); });
    stat.forEach((st, bid)=> S.blocks.push({ branchId:bid, branch:(getBranch(bid)||{}).name||'', st }));
    S.stat = stat;
    if(stat.size > 1){   // 전 분원 합
      const t = {}; DIVS.forEach(dv=>{
        const o = { start:0, add:0, ti:0, wd:0, tr:0, end:0 };
        stat.forEach(st=>{ Object.keys(o).forEach(k=> o[k] += st[dv][k]); });
        o.rate = wdRatePct(o.wd, o.start + o.add + o.ti); t[dv] = o;
      });
      S.total = t;
    }
  });
  /* 전 학기 마감 ↔ 이번 학기 시작 */
  for(let i = 1; i < sems.length; i++){
    const P = sems[i-1], S = sems[i], idxP = getIdx(P.id), idxS = getIdx(S.id);
    const keys = [...S.stat.keys()].filter(k=> P.stat.has(k));
    const check = (key, brSet, pst, sst)=>{
      DIVS.forEach(dv=>{
        const pe = pst[dv].end, ss = sst[dv].start;
        const r = { prevEnd:pe, diff:ss - pe, reason:'' };
        if(r.diff) r.reason = closingYearReason(brSet, dv, r.diff, idxP, idxS);
        (S.cmp = S.cmp || new Map()).set(key + '|' + dv, r);
        if(r.diff) (P.next = P.next || new Map()).set(key + '|' + dv, { start:ss, diff:r.diff, reason:r.reason, semName:S.name });
      });
    };
    keys.forEach(k=> check(k, new Set([k]), P.stat.get(k), S.stat.get(k)));
    if(S.total && P.total) check('ALL', new Set(keys), P.total, S.total);
  }
  /* 강사별 월별 상세 — 분원 화면 '강사별 인원마감표'와 같은 표를 만들어 같은 읽기 함수(closingRead)로 읽는다.
     예전 기간별 엑셀은 분원 × CHESS/ACE 합계만 나와서 선생님별 월별 숫자를 못 봤다(2026-12-14 운영자 요청). */
  if(withDetail){
    sems.filter(s=>s.shown).forEach(S=>{
      S.details = [];
      const months = semesterMonths(S.id);
      brs.forEach(b=>{
        if(!S.stat.has(b.id)) return;
        try{
          const recs = recordsOf(b.id, S.id);
          const groups = teacherGroupsWithChanges(b.id, S.id, recs, months);
          const box = document.createElement('div');
          box.innerHTML = closingTable(groups, months, '강사명', recs, { showCA:true });
          const tbl = box.querySelector('table'); if(!tbl) return;
          const rd = closingRead(tbl);
          rd.title = b.name + ' 인원마감표 · 강사별 · ' + S.name;
          rd.notes = ['월초+신규 = 그 달 시작 인원 + 그 달 신규 · 한 달 퇴원율 = 그 달 퇴원 ÷ (월초 + 그 달 신규 + 그 달 전입)',
                      '학기퇴원율 = 학기 총퇴원 ÷ (학기초 + 총신규 + 총전입) · 월평균퇴원율 = 월별 퇴원율의 평균 · 전출은 퇴원에서 빼고 분모에는 넣습니다 · 노란 칸 = 담임 변경·반이동으로 월초가 달라진 칸'];
          S.details.push({ branchId:b.id, branch:b.name, d:rd });
        }catch(e){ console.warn('강사별 상세 실패', b.name, S.name, e); }
      });
    });
  }
  return { sems: sems.filter(s=>s.shown), prevName: prevOfFirst ? prevOfFirst.name : '' };
}
/* 기간 고르는 창 */
function closingYearDialog(branchId){
  const all = closingSemSorted(); if(!all.length){ toast('학기가 없습니다','err'); return; }
  const base = new Date(); base.setMonth(base.getMonth() - 12, 1);          // 12개월 전 달 1일 — 올해 12월이면 작년 12월
  const startSem = all.find(s=>{ const sp = closingSemSpan(s.id); return sp && base >= sp.from && base <= sp.to; }) || all[0];
  const curSem = state.semId && all.some(s=>s.id===state.semId) ? state.semId : all[all.length-1].id;
  const opts = sel => all.map(s=>`<option value="${esc(s.id)}"${s.id===sel?' selected':''}>${esc(s.name)}</option>`).join('');
  const scope = branchId ? (getBranch(branchId)||{}).name : '전 분원';
  openModal(`
    <div class="modal-head"><div><h3>기간별 인원마감표 엑셀</h3><div class="mh-sub">${esc(scope)} · 학기 단위 · 학기마다 시트 한 장</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px">
        <select id="cyFrom" class="inp" style="flex:1">${opts(startSem.id)}</select><span>~</span>
        <select id="cyTo" class="inp" style="flex:1">${opts(curSem)}</select>
      </div>
      <div style="font-size:12px;color:var(--ink-3);line-height:1.7;margin-bottom:14px">
        분원마다 CHESS · ACE · 합계의 학기초(시작) · 학기말(마감) 인원이 나옵니다.<br>
        전 학기 마감 인원과 이번 학기 시작 인원이 다르면 두 칸을 붉게 칠하고 사유를 적습니다(대부분 CHESS→ACE 이관).
      </div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:700;margin-bottom:14px;cursor:pointer"><input type="checkbox" id="cyDetail" checked> 강사별 월별 상세 시트도 넣기 (분원·학기마다 한 장 — 시트가 많아집니다)</label>
      <button class="btn" style="width:100%;padding:12px;font-weight:700;border-color:var(--brand);color:var(--brand)" onclick="downloadClosingYear('${branchId||''}')">엑셀 받기</button>
    </div>`);
}
async function downloadClosingYear(branchId){
  const f = el('cyFrom').value, t = el('cyTo').value;
  if(closingSemKey(f) > closingSemKey(t)){ toast('시작 학기가 끝 학기보다 뒤입니다','err'); return; }
  if(typeof ExcelJS === 'undefined' || typeof closingYearBuildWorkbook !== 'function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  try{
    const ids = branchId ? [branchId] : db.branches.map(b=>b.id);
    const data = closingYearCollect(ids, f, t, !!(el('cyDetail') && el('cyDetail').checked));
    if(!data){ toast('선택한 기간에 학기가 없습니다','err'); return; }
    const nm = id=>(db.semesters.find(s=>s.id===id)||{}).name||'';
    const who = branchId ? ((getBranch(branchId)||{}).name||'') : '전 분원';
    data.title = `${who} 인원마감표 · ${nm(f)} ~ ${nm(t)}`;
    const wb = closingYearBuildWorkbook(ExcelJS, data);
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `인원마감표_${who}_${nm(f)}~${nm(t)}.xlsx`.replace(/\s+/g,'');
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
    closeModal(); toast('엑셀을 다운로드했습니다','ok');
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}

/* ============================================================================
   14-3. 인원마감표 (강사별·레벨별 월별 퇴원현황)
   ============================================================================ */
/* 관리자: 분원 고르는 허브 */
function renderClosingHub(){
  const semId = state.semId;
  crumbs([{label:'인원마감표'}]);
  let html = `
    <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
      <div><h2>인원마감표</h2>
      <div class="sub">분원을 선택하면 강사별·레벨별 월별 퇴원현황을 봅니다 · ${esc(db.semesters.find(s=>s.id===semId).name)}</div></div>
      <button class="btn sm" style="flex:none;white-space:nowrap;border-color:var(--brand);color:var(--brand)" onclick="closingYearDialog('')">기간별 엑셀 (전 분원)</button>
    </div>
    <div class="card-grid g3">
    ${db.branches.map(b=>{
      const recs = recordsOf(b.id, semId);
      const active = recs.filter(r=>r.status!=='withdraw').length;
      const wd = recs.filter(r=>r.status==='withdraw').length;
      return `<div class="card clickable" onclick="go('closing/branch/${b.id}')">
        <div class="card-top">
          <div><div class="card-name">${esc(b.name)}</div>
            <div class="card-sub">재원 ${active} · 퇴원 ${wd}</div></div>
          ${goArrow}
        </div>
      </div>`;
    }).join('')}
    </div>`;
  el('content').innerHTML = html;
}

function closingTable(groups, months, firstColLabel, totalRecs, opts={}){
  const showCA = opts.showCA === true;          // 각 행마다 CHESS/ACE (강사별)
  const showCAFoot = opts.showCAFoot !== false; // 맨 밑 합계 CHESS/ACE (기본 켜짐)  // 기본 true (강사별). 끄려면 {showCA:false}
  const caCol = showCA || showCAFoot;   // 구분 열을 만들지 여부
  const monthNames = months.map(m=>m+'월');
  const COLSPAN_MONTH = 6;
  const curCnt = rr => rr.filter(x=>x.status==='active').length;   // 현재 재원(재원 상태) 수 — 대시보드와 동일 기준
  // 강사탭: 그 강사가 "현재 담임"인 학생만(= 학생 기록의 teacher가 이 강사). 다른 탭(레벨/학년): 그 그룹 전체.
  /* 강사탭 '현재' = 그 강사가 지금 맡은 반의 재원생. 예전엔 '학생 기록의 담임 이름 = 이 강사 이름'으로 셌다.
     그런데 한 반에 담임 표기가 둘이면(퇴원생에게 옛 담임이 남았거나 'Ellie 김주안'/'Ellie김주안' 처럼 띄어쓰기만 다르면)
     반 전체는 첫 기록의 담임 줄로 들어가는데 '현재'는 이름이 같은 학생만 세서 나머지 재원생이 어느 줄에도 안 잡혔다.
     (2026 여름 수원분원 — 줄 합 325 ↔ 맨 밑 335. 같은 모양이 여러 분원·옛 학기에도 있었다.)
     이제 teacherGroupsWithChanges 가 이미 정해 둔 '지금 맡은 반'(currentRecs)을 쓴다 — 반마다 정확히 한 줄에만 들어가서 합이 맨 밑과 맞는다. */
  const curOf = g => showCA ? (g.currentRecs || g.recs.filter(r=>r.teacher===g.name)) : g.recs;
 
  // 한 그룹의 특정 레코드셋으로 월별 셀 HTML 생성 (split 없이 단순 — CHESS/ACE 행용)
  function cellsHtmlSimple(recs, extraCls){
    const r = monthlyClosing(recs, months);
    return r.cells.map(c=>{
      const trCell = c.transfer ? `<span style="color:var(--warn)">${c.transfer}</span>` : '-';
      const tiCell = c.transferIn ? `<span style="color:var(--pos)">${c.transferIn}</span>` : '-';
      return `<td class="num cc${extraCls}">${c.monthStart||'-'}</td>
        <td class="num cc${extraCls}">${c.newThis||'-'}</td>
        <td class="num cc${extraCls}">${tiCell}</td>
        <td class="num cc${extraCls}">${c.withdraw||'-'}</td>
        <td class="num cc${extraCls}">${trCell}</td>
        <td class="num cc${extraCls}"><span style="color:var(--ink-3)">${c.baseNew?c.rate.toFixed(1)+'%':'-'}</span></td>`;
    }).join('');
  }
 
  const bodyRows = groups.map((g, i)=>{
    // 합계행: 기존 로직 그대로 (split 정확 반영) + 반이동 월초 보정
    const r = monthlyClosing(g.baseRecs||g.recs, months, g.activeMonths, g.splits, movesFromEvents(g.moveEvents,'all'), g.recsAt);
    /* 노란 칸 = 그 달에 담임이 바뀐 달. 날짜를 쪼갠 달(splits)뿐 아니라
       1일자 교체처럼 쪼갤 게 없는 달도 포함한다. */
    const splitMonths = new Set([...(g.splits||[]).map(s=>s.month), ...(g.changeMonths||[])]);
    const monthCells = r.cells.map(c=>{
      if(c.blank) return `<td class="num cc cell-na">-</td>`.repeat(6);
      const cls = splitMonths.has(c.month) ? ' cell-split' : '';
      const chTxt = (g.changeNotes && g.changeNotes.get(c.month) || []).join(' / ');
      const chAttr = chTxt ? ` title="${esc(chTxt)}" style="cursor:help"` : '';
      const mvTxt = (c.startMoveIn||c.startMoveOut) ? moveNoteText(g.moveEvents, c.month, 'all') : '';
      /* 월초 칸 툴팁 — 반이동과 담임 인계가 같은 달에 겹칠 수 있으니 둘 다 붙인다 */
      const msAttr = mvTxt ? ` style="background:#ffe4a3;cursor:help;font-weight:800" title="${esc([mvTxt,chTxt].filter(Boolean).join(' / '))}"` : chAttr;
      const trCell = c.transfer ? `<span style="color:var(--warn)">${c.transfer}</span>` : '-';
      const tiCell = c.transferIn ? `<span style="color:var(--pos)">${c.transferIn}</span>` : '-';
      return `<td class="num cc${cls}"${msAttr}>${c.monthStart||'-'}${mvTxt?' <span style="color:#b7791f">*</span>':''}</td>
        <td class="num cc${cls}"${chAttr}>${c.newThis||'-'}</td>
        <td class="num cc${cls}"${chAttr}>${tiCell}</td>
        <td class="num cc${cls}"${chAttr}>${c.withdraw||'-'}</td>
        <td class="num cc${cls}"${chAttr}>${trCell}</td>
        <td class="num cc${cls}"><span style="color:${c.rate>=10?'var(--neg)':c.rate>=5?'var(--warn)':'var(--ink-2)'}">${c.baseNew?c.rate.toFixed(1)+'%':'-'}</span></td>`;
    }).join('');
 
    const rowspan = showCA ? 3 : 1;
    const totalRow = `<tr class="clos-main">
      <td class="cc" rowspan="${rowspan}">${i+1}</td>
      <td class="cc" rowspan="${rowspan}"><span class="nm">${esc(g.name)}</span></td>
     ${showCA?`<td class="cc clos-catag clos-sum">합계</td>`:(caCol?`<td class="cc"></td>`:'')}
     ${monthCells}
      <td class="num cc" style="font-weight:700">${r.totNew||'-'}</td>
      <td class="num cc" style="font-weight:700;color:${r.totTransferIn?'var(--pos)':'inherit'}">${r.totTransferIn||'-'}</td>
      <td class="num cc" style="font-weight:700">${r.totWithdraw||'-'}</td>
      <td class="num cc" style="font-weight:700;color:${r.totTransfer?'var(--warn)':'inherit'}">${r.totTransfer||'-'}</td>
      <td class="num cc"><span style="font-weight:700;color:${r.avgRate>=10?'var(--neg)':r.avgRate>=5?'var(--warn)':'var(--brand)'}">${r.avgRate?r.avgRate.toFixed(1)+'%':'-'}</span></td>
      <td class="num cc"><span style="color:var(--ink-2)">${r.meanRate?r.meanRate.toFixed(1)+'%':'-'}</span></td>
      ${(()=>{ const cm=curMoveNoteText(g.moveEvents,'all'); return `<td class="num cc" ${cm?`style="font-weight:800;color:#7a5be0;background:#ffe4a3;cursor:help" title="${esc(cm)}"`:`style="font-weight:800;color:#7a5be0;background:#faf8ff"`}>${curCnt(curOf(g))}${cm?' <span style="color:#b7791f">*</span>':''}</td>`; })()}
    </tr>`;

    if(!showCA) return totalRow;
 
    // CHESS / ACE 행 — 합계 줄과 동일하게 담임 변경(활성월·날짜쪼갬) + 반이동 반영
    const baseR = g.baseRecs||g.recs;
    const chessRecs = baseR.filter(r=>isChess(r.className));
    const aceRecs   = baseR.filter(r=>!isChess(r.className));
    const caRecsAt = (pred)=> g.recsAt ? ((m,atStart)=> g.recsAt(m,atStart).filter(pred)) : null;   // CHESS/ACE 줄도 달마다 맡은 명단으로
    const cR = monthlyClosing(chessRecs, months, g.activeMonths, g.splits, movesFromEvents(g.moveEvents,'chess'), caRecsAt(r=>isChess(r.className)));
    const aR = monthlyClosing(aceRecs, months, g.activeMonths, g.splits, movesFromEvents(g.moveEvents,'ace'), caRecsAt(r=>!isChess(r.className)));
    const caCellsHtml = (mc, div)=> mc.cells.map(c=>{
      if(c.blank) return `<td class="num cc cell-na clos-ca-cell">-</td>`.repeat(6);
      const mvTxt = (c.startMoveIn||c.startMoveOut) ? moveNoteText(g.moveEvents, c.month, div) : '';
      const msAttr = mvTxt ? ` style="background:#ffe4a3;cursor:help;font-weight:800" title="${esc(mvTxt)}"` : '';
      const trCell = c.transfer ? `<span style="color:var(--warn)">${c.transfer}</span>` : '-';
      const tiCell = c.transferIn ? `<span style="color:var(--pos)">${c.transferIn}</span>` : '-';
      return `<td class="num cc clos-ca-cell"${msAttr}>${c.monthStart||'-'}${mvTxt?' <span style="color:#b7791f">*</span>':''}</td>
        <td class="num cc clos-ca-cell">${c.newThis||'-'}</td>
        <td class="num cc clos-ca-cell">${tiCell}</td>
        <td class="num cc clos-ca-cell">${c.withdraw||'-'}</td>
        <td class="num cc clos-ca-cell">${trCell}</td>
        <td class="num cc clos-ca-cell"><span style="color:var(--ink-3)">${c.baseNew?c.rate.toFixed(1)+'%':'-'}</span></td>`;
    }).join('');
    const caRow = (label, tagCls, mc, curCnt, div)=>`<tr class="clos-ca">
      <td class="cc clos-catag ${tagCls}">${label}</td>
     ${caCellsHtml(mc, div)}
      <td class="num cc clos-ca-cell">${mc.totNew||'-'}</td>
      <td class="num cc clos-ca-cell">${mc.totTransferIn||'-'}</td>
      <td class="num cc clos-ca-cell">${mc.totWithdraw||'-'}</td>
      <td class="num cc clos-ca-cell">${mc.totTransfer||'-'}</td>
      <td class="num cc clos-ca-cell">${mc.avgRate?mc.avgRate.toFixed(1)+'%':'-'}</td>
      <td class="num cc clos-ca-cell">${mc.meanRate?mc.meanRate.toFixed(1)+'%':'-'}</td>
      ${(()=>{ const cm=curMoveNoteText(g.moveEvents,div); return `<td class="num cc clos-ca-cell" ${cm?`style="background:#ffe4a3;color:#7a5be0;font-weight:700;cursor:help" title="${esc(cm)}"`:`style="background:#faf8ff;color:#7a5be0;font-weight:700"`}>${curCnt||'-'}${cm?' <span style="color:#b7791f">*</span>':''}</td>`; })()}
    </tr>`;

    return totalRow
      + caRow('CHESS','clos-chess', cR, curCnt(curOf(g).filter(x=>isChess(x.className))), 'chess')
      + caRow('ACE','clos-ace', aR, curCnt(curOf(g).filter(x=>!isChess(x.className))), 'ace');
  }).join('');
 
  // 합계(맨 아래)
  const baseForTotal = totalRecs || groups.reduce((acc,g)=>acc.concat(g.recs),[]);
  const totR = monthlyClosing(baseForTotal, months);
  const totalCells = totR.cells.map(c=>{
    const trCell = c.transfer ? `<span style="color:var(--warn)">${c.transfer}</span>` : '-';
    const tiCell = c.transferIn ? `<span style="color:var(--pos)">${c.transferIn}</span>` : '-';
    return `<td class="num cc">${c.monthStart||'-'}</td><td class="num cc">${c.newThis||'-'}</td>
      <td class="num cc">${tiCell}</td>
      <td class="num cc">${c.withdraw||'-'}</td><td class="num cc">${trCell}</td>
      <td class="num cc">${c.baseNew?c.rate.toFixed(1)+'%':'-'}</td>`;
  }).join('');

  // 합계 CHESS/ACE
  const chessTotRecs = baseForTotal.filter(r=>isChess(r.className));
  const aceTotRecs   = baseForTotal.filter(r=>!isChess(r.className));
  function footCellsSimple(recs){
    const rr = monthlyClosing(recs, months);
    return rr.cells.map(c=>{
      const trCell = c.transfer ? `<span style="color:var(--warn)">${c.transfer}</span>` : '-';
      const tiCell = c.transferIn ? `<span style="color:var(--pos)">${c.transferIn}</span>` : '-';
      return `<td class="num cc">${c.monthStart||'-'}</td><td class="num cc">${c.newThis||'-'}</td>
        <td class="num cc">${tiCell}</td><td class="num cc">${c.withdraw||'-'}</td><td class="num cc">${trCell}</td>
        <td class="num cc">${c.baseNew?c.rate.toFixed(1)+'%':'-'}</td>`;
    }).join('');
  }
  const cTot = monthlyClosing(chessTotRecs, months);
  const aTot = monthlyClosing(aceTotRecs, months);
 
  const monthHeads = monthNames.map(mn=>`<th class="cc" colspan="6">${mn}</th>`).join('');
  const subHeads = months.map(()=>`<th class="cc">월초</th><th class="cc">신규</th><th class="cc">전입</th><th class="cc">퇴원</th><th class="cc">전출</th><th class="cc">퇴원율</th>`).join('');
  const caHead = caCol ? `<th class="cc" rowspan="2">구분</th>` : '';
  const caFootCell = showCA ? `<td class="cc"></td>` : '';
 
 return `<div class="table-wrap closing-wrap"><div class="table-scroll">
    <table class="rank-table closing-table${showCA?' closing-ca':''}">
      <thead>
        <tr><th class="cc" rowspan="2">#</th><th class="cc" rowspan="2">${firstColLabel}</th>${caHead}${monthHeads}
          <th class="cc" colspan="7">학기 계</th></tr>
        <tr>${subHeads}<th class="cc">총신규</th><th class="cc">총전입</th><th class="cc">총퇴원</th><th class="cc">총전출</th><th class="cc">학기퇴원율</th><th class="cc">월평균퇴원율</th><th class="cc" style="background:#efeafb;color:#7a5be0">현재</th></tr>
      </thead>
      <tbody>${bodyRows}</tbody>
<tr class="closing-total">
          <td class="cc" ${caCol?'rowspan="3"':''}></td>
          <td class="cc nm" ${caCol?'rowspan="3"':''}>합계</td>
          ${caCol?`<td class="cc clos-catag clos-sum">합계</td>`:''}
          ${totalCells}
          <td class="num cc" style="font-weight:800">${totR.totNew}</td>
          <td class="num cc" style="font-weight:800;color:${totR.totTransferIn?'var(--pos)':'inherit'}">${totR.totTransferIn}</td>
          <td class="num cc" style="font-weight:800">${totR.totWithdraw}</td>
          <td class="num cc" style="font-weight:800;color:${totR.totTransfer?'var(--warn)':'inherit'}">${totR.totTransfer}</td>
          <td class="num cc" style="font-weight:800">${totR.avgRate.toFixed(1)}%</td>
          <td class="num cc">${totR.meanRate?totR.meanRate.toFixed(1)+'%':'-'}</td>
          <td class="num cc" style="font-weight:900;color:#7a5be0;background:#f3f0fb">${curCnt(baseForTotal)}</td>
        </tr>
        ${showCAFoot?`
        <tr class="closing-total clos-ca">
          <td class="cc clos-catag clos-chess">CHESS</td>
          ${footCellsSimple(chessTotRecs)}
          <td class="num cc">${cTot.totNew||'-'}</td>
          <td class="num cc">${cTot.totTransferIn||'-'}</td>
          <td class="num cc">${cTot.totWithdraw||'-'}</td>
          <td class="num cc">${cTot.totTransfer||'-'}</td>
          <td class="num cc">${cTot.avgRate?cTot.avgRate.toFixed(1)+'%':'-'}</td>
          <td class="num cc">${cTot.meanRate?cTot.meanRate.toFixed(1)+'%':'-'}</td>
          <td class="num cc" style="font-weight:800;color:#7a5be0;background:#f3f0fb">${curCnt(chessTotRecs)}</td>
        </tr>
        <tr class="closing-total clos-ca">
          <td class="cc clos-catag clos-ace">ACE</td>
          ${footCellsSimple(aceTotRecs)}
          <td class="num cc">${aTot.totNew||'-'}</td>
          <td class="num cc">${aTot.totTransferIn||'-'}</td>
          <td class="num cc">${aTot.totWithdraw||'-'}</td>
          <td class="num cc">${aTot.totTransfer||'-'}</td>
          <td class="num cc">${aTot.avgRate?aTot.avgRate.toFixed(1)+'%':'-'}</td>
          <td class="num cc">${aTot.meanRate?aTot.meanRate.toFixed(1)+'%':'-'}</td>
          <td class="num cc" style="font-weight:800;color:#7a5be0;background:#f3f0fb">${curCnt(aceTotRecs)}</td>
        </tr>
        `:''}
      </tfoot>
    </table>
  </div></div>`;
}

function renderClosing(branchId){
  const isAdmin = session.role==='admin';
  const b = getBranch(branchId);
  if(!b){ go(isAdmin?'closing':'branch'); return; }
  const semId = state.semId;
  const months = semesterMonths(semId);
  const tab = state.closingTab || 'teacher';

  if(isAdmin) crumbs([{label:'인원마감표', go:'closing'},{label:b.name}]);
  else crumbs([{label:'인원마감표'}]);

  const recs = recordsOf(branchId, semId);
  const tabBtn = (key,label)=>`<button class="sb-btn ${tab===key?'on':''}" onclick="setClosingTab('${key}')">${label}</button>`;
  const tabBar = `<div class="sort-bar" style="margin-bottom:16px">
      ${tabBtn('teacher','강사별')}${tabBtn('level','레벨별')}${tabBtn('grade','학년별')}${tabBtn('daily','일별')}
    </div>`;
  const headHtml = `
    ${isAdmin?backLink('인원마감표','closing'):''}
    <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
      <div>
        <h2>${esc(b.name)} 인원마감표</h2>
        <div class="sub">${esc(db.semesters.find(s=>s.id===semId).name)} · 월별 퇴원현황 (월초+신규 / 퇴원 / 퇴원율)</div>
      </div>
      <div style="flex:none;display:flex;gap:8px"><button class="btn sm" style="flex:none;white-space:nowrap;border-color:var(--brand);color:var(--brand)" onclick="downloadClosingXlsx('${branchId}')">⬇ 엑셀 다운로드</button>
      <button class="btn sm" style="flex:none;white-space:nowrap;border-color:var(--brand);color:var(--brand)" onclick="closingYearDialog('${branchId}')">기간별 엑셀</button></div>
    </div>${tabBar}`;

  // 일별 탭은 별도 렌더
  if(tab==='daily'){ renderClosingDaily(branchId, headHtml); return; }

  // 탭별 그룹 구성
  let groups, firstCol, note='';
  if(tab==='teacher'){
    groups = teacherGroupsWithChanges(branchId, semId, recs, months);
    firstCol = '강사명';
  } else if(tab==='level'){
    const m = new Map();
    recs.forEach(r=>{ const lv=classLevel(r.className||'')||'기타'; if(!m.has(lv)) m.set(lv,[]); m.get(lv).push(r); });
    groups = [...m.entries()].map(([name,rs])=>({name, recs:rs, baseRecs:rs.slice(), moveEvents:[]}));
    // 레벨이 바뀌는 반이동도 강사별과 똑같이 월초에 반영 (이동월까지는 이전 레벨)
    applyClassMoves(groups, branchId, semId, months, recs,
      info=>({ from:classLevel(info.fromClass||'')||'기타', to:classLevel(info.toClass||'')||'기타' }),
      t=>({ name:t, recs:[], baseRecs:[], moveEvents:[] }));
    groups.sort((a,b)=> a.name.localeCompare(b.name));
    firstCol = '레벨';
  } else { // grade
    const m = new Map();
    recs.forEach(r=>{ const s=getStudent(r.studentId); const gk=gradeKey(s)||'미상'; if(!m.has(gk)) m.set(gk,[]); m.get(gk).push(r); });
    groups = [...m.entries()].map(([name,recs])=>({name,recs}))
      .sort((a,b)=> gradeOrder(a.name)-gradeOrder(b.name));
    firstCol = '학년';
  }

  let html = headHtml + `
    ${closingTable(groups, months, firstCol, recs, {showCA: tab==='teacher'})}
    ${note?`<div class="closing-note">${esc(note)}</div>`:''}
    <div style="margin-top:12px;font-size:12px;color:var(--ink-3)">
      월초+신규 = 그 달 시작 인원 + 그 달 신규 · 한 달 퇴원율 = 그 달 퇴원 ÷ (월초 + 그 달 신규 + 그 달 전입)<br>
      학기퇴원율 = 학기 총퇴원 ÷ (학기초 + 총신규 + 총전입) — 이번 학기에 <b>전체의 몇 %가 빠졌는지</b><br>
      월평균퇴원율 = 월별 퇴원율을 그냥 평균낸 값 — <b>한 달에 평균 몇 % 빠지는지</b> (학생이 없던 달은 빼고 평균) · 전출은 퇴원에서 빼고 분모에는 넣습니다.
    </div>`;
  el('content').innerHTML = html;
  el('content').style.maxWidth = 'none';   // 인원마감표는 화면 폭 전체 사용 (현재 열까지 스크롤 없이)
  closingCheckBanner();
}

/* ── 반 이동을 그룹의 '월초'에 반영 (강사별·레벨별 공용) ──────────────────────
   이동한 달까지는 이전 그룹 소속, 다음 달 월초부터 새 그룹. 표의 신규·퇴원 칸엔 안 뜨고
   월초만 움직인다. groups[].baseRecs / moveEvents 를 제자리에서 고친다.
   keyOf(info, rec) → {from, to} : 그 이동이 어느 그룹에서 어느 그룹으로 가는지
                                   (강사별=담임 이름, 레벨별=반 레벨)
   makeGroup(name)  → 이동 때문에 새로 생기는 그룹(그 그룹에 지금은 아무도 없는 경우) */
function applyClassMoves(groups, branchId, semId, months, recs, keyOf, makeGroup){
  /* 같은 이동이 두 번 저장돼 있으면 한 건으로 본다. 두 번 세면 받는 쪽 +2, 보낸 쪽 −2가
     되어 '월초 −1명' 같은 숫자가 나온다(합계만 맞고 줄별로 어긋남).
     판정은 반 이름이 아니라 '담임 전이'로 한다 — 같은 이동인데도 저장된 반 이름 문자열이
     서로 다른 경우가 있어서, 반 이름으로 맞추면 중복을 놓친다. */
  const _seen=new Set();
  const classMoves=(db.studentMovements||[]).filter(mv=>{
    if(!(mv.type==='classChange' && mv.branchId===branchId && mv.semesterId===semId)) return false;
    let i={}; try{ i=JSON.parse(mv.memo||'{}'); }catch(e){}
    const k=[mv.studentId, mv.date||'', i.fromTeacher||'', i.toTeacher||''].join('|');
    if(_seen.has(k)) return false;
    _seen.add(k); return true;
  });
  if(!classMoves.length) return groups;
  const byName=new Map(groups.map(g=>[g.name,g]));
  const ensureG=(t)=>{ let g=byName.get(t); if(!g){ g=makeGroup(t); byName.set(t,g); groups.push(g); } return g; };
  const monthAfter=(mo)=>{ const i=months.indexOf(mo); return (i>=0 && i<months.length-1) ? months[i+1] : null; };
  const byStudent=new Map();
  classMoves.forEach(mv=>{
    let info={}; try{ info=JSON.parse(mv.memo||'{}'); }catch(e){ info={}; }
    const rec=recs.find(r=> r.studentId===mv.studentId); if(!rec) return;   // 현재 명단(새 반)에 있는 그 학생
    const k=keyOf(info, rec)||{};
    if(!k.from || !k.to || k.from===k.to) return;      // 같은 그룹 안에서의 이동은 월초가 안 바뀐다
    const mMonth=monthOfDate(mv.date); if(!months.includes(mMonth)) return;
    if(!byStudent.has(mv.studentId)) byStudent.set(mv.studentId, []);
    byStudent.get(mv.studentId).push({ mv, info, fromT:k.from, toT:k.to, mMonth });
  });
  byStudent.forEach((list0, studentId)=>{
    const rec=recs.find(r=> r.studentId===studentId); if(!rec) return;
    let list=list0.slice().sort((a,b)=> String(a.mv.date||'').localeCompare(String(b.mv.date||'')));
    /* 날짜가 서로 다르게 저장된 중복도 잡는다. A→B 다음에 또 A→B 는 있을 수 없다
       (사이에 B→A 가 있어야 가능). 연속으로 같은 전이가 나오면 뒤엣것은 버린다. */
    list=list.filter((x,k)=> k===0 || !(x.fromT===list[k-1].fromT && x.toT===list[k-1].toT));
    const nm=getStudent(studentId), nmT=nm&&nm.name?nm.name:'';
    const chess=isChess(rec.className);
    /* 학생이 나오기 시작한 날(등록일 · 학기초생이면 학기 첫날)보다 이르거나 같은 날의 이동은
       '이동'이 아니라 '처음부터 그 반'이다. 이전 반엔 하루도 안 갔으니 이동으로 세지 않는다.
       예전엔 9/1에 옮긴 학생 때문에 실체 없는 '미배정' 담임 줄이 생기고
       그 줄의 다음 달 월초가 음수로 떨어졌다. */
    const startD = String(rec.enrollDate||'');
    const atStart = x => startD ? (String(x.mv.date||'') <= startD)
                                : (x.mMonth===months[0] && (dayOfDate(x.mv.date)||1)<=1);
    let originName = list.length ? list[0].fromT : null;
    while(list.length && atStart(list[0])){ originName = list[0].toT; list.shift(); }
    if(!originName) return;
    /* 거쳐 간 그룹 전부에서 일단 빼고, 월초 명단은 '맨 처음 그룹'에게만 준다.
       한 학생이 학기 중 두 번 이상 옮기면(A→B→C) 중간 B는 거쳐 갔을 뿐이라
       월초 명단엔 없어야 하는데, 예전엔 기록을 읽는 순서에 따라 들어갔다 나갔다 했다. */
    const touched=new Set([originName]);
    list.forEach(x=>{ touched.add(x.fromT); touched.add(x.toT); });
    touched.forEach(t=>ensureG(t));
    /* 이 학생은 '모든' 그룹의 월초 명단에서 일단 뺀다(거쳐 간 그룹만이 아니라).
       이동 기록과 학생 기록의 반이 서로 안 맞는 학생이 있다 — 기록상 이동했는데 학생의 현재 반은 옛 반인 경우.
       예전엔 '거쳐 간 그룹'에서만 뺐다. 그런데 학기 첫날 이동(처음부터 그 반)으로 판정되면 옛 반 담임은
       거쳐 간 그룹에 안 들어가서, 학생 기록의 반(옛 반 담임 줄)과 새 반 담임 줄 양쪽 월초에 같이 잡혔다.
       (2026 가을 수원분원 노연서 — 9/1 MA1 Anna → MA2 Hailey 이동인데 학생 기록은 MA1 그대로.
        ACE 월초 9·10·11월이 줄 합 > 맨 밑 합계로 +1 씩 어긋났다.) 정상 학생은 한 그룹에만 있어서 달라지는 게 없다. */
    groups.forEach(g=>{ g.baseRecs=g.baseRecs.filter(r=> r.studentId!==studentId); });
    ensureG(originName).baseRecs.push(rec);
    /* 옮겨 간 반이 나중에 담임까지 바뀌었으면(Lily→Francis 로 이동한 학생이 속한 반이 10/14 에 Mark 에게 넘어감),
       그 뒤 담임의 월초 명단에도 이 학생을 넣어야 한다. 위에서 모든 그룹에서 뺐기 때문에 안 넣으면
       그 담임의 다음 달 월초에서 한 명이 사라진다(이동 기록에 나온 그룹은 이미 이동 증감으로 따로 센다).
       2026 가을 서수원 김아인 — 11월 월초 줄 합 321 ↔ 맨 밑 322. */
    groups.forEach(g=>{ if(!touched.has(g.name) && g.recs.some(r=> r.studentId===studentId)) g.baseRecs.push(rec); });
    list.forEach(x=>{
      const aff=monthAfter(x.mMonth);   // 월초가 바뀌는(하이라이트) 달 = 이동월 다음 달
      const fl=x.info.fromLabel||x.info.fromClass||x.fromT, tl=x.info.toLabel||x.info.toClass||x.toT;
      const base={ month:x.mMonth, affMonth:aff, studentId, isChess:chess, name:nmT, from:fl, to:tl };
      ensureG(x.fromT).moveEvents.push(Object.assign({}, base, {dir:'out'}));
      ensureG(x.toT).moveEvents.push(Object.assign({}, base, {dir:'in'}));
    });
  });
  return groups;
}
/* 담임 변경을 반영한 강사별 그룹 생성 (날짜 정확히 쪼개기).
   변경 없는 반: 현재 담임에 통째로 (모든 월 담당).
   변경된 반: 변경월은 둘 다 담당하되 그 달을 변경일 기준으로 날짜 쪼갬.
   - 변경 전 담임: 변경월 이전 달들 + 변경월의 (1일~변경일 전날) 구간
   - 변경 후 담임: 변경월의 (변경일~말일) 구간 + 변경월 이후 달들 */
/* 어떤 날짜에 그 반에 실제로 있던 학생 수 — 입학일이 그날 이후면 아직 안 왔고, 퇴원일이 그날 이전이면 이미 나간 학생.
   퇴원일이 그날과 같으면 아직 이전 담임 반이었으니 센다(신규·퇴원 칸의 변경일 기준과 같다). 날짜 칸에 'null' 글자가 저장된 행이 있어 날짜 모양만 인정한다. */
function presentOn(recs, date){
  const dt = v => { const m = String(v||'').match(/\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; };
  const d = dt(date);
  return recs.filter(r=>{ const e = dt(r.enrollDate), w = dt(r.withdrawDate); return (!e || e <= d) && (!w || w >= d); }).length;
}
function teacherGroupsWithChanges(branchId, semId, recs, months){
  /* 담임 변경 이력 정리
     ① 같은 사람인데 표기만 다른 건은 버린다.
        실제로 남동탄에 'Stephanie최지영 → Stephanie 최지영'(공백만 다름)이 저장돼 있었다.
        그대로 두면 한 사람이 강사 줄 두 개로 쪼개지고, 같은 반의 진짜 변경(오은미 → 최지영)이
        아래 changeByClass 에서 덮여 사라진다.
     ② 한 반에 변경이 여러 번이면 순서대로 이어 붙인다(A→B→C).
        예전엔 Map 에 덮어써서 마지막 한 건만 남고 나머지가 조용히 사라졌다. */
  const changesByClass = new Map();
  (db.teacherChanges||[])
    .filter(c=> c.branchId===branchId && c.semesterId===semId)
    .filter(c=> teacherKey(c.fromTeacher)!==teacherKey(c.toTeacher))   // 같은 사람이면 변경이 아니다
    .slice().sort((a,b)=> String(a.date||'').localeCompare(String(b.date||'')))
    .forEach(c=>{ if(!changesByClass.has(c.className)) changesByClass.set(c.className,[]);
                  changesByClass.get(c.className).push(c); });

  const groupMap = new Map();
  const ensure = (t)=>{ if(!groupMap.has(t)) groupMap.set(t, { name:t, recs:[], months:new Set(), splits:[], currentRecs:[], notOwned:new Map(), notOwnedStart:new Map(), changeMonths:new Set(), changeNotes:new Map() }); return groupMap.get(t); };
  /* 담임이 바뀐 반은 '이 달엔 내 반이 아니었다'를 달 단위로 적어 둔다.
     활성월(months)만으로는 부족하다 — 자기 반이 따로 있는 강사는 그 반 때문에 모든 달이
     활성이라, 넘겨받을 반이 이전 달 월초에 그대로 얹혀 버린다.
       notOwned      : 그 달에 하루도 안 맡은 반 (신규·퇴원 칸에서 뺀다)
       notOwnedStart : 그 달 1일에는 안 맡고 있던 반 (월초 칸에서 뺀다)
     달 중간(예: 7/15)에 넘겨받으면 그 달 1일엔 남의 반이므로 월초엔 안 들어가고,
     퇴원율 분모에는 '그 달 넘겨받은 인원'으로 따로 들어간다. 그래야 그 달 강사 줄 월초
     합계가 분원 합계와 맞는다 — 예전엔 넘긴 쪽·받은 쪽 양쪽 월초에 다 얹혀 있었다. */
  const mark = (map, monthList, classRecs)=> monthList.forEach(m=>{
    let set = map.get(m); if(!set){ set = new Set(); map.set(m, set); }
    classRecs.forEach(r=> set.add(r.studentId));
  });

  const byClass = new Map();
  recs.forEach(r=>{ const k=r.className||'(미배정)'; if(!byClass.has(k)) byClass.set(k,[]); byClass.get(k).push(r); });

  byClass.forEach((classRecs, className)=>{
    const chs = changesByClass.get(className);
    if(!chs || !chs.length){
      const t = classRecs[0].teacher || '미배정';
      const g = ensure(t);
      classRecs.forEach(r=>{ g.recs.push(r); g.currentRecs.push(r); });   // 변경 없는 반 → 현재 담당도 이 강사
      months.forEach(m=> g.months.add(m));
      return;
    }
    /* 담임 구간 — 첫 구간은 학기 시작부터(startM null), 그 뒤는 변경일부터 */
    const segs = [{ teacher: chs[0].fromTeacher||'미배정', startM:null, startD:null, date:null }];
    chs.forEach(c=> segs.push({ teacher: c.toTeacher||'미배정', date: c.date,
                                startM: monthOfDate(c.date), startD: dayOfDate(c.date)||1 }));
    const clsLabel = classRecs[0].classLabel || className;
    /* 담임이 바뀐 달 표시(노란 칸) — 예전엔 splits 가 있는 달로만 칠했다.
       그런데 1일자 교체는 날짜를 쪼갤 게 없어서 splits 가 안 생긴다.
       그래서 장안(7/1 교체)의 노란 칸이 통째로 사라졌었다. 이제 따로 적어 둔다. */
    const markChange = (g, m, txt)=>{ if(m==null || !months.includes(m)) return;
      g.changeMonths.add(m);
      if(!g.changeNotes.has(m)) g.changeNotes.set(m, []);
      g.changeNotes.get(m).push(txt); };

    segs.forEach((sg, i)=>{
      const nx = segs[i+1];
      const eM = nx ? nx.startM : null, eD = nx ? nx.startD : null;
      const g = ensure(sg.teacher);
      classRecs.forEach(r=> g.recs.push(r));
      if(!nx) classRecs.forEach(r=> g.currentRecs.push(r));   // 마지막 구간 = 현재 담당

      const ownAll = [], ownStart = [];
      /* 달 번호(12·1·2)를 숫자로 비교하면 겨울학기에서 1월 < 12월 이라 순서가 거꾸로 된다.
         그래서 '학기 안에서 몇 번째 달인가'로 비교한다. 예전엔 12월에 담임을 바꾸면 새 담임의 1·2월이 통째로
         '안 맡음'이 되고 이전 담임이 1·2월까지 계속 맡은 것으로 나와 새 담임 줄이 텅 비었다
         (2026 겨울 서수원 Victoria→James, 12/14 변경 — 이전 담임 줄에 1·2월 28명이 남고 James 줄은 빈칸). */
      const ordOf = (mm)=>{ const i = months.indexOf(mm); if(i>=0) return i;
        return ((mm - months[0] + 12) % 12) >= 6 ? -1 : months.length; };   // 학기 앞 달(11/30 시작 등)은 -1, 학기 뒤는 끝 너머
      const sO = sg.startM==null ? null : ordOf(sg.startM), eO = eM==null ? null : ordOf(eM);
      months.forEach((m, mi)=>{
        // 시작 조건 : startM 이전이면 안 맡음. startM 달은 startD 부터(월초는 startD===1 일 때만)
        const begunAll   = (sO==null) || (mi >= sO);
        const begunStart = (sO==null) || (mi > sO) || (mi===sO && sg.startD<=1);
        // 끝 조건 : eM 이후면 안 맡음. eM 달은 eD 가 2일 이상일 때만 (앞부분을 맡음)
        const notEnded   = (eO==null) || (mi < eO) || (mi===eO && eD>1);
        if(begunAll && notEnded) ownAll.push(m);
        if(begunStart && notEnded) ownStart.push(m);
      });
      ownAll.forEach(m=> g.months.add(m));
      mark(g.notOwned,      months.filter(m=> !ownAll.includes(m)),   classRecs);
      mark(g.notOwnedStart, months.filter(m=> !ownStart.includes(m)), classRecs);

      // 담임이 바뀐 달 — 받은 달 / 넘긴 달 둘 다 노랗게
      /* 말풍선의 인원은 '변경일 그날 그 반에 실제로 있던 학생'이다(presentOn).
         예전엔 그 반의 이번 학기 기록 전부(classRecs.length)를 세서, 변경일 전에 이미 나간 학생과
         변경일 뒤에 나간 학생까지 들어갔다. 정원 15명 반이 '17명 인계받음'으로 적혔다
         (2026 가을 서수원 Mark — 9월에 퇴원한 2명이 섞여 있었다). 계산에는 안 쓰이는 글자일 뿐이다. */
      if(sg.date) markChange(g, sg.startM, `${sg.date} · ${segs[i-1].teacher} 선생님에게서 ${clsLabel} ${presentOn(classRecs, sg.date)}명 인계받음`);
      if(nx && nx.date) markChange(g, eM, `${nx.date} · ${nx.teacher} 선생님에게 ${clsLabel} ${presentOn(classRecs, nx.date)}명 넘김`);

      // 날짜 쪼갬 — 넘겨받은 달(뒷부분) / 넘겨준 달(앞부분)
      if(sg.startM!=null && sg.startD>1 && months.includes(sg.startM))
        g.splits.push({ className, month:sg.startM, cutDay:sg.startD, side:'after' });
      if(eM!=null && eD>1 && months.includes(eM))
        g.splits.push({ className, month:eM, cutDay:eD, side:'before' });
    });
  });

  // ── 반 이동(class_move) 반영: 이동 학생은 이전 반(담임)의 '월초 계산'엔 이동월까지 포함,
  //    새 반(담임)의 월초 계산엔 이동월+1부터 포함. 표의 신규/퇴원/전출입 컬럼엔 안 뜨고, 월초만 변동.
  //    (현재 재원 수/명단은 학생의 현재 반=새 반 기준 그대로 — recs는 안 건드리고 baseRecs만 조정)
  // ── 반 이동(class_move) 반영: 이동 학생은 이전 반(담임)의 '월초 계산'엔 이동월까지 포함,
  //    새 반(담임)의 월초 계산엔 이동월 다음 달부터 포함. 표의 신규/퇴원/전출입 컬럼엔 안 뜨고, 월초만 변동.
  //    (현재 재원 수/명단은 학생의 현재 반=새 반 기준 그대로 — recs는 안 건드리고 baseRecs만 조정)
  /* recsAt(월) 은 baseRecs 를 그때그때 읽는다 — applyClassMoves 가 baseRecs 를 갈아끼우기 때문에
     만들 때 한 번 복사해 두면 반이동 보정이 반영되지 않는다. */
  /* recsAt(월, 월초기준여부) — baseRecs 를 그때그때 읽는다. applyClassMoves 가 baseRecs 를
     갈아끼우기 때문에, 만들 때 한 번 복사해 두면 반이동 보정이 반영되지 않는다.
       atStart=false : 그 달에 하루라도 맡은 명단 → 신규·퇴원 칸
       atStart=true  : 그 달 1일에 맡고 있던 명단 → 월초 칸 */
  const withRecsAt = (g)=>{ g.recsAt = (m, atStart)=>{
    const map = atStart ? g.notOwnedStart : g.notOwned;
    const ex = map && map.get(m);
    return (ex && ex.size) ? g.baseRecs.filter(r=> !ex.has(r.studentId)) : g.baseRecs; }; return g; };
  const groups = [...groupMap.values()].map(g=> withRecsAt({ name:g.name, recs:g.recs, baseRecs:g.recs.slice(), activeMonths:g.months, splits:g.splits, currentRecs:g.currentRecs, moveEvents:[], notOwned:g.notOwned, notOwnedStart:g.notOwnedStart, changeMonths:g.changeMonths, changeNotes:g.changeNotes }));
  applyClassMoves(groups, branchId, semId, months, recs,
    info=>({ from:info.fromTeacher, to:info.toTeacher }),
    t=> withRecsAt({ name:t, recs:[], baseRecs:[], activeMonths:new Set(months), splits:[], currentRecs:[], moveEvents:[], notOwned:new Map(), notOwnedStart:new Map(), changeMonths:new Set(), changeNotes:new Map() }));
  return groups.sort((a,b)=> b.recs.length - a.recs.length);
}
/* moveEvents → monthlyClosing용 {out,in} 맵 (div: 'all'|'chess'|'ace') */
function movesFromEvents(events, div){
  const out=new Map(), inn=new Map();
  (events||[]).forEach(e=>{ if(div==='chess'&&!e.isChess) return; if(div==='ace'&&e.isChess) return;
    const M = e.dir==='out'?out:inn; M.set(e.month,(M.get(e.month)||0)+1); });
  return {out, in:inn};
}
/* 특정 달 월초 셀의 반이동 툴팁 텍스트 (div 필터) */
function moveNoteText(events, affMonth, div){
  const list=(events||[]).filter(e=> e.affMonth===affMonth && !(div==='chess'&&!e.isChess) && !(div==='ace'&&e.isChess));
  if(!list.length) return '';
  return list.map(e=> e.dir==='out' ? `${e.name}: ${e.from}→${e.to} 이동, 1명 차감` : `${e.name}: ${e.from}→${e.to} 이동, 1명 증가`).join(' / ');
}
/* '현재' 열 반이동 툴팁 — 학기 마지막 달 이동(affMonth 없음)은 현재 재원에 반영 */
function curMoveNoteText(events, div){
  const list=(events||[]).filter(e=> e.affMonth==null && !(div==='chess'&&!e.isChess) && !(div==='ace'&&e.isChess));
  if(!list.length) return '';
  return list.map(e=> e.dir==='out' ? `${e.name}: ${e.from}→${e.to} 이동, 1명 차감` : `${e.name}: ${e.from}→${e.to} 이동, 1명 증가`).join(' / ');
}

/* 일별 퇴원율 집계 — 월 선택 + 날짜별 표 */
function renderClosingDaily(branchId, headHtml){
  const semId = state.semId;
  const months = semesterMonths(semId);
  const month = state.closingMonth || months[0];
  const m = String(semId).match(/sem_(\d+)_/);
  let year = m ? parseInt(m[1],10) : new Date().getFullYear();
  // 겨울학기 1,2월은 다음 해
  if(month<=2 && months.includes(12)) year = year; // sem id의 연도가 이미 보정돼 있음
  const recs = recordsOf(branchId, semId);
  const data = dailyClosing(recs, year, month);

  const monthBtns = months.map(mo=>`<button class="sb-btn ${month===mo?'on':''}" onclick="setClosingMonth(${mo})">${mo}월</button>`).join('');

 const rows = data.rows.map(r=>{
    const wk = ['일','월','화','수','목','금','토'][new Date(year, month-1, r.d).getDay()];
    const wdCell = r.wdToday
      ? `<span style="color:var(--neg)">${r.wdToday}</span>${r.trToday?`<span style="color:var(--warn);font-size:11px"> +${r.trToday}전출</span>`:''}`
      : (r.trToday?`<span style="color:var(--warn);font-size:11px">${r.trToday}전출</span>`:'-');
return `<tr>
      <td class="cc">${month}/${r.d}</td>
      <td class="cc" style="color:var(--ink-3)">${wk}</td>
      <td class="num cc">${r.newToday||'-'}</td>
      <td class="num cc">${r.newAcc||'-'}</td>
      <td class="num cc" style="font-weight:700">${r.base}</td>
      <td class="num cc">${r.wdToday?`<span style="color:var(--neg)">${r.wdToday}</span>`:'-'}</td>
      <td class="num cc">${r.trToday?`<span style="color:var(--warn)">${r.trToday}</span>`:'-'}</td>
      <td class="num cc">${r.wdAcc||'-'}</td>
      <td class="num cc">${r.wdToday?`<span style="color:${r.rate>=2?'var(--neg)':'var(--ink-2)'}">${r.rate.toFixed(2)}%</span>`:'-'}</td>
    </tr>`;
  }).join('');

  const monthWd = data.rows.reduce((a,c)=>a+c.wdToday,0);
  const monthTr = data.rows.reduce((a,c)=>a+(c.trToday||0),0);
  const monthNew = data.rows.reduce((a,c)=>a+c.newToday,0);
  const monthRate = data.startCount>0 ? (monthWd/(data.startCount+monthNew)*100) : 0;
// 이달 전입 + CHESS/ACE 집계
  const monthTiRecs = recs.filter(r=> r.transferIn && enrollMonth(r)===month );
  const monthTi = monthTiRecs.length;
  const monthNewRecs = recs.filter(r=> (r.origin==='new'||r.origin==='return') && !r.transferIn && enrollMonth(r)===month );
  const monthWdRecs  = recs.filter(r=> withdrawMonth(r)===month && !r.transfer );
  const monthTrRecs  = recs.filter(r=> withdrawMonth(r)===month && r.transfer );
  const startRecs    = recs.filter(r=> presentAtMonthStart(r, month) );
  const endRecs      = recs.filter(r=> presentAtMonthStart(r, month+1) );
  let html = headHtml + `
    <div class="sort-bar" style="margin-bottom:14px">${monthBtns}</div>
<div class="kpi-row c6">
      ${kpiCard('월초 인원', data.startCount, {unit:'명', ca:countChessAce(startRecs)})}
      ${kpiCard('이달 신입(누계)', monthNew, {unit:'명', accent:true, ca:countChessAce(monthNewRecs)})}
      ${kpiCard('이달 전입(누계)', monthTi, {unit:'명', ca:countChessAce(monthTiRecs)})}
      ${kpiCard('이달 퇴원(누계)', monthWd, {unit:'명', ca:countChessAce(monthWdRecs)})}
      ${kpiCard('이달 전출(누계)', monthTr, {unit:'명', ca:countChessAce(monthTrRecs)})}
      ${kpiCard('말일 현원', data.endCount, {unit:'명', ca:countChessAce(endRecs)})}
    </div>
  <div class="table-wrap closing-wrap"><div class="table-scroll">
      <table class="rank-table closing-table">
        <thead><tr>
          <th class="cc">날짜</th><th class="cc">요일</th>
          <th class="cc">신입</th><th class="cc">신입누계</th><th class="cc">기준학생수</th>
          <th class="cc">퇴원</th><th class="cc">전출</th><th class="cc">퇴원누계</th><th class="cc">퇴원율</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div></div>
    <div style="margin-top:12px;font-size:12px;color:var(--ink-3)">
      기준학생수 = 그날 신입까지 더한 인원 · 퇴원율 = 그날 퇴원 ÷ 기준학생수 · 전출은 퇴원에서 제외됩니다.
    </div>`;
  el('content').innerHTML = html;
}
function setClosingTab(tab){ state.closingTab=tab; render(); }
function setClosingMonth(mo){ state.closingMonth=mo; render(); }

/* ============================================================================
   15. 분원 — 데이터관리 (엑셀 업로드 전용)
   ============================================================================ */
function renderDataManagement(){
  const branchId = session.branchId;
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:'데이터관리'}]);

  const recs = recordsOf(branchId, semId);
  const histCount = db.counselingHistories.filter(c=>c.branchId===branchId && c.semesterId===semId).length;

  const addBanner = state.addSemesterMode ? `
    <div class="panel" style="margin-bottom:14px;border-color:var(--brand-soft);background:var(--brand-soft)">
      <div style="display:flex;align-items:center;gap:10px;padding:2px 4px">
        <div style="font-size:20px">📋</div>
        <div>
          <div style="font-weight:800;color:var(--brand)">새 학기 명단 업로드 대기 중</div>
          <div style="font-size:13px;color:var(--ink-2);margin-top:2px">아래 <b>전체명단 업로드</b>에 엑셀을 올리면, 반 시작일을 읽어 학기가 자동으로 인식·추가됩니다.</div>
        </div>
      </div>
    </div>` : '';

  const lockBanner = state.migrationMode ? `
    <div class="panel" style="margin-bottom:14px;border-color:#f4c4a0;background:#fff6ee">
      <div style="display:flex;align-items:center;gap:10px;padding:2px 4px;flex-wrap:wrap">
        <div style="font-size:20px">🔓</div>
        <div style="flex:1;min-width:200px"><div style="font-weight:800;color:#c26a1f">지난 학기 잠금 해제됨</div>
          <div style="font-size:13px;color:var(--ink-2);margin-top:2px">이 세션 동안 지난 학기도 삭제·명단 덮어쓰기가 가능해요. <b>새로고침하면 다시 잠깁니다.</b></div></div>
        <button class="btn" onclick="relockPast()">다시 잠그기</button>
      </div>
    </div>` : (isPastSemester(semId) ? `
    <div class="panel" style="margin-bottom:14px;border-color:var(--line);background:var(--surface-2)">
      <div style="display:flex;align-items:center;gap:10px;padding:2px 4px;flex-wrap:wrap">
        <div style="font-size:20px">🔒</div>
        <div style="flex:1;min-width:200px"><div style="font-weight:800">지난 학기 (마감됨)</div>
          <div style="font-size:13px;color:var(--ink-2);margin-top:2px">실수 방지를 위해 <b>삭제·전체명단 덮어쓰기</b>가 잠겨 있어요.${canUnlockPast()?' 명단을 다시 올리려면 잠금을 풀어주세요.':' <b>잠금 해제는 서수원분원 엄윤경 대리 계정에서만</b> 가능합니다.'}</div></div>
        ${canUnlockPast()?`<button class="btn" style="background:#fff;color:#c26a1f;border:1px solid #f4c4a0" onclick="unlockPast()">🔓 지난 학기 잠금 해제</button>`:''}
      </div>
    </div>` : '');

  el('content').innerHTML = `
    ${addBanner}${lockBanner}
    <div class="page-head">
      <h2>데이터관리</h2>
      <div class="sub">${esc(b.name)} · ${esc(db.semesters.find(s=>s.id===semId).name)} · 전체명단 ${recs.length}명 · 상담이력 ${histCount}건</div>
    </div>
    <div class="dm-grid">
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--brand-soft);color:var(--brand)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15h6"/></svg>
          </div>
          <div><h3>전체명단 업로드</h3></div>
        </div>
        <div class="pd">학생 DB이자 학기별 반·담임 정보의 기준입니다. 정상 IMS에서 내려받은 전체명단 엑셀을 그대로 올리면 됩니다. 특이사항 열에 '신규생' 또는 '복학생'이 적힌 학생만 HC1·HC2 대상이 됩니다. 같은 학생을 다시 올리면 최신 반·담임 정보로 갱신됩니다.</div>
        <div class="dropzone" id="rosterZone">
          <div class="dz-i">＋</div>
          <div class="dz-t">엑셀 파일을 끌어다 놓거나 클릭</div>
          <div class="dz-s">.xlsx · .xls · .csv</div>
        </div>
        <input type="file" id="rosterFile" accept=".xlsx,.xls,.csv" hidden>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--pos-soft);color:var(--pos)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>
          </div>
          <div><h3>신규생 일괄업로드</h3></div>
        </div>
        <div class="pd">학기 중 새로 온 학생만 추가합니다. <b>기존 명단은 그대로 두고 이 학생들만 '신규(HC 대상)'로 현재 학기에 추가</b>돼요. <b>전입생은 '전입여부' 열에 온 분원명(예: 서수원)만 적으면</b> 전입으로 처리되고 그 분원이 출신분원으로 자동 매칭됩니다. 일반 신규생은 그 칸을 비워두세요. 반시작일이 비어 있으면 오늘 날짜로 넣습니다.</div>
        <div style="margin-bottom:10px"><button class="btn" onclick="downloadNewTemplate()" style="height:34px;font-size:12.5px">엑셀 양식 다운로드</button></div>
        <div class="dropzone" id="newStuZone"><div class="dz-i">＋</div><div class="dz-t">신규생 엑셀을 끌어다 놓거나 클릭</div><div class="dz-s">.xlsx · .xls · .csv</div></div>
        <input type="file" id="newStuFile" accept=".xlsx,.xls,.csv" hidden>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--neg-soft);color:var(--neg)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/></svg>
          </div>
          <div><h3>퇴원생 일괄업로드</h3></div>
        </div>
        <div class="pd">여러 명을 한 번에 퇴원 처리합니다. <b>회원코드(없으면 이름)로 이 분원·학기 명단에서 찾아 퇴원 처리</b>해요. 이미 퇴원 상태면 건너뛰고, 단건 퇴원과 똑같이 이력도 남겨 통계·되돌리기가 보존됩니다.</div>
        <div style="margin-bottom:10px"><button class="btn" onclick="downloadWithdrawTemplate()" style="height:34px;font-size:12.5px">엑셀 양식 다운로드</button></div>
        <div class="dropzone" id="wdZone"><div class="dz-i">－</div><div class="dz-t">퇴원생 엑셀을 끌어다 놓거나 클릭</div><div class="dz-s">.xlsx · .xls · .csv</div></div>
        <input type="file" id="wdFile" accept=".xlsx,.xls,.csv" hidden>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--pos-soft);color:var(--pos)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
          </div>
          <div><h3>상담이력 업로드</h3></div>
        </div>
        <div class="pd"><b>매달 누적 추가됩니다.</b> 새 파일을 올려도 기존 이력을 덮어쓰지 않고 쌓입니다. 같은 상담은 자동으로 중복 제외됩니다. 분류가 '상담'인 건만 반영하고, 내용의 [HC1]~[MC3] 태그로 완료 단계를 판정합니다.</div>
        <div class="dropzone" id="historyZone">
          <div class="dz-i">＋</div>
          <div class="dz-t">엑셀 파일을 끌어다 놓거나 클릭</div>
          <div class="dz-s">.xlsx · .xls · .csv · 누적 추가</div>
        </div>
        <input type="file" id="historyFile" accept=".xlsx,.xls,.csv" hidden>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><div class="pi" style="background:var(--brand-soft);color:var(--brand)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-7l-2-2H5a2 2 0 0 0-2 2zM12 11v6M9 14h6"/></svg></div>
        <div><h3>전체명단 업로드 내역</h3></div></div>
      <div class="pd">잘못 올린 전체명단 엑셀을 <b>업로드 단위로 삭제</b>합니다. 잘못된 파일(예: 상담이력 파일)을 전체명단에 올렸을 때 그 업로드만 골라 삭제하면 <b>그 전 상태(이전 업로드까지)만 남습니다.</b> 삭제하면 <b>그 업로드로 새로 추가된 학생·반배정은 제거</b>되고, <b>덮어써진 기존 학생의 반·담임은 원래대로 복구</b>됩니다.</div>
      ${renderRosterBatches(branchId, semId)}
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><div class="pi" style="background:var(--pos-soft);color:var(--pos)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></div>
        <div><h3>상담이력 업로드 내역</h3></div></div>
      <div class="pd">업로드한 묶음별로 되돌릴 수 있습니다. 잘못 올린 묶음만 골라 삭제하면 그때 추가된 상담만 사라지고, 다른 업로드는 그대로 남습니다.</div>
      ${renderHistoryBatches(branchId, semId)}
    </div>

    <div class="panel" style="margin-top:16px;border-color:var(--neg-soft)">
      <div class="panel-head"><div class="pi" style="background:var(--neg-soft);color:var(--neg)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></div>
        <div><h3>데이터 비우기</h3></div></div>
      <div class="pd">필요한 것만 골라서 비울 수 있습니다. 전체명단과 상담이력은 따로 지워집니다. 아래 '상담이력 업로드 내역'에서 잘못 올린 묶음만 골라 지울 수도 있습니다.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">
        <button class="btn" style="border-color:var(--neg-soft);color:var(--neg)" onclick="confirmClearHistory()">상담이력 전체 삭제</button>
        <button class="btn" style="border-color:var(--neg-soft);color:var(--neg)" onclick="confirmClearRoster()">전체명단 삭제</button>
      </div>
      <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line-2)">
        <div style="font-size:13px;font-weight:700;margin-bottom:4px">학생 개별 삭제</div>
        <div class="pd" style="margin-bottom:8px">특정 학생만 명단에서 제거합니다. 이름이나 회원코드로 검색해서 고르세요. (해당 학생의 상담이력도 함께 삭제됩니다)</div>
        <input id="delSearch" placeholder="예: 김태양" autocomplete="off" oninput="renderDelResults()" style="width:100%;height:44px;padding:0 14px;border:2px solid #6B4FD8;border-radius:var(--radius-sm);background:#F7F4FF;font-weight:700;box-shadow:0 3px 12px #6b4fd830">
        <div id="delResults" class="wd-results" style="margin-top:8px"></div>
      </div>
    </div>`;

  wireDropzone('rosterZone','rosterFile', f=> importRoster(f, branchId, semId));
  wireDropzone('newStuZone','newStuFile', f=> importRoster(f, branchId, semId, {forceNew:true}));
  wireDropzone('wdZone','wdFile', f=> openConfirm('퇴원생 일괄 업로드 확인', `「${f.name}」\n이 파일의 학생들을 퇴원 처리합니다.\n계속할까요?`, ()=>{ closeModal(); importWithdrawals(f, branchId, semId); }, {yesLabel:'퇴원 처리', danger:false}));
  wireDropzone('historyZone','historyFile', f=> openConfirm('상담이력 업로드 확인', `「${f.name}」\n상담이력을 누적으로 추가합니다. (중복은 자동 제외)\n계속할까요?`, ()=>{ closeModal(); importHistory(f, branchId, semId); }, {yesLabel:'업로드', danger:false}));
}

/* 상담이력 업로드 묶음 목록 (최신순). 각 묶음에 현재 남아있는 건수 표시 + 삭제 */
function renderHistoryBatches(branchId, semId){
  const batches = (db.uploadBatches||[])
    .filter(x=>x.kind==='history' && x.branchId===branchId && x.semesterId===semId)
    .sort((a,b)=> (b.uploadedAt||'').localeCompare(a.uploadedAt||''));
  if(batches.length===0){
    return `<div style="padding:14px 2px;color:var(--ink-3);font-size:12.5px">아직 업로드한 상담이력이 없습니다.</div>`;
  }
  // 오래된 것이 1번이 되도록 번호 매김
  const order = new Map();
  [...batches].reverse().forEach((x,i)=> order.set(x.id, i+1));
  return `<div class="batch-list">` + batches.map(x=>{
    const live = db.counselingHistories.filter(c=>c.batchId===x.id).length;
    return `<div class="batch-item">
      <div class="batch-no">${order.get(x.id)}</div>
      <div class="batch-main">
        <div class="batch-name">${esc(x.fileName)}</div>
        <div class="batch-meta">${esc(x.uploadedAt||'')} · 현재 ${live}건 남음 (업로드 시 추가 ${x.added}, 중복 ${x.dup})</div>
      </div>
      <button class="btn sm" style="border-color:var(--neg-soft);color:var(--neg)"
        onclick="confirmDeleteBatch('${x.id}')">이 업로드 삭제</button>
    </div>`;
  }).join('') + `</div>`;
}

/* 특정 업로드 묶음만 삭제 — 그 batchId의 상담만 제거 */
function confirmDeleteBatch(batchId){
  if(isPastSemester(state.semId)){ lockedPastToast(); return; }
  const x = (db.uploadBatches||[]).find(b=>b.id===batchId);
  if(!x) return;
  const live = db.counselingHistories.filter(c=>c.batchId===batchId).length;
  openConfirm('이 업로드만 삭제',
    `${x.fileName} (${x.uploadedAt})\n이 업로드로 추가된 상담 ${live}건이 삭제됩니다. 다른 업로드 묶음은 그대로 유지됩니다.`,
    ()=>{
      db.counselingHistories = db.counselingHistories.filter(c=>c.batchId!==batchId);
      db.uploadBatches = db.uploadBatches.filter(b=>b.id!==batchId);
      saveDB(); closeModal(); toast(`${live}건 삭제 완료`,'ok'); render();
    });
}

/* 전체명단 업로드 묶음 목록 (최신순) — 되돌리기 버튼 */
function renderRosterBatches(branchId, semId){
  const batches = (db.uploadBatches||[])
    .filter(x=>x.kind==='roster' && x.branchId===branchId && x.semesterId===semId)
    .sort((a,b)=> (b.uploadedAt||'').localeCompare(a.uploadedAt||''));
  if(batches.length===0){
    return `<div style="padding:14px 2px;color:var(--ink-3);font-size:12.5px">아직 이 학기 전체명단 업로드 기록이 없습니다. (이 기능 적용 후 올린 파일부터 되돌릴 수 있어요)</div>`;
  }
  const order = new Map();
  [...batches].reverse().forEach((x,i)=> order.set(x.id, i+1));
  return `<div class="batch-list">` + batches.map((x,i)=>{
    const p = x.payload||{};
    const newCnt = (p.addedRecIds||[]).length;
    const updCnt = (p.updatedRecs||[]).length;
    const latest = (i===0);   // 가장 최근 업로드만 강조
    return `<div class="batch-item"${latest?' style="border-color:var(--brand-soft);background:var(--brand-soft)"':''}>
      <div class="batch-no">${order.get(x.id)}</div>
      <div class="batch-main">
        <div class="batch-name">${esc(x.fileName)}${latest?' <span style="font-size:11px;color:var(--brand);font-weight:800">· 최근</span>':''}</div>
        <div class="batch-meta">${esc(x.uploadedAt||'')} · 새로 추가 ${newCnt}명, 덮어쓴 기존 ${updCnt}명</div>
      </div>
      <button class="btn sm" style="border-color:var(--neg-soft);color:var(--neg)"
        onclick="confirmDeleteRosterBatch('${x.id}')">이 업로드 삭제</button>
    </div>`;
  }).join('') + `</div>`;
}

/* 특정 전체명단 업로드 되돌리기 — 그 업로드가 추가한 것 삭제 + 덮어쓴 것 원상복구 */
function confirmDeleteRosterBatch(batchId){
  if(isPastSemester(state.semId)){ lockedPastToast(); return; }
  const x = (db.uploadBatches||[]).find(b=>b.id===batchId);
  if(!x){ return; }
  const p = x.payload||{};
  const addRecs = new Set(p.addedRecIds||[]);
  const addMvs  = new Set(p.addedMvIds||[]);
  const addStus = new Set(p.addedStuIds||[]);
  const updRecs = p.updatedRecs||[];
  const newCnt = addRecs.size, updCnt = updRecs.length;
  openConfirm('이 업로드 삭제',
    `${x.fileName} (${x.uploadedAt})\n\n이 업로드만 삭제하고 그 전 상태(이전 업로드까지)로 되돌립니다.\n· 이 업로드로 새로 추가된 학생·반배정 ${newCnt}명 → 삭제\n· 이 업로드가 덮어쓴 기존 학생 ${updCnt}명 → 업로드 직전 반·담임으로 복구\n\n이 업로드 이후에 손댄 다른 변경(반이동·퇴원 등)이 있으면 함께 되돌아갈 수 있으니, 방금 잘못 올렸을 때 바로 쓰는 걸 권장합니다.`,
    ()=>{
      // 1) 덮어써진 기존 레코드 원상복구
      let restored=0;
      updRecs.forEach(before=>{
        const rec = db.semesterRecords.find(r=>r.id===before.id);
        if(rec){ Object.keys(rec).forEach(k=>{ if(!(k in before)) delete rec[k]; }); Object.assign(rec, before); restored++; }
      });
      // 2) 이 업로드가 추가한 레코드 삭제
      db.semesterRecords = db.semesterRecords.filter(r=>!addRecs.has(r.id));
      // 3) 이 업로드가 남긴 이동이력(신규/복귀) 삭제
      db.studentMovements = db.studentMovements.filter(m=>!addMvs.has(m.id));
      // 4) 이 업로드가 처음 만든 학생 중, 이제 '어디에서도' 참조되지 않는 학생만 삭제.
      //    ★ 세미스터 레코드뿐 아니라 상담이력·이동이력·면제 참조도 확인한다.
      //    (상담이 붙은 학생을 지워버리면 상담이 고아가 되고, 재업로드 시 같은 코드로
      //     새 id가 생겨 상담이 옛 id에 끊긴 채 남는 버그를 방지)
      let stuDel=0;
      if(addStus.size){
        const refRec = new Set(db.semesterRecords.map(r=>r.studentId));
        const refCns = new Set((db.counselingHistories||[]).map(c=>c.studentId));
        const refMov = new Set((db.studentMovements||[]).map(m=>m.studentId));
        const refExm = new Set((db.mcExemptions||[]).map(e=>e.studentId));
        db.students = db.students.filter(s=>{
          const referenced = refRec.has(s.id) || refCns.has(s.id) || refMov.has(s.id) || refExm.has(s.id);
          if(addStus.has(s.id) && !referenced){ stuDel++; return false; }
          return true;
        });
      }
      // 5) 묶음 제거
      db.uploadBatches = db.uploadBatches.filter(b=>b.id!==batchId);
      saveDB(); closeModal();
      toast(`삭제 완료 · 추가 ${newCnt}명 삭제, 기존 ${restored}명 복구`,'ok');
      render();
    }, {yesLabel:'삭제', danger:true});
}

/* 상담이력 전체 삭제 (전체명단은 유지) */
function confirmClearHistory(){
  const branchId=session.branchId, semId=state.semId;
  const cnt = db.counselingHistories.filter(c=>c.branchId===branchId && c.semesterId===semId).length;
  openConfirm('상담이력 전체 삭제',
    `이 분원·학기의 상담이력 ${cnt}건이 모두 삭제됩니다. 전체명단(학생·반·담임)은 그대로 유지됩니다.`,
    ()=>{
      db.counselingHistories = db.counselingHistories.filter(c=>!(c.branchId===branchId && c.semesterId===semId));
      db.uploadBatches = (db.uploadBatches||[]).filter(x=>!(x.kind==='history' && x.branchId===branchId && x.semesterId===semId));
      saveDB(); closeModal(); toast('상담이력 삭제 완료','ok'); render();
    });
}

/* 학생 개별 삭제 — 검색 결과 렌더 */
function renderDelResults(){
  const branchId=session.branchId, semId=state.semId;
  const q=(el('delSearch').value||'').trim().toLowerCase();
  const box=el('delResults');
  if(!q){ box.innerHTML=''; return; }
  const matches = recordsOf(branchId, semId).filter(r=>{
    const s=getStudent(r.studentId); if(!s) return false;
    return s.name.toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q);
  }).sort((a,b)=>{
    const sa=getStudent(a.studentId), sb=getStudent(b.studentId);
    return (sa?sa.name:'').localeCompare(sb?sb.name:'','ko');
  });
  if(matches.length===0){ box.innerHTML=`<div class="wd-empty">검색 결과가 없습니다</div>`; return; }
  box.innerHTML = matches.slice(0,30).map(r=>{
    const s=getStudent(r.studentId);
    const st = r.status==='withdraw' ? '<span class="status-badge withdraw">퇴원</span>' : '';
    return `<div class="wd-item" onclick="confirmDeleteOneStudent('${r.id}')">
      <div class="wd-main"><span class="wd-name">${esc(s.name)}</span><span class="code-chip">${esc(s.code)}</span> ${st}</div>
      <div class="wd-meta">${esc(r.classLabel||r.className)} · ${esc(r.teacher)} 담임</div>
    </div>`;
  }).join('');
}
function confirmDeleteOneStudent(recId){
  if(isPastSemester(state.semId)){ lockedPastToast(); return; }
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);
  const histCnt = db.counselingHistories.filter(c=>c.studentId===rec.studentId && c.branchId===rec.branchId && c.semesterId===rec.semesterId).length;
  openConfirm('학생 삭제',
    `${s.name} (${s.code}) · ${rec.classLabel||rec.className}\n이 학생의 명단 기록${histCnt?`과 상담이력 ${histCnt}건`:''}이 삭제됩니다. 되돌릴 수 없습니다.`,
    ()=>{
      db.semesterRecords = db.semesterRecords.filter(r=>r.id!==recId);
      db.counselingHistories = db.counselingHistories.filter(c=>!(c.studentId===rec.studentId && c.branchId===rec.branchId && c.semesterId===rec.semesterId));
      db.studentMovements = (db.studentMovements||[]).filter(m=>!(m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId));
      saveDB(); closeModal(); toast(`${s.name} 삭제 완료`,'ok'); render();
    });
}

/* 전체명단 삭제 (상담이력은 유지) */
function confirmClearRoster(){
  const branchId=session.branchId, semId=state.semId;
  if(isPastSemester(semId)){ lockedPastToast(); return; }
  const cnt = recordsOf(branchId, semId).length;
  openConfirm('전체명단 삭제',
    `이 분원·학기의 학생 명단 ${cnt}명이 삭제됩니다. 상담이력 기록 자체는 남지만, 명단이 없으면 상담률은 계산되지 않습니다. 보통은 새 명단을 다시 업로드하기 직전에만 사용하세요.`,
    ()=>{
      db.semesterRecords = db.semesterRecords.filter(r=>!(r.branchId===branchId && r.semesterId===semId));
      db.studentMovements = (db.studentMovements||[]).filter(m=>!(m.branchId===branchId && m.semesterId===semId));
      saveDB(); closeModal(); toast('전체명단 삭제 완료','ok'); render();
    });
}

/* ============================================================================
   15-2. 분원 — 학생관리 (신규생 추가 / 퇴원 처리 / 이동 이력)
   ============================================================================ */
function renderStudentManagement(){
  const branchId = stuMgmtBranchId();
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:'학생관리'}]);
  const brSel = session.role==='admin' ? '<span style="font-size:12.5px;font-weight:800;color:var(--ink-3);margin-right:6px">분원</span><select onchange="stuMgmtSetBranch(this.value)" style="font:inherit;font-weight:700;font-size:13px;border:1px solid var(--line);border-radius:9px;padding:6px 10px;background:#fff;cursor:pointer">'+db.branches.map(x=>'<option value="'+x.id+'" '+(x.id===branchId?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>' : '';

  const recs = recordsOf(branchId, semId);
  const movements = db.studentMovements
    .filter(m=>m.branchId===branchId && m.semesterId===semId)
    .sort((a,b)=> (b.date||'').localeCompare(a.date||''));

  // 기존 반 목록 (className 고유값 기준, 담임도 함께). 드롭다운 선택용.
  const classMap = new Map();
  activeRecordsOf(branchId, semId).forEach(r=>{
    if(!classMap.has(r.className)){
      classMap.set(r.className, { className:r.className, label:r.classLabel||classLabel(r.className)||r.className, teacher:r.teacher });
    }
  });
  const classList = [...classMap.values()].sort((a,b)=> a.label.localeCompare(b.label,'ko'));

  el('content').innerHTML = `
    <div class="page-head" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <div><h2>학생관리</h2>
      <div class="sub">${esc(b.name)} · ${esc(db.semesters.find(s=>s.id===semId).name)} · 신규생 추가와 퇴원 처리를 합니다</div></div>
      <div style="flex:1"></div>
      ${brSel}
    </div>

    ${stuSearchPanelHTML()}

    <div class="dm-grid">
      <!-- ===== 왼쪽 위: 신규생 추가 ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--brand-soft);color:var(--brand)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M19 8v6M22 11h-6"/></svg>
          </div>
          <div><h3>신규생 추가</h3></div>
        </div>
        <div class="pd">학기 중 입학한 학생을 수동 등록합니다. 신규생은 HC1·HC2 대상이며, MC는 입학일 기준으로 그 달부터의 회차만 대상이 됩니다. (예: 여름학기 7월 입학 → MC1 제외, MC2·MC3 대상)</div>
        <div class="form-row">
          <div class="field"><label>학생명</label><input id="nsName" placeholder="이름" oninput="onNsInput()"></div>
          <div class="field"><label>회원코드</label><input id="nsCode" placeholder="코드"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>학교</label><input id="nsSchool" placeholder="학교" oninput="onNsInput()"></div>
          <div class="field"><label>학년</label>
            <select id="nsGrade" onchange="onNsInput()">
              <option value="">학년 선택…</option>
              <option value="초등1">초등1</option>
              <option value="초등2">초등2</option>
              <option value="초등3">초등3</option>
              <option value="초등4">초등4</option>
              <option value="초등5">초등5</option>
              <option value="초등6">초등6</option>
              <option value="중등1">중등1</option>
              <option value="중등2">중등2</option>
              <option value="중등3">중등3</option>
            </select>
          </div>
        </div>
<div class="form-row">
          <div class="field full"><label>반 선택 (검색 가능 · 비워두면 '미배정'으로 등록 → 전체명단 올릴 때 실제 반으로 자동 배정)</label>
            <input id="nsClassSearch" placeholder="반 검색… (예: PA2, 월수금, 담임명)" autocomplete="off"
              oninput="renderNsClassResults()" onfocus="renderNsClassResults()">
            <div id="nsClassResults" class="wd-results" style="display:none"></div>
            <div id="nsClassPicked" class="wd-picked" style="display:none"></div>
            <select id="nsClassSelect" style="display:none">
              <option value="">기존 반에서 선택…</option>
              ${classList.map(c=>`<option value="${esc(c.className)}" data-teacher="${esc(c.teacher)}">${esc(c.label)} · ${esc(c.teacher)}</option>`).join('')}
              <option value="__new__">+ 새 반 직접 입력</option>
            </select>
          </div>
        </div>
        <div class="form-row" id="nsNewClassRow" style="display:none">
          <div class="field"><label>새 반명 (엑셀과 동일하게)</label><input id="nsClass" placeholder="예: [DSC2]SU1/MWF/DSC2/H" oninput="onNsInput()"></div>
          <div class="field"><label>담임명</label><input id="nsTeacher" placeholder="담임" oninput="onNsInput()"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>입학일 (등원일)</label><input id="nsDate" type="date" oninput="onNsInput()"></div>
          <div class="field"><label>메모 (선택)</label><input id="nsMemo" placeholder="예: 운정1에서 전입"></div>
        </div>
        <label class="wd-transfer" style="margin-bottom:10px"><input type="checkbox" id="nsTransferIn" onchange="document.getElementById('nsTransferFromRow').style.display=this.checked?'flex':'none'"> <span>전입 (다른 분원에서 옴) — 신규생과 분리 집계</span></label>
        <div class="form-row" id="nsTransferFromRow" style="display:none">
          <div class="field full"><label>어느 분원에서 왔나요?</label>
            <select id="nsTransferFrom">
              <option value="">전 분원 선택…</option>
              ${db.branches.filter(x=>x.id!==branchId).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <button class="btn primary" style="width:100%" onclick="addNewStudent()">신규생 등록</button>
      </div>

      <!-- ===== 오른쪽 위: 신규생 문자 ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--brand-soft);color:var(--brand)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div><h3>신규생 안내 문자</h3></div>
        </div>
        <div class="pd">왼쪽에서 신규생 정보를 입력하면 문자가 실시간으로 채워집니다. 탭을 골라 복사하세요. 입력값은 저장되지 않습니다.</div>
        <div id="msgCardBody"></div>
      </div>

      <!-- ===== 왼쪽 아래: 퇴원 처리 ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--neg-soft);color:var(--neg)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M17 11h6"/></svg>
          </div>
          <div><h3>퇴원 처리</h3></div>
        </div>
        <div class="pd">학생 상태를 재원→퇴원으로 변경합니다. 현재 재원생 수에서 제외되지만 과거 데이터와 상담이력은 보존됩니다.</div>
        <div class="field full" style="margin-bottom:8px">
          <label>학생 검색 (이름 또는 회원코드)</label>
          <input id="wdSearch" placeholder="예: 김태양" autocomplete="off" oninput="renderWdResults()">
        </div>
        <div id="wdResults" class="wd-results"></div>
        <input type="hidden" id="wdSelect" value="">
        <div id="wdPicked" class="wd-picked" style="display:none"></div>
        <div class="form-row" style="margin:10px 0">
          <div class="field"><label>퇴원일</label><input id="wdDate" type="date" value="${today()}"></div>
          <div class="field" id="wdReasonField">
        <label>퇴원 사유</label>
        <select id="wdReason" onchange="toggleWdReason()">
          <option value="">선택하세요</option>
          ${wdReasonOptions('')}
        </select>
      </div>
      <div class="field full"><label>메모 (선택)</label><input id="wdMemo" placeholder="상세 내용을 적어주세요"></div>
        </div>
<label class="wd-transfer"><input type="checkbox" id="wdTransfer" onchange="document.getElementById('wdTransferToRow').style.display=this.checked?'flex':'none'; toggleWdReason()"> <span>전출 (다른 분원으로 이동) — 퇴원율에 반영하지 않음</span></label>
        <div class="form-row" id="wdTransferToRow" style="display:none;margin-top:8px">
          <div class="field full"><label>어느 분원으로 가나요? (본사 전입 대조용)</label>
            <select id="wdTransferTo">
              <option value="">전출 분원 선택…</option>
              ${db.branches.filter(x=>x.id!==branchId).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <button class="btn" style="width:100%;border-color:var(--neg-soft);color:var(--neg)" onclick="withdrawStudent()">퇴원 처리</button>
      </div>

      <!-- ===== 오른쪽 아래: 퇴원생 상태 변경 ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--warn-soft);color:var(--warn)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/></svg>
          </div>
          <div><h3>퇴원생 상태 변경</h3></div>
        </div>
        <div class="pd" style="margin-bottom:10px">이미 퇴원·전출 처리한 학생의 상태를 바꿉니다. 아래 두 버튼은 <b>쓰는 상황이 다르니</b> 헷갈리지 않게 골라주세요.</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
          <div style="display:flex;gap:9px;align-items:flex-start;padding:10px 12px;border:1px solid var(--pos);border-radius:9px;background:var(--pos-soft)">
            <span style="flex-shrink:0;font-size:11.5px;font-weight:700;color:var(--pos);border:1px solid var(--pos);border-radius:6px;padding:2px 8px;background:var(--surface);white-space:nowrap">재원 복귀</span>
            <span style="font-size:12.5px;color:var(--ink-2);line-height:1.5"><b>잘못 퇴원시켰을 때</b> — 원래 안 나갔는데 실수로 처리한 경우. 퇴원 기록을 <b>삭제</b>하고 없던 일로 되돌립니다. <span style="color:var(--ink-3)">(통계에 퇴원·복귀 안 잡힘)</span></span>
          </div>
          <div style="display:flex;gap:9px;align-items:flex-start;padding:10px 12px;border:1px solid var(--warn);border-radius:9px;background:var(--warn-soft)">
            <span style="flex-shrink:0;font-size:11.5px;font-weight:700;color:var(--warn);border:1px solid var(--warn);border-radius:6px;padding:2px 8px;background:var(--surface);white-space:nowrap">재입회(복귀)</span>
            <span style="font-size:12.5px;color:var(--ink-2);line-height:1.5"><b>진짜 나갔다 다시 왔을 때</b> — 실제 퇴원 후 재등원한 경우. 퇴원 기록은 <b>남기고</b> 복귀를 추가합니다. <span style="color:var(--ink-3)">(마감표에 퇴원·복귀 둘 다 잡힘)</span></span>
          </div>
        </div>
        <div class="field full" style="margin-bottom:8px">
          <label>퇴원·전출 학생 검색 (이름 또는 회원코드)</label>
          <input id="wcSearch" placeholder="예: 김태양" autocomplete="off" oninput="renderWcResults()">
        </div>
        <div id="wcResults" class="wd-results"></div>
      </div>
    </div>

    <div class="dm-grid" style="margin-top:16px">
      <!-- ===== 왼쪽: 재원생 정보수정 (반 이동) ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--brand-soft);color:var(--brand)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3"/></svg>
          </div>
          <div><h3>재원생 정보수정 (반 이동)</h3></div>
        </div>
        <div class="pd">학생을 검색해서 이름·회원코드·학교·학년을 고치거나, 다른 반으로 옮깁니다. 반 이동은 <b>이동일 다음 달 월초</b>부터 새 반 담임 실적으로 반영되고, 상담(MC) 기록도 학생을 따라갑니다.</div>
        <div class="field full" style="margin-bottom:8px">
          <label>학생 검색 (이름 또는 회원코드)</label>
          <input id="siSearch" placeholder="예: 김태양" autocomplete="off" oninput="renderSiResults()">
        </div>
        <div id="siResults" class="wd-results"></div>
        <div id="siPicked"></div>
      </div>

      <!-- ===== 오른쪽: 담임 변경 ===== -->
      <div class="panel">
        <div class="panel-head">
          <div class="pi" style="background:var(--warn-soft);color:var(--warn)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11l-3 3-3-3"/></svg>
          </div>
          <div><h3>담임 변경</h3></div>
        </div>
        <div class="pd">반의 담임이 중간에 바뀐 경우 등록합니다. <b>변경일 이후</b>의 인원·퇴원은 새 담임 실적으로, 그 전은 이전 담임 실적으로 인원마감표에 반영됩니다.</div>
        <div class="form-row">
          <div class="field full"><label>반 선택</label>
            <select id="tcClass" onchange="onTcClassChange()">
              <option value="">반을 선택하세요…</option>
              ${classList.map(c=>`<option value="${esc(c.className)}" data-teacher="${esc(c.teacher)}">${esc(c.label)} · 현재담임 ${esc(c.teacher)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="field"><label>이전 담임 (수정 가능)</label><input id="tcFrom" placeholder="반 선택 시 자동 · 필요하면 직접 수정"></div>
          <div class="field"><label>새 담임</label><input id="tcTo" placeholder="새 담임명"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>변경일 (새 담임 수업 시작일 · 오늘 이후면 그날부터 적용)</label><input id="tcDate" type="date" value="${today()}"></div>
        </div>
        <button class="btn primary" style="width:100%" onclick="changeTeacher()">담임 변경 등록</button>
        ${(()=>{
          const changes = (db.teacherChanges||[]).filter(c=>c.branchId===branchId && c.semesterId===semId)
            .sort((a,b)=>(b.date||'').localeCompare(a.date||''));
          if(!changes.length) return '';
          return `<div style="margin-top:16px"><div style="font-size:12px;font-weight:700;color:var(--ink-2);margin-bottom:8px">변경 이력</div>
            ${changes.map(c=>{
              const cls = classMap.get(c.className);
              const label = cls?cls.label:c.className;
              return `<div class="tc-hist">
                <span>${esc(label)}</span>
                <span class="tc-flow">${esc(c.fromTeacher)} → <b>${esc(c.toTeacher)}</b></span>
                <span class="tc-date num">${esc(c.date)}${c.date>kstToday()?' <b style="color:var(--warn)">예약</b>':''}</span>
                <button class="tc-del" onclick="deleteTeacherChange('${c.id}')">변경 취소</button>
              </div>`;
            }).join('')}
          </div>`;
        })()}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><div class="pi" style="background:var(--brand-soft);color:var(--brand)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></div>
        <div><h3>수동 등록 학생 관리</h3></div></div>
      <div class="pd">학생관리에서 직접 추가한 신규생입니다. 잘못 입력한 이름·반·담임·입학일을 수정하거나 삭제할 수 있습니다.</div>
      ${renderManualStudents(branchId, semId)}
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><div class="pi" style="background:var(--surface-2);color:var(--ink-3)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg></div>
        <div><h3>학생 이동 이력</h3></div></div>
      <div class="log-list">
        ${movements.length ? movements.map(m=>{
          const s=getStudent(m.studentId);
          const label={new:'신규 등록',withdraw:'퇴원',return:'복귀',classChange:'반 이동'}[m.type]||m.type;
          const color={new:'var(--brand)',withdraw:'var(--neg)',return:'var(--warn)',classChange:'var(--ink-2)'}[m.type];
          return `<div class="log-item"><span class="lt">${esc(m.date||'')}</span>
            <span class="lb"><b style="color:${color}">${label}</b> · ${esc(s?s.name:'?')} ${m.memo?'· '+esc(m.memo):''}</span></div>`;
        }).join('') : '<div style="padding:14px;color:var(--ink-3);font-size:12.5px">이동 이력이 없습니다.</div>'}
      </div>
    </div>`;

  // 반 선택 드롭다운: '새 반 직접 입력' 고르면 입력칸 표시 + 문자 실시간 갱신
  const csel = el('nsClassSelect');
  if(csel){
    csel.onchange = ()=>{
      el('nsNewClassRow').style.display = csel.value==='__new__' ? 'flex' : 'none';
      renderMsgCard();  // 반 바뀌면 레벨·교재·담임 자동 반영 위해 카드 다시 그림
    };
  }
// 반 검색 결과 박스: 바깥 클릭 시 닫기
  document.addEventListener('click', (e)=>{
    const wrap = el('nsClassResults');
    const search = el('nsClassSearch');
    if(!wrap || !search) return;
    if(e.target!==search && !wrap.contains(e.target)) wrap.style.display='none';
  });
  // 문자 카드 최초 렌더
  renderMsgCard();
  // 현 재원생 검색 (입력했을 때만 결과 표시)
  state.stuSearchBranch = branchId;
  renderStuSearch();
}

/* 재사용 가능한 '현 재원생 검색' 위젯 HTML — 여러 화면에 동일 id로 삽입(한 번에 한 화면만 렌더되므로 안전) */
function stuSearchPanelHTML(){
  return `<div class="panel" style="margin-bottom:16px">
    <div class="panel-head">
      <div class="pi" style="background:var(--brand-soft);color:var(--brand)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
      </div>
      <div><h3>현 재원생 검색</h3></div>
    </div>
    <input id="stuSearch" placeholder="이름·회원코드·학교·반·담임 검색 (예: 월수금 PA2)" autocomplete="off" oninput="renderStuSearch()"
      style="width:100%;height:44px;padding:0 14px;border:2px solid #6B4FD8;border-radius:var(--radius-sm);background:#F7F4FF;font-weight:700;box-shadow:0 3px 12px #6b4fd830">
    <div id="stuSearchResults" style="margin-top:10px"></div>
  </div>`;
}
/* 현 재원생 검색 결과의 이름을 누르면 그 학생의 DT·AT·내신모의고사 전 학기 기록 창을 연다(exam-history.js) */
let _stuSearchShown = [];
function stuSearchExam(i){
  const x=_stuSearchShown[i]; if(!x || typeof ExamHistory==='undefined') return;
  const b=getBranch(x.r.branchId);
  ExamHistory.open({ code:x.s.code, name:x.s.name, school:x.s.school, grade:x.s.grade, branchName:b?b.name:'',
    className:classLabel(x.r.className)||x.r.classLabel||x.r.className||'', teacher:x.r.teacher||'', status:'active' },
    { sb:sb, semesters:()=>db.semesters||[] });
}
/* 현 재원생 검색 — 입력했을 때만 결과 표시. 대상 분원은 state.stuSearchBranch(없으면 세션 분원). */
function renderStuSearch(){
  const box = el('stuSearchResults'); if(!box) return;
  const q = (el('stuSearch') && el('stuSearch').value || '').trim().toLowerCase();
  if(!q){ box.innerHTML = `<div style="padding:10px 2px;color:var(--ink-3);font-size:12.5px">이름·회원코드·학교·반·담임을 입력하면 결과가 여기에 표시됩니다.</div>`; return; }
  const branchId = state.stuSearchBranch || stuMgmtBranchId();
  const semId = state.semId;
  let list = activeRecordsOf(branchId, semId)
    .filter(r=>(r.kind||'regular')!=='exam')
    .map(r=>({ r, s:getStudent(r.studentId)||{} }));
  const terms = q.split(/\s+/).filter(Boolean);
  list = list.filter(({r,s})=>{
    const hay = [s.name,s.code,s.school,s.grade,r.classLabel,r.className,r.teacher]
      .map(x=>String(x||'').toLowerCase()).join(' ');
    return terms.every(t=> hay.includes(t));
  });
  list.sort((a,b)=> String(a.r.teacher||'').localeCompare(String(b.r.teacher||''),'ko')
    || String(a.r.classLabel||a.r.className||'').localeCompare(String(b.r.classLabel||b.r.className||''),'ko')
    || String(a.s.name||'').localeCompare(String(b.s.name||''),'ko'));
  if(!list.length){ box.innerHTML = `<div style="padding:12px;color:var(--ink-3);font-size:12.5px">${q?'검색 결과가 없습니다.':'현재 재원생이 없습니다.'}</div>`; return; }
  const CAP = 400;
  _stuSearchShown = list.slice(0,CAP);   // 이름을 누르면 시험 기록(exam-history.js)을 열기 위해 보이는 목록을 기억한다
  const body = _stuSearchShown.map(({r,s},i)=>`<tr>
    <td style="padding:5px 8px;border-bottom:1px solid var(--line);font-weight:700;white-space:nowrap"><a href="javascript:void(0)" onclick="stuSearchExam(${i})" title="시험 기록 보기" style="color:inherit;text-decoration:underline;text-decoration-color:#c9bff0;text-underline-offset:3px;cursor:pointer">${esc(s.name||'?')}</a></td>
    <td style="padding:5px 8px;border-bottom:1px solid var(--line);color:var(--ink-3);font-size:11.5px;white-space:nowrap">${esc(s.code||'')}</td>
    <td style="padding:5px 8px;border-bottom:1px solid var(--line);white-space:nowrap">${esc((s.school||'')+(s.grade?(' '+s.grade):''))}</td>
    <td style="padding:5px 8px;border-bottom:1px solid var(--line)">${esc(classLabel(r.className)||r.classLabel||r.className||'')}</td>
    <td style="padding:5px 8px;border-bottom:1px solid var(--line);white-space:nowrap">${esc(r.teacher||'')}</td>
  </tr>`).join('');
  box.innerHTML = `<div style="font-size:12px;color:var(--ink-3);margin-bottom:6px">${list.length}명${list.length>CAP?` (상위 ${CAP}명 표시)`:''}</div>
    <div style="overflow:auto;max-height:440px;border:1px solid var(--line);border-radius:8px">
    <table style="border-collapse:collapse;width:100%;font-size:12.5px">
    <thead><tr style="position:sticky;top:0;background:var(--surface-2);z-index:1">
      <th style="padding:6px 8px;text-align:left;border-bottom:1px solid var(--line)">이름</th>
      <th style="padding:6px 8px;text-align:left;border-bottom:1px solid var(--line)">회원코드</th>
      <th style="padding:6px 8px;text-align:left;border-bottom:1px solid var(--line)">학교/학년</th>
      <th style="padding:6px 8px;text-align:left;border-bottom:1px solid var(--line)">반</th>
      <th style="padding:6px 8px;text-align:left;border-bottom:1px solid var(--line)">담임</th>
    </tr></thead><tbody>${body}</tbody></table></div>`;
}

/* 수동 등록 학생 목록 (수정/삭제) — 학생관리에서 직접 추가한 신규생만 */
function renderManualStudents(branchId, semId){
  // 수동 등록 = '수동 등록' 메모가 있는 new 이동이력을 가진 학생
  const manualIds = new Set(db.studentMovements
    .filter(m=>m.branchId===branchId && m.semesterId===semId && (m.type==='new'||m.type==='return') && !/^명단 업로드/.test(m.memo||''))
    .map(m=>m.studentId));
  const recs = recordsOf(branchId, semId)
    .filter(r=> manualIds.has(r.studentId))
    .sort((a,b)=>{ const sa=getStudent(a.studentId),sb=getStudent(b.studentId);
      return (sa?sa.name:'').localeCompare(sb?sb.name:'','ko'); });
  if(recs.length===0){
    return `<div style="padding:14px 2px;color:var(--ink-3);font-size:12.5px">수동 등록한 학생이 없습니다. (전체명단 엑셀로 올린 학생은 명단을 다시 업로드해 수정하세요.)</div>`;
  }
  return `<div class="table-wrap" style="margin-top:12px"><div class="table-scroll">
    <table class="grid">
      <thead><tr><th>학생명</th><th>회원코드</th><th>반</th><th>담임</th><th>입학일</th><th>상태</th><th class="cc">관리</th></tr></thead>
      <tbody>
      ${recs.map(r=>{
        const s=getStudent(r.studentId);
        const st = r.status==='active'?'<span class="status-badge active">재원</span>':'<span class="status-badge withdraw">퇴원</span>';
        return `<tr>
          <td class="st-name">${esc(s.name)}</td>
          <td><span class="code-chip">${esc(s.code)}</span></td>
          <td>${esc(r.classLabel||r.className)}</td>
          <td>${esc(r.teacher)}</td>
          <td class="num">${esc(r.enrollDate||'–')}</td>
          <td>${st}</td>
          <td class="cc">
            <button class="btn sm" onclick="openEditStudent('${r.id}')">수정</button>
            <button class="btn sm" style="color:var(--neg);margin-left:4px" onclick="confirmDeleteStudent('${r.id}')">삭제</button>
          </td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div></div>`;
}

/* 학생 정보 수정 모달 */
function openEditStudent(recId){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s = getStudent(rec.studentId);
  openModal(`
    <div class="modal-head"><div><h3>학생 정보 수정</h3>
      <div class="mh-sub">${esc(s.code)}</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="form-row">
        <div class="field"><label>학생명</label><input id="edName" value="${esc(s.name)}"></div>
        <div class="field"><label>회원코드</label><input id="edCode" value="${esc(s.code)}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>학교</label><input id="edSchool" value="${esc(s.school||'')}"></div>
        <div class="field"><label>학년</label><input id="edGrade" value="${esc(s.grade||'')}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>반명</label><input id="edClass" value="${esc(rec.classLabel||rec.className||'')}"></div>
        <div class="field"><label>담임명</label><input id="edTeacher" value="${esc(rec.teacher||'')}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>입학일 (등원일)</label><input id="edDate" type="date" value="${esc(rec.enrollDate||'')}"></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="edSave">저장</button>
    </div>`);
  el('edSave').onclick = ()=> saveEditStudent(recId);
}
function saveEditStudent(recId){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s = getStudent(rec.studentId);
  const name=el('edName').value.trim(), code=el('edCode').value.trim();
  if(!name||!code){ toast('학생명과 회원코드는 필수입니다','err'); return; }
  // 회원코드 중복 체크(자기 자신 제외)
  if(code!==s.code && db.students.some(x=>codeKey(x.code)===codeKey(code) && x.id!==s.id)){
    toast('이미 사용 중인 회원코드입니다','err'); return; }
  const oldCode=s.code;   // 회원코드를 고치면 점수 등도 새 코드로 옮긴다(migrateCodeKeyedRows)
  s.name=name; s.code=code;
  s.school=el('edSchool').value.trim(); s.grade=el('edGrade').value.trim();
  const inClass=el('edClass').value.trim()||'미배정';
  rec.className=inClass;
  rec.classLabel=classLabel(inClass)||inClass;  // 원본 형식이면 깔끔한 라벨로 자동 변환
  rec.teacher=el('edTeacher').value.trim()||'미배정';
  rec.enrollDate=el('edDate').value;
  const pSave=saveDB();
  if(codeKey(oldCode)!==codeKey(code)) Promise.resolve(pSave).then(ok=>{ if(ok) migrateCodeKeyedRows([{from:oldCode,to:code}]); });
  closeModal(); toast('수정 완료','ok'); render();
}
/* 수동 등록 학생 삭제 — 학기레코드 + 이동이력 제거 (상담이력은 보존) */
function confirmDeleteStudent(recId){
  if(isPastSemester(state.semId)){ lockedPastToast(); return; }
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s = getStudent(rec.studentId);
  openConfirm('학생 삭제',
    `${s.name} (${s.code}) 학생을 이번 학기 명단에서 삭제합니다. 잘못 등록한 학생을 지울 때 사용하세요.`,
    ()=>{
      db.semesterRecords = db.semesterRecords.filter(r=>r.id!==recId);
      db.studentMovements = db.studentMovements.filter(m=>!(m.studentId===rec.studentId && m.semesterId===rec.semesterId && m.branchId===rec.branchId));
      saveDB(); closeModal(); toast('삭제 완료','ok'); render();
    });
}

function wireDropzone(zoneId, inputId, cb){
  const zone = el(zoneId), input = el(inputId);
  if(!zone) return;
  zone.onclick = ()=> input.click();
  input.onchange = ()=>{ if(input.files[0]) cb(input.files[0]); input.value=''; };
  ['dragover','dragenter'].forEach(ev=> zone.addEventListener(ev, e=>{ e.preventDefault(); zone.classList.add('drag'); }));
  ['dragleave','drop'].forEach(ev=> zone.addEventListener(ev, e=>{ e.preventDefault(); zone.classList.remove('drag'); }));
  zone.addEventListener('drop', e=>{ const f=e.dataTransfer.files[0]; if(f) cb(f); });
}

/* ============================================================================
   16. 파일 파싱 & 임포트 (엑셀 .xlsx/.xls + CSV 공용)
   ============================================================================ */

/* CSV 텍스트 → 2차원 배열 (엑셀 없는 .csv 폴백용) */
function parseCSV(text){
  const rows=[]; let row=[], cur='', q=false;
  text = text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){
      if(ch==='"'){ if(text[i+1]==='"'){cur+='"';i++;} else q=false; }
      else cur+=ch;
    } else {
      if(ch==='"') q=true;
      else if(ch===','){ row.push(cur); cur=''; }
      else if(ch==='\n'){ row.push(cur); rows.push(row); row=[]; cur=''; }
      else cur+=ch;
    }
  }
  if(cur!==''||row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r=> r.some(c=> String(c).trim()!==''));
}

/* 파일(엑셀 또는 CSV) → 2차원 배열(문자열). 첫 행이 헤더. */
function readTable(file, cb){
  const name = (file.name||'').toLowerCase();
  const isExcel = name.endsWith('.xlsx') || name.endsWith('.xls');
  const r = new FileReader();
  r.onerror = ()=> toast('파일을 읽지 못했습니다','err');
  if(isExcel){
    if(typeof XLSX==='undefined'){ toast('엑셀 모듈 로드 실패 — 인터넷 연결을 확인하세요','err'); return; }
    r.onload = ()=>{
      try{
        // cellDates:true + raw:true → 날짜 셀을 실제 Date로 받음(형식이 '05월 15일'처럼 연도가 없어도 정확)
        const wb = XLSX.read(new Uint8Array(r.result), {type:'array', cellDates:true});
        const ws = wb.Sheets[wb.SheetNames[0]];
        // 빈 셀도 ''로 채워서 열 위치 보존
        const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:'', raw:true, blankrows:false});
        cb(rows.map(row=> row.map(c=>{
          if(c==null) return '';
          // 날짜 셀은 시간대 오차 없이 UTC 기준 YYYY-MM-DD로 통일
          if(c instanceof Date && !isNaN(c)) return `${c.getUTCFullYear()}-${String(c.getUTCMonth()+1).padStart(2,'0')}-${String(c.getUTCDate()).padStart(2,'0')}`;
          return String(c);
        })));
      }catch(e){ console.error(e); toast('엑셀을 해석하지 못했습니다','err'); }
    };
    r.readAsArrayBuffer(file);
  } else {
    r.onload = ()=> cb(parseCSV(r.result));
    r.readAsText(file,'UTF-8');
  }
}

/* 파일 → 모든 시트의 2차원 배열 배열. 시트가 나눠진 엑셀(예: CHESS/ACE 분리) 지원.
   반환: [[시트1 rows], [시트2 rows], ...]. CSV는 시트 1개로 취급. */
function readTableSheets(file, cb){
  const name = (file.name||'').toLowerCase();
  const isExcel = name.endsWith('.xlsx') || name.endsWith('.xls');
  const r = new FileReader();
  r.onerror = ()=> toast('파일을 읽지 못했습니다','err');
  if(isExcel){
    if(typeof XLSX==='undefined'){ toast('엑셀 모듈 로드 실패 — 인터넷 연결을 확인하세요','err'); return; }
    r.onload = ()=>{
      try{
        const wb = XLSX.read(new Uint8Array(r.result), {type:'array', cellDates:true});
        const sheets = wb.SheetNames.map(nm=>{
          const ws = wb.Sheets[nm];
          const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:'', raw:true, blankrows:false});
          return rows.map(row=> row.map(c=>{
            if(c==null) return '';
            if(c instanceof Date && !isNaN(c)) return `${c.getUTCFullYear()}-${String(c.getUTCMonth()+1).padStart(2,'0')}-${String(c.getUTCDate()).padStart(2,'0')}`;
            return String(c);
          }));
        }).filter(s=> s && s.length);
        cb(sheets);
      }catch(e){ console.error(e); toast('엑셀을 해석하지 못했습니다','err'); }
    };
    r.readAsArrayBuffer(file);
  } else {
    r.onload = ()=> cb([parseCSV(r.result)]);
    r.readAsText(file,'UTF-8');
  }
}

/* 반 이름이 실제 수업반인지 (대괄호로 시작하면 수업반).
   "[A2(1-3)]..." 처럼 대괄호 안에 괄호가 있어도 인식. 셔틀비 등 대괄호 없으면 제외 */
function isRealClass(raw){
  return /^\s*\[/.test(String(raw||''));
}
/* 반 종류 판별: 대괄호로 시작 → 정규반(regular), 대괄호 없이 "내신" 포함 → 내신반(exam), 그 외 → null(제외) */
/* 정규반 · 내신반 구분.
   ★ 내신을 대괄호보다 먼저 본다. 예전엔 대괄호를 먼저 봐서 '[내신] 중1/천재(이)' 처럼
   올린 분원의 내신반이 통째로 정규반으로 저장됐다. 장안 2026 가을 85명이 그렇게
   정규 인원에 더해져 있었다(반배정표 'ACE 98명'). 반 이름은 [내신]FA4/MWF/M3/O(교과서)
   한 가지로 통일하기로 했으므로, 대괄호 안에 '내신'이 있어도 내신반으로 읽어야 한다. */
function classKind(raw){
  const s = String(raw||'').trim();
  if(s.includes('내신')) return 'exam';
  if(/^\[/.test(s)) return 'regular';
  return null;
}
/* 반 이름에서 레벨 코드만 추출 (괄호 안 내용은 무시).
   "[PA1]SU3/..." → "PA1",  "[A2(1-3)]SM4/..." → "A2" */
function classLevel(raw){
  const m = String(raw||'').match(/^\s*\[([A-Za-z]+[0-9]*)/);  // 대괄호 직후 영문+숫자 = 레벨
  return m ? m[1] : '';
}
/* 학생의 '학년' 칸에서 표준 학년키 추출 → '초1'~'초6','중1'~'중3' (없으면 '') .
   "초등6","초6","6학년","중등2","중2" 등 다양한 표기 흡수. */
function gradeKey(s){
  const g = String((s&&s.grade)||'').replace(/\s/g,'');
  if(!g) return '';
  // 중등 먼저
  let m = g.match(/중(?:등)?\s*([1-3])/);
  if(m) return '중'+m[1];
  m = g.match(/초(?:등)?\s*([1-6])/);
  if(m) return '초'+m[1];
  // 숫자만 있는 경우는 판단 불가(초/중 모름) → 빈값
  return '';
}
/* 학년키 → 초등/중등 구분 (학년 기준: 초1~5=초등, 초6~중3=중등) */
function gradeBand(key){
  if(/^초[1-5]$/.test(key)) return '초등';
  if(/^초6$/.test(key) || /^중[1-3]$/.test(key)) return '중등';
  return '기타';
}
/* 정렬용 학년 순서 */
function gradeOrder(key){
  const map={'초1':1,'초2':2,'초3':3,'초4':4,'초5':5,'초6':6,'중1':7,'중2':8,'중3':9};
  return map[key]||99;
}
/* 화면 표시용 깔끔한 라벨 생성.
   "[PA1]SU3/MWF/PA1(1)_E6/G" → "월수금 3부 · PA1(1)_E6"
   시간대가 없는 반(체스 등)은 "월수금 · 반이름", 요일도 없으면 반이름만.
   반 구분은 항상 전체 이름(className)으로 하므로 라벨이 겹쳐도 데이터는 안전. */
function classLabel(raw){
  const s = String(raw||'');
  const level = classLevel(s);
  const parts = banParts(s);   // 닫는 대괄호가 빠진 반이름도 같은 규칙으로 쪼갠다
  // 반 코어 이름: (구형식) 레벨로 시작하는 조각 우선 → 없으면 (신형식) 레벨(개월수)_학년 조립
  let core = parts.find(p=> level && p.toUpperCase().startsWith(level.toUpperCase()));
  if(!core) core = banLevelLabel(s);   // 신형식: CHESS="DSB1", ACE="PA1(4-6)_E6"
  if(!core) core = level || s;
  // 요일 (MWF=월수금, TTH=화목)
  // 요일 표기는 banDayCode 한 곳에서만 판단한다 (TT·TTH·TUTH·화목 전부 화목)
  const dayCode = parts.map(banDayCode).find(Boolean) || '';
  const day = dayCode ? (BAN_DAY_LABEL[dayCode] || '') : '';
  // 시간대 (SU1, SP2 등 학기약자+숫자 → n부). 체스반 등은 없을 수 있음.
  const timePart = parts.map(banBare).find(p=> /^[A-Z]{2}\d+$/i.test(p));   // '(1)FA1' 처럼 괄호가 붙어 와도 읽는다
  const time = timePart ? (timePart.match(/\d+$/)[0]+'부') : '';
  // 앞부분: "요일 시간부" (있는 것만). 예: "월수금 3부", "화목", "3부"
  const front = [day, time].filter(Boolean).join(' ');
  // 최종: "월수금 3부 · PA1(1)_E6"
  return [front, core].filter(Boolean).join(' · ');
}
// 반시작일들의 최빈값으로 학기 자동 판별
function detectSemesterFromRows(rows, idx){
  if(idx.startdate<0) return null;
  const tally = {};
  rows.forEach(r=>{
    const raw = String(r[idx.startdate]||'').trim();
    const dm = raw.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
    if(!dm) return;
    const d = new Date(parseInt(dm[1],10), parseInt(dm[2],10)-1, parseInt(dm[3],10));
    if(isNaN(d)) return;
    const sem = semesterOfDate(d);
    if(!tally[sem.id]) tally[sem.id] = { sem, count:0 };
    tally[sem.id].count++;
  });
  const arr = Object.values(tally);
  if(!arr.length) return null;
  arr.sort((a,b)=> b.count - a.count);
  return arr[0].sem; // 최빈 학기
}

// 학기가 db.semesters에 없으면 추가 + semRank 정렬. 학기 id 반환.
function ensureSemester(sem){
  if(!db.semesters.some(s=>s.id===sem.id)){
    db.semesters.push({ id:sem.id, name:sem.name });
    db.semesters.sort((a,b)=> semRank(b.id) - semRank(a.id)); // 최신순(내림차순)
  }
  return sem.id;
}
// note에서 전출/전입 대상 분원 id 추출. "장안 전출", "서수원전입" 등. 긴 이름 우선(수원 vs 서수원).
function branchIdFromNote(note){
  if(!note) return null;
  const cands = db.branches
    .map(b=>({ id:b.id, key:b.name.replace(/분원$/,'') }))  // '장안분원'→'장안'
    .sort((a,b)=> b.key.length - a.key.length);              // 긴 것부터
  for(const c of cands){ if(note.includes(c.key)) return c.id; }
  return null;
}
// 학기말 날짜 — 가을=11/30, 겨울=2/말, 봄=5/31, 여름=8/31
function semEndDate(semId){
  const m=String(semId).match(/sem_(\d+)_(\w+)/); if(!m) return today();
  let y=parseInt(m[1],10);
  const endMap={winter:[2,28],spring:[5,31],summer:[8,31],fall:[11,30]};
  const key=m[2]; const [mo,day]=endMap[key]||[12,31];
  if(key==='winter') y+=1; // 겨울은 익년 2월
  const realDay = new Date(y,mo,0).getDate(); // 2월 말일 보정(윤년)
  return `${y}-${String(mo).padStart(2,'0')}-${String(Math.min(day,realDay)).padStart(2,'0')}`;
}
// 전출일 없을 때 쓸 학기 기준일 (해당 학기 첫 달 1일)
function semDefaultDate(semId){
  const m=String(semId).match(/sem_(\d+)_(\w+)/); if(!m) return today();
  const y=parseInt(m[1],10), mo={winter:12,spring:3,summer:6,fall:9}[m[2]]||3;
  return `${y}-${String(mo).padStart(2,'0')}-01`;
}
// AD열 퇴원일 파싱 — Date객체/문자열/엑셀날짜 처리
function parseWithdrawDate(v, yearHint){
  if(!v) return '';
  if(v instanceof Date && !isNaN(v)) return `${v.getUTCFullYear()}-${String(v.getUTCMonth()+1).padStart(2,'0')}-${String(v.getUTCDate()).padStart(2,'0')}`;
  const s=String(v).trim().replace(/\s+/g,'');
  let dm=s.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);       // YYYY-M-D
  if(dm) return `${dm[1]}-${dm[2].padStart(2,'0')}-${dm[3].padStart(2,'0')}`;
  dm=s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);        // M/D/YY(YY)
  if(dm){ let y=dm[3]; if(y.length===2) y='20'+y; return `${y}-${dm[1].padStart(2,'0')}-${dm[2].padStart(2,'0')}`; }
  /* 연도 없이 "7/31"처럼만 적는 분원이 많다. 예전엔 이걸 못 읽으면 오늘 날짜로
     조용히 채웠는데, 그래서 2026 여름학기에 업로드한 날(8/3)이 7월말 퇴원생
     퇴원일로 우르르 찍히는 일이 있었다. 지금 처리 중인 학기 연도를 붙여서 읽는다. */
  dm=s.match(/^(\d{1,2})[.\-/](\d{1,2})$/);                       // M/D (연도 없음)
  if(dm && yearHint) return `${yearHint}-${dm[1].padStart(2,'0')}-${dm[2].padStart(2,'0')}`;
  return '';
}
/* 겨울학기 퇴원일 연도 보정 — 겨울학기는 12월=학기연도 그대로, 1·2월=학기연도+1인데,
   분원이 엑셀에 연도 없이 '12/30'만 적으면 엑셀이 저장할 때 '그 당시 현재연도'를 자동으로
   붙여버린다(Date 객체로 읽힘, parseWithdrawDate의 yearHint도 안 통함). 1·2월은 공교롭게
   맞아떨어져서 안 틀리고 12월만 1년 밀려 들어왔다(25-26겨울학기 134건 — sql/fix_winter_wd_year.sql).
   날짜가 이미 구해진 뒤 최종적으로 한 번 더 겨울학기 규칙에 맞춰 바로잡는다. */
function winterYearFix(dateStr, semId){
  const dm = String(dateStr||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const sm = String(semId||'').match(/sem_(\d+)_winter/);
  if(!dm || !sm) return dateStr;
  const baseYear = parseInt(sm[1],10);
  const month = parseInt(dm[2],10);
  const expectYear = (month===1||month===2) ? baseYear+1 : (month===12 ? baseYear : null);
  if(expectYear===null || parseInt(dm[1],10)===expectYear) return dateStr;
  return `${expectYear}-${dm[2]}-${dm[3]}`;
}
// "5월말일퇴원"→2026-05-31, "3월중도퇴원"→2026-03-15. 월 못 찾으면 학기기준일.
function withdrawDateFromLabel(label, semId){
  const mm = String(label).match(/(\d{1,2})\s*월/);
  if(!mm) return semDefaultDate(semId);
  const month = parseInt(mm[1],10);
  const sm = String(semId).match(/sem_(\d+)_(\w+)/);
  let year = sm ? parseInt(sm[1],10) : new Date().getFullYear();
  if(sm && sm[2]==='winter' && (month===1||month===2)) year += 1;
  const isMid = /중도/.test(label);
  const day = isMid ? 15 : new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
/* 특이사항 표현 — 분원마다 제각각이라 넓게 잡는다.
   신규: 신규 · 신규생 · 신입 · 신입생 · 9월신규생 · 신규등록 …
   복귀: 복귀 · 복귀생 · 9월 복귀생 · 재등록 · 재입학 · 재입회 … */
const RE_ORIGIN_NEW = /신규|신입/;
const RE_ORIGIN_RETURN = /복귀|재등록|재입학|재입회/;
/* HC(해피콜) 대상은 신규·복귀생. origin과 절대 어긋나지 않게 여기서만 만든다. */
function originTargetType(origin){ return (origin==='new'||origin==='return') ? 'HCMC' : 'MC'; }
/* 담임 칸에 두 명 이상이 적혔는지 — 쉼표·슬래시 같은 '사람을 나눈 기호'로만 판정한다.
   이름 안의 공백('Ashley 함채연')이나 괄호는 한 사람이므로 건드리지 않는다. */
function teacherHasMany(t){
  const s=String(t||'').trim(); if(!s) return false;
  if(/[,\/&·・ㆍ|＋+;]/.test(s)) return true;
  return /\s(및|그리고)\s/.test(s);
}
const ROSTER_HDR = {
  name:['이름','학생명','성명'],
  code:['회원코드','코드','학생코드'],
  english:['영어이름','영어 이름','영문이름','영문 이름','영문명'],
  phone:['학부모 연락처','학부모연락처','보호자 연락처','연락처','전화번호','휴대폰','핸드폰'],
  school:['학교'],
  grade:['학년'],
  cls:['반 이름','반이름','반명','반','클래스'],
  teacher:['담임선생님','담임명','담임','선생님'],
  note:['특이사항','비고','메모','신규생'],
  startdate:['등록일','등록일자','반 시작일','반시작일','시작일'],
  transferin:['전입여부','전입'],
  transfersrc:['전입출신분원','전입분원','전입전분원','출신분원','이전분원','전입출신'],
  withdraw:['퇴원생','퇴원','퇴원여부'],
  withdrawdate:['퇴원일'],
  withdrawreason:['퇴원사유','사유']
};
function importRoster(file, branchId, semId, opts){
  opts = opts || {};   // opts.forceNew : 신규생 일괄업로드 (모든 행을 '신규'로)
  readTableSheets(file, sheets=>{
    // 시트마다 헤더를 찾아 데이터행을 모음 → CHESS/ACE 분리 시트도 합쳐서 처리
    let headerRow=null, idx=null, sheetsUsed=0; const dataRows=[];
    for(const sh of (sheets||[])){
      let hi=-1, cand=null;
      for(let i=0; i<Math.min(3, sh.length); i++){
        const hdrs = sh[i].map(h=>String(h).trim());
        const c = mapHeader(hdrs, ROSTER_HDR);
        /* '영어이름'에도 '이름' 글자가 들어 있어서, 영어이름 열이 이름 열보다 앞에 오는 파일이면
           이름 열을 영어이름 열로 잘못 잡는다. 겹치면 영어이름이 아닌 쪽에서 이름 열을 다시 찾는다. */
        if(c.english>=0 && c.name===c.english){
          c.name = hdrs.findIndex((h,k)=>k!==c.english && ROSTER_HDR.name.some(a=>h===a||h.includes(a)));
        }
        if(c.name>=0 && c.code>=0){ hi=i; cand=c; break; }
      }
      if(hi<0) continue;                 // 명단 헤더 없는 시트는 건너뜀
      sheetsUsed++;
      if(!headerRow){ headerRow=sh[hi]; idx=cand; }  // 첫 유효시트 헤더를 대표로(열 구성 동일)
      for(let i=hi+1; i<sh.length; i++) dataRows.push(sh[i]);
    }
    if(!headerRow){ toast('이름·회원코드 열을 찾지 못했습니다','err'); return; }
    if(!dataRows.length){ toast('데이터가 없습니다','err'); return; }
    const rows = [headerRow, ...dataRows];   // 기존 처리 로직과 호환 (rows[0]=헤더)

    /* 담임 칸에 두 명 이상 적힌 반은 업로드를 막는다.
       (대강 들어간 선생님을 같이 적어 'David김동환, Diana권다은' 처럼 올리면
        그 반이 통째로 새 담임 그룹이 되어 인원마감표·상담률이 둘로 쪼개진다) */
    if(idx.teacher>=0){
      const bad=[], seenBad=new Set();
      dataRows.forEach(r=>{
        const t=String(r[idx.teacher]||'').trim(); if(!t) return;
        let cls = idx.cls>=0 ? String(r[idx.cls]||'').trim() : '';
        cls = cls.replace(/^[★☆*※•·∘◦‣▪○●#@♡♥◆■□▶▷◀◁\s]+(?=\[)/,'');
        if(!/^\[/.test(cls) && !cls.includes('내신')) return;   // 재원생 반만 본다 (셔틀 등 제외)
        if(!teacherHasMany(t)) return;
        const k=cls+'|'+t; if(seenBad.has(k)) return; seenBad.add(k);
        bad.push({cls, t});
      });
      if(bad.length){
        const list=bad.slice(0,10).map(b=>`  · ${b.t}   (${b.cls})`).join('\n')
          + (bad.length>10?`\n  … 외 ${bad.length-10}개 반`:'');
        openConfirm('업로드할 수 없습니다 — 담임이 두 명 이상',
          `담임선생님 칸에 두 사람이 적힌 반이 ${bad.length}개 있습니다.\n\n${list}\n\n`
          +'담임은 반마다 한 명만 적어주세요. 두 명이 적히면 그 반이 별개의 담임 그룹으로 잡혀\n'
          +'인원마감표와 상담률이 둘로 쪼개집니다.\n\n'
          +'대강·보조로 잠깐 들어가는 선생님은 적지 마시고, 원래 담임 이름만 남겨서\n'
          +'엑셀을 고친 뒤 다시 올려주세요.',
          ()=>closeModal(), {yesLabel:'확인', danger:false});
        return;
      }
    }
    // 확인 팝업 — 파일명 + 예상 인원 미리보기 (고유 회원코드 기준, 셔틀/예시행 제외)
    const seenCodes = new Set();
    dataRows.forEach(r=>{
      const n=String(r[idx.name]||'').trim(), cd=String(r[idx.code]||'').trim();
      if(!n || !cd || /\(예시\)|\(지우세요\)|지우세요|←|예시행/.test(n)) return;
      let cls = idx.cls>=0 ? String(r[idx.cls]||'').trim() : '';
      cls = cls.replace(/^[★☆*※•·∘◦‣▪○●#@♡♥◆■□▶▷◀◁\s]+(?=\[)/,'');
      if(!/^\[/.test(cls)) return;   // 대괄호 [레벨]로 시작하는 재원생만 카운트
      seenCodes.add(cd);
    });
    const cnt = seenCodes.size;
    const label = opts.forceNew ? '신규생 일괄' : '전체명단';
    const sheetNote = sheetsUsed>1 ? `\n(시트 ${sheetsUsed}개를 합쳐서 올립니다)` : '';
    openConfirm(`${label} 업로드 확인`,
      `「${file.name}」\n약 ${cnt}명을 ${label}(으)로 올립니다.${sheetNote}\n\n기존 학생은 최신 반·담임으로 갱신되고, 새 학생은 추가됩니다.\n이대로 진행할까요?`,
      ()=>{ closeModal(); doImportRoster(rows, idx, file, branchId, semId, opts); },
      {yesLabel:'업로드', danger:false});
  });
}
/* 학기 시간순 순위 (전역 학년 갱신 가드용) — 최신 학기일수록 큰 값 */
function semRank(id){
  const m=String(id||'').match(/sem_(\d{4})_(spring|summer|fall|winter)/);
  if(!m) return 0;
  const o={spring:1,summer:2,fall:3,winter:4}[m[2]]||0;
  return parseInt(m[1],10)*10 + o;
}
async function doImportRoster(rows, idx, file, branchId, semId, opts){
    opts = opts || {};
    // ★ 반시작일 최빈값으로 학기 자동 판별 → semId 덮어쓰기 + 학기 자동 생성
    const autoSem = detectSemesterFromRows(rows.slice(1), idx);
    if(autoSem){ semId = ensureSemester(autoSem); }
    let added=0, updated=0, excluded=0, examAdded=0;
    let adoptedTmp=0;   // 레벨테스트 임시코드 → 진짜 회원코드로 붙인 학생 수
    const adoptedPairs=[];   // [{from:'임시-…', to:'U…'}] — 저장이 끝난 뒤 점수·재시험 기록의 회원코드도 같이 옮긴다
    let phoneSkipped=0;   // 연락처가 파일에 있었는데 저장할 칸이 아직 없어서 건너뛴 수
    let engSkipped=0;   // 영어이름이 파일에 있었는데 저장할 칸이 아직 없어서 건너뛴 수
    // ★ 업로드 되돌리기용 추적 — 이 업로드가 새로 만든/덮어쓴 것을 기록
    const addedRecIds=new Set(), addedStuIds=new Set(), addedMvIds=[], updBefore=new Map();
    rows.slice(1).forEach(r=>{
      const name=String(r[idx.name]||'').trim();
      const code=String(r[idx.code]||'').trim();
      if(!name||!code) return;
      if(/\(예시\)|\(지우세요\)|지우세요|←|예시행/.test(name)) return;  // 양식 예시/안내행 건너뜀
      let rawClass = idx.cls>=0 ? String(r[idx.cls]||'').trim() : '';
      rawClass = rawClass.replace(/^[★☆*※•·∘◦‣▪○●#@♡♥◆■□▶▷◀◁\s]+(?=\[)/,'');  // 반 이름 앞 별표(★)·샵(#) 등 장식문자 제거 → 정상 [반]으로 인식·병합
      let kind = classKind(rawClass);     // 'regular'(=[레벨] 시작) | 'exam'(내신) | null
      let unassigned = false;
      // ★ 재원생 기준 = 반명이 대괄호 [레벨]로 시작하는 반만.
      //   몰입/·문법/·셔틀·미배정·빈칸 등 대괄호로 시작하지 않는 행은 전부 제외.
      if(!kind){ excluded++; return; }
      const classFull = rawClass;
      const classLbl = kind==='exam' ? examLabel(rawClass) : (unassigned ? '미배정' : classLabel(rawClass));  // 내신반은 교과서를 뗀 이름으로
      const note = idx.note>=0 ? String(r[idx.note]||'').trim() : '';
      // '복귀' 글자 있으면 복귀, 없고 '신규'만 있으면 신규. 둘 다 섞여 있어도 복귀 우선.
      // (복귀생도 신규로 카운트되지만, 특이사항/배지엔 '복귀'로 구분 표시됨)
// 퇴원생 열 — 값 있으면 퇴원/전출. 단 'ACE이관'은 반이동이라 재원 유지(퇴원 아님).
      const wdRawFull = idx.withdraw>=0 ? String(r[idx.withdraw]||'').trim() : '';
      const isAceMove = /ACE이관|이관/.test(wdRawFull);   // 반이동 → 퇴원 아님
      const wdRaw = isAceMove ? '' : wdRawFull;            // 이관은 퇴원처리 제외
      const hasWd = !!wdRaw;
      const isTransferOut = /전출/.test(wdRaw) || /전출/.test(note);
      const tiCol = idx.transferin>=0 ? String(r[idx.transferin]||'').trim() : '';
      // 전입여부 칸: 비어있지 않으면 전입(단, X/N/없음/0 등 '아님' 표기는 제외).
      // 칸에 분원명(예: 서수원)을 적으면 그게 곧 출신분원이 됨.
      const tiIsNo = /^(x|n|없음|없|아니오|아님|no|false|0|-|\.)$/i.test(tiCol);
      /* 특이사항에 '운정1분원 이관' 처럼 다른 분원 이름과 '이관'이 같이 적혀 있으면 전입으로 본다(분원들이 '전입' 대신 '이관'이라 적는다).
         예전엔 '전입' 두 글자만 알아봐서 이관이라고 쓴 학생이 기존생(학기초)으로 들어가 신규·해피콜에서 빠졌다.
         'ACE이관'(체스→에이스 반 이동)·자기 분원 이름만 있는 경우는 전입이 아니다. */
      const noteIsMove = /이관/.test(note) && !/ACE|에이스|체스|CHESS/i.test(note) && (()=>{ const b=branchIdFromNote(note); return !!b && b!==branchId; })();
      const isTransferIn  = /전입/.test(note) || noteIsMove || (!!tiCol && !tiIsNo);
      const srcCol = idx.transfersrc>=0 ? String(r[idx.transfersrc]||'').trim() : '';
      const transferBranch = (isTransferOut||isTransferIn)
        ? (branchIdFromNote(tiCol)||branchIdFromNote(srcCol)||branchIdFromNote(wdRaw)||branchIdFromNote(note))
        : null;
     let wdDate = '';
      if(hasWd){
        if(/졸업/.test(wdRaw)){
          wdDate = semEndDate(semId);   // 중3졸업 → 학기말
        } else {
          const rawWdDate = idx.withdrawdate>=0 ? r[idx.withdrawdate] : '';
          wdDate = winterYearFix(parseWithdrawDate(rawWdDate) || withdrawDateFromLabel(wdRaw, semId), semId);
        }
      }
      // 특이사항은 분원마다 말이 다르다 — '신입생' '9월 신규생' '복귀생' 전부 같은 뜻으로 읽는다.
      // 예전엔 '신규' 네 글자만 찾아서 '신입생'이라고 쓴 학생이 기존생으로 떨어졌고,
      // 그 바람에 해피콜(HC)을 다 해놓고도 상담률에 안 잡혔다.
      const origin = opts.forceNew ? 'new'
        : (RE_ORIGIN_RETURN.test(note) ? 'return'
        : ((RE_ORIGIN_NEW.test(note)||isTransferIn) ? 'new' : 'start'));
      const targetType = originTargetType(origin);
      // 특이사항이 신규·복귀·전입을 말하고 있는가 — 재업로드에서 덮어쓸지 판단에 쓴다
      const noteTellsOrigin = !!opts.forceNew || isTransferIn
        || RE_ORIGIN_NEW.test(note) || RE_ORIGIN_RETURN.test(note);
      const teacher = String(r[idx.teacher]||'').trim() || '미배정';
      const school = idx.school>=0 ? String(r[idx.school]||'').trim() : '';
      const grade  = idx.grade>=0 ? String(r[idx.grade]||'').trim() : '';
      const engName = idx.english>=0 ? String(r[idx.english]||'').trim() : '';
      const phoneRaw = idx.phone>=0 ? String(r[idx.phone]||'').trim() : '';
      let enrollDate = '';
      if(origin==='new' || origin==='return'){
        const rawDate = idx.startdate>=0 ? String(r[idx.startdate]||'').trim() : '';
        const dm = rawDate.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
        if(dm) enrollDate = `${dm[1]}-${dm[2].padStart(2,'0')}-${dm[3].padStart(2,'0')}`;
      }
      if(opts.forceNew && !enrollDate) enrollDate = today();   // 신규생 일괄: 날짜 없으면 오늘
      // 학생 DB upsert (회원코드 기준)
      let stu = db.students.find(s=>codeKey(s.code)===codeKey(code));
      if(!stu){
        /* 레벨테스트에서 먼저 등록돼 '임시-…' 코드로 들어와 있는 학생인지 본다.
           (예약 시점엔 회원코드가 없어서 임시코드가 붙는다)
           이름이 같은 임시 학생이 딱 한 명일 때만 진짜 회원코드를 붙인다 —
           동명이인이면 손대지 않고 새 학생으로 둔다. */
        let cand = db.students.filter(x=> /^임시-/.test(x.code||'') && x.name===name);
        if(school && cand.length>1){
          const bySchool = cand.filter(x=> (x.school||'')===school);
          if(bySchool.length) cand = bySchool;
        }
        if(cand.length===1){ adoptedPairs.push({from:cand[0].code, to:code}); stu=cand[0]; stu.code=code; if(school) stu.school=school; adoptedTmp++; }
      }
      if(!stu){ stu={id:uid('st'),code,name,school,grade}; db.students.push(stu); addedStuIds.add(stu.id); }
      else {
        stu.name=name; if(school)stu.school=school;
        // 전역 학년은 '최신(또는 동급) 학기' 업로드만 갱신 → 과거 학기 명단을 나중에 올려도 안 덮임.
        if(grade){
          const myRank=semRank(semId);
          const maxRank=Math.max(0,...db.semesterRecords.filter(x=>x.studentId===stu.id).map(x=>semRank(x.semesterId)));
          if(myRank>=maxRank) stu.grade=grade;
        }
      }
      /* 영어이름 — 칸이 있을 때만 저장(sql/student_english_name.sql). 파일에 빈칸이면 기존 값을 지우지 않는다. */
      if(engName){ if(STUDENT_ENG_COL) stu.englishName = engName; else engSkipped++; }
      /* 학부모 연락처 — 레벨테스트 예약과 짝지을 때 쓴다(sql/student_parent_phone.sql). 번호로 읽히는 게 있을 때만 저장하고, 빈칸이면 기존 값을 지우지 않는다. */
      if(phoneKeys(phoneRaw).length){ if(STUDENT_PHONE_COL) stu.parentPhone = phoneRaw; else phoneSkipped++; }
      // 학기레코드 upsert — ★ kind까지 일치해야 같은 레코드 (정규/내신 별개 공존)
      let rec = db.semesterRecords.find(x=>x.studentId===stu.id && x.branchId===branchId && x.semesterId===semId && (x.kind||'regular')===kind);
      // 복귀(return)면서 퇴원기록 있고 재입학이 나중이면 = 퇴원 후 재입학. 재원 유지하되 퇴원일 보존(마감표 카운트용).
      const reEnrollAfterWd = (origin==='return') && hasWd && enrollDate && wdDate && (enrollDate > wdDate);
      const willWithdraw = (hasWd || isTransferOut) && !reEnrollAfterWd;
      const finalWdDate = isTransferOut ? (wdDate||enrollDate||semDefaultDate(semId)) : (wdDate||'');
      if(!rec){
        rec={id:uid('rec'),studentId:stu.id,branchId,semesterId:semId,
          className:classFull,classLabel:classLbl,teacher,note,targetType, grade,
          status: willWithdraw?'withdraw':'active', origin, enrollDate, kind,
          transfer: isTransferOut, transferIn: isTransferIn,
          transferTo: transferBranch,
          withdrawDate: willWithdraw ? (finalWdDate||semDefaultDate(semId)) : (reEnrollAfterWd ? finalWdDate : '')};
        db.semesterRecords.push(rec);
        addedRecIds.add(rec.id);
        if(kind==='exam'){ examAdded++; }
        else {
          added++;
          if(origin==='new'){ const mv={id:uid('mv'),studentId:stu.id,branchId,semesterId:semId,type:'new',date:enrollDate||today(),memo:isTransferIn?'명단 업로드(전입)':'명단 업로드'}; db.studentMovements.push(mv); addedMvIds.push(mv.id); }
          if(origin==='return'){ const mv={id:uid('mv'),studentId:stu.id,branchId,semesterId:semId,type:'return',date:enrollDate||today(),memo:'명단 업로드'}; db.studentMovements.push(mv); addedMvIds.push(mv.id); }
        }
      } else {
        // 덮어쓰기 전 원본 스냅샷 1회 저장(되돌리기용). 이번 업로드가 새로 만든 rec은 제외.
        if(!addedRecIds.has(rec.id) && !updBefore.has(rec.id)) updBefore.set(rec.id, JSON.parse(JSON.stringify(rec)));
        rec.className=classFull; rec.classLabel=classLbl; rec.teacher=teacher;
        if(grade) rec.grade=grade;   // ★ 학년은 이 학기 명단값으로 저장(학기별 독립 → 다른 학기 업로드에 안 덮임)
        if(note) rec.note=note;
        /* origin(신규·복귀 표시)은 특이사항이 그렇게 말할 때만 갱신한다.
           특이사항 빈칸으로 명단을 다시 올렸다고 원무에서 등록한 신규생이 기존생으로 떨어지면 안 된다.
           targetType(HC 대상 여부)은 예전에 특이사항만 보고 덮어써서 origin과 어긋났다 —
           '신규 배지는 붙어 있는데 HC는 대상 아님' 같은 모순이 여기서 생겼다. 이제 항상 origin에서 뽑는다. */
        if(noteTellsOrigin) rec.origin = origin;
        rec.targetType = originTargetType(rec.origin);
        if(enrollDate) rec.enrollDate=enrollDate;
        rec.transferIn = isTransferIn;
        if(isTransferOut){
          rec.status='withdraw'; rec.transfer=true; rec.transferTo=transferBranch;
          rec.withdrawDate = finalWdDate||rec.withdrawDate||semDefaultDate(semId);
        } else if(hasWd){
          rec.status='withdraw'; rec.transfer=false; rec.transferTo=null;
          rec.withdrawDate = finalWdDate||rec.withdrawDate||semDefaultDate(semId);
        } else if(rec.status==='withdraw' && !rec.transfer){
          rec.status='active'; rec.withdrawDate='';
        }
        // 전입 출신분원 — 새로 만들 때만 채워져서, 특이사항('장안 전입')을 나중에 적어
        // 다시 올리면 비어 있었다. 본사 전출-전입 대조에서 '출발 분원 없음'으로 뜨던 원인.
        if(isTransferIn && !isTransferOut && transferBranch) rec.transferTo = transferBranch;
        updated++;
      }
    });
    // ★ 이 업로드를 '되돌리기' 가능한 묶음으로 기록 (뭔가 바뀐 게 있을 때만)
    if(added+updated+examAdded > 0){
      db.uploadBatches.push({
        id: uid('batch'), branchId, semesterId: semId, kind:'roster',
        fileName: file.name || '전체명단', uploadedAt: nowStamp(),
        added: added+examAdded, dup: updated, skip: excluded,
        payload:{
          addedRecIds:[...addedRecIds],
          addedStuIds:[...addedStuIds],
          addedMvIds,
          updatedRecs:[...updBefore.values()]
        }
      });
    }
    showSaving(`전체명단 저장 중… (잠시만요)`);
    const ok = await saveDB();
    hideSaving();
   if(ok){
      const semName = (db.semesters.find(s=>s.id===semId)||{}).name || semId;
      state.semId = semId; // 판별된 학기로 자동 전환
      state.addSemesterMode = false; // 배너 해제
      /* 명단에 올라온 신규생 중 레벨테스트 '대기'로 남아 있던 예약을 등록완료로 맞춘다 */
      const ltN = await ltSyncEnrolledBulk(branchId, semId);
      if(adoptedPairs.length) await migrateCodeKeyedRows(adoptedPairs);
      toast(`✅ ${semName}에 저장 · 정규 신규 ${added}, 갱신 ${updated}${examAdded?`, 내신반 ${examAdded}`:''}${excluded?`, 제외 ${excluded}`:''}${adoptedTmp?`, 회원코드 연결 ${adoptedTmp}`:''}${ltN?`, 레벨테스트 등록완료 ${ltN}`:''}${engSkipped?` · 영어이름은 저장 준비(sql/student_english_name.sql)가 안 돼 건너뜀`:''}${phoneSkipped?` · 연락처는 저장 준비(sql/student_parent_phone.sql)가 안 돼 건너뜀`:''}`,'ok');
    } else {
      toast('❌ 저장 실패 — 다시 업로드해 주세요','err');
    }
    buildShell();
    render();
}

/* 학생의 회원코드가 바뀌었을 때(임시코드 → 진짜 코드 연결, 학생 정보 수정 화면에서 코드 고침) 점수·재시험·시상 기록을 새 코드로 옮긴다.
   시험 점수(exam_scores)·재시험 예약 등은 학생 줄이 아니라 '회원코드 글자'로 붙어 있어서, 학생의 코드만 바꾸면 그 학생의 점수가
   통째로 끊겼다(2026 가을 운정2 내신모의고사 하윤우 — 점수는 '임시-7QVCYA' 로 남고 학생은 U002824993 으로 바뀌어 점수가 안 보임).
   저장이 끝난 뒤에만 옮긴다(저장이 실패하면 학생은 여전히 임시코드인데 점수만 옮겨 가면 안 되므로).
   표가 없거나(optional) 새 코드로 이미 기록이 있어 겹치면 그 표만 건너뛰고 콘솔에만 남긴다 — 업로드 자체는 막지 않는다. */
async function migrateCodeKeyedRows(pairs){
  const TBL=['exam_scores','retest_schedule','naesin_overrides','exam_roster_removals','award_entries','retest_items','retest_actions'];
  for(const p of pairs){
    for(const t of TBL){
      try{
        const { error } = await sb.from(t).update({student_code:p.to}).eq('student_code',p.from);
        if(error) console.warn('회원코드 옮기기 건너뜀', t, p.from, '→', p.to, error.message||error);
      }catch(e){ console.warn('회원코드 옮기기 실패', t, e); }
    }
  }
}

/* ── 퇴원생 엑셀 일괄 업로드 ─────────────────────────────────────────────
   열: 이름 / 회원코드(권장) / 퇴원일 / 퇴원사유 / 메모 / 전출분원
   - 회원코드가 있으면 그것으로, 없으면 이름으로 이 분원·학기 명단에서 매칭
   - 이미 퇴원 상태면 건너뜀, 동명이인(코드 없음)은 안전하게 건너뜀
   - 단건 '퇴원 처리'와 동일하게 studentMovements 이력도 남김 (되돌리기·통계 보존) */
function importWithdrawals(file, branchId, semId){
  readTable(file, async rows=>{
    if(rows.length<2){ toast('데이터가 없습니다','err'); return; }
    const HDR = {
      name:['이름','학생명','성명'],
      code:['회원코드','코드','학생코드'],
      date:['퇴원일','날짜'],
      reason:['퇴원사유','사유'],
      memo:['메모','비고','상세'],
      transfer:['전출분원','전출','전출대상']
    };
    let idx=null;
    for(let i=0;i<Math.min(3,rows.length-1);i++){
      const cand = mapHeader(rows[i].map(h=>String(h).trim()), HDR);
      if(cand.name>=0 || cand.code>=0){ idx=cand; rows=rows.slice(i); break; }
    }
    if(!idx){ toast('이름 또는 회원코드 열을 찾지 못했습니다','err'); return; }

    const recs = recordsOf(branchId, semId);
    const yearHint = (String(semId||'').match(/sem_(\d+)_/)||[])[1] || null;
    let done=0, updated=0, notfound=0, ambiguous=0;
    const notFoundList=[], ambiguousList=[], reasonOddList=[], dateOddList=[];

    rows.slice(1).forEach(r=>{
      const name = idx.name>=0 ? String(r[idx.name]||'').trim() : '';
      const code = idx.code>=0 ? String(r[idx.code]||'').trim() : '';
      if(!name && !code) return;

      // 매칭: 회원코드 우선(정확), 없으면 이름
      let cands = code
        ? recs.filter(x=>{ const s=getStudent(x.studentId); return s && (s.code||'')===code; })
        : recs.filter(x=>{ const s=getStudent(x.studentId); return s && s.name===name; });
      // 같은 학생의 정규/내신 레코드가 함께 잡히면 정규·재원 우선
      if(cands.length>1){
        const pref = cands.filter(x=> x.status==='active' && (x.kind||'regular')==='regular');
        if(pref.length) cands = pref;
      }
      if(cands.length===0){ notfound++; notFoundList.push(name||code); return; }
      if(cands.length>1){ ambiguous++; ambiguousList.push(name||code); return; } // 동명이인 → 코드 필요
      const rec = cands[0];
      const wasWithdraw = (rec.status==='withdraw');   // 이미 퇴원 → 날짜·사유만 갱신(재업로드 정정)

      // 사유: 라벨('개인 사유')·코드('personal') 모두 허용, 없으면 개인 사유
      const reasonRaw = idx.reason>=0 ? String(r[idx.reason]||'').trim() : '';
      const rc = wdReasonCodeOf(reasonRaw);
      if(rc===null) reasonOddList.push((name||code)+' → "'+reasonRaw+'"');   // 못 알아본 사유는 모아서 보여준다
      /* 사유가 10개로 고정되면서 '기타'가 없어졌다. 빈칸이나 못 알아본 말을 아무 데나
         넣으면 숫자가 거짓이 되므로 비워 두고, 결과창에 이름까지 보여준다. */
      const reasonCode = rc || null;
      // 전출분원 값이 있으면 전출로 처리
      const transRaw = idx.transfer>=0 ? String(r[idx.transfer]||'').trim() : '';
      const toBranch = transRaw ? branchIdFromNote(transRaw) : null;
      const isTransfer = !!toBranch;
      const wdDate = winterYearFix(parseWithdrawDate(idx.date>=0 ? r[idx.date] : '', yearHint), semId);
      /* 날짜를 못 읽었다고 오늘 날짜(업로드한 날)로 채우면 안 된다 — 2026 여름학기에
         "7/31"처럼 연도 없이 적은 걸 못 읽어서 업로드한 날(8/3)이 퇴원일로 우르르
         찍힌 적이 있다. 못 읽으면 비워 두고 결과창에 이름을 보여준다(사유 못 알아본
         경우와 같은 방식). 퇴원 처리 자체는 그대로 되고, 날짜만 나중에 사람이 채운다. */
      if(!wdDate) dateOddList.push((name||code) + (idx.date>=0 && r[idx.date] ? ` → "${String(r[idx.date])}"` : ' (퇴원일 열 없음/빈칸)'));
      const memo = idx.memo>=0 ? String(r[idx.memo]||'').trim() : '';

      rec.status='withdraw';
      if(wdDate) rec.withdrawDate=wdDate;
      rec.transfer=isTransfer;
      rec.transferTo=toBranch||null;
      /* 재업로드할 때 파일의 사유·메모가 빈칸이거나 못 알아본 말이면 이미 저장된 값을 지우지 않는다.
         예전엔 무조건 덮어써서, 사유 열이 빠진 파일을 다시 올리면 먼저 넣어 둔 사유·메모가 통째로 비워졌다. */
      rec.withdrawReason = isTransfer ? null : (reasonCode || (wasWithdraw ? rec.withdrawReason : null) || null);
      rec.withdrawMemo = memo || (wasWithdraw ? (rec.withdrawMemo||'') : '');
      const toName = toBranch ? (getBranch(toBranch)?.name||'') : '';
      const rLabel = wdReasonLabel(reasonCode) || '사유 미분류';
      const mvMemo = (isTransfer?`[전출→${toName}] `:`[${rLabel}] `)+(memo||'퇴원 처리');
      // 이미 있던 퇴원 이력이면 새로 쌓지 말고 날짜·메모만 갱신(정정), 없으면 새로 추가
      const mvOld = db.studentMovements.find(m=> m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw');
      if(mvOld){ if(wdDate) mvOld.date=wdDate; mvOld.memo=mvMemo; }
      else if(wdDate) db.studentMovements.push({id:uid('mv'),studentId:rec.studentId,branchId:rec.branchId,semesterId:rec.semesterId,type:'withdraw',date:wdDate,memo:mvMemo});
      if(wasWithdraw) updated++; else done++;
    });

    showSaving('퇴원 일괄 처리 저장 중… (잠시만요)');
    const ok = await saveDB();
    hideSaving();
    if(ok){
      let msg = `✅ 퇴원 처리 ${done}명`;
      if(updated) msg += ` · 날짜·사유 갱신 ${updated}`;
      if(notfound) msg += ` · 못찾음 ${notfound}`;
      if(ambiguous) msg += ` · 동명이인 ${ambiguous}(회원코드 필요)`;
      toast(msg,'ok');
      /* 문제가 있으면 화면에 띄운다. 예전엔 콘솔에만 찍어서 운영자는 볼 수 없었고,
         '올렸는데 갱신이 안 된 것 같다'는 말이 여기서 나왔다. */
      showWithdrawReport({done, updated, notFoundList, ambiguousList, reasonOddList, dateOddList,
                          hasReasonCol: idx.reason>=0, file:file.name});
    } else {
      toast('❌ 저장 실패 — 다시 시도해 주세요','err');
    }
    render();
  });
}

/* 퇴원 일괄 업로드 결과 — 문제가 있을 때만 띄운다 */
function showWithdrawReport(r){
  const box=(title, color, list, hint)=> list.length ? `
    <div style="margin-top:14px">
      <div style="font-size:12.5px;font-weight:800;color:${color}">${title} ${list.length}명</div>
      ${hint?`<div style="font-size:12px;color:var(--ink-2);margin:3px 0 6px">${hint}</div>`:''}
      <div style="max-height:150px;overflow:auto;background:var(--surface-2);border:1px solid var(--line);
                  border-radius:10px;padding:9px 11px;font-size:12.5px;line-height:1.8">
        ${list.map(x=>esc(x)).join('<br>')}
      </div>
    </div>` : '';
  const problems = r.notFoundList.length + r.ambiguousList.length + r.reasonOddList.length + r.dateOddList.length;
  const noReasonCol = !r.hasReasonCol;
  if(!problems && !noReasonCol) return;          // 다 잘 됐으면 조용히 넘어간다

  openModal(`
    <div class="modal-head"><div><h3>퇴원 일괄 업로드 결과</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div style="font-size:13.5px">퇴원 처리 <b>${r.done}</b>명 · 날짜·사유 갱신 <b>${r.updated}</b>명</div>
      ${noReasonCol ? `
      <div style="margin-top:13px;padding:11px 13px;border-radius:11px;background:var(--warn-soft);
                  border:1px solid var(--warn);font-size:12.5px;line-height:1.65">
        <b>퇴원사유 열을 못 찾았습니다.</b><br>
        그래서 전부 <b>개인 사유</b>로 들어갔습니다. 엑셀 첫 줄에
        <b>퇴원사유</b>(또는 <b>사유</b>)라는 열 이름이 있는지 봐주세요.
      </div>` : ''}
      ${box('명단에서 못 찾음','var(--neg)', r.notFoundList,
            '이 학생들은 <b>아무 처리도 안 됐습니다.</b> 이름이 명단과 다르거나 이미 다른 학기에 있는 경우입니다.')}
      ${box('동명이인이라 건너뜀','var(--warn)', r.ambiguousList,
            '엑셀에 <b>회원코드</b>를 넣어 다시 올려주세요.')}
      ${box('사유를 못 알아봐서 비워 둠','var(--warn)', r.reasonOddList,
            '아래 말들이 사유 목록에 없습니다. '+WITHDRAW_REASONS.map(w=>w.label).join(' · ')+' 중에서 골라 적어주세요. (사유는 이 10개로 고정입니다)')}
      ${box('퇴원일을 못 읽어서 비워 둠','var(--warn)', r.dateOddList,
            '퇴원 처리는 됐지만 <b>퇴원일이 비어있습니다.</b> "7/31"처럼 연도 없이 적으면 보통은 읽히는데, 그래도 안 읽히면 명단에서 직접 날짜를 입력해주세요.')}
    </div>
    <div class="modal-foot"><button class="btn primary" onclick="closeModal()">확인</button></div>`);
}
/* 퇴원생 일괄 업로드용 엑셀 양식 다운로드
   (퇴원사유·전출분원 드롭다운이 들어간 정적 파일을 내려줌 — SheetJS 무료판은 드롭다운 생성 불가) */
function downloadWithdrawTemplate(){
  fetch('withdraw_template.xlsx')
    .then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.blob(); })
    .then(blob=>{
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = '퇴원생_일괄업로드_양식.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 1500);
      toast('양식을 다운로드했습니다','ok');
    })
    .catch(err=>{ console.error(err); toast('양식 파일을 찾지 못했습니다','err'); });
}

/* 신규생 일괄 업로드용 엑셀 양식 — 즉석 생성(XLSX). 열: 학생명·회원코드·학교·학년·반이름·담임·등록일·전입여부
   전입여부: 전입생이면 O(또는 전입/Y), 아니면 비움 */
function downloadNewTemplate(){
  try{
    const headers = ['학생명','회원코드','학교','학년','반 이름','담임선생님','반시작일','전입여부'];
    const example = ['홍길동(예시)','','정상중','중2','[DSA1] 김선생반','김선생', today(), ''];
    const guide   = ['← 예시행: 실제 입력 시 지우세요','회원코드 있으면 정확','','','반 이름 그대로','','비우면 오늘 날짜','전입생만 · 온 분원명(예:서수원)'];
    const ws = XLSX.utils.aoa_to_sheet([headers, example, guide]);
    ws['!cols'] = [{wch:16},{wch:14},{wch:10},{wch:8},{wch:22},{wch:14},{wch:12},{wch:20}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '신규생');
    XLSX.writeFile(wb, '신규생_일괄업로드_양식.xlsx');
    toast('양식을 다운로드했습니다','ok');
  }catch(e){ console.error(e); toast('양식 생성 실패 — 새로고침 후 다시 시도','err'); }
}

function importHistory(file, branchId, semId){
  readTable(file, async rows=>{
    if(rows.length<2){ toast('데이터가 없습니다','err'); return; }
    const HDR_MAP = {
      code:['회원코드','코드'],
      name:['이름','학생명'],
      category:['분류','구분'],
      content:['내용','상담내용','상담'],
      date:['날짜','상담일','일자'],
      status:['상태'],
      counselor:['상담자','담임','작성자']
    };
    // 병합 제목행("상담이력")·빈 행을 건너뛰고 진짜 헤더행 찾기 — 최대 6행까지 탐색.
    // 진짜 헤더 = '내용' 열 + (회원코드/이름/날짜 중 하나) 이상. 제목행은 셀 하나("상담이력")뿐이라 자동 배제됨.
    let headRow = -1, idx = null;
    for(let i=0; i<Math.min(6, rows.length-1); i++){
      const cand = mapHeader(rows[i].map(h=>String(h).trim()), HDR_MAP);
      if(cand.content>=0 && (cand.code>=0 || cand.name>=0 || cand.date>=0)){ headRow = i; idx = cand; break; }
    }
    if(headRow<0){ toast('내용 열을 찾지 못했습니다','err'); return; }
    rows = rows.slice(headRow);
    // 이번 업로드를 하나의 배치로 기록
    const batchId = uid('batch');
    let added=0, dup=0, skip=0, notCounsel=0, prevSem=0, misTagCnt=0, noStu=0, noTag=0;
    /* 한 파일에 같은 학생·같은 회차가 여러 줄 들어오는 경우가 있다.
       (8/26 '[MC3] 부재중' → 8/27 '[MC3] 통화 완료…' 처럼 여러 번 시도한 기록)
       예전엔 줄 순서대로 그냥 덮어써서 '파일에서 마지막에 나온 줄'이 이겼다.
       IMS 상담이력은 최신순으로 내려오니까 오래된 '부재중'이 새 상담을 지워버렸다.
       → 일단 다 모아두고, 그 회차의 상담은 '날짜가 가장 늦은 것' 하나로 정한다. */
    const pick = new Map();          // '학생id|회차' → 그 회차로 채택된 한 건
    let rowNo = 0;
    rows.slice(1).forEach(r=>{
      rowNo++;
      // 분류가 '상담'인 건만 반영 (수납/기타/성적 등 제외)
      if(idx.category>=0){
        const cat=String(r[idx.category]||'').trim();
        if(cat && cat!=='상담'){ notCounsel++; return; }
      }
      const code=String(r[idx.code]||'').trim();
      const content=String(r[idx.content]||'').replace(/\\n/g,'\n').trim();
      const date=normDate(String(r[idx.date]||'').trim());
      if(!content){ return; }
      // 학생 매칭 — 회원코드/이름으로 후보를 모으되,
      // '이 분원·이 학기에 실제 재원레코드가 있는 학생'을 우선 연결한다.
      // (같은 학생이 중복 레코드로 여러 id를 갖고 있어도 상담이 엉뚱한 id로 붙지 않게)
      const nm = String(r[idx.name]||'').trim();
      let cands = db.students.filter(s=> code && codeKey(s.code)===codeKey(code));
      if(cands.length===0 && nm) cands = db.students.filter(s=> s.name===nm);
      const stu = cands.find(s=> db.semesterRecords.some(x=>
                    x.studentId===s.id && x.branchId===branchId && x.semesterId===semId))
                || cands.find(s=> db.semesterRecords.some(x=>x.studentId===s.id && x.branchId===branchId))
                || cands[0];
      if(!stu){ skip++; noStu++; return; }
      // 태그로 단계 판정 — 대괄호 안의 모든 단계를 추출.
      // [MC2] 단일은 물론 [HC2+MC2], [HC2/MC2], [HC2,MC2], [HC2 MC2] 같은 복합표기도 각각 인정.
      const tags = [];
      const bracketRe = /\[([^\]]+)\]/g;   // 대괄호 안 내용 통째로
      let bm;
      while((bm = bracketRe.exec(content)) !== null){
        const inner = bm[1].toUpperCase();
        (inner.match(/HC1|HC2|MC1|MC2|MC3/g) || []).forEach(t=> tags.push(t));
      }
      const uniqTags = [...new Set(tags)];
      if(uniqTags.length===0){ skip++; noTag++; return; } // 단계 태그 없는 상담은 완료율과 무관 → 미반영
      uniqTags.forEach(type=>{
        // ★ 회차-월 판정: 이전학기 상담이면 현재 학기 집계에서 제외
        const recForStu = db.semesterRecords.find(x=>x.studentId===stu.id && x.branchId===branchId && x.semesterId===semId);
        const timing = stageTimingCheck(type, date, semId, recForStu && recForStu.enrollDate);
        if(timing==='prev'){ prevSem++; return; }  // 이전 학기 상담 → 현재 학기에 미반영
        const isMistag = (timing==='mistag');      // 오기재 의심 → 저장하되 완료 집계 제외

        // 바로 쓰지 않고 후보로 담아둔다 — 같은 회차가 또 나오면 날짜로 겨룬다
        const k = stu.id+'|'+type;
        const cur = pick.get(k);
        const cand = { stuId:stu.id, type, content, date,
                       counselor:String(r[idx.counselor]||'').trim(), isMistag, rowNo };
        if(!cur || String(date||'') > String(cur.date||'')
                || (String(date||'')===String(cur.date||'') && rowNo > cur.rowNo)){
          pick.set(k, cand);   // 날짜가 더 늦은 것 · 같은 날이면 파일에서 뒤에 나온 것
        }
      });
    });

    // 회차별로 하나씩 정해진 것만 반영한다
    pick.forEach(v=>{
      const prev = db.counselingHistories.find(c=>
        c.studentId===v.stuId && c.branchId===branchId &&
        c.semesterId===semId && c.type===v.type);
      if(prev){
        // 내용·날짜가 같아도 완료판정(mistag)이 달라졌으면 갱신해서 표시를 교정한다.
        // (예전에 오기재로 잘못 저장된 ⚠/✕를 같은 파일 재업로드로 바로잡을 수 있게)
        const sameText    = (prev.content===v.content && prev.date===v.date);
        const sameVerdict = (!!prev.mistag === v.isMistag);
        if(sameText && sameVerdict){ dup++; return; } // 진짜 변화 없음(중복)
        prev.content   = v.content;
        prev.date      = v.date;
        prev.counselor = v.counselor;
        prev.batchId   = batchId;
        prev.mistag    = v.isMistag;
        if(v.isMistag) misTagCnt++;
        added++;  // 갱신도 반영 건수로 카운트
        return;
      }
      db.counselingHistories.push({id:uid('ch'),studentId:v.stuId,branchId,semesterId:semId,
        date:v.date, type:v.type, content:v.content, counselor:v.counselor, batchId, mistag:v.isMistag});
      if(v.isMistag) misTagCnt++;
      added++;
    });
    // 실제로 추가된 게 있을 때만 배치 기록 (전부 중복이면 묶음 안 남김)
    if(added>0){
      db.uploadBatches.push({
        id:batchId, branchId, semesterId:semId, kind:'history',
        fileName:file.name||'상담이력', uploadedAt:nowStamp(),
        added, dup, skip
      });
    }
    showSaving(`상담이력 저장 중… (${added}건, 잠시만요)`);
    const ok = await saveDB();
    hideSaving();
    let extra = '';
    if(prevSem>0) extra += `, 이전학기 제외 ${prevSem}`;
    if(misTagCnt>0) extra += `, 오기재 의심 ${misTagCnt}`;
    if(noTag>0) extra += `, 단계태그없음 ${noTag}`;
    if(notCounsel>0) extra += `, 상담아님 ${notCounsel}`;
    if(ok){
      // '미매칭'은 명단에 없는 학생만 카운트(noStu). 태그없음은 별도 표기.
      toast(`✅ 저장 완료 · 추가 ${added}, 중복 ${dup}, 미매칭 ${noStu}${extra}`,'ok');
    } else {
      toast('❌ 저장 실패 — 다시 업로드해 주세요 (서버에 저장되지 않았습니다)','err');
    }
    render();
  });
}

/* "YYYY-MM-DD HH:MM" 형태의 업로드 시각 */
function nowStamp(){
  const d=new Date(), p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function mapHeader(header, spec){
  const idx={};
  for(const key in spec){
    idx[key] = header.findIndex(h=> spec[key].some(a=> h===a || h.includes(a)));
  }
  return idx;
}
function today(){ const d=new Date(); return d.toISOString().slice(0,10); }
/* "2026.05.31 21:45", "2026-5-3", "2026/12/03" 등 → "YYYY-MM-DD" */
function normDate(s){
  if(!s) return today();
  s=String(s).replace(/[./]/g,'-');
  const m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  return s.trim();
}

/* ----- 신규/퇴원 수동 ----- */
function addNewStudent(){
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const name=el('nsName').value.trim(), code=el('nsCode').value.trim();
  if(!name||!code){ toast('학생명과 회원코드는 필수입니다','err'); return; }
  const enrollDate=el('nsDate').value;  // "2026-07-15" (캘린더 선택값)
  if(!enrollDate){ toast('입학일을 선택하세요','err'); return; }
  // ★ 다음학기 신규생 방지: 입학일이 지금 보고 있는 학기가 아니면 등록 막기
  {
    const p=enrollDate.split('-').map(n=>parseInt(n,10));
    const enrollSem = semesterOfDate(new Date(p[0], (p[1]||1)-1, p[2]||1));
    if(enrollSem && enrollSem.id !== semId){
      const curName=(db.semesters.find(s=>s.id===semId)||{}).name||semId;
      const exists=db.semesters.some(s=>s.id===enrollSem.id);
      openConfirm('학기가 다릅니다',
        `이 학생의 입학일(${enrollDate})은 "${enrollSem.name}" 신규생입니다.\n지금은 "${curName}" 창이에요.\n\n"${enrollSem.name}" 학기로 바꿔서 등록해 주세요.`
        + (exists ? ' (좌측 상단 학기 선택에서 전환)' : `\n\n※ "${enrollSem.name}"가 아직 없으면 학기 선택의 "＋ 다음 학기 추가"로 먼저 만든 뒤 등록하세요.`),
        ()=>closeModal(), {yesLabel:'확인', danger:false});
      return;
    }
  }
  if(db.semesterRecords.some(r=>{const s=getStudent(r.studentId);return s&&s.code===code&&r.branchId===branchId&&r.semesterId===semId;})){
    toast('이미 등록된 회원코드입니다','err'); return; }

  // 반 결정: 드롭다운에서 기존 반 선택 or 새 반 직접 입력
  const csel = el('nsClassSelect');
  const pick = csel ? csel.value : '';
  let className, classLbl, teacher;
  if(pick && pick!=='__new__'){
    // 기존 반 선택 → 그 반의 정확한 className/라벨/담임 사용
    const ref = activeRecordsOf(branchId, semId).find(r=>r.className===pick);
    className = pick;
    classLbl = (ref && ref.classLabel) || classLabel(pick) || pick;
    teacher = (ref && ref.teacher) || '미배정';
  } else if(pick==='__new__'){
    const inClass = el('nsClass').value.trim();
    if(!inClass){ toast('새 반명을 입력하세요','err'); return; }
    className = inClass;
    classLbl = classLabel(inClass) || inClass;
    teacher = el('nsTeacher').value.trim() || '미배정';
  } else {
    // 반 미선택 → '미배정'으로 등록. 나중에 전체명단 업로드 시 실제 반으로 자동 덮어씀.
    className='미배정'; classLbl='미배정'; teacher='미배정';
  }

  let stu=db.students.find(s=>codeKey(s.code)===codeKey(code));
  const formSchool=el('nsSchool').value.trim(), formGrade=el('nsGrade').value.trim();
  /* 2026-12-28 대장 — 다른 분원 학생 코드를 넣으면 한 번 묻는다.
     수원이 겨울 신규생 김승우·박현욱을 넣으면서 남동탄·장안에 다니는 동명이인의 회원코드를 넣었는데,
     아래 '이미 있는 학생(복귀생)' 처리가 아무 말 없이 그 학생의 학교·학년을 덮어썼고, 나중에 코드를 고치자
     그 학생의 점수까지 새 코드로 따라가 두 사람이 한 줄로 합쳐졌다. 그 코드로 이번·직전 학기에 다른 분원
     기록이 있거나, 이미 적힌 학교가 화면에 넣은 학교와 다르면 확인을 받는다(같은 사람이면 '같은 학생 맞음'). */
  if(stu && window._nsCodeOk!==codeKey(code)){
    const prev=prevSemId(semId);
    const other=db.semesterRecords.filter(r=>r.studentId===stu.id&&r.branchId!==branchId&&(r.semesterId===semId||r.semesterId===prev));
    const schDiff=formSchool&&stu.school&&ltSchoolKey(formSchool)!==ltSchoolKey(stu.school);
    if(other.length||schDiff){
      const where=[...new Set(other.map(r=>(getBranch(r.branchId)||{}).name||r.branchId))].join('·');
      openConfirm('이미 있는 회원코드예요',
        `회원코드 ${code} 는 이미 ${stu.name}`+(stu.school?` (${stu.school}${stu.grade?' '+stu.grade:''})`:'')+` 학생 것입니다.`
        +(where?`\n${where}에 다니는 기록이 있어요.`:'')
        +`\n\n같은 학생이 맞으면 계속하세요. 이름만 같은 다른 학생이면 취소하고 IMS에서 이 학생의 회원코드를 다시 확인해 주세요.`
        +`\n(계속하면 그 학생의 학교·학년이 지금 넣은 값으로 바뀝니다)`,
        ()=>{ closeModal(); window._nsCodeOk=codeKey(code); addNewStudent(); },
        {yesLabel:'같은 학생 맞음', danger:true});
      return;
    }
  }
  window._nsCodeOk=null;
  if(!stu){ stu={id:uid('st'),code,name,school:formSchool,grade:formGrade};
    db.students.push(stu); }
  else {
    /* 2026-11-02 — 운영자: 회원코드가 이미 있는 학생(복귀생 등)을 다시 등록할 때,
       화면에 새로 입력한 학교·학년이 무시되고 students 표의 예전 값이 그대로
       남아있었다(초6→중1처럼 자연스럽게 올라간 학생이 돌아왔는데 옛날 학교·학년이
       안 바뀜 — 서수민, 수원금호초/초등6 → 호매실중/중등1). 재등록 시점에 입력한
       값이 최신이니 그걸로 덮어쓴다. 빈칸으로 넘어오면(실수로 안 적은 경우) 기존
       값을 지우지 않고 그대로 둔다. */
    stu.name = name || stu.name;
    stu.school = formSchool || stu.school;
    stu.grade = formGrade || stu.grade;
  }
const isTransferIn = el('nsTransferIn') ? el('nsTransferIn').checked : false;
  const fromBranchId = isTransferIn && el('nsTransferFrom') ? el('nsTransferFrom').value : '';
  const fromBranchName = fromBranchId ? (getBranch(fromBranchId)?.name||'') : '';
  db.semesterRecords.push({id:uid('rec'),studentId:stu.id,branchId,semesterId:semId,
    className,classLabel:classLbl,teacher,
    note:isTransferIn?'전입':'신규생',targetType:'HCMC',status:'active',origin:'new',transferIn:isTransferIn,transferTo:fromBranchId||null,enrollDate});
  const nsMemo = (el('nsMemo')?el('nsMemo').value.trim():'')
    || (isTransferIn?(fromBranchName?`${fromBranchName}에서 전입`:'전입 (수동 등록)'):'수동 등록');
  db.studentMovements.push({id:uid('mv'),studentId:stu.id,branchId,semesterId:semId,type:'new',date:enrollDate,memo:nsMemo});
// 등록한 학생 정보를 문자 카드에 복원하기 위해 저장 (리렌더 후에도 문자 유지)
  msgState.locked = readNsForm();
  toast(`${name} ${isTransferIn?'전입':'신규생'} 등록 완료 — 오른쪽에서 안내 문자를 복사하세요`,'ok');
  /* 레벨테스트에서 '대기'로 잡아둔 예약이 있으면 자동으로 등록완료로 바꾼다.
     (분원이 손으로 등록완료를 찍다가 명단에 없는 채로 남는 사고가 반복됐다) */
  saveDB().then(async ok=>{
    if(!ok) return;
    const res=await ltMarkEnrolled(branchId, semId, stu);
    if(res.ambiguous) ltPickWaitingModal(res.ambiguous, semId, stu);
    else if(res.done) toast(`레벨테스트 예약도 '등록완료'로 바꿨습니다 ✓`,'ok');
  });
  render();
}

/* 퇴원 처리 — 이름/코드 검색 결과 렌더 (동명이인 구분 위해 코드·반·담임 표시) */
function renderWdResults(){
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const q = (el('wdSearch').value||'').trim().toLowerCase();
  const box = el('wdResults');
  if(!q){ box.innerHTML=''; return; }
  const matches = activeRecordsOf(branchId, semId).filter(r=>{
    const s=getStudent(r.studentId); if(!s) return false;
    return s.name.toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q);
  }).sort((a,b)=>{
    const sa=getStudent(a.studentId), sb=getStudent(b.studentId);
    return (sa?sa.name:'').localeCompare(sb?sb.name:'','ko');
  });
  if(matches.length===0){
    box.innerHTML = `<div class="wd-empty">검색 결과가 없습니다</div>`; return;
  }
  box.innerHTML = matches.slice(0,30).map(r=>{
    const s=getStudent(r.studentId);
    return `<div class="wd-item" onclick="pickWdStudent('${r.id}')">
      <div class="wd-main">
        <span class="wd-name">${esc(s.name)}</span>
        <span class="code-chip">${esc(s.code)}</span>
      </div>
      <div class="wd-meta">${esc(r.classLabel||r.className)} · ${esc(r.teacher)} 담임 · ${esc(s.school||'')} ${esc(s.grade||'')}${s.grade?'학년':''}</div>
    </div>`;
  }).join('');
}
/* 검색 결과에서 학생 선택 → 확정 표시 */
function pickWdStudent(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);
  el('wdSelect').value = recId;
  el('wdResults').innerHTML = '';
  el('wdSearch').value = s.name;
  const picked = el('wdPicked');
  picked.style.display='block';
  picked.innerHTML = `<div class="wd-picked-card">
    <div>
      <div class="wd-picked-name">선택됨: <b>${esc(s.name)}</b> <span class="code-chip">${esc(s.code)}</span></div>
      <div class="wd-meta">${esc(rec.classLabel||rec.className)} · ${esc(rec.teacher)} 담임</div>
    </div>
    <button class="btn sm" onclick="clearWdPick()">취소</button>
  </div>`;
}
function clearWdPick(){
  el('wdSelect').value='';
  el('wdPicked').style.display='none';
  el('wdPicked').innerHTML='';
  el('wdSearch').value='';
  el('wdResults').innerHTML='';
}
function toggleWdReason(){
  const isTransfer = el('wdTransfer') ? el('wdTransfer').checked : false;
  const f = el('wdReasonField');
  if(f) f.style.display = isTransfer ? 'none' : '';
}
function withdrawStudent(){
  const recId=el('wdSelect').value;
  if(!recId){ toast('학생을 검색해서 선택하세요','err'); return; }
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec){ toast('학생을 다시 선택하세요','err'); return; }
  const wdDate = el('wdDate').value || today();
  const isTransfer = el('wdTransfer') ? el('wdTransfer').checked : false;
  const toBranchId = isTransfer && el('wdTransferTo') ? el('wdTransferTo').value : '';
  if(isTransfer && !toBranchId){ toast('전출 대상 분원을 선택하세요','err'); return; }

  const reason = (!isTransfer && el('wdReason')) ? el('wdReason').value : '';
  if(!isTransfer && !reason){ toast('퇴원 사유를 선택하세요','err'); return; }

  const toBranchName = toBranchId ? (getBranch(toBranchId)?.name||'') : '';
  rec.status='withdraw';
  rec.withdrawDate=wdDate;
  rec.transfer=isTransfer;
  rec.transferTo=toBranchId||null;
rec.withdrawReason = isTransfer ? null : reason;

  const memo = el('wdMemo').value.trim();
  rec.withdrawMemo = memo;
  const stu=getStudent(rec.studentId);
  db.studentMovements.push({id:uid('mv'),studentId:rec.studentId,branchId:rec.branchId,semesterId:rec.semesterId,
    type:'withdraw',date:wdDate,
    memo:(isTransfer?`[전출→${toBranchName}] `:`[${wdReasonLabel(reason)}] `)+(memo||'퇴원 처리')});
  saveDB(); toast(`${stu.name} ${isTransfer?`${toBranchName}로 전출`:'퇴원'} 처리 완료`,'ok'); render();
}

/* 퇴원·전출 학생 검색 (상태 변경용) */
function renderWcResults(){
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const q = (el('wcSearch').value||'').trim().toLowerCase();
  const box = el('wcResults');
  if(!q){ box.innerHTML=''; return; }
  const matches = recordsOf(branchId, semId).filter(r=>{
    if(r.status!=='withdraw') return false;  // 퇴원·전출 학생만
    const s=getStudent(r.studentId); if(!s) return false;
    return s.name.toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q);
  }).sort((a,b)=>{
    const sa=getStudent(a.studentId), sb=getStudent(b.studentId);
    return (sa?sa.name:'').localeCompare(sb?sb.name:'','ko');
  });
  if(matches.length===0){ box.innerHTML=`<div class="wd-empty">퇴원·전출 학생 중 검색 결과가 없습니다</div>`; return; }
  box.innerHTML = matches.slice(0,30).map(r=>{
    const s=getStudent(r.studentId);
    const badge = r.transfer
      ? '<span class="status-badge" style="background:var(--warn-soft);color:var(--warn)">전출</span>'
      : '<span class="status-badge withdraw">퇴원</span>';
    return `<div class="wd-item" style="cursor:default">
      <div class="wd-main"><span class="wd-name">${esc(s.name)}</span><span class="code-chip">${esc(s.code)}</span> ${badge}</div>
      <div class="wd-meta">${esc(r.classLabel||r.className)} · ${esc(r.teacher)} 담임 · ${esc(r.withdrawDate||'')}</div>
<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
        ${r.transfer
          ? `<button class="btn sm" style="border-color:var(--neg-soft);color:var(--neg)" onclick="convertWithdrawType('${r.id}',false)">→ 일반 퇴원으로</button>`
          : `<button class="btn sm" style="border-color:var(--warn-soft);color:var(--warn)" onclick="convertWithdrawType('${r.id}',true)">→ 전출로</button>`}
        <button class="btn sm" onclick="openEditWithdrawReason('${r.id}')">사유 수정</button>
        <button class="btn sm" style="border-color:var(--pos-soft);color:var(--pos)" onclick="restoreStudent('${r.id}')">재원 복귀</button>
        <button class="btn sm" style="border-color:var(--warn-soft);color:var(--warn)" onclick="reEnrollStudent('${r.id}')">재입회(복귀)</button>
      </div>
    </div>`;
  }).join('');
}
/* 전출 ↔ 일반 퇴원 전환. 전출로 바꿀 땐 목적지 분원을 골라야 함(본사 매칭용). */
function convertWithdrawType(recId, toTransfer){
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);

  // 일반 퇴원으로 되돌리는 건 분원 선택 불필요 — 바로 확인
  if(!toTransfer){
    openConfirm('퇴원 종류 변경',
      `${s.name} (${s.code})을 일반 퇴원으로 변경합니다.\n\n일반 퇴원은 퇴원율에 반영됩니다.`,
      ()=>{
        rec.transfer = false;
        rec.transferTo = null;
        const mv = db.studentMovements.find(m=>m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw');
        if(mv){ mv.memo = (mv.memo||'').replace(/^\[전출[^\]]*\]\s*/,'') || '퇴원 처리'; }
        showSaving('변경 중…');
        saveDB().then(ok=>{ hideSaving(); closeModal();
          toast(ok?`${s.name} 일반 퇴원으로 변경됨`:'저장 실패','ok'); render(); });
      }, {yesLabel:'변경', danger:false});
    return;
  }

  // 전출로 바꿀 땐 목적지 분원 드롭다운이 든 모달
  const branchId = rec.branchId;
  openModal(`
    <div class="modal-head"><div><h3>전출로 변경</h3>
      <div class="mh-sub">${esc(s.name)} (${esc(s.code)})</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <p style="font-size:13px;color:var(--ink-2);line-height:1.6;margin-bottom:12px">전출은 퇴원율 계산에서 제외됩니다. 어느 분원으로 가는지 선택하면 본사에서 전입과 대조할 수 있습니다.</p>
      <div class="field full"><label>전출 대상 분원</label>
        <select id="ctTransferTo">
          <option value="">전출 분원 선택…</option>
          ${db.branches.filter(x=>x.id!==branchId).map(x=>`<option value="${x.id}" ${rec.transferTo===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="ctSave">전출로 변경</button>
    </div>`);
  el('ctSave').onclick = ()=>{
    const toBranchId = el('ctTransferTo').value;
    if(!toBranchId){ toast('전출 대상 분원을 선택하세요','err'); return; }
    const toBranchName = getBranch(toBranchId)?.name||'';
    rec.transfer = true;
    rec.transferTo = toBranchId;
    const mv = db.studentMovements.find(m=>m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw');
    if(mv){ mv.memo = `[전출→${toBranchName}] ` + (mv.memo||'').replace(/^\[전출[^\]]*\]\s*/,''); }
    showSaving('변경 중…');
    saveDB().then(ok=>{ hideSaving(); closeModal();
      toast(ok?`${s.name} ${toBranchName}로 전출 변경됨`:'저장 실패','ok'); render(); });
  };
}
/* 재원 복귀 — 잘못 퇴원시킨 학생 되돌리기 */
function restoreStudent(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);
  openConfirm('재원 복귀',
    `${s.name} (${s.code})을 다시 재원 상태로 되돌립니다.\n\n퇴원·전출 기록이 취소되고 현재 재원생에 다시 포함됩니다.`,
    ()=>{
      rec.status = 'active';
      rec.withdrawDate = null;
      rec.transfer = false;
      // 퇴원 이동이력 제거
      db.studentMovements = db.studentMovements.filter(m=>!(m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw'));
      showSaving('복귀 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`${s.name} 재원 복귀 완료`:'저장 실패','ok'); render(); });
    }, {yesLabel:'재원 복귀', danger:false});
}
/* 재입회(복귀) — 실제 퇴원했다가 다시 등록. 퇴원 기록은 남기고 복귀로 표시(마감표에 퇴원·복귀 둘 다 잡힘) */
function reEnrollStudent(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);
  const wd = rec.withdrawDate || '(기록 없음)';
  openPrompt('재입회(복귀) 처리',
    `${s.name} (${s.code})\n${wd} 퇴원 기록은 그대로 남기고, 복귀(재입회)로 처리합니다.`,
    '',
    (val)=>{
      const m=String(val||'').match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
      if(!m){ toast('복귀 날짜를 선택하세요','err'); return; }
      const enrollDate=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
      if(rec.withdrawDate && enrollDate <= rec.withdrawDate){ toast('복귀일은 퇴원일보다 뒤여야 합니다','err'); return; }
      rec.status='active';           // 현재 재원생으로
      rec.origin='return';           // 복귀 배지 + 마감표 복귀(신규성) 카운트
      rec.transfer=false; rec.transferIn=false;
      rec.enrollDate=enrollDate;     // 복귀일 (마감표 복귀 월 배치)
      // rec.withdrawDate 는 그대로 보존 → 퇴원도 마감표에 계속 잡힘
      rec.targetType='HCMC';
      // 복귀 이동이력 추가(기존 퇴원 이력은 유지)
      db.studentMovements.push({id:uid('mv'),studentId:rec.studentId,branchId:rec.branchId,semesterId:rec.semesterId,type:'return',date:enrollDate,memo:'재입회(복귀) 처리'});
      showSaving('재입회 처리 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`${s.name} 재입회(복귀) 처리 완료`:'저장 실패','ok'); render(); });
    },
    { inputType:'date', label:'복귀(재입회) 날짜', hint:'실제로 다시 등원한 날짜를 선택하세요. 퇴원일보다 뒤여야 합니다.', okLabel:'복귀 처리' });
}
/* 전입 → 일반 신규 전환 — '전입' 표시를 취소하고 순수 신규로. 출발분원 정보 제거, 집계도 전입→신규로 이동 */
/* 신규생 입학 취소 —
   이 학기 등록 기록을 지우고, 레벨테스트 예약이 있으면 '미등록'으로 처리한다.
   (대기자가 0명이면 대기명단 화면이 아예 안 떠서 취소할 데가 없어 여기에 둔다) */
function cancelEnroll(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId); if(!rec) return;
  const s=getStudent(rec.studentId)||{};
  const semNm=(db.semesters.find(x=>x.id===rec.semesterId)||{}).name || rec.semesterId;
  const cls=rec.classLabel||rec.className||'미배정';
  openModal(`
    <div class="modal-head"><div><h3>입학 취소</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div style="font-size:14.5px;font-weight:800;color:var(--ink)">${esc(s.name||'')} <span style="font-size:12px;font-weight:600;color:var(--ink-3)">${esc(s.code||'')}</span></div>
      <div style="font-size:12.5px;color:var(--ink-3);margin-top:2px">${esc(semNm)} · ${esc(cls)}</div>
      <div style="margin-top:14px;background:#FDECF1;border-left:3px solid #C0504D;border-radius:0 10px 10px 0;padding:12px 14px;font-size:13px;color:#8D3550;line-height:1.75">
        <b>수업을 한 번도 듣지 않고 취소한 학생만</b> 이 버튼을 쓰세요.<br>
        <b>하루라도 수업을 들었다면</b> 여기가 아니라 <b>학생관리 → 퇴원 처리</b>로 진행해야 합니다.<br>
        여기서 취소하면 등록 기록 자체가 지워져서 <b>퇴원 통계에 안 잡힙니다.</b>
      </div>
      <div style="margin-top:12px;font-size:12.5px;color:var(--ink-2);line-height:1.9">
        · <b>${esc(cls)}</b> 반에서 빠지고 신규생 명단에서 사라집니다.<br>
        · 레벨테스트 예약이 있으면 <b>미등록</b>(사유: 입학 취소)으로 바뀝니다.
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">닫기</button>
      <button class="btn" id="cancelEnrollYes" style="background:var(--neg);color:#fff;border-color:var(--neg)">입학 취소</button>
    </div>`);
  el('cancelEnrollYes').onclick = ()=>{
    const brId=rec.branchId, semId=rec.semesterId;
    db.semesterRecords = db.semesterRecords.filter(x=>x.id!==recId);
    db.studentMovements = db.studentMovements.filter(m=>
      !(m.studentId===rec.studentId && m.branchId===brId && m.semesterId===semId && m.type==='new'));
    showSaving('입학 취소 중…');
    saveDB().then(async ok=>{
      if(ok) await ltMarkNotEnrolled(brId, semId, s);
      hideSaving(); closeModal();
      toast(ok?`${s.name||''} 입학 취소 완료`:'저장 실패', ok?'ok':'err'); render();
    });
  };
}

/* 레벨테스트 예약을 '미등록'으로 — 예약이 없으면 조용히 넘어간다.
   대기 학기는 지우지 않는다. 그래야 전형 현황에서 '이 학기 미등록'으로 잡힌다. */
async function ltMarkNotEnrolled(brId, semId, stu){
  try{
    let q=sb.from('level_test_reservations')
      .update({ enrolled:'not_enrolled', wait_semester:semId, not_enrolled_reason:'입학 취소' })
      .eq('branch_id', brId).eq('enrolled','enrolled');
    q = (stu && stu.code) ? q.eq('student_code', stu.code) : q.eq('student_name', (stu&&stu.name)||'');
    const { error }=await q;
    if(error) throw error;
  }catch(e){ console.warn('레벨테스트 예약 미등록 처리 건너뜀', e); }
}

/* ============================================================================
   레벨테스트 '대기' 예약 → 실제로 등록되면 자동으로 '등록완료'
   ----------------------------------------------------------------------------
   왜 필요한가
     10월에 오기로 한 학생은 9월 시점에 등록도 미등록도 아닌 '대기'다.
     그런데 실제로 와서 신규생으로 등록해도 레벨테스트 예약은 계속 '대기'로 남아서,
     어드민 전형 현황의 등록률이 실제보다 낮게 나왔다. 반대로 미리 '등록완료'로
     찍어두면 학기 명단에는 아무것도 없어서 '명단 누락'으로 떴다. (운정2 한혜수 건)
     그래서 등록완료는 사람이 찍는 게 아니라, 실제 등록이 일어날 때 자동으로 붙인다.

   사람을 어떻게 맞추나
     예약에는 회원코드가 없다(IMS 임시등록 중단). 그래서 이름으로 후보를 모으고,
     학교·학년이 양쪽에 다 있는데 서로 다르면 다른 사람으로 보고 뺀다.
     그래도 둘 이상 남으면 동명이인일 수 있으니 사람이 고르게 한다.
     (전체명단 일괄 업로드에서는 물어볼 수 없으니 그냥 건너뛴다 — 잘못 붙이는 것보다 낫다)
   ============================================================================ */
/* 전화번호 비교 — '010-1234-5678' '01012345678' '1012345678'(앞 0 빠짐) 을 같은 번호로 보고, 칸에 여러 번호가 적혀 있으면 전부 꺼낸다.
   레벨테스트 예약에는 회원코드가 없고 학부모 연락처는 반드시 있어서, 전체명단의 '연락처'와 맞추는 가장 믿을 만한 열쇠다.
   (통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 함수가 있다 — 고치면 양쪽 다) */
function phoneKeys(v){
  const out=[];
  String(v||'').replace(/0?1[0-9][-\s.]?\d{3,4}[-\s.]?\d{4}/g, m=>{
    let d=m.replace(/\D/g,''); if(d.length===10&&d[0]==='1') d='0'+d;
    if((d.length===10||d.length===11)&&out.indexOf(d)<0) out.push(d); return m; });
  return out;
}
function ltNorm(v){ return String(v||'').replace(/\s/g,'').toLowerCase(); }
/* '초등5' '초5' '5' → '초5' 처럼 같은 것으로 본다 */
function ltGradeKey(g){
  g=String(g||'').trim(); let m;
  if(m=g.match(/초\s*등?\s*(\d)/)) return '초'+m[1];
  if(m=g.match(/중\s*등?\s*(\d)/)) return '중'+m[1];
  if(m=g.match(/고\s*등?\s*(\d)/)) return '고'+m[1];
  if(m=g.match(/^(\d)$/))          return '초'+m[1];
  return ltNorm(g);
}
/* '나루초' '나루초등학교' → '나루' */
function ltSchoolKey(v){ return ltNorm(v).replace(/(초등학교|중학교|고등학교|초교|중교|초등|중등|고등|초|중|고)$/,''); }
async function ltFetchAll(brId){
  const { data, error } = await sb.from('level_test_reservations')
    .select('id,student_code,student_name,school,grade,parent_phone,reserved_date,wait_semester,enrolled,not_enrolled_reason')
    .eq('branch_id', brId);
  if(error) throw error;
  return data||[];
}
/* 예약 날짜 → 그 시험이 속한 학기 순번 (연도*4 + 봄0 여름1 가을2 겨울3)
   ★ 학사관리의 semesterOfDate()는 여기 쓰면 안 된다. 그건 '반 시작일'용이라
     학기 마지막 주(8/28 같은)를 다음 학기로 당겨 버린다. 시험 날짜에 그러면
     8월 응시자가 가을 시험이 돼 전형 집계가 통째로 어긋난다. */
function ltSemRankOfDate(ds){
  const m=String(ds||'').match(/(\d{4})-(\d{1,2})/); if(!m) return null;
  const y=+m[1], mo=+m[2];
  if(mo>=3 && mo<=5)  return y*4+0;
  if(mo>=6 && mo<=8)  return y*4+1;
  if(mo>=9 && mo<=11) return y*4+2;
  return (mo===12 ? y : y-1)*4 + 3;      // 1·2월은 직전 해 겨울
}
function ltSemRankOfId(id){
  const m=String(id||'').match(/sem_(\d{4})_(spring|summer|fall|winter)/); if(!m) return null;
  return (+m[1])*4 + {spring:0,summer:1,fall:2,winter:3}[m[2]];
}
/* '아직 결과가 안 정해진 예약'과 '이미 정해진 예약'을 갈라 놓는다.

   ── 왜 그냥 '대기'(pending)까지 보나
   분원은 대개 시험 결과만 넣고 등록 여부는 손대지 않는다 — '대기'인 채로 둔다.
   그 학생이 실제로 와서 신규생으로 등록해도 예약이 '대기'로 남으면
   레벨테스트 등록률이 실제보다 계속 낮게 나온다. 그래서 '다음학기 대기'뿐 아니라
   손 안 댄 '대기'도 자동 반영 대상으로 본다.

   ── 왜 기간을 자르나
   몇 학기 전에 보고 흐지부지된 예약까지 끌어다 붙이면, 엉뚱한 시험이
   이 학기 전형으로 잡혀 등록률이 부풀려진다. 그래서 손 안 댄 '대기'는
   '이 학기에 본 시험'과 '직전 학기에 본 시험'까지만 본다.
   ('다음학기 대기'는 분원이 직접 오기로 약속받은 건이라 기간을 안 자른다)

   ── 왜 settled 를 따로 빼나
   이미 결과가 정해진 예약이 있는 학생은 아예 손대지 않는다.
   동명이인일 때 엉뚱한 사람의 예약을 끌어다 붙이는 걸 막는 안전장치다. */
const LT_AUTO_REASON='기간 경과(자동)';   // 통합관리 app.js 의 ltAutoNotEnrolled 가 붙이는 사유 — 같은 글자여야 한다
function ltSplit(list, semId){
  const target=ltSemRankOfId(semId);
  const inWindow = x =>{
    const ex=ltSemRankOfDate(x.reserved_date);
    return (target!=null && ex!=null) && (ex===target || ex===target-1);
  };
  return {
    /* 시험 본 지 60일 넘어 '자동 미등록'이 된 예약은 사람이 정한 게 아니라서, 그 학생이 실제로 명단에 올라오면 다시 되살린다.
       예전엔 미등록은 전부 '정해진 예약'으로 봐서 자동 미등록이 된 학생이 나중에 와도 등록완료로 안 붙었다. */
    waiting: list.filter(x=> x.enrolled==='waiting_next'
                          || ((!x.enrolled || x.enrolled==='pending'
                               || (x.enrolled==='not_enrolled' && x.not_enrolled_reason===LT_AUTO_REASON)) && inWindow(x))),
    settled: list.filter(x=> x.enrolled && x.enrolled!=='waiting_next' && x.enrolled!=='pending'
                          && !(x.enrolled==='not_enrolled' && x.not_enrolled_reason===LT_AUTO_REASON && inWindow(x)))
  };
}
function ltMatchWaiting(list, stu){
  const code=String((stu&&stu.code)||'').trim();
  if(code && !/^임시-/.test(code)){
    const byCode=list.filter(x=> String(x.student_code||'').trim()===code);
    if(byCode.length) return byCode;
  }
  const nm=ltNorm(stu&&stu.name);
  if(!nm) return [];
  const cand=list.filter(x=> ltNorm(x.student_name)===nm);
  /* 이름이 같은 후보가 있고 학부모 연락처까지 같으면 그 사람이다 — 동명이인·학교 오타에도 흔들리지 않는다.
     연락처가 한쪽에 없거나 안 맞으면 예전처럼 이름·학교·학년으로 본다. */
  const pk=phoneKeys(stu&&stu.parentPhone);
  if(pk.length){
    const byPhone=cand.filter(x=> phoneKeys(x.parent_phone).some(k=>pk.indexOf(k)>=0));
    if(byPhone.length) return byPhone;
  }
  if(cand.length<2) return cand;
  const sk=ltSchoolKey(stu.school), gk=ltGradeKey(stu.grade);
  const narrowed=cand.filter(x=>{
    const xs=ltSchoolKey(x.school), xg=ltGradeKey(x.grade);
    if(sk && xs && sk!==xs) return false;
    if(gk && xg && gk!==xg) return false;
    return true;
  });
  return narrowed.length ? narrowed : cand;
}
/* wait_semester(대기 학기)는 '대기를 거쳐서 온 학생'에게만 남긴다.
   같은 학기에 시험 보고 그 학기에 바로 등록한 학생까지 '대기 → 가을 등록'으로 적으면
   거치지도 않은 대기를 거친 것처럼 보이고, 전형 현황(=다음 학기 모집)에도 잘못 끼어든다. */
async function ltSetEnrolled(res, semId){
  const patch={ enrolled:'enrolled', not_enrolled_reason:null };
  const ex=ltSemRankOfDate(res.reserved_date), tg=ltSemRankOfId(semId);
  const wentThroughWait = (res.enrolled==='waiting_next') || !!res.wait_semester
                          || (ex!=null && tg!=null && ex<tg);
  if(wentThroughWait) patch.wait_semester=semId;
  const { error }=await sb.from('level_test_reservations').update(patch).eq('id', res.id);
  if(error) throw error;
}
/* 한 명 등록했을 때 — 후보가 딱 하나면 바로, 둘 이상이면 고르게 한다 */
async function ltMarkEnrolled(brId, semId, stu){
  try{
    const {waiting, settled}=ltSplit(await ltFetchAll(brId), semId);
    if(!waiting.length) return {done:0};
    if(ltMatchWaiting(settled, stu).length) return {done:0};   // 이미 결과가 정해진 학생
    const cand=ltMatchWaiting(waiting, stu);
    if(cand.length===1){ await ltSetEnrolled(cand[0], semId); return {done:1}; }
    if(cand.length>1)  return {done:0, ambiguous:cand};
    return {done:0};
  }catch(e){ console.warn('레벨테스트 예약 등록완료 처리 건너뜀', e); return {done:0}; }
}
let _ltPickCand=[];   // 팝업에 띄운 후보 (id만 넘기면 예약 내용을 잃어버려서 들고 있는다)
function ltPickWaitingModal(cand, semId, stu){
  _ltPickCand=cand;
  const semNm=(db.semesters.find(x=>x.id===semId)||{}).name||semId;
  const rows=cand.map(x=>{
    const st = x.enrolled==='waiting_next' ? '다음학기 대기' : '대기';
    const meta=[x.school, x.grade, x.parent_phone, String(x.reserved_date||'').slice(0,10)+' 응시 · '+st]
      .filter(Boolean).map(esc).join(' · ');
    return `<button class="btn" style="width:100%;text-align:left;margin-top:8px;padding:11px 13px;line-height:1.6"
      onclick="ltPickWaitingPick('${x.id}','${semId}')">
      <div style="font-weight:800">${esc(x.student_name||'')}</div>
      <div style="font-size:12px;color:var(--ink-2)">${meta||'추가 정보 없음'}</div></button>`;
  }).join('');
  openModal(`
    <div class="modal-head"><div><h3>같은 이름의 대기 학생이 여러 명입니다</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <p style="font-size:13.5px;color:var(--ink-2);line-height:1.7">
        방금 등록한 <b>${esc((stu&&stu.name)||'')}</b> 학생이 아래 중 누구인가요?<br>
        고르면 그 레벨테스트 예약이 <b>${esc(semNm)} 등록완료</b>로 바뀝니다.<br>
        <span style="color:var(--ink-3)">모르겠으면 닫아도 됩니다 — 등록 자체는 이미 끝났습니다.</span>
      </p>
      ${rows}
    </div>
    <div class="modal-foot"><button class="btn" onclick="closeModal()">닫기 (그냥 두기)</button></div>`);
}
async function ltPickWaitingPick(resId, semId){
  const res=_ltPickCand.find(x=>x.id===resId); if(!res) return;
  try{ await ltSetEnrolled(res, semId); closeModal(); toast('레벨테스트 예약을 등록완료로 바꿨습니다','ok'); }
  catch(e){ console.error('레벨테스트 등록완료 실패', e); toast('레벨테스트 예약 변경 실패','err'); }
}
/* 전체명단 업로드 뒤 한꺼번에 — 애매한 건 손대지 않는다 */
async function ltSyncEnrolledBulk(brId, semId){
  try{
    const {waiting, settled}=ltSplit(await ltFetchAll(brId), semId);
    if(!waiting.length) return 0;
    const recs=(db.semesterRecords||[]).filter(r=> r.branchId===brId && r.semesterId===semId
      && r.status==='active' && (r.kind||'regular')!=='exam' && (r.origin==='new'||r.origin==='return'));
    const used=new Set(); let n=0;
    for(const r of recs){
      const stu=getStudent(r.studentId); if(!stu) continue;
      if(ltMatchWaiting(settled, stu).length) continue;   // 이미 결과가 정해진 학생은 손대지 않는다
      const cand=ltMatchWaiting(waiting.filter(x=>!used.has(x.id)), stu);
      if(cand.length!==1) continue;                        // 동명이인 등 애매하면 건드리지 않는다
      used.add(cand[0].id);
      await ltSetEnrolled(cand[0], semId); n++;
    }
    return n;
  }catch(e){ console.warn('레벨테스트 예약 일괄 동기화 건너뜀', e); return 0; }
}
function convertTransferInToNew(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s=getStudent(rec.studentId);
  const from = rec.transferTo ? (getBranch(rec.transferTo)?.name||'') : '';
  openConfirm('일반 신규로 전환',
    `${s.name} (${s.code})\n\n'전입${from?` (${from}에서)`:''}' 표시를 취소하고 일반 신규생으로 바꿉니다.\n출발분원 정보가 지워지고, 전입 집계에서 신규 집계로 옮겨집니다.`,
    ()=>{
      rec.transferIn=false;
      rec.transferTo=null;
      if(rec.origin!=='return') rec.origin='new';   // 신규 유지
      if(rec.note==='전입') rec.note='신규생';
      // 이동이력 메모의 '전입' 흔적 정리
      const mv=db.studentMovements.find(m=>m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='new');
      if(mv && /전입/.test(mv.memo||'')) mv.memo='신규 등록';
      showSaving('전환 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`${s.name} 일반 신규로 전환 완료`:'저장 실패','ok'); render(); });
    }, {yesLabel:'일반 신규로 전환', danger:false});
}
/* 전입 출발분원 / 전출 도착분원 변경 */
function setTransferBranch(recId, bid){
  const rec=db.semesterRecords.find(r=>r.id===recId); if(!rec) return;
  rec.transferTo = bid || null;
  showSaving('분원 저장…');
  saveDB().then(ok=>{ hideSaving(); toast(ok?'분원 변경됨 ✓':'저장 실패', ok?'ok':'err'); render(); });
}
/* 전출 취소 → 일반 퇴원 (전출 표시 제거, 퇴원율에 반영) */
function cancelTransferOut(recId){
  const rec=db.semesterRecords.find(r=>r.id===recId); if(!rec) return;
  const s=getStudent(rec.studentId);
  openConfirm('전출 취소 → 일반 퇴원',
    `${s.name} (${s.code})\n\n전출 표시를 취소하고 일반 퇴원으로 바꿉니다. 도착분원 정보가 지워지고, 퇴원율에 반영됩니다.`,
    ()=>{
      rec.transfer=false; rec.transferTo=null;
      showSaving('변경 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`${s.name} 일반 퇴원으로 변경`:'저장 실패','ok'); render(); });
    }, {yesLabel:'일반 퇴원으로', danger:false});
}
/* 퇴원/전출 사유 수정 — 이동이력 메모에서 [전출→분원] 표시는 보존하고 사유 부분만 교체 */
function openEditWithdrawReason(recId){
  const rec = db.semesterRecords.find(r=>r.id===recId);
  if(!rec) return;
  const s = getStudent(rec.studentId);
  const mv = db.studentMovements.find(m=>m.studentId===rec.studentId && m.branchId===rec.branchId && m.semesterId===rec.semesterId && m.type==='withdraw');
  // 현재 메모에서 [전출→…] 접두사 떼고 순수 사유만 뽑음
  const rawMemo = (mv && mv.memo) || '';
  const prefixMatch = rawMemo.match(/^(\[전출[^\]]*\]\s*)/);
  const prefix = prefixMatch ? prefixMatch[1] : '';
  let curReason = rawMemo.replace(/^\[전출[^\]]*\]\s*/,'');
  if(curReason==='퇴원 처리') curReason = '';  // 기본 메모면 빈칸으로 보여줌

  openModal(`
    <div class="modal-head"><div><h3>퇴원 사유 수정</h3>
      <div class="mh-sub">${esc(s.name)} (${esc(s.code)})${rec.transfer?' · 전출':''}</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="field full"><label>퇴원${rec.transfer?'/전출':''} 사유</label>
        <input id="ewReason" placeholder="예: 타지역 이사" value="${esc(curReason)}">
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="ewSave">저장</button>
    </div>`);
  el('ewSave').onclick = ()=>{
    const reason = el('ewReason').value.trim() || '퇴원 처리';
    if(mv){
      mv.memo = prefix + reason;
    } else {
      // 이동이력이 없으면 새로 만들어줌
      db.studentMovements.push({id:uid('mv'),studentId:rec.studentId,branchId:rec.branchId,semesterId:rec.semesterId,
        type:'withdraw',date:rec.withdrawDate||today(),memo:prefix+reason});
    }
    showSaving('사유 수정 중…');
    saveDB().then(ok=>{ hideSaving(); closeModal();
      toast(ok?`${s.name} 사유 수정됨`:'저장 실패','ok'); render(); });
  };
}
/* 담임 변경 — 반 선택 시 현재 담임 자동 표시 */
function onTcClassChange(){
  const sel = el('tcClass');
  const opt = sel.options[sel.selectedIndex];
  el('tcFrom').value = opt ? (opt.dataset.teacher||'') : '';
}
/* 재원생 정보수정(반 이동) — 이름/코드 검색 결과 렌더 (퇴원 처리 검색과 동일한 패턴) */
function renderSiResults(){
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const q=(el('siSearch').value||'').trim().toLowerCase();
  const box=el('siResults');
  if(!q){ box.innerHTML=''; return; }
  const matches=activeRecordsOf(branchId,semId).filter(r=>{
    const s=getStudent(r.studentId); if(!s) return false;
    return s.name.toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q);
  }).sort((a,b)=>{ const sa=getStudent(a.studentId), sb=getStudent(b.studentId); return (sa?sa.name:'').localeCompare(sb?sb.name:'','ko'); });
  if(matches.length===0){ box.innerHTML=`<div class="wd-empty">검색 결과가 없습니다</div>`; return; }
  box.innerHTML = matches.slice(0,30).map(r=>{
    const s=getStudent(r.studentId);
    return `<div class="wd-item" onclick="pickSiStudent('${s.id}')">
      <div class="wd-main"><span class="wd-name">${esc(s.name)}</span><span class="code-chip">${esc(s.code)}</span></div>
      <div class="wd-meta">${esc(r.classLabel||r.className)} · ${esc(r.teacher)} 담임 · ${esc(s.school||'')} ${esc(s.grade||'')}</div>
    </div>`;
  }).join('');
}
/* 검색 결과에서 학생 선택 → 정보수정 폼 + 반 이동 폼을 같이 띄운다 */
function pickSiStudent(studentId){
  el('siSearch').value='';
  el('siResults').innerHTML='';
  renderSiPicked(studentId);
}
function clearSiPick(){
  el('siSearch').value='';
  el('siResults').innerHTML='';
  el('siPicked').innerHTML='';
}
function renderSiPicked(studentId){
  const s=getStudent(studentId); if(!s){ el('siPicked').innerHTML=''; return; }
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const rec=activeRecordsOf(branchId,semId).find(r=>r.studentId===studentId);
  const classMap=new Map();
  activeRecordsOf(branchId,semId).forEach(r=>{ if(!classMap.has(r.className)) classMap.set(r.className,{className:r.className,label:r.classLabel||r.className,teacher:r.teacher}); });
  const classList=[...classMap.values()].sort((a,b)=>a.label.localeCompare(b.label,'ko'));
  const grades=['초등1','초등2','초등3','초등4','초등5','초등6','중등1','중등2','중등3'];
  // 같은 학생·같은 날·같은 반 이동이 두 번 저장된 건 한 줄로만 보여준다 (반이동 패널과 동일한 중복 제거 규칙)
  const _hSeen=new Set();
  const moves=(db.studentMovements||[]).filter(m=>{
    if(!(m.type==='classChange' && m.studentId===studentId && m.branchId===branchId && m.semesterId===semId)) return false;
    let i={}; try{ i=JSON.parse(m.memo||'{}'); }catch(e){}
    const k=[m.date||'', i.fromTeacher||'', i.toTeacher||''].join('|');
    if(_hSeen.has(k)) return false;
    _hSeen.add(k); return true;
  }).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  el('siPicked').innerHTML = `
    <div class="wd-picked-card" style="margin-top:10px">
      <div>
        <div class="wd-picked-name">선택됨: <b>${esc(s.name)}</b> <span class="code-chip">${esc(s.code)}</span></div>
        <div class="wd-meta">${rec?esc(rec.classLabel||rec.className)+' · '+esc(rec.teacher)+' 담임':'이 학기 재원 기록 없음'}</div>
      </div>
      <button class="btn sm" onclick="clearSiPick()">취소</button>
    </div>
    <div style="margin-top:14px">
      <div class="form-row">
        <div class="field"><label>이름</label><input id="siName" value="${esc(s.name)}"></div>
        <div class="field"><label>회원코드</label><input id="siCode" value="${esc(s.code||'')}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>학교</label><input id="siSchool" value="${esc(s.school||'')}"></div>
        <div class="field"><label>학년</label>
          <select id="siGrade">
            <option value="">학년 선택…</option>
            ${grades.map(g=>`<option value="${g}" ${s.grade===g?'selected':''}>${g}</option>`).join('')}
          </select>
        </div>
      </div>
      <button class="btn primary" style="width:100%" onclick="saveStudentInfo('${studentId}')">정보 저장</button>
    </div>
    ${rec ? `
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">
      <div style="font-size:12.5px;font-weight:700;color:var(--ink-2);margin-bottom:8px">반 이동</div>
      <div class="form-row">
        <div class="field"><label>새 반</label>
          <select id="siToClass">
            <option value="">반 선택…</option>
            ${classList.map(c=>`<option value="${esc(c.className)}" ${c.className===rec.className?'disabled':''}>${esc(c.label)} · ${esc(c.teacher)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>이동일</label><input id="siMoveDate" type="date" value="${today()}"></div>
      </div>
      <button class="btn" style="width:100%" onclick="moveStudentDirect('${studentId}')">반 이동 등록</button>
    </div>` : ''}
    ${moves.length ? `
    <div style="margin-top:16px"><div style="font-size:12px;font-weight:700;color:var(--ink-2);margin-bottom:8px">이 학생 반 이동 이력</div>
      ${moves.map(m=>{ let info={}; try{info=JSON.parse(m.memo||'{}');}catch(e){}
        return `<div class="tc-hist">
          <span class="tc-flow">${esc(info.fromLabel||info.fromClass||'')} → <b>${esc(info.toLabel||info.toClass||'')}</b></span>
          <span class="tc-date num">${esc(m.date||'')}</span>
          <button class="tc-del" onclick="cancelClassMove('${m.id}')">이동 취소</button>
        </div>`;
      }).join('')}
    </div>` : ''}
  `;
}
/* 재원생 정보수정 저장 — 이름·회원코드·학교·학년을 students 레코드에 직접 반영.
   회원코드는 다른 분원에서 명단 매칭(이름 없이 코드로만)에 쓰이기 때문에, 이미 쓰는 학생이
   있으면 경고만 하고 막지는 않는다(김규빈 중복 사고 — sql/fix_kim_gyubin_dup_student.sql). */
function saveStudentInfo(studentId){
  const s=getStudent(studentId); if(!s){ toast('학생을 찾을 수 없습니다','err'); return; }
  const name=el('siName').value.trim(), code=el('siCode').value.trim(), school=el('siSchool').value.trim(), grade=el('siGrade').value;
  if(!name){ toast('이름을 입력하세요','err'); return; }
  if(!code){ toast('회원코드를 입력하세요','err'); return; }
  const dup = code!==s.code && db.students.some(x=>x.id!==studentId && codeKey(x.code)===codeKey(code));
  const doSave = ()=>{
    closeModal();
    const oldCode=s.code;   // 회원코드를 고치면 점수 등 '코드 글자'로 붙은 기록도 따라가야 한다(migrateCodeKeyedRows)
    s.name=name; s.code=code; s.school=school; s.grade=grade;
    /* 학년은 학기 기록(rec.grade)에도 따로 들어 있고 화면은 그쪽을 먼저 읽는다 — 학생 정보만 고치면 신규생 명단·반 명단에 옛 학년이 그대로 떴다(서수원 겨울 장하준, 2026-12-11).
       그래서 지금 보고 있는 학기의 이 학생 기록에도 같이 쓴다(다른 학기는 그 학기 학년 그대로). */
    (db.semesterRecords||[]).forEach(r=>{ if(r.studentId===studentId && r.semesterId===state.semId && r.grade) r.grade=grade; });
    showSaving('저장 중…');
    saveDB().then(async ok=>{
      if(ok && codeKey(oldCode)!==codeKey(code)) await migrateCodeKeyedRows([{from:oldCode,to:code}]);
      hideSaving(); toast(ok?'학생 정보 저장됨':'저장 실패, 다시 시도하세요', ok?'ok':'err');
      if(ok){ render(); renderSiPicked(studentId); } });
  };
  if(dup){
    openConfirm('회원코드 중복', `회원코드 "${esc(code)}"는 이미 다른 학생이 쓰고 있어요. 그래도 저장할까요?\n(같은 코드를 두 학생이 쓰면 나중에 명단 매칭이 꼬일 수 있어요)`, doSave, {yesLabel:'그래도 저장', danger:true});
  } else {
    doSave();
  }
}
/* 반 이동 등록 — 검색으로 이미 학생을 알고 있으니 현재 반을 바로 찾는다 (반이름·라벨·담임 갱신 + 이동 이력) */
function moveStudentDirect(studentId){
  const branchId=stuMgmtBranchId(), semId=state.semId;
  const rec=activeRecordsOf(branchId,semId).find(r=>r.studentId===studentId);
  if(!rec){ toast('학생 기록을 찾을 수 없습니다','err'); return; }
  const toCn=el('siToClass').value, date=el('siMoveDate').value||today();
  if(!toCn){ toast('새 반을 선택하세요','err'); return; }
  const fromCn=rec.className;
  if(fromCn===toCn){ toast('현재 반과 새 반이 같습니다','err'); return; }
  const target = activeRecordsOf(branchId,semId).find(r=>r.className===toCn)
    || db.semesterRecords.find(r=>r.branchId===branchId&&r.semesterId===semId&&r.className===toCn);
  const toLabel = target ? (target.classLabel||toCn) : toCn;
  const toTeacher = target ? (target.teacher||'') : '';
  const fromLabel = rec.classLabel||fromCn, fromTeacher = rec.teacher||'';
  // 같은 학생을 같은 날 같은 반으로 옮긴 기록이 이미 있으면 또 만들지 않는다 (인원마감 이중 계산 방지)
  const dupMv = (db.studentMovements||[]).some(m=>{
    if(!(m.type==='classChange' && m.studentId===studentId && m.branchId===branchId
      && m.semesterId===semId && (m.date||'')===date)) return false;
    let i={}; try{ i=JSON.parse(m.memo||'{}'); }catch(e){}
    return (i.fromClass===fromCn && i.toClass===toCn)
        || (i.fromTeacher===fromTeacher && i.toTeacher===toTeacher);
  });
  if(dupMv){ toast('이미 같은 날짜로 저장된 반 이동입니다','err'); return; }
  db.studentMovements.push({ id:uid('mv'), studentId, branchId, semesterId:semId, type:'classChange', date,
    memo:JSON.stringify({fromClass:fromCn,fromLabel,toClass:toCn,toLabel,fromTeacher,toTeacher}) });
  rec.className=toCn; rec.classLabel=toLabel; rec.teacher=toTeacher;   // MC/상담기록은 studentId 기준이라 자동으로 따라옴
  showSaving('반 이동 저장 중…');
  saveDB().then(ok=>{ hideSaving(); toast(ok?`반 이동 완료 · ${fromLabel} → ${toLabel}`:'저장 실패, 다시 시도하세요', ok?'ok':'err');
    if(ok){ render(); renderSiPicked(studentId); } });
}
/* 반 이동 취소 — 이력 삭제 + 학생을 이전 반으로 되돌림 */
function cancelClassMove(id){
  const mv=(db.studentMovements||[]).find(m=>m.id===id); if(!mv) return;
  let info={}; try{info=JSON.parse(mv.memo||'{}');}catch(e){}
  openConfirm('반 이동 취소',
    `「${info.fromLabel||''} → ${info.toLabel||''}」 이동을 취소하고 이전 반으로 되돌릴까요?`,
    ()=>{
      const rec=db.semesterRecords.find(r=>r.studentId===mv.studentId && r.branchId===mv.branchId && r.semesterId===mv.semesterId && r.status==='active');
      if(rec && info.fromClass){ rec.className=info.fromClass; rec.classLabel=info.fromLabel||info.fromClass; if(info.fromTeacher) rec.teacher=info.fromTeacher; }
      db.studentMovements=db.studentMovements.filter(m=>m.id!==id);
      showSaving('되돌리는 중…');
      saveDB().then(ok=>{ hideSaving(); toast(ok?'반 이동 취소됨':'저장 실패',ok?'ok':'err'); render(); });
    });
}
/* 담임이 바뀌면 이전 담임이 해 둔 교재 배부·수령 확인과 실라버스를 새 담임 몫으로 복사한다.
   두 표(tb_checks · syl_plans)는 담임 이름(teacher_key)으로 붙어 있어서, 담임만 바꾸면 새 담임은
   빈 화면에서 처음부터 해야 했다(빅토리아→제임스 건). 이전 담임 것은 그대로 둔다(변경일 전까지 계속 쓰므로).
   · 새 담임에게 이미 있는 줄은 덮어쓰지 않는다(ignoreDuplicates).
   · 그 반의 레벨 교재 체크와 그 반 실라버스만 복사한다. 표가 없으면(SQL 미실행) 조용히 건너뛴다.
   · 복사한 뒤 이전 담임이 고친 것은 따라가지 않는다. */
async function inheritTeacherData(branchId, semId, className, fromTeacher, toTeacher){
  const fk=teacherKey(fromTeacher), tk=teacherKey(toTeacher);
  if(!fk || !tk || fk===tk) return {plans:0, checks:0};
  const out={plans:0, checks:0}; const now=new Date().toISOString(), who=(session&&session.username)||null;
  try{
    const r=await sb.from('syl_plans').select('*').eq('branch_id',branchId).eq('semester_id',semId).eq('teacher_key',fk).eq('class_name',className);
    if(!r.error && r.data && r.data.length){
      const rows=r.data.map(x=>Object.assign({},x,{teacher_key:tk, updated_by:who, updated_at:now}));
      const w=await sb.from('syl_plans').upsert(rows,{onConflict:'branch_id,semester_id,teacher_key,class_name',ignoreDuplicates:true});
      if(!w.error) out.plans=rows.length; else console.warn('실라버스 복사 실패',w.error);
    }
  }catch(e){ console.warn('실라버스 복사 건너뜀',e); }
  try{
    const lk=(typeof tbLevelKey==='function')?tbLevelKey(className):null;
    if(lk){
      const r=await sb.from('tb_checks').select('*').eq('branch_id',branchId).eq('semester_id',semId).eq('teacher_key',fk).eq('level_key',lk);
      if(!r.error && r.data && r.data.length){
        const rows=r.data.map(x=>Object.assign({},x,{teacher_key:tk, updated_by:who, updated_at:now}));
        const w=await sb.from('tb_checks').upsert(rows,{onConflict:'branch_id,semester_id,teacher_key,level_key,book_name',ignoreDuplicates:true});
        if(!w.error) out.checks=rows.length; else console.warn('교재 배부 복사 실패',w.error);
      }
    }
  }catch(e){ console.warn('교재 배부 복사 건너뜀',e); }
  return out;
}
/* 담임 변경 등록 — 반 학생들 담임 교체 + 변경 이력 저장 */
function changeTeacher(){
  const branchId = session.branchId, semId = state.semId;
  const className = el('tcClass').value;
  const toTeacher = el('tcTo').value.trim();
  const date = el('tcDate').value || today();
  if(!className){ toast('반을 선택하세요','err'); return; }
  if(!toTeacher){ toast('새 담임명을 입력하세요','err'); return; }
  const fromTeacher = el('tcFrom').value.trim();
  if(fromTeacher===toTeacher){ toast('현재 담임과 새 담임이 같습니다','err'); return; }
  // 변경 이력 저장
  db.teacherChanges.push({ id:uid('tc'), branchId, semesterId:semId, className,
    fromTeacher, toTeacher, date });
  // 해당 반 모든 레코드(재원·퇴원 포함)의 현재 담임을 새 담임으로 갱신
  // (인원마감표는 teacherChanges 이력으로 월별 실적을 쪼개므로, 현재 담임은 최신값으로 둠)
  // 변경일이 미래면 예약 — 반 담임은 그대로 두고, 그날이 되면 불러올 때 applyDueTeacherChanges 가 바꾼다
  const reserved = date > kstToday();
  if(!reserved) recordsOf(branchId, semId).forEach(r=>{
    if(r.className===className) r.teacher = toTeacher;
  });
  showSaving('담임 변경 저장 중…');
  saveDB().then(async ok=>{
    let inh=null; if(ok) inh=await inheritTeacherData(branchId, semId, className, fromTeacher, toTeacher);
    hideSaving();
    toast(ok?(reserved?`담임 변경 예약됨 · ${date} 부터 ${fromTeacher} → ${toTeacher}`:`담임 변경 완료 · ${fromTeacher} → ${toTeacher}`)+(inh&&(inh.plans||inh.checks)?` · 실라버스 ${inh.plans}개·교재 배부 ${inh.checks}건 복사`:''):'저장 실패, 다시 시도하세요', ok?'ok':'err');
    render();
  });
}
function deleteTeacherChange(id){
  const ch = db.teacherChanges.find(c=>c.id===id);
  if(!ch) return;
  const cls = (db.semesterRecords||[]).find(r=>r.className===ch.className && r.branchId===ch.branchId && r.semesterId===ch.semesterId);
  const label = cls ? (cls.classLabel||ch.className) : ch.className;
  openConfirm('담임 변경 취소',
    `「${label}」의 담임 변경(${ch.fromTeacher} → ${ch.toTeacher})을 취소할까요?\n\n이 반의 담임이 이전 담임(${ch.fromTeacher})으로 되돌아갑니다.`,
    ()=>{
      // 이 반 학생들 담임을 변경 전으로 원복
      if(!(ch.date && ch.date>kstToday())) (db.semesterRecords||[]).forEach(r=>{   // 아직 예약 상태면 담임이 안 바뀌었으니 되돌릴 것도 없다
        if(r.className===ch.className && r.branchId===ch.branchId && r.semesterId===ch.semesterId){
          r.teacher = ch.fromTeacher;
        }
      });
      db.teacherChanges = db.teacherChanges.filter(c=>c.id!==id);
      showSaving('변경 취소 중…');
      saveDB().then(ok=>{ hideSaving(); closeModal();
        toast(ok?`담임 변경 취소됨 · ${ch.toTeacher} → ${ch.fromTeacher}`:'저장 실패, 다시 시도하세요', ok?'ok':'err');
        render();
      });
    }, {yesLabel:'변경 취소'});
}

/* ============================================================================
   17. 관리자 — 분원 계정 관리
   ============================================================================ */
function renderAccounts(){
  crumbs([{label:'분원 계정 관리'}]);
  const branchUsers = db.users.filter(u=>u.role==='branch');
  el('content').innerHTML = `
    <div class="page-head"><h2>분원 계정 관리</h2>
      <div class="sub">분원 계정을 생성하면 해당 계정은 자기 분원 데이터만 보고 업로드할 수 있습니다.</div></div>
    ${myAccountCard()}
    <div class="panel" style="margin-bottom:16px">
      <h3 style="font-size:14.5px;font-weight:650;margin-bottom:14px">새 분원 계정 생성</h3>
      <div class="acct-add">
        <div class="field"><label>분원</label>
          <select id="acBranch">
            <option value="">분원 선택…</option>
            ${db.branches.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')}
            <option value="__new__">+ 새 분원 추가</option>
          </select></div>
        <div class="field" id="acNewBranchWrap" style="display:none"><label>새 분원명</label>
          <input id="acNewBranch" placeholder="예: 광교분원"></div>
        <div class="field"><label>아이디</label><input id="acUser" placeholder="영문 아이디"></div>
        <div class="field"><label>비밀번호</label><input id="acPw" placeholder="비밀번호"></div>
        <button class="btn primary" onclick="createBranchAccount()">계정 생성</button>
      </div>
    </div>
    <div class="table-wrap">
      <div class="table-scroll"><table class="grid">
        <thead><tr><th>분원</th><th>아이디</th><th>학생 수</th><th class="cc">관리</th></tr></thead>
        <tbody>
          ${branchUsers.map(u=>{
            const b=getBranch(u.branchId);
            const cnt=db.semesterRecords.filter(r=>r.branchId===u.branchId && r.semesterId===state.semId && r.status==='active').length;
            return `<tr>
              <td><b>${esc(b?b.name:'(분원없음)')}</b></td>
              <td><span class="code-chip">${esc(u.username)}</span></td>
              <td class="num">${cnt}명</td>
              <td class="cc">
                <div style="display:flex;gap:6px;justify-content:center">
                  <button class="btn sm" onclick="resetAccountPassword('${u.id}')">비번 초기화</button>
                  <button class="btn sm" style="color:var(--neg)" onclick="deleteAccount('${u.id}')">삭제</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>
    </div>`;
  el('acBranch').onchange = e=>{
    el('acNewBranchWrap').style.display = e.target.value==='__new__'?'block':'none';
  };
}
function createBranchAccount(){
  const bsel=el('acBranch').value;
  const user=el('acUser').value.trim(), pw=el('acPw').value.trim();
  if(!bsel){ toast('분원을 선택하세요','err'); return; }
  if(!user||!pw){ toast('아이디와 비밀번호를 입력하세요','err'); return; }
  if(db.users.some(u=>u.username===user)){ toast('이미 존재하는 아이디입니다','err'); return; }
  let branchId=bsel;
  if(bsel==='__new__'){
    const nm=el('acNewBranch').value.trim();
    if(!nm){ toast('새 분원명을 입력하세요','err'); return; }
    branchId=uid('br'); db.branches.push({id:branchId,name:nm});
  }
  const nid=uid('u');
  const nu={id:nid,username:user,role:'branch',branchId};
  if(pwColumnExists()) nu.password=pw;   // 2단계 SQL 전이면 칼럼이 NOT NULL 일 수 있다
  db.users.push(nu);
  saveDB().then(()=>setUserPwSafe(nid,pw)).then(()=>{ toast('분원 계정 생성 완료','ok'); render(); })
    .catch(e=>{ console.error(e); toast('비밀번호 저장 실패: '+((e&&e.message)||''),'err'); render(); });
}
function deleteAccount(uid){
  const u=db.users.find(x=>x.id===uid);
  openConfirm('계정 삭제', `${u.username} 계정을 삭제할까요? 분원 데이터(학생·상담이력)는 보존됩니다.`, ()=>{
    db.users=db.users.filter(x=>x.id!==uid); saveDB(); closeModal(); toast('계정 삭제됨','ok'); render();
  });
}
/* ============================================================================
   17-2. 분원 — 선생님 계정 관리 (전체명단 담임 드롭다운으로 생성)
   ============================================================================ */
function renderTeacherAccounts(){
  const branchId = session.branchId;
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:'선생님·조교 계정'}]);
 
  // 이 분원 이번 학기 전체명단에 등록된 담임 이름 목록 (선생님 계정 드롭다운용)
  const teacherNames = [...new Set(
    activeRecordsOf(branchId, semId).map(r=>r.teacher).filter(t=>t && t!=='미배정')
  )].sort((a,b)=>a.localeCompare(b,'ko'));
 
  const teacherUsers = db.users.filter(u=>u.role==='teacher' && u.branchId===branchId);
  const assistantUsers = db.users.filter(u=>u.role==='assistant' && u.branchId===branchId);
 
  el('content').innerHTML = `
    <div class="page-head"><h2>계정 관리</h2>
      <div class="sub">${esc(b.name)} · 선생님은 자기 반 상담 현황을, 조교는 STaRT 외출관리만 볼 수 있습니다.</div></div>

    ${myAccountCard()}
 
    <!-- ===== 선생님 계정 ===== -->
    <div class="panel" style="margin-bottom:16px">
      <h3 style="font-size:14.5px;font-weight:650;margin-bottom:14px">새 선생님 계정 생성</h3>
      <div class="acct-add">
        <div class="field"><label>담임 선생님</label>
          <select id="tcAcctName">
            <option value="">전체명단에서 선택…</option>
            ${teacherNames.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('')}
          </select></div>
        <div class="field"><label>아이디</label><input id="tcAcctUser" placeholder="영문 아이디"></div>
        <div class="field"><label>비밀번호</label><input id="tcAcctPw" placeholder="비밀번호"></div>
        <button class="btn primary" onclick="createTeacherAccount()">계정 생성</button>
      </div>
      ${teacherNames.length===0?`<div class="pd" style="margin-top:10px;color:var(--neg)">이번 학기 전체명단이 업로드되어야 담임 목록이 나옵니다. 먼저 데이터관리에서 명단을 올려주세요.</div>`:''}
    </div>
    <div class="table-wrap" style="margin-bottom:24px">
      <div class="table-scroll"><table class="grid">
        <thead><tr><th>담임</th><th>담당 반</th><th>아이디</th><th class="cc">관리</th></tr></thead>
        <tbody>
          ${teacherUsers.length===0?`<tr><td colspan="4" style="padding:16px;color:var(--ink-3);text-align:center">아직 만든 선생님 계정이 없습니다.</td></tr>`:
          teacherUsers.map(u=>{
            const clsCnt = new Set(activeRecordsOf(branchId, semId).filter(r=>r.teacher===u.teacherName).map(r=>r.className)).size;
            return `<tr>
              <td><b>${esc(u.teacherName||'(미지정)')}</b></td>
              <td>${clsCnt}개 반</td>
             <td><span class="code-chip">${esc(u.username)}</span></td>
              <td class="cc">
                <button class="btn sm" onclick="resetAccountPassword('${u.id}')">비번 초기화</button>
                <button class="btn sm" style="color:var(--neg)" onclick="deleteAccount('${u.id}')">삭제</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>
    </div>
 
    <!-- ===== 조교 계정 ===== -->
    <div class="panel" style="margin-bottom:16px">
      <h3 style="font-size:14.5px;font-weight:650;margin-bottom:4px">새 조교 계정 생성</h3>
      <div class="pd" style="margin-bottom:14px">조교 계정으로 로그인하면 <b>STaRT 외출관리 화면만</b> 보입니다. (다른 메뉴는 보이지 않습니다)</div>
      <div class="acct-add">
        <div class="field"><label>조교 이름</label><input id="asAcctName" placeholder="예: 김조교"></div>
        <div class="field"><label>아이디</label><input id="asAcctUser" placeholder="영문 아이디"></div>
        <div class="field"><label>비밀번호</label><input id="asAcctPw" placeholder="비밀번호"></div>
        <button class="btn primary" onclick="createAssistantAccount()">계정 생성</button>
      </div>
    </div>
    <div class="table-wrap">
      <div class="table-scroll"><table class="grid">
        <thead><tr><th>조교</th><th>아이디</th><th class="cc">관리</th></tr></thead>
        <tbody>
         ${assistantUsers.length===0?`<tr><td colspan="3" style="padding:16px;color:var(--ink-3);text-align:center">아직 만든 조교 계정이 없습니다.</td></tr>`:
          assistantUsers.map(u=>`<tr>
              <td><b>${esc(u.teacherName||'(이름없음)')}</b></td>
              <td><span class="code-chip">${esc(u.username)}</span></td>
              <td class="cc">
                <button class="btn sm" onclick="resetAccountPassword('${u.id}')">비번 초기화</button>
                <button class="btn sm" style="color:var(--neg)" onclick="deleteAccount('${u.id}')">삭제</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>
    </div>`;
}
 
/* ============================================================================
   [B] 조교 계정 생성 — createTeacherAccount 근처에 추가
   ============================================================================ */
function createAssistantAccount(){
  const branchId = session.branchId;
  const name = el('asAcctName').value.trim();
  const user = el('asAcctUser').value.trim(), pw = el('asAcctPw').value.trim();
  if(!name){ toast('조교 이름을 입력하세요','err'); return; }
  if(!user||!pw){ toast('아이디와 비밀번호를 입력하세요','err'); return; }
  if(db.users.some(u=>u.username===user)){ toast('이미 존재하는 아이디입니다','err'); return; }
  const nid=uid('u');
  const nu={ id:nid, username:user, role:'assistant', branchId, teacherName:name };
  if(pwColumnExists()) nu.password=pw;
  db.users.push(nu);
  saveDB().then(()=>setUserPwSafe(nid,pw)).then(()=>{ toast(`${name} 조교 계정 생성 완료`,'ok'); render(); })
    .catch(e=>{ console.error(e); toast('비밀번호 저장 실패: '+((e&&e.message)||''),'err'); render(); });
}
 
 
/* ============================================================================
   [C] STaRT 기록 표 — 삭제 버튼 추가. start_module.js의 startRenderLog 교체
   ============================================================================ */
function startRenderLog(){
  const body = el('stLogBody'); if(!body) return;
  el('stLogCount').textContent = startState.logRows.length+'명';
  body.innerHTML = startState.logRows.map(r=>{
    const elapsed = r.returnedAt ? Math.round((new Date(r.returnedAt)-new Date(r.leftAt))/1000) : null;
    const over = elapsed!=null && elapsed > r.limitSec;
    return `<tr>
      <td class="st-name">${esc(r.name)}</td>
      <td>${esc(r.cls||'—')}</td>
      <td>${esc(r.teacher||'—')}</td>
      <td class="num">${startHM(r.leftAt)}</td>
      <td class="num">${r.returnedAt?startHM(r.returnedAt):'—'}</td>
      <td class="num">${elapsed!=null?startDur(elapsed):'—'}</td>
      <td style="font-weight:700;color:${over?'var(--neg)':'var(--pos)'}">${over?'초과':'정상'}</td>
      <td class="cc"><button class="btn sm" style="color:var(--neg)" onclick="startDeleteLog('${r.id}')">삭제</button></td>
    </tr>`;
  }).join('');
}
 
/* ============================================================================
   [D] STaRT 기록 삭제 — start_module.js 아무 데나(함수 밖) 추가
   ============================================================================ */
async function startDeleteLog(id){
  const r = startState.logRows.find(x=>x.id===id);
  if(!r) return;
  if(!confirm(`${r.name} 학생의 이 기록을 삭제할까요?`)) return;
  const { error } = await sb.from('start_sessions').delete().eq('id', id);
  if(error){ console.error(error); toast('삭제 실패','err'); return; }
  startState.logRows = startState.logRows.filter(x=>x.id!==id);
  startRenderLog();
  toast('기록 삭제됨','ok');
}
function createTeacherAccount(){
  const branchId = session.branchId;
  const tname = el('tcAcctName').value;
  const user = el('tcAcctUser').value.trim(), pw = el('tcAcctPw').value.trim();
  if(!tname){ toast('담임 선생님을 선택하세요','err'); return; }
  if(!user||!pw){ toast('아이디와 비밀번호를 입력하세요','err'); return; }
  if(db.users.some(u=>u.username===user)){ toast('이미 존재하는 아이디입니다','err'); return; }
  const nid=uid('u');
  const nu={ id:nid, username:user, role:'teacher', branchId, teacherName:tname };
  if(pwColumnExists()) nu.password=pw;
  db.users.push(nu);
  saveDB().then(()=>setUserPwSafe(nid,pw)).then(()=>{ toast(`${tname} 선생님 계정 생성 완료`,'ok'); render(); })
    .catch(e=>{ console.error(e); toast('비밀번호 저장 실패: '+((e&&e.message)||''),'err'); render(); });
}

/* ============================================================================
   17-3. 선생님 — 내 반 현황 (담임 대시보드: 자기 반만)
   ============================================================================ */
function renderTeacherHome(){
  const branchId = session.branchId;
  const teacher = session.teacherName;
  const b = getBranch(branchId);
  const semId = state.semId;
  state.viewBranchId = branchId;  // 반 상세에서 activeBranchId가 이 분원을 보도록
  crumbs([{label:`${b?b.name:''} 내 반 현황`}]);

  if(!teacher){
    el('content').innerHTML = emptyState('담당 담임이 연결되지 않았습니다','분원 관리자에게 계정 설정을 요청하세요.');
    return;
  }

const trecs = activeRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  const examTrecs = examRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  if(trecs.length===0){
    el('content').innerHTML = `
      <div class="page-head"><h2>${esc(teacher)} 선생님</h2>
        <div class="sub">${esc(b?b.name:'')} · ${esc(db.semesters.find(s=>s.id===semId)?.name||'')}</div></div>
      ${emptyState('이번 학기 담당 반이 없습니다','전체명단이 업로드되면 담당 반이 표시됩니다.')}`;
    return;
  }

const rates = calcRates(rateRecordsOfTeacher(branchId, semId, teacher), branchId, semId);
  const classes = classesOf(branchId, semId, teacher);

  /* 학생 시험 기록 검색(exam-history.js) — 담임은 자기 반 학생만 검색된다. 오른쪽 위 검색창. */
  let html = `
    <div class="page-head" style="display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap">
      <div><h2>${esc(teacher)} <span style="font-size:14px;font-weight:500;color:var(--ink-3)">선생님</span></h2>
      <div class="sub">${esc(b?b.name:'')} · 학생 ${trecs.length}명 · 반 ${classes.length}개 · ${esc(db.semesters.find(s=>s.id===semId)?.name||'')}</div></div>
      <div id="exhSearch" style="margin-left:auto"></div>
    </div>
    <div class="sect-head"><h3>전체 상담 진행률</h3></div>
    ${ratePanel(rates)}
    <div class="sect-head"><h3>담당 반 목록</h3>
      <div class="sort-bar">
        ${classSortBtn('rate_desc','상담률 높은순')}
        ${classSortBtn('rate_asc','낮은순')}
        ${classSortBtn('name','반이름순')}
      </div></div>
    <div class="card-grid g4">`;

  const ckey = state.classSort;
  const arr = [...classes];
  if(ckey==='rate_desc') arr.sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  else if(ckey==='rate_asc') arr.sort((a,b)=> a.rates.totalRate-b.rates.totalRate);
  else arr.sort((a,b)=> a.label.localeCompare(b.label,'ko'));
  const byRate = [...classes].sort((a,b)=> b.rates.totalRate-a.rates.totalRate);
  const bestC = byRate.length?byRate[0].className:null;
  const worstC = byRate.length>1?byRate[byRate.length-1].className:null;

  html += arr.map((cls,i)=>{
    const r = cls.rates;
    const rank = (ckey==='rate_desc')?i+1:null;
    const rankCls = rank===1?'r1':rank===2?'r2':rank===3?'r3':'';
    const mark = cls.className===bestC?'best':cls.className===worstC?'worst':null;
    const cardCls = mark==='best'?' best':mark==='worst'?' worst':'';
    const tag = mark==='best'?'<span class="tag-best">최고</span>':mark==='worst'?'<span class="tag-worst">최저</span>':'';
    return `<div class="card clickable${cardCls}" onclick="go('branch/class/${encodeURIComponent(teacher)}/${encodeURIComponent(cls.className)}')">
      ${rank?`<div class="rank-badge ${rankCls}">${rank}</div>`:''}
      <div class="card-top">
        <div>
          <div class="card-name">${esc(cls.label)} ${tag}</div>
          <div class="card-sub">학생 ${cls.studentCount}명${cls.withdrawCount?`<span style="color:var(--warn)"> · 퇴원 ${cls.withdrawCount}명 포함</span>`:''}</div>
        </div>
        <div class="card-rate">
          <div class="r num" style="color:${rateColor(r.totalRate)}">${r.totalRate}%</div>
          <div class="rl">반 상담률</div>
        </div>
      </div>
      ${stageBars(r)}
      <div class="card-foot">${incompleteTag(r.incompleteStudents)}${goArrow}</div>
    </div>`;
  }).join('');
  html += `</div>`;

  // 내신반 (이 선생님이 내신담임인 반)
  if(examTrecs.length>0){
    const examClassMap = new Map();
    examTrecs.forEach(r=>{ if(!examClassMap.has(r.className)) examClassMap.set(r.className,[]); examClassMap.get(r.className).push(r); });
    const examCards = [...examClassMap.entries()].map(([className, crecs])=>{
      const rates = calcRates(crecs, branchId, semId);
      return `<div class="card clickable" onclick="go('branch/class/${encodeURIComponent(teacher)}/${encodeURIComponent(className)}')">
        <div class="card-top">
          <div><div class="card-name">${esc(className)}</div>
            <div class="card-sub">학생 ${crecs.length}명 <span style="color:var(--warn)">(내신반)</span>${examStageOf(crecs[0])?'':'<div style="color:var(--neg);font-weight:700;margin-top:2px">회차 미지정 — 상담률에 안 잡힘</div>'}</div></div>
          <div class="card-rate"><div class="r num" style="color:${rateColor(rates.totalRate)}">${rates.totalTarget?rates.totalRate+'%':'–'}</div>
            <div class="rl">${examStageOf(crecs[0]) ? '내신 '+examStageOf(crecs[0]) : '회차 미지정'}</div></div>
        </div>
        <div class="card-foot"><span class="incomplete-tag">내신반</span>${goArrow}</div>
      </div>`;
    }).join('');
    html += `<div class="sect-head"><h3>내신반</h3></div><div class="card-grid g4">${examCards}</div>`;
  }
  html += incompletePanel(rateRecordsOfTeacher(branchId, semId, teacher), branchId, semId, teacher);
  el('content').innerHTML = html;
  if(typeof ExamHistory!=='undefined' && document.getElementById('exhSearch')){
    ExamHistory.attach({ host:'exhSearch', sb:sb, placeholder:'우리 반 학생 이름 검색 (시험 기록)',
      semesters:()=>db.semesters||[],
      candidates:()=>trecs.map(r=>{ const st=getStudent(r.studentId); return st ? { code:st.code, name:st.name, school:st.school, grade:st.grade, branchName:b?b.name:'', className:r.classLabel||r.className||'', teacher:r.teacher||'', status:'active' } : null; }).filter(Boolean)
    });
  }
}

/* ============================================================================
   17-3-1. 시상관리 — 담임 (반배정표에서 이름 눌러 MIP·BEST BOOK·BEST SPEECH 등록)
   DT·AT 최고득점자는 반별로 자동 계산해서 보여준다(95점 이상 · 재시험 응시자 제외).
   같은 레벨(예: PA2)이라도 요일·시간대가 다르면 다른 반이라 따로 1등을 가린다.
   ============================================================================ */
const AWARD_COLOR = {
  dtat:  {bg:'var(--brand-soft)', fg:'var(--brand)'},
  mip:   {bg:'var(--pos-soft)',   fg:'var(--pos)'},
  best_book:   {bg:'var(--neg-soft)', fg:'var(--neg)'},
  best_speech: {bg:'#eaf2fc',        fg:'#3e7fc9'},
};
function awardStripe(cat){ return cat ? AWARD_COLOR[cat].fg : 'transparent'; }
function renderTeacherAward(){
  const branchId = session.branchId;
  const teacher = session.teacherName;
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:'시상관리'}]);

  if(!teacher){
    el('content').innerHTML = emptyState('담당 담임이 연결되지 않았습니다','분원 관리자에게 계정 설정을 요청하세요.');
    return;
  }
  const trecs = activeRecordsOf(branchId, semId).filter(r=>r.teacher===teacher);
  if(trecs.length===0){
    el('content').innerHTML = `
      <div class="page-head"><h2>시상관리</h2><div class="sub">${esc(b?b.name:'')} · ${esc(teacher)} 선생님</div></div>
      ${awardViewToggle('teacher')}
      ${emptyState('이번 학기 담당 반이 없습니다','전체명단이 업로드되면 담당 반이 표시됩니다.')}
      <div style="margin-top:16px">${awardVoteCard(branchId, semId, 'best_book', 'BEST BOOK', '#e2557a', (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId), 'all')}</div>`;
    /* 그 학기에 반이 없는 담임(학기 중간에 새로 온 선생님 — 2026-12 강현수)도 BEST BOOK 투표는
       할 수 있게 투표 카드만 띄운다. 예전엔 '담당 반이 없습니다'만 떠서 가을 베스트북 투표를 못 했다.
       이런 담임은 투표해야 하는 사람(미투표 명단)에는 안 넣고, 투표하면 완료 명단에만 뜬다(awardEligibleVoters). */
    return;
  }
  if(!AWARD_SCORE_CACHE[semId]){
    el('content').innerHTML = `<div class="page-head"><h2>시상관리</h2></div><div style="padding:40px;text-align:center;color:var(--ink-3)">불러오는 중…</div>`;
    awardLoadExamScores(semId).then(()=>{ if(state.semId===semId) render(); });
    return;
  }

  const branchName = b?b.name:'';
  const scorers = computeAwardTopScorers(AWARD_SCORE_CACHE[semId], branchName);
  const myClassNames = new Set(trecs.map(r=>r.className));
  const classLabelOf = {}; trecs.forEach(r=>{ classLabelOf[r.className]=r.classLabel||r.className; });
  const myScorers = scorers.filter(s=>myClassNames.has(s.className)).map(s=>Object.assign({}, s, {level:classLabelOf[s.className]||s.level}));
  const myCodes = new Set(trecs.map(r=>{ const s=getStudent(r.studentId); return s?s.code:null; }));
  const myEntries = (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId && myCodes.has(e.studentCode));
  const dtatByCode = {}; myScorers.forEach(s=>{ dtatByCode[s.studentCode]=s; });
  /* 한 학생이 여러 개 받을 수 있다 — DT·AT 자동 + MIP처럼. 대표색(배경)은 우선순위 1순위로
     정하고, 나머지 받은 것들은 이름 옆에 작은 점으로 따로 표시한다(옵션1로 확정). */
  const CAT_ORDER = ['dtat','mip','best_book','best_speech'];
  const CAT_TEXT = { mip:'MIP', best_book:'BEST BOOK', best_speech:'BEST SPEECH' };
  const catsOf = code => {
    const out = [];
    if(dtatByCode[code]) out.push('dtat');
    myEntries.filter(x=>x.studentCode===code).forEach(e=>out.push(e.category));
    return out;
  };
  const labelOf = code => {
    return catsOf(code).map(c=>c==='dtat' ? dtatByCode[code].testType+' 1등' : CAT_TEXT[c]).join(', ');
  };
  const tipRows = (list, extra) => list.length
    ? list.map(x=>`<div style="padding:6px 0;border-top:1px solid var(--line-2);font-size:11.5px"><b>${esc(x.studentName||x.name)}</b><div style="color:var(--ink-3);margin-top:1px">${esc(x.level||x.className||'')}${extra?(' · '+extra(x)):''}</div></div>`).join('')
    : `<div style="padding:6px 0;color:var(--ink-3);font-size:11.5px">아직 없음</div>`;

  let html = `
    <div class="page-head"><h2>시상관리</h2>
      <div class="sub">${esc(b?b.name:'')} · ${esc(teacher)} 선생님 · ${esc(db.semesters.find(s=>s.id===semId)?.name||'')}</div></div>
    ${awardViewToggle('teacher')}

    <div class="card" style="padding:18px 20px;overflow:visible;margin-bottom:16px">
      <h3 style="font-size:14.5px;font-weight:800;margin-bottom:12px">이번 학기 시상 한눈에 보기</h3>
      <div style="display:flex;gap:20px;flex-wrap:wrap;font-size:12.5px;font-weight:700;color:var(--ink-2)">
        <span class="award-tipwrap" style="position:relative"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${AWARD_COLOR.dtat.fg};margin-right:6px"></span>DT·AT 자동 ${myScorers.length}명
          <div class="award-tip">${tipRows(myScorers, x=>x.score+'점')}</div></span>
        <span class="award-tipwrap" style="position:relative"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${AWARD_COLOR.mip.fg};margin-right:6px"></span>MIP ${myEntries.filter(e=>e.category==='mip').length}명
          <div class="award-tip">${tipRows(myEntries.filter(e=>e.category==='mip').map(e=>({studentName:e.studentName,className:e.className})))}</div></span>
        <span class="award-tipwrap" style="position:relative"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${AWARD_COLOR.best_book.fg};margin-right:6px"></span>BEST BOOK ${myEntries.filter(e=>e.category==='best_book').length}명
          <div class="award-tip">${tipRows(myEntries.filter(e=>e.category==='best_book').map(e=>({studentName:e.studentName,className:e.className})))}</div></span>
        <span class="award-tipwrap" style="position:relative"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${AWARD_COLOR.best_speech.fg};margin-right:6px"></span>BEST SPEECH ${myEntries.filter(e=>e.category==='best_speech').length}명
          <div class="award-tip">${tipRows(myEntries.filter(e=>e.category==='best_speech').map(e=>({studentName:e.studentName,className:e.className})))}</div></span>
      </div>
    </div>
    ${awardTableMissing()?`<div style="border:1px solid #f3c9c9;background:#fdecec;border-radius:14px;padding:12px 16px;margin-bottom:16px;font-size:12.5px;color:#b8474b">아직 준비가 안 끝났습니다 — Supabase에서 <b>sql/award_entries.sql</b>을 실행한 뒤 새로고침해 주세요. 그 전까지는 MIP·BEST BOOK·BEST SPEECH 등록이 저장되지 않습니다.</div>`:''}
    <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start">`;

  const byClass = {};
  trecs.forEach(r=>{ (byClass[r.className]=byClass[r.className]||(byClass[r.className]=[])).push(r); });
  /* 카드 높이는 학생이 가장 많은 반 기준으로 맞춘다 — 그래야 어느 반도 목록이 스크롤 없이
     다 보이면서, 학생 적은 반은 그 반 카드가 짧아지는 대신 다 같은 높이로 나란히 보인다. */
  const maxClassCount = Math.max(1, ...Object.values(byClass).map(recs=>recs.length));
  const cardHeight = 100 + maxClassCount*42;
  Object.keys(byClass).forEach(className=>{
    const recs = byClass[className];
    const label = recs[0].classLabel || className;
    html += `<div class="card" style="width:360px;flex:none;height:${cardHeight}px;padding:0;overflow:hidden;display:flex;flex-direction:column">
      <div style="padding:14px 16px 6px;flex-shrink:0"><h3 style="font-size:14.5px;font-weight:800">${esc(label)}</h3></div>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <tr><th style="text-align:center;font-size:11px;color:var(--ink-3);font-weight:700;padding:0 6px 8px">이름</th><th style="text-align:center;font-size:11px;color:var(--ink-3);font-weight:700;padding:0 6px 8px">학교</th><th style="text-align:center;font-size:11px;color:var(--ink-3);font-weight:700;padding:0 6px 8px">학년</th></tr>
        ${recs.map(r=>{
          const stu = getStudent(r.studentId); if(!stu) return '';
          const cats = catsOf(stu.code);
          const primary = cats[0];
          const col = primary ? AWARD_COLOR[primary] : {bg:'transparent', fg:'var(--ink)'};
          const dots = cats.slice(1).map(c=>`<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${AWARD_COLOR[c].fg}"></span>`).join('');
          const enc = s=>encodeURIComponent(s||'');
          return `<tr>
            <td style="text-align:center;padding:7px 6px;border-top:1px solid var(--line-2)"><button title="${esc(labelOf(stu.code))}" style="border:none;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;padding:5px 10px;border-radius:8px;background:${col.bg};color:${col.fg};display:inline-flex;align-items:center;gap:5px" onclick="awardOpenPicker('${esc(stu.code)}','${enc(stu.name)}','${enc(className)}')"><span>${esc(stu.name)}</span>${dots}</button></td>
            <td style="text-align:center;padding:7px 6px;border-top:1px solid var(--line-2);color:var(--ink-2)">${esc(stu.school||'')}</td>
            <td style="text-align:center;padding:7px 6px;border-top:1px solid var(--line-2);color:var(--ink-2)">${esc(r.grade||stu.grade||'')}</td>
          </tr>`;
        }).join('')}
      </table>
      <div style="margin-top:auto;padding:9px 16px;border-top:1px solid var(--line-2);text-align:center;color:var(--ink-3);font-size:12px;font-weight:700;flex-shrink:0">${recs.length}명</div>
    </div>`;
  });

  html += `</div>
    <p style="margin-top:14px;font-size:11.5px;color:var(--ink-3)">이름을 누르면 MIP · BEST BOOK · BEST SPEECH 후보로 등록할 수 있어요 — 등록되면 이름에 박스색이 자동으로 입혀져요</p>`;

  /* 베스트북은 담임도 투표권자다(분원관리자 전용인 베스트 스피치와 다름) — 우리 반뿐 아니라
     분원 전체 후보를 놓고 투표한다. */
  const branchEntries = (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId);
  html += `<div style="margin-top:16px">${awardVoteCard(branchId, semId, 'best_book', 'BEST BOOK', '#e2557a', branchEntries, 'all')}</div>`;

  el('content').innerHTML = html;
}

/* 이름 눌렀을 때 뜨는 선택 팝업 — MIP·BEST BOOK·BEST SPEECH 중 등록/해제 */
function awardOpenPicker(code, encName, encClass){
  const name = decodeURIComponent(encName);
  const semId = state.semId, branchId = session.branchId;
  const cur = (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId && e.studentCode===code);
  const has = cat => cur.some(e=>e.category===cat);
  const btn = (cat, label)=>{
    const on = has(cat);
    return `<button class="btn${on?' primary':''}" style="width:100%;text-align:left" onclick="${cat==='mip'?`awardGoMip('${code}','${encName}','${encClass}')`:`awardToggle('${code}','${encName}','${encClass}','${cat}')`}">${label}${on?' ✓':''}</button>`;
  };
  openModal(`
    <div class="modal-head"><div><h3>${esc(name)}</h3>
      <div class="mh-sub">${esc(decodeURIComponent(encClass))} · 시상 후보로 등록/해제</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body" style="display:flex;flex-direction:column;gap:9px">
      ${btn('mip','MIP로 등록')}
      ${btn('best_book','BEST BOOK 후보로 등록')}
      ${btn('best_speech','BEST SPEECH 후보로 등록')}
    </div>`);
}
async function awardToggle(code, encName, encClass, category){
  const name = decodeURIComponent(encName), className = decodeURIComponent(encClass);
  const semId = state.semId, branchId = session.branchId, teacher = session.teacherName;
  const cur = (db.awardEntries||[]).find(e=>e.branchId===branchId && e.semesterId===semId && e.studentCode===code && e.category===category);
  let ok;
  if(cur) ok = await awardRemoveEntry(branchId, semId, code, category);
  else ok = await awardSaveEntry({ id:uid('awd'), branchId, semesterId:semId, studentCode:code, studentName:name, className, teacher, category, reason:null, createdBy:(session&&session.username)||null });
  toast(ok?(cur?'해제했습니다':'등록했습니다'):'저장 실패 — 다시 눌러 주세요', ok?'ok':'err');
  awardOpenPicker(code, encName, encClass);
  render();
}
function awardGoMip(code, encName, encClass){
  const name = decodeURIComponent(encName), className = decodeURIComponent(encClass);
  const semId = state.semId, branchId = session.branchId;
  const cur = (db.awardEntries||[]).find(e=>e.branchId===branchId && e.semesterId===semId && e.studentCode===code && e.category==='mip');
  openModal(`
    <div class="modal-head"><div style="display:flex;align-items:center;gap:8px">
      <button onclick="awardOpenPicker('${code}','${encName}','${encClass}')" style="border:none;background:var(--line-2);color:var(--ink-2);width:26px;height:26px;border-radius:50%;font-weight:800;cursor:pointer">‹</button>
      <h3>MIP — ${esc(name)}</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <p style="font-size:12px;color:var(--ink-3);margin-bottom:8px">한 학기동안 가장 발전한 점을 적어주세요</p>
      <textarea id="awardMipInput" rows="4" placeholder="예: 처음엔 숙제를 잘 안 해왔는데 이번 학기부터 매번 다 해오고 발표도 적극적으로 참여했어요" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-family:inherit;font-size:12.5px;resize:none">${esc(cur?cur.reason||'':'')}</textarea>
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn primary" style="flex:1" onclick="awardSaveMip('${code}','${encName}','${encClass}')">저장</button>
        ${cur?`<button class="btn" onclick="awardUnregisterMip('${code}','${encName}','${encClass}')">해제</button>`:''}
      </div>
    </div>`);
}
async function awardSaveMip(code, encName, encClass){
  const name = decodeURIComponent(encName), className = decodeURIComponent(encClass);
  const semId = state.semId, branchId = session.branchId, teacher = session.teacherName;
  const val = (el('awardMipInput')||{}).value || '';
  const cur = (db.awardEntries||[]).find(e=>e.branchId===branchId && e.semesterId===semId && e.studentCode===code && e.category==='mip');
  const ok = await awardSaveEntry({ id:(cur&&cur.id)||uid('awd'), branchId, semesterId:semId, studentCode:code, studentName:name, className, teacher, category:'mip', reason:val, createdBy:(session&&session.username)||(cur&&cur.createdBy)||null });
  toast(ok?'MIP 등록했습니다':'저장 실패 — 다시 눌러 주세요', ok?'ok':'err');
  closeModal();
  render();
}
async function awardUnregisterMip(code, encName, encClass){
  const semId = state.semId, branchId = session.branchId;
  const ok = await awardRemoveEntry(branchId, semId, code, 'mip');
  toast(ok?'해제했습니다':'저장 실패 — 다시 눌러 주세요', ok?'ok':'err');
  closeModal();
  render();
}

/* 마크·레이첼처럼 분원관리자(role='branch')이면서 본인이 직접 반도 맡는 경우가 있다 —
   그 계정은 관리자 현황판도 봐야 하고, 자기 반 학생 MIP·BEST BOOK 등록도 해야 한다.
   담임 계정(role='teacher')은 원래부터 담임 화면만 보므로 이 토글은 필요 없다. */
function awardIsDualRole(){ return session.role==='branch' && !!session.teacherName; }
function awardSetViewAs(mode){ state.awardViewAs = mode; render(); }
function awardViewToggle(active){
  if(!awardIsDualRole()) return '';
  const btn = (mode,label) => `<button onclick="awardSetViewAs('${mode}')" style="border:none;background:${active===mode?'var(--brand)':'transparent'};color:${active===mode?'#fff':'var(--ink-2)'};font-size:12px;font-weight:800;padding:6px 14px;border-radius:8px;font-family:inherit;cursor:pointer">${label}</button>`;
  return `<div style="display:inline-flex;gap:4px;background:var(--surface-2);border:1px solid var(--line);border-radius:11px;padding:3px;margin-bottom:16px">
    ${btn('admin','분원 관리자 보기')}${btn('teacher','내 반 보기 (담임)')}
  </div>`;
}
/* ============================================================================
   17-3-2. 시상관리 — 분원/본사 관리자 (읽기 전용 현황판)
   담임들이 등록한 것 + DT·AT 자동 결과를 한눈에 보여준다.
   분원 관리자 투표·확정, 본사 순위 매기기는 다음 단계에서 추가한다. */
function awardSetTeacherFilter(v){ state.awardTeacherFilter = v; render(); }
function awardSetTestFilter(v){ state.awardTestFilter = v; render(); }
async function awardVoteClick(branchId, semId, category, code, alreadyVoted){
  const ok = alreadyVoted ? await awardRemoveVote(branchId, semId, category, code) : await awardCastVote(branchId, semId, category, code);
  if(ok) render();
}
function awardVoteCard(branchId, semId, category, title, color, entries, teacherFilter){
  const candidates = entries.filter(e=>e.category===category && (teacherFilter==='all' || e.teacher===teacherFilter));
  const tally = awardVoteTally(branchId, semId, category);
  const myUsername = session && session.username;
  const isBook = category==='best_book';
  const finalLabel = isBook ? '본사 제출 예정' : '당선';
  const voterLabel = isBook ? '분원관리자 + 담임 전체' : '분원관리자만';
  const nextCls = isBook ? 'award-next-book' : 'award-next-speech';
  return `<div class="sect-head"><h3>${esc(title)} 후보 &amp; 투표</h3><span class="cnt">${candidates.length}명</span></div>
  <div class="card" style="padding:14px 20px 4px;margin-bottom:20px">
    <p style="margin:0 0 4px;font-size:11.5px;color:var(--ink-3)">${esc(voterLabel)} 투표 · 1인 최대 ${awardMaxVotes(category)}표 · 전원 투표하면 최다득표자(동률 전부)가 자동으로 ${esc(finalLabel)}</p>
    <p style="margin:0 0 12px;font-size:11px;line-height:1.7">
      <span style="color:var(--pos);font-weight:700">완료 — ${tally.voted.length?esc(tally.voted.map(v=>v.name).join(', ')):'없음'}</span>
      <span style="color:var(--ink-3);font-weight:700"> · 미투표 — ${tally.notVoted.length?esc(tally.notVoted.map(v=>v.name).join(', ')):'없음'}</span>
    </p>
    <div class="table-wrap" style="margin:0 -1px 14px"><table class="grid award-tbl">
      <thead><tr>
        <th class="cc">번호</th><th>학생명</th>
        <th>이번학기 반</th><th>이번학기 담임</th>
        <th class="${nextCls}">다음학기 반</th><th class="${nextCls}">다음학기 담임</th><th class="${nextCls}">다음학기 강의실</th>
        <th class="cc">득표</th><th class="cc">투표</th>
      </tr></thead>
      <tbody>
        ${candidates.length ? candidates.map((e,i)=>{
          const count = tally.byCandidate[e.studentCode]||0;
          const isLeader = tally.leaders.includes(e.studentCode);
          const iVoted = (db.awardVotes||[]).some(v=>v.branchId===branchId && v.semesterId===semId && v.category===category && v.candidateCode===e.studentCode && v.voterUsername===myUsername);
          const status = isLeader && count>0 ? (tally.allVoted ? finalLabel : '현재 1위') : '';
          const next = nextSemInfoFor(branchId, e.studentCode, semId);
          const [nCls, nTeacher, nRoom] = awardNextCells(next);
          return `<tr${isLeader&&count>0?` style="background:${color}0d"`:''}>
            <td class="cc">${i+1}</td>
            <td style="font-weight:700">${esc(e.studentName)}${status?`<div style="font-size:10.5px;font-weight:800;color:${color};margin-top:1px">${esc(status)}</div>`:''}</td>
            <td>${esc(awardClassLabelFor(branchId, semId, e.className))}</td>
            <td>${esc(e.teacher||'')}</td>
            <td class="${nextCls}">${nCls}</td>
            <td class="${nextCls}">${nTeacher}</td>
            <td class="${nextCls}">${nRoom}</td>
            <td class="cc" style="font-weight:800;color:${count>0?color:'var(--ink-3)'}">${count}표</td>
            <td class="cc"><button style="border:none;border-radius:9px;padding:6px 13px;font-weight:800;font-size:11px;cursor:pointer;font-family:inherit;background:${iVoted?color:'var(--line-2)'};color:${iVoted?'#fff':'var(--ink-2)'}" onclick="awardVoteClick('${branchId}','${semId}','${category}','${esc(e.studentCode)}',${iVoted})">${iVoted?'투표함 ✓':'투표하기'}</button></td>
          </tr>`;
        }).join('')
          : `<tr><td colspan="9" style="padding:16px;text-align:center;color:var(--ink-3)">아직 후보가 없어요</td></tr>`}
      </tbody>
    </table></div>
  </div>`;
}
function renderAdminAward(){
  const branchId = session.branchId;
  const b = getBranch(branchId);
  const semId = state.semId;
  crumbs([{label:'시상관리'}]);

  if(!AWARD_SCORE_CACHE[semId]){
    el('content').innerHTML = `<div class="page-head"><h2>시상관리</h2></div><div style="padding:40px;text-align:center;color:var(--ink-3)">불러오는 중…</div>`;
    awardLoadExamScores(semId).then(()=>{ if(state.semId===semId) render(); });
    return;
  }

  const branchName = b?b.name:'';
  const recOf = cn => db.semesterRecords.find(r=>r.branchId===branchId && r.semesterId===semId && r.className===cn) || {};
  const classLabelOf = cn => recOf(cn).classLabel || cn;
  const teacherOf = cn => recOf(cn).teacher || '';
  const teacherFilter = state.awardTeacherFilter || 'all';
  const testFilter = state.awardTestFilter || 'all';
  const teacherList = Array.from(new Set(activeRecordsOf(branchId, semId).map(r=>r.teacher).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'ko'));

  let scorers = computeAwardTopScorers(AWARD_SCORE_CACHE[semId], branchName)
    .map(s=>Object.assign({}, s, {classLabel:classLabelOf(s.className), teacher:teacherOf(s.className)}))
    .sort((a,b)=>a.testType===b.testType?a.classLabel.localeCompare(b.classLabel):a.testType.localeCompare(b.testType));
  if(teacherFilter!=='all') scorers = scorers.filter(s=>s.teacher===teacherFilter);
  if(testFilter!=='all') scorers = scorers.filter(s=>s.testType===testFilter);

  let entries = (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId);
  const mipRows = entries.filter(e=>e.category==='mip' && (teacherFilter==='all' || e.teacher===teacherFilter));

  let html = `
  <div style="display:flex;align-items:flex-start;margin:-24px 0 -24px -24px">
    <aside class="sidebar" style="position:sticky;top:0">
      <div class="sb-brand">
        <div class="sb-mark">JLS</div>
        <div><div class="t">시상관리</div><div class="s">${esc(branchName)}</div></div>
      </div>
      <nav class="sb-nav">
        <div class="sb-item active">시상관리</div>
      </nav>
    </aside>

    <div style="flex:1;min-width:0;padding:24px 24px 24px 20px">
    <div class="page-head"><h2>시상관리</h2>
      <div class="sub">${esc(db.semesters.find(s=>s.id===semId)?.name||'')} · 담임들이 등록한 것 확인하고, 후보 중 실제 당선자를 투표로 정해요</div></div>
    ${awardViewToggle('admin')}
    ${awardTableMissing()?`<div style="border:1px solid #f3c9c9;background:#fdecec;border-radius:14px;padding:12px 16px;margin-bottom:16px;font-size:12.5px;color:#b8474b">아직 준비가 안 끝났습니다 — Supabase에서 <b>sql/award_entries.sql</b> · <b>sql/award_votes.sql</b>을 실행해 주세요.</div>`:''}

    <div style="margin-bottom:16px;display:flex;align-items:center;gap:9px;flex-wrap:wrap">
      <span style="font-size:12px;font-weight:800;color:var(--ink-3)">담임별로 보기</span>
      <select onchange="awardSetTeacherFilter(this.value)" style="border:1px solid var(--line);background:#fff;color:var(--ink);font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:11px;font-family:inherit;cursor:pointer">
        <option value="all"${teacherFilter==='all'?' selected':''}>전체 담임</option>
        ${teacherList.map(t=>`<option value="${esc(t)}"${teacherFilter===t?' selected':''}>${esc(t)}</option>`).join('')}
      </select>
      <span style="width:1px;height:20px;background:var(--line);margin:0 4px"></span>
      ${['all','DT','AT'].map(v=>`<button onclick="awardSetTestFilter('${v}')" style="border:1.5px solid ${testFilter===v?'var(--brand)':'var(--line)'};background:${testFilter===v?'var(--brand)':'#fff'};color:${testFilter===v?'#fff':'var(--ink-2)'};font-size:12.5px;font-weight:800;padding:6px 14px;border-radius:11px;font-family:inherit;cursor:pointer">${v==='all'?'전체':v}</button>`).join('')}
      <button class="btn primary" onclick="awardExportExcel()" style="margin-left:auto" title="상마다 시트를 나눠서 받아요 (담임별·DT/AT 필터와 상관없이 전체)">엑셀 다운로드</button>
    </div>

    <div class="sect-head" id="award-dtat"><h3>DT·AT 최고득점자</h3><span class="cnt">반별 · 95점 이상 · 재시험 제외 · 동점 전부 포함 · ${scorers.length}명</span></div>
    <div class="table-wrap" style="margin-bottom:20px"><table class="grid award-tbl">
      <thead><tr>
        <th class="cc">번호</th><th class="cc">시험</th><th>학생명</th>
        <th>이번학기 반</th><th>이번학기 담임</th>
        <th class="award-next-col">다음학기 반</th><th class="award-next-col">다음학기 담임</th><th class="award-next-col">다음학기 강의실</th>
        <th class="cc">점수</th>
      </tr></thead>
      <tbody>
        ${scorers.length ? scorers.map((s,i)=>{
          const badge = s.testType==='DT'
            ? `<span class="ca-chess" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">DT</span>`
            : `<span class="ca-ace" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">AT</span>`;
          const next = nextSemInfoFor(branchId, s.studentCode, semId);
          const [nCls, nTeacher, nRoom] = awardNextCells(next);
          return `<tr>
            <td class="cc">${i+1}</td>
            <td class="cc">${badge}</td>
            <td style="font-weight:700">${esc(s.studentName)}</td>
            <td>${esc(s.classLabel)}</td>
            <td>${esc(s.teacher)}</td>
            <td class="award-next-col">${nCls}</td>
            <td class="award-next-col">${nTeacher}</td>
            <td class="award-next-col">${nRoom}</td>
            <td class="cc" style="font-weight:700">${s.score}점</td>
          </tr>`;
        }).join('')
          : `<tr><td colspan="9" style="padding:16px;text-align:center;color:var(--ink-3)">아직 채점된 DT·AT 성적이 없어요</td></tr>`}
      </tbody>
    </table></div>

    <div class="sect-head" id="award-mip"><h3>MIP 제출 현황 (읽기전용)</h3><span class="cnt">${mipRows.length}명</span></div>
    <div class="table-wrap" style="margin-bottom:20px"><table class="grid award-tbl" style="table-layout:fixed">
      <colgroup>
        <col style="width:48px"><col style="width:9%">
        <col style="width:13%"><col style="width:11%">
        <col style="width:13%"><col style="width:11%"><col style="width:8%">
        <col>
      </colgroup>
      <thead><tr>
        <th class="cc">번호</th><th>학생명</th>
        <th>이번학기 반</th><th>이번학기 담임</th>
        <th class="award-next-mip">다음학기 반</th><th class="award-next-mip">다음학기 담임</th><th class="award-next-mip">다음학기 강의실</th>
        <th>사유</th>
      </tr></thead>
      <tbody>
        ${mipRows.length ? mipRows.map((e,i)=>{
          const next = nextSemInfoFor(branchId, e.studentCode, semId);
          const [nCls, nTeacher, nRoom] = awardNextCells(next);
          return `<tr>
            <td class="cc">${i+1}</td>
            <td style="font-weight:700;white-space:nowrap">${esc(e.studentName)}</td>
            <td style="white-space:nowrap">${esc(awardClassLabelFor(branchId, semId, e.className))}</td>
            <td style="white-space:nowrap">${esc(e.teacher||'')}</td>
            <td class="award-next-mip" style="white-space:nowrap">${nCls}</td>
            <td class="award-next-mip" style="white-space:nowrap">${nTeacher}</td>
            <td class="award-next-mip" style="white-space:nowrap">${nRoom}</td>
            <td style="color:var(--ink-2);line-height:1.5;text-align:left">${e.reason?esc(e.reason):'<span style="color:var(--ink-3)">-</span>'}</td>
          </tr>`;
        }).join('')
          : `<tr><td colspan="8" style="padding:16px;text-align:center;color:var(--ink-3)">아직 없음</td></tr>`}
      </tbody>
    </table></div>

    <div id="award-speech">${awardVoteCard(branchId, semId, 'best_speech', 'BEST SPEECH', '#3e7fc9', entries, teacherFilter)}</div>
    <div id="award-book">${awardVoteCard(branchId, semId, 'best_book', 'BEST BOOK', '#e2557a', entries, teacherFilter)}</div>
    </div>
  </div>
  `;
  el('content').innerHTML = html;
}

/* ============================================================================
   17-3-3. 시상관리 — 본사
   분원 화면처럼 DT·AT/MIP/BEST SPEECH를 자세히 보여주지 않고 분원별 인원 숫자만 보여준다.
   BEST BOOK은 각 분원 투표에서 1~3등(동점이면 전부)으로 뽑힌 후보만 본사에 올라오고,
   본사 계정이 그 후보들에 투표한다(표 수 제한 없음, 누가 투표했는지는 따로 안 보여줌).
   본사 투표는 award_votes에 category='best_book_hq'로 저장한다(분원 투표와 섞이지 않음). */
function awardHqSetBranch(v){ state.awardHqBranch = v; render(); }
function renderHqAward(){
  const semId = state.semId;
  crumbs([{label:'시상관리'}]);
  if(!AWARD_SCORE_CACHE[semId]){
    el('content').innerHTML = `<div class="page-head"><h2>시상관리</h2></div><div style="padding:40px;text-align:center;color:var(--ink-3)">불러오는 중…</div>`;
    awardLoadExamScores(semId).then(()=>{ if(state.semId===semId) render(); });
    return;
  }
  const branches = db.branches;
  const sel = state.awardHqBranch || 'all';
  const colorIdx = {}; branches.forEach((b,i)=>{ colorIdx[b.id] = i % 8; });
  const myUsername = session && session.username;

  const stats = branches.map(b=>{
    const entries = (db.awardEntries||[]).filter(e=>e.branchId===b.id && e.semesterId===semId);
    const spCands = entries.filter(e=>e.category==='best_speech');
    const spTally = awardVoteTally(b.id, semId, 'best_speech');
    return {
      b,
      dtat: computeAwardTopScorers(AWARD_SCORE_CACHE[semId], b.name).length,
      mip: entries.filter(e=>e.category==='mip').length,
      spTotal: spCands.length,
      spDone: spTally.allVoted,
      spWinners: spTally.allVoted ? spTally.leaders.filter(c=>spCands.some(e=>e.studentCode===c)).length : 0,
    };
  });

  /* 분원 BEST BOOK 투표에서 1~3등(동점 전부)만 본사로 올라온다. 등수 = 나보다 표 많은 사람 수 + 1.
     표를 한 표도 못 받은 후보는 올리지 않는다(투표 전 분원의 후보가 전부 1등으로 올라오면 안 됨). */
  const hqRows = (db.awardVotes||[]).filter(v=>v.semesterId===semId && v.category==='best_book_hq');
  const book = [];
  branches.forEach(b=>{
    const tally = awardVoteTally(b.id, semId, 'best_book');
    const voted = (db.awardEntries||[])
      .filter(e=>e.branchId===b.id && e.semesterId===semId && e.category==='best_book')
      .map(e=>({e, v:tally.byCandidate[e.studentCode]||0})).filter(x=>x.v>0);
    voted.forEach(x=>{
      if(1 + voted.filter(y=>y.v>x.v).length > 3) return;
      const rows = hqRows.filter(v=>v.branchId===b.id && v.candidateCode===x.e.studentCode);
      book.push({ b, e:x.e, hq:rows.length, mine:rows.some(v=>v.voterUsername===myUsername) });
    });
  });
  /* 본사 순위는 전 분원 후보를 한꺼번에 놓고 본사 득표순으로 매긴다(동점이면 공동) */
  book.forEach(x=>{
    x.hqRank = x.hq>0 ? 1 + book.filter(y=>y.hq>x.hq).length : 0;
    x.hqTie = book.filter(y=>y.hq===x.hq).length>1;
  });

  const shownStats = stats.filter(s=>sel==='all' || s.b.id===sel);
  const shownBook = book.filter(x=>sel==='all' || x.b.id===sel);
  const tot = { dtat:0, mip:0, sp:0, book:0, spWait:false };
  shownStats.forEach(s=>{
    tot.dtat += s.dtat; tot.mip += s.mip; tot.sp += s.spWinners;
    if(s.spTotal>0 && !s.spDone) tot.spWait = true;
    tot.book += book.filter(x=>x.b.id===s.b.id).length;
  });

  const dash = '<span style="color:var(--ink-3)">-</span>';
  const num = (n, unit) => n>0 ? `<b style="font-size:13.5px">${n}</b>${unit}` : dash;
  const summaryRows = shownStats.map(s=>{
    const bk = book.filter(x=>x.b.id===s.b.id).length;
    const sp = s.spTotal===0 ? dash
      : (s.spDone ? num(s.spWinners,'명') : `<span style="display:inline-block;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:20px;background:var(--line-2);color:var(--ink-3)">투표중</span>`);
    return `<tr>
      <td style="font-weight:800;white-space:nowrap">${esc(s.b.name)}</td>
      <td class="award-next-col">${num(s.dtat,'명')}</td>
      <td class="award-next-mip">${num(s.mip,'명')}</td>
      <td class="award-next-speech">${sp}</td>
      <td class="award-next-book">${num(bk,'명')}</td>
    </tr>`;
  }).join('');

  const bookRows = shownBook.map((x,i)=>{
    const cc = 'award-hq-c'+colorIdx[x.b.id];
    const first = i===0 || shownBook[i-1].b.id!==x.b.id;
    const rank = x.hqRank>0 && x.hqRank<=3
      ? `<span style="font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;background:var(--brand-soft);color:var(--brand);white-space:nowrap">${x.hqTie?'공동 ':''}본사 ${x.hqRank}위</span>`
      : '<span style="color:var(--ink-3)">-</span>';
    return `<tr${first&&i>0?' style="border-top:2px solid var(--line)"':''}>
      <td style="font-weight:800;white-space:nowrap">${esc(x.b.name)}</td>
      <td style="font-weight:700">${esc(x.e.studentName)}</td>
      <td>${esc(awardClassLabelFor(x.b.id, semId, x.e.className))}</td>
      <td>${esc(x.e.teacher||'')}</td>
      <td class="${cc}">${x.hq>0?`<b style="font-size:13.5px">${x.hq}</b>표`:'<span style="color:var(--ink-3)">0표</span>'}</td>
      <td class="${cc}">${rank}</td>
      <td class="${cc}"><button style="border:none;border-radius:9px;padding:6px 13px;font-weight:800;font-size:11px;cursor:pointer;font-family:inherit;background:${x.mine?'var(--brand)':'var(--line-2)'};color:${x.mine?'#fff':'var(--ink-2)'}" onclick="awardVoteClick('${x.b.id}','${semId}','best_book_hq','${esc(x.e.studentCode)}',${x.mine})">${x.mine?'투표함 ✓':'투표하기'}</button></td>
    </tr>`;
  }).join('');

  el('content').innerHTML = `
  <div style="display:flex;align-items:flex-start;margin:-24px 0 -24px -24px">
    <aside class="sidebar" style="position:sticky;top:0">
      <div class="sb-brand">
        <div class="sb-mark">JLS</div>
        <div><div class="t">시상관리</div><div class="s">본사</div></div>
      </div>
      <nav class="sb-nav">
        <div class="sb-item active">시상관리</div>
      </nav>
    </aside>

    <div style="flex:1;min-width:0;padding:24px 24px 24px 20px">
    <div class="page-head"><h2>시상관리</h2>
      <div class="sub">${esc(db.semesters.find(s=>s.id===semId)?.name||'')} · 분원별 수상 인원만 간단히 보고, BEST BOOK은 분원 1~3등 후보에 본사가 투표해요</div></div>
    ${awardTableMissing()?`<div style="border:1px solid #f3c9c9;background:#fdecec;border-radius:14px;padding:12px 16px;margin-bottom:16px;font-size:12.5px;color:#b8474b">아직 준비가 안 끝났습니다 — Supabase에서 <b>sql/award_entries.sql</b> · <b>sql/award_votes.sql</b>을 실행해 주세요.</div>`:''}

    <div style="margin-bottom:16px;display:flex;align-items:center;gap:9px;flex-wrap:wrap">
      <span style="font-size:12px;font-weight:800;color:var(--ink-3)">분원 선택</span>
      <select onchange="awardHqSetBranch(this.value)" style="border:1px solid var(--line);background:#fff;color:var(--ink);font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:11px;font-family:inherit;cursor:pointer">
        <option value="all"${sel==='all'?' selected':''}>전체 분원</option>
        ${branches.map(b=>`<option value="${esc(b.id)}"${sel===b.id?' selected':''}>${esc(b.name)}</option>`).join('')}
      </select>
    </div>

    <div class="sect-head"><h3>분원별 수상 현황</h3><span class="cnt">${shownStats.length}개 분원</span></div>
    <div class="table-wrap" style="margin-bottom:20px"><table class="grid award-tbl">
      <thead><tr>
        <th>분원</th><th class="award-next-col">DT·AT</th><th class="award-next-mip">MIP</th><th class="award-next-speech">BEST SPEECH</th><th class="award-next-book">BEST BOOK (본사 제출)</th>
      </tr></thead>
      <tbody>${summaryRows || `<tr><td colspan="5" style="padding:16px;color:var(--ink-3)">분원이 없어요</td></tr>`}</tbody>
      <tfoot><tr style="background:var(--surface-2);font-weight:800">
        <td>${sel==='all'?'전체 합계':'합계'}</td><td>${tot.dtat}명</td><td>${tot.mip}명</td><td>${tot.sp}명${tot.spWait?' <span style="font-weight:600;color:var(--ink-3)">(확정분)</span>':''}</td><td>${tot.book}명</td>
      </tr></tfoot>
    </table></div>

    <div class="sect-head"><h3>BEST BOOK 본사 투표</h3><span class="cnt">${shownBook.length}명</span></div>
    <p style="margin:0 0 10px;font-size:11.5px;color:var(--ink-3)">각 분원 투표 1~3등(동점 전부)만 올라와요 · 본사 계정은 투표 수 제한이 없어요 · 본사 순위는 본사 득표순이에요</p>
    <div class="table-wrap" style="margin-bottom:20px"><table class="grid award-tbl">
      <thead><tr>
        <th>분원</th><th>학생명</th><th>이번학기 반</th><th>이번학기 담임</th><th>본사 득표</th><th>본사 순위</th><th>투표</th>
      </tr></thead>
      <tbody>${bookRows || `<tr><td colspan="7" style="padding:16px;color:var(--ink-3)">본사에 올라온 후보가 아직 없어요</td></tr>`}</tbody>
    </table></div>
    </div>
  </div>`;
}

/* ============================================================================
   17-4. 분원 — 세그먼트 공지 입력 (회차별 4섹션)
   ============================================================================ */
/* 퇴원사유 — 본사(조부장)가 10개로 확정한 목록. 마음대로 늘리거나 줄이지 마세요.
   '기타'가 없는 게 일부러 그런 겁니다. 사유를 반드시 이 10개 중에서 고르게 하려는 것입니다. */
const WITHDRAW_REASONS = [
  { code:'academy',   label:'타학원 이동' },
  { code:'teacher',   label:'담임 불만' },
  { code:'schedule',  label:'스케줄(시간이동 불가) / 폐강' },
  { code:'peer',      label:'교우 관계' },
  { code:'moving',    label:'이사 / 어학연수 / 캠프 / 여행(장기)' },
  { code:'graduate',  label:'졸업' },
  { code:'bus',       label:'차량 불만' },
  { code:'fee',       label:'학원비 부담' },
  { code:'grade',     label:'성적 불만족' },
  { code:'health',    label:'건강상의 문제' },
];
/* 목록이 바뀌기 전에 저장된 값들. 화면·엑셀에 그대로 보이게만 하고 새로 고를 수는 없다.
   ('폐강'은 새 목록의 '스케줄 / 폐강'에 합쳐졌으므로 그쪽으로 읽는다) */
const WD_LEGACY_REASONS = [
  { code:'personal',  label:'개인 사유 (옛 분류)' },
  { code:'burden',    label:'학습 부담 (옛 분류)' },
  { code:'other',     label:'기타 (옛 분류)' },
];
const WD_MERGED = { closed:'schedule' };   // 폐강 → 스케줄/폐강 으로 합침
/* 엑셀에 적힌 퇴원사유 → 코드. 분원마다 말이 제각각이라 넓게 잡는다.
   예전엔 목록의 라벨과 '글자 하나까지 똑같을 때만' 알아들었다. 라벨에 띄어쓰기가
   들어 있어서(개인 사유 · 타학원 이동 · 학습 부담), 분원이 붙여 쓴 '개인사유'는
   전부 '기타'로 떨어졌다. 남동탄 여름 재업로드에서 사유가 안 맞은 원인이다. */
const WD_REASON_ALIAS = {
  academy : ['타학원','타학원이동','학원이동','타학원으로','다른학원','타원'],
  teacher : ['담임불만','담임','선생님','강사불만','교사불만'],
  schedule: ['스케줄','스케쥴','시간','시간표','일정','시간안맞음','시간이동불가','시간이동',
             '스케쥴시간이동불가','스케줄시간이동불가','폐강','반폐강','폐반'],
  peer    : ['교우','교우관계','친구','친구관계','또래'],
  moving  : ['이사','이사감','이전','어학연수','연수','캠프','여행','장기여행','유학','해외'],
  graduate: ['졸업'],
  bus     : ['차량','차량불만','차량문제','셔틀','버스','통학'],
  fee     : ['학원비','학원비부담','수강료','비용','학비','금전','경제적사유','경제적'],
  grade   : ['성적','성적불만','성적불만족','성적부진','성적저하'],
  health  : ['건강','건강문제','건강상의문제','건강상문제','병원','질병','아파서','수술']
};
/* 비교용으로 다듬기 — 공백뿐 아니라 괄호·빗금·가운뎃점도 뗀다.
   분원이 '스케쥴(시간이동불가)' 처럼 적어 오면 괄호 때문에 못 알아들었다. */
function wdNorm(v){
  return String(v||'').replace(/[\s()（）/·,.\[\]「」－–—-]/g,'').toLowerCase();
}
/* 못 알아들으면 null 을 준다 — 부르는 쪽에서 '기타'로 넣고 몇 건인지 알려주기 위함 */
function wdReasonCodeOf(raw){
  const n = wdNorm(raw);
  if(!n) return '';
  const byExact = WITHDRAW_REASONS.find(w=> wdNorm(w.code)===n || wdNorm(w.label)===n);
  if(byExact) return byExact.code;
  for(const code in WD_REASON_ALIAS){
    if(WD_REASON_ALIAS[code].some(a=> wdNorm(a)===n)) return code;
  }
  return null;
}
function wdReasonLabel(code){
  const c = WD_MERGED[code] || code;
  const f = WITHDRAW_REASONS.find(r=>r.code===c) || WD_LEGACY_REASONS.find(r=>r.code===c);
  return f ? f.label : '';
}
/* 드롭다운 만들기 — 새 10개만 보여주되, 그 학생이 옛 분류로 저장돼 있으면
   그것도 맨 아래에 같이 띄운다. 안 그러면 뭐였는지 모른 채 값이 지워진다. */
function wdReasonOptions(cur){
  const c = WD_MERGED[cur] || cur || '';
  let h = WITHDRAW_REASONS.map(w=>
    '<option value="'+w.code+'"'+(c===w.code?' selected':'')+'>'+esc(w.label)+'</option>').join('');
  const lg = WD_LEGACY_REASONS.find(w=>w.code===c);
  if(lg) h += '<option value="'+lg.code+'" selected>'+esc(lg.label)+'</option>';
  return h;
}
   const SEG_STAGES = ['MC1','MC2','MC3'];
const SEG_SECTIONS = [
  { key:'sec1', label:'중요상담', ph:'그 회차 상담의 핵심 메시지 (예: 몰입 상담 강조, 톤 지침 등)' },
  { key:'sec2', label:'레벨 학습 목표 및 학습내용 안내', ph:'CHESS/ACE 레벨별 학습목표·교재·시험 안내' },
  { key:'sec3', label:'학부모 의견 & 학생 적응 상황', ph:'담임이 학부모와 나눌 대화 포인트' },
  { key:'sec4', label:'공지사항', ph:'평가일, 방학, 행정 공지 등' },
];

function renderSegmentEdit(){
  const branchId = session.branchId;
  const b = getBranch(branchId);
  const semId = state.semId;
  const stage = state.segStage || 'MC1';
  crumbs([{label:'세그먼트 공지'}]);

  // 현재 분원·학기·회차의 세그먼트 찾기 (없으면 새로 만들 준비)
  const seg = (db.segments||[]).find(s=>s.branchId===branchId && s.semesterId===semId && s.stage===stage);

  const stageBtn = (st)=>`<button class="sb-btn ${stage===st?'on':''}" onclick="setSegStage('${st}')">${st}</button>`;

  el('content').innerHTML = `
    <div class="page-head">
      <h2>세그먼트 공지</h2>
      <div class="sub">${esc(b.name)} · ${esc(db.semesters.find(s=>s.id===semId).name)} · 세그먼트를 회차별로 입력하면, 담임 계정에서 바로 확인할 수 있습니다.
    </div>
    <div class="sort-bar" style="margin-bottom:16px">
      ${SEG_STAGES.map(stageBtn).join('')}
    </div>
    <div class="panel">
      <h3 style="font-size:14.5px;font-weight:700;margin-bottom:4px">${esc(db.semesters.find(s=>s.id===semId).name)} ${stage} Segment</h3>
      <div class="pd" style="margin-bottom:14px">${seg&&seg.updatedAt?`마지막 저장: ${esc(seg.updatedAt)}`:'아직 저장된 내용이 없습니다.'}</div>
      ${SEG_SECTIONS.map((sec,i)=>`
        <div class="field full" style="margin-bottom:14px">
          <label style="font-weight:700">${i+1}. ${esc(sec.label)}</label>
          <textarea id="seg_${sec.key}" rows="5" placeholder="${esc(sec.ph)}"
            style="width:100%;padding:10px 11px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--surface-2);font-family:inherit;font-size:13.5px;line-height:1.6;resize:vertical">${esc(seg?seg[sec.key]||'':'')}</textarea>
        </div>`).join('')}
      <button class="btn primary" style="width:100%" onclick="saveSegment()">${stage} 세그먼트 저장</button>
    </div>`;
}
function renderSegmentView(){
  const branchId = session.branchId;
  const semId = state.semId;
  const stage = state.segStage || 'MC1';
  crumbs([{label:'세그먼트'}]);

  const sem = db.semesters.find(s=>s.id===semId);
  const seg = (db.segments||[]).find(s=>s.branchId===branchId && s.semesterId===semId && s.stage===stage);

  const stageBtn = (st)=>`<button class="sb-btn ${stage===st?'on':''}" onclick="setSegStage('${st}')">${st}</button>`;

  const body = seg
    ? SEG_SECTIONS.map((sec,i)=>{
        const val = (seg[sec.key]||'').trim();
        return `
        <div class="seg-block">
          <div class="seg-label"><span class="seg-num">${i+1}</span>${esc(sec.label)}</div>
          ${val ? `<div class="seg-readonly">${esc(val)}</div>`
                : `<div class="seg-empty">내용이 없습니다.</div>`}
        </div>`;
      }).join('')
    : `<div class="seg-empty" style="text-align:center;padding:36px 0">아직 등록된 ${stage} 세그먼트가 없습니다.</div>`;

  el('content').innerHTML = `
    <div class="page-head">
      <h2>세그먼트</h2>
      <div class="sub">${esc(sem?sem.name:'')} · 회차별 상담 가이드입니다. 상담 전 확인해 주세요.</div>
    </div>
    <div class="sort-bar" style="margin-bottom:16px">
      ${SEG_STAGES.map(stageBtn).join('')}
    </div>
    <div class="panel">
      <h3 style="font-size:14.5px;font-weight:700;margin-bottom:4px">${esc(sem?sem.name:'')} ${stage} Segment</h3>
      <div class="pd" style="margin-bottom:18px">${seg&&seg.updatedAt?`최종 수정: ${esc(seg.updatedAt)}`:'—'}</div>
      ${body}
    </div>`;
}
function setSegStage(st){ state.segStage = st; render(); }
function saveSegment(){
  const branchId = session.branchId, semId = state.semId;
  const stage = state.segStage || 'MC1';
  let seg = (db.segments||[]).find(s=>s.branchId===branchId && s.semesterId===semId && s.stage===stage);
  const vals = {};
  SEG_SECTIONS.forEach(sec=>{ vals[sec.key] = el('seg_'+sec.key).value.trim(); });
  if(seg){
    Object.assign(seg, vals); seg.updatedAt = nowStamp();
  } else {
    seg = { id:uid('seg'), branchId, semesterId:semId, stage, ...vals, updatedAt:nowStamp() };
    (db.segments||(db.segments=[])).push(seg);
  }
  showSaving('세그먼트 저장 중…');
  saveDB().then(ok=>{
    hideSaving();
    toast(ok?`${stage} 세그먼트 저장 완료`:'저장 실패, 다시 시도하세요', ok?'ok':'err');
    render();
  });
}
/* ============================================================================
   18. 모달 유틸
   ============================================================================ */
function openModal(html){ el('modalBox').style.width=''; el('modalBox').innerHTML=html; el('modalOverlay').classList.add('open'); }
function closeModal(){ el('modalOverlay').classList.remove('open'); }
el('modalOverlay').addEventListener('click', e=>{ if(e.target===el('modalOverlay')) closeModal(); });
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeModal(); });

function openConfirm(title, msg, onYes, opts={}){
  const danger = opts.danger!==false; // 삭제류 기본 빨강
  const yesLabel = opts.yesLabel || '삭제';
  openModal(`
    <div class="modal-head"><div><h3>${esc(title)}</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body"><p style="font-size:13.5px;color:var(--ink-2);line-height:1.65;white-space:pre-line">${esc(msg)}</p></div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn ${danger?'':'primary'}" id="confirmYes"
        ${danger?'style="background:var(--neg);color:#fff;border-color:var(--neg)"':''}>${esc(yesLabel)}</button>
    </div>`);
  el('confirmYes').onclick = onYes;
}
function confirmReset(){
  openConfirm('전체 데이터 초기화','업로드한 전체명단·상담이력과 신규/퇴원 기록이 모두 삭제되고 빈 상태로 돌아갑니다. 분원 계정은 유지됩니다. 되돌릴 수 없습니다.',async ()=>{
    await resetDB(); closeModal(); toast('초기화 완료','ok');
    const cur=currentSemester(); state.semId = db.semesters.some(s=>s.id===cur.id)?cur.id:(db.semesters[0]&&db.semesters[0].id); buildShell(); go('data');
  }, {yesLabel:'전체 초기화'});
}

 async function init(){
  el('loginBtn').onclick = doLogin;
  el('logoutBtn').onclick = logout;
  ['loginId','loginPw'].forEach(id=> el(id).addEventListener('keydown', e=>{ if(e.key==='Enter') doLogin(); }));

  /* 원무 탭 카드(레벨테스트·시험채점처럼)에서 들어오는 시상관리는 학사관리 사이드바를
     보여주면 안 된다 — 담임이 로그인해서 자기 반 보는 화면이 아니라, 통합관리 안에서
     화면 하나만 빌려 쓰는 것뿐이라서다. inwon.js가 iframe src에 &bare=1을 붙여서 넘긴다. */
  if(new URLSearchParams(location.search).has('bare')){ document.body.classList.add('bare-embed'); }

  // 임베드 모드(통합앱 iframe): 로그인창 대신 로딩 표시 + 부모에서 세션 받아 자동 로그인
  const EMBED = new URLSearchParams(location.search).has('embed') && window.parent !== window;
  if(EMBED){
    el('loginView').style.display = 'none';
    showEmbedLoading();
    window.addEventListener('message', onEmbedMessage);
    window.parent.postMessage({ type:'jls-embed-ready' }, '*');
    try{
      await loadDB();
      _embedDbReady = true;
      loadSession();
      if(session){ hideEmbedLoading(); enterApp(); return; }
      tryEmbedEnter();
    }catch(e){
      console.error(e); hideEmbedLoading();
      el('loginErr').textContent = '서버 연결에 실패했습니다. 새로고침하세요.';
      showLogin();
    }
    return;
  }

  /* 로그인 전에는 서버에서 아무것도 안 받아온다 */
  const lb = el('loginBtn');
  loadSession();
  if(!session){ showLogin(); return; }
  lb.disabled = true; lb.textContent = '서버 연결 중…';
  try{
    await loadDB();
    lb.disabled = false; lb.textContent = '로그인';
    if(db.users.some(u=>u.id===session.userId)) enterApp();
    else { clearSession(); showLogin(); }
  }catch(e){
    console.error(e);
    lb.disabled = false; lb.textContent = '로그인';
    el('loginErr').textContent = '서버 연결에 실패했습니다. 새로고침하거나 인터넷 연결을 확인하세요.';
    showLogin();
  }
}
/* 임베드 자동 로그인 — 통합앱(부모)이 postMessage로 세션을 넘겨줌 */
let _embedUser = null, _embedDbReady = false;
function onEmbedMessage(e){ const d=e.data; if(d && d.type==='jls-embed-session'){ _embedUser=d; tryEmbedEnter(); } }
function tryEmbedEnter(){
  if(!_embedDbReady || !_embedUser) return;
  const u = db.users.find(x=> x.id===_embedUser.userId || x.username===_embedUser.username);
  if(u){ setSession({ userId:u.id, username:u.username, role:u.role, branchId:u.branchId, teacherName:u.teacherName||null }); hideEmbedLoading(); enterApp(); }
  else { hideEmbedLoading(); showLogin(); }
}
function showEmbedLoading(){
  let d = document.getElementById('embedLoading');
  if(!d){
    d = document.createElement('div'); d.id = 'embedLoading';
    d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#f7f5fb;z-index:99999';
    d.innerHTML = '<div style="width:34px;height:34px;border:3px solid #e3ddf2;border-top-color:#8b6ee8;border-radius:50%;animation:iwspin .7s linear infinite"></div>';
    if(!document.getElementById('iwspinStyle')){ const st=document.createElement('style'); st.id='iwspinStyle'; st.textContent='@keyframes iwspin{to{transform:rotate(360deg)}}'; document.head.appendChild(st); }
    document.body.appendChild(d);
  }
  d.style.display = 'flex';
}
function hideEmbedLoading(){ const d = document.getElementById('embedLoading'); if(d) d.style.display = 'none'; }
/* ============================================================================
   부트스트랩 실행 (반드시 파일 맨 끝, 단 한 번)
   ============================================================================ */
init();
/* ============================================================================
   ★ 신규생 안내 문자 생성 (4종: 신규등록 / Q앱 / 차량쌤 / 담임쌤)
   ============================================================================ */

/* Chess(체스) 레벨 → 교재 자동 매핑. 분원마다 문법책 다를 수 있어 수정 가능(입력칸).
   DSD1부터는 "문법책 + (레벨)포트폴리오" 형태. */
const CHESS_BOOKS = {
  DSA1:'Vocabulary Mentor Joy Start 1',
  DSA2:'Vocabulary Mentor Joy Start 2',
  DSB1:'Very Easy Writing 1',
  DSB2:'Grammar Mentor Joy Pre',
  DSC1:'Grammar Mentor Joy Early Start 1',
  DSC2:'Grammar Mentor Joy Early Start 2',
  DSD1:'Grammar Mentor Joy Start 1',
  DSD2:'Grammar Mentor Joy Start 2',
  LSA1:'Grammar Mentor Joy 1',
  LSA2:'Grammar Mentor Joy 2',
  LSB1:'Grammar Mentor Joy 3',
  LSB2:'Grammar Mentor Joy 4',
  LSC1:'Grammar Joy Plus 1',
  LSC2:'Grammar Joy Plus 2',
  LSD1:'제대로 영작문1',
  LSD2:'Grammar Joy Plus 3',
  MSA1:'제대로 영작문2',
  MSA2:'Grammar Joy Plus 4',
  MSB1:'제대로 영작문3',
  MSB2:'제대로 영작문4',
};
/* DSD1부터 포트폴리오 추가 — 레벨 순서상 DSD1 이상이면 포트폴리오 붙음 */
const CHESS_PORTFOLIO_FROM = ['DSD1','DSD2','LSA1','LSA2','LSB1','LSB2','LSC1','LSC2','LSD1','LSD2','MSA1','MSA2','MSB1','MSB2'];
/* 레벨코드로 체스 교재 문자열 생성. 매핑에 있으면 자동, 없으면 빈 문자열(=에이스 등은 수기). */
function chessBookFor(level){
  const lv = String(level||'').toUpperCase();
  const book = CHESS_BOOKS[lv];
  if(!book) return '';
  if(CHESS_PORTFOLIO_FROM.includes(lv)) return `${book} + ${lv} 포트폴리오`;
  return book;
}

/* 신규생 문자 상태 — 폼 입력값 + 문자카드 부가입력값을 모아두는 메모리(저장 안 함) */
const msgState = {
  tab:'enroll',          // enroll | qapp | bus | homeroom
  busRide:'round',       // round | go | come | none(담임용 X)
  bagGiven:false,        // 가방 받음 → 신규등록 문자에서 문구 삭제
  busOn:false,           // 차량 탑승(신규등록 문자용)
  bookStatus:'전달완료',  // 담임쌤 교재 상태 드롭다운
  bookBuy:'구매예정',     // 담임쌤 교재구매: 구매예정 | 프린트
  fields:{},             // 부가 입력칸 값 보존 (탭 전환·차량 토글 때 안 날아가게)
};
/* 부가 입력칸 값 보존 — 카드 다시 그릴 때 저장→복원 */
const MSG_FIELD_IDS=['msgClassTime','msgFee','msgRoom','msgBusStop','msgPhone','msgBook','msgBookStatus','msgBookStatusCustom'];
function captureMsgFields(){ MSG_FIELD_IDS.forEach(id=>{ const e=el(id); if(e) msgState.fields[id]=e.value; }); }
function restoreMsgFields(){
  MSG_FIELD_IDS.forEach(id=>{ const e=el(id); if(e && msgState.fields[id]!=null && msgState.fields[id]!=='') e.value=msgState.fields[id]; });
  const sel=el('msgBookStatus'), custom=el('msgBookStatusCustom');
  if(sel&&custom) custom.disabled=(sel.value!=='__custom__');
}

/* 현재 분원명에 "JLS" 붙인 제목용 분원명 (예: 서수원 → 서수원JLS) */
function branchTagName(){
  const b = getBranch(session.branchId);
  let nm = b ? b.name : '';
  nm = nm.replace(/분원$/,'').replace(/JLS/gi,'').trim();  // "서수원분원"/"서수원" → "서수원"
  return nm + 'JLS';
}
function branchPlainName(){
  const b = getBranch(session.branchId);
  return b ? b.name : '';
}

/* 신규생 추가 폼에서 현재 입력값 읽어오기 (실시간) */
function readNsForm(){
  // 등록 직후 잠긴 값이 있으면 그걸 우선 사용 (폼은 비워졌어도 문자엔 방금 등록한 학생 유지)
  if(msgState.locked) return msgState.locked;
  const csel = el('nsClassSelect');
  const pick = csel ? csel.value : '';
  let className='', classLbl='', teacher='', level='';
  const branchId = session.branchId, semId = state.semId;
  if(pick && pick!=='__new__'){
    const ref = activeRecordsOf(branchId, semId).find(r=>r.className===pick);
    className = pick;
    classLbl = (ref && ref.classLabel) || classLabel(pick) || pick;
    teacher = (ref && ref.teacher) || '';
    level = classLevel(pick);
  } else if(pick==='__new__'){
    className = (el('nsClass')?el('nsClass').value.trim():'') ;
    classLbl = classLabel(className) || className;
    teacher = (el('nsTeacher')?el('nsTeacher').value.trim():'');
    level = classLevel(className);
  }
  const semName = (db.semesters.find(s=>s.id===semId)||{}).name || '';
  // "2026년 여름학기" → "여름학기"만
  const semShort = semName.replace(/^\d+년\s*/,'');
  return {
    name: el('nsName')?el('nsName').value.trim():'',
    school: el('nsSchool')?el('nsSchool').value.trim():'',
    grade: el('nsGrade')?el('nsGrade').value.trim():'',
    date: el('nsDate')?el('nsDate').value:'',
    className, classLbl, teacher, level,
    semShort,
    isReturn: false,  // 수동 신규는 기본 신규생 (복귀 구분 필요시 추후)
  };
}
/* "2026-06-01" → "6/1(월)" 형태 */
function fmtKDate(iso){
  if(!iso) return '';
  const m = String(iso).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(!m) return iso;
  const d = new Date(parseInt(m[1]),parseInt(m[2])-1,parseInt(m[3]));
  const wk = ['일','월','화','수','목','금','토'][d.getDay()];
  return `${parseInt(m[2])}/${parseInt(m[3])}(${wk})`;
}
/* 반 라벨에서 "월수금 1부" 부분만 (· 앞부분) */
function classTimeLabel(classLbl){
  if(!classLbl) return '';
  const parts = classLbl.split('·');
  return parts[0] ? parts[0].trim() : '';
}

/* ===== 문자 4종 본문 생성 ===== */
function buildEnrollMsg(f){
  const fee = el('msgFee')?el('msgFee').value.trim():'';
  const room = el('msgRoom')?el('msgRoom').value.trim():'';
  const timeRaw = el('msgClassTime')?el('msgClassTime').value.trim():'';
  const timeLine = [classTimeLabel(f.classLbl), timeRaw].filter(Boolean).join(' ');
 const bagLine = msgState.bagGiven ? '' : '\n▶ 가방 배부 : 수업 첫날 배부예정입니다.';
  const busLine = msgState.busOn ? '\n▶ 차량 안내 : 이번주 중으로 안내 예정입니다.' : '';
  return `[ ${branchTagName()} - ${f.semShort} 신규 등록 및 입학 안내 ]

안녕하세요? ${f.name||'ㅇㅇㅇ'}학생 학부모님.
${fmtKDate(f.date)||'(등원일)'}부터 시작하는 ${f.semShort} 등록 확정 및 준비사항 안내드립니다. 
# 수업정보 안내
▶ 수업시간 : ${timeLine}
▶ 레벨 : ${f.level||''}
▶ 수강료 : ${fee}
▶ 담임선생님: ${f.teacher||''}
▶ 강의실: ${room}

 
# 학기 시작 전 진행되어야 하는 사항
신규생 가이드
${'https://varon2026.github.io/jls-integrated/guide.html?branch='+encodeURIComponent(session.branchId||'')}
1. 정상어학원 사이트 가입
- 홈페이지에 학부모님이 먼저 가입해주세요.(www.gojls.com)
- 학부모님 가입 후 자녀추가하여 등록해 주세요. 학부모님 아이디로 로그인 하면 교재구매, 수강료 결제 가능합니다. 
- 학생 아이디는 과제시 필요합니다.
2. 교재 구매
- 정상어학원 홈페이지에서만 구매가능하며 집으로 배송됩니다.  
- 학부모 아이디로 로그인 후 '반 교재' 탭에서 배정된 교재 전부를 구매해 주시면 됩니다.

▶ 수강료 결제 
- 현장 결제 : 카드사 교육비 할인 카드는 현장결제시 적용됩니다.
- 온라인 결제 : www.gojls.com 정상어학원 사이트에서 학부모 아이디로 로그인 후 교육비 결제 가능 합니다. ${bagLine}${busLine}

▶ 담임선생님 인사 : 최대한 빠르게 연락드릴 예정입니다.
추가 문의사항은 학원으로 연락주시면 자세히 안내드리겠습니다. 
감사합니다.`;
}

function buildQappMsg(f){
  return `[ ${branchTagName()} - 학습관리Q(큐) 앱 설치 ]

안녕하세요? ${f.name||'(학생명)'}학생&학부모님. 
${branchPlainName()} 정상어학원입니다.

초등부 단어시험, 문법 시험,CHAT / 중등부 단어시험, 문법 시험 결과를 '학습관리Q(큐)' 앱을 통해 확인하실 수 있는 서비스가 제공됩니다

■ 학습관리Q(큐) 앱 소개
학습관리Q(큐)는 영어 학습의 핵심인 단어와 문법 학습 현황을 학부모님과 학생이 더욱 쉽게 확인할 수 있는 앱 서비스입니다.
* 학생 및 학부모님 모두 꼭 설치하셔서 사용해 주세요.

■ 설치 방법
1) 플레이스토어에 '학습관리 Q'검색
2) 다운로드 후 휴대폰 인증하여 로그인

■ 앱 기능
1) 학생의 학기별 단어 시험과 문법 시험 결과 확인 (개별/누적 현황)
2) 단어 시험 또는 문법 시험의 재시험 예약 및 알림 (미응시 포함)
3) 학기말평가, 영어능력평가, 수능모의고사, DT 결과 제공
정상어학원은 더 편리하고 세밀한 관리로 학생들의 영어 학습을 정상으로 이끌어갑니다. 
기타 문의사항은 학원으로 연락 부탁드립니다.
감사합니다.`;
}

function buildBusMsg(f){
  const stop = el('msgBusStop')?el('msgBusStop').value.trim():'';
  const phone = el('msgPhone')?el('msgPhone').value.trim():'';
  const timeRaw = el('msgClassTime')?el('msgClassTime').value.trim():'';
  const timeLine = [classTimeLabel(f.classLbl), timeRaw].filter(Boolean).join(' ');
  const schoolGrade = [f.school, f.grade].filter(Boolean).join(' ');
  const who = f.isReturn ? '복귀생' : '신규생';
  let note = `${fmtKDate(f.date)||'(등원일)'}부터 등원하는 ${who}입니다.`;
  if(msgState.busRide==='go') note += ' 등원만 탑승합니다.';
  else if(msgState.busRide==='come') note += ' 하원만 탑승합니다.';
  return `※ 차량 전달 
${f.name||'(학생명)'}(${schoolGrade}) 
▶탑승장소: ${stop}
▶시간 : ${timeLine}
▶학부모님 : ${phone}
▶등원일 : ${fmtKDate(f.date)}
▶특이사항: ${note}`;
}

function buildHomeroomMsg(f){
  const stop = el('msgBusStop')?el('msgBusStop').value.trim():'';
  const bookInput = el('msgBook')?el('msgBook').value.trim():'';
  const bookStatusSel = el('msgBookStatus')?el('msgBookStatus').value:'전달완료';
  const bookStatusCustom = el('msgBookStatusCustom')?el('msgBookStatusCustom').value.trim():'';
  const status = (bookStatusSel==='__custom__') ? bookStatusCustom : bookStatusSel;
  const bookLine = bookInput ? `${bookInput} ${status}` : status;
  const schoolGrade = [f.school, f.grade].filter(Boolean).join(' ');
  const who = f.isReturn ? '복귀생' : '신규생';
  // 차량 줄
  let busLine;
  if(msgState.busRide==='none') busLine = 'X';
  else {
    const rideTxt = {round:'왕복', go:'등원만', come:'하원만'}[msgState.busRide]||'왕복';
    busLine = stop ? `${rideTxt} / ${stop}` : rideTxt;
  }
  const lvl = f.level ? `${classTimeLabel(f.classLbl)} ${f.level}`.trim() : (f.classLbl||'');
  const buy = msgState.bookBuy || '구매예정';
  const line4 = (buy==='프린트') ? '4.교재:프린트' : `4.교재구매:${buy}`;
  return `[${who}]
1.${f.name||'(학생명)'}(${schoolGrade})
2.${lvl}
3.등원일:${fmtKDate(f.date)}
${line4}
5.차량:${busLine}
6.HC:전화 부탁드립니다.
7.가방:${msgState.bagGiven?'O':'X'}
8.문법책/지내수: ${bookLine}
${f.teacher||'ㅇㅇㅇ'}선생님 신규 등록하였습니다. 전화 부탁드립니다.감사합니다.`;
}

/* 현재 탭의 문자 본문 생성 */
function buildCurrentMsg(){
  const f = msgState.locked ? msgState.locked : readNsForm();
  if(msgState.tab==='enroll') return buildEnrollMsg(f);
  if(msgState.tab==='qapp') return buildQappMsg(f);
  if(msgState.tab==='bus') return buildBusMsg(f);
  if(msgState.tab==='homeroom') return buildHomeroomMsg(f);
  return '';
}

/* 탭별 부가입력 필드 HTML */
function msgExtraFields(){
  const tab = msgState.tab;
  const lvl = classLevel((el('nsClassSelect')&&el('nsClassSelect').value)||'') || '';
  if(tab==='enroll'){
    return `
      <div class="form-row">
        <div class="field"><label>수업시간 (반명 뒤 시간)</label><input id="msgClassTime" placeholder="예: 14:30~16:10" oninput="refreshMsg()"></div>
        <div class="field"><label>수강료</label><input id="msgFee" placeholder="예: 250,000원" oninput="refreshMsg()"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>강의실</label><input id="msgRoom" placeholder="예: 201호" oninput="refreshMsg()"></div>
        <div class="field"></div>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin:4px 0 10px">
        <label class="msg-chk"><input type="checkbox" id="msgBag" onchange="msgState.bagGiven=this.checked;refreshMsg()"> 가방 받음 (체크 시 문구 삭제)</label>
        <label class="msg-chk"><input type="checkbox" id="msgBusOn" onchange="msgState.busOn=this.checked;refreshMsg()"> 차량 탑승 (체크 시 안내 문구 추가)</label>
      </div>`;
  }
  if(tab==='qapp'){
    return `<div class="msg-note">학생명·분원명만 자동으로 들어갑니다. 추가 입력 없음.</div>`;
  }
  if(tab==='bus'){
    return `
      <div class="form-row">
        <div class="field"><label>탑승장소</label><input id="msgBusStop" placeholder="예: 가온초 정문" oninput="refreshMsg()"></div>
        <div class="field"><label>학부모님 전화번호</label><input id="msgPhone" placeholder="예: 01012345678" oninput="refreshMsg()"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>수업시간</label><input id="msgClassTime" placeholder="예: 14:30~16:10" oninput="refreshMsg()"></div>
        <div class="field full" style="align-self:flex-end">
          <label>탑승 구분</label>
          <div class="seg-toggle">
            ${['round','go','come'].map(k=>{
              const lbl={round:'왕복',go:'등원만',come:'하원만'}[k];
              return `<button type="button" class="seg-btn ${msgState.busRide===k?'on':''}" onclick="setBusRide('${k}')">${lbl}</button>`;
            }).join('')}
          </div>
        </div>
      </div>`;
  }
  if(tab==='homeroom'){
    const autoBook = chessBookFor(lvl);
    return `
      <div class="form-row">
        <div class="field full"><label>문법책 (체스는 레벨 선택 시 자동 · 에이스는 직접 입력 · 분원 다르면 수정)</label>
          <input id="msgBook" placeholder="문법 교재명" value="${esc(autoBook)}" oninput="refreshMsg()"></div>
      </div>
      <div class="form-row">
        <div class="field full"><label>교재구매</label>
          <div class="seg-toggle">
            ${['구매예정','프린트'].map(k=>`<button type="button" class="seg-btn ${(msgState.bookBuy||'구매예정')===k?'on':''}" onclick="setBookBuy('${k}')">${k}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="form-row">
        <div class="field"><label>교재 전달 상태</label>
          <select id="msgBookStatus" onchange="onBookStatusChange()">
            <option value="전달완료">전달완료</option>
            <option value="수업 첫날 배부예정">수업 첫날 배부예정</option>
            <option value="OT날 배부예정">OT날 배부예정</option>
            <option value="담임선생님께 배부예정">담임선생님께 배부예정</option>
            <option value="__custom__">직접 입력…</option>
          </select></div>
        <div class="field"><label>직접 입력</label><input id="msgBookStatusCustom" placeholder="상태 직접 입력" oninput="refreshMsg()" disabled></div>
      </div>
      <div class="form-row">
        <div class="field"><label>탑승장소 (차량 탈 때만)</label><input id="msgBusStop" placeholder="예: 가온초 정문" oninput="refreshMsg()"></div>
        <div class="field full" style="align-self:flex-end">
          <label>차량</label>
          <div class="seg-toggle">
            ${['round','go','come','none'].map(k=>{
              const lbl={round:'왕복',go:'등원만',come:'하원만',none:'안 탐(X)'}[k];
              return `<button type="button" class="seg-btn ${msgState.busRide===k?'on':''}" onclick="setBusRide('${k}')">${lbl}</button>`;
            }).join('')}
          </div>
        </div>
      </div>
      <div style="margin:4px 0 10px">
        <label class="msg-chk"><input type="checkbox" id="msgBagHr" ${msgState.bagGiven?'checked':''} onchange="msgState.bagGiven=this.checked;refreshMsg()"> 가방 받음 (O / 미체크 시 X)</label>
      </div>`;
  }
  return '';
}
function onBookStatusChange(){
  const sel = el('msgBookStatus');
  const custom = el('msgBookStatusCustom');
  if(sel && custom){
    custom.disabled = (sel.value!=='__custom__');
    if(sel.value!=='__custom__') custom.value='';
  }
  refreshMsg();
}
function setBusRide(k){ msgState.busRide=k; renderMsgCard(); }
function setBookBuy(k){ msgState.bookBuy=k; renderMsgCard(); }

/* 문자 카드 전체 렌더 (탭 + 부가입력 + 미리보기) */
function renderMsgCard(){
  const box = el('msgCardBody');
  if(!box) return;
  captureMsgFields();   // 다시 그리기 전에 현재 입력값 보존
  const tabs = [
    {k:'enroll', l:'신규등록'},
    {k:'qapp', l:'Q앱 설치'},
    {k:'bus', l:'차량쌤'},
    {k:'homeroom', l:'담임쌤'},
  ];
  box.innerHTML = `
    <div class="msg-tabs">
      ${tabs.map(t=>`<button type="button" class="msg-tab ${msgState.tab===t.k?'on':''}" onclick="setMsgTab('${t.k}')">${t.l}</button>`).join('')}
    </div>
    <div class="msg-extra">${msgExtraFields()}</div>
    <div class="msg-preview-wrap">
      <div class="msg-preview-head">
        <span>문자 미리보기</span>
        <button type="button" class="btn sm primary" onclick="copyMsg()">📋 복사</button>
      </div>
      <textarea id="msgPreview" class="msg-preview" rows="16" readonly></textarea>
    </div>
<div class="msg-hint">왼쪽 신규생 정보를 입력하면 실시간으로 반영됩니다. 문법 교재가 분원과 다르면 직접 수정하세요.</div>`;
  restoreMsgFields();   // 재생성된 칸에 보존한 값 복원
// DOM 다 그려진 뒤 미리보기 채움
  const pv = el('msgPreview');
  if(msgState.locked){
    // 방금 등록한 학생 문자를 유지 (locked 값으로 미리보기 표시)
    if(pv) pv.value = buildCurrentMsg();
  } else {
    refreshMsg();
  }
}
function setMsgTab(k){ msgState.tab=k; renderMsgCard(); }
/* 미리보기만 갱신 (부가입력 칸 포커스 유지 — 전체 리렌더 안 함) */
function refreshMsg(){
  // 미리보기만 갱신 — 잠금(방금 등록한 학생)은 유지. 오른쪽 문자카드 컨트롤이 호출해도 학생정보 안 날아감.
  const pv = el('msgPreview');
  if(pv) pv.value = buildCurrentMsg();
}
/* 왼쪽 신규생 폼에 새로 입력 시작하면 잠금 해제(다음 학생 문자로 전환) 후 갱신 */
function onNsInput(){
  msgState.locked = null;
  refreshMsg();
}
function copyMsg(){
  const txt = buildCurrentMsg();
  navigator.clipboard.writeText(txt).then(
    ()=> toast('문자가 복사되었습니다','ok'),
    ()=>{
      // 폴백
      const ta=el('msgPreview'); ta.removeAttribute('readonly'); ta.select();
      try{ document.execCommand('copy'); toast('문자가 복사되었습니다','ok'); }
      catch(e){ toast('복사 실패 — 직접 선택해 복사하세요','err'); }
      ta.setAttribute('readonly','');
    }
  );
}
/* 반 검색 결과 렌더 — 타이핑 즉시 필터링 (레벨·반명·담임 다 검색) */
function renderNsClassResults(){
  const search = el('nsClassSearch');
  const box = el('nsClassResults');
  const sel = el('nsClassSelect');
  if(!search || !box || !sel) return;
  const q = search.value.trim().toLowerCase();
  // 숨은 select의 option들을 후보로 사용 (className=value, 라벨=textContent)
  const opts = [];
  for(const opt of sel.options){
    if(opt.value==='' || opt.value==='__new__') continue;
    opts.push({ className:opt.value, label:opt.textContent.trim() });
  }
  // 검색어로 필터 (라벨에 레벨·반명·담임 다 들어있어서 한 번에 걸림)
  const filtered = q ? opts.filter(o=> o.label.toLowerCase().includes(q)) : opts;
  let rows = filtered.slice(0,40).map(o=>
    `<div class="wd-item" onclick="pickNsClass('${esc(o.className).replace(/'/g,"\\'")}')">
      <div class="wd-main"><span class="wd-name">${esc(o.label)}</span></div>
    </div>`).join('');
  // 맨 아래 '새 반 직접 입력' 항상 노출
  rows += `<div class="wd-item" onclick="pickNsClass('__new__')" style="border-top:1px solid var(--line)">
      <div class="wd-main"><span class="wd-name" style="color:var(--brand)">＋ 새 반 직접 입력</span></div>
    </div>`;
  box.innerHTML = filtered.length===0 && q
    ? `<div class="wd-empty">검색 결과 없음</div>` + rows
    : rows;
  box.style.display = 'block';
}
/* 검색 결과에서 반 선택 → 숨은 select 값 맞추고 확정 표시 */
function pickNsClass(className){
  const sel = el('nsClassSelect');
  const search = el('nsClassSearch');
  const box = el('nsClassResults');
  const picked = el('nsClassPicked');
  if(!sel) return;
  sel.value = className;
  if(box) box.style.display = 'none';
  if(className==='__new__'){
    if(search) search.value = '';
    el('nsNewClassRow').style.display = 'flex';
    if(picked) picked.style.display = 'none';
  } else {
    el('nsNewClassRow').style.display = 'none';
    // 고른 반 라벨 찾아서 확정 표시
    let label = '';
    for(const opt of sel.options){ if(opt.value===className){ label=opt.textContent.trim(); break; } }
    if(search) search.value = '';
    if(picked){
      picked.style.display = 'block';
      picked.innerHTML = `<div class="wd-picked-card">
        <div><div class="wd-picked-name">선택된 반: <b>${esc(label)}</b></div></div>
        <button class="btn sm" onclick="clearNsClass()">변경</button>
      </div>`;
    }
  }
  renderMsgCard();
}
/* 반 선택 취소 → 다시 검색 가능하게 */
function clearNsClass(){
  const sel = el('nsClassSelect');
  if(sel) sel.value = '';
  const picked = el('nsClassPicked');
  if(picked){ picked.style.display='none'; picked.innerHTML=''; }
  el('nsNewClassRow').style.display = 'none';
  const search = el('nsClassSearch');
  if(search){ search.value=''; search.focus(); }
  renderMsgCard();
}
let startState = {
  active: [],
  logRows: [],
  viewDate: null,
  channel: null,
  ticker: null,
  muted: false,
};

let startMode = 'outing';
/* ========================================================================
   STaRT 시험 통과율 — 파싱 · 집계
   ======================================================================== */
const QAPP_GUBUNS = ['CHAT','성과','활용','문법인증'];
const QAPP_OVERRIDE_GUBUNS = ['활용','문법인증'];  // 담임 오버라이드 대상

function qNorm(v){ return v==null ? '' : String(v).trim(); }

/* 현재 분원·학기의 퇴원생 회원코드 집합 */
function withdrawnCodes(branchId, semId){
  const set = new Set();
  (db.semesterRecords||[]).forEach(r=>{
    if(r.branchId===branchId && r.semesterId===semId && r.status==='withdraw'){
      const stu = db.students.find(s=>s.id===r.studentId);
      if(stu && stu.code) set.add(stu.code);
    }
  });
  return set;
}
// 담임명 매칭용 키 — 한글 이름만 추출 (John김지순→김지순, 홍정복/Rachel→홍정복)
function teacherKey(name){
  const ko = (String(name||'').match(/[가-힣]+/g)||[]).join('');
  return ko || normTeacher(name);
}
/* 담임 이름 정규화 — 같은 한글이름이면 영어이름 있는 쪽으로 통일 */
function normTeacher(t){
  if(!t) return t;
  return String(t).split('/')[0].trim();  // "강라현/Sonya" → "강라현"
}
/* 반+구분에 대해 실제 담임 결정: 활용·문법이면 오버라이드 우선 */
function resolveQTeacher(branchId, semId, classLabel, gubun, fileTeacher){
  if(QAPP_OVERRIDE_GUBUNS.includes(gubun)){
    const ov = (db.teacherOverrides||[]).find(o=>
      o.branchId===branchId && o.semesterId===semId &&
      o.classLabel===classLabel && o.gubun===gubun);
    if(ov && ov.teacher) return ov.teacher;
  }
  return fileTeacher;
}

/* 현재 분원·학기의 유효 성적 (퇴원생 제외) */
function activeScores(branchId, semId){
  const wd = withdrawnCodes(branchId, semId);
  const validClasses = qappValidClasses(branchId, semId);
  const validCodes = new Set((db.students||[]).map(s=>s.code));
  return (db.qappScores||[]).filter(s=>
    s.branchId===branchId && s.semesterId===semId &&
    s.studentCode && !wd.has(s.studentCode) &&
    validClasses.has(classKey(s.classLabel)) &&
    validCodes.has(s.studentCode));   // 홈페이지 명단에 있는 학생만
}

/* 홈페이지 semesterRecords의 className = 큐앱 classLabel. 여기 있는 반만 정규반 */
function classKey(name){
  // 맨 끝 "/X" (담당교사 코드) 제거 + 공백 정리해서 매칭 키 생성
  return String(name||'').replace(/\s+/g,'').replace(/\/[^/]*$/,'');
}
function qappValidClasses(branchId, semId){
  const set = new Set();
  (db.semesterRecords||[]).forEach(r=>{
    if(r.branchId===branchId && r.semesterId===semId && r.className){
      set.add(classKey(r.className));
    }
  });
  return set;
}

/* 반 단위 역산: 반 -> Set("구분|회차") = 그 반이 봐야 할 시험 목록 */
function classExamSets(scores){
  const map = {};  // classLabel -> Set
  scores.forEach(s=>{
    (map[s.classLabel] || (map[s.classLabel]=new Set())).add(s.gubun+'|'+s.hoi);
  });
  return map;
}

/* 학생 x (구분+회차)별 최종 상태 분류
   반환: 'pass'(첫통과) | 'repass'(재시험통과) | 'fail'(미통과) | 'noshow'(미응시)
   + 예약여부 */
function classifyExam(recs){
  if(!recs || recs.length===0) return {cat:'noshow', reserved:false};
  const passFirst  = recs.some(r=> r.eungsi==='응시' && r.tonggwa==='통과');
  const passRetest = recs.some(r=> r.eungsi==='재시험' && r.tonggwa==='통과');
  const reserved   = recs.some(r=> qNorm(r.yeyak));
  if(passFirst)  return {cat:'pass',   reserved};
  if(passRetest) return {cat:'repass', reserved};
  const allNoshow = recs.every(r=> r.eungsi==='미응시');
  if(allNoshow)  return {cat:'noshow', reserved};
  return {cat:'fail', reserved};
}

/* 빈 집계 버킷 */
function emptyAgg(){
  return {total:0, pass:0, repass:0, fail:0, noshow:0, fail_rv:0, noshow_rv:0};
}
function passRate(a){
  return a.total ? Math.round((a.pass+a.repass)*100/a.total) : 0;
}
/* 학생코드 → 입학일 (semesterRecords에서). 없으면 null(=학기초부터) */
function enrollDateOf(branchId, semId){
  const map = {};  // code -> enrollDate
  (db.semesterRecords||[]).forEach(r=>{
    if(r.branchId===branchId && r.semesterId===semId && r.enrollDate){
      const stu = db.students.find(s=>s.id===r.studentId);
      if(stu && stu.code) map[stu.code] = r.enrollDate;
    }
  });
  return map;
}
/* 한글이름 → 대표 표시명(영어 있는 형태 우선) */
function teacherDisplayMap(branchId, semId){
  const map = {};  // 한글 → 대표 전체이름
  (db.qappScores||[]).forEach(s=>{
    if(s.branchId!==branchId || s.semesterId!==semId || !s.teacher) return;
    const key = normTeacher(s.teacher);
    // 영어이름 있는 형태(/뒤가 '-'나 빈값 아님)를 우선 저장
    const hasEng = s.teacher.includes('/') && !/\/\s*-?\s*$/.test(s.teacher);
    if(!map[key] || (hasEng && !map[key].includes('/'))) map[key] = s.teacher;
    else if(!map[key]) map[key] = s.teacher;
  });
  return map;
}
/* 핵심 집계 엔진.
   groupBy: 'branch' | 'teacher' | 'class' | 'lesson' | 'student'
   filter:  {gubun, classLabel} 로 범위 좁히기 (옵션)
   반환: { [groupKey]: { [gubun]: aggBucket }, ... } + 메타 */
function aggregateScores(branchId, semId, opts={}){
  let scores = activeScores(branchId, semId);
  if(opts.teacherKey){ scores = scores.filter(s=>teacherKey(s.teacher)===opts.teacherKey); }
  const classSets = classExamSets(scores);
  const enrollMap = enrollDateOf(branchId, semId);
  const tDisplay = teacherDisplayMap(branchId, semId);
  // 반+구분+회차 -> 그 시험이 치러진 날짜 (누군가 응시한 날)
  const examDateMap = {};  // classLabel|gubun|hoi -> examDate
  scores.forEach(s=>{
    const k = s.classLabel+'|'+s.gubun+'|'+s.hoi;
    if(s.examDate && (!examDateMap[k] || s.examDate<examDateMap[k])) examDateMap[k]=s.examDate;
  });

  // (학생코드, 구분, 회차) -> 그 학생의 그 시험 기록들
  const byStuExam = {};
  scores.forEach(s=>{
    const k = s.studentCode+'|'+s.gubun+'|'+s.hoi;
    (byStuExam[k] || (byStuExam[k]=[])).push(s);
  });

  // 반별 학생 목록
  const classStudents = {};   // classLabel -> Set(code)
  const stuMeta = {};         // code -> {name, classLabel, teacherByGubun}
  scores.forEach(s=>{
    (classStudents[s.classLabel] || (classStudents[s.classLabel]=new Set())).add(s.studentCode);
    if(!stuMeta[s.studentCode]) stuMeta[s.studentCode] = {name:s.studentName, classLabel:s.classLabel, fileTeacher:s.teacher};
  });

  const result = {};  // groupKey -> gubun -> agg
  const meta = {};    // groupKey -> {label, ...}
  const groupBy = opts.groupBy || 'branch';

  // 회차 라벨 저장 (lesson 뷰용)
  const lessonLabel = {};  // "구분|회차" -> lesson

  Object.entries(classSets).forEach(([classLabel, examSet])=>{
    // 필터: 특정 반만
    if(opts.classLabel && classLabel!==opts.classLabel) return;
    const students = classStudents[classLabel] || new Set();

    examSet.forEach(examKey=>{
      const [gubun, hoi] = examKey.split('|');
      // 필터: 특정 구분만
      if(opts.gubun && gubun!==opts.gubun) return;

      students.forEach(code=>{
        const recs = byStuExam[code+'|'+gubun+'|'+hoi];
        // 미응시(기록 없음)인데, 그 시험이 이 학생 입학일보다 전에 치러졌으면 → 없는 시험 (제외)
        if(!recs){
          const enroll = enrollMap[code];
          const examDate = examDateMap[classLabel+'|'+gubun+'|'+hoi];
          if(enroll && examDate && examDate < enroll) return;  // 입학 전 시험은 건너뜀
        }
        const {cat, reserved} = classifyExam(recs);
        if(recs && recs[0] && recs[0].lesson) lessonLabel[gubun+'|'+hoi] = recs[0].lesson;

        // 그룹 키 결정
        let gkey, glabel;
        if(groupBy==='branch'){ gkey='ALL'; glabel='분원 전체'; }
        else if(groupBy==='teacher'){
          const rawT = resolveQTeacher(branchId, semId, classLabel, gubun, stuMeta[code]?.fileTeacher||'');
          gkey = normTeacher(rawT);   // 한글이름으로 통합
          glabel = gkey;              // 표시명은 아래에서 대표명으로 교체
        }
        else if(groupBy==='class'){ gkey=classLabel; glabel=classLabel; }
        else if(groupBy==='lesson'){ gkey=gubun+'|'+hoi; glabel=hoi+'회'; }
        else if(groupBy==='student'){ gkey=code; glabel=stuMeta[code]?.name||code; }

        if(!result[gkey]){ result[gkey]={}; QAPP_GUBUNS.forEach(g=>result[gkey][g]=emptyAgg()); meta[gkey]={label: groupBy==='teacher' ? (tDisplay[gkey]||glabel) : glabel}; }
        const a = result[gkey][gubun];
        a.total++;
        a[cat]++;
        if((cat==='fail'||cat==='noshow') && reserved) a[cat+'_rv']++;
      });
    });
  });

  return {result, meta, lessonLabel};
}
/* 학생별 집계 — 역산 없이, 실제 응시 기록만. (반 꼬임 유령 방지) */
function aggregateStudents(branchId, semId, opts={}){
  let scores = activeScores(branchId, semId);
  if(opts.teacherKey){ scores = scores.filter(s=>teacherKey(s.teacher)===opts.teacherKey); }
  // 학생 x (구분+회차)로 묶어서 최종 상태 분류
  const byStuExam = {};
  scores.forEach(s=>{
    const k = s.studentCode+'|'+s.gubun+'|'+s.hoi;
    (byStuExam[k]||(byStuExam[k]=[])).push(s);
  });
  const result = {}, meta = {};
  const seen = new Set();
  Object.keys(byStuExam).forEach(k=>{
    const [code,gubun,hoi] = k.split('|');
    const recs = byStuExam[k];
    const {cat, reserved} = classifyExam(recs);
    if(!result[code]){ result[code]={}; QAPP_GUBUNS.forEach(g=>result[code][g]=emptyAgg()); meta[code]={label:recs[0].studentName||code}; }
    const a = result[code][gubun];
    a.total++; a[cat]++;
    if((cat==='fail'||cat==='noshow') && reserved) a[cat+'_rv']++;
  });
  return {result, meta};
}
/* ========================================================================
   STaRT 시험 통과율 — 화면
   ======================================================================== */
function passState(){
  if(!state.pass) state.pass = {view:'branch', gubun:'', classLabel:''};
  return state.pass;
}
function setPassView(v){ const p=passState(); p.view=v; p.gubun=''; p.classLabel=''; render(); }
function setPassGubun(g){ const p=passState(); p.gubun=g; p.view='class'; render(); }  // 도넛 클릭 → 그 구분 반별로
function setPassGubunFilter(g){ const p=passState(); p.gubun=g; p.classLabel=''; render(); }  // 필터 칩
function passOpenClass(clsEnc){ const p=passState(); p.classLabel=decodeURIComponent(clsEnc); p.view='lesson'; render(); }
function passOpenLessonStudents(clsEnc, g, h){ const p=passState(); p.classLabel=decodeURIComponent(clsEnc); p.lessonGubun=g; p.lessonHoi=h; p.view='lessonStudent'; render(); }

function passDonut(a, size){
  const rate = passRate(a);
  const passPct = a.total?Math.round((a.pass+a.repass)*100/a.total):0;
  const failPct = a.total?Math.round(a.fail*100/a.total):0;
  const noPct   = a.total?Math.round(a.noshow*100/a.total):0;
  const bad = rate < 75;
  const cPass='#B8A6F0', cFail=bad?'#EE93B0':'#F5B4CB', cNo='#D9D3E8';
  const track=bad?'#FBEEF3':'#F3F0F9';
  const center=bad?'#B05478':'#5B4B8A';
  return `<div style="position:relative;width:${size}px;height:${size}px;flex:none">
    <svg viewBox="0 0 42 42" style="width:${size}px;height:${size}px;transform:rotate(-90deg)">
      <circle cx="21" cy="21" r="15.9" fill="none" stroke="${track}" stroke-width="4.5"/>
      <circle cx="21" cy="21" r="15.9" fill="none" stroke="${cPass}" stroke-width="4.5" stroke-dasharray="${passPct} 100"/>
      <circle cx="21" cy="21" r="15.9" fill="none" stroke="${cFail}" stroke-width="4.5" stroke-dasharray="${failPct} 100" stroke-dashoffset="-${passPct}"/>
      <circle cx="21" cy="21" r="15.9" fill="none" stroke="${cNo}" stroke-width="4.5" stroke-dasharray="${noPct} 100" stroke-dashoffset="-${passPct+failPct}"/>
    </svg>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
      <span style="font-size:${Math.round(size*0.22)}px;font-weight:700;color:${center};line-height:1">${rate}%</span>
      ${size>=80?`<span style="font-size:9.5px;color:#A99FC4;margin-top:2px">통과</span>`:''}
    </div>
  </div>`;
}

function passBigCard(gubun, a){
  const bad = passRate(a) < 75;
  const border = bad?'#F7DCE6':'#ECE7F5';
  const pct = v=> a.total?Math.round(v*100/a.total):0;
  const legend = (label,val,pctv,color,strong)=>`
    <div style="display:flex;align-items:center;gap:8px;font-size:12px">
      <span style="width:9px;height:9px;border-radius:50%;background:${color};flex:none"></span>
      <span style="color:${strong?'#B05478':'#6B5D9E'};flex:1;${strong?'font-weight:700':''}">${label}</span>
      <span style="color:${strong?'#B05478':'#3D3560'};font-weight:700">${val}</span>
      <span style="color:#A99FC4;width:34px;text-align:right">${pctv}%</span>
    </div>`;
  return `<div onclick="setPassGubun('${gubun}')" style="cursor:pointer;background:var(--surface-2);border:0.5px solid ${border};border-radius:16px;padding:18px 20px;display:flex;align-items:center;gap:20px">
    ${passDonut(a,104)}
    <div style="flex:1;min-width:0">
      <div style="font-size:16px;font-weight:700;color:#3D3560;margin-bottom:1px">${esc(gubun)}</div>
      <div style="font-size:11px;color:#A99FC4;margin-bottom:13px">총 ${a.total} 시험</div>
      <div style="display:flex;flex-direction:column;gap:7px">
        ${legend('통과', a.pass+a.repass, pct(a.pass+a.repass), '#B8A6F0', false)}
        ${legend('미통과', a.fail, pct(a.fail), bad?'#EE93B0':'#F5B4CB', bad)}
        ${legend('미응시', a.noshow, pct(a.noshow), '#D9D3E8', false)}
      </div>
      ${(a.fail_rv||a.noshow_rv)?`<div style="margin-top:9px;padding-top:9px;border-top:0.5px solid #EEEBF6;font-size:10.5px;color:#A99FC4">예약: 미통과 ${a.fail_rv} · 미응시 ${a.noshow_rv}</div>`:''}
    </div>
  </div>`;
}

function passListRow(label, a, onclick, sub){
  const bad = passRate(a) < 75;
  return `<div ${onclick?`onclick="${onclick}"`:''} style="display:flex;align-items:center;gap:16px;padding:13px 4px;border-bottom:0.5px solid #EEEBF6;${onclick?'cursor:pointer':''}">
    <div style="flex:none">${passDonut(a,52)}</div>
    <div style="flex:1;min-width:0">
      <div style="font-size:13.5px;font-weight:700;color:#2E2748">${esc(label)}</div>
      ${sub?`<div style="font-size:11px;color:#A99FC4;margin-top:1px">${esc(sub)}</div>`:''}
    </div>
    <div style="font-size:11.5px;color:${bad?'#B05478':'#8A7CB8'};text-align:right;white-space:nowrap">
      미통과 <b style="color:${bad?'#993556':'#4B2FB8'}">${a.fail}</b> · 미응시 <b style="color:#4B2FB8">${a.noshow}</b>
    </div>
  </div>`;
}
/* 반별 행 — 담임 지정 버튼 포함 */
function passRowWithOverride(classLabel, a){
  const bad = passRate(a) < 75;
  const enc = encodeURIComponent(classLabel);
  return `<div style="display:flex;align-items:center;gap:16px;padding:13px 4px;border-bottom:0.5px solid #EEEBF6">
    <div onclick="passOpenClass('${enc}')" style="flex:none;cursor:pointer">${passDonut(a,52)}</div>
    <div onclick="passOpenClass('${enc}')" style="flex:1;min-width:0;cursor:pointer">
      <div style="font-size:13.5px;font-weight:700;color:#2E2748">${esc(classLabel)}</div>
      <div style="font-size:11px;color:#A99FC4;margin-top:1px">클릭 → 회차별</div>
    </div>
    <div style="font-size:11.5px;color:${bad?'#B05478':'#8A7CB8'};text-align:right;white-space:nowrap">
      미통과 <b style="color:${bad?'#993556':'#4B2FB8'}">${a.fail}</b> · 미응시 <b style="color:#4B2FB8">${a.noshow}</b>
    </div>
    <button class="btn sm" onclick="openTeacherOverride('${enc}')" style="flex:none">담임 지정</button>
  </div>`;
}
/* 담임 행 — 클릭하면 반 목록 + 시험구분별 상세 펼침 */
function passTeacherRow(teacher, sortAgg, byGubun, branchId){
  if(!state.passOpenTeachers) state.passOpenTeachers = {};
  if(!state.passTeacherClass) state.passTeacherClass = {};
  const open = !!state.passOpenTeachers[teacher];
  const bad = passRate(sortAgg) < 75;
  const semId = state.semId;

  const teacherKey = normTeacher(teacher);
  const classes = [...new Set(activeScores(branchId, semId)
    .filter(s=> normTeacher(resolveQTeacher(branchId, semId, s.classLabel, s.gubun, s.teacher))===teacherKey)
    .map(s=>s.classLabel))];

  const head = `<div onclick="togglePassTeacher('${encodeURIComponent(teacher)}')" style="display:flex;align-items:center;gap:16px;padding:13px 4px;cursor:pointer;${open?'':'border-bottom:0.5px solid #EEEBF6'}">
    <div style="flex:none">${passDonut(sortAgg,52)}</div>
    <div style="flex:1;min-width:0">
      <div style="font-size:13.5px;font-weight:700;color:#2E2748">${esc(teacher)}</div>
      <div style="font-size:11px;color:#A99FC4;margin-top:1px">담임 · 반 ${classes.length}개 ${open?'▲':'▼'}</div>
    </div>
    <div style="font-size:11.5px;color:${bad?'#B05478':'#8A7CB8'};text-align:right;white-space:nowrap">
      미통과 <b style="color:${bad?'#993556':'#4B2FB8'}">${sortAgg.fail}</b> · 미응시 <b style="color:#4B2FB8">${sortAgg.noshow}</b>
    </div>
  </div>`;

  if(!open) return head;

  // 선택된 반 (없으면 전체)
  const selClass = state.passTeacherClass[teacher] || '';
  const shortName = c=> banLevel(c) || c;   // 닫는 대괄호가 빠져도 레벨만 뽑는다

  // 반 태그 (클릭 필터) — "전체" + 각 반
  const tag = (label, cls, active)=>`<span onclick="event.stopPropagation();selectPassTeacherClass('${encodeURIComponent(teacher)}','${encodeURIComponent(cls)}')" style="font-size:11.5px;padding:4px 11px;border-radius:8px;cursor:pointer;${active?'background:#7C5CFF;color:#fff':'background:#F1ECFC;color:#5B4B8A'}">${esc(label)}</span>`;
  const tags = tag('전체','',!selClass) + classes.map(c=>tag(shortName(c), c, selClass===c)).join('');

  // 표 데이터: 선택 반이 있으면 그 반만 재집계, 없으면 담임 전체(byGubun)
  let showGubun = byGubun;
  if(selClass){
    const {result} = aggregateScores(branchId, semId, {groupBy:'class', classLabel:selClass});
    showGubun = result[selClass] || {};
  }

  const gLabel = g=> g==='모범인증'?'문법인증':g;
  const rowsHtml = QAPP_GUBUNS.map(g=>{
    const a = showGubun[g];
    if(!a || !a.total) return '';
    const gbad = passRate(a)<75;
    return `<tr style="border-top:0.5px solid #EEEBF6">
      <td style="padding:6px 0;color:${gbad?'#B05478':'#3D3560'};font-weight:700;text-align:left">${esc(gLabel(g))}</td>
      <td style="text-align:center">${a.total}</td>
      <td style="text-align:center;color:#7C5CD9">${a.pass+a.repass}</td>
      <td style="text-align:center;color:${gbad?'#993556':'#B05478'};${gbad?'font-weight:700':''}">${a.fail}</td>
      <td style="text-align:center;color:#A99FC4">${a.noshow}</td>
    </tr>`;
  }).join('');

  const panel = `<div style="padding:4px 4px 16px;background:#FAF8FE;border-radius:0 0 12px 12px;margin-bottom:6px;border-bottom:0.5px solid #EEEBF6">
    <div style="padding:0 12px 12px">
      <div style="font-size:11px;color:#A99FC4;margin-bottom:6px">반 선택 (담당 ${classes.length}개)</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">${tags}</div>
      <div style="font-size:11px;color:#A99FC4;margin-bottom:6px">${selClass?esc(shortName(selClass))+' 반':'전체'} · 시험구분별</div>
      <table style="width:100%;font-size:12px;border-collapse:collapse;table-layout:fixed">
        <tr style="color:#A99FC4;font-size:10.5px">
          <td style="padding:2px 0;width:28%;text-align:left">구분</td>
          <td style="text-align:center;width:18%">총</td>
          <td style="text-align:center;width:18%">통과</td>
          <td style="text-align:center;width:18%">미통과</td>
          <td style="text-align:center;width:18%">미응시</td>
        </tr>
        ${rowsHtml||'<tr><td colspan="5" style="padding:12px;text-align:center;color:#A99FC4">데이터 없음</td></tr>'}
      </table>
    </div>
  </div>`;

  return head + panel;
}
function selectPassTeacherClass(tEnc, cEnc){
  const t = decodeURIComponent(tEnc), c = decodeURIComponent(cEnc);
  if(!state.passTeacherClass) state.passTeacherClass = {};
  state.passTeacherClass[t] = c;
  render();
}
function togglePassTeacher(tEnc){
  const t = decodeURIComponent(tEnc);
  if(!state.passOpenTeachers) state.passOpenTeachers = {};
  state.passOpenTeachers[t] = !state.passOpenTeachers[t];
  render();
}
/* 특정 반·구분·회차의 학생별 상태 */
function passLessonStudents(branchId, semId, classLabel, gubun, hoi){
  const scores = activeScores(branchId, semId).filter(s=>s.classLabel===classLabel);
  const codes = [...new Set(scores.map(s=>s.studentCode))];
  const nameOf = {};
  (db.qappScores||[]).forEach(s=>{ if(s.studentCode && !nameOf[s.studentCode]) nameOf[s.studentCode]=s.studentName; });
  return codes.map(code=>{
    const recs = (db.qappScores||[]).filter(s=>s.branchId===branchId && s.semesterId===semId && s.classLabel===classLabel && s.studentCode===code && s.gubun===gubun && s.hoi===hoi)
      .sort((a,b)=> (a.examDate||'').localeCompare(b.examDate||''));  // 시간순
    const {cat, reserved} = classifyExam(recs);
    return {code, name:nameOf[code]||code, cat, reserved, attempts:recs};
  }).sort((a,b)=>{
    const order={fail:0,noshow:1,repass:2,pass:3};
    return order[a.cat]-order[b.cat];
  });
}
/* 응시 이력 중 예약일시 추출 (가장 최근 것) */
function passReserveInfo(attempts){
  const withRv = attempts.filter(a=> a.yeyak && String(a.yeyak).trim());
  if(!withRv.length) return '';
  const raw = String(withRv[withRv.length-1].yeyak).trim();
  // "2026-07-14 / 20:00" → "07-14 20:00"
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})\s*\/?\s*(\d{1,2}:\d{2})/);
  if(m) return `${m[2]}-${m[3]} ${m[4]}`;
  return raw;
}
function passStudentStatusRow(s){
  const badge = {
    pass:   ['통과','#EEF1FE','#4B2FB8'],
    repass: ['재시험 통과','#F0ECFA','#7C5CD9'],
    fail:   ['미통과','#FBEAF0','#B05478'],
    noshow: ['미응시','#F1EFE8','#8A857A'],
  }[s.cat];
  // 응시 이력별 점수
  const tries = s.attempts.filter(a=> a.eungsi==='응시' || a.eungsi==='재시험');
  let scoreLine = '';
  if(tries.length){
    scoreLine = tries.map((a,i)=>{
      const label = a.eungsi==='재시험' ? `재시험` : '1차';
      const pass = a.tonggwa==='통과';
      return `<span style="color:${pass?'#4B2FB8':'#B05478'}">${tries.length>1?label+' ':''}${a.jumsu}/${a.baejeom}</span>`;
    }).join(' <span style="color:#CFC7E0">·</span> ');
  } else {
    scoreLine = `<span style="color:#A99FC4">미응시</span>`;
  }
 const stu = db.students.find(x=>x.code===s.code);
  const schoolInfo = stu ? `${stu.school||''} ${stu.grade||''}`.trim() : '';
  const reserve = (s.cat==='fail'||s.cat==='noshow') ? passReserveInfo(s.attempts) : '';
  return `<div class="pass-student-row" style="display:flex;align-items:center;gap:10px;padding:12px 4px;border-bottom:0.5px solid #EEEBF6">
    <div class="pss-name" style="width:76px;flex:none;font-size:13.5px;font-weight:700;color:#2E2748;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</div>
    <div class="pss-school" style="width:140px;flex:none;font-size:11px;color:#A99FC4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(schoolInfo)}</div>
    <div class="pss-score" style="flex:1;font-size:12px">${scoreLine}</div>
    ${reserve?`<span style="font-size:10.5px;color:#7C5CD9;background:#F1ECFC;padding:3px 8px;border-radius:6px;white-space:nowrap;flex:none">예약 ${esc(reserve)}</span>`:''}
    <span style="font-size:11.5px;font-weight:700;color:${badge[2]};background:${badge[1]};padding:4px 11px;border-radius:8px;white-space:nowrap;flex:none">${badge[0]}</span>
  </div>`;
}
/* 학생별 행 (전체 시험 집계 + 클릭하면 상세) */
function passStudentRow(code, name, a, branchId){
  const open = state.passOpenStudent===code;
  const total=a.total, pass=a.pass+a.repass, fail=a.fail, noshow=a.noshow;
  const stu = db.students.find(x=>x.code===code);
  const school = stu?`${stu.school||''} ${stu.grade||''}`.trim():'';
  const bad = passRate(a)<75;
  const head = `<div onclick="togglePassStudent('${code}')" style="display:flex;align-items:center;gap:12px;padding:13px 4px;cursor:pointer;${open?'':'border-bottom:0.5px solid #EEEBF6'}">
    <div style="flex:none">${passDonut(a,46)}</div>
    <div style="flex:1;min-width:0">
      <div style="font-size:13.5px;font-weight:700;color:#2E2748">${esc(name)} ${open?'▲':'▼'}</div>
      <div style="font-size:11px;color:#A99FC4">${esc(school)}</div>
    </div>
    <div style="font-size:11.5px;color:#8A7CB8;text-align:right;white-space:nowrap">
      총 <b style="color:#4B2FB8">${total}</b> · 통과 <b style="color:#4B2FB8">${pass}</b> · 미통과 <b style="color:${bad?'#993556':'#B05478'}">${fail}</b> · 미응시 <b style="color:#8A857A">${noshow}</b>
    </div>
  </div>`;
 if(!open) return head;
  return head + passStudentDetail(code, branchId);
}
function togglePassStudent(code){
  const y = window.scrollY;
  state.passOpenStudent = state.passOpenStudent===code ? null : code;
  render();
  requestAnimationFrame(()=>window.scrollTo(0, y));
}

/* 학생 상세: 시험구분별 묶어서 회차순, 교재·레슨·점수·통과여부 */
function passStudentDetail(code, branchId){
  branchId = branchId || session.branchId;
  const semId = state.semId;
  const scores = activeScores(branchId, semId).filter(s=>s.studentCode===code);
  // (구분, 회차)별 묶기
  const byKey = {};
  scores.forEach(s=>{ (byKey[s.gubun+'|'+s.hoi] || (byKey[s.gubun+'|'+s.hoi]=[])).push(s); });
  const gLabel=g=> g==='모범인증'?'문법인증':g;
  const gOrder={'CHAT':0,'성과':1,'활용':2,'모범인증':3};

  const keys = Object.keys(byKey).sort((a,b)=>{
    const [ga,ha]=a.split('|'), [gb,hb]=b.split('|');
    if(ga!==gb) return (gOrder[ga]??9)-(gOrder[gb]??9);
    return (parseInt(ha)||0)-(parseInt(hb)||0);
  });

  const rows = keys.map((k,i)=>{
    const [g,h]=k.split('|');
    const recs = byKey[k].sort((x,y)=>(x.examDate||'').localeCompare(y.examDate||''));
    const first = recs[0];
    const {cat} = classifyExam(recs);
    const badge = {pass:['통과','#4B2FB8'],repass:['재시험 통과','#7C5CD9'],fail:['미통과','#B05478'],noshow:['미응시','#8A857A']}[cat];
    // 응시 점수들
    const tries = recs.filter(r=>r.eungsi==='응시'||r.eungsi==='재시험');
    const scoreStr = tries.length
      ? tries.map(r=>`${r.eungsi==='재시험'?'재 ':''}${r.jumsu}/${r.baejeom}`).join(' · ')
      : '미응시';
    return `<tr style="border-top:0.5px solid #EEEBF6">
      <td style="padding:8px 4px;font-size:11px;color:#B8A6F0;font-weight:700;text-align:center;width:26px">${i+1}</td>
      <td style="padding:8px 6px;font-size:11.5px;font-weight:700;color:#3D3560;white-space:nowrap">${esc(gLabel(g))} ${esc(h)}회</td>
      <td style="padding:8px 6px;font-size:11px;color:#8A7CB8">${esc(first.textbook||'')}${first.lesson?` · ${esc(first.lesson)}`:''}</td>
      <td style="padding:8px 6px;font-size:11.5px;color:#3D3560;text-align:right;white-space:nowrap">${esc(scoreStr)}</td>
      <td style="padding:8px 6px;text-align:right;white-space:nowrap"><span style="font-size:10.5px;font-weight:700;color:${badge[1]}">${badge[0]}</span></td>
    </tr>`;
  }).join('');

  return `<div style="padding:6px 4px 16px;background:#FAF8FE;border-radius:0 0 12px 12px;margin-bottom:6px;border-bottom:0.5px solid #EEEBF6">
    <table style="width:100%;border-collapse:collapse">${rows}</table>
  </div>`;
}
/* 여러 gubun 버킷을 하나로 합산 */
function sumAggs(byGubun){
  const out = emptyAgg();
  QAPP_GUBUNS.forEach(g=>{
    const a=byGubun[g]; if(!a) return;
    out.total+=a.total; out.pass+=a.pass; out.repass+=a.repass;
    out.fail+=a.fail; out.noshow+=a.noshow; out.fail_rv+=a.fail_rv; out.noshow_rv+=a.noshow_rv;
  });
  return out;
}
/* 반의 활용·문법 담임 지정 팝업 */
function openTeacherOverride(clsEnc){
  const classLabel = decodeURIComponent(clsEnc);
  const branchId = session.branchId, semId = state.semId;
  const cur = {};
  QAPP_OVERRIDE_GUBUNS.forEach(g=>{
    const ov = (db.teacherOverrides||[]).find(o=>o.branchId===branchId && o.semesterId===semId && o.classLabel===classLabel && o.gubun===g);
    cur[g] = ov ? ov.teacher : '';
  });
  // 파일 기준 기본 담임 (참고 표시용)
  const fileTeacher = (db.qappScores||[]).find(s=>s.branchId===branchId && s.semesterId===semId && s.classLabel===classLabel)?.teacher || '';

  openModal(`
    <div class="modal-head"><div><h3>담임 지정</h3></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="pd" style="margin-bottom:14px">${esc(classLabel)}<br>
        <span style="color:var(--ink-3)">파일 기준 담임: ${esc(fileTeacher.split('/')[0]||'-')} · CHAT·성과는 항상 이 담임입니다.</span></div>
      ${QAPP_OVERRIDE_GUBUNS.map(g=>`
        <div class="field" style="margin-bottom:12px">
          <label>${g==='모범인증'?'문법인증':esc(g)} 담임</label>
          <input id="ov_${g}" value="${esc(cur[g])}" placeholder="비우면 파일 기준 담임 사용">
        </div>`).join('')}
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal()">취소</button>
      <button class="btn primary" id="ovSave">저장</button>
    </div>`);
  el('ovSave').onclick = ()=> saveTeacherOverride(classLabel);
}

function saveTeacherOverride(classLabel){
  const branchId = session.branchId, semId = state.semId;
  QAPP_OVERRIDE_GUBUNS.forEach(g=>{
    const val = (el('ov_'+g)?.value||'').trim();
    let ov = (db.teacherOverrides||[]).find(o=>o.branchId===branchId && o.semesterId===semId && o.classLabel===classLabel && o.gubun===g);
    if(val){
      if(ov){ ov.teacher = val; }
      else { (db.teacherOverrides||(db.teacherOverrides=[])).push({id:uid('ov'),branchId,semesterId:semId,classLabel,gubun:g,teacher:val}); }
    } else if(ov){
      // 비우면 오버라이드 제거
      db.teacherOverrides = db.teacherOverrides.filter(o=>o.id!==ov.id);
    }
  });
  showSaving('담임 저장 중…');
  saveDB().then(ok=>{ hideSaving(); toast(ok?'담임이 저장되었습니다':'저장 실패, 다시 시도하세요', ok?'ok':'err'); closeModal(); render(); });
}
function renderPassrateHub(){
  const semId = state.semId;
  crumbs([{label:'STaRT 시험 통과율'}]);
  const gLabel = g=> g==='모범인증'?'문법인증':g;

  const cards = (db.branches||[]).map(b=>{
    const {result} = aggregateScores(b.id, semId, {groupBy:'branch'});
    const agg = result['ALL'];
    const hasData = agg && QAPP_GUBUNS.some(g=>agg[g]&&agg[g].total);
    if(!hasData){
      return `<div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:16px 18px;opacity:0.65">
        <div style="font-size:15px;font-weight:700;color:#2E2748;margin-bottom:2px">${esc(b.name)}</div>
        <div style="font-size:11px;color:#A99FC4;margin-bottom:14px">아직 성적 미업로드</div>
        <div style="display:flex;align-items:center;justify-content:center;height:100px;color:#C4BBDE;font-size:12px">성적 데이터가 없습니다</div>
      </div>`;
    }
    const GCOLOR = {
      'CHAT':    { bg:'linear-gradient(135deg,#F3EEFF,#EAE2FB)', label:'#7C6BB0', sub:'#B4A6E0', num:'#6B4FD6', pass:'#8A7CB8' },
      '성과':    { bg:'linear-gradient(135deg,#E8F6EF,#DDF0E6)', label:'#2E8B6B', sub:'#9BD3BC', num:'#1F9268', pass:'#6BAF97' },
      '활용':    { bg:'linear-gradient(135deg,#E9F1FC,#DEEBFA)', label:'#3D7BC0', sub:'#A4C4E8', num:'#2E6FBE', pass:'#7B9DC8' },
      '문법인증':{ bg:'linear-gradient(135deg,#FDEFF3,#FBE3EC)', label:'#C2567E', sub:'#E9AFC5', num:'#C2567E', pass:'#C88BA3' },
    };
    const cell = g=>{
      const a = agg[g]||emptyAgg();
      const rate = passRate(a);
      const c = GCOLOR[g] || GCOLOR['CHAT'];
      if(!a.total) return `<div style="background:#F5F2FC;border-radius:12px;padding:11px 13px"><div style="font-size:11px;color:#C4BBDE;margin-bottom:4px">${gLabel(g)}</div><div style="font-size:21px;font-weight:700;color:#D6CEEC">–</div></div>`;
      const passed = a.pass + a.repass;
      return `<div style="background:${c.bg};border-radius:12px;padding:11px 13px">
        <div style="font-size:11px;color:${c.label};margin-bottom:4px;font-weight:500">${gLabel(g)} <span style="color:${c.sub};font-weight:400">· 총 ${a.total.toLocaleString()}</span></div>
        <div style="display:flex;align-items:baseline;gap:6px">
          <span style="font-size:21px;font-weight:700;color:${c.num}">${rate}<span style="font-size:12px">%</span></span>
          <span style="font-size:11px;color:${c.pass}">통과 ${passed.toLocaleString()}</span>
        </div>
      </div>`;
    };
    return `<div onclick="go('passrate-hub/branch/${b.id}')" style="background:var(--surface-2);border:1px solid #ECE7F5;border-radius:18px;padding:18px 20px;cursor:pointer;transition:.18s;box-shadow:0 2px 12px rgba(124,92,255,.05)" onmouseover="this.style.borderColor='#C9B9F5';this.style.boxShadow='0 6px 20px rgba(124,92,255,.12)'" onmouseout="this.style.borderColor='#ECE7F5';this.style.boxShadow='0 2px 12px rgba(124,92,255,.05)'">
      <div style="font-size:15.5px;font-weight:700;color:#3D2E6B;margin-bottom:2px">${esc(b.name)}</div>
      <div style="font-size:11px;color:#B4A6D8;margin-bottom:14px">클릭해서 상세 보기</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${cell('CHAT')}${cell('성과')}${cell('활용')}${cell('문법인증')}
      </div>
      <div style="text-align:right;margin-top:12px;font-size:11.5px;color:#7C5CD9">상세 ›</div>
    </div>`;
  }).join('');

  el('content').innerHTML = `
    <div class="page-head"><h2>STaRT 시험 통과율</h2>
      <div class="sub">전 분원 · ${esc(db.semesters.find(s=>s.id===semId).name)} · 카드를 클릭하면 상세로 이동</div></div>
    <div style="font-size:14px;font-weight:700;color:#3D3560;margin-bottom:12px">분원별 현황</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${cards}</div>`;
}
function renderPassrate(viewBranchId){
  const isAdminView = session.role==='admin' && viewBranchId;
  const isTeacherView = session.role==='teacher';
  const tKey = isTeacherView ? teacherKey(session.teacherName) : null;
  const branchId = isAdminView ? viewBranchId : session.branchId, semId = state.semId;
  const p = passState();
  // 담임은 '내 통과율(myteacher)' + '학생별'만
  if(isTeacherView && p.view!=='myteacher' && p.view!=='student'){ p.view='myteacher'; }
  crumbs([{label:'STaRT 시험 통과율'}]);
  const scoreCount = activeScores(branchId, semId).length;

  const branchName = getBranch(branchId)?.name || '';
  const uploadZone = (isAdminView || isTeacherView) ? `
    <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:#F6F3FC;border-radius:12px;margin-bottom:18px">
      <span style="font-size:15px">👁</span>
      <span style="font-size:12px;color:#8478A8"><b style="color:#5B4B8A">${esc(branchName)}</b> · 조회 전용 · 성적 업로드는 해당 분원 계정에서 합니다</span>
      <span onclick="setPassView('branch');go('passrate-hub')" style="margin-left:auto;font-size:11.5px;color:#7C5CD9;cursor:pointer;white-space:nowrap">← 분원 목록</span>
    </div>` : `
    <label style="display:block;cursor:pointer;margin-bottom:20px">
      <div style="border:1px dashed var(--line);border-radius:14px;padding:16px 18px;display:flex;align-items:center;justify-content:space-between;background:var(--surface-2)">
        <div style="display:flex;align-items:center;gap:12px">
          <span style="font-size:20px">📊</span>
          <div>
            <div style="font-size:13.5px;font-weight:700;color:#3D3560">Q앱 성적 엑셀 업로드</div>
            <div style="font-size:11.5px;color:#A99FC4">날짜순 누적 · 중복 자동 제거 · 퇴원생 자동 제외</div>
          </div>
        </div>
        <div style="font-size:11.5px;color:#A99FC4">현재 ${scoreCount.toLocaleString()}건 누적</div>
      </div>
      <input type="file" accept=".xlsx,.xls,.csv" style="display:none"
        onchange="if(this.files[0]){importQappScores(this.files[0]); this.value='';}">
    </label>`;

  if(scoreCount===0){
    el('content').innerHTML = `
      <div class="page-head"><h2>STaRT 시험 통과율</h2>
        <div class="sub">Q앱 성적 엑셀을 올리면 시험구분별 통과율을 분석합니다.</div></div>
      ${uploadZone}
      ${emptyState('아직 성적 데이터가 없습니다','큐앱에서 성적 조회 엑셀을 다운받아 업로드하세요. 날짜순으로 누적됩니다.')}`;
    return;
  }

  const gLabel = g=> g==='모범인증'?'문법인증':g;

  // 메인 탭
  const mainTab = (v,label)=>`<span onclick="setPassView('${v}')" style="font-size:12.5px;padding:6px 14px;border-radius:999px;cursor:pointer;${p.view===v?'background:#7C5CFF;color:#fff':'border:0.5px solid var(--line);color:#6B5D9E'}">${label}</span>`;

  // 시험구분 필터 칩 (담임별/반별/학생별에서만)
  const filterChips = ()=>{
    const chip = (g,label)=>`<span onclick="setPassGubunFilter('${g}')" style="font-size:11.5px;padding:5px 12px;border-radius:999px;cursor:pointer;${p.gubun===g?'background:#B8A6F0;color:#fff':'border:0.5px solid var(--line);color:#8A7CB8'}">${label}</span>`;
    return `<div style="display:flex;gap:6px;margin-bottom:16px;flex-wrap:wrap">
      ${chip('','전체')}
      ${QAPP_GUBUNS.map(g=>chip(g,gLabel(g))).join('')}
    </div>`;
  };

  let body='';

  // ===== 분원 전체 =====
  if(p.view==='branch'){
    const {result} = aggregateScores(branchId, semId, {groupBy:'branch'});
    const agg = result['ALL']||{};
    body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${QAPP_GUBUNS.map(g=> agg[g]&&agg[g].total ? passBigCard(g, agg[g]) : '').join('')}
    </div>
    <div style="margin-top:14px;font-size:11.5px;color:#A99FC4;text-align:center">시험구분 카드를 클릭하면 그 시험 기준으로 반별을 볼 수 있습니다.</div>`;
  }

  // ===== 담임별 =====
  else if(p.view==='teacher'){
    const {result, meta} = aggregateScores(branchId, semId, {groupBy:'teacher'});
    const rows = Object.keys(result).map(k=>{
      const a = p.gubun ? result[k][p.gubun] : sumAggs(result[k]);
      return {k, a, byGubun:result[k], label:meta[k].label};
    }).filter(x=>x.a && x.a.total).sort((x,y)=>passRate(x.a)-passRate(y.a));
    body = `<div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
      ${rows.map(x=>passTeacherRow(x.label, x.a, x.byGubun, branchId)).join('')||emptyRow()}
    </div>`;
  }

  // ===== 반별 =====
  else if(p.view==='class'){
    const {result, meta} = aggregateScores(branchId, semId, {groupBy:'class', gubun:p.gubun, teacherKey:tKey});
    const rows = Object.keys(result).map(k=>({k, a: p.gubun?result[k][p.gubun]:sumAggs(result[k]), label:meta[k].label}))
      .filter(x=>x.a && x.a.total).sort((x,y)=>passRate(x.a)-passRate(y.a));
    body = `<div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
      ${rows.map(x=>passListRow(x.label,x.a,`passOpenClass('${encodeURIComponent(x.label)}')`,'')).join('')||emptyRow()}
    </div>`;
  }

  // ===== 반 → 회차별 =====
  else if(p.view==='lesson'){
    const {result, lessonLabel} = aggregateScores(branchId, semId, {groupBy:'lesson', classLabel:p.classLabel, gubun:p.gubun, teacherKey:tKey});
    const rows = Object.keys(result).map(k=>{const [g,h]=k.split('|');return {k,g,h,a:result[k][g],lesson:lessonLabel[k]};})
      .filter(x=>x.a&&x.a.total).sort((x,y)=> x.g===y.g?(parseInt(x.h)||0)-(parseInt(y.h)||0):x.g.localeCompare(y.g));
    body = `<div style="margin-bottom:14px;font-size:12.5px;color:#6B5D9E"><span onclick="setPassView('class')" style="cursor:pointer;color:#7C5CFF">← 반별</span> · <b>${esc(p.classLabel)}</b>${p.gubun?` · ${esc(gLabel(p.gubun))}`:''} · 회차별</div>
    <div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
     ${rows.map(x=>passListRow(`${gLabel(x.g)} ${x.h}회`,x.a,`passOpenLessonStudents('${encodeURIComponent(p.classLabel)}','${x.g}','${x.h}')`,`총 ${x.a.total}명 · 미통과 ${x.a.fail} · 미응시 ${x.a.noshow}${x.lesson?' · '+x.lesson:''}`)).join('')||emptyRow()}
    </div>`;
  }

  // ===== 회차 → 학생별 =====
  else if(p.view==='lessonStudent'){
    const students = passLessonStudents(branchId, semId, p.classLabel, p.lessonGubun, p.lessonHoi);
    body = `<div style="margin-bottom:14px;font-size:12.5px;color:#6B5D9E"><span onclick="passOpenClass('${encodeURIComponent(p.classLabel)}')" style="cursor:pointer;color:#7C5CFF">← 회차별</span> · <b>${esc(p.classLabel)}</b> · ${esc(gLabel(p.lessonGubun))} ${esc(p.lessonHoi)}회 · 학생별</div>
    <div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
      ${students.map(s=>passStudentStatusRow(s)).join('')||emptyRow()}
    </div>`;
  }

  // ===== 학생별 (전체) =====
  else if(p.view==='student'){
    const {result, meta} = aggregateStudents(branchId, semId, {teacherKey:tKey});
    const rows = Object.keys(result).map(k=>({k, a: sumAggs(result[k]), byGubun:result[k], label:meta[k].label}))
      .filter(x=>x.a && x.a.total).sort((x,y)=>(y.a.fail+y.a.noshow)-(x.a.fail+x.a.noshow));
   const q = (state.passStudentSearch||'').trim();
    const filtered = q ? rows.filter(x=>x.label.includes(q)) : rows;
    body = `<div style="margin-bottom:14px">
      <input id="passStuSearch" value="${esc(q)}" placeholder="학생 이름 검색"
        oninput="state.passStudentSearch=this.value; window._pssPos=this.selectionStart; clearTimeout(window._pss); window._pss=setTimeout(render,300)"
        style="width:100%;padding:10px 14px;border:1px solid var(--line);border-radius:10px;font-size:14px">
    </div>
    <div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
      ${filtered.map(x=>passStudentRow(x.k, x.label, x.a, branchId)).join('')||emptyRow()}
    </div>`;
 }

  // ===== 담임 전용: 내 통과율 (passTeacherRow 강제 펼침) =====
  else if(p.view==='myteacher'){
    // 자기 담임 걸 강제로 열어둠
    const myName = session.teacherName;
    state.passOpenTeachers = state.passOpenTeachers || {};
    state.passOpenTeachers[myName] = true;
    const {result, meta} = aggregateScores(branchId, semId, {groupBy:'teacher', teacherKey:tKey});
    // 내 키에 해당하는 result 찾기
    const myK = Object.keys(result).find(k=>teacherKey(meta[k].label)===tKey) || Object.keys(result)[0];
    if(myK){
      const sortAgg = sumAggs(result[myK]);
      body = `<div style="background:var(--surface-2);border:0.5px solid #ECE7F5;border-radius:16px;padding:6px 18px">
        ${passTeacherRow(meta[myK].label, sortAgg, result[myK], branchId)}
      </div>`;
    } else {
      body = emptyState('아직 성적 데이터가 없습니다','담당 반의 Q앱 성적이 업로드되면 통과율이 표시됩니다.');
    }
  }

  el('content').innerHTML = `
    <div class="page-head"><h2>STaRT 시험 통과율</h2>
      <div class="sub">${esc(db.semesters.find(s=>s.id===semId).name)} · Q앱 성적 기준</div></div>
    ${uploadZone}
   <div style="display:flex;gap:6px;margin-bottom:18px">
      ${isTeacherView ? mainTab('myteacher','내 통과율') : mainTab('branch','분원 전체')}
      ${isTeacherView ? '' : mainTab('teacher','담임별')}
      ${isTeacherView ? '' : mainTab('class','반별')}
      ${mainTab('student', isTeacherView?'내 학생':'학생별')}
    </div>
  ${body}`;

  // 검색창 포커스 복원
  if(p.view==='student'){
    const inp = el('passStuSearch');
    if(inp && document.activeElement!==inp && (state.passStudentSearch||'')!==''){
      inp.focus();
      const pos = window._pssPos ?? inp.value.length;
      try{ inp.setSelectionRange(pos,pos); }catch(e){}
    }
  }
}

function emptyRow(){ return '<div style="padding:20px;text-align:center;color:#A99FC4">데이터 없음</div>'; }
/* ========================================================================
   STaRT 시험 통과율 — 업로드 파서
   ======================================================================== */
function importQappScores(file){
  readTable(file, async rows=>{
    if(rows.length<2){ toast('데이터가 없습니다','err'); return; }
    const HDR = {
      code:['학생코드','회원코드','코드'],
      name:['학생이름','이름','학생명'],
      cls:['수강반','반'],
      teacher:['담임선생님','담임','선생님'],
      hoi:['회차'],
      gubun:['시험구분'],
      lesson:['단원명','단원','레슨'],
      book:['교재명','교재'],
      date:['시험일자','시험일','일자'],
      baejeom:['배점'],
      jumsu:['점수'],
      eungsi:['응시'],
      tonggwa:['통과'],
      yeyak:['예약일/시간','예약','예약일'],
    };
    let idx=null;
    for(let i=0;i<Math.min(3,rows.length-1);i++){
      const cand = mapHeader(rows[i].map(h=>String(h).trim()), HDR);
      if(cand.code>=0 && cand.gubun>=0 && cand.tonggwa>=0){ idx=cand; rows=rows.slice(i); break; }
    }
    if(!idx){ toast('학생코드·시험구분·통과 열을 찾지 못했습니다','err'); return; }

    const branchId = session.branchId, semId = state.semId;
    const existing = new Set((db.qappScores||[])
      .filter(s=>s.branchId===branchId && s.semesterId===semId)
      .map(s=>s.fingerprint));

    let added=0, dup=0, noCode=0;
    const g = (r,k)=> idx[k]>=0 ? String(r[idx[k]]??'').trim() : '';

    rows.slice(1).forEach(r=>{
      const code = g(r,'code');
      if(!code){ noCode++; return; }
      const gubun = g(r,'gubun');
      if(!QAPP_GUBUNS.includes(gubun)) return;

      const rec = {
        studentCode: code,
        studentName: g(r,'name'),
        classLabel:  g(r,'cls'),
        gubun,
        hoi:      g(r,'hoi'),
        lesson:   g(r,'lesson'),
        textbook: g(r,'book'),
        teacher:  g(r,'teacher'),
        jumsu:    parseFloat(g(r,'jumsu'))||0,
        baejeom:  parseFloat(g(r,'baejeom'))||0,
        eungsi:   g(r,'eungsi'),
        tonggwa:  g(r,'tonggwa'),
        yeyak:    g(r,'yeyak'),
        examDate: g(r,'date'),
      };
      const fp = [code,gubun,rec.hoi,rec.examDate,rec.jumsu,rec.eungsi,rec.tonggwa].join('~');
      if(existing.has(fp)){ dup++; return; }
      existing.add(fp);
      rec.id = uid('qs');
      rec.branchId = branchId;
      rec.semesterId = semId;
      rec.fingerprint = fp;
      (db.qappScores || (db.qappScores=[])).push(rec);
      added++;
    });

    showSaving('성적 저장 중… (잠시만요)');
    const ok = await saveDB();
    hideSaving();
    if(ok) toast(`✅ 성적 ${added}건 추가${dup?`, 중복 ${dup}`:''}${noCode?`, 코드없음(퇴원) ${noCode}`:''}`,'ok');
    else toast('❌ 저장 실패 — 다시 업로드해 주세요','err');
    render();
  });
}
/* ========================================================================
   미통과 관리 — 서수원·장안분원 전용 (RETEST_BRANCH_NAMES에 등록된 분원만)
   ------------------------------------------------------------------------
   조교가 큐앱에서 받은 엑셀을 하루 한 번 올린다. 9월 1일부터 누적된
   전 반 파일 한 개이고, 그 파일에는 '미통과'만 들어 있다.
   통과 여부를 적어주는 칸이 따로 없기 때문에
     "어제 파일엔 있었는데 오늘 파일에 없으면 그건 통과한 것"
   으로 본다. 그래서 올릴 때마다 그 분원·학기 목록을 통째로 갈아끼운다.

   담임이 눌러 둔 조치(retestActions)는 학생 회원코드 + 시험열쇠로 따로
   저장하므로, 성적을 다시 올려 목록이 갈려도 지워지지 않는다.

   '손 안 댐'의 기준은 운영자가 고른 쪽이다 —
   그 시험에 예약·독려·학부모 연락·보강·자료 제공 중 아무것도 안 누른 상태.
   (하루에 한 번만 누르면 넘어가는 기준으로 하면 대충 누르고 넘어가게 된다)
   ======================================================================== */
const RETEST_BRANCH_NAMES = ['서수원', '장안'];   // 다른 분원은 메뉴 자체가 안 보인다
function retestOn(branchId){
  const b = getBranch(branchId);
  const nm = String(b && b.name || '').replace(/분원$/,'').replace(/JLS/gi,'').trim();
  return RETEST_BRANCH_NAMES.includes(nm);
}
function canRetest(){
  if(!session) return false;
  /* 본사는 안 본다 — 서수원 안에서만 쓰는 기능이라 본사 화면에는 아예 안 띄운다 */
  if(session.role==='admin') return false;
  return retestOn(session.branchId);
}
function retestBranchId(){ return session ? session.branchId : null; }
/* 전체 숫자를 보는 사람 = 조교·주임·분원·본사. 담임은 자기 반만 */
function retestSeesAll(){ return !!session && session.role!=='teacher'; }

const RETEST_ACTS = [
  {k:'yeyak',   l:'예약',        ask:true},                       // 다시 잡은 날짜·시간을 적는다
  /* 예약일이 지난 학생에게만 뜬다 — 그날 왔는지 안 왔는지는 담임이 확인해야 안다 */
  {k:'attend',  l:'왔는지 확인', pick:['왔음','안 왔음'], lateOnly:true},
  {k:'dokryeo', l:'독려',        multi:true},                     // 여러 번 눌러 횟수를 센다
  /* 전화인지 문자인지 남겨야 나중에 무슨 연락을 했는지 안다 */
  {k:'parent',  l:'학부모 연락', pick:['전화','문자','카톡']},
  {k:'bogang',  l:'보강'},
  {k:'print',   l:'자료 제공',   multi:true}                      // 프린트물도 횟수를 센다
];
const RETEST_ACT_L = {}; RETEST_ACTS.forEach(a=>{ RETEST_ACT_L[a.k]=a.l; });
const RT_ORD = {no:0, late:1, ok:2};
const RT_SEP = '~#~';

function rtDayStr(d){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function rtToday(){ return rtDayStr(new Date()); }
function rtItemKey(r){ return [r.gubun, r.hoi, r.textbook, r.lesson].map(v=>String(v==null?'':v).trim()).join('|'); }
function rtPair(code, itemKey){ return code + RT_SEP + itemKey; }

/* 예약 칸은 적는 모양이 제각각이다 — '2026-09-06 10:00' '9/6 10시' '9.6 10:00' 다 읽는다.
   날짜를 먼저 떼어내고 남은 글자에서 시각을 찾는다.
   안 그러면 날짜에 들어 있는 숫자를 시각으로 잘못 읽는다. */
function rtParseWhen(v){
  const t = String(v==null?'':v).trim();
  if(!t) return null;
  let y, mo, da, rest;
  let m = t.match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/);
  if(m){ y=+m[1]; mo=+m[2]; da=+m[3]; rest=t.slice(m.index+m[0].length); }
  else{
    m = t.match(/(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if(!m) return null;
    y = new Date().getFullYear(); mo=+m[1]; da=+m[2]; rest=t.slice(m.index+m[0].length);
  }
  const hm = rest.match(/(\d{1,2})\s*[:시]\s*(\d{1,2})?/);
  const dt = new Date(y, mo-1, da, hm?+hm[1]:0, (hm&&hm[2])?+hm[2]:0);
  return isNaN(dt.getTime()) ? null : dt;
}
/* 큐앱 엑셀의 '예약일/시간' 칸은 예약이 없으면 비어 있는 게 아니라
   버튼 글자('예약하기')가 그대로 찍혀 나온다. 그걸 예약으로 읽는 바람에
   68건이 전부 '예약 있음'으로 잡혔다. 날짜로 읽히는 것만 예약으로 본다. */
function rtCleanBook(v){
  const t = String(v==null?'':v).trim();
  if(!t) return '';
  return rtParseWhen(t) ? t : '';
}
function rtWhenLabel(v){
  const d = rtParseWhen(v);
  if(!d) return String(v==null?'':v);
  const hh = String(d.getHours()).padStart(2,'0'), mi = String(d.getMinutes()).padStart(2,'0');
  return (d.getMonth()+1)+'/'+d.getDate() + ((hh==='00'&&mi==='00') ? '' : ' '+hh+':'+mi);
}

/* 담임 이름 맞추기 — 큐앱 파일은 '홍정복/Rachel', 계정은 'Rachel홍정복' 또는 'Rachel'처럼
   표기가 제각각이다. 한글이 있으면 한글로, 한쪽이 영어뿐이면 글자가 서로 품는지로 본다.
   이걸 한글 비교만으로 했더니 영어 이름만 넣어 둔 계정에서 아무것도 안 떴다. */
function rtTeacherMatch(a, b){
  const ka = teacherKey(a), kb = teacherKey(b);
  if(!ka || !kb) return false;
  if(ka === kb) return true;
  const na = String(a||'').replace(/[\s/]/g,'').toLowerCase();
  const nb = String(b||'').replace(/[\s/]/g,'').toLowerCase();
  return !!na && !!nb && (na.includes(nb) || nb.includes(na));
}
/* 학생 한 명 = 카드 한 장. 밀린 시험이 여러 개면 그 학생 밑으로 붙는다. */
function retestStudents(branchId, semId){
  /* 퇴원생은 화면에서도 뺀다. 올릴 때 한 번 거르지만, 올린 뒤에 홈페이지에서 퇴원 처리하면
     다음 업로드까지 그대로 남아 있어서 선생님이 이미 나간 학생을 붙들고 있게 된다.
     기준은 언제나 홈페이지 명단이다 — 큐앱 파일에 계속 남아 있어도 상관없다. */
  const wd = withdrawnCodes(branchId, semId);
  const items = (db.retestItems||[]).filter(i=>i.branchId===branchId && i.semesterId===semId && !wd.has(i.studentCode));
  const acts  = (db.retestActions||[]).filter(a=>a.branchId===branchId && a.semesterId===semId);
  const byItem = {};
  acts.forEach(a=>{
    const k = rtPair(a.studentCode, a.itemKey);
    const o = byItem[k] || (byItem[k] = {cnt:{}, last:'', memo:{}});
    o.cnt[a.kind] = (o.cnt[a.kind]||0) + 1;
    if(!o.last || a.actedOn > o.last) o.last = a.actedOn;
    if(a.memo) o.memo[a.kind] = a.memo;
  });
  const byStu = {};
  items.forEach(i=>{
    const st = byStu[i.studentCode] || (byStu[i.studentCode] = {
      code:i.studentCode, name:i.studentName||i.studentCode,
      classLabel:i.classLabel||'', teacher:i.teacher||'', exams:[]
    });
    const a = byItem[rtPair(i.studentCode, i.itemKey)] || {cnt:{}, last:'', memo:{}};
    st.exams.push(Object.assign({}, i, {
      acts:a.cnt, lastActed:a.last, memo:a.memo,
      touched: Object.keys(a.cnt).length > 0
    }));
  });
  const today = new Date(); today.setHours(0,0,0,0);
  const list = Object.keys(byStu).map(code=>{
    const st = byStu[code];
    /* 예약은 파일에 적힌 것과 담임이 다시 잡아 준 것 둘 다 본다. 가장 이른 것을 대표로 */
    let when=null, raw='';
    st.exams.forEach(e=>{
      const cand = rtCleanBook((e.memo && e.memo.yeyak) ? e.memo.yeyak : e.yeyak);
      if(!cand) return;
      const d = rtParseWhen(cand);
      if(d && (!when || d<when)){ when=d; raw=cand; }
    });
    st.bookRaw = raw; st.bookAt = when;
    st.state = !raw ? 'no' : (when && when < today ? 'late' : 'ok');
    st.untouched = st.exams.filter(e=>!e.touched).length;
    st.exams.sort((a,b)=> String(a.examDate||'').localeCompare(String(b.examDate||'')));
    return st;
  });
  list.sort((a,b)=> (RT_ORD[a.state]-RT_ORD[b.state]) || String(a.name).localeCompare(String(b.name),'ko'));
  return list;
}

/* 담임별 묶음 — 표기만 다른 같은 사람(Rachel홍정복 / 홍정복)은 한 사람으로 본다 */
function retestByTeacher(list){
  const map = {};
  list.forEach(st=>{
    const key = teacherKey(st.teacher) || '(담임 없음)';
    const g = map[key] || (map[key] = {key, label:st.teacher||'(담임 없음)', students:[], exams:0, untouched:0, noBook:0});
    g.students.push(st);
    g.exams += st.exams.length;
    g.untouched += st.untouched;
    if(st.state==='no') g.noBook++;
    if(String(st.teacher||'').length > String(g.label).length) g.label = st.teacher;
  });
  return Object.keys(map).map(k=>map[k]).sort((a,b)=> b.exams-a.exams);
}

/* 그 날짜까지 아무 버튼도 안 눌린 시험을 담임별로 센다.
   지난 날짜를 볼 때는 그 뒤에 누른 조치를 빼고 본다 — '그날 퇴근할 때 상태'가 궁금한 거라서. */
function retestMissed(branchId, semId, dayStr){
  const wd = withdrawnCodes(branchId, semId);
  const items = (db.retestItems||[]).filter(i=>i.branchId===branchId && i.semesterId===semId && !wd.has(i.studentCode));
  const acts  = (db.retestActions||[]).filter(a=>a.branchId===branchId && a.semesterId===semId && a.actedOn<=dayStr);
  const done = {};
  acts.forEach(a=>{
    const k = rtPair(a.studentCode, a.itemKey);
    (done[k] || (done[k]={}))[a.kind] = 1;
  });
  const map = {};
  items.forEach(i=>{
    /* 그날 아직 보지도 않은 시험은 그날의 몫이 아니다 */
    const ed = rtParseWhen(i.examDate);
    if(ed && rtDayStr(ed) > dayStr) return;
    const key = teacherKey(i.teacher) || '(담임 없음)';
    const g = map[key] || (map[key] = {key, label:i.teacher||'(담임 없음)', miss:0, students:{}, kinds:{}});
    if(String(i.teacher||'').length > String(g.label).length) g.label = i.teacher;
    const d = done[rtPair(i.studentCode, i.itemKey)];
    if(d){ RETEST_ACTS.forEach(a=>{ if(d[a.k]) g.kinds[a.k]=1; }); return; }
    g.miss++; g.students[i.studentCode] = 1;
  });
  return Object.keys(map).map(k=>{
    const g = map[k];
    g.people = Object.keys(g.students).length;
    g.missKinds = RETEST_ACTS.filter(a=>!g.kinds[a.k]).map(a=>a.l);
    return g;
  }).filter(g=>g.miss>0).sort((a,b)=> b.miss-a.miss);
}

/* ------------------------------------------------------------------------
   큐앱 엑셀 올리기 — 올린 파일이 그날의 정답이 된다
   ------------------------------------------------------------------------ */
/* 표가 아직 없으면 saveDB가 조용히 건너뛴다 — 올렸는데 아무 데도 안 남는 일이 실제로 있었다.
   그래서 여기서 먼저 막고, 저장 뒤에도 서버에 실제로 들어갔는지 한 번 더 세어 본다. */
function retestTablesMissing(){
  return MISSING_TABLES.has('retestItems') || MISSING_TABLES.has('retestActions');
}
function retestSqlBanner(){
  if(!retestTablesMissing()) return '';
  return '<div style="border:1px solid #f3c9c9;background:#fdecec;border-radius:14px;padding:14px 16px;margin-bottom:16px">'
    + '<div style="font-size:14px;font-weight:800;color:#b8474b">아직 준비가 안 끝났습니다 — 올려도 저장되지 않습니다</div>'
    + '<div style="font-size:12.5px;color:#8f5a5c;margin-top:4px;line-height:1.7">'
    +   'Supabase → SQL Editor 에서 <b>sql/retest.sql</b> 을 한 번 실행한 뒤, 이 화면을 <b>새로고침</b>해 주세요.'
    +   '<br>표(retest_items · retest_actions)가 없어서 올린 성적도, 담임이 누른 조치도 남지 않습니다.</div></div>';
}
/* 미통과 목록도 saveDB를 거치지 않고 이 표에만 바로 쓴다.
   주임·조교처럼 명단은 못 건드려야 하는 계정도 성적은 올려야 하는데,
   saveDB는 계정 전체를 읽기 전용으로 막아 버려 '저장 실패'만 떴다.
   여기서 열어 주는 건 retest_items · upload_batches 두 개뿐이다. */
async function retestReplaceItems(branchId, semId, fresh, logRow){
  if(MISSING_TABLES.has('retestItems')) return false;
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  const T  = TABLES.find(t=>t.key==='retestItems');
  const TB = TABLES.find(t=>t.key==='uploadBatches');
  try{
    /* 올린 파일이 그날의 정답이므로 그 분원·학기 것은 통째로 지우고 다시 넣는다 */
    const { error: delErr } = await sb.from('retest_items').delete()
      .eq('branch_id', branchId).eq('semester_id', semId);
    if(delErr) throw delErr;
    for(let i=0;i<fresh.length;i+=200){
      const { error } = await sb.from('retest_items').insert(fresh.slice(i,i+200).map(T.toRow));
      if(error) throw error;
    }
    if(logRow){
      const { error } = await sb.from('upload_batches').insert(TB.toRow(logRow));
      if(error) console.error('업로드 기록 저장 실패', error);   // 기록이 안 남아도 성적은 들어갔다
      else (db.uploadBatches||(db.uploadBatches=[])).push(logRow);
    }
    /* 메모리와 스냅샷을 같이 맞춰 둔다 — 안 그러면 나중에 saveDB가 되돌려 놓는다 */
    const others = (db.retestItems||[]).filter(i=>!(i.branchId===branchId && i.semesterId===semId));
    db.retestItems = others.concat(fresh);
    if(dbSnapshot){
      dbSnapshot.retestItems = JSON.parse(JSON.stringify(db.retestItems));
      if(logRow) dbSnapshot.uploadBatches = JSON.parse(JSON.stringify(db.uploadBatches||[]));
    }
    return true;
  }catch(e){ console.error('미통과 저장 실패', e); return false; }
}
function importRetestFile(file){
  const branchId = retestBranchId(), semId = state.semId;
  if(!branchId){ toast('미통과 관리를 쓰는 분원이 아닙니다','err'); return; }
  if(retestTablesMissing()){
    openConfirm('아직 표가 없습니다',
      'Supabase → SQL Editor 에서 sql/retest.sql 을 한 번 실행한 뒤 이 화면을 새로고침해 주세요.\n\n'+
      '지금 올리면 화면에는 잠깐 보여도 저장이 되지 않습니다.',
      ()=>closeModal(), {yesLabel:'알겠습니다', danger:false});
    return;
  }
  readTable(file, async rows=>{
    if(rows.length<2){ toast('데이터가 없습니다','err'); return; }
    const HDR = {
      code:['학생코드','회원코드','코드'],
      name:['학생이름','이름','학생명'],
      cls:['수강반','반'],
      teacher:['담임선생님','담임','선생님'],
      hoi:['회차'],
      gubun:['시험구분'],
      lesson:['단원명','단원','레슨'],
      book:['교재명','교재'],
      date:['시험일자','시험일','일자'],
      baejeom:['배점'],
      jumsu:['점수'],
      eungsi:['응시'],
      tonggwa:['통과'],
      yeyak:['예약일/시간','예약','예약일']
    };
    let idx=null;
    for(let i=0;i<Math.min(3,rows.length-1);i++){
      const cand = mapHeader(rows[i].map(h=>String(h).trim()), HDR);
      /* 통과 열은 없을 수도 있다 — 이 파일은 미통과만 담겨 오기 때문 */
      if(cand.code>=0 && cand.gubun>=0){ idx=cand; rows=rows.slice(i); break; }
    }
    if(!idx){ toast('학생코드·시험구분 열을 찾지 못했습니다','err'); return; }

    const g = (r,k)=> idx[k]>=0 ? String(r[idx[k]]==null?'':r[idx[k]]).trim() : '';
    const wd = withdrawnCodes(branchId, semId);
    const known = new Set((db.students||[]).map(s=>s.code));
    const fresh = [], seen = new Set();
    const unknown = [], withdrawn = [];

    rows.slice(1).forEach(r=>{
      const code = g(r,'code');
      if(!code) return;
      const gubun = g(r,'gubun');
      if(!QAPP_GUBUNS.includes(gubun)) return;
      /* 통과 열이 있는 파일이면 통과한 줄은 애초에 담지 않는다 */
      if(idx.tonggwa>=0 && g(r,'tonggwa')==='통과') return;
      if(wd.has(code)){ withdrawn.push(g(r,'name')||code); return; }
      const rec = {
        studentCode: code,
        studentName: g(r,'name'),
        classLabel:  g(r,'cls'),
        teacher:     g(r,'teacher'),
        gubun,
        hoi:      g(r,'hoi'),
        lesson:   g(r,'lesson'),
        textbook: g(r,'book'),
        examDate: g(r,'date'),
        jumsu:    parseFloat(g(r,'jumsu'))||0,
        baejeom:  parseFloat(g(r,'baejeom'))||0,
        eungsi:   g(r,'eungsi'),
        yeyak:    rtCleanBook(g(r,'yeyak'))   // '예약하기' 같은 버튼 글자는 예약이 아니다
      };
      rec.itemKey = rtItemKey(rec);
      const pair = rtPair(code, rec.itemKey);
      if(seen.has(pair)) return;            // 같은 시험이 두 줄로 오면 한 줄로
      seen.add(pair);
      if(!known.has(code)) unknown.push((rec.studentName||code));
      rec.id = uid('rti');
      rec.branchId = branchId;
      rec.semesterId = semId;
      fresh.push(rec);
    });

    if(!fresh.length){ toast('읽을 수 있는 줄이 없습니다 — 파일을 확인해 주세요','err'); return; }

    const old = (db.retestItems||[]).filter(i=>i.branchId===branchId && i.semesterId===semId);
    const oldKey = new Set(old.map(i=>rtPair(i.studentCode, i.itemKey)));
    const oldYeyak = {}; old.forEach(i=>{ oldYeyak[rtPair(i.studentCode,i.itemKey)] = i.yeyak||''; });
    const newKey = new Set(fresh.map(i=>rtPair(i.studentCode, i.itemKey)));

    let added=0, booked=0, hasBook=0;
    fresh.forEach(i=>{
      const k = rtPair(i.studentCode, i.itemKey);
      if(i.yeyak) hasBook++;
      if(!oldKey.has(k)) added++;
      else if(!oldYeyak[k] && i.yeyak) booked++;
    });
    const passed = old.filter(i=>!newKey.has(rtPair(i.studentCode,i.itemKey))).length;
    const kept   = fresh.length - added;

    const apply = async ()=>{
      closeModal();
      const logRow = {
        id: uid('ub'), branchId, semesterId:semId, kind:'retest',
        fileName: file.name, uploadedAt: nowStamp(),
        added, dup: kept, skip: passed,
        payload: JSON.stringify({added, kept, passed, booked, total:fresh.length, by:(session&&session.username)||''})
      };
      showSaving('성적 저장 중… (잠시만요)');
      const ok = await retestReplaceItems(branchId, semId, fresh, logRow);
      /* 정말 서버에 들어갔는지 세어 본다 — '저장됐다'는 말만 믿었다가
         선생님 화면에 아무것도 안 뜬 적이 있다 */
      let saved = null;
      try{
        const r = await sb.from('retest_items').select('id',{count:'exact',head:true})
                          .eq('branch_id',branchId).eq('semester_id',semId);
        saved = r.error ? -1 : (r.count==null ? null : r.count);
      }catch(e){ saved = -1; }
      hideSaving();
      if(!ok){ toast('저장 실패 — 다시 올려 주세요','err'); return; }
      showRetestReport({file:file.name, total:fresh.length, added, kept, passed, booked,
                        hasBook, unknown, withdrawn, saved});
      render();
    };

    /* 안전장치 — 일부만 뽑아 올리면 나머지가 전부 '통과'로 사라져 버린다.
       평소보다 확 짧으면 올리기 전에 한 번 물어본다. */
    if(old.length>=20 && fresh.length < old.length*0.5){
      openConfirm('파일이 평소보다 많이 짧습니다',
        '지난번엔 '+old.length+'건이었는데 이번 파일은 '+fresh.length+'건입니다.\n'+
        '이대로 올리면 파일에 없는 '+passed+'건이 통과한 것으로 처리되어 사라집니다.\n\n'+
        '전 반이 9월 1일부터 누적된 파일이 맞나요?',
        apply, {yesLabel:'맞습니다, 올릴게요', danger:false});
      return;
    }
    apply();
  });
}

function showRetestReport(r){
  const line = (l,v,c)=>'<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line-2)">'
    + '<span style="font-size:12.5px;color:var(--ink-2)">'+esc(l)+'</span>'
    + '<b style="font-size:14px;color:'+(c||'var(--ink)')+'">'+v+'</b></div>';
  const names = (arr)=> arr.slice(0,12).map(esc).join(', ') + (arr.length>12 ? ' 외 '+(arr.length-12)+'명' : '');
  openModal(
    '<div class="modal-head"><div><h3>성적 올리기 결과</h3>'
    + '<div style="font-size:11.5px;color:var(--ink-3);margin-top:2px">'+esc(r.file)+' · '+r.total+'건</div></div>'
    + '<button class="modal-x" onclick="closeModal()">×</button></div>'
    + '<div class="modal-body">'
    +   line('새로 생긴 재시험', r.added, 'var(--neg)')
    +   line('통과해서 없앤 것 (어제는 있었는데 없어짐)', r.passed, 'var(--pos)')
    +   line('예약이 잡혀 있는 것', r.hasBook + (r.booked?' <span style="font-size:11px;font-weight:400;color:var(--ink-3)">(새로 채워진 것 '+r.booked+')</span>':''), 'var(--warn)')
    +   line('그대로 둔 것', r.kept, 'var(--ink-3)')
    + ((r.saved===-1 || r.saved===0)
        ? '<div style="margin-top:12px;background:#fdecec;border:1px solid #f3c9c9;border-radius:11px;padding:10px 12px;font-size:12px;color:#b8474b">'
          + '<b>서버에 저장되지 않았습니다.</b><br>Supabase에서 <b>sql/retest.sql</b> 을 실행했는지 확인하고, 화면을 새로고침한 뒤 다시 올려 주세요.</div>'
        : (r.saved!=null ? '<div style="margin-top:12px;font-size:11.5px;color:var(--ink-3);text-align:right">서버에 저장된 미통과 '+r.saved+'건</div>' : ''))
    + (r.unknown.length
        ? '<div style="margin-top:12px;background:var(--warn-soft);border:1px solid #f2e2c8;border-radius:11px;padding:10px 12px;font-size:12px;color:#8a6a2f">'
          + '<b>전체명단에서 이름을 못 찾은 학생 '+r.unknown.length+'명</b><br>'+names(r.unknown)
          + '<div style="margin-top:4px;opacity:.85">목록에는 그대로 뜹니다. 학생관리에서 확인해 주세요.</div></div>' : '')
    + (r.withdrawn.length
        ? '<div style="margin-top:8px;background:var(--surface-2);border:1px solid var(--line);border-radius:11px;padding:10px 12px;font-size:12px;color:var(--ink-2)">'
          + '<b>퇴원생이라 뺀 학생 '+r.withdrawn.length+'명</b><br>'+names(r.withdrawn)+'</div>' : '')
    + '</div>'
    + '<div class="modal-foot"><button class="btn primary" onclick="closeModal()">확인</button></div>');
}

/* ------------------------------------------------------------------------
   담임이 누르는 조치
   ------------------------------------------------------------------------ */
/* 조치는 saveDB를 거치지 않고 이 표에만 바로 쓴다.
   담임 계정은 '읽기 전용'이라 saveDB가 통째로 막혀 있는데(명단을 못 건드리게 하려는 것),
   미통과 조치는 담임이 누르는 게 이 기능의 전부라서 눌러도 아무것도 안 남았다.
   여기서만 열어 주면 담임은 여전히 명단·상담은 못 고치고 조치만 남길 수 있다. */
async function retestSaveAction(row, remove){
  if(MISSING_TABLES.has('retestActions')){ return false; }
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  const T = TABLES.find(t=>t.key==='retestActions');
  try{
    const { error } = remove
      ? await sb.from('retest_actions').delete().eq('id', row.id)
      : await sb.from('retest_actions').insert(T.toRow(row));
    if(error) throw error;
    /* 스냅샷도 같이 맞춰 둔다 — 안 그러면 나중에 saveDB가 같은 걸 또 쓰거나 지운다 */
    if(dbSnapshot){
      const arr = dbSnapshot.retestActions || (dbSnapshot.retestActions = []);
      if(remove) dbSnapshot.retestActions = arr.filter(a=>a.id!==row.id);
      else arr.push(JSON.parse(JSON.stringify(row)));
    }
    return true;
  }catch(e){ console.error('조치 저장 실패', e); return false; }
}

/* ------------------------------------------------------------------------
   시상관리 — 담임이 반배정표에서 이름 눌러 MIP·BEST BOOK·BEST SPEECH 등록/해제
   담임 계정은 읽기 전용(saveDB 막힘)이라 이 표도 retest_actions처럼 saveDB를
   거치지 않고 바로 쓴다. 쓴 뒤엔 db·dbSnapshot을 같이 맞춰야 나중에 다른
   화면에서 saveDB가 돌 때 되돌리지 않는다. */
function awardTableMissing(){ return MISSING_TABLES.has('awardEntries'); }
/* 시상관리 테스트 기간 임시 조치 (엄윤경 요청, 2026-09-18) — 여름학기처럼 이미 끝난
   학기에도 담임들이 MIP·투표를 테스트해볼 수 있게 시상관리만 지난 학기 잠금을 잠깐 풀어둠.
   테스트 끝나면 false로 되돌릴 것. 다른 화면(명단·상담 등)의 지난 학기 잠금은 안 건드림. */
const AWARD_PAST_UNLOCKED = true;
async function awardSaveEntry(row){
  if(!AWARD_PAST_UNLOCKED && isPastSemester(row.semesterId)){ lockedPastToast(); return false; }
  if(awardTableMissing()) return false;
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  const T = TABLES.find(t=>t.key==='awardEntries');
  try{
    const { error } = await sb.from('award_entries').upsert(T.toRow(row), { onConflict:'branch_id,semester_id,student_code,category' });
    if(error) throw error;
    const arr = db.awardEntries || (db.awardEntries=[]);
    const i = arr.findIndex(e=>e.branchId===row.branchId && e.semesterId===row.semesterId && e.studentCode===row.studentCode && e.category===row.category);
    if(i>=0) arr[i]=row; else arr.push(row);
    if(dbSnapshot){
      const s = dbSnapshot.awardEntries || (dbSnapshot.awardEntries=[]);
      const si = s.findIndex(e=>e.branchId===row.branchId && e.semesterId===row.semesterId && e.studentCode===row.studentCode && e.category===row.category);
      const copy = JSON.parse(JSON.stringify(row));
      if(si>=0) s[si]=copy; else s.push(copy);
    }
    return true;
  }catch(e){ console.error('시상 등록 저장 실패', e); return false; }
}
async function awardRemoveEntry(branchId, semId, studentCode, category){
  if(!AWARD_PAST_UNLOCKED && isPastSemester(semId)){ lockedPastToast(); return false; }
  if(awardTableMissing()) return false;
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  try{
    const { error } = await sb.from('award_entries').delete()
      .eq('branch_id', branchId).eq('semester_id', semId).eq('student_code', studentCode).eq('category', category);
    if(error) throw error;
    db.awardEntries = (db.awardEntries||[]).filter(e=>!(e.branchId===branchId && e.semesterId===semId && e.studentCode===studentCode && e.category===category));
    if(dbSnapshot){
      dbSnapshot.awardEntries = (dbSnapshot.awardEntries||[]).filter(e=>!(e.branchId===branchId && e.semesterId===semId && e.studentCode===studentCode && e.category===category));
    }
    return true;
  }catch(e){ console.error('시상 등록 해제 실패', e); return false; }
}

/* ------------------------------------------------------------------------
   시상관리 — 다음학기 반/담임/강의실
   상은 가을학기 기준으로 정해도 실제로 전달은 겨울학기(다음 학기) 시작하고 하니까,
   명단에 이번학기 소속과 다음학기 소속을 같이 보여줘야 누가 어디로 갖다줄지 안다.
   다음학기 명단 자체가 아직 안 올라왔으면(반배정표 업로드 전) "아직 없음" — 명단은
   올라왔는데 이 학생만 없으면 그 사이에 퇴원한 것이므로 "퇴원"으로 구분해서 보여준다. */
function nextSemInfoFor(branchId, code, curSemId){
  const nid = nextSemId(curSemId);
  if(!nid) return {status:'none'};
  const uploaded = db.semesterRecords.some(r=>r.branchId===branchId && r.semesterId===nid && (r.kind||'regular')!=='exam');
  if(!uploaded) return {status:'none'};
  const stu = db.students.find(s=>s.code===code);
  const rec = stu ? db.semesterRecords.find(r=>r.branchId===branchId && r.semesterId===nid && r.studentId===stu.id && (r.kind||'regular')!=='exam') : null;
  if(!rec || rec.status==='withdraw') return {status:'withdrawn'};
  return {status:'ok', className:rec.className, classLabel:rec.classLabel||rec.className, teacher:rec.teacher||'', room:banRoom(rec.className)};
}
/* 다음학기 반·담임·강의실 3칸을 표 형태로 쓸 때 — withdrawn(퇴원)은 빨간 뱃지로 따로 표시한다.
   명단 자체가 안 올라온 것(none)과 퇴원(withdrawn)을 헷갈리면 안 된다 — 다음학기 명단이
   이미 올라왔는데 이 학생만 없으면 그 사이에 퇴원한 것이다. */
function awardNextCells(next){
  if(next.status==='ok') return [esc(next.classLabel), esc(next.teacher), next.room?esc(next.room)+'실':'<span style="color:var(--ink-3)">-</span>'];
  if(next.status==='withdrawn'){
    const badge = `<span style="background:var(--neg-soft);color:var(--neg);font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px">퇴원</span>`;
    return [badge, '<span style="color:var(--ink-3)">-</span>', '<span style="color:var(--ink-3)">-</span>'];
  }
  const none = '<span style="color:var(--ink-3)">아직 없음</span>';
  return [none, '<span style="color:var(--ink-3)">-</span>', '<span style="color:var(--ink-3)">-</span>'];
}
/* ------------------------------------------------------------------------
   시상관리 — 엑셀 다운로드 (분원관리자)
   상마다 시트를 따로 만들고, 상장·명단에 필요한 영어이름을 넣는다. 영어이름은 IMS 전체명단의
   '영어이름' 열을 올릴 때 students에 저장된 값(sql/student_english_name.sql). 화면의 담임별·
   DT/AT 필터와 상관없이 그 분원·학기 전체를 내려받는다. */
function awardEnglishName(code){
  const s = (db.students||[]).find(x=>x.code===code);
  return (s && s.englishName) || '';
}
/* 학교·학년 — 학년은 그 학기 명단에 적힌 값을 우선한다(학생 표의 학년은 최신 학기 기준이라 예전 학기와 다를 수 있다) */
function awardSchoolGrade(branchId, semId, code){
  const s = (db.students||[]).find(x=>x.code===code);
  if(!s) return ['',''];
  const rec = db.semesterRecords.find(r=>r.studentId===s.id && r.branchId===branchId && r.semesterId===semId && (r.kind||'regular')!=='exam');
  return [s.school||'', (rec&&rec.grade)||s.grade||''];
}
function awardNextTexts(next){
  if(next.status==='ok') return [next.classLabel||'', next.teacher||'', next.room?next.room+'실':''];
  if(next.status==='withdrawn') return ['퇴원','',''];
  return ['아직 없음','',''];
}
function awardExportExcel(){
  if(typeof XLSX==='undefined'){ toast('엑셀 라이브러리를 불러오지 못했어요. 새로고침 후 다시 눌러 주세요','err'); return; }
  const branchId = session.branchId, semId = state.semId;
  const b = getBranch(branchId), branchName = b?b.name:'';
  const semName = (db.semesters.find(s=>s.id===semId)||{}).name || semId;
  const cache = AWARD_SCORE_CACHE[semId];
  if(!cache){ toast('아직 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요','err'); return; }
  const recOfClass = cn => db.semesterRecords.find(r=>r.branchId===branchId && r.semesterId===semId && r.className===cn) || {};
  const entries = (db.awardEntries||[]).filter(e=>e.branchId===branchId && e.semesterId===semId);
  const codes = new Set();
  const nextCols = code => awardNextTexts(nextSemInfoFor(branchId, code, semId));
  const sg = code => awardSchoolGrade(branchId, semId, code);

  const dtat = computeAwardTopScorers(cache, branchName)
    .map(s=>Object.assign({}, s, {classLabel:recOfClass(s.className).classLabel||s.className, teacher:recOfClass(s.className).teacher||''}))
    .sort((a,c)=>a.testType===c.testType ? a.classLabel.localeCompare(c.classLabel) : a.testType.localeCompare(c.testType));
  /* DT와 AT는 시험이 달라 시트를 따로 만든다(번호도 각각 1부터) */
  const scoreRows = type => [['번호','학생명','회원코드','학교','학년','영어이름','이번학기 반','이번학기 담임','다음학기 반','다음학기 담임','다음학기 강의실','점수']]
    .concat(dtat.filter(s=>s.testType===type).map((s,i)=>{ codes.add(s.studentCode); return [i+1, s.studentName, s.studentCode, ...sg(s.studentCode), awardEnglishName(s.studentCode), s.classLabel, s.teacher, ...nextCols(s.studentCode), s.score]; }));

  const mip = entries.filter(e=>e.category==='mip');
  const mipRows = [['번호','학생명','회원코드','학교','학년','영어이름','이번학기 반','이번학기 담임','다음학기 반','다음학기 담임','다음학기 강의실','사유']]
    .concat(mip.map((e,i)=>{ codes.add(e.studentCode); return [i+1, e.studentName, e.studentCode, ...sg(e.studentCode), awardEnglishName(e.studentCode), awardClassLabelFor(branchId, semId, e.className), e.teacher||'', ...nextCols(e.studentCode), e.reason||'']; }));

  const voteRows = (category, finalLabel) => {
    const tally = awardVoteTally(branchId, semId, category);
    const list = entries.filter(e=>e.category===category);
    return [['번호','학생명','회원코드','학교','학년','영어이름','이번학기 반','이번학기 담임','다음학기 반','다음학기 담임','다음학기 강의실','득표','상태']]
      .concat(list.map((e,i)=>{
        codes.add(e.studentCode);
        const n = tally.byCandidate[e.studentCode]||0;
        const st = tally.leaders.includes(e.studentCode) && n>0 ? (tally.allVoted ? finalLabel : '현재 1위') : '';
        return [i+1, e.studentName, e.studentCode, ...sg(e.studentCode), awardEnglishName(e.studentCode), awardClassLabelFor(branchId, semId, e.className), e.teacher||'', ...nextCols(e.studentCode), n, st];
      }));
  };

  const wb = XLSX.utils.book_new();
  const add = (name, rows, widths) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add('DT', scoreRows('DT'), [6,10,14,20,8,14,22,14,22,14,14,8]);
  add('AT', scoreRows('AT'), [6,10,14,20,8,14,22,14,22,14,14,8]);
  add('MIP', mipRows, [6,10,14,20,8,14,22,14,22,14,14,60]);
  add('BEST SPEECH', voteRows('best_speech','당선'), [6,10,14,20,8,14,22,14,22,14,14,6,12]);
  add('BEST BOOK', voteRows('best_book','본사 제출 예정'), [6,10,14,20,8,14,22,14,22,14,14,6,14]);
  const fname = `시상관리_${branchName}_${semName}.xlsx`.replace(/[\\/:*?"<>|]/g,'');
  XLSX.writeFile(wb, fname);

  const noEng = Array.from(codes).filter(c=>!awardEnglishName(c)).length;
  if(!STUDENT_ENG_COL) toast('엑셀을 내려받았어요 · 영어이름 칸이 아직 준비 안 돼서 비어 있어요 (sql/student_english_name.sql 실행 필요)','ok');
  else toast(`엑셀을 내려받았어요${noEng?` · 영어이름이 비어 있는 학생 ${noEng}명 (전체명단을 다시 올리면 채워져요)`:''}`,'ok');
}

/* MIP·BEST SPEECH·BEST BOOK은 등록 당시 원본 반이름(예: [LSB2]SU3/MWF/LSB2/C)을 그대로 저장해서,
   DT·AT 표처럼 예쁜 반 이름표(월수금 3부 · LSB2)로 보여주려면 반배정표에서 다시 찾아야 한다. */
function awardClassLabelFor(branchId, semId, cn){
  const rec = db.semesterRecords.find(r=>r.branchId===branchId && r.semesterId===semId && r.className===cn);
  return (rec && rec.classLabel) || cn;
}

/* ------------------------------------------------------------------------
   시상관리 — BEST SPEECH·BEST BOOK 투표
   베스트 스피치는 분원관리자(role='branch')만, 베스트북은 분원관리자+담임(role='teacher')
   전부가 투표한다. 1인 최대 표 수는 awardMaxVotes() 참고. 동점이면 전부 인정(최고 득표수와 같은 사람 전부가 1등). */
function awardDisplayName(u){ return (u&&(u.teacherName||u.username))||''; }
/* 투표권자에서 뺄 사람: 비활성(퇴사) 계정, 그리고 그 학기에 담임 반이 하나도 없는 담임 계정.
   안 빼면 '전원 투표하면 확정'이라는 조건이 영영 안 채워진다(퇴사한 선생님은 투표할 수가 없으니까). */
function awardEligibleVoters(branchId, semId, category){
  const roles = category==='best_book' ? ['branch','teacher'] : ['branch'];
  const semTeachers = new Set(activeRecordsOf(branchId, semId).map(r=>r.teacher).filter(Boolean));
  /* 반이 없는 담임이라도 이미 투표했으면 넣는다(완료 명단에 보이게) — 안 넣으면 그 표가 득표에는 잡히는데
     투표한 사람 목록엔 안 떠서 헷갈린다. 투표 안 한 반 없는 담임은 여전히 빠져서 '전원 투표' 확정을 안 막는다. */
  const votedNames = new Set((db.awardVotes||[]).filter(v=>v.branchId===branchId && v.semesterId===semId && v.category===category).map(v=>v.voterUsername));
  return (db.users||[]).filter(u=>u.branchId===branchId && roles.includes(u.role) && u.active!==false
      && (u.role!=='teacher' || semTeachers.has(u.teacherName) || votedNames.has(u.username)))
    .map(u=>({username:u.username, name:awardDisplayName(u)}));
}
/* 1인 최대 표 수 — BEST BOOK은 5표·BEST SPEECH는 3표(2026-12-17 운영자 변경, 그전엔 3표·2표).
   투표권자는 그대로: 스피치는 분원관리자만, 베스트북은 분원관리자+담임 전체(awardEligibleVoters). */
function awardMaxVotes(category){
  if(category==='best_book_hq') return Infinity;   // 본사 계정은 표 수 제한 없음
  return category==='best_book' ? 5 : 3;
}
/* 후보별 득표수 + 누가 투표했는지 + 그 사람이 몇 표 남았는지 */
function awardVoteTally(branchId, semId, category){
  const rows = (db.awardVotes||[]).filter(v=>v.branchId===branchId && v.semesterId===semId && v.category===category);
  const byCandidate = {};
  rows.forEach(v=>{ byCandidate[v.candidateCode] = (byCandidate[v.candidateCode]||0)+1; });
  const votedUsernames = new Set(rows.map(v=>v.voterUsername));
  const eligible = awardEligibleVoters(branchId, semId, category);
  const voted = eligible.filter(v=>votedUsernames.has(v.username));
  const notVoted = eligible.filter(v=>!votedUsernames.has(v.username));
  const maxVotes = Object.values(byCandidate).length ? Math.max(...Object.values(byCandidate)) : 0;
  const leaders = maxVotes>0 ? Object.keys(byCandidate).filter(code=>byCandidate[code]===maxVotes) : [];
  return { byCandidate, voted, notVoted, leaders, allVoted: eligible.length>0 && notVoted.length===0 };
}
function awardMyVoteCount(branchId, semId, category, username){
  return (db.awardVotes||[]).filter(v=>v.branchId===branchId && v.semesterId===semId && v.category===category && v.voterUsername===username).length;
}
async function awardCastVote(branchId, semId, category, candidateCode){
  if(!AWARD_PAST_UNLOCKED && isPastSemester(semId)){ lockedPastToast(); return false; }
  if(awardTableMissing()) return false;
  const username = session && session.username; if(!username) return false;
  const maxVotes = awardMaxVotes(category);
  if(awardMyVoteCount(branchId, semId, category, username)>=maxVotes){ toast(`이미 ${maxVotes}표를 다 쓰셨어요`,'err'); return false; }
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  const row = { id:uid('avt'), branchId, semesterId:semId, category, candidateCode, voterUsername:username };
  try{
    const { error } = await sb.from('award_votes').insert({branch_id:row.branchId, semester_id:row.semesterId, category:row.category, candidate_code:row.candidateCode, voter_username:row.voterUsername, id:row.id});
    if(error) throw error;
    (db.awardVotes||(db.awardVotes=[])).push(row);
    if(dbSnapshot) (dbSnapshot.awardVotes||(dbSnapshot.awardVotes=[])).push(JSON.parse(JSON.stringify(row)));
    return true;
  }catch(e){ console.error('투표 저장 실패', e); return false; }
}
async function awardRemoveVote(branchId, semId, category, candidateCode){
  if(!AWARD_PAST_UNLOCKED && isPastSemester(semId)){ lockedPastToast(); return false; }
  if(awardTableMissing()) return false;
  const username = session && session.username; if(!username) return false;
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return false; } }
  try{
    const { error } = await sb.from('award_votes').delete()
      .eq('branch_id', branchId).eq('semester_id', semId).eq('category', category)
      .eq('candidate_code', candidateCode).eq('voter_username', username);
    if(error) throw error;
    db.awardVotes = (db.awardVotes||[]).filter(v=>!(v.branchId===branchId && v.semesterId===semId && v.category===category && v.candidateCode===candidateCode && v.voterUsername===username));
    if(dbSnapshot) dbSnapshot.awardVotes = (dbSnapshot.awardVotes||[]).filter(v=>!(v.branchId===branchId && v.semesterId===semId && v.category===category && v.candidateCode===candidateCode && v.voterUsername===username));
    return true;
  }catch(e){ console.error('투표 취소 실패', e); return false; }
}

/* ------------------------------------------------------------------------
   시상관리 — DT·AT 최고득점자 (반별, 95점 이상, 재시험 응시자 제외)
   exam_scores에 grader.html이 채점하면서 계산해 둔 최종 점수(score)가
   그대로 저장돼 있어서 여기서 다시 채점할 필요는 없다. 재시험 여부만
   round·prev_scores로 판단한다(2회 이상 봤으면 "재시험 본 사람"이라 후보에서 뺀다).
   exam_scores.branch 는 분원 아이디가 아니라 분원 이름 문자열로 저장돼 있다
   (grader.html이 올릴 때부터 그렇게 저장했다 — 여기서도 이름으로 맞춘다). */
let AWARD_SCORE_CACHE = {};   // semId → exam_scores 행 배열(DT·AT만)
async function awardLoadExamScores(semId){
  const semName = (db.semesters.find(s=>s.id===semId)||{}).name || '';
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); AWARD_SCORE_CACHE[semId]=[]; return []; } }
  try{
    /* Supabase는 한 번에 1000행까지만 줘서, 전 분원 DT·AT 점수를 한 번에 받으면 뒤쪽이 조용히
       잘려 나간다(본사 화면은 전 분원을 다 보기 때문에 특히 위험). 끝까지 페이지를 넘겨 받는다. */
    const PAGE = 1000; let from = 0, all = [];
    while(true){
      const { data, error } = await sb.from('exam_scores').select('*')
        .eq('semester', semName).in('test_type', ['DT','AT']).range(from, from+PAGE-1);
      if(error) throw error;
      const chunk = data||[]; all = all.concat(chunk);
      if(chunk.length < PAGE) break;
      from += PAGE;
    }
    AWARD_SCORE_CACHE[semId] = all;
  }catch(e){ console.error('시험 점수 조회 실패', e); AWARD_SCORE_CACHE[semId]=AWARD_SCORE_CACHE[semId]||[]; }
  return AWARD_SCORE_CACHE[semId];
}
/* DT·AT 1등은 그 레벨 안에서 무조건 제일 높은 사람이 받는 게 아니라, 95점을 넘긴
   사람 중에서만 1등을 가린다. 아무도 95점을 못 넘겼으면 그 레벨엔 1등 자체가 없다
   (예: 80·90·75 뿐이면 90이 제일 높아도 90은 상을 못 받고, 그 레벨은 수상자 없음). */
const AWARD_MIN_SCORE = 95;
function computeAwardTopScorers(rows, branchName){
  const scoped = (rows||[]).filter(r=>r.branch===branchName);
  const results = [];   // {testType, level, className, studentCode, studentName, score}

  /* DT는 한 행이 곧 총점 — grader.html의 computeRetestDT와 같은 방식 */
  const dtLatest = {};
  scoped.filter(r=>r.test_type==='DT').forEach(r=>{
    const prev = dtLatest[r.student_code];
    if(!prev || (+(r.round||1)) > (+(prev.round||1))) dtLatest[r.student_code]=r;
  });
  Object.values(dtLatest).forEach(r=>{
    const hasRetest = (+(r.round||1))>1 || (Array.isArray(r.prev_scores)&&r.prev_scores.length>0);
    if(hasRetest || r.score==null) return;
    results.push({testType:'DT', level:banLevel(r.class_name), className:r.class_name,
      studentCode:r.student_code, studentName:r.student_name, score:r.score});
  });

  /* AT는 독해·문법이 별도 행이라 총점 = 두 점수의 합 — grader.html의 computeRetestAT와 같은 방식.
     한쪽 행의 점수만 보고 비교하면 안 된다(실제로 독해만 채점된 50점이 AT 1등으로 잘못 뽑힌 적이 있었다). */
  const dBy={}, gBy={};
  scoped.filter(r=>r.test_type==='AT').forEach(r=>{
    const map = r.section==='독해' ? dBy : (r.section==='문법' ? gBy : null);
    if(!map) return;
    const prev = map[r.student_code];
    if(!prev || (+(r.round||1)) > (+(prev.round||1))) map[r.student_code]=r;
  });
  new Set([...Object.keys(dBy), ...Object.keys(gBy)]).forEach(code=>{
    const d = dBy[code], g = gBy[code];
    if(!d || !g) return;   // 독해·문법 둘 다 채점돼야 총점을 낼 수 있다
    const hasRetest = (+(d.round||1))>1 || (+(g.round||1))>1
      || (Array.isArray(d.prev_scores)&&d.prev_scores.length>0) || (Array.isArray(g.prev_scores)&&g.prev_scores.length>0);
    if(hasRetest || d.score==null || g.score==null) return;
    results.push({testType:'AT', level:banLevel(d.class_name), className:d.class_name,
      studentCode:code, studentName:d.student_name, score:Math.round((d.score+g.score)*10)/10});
  });

  /* 레벨이 같아도(예: PA2) 요일·시간대가 다르면 다른 반이다 — 반별로 각각 1등을 가린다.
     레벨 전체를 합쳐서 비교하면 안 된다(월수금반 98점이 화목반 100점한테 밀려서
     "PA2 레벨 전체"로는 안 뽑혔는데, 담임 입장에선 자기 반(월수금) 1등이 안 뜨는 것처럼
     보였던 문제 — 실제로는 반이 다른데 같은 레벨이라 하나로 묶여서 생긴 오해였다). */
  /* 반 안에서 동점 1등이 여러 명이면 전부 넣는다 — "100점이 세 명이면 셋 다 1등"이라는
     확정된 규칙. 최고점 하나만 남기고 덮어쓰면 동점자가 사라지는 버그가 있었다. */
  const byClass = {};   // testType|className → [그 반 최고점자들] (95점 넘긴 사람 중에서만)
  results.filter(r=>r.score>=AWARD_MIN_SCORE).forEach(r=>{
    const k = r.testType+'|'+r.className;
    const cur = byClass[k];
    if(!cur || r.score > cur[0].score) byClass[k]=[r];
    else if(r.score === cur[0].score) cur.push(r);
  });
  return Object.values(byClass).flat();
}

async function retestAct(code, itemKey, kind){
  const branchId = retestBranchId(), semId = state.semId;
  const act = RETEST_ACTS.find(a=>a.k===kind);
  const push = async (memo)=>{
    const row = {
      id: uid('rta'), branchId, semesterId:semId,
      studentCode: code, itemKey, kind,
      actedOn: rtToday(), memo: memo||null,
      teacher: (session&&session.teacherName)||'', actor:(session&&session.username)||''
    };
    const ok = await retestSaveAction(row, false);
    if(ok) (db.retestActions||(db.retestActions=[])).push(row);
    toast(ok ? RETEST_ACT_L[kind]+' 기록했습니다' : '저장 실패 — 다시 눌러 주세요', ok?'ok':'err');
    render();
  };
  if(act && act.pick){
    openModal(
      '<div class="modal-head"><div><h3>'+esc(act.l)+'</h3>'
      + '<div style="font-size:11.5px;color:var(--ink-3);margin-top:2px">어느 쪽인지 골라 주세요 — 나중에 기록에 그대로 남습니다</div></div>'
      + '<button class="modal-x" onclick="closeModal()">×</button></div>'
      + '<div class="modal-body"><div style="display:flex;gap:8px;flex-wrap:wrap">'
      + act.pick.map(v=>'<button class="btn" data-rtpick="'+esc(v)+'" style="flex:1;min-width:96px;font-size:13px;font-weight:800;padding:12px 10px">'+esc(v)+'</button>').join('')
      + '</div></div>'
      + '<div class="modal-foot"><button class="btn" onclick="closeModal()">취소</button></div>');
    el('modalBox').querySelectorAll('[data-rtpick]').forEach(b=>{
      b.onclick = ()=>{ closeModal(); push(b.dataset.rtpick); };
    });
    return;
  }
  if(act && act.ask){
    const d = new Date(); d.setDate(d.getDate()+1);
    openModal(
      '<div class="modal-head"><div><h3>예약을 다시 잡았습니다</h3>'
      + '<div style="font-size:11.5px;color:var(--ink-3);margin-top:2px">큐앱에 잡아 준 날짜와 시간을 적어 주세요</div></div>'
      + '<button class="modal-x" onclick="closeModal()">×</button></div>'
      + '<div class="modal-body"><div style="display:flex;gap:8px">'
      +   '<input id="rtBookD" type="date" value="'+rtDayStr(d)+'" style="flex:1;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:11px;background:var(--surface-2);font-family:inherit">'
      +   '<input id="rtBookT" type="time" value="10:00" step="600" style="width:130px;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:11px;background:var(--surface-2);font-family:inherit">'
      + '</div></div>'
      + '<div class="modal-foot"><button class="btn" onclick="closeModal()">취소</button>'
      + '<button class="btn primary" id="rtBookOk">기록</button></div>');
    el('rtBookOk').onclick = ()=>{
      const dd = el('rtBookD').value, tt = el('rtBookT').value;
      if(!dd){ toast('날짜를 골라 주세요','err'); return; }
      closeModal();
      push(dd + (tt ? ' '+tt : ''));
    };
    return;
  }
  await push(null);
}
/* 잘못 누른 것 되돌리기 — 그 학생·그 시험의 그 조치를 한 건만 지운다 */
async function retestUndo(code, itemKey, kind){
  const branchId = retestBranchId(), semId = state.semId;
  const mine = (db.retestActions||[]).filter(a=>
    a.branchId===branchId && a.semesterId===semId &&
    a.studentCode===code && a.itemKey===itemKey && a.kind===kind);
  if(!mine.length) return;
  mine.sort((a,b)=> String(a.actedOn).localeCompare(String(b.actedOn)));
  const last = mine[mine.length-1];
  const ok = await retestSaveAction(last, true);
  if(ok) db.retestActions = db.retestActions.filter(a=>a.id!==last.id);
  toast(ok ? RETEST_ACT_L[kind]+' 한 건 되돌렸습니다' : '저장 실패 — 다시 해주세요', ok?'ok':'err');
  render();
}

/* ------------------------------------------------------------------------
   화면
   ------------------------------------------------------------------------ */
function rtCard(label, value, sub, color, pct){
  return '<div style="background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:13px 15px 14px">'
    + '<div style="font-size:11.5px;font-weight:700;color:var(--ink-2)">'+esc(label)+'</div>'
    + '<div style="font-size:28px;font-weight:800;line-height:1.1;letter-spacing:-.8px;font-variant-numeric:tabular-nums;color:'+color+'">'+value+'</div>'
    + '<div style="font-size:10.5px;color:var(--ink-3)">'+esc(sub)+'</div>'
    + '<div style="height:5px;border-radius:4px;background:var(--line-2);margin-top:9px;overflow:hidden">'
    +   '<div style="height:100%;width:'+pct+'%;border-radius:4px;background:linear-gradient(90deg,#c9b9f5,#ffc0d4)"></div></div></div>';
}
function rtChip(id, label, sub, n, on, warn){
  return '<button data-rtwho="'+esc(id)+'" style="font:inherit;cursor:pointer;border-radius:999px;padding:6px 7px 6px 13px;'
    + 'display:flex;align-items:center;gap:8px;transition:.14s;'
    + (on ? 'background:linear-gradient(135deg,#ffd4e4,#ffe9b8);border:1px solid transparent;color:#a35d7c'
          : 'background:var(--surface);border:1px solid var(--line);color:var(--ink-2)') + '">'
    + '<span style="font-size:12.5px;font-weight:800;letter-spacing:-.2px">'+esc(label)+'</span>'
    + (sub ? '<span style="font-size:10.5px;font-weight:600;color:'+(on?'#b8798f':'var(--ink-3)')+'">'+esc(sub)+'</span>' : '')
    + '<span style="min-width:22px;text-align:center;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;border-radius:999px;padding:2px 7px;'
    +   (on ? 'background:rgba(255,255,255,.6);color:#a35d7c' : (warn ? 'background:var(--neg-soft);color:var(--neg)' : 'background:var(--line-2);color:var(--ink-2)'))
    + '">'+n+'</span></button>';
}
function rtSeg(list, cur){
  return '<div style="display:inline-flex;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:3px;margin-bottom:14px">'
    + list.map(x=>'<button data-rtstate="'+x[0]+'" style="font:inherit;font-size:11.5px;font-weight:700;border:none;cursor:pointer;padding:5px 13px;border-radius:9px;'
      + (cur===x[0] ? 'background:var(--neg-soft);color:#c2557a;font-weight:800' : 'background:none;color:var(--ink-2)')+'">'
      + esc(x[1]) + '<span style="font-variant-numeric:tabular-nums;opacity:.6;margin-left:4px">'+x[2]+'</span></button>').join('')
    + '</div>';
}
function rtStudentCard(st, readOnly){
  const pill = st.state==='no'
      ? '<span style="font-size:10.5px;font-weight:800;padding:3px 10px;border-radius:999px;background:var(--neg-soft);color:#c2557a">예약 없음</span>'
    : st.state==='late'
      ? '<span style="font-size:10.5px;font-weight:800;padding:3px 10px;border-radius:999px;background:var(--warn-soft);color:#a3762f">예약일 지남 '+esc(rtWhenLabel(st.bookRaw))+'</span>'
      : '<span style="font-size:10.5px;font-weight:800;padding:3px 10px;border-radius:999px;background:var(--line-2);color:var(--ink-2)">'+esc(rtWhenLabel(st.bookRaw))+'</span>';

  const exs = st.exams.map((e,i)=>{
    const score = (e.eungsi==='미응시' || !e.baejeom)
      ? '<span style="font-size:13px;font-weight:800;color:var(--neg)">'+(e.eungsi==='미응시'?'미응시':(e.jumsu||0))+'</span>'
      : '<span style="font-size:13px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--neg)">'+e.jumsu
        +'<span style="font-weight:400;color:var(--ink-3);font-size:11px"> / '+e.baejeom+'</span></span>';
    const acts = RETEST_ACTS.map(a=>{
      /* '왔는지 확인'은 예약일이 지난 학생에게만 띄운다 — 아직 안 온 날짜에 물어봐야 소용없다 */
      if(a.lateOnly && st.state!=='late' && !(e.acts[a.k])) return '';
      const n = e.acts[a.k]||0;
      const memo = (e.memo && e.memo[a.k]) || '';
      const style = n
        ? 'background:var(--pos-soft);border:1px solid #cfeade;color:#2f8c69'
        : 'background:var(--line-2);border:1px solid transparent;color:var(--ink-3)';
      const label = esc(a.l)
        + (a.multi && n>1 ? ' <span style="font-variant-numeric:tabular-nums">'+n+'</span>' : '')
        + (a.pick && memo ? ' · '+esc(memo) : '');
      if(readOnly) return '<span style="font-size:10px;font-weight:700;border-radius:7px;padding:2px 8px;'+style+'">'+label+'</span>';
      return '<button data-rtact="'+esc(st.code)+'|'+esc(e.itemKey)+'|'+a.k+'" title="'+esc(a.l)+(n?' — 오른쪽 클릭하면 한 건 되돌립니다':'')+'"'
        + ' style="font:inherit;cursor:pointer;font-size:10px;font-weight:700;border-radius:7px;padding:2px 8px;'+style+'">'+label+'</button>';
    }).join('');
    const memo = (e.memo && e.memo.yeyak) ? '<span style="font-size:10px;color:var(--warn)">다시 잡음 '+esc(rtWhenLabel(e.memo.yeyak))+'</span>' : '';
    return '<div style="padding:7px 0'+(i?';border-top:1px solid var(--line-2)':'')+'">'
      + '<div style="display:flex;align-items:baseline;gap:7px">'
      +   '<span style="font-size:11px;font-weight:800;color:#6b4fd0;background:var(--brand-soft);border-radius:6px;padding:1px 7px">'+esc(e.gubun)+'</span>'
      +   score
      +   '<span style="font-size:10.5px;color:var(--ink-3);margin-left:auto;font-variant-numeric:tabular-nums">'+esc(e.examDate||'')+'</span>'
      + '</div>'
      + '<div style="font-size:10.5px;color:var(--ink-3);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
      +   esc(e.textbook||'') + (e.lesson ? '<span style="opacity:.45;margin:0 5px">·</span>'+esc(e.lesson) : '')
      +   (e.hoi ? '<span style="opacity:.45;margin:0 5px">·</span>'+esc(e.hoi)+'회차' : '') + '</div>'
      + '<div style="display:flex;align-items:center;gap:5px;margin-top:6px;flex-wrap:wrap">' + acts
      +   (e.touched ? '<span style="margin-left:auto;font-size:10.5px;color:var(--ink-3)">'+esc(e.lastActed||'')+'</span>'
                     : '<span style="margin-left:auto;font-size:10.5px;color:var(--neg);font-weight:800">손 안 댐</span>')
      +   memo + '</div>'
      + '</div>';
  }).join('');

  return '<div style="background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px 10px;'
    + 'break-inside:avoid;-webkit-column-break-inside:avoid;margin-bottom:10px">'
    + '<div style="display:flex;align-items:center;gap:7px;padding-bottom:8px;border-bottom:1px solid var(--line-2)">'
    +   '<span style="font-size:14.5px;font-weight:800;letter-spacing:-.3px">'+esc(st.name)+'</span>'
    +   '<span style="font-size:10.5px;color:var(--ink-3);background:var(--line-2);border-radius:6px;padding:1px 7px">'+esc(st.classLabel)+'</span>'
    +   (st.exams.length>1 ? '<span style="font-size:10.5px;color:var(--neg);font-weight:800">'+st.exams.length+'개 밀림</span>' : '')
    +   '<span style="margin-left:auto">'+pill+'</span></div>'
    + exs + '</div>';
}


/* ------------------------------------------------------------------------
   조치 현황 — 선생님별로 이번 학기에 무엇을 몇 번 했는지
   ------------------------------------------------------------------------
   통과해서 목록에서 사라진 시험의 조치도 여기엔 그대로 남는다.
   retest_items 는 올릴 때마다 갈아끼우지만 retest_actions 는 손대지 않기 때문이다.
   (그래서 사라진 건의 담임 이름은 조치를 누를 때 적어 둔 것을 쓰고,
    비어 있으면 지금 목록에서 찾아본다) */
function retestActionLog(branchId, semId){
  const acts = (db.retestActions||[]).filter(a=>a.branchId===branchId && a.semesterId===semId);
  const itemBy = {}, nameBy = {};
  (db.retestItems||[]).forEach(i=>{
    if(i.branchId!==branchId || i.semesterId!==semId) return;
    itemBy[rtPair(i.studentCode, i.itemKey)] = i;
    nameBy[i.studentCode] = i.studentName;
  });
  /* 통과해서 사라진 건은 목록에 이름이 없다 — 전체명단에서 회원코드로 찾아 붙인다 */
  (db.students||[]).forEach(st=>{ if(st.code && !nameBy[st.code]) nameBy[st.code] = st.name; });
  return acts.map(a=>{
    const it = itemBy[rtPair(a.studentCode, a.itemKey)];
    const kp = String(a.itemKey||'').split('|');
    return {
      date: a.actedOn || '',
      teacher: a.teacher || (it && it.teacher) || '(모름)',
      code: a.studentCode,
      name: (it && it.studentName) || nameBy[a.studentCode] || a.studentCode,
      classLabel: (it && it.classLabel) || '',
      gubun: (it && it.gubun) || kp[0] || '',
      hoi: (it && it.hoi) || kp[1] || '',
      textbook: (it && it.textbook) || kp[2] || '',
      lesson: (it && it.lesson) || kp[3] || '',
      kind: a.kind,
      kindLabel: RETEST_ACT_L[a.kind] || a.kind,
      memo: a.memo || '',
      gone: !it,                    // 통과해서 목록에서 사라진 건
      actor: a.actor || ''
    };
  }).sort((x,y)=> String(y.date).localeCompare(String(x.date)) || String(x.name).localeCompare(String(y.name),'ko'));
}
function retestTeacherTotals(log){
  const map = {};
  log.forEach(r=>{
    const key = teacherKey(r.teacher) || r.teacher;
    const g = map[key] || (map[key] = {key, label:r.teacher, total:0, last:'', people:{}, memo:{}});
    if(String(r.teacher||'').length > String(g.label).length) g.label = r.teacher;
    RETEST_ACTS.forEach(a=>{ if(g[a.k]==null) g[a.k]=0; });
    g[r.kind] = (g[r.kind]||0) + 1;
    g.total++;
    g.people[r.code] = 1;
    if(r.memo) g.memo[r.kind+'|'+r.memo] = (g.memo[r.kind+'|'+r.memo]||0)+1;
    if(!g.last || r.date > g.last) g.last = r.date;
  });
  return Object.keys(map).map(k=>{
    const g = map[k]; g.peopleN = Object.keys(g.people).length; return g;
  }).sort((a,b)=> b.total-a.total);
}
function renderRetestLog(branchId, semId){
  const log = retestActionLog(branchId, semId);
  const tot = retestTeacherTotals(log);
  const sum = (k)=> log.filter(r=>r.kind===k).length;
  const th = (t,right)=>'<th style="padding:9px 12px;font-size:11px;font-weight:800;color:var(--ink-2);background:var(--surface-2);text-align:'+(right?'right':'left')+';border-bottom:1px solid var(--line-2);white-space:nowrap">'+t+'</th>';
  const td = (t,right,bold)=>'<td style="padding:8px 12px;font-size:12px;text-align:'+(right?'right':'left')+';border-bottom:1px solid var(--line-2);'+(right?'font-variant-numeric:tabular-nums;':'')+(bold?'font-weight:800;':'')+'">'+t+'</td>';

  if(!log.length){
    return '<div style="background:var(--surface);border:1px dashed var(--line);border-radius:14px;padding:30px;text-align:center;color:var(--ink-3);font-size:12.5px">'
      + '아직 담임이 누른 조치가 없습니다.</div>';
  }
  const memoLine = (g)=>{
    const parts = Object.keys(g.memo).filter(k=>k.indexOf('parent|')===0)
      .map(k=>k.split('|')[1]+' '+g.memo[k]);
    return parts.length ? '<div style="font-size:10px;color:var(--ink-3)">'+esc(parts.join(' · '))+'</div>' : '';
  };
  return '<div style="display:flex;align-items:center;margin-bottom:10px">'
    + '<div style="font-size:12.5px;font-weight:800;color:var(--ink-2)">담임별 조치 (이번 학기 전체)</div>'
    + '<button onclick="downloadRetestLogXlsx()" style="margin-left:auto;font:inherit;font-size:12px;font-weight:800;cursor:pointer;'
    +   'border:1px solid var(--line);background:var(--surface);color:var(--ink-2);border-radius:10px;padding:7px 14px">엑셀로 받기</button></div>'
    + '<table style="width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden;margin-bottom:18px">'
    + '<thead><tr>' + th('담임') + th('학생', true)
    +   RETEST_ACTS.map(a=>th(a.l, true)).join('') + th('합계', true) + th('마지막', true) + '</tr></thead><tbody>'
    + tot.map(g=>'<tr>'
        + td('<b>'+esc(teacherKey(g.label)||g.label)+'</b>'+memoLine(g))
        + td(g.peopleN, true)
        + RETEST_ACTS.map(a=>td(g[a.k]||'<span style="color:var(--ink-3);font-weight:400">–</span>', true)).join('')
        + td('<b style="color:var(--brand)">'+g.total+'</b>', true)
        + td('<span style="color:var(--ink-3)">'+esc(g.last)+'</span>', true)
      + '</tr>').join('')
    + '<tr style="background:var(--surface-2)">'
    +   td('<b>합계</b>') + td('<b>'+new Set(log.map(r=>r.code)).size+'</b>', true)
    +   RETEST_ACTS.map(a=>td('<b>'+(sum(a.k)||0)+'</b>', true)).join('')
    +   td('<b>'+log.length+'</b>', true) + td('', true)
    + '</tr></tbody></table>'
    + '<div style="font-size:12.5px;font-weight:800;color:var(--ink-2);margin:0 0 9px">최근 조치 <span style="font-weight:400;color:var(--ink-3)">(50건까지)</span></div>'
    + '<table style="width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden">'
    + '<thead><tr>' + th('날짜') + th('담임') + th('학생') + th('시험') + th('조치') + '</tr></thead><tbody>'
    + log.slice(0,50).map(r=>'<tr>'
        + td('<span style="color:var(--ink-3)">'+esc(r.date)+'</span>')
        + td(esc(teacherKey(r.teacher)||r.teacher))
        + td(esc(r.name) + (r.gone?' <span style="font-size:10px;color:var(--pos);font-weight:700">통과</span>':'')
             + (r.classLabel?' <span style="font-size:10px;color:var(--ink-3)">'+esc(r.classLabel)+'</span>':''))
        + td('<span style="font-size:11px;font-weight:700;color:#6b4fd0;background:var(--brand-soft);border-radius:6px;padding:1px 6px">'+esc(r.gubun)+'</span>'
             + ' <span style="font-size:11px;color:var(--ink-3)">'+esc(r.textbook)+(r.lesson?' · '+esc(r.lesson):'')+'</span>')
        + td('<b>'+esc(r.kindLabel)+'</b>'+(r.memo?' <span style="color:var(--ink-2)">· '+esc(r.memo)+'</span>':''))
      + '</tr>').join('')
    + '</tbody></table>'
    + '<div style="border-left:3px solid var(--brand);background:var(--surface);border-radius:0 12px 12px 0;padding:12px 15px;margin-top:18px;font-size:12.5px;color:var(--ink-2);line-height:1.75">'
    +   '통과해서 목록에서 사라진 시험의 조치도 <b>여기엔 그대로 남습니다.</b> 성적을 다시 올려도 지워지지 않습니다.'
    +   ' 학생 이름 옆의 <span style="font-size:10px;color:var(--pos);font-weight:700">통과</span> 표시가 그런 건입니다.</div>';
}
function downloadRetestLogXlsx(){
  const branchId = retestBranchId(), semId = state.semId;
  const b = getBranch(branchId) || {};
  const semNm = (db.semesters.find(s=>s.id===semId)||{}).name || semId;
  const log = retestActionLog(branchId, semId);
  const tot = retestTeacherTotals(log);
  if(typeof XLSX==='undefined'){ toast('엑셀 모듈 로드 실패 — 인터넷 연결을 확인하세요','err'); return; }
  const head1 = ['담임','학생 수'].concat(RETEST_ACTS.map(a=>a.l)).concat(['합계','마지막 조치']);
  const rows1 = tot.map(g=>[teacherKey(g.label)||g.label, g.peopleN]
    .concat(RETEST_ACTS.map(a=>g[a.k]||0)).concat([g.total, g.last]));
  const sum = (k)=> log.filter(r=>r.kind===k).length;
  rows1.push(['합계', new Set(log.map(r=>r.code)).size].concat(RETEST_ACTS.map(a=>sum(a.k))).concat([log.length, '']));
  const head2 = ['날짜','담임','학생','회원코드','반','시험구분','회차','교재','단원','조치','상세','통과 여부','누른 계정'];
  const rows2 = log.map(r=>[r.date, teacherKey(r.teacher)||r.teacher, r.name, r.code, r.classLabel,
    r.gubun, r.hoi, r.textbook, r.lesson, r.kindLabel, r.memo, r.gone?'통과':'미통과', r.actor]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head1].concat(rows1)), '담임별 합계');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head2].concat(rows2)), '조치 이력');
  XLSX.writeFile(wb, (b.name||'분원')+'_미통과조치_'+semNm+'.xlsx');
  toast('엑셀을 다운로드했습니다','ok');
}

/* 미통과 관리 본화면 — 담임이면 자기 반만, 나머지는 분원 전체 */
function renderRetest(){
  crumbs([{label:'미통과 관리'}]);
  const c = el('content');
  const branchId = retestBranchId(), semId = state.semId;
  if(!branchId || !retestOn(branchId)){
    c.innerHTML = '<div class="page-head"><h2>미통과 관리</h2></div>'
      + '<div style="background:var(--surface);border:1px dashed var(--line);border-radius:14px;padding:30px;text-align:center;color:var(--ink-3);font-size:13px">'
      + '이 기능은 일부 분원에서만 씁니다.</div>';
    return;
  }
  /* 버튼을 누르는 건 담임과 분원 계정. 조교는 올리기만 한다.
     담임 계정은 원래 '읽기 전용'(명단을 못 건드리게)이지만, 조치는 담임이 누르는 게
     이 기능의 전부라 여기서만 열어 준다 — 저장도 조치 표에만 바로 쓴다. */
  const readOnly = session.role==='assistant';
  let list = retestStudents(branchId, semId);
  const seesAll = retestSeesAll();
  const branchTotal = list.length;
  if(!seesAll) list = list.filter(st=> rtTeacherMatch(st.teacher, session.teacherName||''));

  const totalExams = list.reduce((a,s)=>a+s.exams.length,0);
  const noBook = list.filter(s=>s.state==='no').length;
  const late   = list.filter(s=>s.state==='late').length;
  const noShow = list.filter(s=>s.exams.some(e=>e.eungsi==='미응시')).length;
  const untouchedExams = list.reduce((a,s)=>a+s.untouched,0);
  const untouchedStu   = list.filter(s=>s.untouched>0).length;
  const pc = (n)=> totalExams ? Math.round(n*100/Math.max(1,list.length)) : 0;

  /* 칩 — 전체를 보는 사람은 담임별, 담임은 자기 반별 */
  const who = state.rtWho || 'all';
  let chips;
  if(seesAll){
    const gs = retestByTeacher(list);
    chips = [rtChip('all','전체','',totalExams, who==='all', false)]
      .concat(gs.map(g=>{
        const ko = teacherKey(g.label), en = String(g.label||'').replace(/[가-힣]/g,'').replace(/[/\s]+/g,' ').trim();
        return rtChip(g.key, ko||g.label, en, g.exams, who===g.key, g.untouched>0);
      })).join('');
  } else {
    const cls = [];
    list.forEach(s=>{ if(cls.indexOf(s.classLabel)<0) cls.push(s.classLabel); });
    chips = [rtChip('all','전체','',totalExams, who==='all', false)]
      .concat(cls.map(cl=>{
        const m = list.filter(s=>s.classLabel===cl);
        return rtChip(cl, cl, '', m.reduce((a,s)=>a+s.exams.length,0), who===cl, m.some(s=>s.untouched>0));
      })).join('');
  }

  let rows = who==='all' ? list
    : (seesAll ? list.filter(s=>teacherKey(s.teacher)===who) : list.filter(s=>s.classLabel===who));
  const cnt = k=> rows.filter(s=>s.state===k).length;
  const segCur = state.rtState || (seesAll ? 'no' : 'all');
  const segs = rtSeg([['all','전체',rows.length],['no','예약 없음',cnt('no')],['late','예약일 지남',cnt('late')],['ok','예약 있음',cnt('ok')]], segCur);
  const shown = segCur==='all' ? rows : rows.filter(s=>s.state===segCur);

  /* 담임 화면 알림 — 어제까지 손 안 댄 게 있으면 맨 위에 크게 */
  let alarm = '';
  if(!seesAll && list.length===0 && branchTotal>0){
    /* 분원엔 미통과가 있는데 이 선생님만 0이면 대개 이름이 안 맞는 것이다 */
    const names = [...new Set((db.retestItems||[])
      .filter(i=>i.branchId===branchId && i.semesterId===semId && i.teacher).map(i=>i.teacher))];
    alarm = '<div style="border:1px solid var(--line);background:var(--surface);border-radius:14px;padding:14px 16px;margin-bottom:16px">'
      + '<div style="font-size:13.5px;font-weight:800">우리 반 미통과가 없습니다</div>'
      + '<div style="font-size:12.5px;color:var(--ink-2);margin-top:4px;line-height:1.7">'
      +   '분원 전체로는 '+branchTotal+'명이 있는데 이 계정(<b>'+esc(session.teacherName||'이름 없음')+'</b>)으로 잡히는 학생이 없습니다.<br>'
      +   '큐앱 파일에 적힌 담임 이름: '+esc(names.slice(0,12).join(', ')) + (names.length>12?' 외':'')
      +   '<br>이름이 다르면 분원에 말씀해 주세요 — 계정의 이름을 파일과 맞춰 주면 바로 뜹니다.</div></div>';
  }
  if(!seesAll && untouchedExams>0){
    const y = new Date(); y.setDate(y.getDate()-1);
    alarm = '<div style="border:1px solid #f5d7e2;background:var(--neg-soft);border-radius:14px;padding:15px 17px 14px;margin-bottom:18px">'
      + '<div style="display:flex;align-items:baseline;gap:9px;margin-bottom:9px">'
      +   '<span style="font-size:15.5px;font-weight:800;color:#c2557a;letter-spacing:-.3px">아직 손을 안 댄 학생이 '+untouchedStu+'명 있습니다</span>'
      +   '<span style="font-size:11.5px;color:#c2557a;opacity:.8;margin-left:auto">밀린 시험 '+untouchedExams+'건</span></div>'
      + '<div style="background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:9px 12px;font-size:12px;color:var(--ink-2)">'
      +   '예약이 없는 학생 <b style="color:var(--neg)">'+noBook+'</b>명 · 예약일이 지난 학생 <b style="color:var(--warn)">'+late+'</b>명'
      +   ' — 아래 카드에서 <b>예약·독려·학부모 연락·보강·자료 제공</b>을 눌러 주세요.</div></div>';
  }
  /* 전체를 보는 사람 화면 — 날짜별 미조치 알림 + 최근 7일 */
  let admin = '';
  if(seesAll){
    const days = [];
    for(let i=6;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i); days.push(d); }
    const sel = state.rtDay && days.some(d=>rtDayStr(d)===state.rtDay) ? state.rtDay : rtDayStr(days[6]);
    const missed = retestMissed(branchId, semId, sel);
    const WK = ['일','월','화','수','목','금','토'];
    const strip = days.map(d=>{
      const ds = rtDayStr(d), n = retestMissed(branchId, semId, ds).length, on = ds===sel;
      return '<button data-rtday="'+ds+'" style="flex:1;font:inherit;cursor:pointer;border:none;padding:6px 2px 5px;border-radius:14px;'
        + (on ? 'background:var(--surface-2);box-shadow:0 0 0 1.5px var(--line)' : 'background:none')+'">'
        + '<div style="font-size:10.5px;font-weight:700;color:var(--ink-3)">'+WK[d.getDay()]+'</div>'
        + '<div style="width:38px;height:38px;margin:5px auto 4px;border-radius:50%;display:grid;place-items:center;font-size:'+(n?'16px':'15px')+';font-weight:800;font-variant-numeric:tabular-nums;'
        +   (n ? 'background:linear-gradient(135deg,#ffd0e2,#ffb9d2);color:#b3557c' : 'background:var(--pos-soft);color:var(--pos)')+'">'+(n||'✓')+'</div>'
        + '<div style="font-size:10px;color:'+(on?'#c2557a':'var(--ink-3)')+';font-weight:'+(on?'800':'400')+';font-variant-numeric:tabular-nums">'+(d.getMonth()+1)+'/'+d.getDate()+'</div></button>';
    }).join('');
    const dd = (+sel.slice(5,7))+'/'+(+sel.slice(8,10));
    admin = (missed.length
      ? '<div style="border:1px solid #f5d7e2;background:var(--neg-soft);border-radius:14px;padding:15px 17px 14px;margin-bottom:18px">'
        + '<div style="display:flex;align-items:baseline;gap:9px;margin-bottom:11px">'
        +   '<span style="font-size:15.5px;font-weight:800;color:#c2557a;letter-spacing:-.3px">'+dd+' 조치가 없던 담임 '+missed.length+'명</span>'
        +   '<span style="font-size:11.5px;color:#c2557a;opacity:.8;margin-left:auto">'+esc(getBranch(branchId).name)+'</span></div>'
        + '<div style="display:grid;gap:6px">'
        + missed.map(g=>'<div data-rtwho="'+esc(g.key)+'" style="cursor:pointer;background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:9px 12px;display:flex;align-items:center;gap:9px;flex-wrap:wrap">'
            + '<span style="font-size:12.5px;font-weight:800;min-width:118px">'+esc(teacherKey(g.label)||g.label)+'</span>'
            + '<span style="display:flex;gap:4px;flex-wrap:wrap">'
            + g.missKinds.map(m=>'<span style="font-size:10px;font-weight:700;background:var(--neg-soft);color:#c2557a;border-radius:7px;padding:2px 8px">'+esc(m)+' 없음</span>').join('')
            + '</span>'
            + '<span style="margin-left:auto;font-size:11.5px;color:var(--ink-2);font-variant-numeric:tabular-nums">손 안 댄 학생 <b style="color:var(--neg);font-weight:800">'+g.people+'</b>명</span>'
          + '</div>').join('')
        + '</div></div>'
      : '<div style="border:1px solid #cfeade;background:var(--pos-soft);border-radius:14px;padding:13px;text-align:center;font-size:12.5px;color:var(--pos);font-weight:800;margin-bottom:18px">'
        + dd+' — 담임 전원이 조치를 마쳤습니다</div>')
      + '<div style="font-size:12.5px;font-weight:800;color:var(--ink-2);margin:0 0 9px;display:flex;align-items:center">최근 7일'
      +   '<span style="margin-left:auto;font-size:11px;font-weight:400;color:var(--ink-3)">날짜를 누르면 그날 조치가 없던 담임이 보입니다</span></div>'
      + '<div style="display:flex;gap:6px;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 12px 11px;margin-bottom:20px">'+strip+'</div>';
  }

  const brName = esc(getBranch(branchId).name);
  /* 전체를 보는 사람(조교·주임·분원)은 '조치 현황' 탭을 같이 본다.
     통과해서 목록에서 사라진 조치는 여기서만 볼 수 있다. */
  const tab = (seesAll && state.rtTab==='log') ? 'log' : 'list';
  const tabs = seesAll
    ? '<div style="display:inline-flex;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:3px;margin-bottom:16px">'
      + [['list','미통과 목록'],['log','조치 현황']].map(x=>
          '<button data-rttab="'+x[0]+'" style="font:inherit;font-size:12.5px;font-weight:'+(tab===x[0]?'800':'700')+';border:none;cursor:pointer;padding:6px 16px;border-radius:9px;'
          + (tab===x[0] ? 'background:var(--brand-soft);color:#6b4fd0' : 'background:none;color:var(--ink-2)')+'">'+x[1]+'</button>').join('')
      + '</div>'
    : '';
  if(tab==='log'){
    c.innerHTML = retestSqlBanner()
      + '<div class="page-head"><h2>미통과 관리</h2>'
      + '<p style="font-size:12.5px;color:var(--ink-3);margin-top:2px">'+brName+' 전체 · 선생님이 누른 조치가 그대로 쌓입니다</p></div>'
      + tabs + renderRetestLog(branchId, semId);
    c.querySelectorAll('[data-rttab]').forEach(b=>{ b.onclick=()=>{ state.rtTab=b.dataset.rttab; render(); }; });
    return;
  }
  c.innerHTML = retestSqlBanner() +
      '<div class="page-head"><h2>미통과 관리</h2>'
    + '<p style="font-size:12.5px;color:var(--ink-3);margin-top:2px">'+brName
    +   (seesAll ? ' 전체' : ' · '+esc(session.teacherName||''))+' · 통과하면 성적을 올리는 순간 알아서 사라집니다</p></div>'
    + tabs
    + alarm
    + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px">'
    +   rtCard(seesAll?'현재 재시험 대상':'우리 반 재시험', totalExams, '학생 '+list.length+'명 · 시험 '+totalExams+'건', 'var(--brand)', 100)
    +   rtCard('예약이 없는 학생', noBook, noShow?('그중 미응시 '+noShow+'명'):'큐앱에 예약을 잡아야 합니다', 'var(--neg)', pc(noBook))
    +   rtCard('예약일이 지난 학생', late, '다시 잡아야 함', 'var(--warn)', pc(late))
    +   rtCard('아직 손 안 댄 건', untouchedExams, '학생 '+untouchedStu+'명', 'var(--ink-3)', pc(untouchedStu))
    + '</div>'
    + admin
    + '<div style="font-size:12.5px;font-weight:800;color:var(--ink-2);margin:0 0 9px;display:flex;align-items:center">'
    +   (seesAll?'담임':'반')
    +   '<span style="margin-left:auto;font-size:11px;font-weight:400;color:var(--ink-3)">'
    +   (seesAll?'이름을 누르면 그 선생님 학생만 보입니다':'반을 누르면 그 반 학생만 보입니다')+'</span></div>'
    + '<div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px">'+chips+'</div>'
    + segs
    + (shown.length
        ? '<div style="column-count:2;column-gap:10px">'+shown.map(st=>rtStudentCard(st, readOnly)).join('')+'</div>'
        : '<div style="background:var(--surface);border:1px dashed var(--line);border-radius:14px;padding:26px;text-align:center;color:var(--ink-3);font-size:12.5px">해당하는 학생이 없습니다.</div>');

  c.querySelectorAll('[data-rttab]').forEach(b=>{ b.onclick=()=>{ state.rtTab=b.dataset.rttab; render(); }; });
  c.querySelectorAll('[data-rtwho]').forEach(b=>{ b.onclick=()=>{ state.rtWho=b.dataset.rtwho; render(); }; });
  c.querySelectorAll('[data-rtstate]').forEach(b=>{ b.onclick=()=>{ state.rtState=b.dataset.rtstate; render(); }; });
  c.querySelectorAll('[data-rtday]').forEach(b=>{ b.onclick=()=>{ state.rtDay=b.dataset.rtday; render(); }; });
  c.querySelectorAll('[data-rtact]').forEach(b=>{
    const p = b.dataset.rtact.split('|');
    const kind = p.pop(), code = p.shift(), itemKey = p.join('|');
    b.onclick = ()=> retestAct(code, itemKey, kind);
    b.oncontextmenu = (e)=>{ e.preventDefault(); retestUndo(code, itemKey, kind); };
  });
}

/* 성적 올리기 — 조교·주임·분원 계정 */
function renderRetestUpload(){
  crumbs([{label:'성적 올리기'}]);
  const c = el('content');
  const branchId = retestBranchId(), semId = state.semId;
  if(!branchId || !retestOn(branchId)){ c.innerHTML='<div class="page-head"><h2>성적 올리기</h2></div>'; return; }
  const logs = (db.uploadBatches||[]).filter(b=>b.branchId===branchId && b.semesterId===semId && b.kind==='retest')
    .sort((a,b)=> String(b.uploadedAt).localeCompare(String(a.uploadedAt))).slice(0,10);
  const pl = (b)=>{ try{ return JSON.parse(b.payload||'{}'); }catch(e){ return {}; } };

  c.innerHTML = retestSqlBanner() +
      '<div class="page-head"><h2>성적 올리기</h2>'
    + '<p style="font-size:12.5px;color:var(--ink-3);margin-top:2px">하루 한 번, 9월 1일부터 누적된 전 반 파일 한 개를 올리면 됩니다. 지난 것을 지울 필요 없습니다.</p></div>'
    + '<label style="display:block;border:2px dashed var(--line);background:var(--surface);border-radius:14px;padding:30px 20px 26px;text-align:center;cursor:pointer;margin-bottom:16px">'
    +   '<div style="width:52px;height:52px;margin:0 auto 10px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(135deg,#e2d6fb,#ffd9c9);color:#7c5cd9;font-size:15px;font-weight:800">XLS</div>'
    +   '<div style="font-size:15px;font-weight:800;letter-spacing:-.3px">큐앱 엑셀 파일을 올려 주세요</div>'
    +   '<div style="font-size:12px;color:var(--ink-3);margin-top:3px">.xlsx · 9월 1일부터 전 반이 누적된 파일 한 개 (골라내지 않아도 됩니다)</div>'
    +   '<span class="btn primary" style="display:inline-block;margin-top:13px">파일 고르기</span>'
    +   '<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="if(this.files[0]){importRetestFile(this.files[0]); this.value=\'\';}">'
    + '</label>'
    + '<div style="font-size:12.5px;font-weight:800;color:var(--ink-2);margin:0 0 9px">최근에 올린 기록</div>'
    + (logs.length
      ? '<table class="tbl" style="width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden">'
        + '<thead><tr>'
        + ['올린 날짜','올린 사람','파일','새 재시험','통과 처리','예약 반영'].map((h,i)=>
            '<th style="padding:9px 13px;font-size:11px;font-weight:800;color:var(--ink-2);background:var(--surface-2);text-align:'+(i<3?'left':'right')+';border-bottom:1px solid var(--line-2)">'+h+'</th>').join('')
        + '</tr></thead><tbody>'
        + logs.map(b=>{ const p=pl(b); return '<tr>'
            + '<td style="padding:8px 13px;font-size:12px;border-bottom:1px solid var(--line-2)">'+esc(String(b.uploadedAt||'').slice(0,16).replace('T',' '))+'</td>'
            + '<td style="padding:8px 13px;font-size:12px;border-bottom:1px solid var(--line-2)">'+esc(p.by||'')+'</td>'
            + '<td style="padding:8px 13px;font-size:12px;color:var(--ink-3);border-bottom:1px solid var(--line-2)">'+esc(b.fileName||'')+'</td>'
            + '<td style="padding:8px 13px;font-size:12px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;color:var(--neg);border-bottom:1px solid var(--line-2)">'+(b.added||0)+'</td>'
            + '<td style="padding:8px 13px;font-size:12px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;color:var(--pos);border-bottom:1px solid var(--line-2)">'+(b.skip||0)+'</td>'
            + '<td style="padding:8px 13px;font-size:12px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;border-bottom:1px solid var(--line-2)">'+(p.booked||0)+'</td>'
          + '</tr>'; }).join('')
        + '</tbody></table>'
      : '<div style="background:var(--surface);border:1px dashed var(--line);border-radius:14px;padding:24px;text-align:center;color:var(--ink-3);font-size:12.5px">아직 올린 기록이 없습니다.</div>')
    + '<div style="border-left:3px solid var(--brand);background:var(--surface);border-radius:0 12px 12px 0;padding:12px 15px;margin-top:20px;font-size:12.5px;color:var(--ink-2);line-height:1.75">'
    +   '<b style="color:var(--ink)">규칙은 이렇습니다.</b>'
    +   '<ul style="margin:7px 0 0;padding-left:17px">'
    +     '<li><b>올린 파일이 그날의 정답입니다.</b> 화면은 그 파일대로 다시 맞춰집니다.</li>'
    +     '<li>파일에는 미통과만 들어 있으니, <b>어제 파일엔 있었는데 오늘 파일에 없으면 통과한 것</b>으로 봅니다.</li>'
    +     '<li>비어 있던 예약이 채워져 올라오면 <b>예약 날짜·시간을 자동으로 넣습니다.</b></li>'
    +     '<li>점수 칸이 비어 있으면 <b>미응시</b>로 표시합니다. 와서 못 통과한 학생은 점수가 찍혀 그대로 남습니다.</li>'
    +     '<li><b>담임이 눌러 둔 조치는 지워지지 않습니다.</b> 성적만 갈아 끼웁니다.</li>'
    +     '<li>파일이 평소보다 많이 짧으면 <b>올리기 전에 한 번 더 여쭤봅니다.</b></li>'
    +   '</ul></div>';
}

/* ---- 메인 렌더 ---- */
async function renderStart(){
  crumbs([{label:'STaRT 외출·시험 관리'}]);
  if(!startState.viewDate) startState.viewDate = startTodayStr();
 
  el('content').innerHTML = `
    <div class="page-head" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div>
        <h2>STaRT 외출·시험 관리</h2>
        <div class="sub">${esc(getBranch(session.branchId)?.name||'')} · 시험 10분 · 외출 15분 · 실시간 공유</div>
      </div>
      <button class="btn sm" id="stLogBtn">📋 기록 보기</button>
    </div>
 
    <div class="panel" style="margin-bottom:16px">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <div class="st-modetog" id="stModeTog">
          <button type="button" data-mode="exam" class="st-mode-btn"><i class="ti ti-pencil"></i> 시험</button>
          <button type="button" data-mode="outing" class="st-mode-btn active"><i class="ti ti-walk"></i> 외출</button>
        </div>
        <select id="stMin" onchange="startOnMinChange()" class="st-inp" style="width:110px">
          <option value="__auto__" selected>기본 시간</option>
          <option value="10">10분</option><option value="15">15분</option>
          <option value="20">20분</option><option value="30">30분</option>
          <option value="__custom__">직접 입력</option>
        </select>
        <input id="stMinCustom" type="number" min="1" max="180" placeholder="분" class="st-inp" style="width:80px;display:none">
        <div style="position:relative;flex:1;min-width:240px">
          <input id="stInput" placeholder="이름 또는 회원코드 입력 후 Enter" autocomplete="off" class="st-inp" style="width:100%">
          <div id="stAc" class="wd-results" style="display:none;position:absolute;top:44px;left:0;right:0;z-index:50;max-height:300px;overflow-y:auto"></div>
        </div>
        <button class="btn primary" id="stAddBtn">등록</button>
        <button class="btn" id="stMuteBtn" title="소리">🔊</button>
        <button class="btn" id="stPermBtn">알림 허용</button>
      </div>
      <div id="stPermHint" style="margin-top:8px;font-size:12px;color:var(--warn);display:none">
        다른 창을 봐도 알림을 받으려면 <b>알림 허용</b>을 눌러주세요. (컴퓨터마다 한 번씩)
      </div>
      <div style="margin-top:8px;font-size:12px;color:var(--ink-3)">
        키보드 — 이름 입력 후 <b>↑↓</b> 학생 선택 · <b>Enter</b> 등록 · <b>←→</b> 시험/외출 전환
      </div>
    </div>
 
    <div class="st-columns">
      <div class="st-col st-col-exam">
        <div class="st-col-head"><i class="ti ti-pencil"></i><span>시험</span><span id="stExamCount" class="st-col-cnt">0</span></div>
        <div id="stExamOver" class="st-list st-over-zone"></div>
        <div id="stExamNormal" class="st-list"></div>
        <div id="stExamEmpty" class="st-empty">진행 중인 시험이 없습니다</div>
      </div>
      <div class="st-col st-col-outing">
        <div class="st-col-head"><i class="ti ti-walk"></i><span>외출</span><span id="stOutCount" class="st-col-cnt">0</span></div>
        <div id="stOutOver" class="st-list st-over-zone"></div>
        <div id="stOutNormal" class="st-list"></div>
        <div id="stOutEmpty" class="st-empty">외출 중인 학생이 없습니다</div>
      </div>
    </div>`;
 
  startInjectStyles();
  startBindUI();
  await startLoadSessions(startState.viewDate);
  startSubscribe();
  startStartTicker();
  startRefreshPermHint();
  el('stInput').focus();
}
 
/* ---- 카드(줄) 렌더 ---- */
function startRenderCards(){
  const zones={ examOver:el('stExamOver'), examNormal:el('stExamNormal'),
                outOver:el('stOutOver'), outNormal:el('stOutNormal') };
  if(!zones.examNormal) return;
  const now=new Date();
  const b={examOver:[],examNormal:[],outOver:[],outNormal:[]};
  startState.active.forEach(a=>{
    const elapsed=Math.floor((now-new Date(a.leftAt))/1000);
    const over=elapsed>=a.limitSec;
    const key=(a.kind==='exam'?'exam':'out')+(over?'Over':'Normal');
    b[key].push(a);
  });
  Object.keys(zones).forEach(k=> zones[k].innerHTML=b[k].map(startRowHTML).join(''));
  const exam=b.examOver.length+b.examNormal.length;
  const out=b.outOver.length+b.outNormal.length;
  el('stExamCount').textContent=exam;
  el('stOutCount').textContent=out;
  el('stExamEmpty').style.display=exam?'none':'block';
  el('stOutEmpty').style.display=out?'none':'block';
  startTick();
}
function startRowHTML(a){
  const meta=[a.cls,a.teacher].filter(Boolean).join(' · ');
  return `<div class="st-row" data-id="${a.id}">
    <div class="st-row-info">
      <div class="st-row-name">${esc(a.name)}<span class="st-row-badge">초과</span></div>
      <div class="st-row-meta">${esc(meta||'—')} · 시작 ${startHM(a.leftAt)}</div>
    </div>
    <div class="st-row-timer">00:00</div>
    <div class="st-row-acts">
     <button class="st-mini ret" onclick="startReturn('${a.id}')" title="${a.kind==='exam'?'시험완료':'복귀'}"><i class="ti ti-check"></i></button>
      <button class="st-mini can" onclick="startCancel('${a.id}')" title="취소"><i class="ti ti-x"></i></button>
    </div>
  </div>`;
}
function startStartTicker(){ if(startState.ticker) clearInterval(startState.ticker); startState.ticker=setInterval(startTick,1000); }
function startTick(){
  const now=new Date(); let reflow=false;
  startState.active.forEach(a=>{
    const elapsed=Math.floor((now-new Date(a.leftAt))/1000);
    const remain=a.limitSec-elapsed;
    const isOver=remain<=0;
    if(a._over!==isOver){ a._over=isOver; reflow=true; }
    const row=document.querySelector(`.st-row[data-id="${a.id}"]`);
    if(!row) return;
    const t=row.querySelector('.st-row-timer');
    if(remain>0){
      t.textContent=startDur(remain);
      t.style.color=remain<=180?'var(--warn)':'var(--pos)';
      row.classList.remove('over');
    } else {
      t.textContent='+'+startDur(elapsed-a.limitSec);
      t.style.color='#fff';
      row.classList.add('over');
      if(!a.alarmed && !a.alarmCleared){ a.alarmed=true; startFireAlarm(a); }
    }
  });
  if(reflow) startRenderCards();
}
 
/* ---- 기록 팝업 ---- */
function startOpenLogModal(){
  const rows=startState.logRows;
  const body=rows.length? rows.map(r=>{
    const el2=r.returnedAt?Math.round((new Date(r.returnedAt)-new Date(r.leftAt))/1000):null;
    const over=el2!=null&&el2>r.limitSec;
    const k=r.kind==='exam'?'시험':'외출';
    return `<tr><td>${k}</td><td>${esc(r.name)}</td><td>${esc(r.cls||'—')}</td><td>${esc(r.teacher||'—')}</td>
      <td class="num">${startHM(r.leftAt)}</td><td class="num">${r.returnedAt?startHM(r.returnedAt):'—'}</td>
      <td class="num">${el2!=null?startDur(el2):'—'}</td>
      <td style="font-weight:700;color:${over?'var(--neg)':'var(--pos)'}">${over?'초과':'정상'}</td>
      <td class="cc"><button class="btn sm" style="color:var(--neg)" onclick="startDeleteLog('${r.id}')">삭제</button></td></tr>`;
  }).join('') : `<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--ink-3)">기록이 없습니다</td></tr>`;
 
  openModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
      <h3 style="font-size:16px;font-weight:800">기록 <span style="color:var(--ink-3);font-weight:500">${rows.length}명</span></h3>
      <div style="display:flex;gap:10px;align-items:center">
        <input type="date" id="stDate" value="${startState.viewDate}" class="st-inp" style="height:34px">
        <button class="btn sm" id="stCsvBtn">CSV</button>
      </div>
    </div>
    <div class="table-wrap"><div class="table-scroll" style="max-height:60vh">
      <table class="grid">
        <thead><tr><th>구분</th><th>이름</th><th>반</th><th>담임</th><th>시작</th><th>복귀</th><th>소요</th><th>결과</th><th></th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div></div>`, {wide:true});
 
  const d=el('stDate'); if(d) d.onchange=()=>{ startState.viewDate=d.value; startLoadSessions(startState.viewDate).then(()=>startOpenLogModal()); };
  const c=el('stCsvBtn'); if(c) c.onclick=startDownloadCSV;
}
 
/* ---- 이벤트 바인딩 ---- */
function startBindUI(){
  const input=el('stInput');
  input.addEventListener('input', startOnInput);
  input.addEventListener('keydown', startOnKeydown);
  el('stAddBtn').onclick=()=>{
    const m=startFindStudents(input.value);
    if(m.length===1) startAdd(m[0]);
    else if(m.length>1){ startOnInput(); toast('여러 명 검색됨 — ↑↓로 선택'); }
    else toast('일치하는 학생이 없습니다','err');
  };
  el('stMuteBtn').onclick=()=>{ startState.muted=!startState.muted; el('stMuteBtn').textContent=startState.muted?'🔇':'🔊'; };
  el('stPermBtn').onclick=startAskPerm;
  el('stLogBtn').onclick=startOpenLogModal;
  el('stModeTog').querySelectorAll('.st-mode-btn').forEach(btn=> btn.onclick=()=>startSetMode(btn.dataset.mode));
  document.addEventListener('click', startDocClick);
}
function startSetMode(mode){
  startMode=mode;
  const tog=el('stModeTog'); if(!tog) return;
  tog.querySelectorAll('.st-mode-btn').forEach(b=> b.classList.toggle('active', b.dataset.mode===mode));
}
function startDocClick(e){
  const ac=el('stAc'), input=el('stInput'); if(!ac||!input) return;
  if(e.target!==input && !ac.contains(e.target)) ac.style.display='none';
}
function startOnInput(){
  const q=el('stInput').value, box=el('stAc');
  if(!q.trim()){ box.style.display='none'; startAcList=[]; startAcSel=-1; return; }
  startAcList=startFindStudents(q); startAcSel=-1;
  if(!startAcList.length){ box.innerHTML=`<div class="wd-empty">일치하는 학생이 없습니다</div>`; box.style.display='block'; return; }
  box.innerHTML=startAcList.map((s,i)=>{
    const info=startStudentInfo(s);
    const meta=[info.cls,info.teacher,info.code].filter(Boolean).join(' · ');
    return `<div class="wd-item" data-i="${i}"><div class="wd-main"><span class="wd-name">${esc(s.name)}</span></div><div class="wd-meta">${esc(meta)}</div></div>`;
  }).join('');
  box.querySelectorAll('.wd-item').forEach(it=> it.onclick=()=> startAdd(startAcList[parseInt(it.dataset.i,10)]));
  box.style.display='block';
}
function startOnKeydown(e){
  const box=el('stAc');
  const open = box.style.display==='block' && startAcList.length>0;
  if(e.key==='ArrowDown'){ if(open){ e.preventDefault(); startAcSel=Math.min(startAcSel+1,startAcList.length-1); startUpdateAcSel(); } return; }
  if(e.key==='ArrowUp'){ if(open){ e.preventDefault(); startAcSel=Math.max(startAcSel-1,0); startUpdateAcSel(); } return; }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    // 입력창이 비어있을 때만 시험/외출 전환 (글자 있으면 커서 이동 방해 안 함)
    if(!el('stInput').value){ e.preventDefault(); startSetMode(startMode==='exam'?'outing':'exam'); }
    return;
  }
  if(e.key==='Enter'){
    e.preventDefault();
    if(open && startAcSel>=0){ startAdd(startAcList[startAcSel]); return; }
    const m=startFindStudents(el('stInput').value);
    if(m.length===1) startAdd(m[0]);
    else if(m.length>1) startOnInput();
    else toast('일치하는 학생이 없습니다','err');
    return;
  }
  if(e.key==='Escape'){ box.style.display='none'; }
}
function startUpdateAcSel(){
  el('stAc').querySelectorAll('.wd-item').forEach((it,i)=>{
    it.classList.toggle('sel', i===startAcSel);
    if(i===startAcSel) it.scrollIntoView({block:'nearest'});
  });
}
 
/* ---- 스타일 ---- */
function startInjectStyles(){
  const old=document.getElementById('stV3Style'); if(old) old.remove();
  if(document.getElementById('stV4Style')) return;
  const st=document.createElement('style'); st.id='stV4Style';
  st.textContent=`
    .st-columns{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .st-col{border-radius:14px;padding:12px}
    .st-col-exam{background:#F4F8FD;border:1px solid #D3E4F5}
    .st-col-outing{background:#F3FAF6;border:1px solid #C9E9DC}
    .st-col-head{display:flex;align-items:center;gap:8px;padding:2px 4px 12px;margin-bottom:12px;font-size:16px;font-weight:800;border-bottom:1px solid rgba(0,0,0,.06)}
    .st-col-exam .st-col-head{color:#0C447C}.st-col-exam .st-col-head i{color:#185FA5}
    .st-col-outing .st-col-head{color:#085041}.st-col-outing .st-col-head i{color:#0F6E56}
    .st-col-cnt{margin-left:auto;font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px}
    .st-col-exam .st-col-cnt{background:#E6F1FB;color:#185FA5}
    .st-col-outing .st-col-cnt{background:#E1F5EE;color:#0F6E56}
    .st-list{display:flex;flex-direction:column;gap:8px}
    .st-over-zone{margin-bottom:0}
    .st-over-zone:not(:empty){margin-bottom:8px}
    .st-empty{text-align:center;color:var(--ink-3);font-size:13px;padding:24px 0}
    .st-row{display:flex;align-items:center;gap:12px;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:9px 12px}
    .st-row-info{flex:1;min-width:0}
    .st-row-name{font-size:16px;font-weight:700;color:var(--ink-1);display:flex;align-items:center;gap:6px}
    .st-row-badge{display:none;font-size:11px;font-weight:800;color:#fff;background:var(--neg);border-radius:5px;padding:1px 7px}
    .st-row-meta{font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .st-row-timer{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--pos);letter-spacing:-.5px;min-width:64px;text-align:right}
    .st-row-acts{display:flex;gap:6px}
    .st-mini{height:32px;padding:0 12px;border:none;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;white-space:nowrap}
    .st-mini.ret{background:var(--brand);color:#fff}
    .st-mini.can{background:var(--surface-1);color:var(--ink-3);border:1px solid var(--line)}
    .st-row.over{background:#FCEEEE;border-color:var(--neg);animation:stFlash .9s infinite}
    .st-row.over .st-row-badge{display:inline-block}
    @keyframes stFlash{0%,100%{background:#FCEEEE}50%{background:#f7dede}}
    .st-inp{height:40px;padding:0 12px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--surface-2);font-size:15px}
    .st-modetog{display:inline-flex;background:var(--surface-2);border:1px solid var(--line);border-radius:var(--radius-sm);overflow:hidden;height:40px}
    .st-mode-btn{border:none;background:transparent;padding:0 16px;font-size:15px;font-weight:700;color:var(--ink-3);cursor:pointer;display:flex;align-items:center;gap:6px}
    .st-mode-btn.active{background:var(--brand);color:#fff}
    #stOverlay{position:fixed;inset:0;z-index:9999;background:#1a1416;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;animation:stOvIn .25s ease-out}
    @keyframes stOvIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
    #stOverlay::before{content:'';position:absolute;top:0;left:0;right:0;height:4px;background:#c0392b}
    .st-ov-tag{display:inline-flex;align-items:center;gap:8px;background:rgba(192,57,43,.15);border:1px solid rgba(192,57,43,.5);border-radius:999px;padding:7px 18px;margin-bottom:28px;font-size:14px;font-weight:500;color:#e8a0a0;letter-spacing:2px}
    .st-ov-names{display:flex;flex-direction:column;gap:14px;margin-bottom:28px}
    .st-ov-row{display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap}
    .st-ov-name{font-size:52px;font-weight:500;color:#fff;line-height:1;letter-spacing:-1px}
    .st-ov-over{font-size:15px;font-weight:500;color:#1a1416;background:#e74c3c;border-radius:8px;padding:5px 12px}
    .st-ov-sub{font-size:16px;color:rgba(255,255,255,.6);margin-bottom:32px}
    .st-ov-btn{background:#fff;color:#1a1416;border:none;border-radius:12px;font-size:17px;font-weight:500;padding:14px 48px;cursor:pointer}
    .st-ov-btn:hover{opacity:.9}
    @media(max-width:900px){.st-columns{grid-template-columns:1fr}}`;
  document.head.appendChild(st);
}
/* ============================================================================
   STaRT 헬퍼 함수 (복구) — app.js 아무 데나(함수 밖) 붙여넣기
   ============================================================================ */

/* 반 원본(class_name)에서 레벨코드만: "[PA2]SU3/MWF/..." -> "PA2" */
function startLevelOf(raw){
  const m = String(raw||'').match(/^\s*\[([A-Za-z]+[0-9]*)/);
  return m ? m[1] : '';
}
/* class_label의 · 앞부분 (예: "월수금 3부") */
function startTimeLabelOf(label){
  if(!label) return '';
  const p = String(label).split('·');
  return p[0] ? p[0].trim() : '';
}
/* 현재 학기 이 분원의 학생 → {level, timeLabel, teacher} 매핑 */
function startRecMap(){
  const branchId = session.branchId, semId = state.semId;
  const map = new Map();
  db.semesterRecords
    .filter(r=>r.branchId===branchId && r.semesterId===semId)
    .forEach(r=>{
      const prev = map.get(r.studentId);
      if(prev && prev.status==='active' && r.status!=='active') return;
      map.set(r.studentId, {
        level: startLevelOf(r.className),
        timeLabel: startTimeLabelOf(r.classLabel),
        teacher: r.teacher||'',
        status: r.status,
      });
    });
  return map;
}
/* 학생 검색 (이름/회원코드) — 이 분원 명단 안에서만 */
function startFindStudents(query){
  const q = query.trim().toLowerCase();
  if(!q) return [];
  const branchId = session.branchId, semId = state.semId;
  const myStudentIds = new Set(
    db.semesterRecords.filter(r=>r.branchId===branchId && r.semesterId===semId).map(r=>r.studentId)
  );
  return db.students
    .filter(s=> myStudentIds.has(s.id) &&
      ((s.name||'').toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q)))
    .slice(0,8);
}
function startStudentInfo(stu){
  const rec = startRecMap().get(stu.id) || {};
  const cls = [rec.timeLabel, rec.level].filter(Boolean).join(' ');
  return { id:stu.id, code:stu.code, name:stu.name, cls, teacher:rec.teacher||'' };
}

/* ---- 시간 헬퍼 ---- */
function startPad(n){ return String(n).padStart(2,'0'); }
function startTodayStr(){ const d=new Date(); return `${d.getFullYear()}-${startPad(d.getMonth()+1)}-${startPad(d.getDate())}`; }
function startHM(iso){ const d=new Date(iso); return `${startPad(d.getHours())}:${startPad(d.getMinutes())}`; }
function startDur(sec){ const neg=sec<0; sec=Math.abs(sec); return (neg?'-':'')+startPad(Math.floor(sec/60))+':'+startPad(sec%60); }
 function startAskPerm(){
  if(!('Notification' in window)){ toast('이 브라우저는 알림을 지원하지 않습니다','err'); return; }
  Notification.requestPermission().then(p=>{
    startRefreshPermHint();
    if(p==='granted') toast('알림이 허용되었습니다','ok');
    else toast('알림이 차단됨 — 주소창 자물쇠 아이콘에서 허용하세요','err');
  });
}
function startRefreshPermHint(){
  const hint=el('stPermHint'); if(!hint) return;
  hint.style.display = (('Notification' in window)&&Notification.permission==='default')?'block':'none';
} 
/* ---- 데이터 로드 ---- */
async function startLoadSessions(dateStr){
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); return; } }
  const { data, error } = await sb.from('start_sessions').select('*')
    .eq('branch_id', session.branchId).eq('date', dateStr)
    .order('left_at', { ascending:false });
  if(error){ console.error(error); toast('기록 로드 실패','err'); return; }
  const rows=(data||[]).map(startFromRow);
  startState.active = rows.filter(r=>r.status==='out');
  startState.logRows = rows.filter(r=>r.status==='returned');
  startRenderCards(); startSyncOverlay();
}
function startFromRow(r){
  return { id:r.id, studentId:r.student_id, name:r.name, cls:r.cls, teacher:r.teacher,
    leftAt:r.left_at, returnedAt:r.returned_at, limitSec:r.limit_sec, status:r.status,
    date:r.date, kind:r.kind||'outing', alarmCleared:!!r.alarm_cleared, alarmed:false, _over:false };
}
 
/* ---- 기본 시간(모드별) ---- */
function startLimitSec(){
  const sel=el('stMin');
  if(!sel) return startMode==='exam'?600:900;
  if(sel.value==='__auto__') return startMode==='exam'?600:900;
  if(sel.value==='__custom__'){ const m=parseInt(el('stMinCustom').value,10); return (m>0?m:(startMode==='exam'?10:15))*60; }
  return parseInt(sel.value,10)*60;
}
function startOnMinChange(){
  const sel=el('stMin'), cust=el('stMinCustom');
  cust.style.display=(sel.value==='__custom__')?'inline-block':'none';
  if(sel.value==='__custom__') cust.focus();
}
 
/* ---- 등록 ---- */
async function startAdd(stu){
  const info=startStudentInfo(stu);
  if(startState.active.some(a=>a.studentId===stu.id)){ toast(`${info.name} 학생은 이미 진행 중입니다`,'err'); return; }
  const limitSec=startLimitSec();
  const row={ branch_id:session.branchId, date:startTodayStr(), student_id:stu.id,
    name:info.name, cls:info.cls, teacher:info.teacher, left_at:new Date().toISOString(),
    returned_at:null, limit_sec:limitSec, status:'out', kind:startMode, alarm_cleared:false, by_user:session.username };
  const { data, error } = await sb.from('start_sessions').insert(row).select().single();
  if(error){ console.error(error); toast('등록 실패 — 다시 시도하세요','err'); return; }
  if(!startState.active.some(a=>a.id===data.id)){ startState.active.unshift(startFromRow(data)); startRenderCards(); }
  el('stInput').value=''; el('stAc').style.display='none'; el('stInput').focus();
  startUnlockAudio();
}
async function startReturn(id){
  const a=startState.active.find(x=>x.id===id); if(!a) return;
  const ret=new Date().toISOString();
  const { error } = await sb.from('start_sessions').update({ status:'returned', returned_at:ret }).eq('id', id);
  if(error){ console.error(error); toast('처리 실패','err'); return; }
  a.returnedAt=ret; a.status='returned';
  startState.active=startState.active.filter(x=>x.id!==id);
  startState.logRows.unshift(a);
  startRenderCards(); startSyncOverlay();
}
async function startCancel(id){
  const { error } = await sb.from('start_sessions').delete().eq('id', id);
  if(error){ console.error(error); toast('취소 실패','err'); return; }
  startState.active=startState.active.filter(x=>x.id!==id);
  startRenderCards(); startSyncOverlay();
}
async function startDeleteLog(id){
  const r=startState.logRows.find(x=>x.id===id); if(!r) return;
  if(!confirm(`${r.name} 학생의 이 기록을 삭제할까요?`)) return;
  const { error } = await sb.from('start_sessions').delete().eq('id', id);
  if(error){ console.error(error); toast('삭제 실패','err'); return; }
  startState.logRows=startState.logRows.filter(x=>x.id!==id);
  toast('기록 삭제됨','ok');
  if(document.getElementById('modalOverlay') && document.getElementById('modalOverlay').style.display!=='none') startOpenLogModal();
}
 
/* ---- 경고 공유: 한 명이 확인하면 모두 꺼짐 ---- */
async function startClearAlarm(){
  const now=new Date();
  const overIds=startState.active.filter(a=>{ const e=Math.floor((now-new Date(a.leftAt))/1000); return e>=a.limitSec; }).map(a=>a.id);
  startCloseOverlay();
  if(!overIds.length) return;
  const { error } = await sb.from('start_sessions').update({ alarm_cleared:true }).in('id', overIds);
  if(error){ console.error(error); return; }
  overIds.forEach(id=>{ const a=startState.active.find(x=>x.id===id); if(a) a.alarmCleared=true; });
}
 
/* ---- 실시간 ---- */
function startSubscribe(){
  if(startState.channel) sb.removeChannel(startState.channel);
  startState.channel=sb.channel('start_'+session.branchId)
    .on('postgres_changes', { event:'*', schema:'public', table:'start_sessions', filter:`branch_id=eq.${session.branchId}` },
      payload=>startHandleRealtime(payload))
    .subscribe();
}
function startHandleRealtime(payload){
  if(payload.eventType==='DELETE'){
    const oldId=payload.old && payload.old.id; if(!oldId) return;
    startState.active=startState.active.filter(a=>a.id!==oldId);
    startState.logRows=startState.logRows.filter(l=>l.id!==oldId);
    startRenderCards(); startSyncOverlay();
    if(document.getElementById('modalOverlay') && document.getElementById('modalOverlay').style.display!=='none') startOpenLogModal();
    return;
  }
  const row=payload.new;
  if(!row || row.date!==startState.viewDate) return;
  if(payload.eventType==='INSERT'){
    const r=startFromRow(payload.new);
    if(r.status==='out' && !startState.active.some(a=>a.id===r.id)){ startState.active.unshift(r); startRenderCards(); startSyncOverlay(); }
  } else if(payload.eventType==='UPDATE'){
    const r=startFromRow(payload.new);
    if(r.status==='returned'){
      startState.active=startState.active.filter(a=>a.id!==r.id);
      if(!startState.logRows.some(l=>l.id===r.id)) startState.logRows.unshift(r);
      startRenderCards(); startSyncOverlay(); return;
    }
    const cur=startState.active.find(a=>a.id===r.id);
    if(cur){ cur.alarmCleared=r.alarmCleared; startSyncOverlay(); }
  }
}
 
/* ---- 초과 알림 ---- */
function startFireAlarm(a){
  startBeep();
  startSystemNotify(a.name, a.limitSec);
  startShowOverlay();
}
function startSystemNotify(name, limitSec){
  if(!('Notification' in window) || Notification.permission!=='granted') return;
  try{
    const n=new Notification('STaRT 시간 초과', {
      body:`${name} 학생이 ${Math.round(limitSec/60)}분을 넘겼습니다. 복귀 확인이 필요합니다.`,
      tag:'start-'+name+'-'+Date.now(), requireInteraction:true });
    n.onclick=()=>{ window.focus(); n.close(); };
  }catch(e){ console.warn(e); }
}
let startAudioCtx=null;
function startUnlockAudio(){ if(startAudioCtx && startAudioCtx.state==='suspended') startAudioCtx.resume(); }
function startBeep(){
  if(startState.muted) return;
  try{
    startAudioCtx=startAudioCtx||new (window.AudioContext||window.webkitAudioContext)();
    let t=startAudioCtx.currentTime;
    for(let i=0;i<3;i++){
      const o=startAudioCtx.createOscillator(),g=startAudioCtx.createGain();
      o.connect(g);g.connect(startAudioCtx.destination);
      o.type='square';o.frequency.value=i%2?660:880;
      g.gain.setValueAtTime(0.001,t);g.gain.exponentialRampToValueAtTime(0.25,t+0.02);
      g.gain.exponentialRampToValueAtTime(0.001,t+0.3);
      o.start(t);o.stop(t+0.32);t+=0.34;
    }
  }catch(e){}
}
 
/* ---- 오버레이 ---- */
function startShowOverlay(){
  let ov=document.getElementById('stOverlay');
  if(!ov){
    ov=document.createElement('div'); ov.id='stOverlay';
    ov.innerHTML=`<div class="st-ov-inner">
      <div class="st-ov-tag"><i class="ti ti-clock-exclamation" style="font-size:18px"></i>시간 초과</div>
      <div class="st-ov-names" id="stOvNames"></div>
      <div class="st-ov-sub">복귀 확인이 필요합니다</div>
      <button class="st-ov-btn" onclick="startClearAlarm()">확인했습니다</button>
    </div>`;
    document.body.appendChild(ov);
  }
  startUpdateOverlay();
  ov.style.display='flex';
}
function startUpdateOverlay(){
  const box=document.getElementById('stOvNames'); if(!box) return;
  const now=new Date();
  const over=startState.active.filter(a=>{ const e=Math.floor((now-new Date(a.leftAt))/1000); return e>=a.limitSec && !a.alarmCleared; });
  if(!over.length){ startCloseOverlay(); return; }
  box.innerHTML=over.map(a=>{
    const e=Math.floor((now-new Date(a.leftAt))/1000);
    const k=a.kind==='exam'?'시험':'외출';
    return `<div class="st-ov-row"><span class="st-ov-name">${esc(a.name)}</span><span class="st-ov-over">${k} +${startDur(e-a.limitSec)}</span></div>`;
  }).join('');
}
function startCloseOverlay(){ const ov=document.getElementById('stOverlay'); if(ov) ov.style.display='none'; }
function startSyncOverlay(){
  const now=new Date();
  const anyOver=startState.active.some(a=>{ const e=Math.floor((now-new Date(a.leftAt))/1000); return e>=a.limitSec && !a.alarmCleared; });
  if(anyOver) startShowOverlay(); else startCloseOverlay();
}
 
/* ---- CSV ---- */
function startDownloadCSV(){
  if(!startState.logRows.length){ toast('기록이 없습니다','err'); return; }
  const rows=[['구분','이름','반','담임','시작','복귀','소요(분:초)','제한(분)','결과']];
  startState.logRows.slice().reverse().forEach(r=>{
    const elp=r.returnedAt?Math.round((new Date(r.returnedAt)-new Date(r.leftAt))/1000):null;
    const over=elp!=null && elp>r.limitSec;
    rows.push([r.kind==='exam'?'시험':'외출', r.name, r.cls||'', r.teacher||'', startHM(r.leftAt),
      r.returnedAt?startHM(r.returnedAt):'', elp!=null?startDur(elp):'', Math.round(r.limitSec/60), over?'초과':'정상']);
  });
  const csv='\uFEFF'+rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob=new Blob([csv],{type:'text/csv'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`STaRT_${getBranch(session.branchId)?.name||session.branchId}_${startState.viewDate}.csv`;
  a.click();
}
function startRowHTML(a){
  const meta=[a.cls,a.teacher].filter(Boolean).join(' · ');
  const doneLabel = a.kind==='exam' ? '시험완료' : '복귀';
  return `<div class="st-row" data-id="${a.id}">
    <div class="st-row-info">
      <div class="st-row-name">${esc(a.name)}<span class="st-row-badge">초과</span></div>
      <div class="st-row-meta">${esc(meta||'—')} · 시작 ${startHM(a.leftAt)}</div>
    </div>
    <div class="st-row-timer">00:00</div>
    <div class="st-row-acts">
      <button class="st-mini ret" onclick="startReturn('${a.id}')">${doneLabel}</button>
      <button class="st-mini can" onclick="startCancel('${a.id}')">취소</button>
    </div>
  </div>`;
}
 
function startOnKeydown(e){
  const box=el('stAc');
  const open = box && box.style.display==='block' && startAcList.length>0;
  if(e.key==='ArrowDown'){
    if(open){ e.preventDefault(); startAcSel=Math.min(startAcSel+1,startAcList.length-1); startUpdateAcSel(); }
    return;
  }
  if(e.key==='ArrowUp'){
    if(open){ e.preventDefault(); startAcSel=Math.max(startAcSel-1,0); startUpdateAcSel(); }
    return;
  }
  if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
    if(!el('stInput').value){ e.preventDefault(); startSetMode(startMode==='exam'?'outing':'exam'); }
    return;
  }
  if(e.key==='Enter'){
    e.preventDefault();
    if(open && startAcSel>=0){ startAdd(startAcList[startAcSel]); return; }
    const m=startFindStudents(el('stInput').value);
    if(m.length===1) startAdd(m[0]);
    else if(m.length>1) startOnInput();
    else toast('일치하는 학생이 없습니다','err');
    return;
  }
  if(e.key==='Escape'){ if(box) box.style.display='none'; }
}
 
function startOpenLogModal(){
  const rows=startState.logRows;
  const body=rows.length? rows.map(r=>{
    const el2=r.returnedAt?Math.round((new Date(r.returnedAt)-new Date(r.leftAt))/1000):null;
    const over=el2!=null&&el2>r.limitSec;
    const k=r.kind==='exam'?'시험':'외출';
    const kc=r.kind==='exam'?'#185FA5':'#0F6E56';
    return `<tr>
      <td><span style="font-size:11px;font-weight:800;color:${kc}">${k}</span></td>
      <td style="font-weight:700">${esc(r.name)}</td>
      <td style="color:var(--ink-2)">${esc(r.cls||'—')}</td>
      <td style="color:var(--ink-2)">${esc(r.teacher||'—')}</td>
      <td class="num">${startHM(r.leftAt)}</td>
      <td class="num">${r.returnedAt?startHM(r.returnedAt):'—'}</td>
      <td class="num">${el2!=null?startDur(el2):'—'}</td>
      <td style="font-weight:700;color:${over?'var(--neg)':'var(--pos)'}">${over?'초과':'정상'}</td>
      <td class="cc"><button class="btn sm" style="color:var(--neg)" onclick="startDeleteLog('${r.id}')">삭제</button></td>
    </tr>`;
  }).join('') : `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--ink-3)">이 날짜의 기록이 없습니다</td></tr>`;

  openModal(`
    <div class="modal-head">
      <div>
        <h3>STaRT 기록</h3>
        <p style="font-size:12.5px;color:var(--ink-3);margin-top:2px">${startState.viewDate} · 총 ${rows.length}명</p>
      </div>
      <button class="modal-x" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body">
      <div style="display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-bottom:14px">
        <input type="date" id="stDate" value="${startState.viewDate}" class="st-inp" style="height:36px">
        <button class="btn sm" id="stCsvBtn">📥 CSV 내려받기</button>
      </div>
      <table class="grid" style="width:100%">
        <thead><tr>
          <th>구분</th><th>이름</th><th>반</th><th>담임</th><th>시작</th><th>복귀</th><th>소요</th><th>결과</th><th></th>
        </tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`);

  const mb=document.getElementById('modalBox');
  if(mb){ mb.style.maxWidth='min(1080px,94vw)'; mb.style.width='min(1080px,94vw)'; }

  const d=el('stDate'); if(d) d.onchange=()=>{ startState.viewDate=d.value; startLoadSessions(startState.viewDate).then(()=>startOpenLogModal()); };
  const c=el('stCsvBtn'); if(c) c.onclick=startDownloadCSV;
}
 
function startInjectStyles(){
  const old3=document.getElementById('stV3Style'); if(old3) old3.remove();
  const old4=document.getElementById('stV4Style'); if(old4) old4.remove();
  if(document.getElementById('stV5Style')) return;
  const st=document.createElement('style'); st.id='stV5Style';
  st.textContent=`
    .st-columns{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .st-col{border-radius:14px;padding:12px}
    .st-col-exam{background:#F4F8FD;border:1px solid #D3E4F5}
    .st-col-outing{background:#F3FAF6;border:1px solid #C9E9DC}
    .st-col-head{display:flex;align-items:center;gap:8px;padding:2px 4px 12px;margin-bottom:12px;font-size:16px;font-weight:800;border-bottom:1px solid rgba(0,0,0,.06)}
    .st-col-exam .st-col-head{color:#0C447C}.st-col-exam .st-col-head i{color:#185FA5}
    .st-col-outing .st-col-head{color:#085041}.st-col-outing .st-col-head i{color:#0F6E56}
    .st-col-cnt{margin-left:auto;font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px}
    .st-col-exam .st-col-cnt{background:#E6F1FB;color:#185FA5}
    .st-col-outing .st-col-cnt{background:#E1F5EE;color:#0F6E56}
    .st-list{display:flex;flex-direction:column;gap:8px}
    .st-over-zone:not(:empty){margin-bottom:8px}
    .st-empty{text-align:center;color:var(--ink-3);font-size:13px;padding:24px 0}
    .st-row{display:flex;align-items:center;gap:12px;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:9px 12px}
    .st-row-info{flex:1;min-width:0}
    .st-row-name{font-size:16px;font-weight:700;color:var(--ink-1);display:flex;align-items:center;gap:6px}
    .st-row-badge{display:none;font-size:11px;font-weight:800;color:#fff;background:var(--neg);border-radius:5px;padding:1px 7px}
    .st-row-meta{font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .st-row-timer{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--pos);letter-spacing:-.5px;min-width:64px;text-align:right}
    .st-row-acts{display:flex;gap:6px;flex-shrink:0}
    .st-mini{height:34px;padding:0 14px;border:none;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;white-space:nowrap}
    .st-mini.ret{background:var(--brand);color:#fff}
    .st-mini.can{background:var(--surface-1);color:var(--ink-3);border:1px solid var(--line)}
    .st-row.over{background:#FCEEEE;border-color:var(--neg);animation:stFlash .9s infinite}
    .st-row.over .st-row-badge{display:inline-block}
    @keyframes stFlash{0%,100%{background:#FCEEEE}50%{background:#f7dede}}
    .st-inp{height:40px;padding:0 12px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--surface-2);font-size:15px}
    .st-modetog{display:inline-flex;background:var(--surface-2);border:1px solid var(--line);border-radius:var(--radius-sm);overflow:hidden;height:40px}
    .st-mode-btn{border:none;background:transparent;padding:0 16px;font-size:15px;font-weight:700;color:var(--ink-3);cursor:pointer;display:flex;align-items:center;gap:6px}
    .st-mode-btn.active{background:var(--brand);color:#fff}
    .wd-item.sel{background:var(--surface-1);outline:2px solid var(--brand);outline-offset:-2px}
    #stOverlay{position:fixed;inset:0;z-index:9999;background:#1a1416;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;animation:stOvIn .25s ease-out}
    @keyframes stOvIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
    #stOverlay::before{content:'';position:absolute;top:0;left:0;right:0;height:4px;background:#c0392b}
    .st-ov-tag{display:inline-flex;align-items:center;gap:8px;background:rgba(192,57,43,.15);border:1px solid rgba(192,57,43,.5);border-radius:999px;padding:7px 18px;margin-bottom:28px;font-size:14px;font-weight:500;color:#e8a0a0;letter-spacing:2px}
    .st-ov-names{display:flex;flex-direction:column;gap:14px;margin-bottom:28px}
    .st-ov-row{display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap}
    .st-ov-name{font-size:52px;font-weight:500;color:#fff;line-height:1;letter-spacing:-1px}
    .st-ov-over{font-size:15px;font-weight:500;color:#1a1416;background:#e74c3c;border-radius:8px;padding:5px 12px}
    .st-ov-sub{font-size:16px;color:rgba(255,255,255,.6);margin-bottom:32px}
    .st-ov-btn{background:#fff;color:#1a1416;border:none;border-radius:12px;font-size:17px;font-weight:500;padding:14px 48px;cursor:pointer}
    .st-ov-btn:hover{opacity:.9}
    @media(max-width:900px){.st-columns{grid-template-columns:1fr}}`;
  document.head.appendChild(st);
}
/* ============================================================================
   STaRT 전체 키보드 내비게이션 — 아래 3개를 app.js에서 찾아 교체 + 1개 추가
     · startBindUI      (교체)
     · startOnKeydown   (교체)
     · startSetMode     (교체)
     · startFocusStep   (추가 — 함수 밖 아무 데나)
   ----------------------------------------------------------------------------
   동작:
   ←→ : 상단 컨트롤 이동 (시험/외출 → 기본시간 → 이름 → 등록 → 소리 → 알림허용)
   ↑↓ : 시간 드롭다운 열기·선택 / 이름칸에서 자동완성 학생 선택
   Enter : 현재 위치 실행
   ============================================================================ */

/* 상단 컨트롤 이동 순서 */
function startFocusSteps(){
  // 실제 존재하는 것만 순서대로
  return ['stModeExam','stModeOuting','stMin','stInput','stAddBtn','stMuteBtn','stPermBtn']
    .map(id=>document.getElementById(id)).filter(Boolean);
}
function startFocusStep(dir){
  const steps=startFocusSteps();
  if(!steps.length) return;
  const active=document.activeElement;
  let idx=steps.indexOf(active);
  if(idx<0) idx = dir>0 ? -1 : 0;
  idx = Math.min(steps.length-1, Math.max(0, idx+dir));
  const t=steps[idx];
  if(t){ t.focus(); if(t.tagName==='INPUT'&&t.type!=='number') t.select && t.select(); }
}

function startSetMode(mode){
  startMode=mode;
  const tog=el('stModeTog'); if(!tog) return;
  tog.querySelectorAll('.st-mode-btn').forEach(b=> b.classList.toggle('active', b.dataset.mode===mode));
}

function startBindUI(){
  const input=el('stInput');
  input.addEventListener('input', startOnInput);

  // 모드 버튼에 id 부여 (키보드 이동 대상)
  const tog=el('stModeTog');
  const modeBtns=tog.querySelectorAll('.st-mode-btn');
  modeBtns.forEach(btn=>{
    btn.id = btn.dataset.mode==='exam' ? 'stModeExam' : 'stModeOuting';
    btn.tabIndex=0;
    btn.onclick=()=>{ startSetMode(btn.dataset.mode); btn.focus(); };
  });

  el('stAddBtn').onclick=()=>{
    const m=startFindStudents(input.value);
    if(m.length===1) startAdd(m[0]);
    else if(m.length>1){ startOnInput(); toast('여러 명 검색됨 — ↑↓로 선택'); }
    else toast('일치하는 학생이 없습니다','err');
  };
  el('stMuteBtn').onclick=()=>{ startState.muted=!startState.muted; el('stMuteBtn').textContent=startState.muted?'🔇':'🔊'; };
  el('stPermBtn').onclick=startAskPerm;
  el('stLogBtn').onclick=startOpenLogModal;

  // 전역 키다운 (상단 영역에서 ←→ 이동)
  document.addEventListener('keydown', startGlobalKey, true);
  input.addEventListener('keydown', startOnKeydown);
  document.addEventListener('click', startDocClick);
}

/* 상단 컨트롤 위에서 방향키 처리 (input은 startOnKeydown이 먼저 잡음) */
function startGlobalKey(e){
  if(!document.getElementById('stModeTog')) return;
  const active=document.activeElement;
  if(!startFocusSteps().includes(active)) return;
  if(active && active.id==='stInput') return;

  if(active.id==='stMin' && (e.key==='ArrowUp'||e.key==='ArrowDown')) return;

  if(e.key==='ArrowRight'){ e.preventDefault(); e.stopPropagation(); startFocusStep(1); return; }
  if(e.key==='ArrowLeft'){ e.preventDefault(); e.stopPropagation(); startFocusStep(-1); return; }

  if(e.key==='Enter'||e.key===' '){
    if(active.classList && active.classList.contains('st-mode-btn')){
      e.preventDefault(); startSetMode(active.dataset.mode); return;
    }
    if(active.tagName==='BUTTON'){ e.preventDefault(); active.click(); }
  }
}

/* 이름 입력칸 전용 키 처리 */
function startOnKeydown(e){
  const box=el('stAc');
  const open = box && box.style.display==='block' && startAcList.length>0;

  // 자동완성 목록이 떠 있으면 ↑↓ = 학생 선택
  if(e.key==='ArrowDown'){
    if(open){ e.preventDefault(); startAcSel=Math.min(startAcSel+1,startAcList.length-1); startUpdateAcSel(); }
    return;
  }
  if(e.key==='ArrowUp'){
    if(open){ e.preventDefault(); startAcSel=Math.max(startAcSel-1,0); startUpdateAcSel(); }
    return;
  }
  // ←→ = 칸 이동 (이름칸도 무조건 이동)
  if(e.key==='ArrowLeft'){ e.preventDefault(); if(box) box.style.display='none'; startFocusStep(-1); return; }
  if(e.key==='ArrowRight'){ e.preventDefault(); if(box) box.style.display='none'; startFocusStep(1); return; }

  if(e.key==='Enter'){
    e.preventDefault();
    if(open && startAcSel>=0){ startAdd(startAcList[startAcSel]); return; }
    const m=startFindStudents(el('stInput').value);
    if(m.length===1) startAdd(m[0]);
    else if(m.length>1) startOnInput();
    else toast('일치하는 학생이 없습니다','err');
    return;
  }
  if(e.key==='Escape'){ if(box) box.style.display='none'; }
}
/* ============================================================================
   CHESS / ACE 판정 — app.js 아무 데나(함수 밖) 붙여넣기
   반 이름(className)에서 레벨 코드를 뽑아 CHESS인지 ACE인지 판정.
   예: "[IS2]SU1/MWF/IS2/J" → 레벨 "IS" → CHESS
       "[LSA1]SP1/MWF/E"    → 레벨 "LSA" → CHESS
       "[A1]SU2/TTH"        → 레벨 "A"  → ACE
       "[HM2]..."           → 레벨 "HM" → ACE
   ============================================================================ */

/* CHESS 레벨 목록 (이 알파벳으로 시작하면 CHESS, 나머지는 ACE) */
/* ISB — 장안이 [ISB]FA1/매일반 으로 올리는 체스 반(IS 계열). 목록에 없어서 에이스로 읽혀 기간별 엑셀에 'ACE→CHESS 이동' 5명이 떴다(2026-12-14) */
const CHESS_LEVELS = ['IS','ISA','ISB','DSA','DSB','DSC','DSD','LSA','LSB','LSC','LSD','MSA','MSB'];

/* 반 이름에서 레벨 알파벳만 추출: "[LSA1]SP1/..." → "LSA" */
function levelAlphaOf(className){
  const m = String(className||'').match(/^\s*\[([A-Za-z]+)/);  // 대괄호 안 알파벳만 (숫자 앞까지)
  return m ? m[1].toUpperCase() : '';
}

/* CHESS 여부 판정 → true=CHESS, false=ACE */
function isChess(className){
  const alpha = levelAlphaOf(className);
  if(!alpha) return false;  // 레벨 못 읽으면 일단 ACE로
  return CHESS_LEVELS.includes(alpha);
}

/* 구분 라벨 반환: 'CHESS' | 'ACE' */
function chessAceOf(className){
  return isChess(className) ? 'CHESS' : 'ACE';
}

/* 레코드 배열을 받아 {chess, ace, total} 개수로 집계 */
function countChessAce(records){
  let chess=0, ace=0;
  records.forEach(r=>{
    if(isChess(r.className)) chess++; else ace++;
  });
  return { chess, ace, total: chess+ace };
}
