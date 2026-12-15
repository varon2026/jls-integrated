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
var PC={rows:null,books:null,sem:'',branch:'',view:'check',open:{},q:''};

function esc(s){return escapeHtml(s);}
function won(n){return Number(n||0).toLocaleString()+'원';}
/* 전 분원을 보는 계정 = 본사(admin) + 엄윤경. 그 밖의 분원 계정은 자기 분원 것만 보인다
   (운영자 지적: 분원 로그인에서 다른 분원 금액이 다 보이면 안 됨). 서버에서 자기 분원 줄만 불러오고
   화면(카드·가격표·엑셀)도 자기 분원 하나로 줄인다. */
function pcFull(){
  var ov=false;try{ov=sessionStorage.getItem('jls_books_reg_override')==='1';}catch(e){}
  return (typeof isAdmin==='function'&&isAdmin())||ov;
}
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
  '.pc-gray{color:#9a97b3}.pc-btn{width:auto;border:0;background:#6b5fb5;color:#fff;border-radius:10px;padding:8px 16px;font-size:14px;cursor:pointer}'+
  '@media(max-width:820px){.pc-cards{grid-template-columns:repeat(2,1fr)}}';
  document.head.appendChild(s);
}

async function pcFetch(){
  if(PC.rows&&PC.books)return;
  var books=await sbGetAll('bk_books','select=barcode,name,price&order=barcode');
  var rows=await sbGetAll('bk_sales_history','select=barcode,book_name,unit_price,qty,sale_date,student_name,class_name,semester,memo,branch&type=eq.출고&unit_price=gt.0'+(pcFull()?'':'&branch=eq.'+encodeURIComponent(currentBranch))+'&order=sale_date.desc');
  if(!Array.isArray(books)||!Array.isArray(rows))throw new Error('불러오기 실패');
  var list={};books.forEach(function(b){list[b.barcode]=Number(b.price||0);});
  PC.books=list;
  /* 정가는 학기마다 바뀐다 — 포트폴리오는 26년봄 9,000원, 여름부터 10,000원이었다(운영자 확인).
     그런데 bk_books.price 에는 지금 정가 하나뿐이라, 그대로 비교하면 봄에 정가대로 받은 장안·남동탄
     포트폴리오 250여 건이 '정가보다 싸게 받음'으로 잡혔다(처음 화면의 137건·114건 대부분이 이것).
     정가 이력은 저장돼 있지 않아서, 그 교재·그 학기에 **전 분원이 가장 많이 받은 금액(60% 이상·3건 이상)**을
     그 학기 정가로 본다. 모든 분원이 같이 틀린 학기는 못 잡는 한계가 있다. */
  var all=rows;
  if(!pcFull()){ // 분원 계정은 자기 줄만 화면에 쓰지만, 학기 기준 금액은 전 분원 값으로 구해야 한다(교재·학기·금액만, 이름·분원 없음)
    try{var a2=await sbGetAll('bk_sales_history','select=barcode,semester,unit_price&type=eq.출고&unit_price=gt.0');if(Array.isArray(a2))all=a2;}catch(e){}
  }
  /* 학기별 정가 이력(bk_list_prices, sql/bk_list_prices.sql) — 정가를 고쳐도 지난 학기 값은 안 바뀌게 DB 트리거가
     얼려 둔다. 이게 있으면 이 값이 1순위. 표가 없거나 못 읽을 때만 위 '전 분원 최빈값' 으로 대신한다. */
  var frozen=null;
  try{var fz=await sbGetAll('bk_list_prices','select=barcode,semester,list_price');if(Array.isArray(fz)){frozen={};fz.forEach(function(f){frozen[f.barcode+'|'+f.semester]=Number(f.list_price||0);});}}catch(e){}
  var cnt={};
  all.forEach(function(r){if(!r.semester)return;var k=r.barcode+'|'+r.semester,o=(cnt[k]=cnt[k]||{t:0,p:{}});var u=Number(r.unit_price||0);o.t++;o.p[u]=(o.p[u]||0)+1;});
  var base={};
  Object.keys(cnt).forEach(function(k){var o=cnt[k];if(o.t<3)return;var best=0,bn=0;Object.keys(o.p).forEach(function(u){if(o.p[u]>bn){bn=o.p[u];best=Number(u);}});if(bn/o.t>=0.6)base[k]=best;});
  PC.rows=rows.map(function(r){
    var cur=Number(list[r.barcode]||0);
    var key=r.barcode+'|'+r.semester;
    var fp=(frozen&&r.semester)?frozen[key]:0;               // 얼려 둔 그 학기 정가
    var bs=fp>0?fp:((!frozen&&r.semester)?base[key]:0);      // 이력 표가 없을 때만 최빈값으로 대신
    r._cur=cur;
    r._list=(cur>0&&bs>0)?bs:cur;            // 그 학기 정가(없으면 지금 정가)
    r._hist=r._list!==cur;                    // 지금 정가와 다른 학기 정가를 쓴 줄
    r._up=Number(r.unit_price||0);r._qty=Number(r.qty||1)||1;
    r._dev=r._list>0&&r._up!==r._list;      // 정가가 있는데 다른 금액으로 받음
    r._np=!(cur>0);                          // 정가가 없는 교재
    return r;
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
window.pcReload=function(){PC.rows=null;PC.books=null;pcLoad();};
window.pcSetSem=function(v){PC.sem=v;pcRender();};
window.pcSetView=function(v){PC.view=v;pcRender();};
window.pcPick=function(b){if(!pcFull())return;PC.branch=(PC.branch===b?'':b);PC.open={};pcRender();};
window.pcToggle=function(k){PC.open[k]=!PC.open[k];pcRender();};
window.pcSearch=function(v){PC.q=v;var el=document.getElementById('pc-tbl');if(el)el.innerHTML=pcPriceTable();};

function pcRender(){
  var host=document.getElementById('pc-host');if(!host)return;
  var sems=[...new Set(PC.rows.map(function(r){return r.semester;}).filter(Boolean))].sort(function(a,b){return b.localeCompare(a,'ko');});
  var top='<div class="pc-top"><div class="pc-seg"><div class="'+(PC.view==='check'?'on':'')+'" onclick="pcSetView(\'check\')">분원별 점검</div>'+
    '<div class="'+(PC.view==='price'?'on':'')+'" onclick="pcSetView(\'price\')">교재 가격표</div></div>'+
    '<select onchange="pcSetSem(this.value)"><option value="">전체 학기</option>'+sems.map(function(s){return '<option value="'+esc(s)+'"'+(PC.sem===s?' selected':'')+'>'+esc(s)+'</option>';}).join('')+'</select>'+
    '<button class="pc-btn" style="background:#eceaf4;color:#5c5880" onclick="pcReload()">새로고침</button>'+
    '<span style="flex:1"></span><button class="pc-btn" onclick="pcXlsx()">엑셀 다운로드</button></div>';
  host.innerHTML='<div class="pc-wrap">'+top+(PC.view==='check'?pcCheckHtml():'<div id="pc-body2">'+pcPriceTable(true)+'</div>')+'</div>';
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
  return Object.keys(m).map(function(k){return m[k];}).sort(function(a,b){return a.name.localeCompare(b.name,'ko');});
}
function pcPriceTable(first){
  var q=(first?'':PC.q).trim().toLowerCase();
  var data=pcPriceData().filter(function(o){return !q||o.name.toLowerCase().indexOf(q)>=0;});
  var h='';
  if(first)h='<div style="margin-bottom:10px"><input placeholder="교재 검색" value="'+esc(PC.q)+'" oninput="pcSearch(this.value)" style="width:260px"></div><div id="pc-tbl">';
  var t='<div class="pc-panel" style="overflow:auto"><table class="pc-t"><tr><th>교재</th><th class="r">정가</th>'+pcBr().map(function(b){return '<th class="r">'+b[1]+'</th>';}).join('')+'</tr>';
  t+=data.slice(0,300).map(function(o){
    return '<tr><td>'+esc(o.name)+'</td><td class="r"><b>'+(o.list>0?o.list.toLocaleString():'<span class="pc-gray">없음</span>')+'</b></td>'+
      pcBr().map(function(b){
        var x=o.br[b[0]];if(!x)return '<td class="r pc-gray">-</td>';
        var ps=Object.keys(x).map(Number).sort(function(a,c){return x[c].n-x[a].n;});
        return '<td class="r">'+ps.map(function(p){
          if(o.list>0&&p===o.list)return '<div class="pc-gray">정가</div>';
          if(x[p].ok===x[p].n&&o.list>0)return '<div class="pc-gray">'+p.toLocaleString()+' <span class="pc-muted">(당시 정가)</span></div>';
          return '<div class="'+(o.list>0?'pc-red':'')+'">'+p.toLocaleString()+(ps.length>1?' <span class="pc-muted">('+x[p].n+'건)</span>':'')+'</div>';
        }).join('')+'</td>';
      }).join('')+'</tr>';
  }).join('');
  t+='</table>'+(data.length>300?'<div class="pc-muted" style="margin-top:8px">300개까지만 보여줘요. 검색으로 좁혀보세요.</div>':'')+(data.length?'':'<div class="pc-muted" style="padding:20px">해당하는 교재가 없어요.</div>')+'</div>';
  return first?h+t+'</div>':t;
}
window.pcXlsx=function(){
  if(!PC.rows)return;
  var rows=pcRows();
  var go=function(){
    var bn={};pcBr().forEach(function(b){bn[b[0]]=b[1];});
    var st=pcBranchStat(rows);
    var s1=[['분원','출고 건수','정가와 다르게 받음','정가 없는 교재']].concat(pcBr().map(function(b){return [b[1],st[b[0]].total,st[b[0]].dev,st[b[0]].np];}));
    var s2=[['분원','날짜','교재','정가','받은 금액','수량','차액(받은-정가)×수량','학생','반','학기','메모']];
    rows.filter(function(r){return r._dev&&bn[r.branch];}).forEach(function(r){s2.push([bn[r.branch],r.sale_date,r.book_name,r._list,r._up,r._qty,(r._up-r._list)*r._qty,r.student_name||'',r.class_name||'',r.semester||'',r.memo||'']);});
    var wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(s1),'분원별 요약');
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(s2),'정가와 다른 내역');
    XLSX.writeFile(wb,'판매가확인_'+(PC.sem||'전체학기')+'.xlsx');
  };
  if(window.XLSX){go();}
  else{var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=go;s.onerror=function(){toast('엑셀 도구를 못 불러왔어요',false);};document.head.appendChild(s);}
};
})();
