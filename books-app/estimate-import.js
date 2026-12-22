/* 견적서 PDF → 입고 (교재관리 › 판매 입출고 처리 › 견적서 PDF 올리기)
   왜 만들었나: 프린피아(지내수·포트폴리오) 견적서를 보고 매 학기 교재를 하나씩 손으로 입고했다.
   PDF 를 읽어 교재명을 홈페이지 교재와 맞추고, 팝업에서 확인·수정한 뒤 기존 입고(addSales)로 넣는다.
   - 견적서 이름 ≠ 홈페이지 이름: 'DSD1' → '포트폴리오 DSD1', 'NEW Total English Map Basic A-1~A-3' → '지내수 T Map Basic A1-A3 책책',
     'Reading Map Basic B-1 A'+'B' → 합본 '지내수 R Map Basic B-1(A) (B) 책책', '절대수능맵 독해 소재 Ⅱ' → '소재 2'.
   - A·B 수량이 같으면 합본 한 줄(단가 = A+B), 다르면 낱권('ㅎ.…(A) 책책', '(B) 책책') 두 줄로 입고한다(재고가 낱권 단위라서).
   - 견적서 합계는 100원 단위로 내림돼 있다. 우리는 단가×수량으로 계산하니 몇십 원 다른 게 정상이다.
   - 같은 견적서를 두 번 넣지 않도록 메모 '견적서 날짜' + 같은 교재가 이미 입고돼 있으면 체크를 꺼 둔다.
   - PDF 읽기는 pdf.js(jsdelivr)를 처음 쓸 때만 내려받는다. */
/* 스캔본(글자 없는 사진 PDF) — 랭귀지하우스 거래명세표 (2026-12-15)
   글자 정보가 없어 pdf.js 로는 못 읽는다. 페이지를 그림으로 그려 열(바코드·수량·단가·금액)별로 잘라 숫자만 OCR(tesseract.js, 영어 숫자 모델)로 읽는다.
   교재명은 잘려 있어도 상품코드(ISBN 바코드)가 온전해서 바코드로 우리 교재를 찾는다. 검산: ISBN 체크숫자·DB 에 있는지·수량×단가=금액·합계. 틀리게 읽혀도 팝업에서 보이게 한다.
   열 위치는 이 양식(A4 거래명세표)의 고정 비율이다 — 양식이 바뀌면 EST_COLS 를 고쳐야 한다. 분원은 글자(한글)를 안 읽으므로 로그인한 분원으로 입고한다(확인창에 분원 이름을 띄움). */
var EST={rows:[],branch:'',date:'',bad:'',busy:false,kind:'견적서',vendor:'프린피아',vat:true,ocr:false,byCode:false};
var EST_TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
var EST_TESSLANG='https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int';
var EST_COLS={bc:[86,218],qty:[546,599],unit:[673,746],amt:[747,850]};
var EST_TOP=232,EST_BOT=1105; /* 표 안쪽 위·아래(가로 920 기준 좌표) */
var EST_PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
var EST_PDFW='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
var EST_ROMAN={'I':'1','Ⅰ':'1','II':'2','Ⅱ':'2','III':'3','Ⅲ':'3','심화':'심화'};

/* 청구서(글자 있는 PDF, 랭귀지하우스 — 2026-12-15) — 줄마다 거래일자·상품코드(ISBN 13자리 + 뒤 2자리)·품명·수량·단가·금액.
   견적서와 달리 거래일자가 줄마다 다르고(11/30·12/3·12/14), 품명이 길면 두 줄로 꺾여 숫자 칸이 한 줄 아래로 밀린다('정가\n인상').
   그래서 날짜+코드로 시작하는 줄에서 숫자만 읽고, 품명이 비면 바로 윗줄을 품명으로 쓴다. 교재는 상품코드 앞 13자리로 찾는다(명세서 OCR 과 같은 방식). */
function estParseInvoice(lines){
  var items=[],prev='';
  lines.forEach(function(l){
    var m=l.replace(/\s+/g,' ').trim().match(/^(\d{4}-\d{2}-\d{2}) (\d{13,15}) (?:(.+?) )?(\d+) 권 ([\d,]+) ([\d,]+) (\d+)$/);
    if(m){
      var nm=(m[3]||'').trim();if(!nm&&prev&&!/^\d{4}-/.test(prev)) nm=prev;
      var it={ocr:true,barcode:m[2].slice(0,13),raw:nm||('코드 '+m[2]),qty:parseInt(m[4],10),unit:parseInt(m[5].replace(/,/g,''),10),total:parseInt(m[6].replace(/,/g,''),10),date:m[1],note:''};
      if(it.qty*it.unit!==it.total) it.note='수량×단가≠금액 — 확인해 주세요';
      items.push(it);
    }
    prev=l.replace(/\s+/g,' ').trim();
  });
  /* 같은 교재가 날짜만 달리 두 번 나오면(JOY 4: 11/30·12/3) 한 줄로 합친다 — 입고일은 팝업에서 하나만 고르기 때문 */
  var out=[],by={};
  items.forEach(function(it){
    var k=it.barcode+'|'+it.unit;
    if(by[k]){var o=by[k];o.qty+=it.qty;o.total+=it.total;o.dates.push(it.date);o.note=(o.note?o.note+' · ':'')+it.date.slice(5)+' '+it.qty+'권 합침';}
    else{it.dates=[it.date];by[k]=it;out.push(it);}
  });
  out.forEach(function(o){if(o.dates.length>1)o.note=o.dates.map(function(d){return d.slice(5);}).join('·')+' 합침'+(o.note&&/수량×단가/.test(o.note)?' · '+o.note:'');});
  return out;
}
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
    if(it.ocr){out.push({raw:it.raw,target:'',barcode:it.barcode,qty:it.qty,unit:it.unit,note:it.note||''});return;}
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
function estLoadTess(){
  if(window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise(function(res,rej){
    var sc=document.createElement('script');sc.src=EST_TESS;
    sc.onload=function(){res(window.Tesseract);};
    sc.onerror=function(){rej(new Error('글자 인식 도구를 못 불러왔어요(인터넷 확인)'));};
    document.head.appendChild(sc);
  });
}
function estIsbn13(t){
  if(!/^\d{13}$/.test(t)) return false;
  var sum=0;for(var i=0;i<12;i++) sum+=Number(t[i])*(i%2?3:1);
  return (10-sum%10)%10===Number(t[12]);
}
/* 가로 920 기준 좌표로 잘라 흑백(문턱 150)으로 만든다 */
function estCrop(cv,x0,x1,y0,y1){
  var s=cv.width/920,c=document.createElement('canvas');
  c.width=Math.round((x1-x0)*s);c.height=Math.round((y1-y0)*s);
  var g=c.getContext('2d');g.drawImage(cv,Math.round(x0*s),Math.round(y0*s),c.width,c.height,0,0,c.width,c.height);
  var d=g.getImageData(0,0,c.width,c.height),a=d.data;
  for(var i=0;i<a.length;i+=4){var v=(a[i]*0.3+a[i+1]*0.59+a[i+2]*0.11)>150?255:0;a[i]=a[i+1]=a[i+2]=v;}
  g.putImageData(d,0,0);return c;
}
async function estOcrLines(w,cv,x0,x1,y0,y1,psm){
  await w.setParameters({tessedit_pageseg_mode:String(psm||6),tessedit_char_whitelist:'0123456789,-'});
  var r=await w.recognize(estCrop(cv,x0,x1,y0,y1));
  return String(r.data.text||'').split('\n').map(function(x){return x.trim();}).filter(Boolean);
}
function estNum(t){var n=parseInt(String(t||'').replace(/[^\d]/g,''),10);return isNaN(n)?0:n;}
/* 스캔 PDF 전체를 읽어 {items,date,total} 로 */
async function estOcrRead(lib,pdf){
  var T=await estLoadTess();
  toast('스캔본이라 글자 인식 도구를 준비하는 중… (처음엔 조금 걸려요)',true);
  var w=await T.createWorker('eng',1,{langPath:EST_TESSLANG});
  var items=[],date='',total=0;
  try{
    for(var p=1;p<=pdf.numPages;p++){
      toast('스캔본을 읽는 중… ('+p+'/'+pdf.numPages+'쪽)',true);
      var page=await pdf.getPage(p),v1=page.getViewport({scale:1}),vp=page.getViewport({scale:2400/v1.width});
      var cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
      await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
      /* 스캔이 살짝 위아래로 밀렸을 수 있어, 바코드가 가장 많이 맞는 위치를 고른다 */
      var best=null;
      for(var k=0,dys=[0,-10,10,-20,20];k<dys.length;k++){
        var lines=await estOcrLines(w,cv,EST_COLS.bc[0],EST_COLS.bc[1],EST_TOP+dys[k],EST_BOT,6);
        var ok=lines.filter(estIsbn13).length;
        if(!best||ok>best.ok) best={dy:dys[k],lines:lines,ok:ok};
        if(ok&&ok===lines.length) break;
      }
      if(!best||!best.lines.length) continue;
      var y0=EST_TOP+best.dy;
      var qty=await estOcrLines(w,cv,EST_COLS.qty[0],EST_COLS.qty[1],y0,EST_BOT,6);
      var unit=await estOcrLines(w,cv,EST_COLS.unit[0],EST_COLS.unit[1],y0,EST_BOT,6);
      var amt=await estOcrLines(w,cv,EST_COLS.amt[0],EST_COLS.amt[1],y0,EST_BOT,6);
      best.lines.forEach(function(bc,i){
        var it={ocr:true,barcode:estIsbn13(bc)?bc:'',raw:estIsbn13(bc)?'바코드 '+bc:'바코드를 못 읽었어요 ('+bc+')',
                qty:estNum(qty[i]),unit:estNum(unit[i]),total:estNum(amt[i]),note:''};
        if(!it.barcode) it.note='바코드 읽기 실패 — 교재를 직접 골라 주세요';
        else if(it.qty*it.unit!==it.total) it.note='수량×단가≠금액 — 수량·단가를 확인해 주세요';
        items.push(it);
      });
      if(p===1){
        var d=await estOcrLines(w,cv,140,290,93,117,7),m=d.join(' ').match(/(20\d\d)-(\d\d)-(\d\d)/);
        if(m) date=m[1]+'-'+m[2]+'-'+m[3];
        var tl=await estOcrLines(w,cv,138,300,178,206,7);total=estNum(tl.join(''));
      }
    }
  }finally{await w.terminate();}
  return {items:items,date:date,total:total};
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
    var mine=(BRANCHES[currentBranch]||{}).name||'';
    EST.ocr=false;EST.byCode=false;EST.kind='견적서';EST.vendor='프린피아';EST.ocrTotal=0;
    var inv=(!items.length&&/청\s*구\s*서/.test(all))?estParseInvoice(lines):[];
    if(inv.length){
      /* 글자 있는 청구서 — 랭귀지하우스 */
      var idm=all.match(/청구일자\s*:?\s*(\d{4}-\d{2}-\d{2})/),ibm=all.match(/정상어학원\s+(\S+)\s+귀중/),itm=all.match(/매출액\s+([\d,]+)/);
      EST.byCode=true;EST.kind='청구서';EST.vendor='';
      EST.date=idm?idm[1]:new Date().toLocaleDateString('sv-SE');
      EST.ocrTotal=itm?estNum(itm[1]):0;
      var ibn=ibm?ibm[1].replace(/(분원|관)$/,''):'';if(ibn==='수원장안') ibn='장안';
      EST.branch=ibn;
      EST.bad=(ibn&&mine&&ibn!==mine)?('청구서 분원은 '+ibn+'인데 지금 로그인한 분원은 '+mine+'이에요. '+ibn+' 계정으로 들어가서 올려 주세요.'):'';
      items=inv;
    }else if(!items.length&&!all.trim()){
      /* 글자가 없는 스캔본 → 그림으로 읽는다 */
      var oc=await estOcrRead(lib,pdf);
      if(!oc.items.length) return toast('스캔본에서 교재 줄을 못 찾았어요. 거래명세표 양식이 맞는지 확인해 주세요.',false);
      EST.ocr=true;EST.kind='거래명세서';EST.vendor='';EST.branch='';EST.bad='';
      EST.date=oc.date||new Date().toLocaleDateString('sv-SE');EST.ocrTotal=oc.total;items=oc.items;
    }else{
      if(!items.length||!dm) return toast('견적서 형식을 못 읽었어요. 프린피아 견적서 PDF가 맞는지 확인해 주세요.',false);
      EST.date=dm[1]+'-'+('0'+dm[2]).slice(-2)+'-'+('0'+dm[3]).slice(-2);
      var bn=bm?bm[1].replace(/(분원|관)$/,''):'';if(bn==='수원장안') bn='장안'; /* '운정1관' 처럼 글자가 어긋나 읽히기도 해서 끝의 분원/관을 뗀다 */ /* 장안분원을 수원장안이라고도 부른다 */
      EST.branch=bn;
      EST.bad=(bn&&mine&&bn!==mine)?('견적서 분원은 '+bn+'인데 지금 로그인한 분원은 '+mine+'이에요. '+bn+' 계정으로 들어가서 올려 주세요.'):'';
    }
    EST.memo=EST.kind+' '+EST.date;
    EST.inDate=new Date().toLocaleDateString('sv-SE');
    EST.sem=undefined; /* 열 때마다 가장 최근 학기를 기본으로 */
    EST.rows=estBuildRows(items).map(function(r){
      var b=r.barcode?estBook(r.barcode):estFindByName(r.target);
      var nf=EST.byCode&&!b; /* 청구서에 있는데 우리 교재에 없으면(수능 교재 등) 체크를 꺼 두고 알려 준다 */
      return {raw:r.raw,note:nf?'홈페이지에 없는 교재 — 교재 등록 후 입고하세요':(r.note||''),qty:r.qty,price:r.unit,barcode:b?b['바코드']:'',on:!nf,dup:false,pdfUnit:r.unit,fromDb:false};
    });
    await estSetVendor();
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
/* 거래처·부가세 — 명세서는 찾은 교재의 거래처로 정한다(랭귀지하우스는 부가세 없음, 입고 저장 쪽 addSales 도 같은 표를 본다) */
async function estSetVendor(){
  if(!EST.ocr&&!EST.byCode){EST.vendor='프린피아';EST.vat=true;return;}
  var cnt={},top='';
  EST.rows.forEach(function(r){var b=r.barcode?estBook(r.barcode):null;if(b&&b['업체']){cnt[b['업체']]=(cnt[b['업체']]||0)+1;if(!top||cnt[b['업체']]>cnt[top]) top=b['업체'];}});
  EST.vendor=top;EST.vat=false;
  try{var vd=await sbGet('bk_vendors','select=vat_yn&name=eq.'+encodeURIComponent(top)+'&limit=1');EST.vat=!!(vd&&vd.length&&vd[0].vat_yn);}catch(e){}
}
/* 이미 같은 견적서로 입고한 교재는 체크를 꺼 둔다 */
async function estMarkDup(){
  try{
    var d=await sbGet('bk_sales_history','select=barcode&type=eq.'+encodeURIComponent('입고')+'&branch=eq.'+encodeURIComponent(effectiveBranch())+'&memo=eq.'+encodeURIComponent(EST.memo)+'&limit=1000');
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
    else if((b['매입단가']||0)!==r.price&&bkCost()){st='<b style="color:#b7791f">단가 다름</b><div style="font-size:11px;color:#b7791f">DB '+estFmt(b['매입단가'])+'원</div>';cls='background:#fff8e1';warn++;}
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
  var tax=EST.vat?Math.round(sup*0.1):0;
  /* 가격이 바뀐 교재 알림 — 견적서 단가가 DB 매입단가와 다르면 맨 위에 모아서 보여준다(운영자 요청).
     갱신 버튼은 엄윤경 계정에만(정가·단가 수정 권한과 같다). 안 눌러도 입고는 견적서 단가로 들어간다. */
  /* DB 매입단가 비교는 bkCost() 계정만(2026-12-22) — 견적서에 적힌 단가는 분원도 종이로 갖고 있어 그대로 둔다 */
  var chg=!bkCost()?[]:EST.rows.filter(function(r){var b=r.barcode?estBook(r.barcode):null;return b&&r.on&&!r.dup&&(b['매입단가']||0)!==r.price;});
  var canUp=false;try{canUp=sessionStorage.getItem('jls_books_reg_override')==='1';}catch(e){}
  var chgBox=chg.length?'<div style="background:#fff3d6;border:1px solid #f0c96b;border-radius:12px;padding:12px 16px;margin-bottom:12px">'
    +'<div style="font-weight:800;color:#8a5a00;margin-bottom:6px">가격이 바뀐 교재 '+chg.length+'권</div>'
    +chg.map(function(r){var b=estBook(r.barcode),o=b['매입단가']||0,d=r.price-o;
      return '<div style="font-size:13px;padding:2px 0">'+r.raw.replace(/</g,'&lt;').slice(0,60)+' → <b>'+b['교재명']+'</b> : DB '+estFmt(o)+'원 → 견적서 <b>'+estFmt(r.price)+'원</b> <b style="color:'+(d>0?'#c0455a':'#2f8f5b')+'">('+(d>0?'+':'')+estFmt(d)+')</b></div>';}).join('')
    +'<div style="font-size:12px;color:#8a5a00;margin-top:6px">입고는 견적서 단가로 들어가요. '+(canUp?'아래 버튼을 누르면 교재의 매입단가도 견적서 값으로 바꿔요(다음 입고부터 자동 적용).':'교재의 매입단가를 바꾸려면 엄윤경 계정에서 판매가 확인 › 학기별 정가표를 이용하세요.')+'</div>'
    +(canUp?'<button class="btn btn-p btn-sm" style="margin-top:8px" onclick="estUpdatePrices()">매입단가를 견적서 값으로 갱신</button>':'')+'</div>':'';
  var mineNm=(BRANCHES[currentBranch]||{}).name||'';
  ov.innerHTML='<div style="max-width:1180px;margin:0 auto;background:#fff;border-radius:20px;padding:24px 26px;box-shadow:0 10px 40px rgba(0,0,0,.25)">'
   +'<div style="font-size:20px;font-weight:800;margin-bottom:4px">'+EST.kind+' 읽은 결과</div>'
   +'<div style="font-size:12px;color:#888;margin-bottom:12px">잘못 읽힌 교재는 드롭다운에서 바꾸면 단가·정가가 자동으로 바뀌어요. 체크를 끄면 그 줄은 입고하지 않아요.</div>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;font-size:13px;align-items:center">'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">'+(EST.ocr?(mineNm+' (로그인 분원 · 명세서 받는 곳을 확인하세요)'):(EST.branch||'분원 미확인'))+'</span>'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">'+(EST.vendor||'거래처 미확인')+' · '+(EST.vat?'부가세 10%':'부가세 없음')+'</span>'
   +'<span style="background:#efeafc;color:#6b4fc4;padding:5px 12px;border-radius:99px;font-weight:700">'+(EST.byCode?'청구일 ':EST.ocr?'명세서일 ':'견적일 ')+EST.date+'</span>'
   +'<span>입고일 <input type="date" value="'+EST.inDate+'" onchange="EST.inDate=this.value"></span>'
   +'<span>학기 <select onchange="EST.sem=this.value">'+estSemOptions()+'</select></span></div>'
   +chgBox
   +(EST.bad?'<div style="background:#fdecef;color:#c0455a;font-weight:700;padding:10px 14px;border-radius:10px;margin-bottom:10px">'+EST.bad+'</div>':'')
   +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f5f4fa;color:#666">'
   +'<th style="padding:8px">입고</th><th>상태</th><th>견적서 원문</th><th style="min-width:300px">교재명 (바꿀 수 있어요)</th><th>수량</th><th>매입단가</th><th>정가</th><th>공급가</th></tr></thead><tbody>'+body+'</tbody></table></div>'
   +'<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;gap:12px;flex-wrap:wrap">'
   +'<div style="font-size:14px">입고 '+cnt+'줄 · 공급가 합계 <b>'+estFmt(sup)+'원</b> · 부가세 '+estFmt(tax)+'원'+(EST.byCode&&EST.ocrTotal?' · 청구서 매출액 '+estFmt(EST.ocrTotal)+'원'+(EST.ocrTotal===EST.rows.reduce(function(a,r){return a+(r.qty||0)*(r.price||0);},0)?' (읽은 전체 줄 합과 일치)':' <b style="color:#c0455a">(읽은 줄 합과 다름 — 수량·단가 확인)</b>'):EST.ocr&&EST.ocrTotal?' · 명세서 합계 '+estFmt(EST.ocrTotal)+'원'+(EST.ocrTotal===(sup+tax)?' (일치)':' <b style="color:#c0455a">(다름 — 수량·단가 확인)</b>'):' · 배송비 줄 제외')
   +(miss?'<div style="color:#c0455a;font-size:12px">교재를 못 찾은 줄이 '+miss+'개 있어요. 골라 주거나 체크를 꺼 주세요.</div>':'')+'</div>'
   +'<div style="display:flex;gap:8px"><button class="btn" onclick="estClose()">취소</button>'
   +'<button class="btn btn-p" id="est-go" '+((EST.bad||miss||!cnt||EST.busy)?'disabled style="opacity:.5"':'')+' onclick="estImport()">'+cnt+'줄 입고하기</button></div></div></div>';
}
async function estUpdatePrices(){
  /* DB 매입단가 비교는 bkCost() 계정만(2026-12-22) — 견적서에 적힌 단가는 분원도 종이로 갖고 있어 그대로 둔다 */
  var chg=!bkCost()?[]:EST.rows.filter(function(r){var b=r.barcode?estBook(r.barcode):null;return b&&r.on&&!r.dup&&(b['매입단가']||0)!==r.price;});
  if(!chg.length)return;
  if(!confirm(chg.length+'권의 매입단가를 견적서 단가로 바꿉니다.\n이미 입고한 기록은 그대로예요. 계속할까요?'))return;
  try{
    for(var i=0;i<chg.length;i++){
      var r=chg[i],b=estBook(r.barcode);
      await sbPatch('bk_books','barcode=eq.'+encodeURIComponent(r.barcode),{purchase_price:r.price});
      if(EST.sem){
        var h=Object.assign({},SB_HEADERS,{'Prefer':'resolution=merge-duplicates,return=minimal'});
        var x=await fetch(SB_URL+'/bk_book_prices?on_conflict=barcode,semester',{method:'POST',headers:h,body:JSON.stringify([{barcode:r.barcode,semester:EST.sem,purchase_price:r.price}])});
        if(!x.ok)throw new Error(x.status+': '+(await x.text()));
      }
      b['매입단가']=r.price;
    }
    toast(chg.length+'권 매입단가를 갱신했어요.',true);
  }catch(e){alert('갱신하지 못했어요: '+e.message);}
  estRender();
}
function estPick(i,bc){
  var r=EST.rows[i];r.barcode=bc;r.dup=false;
  var b=bc?estBook(bc):null;
  if(b) r.price=bkCost()?(b['매입단가']||r.pdfUnit):(r.price||b['매입단가']); /* 바꾼 교재는 DB 매입단가로 — 단가를 못 보는 계정은 견적서에 적힌 값을 그대로 둔다 */
  estRender();
}
function estClose(){var ov=document.getElementById('est-ov');if(ov) ov.remove();}
async function estImport(){
  if(EST.busy) return;
  var todo=EST.rows.filter(function(r){return r.on&&r.barcode&&r.qty>0;});
  if(!todo.length) return;
  if(!confirm((EST.ocr?(((BRANCHES[currentBranch]||{}).name||'')+' 에 '):'')+todo.length+'줄을 '+EST.inDate+' 날짜로 입고할까요?')) return;
  EST.busy=true;estRender();
  var ok=0,fail=[];
  for(var i=0;i<todo.length;i++){
    var r=todo[i];
    try{
      var res=await call('addSales',{barcode:r.barcode,type:'입고',qty:r.qty,price:r.price,memo:EST.memo,saleDate:EST.inDate,semester:EST.sem||null});
      if(res&&res.ok) ok++; else fail.push(r.raw+' — '+((res&&res.msg)||'실패'));
    }catch(e){fail.push(r.raw+' — 오류');}
  }
  EST.busy=false;
  if(fail.length){alert('입고 '+ok+'줄 완료, 실패 '+fail.length+'줄\n\n'+fail.join('\n'));estClose();}
  else{estClose();toast('견적서 '+ok+'줄 입고 완료!',true);}
  try{loadSalesHistory();}catch(e){}
}
