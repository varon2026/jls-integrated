const CHESS_CONFIG = {
  /* I1은 탕정분원 신규 CHESS에서만 고를 수 있다(다른 분원 드롭다운엔 아예 안 뜸) —
     그래도 여기 새 키로만 추가하는 거라 다른 분원 D1~L4 설정은 한 글자도 안 바뀐다. */
  I1: { type: "I_BASIC", speakingMode: "D1", hasGrammar: false, hasWriting: false, hasSpeaking: true },
  D1: { type: "D_BASIC", speakingMode: "D1", hasGrammar: false, hasWriting: false, hasSpeaking: true },
  D2: { type: "D_BASIC", speakingMode: "D2", hasGrammar: false, hasWriting: false, hasSpeaking: true },
  D3: { type: "D_GRAMMAR", speakingMode: "GENERAL", hasGrammar: true, hasWriting: false, hasSpeaking: true },
  D4: { type: "D_GRAMMAR", speakingMode: "GENERAL", hasGrammar: true, hasWriting: false, hasSpeaking: true },
  L1: { type: "L_SUMMARY", speakingMode: "GENERAL", hasGrammar: true, hasWriting: true, hasSpeaking: true },
  L2: { type: "L_SUMMARY", speakingMode: "GENERAL", hasGrammar: true, hasWriting: true, hasSpeaking: true },
  L3: { type: "L_PARAGRAPH", speakingMode: "GENERAL", hasGrammar: true, hasWriting: true, hasSpeaking: true },
  L4: { type: "L_PARAGRAPH", speakingMode: "GENERAL", hasGrammar: true, hasWriting: true, hasSpeaking: true }
};

const CHESS_LEVEL_RULES = {
  D1: [
    { min: 30, max: 55, level: "IS" },
    { min: 56, max: 85, level: "DSA" },
    { min: 86, max: 95, level: "DSB" },
    { min: 96, max: 100, level: "interview" }
  ],
  D2: [
    { min: 30, max: 35, level: "IS" },
    { min: 36, max: 60, level: "DSA" },
    { min: 61, max: 85, level: "DSB" },
    { min: 86, max: 95, level: "DSC" },
    { min: 96, max: 100, level: "interview" }
  ],
  D3: [
    { min: 30, max: 35, level: "DSB" },
    { min: 36, max: 55, level: "DSC" },
    { min: 56, max: 75, level: "DSD" },
    { min: 76, max: 100, level: "interview" }
  ],
  D4: [
    { min: 30, max: 50, level: "DSC" },
    { min: 51, max: 70, level: "DSD" },
    { min: 71, max: 90, level: "LSA" },
    { min: 91, max: 100, level: "interview" }
  ],
  L1: [
    { min: 25, max: 30, level: "DSD" },
    { min: 31, max: 60, level: "LSA" },
    { min: 61, max: 90, level: "LSB" },
    { min: 91, max: 100, level: "interview" }
  ],
  L2: [
    { min: 30, max: 40, level: "LSA" },
    { min: 41, max: 65, level: "LSB" },
    { min: 66, max: 85, level: "LSC" },
    { min: 86, max: 100, level: "interview" }
  ],
  L3: [
    { min: 30, max: 40, level: "LSB" },
    { min: 41, max: 65, level: "LSC" },
    { min: 66, max: 85, level: "LSD" },
    { min: 86, max: 100, level: "interview" }
  ],
  L4: [
    { min: 30, max: 45, level: "LSC" },
    { min: 46, max: 75, level: "LSD" },
    { min: 76, max: 85, level: "MSA" },
    { min: 86, max: 100, level: "interview" }
  ]
};

const CHESS_ANSWER_KEY = {
  D1: ["bl","fr","o","u","3","2","3","1","3","2","1","3","1","1","oy","ow","2","2","4","3","2","3","3","5","2","2","1","2","3","2","3","4","6"],
  D2: ["i,e","3","3","oi","ea","1","3","2","1","3","2","1","1","1","2","2","2","3","2","1","2","1","1","3","1","1","1","2","1","1","3","2","1"],
  D3: ["1","2","3","3","2","4","2","1","1","4","1","3","3","1","4","3","1","3","2","3","4","2","1","4","2","2","1","3","3","2","4","a little","many"],
  D4: ["3","3","3","4","2","4","4","2","1","2","2","4","4","4","3","3","3","2","4","4","3","3","1","3","2","1","2","2","4","4","3","4","4"],

  L1: ["2","3","1","1","2","4","1","4","2","3","3","1","3","4","3","1","3","4","1","1","2","2","4","2","2","1","4","3","1","4","1","2","4"],
  L2: ["3","3","1","1","4","1","2","3","2","3","1","4","3","3","1","1","2","1","2","2","1","3","4","3","4","1","4","3","2","1","2","3","4"],
  L3: ["3","4","3","1","2","2","4","2","1","2","1","3","4","2","3","2","3","4","1","4","1","3","4","3","2","1","3","2","2","2","1","4","2"],
  L4: ["2","4","3","4","2","2","2","1","2","4","3","2","1","3","3","3","4","1","1","3","3","2","3","2","3","1","4","4","2","4","3","1","2"]
};

/* 정답으로 같이 인정하는 다른 표기. D1 1·2번은 시험지가 "__ __ ack / __ __ og"에서 빈칸(bl, fr)만
   채우라는 문제인데 정답표에 단어 전체(black, frog)가 적혀 있어서, 시험지대로 bl·fr을 입력하면
   틀렸다고 나왔다. 정답은 bl·fr로 바로잡고, 단어 전체를 입력해 온 것도 예전처럼 맞게 인정한다.
   { 시험: { 문항인덱스(0부터): [인정할 다른 답] } } */
const CHESS_ANSWER_ALT = {
  D1: { 0: ["black"], 1: ["frog"] }
};
function chessAltFor(examName, idx) {
  const m = CHESS_ANSWER_ALT[String(examName || "").toUpperCase()];
  const alts = (m && m[idx]) || [];
  /* 탕정분원 새 시험지의 주관식 칸은 "1"이라고만 써도 정답 처리 — chessIsSubjV2/isChessV2는
     아래쪽에 있지만 함수 선언이라 호이스팅돼서 여기서 먼저 불러도 된다. */
  if ((String(examName || "").toUpperCase() === "I1" || isChessV2()) && chessIsSubjV2(examName, idx)) {
    return [...alts, "1"];
  }
  return alts;
}
function chessAnswerMatches(user, correct, alts) {
  const u = normalizeChessAnswer(user);
  return u === normalizeChessAnswer(correct) || (alts || []).some(a => u === normalizeChessAnswer(a));
}

/* ============================================================================
   CHESS 신규 시험지(I1 신설 + D1~L4 정답 전면 교체) — 탕정분원(아산탕정분원, br_22jcktj) 전용.
   다른 분원은 이 블록을 아예 안 타고 위의 CHESS_ANSWER_KEY·CHESS_LEVEL_RULES·CHESS_CONFIG를
   그대로 쓴다 — 그래서 다른 분원 D1~L4는 한 줄도 안 바뀐다.
   브랜치 판정은 leveltest/integration.js가 셋업하는 window.__LT_ENTRY.branch(쿼리 ?branch=)를 본다.
   ============================================================================ */
/* 새 시험지를 쓰는 분원 목록 — 탕정에 이어 운정1·운정2(2026-12-07)·남동탄·서수원·수원(2026-12-10)도 같은 걸로 쓴다(운영자 요청).
   분원을 더 늘릴 땐 여기에만 추가하면 chess.js·common.js 세 곳이 같이 따라간다.
   예전엔 탕정 id가 chess.js·common.js 에 따로 박혀 있어 한쪽만 고치면 시험지와 표지가 어긋났다. */
const NEW_TEST_BRANCH_IDS = ["br_22jcktj", "br_unjeong1", "br_unjeong2", "br_namdt", "br_seosuwon", "br_suwon", "br_jangan"];
/* ?paper=v1 로 열면 새 시험지 분원이어도 예전 시험지로 채점한다 — 분원이 실수로 예전 시험지로 시험을 본 학생 한 명만(app.js LT_OLD_PAPER_RIDS). */
function isNewTestBranch(id) { if (window.__LT_ENTRY && window.__LT_ENTRY.paper === 'v1') return false; return NEW_TEST_BRANCH_IDS.indexOf(id) >= 0; }
function isChessV2() {
  try {
    /* 저장된 성적표를 나중에 열람할 때(?view=)는 "지금 보는 사람이 어느 분원이냐"가 아니라
       "그 성적표가 채점될 때 어느 버전으로 채점됐냐"가 맞아야 한다 — 안 그러면 과거에
       v1으로 본 시험이 나중에 분원 설정이 바뀌거나 다른 맥락에서 열람될 때 v2 정답/레벨표로
       잘못 다시 그려질 수 있다("과거 응시자 성적표는 절대 바뀌면 안 됩니다"). 그래서
       채점이 끝나 dataVersion이 찍힌 뒤에는 그 값을 우선한다 — 응시 중(아직 안 채점)에는
       현재 분원(window.__LT_ENTRY.branch)으로 판단한다. */
    if (LAST_CHESS_SESSION && LAST_CHESS_SESSION.dataVersion) {
      return LAST_CHESS_SESSION.dataVersion === "v2";
    }
    return !!(window.__LT_ENTRY && isNewTestBranch(window.__LT_ENTRY.branch));
  } catch (e) {
    return false;
  }
}
/* CHESS_ANSWER_KEY 등 "분원 공용" 테이블을 조회할 때 쓰는 실제 키.
   I1은 완전 신규라 겹칠 게 없어서 그대로 "I1"을 쓰고, D1~L4는 탕정분원일 때만
   "D1__V2" 같은 별도 키로 돌려서 기존 D1~L4(다른 분원용) 데이터는 그대로 둔다. */
function chessDataKey(examName) {
  const k = String(examName || "").toUpperCase();
  if (k === "I1") return "I1";
  return isChessV2() ? (k + "__V2") : k;
}

/* 새 정답 — CHESS Placement Test 2026 개편안 원본 PDF/해설지에서 추출, 목업(chess-pt-mockup)에서
   실제 데이터로 검증 완료. 순서: I1 → D1 → D2 → D3 → D4 → L1 → L2 → L3 → L4, 전부 33문항. */
const CHESS_ANSWER_KEY_I1 = ["2","1","3","a","u","i,e","2","3","cr","bl","3","3","2","4","2","2","3","3","4","4","1","4","2","2","3","4","1","2","4","1","1","1","3"];
const CHESS_ANSWER_KEY_V2 = {
  D1: ["1","4","1","3","3","4","1","2","3","1","2","2","2","3","1","1","1","2","4","3","2","3","4","2","4","1","3","2","3","4","1","4","3"],
  D2: ["i,e","2","1","1","3","4","3","2","1","3","2","4","3","1","2","3","1","1","2","3","4","1","2","3","2","1","4","2","1","2","1","3","4"],
  D3: ["1","2","3","3","4","2","2","1","2","4","3","1","3","4","4","2","3","2","3","4","2","1","4","2","2","1","1","3","3","2","4","are","was"],
  D4: ["3","3","3","4","2","4","2","1","2","3","1","3","4","2","2","3","2","4","4","3","3","1","3","2","2","4","3","4","4","3","4","4","I have a science test tomorrow."],
  L1: ["4","3","1","2","4","1","3","4","3","2","4","1","3","2","4","1","3","2","4","2","3","1","2","4","1","3","4","2","3","1","4","2","3"],
  L2: ["2","1","3","2","4","1","2","3","4","3","1","2","1","2","4","3","3","1","4","3","4","2","1","3","2","1","4","2","3","2","4","1","3"],
  L3: ["2","4","3","2","4","1","3","1","4","2","3","4","3","2","1","4","3","2","3","1","4","2","1","3","2","3","4","2","3","1","1","4","2"],
  L4: ["2","4","3","2","4","1","3","3","1","4","1","4","2","1","3","4","2","2","4","4","3","2","3","1","2","1","4","2","3","1","2","3","4"]
};
Object.keys(CHESS_ANSWER_KEY_V2).forEach(k => { CHESS_ANSWER_KEY_V2[k + "__V2"] = CHESS_ANSWER_KEY_V2[k]; delete CHESS_ANSWER_KEY_V2[k]; });

/* 주관식(서술형 단답) 문항 — 정답을 그대로 적어도 되지만, 채점하는 사람이 그냥 "1"이라고만
   적어도 정답 처리한다(운영자 요청). 목업에서 노란 테두리로 강조해서 보여주기로 한 칸들
   그대로(0부터 세는 인덱스). D1·L1~L4는 주관식 문항이 없다. */
const CHESS_SUBJ_V2 = { D2: [0], D3: [31, 32], D4: [32], I1: [3, 4, 5, 8, 9] };
function chessIsSubjV2(examName, idx) {
  const t = String(examName || "").toUpperCase();
  return (CHESS_SUBJ_V2[t] || []).includes(idx);
}

/* 문항별 [영역, 기능영역, 세부 유형] — 새 시험지(v2) D1~L4, 33문항씩(0부터 세는 인덱스).
   2026-12-17 김유정비엠님 'CHESS_채점규칙_v1.xlsx'(지필정답 시트, 레벨 반영=Y 줄)에서 그대로 옮겼다.
   정답은 위 CHESS_ANSWER_KEY_V2 와 한 문항도 안 다른 것을 대조해서 확인했다(같은 시험지).
   예전엔 CHESS 에 문항 유형이 없어서 '어느 유형을 틀렸나(취약점)'를 ACE 처럼 보여줄 수 없었다.
   채점·점수·레벨에는 안 쓴다 — 취약점 표시용 데이터일 뿐이다.
   I1 은 원본에 없어서 비어 있다(chessQType 이 null). 서술형 문법 G1~G10 은 CHESS_GRAMMAR_LABELS 쪽. */
const CHESS_QTYPE_V2 = {"D1":[["Phonics","음운 및 단어 인지","자음군 구분"],["Phonics","음운 및 단어 인지","자음군 구분"],["Phonics","음운 및 단어 인지","자음군 구분"],["Phonics","음운 및 단어 인지","자음군 구분"],["Phonics","음운 및 단어 인지","단모음 구분"],["Phonics","음운 및 단어 인지","단모음 구분"],["Phonics","음운 및 단어 인지","모음 구분"],["Phonics","음운 및 단어 인지","이중모음"],["Phonics","음운 및 단어 인지","철자–소리 패턴"],["Phonics","음운 및 단어 인지","이중모음 인식"],["Phonics","음운 및 단어 인지","모음 구분"],["Phonics","음운 및 단어 인지","말음(종성 자음) 구분"],["Phonics","철자·소리 패턴 인식","이중모음 구분"],["Phonics","철자·소리 패턴 인식","이중모음 구분"],["Phonics","철자·소리 패턴 인식","말음(종성 자음) 구분"],["Phonics","철자·소리 패턴 인식","단모음"],["Voca & Expressions","어휘","음식"],["Voca & Expressions","어휘","장소"],["Voca & Expressions","어휘","장소"],["Voca & Expressions","어휘","날씨"],["Voca & Expressions","어휘","날씨"],["Voca & Expressions","어휘","신체"],["Voca & Expressions","어휘","신체"],["Voca & Expressions","어휘","도형"],["Voca & Expressions","어휘","도형"],["Voca & Expressions","표현","시간"],["Voca & Expressions","표현","시간"],["Voca & Expressions","어휘","동작"],["Voca & Expressions","어휘","동작"],["Voca & Expressions","어휘","계절"],["Voca & Expressions","어휘","계절 활동"],["Voca & Expressions","표현","위치"],["Voca & Expressions","표현","위치"]],"D2":[["Phonics","음운 및 단어 인지","모음 구분"],["Phonics","음운 및 단어 인지","단모음 구분"],["Phonics","음운 및 단어 인지","이중모음"],["Phonics","음운 및 단어 인지","문장 듣기–단모음"],["Phonics","음운 및 단어 인지","문장 듣기–장모음"],["Listening","대화 이해","의문문"],["Listening","대화 이해","주어 일치"],["Listening","대화 이해","세부 정보 파악"],["Listening","대화 이해","세부 정보 파악"],["Listening","지문 이해","세부 사실 파악 + 시제"],["Listening","지문 이해","핵심 내용 파악 + 시제"],["Listening","대화 이해","의도 파악(현재) + 시제"],["Listening","대화 이해","가격·숫자 변별"],["Listening","지문 이해","시제와 내용 파악"],["Listening","지문 이해","시제와 행동 파악"],["Reading","대화 이해","시제와 행선지 파악"],["Reading","대화 이해","비교급 이해"],["Reading","지문 이해","내용 추론"],["Reading","지문 이해","상태 파악"],["Reading","지문 이해","주어, 조동사 일치"],["Reading","지문 이해","세부 정보 파악(수량)"],["Reading","대화 이해","주어, 조동사 일치"],["Reading","대화 이해","능력 표현 해석"],["Reading","지문 이해","행동 파악"],["Reading","지문 이해","대상, 행동 파악"],["Voca & Grammar","어휘","그림-어휘 매칭"],["Voca & Grammar","어휘","그림-어휘 매칭"],["Voca & Grammar","어휘","관련 없는 단어 고르기"],["Voca & Grammar","문법","동사 과거형"],["Voca & Grammar","문법","동사 과거형"],["Voca & Grammar","어휘","반대 의미 어휘"],["Voca & Grammar","어휘","동사 선택"],["Voca & Grammar","문법","수 일치"]],"D3":[["Listening","대화 이해","전화 의사소통 이해"],["Listening","대화 이해","전화 의사소통 이해"],["Listening","지문 이해","서사 세부 정보 파악"],["Listening","지문 이해","서사 세부 정보 파악"],["Listening","대화 이해","계획·일정 이해"],["Listening","대화 이해","이유/목적 파악"],["Listening","지문 이해","세부 정보 파악"],["Listening","지문 이해","감정 파악"],["Listening","대화 이해","장소 파악"],["Listening","대화 이해","사건 결과 파악"],["Listening","지문 이해","위치/경로 파악"],["Listening","지문 이해","이유 파악"],["Listening","대화 이해","전체 평가 형용사"],["Listening","대화 이해","활동 유무 파악"],["Reading","지문 이해","외모 서술 파악"],["Reading","지문 이해","습관/특성 파악"],["Reading","지문 이해","이유 파악"],["Reading","지문 이해","행동 파악"],["Reading","지문 이해","직업/역할 파악"],["Reading","지문 이해","대상 파악"],["Reading","지문 이해","이유/근거 파악"],["Reading","지문 이해","요구/목표 파악"],["Reading","대화 이해","이유 파악"],["Reading","대화 이해","계획/교통수단 파악"],["Reading","대화 이해","경험"],["Reading","대화 이해","사실 확인"],["Reading","대화 이해","이유 파악"],["Reading","대화 이해","의도/목표 장소 파악"],["Voca & Grammar","어휘","단어 조합"],["Voca & Grammar","어휘","불규칙 과거"],["Voca & Grammar","어휘","동작"],["Voca & Grammar","문법","주어–동사 일치"],["Voca & Grammar","문법","be동사 과거형"]],"D4":[["Listening","지문 이해","세부 정보 파악"],["Listening","지문 이해","세부 정보 파악"],["Listening","대화 이해","의도 파악"],["Listening","지문 이해","도구·수단 표현 해석"],["Listening","지문 이해","사실 판별"],["Listening","지문 이해","세부 정보 파악"],["Listening","대화 이해","키워드 연결"],["Listening","지문 이해","습관/반복 행동"],["Listening","지문 이해","의도/행동 파악"],["Listening","지문 이해","위치/이동 파악"],["Listening","지문 이해","이유 파악"],["Listening","지문 이해","사건 단서 파악"],["Listening","지문 이해","이유/목적 파악"],["Listening","지문 이해","세부 정보 파악"],["Reading","지문 이해","행동 경향 파악"],["Reading","지문 이해 및 질문 답변","비교·대조 파악"],["Reading","지문 이해 및 질문 답변","세부 사실 확인"],["Reading","지문 이해 및 질문 답변","사건 결과 파악"],["Reading","지문 이해 및 질문 답변","감정·태도와 이유 파악"],["Reading","지문 이해 및 질문 답변","행동·결과 매칭"],["Reading","지문 이해 및 질문 답변","의견·태도 파악"],["Reading","지문 이해 및 질문 답변","희망 목적지 파악"],["Reading","지문 이해 및 질문 답변","핵심 사실 재진술 파악"],["Reading","지문 이해 및 질문 답변","감정 단어 파악"],["Reading","지문 이해 및 질문 답변","책 주제어 찾기"],["Reading","지문 이해 및 질문 답변","목적 문장 찾기"],["Reading","지문 이해 및 질문 답변","장소·배경 정보 확인"],["Reading","지문 이해 및 질문 답변","상태·행동 파악"],["Voca & Grammar","어휘 의미","동의어"],["Voca & Grammar","어휘 의미","단어 연결"],["Voca & Grammar","문법","참조 일치 확인"],["Voca & Grammar","문법","주어 수 일치"],["Voca & Grammar","문법","기본 어순 적용"]],"L1":[["Listening","세부정보 파악","지칭어·고유명 인식"],["Listening","세부정보 파악","습관 진술"],["Listening","대화 의도·감정·태도 파악","태도와 관계 이해"],["Listening","세부정보 파악","배경/지명 인식"],["Listening","중심내용·추론 파악","구문 인식"],["Listening","세부정보 파악","명사구 청취"],["Listening","세부정보 파악","의무/필요 표현"],["Listening","중심내용·추론 파악","장소·배경 단서"],["Listening","세부정보 파악","장소·배경 단서"],["Listening","세부정보 파악","일상·습관 파악"],["Listening","세부정보 파악","소리·위치 결합"],["Listening","대화 의도·감정·태도 파악","감정/평가 형용사 인식"],["Reading","세부정보 파악","행동 주체 파악"],["Reading","세부정보 파악","시간 단서 추적"],["Reading","추론적 이해","암시·추론"],["Reading","세부정보 파악","이유 파악"],["Reading","추론적 이해","이유 문장 찾기"],["Reading","추론적 이해","종합 추론"],["Reading","세부정보 파악","이유 문장 찾기"],["Reading","추론적 이해","직접 진술 파악"],["Reading","추론적 이해","가치 판단 문장 인식"],["Reading","세부정보 파악","사실 확인(시각 단서)"],["Reading","세부정보 파악","조건·시간 단서 이해"],["Reading","세부정보 파악","사건 결과 파악"],["Vocabulary","어휘","형용사 의미"],["Vocabulary","어휘","동사 구별"],["Vocabulary","어휘","동사 구별"],["Vocabulary","어휘","동의어 매칭"],["Vocabulary","어휘","동의어"],["Grammar","문법","미래시제 조동사"],["Grammar","문법","3인칭 단수 현재"],["Grammar","문법","불규칙 과거"],["Grammar","문법","3인칭 단수"]],"L2":[["Listening","세부 정보 파악","지칭 대상 확인"],["Listening","세부 정보 파악","상태 파악"],["Listening","세부 정보 파악","선호 대상 확인"],["Listening","주요 정보 파악","특성 파악"],["Listening","세부 의미 파악","좋아하는 것 의미"],["Listening","주요 정보 파악","특성 파악"],["Listening","세부 정보 파악","선호·흥미"],["Listening","세부 정보 파악","상태·행동"],["Listening","세부 정보 파악","사물 특징"],["Listening","세부 정보 파악","사물 식별"],["Listening","세부 정보 파악","비교 구문"],["Listening","세부 정보 파악","행동 파악"],["Reading","정보 파악","세부정보 찾기"],["Reading","정보 파악","이유/원인 확인"],["Reading","추론/해석","의도/태도 추론"],["Reading","정보 파악","핵심 사실 확인"],["Reading","추론/해석","함축/암시 의미"],["Reading","정보 파악","요청/행동 파악"],["Reading","정보 파악","이유 파악"],["Reading","정보 파악","사실 확인"],["Reading","추론/해석","원인·결과 추론"],["Reading","정보 파악","선호/강조 파악"],["Reading","정보 파악","의무/계획 파악"],["Reading","추론/해석","함의/태도"],["Vocabulary","어휘","문맥 속 단어 의미 추론"],["Vocabulary","어휘","품사/의미 적합"],["Vocabulary","어휘","동의어/재진술"],["Vocabulary","어휘","파생어/품사 선택"],["Vocabulary","어휘","구동사/관용표현"],["Grammar","문법","주어–동사 수 일치"],["Grammar","문법","미래 표현"],["Grammar","문법","의무/가능/허가 구분"],["Grammar","문법","진행 과거"]],"L3":[["Listening","세부 정보 파악","외모/특징"],["Listening","세부 정보 파악","신체 세부"],["Listening","세부 정보 파악","복장/사이즈"],["Listening","세부 정보 파악","장소/맥락"],["Listening","세부 정보 파악","행동/절차"],["Listening","세부 정보 파악","원인/목적"],["Listening","세부 정보 파악","활동/일상"],["Listening","세부 정보 파악","도구의 용도"],["Listening","세부 정보 파악","결과/효과"],["Listening","세부 정보 파악","이유/감정"],["Listening","세부 정보 파악","인물 식별"],["Listening","추론/이해","깨달음/결론"],["Reading","세부 정보 파악","세부 묘사 식별"],["Reading","세부 정보 파악","의도/감정 파악"],["Reading","추론/해석","능력/함의 파악"],["Reading","정보 파악","핵심 사실 확인"],["Reading","추론/해석","이유/목적 파악"],["Reading","추론/해석","태도/상태 파악"],["Reading","추론/해석","상황 판단"],["Reading","정보 파악","결과 예측"],["Reading","추론/해석","견해/판단 파악"],["Reading","정보 파악","사실/부정 식별"],["Reading","정보 파악","행동/결과 확인"],["Reading","추론/해석","해결 제안 파악"],["Vocabulary","어휘","연결동사 의미"],["Vocabulary","어휘","단어 조합"],["Vocabulary","어휘","동사 선택"],["Vocabulary","어휘","반의어"],["Vocabulary","어휘","관용표현 의미"],["Grammar","문법","셀 수 있는 명사"],["Grammar","문법","to부정사"],["Grammar","문법","비교급 전치사"],["Grammar","문법","현재완료 부정"]],"L4":[["Listening","세부 정보 파악","발화 내용"],["Listening","세부 정보 파악","상태 비교"],["Listening","세부 정보 파악","성향 추정"],["Listening","세부 정보 파악","대상 식별"],["Listening","세부 정보 파악","반응 파악"],["Listening","세부 정보 파악","의도 파악"],["Listening","세부 정보 파악","소지물/구성"],["Listening","세부 정보 파악","이유 파악"],["Listening","세부 정보 파악","목표/임무"],["Listening","세부 정보 파악","장소 파악"],["Listening","세부 정보 파악","인물 식별"],["Listening","세부 정보 파악","계획/의도"],["Reading","정보 파악","사실/불일치"],["Reading","정보 파악","행동/계획 확인"],["Reading","정보 파악","이유 파악"],["Reading","정보 파악","행동/역할"],["Reading","정보 파악","인물 식별"],["Reading","정보 파악","사실 확인"],["Reading","정보 파악","발견 내용"],["Reading","추론/해석","결과/위험 추론"],["Reading","정보 통합","합의 내용"],["Reading","추론/해석","문장 의미"],["Reading","정보 파악","사실/불일치"],["Reading","추론/해석","함의/결론"],["Vocabulary","어휘","감정 형용사 선택"],["Vocabulary","어휘","단어 조합"],["Vocabulary","어휘","전치사구/관용표현"],["Vocabulary","어휘","동의어 판별"],["Vocabulary","어휘","동의어 판별"],["Grammar","문법","진행시제 부정"],["Grammar","문법","양보절 선택"],["Grammar","문법","과거 완료"],["Grammar","문법","부사의 위치"]]};
function chessQType(examName, idx) {
  const t = String(examName || "").toUpperCase();
  const row = (CHESS_QTYPE_V2[t] || [])[idx];
  return row ? { area: row[0], competency: row[1], type: row[2] } : null;
}

/* ============================================================================
   라이팅(Writing) Type1~5 문항별 채점 — 탕정분원 신규 CHESS 전용(L1~L4).
   운영자가 실제 Writing Type1~5 PDF/채점표/피드백 문장뱅크(최부장님 샘플)를 보고
   목업에서 전부 검증한 데이터를 그대로 옮겼다. 다른 분원은 L-시리즈 쓰기 루브릭이
   예전 그대로(buildChessRubricInputs의 generalRows writingHtml)라 영향 없다.
   ============================================================================ */
const PART_ABILITY = {
  1:["철자 규칙"], 2:["낱말 철자","문장 구조화","텍스트 이해"], 3:["문장 구조화","문장 생산","텍스트 이해"],
  4:["텍스트 이해","문단 구성"], 5:["담화 구성"],
};
const TYPE_TITLE = {1:"단어 쓰기",2:"문장 배열",3:"질문에 답하기",4:"문단 쓰기",5:"에세이 쓰기"};
/* 최부장님 샘플의 CLOSE_P 그대로 — 학부모용 피드백 맨 끝에 붙는 마무리 격려 한 줄.
   수행률(맞은 비율) 구간별로 다른 뱅크에서 고른다: 70%↑=up · 40~69%=mid · 40%미만=down */
const CLOSE_P = {
  up:["이번 평가에서 보여 준 수준이 아주 인상적이에요. 아이의 강점을 자주 언급해 주시면 좋아요.","글쓰기의 기초다지가 탄탄하게 갖춰져 있어요. 지금 수준을 유지하며 나아가 주겠어요.","쓰기에 대한 자신감이 이미 만들어져 있어요. 폭넓은 활동으로 이어 가 주겠어요.","수행의 안정성이 돋보이는 결과예요. 좋은 흐름을 함께 이어 가 주세요.","관찰된 능력을 바탕으로 앞의 학습을 설계하면 아이가 큰 재미를 느낄 거예요."],
  mid:["지금 수준을 정확히 확인하는 데 이 평가가 좋은 기준이 되었어요. 그 기준선에서 함께 나아가 주겠어요.","잘되는 영역과 보완할 영역이 분명히 드러나서, 앞으로의 학습 방향을 잡기에 좋은 결과예요.","평가 결과를 바탕으로 아이에게 맞는 학습 계획을 세워 나가면 충분합니다.","이번 결과는 시작점으로서 아주 의미가 있어요. 이 기준에서 함께 발전시켜 가 주세요.","관찰된 수행을 바탕으로 맞춤 학습을 이어 가 주겠어요. 좋은 출발이에요."],
  down:["이번 평가는 아이의 현재 수준을 정확히 파악하는 데 목적이 있었어요. 결과를 바탕으로 맞는 학습을 시작하겠어요.","수준 파악이 정확히 이루어졌으니, 아이에게 맞는 시작점에서 학습을 이어 가면 충분합니다.","이 결과는 부족함이 아니라 출발점을 알려 준 자료예요. 맞는 수준에서 즐겁게 시작해 주세요.","현재 수준에 맞는 학습부터 시작하면 아이가 자연스럽게 흥미를 갖게 될 거예요.","평가 목적은 판정이 아니라 파악이었어요. 파악된 정보로 좋은 시작을 설계하겠어요."],
};
/* 최부장님 샘플(writing-score-report_sample.html)의 EXPERT 뱅크를 그대로 포팅 — 문장 축약 없이 변형 전부 유지.
   stP/gwP(학부모용)는 지금 화면엔 안 쓰지만, 나중에 학부모 모드 넣을 때 다시 베껴올 필요 없도록 같이 둠. */
const EXPERT = {
  "1-0":{
    stP:["낱말의 소리를 글자로 정확히 연결하는 힘이 자라고 있어요.","알파벳 순서와 대소문자 짝을 정확히 알고, 소리대로 쓰는 철자 감각이 눈에 띄어요.","소리를 들으면 바로 글자가 떠오르는 소리-철자 연결이 잘 되어 있어요.","모르는 단어도 소리를 분석해 스스로 철자를 만들어 내려는 태도가 돋보여요.","한 글자 한 글자를 성실하게 쓰려는 자세가 철자 정확도로 이어졌어요.","받침 소리까지 놓치지 않고 글자로 옮기는 세심함이 눈에 띄어요."],
    gwP:["이중자음(ch)이나 magic e처럼 규칙이 있는 철자는 소리 내어 읽으며 익히면 훨씬 익숙해져요.","매일 5분 받아쓰기로 소리-철자 연결을 탄탄히 다져 주면 좋아요.","규칙 철자는 단어 카드로 놀이하듯 반복하면 자연스럽게 익혀요.","틀린 철자는 그 단어를 직접 소리 내어 세 번 읽고 세 번 써 보게 해 주세요.","짧은 단어부터 성공 경험을 쌓아 가면 긴 단어에도 자신감이 붙어요.","쓴 단어를 소리 내어 읽으며 스스로 고치는 점검 습관을 길러 주세요."],
    stT:["소리-철자 대응 및 파닉스 규칙 적용이 정확함","소리 구조 분석에 기반한 철자 산출이 안정적"],
    gwT:["규칙 철자의 자동화를 위한 반복 산출 연습 병행 필요","받아쓰기 기반 철자 자동화 강화 필요"]
  },
  "2-0":{
    stP:["낱말 속 소리를 정확히 철자로 옮기는 힘이 자라고 있어요.","짧은 단어부터 이중모음 단어까지, 소리대로 쓰는 철자력이 눈에 띄어요.","힌트 없이도 단어의 철자를 스스로 완성하는 밑천이 생겼어요.","단어의 소리 구조를 먼저 분석하고 쓰는 좋은 쓰기 전략을 갖고 있어요.","모음과 자음을 구분해 듣고 쓰는 소리 인식이 정확해요."],
    gwP:["소리 내어 읽고 받아쓰는 짧은 습관이 철자 자동화에 큰 도움이 돼요.","틀린 철자를 모아 '나만의 단어장'으로 다시 써 보면 확실히 익혀요.","글자를 세어 보며 철자를 자가 점검하는 습관을 길러 주세요.","매주 몇 개씩 새 단어를 받아쓰기 목록에 더해 가면 좋아요.","단어를 보고 한 번에 쓰기보다, 소리로 떠올려 쓰는 연습을 도와 주세요."],
    stT:["소리 구조 분석에 기반한 철자 산출이 안정적","청각적 분석 기반 철자 산출 능력이 형성됨"],
    gwT:["받아쓰기 기반 철자 자동화 강화 필요","철자 자가 검토 단계 도입 필요"]
  },
  "2-1":{
    stP:["어순 감각이 안정적이라 단어를 문장으로 자연스럽게 조립해요.","평서문과 의문문의 구조 차이를 이해하고 있어요.","단어 카드를 문장으로 완성하는 어순 논리가 뚜렷해요.","질문문과 말하는 문장을 구분해 배열하는 눈이 생겼어요.","문장 틀을 크게 잡고 단어를 끼워 넣는 전략을 쓰고 있어요."],
    gwP:["첫 글자 대문자와 마침표·물음표까지 챙기는 마무리 습관을 함께 길러 주겠어요.","쓴 문장을 소리 내어 읽으며 문장부호를 스스로 점검하는 연습을 도와 주세요.","문장을 쓴 뒤 '처음 글자는 대문자? 끝에 점이나 물음표?' 두 가지만 확인하는 습관을 들여 주세요.","배열한 문장을 따박따박 받아쓰면 문장 감각이 몸에 배어요.","완성한 문장에 자기 단어를 하나 더 붙여 확장해 보게 해 주세요."],
    stT:["어순 및 문장부호 운용이 정확함","문형별 구조를 구분해 배열함"],
    gwT:["문장부호 자가 검토 단계를 거치는 습관 형성 필요","문장 완성 후 자가 점검 루틴 필요"]
  },
  "2-2":{
    stP:["짧은 글을 읽고 질문에 맞는 정보를 정확히 찾아내요.","글 속에서 근거를 찾아 답하는 독해 전략이 자라고 있어요.","질문의 유형(누가·언제·어디)을 파악하고 글에서 해당하는 부분을 찾아요.","글을 두 번 읽으며 근거 문장을 표시하는 습관이 보여요.","필요한 정보를 골라내는 눈이 빠르고 정확해요."],
    gwP:["찾은 내용을 주어-동사가 이어진 완전한 문장으로 옮기는 연습이 필요해요.","답한 문장을 소리 내어 읽으며 스스로 확인하는 습관을 길러 주세요.","찾은 내용을 그대로 쓰지 말고 주어를 붙여 문장으로 만들어 보게 해 주세요.","답을 쓰기 전 질문을 한 번 소리 내어 읽는 습관을 들여 주세요.","글에서 찾은 문장을 자기 말로 바꿔 쓰는 연습을 함께해 주세요."],
    stT:["텍스트에서 요구 정보를 정확히 추출함","질문 유형별 근거 탐색 전략을 활용함"],
    gwT:["어구 나열을 완전문으로 확장하는 산출 연습 필요","정보 재구성 후 완전문 산출 단계 강화 필요"]
  },
  "3-0":{
    stP:["문장 구조를 이해해 단어를 바르게 배열할 수 있어요.","문장을 크게 읽으며 어순을 확인하는 힘이 자라고 있어요.","주어-동사 뼈대를 먼저 찾고 배열하는 전략을 쓰고 있어요.","긴 문장도 끊어 읽으며 어순을 짚어 내요.","문장 조각들을 매끄럽게 이어 붙이는 감각이 생겼어요."],
    gwP:["대문자·마침표·물음표까지 한 번에 점검하는 검토 습관을 길러 주세요.","바르게 배열한 문장을 받아쓰기로 다시 써 보면 문장 감각이 단단해져요.","문장 끝표지(마침표·물음표)를 먼저 확인하고 배열을 시작하게 해 주세요.","완성한 문장을 세 번 읽어 보며 스스로 고쳐 쓰게 해 주세요.","배열 문장에 자기 내용을 덧붙여 새 문장을 만들어 보게 해 주세요."],
    stT:["어순 및 문장부호 운용이 정확함","문장 구조 인식 기반 배열이 안정적"],
    gwT:["문장부호 자가 검토 습관 형성 필요","배열 후 자가 교정 단계 도입 필요"]
  },
  "3-1":{
    stP:["질문의 시제에 맞춰 문장을 만들어 내는 생산력이 좋아요.","자기 경험을 완전한 문장으로 표현하는 힘이 자라고 있어요.","묻는 말의 시제를 곧바로 알아채고 문장을 고쳐 만들어요.","자기 이야기를 문장으로 풀어 내는 표현력이 풍부해요.","정해진 답이 아니라 자기 생각으로 답하는 적극성이 돋보여요."],
    gwP:["이유를 덧붙이는 연결 표현(because, so)을 더 자주 써 보게 해 주세요.","한 문장을 두 문장으로 확장해 쓰는 연습으로 표현의 폭을 넓혀 주세요.","답할 때 '언제·어디서' 같은 정보를 하나 더 넣어 보게 해 주세요.","집에서도 오늘 한 일을 영어 한 문장으로 써 보는 습관을 함께해 주세요.","질문을 듣고 먼저 시제를 확인한 뒤 답하는 순서를 함께 연습해 주세요."],
    stT:["시제 일치를 지킨 완전한 문장 생산이 가능함","자발적 담화 산출 능력이 나타남"],
    gwT:["연결 표현(because/so) 활용 확장 연습 필요","문장 확장(정보 추가) 연습 필요"]
  },
  "3-2":{
    stP:["글을 읽고 질문에 맞는 완전한 문장으로 답하는 힘이 좋아요.","글의 시제를 그대로 살려 답하는 세심함이 돋보여요.","글 속 근거를 골라 자기 문장으로 재구성해요.","질문 의도를 정확히 파악하고 거기에 맞춰 답해요.","긴 글에서도 핵심 문장을 찾아내는 눈이 있어요."],
    gwP:["답을 쓸 때 주어(She/He)를 잊지 않도록 문두 확인 습관을 길러 주세요.","글에서 찾은 내용을 자기 말로 다시 배열해 쓰는 연습을 도와 주세요.","답을 쓴 뒤 주어와 동사가 빠지지 않았는지 함께 확인해 주세요.","근거 문장을 표시한 뒤 답을 쓰는 두 단계 습관을 길러 주세요.","답 문장을 소리 내어 읽고 자연스러운지 스스로 평가하게 해 주세요."],
    stT:["주어를 갖춘 완전문으로 산출함","근거 기반 문장 재구성 능력이 나타남"],
    gwT:["주어 확인 후 산출하는 검토 습관 형성 필요","산출 문장의 완결성 자가 점검 필요"]
  },
  "4-0":{
    stP:["글을 읽고 주어를 갖춘 완전한 문장으로 답해요.","What/Why 같은 질문 유형에 맞는 답 구조를 이해하고 있어요.","질문 유형에 따라 답의 형태가 달라진다는 것을 알고 있어요.","글의 내용을 자기 문장으로 정확히 옮겨 와요.","왜(Why) 질문에 이유를 담아 성실하게 답해요."],
    gwP:["질문의 시제를 그대로 살려 답하는 연습을 더해 주면 좋겠어요.","답 앞뒤에 한 문장씩 붙여 두 문장으로 말하는 확장 연습을 도와 주세요.","질문을 읽고 시제를 먼저 짚은 뒤 답하는 순서를 함께해 주세요.","답에 'because'를 붙여 이유까지 완성하는 연습을 해 주세요.","답한 문장 두 개를 이어 한 단락으로 만들어 보는 연습을 도와 주세요."],
    stT:["질문 유형에 맞는 완전문 산출 및 시제 운용이 정확함","질문 의도에 부합하는 답변 구조화 능력이 안정적"],
    gwT:["질문 시제 일치 검토 습관 형성 필요","답변 확장(이유·덧붙임) 연습 필요"]
  },
  "4-1":{
    stP:["주제 하나로 문장을 일관되게 이어 가는 문단 구성력이 좋아요.","연결어를 활용해 문장 사이를 자연스럽게 잇고 있어요.","처음-중간-끝 흐름이 있는 글을 스스로 완성해요.","생각을 순서대로 펼치는 글의 뼈대가 잡혀 있어요.","문장 길이와 시작을 다양하게 바꿔 쓰려는 노력이 보여요."],
    gwP:["누구와, 언제, 어디서처럼 구체적인 내용을 더해 문장을 채우는 연습을 해 주세요.","쓴 문장마다 마침표를 스스로 확인하는 마무리 점검 습관을 길러 주세요.","first, next, finally를 써 넣으며 순서 글을 쓰는 연습을 함께해 주세요.","주제 문장 하나를 정하고 그에 맞는 문장만 고르게 하는 연습을 도와 주세요.","쓴 글을 읽어 주며 어디가 어색한지 함께 찾아 보세요."],
    stT:["주제 일관성과 연결어 활용이 안정적","문단 단위 담화 전개 능력이 형성됨"],
    gwT:["구체적 예시 추가를 통한 문장 확장 연습 필요","완결 문장 비율 제고를 위한 자가 점검 필요"]
  },
  "5-0":{
    stP:["서론-본론-결론의 틀을 갖춘 글을 완성해요.","주장과 근거를 구분해 배열하는 담화 구성력이 자라고 있어요.","자기 주장을 명확히 내세우고 근거로 뒷받침해요.","글 전체를 설계한 뒤 쓰는 계획적인 쓰기 태도가 보여요.","독자를 설득하려는 의식이 글에 담겨 있어요."],
    gwP:["근거마다 구체적인 예시나 자기 경험을 한 문장씩 덧붙이는 연습을 도와 주세요.","결론이 서론의 주장을 다시 짚도록 마무리 문장을 함께 다듬어 주세요.","쓰기 전에 서론·본론·결론 짜임을 한 줄로 메모하는 계획 습관을 길러 주세요.","근거를 두 개 이상 준비한 뒤 쓰기 시작하게 해 주세요.","쓴 글을 소리 내어 읽으며 주장이 분명히 전달되는지 함께 확인해 주세요."],
    stT:["3단 구성과 근거 제시가 모두 갖춰짐","주장-근거 구조화 능력이 안정적"],
    gwT:["근거별 구체화(예시·경험) 및 결론 환수 연습 필요","사전 개요(planning) 단계 도입 필요"]
  },
};
/* 원본의 pick()/chessHashSeed() 그대로 — 같은 학생·같은 영역이면 항상 같은 변형이 나오지만(새로고침해도 안 바뀜),
   영역이나 채점 결과가 다르면 다른 변형이 나와 매번 똑같은 문장만 반복되지 않음 */
function chessHashSeed(c, key, name){
  let s = c.total*7 + c.B*3 + c.C*5 + c.marked*17;
  const salt = (name || "") + "|" + (key || "");
  for(let i=0;i<salt.length;i++) s = (s*31 + salt.charCodeAt(i)) % 100003;
  return i => (s + i*7919) % 9973;
}
function chessPick(arr, c, key, name){
  const h = chessHashSeed(c, key || "", name);
  return arr[h(arr.length) % arr.length];
}

/* 최부장님 Writing Answer Key(채점표) 원문 그대로 — 문항 설명 + PART별 채점기준 + 유의사항 */
const WRITING_DATA = {
  1:{ parts:[
    { label:"정답 쓰기 1~10", note:"3번은 순서대로 이어 쓰기 · 6·7번은 네모 칸 2개 채우기 · 글씨가 4선을 벗어나도 알아볼 수 있으면 감점 없음",
      rubric:{A:"철자·대소문자 모두 정확",B:"철자 1개 오류 또는 대소문자만 혼동",C:"철자 2개 이상 오류 · 다른 단어 · 미응답"},
      items:[
        {w:"b",d:"대문자 B → 소문자로 쓰기 (대소문자 매칭)",g:"A",s:"대소문자 바꿔 쓰기",sd:"대문자를 소문자로, 소문자를 대문자로 바꿔 쓸 수 있어요."},
        {w:"G",d:"소문자 g → 대문자로 쓰기 (대소문자 매칭)",g:"A",s:"대소문자 바꿔 쓰기",sd:"대문자를 소문자로, 소문자를 대문자로 바꿔 쓸 수 있어요."},
        {w:"Ll",d:"알파벳 짝꿍 순서대로 이어 쓰기 — Jj, Kk 다음 (Ll이 정답)",g:"B",s:"알파벳 순서 이어 쓰기",sd:"알파벳 순서를 알고, 대·소문자 짝꿍을 순서대로 써요."},
        {w:"fish",d:"그림 보고 단어 쓰기 — 물고기",g:"A",s:"그림 보고 단어 쓰기",sd:"그림을 보고 낱말의 철자를 스스로 완성해요."},
        {w:"cat",d:"그림 보고 단어 쓰기 — 고양이",g:"A",s:"그림 보고 단어 쓰기",sd:"그림을 보고 낱말의 철자를 스스로 완성해요."},
        {w:"pen",d:"빠진 철자 채우기 — p + e, n",g:"A",s:"빠진 철자 채우기",sd:"단어에서 빠진 글자를 소리에 맞춰 스스로 채워요."},
        {w:"cup",d:"빠진 철자 채우기 — 앞의 c, u를 스스로 채움",g:"A",s:"빠진 철자 채우기",sd:"단어에서 빠진 글자를 소리에 맞춰 스스로 채워요."},
        {w:"chick",d:"이중자음 ch 쓰기 — ch를 써야 A, 다른 철자면 C",g:"A",s:"이중자음(ch) 규칙 쓰기",sd:"두 글자가 만나 한 소리를 내는 철자 규칙(ch)을 알고 단어로 써요."},
        {w:"cake",d:"Magic e · a, e — a와 끝의 e를 모두 쓰면 A, 하나만 맞으면 B",g:"B",s:"Magic e(a_e) 규칙 쓰기",sd:"모음 뒤에 붙는 e가 모음 소리를 바꾸는 규칙을 알고 단어로 써요."},
        {w:"boat",d:"이중모음 oa 쓰기 — oa를 써야 A, 다른 철자면 C",g:"A",s:"이중모음(oa) 규칙 쓰기",sd:"모음 두 글자가 만나 한 소리를 내는 철자 규칙(oa)을 알고 써요."},
      ]}
  ], judge:(c)=>{ if(c.total>=8) return {result:"한 단계 위 · Type2 수준",why:"A "+c.total+"개 — 8개 이상"}; if(c.total>=4) return {result:"Type1 수준 (적정)",why:"A "+c.total+"개 — 4~7개"}; return {result:"한 단계 아래 · phonics 기초",why:"A "+c.total+"개 — 3개 이하"}; } },

  2:{ parts:[
    { label:"PART 1 · 단어 쓰기 (1~5 · 난이도 상승)", note:"3번은 ch, 5번은 oa를 써야 A",
      rubric:{A:"철자·대소문자 모두 정확",B:"철자 1개 오류(4번은 a·e 중 하나만 맞음)",C:"철자 2개 이상 · 다른 단어 · 미응답"},
      items:[
        {w:"cup",d:"끝 글자 p 제시 · 단모음",g:"A",s:"빠진 철자 채우기",sd:"단어에서 빠진 글자를 소리에 맞춰 스스로 채워요."},
        {w:"cat",d:"힌트 없음 · CVC",g:"A",s:"힌트 없이 단어 쓰기",sd:"힌트 없이 낱말의 철자를 스스로 완성해요."},
        {w:"chick",d:"이중자음 ch",g:"B",s:"이중자음(ch) 규칙 쓰기",sd:"두 글자가 만나 한 소리를 내는 철자 규칙(ch)을 알고 써요."},
        {w:"cake",d:"Magic e · a, e",g:"A",s:"Magic e(a_e) 규칙 쓰기",sd:"모음 뒤에 붙는 e가 모음 소리를 바꾸는 규칙을 알고 써요."},
        {w:"boat",d:"이중모음 oa",g:"A",s:"이중모음(oa) 규칙 쓰기",sd:"모음 두 글자가 만나 한 소리를 내는 철자 규칙(oa)을 알고 써요."},
      ]},
    { label:"PART 2 · 문장 배열 (6~10)", note:"※ 7번은 두 문장 모두 정답 · 9·10번은 물음표까지 맞아야 A",
      rubric:{A:"어순 + 첫 단어 대문자 + 마침표·물음표 정확",B:"어순은 맞지만 대문자·문장부호만 틀림",C:"어순 오류 · 미응답"},
      items:[
        {w:"This is a cat.",d:"평서문 배열",g:"A",s:"평서문 배열하기",sd:"단어 순서를 바르게 배열하고 대문자·마침표까지 완성해요."},
        {w:"This is your bag. / Is this your bag?",d:"둘 다 정답 · 평서문(마침표) 또는 의문문(물음표)",g:"B",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
        {w:"My sister is a student.",d:"평서문 배열",g:"A",s:"평서문 배열하기",sd:"단어 순서를 바르게 배열하고 대문자·마침표까지 완성해요."},
        {w:"Do you like pizza?",d:"의문문 배열 · 물음표 포함",g:"A",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
        {w:"Can you swim?",d:"의문문 배열 · 물음표 포함",g:"A",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
      ]},
    { label:"PART 3 · 읽고 답하기 「Tom's Farm」 (11~15)", note:"12번 Amy, 13번 near the river만 써도 A로 인정",
      rubric:{A:"글에서 맞는 어구를 찾아 철자까지 정확",B:"일부만 씀(예: the cows만) 또는 철자 1~2개 오류",C:"질문과 맞지 않는 어구 · 미응답"},
      items:[
        {w:"He feeds the cows and the chickens.",d:"What — 소들이 먹는 것",g:"A",s:"글 읽고 답하기 — What",sd:"짧은 글을 읽고 '무엇을'에 해당하는 내용을 찾아 답해요."},
        {w:"His sister (Amy) helps him.",d:"Who — 누가 돕는지",g:"A",s:"글 읽고 답하기 — Who",sd:"짧은 글을 읽고 '누가'에 해당하는 내용을 찾아 답해요."},
        {w:"He lives on a small farm (near the river).",d:"Where — 사는 곳",g:"C",s:"글 읽고 답하기 — Where",sd:"짧은 글을 읽고 '어디에' 해당하는 내용을 찾아 답해요."},
        {w:"He gets up at six o'clock.",d:"When — 기상 시간",g:"A",s:"글 읽고 답하기 — When",sd:"짧은 글을 읽고 '언제'에 해당하는 내용을 찾아 답해요."},
        {w:"He likes it because it is quiet and beautiful.",d:"Why — 이유 (because)",g:"B",s:"글 읽고 답하기 — Why",sd:"짧은 글을 읽고 '왜'에 해당하는 이유를 찾아 답해요."},
      ]},
  ], judge:(c)=>{ if(c.total>=12) return {result:"한 단계 위 · Type3 수준",why:"A "+c.total+"개 — 12개 이상"}; if(c.total>=6) return {result:"Type2 수준 (적정)",why:"A "+c.total+"개 — 6~11개"}; return {result:"한 단계 아래 · Type1 수준",why:"A "+c.total+"개 — 5개 이하"}; } },

  3:{ parts:[
    { label:"PART 1 · 문장 배열 (1~5)", note:"※ 2번은 두 문장 모두 정답 · 4·5번은 물음표까지 맞아야 A",
      rubric:{A:"어순 + 첫 단어 대문자 + 마침표·물음표 정확",B:"어순은 맞지만 대문자·문장부호만 틀림",C:"어순 오류 · 미응답"},
      items:[
        {w:"This is a cat.",d:"평서문 배열",g:"A",s:"평서문 배열하기",sd:"단어 순서를 바르게 배열하고 대문자·마침표까지 완성해요."},
        {w:"This is your bag. / Is this your bag?",d:"둘 다 정답 · 평서문(마침표) 또는 의문문(물음표)",g:"A",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
        {w:"My sister is a student.",d:"평서문 배열",g:"A",s:"평서문 배열하기",sd:"단어 순서를 바르게 배열하고 대문자·마침표까지 완성해요."},
        {w:"Do you like pizza?",d:"의문문 배열",g:"A",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
        {w:"Can you swim?",d:"의문문 배열",g:"B",s:"의문문 배열하기",sd:"질문 문장을 바르게 배열하고 물음표까지 완성해요."},
      ]},
    { label:"PART 2 · 질문에 답하기 (6~10)", note:"내용이 달라도 질문에 맞으면 A",
      rubric:{A:"완전한 문장 · 시제 정확 · 9·10번은 이유까지",B:"시제·주어·철자 오류 1~2개 또는 이유 누락",C:"단어만 씀 · 질문과 무관 · 미응답"},
      items:[
        {w:"My name is Mina.",d:"My name is ~ — 자기소개",g:"A",s:"자기소개 문장 쓰기",sd:"질문에 맞는 완전한 문장으로 자신을 소개해요."},
        {w:"I visited my grandparents last weekend.",d:"과거시제 — 주말에 한 일",g:"A",s:"지난 일 말하기 (과거시제)",sd:"지난 일을 과거 시제로 바르게 써요."},
        {w:"I am going to learn how to ski.",d:"be going to — 미래 계획",g:"A",s:"앞으로의 계획 말하기",sd:"앞으로 할 일을 미래 표현으로 바르게 써요."},
        {w:"I have never ridden a horse. I want to try it because it looks fun.",d:"have never + because — 경험·이유",g:"B",s:"경험과 이유 말하기",sd:"해 본 적 없는 일을 표현하고, 그 이유까지 덧붙여 써요."},
        {w:"I would fly because I could travel anywhere.",d:"would + 이유 — 가정문 답변",g:"A",s:"상상과 이유 말하기",sd:"'만약 ~라면' 질문에 자기 생각과 이유를 들어 답해요."},
      ]},
    { label:"PART 3 · 읽고 답하기 「Mia's First Garden」 (11~15)", note:"12번은 had never had, 14번은 so (that) ~ would — because she wanted them to grow도 A · 15번은 두 질문 모두 답해야 A",
      rubric:{A:"글과 맞고 She/He로 시작하는 완전한 문장",B:"어구만 씀 또는 시제·대명사 오류",C:"글과 다른 내용 · 미응답"},
      items:[
        {w:"She lived in a tall apartment building in the city.",d:"Where — 살았던 곳",g:"A",s:"글 읽고 답하기 — Where",sd:"짧은 글을 읽고 '어디에' 해당하는 내용을 완전한 문장으로 써요."},
        {w:"She had never had a garden because there was no yard.",d:"Why · 과거완료",g:"A",s:"글 읽고 답하기 — Why",sd:"'왜'에 해당하는 이유를 글에서 찾아 완전한 문장으로 써요."},
        {w:"He gave her a small box of seeds.",d:"What — 할아버지가 준 것",g:"A",s:"글 읽고 답하기 — What",sd:"'무엇을'에 해당하는 내용을 완전한 문장으로 써요."},
        {w:"She watered them so they would grow big and strong.",d:"Why · so ~ would",g:"C",s:"글 읽고 답하기 — Why",sd:"행동의 이유를 글에서 찾아 완전한 문장으로 써요."},
        {w:"She was so excited. She ran to show her grandfather.",d:"How + What — 기분과 행동 두 가지",g:"A",s:"글 읽고 답하기 — How + What",sd:"기분과 행동, 두 가지를 모두 문장으로 써요."},
      ]},
  ], judge:(c)=>{ if(c.total>=12) return {result:"한 단계 위 · Type4 수준",why:"A "+c.total+"개 — 12개 이상"}; if(c.total>=6) return {result:"Type3 수준 (적정)",why:"A "+c.total+"개 — 6~11개"}; return {result:"한 단계 아래 · Type2 수준",why:"A "+c.total+"개 — 5개 이하"}; } },

  4:{ parts:[
    { label:"PART 1 · 읽고 답하기 「Mia's First Garden」 (1~5)", note:"She/He로 시작하는 완전한 문장 · 질문의 시제 사용 여부를 봅니다",
      rubric:{A:"글과 맞고 She/He로 시작하는 완전한 문장 · 질문의 시제 사용",B:"어구만 씀 또는 시제·대명사 오류",C:"글과 다른 내용 · 미응답"},
      items:[
        {w:"She lived in a tall apartment building in the city.",d:"Where — 살았던 곳",g:"A",s:"글 읽고 답하기 — Where",sd:"'어디에' 해당하는 내용을 주어(She)를 갖춘 완전한 문장으로 써요."},
        {w:"She had never had a garden because there was no yard.",d:"Why · 과거완료",g:"A",s:"글 읽고 답하기 — Why",sd:"이유를 글에서 찾고, 질문에 맞는 시제로 써요."},
        {w:"He gave her a small box of seeds.",d:"What — 받은 것",g:"A",s:"글 읽고 답하기 — What",sd:"'무엇을' 해당하는 내용을 완전한 문장으로 써요."},
        {w:"She watered them so they would grow big and strong.",d:"Why · so ~ would",g:"A",s:"글 읽고 답하기 — Why",sd:"행동의 이유를 글에서 찾아 써요."},
        {w:"She was so excited. She ran to show her grandfather.",d:"How + What — 두 질문 모두",g:"B",s:"글 읽고 답하기 — How + What",sd:"기분과 행동, 두 가지를 모두 문장으로 써요."},
      ]},
    { label:"PART 2 · 문단 쓰기 평가 관점 (①~④)", note:"모범답안 「My Favorite Thing」 10문장 · 연결어 first, then, because — 「My Day」도 같은 기준으로 판정",
      rubric:{A:"각 관점의 A 기준 충족",B:"일부 충족",C:"기준 미달"},
      items:[
        {w:"① 주제에 맞는 내용",d:"A: 전체가 주제에 맞음 / B: 일부가 벗어남 / C: 주제와 무관",g:"A",s:"주제에 맞는 내용 쓰기",sd:"글 전체가 하나의 주제에 맞게 이어지는지 봐요."},
        {w:"② 문장 수 (10개 정도)",d:"A: 9~11개 / B: 6~8개 / C: 5개 이하",g:"A",s:"문장 수",sd:"10문장 정도의 길이를 갖추어 썼는지 봐요."},
        {w:"③ 연결어 사용",d:"A: 2개 이상 (first, because…) / B: 1개 / C: 없음",g:"B",s:"연결어 사용",sd:"first, because 같은 연결어로 문장을 자연스럽게 이었는지 봐요."},
        {w:"④ 문장이 완결됨",d:"A: 대문자 시작·마침표 끝 모두 지킴 / B: 대부분 지킴 / C: 절반 이상 미완결",g:"A",s:"문장 완결성",sd:"대문자로 시작해 마침표로 끝나는 완전한 문장을 지켰는지 봐요."},
      ]},
  ], judge:(c)=>{ const p1=c.partA[0]||0,p2=c.partA[1]||0; if(p1>=4&&p2>=3) return {result:"한 단계 위 · Type5 수준",why:"PART1 A "+p1+"개(4↑) + PART2 A "+p2+"개(3↑)"}; if(p1<=2||p2===0) return {result:"한 단계 아래 · Type3 수준",why:"PART1 A "+p1+"개(2↓) 또는 PART2 A "+p2+"개(0)"}; return {result:"Type4 수준 (적정)",why:"PART1 A "+p1+"개 · PART2 A "+p2+"개"}; } },

  5:{ parts:[
    { label:"평가 관점 (①~④)", note:"모범답안 「School Uniforms · 찬성」 12문장 — 「My Most Memorable Day」도 같은 기준 · 반대 입장 글도 이유 2개만 갖추면 A",
      rubric:{A:"각 관점의 A 기준 충족",B:"일부 충족",C:"기준 미달"},
      items:[
        {w:"① 구조 (intro-body-conclusion)",d:"A: 3구간 모두 갖춤 / B: 2구간만 / C: 구분 없음",g:"A",s:"글의 구조",sd:"서론–본론–결론 3부분이 구분되는지 봐요."},
        {w:"② 문장 수 (12개 안팎)",d:"A: 10~14개 / B: 7~9개 / C: 6개 이하",g:"A",s:"문장 수",sd:"12문장 안팎의 길이를 갖추었는지 봐요."},
        {w:"③ 내용 (이유·근거)",d:"A: 이유 2개 이상, 구체적 / B: 이유 1개만 / C: 근거 없음",g:"B",s:"이유·근거 제시",sd:"자기 주장에 대해 이유를 2개 이상 들고 구체적으로 설명하는지 봐요."},
        {w:"④ 문장이 완결됨",d:"A: 대부분 완결된 문장 / B: 일부 미완결 / C: 절반 이상 불완전",g:"A",s:"문장 완결성",sd:"대부분의 문장이 완전하게 끝맺었는지 봐요."},
      ]},
  ], judge:(c)=>{ if(c.total>=3) return {result:"한 단계 위 · 심화 에세이 수준",why:"관점 A "+c.total+"개 — 3개 이상"}; if(c.total>=1) return {result:"Type5 수준 (적정)",why:"관점 A "+c.total+"개 — 1~2개"}; return {result:"한 단계 아래 · Type4 수준",why:"관점 A "+c.total+"개 — 0개"}; } },
};
const TYPE_PARTS = {1:[10],2:[5,5,5],3:[5,5,5],4:[5,4],5:[4]};
const TYPE_DESC = {
  1:"Type1 · 단어 쓰기 · 10문항 (1파트)",
  2:"Type2 · 문장 배열 · 15문항 (3파트)",
  3:"Type3 · 질문에 답하기 · 15문항 (3파트)",
  4:"Type4 · 문단 쓰기 · 9문항 (2파트)",
  5:"Type5 · 에세이 쓰기 · 관점 4개 (1파트)",
};

/* ---------- 라이팅 Type 선택 + 문항별 채점 입력화면(V2 전용) ---------- */
/* L1~L4 레벨이 올라갈수록 더 어려운 Type을 본다고 보고 임의로 매핑했다 — 실제로
   "1차 인터뷰에서 정한 Type"을 넘겨받는 경로가 아직 없어서(이 화면엔 그 정보가
   안 들어온다), 선생님이 직접 맞는 Type으로 바꿀 수 있게 버튼을 다 열어 둔다.
   이 매핑이 틀렸으면 아래 한 줄만 고치면 된다. */
function chessWritingDefaultType(examKey) {
  const m = { I1: 1, D1: 1, D2: 2, D3: 2, D4: 3, L1: 3, L2: 4, L3: 4, L4: 5 };
  return m[String(examKey || "").toUpperCase()] || 2;
}
let CHESS_WRITING_TYPE = null;

function buildChessWritingSection(examKey, savedType, savedGrades) {
  /* 저장된 값 > 목록에서 고른 유형(?wtype=) > 시험지별 기본값 */
  const pickedType = parseInt((window.__LT_ENTRY && window.__LT_ENTRY.wtype) || "", 10);
  CHESS_WRITING_TYPE = savedType || ((pickedType >= 1 && pickedType <= 5) ? pickedType : chessWritingDefaultType(examKey));
  const typeBtns = [1, 2, 3, 4, 5].map(n =>
    `<button type="button" class="chess-wtype-btn${n === CHESS_WRITING_TYPE ? " active" : ""}" onclick="chessPickWritingType(${n})">Type${n} · ${esc(TYPE_TITLE[n])}</button>`
  ).join("");
  return `
    <div class="chess-section">
      <h3>Writing 평가 — Type 선택 (1차 인터뷰에서 정한 Type으로 바꿔서 채점하세요)</h3>
      <p class="muted" id="chess-wtype-desc">${esc(TYPE_DESC[CHESS_WRITING_TYPE])}</p>
      <div class="chess-wtype-row" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">${typeBtns}</div>
      <div id="chess-writing-items"></div>
      <p class="muted" id="chess-writing-counts" style="margin-top:10px; font-weight:700;"></p>
    </div>
  `;
}
function chessPickWritingType(n) {
  CHESS_WRITING_TYPE = n;
  document.querySelectorAll(".chess-wtype-btn").forEach((b, i) => b.classList.toggle("active", i + 1 === n));
  const descEl = document.getElementById("chess-wtype-desc");
  if (descEl) descEl.textContent = TYPE_DESC[n];
  renderChessWritingItems(n);
}
function renderChessWritingItems(n, savedGrades) {
  const mount = document.getElementById("chess-writing-items");
  if (!mount) return;
  let serial = 0, html = "";
  WRITING_DATA[n].parts.forEach(part => {
    let rows = "";
    part.items.forEach(it => {
      serial++;
      const g = (savedGrades && savedGrades[serial - 1]) || "";
      rows += `<tr class="wr-item" data-grade="${g}">
        <td class="no">${serial}</td>
        <td class="content"><span class="word">${esc(it.w)}</span><span class="desc">${esc(it.d)}</span></td>
        <td><div class="wr-opts">
          ${["A", "B", "C"].map(gr => `<button type="button" class="wr-opt ${gr}${g === gr ? " sel" : ""}" onclick="chessPickWritingGrade(this,'${gr}')">${gr}</button>`).join("")}
        </div></td>
      </tr>`;
    });
    html += `<div class="wr-part">
      <div class="wr-banner">채점 영역 — ${esc(part.label)}</div>
      <div class="wr-crit3">
        <div class="cell cA"><b>A 스스로 해냄</b>${esc(part.rubric.A)}</div>
        <div class="cell cB"><b>B 부분적으로 함</b>${esc(part.rubric.B)}</div>
        <div class="cell cC"><b>C 못함</b>${esc(part.rubric.C)}</div>
      </div>
      ${part.note ? `<div class="wr-part-note">※ ${esc(part.note)}</div>` : ""}
      <table class="wr-item-table"><tbody>${rows}</tbody></table>
    </div>`;
  });
  mount.innerHTML = html;
  chessUpdateWritingCounts();
}
function chessPickWritingGrade(btn, g) {
  const item = btn.closest(".wr-item");
  item.setAttribute("data-grade", g);
  item.querySelectorAll(".wr-opt").forEach(o => o.classList.remove("sel"));
  btn.classList.add("sel");
  chessUpdateWritingCounts();
}
function chessWritingCountsFromGrades(n, gradesArr) {
  const c = { A: 0, B: 0, C: 0, total: 0, marked: 0, partA: [], byGrade: { A: [], B: [], C: [] } };
  let idx = 0;
  (TYPE_PARTS[n] || []).forEach(len => {
    let pa = 0;
    for (let i = 0; i < len; i++) {
      const v = gradesArr[idx] || "";
      const no = String(idx + 1);
      idx++;
      if (v) { c[v]++; c.marked++; c.byGrade[v].push(no); if (v === "A") { c.total++; pa++; } }
    }
    c.partA.push(pa);
  });
  return c;
}
function collectChessWritingGrades() {
  const items = Array.from(document.querySelectorAll("#chess-writing-items .wr-item"));
  const grades = items.map(el => el.getAttribute("data-grade") || "");
  return { type: CHESS_WRITING_TYPE, grades };
}
function chessUpdateWritingCounts() {
  const el = document.getElementById("chess-writing-counts");
  if (!el) return;
  const { grades } = collectChessWritingGrades();
  const c = chessWritingCountsFromGrades(CHESS_WRITING_TYPE, grades);
  el.textContent = c.marked ? `A ${c.A} · B ${c.B} · C ${c.C}` : "문항마다 A/B/C를 표시하면 집계가 나와요.";
}

/* ---------- 성적표 Writing 영역(V2) — 문항별 실제 채점 결과 그대로 보여준다.
   feedbackLinesHTML 원본 포팅. STUDENT_NAME(목업 전역) 대신 studentName 인자를 쓴다. ---------- */
function chessWritingFeedbackHTML(n, c, mode, studentName){
  const P = mode==='parent';
  const ab = PART_ABILITY[n];
  let best=-1,bestR=-1,worst=-1,worstR=2;
  TYPE_PARTS[n].forEach((len,i)=>{
    const a=c.partA[i], r=a/len;
    if(r>bestR){bestR=r;best=i;}
    if(len-a>0 && r<worstR){worstR=r;worst=i;}
  });
  const evid = c.byGrade.C.concat(c.byGrade.B).slice(0,3);
  const evidTxt = (!P && evid.length) ? " ("+evid.join(",")+"번)" : "";
  const total = TYPE_PARTS[n].reduce((a,b)=>a+b,0);
  const pct = Math.round(c.total/c.marked*100);
  const seedKey = "t"+n;

  if(P){
    const title = TYPE_TITLE[n];
    let l1 = chessPick([
      studentName+" 학생은 이번 '"+title+"' 평가에서 총 "+total+"문항 중 "+c.total+"문항을 혼자 힘으로 완성했어요.",
      studentName+" 학생은 이번 '"+title+"' 평가에 참여해 "+total+"문항 가운데 "+c.total+"문항에서 좋은 결과를 보여 주었어요.",
      studentName+" 학생은 이번 '"+title+"' 평가에서 "+total+"문항 중 "+c.total+"문항을 스스로 해내는 모습을 보여 주었어요.",
      studentName+" 학생의 이번 '"+title+"' 평가에서 보여 준 노력이 "+total+"문항 중 "+c.total+"문항의 좋은 결과로 이어졌어요.",
      studentName+" 학생은 이번 '"+title+"' 평가 "+total+"문항 중 "+c.total+"문항에서 자기 힘으로 문제를 풀어 냈어요.",
      studentName+" 학생의 이번 '"+title+"' 평가 결과는 "+total+"문항 중 "+c.total+"문항을 혼자 완성할 수 있을 만큼 준비가 되어 있음을 보여 주었어요."
    ], c, "s1");
    if(c.B || c.C) l1 += " (B "+c.B+"개 · C "+c.C+"개)";
    l1 = "<span class=\"ln\">"+l1+"</span>";

    let l2 = (TYPE_PARTS[n].length > 1 && best>=0 && bestR>0)
      ? "<span class=\"ln\"><b>강점</b> '"+ab[best]+"' — "+chessPick(EXPERT[n+"-"+best].stP, c, seedKey+"stP"+best)+"</span>" : "";

    let l3;
    if(worst>=0){
      const lead = chessPick([
        "한편 '"+ab[worst]+"' 부분은 이 평가에서 드러난 발전 지점이에요. ",
        "한편 '"+ab[worst]+"' 부분에서 조금만 더 나아지면 좋겠어요. ",
        "앞으로 '"+ab[worst]+"' 부분을 함께 발전시켜 보면 좋겠어요. ",
        "'"+ab[worst]+"' 부분은 지금 채워 나가면 가장 효과가 큰 영역이에요. ",
        "앞으로 '"+ab[worst]+"' 부분에 조금 더 힘을 실어 주면 좋겠어요. "
      ], c, "w1");
      l3 = "<span class=\"ln\"><b>보완</b> "+lead+chessPick(EXPERT[n+"-"+worst].gwP, c, seedKey+"gwP"+worst)+"</span>";
    }else{
      l3 = "<span class=\"ln\">"+chessPick(["모든 영역에서 골고루 좋은 모습을 보여 주었어요!","어떤 영역에서도 흔들림 없는 수행을 보여 주었어요.","전 영역에서 안정적으로 자기 힘을 발휘했어요!"], c, "n1")+"</span>";
    }

    const ratio = c.marked ? c.total/c.marked : 0;
    const closeCls = ratio >= 0.7 ? "up" : (ratio >= 0.4 ? "mid" : "down");
    const l4 = "<span class=\"ln\">"+chessPick(CLOSE_P[closeCls], c, "close")+"</span>";

    return [l1,l2,l3,l4].filter(Boolean).join("");
  }

  let l1 = "<span class=\"ln\">수행률 "+pct+"% — 총 "+total+"문항 중 <b>A</b> "+c.total+" <b>B</b> "+c.B+" <b>C</b> "+c.C+"</span>";
  let l2 = (TYPE_PARTS[n].length > 1 && best>=0 && bestR>0)
    ? "<span class=\"ln\"><b>강점</b> '"+ab[best]+"' — "+chessPick(EXPERT[n+"-"+best].stT, c, seedKey+"stT"+best)+"</span>" : "";
  let l3 = (worst>=0)
    ? "<span class=\"ln\"><b>보완</b> '"+ab[worst]+"'"+evidTxt+" — "+chessPick(EXPERT[n+"-"+worst].gwT, c, seedKey+"gwT"+worst)+"</span>"
    : "<span class=\"ln\">"+chessPick(["전 영역에서 안정적인 수행을 보였습니다.","전 영역에 걸쳐 일관된 수행 수준이 확인되었습니다."], c, "nT")+"</span>";
  return [l1,l2,l3].filter(Boolean).join("");
}

/* 2026-10-24 — 부장님: "볼드체 밑에 적힌 작은 글씨 때문에 글씨를 못 키우는
   거면, 그걸 옆으로 적어달라"(인쇄물에 손글씨로 표시해서 전달받음). 전엔 제목
   (word, 볼드)과 설명(desc, 작은 글씨)이 위아래로 두 줄이었다 — 그래서 문항
   한 줄 높이가 늘 두 줄 몫이었고, 그만큼 전체가 자주 넘쳐서 zoom이 많이
   줄었다. .chess-report-item-text에 flex-wrap을 걸어서 제목 뒤에 설명이
   같은 줄로 바로 이어 붙게(한 줄에 안 들어가면 그때만 다음 줄로) 바꿨다 —
   문항 한 줄이 대부분 한 줄 높이로 줄어서, 같은 예산 안에서 글자를 덜
   줄여도(zoom이 덜 걸려도) 된다. */
/* 2026-11-02 — 운영자: "a~d까지 입력하는것들은 그냥 성적표 화면에서도 수정가능하게" —
   Writing(V2) 문항별 A/B/C 동그라미도 눌러서 바로 바꿀 수 있게 했다. 점(dot) 모양·
   크기는 그대로고 onclick만 더해서 인쇄 레이아웃에는 영향이 없다. */
function chessRenderReportItemRowV2(serial, it, grade) {
  return `<div class="chess-report-item-row">
    <div class="chess-report-item-no">${serial}</div>
    <div class="chess-report-item-text"><span class="chess-report-item-word">${esc(it.s || it.w)}</span><span class="chess-report-item-desc">${esc(it.sd || it.d)}</span></div>
    <div class="chess-report-item-grades">
      ${["A", "B", "C"].map(g => `<div class="chess-report-item-dot${grade === g ? " sel " + g : ""}" onclick="chessEditWritingItemGrade(${serial},'${g}')" title="클릭하면 이 등급으로 바뀝니다">${g}</div>`).join("")}
    </div>
  </div>`;
}
/* PART 카드 — SCORE 박스(파트 대표 등급) 없음. 파트 하나를 등급 하나로 평균 내지 않는다
   (레벨 판정은 Type 전체 A개수로만 한다) — 목업 그대로.
   compact(I1 + Writing Type2·3 전용)면 문항을 2열로 배치해서 세로를 더 줄인다 —
   TEST02를 한 줄로 눕혀도 여전히 1페이지 아래가 많이 비어서(운영자 스크린샷,
   2026-10-24: "그러면 저렇게 큰 빈공간이 생기면 테스트 3를 한번 꾸역꾸역
   넣어볼 생각을 했어야지"), 글자를 더 줄이는 대신(가독성 떨어짐) 문항 15개를
   가로로 펼쳐서 세로 길이를 줄이는 쪽을 택했다. */
function chessRenderWritingPartCardHTMLV2(part, itemRows, compact) {
  return `<div class="chess-report-card chess-writing-part-card">
    <div class="chess-report-card-title chess-report-card-title--top">${esc(part.label)}</div>
    <table class="chess-report-criteria-table chess-report-criteria-table--fixed chess-writing-rubric">
      <tbody>
        <tr><td class="chess-report-criteria-grade">A</td><td class="chess-report-criteria-desc">${esc(part.rubric.A)}</td></tr>
        <tr><td class="chess-report-criteria-grade">B</td><td class="chess-report-criteria-desc">${esc(part.rubric.B)}</td></tr>
        <tr><td class="chess-report-criteria-grade">C</td><td class="chess-report-criteria-desc">${esc(part.rubric.C)}</td></tr>
      </tbody>
    </table>
    <div style="margin-top:8px" class="${compact ? "chess-items-2col" : ""}">${itemRows}</div>
  </div>`;
}
/* 성적표의 Writing 섹션(V2) — rubrics.writing = {type, grades(실제 채점값 배열)} 을 받아서
   문항별 실제 결과 그대로 그린다(목업처럼 데이터에 박힌 데모 등급이 아니라 진짜 채점값). */
function renderChessReportWritingV2(writingState, studentName, compact) {
  const n = writingState && writingState.type;
  const grades = (writingState && writingState.grades) || [];
  if (!n || !WRITING_DATA[n]) return "";
  const c = chessWritingCountsFromGrades(n, grades);

  let serial = 0;
  const cards = WRITING_DATA[n].parts.map(part => {
    const itemRows = part.items.map(it => {
      const g = grades[serial] || "";
      const row = chessRenderReportItemRowV2(serial + 1, it, g);
      serial++;
      return row;
    }).join("");
    return chessRenderWritingPartCardHTMLV2(part, itemRows, compact);
  }).join("");

  return `
    <div class="chess-report-combined-section">
      <div class="chess-report-section-title">TEST03. Writing · ${esc(TYPE_DESC[n])}</div>
      ${cards}
      <div class="chess-report-feedback-box${compact ? " chess-feedback-compact" : ""}">
        <div class="chess-report-feedback-title">Overall Feedback</div>
        <div class="lt-count-box"${compact ? "" : ' style="margin-bottom:14px"'}>
          <div class="c cA"><b>${c.A}</b><span>A</span></div>
          <div class="c cB"><b>${c.B}</b><span>B</span></div>
          <div class="c cC"><b>${c.C}</b><span>C</span></div>
        </div>
        <div class="chess-report-subcopy" style="margin-bottom:0">${chessWritingFeedbackHTML(n, c, "parent", studentName).replace(/<span class="ln">/g, '<span class="ln" style="display:block;margin-bottom:4px">')}</div>
      </div>
    </div>`;
}

/* 2026-10-24 — 운영자: "라이팅은 한장에 다 나오게 해달라고 했잖아. 근데 파트3을
   다음장으로 빼도 되니까 진짜 크게 한눈에 잘 보이게 해달래" — "무조건 1페이지"
   요구를 철회하고 "크고 잘 보이는 게 먼저, 안 들어가면 넘어가도 됨"으로 바뀌었다.
   그래서 전체를 줄이는 zoom(--chess-writing-zoom)을 버리고, 글자는 키운 크기
   그대로 두고 대신 다시 "안 들어가는 덩어리부터 다음 페이지로"(덩어리=제목+파트1,
   파트2, 파트3, Overall Feedback 각각) 쪼갠다. 예전 압축 시절 쓰던 방식과 같지만,
   이제는 "1페이지에 다 넣어야 한다"는 압박이 없어서 글자를 줄일 필요가 없다 —
   그냥 큰 글자로 들어가는 데까지 채우고, 안 들어가면 다음 페이지(필요하면 그
   다음 페이지까지도)로 넘긴다. */
function chessMeasurePrintBreaks() {
  const page = document.querySelector(".chess-report-page:not(.chess-report-cover)");
  const writingSection = document.querySelector(".chess-report-combined-section:has(.chess-writing-rubric)");
  const page1Block = document.querySelector(".chess-report-page1-block");
  if (!page || !writingSection) return;

  let printCssText = "";
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    if (!rules) continue;
    for (const rule of rules) {
      if (rule.media && /print/i.test(rule.conditionText || rule.media.mediaText || "")) {
        for (const inner of rule.cssRules) printCssText += inner.cssText + "\n";
      }
    }
  }
  const styleEl = document.createElement("style");
  styleEl.textContent = printCssText + `
    html, body { width: 210mm !important; }
    .chess-report-page { min-height: auto !important; padding: 7mm 7mm 8mm !important; box-sizing: border-box; width: 210mm !important; }
  `;
  document.head.appendChild(styleEl);

  try {
    /* pageTop(.chess-report-page 테두리 맨 위)부터 재니까 그 안의 위쪽 패딩(7mm)은
       이미 측정값에 포함돼 있다 — A4 인쇄 가능 영역(297-7-7=283mm)에서 밑에 남길
       여백(8mm)만 한 번 더 빼면 된다. */
    const PAGE_BUDGET_PX = (297 - 7 - 7 - 8) * (96 / 25.4);

    const pageTop = page.getBoundingClientRect().top;
    const parts = Array.from(writingSection.querySelectorAll(".chess-writing-part-card"));
    const feedbackBox = writingSection.querySelector(".chess-report-feedback-box");
    const titleEl = writingSection.querySelector(".chess-report-section-title");

    /* 이전 판정을 지우고 "안 끊긴 원래 모양"부터 다시 잰다. */
    writingSection.classList.remove("force-break");
    parts.forEach(p => p.classList.remove("chess-part-break"));
    if (feedbackBox) feedbackBox.classList.remove("chess-part-break");

    const y = el => el.getBoundingClientRect().top - pageTop;
    const yb = el => el.getBoundingClientRect().bottom - pageTop;

    /* 제목+파트1을 한 덩어리로(제목이 혼자 남는 "고아 줄" 방지), 그 뒤 파트들과
       Overall Feedback 박스를 각각 하나의 덩어리로 보고, TEST03이 시작되는 새
       페이지의 맨 위부터 순서대로 "지금까지 채운 만큼 + 이 덩어리"가 한 페이지
       분량을 넘는지 봐서, 넘는 첫 덩어리부터만 또 다음 페이지로 보낸다. */
    const chunks = [];
    if (parts.length) {
      chunks.push({ el: parts[0], top: y(titleEl), bottom: yb(parts[0]) });
      for (let i = 1; i < parts.length; i++) chunks.push({ el: parts[i], top: y(parts[i]), bottom: yb(parts[i]) });
    }
    if (feedbackBox) chunks.push({ el: feedbackBox, top: y(feedbackBox), bottom: yb(feedbackBox) });

    /* 소수점 아래 반올림 오차 때문에 실제로는 들어가는데 넘친다고 판정되는 경우를
       대비한 아주 작은 여유. */
    const ROUNDING_TOLERANCE_PX = 2;
    let cursor = 0; // TEST03은 항상 새 페이지 맨 위부터 시작
    chunks.forEach((chunk, i) => {
      const height = chunk.bottom - chunk.top;
      const gap = i === 0 ? 0 : Math.max(0, chunk.top - chunks[i - 1].bottom);
      if (i > 0 && cursor + gap + height > PAGE_BUDGET_PX + ROUNDING_TOLERANCE_PX) {
        chunk.el.classList.add("chess-part-break"); // 이 덩어리부터만 새 페이지로
        cursor = height;
      } else {
        cursor += gap + height;
      }
    });
    writingSection.classList.add("force-break"); // TEST03은 무조건 새 페이지

    /* 페이지1(제목~TEST02+Grammar)은 그대로 "넘칠 때만 비율만큼 축소" 유지 —
       이번 요청은 라이팅(TEST03)에 대한 것이라 여긴 안 건드린다. */
    if (page1Block) {
      page1Block.style.removeProperty("--chess-page1-zoom");
      const SAFETY_PX = 10;
      const p1Height = page1Block.getBoundingClientRect().height;
      const p1Zoom = Math.min(1, (PAGE_BUDGET_PX - SAFETY_PX) / p1Height);
      page1Block.style.setProperty("--chess-page1-zoom", p1Zoom.toFixed(4));
    }
  } finally {
    styleEl.remove();
  }
}

/* 성적표가 그려지자마자(renderChessReport 끝에서) chessMeasurePrintBreaks()를 한 번
   불러두지만, 그 시점엔 Pretendard 웹폰트가 아직 안 끝나 있을 수 있다(jsdelivr에서
   받아오는 중) — 그 상태로 재면 대체 폰트로 더 넓게/길게 잡혀서 실제로는 한 페이지에
   들어갈 내용도 "안 들어간다"고 잘못 판단해 억지로 다음 페이지로 넘겼다(운영자 지적:
   "빈공간에 다 들어갈수있음에도 불구하고 넘기고있네", 2026-10-24). 폰트가 실제로 뜨면
   (document.fonts.ready) 한 번 더 재서 확정한다.
   ⚠️ 인쇄 버튼의 onclick은 반드시 window.print()를 그대로 둬야 한다 — integration.js의
   injectSaveBtn()이 onclick 글자에 "print()"가 있는 버튼 옆에 "레벨 수정"·"결과 저장"
   버튼을 끼워 넣는데, 한 번 chessPrintReport() 같은 다른 이름으로 바꿨다가 그 글자가
   없어져서 전 분원 성적표에서 두 버튼이 통째로 사라졌었다(운영자 지적: "전분원 성적표
   저장하기 버튼이 사라졌어", 2026-10-24). 그래서 버튼은 그대로 두고 beforeprint
   이벤트(Ctrl+P도 포함)로만 건다 — async로 폰트를 기다릴 순 없지만, 렌더 직후에도
   한 번 미리 기다렸다가 재두면(아래) 보통 그때 이미 폰트가 와 있어서 실용적으로 충분하다. */
window.addEventListener("beforeprint", () => {
  if (document.querySelector(".chess-writing-rubric")) chessMeasurePrintBreaks();
});

/* 새 레벨 배정표 — "분원공유용_CHESS New PT 배정기준표_202402.xlsx"의 성적처리(반배정)기준표
   시트 그대로. 점수 구간이 아니라 "이 점수 이상이면 이 레벨" 식 커트라인 누적 방식.
   2026-11-02 — 운영자: "DSA1, DSA2 이런식으로 레벨 나오게 하지말고 DSA,DSB 이런식으로
   뒤에 숫자 다 빼" + "레벨 체계 자체를 병합"(세부 1/2단계 구분 없이 큰 레벨 하나로).
   그래서 라벨에서 끝자리 숫자를 뺐다(IS1/IS2→IS, DSA1/DSA2→DSA …) — 커트라인 점수
   자체는 그대로 둬서, 같은 레벨 안에서 더 높은 점수를 받으면 다음 레벨로 넘어가는
   로직은 안 바뀐다. (반 이름의 진짜 DSA1/DSA2 같은 반 구분은 건드린 적 없음 — 이건
   레벨테스트 결과가 "추천하는 레벨"만 단순화한 것이고, 실제 어느 반에 넣을지는
   그대로 사람이 정한다.) */
const CHESS_LEVEL_TABLE_V2 = {
  I1: [[0, "미배정"], [40, "IS"], [55, "IS"], [91, "DSA"]],
  D1: [[0, "미배정"], [55, "DSA"], [67, "DSA"], [79, "DSB"]],
  D2: [[0, "미배정"], [55, "DSB"], [67, "DSB"], [79, "DSC"]],
  D3: [[0, "미배정"], [55, "DSC"], [67, "DSC"], [79, "DSD"]],
  D4: [[0, "미배정"], [55, "DSD"], [67, "DSD"], [79, "LSA"]],
  L1: [[0, "미배정"], [55, "LSA"], [67, "LSA"], [79, "LSB"]],
  L2: [[0, "미배정"], [55, "LSB"], [67, "LSB"], [79, "LSC"]],
  L3: [[0, "미배정"], [55, "LSC"], [67, "LSC"], [79, "LSD"]],
  L4: [[0, "미배정"], [61, "LSD"], [76, "LSD"], [91, "MSA"]]
};
/* 레벨 수정 드롭다운용 전체 레벨 목록.
   2026-11-02 — 운영자: "미배정으로 뜨면 드롭다운에 미배정만 나온다" 버그 발견(원래
   온갖 레벨이 다 나오게 설계했었는데, 자동배정이 미배정일 때만 예외로 미배정 하나만
   돌려주고 있었다) + "서수원분원처럼 걍 모든 레벨 다 뜨게 해줘야됨" — 그래서 자동배정
   앞뒤로 2단계만 보여주던 슬라이딩 윈도(예전 CHESS_V2_GLOBAL_LEVELS)를 버리고, 기존
   CHESS(getLevelOptions)와 똑같이 항상 전체 목록 + 미배정 + interview를 보여준다. */
const CHESS_V2_LEVEL_OPTIONS = [
  "미배정", "interview", "IS", "DSA", "DSB", "DSC", "DSD", "LSA", "LSB", "LSC", "LSD", "MSA"
];
function chessV2LevelOptions(autoLevel) {
  return CHESS_V2_LEVEL_OPTIONS;
}
/* I1·D1~L4 공통 "정답 조회" 창구. 기존 CHESS_ANSWER_KEY[examName] 직접 참조를
   전부 이걸로 바꿔서, 탕정분원일 때만 새 정답(CHESS_ANSWER_KEY_I1/_V2)을 돌려주고
   다른 분원은 예전처럼 CHESS_ANSWER_KEY(원본, 안 건드림)를 그대로 받는다. */
function chessAnswerKeyFor(examName) {
  const t = String(examName || "").toUpperCase();
  if (t === "I1") return CHESS_ANSWER_KEY_I1;
  if (isChessV2()) return CHESS_ANSWER_KEY_V2[t + "__V2"] || CHESS_ANSWER_KEY[t];
  return CHESS_ANSWER_KEY[t];
}
function getChessLevelV2(score, examName) {
  const table = CHESS_LEVEL_TABLE_V2[String(examName || "").toUpperCase()];
  if (!table) return "미배정";
  let lv = table[0][1];
  for (const [min, label] of table) { if (score >= min) lv = label; }
  return lv;
}

const CHESS_GRAMMAR_KEY = {
  D: [
    "studies",
    "doesn't drink",
    "Did / read",
    "to talk",
    "What",
    "How often",
    "better",
    "were",
    "Is / having or eating",
    "Aren't / going to"
  ],
  L: [
    "harder",
    "plans",
    "much",
    "shocking",
    "sad",
    "drums or There is",
    "says",
    "will ->did or in 2014제거",
    "It is / to use",
    "able to read"
  ]
};
const CHESS_GRAMMAR_LABELS = {
  D: [
    "일반동사 현재시제 사용",
    "일반동사 부정문",
    "일반동사 과거시제 의문문",
    "To 부정사 명사적용법 (목적어의 쓰임)",
    "의문대명사 what의 쓰임",
    "의문부사 how의 쓰임",
    "불규칙 비교급의 형태",
    "과거 be동사 수일치",
    "현재진행형 의문문",
    "미래시제의 표현"
  ],
  L: [
    "비교급과 최상급의 형태",
    "To 부정사 명사적 용법 (목적어의 쓰임)",
    "수량형용사 many / much",
    "감정형용사의 형태와 의미",
    "형용사와 부사의 역할",
    "셀 수 있는 명사의 표현",
    "현재시제 일반동사 단순형 표현",
    "미래시제 일치",
    "to부정사의 가주어, 진주어 쓰임",
    "Can의 유사표현"
  ]
};
let LAST_CHESS_SESSION = null;
let CURRENT_CHESS_EXAM_KEY = "";

function getChessLevel(score, testType) {
  const s = Number(score);
  const t = String(testType || "").trim().toUpperCase();

  if (Number.isNaN(s)) return "미배정";

  /* I1은 신규라 기존 등급표에 아예 없고, 탕정분원이면 D1~L4도 새 등급표를 쓴다.
     다른 분원은 이 if를 안 타므로 기존 CHESS_LEVEL_RULES 그대로. */
  if (t === "I1" || isChessV2()) return getChessLevelV2(s, t);

  const rules = CHESS_LEVEL_RULES[t];
  if (!rules) return "미배정";

  for (const rule of rules) {
    if (s >= rule.min && s <= rule.max) return rule.level;
  }

  return "미배정";
}

function normalizeChessAnswer(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[.,]/g, "");
}
/* CHESS 답안 입력 즉시 정오답 색칠 (정답 비교는 normalizeChessAnswer 기준)
   paintCell(common.js)은 !important로 색을 강제 지정 */
function markChessAns(input, correctVal, altVal) {
  const v = (input.value || "").trim();
  if (v === "" || correctVal == null || correctVal === "") return paintCell(input, "");
  const alts = altVal ? String(altVal).split("|") : [];
  paintCell(input, chessAnswerMatches(v, correctVal, alts) ? "ok" : "no");
}
/* 저장된(미리 채워진) CHESS 답안도 열 때 색칠 */
function markAllChess() {
  document.querySelectorAll('input[id^="chess-q-"]').forEach(el => markChessAns(el, el.dataset ? el.dataset.ans : null, el.dataset ? el.dataset.alt : ""));
  if (typeof markAns === "function") document.querySelectorAll('input[id^="chess-g-"]').forEach(el => markAns(el, "1"));
}

function getChessMeta(examName) {
  const t = String(examName || "").toUpperCase();
  /* 새 시험지는 서술형 문법 10문항이 없어졌다(CLAUDE.md "지금 하는 일" 참고) — 탕정분원일
     때만 hasGrammar를 꺼서 입력화면·채점·성적표에서 그 섹션이 통째로 안 보이게 한다.
     다른 분원은 이 조건이 false라 예전 그대로 서술형 문법이 나온다. */
  const grammarOff = t === "I1" || isChessV2();
  return {
    isDType: /^D[1-4]$/.test(t),
    isLType: /^L[1-4]$/.test(t),
    hasGrammar: !grammarOff && (t === "D3" || t === "D4" || /^L[1-4]$/.test(t)),
    grammarType: (t === "D3" || t === "D4") ? "D" : (/^L[1-4]$/.test(t) ? "L" : null)
  };
}

function getChessQuestionCount(examName) {
  const list = chessAnswerKeyFor(examName);
  return Array.isArray(list) ? list.length : 0;
}

function buildChessAnswerInputs(examName) {
  const count = getChessQuestionCount(examName);
  if (!count) return `<p class="muted">답안 데이터가 없습니다.</p>`;
  const key = chessAnswerKeyFor(examName) || [];
  const hasGrammar = getChessMeta(examName).hasGrammar;
  const v2Active = String(examName || "").toUpperCase() === "I1" || isChessV2();
  const hasAnySubj = v2Active && Array.from({ length: count }).some((_, i) => chessIsSubjV2(examName, i));

  return `
    ${hasAnySubj ? `
    <p class="muted" style="background:#fff8e1; border:1px solid #f5d365; border-radius:10px; padding:8px 12px; margin-bottom:10px;">
      💡 노란 테두리 칸(주관식)은 정답을 그대로 입력해도, 그냥 "1"이라고만 입력해도 정답으로 인정돼요.
    </p>` : ""}
    <div class="answer-list">
      ${Array.from({ length: count }).map((_, i) => `
        <div class="answer-row simple${v2Active && chessIsSubjV2(examName, i) ? " chess-subj" : ""}">
          <div class="question-no">${i + 1}</div>
          <input
            id="chess-q-${i + 1}"
            type="text"
            class="answer-input"
            autocomplete="off"
            data-ans="${esc(key[i] == null ? "" : key[i])}"
            data-alt="${esc(chessAltFor(examName, i).join("|"))}"
            oninput="markChessAns(this, this.dataset.ans, this.dataset.alt)"
            onkeydown="moveLinear(event,'chess-q',${i + 1},${count},'${hasGrammar ? "chess-g-1" : ""}')"
          >
          <div class="answer-meta">답안</div>
        </div>
      `).join("")}
    </div>
  `;
}

function buildChessGrammarInputs(examName) {
 const meta = getChessMeta(examName);
  if (!meta.hasGrammar) return "";

  const answerKey = CHESS_GRAMMAR_KEY[meta.grammarType] || [];
  const title = meta.grammarType === "D" ? "서술형 문법 (D3/D4)" : "서술형 문법 (L type)";

  return `
    <div class="chess-section">
      <h3>${title}</h3>
      <p class="muted">서술형은 맞으면 1, 틀리면 0 입력</p>

      <div class="answer-list">
        ${answerKey.map((ans, i) => `
          <div class="answer-row">
            <div class="question-no">${i + 1}</div>
            <div class="answer-meta left">${ans}</div>
            <input
              id="chess-g-${i + 1}"
              type="text"
              maxlength="1"
              class="answer-input"
              inputmode="numeric"
              oninput="onlyBinary(this)"
              onkeydown="moveLinear(event,'chess-g',${i + 1},${answerKey.length},'')"
              placeholder="0/1"
            >
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function buildChessRubricInputs(examName, savedRubrics) {
  const meta = getChessMeta(examName);

  const cleanKey = String(examName || "")
    .toUpperCase()
    .match(/[IDL][1-4]/)?.[0] || "";

  const phonicsRow = `
    <div class="answer-row">
      <div class="question-no">P</div>
      <div class="answer-meta left">Phonics 파닉스</div>
      <select id="chess-speak-phonics" class="answer-input">
        <option value="A">A</option>
        <option value="B">B</option>
        <option value="C">C</option>
        <option value="D">D</option>
      </select>
    </div>
  `;

  const d1Rows = `
    <div class="answer-row">
      <div class="question-no">L</div>
      <div class="answer-meta left">Listening 청취력</div>
      <select id="chess-speak-listening" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">V</div>
      <div class="answer-meta left">Vocabulary 어휘력</div>
      <select id="chess-speak-vocabulary" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">C</div>
      <div class="answer-meta left">Speaking - Complexity 회화 문장 수준</div>
      <select id="chess-speak-complexity" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    ${phonicsRow}
  `;

  const d2Rows = `
    <div class="answer-row">
      <div class="question-no">L</div>
      <div class="answer-meta left">Listening 청취력</div>
      <select id="chess-speak-listening" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">V</div>
      <div class="answer-meta left">Vocabulary 어휘력</div>
      <select id="chess-speak-vocabulary" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">C</div>
      <div class="answer-meta left">Speaking - Complexity 회화 문장 수준</div>
      <select id="chess-speak-complexity" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    ${phonicsRow}

    <div class="answer-row">
      <div class="question-no">RF</div>
      <div class="answer-meta left">Reading Fluency 유창성</div>
      <select id="chess-read-fluency" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">RC</div>
      <div class="answer-meta left">Reading – Complexity 문장 수준</div>
      <select id="chess-read-complexity" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">R</div>
      <div class="answer-meta left">Comprehension 이해력</div>
      <select id="chess-read-comprehension" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>
  `;

  const generalRows = `
    <div class="answer-row">
      <div class="question-no">L</div>
      <div class="answer-meta left">Listening 청취력</div>
      <select id="chess-speak-listening" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">V</div>
      <div class="answer-meta left">Vocabulary 어휘력</div>
      <select id="chess-speak-vocabulary" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">C</div>
      <div class="answer-meta left">Speaking - Complexity 회화 문장 수준</div>
      <select id="chess-speak-complexity" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">RF</div>
      <div class="answer-meta left">Reading Fluency 유창성</div>
      <select id="chess-read-fluency" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">RC</div>
      <div class="answer-meta left">Reading – Complexity 문장 수준</div>
      <select id="chess-read-complexity" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>

    <div class="answer-row">
      <div class="question-no">R</div>
      <div class="answer-meta left">Comprehension 이해력</div>
      <select id="chess-read-comprehension" class="answer-input">
        <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
      </select>
    </div>
  `;

  let speakingRows = generalRows;
  if (cleanKey === "D1" || cleanKey === "I1") speakingRows = d1Rows;
  if (cleanKey === "D2") speakingRows = d2Rows;

  const speakingHtml = `
    <div class="chess-section">
      <h3>Speaking / Reading 평가</h3>
      <div class="answer-list">
        ${speakingRows}
      </div>
    </div>
  `;

  /* 탕정분원 신규 시험지는 I1~L4 전부 Writing이 있다("I1~L4까지 싹다 라이팅" — 운영자 확인).
     예전 체스는 D1~D4엔 Writing이 없어서(hasWriting:false) 여기서 바로 return 했는데,
     V2는 그 early return을 건너뛰고 전부 Writing 섹션을 붙인다. 다른 분원은 이 조건이
     false라 D1~D4는 예전처럼 Writing 없이 그대로. */
  if (!meta.isLType && !isChessV2()) return speakingHtml;

let writingHtml = "";

if (isChessV2()) {
  const savedWriting = savedRubrics && savedRubrics.writing;
  const savedType = (savedWriting && Array.isArray(savedWriting.grades)) ? savedWriting.type : null;
  writingHtml = buildChessWritingSection(cleanKey, savedType || null, null);
} else if (meta.isLType) {
  const isL34 = cleanKey === "L3" || cleanKey === "L4";

  if (isL34) {
    writingHtml = `
      <div class="chess-section">
        <h3>Writing 평가</h3>
        <div class="answer-list">
          <div class="answer-row">
            <div class="question-no">T</div>
            <div class="answer-meta left">Task Completion</div>
            <select id="chess-write-task" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">TS</div>
            <div class="answer-meta left">Topic Sentence</div>
            <select id="chess-write-topic" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">SD</div>
            <div class="answer-meta left">Supporting Details</div>
            <select id="chess-write-details" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">O</div>
            <div class="answer-meta left">Organization</div>
            <select id="chess-write-organization" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">G</div>
            <div class="answer-meta left">Mechanics and Grammar</div>
            <select id="chess-write-grammar" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>
        </div>
      </div>
    `;
  } else {
    writingHtml = `
      <div class="chess-section">
        <h3>Writing 평가</h3>
        <div class="answer-list">
          <div class="answer-row">
            <div class="question-no">T</div>
            <div class="answer-meta left">Task Completion</div>
            <select id="chess-write-task" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">IO</div>
            <div class="answer-meta left">Ideas and Organization</div>
            <select id="chess-write-topic" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">P</div>
            <div class="answer-meta left">Paraphrasing</div>
            <select id="chess-write-details" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>

          <div class="answer-row">
            <div class="question-no">G</div>
            <div class="answer-meta left">Mechanics and Grammar</div>
            <select id="chess-write-grammar" class="answer-input">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
            </select>
          </div>
        </div>
      </div>
    `;
  }
}

return speakingHtml + writingHtml;
}
function showChessAnswerSheet() {
  const examKey = String(
    CURRENT_CHESS_EXAM_KEY ||
    LAST_CHESS_SESSION?.examName ||
    ""
  ).trim().toUpperCase();

  if (!examKey) {
    alert("시험 키가 없습니다.");
    return;
  }

  const key = chessAnswerKeyFor(examKey);

  if (!Array.isArray(key) || !key.length) {
    alert("답안 데이터 없음");
    return;
  }

  const groups = [];
  for (let i = 0; i < key.length; i += 5) {
    groups.push(key.slice(i, i + 5));
  }

  /* 새 시험지(v2·I1)에는 서술형 문법 10문항이 없다 — 예전엔 새 시험지 분원 답지에도 옛 서술형 문법 정답이 붙어 나왔다(2026-12-17 발견). */
  const grammarType = (examKey === "I1" || isChessV2()) ? null :
    (examKey === "D3" || examKey === "D4") ? "D" :
    (/^L[1-4]$/.test(examKey) ? "L" : null);

  const grammarAnswers = grammarType ? (CHESS_GRAMMAR_KEY[grammarType] || []) : [];

  const html = `
    <div class="answer-sheet-wrap">
      <div class="answer-head">
        <div>
          <div class="answer-label">CHESS ANSWER SHEET</div>
          <h2>${examKey} 답지</h2>
          <p>객관식${grammarAnswers.length ? " / 서술형 문법" : ""} 정답표</p>
        </div>
        <button type="button" class="answer-close-btn" onclick="closeAnswerModal()">닫기</button>
      </div>

      <div class="answer-section-title">객관식 답지</div>
      <div class="answer-group-grid">
        ${groups.map((group, gi) => `
          <div class="answer-group-card">
            <div class="answer-group-title">${gi * 5 + 1} ~ ${gi * 5 + group.length}</div>
            <div class="answer-chip-grid">
              ${group.map((ans, i) => `
                <div class="answer-chip">
                  <div class="answer-chip-no">${gi * 5 + i + 1}</div>
                  <div class="answer-chip-val">${ans}</div>
                </div>
              `).join("")}
            </div>
          </div>
        `).join("")}
      </div>

      ${grammarAnswers.length ? `
        <div class="answer-section-title" style="margin-top:24px;">
          서술형 문법 (${grammarType === "D" ? "D3/D4" : "L type"})
        </div>

        <div style="display:grid; gap:12px;">
          ${grammarAnswers.map((ans, i) => `
            <div style="
              background:#fff;
              border:1px solid #dbe7f3;
              border-radius:16px;
              padding:14px 16px;
              box-shadow:0 6px 16px rgba(15,23,42,0.04);
            ">
              <div style="
                font-size:13px;
                font-weight:800;
                color:#6b7c93;
                margin-bottom:6px;
              ">${i + 1}번</div>

              <div style="
                font-size:17px;
                font-weight:800;
                color:#1f5d96;
                line-height:1.55;
                white-space:pre-wrap;
              ">${ans}</div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;

  openAnswerModalContent(html);
}
/* 2026-11-02 — 운영자: "성적입력을 다 하고 성적표를 봤는데 잘못 입력해서 다시 돌아가야
   되는데, 답안입력으로 돌아가면 기존에 적은 게 다 사라진다. 사라지면 안 돼." — 두 번째
   인자 prevEval이 있으면(채점을 이미 한 번 해서 LAST_CHESS_SESSION에 objective/grammar/
   rubrics가 들어있는 상태) 입력칸을 빈 채로 그리지 않고 그 값 그대로 채워 넣는다.
   객관식·서술형 문법·L/V/C/P 등 루브릭 select는 restoreChessInputValues()가 렌더 후에
   .value로 채우면 되지만, Writing(V2)은 타입(Type1~5)에 따라 표 자체의 행 구성이
   달라져서 렌더 "전에"(buildChessRubricInputs → buildChessWritingSection) 타입·채점을
   같이 넘겨줘야 한다 — 안 그러면 전에 고른 Type이 아니라 그 시험 기본 Type으로
   되돌아가 버린다(운영자가 말한 "라이팅 입력하는게 사라져... 예전 화면임"의 원인). */
function renderChessInput(student, prevEval) {
  const { memberCode, name, school, grade, testDate, examName } = student;
CURRENT_CHESS_EXAM_KEY = String(examName || "")
  .toUpperCase()
  .match(/[IDL][1-4]/)?.[0] || "";
  const cleanKey = String(examName || "")
  .toUpperCase()
  .match(/[IDL][1-4]/)?.[0] || "";

CURRENT_CHESS_EXAM_KEY = cleanKey;

const config = CHESS_CONFIG[cleanKey];

  if (!config) {
    alert("CHESS 시험 설정이 없습니다.");
    return;
  }

  LAST_CHESS_SESSION = prevEval
    ? { ...prevEval, memberCode, name, school, grade, testDate, examName }
    : { memberCode, name, school, grade, testDate, examName };

  app.innerHTML = `
    <h1>${examName}</h1>
    <p class="muted" style="margin-bottom:12px;">
      <strong>${name}</strong> · ${school} · ${grade} · ${formatDate(testDate)} · ${examName}
    </p>

   <div class="top-bar no-print sticky-actions">
  <button class="secondary" onclick="renderHome()">처음으로</button>
  <button onclick="checkChessExam()">채점하기</button>
</div>

    <div class="chess-section">
      <h3>답안 입력</h3>
      <p class="muted">답안을 그대로 입력하면 자동 채점됩니다.</p>
      ${buildChessAnswerInputs(examName)}
    </div>

    ${buildChessGrammarInputs(examName)}
    ${buildChessRubricInputs(examName, prevEval?.rubrics)}
  `;

  window.scrollTo({ top: 0, behavior: "smooth" });
  document.getElementById("chess-q-1")?.focus();
  markAllChess();
  /* buildChessWritingSection은 문항 표가 들어갈 빈 mount(#chess-writing-items)만
     HTML 문자열로 돌려준다 — 그 안쪽 내용은 실제로 DOM에 붙은 뒤에야(여기서) 채울 수 있다. */
  if (document.getElementById("chess-writing-items")) {
    const savedWriting = prevEval?.rubrics?.writing;
    const savedGrades = (savedWriting && Array.isArray(savedWriting.grades)) ? savedWriting.grades : null;
    renderChessWritingItems(CHESS_WRITING_TYPE, savedGrades);
  }
  if (prevEval) restoreChessInputValues(prevEval);
}
/* 객관식(chess-q-N)·서술형 문법(chess-g-N)·Speaking/Reading 루브릭(chess-speak-*·
   chess-read-*)·L-type Writing(chess-write-*) 입력칸을 이전 채점 결과로 채워 넣는다.
   V2 Writing(타입별 표)은 렌더 전에 이미 채워졌으니(위 renderChessInput 주석 참고)
   여기서는 안 건드린다. */
function restoreChessInputValues(prevEval) {
  (prevEval.objective?.results || []).forEach(r => {
    const el = document.getElementById("chess-q-" + r.no);
    if (el) el.value = r.user || "";
  });
  (prevEval.grammar?.results || []).forEach(r => {
    const el = document.getElementById("chess-g-" + r.no);
    if (el) el.value = String(r.binary || 0);
  });
  const sp = (prevEval.rubrics && prevEval.rubrics.speaking) || {};
  const speakIdMap = {
    listening: "chess-speak-listening",
    vocabulary: "chess-speak-vocabulary",
    complexity: "chess-speak-complexity",
    phonics: "chess-speak-phonics",
    readFluency: "chess-read-fluency",
    readComplexity: "chess-read-complexity",
    readComprehension: "chess-read-comprehension"
  };
  Object.keys(speakIdMap).forEach(k => {
    const el = document.getElementById(speakIdMap[k]);
    if (el && sp[k]) el.value = sp[k];
  });
  const w = prevEval.rubrics && prevEval.rubrics.writing;
  if (w && !Array.isArray(w.grades)) {
    ["task", "topic", "details", "organization", "grammar"].forEach(k => {
      const el = document.getElementById("chess-write-" + k);
      if (el && w[k]) el.value = w[k];
    });
  }
  markAllChess();
}
/* 채점 결과 화면(renderChessReview)·성적표 화면(renderChessReport, integration.js의
   "레벨 수정" 버튼을 거쳐 옴) 양쪽의 "답안입력으로 돌아가기"가 공통으로 쓴다 —
   LAST_CHESS_SESSION을 student 정보와 prevEval 둘 다로 넘겨서 답안이 안 날아가게 한다. */
function chessBackToInput() {
  if (!LAST_CHESS_SESSION) return;
  renderChessInput(LAST_CHESS_SESSION, LAST_CHESS_SESSION);
}

function collectChessAnswers(examName) {
  const count = getChessQuestionCount(examName);
  return Array.from({ length: count }).map((_, i) =>
    document.getElementById(`chess-q-${i + 1}`)?.value || ""
  );
}

function evaluateChessObjective(examName, userAnswers) {
  const key = chessAnswerKeyFor(examName) || [];
  const results = key.map((correctAnswer, idx) => {
    const user = userAnswers[idx] || "";
    const correct = chessAnswerMatches(user, correctAnswer, chessAltFor(examName, idx));
    return {
      no: idx + 1,
      user,
      answer: correctAnswer,
      correct,
      earned: correct ? 1 : 0
    };
  });

  const totalCorrect = results.filter(r => r.correct).length;
  const totalCount = results.length;
  const rate = totalCount ? Math.round((totalCorrect / totalCount) * 100) : 0;

  return {
    results,
    totalCorrect,
    totalCount,
    rate
  };
}

function evaluateChessGrammar(examName) {
  const meta = getChessMeta(examName);
  if (!meta.hasGrammar) {
    return {
      results: [],
      totalCorrect: 0,
      totalCount: 0,
      totalScore: 0
    };
  }

  const key = CHESS_GRAMMAR_KEY[meta.grammarType] || [];

  const results = key.map((answerText, idx) => {
    const raw = document.getElementById(`chess-g-${idx + 1}`)?.value || "0";
    const binary = raw === "1" ? 1 : 0;
    return {
      no: idx + 1,
      guide: answerText,
      binary,
      earned: binary === 1 ? 10 : 0
    };
  });

  return {
    results,
    totalCorrect: results.filter(r => r.binary === 1).length,
    totalCount: results.length,
    totalScore: results.reduce((a, b) => a + b.earned, 0)
  };
}

function collectChessRubrics(examName) {
  const meta = getChessMeta(examName);

  const rubrics = {
speaking: {
  listening: document.getElementById("chess-speak-listening")?.value || "",
  vocabulary: document.getElementById("chess-speak-vocabulary")?.value || "",
  complexity: document.getElementById("chess-speak-complexity")?.value || "",
  phonics: document.getElementById("chess-speak-phonics")?.value || "",
  readFluency: document.getElementById("chess-read-fluency")?.value || "",
  readComplexity: document.getElementById("chess-read-complexity")?.value || "",
  readComprehension: document.getElementById("chess-read-comprehension")?.value || ""
},
    writing: null
  };

  if (isChessV2()) {
    rubrics.writing = collectChessWritingGrades();
  } else if (meta.isLType) {
    rubrics.writing = {
      task: document.getElementById("chess-write-task")?.value || "",
      topic: document.getElementById("chess-write-topic")?.value || "",
      details: document.getElementById("chess-write-details")?.value || "",
      organization: document.getElementById("chess-write-organization")?.value || "",
      grammar: document.getElementById("chess-write-grammar")?.value || ""
    };
  }

  return rubrics;
}

function checkChessExam() {
  if (!LAST_CHESS_SESSION) {
    alert("학생 정보가 없습니다.");
    return;
  }

  const { examName } = LAST_CHESS_SESSION;

  const userAnswers = collectChessAnswers(examName);
  const objective = evaluateChessObjective(examName, userAnswers);
  const grammar = evaluateChessGrammar(examName);
  const rubrics = collectChessRubrics(examName);

  /* 2026-11-02 — 실제 배점을 아는 시험지는 chessTrueScore로 정확히 계산하고
     (위 chessTrueScoreRows 주석 참고), 모르는 시험지(D1, D3·D4 구버전)는 기존 방식
     (33문항 균등 배점 어림, objective.rate)을 그대로 쓴다. */
  const totalScore = chessTrueScore(examName, objective.results) ?? objective.rate;
  /* dataVersion을 찍기 전에 레벨부터 계산 — 이 시점의 isChessV2()는 아직 dataVersion이
     없으니 branch 기준으로 정확히 판단한다(위 isChessV2 주석 참고). */
  const assignedLevel = getChessLevel(totalScore, examName);
  const dataVersion = (String(examName || "").toUpperCase() === "I1" || isChessV2()) ? "v2" : "v1";

  const chessEvaluation = {
    ...LAST_CHESS_SESSION,
    examName,
    totalScore,
    assignedLevel,
    objective,
    grammar,
    rubrics,
    dataVersion
  };

  LAST_CHESS_SESSION = chessEvaluation;
  renderChessReview(chessEvaluation);
}

function renderChessReview(data) {
  const {
    memberCode, name, school, grade, testDate, examName,
    totalScore, assignedLevel, objective, grammar
  } = data;

  const answerRows = objective.results.map(r => `
    <div class="review-row ${r.correct ? "correct" : "wrong"}">
      <div class="review-no">${r.no}번</div>
      <div class="review-state">${r.correct ? "정답" : "오답"}</div>
      <div class="review-answer">내 답: ${esc(r.user || "-")}</div>
      <div class="review-correct-answer">정답: ${esc(r.answer)}</div>
    </div>
  `).join("");

  const grammarSection = grammar.results.length ? `
    <div class="chess-section">
      <h3>서술형 문법 확인</h3>
      <div class="review-grid compact-review-grid">
        ${grammar.results.map(r => `
          <div class="review-row ${r.binary === 1 ? "correct" : "wrong"}">
            <div class="review-no">${r.no}번</div>
            <div class="review-state">${r.binary === 1 ? "정답" : "오답"}</div>
            <div class="review-answer">입력: ${r.binary}</div>
            <div class="review-correct-answer">정답 기준: ${esc(r.guide)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  ` : "";

   const chessLevelOpts = (examName.toUpperCase() === "I1" || isChessV2())
     ? chessV2LevelOptions(assignedLevel)
     : getLevelOptions("", examName);
  const chessLevelSelect = chessLevelOpts.map(lv =>
    `<option value="${lv}" ${lv === assignedLevel ? "selected" : ""}>${lv}</option>`
  ).join("");

  app.innerHTML = `
    <div class="top-bar no-print sticky-actions">
      <button class="secondary" onclick="chessBackToInput()">답안입력으로 돌아가기</button>
      <button onclick="renderChessReport()">성적표 보기</button>
      <button class="secondary" onclick="renderHome()">처음으로</button>
    </div>

    <div class="top-bar no-print" style="margin-top:8px; gap:10px; align-items:center;">
      <span style="font-weight:700; color:#1f5d96;">자동 배정 레벨: <strong>${esc(assignedLevel)}</strong></span>
      <span style="color:#64748b;">→ 직접 변경:</span>
      <select onchange="overrideChessLevel(this.value)" style="font-size:15px; font-weight:700; padding:6px 12px; border-radius:10px; border:1.5px solid #1f5d96; color:#1f5d96;">
        ${chessLevelSelect}
      </select>
    </div>

    <h1>채점 결과 확인</h1>

    <p class="muted" style="margin-bottom:16px;">
      <strong>${name}</strong> · ${school} · ${grade} · ${formatDate(testDate)} · ${examName}
    </p>

    <div class="chess-summary-box kpi-style">
  <div class="kpi">
    <div class="kpi-label">총점</div>
    <div class="kpi-value">${totalScore}<span>/100</span></div>
  </div>

  <div class="kpi">
    <div class="kpi-label">레벨</div>
    <div class="kpi-value">${assignedLevel}</div>
  </div>

  <div class="kpi">
    <div class="kpi-label">객관식</div>
    <div class="kpi-value">${objective.totalCorrect}<span>/${objective.totalCount}</span></div>
  </div>

  ${grammar.results.length ? `
  <div class="kpi">
    <div class="kpi-label">서술형</div>
    <div class="kpi-value">${grammar.totalCorrect}<span>/${grammar.totalCount}</span></div>
  </div>
  ` : ""}
</div>

    <div class="chess-section">
      <h3>객관식 / 단답형 확인</h3>
      <div class="review-grid compact-review-grid">
        ${answerRows}
      </div>
    </div>

    ${grammarSection}
  `;

  window.scrollTo({ top: 0, behavior: "smooth" });
}
function overrideChessLevel(newLevel) {
  if (!LAST_CHESS_SESSION) return;
  LAST_CHESS_SESSION.assignedLevel = newLevel;
}

/* 2026-11-02 — 운영자: "a~d까지 입력하는것들은 그냥 성적표 화면에서도 수정가능하게".
   Speaking 카드·holistic Writing 카드(renderCriteriaCard)의 등급 행을 클릭하면 호출됨.
   group은 'speaking'|'writing', key는 그 항목 키(예: 'listening'). LAST_CHESS_SESSION에
   바로 써넣고 성적표를 다시 그린다 — 답안입력 화면을 거치지 않고 바로 반영된다. */
function chessEditCriteriaGrade(group, key, grade) {
  if (!LAST_CHESS_SESSION || !LAST_CHESS_SESSION.rubrics) return;
  if (!LAST_CHESS_SESSION.rubrics[group]) LAST_CHESS_SESSION.rubrics[group] = {};
  LAST_CHESS_SESSION.rubrics[group][key] = grade;
  renderChessReport();
}
/* Writing(V2) 문항별 A/B/C 점(chessRenderReportItemRowV2)을 클릭하면 호출됨. serial은
   1부터 시작하는 문항 번호 — rubrics.writing.grades 배열은 0부터라 하나 뺀다. */
function chessEditWritingItemGrade(serial, grade) {
  if (!LAST_CHESS_SESSION || !LAST_CHESS_SESSION.rubrics || !LAST_CHESS_SESSION.rubrics.writing) return;
  const grades = LAST_CHESS_SESSION.rubrics.writing.grades;
  if (!Array.isArray(grades)) return;
  grades[serial - 1] = grade;
  renderChessReport();
}

/* 2026-11-02 — 분원 선생님: "딱 봐도 리딩을 리스닝보다 못했는데 왜 성취율이 같냐"(L3).
   영역별(TEST01) 점수가 지금까지 totalScore(총점 하나)를 영역 배점 비율대로 그냥
   나눠서 보여주고 있었다 — 그래서 리스닝·리딩 배점이 똑같으면(36/36 등) 실제로
   뭘 더 맞혔든 항상 똑같은 숫자가 떴다. 운영자 PC의 "분원공유용 CHESS New PT
   배정기준표" 엑셀에서 실제 몇 번~몇 번이 어느 영역인지 확인해서(아래 getProfile의
   q: [시작문항,끝문항]), 그 범위 안 문항을 진짜로 채점해 합산한다. 문항은 기본 3점,
   그 시험지의 맨 마지막 문항(33번)만 영역 합계가 짝이 안 맞을 때 4점 — 이것도
   엑셀의 "*33번 4점" 각주로 확인된 것만 bonusQ로 표시했다. 어느 문항이 4점인지
   확정 못 한 영역(I1 Phonics, 구버전 Listening)은 배점을 문항 수로 균등하게 나눈다
   (equalDivision — 최대 1점 안팎 오차, 그래도 지금까지의 "무조건 똑같이 보임"보다는
   훨씬 정확하다). q가 없는 영역(D1, D3·D4 구버전)은 엑셀 수치와 기존 코드 수치가
   서로 달라서 — 어느 쪽이 맞는지 확인 전까지 — 손 안 대고 기존 방식(비례 역산) 그대로 둔다.
   ⚠️ 맨 위 SCORE(총점)는 그대로 둔다(레벨 컷라인과 연결돼 있어서 건드리면 파급이 큼) —
   그래서 이 표의 합계가 SCORE와 1점 안팎 차이날 수 있는데, 그건 버그가 아니라
   SCORE 자체가 문항마다 똑같은 배점으로 어림한 값이기 때문이다. */
function chessAreaEarned(results, row) {
  if (!row.q) return null;
  const [startQ, endQ] = row.q;
  const count = endQ - startQ + 1;
  const correctQs = (results || []).filter(r => r.no >= startQ && r.no <= endQ && r.correct).map(r => r.no);
  if (row.equalDivision) return (correctQs.length * row.base) / count;
  return correctQs.reduce((sum, n) => sum + ((row.bonusQ && n === row.bonusQ) ? 4 : 3), 0);
}

/* 2026-11-02 — 운영자: "SCORE(총점)도 영역별 표처럼 실제 배점으로 나와야 하는거아님?" —
   맞는 말이라 바꿨다. 맨 위 SCORE는 지금까지 33문항을 똑같은 배점으로 쳐서
   어림(objective.rate)한 값이었는데, 영역별 표(getProfile의 test01Rows)는 이제
   진짜 배점으로 계산하다 보니 SCORE랑 표 합계가 최대 1점(33번 문항) 차이났다.
   SCORE는 레벨 컷라인(getChessLevel)에 바로 쓰이는 값이라, "배점을 정확히 아는"
   시험지만(getProfile의 test01Rows에 q가 다 있는 것과 같은 기준) 진짜 배점 합계로
   바꾸고, 모르는 시험지(D1, D3·D4 구버전)는 null을 돌려줘서 기존 방식(균등 추정)을
   그대로 쓰게 한다.
   ⚠️ 여기 배점표는 getProfile()의 test01Rows와 "같은 영역·같은 배점"이어야 한다 —
   렌더링용(getProfile)엔 라벨까지 있어서 그대로 재사용을 못 하고 숫자만 따로
   들고 있다. getProfile의 test01Rows를 고치면 반드시 여기도 같이 고칠 것. */
function chessTrueScoreRows(examName) {
  const k = String(examName || "").toUpperCase().match(/[IDL][1-4]/)?.[0] || "";
  const v2 = isChessV2();
  if (k === "I1") return [
    { base: 46, q: [1, 15], equalDivision: true },
    { base: 36, q: [16, 27] },
    { base: 18, q: [28, 33] }
  ];
  if (k === "D2") return v2 ? [
    { base: 15, q: [1, 5] },
    { base: 30, q: [6, 15] },
    { base: 30, q: [16, 25] },
    { base: 25, q: [26, 33], bonusQ: 33 }
  ] : [
    { base: 46, q: [1, 15], equalDivision: true },
    { base: 36, q: [16, 27] },
    { base: 18, q: [28, 33] }
  ];
  if (k === "D3" && v2) return [
    { base: 42, q: [1, 14] },
    { base: 42, q: [15, 28] },
    { base: 16, q: [29, 33], bonusQ: 33 }
  ];
  if (k === "D4" && v2) return [
    { base: 42, q: [1, 14] },
    { base: 42, q: [15, 28] },
    { base: 6, q: [29, 30] },
    { base: 10, q: [31, 33], bonusQ: 33 }
  ];
  if (/^L[1-4]$/.test(k)) return v2 ? [
    { base: 36, q: [1, 12] },
    { base: 36, q: [13, 24] },
    { base: 15, q: [25, 29] },
    { base: 13, q: [30, 33], bonusQ: 33 }
  ] : [
    { base: 46, q: [1, 15], equalDivision: true },
    { base: 54, q: [16, 33] }
  ];
  return null; // D1, D3·D4 구버전 — 실제 배점을 모름(위 chessAreaEarned 주석 참고), 기존 방식 유지
}
function chessTrueScore(examName, objectiveResults) {
  const rows = chessTrueScoreRows(examName);
  if (!rows) return null;
  // 배점 합이 전부 100이 되도록 짜여 있어서(위 표 확인) 그대로 0~100 totalScore로 쓸 수 있다.
  return Math.round(rows.reduce((sum, row) => sum + chessAreaEarned(objectiveResults, row), 0));
}

function renderChessReport() {
  if (!LAST_CHESS_SESSION || typeof LAST_CHESS_SESSION.totalScore === "undefined") {
    alert("채점 결과가 없습니다.");
    return;
  }

  const data = LAST_CHESS_SESSION;
  const {
    name, school, grade, testDate, examName,
    totalScore, assignedLevel, objective, grammar, rubrics
  } = data;

  const cleanKey = String(examName || "")
    .toUpperCase()
    .match(/[IDL][1-4]/)?.[0] || "";

  function getProfile() {
    if (cleanKey === "I1") {
      /* I1은 신규 시험지라 TEST01 영역이 D1(듣기/읽기 2영역)과 다르게 3영역으로 나뉜다.
         말하기 루브릭(Speaking)은 D1과 같은 4개 항목을 그대로 쓴다.
         2026-10-28 운영자 확인: base는 문항 개수(15/12/6)가 아니라 실제 배점이어야 한다.
         "분원공유용 CHESS New PT 배정기준표"의 "영역별 총점" 시트를 보면 I1은
         "시험지·영역 구성 변경 없음"이라 2017년 원래 배점인 46/36/18을 그대로 쓴다
         (15문항*3점(1문항4점)=46 / 12문항*3점=36 / 6문항*3점=18). 문항 개수(15/12/6)를
         그대로 배점으로 썼던 게 D2가 예전에 겪었던 것과 같은 종류의 착오였다. */
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: [
          { label: "Phonics", base: 46, q: [1, 15], equalDivision: true },
          { label: "Vocabulary & Expression", base: 36, q: [16, 27] },
          { label: "TPR", base: 18, q: [28, 33] }
        ],
        speaking: [
          {
            key: "listening",
            title: "Listening 청취력",
            grades: {
              A: "대부분 질문에 대해 잘 알아듣고 이해합니다.",
              B: "대부분 질문을 알아듣지만 가끔 확인이 필요합니다.",
              C: "질문을 잘 이해하지 못해 추가 설명이 필요합니다.",
              D: "질문을 거의 알아듣지 못합니다."
            }
          },
          {
            key: "vocabulary",
            title: "Vocabulary 어휘 수준",
            grades: {
              A: "풍부한 어휘를 알고 있으며 적절히 잘 사용합니다.",
              B: "어휘는 잘 알고 있으나 상황에 맞지 않게 사용하는 경우가 있습니다.",
              C: "어휘를 어느 정도 알고 있으나 제한된 수준입니다.",
              D: "어휘력이 부족해 표현하기 힘듭니다."
            }
          },
          {
            key: "complexity",
            title: "Complexity 문장 수준",
            grades: {
              A: "질문에 대하여 다양하고 완전한 문장으로 대답합니다.",
              B: "문장으로 대답하려 시도하나 문장이 불완전합니다.",
              C: "단어로 답하거나 짧고 간단하게 대답합니다.",
              D: "전혀 대답하지 못합니다."
            }
          },
          {
            key: "phonics",
            title: "Phonics 파닉스",
            grades: {
              A: "Phonics 규칙을 알고 문장을 유창하게 읽습니다.",
              B: "잘 읽지만 몇몇 단어 발음에 오류가 있습니다.",
              C: "읽으려 하나 Phonics가 부족하여 읽기에 어려움이 있습니다.",
              D: "Phonics 학습의 시작 단계입니다."
            }
          }
        ],
        showGrammar: false,
        writingType: null
      };
    }
    if (cleanKey === "D1") {
      /* ⚠️ 2026-11-02 — 영역별 실제 집계(chessAreaEarned, 위 주석 참고)로 못 바꿨다.
         운영자 PC "분원공유용 CHESS New PT 배정기준표" 엑셀엔 D1이 "Phonics 48(1~16번) /
         Vocabulary & Expressions 52(17~33번)"로 돼 있는데, 여기 코드는 "Listening 49 /
         Reading 51"로 라벨도 숫자도 다르다. 2026-10-24에 이미 이 49/51 기준으로
         "성취율 196.1%" 버그를 고친 이력이 있어서(바로 아래 블록 주석 참고) 그때 뭘
         보고 49/51로 정했는지 확인 전엔 함부로 48/52로 바꾸지 않는다 — 비례 역산
         방식 그대로 둔다. */
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: [
          { label: "Listening Comprehension", base: 49 },
          { label: "Reading Comprehension", base: 51 }
        ],
        speaking: [
          {
            key: "listening",
            title: "Listening 청취력",
            grades: {
              A: "대부분 질문에 대해 잘 알아듣고 이해합니다.",
              B: "대부분 질문을 알아듣지만 가끔 확인이 필요합니다.",
              C: "질문을 잘 이해하지 못해 추가 설명이 필요합니다.",
              D: "질문을 거의 알아듣지 못합니다."
            }
          },
          {
            key: "vocabulary",
            title: "Vocabulary 어휘 수준",
            grades: {
              A: "풍부한 어휘를 알고 있으며 적절히 잘 사용합니다.",
              B: "어휘는 잘 알고 있으나 상황에 맞지 않게 사용하는 경우가 있습니다.",
              C: "어휘를 어느 정도 알고 있으나 제한된 수준입니다.",
              D: "어휘력이 부족해 표현하기 힘듭니다."
            }
          },
          {
            key: "complexity",
            title: "Complexity 문장 수준",
            grades: {
              A: "질문에 대하여 다양하고 완전한 문장으로 대답합니다.",
              B: "문장으로 대답하려 시도하나 문장이 불완전합니다.",
              C: "단어로 답하거나 짧고 간단하게 대답합니다.",
              D: "전혀 대답하지 못합니다."
            }
          },
          {
            key: "phonics",
            title: "Phonics 파닉스",
            grades: {
              A: "Phonics 규칙을 알고 문장을 유창하게 읽습니다.",
              B: "잘 읽지만 몇몇 단어 발음에 오류가 있습니다.",
              C: "읽으려 하나 Phonics가 부족하여 읽기에 어려움이 있습니다.",
              D: "Phonics 학습의 시작 단계입니다."
            }
          }
        ],
        showGrammar: false,
        writingType: null
      };
    }

    if (cleanKey === "D2") {
      /* 2026-10-28 CHESS PT 개편(운영자가 준 "분원공유용 CHESS New PT 배정기준표" 원본) —
         D2는 Phonics 영역이 새로 생기고 배점도 15/30/30/25로 바뀌었다. 단, 이 개편은
         탕정분원(isChessV2()) 전용이다 — 다른 분원은 아직 옛 시험지 그대로라 영역
         구성 자체가 다르므로, 예전 배점(46/36/18)을 그대로 써야 한다. */
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: isChessV2() ? [
          { label: "Phonics", base: 15, q: [1, 5] },
          { label: "Listening Comprehension", base: 30, q: [6, 15] },
          { label: "Reading Comprehension", base: 30, q: [16, 25] },
          { label: "Vocabulary in Context", base: 25, q: [26, 33], bonusQ: 33 }
        ] : [
          { label: "Listening Comprehension", base: 46, q: [1, 15], equalDivision: true },
          { label: "Reading Comprehension", base: 36, q: [16, 27] },
          { label: "Vocabulary in Context", base: 18, q: [28, 33] }
        ],
        speaking: [
          {
            key: "listening",
            title: "Listening 청취력",
            grades: {
              A: "일상적 회화에 대한 질문을 잘 알아 듣고 이해합니다.",
              B: "일상적 회화에 대해 대부분 알아 들으나 가끔 확인을 필요로 합니다.",
              C: "일상적 회화에 대해 빈번하게 이해하지 못한 질문이 있어서 추가적인 설명이 필요합니다.",
              D: "질문을 전혀 알아듣지 못합니다."
            }
          },
          {
            key: "vocabulary",
            title: "Vocabulary 어휘력",
            grades: {
              A: "일상적 회화에 풍부한 어휘를 바탕으로 적절하게 잘 사용하여 대답합니다.",
              B: "일상적 회화에 어휘를 잘 알고 있지만 부적절하게 사용하는 경우가 있습니다.",
              C: "기본적 어휘를 갖추고 있지만 사용에 제한이 있습니다.",
              D: "일상적 회화에 어휘가 많이 부족하여 생각을 표현하기 힘듭니다."
            }
          },
          {
            key: "complexity",
            title: "Complexity 회화 문장 수준",
            grades: {
              A: "일상적 회화에서 복잡한 문장구조를 갖춘 문장으로 완벽하게 대답합니다.",
              B: "일상적 회화에 완전한 문장으로 이야기합니다.",
              C: "문장으로 대답하려고 시도하나 불완전한 문장으로 대답합니다.",
              D: "질문에 전혀 대답하지 못합니다."
            }
          },
          {
            key: "phonics",
            title: "Phonics 파닉스",
            grades: {
              A: "Phonics 규칙을 알고 문장을 유창하게 읽습니다.",
              B: "잘 읽지만 몇몇 단어 발음에 오류가 있습니다.",
              C: "읽으려 하나 Phonics가 부족하여 읽기에 어려움이 있습니다.",
              D: "Phonics 학습의 시작 단계입니다."
            }
          },
          {
            key: "readFluency",
            title: "Reading Fluency 유창성",
            grades: {
              A: "주어진 읽기 자료를 적절한 속도로 유창하게 읽습니다.",
              B: "주어진 읽기 자료를 대체적으로 잘 읽지만 일부 단어들의 발음이 틀립니다.",
              C: "주어진 읽기 자료를 읽는 속도가 조금 느리며 억양, 강세, 끊어 읽기가 부족합니다.",
              D: "주어진 읽기 자료를 읽는데 모르는 단어가 많아서 읽기 어려워 합니다."
            }
          },
          {
            key: "readComplexity",
            title: "Complexity 읽기 문장 수준",
            grades: {
              A: "질문에 복잡한 구조로 이루어진 다양하고 완전한 문장으로 대답할 수 있습니다.",
              B: "질문에 대한 대답을 완전한 문장으로 이야기하지만 문법적 실수가 있습니다.",
              C: "질문에 대해 단어로 대답하거나 짧게 대답합니다.",
              D: "질문에 대해 전혀 대답하지 못합니다."
            }
          },
          {
            key: "readComprehension",
            title: "Comprehension 이해력",
            grades: {
              A: "주어진 읽기 자료에 대한 질문을 정확한 문장으로 대답합니다.",
              B: "주어진 읽기 자료에 대한 질문을 대답하지만 답의 내용이 부족합니다.",
              C: "주어진 읽기 자료에 대한 질문을 대답하지만 답의 내용이 오류가 있습니다.",
              D: "주어진 읽기 자료에 대한 질문을 대답하지 못합니다."
            }
          }
        ],
        showGrammar: false,
        writingType: null
      };
    }

    const commonSpeaking = [
      {
        key: "listening",
        title: "Listening 청취력",
        grades: {
          A: "일상적 회화에 대한 질문을 잘 알아 듣고 이해합니다.",
          B: "일상적 회화에 대해 대부분 알아 들으나 가끔 확인을 필요로 합니다.",
          C: "일상적 회화에 대해 빈번하게 이해하지 못한 질문이 있어서 추가적인 설명이 필요합니다.",
          D: "질문을 전혀 알아듣지 못합니다."
        }
      },
      {
        key: "vocabulary",
        title: "Vocabulary 어휘력",
        grades: {
          A: "일상적 회화에 풍부한 어휘를 바탕으로 적절하게 잘 사용하여 대답합니다.",
          B: "일상적 회화에 어휘를 잘 알고 있지만 부적절하게 사용하는 경우가 있습니다.",
          C: "기본적 어휘를 갖추고 있지만 사용에 제한이 있습니다.",
          D: "일상적 회화에 어휘가 많이 부족하여 생각을 표현하기 힘듭니다."
        }
      },
      {
        key: "complexity",
        title: "Complexity 회화 문장 수준",
        grades: {
          A: "일상적 회화에서 복잡한 문장구조를 갖춘 문장으로 완벽하게 대답합니다.",
          B: "일상적 회화에 완전한 문장으로 이야기합니다.",
          C: "문장으로 대답하려고 시도하나 불완전한 문장으로 대답합니다.",
          D: "질문에 대해 단어로 대답하거나 짧게 대답합니다."
        }
      },
      {
        key: "readFluency",
        title: "Reading Fluency 유창성",
        grades: {
          A: "주어진 읽기 자료를 적절한 속도로 유창하게 읽습니다.",
          B: "주어진 읽기 자료를 대체적으로 잘 읽지만 일부 단어들의 발음이 틀립니다.",
          C: "주어진 읽기 자료를 읽는 속도가 조금 느리며 단어의 억양, 강세, 끊어 읽기가 부족합니다.",
          D: "주어진 읽기 자료를 읽는데 모르는 단어가 많아서 읽기 어려워 합니다."
        }
      },
      {
        key: "readComplexity",
        title: "Reading – Complexity 문장 수준",
        grades: {
          A: "질문에 복잡한 구조로 이루어진 다양하고 완전한 문장으로 대답할 수 있습니다.",
          B: "질문에 대한 대답을 완전한 문장으로 이야기합니다.",
          C: "문장으로 대답하려고 시도하나 불완전한 문장으로 대답합니다.",
          D: "질문에 대해 단어로 대답하거나 짧게 대답합니다."
        }
      },
      {
        key: "readComprehension",
        title: "Comprehension 이해력",
        grades: {
          A: "주어진 읽기 자료에 대한 질문을 정확한 문장으로 대답합니다.",
          B: "주어진 읽기 자료에 대한 질문을 대답하지만 답의 내용이 부족합니다.",
          C: "주어진 읽기 자료에 대한 질문을 대답하지만 답의 내용이 오류가 있습니다.",
          D: "주어진 읽기 자료에 대한 질문을 대답하지 못합니다."
        }
      }
    ];

    if (cleanKey === "D3") {
      /* 2026-10-28 CHESS PT 개편 — 탕정분원(isChessV2())만 Vocabulary 영역이 새로 생기고
         42/42/16으로 바뀐다. 다른 분원은 옛 시험지 그대로라 40/60(듣기/읽기 2영역)을 쓴다.
         ⚠️ 2026-11-02 — isChessV2() 42/42/16 쪽은 문항 범위(1~14/15~28/29~33)가 엑셀과
         정확히 맞아서 실제 집계(q)를 넣었다. 구버전 40/60은 엑셀의 "D3-L4 구버전" 표가
         말하는 46/54와 달라서(D1과 같은 종류의 불일치) q 없이 비례 역산 그대로 둔다. */
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: isChessV2() ? [
          { label: "Listening Comprehension", base: 42, q: [1, 14] },
          { label: "Reading Comprehension", base: 42, q: [15, 28] },
          { label: "Vocabulary in Context", base: 16, q: [29, 33], bonusQ: 33 }
        ] : [
          { label: "Listening Comprehension", base: 40 },
          { label: "Reading Comprehension", base: 60 }
        ],
        speaking: commonSpeaking,
        showGrammar: true,
        writingType: null
      };
    }

    if (cleanKey === "D4") {
      /* 2026-10-28 CHESS PT 개편 — 탕정분원(isChessV2())만 Vocabulary·Grammar 영역이
         새로 생기고 42/42/6/10으로 바뀐다(33번은 서술형이라 Grammar 안에서 1문항만 4점).
         다른 분원은 옛 시험지 그대로라 D3와 같은 40/60을 쓴다.
         ⚠️ 2026-11-02 — D3와 같은 이유로 isChessV2() 42/42/6/10만 실제 집계(q)를 넣고,
         구버전 40/60은 D3·D1과 같은 불일치가 있어서 비례 역산 그대로 둔다. */
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: isChessV2() ? [
          { label: "Listening Comprehension", base: 42, q: [1, 14] },
          { label: "Reading Comprehension", base: 42, q: [15, 28] },
          { label: "Vocabulary in Context", base: 6, q: [29, 30] },
          { label: "Grammar", base: 10, q: [31, 33], bonusQ: 33 }
        ] : [
          { label: "Listening Comprehension", base: 40 },
          { label: "Reading Comprehension", base: 60 }
        ],
        speaking: commonSpeaking,
        showGrammar: true,
        writingType: null
      };
    }

    /* 2026-10-28 CHESS PT 개편 — 탕정분원(isChessV2())만 L1~L4 전부 같은 배점표(36/36/15/13)를
       쓴다. Writing 유형(SUMMARY/PARAGRAPH)만 레벨마다 다르다. 다른 분원은 옛 시험지 그대로라
       46/54(듣기/읽기 2영역)를 쓴다.
       2026-11-02 — 최부장님 지적(L3 리딩·리스닝 성취율이 똑같이 뜸)으로 실제 문항 범위(q)를
       넣었다 — 둘 다 엑셀("분원공유용 CHESS New PT 배정기준표")의 문항 범위·배점과 정확히
       맞아서(신버전 1~12/13~24/25~29/30~33, 구버전 1~15/16~33) 안전하게 실제 집계로 바꿨다. */
    const l1l4Test01Rows = isChessV2() ? [
      { label: "Listening Comprehension", base: 36, q: [1, 12] },
      { label: "Reading Comprehension", base: 36, q: [13, 24] },
      { label: "Vocabulary in Context", base: 15, q: [25, 29] },
      { label: "Grammar", base: 13, q: [30, 33], bonusQ: 33 }
    ] : [
      { label: "Listening Comprehension", base: 46, q: [1, 15], equalDivision: true },
      { label: "Reading Comprehension", base: 54, q: [16, 33] }
    ];

    if (cleanKey === "L1" || cleanKey === "L2") {
      return {
        test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
        test01Rows: l1l4Test01Rows,
        speaking: commonSpeaking,
        showGrammar: true,
        writingType: "SUMMARY"
      };
    }

    return {
      test01Title: "TEST01 이해 능력 평가 득점 현황(영역별)",
      test01Rows: l1l4Test01Rows,
      speaking: commonSpeaking,
      showGrammar: true,
      writingType: "PARAGRAPH"
    };
  }

  function getWritingItems(type) {
    if (type === "SUMMARY") {
      return [
        {
          key: "task",
          title: "Task Completion 글의 완성도",
          grades: {
            A: "주어진 글을 보고 5~7개의 문장으로 구성하여 요약할 수 있습니다.",
            B: "주어진 글을 보고 3~4개의 문장으로 구성하여 요약할 수 있습니다.",
            C: "주어진 글을 보고 1~2개의 문장으로 구성하여 요약할 수 있습니다.",
            D: "주어진 글을 요약하지 못합니다."
          }
        },
        {
          key: "topic",
          title: "Ideas and Organization 계획과 구조",
          grades: {
            A: "내용의 중요한 구성을 명확하게 파악하고, 흐름대로 잘 요약합니다.",
            B: "중요한 부분은 파악했지만 전반적인 흐름이 약합니다.",
            C: "중요한 부분 파악은 했으나 충분한 내용이 포함되지 않았습니다.",
            D: "스토리의 주요 내용이 포함되지 않거나 관련 없는 내용으로 구성됩니다."
          }
        },
        {
          key: "details",
          title: "Paraphrasing 의역하기",
          grades: {
            A: "다양한 문장 구성력으로 전체적으로 글을 잘 요약하였습니다.",
            B: "요약 시 유의어들을 활용합니다.",
            C: "전반적으로 제시문의 문장들을 그대로 사용합니다.",
            D: "의역이 거의 이루어지지 않습니다."
          }
        },
        {
          key: "grammar",
          title: "Mechanics and Grammar 문법",
          grades: {
            A: "문법적으로 틀린 부분이 없습니다.",
            B: "문법적으로 틀린 부분이 1, 2개 있습니다.",
            C: "문법적으로 틀린 부분이 3~5개 있습니다.",
            D: "문법적으로 틀린 부분이 6개 이상 있습니다."
          }
        }
      ];
    }

    if (type === "PARAGRAPH") {
      return [
        {
          key: "task",
          title: "Task Completion 글의 완성도",
          grades: {
            A: "주어진 미션에 대해 10~12개의 문장으로 구성하여 글을 작성할 수 있습니다.",
            B: "주어진 미션에 대해 6~9개의 문장으로 구성하여 글을 작성할 수 있습니다.",
            C: "주어진 미션에 대해 5개 이하 문장으로 구성하여 글을 작성할 수 있습니다.",
            D: "주어진 미션을 거의 수행하지 못합니다."
          }
        },
        {
          key: "topic",
          title: "Topic Sentence 글의 주제문",
          grades: {
            A: "글쓰기에서 주제가 명확하게 제시되어 있습니다.",
            B: "주제가 제시되어 있긴 하지만 명확하지 않습니다.",
            C: "주제가 제시되어 있지 않고 관련 없는 내용이 있습니다.",
            D: "주제문이 전혀 없습니다."
          }
        },
        {
          key: "details",
          title: "Supporting Details 글의 세부문장",
          grades: {
            A: "전체적으로 주제와 관련된 세부설명과 예시들이 잘 전개되어 있습니다.",
            B: "대부분의 세부 설명이 글의 주제와 관련된 내용으로 전개되어 있습니다.",
            C: "대부분의 세부 설명이 모호하고 글의 주제와 관련이 없습니다.",
            D: "세부 설명이 거의 없습니다."
          }
        },
        {
          key: "organization",
          title: "Organization 문단 구조",
          grades: {
            A: "단락의 각 구성요소들이 논리적으로 잘 전개되어 있습니다.",
            B: "일부분이 빠져 있거나 논리적으로 전개되어 있지 않습니다.",
            C: "주요 구성요소들의 상당 부분이 놓쳐져 있습니다.",
            D: "문단 구조가 거의 보이지 않습니다."
          }
        },
        {
          key: "grammar",
          title: "Mechanics and Grammar 문법",
          grades: {
            A: "문법적으로 틀린 부분이 없습니다.",
            B: "문법적으로 틀린 부분이 1, 2개 있습니다.",
            C: "문법적으로 틀린 부분이 3~5개 있습니다.",
            D: "문법적으로 틀린 부분이 6개 이상 있습니다."
          }
        }
      ];
    }

    return [];
  }

  /* 2026-11-02 — 운영자: "a~d까지 입력하는것들은 그냥 성적표 화면에서도 수정가능하게"
     — group·key가 있으면(Speaking/holistic Writing 카드) 각 등급 행을 눌러서 바로
     SCORE를 바꿀 수 있게 한다. 표의 행·칸 구조는 그대로 두고 onclick만 더했다 —
     인쇄 페이지 나누기 계산(chessMeasurePrintBreaks)은 실제 인쇄 시점의 렌더 높이만
     보기 때문에, 클릭 가능하게 만든 것 자체는 그 계산에 전혀 영향을 주지 않는다. */
  function renderCriteriaCard(title, score, grades, group, key) {
  const editable = !!(group && key);
  return `
    <div class="chess-report-card">
      <div class="chess-report-card-title chess-report-card-title--top">${title}</div>

      <div class="chess-report-card-inner chess-report-card-inner--fixed">
        <div class="chess-report-card-left chess-report-card-left--fixed">
          <div class="chess-report-grade-box chess-report-grade-box--fixed">
            <div class="chess-report-grade-label">SCORE</div>
            <div class="chess-report-grade-value">${score || "-"}</div>
          </div>
        </div>

        <div class="chess-report-card-right chess-report-card-right--fixed">
          <table class="chess-report-criteria-table chess-report-criteria-table--fixed">
            <tbody>
              ${["A", "B", "C", "D"].map(g => `
                <tr${editable ? ` class="chess-report-criteria-row-editable${g === score ? " sel" : ""}" onclick="chessEditCriteriaGrade('${group}','${key}','${g}')" title="클릭하면 이 등급으로 바뀝니다"` : ""}>
                  <td class="chess-report-criteria-grade">${g}</td>
                  <td class="chess-report-criteria-desc">${grades[g] || ""}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

  const profile = getProfile();

  let test01RowsHtml = "";
  {
    /* 영역별(TEST01) 점수를 totalScore에서 역산할 때, 각 영역의 실제 배점(base) 비율대로
       나눈다 — 마지막 영역만 나머지로 채워서 합이 totalScore와 정확히 맞게 한다.
       예전엔 영역이 3개일 때만 46%/36%를 하드코딩해서, 그 숫자가 우연히 D2의 배점(46/36/18)과
       같아 D2는 멀쩡해 보였지만 다른 3영역 시험지(I1: 15/12/6)엔 그대로 쓰면 틀린 값이 나왔다.
       D1(2영역)·D2(3영역) 전부 기존과 똑같은 결과가 나오는 걸 확인했고, 영역 수와
       무관하게 일반화한 것이라 분원 구분 없이 적용해도 안전하다. */
    /* totalScore는 0~100 "맞은 비율"이고 row.base는 그 영역의 실제 배점(원점수)이다.
       ⚠️ "배점 합(totalBase)에서 나머지를 채운다"고 고쳤던 게 또 다른 버그였다 —
       답을 하나도 안 썼을 때(totalScore=0)도 마지막 영역에 totalBase 전체를 그대로
       몰아줘서, 예를 들어 D1(49+51=100)은 Reading란에 점수 100·성취율 196.1%처럼
       터무니없는 값이 떴다(다른 분원 운영자 지적, 2026-10-24 — "점수도 이상하고
       성취율도 이상해"). 마지막 영역도 "전체 배점(totalBase)에서 totalScore 비율만큼
       실제로 받은 점수"를 기준으로 나머지를 채워야 한다 — totalBase 자체가 아니라. */
    const totalBase = profile.test01Rows.reduce((a, row) => a + row.base, 0);
    const overallEarned = Math.round((totalScore / 100) * totalBase);
    /* 2026-11-02 — 위 chessAreaEarned 주석 참고: 영역 전부가 실제 문항 범위(q)를 갖고
       있을 때만 진짜 집계를 쓴다(하나라도 없으면 비례 역산과 섞여 합계가 안 맞을 수
       있어서) — objective.results가 없는 아주 오래된 데이터를 위한 안전장치도 겸한다. */
    const canTally = profile.test01Rows.every(row => row.q) && objective && Array.isArray(objective.results) && objective.results.length > 0;
    let earned;
    if (canTally) {
      earned = profile.test01Rows.map(row => chessAreaEarned(objective.results, row));
    } else {
      earned = profile.test01Rows.map((row, idx) => {
        if (idx === profile.test01Rows.length - 1) return null; // 마지막은 나머지로 뒤에서 채움
        return Math.round((totalScore / 100) * row.base);
      });
      const usedSum = earned.reduce((a, b) => a + (b || 0), 0);
      earned[earned.length - 1] = overallEarned - usedSum;
    }

    test01RowsHtml = profile.test01Rows.map((row, idx) => {
      const score = Math.round(earned[idx]);
      const rate = ((score / row.base) * 100).toFixed(1);
      return `
        <tr>
          <td>${row.label}</td>
          <td class="center">${row.base}</td>
          <td class="center">${score}</td>
          <td class="center">${rate}%</td>
        </tr>
      `;
    }).join("");
  }

  const speakingCards = profile.speaking.map(item => {
    const score = rubrics?.speaking?.[item.key] || "";
    return renderCriteriaCard(item.title, score, item.grades, "speaking", item.key);
  }).join("");

  const writingItems = getWritingItems(profile.writingType);
  const writingCards = writingItems.map(item => {
    const score = rubrics?.writing?.[item.key] || "";
    return renderCriteriaCard(item.title, score, item.grades, "writing", item.key);
  }).join("");
const grammarLabels = CHESS_GRAMMAR_LABELS[
  getChessMeta(examName).grammarType
] || [];
  const grammarSection = profile.showGrammar && grammar?.results?.length ? `
  <div class="chess-report-combined-section">
    <div class="chess-report-section-title">TEST03. Grammar in Writing</div>
    <div class="chess-report-subcopy">
      체스 문법 수업은 일정 기간 이상 언어 노출이 이루어진 학생들을 대상으로 정확한 의사소통을 위해
      문법의 활용과 쓰임을 확인하는 평가입니다.
    </div>
    <table class="chess-report-table">
      <thead>
        <tr>
          <th>번호</th>
          <th>유형</th>
          <th>배점</th>
          <th>득점</th>
        </tr>
      </thead>
      <tbody>
       ${grammar.results.map(r => `
  <tr>
    <td class="center">${r.no}</td>
    <td>${esc(grammarLabels[r.no - 1] || "")}</td>
    <td class="center">10</td>
    <td class="center">${r.earned}</td>
  </tr>
`).join("")}
        <tr class="total-row">
          <td colspan="3" class="center">총점</td>
          <td class="center">${grammar.totalScore}</td>
        </tr>
      </tbody>
    </table>
  </div>
` : "";

/* rubrics.writing.type이 있으면(숫자 1~5) 탕정분원 신규 Writing(문항별 실채점) 데이터,
   없으면 기존 분원들이 쓰는 홀리스틱 A~D 루브릭 — 값의 "모양"으로 구분해서 isChessV2()를
   다시 안 물어봐도 안전하다. */
/* TEST03을 새 페이지에서 시작할지는 "Speaking 카드 6개 이상이면 무조건"처럼 고정
   기준으로 정하지 않는다 — L4(Type5·4문항)처럼 Speaking 카드는 많아도(6개) Writing이
   짧으면 TEST02 뒤에 그냥 이어 붙어도 한 페이지에 다 들어가는데, 고정 기준으론
   그런 경우까지 억지로 새 페이지로 밀어서 페이지 전체가 거의 비어버렸다(운영자
   스크린샷, 2026-10-24: "여백이 많으면 최대한 한장으로 끝낼수있게"). 실제 인쇄용
   압축 CSS를 그대로 적용해서 진짜 렌더링 높이를 재고 판단한다 — chessMeasurePrintBreaks()
   가 이 함수가 app.innerHTML에 다 그려진 뒤에 실행된다. */
/* 2026-10-24 — TEST03(Writing)은 무조건 다음 페이지에서 시작하고(운영자: "테스트3는
   무조건 다음장에 들어가야돼"), 그 한 페이지 안에 전부 들어가야 한다("한장으로
   나올수있게 해" — 파트가 페이지를 넘어가며 쪼개지면 안 됨). TEST02는 카드를
   4열로 눕히는 것(한 줄로 만드는 것)을 운영자가 한 번 반려했다가("테스트2 한줄로
   하지마"), 바로 다음 요청으로 "한줄에 2개씩 말고 한줄당 박스 하나씩"(1열)으로
   또 바뀌었다 — 근데 1열은 카드가 많은 시험(D2 7개·D3~L4 6개)에선 실측으로
   1039px 예산을 410px(D2)·245px(6개)나 넘겨서 TEST01+TEST02가 1페이지 안에
   못 들어간다. 그래서 "카드 적을 때만 1열"로 절충했다(운영자 선택) —
   실측상 4개(I1·D1)는 1열이어도 예산 안(1001~1026px)이라 .chess-test02-single을
   붙이고, 6·7개는 기존 2열을 유지한다(둘 다 예산 안에 확인된 값). */
const writingSection = rubrics?.writing?.type
  ? renderChessReportWritingV2(rubrics.writing, name, false)
  : writingCards ? `
  <div class="chess-report-combined-section">
    <div class="chess-report-section-title">
      ${profile.writingType === "SUMMARY" ? "TEST04. Summary Writing" : "TEST04. Paragraph Writing"}
    </div>
    ${writingCards}
  </div>
` : "";

  /* 2026-10-29 — 대표님이 새로 디자인한 표지로 전면 교체("토씨 하나 틀리지 말고").
     탕정(isChessV2())에서만 쓰고, 다른 분원은 전부 원래 표지(chess-report-cover,
     "JLS Placement Test / Evaluation Sheet") 그대로 — 공유 함수 jlsCoverPageHTML()는
     common.js에 있다(ACE 성적표와 틀을 같이 쓴다, "체스는 체스, 에이스는 에이스").
     CHESS는 분홍 R(cover-r-pink.png), ABOUT THE TEST 문단은 운영자가 준 문구 그대로. */
  const coverHtml = isChessV2() ? jlsCoverPageHTML({
    name, school, grade, testType: examName, testDate,
    rImage: "cover-r-pink.png",
    introHtml: `
      <p>정상어학원 레벨테스트는 9가지 타입으로 구성되며,<br>학생의 수준에 적합한 타입으로 진행됩니다.<br>어휘와 문법 지식은 물론, Reading, Listening,<br>Speaking, Writing까지 입체적으로 진단합니다.</p>
      <p>특히 Writing Test는 단순 쓰기능력을 확인하는 평가가 아닌<br>단어를 익히고, 문법을 이해하며, 문장 구조를 파악할 줄 알고,<br>듣고 읽고 이해하는 과정을 거쳐 자신의 생각을 글로 표현할 수 있는<br>통합적 학습결과로서의 역량 평가에 중점을 둡니다.</p>
    `
  }) : `
  <div class="chess-report-page chess-report-cover">
    <div class="chess-report-cover-inner">
 <img src="jls-logo.png" class="chess-report-logo">
      <div class="chess-report-cover-kicker">JLS Placement Test</div>
      <div class="chess-report-cover-title">Evaluation Sheet</div>
      <div class="chess-report-cover-subtitle">CHESS Placement Report</div>

      <div class="chess-report-cover-card">
        <div class="chess-report-cover-row">
          <span>NAME</span>
          <strong>${esc(name)}</strong>
        </div>
        <div class="chess-report-cover-row">
          <span>SCHOOL / GRADE</span>
          <strong>${esc(school)} / ${esc(grade)}</strong>
        </div>
        <div class="chess-report-cover-row">
          <span>TEST TYPE</span>
          <strong>${esc(examName)}</strong>
        </div>
        <div class="chess-report-cover-row">
          <span>TEST DATE</span>
          <strong>${esc(formatDate(testDate))}</strong>
        </div>
      </div>
    </div>
  </div>`;

  app.innerHTML = `
    <div class="top-bar no-print sticky-actions">
      <button class="secondary" onclick="renderChessReview(LAST_CHESS_SESSION)">채점결과로 돌아가기</button>
      <button onclick="window.print()">인쇄</button>
      <button class="secondary" onclick="document.body.classList.remove('bulk-mode'); renderHome()">처음으로</button>
    </div>

<div class="chess-report-root">
  ${coverHtml}

          <div class="chess-report-page">
        <!-- chess-report-page1-block: 제목~TEST02(+Grammar) 묶음 — TEST03(Writing V2)은
             항상 다음 페이지로 따로 넘어가니(force-break) 여기까지가 "진짜 페이지 1"이다.
             요약(TOTAL SCORE+TEST01)을 세로로 쌓고(운영자 요청) TEST02 카드 수가 많으면
             (D2 7개) 그 합이 1페이지 예산을 넘는 경우가 생겨서, chessMeasurePrintBreaks()가
             이 블록 전체를 필요한 만큼만 zoom으로 줄여 항상 1페이지에 들어오게 한다 —
             TEST03에 쓰는 것과 같은 방식, 범위만 다르다. -->
        <div class="chess-report-page1-block">
        <div class="chess-report-title-wrap">
          <div>

<div class="chess-report-intro">
  정상어학원은 어휘나 문법에 대한 암기능력을 확인하는 지필평가가 아닌 문법 지식을 문장으로 작성할 수 있는 <br>
<strong>Writing 능력</strong>, <strong>Speaking 능력</strong>, <strong>Reading, Listening 이해 능력</strong>을 
종합적으로 평가하는 테스트를 실시합니다.<br>
  신규테스트는 총 9종의 테스트 중 학생별 수준에 따라 응시 내용이 달라집니다.
</div>
            <div class="chess-report-kicker">JLS Placement Test</div>
            <div class="chess-report-title">Evaluation Sheet</div>
          </div>
          <div class="chess-report-brand">JLS</div>
        </div>

        <div class="chess-report-info-box">
          <div class="chess-report-info-grid">
            <div class="chess-report-info-cell">
              <div class="chess-report-info-label">NAME</div>
              <div class="chess-report-info-value">${esc(name)}</div>
            </div>
            <div class="chess-report-info-cell">
              <div class="chess-report-info-label">SCHOOL / GRADE</div>
              <div class="chess-report-info-value">${esc(school)} / ${esc(grade)}</div>
            </div>
            <div class="chess-report-info-cell">
              <div class="chess-report-info-label">TEST TYPE</div>
              <div class="chess-report-info-value">${esc(examName)}</div>
            </div>
            <div class="chess-report-info-cell">
              <div class="chess-report-info-label">TEST DATE</div>
              <div class="chess-report-info-value">${esc(formatDate(testDate))}</div>
            </div>
          </div>
        </div>

        <div class="chess-report-summary-grid">
          <div>
            <div class="chess-report-section-title">TOTAL SCORE AND LEVEL</div>
            <div class="chess-report-score-box">
              <div class="chess-report-score-part">
                <div class="chess-report-score-label">SCORE</div>
                <div class="chess-report-score-value">${totalScore}</div>
              </div>
              <div class="chess-report-score-part">
                <div class="chess-report-score-label">LEVEL</div>
                <div class="chess-report-score-value">${esc(assignedLevel)}</div>
              </div>
            </div>
          </div>

          <div>
            <div class="chess-report-section-title">${profile.test01Title}</div>
            <table class="chess-report-table">
              <thead>
                <tr>
                  <th>영역</th>
                  <th>배점</th>
                  <th>점수</th>
                  <th>성취율</th>
                </tr>
              </thead>
              <tbody>
                ${test01RowsHtml}
                <tr class="total-row">
                  <td>Total</td>
                  <td class="center">100</td>
                  <td class="center">${totalScore}</td>
                  <td class="center">${Number(totalScore).toFixed(1)}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

<div class="chess-report-section-title">TEST02 표현 능력 평가 득점 현황 (Speaking / Reading)</div>
<div class="chess-report-test02-grid${profile.speaking.length <= 4 ? " chess-test02-single" : ""}">
  ${speakingCards}
</div>

${grammarSection}
        </div>
${writingSection}

      </div>
    </div>
  `;

  if (rubrics?.writing?.type) {
    chessMeasurePrintBreaks();
    /* 지금은 폰트가 덜 왔을 수 있어서(위 주석) 한 번 더 — 폰트가 실제로 뜨는 순간
       재확정한다. 사용자가 인쇄 버튼을 찾아 누르기 전에 보통 끝나 있어서,
       beforeprint 때는 이미 맞는 값으로 다시 재는 셈. */
    document.fonts.ready.then(() => chessMeasurePrintBreaks()).catch(() => {});
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function handleMainButtons() {
  const examEl = document.getElementById("examName");
  const selectedExam = examEl?.value;

  const pdfBtn = document.getElementById("downloadQuestionBtn");
  const answerBtn = document.getElementById("viewAnswerBtn");

  const chessTests = ["D1","D2","D3","D4","L1","L2","L3","L4"];

  // 버튼 항상 활성화
  pdfBtn.disabled = false;
  answerBtn.disabled = false;

  // PDF 버튼
  pdfBtn.onclick = () => {
    if (chessTests.includes(selectedExam)) {
      openChessPaper(selectedExam);
    } else {
      alert("해당 시험지는 PDF 없음");
    }
  };

  // 답지 버튼
  answerBtn.onclick = () => {
    if (chessTests.includes(selectedExam)) {
      CURRENT_CHESS_EXAM_KEY = selectedExam;
      showChessAnswerSheet();
    } else {
      alert("체스 시험만 답지 지원");
    }
  };
}
function buildAnswerGroups(answers, size = 5) {
  const groups = [];
  for (let i = 0; i < answers.length; i += size) {
    groups.push({
      start: i + 1,
      end: Math.min(i + size, answers.length),
      items: answers.slice(i, i + size)
    });
  }
  return groups;
}

function renderChoiceGroups(groups) {
  return groups.map(group => `
    <div class="answer-group-card">
      <div class="answer-group-title">${group.start} ~ ${group.end}</div>
      <div class="answer-chip-grid">
        ${group.items.map((ans, idx) => `
          <div class="answer-chip">
            <div class="answer-chip-no">${group.start + idx}</div>
            <div class="answer-chip-val">${ans}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `).join("");
}
