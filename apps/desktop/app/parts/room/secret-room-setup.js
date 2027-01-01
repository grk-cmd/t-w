/* secret-room-setup.js — 🔒 [⚙ 방 설정] 시크릿룸 줄(🔑 코드 기억 · 🎲 코드 바꾸기)의 모듈 넷을 만들고 서로 잇는다. 계산 · 화면은 없다.
   잇는 것: 코드를 바꾸면 방에서 나와 내 시크릿룸 · 코드 입력칸 · 이 PC 대화 저장 · 대화 표식을 맞추고 새 코드로 다시 들어가기.
   classic script(window.TwSecretRoomSetup) — app.js 가 방 입장 모듈 뒤 · 최근 방 앞에서 createSecretRoomSetup(deps). 검사: checks/sim-secret-code.js(진짜 모듈로 굴린다) */
(function(){

/**
 * @param {{
 *   api: object,                                 // TwApi.authed
 *   requestIds: { idFor(key: string): string, settle(key: string): void },
 *   codeChangeOn: () => boolean,                 // 서버 기능 표 secretCodeChange
 *   roomCode: () => string|null,                 // 지금 방 · 방 밖이면 null
 *   isRoomCode: (code: string) => boolean,       // 여기부터 셋은 방 입장 모듈(room-entry.js)
 *   switchSecretRoom: (change: () => Promise<{ code: string, expiresAt: number|null }>, settle: (to: string|null) => Promise<void>) => Promise<void>,
 *   dropFilledCode: (old: string) => void,
 *   roomInfoUi: object,                          // [⚙ 방 설정] 칸(room-info-ui.js)
 *   lobbyProvider: object,                       // 내 시크릿룸 읽기(room-lobby-provider.js)
 *   attachDragScroll: (el: Element) => void,
 *   moveChat: (from: string, to: string) => Promise<unknown>,   // 이 PC 대화 저장을 새 코드로(chat-history.js moveRoom) — 못 옮기면 null
 *   moveChatMarks: (from: string, to: string) => void,   // #일반의 입장 · 읽음 표식을 새 코드로(chat-ui.js moveRoomMarks)
 *   diagNote: (line: string) => void,            // 진단 기록 한 줄
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 * @returns {object} 코드 기억(secret-remember.js) — 최근 방의 🔑 줄이 쓴다
 */
function createSecretRoomSetup(deps){
  const { api, requestIds, codeChangeOn, roomCode, isRoomCode, switchSecretRoom, dropFilledCode, roomInfoUi, lobbyProvider, attachDragScroll, moveChat, moveChatMarks, diagNote, notifyError } = deps;
  const isSecretCode = TwRoomState.isSecretCode;
  const onPanel = roomInfoUi.onPanel;

  const secretCode = TwSecretCode.createSecretCode({
    api, requestIds, isSecretRoomCode: TwRoomLobbyProvider.isSecretRoomCode,
    roomCode, mySecretRoom: () => lobbyProvider.mySecretRoom(),
  });

  const remember = TwSecretRemember.createSecretRemember({ api, isRoomCode, isSecretCode });
  TwSecretRememberUi.createSecretRememberUi({
    remember, mySecretRoom: () => lobbyProvider.mySecretRoom(), roomCode, isSecretCode,
    onPanel, flashSaved: (p) => roomInfoUi.flashSavedOf(p), attachDragScroll, notifyError,
  });
  const changeCode = (from) => switchSecretRoom(() => secretCode.change(from), async (to) => {
    lobbyProvider.reset();
    dropFilledCode(from);
    if(!to) return;
    moveChatMarks(from, to);   // 이 PC 대화 저장을 못 옮겨도 #일반 대화는 서버가 새 코드로 준다
    if(await moveChat(from, to) === null) diagNote('[시크릿룸] 코드가 바뀌었는데 이 PC 대화 저장을 못 옮김');   // 못 옮겨도 방에는 다시 들어간다
  });
  TwSecretCodeUi.createSecretCodeUi({ read: secretCode.read, mineHere: secretCode.mineHere, changeCode, codes: TwSecretCode, enabled: codeChangeOn, onPanel, notifyError });
  return remember;
}

window.TwSecretRoomSetup = Object.freeze({ createSecretRoomSetup });

})();
