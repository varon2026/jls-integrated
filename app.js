/* ============================================================================
   JLS 통합 관리 시스템 — app.js (v1)
   · 데이터 레이어/인원계산은 기존 학사관리(app.js)에서 그대로 포팅 → 숫자 동일
   · 안전을 위해 v1은 "읽기 전용" (saveDB 없음 — 원본 데이터 절대 안 건드림)
   ============================================================================ */
const SUPABASE_URL = 'https://hplndiuoohantbalixwu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xO8KB46SzMx8KeuEE-OVSw_su22mv9X';
let sb = null;
const $ = (id)=>document.getElementById(id);
const esc = (s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n)=> (n==null?'·':n.toLocaleString());

/* ---------- 학기 계산 (기존 포팅) ---------- */
const SEASONS = [
  { key:'winter', label:'겨울', months:[12,1,2] },
  { key:'spring', label:'봄',   months:[3,4,5] },
  { key:'summer', label:'여름', months:[6,7,8] },
  { key:'fall',   label:'가을', months:[9,10,11] },
];
function seasonOfMonth(m){ return SEASONS.find(s=> s.months.includes(m)); }
function winterAwareName(year, season){
  if(season.key==='winter'){ const yy=String(year).slice(2), ny=String(year+1).slice(2); return `${yy}-${ny} ${season.label}학기`; }
  return `${year}년 ${season.label}학기`;
}
function semesterOfDate(d){
  let year=d.getFullYear(); const month=d.getMonth()+1; const season=seasonOfMonth(month);
  if(season.key==='winter' && (month===1||month===2)) year-=1;
  return { id:`sem_${year}_${season.key}`, name:winterAwareName(year,season), year, key:season.key };
}
function currentSemester(){ return semesterOfDate(new Date()); }
function semRank(id){ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return 0; const o={spring:0,summer:1,fall:2,winter:3}; return parseInt(m[1],10)*10+(o[m[2]]||0); }
function semNameFromId(id){ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return id; const year=+m[1]; const season=SEASONS.find(s=>s.key===m[2]); if(!season) return id; return winterAwareName(year,season); }
/* 드롭다운용 학기 목록 — 학기테이블 + 데이터(레코드)에 등장한 학기 + 현재학기 전부 합침 */
function allSemesters(){
  const map=new Map();
  (db.semesters||[]).forEach(s=>map.set(s.id, s.name));
  (db.semesterRecords||[]).forEach(r=>{ if(r.semesterId && !map.has(r.semesterId)) map.set(r.semesterId, semNameFromId(r.semesterId)); });
  const cur=currentSemester(); if(!map.has(cur.id)) map.set(cur.id, cur.name);
  return [...map.entries()].map(([id,name])=>({id,name})).sort((a,b)=>semRank(b.id)-semRank(a.id));
}
function semName(id){ const s=(db.semesters||[]).find(x=>x.id===id); return s?s.name:semNameFromId(id); }
/* 다음 학기 id 계산 (spring→summer→fall→winter→다음해 spring) */
function nextSemId(fromId){
  const m=String(fromId||currentSemester().id).match(/sem_(\d+)_(\w+)/); if(!m) return currentSemester().id;
  let year=+m[1]; const order=['spring','summer','fall','winter']; let idx=order.indexOf(m[2]);
  idx++; if(idx>3){ idx=0; year++; }
  return `sem_${year}_${order[idx]}`;
}
/* 다음학기 대기용 학기 선택지 — 현재 다음 학기부터 4개 */
function waitSemList(){
  const out=[]; let id=currentSemester().id;
  for(let i=0;i<4;i++){ id=nextSemId(id); out.push({id, name:semNameFromId(id)}); }
  return out;
}

/* ---------- 예약(레벨테스트) 기준 학기 ----------
   대기 학기는 '오늘'이 아니라 '시험 본 날'을 기준으로 계산해야 한다.
   8월(여름학기)에 시험 본 학생을 9월에 다음학기 대기로 잡으면,
   오늘 기준으로는 현재학기가 가을이라 다음 학기가 겨울이 돼버렸다. */
function resSemIdOf(r){
  const m = String((r && r.reserved_date) || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(!m) return currentSemester().id;
  return semesterOfDate(new Date(+m[1], +m[2]-1, +m[3])).id;
}
function resNextSemId(r){ return nextSemId(resSemIdOf(r)); }
/* 그 예약 기준 대기 학기 선택지 (이미 저장된 학기가 밖에 있으면 앞에 끼워 넣는다)
   ★ 맨 앞은 '시험 본 학기' 자신이다.
     9월(가을)에 시험 보고 10월에 들어오기로 한 학생처럼, 같은 학기 안에서
     다음 달에 오는 경우가 있다. 예전엔 다음 학기부터만 고를 수 있어서
     이런 학생을 어쩔 수 없이 '등록완료'로 찍었고, 그 학기 명단에는 아무것도
     안 생기니 어드민 전형 현황에서 영영 '명단 누락'으로 떴다. */
function waitSemListFor(r){
  let id=resSemIdOf(r);
  const out=[{id, name:semNameFromId(id), same:true}];
  for(let i=0;i<4;i++){ id=nextSemId(id); out.push({id, name:semNameFromId(id)}); }
  const cur = r && r.wait_semester;
  if(cur && !out.some(x=>x.id===cur)) out.unshift({id:cur, name:semNameFromId(cur)});
  return out;
}
/* 같은 학기 대기는 '다음 달 입학'이라는 걸 글자로 알려준다 */
function waitSemOptLabel(x){ return x.same ? (x.name+' (같은 학기 · 다음 달 입학)') : x.name; }

/* ---------- 데이터 레이어 (기존 포팅, 읽기 전용) ---------- */
const TABLES = [
  { key:'branches', table:'branches', fromRow:r=>({id:r.id,name:r.name}) },
  { key:'users', table:'users', fromRow:r=>({id:r.id,username:r.username,password:r.password,role:r.role,branchId:r.branch_id,teacherName:r.teacher_name,isManager:!!r.is_manager,menus:r.menus,title:r.title||null,active:r.active!==false,canManage:!!r.can_manage,canEdit:!!r.can_edit||r.title==='team'}) },   /* 팀장은 항상 수정 가능 — 예전에 뷰어로 만든 팀장 계정도 DB를 안 고치고 바로 풀린다 */
  { key:'semesters', table:'semesters', fromRow:r=>({id:r.id,name:r.name}) },
  { key:'students', table:'students', fromRow:r=>({id:r.id,code:r.code,name:r.name,school:r.school,grade:r.grade,parentPhone:r.parent_phone||''}) },
  { key:'semesterRecords', table:'semester_records', fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,className:r.class_name,classLabel:r.class_label,teacher:r.teacher,targetType:r.target_type,status:r.status,origin:r.origin,enrollDate:r.enroll_date,withdrawDate:r.withdraw_date,transfer:!!r.transfer,transferIn:!!r.transfer_in,transferTo:r.transfer_to,kind:r.kind||'regular',grade:r.grade||'',withdrawReason:r.withdraw_reason||'',withdrawMemo:r.withdraw_memo||''}) },
  { key:'studentMovements', table:'student_movements', fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,type:r.type,date:r.date,memo:r.memo}) },
  { key:'counselingHistories', table:'counseling_histories', fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,date:r.date,type:r.type,content:r.content,counselor:r.counselor,batchId:r.batch_id,mistag:!!r.mistag}) },
  { key:'mcExemptions', table:'mc_exemptions', fromRow:r=>({id:r.id,studentId:r.student_id,branchId:r.branch_id,semesterId:r.semester_id,stage:r.stage}) },
];
/* 회원코드 비교는 대소문자·공백을 무시한다 — 'u003263611' 과 'U003263611 ' 이 다른 학생으로 만들어져 같은 사람이 둘이 됐다.
   (통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 함수가 있다) */
function codeKey(v){ return String(v==null?'':v).replace(/\s/g,'').toUpperCase(); }
let db = null;
function initSupabase(){ if(sb) return sb; sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY); return sb; }
async function loadDB(){
  initSupabase(); db = { branches:[],users:[],semesters:[],students:[],semesterRecords:[],studentMovements:[] };
  const PAGE=1000;
  /* 표 8개를 하나씩 순서대로 받으면 대기 시간이 전부 더해진다 — 동시에 받고 다 올 때까지 기다린다.
     (한 표 안의 1000줄씩 끊어 받기는 몇 번째 쪽이 마지막인지 모르니 순서대로 둔다) */
  await Promise.all(TABLES.map(async t=>{
    let all=[], from=0;
    while(true){
      const { data, error } = await sb.from(t.table).select('*').range(from, from+PAGE-1);
      if(error){ console.error('load fail', t.table, error); throw error; }
      const chunk=data||[]; all=all.concat(chunk);
      if(chunk.length<PAGE) break; from+=PAGE;
    }
    if(t.key==='students') STUDENT_PHONE_COL = all.length>0 && Object.prototype.hasOwnProperty.call(all[0],'parent_phone');
    db[t.key]=all.map(t.fromRow);
  }));
  markGapLeavers(db);
}
let STUDENT_PHONE_COL = false;   // students 표에 parent_phone 칸이 있는지 (sql/student_parent_phone.sql)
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


/* ---------- 인원 계산 (기존 monthlyClosing 포팅) ---------- */
const monthOfDate=(s)=>{const m=String(s||'').match(/\d{4}-(\d{1,2})-\d{1,2}/)||String(s||'').match(/\d{4}\.(\d{1,2})/);return m?parseInt(m[1],10):null;};
const dayOfDate=(s)=>{const m=String(s||'').match(/\d{4}-\d{1,2}-(\d{1,2})/);return m?parseInt(m[1],10):null;};
/* 학기는 첫 달 1일이 아니라 '전달 말일'에 시작하기도 한다(2026 겨울학기는 11/30 시작). 그날 입학한 학생의 입학일이 11월로 찍혀
   겨울 학기의 어느 달(12·1·2월)에도 안 걸려, 전형현황은 '입학일 오류'로 띄우고 인원마감표 신규에서는 아예 사라졌다.
   그래서 학기 첫 달의 바로 전달 25일 이후 입학은 첫 달 입학으로 센다(저장된 날짜는 그대로 둔다 — MC_GRACE_DAY 와 같은 방식).
   통합관리 app.js 와 학사관리 inwon-app/app.js 에 같은 규칙이 있다. */
function semFirstMonthOf(semId){ const m=String(semId||'').match(/_(spring|summer|fall|winter)$/); return m?({spring:3,summer:6,fall:9,winter:12})[m[1]]:null; }
function enrollMonth(rec){
  if(!rec.enrollDate) return null;
  const mo=monthOfDate(rec.enrollDate); if(mo==null) return null;
  const first=semFirstMonthOf(rec.semesterId);
  const ym=String(rec.enrollDate).match(/(\d{4})/), lastDay=ym?new Date(+ym[1],mo,0).getDate():31;
  if(first && mo===(first===1?12:first-1) && (dayOfDate(rec.enrollDate)||0)>=lastDay-6) return first;   // 마지막 7일 — 학사관리 semesterOfDate 와 같은 기준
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
function withdrawMonth(rec){
  if(rec.gapLeft){ const f=semFirstMonthOf(rec.semesterId); if(f) return ((f-1+2)%12)+1; }   // 학기 끝난 뒤 나간 학생 → 그 학기 마지막 달 (markGapLeavers)
  let d=rec.withdrawDate;
  if(!d){ const mv=db.studentMovements.find(m=>m.studentId===rec.studentId&&m.branchId===rec.branchId&&m.semesterId===rec.semesterId&&m.type==='withdraw'); d=mv&&mv.date; }
  return d?monthOfDate(d):null;
}
function semesterMonths(semId){
  const name=semName(semId)||'';
  if(name.includes('겨울')) return [12,1,2];
  if(name.includes('봄')) return [3,4,5];
  if(name.includes('여름')) return [6,7,8];
  if(name.includes('가을')) return [9,10,11];
  return [1,2,3];
}
function recordsOf(branchId, semId){ return db.semesterRecords.filter(r=>r.branchId===branchId&&r.semesterId===semId&&(r.kind||'regular')!=='exam'); }
function activeRecordsOf(branchId, semId){ return recordsOf(branchId,semId).filter(r=>r.status==='active'); }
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

/* 월별 마감 계산 — 신입/전입/퇴원/전출/월말/퇴원율 (분원 단위) */
function monthlyClosing(recs, months){
  const startOfSem = recs.filter(r=> enrollMonth(r)==null).length;
  let carry=0; const cells=[];
  months.forEach((m, idx)=>{
    let monthStart = idx===0 ? startOfSem : carry;
    const newThis = recs.filter(r=> enrollMonth(r)===m && !r.transferIn).length;
    const tiThis  = recs.filter(r=> enrollMonth(r)===m && r.transferIn).length;
    const wdThis  = recs.filter(r=> withdrawMonth(r)===m && !r.transfer).length;
    const trThis  = recs.filter(r=> withdrawMonth(r)===m && r.transfer).length;
    const baseNew = monthStart + newThis + tiThis;
    const rate = wdRatePct(wdThis, baseNew);
    const monthEnd = baseNew - wdThis - trThis;
    cells.push({ month:m, monthStart, newThis, transferIn:tiThis, withdraw:wdThis, transfer:trThis, monthEnd, rate });
    carry = monthEnd;
  });
  const sum=(k)=>cells.reduce((a,c)=>a+c[k],0);
  /* 학기 퇴원율은 월별 퇴원율의 평균이 아니라 누적으로 낸다 (위 설명 참고).
     분모 = 학기초 인원 + 학기 중 들어온 신규·전입 = 그 학기에 데리고 있던 전체 */
  const firstStart = cells.length ? cells[0].monthStart : 0;
  const avgRate = wdRatePct(sum('withdraw'), firstStart + sum('newThis') + sum('transferIn'));
  return { cells, totNew:sum('newThis'), totTransferIn:sum('transferIn'), totWithdraw:sum('withdraw'), totTransfer:sum('transfer'), avgRate };
}

/* ---------- 세션 ---------- */
const SKEY='jls_int_session';
let session=null;
function loadSession(){ try{session=JSON.parse(sessionStorage.getItem(SKEY));}catch(e){session=null;} }
function setSession(s){ session=s; sessionStorage.setItem(SKEY,JSON.stringify(s)); }
function clearSession(){ session=null; sessionStorage.removeItem(SKEY); }

/* ---------- 로그인 · 비밀번호 (확인은 전부 서버에서) ----------
   users 표에서 비밀번호를 걷어냈기 때문에 브라우저로는 비밀번호가 내려오지 않는다.
   sql/auth_stage1.sql 을 아직 안 돌린 상태면 RPC가 없으므로 예전 방식으로 자동 폴백한다.
   → 코드를 먼저 올리고 SQL을 나중에 돌려도, 그 반대로 해도 로그인이 끊기지 않는다. */
let _actorPw = null;                      // 이번 탭에서만 기억. 어디에도 저장하지 않는다
function forgetActorPw(){ _actorPw = null; }
function rpcMissing(e){
  const m = String((e && (e.message || e.hint)) || '');
  return (e && e.code === 'PGRST202') || /Could not find the function|schema cache|does not exist/i.test(m);
}
/* users 표에 아직 password 칼럼이 남아 있는지 (2단계 SQL 전이면 true) */
function pwColumnExists(){ return (((db && db.users) || []).some(u => u.password !== undefined)); }
/* 맞으면 users 행(비밀번호 없음), 틀리면 null. RPC가 없으면 'legacy' 를 던진다 */
async function authCheck(login, pw){
  initSupabase();
  const { data, error } = await sb.rpc('jls_login', { p_login: login, p_password: pw });
  if(error){ if(rpcMissing(error)) throw 'legacy'; throw error; }
  return data || null;
}
/* 남의 비밀번호를 바꿀 때 쓰는 본인 확인 */
async function actorPw(){
  if(_actorPw) return _actorPw;
  const p = prompt('본인 확인 — 로그인 비밀번호를 입력하세요:');
  if(p == null || !p) return null;
  _actorPw = p; return p;
}
/* 비밀번호 지정 — 성공 true / 사용자가 본인확인을 취소하면 null */
async function setUserPwSafe(targetId, newPw){
  initSupabase();
  try{
    const me = curUser();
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

/* ---------- 권한 모델 ---------- */
/* ---------- 라인 아이콘 (차분한 SVG) ---------- */
const _sv=(p,s)=>`<svg viewBox="0 0 24 24" width="${s||19}" height="${s||19}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC={
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  wonmu:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  chongmu:'<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  insa:'<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  unyoung:'<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h14a1 1 0 0 1 1 1v3"/><path d="M3 5v14a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3"/><path d="M18 12a2 2 0 0 0 0 4h3v-4Z"/>',
  perm:'<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  hak:'<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  clip:'<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
};
const icon=(k,s)=>_sv(IC[k]||'', s);
const MODULES=[
  {key:'dashboard', ic:'dashboard', name:'대시보드', sub:'인원현황·마감', items:[['인원 마감',''],['분원 현황','']]},
  {key:'wonmu', ic:'wonmu', name:'신규', sub:'원생·상담·레벨테스트', items:[['신규예약',''],['레벨테스트',''],['상담관리',''],['원생현황',''],['등록/퇴원율',''],['대시보드','']]},
  {key:'chongmu', ic:'chongmu', name:'총무', sub:'교재·청소·소모품·A/S', items:[['교재재고',''],['청소업체',''],['소모품',''],['A/S 관리','']]},
  {key:'insa', ic:'insa', name:'인사·서류', sub:'입퇴사·교육청·서류', items:[['입·퇴사',''],['교육청 신고',''],['서류보관',''],['자격/안전교육','']]},
  {key:'unyoung', ic:'unyoung', name:'운영비', sub:'수입·지출·예산·결산', items:[['수입/지출',''],['예산관리',''],['결산',''],['정산','']]},
];
// 역할별 기본 프리셋 (모듈 단위 레벨 0안보임/1보기/2수정/3삭제)
const ROLE_PRESET={
  admin:   {dashboard:3,wonmu:3,chongmu:3,insa:3,unyoung:3,perm:3},
  branch:  {dashboard:3,wonmu:3,chongmu:3,insa:3,unyoung:2,perm:0},
  teacher: {dashboard:1,wonmu:3,chongmu:0,insa:0,unyoung:0,perm:0},
  assistant:{dashboard:1,wonmu:2,chongmu:0,insa:0,unyoung:0,perm:0},
};
const PKEY='jls_int_perms';
function loadPerms(){ try{return JSON.parse(localStorage.getItem(PKEY))||{};}catch(e){return {};} }
function savePerms(p){ localStorage.setItem(PKEY,JSON.stringify(p)); }
// 특정 역할의 모듈 레벨 (개별 저장 없으면 프리셋)
function permOf(role){ const saved=loadPerms(); return saved[role] || ROLE_PRESET[role] || ROLE_PRESET.teacher; }
/* ===== 계정별 메뉴 권한 (users.is_manager / users.menus) ===== */
const ALL_MENUS=['dashboard','leveltest','inwon','grading','award','chongmu','insa','unyoung'];
const MENU_LABEL={dashboard:'대시보드',leveltest:'레벨테스트',inwon:'인원현황','inwon.roster':'신규·퇴원명단','inwon.closing':'인원마감표','inwon.students':'학생관리','inwon.segments':'세그먼트공지','inwon.accounts':'계정관리','inwon.data':'데이터관리','inwon.retest':'미통과 관리','inwon.retestup':'성적 올리기',grading:'시험채점',award:'시상관리',chongmu:'교재관리',insa:'인사',unyoung:'운영비'};
/* ===== 직급(title) & 권한 프리셋 (계정 시스템 v2) ===== */
// 메뉴 트리(계층): 대시보드 / 원무(레벨테스트) / 학사관리[인원현황(6세부)·시상관리] / 시험(시험채점) / 총무[교재관리·운영비] / 인사
// 원무·총무는 k 없는 '묶음'(권한 아님, 접기/펴기만). 실제 권한은 그 밑 항목들.
const MENU_TREE=[
  {k:'dashboard',label:'대시보드'},
  {k:'leveltest',label:'신규 · 레벨테스트'},   // 항목이 하나뿐인 묶음은 칩 하나로 바로 체크(한 번 더 안 눌러도 되게)
  {label:'학사관리',sub:[
    {k:'inwon',label:'인원현황',sub:[
      {k:'inwon.roster',  label:'신규·퇴원명단'},
      {k:'inwon.closing', label:'인원마감표'},
      {k:'inwon.students',label:'학생관리'},
      {k:'inwon.segments',label:'세그먼트공지'},
      {k:'inwon.data',    label:'데이터관리'},
      /* 미통과 관리는 서수원·장안분원만 쓴다(학사관리의 RETEST_BRANCH_NAMES). 그 외
         분원 계정에 체크해 둬도 학사관리 쪽에서 분원 이름으로 한 번 더 막으므로
         메뉴가 뜨지 않는다. */
      {k:'inwon.retest',  label:'미통과 관리'},
      {k:'inwon.retestup',label:'성적 올리기'},
    ]},
    {k:'award',label:'시상관리'},
  ]},
  {k:'grading',label:'시험 · 시험채점'},
  {label:'총무',sub:[
    {k:'chongmu',label:'교재관리'},
    {k:'unyoung',label:'운영비'},
  ]},
  {k:'insa',label:'인사'},
];
const INWON_SUBS=['inwon.roster','inwon.closing','inwon.students','inwon.segments','inwon.data','inwon.retest','inwon.retestup'];
const VIEW_ALL=['dashboard','leveltest','inwon',...INWON_SUBS,'grading','award','chongmu','insa','unyoung'];
// 직급 목록 (tier: hq본사/branch분원/teacher담임)
const TITLES=[
  {k:'branch_acct', label:'분원관리자',      tier:'branch',  edit:true,  manage:true},
  {k:'admin',       label:'본사관리자',      tier:'hq',      edit:false, manage:true},   // 데이터는 뷰어 + 계정관리 가능
  {k:'hq_staff',    label:'본사직원',        tier:'hq',      edit:false, manage:false},
  {k:'admin_staff', label:'행정직원',        tier:'branch',  edit:true,  manage:true},
  {k:'counsel_head',label:'상담실장',        tier:'branch',  edit:true,  manage:true},
  {k:'bm',          label:'원장/부원장(BM)', tier:'branch',  edit:false, manage:false, editToggle:true},
  {k:'daeri',       label:'대리',            tier:'branch',  edit:true,  manage:false},
  {k:'team',        label:'팀장',            tier:'branch',  edit:true,  manage:false},   // 대리와 같게: 명단 수정 가능, 계정관리는 불가. 예전엔 '수정 권한' 체크를 안 하면 뷰어로 만들어져 홈페이지를 못 고쳤다
  {k:'junior',      label:'주임',            tier:'branch',  edit:false, manage:false, editToggle:true},
  {k:'gwajang',     label:'과장',            tier:'branch',  edit:false, manage:false, editToggle:true},
  {k:'teacher',     label:'담임',            tier:'teacher', edit:false, manage:false, teacherView:true},
  /* 조교 — 스타트실·미통과 관리용. 학사관리에서 role 'assistant' 로 읽힌다 */
  {k:'assistant',   label:'조교',            tier:'branch',  edit:true,  manage:false},
  /* 행정직원(분원 일반 직원) — 분원 행정 업무 보조. 본사가 만드는 '행정직원'(admin_staff, 계정관리 가능)과 이름은 같지만 다른 직급이다. 권한은 대리와 같게(명단 수정 가능, 계정관리는 불가). 2026-11-09 운영자 요청, 전 분원 공통 */
  {k:'admin_support',label:'행정직원',        tier:'branch',  edit:true,  manage:false},
];
// 계정관리 컨텍스트별 만들 수 있는 직급
const HQ_TITLES=['branch_acct','admin','hq_staff','admin_staff','counsel_head']; // 본사(admin)가 만드는 것
const BR_TITLES=['teacher','assistant','daeri','team','junior','gwajang','bm','counsel_head','admin_support'];// 분원(행정직원)이 만드는 것
const TITLE_MAP={}; TITLES.forEach(t=>TITLE_MAP[t.k]=t);
// 직급 → 기본 메뉴 프리셋 (담임=자기반 인원+시험채점 / 그 외=전체 뷰, 행정직원이 세부 조정)
function titlePresetMenus(tk){
  if(tk==='teacher')   return ['inwon','grading','award'];
  /* 조교는 미통과 관리와 성적 올리기만 — 나머지 명단은 볼 일이 없다 */
  if(tk==='assistant') return ['inwon','inwon.retest','inwon.retestup'];
  return VIEW_ALL.slice();
}
// 현재 로그인 계정의 능력치 (하위호환: 기존 isManager도 인정)
function curCanManage(){ const u=curUser(); return !!(u.canManage||u.isManager); }
function curCanEdit(){ const u=curUser(); return !!(u.canEdit||u.isManager); }
function curIsActive(){ const u=curUser(); return u.active!==false; }
function uid(p){ return (p||'id')+'_'+Math.random().toString(36).slice(2,9); }
function curUser(){ return ((db&&db.users)||[]).find(u=>u.id===session.userId) || {}; }
function isManagerUser(){ return !!curUser().isManager; }
/* 시상관리는 분원관리자(role='branch')에게 자동으로 열어준다 — 계정마다 메뉴를 따로 저장해 둔
   계정은 새로 생긴 메뉴가 목록에 없어서 카드가 안 보였고, 하나하나 체크해 줘야 했다. */
function userMenus(){
  const m=baseUserMenus();
  return (session && session.role==='branch' && !m.includes('award')) ? m.concat('award') : m;
}
function baseUserMenus(){
  const u=curUser();
  if(u.isManager) return ALL_MENUS.slice();
  if(u.menus){ try{ const a=JSON.parse(u.menus); if(Array.isArray(a)) return a; }catch(e){} }
  // 명시 menus 없으면 기존 역할 프리셋에서 유도(하위호환)
  const p=ROLE_PRESET[session.role]||ROLE_PRESET.teacher; const out=[];
  if((p.dashboard||0)>0) out.push('dashboard');
  if((p.wonmu||0)>0) out.push('leveltest','inwon','grading','award');
  if((p.chongmu||0)>0) out.push('chongmu');
  if((p.insa||0)>0) out.push('insa');
  if((p.unyoung||0)>0) out.push('unyoung');
  return out;
}
function hasMenu(k){ return userMenus().includes(k); }
/* 예전엔 '원무' 하나에 레벨테스트·인원현황·시험채점·시상관리·안내 자료가 전부 들어 있어 정신이 없었다.
   사이드바를 세 묶음(신규 / 학사관리 / 시험)으로 나눈다('신규'는 예전 '원무' 이름). 화면(state.view)은 그대로 'wonmu' 하나이고
   어느 묶음인지만 wonmuState.group 으로 들고 있다 — 그래야 기존 화면들(레벨테스트·인원현황·시상관리…)을 안 건드린다.
   메뉴 권한 키(leveltest·inwon·grading·award)는 그대로라 계정에 저장된 권한도 그대로 유지된다. */
const WONMU_GROUPS=[
  {g:'wonmu', name:'신규',     ic:'wonmu', desc:'레벨테스트 · 신입생 안내'},   // 예전 이름은 '원무' — 뜻이 넓어 헷갈린다고 '신규'로 바꿨다(내부 키 wonmu 는 그대로)
  {g:'hak',   name:'학사관리', ic:'hak',   desc:'인원현황 · 시상관리 · 교재리스트 · 실라버스 · 진급 OT 안내'},
  {g:'exam',  name:'시험',     ic:'clip',  desc:'시험채점 · 초등5 ACE 진급시험'},
];
const WONMU_GROUP_OF={leveltest:'wonmu',booking:'wonmu',inwon:'hak',award:'hak',textbook:'hak',syllabus:'hak',ace5:'exam',exam:'exam'};
function wGroup(){ return wonmuState.group||'wonmu'; }
function gInfo(g){ return WONMU_GROUPS.find(x=>x.g===(g||wGroup()))||WONMU_GROUPS[0]; }
/* 예전 '원무' 화면에 들어올 수 있던 조건(레벨테스트·인원현황·시험채점 중 하나). 묶음을 나눠도 이 문턱은 그대로 둔다 —
   안 그러면 총무 권한만 있는 분원 계정(자동으로 시상관리가 열리는 계정)에게 시상관리·신입생 안내가 새로 열린다. */
/* 진급 OT 안내를 볼 수 있는 사람: 엄윤경 계정 + 전 분원 관리자·직원·본사.
   수정은 여기와 상관없이 ot-app 안에서 엄윤경 계정만 한다. 다른 분원에 열 때는 아래 분원 이름 판정만 바꾸면 된다. */
function otVisible(){
  if(!session) return false;
  if(session.username==='엄윤경') return true;
  /* 이제 전 분원 관리자·직원(branch·assistant)과 본사(보기만)에게 열린다. 담임은 안 보인다. 분원 관리자는 자기 분원 몫을 고칠 수 있다(ot-app 안에서 판정). */
  return session.role==='branch' || session.role==='assistant' || session.role==='admin';
}
function wonmuEntry(){ return hasMenu('leveltest') || hasMenu('inwon') || hasMenu('grading'); }
function groupVisible(g){
  if(!wonmuEntry()) return false;
  if(g==='wonmu') return hasMenu('leveltest') || session.role==='branch' || session.role==='admin';   // 신입생 안내 카드는 분원·본사 관리자에게 열려 있다
  if(g==='hak')   return hasMenu('inwon') || hasMenu('award') || otVisible();
  if(g==='exam')  return hasMenu('grading');
  return false;
}
function firstWonmuGroup(){ const x=WONMU_GROUPS.find(y=>groupVisible(y.g)); return x?x.g:'wonmu'; }
function navGroup(g){ wonmuState.group=g; wonmuState.view='hub'; state.view='wonmu'; buildSidebar(); render(); window.scrollTo(0,0); }
function canModule(moduleKey){
  if(moduleKey==='perm'||moduleKey==='accounts') return curCanManage();
  if(moduleKey==='wonmu') return WONMU_GROUPS.some(x=>groupVisible(x.g));
  if(moduleKey==='chongmu') return hasMenu('chongmu')||hasMenu('unyoung');  // 운영비가 총무 안으로 흡수됨
  return hasMenu(moduleKey);
}
function firstView(){
  if(hasMenu('dashboard')) return 'dashboard';
  if(canModule('wonmu')) return 'wonmu';
  for(const m of MODULES){ if(m.key!=='dashboard'&&m.key!=='wonmu'&&canModule(m.key)) return m.key; }
  return curCanManage()?'accounts':'dashboard';
}

/* ---------- UI: 로그인 ---------- */
function showLogin(){ $('appView').classList.add('hide'); $('loginView').classList.remove('hide'); }
async function doLogin(){
  const u=$('loginId').value.trim(), p=$('loginPw').value;
  if(!u||!p){ $('loginErr').textContent='아이디와 비밀번호를 입력하세요.'; return; }
  const btn=$('loginBtn'); if(btn){ btn.disabled=true; btn.textContent='확인 중…'; }
  const done=()=>{ if(btn){ btn.disabled=false; btn.textContent='로그인'; } };
  $('loginErr').textContent='';
  let row=null;
  try{
    row = await authCheck(u,p);
  }catch(e){
    if(e==='legacy'){
      /* sql/auth_stage1.sql 을 아직 안 돌린 상태 — 예전 방식으로 확인 */
      try{ if(!db) await loadDB(); }
      catch(err){ done(); $('loginErr').textContent='서버 연결에 실패했습니다.'; return; }
      const f=(db.users||[]).find(x=>x.username===u && x.password!=null && x.password===p);
      row = f ? {id:f.id,username:f.username,role:f.role,branch_id:f.branchId,teacher_name:f.teacherName} : null;
    }else{
      done(); $('loginErr').textContent=(e&&e.message)||'로그인에 실패했습니다.'; return;
    }
  }
  if(!row){ done(); $('loginErr').textContent='아이디 또는 비밀번호가 올바르지 않습니다.'; return; }
  try{ if(!db) await loadDB(); }
  catch(e){ done(); $('loginErr').textContent='데이터를 불러오지 못했습니다. 잠시 후 다시 시도하세요.'; return; }
  done();
  _actorPw = p;
  setSession({userId:row.id,username:row.username,role:row.role,branchId:row.branch_id,teacherName:row.teacher_name||null});
  $('loginErr').textContent=''; $('loginPw').value='';
  enterApp();
}
function logout(){ forgetActorPw(); clearSession(); location.hash=''; showLogin(); }

/* ---------- UI: 앱 진입 ---------- */
let state={ semId:null, view:'dashboard', dashMonthIdx:null, ltY:null, ltM:null };
function enterApp(){
  $('loginView').classList.add('hide'); $('appView').classList.remove('hide');
  // 학기 셀렉트
  const cur=currentSemester();
  const sems=allSemesters();
  state.semId = sems.some(s=>s.id===cur.id)?cur.id:(sems[0]?sems[0].id:null);
  $('semSelect').innerHTML=sems.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('semSelect').value=state.semId;
  $('semSelect').onchange=()=>{ setSemester($('semSelect').value); };
  buildOpBranchPick();
  // 유저 표시
  const roleLabel={admin:'본사 · 관리자',branch:'분원 · 관리자',teacher:'선생님',assistant:'보조'}[session.role]||session.role;
  $('sbAvatar').textContent=(session.teacherName||session.username||'U').slice(0,1);
  $('sbUserName').textContent=session.teacherName||session.username;
  $('sbUserRole').textContent=roleLabel;
  const br=db.branches.find(b=>b.id===session.branchId);
  $('sbScope').textContent = session.role==='admin' ? '통합관리 · 전체' : ('통합관리 · '+(br?br.name:'분원'));
  // 담임: 통합 셸 없이 인원현황(담임 화면)으로 바로 — 학원 전체 인원 같은 건 안 보여줌
  /* 담임·조교는 통합관리에서 볼 게 없다 — 바로 학사관리(인원현황)로 보낸다 */
  if(session.role==='teacher'||session.role==='assistant'){ state.view='wonmu'; wonmuState.group='hak'; wonmuState.view='inwon'; render(); return; }
  state.view = firstView();
  wonmuState.view = 'hub';   // 원무 내부 상태도 초기화 (다음에 원무 들어가면 첫 화면부터)
  wonmuState.group = firstWonmuGroup();
  buildSidebar();
  render();
  sibPopupMaybe();
}
/* ===== 12월 IMS 형제할인 안내 팝업 (분원 관리자) =====
   11월 23일(원래 겨울학기 시작일 11/30 이었으나 앞당김)부터 12월 말까지, 분원 관리자·본사 계정이 로그인하면 띄운다.
   · 형제할인 기간을 '내년 12월'로 바꾸고, 중등3(졸업) 학생의 형제 할인은 11월까지로 바꾸라는 안내.
   · [나중에 하기] = 이번에만 닫음(다음 로그인 때 다시 뜸). [그만 보기] = 올해는 다음 로그인부터 안 뜸.
   · '그만 보기'는 이 브라우저(localStorage)에 계정별로 기억한다 — 다른 컴퓨터에서는 다시 뜰 수 있다. 해가 바뀌면 다시 뜬다.
   · 담임·조교에게는 안 띄운다. 본사(admin)에게는 띄운다(운영자 요청 — 분원이 했는지 챙기려고). */
/* 시작일: 원래 겨울학기 시작(11/30)부터였는데, 운영자가 '지금부터 보이게' 요청해서 11/23 로 앞당겼다(2026-11-23). */
const SIB_START_DAY=23;
function sibPopupActive(d){ const m=d.getMonth()+1, day=d.getDate(); return (m===11 && day>=SIB_START_DAY) || m===12; }
/* 이번 학기(와 12월엔 직전 학기) 정규반 재원생 중 중등3 — 졸업하는 학생이라 그 형제의 IMS 형제할인을 11월까지로 바꿔야 한다.
   형제 관계는 시스템에 없어서 학생만 보여 주고, 형제는 IMS에서 찾아야 한다. 본사는 전 분원, 분원 관리자는 자기 분원만. */
function sibGrad3(){
  const cur=currentSemester().id, sems=[cur];
  if(new Date().getMonth()===11){ const m=String(cur).match(/sem_(\d+)_(\w+)/); if(m){ const order=['spring','summer','fall','winter']; let y=+m[1], k=order.indexOf(m[2])-1; if(k<0){k=3;y--;} sems.push('sem_'+y+'_'+order[k]); } }
  const seen=new Set(), out=[];
  (db.semesterRecords||[]).forEach(r=>{
    if(sems.indexOf(r.semesterId)<0 || (r.kind||'regular')==='exam' || r.status!=='active') return;
    if(session.role!=='admin' && r.branchId!==session.branchId) return;
    const st=(db.students||[]).find(x=>x.id===r.studentId); if(!st || seen.has(st.id)) return;
    const g=String(r.grade||st.grade||'').trim();
    if(!(gradeKey(g)==='중3' || /^m3$/i.test(g))) return;
    seen.add(st.id);
    out.push({ id:st.id, code:String(st.code||'').trim(), branchId:r.branchId, name:st.name||'', school:String(st.school||'').replace(/등학교$/,'').replace(/학교$/,''), br:(typeof bName==='function'?bName(r.branchId):'').replace(/\s/g,'').replace(/분원$/,'') });
  });
  out.sort((a,b)=> a.br.localeCompare(b.br,'ko') || a.name.localeCompare(b.name,'ko'));
  return out;
}
/* 중3 학생 목록 그리기. 형제를 아직 못 찾았으면(s.sib 없음) 이름 칩만, 찾았으면 '학생 → 형제' 한 줄씩. */
function sibListHtml(g3, isAdm){
  if(!g3.length) return '<span style="font-size:13px;color:#9a8fb8">이번 학기 중등3 재원생이 없어요</span>';
  const who=s=>(isAdm&&s.br?'<span style="color:#9a8fb8;font-weight:600">'+esc(s.br)+' · </span>':'')+esc(s.name)+(s.school?'<span style="color:#9a8fb8;font-weight:600"> ('+esc(s.school)+')</span>':'');
  const enriched=g3.some(s=>s.sib);
  if(enriched){ g3=g3.filter(s=>s.sib.state!=='none');   /* 같은 연락처 형제가 없다고 확인된 학생은 명단에서 뺀다(운영자 요청). 연락처가 없거나 교재 명단에 없는 학생은 있는지 없는지 모르니 남긴다 */
    if(!g3.length) return '<span style="font-size:13px;color:#9a8fb8">형제가 있는 중등3 학생이 없어요</span>'; }
  if(!enriched) return g3.map(s=>'<span style="display:inline-block;background:#fff;border:1px solid #F3C2D0;border-radius:999px;padding:2px 10px;margin:2px 4px 2px 0;font-size:13px;font-weight:700;color:#4b4268">'+who(s)+'</span>').join('');
  return g3.map(s=>{
    const q=s.sib; let tail;
    if(q.state==='found') tail='<span style="color:#D23B5E;font-weight:800">형제 '+q.list.map(x=>esc(x.name)+(x.grade?'<span style="font-weight:600;color:#9a8fb8"> '+esc(x.grade)+'</span>':'')).join(', ')+'</span>';
    else if(q.state==='nophone') tail='<span style="color:#b9a9c4">연락처 없음 — IMS에서 확인</span>';
    else tail='<span style="color:#b9a9c4">교재 명단에 없음 — IMS에서 확인</span>';
    return '<div style="font-size:13px;padding:4px 0;border-bottom:1px dashed #F3D6DE"><b style="color:#2a2340">'+who(s)+'</b> <span style="color:#c9b6c2">→</span> '+tail+'</div>';
  }).join('');
}
/* 형제 찾기 — 통합관리 학생 표에는 학부모 연락처가 없어서, 연락처를 들고 있는 교재 시스템 명단(bk_students.contact)에서
   같은 번호를 쓰는 다른 재원생을 찾는다. 한계: 교재 명단에 없는 학생·연락처가 빈 학생·부모 번호가 다른 형제는 못 찾는다(그땐 IMS에서 확인).
   번호는 숫자만 비교하고, 앞의 0이 빠진 10자리(1036198621)는 0을 붙여서 본다. */
async function sibFindSiblings(g3){
  const norm=p=>{ let d=phNorm(p); if(d.length===10 && d.startsWith('10')) d='0'+d; return d.length>=10?d:''; };
  const codes=[...new Set(g3.map(s=>booksCodeByBranchId(s.branchId)).filter(Boolean))];
  if(!codes.length) return false;
  const rows=await booksSb('students','select=student_id,name,contact,grade,status,branch&branch=in.('+codes.join(',')+')');
  const byPh=new Map(), mine=new Map();
  rows.forEach(r=>{
    mine.set(r.branch+'|'+r.student_id, r);
    const ph=norm(r.contact); if(!ph || r.status==='퇴원') return;
    const k=r.branch+'|'+ph; if(!byPh.has(k)) byPh.set(k,[]); byPh.get(k).push(r);
  });
  g3.forEach(s=>{
    const br=booksCodeByBranchId(s.branchId), me=mine.get(br+'|'+s.code);
    if(!me){ s.sib={state:'nobk'}; return; }
    const ph=norm(me.contact); if(!ph){ s.sib={state:'nophone'}; return; }
    const list=(byPh.get(br+'|'+ph)||[]).filter(x=>x.student_id!==s.code).map(x=>({name:x.name||'',grade:x.grade||''}));
    s.sib= list.length ? {state:'found',list} : {state:'none'};
  });
  return true;
}
function sibPopupMaybe(now){
  try{
    if(!session || (session.role!=='branch' && session.role!=='admin')) return;   /* 분원 관리자 + 본사(2026-11-23 운영자 요청). 담임·조교는 제외 */
    const d=now||new Date(); if(!sibPopupActive(d)) return;
    const y=d.getFullYear(), key='jls_sib_stop_'+y+'_'+(session.userId||session.username||'');
    let stopped=null; try{ stopped=localStorage.getItem(key); }catch(e){}
    if(stopped==='1') return;
    if(document.getElementById('sibPopup')) return;
    const ov=document.createElement('div'); ov.id='sibPopup';
    ov.style.cssText='position:fixed;inset:0;background:rgba(40,28,80,.42);display:flex;align-items:center;justify-content:center;z-index:99998;padding:16px';
    const nextYm=(y+1)+'-12', g3=sibGrad3(), isAdm=session.role==='admin';
    ov.innerHTML='<div style="background:#fff;border-radius:22px;max-width:640px;width:100%;max-height:92vh;overflow:auto;box-shadow:0 24px 70px rgba(30,20,70,.4)">'
      +'<div style="background:linear-gradient(135deg,#FFE3EC,#EDE4FF);padding:22px 28px 16px"><div style="font-size:22px;font-weight:800;letter-spacing:-.02em;color:#2a2340">12월 IMS 형제할인 확인하세요</div>'
      +'<div style="font-size:13px;font-weight:700;color:#7b6aa8;margin-top:3px">'+(isAdm?'':'분원 관리자 안내 · ')+y+'년 12월</div></div>'
      +'<div style="padding:20px 28px 6px">'
        +'<div style="display:flex;gap:12px;background:#F1EBFF;border-radius:14px;padding:14px 16px;margin-bottom:10px">'
          +'<div style="flex:none;width:30px;height:30px;border-radius:50%;background:#8f6fe0;color:#fff;display:grid;place-items:center;font-weight:800;font-size:15px">1</div>'
          +'<div style="min-width:0"><div style="font-size:17px;font-weight:800;color:#2a2340">IMS 형제할인 기간을 <span style="background:#FFE8A3;border-radius:5px;padding:0 5px">내년 12월('+nextYm+')</span>로 바꿔 주세요</div>'
          +'<div style="font-size:13.5px;line-height:1.55;color:#4b4268;margin-top:4px;white-space:nowrap">IMS에서 할인 중인 형제 모두, 종료일을 <b>'+(y+1)+'년 12월</b>로 변경해야 해요.</div></div></div>'
        +'<div style="display:flex;gap:12px;background:#FFF0F3;border:2px solid #F3A9BE;border-radius:14px;padding:14px 16px;margin-bottom:6px">'
          +'<div style="flex:none;width:30px;height:30px;border-radius:50%;background:#E0507A;color:#fff;display:grid;place-items:center;font-weight:800;font-size:15px">2</div>'
          +'<div style="min-width:0"><div style="font-size:17px;font-weight:800;color:#2a2340">중등3 학생의 형제는 <span style="color:#D23B5E">11월까지</span>로 꼭 변경!</div>'
          +'<div style="font-size:13.5px;line-height:1.55;color:#4b4268;margin-top:4px">중등3 학생은 졸업하기 때문에, 그 형제에게 적용 중인 <b>IMS 형제할인은 11월까지</b>로 바꿔야 해요. (그대로 두면 12월부터 잘못 할인돼요)</div>'
          +'<div style="margin-top:10px;background:#fff;border-radius:12px;padding:10px 12px"><div style="font-size:13px;font-weight:800;color:#D23B5E;margin-bottom:4px"><span id="sibG3Cnt">중등3 학생 '+g3.length+'명</span> <span id="sibG3Hint" style="font-weight:600;color:#9a8fb8">— 형제를 찾는 중…</span></div>'
          +'<div id="sibG3List" style="max-height:170px;overflow:auto">'+sibListHtml(g3,isAdm)+'</div></div></div></div>'
      +'</div>'
      +'<div style="display:flex;gap:10px;justify-content:flex-end;padding:14px 28px 22px">'
        +'<button id="sibLater" style="border:0;background:#F1EBFF;color:#6a4fc0;font:inherit;font-weight:800;font-size:15px;border-radius:12px;padding:11px 20px;cursor:pointer">나중에 하기</button>'
        +'<button id="sibStop" style="border:0;background:#8f6fe0;color:#fff;font:inherit;font-weight:800;font-size:15px;border-radius:12px;padding:11px 22px;cursor:pointer;box-shadow:0 6px 16px rgba(143,111,224,.4)">그만 보기</button></div>'
      +'<div style="padding:0 28px 16px;font-size:12px;color:#9a8fb8">※ 「그만 보기」를 누르면 이 컴퓨터에서는 다음 로그인부터 안 떠요. 「나중에 하기」는 다음 로그인 때 다시 떠요.</div>'
      +'</div>';
    document.body.appendChild(ov);
    const close=()=>{ const m=document.getElementById('sibPopup'); if(m) m.remove(); };
    document.getElementById('sibLater').onclick=close;
    document.getElementById('sibStop').onclick=()=>{ try{ localStorage.setItem(key,'1'); }catch(e){} close(); };
    /* 형제는 따로 찾아서 이어 붙인다 — 조회가 느리거나 실패해도 팝업은 이미 떠 있다 */
    const hint=ov.querySelector('#sibG3Hint');
    sibFindSiblings(g3).then(ok=>{
      const box=document.getElementById('sibG3List'); if(!box) return;
      if(ok){ box.innerHTML=sibListHtml(g3,isAdm);
        const cnt=document.getElementById('sibG3Cnt'); const shown=g3.filter(s=>s.sib&&s.sib.state!=='none').length;
        if(cnt) cnt.textContent='중등3 학생 '+shown+'명'; }
      if(hint) hint.textContent=ok?'— 연락처가 같은 형제를 찾았어요':'— IMS에서 이 학생들의 형제를 찾아 주세요';
    }).catch(e=>{ if(hint) hint.textContent='— 형제 조회 실패, IMS에서 확인해 주세요'; if(window.console) console.warn('형제 조회 실패',e); });
  }catch(e){ if(window.console) console.warn('형제할인 안내 팝업 실패(화면은 정상)',e); }
}
function buildSidebar(){
  let h='<div class="sb-sect">메뉴</div>';
  MODULES.forEach(m=>{
    if(m.key==='unyoung') return;   // 운영비는 총무 안으로 흡수 — 사이드바 별도 표시 안 함
    if(!canModule(m.key)) return;
    if(m.key==='wonmu'){   // 원무 → 원무 / 학사관리 / 시험 세 항목
      WONMU_GROUPS.forEach(x=>{ if(!groupVisible(x.g)) return;
        const on=(state.view==='wonmu' && wGroup()===x.g);
        h+=`<div class="sb-item ${on?'active':''}" onclick="navGroup('${x.g}')"><span class="ic">${icon(x.ic)}</span>${x.name}</div>`; });
      return;
    }
    h+=`<div class="sb-item ${state.view===m.key?'active':''}" onclick="nav('${m.key}')"><span class="ic">${icon(m.ic)}</span>${m.name}</div>`;
  });
  h+='<div class="sb-sect">설정</div>';
  if(curCanManage()) h+=`<div class="sb-item ${state.view==='accounts'?'active':''}" onclick="nav('accounts')"><span class="ic">${icon('perm')}</span>계정 관리</div>`;
  h+=`<div class="sb-item" onclick="changeMyPw()"><span class="ic">${icon('perm')}</span>비밀번호 변경</div>`;
  $('sbNav').innerHTML=h;
}
function nav(v){ if(v==='wonmu'){ wonmuState.view='hub'; if(!groupVisible(wGroup())) wonmuState.group=firstWonmuGroup(); } if(v==='chongmu' && typeof chongmuView!=='undefined') chongmuView='hub'; state.view=v; buildSidebar(); render(); window.scrollTo(0,0); closeSidebar(); }
/* ── 분원 전환 (운영 담당자 전용) ──────────────────────────────────────────
   지난 학기 잠금을 풀 수 있는 사람은 한 명인데 그 계정이 한 분원에 묶여 있어서,
   다른 분원 자료를 손볼 방법이 없었다. 그 계정에서만 분원을 바꿀 수 있게 한다.
   학사관리(iframe)에도 같은 게 있는데, 여기는 통합관리 화면 전체에 적용된다.
   바꾼 분원은 이 브라우저 세션에서만 유효하다 — 저장된 로그인 정보는 안 건드리므로
   새로고침하면 원래 분원으로 돌아온다. */
function canSwitchBranch(){ return !!(session && session.username==='엄윤경' && session.role==='branch'); }
let _opHomeBr;
function opHomeBranchId(){
  if(_opHomeBr===undefined) _opHomeBr=(session && session.branchId)||null;
  return _opHomeBr;
}
function buildOpBranchPick(){
  const box=$('opBrPick'), sel=$('opBrSelect');
  if(!box||!sel) return;
  if(!canSwitchBranch()){ box.style.display='none'; return; }
  const home=opHomeBranchId();
  const list=(db.branches||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  box.style.display='flex';
  sel.innerHTML=list.map(b=>`<option value="${b.id}">${esc(b.name)}${b.id===home?' (내 분원)':''}</option>`).join('');
  sel.value=session.branchId;
  box.classList.toggle('away', session.branchId!==home);
  sel.onchange=()=> setOpBranch(sel.value);
}
function setOpBranch(bid){
  if(!canSwitchBranch()) return;
  const home=opHomeBranchId();
  const doSwitch=()=>{
    /* 메모리의 session 만 바꾼다. setSession() 을 부르면 저장소에 남아
       새로고침해도 남의 분원이 그대로 뜬다 — 그러면 안 된다. */
    session.branchId=bid;
    // 분원에 매인 화면 상태는 초기화 (남의 분원 필터가 그대로 남지 않게)
    state.banBranch=null; state.mgBranch=null; state.jhList=null;
    if(typeof wonmuState!=='undefined'){ wonmuState.view='hub'; wonmuState.anBranch='all'; wonmuState.ltListBranch='all'; wonmuState.inOpenBr=null; }
    if(typeof bookState!=='undefined') bookState.branchId=bid;
    const br=(db.branches||[]).find(b=>b.id===bid);
    $('sbScope').textContent='통합관리 · '+((br&&br.name)||'분원');
    buildSidebar(); render();
    toast(((br&&br.name)||'')+' 로 전환했어요');
  };
  if(bid===home){ doSwitch(); return; }
  const nm=bName(bid);
  if(!confirm(nm+' 자료를 보고 고칠 수 있게 됩니다.\n\n'
    +'여기서 하는 등록·삭제·업로드는 모두 그 분원 것으로 저장됩니다.\n'
    +'(새로고침하면 내 분원으로 돌아옵니다)')){
    const sel=$('opBrSelect'); if(sel) sel.value=session.branchId;
    return;
  }
  doSwitch();
}
window.setOpBranch=setOpBranch;
/* 학기를 바꾸면 지금 보고 있는 화면이 그 학기를 따라가야 한다.
   화면마다 따로 들고 있던 기간·대상학기도 여기서 같이 풀어준다. */
function setSemester(id){
  if(!id) return;
  state.semId=id;
  const sel=$('semSelect'); if(sel && sel.value!==id) sel.value=id;
  state.dashMonthIdx=null;
  state.mgFrom=null; state.mgTo=null;                            // 경영 분석 기간 → 새 학기 기준으로 다시
  if(typeof nextSemId==='function') state.jhSem=nextSemId(id);   // 전형 입학 대상 학기도 한 칸 뒤로
  // 교재·운영비는 학기와 상관없는 전체화면 앱 — 굳이 다시 띄워 하던 작업을 날리지 않는다
  if(state.view==='chongmu' && typeof chongmuView!=='undefined' && chongmuView!=='hub') return;
  render();
}
window.setSemester=setSemester;
/* ---- 모바일 사이드바 토글 (햄버거) ---- */
function toggleSidebar(){ const sb=$('sidebar'), bd=$('sbBackdrop'); if(!sb) return; const open=!sb.classList.contains('open'); sb.classList.toggle('open',open); if(bd) bd.classList.toggle('show',open); }
function closeSidebar(){ const sb=$('sidebar'), bd=$('sbBackdrop'); if(sb) sb.classList.remove('open'); if(bd) bd.classList.remove('show'); }
window.toggleSidebar=toggleSidebar; window.closeSidebar=closeSidebar;

/* ---------- 렌더 라우터 ---------- */
function render(){
  jhdHide();                       // 화면을 옮기면 떠 있던 전형 명단은 닫는다
  buildOpBranchPick();
  const c=$('content'); const v=state.view;
  c.classList.remove('wide');      // 초5 ACE 화면에서만 풀어주는 폭 제한 — 다른 화면으론 안 새어나가게 기본은 항상 원복
  $('semPick').style.display='flex';        // 학기는 어느 화면에서나 고를 수 있다
  if(v==='dashboard'){ renderDashHome(c); }
  else if(v==='accounts'){ $('crumbs').innerHTML='<span class="mut">설정 › </span><b>계정 관리</b>'; renderAccounts(c); }
  else if(v==='wonmu'){ $('crumbs').innerHTML='<b>'+gInfo().name+'</b>'; renderWonmu(c); }
  else if(v==='chongmu'){ $('crumbs').innerHTML = (chongmuView==='books') ? '<b>총무</b><span class="mut"> › 교재 재고관리</span>' : (chongmuView==='expense') ? '<b>총무</b><span class="mut"> › 운영비 관리</span>' : '<b>총무</b>'; renderChongmu(c); }
  else { const m=MODULES.find(x=>x.key===v); $('crumbs').innerHTML=`<b>${m.name}</b>`; renderStub(c,m); }
}

/* ============================================================================
   대시보드 홈: 인원 현황 / 경영 분석 토글 (기존 인원 계산은 그대로 재사용·읽기전용)
   ============================================================================ */
/* 학생 시험 기록 검색(exam-history.js) — 대시보드 맨 위. 본사는 전 분원, 분원 계정은 자기 분원 학생만 검색된다.
   후보는 학생마다 '가장 최근 학기 기록'의 분원·반·담임·상태를 대표로 쓴다(지난 학기에 퇴원했으면 퇴원으로 표시). */
function examHistoryMount(){
  const h=document.getElementById('exhSearch'); if(!h || typeof ExamHistory==='undefined') return;
  ExamHistory.attach({ host:h, sb:sb,
    semesters:()=>db.semesters||[],
    candidates:()=>{
      const recBy={};
      (db.semesterRecords||[]).forEach(r=>{ if((r.kind||'regular')==='exam') return;
        if(session.role!=='admin' && r.branchId!==session.branchId) return;
        const c=recBy[r.studentId]; if(!c || semRank(r.semesterId)>semRank(c.semesterId)) recBy[r.studentId]=r; });
      const out=[];
      (db.students||[]).forEach(st=>{ const r=recBy[st.id]; if(!r) return;
        const br=(db.branches||[]).find(b=>b.id===r.branchId);
        out.push({ code:st.code, name:st.name, school:st.school, grade:st.grade, branchName:br?br.name:'', className:r.classLabel||r.className||'', teacher:r.teacher||'', status:r.status==='withdraw'?'withdraw':'active' }); });
      return out;
    } });
}
function setDashView(v){ state.dashView=v; render(); }
function renderDashHome(c){
  if(!state.dashView) state.dashView='inwon';
  if(state.dashView==='class' && (session&&session.role)!=='admin') state.dashView='inwon';   // 본사 전용
  if(state.dashView==='acemove' && (session&&session.role)!=='admin') state.dashView='inwon';   // 본사 전용
  $('crumbs').innerHTML='<b>대시보드</b>';
  const btn=(on)=>'border:1px solid '+(on?'transparent':'#e2dcf2')+';background:'+(on?'linear-gradient(135deg,#8b6ee8,#6f9ad6)':'#fff')+';color:'+(on?'#fff':'#7b7488')+';font:inherit;font-weight:800;font-size:13.5px;padding:9px 20px;border-radius:20px;cursor:pointer';
  c.innerHTML='<div style="display:flex;gap:8px;margin-bottom:18px">'
    +'<button onclick="setDashView(\'inwon\')" style="'+btn(state.dashView==='inwon')+'">인원 현황</button>'
    +'<button onclick="setDashView(\'mgmt\')" style="'+btn(state.dashView==='mgmt')+'">경영 분석</button>'
    +'<button onclick="setDashView(\'jh\')" style="'+btn(state.dashView==='jh')+'">전형 현황</button>'
    +'<button onclick="setDashView(\'ban\')" style="'+btn(state.dashView==='ban')+'">반배정표</button>'
    /* 반 개설현황 — 본사 관리자만. 분원 계정에는 버튼이 아예 안 뜬다.
       (이사님 요청 — 학기별로 분원마다 반이 몇 개 열렸는지) */
    +((session&&session.role)==='admin'
      ? '<button onclick="setDashView(\'class\')" style="'+btn(state.dashView==='class')+'">반 개설현황</button>' : '')
    /* ACE 이관 — 본사 관리자만. 분원은 사이드바 '현황 > ACE 이관생'(inwon-app)에서 본다.
       분원 계정도 이 탭으로 들어오면 안 되니 반개설현황과 같이 admin 전용으로 둔다. */
    +((session&&session.role)==='admin'
      ? '<button onclick="setDashView(\'acemove\')" style="'+btn(state.dashView==='acemove')+'">ACE 진급</button>' : '')
    +'<div id="exhSearch" style="margin-left:auto"></div></div><div id="dashBody"></div>';
  examHistoryMount();
  const body=$('dashBody');
  if(state.dashView==='mgmt') renderMgmtDash(body);
  else if(state.dashView==='jh') renderJeonhyeongDash(body);
  else if(state.dashView==='ban') renderBanDash(body);
  else if(state.dashView==='class') renderClassOpenDash(body);
  else if(state.dashView==='acemove' && (session&&session.role)==='admin') renderAceMoveDash(body);
  else renderDashboard(body);
}
/* ============================================================================
   반 개설현황 (본사 전용) — 학기별·분원별로 반이 몇 개 열렸나
   ----------------------------------------------------------------------------
   · 학기는 화면 오른쪽 위 '학기' 드롭다운을 그대로 쓴다. 따로 만들지 않는다.
   · 학생이 0명인 반은 안 센다. 명단만 남고 다 빠진 반이 실제로 생기기 때문에
     '재원 학생이 한 명이라도 있는 반'만 센다.
   · 내신반(kind='exam')도 센다. 다만 내신반 이름에도 DSA 같은 레벨이 들어가서
     CHESS 로 먼저 잡히면 안 되므로, 내신인지를 제일 먼저 본다.
   · 본사 관리자만. 분원 계정은 버튼도 안 보이고 setDashView 로도 안 들어가진다.
   ============================================================================ */
const CO_C={ chess:{ink:'#5d70b8',fill:'#9fb3e8',soft:'#edf1fc',nm:'CHESS'},
             ace:  {ink:'#4a9a80',fill:'#9ed4bd',soft:'#ecf7f2',nm:'ACE'},
             exam: {ink:'#c26f63',fill:'#efb3a8',soft:'#fdf0ed',nm:'내신'} };
const CO_KINDS=['chess','ace','exam'];
function coKindOf(rec){
  if((rec.kind||'regular')==='exam') return 'exam';        // 내신을 먼저 본다 (위 설명 참고)
  return isChess(rec.className) ? 'chess' : 'ace';
}
/* 화면에 보여줄 반 이름.
   내신반은 괄호 안에 교과서 이름이 줄줄이 들어간다 —
     내신반(동아윤/능률김/동아이/YBM박/비상황/YBM김) / FA4 / MWF / 중2
   교과서까지 보여줄 이유가 없어서 괄호와 그 안 내용을 통째로 뺀다.
   대신 부(FA4)·요일(MWF)·학년(중2)은 남긴다 — 그게 없으면 같은 학년 내신반끼리
   이름이 똑같아져서 몇 개인지 구분이 안 된다. */
function coLabelOf(rec){
  const cn=String(rec.className||'');
  if((rec.kind||'regular')==='exam'){
    /* 내신반은 교과서를 뗀 '내신 · 월수금 4부 · M3 · O' 로 보여준다.
       옛 이름(내신반(동아이/능률김) / FA4 / …)은 시간대·요일이 없어 '내신'만 남을 수 있다. */
    const t=examLabel(cn);
    if(t && t!=='내신') return t;
    const u=cn.replace(/\([^)]*\)/g,'')          // 옛 이름: 괄호와 그 안 내용 제거
             .replace(/\s*\/\s*/g,' / ')        // 슬래시 둘레 공백 정리
             .replace(/\s{2,}/g,' ')
             .replace(/(^[\s\/]+|[\s\/]+$)/g,'')
             .trim();
    return u || cn;
  }
  return banLevelLabel(cn) || banLevel(cn) || cn;
}
/* 그 분원·학기에 열린 반 목록. 반이름으로 묶고, 재원이 0명이면 애초에 안 만들어진다. */
function classOpenOf(branchId, semId){
  const m=new Map();
  (db.semesterRecords||[]).forEach(r=>{
    if(r.branchId!==branchId || r.semesterId!==semId) return;
    if(r.status!=='active') return;                        // 재원만 → 0명인 반은 자동으로 빠짐
    const cn=String(r.className||'').trim();
    if(!cn) return;                                        // 반 배정 안 된 학생은 반이 아니다
    let e=m.get(cn);
    if(!e){ e={ kind:coKindOf(r), label:coLabelOf(r), cn, n:0 }; m.set(cn,e); }
    e.n++;
  });
  const all=[...m.values()];
  const pick=k=>all.filter(x=>x.kind===k).sort((a,b)=>String(a.label).localeCompare(String(b.label),'ko'));
  const o={ tot:all.length };
  CO_KINDS.forEach(k=>{
    const list=pick(k);
    /* 이름이 겹치면 뒤에 번호를 붙인다. 내신반은 괄호 안 교과서 이름만 다르고
       나머지가 똑같은 반이 실제로 있다(서수원 중2 MWF 가 두 반). 괄호를 떼면
       이름이 같아져서 두 반인지 한 반인지 화면에서 구분이 안 된다. */
    const dup={}; list.forEach(x=>{ dup[x.label]=(dup[x.label]||0)+1; });
    const seen={};
    list.forEach(x=>{ if(dup[x.label]>1){ seen[x.label]=(seen[x.label]||0)+1;
      x.label = x.label+' ('+seen[x.label]+')'; } });
    o[k]=list;
  });
  return o;
}
function coToggle(brId){
  state.coOpen=state.coOpen||{};
  state.coOpen[brId]=!state.coOpen[brId];
  const b=$('dashBody'); if(b) renderClassOpenDash(b);
}
/* 구성 막대. 분원 카드는 o[k] 가 반 목록(배열), 맨 위 요약줄은 숫자라
   둘 다 받도록 한 번 감싼다 — 예전엔 배열만 보고 .length 를 써서 요약줄 막대가 통째로 비었다. */
function coBar(o, h){
  const n=k=> Array.isArray(o[k]) ? o[k].length : (o[k]||0);
  if(!o.tot) return '<div style="height:'+h+'px;border-radius:'+(h/2)+'px;background:#f2eff9"></div>';
  return '<div style="display:flex;height:'+h+'px;border-radius:'+(h/2)+'px;overflow:hidden;background:#f2eff9">'
    + CO_KINDS.map(k=>'<i style="display:block;height:100%;width:'+(n(k)/o.tot*100)+'%;background:'+CO_C[k].fill+'"></i>').join('')
    + '</div>';
}
function coChips(o){
  return CO_KINDS.map(k=>{
    if(!o[k].length) return '';
    const c=CO_C[k];
    return '<div style="font-size:10.5px;letter-spacing:.06em;font-weight:800;color:'+c.ink+';margin:12px 0 6px">'+c.nm+' '+o[k].length+'</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:5px">'
      + o[k].map(x=>'<span title="'+esc(x.cn)+' · 재원 '+x.n+'명" style="font-size:11.5px;padding:3px 8px;border-radius:7px;'
          +'max-width:100%;word-break:keep-all;line-height:1.5;'
          +'background:'+c.soft+';border:1px solid '+c.fill+';color:'+c.ink+'">'+esc(x.label)
          +'<span style="opacity:.65"> '+x.n+'</span></span>').join('')
      +'</div>';
  }).join('');
}
function renderClassOpenDash(c){
  if((session&&session.role)!=='admin'){
    c.innerHTML='<div style="padding:44px 0;text-align:center;color:#a9a2b6;font-size:13px">본사 관리자만 볼 수 있는 화면입니다.</div>';
    return;
  }
  const semId=state.semId;
  const rows=(db.branches||[]).map(b=>({ b, o:classOpenOf(b.id, semId) }))
    .sort((x,y)=> y.o.tot-x.o.tot);
  const T={ tot:rows.reduce((a,r)=>a+r.o.tot,0) };
  CO_KINDS.forEach(k=>{ T[k]=rows.reduce((a,r)=>a+r.o[k].length,0); });

  /* 숫자는 앱 글꼴 그대로 쓴다. 예전엔 monospace 를 줬는데 이 사이트는 NanumSquare 라
     숫자만 딴 글꼴로 튀어 보였다. 자릿수만 tabular-nums 로 맞춘다. */
  const bigNum=(v,col)=>'<div style="font-size:28px;font-weight:800;line-height:1.1;'
    +'font-variant-numeric:tabular-nums;letter-spacing:-.5px'+(col?';color:'+col:'')+'">'+v+'</div>';
  const key=t=>'<div style="font-size:11px;color:#a9a2b6;letter-spacing:.03em">'+t+'</div>';

  let h='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
    +'<span style="font-size:16px;font-weight:800">반 개설현황</span>'
    +'<span style="font-size:10.5px;font-weight:800;color:#6b4fd0;background:#f1ecfe;border:1px solid #d9cdfa;padding:3px 8px;border-radius:6px">본사 전용</span>'
    +'<span style="font-size:11.5px;color:#a9a2b6">'+esc(semName(semId)||'')+' · 재원 학생이 있는 반만</span>'
    +'<button onclick="downloadClassOpenXlsx()" style="margin-left:auto;font:inherit;font-size:12.5px;padding:8px 13px;border-radius:11px;border:1px solid #ece8f5;background:#fff;color:#7b7488;cursor:pointer">⬇ 엑셀</button>'
    +'</div>';

  h+='<div style="background:#fff;border:1px solid #ece8f5;border-radius:14px;padding:15px 18px;margin-bottom:13px;'
    +'display:flex;gap:30px;align-items:flex-end;flex-wrap:wrap">'
    +'<div>'+key('전체 개설반')+bigNum(T.tot+'<span style="font-size:11.5px;color:#a9a2b6;font-weight:400"> 반</span>')+'</div>'
    + CO_KINDS.map(k=>'<div>'+key(CO_C[k].nm)+bigNum(T[k],CO_C[k].ink)+'</div>').join('')
    +'<div style="flex:1;min-width:200px">'+key('구성')+'<div style="margin-top:6px">'+coBar(T,12)+'</div></div>'
    +'</div>';

  h+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(268px,1fr));gap:12px">';
  rows.forEach(({b,o})=>{
    const open=!!(state.coOpen&&state.coOpen[b.id]);
    h+='<div onclick="coToggle(\''+b.id+'\')" style="background:#fff;border:1px solid '+(open?'#b9a3f2':'#ece8f5')+';'
      +'border-radius:15px;padding:15px 16px 14px;cursor:pointer'+(open?';box-shadow:0 0 0 3px #f1ecfe':'')+'">'
      +'<div style="display:flex;align-items:baseline;gap:8px">'
        +'<span style="font-size:14.5px;font-weight:800">'+esc(b.name)+'</span>'
        +'<span style="margin-left:auto;font-size:27px;font-weight:800;line-height:1;'
          +'font-variant-numeric:tabular-nums;letter-spacing:-.5px">'+o.tot
          +'<span style="font-size:11px;color:#a9a2b6;font-weight:400"> 반</span></span>'
      +'</div>'
      +'<div style="display:flex;gap:13px;margin:10px 0 9px;font-size:12px;color:#7b7488;flex-wrap:wrap">'
      + CO_KINDS.map(k=>'<span style="display:inline-flex;align-items:center;gap:5px">'
          +'<i style="width:8px;height:8px;border-radius:3px;background:'+CO_C[k].fill+'"></i>'+CO_C[k].nm
          +' <b style="color:#2f3138;font-variant-numeric:tabular-nums">'+o[k].length+'</b></span>').join('')
      +'</div>'
      + coBar(o,9)
      + (open ? '<div style="margin-top:12px;padding-top:2px;border-top:1px dashed #ece8f5">'+coChips(o)+'</div>'
              : '<div style="margin-top:11px;font-size:11.5px;color:#a9a2b6">눌러서 반 이름 보기 ▾</div>')
      +'</div>';
  });
  h+='</div>';
  h+='<div style="margin-top:12px;font-size:12px;color:#a9a2b6">'
    +'재원 학생이 한 명도 없는 반은 세지 않습니다 · 내신반도 총 개설반에 들어갑니다 · 반 이름에 마우스를 올리면 실제 반이름과 인원이 나옵니다</div>';
  c.innerHTML=h;
}
function downloadClassOpenXlsx(){
  try{
    const semId=state.semId, semNm=semName(semId)||'';
    const rows=[['학기','분원','구분','반 이름','실제 반이름','재원']];
    (db.branches||[]).forEach(b=>{
      const o=classOpenOf(b.id, semId);
      CO_KINDS.forEach(k=> o[k].forEach(x=> rows.push([semNm, b.name, CO_C[k].nm, x.label, x.cn, x.n])));
    });
    const sum=[['학기','분원','총 개설반','CHESS','ACE','내신']];
    (db.branches||[]).forEach(b=>{ const o=classOpenOf(b.id, semId);
      sum.push([semNm, b.name, o.tot, o.chess.length, o.ace.length, o.exam.length]); });
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sum),  '분원별 요약');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '반 목록');
    XLSX.writeFile(wb, '반개설현황_'+semNm+'.xlsx');
  }catch(e){ console.error(e); toast&&toast('엑셀 생성 실패','err'); }
}
/* ============================================================================
   반배정표 — 현재 재원명단을 부(시간대)/반별로 배치. 신규·복귀는 연두.
   반이름 예: [IS2]SU1/MWF/IS2/J → 레벨 IS2 · 부(SU1+MWF) · 교실 J
   ============================================================================ */
/* 반이름 대괄호[레벨] 뒤를 '/'로 쪼갬: [IS2]SU1/MWF/IS2/J → ['SU1','MWF','IS2','J'] */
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
function banTeacher(t){ const m=String(t||'').match(/^([A-Za-z]+)/); return m?m[1]:String(t||''); }
function banSchoolGrade(st){
  let s=String((st&&st.school)||'').replace('초등학교','초').replace('중학교','중').replace('고등학교','고');
  if(s.startsWith('수원')&&s.length>3) s=s.slice(2);
  const g=String((st&&st.grade)||''); const gm=g.match(/(\d+)/); return s+(gm?gm[1]:'');
}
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
function banScope(){ if(session.role!=='admin') return session.branchId; return (state.banBranch && state.banBranch!=='all') ? state.banBranch : (state.banBranch||(db.branches[0]&&db.branches[0].id)); }
function banSetBranch(v){ state.banBranch=v; render(); }

/* ============================================================================
   ACE 이관 (체스→에이스) — 본사 대시보드 탭. 점수·자동레벨 칸은 아직 없음
   (이관테스트 시험지 형식이 아직 안 정해짐 — 정해지면 그때 추가).
   ============================================================================ */
function aceMoveSetBranch(v){ state.aceMoveBranch=v; state.aceMovePage=1; render(); }
function aceMoveSetWave(v){ state.aceMoveWave=v; state.aceMovePage=1; render(); }
function aceMoveSetPage(n){ state.aceMovePage=n; render(); }
const ACE_MOVE_PER=15;
function aceMovePager(pg, pgN, total){
  if(total<=ACE_MOVE_PER) return `<div style="padding:12px 18px;font-size:12px;color:#9a93b0">전체 ${total}명</div>`;
  const btn=(n,lab,dis)=>`<button ${dis?'disabled':''} onclick="aceMoveSetPage(${n})" style="border:1px solid #e2dcf2;background:${n===pg?'#8b6ee8':'#fff'};color:${n===pg?'#fff':'#6b6385'};font:inherit;font-weight:700;font-size:12.5px;padding:5px 11px;border-radius:8px;cursor:${dis?'default':'pointer'};opacity:${dis?.4:1}">${lab}</button>`;
  let mid='';
  for(let i=1;i<=pgN;i++){ if(i===1||i===pgN||Math.abs(i-pg)<=2) mid+=btn(i,i,false); else if(mid.slice(-3)!=='...') mid+='<span style="color:#c4bdd9;padding:0 2px">...</span>'; }
  return `<div style="display:flex;gap:6px;align-items:center;justify-content:center;padding:14px 18px;flex-wrap:wrap">${btn(pg-1,'← 이전',pg<=1)}${mid}${btn(pg+1,'다음 →',pg>=pgN)}</div>`;
}
function renderAceMoveDash(c){
  const semId=state.semId;
  const brs=branchList();
  /* 담임이 고른 '진급여부'를 처음 한 번 불러온 뒤 다시 그린다(그전엔 … 표시) */
  const cohort=aceMoveCohortSemId(semId);
  if(aceMoveSeasonOn(semId) && ACE_MOVE_OUTCOMES_SEM!==cohort) loadAceMoveOutcomes(cohort).then(()=>{ if(state.dashView==='acemove') render(); });
  const perBranch = brs.map(b=>({b, mv:aceMoveStats(b.id, semId)}));
  const loaded = perBranch.length && perBranch[0].mv.loaded;
  const sum = k=>perBranch.reduce((s,x)=>s+x.mv[k],0);
  const total = sum('total'), promoted = sum('promoted'), withdrawn = sum('withdrawn'), waiting = sum('waiting'), held = sum('held');
  const rate = total? Math.round(promoted/total*1000)/10 : 0;
  const pv = v=> loaded ? v : '…';

  let h=`<div class="page-h"><div><h2><span class="h-ic">${icon('clip',24)}</span><span class="em">ACE 진급 현황</span></h2><p>${esc(semName(semId))} · 전체 분원 기준</p></div></div>`;

  if(!aceMoveSeasonOn(semId)){
    h+=`<div class="twrap" style="padding:24px;text-align:center;color:#6b6385;font-size:13.5px">가을·겨울학기에만 집계됩니다. 진급은 가을학기 진급테스트를 거쳐 겨울학기부터 반영되는 절차라, 그 외 학기엔 대상자가 없습니다.</div>`;
    c.innerHTML=h; return;
  }

  /* 1차(여름 체스→가을 에이스 얼리버드)·2차(가을 진급고사→겨울 정식 진급) 구분 — 부장님 요청(2026-12-15).
     예전 주석엔 "1차/2차로 안 나눔"이라 적혀 있었지만 이제 나눠서 본다. 한 학생은 한 칸에만 센다. */
  const waveRows = perBranch.map(x=>{ const l=aceMoveCandidates(x.b.id, semId); const w={'1':0,'2':0,'x':0,'wd':0}; l.forEach(i=>{ w[aceMoveWaveOf(i,semId)]++; }); return {b:x.b, total:l.length, w}; });
  const wsum = k=>waveRows.reduce((s,x)=>s+x.w[k],0);
  const wTot = waveRows.reduce((s,x)=>s+x.total,0);
  const wRate = (a,b)=> b? Math.round(a/b*1000)/10 : 0;
  const isFallView = semSeasonOf(semId)==='fall';
  h+=`<div class="kpis" style="grid-template-columns:repeat(4,1fr)">
    <div class="kpi"><div class="l"><span class="kdot" style="background:var(--brand)"></span>전체 진급 대상자</div><div class="v num">${fmt(wTot)}<span class="unit">명</span></div></div>
    <div class="kpi"><div class="l"><span class="kdot" style="background:#e8933a"></span>1차 얼리버드</div><div class="v num" style="color:#d9822b">${fmt(wsum('1'))}<span class="unit">명</span></div><div style="font-size:11.5px;color:#8a86a3;margin-top:4px">여름 체스 → 가을 에이스 (진급고사 없이)</div></div>
    <div class="kpi"><div class="l"><span class="kdot" style="background:#5b6fe0"></span>2차 정식 진급</div><div class="v num" style="color:#5b6fe0">${fmt(wsum('2'))}<span class="unit">명</span></div><div style="font-size:11.5px;color:#8a86a3;margin-top:4px">가을 진급고사 → 겨울 에이스</div></div>
    <div class="kpi"><div class="l"><span class="kdot" style="background:#bbb"></span>퇴원·미반영</div><div class="v num">${fmt(wsum('wd'))}<span class="unit">명</span></div><div style="font-size:11.5px;color:#8a86a3;margin-top:4px">퇴원했거나 겨울 반이 아직 없음</div></div>
  </div>`;

  h+=`<div class="twrap"><div class="tw-h"><div class="t">분원별 1차·2차 진급</div><div class="leg"><span style="font-size:12px;color:#6b6385">1차로 간 학생은 2차에 안 셉니다</span></div></div>
    <table class="grid" style="table-layout:fixed"><thead><tr><th style="width:16%">분원</th><th style="width:14%">대상자</th><th style="width:15%;color:#d9822b">1차 얼리버드</th><th style="width:15%;color:#5b6fe0">2차 정식 진급</th><th style="width:12%;color:#999">신규 입학</th><th style="width:14%">퇴원·미반영</th><th style="width:14%">진급률</th></tr></thead><tbody>`;
  waveRows.forEach(x=>{
    h+=`<tr><td>${esc(x.b.name)}</td><td style="text-align:center">${x.total}</td><td style="text-align:center;color:#d9822b;font-weight:700">${x.w['1']}</td><td style="text-align:center;color:#5b6fe0;font-weight:700">${x.w['2']}</td><td style="text-align:center;color:#999">${x.w['x']}</td><td style="text-align:center">${x.w['wd']}</td><td style="text-align:center">${wRate(x.w['1']+x.w['2']+x.w['x'],x.total)}%</td></tr>`;
  });
  h+=`<tr style="font-weight:800;background:#faf8fe"><td>합계</td><td style="text-align:center">${wTot}</td><td style="text-align:center;color:#d9822b">${wsum('1')}</td><td style="text-align:center;color:#5b6fe0">${wsum('2')}</td><td style="text-align:center;color:#999">${wsum('x')}</td><td style="text-align:center">${wsum('wd')}</td><td style="text-align:center">${wRate(wsum('1')+wsum('2')+wsum('x'),wTot)}%</td></tr>`;
  h+=`</tbody></table><div style="padding:10px 18px;font-size:12px;color:#8a86a3;background:#faf9fd">`
    +`신규 입학 = 체스를 거치지 않고 처음부터 에이스(B레벨)로 들어와 가을 진급고사를 본 학생(1차·2차 흐름 밖, 진급률에는 포함). 운정1은 에이스가 없어 운정2로 이관한 학생을 셉니다. 진급률 = (1차+2차+신규 입학) ÷ 대상자.`
    +(isFallView?`<br><b>가을학기를 보는 중이라 2차(겨울 진급)는 아직 0 입니다 — 위 학기 선택에서 겨울학기를 고르세요.</b>`:'')
    +`</div></div>`;

  h+=`<div class="twrap"><div class="tw-h"><div class="t">담임이 '진급'으로 확정한 기준</div></div>
    <table class="grid" style="table-layout:fixed"><thead><tr><th style="width:16%">분원</th><th style="width:14%">대상자</th><th style="width:14%">진급</th><th style="width:14%">진급 안함</th><th style="width:14%">선택 전</th><th style="width:14%">퇴원</th><th style="width:14%">진급률</th></tr></thead><tbody>`;
  perBranch.forEach(x=>{
    h+=`<tr><td>${esc(x.b.name)}</td><td style="text-align:center">${x.mv.total}</td><td style="text-align:center">${pv(x.mv.promoted)}</td><td style="text-align:center">${pv(x.mv.held)}</td><td style="text-align:center">${pv(x.mv.waiting)}</td><td style="text-align:center">${x.mv.withdrawn}</td><td style="text-align:center">${loaded?x.mv.rate+'%':'…'}</td></tr>`;
  });
  h+=`<tr style="font-weight:800;background:#faf8fe"><td>합계</td><td style="text-align:center">${total}</td><td style="text-align:center">${pv(promoted)}</td><td style="text-align:center">${pv(held)}</td><td style="text-align:center">${pv(waiting)}</td><td style="text-align:center">${withdrawn}</td><td style="text-align:center">${loaded?rate+'%':'…'}</td></tr>`;
  h+=`</tbody></table></div>`;

  if(session.role==='admin' && brs.length>1){
    if(!state.aceMoveBranch) state.aceMoveBranch='all';
    h+=`<div class="pick" style="margin:14px 0"><span>분원</span><select onchange="aceMoveSetBranch(this.value)">
      <option value="all" ${state.aceMoveBranch==='all'?'selected':''}>전체</option>
      ${brs.map(b=>`<option value="${b.id}" ${state.aceMoveBranch===b.id?'selected':''}>${esc(b.name)}</option>`).join('')}
    </select></div>`;
  }
  if(!state.aceMoveWave) state.aceMoveWave='all';
  h+=`<div class="pick" style="margin:14px 0"><span>구분</span><select onchange="aceMoveSetWave(this.value)">
    ${[['all','전체'],['1','1차 얼리버드'],['2','2차 정식 진급'],['x','신규 에이스 입학'],['wd','퇴원·미반영']].map(o=>`<option value="${o[0]}" ${state.aceMoveWave===o[0]?'selected':''}>${o[1]}</option>`).join('')}
  </select></div>`;
  const showBranch = state.aceMoveBranch && state.aceMoveBranch!=='all' ? state.aceMoveBranch : null;
  const flatList=[];
  perBranch.forEach(x=>{ if(!showBranch || showBranch===x.b.id) aceMoveCandidates(x.b.id, semId).filter(item=>state.aceMoveWave==='all'||aceMoveWaveOf(item,semId)===state.aceMoveWave).forEach(item=>flatList.push({b:x.b, item})); });

  const pgN=Math.max(1, Math.ceil(flatList.length/ACE_MOVE_PER));
  const pg=Math.min(Math.max(1, state.aceMovePage||1), pgN);
  state.aceMovePage=pg;
  const pageList=flatList.slice((pg-1)*ACE_MOVE_PER, pg*ACE_MOVE_PER);

  h+=`<div class="twrap"><div class="tw-h"><div class="t">진급 대상자 명단</div><div class="leg"><span style="font-size:12px;color:#6b6385;font-weight:700">${flatList.length}명</span></div></div>
    <table class="grid"><thead><tr><th style="width:100px">분원</th><th style="width:90px">이름</th><th style="width:130px">담임</th><th>현재 반</th><th style="width:80px">학년</th><th style="width:90px">상태</th><th style="width:120px">구분</th></tr></thead><tbody>`;
  pageList.forEach(({b,item})=>{
    const r=item.rec, st=getStudent(r.studentId);
    h+=`<tr><td>${esc(b.name)}</td><td>${esc(st?st.name:'')}</td><td>${esc(r.teacher)}</td>
      <td><span class="${isChess(r.className)?'ca-chess':'ca-ace'}" style="padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${esc(r.classLabel||r.className)}</span></td>
      <td>${esc(r.grade||(st?st.grade:''))}</td>
      <td>${(()=>{ const stt=aceMoveStatusOf(item); const m={promote:['#e6f6ec','#1a8f4b','진급'],hold:['#fdf0d9','#b8790a','진급 안함'],withdraw:['#fdecec','#c0392b','퇴원'],undecided:['#f1eef8','#8b859c',loaded?'선택 전':'…']}[stt]; return `<span style="background:${m[0]};color:${m[1]};padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${m[2]}</span>`; })()}</td>
      <td>${(()=>{ const w=aceMoveWaveOf(item,semId); const m={'1':['#fdeedd','#c06a14','1차 얼리버드'],'2':['#e6eafc','#4257c9','2차 정식 진급'],'x':['#eee','#777','신규 에이스 입학'],'wd':['#fdecec','#c0392b','퇴원·미반영']}[w]; return `<span style="background:${m[0]};color:${m[1]};padding:3px 9px;border-radius:6px;font-size:11.5px;font-weight:700">${m[2]}</span>`; })()}</td>
    </tr>`;
  });
  h+=`</tbody></table>${aceMovePager(pg, pgN, flatList.length)}</div>
  <div style="font-size:12px;color:#9a93b0;margin-top:8px">진급은 각 분원 담임이 '진급여부 선택'에서 확정한 학생만 셉니다. 진급률 = 진급 ÷ 대상자 전체(퇴원 포함). 본사는 조회만 합니다.</div>`;

  c.innerHTML=h;
}

function renderBanDash(c){
  const semId=state.semId;
  const brId=banScope();
  const brName=(db.branches.find(b=>b.id===brId)||{}).name||'분원';
  // 부 → 반(className) → 학생들
  const bus=banCollect(brId, semId);
  const recs={ length: bus.reduce((n,[,g])=> n+[...g.classes.values()].reduce((m,c)=>m+c.students.length,0), 0) };   // 아래 '재원 N명' 표시용
  const brSel = session.role==='admin' ? '<span style="font-size:12.5px;font-weight:800;color:#a9a2b6;margin-right:6px">분원</span><select onchange="banSetBranch(this.value)" style="font:inherit;font-weight:700;font-size:13px;border:1px solid #ece8f5;border-radius:9px;padding:6px 10px;background:#fff;color:#2f3138;cursor:pointer">'+db.branches.map(b=>'<option value="'+b.id+'" '+(b.id===brId?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select>' : '';
  let gChess=0,gAce=0,gTot=0;
  let h='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
    +'<div style="font-size:16px;font-weight:800;color:#2f3138">'+esc(brName)+' 반배정표</div>'
    +'<div style="flex:1"></div>'+brSel
    +'<button class="btn" onclick="downloadBanXlsx()" style="border:1px solid #8b6ee8;color:#8b6ee8;background:#fff;border-radius:9px;padding:7px 14px;font-weight:800;font-size:13px;cursor:pointer">⬇ 엑셀</button>'
    +'</div><div id="banArea">';
  if(!bus.length){ h+='<div style="padding:40px;text-align:center;color:#a9a2b6">이 분원·학기에 배정된 반이 없어요. (반이름에 시간대/요일 정보가 있어야 부가 잡혀요)</div>'; }
  bus.forEach(([label,grp])=>{
    const classes=[...grp.classes.entries()].sort((a,b)=> (banLvRank(a[1].level)-banLvRank(b[1].level)) || String(a[1].label).localeCompare(String(b[1].label)));
    let bChess=0,bAce=0,bTot=0;
    const ROWS=Math.max(15, ...classes.map(c=>c[1].students.length));
    h+='<div style="margin-bottom:22px"><div style="font-weight:800;font-size:13.5px;color:#2a2440;background:'+(label===BAN_NOBU?'#fde8e8':'#e7ecf3')+';padding:6px 12px;border-radius:6px;margin-bottom:6px">'+esc(label)+(label===BAN_NOBU?' — 반이름을 <b>[레벨]시간대/요일/…</b> 형식으로 고치면 제 자리로 들어갑니다':'')+'</div>';
    h+='<div style="overflow:auto"><table style="border-collapse:collapse;font-size:11.5px;table-layout:fixed"><colgroup><col style="width:30px">'+classes.map(()=>'<col style="width:66px"><col style="width:46px">').join('')+'</colgroup><tbody>';
    // 레벨/담임/교실 — CHESS=파랑, ACE=보라 계열로 구분
    const lvBg=c2=>c2.chess?'#cfe0f5':'#e6d3f5', tcBg=c2=>c2.chess?'#e5eefb':'#f0e6fb';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:#8b6ee8">레벨</th>'+classes.map(c=>'<th colspan="2" style="border:1px solid #cfc9de;background:'+lvBg(c[1])+';padding:3px 4px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:'+(c[1].chess?'#1c4f8a':'#5a2a8a')+'">'+esc(c[1].label)+'</th>').join('')+'</tr>';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:#8b6ee8">담임</th>'+classes.map(c=>'<td colspan="2" style="border:1px solid #cfc9de;background:'+tcBg(c[1])+';text-align:center;font-weight:700;padding:3px 8px">'+esc(c[1].teacher)+'</td>').join('')+'</tr>';
    h+='<tr><th style="border:1px solid #cfc9de;background:#f6f3fc;padding:3px 6px;font-size:11px;color:#8b6ee8">교실</th>'+classes.map(c=>'<td colspan="2" style="border:1px solid #cfc9de;background:#eef;text-align:center;font-weight:700;padding:3px 8px">'+esc(c[1].room)+'</td>').join('')+'</tr>';
    for(let i=0;i<ROWS;i++){
      h+='<tr><td style="border:1px solid #cfc9de;background:#eee;text-align:center;font-weight:700;color:#999">'+(i+1)+'</td>';
      classes.forEach(c=>{ const s=c[1].students[i];
        if(s){ const bg=s.isNew?'background:#c9f0c0;':''; h+='<td style="border:1px solid #cfc9de;padding:2px 5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'+bg+'">'+esc(s.name)+'</td><td style="border:1px solid #cfc9de;padding:2px 4px;color:#666;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'+bg+'">'+esc(s.sg)+'</td>'; }
        else h+='<td style="border:1px solid #cfc9de"></td><td style="border:1px solid #cfc9de"></td>';
      });
      h+='</tr>';
    }
    // 인원수
    h+='<tr><td style="border:1px solid #cfc9de;background:#ddd;text-align:center;font-weight:800">계</td>'+classes.map(c=>{const n=c[1].students.length;bTot+=n;if(banIsChess(c[1].level))bChess+=n;else bAce+=n;return '<td colspan="2" style="border:1px solid #cfc9de;background:#ddd;text-align:center;font-weight:800">'+n+'명</td>';}).join('')+'</tr>';
    h+='</tbody></table></div>';
    h+='<div style="margin-top:5px;font-size:12px;font-weight:800;color:#2a2440">CHESS <span style="color:#c24a4a">'+bChess+'</span> · ACE <span style="color:#356fb2">'+bAce+'</span> · 총 '+bTot+'명</div>';
    h+='</div>';
    gChess+=bChess; gAce+=bAce; gTot+=bTot;
  });
  h+='</div>';
  if(bus.length) h+='<div style="margin-top:8px;padding:12px 16px;background:#faf8ff;border:1px solid #ece8f5;border-radius:12px;font-weight:800;font-size:14px;color:#2f3138">전체 · CHESS <span style="color:#c24a4a">'+gChess+'</span>명 · ACE <span style="color:#356fb2">'+gAce+'</span>명 · <span style="color:#8b6ee8">총 '+gTot+'명</span> <span style="font-weight:700;color:#a9a2b6">· 이 학기 이 분원 재원 '+recs.length+'명</span></div>';
  c.innerHTML=h;
}
function banIsChess(lv){ return /^(IS|DS|LS|MS)/.test(String(lv||'').toUpperCase()); }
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
    const brId=banScope(), semId=state.semId;
    const bus=banCollect(brId, semId);
    if(!bus.length){ toast('내보낼 표가 없어요','err'); return; }
    const brName=(db.branches.find(b=>b.id===brId)||{}).name||'분원';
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
/* ---- 경영 분석: 학기→달력월 매핑 + 기간 필터 (기존 monthlyClosing 재사용) ---- */
function mgScope(){ if(session.role!=='admin') return session.branchId; return (state.mgBranch && state.mgBranch!=='all') ? state.mgBranch : null; }
function mgBranchList(){ const sc=mgScope(); if(sc) return db.branches.filter(b=>b.id===sc); return session.role==='admin' ? db.branches : db.branches.filter(b=>b.id===session.branchId); }
function mgSetBranch(v){ state.mgBranch=v; render(); }
/* ── 신규생 비교 (경영 분석 맨 위, 본사 전용) ──────────────────────────────────
   이사님 요청(2026-12-01): 이번 학기 · 직전 학기 · 작년 같은 학기의 신규생을 분원별로 비교.
   · 신규생 = 인원 현황의 '신입'과 같은 기준 — 그 학기 정규반 기록 중 입학일이 있고 전입이 아닌 학생(신규·복귀).
     (인원 현황과 숫자가 달라 보이면 안 되기 때문에 같은 식을 쓴다: enrollMonth(r)!=null && !r.transferIn)
   · 이번 학기는 명단이 아직 다 안 올라와 늘 작게 나온다. 그래서 '개강 후 30일' 토글을 둔다 —
     개강일(그 학기 첫 달 1일)로부터 30일 안에 입학한 학생만 세어 세 학기를 같은 조건으로 비교한다.
     개강 전달 말(11/30 같은 날)은 enrollMonth 와 같은 기준으로 개강일로 본다.
   · 그 분원·학기에 기록이 하나도 없으면 0이 아니라 '자료 없음'(새로 연 분원이거나 아직 업로드 전). */
function nwPrevYearSem(semId){ const m=String(semId||'').match(/sem_(\d+)_(\w+)/); return m?'sem_'+(+m[1]-1)+'_'+m[2]:null; }
function nwSemStart(semId){
  const m=String(semId||'').match(/sem_(\d+)_(\w+)/); if(!m) return null;
  const mo={spring:3,summer:6,fall:9,winter:12}[m[2]]; return mo?new Date(+m[1],mo-1,1):null;
}
/* 퇴원일 — 기록의 퇴원일, 없으면 퇴원 이동이력의 날짜(인원 현황과 같은 폴백) */
function nwWdDate(r){
  let dt=r.withdrawDate;
  if(!dt){ const mv=(db.studentMovements||[]).find(m=>m.studentId===r.studentId&&m.branchId===r.branchId&&m.semesterId===r.semesterId&&m.type==='withdraw'); dt=mv&&mv.date; }
  return dt?String(dt).slice(0,10):'';
}
/* 한 기록이 신규/퇴원 비교에 세어지는지 — 숫자(nwCount)와 퇴원생 명단(nwWdRows)이 같은 식을 써야 둘이 안 어긋난다 */
function nwMatch(r, st, lv, mode, wd){
  if(wd){ if(r.transfer || !(r.status==='withdraw'||(r.status==='active'&&r.withdrawDate))) return false; }   // 인원현황 학기 전체 퇴원과 같은 기준(전출 제외)
  else if(enrollMonth(r)==null || r.transferIn) return false;
  if(lv==='chess' && !isChess(r.className)) return false;
  if(lv==='ace' && isChess(r.className)) return false;
  if(mode==='d30'){
    const dt = wd ? nwWdDate(r) : r.enrollDate;   // 퇴원일 없으면 이동이력 날짜
    const m=String(dt||'').match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if(!m||!st) return false;
    const days=Math.round((new Date(+m[1],+m[2]-1,+m[3])-st)/86400000);
    if(days>30) return false;                                          // 개강 전(전달 말)은 개강일로 본다
  }
  return true;
}
function nwCount(branchId, semId, lv, mode, kind){
  const recs=recordsOf(branchId, semId);
  if(!recs.length) return null;                                   // 자료 없음
  const st=nwSemStart(semId), wd=kind==='wd';
  return recs.filter(r=>nwMatch(r,st,lv,mode,wd)).length;
}
function nwSet(k,v){ state[k]=v; render(); }
function nwPill(d,p,big,inv){
  if(d==null) return '<span class="nw-pl na">자료 없음</span>';
  const cls=d===0?'fl':((d>0)!==!!inv?'up':'dn'), ar=d>0?'▲':(d<0?'▼':'■');
  return '<span class="nw-pl '+cls+(big?' big':'')+'">'+ar+' '+Math.abs(d)+(p!=null?' <small>('+(p>0?'+':'')+p+'%)</small>':'')+'</span>';
}
/* ── 퇴원생 명단 (경영 분석 › 퇴원생 비교 맨 아래, 2026-12-09 운영자 요청) ─────────────────────
   위 숫자(nwCount)와 같은 기준(nwMatch)으로 뽑은 학생을 이름까지 보여준다 — 숫자를 눌러 확인하는 용도.
   · 분원 드롭다운(본사만) · 학년 드롭다운 · 퇴원사유 칩(항목별 필터) · 20명씩 끊어 보기 · 엑셀(필터 결과 전체)
   · 위의 '학기 전체/개강 후 30일'·'전체/CHESS/ACE' 토글도 그대로 따라간다(숫자와 명단이 같아야 해서).
   · 퇴원사유는 inwon-app 의 WITHDRAW_REASONS 와 같은 10개(+옛 분류). 두 파일에 같은 목록이 있으니 고치면 양쪽 다. */
const NW_REASONS=[['academy','타학원 이동'],['teacher','담임 불만'],['schedule','스케줄(시간이동 불가) / 폐강'],['peer','교우 관계'],['moving','이사 / 어학연수 / 캠프 / 여행(장기)'],['graduate','졸업'],['bus','차량 불만'],['fee','학원비 부담'],['grade','성적 불만족'],['health','건강상의 문제'],
  ['personal','개인 사유 (옛 분류)'],['burden','학습 부담 (옛 분류)'],['other','기타 (옛 분류)']];
const NW_REASON_MERGED={closed:'schedule'};
const NW_PAGE=20;
function nwReasonCode(c){ c=String(c||''); return NW_REASON_MERGED[c]||c; }
function nwReasonLabel(c){ c=nwReasonCode(c); const f=NW_REASONS.find(x=>x[0]===c); return f?f[1]:(c?'기타':'미기재'); }
/* 학년은 초1~고3 전부 쓴다(예전엔 초5~중3 다섯 개만 알아서 저학년 학생이 학년 칸이 비고 드롭다운에도 안 떴다).
   학생 기록의 학년 → 학생 정보의 학년 → 그래도 없으면 반 이름 속 학년(E5·M1)으로 읽는다. 끝내 못 읽으면 '' = 학년 미상. */
function nwGradeKey(r,st){
  const ex={E5:'초5',E6:'초6',M1:'중1',M2:'중2',M3:'중3'};
  const ok=k=>GRADE_ORDER.indexOf(k)>=0;   // gradeKey 는 못 읽으면 '기타'/원문을 돌려주므로 초1~고3 일 때만 인정
  let k=gradeKey(String((r&&r.grade)||'')); if(ok(k)) return k;
  k=gradeKey(String((st&&st.grade)||'')); if(ok(k)) return k;
  const m=String((r&&(r.classLabel||r.className))||'').match(/(?:^|[_\/\s])(E[56]|M[123])(?=$|[_\/\s(])/i);
  return m?ex[m[1].toUpperCase()]:'';
}
function nwSchoolShort(sc){ let s=String(sc||'').replace('초등학교','초').replace('중학교','중').replace('고등학교','고'); if(s.startsWith('수원')&&s.length>3) s=s.slice(2); return s; }
function nwWdRows(cur, lv, mode){
  const st=nwSemStart(cur), out=[];
  branchList().forEach(b=>recordsOf(b.id,cur).forEach(r=>{
    if(!nwMatch(r,st,lv,mode,true)) return;
    const s=getStudent(r.studentId)||{}, gk=nwGradeKey(r,s);
    out.push({ br:b.id, brName:b.name, name:s.name||'(이름 없음)', school:nwSchoolShort(s.school), gk, gr:gk,
      cls:r.classLabel||r.className||'', teacher:r.teacher||'', date:nwWdDate(r), rc:nwReasonCode(r.withdrawReason), reason:nwReasonLabel(r.withdrawReason), memo:r.withdrawMemo||'' });
  }));
  out.sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(a.name).localeCompare(String(b.name),'ko'));
  return out;
}
/* 분원·학년으로 거른 뒤(사유 칩 숫자용) → 사유까지 거른 것(표·엑셀용) */
function nwWdFiltered(cur,lv,mode){
  const all=nwWdRows(cur,lv,mode), br=state.wdBr||'all', gr=state.wdGr||'all', rc=state.wdRc||'all';
  const base=all.filter(x=>(br==='all'||x.br===br)&&(gr==='all'||(gr==='-'?!x.gk:x.gk===gr)));
  return { all, base, list: rc==='all'?base:base.filter(x=>(x.rc||'')===rc) };
}
function nwWdSet(k,v){ state[k]=v; state.wdPage=0; render(); }
function nwWdPage(n){ state.wdPage=n; render(); }
function nwWdListHtml(cur,lv,mode){
  const F=nwWdFiltered(cur,lv,mode), brs=branchList(), admin=brs.length>1;
  if(!F.all.length) return '<div class="wl"><div class="wl-hd"><h4>퇴원생 명단</h4></div><div class="wl-empty">이 조건에 해당하는 퇴원생이 없습니다</div></div>';
  const br=state.wdBr||'all', gr=state.wdGr||'all', rc=state.wdRc||'all';
  const grs=GRADE_ORDER.filter(k=>F.all.some(x=>x.gk===k));
  if(F.all.some(x=>!x.gk)) grs.push('-');
  const opt=(v,l,cur_)=>'<option value="'+esc(v)+'"'+(v===cur_?' selected':'')+'>'+esc(l)+'</option>';
  let sel='<div class="wl-fl">';
  if(admin) sel+='<label>분원<select onchange="nwWdSet(\'wdBr\',this.value)">'+opt('all','전체 분원',br)+brs.map(b=>opt(b.id,b.name,br)).join('')+'</select></label>';
  sel+='<label>학년<select onchange="nwWdSet(\'wdGr\',this.value)">'+opt('all','전체 학년',gr)+grs.map(k=>opt(k,k==='-'?'학년 미상':k,gr)).join('')+'</select></label>';
  /* 퇴원사유 — 칩 열네 개가 줄줄이 늘어서 번잡하다는 지적(2026-12-09)으로 드롭다운으로 합쳤다. 괄호 안은 분원·학년으로 거른 인원 */
  const cnt=new Map(); F.base.forEach(x=>cnt.set(x.rc||'',(cnt.get(x.rc||'')||0)+1));
  const order=NW_REASONS.map(x=>x[0]).concat(['']);
  sel+='<label>퇴원사유<select onchange="nwWdSet(\'wdRc\',this.value)">'+opt('all','전체 사유 ('+F.base.length+')',rc)
    +order.filter(c=>cnt.get(c)).map(c=>opt(c,(c?nwReasonLabel(c):'미기재')+' ('+cnt.get(c)+')',rc)).join('')+'</select></label>'
    +'<button class="wl-xl" onclick="nwWdExport()">엑셀 다운로드</button></div>';
  const chips='';
  const pages=Math.max(1,Math.ceil(F.list.length/NW_PAGE)); let pg=Math.min(state.wdPage||0,pages-1); if(pg<0) pg=0;
  const rows=F.list.slice(pg*NW_PAGE,pg*NW_PAGE+NW_PAGE);
  const tbl='<div class="nw-tw"><table class="wl-t"><thead><tr><th>No</th>'+(admin?'<th>분원</th>':'')+'<th>이름</th><th>학교·학년</th><th>반</th><th>담임</th><th>퇴원일</th><th>퇴원사유</th><th>메모</th></tr></thead><tbody>'
    +(rows.length?rows.map((x,i)=>'<tr><td class="no">'+(pg*NW_PAGE+i+1)+'</td>'+(admin?'<td>'+esc(x.brName)+'</td>':'')+'<td class="nm">'+esc(x.name)+'</td><td>'+esc(nwSchoolShort(x.school)+(x.gr?' · '+x.gr:'')||'-')+'</td>'+'<td class="cl">'+esc(x.cls)+'</td><td>'+esc(x.teacher)+'</td><td class="dt">'+esc(x.date||'-')+'</td><td><span class="wl-rs r-'+(x.rc||'none')+'">'+esc(x.reason)+'</span></td><td class="mm">'+esc(x.memo)+'</td></tr>').join('')
      :'<tr><td colspan="'+(admin?9:8)+'" class="wl-empty">조건에 맞는 학생이 없습니다</td></tr>')+'</tbody></table></div>';
  let pgr='';
  if(pages>1){
    const nums=[]; for(let i=0;i<pages;i++){ if(i===0||i===pages-1||Math.abs(i-pg)<=2) nums.push(i); else if(nums[nums.length-1]!==-1) nums.push(-1); }
    pgr='<div class="wl-pg"><button '+(pg===0?'disabled':'onclick="nwWdPage('+(pg-1)+')"')+'>‹</button>'
      +nums.map(i=>i===-1?'<span class="dot">…</span>':'<button class="'+(i===pg?'on':'')+'" onclick="nwWdPage('+i+')">'+(i+1)+'</button>').join('')
      +'<button '+(pg===pages-1?'disabled':'onclick="nwWdPage('+(pg+1)+')"')+'>›</button><span class="inf">'+F.list.length+'명 · '+NW_PAGE+'명씩</span></div>';
  } else pgr='<div class="wl-pg"><span class="inf">'+F.list.length+'명</span></div>';
  return '<div class="wl"><div class="wl-hd"><h4>퇴원생 명단</h4><div class="nw-sub">'+esc(semNameFromId(cur))+' · 위 숫자와 같은 기준 · 전출 제외</div></div>'+sel+chips+tbl+pgr+'</div>';
}
async function nwWdExport(){
  try{
    if(typeof ExcelJS==='undefined' || typeof wdBuildWorkbook!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
    const cur=prevSemId(state.semId), lv=state.nwLvWd||'all', mode=state.nwModeWd||'all';
    const F=nwWdFiltered(cur,lv,mode); if(!F.list.length){ toast('내보낼 학생이 없어요','err'); return; }
    const brs=branchList(), br=state.wdBr||'all', gr=state.wdGr||'all', rc=state.wdRc||'all';
    const brName=br==='all'?(brs.length>1?'전체 분원':(brs[0]||{}).name||''):((brs.find(b=>b.id===br)||{}).name||'');
    const filters=[brName, gr==='all'?'전체 학년':(gr==='-'?'학년 미상':gr), rc==='all'?'전체 사유':(rc?nwReasonLabel(rc):'사유 미기재'), lv==='all'?'CHESS+ACE':lv.toUpperCase(), mode==='d30'?'개강 후 30일':'학기 전체'];
    const wb=wdBuildWorkbook(ExcelJS,{ title:'퇴원생 명단', sem:semNameFromId(cur), filters, multiBranch:brs.length>1&&br==='all', reasons:NW_REASONS.map(x=>x[1]).concat([]), rows:F.list });
    const buf=await wb.xlsx.writeBuffer();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download='퇴원생명단_'+semNameFromId(cur).replace(/\s+/g,'')+(br==='all'?'':'_'+brName)+'.xlsx';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    toast('엑셀을 다운로드했습니다','ok');
  }catch(e){ console.error(e); toast('엑셀 생성 실패','err'); }
}
/* 신규생·퇴원생 비교를 나란히 — 퇴원은 늘어나면 나쁜 것이라 증감 색을 반대로(늘면 분홍) */
/* 본사는 전 분원, 분원 계정은 자기 분원 것만(branchList) — 2026-12-07 분원 요청. 담임은 안 보임 */
function nwCompareHtml(){ if(session.role==='teacher') return ''; return nwBlock('new')+nwBlock('wd'); }
function nwBlock(kind){
  const wd=kind==='wd', K=wd?'Wd':'', W=wd?'퇴원생':'신규생';
  /* 퇴원생은 한 학기 밀려서 본다 — 겨울 신규생과 맞대는 건 겨울에 나간 사람이 아니라 '직전 가을학기 퇴원'이라서(운영자 2026-12-01) */
  const cur=wd?prevSemId(state.semId):state.semId, prev=prevSemId(cur), ly=nwPrevYearSem(cur);
  const lv=state['nwLv'+K]||'all', mode=state['nwMode'+K]||'all';
  const brs=branchList();   // 본사=전 분원, 분원 계정=자기 분원 — 아래 분원 선택과 무관
  const rows=brs.map(b=>({b, c:nwCount(b.id,cur,lv,mode,kind), p:nwCount(b.id,prev,lv,mode,kind), y:nwCount(b.id,ly,lv,mode,kind)}));
  const sum=k=>{ const v=rows.map(r=>r[k]).filter(x=>x!=null); return v.length?v.reduce((a,x)=>a+x,0):null; };
  const T={c:sum('c'), p:sum('p'), y:sum('y')};
  const dlt=(a,b)=> (a==null||b==null) ? null : a-b;
  const pct=(a,b)=> (a==null||!b) ? null : Math.round((a-b)/b*100);
  const pill=(a,b,big)=> nwPill(dlt(a,b), pct(a,b), big, wd);
  const isCur=cur===currentSemester().id;
  const seg=(key,val,lab,now)=>'<span class="'+(now===val?'on':'')+'" onclick="nwSet(\''+key+'\',\''+val+'\')">'+lab+'</span>';
  const nm=id=>id?esc(semNameFromId(id)):'';
  let h='<div class="nw-card"><div class="nw-hd"><h3>'+W+' 비교</h3><div class="nw-sub">'+nm(cur)+' · '+(wd?'순수 퇴원 (전출 제외) · 선택한 학기('+nm(state.semId)+') 신규생과 맞대려고 직전 학기 기준':'신규+복귀 (전입 제외) · 인원 현황의 신입과 같은 기준')+'</div>'
    +'<div class="nw-tg"><div class="nw-seg">'+seg('nwMode'+K,'all','학기 전체',mode)+seg('nwMode'+K,'d30','개강 후 30일',mode)+'</div>'
    +'<div class="nw-seg">'+seg('nwLv'+K,'all','전체',lv)+seg('nwLv'+K,'chess','CHESS',lv)+seg('nwLv'+K,'ace','ACE',lv)+'</div></div></div>';
  h+='<div class="nw-hero"><div class="nw-main"><div class="l">'+nm(cur)+' '+W+(isCur?' <i>진행 중</i>':'')+'</div><div class="n">'+(T.c==null?'—':T.c)+'<small>명</small></div></div>'
    +'<div class="nw-side"><div class="s"><div class="l">작년 같은 학기('+nm(ly)+') '+(T.y==null?'자료 없음':T.y+'명')+' 대비</div>'+pill(T.c,T.y,true)+'</div>'
    +'<div class="s"><div class="l">직전 학기('+nm(prev)+') '+(T.p==null?'자료 없음':T.p+'명')+' 대비</div>'+pill(T.c,T.p,true)+'</div></div></div>';
  if(brs.length>1){
    h+='<div class="nw-grid">'+rows.map(r=>'<div class="nw-bc"><div class="bn">'+esc(r.b.name)+'</div><div class="bv">'+(r.c==null?'—':r.c)+'</div>'
      +'<div class="bl">작년 같은 학기 '+(r.y==null?'—':r.y)+'</div>'+pill(r.c,r.y)+'<div class="bl2">직전 학기 '+(r.p==null?'—':r.p)+'</div></div>').join('')+'</div>';
  }
  h+='<div class="nw-tw"><table class="nw-t"><thead><tr><th>분원</th><th class="cn">이번 학기<span>'+nm(cur)+'</span></th><th>직전 학기<span>'+nm(prev)+'</span></th><th>작년 같은 학기<span>'+nm(ly)+'</span></th><th>직전 대비</th><th>작년 대비</th></tr></thead><tbody>'
    +rows.map(r=>'<tr><td>'+esc(r.b.name)+'</td><td class="cn">'+(r.c==null?'—':r.c)+'</td><td>'+(r.p==null?'—':r.p)+'</td><td>'+(r.y==null?'—':r.y)+'</td><td>'+pill(r.c,r.p)+'</td><td>'+pill(r.c,r.y)+'</td></tr>').join('')
    +'<tr class="sum"><td>합계</td><td class="cn">'+(T.c==null?'—':T.c)+'</td><td>'+(T.p==null?'—':T.p)+'</td><td>'+(T.y==null?'—':T.y)+'</td><td>'+pill(T.c,T.p)+'</td><td>'+pill(T.c,T.y)+'</td></tr></tbody></table></div>';
  h+='<div class="nw-note">'+(mode==='d30'?'개강일(그 학기 첫 달 1일)부터 30일 안에 '+(wd?'퇴원한':'입학한')+' 학생만 세어 세 학기를 같은 조건으로 비교합니다. ':'이번 학기는 명단이 아직 다 올라오지 않았다면 작게 보일 수 있어요. ')
    +'자료 없음 = 그 학기 명단이 아직 없는 분원(새로 연 분원이거나 업로드 전)</div>';
  if(wd) h+=nwWdListHtml(cur,lv,mode);   // 퇴원생 명단(분원·학년·사유 필터, 20명씩, 엑셀)
  return h+'</div>';
}
/* 축 눈금 정리 — 500 등 깔끔한 단위로 (1·2·2.5·5 ×10ⁿ) */
function mgNice(maxVal, targetTicks, unit){ targetTicks=targetTicks||5;
  if(unit){ if(!(maxVal>0)) return {max:unit,step:unit}; let step=unit, max=Math.ceil(maxVal/step)*step; while(max/step>7){ step+=unit; max=Math.ceil(maxVal/step)*step; } return {max,step}; }
  if(!(maxVal>0)) return {max:1,step:1};
  const raw=maxVal/targetTicks; const mag=Math.pow(10,Math.floor(Math.log10(raw))); const norm=raw/mag;
  const nn = norm<=1?1 : norm<=2?2 : norm<=2.5?2.5 : norm<=5?5 : 10;
  const step=nn*mag; return { max:Math.ceil(maxVal/step)*step, step };
}
/* fromK~toK 사이 달력 월 목록 (yyyymm) */
function mgEnumMonths(fromK,toK){ const out=[]; let y=Math.floor(fromK/100), m=fromK%100; while(y*100+m<=toK){ out.push(y*100+m); m++; if(m>12){m=1;y++;} } return out; }
function semCalMonths(semId){
  const mm=String(semId).match(/sem_(\d+)_(\w+)/); if(!mm) return [];
  const y=+mm[1], s=mm[2];
  if(s==='winter') return [{y,m:12},{y:y+1,m:1},{y:y+1,m:2}];
  if(s==='spring') return [{y,m:3},{y,m:4},{y,m:5}];
  if(s==='summer') return [{y,m:6},{y,m:7},{y,m:8}];
  if(s==='fall')   return [{y,m:9},{y,m:10},{y,m:11}];
  return [];
}
/* 학기 목록 + 실제 학생 기록에 있는 학기 id 전부 (진행중 학기·목록 누락 학기도 포함) */
function mgSemIds(){ const ids={}; (db.semesters||[]).forEach(s=>{ if(s&&s.id) ids[s.id]=1; }); (db.semesterRecords||[]).forEach(r=>{ if(r&&r.semesterId) ids[r.semesterId]=1; }); return Object.keys(ids); }
function mgAllMonths(){ const set={}; mgSemIds().forEach(id=>semCalMonths(id).forEach(c=>set[c.y*100+c.m]={y:c.y,m:c.m})); return Object.values(set).sort((a,b)=>(a.y*100+a.m)-(b.y*100+b.m)); }
function mgKey(o){ return o.y*100+o.m; }
function mgLabel(o){ return String(o.y).slice(2)+'.'+String(o.m).padStart(2,'0'); }
function ymKey(s){ const m=String(s||'').match(/(\d{4})-(\d{1,2})/); return m?parseInt(m[1],10)*100+parseInt(m[2],10):null; }
/* 퇴원 연월키 — 기록의 withdrawDate 우선, 없으면 이동이력(studentMovements) 날짜 (withdrawMonth와 동일한 폴백) */
function mgWKey(r){ if(r.withdrawDate) return ymKey(r.withdrawDate);
  const mv=(db.studentMovements||[]).find(m=>m.studentId===r.studentId && m.branchId===r.branchId && m.semesterId===r.semesterId && m.type==='withdraw');
  return (mv&&mv.date)?ymKey(mv.date):null; }
/* 실제 날짜 기준 월별 재원/퇴원율 — 학기초(enroll_date null) 관습에 안 의존 (여름처럼 전원 enroll_date 있어도 정상) */
function mgMonthStats(recs, calMonths){
  const firstK=calMonths[0].y*100+calMonths[0].m, lastK=calMonths[calMonths.length-1].y*100+calMonths[calMonths.length-1].m;
  return calMonths.map(cm=>{ const K=cm.y*100+cm.m; let reg=0, base=0, wd=0;
    recs.forEach(r=>{ const eK=r.enrollDate?ymKey(r.enrollDate):0; if(eK===null||eK>K) return;  // 이 달 이후 입학 = 아직 없음
      let wK=mgWKey(r);
      if(wK!==null){ if(wK<firstK) wK=firstK; else if(wK>lastK) wK=lastK; }  // 학기 범위 밖 퇴원일(정리날짜 등)은 학기 경계 달로 귀속
      if(wK===null||wK>K) reg++;          // 월말 재원: 이 달 말까지 안 나감
      if(wK===null||wK>=K) base++;        // 월초+신규(그 달 재적): 분모
      if(wK===K && !r.transfer) wd++;     // 이 달 순수 퇴원
    });
    return { y:cm.y, m:cm.m, k:K, reg, rate: base>0 ? wd/base*100 : 0 };
  });
}
function mgTrend(fromK,toK){ const scope=mgScope(); const seen={};
  mgSemIds().forEach(semId=>{ const cal=semCalMonths(semId); if(!cal.length) return;
    const recs=db.semesterRecords.filter(r=>r.semesterId===semId && (r.kind||'regular')!=='exam' && (!scope||r.branchId===scope));
    mgMonthStats(recs, cal).forEach(s=>{ if(s.k<fromK||s.k>toK) return; seen[s.k]={k:s.k,y:s.y,m:s.m,reg:s.reg,rate:s.rate}; });
  });
  return Object.keys(seen).map(Number).sort((a,b)=>a-b).map(k=>seen[k]);
}
function mgLt(fromK,toK){ const scope=mgScope(); const by={};
  reservations.forEach(r=>{ if(scope&&r.branch_id!==scope) return; const ym=String(r.reserved_date||'').slice(0,7); if(!/^\d{4}-\d{2}$/.test(ym)) return;
    const k=parseInt(ym.slice(0,4),10)*100+parseInt(ym.slice(5,7),10); if(k<fromK||k>toK) return; (by[k]=by[k]||[]).push(r); });
  return Object.keys(by).map(Number).sort((a,b)=>a-b).map(k=>Object.assign({k,y:Math.floor(k/100),m:k%100}, ltMetrics(by[k])));
}
function mgSvgLine(pts, valOf, opt){ opt=opt||{};
  if(!pts.length) return '<div style="color:#a9a2b6;font-size:13px;padding:34px 0;text-align:center">이 기간엔 데이터가 없어요</div>';
  const W=520,H=210,L=46,R=14,T=16,B=28, iw=W-L-R, ih=H-T-B;
  const vals=pts.map(valOf); const col=opt.color||'#2a78d6'; const n=pts.length;
  const nz=mgNice(Math.max(opt.floor||0, ...vals), 5, opt.unit); const max=nz.max, step=nz.step;
  const x=i=> n===1?L+iw/2 : L+iw*(i/(n-1)); const y=v=> T+ih*(1-v/max);
  let g=''; for(let val=0; val<=max+1e-9; val+=step){ const yy=y(val); g+='<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e1e0d9"/><text x="'+(L-8)+'" y="'+(yy+3)+'" font-size="10" fill="#898781" text-anchor="end">'+(opt.fmt?opt.fmt(val):Math.round(val))+'</text>'; }
  let d=''; vals.forEach((v,i)=>d+=(i?'L':'M')+x(i)+' '+y(v)+' ');
  let dots=''; pts.forEach((p,i)=>{ const v=vals[i]; dots+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.4" fill="#fff" stroke="'+col+'" stroke-width="2"/>'
    +'<text x="'+x(i)+'" y="'+(y(v)-9)+'" font-size="9.5" font-weight="800" fill="'+col+'" text-anchor="middle">'+(opt.fmt?opt.fmt(v):v)+'</text>'
    +'<text x="'+x(i)+'" y="'+(H-9)+'" font-size="9.5" fill="#898781" text-anchor="middle">'+mgLabel(p)+'</text>'; });
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;overflow:visible">'+g+'<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'+dots+'</svg>';
}
function mgSvgLt(rows){
  if(!rows.length) return '<div style="color:#a9a2b6;font-size:13px;padding:34px 0;text-align:center">이 기간엔 레벨테스트 데이터가 없어요</div>';
  const W=1040,H=240,L=34,R=118,T=14,B=30, iw=W-L-R, ih=H-T-B;
  const max=Math.max(1,Math.ceil(Math.max(...rows.map(r=>r.booked))*1.18));
  const gw=iw/rows.length, bw=Math.min(24,gw/4.6), gap=4; const y=v=>T+ih*(1-v/max);
  let g=''; for(let i=0;i<=4;i++){ const val=max*i/4, yy=y(val); g+='<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e1e0d9"/><text x="'+(L-6)+'" y="'+(yy+3)+'" font-size="10" fill="#898781" text-anchor="end">'+Math.round(val)+'</text>'; }
  const cols=['#b7d3f6','#5598e7','#184f95']; let bars='';
  rows.forEach((r,i)=>{ const cx=L+gw*i+gw/2, vals=[r.booked,r.attended,r.enrolled], sx=cx-(bw*3+gap*2)/2;
    vals.forEach((v,k)=>{ const bx=sx+k*(bw+gap), by=y(v), bh=T+ih-by; bars+='<rect x="'+bx+'" y="'+by+'" width="'+bw+'" height="'+Math.max(bh,1)+'" rx="3.5" fill="'+cols[k]+'"/><text x="'+(bx+bw/2)+'" y="'+(by-3)+'" font-size="9" font-weight="800" fill="#52514e" text-anchor="middle">'+v+'</text>'; });
    bars+='<text x="'+cx+'" y="'+(H-11)+'" font-size="10" fill="#898781" text-anchor="middle">'+mgLabel(r)+'</text>'; });
  const tb=rows.reduce((a,r)=>a+r.booked,0), ta=rows.reduce((a,r)=>a+r.attended,0), te=rows.reduce((a,r)=>a+r.enrolled,0), tbEnr=tb-rows.reduce((a,r)=>a+(r.failed||0)+(r.upcoming||0),0);   /* 등록률 분모는 대시보드와 같은 규칙: 예약 − 미통과 − 시험 예정 */ const rx=W-R+14;
  const sm='<text x="'+rx+'" y="'+(T+24)+'" font-size="10" fill="#898781">기간 합계</text>'
    +'<text x="'+rx+'" y="'+(T+48)+'" font-size="10" fill="#898781">참석률</text><text x="'+rx+'" y="'+(T+70)+'" font-size="20" font-weight="800" fill="#5598e7">'+(tb?Math.round(ta/tb*100):0)+'%</text>'
    +'<text x="'+rx+'" y="'+(T+104)+'" font-size="10" fill="#898781">등록률</text><text x="'+rx+'" y="'+(T+126)+'" font-size="20" font-weight="800" fill="#184f95">'+(tbEnr>0?Math.round(te/tbEnr*100):0)+'%</text>';
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;overflow:visible">'+g+bars+sm+'</svg>';
}
function mgSetRange(which,val){ val=+val;
  if(which==='fromY') state.mgFrom.y=val; else if(which==='fromM') state.mgFrom.m=val;
  else if(which==='toY') state.mgTo.y=val; else if(which==='toM') state.mgTo.m=val;
  render();
}
/* nextSemId는 파일 상단(43줄)에 정의됨 — 인자 없이 부르면 현재학기 기준 다음학기 반환.
   (예전엔 여기 중복 정의가 있어 인자 없는 호출이 undefined를 반환 → wait_semester가 비어 저장되는 버그였음) */
/* 레벨테스트 데이터가 있는 달 목록(yyyymm) */
function mgLtMonths(){ const set={}; reservations.forEach(r=>{ const ym=String(r.reserved_date||'').slice(0,7); if(/^\d{4}-\d{2}$/.test(ym)) set[parseInt(ym.slice(0,4),10)*100+parseInt(ym.slice(5,7),10)]=1; }); return Object.keys(set).map(Number).sort((a,b)=>a-b); }
function mgSetLtRange(which,val){ val=+val; if(which==='fromY') state.ltFrom.y=val; else if(which==='fromM') state.ltFrom.m=val; else if(which==='toY') state.ltTo.y=val; else if(which==='toM') state.ltTo.m=val; render(); }
function renderMgmtDash(c){
  if(!bookState.loaded){ c.innerHTML='<div style="padding:44px 0;text-align:center;color:#a9a2b6;font-size:13px">레벨테스트·대기 정보 불러오는 중…</div>'; ensureReservations().then(()=>{ if(state.view==='dashboard'&&state.dashView==='mgmt'){ const b=document.getElementById('dashBody'); if(b) renderMgmtDash(b); } }); return; }
  const allM=mgAllMonths();
  const _now=new Date(); const nowY=_now.getFullYear(), nowM=_now.getMonth()+1;
  if(!state.mgFrom||!state.mgTo){ const cur=semCalMonths(state.semId);
    state.mgFrom = cur.length ? {y:cur[0].y,m:cur[0].m} : {y:nowY,m:nowM};   // 시작: 고른 학기 시작 달
    // 끝: 오늘 · 지난 학기를 고르면 그 학기 마지막 달까지만 (안 그러면 엉뚱하게 길어진다)
    const last = cur.length ? cur[cur.length-1] : null;
    state.mgTo = (last && (last.y*100+last.m) < nowY*100+nowM) ? {y:last.y,m:last.m} : {y:nowY,m:nowM};
  }
  let fromK=mgKey(state.mgFrom), toK=mgKey(state.mgTo); if(fromK>toK){ const t=fromK; fromK=toK; toK=t; }
  const monthsList=mgEnumMonths(fromK,toK); const capped=monthsList.length>12; if(capped) fromK=monthsList[monthsList.length-12];  // 최대 12개월
  const trend=mgTrend(fromK,toK);
  // 레벨테스트 전용 기간 (6월부터 · 최대 6개월)
  const ltAll=mgLtMonths(); const ltFloorK=ltAll.length?ltAll[0]:202506; const ltLatestK=ltAll.length?ltAll[ltAll.length-1]:toK;
  if(!state.ltFrom||!state.ltTo){ state.ltFrom={y:nowY,m:6}; state.ltTo={y:nowY,m:Math.max(6,nowM)}; }  // 기본: 6월 ~ 현재 월
  let ltFromK=mgKey(state.ltFrom), ltToK=mgKey(state.ltTo); if(ltFromK>ltToK){ const t=ltFromK; ltFromK=ltToK; ltToK=t; }
  if(ltFromK<ltFloorK) ltFromK=ltFloorK;
  const ltList=mgEnumMonths(ltFromK,ltToK); const ltCapped=ltList.length>6; if(ltCapped) ltFromK=ltList[ltList.length-6];
  const lt=mgLt(ltFromK,ltToK);
  const ltYears=[...new Set(ltAll.map(k=>Math.floor(k/100)))]; if(!ltYears.length) ltYears.push(new Date().getFullYear());
  const ltYOpt=(selY)=>ltYears.map(y=>'<option value="'+y+'" '+(y===selY?'selected':'')+'>'+y+'</option>').join('');
  const ltMOpt=(selM)=>Array.from({length:12},(_,i)=>i+1).map(m=>'<option value="'+m+'" '+(m===selM?'selected':'')+'>'+m+'월</option>').join('');
  const years=[...new Set(allM.map(o=>o.y))]; if(!years.length) years.push(new Date().getFullYear());
  const yOpt=(selY)=>years.map(y=>'<option value="'+y+'" '+(y===selY?'selected':'')+'>'+y+'</option>').join('');
  const mOpt=(selM)=>Array.from({length:12},(_,i)=>i+1).map(m=>'<option value="'+m+'" '+(m===selM?'selected':'')+'>'+m+'월</option>').join('');
  const card='background:#fff;border:1px solid #ece8f5;border-radius:16px;padding:18px 20px;box-shadow:0 3px 14px rgba(80,70,120,.05);margin-bottom:16px';
  const h3s='margin:0 0 2px;font-size:15px;font-weight:800;color:#3a3742';
  const css='font-size:12px;color:#a9a2b6;font-weight:600;margin-bottom:12px';
  const sels='background:#f6f3fc;border:1px solid #e2dcf2;border-radius:8px;padding:5px 8px;font:inherit;font-weight:700;color:#8b6ee8;cursor:pointer';
  let html='';
  /* 신규생·퇴원생 비교는 아래 '기간·분원' 막대와 무관하다(그 막대는 재원·퇴원율 추이용) — 그래서 막대 위에 두고 분원도 항상 전체로 본다 */
  html+=nwCompareHtml();
  html+='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px;font-size:13px;font-weight:700;color:#7b7488">'
    +'<span>기간</span>'
    +'<select onchange="mgSetRange(\'fromY\',this.value)" style="'+sels+'">'+yOpt(state.mgFrom.y)+'</select>'
    +'<select onchange="mgSetRange(\'fromM\',this.value)" style="'+sels+'">'+mOpt(state.mgFrom.m)+'</select>'
    +'<span>~</span>'
    +'<select onchange="mgSetRange(\'toY\',this.value)" style="'+sels+'">'+yOpt(state.mgTo.y)+'</select>'
    +'<select onchange="mgSetRange(\'toM\',this.value)" style="'+sels+'">'+mOpt(state.mgTo.m)+'</select>'
    +(session.role==='admin' ? '<span style="margin-left:8px">분원</span><select onchange="mgSetBranch(this.value)" style="'+sels+'"><option value="all" '+((!state.mgBranch||state.mgBranch==='all')?'selected':'')+'>전체</option>'+(db.branches||[]).map(b=>'<option value="'+b.id+'" '+(state.mgBranch===b.id?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select>' : '')
    +(capped ? '<span style="color:#a9a2b6;font-weight:600;margin-left:6px">· 최대 12개월까지 표시</span>' : '')
    +'</div>';
  html+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">'
    +'<div style="'+card+'"><h3 style="'+h3s+'">재원 추이</h3><div style="'+css+'">월별 재원 수</div>'+mgSvgLine(trend,p=>p.reg,{color:'#2a78d6',unit:(mgScope()?100:500)})+'</div>'
    +'<div style="'+card+'"><h3 style="'+h3s+'">퇴원율 추이</h3><div style="'+css+'">월별 퇴원율(%) · 낮을수록 좋음</div>'+mgSvgLine(trend,p=>Math.round(p.rate*10)/10,{color:'#d03b3b',floor:6,fmt:v=>v.toFixed(1)+'%'})+'</div>'
    +'</div>';
  html+='<div style="'+card+'">'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><div><h3 style="'+h3s+'">레벨테스트 — 달별 예약 · 참석 · 등록</h3><div style="'+css+'">월별 전환 현황 · 레벨테스트 전용 기간</div></div>'
    +'<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;font-weight:700;color:#7b7488">'
    +'<select onchange="mgSetLtRange(\'fromY\',this.value)" style="'+sels+'">'+ltYOpt(state.ltFrom.y)+'</select>'
    +'<select onchange="mgSetLtRange(\'fromM\',this.value)" style="'+sels+'">'+ltMOpt(state.ltFrom.m)+'</select>'
    +'<span>~</span>'
    +'<select onchange="mgSetLtRange(\'toY\',this.value)" style="'+sels+'">'+ltYOpt(state.ltTo.y)+'</select>'
    +'<select onchange="mgSetLtRange(\'toM\',this.value)" style="'+sels+'">'+ltMOpt(state.ltTo.m)+'</select>'
    +'<span style="color:#a9a2b6;font-weight:600">· 최대 6개월</span></div></div>'
    +'<div style="display:flex;gap:14px;margin:8px 0;font-size:11.5px;font-weight:700;color:#7b7488">'
    +'<span><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:#b7d3f6;margin-right:4px;vertical-align:middle"></i>예약</span>'
    +'<span><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:#5598e7;margin-right:4px;vertical-align:middle"></i>참석</span>'
    +'<span><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:#184f95;margin-right:4px;vertical-align:middle"></i>등록</span></div>'
    +mgSvgLt(lt)+'</div>';
  c.innerHTML=html;
}

/* ============================================================================
   전형 현황 — '다음 학기 입학을 목표로 본 레벨테스트'의 결과만 모아 본다.
   예약 → 참석 → 합격 → 대기 → 등록까지. 학기 중간에 보고 바로 등록한 건은 안 들어온다.

   어느 전형인지는 학생이 아니라 '날짜'로 정해진다(lt_exam_days).
   분원이 캘린더에서 그 날짜의 스위치를 켜두면 그날 예약자가 통째로 그 전형이 된다.

   숫자는 전부 예약 데이터에서 세어 나온다 — 참석·노쇼·취소·미통과·등록은
   이미 예약마다 기록돼 있으므로 따로 입력받지 않는다.

   과거 데이터: 예전 코드가 등록 처리 때 wait_semester를 지워버려 '어느 학기 대기였는지'가
   사라진 건이 있다. studentMovements의 memo='레벨테스트 대기→등록'으로 알아내서
   그 학생의 '예약'을 전형으로 잡는다 — 새 행을 만들지 않아야 캘린더 건수와 맞는다.
   ============================================================================ */
function jhRank(id){ const m=String(id||'').match(/sem_(\d+)_(\w+)/); if(!m) return 0; return (+m[1])*10+({spring:1,summer:2,fall:3,winter:4}[m[2]]||0); }
function jhSetSem(v){ state.jhSem=v; render(); }
/* 전형 학기 탭 — '전형 데이터가 실제로 있는 학기'만 만든다.
   예전엔 db.semesters(학기 표)를 통째로 넣었는데, 겨울 등록을 한 번 잘못 누르면
   그 순간 semesters에 겨울학기 행이 생기고 빈 겨울 탭이 영영 박혀 있었다.
   근거는 셋뿐이다 — 대기 학기가 찍힌 예약 / 대기→등록 이동기록 / 전형·설명회로 켠 날짜. */
function jhSemOptions(){
  const ids={};
  reservations.forEach(r=>{ if(r.wait_semester) ids[r.wait_semester]=1; });
  (db.studentMovements||[]).forEach(m=>{ if(m.memo==='레벨테스트 대기→등록' && m.semesterId) ids[m.semesterId]=1; });
  examDays.forEach(x=>{ if(x.target_semester) ids[x.target_semester]=1; });
  if(state.jhSem) ids[state.jhSem]=1;                       // 지금 보고 있는 탭은 남긴다
  const out=Object.keys(ids).sort((a,b)=>jhRank(b)-jhRank(a));
  return out.length ? out : [nextSemId(state.semId)];       // 하나도 없으면 다음 학기 하나만
}
function jhSemId(){
  const opts=jhSemOptions();
  return (state.jhSem && opts.indexOf(state.jhSem)>=0) ? state.jhSem : opts[0];
}
/* 대상 학기의 직전 학기 = 전형을 치르는 기간.
   2026 가을 입학이면 2026 여름학기(6·7·8월)에 본 시험이 그 전형이다. */
function jhPrevSem(semId){
  const m=String(semId||'').match(/sem_(\d+)_(\w+)/); if(!m) return null;
  let y=+m[1]; const order=['spring','summer','fall','winter']; let i=order.indexOf(m[2]);
  i--; if(i<0){ i=3; y--; }
  return 'sem_'+y+'_'+order[i];
}
/* 전형 기간의 달 목록 ('2026-08' 형태) */
function jhWindow(semId){ const p=jhPrevSem(semId); return p ? semesterYM(p).map(o=>o.ym) : []; }
function jhInWindow(semId, ds){ return jhWindow(semId).indexOf(String(ds||'').slice(0,7))>=0; }
/* 등록한 학생이 반배정까지 끝났는가 —
   등록 처리 때 반을 안 고르면 '미배정'으로 저장된다. 그게 곧 '아직 확정 아님'이다. */
function jhRecOf(r, semId){
  const code=(r.code||'').trim(), nm=(r.name||'').trim();
  const isNew=x=> x.semesterId===semId && (x.kind||'regular')!=='exam' && x.status==='active'
    && (x.origin==='new' || x.origin==='return');
  // ① 회원코드로 학생을 찾고, 그 학생의 이 학기 신규생 기록
  const stu = code ? (db.students||[]).find(x=>x.code===code) : null;
  if(stu){
    const rec=(db.semesterRecords||[]).find(x=> x.studentId===stu.id && isNew(x));
    if(rec) return rec;
  }
  // ② 학생이 둘로 갈린 경우 — 예약의 회원코드와 명단의 회원코드가 다르면 ①이 빈손으로 돌아온다.
  //    같은 분원·같은 이름으로 신규생 기록이 딱 하나면 그 사람으로 본다(동명이인이면 포기).
  if(nm){
    const ids=new Set((db.students||[]).filter(x=>x.name===nm).map(x=>x.id));
    const hits=(db.semesterRecords||[]).filter(x=> ids.has(x.studentId) && x.branchId===r.branchId && isNew(x));
    if(hits.length===1) return hits[0];
    /* 같은 이름이 둘 이상이면 학부모 연락처가 같은 쪽이 그 사람이다(예약·명단 둘 다에 번호가 있을 때) */
    if(hits.length>1){
      const pk=phoneKeys(r.phone);
      if(pk.length){
        const byP=hits.filter(x=>{ const st=getStudent(x.studentId)||{}; return phoneKeys(st.parentPhone).some(k=>pk.indexOf(k)>=0); });
        if(byP.length===1) return byP[0];
      }
    }
    /* 같은 이름이 둘 이상이어도 학교·학년이 양쪽에 다 있고 한 명만 맞으면 그 사람으로 본다.
       예전엔 동명이인이면 무조건 포기해서, 명단에 멀쩡히 있는 탕정 김로아·김예린이 '명단 누락'으로 떴다.
       학교·학년으로도 못 가리면(예약에 적혀 있지 않거나 둘 다 맞는 경우) 틀리게 붙이는 것보다 낫기에 그대로 포기한다. */
    if(hits.length>1){
      const sk=jhSchoolKey(r.school), gk=jhGradeKey(r.grade);
      if(sk||gk){
        const nar=hits.filter(x=>{
          const st=getStudent(x.studentId)||{}, xs=jhSchoolKey(st.school), xg=jhGradeKey(st.grade);
          if(sk&&xs&&sk!==xs) return false;
          if(gk&&xg&&gk!==xg) return false;
          return !!((sk&&xs)||(gk&&xg));     // 비교할 수 있는 게 하나도 없으면 좁힌 게 아니다
        });
        if(nar.length===1) return nar[0];
        /* 학교 이름이 오타('한달물빛초' ↔ '한들물빛초')라 학교가 어긋나도, 학년만으로 한 명이 가려지면 그 사람으로 본다.
           탕정 김예린 — 예약에는 '한달물빛초'로 적혀 학교 비교에서 둘 다 탈락해 계속 명단 누락으로 남았다. */
        if(gk){
          const byG=hits.filter(x=>{ const xg=jhGradeKey((getStudent(x.studentId)||{}).grade); return xg&&xg===gk; });
          if(byG.length===1) return byG[0];
        }
      }
    }
  }
  return null;
}
/* 학교·학년 표기는 제각각이다 — '한들물빛초' '한들물빛초등학교' 는 같은 학교, '초5' '초등5' '5' 는 같은 학년 */
function jhSchoolKey(v){ return String(v||'').replace(/\s/g,'').toLowerCase().replace(/(초등학교|중학교|고등학교|초교|중교|초등|중등|고등|초|중|고)$/,''); }
function jhGradeKey(g){
  g=String(g||'').trim(); let m;
  if(m=g.match(/초\s*등?\s*(\d)/)) return '초'+m[1];
  if(m=g.match(/중\s*등?\s*(\d)/)) return '중'+m[1];
  if(m=g.match(/고\s*등?\s*(\d)/)) return '고'+m[1];
  if(m=g.match(/^(\d)$/))          return '초'+m[1];
  return g.replace(/\s/g,'').toLowerCase();
}
function jhAssigned(r, semId){ const rec=jhRecOf(r, semId); return !!(rec && rec.className && rec.className!=='미배정'); }
/* 학기 명단에는 있는데 입학일이 그 학기 달이 아닌 기록.
   인원 현황은 월별로 입학일을 보고 세기 때문에, 이런 학생은 어느 달에도 안 잡혀 사라진다. */
function jhBadDate(rec, semId){
  if(!rec || !rec.enrollDate) return false;
  const m=enrollMonth(rec); if(m==null) return false;
  return semesterMonths(semId).indexOf(m)<0;
}
/* 한 명의 최종 상태.
   ★ 학기 신규생 명단에 이미 들어와 있으면 예약에 뭐라고 찍혀 있든 '등록'이다.
     (분원이 대기로 둔 채 전체명단으로 올렸거나, 인원 현황에서 직접 넣은 경우가 있다) */
function jhOutcome(r, semId){
  if(r.status==='canceled')    return 'cancel';
  if(r.status==='noshow')      return 'noshow';
  if(r.status==='parent_only') return 'parent';
  if(jhRecOf(r, semId))            return 'enrolled';
  if(r.enrolled==='failed')        return 'fail';
  if(r.enrolled==='waiting_next')  return 'wait';
  if(r.enrolled==='not_enrolled')  return 'notenr';
  if(r.enrolled==='enrolled')      return 'enrolled';   // 명단엔 없음 → '명단 누락'으로 잡힌다
  return 'none';
}
function jhDays(semId){ return examDays.filter(x=> x.is_admission && x.target_semester===semId); }
/* 날짜 → 전형 구분. 설명회로 켠 날만 설명회, 나머지는 전부 개별.
   개별은 따로 켤 게 없다 — 다음학기 대기를 누른 순간 이미 다음 학기 대상이기 때문. */
function jhTrack(branchId, ds, semId){
  const e=examDays.find(x=> x.branch_id===branchId && edDs(x.exam_date)===edDs(ds)
    && x.is_briefing && (!x.target_semester || x.target_semester===semId));
  if(e) return { key:'b'+(e.briefing_no||1), brief:true, label:'설명회 '+(e.briefing_no||1)+'차', date:edDs(e.exam_date) };
  return { key:'ind', brief:false, label:'개별', date:'수시' };
}
/* 설명회를 켠 날은 그날 예약이 통째로 그 학기 전형이다.
   설명회 자체가 '다음 학기 모집' 행사라서 학생별로 다시 켤 이유가 없다.
   그날 온 학생을 '등록 완료'로 처리하면 다음 학기 신규생으로 자동 등록된다. */
const ADM_NONE='none';   // 설명회 날이라도 '이번 학기 등록이 맞다'고 못박은 예약
function edBriefOn(branchId, ds, semId){
  const e=edGet(branchId, ds);
  return !!(e && e.is_briefing && (!e.target_semester || e.target_semester===semId));
}
/* 전형 대상자 = 전형 기간(직전 학기)의 예약 전부
   + 기간 밖이라도 전형 날짜로 지정됐거나 이 학기 대기로 잡힌 예약
   + 예약이 사라진 과거 등록자(이동 기록으로 복원) */
function jhRows(semId){
  const out=[], seen={};
  /* 회원코드가 없는 예약은 이름으로 같은 학생을 묶는데, 이름만으로 묶으면 동명이인(탕정 김로아·김예린) 두 명이 한 줄로 합쳐져
     전형 인원이 그만큼 모자랐다(명단 137명인데 표에는 135). 이름 뒤에 학부모 연락처(없으면 학교)를 붙여 다른 사람은 따로 센다.
     같은 학생의 중복 예약은 번호가 같으니 예전처럼 한 줄로 묶인다. */
  const keyBase=(br,code,nm)=> String(br)+'|'+(code?('#'+code):('@'+(nm||'')));
  /* 이름 뒤에 붙이는 구분값은 '이 예약이 가리키는 겨울 명단의 그 학생'이 먼저다. 연락처·학교만 쓰면 같은 학생의 중복 예약
     (번호를 다르게 적었거나 한쪽이 비어 있는 예약)이 서로 다른 사람으로 갈려 인원이 부풀었다(탕정 137명인데 146).
     명단에서 못 찾은 예약만 연락처·학교로 가른다. */
  const key=(br,code,nm,ph,sc,gr)=>{
    if(code) return keyBase(br,code,nm);
    const rec=jhRecOf({code:'',name:nm,branchId:br,school:sc,grade:gr,phone:ph}, semId);
    return keyBase(br,code,nm)+'|'+(rec?('r'+rec.id):(phoneKeys(ph)[0]||jhSchoolKey(sc)));
  };
  const mk=(r,via)=>({ resId:r.id, branchId:r.branch_id, code:r.student_code||'', name:r.student_name||'',
    school:r.school||'', grade:r.grade||'', phone:r.parent_phone||'', date:edDs(r.reserved_date),
    status:r.status||'', enrolled:r.enrolled||'', waitSem:r.wait_semester||'', reason:r.not_enrolled_reason||'',
    via:via });
  // 같은 학생 예약이 두 건이면(중복 예약 등) 결과가 더 진전된 쪽을 남긴다.
  // 먼저 만난 걸 무조건 쓰면 '중복'으로 미등록 처리한 껍데기가 진짜 등록 건을 가려버린다.
  const pri=r=> r.enrolled==='enrolled'?5 : r.enrolled==='waiting_next'?4
    : r.enrolled==='not_enrolled'?3 : r.enrolled==='failed'?2
    : (r.status==='canceled'||r.status==='noshow')?0 : 1;
  const push=(o,src)=>{
    const k=key(o.branchId,o.code,o.name,o.phone,o.school,o.grade), p=pri(src||{});
    const cur=seen[k];
    if(cur){ if(p>cur.p){ out[cur.i]=o; cur.p=p; } return; }
    seen[k]={ i:out.length, p }; out.push(o);
  };
  // 전형 대상 = 예약에 '다음 학기 입학용'으로 표시했거나, 다음학기 대기를 누른 학생.
  // 같은 날에도 그 학기에 바로 등록하는 학생이 섞이므로 날짜로는 가르지 않는다.
  reservations.forEach(r=>{
    if(r.admission_semester===ADM_NONE) return;              // 전형에서 빼달라고 표시한 예약
    /* 시험 본 그 학기에 이미 신규생으로 등록해서 지금은 재원생(학기초)으로 다니는 학생은 이번 전형 대상이 아니다.
       설명회 날 시험을 본 학생 중 그 학기에 바로 등록한 학생이 '등록완료'인데 이번 학기엔 신규 명단에 없어서(이미 재원생이라)
       전부 '명단 누락'으로 떴다 — 운정2 겨울 16명. 다음 학기 대기(wait_semester)·전형 버튼(admission_semester)으로 이번 학기를
       가리킨 예약은 건드리지 않는다. */
    if(r.enrolled==='enrolled' && r.wait_semester!==semId && r.admission_semester!==semId){
      /* 시험 본 학기·시험 다음 학기·예약이 가리킨 대기 학기 중 어디서든 신규로 등록했다면 이번 학기 전형이 아니다.
         시험 날짜가 학기 마지막 주(8/25~8/27 같은)면 resSemIdOf 가 여름으로 읽어서, 가을에 등록한 학생이 안 걸러졌다. */
      const es=resSemIdOf(r), q={code:r.student_code||'',name:r.student_name||'',branchId:r.branch_id,school:r.school||'',grade:r.grade||'',phone:r.parent_phone||''};
      const earlier=[es, es&&nextSemId(es), r.wait_semester].filter((x,i,a)=>x && x!==semId && a.indexOf(x)===i);
      if(earlier.length && !jhRecOf(q, semId) && earlier.some(x=>jhRecOf(q, x))) return;
    }
    // 대기 학기가 비어 있는 예약도 '다음 학기 대기'로 본다 —
    // 원무 대기명단이 쓰는 규칙과 똑같이 맞춰야 두 화면 인원이 어긋나지 않는다.
    const wsem = r.wait_semester || (r.enrolled==='waiting_next' ? resNextSemId(r) : '');
    if(edBriefOn(r.branch_id, r.reserved_date, semId)) push(mk(r,'brief'), r);
    else if(r.admission_semester===semId)              push(mk(r,'btn'), r);
    else if(wsem===semId)                              push(mk(r,'wait'), r);
  });
  // 예전 버전이 등록 처리하면서 대기 기록을 지운 학생 — 이동 기록으로 알아낸다.
  // 새 행을 만들지 않고 '그 학생의 예약'을 전형으로 잡는다. 예약이 아예 없으면 건너뛴다.
  (db.studentMovements||[]).forEach(m=>{
    if(m.memo!=='레벨테스트 대기→등록' || m.semesterId!==semId) return;
    const stu=getStudent(m.studentId)||{};
    const mk2=keyBase(m.branchId, stu.code, stu.name);
    if(Object.keys(seen).some(k=> (k===mk2||k.indexOf(mk2+'|')===0) && seen[k].p>=4)) return;   // 이미 대기·등록 건으로 잡혀 있으면 그대로 둔다
    const cands=reservations.filter(x=> x.branch_id===m.branchId &&
      ((stu.code && x.student_code===stu.code) || (!stu.code && x.student_name===stu.name)));
    if(!cands.length) return;
    // 예약이 여러 건이면 결과가 살아 있는 쪽을 먼저 고른다. 같으면 이동일 직전 시험.
    const mv=edDs(m.date);
    const res=cands.slice().sort((a,b)=>{
      const d=pri(b)-pri(a); if(d) return d;
      const ab=edDs(a.reserved_date)<=mv, bb=edDs(b.reserved_date)<=mv;
      if(ab!==bb) return ab?-1:1;
      return edDs(a.reserved_date)<edDs(b.reserved_date)?1:-1;
    })[0];
    push(mk(res,'mv'), res);
  });
  return out;
}
/* 행 묶음 → 숫자. 전부 예약 기록에서 세어 나온다. */
function jhCount(rs, semId){
  const s={ book:rs.length, att:0, noshow:0, cancel:0, parent:0, fail:0, wait:0, enr:0, notenr:0, enrFix:0, enrMiss:0, enrBad:0 };
  rs.forEach(r=>{
    if(isAttended(r)) s.att++;
    const o=jhOutcome(r, semId);
    if(o==='noshow') s.noshow++; else if(o==='cancel') s.cancel++; else if(o==='parent') s.parent++;
    else if(o==='fail') s.fail++; else if(o==='wait') s.wait++;
    else if(o==='enrolled'){ s.enr++;
      const rec=jhRecOf(r, semId);
      if(!rec) s.enrMiss++;                       // 학기 명단에 아예 없음
      else if(jhBadDate(rec, semId)) s.enrBad++;  // 명단엔 있는데 입학일이 학기 밖
      else s.enrFix++;
    }
    else if(o==='notenr') s.notenr++;
  });
  s.decided = s.wait + s.enr + s.notenr;      // 결과 확정 = 등록·대기·미등록이 정해진 인원
  s.absent  = Math.max(0, s.book - s.att);    // 취소·노쇼·연락 없이 안 온 인원
  s.open    = Math.max(0, s.att - s.fail - s.decided);        // 분원이 결과를 아직 안 넣은 건
  s.rate = s.decided ? Math.round(s.enr/s.decided*100) : null;
  return s;
}
/* 회차 딱지 — 설명회 / 개별 / 날짜 미지정 */
function jhTrackChip(t){
  if(t.kind==='none' || t.key===null) return '<span class="jh-tk none" title="이 학생이 시험 본 날짜가 아직 전형으로 표시되지 않았습니다. 캘린더에서 그 날짜의 스위치를 켜주세요.">날짜 미지정</span>';
  if(t.kind==='ind' || t.key==='ind') return '<span class="jh-tk ind">개별</span>';
  return '<span class="jh-tk brief">'+esc(t.label)+'</span>';
}
/* 전형 현황 표 — 줄 강조·마우스오버는 클래스로 (인라인 배경이 hover를 이기지 않게) */
const JH_CSS='<style>'
+'.jh-card{background:#fff;border:1px solid #ece8f5;border-radius:16px;box-shadow:0 3px 14px rgba(80,70,120,.05);margin-bottom:16px;overflow:hidden}'
+'.jh-hd{padding:16px 20px 13px;border-bottom:1px solid #f3f0fa;display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}'
+'.jh-hd h3{margin:0;font-size:15px;font-weight:800;color:#3a3742}'
+'.jh-hd .why{font-size:12px;color:#a9a2b6;font-weight:600}'
+'.jh-conv{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:13px 20px;background:#f4f1fb;border-top:1px solid #ece8f5}'
+'.jh-conv .t{font-size:12.5px;font-weight:800;color:#5b41b5}'
+'.jh-conv .d{font-size:12.5px;color:#7b7488}.jh-conv .d b{font-weight:800;color:#3a3742}'
+'.jh-conv{background:linear-gradient(90deg,#f5f0ff,#fdf1f7)}'
+'.jh-conv .big{margin-left:auto;font-size:22px;font-weight:800;color:#c9457f;letter-spacing:-.02em}'
+'.jh-conv .big.shaky{color:#c2bcd0}'
+'.jh-conv .big.shaky::after{content:"?";font-size:13px;margin-left:2px;vertical-align:5px;color:#d9b483}'
+'.jh-conv .d em{font-style:normal;color:#a05f18;font-weight:700;margin-left:6px}'
+'.jh-t{border-collapse:collapse;width:100%;min-width:900px;font-size:13px}'
+'.jh-t .grp th{font-size:10px;font-weight:800;letter-spacing:.11em;color:#c8c2d6;padding:14px 10px 4px;text-align:center;border:0}'
+'.jh-t .grp th.gl{text-align:left}'
+'.jh-t thead tr:last-child th{font-size:11px;font-weight:800;color:#a9a2b6;text-align:center;padding:3px 10px 11px;border-bottom:1.5px solid #ddd5ef;white-space:nowrap}'
+'.jh-t thead tr:last-child th.l{text-align:left}'
+'.jh-t th.sep,.jh-t td.sep{border-left:1px solid #e8e3f3}'
+'.jh-t td{padding:0 10px;height:40px;border-bottom:1px solid #f4f1fb;text-align:center;white-space:nowrap;color:#7b7488;font-weight:700}'
+'.jh-t td.l{text-align:left}'
+'.jh-t tbody tr:hover td{background:#faf8fe}'
+'.jh-t tr.sec td{height:34px;padding-top:12px;background:none;border:0;font-size:10.5px;font-weight:800;letter-spacing:.11em;color:#c2bcd0;text-align:left}'
+'.jh-t tr.sec.first td{padding-top:2px}'
+'.jh-t tr.sec:hover td{background:none}'
+'.jh-t tr.br td{height:46px;font-size:13.5px;background:#f6f3fc;border-top:1px solid #fff;color:#6a6284}'
+'.jh-t tr.br td.l{font-weight:800;color:#3a3742;font-size:14.5px;text-align:left}'
+'.jh-t tr.br td.k{font-size:15px;font-weight:800;color:#3a3742}'
+'.jh-t tbody tr:hover td{background:#faf8fe}'
+'.jh-t tr.br:hover td{background:#f2eefb}'
+'.jh-t td .v-enr{color:#8570e0}.jh-t td .v-wait{color:#3d93c2}.jh-t td .v-notenr{color:#c96b90}'
+'.jh-t tr.br td .v-enr,.jh-t tr.br td .v-wait,.jh-t tr.br td .v-notenr,'
+'.jh-t tr.tot td .v-enr,.jh-t tr.tot td .v-wait,.jh-t tr.tot td .v-notenr{font-weight:800}'
+'.jh-t td.k.w{font-size:15px;font-weight:800;color:#3a3742}'
+'.jh-t tr.sub td{height:36px;font-size:12.5px;font-weight:400;color:#a09ab2}'
+'.jh-t tr.sub td.l{padding-left:38px;position:relative;text-align:left;font-weight:700;color:#7b7488}'
+'.jh-t tr.sub td.l::before{content:"";position:absolute;left:24px;top:0;bottom:50%;width:1px;background:#ded8ea}'
+'.jh-t tr.sub td.l::after{content:"";position:absolute;left:24px;top:50%;width:7px;height:1px;background:#ded8ea}'

+'.jh-t tr.sub td.l em{font-style:normal;font-weight:700;color:#7b7488}'
+'.jh-t tr.sub td.l span{color:#c2bcd0;margin-left:7px;font-size:11px}'
+'.jh-t tr.end td{border-bottom:1px solid #e8e3f3}'
+'.jh-t tr.tot td{height:52px;background:#fff;border-top:2px solid #ddd5ef;border-bottom:0;color:#3a3742;font-weight:800;font-size:14.5px}'
+'.jh-t tr.tot td.k{font-size:16px}'
+'.jh-t tr.tot:hover td{background:#fff}'
+'.jh-t .z{color:#ded8ea;font-weight:400}'
+'.jh-t .flag{display:inline-block;font-size:12.5px;font-weight:800;color:#a05f18}'
+'.jh-t .miss{display:inline-block;font-size:12px;font-weight:800;border-radius:7px;padding:2px 8px;background:#fdecf1;color:#b03a58}'
+'.jh-tk{display:inline-block;font-size:10.5px;font-weight:800;border-radius:6px;padding:2px 7px;white-space:nowrap}'
+'.jh-tk.brief{background:#f0ebfe;color:#5b41b5}.jh-tk.ind{background:#eaf2fc;color:#2f6cb5}.jh-tk.none{background:#fdf3e6;color:#e2953f}'
+'.jh-none{background:#f3f0fa;color:#a9a2b6;font-size:10.5px;font-weight:800;border-radius:6px;padding:2px 7px}'
+'.jh-l{border-collapse:collapse;width:100%;min-width:780px;font-size:12.5px}'
+'.jh-l th{text-align:left;font-size:11px;font-weight:800;color:#a9a2b6;padding:9px 10px;background:#faf8fe;border-bottom:1px solid #ece8f5;white-space:nowrap}'
+'.jh-l td{padding:9px 10px;border-bottom:1px solid #f3f0fa;white-space:nowrap;color:#7b7488}'
+'.jh-l td.nm{font-weight:800;color:#3a3742}.jh-l td.cd{font-family:monospace;font-size:11px;color:#a9a2b6}'
+'.jh-l td.rs{white-space:normal;color:#a9a2b6}'
+'.jh-l tbody tr:hover td{background:#faf8fe}'
+'.jh-l th.no,.jh-l td.no{width:38px;text-align:right;padding-right:4px;color:#c2bcd0;font-weight:700;font-variant-numeric:tabular-nums}'
+'.jh-fbar{display:flex;gap:9px;flex-wrap:wrap;align-items:center;padding:14px 20px 4px}'
+'.jh-q{flex:1 1 220px;min-width:180px;height:36px;border:1px solid #e8e3f3;border-radius:10px;padding:0 12px;font:inherit;font-size:13px;color:#3a3742;background:#faf8fe}'
+'.jh-q:focus{outline:2px solid #c9b8f7;outline-offset:-1px;background:#fff}'
+'.jh-sel{height:36px;border:1px solid #e8e3f3;border-radius:10px;padding:0 10px;font:inherit;font-size:12.5px;font-weight:700;color:#5b41b5;background:#faf8fe;cursor:pointer}'
+'.jh-chips{display:flex;gap:7px;flex-wrap:wrap;padding:10px 20px 14px}'
+'.jh-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #e8e3f3;background:#fff;border-radius:20px;padding:6px 13px;font:inherit;font-size:12.5px;font-weight:700;color:#7b7488;cursor:pointer;transition:.13s}'
+'.jh-chip b{font-size:12px;font-weight:800;color:#a9a2b6;font-variant-numeric:tabular-nums}'
+'.jh-chip:hover{border-color:#c9b8f7;color:#5b41b5}'
+'.jh-chip.on{background:#8b6ee8;border-color:#8b6ee8;color:#fff}.jh-chip.on b{color:rgba(255,255,255,.85)}'
+'.jh-chip.zero{opacity:.42;cursor:default}.jh-chip.zero:hover{border-color:#e8e3f3;color:#7b7488}'
+'.jh-note{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 20px 12px;padding:11px 14px;background:#fdecf1;border-radius:11px;font-size:12px;font-weight:700;color:#8d3550;line-height:1.7}'
+'.jh-bulk{margin-left:auto;border:1px solid #b03a58;background:#b03a58;color:#fff;border-radius:9px;padding:7px 13px;font:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}'
+'.jh-bulk:hover{background:#98304a}'
+'.jh-fix{border:1px solid #b03a58;background:#fff;color:#b03a58;border-radius:8px;padding:4px 11px;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer}'
+'.jh-fix:hover{background:#fdecf1}'
+'.jh-fix.warn{border-color:#a05f18;color:#a05f18}.jh-fix.warn:hover{background:#fdf3e6}'
+'.jh-note.warn{background:#fdf3e6;color:#8a5115}'
+'.jh-bulk.warn{border-color:#a05f18;background:#a05f18}.jh-bulk.warn:hover{background:#8a5115}'
+'.jh-via{display:inline-block;font-size:10.5px;font-weight:800;border-radius:6px;padding:2px 7px;white-space:nowrap;background:#f3f0fa;color:#a9a2b6}'
+'.jh-via.brief{background:#f0ebfe;color:#5b41b5}.jh-via.btn{background:#eaf2fc;color:#2f6cb5}.jh-via.wait{background:#e4f4f5;color:#1f8a95}.jh-via.mv{background:#fdf3e6;color:#e2953f}'
+'.jhd{padding:4px 0 2px}'
+'.jhd-row{display:grid;grid-template-columns:150px 1fr;gap:22px;align-items:center;padding:18px 24px;border-bottom:1px solid #f3f0fa}'
+'.jhd-row:last-child{border-bottom:0}'
+'.jhd-row.sum{background:#f6f3fc}'
+'.jhd-d{position:relative;width:138px;height:138px;justify-self:center}'
+'.jhd-d svg{display:block;transform:rotate(-90deg)}'
+'.jhd-seg{transition:opacity .16s;cursor:pointer}'
+'.jhd-c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}'
+'.jhd-c i{font-style:normal;font-size:10.5px;font-weight:800;color:#a9a2b6;letter-spacing:.06em}'
+'.jhd-c b{font-size:27px;font-weight:800;letter-spacing:-.04em;line-height:1.1;color:#3a3742}'
+'.jhd-c b small{font-size:11.5px;font-weight:800;color:#c2bcd0;margin-left:2px;letter-spacing:0}'
+'.jhd-s{min-width:0}'
+'.jhd-t{font-size:14.5px;font-weight:800;letter-spacing:-.01em;color:#3a3742;margin-bottom:9px}'
+'.jhd-stats{display:flex;align-items:flex-end;gap:5px;flex-wrap:wrap}'
+'.jhd-st{display:flex;flex-direction:column;gap:1px;min-width:60px;padding:3px 9px 4px;border-radius:11px;transition:opacity .16s,background .16s;cursor:default;font-variant-numeric:tabular-nums}'
+'.jhd-st.hit{cursor:pointer}'
+'.jhd-st i{font-style:normal;font-size:10.5px;font-weight:800;color:#a9a2b6;letter-spacing:.02em;white-space:nowrap}'
+'.jhd-st b{font-size:24px;font-weight:800;letter-spacing:-.035em;line-height:1.1;color:#3a3742;display:inline-block;transform-origin:left bottom;transition:transform .18s}'
+'.jhd-st b small{font-size:11px;font-weight:800;color:#c2bcd0;margin-left:2px;letter-spacing:0}'
+'.jhd-st.enr b{color:#8570e0}.jhd-st.wait b{color:#3d93c2}.jhd-st.notenr b{color:#c96b90}'
+'.jhd-st.shaky i,.jhd-st.shaky b{color:#c2bcd0}'
+'.jhd-st.shaky b::after{content:"?";font-size:13px;margin-left:3px;vertical-align:5px;color:#d9b483}'
+'.jhd-ar{font-size:15px;color:#c2bcd0;padding:0 7px 7px}'
+'.jhd-dv{width:1px;align-self:stretch;background:#ece8f5;margin:4px 8px 2px}'
+'.jhd-legs{display:flex;flex-wrap:wrap;gap:2px 3px;border-top:1px solid #f3f0fa;margin-top:11px;padding-top:9px}'
+'.jhd-leg{display:flex;align-items:center;gap:6px;padding:3px 9px;border-radius:8px;transition:opacity .16s,background .16s;cursor:pointer}'
+'.jhd-leg i{width:10px;height:10px;border-radius:3px;flex:none;outline:1px solid #ece8f5}'
+'.jhd-leg i.hatch{background:repeating-linear-gradient(45deg,#ddd7ec 0 2px,#f6f4fc 2px 5px)}'
+'.jhd-leg i.dots{background:radial-gradient(#bab0d8 1.1px,#e2dcf2 1.1px);background-size:4px 4px;outline-color:#ddd7ec}'
+'.jhd-leg em{font-style:normal;font-size:12px;font-weight:700;color:#a9a2b6;white-space:nowrap}'
+'.jhd-leg b{font-size:12.5px;font-weight:800;color:#7b7488}'
+'.jhd-leg.bad em,.jhd-leg.bad b{color:#b03a58}.jhd-leg.bad{background:#fdecf1}'
+'.jhd-leg.warn em,.jhd-leg.warn b{color:#a05f18}.jhd-leg.warn{background:#fdf3e6}'
+'.jhd-row.hov .jhd-seg{opacity:.2}.jhd-row.hov .jhd-seg.hot{opacity:1}'
+'.jhd-row.hov .jhd-st,.jhd-row.hov .jhd-leg{opacity:.34}'
+'.jhd-row.hov .jhd-st.hot,.jhd-row.hov .jhd-leg.hot{opacity:1;background:#faf8fe}'
+'.jhd-row.sum.hov .jhd-st.hot,.jhd-row.sum.hov .jhd-leg.hot{background:#fff}'
+'.jhd-row.hov .jhd-leg.bad.hot{background:#fbdde5}.jhd-row.hov .jhd-leg.warn.hot{background:#fbe9d3}'
+'.jhd-row .jhd-st.hot b{transform:scale(1.26)}'
+'@media (max-width:640px){.jhd-row{grid-template-columns:1fr;gap:14px;justify-items:center}.jhd-s{width:100%}.jhd-dv{display:none}}'
+'.jh-t thead tr:last-child th{padding:0;border-bottom:1.5px solid #e8e3f3}'
+'.jh-t thead tr:last-child th:not(.l){width:82px}'
+'.jh-t thead tr:last-child th.l{width:230px;text-align:left}'
+'.jh-sb{width:100%;border:0;background:none;font:inherit;font-size:11.5px;font-weight:800;color:#7b7488;padding:4px 10px 10px;text-align:center;cursor:pointer;white-space:nowrap;border-radius:8px}'
+'.jh-t thead tr:last-child th.l .jh-sb{text-align:left;width:auto;min-width:120px;padding-left:12px}'
+'.jh-sb:hover{color:#8570e0;background:#f6f3fc}'
+'.jh-sb.on{color:#8570e0}'
+'.jh-sb[data-why]{cursor:help}'
+'.jh-star{color:#d4739a;font-weight:800;margin-left:2px;cursor:help;border-bottom:1px dotted #d4739a}'
+'.jh-t .grp th span[data-why]{cursor:help;border-bottom:1px dotted #ddd5ef;padding-bottom:1px}'
+'.jh-sb i{font-style:normal;font-size:9px;margin-left:3px;vertical-align:1px}'
+'.jh-go{color:inherit;text-decoration:none;border-bottom:1px dashed transparent;cursor:pointer}'
+'.jh-go:hover{color:#5b41b5;border-bottom-color:#c9b8f7}'
+'.jh-t td .rate{font-weight:800;color:#3a3742}'
+'.jh-t tr.br td .rate{font-size:15px}.jh-t tr.tot td .rate{font-size:17px}'
+'.jh-t td .rate.dim{color:#c2bcd0;font-weight:700}'
+'.jh-t td .rate.dim i{font-style:normal;font-size:10px;vertical-align:4px;margin-left:2px;color:#a05f18}'

+'.jh-t .flag.hi{background:#fdecf1;color:#b03a58;border-radius:7px;padding:2px 8px;font-size:12px}'

+'.jh-lag{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 20px 4px;padding:11px 14px;background:#fdf3e6;border-radius:11px;font-size:12.5px;color:#8a5115}'
+'.jh-lag>b{font-weight:800;color:#a05f18}'
+'.jh-lag>span{background:#fff;border-radius:8px;padding:3px 10px;font-weight:700;color:#8a5115;white-space:nowrap}'
+'.jh-lag>span em{font-style:normal;font-weight:800;color:#a05f18;margin-left:3px}'
+'.jh-lag>i{flex:1 1 100%;font-style:normal;font-size:11.5px;color:#a98457;line-height:1.6}'
+'.jh-pg{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:14px 20px 18px;border-top:1px solid #f3f0fa}'
+'.jh-pg.one{border-top:0;padding-top:10px}'
+'.jh-pg .cnt{margin-right:auto;font-size:12.5px;font-weight:700;color:#a9a2b6}'
+'.jh-pg .cnt b{color:#3a3742;font-weight:800}'
+'.jh-pb{min-width:34px;height:34px;border:1px solid #ece8f5;background:#fff;border-radius:9px;'
+'padding:0 10px;font:inherit;font-size:12.5px;font-weight:700;color:#7b7488;cursor:pointer;transition:.13s}'
+'.jh-pb:hover:not(:disabled){border-color:#c9b8f7;color:#8570e0;background:#faf8fe}'
+'.jh-pb.on{background:#8570e0;border-color:#8570e0;color:#fff}'
+'.jh-pb:disabled{opacity:.35;cursor:default}'
+'.jh-pg .gap{color:#c2bcd0;font-weight:700;padding:0 2px}'
+'#jhTip{position:fixed;z-index:70;max-width:300px;background:#3a3550;color:#f3f0fa;'
+'border-radius:11px;padding:9px 12px;font-size:12px;font-weight:600;line-height:1.6;'
+'box-shadow:0 10px 30px rgba(58,53,80,.28);opacity:0;visibility:hidden;pointer-events:none;'
+'transform:translateY(3px);transition:opacity .12s,transform .12s}'
+'#jhTip.on{opacity:1;visibility:visible;transform:none}'
+'</style>';
function jhChip(bg,fg,txt,title){ return '<span'+(title?' title="'+esc(title)+'"':'')+' style="background:'+bg+';color:'+fg+';font-size:11px;font-weight:800;border-radius:6px;padding:2px 8px;white-space:nowrap">'+txt+'</span>'; }
/* 이 학생이 왜 전형 명단에 들어왔는지 — 숫자가 안 맞을 때 바로 짚어낼 수 있게 */
function jhViaChip(v){
  if(v==='brief') return '<span class="jh-via brief" title="이 날은 설명회로 표시돼 있어서 그날 예약이 통째로 전형에 잡힙니다.">설명회 날</span>';
  if(v==='btn')  return '<span class="jh-via btn" title="레벨테스트 캘린더에서 이 예약의 전형 버튼을 켰습니다.">전형 버튼</span>';
  if(v==='wait') return '<span class="jh-via wait" title="이 학생은 다음학기 대기를 눌러 자동으로 전형에 잡혔습니다. 버튼을 따로 켜지 않아도 됩니다.">다음학기 대기</span>';
  if(v==='mv')   return '<span class="jh-via mv" title="예전 버전이 대기 기록을 지운 학생입니다. 학기 이동 기록(대기→등록)으로 찾아 넣었습니다.">이동 기록</span>';
  return '<span class="jh-via">—</span>';
}
function jhStateChip(r, semId){
  const o=jhOutcome(r, semId);
  if(o==='cancel')   return jhChip('#f3f0fa','#a9a2b6','취소');
  if(o==='noshow')   return jhChip('#fdecf1','#e2557a','노쇼');
  if(o==='parent')   return jhChip('#f3f0fa','#7b7488','학부모만');
  if(o==='fail')     return jhChip('#fdecf1','#e2557a','미통과');
  if(o==='enrolled'){
    const rec=jhRecOf(r, semId);
    if(!rec) return jhChip('#fdecf1','#b03a58','명단 누락','레벨테스트에서 바로 등록을 눌러 이 학기 명단에 학생이 없습니다. 예약을 다음학기 대기로 되돌린 뒤, 원무 대기명단에서 다시 등록해 주세요.');
    if(jhBadDate(rec, semId)) return jhChip('#fdf3e6','#a05f18','입학일 오류','입학일이 '+esc(rec.enrollDate||'')+' 라 이 학기 달이 아닙니다. 인원 현황은 입학일로 세기 때문에 신규생 목록에서 빠집니다.');
    return jhChip('#e6f7f0','#2fa878','등록 확정','이 학기 신규생 명단에 들어와 있습니다'
      +(r.enrolled==='waiting_next'?' (예약은 아직 다음학기 대기로 남아 있지만 명단이 우선입니다)':''));
  }
  if(o==='notenr')   return jhChip('#fdf3e6','#e2953f','미등록');
  if(o==='wait')     return jhChip('#e4f4f5','#1f8a95','대기중');
  return jhChip('#f6f3fc','#8b6ee8','결과 미정');
}
/* ── 전형 도넛 ────────────────────────────────────────────
   한 바퀴 = 예약. 조각 합이 예약과 맞아야 하므로 불참까지 넣는다.
   예약·응시·등록·대기·미등록에 마우스를 올리면 그 학생 명단이 뜬다. */
const JHD_SEG=[['enr','등록','#ab99f4',''],['wait','대기 중','#83d0ea',''],
  ['notenr','미등록','#f4a2bb',''],['fail','미통과','','dots'],
  ['open','결과 미입력','#f1edf8',''],['absent','불참','','hatch']];
const JHD_NM={book:'예약',att:'응시',enr:'등록',wait:'대기 중',notenr:'미등록',
  fail:'미통과',open:'결과 미입력',absent:'불참',miss:'명단 누락',baddate:'입학일 오류'};
/* 명단 누락·입학일 오류는 등록 안에 들어 있는 값이라 등록 조각을 같이 밝힌다 */
const JHD_HOT={ book:['enr','wait','notenr','fail','open','absent'],
  att:['enr','wait','notenr','fail','open'], miss:['enr'], baddate:['enr'] };
/* 학생 한 명이 도넛의 어느 조각인지 — jhCount와 같은 규칙 */
function jhSeg(r, semId){
  if(!isAttended(r)) return 'absent';
  const o=jhOutcome(r, semId);
  if(o==='enrolled') return 'enr';
  if(o==='wait')   return 'wait';
  if(o==='notenr') return 'notenr';
  if(o==='fail')   return 'fail';
  return 'open';
}
/* 칸마다 붙는 학생 명단 */
function jhLists(rs, semId, brNm){
  const L={book:[],att:[],enr:[],wait:[],notenr:[],fail:[],open:[],absent:[],miss:[],baddate:[]};
  rs.forEach(r=>{
    const p={ nm:r.name||'(이름 없음)', br:brNm[r.branchId]||'' };
    const k=jhSeg(r, semId);
    L[k].push(p); L.book.push(p);
    if(k!=='absent') L.att.push(p);
    if(k==='enr'){
      const rec=jhRecOf(r, semId);
      if(!rec) L.miss.push(p); else if(jhBadDate(rec, semId)) L.baddate.push(p);
    }
  });
  return L;
}
let _jhdLists=[];
function jhDonutSvg(o, uid){
  const size=138, thick=22, r=(size-thick)/2, C=2*Math.PI*r, GAP=2.5, tot=o.book||1;
  let off=0, arcs='';
  JHD_SEG.forEach(a=>{
    const k=a[0], n=o[k]||0; if(!n) return;
    const len=Math.max(1, C*(n/tot)-GAP);
    const paint = a[3]==='hatch' ? 'url(#jhdH'+uid+')' : a[3]==='dots' ? 'url(#jhdD'+uid+')' : a[2];
    arcs+='<circle class="jhd-seg" data-k="'+k+'" cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none"'
      +' stroke="'+paint+'" stroke-width="'+thick+'"'
      +' stroke-dasharray="'+len.toFixed(2)+' '+(C-len).toFixed(2)+'"'
      +' stroke-dashoffset="'+(-off).toFixed(2)+'"><title>'+esc(a[1])+' '+n+'명</title></circle>';
    off += C*(n/tot);
  });
  return '<div class="jhd-d"><svg width="'+size+'" height="'+size+'" role="img" aria-label="'
    + esc(JHD_SEG.map(a=>a[1]+' '+(o[a[0]]||0)).join(', '))+'">'
    +'<defs><pattern id="jhdH'+uid+'" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    +'<rect width="6" height="6" fill="#f6f4fc"></rect>'
    +'<line x1="0" y1="0" x2="0" y2="6" stroke="#ddd7ec" stroke-width="2.4"></line></pattern>'
    +'<pattern id="jhdD'+uid+'" width="5" height="5" patternUnits="userSpaceOnUse">'
    +'<rect width="5" height="5" fill="#e2dcf2"></rect>'
    +'<circle cx="2.5" cy="2.5" r="1.15" fill="#bab0d8"></circle></pattern></defs>'
    +'<circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="#f1edf8" stroke-width="'+thick+'"></circle>'
    + arcs + '</svg>'
    +'<div class="jhd-c"><i>예약</i><b>'+o.book+'<small>명</small></b></div></div>';
}
function jhDonutRow(title, o, idx, cls){
  const pcv=(n,t)=> t?Math.round(n/t*100)+'%':'—';
  const st=(k,lab,v,unit,sub,c)=>'<div class="jhd-st hit'+(c?' '+c:'')+'" data-k="'+k+'">'
    +'<i>'+lab+'</i><b>'+v+(unit?'<small>'+unit+'</small>':'')+(sub?'<small>'+sub+'</small>':'')+'</b></div>';
  const leg=(k,lab,n,c,sw)=>'<div class="jhd-leg'+(c?' '+c:'')+'" data-k="'+k+'">'
    +(sw? '<i class="'+(sw==='hatch'||sw==='dots'?sw:'')+'"'+(sw!=='hatch'&&sw!=='dots'?' style="background:'+sw+'"':'')+'></i>' : '')
    +'<em>'+lab+'</em><b>'+n+'</b></div>';
  return '<div class="jhd-row'+(cls?' '+cls:'')+'" data-r="'+idx+'">'+jhDonutSvg(o, idx)
    +'<div class="jhd-s"><div class="jhd-t">'+esc(title)+'</div><div class="jhd-stats">'
    + st('book','예약',o.book,'명')
    + '<span class="jhd-ar">→</span>'
    + st('att','응시',o.att,'명',' '+pcv(o.att,o.book))
    + '<span class="jhd-dv"></span>'
    + st('enr','등록',(o.directN? (o.enr+o.directN)+'<span class="jh-star" data-why="'+esc(o.directWhy||'')+'">*</span>' : o.enr),'명','','enr')
    + st('wait','대기 중',o.wait,'명','','wait')
    + st('notenr','미등록',o.notenr,'명','','notenr')
    + '<div class="jhd-st'+(jhShaky(o)?' shaky':'')+'" data-k="rate"'
      +(jhShaky(o)?' data-why="결과 미입력 '+o.open+'명이 남아 있습니다. 이 학생들의 등록·대기·미등록이 정해지면 등록률이 크게 달라집니다."':'')+'>'
      +'<i>등록률</i><b>'+(o.rate==null?'—':o.rate+'%')+'</b></div>'
    +'</div><div class="jhd-legs">'
    + leg('fail','미통과',o.fail,'','dots')
    + leg('open','결과 미입력',o.open,'','#f1edf8')
    + leg('absent','불참',o.absent,'','hatch')
    + (o.enrMiss? leg('miss','명단 누락',o.enrMiss,'bad','') : '')
    + (o.enrBad ? leg('baddate','입학일 오류',o.enrBad,'warn','') : '')
    +'</div></div></div>';
}
/* 마우스 따라다니는 명단 팝오버 */
const JHD_CAP=15;
/* 팝오버는 body에 붙는데 스타일은 전형 화면 안의 <style>에 있었다.
   대시보드 칸을 다시 그리면 그 <style>이 통째로 사라지면서 팝오버만 남아,
   스타일 없는 이름 덩어리가 페이지 맨 아래에 그대로 노출됐다. 그래서 head에 따로 넣는다. */
const JHD_CSS=[
  '#jhdPop{position:fixed;z-index:60;width:328px;max-width:calc(100vw - 24px);background:#fff;border:1px solid #ece8f5;border-radius:16px;box-shadow:0 14px 40px rgba(74,50,128,.16),0 2px 8px rgba(74,50,128,.08);padding:13px 14px 12px;opacity:0;transform:translateY(4px);pointer-events:none;transition:opacity .13s,transform .13s;visibility:hidden}',
  '#jhdPop.on{opacity:1;transform:none;visibility:visible}',
  '#jhdPop .ph{display:flex;align-items:center;gap:7px;padding-bottom:9px;margin-bottom:9px;border-bottom:1px solid #f3f0fa}',
  '#jhdPop .ph i{width:10px;height:10px;border-radius:3px;flex:none;outline:1px solid #ece8f5}',
  '#jhdPop .ph i.hatch{background:repeating-linear-gradient(45deg,#ddd7ec 0 2px,#f6f4fc 2px 5px)}',
  '#jhdPop .ph i.dots{background:radial-gradient(#bab0d8 1.1px,#e2dcf2 1.1px);background-size:4px 4px}',
  '#jhdPop .ph em{font-style:normal;font-size:13px;font-weight:800;color:#3a3742}',
  '#jhdPop .ph b{margin-left:auto;font-size:12px;font-weight:800;color:#a9a2b6}',
  '#jhdPop .nms{display:grid;grid-template-columns:repeat(3,1fr);gap:3px 4px}',
  '#jhdPop .nm{display:flex;flex-direction:column;padding:4px 6px;border-radius:8px;background:#faf8fe;min-width:0}',
  '#jhdPop .nm b{font-size:12.5px;font-weight:700;color:#3a3742;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '#jhdPop .nm span{font-size:10px;font-weight:700;color:#c2bcd0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '#jhdPop .more{margin-top:8px;font-size:11.5px;font-weight:700;color:#a9a2b6;text-align:center}',
  '#jhdPop .none{font-size:12.5px;font-weight:600;color:#a9a2b6;padding:6px 2px}',
  '@media (max-width:640px){#jhdPop .nms{grid-template-columns:repeat(2,1fr)}}'
].join('');
function jhdCss(){ if(document.getElementById('jhdPopCss')) return;
  const s=document.createElement('style'); s.id='jhdPopCss'; s.textContent=JHD_CSS;
  (document.head||document.documentElement).appendChild(s); }
function jhdPop(){ jhdCss(); let e=document.getElementById('jhdPop');
  if(!e){ e=document.createElement('div'); e.id='jhdPop'; e.setAttribute('role','tooltip'); document.body.appendChild(e); }
  return e; }
function jhdHide(){ const e=document.getElementById('jhdPop'); if(e) e.classList.remove('on'); }
function jhdShow(el, k, idx){
  const arr=(_jhdLists[idx]||{})[k]; if(!arr){ jhdHide(); return; }
  const sw = k==='absent'?'hatch' : k==='fail'?'dots' : (k==='enr'?'#ab99f4':k==='wait'?'#83d0ea':k==='notenr'?'#f4a2bb':k==='open'?'#f1edf8':'');
  const p=jhdPop();
  p.innerHTML='<div class="ph">'
    + (sw? '<i class="'+(sw==='hatch'||sw==='dots'?sw:'')+'"'+(sw!=='hatch'&&sw!=='dots'?' style="background:'+sw+'"':'')+'></i>' : '')
    + '<em>'+esc(JHD_NM[k]||k)+'</em><b>'+arr.length+'명</b></div>'
    + (arr.length
        ? '<div class="nms">'+arr.slice(0,JHD_CAP).map(x=>'<div class="nm"><b>'+esc(x.nm)+'</b><span>'+esc(x.br)+'</span></div>').join('')+'</div>'
          + (arr.length>JHD_CAP? '<div class="more">외 '+(arr.length-JHD_CAP)+'명 · 아래 학생 명단에서 전체 보기</div>':'')
        : '<div class="none">해당하는 학생이 없습니다.</div>');
  p.classList.add('on');
  const r=el.getBoundingClientRect(), pr=p.getBoundingClientRect();
  let left=Math.max(12, Math.min(r.left+r.width/2-pr.width/2, innerWidth-pr.width-12));
  let top=r.bottom+10;
  if(top+pr.height>innerHeight-12) top=Math.max(12, r.top-pr.height-10);
  p.style.left=left+'px'; p.style.top=top+'px';
}
function jhdHot(row, k, el){
  row.classList.toggle('hov', !!k);
  const segs=(k&&JHD_HOT[k])||(k?[k]:[]);
  row.querySelectorAll('.jhd-seg').forEach(e=>e.classList.toggle('hot', segs.indexOf(e.dataset.k)>=0));
  row.querySelectorAll('.jhd-st,.jhd-leg').forEach(e=>e.classList.toggle('hot', !!k && e.dataset.k===k));
  if(k && el) jhdShow(el, k, +row.dataset.r); else jhdHide();
}
function jhdBind(){
  jhdHide();                       // 다시 그릴 때 떠 있던 명단은 닫는다
  const box=document.getElementById('jhDonut'); if(!box) return;
  box.addEventListener('mouseover', e=>{
    const row=e.target.closest('.jhd-row'); if(!row) return;
    const t=e.target.closest('.jhd-seg,.jhd-st,.jhd-leg');
    jhdHot(row, (t && t.dataset.k!=='rate') ? t.dataset.k : null, t);
  });
  box.querySelectorAll('.jhd-row').forEach(r=> r.addEventListener('mouseleave', ()=>jhdHot(r,null)));
  addEventListener('scroll', jhdHide, true);
}
/* 열 제목에 마우스를 올리면 뜨는 설명. 표 자체가 스스로를 설명해야 한다 —
   특히 '확정'은 이름만 보면 '다니는 게 확정된 인원'으로 읽히기 때문에 반드시 필요하다. */
const JH_COLWHY={
  book:'레벨테스트 예약한 인원',
  att:'예약한 사람 중 응시한 인원',
  absent:'예약은 했지만 참석하지 않은 인원',
  fail:'시험은 응시했지만 점수가 되지 않아 등록 불가한 인원',
  open:'시험 봤지만 분원에서 결과 입력 안 한 인원',
  enrFix:'등록한 인원',
  enrMiss:'레벨테스트에서 바로 등록을 눌러 이 학기 명단에 없는 인원',
  wait:'다음학기 대기 한다고 이야기했지만 아직 반배정 안 된 인원',
  notenr:'시험 결과가 나왔지만 등록 안 한 인원',
  decided:'등록 + 대기 + 미등록 합친 인원. 전환율을 이 숫자로 나눕니다.',
  rate:'결과 나온 학생 중 실제 등록한 비율 (등록 ÷ 확정)'
};
const JH_GRPWHY={
  a:'시험장까지 온 인원을 세는 칸입니다.',
  b:'둘은 성격이 다릅니다. 미통과는 학원이 안 받기로 한 학생이라 계속 확정 밖에 있고, 미입력은 분원이 결과만 넣으면 확정 안으로 들어옵니다.',
  c:'결과가 나온 학생을 셋으로 나눈 것입니다. 확정은 이 셋(누락 포함)을 더한 값이고, 전환율은 등록을 확정으로 나눈 값입니다.'
};
/* 전환율을 아직 믿으면 안 되는 상태인가 —
   결과 미입력이 확정 인원보다 많거나, 응시자의 5분의 1을 넘으면 아직 계산이 이르다.
   표와 도넛이 같은 규칙을 써야 두 화면이 어긋나지 않는다. */
function jhShaky(s){ return s.open>0 && (s.open>=s.decided || s.open > s.att*0.2); }
/* data-why 가 붙은 요소에 마우스를 올리면 뜨는 말풍선.
   브라우저 기본 title 은 1초 넘게 기다려야 뜨고 줄바꿈도 안 된다. */
function jhTipEl(){ let e=document.getElementById('jhTip');
  if(!e){ e=document.createElement('div'); e.id='jhTip'; e.setAttribute('role','tooltip'); document.body.appendChild(e); }
  return e; }
function jhTipHide(){ const e=document.getElementById('jhTip'); if(e) e.classList.remove('on'); }
function jhTipShow(el){
  const t=el.getAttribute('data-why'); if(!t) return;
  const e=jhTipEl(); e.textContent=t; e.classList.add('on');
  const r=el.getBoundingClientRect(), pr=e.getBoundingClientRect();
  let left=Math.max(10, Math.min(r.left+r.width/2-pr.width/2, innerWidth-pr.width-10));
  let top=r.bottom+9;
  if(top+pr.height>innerHeight-10) top=Math.max(10, r.top-pr.height-9);
  e.style.left=left+'px'; e.style.top=top+'px';
}
function jhTipBind(root){
  if(!root) return;
  jhTipHide();
  root.addEventListener('mouseover', ev=>{ const t=ev.target.closest('[data-why]'); if(t) jhTipShow(t); });
  root.addEventListener('mouseout',  ev=>{ if(ev.target.closest('[data-why]')) jhTipHide(); });
  root.addEventListener('focusin',   ev=>{ const t=ev.target.closest('[data-why]'); if(t) jhTipShow(t); });
  root.addEventListener('focusout',  jhTipHide);
  addEventListener('scroll', jhTipHide, true);
}/* 분원별 표 정렬 — 기본은 예약 많은 순.
   전환율로 줄 세우면 결과를 몇 명만 넣고 100%가 된 분원이 1등으로 올라온다. */
function jhSort(){ if(!state.jhSort) state.jhSort={k:'book',d:-1}; return state.jhSort; }
function jhSetSort(k){
  const S2=jhSort();
  if(S2.k===k) S2.d = -S2.d;
  else { S2.k=k; S2.d = (k==='name') ? 1 : -1; }
  jhRefresh();
}
/* 표의 숫자 → 아래 학생 명단을 그 분원·그 상태로 걸고 내려간다 */
function jhGo(brId, bucket){
  const F=jhL();
  F.br = (session.role==='admin') ? brId : 'all';
  F.st = bucket;
  jhRenderList();
  const sel=document.querySelector('.jh-sel'); if(sel) sel.value=F.br;
  const w=document.getElementById('jhListWrap');
  if(w) w.scrollIntoView({behavior:'smooth', block:'center'});
  return false;
}
function renderJeonhyeongDash(c){
  if(!bookState.loaded){
    c.innerHTML='<div style="padding:44px 0;text-align:center;color:#a9a2b6;font-size:13px">레벨테스트·대기 정보 불러오는 중…</div>';
    ensureReservations().then(()=>{ if(state.view==='dashboard'&&state.dashView==='jh'){ const b=document.getElementById('dashBody'); if(b) renderJeonhyeongDash(b); } });
    return;
  }
  const semId=jhSemId(), semNm=semNameFromId(semId);
  const brs=mgBranchList(), inScope={}; brs.forEach(b=>inScope[b.id]=1);
  const rows=jhRows(semId).filter(r=>inScope[r.branchId]);
  const days=jhDays(semId).filter(x=>inScope[x.branch_id]);
  const briefs=days.filter(x=>x.is_briefing).sort((a,b)=> edDs(a.exam_date)<edDs(b.exam_date)?-1:1);
  const S=jhCount(rows, semId);
  const DIR=jhDirectRecs(rows, semId, inScope);
  if(DIR.length){ S.directN=DIR.length; S.directWhy=jhDirectWhy(DIR, S.enr+DIR.length, brs.length>1); }
  const isBrief=r=> jhTrack(r.branchId,r.date,semId).brief;
  const SB=jhCount(rows.filter(isBrief), semId), SI=jhCount(rows.filter(r=>!isBrief(r)), semId);

  const card='background:#fff;border:1px solid #ece8f5;border-radius:16px;padding:18px 20px;box-shadow:0 3px 14px rgba(80,70,120,.05);margin-bottom:16px';
  const h3s='margin:0 0 2px;font-size:15px;font-weight:800;color:#3a3742';
  const css='font-size:12px;color:#a9a2b6;font-weight:600;margin-bottom:12px';
  const sels='background:#f6f3fc;border:1px solid #e2dcf2;border-radius:8px;padding:5px 8px;font:inherit;font-weight:700;color:#8b6ee8;cursor:pointer';

  let html=JH_CSS;
  html+='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px;font-size:13px;font-weight:700;color:#7b7488">'
    +'<span>입학 대상 학기</span>'
    +'<select onchange="jhSetSem(this.value)" style="'+sels+'">'
    + jhSemOptions().map(id=>'<option value="'+id+'" '+(id===semId?'selected':'')+'>'+esc(semNameFromId(id))+'</option>').join('')
    +'</select>'
    +(session.role==='admin' ? '<span style="margin-left:8px">분원</span><select onchange="mgSetBranch(this.value)" style="'+sels+'"><option value="all" '+((!state.mgBranch||state.mgBranch==='all')?'selected':'')+'>전체</option>'+(db.branches||[]).map(b=>'<option value="'+b.id+'" '+(state.mgBranch===b.id?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select>' : '')
    +'</div>';

  /* ---- 위: 설명회 / 개별 / 합계 도넛 ---- */
  const brNm={}; brs.forEach(b=>brNm[b.id]=b.name);
  const briefRows=rows.filter(isBrief), indRows=rows.filter(r=>!isBrief(r));
  _jhdLists=[ jhLists(briefRows, semId, brNm), jhLists(indRows, semId, brNm), jhLists(rows, semId, brNm) ];
  html+='<div class="jh-card">'
    +'<div class="jh-hd"><h3>'+esc(semNm)+' 전형</h3>'
    +'<span class="why">한 바퀴 = 예약 인원 · 숫자에 마우스를 올리면 그 학생 명단이 뜹니다'
    +(briefs.length?' · 설명회 '+briefs.length+'회':'')+'</span></div>'
    +'<div class="jhd" id="jhDonut">'
    + jhDonutRow('설명회 전형', SB, 0)
    + jhDonutRow('개별 전형',   SI, 1)
    + jhDonutRow('합계',        S,  2, 'sum')
    +'</div>'
    +'<div class="jh-conv"><span class="t">등록 전환</span>'
      +'<span class="d">결과 확정 <b>'+S.decided+'명</b> = 등록 <b>'+S.enr+'</b>'
      +' · 대기 <b>'+S.wait+'</b> · 미등록 <b>'+S.notenr+'</b>'
      +(jhShaky(S)?' <em>결과 미입력 '+S.open+'명이 남아 있어 아직 확정 수치가 아닙니다</em>':'')
      +(S.directN?'<br><span style="font-size:11.5px;color:#a9a2b6">＊ 등록 '+(S.enr+S.directN)+'에는 레벨테스트 없이 등록한 '+S.directN+'명이 포함돼 있어요. 전환율은 레벨테스트를 거친 학생만 계산해요.</span>':'')+'</span>'
      +'<span class="big'+(jhShaky(S)?' shaky':'')+'"'
      +(jhShaky(S)?' data-why="결과 미입력 '+S.open+'명이 남아 있습니다. 이 학생들의 등록·대기·미등록이 정해지면 전환율이 크게 달라집니다."':'')+'>'
      +(S.rate==null?'—':S.rate+'%')+'</span></div></div>';

  /* ---- 분원별 ----
     설명회를 한 분원을 먼저 묶고, 개별전형만 한 분원은 아래로 내린다.
     설명회 분원은 회차 줄 + 개별 줄을 항상 그려서 줄 수가 들쭉날쭉하지 않게 한다.
     열 순서는 학생이 걸어온 순서 그대로 —
     예약 → 응시(불참 빠짐) → 미통과·미입력 빠짐 → 등록·누락·대기·미등록 = 확정 → 전환. */
  const byBr={}; brs.forEach(b=>byBr[b.id]=[]);
  briefs.forEach(x=>{ if(byBr[x.branch_id]) byBr[x.branch_id].push(x); });
  const showMiss = S.enrMiss>0;                 // 누락이 하나도 없으면 열 자체를 뺀다
  const NCOL = showMiss?12:11;
  const z=n=>n?n:'<span class="z">·</span>';
  /* 숫자를 누르면 아래 학생 명단이 그 분원·그 상태로 걸린다.
     명단 버튼과 1:1로 맞는 칸만 누를 수 있게 한다 — 숫자가 다르면 오히려 헷갈리니까. */
  const hit=(brId,bucket,inner)=> brId&&bucket ? '<a class="jh-go" href="#" onclick="return jhGo(\''+brId+'\',\''+bucket+'\')">'+inner+'</a>' : inner;
  const cells=(s2,big,brId,sub)=>{
    const k=big?' k':'';
    const dim = jhShaky(s2);   // 결과를 덜 넣었으면 전환율을 못 믿는다
    /* 왜 못 믿는 수치인지 말풍선으로 알려준다 — 물음표만 띄우면 아무 소용이 없다 */
    const why = dim ? ('결과 미입력 '+s2.open+'명이 남아 있습니다.'
      + (s2.att?' 응시 '+s2.att+'명 중 '+Math.round(s2.open/s2.att*100)+'%':'')
      + ' · 결과가 정해진 학생은 '+s2.decided+'명뿐입니다.'
      + ' 이 '+s2.open+'명이 채워지면 전환율이 크게 달라집니다.') : '';
    return '<td class="sep'+k+'">'+z(s2.book)+'</td><td>'+z(s2.att)+'</td>'
      +'<td>'+z(s2.absent)+'</td>'
      +'<td class="sep">'+(s2.fail?hit(brId,'fail',s2.fail):'<span class="z">·</span>')+'</td>'
      +'<td>'+(s2.open?'<span class="flag'+(s2.open>=10?' hi':'')+'">'+s2.open+'</span>':'<span class="z">·</span>')+'</td>'
      +'<td class="sep">'+((s2.enrFix||s2.directN)?hit(brId,'enr','<span class="v-enr">'+((s2.enrFix||0)+(s2.directN||0))+'</span>')
          +(s2.directN?'<span class="jh-star" data-why="'+esc(s2.directWhy||'')+'">*</span>':''):'<span class="z">·</span>')+'</td>'
      +(showMiss?'<td>'+(s2.enrMiss?hit(brId,'miss','<span class="miss">'+s2.enrMiss+'</span>'):'<span class="z">·</span>')+'</td>':'')
      +'<td>'+(s2.wait?hit(brId,'wait','<span class="v-wait">'+s2.wait+'</span>'):'<span class="z">·</span>')+'</td>'
      +'<td>'+(s2.notenr?hit(brId,'notenr','<span class="v-notenr">'+s2.notenr+'</span>'):'<span class="z">·</span>')+'</td>'
      +'<td'+(big?' class="k w"':'')+'>'+z(s2.decided)+'</td>'
      +'<td>'+((s2.rate==null || (dim&&sub)) ? '<span class="z">—</span>'
          : '<span class="rate'+(dim?' dim':'')+'"'+(dim?' data-why="'+esc(why)+'"':'')+'>'
            + s2.rate+'%'+(dim?'<i>?</i>':'')+'</span>')+'</td>';
  };
  const brData=b=>{
    const rs=rows.filter(r=>r.branchId===b.id), bl=(byBr[b.id]||[]);
    const t=jhCount(rs, semId), dl=DIR.filter(x=>x.branchId===b.id);
    if(dl.length){ t.directN=dl.length; t.directWhy=jhDirectWhy(dl, t.enrFix+t.enrMiss+t.enrBad+dl.length, false); }
    return { b:b, rs:rs, bl:bl, t:t };
  };
  const all=brs.map(brData).filter(x=> x.rs.length || x.bl.length);
  /* 정렬 — 기본은 예약 많은 순.
     예전처럼 전환율로 줄 세우면 결과를 12명만 넣고 100%가 된 분원이 1등으로 올라온다. */
  const SORT=jhSort();
  const sv=(x,k)=> k==='name' ? x.b.name : (k==='rate' ? (x.t.rate==null?-1:x.t.rate) : (x.t[k]||0));
  const bySort=(a,b)=>{
    if(SORT.k==='name') return String(a.b.name).localeCompare(String(b.b.name),'ko')*SORT.d;
    return ((sv(a,SORT.k)-sv(b,SORT.k))*SORT.d) || (b.t.book-a.t.book);
  };
  const withBrief=all.filter(x=>x.bl.length).sort(bySort);
  const onlyInd =all.filter(x=>!x.bl.length).sort(bySort);
  /* 미입력이 남은 분원은 표 위에 따로 불러 준다 — 관리자가 제일 먼저 할 일이라서 */
  const lag=all.filter(x=>x.t.open>0).sort((a,b)=>b.t.open-a.t.open);
  const COLWHY = showMiss
    ? Object.assign({}, JH_COLWHY, {decided:'등록 + 누락 + 대기 + 미등록 합친 인원. 전환율을 이 숫자로 나눕니다.'})
    : JH_COLWHY;
  const th=(k,lab,cls)=>'<th'+(cls?' class="'+cls+'"':'')+'>'
    +'<button class="jh-sb'+(SORT.k===k?' on':'')+'" onclick="jhSetSort(\''+k+'\')"'
    +(COLWHY[k]?' data-why="'+esc(COLWHY[k])+'"':'')+'>'+lab
    +(SORT.k===k?'<i>'+(SORT.d<0?'▾':'▴')+'</i>':'')+'</button></th>';
  html+='<div class="jh-card"><div class="jh-hd"><h3>분원별</h3>'
    +'<span class="why">숫자를 누르면 그 학생들이 아래 명단에 뜹니다 · 제목을 누르면 정렬됩니다</span></div>';
  if(lag.length) html+='<div class="jh-lag"><b>결과 미입력 '+S.open+'명</b>'
    + lag.map(x=>'<span>'+esc(x.b.name)+' <em>'+x.t.open+'</em></span>').join('')
    +'<i>응시는 했는데 등록·대기·미등록이 아직 안 정해진 학생입니다. 이게 남아 있으면 전환율이 실제보다 높게 나옵니다.</i></div>';
  html+='<div style="overflow-x:auto"><table class="jh-t"><thead>'
    +'<tr class="grp"><th class="gl">&nbsp;</th>'
    +'<th class="sep" colspan="3"><span data-why="'+esc(JH_GRPWHY.a)+'">예약 · 출결</span></th>'
    +'<th class="sep" colspan="2"><span data-why="'+esc(JH_GRPWHY.b)+'">확정에서 빠짐</span></th>'
    +'<th class="sep" colspan="'+(showMiss?5:4)+'"><span data-why="'+esc(JH_GRPWHY.c)+'">'
    +'등록 확정 = 등록 '+(showMiss?'+ 누락 ':'')+'+ 대기 + 미등록</span></th>'
    +'<th class="sep">&nbsp;</th></tr>'
    +'<tr>'+th('name','분원 / 회차','l')
    + th('book','예약','sep') + th('att','응시') + th('absent','불참')
    + th('fail','미통과','sep') + th('open','미입력')
    + th('enrFix','등록','sep')
    + (showMiss? th('enrMiss','누락'):'')
    + th('wait','대기') + th('notenr','미등록')
    + th('decided','확정')
    + th('rate','전환','sep')
    +'</tr></thead><tbody>';
  let secN=0;
  const sec=t=>'<tr class="sec'+((secN++)?'':' first')+'"><td colspan="'+NCOL+'">'+t+'</td></tr>';
  const trackRows=x=>{
    const md=d=>edDs(d).slice(5).replace('-','.');
    const ts=x.bl.map(e=>({key:'b'+(e.briefing_no||1), label:'설명회 '+(e.briefing_no||1)+'차', date:md(e.exam_date)}))
      .concat([{key:'ind', label:'개별', date:'수시'}]);
    return ts.map((t,i2)=>{
      const rs=x.rs.filter(r=> jhTrack(r.branchId,r.date,semId).key===t.key);
      return '<tr class="sub'+(i2===ts.length-1?' last end':'')+'">'
        +'<td class="l"><em>'+esc(t.label)+'</em><span>'+esc(t.date)+'</span></td>'
        +cells(jhCount(rs, semId), 0, x.b.id, 1)+'</tr>';
    }).join('');
  };
  const brRow=(x,cls)=>'<tr class="br'+(cls?' '+cls:'')+'"><td class="l">'
    + hit(x.b.id,'all', esc(x.b.name))+'</td>'+cells(x.t,1,x.b.id)+'</tr>';
  if(withBrief.length) html+=sec('설명회 진행')
    + withBrief.map(x=>brRow(x)+trackRows(x)).join('');
  if(onlyInd.length) html+=sec('개별전형만')
    + onlyInd.map(x=>brRow(x,'end')).join('');
  if(!all.length) html+='<tr><td colspan="'+NCOL+'" style="text-align:center;color:#a9a2b6;font-weight:400;height:60px">'
    +esc(semNm)+' 전형으로 잡힌 학생이 아직 없습니다.</td></tr>';
  html+='<tr class="tot"><td class="l">합계</td>'+cells(S,1)+'</tr>';
  html+='</tbody></table></div>';
  if(!briefs.length) html+='<div style="padding:12px 20px 16px;font-size:12px;color:#a9a2b6;line-height:1.65">'
    +'이 학기에 표시된 설명회가 없어 응시자가 전부 <b>개별</b>로 잡혔습니다. 설명회를 진행한 날이 있다면 '
    +'분원 계정에서 그 날짜를 열어 <b>설명회 진행</b>을 켜주세요.</div>';
  html+='</div>';
  /* ---- 명단 ---- */
  /* ---- 학생 명단 : 상태 버튼 · 이름 검색 · 분원으로 걸러 본다 ---- */
  _jhRows=rows; _jhSem=semId;
  const brOpts=(session.role==='admin'?(db.branches||[]):[]).filter(b=>inScope[b.id]);
  html+='<div class="jh-card"><div class="jh-hd"><h3>학생 명단</h3>'
    +'<span class="why">버튼을 눌러 그 상태의 학생만 봅니다</span></div>'
    +'<div class="jh-fbar">'
      +'<input id="jhQ" class="jh-q" type="search" placeholder="학생 이름 · 회원코드 검색" value="'+esc(jhL().q)+'" oninput="jhSetQ(this.value)">'
      +(brOpts.length>1?'<select class="jh-sel" onchange="jhSetLBr(this.value)">'
        +'<option value="all">분원 전체</option>'
        + brOpts.map(b=>'<option value="'+b.id+'" '+(jhL().br===b.id?'selected':'')+'>'+esc(b.name)+'</option>').join('')
        +'</select>':'')
    +'</div><div id="jhListWrap"></div></div>';
  c.innerHTML=html;
  jhRenderList();
  jhdBind();
  jhTipBind(c);
}
/* 명단 필터 상태 — 다시 그려도 유지된다 */
let _jhRows=[], _jhSem='';
const JH_PER=20;                       // 한 쪽에 20명
function jhL(){ if(!state.jhList) state.jhList={q:'',br:'all',st:'all',pg:1}; if(!state.jhList.pg) state.jhList.pg=1; return state.jhList; }
function jhSetQ(v){ jhL().q=v; jhL().pg=1; jhRenderList(); }
function jhSetLBr(v){ jhL().br=v; jhL().pg=1; jhRenderList(); }
function jhSetLSt(v){ jhL().st=v; jhL().pg=1; jhRenderList(); }
function jhSetPg(n){ jhL().pg=n; jhRenderList();
  const w=document.getElementById('jhListWrap');
  if(w) w.scrollIntoView({behavior:'smooth', block:'start'}); }
/* 학생 한 명이 어느 칸에 들어가는지 — 버튼과 딱 1:1 */
function jhBucket(r, semId){
  const o=jhOutcome(r, semId);
  if(o==='wait')   return 'wait';
  if(o==='notenr') return 'notenr';
  if(o==='fail')   return 'fail';
  if(o==='enrolled'){
    const rec=jhRecOf(r, semId);
    if(!rec) return 'miss';
    return jhBadDate(rec, semId) ? 'baddate' : 'enr';
  }
  if(o==='cancel'||o==='noshow'||o==='parent') return 'off';
  return 'none';
}
const JH_BUCKETS=[['all','전체'],['wait','다음학기 대기'],['enr','등록 확정'],['miss','명단 누락'],
                  ['baddate','입학일 오류'],['notenr','미등록'],['fail','미통과'],['none','결과 미정'],['off','취소·노쇼']];
/* ---- '명단 누락' 되돌리기 ----
   레벨테스트에서 바로 등록을 눌러 학기 명단에 없는 학생. 두 갈래뿐이다:
   ① 다음 학기 등록이 맞다 → 그 학기 신규생(미배정)으로 넣는다
   ② 이번 학기 등록이 맞다 → 전형에서 빼서 이 명단에 다시 안 나오게 한다 */
/* 실패를 토스트로 흘리지 않는다 — 무엇이 왜 안 됐는지 화면에 띄운다 */
function jhErrModal(title, e){
  const msg=(e && (e.message||e.details||e.hint||e.code)) ? [e.message,e.details,e.hint,e.code].filter(Boolean).join(' · ') : String(e||'');
  console.error(title, e);
  waitModalOpen(
    '<div style="font-weight:800;font-size:16px;color:#b03a58">'+esc(title)+'</div>'
   +'<div style="margin-top:10px;background:#fdecf1;border-radius:10px;padding:11px 13px;font-size:12.5px;color:#8d3550;line-height:1.7;word-break:break-all">'+esc(msg||'알 수 없는 오류')+'</div>'
   +'<div style="font-size:11.5px;color:#a9a2b6;margin-top:9px;line-height:1.7">이 문구를 그대로 알려주시면 원인을 짚을 수 있습니다.</div>'
   +'<div style="display:flex;justify-content:flex-end;margin-top:14px">'
     +'<button style="border:1px solid #e2dcf2;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer;font:inherit;font-size:12.5px" onclick="waitModalClose()">닫기</button></div>');
}
/* 로컬 캐시를 믿지 않고 그 학기 명단을 DB에서 다시 읽는다 */
async function jhReloadSemRecs(semId){
  const t=TABLES.find(x=>x.key==='semesterRecords');
  const { data, error }=await sb.from('semester_records').select('*').eq('semester_id', semId);
  if(error) throw error;
  const fresh=(data||[]).map(t.fromRow);
  db.semesterRecords=(db.semesterRecords||[]).filter(x=>x.semesterId!==semId).concat(fresh);
}
function jhFixAsk(resId){
  const r=reservations.find(x=>x.id===resId); if(!r) return;
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const semId=jhSemId(), nxtNm=semNameFromId(semId), curNm=semNameFromId(state.semId);
  const btn='width:100%;text-align:left;border-radius:12px;padding:13px 15px;cursor:pointer;font:inherit;margin-top:9px';
  waitModalOpen(
    '<div style="font-weight:800;font-size:16.5px">'+esc(r.student_name||'학생')+' — 어느 학기 등록인가요?</div>'
   +'<div style="font-size:12.5px;color:#7b7488;margin-top:4px">'+esc(bName(r.branch_id))+' · 시험일 '+esc(edDs(r.reserved_date))+'</div>'
   +'<button style="'+btn+';border:1.5px solid #8b6ee8;background:#f6f3fc" onclick="jhFixToNext(\''+r.id+'\')">'
     +'<div style="font-size:14px;font-weight:800;color:#5b41b5">'+esc(nxtNm)+' 신규생으로 등록</div>'
     +'<div style="font-size:11.5px;color:#7b7488;line-height:1.6;margin-top:3px">'
     +'인원 현황 '+esc(nxtNm)+'에 <b>미배정 신규생</b>으로 들어갑니다. 반은 전체명단을 올리면 자동으로 채워집니다.</div></button>'
   +'<button style="'+btn+';border:1px solid #e2dcf2;background:#fff" onclick="jhFixToCur(\''+r.id+'\')">'
     +'<div style="font-size:14px;font-weight:800;color:#3a3742">'+esc(curNm)+' 등록이 맞습니다</div>'
     +'<div style="font-size:11.5px;color:#a9a2b6;line-height:1.6;margin-top:3px">'
     +'전형에서 빼고 이 명단에 다시 나오지 않게 합니다. 이번 학기 등록은 그대로 남습니다.</div></button>'
   +'<div style="display:flex;justify-content:flex-end;margin-top:14px">'
     +'<button style="border:1px solid #e2dcf2;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer;font:inherit;font-size:12.5px" onclick="waitModalClose()">취소</button></div>');
}
async function jhFixToNext(resId){
  waitModalClose();
  const r=reservations.find(x=>x.id===resId); if(!r) return;
  const semId=jhSemId(), nm=r.student_name||'';
  showSaving(semNameFromId(semId)+' 신규생으로 등록하는 중…');
  try{
    await enrollNewFromRes(r, semId, jhFirstDay(semId), '미배정');
    await jhReloadSemRecs(semId);        // 로컬 캐시 대신 DB를 다시 읽는다
    hideSaving();
  }catch(e){ hideSaving(); jhErrModal(nm+' 등록 실패', e); return; }
  jhRefresh();
  toast(nm+' · '+semNameFromId(semId)+' 신규생 등록 ✓');
}
async function jhFixToCur(resId){
  waitModalClose();
  showSaving('전형에서 빼는 중…');
  try{
    const { data, error }=await sb.from('level_test_reservations')
      .update({ admission_semester:ADM_NONE, wait_semester:null }).eq('id',resId).select();
    if(error) throw error;
    const i=reservations.findIndex(x=>x.id===resId);
    if(i>=0 && data && data[0]) reservations[i]=data[0];
    hideSaving();
  }catch(e){ hideSaving(); jhErrModal('전형에서 빼기 실패', e); return; }
  jhRefresh();
  toast('전형에서 뺐습니다 — 이번 학기 등록으로 남습니다 ✓');
}
/* 전부 다음 학기로 — 확인 한 번 받고 돌린다 */
function jhFixAllAsk(){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const semId=jhSemId(), list=jhMissList(semId);
  if(!list.length){ toast('처리할 학생이 없습니다'); return; }
  const names=list.slice(0,12).map(x=>esc(x.student_name||'?')).join(', ')+(list.length>12?' 외 '+(list.length-12)+'명':'');
  waitModalOpen(
    '<div style="font-weight:800;font-size:16.5px">'+list.length+'명을 '+esc(semNameFromId(semId))+'로 등록할까요?</div>'
   +'<div style="font-size:12.5px;color:#7b7488;line-height:1.8;margin-top:8px">'+names+'</div>'
   +'<div style="margin-top:12px;background:#fdf3e6;color:#a05f18;border-radius:10px;padding:10px 13px;font-size:12px;font-weight:700;line-height:1.7">'
   +'전부 <b>미배정 신규생</b>으로 들어갑니다. 이 중 <b>이번 학기에 등록한 학생이 섞여 있으면</b> 먼저 그 학생만 <b>처리</b>로 빼두세요.</div>'
   +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">'
     +'<button style="border:1px solid #e2dcf2;background:#fff;border-radius:9px;padding:9px 15px;cursor:pointer;font:inherit;font-size:12.5px" onclick="waitModalClose()">취소</button>'
     +'<button style="border:1px solid #8b6ee8;background:#8b6ee8;color:#fff;border-radius:9px;padding:9px 15px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:800" onclick="jhFixAllRun()">'+list.length+'명 등록</button></div>');
}
function jhMissList(semId){
  const scope={}; mgBranchList().forEach(b=>scope[b.id]=1);
  return jhRows(semId).filter(r=> scope[r.branchId] && jhBucket(r,semId)==='miss')
    .map(r=> reservations.find(x=>x.id===r.resId)).filter(Boolean);
}
async function jhFixAllRun(){
  waitModalClose();
  const semId=jhSemId(), list=jhMissList(semId);
  let n=0, fail=0;
  showSaving('0 / '+list.length+' 등록 중…');
  let lastErr=null;
  for(const r of list){
    try{ await enrollNewFromRes(r, semId, jhFirstDay(semId), '미배정'); n++; }
    catch(e){ fail++; lastErr=e; console.error('일괄 등록 실패', r.student_name, e); }
    showSaving((n+fail)+' / '+list.length+' 등록 중…');
  }
  try{ await jhReloadSemRecs(semId); }catch(e){ lastErr=lastErr||e; }
  hideSaving();
  jhRefresh();
  if(fail) jhErrModal(n+'명 등록 · '+fail+'명 실패', lastErr);
  else toast(n+'명을 '+semNameFromId(semId)+' 신규생으로 등록했습니다 ✓');
}
function jhRefresh(){
  const b=document.getElementById('dashBody');
  if(b && state.view==='dashboard' && state.dashView==='jh') renderJeonhyeongDash(b);
}
/* 입학일을 그 학기 첫날로 바로잡는다 — 인원 현황에서 다시 잡히게 */
async function jhFixDate(resId){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const row=_jhRows.find(x=>x.resId===resId); if(!row) return;
  const semId=_jhSem, rec=jhRecOf(row, semId);
  if(!rec){ toast('학기 명단에서 학생을 찾지 못했습니다','err'); return; }
  const d=jhFirstDay(semId);
  showSaving('입학일을 '+d+' 로 고치는 중…');
  try{
    const { error }=await sb.from('semester_records').update({ enroll_date:d }).eq('id', rec.id);
    if(error) throw error;
    rec.enrollDate=d;
    hideSaving();
  }catch(e){ hideSaving(); jhErrModal((row.name||'')+' 입학일 수정 실패', e); return; }
  jhRefresh();
  toast((row.name||'')+' 입학일을 '+d+' 로 고쳤습니다 ✓');
}
/* 입학일 오류를 한 번에 */
async function jhFixDateAll(){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const semId=_jhSem, d=jhFirstDay(semId);
  const list=_jhRows.filter(x=>jhBucket(x,semId)==='baddate');
  if(!list.length) return;
  let n=0, fail=0, lastErr=null;
  showSaving('0 / '+list.length+' 입학일 수정 중…');
  for(const row of list){
    const rec=jhRecOf(row, semId);
    if(!rec){ fail++; continue; }
    try{
      const { error }=await sb.from('semester_records').update({ enroll_date:d }).eq('id', rec.id);
      if(error) throw error;
      rec.enrollDate=d; n++;
    }catch(e){ fail++; lastErr=e; console.error('입학일 수정 실패', row.name, e); }
    showSaving((n+fail)+' / '+list.length+' 입학일 수정 중…');
  }
  hideSaving(); jhRefresh();
  if(fail) jhErrModal(n+'건 수정 · '+fail+'건 실패', lastErr);
  else toast(n+'명의 입학일을 '+d+' 로 고쳤습니다 ✓');
}
function jhRenderList(){
  const wrap=document.getElementById('jhListWrap'); if(!wrap) return;
  const semId=_jhSem, F=jhL(), q=String(F.q||'').trim().toLowerCase();
  // 상태 버튼의 숫자는 '검색·분원까지 적용한 뒤'의 숫자다
  const base=_jhRows.filter(r=>
       (F.br==='all' || r.branchId===F.br)
    && (!q || String(r.name||'').toLowerCase().includes(q) || String(r.code||'').toLowerCase().includes(q)));
  const cnt={all:base.length}; base.forEach(r=>{ const k=jhBucket(r,semId); cnt[k]=(cnt[k]||0)+1; });
  if(F.st!=='all' && !cnt[F.st]) F.st='all';
  let h='';
  h+='<div class="jh-chips">'+JH_BUCKETS.map(([k,lab])=>{
    const n=cnt[k]||0;
    return '<button class="jh-chip'+(F.st===k?' on':'')+(n?'':' zero')+'"'+(n?'':' disabled')
      +' onclick="jhSetLSt(\''+k+'\')">'+lab+'<b>'+n+'</b></button>';
  }).join('')
    +'<button class="jh-chip" style="margin-left:auto;border-color:#8b6ee8;color:#5b41b5;font-weight:800" onclick="jhExportList()" title="지금 보이는 조건의 학생 명단과, 신규 명단 중 전형에 연결 안 된 학생을 엑셀로 받습니다">엑셀 다운로드</button>'
    +'</div>';
  if(F.st==='baddate' && cnt.baddate && curCanEdit())
    h+='<div class="jh-note warn"><span style="flex:1 1 320px">학기 명단에는 있는데 <b>입학일이 '+esc(semNameFromId(semId))+' 달이 아닙니다.</b> '
      +'인원 현황은 입학일로 세기 때문에 신규생 목록에서 빠집니다. 입학일을 <b>'+esc(jhFirstDay(semId))+'</b> 로 고치면 다시 잡힙니다.</span>'
      +'<button class="jh-bulk warn" onclick="jhFixDateAll()">'+cnt.baddate+'명 입학일 고치기</button></div>';
  if(F.st==='miss' && cnt.miss && curCanEdit())
    h+='<div class="jh-note"><span style="flex:1 1 320px">이 학생들은 <b>레벨테스트에서 바로 등록</b>을 눌러 '+esc(semNameFromId(semId))+' 명단에 없습니다. '
      +'오른쪽 <b>처리</b>를 눌러 학생마다 어느 학기 등록인지 정해 주세요.</span>'
      +'<button class="jh-bulk" onclick="jhFixAllAsk()">'+cnt.miss+'명 전부 '+esc(semNameFromId(semId))+'로 등록</button></div>';
  const list=base.filter(r=> F.st==='all' || jhBucket(r,semId)===F.st);
  if(!list.length){
    h+='<div style="padding:30px 0;text-align:center;color:#a9a2b6;font-size:13px">'
      +(base.length?'이 조건에 맞는 학생이 없습니다.':'전형으로 잡힌 학생이 아직 없습니다.')+'</div>';
    wrap.innerHTML=h; return;
  }
  const ord=r=>{ const k=jhBucket(r,semId); return ['miss','wait','enr','notenr','fail','none','off'].indexOf(k); };
  const sorted=list.slice().sort((a,b)=> (ord(a)-ord(b)) || String(a.name).localeCompare(String(b.name),'ko'));
  // 20명씩 끊는다. 끝없이 스크롤하면 몇 번째 학생을 보고 있는지 알 수가 없다.
  const pgN=Math.max(1, Math.ceil(sorted.length/JH_PER));
  const pg=Math.min(Math.max(1, F.pg||1), pgN);  F.pg=pg;
  const from=(pg-1)*JH_PER, page=sorted.slice(from, from+JH_PER);
  h+='<div style="overflow-x:auto"><table class="jh-l"><thead><tr><th class="no">#</th>'
    +['학생','회원코드','분원','전형','포함 이유','학교 / 학년','시험일','상태','비고'].map(t=>'<th>'+t+'</th>').join('')
    +'</tr></thead><tbody>';
  page.forEach((r,i2)=>{
    const sg=[r.school,gradeTxt(r.grade)].filter(Boolean).join(' · ');
    const tk=jhTrack(r.branchId,r.date,semId);
    h+='<tr>'
      +'<td class="no">'+(from+i2+1)+'</td>'
      +'<td class="nm">'+esc(r.name||'?')+'</td>'
      +'<td class="cd">'+esc(r.code||'—')+'</td>'
      +'<td>'+esc(bName(r.branchId))+'</td>'
      +'<td>'+jhTrackChip({key:tk.key, kind:(tk.brief?'brief':'ind'), label:tk.label})+'</td>'
      +'<td>'+jhViaChip(r.via)+'</td>'
      +'<td>'+esc(sg||'—')+'</td>'
      +'<td>'+esc(r.date||'—')+'</td>'
      +'<td>'+jhStateChip(r, semId)+'</td>'
      +'<td class="rs">'+(function(){
          const bk=jhBucket(r,semId);
          if(curCanEdit() && bk==='miss')    return '<button class="jh-fix" onclick="jhFixAsk(\''+r.resId+'\')">처리</button>';
          if(curCanEdit() && bk==='baddate') return '<button class="jh-fix warn" onclick="jhFixDate(\''+r.resId+'\')">입학일 고치기</button>';
          return esc(r.reason||'');
        })()+'</td></tr>';
  });
  h+='</tbody></table></div>';
  h+=jhPager(pg, pgN, sorted.length, from, page.length);
  wrap.innerHTML=h;
}
/* 레벨테스트 없이 바로 등록한 신규생 — 이 학기 신규·복귀 명단에는 있는데 전형 학생(예약) 중 아무도 가리키지 않는 사람.
   전형은 예약에서 출발하는 표라서 이런 학생은 어디에도 안 잡힌다. 등록 숫자에 '*'로 더해 보여 신규 명단 인원과 맞춘다
   (예약→응시→등록→전환율 흐름은 그대로 둔다 — 시험을 안 본 학생이 섞이면 흐름이 어긋난다). */
function jhDirectRecs(rows, semId, inScope){
  const used=new Set();
  rows.forEach(r=>{ const rc=jhRecOf({code:r.code||'',name:r.name||'',branchId:r.branchId,school:r.school||'',grade:r.grade||'',phone:r.phone||''}, semId); if(rc) used.add(rc.id); });
  return (db.semesterRecords||[]).filter(x=> x.semesterId===semId && inScope[x.branchId] && x.status==='active'
    && (x.kind||'regular')!=='exam' && (x.origin==='new'||x.origin==='return') && !used.has(x.id));
}
function jhDirectWhy(list, total, multiBr){
  if(!list.length) return '';
  const nm=list.slice(0,10).map(x=>{ const st=getStudent(x.studentId)||{};
    return (st.name||'?')+'('+[st.school,gradeTxt(st.grade)].filter(Boolean).join(' ')+(multiBr?' · '+bName(x.branchId):'')+')'; }).join(', ')
    +(list.length>10?' 외 '+(list.length-10)+'명':'');
  return '등록 '+total+'명 = 레벨테스트를 거친 '+(total-list.length)+'명 + 레벨테스트 없이 등록 '+list.length+'명 · '+nm
    +' · 신규 명단 인원과 같은 숫자예요. 등록률·결과 확정은 레벨테스트를 거친 학생 기준이에요.';
}
/* 전형 학생 명단 엑셀 — 두 장.
   ① 전형 학생: 지금 조건(분원·검색·상태 버튼)에 맞는 학생 전부 + 그 학생이 연결된 학기 신규 명단의 회원코드·반.
   ② 연결 안 된 신규: 이 학기 신규·복귀 명단에는 있는데 전형 학생 중 아무도 가리키지 않는 사람.
      '신규 명단 137명인데 전형 등록 확정은 136' 처럼 숫자가 하나 어긋날 때 그 한 명을 이름으로 찾으려고 만들었다
      (레벨테스트를 안 거치고 바로 등록한 학생이거나, 예약과 못 짝지은 학생이다). 분원 필터와 상관없이 분원 전체를 본다. */
function jhExportList(){
  if(typeof XLSX==='undefined'){ toast('엑셀 도구를 불러오지 못했어요','err'); return; }
  const semId=_jhSem, F=jhL(), q=String(F.q||'').trim().toLowerCase();
  const base=_jhRows.filter(r=>
       (F.br==='all' || r.branchId===F.br)
    && (!q || String(r.name||'').toLowerCase().includes(q) || String(r.code||'').toLowerCase().includes(q)));
  const list=base.filter(r=> F.st==='all' || jhBucket(r,semId)===F.st);
  const bkName=Object.fromEntries(JH_BUCKETS);
  const qOf=r=>({code:r.code||'',name:r.name||'',branchId:r.branchId,school:r.school||'',grade:r.grade||'',phone:r.phone||''});
  const head1=['번호','상태','학생명','예약 회원코드','분원','전형','포함 이유','학교','학년','시험일','연결된 명단 회원코드','연결된 명단 반','입학일'];
  const rows1=[head1];
  list.forEach((r,i)=>{
    const rec=jhRecOf(qOf(r), semId), st=rec?getStudent(rec.studentId):null, tk=jhTrack(r.branchId,r.date,semId);
    rows1.push([i+1, bkName[jhBucket(r,semId)]||'', r.name||'', r.code||'', bName(r.branchId), tk.label||'',
      ({brief:'설명회 날',btn:'전형 버튼',wait:'다음학기 대기',mv:'이동 기록'})[r.via]||r.via||'',
      r.school||'', gradeTxt(r.grade)||'', r.date||'', st?st.code:'', rec?(rec.classLabel||rec.className||''):'', rec?(rec.enrollDate||''):'']);
  });
  // ② 연결 안 된 신규 — 분원 전체 기준
  const used=new Set();
  _jhRows.forEach(r=>{ const rec=jhRecOf(qOf(r), semId); if(rec) used.add(rec.id); });
  const brs=(F.br==='all'?mgBranchList().map(b=>b.id):[F.br]);
  const rows2=[['학생명','회원코드','분원','반','담임','학교','학년','입학일','구분']];
  (db.semesterRecords||[]).filter(x=> x.semesterId===semId && brs.indexOf(x.branchId)>=0 && x.status==='active'
      && (x.kind||'regular')!=='exam' && (x.origin==='new'||x.origin==='return') && !used.has(x.id))
    .forEach(x=>{ const st=getStudent(x.studentId)||{};
      rows2.push([st.name||'?', st.code||'', bName(x.branchId), x.classLabel||x.className||'', x.teacher||'', st.school||'', gradeTxt(st.grade)||'', x.enrollDate||'', x.origin==='return'?'복귀':'신규']); });
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows1), '전형 학생('+list.length+')');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows2), '연결 안 된 신규('+(rows2.length-1)+')');
  const brNm=F.br==='all'?'전체':bName(F.br);
  XLSX.writeFile(wb, '전형현황_학생명단_'+brNm+'_'+semNameFromId(semId)+'.xlsx');
  toast('엑셀을 받았어요 — 두 번째 장이 신규 명단 중 전형에 연결 안 된 학생이에요','ok');
}
/* 쪽 번호 — 쪽이 많아도 줄이 넘치지 않게 앞뒤 두 개씩만 펼친다 */
function jhPager(pg, pgN, total, from, shown){
  if(total<=JH_PER) return '<div class="jh-pg one"><span class="cnt">전체 <b>'+total+'</b>명</span></div>';
  const btn=(n,lab,on,dis)=> '<button class="jh-pb'+(on?' on':'')+'"'+(dis?' disabled':'')
    +' onclick="jhSetPg('+n+')">'+lab+'</button>';
  const nums=[]; const add=n=>{ if(nums.indexOf(n)<0 && n>=1 && n<=pgN) nums.push(n); };
  add(1); for(let i=pg-2;i<=pg+2;i++) add(i); add(pgN);
  nums.sort((a,b)=>a-b);
  let mid=''; let last=0;
  nums.forEach(n=>{ if(last && n-last>1) mid+='<span class="gap">…</span>'; mid+=btn(n,n,n===pg); last=n; });
  return '<div class="jh-pg">'
    +'<span class="cnt">전체 <b>'+total+'</b>명 중 <b>'+(from+1)+'–'+(from+shown)+'</b></span>'
    + btn(pg-1,'← 이전',0,pg<=1) + mid + btn(pg+1,'다음 →',0,pg>=pgN)
    +'</div>';
}
/* ---------- 대시보드: 인원 현황 (진짜 데이터 + CHESS/ACE) ---------- */
function branchList(){ return session.role==='admin' ? db.branches : db.branches.filter(b=>b.id===session.branchId); }
function rateCls(r){ return r<3?'lo':r<5?'mid':'hi'; }
/* CHESS/ACE 분류 (기존 로직 포팅) — 반이름 앞 레벨코드로 판정 */
const CHESS_LEVELS=['IS','ISA','ISB','DSA','DSB','DSC','DSD','LSA','LSB','LSC','LSD','MSA','MSB'];
function levelAlphaOf(cn){ const m=String(cn||'').match(/^\s*\[([A-Za-z]+)/); return m?m[1].toUpperCase():''; }
function isChess(cn){ const a=levelAlphaOf(cn); return a?CHESS_LEVELS.includes(a):false; }
function countCA(recs){ let c=0,a=0; recs.forEach(r=>{ isChess(r.className)?c++:a++; }); return {chess:c,ace:a,total:c+a}; }
function getStudent(id){ return (db.students||[]).find(s=>s.id===id); }
function bName(x){ const b=(db.branches||[]).find(v=>v.id===x||v.name===x); return b?b.name:(x||''); }
function sName(r){ const s=getStudent(r.studentId); return s?s.name:'?'; }

/* ============================================================================
   ACE 이관 (체스→에이스) — 본사 대시보드용. 분원 쪽(inwon-app/app.js)에 같은
   개념의 aceMoveCandidates()가 하나 더 있다 — CHESS/ACE 판정이 원래 세 군데
   따로 있던 것처럼(CLAUDE.md 참고) 이것도 화면이 서로 다른 앱이라 각자 둔다.
   로직을 바꿀 땐 양쪽 다 같이 고칠 것.
   ============================================================================ */
function prevSemId(semId){
  const m=String(semId||'').match(/sem_(\d+)_(\w+)/); if(!m) return null;
  const order=['spring','summer','fall','winter']; let year=+m[1], idx=order.indexOf(m[2]);
  if(idx<0) return null;
  idx--; if(idx<0){ idx=3; year--; }
  return `sem_${year}_${order[idx]}`;
}
function aceMoveSeasonOn(semId){ const m=String(semId||'').match(/sem_\d+_(\w+)/); return !!m && (m[1]==='fall'||m[1]==='winter'); }
function isGradeE5(grade){ return /5/.test(String(grade||'')); }
/* 운정1은 에이스(중등)반이 없어서, 초5 체스→에이스로 넘어가는 학생은 반이 아니라
   분원 자체를 운정2로 옮긴다 — 시스템엔 그냥 '전출'로만 남아서, 같은 분원 안에서
   전/후학기를 비교하는 아래 로직으로는 이 학생들이 안 잡힌다(운정1 이관 실적 누락).
   그래서 이 전출-전입 짝만 따로 찾아서 운정1 이관 실적에 얹어준다. (inwon-app/app.js와 동일하게 유지) */
const ACE_LINKED_TRANSFER = {br_unjeong1:'br_unjeong2'};
function semSeasonOf(semId){ const m=String(semId||'').match(/sem_\d+_(\w+)/); return m?m[1]:''; }
function semYearOf(semId){ const m=String(semId||'').match(/sem_(\d+)_/); return m?+m[1]:0; }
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
let ACE_MOVE_OUTCOMES={}, ACE_MOVE_OUTCOMES_SEM=null, ACE_MOVE_OUTCOMES_OK=true;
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
/* 2026-12-16 운영자 결정: 'x'(예전 이름 '기타')는 '신규 에이스 입학' — 체스를 안 거치고 처음부터 B레벨 에이스로 들어와 가을 진급고사를 본 학생.
   1차·2차 칸에는 안 넣고 따로 세되, 진급고사를 봤고 겨울 에이스 반이라 대상자·진급률(분모·분자)에는 포함한다(안 그러면 1차+2차+이 칸+퇴원…의 합이 대상자와 안 맞음). 두 앱 같은 규칙. */
/* 1차/2차 구분 (2026-12-15 부장님 요청) — 담임이 고른 값과 무관하게 '반 기록'만으로 가른다.
   '1' = 1차 얼리버드: 여름엔 체스반이었는데 가을학기에 이미 에이스반(진급고사 없이 가을에 올라감)
   '2' = 2차 정식 진급: 가을엔 체스반이었고 이번(겨울) 학기엔 에이스반 — 운정1→운정2 이관도 여기
   'x' = 기타: 가을에 B레벨 에이스반인데 여름 체스 기록이 없음(신규 입학 등, 확인 필요). 원래부터 A1·A2 같은 에이스는 대상자(후보)에 아예 안 들어온다
   'wd'= 퇴원이거나, 가을에 체스였는데 이번 학기에 아직 에이스반이 아님(겨울 명단 미반영 · 가을학기를 보는 중)
   한 학생은 한 칸에만 센다. 운정1→운정2 이관생은 가을학기에 운정2 에이스반 기록이 있으면 1차, 없으면 2차.
   (2026-12-15 DB 조회: 1차 59 · 2차 288 · 겨울 기록 없음 39 — 가짜 반 기록으로 판정만 확인, 실제 화면은 아직) */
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
  return x.moved ? '2' : 'wd';
}
/* 진급 여부 — 담임이 '진급여부 선택'에서 직접 고른 것만 '진급'/'진급 안함'. 행이 없으면 '선택 전'(inwon-app/app.js 와 같은 규칙) */
function aceMoveStatusOf(x){
  if(x.withdrawn) return 'withdraw';
  const o = ACE_MOVE_OUTCOMES[x.rec.studentId];
  if(!o) return (x.transferred && x.moved) ? 'promote' : 'undecided';   // 에이스 분원으로 이관(에이스 반 배정까지 됨) = 진급
  return o.decision==='promote' ? 'promote' : 'hold';
}
/* 진급 숫자 — 분원 학사관리 대시보드와 같은 기준(inwon-app/app.js aceMoveStatsOf).
   예전엔 '지금 에이스 반에 있는 학생'을 전부 얼리버드로 세서 겨울학기에 진급률이 100% 로 떴다(2026-12-04 본사 화면).
   · 진급 = 담임이 '진급'으로 확정한 학생. 진급률 = 진급 ÷ 대상자 전체(퇴원 포함).
   · 담임이 고른 값은 loadAceMoveOutcomes 로 불러온 뒤에만 맞다 — 안 불러왔으면 loaded=false. */
function aceMoveStats(branchId, semId){
  const list=aceMoveCandidates(branchId, semId);
  const cohort=aceMoveCohortSemId(semId);
  const loaded = ACE_MOVE_OUTCOMES_SEM===cohort && ACE_MOVE_OUTCOMES_OK;
  const cnt={promote:0,hold:0,undecided:0,withdraw:0};
  list.forEach(x=>{ cnt[aceMoveStatusOf(x)]++; });
  const total=list.length;
  return {total, loaded, promoted:cnt.promote, held:cnt.hold, waiting:cnt.undecided, withdrawn:cnt.withdraw,
    rate: total? Math.round(cnt.promote/total*1000)/10 : 0};
}

/* ── 전출입 매칭 현황 (학기를 넘나드는 이동도 회원코드로 짝지어 한 화면에 · 어드민 전용) ── */
function _xrSemShort(id){ const m=String(id).match(/sem_(\d+)_(\w+)/); if(!m) return String(id); const yy=String(m[1]).slice(2); const s={spring:'봄',summer:'여름',fall:'가을',winter:'겨울'}[m[2]]||m[2]; return yy+s; }
function _xrMd(d){ const m=String(d||'').match(/\d{4}-(\d{1,2})-(\d{1,2})/); return m?(parseInt(m[1],10)+'/'+parseInt(m[2],10)):''; }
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
  if(session.role!=='admin') return '';
  const moves=xferReconMoves(); if(!moves.length) return '';
  const matched=moves.filter(m=>m.o&&m.i).length, mismatch=moves.length-matched;
  const bn=id=>{ const n=bName(id); return String(n).replace(/분원$/,'')||'?'; };
  const cell=(o,isOut)=>{ if(!o) return '<span style="color:#b7791f;font-weight:800;font-size:12px">— 없음</span>';
    const bg=isOut?'#fdeef0':'#eef2fb', fg=isOut?'#b5405a':'#3a5a86';
    return '<span style="display:inline-flex;align-items:center;gap:7px"><span style="background:'+bg+';color:'+fg+';border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:800">'+esc(bn(o.from))+'→'+esc(bn(o.to))+'</span><span style="font-size:11px;color:#9a93b0;font-weight:700">'+esc(_xrSemShort(o.sem))+' '+esc(_xrMd(o.date))+'</span></span>'; };
  const rows=moves.map(m=>{ const ok=m.o&&m.i; const who=m.o||m.i;
    const stt = ok?'<span style="background:#e8f6ec;color:#0ca30c;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:20px">✓ 짝맞음</span>'
      :'<span style="background:#fff3d6;color:#b7791f;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:20px">⚠ '+(m.i?'전출 없음':'전입 없음')+'</span>';
    return '<tr style="'+(ok?'':'background:#fffaf0')+'">'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa"><b>'+esc(who.name)+'</b> <span style="font-size:10.5px;color:#9a93b0;font-family:monospace">'+esc(who.code)+'</span></td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa">'+cell(m.o,true)+'</td>'
      +'<td style="padding:9px 4px;border-bottom:1px solid #f4f1fa;color:#9a93b0">→</td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa">'+cell(m.i,false)+'</td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid #f4f1fa;text-align:right">'+stt+'</td></tr>';
  }).join('');
  return '<style>details.xrecon>summary::-webkit-details-marker{display:none}</style>'
    +'<details class="xrecon" style="margin:0 0 16px;border:1px solid #ece8f5;border-radius:14px;background:#fff;overflow:hidden">'
    +'<summary style="list-style:none;cursor:pointer;padding:13px 16px;display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:800;color:#2f3138">'
    +'<span>전출입 매칭 현황</span>'
    +'<span style="font-size:12px;font-weight:700;color:#6b6385">전출 '+moves.filter(m=>m.o).length+' · 전입 '+moves.filter(m=>m.i).length+' · 짝맞음 '+matched+'</span>'
    +(mismatch>0?'<span style="font-size:12px;font-weight:800;color:#e5484d;background:#fdecec;padding:2px 10px;border-radius:20px">⚠ 미매칭 '+mismatch+'</span>':'<span style="font-size:12px;font-weight:800;color:#0ca30c">✓ 모두 매칭</span>')
    +'<span style="margin-left:auto;font-size:11.5px;color:#9a93b0;font-weight:700">펼치기 ▾</span>'
    +'</summary>'
    +'<div style="max-height:440px;overflow:auto;border-top:1px solid #ece8f5">'
    +'<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>'
    +'<th style="text-align:left;padding:9px 12px;font-size:11px;color:#9a93b0;font-weight:700;position:sticky;top:0;background:#faf8fe">학생</th>'
    +'<th style="text-align:left;padding:9px 12px;font-size:11px;color:#9a93b0;font-weight:700;position:sticky;top:0;background:#faf8fe">전출(나간 곳)</th>'
    +'<th style="position:sticky;top:0;background:#faf8fe"></th>'
    +'<th style="text-align:left;padding:9px 12px;font-size:11px;color:#9a93b0;font-weight:700;position:sticky;top:0;background:#faf8fe">전입(들어간 곳)</th>'
    +'<th style="text-align:right;padding:9px 12px;font-size:11px;color:#9a93b0;font-weight:700;position:sticky;top:0;background:#faf8fe">상태</th>'
    +'</tr></thead><tbody>'+rows+'</tbody></table></div>'
    +'</details>';
}

function renderDashboard(c){
  const semNm=semName(state.semId);
  const months=semesterMonths(state.semId);
  const brs=branchList();
  if(state.dashMonthIdx==null) state.dashMonthIdx=-1;
  const mi=state.dashMonthIdx, whole=mi<0;
  const scope = whole ? (m=>months.includes(m)) : (m=>m===months[mi]);
  const data=brs.map(b=>{
    const recs=recordsOf(b.id,state.semId);
    const mc=monthlyClosing(recs,months);
    // 기준(학기초 or 그 달 시작) 인원 레코드 — 월 선택 시에도 CHESS/ACE 세도록 실제 레코드로 계산
    let startRecs;
    if(whole){ startRecs = recs.filter(r=>enrollMonth(r)==null); }
    else {
      const prior = months.slice(0, mi);   // 그 달보다 앞선 달들
      startRecs = recs.filter(r=>{
        const em=enrollMonth(r);
        const enrolledByStart = (em==null) || prior.includes(em);   // 학기초부터 or 이전 달 입학
        if(!enrolledByStart) return false;
        const wm=withdrawMonth(r);
        return !(wm!=null && prior.includes(wm));                   // 이전 달에 이미 나간 학생 제외
      });
    }
    // 학기 전체: 원무(인원현황)와 동일하게 origin·상태 기준 집계(입학일/퇴원일 날짜 오류에 영향 안 받음). 월별: 날짜 기준 유지.
    const nwRecs = whole ? recs.filter(r=>(r.origin==='new'||r.origin==='return')&&!r.transferIn)
                         : recs.filter(r=>scope(enrollMonth(r))&&!r.transferIn);
    const tiRecs = whole ? recs.filter(r=>r.transferIn)
                         : recs.filter(r=>scope(enrollMonth(r))&&r.transferIn);
    const wdRecs = whole ? recs.filter(r=>!r.transfer&&(r.status==='withdraw'||(r.status==='active'&&r.withdrawDate)))
                         : recs.filter(r=>scope(withdrawMonth(r))&&!r.transfer);
    const trRecs = whole ? recs.filter(r=>r.status==='withdraw'&&r.transfer)
                         : recs.filter(r=>scope(withdrawMonth(r))&&r.transfer);
    const actRecs = recs.filter(r=>r.status==='active');
    // 학기 전체 학기초 = 재원+퇴원+전출−신규−전입 (원무와 동일 공식, 항상 재원과 정합). 월별은 기존 날짜기준(startRecs) 유지.
    const baseNum = whole ? (actRecs.length + wdRecs.length + trRecs.length - nwRecs.length - tiRecs.length) : startRecs.length;
    return {b, mc, startRecs, nwRecs, tiRecs, wdRecs, trRecs, actRecs, baseNum};
  });
  const flat=(g)=>{ const a=[]; data.forEach(d=>a.push(...g(d))); return a; };
  const caNew=countCA(flat(d=>d.nwRecs)), caTi=countCA(flat(d=>d.tiRecs)), caWd=countCA(flat(d=>d.wdRecs)), caTr=countCA(flat(d=>d.trRecs)), caAct=countCA(flat(d=>d.actRecs));
  // 학기초 CHESS/ACE도 같은 공식(학기 전체) → 카드/표가 재원과 정합. 월별은 날짜기준 유지.
  const caStart = whole
    ? { chess: caAct.chess+caWd.chess+caTr.chess-caNew.chess-caTi.chess,
        ace:   caAct.ace  +caWd.ace  +caTr.ace  -caNew.ace  -caTi.ace,
        total: caAct.total+caWd.total+caTr.total-caNew.total-caTi.total }
    : countCA(flat(d=>d.startRecs));
  const baseTot=caStart.total;
  const sumRate=wdRatePct(caWd.total, baseTot+caNew.total+caTi.total);
  const net=caNew.total+caTi.total-caWd.total-caTr.total;
  const best = data.length? Math.min(...data.map(d=>{ const b2=d.baseNum, nw=d.nwRecs.length, ti=d.tiRecs.length, wd=d.wdRecs.length; return wdRatePct(wd, b2+nw+ti); })) : 0;
  const baseLabel = whole ? '학기초' : '전월마감';

  const title = session.role==='admin' ? '전 분원 인원 현황' : `${(db.branches.find(b=>b.id===session.branchId)||{}).name||'분원'} 인원 현황`;
  const periodTxt = whole ? '학기 전체' : `${months[mi]}월`;
  let h=`<div class="page-h"><div><h2><span class="h-ic">${icon('clip',24)}</span><span class="em">${title}</span></h2><p>${esc(semNm)} · ${periodTxt} 기준</p></div>
    <div class="pick"><span>기간</span><select onchange="state.dashMonthIdx=+this.value;render()">
      <option value="-1" ${whole?'selected':''}>학기 전체</option>
      ${months.map((m,i)=>`<option value="${i}" ${i===mi?'selected':''}>${m}월</option>`).join('')}
    </select></div></div>`;

  // 분원별 표의 CHESS/ACE 뱃지 옆에 "총원 대비 몇 %"를 소수점 한 자리로 붙여준다.
  // 총원이 0이면(탕정분원처럼 아직 학생이 없는 분원) 나눗셈이 안 되니 비워둔다.
  const caPct=(n,total)=>total?`<span class="ca-pct">${(n/total*100).toFixed(1)}%</span>`:'';
  // KPI 카드 (CHESS/ACE 포함)
  const caCard=(label,dot,ca)=>`<div class="kpi"><div class="l"><span class="kdot" style="background:${dot}"></span>${label}</div>
    <div class="v num">${fmt(ca.total)}<span class="unit">명</span></div>
    ${ca.chess!=null?`<div class="ca"><span class="ca-chess">CHESS ${ca.chess}</span><span class="ca-ace">ACE ${ca.ace}</span></div>`:'<div class="ca"></div>'}</div>`;
  h+=`<div class="kpis">
    ${caCard(whole?'전체 학기초':'전월마감','var(--brand)',caStart)}
    ${caCard('전체 신규','var(--pos)',caNew)}
    ${caCard('전체 전입','var(--blue)',caTi)}
    ${caCard('전체 퇴원','var(--neg)',caWd)}
    ${caCard('전체 전출','var(--peach)',caTr)}
    <div class="kpi"><div class="l"><span class="kdot" style="background:var(--warn)"></span>전체 퇴원율</div><div class="v num ${sumRate<3?'pos':sumRate<5?'wn':'neg'}">${sumRate.toFixed(1)}<span class="unit">%</span></div><div class="d mut">순증감 ${net>=0?'+':''}${net}</div></div>
    ${caCard('현 재원생','var(--brand)',caAct)}
  </div>`;

  // 전출입 매칭 현황 (어드민 전용, 접이식) — 분원별 표 위
  h+= xferReconBox();

  // 표
  _notePops=[];
  h+=`<div class="twrap"><div class="tw-h"><div class="t">분원별 인원 현황 (${periodTxt})</div>
    <div class="leg"><span><span class="dot" style="background:var(--pos)"></span>신입·전입</span><span><span class="dot" style="background:var(--neg)"></span>퇴원·전출</span><span><span class="dot" style="background:#c24a4a"></span>CHESS</span><span><span class="dot" style="background:#356fb2"></span>ACE</span></div></div>
    <div class="scroll"><table class="grid"><thead>
    <tr class="sub"><th class="col-b">분원</th><th>${baseLabel}</th><th class="sep-l">신입</th><th>전입</th><th>퇴원</th><th>전출</th><th class="col-now">현재 재원</th><th class="col-rate">퇴원율</th><th class="col-note">비고</th></tr>
    </thead><tbody>`;
  data.forEach(d=>{
    const b2=d.baseNum, nw=d.nwRecs.length, ti=d.tiRecs.length, wd=d.wdRecs.length, tr=d.trRecs.length;
    const rate=wdRatePct(wd, b2+nw+ti); const isBest=rate===best&&data.length>1;
    const ca=countCA(d.actRecs);
    const notes=[];
    d.tiRecs.forEach(r=>notes.push(`<span class="n-in">↘ 전입 ${esc(sName(r))}${r.transferTo?' ←'+esc(bName(r.transferTo)):''}</span>`));
    d.trRecs.forEach(r=>notes.push(`<span class="n-out">↗ 전출 ${esc(sName(r))}${r.transferTo?'→'+esc(bName(r.transferTo)):''}</span>`));
    /* 전입·전출이 수십 명이면 비고 칸이 화면을 꽉 채웠다(운정2 전입 67명). 앞 3명만 보이고 나머지는 '외 N명'에 마우스를 올리면 말풍선으로 뜬다. */
    let noteHtml;
    if(notes.length>NOTE_SHOW){
      _notePops.push('<div class="np-h">'+esc(d.b.name)+' · 전입 '+ti+' · 전출 '+tr+'</div>'+notes.join(''));
      noteHtml=notes.slice(0,NOTE_SHOW).join('')+'<span class="n-more" data-i="'+(_notePops.length-1)+'" onmouseenter="notePopShow(this)" onmouseleave="notePopHide()">외 '+(notes.length-NOTE_SHOW)+'명 ▾</span>';
    } else noteHtml=notes.length?notes.join(''):'<span class="mut">·</span>';
    h+=`<tr><td class="col-b">${esc(d.b.name)}</td><td class="num">${b2}</td>
      <td class="num in sep-l">${nw?'+'+nw:'·'}</td><td class="num jin">${ti?'+'+ti:'·'}</td>
      <td class="num out">${wd?'-'+wd:'·'}</td><td class="num out">${tr?'-'+tr:'·'}</td>
      <td class="col-now"><div class="now-wrap"><span class="now-num num">${ca.total}</span><span class="now-ca"><span class="ca-line"><span class="ca-chess">CHESS ${ca.chess}</span>${caPct(ca.chess,ca.total)}</span><span class="ca-line"><span class="ca-ace">ACE ${ca.ace}</span>${caPct(ca.ace,ca.total)}</span></span></div></td>
      <td class="col-rate"><span class="rate ${rateCls(rate)} ${isBest?'best':''}">${rate.toFixed(1)}%</span></td>
      <td class="col-note">${noteHtml}</td></tr>`;
  });
  if(data.length>1){   // 분원이 여러 개(=어드민)일 때만 합계 행 표시. 분원 계정은 자기 한 줄뿐이라 합계 불필요
  h+=`<tr class="sum"><td class="col-b">합계</td><td class="num">${fmt(baseTot)}</td>
    <td class="num sep-l">+${caNew.total}</td><td class="num">${caTi.total?'+'+caTi.total:'·'}</td><td class="num">-${caWd.total}</td><td class="num">${caTr.total?'-'+caTr.total:'·'}</td>
    <td class="col-now"><div class="now-wrap"><span class="now-num num">${fmt(caAct.total)}</span><span class="now-ca"><span class="ca-line"><span class="ca-chess">CHESS ${caAct.chess}</span>${caPct(caAct.chess,caAct.total)}</span><span class="ca-line"><span class="ca-ace">ACE ${caAct.ace}</span>${caPct(caAct.ace,caAct.total)}</span></span></div></td>
    <td class="col-rate"><span class="rate ${rateCls(sumRate)}">${sumRate.toFixed(1)}%</span></td><td class="col-note"></td></tr>`;
  }
  h+='</tbody></table></div></div>';

  // 월별 상세 — 월 카드 (위 KPI줄과 리듬 맞춤, 폭은 위 표와 동일하게 꽉 참)
  const trend=months.map((m,i)=>{ let ins=0,outs=0; data.forEach(d=>{const cc=d.mc.cells[i];ins+=cc.newThis+cc.transferIn;outs+=cc.withdraw+cc.transfer;}); return {m,ins,outs}; });
  h+=`<div class="mtitle">학기 월별 상세 <span>신규 · 퇴원 · 순증감</span></div><div class="mcards">`;
  trend.forEach(t=>{ const nn=t.ins-t.outs; const nnTxt=nn>0?'순증 +'+nn:(nn<0?'순증 '+nn:'순증 0');
    h+=`<div class="mcard"><div class="mc-top"><span class="mm">${t.m}월</span><span class="net ${nn>0?'pos':nn<0?'neg':'zero'}">${nnTxt}</span></div>
      <div class="mc-body">
        <div class="mi"><span class="l">신규</span><span class="v ${t.ins?'in':'mut'}">${t.ins?'+'+t.ins:'·'}</span></div>
        <div class="mi"><span class="l">퇴원</span><span class="v ${t.outs?'out':'mut'}">${t.outs?'-'+t.outs:'·'}</span></div>
      </div></div>`; });
  h+='</div>';
  c.innerHTML=h;
}

/* 비고 칸 '외 N명' 말풍선 — 표가 스크롤 영역 안에 있어서 칸 안에 띄우면 잘린다. body 에 붙이고 화면 좌표로 놓는다.
   말풍선 위로 마우스를 옮겨도 닫히지 않게 짧게 기다렸다 닫는다(스크롤해서 끝까지 볼 수 있어야 한다). */
const NOTE_SHOW=3; let _notePops=[], _notePopT=null;
function notePopEl(){ let e=document.getElementById('notePop');
  if(!e){ e=document.createElement('div'); e.id='notePop';
    e.addEventListener('mouseenter',()=>clearTimeout(_notePopT)); e.addEventListener('mouseleave',notePopHide);
    document.body.appendChild(e); }
  return e; }
function notePopShow(el){
  clearTimeout(_notePopT);
  const html=_notePops[+el.getAttribute('data-i')]; if(!html) return;
  const e=notePopEl(); e.innerHTML=html; e.classList.add('on'); e.scrollTop=0;
  const r=el.getBoundingClientRect(), pw=e.offsetWidth, ph=e.offsetHeight;
  e.style.left=Math.max(12, Math.min(r.left+r.width/2-pw/2, innerWidth-pw-12))+'px';
  const below=r.bottom+6; e.style.top=(below+ph>innerHeight-12 ? Math.max(12, r.top-ph-6) : below)+'px';
}
function notePopHide(){ clearTimeout(_notePopT); _notePopT=setTimeout(()=>{ const e=document.getElementById('notePop'); if(e) e.classList.remove('on'); },180); }
/* ---------- 대시보드: 레벨테스트 퍼널 (예약→참석→등록, 분원별·월별) ---------- */
/* 오늘 날짜(YYYY-MM-DD, 컴퓨터 시계 기준) — '아직 시험 날이 안 된 예약'을 가를 때 쓴다 */
function ltTodayStr(){ const d=new Date(); const z=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
function ltMetrics(recs){
  let booked=recs.filter(r=>r.status!=='canceled' && r.status!=='noshow').length, attended=0, enrolled=0, notEnr=0, failed=0, waitNext=0, noshow=0, canceled=0, parentOnly=0, upcoming=0;
  const today=ltTodayStr();
  recs.forEach(r=>{
    const en=r.enrolled, st=r.status;
    /* 예약만 해 두고 시험 날짜가 아직 안 온 학생(결과도 없음) — 등록할 수가 없는데 등록률 분모에 들어가서 등록률이 낮게 나왔다(공팀장님 지적).
       날짜가 지났는데 결과를 안 넣은 학생은 일부러 여기 안 센다 — 분원이 입력을 빼먹은 것까지 가려지면 안 되기 때문이다. */
    if(st!=='canceled' && st!=='noshow' && st!=='attended' && en!=='enrolled' && en!=='not_enrolled' && en!=='failed' && en!=='waiting_next' && String(r.reserved_date||'').slice(0,10)>today) upcoming++;
    if(st==='canceled') canceled++;
    else if(st==='noshow') noshow++;
    else if(st==='parent_only') parentOnly++;   // 학부모만 참석 — 시험 안 봤으니 응시/합격 아님
    /* 취소·노쇼인데 등록 칸이 '미등록'으로 남은 예약이 있다(2026-12 기준 14건, 장안 우하은 등). 예전엔 취소로도 세고
       응시·미등록으로도 세서 조회의 '미등록·미통과'에 취소 학생이 끼었다. 시험을 안 봤으니 취소·노쇼에서만 센다(isAttended 와 같은 기준). */
    if(st==='canceled' || st==='noshow') return;
    // 시험을 본 상태(참석): 학부모만참석은 제외. attended 또는 등록/미등록/미통과/다음학기대기 판정이 있으면 참석
    if(st!=='parent_only' && (st==='attended' || en==='enrolled' || en==='not_enrolled' || en==='failed' || en==='waiting_next')) attended++;
    if(en==='enrolled' && st!=='parent_only') enrolled++;
    if(en==='not_enrolled' && st!=='parent_only') notEnr++;
    if(en==='failed' && st!=='parent_only') failed++;   // 미통과: 성적 미달로 등록 불가
    if(en==='waiting_next' && st!=='parent_only') waitNext++;  // 다음학기 대기
  });
  return {booked,attended,enrolled,notEnr,failed,waitNext,noshow,canceled,parentOnly,upcoming};
}
/* 미통과는 "우리가 등록시킬 수 없는" 인원이라 등록률·전환율 분모에서 제외.
   대신 미통과율은 별도 지표로 표시. */
function ltRates(m){
  const convBase = Math.max(0, m.attended - m.failed);   // 전환 모수 = 참석 − 미통과 (시험 통과자)
  const bookBase = Math.max(0, m.booked   - m.failed - (m.upcoming||0));   // 예약 기준에서도 미통과 제외 + 아직 시험 날이 안 된 예약 제외
  return {
    att:  m.booked   ? m.attended/m.booked*100   : 0,    // 참석률 (미통과도 시험은 봤으니 포함)
    conv: convBase   ? m.enrolled/convBase*100   : 0,    // 전환율 (참석 기준, 미통과 제외)
    enr:  bookBase   ? m.enrolled/bookBase*100   : 0,    // 등록률 (예약 기준, 미통과·시험 예정 제외)
    fail: m.attended ? m.failed/m.attended*100   : 0,    // 미통과율 (참석 기준)
    convBase, bookBase
  };
}
function goodRate(r){ return r>=60?'lo':r>=40?'mid':'hi'; }
function enrRateCls(r){ return r>=50?'lo':r>=30?'mid':'hi'; }

/* ============================================================================
   원무 모듈 — 레벨테스트 예약 (Supabase: level_test_reservations)
   ============================================================================ */
let reservations=[];
let bookState={ y:null, m:null, sel:null, branchId:null, loaded:false, adding:false, editId:null };
let wonmuState={ view:'hub', ltPeriod:-1, ltFilter:'all', ltListBranch:'all', ltPage:1, delLogOpen:false, ltSearch:'', ltGrade:'all', ltTab:'status', anBranch:'all', anType:'all', anPeriod:-1, anGrade:'all', anExamPage:0, anLevelPage:0, anListPage:0, inSort:'active', inOpenBr:null };
function anPager(page,total,per,fn){ const pages=Math.ceil(total/per); if(pages<=1) return ''; let pg=Math.min(Math.max(0,page),pages-1);
  return `<div class="an-pager"><button onclick="${fn}(-1)" ${pg<=0?'disabled':''}>‹</button><span>${pg+1} / ${pages}</span><button onclick="${fn}(1)" ${pg>=pages-1?'disabled':''}>›</button></div>`; }
function gradeSort(a,b){ const o=['초등1','초등2','초등3','초등4','초등5','초등6','중등1','중등2','중등3','고등1','고등2','고등3']; const ia=o.indexOf(a),ib=o.indexOf(b); return (ia<0?99:ia)-(ib<0?99:ib)||String(a).localeCompare(String(b)); }
const _pad=n=>String(n).padStart(2,'0');
const IC_CAL='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/></svg>';
const IC_ROSTER='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/></svg>';
const IC_PEOPLE='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c2.8.2 4.5 2 4.5 5"/></svg>';
const IC_TROPHY='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H4v2a3 3 0 0 0 4 2.8M16 6h4v2a3 3 0 0 1-4 2.8M12 13v4M8 20h8M10 17h4"/></svg>';
const IC_BOOK='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13M9 7h6"/></svg>';
const IC_SYL='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="17" x="3" y="4" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8.5 14.5l2.2 2.2 4.3-4.4"/></svg>';
const IC_CAP='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6"/></svg>';

function renderWonmu(c){ c.innerHTML='<div class="wscope" id="wonmuBody"></div>'; renderWonmuBody(); }
function wonmuGo(v){ if(WONMU_GROUP_OF[v]) wonmuState.group=WONMU_GROUP_OF[v]; wonmuState.view=v; buildSidebar(); renderWonmuBody(); window.scrollTo(0,0); }
function renderWonmuBody(){
  const body=$('wonmuBody'); if(!body) return;
  const v=wonmuState.view, cr=$('crumbs');
  const contentEl=$('content'); if(contentEl) contentEl.classList.toggle('wide', v==='ace5'||v==='syllabus');
  const home='<span class="cl" onclick="wonmuGo(\'hub\')">'+gInfo().name+'</span>';
  if(v==='leveltest'){ if(cr) cr.innerHTML=`${home} › <b>레벨테스트</b>`; renderLtDetail(body); }
  else if(v==='inwon'){ if(cr) cr.innerHTML=`${home} › <b>인원현황</b>`; renderInwon(body); }
  else if(v==='award'){ if(cr) cr.innerHTML=`${home} › <b>시상관리</b>`; renderAward(body); }
  else if(v==='textbook'){ if(cr) cr.innerHTML=`${home} › <b>교재리스트</b>`; renderTextbookHub(body); }
  else if(v==='syllabus'){ if(cr) cr.innerHTML=`${home} › <b>실라버스</b>`; renderSyllabusHub(body); }
  else if(v==='ace5'){ if(cr) cr.innerHTML=`${home} › <b>초등5 ACE 진급시험</b>`; renderAceE5(body); }
  else if(v==='booking'){ if(cr) cr.innerHTML=`${home} › <span class="cl" onclick="wonmuGo('leveltest')">레벨테스트</span> › <b>예약 입력</b>`; body.innerHTML='<div class="lt-back" onclick="wonmuGo(\'leveltest\')">‹ 레벨테스트로</div><div id="bkInner"></div>'; renderBooking($('bkInner')); }
  else if(v==='exam'){ if(cr) cr.innerHTML='<b>'+gInfo().name+'</b>'; wonmuState.view='hub'; renderWonmuHub(body); openExam(); }
  else { if(cr) cr.innerHTML='<b>'+gInfo().name+'</b>'; renderWonmuHub(body); }
}

/* ---------- 초등5 ACE 진급시험 — 사이드바를 그대로 두고 wonmuBody 안에 iframe만 넣는다.
   레벨테스트처럼 사이드바가 안 가려졌으면 좋겠다는 요청이라, 인원현황·시상관리·시험채점이
   쓰는 전체화면 오버레이(.iw-fs/.lt-overlay, position:fixed로 사이드바까지 덮음)는 안 쓴다.
   ace-e5-grading.html은 완전히 독립된 파일이라 네이티브로 새로 만들진 않고, wonmuBody
   영역 안에만 들어가는 보통 iframe으로 띄운다. */
function aceE5Src(){
  const p=new URLSearchParams();
  if(state.semId) p.set('sem', state.semId);
  p.set('role', session.role||'admin');
  if(session.branchId) p.set('branch', session.branchId);
  if(session.role==='teacher' && session.teacherName) p.set('teacher', session.teacherName);
  /* ace-e5-grading.html은 app.js(index.html에서 ?v=타임스탬프로 캐시 무효화)와 달리
     이 iframe 주소엔 그런 장치가 없어서, 고쳐 배포해도 브라우저가 전에 열어본 옛 버전을
     그대로 쓰는 일이 있었다(성적표 시험지명 바꿨는데 화면엔 계속 옛 글자가 뜨던 것).
     타임스탬프를 붙여 매번 새 주소로 보이게 해서 캐시를 못 타게 한다. */
  p.set('v', Date.now());
  return 'ace-e5-grading.html?'+p.toString();
}
function renderAceE5(b){
  const src=aceE5Src();
  b.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <div class="lt-back" style="margin-bottom:0" onclick="wonmuGo('hub')">‹ 시험으로</div>
      <span style="display:flex;gap:14px;align-items:center"><a href="javascript:void(0)" onclick="var f=this.closest('#wonmuBody,body').querySelector('iframe');if(f&&confirm('이 창을 새로고침할까요?')){try{f.contentWindow.location.reload()}catch(e){f.src=f.src}}" style="font-size:12.5px;font-weight:700;color:var(--wink2);text-decoration:none">\u21BB 새로고침</a>
      <a href="${src}" target="_blank" rel="noopener" style="font-size:12.5px;font-weight:700;color:var(--wink2);text-decoration:none">새 탭으로 열기 ↗</a></span>
    </div>
    <iframe src="${src}" title="초등5 ACE 진급시험" allow="clipboard-write"
      style="width:100%;height:calc(100vh - 190px);min-height:600px;border:none;background:transparent"></iframe>`;
}

/* ---------- 신입생 안내 전체 화면 오버레이 (시험채점과 같은 형태) ---------- */
function guideSrc(){
  if(session.role==='branch') return {url:'guide-app/index.html?embed=1', open:'guide-app/index.html?branch='+encodeURIComponent(session.branchId)};
  const b=wonmuState.guideBranch || ((branchList()[0])||{}).id || '';
  return {url:'guide.html?branch='+encodeURIComponent(b), open:'guide.html?branch='+encodeURIComponent(b)};
}
function openGuide(){
  if(session.role==='branch'){ try{ sessionStorage.setItem('jls_branch', session.branchId); }catch(e){} }
  let ov=document.getElementById('guideOverlay');
  if(!ov){ ov=document.createElement('div'); ov.id='guideOverlay'; document.body.appendChild(ov); }
  ov.className='lt-overlay';
  const brs=session.role==='admin' ? branchList() : [];
  const cur=wonmuState.guideBranch || ((brs[0])||{}).id || '';
  wonmuState.guideBranch=cur;
  const picker=brs.length ? '<select onchange="guideSetBranch(this.value)" style="margin-left:8px;padding:4px 8px;border-radius:8px;border:1px solid #D6DEF2;font-size:13px">'+brs.map(x=>'<option value="'+x.id+'"'+(x.id===cur?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>' : '';
  const s=guideSrc();
  ov.innerHTML='<div class="lt-ov-bar"><button class="lt-ov-close" onclick="guideBack()">‹ 신규 홈</button><span class="lt-ov-title">신입생 안내</span>'+picker
    +'<a class="lt-ov-open" href="'+s.open+'" target="_blank" rel="noopener" style="margin-left:auto;font-size:12px;font-weight:700;color:#8b6ee8;text-decoration:none">새 탭으로 열기 ↗</a></div>'
    +'<iframe id="guideFrame" class="lt-ov-frame" src="'+s.url+'" title="신입생 안내"></iframe>';
  document.body.style.overflow='hidden';
}
function guideSetBranch(id){
  wonmuState.guideBranch=id;
  const f=document.getElementById('guideFrame'); const s=guideSrc();
  if(f) f.src=s.url;
  const a=document.querySelector('#guideOverlay .lt-ov-open'); if(a) a.href=s.open;
}
/* ---------- 진급 OT 안내 오버레이 (신입생 안내와 같은 형태) ---------- */
function openOt(cls){
  /* cls: 허브 미리보기에서 반(b·hb·pa1…)을 골라 바로 열 때만 넘어온다 */
  const _q='embed=1'+(cls?'&cls='+encodeURIComponent(cls):'');
  let ov=document.getElementById('otOverlay');
  if(!ov){ ov=document.createElement('div'); ov.id='otOverlay'; document.body.appendChild(ov); }
  ov.className='lt-overlay';
  ov.innerHTML='<div class="lt-ov-bar"><button class="lt-ov-close" onclick="otBack()">‹ 학사관리 홈</button><span class="lt-ov-title">진급 OT 안내</span>'
    +'</div>'
    +'<iframe id="otFrame" class="lt-ov-frame" src="ot-app/index.html?'+_q+'" title="진급 OT 안내"></iframe>';
  document.body.style.overflow='hidden';
}
function otBack(){
  const ov=document.getElementById('otOverlay'); if(ov) ov.remove(); document.body.style.overflow='';
  state.view='wonmu'; wonmuState.group='hak'; wonmuState.view='hub';
  if(typeof buildSidebar==='function') buildSidebar();
  render(); window.scrollTo(0,0);
}
function closeGuide(){ const ov=document.getElementById('guideOverlay'); if(ov) ov.remove(); document.body.style.overflow=''; }
function guideBack(){
  closeGuide();
  state.view='wonmu'; wonmuState.group='wonmu'; wonmuState.view='hub';
  if(typeof buildSidebar==='function') buildSidebar();
  render(); window.scrollTo(0,0);
}

/* ---------- 원무 홈(허브): 레벨테스트 / 인원현황 두 카드 ---------- */
function branchHeadcount(bid){
  const recs=recordsOf(bid,state.semId);
  return {
    active: recs.filter(r=>r.status==='active').length,
    nw: recs.filter(r=>enrollMonth(r)!=null && !r.transferIn).length,
    wd: recs.filter(r=>withdrawMonth(r)!=null && !r.transfer).length,
    tr: recs.filter(r=>withdrawMonth(r)!=null && r.transfer).length,   // 전출 — 분모에 들어간다
  };
}
function ltBarRow(name, m, maxBooked){
  const w=(n)=> maxBooked>0 ? Math.max(n>0?4:0, n/maxBooked*100) : 0;
  const R=ltRates(m);
  return `<div class="frow"><div class="fr-nm">${esc(name)}</div>
    <div class="track">
      <div class="seg s0" style="width:${w(m.booked)}%">${m.booked?`<span class="cnt">${m.booked}</span>`:''}</div>
      <div class="seg s1" style="width:${w(m.attended)}%">${m.attended?`<span class="cnt">${m.attended}</span>`:''}</div>
      <div class="seg s2" style="width:${w(m.enrolled)}%">${m.enrolled?`<span class="cnt">${m.enrolled}</span>`:''}</div>
    </div>
    <div class="fr-pct"><div class="p1">참석률 ${m.booked?R.att.toFixed(0):0}%</div><div class="p2">등록률 ${m.booked?R.enr.toFixed(0):0}%</div></div></div>`;
}
/* 다음학기 대기 알림 배너 — 현재 학기가 대기 대상 학기와 같아지면 연락 대상으로 표시 */
const IC_BELL='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
let waitOpen=false;
function toggleWait(){ waitOpen=!waitOpen; renderWonmuBody(); }
/* 다음학기 대기명단 — 분원 계정 전용(본사관리자·직원 미표시). 접이식(제목만 → 펼치기). 등록/미등록 버튼. */
function waitAlertBanner(){
  if(session.role!=='branch') return '';   // 어드민(본사관리자)·직원 등은 안 보임
  // 이 분원의 '다음학기 대기' 학생 전부 표시. wait_semester 비어있어도 포함(→ 다음 학기 기본).
  /* 이미 그 학기 신규생으로 명단에 올라온 학생은 대기명단에서 뺀다. 자동 등록완료 반영이 못 붙인(이름 불일치·동명이인 등) 예약이
     '다음학기 대기'로 남아 이미 등록한 학생이 계속 떴다(운정2 2명). 예약 상태는 건드리지 않는다 — 전형현황은 명단을 우선으로 본다. */
  const due=reservations.filter(r=> r.enrolled==='waiting_next' && r.branch_id===session.branchId
    && !jhRecOf({code:r.student_code||'',name:r.student_name||'',branchId:r.branch_id,school:r.school||'',grade:r.grade||'',phone:r.parent_phone||''}, r.wait_semester||resNextSemId(r)));
  if(!due.length) return '';
  const head=`<div class="wa-head" style="cursor:pointer" onclick="toggleWait()">
    <span class="wa-ic">${IC_BELL}</span>
    <span class="wa-t">다음학기 대기명단 <b>${due.length}명</b></span>
    <span class="wa-hint">‘다음학기 대기’로 잡아둔 학생들이에요 · 펼쳐서 등록/미등록 처리</span>
    <span style="margin-left:auto;font-weight:800;color:#1f8a95">${waitOpen?'접기 ▲':'펼치기 ▼'}</span>
  </div>`;
  if(!waitOpen) return `<div class="wait-alert">${head}</div>`;
  const rows=due.sort((a,b)=>String(a.student_name||'').localeCompare(String(b.student_name||''))).map(r=>{
    const wsem=r.wait_semester||resNextSemId(r);
    const meta=[r.school, gradeTxt(r.grade)].filter(Boolean).join(' · ');
    /* 학기를 여기서 바로 고칠 수 있게 드롭다운으로 둔다 — 잘못 잡힌 걸 발견하는 자리가 여기다 */
    const semSel=`<select class="wa-sem" onchange="setWaitSemester('${r.id}',this.value)" title="대기 학기">`
      + waitSemListFor(r).map(x=>`<option value="${x.id}" ${x.id===wsem?'selected':''}>${esc(waitSemOptLabel(x))}</option>`).join('')
      + `</select>`;
    return `<div class="wa-item" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <span class="wa-nm">${esc(r.student_name||'')}</span>
      ${semSel}
      <span class="wa-meta">${esc(meta)}</span>
      ${r.parent_phone?`<span class="wa-ph">${esc(r.parent_phone)}</span>`:''}
      <span style="flex:1"></span>
      <button class="btn-sm" style="border:1px solid #1f8a95;color:#fff;background:#1f8a95;border-radius:8px;padding:5px 12px;font-weight:700;cursor:pointer" onclick="waitRegisterOpen('${r.id}')">${esc(seasonWord(wsem))} 등록</button>
      <button class="btn-sm" style="border:1px solid #d99;color:#c0504d;background:#fff;border-radius:8px;padding:5px 12px;font-weight:700;cursor:pointer" onclick="waitNotEnrolledOpen('${r.id}')">미등록</button>
    </div>`;
  }).join('');
  return `<div class="wait-alert">${head}<div class="wa-list">${rows}${waitDoneListHTML()}</div></div>`;
}
/* 이번에 '대기→등록'한 학생 목록 (취소 가능) */
/* 이 목록은 '수업 듣기 전에 등록을 취소'하려고 만든 것이다.
   예전엔 기간 제한이 없어서 지난 학기(가을)에 대기→등록한 학생이 겨울학기가 와도 계속 떠 있어 헷갈렸다.
   그 학기가 시작한 지 1주일이 지나면 목록에서 뺀다. (학기 시작일 = 그 학기 첫 달 1일) */
function semStartDateOf(semId){
  const m=String(semId).match(/sem_(\d+)_(\w+)/); if(!m) return null;
  const season=SEASONS.find(s=>s.key===m[2]); if(!season) return null;
  /* 겨울학기는 12월에 시작한다(달 목록이 [12,1,2]라 최솟값을 쓰면 1월이 되어 틀린다) */
  const startMonth = season.key==='winter' ? 12 : Math.min.apply(null,season.months);
  return new Date(+m[1], startMonth-1, 1);
}
function waitCancelStillOpen(semId){
  const st=semStartDateOf(semId); if(!st) return false;
  const limit=new Date(st.getTime()+7*24*3600*1000);
  return new Date() < limit;
}
function waitDoneListHTML(){
  const done=(db.studentMovements||[]).filter(m=> m.memo==='레벨테스트 대기→등록' && m.branchId===session.branchId && waitCancelStillOpen(m.semesterId));
  if(!done.length) return '';
  const items=done.map(m=>{
    const s=(db.students||[]).find(x=>x.id===m.studentId)||{};
    return `<div class="wa-item" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <span class="wa-nm">${esc(s.name||'?')}</span>
      <span class="wa-meta">${esc(semNameFromId(m.semesterId))} · 대기→등록됨</span>
      <span style="flex:1"></span>
      <button class="btn-sm" style="border:1px solid #c99;color:#a55;background:#fff;border-radius:8px;padding:5px 12px;font-weight:700;cursor:pointer" onclick="waitCancelOpen('${m.studentId}')">등록 취소</button>
    </div>`;
  }).join('');
  return `<div style="margin-top:12px;border-top:1px dashed #cfd3e0;padding-top:10px">
    <div style="font-size:12px;font-weight:800;color:#778;margin-bottom:6px">이번에 대기→등록한 학생 (취소 가능)</div>${items}</div>`;
}
function waitCancelOpen(studentId){
  const s=(db.students||[]).find(x=>x.id===studentId)||{};
  waitModalOpen(`
    <div style="font-weight:800;font-size:16px;margin-bottom:6px">등록 취소</div>
    <div style="font-size:13px;color:#667;line-height:1.6;margin-bottom:16px"><b>${esc(s.name||'')}</b> 학생의 이번 등록을 취소합니다.<br>등록한 반(미배정 등)에서 빠지고, 레벨테스트에서 <b>다시 ‘다음학기 대기’</b>로 돌아갑니다.</div>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn-sm" style="border:1px solid #dcdce6;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer" onclick="waitModalClose()">닫기</button>
      <button class="btn-sm" style="border:1px solid #a55;background:#a55;color:#fff;border-radius:9px;padding:8px 14px;font-weight:700;cursor:pointer" onclick="waitCancelConfirm('${studentId}')">등록 취소</button>
    </div>`);
}
async function waitCancelConfirm(studentId){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const brId=session.branchId;
  const mv=(db.studentMovements||[]).find(m=> m.studentId===studentId && m.branchId===brId && m.memo==='레벨테스트 대기→등록');
  const semId=mv?mv.semesterId:null;
  const stu=(db.students||[]).find(s=>s.id===studentId)||{};
  try{
    const rec=(db.semesterRecords||[]).find(r=> r.studentId===studentId && r.branchId===brId && (!semId||r.semesterId===semId) && (r.kind||'regular')!=='exam');
    if(rec){ const { error }=await sb.from('semester_records').delete().eq('id',rec.id); if(error) throw error; db.semesterRecords=db.semesterRecords.filter(x=>x.id!==rec.id); }
    if(mv){ const { error:e2 }=await sb.from('student_movements').delete().eq('id',mv.id); if(e2) throw e2; db.studentMovements=db.studentMovements.filter(x=>x.id!==mv.id); }
    const res=reservations.find(r=> r.branch_id===brId && ((stu.code && r.student_code===stu.code) || r.student_name===stu.name));
    if(res){ await updateReservation(res.id, {enrolled:'waiting_next', wait_semester: semId||resNextSemId(res), not_enrolled_reason:null}); }
    waitModalClose();
    toast(`${stu.name||''} 등록 취소 — 대기명단으로 복귀 ✓`);
    renderWonmuBody();
  }catch(e){ console.error('등록 취소 실패', e); toast('취소 실패: '+(e.message||e),'err'); }
}
/* 학기 id → '가을' 같은 계절 단어 */
function seasonWord(semId){
  const m=String(semId||'').match(/sem_\d+_(\w+)/); const k=m?m[1]:'';
  return ({spring:'봄',summer:'여름',fall:'가을',winter:'겨울'})[k]||'해당 학기';
}
/* 가벼운 팝업(루트 앱엔 모달이 없어 동적 생성) */
function waitModalOpen(inner){
  waitModalClose();
  const ov=document.createElement('div'); ov.id='waitModal';
  ov.style.cssText='position:fixed;inset:0;background:rgba(20,20,30,.42);display:flex;align-items:center;justify-content:center;z-index:99999';
  ov.innerHTML=`<div style="background:#fff;border-radius:16px;max-width:420px;width:92%;padding:22px;box-shadow:0 16px 50px rgba(0,0,0,.25)">${inner}</div>`;
  ov.addEventListener('click',e=>{ if(e.target===ov) waitModalClose(); });
  document.body.appendChild(ov);
}
function waitModalClose(){ const m=$('waitModal'); if(m) m.remove(); }
/* 전형 학생을 '그 학기 신규생'으로 실제 등록시킨다.
   예약에 등록완료 도장만 찍으면 semester_records가 없어서 인원 현황·반배정표·
   교재관리 어디에도 학생이 안 나온다. 등록은 반드시 이 함수를 거친다. */
function jhFirstDay(semId){
  const p=(semesterYM(semId)||[])[0];
  return p ? p.ym+'-01' : new Date().toISOString().slice(0,10);
}
/* 회원코드가 아직 없는 학생용 임시 코드. 전체명단이 올라오면 진짜 코드로 교체된다. */
function tempStudentCode(){
  for(let i=0;i<50;i++){
    const c='임시-'+Math.random().toString(36).slice(2,8).toUpperCase();
    if(!(db.students||[]).some(x=>x.code===c)) return c;
  }
  return '임시-'+Date.now().toString(36).toUpperCase();
}
async function enrollNewFromRes(r, semId, enrollDate, pickCls, codeIn){
  /* 회원코드는 등록 팝업에서 직접 넣을 수 있다(codeIn). 안 넣으면(빈칸) 예약에 있던 코드, 그것도 없으면 아래에서 '임시-…' 를 발급한다.
     예전엔 팝업에 칸이 없어서 IMS 회원코드를 알고 있어도 항상 임시코드로 들어갔고, 나중에 전체명단을 올려야 바뀌었다. */
  const brId=r.branch_id||session.branchId, code=(codeIn!=null?String(codeIn):(r.student_code||'')).trim();
  let className='미배정', classLabelV='미배정', teacherV='미배정';
  if(pickCls && pickCls!=='미배정'){
    const ref=(db.semesterRecords||[]).find(x=>x.branchId===brId && x.semesterId===semId && x.className===pickCls);
    className=pickCls; classLabelV=(ref&&ref.classLabel)||pickCls; teacherV=(ref&&ref.teacher)||'미배정';
  }
  // 학기가 아직 없으면 만든다 (레코드만 붕 뜨는 것 방지)
  if(!(db.semesters||[]).some(x=>x.id===semId)){
    const semNm=semNameFromId(semId);
    const { error:eSem }=await sb.from('semesters').insert({id:semId, name:semNm});
    if(eSem) throw eSem;
    db.semesters.push({id:semId, name:semNm});
  }
  // 학생 찾기 — 회원코드 우선, 없으면 동명이인이 없을 때만 이름으로
  let stu = code ? (db.students||[]).find(x=>codeKey(x.code)===codeKey(code)) : null;
  /* 안전장치 — 이 컴퓨터가 불러온 목록에는 없는데 DB에는 같은 회원코드의 학생이 이미 있는 경우(다른 컴퓨터가 방금 만들었을 때).
     그대로 새로 만들면 같은 코드의 학생이 둘이 된다. DB를 한 번 더 물어보고 있으면 그 학생을 쓴다. */
  if(!stu && code && !/^임시-/.test(code)){
    try{
      const { data:ex } = await sb.from('students').select('*').ilike('code', code.replace(/[%_\\]/g,'\\$&')).limit(1);
      if(ex && ex[0]){ const t=TABLES.find(x=>x.key==='students'); stu=t.fromRow(ex[0]); db.students.push(stu); }
    }catch(e){ console.warn('회원코드 중복 확인 건너뜀', e); }
  }
  if(!stu && !code){
    let cand=(db.students||[]).filter(x=>x.name===(r.student_name||'').trim());
    /* 같은 이름이 둘 이상이면 학부모 연락처가 같은 학생으로 좁힌다 */
    const pk=phoneKeys(r.parent_phone);
    if(cand.length>1 && pk.length){
      const byP=cand.filter(x=>phoneKeys(x.parentPhone).some(k=>pk.indexOf(k)>=0));
      if(byP.length) cand=byP;
    }
    if(cand.length===1) stu=cand[0];
  }
  if(!stu){
    /* 레벨테스트 예약에는 회원코드가 없다(iMS 임시등록 중단). 그런데 students.code 는 필수라
       비워두면 저장이 통째로 실패한다 → '임시-…' 코드를 발급해 둔다.
       나중에 전체명단에 진짜 회원코드가 올라오면 학사관리 업로드가 같은 학생으로 붙이고
       임시코드를 진짜 회원코드로 바꿔준다 (importRoster). */
    stu={ id:uid('st'), code:code||tempStudentCode(), name:r.student_name||'', school:r.school||'', grade:r.grade||'', parentPhone:r.parent_phone||'' };
    /* 학부모 연락처는 예약에 이미 있다 — 학생 표에 칸이 있으면(sql/student_parent_phone.sql) 같이 넣어, 나중에 전체명단과 번호로 짝지을 수 있게 한다 */
    const insRow={id:stu.id,code:stu.code,name:stu.name,school:stu.school,grade:stu.grade};
    if(STUDENT_PHONE_COL && stu.parentPhone) insRow.parent_phone=stu.parentPhone;
    const { error }=await sb.from('students').insert(insRow);
    if(error) throw error;
    db.students.push(stu);
  }
  const dup=(db.semesterRecords||[]).some(x=>x.studentId===stu.id && x.branchId===brId
    && x.semesterId===semId && (x.kind||'regular')!=='exam' && x.status==='active');
  if(!dup){
    const recId=uid('rec');
    const { error:e2 }=await sb.from('semester_records').insert({
      id:recId, student_id:stu.id, branch_id:brId, semester_id:semId,
      class_name:className, class_label:classLabelV, teacher:teacherV, note:'신규생',
      target_type:'HCMC', status:'active', origin:'new', enroll_date:enrollDate,
      withdraw_date:'', transfer:false, transfer_in:false, transfer_to:null, kind:'regular'
    });
    if(e2) throw e2;
    db.semesterRecords.push({ id:recId, studentId:stu.id, branchId:brId, semesterId:semId,
      className, classLabel:classLabelV, teacher:teacherV, targetType:'HCMC',
      status:'active', origin:'new', enrollDate, withdrawDate:'', transfer:false, transferIn:false, transferTo:null, kind:'regular' });
    const mvId=uid('mv');
    await sb.from('student_movements').insert({ id:mvId, student_id:stu.id, branch_id:brId, semester_id:semId, type:'new', date:enrollDate, memo:'레벨테스트 대기→등록' });
    db.studentMovements&&db.studentMovements.push({ id:mvId, studentId:stu.id, branchId:brId, semesterId:semId, type:'new', date:enrollDate, memo:'레벨테스트 대기→등록' });
  }
  // 대기 학기를 지우지 않고 '실제로 등록한 학기'로 확정 → 전형 현황에서 등록으로 잡힌다
  /* 방금 정한 회원코드를 예약에도 남긴다 — 그래야 이후 전형 현황·등록 취소가 같은 학생을 코드로 찾는다 */
  const patch={ enrolled:'enrolled', not_enrolled_reason:null, wait_semester:semId };
  if(code && code!==(r.student_code||'').trim()) patch.student_code=code;
  await updateReservation(r.id, patch);
  return { name:r.student_name||'', className, classLabelV, dup };
}
/* [등록] 캘린더 팝업 → 신규생(미배정) 자동 등록 */
function waitRegisterOpen(resId){
  const r=reservations.find(x=>x.id===resId); if(!r) return;
  const semId=r.wait_semester||resNextSemId(r);
  const defDate=waitRegDefaultDate(r, semId);
  // 이 학기(가을)에 이미 만들어진 반 목록 (전체명단 업로드됐으면 채워짐)
  const cls=[...new Map((db.semesterRecords||[])
    .filter(x=>x.branchId===session.branchId && x.semesterId===semId && x.status==='active' && (x.kind||'regular')!=='exam' && x.className && x.className!=='미배정')
    .map(x=>[x.className,x])).values()]
    .sort((a,b)=>String(a.classLabel||a.className).localeCompare(String(b.classLabel||b.className),'ko'));
  const hasCls=cls.length>0;
  const clsOpts=`<option value="미배정">미배정 (반은 나중에)</option>`
    + cls.map(x=>`<option value="${esc(x.className)}">${esc(x.classLabel||x.className)}${x.teacher?' · '+esc(x.teacher):''}</option>`).join('');
  waitModalOpen(`
    <div style="font-weight:800;font-size:16px;margin-bottom:4px">${esc(semNameFromId(semId))} 신규생 등록</div>
    <div style="font-size:13px;color:#667;line-height:1.6;margin-bottom:14px">${esc(r.student_name||'')} · ${esc([r.school,gradeTxt(r.grade)].filter(Boolean).join(' · '))}</div>
    <label style="font-size:12.5px;font-weight:700;color:#556">입학일(등원일)</label>
    <input type="date" id="waitRegDate" value="${defDate}" style="width:100%;height:40px;padding:0 11px;margin:5px 0 12px;border:1px solid #dcdce6;border-radius:9px">
    <label style="font-size:12.5px;font-weight:700;color:#556">회원코드 <span style="font-weight:500;color:#8a8fa3">(IMS 회원코드 · 모르면 비워두세요)</span></label>
    <input type="text" id="waitRegCode" value="${esc(r.student_code||'')}" placeholder="비우면 임시코드가 자동으로 붙어요" autocomplete="off" style="width:100%;height:40px;padding:0 11px;margin:5px 0 12px;border:1px solid #dcdce6;border-radius:9px">
    <label style="font-size:12.5px;font-weight:700;color:#556">등록 반</label>
    <select id="waitRegClass" ${hasCls?'':'disabled'} style="width:100%;height:40px;padding:0 8px;margin-top:5px;border:1px solid #dcdce6;border-radius:9px;background:${hasCls?'#fff':'#f3f3f6'}">${clsOpts}</select>
    <div style="font-size:12px;color:#8a8fa3;margin-top:6px">${hasCls?'이미 올라온 가을 반 중에서 고르세요. (미정이면 미배정)':'전체명단 업로드 전이라 반 선택은 잠겨 있어요 → <b>미배정</b>으로 등록됩니다.'}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">
      <button class="btn-sm" style="border:1px solid #dcdce6;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer" onclick="waitModalClose()">취소</button>
      <button class="btn-sm" style="border:1px solid #1f8a95;background:#1f8a95;color:#fff;border-radius:9px;padding:8px 14px;font-weight:700;cursor:pointer" onclick="waitRegisterConfirm('${resId}')">등록</button>
    </div>`);
}
/* 대기→등록 팝업의 기본 입학일.
   같은 학기 안에서 기다린 학생(9월 시험 → 10월 입학)은 학기 첫날이 아니라
   '시험 본 달의 다음 달 1일'이 맞다. 학기 첫날로 박아두면 9월 신규로 잡혀
   인원마감표 월초·신규가 통째로 어긋난다. */
function waitRegDefaultDate(r, semId){
  const yms=(semesterYM(semId)||[]).map(p=>p.ym);
  if(!yms.length) return new Date().toISOString().slice(0,10);
  const ex=String((r&&r.reserved_date)||'').slice(0,7);
  const i=yms.indexOf(ex);
  if(i>=0) return (yms[i+1]||yms[i])+'-01';
  return yms[0]+'-01';
}
async function waitRegisterConfirm(resId){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const r=reservations.find(x=>x.id===resId); if(!r){ waitModalClose(); return; }
  const enrollDate=($('waitRegDate')&&$('waitRegDate').value)||'';
  if(!enrollDate){ toast('입학일을 선택하세요','err'); return; }
  const semId=r.wait_semester||resNextSemId(r);
  const pickCls=($('waitRegClass')&&$('waitRegClass').value)||'미배정';
  const codeIn=(($('waitRegCode')&&$('waitRegCode').value)||'').trim();
  if(/^임시-/.test(codeIn)){ toast('임시코드는 직접 넣지 않아도 자동으로 붙어요 — 칸을 비워 주세요','err'); return; }
  if(codeIn){
    /* 이미 그 코드를 쓰는 학생이 있으면 그 학생으로 등록된다 — 이름이 다르면 사람 잘못 붙이는 것이라 한 번 묻는다 */
    const ex=(db.students||[]).find(x=>x.code===codeIn);
    if(ex && String(ex.name||'').trim()!==String(r.student_name||'').trim()
       && !confirm(`회원코드 ${codeIn} 는 이미 '${ex.name}' 학생이 쓰고 있어요.\n'${r.student_name||''}' 학생을 그 학생으로 등록할까요?`)) return;
  }
  try{
    const out=await enrollNewFromRes(r, semId, enrollDate, pickCls, codeIn);
    waitModalClose();
    toast(out.dup ? `${out.name} 학생은 이미 ${semNameFromId(semId)} 명단에 있어요 — 예약만 등록완료로 ✓`
                  : `${out.name} 신규생 등록 완료 (${out.className==='미배정'?'미배정':out.classLabelV}) ✓`);
    renderWonmuBody();
  }catch(e){ console.error('대기→등록 실패', e); toast('등록 실패: '+(e.message||e),'err'); }
}
/* [미등록] 사유 팝업 → 레벨테스트 상태를 '미등록'으로 변경 + 사유 저장 */
function waitNotEnrolledOpen(resId){
  const r=reservations.find(x=>x.id===resId); if(!r) return;
  waitModalOpen(`
    <div style="font-weight:800;font-size:16px;margin-bottom:4px">미등록 처리</div>
    <div style="font-size:13px;color:#667;line-height:1.6;margin-bottom:14px">${esc(r.student_name||'')} 학생을 <b>미등록</b>으로 처리합니다. 레벨테스트 현황에서도 '다음학기 대기' → '미등록'으로 바뀝니다.</div>
    <label style="font-size:12.5px;font-weight:700;color:#556">미등록 사유</label>
    <div class="wait-reason" style="display:grid;gap:6px;margin-top:5px">${ltReasonPick('waitNoReason','')}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">
      <button class="btn-sm" style="border:1px solid #dcdce6;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer" onclick="waitModalClose()">취소</button>
      <button class="btn-sm" style="border:1px solid #c0504d;background:#c0504d;color:#fff;border-radius:9px;padding:8px 14px;font-weight:700;cursor:pointer" onclick="waitNotEnrolledConfirm('${resId}')">미등록 처리</button>
    </div>`);
}
async function waitNotEnrolledConfirm(resId){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const reason=ltReasonVal('waitNoReason');
  if(!reason){ toast('미등록 사유를 입력하세요','err'); return; }
  // 대기 학기 보존 — 어느 학기 대기였다가 안 왔는지가 전형 현황에 필요
  const r0=reservations.find(x=>x.id===resId);
  const keepSem=(r0&&r0.wait_semester)||resNextSemId(r0);
  const ok=await updateReservation(resId, { enrolled:'not_enrolled', not_enrolled_reason:reason, wait_semester:keepSem });
  if(ok){ waitModalClose(); toast('미등록 처리 완료 ✓'); renderWonmuBody(); }
}
function renderWonmuHub(b){
  const G=wGroup(), GI=gInfo();
  if(!bookState.loaded){ b.innerHTML='<div class="page-h"><div><h2><span class="h-ic">'+icon(GI.ic,24)+'</span><span class="em">'+GI.name+'</span></h2><p>불러오는 중…</p></div></div><div class="book-loading">현황 불러오는 중…</div>'; ensureReservations().then(()=>{ if(state.view==='wonmu') renderWonmuBody(); }); return; }
  const brs=branchList();
  const semYms=semesterYM(state.semId).map(p=>p.ym);   // 학기 전체 월들
  const inSem=r=>{ const ym=String(r.reserved_date||'').slice(0,7); return semYms.length?semYms.includes(ym):true; };
  const ltRows=brs.map(x=>({b:x, m:ltMetrics(reservations.filter(r=>r.branch_id===x.id && inSem(r)))}));
  const ltTot=ltMetrics(reservations.filter(r=> (session.role==='admin'||r.branch_id===session.branchId) && inSem(r)));
  const maxBooked=Math.max(1,...ltRows.map(r=>r.m.booked));
  const ltR=ltRates(ltTot);
  const hcRows=brs.map(x=>({b:x, ...branchHeadcount(x.id)}));
  const maxAct=Math.max(1,...hcRows.map(r=>r.active));
  const hcTot=hcRows.reduce((a,r)=>({active:a.active+r.active,nw:a.nw+r.nw,wd:a.wd+r.wd,tr:a.tr+(r.tr||0)}),{active:0,nw:0,wd:0,tr:0});
  const wdRate=wdRateSem(hcTot.active, hcTot.wd, hcTot.tr);

  let h=`<div class="page-h"><div><h2><span class="h-ic">${icon(GI.ic,24)}</span><span class="em">${GI.name}</span></h2><p>${GI.desc} — 보고 싶은 걸 골라 들어가세요</p></div></div>`;
  if(G==='wonmu') h+=waitAlertBanner();
  h+=`<div class="whub">`;

  // 레벨테스트 카드 (레벨테스트 메뉴 권한 있을 때만)
  if(G==='wonmu' && hasMenu('leveltest')){
  h+=`<div class="hub-card" onclick="wonmuGo('leveltest')">
    <div class="hc-head"><div class="hc-ic lt">${IC_CAL}</div><div class="hc-t"><h3>레벨테스트</h3><p>예약 · 참석 · 등록 현황 + 성적 · 코멘트</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="legend"><div class="ls"><div class="li"><span class="sw r0"></span>예약</div><div class="li"><span class="sw r1"></span>참석</div><div class="li"><span class="sw r2"></span>등록</div></div><span class="mo">${esc(semName(state.semId))} · 분원별</span></div>`;
  if(ltRows.length){ ltRows.forEach(r=>{ h+=ltBarRow(r.b.name, r.m, maxBooked); }); }
  else h+=`<div class="empty-msg">표시할 분원이 없어요.</div>`;
  h+=`<div class="hc-foot"><span class="l">전체 예약 ${ltTot.booked} · 참석 ${ltTot.attended} · 등록 ${ltTot.enrolled}${ltTot.failed?` · 미통과 ${ltTot.failed}`:''}${ltTot.upcoming?` · 시험 예정 ${ltTot.upcoming}(등록률 제외)`:''}</span><span class="r"><span class="b">참석률 ${ltR.att.toFixed(0)}%</span> · 등록률 ${ltR.enr.toFixed(0)}%</span></div></div>`;
  }

  // 인원현황 카드 (인원현황 메뉴 권한 있을 때만)
  if(G==='hak' && hasMenu('inwon')){
  h+=`<div class="hub-card" onclick="wonmuGo('inwon')">
    <div class="hc-head"><div class="hc-ic hd">${IC_PEOPLE}</div><div class="hc-t"><h3>인원현황</h3><p>재원 · 신규 · 퇴원 · 반별 · 담임별 · 상담</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="legend"><div class="ls"><div class="li"><span class="sw h1"></span>현재 재원</div></div><span class="mo h">${esc(semName(state.semId))} · 분원별</span></div>`;
  if(hcRows.length){ hcRows.forEach(r=>{ const w=Math.max(r.active>0?6:0, r.active/maxAct*100);
    h+=`<div class="frow"><div class="fr-nm">${esc(r.b.name)}</div>
      <div class="track"><div class="seg hbg" style="width:100%"></div><div class="seg h1seg" style="width:${w}%"></div><span class="n-in">${r.active}</span></div>
      <div class="fr-pct"><div class="h-in">신규 +${r.nw}</div><div class="h-out">${r.wd?('퇴원 -'+r.wd):'퇴원 0'}</div></div></div>`;
  }); } else h+=`<div class="empty-msg">표시할 분원이 없어요.</div>`;
  h+=`<div class="hc-foot"><span class="l">현재 재원 ${fmt(hcTot.active)}명</span><span class="r"><span class="g">신규 +${hcTot.nw}</span> · 퇴원율 ${wdRate.toFixed(1)}%</span></div></div>`;
  }

  // 시험채점 카드 (DT · AT · 내신모의고사) — 레벨테스트/인원현황과 독립
  if(G==='exam' && hasMenu('grading')){
  h+=`<div class="hub-card" onclick="openExam()">
    <div class="hc-head"><div class="hc-ic lt">${IC_CAL}</div><div class="hc-t"><h3>시험채점 <span style="font-size:12px;color:var(--wink3);font-weight:700">DT · AT · 내신모의고사</span></h3><p>정답키로 반별 즉시 채점 · 분원별 진행률 · 엑셀 다운(큐앱)</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="hc-foot"><span class="l">답안 입력하면 즉시 O/X·점수</span><span class="r"><span class="b">분원별 진행률</span></span></div></div>`;
  }

  // 초등5 ACE 진급시험 카드 — 체스반 재원생 중 초5만 뽑아 답안입력(ace-e5-grading.html).
  // 시험채점과 같은 권한 키(grading)를 쓴다 — 결국 같은 '시험 채점' 일이라 따로 권한을 안 늘렸다.
  if(G==='exam' && hasMenu('grading')){
  h+=`<div class="hub-card" onclick="wonmuGo('ace5')">
    <div class="hc-head"><div class="hc-ic lt">${IC_CAL}</div><div class="hc-t"><h3>초등5 ACE 진급시험</h3><p>체스반 재원생 중 초5만 가나다순으로 · 답안입력 · 자동채점 · 레벨배정</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="hc-foot"><span class="l">객관식·Voca·Translation 한 번에</span><span class="r"><span class="b">임시레벨 자동 계산</span></span></div></div>`;
  }

  // 신입생 안내 — 분원관리자는 자기 분원 편집, 본사관리자는 분원을 골라 학부모 화면 보기
  if(G==='wonmu' && (session.role==='branch' || session.role==='admin')){
    h+=`<div class="hub-card" onclick="openGuide()">
      <div class="hc-head"><div class="hc-ic hd">${IC_ROSTER}</div><div class="hc-t"><h3>신입생 안내</h3><p>${session.role==='branch'?'우리 분원 신입생 안내 페이지를 고쳐요':'분원을 골라 학부모님 화면으로 봐요'}</p></div><div class="hc-go">들어가기 ›</div></div></div>`;
  }

  // 시상관리 카드 — DT·AT 자동 1등 · MIP · 베스트북 · 베스트스피치. 담임은 이 카드를 안 보고
  // inwon-app 사이드바에서 바로 들어간다(로그인하면 원무 허브 자체를 안 거친다).
  if(G==='hak' && hasMenu('award')){
  h+=`<div class="hub-card" onclick="wonmuGo('award')">
    <div class="hc-head"><div class="hc-ic hg">${IC_TROPHY}</div><div class="hc-t"><h3>시상관리 <span style="font-size:12px;color:var(--wink3);font-weight:700">DT·AT·MIP·BEST BOOK·BEST SPEECH</span></h3><p>레벨별 DT·AT 자동 1등 · 담임이 반배정표에서 바로 후보 선택</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="hc-foot"><span class="l">담임이 반배정표에서 바로 선택</span><span class="r"><span class="b">분원 관리자가 확인</span></span></div></div>`;
  }

  // 교재리스트 카드 — 전체명단의 반 이름에서 선생님별 교재 목록을 자동으로 만든다. 분원 관리자·본사만(담임은 학사관리 사이드바 '내 교재').
  if(G==='hak' && hasMenu('inwon') && (session.role==='branch' || session.role==='admin')){
  h+=`<div class="hub-card" onclick="wonmuGo('textbook')">
    <div class="hc-head"><div class="hc-ic hy">${IC_BOOK}</div><div class="hc-t"><h3>교재리스트</h3><p>전체명단 반 이름으로 선생님별 교재 목록 자동 정리 · 배부 확인 · 엑셀</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="hc-foot"><span class="l">${esc(semName(state.semId))} 교사용 교재 배부</span><span class="r"><span class="b">엑셀로 내보내기</span></span></div></div>`;
  }

  // 실라버스 카드 — 교재 배부가 끝난 담임이 양식을 받아 채워 올리고, 관리자는 학사일정·배부 현황을 본다. 전 분원 관리자·본사에게 열려 있다(2026-12-04).
  if(G==='hak' && hasMenu('inwon') && (session.role==='branch' || session.role==='admin')){
  h+=`<div class="hub-card" onclick="wonmuGo('syllabus')">
    <div class="hc-head"><div class="hc-ic hp">${IC_SYL}</div><div class="hc-t"><h3>실라버스</h3><p>양식 엑셀을 다운받아 작성한 뒤 업로드 · 학사일정 · 담임별 캘린더</p></div><div class="hc-go">들어가기 ›</div></div>
    <div class="hc-foot"><span class="l">교재리스트에서 교재 배부를 먼저 끝내 주세요</span><span class="r"><span class="b">담임별 실라버스</span></span></div></div>`;
  }

  // 진급 OT 안내 — 체스→에이스 진급생 OT 자료. 엄윤경 계정 + 서수원분원 관리자만 쓴다(otVisible): 카드가 다른 계정에는 아예 안 보인다.
  if(G==='hak' && otVisible()){
    h+=`<div class="hub-card" onclick="openOt()">
      <div class="hc-head"><div class="hc-ic ho">${IC_CAP}</div><div class="hc-t"><h3>진급 OT 안내</h3><p>체스 → 에이스 진급생 OT 자료 · 반별로 보고 인쇄해요</p></div><div class="hc-go">열기 ›</div></div>
      <div class="hc-foot"><span class="l">B · HB · PA1 · PA2 · A1 · MA1</span><span class="r"><span class="b">슬라이드 · PDF 인쇄</span></span></div></div>`;
  }
  h+=`</div>`;
  b.innerHTML=h;
}

/* ---------- 레벨테스트 상세 (admin 뷰어) ---------- */
function statusBadge(r){
  const st=r.status||'booked';
  if(st==='noshow') return '<span class="st noshow">노쇼</span>';
  if(st==='canceled') return '<span class="st cancel">취소</span>';
  if(st==='parent_only') return '<span class="st parent">학부모만 참석</span>';
  if(st==='attended') return '<span class="st done">참석</span>';
  return '<span class="st booked">예약</span>';
}
function enrollBadge(r){
  if(r.status==='canceled'||r.status==='noshow'||r.status==='parent_only') return '<span class="mut">–</span>';
  const en=r.enrolled||'pending';
  if(en==='enrolled') return '<span class="st enroll">등록완료</span>';
  if(en==='not_enrolled') return '<span class="st noenr">미등록</span>';
  if(en==='failed') return '<span class="st fail">미통과</span>';
  if(en==='waiting_next') return '<span class="st waitn">다음학기 대기</span>'+(r.wait_semester?`<div class="waitn-sem">${esc(semNameFromId(r.wait_semester))}</div>`:'');
  return '<span class="mut">대기</span>';
}
function scoreCell(r){
  if(r.test_level||r.test_score!=null&&r.test_score!==''){ return `${r.test_level?`<span class="lvl">${esc(r.test_level)}</span>`:''}${(r.test_score!=null&&r.test_score!=='')?esc(r.test_score)+'점':''}`; }
  return '<span class="mut">·</span>';
}
function isAttended(r){ if(r.status==='parent_only'||r.status==='canceled'||r.status==='noshow') return false; return r.status==='attended'||r.enrolled==='enrolled'||r.enrolled==='not_enrolled'||r.enrolled==='failed'||r.enrolled==='waiting_next'; }
/* 테스터 코멘트 칸: 테스터 코멘트가 있으면 그걸, 없으면 미등록 사유(실무자가 남긴 메모)를 보여줌 */
function cmtCell(r){
  const c = r.tester_comment || r.not_enrolled_reason;
  if(c) return esc(c);
  if(r.status==='noshow') return '<span class="mut">미응시</span>';
  if(r.status==='canceled') return '<span class="mut">취소</span>';
  if(r.status==='parent_only') return '<span class="mut">학부모만 참석 (시험 미응시)</span>';
  return '<span class="mut">·</span>';
}
/* 등록 학기 칩 — 누르면 그 자리에서 고를 수 있게 바뀐다 */
function semChip(r){
  const en=r.enrolled||'pending', w=r.wait_semester;
  if(en==='waiting_next'){
    const sem=w||resNextSemId(r);
    return `<span class="sem-chip wait" title="${esc(semNameFromId(sem)+' 입학 대기 · 눌러서 바꾸기')}"`
         + ` onclick="semChipEdit('${r.id}')">${esc(seasonWord(sem)+' 대기')}<i class="pen">✎</i></span>`;
  }
  if(en==='not_enrolled'){
    /* 예전엔 결과가 끝난 건이라 읽기 전용이었다. 그런데 대기 학기가 잘못 잡힌 채로
       미등록이 되면 대기명단에서도 빠져서 고칠 방법이 아예 없었다.
       (남동탄 유수안 — 8/22 여름 시험인데 겨울 대기로 저장돼 겨울 전형에 잡혔다) */
    return `<span class="sem-chip off" title="${esc(semNameFromId(w)+' 입학 대기였다가 미등록 · 눌러서 바꾸기')}"`
         + ` onclick="semChipEdit('${r.id}')">${esc(seasonWord(w)+' 대기 → 미등록')}<i class="pen">✎</i></span>`;
  }
  const label = w ? ('대기 → '+seasonWord(w)) : (seasonWord(resSemIdOf(r))+' 등록');
  const title = w ? ('다음학기 대기를 거쳐 '+semNameFromId(w)+'에 등록 · 눌러서 바꾸기')
                  : (semNameFromId(resSemIdOf(r))+'에 바로 등록 (대기 안 거침) · 눌러서 바꾸기');
  return `<span class="sem-chip${w?' wait':''}" title="${esc(title)}" onclick="semChipEdit('${r.id}')">`
       + esc(label) + `<i class="pen">✎</i></span>`;
}
function semChipEdit(id){
  const host=$('semc_'+id); const r=reservations.find(x=>x.id===id);
  if(!host||!r) return;
  const en=r.enrolled||'pending';
  const wn=(en==='waiting_next');      // 대기 중이면 '대기 안 거침'은 말이 안 된다
  const ne=(en==='not_enrolled');      // 미등록은 '등록'이라는 말을 쓰면 안 된다
  const none = wn ? null
    : ['', ne ? '대기 안 거치고 바로 미등록' : (semNameFromId(resSemIdOf(r))+' 등록 (대기 안 거침)')];
  const lab = x => wn ? (waitSemOptLabel(x)+' 입학 대기')
                 : ne ? (waitSemOptLabel(x)+' 대기였다가 미등록')
                      : ('대기 → '+waitSemOptLabel(x)+' 등록');
  const opts=(none?[none]:[]).concat(waitSemListFor(r).map(x=>[x.id, lab(x)]));
  host.innerHTML = `<select class="sem-sel" onchange="setWaitSemester('${id}',this.value)" onblur="semChipDone('${id}')">`
    + opts.map(o=>`<option value="${o[0]}" ${o[0]===(r.wait_semester||'')?'selected':''}>${esc(o[1])}</option>`).join('')
    + `</select>`;
  const sel=host.querySelector('select'); if(sel) sel.focus();
}
function semChipDone(id){
  const host=$('semc_'+id); const r=reservations.find(x=>x.id===id);
  if(host&&r) host.innerHTML=semChip(r);
}
/* 상세 목록에서 등록 여부를 바로 바꾸는 드롭다운 (캘린더 안 들어가고) */
function enrollEditCell(r){
  if(r.status==='canceled'||r.status==='noshow'||r.status==='parent_only') return '<span class="mut">–</span>';
  const en=r.enrolled||'pending';
  const opts=[['pending','대기'],['enrolled','등록완료'],['not_enrolled','미등록'],['failed','미통과'],['waiting_next','다음학기 대기']];
  const sel=`<select class="enr-sel enr-${en}" onchange="setResEnrolled('${r.id}',this.value)">${opts.map(o=>`<option value="${o[0]}" ${o[0]===en?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
  /* 어느 학기 얘기인지 드롭다운 밑에 적는다.
     '등록완료' 넉 자만 있으면 8월 응시자가 여름 등록인지 가을 등록인지 알 수 없고,
     대기를 거쳐 온 학생인지도 안 보인다. 대기를 거치면 wait_semester 가 남아 있다
     (등록 처리할 때 일부러 안 지운다) — 그걸로 경로를 그린다. */
  /* 학기는 한 번 정하면 거의 안 바꾸는 값이라, 셀렉트를 늘 열어두면 표만 밀린다.
     평소엔 작은 칩으로 읽기만 하고 누를 때만 목록이 열린다. 세 경우 모두 같은 모양이라
     줄 높이가 들쭉날쭉하지 않는다. */
  let note='';
  if((en==='waiting_next' || en==='enrolled' || (en==='not_enrolled' && r.wait_semester)))
    note = `<span class="sem-c" id="semc_${r.id}">${semChip(r)}</span>`;
  return sel+note;
}
function scoreLinkCell(r){
  const res=ltResults[r.id];
  if(res){ return `<span class="score-link" onclick="openScoreView('${res.id}')"><span class="lvl">${esc(res.assigned_level||'')}</span>${res.total_score!=null?esc(res.total_score)+'점':''}<span class="sv-ic">›</span></span>`; }
  return scoreCell(r);
}
function semesterYM(semId){
  const mm=String(semId||'').match(/sem_(\d+)_(\w+)/); if(!mm) return [];
  const year=+mm[1]; const season=SEASONS.find(s=>s.key===mm[2]); if(!season) return [];
  return season.months.map(mo=>{ const y=(season.key==='winter'&&(mo===1||mo===2))?year+1:year; return {y, m:mo, ym:`${y}-${_pad(mo)}`}; });
}
function ltSetPeriod(v){ wonmuState.ltPeriod=parseInt(v,10); wonmuState.ltPage=1; renderWonmuBody(); }
function ltSetFilter(f){ wonmuState.ltFilter=f; wonmuState.ltPage=1; renderWonmuBody(); }
function ltSetListBranch(v){ wonmuState.ltListBranch=v; wonmuState.ltPage=1; renderWonmuBody(); }
function ltSetPage(p){ wonmuState.ltPage=p; renderApptbl(); }
function toggleDelLog(){ wonmuState.delLogOpen=!wonmuState.delLogOpen; renderWonmuBody(); }
function ltSetSearch(v){ wonmuState.ltSearch=v; wonmuState.ltPage=1; renderApptbl(); }
function ltSetGrade(v){ wonmuState.ltGrade=v; wonmuState.ltPage=1; renderApptbl(); }
function pageList(cur,total){ const out=[]; if(total<=7){ for(let p=1;p<=total;p++)out.push(p); return out; } out.push(1); let s=Math.max(2,cur-1), e=Math.min(total-1,cur+1); if(s>2)out.push('…'); for(let p=s;p<=e;p++)out.push(p); if(e<total-1)out.push('…'); out.push(total); return out; }
/* '＋ 예약 입력' 버튼은 누구에게나 'all'을 넘긴다. 분원 계정은 '전체'가 없으니 자기 분원으로 바꿔준다.
   예전엔 그대로 'all'이 들어가, 서수원 계정인데도 캘린더 옆 패널이 "분원을 하나 고른 뒤에 할 수 있어요"로 막혀
   설명회 표시를 켤 수 없었다. */
function openBranchCalendar(id){ bookState.branchId=(id==='all' && session.role!=='admin') ? session.branchId : id; bookState.sel=null; bookState.adding=false; bookState.editId=null; wonmuState.ltTab='status'; wonmuGo('leveltest'); }
/* 상세에서 학생 클릭 → 그 학생 예약이 있는 캘린더 날짜로 이동 + 편집칸 열기 */
function openResInCalendar(id){
  const r=reservations.find(x=>x.id===id); if(!r){ toast('예약을 찾을 수 없어요','err'); return; }
  const d=String(r.reserved_date||'').slice(0,10);
  bookState.branchId=r.branch_id||(session.role==='admin'?'all':session.branchId);
  if(d){ bookState.y=+d.slice(0,4); bookState.m=+d.slice(5,7)-1; bookState.sel=d; }
  bookState.editId=id; bookState.adding=false; bookState.delConfirm=null;
  wonmuState.ltTab='status'; wonmuGo('leveltest'); window.scrollTo(0,0);
}
/* ============================================================================
   레벨테스트 화면 머리(제목 + 탭 3개 + 일괄 업로드 버튼) — 세 탭이 같이 쓴다 (2026-12-11)
   탭은 제목 바로 밑. 예전엔 오른쪽 위에 있어서 어디가 제목인지 헷갈렸다.
   ============================================================================ */
function ltHeadHtml(tab){
  const br=session.role==='admin'?'전 분원':((db.branches.find(x=>x.id===session.branchId)||{}).name||'우리 분원');
  const T=(k,t)=>`<button class="${tab===k?'on':''}" onclick="ltSetTab('${k}')">${t}</button>`;
  return `<div class="lr-back" onclick="wonmuGo('hub')">‹ 신규 홈</div>
  <h1 class="lr-h1">레벨테스트</h1><div class="lr-sub">${esc(br)}</div>
  <div class="lr-top"><div class="lr-tabs">${T('status','TEST 예약')}${T('score','성적 입력 · 성적표')}${T('analysis','조회')}${T('stats','분석')}</div>
    ${tab==='status'?`<div class="lr-up"><button class="lr-bt" onclick="ltTemplateXlsx()">일괄 업로드 양식</button><button class="lr-bt" onclick="triggerExcelUpload()">엑셀 일괄 업로드</button></div>`:''}</div>`;
}
/* TEST 예약 탭: 왼쪽 캘린더 · 오른쪽 새 예약 입력 · 아래 그날 예약 명단.
   데이터·저장은 예전 예약 입력 화면(renderBooking)과 같은 함수를 쓴다(submitReservation·editRes·selDay …).
   응시구분·입학 희망 학기·회원코드는 예약 표에 칸이 없어서 아직 안 받는다(예약 때는 회원코드를 받지 않는 게 원칙). */
const LT_STAT={booked:'예약',attended:'참석',parent_only:'학부모만',noshow:'노쇼',canceled:'취소'};
const LT_ENR={enrolled:'등록',not_enrolled:'미등록',failed:'미통과',waiting_next:'다음학기 대기'};
/* 설명회 진행 표시 — 예전엔 박스+긴 안내문 두 개가 명단 위를 차지해서 한 줄 스위치로 줄였다. 설명은 마우스를 올리면 뜬다.
   저장은 예전과 같은 함수(edToggleBriefing·edSetSemester·edSetNo). */
function ltBriefBar(branchId, ds){
  if(!branchId || branchId==='all') return '<span class="lr-brn" title="설명회 표시는 분원을 하나 고른 뒤에 할 수 있어요">설명회 · 분원을 고르면 표시할 수 있어요</span>';
  const e=edGet(branchId, ds)||{}, on=!!e.is_briefing;
  const sem=e.target_semester||nextSemId(state.semId);
  let h=`<span class="lr-br" title="설명회를 진행한 날이면 켜 주세요. 그날 예약이 설명회전형으로 잡혀요. 개별전형으로 볼 학생은 학생별 버튼으로 표시하세요."><span>설명회</span><button class="lr-sw ${on?'on':''}" onclick="edToggleBriefing('${branchId}','${ds}')" aria-label="설명회 진행 켜기/끄기"><i></i></button>`;
  if(on){
    const L=waitSemList().slice(); if(!L.some(x=>x.id===sem)) L.unshift({id:sem,name:semNameFromId(sem)});
    h+=`<select onchange="edSetSemester('${branchId}','${ds}',this.value)">${L.map(x=>`<option value="${x.id}" ${x.id===sem?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`
      +`<select onchange="edSetNo('${branchId}','${ds}',this.value)">${[1,2,3,4].map(n=>`<option value="${n}" ${n===(e.briefing_no||1)?'selected':''}>${n}차</option>`).join('')}</select>`;
  }
  return h+'</span>';
}
let ltFormExam='CHESS';
function ltSetExam(v){ ltFormExam=v; const w=$('bk_exam_seg'); if(w){ const b=w.querySelectorAll('button'); b[0].className=v==='CHESS'?'on c':''; b[1].className=v==='ACE'?'on a':''; } }
function renderLtReserve(){
  const today=new Date();
  if(bookState.y==null){ bookState.y=today.getFullYear(); bookState.m=today.getMonth(); }
  if(bookState.branchId==null){ bookState.branchId = session.role==='admin' ? 'all' : session.branchId; }
  const ym=`${bookState.y}-${_pad(bookState.m+1)}`;
  const scoped = resBranchScope().filter(r=> bookState.branchId==='all' ? true : r.branch_id===bookState.branchId );
  const cnt={}; scoped.forEach(r=>{ if(r.reserved_date){ const d=String(r.reserved_date).slice(0,10); cnt[d]=(cnt[d]||0)+1; } });
  if(!bookState.sel || !String(bookState.sel).startsWith(ym)){
    const todayStr=`${today.getFullYear()}-${_pad(today.getMonth()+1)}-${_pad(today.getDate())}`;
    if(todayStr.startsWith(ym)) bookState.sel=todayStr;
    else { const withRes=Object.keys(cnt).filter(k=>k.startsWith(ym)).sort(); bookState.sel=withRes[0]||`${ym}-01`; }
  }
  const daysIn=new Date(bookState.y, bookState.m+1, 0).getDate();
  const firstDow=new Date(bookState.y, bookState.m, 1).getDay();
  const admin=session.role==='admin';

  let cal=`<div class="lr-box"><div class="lr-bh"><h2>${bookState.y}년 ${bookState.m+1}월</h2>
    <div class="lr-nav"><button onclick="calMove(-1)">‹</button><button onclick="calMove(1)">›</button></div></div>
    <div class="lr-wk"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div><div class="lr-cg">`;
  for(let i=0;i<firstDow;i++) cal+='<div></div>';
  for(let d=1; d<=daysIn; d++){
    const ds=`${ym}-${_pad(d)}`, dow=new Date(bookState.y, bookState.m, d).getDay(), n=cnt[ds];
    const cls=['lr-dc', dow===0?'sun':'', dow===6?'sat':'', ds===bookState.sel?'sel':''].filter(Boolean).join(' ');
    cal+=`<div class="${cls}" onclick="selDay('${ds}')" ${n?`title="${n}건"`:''}><i>${d}</i><b class="${n?'':'z'}"></b>${edDayTag(bookState.branchId, ds)}</div>`;
  }
  cal+='</div></div>';

  const sd=new Date(bookState.sel+'T00:00:00');
  const dowKo=['일','월','화','수','목','금','토'][sd.getDay()];
  const brOpts=db.branches.map(b=>`<option value="${b.id}" ${b.id===(bookState.branchId!=='all'?bookState.branchId:'')?'selected':''}>${esc(b.name)}</option>`).join('');
  /* 입학 희망 학기 = 시험 보는 날의 학기 + 바로 다음 학기. 12월에 보면 26-27겨울과 27봄.
     같은 학기도 넣는 이유: 9월에 보고 10월에 오는 식으로 같은 학기 안에서 들어오기도 한다(대기 학기와 같은 규칙). */
  const wishOpts=waitSemListFor({reserved_date:bookState.sel}).slice(0,2).map((x,i)=>`<option value="${x.id}" ${i===0?'selected':''}>${esc(x.name)}</option>`).join('');
  const form=`<div class="lr-box"><div class="lr-bh"><h2>새 예약<small>${sd.getMonth()+1}월 ${sd.getDate()}일 ${dowKo}요일</small></h2></div>
    <div class="lr-fm">
      ${admin?`<label class="full"><span>분원</span><select id="bk_branch">${brOpts}</select></label>`:''}
      <div><span class="lr-l">응시구분</span><div class="lr-seg" id="bk_exam_seg"><button class="${ltFormExam==='CHESS'?'on c':''}" onclick="ltSetExam('CHESS')">CHESS</button><button class="${ltFormExam==='ACE'?'on a':''}" onclick="ltSetExam('ACE')">ACE</button></div></div>
      <label><span>시간</span><input id="bk_time" type="time" value="16:00"></label>
      <label class="full"><span>입학 희망 학기</span><select id="bk_wish">${wishOpts}</select></label>
      <label><span>이름</span><input id="bk_name" oninput="ltRevisitCheck()" autocomplete="off"></label>
      <label><span>학부모 연락처</span><input id="bk_phone" oninput="ltRevisitCheck()" autocomplete="off"></label>
      <label><span>학교</span><input id="bk_school" autocomplete="off" oninput="ltGradeSync('bk_school','bk_grade')"></label>
      <label><span>학년</span><select id="bk_grade">${ltGradeOpts('','')}</select></label>
      <label class="full"><span>메모 (선택)</span><input id="bk_memo" autocomplete="off"></label>
      <div class="full" id="bkRevisit"></div>
    </div>
    <div class="lr-act"><button class="lr-b2" onclick="ltFormReset()">초기화</button><button class="lr-b1" onclick="submitReservation()">예약 저장</button></div></div>`;

  const dayRes=scoped.filter(r=> String(r.reserved_date).slice(0,10)===bookState.sel )
                     .sort((a,b)=> String(a.reserved_time||'').localeCompare(String(b.reserved_time||'')) );
  const brName=id=>(db.branches.find(x=>x.id===id)||{}).name||'';
  const showBr=admin&&bookState.branchId==='all';
  const cols=showBr?12:11;
  let rows='';
  dayRes.forEach(r=>{
    const stc=r.status==='attended'?'on':(r.status==='noshow'?'neg':'');
    const stTxt=(LT_STAT[r.status||'booked']||'예약');
    /* 등록 결과는 글씨색만으로는 구분이 약해서 색 뱃지로 — 등록 파랑 · 미등록 빨강 · 미통과 노랑 · 대기 연보라 */
    const enrCls={enrolled:'e1',not_enrolled:'e2',failed:'e3',waiting_next:'e4'}[r.enrolled];
    const enrTag=LT_ENR[r.enrolled]?` <span class="lr-en ${enrCls}">${esc(LT_ENR[r.enrolled])}</span>`:'';
    const et=r.exam_type==='ACE'?'<span class="lr-tg a">ACE</span>':(r.exam_type==='CHESS'?'<span class="lr-tg c">CHESS</span>':'<span class="g">-</span>');
    rows+=`<tr><td class="t">${esc(String(r.reserved_time||'').slice(0,5))}</td>
      ${showBr?`<td class="g">${esc(brName(r.branch_id))}</td>`:''}
      <td class="g">${r.wish_semester?esc(semNameFromId(r.wish_semester)):'-'}</td><td>${et}</td>
      <td class="nm">${esc(r.student_name||'')}${ltVisitTag(r)}</td><td>${esc(r.parent_phone||'')}</td><td>${esc(r.school||'')}</td><td>${esc(gradeTxt(r.grade))}</td>
      <td><span class="lr-st ${stc}">${esc(stTxt)}</span>${enrTag}</td><td>${admToggleHtml(r)}</td><td class="g">${esc(r.memo||'')}</td>
      <td class="ac"><a onclick="editRes('${r.id}')">${bookState.editId===r.id?'닫기':'수정'}</a><a class="del" onclick="ltAskDel('${r.id}')">삭제</a></td></tr>`;
    if(bookState.editId===r.id) rows+=`<tr class="ed"><td colspan="${cols}">${resEditPanel(r)}</td></tr>`;
  });
  const list=`<div class="lr-box lr-list"><div class="lr-bh"><h2>${bookState.sel} 예약 명단<small>${dayRes.length}명</small></h2>
    <div class="lr-hr">${ltBriefBar(bookState.branchId, bookState.sel)}<button class="lr-bt" onclick="ltMonthXlsx()">${bookState.m+1}월 예약 엑셀 다운로드</button></div></div>
    ${dayRes.length?`<div class="lr-tw"><table><thead><tr><th>시간</th>${showBr?'<th>분원</th>':''}<th>입학 희망 학기</th><th>응시구분</th><th>이름</th><th>학부모 연락처</th><th>학교</th><th>학년</th><th>상태</th><th>전형</th><th>메모</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
      :'<div class="lr-empty">이 날짜에는 예약이 없어요</div>'}</div>`;

  let pick='';
  if(admin){
    const opts=`<option value="all" ${bookState.branchId==='all'?'selected':''}>전체 분원</option>`+db.branches.map(b=>`<option value="${b.id}" ${b.id===bookState.branchId?'selected':''}>${esc(b.name)}</option>`).join('');
    pick=`<div class="lr-pick"><span>분원</span><select onchange="branchFilterChange(this.value)">${opts}</select></div>`;
  }
  return pick+`<div class="lr-grid">${cal}${form}</div>${list}`;
}
/* 삭제는 사유를 받는 팝업으로 — 예전엔 수정 패널 맨 아래에 사유 칸이 열려서 눈에 안 띄었다(운영자 지적).
   삭제 자체는 예전과 같은 deleteReservation(기록을 남기고 지움). */
function ltAskDel(id){
  const r=reservations.find(x=>x.id===id); if(!r) return;
  ltDelClose();
  const w=document.createElement('div'); w.id='ltDelPop'; w.className='lr-pop';
  w.innerHTML=`<div class="lr-pop-bg" onclick="ltDelClose()"></div><div class="lr-pop-box">
    <h3>예약 삭제</h3><p><b>${esc(r.student_name||'')}</b> · ${esc(String(r.reserved_date||'').slice(0,10))} ${esc(String(r.reserved_time||'').slice(0,5))}</p>
    <label>삭제 사유</label><input id="ltDelReason" autocomplete="off" onkeydown="if(event.key==='Enter')ltDelGo('${id}')">
    <div class="lr-pop-act"><button class="lr-b2" onclick="ltDelClose()">취소</button><button class="lr-b1 del" onclick="ltDelGo('${id}')">삭제</button></div></div>`;
  document.body.appendChild(w);
  const i=$('ltDelReason'); if(i) i.focus();
}
function ltDelClose(){ const w=$('ltDelPop'); if(w) w.remove(); }
async function ltDelGo(id){
  const i=$('ltDelReason'); const reason=i?i.value.trim():'';
  if(!reason){ toast('삭제 사유를 적어 주세요','err'); if(i) i.focus(); return; }
  ltDelClose();
  await deleteReservation(id, reason);
}
/* 예약 학년은 드롭다운(초등1~중등3) — 손으로 치니 '4학년'·'초4'·'중1' 이 섞여 들어와
   시험지 목록이 비는 일이 있었다(2026-12-21 장안 장성은). 학교가 '…초'·'…초등학교'면 초등만,
   '…중'·'…중학교'면 중등만 보여준다. 학교로 못 가리면 전부. 예전에 저장된 다른 값(고등 등)은
   목록에 없어도 그대로 보이게 끼워 둔다(고치기 전까지 안 바뀌게). */
const LT_GRADES=['초등1','초등2','초등3','초등4','초등5','초등6','중등1','중등2','중등3'];
function ltSchoolLv(s){ s=String(s||'').replace(/\s+/g,'');
  if(/(초등학교|초등|초교|초)$/.test(s)) return 'e';
  if(/(중학교|중)$/.test(s)) return 'm';
  if(/초등/.test(s)) return 'e'; if(/중학/.test(s)) return 'm'; return ''; }
function ltGradeOpts(school,val){ const lv=ltSchoolLv(school);
  const list=LT_GRADES.filter(g=> !lv || (lv==='e'?g.startsWith('초'):g.startsWith('중')));
  if(val && list.indexOf(val)<0) list.unshift(val);
  return '<option value="">학년 선택</option>'+list.map(g=>'<option value="'+esc(g)+'"'+(g===val?' selected':'')+'>'+esc(g)+'</option>').join(''); }
function ltGradeSync(schoolId,gradeId){ const sc=$(schoolId), gr=$(gradeId); if(!sc||!gr) return;
  const v=gr.value, lv=ltSchoolLv(sc.value);
  const keep= v && (!lv || (lv==='e'?v.startsWith('초'):v.startsWith('중')));
  gr.innerHTML=ltGradeOpts(sc.value, keep?v:''); }
function ltFormReset(){ ['name','phone','school','grade','memo'].forEach(k=>{ const e=$('bk_'+k); if(e) e.value=''; }); const t=$('bk_time'); if(t) t.value='16:00'; const rv=$('bkRevisit'); if(rv) rv.innerHTML=''; ltGradeSync('bk_school','bk_grade'); }
/* 일괄 업로드 양식 — 머리글이 handleExcelFile 이 읽는 이름(예약일·예약시간·이름·학교·학년·학부모 연락처·공지·분원명)과 같다 */
async function ltTemplateXlsx(){
  if(typeof ExcelJS==='undefined'){ toast('엑셀 도구를 불러오지 못했어요. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  const admin=session.role==='admin';
  /* 칸 순서는 화면의 '새 예약' 입력과 같다: 시간 → 응시구분 → 입학 희망 학기 → 이름 → 학부모 연락처 → 학교 → 학년 → 메모 */
  const cols=(admin?[['분원명',14,'@']]:[]).concat([['예약일',13,'@'],['예약시간',11,'@'],['응시구분',11,'@'],['입학 희망 학기',18,'@'],['이름',12,'@'],['학부모 연락처',17,'"0"00-0000-0000'],['학교',14,'@'],['학년',10,'@'],['메모',28,'@']]);
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('예약');
  ws.columns=cols.map(c=>({header:c[0],width:c[1],style:{numFmt:c[2],alignment:{horizontal:'center',vertical:'middle'}}}));
  const hr=ws.getRow(1); hr.height=26;
  hr.eachCell(c=>{ c.font={bold:true,color:{argb:'FF4B4290'}}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEFECF8'}}; c.alignment={horizontal:'center',vertical:'middle'}; c.numFmt='@'; });
  ws.views=[{state:'frozen',ySplit:1}];
  const idx=n=>cols.findIndex(c=>c[0]===n)+1;
  const wishNames=waitSemListFor({reserved_date:ltTodayStr()}).slice(0,3).map(x=>x.name);
  for(let r=2;r<=301;r++){
    ws.getCell(r,idx('응시구분')).dataValidation={type:'list',allowBlank:true,formulae:['"CHESS,ACE"']};
    ws.getCell(r,idx('입학 희망 학기')).dataValidation={type:'list',allowBlank:true,formulae:['"'+wishNames.join(',')+'"']};
  }
  const nt=wb.addWorksheet('작성 안내');
  nt.columns=[{width:90}];
  ['예약일: 2026-12-11 · 12/11 · 12월 11일 처럼 적어요 (연도를 빼면 올해로 읽어요)','예약시간: 16:00 처럼 적어요','응시구분·입학 희망 학기: 칸을 누르면 목록이 나와요','학부모 연락처: 01012341234 처럼 숫자만 쳐도 010-1234-1234 로 보여요','학년: 초1, 중1 처럼 줄여 써도 초등1, 중등1 로 저장돼요','같은 날·같은 시간·같은 연락처의 예약은 중복으로 보고 건너뛰어요'].forEach(t=>nt.addRow([t]));
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); a.download='레벨테스트_예약_일괄업로드_양식.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
/* 지금 보고 있는 달의 예약 전체를 엑셀로 */
function ltMonthXlsx(){
  if(typeof XLSX==='undefined'){ toast('엑셀 라이브러리를 불러오지 못했어요','err'); return; }
  const ym=`${bookState.y}-${_pad(bookState.m+1)}`;
  const list=resBranchScope().filter(r=> (bookState.branchId==='all'||r.branch_id===bookState.branchId) && String(r.reserved_date||'').startsWith(ym))
    .sort((a,b)=> String(a.reserved_date).localeCompare(String(b.reserved_date)) || String(a.reserved_time||'').localeCompare(String(b.reserved_time||'')) );
  if(!list.length){ toast('이 달에는 예약이 없어요'); return; }
  const brName=id=>(db.branches.find(x=>x.id===id)||{}).name||'';
  const aoa=[['분원','예약일','예약시간','입학 희망 학기','응시구분','이름','학부모 연락처','학교','학년','상태','등록여부','회원코드','메모']];
  list.forEach(r=>aoa.push([brName(r.branch_id),String(r.reserved_date).slice(0,10),String(r.reserved_time||'').slice(0,5),r.wish_semester?semNameFromId(r.wish_semester):'',r.exam_type||'',r.student_name||'',r.parent_phone||'',r.school||'',gradeTxt(r.grade),LT_STAT[r.status||'booked']||'',LT_ENR[r.enrolled]||'대기',r.student_code||'',r.memo||'']));
  const ws=XLSX.utils.aoa_to_sheet(aoa); ws['!cols']=aoa[0].map(()=>({wch:14}));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,`${bookState.m+1}월 예약`);
  XLSX.writeFile(wb,`레벨테스트_예약_${ym}.xlsx`);
}
function renderLtDetail(b){
  if(!bookState.loaded){ b.innerHTML='<div class="lt-back" onclick="wonmuGo(\'hub\')">‹ 신규 홈</div><div class="book-loading">레벨테스트 불러오는 중…</div>'; ensureReservations().then(()=>{ if(state.view==='wonmu') renderWonmuBody(); }); return; }
  const tab=wonmuState.ltTab||'status';
  const tabBar=ltHeadHtml(tab);
  if(tab==='score'){ b.innerHTML = tabBar + renderLtScore(); return; }
  if(tab==='status'){ b.innerHTML = tabBar + renderLtReserve(); return; }
  if(tab==='stats'){ b.innerHTML = tabBar + renderLtStats(); return; }
  /* ---------- 조회 (2026-12-17 운영자 확정 시안 v11) ----------
     예전엔 위에 큰 퍼널 + 분원별 막대 + 칩 9개 + 표가 따로 놀아서 '한눈에 안 들어온다'는 지적.
     지금은 필터 한 줄 → 숫자 한 줄(누르면 그 학생들만) → 목록 + 오른쪽 학생 상세.
     숫자 규칙은 예전 그대로 ltMetrics·ltRates(시험 예정·미통과 빼는 등록률)를 쓴다. 아래 분석(renderLtAnalysis)은 그대로. */
  const scope=lqScope();
  const isAdmin=session.role==='admin';
  const brs=branchList();
  const tot=ltMetrics(scope), R=ltRates(tot), C=lqCounts(scope);
  const per=wonmuState.lqPer||'sem', st=wonmuState.lqStat||'all';
  const seg=(cur,fn,list)=>`<div class="lq-seg">${list.map(([k,t])=>`<button class="${cur===k?'on':''}" onclick="${fn}('${k}')">${t}</button>`).join('')}</div>`;
  let h=tabBar+`<div class="lq">`;
  h+=`<div class="lq-bar">`;
  if(isAdmin) h+=`<select class="lq-sel" onchange="lqSet('lqBr',this.value)"><option value="all">전 분원</option>${brs.map(x=>`<option value="${x.id}" ${x.id===wonmuState.lqBr?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`;
  h+=seg(per,'lqSetPer',[['month','이번 달'],['sem','이번 학기'],['prev','지난 학기'],['all','전체'],['range','기간 지정']]);
  if(per==='range') h+=`<div class="lq-rng"><input type="date" value="${esc(wonmuState.lqFrom||'')}" onchange="lqSet('lqFrom',this.value)"><span>–</span><input type="date" value="${esc(wonmuState.lqTo||'')}" onchange="lqSet('lqTo',this.value)"></div>`;
  h+=seg(wonmuState.lqType||'all','lqSetType',[['all','전체'],['chess','CHESS'],['ace','ACE']]);
  h+=seg(wonmuState.lqTrack||'all','lqSetTrack',[['all','전체'],['brf','설명회'],['ind','개별전형'],['none','일반']]);
  const grades=[...new Set(scope.map(r=>gradeTxt(r.grade)).filter(Boolean))].sort(gradeSort);
  h+=`<select class="lq-sel" onchange="lqSet('lqGrade',this.value)"><option value="all">전체 학년</option>${grades.map(g=>`<option ${g===wonmuState.lqGrade?'selected':''}>${esc(g)}</option>`).join('')}</select>`;
  h+=`<input class="lq-q" id="lqQ" placeholder="이름, 연락처, 회원코드" value="${esc(wonmuState.lqQ||'')}" oninput="lqSetQ(this.value)">`;
  h+=`</div>`;
  /* 본사 감사용 삭제 기록 · 남동탄 점수 일괄 업로드는 예전 자리에서 그대로 옮겨 왔다 */
  const showBulk=false;   // 2026-12-17 전 분원 서수원 방식으로 통일 — 남동탄 점수 일괄 업로드(간이 입력용)도 끔
  if(isAdmin||showBulk){
    h+=`<div class="lq-tools">`;
    if(showBulk) h+=`<button onclick="ltBulkOpen()">점수 일괄 업로드</button>`;
    if(isAdmin) h+=`<button class="${wonmuState.delLogOpen?'on':''}" onclick="toggleDelLog()">예약 삭제 기록${delLogs.length?' '+delLogs.length:''}</button>`;
    h+=`</div>`;
  }
  if(isAdmin && wonmuState.delLogOpen) h+=lqDelLogHtml();
  const S=(k,c,l,v,r)=>`<div class="lq-s ${st===k?'on':''}" style="--c:${c}" onclick="lqSetStat('${k}')"><div class="l">${c?'<i></i>':''}${l}</div><div class="v">${v}</div><div class="r">${r||'&nbsp;'}</div></div>`;
  h+=`<div class="lq-stats">`
    +S('all','','전체',C.all,'예약 전체')
    +S('up','#8e8e93','시험 예정',C.up,'아직 안 봄')
    +S('att','#6b5fb5','응시',tot.attended,tot.booked?'참석률 '+R.att.toFixed(0)+'%':'')
    +S('enr','#23915f','등록',tot.enrolled,tot.booked?'등록률 '+R.enr.toFixed(0)+'%':'')
    +S('pend','#8e8e93','대기',C.pend,'결정 전')
    +S('waitn','#1f8a95','다음학기 대기',tot.waitNext,'')
    +S('ne','#e08a1e','미등록 · 미통과',tot.notEnr+tot.failed,`미등록 ${tot.notEnr} · 미통과 ${tot.failed}`)
    +S('ns','#e5484d','노쇼 · 취소',tot.noshow+tot.canceled,`노쇼 ${tot.noshow} · 취소 ${tot.canceled}`)
    +`</div>`;
  h+=`<div id="lqMain"></div></div>`;
  /* 아래 옛 분석(renderLtAnalysis — 등록 현황·시험 종류별·배정 레벨·응시자 상세)은 이 조회 화면과 겹쳐서 뺐다(2026-12-17 운영자).
     함수는 분석 탭 시안을 정할 때 참고하려고 남겨 둔다. */
  b.innerHTML=h;
  lqRenderList();
}
/* ===== 조회 탭 도우미 (lq-) ===== */
function lqSet(k,v){ wonmuState[k]=v; wonmuState.lqPage=1; renderWonmuBody(); }
function lqSetPer(v){ lqSet('lqPer',v); }
function lqSetType(v){ lqSet('lqType',v); }
function lqSetTrack(v){ lqSet('lqTrack',v); }
function lqSetStat(v){ wonmuState.lqStat=(wonmuState.lqStat===v&&v!=='all')?'all':v; wonmuState.lqPage=1; renderWonmuBody(); }
/* 검색은 목록만 다시 그린다 — 입력칸까지 다시 그리면 한글 조합이 깨진다 */
function lqSetQ(v){ wonmuState.lqQ=v; wonmuState.lqPage=1; lqRenderList(); }
function lqPage(p){ wonmuState.lqPage=p; lqRenderList(); }
function lqPick(id){ wonmuState.lqSel=(wonmuState.lqSel===id)?null:id; lqRenderList(); }
function lqRange(){
  const z=n=>String(n).padStart(2,'0'), t=new Date();
  const semR=id=>{ const ym=semesterYM(id); return ym.length?[ym[0].ym+'-01', ym[ym.length-1].ym+'-31']:null; };
  const p=wonmuState.lqPer||'sem';
  if(p==='month'){ const ym=t.getFullYear()+'-'+z(t.getMonth()+1); return [ym+'-01',ym+'-31']; }
  if(p==='sem') return semR(state.semId)||['',''];
  if(p==='prev') return semR(prevSemId(state.semId))||['',''];
  if(p==='range') return [wonmuState.lqFrom||'', wonmuState.lqTo||''];
  return ['',''];
}
/* 전형 구분 — 설명회 날(edBriefOn) / 학생별로 켠 개별전형(admission_semester) / 다음학기 대기로 자동 / 일반 */
function lqTrack(r){
  const sm=admSem(r);
  if(r.admission_semester!==ADM_NONE && edBriefOn(r.branch_id, r.reserved_date, sm)){ const e=edGet(r.branch_id, r.reserved_date); return {k:'brf', no:(e&&e.briefing_no)||1}; }
  if(r.admission_semester===sm) return {k:'ind'};
  if(r.admission_semester!==ADM_NONE && r.wait_semester===sm) return {k:'auto'};
  return {k:'none'};
}
function lqType(r){ return examTypeOf(r) || (/ace/i.test(r.exam_type||'')?'ace':/chess/i.test(r.exam_type||'')?'chess':null); }
/* 필터 줄(분원·기간·시험·전형·학년)까지 적용한 범위 — 위 숫자들의 기준. 검색·숫자 칸 선택은 목록에만 건다. */
function lqScope(){
  const isAdmin=session.role==='admin', br=isAdmin?(wonmuState.lqBr||'all'):session.branchId;
  const [from,to]=lqRange(), ty=wonmuState.lqType||'all', tr=wonmuState.lqTrack||'all', g=wonmuState.lqGrade||'all';
  return reservations.filter(r=>{
    if(br!=='all' && r.branch_id!==br) return false;
    const d=String(r.reserved_date||'').slice(0,10);
    if(from && d<from) return false; if(to && d>to) return false;
    if(ty!=='all' && lqType(r)!==ty) return false;
    if(tr!=='all'){ const k=lqTrack(r).k; if(tr==='ind' ? !(k==='ind'||k==='auto') : k!==tr) return false; }
    if(g!=='all' && gradeTxt(r.grade)!==g) return false;
    return true;
  });
}
const LQ_DONE=['enrolled','not_enrolled','failed','waiting_next'];
const LQ_PRED={
  all:()=>true,
  up:r=>{ const st=r.status; return st!=='canceled'&&st!=='noshow'&&st!=='attended'&&st!=='parent_only'&&!LQ_DONE.includes(r.enrolled)&&String(r.reserved_date||'').slice(0,10)>ltTodayStr(); },
  att:isAttended,
  enr:r=>r.enrolled==='enrolled'&&!['parent_only','canceled','noshow'].includes(r.status),
  pend:r=>isAttended(r)&&!LQ_DONE.includes(r.enrolled),
  waitn:r=>r.enrolled==='waiting_next'&&!['parent_only','canceled','noshow'].includes(r.status),
  ne:r=>(r.enrolled==='not_enrolled'||r.enrolled==='failed')&&!['parent_only','canceled','noshow'].includes(r.status),
  ns:r=>r.status==='noshow'||r.status==='canceled'
};
function lqCounts(s){ return { all:s.length, up:s.filter(LQ_PRED.up).length, pend:s.filter(LQ_PRED.pend).length }; }
function lqRows(){
  const q=(wonmuState.lqQ||'').trim().toLowerCase(), pred=LQ_PRED[wonmuState.lqStat||'all']||LQ_PRED.all;
  return lqScope().filter(pred)
    .filter(r=> !q || String(r.student_name||'').toLowerCase().includes(q) || String(r.student_code||'').toLowerCase().includes(q) || (phNorm(q) && phNorm(r.parent_phone).includes(phNorm(q))))
    .sort(lqCmp());
}
/* 머리글 눌러 정렬 — 같은 머리글을 다시 누르면 순서가 뒤집힌다. 기본은 날짜 최근순.
   값이 없는 학생(점수 없음 등)은 어느 순서든 맨 아래로 보낸다. */
const LQ_SORT={
  d:r=>String(r.reserved_date||'').slice(0,10)+String(r.reserved_time||''),
  tr:r=>({brf:0,ind:1,auto:2,none:3})[lqTrack(r).k],
  br:r=>bName(r.branch_id),
  n:r=>String(r.student_name||''),
  ex:r=>examLabel(r)||null,
  sc:r=>{ const v=scoreOf(r); return v==null?null:+v; },
  en:r=>(r.status==='canceled'||r.status==='noshow'||r.status==='parent_only')?null:({enrolled:0,pending:1,waiting_next:2,not_enrolled:3,failed:4})[r.enrolled||'pending'],
  cs:r=>ltLogCount(r)
};
function lqCmp(){
  const s=wonmuState.lqSort||{k:'d',dir:-1}, f=LQ_SORT[s.k]||LQ_SORT.d;
  return (a,b)=>{ const x=f(a), y=f(b);
    if(x==null||x==='') return (y==null||y==='')?0:1; if(y==null||y==='') return -1;
    const c=(typeof x==='number'&&typeof y==='number')?x-y:String(x).localeCompare(String(y),'ko');
    return c*s.dir || LQ_SORT.d(b).localeCompare(LQ_SORT.d(a)); };
}
function lqSortBy(k){ const s=wonmuState.lqSort||{k:'d',dir:-1}; wonmuState.lqSort= s.k===k?{k,dir:-s.dir}:{k,dir:(k==='d'||k==='cs')?-1:1}; wonmuState.lqPage=1; lqRenderList(true); }
function lqTh(k,lab,cls){ const s=wonmuState.lqSort||{k:'d',dir:-1}, on=s.k===k; return `<th class="so${on?' on':''}${cls?' '+cls:''}" onclick="lqSortBy('${k}')">${lab}<span>${on?(s.dir>0?'↑':'↓'):'↕'}</span></th>`; }
const LQ_STAT_TITLE={all:'전체',up:'시험 예정',att:'응시',enr:'등록',pend:'대기',waitn:'다음학기 대기',ne:'미등록 · 미통과',ns:'노쇼 · 취소'};
function lqDate(r){ const d=String(r.reserved_date||'').slice(0,10), m=d.match(/\d{4}-(\d\d)-(\d\d)/); return m?`${+m[1]}월 ${+m[2]}일 <u>${ltDateDow(d)}</u>`:'<span class="mut">-</span>'; }
function lqTrackHtml(r){
  const t=lqTrack(r);
  if(t.k==='brf') return `<span class="jt brf" title="설명회 진행일 — 그날 예약은 전부 설명회전형">설명회<small>${t.no}차</small></span>`;
  if(t.k==='auto') return `<span class="jt auto" title="다음학기 대기라 자동으로 전형에 들어갑니다">전형 자동</span>`;
  const on=t.k==='ind';
  if(!curCanEdit()) return on?`<span class="jt ind">개별전형</span>`:'<span class="mut">-</span>';
  return `<span class="jt ${on?'ind':'off'}" title="${on?'눌러서 개별전형 표시 끄기':'다음 학기 입학을 목표로 본 시험이면 누르세요'}" onclick="event.stopPropagation();toggleAdmRes('${r.id}')">${on?'개별전형':'+ 개별전형'}</span>`;
}
function lqExamHtml(r){
  const ty=lqType(r), lab=examLabel(r);
  const bd=ty==='chess'?'<i class="bd c">CHESS</i>':ty==='ace'?'<i class="bd a">ACE</i>':'';
  if(!lab) return bd||'<span class="mut">-</span>';
  const m=lab.match(/^(.*?)\((.+)\)$/);
  return bd+(m?`${esc(m[1])}<span class="sub">${esc(m[2])}</span>`:esc(lab));
}
function lqScoreHtml(r){ const sc=scoreOf(r), lv=levelOf(r); if(sc==null&&!lv) return '<span class="mut">-</span>'; return `<b>${sc!=null?sc:'-'}</b>${lv?`<span class="sl">/</span>${esc(lv)}`:''}`; }
/* [값, 글자, 글자색, 바탕색] — 목록에서 한눈에 보이게 파스텔 뱃지로(2026-12-17 운영자: 점만 있으니 눈에 안 띔) */
const LQ_ENR=[['pending','대기','#6e6e73','#f0f0f3'],['enrolled','등록','#1d7a4f','#e2f4ea'],['not_enrolled','미등록','#b5621a','#fcefe0'],['failed','미통과','#c0393d','#fce8e8'],['waiting_next','다음학기 대기','#16707a','#e0f2f4']];
/* 등록 칸 — '등록완료'는 사람이 고르는 값이 아니다(명단에 올라오면 자동으로 붙음, CLAUDE.md §3).
   그래서 목록에서는 고를 수 없게 빼고, 이미 등록인 학생만 현재 값으로 보여 준다(되돌릴 수는 있게). */
function lqEnrHtml(r, big){
  if(r.status==='canceled'||r.status==='noshow'||r.status==='parent_only') return '<span class="mut">-</span>';
  const en=r.enrolled||'pending', cur=LQ_ENR.find(x=>x[0]===en)||LQ_ENR[0];
  const opts=LQ_ENR.filter(x=>x[0]!=='enrolled'||en==='enrolled');
  if(!curCanEdit()) return `<span class="lq-en ro" style="--c:${cur[2]};--bg:${cur[3]}">${cur[1]}</span>`;
  return `<span class="lq-en${big?' big':''}" style="--c:${cur[2]};--bg:${cur[3]}" onclick="event.stopPropagation()">${cur[1]}<select onchange="setResEnrolled('${r.id}',this.value)" title="등록은 명단에 올라오면 자동으로 바뀌어요">${opts.map(o=>`<option value="${o[0]}" ${o[0]===en?'selected':''}>${o[1]}</option>`).join('')}</select></span>`;
}
/* ---- 취약점: 목록에 보이는 학생 것만 그때그때 불러온다(성적 전체를 처음부터 받으면 느림) ----
   CHESS 새 시험지(v2)는 문항별 맞음/틀림 + chess.js 의 문항 유형표(chessQType),
   ACE 는 성적표가 이미 저장해 둔 유형별 점수(evaluation.types)를 쓴다. 옛 CHESS 시험지는 유형표가 없어서 비운다. */
const _lqWeak={}; let _lqQType=null, _lqQTypeLoading=false;
function lqWeakOf(r){
  const res=ltResults[r.id]; if(!res) return null;
  const raw=_lqWeak[res.id]; if(raw===undefined) return undefined;
  if(!raw) return [];
  let rows=[];
  if(res.report_type==='chess'){
    if(res.dv!=='v2' || !_lqQType || !Array.isArray(raw.ob)) return [];
    const m={};
    raw.ob.forEach((o,i)=>{ const t=_lqQType(res.exam_key, (o&&o.no?o.no-1:i)); if(!t) return; const k=t.area+'|'+t.type; (m[k]=m[k]||{area:t.area,label:t.type,ok:0,n:0}); m[k].n++; if(o&&o.correct) m[k].ok++; });
    rows=Object.values(m);
  } else if(Array.isArray(raw.ev)){
    rows=raw.ev.filter(t=>t&&+t.possible>0).map(t=>({label:t.label,ok:+t.earned,n:+t.possible}));
  }
  return rows.filter(x=>x.ok<x.n).sort((a,b)=> (a.ok/a.n)-(b.ok/b.n) || (b.n-b.ok)-(a.n-a.ok));
}
async function lqWeakLoad(rows){
  const need=rows.map(r=>ltResults[r.id]).filter(x=>x && _lqWeak[x.id]===undefined).map(x=>x.id);
  const wantQ=!_lqQType && rows.some(r=>{ const x=ltResults[r.id]; return x&&x.report_type==='chess'&&x.dv==='v2'; });
  if(!need.length && !wantQ) return;
  need.forEach(id=>_lqWeak[id]=null);   // 두 번 부르지 않게 먼저 자리만 잡아 둔다
  try{
    if(need.length){
      initSupabase();
      const {data,error}=await sb.from('level_test_results').select('id,ev:result_json->evaluation->types,ob:result_json->objective->results').in('id',need);
      if(error) throw error;
      (data||[]).forEach(d=>{ _lqWeak[d.id]={ev:d.ev,ob:d.ob}; });
    }
    if(wantQ && !_lqQTypeLoading){ _lqQTypeLoading=true; try{ const w=await ltChessWin(); if(w.chessQType) _lqQType=w.chessQType; }catch(e){ console.warn('문항 유형표 불러오기 실패',e); } _lqQTypeLoading=false; }
  }catch(e){ console.warn('취약점 불러오기 실패', e); }
  lqRenderList(true);
}
function lqWeakCell(r){
  const w=lqWeakOf(r);
  if(w===null) return '<span class="mut">-</span>';
  if(w===undefined) return '<span class="mut">…</span>';
  if(!w.length) return ltResults[r.id]&&ltResults[r.id].report_type==='chess'&&ltResults[r.id].dv!=='v2'?'<span class="mut" title="예전 시험지는 문항 유형 자료가 없어요">-</span>':'<span class="mut">-</span>';
  const x=w[0]; return `<span class="lq-wk" title="${esc(w.slice(0,3).map(y=>y.label+' '+y.ok+'/'+y.n).join(' · '))}">${x.area?`<em>${esc(x.area)}</em> `:''}${esc(x.label)}</span>`;
}
function lqRenderList(noLoad){
  const host=$('lqMain'); if(!host) return;
  const all=lqRows(), PER=10, isAdmin=session.role==='admin';
  const pages=Math.max(1,Math.ceil(all.length/PER)); let page=wonmuState.lqPage||1; if(page>pages)page=pages; if(page<1)page=1;
  const rows=all.slice((page-1)*PER, page*PER);
  const sel=wonmuState.lqSel?reservations.find(x=>x.id===wonmuState.lqSel):null;
  let t=`<div class="lq-card lq-list"><div class="lq-lh"><b>${LQ_STAT_TITLE[wonmuState.lqStat||'all']} ${all.length}명</b><small>${(()=>{ const s=wonmuState.lqSort||{k:'d',dir:-1}; return s.k==='d'&&s.dir<0?'최근 날짜순':'머리글을 눌러 정렬'; })()}</small></div>`;
  if(!all.length) t+=`<div class="lq-empty">해당 조건의 학생이 없어요.</div>`;
  else{
    t+=`<div class="lq-tw"><table class="lq-t"><thead><tr>${lqTh('d','날짜')}${lqTh('tr','전형')}${isAdmin?lqTh('br','분원'):''}${lqTh('n','학생')}${lqTh('ex','시험')}${lqTh('sc','점수 · 레벨')}<th class="xd">취약점</th>${lqTh('en','등록')}${lqTh('cs','상담','xd')}<th></th></tr></thead><tbody>`;
    rows.forEach(r=>{
      const res=ltResults[r.id], v=ltVisits(r).length, n=ltLogCount(r);
      const meta=[r.school||'', gradeTxt(r.grade)].filter(Boolean).join(' · ');
      t+=`<tr class="${sel&&sel.id===r.id?'cur':''}" onclick="lqPick('${r.id}')">
        <td class="d">${lqDate(r)}</td><td>${lqTrackHtml(r)}</td>${isAdmin?`<td class="br">${esc(bName(r.branch_id).replace(/분원$/,''))}</td>`:''}
        <td class="n"><b>${esc(r.student_name||'')}</b>${v>1?`<small>재응시</small>`:''}<span>${esc(meta)||'&nbsp;'}</span></td>
        <td class="ex">${lqExamHtml(r)}</td><td class="sc">${lqScoreHtml(r)}</td><td class="xd">${lqWeakCell(r)}</td>
        <td>${lqEnrHtml(r)}</td>
        <td class="xd"><span class="lq-cs ${n?'':'z'}" onclick="event.stopPropagation();openCounselFor('${r.id}')">${n?'상담 '+n:'+ 기록'}</span></td>
        <td class="rp">${res?`<a onclick="event.stopPropagation();openScoreView('${res.id}')">성적표</a>`:''}</td></tr>`;
    });
    t+=`</tbody></table></div>`;
    if(pages>1){
      t+=`<div class="lq-pg"><button ${page<=1?'disabled':''} onclick="lqPage(${page-1})">‹</button>`;
      pageList(page,pages).forEach(p=>{ t+= p==='…'?'<span>…</span>':`<button class="${p===page?'on':''}" onclick="lqPage(${p})">${p}</button>`; });
      t+=`<button ${page>=pages?'disabled':''} onclick="lqPage(${page+1})">›</button></div>`;
    }
  }
  t+=`</div>`;
  host.className=sel?'lq-main has':'lq-main';
  host.innerHTML=t+(sel?lqDrawer(sel):'');
  if(!noLoad) lqWeakLoad(sel?rows.concat([sel]):rows);
}
function lqDrawer(r){
  const visits=ltVisits(r), en=r.enrolled||'pending';
  const meta=[bName(r.branch_id), [r.school||'', gradeTxt(r.grade)].filter(Boolean).join(' '), r.parent_phone||''].filter(Boolean).join(' · ');
  let d=`<div class="lq-card lq-dr"><div class="hd"><div><h2>${esc(r.student_name||'')}</h2><div class="meta">${esc(meta)}</div></div><button class="x" onclick="lqPick('${r.id}')">✕</button></div>`;
  d+=`<div class="sec"><h3>응시 ${visits.length}회</h3>${visits.map(v=>{ const res=ltResults[v.id], sc=scoreOf(v), lab=examLabel(v);
      const st=v.status==='noshow'?'노쇼':v.status==='canceled'?'취소':v.status==='parent_only'?'학부모만 참석':'';
      return `<div class="row${v.id===r.id?' me':''}"><span>${lqDate(v)}${lab?' · '+esc(lab):''}${sc!=null?' · '+sc+'점':''}${st?` <span class="mut">${st}</span>`:''}</span>${res?`<a onclick="openScoreView('${res.id}')">성적표 ›</a>`:''}</div>`; }).join('')}</div>`;
  d+=`<div class="sec"><h3>등록</h3>
    <div class="row"><span class="k">등록 여부</span>${lqEnrHtml(r,true)}</div>
    <div class="row"><span class="k">입학 희망</span><span>${r.wish_semester?esc(semNameFromId(r.wish_semester)):'<span class="mut">-</span>'}</span></div>
    ${(en==='waiting_next'||en==='enrolled'||(en==='not_enrolled'&&r.wait_semester))?`<div class="row"><span class="k">학기</span><span class="sem-c" id="semc_${r.id}">${semChip(r)}</span></div>`:''}
    ${en==='not_enrolled'?`<div class="row col"><span class="k">미등록 사유</span><div class="rs">${ltReasonPick('lq_reason_'+r.id, r.not_enrolled_reason)}${curCanEdit()?`<button onclick="lqSaveReason('${r.id}')">저장</button>`:''}</div></div>`:''}</div>`;
  const w=lqWeakOf(r);
  if(w&&w.length) d+=`<div class="sec"><h3>취약점</h3><div class="wk">${w.slice(0,4).map((x,i)=>`<div class="${i?'':'b'}">${x.area?`<em>${esc(x.area)}</em> `:''}${esc(x.label)} <span>${x.ok}/${x.n}</span></div>`).join('')}</div></div>`;
  if(r.tester_comment) d+=`<div class="sec"><h3>테스터 코멘트</h3><p class="note">${esc(r.tester_comment)}</p></div>`;
  const logs=visits.flatMap(v=>ltLogsOf(v.id)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  d+=`<div class="sec"><h3>상담</h3>${logs.map(l=>`<div class="cs"><div class="t2"><b>${esc(l.kind||'상담')}</b><small>${esc(String(l.at||'').slice(0,10))}${l.staff?' · '+esc(l.staff):''}</small></div><p>${esc(l.memo||'')}</p></div>`).join('')||'<div class="mut" style="padding:6px 0">기록이 없어요</div>'}
    <a class="add" onclick="openCounselFor('${r.id}')">상담 기록 추가</a>
    <a class="add" onclick="openResInCalendar('${r.id}')">예약 캘린더에서 열기</a></div>`;
  return d+`</div>`;
}
async function lqSaveReason(id){ const v=ltReasonVal('lq_reason_'+id); const ok=await updateReservation(id,{not_enrolled_reason:v||null}); if(ok){ toast('사유 저장됨 ✓'); lqRenderList(true); } }
function lqDelLogHtml(){
  let h=`<div class="lq-card lq-del"><div class="lq-lh"><b>예약 삭제 기록</b><small>누가·언제·왜 지웠는지 · 최근순</small></div>`;
  if(!delLogs.length) return h+`<div class="lq-empty">삭제된 예약이 없어요.</div></div>`;
  h+=`<div class="lq-tw"><table class="lq-t"><thead><tr><th>삭제일시</th><th>삭제자</th><th>학생</th><th>분원</th><th>예약일</th><th>삭제 시 상태</th><th>사유</th></tr></thead><tbody>`;
  delLogs.forEach(l=>{
    const stTxt=[l.status_at_delete==='noshow'?'노쇼':l.status_at_delete==='canceled'?'취소':l.status_at_delete==='attended'?'참석':'예약',
      l.enrolled_at_delete==='enrolled'?'등록':l.enrolled_at_delete==='not_enrolled'?'미등록':l.enrolled_at_delete==='failed'?'미통과':l.enrolled_at_delete==='waiting_next'?'다음학기대기':''].filter(Boolean).join(' · ');
    h+=`<tr><td>${esc(String(l.deleted_at||'').replace('T',' ').slice(0,16))}</td><td>${esc(l.deleted_by||'')}</td><td><b>${esc(l.student_name||'')}</b></td><td>${esc(bName(l.branch_id))}</td><td>${esc(String(l.reserved_date||'').slice(5).replace('-','/'))}</td><td>${esc(stTxt)}</td><td>${l.reason?esc(l.reason):'<span class="mut">-</span>'}</td></tr>`;
  });
  return h+`</tbody></table></div></div>`;
}
/* 예전 '응시자 상세' 표 함수 이름 — 다른 곳(ltSetSearch·ltSetPage 등)이 아직 부르니 새 목록으로 넘긴다 */
function renderApptbl(){ lqRenderList(); }

/* ============================================================================
   레벨테스트 분석 탭 — 지금 데이터로만 (비교군·백분위 없음). 미통과 = 불합격.
   ============================================================================ */
/* ---------- 레벨테스트 › 성적 입력 · 성적표 탭 (2026-12-11 운영자 요청) ----------
   예전엔 채점·성적표 버튼이 '응시자 상세'(예약 한 건을 펼쳐야 나오는 곳) 안에만 있어서, 하루 업무인
   "오늘 시험 본 학생 채점 → 성적표"를 하려면 학생마다 여러 번 눌러야 했다(버튼이 너무 많다는 지적).
   그래서 오늘 시험 보는 학생을 한 줄씩 보여주고 줄마다 버튼은 하나만 둔다
   (아직 채점 안 했으면 '채점 시작', 했으면 '성적표'). 채점·성적표 화면은 기존 것(openScoreTest/openScoreView)을 그대로 쓴다.
   시험을 안 본 예약(취소·노쇼·학부모만 참석)은 채점할 게 없어서 뺀다. */
function ltScoreRange(){
  const p=wonmuState.ltScorePeriod||'today', z=n=>String(n).padStart(2,'0'), f=d=>d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
  const t=new Date(), today=f(t);
  if(p==='week'){ const dow=(t.getDay()+6)%7; const mon=new Date(t.getFullYear(),t.getMonth(),t.getDate()-dow), sun=new Date(mon.getFullYear(),mon.getMonth(),mon.getDate()+6); return {from:f(mon),to:f(sun),today}; }
  if(p==='sem'){ const ym=semesterYM(state.semId); if(ym.length){ const a=ym[0], b=ym[ym.length-1]; return {from:a.ym+'-01',to:b.ym+'-31',today}; } }
  return {from:today,to:today,today};
}
function ltScoreList(){
  const R=ltScoreRange(), q=(wonmuState.ltScoreQ||'').trim().toLowerCase();
  return reservations.filter(r=>{
    if(!(session.role==='admin'||r.branch_id===session.branchId)) return false;
    if(r.status==='canceled'||r.status==='noshow'||r.status==='parent_only') return false;
    const d=String(r.reserved_date||'').slice(0,10); if(d<R.from||d>R.to) return false;
    if(q && !((r.student_name||'')+' '+(r.school||'')).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a,b)=> (String(a.reserved_date).slice(0,10)+String(a.reserved_time||'')).localeCompare(String(b.reserved_date).slice(0,10)+String(b.reserved_time||'')));
}
/* 성적 입력 목록의 시험지·Writing 드롭다운 (2026-12-14).
   예전엔 '채점 시작'을 누른 뒤 채점 화면 첫 장에서 시험지를 골랐다. 이제 목록에서 미리 고르고
   (채점 화면은 그 값을 받아 미리 채워 둔다 — leveltest/integration.js 의 ?exam= ?wtype=).
   시험지 목록은 leveltest/common.js 의 getExamOptionsByGrade 와 같은 규칙이다(고치면 양쪽). */
const LT_NEW_TEST_BRANCHES=['br_22jcktj','br_unjeong1','br_unjeong2','br_namdt','br_seosuwon','br_suwon','br_jangan'];   // leveltest/chess.js NEW_TEST_BRANCH_IDS 와 같아야 함
const LT_CHESS_EXAMS=['I1','D1','D2','D3','D4','L1','L2','L3','L4'];
const LT_WTYPE={1:'단어 쓰기',2:'문장 배열',3:'질문에 답하기',4:'문단 쓰기',5:'에세이 쓰기'};
const LT_WTYPE_OF={D1:1,D2:2,D3:2,D4:3,L1:3,L2:4,L3:4,L4:5};   // 시험지 → Writing 유형 (Writing Type1(D1) … Type5(L4) 파일 이름 기준)
/* 예전 시험지로 채점할 예약(2026-12-21 운영자) — 장안이 12/21 장성은을 예전 시험지로 시험 봐서 그 학생만 예전 버전으로 채점.
   여기 들어간 예약은 목록·입력 화면에서 '예전 시험지 분원'처럼 다루고, 채점 화면은 ?paper=v1 로 연다. 다 채점하면 빼도 된다. */
const LT_OLD_PAPER_RIDS=['e053b815-711e-4494-9ce7-b5704063e416'];
function ltPaperBr(r){ return r && LT_OLD_PAPER_RIDS.indexOf(r.id)<0 ? r.branch_id : ''; }
function ltExamOpts(grade,branchId){
  const g=gradeKey(grade), M=['M1(일반형)','M1(수능형)'], M2=['M2(일반형)','M2(수능형)'], M3=['M3(고1형)','M3(고2형)'];
  if(/^초[1-5]$/.test(g)){
    const l=['D1','D2','D3','D4','L1','L2','L3','L4'];
    if(LT_NEW_TEST_BRANCHES.indexOf(branchId)>=0) l.unshift('I1');
    if(g==='초5') l.push('E6','Voca & Translation');
    return l;
  }
  if(g==='초6') return ['E6','Voca & Translation'].concat(M);
  if(g==='중1') return M.concat(['Voca & Translation'],M2);
  if(g==='중2') return M2.concat(M3);
  if(g==='중3') return M3;
  return [];
}
/* 이전 시험지 = 새 시험지를 쓰는 분원인데 결과에 새 시험지 표시(dataVersion v2)가 없는 CHESS 결과.
   서수원은 2026-12-10 에 새 시험지로 바꿨고 그 전 결과는 전부 v1(또는 표시 없음)이라 여기에 걸린다.
   장안처럼 아직 옛 시험지를 쓰는 분원은 v1 이 '지금 시험지'라 걸리지 않는다. */
function ltIsOldPaper(r,res){
  return !!(res && res.report_type==='chess' && LT_NEW_TEST_BRANCHES.indexOf(ltPaperBr(r))>=0 && res.dv!=='v2');
}
/* 목록에서 고른 시험지·Writing 은 DB(lt_interview_drafts)에 바로 저장한다 — 창을 나갔다 다시 들어와도(채점 시작을 안 했어도) 그대로.
   예전엔 화면 변수에만 있어서 나가면 사라졌다. */
function ltDraft(rid){
  if(!ltDrafts[rid]){ const r=reservations.find(x=>x.id===rid); ltDrafts[rid]={reservation_id:rid,branch_id:r?r.branch_id:null,exam_key:'',wtype:null,interview:{speaking:{}}}; }
  const d=ltDrafts[rid]; if(!d.interview) d.interview={}; if(!d.interview.speaking) d.interview.speaking={}; if(!d.interview.answers) d.interview.answers={}; if(!d.interview.wgrades) d.interview.wgrades={}; if(!d.interview.vocab) d.interview.vocab={}; if(!d.interview.trans) d.interview.trans={};
  return d;
}
function ltPick(rid){ const d=ltDrafts[rid], ex=(d&&d.exam_key)||''; return {exam:ex, wtype:(d&&d.wtype)?String(d.wtype):(LT_WTYPE_OF[ex]?String(LT_WTYPE_OF[ex]):'')}; }   // 예전에 시험지만 고르고 유형을 안 고른 학생도 시험지대로 채워 보인다
let _ltDraftTimer={};
function ltDraftSave(rid){
  if(!ltDraftOk) return;
  clearTimeout(_ltDraftTimer[rid]);
  _ltDraftTimer[rid]=setTimeout(async()=>{
    const d=ltDraft(rid);
    const row={reservation_id:rid,branch_id:d.branch_id,exam_key:d.exam_key||null,wtype:d.wtype||null,interview:d.interview,updated_at:new Date().toISOString()};
    const { error }=await sb.from('lt_interview_drafts').upsert(row);
    if(error){ console.error('임시 저장 실패',error); toast('저장하지 못했어요. 다시 눌러 주세요','err'); }
  },200);
}
function ltPickSet(rid,k,v){
  const d=ltDraft(rid);
  /* 시험지를 고르면 Writing 유형을 자동으로 맞춘다(2026-12-22 운영자: D1=Type1 · D2,D3=Type2 · D4,L1=Type3 · L2,L3=Type4 · L4=Type5).
     예전엔 매번 손으로 골라야 해서 빠뜨리거나 틀리게 골랐다. 드롭다운은 그대로 둬서 바꿀 수는 있다. I1 은 표에 없어서 안 건드린다. */
  if(k==='exam'){ d.exam_key=v; if(LT_CHESS_EXAMS.indexOf(v)<0){ d.wtype=null; } else if(LT_WTYPE_OF[v]) d.wtype=LT_WTYPE_OF[v]; }
  else d.wtype=v?parseInt(v,10):null;
  ltDraftSave(rid); ltsRefresh();
}
function ltsRefresh(){
  const w=document.getElementById('ltsWrap'); if(!w) return;
  /* 입력 화면(data-m=e)에서 목록으로 돌아오거나 그 반대일 때는 통째로 바꾸고, 목록 안에서는 표만 바꾼다 */
  if(wonmuState.ltEntry || wonmuState.ltBulk || w.getAttribute('data-m')==='e') w.outerHTML=renderLtScore(); else { const m=document.getElementById('ltsMain'); if(m) m.innerHTML=ltScoreMain(); }
}
const LT_DOW=['일','월','화','수','목','금','토'];
function ltDateDow(d){ const x=new Date(d+'T00:00:00'); return isNaN(x)?'':LT_DOW[x.getDay()]; }
function ltScoreMain(){
  const R=ltScoreRange(), list=ltScoreList(), p=wonmuState.ltScorePeriod||'today', isAdmin=session.role==='admin';
  const stOf=r=>{ if(ltResults[r.id]) return 'done'; return String(r.reserved_date||'').slice(0,10)>R.today?'before':'wait'; };
  const nDone=list.filter(r=>stOf(r)==='done').length, nWait=list.filter(r=>stOf(r)==='wait').length, nBefore=list.filter(r=>stOf(r)==='before').length;
  const nOld=list.filter(r=>ltIsOldPaper(r,ltResults[r.id])).length;
  const brName=id=>{ const x=branchList().find(y=>y.id===id); return x?x.name:''; };
  const CAP=300, shown=list.slice(0,CAP);
  const rows=shown.map(r=>{
    const st=stOf(r), res=ltResults[r.id], d=String(r.reserved_date||'').slice(0,10), tm=String(r.reserved_time||'').slice(0,5);
    const when=`<span class="lts-d">${esc(d.slice(5).replace('-','/'))}(${ltDateDow(d)})</span><br>${esc(tm)}`;
    const old=st==='done' && ltIsOldPaper(r,res);
    let examCell, wCell, btn;
    if(st==='done'){
      /* 성적표가 나온 학생은 저장된 시험지 그대로(잠금). Writing 유형은 예전 저장에 안 남아서 모른다. */
      examCell=`<div class="lts-dd lk">${esc(res.exam_key||'-')}${res.report_type==='chess'?' · CHESS':res.report_type?' · ACE':''}</div>`;
      wCell=res.report_type==='chess'?(res.wt&&LT_WTYPE[res.wt]?'<div class="lts-dd lk">Type'+esc(res.wt)+' · '+esc(LT_WTYPE[res.wt])+'</div>':'<div class="lts-dd lk">기록 없음</div>'):'<div class="lts-dd na">해당 없음</div>';
      btn=`<button class="lts-bt" onclick="openScoreView('${res.id}')">성적표</button>`;
    }else{
      const opts=ltExamOpts(r.grade,ltPaperBr(r)), pk=ltPick(r.id), isC=LT_CHESS_EXAMS.indexOf(pk.exam)>=0 && LT_OLD_PAPER_RIDS.indexOf(r.id)<0;   // 예전 시험지 학생은 Writing 유형(새 시험지 것)이 없다
      examCell=`<select class="lts-dd" onchange="ltPickSet('${r.id}','exam',this.value)"><option value="">시험지 선택</option>${opts.map(o=>`<option value="${esc(o)}" ${pk.exam===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
      wCell=!pk.exam?'<div class="lts-dd na">시험지를 먼저 고르세요</div>'
        :isC?`<select class="lts-dd" onchange="ltPickSet('${r.id}','wtype',this.value)"><option value="">Writing 유형 선택</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${String(pk.wtype)===String(n)?'selected':''}>Type${n} · ${LT_WTYPE[n]}</option>`).join('')}</select>`
        :'<div class="lts-dd na">해당 없음</div>';
      const ready=st==='wait' && pk.exam && (!isC || pk.wtype);
      btn=st==='wait'?`<button class="lts-bt ${ready?'f':'off'}" ${ready?`onclick="ltStart('${r.id}')"`:'disabled'}>채점 시작</button>`:'';
    }
    /* 시험지·답지 캡슐(2026-12-17 운영자 요청) — 시험지가 정해진 줄에만 붙인다. 채점 끝난 줄은 저장된 시험지 기준,
       '이전 시험지'로 본 학생은 예전 PDF·예전 정답(분원을 안 넘겨 v1 로 열림). */
    { const ex=st==='done'?res.exam_key:ltPick(r.id).exam, v2=!old && LT_NEW_TEST_BRANCHES.indexOf(ltPaperBr(r))>=0;
      const wt=st==='done'?res.wt:ltPick(r.id).wtype;
      if(ex) examCell=`<div class="lts-pc">${examCell}${ltCapsHtml(ex,v2?r.branch_id:'',v2)}</div>`;
      if(wt && LT_WTYPE[wt] && (st==='done'?res.report_type==='chess':LT_CHESS_EXAMS.indexOf(ex)>=0)) wCell=`<div class="lts-pc">${wCell}${ltCapsHtml('Writing Type'+wt,'',true)}</div>`; }
    const hasSc=st==='done'&&res.total_score!=null&&res.total_score!=='';
    /* 점수 칸: 레벨은 굵게, 점수는 그 아래 작게. 아직 채점 전이면 줄 하나(—) */
    const sc=st==='done'&&(res.assigned_level||hasSc)?`<div class="lts-sc">${res.assigned_level?`<b>${esc(res.assigned_level)}</b>`:''}${hasSc?`<i>${esc(res.total_score)}점</i>`:''}</div>`:'<span class="lts-none">—</span>';
    return `<tr><td class="lts-t">${when}</td><td class="lts-nm"><span class="lts-n">${esc(r.student_name||'')}</span><span class="lts-g">${esc([r.grade,r.school].filter(Boolean).join(' · '))}</span>${old?'<span class="lts-old">이전 시험지</span>':''}</td>${isAdmin?`<td class="lts-b">${esc(brName(r.branch_id))}</td>`:''}<td class="lts-ec">${examCell}</td><td class="lts-ec">${wCell}</td><td class="lts-s">${sc}</td><td class="lts-a">${btn}</td></tr>`;
  }).join('');
  const label={today:'오늘',week:'이번 주',sem:'이번 학기'}[p], nc=isAdmin?7:6;
  return `<div class="lts-line">${label} 시험 <b>${list.length}명</b> · 채점 대기 <b>${nWait}명</b> · 채점 완료 <b>${nDone}명</b>${nBefore?` · 시험 전 <b>${nBefore}명</b>`:''}${nOld?` · 이전 시험지 <b>${nOld}명</b>`:''}</div>
    <div class="lts-box"><table class="lts-tb"><thead><tr><th style="width:84px">시간</th><th style="width:250px">학생</th>${isAdmin?'<th style="width:90px">분원</th>':''}<th style="width:300px">시험지</th><th style="width:310px">Writing</th><th style="width:96px">점수</th><th style="width:190px">성적표</th></tr></thead>
    <tbody>${rows||`<tr><td colspan="${nc}" class="lts-empty">${label} 시험 볼 학생이 없어요</td></tr>`}</tbody></table></div>
    ${list.length>CAP?`<div class="lts-more">${CAP}명까지만 보여요. 이름으로 찾으면 줄어요.</div>`:''}`;
}
function renderLtScore(){
  if(wonmuState.ltBulk) return ltBulkHtml();
  if(wonmuState.ltEntry && reservations.find(x=>x.id===wonmuState.ltEntry)) return ltEntryHtml();
  wonmuState.ltEntry=null;
  const p=wonmuState.ltScorePeriod||'today';
  return `<div class="lts-wrap" id="ltsWrap"><div class="lts-bar"><input id="ltsQ" class="lts-in" placeholder="이름 · 학교로 찾기" value="${esc(wonmuState.ltScoreQ||'')}" oninput="ltScoreFind(this.value)">
    <select class="lts-sel" onchange="ltScorePeriod(this.value)"><option value="today" ${p==='today'?'selected':''}>오늘</option><option value="week" ${p==='week'?'selected':''}>이번 주</option><option value="sem" ${p==='sem'?'selected':''}>이번 학기</option></select><button class="lts-bt" onclick="ltBkOpen()">일괄 입력</button></div>
    <div id="ltsMain">${ltScoreMain()}</div></div>`;
}
/* ---- 인터뷰 입력 화면 (이 화면 안에서 바로) ----
   [채점 시작] → 목록이 이 화면으로 바뀐다: 위에 같은 날 학생 이름표, 아래에 인터뷰 항목 A~D 버튼.
   누를 때마다 lt_interview_drafts 에 저장되므로 3칸만 하고 나가도 거기까지 남는다(점수가 아니라 임시 입력).
   항목은 CHESS 채점 화면(leveltest/chess.js buildChessRubricInputs)과 같다 — I1·D1 = L V C P / D2 = L V C P RF RC R / D3~L4 = L V C RF RC R.
   인터뷰에는 Writing 항목을 넣지 않는다(운영자). 지필·Writing·결과 단계는 아직 예전 채점 화면(leveltest)을 연다. */
const LT_IV={L:['Listening','청취력'],V:['Vocabulary','어휘력'],C:['Speaking - Complexity','회화 문장 수준'],P:['Phonics','파닉스'],RF:['Reading Fluency','유창성'],RC:['Reading - Complexity','문장 수준'],R:['Comprehension','이해력']};
function ltIvKeys(exam){ return (exam==='I1'||exam==='D1')?['L','V','C','P']:exam==='D2'?['L','V','C','P','RF','RC','R']:['L','V','C','RF','RC','R']; }
function ltStart(rid){
  const pk=ltPick(rid);
  if(LT_OLD_PAPER_RIDS.indexOf(rid)>=0){ openScoreTest(rid); return; }   // 예전 시험지 학생은 예전 채점 화면에서 처음부터 끝까지
  if(LT_CHESS_EXAMS.indexOf(pk.exam)>=0){ wonmuState.ltEntry=rid; wonmuState.ltStep='iv'; ltsRefresh(); window.scrollTo(0,0); }
  else if(ltIsAce(pk.exam)){ wonmuState.ltEntry=rid; wonmuState.ltStep='paper'; ltsRefresh(); window.scrollTo(0,0); }
  else openScoreTest(rid);
}
/* TEST 예약·조회의 '채점하기'는 새 성적 입력 화면으로 보낸다.
   예전엔 예약 수정 패널의 버튼이 옛 채점 화면(openScoreTest)을 바로 열어서, 같이 만든 '성적 입력 · 성적표' 화면을 건너뛰었다(2026-12-18 운영자 지적).
   CHESS 시험지를 골랐으면 바로 입력 화면, 아니면 성적 입력 목록에서 그 학생만 찾아 보여준다(시험지를 고르고 채점 시작). */
function ltGoScore(rid){
  const r=reservations.find(x=>x.id===rid); if(!r) return;
  if(ltResults[rid]){ openScoreView(ltResults[rid].id); return; }
  const pk=ltPick(rid);
  wonmuState.ltTab='score'; wonmuState.ltBulk=null;
  if(LT_CHESS_EXAMS.indexOf(pk.exam)>=0){ wonmuState.ltEntry=rid; wonmuState.ltStep='iv'; }
  else if(ltIsAce(pk.exam)){ wonmuState.ltEntry=rid; wonmuState.ltStep='paper'; }
  else { wonmuState.ltEntry=null; wonmuState.ltScorePeriod='sem'; wonmuState.ltScoreQ=r.student_name||''; toast('시험지를 고르고 채점 시작을 눌러 주세요'); }
  renderWonmuBody(); window.scrollTo(0,0);
}
function ltEntryBack(){ wonmuState.ltEntry=null; ltsRefresh(); }
function ltEntryPick(rid){
  const res=ltResults[rid]; if(res){ openScoreView(res.id); return; }
  wonmuState.ltEntry=rid; ltsRefresh();
}
function ltIvSet(rid,k,v){ const d=ltDraft(rid); d.interview.speaking[k]=v; ltDraftSave(rid); ltsRefresh(); }
/* 인터뷰 → 지필: 같은 화면에서 다음 단계로 */
function ltIvNext(rid){ ltStepGo('paper'); }
function ltStepGo(st){ wonmuState.ltStep=(st==='paper'||st==='wr'||st==='result'||st==='vt')?st:'iv'; if(st==='result') delete _ltRes[wonmuState.ltEntry]; ltsRefresh(); window.scrollTo(0,0); }
/* 지필 → Writing·결과: 이 두 단계는 아직 예전 채점 화면이라 거기로 넘긴다(인터뷰·지필 입력값은 그대로 채워서) */
function ltPaperNext(rid){
  const pk=ltPick(rid), d=ltDraft(rid), keys=ltIvKeys(pk.exam), sp=d.interview.speaking, miss=keys.filter(k=>!sp[k]);
  if(!pk.wtype){ toast('Writing 유형을 먼저 골라 주세요','err'); return; }
  if(miss.length && !confirm('입력하지 않은 인터뷰 '+miss.length+'칸('+miss.join(', ')+')은 A로 들어가요. 계속할까요?')) return;
  openScoreTest(rid);
}
/* ---- 지필 단계 ----
   정답표·주관식 표시·맞고 틀림 판정은 레벨테스트 채점 화면(leveltest/chess.js)의 함수를 그대로 쓴다
   (정답표를 여기에 따로 베끼면 시험지가 바뀔 때 어긋난다). 그 페이지를 숨은 iframe 으로 한 번만 열어 함수를 부른다.
   영역 이름·문항 범위는 chess.js 의 배점표(chessTrueScoreRows·getProfile)와 같은 값이라, 거기가 바뀌면 여기도 같이 고칠 것. */
let _ltChessF=null;
/* 시험지 PDF 주소 — leveltest/common.js openSelectedPaper() 의 표와 같아야 한다(새 시험지 분원은 _v2 파일). */
const LT_PAPER_ACE={'E6':'[JLS Academic Achievement Assessment] E6.pdf','M1(일반형)':'[JLS Academic Achievement Assessment] M.pdf','M2(일반형)':'[JLS Academic Achievement Assessment] M.pdf','M1,M2(일반형)':'[JLS Academic Achievement Assessment] M.pdf','M(일반형)':'[JLS Academic Achievement Assessment] M.pdf',
  'M1(수능형)':'ACE 신규모집 M1(고1수능) 문제지_중1.pdf','M2(수능형)':'ACE 신규모집 M2(고1수능) 문제지_중2.pdf','M3(고1형)':'ACE 신규모집 M3(고1수능) 문제지_중3.pdf','M3(고2형)':'ACE 신규모집 M3(고2수능) 문제지_중3.pdf','Voca & Translation':'[JLS Academic Achievement Assessment] Voca & Translation_0116.pdf'};
function ltPaperUrl(exam,v2){
  let m=String(exam||'').match(/^Writing Type(\d)$/); if(m) return 'leveltest/PDF/Writing_Type'+m[1]+'.pdf';
  if(LT_PAPER_ACE[exam]) return 'leveltest/PDF/'+LT_PAPER_ACE[exam];
  if(/^(I1|D[1-4]|L[1-4])$/.test(exam)){ if(exam==='I1'||v2) return 'leveltest/PDF/'+exam+'_v2.pdf'; return 'leveltest/PDF/'+exam+'.pdf'; }
  return '';
}
/* 답지는 채점 화면의 답지 팝업을 그대로 쓴다(leveltest ?answerFor= 직통 — 채점 정답과 같은 표라 어긋날 일이 없다). Writing 은 채점 기준 PDF. */
function ltAnswerUrl(exam,br){
  if(/^Writing Type/.test(exam)) return 'leveltest/PDF/Writing_AnswerKey.pdf';
  const t=exam==='M1,M2(일반형)'?'M1(일반형)':exam;
  return 'leveltest/index.html?answerFor='+encodeURIComponent(t)+(br?'&branch='+encodeURIComponent(br):'');
}
function ltCapsHtml(exam,br,v2){
  const pu=ltPaperUrl(exam,v2), au=ltAnswerUrl(exam,br);
  return `<span class="lts-caps">${pu?`<a class="lts-cap" href="${esc(encodeURI(pu))}" target="_blank" rel="noopener">시험지</a>`:''}<a class="lts-cap k" onclick="ltAnswerOpen('${esc(/^leveltest\/PDF/.test(au)?encodeURI(au):au)}')">답지</a></span>`;
}
/* 답지는 새 탭 말고 지금 화면 위에 띄운다(2026-12-17 운영자). CHESS·ACE 답지는 채점 화면 답지 팝업을 투명 iframe 으로
   (integration.js 가 팝업 말고는 숨기고, 닫기를 누르면 lt-answer-close 메시지를 보냄), Writing 채점 기준은 PDF 를 상자 안에. */
function ltAnswerOpen(url){
  ltAnswerClose();
  const pdf=/\.pdf$/i.test(url), ov=document.createElement('div');
  ov.id='ltAnsOv';
  ov.style.cssText='position:fixed;inset:0;z-index:10000;'+(pdf?'background:rgba(20,18,40,.45);display:flex;align-items:center;justify-content:center':'');
  ov.innerHTML=pdf
    ?`<div style="position:relative;width:min(1000px,92vw);height:90vh;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25)"><button onclick="ltAnswerClose()" style="position:absolute;right:14px;top:12px;z-index:1;border:0;background:#8a73e0;color:#fff;font-weight:700;border-radius:10px;padding:8px 16px;cursor:pointer">닫기</button><iframe src="${url}" style="width:100%;height:100%;border:0"></iframe></div>`
    :`<iframe src="${url}" allowtransparency="true" style="width:100%;height:100%;border:0;background:transparent"></iframe>`;
  if(pdf) ov.addEventListener('click',e=>{ if(e.target===ov) ltAnswerClose(); });
  document.body.appendChild(ov);
}
function ltAnswerClose(){ const o=document.getElementById('ltAnsOv'); if(o) o.remove(); }
window.addEventListener('message',e=>{ if(e.data&&e.data.type==='lt-answer-close') ltAnswerClose(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&document.getElementById('ltAnsOv')) ltAnswerClose(); });
function ltChessWin(){
  return new Promise((res,rej)=>{
    if(_ltChessF&&_ltChessF.contentWindow&&_ltChessF.contentWindow.chessAnswerKeyFor) return res(_ltChessF.contentWindow);
    if(!_ltChessF){ _ltChessF=document.createElement('iframe'); _ltChessF.style.cssText='position:fixed;left:-9999px;width:10px;height:10px;border:0'; _ltChessF.src='leveltest/index.html'; document.body.appendChild(_ltChessF); }
    let t=0; (function wait(){ const w=_ltChessF.contentWindow; if(w&&w.chessAnswerKeyFor&&w.getChessMeta) return res(w); if(++t>80) return rej(new Error('timeout')); setTimeout(wait,150); })();
  });
}
const LT_SEC_V2={
  I1:[['Phonics',1,15],['Vocabulary & Expression',16,27],['TPR',28,33]],
  D1:[['Phonics',1,16],['Voca & Expressions',17,33]],
  D2:[['Phonics',1,5],['Listening Comprehension',6,15],['Reading Comprehension',16,25],['Vocabulary in Context',26,33]],
  D3:[['Listening Comprehension',1,14],['Reading Comprehension',15,28],['Vocabulary in Context',29,33]],
  D4:[['Listening Comprehension',1,14],['Reading Comprehension',15,28],['Vocabulary in Context',29,30],['Grammar',31,33]],
  L:[['Listening Comprehension',1,12],['Reading Comprehension',13,24],['Vocabulary in Context',25,29],['Grammar',30,33]]
};
const LT_SEC_V1={
  D1:[['Phonics',1,16],['Voca & Expressions',17,33]],
  D2:[['Listening Comprehension',1,15],['Reading Comprehension',16,27],['Vocabulary in Context',28,33]],
  L:[['Listening Comprehension',1,15],['Reading Comprehension',16,33]]
};
function ltSecsOf(exam,v2,n){
  const T=v2?LT_SEC_V2:LT_SEC_V1, k=/^L/.test(exam)?'L':exam;
  return T[k]||[['답안',1,n]];
}
let _ltPaper={};
function ltPaperGet(rid,exam){
  const r=reservations.find(x=>x.id===rid), ck=(r?r.branch_id:'')+'|'+exam;
  if(_ltPaper[ck]) return _ltPaper[ck].info||null;
  _ltPaper[ck]={info:null};
  ltChessWin().then(w=>{
    w.__LT_ENTRY=Object.assign({},w.__LT_ENTRY||{},{branch:ltPaperBr(r)});
    const key=w.chessAnswerKeyFor(exam)||[], v2=exam==='I1'||w.isChessV2();
    const meta=w.getChessMeta(exam);
    _ltPaper[ck].info={ key:Array.from(key), alts:key.map((_,i)=>Array.from(w.chessAltFor(exam,i)||[])), subj:key.map((_,i)=>!!(v2&&w.chessIsSubjV2(exam,i))),
      secs:ltSecsOf(exam,v2,key.length), gram:meta.hasGrammar?10:0, match:(u,c,a)=>w.chessAnswerMatches(u,c,a) };
    if((wonmuState.ltEntry===rid && wonmuState.ltStep==='paper')||wonmuState.ltBulk) ltsRefresh();
  }).catch(()=>{ _ltPaper[ck]={info:null,fail:true}; if(wonmuState.ltEntry===rid||wonmuState.ltBulk) ltsRefresh(); });
  return null;
}
function ltAnsCls(info,i,val){
  const v=String(val||'').trim(); let c=info.subj[i]?'sj':'';
  if(v) c+=info.match(v,info.key[i],info.alts[i])?' ok':' no';
  return c.trim();
}
function ltPaperStat(rid,info){
  const a=ltDraft(rid).interview.answers; let f=0,ok=0;
  info.key.forEach((_,i)=>{ const v=a[i+1]; if(v!=null&&String(v).trim()!==''){ f++; if(info.match(String(v).trim(),info.key[i],info.alts[i])) ok++; } });
  return {f,ok,n:info.key.length};
}
function ltAnsStatTxt(rid,info){ const s=ltPaperStat(rid,info); return `입력한 만큼만 저장돼요 · ${s.f} / ${s.n}문항 입력됨 · 맞은 개수 ${s.ok}`; }
const _ltNorm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,'').replace(/[.,]/g,'');
function ltAnsFocus(id){ const e=document.getElementById(id); if(e){ e.focus(); e.select&&e.select(); } }
function ltAnsIn(rid,n,el){
  const pk=ltPick(rid), info=ltPaperGet(rid,pk.exam); if(!info) return;
  const d=ltDraft(rid); if(String(el.value).trim()==='') delete d.interview.answers[n]; else d.interview.answers[n]=el.value;
  ltDraftSave(rid);
  el.className=ltAnsCls(info,n-1,el.value);
  const t=document.getElementById('ltqCnt'); if(t) t.textContent=ltAnsStatTxt(rid,info);
  /* 정답 글자 수만큼 쳤으면 다음 칸으로. 주관식은 길이가 제각각이라 Enter 로 넘긴다 */
  if(!info.subj[n-1] && _ltNorm(el.value).length>=_ltNorm(info.key[n-1]).length) ltAnsFocus('ltq-'+(n+1));
}
function ltGrIn(rid,n,el){
  el.value=el.value.replace(/[^01]/g,'').slice(0,1);
  const d=ltDraft(rid); if(el.value==='') delete d.interview.answers['g'+n]; else d.interview.answers['g'+n]=el.value;
  ltDraftSave(rid); if(el.value!=='') ltAnsFocus('ltg-'+(n+1));
}
function ltAnsKey(ev,pre,n){
  const k=ev.key;
  if(k==='Enter'||k==='ArrowRight'||k==='ArrowDown'){ ev.preventDefault(); ltAnsFocus(pre+'-'+(n+1)); }
  else if(k==='ArrowLeft'||k==='ArrowUp'||(k==='Backspace'&&ev.target.value==='')){ ev.preventDefault(); ltAnsFocus(pre+'-'+(n-1)); }
}
/* ---- 결과 단계 ----
   지필·인터뷰·Writing 입력값으로 총점·배정 레벨을 계산한다. 계산은 채점 화면(leveltest/chess.js)의 함수를 그대로 쓴다
   (evaluateChessObjective·chessTrueScore·getChessLevel — 숨은 iframe). 저장은 integration.js 의 saveResult() 와 같은 열을
   level_test_results 에 쓰고(result_json 모양도 같아서 성적표가 그대로 그려진다), 예약을 '응시'로 바꾼다.
   새 시험지(v2) 분원만 이 화면이고, 예전 시험지 분원은 서술형 문법·Writing 모양이 달라서 예전 채점 화면으로 보낸다. */
const _ltRes={};
const LT_IV_MAP={L:'listening',V:'vocabulary',C:'complexity',P:'phonics',RF:'readFluency',RC:'readComplexity',R:'readComprehension'};
async function ltResCalc(rid){
  const r=reservations.find(x=>x.id===rid), pk=ltPick(rid), exam=pk.exam, d=ltDraft(rid), day=String(r.reserved_date||'').slice(0,10);
  const w=await ltChessWin();
  w.__LT_ENTRY=Object.assign({},w.__LT_ENTRY||{},{branch:ltPaperBr(r)});
  const v2=exam==='I1'||w.isChessV2();
  if(!v2) return {ok:false,old:true};
  const key=Array.from(w.chessAnswerKeyFor(exam)||[]);
  const ua=key.map((_,i)=>String(d.interview.answers[i+1]||'').trim());
  const clone=o=>JSON.parse(JSON.stringify(o));
  const objective=clone(w.evaluateChessObjective(exam,ua));
  const total=w.chessTrueScore(exam,objective.results) ?? objective.rate;
  const auto=w.getChessLevel(total,exam);
  const opts=Array.from(w.chessV2LevelOptions(auto));
  const sp=d.interview.speaking, keys=ltIvKeys(exam), speaking={}; let blank=0;
  Object.keys(LT_IV_MAP).forEach(k=>{ speaking[LT_IV_MAP[k]]=''; });
  keys.forEach(k=>{ if(!sp[k]) blank++; speaking[LT_IV_MAP[k]]=sp[k]||'A'; });
  let writing=null, wc=null;
  if(pk.wtype){
    const t=Number(pk.wtype), tp=w.eval('TYPE_PARTS'), cnt=(tp[t]||[]).length?tp[t].reduce((a,b)=>a+b,0):0;
    const gs=((d.interview.wgrades||{})[t]||[]).map(g=>g||''); while(gs.length<cnt) gs.push('');
    writing={type:t,grades:gs.slice(0,Math.max(cnt,gs.length))}; wc=clone(w.chessWritingCountsFromGrades(t,writing.grades));
  }
  const lvo=d.interview.lvo, level=(lvo&&lvo.auto===auto&&opts.indexOf(lvo.lv)>=0)?lvo.lv:auto;
  const areas=ltSecsOf(exam,true,key.length).map(s=>({n:s[0],ok:objective.results.filter(x=>x.no>=s[1]&&x.no<=s[2]&&x.correct).length,max:s[2]-s[1]+1}));
  const sess={memberCode:r.student_code||'',name:r.student_name||'',school:r.school||'',grade:r.grade||'',testDate:day,examName:exam,
    totalScore:total,assignedLevel:level,objective,grammar:{results:[],totalCorrect:0,totalCount:0,totalScore:0},rubrics:{speaking,writing},dataVersion:'v2'};
  const bands=ltBands((w.eval('CHESS_LEVEL_TABLE_V2')||{})[String(exam).toUpperCase()]);
  return {ok:true,total,auto,level,opts,objective,areas,blank,wc,wtype:pk.wtype,sess,bands,answered:ua.filter(Boolean).length,n:key.length,
    wrong:objective.results.filter(x=>!x.correct&&String(x.user||'').trim()!=='').map(x=>({no:x.no,user:x.user,answer:x.answer}))};
}
/* 레벨 구간 팝업(2026-12-22 남동탄 김유정 비엠님 요청, 대장이 시안 A 선택).
   레벨은 11/2 에 DSA1·DSA2 를 DSA 하나로 합쳐 보여주는데(chess.js CHESS_LEVEL_TABLE_V2 — 커트라인은 그대로),
   반을 정할 때 '같은 LSA 라도 1단계 쪽인지 2단계 쪽인지'를 표를 다시 열지 않고 보고 싶다고 해서,
   같은 이름이 두 번 나오는 구간을 1·2 로 다시 나눠 보여준다. 배정 레벨 값은 안 바꾼다(보여주기만). */
function ltBands(t){
  if(!Array.isArray(t)||!t.length) return null;
  const cnt={}; t.forEach(x=>{ cnt[x[1]]=(cnt[x[1]]||0)+1; }); const seen={};
  return t.map((x,i)=>{ seen[x[1]]=(seen[x[1]]||0)+1; return {lv:cnt[x[1]]>1?x[1]+seen[x[1]]:x[1], min:x[0], max:t[i+1]?t[i+1][0]-1:100}; });
}
function ltBandIdx(bands,s){ let k=0; bands.forEach((x,i)=>{ if(s>=x.min) k=i; }); return k; }
function ltBandPop(rid){
  const c=_ltRes[rid]; if(!c||!c.bands) return; ltBandClose();
  const B=c.bands, s=Number(c.total)||0, k=ltBandIdx(B,s), cur=B[k], nx=B[k+1], pv=B[k-1], W=x=>Math.max(0,(x.max-x.min+1))+'%';
  const tone=(x,i)=>i===k?'on':(x.lv==='미배정'?'n':(i<k?'a':'b'));
  const pos=Math.min(100,Math.max(0,s));
  const h=`<div class="lbp-bg" onclick="ltBandClose()"></div><div class="lbp" role="dialog">
    <div class="lbp-t">${esc(c.sess.examName)} 시험지 레벨 구간<a onclick="ltBandClose()">닫기</a></div>
    <div class="lbp-d">본사 배정기준표 커트라인 · 같은 레벨 안에서 1 / 2 단계로 나뉨</div>
    <div class="lbp-mk" style="left:${pos}%"><b>${esc(String(c.total))}점</b></div>
    <div class="lbp-bar">${B.map((x,i)=>`<div class="${tone(x,i)}" style="width:${W(x)}">${x.max-x.min>=7?esc(x.lv):''}</div>`).join('')}</div>
    <div class="lbp-ax"><span style="left:0;transform:none">0</span>${B.slice(1).map(x=>`<span style="left:${x.min}%">${x.min}</span>`).join('')}<span style="left:100%;transform:translateX(-100%)">100</span></div>
    <table class="lbp-tb">${B.map((x,i)=>`<tr class="${i===k?'on':''}"><td>${esc(x.lv)}${i===k?' · 지금':''}</td><td>${i===B.length-1?x.min+'점 ~':x.min+' ~ '+x.max+'점'}</td></tr>`).join('')}</table>
    <div class="lbp-gap">${nx?`<div>위 구간(${esc(nx.lv)})까지<b>${nx.min-s}점 모자람</b></div>`:'<div>가장 위 구간<b>위 구간 없음</b></div>'}${pv?`<div>아래 구간(${esc(pv.lv)}) 경계에서<b>${s-cur.min?(s-cur.min)+'점 위':'경계 점수 그대로'}</b></div>`:''}</div></div>`;
  const d=document.createElement('div'); d.id='ltBandPop'; d.innerHTML=h; document.body.appendChild(d);
}
function ltBandClose(){ const e=document.getElementById('ltBandPop'); if(e) e.remove(); }
document.addEventListener('keydown',e=>{ if(e.key==='Escape') ltBandClose(); });
function ltResLvl(rid,v){ const c=_ltRes[rid]; if(!c||!c.ok) return; c.level=v; c.sess.assignedLevel=v; const d=ltDraft(rid); d.interview.lvo={auto:c.auto,lv:v}; ltDraftSave(rid); const e=document.getElementById('ltrLv'); if(e) e.textContent=v; const s=document.getElementById('ltrAuto'); if(s) s.textContent=v===c.auto?'자동 배정됨':'직접 변경함 (자동: '+c.auto+')'; }
function ltResultHtml(rid,pk){
  let c=_ltRes[rid];
  if(!c){ _ltRes[rid]={pending:true}; ltResCalc(rid).then(o=>{ _ltRes[rid]=o; if(wonmuState.ltEntry===rid&&wonmuState.ltStep==='result') ltsRefresh(); }).catch(e=>{ console.error(e); _ltRes[rid]={ok:false,err:true}; if(wonmuState.ltEntry===rid) ltsRefresh(); }); return '<div class="lse-empty">계산 중…</div>'; }
  if(c.pending) return '<div class="lse-empty">계산 중…</div>';
  if(c.err) return '<div class="lse-empty">계산하지 못했어요. 새로고침 후 다시 열어 주세요</div>';
  if(c.old) return `<div class="lse-empty">이 분원은 예전 시험지라 결과 확인은 예전 채점 화면에서 해요<br><br><button class="lse-b p" onclick="ltPaperNext('${rid}')">예전 채점 화면 열기 ›</button></div>`;
  const d=ltDraft(rid), keys=ltIvKeys(pk.exam), sp=d.interview.speaking, wc=c.wc;
  const ab=k=>`<div class="lsr-ar"><span>${k} · ${esc(LT_IV[k][0])}</span><span class="lsr-ab">${['A','B','C','D'].map(v=>`<i class="${sp[k]===v?'on':''}">${v}</i>`).join('')}</span></div>`;
  return `<div class="lsr-kp">
    <div><small>총점</small><b>${c.total}<i>/ 100</i></b></div>
    <div class="lv"><small>배정 레벨 · <span id="ltrAuto">${c.level===c.auto?'자동 배정됨':'직접 변경함 (자동: '+esc(c.auto)+')'}</span></small><b id="ltrLv">${esc(c.level)}</b><br>
      <select class="lse-sel" onchange="ltResLvl('${rid}',this.value)">${c.opts.map(o=>`<option ${o===c.level?'selected':''}>${esc(o)}</option>`).join('')}</select>${c.bands?`<div class="lsr-sub"><span>세부 ${esc(c.bands[ltBandIdx(c.bands,Number(c.total)||0)].lv)}</span><a onclick="ltBandPop('${rid}')">레벨 구간 보기</a></div>`:''}</div>
    <div><small>객관식</small><b>${c.objective.totalCorrect}<i>/ ${c.n}</i></b></div>
    <div><small>Writing${c.wtype?' (Type'+c.wtype+')':''}</small>${wc&&wc.marked?`<b>A ${wc.A}<i>B ${wc.B} · C ${wc.C}</i></b>`:'<b style="color:#b9b6c8">미입력</b>'}</div></div>
  <div class="lsr-two">
    <div class="lsr-bx"><h4>영역별 맞은 문항 <a onclick="ltStepGo('paper')">지필 고치기 ›</a></h4>${c.areas.map(a=>`<div class="lsr-ar"><span>${esc(a.n)}</span><b>${a.ok} / ${a.max}</b></div>`).join('')}</div>
    <div class="lsr-bx"><h4>인터뷰 <a onclick="ltStepGo('iv')">고치기 ›</a></h4>${keys.map(ab).join('')}</div></div>
  <div class="lsr-bx"><h4>틀린 문항 ${c.wrong.length}개${c.n-c.answered?` <small style="font-weight:500;color:#9a97a8">· 입력 안 한 ${c.n-c.answered}문항은 따로 표시 안 함</small>`:''}</h4>
    <div class="lsr-wr">${c.wrong.length?c.wrong.map(x=>`<span>${x.no}번<em>내 답 ${esc(x.user)} · 정답 ${esc(x.answer)}</em></span>`).join(''):'<em style="color:#9a97a8;font-style:normal;font-size:13px">틀린 문항이 없어요</em>'}</div></div>`;
}
async function ltResSave(rid,quiet){
  const c=_ltRes[rid]; if(!c||!c.ok){ toast('계산이 끝나지 않았어요','err'); return false; }
  const r=reservations.find(x=>x.id===rid), ex=ltResults[rid], day=String(r.reserved_date||'').slice(0,10);
  if(!quiet && c.answered<c.n && !confirm('지필 답안을 '+(c.n-c.answered)+'문항 입력하지 않았어요. 빈 문항은 틀린 것으로 저장돼요. 저장할까요?')) return false;
  if(!quiet && c.blank && !confirm('입력하지 않은 인터뷰 '+c.blank+'칸은 A로 저장돼요. 저장할까요?')) return false;
  if(!quiet && ex && !confirm('이미 저장된 성적이 있어요. 지금 값으로 덮어쓸까요?')) return false;
  const sess=Object.assign({},c.sess,{assignedLevel:c.level});
  const row={reservation_id:rid,branch_id:r.branch_id,student_code:r.student_code||null,student_name:r.student_name||null,school:r.school||null,grade:r.grade||null,test_date:day,
    exam_key:c.sess.examName,exam_title:c.sess.examName,report_type:'chess',assigned_level:c.level,total_score:c.total,result_json:sess};
  try{
    const res=ex?await sb.from('level_test_results').update(row).eq('id',ex.id).select():await sb.from('level_test_results').insert(row).select();
    if(res.error) throw res.error;
    const id=ex?ex.id:(res.data&&res.data[0]&&res.data[0].id);
    const u=await sb.from('level_test_reservations').update({status:'attended',test_level:c.level,test_score:c.total}).eq('id',rid); if(u.error) throw u.error;
    if(quiet){ ltResults[rid]={id,reservation_id:rid,report_type:'chess',exam_key:c.sess.examName,assigned_level:c.level,total_score:c.total}; return true; }
    await ensureReservations();
    toast('결과가 저장됐어요 ✓');
    if(wonmuState.ltEntry===rid){ ltsRefresh(); }
    if(id) openScoreView(id);
    return true;
  }catch(e){ console.error(e); toast('저장 실패: '+(e.message||e),'err'); return false; }
}
/* ---- 일괄 입력 (설명회처럼 한꺼번에 시험 본 날) ----
   그날 시험 본 학생을 시험지별 표로 한 번에 입력한다(학생별 입력 화면과 같은 단계·같은 저장: lt_interview_drafts).
   인터뷰·Writing 칸은 '누를 때마다 빈칸→A→B→C(→D)' 로 바뀌고, 키보드 A·B·C·D 로도 바로 넣을 수 있다(넣으면 오른쪽 칸으로).
   지필은 번호를 치면 정답 초록·오답 분홍으로 칠해진다. 결과 탭의 `입력된 학생 모두 저장` 이 학생별 화면의 `결과 저장`과 같은 저장을 한꺼번에 한다. */
const LT_BK_STEPS=[['iv','인터뷰'],['paper','지필'],['wr','Writing'],['res','결과']];
function ltBkOpen(){ wonmuState.ltEntry=null; wonmuState.ltBulk={exam:null,sub:'iv'}; ltsRefresh(); window.scrollTo(0,0); }
function ltBkClose(){ wonmuState.ltBulk=null; ltsRefresh(); }
function ltBkExam(e){ wonmuState.ltBulk.exam=e; ltsRefresh(); }
function ltBkSub(s){ wonmuState.ltBulk.sub=s; if(s==='res') Object.keys(_ltRes).forEach(k=>delete _ltRes[k]); ltsRefresh(); }
function ltBkStudents(){
  const R=ltScoreRange();
  return ltScoreList().filter(r=>!ltResults[r.id] && String(r.reserved_date||'').slice(0,10)<=R.today);
}
function ltBkGroups(){
  const st=ltBkStudents(), g={none:[]};
  LT_CHESS_EXAMS.forEach(e=>g[e]=[]);
  st.forEach(r=>{ const e=ltPick(r.id).exam; if(!e) g.none.push(r); else if(g[e]) g[e].push(r); });
  return g;
}
const LT_BK_OPT={iv:['','A','B','C','D'],wr:['','A','B','C']};
function ltBkCell(rid,m,k,v){ return `<td><u class="lbc ${v}" tabindex="0" data-f="1" data-m="${m}" data-r="${rid}" data-k="${k}" onclick="ltBkClick(this)" oncontextmenu="return ltBkClr(event,this)" onkeydown="ltBkKey(event,this)">${v}</u></td>`; }
function ltBkApply(el,v){
  const rid=el.dataset.r, m=el.dataset.m, d=ltDraft(rid);
  if(m==='iv'){ if(v) d.interview.speaking[el.dataset.k]=v; else delete d.interview.speaking[el.dataset.k]; }
  else { const t=parseInt(ltPick(rid).wtype,10); ltWrGrades(rid,t)[+el.dataset.k]=v; }
  el.className='lbc '+v; el.textContent=v; ltDraftSave(rid); ltBkRowTxt(rid,m);
}
function ltBkRowTxt(rid,m){
  const e=document.getElementById('lbn-'+rid); if(!e) return; const pk=ltPick(rid);
  if(m==='iv'){ const ks=ltIvKeys(pk.exam), sp=ltDraft(rid).interview.speaking; e.textContent=ks.filter(k=>sp[k]).length+' / '+ks.length; }
  else if(m==='wr'){ const t=parseInt(pk.wtype,10), a=ltWrGrades(rid,t), c={A:0,B:0,C:0}; a.forEach(v=>{ if(c[v]!=null) c[v]++; }); e.textContent=(c.A+c.B+c.C)?`A ${c.A} · B ${c.B} · C ${c.C}`:'—'; }
  else if(m==='paper'){ const inf=ltPaperGet(rid,pk.exam); if(inf){ const s=ltPaperStat(rid,inf); e.innerHTML=`${s.f} / ${s.n}<b>${s.ok}</b>`; } }
}
function ltBkClick(el){ const o=LT_BK_OPT[el.dataset.m], i=o.indexOf(el.textContent.trim()); ltBkApply(el,o[(i+1)%o.length]); }
function ltBkClr(ev,el){ ev.preventDefault(); ltBkApply(el,''); return false; }
function ltBkMove(el,dx,dy){
  const tr=el.closest('tr'); let t=null;
  if(dx){ const f=Array.from(tr.querySelectorAll('[data-f]')), i=f.indexOf(el)+dx; t=f[i]; }
  else { let r=tr; do{ r=dy>0?r.nextElementSibling:r.previousElementSibling; }while(r&&!r.querySelector('[data-f]')); if(r){ const f=Array.from(tr.querySelectorAll('[data-f]')), i=f.indexOf(el); t=r.querySelectorAll('[data-f]')[i]||null; } }
  if(t){ t.focus(); if(t.select) t.select(); }
}
function ltBkKey(ev,el){
  const k=ev.key, o=LT_BK_OPT[el.dataset.m];
  if(/^[a-dA-D]$/.test(k)){ const v=k.toUpperCase(); if(o.indexOf(v)>=0){ ev.preventDefault(); ltBkApply(el,v); ltBkMove(el,1,0); } }
  else if(k==='Backspace'||k==='Delete'){ ev.preventDefault(); ltBkApply(el,''); }
  else if(k==='ArrowRight'){ ev.preventDefault(); ltBkMove(el,1,0); } else if(k==='ArrowLeft'){ ev.preventDefault(); ltBkMove(el,-1,0); }
  else if(k==='ArrowDown'){ ev.preventDefault(); ltBkMove(el,0,1); } else if(k==='ArrowUp'){ ev.preventDefault(); ltBkMove(el,0,-1); }
  else if(k===' '||k==='Enter'){ ev.preventDefault(); ltBkClick(el); }
}
/* 지필 칸: 객관식은 정답 글자 수만큼 치면 다음 칸, 주관식은 Enter */
function ltBkAns(rid,n,el){
  const pk=ltPick(rid), info=ltPaperGet(rid,pk.exam); if(!info) return;
  const d=ltDraft(rid); if(String(el.value).trim()==='') delete d.interview.answers[n]; else d.interview.answers[n]=el.value;
  ltDraftSave(rid); el.className=('lbk-i '+ltAnsCls(info,n-1,el.value)).trim(); ltBkRowTxt(rid,'paper');
  if(!info.subj[n-1] && el.value && _ltNorm(el.value).length>=_ltNorm(info.key[n-1]).length) ltBkMove(el,1,0);
}
function ltBkAnsKey(ev,el){
  const k=ev.key;
  if(k==='Enter'||k==='ArrowRight'){ ev.preventDefault(); ltBkMove(el,1,0); } else if(k==='ArrowLeft'||(k==='Backspace'&&el.value==='')){ ev.preventDefault(); ltBkMove(el,-1,0); }
  else if(k==='ArrowDown'){ ev.preventDefault(); ltBkMove(el,0,1); } else if(k==='ArrowUp'){ ev.preventDefault(); ltBkMove(el,0,-1); }
}
function ltBkName(r){ return `<td class="lbk-n"><b>${esc(r.student_name||'')}</b><small>${esc([r.grade,r.school].filter(Boolean).join(' · '))}</small></td>`; }
function ltBulkHtml(){
  const B=wonmuState.ltBulk, g=ltBkGroups();
  const order=LT_CHESS_EXAMS.filter(e=>g[e].length);
  if(g.none.length) order.push('none');
  if(!B.exam||order.indexOf(B.exam)<0) B.exam=order[0]||null;
  const tabs=order.map(e=>`<b class="${B.exam===e?'on':''}" onclick="ltBkExam('${e}')">${e==='none'?'시험지 미선택':e} <small>${g[e].length}</small></b>`).join('');
  const subs=LT_BK_STEPS.map(s=>`<i class="${B.sub===s[0]?'on':''}" onclick="ltBkSub('${s[0]}')">${s[1]}</i>`).join('');
  const rows=B.exam?g[B.exam]:[];
  let body='', foot='';
  if(!B.exam){
    /* 학생이 없는 이유를 같이 알려 준다 — '오늘 입력할 학생이 없어요'만 떠서 고장인 줄 알았다(2026-12-17 서수원: 남은 학생이 전부 시험 전·ACE). */
    const R=ltScoreRange(), left=ltScoreList().filter(r=>!ltResults[r.id]);
    const fut=left.filter(r=>String(r.reserved_date||'').slice(0,10)>R.today).length;
    const ace=left.filter(r=>String(r.reserved_date||'').slice(0,10)<=R.today).length;
    const why=[fut?`아직 시험 전 ${fut}명`:'', ace?`ACE·기타 시험지 ${ace}명 (학생별로 채점)`:''].filter(Boolean).join(' · ');
    body=`<div class="lse-empty">일괄 입력할 학생이 없어요<br><small style="color:#9a96ad">일괄 입력은 시험 본 날이 지났고 아직 채점 안 한 CHESS 학생만 나와요${why?'<br>남은 학생: '+why:''}</small></div>`;
  }
  else if(B.exam==='none') body=`<div class="lbk-note">시험지를 고르면 그 시험지 탭으로 옮겨져요</div><table class="lbk-tb"><tbody>${rows.map(r=>`<tr data-rid="${r.id}">${ltBkName(r)}<td><select class="lse-sel" onchange="ltPickSet('${r.id}','exam',this.value)"><option value="">시험지 선택</option>${ltExamOpts(r.grade,ltPaperBr(r)).map(o=>`<option>${esc(o)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
  else if(B.sub==='iv') body=ltBkIv(B.exam,rows);
  else if(B.sub==='paper') body=ltBkPaper(B.exam,rows);
  else if(B.sub==='wr') body=ltBkWr(B.exam,rows);
  else body=ltBkRes(B.exam,rows);
  const nx={iv:'paper',paper:'wr',wr:'res'}[B.sub], pv={paper:'iv',wr:'paper',res:'wr'}[B.sub];
  foot=B.exam&&B.exam!=='none'?`<div class="lse-foot"><span class="lse-t">${B.sub==='res'?'저장하면 응시자 명단에 점수와 레벨이 올라가요':'누르는 즉시 저장돼요'}</span>${pv?`<button class="lse-b" onclick="ltBkSub('${pv}')">‹ ${LT_BK_STEPS.find(s=>s[0]===pv)[1]}</button>`:''}${nx?`<button class="lse-b p" onclick="ltBkSub('${nx}')">${LT_BK_STEPS.find(s=>s[0]===nx)[1]} ›</button>`:'<button class="lse-b p" onclick="ltBkSaveAll()">입력된 학생 모두 저장</button>'}</div>`:'';
  return `<div class="lts-wrap" id="ltsWrap" data-m="e"><div class="lse-chips"><span class="lse-back" onclick="ltBkClose()">‹ 목록</span><b style="font-size:15px;margin-left:6px">일괄 입력</b>${B.exam&&B.exam!=='none'?`<span style="margin-left:auto;display:flex;gap:8px"><button class="lts-bt" onclick="ltBkXlsxTpl()">엑셀 양식 받기</button><button class="lts-bt" onclick="ltBkXlsxPick()">엑셀 올리기</button></span>`:''}</div>
    ${ltDraftOk?'':'<div class="lse-warn">임시 저장 표가 없어서 입력한 내용이 저장되지 않아요.</div>'}
    <div class="lse-card"><div class="lbk-tabs">${tabs||'<span class="lse-t">학생 없음</span>'}</div>${B.exam&&B.exam!=='none'?`<div class="lbk-sub">${subs}</div>`:''}${body}${foot}</div></div>`;
}
/* ---- 일괄 입력 엑셀 ----
   현재 시험지 탭의 학생을 한 장짜리 양식(인터뷰·지필 답안·Writing 유형과 A/B/C)으로 받고, 채워서 올리면 화면 표에 입력한 것과 같이 들어간다.
   · 학생은 첫 칸 '예약번호'(숨김)로 찾고, 없거나 틀리면 이름으로 찾는다(같은 이름이 둘이면 건너뜀).
   · 빈칸은 '안 바꿈'이다(비운다고 이미 입력한 값이 지워지지 않는다). 지울 땐 화면에서.
   · 화면 표와 같은 저장(lt_interview_drafts)이라 올린 뒤 표에서 이어서 고칠 수 있다. */
function ltBkXlsxTpl(tries){
  if(typeof XLSX==='undefined'){ toast('엑셀 도구를 아직 못 불러왔어요. 잠시 뒤 다시 눌러 주세요','err'); return; }
  const G=ltBkGroups(), exams=LT_CHESS_EXAMS.filter(e=>G[e].length); if(!exams.length){ toast('양식에 넣을 학생이 없어요','err'); return; }
  const wb=XLSX.utils.book_new(); let wait=false;
  exams.forEach(exam=>{
    const rows=G[exam], info=ltPaperGet(rows[0].id,exam); if(!info){ wait=true; return; }
    const ks=ltIvKeys(exam), n=info.key.length, NW=15;
    const head=['예약번호','이름','학교','학년'].concat(ks.map(k=>'인터뷰 '+k),Array.from({length:n},(_,i)=>'문항 '+(i+1)),['Writing 유형(1~5)'],Array.from({length:NW},(_,i)=>'Writing '+(i+1)));
    const data=rows.map(r=>{ const d=ltDraft(r.id).interview, t=parseInt(ltPick(r.id).wtype,10)||'', w=t?(d.wgrades[t]||[]):[];
      return [r.id,r.student_name||'',r.school||'',r.grade||''].concat(ks.map(k=>d.speaking[k]||''),Array.from({length:n},(_,i)=>d.answers[i+1]==null?'':d.answers[i+1]),[t],Array.from({length:NW},(_,i)=>w[i]||'')); });
    const ws=XLSX.utils.aoa_to_sheet([head].concat(data));
    ws['!cols']=[{hidden:true},{wch:10},{wch:12},{wch:8}].concat(ks.map(()=>({wch:8})),Array.from({length:n},()=>({wch:6})),[{wch:16}],Array.from({length:NW},()=>({wch:6})));
    ws['!freeze']={xSplit:4,ySplit:1}; XLSX.utils.book_append_sheet(wb,ws,exam); });
  if(wait){ if((tries||0)>=12){ toast('정답표를 불러오지 못했어요. 새로고침 후 다시 눌러 주세요','err'); return; } if(!tries) toast('정답표를 불러오는 중이에요…'); setTimeout(()=>ltBkXlsxTpl((tries||0)+1),700); return; }
  const t=new Date(), z=x=>String(x).padStart(2,'0');
  XLSX.writeFile(wb,'레벨테스트_일괄입력_'+t.getFullYear()+z(t.getMonth()+1)+z(t.getDate())+'.xlsx');
}
function ltBkXlsxPick(){ const f=document.getElementById('ltBkFile'); if(!f){ const x=document.createElement('input'); x.type='file'; x.id='ltBkFile'; x.accept='.xlsx,.xls'; x.style.display='none'; x.onchange=()=>ltBkXlsxUp(x); document.body.appendChild(x); x.click(); } else f.click(); }
async function ltBkXlsxUp(inp){
  const file=inp.files&&inp.files[0]; inp.value=''; if(!file) return;
  if(typeof XLSX==='undefined'){ toast('엑셀 도구를 아직 못 불러왔어요','err'); return; }
  let wb; try{ wb=XLSX.read(await file.arrayBuffer(),{type:'array'}); }catch(e){ toast('엑셀을 읽지 못했어요','err'); return; }
  const G=ltBkGroups(); let ok=0, sheets=0; const miss=[], amb=[], bad=[], unk=[];
  for(const sn of wb.SheetNames){
    const exam=String(sn).trim().toUpperCase(), rows=G[exam]; if(!rows){ unk.push(sn); continue; }
    const info=rows.length?ltPaperGet(rows[0].id,exam):null; if(!info){ toast('정답표를 불러오는 중이에요. 잠시 뒤 다시 올려 주세요','err'); return; }
    const aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true}); if(!aoa.length) continue; sheets++;
    const head=aoa[0].map(h=>String(h).trim()), col={iv:{},q:{},w:{},wt:-1,id:-1,nm:-1};
    head.forEach((h,i)=>{ let m;
      if(h==='예약번호') col.id=i; else if(h==='이름') col.nm=i;
      else if(m=h.match(/^인터뷰\s*(\w+)$/)) col.iv[m[1]]=i;
      else if(m=h.match(/^문항\s*(\d+)$/)) col.q[+m[1]]=i;
      else if(/^Writing\s*유형/.test(h)) col.wt=i;
      else if(m=h.match(/^Writing\s*(\d+)$/)) col.w[+m[1]]=i; });
    if(col.nm<0&&col.id<0){ unk.push(sn); continue; }
    const ks=ltIvKeys(exam), byId={}; rows.forEach(r=>byId[r.id]=r);
    const byNm={}; rows.forEach(r=>{ const k=String(r.student_name||'').replace(/\s/g,''); (byNm[k]=byNm[k]||[]).push(r); });
    aoa.slice(1).forEach(row=>{
      const id=col.id>=0?String(row[col.id]||'').trim():'', nm=col.nm>=0?String(row[col.nm]||'').replace(/\s/g,''):'';
      if(!id&&!nm) return;
      let r=byId[id]; if(!r&&nm){ const c=byNm[nm]||[]; if(c.length===1) r=c[0]; else if(c.length>1){ amb.push(nm); return; } }
      if(!r){ miss.push(String(row[col.nm]||id)); return; }
      const d=ltDraft(r.id).interview;
      ks.forEach(k=>{ if(col.iv[k]==null) return; const v=String(row[col.iv[k]]||'').trim().toUpperCase(); if(!v) return; if('ABCD'.indexOf(v)<0||v.length!==1){ bad.push(r.student_name+' 인터뷰 '+k+'='+v); return; } d.speaking[k]=v; });
      for(let q=1;q<=info.key.length;q++){ if(col.q[q]==null) continue; const v=String(row[col.q[q]]==null?'':row[col.q[q]]).trim(); if(v!=='') d.answers[q]=v; }
      let t=0; if(col.wt>=0){ const m=String(row[col.wt]||'').match(/[1-5]/); if(m) t=+m[0]; }
      if(t){ ltDraft(r.id).wtype=t; }
      const wt=t||parseInt(ltPick(r.id).wtype,10);
      if(wt){ const arr=ltWrGrades(r.id,wt); Object.keys(col.w).forEach(i=>{ const v=String(row[col.w[i]]||'').trim().toUpperCase(); if(!v) return; if('ABC'.indexOf(v)<0||v.length!==1){ bad.push(r.student_name+' Writing '+i+'='+v); return; } arr[i-1]=v; }); }
      ltDraftSave(r.id); ok++; });
  }
  if(!sheets&&!ok){ toast('양식이 달라요. 화면의 `엑셀 양식 받기` 파일을 써 주세요','err'); return; }
  ltsRefresh();
  toast(ok+'명 반영했어요'+(unk.length?' · 읽지 않은 시트 '+unk.join(', '):'')+(miss.length?' · 못 찾은 학생 '+miss.length+'명('+miss.slice(0,3).join(', ')+')':'')+(amb.length?' · 동명이인 건너뜀 '+amb.join(', '):'')+(bad.length?' · 인식 못한 칸 '+bad.length+'개('+bad.slice(0,2).join(', ')+')':''), (miss.length||amb.length||bad.length)?'err':undefined);
}
function ltBkIv(exam,rows){
  const ks=ltIvKeys(exam);
  let h=`<div class="lbk-w"><table class="lbk-tb"><thead><tr><th></th>${ks.map(k=>`<th>${k}<small>${esc(LT_IV[k][0])}</small></th>`).join('')}<th>입력</th></tr></thead><tbody>`;
  rows.forEach(r=>{ const sp=ltDraft(r.id).interview.speaking; h+=`<tr data-rid="${r.id}">${ltBkName(r)}${ks.map(k=>ltBkCell(r.id,'iv',k,sp[k]||'')).join('')}<td class="lbk-s" id="lbn-${r.id}">${ks.filter(k=>sp[k]).length} / ${ks.length}</td></tr>`; });
  return h+'</tbody></table></div>'+ltBkLegend(true);
}
function ltBkLegend(d){ return `<div class="lbk-lg">칸을 누를 때마다 빈칸 → A → B → C${d?' → D':''} → 빈칸 · 키보드 ${d?'A B C D':'A B C'} 로 바로 입력 · 오른쪽 클릭 = 지우기 · 방향키로 이동</div>`; }
function ltBkPaper(exam,rows){
  const info=ltPaperGet(rows[0].id,exam);
  if(!info) return '<div class="lse-empty">정답표를 불러오는 중이에요…</div>';
  if(info.gram) return '<div class="lse-empty">서술형 문법이 있는 시험지는 학생별 입력 화면에서 입력해 주세요</div>';
  const n=info.key.length;
  let h1='<th></th>', h2='<th></th>';
  info.secs.forEach(([t,s,e])=>{ e=Math.min(e,n); h1+=`<th class="lbk-sec" colspan="${e-s+1}">${esc(t)}</th>`; for(let q=s;q<=e;q++) h2+=`<th class="${q===s?'lbk-b0':''}">${q}</th>`; });
  h1+='<th></th>'; h2+='<th>입력 · 맞은</th>';
  let h=`<div class="lbk-w"><table class="lbk-tb lbk-p"><thead><tr>${h1}</tr><tr>${h2}</tr></thead><tbody>`;
  rows.forEach(r=>{ const a=ltDraft(r.id).interview.answers, inf=ltPaperGet(r.id,exam)||info; h+=`<tr data-rid="${r.id}">${ltBkName(r)}`;
    for(let q=1;q<=n;q++) h+=`<td><input class="lbk-i ${ltAnsCls(inf,q-1,a[q])}" data-f="1" value="${esc(a[q]==null?'':a[q])}" autocomplete="off" onfocus="this.select()" oninput="ltBkAns('${r.id}',${q},this)" onkeydown="ltBkAnsKey(event,this)"></td>`;
    const s=ltPaperStat(r.id,inf); h+=`<td class="lbk-s" id="lbn-${r.id}">${s.f} / ${s.n}<b>${s.ok}</b></td></tr>`; });
  return h+'</tbody></table></div><div class="lbk-lg">정답 글자를 치면 정답은 초록 · 오답은 분홍 · 주관식(노란 테두리)은 맞으면 1 / 틀리면 0 · Enter·방향키로 이동</div>';
}
function ltBkWr(exam,rows){
  const D=ltWrData(rows[0].id);
  if(!D) return '<div class="lse-empty">Writing 자료를 불러오는 중이에요…</div>';
  if(D.fail) return '<div class="lse-empty">Writing 자료를 불러오지 못했어요. 새로고침해 주세요</div>';
  const cnt=t=>t?D.TP[t].reduce((a,b)=>a+b,0):0, mx=Math.max(1,...rows.map(r=>cnt(parseInt(ltPick(r.id).wtype,10))));
  let h=`<div class="lbk-w"><table class="lbk-tb"><thead><tr><th></th><th>유형</th>${Array.from({length:mx},(_,i)=>`<th>${i+1}</th>`).join('')}<th>A · B · C</th></tr></thead><tbody>`;
  rows.forEach(r=>{ const pk=ltPick(r.id), t=parseInt(pk.wtype,10)||0, n=cnt(t), a=t?ltWrGrades(r.id,t):[], c={A:0,B:0,C:0}; a.forEach(v=>{ if(c[v]!=null) c[v]++; });
    h+=`<tr data-rid="${r.id}">${ltBkName(r)}<td><select class="lse-sel" onchange="ltPickSet('${r.id}','wtype',this.value)"><option value="">유형 선택</option>${[1,2,3,4,5].map(x=>`<option value="${x}" ${t===x?'selected':''}>Type${x}</option>`).join('')}</select></td>`;
    for(let i=0;i<mx;i++) h+=(t&&i<n)?ltBkCell(r.id,'wr',i,a[i]||''):'<td><u class="lbc x"></u></td>';
    h+=`<td class="lbk-s" id="lbn-${r.id}">${(c.A+c.B+c.C)?`A ${c.A} · B ${c.B} · C ${c.C}`:'—'}</td></tr>`; });
  return h+'</tbody></table></div>'+ltBkLegend(false)+'<div class="lbk-lg" style="margin-top:4px">유형마다 문항 수가 달라요 · 빗금 칸은 없는 문항 · 유형은 목록에서 고른 값이 미리 들어와요</div>';
}
function ltBkRes(exam,rows){
  const need=rows.filter(r=>!_ltRes[r.id]);
  if(need.length){ need.forEach(r=>{ _ltRes[r.id]={pending:true}; ltResCalc(r.id).then(o=>{ _ltRes[r.id]=o; }).catch(()=>{ _ltRes[r.id]={ok:false,err:true}; }).then(()=>{ if(wonmuState.ltBulk&&rows.every(x=>_ltRes[x.id]&&!_ltRes[x.id].pending)) ltsRefresh(); }); }); return '<div class="lse-empty">계산 중…</div>'; }
  if(rows.some(r=>_ltRes[r.id].pending)) return '<div class="lse-empty">계산 중…</div>';
  let h='<div class="lbk-w"><table class="lbk-tb"><thead><tr><th></th><th>총점</th><th>배정 레벨</th><th>객관식</th><th>Writing</th><th>상태</th></tr></thead><tbody>';
  rows.forEach(r=>{ const c=_ltRes[r.id];
    if(!c.ok){ h+=`<tr data-rid="${r.id}">${ltBkName(r)}<td colspan="5" class="lbk-s">${c.old?'예전 시험지 분원 — 학생별 화면에서 입력':'계산하지 못했어요'}</td></tr>`; return; }
    const empty=c.answered===0, wc=c.wc;
    h+=`<tr data-rid="${r.id}">${ltBkName(r)}<td class="lbk-s"><b style="font-size:16px;color:#2b2740">${empty?'—':c.total}</b></td><td class="lbk-s">${empty?'—':`<select class="lse-sel" onchange="ltResLvl('${r.id}',this.value)">${c.opts.map(o=>`<option ${o===c.level?'selected':''}>${esc(o)}</option>`).join('')}</select>`}</td><td class="lbk-s">${c.objective.totalCorrect} / ${c.n}</td><td class="lbk-s">${wc&&wc.marked?`A ${wc.A} · B ${wc.B} · C ${wc.C}`:'미입력'}</td><td class="lbk-s" style="color:${empty?'#b9b6c8':'#2c7a4b'};font-weight:700">${empty?'지필 미입력 — 저장 안 함':'저장 대기'}</td></tr>`; });
  return h+'</tbody></table></div>';
}
async function ltBkSaveAll(){
  const B=wonmuState.ltBulk, rows=ltBkGroups()[B.exam]||[], ok=rows.filter(r=>_ltRes[r.id]&&_ltRes[r.id].ok&&_ltRes[r.id].answered>0);
  if(!ok.length){ toast('저장할 학생이 없어요 (지필 답안을 입력한 학생만 저장해요)','err'); return; }
  const skip=rows.length-ok.length, blank=ok.filter(r=>_ltRes[r.id].blank).length;
  if(!confirm(ok.length+'명의 결과를 저장할까요?'+(skip?`\n지필 미입력 ${skip}명은 저장하지 않아요.`:'')+(blank?`\n인터뷰를 비운 칸은 A로 저장돼요 (${blank}명).`:''))) return;
  let n=0, fail=0;
  for(const r of ok){ if(await ltResSave(r.id,true)) n++; else fail++; }
  await ensureReservations(); Object.keys(_ltRes).forEach(k=>delete _ltRes[k]);
  toast(n+'명 저장됐어요 ✓'+(fail?` · ${fail}명 실패`:''), fail?'err':undefined);
  ltsRefresh();
}
/* ---- Writing 단계 ----
   유형(Type1~5)별 파트·문항·A/B/C 기준은 chess.js 의 WRITING_DATA·TYPE_PARTS·TYPE_TITLE 을 그대로 가져다 쓴다(숨은 iframe).
   문항마다 A/B/C 를 누르면 lt_interview_drafts.interview.wgrades 에 {유형:[A,B,…]} 로 바로 저장한다.
   Type5 는 문항이 아니라 관점 4개라 chess.js 와 같은 방식(parts 의 items)으로 그대로 보여 준다. */
let _ltWr=null;
function ltWrData(rid){
  if(_ltWr) return _ltWr;
  ltChessWin().then(w=>{ _ltWr=w.eval('({WD:WRITING_DATA,TP:TYPE_PARTS,TT:TYPE_TITLE})'); if((wonmuState.ltEntry===rid&&wonmuState.ltStep==='wr')||wonmuState.ltBulk) ltsRefresh(); }).catch(()=>{ _ltWr={fail:true}; ltsRefresh(); });
  return null;
}
function ltWrGrades(rid,t){ const g=ltDraft(rid).interview.wgrades; return g[t]||(g[t]=[]); }
function ltWrPick(rid,t,i,g){
  const arr=ltWrGrades(rid,t); arr[i]=(arr[i]===g)?'':g; ltDraftSave(rid);
  const row=document.getElementById('ltw-'+i); if(row) row.querySelectorAll('u').forEach(u=>{ u.className=(u.textContent===arr[i]?u.textContent:''); });
  const c=document.getElementById('ltwCnt'); if(c) c.textContent=ltWrStatTxt(rid,ltPick(rid));
}
function ltWrStatTxt(rid,pk){
  const t=parseInt(pk.wtype,10); if(!t||!_ltWr||_ltWr.fail) return '입력한 만큼만 저장돼요';
  const a=ltWrGrades(rid,t), n=_ltWr.TP[t].reduce((x,y)=>x+y,0)||a.length, cnt={A:0,B:0,C:0};
  a.forEach(v=>{ if(cnt[v]!=null) cnt[v]++; });
  return `A ${cnt.A} · B ${cnt.B} · C ${cnt.C} · ${cnt.A+cnt.B+cnt.C} / ${n}문항 입력됨 · 입력한 만큼만 저장돼요`;
}
function ltWritingHtml(rid,pk){
  const D=ltWrData(rid);
  if(!D) return '<div class="lse-empty">Writing 기준을 불러오는 중이에요…</div>';
  if(D.fail) return '<div class="lse-empty">Writing 기준을 불러오지 못했어요. 새로고침해 주세요</div>';
  const t=parseInt(pk.wtype,10);
  const btns=[1,2,3,4,5].map(n=>`<b class="${n===t?'on':''}" onclick="ltPickSet('${rid}','wtype','${n}')">Type${n} · ${esc(D.TT[n])}</b>`).join('');
  let h=`<div class="lsw-t">${btns}</div>`;
  if(!t) return h+'<div class="lse-empty">위에서 Writing 유형을 고르세요</div>';
  const arr=ltWrGrades(rid,t); let no=0;
  h+='<div class="lsw-note">학생이 쓴 답을 보고 문항마다 A / B / C 를 눌러요 · 누를 때마다 저장돼요 · 다시 누르면 취소돼요</div>';
  D.WD[t].parts.forEach(part=>{
    const r=part.rubric; let rows='';
    part.items.forEach(it=>{ const i=no++; rows+=`<div class="lsw-i" id="ltw-${i}"><span class="n">${i+1}</span><div class="x"><b>${esc(it.w)}</b><small>${esc(it.d)}</small></div><div class="g3">${['A','B','C'].map(g=>`<u class="${arr[i]===g?g:''}" onclick="ltWrPick('${rid}',${t},${i},'${g}')">${g}</u>`).join('')}</div></div>`; });
    h+=`<div class="lsw-p"><div class="lsw-ph"><b>${esc(part.label)}</b></div><div class="lsw-rb"><div class="a"><i>A</i>${esc(r.A)}</div><div class="b"><i>B</i>${esc(r.B)}</div><div class="c"><i>C</i>${esc(r.C)}</div></div>${part.note?`<div class="lsw-nt">${esc(String(part.note).replace(/^※\s*/,'※ '))}</div>`:''}${rows}</div>`;
  });
  return h;
}
function ltPaperHtml(rid,exam){
  const info=ltPaperGet(rid,exam);
  if(!info){
    const f=(_ltPaper[(reservations.find(x=>x.id===rid)||{}).branch_id+'|'+exam]||{}).fail;
    return `<div class="lse-empty">${f?'정답표를 불러오지 못했어요. 새로고침해 주세요':'정답표를 불러오는 중이에요…'}</div>`;
  }
  const a=ltDraft(rid).interview.answers;
  const box=n=>`<div class="lsq"><i>${n}</i><input id="ltq-${n}" class="${ltAnsCls(info,n-1,a[n])}" value="${esc(a[n]==null?'':a[n])}" autocomplete="off" onfocus="this.select()" oninput="ltAnsIn('${rid}',${n},this)" onkeydown="ltAnsKey(event,'ltq',${n})"></div>`;
  let h=`<div class="lsq-note">정답 글자를 그대로 치거나, 주관식(노란 테두리)은 <b>맞으면 1 / 틀리면 0</b> 으로 써도 돼요 · 객관식은 치면 다음 칸으로 넘어가요</div>`;
  info.secs.forEach(([t,s,e])=>{ let c=''; for(let n=s;n<=Math.min(e,info.key.length);n++) c+=box(n); h+=`<div class="lsq-sec"><div class="lsq-h">${esc(t)}<small>${e-s+1}문항</small></div><div class="lsq-g">${c}</div></div>`; });
  if(info.gram){
    let c=''; for(let n=1;n<=info.gram;n++) c+=`<div class="lsq"><i>${n}</i><input id="ltg-${n}" value="${esc(a['g'+n]||'')}" maxlength="1" autocomplete="off" inputmode="numeric" onfocus="this.select()" oninput="ltGrIn('${rid}',${n},this)" onkeydown="ltAnsKey(event,'ltg',${n})"></div>`;
    h+=`<div class="lsq-sec"><div class="lsq-h">서술형 문법<small>맞으면 1, 틀리면 0</small></div><div class="lsq-g">${c}</div></div>`;
  }
  h+=`<div class="lsq-lg"><b class="g">초록</b> 정답 · <b class="r">분홍</b> 오답</div>`;
  return h;
}
/* ---- ACE 성적 입력 (2026-12-18 운영자 확정 시안 v4) ----
   CHESS 입력 화면과 같은 틀: 유형 → 지필 → (보카·해석: 초5·초6·중1만) → 결과.
   정답표·채점·레벨 배정은 레벨테스트 채점 화면(leveltest/common.js)의 함수를 숨은 iframe 으로 그대로 부른다
   (EXAMS·VOCAB_ITEMS·TRANS_ITEMS·evaluateExam·evaluateVTExam·getAssignedLevel·getLevelOptions·promotedGradeFor).
   evaluateExam·evaluateVTExam 은 화면의 입력칸(q-1·vocab-1·trans-score-1)을 읽게 짜여 있어서, 그 페이지 안에 잠깐
   보이지 않는 입력칸을 만들어 값을 넣고 부른 뒤 지운다. 저장 모양(result_json)은 예전 채점 화면의 LAST_REPORT_SESSION 과
   같아서 성적표가 그대로 그려진다. 'Voca & Translation' 만 따로 보는 시험은 예전 화면에도 저장 경로가 없어서 예전 화면으로 보낸다. */
function ltIsAce(ex){ return !!ex && LT_CHESS_EXAMS.indexOf(ex)<0 && ex!=='Voca & Translation'; }
function ltAceGrade(r){ const g=gradeKey(r&&r.grade); return g?(g.charAt(0)==='초'?'초등':'중등')+g.slice(1):String((r&&r.grade)||''); }
function ltAceHasVT(r){ const g=gradeKey(r&&r.grade); return g==='초5'||g==='초6'||g==='중1'; }
let _ltAce={};
function ltAceInfo(rid,exam){
  const r=reservations.find(x=>x.id===rid), grade=ltAceGrade(r), ck=(r?r.branch_id:'')+'|'+grade+'|'+exam;
  if(_ltAce[ck]) return _ltAce[ck].info||null;
  _ltAce[ck]={info:null};
  ltChessWin().then(w=>{
    w.__LT_ENTRY=Object.assign({},w.__LT_ENTRY||{},{branch:ltPaperBr(r)});
    const E=w.eval('EXAMS'), rg=w.promotedGradeFor(grade,exam);
    const key=rg==='초등6'?'E6':rg==='중등1'?(exam==='M1(수능형)'?'M1(수능형)':'M1,M2(일반형)'):rg==='중등2'?(exam==='M2(수능형)'?'M2(수능형)':'M1,M2(일반형)'):exam;
    const items=(E[key]||[]).map(q=>({no:q.no,ans:String(q.ans==null?'':q.ans),area:q.area,score:q.score}));
    _ltAce[ck].info={key,items,vocab:w.eval('VOCAB_ITEMS').map(v=>({no:v.no,word:v.word})),trans:w.eval('TRANS_ITEMS').map(t=>({no:t.no,sentence:t.sentence,max:t.max,grade:t.grade}))};
    if(wonmuState.ltEntry===rid) ltsRefresh();
  }).catch(()=>{ _ltAce[ck]={info:null,fail:true}; if(wonmuState.ltEntry===rid) ltsRefresh(); });
  return null;
}
function ltAceLoading(rid,exam){
  const r=reservations.find(x=>x.id===rid), f=(_ltAce[(r?r.branch_id:'')+'|'+ltAceGrade(r)+'|'+exam]||{}).fail;
  return `<div class="lse-empty">${f?'정답표를 불러오지 못했어요. 새로고침해 주세요':'정답표를 불러오는 중이에요…'}</div>`;
}
function ltAceCls(q,v){ v=String(v==null?'':v).trim(); return v?(v===q.ans?'ok':'no'):''; }
function ltAceStat(rid,info){
  const a=ltDraft(rid).interview.answers; let f=0,ok=0;
  info.items.forEach(q=>{ const v=String(a[q.no]==null?'':a[q.no]).trim(); if(v){ f++; if(v===q.ans) ok++; } });
  return `입력한 만큼만 저장돼요 · ${f} / ${info.items.length}문항 입력됨 · 맞은 개수 ${ok}`;
}
function ltAceVtStat(rid,info){
  const d=ltDraft(rid).interview, fv=info.vocab.filter(v=>String(d.vocab[v.no]||'')!=='').length, ft=info.trans.filter(t=>String(d.trans[t.no]||'')!=='').length;
  return `입력한 만큼만 저장돼요 · 보카 ${fv} / ${info.vocab.length} · 해석 ${ft} / ${info.trans.length}`;
}
function ltAceIn(rid,n,el){
  const pk=ltPick(rid), info=ltAceInfo(rid,pk.exam); if(!info) return;
  el.value=el.value.replace(/[^1-5]/g,'').slice(0,1);
  const d=ltDraft(rid); if(el.value==='') delete d.interview.answers[n]; else d.interview.answers[n]=el.value;
  ltDraftSave(rid); delete _ltRes[rid];
  const q=info.items.find(x=>x.no===n); el.className=q?ltAceCls(q,el.value):'';
  const t=document.getElementById('ltqCnt'); if(t) t.textContent=ltAceStat(rid,info);
  if(el.value!=='') ltAnsFocus('ltq-'+(n+1));
}
function ltVoIn(rid,n,el){
  const info=ltAceInfo(rid,ltPick(rid).exam); if(!info) return;
  el.value=el.value.replace(/[^01]/g,'').slice(0,1);
  const d=ltDraft(rid); if(el.value==='') delete d.interview.vocab[n]; else d.interview.vocab[n]=el.value;
  ltDraftSave(rid); delete _ltRes[rid];
  el.className=el.value==='1'?'ok':el.value==='0'?'no':'';
  const t=document.getElementById('ltqCnt'); if(t) t.textContent=ltAceVtStat(rid,info);
  if(el.value!=='') ltAnsFocus(n<info.vocab.length?'ltv-'+(n+1):'ltt-1');
}
function ltTrIn(rid,n,max,el){
  const info=ltAceInfo(rid,ltPick(rid).exam); if(!info) return;
  el.value=el.value.replace(/[^0-9]/g,'').slice(0,2);
  if(el.value!=='' && Number(el.value)>max){ el.value=String(max); toast(n+'번은 '+max+'점까지예요'); }
  const d=ltDraft(rid); if(el.value==='') delete d.interview.trans[n]; else d.interview.trans[n]=el.value;
  ltDraftSave(rid); delete _ltRes[rid];
  el.className=el.value!==''?'f':'';
  const t=document.getElementById('ltqCnt'); if(t) t.textContent=ltAceVtStat(rid,info);
  if(el.value!=='') ltAnsFocus('ltt-'+(n+1));
}
function ltAcePaperHtml(rid,exam){
  const info=ltAceInfo(rid,exam); if(!info) return ltAceLoading(rid,exam);
  const a=ltDraft(rid).interview.answers;
  const box=q=>`<div class="lsq"><i>${q.no}</i><input id="ltq-${q.no}" class="${ltAceCls(q,a[q.no])}" value="${esc(a[q.no]==null?'':a[q.no])}" maxlength="1" inputmode="numeric" autocomplete="off" onfocus="this.select()" oninput="ltAceIn('${rid}',${q.no},this)" onkeydown="ltAnsKey(event,'ltq',${q.no})"></div>`;
  let h=`<div class="lsq-note">객관식은 번호를 치면 다음 칸으로 넘어가요</div>`;
  [['LC','LC 듣기'],['RC','RC 독해']].forEach(([k,t])=>{ const qs=info.items.filter(q=>q.area===k); if(qs.length) h+=`<div class="lsq-sec"><div class="lsq-h">${t}<small>${qs.length}문항</small></div><div class="lsq-g">${qs.map(box).join('')}</div></div>`; });
  return h+`<div class="lsq-lg"><b class="g">초록</b> 정답 · <b class="r">분홍</b> 오답</div>`;
}
function ltAceVtHtml(rid,exam){
  const info=ltAceInfo(rid,exam); if(!info) return ltAceLoading(rid,exam);
  const d=ltDraft(rid).interview;
  const vb=v=>{ const x=String(d.vocab[v.no]==null?'':d.vocab[v.no]); return `<div class="lsq lsv"><i>${v.no} ${esc(v.word)}</i><input id="ltv-${v.no}" class="${x==='1'?'ok':x==='0'?'no':''}" value="${esc(x)}" maxlength="1" inputmode="numeric" autocomplete="off" onfocus="this.select()" oninput="ltVoIn('${rid}',${v.no},this)" onkeydown="ltAnsKey(event,'ltv',${v.no})"></div>`; };
  const tr=t=>{ const x=String(d.trans[t.no]==null?'':d.trans[t.no]); return `<div class="lst-r"><span class="n">${t.no}</span><span class="s">${esc(t.sentence)}</span><input id="ltt-${t.no}" class="${x!==''?'f':''}" value="${esc(x)}" maxlength="2" inputmode="numeric" autocomplete="off" onfocus="this.select()" oninput="ltTrIn('${rid}',${t.no},${t.max},this)" onkeydown="ltAnsKey(event,'ltt',${t.no})"><small>/ ${t.max}점</small></div>`; };
  return `<div class="lsq-note">보카는 <b>맞으면 1 / 틀리면 0</b> · 해석은 받은 점수를 숫자로 · 치면 다음 칸으로 넘어가요</div>
    <div class="lsq-sec"><div class="lsq-h">Vocabulary<small>${info.vocab.length}문항</small></div><div class="lsq-g">${info.vocab.map(vb).join('')}</div></div>
    <div class="lsq-sec" style="margin-top:24px"><div class="lsq-h">Translation<small>${info.trans.length}문항 · 중1 6점 · 중2·중3 7점 · 고등 8점</small></div>${info.trans.map(tr).join('')}</div>`;
}
async function ltAceCalc(rid){
  const r=reservations.find(x=>x.id===rid), pk=ltPick(rid), exam=pk.exam, d=ltDraft(rid), day=String(r.reserved_date||'').slice(0,10), grade=ltAceGrade(r);
  const w=await ltChessWin();
  w.__LT_ENTRY=Object.assign({},w.__LT_ENTRY||{},{branch:ltPaperBr(r)});
  const info=ltAceInfo(rid,exam); if(!info) return {pending:true};
  const vt=ltAceHasVT(r), doc=w.document, box=doc.createElement('div');
  box.style.display='none';
  const add=(id,v)=>{ const i=doc.createElement('input'); i.id=id; i.value=v==null?'':String(v); box.appendChild(i); };
  info.items.forEach(q=>add('q-'+q.no,d.interview.answers[q.no]));
  if(vt){ info.vocab.forEach(v=>add('vocab-'+v.no,d.interview.vocab[v.no])); info.trans.forEach(t=>add('trans-score-'+t.no,d.interview.trans[t.no])); }
  doc.body.appendChild(box);
  const clone=o=>JSON.parse(JSON.stringify(o));
  let evaluation, vtEvaluation=null;
  try{ evaluation=clone(w.evaluateExam(w.eval('EXAMS')[info.key])); if(vt) vtEvaluation=clone(w.evaluateVTExam()); }
  catch(e){ box.remove(); return {ok:false,msg:e.message||String(e)}; }
  box.remove();
  const reportGrade=w.getReportGradeForExam(grade,exam);
  const auto=w.getAssignedLevel(reportGrade,exam,evaluation.total,day);
  const opts=Array.from(w.getLevelOptions(grade,exam)||[]);
  const lvo=d.interview.lvo, level=(lvo&&lvo.auto===auto&&opts.indexOf(lvo.lv)>=0)?lvo.lv:auto;
  const answered=info.items.filter(q=>String(d.interview.answers[q.no]==null?'':d.interview.answers[q.no]).trim()!=='').length;
  const sess={memberCode:r.student_code||'',name:r.student_name||'',school:r.school||'',grade,testDate:day,title:exam,examKey:info.key,evaluation,vtEvaluation,assignedLevel:level,reportGrade};
  const A=evaluation.areaStats||{};
  return {ok:true,ace:true,total:evaluation.total,auto,level,opts,sess,answered,n:info.items.length,vt,
    lc:A.LC||{earned:0,possible:0},rc:A.RC||{earned:0,possible:0},
    wrong:evaluation.results.filter(x=>!x.correct&&String(x.user||'').trim()!=='').map(x=>({no:x.no,area:x.area,user:x.user,answer:x.ans})),
    vocab:vtEvaluation?vtEvaluation.vocabTotal:null, trans:vtEvaluation?{earned:vtEvaluation.transTotal,possible:vtEvaluation.transPossible}:null,
    vtBlank:vt?info.vocab.filter(v=>String(d.interview.vocab[v.no]||'')==='').length+info.trans.filter(t=>String(d.interview.trans[t.no]||'')==='').length:0};
}
function ltAceResultHtml(rid,pk){
  let c=_ltRes[rid];
  if(!c||c.pending){ if(!c) _ltRes[rid]={pending:true}; ltAceCalc(rid).then(o=>{ if(o.pending){ delete _ltRes[rid]; return; } _ltRes[rid]=o; if(wonmuState.ltEntry===rid&&wonmuState.ltStep==='result') ltsRefresh(); }).catch(e=>{ console.error(e); _ltRes[rid]={ok:false,err:true}; if(wonmuState.ltEntry===rid) ltsRefresh(); }); return '<div class="lse-empty">계산 중…</div>'; }
  if(c.err) return '<div class="lse-empty">계산하지 못했어요. 새로고침 후 다시 열어 주세요</div>';
  if(!c.ok) return `<div class="lse-empty">${esc(c.msg||'계산하지 못했어요')}</div>`;
  const bx=(k,v,m)=>`<div><small>${k}</small><b>${v}<i>/ ${m}</i></b></div>`;
  const wl=a=>c.wrong.filter(x=>x.area===a);
  return `<div class="lsr-kp" style="grid-template-columns:repeat(3,1fr)">
    ${bx('지필 총점',c.total,100)}${bx('LC 듣기',c.lc.earned,c.lc.possible)}${bx('RC 독해',c.rc.earned,c.rc.possible)}
    ${c.vt?bx('Vocabulary',c.vocab.earned,c.vocab.possible)+bx('Translation',c.trans.earned,c.trans.possible):''}
    <div class="lv"><small>배정 레벨 · <span id="ltrAuto">${c.level===c.auto?'자동 배정됨':'직접 변경함 (자동: '+esc(c.auto)+')'}</span></small><b id="ltrLv">${esc(c.level)}</b><br>
      <select class="lse-sel" onchange="ltResLvl('${rid}',this.value)">${c.opts.map(o=>`<option ${o===c.level?'selected':''}>${esc(o)}</option>`).join('')}</select></div></div>
  <div class="lsr-bx"><h4>틀린 문항 ${c.wrong.length}개${c.n-c.answered?` <small style="font-weight:500;color:#9a97a8">· 입력 안 한 ${c.n-c.answered}문항은 따로 표시 안 함</small>`:''} <a onclick="ltStepGo('paper')">지필 고치기 ›</a></h4>
    <div class="lsr-wr">${c.wrong.length?['LC','RC'].map(a=>wl(a).map(x=>`<span>${a} ${x.no}번<em>내 답 ${esc(x.user)} · 정답 ${esc(x.answer)}</em></span>`).join('')).join(''):'<em style="color:#9a97a8;font-style:normal;font-size:13px">틀린 문항이 없어요</em>'}</div></div>`;
}
async function ltAceSave(rid){
  const c=_ltRes[rid]; if(!c||!c.ok||!c.ace){ toast('계산이 끝나지 않았어요','err'); return false; }
  const r=reservations.find(x=>x.id===rid), ex=ltResults[rid], day=String(r.reserved_date||'').slice(0,10);
  if(c.answered<c.n && !confirm('지필 답안을 '+(c.n-c.answered)+'문항 입력하지 않았어요. 빈 문항은 틀린 것으로 저장돼요. 저장할까요?')) return false;
  if(c.vtBlank && !confirm('보카·해석에 비운 칸이 '+c.vtBlank+'개 있어요. 빈 칸은 0점으로 저장돼요. 저장할까요?')) return false;
  if(ex && !confirm('이미 저장된 성적이 있어요. 지금 값으로 덮어쓸까요?')) return false;
  const sess=Object.assign({},c.sess,{assignedLevel:c.level}), title=c.sess.title;
  const rt=/수능형|고1형|고2형/.test(title)?'sat':'general';
  const row={reservation_id:rid,branch_id:r.branch_id,student_code:r.student_code||null,student_name:r.student_name||null,school:r.school||null,grade:r.grade||null,test_date:day,
    exam_key:c.sess.examKey,exam_title:title,report_type:rt,assigned_level:c.level,total_score:c.total,result_json:sess};
  try{
    const res=ex?await sb.from('level_test_results').update(row).eq('id',ex.id).select():await sb.from('level_test_results').insert(row).select();
    if(res.error) throw res.error;
    const id=ex?ex.id:(res.data&&res.data[0]&&res.data[0].id);
    const u=await sb.from('level_test_reservations').update({status:'attended',test_level:c.level,test_score:c.total}).eq('id',rid); if(u.error) throw u.error;
    await ensureReservations();
    toast('결과가 저장됐어요 ✓');
    if(wonmuState.ltEntry===rid){ ltsRefresh(); }
    if(id) openScoreView(id);
    return true;
  }catch(e){ console.error(e); toast('저장 실패: '+(e.message||e),'err'); return false; }
}
function ltEntryHtml(){
  const rid=wonmuState.ltEntry, r=reservations.find(x=>x.id===rid), pk=ltPick(rid), d=ltDraft(rid), sp=d.interview.speaking;
  const day=String(r.reserved_date||'').slice(0,10);
  const mates=reservations.filter(x=>x.branch_id===r.branch_id && String(x.reserved_date||'').slice(0,10)===day && ['canceled','noshow','parent_only'].indexOf(x.status)<0)
    .sort((a,b)=>String(a.reserved_time||'').localeCompare(String(b.reserved_time||'')));
  const dot=x=>ltResults[x.id]?'g':(ltDrafts[x.id]&&ltDrafts[x.id].interview&&(Object.keys((ltDrafts[x.id].interview.speaking)||{}).length||Object.keys((ltDrafts[x.id].interview.answers)||{}).length||Object.keys((ltDrafts[x.id].interview.wgrades)||{}).length||Object.keys((ltDrafts[x.id].interview.vocab)||{}).length)?'w':'');
  const chips=mates.map(x=>`<span class="lse-chip${x.id===rid?' on':''}" onclick="ltEntryPick('${x.id}')"><i class="lse-d ${dot(x)}"></i>${esc(x.student_name||'')}</span>`).join('');
  const opts=ltExamOpts(r.grade,ltPaperBr(r));
  const keys=ltIvKeys(pk.exam), n=keys.filter(k=>sp[k]).length;
  const row=k=>`<div class="lse-row"><div class="lse-l">${k} · ${esc(LT_IV[k][0])}<small>${esc(LT_IV[k][1])}</small></div><div class="lse-ab">${['A','B','C','D'].map(v=>`<u class="${sp[k]===v?'on':''}" onclick="ltIvSet('${rid}','${k}','${v}')">${v}</u>`).join('')}</div></div>`;
  const rd=k=>k.charAt(0)==='R';
  const dy=ltDateDow(day), ace=ltIsAce(pk.exam), vt=ace&&ltAceHasVT(r);
  let stp=({paper:'paper',wr:'wr',result:'result',vt:'vt'})[wonmuState.ltStep]||'iv';
  if(ace&&(stp==='iv'||stp==='wr')) stp='paper'; if(ace&&!vt&&stp==='vt') stp='result'; if(!ace&&stp==='vt') stp='paper';
  /* ACE: 유형 → 지필 → (보카·해석) → 결과. CHESS 와 같은 틀이라 단계 막대·아래 버튼만 바꾼다 */
  const aceSteps=()=>`<div class="lse-steps"><div class="d">유형</div><div class="${stp==='paper'?'on':'d'} lse-go" onclick="ltStepGo('paper')">지필</div>${vt?`<div class="${stp==='vt'?'on':stp==='result'?'d':''} lse-go" onclick="ltStepGo('vt')">보카·해석</div>`:''}<div class="${stp==='result'?'on':''} lse-go" onclick="ltStepGo('result')">결과</div></div>`;
  const aceFoot=()=>{ const inf=ltAceInfo(rid,pk.exam);
    if(stp==='result') return `<span class="lse-t">저장하면 응시자 명단에 점수와 레벨이 올라가요</span><button class="lse-b" onclick="ltStepGo('${vt?'vt':'paper'}')">‹ ${vt?'보카·해석':'지필'}</button>${ltResults[rid]?`<button class="lse-b" onclick="openScoreView('${ltResults[rid].id}')">성적표 보기</button>`:''}<button class="lse-b p" onclick="ltAceSave('${rid}')">결과 저장</button>`;
    if(stp==='vt') return `<span class="lse-t" id="ltqCnt">${inf?ltAceVtStat(rid,inf):''}</span><button class="lse-b" onclick="ltStepGo('paper')">‹ 지필</button><button class="lse-b p" onclick="ltStepGo('result')">저장하고 다음 단계 ›</button>`;
    return `<span class="lse-t" id="ltqCnt">${inf?ltAceStat(rid,inf):''}</span><button class="lse-b p" onclick="ltStepGo('${vt?'vt':'result'}')">저장하고 다음 단계 ›</button>`; };
  return `<div class="lts-wrap" id="ltsWrap" data-m="e"><div class="lse-chips"><span class="lse-back" onclick="ltEntryBack()">‹ 목록</span>${chips}</div>
    ${ltDraftOk?'':'<div class="lse-warn">임시 저장 표가 없어서 입력한 내용이 저장되지 않아요.</div>'}
    <div class="lse-who"><b>${esc(r.student_name||'')}</b><span>${esc([r.grade,r.school].filter(Boolean).join(' · '))} · ${esc(day.slice(5).replace('-','/'))}(${dy}) ${esc(String(r.reserved_time||'').slice(0,5))}</span>
      <select class="lse-sel" onchange="ltPickSet('${rid}','exam',this.value)"><option value="">시험지 선택</option>${opts.map(o=>`<option value="${esc(o)}" ${pk.exam===o?'selected':''}>${esc(o)}</option>`).join('')}</select>
      ${LT_CHESS_EXAMS.indexOf(pk.exam)>=0?`<select class="lse-sel" onchange="ltPickSet('${rid}','wtype',this.value)"><option value="">Writing 유형 선택</option>${[1,2,3,4,5].map(t=>`<option value="${t}" ${String(pk.wtype)===String(t)?'selected':''}>Type${t} · ${LT_WTYPE[t]}</option>`).join('')}</select>`:''}</div>
    <div class="lse-card">${ace?aceSteps()+(stp==='paper'?ltAcePaperHtml(rid,pk.exam):stp==='vt'?ltAceVtHtml(rid,pk.exam):ltAceResultHtml(rid,pk))+'<div class="lse-foot">'+aceFoot()+'</div></div></div>':`<div class="lse-steps"><div class="d">유형</div><div class="${stp==='iv'?'on':'d'} lse-go" onclick="ltStepGo('iv')">인터뷰</div><div class="${stp==='paper'?'on':(stp==='wr'||stp==='result')?'d':''} lse-go" onclick="ltStepGo('paper')">지필</div><div class="${stp==='wr'?'on':stp==='result'?'d':''} lse-go" onclick="ltStepGo('wr')">Writing</div><div class="${stp==='result'?'on':''} lse-go" onclick="ltStepGo('result')">결과</div></div>
      ${LT_CHESS_EXAMS.indexOf(pk.exam)<0?'<div class="lse-empty">위에서 시험지를 고르세요</div>'
       :stp==='paper'?ltPaperHtml(rid,pk.exam)
       :stp==='wr'?ltWritingHtml(rid,pk)
       :stp==='result'?ltResultHtml(rid,pk)
       :`<div class="lse-gh">SPEAKING</div>${keys.filter(k=>!rd(k)).map(row).join('')}<div class="lse-gh" style="margin-top:14px">READING</div>${keys.filter(rd).map(row).join('')}`}
      <div class="lse-foot">${stp==='result'
        ?`<span class="lse-t">저장하면 응시자 명단에 점수와 레벨이 올라가요</span><button class="lse-b" onclick="ltStepGo('wr')">‹ Writing</button>${ltResults[rid]?`<button class="lse-b" onclick="openScoreView('${ltResults[rid].id}')">성적표 보기</button>`:''}<button class="lse-b p" onclick="ltResSave('${rid}')">결과 저장</button>`
        :stp==='wr'
        ?`<span class="lse-t" id="ltwCnt">${ltWrStatTxt(rid,pk)}</span><button class="lse-b" onclick="ltStepGo('paper')">‹ 지필</button><button class="lse-b p" onclick="ltStepGo('result')">저장하고 다음 단계 ›</button>`
        :stp==='paper'
        ?`<span class="lse-t" id="ltqCnt">${(()=>{const inf=ltPaperGet(rid,pk.exam);return inf?ltAnsStatTxt(rid,inf):'';})()}</span><button class="lse-b" onclick="ltStepGo('iv')">‹ 인터뷰</button><button class="lse-b p" onclick="ltStepGo('wr')">저장하고 다음 단계 ›</button>`
        :`<span class="lse-t">입력한 만큼만 저장돼요 · ${n} / ${keys.length}칸 입력됨</span><button class="lse-b p" onclick="ltIvNext('${rid}')">지필 입력 ›</button>`}</div></div></div>`}`;
}
function ltScoreFind(v){ wonmuState.ltScoreQ=v; const m=document.getElementById('ltsMain'); if(m) m.innerHTML=ltScoreMain(); }
function ltScorePeriod(v){ wonmuState.ltScorePeriod=v; const m=document.getElementById('ltsMain'); if(m) m.innerHTML=ltScoreMain(); }
function ltSetTab(t){ wonmuState.ltTab=t; wonmuState.ltEntry=null; wonmuState.ltBulk=null; renderWonmuBody(); window.scrollTo(0,0); }
function anSetBranch(v){ wonmuState.anBranch=v; renderWonmuBody(); }
function anSetType(v){ wonmuState.anType=v; renderWonmuBody(); }
function anSetPeriod(v){ wonmuState.anPeriod=parseInt(v,10); renderWonmuBody(); }
function anSetGrade(v){ wonmuState.anGrade=v; wonmuState.anListPage=0; renderWonmuBody(); }
function anExamPg(d){ wonmuState.anExamPage=(wonmuState.anExamPage||0)+d; renderWonmuBody(); }
function anLevelPg(d){ wonmuState.anLevelPage=(wonmuState.anLevelPage||0)+d; renderWonmuBody(); }
function anListPg(d){ wonmuState.anListPage=(wonmuState.anListPage||0)+d; renderWonmuBody(); }
/* 지표 위에 마우스 올리면 해당 학생 명단 툴팁 */
const TIP_LABEL={booked:'예약',attended:'응시(참석)',passed:'합격',enrolled:'등록',notenr:'미등록',failed:'불합격(미통과)',waitn:'다음학기 대기',noshow:'노쇼',canceled:'취소',parent:'학부모만 참석'};
const TIP_PRED={
  booked:()=>true, attended:isAttended,
  passed:r=>isAttended(r)&&r.enrolled!=='failed',
  enrolled:r=>r.enrolled==='enrolled'&&r.status!=='parent_only',
  notenr:r=>r.enrolled==='not_enrolled'&&!['parent_only','canceled','noshow'].includes(r.status),
  failed:r=>r.enrolled==='failed'&&r.status!=='parent_only',
  waitn:r=>r.enrolled==='waiting_next'&&!['parent_only','canceled','noshow'].includes(r.status),
  noshow:r=>r.status==='noshow', canceled:r=>r.status==='canceled', parent:r=>r.status==='parent_only'
};
function ltTipScope(){
  let periods=semesterYM(state.semId);
  if(!periods.length){ const t=new Date(); periods=[{y:t.getFullYear(),m:t.getMonth()+1,ym:`${t.getFullYear()}-${_pad(t.getMonth()+1)}`}]; }
  const isAdmin=session.role==='admin';
  if(wonmuState.ltTab==='analysis'){
    let sel=wonmuState.anPeriod; if(sel==null)sel=-1; if(sel>=periods.length)sel=-1;
    const ymSet=periods.map(p=>p.ym); const anBranch=isAdmin?(wonmuState.anBranch||'all'):session.branchId; const anType=wonmuState.anType||'all';
    let s=reservations.filter(r=> (isAdmin?(anBranch==='all'||r.branch_id===anBranch):r.branch_id===session.branchId) && (sel<0?ymSet.includes(String(r.reserved_date||'').slice(0,7)):String(r.reserved_date||'').slice(0,7)===ymSet[sel]));
    if(anType!=='all') s=s.filter(r=>examTypeOf(r)===anType);
    return s;
  }
  let sel=wonmuState.ltPeriod; if(sel==null)sel=-1; if(sel>=periods.length)sel=-1;
  const ymSet=periods.map(p=>p.ym);
  return reservations.filter(r=> (isAdmin||r.branch_id===session.branchId) && (sel<0?ymSet.includes(String(r.reserved_date||'').slice(0,7)):String(r.reserved_date||'').slice(0,7)===ymSet[sel]));
}
let _ltTipTimer=null, _tipState={list:[],page:0,label:''};
const TIP_PER=8;
function ltTip(ev,bucket){
  if(_ltTipTimer){ clearTimeout(_ltTipTimer); _ltTipTimer=null; }
  const pred=TIP_PRED[bucket]||(()=>false);
  const list=ltTipScope().filter(pred).sort((a,b)=> (String(a.reserved_date)+String(a.reserved_time||'')).localeCompare(String(b.reserved_date)+String(b.reserved_time||'')));
  _tipState={list, page:0, label:TIP_LABEL[bucket]||''};
  let t=document.getElementById('ltTip'); if(!t){ t=document.createElement('div'); t.id='ltTip'; t.className='lt-tip'; document.body.appendChild(t);
    t.addEventListener('mouseenter',()=>{ if(_ltTipTimer){ clearTimeout(_ltTipTimer); _ltTipTimer=null; } });
    t.addEventListener('mouseleave',ltTipHide);
  }
  t.style.display='block';
  renderTipBody();
  t.style.left='0px'; t.style.top='0px';
  const rect=ev.currentTarget.getBoundingClientRect(); const tw=t.offsetWidth, th=t.offsetHeight;
  let left=rect.left, top=rect.bottom+8;
  if(left+tw>window.innerWidth-12) left=window.innerWidth-tw-12;
  if(top+th>window.innerHeight-12) top=rect.top-th-8;
  t.style.left=Math.max(12,left)+'px'; t.style.top=Math.max(12,top)+'px';
}
function renderTipBody(){
  const t=document.getElementById('ltTip'); if(!t) return;
  const list=_tipState.list, label=_tipState.label;
  if(!list.length){ t.innerHTML=`<div class="tp-head">${esc(label)} · 0명</div><div class="tp-more">해당 없음</div>`; return; }
  const rows=list.map(r=>{ const sc=scoreOf(r); const lv=levelOf(r); const d=String(r.reserved_date||'').slice(5).replace('-','/');
    return `<div class="tp-row"><span class="tp-nm">${esc(r.student_name||'')}</span><span class="tp-meta">${esc([r.school||'',gradeTxt(r.grade)].filter(Boolean).join(' · '))||'·'}</span><span class="tp-sc">${d}${lv?' · '+esc(lv):''}${sc!=null?' · '+sc+'점':''}</span></div>`;
  }).join('');
  t.innerHTML=`<div class="tp-head">${esc(label)} · ${list.length}명</div>${rows}`;
}
function ltTipPage(d){}
function ltTipHide(){ if(_ltTipTimer) clearTimeout(_ltTipTimer); _ltTipTimer=setTimeout(function(){ const t=document.getElementById('ltTip'); if(t) t.style.display='none'; },260); }
function examTypeOf(r){ const res=ltResults[r.id]; if(res&&res.report_type) return res.report_type==='chess'?'chess':'ace'; return null; }
function examKeyOf(r){ const res=ltResults[r.id]; return (res&&res.exam_key)||''; }
/* 시험 종류 라벨 — 공용 시험지("M1,M2(일반형)")는 학년으로 갈라서 M1/M2 구분 */
function examLabel(r){
  const k=examKeyOf(r); if(!k) return '';
  if(/일반형/.test(k) && /M1|M2/.test(k)){
    const g=gradeKey(r.grade);
    if(g==='중1') return 'M1(일반형)';
    if(g==='중2') return 'M2(일반형)';
  }
  return k;
}
/* 시험 종류 카탈로그 (학년별로 정해진 시험지) */
const EXAM_META=[
  /* I1은 탕정분원 전용 신규 CHESS에서만 나오는 시험지. 다른 분원엔 안 나오니
     여기 추가해도 전형현황 집계에 빈 칸만 하나 더 생길 뿐 다른 분원 숫자는 안 바뀐다. */
  {k:'I1',g:'초등1~5',t:'chess'},
  {k:'D1',g:'초등1~5',t:'chess'},{k:'D2',g:'초등1~5',t:'chess'},{k:'D3',g:'초등1~5',t:'chess'},{k:'D4',g:'초등1~5',t:'chess'},
  {k:'L1',g:'초등1~5',t:'chess'},{k:'L2',g:'초등1~5',t:'chess'},{k:'L3',g:'초등1~5',t:'chess'},{k:'L4',g:'초등1~5',t:'chess'},
  {k:'E6',g:'초등6',t:'ace'},{k:'Voca & Translation',g:'초등6·중등1',t:'ace'},
  {k:'M1(일반형)',g:'중등1',t:'ace'},{k:'M1(수능형)',g:'중등1',t:'ace'},
  {k:'M2(일반형)',g:'중등2',t:'ace'},{k:'M2(수능형)',g:'중등2',t:'ace'},
  {k:'M3(고1형)',g:'중등3',t:'ace'},{k:'M3(고2형)',g:'중등3',t:'ace'},
];
function scoreOf(r){ const res=ltResults[r.id]; let s=(res&&res.total_score!=null&&res.total_score!=='')?res.total_score:(r.test_score!=null&&r.test_score!==''?r.test_score:null); return s==null?null:Number(s); }
function levelOf(r){ const res=ltResults[r.id]; return (res&&res.assigned_level)||r.test_level||''; }
/* '4학년' 처럼 학교급 없이 적은 학년은 초등으로 본다(2026-12-21 장안 장성은 — 시험지 드롭다운이 텅 비었음). */
function gradeKey(g){ g=String(g||'').trim(); let m; if(m=g.match(/중\s*등?\s*(\d)/))return '중'+m[1]; if(m=g.match(/초\s*등?\s*(\d)/))return '초'+m[1]; if(m=g.match(/고\s*(\d)/))return '고'+m[1]; if(m=g.match(/^(\d)$/))return '초'+m[1]; if(m=g.match(/^(\d)\s*학년/))return '초'+m[1]; return g||'기타'; }
const GRADE_ORDER=['초1','초2','초3','초4','초5','초6','중1','중2','중3','고1','고2','고3'];
const CHESS_LV_ORDER=['I1','D1','D2','D3','D4','L1','L2','L3','L4'];
let anLastRows=[];   // 엑셀 내보내기용

/* ===== 분석 탭 (2026-12-17 운영자 확정 시안 v3 + 학년별 배정 레벨 표) =====
   김유정비엠님이 원한 분석 화면(분원×CHESS/ACE 18칸 표 · 9개 상자)이 한눈에 안 들어와서 우리 식으로 다시 짰다.
   숫자 규칙은 조회 탭과 같은 ltMetrics·ltRates(등록률 = 등록 ÷ (예약 − 미통과 − 시험 예정)).
   '입학 희망 학기' 기준은 예약의 wish_semester 를 쓰는데, 이 칸은 2026-12-11 에 생겨서 예전 예약엔 비어 있다.
   그래서 비어 있으면 대기 학기(wait_semester) → 개별전형 학기(admission_semester) → 시험 본 학기 순서로 대신 쓴다(laSemOf). */
function laSet(k,v){ wonmuState[k]=v; renderWonmuBody(); }
function laSemOf(r){
  if(r.wish_semester) return r.wish_semester;
  if(r.wait_semester) return r.wait_semester;
  if(r.admission_semester && r.admission_semester!==ADM_NONE) return r.admission_semester;
  return resSemIdOf(r);
}
function laScope(semId, opt){
  opt=opt||{};
  const isAdmin=session.role==='admin', br=isAdmin?(wonmuState.laBr||'all'):session.branchId;
  const basis=wonmuState.laBasis||'wish', ty=opt.noType?'all':(wonmuState.laType||'all');
  return reservations.filter(r=>{
    if(br!=='all' && r.branch_id!==br) return false;
    if((basis==='wish'?laSemOf(r):resSemIdOf(r))!==semId) return false;
    if(ty!=='all' && lqType(r)!==ty) return false;
    return true;
  });
}
/* 시험지 이름 — M1·M2 일반형은 같은 시험지 한 장인데(CLAUDE.md '레벨테스트 일반형 시험지 PDF'), examLabel 은 중1·중2 학생만
   M1(일반형)/M2(일반형)으로 나눠 '6학년'처럼 학년이 다르게 적힌 학생은 'M1,M2(일반형)' 줄이 따로 생겼다. 분석에선 한 줄로 묶는다. */
function laExam(r){ const k=examLabel(r); return (/일반형/.test(k)&&/M1|M2/.test(k))?'M1·M2(일반형)':k; }
/* 학년 — 분원이 '6학년'처럼 초/중 없이 적은 것도 있어서(gradeKey 는 못 읽음) 숫자만 있으면 초등으로 본다 */
function laGrade(r){ const g=gradeKey(r.grade); if(GRADE_ORDER.includes(g)) return g; const m=String(r.grade||'').match(/^\s*(\d)\s*학년/); return m?'초'+m[1]:g; }
function laPct(v){ return Math.round(v)+'%'; }
function laPill(cur, prev, unit){
  if(prev==null) return '';
  const d=Math.round(cur-prev); if(!d) return `<span class="la-pill z">같음</span>`;
  return `<span class="la-pill ${d>0?'u':'d'}">${d>0?'+':''}${d}${unit||''}</span>`;
}
const LA_CHESS=['IS','DSA','DSB','DSC','DSD','LSA','LSB','LSC','LSD','MSA','MSB','MSC','MSD'];
const LA_ACE=['B','HB','PA1','PA2','A1','A2','MA1','MA2','HA1','HA2'];
/* 배정 레벨 묶기 — CHESS 는 DSC2·DSA1 처럼 뒤 숫자가 붙어 오는 게 섞여 있어서(실제 DB) 숫자를 떼고 레벨 단위로 센다. */
function laLevel(r){
  let lv=String(levelOf(r)||'').trim().toUpperCase(); if(!lv||lv==='미배정'||lv==='INTERVIEW') return null;
  if(lqType(r)==='chess'){ lv=lv.replace(/\d+$/,''); return {k:'c',lv}; }
  return {k:'a',lv};
}
function laRing(p,c,bg){ const r=30,C=2*Math.PI*r; return `<svg width="76" height="76" viewBox="0 0 76 76"><circle cx="38" cy="38" r="${r}" fill="none" stroke="${bg}" stroke-width="8"/><circle cx="38" cy="38" r="${r}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C*Math.min(100,p)/100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 38 38)"/></svg>`; }
function laEnrOf(recs){ const m=ltMetrics(recs); return {m, enr:ltRates(m).enr}; }
function renderLtStats(){
  const isAdmin=session.role==='admin', sem=state.semId, prevY=nwPrevYearSem(sem);
  const br=isAdmin?(wonmuState.laBr||'all'):session.branchId;
  const scope=laScope(sem), prev=prevY?laScope(prevY):[];
  const M=ltMetrics(scope), R=ltRates(M), PM=prev.length?ltMetrics(prev):null, PR=PM?ltRates(PM):null;
  const att=scope.filter(isAttended);
  const pend=att.filter(r=>!LQ_DONE.includes(r.enrolled));
  const seg=(k,cur,opts,fn)=>`<div class="la-seg">${opts.map(([v,l])=>`<button class="${cur===v?'on':''}" onclick="${fn}('${k}','${v}')">${l}</button>`).join('')}</div>`;
  let h=`<div class="la">`;
  /* 필터 — 학기는 화면 맨 위 학기 선택을 그대로 쓴다 */
  h+=`<div class="la-bar">`;
  if(isAdmin) h+=`<select class="la-sel" onchange="laSet('laBr',this.value)"><option value="all">전 분원</option>${branchList().map(b=>`<option value="${b.id}" ${br===b.id?'selected':''}>${esc(b.name)}</option>`).join('')}</select>`;
  h+=`<span class="la-sem">${esc(semNameFromId(sem))}</span>`;
  h+=seg('laType',wonmuState.laType||'all',[['all','전체'],['chess','CHESS'],['ace','ACE']],'laSet');
  /* '기준 · 입학 희망 학기 / 시험 본 날' 이 무슨 뜻인지 모르겠다는 운영자 지적(2026-12-17) — 학기 이름을 넣어 말로 풀었다.
     뜻은 그대로: 들어올 학생 = 입학 희망 학기(비면 대기 학기 → 시험 본 학기), 시험 본 학생 = 시험 날짜가 이 학기 안. */
  const ssn=({spring:'봄',summer:'여름',fall:'가을',winter:'겨울'})[String(sem).split('_').pop()]||'이 학기';
  h+=`<span class="la-lbl">누구를 셀까</span>`+seg('laBasis',wonmuState.laBasis||'wish',[['wish',ssn+'에 들어올 학생'],['test',ssn+'에 시험 본 학생']],'laSet');
  h+=`</div>`;
  if(!scope.length){ return h+`<div class="la-card la-empty">이 조건의 예약이 없어요.</div></div>`; }
  /* 큰 숫자 */
  const K=(l,v,c,sub)=>`<div class="k"><div class="l">${l}</div><div class="v"${c?` style="color:${c}"`:''}>${v}<small>명</small></div><div class="r">${sub}</div></div>`;
  h+=`<div class="la-card la-kpi">`
    +K('예약',M.booked,'',PM?`작년 ${PM.booked}${laPill(M.booked,PM.booked)}`:'작년 자료 없음')
    +K('응시',M.attended,'',`응시율 ${laPct(R.att)}${PR?laPill(R.att,PR.att,'%p'):''}`)
    +K('등록',M.enrolled,'#6b5fb5',`등록률 ${laPct(R.enr)}${PR?laPill(R.enr,PR.enr,'%p'):''}`)
    +K('미등록 · 미통과',M.notEnr+M.failed,'#e08a1e',`미등록 ${M.notEnr} · 미통과 ${M.failed}`)
    +K('아직 결정 전',pend.length+M.waitNext,'#86868b',`대기 ${pend.length} · 다음학기 대기 ${M.waitNext}`)
    +`</div>`;
  /* 분원 비교 — 본사가 전 분원을 볼 때만 */
  if(isAdmin && br==='all'){
    let rows='';
    branchList().forEach(b=>{
      const s=scope.filter(r=>r.branch_id===b.id); if(!s.length) return;
      const m=ltMetrics(s), e=ltRates(m).enr;
      const c=laEnrOf(s.filter(r=>lqType(r)==='chess')), a=laEnrOf(s.filter(r=>lqType(r)==='ace'));
      const p=prev.filter(r=>r.branch_id===b.id), pe=p.length?ltRates(ltMetrics(p)).enr:null;
      rows+=`<tr><td class="nm">${esc(b.name.replace(/분원$/,''))}</td><td>${m.booked}</td><td>${m.attended}</td><td>${m.enrolled}</td><td><div class="la-rate"><div class="tr"><i style="width:${Math.min(100,e)}%"></i></div><b>${laPct(e)}</b></div></td><td>${c.m.attended?laPct(c.enr):'<span class="mut">-</span>'}</td><td>${a.m.attended?laPct(a.enr):'<span class="mut">-</span>'}</td><td>${pe==null?'<span class="mut">작년 자료 없음</span>':laPill(e,pe,'%p')}</td></tr>`;
    });
    h+=`<div class="la-card"><div class="la-ct">분원 비교<small>등록률 = 등록 ÷ (예약 − 미통과 − 시험 예정)</small></div><table class="la-t bc"><colgroup><col style="width:12%"><col style="width:9%"><col style="width:9%"><col style="width:9%"><col style="width:23%"><col style="width:11%"><col style="width:11%"><col></colgroup><thead><tr><th>분원</th><th>예약</th><th>응시</th><th>등록</th><th>등록률</th><th>CHESS</th><th>ACE</th><th>작년 대비</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  /* CHESS·ACE + 월별 / 시험지별 */
  const tyOf=t=>{ const s=laScope(sem,{noType:true}).filter(r=>lqType(r)===t), p=prevY?laScope(prevY,{noType:true}).filter(r=>lqType(r)===t):[]; const x=laEnrOf(s); return {x, p:p.length?laEnrOf(p).enr:null}; };
  const tc=tyOf('chess'), ta=tyOf('ace');
  const ring=(lab,o,c,bg)=>`<div class="la-ring">${laRing(o.x.enr,c,bg)}<div><div class="l">${lab}</div><div class="v">${o.x.m.attended?laPct(o.x.enr):'-'}</div><div class="r">응시 ${o.x.m.attended} · 등록 ${o.x.m.enrolled}${o.x.m.attended&&o.p!=null?laPill(o.x.enr,o.p,'%p'):''}</div></div></div>`;
  const months={}; att.forEach(r=>{ const ym=String(r.reserved_date||'').slice(0,7); if(ym)(months[ym]=months[ym]||[]).push(r); });
  const mk=Object.keys(months).sort(); const mMax=Math.max(1,...mk.map(k=>months[k].length));
  const mc=mk.map(k=>{ const s=months[k], e=s.filter(r=>r.enrolled==='enrolled').length; return `<div class="la-mcol"><div class="bs"><i style="height:${s.length/mMax*92}%;background:#e6e3f4"></i><i style="height:${e/mMax*92}%;background:#6b5fb5"></i></div><div class="ml">${+k.slice(5)}월<small>${s.length}명 중 ${e}명 · ${laPct(laEnrOf(s).enr)}</small></div></div>`; }).join('');
  const ex={}; att.forEach(r=>{ const k=laExam(r); if(k)(ex[k]=ex[k]||[]).push(r); });
  const exRows=Object.keys(ex).map(k=>({k,s:ex[k],t:lqType(ex[k][0])})).sort((a,b)=> (a.t===b.t?0:a.t==='chess'?-1:1) || a.k.localeCompare(b.k,'ko'));
  const exH=exRows.map(({k,s,t})=>{
    const gs=[...new Set(s.map(r=>laGrade(r)).filter(Boolean))].sort((a,b)=>GRADE_ORDER.indexOf(a)-GRADE_ORDER.indexOf(b));
    const sc=s.map(scoreOf).filter(v=>v!=null&&!isNaN(+v)).map(Number), av=sc.length?(sc.reduce((a,b)=>a+b,0)/sc.length).toFixed(1):'-';
    const x=laEnrOf(s), m=k.match(/^(.*?)\((.+)\)$/);
    return `<tr><td class="nm"><span class="la-dot ${t==='chess'?'c':'a'}"></span>${m?`${esc(m[1])}<span class="tg">${esc(m[2])}</span>`:esc(k)}</td><td class="mut2">${gs.length>1?gs[0]+'~'+gs[gs.length-1]:(gs[0]||'-')}</td><td>${s.length}</td><td>${av}</td><td>${x.m.enrolled}</td><td><div class="la-rate"><div class="tr"><i style="width:${Math.min(100,x.enr)}%"></i></div><b>${laPct(x.enr)}</b></div></td></tr>`;
  }).join('');
  h+=`<div class="la-grid" style="grid-template-columns:1fr 1.55fr">
    <div class="la-card"><div class="la-ct">CHESS · ACE<small>등록률</small></div><div class="la-rings">${ring('CHESS',tc,'#5b8def','#eaf0fb')}${ring('ACE',ta,'#34b27b','#e7f4ec')}</div>
      <div class="la-sep"></div><div class="la-ct s">월별<small>시험 본 달</small></div>${mk.length?`<div class="la-mc">${mc}</div><div class="la-lg"><span><i style="background:#e6e3f4"></i>응시</span><span><i style="background:#6b5fb5"></i>등록</span></div>`:'<div class="la-none">응시한 학생이 없어요</div>'}</div>
    <div class="la-card"><div class="la-ct">시험지별<small>어느 시험지를 몇 명이 봤나</small></div>${exRows.length?`<table class="la-t"><thead><tr><th>시험지</th><th>대상</th><th>응시</th><th>평균</th><th>등록</th><th>등록률</th></tr></thead><tbody>${exH}</tbody></table><div class="la-lg"><span><span class="la-dot c"></span>CHESS</span><span><span class="la-dot a"></span>ACE</span></div>`:'<div class="la-none">채점된 시험지가 없어요</div>'}</div></div>`;
  /* 학년별 / 작년과 비교 / 설명회·사유 */
  const gm={}; att.forEach(r=>{ const g=laGrade(r); if(g)(gm[g]=gm[g]||[]).push(r); });
  const gks=Object.keys(gm).sort((a,b)=>GRADE_ORDER.indexOf(a)-GRADE_ORDER.indexOf(b)), gMax=Math.max(1,...gks.map(g=>gm[g].length));
  const gh=gks.map(g=>{ const s=gm[g], e=s.filter(r=>r.enrolled==='enrolled').length; return `<div class="la-gr"><span class="g">${g}</span><div class="tk"><i style="width:${s.length/gMax*100}%;background:#e6e3f4"></i><i style="width:${e/gMax*100}%;background:#6b5fb5"></i></div><span class="p"><small>${e}/${s.length}</small>${laPct(laEnrOf(s).enr)}</span></div>`; }).join('');
  const yrs=[2,1,0].map(n=>{ const m=String(sem).match(/sem_(\d+)_(\w+)/); const id=m?'sem_'+(+m[1]-n)+'_'+m[2]:null; const s=id?laScope(id):[]; const mm=ltMetrics(s); return {id,n,att:mm.attended,enr:mm.enrolled,rate:ltRates(mm).enr,has:s.length>0}; });
  const yMax=Math.max(1,...yrs.map(y=>y.att));
  const yh=yrs.map(y=>`<div class="la-yg">${y.has?`<div class="yb" style="height:${y.att/yMax*88}%;background:#e6e3f4"><em>${y.att}</em></div><div class="yb" style="height:${y.enr/yMax*88}%;background:${y.n?'#c2bbe6':'#6b5fb5'}"><em>${y.enr}</em></div>`:'<div class="la-nod">자료 없음</div>'}</div>`).join('');
  const yl=yrs.map(y=>`<div class="${y.n?'':'cur'}">${esc(semNameFromId(y.id))}<small>${y.has?'등록률 '+laPct(y.rate):'&nbsp;'}</small></div>`).join('');
  const brf=scope.filter(r=>lqTrack(r).k==='brf'), oth=scope.filter(r=>lqTrack(r).k!=='brf');
  const tb=(l,s)=>{ const x=laEnrOf(s); return `<div class="la-tb"><div class="l">${l}</div><div class="v">${x.m.attended?laPct(x.enr):'-'}</div><div class="r">응시 ${x.m.attended} · 등록 ${x.m.enrolled}</div></div>`; };
  const ne=scope.filter(r=>r.enrolled==='not_enrolled'&&!['parent_only','canceled','noshow'].includes(r.status));
  const rc={}; LT_NOTENR_REASONS.forEach(k=>rc[k]=0);
  ne.forEach(r=>{ const v=String(r.not_enrolled_reason||'').trim(); const k=LT_NOTENR_REASONS.includes(v)?v:(v===LT_AUTO_REASON?'기간 경과(자동)':v?'직접입력':'사유 없음'); rc[k]=(rc[k]||0)+1; });
  const rk=Object.keys(rc).filter(k=>rc[k]||LT_NOTENR_REASONS.includes(k)), rMax=Math.max(1,...rk.map(k=>rc[k]));
  const rh=rk.map(k=>`<div class="la-rs"><span>${esc(k)}</span><div class="tr"><i style="width:${rc[k]/rMax*100}%"></i></div><b>${rc[k]}</b></div>`).join('');
  h+=`<div class="la-grid" style="grid-template-columns:1fr 1fr 1fr">
    <div class="la-card"><div class="la-ct">학년별<small>응시 → 등록</small></div>${gh?`<div class="la-grs">${gh}</div>`:'<div class="la-none">응시한 학생이 없어요</div>'}<div class="la-lg"><span><i style="background:#e6e3f4"></i>응시</span><span><i style="background:#6b5fb5"></i>등록</span></div></div>
    <div class="la-card"><div class="la-ct">작년과 비교<small>같은 학기</small></div><div class="la-yc">${yh}</div><div class="la-yl">${yl}</div><div class="la-lg"><span><i style="background:#e6e3f4"></i>응시</span><span><i style="background:#6b5fb5"></i>등록</span></div></div>
    <div class="la-card"><div class="la-ct">설명회 · 그 외<small>등록률</small></div><div class="la-two">${tb('설명회',brf)}${tb('그 외',oth)}</div>
      <div class="la-sep"></div><div class="la-ct s">미등록 사유<small>${ne.length}명</small></div>${rh}</div></div>`;
  /* 학년별 배정 레벨 / 결정 안 된 학생 */
  const lvm={}, lvSeen={c:new Set(),a:new Set()};
  att.forEach(r=>{ const g=laGrade(r), L=laLevel(r); if(!g||!L) return; lvSeen[L.k].add(L.lv); const o=(lvm[g]=lvm[g]||{}); o[L.k+'|'+L.lv]=(o[L.k+'|'+L.lv]||0)+1; });
  const ord=(arr,ref)=>[...arr].sort((a,b)=>{ const x=ref.indexOf(a), y=ref.indexOf(b); return (x<0?99:x)-(y<0?99:y) || a.localeCompare(b); });
  const cC=ord(lvSeen.c,LA_CHESS), cA=ord(lvSeen.a,LA_ACE), lg=Object.keys(lvm).sort((a,b)=>GRADE_ORDER.indexOf(a)-GRADE_ORDER.indexOf(b));
  let mx='';
  if(lg.length){
    const cell=(v,tot,k,top)=>{ if(!v) return '<div class="e"></div>'; const p=Math.round(v/tot*100), al=(0.14+0.62*p/100).toFixed(2), rgb=k==='a'?'52,178,123':'91,141,239';
      return `<div class="${top?'top':''}" style="background:rgba(${rgb},${al});color:${k==='a'?'#14532d':'#1e3a8a'}" title="${v}명 · ${p}%"><b>${v}<small>명</small></b><em>${p}%</em></div>`; };
    const gap=cC.length&&cA.length;
    const cols=`56px${cC.length?` repeat(${cC.length},minmax(44px,1fr))`:''}${gap?' 8px':''}${cA.length?` repeat(${cA.length},minmax(44px,1fr))`:''}`;
    mx=`<div class="la-mx" style="grid-template-columns:${cols}"><div class="gh"></div>${cC.length?`<div class="gh" style="grid-column:span ${cC.length};color:#5b8def">CHESS</div>`:''}${gap?'<div class="gh"></div>':''}${cA.length?`<div class="gh" style="grid-column:span ${cA.length};color:#34b27b">ACE</div>`:''}`;
    mx+='<div class="h"></div>'+cC.map(l=>`<div class="h">${esc(l)}</div>`).join('')+(gap?'<div class="h"></div>':'')+cA.map(l=>`<div class="h">${esc(l)}</div>`).join('');
    lg.forEach(g=>{ const o=lvm[g], tot=Object.values(o).reduce((a,b)=>a+b,0), mxv=Math.max(...Object.values(o)), tops=Object.keys(o).filter(k=>o[k]===mxv), tk=tops.length===1?tops[0]:null;
      mx+=`<div class="rl">${g}<small>${tot}명</small></div>`+cC.map(l=>cell(o['c|'+l],tot,'c',tk==='c|'+l)).join('')+(gap?'<div class="h"></div>':'')+cA.map(l=>cell(o['a|'+l],tot,'a',tk==='a|'+l)).join(''); });
    mx+=`</div><div class="la-key"><span><span class="sw"><i style="background:rgba(91,141,239,.2)"></i><i style="background:rgba(91,141,239,.45)"></i><i style="background:rgba(91,141,239,.76)"></i></span>그 학년 안에서 비율이 클수록 진하게</span><span><span class="tp"></span>그 학년에서 가장 많이 간 레벨</span></div>`;
  }
  const today=new Date(ltTodayStr()+'T00:00:00');
  const wl=pend.map(r=>({r,d:Math.round((today-new Date(String(r.reserved_date).slice(0,10)+'T00:00:00'))/86400000)})).filter(x=>!isNaN(x.d)&&x.d>=0).sort((a,b)=>b.d-a.d);
  const showBr=isAdmin&&br==='all';
  const wh=wl.slice(0,10).map(({r,d})=>{ const t=lqType(r), lab=examLabel(r);
    return `<tr><td class="nm"><a onclick="laOpen('${r.id}')">${esc(r.student_name||'')}</a></td>${showBr?`<td>${esc(bName(r.branch_id).replace(/분원$/,''))}</td>`:''}<td>${t?`<span class="la-dot ${t==='chess'?'c':'a'}"></span>`:''}${esc(lab||'-')}</td><td class="mut2">${lqDate(r)}</td><td class="dd ${d>30?'over':''}">${d}일</td><td class="ac"><a onclick="openCounselFor('${r.id}')">상담 기록</a></td></tr>`; }).join('');
  /* 배정 레벨 표는 레벨 칸이 13개까지 늘어서(체스 7 + 에이스 6) 반쪽 카드에선 잘렸다 — 한 줄을 통째로 쓴다 */
  h+=`<div class="la-card"><div class="la-ct">학년별 배정 레벨<small>이 학년 학생이 어느 레벨로 갔나</small></div>${mx||'<div class="la-none">배정된 학생이 없어요</div>'}</div>
    <div class="la-card"><div class="la-ct">결정 안 된 학생<small>시험 본 뒤 오래된 순${wl.length>10?` · ${wl.length}명 중 10명`:''}</small></div>${wl.length?`<table class="la-t wt"><colgroup>${showBr?'<col style="width:16%"><col style="width:14%"><col style="width:16%"><col style="width:22%"><col style="width:14%">':'<col style="width:20%"><col style="width:20%"><col style="width:24%"><col style="width:16%">'}<col></colgroup><thead><tr><th>이름</th>${showBr?'<th>분원</th>':''}<th>시험</th><th>시험 본 날</th><th>지난 날</th><th></th></tr></thead><tbody>${wh}</tbody></table><div class="la-note">30일이 넘으면 주황 · 이름을 누르면 조회 탭에서 열려요 · 60일이 지나면 자동으로 미등록</div>`:'<div class="la-none">모두 결정됐어요</div>'}</div>`;
  return h+`</div>`;
}
/* 결정 안 된 학생 이름 → 조회 탭에서 그 학생 상세를 연다(기간은 '전체'로 넓혀 둔다 — 지난 달 시험이면 안 보여서) */
function laOpen(id){ const r=reservations.find(x=>x.id===id); wonmuState.lqPer='all'; wonmuState.lqStat='all'; wonmuState.lqQ=r?r.student_name:''; wonmuState.lqSel=id; wonmuState.lqPage=1; ltSetTab('analysis'); }

function renderLtAnalysis(){
  const isAdmin=session.role==='admin';
  const brs=branchList();
  const anBranch=isAdmin?(wonmuState.anBranch||'all'):session.branchId;
  let periods=semesterYM(state.semId);
  if(!periods.length){ const t=new Date(); periods=[{y:t.getFullYear(),m:t.getMonth()+1,ym:`${t.getFullYear()}-${_pad(t.getMonth()+1)}`}]; }
  let sel=wonmuState.anPeriod; if(sel==null)sel=-1; if(sel>=periods.length)sel=-1;
  const ymSet=periods.map(p=>p.ym);
  const inScope=r=>{ const ym=String(r.reserved_date||'').slice(0,7); return sel<0?ymSet.includes(ym):ym===ymSet[sel]; };
  const anType=wonmuState.anType||'all';
  let scoped=reservations.filter(r=> (isAdmin?(anBranch==='all'||r.branch_id===anBranch):r.branch_id===session.branchId) && inScope(r));
  if(anType!=='all') scoped=scoped.filter(r=>examTypeOf(r)===anType);

  const m=ltMetrics(scoped);
  const passed=Math.max(0,m.attended-m.failed);
  const att=scoped.filter(isAttended);
  const periodLabel=sel<0?'학기 전체':`${periods[sel].m}월`;
  const brLabel=isAdmin?(anBranch==='all'?'전체 분원':bName(anBranch)):bName(session.branchId);

  // ---- 필터 바 ----
  let h=`<div class="an-filter">
    ${isAdmin?`<div class="pick"><span>분원</span><select onchange="anSetBranch(this.value)"><option value="all" ${anBranch==='all'?'selected':''}>전체 분원</option>${brs.map(b=>`<option value="${b.id}" ${b.id===anBranch?'selected':''}>${esc(b.name)}</option>`).join('')}</select></div>`:''}
    <div class="pick"><span>기간</span><select onchange="anSetPeriod(this.value)"><option value="-1" ${sel<0?'selected':''}>학기 전체</option>${periods.map((p,i)=>`<option value="${i}" ${i===sel?'selected':''}>${p.m}월</option>`).join('')}</select></div>
    <div class="an-seg"><button class="${anType==='all'?'on':''}" onclick="anSetType('all')">전체</button><button class="${anType==='chess'?'on':''}" onclick="anSetType('chess')">체스</button><button class="${anType==='ace'?'on':''}" onclick="anSetType('ace')">에이스</button></div>
  </div>`;

  // ---- 전형 퍼널 ----
  const mr=ltRates(m);
  const attRate=mr.att, passRate=m.attended?passed/m.attended*100:0;
  const enrOfPass=mr.conv, enrOfBook=mr.enr;   // 예약대비 = 등록÷(예약−미통과), 현황과 동일 기준
  h+=`<div class="lt-card"><div class="lt-ch"><div class="t">신입생 등록 현황 <span class="hint">예약 → 응시 → 합격 → 등록 · ${esc(brLabel)} · ${periodLabel}</span></div></div>
    <div style="padding:16px 18px 4px">
    <div class="an-funnel">
      <div class="an-fstep tipable" onmouseover="ltTip(event,'booked')" onmouseout="ltTipHide()"><div class="fl" style="color:#9f88e8">예약</div><div class="fv">${m.booked}<span class="u">명</span></div><div class="fr">&nbsp;</div></div>
      <div class="an-farrow">›</div>
      <div class="an-fstep tipable" onmouseover="ltTip(event,'attended')" onmouseout="ltTipHide()"><div class="fl" style="color:#4bb894">응시</div><div class="fv">${m.attended}<span class="u">명</span></div><div class="fr">${m.booked?'참석률 '+attRate.toFixed(0)+'%':'&nbsp;'}</div></div>
      <div class="an-farrow">›</div>
      <div class="an-fstep tipable" onmouseover="ltTip(event,'passed')" onmouseout="ltTipHide()"><div class="fl" style="color:#6f9ad6">합격</div><div class="fv">${passed}<span class="u">명</span></div><div class="fr">${m.attended?'합격률 '+passRate.toFixed(0)+'%':'&nbsp;'}</div></div>
      <div class="an-farrow">›</div>
      <div class="an-fstep tipable" onmouseover="ltTip(event,'enrolled')" onmouseout="ltTipHide()"><div class="fl" style="color:#7a5ce0">등록</div><div class="fv">${m.enrolled}<span class="u">명</span></div><div class="fr">${passed?'합격자 중 '+enrOfPass.toFixed(0)+'% · 예약대비 '+enrOfBook.toFixed(0)+'%':'&nbsp;'}</div></div>
      <div class="an-fdiv">｜</div>
      <div class="an-fstep tipable" onmouseover="ltTip(event,'waitn')" onmouseout="ltTipHide()"><div class="fl" style="color:#1f8a95">다음학기 대기</div><div class="fv" style="color:#1f8a95">${m.waitNext}<span class="u">명</span></div><div class="fr">&nbsp;</div></div>
    </div>
    <div class="an-drops">
      <div class="an-drop tipable" onmouseover="ltTip(event,'failed')" onmouseout="ltTipHide()">불합격(미통과) <b style="color:#bb4a68">${m.failed}</b></div>
      <div class="an-drop tipable" onmouseover="ltTip(event,'notenr')" onmouseout="ltTipHide()">합격했지만 미등록 <b style="color:#e2953f">${m.notEnr}</b></div>
      <div class="an-drop tipable" onmouseover="ltTip(event,'noshow')" onmouseout="ltTipHide()">노쇼 <b>${m.noshow}</b></div>
      <div class="an-drop tipable" onmouseover="ltTip(event,'canceled')" onmouseout="ltTipHide()">취소 <b>${m.canceled}</b></div>
      <div class="an-drop tipable" onmouseover="ltTip(event,'parent')" onmouseout="ltTipHide()">학부모만 참석 <b>${m.parentOnly}</b></div>
    </div></div></div>`;

  // ---- 시험 종류별 응시 현황 (실제 시험지 기준) — 평균도 시험지별로만 ----
  const examAgg={}; att.forEach(r=>{ const k=examLabel(r); if(!k)return; if(!examAgg[k])examAgg[k]={n:0,pass:0,enr:0,scores:[],grades:{}}; examAgg[k].n++; if(r.enrolled!=='failed')examAgg[k].pass++; if(r.enrolled==='enrolled')examAgg[k].enr++; const s=scoreOf(r); if(s!=null)examAgg[k].scores.push(s); const gk=gradeTxt(r.grade); if(gk)examAgg[k].grades[gk]=(examAgg[k].grades[gk]||0)+1; });
  const metaKeys=EXAM_META.map(m=>m.k);
  const extraKeys=Object.keys(examAgg).filter(k=>!metaKeys.includes(k));
  const examRows=[...EXAM_META.filter(m=>examAgg[m.k]), ...extraKeys.map(k=>({k,g:'기타',t:'ace'}))].filter(m=>examAgg[m.k]);
  const EX_PER=12; const exPages=Math.max(1,Math.ceil(examRows.length/EX_PER)); let exPg=Math.min(Math.max(0,wonmuState.anExamPage||0),exPages-1);
  const exSlice=examRows.slice(exPg*EX_PER,(exPg+1)*EX_PER);
  h+=`<div class="an-grid2 an-grid-exam">`;
  h+=`<div class="lt-card"><div class="lt-ch"><div class="t">시험 종류별 응시 현황 <span class="hint">어느 시험지를 어느 학년이 봤나 · 실제 시험 기준</span></div></div>
    <div class="apptbl-wrap"><table class="apptbl an-tbl"><thead><tr><th>시험 종류</th><th>대상 학년</th><th class="r">응시</th><th class="r">평균</th><th class="r">합격</th><th class="r">등록</th></tr></thead><tbody>`;
  if(!examRows.length) h+=`<tr><td colspan="6" style="text-align:center;color:#a9a2b6;padding:20px">채점된 응시 데이터가 없어요.</td></tr>`;
  exSlice.forEach(m=>{ const a=examAgg[m.k];
    const avg=a.scores.length?(a.scores.reduce((x,y)=>x+y,0)/a.scores.length).toFixed(1):'·';
    const ge=Object.entries(a.grades||{}).sort((x,y)=>y[1]-x[1]);
    let gradeCell;
    if(/~/.test(m.g)){   // 체스: 설계범위 + 최다(동률이면 나란히) 박스
      let badge='';
      if(ge.length){ const tc=ge[0][1]; const tops=ge.filter(e=>e[1]===tc).map(e=>e[0]);
        const txt = tops.length===1 ? '최다 '+esc(tops[0]) : esc(tops.slice(0,3).join('·'))+(tops.length>3?' 외':'');
        badge=` <span class="grade-badge">${txt}</span>`; }
      gradeCell = esc(m.g)+badge;
    } else {   // 에이스: 학년 고정 — 박스 하나
      gradeCell = `<span class="grade-badge">${esc(ge[0]?ge[0][0]:m.g)}</span>`;
    }
    h+=`<tr><td class="nm">${esc(m.k)} <span class="typetag ${m.t}" style="margin-left:5px">${m.t==='ace'?'에이스':'체스'}</span></td><td class="subc">${gradeCell}</td><td class="r"><b>${a.n}</b></td><td class="r">${avg}</td><td class="r">${a.pass}</td><td class="r">${a.enr}</td></tr>`;
  });
  h+=`</tbody></table></div>${anPager(exPg,examRows.length,EX_PER,'anExamPg')}</div>`;

  // ---- 배정 레벨 분포 (카드 현황판 · 인원 많은 순 · 6개씩 페이지) ----
  const lvAgg={}; att.forEach(r=>{ const t=examTypeOf(r); const lv=levelOf(r); if(t&&lv){ const k=t+'|'+lv; if(!lvAgg[k])lvAgg[k]={lv,t,n:0,enr:0}; lvAgg[k].n++; if(r.enrolled==='enrolled')lvAgg[k].enr++; } });
  const lvList=Object.values(lvAgg).sort((a,b)=> b.n-a.n || String(a.lv).localeCompare(String(b.lv)));
  const lvTotal=lvList.reduce((s,x)=>s+x.n,0);
  const LV_PER=6; const lvPages=Math.max(1,Math.ceil(lvList.length/LV_PER)); let lvPg=Math.min(Math.max(0,wonmuState.anLevelPage||0),lvPages-1);
  const lvSlice=lvList.slice(lvPg*LV_PER,(lvPg+1)*LV_PER);
  h+=`<div class="lt-card"><div class="lt-ch"><div class="t">배정 레벨 분포 <span class="hint">많은 순 · 레벨 ${lvList.length}종</span></div></div>`;
  if(!lvList.length){ h+=`<div class="empty-msg">성적 데이터가 없어요.</div>`; }
  else{
    h+=`<div class="lvgrid">`;
    lvSlice.forEach(x=>{ const pct=lvTotal?Math.round(x.n/lvTotal*100):0;
      h+=`<div class="lvcard ${x.t}"><div class="lvc-top"><span class="lname">${esc(x.lv)}</span><span class="ltag ${x.t==='ace'?'a':'c'}">${x.t==='ace'?'에이스':'체스'}</span></div><div class="lbig">${x.n}<small>명</small></div><div class="lsub">비율 ${pct}% · 등록 ${x.enr}</div></div>`;
    });
    h+=`</div>${anPager(lvPg,lvList.length,LV_PER,'anLevelPg')}`;
  }
  h+=`</div>`;
  h+=`</div>`;   // an-grid-exam 닫기

  // ---- 응시자 상세 (시험지별 등수 — D1·D2… 각 시험지 안에서 순위) ----
  const scoredByExam={};
  att.forEach(r=>{ const k=examLabel(r); const s=scoreOf(r); if(k&&s!=null){ (scoredByExam[k]=scoredByExam[k]||[]).push({id:r.id,s}); } });
  Object.keys(scoredByExam).forEach(k=>scoredByExam[k].sort((a,b)=>b.s-a.s));
  const rankOf=r=>{ const k=examLabel(r); const s=scoreOf(r); if(!k||s==null) return null; const arr=scoredByExam[k]||[]; const i=arr.findIndex(x=>x.id===r.id); return i<0?null:{rank:i+1,total:arr.length}; };
  const anGrade=wonmuState.anGrade||'all';
  const gradeOpts=[...new Set(att.map(r=>gradeTxt(r.grade)).filter(Boolean))].sort(gradeSort);
  const listRows=att.slice()
    .filter(r=> anGrade==='all' || gradeTxt(r.grade)===anGrade)
    .sort((a,b)=> (String(a.reserved_date)+String(a.reserved_time||'')).localeCompare(String(b.reserved_date)+String(b.reserved_time||'')));
  anLastRows=listRows;

  h+=`<div class="lt-card"><div class="lt-ch"><div class="t">응시자 상세 <span class="hint">${listRows.length}명 · 시험지 내 등수</span></div><div class="lt-ch-r">
    <div class="pick"><span>학년</span><select onchange="anSetGrade(this.value)"><option value="all" ${anGrade==='all'?'selected':''}>전체 학년</option>${gradeOpts.map(g=>`<option value="${esc(g)}" ${g===anGrade?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
    <button class="lt-xlsxbtn" onclick="anExportCsv()"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>엑셀(CSV)</button></div></div>`;
  if(!listRows.length){ h+=`<div class="empty-msg">해당 학년 응시자가 없어요.</div>`; }
  else{
    const isAdmin=session.role==='admin';
    const LST_PER=10; const lstPages=Math.max(1,Math.ceil(listRows.length/LST_PER)); let lstPg=Math.min(Math.max(0,wonmuState.anListPage||0),lstPages-1);
    const lstSlice=listRows.slice(lstPg*LST_PER,(lstPg+1)*LST_PER);
    h+=`<div class="apptbl-wrap"><table class="apptbl"><thead><tr><th>날짜</th>${isAdmin?'<th>분원</th>':''}<th>학생</th><th>학교·학년</th><th>시험지</th><th>배정레벨</th><th class="r">총점</th><th class="r">시험지 내 등수</th><th>합격</th><th>등록</th></tr></thead><tbody>`;
    lstSlice.forEach(r=>{
      const dstr=String(r.reserved_date||'').slice(5).replace('-','/').replace(/^0/,'');
      const t=examTypeOf(r); const el=examLabel(r); const s=scoreOf(r); const lv=levelOf(r); const rk=rankOf(r);
      const meta=[esc(r.school||''),gradeTxt(r.grade)].filter(Boolean).join(' · ')||'·';
      const passTag = r.enrolled==='failed' ? '<span class="st fail">불합격</span>' : '<span class="st pass">합격</span>';
      const enrTag = r.enrolled==='enrolled'?'<span class="st enroll">등록</span>':r.enrolled==='not_enrolled'?'<span class="st noenr">미등록</span>':r.enrolled==='waiting_next'?'<span class="st waitn">다음학기대기</span>':r.enrolled==='failed'?'<span class="mut">–</span>':'<span class="mut">대기</span>';
      h+=`<tr><td class="dt">${dstr}</td>${isAdmin?`<td class="subc">${esc(bName(r.branch_id))}</td>`:''}<td class="stu">${esc(r.student_name||'')}${r.student_code?`<span class="code">${esc(r.student_code)}</span>`:''}</td>
        <td class="subc">${meta}</td>
        <td>${el?`<span class="typetag ${t||'ace'}">${esc(el)}</span>`:'<span class="mut">·</span>'}</td>
        <td class="subc">${lv?esc(lv):'<span class="mut">·</span>'}</td>
        <td class="r">${s!=null?s:'<span class="mut">·</span>'}</td>
        <td class="r">${rk?`<span class="rankpill">${rk.rank} / ${rk.total}</span>`:'<span class="mut">·</span>'}</td>
        <td>${passTag}</td><td>${enrTag}</td></tr>`;
    });
    h+=`</tbody></table></div>${anPager(lstPg,listRows.length,LST_PER,'anListPg')}`;
  }
  h+=`</div>`;
  return h;
}
function anExportCsv(){
  const head=['날짜','학생','학생코드','학교','학년','시험지','배정레벨','총점','시험지내등수','합격여부','등록여부'];
  const enrK={enrolled:'등록',not_enrolled:'미등록',waiting_next:'다음학기대기',failed:'불합격',pending:'대기'};
  const scoredByExam={};
  anLastRows.forEach(r=>{ const k=examLabel(r); const s=scoreOf(r); if(k&&s!=null){ (scoredByExam[k]=scoredByExam[k]||[]).push({id:r.id,s}); } });
  Object.keys(scoredByExam).forEach(k=>scoredByExam[k].sort((a,b)=>b.s-a.s));
  const rows=anLastRows.map(r=>{ const k=examLabel(r); const s=scoreOf(r); let rk=''; if(k&&s!=null){ const arr=scoredByExam[k]; const i=arr.findIndex(x=>x.id===r.id); if(i>=0) rk=`${i+1}/${arr.length}`; }
    return [String(r.reserved_date||'').slice(0,10), r.student_name||'', r.student_code||'', r.school||'', gradeTxt(r.grade), k||'', levelOf(r), s!=null?s:'', rk, r.enrolled==='failed'?'불합격':'합격', enrK[r.enrolled||'pending']||''];
  });
  const csv=[head,...rows].map(row=>row.map(c=>{ c=String(c==null?'':c); return /[",\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c; }).join(',')).join('\r\n');
  const blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download='레벨테스트_응시자.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  toast('응시자 명단을 내려받았어요 ✓');
}

/* 인원현황(renderInwon 등) → inwon.js 로 분리됨 */

let ltDrafts={}, ltDraftOk=true;   // reservation_id → 성적 입력 임시 저장 { exam_key, wtype, interview:{speaking:{L:'B',..}} }
let ltResults={};   // reservation_id → { id, assigned_level, total_score }
/* 서버는 한 번에 1000줄까지만 준다(Supabase 기본). 예전 레벨테스트 불러오기는 한 번만 불러서, 예약이 1000건을 넘자
   **뒤쪽(새로 들어온 11월 예약)이 조용히 잘렸다** — 손영우·오주원이 응시자 상세 검색에 안 뜬 원인으로 의심된다.
   성적(level_test_results)도 오래된 순으로 1000건만 와서 새 성적이 빠질 수 있었다. 1000줄씩 이어서 전부 받는다. */
async function sbSelectAll(table, cols, orderCol){
  const PAGE=1000; let all=[], from=0;
  while(true){
    let q=sb.from(table).select(cols);
    if(orderCol) q=q.order(orderCol,{ascending:true}).order('id',{ascending:true});   // 줄 순서가 매번 같아야 페이지 사이에 빠지거나 겹치지 않는다
    const { data, error }=await q.range(from, from+PAGE-1);
    if(error) throw error;
    const chunk=data||[]; all=all.concat(chunk);
    if(chunk.length<PAGE) break; from+=PAGE;
  }
  return all;
}
async function loadLtResults(){
  try{
    initSupabase();
    const data = await sbSelectAll('level_test_results','id,reservation_id,assigned_level,total_score,report_type,exam_key,created_at,dv:result_json->>dataVersion,wt:result_json->rubrics->writing->>type','created_at');
    ltResults={};
    (data||[]).forEach(r=>{ if(r.reservation_id) ltResults[r.reservation_id]=r; });  // 같은 예약 여러개면 최신 유지
    /* 성적 입력 화면에서 미리 고른 시험지·Writing 유형·인터뷰 입력(임시). 표가 없으면(SQL 전) 조용히 비워 둔다. */
    ltDrafts={}; ltDraftOk=true;
    try{ const dr=await sb.from('lt_interview_drafts').select('*').range(0,4999); if(dr.error) throw dr.error; (dr.data||[]).forEach(x=>{ ltDrafts[x.reservation_id]=x; }); }
    catch(e){ ltDraftOk=false; console.warn('임시 저장 표를 못 읽음', e&&e.message); }
  }catch(e){ console.error('성적 로드 실패', e); }
}
async function ensureReservations(){
  try{
    initSupabase();
    reservations = await sbSelectAll('level_test_reservations','*','id');
  }catch(e){ console.error('예약 로드 실패', e); toast('예약을 불러오지 못했어요','err'); reservations=[]; }
  await loadLtResults();
  await loadCounselLogs();
  await loadDelLogs();
  await loadExamDays();
  bookState.loaded=true;
  ltAutoNotEnrolled();   // 오래된 '대기'를 미등록으로 — 기다리지 않고 화면은 먼저 그린다
}
/* ── 대기 → 미등록 자동 정리 ───────────────────────────────────────
   시험은 봤는데(참석) 등록 여부를 안 정한 '대기'가 몇 달이고 남아 있으면 등록률 분모에 계속 끼고
   응시자 상세도 지저분해진다. 시험 본 날로부터 LT_PENDING_DAYS 일이 지나면 '미등록'으로 돌린다(운영자 결정: 60일).
   · 분원 계정이 레벨테스트를 열 때 자기 분원 몫만 처리한다(본사·뷰어는 안 함 — 전 분원이 한꺼번에 바뀌면 안 되고, 서버에 몰래 도는 게 없다).
   · '예약'만 해두고 안 온 건(노쇼 후보)·취소·학부모상담은 건드리지 않는다. 참석(attended)한 대기만.
   · 사유는 LT_AUTO_REASON 으로 남겨 사람이 정한 미등록과 구분한다. 나중에 그 학생이 명단에 올라오면 학사관리 쪽
     ltSplit 이 이 표시가 붙은 건을 다시 '등록완료'로 되살린다(inwon-app/app.js — 두 파일 값이 같아야 한다).
   · 이미 이 분원 명단에 신규·복귀로 올라온 이름이면 건너뛴다 — 등록했는데 예약이 못 붙어 '대기'로 남은 학생을
     미등록으로 잘못 돌리면 등록률이 깎인다. */
const LT_PENDING_DAYS=60;
const LT_AUTO_REASON='기간 경과(자동)';
async function ltAutoNotEnrolled(){
  try{
    if(!session||session.role==='admin'||!session.branchId||!curCanEdit()||!db||!(db.students||[]).length) return;
    const cut=new Date(); cut.setHours(0,0,0,0); cut.setDate(cut.getDate()-LT_PENDING_DAYS);
    const cutS=cut.getFullYear()+'-'+String(cut.getMonth()+1).padStart(2,'0')+'-'+String(cut.getDate()).padStart(2,'0');
    const norm=v=>String(v||'').replace(/\s/g,'').toLowerCase();
    const reg=new Set();
    (db.semesterRecords||[]).forEach(x=>{
      if(x.branchId!==session.branchId||x.status!=='active'||(x.kind||'regular')==='exam') return;
      if(x.origin!=='new'&&x.origin!=='return') return;
      const s=getStudent(x.studentId); if(s) reg.add(norm(s.name));
    });
    const hit=reservations.filter(r=> r.branch_id===session.branchId && r.status==='attended'
      && (!r.enrolled||r.enrolled==='pending') && String(r.reserved_date||'').slice(0,10)<cutS
      && !reg.has(norm(r.student_name)));
    if(!hit.length) return;
    const ids=hit.map(r=>r.id);
    /* 전형 현황은 '어느 학기 대기였다가 안 왔는지'를 wait_semester 로 센다 — 손으로 미등록 처리할 때와 같게 남긴다 */
    for(const r of hit){
      const { data, error } = await sb.from('level_test_reservations')
        .update({ enrolled:'not_enrolled', not_enrolled_reason:LT_AUTO_REASON, wait_semester:r.wait_semester||resNextSemId(r) })
        .eq('id',r.id).select();
      if(error) throw error;
      const i=reservations.findIndex(x=>x.id===r.id); if(i>=0 && data && data[0]) reservations[i]=data[0];
    }
    toast(`시험 본 지 ${LT_PENDING_DAYS}일 지난 대기 ${ids.length}명을 미등록으로 정리했어요 (사유: ${LT_AUTO_REASON})`,'ok');
    if(state.view==='wonmu') renderWonmuBody();
  }catch(e){ console.warn('대기 → 미등록 자동 정리 건너뜀', e); }
}
/* ── 레벨테스트 상담 기록 ────────────────────────────────────────────
   iMS 임시등록이 막혀서(2026-08-28) 등록 전 문의자의 상담을 남길 데가 없어졌다.
   응시자 표를 새로 만들지 않고, 이미 있는 예약(level_test_reservations)에 상담만 얹는다.
   사람은 '연락처 + 이름' 으로 묶는다 — 번호만으로 묶으면 형제자매가 한 사람이 된다. */
let counselLogs=[];
async function loadCounselLogs(){
  try{
    initSupabase();
    const { data, error } = await sb.from('lt_counsel_logs').select('*');
    if(error) throw error;
    counselLogs = data||[];
  }catch(e){ console.warn('상담 기록 로드 실패(표가 아직 없을 수 있음)', e.message||e); counselLogs=[]; }
}
const phNorm = p => String(p||'').replace(/\D/g,'');
/* 같은 사람의 응시 전부 — 최근이 먼저 */
function ltVisits(r){
  const pn=phNorm(r.parent_phone), nm=(r.student_name||'').trim();
  const same = pn
    ? reservations.filter(x=> phNorm(x.parent_phone)===pn && (x.student_name||'').trim()===nm)
    : reservations.filter(x=> x.branch_id===r.branch_id && (x.student_name||'').trim()===nm && (x.student_code||'')===(r.student_code||''));
  return same.sort((a,b)=> String(b.reserved_date).localeCompare(String(a.reserved_date)));
}
/* 같은 번호를 쓰는 다른 이름 — 형제자매. 합치지 않고 옆에 걸어만 둔다. */
function ltFamily(r){
  const pn=phNorm(r.parent_phone); if(!pn) return [];
  const nm=(r.student_name||'').trim();
  return [...new Set(reservations.filter(x=> phNorm(x.parent_phone)===pn && (x.student_name||'').trim()!==nm)
    .map(x=>(x.student_name||'').trim()).filter(Boolean))];
}
function ltLogsOf(resId){ return counselLogs.filter(c=>c.reservation_id===resId).sort((a,b)=> String(a.at).localeCompare(String(b.at))); }
function ltLogCount(r){ return ltVisits(r).reduce((n,x)=> n+ltLogsOf(x.id).length, 0); }
async function saveCounselLog(row){
  if(!curCanEdit()){ toast('뷰어 계정은 수정 권한이 없습니다','err'); return false; }
  try{
    initSupabase();
    const { data, error } = await sb.from('lt_counsel_logs').insert(row).select();
    if(error) throw error;
    if(data && data[0]) counselLogs.push(data[0]);
    return true;
  }catch(e){
    console.error('상담 저장 실패', e);
    toast('저장 실패: '+(e.message||e)+' — sql/lt_counsel_logs.sql 을 실행했는지 확인하세요','err');
    return false;
  }
}
let delLogs=[];   // 예약 삭제 기록 (감사용)
async function loadDelLogs(){
  try{
    initSupabase();
    const { data, error } = await sb.from('level_test_deletion_logs').select('*').order('deleted_at',{ascending:false}).limit(300);
    if(error) throw error;
    delLogs = data||[];
  }catch(e){ console.error('삭제기록 로드 실패', e); delLogs=[]; }  // 테이블 없거나 실패해도 앱은 계속
}

/* ── 재방문 감지 ─────────────────────────────────────────────────────
   연락처를 다 치는 순간 폼 아래에 인라인으로 뜬다. 모달로 띄우면 예약 넣는 흐름이 끊긴다. */
/* 같은 사람이 두 번 이상 왔으면 이름 옆에 표시. 형제자매는 합치지 않고 옆에 걸어만 둔다. */
function ltVisitTag(r){
  let h='';
  const v=ltVisits(r).length;
  if(v>1) h+='<span class="lt-re">재방문 '+v+'회</span>';
  const fam=ltFamily(r);
  if(fam.length) h+='<span class="lt-fam" title="같은 연락처를 쓰는 다른 학생입니다">가족 '+esc(fam[0])+(fam.length>1?' 외 '+(fam.length-1):'')+'</span>';
  return h;
}
function ltCsCell(r){
  const n=ltLogCount(r);
  return n ? '<button class="lt-cs" onclick="event.stopPropagation();openCounselFor(\''+r.id+'\')">상담 '+n+'건</button>'
           : '<button class="lt-cs empty" onclick="event.stopPropagation();openCounselFor(\''+r.id+'\')">＋ 기록</button>';
}
function ltRevisitCheck(){
  const host=$('bkRevisit'); if(!host) return;
  const pn=phNorm(($('bk_phone')||{}).value), nm=String((($('bk_name')||{}).value)||'').trim();
  if(pn.length<8){ host.innerHTML=''; return; }
  const brId = bookState.branchId && bookState.branchId!=='all' ? bookState.branchId : session.branchId;
  const same = reservations.filter(r=> phNorm(r.parent_phone)===pn && (session.role==='admin'||r.branch_id===brId));
  if(!same.length){ host.innerHTML=''; return; }
  const mine = same.filter(r=> (r.student_name||'').trim()===nm);
  const fam  = [...new Set(same.filter(r=>(r.student_name||'').trim()!==nm).map(r=>(r.student_name||'').trim()).filter(Boolean))];
  if(mine.length){
    const last = mine.slice().sort((a,b)=> String(b.reserved_date).localeCompare(String(a.reserved_date)))[0];
    const n = mine.reduce((c,r)=> c+ltLogsOf(r.id).length, 0);
    host.innerHTML = '<div class="lt-hit"><span class="ic">!</span>'
      +'<div class="tx"><b>'+esc(nm)+' 학생, 전에 왔던 기록이 있습니다</b>'
      +'<p>응시 '+mine.length+'회 · 최근 '+esc(edDs(last.reserved_date))+(n?' · 상담 '+n+'건':'')+'</p></div>'
      +'<div class="ac"><button class="lt-hit-b" onclick="openCounselFor(\''+last.id+'\')">지난 이력 보기</button>'
      +'<button class="lt-hit-b gh" onclick="ltRevisitDismiss()">다른 학생입니다</button></div></div>';
  }else{
    const first = same.find(r=> (r.student_name||'').trim()===fam[0]);
    host.innerHTML = '<div class="lt-hit fam"><span class="ic">!</span>'
      +'<div class="tx"><b>같은 번호로 '+fam.map(esc).join(', ')+' 기록이 있습니다</b>'
      +'<p>형제자매면 그대로 진행하세요. 두 사람은 따로 관리됩니다.</p></div>'
      +(first?'<div class="ac"><button class="lt-hit-b gh" onclick="openCounselFor(\''+first.id+'\')">'+esc(fam[0])+' 이력 보기</button></div>':'')+'</div>';
  }
}
function ltRevisitDismiss(){ const h=$('bkRevisit'); if(h) h.innerHTML=''; }

/* ── 상담 이력 모달 ─────────────────────────────────────────────────── */
let csKind='전화';
function csSetKind(k){ csKind=k; document.querySelectorAll('#csKinds .k').forEach(b=>b.classList.toggle('on', b.dataset.k===k)); }
function csClose(){ const m=$('csModal'); if(m) m.remove(); }
function openCounselFor(resId){
  const r=reservations.find(x=>x.id===resId); if(!r){ toast('예약을 찾을 수 없습니다','err'); return; }
  const visits=ltVisits(r), fam=ltFamily(r), latest=visits[0]||r;
  const tot=visits.reduce((n,x)=>n+ltLogsOf(x.id).length,0);
  const body = visits.map(v=>{
    const lg=ltLogsOf(v.id);
    const meta=[esc(v.school||''), gradeTxt(v.grade)].filter(Boolean).join(' · ');
    const lv=levelOf(v), pt=scoreOf(v);
    return '<div class="cs-ev '+(v.enrolled==='enrolled'?'enr':v.enrolled==='not_enrolled'?'not':v.status==='noshow'?'no':v.enrolled==='waiting_next'?'wait':'')+'">'
      +'<div class="cs-eh"><b>'+esc(edDs(v.reserved_date))+'</b><span>'+esc(String(v.reserved_time||'').slice(0,5))+'</span>'
      + statusBadge(v) + enrBadgeStatic(v) +'</div>'
      +'<div class="cs-em">'+(meta||'·')+(pt!=null?' · '+esc(lv||'')+' '+pt+'점':'')+'</div>'
      +(lg.length?'<div class="cs-logs">'+lg.map(l=>'<div class="cs-log">'
          +'<div class="h"><span class="k">'+esc(l.kind||'')+'</span><span class="w">'+esc(l.at||'')+(l.staff?' · '+esc(l.staff):'')+'</span></div>'
          +'<p>'+esc(l.memo||'')+'</p></div>').join('')+'</div>':'')
      +'</div>';
  }).join('');
  const kinds=['전화','문자','방문','기타'].map(k=>'<button class="k'+(k===csKind?' on':'')+'" data-k="'+k+'" onclick="csSetKind(\''+k+'\')">'+k+'</button>').join('');
  csClose();
  const m=document.createElement('div'); m.id='csModal'; m.className='cs-modal';
  m.innerHTML='<div class="cs-back" onclick="csClose()"></div><div class="cs-panel">'
    +'<div class="cs-head"><div><div class="cs-t">'+esc(r.student_name||'')+'</div>'
    +'<div class="cs-sub">'+[esc(r.school||''),gradeTxt(r.grade),esc(r.parent_phone||'')].filter(Boolean).join(' · ')
    +' · 응시 '+visits.length+'회 · 상담 '+tot+'건'+(fam.length?' · 가족 '+fam.map(esc).join(', '):'')+'</div></div>'
    +'<button class="cs-x" onclick="csClose()">✕</button></div>'
    +'<div class="cs-body"><div class="cs-tl">'+body+'</div>'
    +(curCanEdit()?'<div class="cs-add"><div class="r1" id="csKinds">'+kinds+'</div>'
      +'<textarea id="csMemo" placeholder="상담 내용을 적어주세요. ('+esc(edDs(latest.reserved_date))+' 응시 건에 붙습니다)"></textarea>'
      +'<div class="r2"><button class="cs-save" onclick="csSubmit(\''+latest.id+'\')">상담 기록 남기기</button></div></div>':'')
    +'</div></div>';
  document.body.appendChild(m);
  const ta=$('csMemo'); if(ta) ta.focus();
}
/* 등록 여부를 읽기 전용 뱃지로 (표의 드롭다운과 달리 모달에선 고르지 않는다) */
function enrBadgeStatic(r){
  const m={enrolled:['등록완료','b-enr'],not_enrolled:['미등록','b-not'],failed:['미통과','b-fail'],waiting_next:['다음학기 대기','b-wait']}[r.enrolled];
  return m ? '<span class="cs-en '+m[1]+'">'+m[0]+'</span>' : '';
}
async function csSubmit(resId){
  const ta=$('csMemo'); const memo=String((ta&&ta.value)||'').trim();
  if(!memo){ toast('상담 내용을 적어주세요','err'); if(ta) ta.focus(); return; }
  const r=reservations.find(x=>x.id===resId); if(!r) return;
  const d=new Date();
  const at = d.getFullYear()+'-'+_pad(d.getMonth()+1)+'-'+_pad(d.getDate())+' '+_pad(d.getHours())+':'+_pad(d.getMinutes());
  const ok = await saveCounselLog({ id:uid('cl'), reservation_id:r.id, branch_id:r.branch_id,
    phone_norm:phNorm(r.parent_phone)||null, student_name:r.student_name||null,
    at, kind:csKind, staff:(session&&(session.teacherName||session.username))||null, memo });
  if(ok){ toast('상담 기록을 남겼습니다 ✓'); openCounselFor(resId); renderWonmuBody(); }
}
/* ---------- 전체화면 창(.lt-overlay) 상단바에 '새로고침' 자동으로 붙이기 (2026-12-02 운영자 요청) ----------
   신입생 안내·진급 OT·시험채점·레벨테스트처럼 버튼을 눌러 새 창으로 뜨는 화면은 주소창이 없어서 새로고침을 못 눌렀다.
   브라우저 전체를 새로고침하면 로그인·화면 위치까지 처음으로 돌아가니, 그 창의 iframe 만 다시 읽는다.
   창을 만드는 곳(openGuide·openOt·openExam·ltOverlay)마다 따로 넣지 않고, 창이 생길 때 한 번에 붙인다 — 새 창을 만들어도 자동으로 붙는다. */
function ovReload(btn){
  const box=btn.closest('.lt-overlay,.iw-fs,.bk-fs'); const fr=box&&box.querySelector('iframe'); if(!fr) return;
  if(!confirm('이 창을 새로고침할까요?\n저장하지 않은 입력은 사라집니다.')) return;
  try{ fr.contentWindow.location.reload(); }catch(e){ fr.src=fr.src; }
}
/* 상단바 종류 셋: 오버레이(.lt-ov-bar) · 인원현황·시상관리·교재리스트(.iw-fs-bar) · 교재관리·운영비·거래업체(.bk-fs-bar).
   인원현황 쪽은 로그인을 sessionStorage 로 넘기고 현재 화면은 주소 뒤 #/… 에 들어 있어서, iframe 만 다시 읽어도 로그인과 보던 화면이 그대로다. */
function ovAddReload(bar){
  if(bar.querySelector('.ov-reload')) return;
  const back=bar.querySelector('button');
  const b=document.createElement('button'); b.type='button'; b.className=(back?back.className:'lt-ov-close')+' ov-reload'; b.textContent='\u21BB 새로고침';
  b.title='이 창만 다시 불러옵니다 (방금 올린 파일·고친 내용 반영)'; b.onclick=function(){ ovReload(b); };
  const open=bar.querySelector('.lt-ov-open,.iw-fs-open,.bk-fs-open');
  if(open) bar.insertBefore(b, open); else { b.style.marginLeft='auto'; bar.appendChild(b); }
}
let _ovRaf=0;
new MutationObserver(function(){
  if(_ovRaf) return;
  _ovRaf=requestAnimationFrame(function(){ _ovRaf=0;
    document.querySelectorAll('.lt-ov-bar,.iw-fs-bar,.bk-fs-bar').forEach(function(bar){ if(bar.parentElement && bar.parentElement.querySelector(':scope > iframe')) ovAddReload(bar); });
  });
}).observe(document.body,{childList:true,subtree:true});

/* ---------- 시험채점 전체화면 오버레이 (grader.html을 iframe으로 꽉 차게) ---------- */
function openExam(){
  /* 허브 미리보기(hub-morph.js)에서 'AT 답안입력' 같은 칸을 누르면 grader 가 그 화면으로 바로 연다(&start=AT|answer) — 한 번 쓰고 비운다 */
  const _st=window.EXAM_START||''; window.EXAM_START='';
  const _gq=(_st?'start='+encodeURIComponent(_st)+'&':'')+'sem='+encodeURIComponent(state.semId||'')+'&role='+encodeURIComponent(session.role||'')+'&branch='+encodeURIComponent(session.branchId||'')+'&user='+encodeURIComponent(session.teacherName||session.username||'')+'&v='+Date.now();
  let ov=document.getElementById('examOverlay');
  if(!ov){ ov=document.createElement('div'); ov.id='examOverlay'; document.body.appendChild(ov); }
  ov.className='lt-overlay';
  // 인원현황·교재관리와 동일한 형태의 상단바: ‹ 시험 홈 (이전페이지로) · 제목 · 새 탭으로 열기
  ov.innerHTML='<div class="lt-ov-bar">'
    +'<button class="lt-ov-close" onclick="examBack()">‹ 시험 홈</button>'
    +'<span class="lt-ov-title">시험채점</span>'
    +'<a class="lt-ov-open" href="grader.html?'+_gq+'" target="_blank" rel="noopener" style="margin-left:auto;font-size:12px;font-weight:700;color:#8b6ee8;text-decoration:none">새 탭으로 열기 ↗</a>'
    +'</div>'
    +'<iframe class="lt-ov-frame" src="grader.html?'+_gq+'" title="시험채점" allow="clipboard-write"></iframe>';
  document.body.style.overflow='hidden';
}
function closeExam(){ const ov=document.getElementById('examOverlay'); if(ov) ov.remove(); document.body.style.overflow=''; }
/* 시험채점 상단바 '‹ 원무 홈' — 오버레이 닫고 원무 홈(허브)으로 복귀 (인원현황/교재관리와 동일한 동작) */
function examBack(){
  closeExam();
  state.view='wonmu'; wonmuState.group='exam'; wonmuState.view='hub';
  if(typeof buildSidebar==='function') buildSidebar();
  render(); window.scrollTo(0,0);
}

/* ---------- 레벨테스트 채점/열람 오버레이 (leveltest/ 미니앱을 iframe으로) ---------- */
function ltOverlay(src){
  let ov=document.getElementById('ltOverlay');
  if(!ov){ ov=document.createElement('div'); ov.id='ltOverlay'; document.body.appendChild(ov); }
  ov.className='lt-overlay';
  ov.innerHTML=`<div class="lt-ov-bar"><button class="lt-ov-close" onclick="closeLevelTest()">‹ 닫기</button><span class="lt-ov-title">레벨테스트</span></div><iframe class="lt-ov-frame" src="${src}"></iframe>`;
  document.body.style.overflow='hidden';
}
function closeLevelTest(){ const ov=document.getElementById('ltOverlay'); if(ov) ov.remove(); document.body.style.overflow=''; }
function openScoreTest(rid){
  const r=reservations.find(x=>x.id===rid); if(!r){ toast('예약을 찾을 수 없어요','err'); return; }
  const pk=ltPick(r.id), q=new URLSearchParams({ rid:r.id, code:r.student_code||'', name:r.student_name||'', school:r.school||'', grade:r.grade||'', date:String(r.reserved_date||'').slice(0,10), branch:r.branch_id||'' });
  if(pk.exam) q.set('exam',pk.exam); if(pk.wtype) q.set('wtype',pk.wtype);
  if(LT_OLD_PAPER_RIDS.indexOf(r.id)>=0) q.set('paper','v1');
  const sp=(ltDrafts[r.id]&&ltDrafts[r.id].interview&&ltDrafts[r.id].interview.speaking)||{}, iv=Object.keys(sp).map(k=>k+':'+sp[k]).join(',');
  if(iv) q.set('iv',iv);
  const an=(ltDrafts[r.id]&&ltDrafts[r.id].interview&&ltDrafts[r.id].interview.answers)||{};
  if(Object.keys(an).length) q.set('ans',JSON.stringify(an));
  const wg=(ltDrafts[r.id]&&ltDrafts[r.id].interview&&ltDrafts[r.id].interview.wgrades)||{}, wgs=pk.wtype&&wg[pk.wtype];
  if(wgs&&wgs.some(Boolean)) q.set('wg',JSON.stringify(wgs));
  ltOverlay('leveltest/index.html?'+q.toString());
}
function openScoreView(resultId){
  /* 예전 시험지로 채점한 학생(LT_OLD_PAPER_RIDS)은 표지까지 예전 버전으로 — 표지는 분원으로만 판단해서 그냥 열면 새 표지가 나온다 */
  const old=LT_OLD_PAPER_RIDS.some(rid=>ltResults[rid]&&ltResults[rid].id===resultId);
  ltOverlay('leveltest/index.html?view='+encodeURIComponent(resultId)+(old?'&paper=v1':''));
}

/* ---------- 학부모 예약 안내 문자 양식 (복사용) ---------- */
const SMS_BRANCH = {
  '서수원': { addr:'금곡로 102번길 56 스카이빌딩 2층 (지하주차장 이용가능)' },
  '장안':   { addr:'대평로 80 정연메이저빌딩 10층' },
  '수원':   { elem:'권선로908번길 47 드림타워 5층 (초등관)', mid:'권선로908번길 50 TGE빌딩 3층 (중등관)' },
  '운정1':  { addr:'교하로 83 동광위너스프라자 5층' },
  '운정2':  { addr:'경의로1240번길 37-1 명품프라자3차 8층' },
  '남동탄': { addr:'동탄순환대로14길 77 트램프라자 5층' },
};
function branchSmsKey(bid){ return String(bName(bid)||'').replace(/\s/g,'').replace(/분원$/,''); }
function smsDateStr(r){
  const d=String(r.reserved_date||'').slice(0,10); if(!d) return '';
  const dt=new Date(d+'T00:00:00'); const dow=['일','월','화','수','목','금','토'][dt.getDay()];
  const t=String(r.reserved_time||'').slice(0,5);
  return `${dt.getMonth()+1}월 ${dt.getDate()}일(${dow})${t?' '+t:''}`;
}
function buildSmsText(r, exam, free){
  const key=branchSmsKey(r.branch_id); const info=SMS_BRANCH[key]||{};
  const header=`[${key||''}JLS-레벨테스트 예약 안내]`;
  let addr=info.addr||'';
  if(info.elem){ // 수원: 학년으로 초등관/중등관 자동 선택
    const g=String(r.grade||'');
    addr = /중/.test(g) ? info.mid : /초/.test(g) ? info.elem : (info.elem+'\n           '+info.mid);
  }
  const feeLine = free ? '*상담료: 무료'
    : `*상담료: ${exam==='ace'?'2만원':'1만원'}(카드결제만 가능합니다)\n-등록시 수강료에서 차감`;
  return [
    header,
    '안녕하세요. 학부모님.',
    '정상어학원 입니다.',
    '테스트 예약 안내 드립니다.',
    `*이름: ${r.student_name||''}`,
    `*테스트 날짜: ${smsDateStr(r)}`,
    feeLine,
    `*주소: ${addr}`,
    '테스트 일정 변경시 학원으로 연락주세요.',
    '감사합니다.'
  ].join('\n');
}
let smsState={ rid:null, exam:'chess', free:false };
function openSms(rid){ const r=reservations.find(x=>x.id===rid); if(!r){ toast('예약을 찾을 수 없어요','err'); return; } smsState={rid, exam:'chess', free:false}; renderSms(); }
function smsSetExam(e){ smsState.exam=e; renderSms(); }
function smsToggleFree(v){ smsState.free=v; renderSms(); }
function closeSms(){ const m=document.getElementById('smsModal'); if(m) m.remove(); }
async function copySms(){
  const t=document.getElementById('smsText'); if(!t) return;
  try{ await navigator.clipboard.writeText(t.value); toast('문자 양식이 복사됐어요 ✓'); }
  catch(e){ t.focus(); t.select(); try{ document.execCommand('copy'); toast('복사됐어요 ✓'); }catch(_){ toast('복사 실패 — 글상자를 직접 선택해 복사하세요','err'); } }
}
function renderSms(){
  const r=reservations.find(x=>x.id===smsState.rid); if(!r) return;
  let m=document.getElementById('smsModal'); if(!m){ m=document.createElement('div'); m.id='smsModal'; document.body.appendChild(m); }
  const msg=buildSmsText(r, smsState.exam, smsState.free);
  m.className='sms-modal';
  m.innerHTML=`<div class="sms-back" onclick="closeSms()"></div>
   <div class="sms-panel">
     <div class="sms-head"><div class="sms-t">학부모 예약 안내 문자</div><button class="sms-x" onclick="closeSms()">✕</button></div>
     <div class="sms-sub">${esc(r.student_name||'')} · ${esc(smsDateStr(r))} · ${esc(bName(r.branch_id))}</div>
     <div class="sms-ctrls">
       <div class="sms-seg">
         <button class="${smsState.exam==='chess'&&!smsState.free?'on':''}" ${smsState.free?'disabled':''} onclick="smsSetExam('chess')">체스 1만원</button>
         <button class="${smsState.exam==='ace'&&!smsState.free?'on':''}" ${smsState.free?'disabled':''} onclick="smsSetExam('ace')">에이스 2만원</button>
       </div>
       <label class="sms-free"><input type="checkbox" ${smsState.free?'checked':''} onchange="smsToggleFree(this.checked)"> 무료 상담 (상담료 면제)</label>
     </div>
     <textarea id="smsText" class="sms-text" rows="12">${esc(msg)}</textarea>
     <div class="sms-act"><button class="sms-copy" onclick="copySms()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="13" height="13" x="9" y="9" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>복사하기</button></div>
   </div>`;
}

function resBranchScope(){ return session.role==='admin' ? reservations : reservations.filter(r=>r.branch_id===session.branchId); }
function resBadge(r){
  if(r.status==='parent_only')    return '<span class="st parent">학부모만 참석</span>';
  if(r.enrolled==='enrolled')     return '<span class="st enroll">등록완료</span>';
  if(r.enrolled==='not_enrolled') return '<span class="st noenr">미등록</span>';
  if(r.enrolled==='failed')       return '<span class="st fail">미통과</span>';
  if(r.enrolled==='waiting_next') return '<span class="st waitn">다음학기 대기</span>';
  if(r.status==='noshow')         return '<span class="st noshow">노쇼</span>';
  if(r.status==='canceled')       return '<span class="st cancel">취소</span>';
  if(r.status==='attended')       return '<span class="st done">참석</span>';
  return '<span class="st booked">예약</span>';
}
function gradeTxt(g){ g=String(g||'').trim(); if(!g) return ''; let m;
  if(m=g.match(/^초\s*등?\s*(\d)/)) return '초등'+m[1];
  if(m=g.match(/^중\s*등?\s*(\d)/)) return '중등'+m[1];
  if(m=g.match(/^고\s*등?\s*(\d)/)) return '고등'+m[1];
  return /^\d+$/.test(g)?g+'학년':g; }

/* ============================================================================
   전형·설명회 날짜 설정 (lt_exam_days)
   레벨테스트 '날짜'에 성격을 붙인다. 학생마다 표시하지 않고 날짜 한 번만 표시하면
   그날 예약자가 통째로 그 전형으로 잡힌다.
     is_admission = 다음 학기 전형인가 (끄면 평소 레벨테스트)
     is_briefing  = 그날 설명회도 했는가
   '개별전형'은 별도 값이 아니라 전형 ON + 설명회 OFF 다. 분원은 그 단어를 볼 일이 없다.
   표가 아직 없어도 앱은 그냥 돌아간다(설정만 안 보임).
   ============================================================================ */
let examDays=[];
async function loadExamDays(){
  try{
    initSupabase();
    const { data, error } = await sb.from('lt_exam_days').select('*');
    if(error) throw error;
    examDays = data||[];
  }catch(e){ console.error('전형·설명회 설정 로드 실패(표 미생성일 수 있음)', e); examDays=[]; }
}
function edDs(d){ return String(d||'').slice(0,10); }
function edGet(branchId, ds){
  if(!branchId || branchId==='all') return null;
  return examDays.find(x=> x.branch_id===branchId && edDs(x.exam_date)===edDs(ds)) || null;
}
/* 같은 분원·같은 대상 학기에서 이 날이 몇 번째 설명회인지 (날짜순) */
function edNextNo(branchId, ds, semId){
  const mine=edDs(ds);
  const earlier=examDays.filter(x=> x.branch_id===branchId && x.is_briefing && x.target_semester===semId && edDs(x.exam_date)<mine).length;
  return earlier+1;
}
async function edSave(branchId, ds, patch){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return false; }
  const cur = edGet(branchId, ds) || { id:uid('ed'), branch_id:branchId, exam_date:edDs(ds),
    is_admission:false, target_semester:null, is_briefing:false, briefing_no:null, attendees:null };
  const row = Object.assign({}, cur, patch, { updated_at:new Date().toISOString() });
  // 전형이 아니면 설명회도 대상 학기도 의미가 없다 → 같이 정리
  if(!row.is_admission){ row.is_briefing=false; row.briefing_no=null; row.attendees=null; row.target_semester=null; }
  if(!row.is_briefing){ row.briefing_no=null; row.attendees=null; }
  try{
    initSupabase();
    const { error } = await sb.from('lt_exam_days').upsert(row, { onConflict:'branch_id,exam_date' });
    if(error) throw error;
    const i=examDays.findIndex(x=> x.branch_id===branchId && edDs(x.exam_date)===edDs(ds));
    if(i>=0) examDays[i]=row; else examDays.push(row);
    return true;
  }catch(e){
    console.error('전형·설명회 설정 저장 실패', e);
    toast('저장 실패 — sql/lt_exam_days.sql 을 실행했는지 확인해 주세요','err');
    return false;
  }
}
async function edToggleAdmission(branchId, ds){
  const c=edGet(branchId, ds), on=!(c && c.is_admission);
  const ok=await edSave(branchId, ds, { is_admission:on, target_semester: on ? ((c&&c.target_semester)||nextSemId(state.semId)) : null });
  if(ok){ toast(on?'다음 학기 전형으로 표시했어요 ✓':'전형 표시를 껐어요'); renderWonmuBody(); }
}
async function edSetSemester(branchId, ds, v){
  const ok=await edSave(branchId, ds, { target_semester:v||null });
  if(ok){ toast('입학 대상 학기 저장됨 ✓'); renderWonmuBody(); }
}
async function edToggleBriefing(branchId, ds){
  const c=edGet(branchId, ds)||{};
  const on=!c.is_briefing, sem=c.target_semester||nextSemId(state.semId);
  // is_admission은 데이터 일관성용으로 같이 켜둔다(설명회 = 다음 학기 전형)
  const ok=await edSave(branchId, ds, { is_admission:on, target_semester: on?sem:null, is_briefing:on,
    briefing_no: on ? (c.briefing_no || edNextNo(branchId, ds, sem)) : null });
  if(ok){ toast(on?'설명회로 표시했어요 ✓':'설명회 표시를 껐어요'); renderWonmuBody(); }
}
async function edSetNo(branchId, ds, v){
  const n=parseInt(v,10);
  const ok=await edSave(branchId, ds, { briefing_no: isNaN(n)?null:n });
  if(ok){ toast('회차 저장됨 ✓'); renderWonmuBody(); }
}
/* 그날 예약의 진행 상황 — 참석·노쇼는 이미 예약마다 기록돼 있으니 세기만 하면 된다 */
function edDayStats(branchId, ds){
  const rs=reservations.filter(r=> r.branch_id===branchId && edDs(r.reserved_date)===edDs(ds));
  const s={book:rs.length, att:0, noshow:0, cancel:0, parent:0, fail:0, wait:0, enr:0, notenr:0};
  rs.forEach(r=>{
    if(r.status==='noshow') s.noshow++;
    else if(r.status==='canceled') s.cancel++;
    else if(r.status==='parent_only') s.parent++;
    if(isAttended(r)) s.att++;
    if(r.enrolled==='failed') s.fail++;
    else if(r.enrolled==='waiting_next') s.wait++;
    else if(r.enrolled==='enrolled') s.enr++;
    else if(r.enrolled==='not_enrolled') s.notenr++;
  });
  return s;
}
/* 캘린더 날짜 칸에 붙는 작은 딱지 */
function edDayTag(branchId, ds){
  // 개별전형은 켤 게 없으니 딱지도 없다 — 설명회 한 날만 표시
  const e=edGet(branchId, ds); if(!e || !e.is_briefing) return '';
  return '<div style="display:inline-block;font-size:9.5px;font-weight:800;border-radius:5px;padding:1px 5px;line-height:1.5;margin-top:2px;white-space:nowrap;background:#8b6ee8;color:#fff">설명회'+(e.briefing_no?' '+e.briefing_no+'차':'')+'</div>';
}
/* 선택한 날짜의 설정 패널 (분원이 특정됐을 때만) */
function edPanel(branchId, ds){
  if(!branchId || branchId==='all'){
    return '<div style="margin:0 14px 12px;padding:11px 13px;background:#faf8fe;border:1px dashed #e2dcf2;border-radius:11px;font-size:12px;color:#a9a2b6;line-height:1.6">'
      +'설명회 표시는 <b>분원을 하나 고른 뒤</b>에 할 수 있어요.</div>';
  }
  const e=edGet(branchId, ds) || {};
  const brf=!!e.is_briefing;
  const sem=e.target_semester || nextSemId(state.semId);
  const box='margin:0 14px 12px;border:1px solid #ece8f5;border-radius:12px;background:#fff;overflow:hidden';
  const rowS='display:flex;align-items:center;gap:10px;padding:11px 13px';
  const labS='font-size:12.5px;font-weight:800;color:#3a3742;flex:1';
  const sw=(on)=>'width:38px;height:21px;border-radius:11px;border:1px solid '+(on?'#8b6ee8':'#e2dcf2')+';background:'+(on?'#8b6ee8':'#f3f0fa')+';position:relative;flex:none;cursor:pointer;padding:0';
  const knob=(on)=>'<span style="position:absolute;top:2px;left:'+(on?'19px':'2px')+';width:15px;height:15px;border-radius:50%;background:'+(on?'#fff':'#a9a2b6')+';display:block"></span>';
  const subS='padding:0 13px 11px 24px;border-left:2px solid #f0ebfe;margin-left:13px;display:flex;flex-direction:column;gap:8px';
  const selS='background:#f6f3fc;border:1px solid #e2dcf2;border-radius:8px;padding:5px 8px;font:inherit;font-size:12px;font-weight:700;color:#8b6ee8;cursor:pointer';
  const flS='font-size:11.5px;font-weight:700;color:#7b7488;min-width:74px';
  let h='<div style="'+box+'">';
  h+='<div style="'+rowS+'"><span style="'+labS+'">설명회 진행</span>'
    +'<button style="'+sw(brf)+'" onclick="edToggleBriefing(\''+branchId+'\',\''+ds+'\')" aria-label="설명회 진행 켜기/끄기">'+knob(brf)+'</button></div>';
  if(brf){
    h+='<div style="'+subS+'">'
      +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="'+flS+'">입학 학기</span>'
      +'<select style="'+selS+'" onchange="edSetSemester(\''+branchId+'\',\''+ds+'\',this.value)">'
      + (function(){ const L=waitSemList().slice(); if(!L.some(x=>x.id===sem)) L.unshift({id:sem, name:semNameFromId(sem)});
          return L.map(x=>'<option value="'+x.id+'" '+(x.id===sem?'selected':'')+'>'+esc(x.name)+'</option>').join(''); })()
      +'</select></div>'
      +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="'+flS+'">회차</span>'
      +'<select style="'+selS+'" onchange="edSetNo(\''+branchId+'\',\''+ds+'\',this.value)">'
      + [1,2,3,4].map(n=>'<option value="'+n+'" '+(n===(e.briefing_no||1)?'selected':'')+'>'+n+'차</option>').join('')
      +'</select></div></div>';
  }
  h+='</div>';
  if(brf){
    const st=edDayStats(branchId, ds);
    h+='<div style="margin:0 14px 12px;padding:11px 13px;background:#f0ebfe;border-radius:11px;font-size:11.5px;color:#5b41b5;line-height:1.7">'
      +'이 날 예약이 <b>'+esc(semNameFromId(sem))+' 설명회 '+(e.briefing_no||1)+'차</b>로 집계됩니다.<br>'
      +'그날 예약은 <b>학생별 버튼을 누르지 않아도</b> 전부 이 설명회로 잡힙니다.<br>'
      +'예약 <b>'+st.book+'</b> · 참석 <b>'+st.att+'</b>'
      +(st.noshow?' · 노쇼 '+st.noshow:'')+(st.cancel?' · 취소 '+st.cancel:'')
      +(st.fail?' · 미통과 '+st.fail:'')+(st.wait?' · 대기 '+st.wait:'')
      +(st.enr?' · 등록 '+st.enr:'')+(st.notenr?' · 미등록 '+st.notenr:'')
      +'</div>';
  } else {
    h+='<div style="margin:0 14px 12px;padding:11px 13px;background:#faf8fe;border:1px dashed #e2dcf2;border-radius:11px;font-size:11.5px;color:#7b7488;line-height:1.7">'
      +'<b>설명회를 진행한 날이면</b> 켜주세요. 그러면 이 날 예약이 설명회전형으로 잡힙니다.<br>'
      +'<b>개별전형으로 볼 학생은 아래 학생별 버튼을 눌러</b> 표시하세요. 다음학기 대기로 처리한 학생은 자동으로 잡힙니다.</div>';
  }
  return h;
}
/* ── 예약마다 '다음 학기 입학용 시험'인지 표시 ──
   같은 날에도 그 학기에 바로 등록할 학생과 다음 학기에 등록할 학생이 섞여서
   날짜로는 가를 수 없다. 그래서 학생 한 명 단위로 켠다.
   '다음학기 대기'를 누른 학생은 wait_semester로 이미 알 수 있어 자동으로 잡힌다. */
/* 전형 버튼이 가리키는 '다음 학기' — 예약을 넘기면 그 예약을 본 날짜 기준(11월 시험→겨울, 12월 시험→봄).
   예전엔 화면에서 고른 학기(state.semId) 기준 하나로만 비교해서, 학기가 바뀌자(겨울) 11월 예약에 눌러 둔
   '겨울' 표시가 '봄 기준'으로 비교돼 버튼이 전부 꺼진 것처럼 보였다. 저장된 값은 그대로였고 화면만 틀렸다. */
function admSem(r){ return r ? resNextSemId(r) : nextSemId(state.semId); }
function isAdmRes(r){ const sm=admSem(r);
  if(r.admission_semester===ADM_NONE) return false;
  return edBriefOn(r.branch_id, r.reserved_date, sm) || r.admission_semester===sm || r.wait_semester===sm; }
function admLabel(r){ const e=edGet(r.branch_id, r.reserved_date); return (e&&e.is_briefing)?'설명회전형':'개별전형'; }
function admToggleHtml(r){
  const sm=admSem(r), on=r.admission_semester===sm;
  const base='font:inherit;font-size:10.5px;font-weight:800;border-radius:20px;padding:3px 10px;white-space:nowrap;flex:none';
  if(edBriefOn(r.branch_id, r.reserved_date, sm))
    return '<span title="설명회 진행일이라 이 날 예약은 전부 설명회전형으로 자동 집계됩니다" style="'+base+';border:1px solid #6b5fb5;background:#6b5fb5;color:#fff">설명회전형</span>';
  const auto=(!on && r.wait_semester===sm);
  if(auto) return '<span title="다음학기 대기를 눌러서 자동으로 전형에 포함됩니다" style="'+base+';border:1px solid #cfeaea;background:#e4f4f5;color:#1f8a95">전형 자동</span>';
  if(!curCanEdit()) return on?'<span style="'+base+';border:1px solid #6b5fb5;background:#6b5fb5;color:#fff">'+admLabel(r)+'</span>':'';
  const st = on ? base+';border:1px solid #6b5fb5;background:#6b5fb5;color:#fff;cursor:pointer'
                : base+';border:1px solid #d9d4ee;background:#fff;color:#a9a2b6;cursor:pointer';
  return '<button style="'+st+'" title="이 학생이 다음 학기 입학을 목표로 본 시험이면 켜세요" onclick="event.stopPropagation();toggleAdmRes(\''+r.id+'\')">'+admLabel(r)+'</button>';
}
async function toggleAdmRes(id){
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const r=reservations.find(x=>x.id===id); if(!r) return;
  const sm=admSem(r), on=(r.admission_semester!==sm);
  const ok=await updateReservation(id,{ admission_semester: on?sm:null });
  if(ok){ toast(on?(admLabel(r)+'으로 표시 ✓'):'전형 표시를 껐어요'); renderWonmuBody(); }
}
/* 예약 한 건의 수정 패널(참석·등록·날짜 이동·채점·문자·삭제) — 예전 예약 입력 화면과 새 TEST 예약 탭이 같이 쓴다 */
function resEditPanel(r){
      const st=r.status||'booked', en=r.enrolled||'pending';
      return `<div class="res-edit">
        <div class="re-row re-stu"><span class="re-l">학생 정보</span>
          <input id="bk_en_${r.id}" class="re-in" value="${esc(r.student_name||'')}" placeholder="이름">
          <input id="bk_es_${r.id}" class="re-in" value="${esc(r.school||'')}" placeholder="학교" oninput="ltGradeSync('bk_es_${r.id}','bk_eg_${r.id}')">
          <select id="bk_eg_${r.id}" class="re-in">${ltGradeOpts(r.school,gradeTxt(r.grade))}</select>
          <input id="bk_ep_${r.id}" class="re-in" value="${esc(r.parent_phone||'')}" placeholder="연락처">
          <button class="re-save" onclick="saveResInfo('${r.id}')">저장</button>
        </div>
        <div class="re-row"><span class="re-l">메모</span><input id="bk_em_${r.id}" class="re-in re-memo" value="${esc(r.memo||'')}" placeholder="메모"><button class="re-save" onclick="saveResMemo('${r.id}')">저장</button></div>
        <div class="re-row"><span class="re-l">응시 정보</span>
          <select id="bk_ex_${r.id}" class="re-in"><option value="" ${!r.exam_type?'selected':''}>응시구분 선택</option><option value="CHESS" ${r.exam_type==='CHESS'?'selected':''}>CHESS</option><option value="ACE" ${r.exam_type==='ACE'?'selected':''}>ACE</option></select>
          <select id="bk_wi_${r.id}" class="re-in"><option value="" ${!r.wish_semester?'selected':''}>입학 희망 학기 선택</option>${(function(){ const L=waitSemListFor(r).slice(0,2); if(r.wish_semester && !L.some(x=>x.id===r.wish_semester)) L.unshift({id:r.wish_semester,name:semNameFromId(r.wish_semester)}); return L.map(x=>`<option value="${x.id}" ${x.id===r.wish_semester?'selected':''}>${esc(x.name)}</option>`).join(''); })()}</select>
          <button class="re-save" onclick="saveResExam('${r.id}')">저장</button>
        </div>
        <div class="re-row"><span class="re-l">참석 상태</span><div class="seg2 seg2-wrap">
          <button class="${st==='booked'?'on':''}" onclick="setResStatus('${r.id}','booked')">예약</button>
          <button class="${st==='attended'?'on b-pos':''}" onclick="setResStatus('${r.id}','attended')">참석</button>
          <button class="${st==='parent_only'?'on b-parent':''}" onclick="setResStatus('${r.id}','parent_only')">학부모만</button>
          <button class="${st==='noshow'?'on b-neg':''}" onclick="setResStatus('${r.id}','noshow')">노쇼</button>
          <button class="${st==='canceled'?'on':''}" onclick="setResStatus('${r.id}','canceled')">취소</button>
        </div></div>
        <div class="re-row"><span class="re-l">등록 여부</span><div class="seg2 seg2-wrap">
          <button class="${en==='pending'?'on':''}" onclick="setResEnrolled('${r.id}','pending')">대기</button>
          <button class="${en==='enrolled'?'on b-blue':''}" onclick="setResEnrolled('${r.id}','enrolled')">등록</button>
          <button class="${en==='not_enrolled'?'on b-neg':''}" onclick="setResEnrolled('${r.id}','not_enrolled')">미등록</button>
          <button class="${en==='failed'?'on b-fail':''}" onclick="setResEnrolled('${r.id}','failed')">미통과</button>
          <button class="${en==='waiting_next'?'on b-wait':''}" onclick="setResEnrolled('${r.id}','waiting_next')">다음학기 대기</button>
        </div></div>
        ${en==='failed'?`<div class="re-hint">성적 미달로 등록 불가 — 등록률 계산에서 제외돼요. 점수는 채점 결과가 자동 표시됩니다.</div>`:''}
        ${en==='waiting_next'?`<div class="re-row"><span class="re-l">대기 학기</span><select id="bk_wait_${r.id}" class="re-in" onchange="setWaitSemester('${r.id}',this.value)">${waitSemListFor(r).map(s=>`<option value="${s.id}" ${s.id===(r.wait_semester||resNextSemId(r))?'selected':''}>${esc(s.name)}</option>`).join('')}</select></div><div class="re-hint wait">시험은 통과, 다음 학기 등록 예정 — 해당 학기가 되면 로그인 시 상단에 연락 대상으로 떠요. (이번 학기 등록률엔 미등록으로 포함)</div>`:''}
        ${en==='not_enrolled'?`<div class="re-row"><span class="re-l">미등록 사유</span>${ltReasonPick('bk_reason_'+r.id, r.not_enrolled_reason)}<button class="re-save" onclick="saveResReason('${r.id}')">저장</button></div>`:''}
        <div class="re-row"><span class="re-l">날짜 이동</span><input id="bk_date_${r.id}" class="re-in re-date" type="date" value="${esc(String(r.reserved_date||'').slice(0,10))}"><input id="bk_time_${r.id}" class="re-in re-time" type="time" value="${esc(String(r.reserved_time||'').slice(0,5))}"><button class="re-save" onclick="moveReservation('${r.id}')">이동</button></div>
        <div class="re-row"><span class="re-l">레벨테스트</span><button class="re-score" onclick="ltGoScore('${r.id}')">채점하기</button>${ltResults[r.id]?`<button class="re-score-view" onclick="openScoreView('${ltResults[r.id].id}')">성적표 보기</button>`:''}</div>
        <div class="re-row"><span class="re-l">학부모 문자</span><button class="re-sms" onclick="openSms('${r.id}')">예약 안내 문자 복사</button></div>
        ${r.parent_phone?`<div class="re-info">학부모 연락처 · ${esc(r.parent_phone)}</div>`:''}
        ${bookState.delConfirm===r.id
          ? `<div class="re-del-confirm"><span class="re-l">삭제 사유</span><input id="del_reason_${r.id}" class="re-in" placeholder="예: 중복 입력 / 오입력"><button class="re-del-yes" onclick="confirmDelete('${r.id}')">삭제 확정</button><button class="re-del-no" onclick="cancelDelete()">취소</button></div>`
          : `<div class="re-del"><button onclick="askDelete('${r.id}')">예약 삭제</button></div>`}
      </div>`;
}
function renderBooking(c){
  const today=new Date();
  if(bookState.y==null){ bookState.y=today.getFullYear(); bookState.m=today.getMonth(); }
  if(bookState.branchId==null){ bookState.branchId = session.role==='admin' ? 'all' : session.branchId; }
  if(!bookState.loaded){
    c.innerHTML='<div class="book-loading">예약 불러오는 중…</div>';
    ensureReservations().then(()=>{ if(state.view==='wonmu' && wonmuState.view==='booking') renderWonmuBody(); });
    return;
  }
  const ym=`${bookState.y}-${_pad(bookState.m+1)}`;
  const scoped = resBranchScope().filter(r=> bookState.branchId==='all' ? true : r.branch_id===bookState.branchId );
  // 날짜별 건수
  const cnt={}; scoped.forEach(r=>{ if(r.reserved_date){ const d=String(r.reserved_date).slice(0,10); cnt[d]=(cnt[d]||0)+1; } });
  // 선택일 기본값
  if(!bookState.sel || !String(bookState.sel).startsWith(ym)){
    const todayStr=`${today.getFullYear()}-${_pad(today.getMonth()+1)}-${_pad(today.getDate())}`;
    if(todayStr.startsWith(ym)) bookState.sel=todayStr;
    else { const withRes=Object.keys(cnt).filter(k=>k.startsWith(ym)).sort(); bookState.sel=withRes[0]||`${ym}-01`; }
  }
  const daysIn=new Date(bookState.y, bookState.m+1, 0).getDate();
  const firstDow=new Date(bookState.y, bookState.m, 1).getDay();

  // 좌: 달력
  let cal=`<div class="card">
    <div class="cal-top"><div class="m">${bookState.y}년 ${bookState.m+1}월</div>
    <div class="cal-nav"><button onclick="calMove(-1)">‹</button><button onclick="calMove(1)">›</button></div></div>
    <div class="cal">
      <div class="dow sun">일</div><div class="dow">월</div><div class="dow">화</div><div class="dow">수</div><div class="dow">목</div><div class="dow">금</div><div class="dow sat">토</div>`;
  for(let i=0;i<firstDow;i++) cal+=`<div class="day empty"></div>`;
  for(let d=1; d<=daysIn; d++){
    const ds=`${ym}-${_pad(d)}`;
    const dow=new Date(bookState.y, bookState.m, d).getDay();
    const cls=[ 'day', dow===0?'sun':'', dow===6?'sat':'', ds===bookState.sel?'sel':'' ].filter(Boolean).join(' ');
    const n=cnt[ds];
    cal+=`<div class="${cls}" onclick="selDay('${ds}')"><div class="dn">${d}</div>${n?`<div class="cnt">${n}건</div>`:''}${edDayTag(bookState.branchId, ds)}</div>`;
  }
  cal+=`</div></div>`;

  // 우: 그날 목록
  const dayRes = scoped.filter(r=> String(r.reserved_date).slice(0,10)===bookState.sel )
                       .sort((a,b)=> String(a.reserved_time||'').localeCompare(String(b.reserved_time||'')) );
  const sd=new Date(bookState.sel+'T00:00:00');
  const dowKo=['일','월','화','수','목','금','토'][sd.getDay()];
  let list=`<div class="card"><div class="dl-top">
    <div class="d">${sd.getMonth()+1}월 ${sd.getDate()}일 <span>${dowKo}요일 · ${dayRes.length}건</span></div>
    <button class="addbtn" onclick="openAddForm()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>새 예약</button>
  </div>`;

  // 이 날짜의 성격(전형·설명회) 설정 — 그날 예약자가 통째로 이 전형으로 집계된다
  list+=edPanel(bookState.branchId, bookState.sel);

  // 추가 폼
  if(bookState.adding){
    const brOpts = db.branches.map(b=>`<option value="${b.id}" ${b.id===(bookState.branchId!=='all'?bookState.branchId:'')?'selected':''}>${esc(b.name)}</option>`).join('');
    list+=`<div class="add-form">
      <div class="af-grid">
        ${session.role==='admin'?`<label class="af-f af-2"><span>분원</span><select id="bk_branch">${brOpts}</select></label>`:''}
        <label class="af-f"><span>시간</span><input id="bk_time" type="time" value="16:00"></label>
        <label class="af-f"><span>학생 이름 *</span><input id="bk_name" placeholder="이름" oninput="ltRevisitCheck()"></label>
        <label class="af-f"><span>학부모 연락처 *</span><input id="bk_phone" placeholder="010-0000-0000" oninput="ltRevisitCheck()"></label>
        <label class="af-f"><span>학교</span><input id="bk_school" placeholder="○○중" oninput="ltGradeSync('bk_school','bk_grade')"></label>
        <label class="af-f"><span>학년</span><select id="bk_grade">${ltGradeOpts('','')}</select></label>
        <label class="af-f af-2"><span>메모</span><input id="bk_memo" placeholder="선택"></label>
        <div class="af-2" id="bkRevisit"></div>
      </div>
      <div class="af-act"><button class="af-cancel" onclick="openAddForm()">취소</button><button class="af-save" onclick="submitReservation()">예약 등록</button></div>
    </div>`;
  }

  if(!dayRes.length && !bookState.adding){
    list+=`<div class="empty-msg">이 날짜에는 예약이 없어요.<br>‘새 예약’으로 추가해 보세요.</div>`;
  }
  dayRes.forEach(r=>{
    const meta=[ r.school, gradeTxt(r.grade) ].filter(Boolean).join(' · ');
    list+=`<div class="slot-wrap"><div class="slot" onclick="editRes('${r.id}')">
      <div class="time">${esc(String(r.reserved_time||'').slice(0,5))}</div>
      <div class="info"><div class="nm">${esc(r.student_name||'')}${r.student_code?`<span class="code">${esc(r.student_code)}</span>`:''}${ltVisitTag(r)}</div>
      <div class="meta">${esc(meta)||'<span class="mut">정보 미입력</span>'}${r.parent_phone?` · ${esc(r.parent_phone)}`:''}</div></div>
      ${admToggleHtml(r)}${resBadge(r)}${ltCsCell(r)}</div>`;
    if(bookState.editId===r.id){
      list+=resEditPanel(r);
    }
  });
  list+=`</div>`;

  // 상단 분원 필터(본사만)
  let head='';
  if(session.role==='admin'){
    const opts=`<option value="all" ${bookState.branchId==='all'?'selected':''}>전체 분원</option>`+db.branches.map(b=>`<option value="${b.id}" ${b.id===bookState.branchId?'selected':''}>${esc(b.name)}</option>`).join('');
    head=`<div class="book-bar"><div class="pick"><span>분원</span><select onchange="branchFilterChange(this.value)">${opts}</select></div>
      <div class="book-hint">날짜를 고르면 그날 예약이 시간순으로 보여요</div></div>`;
  }else{
    const br=db.branches.find(b=>b.id===session.branchId);
    head=`<div class="book-bar"><div class="book-scope">${esc(br?br.name:'우리 분원')}</div><div class="book-hint">날짜를 고르면 그날 예약이 시간순으로 보여요</div></div>`;
  }

  c.innerHTML=head+`<div class="grid2 book-grid">${cal}${list}</div>`;
}

/* ---- 달력/목록 조작 ---- */
function calMove(delta){ let m=bookState.m+delta, y=bookState.y; if(m<0){m=11;y--;} if(m>11){m=0;y++;} bookState.m=m; bookState.y=y; bookState.sel=null; bookState.adding=false; bookState.editId=null; renderWonmuBody(); }
function selDay(ds){ bookState.sel=ds; bookState.adding=false; bookState.editId=null; renderWonmuBody(); }
function openAddForm(){ bookState.adding=!bookState.adding; bookState.editId=null; renderWonmuBody(); }
function editRes(id){ bookState.editId = bookState.editId===id?null:id; bookState.adding=false; renderWonmuBody(); }
function branchFilterChange(v){ bookState.branchId=v; bookState.sel=null; bookState.editId=null; bookState.adding=false; renderWonmuBody(); }

/* ---- Supabase 쓰기 ---- */
async function addReservation(obj){
  if(!curCanEdit()){ toast('뷰어 계정은 수정 권한이 없습니다','err'); return false; }
  try{
    const { data, error } = await sb.from('level_test_reservations').insert(obj).select();
    if(error) throw error;
    if(data && data[0]){ reservations.push(data[0]); return data[0]; }
    return true;
  }catch(e){ console.error('예약 저장 실패', e); toast('저장 실패: '+(e.message||e),'err'); return false; }
}
async function updateReservation(id,patch){
  if(!curCanEdit()){ toast('뷰어 계정은 수정 권한이 없습니다','err'); return false; }
  try{
    const { data, error } = await sb.from('level_test_reservations').update(patch).eq('id',id).select();
    if(error) throw error;
    const i=reservations.findIndex(r=>r.id===id); if(i>=0 && data && data[0]) reservations[i]=data[0];
    return true;
  }catch(e){ console.error('예약 수정 실패', e); toast('수정 실패: '+(e.message||e),'err'); return false; }
}
async function submitReservation(){
  const g=id=>{ const el=$('bk_'+id); return el?el.value.trim():''; };
  const branchId = session.role==='admin' ? ($('bk_branch')?$('bk_branch').value:null) : session.branchId;
  const time=g('time'), name=g('name');
  if(!branchId){ toast('분원을 선택하세요','err'); return; }
  if(!time){ toast('시간을 입력하세요','err'); return; }
  if(!name){ toast('학생 이름을 입력하세요','err'); return; }
  // 연락처는 필수다. iMS 임시등록이 막힌 뒤로 이 사람을 다시 알아볼 유일한 열쇠다.
  const phone = g('phone');
  if(!phone){ toast('학부모 연락처를 입력하세요 — 나중에 이 학생을 찾을 수 없습니다','err');
              const el=$('bk_phone'); if(el) el.focus(); return; }
  const obj={
    branch_id: branchId,
    student_code: null,          // 회원코드는 등록 확정 후에나 생긴다 — 예약 때는 받지 않는다
    student_name: name,
    parent_phone: phone,
    school: g('school')||null,
    grade: gradeTxt(g('grade'))||null,
    reserved_date: bookState.sel,
    reserved_time: time,
    manager: null,
    memo: g('memo')||null,
    exam_type: $('bk_exam_seg') ? ltFormExam : null,        // 새 TEST 예약 탭에서만 받는다
    wish_semester: g('wish')||null,
    status:'booked', enrolled:'pending'
  };
  const created=await addReservation(obj);
  if(created){ bookState.adding=false; toast('예약이 등록됐어요 ✓'); renderWonmuBody(); if(created.id) openSms(created.id); }
}
async function setResStatus(id,st){ const ok=await updateReservation(id,{status:st}); if(ok){ toast('상태 변경됨 ✓'); renderWonmuBody(); } }
/* ────────────────────────────────────────────────────────────────────────────
   '등록완료'가 무슨 뜻인지 — 이 구분이 여러 번 사고를 냈다
   ----------------------------------------------------------------------------
   등록완료 = 반배정·결제까지 끝나서 그 학기 신규생 명단에 들어가 있는 상태.
   "10월에 올게요" 라고 약속만 한 학생은 등록도 미등록도 아닌 '대기'다.

   예전엔 이 구분이 없어서, 10월에 오기로 한 학생을 분원이 '등록완료'로 찍었다.
   그러면 학기 명단에는 아무것도 안 생기니까 인원 현황·반배정표 어디에도 안 나오고,
   어드민 전형 현황에서는 영영 '명단 누락'으로 떴다. (운정2 한혜수 건)
   그래서 지금은 ① 학기가 아니라 '지금 어떤 상태인지'를 먼저 묻고,
   ② 명단에 없는데 등록완료로 두려 하면 자동으로 대기로 되돌린다.
   ──────────────────────────────────────────────────────────────────────────── */
/* 그 학생이 그 학기 신규생 명단에 실제로 들어와 있는가 (등록완료의 유일한 근거) */
function resInRoster(r, semId){
  if(!r || !semId) return false;
  return !!jhRecOf({ code:(r.student_code||''), name:(r.student_name||''), branchId:r.branch_id, school:r.school||'', grade:r.grade||'', phone:r.parent_phone||'' }, semId);
}
function resEnrollAsk(id){
  const r=reservations.find(x=>x.id===id); if(!r) return;
  if(!curCanEdit()){ toast('수정 권한이 없습니다','err'); return; }
  const list=waitSemListFor(r), defSem=r.wait_semester||resSemIdOf(r);
  const adm=isAdmRes(r), nxtNm=semNameFromId(admSem(r));
  const btn='width:100%;text-align:left;border-radius:12px;padding:13px 15px;font:inherit;margin-top:9px';
  waitModalOpen(
    '<div style="font-weight:800;font-size:16.5px">'+esc(r.student_name||'학생')+' — 지금 어떤 상태인가요?</div>'
   +'<div style="font-size:12.5px;color:#7b7488;margin-top:4px">고른 쪽에 따라 처리가 완전히 달라집니다.</div>'
   +(adm?'<div style="margin-top:12px;background:#f0ebfe;color:#5b41b5;border-radius:10px;padding:9px 12px;font-size:12px;font-weight:700">이 예약은 <b>'+esc(nxtNm)+' 전형</b>으로 표시돼 있습니다.</div>':'')
   +'<button style="'+btn+';border:1px solid #e2dcf2;background:#fff;text-align:left;cursor:pointer" onclick="resEnrollNow(\''+r.id+'\')">'
     +'<div style="font-size:14px;font-weight:800;color:#3a3742">이미 등록했습니다</div>'
     +'<div style="font-size:11.5px;color:#a9a2b6;line-height:1.6;margin-top:3px">'
     +'반배정·결제까지 끝나서 <b>학기 명단에 들어가 있는</b> 학생입니다.</div></button>'
   +'<div style="'+btn+';border:1.5px solid #8b6ee8;background:#f6f3fc">'
     +'<div style="font-size:14px;font-weight:800;color:#5b41b5">아직 안 왔습니다 — 대기</div>'
     +'<div style="font-size:11.5px;color:#7b7488;line-height:1.6;margin-top:3px">'
     +'오기로 <b>약속만</b> 한 상태입니다. 언제 들어오나요?</div>'
     +'<div style="display:flex;gap:7px;margin-top:9px">'
       +'<select id="reWaitSem" style="flex:1;min-width:0;height:36px;border:1px solid #d9d2ee;border-radius:9px;padding:0 8px;font:inherit;font-size:12.5px;background:#fff">'
       + list.map(x=>'<option value="'+x.id+'"'+(x.id===defSem?' selected':'')+'>'+esc(waitSemOptLabel(x))+'</option>').join('')
       +'</select>'
       +'<button style="flex:none;border:1px solid #8b6ee8;background:#8b6ee8;color:#fff;border-radius:9px;padding:0 15px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:800" onclick="resEnrollWait(\''+r.id+'\')">대기로 두기</button>'
     +'</div>'
     +'<div style="font-size:11px;color:#a9a2b6;line-height:1.6;margin-top:8px">'
     +'실제로 오면 학사관리 <b>학생관리 › 신규생 추가</b>로 등록하세요 — 이 예약이 <b>자동으로 등록완료</b>가 됩니다. '
     +'(위쪽 <b>대기명단</b>에서 등록해도 똑같습니다)</div>'
   +'</div>'
   +'<div style="display:flex;justify-content:flex-end;margin-top:14px">'
     +'<button style="border:1px solid #e2dcf2;background:#fff;border-radius:9px;padding:8px 14px;cursor:pointer;font:inherit;font-size:12.5px" onclick="waitModalClose()">취소</button></div>');
}
/* 옛 이름 — 다른 데서 부를 수 있어 남겨둔다 */
async function resEnrollNext(id){ return resEnrollWait(id); }
async function resEnrollWait(id){
  const sel=$('reWaitSem'); const pick=sel?sel.value:'';
  waitModalClose();
  const r=reservations.find(x=>x.id===id);
  const sem=pick||(r&&r.wait_semester)||resNextSemId(r);
  const patch={ enrolled:'waiting_next', wait_semester:sem, not_enrolled_reason:null };
  if(r && (!r.status || r.status==='booked')) patch.status='attended';
  const ok=await updateReservation(id, patch);
  if(ok){ renderWonmuBody(); toast(semNameFromId(sem)+' 입학 대기로 표시했습니다 — 실제로 오면 신규생 등록만 하면 자동으로 등록완료가 됩니다'); }
}
async function resEnrollNow(id){
  waitModalClose();
  const r=reservations.find(x=>x.id===id); if(!r) return;
  const sem=r.wait_semester||resSemIdOf(r);
  /* 명단에 없으면 등록완료일 수 없다 — 그대로 두면 전형 현황에서 '명단 누락'이 된다 */
  if(!resInRoster(r, sem)){ resMissWarn(r, sem); return; }
  await setResEnrolledRaw(id,'enrolled');
}
/* 명단에 없는데 등록완료로 두려 할 때 — 무엇이 문제인지 보여주고 고르게 한다 */
function resMissWarn(r, semId){
  const nm=semNameFromId(semId);
  const b='border-radius:9px;padding:9px 15px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:800';
  waitModalOpen(
    '<div style="font-weight:800;font-size:16.5px;color:#b03a58">'+esc(nm)+' 명단에 이 학생이 없습니다</div>'
   +'<div style="font-size:12.5px;color:#7b7488;line-height:1.85;margin-top:10px">'
   +'<b>'+esc(r.student_name||'학생')+'</b> 학생이 '+esc(nm)+' 신규생 명단에 아직 없습니다.<br>'
   +'‘등록완료’는 반배정·결제까지 끝나 명단에 올라온 상태를 뜻합니다.<br>'
   +'이대로 두면 어드민 전형 현황에 <b>명단 누락</b>으로 계속 뜹니다.</div>'
   +'<div style="margin-top:12px;background:#eef7f8;color:#1f6d75;border-radius:10px;padding:11px 13px;font-size:12px;font-weight:700;line-height:1.85">'
   +'아직 안 온 학생이면 <b>대기로 두기</b>를 고르세요.<br>'
   +'실제로 오면 학사관리 <b>학생관리 › 신규생 추가</b>로 등록만 하면 이 예약이 자동으로 등록완료가 됩니다.</div>'
   +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap">'
     +'<button style="'+b+';border:1px solid #e2dcf2;background:#fff;color:#7b7488;font-weight:600" onclick="resKeepEnrolled(\''+r.id+'\')">그래도 등록완료로 두기</button>'
     +'<button style="'+b+';border:1px solid #8b6ee8;background:#8b6ee8;color:#fff" onclick="resWaitHere(\''+r.id+'\',\''+semId+'\')">대기로 두기</button></div>');
}
async function resWaitHere(id, semId){
  waitModalClose();
  const r=reservations.find(x=>x.id===id);
  const patch={ enrolled:'waiting_next', wait_semester:semId, not_enrolled_reason:null };
  if(r && (!r.status || r.status==='booked')) patch.status='attended';
  const ok=await updateReservation(id, patch);
  if(ok){ renderWonmuBody(); toast(semNameFromId(semId)+' 입학 대기로 표시했습니다'); }
}
async function resKeepEnrolled(id){ waitModalClose(); await setResEnrolledRaw(id,'enrolled'); }
async function setResEnrolled(id,en){
  if(en==='enrolled'){ resEnrollAsk(id); renderWonmuBody(); return; }
  return setResEnrolledRaw(id,en);
}
async function setResEnrolledRaw(id,en){
  const r=reservations.find(x=>x.id===id);
  const patch={enrolled:en};
  if(en!=='not_enrolled') patch.not_enrolled_reason=null;
  // ★ wait_semester는 지우지 않는다.
  //   '어느 학기 대기였다가 등록·미등록했는지'가 전형 현황의 유일한 근거라,
  //   지워버리면 대기 → 등록 전환을 영영 셀 수 없다.
  if(en==='waiting_next' && (!r || !r.wait_semester)) patch.wait_semester=resNextSemId(r);  // 기본값 = 시험 본 학기의 다음 학기
  // ★ 등록결과(등록완료·미등록·미통과·다음학기대기)를 정했다는 건 시험을 봤다는 뜻
  //   → 상태가 '예약'이면 '참석'으로 자동 승격. (parent_only·취소·노쇼는 의도된 상태라 안 건드림)
  const attendedOutcome = (en==='enrolled'||en==='not_enrolled'||en==='failed'||en==='waiting_next');
  if(attendedOutcome && r && (!r.status || r.status==='booked')) patch.status='attended';
  const ok=await updateReservation(id,patch); if(ok){ toast('등록 여부 변경됨 ✓'); renderWonmuBody(); }
}
async function setWaitSemester(id,sem){
  const r=reservations.find(x=>x.id===id);
  /* '등록완료'로 둔 채 학기만 앞으로 당겨두면 그 학기 명단에는 아무것도 안 생긴다.
     한혜수 건이 정확히 이것이었다 — 8월에 시험 보고 10월에 오기로 했는데
     등록완료 + 가을로 표시해서, 가을 명단에 없는 채 '명단 누락'으로 계속 떴다.
     그래서 명단에 없으면 자동으로 '대기'로 되돌린다. */
  if(r && r.enrolled==='enrolled' && sem && !resInRoster(r, sem)){
    const ok=await updateReservation(id,{ enrolled:'waiting_next', wait_semester:sem, not_enrolled_reason:null });
    if(ok){ renderWonmuBody(); resAutoWaitInfo(r, sem); }
    return;
  }
  const ok=await updateReservation(id,{wait_semester:sem||null});
  if(ok){ toast('대기 학기 저장됨 ✓'); renderWonmuBody(); }
}
/* 자동으로 대기로 돌렸다는 걸 반드시 알려준다 (모르고 지나가면 더 헷갈린다) */
function resAutoWaitInfo(r, semId){
  const nm=semNameFromId(semId);
  const b='border-radius:9px;padding:9px 15px;cursor:pointer;font:inherit;font-size:12.5px';
  waitModalOpen(
    '<div style="font-weight:800;font-size:16.5px">'+esc(r.student_name||'학생')+' — <span style="color:#5b41b5">'+esc(nm)+' 입학 대기</span>로 바꿨습니다</div>'
   +'<div style="font-size:12.5px;color:#7b7488;line-height:1.85;margin-top:10px">'
   +esc(nm)+' 명단에 이 학생이 아직 없습니다.<br>'
   +'‘등록완료’는 반배정·결제까지 끝나 명단에 올라온 상태를 뜻해서, 오기로 약속만 한 상태는 <b>대기</b>가 맞습니다.<br>'
   +'등록완료로 두면 어드민 전형 현황에 <b>명단 누락</b>으로 계속 뜹니다.</div>'
   +'<div style="margin-top:12px;background:#eef7f8;color:#1f6d75;border-radius:10px;padding:11px 13px;font-size:12px;font-weight:700;line-height:1.85">'
   +'실제로 오면 학사관리 <b>학생관리 › 신규생 추가</b>로 등록하세요.<br>'
   +'그러면 이 예약이 <b>자동으로 등록완료</b>가 됩니다. (위쪽 <b>대기명단</b>에서 등록해도 똑같습니다)</div>'
   +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap">'
     +'<button style="'+b+';border:1px solid #e2dcf2;background:#fff;color:#7b7488" onclick="resKeepEnrolled(\''+r.id+'\')">아니요, 이미 등록했습니다</button>'
     +'<button style="'+b+';border:1px solid #8b6ee8;background:#8b6ee8;color:#fff;font-weight:800" onclick="waitModalClose()">확인</button></div>');
}
/* 미등록 사유 — 고르는 목록 + 직접입력 (2026-12-17 운영자, 김유정비엠님 화면의 목록을 그대로 씀).
   예전엔 아무 글이나 적는 칸이라 '사유별 몇 명'을 셀 수 없었다. 저장은 예전과 같은 not_enrolled_reason
   글자 칸 하나 — 목록에서 고르면 그 글자가, 직접입력이면 적은 글이 들어간다. 그래서 예전에 적어 둔 사유나
   자동 미등록(LT_AUTO_REASON)·'입학 취소' 같은 목록 밖 글은 '직접입력'으로 그대로 보인다. */
const LT_NOTENR_REASONS=['레벨불만','학생레벨파악','기존학원유지','요일/시간대 불가','인원마감'];
function ltReasonPick(pfx, cur){
  cur=String(cur||'').trim();
  const known=LT_NOTENR_REASONS.includes(cur), other=!!cur && !known;
  const opts='<option value="">선택</option>'+LT_NOTENR_REASONS.map(x=>`<option ${x===cur?'selected':''}>${esc(x)}</option>`).join('')
    +`<option value="__etc" ${other?'selected':''}>직접입력</option>`;
  return `<select id="${pfx}_sel" class="re-in" onchange="const t=$('${pfx}_txt');t.style.display=this.value==='__etc'?'':'none';if(this.value==='__etc')t.focus()">${opts}</select>`
    +`<input id="${pfx}_txt" class="re-in" style="${other?'':'display:none'}" value="${other?esc(cur):''}" placeholder="사유를 적어 주세요">`;
}
function ltReasonVal(pfx){
  const s=$(pfx+'_sel'); if(!s) return '';
  if(s.value==='__etc'){ const t=$(pfx+'_txt'); return t?t.value.trim():''; }
  return s.value;
}
async function saveResReason(id){ const v=ltReasonVal('bk_reason_'+id); const ok=await updateReservation(id,{not_enrolled_reason:v||null}); if(ok) toast('사유 저장됨 ✓'); }
async function saveResInfo(id){
  const g=k=>{ const e=$(k+id); return e?e.value.trim():''; };
  const name=g('bk_en_');
  if(!name){ toast('이름을 입력하세요','err'); return; }
  const ok=await updateReservation(id,{ student_name:name, school:g('bk_es_')||null, grade:gradeTxt(g('bk_eg_'))||null, parent_phone:g('bk_ep_')||null });
  if(ok){ toast('학생 정보 수정됨 ✓'); renderWonmuBody(); }
}
async function saveResMemo(id){
  const e=$('bk_em_'+id);
  const ok=await updateReservation(id,{ memo:(e&&e.value.trim())||null });
  if(ok){ toast('메모 저장됨 ✓'); renderWonmuBody(); }
}
/* 응시구분·입학 희망 학기는 예전 예약에는 비어 있다 — 명단에서 수정을 눌러 채운다 */
async function saveResExam(id){
  const ex=$('bk_ex_'+id), wi=$('bk_wi_'+id);
  const ok=await updateReservation(id,{ exam_type:(ex&&ex.value)||null, wish_semester:(wi&&wi.value)||null });
  if(ok){ toast('응시 정보 저장됨 ✓'); renderWonmuBody(); }
}
async function moveReservation(id){
  const d=$('bk_date_'+id), t=$('bk_time_'+id);
  const nd=d?d.value:''; const nt=t?t.value:'';
  if(!nd){ toast('옮길 날짜를 선택하세요','err'); return; }
  const ok=await updateReservation(id,{reserved_date:nd, reserved_time:nt||null});
  if(ok){ bookState.sel=nd; bookState.editId=null; bookState.adding=false; toast(`${(+nd.slice(5,7))}월 ${(+nd.slice(8,10))}일로 옮겼어요 ✓`); renderWonmuBody(); }
}
function askDelete(id){ bookState.delConfirm=id; renderWonmuBody(); }
function cancelDelete(){ bookState.delConfirm=null; renderWonmuBody(); }
async function confirmDelete(id){
  const el=$('del_reason_'+id); const reason=el?el.value.trim():'';
  await deleteReservation(id, reason);
}
async function deleteReservation(id, reason){
  if(!curCanEdit()){ toast('뷰어 계정은 삭제 권한이 없습니다','err'); return false; }
  const r=reservations.find(x=>x.id===id);
  try{
    // 1) 삭제 전에 로그부터 기록 (로그 실패 시 삭제 중단 — 기록 없는 삭제 방지)
    if(r){
      const log={ reservation_id:id, branch_id:r.branch_id||null, student_code:r.student_code||null,
        student_name:r.student_name||null, school:r.school||null, grade:r.grade||null,
        reserved_date:r.reserved_date||null, reserved_time:r.reserved_time||null,
        status_at_delete:r.status||null, enrolled_at_delete:r.enrolled||null,
        reason:reason||null, deleted_by:(session&&(session.teacherName||session.username))||'알수없음' };
      const { error:logErr } = await sb.from('level_test_deletion_logs').insert(log);
      if(logErr) throw logErr;
    }
    // 2) 실제 삭제
    const { error } = await sb.from('level_test_reservations').delete().eq('id',id);
    if(error) throw error;
    reservations = reservations.filter(r=>r.id!==id);
    bookState.editId=null; bookState.delConfirm=null; toast('예약이 삭제됐어요 (기록 남김)'); renderWonmuBody();
  }catch(e){ console.error('예약 삭제 실패', e); toast('삭제 실패: '+(e.message||e),'err'); }
}

/* ---------- IMS 엑셀 업로드 → 레벨테스트 자동 등록 ---------- */
function triggerExcelUpload(){ const inp=$('ltXlsx'); if(inp){ inp.value=''; inp.click(); } }
function xlDate(s){
  if(typeof s==='number' && s>20000) return xlSerialDate(s);
  const t=String(s==null?'':s);
  let m=t.match(/(\d{4})[.\-/\s]+(\d{1,2})[.\-/\s]+(\d{1,2})/);
  if(m) return `${m[1]}-${_pad(+m[2])}-${_pad(+m[3])}`;
  /* 연도 없이 12/11 · 12-11 · 12.11 · 12월 11일 로 적은 경우 — 올해로 읽되, 지금보다 6개월 넘게 지난 달이면 내년으로 본다(12월에 1/5 를 적으면 내년 1월) */
  m=t.match(/^\s*(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})\s*일?\s*$/);
  if(m){ const mo=+m[1], d=+m[2]; if(mo<1||mo>12||d<1||d>31) return null; const now=new Date(); let y=now.getFullYear(); if(mo < now.getMonth()+1-6) y++; return `${y}-${_pad(mo)}-${_pad(d)}`; }
  return null;
}
/* 엑셀 칸에 01012341234 를 치면 숫자로 읽혀 앞 0 이 사라진다(1012341234). 10자리인데 1로 시작하면 0 을 되붙인다. */
function xlPhone(s){ let d=String(s==null?'':s).replace(/[^0-9]/g,''); if(d.length===10 && d[0]==='1') d='0'+d; return d.length===11?`${d.slice(0,3)}-${d.slice(3,7)}-${d.slice(7)}`:(d||null); }
/* 날짜·시간 칸이 엑셀 날짜/시간 값(숫자)으로 올 때도 읽는다 */
function xlSerialDate(n){ const d=new Date(Date.UTC(1899,11,30)+Math.round(n)*864e5); return `${d.getUTCFullYear()}-${_pad(d.getUTCMonth()+1)}-${_pad(d.getUTCDate())}`; }
function xlTime(v){
  if(typeof v==='number' && v>=0 && v<1){ const m=Math.round(v*1440); return `${_pad(Math.floor(m/60))}:${_pad(m%60)}`; }
  const m=String(v==null?'':v).trim().match(/^(\d{1,2}):(\d{2})/); return m?`${_pad(+m[1])}:${m[2]}`:String(v==null?'':v).trim().slice(0,5);
}
/* 응시구분 글자 → CHESS / ACE */
function xlExamType(v){ const t=String(v||'').toUpperCase().replace(/\s/g,''); if(/ACE|에이스/.test(t)) return 'ACE'; if(/CHESS|체스/.test(t)) return 'CHESS'; return null; }
/* 분원명 핵심어만 남김 — IMS의 '○○정상어학원'·'○○어학CHESS관' 같은 표기를 분원명과 맞추기 위함.
   ('관'·'점' 같은 한 글자는 지우지 않음 → 관악분원 등이 깨지지 않도록) */
function _brCore(s){ return String(s||'').replace(/\s/g,'').replace(/CHESS관|정상어학원|어학원|정상|어학|학원|분원|캠퍼스/g,''); }
/* 여러 후보(장소·분원명)를 받아 가장 잘 맞는 분원을 찾음.
   1) 원문 그대로 정확/포함  2) 핵심어(core) 정확  3) 핵심어 포함(가장 구체적인=긴 것 우선)
   → '수원'과 '수원장안'처럼 겹치는 이름도 더 구체적인 쪽으로 정확히 매칭 */
function matchBranch(...places){
  const cands=places.flat().map(x=>String(x==null?'':x).replace(/\s/g,'')).filter(Boolean);
  if(!cands.length) return null;
  const list=(db.branches||[]).map(b=>({id:b.id, raw:String(b.name||'').replace(/\s/g,''), core:_brCore(b.name)})).filter(x=>x.raw);
  // 1) 원문(공백제거) 정확 일치
  for(const p of cands){ const hit=list.find(x=>x.raw===p); if(hit) return hit.id; }
  // 2) 핵심어 정확 일치
  for(const p of cands){ const pc=_brCore(p); if(pc){ const hit=list.find(x=>x.core===pc); if(hit) return hit.id; } }
  // 3) 핵심어 포함 — 가장 구체적인 것 우선: (a)코어가 긴 것(서수원>수원) (b)같으면 글자상 더 뒤에 나오는 것(수원'장안'→장안)
  for(const p of cands){ const pc=_brCore(p)||p;
    const hit=list.filter(x=>x.core&&pc.includes(x.core))
      .sort((a,b)=> b.core.length-a.core.length || pc.lastIndexOf(b.core)-pc.lastIndexOf(a.core))[0];
    if(hit) return hit.id; }
  // 4) 반대 포함(분원명이 파일 글자를 포함) — 가장 짧은(구체적인) 것
  for(const p of cands){ const pc=_brCore(p);
    const hit=list.filter(x=>x.raw.includes(p)||(pc&&x.core.includes(pc))).sort((a,b)=>a.raw.length-b.raw.length)[0];
    if(hit) return hit.id; }
  return null;
}
async function handleExcelFile(ev){
  if(!curCanEdit()){ toast('뷰어 계정은 업로드 권한이 없습니다','err'); return; }
  const file=ev.target && ev.target.files && ev.target.files[0]; if(!file) return;
  if(typeof XLSX==='undefined'){ toast('엑셀 라이브러리를 불러오지 못했어요','err'); return; }
  toast('엑셀 읽는 중…');
  try{
    if(!bookState.loaded) await ensureReservations();
    const buf=await file.arrayBuffer();
    const wb=XLSX.read(buf,{type:'array'});
    const ws=wb.Sheets[wb.SheetNames[0]];
    const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
    let hi=rows.findIndex(r=>Array.isArray(r)&&r.map(x=>String(x).trim()).includes('이름')&&r.map(x=>String(x).trim()).includes('예약일'));
    if(hi<0){ toast('예약 명단 형식이 아니에요 (헤더 못 찾음)','err'); return; }
    const H=rows[hi].map(x=>String(x==null?'':x).trim());
    const col=n=>H.indexOf(n);
    const cB=col('장소'), cB2=col('분원명'), cD=col('예약일'), cT=col('예약시간'),
      cN=col('이름'), cC=col('회원코드')>=0?col('회원코드'):col('아이디'), cX=col('응시구분'), cW=col('입학 희망 학기')>=0?col('입학 희망 학기'):col('입학희망학기'),
      cS=col('학교'), cG=col('학년'), cP=col('학부모 연락처'), cM=col('공지')>=0?col('공지'):col('메모'), cR=col('접수자');
    if(cN<0||cD<0){ toast('이름·예약일 칸을 못 찾았어요','err'); return; }
    /* 2026-10-28 — 운영자: "엑셀에 조민준이 두명이였거든. 학교·전화번호 다른데 왜 중복으로
       인식한거야? 이름이 같을순 있어. 근데 전화번호까지 같으면 중복으로 인식되어야 하는거고."
       회원코드가 없는 예약(예약 단계엔 IMS 임시등록이 없어서 흔함)은 이름만으로 중복을 봤는데,
       같은 날·같은 시간에 동명이인이 있으면(실제로는 다른 학생) 뒤의 학생이 중복으로 잘못
       건너뛰어졌다(아산탕정 10/31 조민준 2명 중 1명 누락). 사람을 구분하는 기준은 학교보다
       학부모 전화번호가 더 믿을 만하다(같은 학교에 동명이인이 있을 수도 있고, 반대로 전화번호가
       같으면 사실상 같은 집·같은 아이로 봐도 된다) — 그래서 전화번호를 우선으로 쓰고,
       전화번호가 비어 있을 때만 학교로 대신 구분한다. */
    const seen=new Set(reservations.map(r=>`${r.branch_id}|${(r.student_code||r.student_name||'').trim()}|${String(r.reserved_date).slice(0,10)}|${String(r.reserved_time||'').slice(0,5)}|${r.parent_phone||String(r.school||'').trim()}`));
    // ★ 분원 계정이 올리면 파일의 장소/분원명을 신뢰하지 않고 '내 분원'으로 고정.
    //   (운정1이 올렸는데 파일 장소칸이 운정2로 매칭돼 엉뚱한 분원에 들어가는 사고 방지)
    //   어드민만 여러 분원 섞인 파일을 파일값(matchBranch)으로 분배.
    const forcedBranch = (session && session.role!=='admin') ? (session.branchId||null) : null;
    const toInsert=[]; let dup=0, noBr=0, bad=0, wishBad=0; const dupNames=[];
    for(let i=hi+1;i<rows.length;i++){
      const r=rows[i]; if(!r) continue;
      const name=String(r[cN]==null?'':r[cN]).trim(); if(!name) continue;
      const branchId = forcedBranch || matchBranch(cB>=0?r[cB]:'', cB2>=0?r[cB2]:'');
      if(!branchId){ noBr++; continue; }
      const date=xlDate(r[cD]); if(!date){ bad++; continue; }
      const time=xlTime(r[cT]);
      const code=String(r[cC]==null?'':r[cC]).trim();
      const school=String(r[cS]==null?'':r[cS]).trim();
      const phone=xlPhone(r[cP]);
      const memo=String(r[cM]==null?'':r[cM]).trim();
      const canceled=memo.includes('[취소]')||/^취소/.test(memo);
      const identity=phone||school;
      const key=`${branchId}|${(code||name).trim()}|${date}|${time}|${identity}`;
      if(seen.has(key)){ dup++; dupNames.push(name+(identity?`(${identity})`:'')); continue; }
      seen.add(key);
      /* 2026-10-28 — 운영자: "초2로 올리건 초등2로 올리건 무조건 초등,중등으로 인식해야돼.
         맨위엔 초등2로 떴는데 학생정보엔 적은 그대로 들어가서 채점하기 눌렀을때 학년정보가
         안 따라붙어." — 목록 배지는 gradeTxt()로 보여줄 때만 "초등2"로 바꿔서 보여줬을 뿐
         실제 저장값은 "초2" 그대로였다. 레벨테스트 채점 화면(leveltest)의 학년 선택지는
         "초등2"/"중등1" 같은 전체 글자만 있어서, 짧은 "초2"가 넘어가면 학년이 안 골라졌다.
         업로드 시점에 바로 정규화해서 저장값 자체를 "초등2"로 맞춘다. */
      const gradeNorm=gradeTxt(String(r[cG]==null?'':r[cG]).trim())||null;
      // 입학 희망 학기: 글자(26-27 겨울학기)든 학기 id 든 받는다. 그 날짜의 학기·다음 학기들 중에서 찾고 못 찾으면 비워 둔다.
      let wish=null; const wv=cW>=0?String(r[cW]==null?'':r[cW]).trim():'';
      if(wv){ const nm=t=>String(t).replace(/\s/g,''); const hit=waitSemListFor({reserved_date:date}).find(x=>x.id===wv||nm(x.name)===nm(wv)); if(hit) wish=hit.id; else wishBad++; }
      toInsert.push({ branch_id:branchId, student_code:code||null, student_name:name,
        exam_type: cX>=0?xlExamType(r[cX]):null, wish_semester: wish,
        parent_phone:phone, school:school||null,
        grade:gradeNorm, reserved_date:date, reserved_time:time,
        manager:null, memo:memo||null,
        status:canceled?'canceled':'booked', enrolled:'pending' });
    }
    /* 운영자가 "몇 건 중복"이라는 숫자만 보고는 누가 빠졌는지 알 길이 없어서(위 조민준 건처럼
       실제로는 동명이인이 잘못 걸러진 걸 눈치채기 어려웠다) 중복으로 건너뛴 이름을 같이 보여준다. */
    const dupMsg=dupNames.length?` · 중복 ${dup}건 건너뜀: ${dupNames.slice(0,8).join(', ')}${dupNames.length>8?` 외 ${dupNames.length-8}명`:''}`:'';
    if(!toInsert.length){ toast(`추가할 새 예약 없음${dupMsg}${noBr?` · 분원매칭실패 ${noBr}건`:''}`); return; }
    const { data, error } = await sb.from('level_test_reservations').insert(toInsert).select();
    if(error){ console.error(error); toast('등록 실패: '+error.message,'err'); return; }
    if(data) reservations.push(...data);
    let msg=`${(data?data.length:toInsert.length)}건 등록됨${dupMsg}`;
    if(noBr) msg+=` · 분원매칭 실패 ${noBr}`;
    if(bad) msg+=` · 날짜오류 ${bad}`;
    if(wishBad) msg+=` · 입학 희망 학기를 못 알아본 ${wishBad}건은 비워 뒀어요`;
    toast(msg+' ✓');
    renderWonmuBody();
  }catch(e){ console.error('엑셀 처리 실패', e); toast('엑셀을 읽지 못했어요 — 형식을 확인해주세요','err'); }
}

/* ---------- 업무 모듈 stub ---------- */
function renderStub(c,m){
  c.innerHTML=`<div class="page-h"><div><h2><span class="h-ic">${icon(m.ic,24)}</span><span class="em">${m.name}</span></h2><p>${m.sub}</p></div></div>
  <div class="stub"><div class="big">${icon(m.ic,46)}</div><h3>${m.name} 모듈</h3>
  <p>이 영역은 곧 실제 기능으로 채워집니다.<br>아래 세부 메뉴들이 여기에 들어올 예정이에요.</p>
  <div class="chips">${m.items.map(i=>`<span class="chip">${i[0]}</span>`).join('')}</div></div>`;
}

/* ---------- 권한 설정 ---------- */
const LEVELS=['안보임','보기','수정','삭제'];
let permEditRole='branch', permOpened={wonmu:true};
function renderPerm(c){
  const roles=[['admin','관리자 (본사)'],['branch','분원 관리자'],['teacher','선생님'],['assistant','보조']];
  const saved=loadPerms(); const cur=saved[permEditRole]||ROLE_PRESET[permEditRole];
  let h=`<div class="page-h"><div><h2><span class="h-ic">${icon('perm',24)}</span><span class="em">권한 설정</span></h2><p>역할을 고르고 메뉴별 권한을 지정하세요. (v1은 모듈 단위로 적용 — 세부 항목은 기능 완성 시 연결)</p></div></div>`;
  h+=`<div class="bar-ctl"><span class="lbl">설정 역할</span>
    <select onchange="permEditRole=this.value;renderPerm(document.getElementById('content'))">${roles.map(r=>`<option value="${r[0]}" ${r[0]===permEditRole?'selected':''}>${r[1]}</option>`).join('')}</select>
    <div class="presets"><span class="pl">프리셋:</span>
      <button class="preset-btn" onclick="applyPreset('admin')">본사</button>
      <button class="preset-btn" onclick="applyPreset('branch')">분원관리자</button>
      <button class="preset-btn" onclick="applyPreset('teacher')">선생님</button>
      <button class="save-btn" onclick="doSavePerm()">저장</button></div></div>`;
  h+=`<div class="legend2"><span><span class="kdot" style="background:var(--neg)"></span>안보임</span><span><span class="kdot" style="background:var(--warn)"></span>보기</span><span><span class="kdot" style="background:var(--brand)"></span>수정</span><span><span class="kdot" style="background:#6d4fd0"></span>삭제</span></div>`;
  h+='<div class="tree">';
  const allMods=MODULES.concat([{key:'perm',ic:'perm',name:'권한 설정',sub:'이 화면 접근 권한 (메타)',items:[]}]);
  allMods.forEach(m=>{
    const lv=(cur[m.key]!=null)?cur[m.key]:0;
    h+=`<div class="cat"><div class="cat-head">
      <div class="cat-ic">${icon(m.ic)}</div><div><div class="cat-nm">${m.name}</div><div class="cat-sub">${m.sub}</div></div>
      <div class="cat-right"><div class="seg">${LEVELS.map((L,l)=>`<button data-l="${l}" class="${lv===l?'on':''}" onclick="setPermLv('${m.key}',${l})">${L}</button>`).join('')}</div></div>
    </div></div>`;
  });
  h+='</div>';
  c.innerHTML=h;
}
function curPermObj(){ const saved=loadPerms(); if(!saved[permEditRole]) saved[permEditRole]=Object.assign({},ROLE_PRESET[permEditRole]); return saved; }
function setPermLv(mod,l){ const s=curPermObj(); s[permEditRole][mod]=l; savePerms(s); renderPerm($('content')); }
function applyPreset(p){ const s=loadPerms(); s[permEditRole]=Object.assign({},ROLE_PRESET[p]); savePerms(s); renderPerm($('content')); toast('"'+p+'" 프리셋 적용됨'); }
function doSavePerm(){ toast('저장됐어요 ✓'); if(session.role) buildSidebar(); }

/* ================= 계정 관리 (관리자 전용) ================= */
function reloadUsers(){
  return sb.from('users').select('*').then(({data,error})=>{
    if(error){ console.error(error); return; }
    const t=TABLES.find(x=>x.key==='users'); db.users=(data||[]).map(t.fromRow);
  });
}
function reloadBranches(){
  return sb.from('branches').select('*').then(({data,error})=>{
    if(error){ console.error(error); return; }
    const t=TABLES.find(x=>x.key==='branches'); db.branches=(data||[]).map(t.fromRow);
  });
}
/* 분원 관리 카드 (어드민 전용) — 분원 목록 + 삭제 */
function accBranchCard(){
  if(session.role!=='admin') return '';
  const rows=(db.branches||[]).map(b=>{
    const nRec=(db.semesterRecords||[]).filter(r=>r.branchId===b.id).length;
    const nUser=(db.users||[]).filter(u=>u.branchId===b.id).length;
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:9px;margin-bottom:6px">
      <div><b>${esc(b.name)}</b> <span style="color:var(--ink-3);font-size:12px">· 기록 ${nRec} · 계정 ${nUser}</span></div>
      <button onclick="delBranch('${b.id}')" style="border:1px solid #f3cdcf;color:#d03b3b;background:#fff;border-radius:7px;padding:5px 13px;font:inherit;font-weight:700;font-size:12.5px;cursor:pointer">삭제</button>
    </div>`;
  }).join('');
  return `<div class="acc-card"><div class="acc-h">분원 관리 <span style="font-weight:600;color:var(--ink-3);font-size:12px">— 어드민 전용 · 삭제는 되돌릴 수 없어요</span></div>${rows||'<div style="color:var(--ink-3);font-size:13px">분원이 없어요</div>'}</div>`;
}
async function delBranch(id){
  if(session.role!=='admin'){ toast('권한이 없어요','err'); return; }
  const b=(db.branches||[]).find(x=>x.id===id); if(!b) return;
  const nRec=(db.semesterRecords||[]).filter(r=>r.branchId===id).length;
  const nUser=(db.users||[]).filter(u=>u.branchId===id).length;
  let msg='‘'+b.name+'’ 분원을 삭제할까요?';
  if(nRec||nUser) msg+='\n\n⚠️ 이 분원에 학생 기록 '+nRec+'건, 계정 '+nUser+'개가 남아 있어요.\n분원만 삭제되고 그 데이터는 남습니다(소속 없는 데이터가 됨).\n정말 삭제하려면 확인을 누르세요.';
  if(!confirm(msg)) return;
  try{
    const { error }=await sb.from('branches').delete().eq('id',id);
    if(error) throw error;
    await reloadBranches();
    if(accView.branch===id) accView.branch='';
    renderAccounts($('content'));
    toast(b.name+' 분원 삭제됨 ✓');
  }catch(e){ console.error(e); toast('삭제 실패 — '+(e.message||''),'err'); }
}
/* 계정관리 분원 드롭다운: 일반 선택 or "＋ 새 분원 추가…" */
function onAcBranchChange(v){
  if(v==='__add__'){ addBranchPrompt(); return; }
  accView.branch=v; renderAccounts($('content'));
}
async function addBranchPrompt(){
  const name=(prompt('추가할 분원 이름을 입력하세요 (예: 탕정분원)')||'').trim();
  if(!name){ renderAccounts($('content')); return; }                 // 취소 → 드롭다운 원상복구
  const dup=(db.branches||[]).find(b=>b.name===name);
  if(dup){ toast('이미 있는 분원이에요'); accView.branch=dup.id; renderAccounts($('content')); return; }
  try{
    const id=uid('br');
    const { error }=await sb.from('branches').insert({id, name});
    if(error) throw error;
    await reloadBranches();
    accView.branch=id;
    toast('분원 추가됨: '+name+' ✓');
  }catch(e){ console.error(e); toast('분원 추가 실패 — '+(e.message||''),'err'); }
  renderAccounts($('content'));
}
function tierLabelOf(u){
  if(u.role==='admin') return u.isManager?'본사 관리자':'본사 일반';
  if(u.role==='branch') return u.isManager?'분원 관리자':'분원 일반';
  if(u.role==='teacher') return '담임';
  return u.role||'-';
}
function menusTextOf(u){
  if(u.isManager) return '전체';
  if(u.role==='teacher') return '담임 화면';
  try{ const a=JSON.parse(u.menus||'[]'); return a.length? a.map(k=>MENU_LABEL[k]||k).join(', ') : '지정 없음'; }catch(e){ return '지정 없음'; }
}
/* ---- 계정관리 v2 상태/헬퍼 ---- */
let accView={ mode:'roster', editId:null, branch:null };
function accSetMode(m){ accView.mode=m; renderAccounts($('content')); }
function openAccEdit(id){ accView.editId=id; renderAccounts($('content')); try{ window.scrollTo({top:0,behavior:'smooth'}); const el=$('content'); if(el&&el.scrollIntoView) el.scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){} }
function accScopeIsHQ(){ return session.role==='admin'; }
function titleLabel(tk){ return (TITLE_MAP[tk]&&TITLE_MAP[tk].label)||''; }
function tierClass(u){ if(u.canManage) return 'mgr'; if(u.title==='teacher'||u.role==='teacher') return 'tea'; return 'mem'; }
function capText(u){ const p=[]; if(u.canManage)p.push('계정관리'); p.push(u.canEdit?'수정':'뷰어'); if(u.active===false)p.push('비활성'); return p.join(' · '); }
function titleOptionsFor(){ const keys=accScopeIsHQ()?HQ_TITLES:BR_TITLES; return TITLES.filter(t=>keys.includes(t.k)); }
// 로스터 선생님 이름(해당 분원, 계정 미보유자만)
function rosterTeacherNames(branchId){
  const semId=state.semId;                                   // 현재 선택 학기 기준
  const set=new Set();
  (db.semesterRecords||[]).forEach(r=>{
    if(semId && r.semesterId!==semId) return;
    if(branchId && r.branchId!==branchId) return;
    String(r.teacher||'').split(',').forEach(t=>{ t=t.trim(); if(t&&t!=='미배정') set.add(t); });  // 담임 2명(콤마) 분리
  });
  const used=new Set((db.users||[]).filter(u=>u.teacherName).map(u=>u.teacherName));
  return [...set].filter(n=>!used.has(n)).sort((a,b)=>a.localeCompare(b));
}
// 메뉴 체크박스 트리
/* 메뉴 권한(계층·가로) — 처음엔 상위 4개만, 누르면 그 아래가 가로로 펼쳐짐. 원무·총무는 묶음(권한 아님). */
const MTREE_CSS=`<style>
.mtree .mrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mtree .chip{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line,#e7e3f2);border-radius:10px;padding:7px 12px;font-size:13.5px;font-weight:700;color:var(--ink-1,#2f2b3a);background:#fff;cursor:pointer;user-select:none}
.mtree .chip .bx{width:15px;height:15px;border:1.6px solid #cfc7e6;border-radius:4px;flex:none;position:relative}
.mtree .chip.on{background:var(--soft,#f3f0fc);border-color:var(--brand,#7C5CFF);color:var(--brand,#7C5CFF)}
.mtree .chip.on .bx{background:var(--brand,#7C5CFF);border-color:var(--brand,#7C5CFF)}
.mtree .chip.on .bx::after{content:'';position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.mtree .chip .arw{color:var(--ink-3,#9a94ad);font-size:11px;margin-left:1px}
.mtree .mpanel{margin:8px 0 0 14px;padding:10px 12px;border-left:2.5px solid #e0d8f5;background:var(--surface-2,#faf9ff);border-radius:0 10px 10px 0}
.mtree .mpanel .mpt{font-size:11.5px;font-weight:800;color:var(--brand,#7C5CFF);margin-bottom:8px}
</style>`;
function nodeExpanded(node,S){ return (node.k&&S.has(node.k)) || (node.sub&&node.sub.some(c=>nodeExpanded(c,S))); }
function menuChip(node,S){
  const isGroup=!node.k, hasKids=node.sub&&node.sub.length;
  const checked = node.k?S.has(node.k):false;
  const exp = hasKids && nodeExpanded(node,S);
  const on = checked || (isGroup&&exp);
  const pid = hasKids ? 'mp_'+(node.k||node.label) : '';
  return `<label class="chip ${on?'on':''}"><input type="checkbox" ${node.k?`value="${node.k}"`:'data-group="1"'} ${on?'checked':''} ${pid?`data-panel="${pid}"`:''} onchange="mtoggle(this)" style="position:absolute;opacity:0;width:0;height:0"><span class="bx"></span>${esc(node.label)}${hasKids?' <span class="arw">▾</span>':''}</label>`;
}
function menuRow(nodes,S){
  const chips = nodes.map(n=>menuChip(n,S)).join('');
  const panels = nodes.filter(n=>n.sub&&n.sub.length).map(n=>{
    const pid='mp_'+(n.k||n.label);
    return `<div class="mpanel" id="${pid}" style="display:${nodeExpanded(n,S)?'block':'none'}"><div class="mpt">${esc(n.label)}</div>${menuRow(n.sub,S)}</div>`;
  }).join('');
  return `<div class="mrow">${chips}</div>${panels}`;
}
function menuChkHtml(sel){ const S=new Set(sel||[]); return `${MTREE_CSS}<div class="mtree">${menuRow(MENU_TREE,S)}</div>`; }
function mtoggle(cb){
  const chip=cb.closest('.chip'); if(chip) chip.classList.toggle('on', cb.checked);
  const pid=cb.dataset.panel;
  if(pid){ const panel=document.getElementById(pid);
    if(panel){ panel.style.display=cb.checked?'block':'none';
      if(!cb.checked){ panel.querySelectorAll('input[type=checkbox]').forEach(c=>{ c.checked=false; const cl=c.closest('.chip'); if(cl)cl.classList.remove('on'); if(c.dataset.panel){ const pp=document.getElementById(c.dataset.panel); if(pp)pp.style.display='none'; } }); }
    }
  }
  if(cb.checked){ let panel=cb.closest('.mpanel');   // 하위 체크 시 상위(원무·인원현황) 자동 켜기
    while(panel){ const op=document.querySelector('input[data-panel="'+panel.id+'"]'); if(op&&!op.checked){ op.checked=true; const ol=op.closest('.chip'); if(ol)ol.classList.add('on'); } panel=panel.parentElement&&panel.parentElement.closest('.mpanel'); }
  }
}
function readMenuChk(){ const a=[]; document.querySelectorAll('#acMenus input[type=checkbox]').forEach(b=>{ if(b.checked && !b.dataset.group && b.value) a.push(b.value); });
  if(a.some(k=>k.indexOf('inwon.')===0) && a.indexOf('inwon')<0) a.push('inwon');   // 세부 있으면 인원현황 접근권한 보장
  return a; }
// 직급 바꿔도 메뉴는 자동 체크 안 함(사람이 직접 선택). 단, 담임은 시험채점만 자동 체크.
function onTitleChange(){
  const tk=$('acTitle')?$('acTitle').value:''; const T=TITLE_MAP[tk]||{};
  if(tk==='teacher'){ const host=$('acMenus'); const row=host&&host.querySelector('.amrow'); if(row) row.innerHTML=menuChkHtml(['grading']); }
  const et=$('acEditWrap'); if(et) et.style.display=T.editToggle?'flex':'none';
}
function renderAccounts(c){
  const isHQ=accScopeIsHQ();
  const editing = accView.editId ? (db.users||[]).find(u=>u.id===accView.editId) : null;
  let h=`<div class="page-h"><div><h2><span class="h-ic">${icon('perm',24)}</span><span class="em">계정 관리</span></h2><p>아이디를 만들고 직급·권한을 지정하세요.</p></div></div>`;
  h += editing ? accEditCard(editing) : accCreateCard(isHQ);
  h += accListCard();
  h += accBranchCard();
  c.innerHTML=h;
  if(!editing) onTitleChange();   // 생성카드 초기 프리셋
}
function accCreateCard(isHQ){
  const mode = isHQ ? 'manual' : (accView.mode||'roster');   // 본사(admin)는 항상 직접입력
  const brId = isHQ ? (accView.branch||'') : session.branchId;
  const names = rosterTeacherNames(brId||session.branchId);
  const titles = titleOptionsFor();
  let h=`<div class="acc-card"><div class="acc-h">새 계정 만들기</div>`;
  if(!isHQ){   // 분원 계정관리에서만 모드 토글(선생님 드롭다운/직접입력)
    const btn=(m,l)=>`<button type="button" onclick="accSetMode('${m}')" style="padding:5px 12px;border-radius:7px;border:1px solid var(--line);background:${mode===m?'var(--brand)':'var(--surface-2)'};color:${mode===m?'#fff':'var(--ink-2)'};font-size:12.5px;cursor:pointer">${l}</button>`;
    h+=`<div style="display:flex;gap:6px;margin-bottom:12px">${btn('roster','선생님 목록에서')}${btn('manual','직접 입력')}</div>`;
  }
  h+=`<div class="acc-form">`;
  if(isHQ) h+=`<div class="af"><label>분원</label><select id="acBranch" onchange="onAcBranchChange(this.value)"><option value="">본사</option>${(db.branches||[]).map(b=>`<option value="${b.id}" ${b.id===brId?'selected':''}>${esc(b.name)}</option>`).join('')}<option value="__add__">＋ 새 분원 추가…</option></select></div>`;
  if(mode==='roster') h+=`<div class="af"><label>선생님</label><select id="acName">${names.length?names.map(n=>`<option>${esc(n)}</option>`).join(''):'<option value="">등록 가능한 선생님 없음</option>'}</select></div>`;
  else h+=`<div class="af"><label>이름</label><input id="acName" placeholder="이름"></div>`;
  h+=`<div class="af"><label>아이디</label><input id="acUser" autocomplete="off"></div>`;
  h+=`<div class="af"><label>비밀번호</label><input id="acPw" autocomplete="off"></div>`;
  h+=`<div class="af"><label>직급</label><select id="acTitle" onchange="onTitleChange()">${titles.map(t=>`<option value="${t.k}">${t.label}</option>`).join('')}</select></div>`;
  h+=`<div class="af" id="acEditWrap" style="display:none;align-items:center"><label>수정 권한</label><label class="amchk"><input type="checkbox" id="acEdit"> 허용</label></div>`;
  h+=`</div>`;
  h+=`<div class="acc-menus" id="acMenus"><div class="aml">이 계정이 볼 메뉴</div><div class="amrow">${menuChkHtml([])}</div></div>`;
  h+=`<button class="acc-btn" onclick="createAccount()">＋ 계정 생성</button></div>`;
  return h;
}
function accEditCard(u){
  const titles=titleOptionsFor(); let sel=[]; try{sel=JSON.parse(u.menus||'[]');}catch(e){}
  const T=TITLE_MAP[u.title]||{};
  let h=`<div class="acc-card"><div class="acc-h">계정 편집 — ${esc(u.username)}${u.teacherName?' ('+esc(u.teacherName)+')':''} <button type="button" onclick="accView.editId=null;renderAccounts($('content'))" style="float:right;border:none;background:var(--surface-2);border-radius:6px;padding:2px 9px;cursor:pointer">닫기</button></div>`;
  h+=`<div class="acc-form">`;
  h+=`<div class="af"><label>직급</label><select id="acTitle" onchange="onTitleChange()">${titles.map(t=>`<option value="${t.k}" ${t.k===u.title?'selected':''}>${t.label}</option>`).join('')}</select></div>`;
  h+=`<div class="af" id="acEditWrap" style="display:${T.editToggle?'flex':'none'};align-items:center"><label>수정 권한</label><label class="amchk"><input type="checkbox" id="acEdit" ${u.canEdit?'checked':''}> 허용</label></div>`;
  h+=`<div class="af" style="align-items:center"><label>상태</label><label class="amchk"><input type="checkbox" id="acActive" ${u.active!==false?'checked':''}> 재직(해제 시 비활성)</label></div>`;
  h+=`<div class="af"><label>새 비밀번호</label><input id="acPw" placeholder="바꿀 때만 입력"></div>`;
  h+=`</div>`;
  h+=`<div class="acc-menus" id="acMenus"><div class="aml">이 계정이 볼 메뉴</div><div class="amrow">${menuChkHtml(sel)}</div></div>`;
  h+=`<button class="acc-btn" onclick="saveAccountEdit('${u.id}')">저장</button></div>`;
  return h;
}
function accListCard(){
  const isHQ=accScopeIsHQ();
  let users;
  if(isHQ) users=(db.users||[]).filter(u=> HQ_TITLES.includes(u.title) || (!u.title && (u.role==='admin' || (u.role==='branch'&&u.canManage))) );
  else users=(db.users||[]).filter(u=> u.branchId===session.branchId || u.id===session.userId);
  const rank=u=> u.title==='admin'?0 : u.canManage?1 : (u.title==='teacher'||u.role==='teacher')?4 : 2;
  users.sort((a,b)=> rank(a)-rank(b) || String(a.username||'').localeCompare(b.username||''));
  let h=`<div class="acc-card"><div class="acc-h">계정 목록 <span class="acc-cnt">${users.length}</span></div>`;
  if(!users.length) h+=`<div class="empty-msg">계정이 없어요.</div>`;
  users.forEach(u=>{
    const isMe=u.id===session.userId;
    const brName=(db.branches.find(b=>b.id===u.branchId)||{}).name||((u.role==='admin')?'본사':'');
    const lbl=u.title?titleLabel(u.title):tierLabelOf(u);
    h+=`<div class="acc-row" style="${u.active===false?'opacity:.5':''}">
      <div class="acc-u"><b>${esc(u.username)}</b>${u.teacherName?`<span class="acc-nm">${esc(u.teacherName)}</span>`:''}${brName?`<span class="acc-nm">${esc(brName)}</span>`:''}</div>
      <div><span class="acc-badge ${tierClass(u)}">${esc(lbl)}</span></div>
      <div class="acc-mn">${esc(capText(u))}</div>
      <div class="acc-act">${isMe?`<button onclick="resetAccountPw('${u.id}')">내 비번</button>`:`<button onclick="openAccEdit('${u.id}')">편집</button> <button onclick="delAccount('${u.id}')" style="color:var(--neg)">삭제</button>`}</div>
    </div>`;
  });
  h+=`</div>`;
  return h;
}
async function createAccount(){
  const isHQ=accScopeIsHQ();
  const name=($('acName')?$('acName').value:'').trim();
  const user=($('acUser')?$('acUser').value:'').trim();
  const pw=($('acPw')?$('acPw').value:'').trim();
  const tk=$('acTitle').value; const T=TITLE_MAP[tk]||{};
  if(!user||!pw){ toast('아이디와 비밀번호를 입력하세요','err'); return; }
  if((db.users||[]).some(u=>u.username===user)){ toast('이미 존재하는 아이디입니다','err'); return; }
  const branchId = T.tier==='hq' ? null : (isHQ ? (accView.branch||null) : session.branchId);
  if(T.tier!=='hq' && !branchId){ toast('분원을 선택하세요','err'); return; }
  const role = T.tier==='hq' ? 'admin' : (tk==='teacher'?'teacher':(tk==='assistant'?'assistant':'branch'));
  const canEdit = T.editToggle ? !!($('acEdit')&&$('acEdit').checked) : !!T.edit;
  const row={ id:uid('u'), username:user, role, teacher_name:name||null, branch_id:branchId,
    is_manager:!!T.manage, menus:JSON.stringify(readMenuChk()), title:tk, active:true, can_manage:!!T.manage, can_edit:canEdit };
  if(pwColumnExists()) row.password=pw;   // 2단계 SQL 전이면 칼럼이 NOT NULL 일 수 있어 같이 넣어준다
  try{ const { error }=await sb.from('users').insert(row); if(error) throw error;
    await setUserPwSafe(row.id, pw);      // 비밀번호는 서버(해시)에만 저장
    await reloadUsers(); toast('계정 생성 완료 ✓'); accView.editId=null; renderAccounts($('content'));
  }catch(e){ console.error(e); toast('생성 실패: '+(e.message||''),'err'); }
}
async function saveAccountEdit(id){
  const u=(db.users||[]).find(x=>x.id===id); if(!u) return;
  const tk=$('acTitle').value; const T=TITLE_MAP[tk]||{};
  const canEdit = T.editToggle ? !!($('acEdit')&&$('acEdit').checked) : !!T.edit;
  const patch={ title:tk, menus:JSON.stringify(readMenuChk()), can_manage:!!T.manage, can_edit:canEdit,
    active:!!($('acActive')&&$('acActive').checked), is_manager:!!T.manage,
    role: T.tier==='hq'?'admin':(tk==='teacher'?'teacher':(tk==='assistant'?'assistant':'branch')) };
  const np=($('acPw')?$('acPw').value:'').trim();
  try{ const { error }=await sb.from('users').update(patch).eq('id',id); if(error) throw error;
    if(np) await setUserPwSafe(id, np);
    await reloadUsers(); toast('저장됨 ✓'); accView.editId=null; renderAccounts($('content'));
  }catch(e){ console.error(e); toast('저장 실패: '+(e.message||''),'err'); }
}
async function resetAccountPw(id){
  const u=(db.users||[]).find(x=>x.id===id); if(!u) return;
  const np=prompt(`${u.username} 계정의 새 비밀번호:`); if(np==null) return;
  if(!np.trim()){ toast('비밀번호를 입력하세요','err'); return; }
  try{ const r=await setUserPwSafe(id, np.trim()); if(r===null) return; await reloadUsers(); toast('비밀번호 변경됨 ✓'); }
  catch(e){ console.error(e); toast('변경 실패: '+((e&&e.message)||''),'err'); }
}
async function delAccount(id){
  const u=(db.users||[]).find(x=>x.id===id); if(!u) return;
  if(!confirm(`${u.username} 계정을 완전히 삭제할까요?\n되돌릴 수 없습니다. (임시 정지는 편집→재직 해제를 쓰세요)`)) return;
  try{ const { error }=await sb.from('users').delete().eq('id',id); if(error) throw error; await reloadUsers(); toast('삭제됨'); renderAccounts($('content')); }
  catch(e){ console.error(e); toast('삭제 실패: '+(e.message||''),'err'); }
}
async function changeMyPw(){
  const u=curUser(); if(!u||!u.id){ toast('세션 확인 필요','err'); return; }
  const cur=prompt('현재 비밀번호를 입력하세요:'); if(cur==null) return;
  const np=prompt('새 비밀번호를 입력하세요 (4자 이상):'); if(np==null) return;
  if(np.trim().length<4){ toast('비밀번호는 4자 이상이어야 합니다','err'); return; }
  try{
    initSupabase();
    const { error }=await sb.rpc('jls_change_password',{p_login:u.username,p_old:cur,p_new:np.trim()});
    if(error){ if(rpcMissing(error)) throw 'legacy'; throw error; }
    _actorPw=np.trim(); await reloadUsers(); toast('비밀번호가 변경되었습니다 ✓');
  }catch(e){
    if(e==='legacy'){
      if(u.password!==cur){ toast('현재 비밀번호가 올바르지 않습니다','err'); return; }
      const { error }=await sb.from('users').update({password:np.trim()}).eq('id',u.id);
      if(error){ toast('변경 실패','err'); return; }
      await reloadUsers(); toast('비밀번호가 변경되었습니다 ✓'); return;
    }
    console.error(e); toast((e&&e.message)||'변경 실패','err');
  }
}
window.accSetMode=accSetMode; window.openAccEdit=openAccEdit; window.onTitleChange=onTitleChange; window.createAccount=createAccount; window.saveAccountEdit=saveAccountEdit; window.resetAccountPw=resetAccountPw; window.delAccount=delAccount; window.changeMyPw=changeMyPw;

/* ---------- 토스트 ---------- */
/* 저장 중 화면 잠금 — 여러 건을 도는 동안 진행 상황을 보여준다.
   (인원관리 앱에만 있던 함수라 루트 앱에서 호출하면 터졌다) */
function showSaving(msg){
  let ov=document.getElementById('savingOv');
  if(!ov){
    if(!document.getElementById('jhSpinCss')){
      const st=document.createElement('style'); st.id='jhSpinCss';
      st.textContent='@keyframes jhspin{to{transform:rotate(360deg)}}'
        +'@media (prefers-reduced-motion:reduce){#savingOv .sp{animation:none}}';
      document.head.appendChild(st);
    }
    ov=document.createElement('div'); ov.id='savingOv';
    ov.style.cssText='position:fixed;inset:0;background:rgba(20,20,30,.42);display:flex;'
      +'align-items:center;justify-content:center;z-index:99998';
    ov.innerHTML='<div style="background:#fff;border-radius:14px;padding:20px 26px;min-width:230px;'
      +'box-shadow:0 16px 50px rgba(0,0,0,.25);text-align:center">'
      +'<div class="sp" style="width:26px;height:26px;margin:0 auto 11px;border:3px solid #ece8f5;'
      +'border-top-color:#8b6ee8;border-radius:50%;animation:jhspin .8s linear infinite"></div>'
      +'<div class="msg" style="font-size:13.5px;font-weight:800;color:#3a3742"></div>'
      +'<div style="font-size:11.5px;color:#a9a2b6;margin-top:5px">끝날 때까지 새로고침하지 마세요</div></div>';
    document.body.appendChild(ov);
  }
  ov.querySelector('.msg').textContent=msg||'저장 중…';
  ov.style.display='flex';
}
function hideSaving(){ const ov=document.getElementById('savingOv'); if(ov) ov.style.display='none'; }
let tt; function toast(m,kind){ const t=$('toast'); t.textContent=m; t.className=(kind==='err'?'err ':'')+'show'; clearTimeout(tt); tt=setTimeout(()=>t.className='',1800); }

/* ---------- 부팅 ---------- */
async function boot(){
  /* 로그인 전에는 서버에서 아무것도 안 받아온다 —
     예전엔 로그인 화면이 뜨기도 전에 users 표(비밀번호 포함)를 통째로 내려받았다. */
  initSupabase();
  loadSession();
  /* 바탕화면 위젯(widget/)에서 학생의 [채점] 을 누르면 index.html?lt=예약id 로 온다(2026-12-22 운영자: 홈페이지를 안 열고 위젯 버튼으로 바로 채점 화면).
     위젯은 그 컴퓨터에 계정을 기억해 두니(비밀번호는 아님), 이 탭에 로그인이 없으면 위젯의 계정으로 들어간다.
     위젯에서 온 주소(?lt=)일 때만 이렇게 한다 — 그냥 홈페이지를 열면 예전처럼 로그인 화면. */
  const _wq=new URLSearchParams(location.search), _wlt=_wq.get('lt');
  if(_wlt){ try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){} }
  if(_wlt && !session){ try{ const w=JSON.parse(localStorage.getItem('jls_widget_session_v1')); if(w&&w.userId) setSession({userId:w.userId,username:w.username,role:w.role,branchId:w.branchId,teacherName:w.teacherName||null}); }catch(e){} }
  /* 바탕화면 위젯 프로그램(desktop-widget/)은 브라우저와 저장소가 달라 위 방법을 못 쓴다 — 계정 id 만 ?wu= 로 넘기고,
     권한·분원은 주소가 아니라 users 표에서 다시 읽는다(주소의 값을 그대로 믿지 않게). 없는 계정·꺼진 계정이면 로그인 화면. */
  const _wu=_wq.get('wu'); let _wDb=false;
  if(_wlt && !session && _wu){
    try{ await loadDB(); _wDb=true; const u=(db.users||[]).find(x=>x.id===_wu && x.active!==false); if(u) setSession({userId:u.id,username:u.username,role:u.role,branchId:u.branchId,teacherName:u.teacherName||null}); }catch(e){ console.warn('위젯 계정 확인 실패',e); }
  }
  if(!session){ $('loading').classList.add('hide'); showLogin(); return; }
  try{
    if(!_wDb) await loadDB();
  }catch(e){
    $('loading').innerHTML='<div class="lt" style="color:var(--neg)">데이터를 불러오지 못했습니다.<br>인터넷 연결 또는 Supabase 상태를 확인하세요.</div>';
    console.error(e); return;
  }
  $('loading').classList.add('hide');
  if(db.users.some(u=>u.id===session.userId)){ enterApp(); if(_wlt) ltWidgetJump(_wlt); }
  else { clearSession(); showLogin(); }
}
/* 위젯에서 누른 학생 → 신규 › 레벨테스트 의 그 학생 채점 화면(채점이 끝났으면 성적표). TEST 예약의 '채점하기'와 같은 ltGoScore 를 쓴다. */
async function ltWidgetJump(rid){
  if(!groupVisible('wonmu')){ toast('이 계정은 레벨테스트 화면을 볼 수 없어요','err'); return; }
  await ensureReservations();
  const r=reservations.find(x=>String(x.id)===String(rid));
  state.view='wonmu'; wonmuState.group='wonmu'; wonmuState.view='leveltest'; buildSidebar(); render();
  if(!r){ toast('그 예약을 찾지 못했어요','err'); return; }
  ltGoScore(r.id);
}
window.nav=nav; window.setPermLv=setPermLv; window.applyPreset=applyPreset; window.doSavePerm=doSavePerm; window.state=state; window.render=render;
window.wonmuGo=wonmuGo; window.ltSetPeriod=ltSetPeriod; window.ltSetFilter=ltSetFilter; window.ltSetListBranch=ltSetListBranch; window.ltSetPage=ltSetPage; window.ltSetSearch=ltSetSearch; window.toggleDelLog=toggleDelLog; window.openBranchCalendar=openBranchCalendar; window.triggerExcelUpload=triggerExcelUpload;
window.saveResExam=saveResExam; window.ltAskDel=ltAskDel; window.ltDelClose=ltDelClose; window.ltDelGo=ltDelGo; window.ltSetExam=ltSetExam; window.ltTemplateXlsx=ltTemplateXlsx; window.ltMonthXlsx=ltMonthXlsx; window.ltFormReset=ltFormReset; window.ltSetTab=ltSetTab; window.anSetBranch=anSetBranch; window.anSetType=anSetType; window.anSetPeriod=anSetPeriod; window.anSetGrade=anSetGrade; window.anExportCsv=anExportCsv; window.anExamPg=anExamPg; window.anLevelPg=anLevelPg; window.anListPg=anListPg;
window.ltSetGrade=ltSetGrade; window.ltTip=ltTip; window.ltTipHide=ltTipHide; window.ltTipPage=ltTipPage;
window.ltScoreFind=ltScoreFind; window.ltScorePeriod=ltScorePeriod; window.openScoreTest=openScoreTest; window.ltResSave=ltResSave; window.ltResLvl=ltResLvl; window.openScoreView=openScoreView; window.closeLevelTest=closeLevelTest; window.openResInCalendar=openResInCalendar;
window.openExam=openExam; window.closeExam=closeExam; window.examBack=examBack;
window.setDashView=setDashView; window.mgSetRange=mgSetRange; window.mgSetBranch=mgSetBranch; window.delBranch=delBranch; window.mgSetLtRange=mgSetLtRange;
window.banSetBranch=banSetBranch; window.downloadBanXlsx=downloadBanXlsx;
window.openSms=openSms; window.smsSetExam=smsSetExam; window.smsToggleFree=smsToggleFree; window.closeSms=closeSms; window.copySms=copySms;
window.addEventListener('message', async (e)=>{
  if(e.data && e.data.type==='lt-saved'){
    closeLevelTest();
    await ensureReservations();
    if(state.view==='wonmu') renderWonmuBody();
    toast('레벨테스트 결과가 저장됐어요 ✓');
  }
});
window.calMove=calMove; window.selDay=selDay; window.openAddForm=openAddForm; window.editRes=editRes; window.branchFilterChange=branchFilterChange;
window.submitReservation=submitReservation; window.setResStatus=setResStatus; window.jhSetQ=jhSetQ; window.jhSetLBr=jhSetLBr; window.jhSetLSt=jhSetLSt;
window.jhFixAsk=jhFixAsk; window.jhFixToNext=jhFixToNext; window.jhFixToCur=jhFixToCur;
window.jhFixAllAsk=jhFixAllAsk; window.jhFixAllRun=jhFixAllRun;
window.jhFixDate=jhFixDate; window.jhFixDateAll=jhFixDateAll;
window.jhErrModal=jhErrModal;
window.semChipEdit=semChipEdit; window.semChipDone=semChipDone; window.setResEnrolled=setResEnrolled; window.resEnrollAsk=resEnrollAsk; window.resEnrollNext=resEnrollNext; window.resEnrollWait=resEnrollWait; window.resEnrollNow=resEnrollNow; window.resWaitHere=resWaitHere; window.resKeepEnrolled=resKeepEnrolled; window.resMissWarn=resMissWarn; window.resAutoWaitInfo=resAutoWaitInfo; window.setWaitSemester=setWaitSemester; window.saveResReason=saveResReason; window.saveResInfo=saveResInfo; window.deleteReservation=deleteReservation; window.askDelete=askDelete; window.confirmDelete=confirmDelete; window.cancelDelete=cancelDelete; window.toggleDelLog=toggleDelLog; window.moveReservation=moveReservation;
$('loginBtn').addEventListener('click', doLogin);
$('loginPw').addEventListener('keydown', e=>{ if(e.key==='Enter') doLogin(); });
$('logoutBtn').addEventListener('click', logout);
{ const _x=$('ltXlsx'); if(_x) _x.addEventListener('change', handleExcelFile); }
boot();