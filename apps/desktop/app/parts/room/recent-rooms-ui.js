/* recent-rooms-ui.js — 🕘 로비 코드 칸을 누르면 위로 펼쳐지는 «최근 들어간 방» 목록(최대 3개).
   칸이 비어 있을 때만 보이고, 글자를 치면 접힌다(코드를 직접 넣는 길을 가리지 않게). 줄을 누르면 그 방으로 바로 들어간다.
   시크릿룸 줄은 코드가 «SCRT-****» 다(recent-rooms.js 가 진짜 코드를 저장하지 않는다) — 누르면 코드 4자리를 물어 그 코드로 들어간다(맞는지는 서버가 가른다).
     🔑 줄(key 가 있는 시크릿룸 — 방장이 코드를 기억해 줌)은 묻지 않고 서버에서 코드를 받아 들어간다(secret-remember.js open).
       서버가 «지워짐» 이라 하면 줄의 key 를 버리고 코드를 묻는다 · 그 밖의 실패는 E-ROOM-15(코드를 묻지 않는다 — 다시 누르면 된다).
   글은 textContent 로만 넣는다 — 방 제목은 남이 정한 값이다.
   classic script(window.TwRecentRoomsUi) — app.js 가 방 입장 모듈 뒤에서 createRecentRoomsUi(deps) · 밖에서 부르는 이름 없음.
   검사: checks/sim-recent-rooms.js */
(function(){

/**
 * @param {{
 *   document: Document,
 *   recent: { list(): { code: string, title: string, at: number, key?: string }[], dropKey(key: string): void },
 *   openKey: (key: string) => Promise<string|null>,   // 🔑 → 코드 · 지워졌으면 null · 실패는 던진다(secret-remember.js open)
 *   notifyError: (code: string, err?: unknown) => void,
 *   agoText: (ms: number) => string,
 *   now: () => number,
 *   joinRoom: (code: string) => void,
 *   joinRoomWith: (getCode: () => Promise<string|null>) => Promise<boolean>,   // 코드를 받는 동안도 «입장 중»(room-entry.js) — 이미 입장 중이면 getCode 를 부르지 않는다 · 막혔거나 다른 입장에 밀리면 거짓
 *   secretMask: string,
 *   secretCodeFrom: (typed: unknown) => string|null,
 *   askCode: (o: { title: string, message: string, placeholder: string, maxLength: number, validate: (v: string) => string|null }) => Promise<string|null>,
 * }} deps
 */
function createRecentRoomsUi(deps){
  const doc = deps.document;
  const recent = deps.recent;
  const agoText = deps.agoText;
  const now = deps.now;
  const joinRoom = deps.joinRoom;
  const joinRoomWith = deps.joinRoomWith;
  const secretMask = deps.secretMask;         // 시크릿룸 줄의 코드(recent-rooms.js SECRET_MASK)
  const secretCodeFrom = deps.secretCodeFrom; // 친 글 → SCRT-XXXX | null(room-entry secretCodeFrom — 시크릿룸 칸과 같은 한 규칙)
  const askCode = deps.askCode;               // 인앱 입력 창(shared/async-prompt.js)
  const openKey = deps.openKey;
  const notifyError = deps.notifyError;

  const ASK = Object.freeze({ title: '🔒 시크릿룸 입장', message: '이 시크릿룸의 코드 4자리를 입력해 주세요', gone: '코드 기억이 지워졌어요. 이 시크릿룸의 코드 4자리를 입력해 주세요', placeholder: '코드 4자리', bad: '코드 4자리를 입력해 주세요' });
  /* 시크릿룸 줄 — 코드를 물어 그 코드로 들어간다. 취소하면 아무 일도 없다 */
  function joinSecret(message){
    return Promise.resolve(askCode({ title: ASK.title, message: message || ASK.message, placeholder: ASK.placeholder, maxLength: 9,
      validate: (v) => (secretCodeFrom(v) ? null : ASK.bad) })).then((v) => {
      const code = (v == null) ? null : secretCodeFrom(v);
      if(code) joinRoom(code);
    });
  }
  /* 🔑 줄 — 서버에서 코드를 받아 들어간다 · 지워졌으면 key 를 버리고 코드를 묻는다(묻는 창은 «입장 중» 이 풀린 뒤에 — 넣은 코드의 입장이 막히지 않게) */
  async function joinKey(key){
    let gone = false;
    const current = await joinRoomWith(async () => {
      try{ const code = await openKey(key); gone = !code; return code; }
      catch(e){ notifyError('E-ROOM-15', e); return null; }
    });
    if(!gone) return;
    recent.dropKey(key);
    if(current) await joinSecret(ASK.gone);   // 그 사이 다른 방에 들어갔으면 묻지 않는다
  }

  const input = doc.getElementById('inviteCode');
  const box = doc.getElementById('lobbyRecent');

  function hide(){ box.hidden = true; }

  function show(){
    const rows = input.value.trim() ? [] : recent.list();
    box.textContent = '';
    if(!rows.length){ hide(); return; }
    const head = doc.createElement('div');
    head.className = 'lb-recent-head';
    head.textContent = '최근 들어간 방';
    box.appendChild(head);
    const t = now();
    for(const r of rows){
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'lb-recent-row';
      const code = doc.createElement('b'); code.className = 'lb-recent-code'; code.textContent = (r.key ? '🔑 ' : '') + r.code;
      const title = doc.createElement('span'); title.className = 'lb-recent-title'; title.textContent = r.title;
      const ago = doc.createElement('span'); ago.className = 'lb-recent-ago'; ago.textContent = agoText(t - r.at);
      b.appendChild(code); b.appendChild(title); b.appendChild(ago);
      b.title = r.code + (r.title ? ' · ' + r.title : '');
      // 누르는 동안 칸이 포커스를 잃어 목록이 먼저 닫히지 않게
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        hide();
        if(r.code !== secretMask) joinRoom(r.code);
        else if(r.key) joinKey(r.key);
        else joinSecret();
      });
      box.appendChild(b);
    }
    box.hidden = false;
  }

  input.addEventListener('focus', show);
  input.addEventListener('click', show);
  input.addEventListener('input', show);
  input.addEventListener('blur', hide);
  input.addEventListener('keydown', (e) => { if(e.key === 'Escape' && !box.hidden){ e.stopPropagation(); hide(); } });

  return { show, hide };
}

window.TwRecentRoomsUi = { createRecentRoomsUi };

})();
