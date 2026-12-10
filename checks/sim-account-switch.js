/* ═══ 🧹 sim-account-switch.js — 같은 PC 계정 전환 시 소지품 정리 (제보 4 · 2026-09-16) ═══════════
   [무엇을 지키나] 로그아웃이 신원 6개만 지우고 소지품(라이선스·누적시간·가챠·슬롯·플레이리스트)을
     남겨서, 같은 노트북에서 A→B 로 로그인하면 B 에게 A 의 프리미엄이 열리고(①) A 의 캐릭터가
     B 프로필로 올라가고(②) B 레벨이 A 것으로 뛰고(③) A 가 뽑은 가챠가 B 계정에 실렸다(④).
   ・1절: 목록 한 벌. ACCOUNT_LOCAL_KEYS 가 있다(무엇을 지우고 남기는지는 2절 ① 에서 돌려 본다).
   ・2절: app.js 본문을 떼어 와 돌린다 — 지운 뒤 남은 키 · 기기 설정은 남는다 · 메모리도 비운다 ·
          검문(서버에 못 올린 캐릭터·파츠·시간이 있으면 아무것도 안 지운다 · 읽기 실패도 막는다).
          ⑧ 🚪 **로그아웃 출구**(§2 제보 1 · 2026-09-20 추가) — 검문이 null(확인 못 함)과 0(거부)을 가르고,
            첫 실패에서 끝내지 않고 전 항목을 이름·개수로 세고, 8초 상한에 걸린 뒤의 «없다» 는 timeout 이고,
            force 면 검문에 걸려도 목록 한 벌·메모리 전부 지우고 기기 세션도 놓는다.
          ⑨ mutation test: 지움 목록을 바꾸면(라이선스 옛 키를 넣음 · 업로드 캐시를 뺌) 빨강.
          ⑩ _loginDoLogout(account.js 원본): 검문 뒤에만 loginFlowMod.logout · 걸리면 logout 0번 · mutation test
          ⑪ my-info.js 로그아웃 출구(원본): [그래도 로그아웃] 은 두 번째 실패에서만 · 누르면 바로 force · mutation test
   ・(1절의 글자 줄 · 4절 옛 플레이리스트 읽기 없음은 #1221 에서 걷었다)
   ・(3절 · 5절은 걷었다 — 포커스 올리기는 계정 세션이 끝나면 아무것도 못 보내고(sim-focus-progress.js) 해금 안내 우편은 서버 알림이다)
   [실행] app.js 가 있는 폴더에서. 판정 줄은 맨 끝. */
'use strict';
const fs = require('fs');
/* 🎵 플레이리스트는 parts/status/playlist.js 로 옮겼다(앱 FSD 16번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   app.js(로그아웃 · 계정 이어받기)는 그 상태를 plMod.st(상태 묶음)로 읽고 쓴다 — 아래 스텁도 같은 모양(PL_ST)으로 흉내 낸다.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
const PL_FILE = ['playlist.js', 'parts/status/playlist.js', 'app/parts/status/playlist.js'].find(c => fs.existsSync(c));
if (!PL_FILE) { console.log('  ? 원본 못 찾음 — playlist.js'); process.exit(2); }
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const SRC = _joinRenderer(fs.readFileSync('app.js', 'utf8')) + '\n' + fs.readFileSync(PL_FILE, 'utf8');
/* 상태 묶음 흉내 — 이름 쌍 [st 칸, 스텁의 let] 을 getter · setter 로 */
const PL_ST = pairs => '{ ' + pairs.map(([k, v]) => 'get ' + k + '(){ return ' + v + '; }, set ' + k + '(x){ ' + v + ' = x; }').join(', ') + ' }';
const PL_ST_ALL = PL_ST([['sets','_plSets'],['cur','_plCur'],['bio','_plBio'],['homePublic','_plHomePublic'],['private','_plPrivate'],['pubSig','_plPubSig'],
  ['sel','_plSel'],['now','_plNow'],['nowSet','_plNowSet'],['view','_plView'],['nowView','_plNowView']]);
const PL_ST_MEM = PL_ST([['sets','_plSets'],['cur','_plCur'],['bio','_plBio'],['homePublic','_plHomePublic'],['private','_plPrivate'],['pubSig','_plPubSig']]);

let pass = 0, fail = 0, huhs = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const huh = (msg) => { huhs++; say('  ? ' + msg); };
function grabFn(src, name, kw){
  const i = src.indexOf((kw || 'function ') + name + '(');
  if(i < 0) return null;
  let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){
    if(src[k] === '{') d++;
    else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1);
  }
  return null;
}
function grabBlock(src, from, to){
  const a = src.indexOf(from); if(a < 0) return null;
  const b = src.indexOf(to, a); if(b < 0) return null;
  return src.slice(a, b + to.length);
}
/* app.js 의 키 상수 값을 실제 선언에서 읽는다 — 여기 박아 두면 이름이 바뀔 때 검사가 조용히 낡는다. */
function constVal(name){
  const m = SRC.match(new RegExp('\\b' + name + '\\s*=\\s*\'([^\']+)\'')); return m ? m[1] : null;
}
const K = {};
['MY_USER_ID_KEY','MY_FRIEND_CODE_KEY','LOGIN_EMAIL_KEY','LOGIN_UID_KEY',   // (개정 56) MY_PREV_USER_IDS_KEY 걷음
 'MY_FRIEND_CODE_PREV_KEY','LICENSE_KEY_STORAGE','LICENSE_REQ_ID_KEY','FOCUS_TODAY_SEC_KEY',
 'FOCUS_TODAY_DATE_KEY',
 'USER_NAME_KEY','BELL_SEEN_KEY','INBOX_BC_READ_KEY','BONK_DAY_KEY',
].forEach(n => { K[n] = constVal(n); });
const missingConst = Object.keys(K).filter(n => !K[n]);
if(missingConst.length) huh('상수 값을 못 읽음: ' + missingConst.join(' '));

/* ── 1. 목록 한 벌 ── */
say('── 1. ACCOUNT_LOCAL_KEYS · 지움 목록 한 벌');
const listSrc = (SRC.match(/const ACCOUNT_LOCAL_KEYS = \(\)=>\[([\s\S]*?)\n\];/) || [])[1] || '';
chk(!!listSrc, '★ ACCOUNT_LOCAL_KEYS 가 있다 (지움 목록은 코드 한 벌이어야 한다 — 주석으로 «같은 목록» 이면 또 새는 자리)');

/* ── 2. 본문 실행 — 지움 · 남김 · 검문 ── */
say('── 2. _detachAccountLocal — 지운 뒤 남은 키 · 기기 설정 · 메모리 · 검문');
const fList = grabBlock(SRC, 'const ACCOUNT_LOCAL_KEYS = ()=>[', '\n];');
const fFlush = grabFn(SRC, '_acctFlushToServer', 'async function ');
const fPre = grabFn(SRC, '_acctPreflight', 'async function ');
const fWipe = /let _acctDetached = false;/.test(SRC) ? ('let _acctDetached = false;\n' + (grabFn(SRC, '_wipeAccountLocal') || '')) : null;
const fDet = grabFn(SRC, '_detachAccountLocal', 'async function ');
/* 올리기 상한(8초)은 앱 끄기와 같은 한 벌(shared/leave-flush.js) — 진짜 파일을 같은 무대에 싣는다(타이머는 무대의 가짜 setTimeout) */
const LF_FILE = ['leave-flush.js', 'parts/shared/leave-flush.js', 'app/parts/shared/leave-flush.js'].find(c => fs.existsSync(c));
const tmo = LF_FILE ? fs.readFileSync(LF_FILE, 'utf8') + '\nconst leaveFlush = window.TwLeaveFlush;' : null;
if(!fList || !fFlush || !fPre || !fWipe || !fDet || !tmo){
  huh('본문을 못 떼어 옴 — list:' + !!fList + ' flush:' + !!fFlush + ' pre:' + !!fPre + ' wipe:' + !!fWipe + ' det:' + !!fDet);
}else{
  function mkEnv(o){
    const env = Object.assign({
      ls: new Map(), calls: [], errs: [], unsaved: 0,
      unsent: 0,
      apiOn: true,
    }, o || {});
    const localStorage = {
      getItem: k => env.ls.has(k) ? env.ls.get(k) : null,
      setItem: (k, v) => env.ls.set(k, String(v)),
      removeItem: k => env.ls.delete(k),
      key: i => Array.from(env.ls.keys())[i] || null,
      get length(){ return env.ls.size; },
    };
    const firebaseAPI = env.apiOn ? {
      releaseDeviceSession: async () => { env.calls.push('release'); },
      deviceSessionLost: () => !!env.lost,
    } : null;
    const window = { firebaseAPI };
    const decl = Object.keys(K).map(n => 'const ' + n + " = '" + K[n] + "';").join('\n') + "\nconst ME_CACHE_KEY = 'tw.me';\n" + [
      "const sessionLost=()=>!!env.lost;   /* 다른 기기에 밀렸나 */",
      "const accountLegacyStore={ migrateLegacy:(c)=>{ env.calls.push('migrate:'+c); return {}; } };",
      "const flushFocus=async()=>{ env.calls.push('flush:focus:logout'); }; const unsentSec=()=>env.unsent;",
      "const gachaMod={ resetMemory(){ if(env.gachaThrow) throw new Error('gacha boom'); env.calls.push('gacha:reset'); } };",
      /* 오류 알림(E-ACC-08 · 09)은 번호와 까닭을 모은다 · 메모리를 비우는 나머지 모듈도 진짜 이름으로 세운다(없으면 ReferenceError 가 E-ACC-08 이 된다) */
      "const notifyError=(c,e)=>{ env.errs.push(c+'|'+String((e && e.message) || e)); };",
      "const mhScheduler={ reset(){ env.calls.push('sched:reset'); } }; const myhomeStore={ reset(){ env.calls.push('myhome:reset'); }, flush:async()=>{} }; const bookshelfStore={ reset(){ env.calls.push('shelf:reset'); }, flush:async()=>{} };",
      "const giftBox={ reset(){ env.calls.push('gift:reset'); } }; const mallangStore={ reset(){ env.calls.push('mallang:reset'); }, flush:async()=>{} }; const bugBoardReset=()=>{ env.calls.push('bug:reset'); };",
      /* 👑 달성표는 weekly-challenge.js 모듈 — 로그아웃 올리기는 weeklyChal.flush(도는 쓰기 기다림). 메모리는 세션 reset 이 비운다 */
      "const weeklyChal={ flush:async()=>{ env.calls.push('flush:chal:logout'); } };",
      /* 🧬 옷장은 closet.js 모듈 — 못 올린 고침만 올리고(flushSlots) 검문에서 센다(unsavedCount) · 로그아웃은 메모리를 비운다(resetCloset) */
      "const closetMod={ flushSlots:async()=>{ env.calls.push('flush:slots:logout'); }, waitFlush:async()=>{}, unsavedCount:()=>{ env.calls.push('unsaved'); if(env.unsavedThrow) throw new Error('count boom'); return env.unsaved; }, resetCloset(){ env.calls.push('closet:reset'); } };",
      "const setTimeout=(fn,ms)=>{ if(env.fastTimeout && typeof fn==='function') fn(); return 0; };",
      "const firebaseAPI = window.firebaseAPI;   /* 본문이 bare 이름으로도 부른다(releaseDeviceSession) */",
      "let _focusTodaySec = 100; const setFocusTodaySec=(v)=>{ _focusTodaySec = v; };",
      "let extraSeatSlots = [1,2];",
      "let _plSets = [{name:'a',items:[{id:'x'}]}], _plCur = 1, _plBio = 'hi', _plHomePublic = true, _plPrivate = true, _plPubSig = 'sig';",
      /* 🎵 플레이리스트는 playlist.js 모듈(앱 FSD 16번) — app.js 는 plMod.st(상태 묶음) · plMod.blankSets 로 쓴다. 메모리 칸은 위 let 이 대신한다 */
      "const getMyUserId=()=>'ME01'; const plMod={ flushPending:async(u)=>{ env.calls.push('flush:pl:'+(u||'')); }, blankSets:()=>[{name:'',items:[]},{name:'',items:[]},{name:'',items:[]}], reset:()=>{ env.plReset = (env.plReset || 0) + 1; _plSets = [{name:'',items:[]},{name:'',items:[]},{name:'',items:[]}]; _plBio = ''; _plHomePublic = false; _plPrivate = false; _plPubSig = null; }, st:" + PL_ST_MEM + " };",
    ].join('\n');
    const body = [tmo, env.list || fList, fFlush, fPre, fWipe, env.det || fDet].join('\n');
    const f = new Function('env', 'localStorage', 'window', decl + '\n' + body +
      "\nreturn { detach:_detachAccountLocal, wipe:_wipeAccountLocal, keys:ACCOUNT_LOCAL_KEYS, mem:()=>({ today:_focusTodaySec, extra:extraSeatSlots, sets:_plSets, sig:_plPubSig, detached:_acctDetached }) };");
    env.m = f(env, localStorage, window);
    env.LS = localStorage;
    return env;
  }
  /* 지움 목록이 무엇을 지우고 무엇을 남기는가. 실제로 돌린 뒤의 저장소로 본다 */
  const listOk = e => e.LS.getItem('tw.roomFaceUrls') === null && e.LS.getItem('tw.slotGlbUrls') === null && e.LS.getItem(K.MY_FRIEND_CODE_PREV_KEY) === null
    && e.LS.getItem(K.LICENSE_REQ_ID_KEY) === null && e.LS.getItem(K.LICENSE_KEY_STORAGE) === 'LIC-A';
  const fillA = e => {
    e.LS.setItem(K.MY_USER_ID_KEY, 'uA'); e.LS.setItem(K.LOGIN_EMAIL_KEY, 'a@x'); e.LS.setItem('tw.me', '{}');
    e.LS.setItem(K.LICENSE_KEY_STORAGE, 'LIC-A'); e.LS.setItem(K.LICENSE_REQ_ID_KEY, 'REQ-A'); e.LS.setItem(K.FOCUS_TODAY_SEC_KEY, '60');
    e.LS.setItem('tw.slotGlbUrls', '{}'); e.LS.setItem('tw.roomFaceUrls', '{"face:h":"https://st/u/A"}');
    e.LS.setItem(K.MY_FRIEND_CODE_PREV_KEY, '["MATE-OLD1"]'); e.LS.setItem(K.USER_NAME_KEY, 'A');
    e.LS.setItem('tw_chat_read:COZY-1', '5'); e.LS.setItem('tw_chat_join:COZY-1', '1');
    /* 기기 설정 — 남아야 한다 */
    e.LS.setItem('tw.theme', 'dark'); e.LS.setItem('tw.playlistVol', '40'); e.LS.setItem('tw.savedParts', '[]'); e.LS.setItem('tw.deskPresets', '[]');
  };

  (async () => {
    /* ① 정상 — 전부 올라간 상태에서 로그아웃 */
    say('· ① 서버에 다 올라간 기기 — 지운 뒤 소지품 0 · 기기 설정은 그대로');
    let e = mkEnv(); fillA(e);
    let r = await e.m.detach();
    chk(r && r.ok === true, '★ 검문 통과');
    const flushed = e.calls.filter(c => c.startsWith('flush:')).map(c => c.split(':')[1]).sort().join(',');
    chk(flushed === 'chal,focus,pl,slots', '  지우기 **전에** 넷(목록 포함)을 올렸다 — 가챠는 서버가 원본이라 올릴 것이 없다 (' + flushed + ')');
    chk(e.calls.indexOf('unsaved') > e.calls.lastIndexOf('flush:slots:logout') , '  검문(못 올린 고침 세기)은 올린 뒤에 온다');
    const left = e.m.keys().filter(k => e.LS.getItem(k) !== null);
    chk(left.length === 0, '★ 목록의 키가 하나도 안 남았다' + (left.length ? ' — 남음: ' + left.join(' ') : ''));
    chk(e.LS.getItem('tw_chat_read:COZY-1') === '5' && e.LS.getItem('tw_chat_join:COZY-1') === '1', '  ★ 방별 읽음·입장 표시(접두어 키)는 계정 칸으로 옮겼다(S-3d) — 로그아웃이 PC 칸 이름을 훑어 지우지 않는다(옮긴 뒤엔 PC 칸에 없다)');
    chk(e.LS.getItem('tw.theme') === 'dark' && e.LS.getItem('tw.playlistVol') === '40' && e.LS.getItem('tw.savedParts') === '[]' && e.LS.getItem('tw.deskPresets') === '[]',
        '★ 테마·볼륨·카탈로그·프리셋은 남았다 (이 컴퓨터의 것)');
    chk(listOk(e), '★ 업로드 캐시 둘(users/{uid}/ 경로 · 다른 uid 가 물려받으면 남의 Storage) · 버린 코드 진단 기록 · 라이선스 요청 번호는 지웠고, 라이선스 옛 키는 남았다(첫 실행이 서버에 올린 뒤에야 지움 · 프리미엄은 서버 판정)');
    const m = e.m.mem();
    chk(m.today === 0 && e.calls.includes('gacha:reset'), '★ 메모리도 비웠다 — 오늘치 = 0 · 가챠는 gachaMod.resetMemory');
    chk(e.calls.includes('closet:reset') && m.extra.length === 0 && m.sig === null && m.sets.every(s => !s.items.length), '  옷장 메모리·추가 좌석·플레이리스트 지문 초기화');
    chk(e.plReset === 1, '  ☁️ 플레이리스트를 비우고 받기 전까지 안 올림(plMod.reset) — 지금 고른 목록 번호는 계정 칸이라 세션 reset 이 비운다(S-4a)');
    chk(m.detached === true, '  _acctDetached 가 섰다 (3절의 근거)');
    chk(['sched', 'myhome', 'shelf', 'gift', 'mallang', 'bug'].every(n => e.calls.includes(n + ':reset')), '  일정 · 마이홈 · 책장 · 선물함 · 말랑이 · 버그 제보 메모리도 비웠다');
    chk(e.errs.length === 0, '  다 비웠으면 오류 알림 없음 (' + e.errs.join(' / ') + ')');

    /* ①-2 한 칸이 던진다 — 나머지는 비우고, 못 비운 칸을 이름과 함께 한 번 알린다 */
    say('· ①-2 메모리를 비우는 한 칸(가챠)이 던진다');
    e = mkEnv({ gachaThrow: true }); fillA(e);
    r = await e.m.detach();
    chk(r && r.ok === true && e.calls.includes('closet:reset') && e.calls.includes('bug:reset') && e.m.mem().today === 0, '★ 던진 칸 뒤의 칸(옷장 · 버그 제보)도 비웠다');
    chk(e.errs.length === 1 && /^E-ACC-08\|gacha: gacha boom$/.test(e.errs[0]), '★ E-ACC-08 한 번 · 칸 이름과 까닭 (' + e.errs.join(' / ') + ')');

    /* ② 슬롯 push 가 거부된 기기 — 아무것도 안 지운다 */
    say('· ② 서버에 못 올린 캐릭터 고침이 남았다 — 로그아웃을 막고 아무것도 안 지운다');
    e = mkEnv({ unsaved: 1 }); fillA(e);
    r = await e.m.detach();
    chk(r && r.ok === false && /캐릭터/.test(r.reason || ''), '★ ok:false + 이유가 캐릭터를 가리킨다 (' + (r && r.reason) + ')');
    chk(e.LS.getItem(K.MY_USER_ID_KEY) === 'uA' && e.LS.getItem(K.LICENSE_KEY_STORAGE) === 'LIC-A' && e.LS.getItem('tw.roomFaceUrls') !== null, '★ 신원도 소지품도 그대로 (막힌 로그아웃은 삭제가 아니다)');
    chk(e.m.mem().today === 100 && e.m.mem().detached === false, '  메모리도 그대로');

    /* ③ 못 올린 고침 세기가 던진다 — 0 으로 치지 않고 «확인하지 못했어요» 로 막는다 */
    say('· ③ 못 올린 캐릭터 고침을 세지 못했다(모름)');
    e = mkEnv({ unsavedThrow: true }); fillA(e);
    r = await e.m.detach();
    chk(r && r.ok === false && r.kind === 'unknown' && /확인하지 못했어요/.test(r.reason || ''), '★ 모름은 막는다 — kind unknown (' + (r && r.kind) + ' · ' + (r && r.reason) + ')');
    chk(e.errs.length === 1 && /^E-ACC-09\|count boom$/.test(e.errs[0]), '★ E-ACC-09 로 알린다 (' + e.errs.join(' / ') + ')');
    chk(e.LS.getItem(K.MY_USER_ID_KEY) === 'uA' && e.m.mem().detached === false, '  아무것도 안 지웠다');
    e = mkEnv({ unsavedThrow: true }); fillA(e);
    r = await e.m.detach({ force: true });
    chk(r && r.ok === true && e.LS.getItem(K.MY_USER_ID_KEY) === null && e.m.mem().detached === true, '★ 두 번째 누름(force)은 모름이어도 나간다 — 강제 출구가 막히지 않는다');

    /* ④ 누적 시간이 안 올라갔다 */
    say('· ④ 집중 시간 미반영');
    /* 위 mkEnv 의 flush 스텁은 올린 걸로 치므로 정상 기기는 늘 통과한다.
       여기선 **못 올린 몫이 남은 채**(쓰기가 거부된 기기)로 돌린다. */
    const g = new Function('env', 'localStorage', 'window',
      Object.keys(K).map(n => 'const ' + n + " = '" + K[n] + "';").join('\n') + '\n' +
      "const accountLegacyStore={ migrateLegacy:()=>({}) }; const sessionLost=()=>false; const ME_CACHE_KEY='tw.me';\n" +
      "const flushFocus=async()=>{}; const unsentSec=()=>env.unsent; const setFocusTodaySec=()=>{}; const gachaMod={ resetMemory(){} }; const weeklyChal={ flush:async()=>{} }; const closetMod={ flushSlots:async()=>{}, waitFlush:async()=>{}, unsavedCount:()=>0, resetCloset(){} };\n" +
      "const clearTimeout=()=>{}; const setTimeout=()=>0;\n" +
      "let _focusTodaySec=0;\n" +
      "let extraSeatSlots=[];\n" +
      "let _plSets=[], _plCur=0, _plBio='', _plHomePublic=false, _plPrivate=false, _plPubSig=null; const getMyUserId=()=>'ME01'; const plMod={ flushPending:async(u)=>{ env.calls.push('flush:pl:'+(u||'')); }, blankSets:()=>[], st:" + PL_ST_MEM + " };\n" +
      "const notifyError=()=>{};\n" +
      [tmo, fList, fFlush, fPre, fWipe, fDet].join('\n') + "\nreturn _detachAccountLocal;");
    const FB_MIN = { deviceSessionLost: () => false };
    const lsOf = env => ({ getItem:k=>env.ls.has(k)?env.ls.get(k):null, setItem:(k,v)=>env.ls.set(k,String(v)), removeItem:k=>env.ls.delete(k), key:i=>Array.from(env.ls.keys())[i]||null, get length(){ return env.ls.size; } });
    let env4 = { ls: new Map([[K.MY_USER_ID_KEY, 'uA']]), unsent: 3600 };
    r = await g(env4, lsOf(env4), { firebaseAPI: FB_MIN })();
    chk(r && r.ok === false && /집중 시간/.test(r.reason || ''), '★ 올리기 뒤에도 못 올린 몫이 2분을 넘으면 막는다 (' + (r && r.reason) + ')');
    env4 = { ls: new Map([[K.MY_USER_ID_KEY, 'uA']]), unsent: 121 };
    r = await g(env4, lsOf(env4), { firebaseAPI: FB_MIN })();
    chk(r && r.ok === false, '  경계 — 121초는 막는다');
    env4 = { ls: new Map([[K.MY_USER_ID_KEY, 'uA']]), unsent: 120 };
    r = await g(env4, lsOf(env4), { firebaseAPI: FB_MIN })();
    chk(r && r.ok === true, '  경계 — 120초는 통과 (왕복 사이에 쌓인 폭)');
    env4 = { ls: new Map([[K.MY_USER_ID_KEY, 'uA']]), unsent: 0 };
    r = await g(env4, lsOf(env4), { firebaseAPI: FB_MIN })();
    chk(r && r.ok === true, '  못 올린 몫이 없으면 통과');

    /* ⑤ uid 가 없는 기기 — 검문 없이 그냥 지운다 */
    say('· ⑤ uid 없는 기기(이미 놓았거나 새 기기)');
    e = mkEnv({ unsaved: 1 }); e.LS.setItem(K.LICENSE_REQ_ID_KEY, 'REQ-?');
    r = await e.m.detach();
    chk(r && r.ok === true && e.calls.filter(c => c !== 'release' && !/:reset$/.test(c)).length === 0 && e.LS.getItem(K.LICENSE_REQ_ID_KEY) === null, '  올릴 곳이 없으니 서버를 안 부르고 지운다(기기 세션 놓기만 — 내 것일 때만 지우는 호출이라 무해)');

    /* ⑥ 오프라인 — firebaseAPI 없음 */
    e = mkEnv({ apiOn: false }); fillA(e);
    r = await e.m.detach();
    chk(r && r.ok === false && /네트워크/.test(r.reason || ''), '  firebaseAPI 가 없으면 막는다 (' + (r && r.reason) + ')');

    /* ⑥-2 접속 표시 — 친구에게 보이는 접속 표시 · 기기 자리는 realtime 이 쥔다(로그아웃의 bye). 앱이 Firebase presence 를 «꺼짐» 으로 쓰지 않는다 */
    say('· ⑥-2 firebaseAPI 없는 강제 로그아웃');
    e = mkEnv({ apiOn: false }); fillA(e);
    r = await e.m.detach({ force: true });
    chk(r && r.ok === true && e.LS.getItem(K.MY_USER_ID_KEY) === null, '  firebaseAPI 가 없는 강제 로그아웃도 던지지 않고 지운다');

    /* ⑦ 대기 중인 캐릭터 고침(3초 묶음)은 로그아웃이 기다리지 않고 바로 올린다 */
    e = mkEnv({}); fillA(e);
    await e.m.detach();
    chk(e.calls.indexOf('flush:slots:logout') >= 0, '  로그아웃은 못 올린 캐릭터 고침을 묶음 시간을 기다리지 않고 바로 올린다(closet.flushSlots)');

    /* ⑧ 🚪 [2026-09-20 · §2 제보 1] 출구 — 사유를 가르고, 전 항목을 세고, 강제 갈래는 부르는 쪽이 두 번째에만 연다 */
    say('· ⑧ 🚪 로그아웃 출구 — 사유 갈래 · 전 항목 · 강제');
    e = mkEnv({ unsaved: 1 }); fillA(e);
    r = await e.m.detach();
    chk(r && r.kind === 'denied' && /올리지 못했어요/.test(r.reason || ''), '★ 못 올린 고침이 남았으면 «올리지 못했어요» (denied)');
    e = mkEnv({ unsaved: 2 }); fillA(e);
    r = await e.m.detach();
    chk(r && r.items && r.items.length === 1, '★ 걸린 항목을 이름과 개수로 말한다 — 캐릭터 하나 묶음 (' + (r && r.items ? r.items.length : 0) + '개)');
    chk(r && r.items && r.items[0].label === '캐릭터 2개', '  항목에 **이름과 개수**가 있다 — «서버에 못 올린 것: 캐릭터 2개» (' + (r && r.items ? r.items.map(i => i.label).join(' · ') : '') + ')');
    chk(e.LS.getItem(K.MY_USER_ID_KEY) === 'uA', '  여전히 아무것도 안 지웠다');
    e = mkEnv({ unsaved: 1, fastTimeout: true }); fillA(e);
    r = await e.m.detach();
    chk(r && r.kind === 'timeout' && r.timedOut === true, '★ 8초 상한에 걸린 뒤의 «없다» 는 timeout — «아직 올리는 중» 이라고 말할 재료');
    e = mkEnv({ apiOn: false, unsaved: 1 }); fillA(e);
    r = await e.m.detach();
    chk(r && r.kind === 'offline' && r.items && r.items.length >= 1 && /캐릭터/.test(r.items[0].label), '  오프라인이어도 «무엇이 사라지는지» 는 옷장이 센다(못 올린 고침 수)');
    /* 강제 */
    e = mkEnv({ unsaved: 1 }); fillA(e);
    r = await e.m.detach({ force: true });
    chk(r && r.ok === true, '★ force 면 검문에 걸려도 지운다');
    chk(e.m.keys().filter(k => e.LS.getItem(k) !== null).length === 0 && e.m.mem().detached === true, '  강제로 지워도 목록 한 벌·메모리 전부 — 반쪽 로그아웃은 없다');
    chk(e.calls.indexOf('unsaved') >= 0 && !e.calls.includes('release'), '  강제로 지울 때도 검문(unsaved)은 한 번 해 본다 — 기기 세션은 realtime 이 정하므로 따로 놓지 않는다');
    chk(e.calls.filter(c => c.startsWith('flush:')).length === 4, '  강제여도 올리기는 한 번 더 해 본다(공짜다)');
    /* ⑨ mutation test: 지움 목록 글을 바꿔 같은 판정을 돌린다 */
    say('· ⑨ mutation test');
    const BREAKS = [
      ['라이선스 옛 키를 지움 목록에 넣음', fList.replace('LICENSE_REQ_ID_KEY', 'LICENSE_REQ_ID_KEY, LICENSE_KEY_STORAGE')],
      ['업로드 캐시(roomFaceUrls)를 목록에서 뺌', fList.replace("'tw.roomFaceUrls'", "'tw.noSuchKey'")],
    ];
    const missed = [];
    for(const [what, list] of BREAKS){
      if(list === fList){ missed.push('글 못 찾음: ' + what); continue; }
      const m = mkEnv({ list }); fillA(m); await m.m.detach();
      if(listOk(m)) missed.push(what);
    }
    chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' · 못 잡음: ' + missed.join(' · ') : ''));

    await logoutOrder();
    await logoutExit();
    done();
  })().catch(err => { huh('2절 실행 오류: ' + (err && err.stack || err)); done(); });
}

/* ── 2-b. _loginDoLogout: 검문 뒤에만 로그인을 놓는다(account.js 원본을 떼어 가짜 검문 · 가짜 로그인 흐름 위에서) ──
   거꾸로 하면 세션이 끊긴 채 올리기가 거부되고 검문이 그걸 «못 올렸다» 로 읽어 로그아웃이 늘 막힌다. */
async function logoutOrder(){
  say('· ⑩ _loginDoLogout: 검문(_detachAccountLocal) 뒤에만 loginFlowMod.logout');
  const fDo = grabFn(SRC, '_loginDoLogout', 'async function ');
  if(!fDo){ chk(false, '_loginDoLogout 을 못 떼어 옴'); return; }
  const run = async (src, detachOk) => {
    const calls = [];
    const f = new Function('calls', 'detachOk', [
      "async function _detachAccountLocal(opt){ calls.push('detach' + (opt && opt.force ? ':force' : '')); return detachOk ? { ok:true } : { ok:false, reason:'못 올림', kind:'denied' }; }",
      "const loginFlowMod = { logout: async () => { calls.push('logout'); } };",
      src, 'return _loginDoLogout;'].join('\n'))(calls, detachOk);
    const r = await f();
    return { r, calls };
  };
  const judge = async (src) => {
    const a = await run(src, true), b = await run(src, false);
    return {
      pass: a.r && a.r.ok === true && a.calls.join() === 'detach,logout',
      block: b.r && b.r.ok === false && b.calls.join() === 'detach',
    };
  };
  const J = await judge(fDo);
  chk(J.pass, '★ 검문을 통과하면 지운 뒤(detach) 로그인을 놓는다(logout 한 번)');
  chk(J.block, '★ 검문에 걸리면 signOut 도 안 한다: logout 0번 · 세션도 로컬도 그대로');
  const swap = fDo.replace("  const r = await _detachAccountLocal(opt);\n  if(!r.ok) return r;\n  try{ await loginFlowMod.logout(); }catch(_){}",
    "  try{ await loginFlowMod.logout(); }catch(_){}\n  const r = await _detachAccountLocal(opt);\n  if(!r.ok) return r;");
  const noGate = fDo.replace("  if(!r.ok) return r;\n", '');
  const S1 = swap !== fDo ? await judge(swap) : null, S2 = noGate !== fDo ? await judge(noGate) : null;
  chk(!!S1 && !(S1.pass && S1.block), '  mutation test: 로그인 놓기를 검문 앞으로 옮기면 빨강');
  chk(!!S2 && !S2.block, '  mutation test: 검문에 걸려도 로그인을 놓으면 빨강');
}

/* ── 2-c. 로그아웃 확인 상자: [그래도 로그아웃] 은 두 번째 실패에서만 · 누르면 바로 force 로(my-info.js 원본) ── */
async function logoutExit(){
  say('· ⑪ my-info.js 로그아웃 출구: 두 번째 실패에서만 [그래도 로그아웃]');
  const MI_FILE = ['my-info.js', 'parts/account/my-info.js', 'app/parts/account/my-info.js'].find(c => fs.existsSync(c));
  const MI = MI_FILE ? fs.readFileSync(MI_FILE, 'utf8') : '';
  const a = MI.indexOf('    let _logoutFails = 0;'), b = MI.indexOf("    if(forceBtn) forceBtn.onclick = () => runLogout(forceBtn, true);");
  if(a < 0 || b < 0){ chk(false, 'my-info.js 로그아웃 출구 본문을 못 떼어 옴'); return; }
  const body0 = MI.slice(a, b) + "    if(forceBtn) forceBtn.onclick = () => runLogout(forceBtn, true);\n";
  const run = async (body) => {
    const els = {}, el = (id) => (els[id] = els[id] || { id, style: { display: '' }, disabled: false, textContent: id, onclick: null });
    ['acctLogoutForce', 'acctLogoutBtn', 'acctLogoutYes', 'acctLogoutCancel', 'acctLogoutConfirm', 'acctLogoutDone'].forEach(el);
    const log = [];
    const f = new Function('$', '_loginDoLogout', 'say', 'markLeft', '_acctRelaunchAfterDetach', body + '\nreturn null;');
    f((id) => els[id] || null, async (opt) => { log.push(opt && opt.force ? 'force' : 'normal'); return opt && opt.force ? { ok:true } : { ok:false, kind:'denied' }; },
      () => {}, () => log.push('left'), () => log.push('relaunch'));
    const forceShown = () => els.acctLogoutForce.style.display === 'block';
    els.acctLogoutBtn.onclick();
    const s0 = forceShown();
    await els.acctLogoutYes.onclick(); const s1 = forceShown();
    await els.acctLogoutYes.onclick(); const s2 = forceShown();
    await els.acctLogoutForce.onclick();
    return { s0, s1, s2, log: log.join() };
  };
  const ok = (R) => !R.s0 && !R.s1 && R.s2 && R.log === 'normal,normal,force,left,relaunch';
  let R = null; try{ R = await run(body0); }catch(e){ chk(false, '돌리다 던짐: ' + e.message); return; }
  chk(!R.s0 && !R.s1, '★ 첫 실패에는 [그래도 로그아웃] 이 안 열린다(«다시 시도» 뿐)');
  chk(R.s2, '★ 두 번째 실패에서 [그래도 로그아웃] 이 열린다');
  chk(R.log === 'normal,normal,force,left,relaunch', '  누르면 확인 없이 바로 force 로 로그아웃하고 다시 켠다 (' + R.log + ')');
  const m1 = body0.replace('if(_logoutFails >= 2) showForce(true);', 'showForce(true);');
  let M = null; try{ M = await run(m1); }catch(_){}
  chk(m1 !== body0 && !(M && ok(M)), '  mutation test: 첫 실패에 바로 열면 빨강');
}

function done(){
  /* 비동기 조각이 끝나길 잠깐 기다린다. 스텁 await 몇 개뿐이라 한 틱이면 된다 */
  setTimeout(() => {
    say('');
    say('sim-account-switch.js: ' + pass + ' 통과 · ' + fail + ' 실패' + (huhs ? ' · ' + huhs + ' 의문' : ''));
    process.exitCode = fail ? 1 : 0;
  }, 50);
}
