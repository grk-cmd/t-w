/* closet-snapshot.js — 🧬 옷장 표시 전용 스냅샷 (검사 sim-closet-snapshot.js)
   [왜] 0.14 부터 옷장은 서버가 원본이라(closet.js) 켤 때 런처 캐릭터가 /v2/me → 업데이트 확인 → 이 PC 등록 → 카탈로그 · 옷장 받기를
     다 기다린 뒤에야 보였다(Cloudflare 를 거쳐 요청마다 0.5~1.5초 — 빈 런처 3~6초). 그래서 서버와 맞춘 슬롯 칸의 서버 def 를
     이 계정 칸(account-store.js `tw.closetSnap`)에 적어 두고, 다음에 켤 때 계정 칸이 열리자마자 지금 칸 캐릭터를 런처에 먼저 그린다.
     서버 옷장이 오면 그것으로 바뀐다(서버가 늘 이긴다).
   [표시 전용 — 지키는 것]
     · 그린 캐릭터는 slots[] 에 넣지 않는다. 저장(saveSlots · closet 쓰기) · 편집 · 휴지통 · 보관함 이동 · 누르면 실행 · [＋] 는 slots[] 만 보므로 스냅샷이 서버로 갈 길이 없다.
       그래서 이 모듈은 slots 배열 · 저장 · 서버 쓰기를 deps 로 받지 않는다 — 칸이 찼는지 묻는 slotFilled(i) 만(검사가 받는 이름을 센다).
     · 맨 위층이다 — 옷장 · 런처 그리기 쪽 모듈은 이 모듈을 모른다(app.js 가 옷장 onChange 에 sync 를, renderLauncher 뒤에 paint 를 건다 · sim-dep-cycles).
     · 옷장이 처음 받는 동안('idle' · 'loading')만 보인다. 'ready' 면 서버 것만, 'failed' 면 오늘처럼 «못 불러왔어요 · 다시 시도» — 지난 캐릭터로 실패를 가리지 않는다.
       한 번 'ready' · 'failed' 를 보면 이번 세션에는 다시 보이지 않는다(다시 시도 중에는 «불러오는 중»).
     · 합치기 · 충돌 판정 · 다시 시도 없음. 방 · realtime 으로 보내지 않는다(남에게는 서버 옷장에서 온 slots[] 만 간다).
   [쓰는 때] 옷장이 바뀔 때마다 sync() — closet.js serverSlots() 가 'ready' 일 때만 서버와 맞춘 칸을 내놓는다(아니면 null · 안 씀). 같은 글이면 다시 쓰지 않는다.
   [읽는 때] app-boot 의 OPENED 칸(closetSnap) — 계정 칸을 연 직후 show() 한 번. 지금 칸(curSlot) 하나만 그림을 받아(slot-codec _slotFromServerObj — Storage 그림 GET) 그린다.
   [그리기] paint() — app.js renderLauncher 가 creator-open.js 의 그리기 바로 뒤에 부른다. 지금 칸이 비어 있고 스냅샷이 보일 때만 미리보기에 그리고 «불러오는 중» 칸을 가린다.
   [실패] 스냅샷이 없으면 오늘과 같다(«불러오는 중»). 글이 깨졌거나 모양이 틀리면 · 그림을 못 받으면 console.warn + 진단 한 줄(note)을 종류마다 한 번 남기고 쓰지 않는다.
     계정 칸에 못 적으면(저장 공간) 옛 스냅샷을 지운다 — 옛 옷장이 보이지 않게.
   [계정] 계정 칸이라 다른 계정의 스냅샷은 읽히지 않는다. 세션이 끝나면 reset — 보이던 캐릭터를 버리고, 받는 중이던 그림 답도 버린다(gen).
   deps: accountStore(account-store — get · setQuiet · remove) · decode(서버 def → 화면 칸 · slot-codec _slotFromServerObj) · closetState() · serverSlots()(closet.js) · curSlot() · slotFilled(i) ·
         launcherPrevMod()(setLauncherChar) · CHAR_SLOT_MAX · note(진단 한 줄) · 전역 document(#lcEmpty · #lcPreview)
   내놓는 것: sync() · remember(slotIds, defsById) · show() · paint() · displayAt(i) · reset() · KEY
   순수(TwClosetSnapshot 위): pack(slotIds, defsById, max) · unpack(text, max) · KEY
   classic script — window.TwClosetSnapshot. app.js 가 renderLauncher 바로 앞에서 createClosetSnapshot 으로 만든다(만들 때 읽기 · 쓰기 · 그리기 0). */
(function(){
'use strict';

const KEY = 'tw.closetSnap';
const VERSION = 1;
const SHOW_STATES = Object.freeze(['idle', 'loading']);   // 옷장이 처음 받는 동안만 보인다

/* 서버와 맞춘 칸 → 글. def 가 없는 칸은 비운다(보일 것이 없다) */
function pack(slotIds, defsById, max){
  const slots = [], defs = {};
  for(let i = 0; i < max; i++){
    const id = slotIds[i];
    const def = typeof id === 'string' && id ? defsById[id] : null;
    if(def && typeof def === 'object'){ slots.push(id); defs[id] = def; }
    else slots.push(null);
  }
  return JSON.stringify({ v: VERSION, slots, defs });
}
/* 글 → { slots, defs } · 없으면 null · 깨졌거나 모양이 틀리면 던진다(부르는 쪽이 한 번 알리고 버린다) */
function unpack(text, max){
  if(text === null || text === undefined || text === '') return null;
  const o = JSON.parse(text);
  if(!o || o.v !== VERSION || !Array.isArray(o.slots) || o.slots.length !== max || !o.defs || typeof o.defs !== 'object') throw new Error('스냅샷 모양이 틀림');
  for(const id of o.slots){
    if(id === null) continue;
    if(typeof id !== 'string' || !o.defs[id] || typeof o.defs[id] !== 'object') throw new Error('스냅샷 칸이 틀림');
  }
  return { slots: o.slots, defs: o.defs };
}

/** @param {{
 *   accountStore: { get: (key: string) => (string|null), setQuiet: (key: string, value: string) => boolean, remove: (key: string) => boolean },   // 계정 칸(shared/account-store.js)
 *   decode: (serverDef: object) => Promise<object>,   // 서버 def → 화면 칸(slot-codec _slotFromServerObj — 그림을 받는다 · 못 받으면 던진다)
 *   closetState: () => ('idle'|'loading'|'ready'|'failed'),   // 옷장 상태(closet.js state)
 *   serverSlots: () => ({ ids: (string|null)[], defs: Object<string, object> } | null),   // 서버와 맞춘 칸(closet.js — 'ready' 가 아니면 null)
 *   curSlot: () => number,                            // 지금 런처에 보이는 칸
 *   slotFilled: (i: number) => boolean,               // 그 칸에 서버 캐릭터가 앉았나(slots[i]) — 앉았으면 그리지 않는다
 *   launcherPrevMod: () => { setLauncherChar: (def: object) => void },   // 런처 미리보기(launcher-preview.js)
 *   CHAR_SLOT_MAX: number,
 *   note: (line: string) => void,                     // 진단 기록 한 줄(companion.diagNote)
 * }} deps */
function createClosetSnapshot(deps){
const accountStore = deps.accountStore;
const decode = deps.decode;
const closetState = deps.closetState;
const serverSlots = deps.serverSlots;
const curSlot = deps.curSlot;
const slotFilled = deps.slotFilled;
const launcherPrevMod = deps.launcherPrevMod;
const CHAR_SLOT_MAX = deps.CHAR_SLOT_MAX;
const note = deps.note;

let shown = null;       // { i, obj } — 지금 런처에 보이는 스냅샷 캐릭터(slots[] 밖)
let gen = 0;            // 세션이 끝나면 올린다 — 받는 중이던 그림 답을 버린다
let lastText = null;    // 마지막으로 계정 칸에 적은 글 — 같으면 다시 쓰지 않는다
const warned = new Set();
function warnOnce(kind, what, e){
  if(warned.has(kind)) return;
  warned.add(kind);
  console.warn('[옷장 스냅샷] ' + what + ' — 쓰지 않아요', e);
  note('[옷장 스냅샷] ' + what);
}

/* 옷장이 바뀌었다(closet onChange) — 스냅샷이 보이다 'ready' · 'failed' 가 되면 내리고, 'ready' 일 때만 서버와 맞춘 칸을 적는다.
   'failed' 는 런처를 다시 그리지 않으니 여기서 내린다 — 내리지 않으면 지난 캐릭터가 «못 불러왔어요 · 다시 시도» 를 가린다 */
function sync(){
  if(shown && !live()) unpaint();
  const s = serverSlots();
  if(s) remember(s.ids, s.defs);
}
function remember(slotIds, defsById){
  const text = pack(slotIds, defsById, CHAR_SLOT_MAX);
  if(text === lastText) return;
  if(accountStore.setQuiet(KEY, text)){ lastText = text; return; }
  lastText = null;
  warnOnce('write', '계정 칸에 적지 못했어요', null);
  accountStore.remove(KEY);   // 옛 옷장이 다음에 보이지 않게
}

/* 계정 칸이 열린 직후 한 번(app-boot OPENED) — 지금 칸의 스냅샷 캐릭터를 받아 그린다.
   @return 'shown' | 'none'(스냅샷 · 그 칸 없음) | 'corrupt' | 'failed'(그림 못 받음) | 'late'(그 사이 세션 끝 · 옷장이 옴 · 칸이 바뀜) */
async function show(){
  const g = gen;
  let snap;
  try{ snap = unpack(accountStore.get(KEY), CHAR_SLOT_MAX); }
  catch(e){ warnOnce('read', '저장본이 깨졌어요', e); return 'corrupt'; }
  if(!snap) return 'none';
  const i = curSlot();
  const id = snap.slots[i];
  if(!id) return 'none';
  let obj;
  try{ obj = await decode(snap.defs[id]); }
  catch(e){ if(g === gen) warnOnce('decode', '그림을 받지 못했어요', e); return 'failed'; }
  if(g !== gen || !live() || curSlot() !== i) return 'late';
  shown = { i, obj };
  paint();
  return 'shown';
}
/* 옷장이 처음 받는 중인가 — 'ready' · 'failed' 를 보면 그린 캐릭터를 버린다(이번 세션엔 다시 안 보인다) */
function live(){
  if(SHOW_STATES.includes(closetState())) return true;
  shown = null;
  return false;
}
/* 런처 그리기가 칸 i 를 그릴 때 — slots[i] 가 비어 있으면 이것을 본다. 옷장이 처음 받는 동안 · 그 칸일 때만 */
function displayAt(i){
  if(!shown || !live() || shown.i !== i) return null;
  return shown.obj;
}
/* 런처를 그린 뒤(app.js renderLauncher) — 지금 칸이 비어 있고 스냅샷이 보일 때만 그린다. 서버 캐릭터가 앉은 칸은 손대지 않는다(서버가 이긴다) */
function paint(){
  const i = curSlot();
  if(slotFilled(i)) return;
  const obj = displayAt(i);
  if(!obj) return;
  document.getElementById('lcEmpty').style.display = 'none';
  document.getElementById('lcPreview').style.display = 'block';
  launcherPrevMod().setLauncherChar(obj);
}
/* 스냅샷을 내린다 — 서버 캐릭터가 앉은 칸은 런처 그리기가 이미 그렸으니 손대지 않는다 */
function unpaint(){
  if(slotFilled(curSlot())) return;
  document.getElementById('lcEmpty').style.display = 'flex';
  document.getElementById('lcPreview').style.display = 'none';
  launcherPrevMod().setLauncherChar(null);
}
/* 세션이 끝남(로그아웃 · 계정 바뀜 · 등록 취소) — 보이던 캐릭터 · 받는 중 답 · 적은 글 기억을 버린다 */
function reset(){ gen++; shown = null; lastText = null; }

return { sync, remember, show, paint, displayAt, reset, KEY };
}

const api = { createClosetSnapshot, pack, unpack, KEY };
if(typeof window !== 'undefined') window.TwClosetSnapshot = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
