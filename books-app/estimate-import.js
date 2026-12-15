/* 견적서 PDF → 입고 (교재관리 › 판매 입출고 처리 › 견적서 PDF 올리기)
   왜 만들었나: 프린피아(지내수·포트폴리오) 견적서를 보고 매 학기 교재를 하나씩 손으로 입고했다.
   PDF 를 읽어 교재명을 홈페이지 교재와 맞추고, 팝업에서 확인·수정한 뒤 기존 입고(addSales)로 넣는다.
   - 견적서 이름 ≠ 홈페이지 이름: 'DSD1' → '포트폴리오 DSD1', 'NEW Total English Map Basic A-1~A-3' → '지내수 T Map Basic A1-A3 책책',
     'Reading Map Basic B-1 A'+'B' → 합본 '지내수 R Map Basic B-1(A) (B) 책책', '절대수능맵 독해 소재 Ⅱ' → '소재 2'.
   - A·B 수량이 같으면 합본 한 줄(단가 = A+B), 다르면 낱권('ㅎ.…(A) 책책', '(B) 책책') 두 줄로 입고한다(재고가 낱권 단위라서).
   - 견적서 합계는 100원 단위로 내림돼 있다. 우리는 단가×수량으로 계산하니 몇십 원 다른 게 정상이다.
   - 같은 견적서를 두 번 넣지 않도록 메모 '견적서 날짜' + 같은 교재가 이미 입고돼 있으면 체크를 꺼 둔다.
   - PDF 읽기는 pdf.js(jsdelivr)를 처음 쓸 때만 내려받는다. */
var EST={rows:[],branch:'',date:'',bad:'',busy:false};
var EST_PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
var EST_PDFW='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
var EST_ROMAN={'I':'1','Ⅰ':'1','II':'2','Ⅱ':'2','III':'3','Ⅲ':'3','심화':'심화'};

/* 한 줄(글자 조각들)을 품목으로 읽는다. 순수 함수 — 테스트용으로 따로 뺌. */
function estParseLine(txt){
  var m=txt.match(/^(.+?)\s+(\d+\*\d+)\s+(\d+)\s+(\d+)\s+([\d,]+)\s+([\d,]+)/);
  if(!m) return null;
  var nm=m[1].replace(/\s+/g,' ').trim();
  if(/배송/.test(nm)) return null;
  return {raw:nm,qty:parseInt(m[4],10),unit:parseInt(m[5].replace(/,/g,''),10),total:parseInt(m[6].replace(/,/g,''),10)};
}
/* 견적서 이름 → {kind, base, part} (kind: T 단품 / P 포트폴리오 / R,S A·B 쌍) */
function estClassify(raw){
  var n=raw.replace(/\s+/g,' ').trim(),m;
  m=n.match(/^(?:NEW )?Total English Map (Starter )?(Basic|Inter) ([AB])-(\d)~[AB]-(\d)$/);
  if(m) return {kind:'T',name:'지내수 T Map '+(m[1]?'Starter ':'')+m[2]+' '+m[3]+m[4]+'-'+m[3]+m[5]+' 책책'};
  m=n.match(/^Reading Map (Basic|Inter) ([AB]-\d) ([AB])$/);
  if(m) return {kind:'R',base:'지내수 R Map '+m[1]+' '+m[2],part:m[3]};
  m=n.match(/^절대수능맵 독해 (소재|유형) (I{1,3}|Ⅰ|Ⅱ|Ⅲ|심화|\d) ([AB])$/);
  if(m) return {kind:'S',base:'지내수 절대수능맵 독해 '+m[1]+' '+(EST_ROMAN[m[2]]||m[2]),part:m[3]};
  m=n.match(/^([A-Z]{2,3}\d)$/);
  if(m) return {kind:'P',name:'포트폴리오 '+m[1]};
  return {kind:'?'};
}
/* 읽은 품목들 → 입고 줄들(합본/낱권 판단은 여기서) */
function estBuildRows(items){
  var out=[],pairs={},order=[];
  items.forEach(function(it){
    var c=estClassify(it.raw);
    if(c.kind==='T'||c.kind==='P') out.push({raw:it.raw,target:c.name,qty:it.qty,unit:it.unit});
    else if(c.kind==='?') out.push({raw:it.raw,target:'',qty:it.qty,unit:it.unit});
    else{
      if(!pairs[c.base]){pairs[c.base]={};order.push(c.base);}
      pairs[c.base][c.part]={raw:it.raw,qty:it.qty,unit:it.unit};
    }
  });
  order.forEach(function(b){
    var A=pairs[b].A,B=pairs[b].B;
    if(A&&B&&A.qty===B.qty){
      out.push({raw:A.raw+' + '+B.raw.replace(/^.* /,''),target:b+'(A) (B) 책책',qty:A.qty,unit:A.unit+B.unit,note:'합본'});
    }else{
      [['A',A],['B',B]].forEach(function(x){
        if(!x[1]) return;
        out.push({raw:x[1].raw,target:'ㅎ.'+b+'('+x[0]+') 책책',qty:x[1].qty,unit:x[1].unit,note:(A&&B)?'낱권(A·B 수량 다름)':'낱권'});
      });
    }
  });
  return out;
}
function estLoadPdfjs(){
  if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return new Promise(function(res,rej){
    var s=document.createElement('script');s.src=EST_PDFJS;
    s.onload=function(){
      fetch(EST_PDFW).then(function(r){return r.text();}).then(function(t){
        window.pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([t],{type:'application/javascript'}));res(window.pdfjsLib);
      }).catch(rej);
    };
    s.onerror=function(){rej(new Error('pdf.js 를 못 불러왔어요(인터넷 확인)'));};
    document.head.appendChild(s);
  });
}
/* 글자 조각들 → 줄 문장 (같은 높이끼리 묶고 왼쪽부터) */
function estLinesFromItems(items){
  var rows=[];
  items.forEach(function(it){
    if(!it.str||!it.str.trim()) return;
    var y=it.transform[5],x=it.transform[4],r=null;
    for(var i=0;i<rows.length;i++){if(Math.abs(rows[i].y-y)<3){r=rows[i];break;}}
    if(!r){r={y:y,p:[]};rows.push(r);}
    r.p.push({x:x,s:it.str.trim()});
  });
  rows.sort(function(a,b){return b.y-a.y;});
  return rows.map(function(r){r.p.sort(function(a,b){return a.x-b.x;});return r.p.map(function(p){return p.s;}).join('  ');});
}
function estPickFile(){
  var inp=document.getElementById('est-file');
  if(!inp){inp=document.createElement('input');inp.type='file';inp.accept='application/pdf';inp.id='est-file';inp.style.display='none';
    inp.onchange=function(){var f=inp.files&&inp.files[0];inp.value='';if(f) estRead(f);};document.body.appendChild(inp);}
  inp.click();
}
async function estRead(file){
  try{
    toast('견적서를 읽는 중…',true);
    var lib=await estLoadPdfjs();
    var pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;
    var lines=[];
    for(var p=1;p<=pdf.numPages;p++){var tc=await (await pdf.getPage(p)).getTextContent();lines=lines.concat(estLinesFromItems(tc.items));}
    var all=lines.join('\n'),items=[];
    lines.forEach(function(l){var it=estParseLine(l);if(it) items.push(it);});
    var dm=all.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    var bm=all.match(/네트웍스_\s*([^\s貴]+)/);
    if(!items.length||!dm) return toast('견적서 형식을 못 읽었어요. 프린피아 견적서 PDF가 맞는지 확인해 주세요.',false);
    EST.date=dm[1]+'-'+('0'+dm[2]).slice(-2)+'-'+('0'+dm[3]).slice(-2);
    var bn=bm?bm[1].replace(/(분원|관)$/,''):'';if(bn==='수원장안') bn='장안'; /* '운정1관' 처럼 글자가 어긋나 읽히기도 해서 끝의 분원/관을 뗀다 */ /* 장안분원을 수원장안이라고도 부른다 */
    EST.branch=bn;
    var mine=(BRANCHES[currentBranch]||{}).name||'';
    EST.bad=(bn&&mine&&bn!==mine)?('견적서 분원은 '+bn+'인데 지금 로그인한 분원은 '+mine+'이에요. '+bn+' 계정으로 들어가서 올려 주세요.'):'';
    EST.inDate=new Date().toLocaleDateString('sv-SE');
    EST.sem=undefined; /* 열 때마다 가장 최근 학기를 기본으로 */
    EST.rows=estBuildRows(items).map(function(r){
      var b=estFindByName(r.target);
      return {raw:r.raw,note:r.note||'',qty:r.qty,price:r.unit,barcode:b?b['바코드']:'',on:true,dup:false,pdfUnit:r.unit,fromDb:false};
    });
    await estMarkDup();
    estRender();
  }catch(e){console.error(e);toast('견적서를 읽다가 오류: '+(e.message||e),false);}
}
function estFindByName(n){
  if(!n) return null;
  var cand=(books||[]).filter(function(b){return b['교재명']===n;});
  /* 같은 이름이 둘 이상이면(포트폴리오 MSA1 등) 프린피아 거래 교재를 먼저 */
  return cand.filter(function(b){return b['업체']==='프린피아';})[0]||cand[0]||null;
}
function estBook(bc){return (books||[]).filter(function(b){return b['바코드']===bc;})[0]||null;}
/* 이미 같은 견적서로 입고한 교재는 체크를 꺼 둔다 */
async function estMarkDup(){
  try{
    var d=await sbGet('bk_sales_history','select=barcode&type=eq.'+encodeURIComponent('입고')+'&branch=eq.'+encodeURIComponent(effectiveBranch())+'&memo=eq.'+encodeURIComponent('견적서 '+EST.date)+'&limit=1000');
    var have={};(Array.isArray(d)?d:[]).forEach(function(x){have[x.barcode]=1;});
    EST.rows.forEach(function(r){if(r.barcode&&have[r.barcode]){r.dup=true;r.on=false;}});
  }catch(e){}
}
function estOptions(sel){
  var h='<option value="">교재를 골라 주세요</option>';
  (books||[]).filter(function(b){
    var n=b['교재명']||'';
    return b['바코드']===sel||(b['업체']==='프린피아'&&(/책책$/.test(n)||/^포트폴리오 /.test(n)));
  }).forEach(function(b){h+='<option value="'+String(b['바코드']).replace(/"/g,'&quot;')+'"'+(b['바코드']===sel?' selected':'')+'>'+String(b['교재명']).replace(/</g,'&lt;')+'</option>';});
  return h;
}
/* 입고에 학기를 붙인다 — 총무 입금현황 카드의 뱃지가 '입고된 학기'를 따라간다(2026-12-15 운영자 요청). */
function estSemRank(n){var m=String(n||'').match(/^(\d+)(?:-\d+)?년(봄|여름|가을|겨울)$/);return m?Number(m[1])*10+({'봄':0,'여름':1,'가을':2,'겨울':3})[m[2]]:-1;}
function estSemList(){
  var l=(Array.isArray(semesters)?semesters:[]).map(function(x){return typeof x==='string'?x:(x&&x.name)||'';}).filter(Boolean);
  l=l.filter(function(v,i){return l.indexOf(v)===i;}).sort(function(a,b){return estSemRank(b)-estSemRank(a);});
  return l;
}
function estSemOptions(){
  var l=estSemList(),h='<option value="">학기 없음</option>';
  if(EST.sem===undefined) EST.sem=l[0]||'';
  l.forEach(function(n){h+='<option'+(n===EST.sem?' selected':'')+'>'+n.replace(/</g,'&lt;')+'</option>';});
  return h;
}
function estFmt(n){return Number(n||0).toLocaleString();}
function estRender(){
  var ov=document.getElementById('est-ov');
  if(!ov){ov=document.createElement('div');ov.id='est-ov';
    ov.style.cssText='position:fixed;inset:0;background:rgba(30,25,50,.45);z-index:9000;overflow:auto;padding:30px 16px';document.body.appendChild(ov);}
  var sup=0,cnt=0,warn=0,miss=0;
  var body=EST.rows.map(function(r,i){
    var b=r.barcode?estBook(r.barcode):null;
    var st,cls='';
    if(!b){st='<b style="color:#c0455a">못 찾음</b>';cls='background:#fdecef';miss+=r.on?1:0;}
    else if(r.dup){st='<b style="color:#b7791f">이미 입고</b>';cls='background:#fff8e1';}
    else if((b['매입단가']||0)!==r.price){st='<b style="color:#b7791f">단가 다름</b><div style="font-size:11px;color:#b7791f">DB '+estFmt(b['매입단가'])+'원</div>';cls='background:#fff8e1';warn++;}
    else st='<b style="color:#2f8f5b">맞음</b>';
    if(r.note&&b&&!r.dup){cls='background:#fff8e1';}
    var amt=(r.qty||0)*(r.price||0);
    if(r.on&&b){sup+=amt;cnt++;}
    return '<tr style="'+cls+'"><td><input type="checkbox" '+(r.on?'checked':'')+' onchange="EST.rows['+i+'].on=this.checked;estRender()"></td>'
     +'<td style="text-align:center">'+st+'</td>'
     +'<td style="text-align:left;font-size:12px">'+r.raw.replace(/</g,'&lt;')+(r.note?'<div style="font-size:11px;color:#b7791f">'+r.note+'</div>':'')+'</td>'
     +'<td><select style="width:100%;font-size:12px" onchange="estPick('+i+',this.value)">'+estOptions(r.barcode)+'</select></td>'
     +'<td><input type="number" min="0" value="'+r.qty+'" style="width:64px;text-align:center" onchange="EST.rows['+i+'].qty=Number(this.value)||0;estRender()"></td>'
     +'<td><input type="number" min="0" value="'+r.price+'" style="width:80px;text-align:center" onchange="EST.rows['+i+'].price=Number(this.value)||0;estRender()"></td>'
     +'<td style="text-align:center;color:#555">'+(b?estFmt(b['정가']):'-')+'</td>'
     +'<td style="text-align:right">'+(b?estFmt(amt):'-')+'</td></tr>';
  }).join('');
  var tax=Math.round(sup*0.1);
  ov.innerHTML='<div style="max-width:1180px;margin:0 auto;background:#fff;border-radius:20px;padding:24px 26px;box-shadow:0 10px 40px rgba(0,0,0,.25)">'
   +'<div style="font-size:20px;font-weight:800;margin-bottom:4px">견적서 읽은 결과</div>'
   +'<div style="font-size:12px;color:#888;margin-bottom:12px">잘못 읽힌 교재는 드롭다운에서 바꾸면 단가·정가가 자동으로 바뀌어요. 체크를 끄면 그 줄은 입고하지 않아요.</div>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;font-size:13px;align-items:center">'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">'+(EST.branch||'분원 미확인')+'</span>'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">프린피아 · 부가세 10%</span>'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">견적일 '+EST.date+'</span>'
   +'<span>입고일 <input type="date" value="'+EST.inDate+'" onchange="EST.inDate=this.value"></span>'
   +'<span>학기 <select onchange="EST.sem=this.value">'+estSemOptions()+'</select></span></div>'
   +(EST.bad?'<div style="background:#fdecef;color:#c0455a;font-weight:700;padding:10px 14px;border-radius:10px;margin-bottom:10px">'+EST.bad+'</div>':'')
   +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f5f4fa;color:#666">'
   +'<th style="padding:8px">입고</th><th>상태</th><th>견적서 원문</th><th style="min-width:300px">교재명 (바꿀 수 있어요)</th><th>수량</th><th>매입단가</th><th>정가</th><th>공급가</th></tr></thead><tbody>'+body+'</tbody></table></div>'
   +'<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;gap:12px;flex-wrap:wrap">'
   +'<div style="font-size:14px">입고 '+cnt+'줄 · 공급가 합계 <b>'+estFmt(sup)+'원</b> · 부가세 '+estFmt(tax)+'원 · 배송비 줄 제외'
   +(miss?'<div style="color:#c0455a;font-size:12px">교재를 못 찾은 줄이 '+miss+'개 있어요. 골라 주거나 체크를 꺼 주세요.</div>':'')+'</div>'
   +'<div style="display:flex;gap:8px"><button class="btn" onclick="estClose()">취소</button>'
   +'<button class="btn btn-p" id="est-go" '+((EST.bad||miss||!cnt||EST.busy)?'disabled style="opacity:.5"':'')+' onclick="estImport()">'+cnt+'줄 입고하기</button></div></div></div>';
}
function estPick(i,bc){
  var r=EST.rows[i];r.barcode=bc;r.dup=false;
  var b=bc?estBook(bc):null;
  if(b) r.price=b['매입단가']||r.pdfUnit; /* 바꾼 교재는 DB 매입단가로 */
  estRender();
}
function estClose(){var ov=document.getElementById('est-ov');if(ov) ov.remove();}
async function estImport(){
  if(EST.busy) return;
  var todo=EST.rows.filter(function(r){return r.on&&r.barcode&&r.qty>0;});
  if(!todo.length) return;
  if(!confirm(todo.length+'줄을 '+EST.inDate+' 날짜로 입고할까요?')) return;
  EST.busy=true;estRender();
  var ok=0,fail=[];
  for(var i=0;i<todo.length;i++){
    var r=todo[i];
    try{
      var res=await call('addSales',{barcode:r.barcode,type:'입고',qty:r.qty,price:r.price,memo:'견적서 '+EST.date,saleDate:EST.inDate,semester:EST.sem||null});
      if(res&&res.ok) ok++; else fail.push(r.raw+' — '+((res&&res.msg)||'실패'));
    }catch(e){fail.push(r.raw+' — 오류');}
  }
  EST.busy=false;
  if(fail.length){alert('입고 '+ok+'줄 완료, 실패 '+fail.length+'줄\n\n'+fail.join('\n'));estClose();}
  else{estClose();toast('견적서 '+ok+'줄 입고 완료!',true);}
  try{loadSalesHistory();}catch(e){}
}
