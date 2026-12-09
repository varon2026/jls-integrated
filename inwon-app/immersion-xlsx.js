/* ============================================================================
   몰입교재 가져다 놓기 엑셀 — 시트 3장(교재별 · 선생님별 · 요약). 숫자(듣는 인원·권수·합계)는 엑셀 함수라
   선생님 교재 칸(노란 칸)을 고치면 따라 바뀐다. 화면(immersion.js)과 같은 자료를 받는다.
   ExcelJS 를 인자로 받는다(화면 없이도 시험해 보려고 — textbook-xlsx.js 와 같은 방식).
     D = [{g:'CHESS'|'ACE', key:교재, day:'월수금 3부', room, mt:몰입 선생님, lv, n:원래 인원, miss:미수강, ex:선생님 교재}]
     order = {교재이름: 순서}  title = 시트 맨 위 제목
   ============================================================================ */
function immBuildXlsx(ExcelJS, D, title, order){
  order=order||{};
const PUR='6A4FC7',LIL='F1ECFF',LINE='E6E0F5',INK='2F3138',MUT='8D88A0';
const CH={bg:'FDE9DD',fg:'B4592F'},AC={bg:'DFEAFB',fg:'2B64B0'};
const wb=new ExcelJS.Workbook();
const border={bottom:{style:'thin',color:{argb:'FF'+LINE}}};
const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
const font=(o)=>Object.assign({name:'맑은 고딕',size:10.5,color:{argb:'FF'+INK}},o||{});
const center={vertical:'middle',horizontal:'center'};
function page(ws){ws.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.2,footer:.2}};ws.views=[{showGridLines:false}]}

/* ---- 1. 교재별 ---- */
const ws=wb.addWorksheet('교재별 가져다 놓기');page(ws);
ws.columns=[{width:14},{width:9},{width:14},{width:15},{width:12},{width:11},{width:11},{width:12},{width:18}];
ws.mergeCells('A1:I1');const t=ws.getCell('A1');t.value=title;t.font=font({size:16,bold:true});t.alignment={vertical:'middle'};ws.getRow(1).height=32;
ws.mergeCells('A2:I2');const st=ws.getCell('A2');st.value='원래 인원에서 몰입수업을 안 듣는 학생(미수강)을 뺀 만큼 + 선생님 교재를 가져다 놓아요.';st.font=font({size:9.5,color:{argb:'FF'+MUT}});
let r=4;const totCells=[];
const books=[];D.forEach(x=>{const k=x.g+'|'+x.key;let b=books.find(y=>y.k===k);if(!b){b={k,g:x.g,key:x.key,rows:[]};books.push(b)}b.rows.push(x)});
const ordKey=b=>(b.g==='CHESS'?0:100000)+(order[b.key]!=null?order[b.key]:9999);books.sort((a,b)=>ordKey(a)-ordKey(b));
books.forEach(b=>{
  const pal=b.g==='ACE'?AC:CH;
  ws.mergeCells(r,1,r,9);const h=ws.getCell(r,1);h.value=b.g+'   '+b.key;h.font=font({size:12.5,bold:true,color:{argb:'FF'+pal.fg}});h.fill=fill(pal.bg);h.alignment={vertical:'middle',indent:1};ws.getRow(r).height=26;r++;
  const hd=['요일·부','강의실','몰입 선생님','반','원래 인원','미수강','듣는 인원','선생님 교재','가져다 놓을 권수'];
  hd.forEach((v,i)=>{const c=ws.getCell(r,i+1);c.value=v;c.font=font({size:9.5,bold:true,color:{argb:'FF'+MUT}});c.alignment=center;c.border={bottom:{style:'thin',color:{argb:'FF'+'CFC6EA'}}}});ws.getRow(r).height=20;r++;
  const first=r;
  b.rows.forEach(x=>{
    const v=[x.day,x.room,x.mt,x.lv,x.n,x.miss,{formula:`E${r}-F${r}`,result:x.n-x.miss},x.ex,{formula:`G${r}+H${r}`,result:x.n-x.miss+x.ex}];
    v.forEach((val,i)=>{const c=ws.getCell(r,i+1);c.value=val;c.font=font({bold:i===1||i===2||i===6||i===8,size:i===8?12:10.5,color:{argb:'FF'+(i===5&&x.miss?'D8456C':i===8?PUR:INK)}});c.alignment=center;c.border=border;
      if(i===1){c.fill=fill(LIL)}if(i===7){c.fill=fill('FFFBEA')}});
    ws.getRow(r).height=22;r++});
  const last=r-1;
  const lab=ws.getCell(r,1);lab.value='합계';lab.font=font({bold:true,color:{argb:'FF6B6385'}});lab.alignment={vertical:'middle',horizontal:'left',indent:1};
  [[5,'E'],[6,'F'],[7,'G'],[8,'H'],[9,'I']].forEach(([ci,L])=>{const c=ws.getCell(r,ci);c.value={formula:`SUM(${L}${first}:${L}${last})`};c.font=font({bold:true,size:ci===9?13:10.5,color:{argb:'FF'+(ci===9?PUR:'6B6385')}});c.alignment=center;c.fill=fill('FAF8FE')});
  for(let i=1;i<=4;i++)ws.getCell(r,i).fill=fill('FAF8FE');
  ws.getRow(r).height=24;totCells.push([b,r]);r+=2;
});
// 서식: 선생님 교재 칸 안내
ws.getCell(r,1).value='노란 칸(선생님 교재)은 직접 고칠 수 있어요. 고치면 권수·합계가 바뀝니다.';ws.getCell(r,1).font=font({size:9,color:{argb:'FF'+MUT}});

/* ---- 2. 선생님별 ---- */
const w2=wb.addWorksheet('선생님별');page(w2);
w2.columns=[{width:16},{width:10},{width:20},{width:16},{width:22},{width:10},{width:10}];
w2.mergeCells('A1:G1');w2.getCell('A1').value='선생님별 · 교재 가져다 놓을 곳';w2.getCell('A1').font=font({size:16,bold:true});w2.getRow(1).height=32;
let r2=3;const T={};D.forEach(x=>{(T[x.mt]=T[x.mt]||[]).push(x)});
Object.keys(T).sort().forEach(name=>{
  w2.mergeCells(r2,1,r2,7);const c0=w2.getCell(r2,1);c0.value=name+' 선생님  ·  '+T[name].length+'개 반';c0.font=font({size:12.5,bold:true,color:{argb:'FF'+PUR}});c0.fill=fill(LIL);c0.alignment={vertical:'middle',indent:1};w2.getRow(r2).height=26;r2++;
  ['요일·부','강의실','반','교재','','인원','권수'].forEach((v,i)=>{const c=w2.getCell(r2,i+1);c.value=v;c.font=font({size:9.5,bold:true,color:{argb:'FF'+MUT}});c.alignment=center;c.border={bottom:{style:'thin',color:{argb:'FF'+'CFC6EA'}}}});
  w2.mergeCells(r2,4,r2,5);r2++;
  T[name].sort((a,b)=>a.day<b.day?-1:1).forEach(x=>{
    const pal=x.g==='ACE'?AC:CH;
    const vals=[x.day,x.room,x.lv,x.key.replace(' · 품사와 문장 성분',''),null,x.n-x.miss,x.n-x.miss+x.ex];
    w2.mergeCells(r2,4,r2,5);
    vals.forEach((val,i)=>{if(i===4)return;const c=w2.getCell(r2,i+1);c.value=val;c.alignment=i===3?{vertical:'middle',horizontal:'left',indent:1}:center;c.border=border;c.font=font({bold:i===1||i===6,color:{argb:'FF'+(i===2?pal.fg:i===6?PUR:INK)}});if(i===2)c.fill=fill(pal.bg);if(i===1)c.fill=fill(LIL)});
    w2.getRow(r2).height=22;r2++});
  r2++;
});

/* ---- 3. 요약 ---- */
const w3=wb.addWorksheet('요약');page(w3);
w3.columns=[{width:34},{width:12},{width:12},{width:12},{width:14}];
w3.mergeCells('A1:E1');w3.getCell('A1').value='교재별 주문 요약';w3.getCell('A1').font=font({size:16,bold:true});w3.getRow(1).height=32;
['교재','반 수','듣는 인원','선생님 교재','주문 권수'].forEach((v,i)=>{const c=w3.getCell(3,i+1);c.value=v;c.font=font({size:9.5,bold:true,color:{argb:'FF'+MUT}});c.alignment=center;c.border={bottom:{style:'thin',color:{argb:'FF'+'CFC6EA'}}}});
let r3=4;const f3=r3;
totCells.forEach(([b,row])=>{const pal=b.g==='ACE'?AC:CH;
  const a=w3.getCell(r3,1);a.value=b.g+'  '+b.key.replace(' · 품사와 문장 성분','');a.font=font({bold:true,color:{argb:'FF'+pal.fg}});a.fill=fill(pal.bg);a.alignment={vertical:'middle',indent:1};
  const refs=[b.rows.length,`'교재별 가져다 놓기'!G${row}`,`'교재별 가져다 놓기'!H${row}`,`'교재별 가져다 놓기'!I${row}`];
  refs.forEach((v,i)=>{const c=w3.getCell(r3,i+2);c.value=typeof v==='number'?v:{formula:v};c.alignment=center;c.font=font({bold:i===3,size:i===3?12:10.5,color:{argb:'FF'+(i===3?PUR:INK)}})});
  for(let i=1;i<=5;i++)w3.getCell(r3,i).border=border;w3.getRow(r3).height=22;r3++});
const tl=w3.getCell(r3,1);tl.value='전체 합계';tl.font=font({bold:true,size:12});tl.alignment={vertical:'middle',indent:1};
[2,3,4,5].forEach(ci=>{const L='ABCDE'[ci-1];const c=w3.getCell(r3,ci);c.value={formula:`SUM(${L}${f3}:${L}${r3-1})`};c.font=font({bold:true,size:ci===5?14:11,color:{argb:'FF'+(ci===5?PUR:INK)}});c.alignment=center});
for(let i=1;i<=5;i++)w3.getCell(r3,i).fill=fill(LIL);w3.getRow(r3).height=28;
return wb;
}

/* ============================================================================
   몰입 시간표 엑셀(2026-12-09 운영자 요청: "시간표 엑셀로 받게, 보기 좋게 깔끔한 표로").
   시트 한 장 — 요일(월수금 주황 · 화목 파랑) 띠 → 부(시간대) 띠 → 반 줄. 부마다 인원 합계는 엑셀 함수(SUM)라 인원 칸을 고치면 따라 바뀐다.
     B = [{d:'월수금'|'화목'|'요일미상', title:'3부·4부  10:30–13:10', wait:'숙제·대기 15:30–15:50'|'',
           rows:[{g:'CHESS'|'ACE', lv, tch, mt, mtime, rtime, room, n, book}]}]
   ============================================================================ */
function immBuildTimetableXlsx(ExcelJS, B, title){
  const PUR='6A4FC7',LIL='F1ECFF',LINE='E6E0F5',INK='2F3138',MUT='8D88A0';
  const DAY={'월수금':{bg:'FDE9DD',fg:'B4592F'},'화목':{bg:'DFEAFB',fg:'2B64B0'},'요일미상':{bg:'EEEEEE',fg:'666666'}};
  const CH={bg:'FDE9DD',fg:'B4592F'},AC={bg:'EBE3FF',fg:'5B3FB5'};
  const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('몰입 시간표');
  const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
  const font=o=>Object.assign({name:'맑은 고딕',size:10.5,color:{argb:'FF'+INK}},o||{});
  const center={vertical:'middle',horizontal:'center'};
  const bd={bottom:{style:'thin',color:{argb:'FF'+LINE}}};
  ws.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.2,footer:.2}};
  ws.views=[{showGridLines:false}];
  ws.columns=[{width:16},{width:9},{width:15},{width:15},{width:15},{width:15},{width:10},{width:8},{width:36}];
  ws.mergeCells('A1:I1'); const t=ws.getCell('A1'); t.value=title; t.font=font({size:16,bold:true}); t.alignment={vertical:'middle'}; ws.getRow(1).height=32;
  let r=3, lastDay='';
  B.forEach(b=>{
    if(b.d!==lastDay){
      lastDay=b.d; const p=DAY[b.d]||DAY['요일미상'];
      ws.mergeCells(r,1,r,9); const h=ws.getCell(r,1); h.value=b.d; h.font=font({size:14,bold:true,color:{argb:'FF'+p.fg}}); h.fill=fill(p.bg); h.alignment={vertical:'middle',indent:1}; ws.getRow(r).height=28; r++;
    }
    ws.mergeCells(r,1,r,9); const s=ws.getCell(r,1);
    s.value={richText:[{text:b.title,font:font({size:12.5,bold:true,color:{argb:'FF'+PUR}})}].concat(b.wait?[{text:'     '+b.wait,font:font({size:9.5,color:{argb:'FFD8803C'}})}]:[])};
    s.fill=fill(LIL); s.alignment={vertical:'middle',indent:1}; ws.getRow(r).height=24; r++;
    ['반','구분','정규 선생님','몰입 선생님','몰입 시간','정규 시간','강의실','인원','몰입교재'].forEach((v,i)=>{const c=ws.getCell(r,i+1); c.value=v; c.font=font({size:9.5,bold:true,color:{argb:'FF'+MUT}}); c.alignment=center; c.border={bottom:{style:'thin',color:{argb:'FFCFC6EA'}}}}); ws.getRow(r).height=20; r++;
    const first=r;
    b.rows.forEach(x=>{
      const pal=x.g==='ACE'?AC:CH;
      const v=[x.lv,x.g,x.tch,x.mt,x.mtime,x.rtime,x.room,x.n,x.book];
      v.forEach((val,i)=>{const c=ws.getCell(r,i+1); c.value=val; c.alignment=i===8?{vertical:'middle',horizontal:'left',indent:1}:center; c.border=bd;
        c.font=font({bold:i===0||i===7,color:{argb:'FF'+(i===1?pal.fg:INK)}}); if(i===1) c.fill=fill(pal.bg); if(i===4) c.font=font({bold:true,color:{argb:'FF6A4FC7'}}); if(i===5) c.font=font({bold:true,color:{argb:'FF2E8B57'}}); });
      ws.getRow(r).height=22; r++;
    });
    const last=r-1, lab=ws.getCell(r,1); lab.value='인원 합계'; lab.font=font({bold:true,color:{argb:'FF6B6385'}}); lab.alignment={vertical:'middle',indent:1};
    const sc=ws.getCell(r,8); sc.value={formula:`SUM(H${first}:H${last})`,result:b.rows.reduce((a,x)=>a+x.n,0)}; sc.font=font({bold:true,size:12,color:{argb:'FF'+PUR}}); sc.alignment=center;
    for(let i=1;i<=9;i++) ws.getCell(r,i).fill=fill('FAF8FE'); ws.getRow(r).height=24; r+=2;
  });
  ws.getCell(r,1).value='몰입수업과 정규수업은 같은 반을 다른 선생님이 나눠 맡습니다. 시간은 반마다 정한 "먼저 하는 수업" 순서를 따릅니다.'; ws.getCell(r,1).font=font({size:9,color:{argb:'FF'+MUT}});
  return wb;
}
