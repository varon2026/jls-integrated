/* 몰입교재 라인업 — 학사관리 › 실라버스 › 몰입시간표 › '교재 라인업' 화면.
   본사 '몰입교재 메뉴얼 2026.12' 엑셀의 목차·특징을 옮긴 것이고 표지는 img/immersion/*.webp (엑셀 안 그림을 잘라 씀).
   시간표 카드에는 표지를 넣지 않는다(운영자 요청: 시간표는 글자만). 화면 CSS 는 전부 im- 접두사. */

const IMM_LU={
 e:{"e1": ["1. 명사", "2. be동사", "3. 일반동사", "4. 과거시제"], "e2": ["1. be동사", "2. 기초 품사 (명사, 형용사, 부사)", "3. 일반동사", "4. 진행형"], "e2p": ["1. be동사", "2. 일반동사", "3. 진행형", "4. 유용한 문장의 형식 (3형식, 4형식, 형식 전환)"], "e3": ["1. 조동사", "2. 의문사가 들어있는 의문문", "3. 감탄문&명령문", "4. 접속사"], "e3p": ["1. 조동사", "2. 의문사가 들어있는 의문문", "3. 감탄문&명령문", "4. 접속사"], "e4": ["1. 문장을 구성하는 기본요소 (품사, 구와 절)", "2. 여러가지 의문문 (직접, 간접)", "3. 문장의 5가지 종류", "4. 접속사"], "e4p": ["1. 문장을 구성하는 기본요소 (품사, 구와 절)", "2. 문장의 5가지 종류", "3. 여러가지 의문문 (직접, 간접)", "4. 접속사"], "e5": ["1. 관계대명사", "2. 부정사", "3. 동명사와 분사", "4. 수동태"], "e5p": ["1. 관계대명사", "2. 부정사", "3. 동명사와 분사", "4. 수동태"]},
 hk:{"h1": {"b": ["Part 1 품사", "Point1 명사", "Point2 대명사", "Point3 동사", "Point4 형용사", "Point5 부사", "Point6 전치사", "Point7 접속사", "Point1-7 품사 Exercise", "Part 2 문장성분", "Point8 주어", "Point9 동사", "Point10 목적어", "Point11 보어", "Point12 수식어", "Point8-12 문장성분 Exercise", "Part 3 동사의 종류", "Point13 1형식 동사", "Point14 2형식 동사", "Point15 3형식 동사", "Point16 4형식 동사", "Point17 5형식 동사", "Point13-17 동사의 종류 Exercise", "Part 4 Review Test", "문장분석 Test", "내신기출문제 엿보기"], "i": ["Part 1 품사", "Point1 명사", "Point2 대명사", "Point3 동사", "Point4 형용사", "Point5 부사", "Point6 전치사", "Point7 접속사", "Point1-7 품사 Exercise", "Part 2 문장성분", "Point8 주어", "Point9 동사", "Point10 목적어", "Point11 보어", "Point12 수식어", "Point8-12 문장성분 Exercise", "Part 3 동사의 종류", "Point13 1형식 동사", "Point14 2형식 동사", "Point15 3형식 동사", "Point16 4형식 동사", "Point17 5형식 동사", "Point13-17 동사의 종류 Exercise", "Part 4 Review Test", "문장분석 Test", "내신기출문제 엿보기"]}, "h2": {"b": ["Part 1 문장성분", "Ch1 문장성분의 이해", "Point1 주어", "Point2 동사", "Point3 목적어", "Point4 보어", "Point1-4 문장성분 Exercise", "Part 2 구", "Ch 2 명사구", "Point5 to부정사구를 주어로 사용하기", "Point6 to부정사구를 목적어로 사용하기", "Point7 to부정사구를 주격보어로 사용하기", "Point8 동명사구를 주어로 사용하기", "Point9 동명사구를 목적어로 사용하기", "Point10 동명사구를 주격보어로 사용하기", "Ch 3 형용사구", "Point11 to부정사구를 형용사구로 사용하기", "Point12 전치사구를 형용사구로 사용하기", "Ch 4 부사구", "Point13 전치사구를 부사구로 사용하기", "Point14 to부정사구를 부사구로 사용하기 (1)", "Point15 to부정사구를 부사구로 사용하기 (2)", "Point5-15 구 Exercise", "Part 3 절", "Ch 5 명사절", "Point16 that절을 주어로 사용하기", "Point17 that절을 목적어로 사용하기", "Point18 that절을 보어로 사용하기", "Ch 6 형용사절", "Point19 ‘who/which + 동사~’를 ‘형용사절’로 사용하기", "Point20 ‘who(m)/which + 주어 + 동사~’를 ‘형용사절’로 사용하기", "Ch 7 부사절", "Point21 '시간' 종속접속사를 이용한 '부사절'이해하기", "Point22 '이유' 종속접속사를 이용한 '부사절'이해하기", "Point23 ‘조건' 종속접속사를 이용한 '부사절'이해하기", "Point24 ‘양보' 종속접속사를 이용한 '부사절'이해하기", "Point16~24 절 Exercise"], "i": ["Part 1 문장성분", "Ch1 문장성분의 이해", "Point1 주어", "Point2 동사", "Point3 목적어", "Point4 보어", "Point1-4 문장성분 Exercise", "Part 2 구", "Ch 2 명사구", "Point5 to부정사구를 명사(주어, 목적어, 보어)로 사용하기", "Point6 동명사구를 명사(주어, 목적어, 보어)로 사용하기", "Ch 3 형용사구", "Point7 to부정사구를 형용사구로 사용하기", "Point8 전치사구를 형용사구로 사용하기", "Point9 현재분사구를 형용사구로 사용하기", "Point10 과거분사구를 형용사구로 사용하기", "Ch 4 부사구", "Point11 전치사구를 부사구로 사용하기", "Point12 to부정사구를 부사구로 사용하기", "Point5-12 구 Exercise", "Part 3 절", "Ch 5 명사절", "Point13 that절을 명사절로 사용하기", "Point14 if/whether절을 명사절로 사용하기", "Point15 what절을 명사절로 사용하기", "Point16 의문사절을 명사절로 사용하기", "Ch 6 형용사절", "Point17 ‘who/which/that+동사~’를 형용사절로 사용하기", "Point18 ‘who(m)/which/that+주어+동사~’를 형용사절로 사용하기", "Point19 ‘whose+명사+동사~’를 형용사절로 사용하기", "Point20 ‘where/when+완전한 문장’을 형용사절로 사용하기", "Point21 ‘why/how+완전한 문장’을 형용사절로 사용하기", "Point22 생략된 부분 파악하여 해석하기", "Ch 7 부사절", "Point23 '시간' 종속접속사를 이용한 부사절 이해하기", "Point24 '이유, 조건, 양보' 종속접속사를 이용한 부사절 이해하기", "Point13~24 절 Exercise"]}, "h3": {"b": ["Part 1 구와 절", "Ch1 구와 절", "Point1 명사구와 명사절", "Point2 형용사구와 형용사절", "Point3 부사구와 부사절", "Review Test", "Part 2 문장의 5가지 형식", "Ch 2 1형식", "Point4 주어 + 동사", "Point5 주어 + 동사 + 수식어(부사)", "Point6 주어 + 동사 + 수식어(부사구)", "Point7 주어 + 동사 + 수식어(부사절)", "Review Test", "Ch 3 2형식", "Point8 주어 + 동사 + 주격보어(명사/형용사)", "Point9 주어 + 감각동사 + 주격보어(형용사)", "Point10 주어 + 동사 + 주격보어(명사구)", "Point11 주어 + 동사 + 주격보어(명사절)", "Review Test", "Ch 4 3형식", "Point12 주어 + 동사 + 목적어(명사)", "Point13 주어 + 동사 + 목적어(명사구)", "Point14 주어 + 동사 + 목적어(명사절)", "Review Test", "Ch 5 4형식", "Point15 주어 + 간목 + 직목 (1)", "Point16 주어 + 간목 + 직목 (2)", "Point17 3형식: 주어 + 동사 + 목적어 + 수식어(전치사구)", "Review Test", "Ch 6 5형식", "Point18 주어 + 동사 + 목적어 + 목적격보어(명사/형용사)", "Point19 주어 + 동사 + 목적어 + 목적격보어(to부정사)", "Point20 주어 + 동사 + 목적어 + 목적격보어(원형부정사)", "Review Test", "Part 3 문장의 5가지 형식 Review", "Ch 7 한번에 정리하는 문장의 5가지 형식", "Ch 8 Review Test"], "i": ["Part 1 구와 절", "Ch1 구와 절", "Point1 명사구와 명사절", "Point2 형용사구와 형용사절", "부사구와 부사절은 Ch2에서 다룸", "Part 2 문장의 5가지 형식", "Ch 2 1형식", "Point3 주어 + 동사", "Point4 주어 + 동사 + 수식어(부사)", "Point5 주어 + 동사 + 수식어(부사구)", "Point6 주어 + 동사 + 수식어(부사절)", "Review Test", "Ch 3 2형식", "Point7 주어 + 동사 + 주격보어(명사/형용사)", "Point8 주어 + 감각동사 + 주격보어(형용사)", "Point9 주어 + 동사 + 주격보어(명사구)", "Point10 주어 + 동사 + 주격보어(명사절)", "Review Test", "Ch 4 3형식", "Point11 주어 + 동사 + 목적어(명사)", "Point12 주어 + 동사 + 목적어(명사구)", "Point13 주어 + 동사 + 목적어(명사절)", "Review Test", "Ch 5 4형식", "Point14 주어 + 간목 + 직목(명사)", "Point15 주어 + 간목 + 직목(명사절)", "Point16 3형식: 주어 + 동사 + 목적어 + 수식어(전치사구)", "Review Test", "Ch 6 5형식", "Point17 주어 + 동사 + 목적어 + 목적격보어(명사/형용사)", "Point18 주어 + 동사 + 목적어 + 목적격보어(to부정사)", "Point19 주어 + 사역동사 + 목적어 + 목적격보어", "Point20 주어 + 지각동사 + 목적어 + 목적격보어", "Review Test", "Part 3 문장의 5가지 형식 Review", "Ch 7 한번에 정리하는 문장의 5가지 형식", "Ch 8 Review Test"]}, "h4": {"b": ["Ch1 품사", "Point1 명사", "Point2 대명사", "Point3 동사", "Point4 형용사", "Point5 부사", "Point6 전치사", "Point7 접속사", "Ch2 문장성분", "Point8 주어", "Point9 동사", "Point10 목적어", "Point11 보어", "Point12 수식어", "Ch3 문장의 형식", "Point13 1형식", "Point14 2형식", "Point15 3형식", "Point16 4형식", "Point17 5형식", "Ch4 문장의 형식 정리 및 테스트"], "i": ["Ch1 품사", "Point1 명사", "Point2 동사", "Point3 형용사", "Point4 부사", "Point5 전치사", "Point6 접속사", "Ch2 문장성분", "Point7 주어", "Point8 동사", "Point9 목적어", "Point10 보어", "Point11 수식어", "Ch3 문장의 형식", "인", "Point13 2형식", "Point14 3형식", "Point15 4형식", "Point16 5형식", "Ch4 문장의 형식 정리 및 테스트"]}},
 lv:[['DSB','e1','E 1'],['DSC','e2','E 2'],['DSD','e2p','E 2+'],['LSA','e3','E 3'],['LSB','e3p','E 3+'],['LSC','e4','E 4'],['LSD','e4p','E 4+'],['MSA','e5','E 5'],['MSB','e5p','E 5+']],
 hs:[['h1','품사와 문장 성분','겨울'],['h2','구와 절','여름'],['h3','문장의 5가지 형식','겨울'],['h4','영어 문장 구조 종합','여름']],
 gj:{g1:{n:'구문 돼지 1',s:'구/절의 범위',d:'구와 절의 형태 및 범위를 파악하고, 길어진 문장을 의미 단위로 나누어 읽는 능력을 기른다.',u:['Unit 1. 명사와 명사구','Unit 2. 명사절','Unit 3. 형용사와 형용사구','Unit 4. 형용사절','Unit 5. 부사와 부사구','Unit 6. 부사절','Unit 7. 부사절의 축약형, 분사구문','Unit 8. 구조 정밀 점검']},
     g2:{n:'구문 돼지 2',s:'문장 성분',d:'주어, 동사, 목적어, 보어, 수식어의 역할을 이해하고 문장의 핵심 골격과 부가 정보를 구분한다.',u:['Unit 1. 주어, 문장의 출발점','Unit 2. 동사, 문장의 심장','Unit 3. 목적어, 문장의 종착지','Unit 4. 보어, 의미의 완성','Unit 5. 수식어, 문장의 살','Unit 6. 실전 완성, 구문 분석 종합 훈련']}}
};
const IMM_LU_E={p:'핵심 문법을 활용하여 간단한 영작을 할 수 있게 한다.',c:'핵심 문법 설명 / 개념 확인 문제 / 영작 문제',z:'답지'};
const IMM_LU_PLUS=['E3+, E4+, E5+ 는 E3, E4, E5 와 개념 설명이 같고 예문·문제만 다릅니다.','[With Challengers!] 파트가 있어 E3/4/5 보다 심화된 내용이 유닛마다 2쪽 더 있습니다.'];
const IMM_LU_SUMMER='문항 수를 줄인 Summer ver. 있음 — 표지에 Summer ver. 표기, 유닛 끝 Writing 2쪽 → 1쪽, [With Challengers!] 문항 수 축소.';
const IMM_LU_HK={t:'중등 한끝영 시리즈',lv:'중등 (Basic: 중1~중2 / Intermediate: 중2~중3)',p:'영어 문장 구조를 이해하여 독해를 명확하게 하고, 간단한 영작으로 문장 구조를 정확히 이해했는지 확인한다.',c:'대표 예문을 통한 문장 구조 이해 / 문장 구조를 파악하여 독해 / 영작 / 파트별 Review test',who:['개별 문법은 배웠지만 독해에 적용하기 어려운 학생','품사·문장성분·구와 절·5형식 등 핵심 개념이 정리되지 않은 학생','본격적인 구문 학습 전에 문장 구조 기본기를 다지려는 학생'],df:'Basic 과 Intermediate 는 목차가 같거나 비슷하지만 문장 난이도와 다루는 범위의 깊이가 다릅니다. 예) 3형식 목적어 — Basic: 명사·to부정사·동명사·that절 / Intermediate: + whether절·what절·의문사절',note:'교재 매 쪽 위에 Day 시수가 적혀 있어 몰입수업 진도·속도 참고용으로 쓰세요. 2년 주기로 순환합니다.'};
const IMM_LU_GJ={lv:'고2 학평 수준',p:'문장의 길이와 구조에 압도되지 않고, 정확한 문장 구조 이해로 정확하게 독해한다.',c:'개념 설명 + 개념 확인 예제로 단원마다 약 10문장을 제대로 분석',who:['단어 뜻은 알아도 문장 전체 의미를 못 잡는 학생','문장이 길면 주어·동사·수식 관계를 놓치는 학생','수능 독해의 기초를 체계적으로 다지려는 학생']};

/* ── 화면 ─────────────────────────────────────────────────── */
function immLuCss(){
  if(document.getElementById('im-lu-css')) return;
  const s=document.createElement('style'); s.id='im-lu-css';
  s.textContent=`
.im .im-lu{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start}
@media(max-width:1100px){.im .im-lu{grid-template-columns:1fr}}
.im .im-lc{background:#fff;border:1px solid #ece8f6;border-radius:14px;padding:18px 20px;margin-bottom:14px}
.im .im-lc h3{margin:0 0 3px;font-size:17px;color:#2f3138}
.im .im-lc>p{margin:0 0 14px;font-size:12.5px;color:#7a7691}
.im .im-lad{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:8px;text-align:center}
.im .im-lv{font-size:12px;font-weight:800;padding:5px 0;border-radius:8px;background:#fde9dd;color:#b4592f}
.im .im-cv{display:block;width:100%;max-width:96px;margin:8px auto 0;border-radius:6px;box-shadow:0 1px 4px rgba(60,40,90,.18);cursor:pointer;transition:transform .12s}
.im .im-cv:hover{transform:translateY(-2px)}
.im .im-cv.im-sel{outline:3px solid #b9a6f0;outline-offset:2px}
.im .im-cn{font-weight:800;font-size:13px;margin-top:7px;color:#2f3138}
.im .im-s4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.im .im-sb{background:#faf8fe;border-radius:12px;padding:12px 8px;text-align:center}
.im .im-st{font-size:13px;font-weight:800;margin-bottom:8px;color:#2f3138}
.im .im-sea{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:99px;margin-left:4px}
.im .im-sea.w{background:#dfeafb;color:#2b64b0}.im .im-sea.s{background:#fff0c9;color:#9a6b00}
.im .im-pr{display:flex;gap:8px;justify-content:center}
.im .im-pr>div{flex:1;max-width:84px;text-align:center;font-size:11.5px;color:#6b6385}
.im .im-pr .im-cv{margin-top:0;margin-bottom:5px}
.im .im-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.im .im-pg{display:flex;gap:16px}
.im .im-pg>div{text-align:center;font-size:12.5px;color:#2f3138;font-weight:700;width:96px}
.im .im-pg .im-cv{margin:0 auto 6px}
.im .im-pg small{display:block;font-weight:400;color:#7a7691}
.im .im-dp{position:sticky;top:10px;background:#faf8fe;border:1px solid #e4dcf8;border-radius:14px;padding:18px;max-height:calc(100vh - 40px);overflow:auto}
.im .im-dp .im-dc{display:block;width:150px;margin:0 auto 12px;border-radius:8px;box-shadow:0 2px 8px rgba(60,40,90,.22)}
.im .im-dp h4{margin:0 0 4px;font-size:18px;text-align:center;color:#2f3138}
.im .im-dp .im-ch{text-align:center;margin-bottom:12px}
.im .im-dp .im-ch span{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:99px;background:#fde9dd;color:#b4592f;margin:0 2px}
.im .im-dp h5{margin:14px 0 5px;font-size:12px;color:#7a7691;font-weight:800}
.im .im-dp p,.im .im-dp li{font-size:13px;line-height:1.55;color:#2f3138;margin:0}
.im .im-dp ul{margin:0;padding-left:18px}
.im .im-dp .im-pt{font-weight:800;margin-top:6px;list-style:none;margin-left:-18px;color:#5b3fc4}
.im .im-dp .im-cp2{font-weight:700;list-style:none;margin-left:-18px}
.im .im-dh{text-align:center;color:#8a86a0;font-size:13px;padding:30px 6px}
.im .im-sw{display:flex;gap:4px;margin-bottom:10px}
.im .im-sw b{flex:1;text-align:center;padding:5px 0;border-radius:8px;font-size:12px;background:#efebff;color:#6b6385;cursor:pointer}
.im .im-sw b.im-on{background:#fff;color:#2f3138;box-shadow:0 1px 2px rgba(0,0,0,.12)}
`;
  document.head.appendChild(s);
}
function immLuImg(k,cls){ return `<img class="im-cv ${cls||''} ${IMM.lu===k?'im-sel':''}" src="img/immersion/${k}.webp" alt="" onclick="immLuPick('${k}')">`; }
function immLuPick(k){ IMM.lu=(IMM.lu===k?null:k); sylPaint(); }
function immLuBase(){
  /* 루트(통합관리) 화면은 inwon-app/ 폴더 밖이라 표지 경로 앞에 붙일 폴더가 다르다 */
  return (typeof location!=='undefined' && /\/inwon-app\//.test(location.pathname))?'':'inwon-app/';
}
function immLuDetail(){
  const k=IMM.lu, E=immEsc;
  if(!k) return '<div class="im-dh">표지를 누르면 교재 목적·목차·구성이 여기에 나와요.</div>';
  const cover=`<img class="im-dc" src="${immLuBase()}img/immersion/${k}.webp" alt="">`;
  const lis=a=>'<ul>'+a.map(x=>{ const c=/^Part\s/.test(x)?'im-pt':/^Ch\s?\d/.test(x)?'im-cp2':''; return `<li${c?` class="${c}"`:''}>${E(x)}</li>`; }).join('')+'</ul>';
  if(/^e\d/.test(k)){
    const L=IMM_LU.lv.filter(x=>x[1]===k)[0], plus=/p$/.test(k);
    let h=cover+`<h4>${E(L[2])}</h4><div class="im-ch"><span>${E(L[0])} 추천</span></div>`;
    h+=`<h5>교재 목적</h5><p>${E(IMM_LU_E.p)}</p><h5>목차</h5>${lis(IMM_LU.e[k])}<h5>구성</h5><p>${E(IMM_LU_E.c)}</p><h5>제공 자료</h5><p>${E(IMM_LU_E.z)}</p>`;
    if(plus) h+=`<h5>E3+·E4+·E5+ 특징</h5>${lis(IMM_LU_PLUS)}`;
    if(/^e(3|4|5)/.test(k)) h+=`<h5>Summer ver.</h5><p>${E(IMM_LU_SUMMER)}</p>`;
    return h;
  }
  if(k==='sw1'||k==='sw2') return cover+`<h4>Sight Words Readers ${k==='sw1'?1:2}</h4><div class="im-ch"><span>저학년</span></div><p style="text-align:center;color:#7a7691">DSA 이하 저학년 몰입교재예요. 목차 자료는 아직 없어요.</p>`;
  if(k[0]==='h'){
    const n=k[1], isB=k[2]==='b', S=IMM_LU.hs[n-1], H=IMM_LU_HK;
    let h=cover+`<h4>한끝영 ${E(S[1])}</h4><div class="im-ch"><span>${isB?'Basic':'Intermediate'}</span><span style="background:${S[2]==='겨울'?'#dfeafb':'#fff0c9'};color:${S[2]==='겨울'?'#2b64b0':'#9a6b00'}">${E(S[2])}</span></div>`;
    h+=`<h5>수준·대상</h5><p>${E(H.lv)}</p><h5>학습 목표</h5><p>${E(H.p)}</p><h5>교재 구성</h5><p>${E(H.c)}</p>`;
    h+=`<h5>목차 (${isB?'Basic':'Intermediate'})</h5>${lis(IMM_LU.hk['h'+n][isB?'b':'i'])}`;
    h+=`<h5>학습 대상</h5>${lis(H.who)}<h5>Basic / Intermediate 차이</h5><p>${E(H.df)}</p><h5>참고</h5><p>${E(H.note)}</p>`;
    return h;
  }
  const g=IMM_LU.gj[k], G=IMM_LU_GJ;
  return cover+`<h4>${E(g.n)}</h4><div class="im-ch"><span>${E(g.s)}</span></div><h5>수준</h5><p>${E(G.lv)}</p><h5>학습 목표</h5><p>${E(G.p)}</p><h5>이 책의 목적</h5><p>${E(g.d)}</p><h5>목차</h5>${lis(g.u)}<h5>구성</h5><p>${E(G.c)}</p><h5>학습 대상</h5>${lis(G.who)}`;
}
function immLineup(){
  immLuCss();
  const B=immLuBase(), img=(k,c)=>immLuImg(k,c).replace('src="img/','src="'+B+'img/');
  let m='<div class="im-lc"><h3>레벨별 추천 몰입교재</h3><p>CHESS 레벨 → 초등 E 시리즈 · 표지를 누르면 오른쪽에 자세한 내용이 나와요</p><div class="im-lad">';
  IMM_LU.lv.forEach(x=>{ m+=`<div><div class="im-lv">${x[0]}</div>${img(x[1])}<div class="im-cn">${x[2]}</div></div>`; });
  m+='</div></div>';
  m+='<div class="im-lc"><h3>중등 한끝영 <small style="font-size:12.5px;font-weight:400;color:#7a7691">2년 주기 순환 · Basic 중1~중2 / Intermediate 중2~중3</small></h3><p>학기에 맞춰 하나씩 써요</p><div class="im-s4">';
  IMM_LU.hs.forEach((s,i)=>{ m+=`<div class="im-sb"><div class="im-st">${immEsc(s[1])}<span class="im-sea ${s[2]==='겨울'?'w':'s'}">${s[2]}</span></div><div class="im-pr"><div>${img('h'+(i+1)+'b')}Basic</div><div>${img('h'+(i+1)+'i')}Intermediate</div></div></div>`; });
  m+='</div></div>';
  m+=`<div class="im-two"><div class="im-lc"><h3>저학년</h3><div class="im-pg"><div>${img('sw1')}Sight Words<br>Readers 1</div><div>${img('sw2')}Sight Words<br>Readers 2</div></div></div>`;
  m+=`<div class="im-lc"><h3>수능 돼지</h3><div class="im-pg"><div>${img('g1')}구문 돼지 1<small>구/절의 범위</small></div><div>${img('g2')}구문 돼지 2<small>문장 성분</small></div></div></div></div>`;
  return `<div class="im-lu"><div>${m}</div><div class="im-dp">${immLuDetail()}</div></div>`;
}
