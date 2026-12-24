/* sim-gacha-prune.js — 🎰 미보유 가챠 파츠 자동 해제(pruneUnownedGachaParts) 검증기
   실행: node sim-gacha-prune.js  (app.js · gacha.js · smoke.js 와 같은 폴더에서)
   ※ 🎰 가챠 코어는 parts/character/gacha.js 로 옮겼다(앱 FSD 8번) — html 처럼 app.js 앞에 먼저 평가하고, 보유분 · 회수 · 동기화는 gachaMod 로 부른다.

   제보 재현(보유분은 서버가 원본 — 받은 뒤에만 회수한다):
     · A기기에서 뽑아 착용 → B기기 연동 → 보관함은 ❔인데 화면엔 그대로 붙어 있다
     · 패치 전부터 켜져 있던 PC에서 초기화된 욕조가 계속 보인다(보관함에도 없어 해제 불가) */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs'), vm = require('vm');

let smokeSrc = fs.readFileSync('smoke.js', 'utf8');
const cut = smokeSrc.indexOf('/* ── 실행');
smokeSrc = smokeSrc.slice(0, cut).split('\n')
  .filter(l => !/require\(|const FILE =|if \(!FILE\)|process\.exit/.test(l)).join('\n');
vm.runInThisContext(smokeSrc, { filename: 'smoke-stubs.js' });

const realST = require('timers').setTimeout;
globalThis.setTimeout = (fn, ms) => realST(fn, ms || 0);
globalThis.clearTimeout = require('timers').clearTimeout;
globalThis.setInterval = () => 0;          // 10분 tick 은 돌리지 않는다
globalThis.clearInterval = () => {};

const probe = `
;globalThis.__P = {
  seats, slots,
  getSaved: ()=>savedParts, setSaved: v=>{ savedParts = v; },
  getOwned: ()=>gachaMod.owned(),  setOwned: v=>{ gachaMod.state.setOwned(v); },
  prune: ()=>gachaMod.pruneUnownedGachaParts(),
  merge: o=>mergeCatalogIntoSavedParts(o),
  stubScene: fn=>{ getPartScene = fn; },
  sync: ()=>gachaMod.pullGacha(false),
  setApi: o=>Object.assign(gachaApiMod, o),
  catIds: (d,c)=>catEquippedIds(d,c),
  addEntry: (d,c,e)=>addEntryToCat(d,c,e),
  setAdmin: v=>{ isAdmin = v; },
  closetLoaded: ()=>applySlotObjs([], new Set()),
};`;

const say = console.log; console.log = ()=>{}; console.warn = ()=>{};
/* 프리미엄을 서버가 확인했나(account-state.js premiumKnown) — 꾸미기 창(wardrobe.js)이 읽는다. 이 검사는 계정 모듈을 싣지 않으니 «확인됨» 으로 둔다 */
globalThis.premiumKnown = () => true;
/* gacha.js 가 없으면 «못 찾음» 으로 멈춘다 — app.js 만 굴리면 빈 껍데기(GACHA_OFF)라 아무것도 안 지킨 채 초록이 된다. */
if (!fs.existsSync('gacha.js')) { say('  ? 원본 못 찾음 — gacha.js'); process.exit(2); }
try { vm.runInThisContext(fs.readFileSync('gacha.js', 'utf8'), { filename: 'gacha.js' }); vm.runInThisContext(_joinRenderer(fs.readFileSync('app.js', 'utf8')) + probe, { filename: 'app.js' }); }
catch (e) { console.log = say; say('✗ app.js 평가 실패: ' + (e && e.stack || e).toString().split('\n').slice(0,14).join(' | ')); process.exit(1); }
console.log = say;

const P = globalThis.__P;
/* 🪪 [CHECKS 개정 38] 이 기기는 «이미 쓰던 사용자» 다 — uid 를 심는다(부팅 **뒤**라 HAD_USER_ID_AT_BOOT 는 옛날처럼 false).
   예전엔 app.js getMyUserId() 가 첫 호출에서 uid 를 만들어 줘서 준비가 필요 없었다(회원가입 설계 §6-①).
   판정은 한 글자도 안 바꿨다. */
globalThis.localStorage.setItem('tw.myUserId', 'usimdevice0001');
let fail = 0;
const chk = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

const CAT = 'hat';
const REC = { id:'g_bath', cat:CAT, name:'욕조', gacha:true, season:'summer', stackable:true };

function freshWorld(){
  P.seats.length = 0;
  const seat = {
    isMe:true, remote:false,
    charDef:{ equippedParts:{}, partXfMemory:{} },
    group:{ children:[], add(){}, remove(){}, traverse(){} },
    equippedPartObjs:{}, stackedPartObjs:{},
  };
  P.addEntry(seat.charDef, CAT, { id:REC.id, xf:null });
  P.seats.push(seat);
  return seat;
}
const wearing = seat => P.catIds(seat.charDef, CAT).includes(REC.id);

/* 서버 스텁 — 가챠 서버 경로(gachaApi.load)를 갈아 끼운다. owned 를 비운 채 읽기에 성공한다(= B기기 / 초기화된 계정) */
function serverStub({ readOk = true, owned = {}, delay = 0 } = {}){
  P.setApi({ load: () => new Promise((res, rej) => realST(() => readOk ? res({ owned, unlocked: {}, earned: 0, bonus: 0, left: 0, season: 'summer' }) : rej(Object.assign(new Error('x'), { kind: 'unavailable' })), delay)) });
}

(async ()=>{
say('\n── 1. 카탈로그가 준비된 상태 (정상 경로)');
{
  P.setSaved([REC]); P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ owned:{} });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  chk(!wearing(seat), '보유 0인 가챠 파츠가 착용 목록에서 빠진다');
}

say('\n── 2. 부팅 경쟁 — 카탈로그(savedParts)가 아직 안 내려왔을 때');
{
  P.setSaved([]); P.setOwned({}); P.setAdmin(false);
  P.stubScene(()=>Promise.reject(new Error('GLB 없음')));   // 부착은 이 검증기의 관심사가 아니다
  const seat = freshWorld();
  serverStub({ owned:{} });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  say('    (이 시점엔 카탈로그가 없어 회수가 물러난다 — 착용 유지: ' + wearing(seat) + ')');

  // 카탈로그가 뒤늦게 도착하는 실제 경로(구독 콜백)로 넣는다
  try{ P.merge({ [REC.id]: { cat:REC.cat, name:REC.name, gacha:true, season:REC.season, stackable:true } }); }
  catch(e){ say('    ⚠ mergeCatalogIntoSavedParts 실패: ' + e.message); }
  await new Promise(r=>realST(r, 30));
  chk(!wearing(seat), '카탈로그가 도착한 그 순간 정리된다');
}

say('\n── 3. 서버 읽기 실패 (오프라인 부팅) — 설계상 정리하지 않는 것이 맞다');
{
  P.setSaved([REC]); P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ readOk:false });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  chk(wearing(seat), '보유분을 모르면 벗기지 않는다(의도된 동작)');
}

say('\n── 4. 재진입 가드 — 느린 부팅 동기화 중에 보관함을 열면');
{
  P.setSaved([REC]); P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ owned:{}, delay: 300 });
  const boot = P.sync();            // 진행 중
  await new Promise(r=>realST(r, 50));
  await P.sync();                         // 사용자가 T키를 누른 순간 — 삼켜지지만 적어 둔다
  await new Promise(r=>realST(r, 20));
  say('    (읽기가 끝나기 전엔 판단하지 않는다 — 착용 유지: ' + wearing(seat) + ')');
  await boot; await new Promise(r=>realST(r, 100));
  chk(!wearing(seat), '읽기가 끝나는 즉시 맞춰진다(삼켜진 요청이 재시도된다)');
  await new Promise(r=>realST(r, 400));   // 삼켜진 요청이 한 번 더 도는 것까지 끝나야 다음 장면이 «받는 중» 에 걸리지 않는다
}

say('\n── 5. 카탈로그에서 사라진 파츠 (시즌 종료·이관 중) — 의도된 미지원');
{
  P.setSaved([{ id:'other', cat:CAT, gacha:true }]);   // g_bath 레코드가 없다
  P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ owned:{} });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  say((wearing(seat) ? '  · ' : '  ✓ ') + '카탈로그에 없는 착용 파츠 — 조회 실패를 「가챠 아님」으로 단정하지 않는 관례라 남는다');
}

say('\n── 6. gacha 플래그가 지워진 파츠 (migrate 사고 흔적) — 의도된 미지원');
{
  P.setSaved([{ id:'g_bath', cat:CAT, name:'욕조' }]);  // gacha:false
  P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ owned:{} });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  say((wearing(seat) ? '  · ' : '  ✓ ') + 'gacha 플래그를 잃은 파츠 — 같은 이유로 남는다(카탈로그 완료 신호가 생기면 열 수 있다)');
}

say('\n── 6-2. 옷장 받기가 가챠 받기보다 늦게 끝남 — 받아 앉힌 뒤에도 회수');
{
  P.setSaved([REC]); P.setOwned({}); P.setAdmin(false);
  P.seats.length = 0;
  serverStub({ owned:{} });
  await P.sync();
  await new Promise(r=>realST(r, 30));
  const seat = freshWorld();   // 가챠는 이미 받았고, 이제서야 서버 옷장의 캐릭터가 앉는다
  await P.closetLoaded();
  await new Promise(r=>realST(r, 30));   // 벗길 것이 보이면 보유분을 다시 받아 확인한 뒤 벗긴다
  chk(!wearing(seat), '옷장을 받아 앉힌 뒤 미보유 가챠 파츠를 벗긴다(가챠가 먼저 끝나 빈 슬롯을 보고 지나간 경우)');
}

say('\n── 7. 서버가 «가졌다» 고 하는 파츠 — 내 파츠를 벗기면 안 된다');
{
  P.setSaved([REC]); P.setOwned({}); P.setAdmin(false);
  const seat = freshWorld();
  serverStub({ owned:{ [REC.id]: 2 } });
  await P.sync();
  await new Promise(r=>realST(r, 60));
  chk(wearing(seat), '서버 보유분에 있는 파츠는 착용이 그대로다');
  chk((P.getOwned()[REC.id]|0) === 2, '보유분은 서버 값으로 받는다');
}

say(fail ? '\n✗ 실패 ' + fail + '건' : '\n✓ 전부 통과');
})();
