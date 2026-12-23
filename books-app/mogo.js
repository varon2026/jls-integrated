/* ===== 계좌 내역 요약 카드 + 모의고사비 (2026-12-23) =====
   가을학기부터 전 분원이 모의고사비(학생 8,500원)를 교재비 통장으로 같이 받는다. 그래서 통장 입금액에
   모의고사비가 섞여 '통장 − 입금처리' 차이가 부풀었고(장안 가을 8,500원 70건), 누가 모의고사를 보는지·
   누가 안 냈는지·본사(정상본사, 1인 8,000원)에 얼마 보냈는지를 볼 곳이 없었다(대장 요청).

   · 모의고사비도 교재처럼 다룬다: 학생마다 '모의고사비' 출고 한 줄(8,500원, 교재 바코드 MOGO-8500).
     그래서 납입내역·입금처리·계좌 짝짓기를 그대로 쓴다. 이름에 '모의고사'가 든 교재(남동탄 '수능모의고사')도 모의고사비로 본다.
   · 누가 보나(대장): 그 학기에 수능맵 교재를 받았거나, 반 이름에 HM 이 있거나, 중2·중3 인 학생.
     현재 학기는 분원 계정이 계좌 내역을 열 때 자동으로 청구하고, 지난 학기는 응시 학생 창의 버튼으로 한다.
     안 보는 학생은 '응시 안 함'(bk_mogo_skip)으로 빼면 다시 자동 청구되지 않는다.
   · 본사 송금은 남동탄이 쓰던 방식 그대로 모의고사비 '입고'(8,000원 × 인원)로 적는다.
   · 입금처리에는 '무엇에 낸 돈'이 없어서, 학생·학기마다 낸 돈을 이렇게 나눈다(mogoSplit):
     ① 메모가 [모의고사비] 인 납입 ② 딱 8,500원인 납입 ③ 남는 돈(교재비를 다 채우고 남은 것) 순으로 모의고사비, 나머지는 교재비.
     2개월에 한 번 몰아 낸 학생처럼 이 규칙과 다르게 낸 경우는 금액이 조금 어긋날 수 있다(합계는 맞음). */
var MOGO_BARCODE='MOGO-8500',MOGO_NAME='모의고사비',MOGO_PRICE=8500,MOGO_HQ=8000,MOGO_TAG='[모의고사비]';
var MOGO_FROM='26년가을';
function bkIsMogo(name){return /모의고사/.test(String(name||''));}
function mogoSemOk(sem){return typeof pcSemRank==='function'?pcSemRank(sem)>=pcSemRank(MOGO_FROM):!!sem;}
function _mogoCss(){
  if(document.getElementById('mogo-css'))return;
  var s=document.createElement('style');s.id='mogo-css';
  s.textContent='.fc4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}'
   +'@media(max-width:1100px){.fc4{grid-template-columns:repeat(2,minmax(0,1fr))}}'
   +'.fc{background:#fff;border-radius:18px;padding:20px 22px 18px;display:flex;flex-direction:column;border:1px solid #eeeef2}'
   +'.fc .k{font-size:14px;font-weight:700;color:#1d1d1f;min-height:22px}'
   +'.fc .r2{margin-top:14px}.fc .rl{font-size:12.5px;color:#6e6e73;line-height:1.4}.fc .rl small{color:#9a9aa0}.fc .rn{font-size:20px;font-weight:700;color:#1d1d1f;font-variant-numeric:tabular-nums;margin-top:2px}'
   +'.fc .bar2{height:8px;border-radius:4px;background:#f0f0f3;margin-top:6px;overflow:hidden}.fc .bar2 i{display:block;height:100%;border-radius:4px;background:#9fcfb1}'
   +'.fc .msg{margin-top:14px;border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.6}.fc .msg b{font-size:15px}.fc .msg+.msg{margin-top:8px}'
   +'.fc .bad2{background:#fff4ea;color:#9a4f1c}.fc .ok2{background:#eef7f1;color:#2f7a4c}.fc .mo2{background:#f1effa;color:#5a4fa3}.fc .minus2{background:#fdeeee;color:#a33a3a}'
   +'.fc .note{font-size:11.5px;color:#8e8e93;line-height:1.5;margin-top:10px}'
   +'.fc .lk{margin-top:auto;padding-top:12px;font-size:12.5px;color:#6b5fb5;font-weight:600;cursor:pointer;background:none;border:0;text-align:left;font-family:inherit}'
   +'.fc .lk:hover{text-decoration:underline}'
   +'.c1top{display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px}.c1top .rn{font-size:22px}.c1of{font-size:12px;color:#9a9aa0;text-align:right;line-height:1.5;font-variant-numeric:tabular-nums}'
   +'.c1bar{height:9px;border-radius:5px;background:#f0f0f3;margin:8px 0 6px;overflow:hidden;display:flex}.c1bar i{display:block;height:100%}'
   +'.c1it{padding:10px 0 2px;border-top:1px solid #f2f2f5;margin-top:6px}.c1h{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:#3a3a3c}'
   +'.c1dot{display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:7px}.c1v{font-variant-numeric:tabular-nums;font-weight:600}.c1v small{color:#9a9aa0;font-weight:400;font-size:11.5px}'
   +'.c1mini{height:5px;border-radius:3px;background:#f0f0f3;margin-top:6px;overflow:hidden}.c1mini i{display:block;height:100%;border-radius:3px}'
   +'.c1sub{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#8e8e93;margin-top:8px;font-variant-numeric:tabular-nums}.c1sub .dif{color:#b4632a;white-space:nowrap}.c1sub .okk{color:#5b9a74;white-space:nowrap}'
   +'.c1warn{font-size:12px;color:#a5561c;margin-top:10px;line-height:1.5}'
   +'.c1left{font-size:11.5px;text-align:right;margin-top:4px}.c1left.bad{color:#b4632a}.c1left.ok{color:#5b9a74}'
   +'.mg-tb{width:100%;border-collapse:collapse;font-size:13px}.mg-tb th{font-size:12px;color:#8e8e93;font-weight:600;padding:8px 6px;border-bottom:1px solid #ececf0;text-align:center}'
   +'.mg-tb td{padding:8px 6px;border-bottom:1px solid #f3f3f5;text-align:center;font-variant-numeric:tabular-nums}.mg-tb tr.off td{color:#b0b0b5}'
   +'.mg-st{font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px}.mg-s1{background:#eef7f1;color:#2f7a4c}.mg-s2{background:#fff4ea;color:#9a4f1c}.mg-s3{background:#f2f2f5;color:#8e8e93}.mg-s4{background:#f1effa;color:#5a4fa3}'
   +'.mg-why span{background:#f4f4f7;border-radius:6px;padding:1px 7px;margin:0 2px;font-size:11.5px;color:#6e6e73}'
   +'.mg-a{background:none;border:0;color:#6b5fb5;font-weight:600;font-size:12.5px;cursor:pointer;font-family:inherit}';
  document.head.appendChild(s);
}
function _mgBar(v,max,color){var p=max>0?Math.max(0,Math.min(100,Math.round(v/max*100))):0;return '<div class="bar2"><i style="width:'+p+'%'+(color?';background:'+color:'')+'"></i></div>';}
function _mgRow(label,v,max,color){return '<div class="r2"><div class="rl">'+label+'</div><div class="rn">'+Number(v||0).toLocaleString()+'</div>'+_mgBar(v,max,color)+'</div>';}
function _mgCat(n){n=String(n||'');return /가방/.test(n)?'bag':/태깅|버스\s*카드/.test(n)?'tag':'book';}
function _mgWon(n){return Number(n||0).toLocaleString()+'원';}

/* 학생·학기마다 낸 돈을 모의고사비/교재비로 나눈다(맨 위 설명). M=모의고사 청구, B=교재 청구, pays=그 학생·학기 납입 */
function mogoSplit(M,B,pays){
  var P=0,tag=0,ex=0;
  (pays||[]).forEach(function(p){var a=Number(p.paid_amount||0);P+=a;
    if(String(p.memo||'').indexOf(MOGO_TAG)===0) tag+=a;
    else if(a===MOGO_PRICE) ex+=a;});
  var m=Math.min(M,tag);
  var exUse=Math.min(Math.max(0,M-m),ex);m+=exUse;
  var rest=P-tag-exUse;
  if(M>m&&rest>B) m+=Math.min(M-m,rest-B);
  return {mogo:m,book:P-m,paid:P};
}

/* 그 학기 모의고사 대상(자동) — 수능맵 교재 · HM반 · 중2/중3 */
async function mogoEligible(br,sem){
  var q='&branch=eq.'+encodeURIComponent(br)+'&semester=eq.'+encodeURIComponent(sem);
  var out=await sbGetAll('bk_sales_history','select=student_id,student_name,class_name,book_name&type=eq.'+encodeURIComponent('출고')+q);
  var st=await sbGetAll('bk_students','select=student_id,name,grade,class_name,semester,status&branch=eq.'+encodeURIComponent(br));
  var byId={};(st||[]).forEach(function(s){if(s.student_id) byId[s.student_id]=s;});
  var M={};
  function get(id,nm,cls){if(!M[id]) M[id]={student_id:id,name:nm||'',class_name:cls||'',grade:'',why:{}};var r=M[id];if(!r.name&&nm)r.name=nm;if(!r.class_name&&cls)r.class_name=cls;return r;}
  (out||[]).forEach(function(r){
    if(!r.student_id) return;
    /* 모의고사비 줄은 반 이름(HM)만 본다 — 반이 바뀌어 교재 명단엔 겨울 반만 남은 학생(남동탄 강효린)도 가을 HM반으로 잡히게 */
    if(bkIsMogo(r.book_name)){if(/HM/i.test(r.class_name||'')) get(r.student_id,r.student_name,r.class_name).why['HM반']=1;return;}
    var x=get(r.student_id,r.student_name,r.class_name);
    if(/수능맵|秀능맵/.test(r.book_name||'')) x.why['수능맵']=1;
    if(/HM/i.test(r.class_name||'')) x.why['HM반']=1;
  });
  (st||[]).forEach(function(s){
    if(!s.student_id||s.semester!==sem||s.status==='퇴원') return;
    var x=get(s.student_id,s.name,s.class_name);
    if(/HM/i.test(s.class_name||'')) x.why['HM반']=1;
  });
  Object.keys(M).forEach(function(id){
    var s=byId[id],x=M[id];if(s){x.grade=s.grade||'';if(s.name) x.name=s.name;if(s.semester===sem&&s.class_name) x.class_name=s.class_name;}
    var g=/중등?\s*([23])/.exec(x.grade||'');if(g) x.why['중'+g[1]]=1;
  });
  return Object.keys(M).map(function(k){var x=M[k];x.why=Object.keys(x.why);return x;}).filter(function(x){return x.why.length;});
}
async function mogoLoad(br,sem){
  var q='&branch=eq.'+encodeURIComponent(br)+'&semester=eq.'+encodeURIComponent(sem);
  var all=await sbGetAll('bk_sales_history','select=id,type,book_name,student_id,student_name,class_name,qty,unit_price,total,sale_date,memo,pay_status'+q);
  var skip=[];try{skip=await sbGetAll('bk_mogo_skip','select=student_id,student_name'+q);if(!Array.isArray(skip)) skip=null;}catch(e){skip=null;}
  var pm=await sbGetAll('bk_payments','select=id,student_id,student_name,paid_amount,paid_date,memo,bank_tx_id'+q);
  var el=await mogoEligible(br,sem);
  return {all:all||[],skip:skip,pm:pm||[],el:el};
}
/* 대상인데 청구가 없고 '응시 안 함'도 아닌 학생에게 모의고사비 출고를 넣는다 */
async function mogoAutoCharge(br,sem,quiet,only){
  if(!br||br==='varon'||!mogoSemOk(sem)) return 0;
  var d=await mogoLoad(br,sem);
  if(d.skip===null){if(!quiet) toast('응시 안 함 표(bk_mogo_skip)를 못 읽어서 자동 청구를 멈췄어요.',false);return 0;}
  var has={},sk={};
  d.all.forEach(function(r){if(r.type==='출고'&&bkIsMogo(r.book_name)&&r.student_id) has[r.student_id]=1;});
  d.skip.forEach(function(s){sk[s.student_id]=1;});
  var add=d.el.filter(function(x){return !has[x.student_id]&&!sk[x.student_id];});
  if(only) add=add.filter(function(x){return x.student_id===only;});
  if(!add.length) return 0;
  var day=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
  var rows=add.map(function(x){return {barcode:MOGO_BARCODE,book_name:MOGO_NAME,type:'출고',qty:1,unit_price:MOGO_PRICE,total:MOGO_PRICE,sale_date:day,student_id:x.student_id,student_name:x.name,semester:sem,class_name:x.class_name||null,pay_status:'미납',memo:'모의고사비 자동 청구 ('+x.why.join('·')+')',branch:br};});
  for(var i=0;i<rows.length;i+=200) await sbPost('bk_sales_history',rows.slice(i,i+200));
  for(var j=0;j<add.length;j++) await mogoRestatus(br,add[j].student_id,sem);
  if(!quiet) toast('모의고사비 '+add.length+'명 청구했어요.');
  else toast('모의고사비 자동 청구 '+add.length+'명 ('+sem+')');
  return add.length;
}
/* 그 학생·학기 출고 납부 상태를 다시 맞춘다(_bgRestatus 와 같은 계산) */
async function mogoRestatus(br,sid,sem){
  var q='&student_id=eq.'+encodeURIComponent(sid)+'&semester=eq.'+encodeURIComponent(sem)+'&branch=eq.'+encodeURIComponent(br);
  var sl=await sbGet('bk_sales_history','select=total&type=eq.'+encodeURIComponent('출고')+q),pm=await sbGet('bk_payments','select=paid_amount'+q);
  if(!Array.isArray(sl)||!sl.length) return;
  var ts=sl.reduce(function(a,r){return a+Number(r.total||0);},0),tp=(pm||[]).reduce(function(a,r){return a+Number(r.paid_amount||0);},0);
  await sbPatch('bk_sales_history','type=eq.'+encodeURIComponent('출고')+q,{pay_status:tp>ts?'과납':tp===ts?'완납':tp>0?'부분납':'미납'});
}
function _mgDel(table,params){return fetch(SB_URL+'/'+table+'?'+params,{method:'DELETE',headers:Object.assign({},SB_HEADERS,{'Prefer':'return=minimal'})}).then(function(r){if(!r.ok) return r.text().then(function(t){throw new Error(r.status+': '+t);});});}

/* ── 계좌 내역 위 카드 4장 (분원 계정) ── */
async function finRenderCards(o){
  _mogoCss();
  var sum=o.sum,sales=o.sales||[],pmts=o.pmts||[],br=o.branch;
  /* 학생·학기별로 교재 청구·모의고사 청구·납입을 모은다 */
  var G={};
  function key(id,nm,sem){return ((id&&id!=='null')?id:(nm||''))+'|'+(sem||'');}
  function g(k,nm,id){if(!G[k]) G[k]={id:id,name:nm||'',B:0,M:0,mN:0,pays:[]};if(!G[k].name&&nm)G[k].name=nm;return G[k];}
  var bookSales=0,mogoSales=0,mogoIn=0,mogoInN=0,bookBuy=0;
  sales.forEach(function(r){
    if(r.branch&&r.branch!==br) return;
    var mg=bkIsMogo(r.book_name);
    if(r.type==='출고'){
      var x=g(key(r.student_id,r.student_name,r.semester),r.student_name,r.student_id);
      if(mg){x.M+=Number(r.total||0);x.mN++;mogoSales+=Number(r.total||0);}else{x.B+=Number(r.total||0);bookSales+=Number(r.total||0);var c=_mgCat(r.book_name);x.C=x.C||{};x.C[c]=(x.C[c]||0)+Number(r.total||0);}
    } else if(r.type==='입고'||r.type==='분원입고'){if(mg){mogoIn+=Number(r.total||0);mogoInN+=Number(r.qty||0);}else bookBuy+=Number(r.total||0);}
    else if(r.type==='분원출고'){if(mg){mogoIn-=Number(r.total||0);mogoInN-=Number(r.qty||0);}else bookBuy-=Number(r.total||0);}
  });
  pmts.forEach(function(p){if(p.branch&&p.branch!==br) return;g(key(p.student_id,p.student_name,p.semester),p.student_name,p.student_id).pays.push(p);});
  var bookPaid=0,mogoPaid=0,unpaid=[],mUnpaid=[],catSale={book:0,bag:0,tag:0},catPaid={book:0,bag:0,tag:0},owe={};
  Object.keys(G).forEach(function(k){
    var x=G[k],s=mogoSplit(x.M,x.B,x.pays);
    bookPaid+=s.book;mogoPaid+=s.mogo;
    /* 교재·가방·태깅카드는 한 덩어리로 받으니, 받은 돈을 교재 → 가방 → 태깅카드 순서로 채운다(나눠 낸 기록이 없음) */
    var rest=s.book;['book','bag','tag'].forEach(function(c){var v=(x.C&&x.C[c])||0;if(!v)return;var pd=Math.min(v,rest);rest-=pd;catSale[c]+=v;catPaid[c]+=pd;});
    if(x.B>s.book||x.M>s.mogo) owe[x.id||x.name]=1;
    if(x.B>s.book) unpaid.push({id:x.id,name:x.name,total:x.B,paid:s.book,balance:x.B-s.book});
    if(x.M>s.mogo) mUnpaid.push(x);
  });
  /* 학생 단위 미납 목록(못 낸 학생 보기) — 교재비만. 학기 구분 없이 볼 때도 학기별로 따로 계산한 걸 학생으로 합친다 */
  var U={};unpaid.forEach(function(u){var k=u.id||u.name;if(!U[k])U[k]={id:u.id,name:u.name,total:0,paid:0,balance:0};U[k].total+=u.total;U[k].paid+=u.paid;U[k].balance+=u.balance;});
  window._financeUnpaidList=Object.keys(U).map(function(k){return U[k];}).sort(function(a,b){return b.balance-a.balance;});
  window._financeUnpaidCount=window._financeUnpaidList.length;
  if(window._financeData&&window._financeData.salesDetail) Object.keys(window._financeData.salesDetail).forEach(function(n){if(bkIsMogo(n)) delete window._financeData.salesDetail[n];});
  var bookMis=Math.max(0,bookSales-bookPaid);

  /* 2. 통장과 납입내역 비교 (2026-12-23 대장: 통장 합계·처리 합계 두 숫자는 거의 같아서 같은 걸 두 번 보여 준다 —
     안 맞는 두 가지만 보여준다). 계산은 '처리 안 된 입금 보기'(showBankDiff)와 같다:
     ① 통장 입금 중 아직 어느 입금처리에도 안 쓰인 금액 ② 통장 입금에 연결 안 된 입금처리(과납 이월 제외). */
  var bk=o.bank||{},bt=bk.total,fb=window._finBank||{};
  var sB=0,nB=0,sP=0,nP=0;
  if(bt!=null){
    try{
      var lk=await sbGetAll('bk_payments','select=bank_tx_id,paid_amount&branch=eq.'+encodeURIComponent(br)+'&bank_tx_id=not.is.null');
      var used={};(lk||[]).forEach(function(p){used[p.bank_tx_id]=(used[p.bank_tx_id]||0)+Number(p.paid_amount||0);});
      (fb.txs||[]).forEach(function(t){var l=Number(t.deposit||0)-(used[t.id]||0);if(l>0){sB+=l;nB++;}});
    }catch(e){console.warn('통장 비교 계산 실패',e);}
    (fb.pmts||pmts).forEach(function(p){if(!p.bank_tx_id&&!(typeof _isCarry==='function'&&_isCarry(p.memo))){sP+=Number(p.paid_amount||0);nP++;}});
  }
  /* 1. 학생에게 판매한 모든 것 (2026-12-23 대장 확정 시안 v3): 맨 위 큰 숫자 = 통장에 실제로 들어온 돈.
     예전엔 납입내역에서 입금처리한 합계였는데, 대장: "실제 통장으로 들어온 돈이 정확해야 한다".
     · 항목별(교재비·모의고사비·가방·태깅카드) = 통장 입금과 연결된 입금처리만 나눈 것(과납 이월은 예전 통장 돈이라 넣음)
     · 통장엔 들어왔는데 아직 입금처리 안 한 돈은 항목을 알 수 없어 회색 줄로 따로(= 2번 카드 위 줄)
     · 통장 입금받은 금액 = 항목별 합 + 처리 안 한 돈. 통장 기간이 학기와 달라 다른 학기 교재비로 처리된 입금은 빼고 센다
     · 작은 줄 = 납입내역 처리 금액(예전 큰 숫자)과 차이. 통장 내역을 못 불러오면 예전처럼 처리 금액으로 */
  var bankOk=bt!=null,cB={book:0,bag:0,tag:0},cBS={book:0,bag:0,tag:0},bMogo=0,oweB={};
  Object.keys(G).forEach(function(k){
    var x=G[k],pb=bankOk?x.pays.filter(function(p){return p.bank_tx_id||(typeof _isCarry==='function'&&_isCarry(p.memo));}):x.pays;
    var s=mogoSplit(x.M,x.B,pb);bMogo+=s.mogo;
    var rest=s.book;['book','bag','tag'].forEach(function(c){var v=(x.C&&x.C[c])||0;if(!v)return;var pd=Math.min(v,rest);rest-=pd;cBS[c]+=v;cB[c]+=pd;});
    if(x.B>s.book||x.M>s.mogo) oweB[x.id||x.name]=1;
  });
  cB.mogo=bMogo;cBS.mogo=mogoSales;
  var CAT=[['book','교재비','#8fc7a6'],['mogo','모의고사비','#b3a8e2'],['bag','가방','#efbf93'],['tag','태깅카드','#8db8e0']];
  var allS=0,allB=0,allP=0;CAT.forEach(function(c){allS+=cBS[c[0]];allB+=cB[c[0]];});
  allP=bookPaid+mogoPaid;
  var top=bankOk?allB+sB:allP,allL=Math.max(0,allS-allB),nOwe=Object.keys(oweB).length,dif=top-allP;
  var c1='<div class="fc"><div class="k">학생에게 판매한 모든 것</div>'
    +'<div class="c1top"><div><div class="rl">'+(bankOk?'통장 입금받은 금액':'입금받은 금액')+'</div><div class="rn">'+top.toLocaleString()+'</div></div>'
    +'<div class="c1of">판매 '+allS.toLocaleString()+'<br>남은 '+allL.toLocaleString()+'</div></div>'
    +(bankOk?'<div class="c1sub"><span>납입내역 처리 '+allP.toLocaleString()+'</span>'+(dif?'<span class="dif">차이 '+(dif>0?'+':'')+dif.toLocaleString()+'</span>':'<span class="okk">통장과 같음</span>')+'</div>'
      :'<div class="c1sub"><span>통장 내역을 못 불러와 납입내역 처리 금액으로 보여요</span></div>')
    +'<div class="c1bar">'+CAT.map(function(c){var v=cB[c[0]];return v>0&&allS>0?'<i style="width:'+(v/allS*100)+'%;background:'+c[2]+'"></i>':'';}).join('')
      +(sB>0&&allS>0?'<i style="width:'+(sB/allS*100)+'%;background:#cfcdd8"></i>':'')+'</div>'
    +CAT.filter(function(c){return cBS[c[0]]>0;}).map(function(c){
      var S=cBS[c[0]],P=cB[c[0]],L=Math.max(0,S-P);
      return '<div class="c1it"><div class="c1h"><span><span class="c1dot" style="background:'+c[2]+'"></span>'+c[1]+'</span><span class="c1v">'+P.toLocaleString()+' <small>/ '+S.toLocaleString()+'</small></span></div>'
        +'<div class="c1mini"><i style="width:'+Math.min(100,P/S*100)+'%;background:'+c[2]+'"></i></div>'
        +'<div class="c1left '+(L?'bad':'ok')+'">'+(L?'남은 '+_mgWon(L):'다 받음')+'</div></div>';
    }).join('')
    +(sB>0?'<div class="c1it"><div class="c1h" style="color:#77758a"><span><span class="c1dot" style="background:#cfcdd8"></span>통장엔 있는데 처리 안 한 돈</span><span class="c1v">'+sB.toLocaleString()+'</span></div>'
      +'<div class="c1left" style="color:#9a9aa0">누구 돈인지 입금처리하면 위 항목으로 들어가요</div></div>':'')
    +(bankOk&&sP>0?'<div class="c1warn">입금처리는 했는데 통장에 없는 돈 '+_mgWon(sP)+' · 2번 카드에서 확인</div>':'')
    +(allL>0?'<div class="msg bad2"><b>'+_mgWon(allL)+'</b> 아직 못 받음<br>'+nOwe+'명이 아직 안 냈어요</div>'
       :'<div class="msg ok2"><b>다 받음</b><br>판매한 것을 다 받았어요</div>')
    +'<button class="lk" onclick="showFinanceDetail(\'unpaid\')">못 낸 학생 보기 ›</button></div>';

  var m2;
  if(bt==null) m2='<div class="msg minus2"><b>통장 내역을 못 불러왔어요</b><br>계좌 내역을 올렸는지 확인하세요</div>';
  else if(!nB&&!nP) m2='<div class="msg ok2"><b>다 맞음</b><br>통장과 납입내역이 딱 맞아요</div>';
  else m2='<div class="msg bad2"><b>'+(nB+nP)+'건</b> 확인 필요</div>';
  var mx2=Math.max(sB,sP,1);
  var notes=[];if(bk.span) notes.push(bk.span+' 통장 '+(bk.count||0)+'건 기준');
  var c2='<div class="fc"><div class="k">통장과 납입내역 비교</div>'
    +_mgRow('입금처리 안 한 돈 <small>통장엔 있음 · '+nB+'건</small>',sB,mx2)
    +_mgRow('통장에 없는 돈 <small>입금처리는 함 · '+nP+'건</small>',sP,mx2,'#b9b0e6')
    +m2+'<div class="note">'+notes.join(' · ')+'</div>'
    +(bt==null?'':'<button class="lk" onclick="showBankDiff()">어느 학생인지 보기 ›</button>')+'</div>';

  /* 3. 모의고사비 */
  var mMis=Math.max(0,mogoSales-mogoPaid),left=mogoPaid-mogoIn,mN=Math.round(mogoSales/MOGO_PRICE);
  var mx3=Math.max(mogoSales,mogoPaid,mogoIn);
  var c3='<div class="fc"><div class="k">모의고사비</div>'
    +(mogoSales||mogoPaid||mogoIn?
      _mgRow('받을 모의고사비 <small>· 응시 '+mN+'명</small>',mogoSales,mx3)
      +_mgRow('학생에게 받은 모의고사비',mogoPaid,mx3,'#b9b0e6')
      +_mgRow('정상 본사에 보낸 모의고사비'+(mogoInN?' <small>· '+mogoInN+'명분</small>':''),mogoIn,mx3,'#e3b58f')
      +(mMis>0?'<div class="msg bad2"><b>'+_mgWon(mMis)+'</b> 아직 못 받음<br>'+mUnpaid.length+'명이 아직 안 냈어요</div>':'<div class="msg ok2"><b>다 받음</b><br>응시 학생이 다 냈어요</div>')
      +'<div class="msg mo2"><b>'+_mgWon(left)+'</b> 분원에 남음<br>받은 돈 − 보낸 돈</div>'
     :'<div class="msg mo2" style="margin-top:14px"><b>응시 학생이 아직 없어요</b><br>'+(o.sem&&mogoSemOk(o.sem)?'응시 학생 보기에서 자동 대상을 불러오세요':'가을학기부터 학기를 골라서 보세요')+'</div>')
    +'<div class="note">학생 8,500원 · 본사 8,000원</div>'
    +'<button class="lk" onclick="mogoShow()">응시 학생 보기 ›</button></div>';

  /* 4. 교재로 남은 이익 — 매입 단가가 드러나서 bkCost() 계정만 */
  var c4='';
  if(bkCost()){
    var ret=Number(o.returnTotal||0),profit=bookPaid-bookBuy+ret,mx4=Math.max(bookPaid,bookBuy);
    c4='<div class="fc"><div class="k">교재로 남은 이익 (추정)</div>'
      +_mgRow('학생에게 받은 교재비',bookPaid,mx4)
      +_mgRow('업체에 낸 교재 매입비',bookBuy,mx4,'#e3b58f')
      +(profit>=0?'<div class="msg ok2"><b>'+_mgWon(profit)+'</b> 남음<br>받은 교재비가 매입비보다 많아요</div>'
         :'<div class="msg minus2"><b>'+_mgWon(-profit)+'</b> 모자람<br>매입비가 받은 교재비보다 많아요</div>')
      +'<div class="note">반품 '+_mgWon(ret)+' 포함</div>'
      +'<button class="lk" onclick="showFinanceDetail(\'sales\')">교재별 보기 ›</button></div>';
  }
  window._mogoCtx={branch:br,sem:o.sem};
  if(sum){sum.className='fc4';sum.style.gridTemplateColumns='';sum.innerHTML=c1+c2+c3+c4;}
}

/* ── 응시 학생 창 ── */
var _mgState=null,_mgOnlyUnpaid=false;
async function mogoShow(){
  _mogoCss();
  var el=document.getElementById('finance-detail');var c=window._mogoCtx||{};
  if(!el) return;
  el.style.display='';
  if(!c.sem){el.innerHTML='<div class="card"><div class="empty">위에서 학기를 골라 주세요</div></div>';return;}
  if(!mogoSemOk(c.sem)){el.innerHTML='<div class="card"><div class="empty">모의고사비는 '+MOGO_FROM+'부터 받았어요</div></div>';return;}
  el.innerHTML='<div class="card"><div class="card-title">응시 학생</div><div class="empty">불러오는 중…</div></div>';
  try{
    var d=await mogoLoad(c.branch,c.sem);_mgState=d;
    mogoDraw();
  }catch(e){console.error(e);el.innerHTML='<div class="card"><div class="empty">응시 학생을 못 불러왔어요</div></div>';}
}
function mogoDraw(){
  var el=document.getElementById('finance-detail'),d=_mgState,c=window._mogoCtx||{};
  if(!el||!d) return;
  var mine=currentBranch===c.branch;
  var el2={};d.el.forEach(function(x){el2[x.student_id]=x;});
  var sk={};(d.skip||[]).forEach(function(s){sk[s.student_id]=s;});
  var S={};
  function get(id,nm){if(!S[id]) S[id]={id:id,name:nm||'',cls:'',M:0,B:0,mRows:[],pays:[]};if(!S[id].name&&nm)S[id].name=nm;return S[id];}
  var buy=[];
  d.all.forEach(function(r){
    if(r.type==='출고'&&r.student_id){var x=get(r.student_id,r.student_name);if(bkIsMogo(r.book_name)){x.M+=Number(r.total||0);x.mRows.push(r);if(r.class_name)x.cls=r.class_name;}else{x.B+=Number(r.total||0);if(!x.cls)x.cls=r.class_name||'';}}
    else if((r.type==='입고'||r.type==='분원입고')&&bkIsMogo(r.book_name)) buy.push(r);
  });
  d.pm.forEach(function(p){if(p.student_id&&S[p.student_id]) S[p.student_id].pays.push(p);});
  var rows=[];
  Object.keys(S).forEach(function(id){var x=S[id];if(!x.M) return;var sp=mogoSplit(x.M,x.B,x.pays);x.got=sp.mogo;x.el=el2[id];rows.push(x);});
  var nAuto=d.el.length,nSkip=Object.keys(sk).length,nAdd=rows.filter(function(x){return !x.el;}).length;
  var missing=d.el.filter(function(x){return !S[x.student_id]||!S[x.student_id].M;}).filter(function(x){return !sk[x.student_id];});
  d.el.forEach(function(x){if(sk[x.student_id]&&!(S[x.student_id]&&S[x.student_id].M)) rows.push({id:x.student_id,name:x.name,cls:x.class_name,el:x,skip:true,M:0,got:0});});
  rows.sort(function(a,b){return (a.skip?1:0)-(b.skip?1:0)||(a.got>=a.M?1:0)-(b.got>=b.M?1:0)||String(a.name).localeCompare(String(b.name),'ko');});
  var unpaidN=rows.filter(function(x){return !x.skip&&x.got<x.M;}).length;
  var view=_mgOnlyUnpaid?rows.filter(function(x){return !x.skip&&x.got<x.M;}):rows;
  var nTake=rows.filter(function(x){return !x.skip;}).length;
  var tr=view.map(function(x){
    var why=x.el?x.el.why.map(function(w){return '<span>'+escapeHtml(w)+'</span>';}).join(''):'<span>직접 추가</span>';
    var st=x.skip?'<span class="mg-st mg-s3">응시 안 함</span>':x.got>=x.M?'<span class="mg-st mg-s1">완납</span>':x.got>0?'<span class="mg-st mg-s2">'+_mgWon(x.M-x.got)+' 미납</span>':'<span class="mg-st mg-s2">미납</span>';
    var act='';
    if(mine){
      if(x.skip) act='<button class="mg-a" onclick="mogoUnskip(\''+escapeHtml(x.id)+'\')">다시 응시</button>';
      else if(x.el) act='<button class="mg-a" onclick="mogoSkip(\''+escapeHtml(x.id)+'\')">응시 안 함</button>';
      else act='<button class="mg-a" onclick="mogoSkip(\''+escapeHtml(x.id)+'\',1)">빼기</button>';
    }
    return '<tr'+(x.skip?' class="off"':'')+'><td style="font-weight:600">'+escapeHtml(x.name||x.id)+'</td><td style="font-size:12px">'+escapeHtml(typeof bkClassLabel==='function'?bkClassLabel(x.cls||''):(x.cls||''))+'</td>'
      +'<td>'+escapeHtml((x.el&&x.el.grade)||'')+'</td><td class="mg-why">'+why+'</td>'
      +'<td>'+(x.M?x.M.toLocaleString():'-')+'</td><td>'+(x.got?x.got.toLocaleString():'-')+'</td><td>'+st+'</td><td>'+act+'</td></tr>';
  }).join('');
  var buySum=buy.reduce(function(a,r){return a+Number(r.total||0);},0),buyN=buy.reduce(function(a,r){return a+Number(r.qty||0);},0);
  var notSent=Math.max(0,nTake-buyN);
  var buyRows=buy.sort(function(a,b){return String(a.sale_date).localeCompare(String(b.sale_date));}).map(function(r){
    return '<tr><td>'+_finMD(r.sale_date)+'</td><td>'+Number(r.qty||0)+'명</td><td>'+Number(r.total||0).toLocaleString()+'</td><td style="color:#8e8e93;font-size:12px">'+escapeHtml(r.memo||'')+'</td><td>'+(mine?'<button class="mg-a" onclick="mogoRemitDel('+r.id+')">취소</button>':'')+'</td></tr>';}).join('');
  var btn='display:inline-block;padding:6px 12px;border-radius:9px;font-size:12.5px;font-weight:600;cursor:pointer;border:0;font-family:inherit;';
  var g='background:#f2f2f5;color:#1d1d1f;',p='background:#6b5fb5;color:#fff;';
  el.innerHTML='<div class="card">'
    +(d.skip===null?'<div style="background:#fdeeee;color:#a33a3a;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px">응시 안 함 표(bk_mogo_skip)를 못 읽었어요. 응시 안 함을 저장할 수 없습니다.</div>':'')
    +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><div class="card-title" style="margin:0">응시 학생 '+nTake+'명 <span style="font-weight:400;color:#8e8e93;font-size:12.5px">'+escapeHtml(c.sem)+'</span></div>'
    +'<span style="font-size:12.5px;color:#8e8e93">자동 대상 '+nAuto+'명 − 응시 안 함 '+nSkip+'명 + 직접 추가 '+nAdd+'명</span>'
    +'<span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">'
    +'<button style="'+btn+(_mgOnlyUnpaid?p:g)+'" onclick="_mgOnlyUnpaid=!_mgOnlyUnpaid;mogoDraw()">미납 '+unpaidN+'</button>'
    +(mine&&missing.length?'<button style="'+btn+p+'" onclick="mogoChargeNow()">자동 대상 '+missing.length+'명 청구</button>':'')
    +(mine?'<button style="'+btn+g+'" onclick="mogoAddStudent()">학생 추가</button>':'')
    +(mine&&unpaidN?'<button style="'+btn+g+'" onclick="mogoMatchBank()">8,500원 입금 짝 찾기</button>':'')
    +(mine?'<button style="'+btn+g+'" onclick="mogoRemit('+notSent+')">본사 송금 기록</button>':'')
    +'<button style="'+btn+g+'" onclick="closeFinanceDetail()">닫기</button></span></div>'
    +'<div style="font-size:12px;color:#8e8e93;margin-bottom:10px">자동 대상: 이 학기에 수능맵 교재를 받았거나 HM반이거나 중2·중3. 안 보는 학생은 응시 안 함으로 빼면 다시 청구되지 않아요. 받은 돈은 [모의고사비] 메모·8,500원 입금부터 모의고사비로 셉니다.</div>'
    /* 아직 청구 안 된 학생 이름 상자는 뺐다(2026-12-23 대장: 헷갈림 — 버튼 글자의 인원수로 충분) */
    +'<div style="max-height:520px;overflow:auto"><table class="mg-tb"><thead><tr><th>이름</th><th>반</th><th>학년</th><th>왜 대상인지</th><th>청구</th><th>받음</th><th>상태</th><th></th></tr></thead><tbody>'
    +(tr||'<tr><td colspan="8" style="color:#8e8e93;padding:14px">없어요</td></tr>')+'</tbody></table></div>'
    +'<div style="margin-top:18px;display:flex;align-items:baseline;gap:10px"><b style="font-size:14px">정상 본사 송금</b><span style="font-size:12.5px;color:#8e8e93">보낸 '+buyN+'명분 '+_mgWon(buySum)+(notSent?' · 아직 안 보낸 '+notSent+'명분 '+_mgWon(notSent*MOGO_HQ):'')+'</span></div>'
    +'<table class="mg-tb" style="margin-top:6px"><thead><tr><th>보낸 날</th><th>인원</th><th>보낸 금액</th><th>메모</th><th></th></tr></thead><tbody>'
    +(buyRows||'<tr><td colspan="5" style="color:#8e8e93;padding:12px">아직 기록이 없어요 — 본사 송금 기록으로 적어 주세요</td></tr>')+'</tbody></table>'
    +'</div>';
  el.scrollIntoView({behavior:'smooth',block:'start'});
}
async function _mgReload(){var c=window._mogoCtx||{};_mgState=await mogoLoad(c.branch,c.sem);mogoDraw();if(typeof loadFinanceSummary==='function'){var keep=document.getElementById('finance-detail').innerHTML;await loadFinanceSummary();var e=document.getElementById('finance-detail');e.innerHTML=keep;e.style.display='';}}
async function mogoChargeNow(){
  var c=window._mogoCtx||{};
  if(!confirm(c.sem+' 자동 대상 중 아직 청구 안 된 학생에게 모의고사비 8,500원을 청구할까요?\n(응시 안 함으로 뺀 학생은 빼고)')) return;
  try{await mogoAutoCharge(c.branch,c.sem,false);}catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  await _mgReload();
}
async function mogoSkip(sid,notAuto){
  var c=window._mogoCtx||{},d=_mgState;if(!d) return;
  var rows=d.all.filter(function(r){return r.type==='출고'&&r.student_id===sid&&bkIsMogo(r.book_name);});
  var nm=(rows[0]&&rows[0].student_name)||sid;
  var paid=(d.pm||[]).filter(function(p){return p.student_id===sid&&String(p.memo||'').indexOf(MOGO_TAG)===0;}).reduce(function(a,p){return a+Number(p.paid_amount||0);},0);
  var msg=nm+' 학생 모의고사비 청구를 뺄까요?'+(notAuto?'':'\n응시 안 함으로 적어 두어 다시 자동 청구되지 않아요.')+(paid?'\n[모의고사비]로 입금처리한 '+_mgWon(paid)+'은 그대로 남습니다(필요하면 납입내역에서 취소).':'');
  if(!confirm(msg)) return;
  try{
    if(!notAuto) await sbPost('bk_mogo_skip',{branch:c.branch,semester:c.sem,student_id:sid,student_name:nm});
    for(var i=0;i<rows.length;i++) await _mgDel('bk_sales_history','id=eq.'+rows[i].id);
    await mogoRestatus(c.branch,sid,c.sem);
  }catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  await _mgReload();
}
async function mogoUnskip(sid){
  var c=window._mogoCtx||{},x=(_mgState.el||[]).find(function(e){return e.student_id===sid;});
  if(!confirm((x?x.name:sid)+' 학생을 다시 응시로 바꾸고 8,500원을 청구할까요?')) return;
  try{
    await _mgDel('bk_mogo_skip','branch=eq.'+encodeURIComponent(c.branch)+'&semester=eq.'+encodeURIComponent(c.sem)+'&student_id=eq.'+encodeURIComponent(sid));
    await mogoAutoCharge(c.branch,c.sem,false,sid);
  }catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  await _mgReload();
}
async function mogoAddStudent(){
  var c=window._mogoCtx||{};
  var q=prompt('추가할 학생 이름(또는 회원코드)');if(!q) return;q=q.trim();
  var st=await sbGetAll('bk_students','select=student_id,name,class_name,grade,semester,status&branch=eq.'+encodeURIComponent(c.branch));
  var hit=(st||[]).filter(function(s){return s.name===q||s.student_id===q;});
  if(!hit.length){alert('교재 명단에서 '+q+' 학생을 못 찾았어요.');return;}
  var s=hit[0];
  if(hit.length>1){
    var pick=prompt('같은 이름이 '+hit.length+'명이에요. 번호를 고르세요\n'+hit.map(function(h,i){return (i+1)+'. '+h.name+' '+(h.grade||'')+' '+(h.class_name||'')+' ('+h.student_id+')';}).join('\n'),'1');
    s=hit[Number(pick)-1];if(!s) return;
  }
  if(_mgState.all.some(function(r){return r.type==='출고'&&r.student_id===s.student_id&&bkIsMogo(r.book_name);})){alert('이미 청구된 학생이에요.');return;}
  try{
    await _mgDel('bk_mogo_skip','branch=eq.'+encodeURIComponent(c.branch)+'&semester=eq.'+encodeURIComponent(c.sem)+'&student_id=eq.'+encodeURIComponent(s.student_id));
    await sbPost('bk_sales_history',{barcode:MOGO_BARCODE,book_name:MOGO_NAME,type:'출고',qty:1,unit_price:MOGO_PRICE,total:MOGO_PRICE,sale_date:new Date(Date.now()+9*3600e3).toISOString().slice(0,10),student_id:s.student_id,student_name:s.name,semester:c.sem,class_name:s.class_name||null,pay_status:'미납',memo:'모의고사비 직접 추가',branch:c.branch});
    await mogoRestatus(c.branch,s.student_id,c.sem);
  }catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  toast(s.name+' 학생 추가했어요.');
  await _mgReload();
}
/* 안 낸 응시 학생과 이름이 맞는 8,500원 통장 입금(아직 아무 납입에도 안 붙은 것)을 한 번에 입금처리한다.
   학생 한 명에 입금 하나, 입금 하나에 학생 한 명일 때만 — 둘 이상 걸리면 사람이 납입내역에서 고른다. */
async function mogoMatchBank(){
  var c=window._mogoCtx||{},d=_mgState;if(!d) return;
  var rng=typeof finSemRange==='function'?finSemRange(c.sem):null;
  var q='select=id,tx_datetime,counterpart,deposit,skip_reason,skip_amount&branch=eq.'+encodeURIComponent(c.branch)+'&deposit=eq.'+MOGO_PRICE;
  if(rng){q+='&tx_datetime=gte.'+rng.from.replace(/-/g,'.')+'&tx_datetime=lte.'+rng.to.replace(/-/g,'.')+'%2099';}
  var tx=(await sbGetAll('bk_bank_transactions',q)||[]).filter(function(t){return !t.skip_reason;});
  if(!tx.length){alert('이 학기 기간에 8,500원 입금이 없어요.');return;}
  var used=await sbGetAll('bk_payments','select=bank_tx_id&bank_tx_id=in.('+tx.map(function(t){return t.id;}).join(',')+')');
  var u={};(used||[]).forEach(function(p){u[p.bank_tx_id]=1;});
  tx=tx.filter(function(t){return !u[t.id];});
  var S={};
  d.all.forEach(function(r){if(r.type==='출고'&&r.student_id){var x=S[r.student_id]=S[r.student_id]||{id:r.student_id,name:r.student_name,M:0,B:0,pays:[]};if(bkIsMogo(r.book_name))x.M+=Number(r.total||0);else x.B+=Number(r.total||0);}});
  d.pm.forEach(function(p){if(S[p.student_id]) S[p.student_id].pays.push(p);});
  var need=Object.keys(S).map(function(k){return S[k];}).filter(function(x){return x.M>0&&mogoSplit(x.M,x.B,x.pays).mogo<x.M;});
  var pairs=[],txHit={};
  need.forEach(function(x){
    var c1=tx.filter(function(t){return _bgNameHit(x.name,t.counterpart);});
    if(c1.length===1){pairs.push({x:x,t:c1[0]});txHit[c1[0].id]=(txHit[c1[0].id]||0)+1;}
  });
  pairs=pairs.filter(function(pq){return txHit[pq.t.id]===1;});
  if(!pairs.length){alert('이름이 맞는 8,500원 입금을 못 찾았어요.\n(안 붙은 8,500원 입금 '+tx.length+'건 · 안 낸 학생 '+need.length+'명)\n납입내역에서 한 명씩 입금처리하세요.');return;}
  if(!confirm('이름이 맞는 8,500원 입금 '+pairs.length+'건을 모의고사비로 입금처리할까요?\n\n'+pairs.slice(0,15).map(function(pq){return _finMD(pq.t.tx_datetime)+' '+pq.t.counterpart+' → '+pq.x.name;}).join('\n')+(pairs.length>15?'\n…':''))) return;
  try{
    await sbPost('bk_payments',pairs.map(function(pq){return {branch:c.branch,student_id:pq.x.id,student_name:pq.x.name,semester:c.sem,paid_amount:MOGO_PRICE,paid_date:_bgTxDate(pq.t.tx_datetime),memo:MOGO_TAG+' 통장 '+pq.t.counterpart,bank_tx_id:pq.t.id};}));
    for(var i=0;i<pairs.length;i++) await mogoRestatus(c.branch,pairs[i].x.id,c.sem);
  }catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  toast(pairs.length+'건 입금처리했어요.');
  await _mgReload();
}
async function mogoRemit(notSent){
  var c=window._mogoCtx||{};
  var n=prompt('정상 본사에 몇 명분을 보냈나요? (1명 8,000원)',String(notSent||''));if(n==null) return;n=Number(String(n).replace(/[^\d]/g,''));
  if(!n){alert('인원을 숫자로 적어 주세요.');return;}
  var amt=prompt('보낸 금액',String(n*MOGO_HQ));if(amt==null) return;amt=Number(String(amt).replace(/[^\d]/g,''));
  var day=prompt('보낸 날 (예: 2026-11-20)',new Date(Date.now()+9*3600e3).toISOString().slice(0,10));if(!day) return;day=_bgParseDate(day);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)){alert('날짜를 2026-11-20 꼴로 적어 주세요.');return;}
  var memo=prompt('메모(선택)','본사 송금')||'본사 송금';
  try{await sbPost('bk_sales_history',{barcode:MOGO_BARCODE,book_name:MOGO_NAME,type:'입고',qty:n,unit_price:Math.round(amt/n),total:amt,sale_date:day,semester:c.sem,pay_status:'미납',memo:memo,branch:c.branch,vendor:'정상본사',tax_amount:0,purchase_price:MOGO_HQ});}
  catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  toast('본사 송금 '+n+'명분 '+_mgWon(amt)+' 기록했어요.');
  await _mgReload();
}
async function mogoRemitDel(id){
  if(!confirm('이 본사 송금 기록을 지울까요?')) return;
  try{await _mgDel('bk_sales_history','id=eq.'+id+'&type=eq.'+encodeURIComponent('입고'));}catch(e){toast('저장 실패: '+(e.message||e),false);return;}
  await _mgReload();
}
