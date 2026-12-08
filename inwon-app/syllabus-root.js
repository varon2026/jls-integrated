/* 통합관리(루트 앱)에서 실라버스를 '바로' 띄우기 위한 연결부.
   예전엔 학사관리 앱 전체(app.js 700KB + 모든 표)를 iframe 으로 불러와서 화면이 한 박자 늦게 떴다.
   지금은 통합관리가 이미 들고 있는 db(전체명단·학기·분원)를 그대로 쓰고, 실라버스·교재리스트 표 두 개만 새로 읽는다.
   학사관리 앱에만 있던 작은 함수 둘(getBranch·teacherKey)을 여기서 채워 준다. 학사관리 앱에서는 이 파일을 안 부른다. */
if(typeof normTeacher!=='function') window.normTeacher=function(t){ return t? String(t).split('/')[0].trim() : t; };
if(typeof teacherKey!=='function') window.teacherKey=function(name){ const ko=(String(name||'').match(/[가-힣]+/g)||[]).join(''); return ko||normTeacher(name); };
/* el() 도 학사관리 앱(inwon-app/app.js)에만 있어서, 통합관리에서는 학사일정 '추가' 버튼이 ReferenceError 로 아무 반응이 없었다 */
if(typeof el!=='function') window.el=function(id){ return document.getElementById(id); };
if(typeof getBranch!=='function') window.getBranch=function(id){ return db.branches.find(b=>b.id===id); };
/* 통합관리 허브에서 부르는 진입점 — body(wonmuBody) 안에 그린다 */
function renderSyllabusNative(body){
  SYL.host=body; renderSyllabus();
}
/* 학사관리 앱에 있던 팝업·빈 화면 도우미 — 통합관리에는 없어서 여기서 채운다(이름이 겹치지 않을 때만) */
if(typeof emptyState!=='function') window.emptyState=function(t,s){ return '<div style="text-align:center;padding:40px 10px;color:#8b88a0"><div style="font-size:15px;font-weight:700;color:#2b2840">'+esc(t)+'</div><div style="font-size:13px;margin-top:6px">'+esc(s)+'</div></div>'; };
if(typeof openModal!=='function'){
  window.openModal=function(html){
    let o=document.getElementById('sylModal');
    if(!o){
      o=document.createElement('div'); o.id='sylModal';
      o.style.cssText='position:fixed;inset:0;background:rgba(43,40,64,.45);z-index:9999;display:none;align-items:center;justify-content:center;padding:20px';
      o.innerHTML='<div id="sylModalBox" style="background:#fff;border-radius:18px;width:min(560px,100%);max-height:86vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25)"></div>';
      o.addEventListener('click',function(e){ if(e.target===o) closeModal(); });
      document.body.appendChild(o);
      const st=document.createElement('style');
      st.textContent='#sylModalBox .modal-head{display:flex;justify-content:space-between;align-items:center;padding:18px 22px 6px}#sylModalBox .modal-head h3{margin:0;font-size:17px}#sylModalBox .modal-x{border:0;background:none;font-size:22px;cursor:pointer;color:#8b88a0}#sylModalBox .modal-body{padding:6px 22px 14px}#sylModalBox .modal-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 22px 18px}#sylModalBox .btn{border:1px solid #e8e5f1;background:#fff;border-radius:999px;padding:8px 18px;font:inherit;cursor:pointer}#sylModalBox .btn.primary{background:#6f5fd0;border-color:#6f5fd0;color:#fff;font-weight:700}';
      document.head.appendChild(st);
    }
    document.getElementById('sylModalBox').innerHTML=html; o.style.display='flex';
  };
  window.closeModal=function(){ const o=document.getElementById('sylModal'); if(o) o.style.display='none'; };
}
