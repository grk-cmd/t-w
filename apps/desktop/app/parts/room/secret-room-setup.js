/* secret-room-setup.js — 🔒 [⚙ 방 설정] 시크릿룸 줄(🔑 코드 기억 · 🎲 코드 바꾸기)의 모듈 넷을 만들고 서로 잇는다. 계산 · 화면은 없다.
   잇는 것: 방 창이 그려질 때마다 보이는 코드 고치기 · 코드가 바뀐 것을 알면 내 시크릿룸 · 코드 입력칸 · 보이는 코드 · 기억한 사람 줄 · 이 PC 대화 저장 맞추기.
   classic script(window.TwSecretRoomSetup) — app.js 가 방 입장 모듈 뒤 · 최근 방 앞에서 createSecretRoomSetup(deps). 검사: checks/sim-secret-code.js(진짜 모듈로 굴린다) */
(function(){

/**
 * @param {{
 *   api: object,                                 // TwApi.authed
 *   codeApi: { get(): Promise<any>, change(body: object): Promise<any> },   // 서버 endpoint 가 생기기 전엔 noServer 자리(secret-code.js)
 *   requestIds: { idFor(key: string): string, settle(key: string): void },
 *   codeChangeOn: () => boolean,                 // 서버 기능 표 secretCodeChange
 *   roomCode: () => string|null,                 // 지금 방 · 방 밖이면 null
 *   isHost: () => boolean,
 *   isRoomCode: (code: string) => boolean,       // 여기부터 여섯은 방 입장 모듈(room-entry.js)
 *   onRoomChanged: (fn: () => void) => void,
 *   showCode: (code: string|null) => void,
 *   dropFilledCode: (old: string) => void,
 *   refreshInviteUI: () => void,
 *   copyRoomCode: () => void,
 *   roomInfoUi: object,                          // [⚙ 방 설정] 칸(room-info-ui.js)
 *   lobbyProvider: object,                       // 내 시크릿룸 읽기(room-lobby-provider.js)
 *   attachDragScroll: (el: Element) => void,
 *   moveChat: (from: string, to: string) => void,   // 이 PC 대화 저장을 새 코드로(chat-history.js moveRoom)
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 * @returns {object} 코드 기억(secret-remember.js) — 최근 방의 🔑 줄이 쓴다
 */
function createSecretRoomSetup(deps){
  const { api, codeApi, requestIds, codeChangeOn, roomCode, isHost, isRoomCode, onRoomChanged, showCode, dropFilledCode, refreshInviteUI, copyRoomCode, roomInfoUi, lobbyProvider, attachDragScroll, moveChat, notifyError } = deps;
  const isSecretCode = TwRoomState.isSecretCode;
  const onPanel = roomInfoUi.onPanel;

  const secretCode = TwSecretCode.createSecretCode({
    codeApi, requestIds, enabled: codeChangeOn,
    isSecretRoomCode: TwRoomLobbyProvider.isSecretRoomCode, isSecretCode,
    roomCode, isHost, mySecretRoom: () => lobbyProvider.mySecretRoom(),
  });
  onRoomChanged(() => secretCode.paintShown(showCode));

  const remember = TwSecretRemember.createSecretRemember({ api, isRoomCode, isSecretCode });
  const rememberUi = TwSecretRememberUi.createSecretRememberUi({
    remember, mySecretRoom: () => secretCode.mineHere(), roomCode, isSecretCode,
    onPanel, flashSaved: (p) => roomInfoUi.flashSavedOf(p), attachDragScroll, notifyError,
  });
  TwSecretCodeUi.createSecretCodeUi({ secretCode, codes: TwSecretCode, enabled: codeChangeOn, onPanel, copyCode: copyRoomCode, notifyError });

  secretCode.onMoved((from, to) => {
    lobbyProvider.reset();
    dropFilledCode(from);
    refreshInviteUI();
    rememberUi.reload();
    moveChat(from, to);
  });
  return remember;
}

window.TwSecretRoomSetup = Object.freeze({ createSecretRoomSetup });

})();
