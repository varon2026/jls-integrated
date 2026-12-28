/* 판매가 확인 (교재관리 › 판매가 확인) — 본사(admin) + 엄윤경 계정에만 보임, 2026-12-15
   이사님 질문: "교재별 판매 금액을 한눈에 볼 수 있고, 분원별로 제대로 받는지 확인할 방법이 있나?"
   · 출고 기록(bk_sales_history type=출고)의 판매단가(unit_price)를 교재 정가(bk_books.price)와 비교한다.
   · 정가가 0·빈칸인 교재(내신제본·기출문제집 등)는 비교할 기준이 없어서 '정가 없는 교재'로 따로 센다 —
     처음 조회에서 '정가와 다름 760건'이라 나왔는데 이게 큰 덩어리(운정2 372건 등)였다. 실수가 아니다.
   · 건수는 출고 기록 한 줄 = 1건 (한 줄에 qty 가 여럿이어도 1건). 차액 합계만 qty 를 곱한다.
   · 저장하는 것도 고치는 것도 없다. 읽기 전용 화면이다.
   · 화면 CSS 는 전부 pc- 접두사 (사이트에 흔한 이름과 겹쳐 깨지는 것 방지). */
(function(){
var PC_BRANCHES=[ // 카드 순서 — 운영자 지정
  ['suwonjls2009','장안'],['suwon_jls','수원'],['seosuwonjls','서수원'],['unjeongjls','운정1'],
  ['unjeongjls2','운정2'],['namdongtanjls','남동탄'],['asantangjeongjls','탕정']];
var PC={termAll:false,rows:null,bookMap:null,frozen:null,bp:{},base:{},semSeen:{},sem:'',branch:'',view:'check',open:{},q:''};

function esc(s){return escapeHtml(s);}
function won(n){return Number(n||0).toLocaleString()+'원';}
/* 전 분원을 보는 계정 = 본사(admin) + 엄윤경. 그 밖의 분원 계정은 자기 분원 것만 보인다
   (운영자 지적: 분원 로그인에서 다른 분원 금액이 다 보이면 안 됨). 서버에서 자기 분원 줄만 불러오고
   화면(카드·가격표·엑셀)도 자기 분원 하나로 줄인다. */
function pcFull(){
  var ov=false;try{ov=sessionStorage.getItem('jls_books_reg_override')==='1';}catch(e){}
  return (typeof isAdmin==='function'&&isAdmin())||ov;
}
/* 정가·단가 수정은 엄윤경 계정에만 연다(운영자 요청) — 본사 계정도 못 고친다. 수정하면 bk_list_prices·bk_book_prices·bk_books 에 저장되고
   이 표를 읽는 모든 화면·모든 분원이 같은 기준으로 바뀐다. */
function pcEditor(){var ov=false;try{ov=sessionStorage.getItem('jls_books_reg_override')==='1';}catch(e){}return ov;}
function pcAllowed(){return !!(typeof currentBranch!=='undefined'&&currentBranch);}
function pcBr(){ // 지금 계정이 볼 수 있는 분원 목록
  if(pcFull())return PC_BRANCHES;
  return PC_BRANCHES.filter(function(b){return b[0]===currentBranch;});
}
/* 탭은 처음엔 숨겨 두고(index.html), 로그인이 끝나 분원이 정해지면 허용된 계정에만 보여준다. */
function pcSyncTab(){
  var t=document.getElementById('tab-pricecheck');if(!t)return false;
  if(typeof currentBranch==='undefined'||!currentBranch)return false;
  t.style.display='';
  return true;
}
(function(){var n=0;var iv=setInterval(function(){if(pcSyncTab()||++n>120)clearInterval(iv);},500);})();

function pcCss(){
  if(document.getElementById('pc-css'))return;
  var s=document.createElement('style');s.id='pc-css';
  s.textContent=
  '.pc-wrap{max-width:1100px;margin:0 auto}'+
  '.pc-top{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:16px}'+
  '.pc-seg{display:flex;gap:4px;background:#eceaf4;border-radius:12px;padding:4px}'+
  '.pc-seg div{padding:8px 20px;border-radius:9px;font-size:14px;color:#7a7699;cursor:pointer}'+
  '.pc-seg .on{background:#fff;color:#2b2842;font-weight:600;box-shadow:0 1px 2px #0001}'+
  '.pc-wrap input{width:auto;padding:8px 12px;border-radius:10px;border:1px solid #ddd9ee;font-size:14px;background:#fff}'+
  '.pc-top select,.pc-top input{width:auto;min-width:150px;padding:8px 12px;border-radius:10px;border:1px solid #ddd9ee;font-size:14px;background:#fff}'+
  '.pc-cards{display:grid;grid-template-columns:repeat(7,1fr);gap:10px;margin-bottom:20px}'+
  '.pc-c{background:#fff;border-radius:16px;padding:16px 6px;text-align:center;border:2px solid transparent;cursor:pointer}'+
  '.pc-c .n{font-size:15px;font-weight:600;margin-bottom:10px}'+
  '.pc-c .v{font-size:21px;font-weight:700}.pc-c .s{font-size:11px;color:#9a97b3;margin-top:6px;line-height:1.5}'+
  '.pc-c.ok .v{color:#4c9a73}.pc-c.bad .v{color:#d2495f}.pc-c.sel{border-color:#6b5fb5}.pc-c.bad.sel{border-color:#d2495f}'+
  '.pc-panel{background:#fff;border-radius:18px;padding:22px 26px}'+
  '.pc-ph{display:flex;align-items:baseline;gap:12px;margin-bottom:6px;flex-wrap:wrap}.pc-ph b{font-size:19px}.pc-ph span{color:#8a86a6;font-size:13px}'+
  '.pc-hint{background:#f8f7fc;border-radius:12px;padding:11px 14px;font-size:13px;color:#5c5880;margin:12px 0 14px}'+
  '.pc-t{width:100%;border-collapse:collapse;font-size:14px}.pc-t th{text-align:left;color:#9a97b3;font-weight:500;font-size:12px;padding:8px 6px;border-bottom:1px solid #eee}'+
  '.pc-t td{padding:11px 6px;border-bottom:1px solid #f1f0f6}.pc-t .r{text-align:right}.pc-red{color:#d2495f;font-weight:700}'+
  '.pc-lnk{color:#6b5fb5;cursor:pointer;white-space:nowrap}'+
  '.pc-sub td{background:#faf9fd;font-size:13px;color:#5c5880}'+
  '.pc-h2{font-size:14px;font-weight:600;margin:22px 0 4px;color:#5c5880}'+
  '.pc-muted{color:#9a97b3;font-size:13px}'+
  '.pc-scroll{max-height:calc(100vh - 210px);overflow:auto}'+
  '.pc-tt{border-collapse:separate;border-spacing:0;width:100%}.pc-tt th.r,.pc-tt td.r{text-align:center;min-width:96px}.pc-tt th.pc-nm,.pc-tt td.pc-nm{width:38%;min-width:300px}.pc-tt th{position:sticky;background:#f0eefa;z-index:2;color:#5c5880;font-weight:600;font-size:13px;padding:9px 12px;border-bottom:1px solid #e3e0f0}'+
  '.pc-tt thead tr:nth-child(1) th{top:0}.pc-tt thead tr:nth-child(2) th{top:37px;font-size:12px;font-weight:500}'+
  '.pc-tt th.pc-nm{left:0;z-index:3;min-width:300px;text-align:left}.pc-tt td.pc-nm{position:sticky;left:0;background:#fff;z-index:1;font-weight:600;border-right:1px solid #eee}'+
  '.pc-tt td{padding:10px 12px;border-bottom:1px solid #f1f0f6;font-size:14px}.pc-tt tbody tr:hover td{background:#faf9fd}.pc-tt tbody tr:hover td.pc-nm{background:#faf9fd}'+
  '.pc-tt .pc-g{border-left:1px solid #e3e0f0}.pc-tt td.pc-g2,.pc-tt th.pc-g2{border-left:1px solid #e3e0f0}.pc-tt td.pc-g2{font-size:15px}'+
  '.pc-tg td{background:#f0eef8;color:#4a4088;font-weight:700;font-size:13px;padding:8px 14px}.pc-tc td{color:#6b5fb5;font-weight:600;font-size:12.5px;padding:6px 14px;background:#faf9fd}.pc-old td{color:#a8a4b5}.pc-oldtag{font-size:11px;color:#8d889a;border:1px solid #ddd9e8;border-radius:5px;padding:0 5px;margin-left:4px}'+
  '.pc-dim{color:#d8d6e6;text-align:right}.pc-cur{background:#6b5fb5;color:#fff;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:600;vertical-align:1px}'+
  '.pc-ed{cursor:pointer;font-weight:700;border-radius:6px;padding:1px 4px}.pc-ed:hover{background:#eceaf4}.pc-gray{color:#9a97b3}.pc-btn{width:auto;border:0;background:#6b5fb5;color:#fff;border-radius:10px;padding:8px 16px;font-size:14px;cursor:pointer}'+
  '@media(max-width:820px){.pc-cards{grid-template-columns:repeat(2,1fr)}}';
  document.head.appendChild(s);
}

async function pcFetch(){
  if(PC.rows&&PC.bookMap)return;
  var books=await sbGetAll('bk_books','select=barcode,name,price,purchase_price&order=barcode');
  var rows=await sbGetAll('bk_sales_history','select=barcode,book_name,unit_price,qty,sale_date,student_name,class_name,semester,memo,branch&type=eq.출고&unit_price=gt.0'+(pcFull()?'':'&branch=eq.'+encodeURIComponent(currentBranch))+'&order=sale_date.desc');
  if(!Array.isArray(books)||!Array.isArray(rows))throw new Error('불러오기 실패');
  PC.bookMap={};books.forEach(function(b){PC.bookMap[b.barcode]=b;});
  /* 정가는 학기마다 바뀐다 — 포트폴리오는 26년봄 9,000원, 여름부터 10,000원이었다(운영자 확인).
     그런데 bk_books.price 에는 지금 정가 하나뿐이라, 그대로 비교하면 봄에 정가대로 받은 장안·남동탄
     포트폴리오 250여 건이 '정가보다 싸게 받음'으로 잡혔다(처음 화면의 137건·114건 대부분이 이것).
     그래서 학기별 정가를 bk_list_prices 에 얼려 두고(아래), 표가 없을 때만 그 교재·그 학기에
     **전 분원이 가장 많이 받은 금액(60% 이상·3건 이상)**을 그 학기 정가로 본다. */
  var all=rows;
  if(!pcFull()){ // 분원 계정은 자기 줄만 화면에 쓰지만, 학기 기준 금액은 전 분원 값으로 구해야 한다(교재·학기·금액만, 이름·분원 없음)
    try{var a2=await sbGetAll('bk_sales_history','select=barcode,semester,unit_price&type=eq.출고&unit_price=gt.0');if(Array.isArray(a2))all=a2;}catch(e){}
  }
  /* 학기별 정가 이력(bk_list_prices, sql/bk_list_prices.sql) — 정가를 고쳐도 지난 학기 값은 안 바뀌게 DB 트리거가
     얼려 둔다. 이게 있으면 이 값이 1순위. */
  PC.frozen=null;
  try{var fz=await sbGetAll('bk_list_prices','select=barcode,semester,list_price');if(Array.isArray(fz)){PC.frozen={};fz.forEach(function(f){PC.frozen[f.barcode+'|'+f.semester]=Number(f.list_price||0);});}}catch(e){}
  /* 학기별 매입 단가(bk_book_prices) — 화면의 '단가' */
  PC.bp={};
  try{var bp=await sbGetAll('bk_book_prices','select=barcode,semester,purchase_price');if(Array.isArray(bp))bp.forEach(function(f){PC.bp[f.barcode+'|'+f.semester]=Number(f.purchase_price||0);});}catch(e){}
  var cnt={};
  all.forEach(function(r){if(!r.semester)return;var k=r.barcode+'|'+r.semester,o=(cnt[k]=cnt[k]||{t:0,p:{}});var u=Number(r.unit_price||0);o.t++;o.p[u]=(o.p[u]||0)+1;});
  PC.base={};
  Object.keys(cnt).forEach(function(k){var o=cnt[k];if(o.t<3)return;var best=0,bn=0;Object.keys(o.p).forEach(function(u){if(o.p[u]>bn){bn=o.p[u];best=Number(u);}});if(bn/o.t>=0.6)PC.base[k]=best;});
  PC.rows=rows;
  PC.semSeen={};all.forEach(function(r){if(r.semester)PC.semSeen[r.barcode+'|'+r.semester]=1;});
  pcRecalc();
}
/* 정가를 고친 뒤에도 다시 불러오지 않고 이 줄들의 '정가와 다름' 판정만 다시 한다 */
function pcRecalc(){
  var frozen=PC.frozen,base=PC.base;
  PC.rows.forEach(function(r){
    var cur=Number((PC.bookMap[r.barcode]||{}).price||0);
    var key=r.barcode+'|'+r.semester;
    var fp=(frozen&&r.semester)?frozen[key]:0;               // 얼려 둔 그 학기 정가
    var bs=fp>0?fp:((!frozen&&r.semester)?base[key]:0);      // 이력 표가 없을 때만 최빈값으로 대신
    r._cur=cur;
    r._list=(cur>0&&bs>0)?bs:cur;            // 그 학기 정가(없으면 지금 정가)
    r._hist=r._list!==cur;                    // 지금 정가와 다른 학기 정가를 쓴 줄
    r._up=Number(r.unit_price||0);r._qty=Number(r.qty||1)||1;
    r._dev=r._list>0&&r._up!==r._list;      // 정가가 있는데 다른 금액으로 받음
    r._np=!(cur>0);                          // 정가가 없는 교재
  });
}
function pcRows(){return PC.rows.filter(function(r){return !PC.sem||r.semester===PC.sem;});}

function pcBranchStat(rows){
  var st={};pcBr().forEach(function(b){st[b[0]]={total:0,dev:0,np:0};});
  rows.forEach(function(r){var s=st[r.branch];if(!s)return;s.total++;if(r._dev)s.dev++;if(r._np)s.np++;});
  return st;
}

window.pcLoad=async function(){
  pcCss();
  var host=document.getElementById('pc-host');if(!host)return;
  if(!pcAllowed()){host.innerHTML='<div class="pc-muted" style="padding:30px">로그인 후에 볼 수 있어요.</div>';return;}
  host.innerHTML='<div class="pc-muted" style="padding:30px">출고 기록을 불러오는 중…</div>';
  try{await pcFetch();}catch(e){host.innerHTML='<div class="pc-muted" style="padding:30px">불러오지 못했어요. 새로고침 후 다시 눌러주세요.</div>';return;}
  pcRender();
};
window.pcReload=function(){PC.rows=null;PC.bookMap=null;pcLoad();};
window.pcSetSem=function(v){PC.sem=v;pcRender();};
window.pcSetView=function(v){PC.view=v;pcRender();};
window.pcPick=function(b){if(!pcFull())return;PC.branch=(PC.branch===b?'':b);PC.open={};pcRender();};
window.pcToggle=function(k){PC.open[k]=!PC.open[k];pcRender();};
window.pcSearch=function(v){PC.q=v;var el=document.getElementById('pc-tbl');if(el)el.innerHTML=pcPriceTable();};

function pcRender(){
  var host=document.getElementById('pc-host');if(!host)return;
  var sems=[...new Set(PC.rows.map(function(r){return r.semester;}).filter(Boolean))].sort(function(a,b){return b.localeCompare(a,'ko');});
  var top='<div class="pc-top"><div class="pc-seg"><div class="'+(PC.view==='check'?'on':'')+'" onclick="pcSetView(\'check\')">분원별 점검</div>'+
    '<div class="'+(PC.view==='price'?'on':'')+'" onclick="pcSetView(\'price\')">교재 가격표</div>'+'<div class="'+(PC.view==='table'?'on':'')+'" onclick="pcSetView(\'table\')">학기별 정가표</div>'+'</div>'+
    (PC.view==='table'?'':'<select onchange="pcSetSem(this.value)"><option value="">전체 학기</option>'+sems.map(function(s){return '<option value="'+esc(s)+'"'+(PC.sem===s?' selected':'')+'>'+esc(s)+'</option>';}).join('')+'</select>')+
    '<button class="pc-btn" style="background:#eceaf4;color:#5c5880" onclick="pcReload()">새로고침</button>'+
    '<span style="flex:1"></span><button class="pc-btn" onclick="pcXlsx()">엑셀 다운로드</button></div>';
  host.innerHTML='<div class="pc-wrap">'+top+(PC.view==='check'?pcCheckHtml():PC.view==='table'?pcTermHtml():'<div id="pc-body2">'+pcPriceTable(true)+'</div>')+'</div>';
}

function pcCheckHtml(){
  if(!pcFull())PC.branch=currentBranch;
  var rows=pcRows(),st=pcBranchStat(rows);
  var cards='<div class="pc-cards" style="'+(pcBr().length===1?'grid-template-columns:minmax(0,220px)':'')+'">'+pcBr().map(function(b){
    var s=st[b[0]],bad=s.dev>0;
    return '<div class="pc-c '+(bad?'bad':'ok')+(PC.branch===b[0]?' sel':'')+'" onclick="pcPick(\''+b[0]+'\')">'+
      '<div class="n">'+b[1]+'</div><div class="v">'+(s.total?(bad?s.dev+'건':'정상'):'-')+'</div>'+
      '<div class="s">'+(s.total?(bad?'정가와 다르게 받음<br>(출고 '+s.total.toLocaleString()+'건 중)':'출고 '+s.total.toLocaleString()+'건'):'출고 기록 없음')+
      (s.np?'<br>정가 없는 교재 '+s.np.toLocaleString()+'건':'')+'</div></div>';
  }).join('')+'</div>';
  if(!PC.branch){
    var bad=pcBr().filter(function(b){return st[b[0]].dev>0;}).map(function(b){return b[1];});
    return cards+'<div class="pc-panel"><div class="pc-muted">'+(bad.length?'정가와 다르게 받은 분원: <b>'+bad.join(', ')+'</b> — 카드를 누르면 어떤 교재인지 보여요.':'모든 분원이 정가대로 받았어요.')+
      '<br>위 숫자는 출고 기록 한 줄을 1건으로 센 거예요. 정가가 안 적힌 교재는 비교할 기준이 없어서 따로 표시했어요.</div></div>';
  }
  var br=pcBr().filter(function(b){return b[0]===PC.branch;})[0];if(!br)return cards;
  var mine=rows.filter(function(r){return r.branch===PC.branch;});
  var dev=mine.filter(function(r){return r._dev;});
  var h=cards+'<div class="pc-panel"><div class="pc-ph"><b>'+br[1]+'분원</b><span>'+(dev.length?'정가와 다르게 받은 '+dev.length.toLocaleString()+'건':'정가와 다르게 받은 건 없어요')+'</span></div>';
  if(dev.length){
    var ds=dev.map(function(r){return r.sale_date||'';}).filter(Boolean).sort();
    if(ds.length)h+='<div class="pc-hint">'+ds[0]+' ~ '+ds[ds.length-1]+' 사이에 판매한 기록이에요. 왜 달랐는지(할인·단가 착오 등)는 기록에 없어서 아래 메모를 보고 확인해야 해요.</div>';
    if(rows.some(function(r){return r._hist;}))h+='<div class="pc-muted" style="margin:-6px 0 12px">정가는 학기마다 바뀔 수 있어서, 그 학기에 대부분의 분원이 받은 금액을 그 학기 정가로 봤어요 (예: 포트폴리오 26년봄 9,000원).</div>';
    var g={};
    dev.forEach(function(r){var k=r.book_name+'|'+r._list+'|'+r._up;(g[k]=g[k]||{name:r.book_name,list:r._list,up:r._up,n:0,diff:0,rows:[]});var o=g[k];o.n++;o.diff+=(r._up-r._list)*r._qty;o.rows.push(r);});
    var arr=Object.keys(g).map(function(k){g[k].k=k;return g[k];}).sort(function(a,b){return b.n-a.n;});
    h+='<table class="pc-t"><tr><th>교재</th><th class="r">정가</th><th class="r">받은 금액</th><th class="r">건수</th><th class="r">차액 합계</th><th></th></tr>';
    arr.forEach(function(o){
      var op=PC.open[o.k];
      h+='<tr><td>'+esc(o.name)+'</td><td class="r">'+won(o.list)+'</td><td class="r pc-red">'+won(o.up)+'</td><td class="r">'+o.n+'건</td><td class="r">'+(o.diff>0?'+':'')+o.diff.toLocaleString()+'원</td>'+
        '<td class="r pc-lnk" onclick="pcToggle(\''+o.k.replace(/\\/g,'\\\\').replace(/'/g,"\\'")+'\')">'+(op?'접기 ▲':'누가 샀는지 ▼')+'</td></tr>';
      if(op){
        h+='<tr class="pc-sub"><td colspan="6"><table class="pc-t" style="font-size:13px"><tr><th>날짜</th><th>학생</th><th>반</th><th>학기</th><th>메모</th></tr>'+
          o.rows.map(function(r){return '<tr><td>'+esc(r.sale_date)+'</td><td>'+esc(r.student_name||'-')+'</td><td>'+esc(r.class_name||'-')+'</td><td>'+esc(r.semester||'-')+'</td><td>'+esc(r.memo||'')+'</td></tr>';}).join('')+'</table></td></tr>';
      }
    });
    h+='</table>';
  }
  var np=mine.filter(function(r){return r._np;});
  if(np.length){
    var q={};np.forEach(function(r){var k=r.book_name+'|'+r._up;(q[k]=q[k]||{name:r.book_name,up:r._up,n:0});q[k].n++;});
    h+='<div class="pc-h2">정가가 안 적힌 교재 (비교 기준 없음)</div><table class="pc-t"><tr><th>교재</th><th class="r">받은 금액</th><th class="r">건수</th></tr>'+
      Object.keys(q).map(function(k){return q[k];}).sort(function(a,b){return b.n-a.n;}).slice(0,15).map(function(o){return '<tr><td>'+esc(o.name)+'</td><td class="r">'+won(o.up)+'</td><td class="r">'+o.n+'건</td></tr>';}).join('')+'</table>';
  }
  if(!mine.length)h+='<div class="pc-muted" style="margin-top:10px">'+(PC.sem?PC.sem+'에는 ':'')+'이 분원의 출고 기록이 없어요.</div>';
  else if(!dev.length&&!np.length)h+='<div class="pc-muted" style="margin-top:10px">'+mine.length.toLocaleString()+'건 모두 정가대로 받았어요.</div>';
  return h+'</div>';
}

/* 교재 가격표 — 교재마다 정가와 분원별로 받은 금액. 정가대로면 회색 '정가', 다르면 붉은 금액. */
function pcPriceData(){
  var rows=pcRows(),m={};
  rows.forEach(function(r){
    var o=(m[r.barcode]=m[r.barcode]||{name:r.book_name,list:r._list,br:{}});
    var b=(o.br[r.branch]=o.br[r.branch]||{});var c=(b[r._up]=b[r._up]||{n:0,ok:0});c.n++;if(!r._dev&&!r._np)c.ok++;o.list=r._cur;
  });
  /* 이름은 판매 기록이 아니라 교재 목록의 지금 이름으로(2026-12-28 내신교재 이름 정리 — 판매 기록엔 옛 이름이 남아 있음).
     학기별 정가표와 같은 [초등]/[중등] → 종류 순서로 묶는다. 낱권(ㅎ.)은 실제로 판 기록이라 숨기지 않는다. */
  return Object.keys(m).map(function(k){
    var o=m[k],bk=PC.bookMap&&PC.bookMap[k];if(bk&&bk.name)o.name=bk.name;
    var c=pcTermCat(o.name);o._g=c[0];o._c=c[1];o._old=pcTermOld(o.name);o.dn=pcTermName(o);return o;
  }).sort(function(a,b){
    return (PC_TG.indexOf(a._g)-PC_TG.indexOf(b._g))||(PC_TC.indexOf(a._c)-PC_TC.indexOf(b._c))||
      a.dn.replace(/^ㅎ\./,'').replace(/\s/g,'').localeCompare(b.dn.replace(/^ㅎ\./,'').replace(/\s/g,''),'ko')||((a._old?1:0)-(b._old?1:0));
  });
}
function pcPriceTable(first){
  var q=(first?'':PC.q).trim().toLowerCase();
  var data=pcPriceData().filter(function(o){return !q||o.name.toLowerCase().indexOf(q)>=0||o.dn.toLowerCase().indexOf(q)>=0;});
  var h='';
  if(first)h='<div style="margin-bottom:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><input placeholder="교재 검색" value="'+esc(PC.q)+'" oninput="pcSearch(this.value)" style="width:260px"><span class="pc-muted">분원이 학생에게 받은 금액이에요 — <span class="pc-gray">회색</span> = 정가대로 받음 · <span class="pc-red">붉은색</span> = 정가와 다르게 받음 · 검정 = 정가가 안 적힌 교재</span></div><div id="pc-tbl">';
  var t='<div class="pc-panel pc-scroll" style="padding:0"><table class="pc-t pc-tt"><thead><tr><th class="pc-nm">교재</th><th class="r">정가</th>'+pcBr().map(function(b){return '<th class="r">'+b[1]+'</th>';}).join('')+'</tr></thead><tbody>';
  var lg=null,lc=null,span=2+pcBr().length;
  t+=data.slice(0,300).map(function(o){
    var hd='';
    if(o._g!==lg){hd+='<tr class="pc-tg"><td colspan="'+span+'">['+o._g+']</td></tr>';lg=o._g;lc=null;}
    if(o._c!==lc&&o._c!==o._g){hd+='<tr class="pc-tc"><td colspan="'+span+'">'+esc(o._c)+'</td></tr>';lc=o._c;}
    return hd+'<tr'+(o._old?' class="pc-old"':'')+'><td class="pc-nm" title="'+esc(o.name)+'">'+esc(o.dn)+(o._old?' <span class="pc-oldtag">구버전</span>':'')+'</td><td class="r"><b>'+(o.list>0?o.list.toLocaleString():'<span class="pc-gray">없음</span>')+'</b></td>'+
      pcBr().map(function(b){
        var x=o.br[b[0]];if(!x)return '<td class="r pc-gray">-</td>';
        var ps=Object.keys(x).map(Number).sort(function(a,c){return x[c].n-x[a].n;});
        return '<td class="r">'+ps.map(function(p){
          /* 받은 금액을 숫자로 그대로 보여준다 — 예전엔 정가대로면 '정가'라고만 적어서 무슨 뜻인지 모르겠다는 지적이 있었다.
             회색 = 그 학기 정가대로 받음, 붉은색 = 정가와 다르게 받음, 검정 = 정가가 안 적힌 교재 */
          var okAll=x[p].ok===x[p].n&&o.list>0;
          return '<div class="'+(okAll?'pc-gray':(o.list>0?'pc-red':''))+'">'+p.toLocaleString()+(ps.length>1?' <span class="pc-muted">('+x[p].n+'건)</span>':'')+'</div>';
        }).join('')+'</td>';
      }).join('')+'</tr>';
  }).join('');
  t+='</tbody></table>'+(data.length>300?'<div class="pc-muted" style="padding:10px 16px">300개까지만 보여줘요. 검색으로 좁혀보세요.</div>':'')+(data.length?'':'<div class="pc-muted" style="padding:20px">해당하는 교재가 없어요.</div>')+'</div>';
  return first?h+t+'</div>':t;
}
/* ===== 학기별 정가표: 교재마다 '현재 정가·현재 단가'와 학기별 정가·단가, 학기 정가는 여기서 고친다 =====
   · 정가 = 학생에게 받는 값, 단가 = 매입 단가(bk_book_prices, 학기별) — 단가는 보기만 한다.
   · 지난 학기 정가를 고치면 bk_list_prices 에 저장(그 학기만 바뀜). 현재 학기(오늘 달력의 학기) 정가를 고치면
     교재 등록의 현재 정가(bk_books.price)가 바뀐다 — 그때 DB 트리거가 지난 학기 정가를 자동으로 얼려 둔다. */
function pcCurSem(){
  var d=new Date(Date.now()+9*3600*1000),y=d.getUTCFullYear(),m=d.getUTCMonth()+1,yy=function(n){return String(n).slice(-2);};
  if(m>=3&&m<=5)return yy(y)+'년봄';if(m>=6&&m<=8)return yy(y)+'년여름';if(m>=9&&m<=11)return yy(y)+'년가을';
  return m===12?yy(y)+'-'+yy(y+1)+'년겨울':yy(y-1)+'-'+yy(y)+'년겨울';
}
function pcSemRank(t){var m=/^(\d+)(?:-\d+)?년(봄|여름|가을|겨울)$/.exec(t||'');return m?Number(m[1])*4+{'봄':0,'여름':1,'가을':2,'겨울':3}[m[2]]:-1;}
function pcTermSems(){
  var set={};set[pcCurSem()]=1;
  Object.keys(PC.frozen||{}).concat(Object.keys(PC.bp||{}),Object.keys(PC.semSeen||{})).forEach(function(k){set[k.split('|')[1]]=1;});
  return Object.keys(set).filter(function(t){return pcSemRank(t)>=0;}).sort(function(a,b){return pcSemRank(a)-pcSemRank(b);});
}
function pcTermBooks(){
  var sold={};Object.keys(PC.semSeen||{}).forEach(function(k){sold[k.split('|')[0]]=1;});
  Object.keys(PC.frozen||{}).forEach(function(k){sold[k.split('|')[0]]=1;});
  var q=(PC.q||'').trim().toLowerCase();
  return Object.keys(PC.bookMap).map(function(k){return PC.bookMap[k];}).filter(function(b){
    var n=String(b.name||'');
    if(n.indexOf('[교사용]')===0)return false;
    if(n.indexOf('ㅎ.')===0)return false; // 낱권(A·B) — 합본 한 줄만 보여준다. 재고 계산용이라 DB 이름은 그대로
    if(!(Number(b.price)>0||sold[b.barcode]))return false;
    return !q||n.toLowerCase().indexOf(q)>=0||pcTermName(b).toLowerCase().indexOf(q)>=0;
  }).map(function(b){var c=pcTermCat(b.name);b._g=c[0];b._c=c[1];b._old=pcTermOld(b.name);return b;})
  .sort(function(a,b){
    return (PC_TG.indexOf(a._g)-PC_TG.indexOf(b._g))||(PC_TC.indexOf(a._c)-PC_TC.indexOf(b._c))||
      pcTermName(a).replace(/\s/g,'').localeCompare(pcTermName(b).replace(/\s/g,''),'ko')||((a._old?1:0)-(b._old?1:0));
  });
}
/* 학기별 정가표 정리(2026-12-28 조부장님 요청 — 같은 교재가 4~5줄씩 떠서 못 알아보겠다).
   화면에서만 [초등]/[중등] → 종류로 묶고, 낱권(ㅎ.)은 숨기고, 지내수 예전 판(책책 없는 것·구버젼)은 '구버전' 흐린 줄로 둔다.
   ⚠️ DB 이름은 안 바꾼다 — 'ㅎ.'·'책책'·'지내수 '·'포트폴리오' 글자로 재고 연동·입고 막기·견적서 입고가 교재를 알아본다.
   초등/중등은 교재 종류로 나눈 것(T Map=초등, R Map·수능맵·한끝영·구문돼지·내신=중등)이라 실제 수강 학년과 다를 수 있다. */
var PC_TG=['초등','중등','기타'],PC_TC=['문법','몰입','포트폴리오','스르륵','지내수 T Map','지내수 R Map','지내수 절대수능맵','내신','수능·고등','기타'];
function pcTermCat(n){
  var s=String(n||'').replace(/^ㅎ\./,'');
  if(/Grammar Mentor|Vocabulary Mentor|Very Easy|제대로 영작문|Grammar Joy|GRAMMAR MAP/i.test(s))return ['초등','문법'];
  if(/^(E ?\d\+?|Sight Word)/i.test(s))return ['초등','몰입'];
  if(s.indexOf('포트폴리오')===0)return ['초등','포트폴리오'];
  if(s.indexOf('스르륵')===0)return ['초등','스르륵'];
  if(/T Map/.test(s))return ['초등','지내수 T Map'];
  if(/R Map/.test(s))return ['중등','지내수 R Map'];
  if(/수능맵/.test(s))return ['중등','지내수 절대수능맵'];
  if(/한끝영|구문돼지/.test(s))return ['중등','몰입'];
  if(/100발|백발|내신|알찬|적중/.test(s))return ['중등','내신'];
  if(/531|이투스|EBS|리얼|시뮬|수능|모의고사/.test(s))return ['중등','수능·고등'];
  return ['기타','기타'];
}
function pcTermOld(n){n=String(n||'');return /구버젼|구버전/.test(n)||(n.indexOf('지내수')===0&&n.indexOf('책책')<0&&/\(A\) ?\(B\)/.test(n));}
function pcTermName(b){return String(b.name||'').replace(/ ?책책/,'').replace(/ ?\(구버[젼전]\)/,'').trim();}
function pcTermSemsShown(){
  var all=pcTermSems();
  return PC.termAll?all:all.slice(-4); // 학기가 늘어도 화면이 계속 넓어지지 않게 기본은 최근 4학기만
}
function pcTermHtml(){
  if(!PC.frozen)return '<div class="pc-panel"><div class="pc-muted">학기별 정가 표(bk_list_prices)를 못 읽었어요. sql/bk_list_prices.sql 을 실행했는지 확인해 주세요.</div></div>';
  var cur=pcCurSem(),n=pcTermSems().length;
  return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input placeholder="교재 검색" value="'+esc(PC.q)+'" oninput="pcTermSearch(this.value)" style="width:260px">'+
    '<select onchange="pcTermAll(this.value===\'all\')" style="width:auto;padding:8px 12px;border-radius:10px;border:1px solid #ddd9ee;font-size:14px;background:#fff"><option value="r4"'+(PC.termAll?'':' selected')+'>최근 4학기</option><option value="all"'+(PC.termAll?' selected':'')+'>전체 학기 ('+n+')</option></select>'+
    '<span class="pc-muted">'+(pcEditor()?'정가·단가 숫자를 누르면 그 학기 값을 고칠 수 있어요.':'정가·단가는 보기만 가능해요.')+' 지난 학기는 그 학기만 바뀌고, <b>'+cur+'</b>(이번 학기)는 교재의 현재 정가가 바뀌어요. 단가(매입 단가)도 같은 방식으로 고쳐요. 수정하면 모든 분원 화면에 같은 기준으로 반영돼요.</span></div>'+
    '<div id="pc-term">'+pcTermTable(pcTermSemsShown(),cur)+'</div>';
}
function pcTermTable(sems,cur){
  var list=pcTermBooks();
  var t='<div class="pc-panel pc-scroll" style="padding:0"><table class="pc-t pc-tt"><thead><tr><th rowspan="2" class="pc-nm">교재</th>'+
    sems.map(function(t){return '<th colspan="2" class="pc-g" style="text-align:center">'+t+(t===cur?' <span class="pc-cur">이번</span>':'')+'</th>';}).join('')+'</tr><tr>'+
    sems.map(function(){return '<th class="pc-g2 r">정가</th><th class="r pc-g3">단가</th>';}).join('')+'</tr></thead><tbody>';
  var lg=null,lc=null,span=1+sems.length*2;
  t+=list.slice(0,200).map(function(b){
    var hd='';
    if(b._g!==lg){hd+='<tr class="pc-tg"><td colspan="'+span+'">['+b._g+']</td></tr>';lg=b._g;lc=null;}
    if(b._c!==lc&&b._c!==b._g){hd+='<tr class="pc-tc"><td colspan="'+span+'">'+esc(b._c)+'</td></tr>';lc=b._c;}
    return hd+'<tr'+(b._old?' class="pc-old"':'')+'><td class="pc-nm" title="'+esc(b.name)+'">'+esc(pcTermName(b))+(b._old?' <span class="pc-oldtag">구버전</span>':'')+'</td>'+
      sems.map(function(sm){
        var k=b.barcode+'|'+sm,lp=PC.frozen[k],isCur=sm===cur;
        var v=lp>0?lp:(isCur&&Number(b.price)>0?Number(b.price):0);
        var bp=PC.bp[k]>0?PC.bp[k]:(isCur&&Number(b.purchase_price)>0?Number(b.purchase_price):0);
        var has=v>0||bp>0||PC.semSeen[k];
        if(!has)return '<td class="r pc-g2 pc-dim">·</td><td class="r pc-g3 pc-dim">·</td>';
        return '<td class="r pc-g2"><span class="pc-ed" title="'+(pcEditor()?'눌러서 이 학기 정가 고치기':'')+'" data-k="p" data-b="'+esc(b.barcode)+'" data-s="'+esc(sm)+'" data-v="'+v+'" onclick="pcEdit(this)">'+(v>0?v.toLocaleString():'<span class="pc-gray">'+(pcEditor()?'입력':'-')+'</span>')+'</span></td><td class="r pc-g3"><span class="pc-ed pc-gray" title="'+(pcEditor()?'눌러서 이 학기 단가 고치기':'')+'" data-k="u" data-b="'+esc(b.barcode)+'" data-s="'+esc(sm)+'" data-v="'+bp+'" onclick="pcEdit(this)">'+(bp>0?bp.toLocaleString():'-')+'</span></td>';
      }).join('')+'</tr>';
  }).join('');
  return t+'</tbody></table>'+(list.length>200?'<div class="pc-muted" style="padding:10px 16px">200권까지만 보여줘요. 검색으로 좁혀보세요.</div>':'')+(list.length?'':'<div class="pc-muted" style="padding:20px">해당하는 교재가 없어요.</div>')+'</div>';
}
window.pcTermAll=function(v){PC.termAll=v;pcRender();};
window.pcTermSearch=function(v){PC.q=v;var el=document.getElementById('pc-term');if(el)el.innerHTML=pcTermTable(pcTermSemsShown(),pcCurSem());};
window.pcEdit=function(el){
  if(!pcEditor()||el.querySelector('input'))return;
  var v=el.getAttribute('data-v')||'';
  el.innerHTML='<input class="pc-in" type="number" min="0" step="100" value="'+(v>0?v:'')+'" style="width:90px;padding:4px 6px;text-align:right">';
  var inp=el.querySelector('input');inp.focus();inp.select();
  inp.onkeydown=function(e){
    if(e.key==='Enter'){pcSaveTerm(el.getAttribute('data-b'),el.getAttribute('data-s'),inp.value,el.getAttribute('data-k'));}
    else if(e.key==='Escape'){pcTermSearch(PC.q);}
  };
  inp.onblur=function(){setTimeout(function(){if(document.body.contains(inp))pcTermSearch(PC.q);},150);};
  el.onclick=null;
};
async function pcSaveUnit(bc,sem,val,b,cur){
  var up=function(){return fetch(SB_URL+'/bk_book_prices?on_conflict=barcode,semester',{method:'POST',headers:Object.assign({},SB_HEADERS,{'Prefer':'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify([{barcode:bc,semester:sem,purchase_price:val}])});};
  if(sem===cur){
    /* 이번 학기 단가 = 교재의 현재 매입단가 — 이후 입고가 이 값을 자동으로 쓴다(books-app addSales). */
    if(!confirm(b.name+'\n이번 학기('+cur+') 매입 단가를 '+val.toLocaleString()+'원으로 바꿉니다.\n앞으로 입고할 때 이 단가가 자동으로 들어가요(이미 입고한 기록은 그대로). 계속할까요?'))return false;
    await sbPatch('bk_books','barcode=eq.'+encodeURIComponent(bc),{purchase_price:val});
    b.purchase_price=val;
  }
  var r=await up();if(!r.ok)throw new Error(r.status+': '+(await r.text()));
  PC.bp[bc+'|'+sem]=val;return true;
}
async function pcSaveTerm(bc,sem,raw,kind){
  var val=Math.round(Number(raw));
  if(!(val>=0)||raw===''){toast('금액을 숫자로 넣어주세요.',false);return;}
  var b=PC.bookMap[bc],cur=pcCurSem();
  try{
    if(kind==='u'){
      if(!(await pcSaveUnit(bc,sem,val,b,cur))){pcTermSearch(PC.q);return;}
      toast(sem+' 단가를 '+val.toLocaleString()+'원으로 저장했어요.');pcRender();return;
    }
    if(sem===cur){
      if(!confirm(b.name+'\n이번 학기('+cur+') 정가를 '+val.toLocaleString()+'원으로 바꿉니다.\n교재의 현재 정가가 바뀌고, 지난 학기 정가는 그대로 유지돼요. 계속할까요?'))return;
      await sbPatch('bk_books','barcode=eq.'+encodeURIComponent(bc),{price:val});
      // 트리거가 지난 학기를 얼렸을 수 있어 새로 읽는다
      b.price=val;PC.frozen=null;
      try{var fz=await sbGetAll('bk_list_prices','select=barcode,semester,list_price');if(Array.isArray(fz)){PC.frozen={};fz.forEach(function(f){PC.frozen[f.barcode+'|'+f.semester]=Number(f.list_price||0);});}}catch(e){}
    }else{
      var r=await fetch(SB_URL+'/bk_list_prices?on_conflict=barcode,semester',{method:'POST',headers:Object.assign({},SB_HEADERS,{'Prefer':'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify([{barcode:bc,semester:sem,list_price:val,source:'manual'}])});
      if(!r.ok)throw new Error(r.status+': '+(await r.text()));
      PC.frozen[bc+'|'+sem]=val;
    }
    pcRecalc();toast(sem+' 정가를 '+val.toLocaleString()+'원으로 저장했어요.');pcRender();
  }catch(e){toast('저장하지 못했어요: '+e.message,false);pcTermSearch(PC.q);}
}
/* 엑셀 다운로드 — 지금 보고 있는 탭의 표를 그대로 받는다(2026-12-17).
   예전엔 어느 탭에서 눌러도 '분원별 요약 + 정가와 다른 내역' 두 장만 나와서, 교재 가격표·학기별 정가표를 보다 누른
   본부장님이 "이상하게 받아진다"고 했다. 색·폭·숫자 모양을 넣으려고 SheetJS 대신 ExcelJS 를 쓴다. */
var PC_XL={head:'FFEEEBF7',line:'FFE3E0EE',gray:'FF8E8E93',red:'FFC0393D',ink:'FF1D1D1F'};
function pcXlBorder(c){c.border={top:{style:'thin',color:{argb:PC_XL.line}},left:{style:'thin',color:{argb:PC_XL.line}},bottom:{style:'thin',color:{argb:PC_XL.line}},right:{style:'thin',color:{argb:PC_XL.line}}};}
function pcXlHead(c){c.fill={type:'pattern',pattern:'solid',fgColor:{argb:PC_XL.head}};c.font={bold:true,color:{argb:PC_XL.ink}};c.alignment={horizontal:'center',vertical:'middle',wrapText:true};pcXlBorder(c);}
function pcXlTitle(ws,text,span){ws.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.3,right:0.3,top:0.4,bottom:0.4,header:0.2,footer:0.2}};ws.mergeCells(1,1,1,Math.max(1,span));var c=ws.getCell(1,1);c.value=text;c.font={bold:true,size:14};c.alignment={vertical:'middle'};ws.getRow(1).height=26;}
function pcXlNum(c,v,color){c.value=(v>0||v===0)?v:null;c.numFmt='#,##0';c.alignment={horizontal:'right',vertical:'middle'};if(color)c.font={color:{argb:color}};pcXlBorder(c);}
function pcXlTxt(c,v,opt){c.value=v==null?'':v;c.alignment=Object.assign({vertical:'middle',wrapText:true},opt||{});pcXlBorder(c);}
function pcXlPrice(wb){
  var data=pcPriceData(),q=(PC.q||'').trim().toLowerCase();
  if(q)data=data.filter(function(o){return o.name.toLowerCase().indexOf(q)>=0||o.dn.toLowerCase().indexOf(q)>=0;});
  var br=pcBr(),ws=wb.addWorksheet('교재 가격표',{views:[{state:'frozen',xSplit:1,ySplit:2}]});
  pcXlTitle(ws,'교재 가격표 · '+(PC.sem||'전체 학기')+'  (회색 = 정가대로 받음 · 붉은색 = 정가와 다르게 받음 · 검정 = 정가 없는 교재)',2+br.length);
  var hr=ws.getRow(2);['교재','정가'].concat(br.map(function(b){return b[1];})).forEach(function(t,i){pcXlHead(hr.getCell(i+1));hr.getCell(i+1).value=t;});hr.height=22;
  data.forEach(function(o,ri){
    var row=ws.getRow(3+ri);pcXlTxt(row.getCell(1),'['+o._g+'] '+(o._c!==o._g?o._c+' · ':'')+o.dn+(o._old?' (구버전)':''));if(o._old)row.getCell(1).font={color:{argb:PC_XL.gray}};pcXlNum(row.getCell(2),o.list>0?o.list:null);row.getCell(2).font={bold:true};
    br.forEach(function(b,bi){
      var c=row.getCell(3+bi),x=o.br[b[0]];
      if(!x){pcXlTxt(c,'-',{horizontal:'center'});c.font={color:{argb:'FFC7C7CC'}};return;}
      var ps=Object.keys(x).map(Number).sort(function(a,z){return x[z].n-x[a].n;});
      var bad=ps.some(function(p){return !(x[p].ok===x[p].n);}),col=o.list>0?(bad?PC_XL.red:PC_XL.gray):PC_XL.ink;
      if(ps.length===1)pcXlNum(c,ps[0],col);
      else{pcXlTxt(c,ps.map(function(p){return p.toLocaleString()+' ('+x[p].n+'건)';}).join('\n'),{horizontal:'right'});c.font={color:{argb:col}};}
    });
  });
  ws.getColumn(1).width=52;ws.getColumn(2).width=11;br.forEach(function(b,i){ws.getColumn(3+i).width=15;});
  return '교재가격표_'+(PC.sem||'전체학기');
}
function pcXlTerm(wb){
  var sems=pcTermSemsShown(),cur=pcCurSem(),list=pcTermBooks();
  var ws=wb.addWorksheet('학기별 정가표',{views:[{state:'frozen',xSplit:1,ySplit:3}]});
  pcXlTitle(ws,'학기별 정가표  (정가 = 학생에게 받는 값 · 단가 = 매입 단가)',1+sems.length*2);
  ws.mergeCells(2,1,3,1);pcXlHead(ws.getCell(2,1));ws.getCell(2,1).value='교재';
  sems.forEach(function(t,i){var c0=2+i*2;ws.mergeCells(2,c0,2,c0+1);var c=ws.getCell(2,c0);pcXlHead(c);pcXlHead(ws.getCell(2,c0+1));c.value=t+(t===cur?' (이번)':'');
    pcXlHead(ws.getCell(3,c0));ws.getCell(3,c0).value='정가';pcXlHead(ws.getCell(3,c0+1));ws.getCell(3,c0+1).value='단가';});
  list.forEach(function(b,ri){
    var row=ws.getRow(4+ri);pcXlTxt(row.getCell(1),'['+b._g+'] '+(b._c!==b._g?b._c+' · ':'')+pcTermName(b)+(b._old?' (구버전)':''));if(b._old)row.getCell(1).font={color:{argb:PC_XL.gray}};
    sems.forEach(function(sm,i){
      var k=b.barcode+'|'+sm,lp=PC.frozen&&PC.frozen[k],isCur=sm===cur;
      var v=lp>0?lp:(isCur&&Number(b.price)>0?Number(b.price):null);
      var bp=PC.bp&&PC.bp[k]>0?PC.bp[k]:(isCur&&Number(b.purchase_price)>0?Number(b.purchase_price):null);
      pcXlNum(row.getCell(2+i*2),v);pcXlNum(row.getCell(3+i*2),bp,PC_XL.gray);
    });
  });
  ws.getColumn(1).width=52;sems.forEach(function(t,i){ws.getColumn(2+i*2).width=11;ws.getColumn(3+i*2).width=11;});
  return '학기별정가표'+(PC.termAll?'_전체학기':'_최근4학기');
}
function pcXlCheck(wb){
  var rows=pcRows(),bn={};pcBr().forEach(function(b){bn[b[0]]=b[1];});
  var st=pcBranchStat(rows),w1=wb.addWorksheet('분원별 요약',{views:[{state:'frozen',ySplit:2}]});
  pcXlTitle(w1,'분원별 점검 · '+(PC.sem||'전체 학기'),4);
  ['분원','출고 건수','정가와 다르게 받음','정가 없는 교재'].forEach(function(t,i){var c=w1.getCell(2,i+1);pcXlHead(c);c.value=t;});
  pcBr().forEach(function(b,ri){var r=w1.getRow(3+ri),s=st[b[0]];pcXlTxt(r.getCell(1),b[1]);pcXlNum(r.getCell(2),s.total);pcXlNum(r.getCell(3),s.dev,s.dev?PC_XL.red:null);pcXlNum(r.getCell(4),s.np);});
  [12,12,18,16].forEach(function(wd,i){w1.getColumn(i+1).width=wd;});
  var w2=wb.addWorksheet('정가와 다른 내역',{views:[{state:'frozen',ySplit:2}]}),H=['분원','날짜','교재','정가','받은 금액','수량','차액(받은-정가)×수량','학생','반','학기','메모'];
  pcXlTitle(w2,'정가와 다르게 받은 출고 기록 · '+(PC.sem||'전체 학기'),H.length);
  H.forEach(function(t,i){var c=w2.getCell(2,i+1);pcXlHead(c);c.value=t;});
  rows.filter(function(r){return r._dev&&bn[r.branch];}).forEach(function(r,ri){
    var x=w2.getRow(3+ri);pcXlTxt(x.getCell(1),bn[r.branch]);pcXlTxt(x.getCell(2),r.sale_date||'');pcXlTxt(x.getCell(3),r.book_name);
    pcXlNum(x.getCell(4),r._list);pcXlNum(x.getCell(5),r._up,PC_XL.red);pcXlNum(x.getCell(6),r._qty);pcXlNum(x.getCell(7),(r._up-r._list)*r._qty);
    pcXlTxt(x.getCell(8),r.student_name||'');pcXlTxt(x.getCell(9),r.class_name||'');pcXlTxt(x.getCell(10),r.semester||'');pcXlTxt(x.getCell(11),r.memo||'');
  });
  [10,12,46,10,11,7,18,10,22,12,30].forEach(function(wd,i){w2.getColumn(i+1).width=wd;});
  return '판매가점검_'+(PC.sem||'전체학기');
}
window.pcXlsx=function(){
  if(!PC.rows)return;
  var go=async function(){
    try{
      var wb=new ExcelJS.Workbook();
      var name=PC.view==='price'?pcXlPrice(wb):PC.view==='table'?pcXlTerm(wb):pcXlCheck(wb);
      var buf=await wb.xlsx.writeBuffer();
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      a.download=name+'.xlsx';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1000);
    }catch(e){toast('엑셀을 만들지 못했어요: '+e.message,false);}
  };
  if(window.ExcelJS){go();}
  else{var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';s.onload=go;s.onerror=function(){toast('엑셀 도구를 못 불러왔어요',false);};document.head.appendChild(s);}
};
})();
