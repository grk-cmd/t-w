/*
 * 💬 대화 기록 — 서버 3일 + 이 PC 화면 캐시 + 시각으로 이어 받기 (entities · 검사 sim-chat-history.js)
 * 서버 경로를 모른다 — 이어 받기(subscribeSince) · 방장 지우기(clearLog)는 대화 포트(chat/chat-rt.js)를 firebase-init.js 가 잇는다.
 *
 * [왜] 예전엔 대화창을 열 때마다 마지막 100줄을 onValue 로 통째 구독했다. 서버 기록에는 보관 기간이 없어 계속 쌓였고,
 *   그 100줄 밖의 대화는 볼 길이 없었다. 지금은 카카오톡처럼
 *   ・서버  — 3일만 둔다(functions/chat-expire.js 가 매일 지운다 · CHAT_SERVER_KEEP_MS). 채널마다 최근 CHAT_KEEP_MAX 줄을 넘는 것도 그때 지운다
 *   ・이 PC — 워킹룸 · 시크릿룸 대화를 IndexedDB 에 채널마다 최근 CHAT_KEEP_MAX 줄까지 쌓는다(넘으면 옛 줄부터 지움).
 *     공용 투게더룸은 저장하지 않는다(요청 — 공용 방은 기록을 남기지 않음). 두 방 모두 방에 있는 동안 이 PC 메모리에 둔다 —
     방 · 탭마다 처음 한 번만 받고(시크릿룸은 이 PC 저장 뒤만 서버에서), 그 뒤 줄은 대화창이 닫혀 있어도 받아 둔다(다시 열면 요청 없이 바로 그림). 방을 나가면 버린다(dropMemory)
 *   ・이어 받기 — 저장된 마지막 ts(서버 시각) 이후만 받는다. 순서 · 커서는 push key 가 아니라 ts 다
 *     (key 는 보낸 사람 시계로 만들어져 어긋난다 — firebase-init.js _chatOrder 주석). 그래서 규칙에 ts 색인이 있다.
 * [받은 것은 지우지 않는다] 서버에서 3일이 지나 지워져도 이미 받은 줄은 화면 · 저장에 그대로 둔다(이어 받은 구간 앞 줄).
 *   화면 · 저장에서 지우는 것은 CHAT_KEEP_MAX 를 넘은 옛 줄과 다섯뿐: ① 방장 [지우기] 표시 줄(CLEAR_SYS) ② 채널 삭제 · 같은 자리에 새 채널(syncTabs)
 *   ③ 내가 직접 방을 나감(wipeRoom — 연결 끊김 · 정원 초과 같은 «튕김» 은 아니다) ④ 설정 › 저장된 대화 지우기(wipeAll) · 계정 놓기(wipeAccount)
 *   ⑤ 이어 받은 구간 맞추기(staleLocal) — 서버가 그 구간을 다 돌려줬는데 없는 이 PC 줄(서버에 없는 id 로 남은 사본이 두 번 보이던 것)
 * [방장 지우기 표시] 서버 노드를 지우면 커서 구독으로는 «지워졌다» 를 알 수 없고, 꺼져 있던 사람은 아예 못 본다.
 *   그래서 지운 뒤 표시 줄 하나(sys: 'clr')를 남긴다 — 이 줄보다 앞은 모두 버린다. 서버 3일 정리는 이 줄을 남긴다.
 *   옛 앱에는 평범한 한 줄(«알림 : 🗑 …»)로 보인다.
 * ⚠️ 저장 칸(scope) = DB 주소 + 계정 코드(accountScope) — 운영과 dev(start:dev)가 같은 PC 에서 돌고, 한 PC 를 여러 계정이 쓴다.
 *   계정 코드가 없던 옛 칸(DB 주소만)은 업데이트 뒤 대화를 처음 여는 계정이 한 번 가져간다(adopt — 옮기고 옛 칸은 지움).
 */

export const CHAT_SERVER_KEEP_MS = 3 * 24 * 3600 * 1000;   // 서버 보관 — functions/chat-expire.js 와 같은 값(검사가 대조)
export const CHAT_CURSOR_MARGIN_MS = 60 * 1000;            // 커서를 이만큼 앞에서 다시 받는다(같은 ts · 늦게 확정된 줄) — id 로 겹침을 거른다
export const CHAT_FIRST_LIMIT = 100;                        // 저장된 것이 없을 때 처음 받는 줄 수 — 예전 본문 구독과 같다
export const CHAT_KEEP_MAX = 300;                           // 채널마다 남기는 최근 줄 수 — 서버(functions/chat-expire.js) · 이 PC · 화면이 같은 값(검사가 대조)
export const CHAT_STORE_GRACE_MS = 2 * 60 * 1000;           // 이 PC 가 받은 지 이만큼 안 된 줄은 맞추기에서 지우지 않는다 — 서버는 퍼뜨린 뒤 묶어서 저장한다(실패하면 다시). ⚠️ 서버 설정 room.chatStoreRetry 의 최대 재시도 시간보다 커야 맞다(policy-constants.allow b)
export const CLEAR_SYS = 'clr';
export const CLEAR_MARK = { name: '알림', text: '🗑 방장이 대화 기록을 지웠어요', sys: CLEAR_SYS };
const SECRET_ROOM_PREFIX = 'SCRT-';                         // 시크릿룸도 채널은 togetherroom 이다 — 코드로 가른다
const IDB_NAME = 'tw-chat-history';
const ADOPT_MARK = 'adopted';                               // tabs 칸의 표시 줄 키 [scope, '', ADOPT_MARK] — 방 코드는 빈 글이 아니라 겹치지 않는다
const FLUSH_MS = 30;                                        // 첫 구독의 child_added 수십 개를 한 번에 그린다

/* 순서 — 서버 ts 가 먼저, 같거나 없으면 id. firebase-init.js 가 같은 함수를 쓴다(_chatOrder). */
export function chatOrder(a, b){
  const ta = (typeof a.ts === 'number' && a.ts > 0) ? a.ts : null;
  const tb = (typeof b.ts === 'number' && b.ts > 0) ? b.ts : null;
  if(ta !== null && tb !== null && ta !== tb) return ta - tb;
  const ka = String(a.id || ''), kb = String(b.id || '');
  return ka < kb ? -1 : (ka > kb ? 1 : 0);
}
/* 합치기 — id 가 같으면 나중 것(서버가 ts 를 확정한 값)이 이긴다 */
export function mergeMsgs(list, add){
  const m = new Map();
  (list || []).forEach(x => { if(x && x.id) m.set(x.id, x); });
  (add || []).forEach(x => { if(x && x.id) m.set(x.id, x); });
  return Array.from(m.values()).sort(chatOrder);
}
/* 마지막 지우기 표시보다 앞은 버린다(표시 줄은 남긴다). dropped = 버린 id */
export function applyClear(list){
  let at = -1;
  (list || []).forEach((x, i) => { if(x && x.sys === CLEAR_SYS) at = i; });
  if(at <= 0) return { list: list || [], dropped: [] };
  return { list: list.slice(at), dropped: list.slice(0, at).map(x => x.id) };
}
/* 최근 CHAT_KEEP_MAX 줄만 남긴다(chatOrder 로 정렬된 목록). dropped = 버린 옛 줄 id */
export function capList(list){
  const l = list || [];
  if(l.length <= CHAT_KEEP_MAX) return { list: l, dropped: [] };
  const cut = l.length - CHAT_KEEP_MAX;
  return { list: l.slice(cut), dropped: l.slice(0, cut).map(x => x.id) };
}
/* 지우기 표시 → 개수 상한 순서로 정리한다 */
function tidy(list){
  const a = applyClear(list), b = capList(a.list);
  return { list: b.list, dropped: a.dropped.concat(b.dropped) };
}
/* 이어 받을 자리 — 확정된 ts 의 최댓값에서 여유만큼 앞. 저장된 것이 없으면 null(= 처음 받기) */
export function sinceOf(list){
  let mx = 0;
  (list || []).forEach(x => { if(x && typeof x.ts === 'number' && x.ts > mx) mx = x.ts; });
  return mx > 0 ? Math.max(0, mx - CHAT_CURSOR_MARGIN_MS) : null;
}
/* 이 PC 에 저장하는 방인가 — 공용 투게더룸만 빼고(시크릿룸은 저장) */
export function keepsLocal(room, channel){
  if(!room) return false;
  return channel !== 'togetherroom' || String(room).indexOf(SECRET_ROOM_PREFIX) === 0;
}
/* 저장 칸 이름 — DB 주소 + 계정 코드. 계정 코드가 없으면 null(저장하지 않는다 — 공용 칸으로 돌려 쓰지 않는다) */
export function accountScope(base, code){
  return (typeof code === 'string' && code) ? String(base || '') + '#' + code : null;
}
/* 이어 받은 구간 맞추기 — 지울 이 PC 줄 id.
   before = 받기 전 저장분 · seen = 받는 동안 온 id(지난 기록 + 실시간) · cover = subscribeSince 가 알려 준 받은 범위 { complete, until }
   지우는 줄: ts 가 [since, 받은 끝) 안(쪽 상한에서 멈추면 마지막 ts 와 같은 줄은 다음 쪽에 더 있을 수 있어 뺀다) · 받는 동안 안 왔음 · 이 PC 가 받은 지 CHAT_STORE_GRACE_MS 가 지남(at 이 없으면 옛 판이 저장한 줄 — 지난 실행 것)
   받은 범위를 모르면(cover 없음 · 모양 틀림) 하나도 지우지 않는다 — 모르는 것을 «없다» 로 치지 않는다. */
export function staleLocal(before, seen, since, cover, startedAt){
  if(typeof since !== 'number' || !seen || !cover || typeof cover.complete !== 'boolean') return [];
  const until = cover.complete ? Infinity : cover.until;
  if(typeof until !== 'number') return [];
  return (before || []).filter(x => x && x.id && typeof x.ts === 'number' && x.ts > 0 && x.ts >= since && x.ts < until && !seen.has(x.id)
    && !(typeof x.at === 'number' && startedAt - x.at < CHAT_STORE_GRACE_MS)).map(x => x.id);
}
/* 지울 채널 — 저장해 둔 채널(id → 만든 시각) 중 지금 방 메타에 없거나 만든 시각이 다른 것(같은 자리에 새 채널) */
export function tabsToDrop(saved, metaTabs){
  const t = metaTabs || {};
  return Object.keys(saved || {}).filter(id => !t[id] || t[id].ts !== saved[id]);
}

/* ── 저장소 ─────────────────────────────────────────────
   msgs: 키 [scope, 방, 탭, id] → 한 줄 · tabs: 키 [scope, 방, 탭] → { ts: 채널 만든 시각 }
   배열 키라 «이 방 전부» 를 범위 한 번으로 지운다([s, r] ~ [s, r, []] — 배열은 문자열보다 크다).
   열기 · 읽기 · 쓰기 실패는 «저장 없음» 으로 본다 — 서버에서 받는 길은 그대로라 대화는 보인다. */
export function createIdbChatStore(idb, scope){
  const s = String(scope || '');
  let dbP = null;
  function open(){
    if(!idb) return Promise.resolve(null);
    return dbP || (dbP = new Promise(res => {
      try{
        const rq = idb.open(IDB_NAME, 1);
        rq.onupgradeneeded = () => {
          const d = rq.result;
          if(!d.objectStoreNames.contains('msgs')) d.createObjectStore('msgs', { keyPath: ['s', 'r', 't', 'id'] });
          if(!d.objectStoreNames.contains('tabs')) d.createObjectStore('tabs', { keyPath: ['s', 'r', 't'] });
        };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = rq.onblocked = () => res(null);
      }catch(_){ res(null); }
    }));
  }
  const range = (lo, hi) => (typeof IDBKeyRange !== 'undefined') ? IDBKeyRange.bound(lo, hi) : null;
  function tx(stores, mode, fn){
    return open().then(d => d ? new Promise(res => {
      try{
        const t = d.transaction(stores, mode);
        const out = fn(t);
        t.oncomplete = () => res(out && 'result' in out ? out.result : true);
        t.onerror = t.onabort = () => res(null);
      }catch(_){ res(null); }
    }) : null);
  }
  return {
    async load(r, t){
      const rows = await tx(['msgs'], 'readonly', x => x.objectStore('msgs').getAll(range([s, r, t], [s, r, t, []])));
      return (rows || []).map(({ s: _s, r: _r, t: _t, ...m }) => m);
    },
    put(r, t, msgs){ return tx(['msgs'], 'readwrite', x => { const o = x.objectStore('msgs'); msgs.forEach(m => o.put(Object.assign({}, m, { s, r, t }))); }); },
    del(r, t, ids){ return tx(['msgs'], 'readwrite', x => { const o = x.objectStore('msgs'); ids.forEach(id => o.delete([s, r, t, id])); }); },
    wipeTab(r, t){ return tx(['msgs', 'tabs'], 'readwrite', x => { x.objectStore('msgs').delete(range([s, r, t], [s, r, t, []])); x.objectStore('tabs').delete([s, r, t]); }); },
    wipeRoom(r){ return tx(['msgs', 'tabs'], 'readwrite', x => { ['msgs', 'tabs'].forEach(n => x.objectStore(n).delete(range([s, r], [s, r, []]))); }); },
    wipeAll(){ return tx(['msgs', 'tabs'], 'readwrite', x => { ['msgs', 'tabs'].forEach(n => x.objectStore(n).delete(range([s], [s, []]))); }); },
    /* 방 하나(from)의 줄 · 채널을 다른 방 코드(to)로 옮긴다 — 한 트랜잭션. 못 하면 null */
    moveRoom(from, to){ return tx(['msgs', 'tabs'], 'readwrite', x => { ['msgs', 'tabs'].forEach(n => {
      const o = x.objectStore(n), rq = o.getAll(range([s, from], [s, from, []]));
      rq.onsuccess = () => { (rq.result || []).forEach(row => o.put(Object.assign({}, row, { r: to }))); o.delete(range([s, from], [s, from, []])); };
    }); }); },
    count(){ return tx(['msgs'], 'readonly', x => x.objectStore('msgs').count(range([s], [s, []]))).then(n => n || 0); },
    async getTabs(r){
      const rows = await tx(['tabs'], 'readonly', x => x.objectStore('tabs').getAll(range([s, r], [s, r, []])));
      const out = {}; (rows || []).forEach(x => { out[x.t] = x.ts; }); return out;
    },
    setTab(r, t, ts){ return tx(['tabs'], 'readwrite', x => { x.objectStore('tabs').put({ s, r, t, ts }); }); },
    /* 옛 칸(from)의 줄 · 채널을 이 칸으로 옮기고 옛 칸을 지운다 — 한 트랜잭션(중간에 끊기면 아무것도 안 바뀐다).
       이 칸에 표시 줄이 있으면 한 번 한 것이라 아무것도 안 한다. 반환: 옮긴 줄 수 · 이미 함 0 · 못 함 null */
    adopt(from){
      const f = String(from || '');
      if(!s || f === s) return Promise.resolve(0);
      return tx(['msgs', 'tabs'], 'readwrite', x => {
        const out = { result: 0 };
        const mark = x.objectStore('tabs').get([s, '', ADOPT_MARK]);
        mark.onsuccess = () => {
          if(mark.result) return;
          ['msgs', 'tabs'].forEach(n => {
            const o = x.objectStore(n), rq = o.getAll(range([f], [f, []]));
            rq.onsuccess = () => {
              const rows = rq.result || [];
              rows.forEach(row => o.put(Object.assign({}, row, { s })));
              if(n === 'msgs') out.result = rows.length;
              o.delete(range([f], [f, []]));
            };
          });
          x.objectStore('tabs').put({ s, r: '', t: ADOPT_MARK });
        };
        return out;
      });
    },
  };
}

/* deps:
   subscribeSince(room, tab, since, onMsg, onReady, onFail) → 해제 함수 — since 가 null 이면 마지막 CHAT_FIRST_LIMIT 줄,
     숫자면 ts ≥ since 전부. 새 줄 · 고친 줄(ts 확정)마다 onMsg(한 줄), 처음 받기가 끝나면 onReady(cover) 한 번 · 못 받으면 onReady 대신 onFail() 한 번
     cover = { complete: 끝까지 받음, until: 끝까지 못 받았으면 마지막으로 받은 ts } — 맞추기(staleLocal)가 이 범위 안만 본다
   clearLog(room, tab) → Promise<{ok}>(서버가 지우기 표시 줄을 남긴다)
   storeFor(계정 코드) → 그 계정 칸 저장소(createIdbChatStore 모양) · 없으면 저장 없이 · legacyScope — 계정 코드가 없던 옛 칸 이름(null 이면 가져오기 없음)
     계정은 setAccount(코드 | null) 로 건다(세션 시작 · 끝 — app.js). 걸기 전에는 저장하지 않는다(메모리 길)
   channel() → 지금 방 채널('workingroom' | 'togetherroom')
     — firebase-init 은 채널을 모르므로 room-entry 가 bindChannel 로 firebase-ready 때 건다(걸기 전에는 이 PC 에 저장 쪽)
   setTimeout(검사용 · 없으면 전역)
   메모리는 한 방 것만 든다 — 방을 나가거나 계정이 바뀌면 dropMemory() 를 부른다(room-entry doLeaveRoom · session.onReset).
   realtime 이 다시 붙으면 대화창이 reconnected(방) 를 부른다(chat-rt.js onReconnect). */
export function createChatHistory(deps){
  const storeFor = deps.storeFor || null;
  const legacyScope = deps.legacyScope || null;
  const later = deps.setTimeout || ((f, ms) => setTimeout(f, ms));
  const now = deps.now || (() => Date.now());
  let channelOf = deps.channel || null;
  let account = null;
  const stores = new Map(), adopted = new Map();   // 계정 코드 → 저장소 · 옛 칸 가져오기(이번 실행에 한 번)
  const keep = (room) => !!storeFor && !!account && keepsLocal(room, channelOf ? channelOf() : null);
  function bindChannel(fn){ channelOf = fn; }
  function setAccount(code){ account = (typeof code === 'string' && code) ? code : null; }
  /* 앉은 채 시크릿룸 코드가 바뀌면 방 코드는 옛것 그대로인데 저장은 새 코드로 옮긴다 — 저장소에 닿는 방 코드를 모두 여기서 바꿔 읽고 쓴다(moveRoom) */
  const movedRooms = new Map();   // 옛 코드 → 새 코드(이번 실행)
  const savedAs = (room) => { let r = room; while(movedRooms.has(r)) r = movedRooms.get(r); return r; };
  function byRoom(st){
    const out = Object.assign({}, st);
    for(const k of ['load', 'put', 'del', 'wipeTab', 'wipeRoom', 'getTabs', 'setTab']) out[k] = (room, ...a) => st[k](savedAs(room), ...a);
    return out;
  }
  function storeOf(code){
    if(!stores.has(code)) stores.set(code, byRoom(storeFor(code)));
    return stores.get(code);
  }
  /* 그 계정 저장소 — 옛 칸 가져오기가 끝난 뒤에 돌려준다(먼저 쓰면 옛 줄이 나중에 덮여 들어온다) */
  function storeReady(code){
    const st = storeOf(code);
    if(!adopted.has(code)) adopted.set(code, legacyScope ? st.adopt(legacyScope) : Promise.resolve(0));
    return adopted.get(code).then(() => st);
  }

  /* ── 방에 있는 동안의 메모리 ── 탭 → { list, ready, unsub, views, pend, timer, persist, gap, fetching, loading, held, sub, store, saved }
     공용 투게더룸 · 시크릿룸 모두 방 · 탭마다 처음 한 번만 받고, 그 뒤 줄은 대화창을 닫아도 받아 둔다(다시 열면 요청 없이 바로 그림).
     시크릿룸(persist)은 처음에 이 PC 저장(IndexedDB)을 읽고 그 뒤만 서버에서 받으며, 받은 줄을 저장에도 쓴다 — 저장은 껐다 켤 때를 위한 것이다.
     저장소(store)는 탭을 연 때의 계정 칸이다. saved — 저장에서 읽은 줄, 그 뒤 처음 끝난 받기에서 한 번 맞추고(staleLocal) 비운다(받기가 다시 시작돼도 남긴다).
     첫 받기가 실패하면 탭을 버린다(받은 것이 아니다) — 다음에 열 때 다시 받는다. 저절로 다시 받지 않는다.
     gap — 아직 못 채운 가장 이른 since(없으면 undefined · null 은 «최근 줄부터»). 받기를 시작할 때 적고, 그 받기가 onReady 에 닿을 때만 지운다.
     realtime 이 끊겼다 붙으면(reconnected) gap 을 가장 이른 값으로 두고, 보고 있는 탭 · 받는 중인 탭은 지금, 닫힌 탭은 다음에 열 때 gap 부터 받는다.
     ⚠️ since 를 list 로만 재면 안 된다 — 다시 붙은 뒤 온 줄이 list 에 먼저 들어와 끊긴 동안의 줄을 건너뛴다(받기가 끊기고 다시 시작할 때도 같다).
     ⚠️ 시크릿룸은 gap 이 있는 동안 받은 줄을 메모리(held)에만 두고 gap 이 채워질 때 한꺼번에 저장한다 — 저장에 구멍이 생기지 않게
        (저장 뒤 줄만 먼저 쓰면 다음 켤 때 sinceOf(저장) 이 구멍을 건너뛴다). 채우기 전에 방을 나가거나 앱을 끄면 저장은 구멍 앞에서 끝나 다음에 그 뒤부터 받는다. */
  let memRoom = null, memTabs = {};
  const mem = new Map();
  /* 둘 중 더 이른 since — undefined 는 «없음», null 은 «최근 줄부터»(가장 이름) */
  function earlier(a, b){
    if(a === undefined) return b;
    if(b === undefined) return a;
    if(a === null || b === null) return null;
    return Math.min(a, b);
  }
  function dropTab(tab){
    const e = mem.get(tab);
    if(!e) return;
    mem.delete(tab); e.views.clear(); e.held = [];
    if(e.unsub){ try{ e.unsub(); }catch(_){} }
  }
  function dropMemory(){
    for(const t of Array.from(mem.keys())) dropTab(t);
    memRoom = null; memTabs = {};
  }
  function memRoomIs(room){ if(memRoom !== room){ dropMemory(); memRoom = room; } }
  /* ⚠️ 저장된 것이 없으면 서버의 첫 받기가 끝날 때까지 그리지 않는다 — 빈 목록을 먼저 그리면 app.js 의 입장 컷이
     «빈 방에 들어왔다» 로 찍혀 지난 대화가 보여 버린다(_noteChatJoin). */
  function openMemory(room, tab, onList, onFail){
    memRoomIs(room);
    let box = mem.get(tab);
    if(box && box.gap !== undefined && !box.fetching && !box.loading) follow(room, tab, box);   // 닫힌 동안 다시 붙었다 — 못 채운 gap 부터
    if(!mem.get(tab)) box = startBox(room, tab);   // 없었거나 · 다시 받기가 열자마자 실패해 버려졌다
    const view = { onList, onFail };
    box.views.add(view);
    if(box.ready) onList(box.list);
    return () => { box.views.delete(view); };
  }
  function startBox(room, tab){
    const persist = keep(room), code = account;
    const box = { list: [], ready: false, unsub: null, views: new Set(), pend: [], timer: null, persist,
      gap: undefined, fetching: false, loading: persist, held: [], sub: 0, flush: null, store: null, saved: null };
    mem.set(tab, box);
    const alive = () => mem.get(tab) === box;
    box.flush = () => {
      box.timer = null;
      if(!alive()) return;
      if(box.pend.length){
        const add = box.pend; box.pend = [];
        const r = tidy(mergeMsgs(box.list, add));
        box.list = r.list;
        if(persist){
          const kept = add.filter(m => r.dropped.indexOf(m.id) < 0);
          if(r.dropped.length){ box.held = box.held.filter(m => r.dropped.indexOf(m.id) < 0); box.store.del(room, tab, r.dropped); }
          if(box.gap !== undefined) box.held.push(...kept);
          else if(kept.length) box.store.put(room, tab, kept);
        }
      }
      if(box.ready) box.views.forEach(v => v.onList(box.list));
    };
    if(!persist){ follow(room, tab, box); return box; }
    (async () => {
      const store = await storeReady(code);
      const r = tidy((await store.load(room, tab)).sort(chatOrder));
      if(!alive()) return;
      box.store = store; box.list = box.saved = r.list; box.loading = false;
      if(r.dropped.length) store.del(room, tab, r.dropped);
      if(box.list.length){ box.ready = true; box.views.forEach(v => v.onList(box.list)); }
      follow(room, tab, box);
    })();
    return box;
  }
  /* 서버 구독 — gap(못 채운 since)과 list 의 마지막 시각 중 이른 쪽부터 받는다(null 이면 마지막 줄들). 앞 구독이 있으면 끊고 바꾸되 gap 은 둔다. */
  function follow(room, tab, box){
    const alive = () => mem.get(tab) === box;
    if(box.unsub){ try{ box.unsub(); }catch(_){} box.unsub = null; }
    const since = earlier(box.gap, sinceOf(box.list));
    box.gap = since; box.fetching = true;
    const sub = ++box.sub, seen = new Set(), startedAt = now();   // seen — 이 받기 동안 온 id(맞추기)
    const mine = () => alive() && box.sub === sub;
    const unsub = deps.subscribeSince(room, tab, since,
      m => { if(m && m.id && alive()){ if(box.saved) seen.add(m.id); box.pend.push(box.persist ? Object.assign({}, m, { at: now() }) : m); if(!box.timer) box.timer = later(box.flush, FLUSH_MS); } },
      (cover) => {
        if(!mine()) return;
        if(box.saved){   // 이 PC 저장분을 읽은 뒤 처음 끝난 받기 — 서버에 없는 사본을 지운다
          const gone = new Set(staleLocal(box.saved, seen, since, cover, startedAt));
          box.saved = null;
          if(gone.size){ box.list = box.list.filter(x => !gone.has(x.id)); box.store.del(room, tab, Array.from(gone)); }
        }
        box.ready = true; box.flush();
        box.gap = undefined; box.fetching = false;   // gap 을 채웠다 — 그동안 메모리에 둔 줄을 이제 저장
        const kept = box.held.filter(m => box.list.some(x => x.id === m.id));
        box.held = [];
        if(box.persist && kept.length) box.store.put(room, tab, kept);
      },
      () => {   // 서버 기록을 못 받음 — 이 PC 에 있던 줄은 그대로 보이되 «다 받음» 으로 그리지 않고 알린다(빈 대화로 끝내지 않는다)
        if(!mine()) return;
        const views = Array.from(box.views);
        if(box.list.length && !box.ready) views.forEach(v => v.onList(box.list));
        dropTab(tab);
        views.forEach(v => { if(v.onFail) v.onFail(); });
      });
    if(alive() && box.sub === sub) box.unsub = unsub;
    else{ try{ unsub(); }catch(_){} }   // 구독이 열자마자 실패를 알렸다
  }
  /* realtime 이 끊겼다 같은 방에 다시 붙음(chat-rt.js onReconnect) — 서버는 끊긴 동안의 줄을 다시 보내 주지 않는다.
     gap 을 가장 이른 값으로 두고, 보고 있는 탭 · 받는 중인 탭은 지금 다시 받고, 닫힌 탭은 다음에 열 때 받는다.
     이 PC 저장을 읽는 중인 탭은 읽은 뒤의 첫 받기가 맡는다. */
  function reconnected(room){
    if(!room || memRoom !== room) return;
    for(const [tab, box] of Array.from(mem.entries())){
      if(box.loading) continue;
      if(box.views.size || box.fetching) follow(room, tab, box);
      else box.gap = earlier(box.gap, sinceOf(box.list));
    }
  }

  /* 한 탭의 기록을 연다 — 방에 있는 동안 메모리에 둔 것을 그리고(처음이면 받는다), 그 뒤 줄을 이어 받는다. 반환: 닫기 함수(구독은 방을 나갈 때까지 둔다) */
  function open(room, tab, onList, onFail){
    return openMemory(room, tab, onList, onFail);
  }
  /* 방장 [지우기] — 서버가 비우고 지우기 표시 줄(CLEAR)을 방 전원에 보낸다. 각자의 저장은 그 줄을 받으면서 비워진다(꺼져 있던 사람은 다음 접속 때). */
  async function clear(room, tab){
    return deps.clearLog(room, tab);
  }
  /* 방 메타(채널 목록)가 올 때 — 지워졌거나 같은 자리에 새로 생긴 채널의 저장(저장하지 않는 방은 메모리)을 비우고, 지금 채널을 적어 둔다. */
  async function syncTabs(room, metaTabs){
    const t = metaTabs || {};
    if(!keep(room)){
      if(!room) return [];
      memRoomIs(room);
      const drop = tabsToDrop(memTabs, t);
      drop.forEach(dropTab);
      memTabs = {};
      for(const id of Object.keys(t)) if(t[id] && typeof t[id].ts === 'number') memTabs[id] = t[id].ts;
      return drop;
    }
    memRoomIs(room);
    const store = await storeReady(account);
    const drop = tabsToDrop(await store.getTabs(room), t);
    if(memRoom === room) drop.forEach(dropTab);
    for(const id of drop) await store.wipeTab(room, id);
    for(const id of Object.keys(t)) if(t[id] && typeof t[id].ts === 'number') await store.setTab(room, id, t[id].ts);
    return drop;
  }
  /* 아래는 지금 계정 칸 — 계정을 걸기 전이면 할 일이 없다(저장한 것이 없다) */
  const mine = (fn, none) => (storeFor && account) ? storeReady(account).then(fn) : Promise.resolve(none);
  const wipeRoom = (room) => room ? mine(st => st.wipeRoom(room), null) : Promise.resolve(null);
  /* 시크릿룸 코드가 바뀜(secret-code.js) — 이 PC 저장을 새 코드로 옮겨, 다음에 새 코드로 들어와도 지난 대화가 이어진다 */
  function moveRoom(from, to){
    movedRooms.delete(to); movedRooms.set(from, to);
    return mine(st => st.moveRoom(from, to), null);
  }
  const wipeAll = () => mine(st => st.wipeAll(), null);
  const count = () => mine(st => st.count(), 0);
  /* 계정 놓기 — 그 계정 칸을 지운다. 놓는 길이 계정 코드를 먼저 지우므로 코드를 받는다(account.js _wipeAccountLocal)
     ⚠️ 옛 칸을 먼저 이 계정으로 옮긴 뒤 지운다 — 안 열고 놓으면 옛 칸이 남아 다음 계정이 앞 사람 대화를 가져간다(0.14 는 놓을 때 공용 칸을 다 지웠다) */
  const wipeAccount = (code) => (storeFor && typeof code === 'string' && code) ? storeReady(code).then(st => st.wipeAll()) : Promise.resolve(null);

  /* 설정 › 정보 [저장된 대화 지우기] — 첫 누름은 몇 줄인지 보여 주고, 한 번 더 눌러야 지운다(되돌릴 수 없다). */
  function bindSettings(doc, toast){
    const b = doc && doc.getElementById('progChatHistWipe'); if(!b) return;
    const label = b.textContent;
    let armed = false, timer = null;
    b.addEventListener('click', async () => {
      if(!armed){
        const n = await count();
        if(!n){ if(toast) toast('이 PC 에 저장된 대화가 없어요'); return; }
        armed = true; b.textContent = '대화 ' + n + '줄. 한 번 더 누르면 지워요';
        timer = later(() => { armed = false; b.textContent = label; }, 5000);
        return;
      }
      armed = false; clearTimeout(timer); b.textContent = label;
      await wipeAll();
      if(toast) toast('🗑 이 PC 에 저장된 대화를 지웠어요. 서버에 남은 최근 3일은 다시 받아요');
    });
  }
  return { open, clear, syncTabs, wipeRoom, moveRoom, wipeAll, wipeAccount, count, bindSettings, bindChannel, setAccount, dropMemory, reconnected };
}
