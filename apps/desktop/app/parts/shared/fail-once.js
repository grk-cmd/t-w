/* fail-once.js — 🔁 «자산마다 한 번 알리고, 그 자산이 풀리면 지움» 한 벌(순수 · DOM · 저장 없음 · 도메인을 모른다)
   다시 그릴 때마다 같은 자산을 또 풀어 보는 곳(좌석 책상 · 코드 아이템 · 런처 미리보기 · 꾸미기 미리보기 커미션 몸)이
   실패를 자산마다 한 번만 알리게 한다. 인스턴스 하나를 여러 모듈이 같이 써야 같은 깨진 자산이 화면마다 또 뜨지 않는다.
   열쇠는 자산을 가리키는 문자열 — 아이템은 'item:'+id · 카탈로그 책상은 'rec:'+id · base64 GLB(옛 deskGlb · 커미션 몸)는 glbKey(b64).
   검사: checks/sim-fail-once.js */
(function(){

/** base64 GLB 를 가리키는 열쇠 — 통째로 들고 있지 않게 길이와 끝 64글자만 */
function glbKey(b64){
  if(typeof b64 !== 'string' || !b64) throw new TypeError('[fail-once] glbKey 에 GLB 문자열이 없어요');
  return 'glb:' + b64.length + ':' + b64.slice(-64);
}

/** @param {{ code: string, notify: (code: string, err: any) => void }} deps
 *  @return {{ fail: (key: string, err: any) => boolean, ok: (key: string) => void, glbKey: (b64: string) => string }}
 *  glbKey 를 같이 내놓는다 — 쓰는 모듈이 deps 하나로 열쇠까지 받게(같은 함수 · 사본 아님) */
function createFailOnce(deps){
  const code = deps && deps.code, notify = deps && deps.notify;
  if(typeof code !== 'string' || !code) throw new TypeError('[fail-once] code 가 없어요');
  if(!notify || !notify.call) throw new TypeError('[fail-once] notify 가 없어요');
  const failed = new Set();
  const need = (key) => { if(typeof key !== 'string' || !key) throw new TypeError('[fail-once] 열쇠가 없어요'); };
  /** 실패 — 그 자산이 처음 실패하면 알리고 true, 이미 알렸으면 false */
  function fail(key, err){
    need(key);
    if(failed.has(key)) return false;
    failed.add(key);
    notify(code, err);
    return true;
  }
  /** 풀림 — 그 자산의 표시만 지운다(다음 실패는 다시 알린다) */
  function ok(key){ need(key); failed.delete(key); }
  return { fail, ok, glbKey };
}

const api = { createFailOnce, glbKey };
if(typeof window !== 'undefined') window.TwFailOnce = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
