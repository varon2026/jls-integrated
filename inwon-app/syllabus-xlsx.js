/* 실라버스 양식 엑셀 만들기 (ExcelJS) + 올린 양식 읽기.
   담임 한 명의 반마다 시트 한 장. 교재명·학사일정은 홈페이지(교재리스트·학사일정)에서 가져와 채운다.
   ACE 시트  : 날짜마다 한 줄(주·월·일·요일·학사일정 + 교재 열)
   CHESS 시트: Week 마다 블록(CHESS Lx · SPEAKING TREE · CHESS+ · TEST 줄 × 날짜 칸)
   ⚠️ 읽는 쪽(sylParseWorkbook)이 이 모양을 그대로 믿는다 — 시트 맨 위 A1 의 '… · 반이름' 과 머리글 줄을 바꾸면 업로드가 깨진다. */
const SYLX_FONT='맑은 고딕', SYLX_PRI='5B49B8', SYLX_HEAD='EFEBFF', SYLX_HOL='FDE6EC';
const SYLX_AREA={'단어':'FFE8D9','문법':'E9E3FB','독해':'DCEBFA','듣기':'D6F3EA','활용':'FDF0C9','몰입':'F1E6F8','모의고사':'ECEAF3','내신':'ECEAF3','CHESS':'DCEBFA','말하기':'D6F3EA','쓰기':'FDF0C9','시험':'FFE8D9'};
const SYLX_WK=['월','화','수','목','금'];

function sylxBuild(EJ, D){
  /* D = {teacher, semName, classes:[{cn,n,track,label,level,dow,dowLabel,grade,bu,books:[[영역,이름]],days:[iso…]}], noteOf(iso,dowGroup)} */
  const wb=new EJ.Workbook(); wb.creator='JLS';
  const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
  const thin={style:'thin',color:{argb:'FFE0DCEE'}}, BOX={left:thin,right:thin,top:thin,bottom:thin};
  const used=new Set(['안내']), names=[];
  D.classes.forEach(c=>{
    const base=(c.track==='ace' ? c.dowLabel+'_'+c.label+(c.grade?'_'+c.grade:'') : c.level+' CHESS '+c.dowLabel).replace(/[\[\]:*?\/\\]/g,'').slice(0,31);
    let n=base,i=2; while(used.has(n)){ n=base.slice(0,28)+'_'+i; i++; }
    used.add(n); names.push(n);
  });
  /* 안내 시트 */
  const g=wb.addWorksheet('안내',{views:[{showGridLines:false}]});
  g.columns=[{width:3},{width:24},{width:36},{width:8},{width:90}];
  g.getCell('B2').value=D.teacher+' 선생님 · '+D.semName+' 실라버스 양식'; g.getCell('B2').font={name:SYLX_FONT,size:16,bold:true,color:{argb:'FF'+SYLX_PRI}};
  g.getCell('B3').value='반 시트와 교재 이름은 학원 홈페이지의 반 명단·교재리스트에서 자동으로 채워져 있어요.'; g.getCell('B3').font={name:SYLX_FONT,size:10,color:{argb:'FF8B88A0'}};
  ['1. 아래 시트 이름이 맡은 반이에요. 반마다 시트를 열어 날짜 칸에 진도를 적어요.',
   '2. 날짜·요일·학사일정(방학·공휴일·시험)은 미리 들어 있어요. 고치지 말고 빈 칸만 채워요.',
   '3. 학사일정이 틀리거나 빠졌으면 관리자에게 알려 주세요(홈페이지 실라버스 › 학사일정에서 관리자가 고쳐요).',
   '4. 열 이름(시트 맨 위)의 교재명이 틀리면 홈페이지 교재리스트에서 먼저 바꿔 주세요.',
   '5. 다 채우면 저장해서 홈페이지 실라버스의 [양식 올리기]로 올려요. 시트 이름·맨 윗줄·열 순서는 바꾸지 마세요.'
  ].forEach((s,i)=>{ const c=g.getCell(5+i,2); c.value=s; c.font={name:SYLX_FONT,size:10.5}; g.mergeCells(5+i,2,5+i,5); });
  ['시트','반','학생수','교재'].forEach((h,j)=>{ const x=g.getCell(10,2+j); x.value=h; x.fill=fill(SYLX_HEAD); x.font={name:SYLX_FONT,bold:true,color:{argb:'FF'+SYLX_PRI}}; x.alignment={horizontal:'center',vertical:'middle'}; x.border=BOX; });
  D.classes.forEach((c,k)=>{
    const r=11+k, bk=c.books.map(b=>b[0]+' · '+b[1]).join('\n');
    [names[k],c.cn,c.n,bk].forEach((v,j)=>{ const x=g.getCell(r,2+j); x.value=v; x.border=BOX; x.font={name:SYLX_FONT,size:10}; x.alignment={vertical:'top',wrapText:true,horizontal:(j===0||j===2)?'center':'left'}; });
    g.getRow(r).height=Math.max(30,15*c.books.length);
  });
  D.classes.forEach((c,k)=>{
    const ws=wb.addWorksheet(names[k],{views:[{showGridLines:false}]});
    ws.pageSetup={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0};
    (c.track==='ace'?sylxAce:sylxChess)(ws,c,D,fill,BOX);
  });
  return wb;
}
function sylxAce(ws,c,D,fill,BOX){
  const bk=c.books.filter(b=>b[0]!=='해설'&&b[0]!=='스토리북'), hasHw=bk.some(b=>b[0]==='활용');
  const cols=[]; const vocab=bk.filter(b=>b[0]==='단어');
  /* 성과 단어시험은 모든 에이스반에 있다. 단어책이 있으면 그 책 이름, T-Map 처럼 독해책 안에 들어 있으면 '교재 안 단어시험' */
  if(vocab.length) vocab.forEach(b=>cols.push(['성과 단어시험 범위',b[1],'단어']));
  else { const rd=bk.filter(b=>b[0]==='독해'); const base=rd.length?rd[0][1].replace(/\s+[A-Z]-?\d+.*$/,''):''; cols.push(['성과 단어시험 범위','교재 안 단어시험'+(base?' · '+base:''),'단어']); }
  if(hasHw) cols.push(['활용 단어범위',bk.find(b=>b[0]==='활용')[1],'활용']);
  bk.forEach(b=>{ if(b[0]!=='단어') cols.push([b[0],b[1],b[0]]); });
  cols.push(['메모','자유롭게','시험']);
  const fixed=['주','월','일','요일','학사일정'], n=fixed.length+cols.length;
  ws.mergeCells(1,1,1,n);
  const t=ws.getCell(1,1); t.value=c.dowLabel+' '+(c.gradeKo||'')+' '+c.label+(hasHw?' - 활용 있음':'')+'   ·   '+D.teacher+'   ·   '+c.cn;
  t.font={name:SYLX_FONT,size:12,bold:true,color:{argb:'FF'+SYLX_PRI}}; t.alignment={horizontal:'left',vertical:'middle'}; ws.getRow(1).height=26; ws.getRow(2).height=46;
  fixed.forEach((h,i)=>{ const x=ws.getCell(2,i+1); x.value=h; x.fill=fill(SYLX_HEAD); x.font={name:SYLX_FONT,size:10,bold:true,color:{argb:'FF'+SYLX_PRI}}; x.alignment={horizontal:'center',vertical:'middle',wrapText:true}; x.border=BOX; });
  cols.forEach((cc,j)=>{ const x=ws.getCell(2,fixed.length+1+j); x.value=cc[0]+'\n'+cc[1]; x.fill=fill(SYLX_AREA[cc[2]]||'ECEAF3'); x.font={name:SYLX_FONT,size:9.5,bold:true,color:{argb:'FF2B2840'}}; x.alignment={horizontal:'center',vertical:'middle',wrapText:true}; x.border=BOX; });
  [4.5,4.5,4.5,5.5,17].forEach((w,i)=>ws.getColumn(i+1).width=w);
  for(let j=fixed.length+1;j<=n;j++) ws.getColumn(j).width=j<n?24:20;
  let r=3, pw=null, pm=null; const st=c.days[0]?new Date(D.startISO+'T00:00:00'):null;
  c.days.forEach(iso=>{
    const d=new Date(iso+'T00:00:00'), wk=Math.floor((d-st)/86400000/7)+1, note=D.noteOf(iso,c.dowGroup)||'';
    const shade=(wk%2===0)?'FBFAFF':null;
    [wk!==pw?wk:null, (d.getMonth()+1)!==pm?(d.getMonth()+1):null, d.getDate(), SYLX_WK[(d.getDay()+6)%7], note].forEach((v,i)=>{
      const x=ws.getCell(r,i+1); x.value=v; x.border=BOX; x.alignment={horizontal:'center',vertical:'middle',wrapText:i===4};
      x.font={name:SYLX_FONT,size:10,bold:i===2,color:{argb:(i===4&&note)?'FFC4566F':'FF2B2840'}};
      if(note&&i>=2) x.fill=fill(i===4?SYLX_HOL:'FFF6F8'); else if(shade) x.fill=fill(shade);
    });
    for(let j=fixed.length+1;j<=n;j++){ const x=ws.getCell(r,j); x.border=BOX; x.alignment={vertical:'middle',wrapText:true}; x.font={name:SYLX_FONT,size:10}; if(/방학|공휴일|삼일절|성탄|신정/.test(note)) x.fill=fill('FFF6F8'); else if(shade) x.fill=fill(shade); }
    ws.getRow(r).height=22; pw=wk; pm=d.getMonth()+1; r++;
  });
  ws.views=[{state:'frozen',xSplit:fixed.length,ySplit:2,showGridLines:false}];
}
function sylxChess(ws,c,D,fill,BOX){
  const bk=c.books, pick=a=>bk.filter(b=>b[0]===a).map(b=>b[1]);
  const chess=pick('CHESS'), speak=pick('말하기'), gram=pick('문법'), port=pick('쓰기');
  const bnum=chess.map(n=>(n.match(/Book (\d)/)||[])[1]).filter(Boolean);
  const spk=speak.length?((speak[0].match(/Speaking Tree (\w+)/)||[])[1]||''):'';
  ws.mergeCells('A1:E1'); const t=ws.getCell('A1'); t.value='CHESS Level('+c.dowLabel+'_'+(c.bu||'')+'부_'+c.level+')   ·   '+D.teacher+'   ·   '+c.cn;
  t.font={name:SYLX_FONT,size:12,bold:true,color:{argb:'FF'+SYLX_PRI}}; t.alignment={horizontal:'left',vertical:'middle'}; ws.getRow(1).height=26;
  ws.getColumn(1).width=18; ws.getColumn(2).width=30;
  const perWk={}; const st=new Date(D.startISO+'T00:00:00');
  c.days.forEach(iso=>{ const wk=Math.floor((new Date(iso+'T00:00:00')-st)/86400000/7)+1; (perWk[wk]=perWk[wk]||[]).push(iso); });
  const maxD=Math.max(1,...Object.values(perWk).map(a=>a.length)); for(let k=0;k<maxD;k++) ws.getColumn(3+k).width=28;
  const rows=[['CHESS '+c.level, bnum.length?'Book '+bnum.join('·'):'','CHESS']];
  if(speak.length) rows.push(['SPEAKING TREE',spk,'말하기']);
  rows.push(['CHESS+',gram[0]||'문법교재 없음','문법']);
  if(port.length) rows.push(['Writing Portfolio',port[0],'쓰기']);
  rows.push(['TEST','','시험']);
  let r=2;
  Object.keys(perWk).forEach(w=>{
    const dl=perWk[w]; ws.getCell(r,1).value='Week '+w;
    dl.forEach((iso,k)=>{ const d=new Date(iso+'T00:00:00'); ws.getCell(r,3+k).value=(d.getMonth()+1)+'월 '+d.getDate()+'일'; });
    for(let cc=1;cc<=2+maxD;cc++){ const x=ws.getCell(r,cc); x.fill=fill(SYLX_HEAD); x.font={name:SYLX_FONT,size:10,bold:true,color:{argb:'FF'+SYLX_PRI}}; x.alignment={horizontal:'center',vertical:'middle'}; x.border=BOX; }
    r++;
    dl.forEach((iso,k)=>{ const x=ws.getCell(r,3+k); x.value=['Mon','Tue','Wed','Thu','Fri'][(new Date(iso+'T00:00:00').getDay()+6)%7]; x.alignment={horizontal:'center'}; x.font={name:SYLX_FONT,size:9,color:{argb:'FF8B88A0'}}; });
    for(let cc=1;cc<=2+maxD;cc++) ws.getCell(r,cc).border=BOX; r++;
    rows.forEach(rw=>{
      const a=ws.getCell(r,1); a.value=rw[0]; a.fill=fill(SYLX_AREA[rw[2]]||'ECEAF3'); a.font={name:SYLX_FONT,size:10,bold:true,color:{argb:'FF2B2840'}}; a.alignment={horizontal:'center',vertical:'middle',wrapText:true};
      const b=ws.getCell(r,2); b.value=rw[1]; b.alignment={horizontal:'center',vertical:'middle',wrapText:true}; b.font={name:SYLX_FONT,size:9.5,color:{argb:'FF4B4668'}}; b.fill=fill('F7F6FB');
      dl.forEach((iso,k)=>{ const x=ws.getCell(r,3+k); x.alignment={vertical:'middle',wrapText:true,horizontal:'center'}; x.font={name:SYLX_FONT,size:10};
        const note=D.noteOf(iso,c.dowGroup); if(rw[0].indexOf('CHESS ')===0 && note){ x.value=note; x.fill=fill(SYLX_HOL); x.font={name:SYLX_FONT,size:10,color:{argb:'FFC4566F'},bold:true}; } });
      for(let cc=1;cc<=2+maxD;cc++) ws.getCell(r,cc).border=BOX; ws.getRow(r).height=24; r++;
    });
  });
  ws.views=[{state:'frozen',xSplit:2,ySplit:1,showGridLines:false}];
}

/* ── 올린 양식 읽기 ───────────────────────────────────────────── */
function sylxIso(y,m,d){ return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'); }
/* 시트 하나 → {track, cols:[{h1,h2}], days:[{d,v:[]}]} 또는 null(모양을 못 알아봄).
   startY/startM = 학기 시작 날짜 — 엑셀에는 '월·일'만 있어서 연도는 거기서부터 세어 나간다(12월 → 1월이면 다음 해). */
function sylxParseSheet(ws, startY, startM, skipOf){
  const T=(r,c)=>{ const v=ws.getCell(r,c); return String(v&&v.text!=null?v.text:'').replace(/\r/g,'').trim(); };
  const last=ws.rowCount;
  if(T(2,1)==='주' && T(2,5)==='학사일정'){
    const cols=[]; for(let c=6;c<=ws.columnCount;c++){ const t=T(2,c); if(!t) continue; const p=t.split('\n'); cols.push({c:c,h1:p[0].trim(),h2:(p[1]||'').trim()}); }
    const days=[]; let y=startY, pm=startM, m=startM;
    for(let r=3;r<=last;r++){
      const dd=parseInt(T(r,3),10); if(!dd) continue;
      const mm=parseInt(T(r,2),10); if(mm) m=mm;
      if(m<pm) y++; pm=m;
      const v=cols.map(cc=>T(r,cc.c));
      if(v.some(x=>x)) days.push({d:sylxIso(y,m,dd),v:v});
    }
    return {track:'ace', cols:cols.map(c=>({h1:c.h1,h2:c.h2})), days:days};
  }
  /* CHESS: 'Week N' 블록 */
  const labels=[], names={}, map={}; let y=startY, pm=startM;
  for(let r=2;r<=last;r++){
    if(!/^Week\s*\d+/i.test(T(r,1))) continue;
    const dates=[]; for(let c=3;c<=ws.columnCount;c++){ const m=T(r,c).match(/(\d+)\s*월\s*(\d+)\s*일/); if(m){ const mm=+m[1]; if(mm<pm) y++; pm=mm; dates.push({c:c,iso:sylxIso(y,mm,+m[2])}); } }
    for(let q=r+2; q<=last && !/^Week\s*\d+/i.test(T(q,1)); q++){
      const lab=T(q,1); if(!lab) continue;
      if(labels.indexOf(lab)<0) labels.push(lab);
      if(!names[lab]) names[lab]=T(q,2);
      dates.forEach(dt=>{ const v=T(q,dt.c); /* 양식이 미리 적어 둔 학사일정 글자는 진도가 아니다 */ if(v && !(skipOf && v===skipOf(dt.iso))){ (map[dt.iso]=map[dt.iso]||{})[lab]=v; } });
    }
  }
  if(!labels.length) return null;
  const days=Object.keys(map).sort().map(iso=>({d:iso, v:labels.map(l=>map[iso][l]||'')}));
  return {track:'chess', cols:labels.map(l=>({h1:l,h2:names[l]||''})), days:days};
}
