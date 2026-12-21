/* myhome-page.js — 🏠 마이홈 페이지 불러오기 · 그리기(loadMyHomePage · renderMyHomePage)
   app.js «🏠 마이홈 페이지 불러오기 · 그리기(loadMyHomePage · renderMyHomePage)» 구역 본문을 그대로 옮긴 모듈이다(앱 FSD 47번 — docs/APP_FSD_MAP.md).
   ★ 받기는 myhome-store.js 가 한다(D2-2) — 받은 값이 없으면 본문 대신 «불러오는 중» · «마이홈을 못 불러왔어요 [다시 시도]» 를 그리고 고치기 단추를 숨긴다(paintEditLock).
   ★ app.js 함수 3개는 화살표로 받는다(나중에 선언된 함수도 부를 때 찾는다).
   ★ 밖에서 부르는 이름: _mhStickerDragDist · loadMyHomePage · onStoreChange · paintEditLock · renderMyHomePage — app.js 는 mhPageMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwMyHomePage — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-myhome-page.js */
(function(){

function createMyHomePage(deps){
const getDisplayName = deps.getDisplayName;
const mhStateMod = deps.mhStateMod;
const myHomeUiMod = deps.myHomeUiMod;
const renderMyHomeStickers = deps.renderMyHomeStickers;
const richTextMod = deps.richTextMod;
const myhomeStore = deps.myhomeStore;   // 🏠 상태 주인(myhome-store.js) — 받기 · 못 받음 상태
const myHomeOpen = deps.myHomeOpen;   // 읽는 함수 — 마이홈이 열려 있나(주인은 launcher/launcher-state.js)
const mhHooks = TwMyHomeHooks;   // 🪝 마이홈 고리판(myhome-hooks.js) — BGM · 배경 · 테마 다시 칠하기는 편집 묶음이 건다
/* 마이홈을 열 때 · [다시 시도] — 받고 그린다. 못 받으면(E-MH-20 은 store 가 띄운다) 본문 자리에 «못 불러왔어요 [다시 시도]» 를 그린다 */
async function loadMyHomePage(){
  // ★ 마이홈2-B: 관람 중이면 절대 내 데이터로 덮어쓰지 않음 (친구 홈 데이터가 순간적으로 사라지는 버그 방지)
  if(mhStateMod._mhViewingUserId()) return;
  const pulling = myhomeStore.pullMine();
  try{ renderMyHomePage(); }catch(e){ console.warn('마이홈 렌더 실패', e); }   // 받는 동안 «불러오는 중» 상태로 한 번
  await pulling;
  if(mhStateMod._mhViewingUserId()) return;   // ★ 로드가 진행되는 사이 친구 홈 관람으로 전환됐으면 덮어쓰지 않음(비동기 경쟁 방지)
  try{ renderMyHomePage(); }catch(e){ console.warn('마이홈 렌더 실패', e); }
}
/* 내 홈 받은 상태 안내 — 받은 값이 하나도 없으면 본문(빈 자기소개 · «적어보세요» · 편집 단추)을 숨기고 그 자리에 «불러오는 중» 또는 «못 불러왔어요 [다시 시도]».
   지난번에 받은 값이 있는데 다시 받기가 실패했으면 값은 그대로 보이고 위에 안내 줄(고치기는 paintEditLock 이 잠근다). 판단은 mhStateMod._mhLoadView 한 곳 */
const LOAD_TEXT = Object.freeze({ loading: '마이홈을 불러오는 중이에요…', failed: '마이홈을 못 불러왔어요 ' });
function renderLoadState(){
  const page = document.getElementById('mhPageHome');
  if(!page) return;
  const v = mhStateMod._mhLoadView();
  page.classList.toggle('mh-blank', !!v.blank);
  let bar = document.getElementById('mhLoadFail');
  const kind = v.blank || (v.failBar ? 'failed' : null);
  if(!kind){ if(bar) bar.style.display = 'none'; return; }
  if(!bar){
    bar = document.createElement('div');
    bar.id = 'mhLoadFail';
    const msg = document.createElement('span'); msg.id = 'mhLoadFailMsg';
    const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'mhLoadRetry'; btn.textContent = '다시 시도';
    btn.addEventListener('click', ()=>{ loadMyHomePage(); });
    bar.appendChild(msg); bar.appendChild(btn);
    page.insertBefore(bar, page.firstChild);
  }
  bar.classList.toggle('mh-load-blank', !!v.blank);
  const msg = document.getElementById('mhLoadFailMsg'); if(msg) msg.textContent = LOAD_TEXT[kind];
  const btn = document.getElementById('mhLoadRetry'); if(btn) btn.style.display = kind === 'failed' ? '' : 'none';
  bar.style.display = '';
}
/* ✏️ 고치기 단추 잠금 — 남의 집 · 미리보기 · 내 홈을 못 받음(받은 값 없음 · 다시 받기 실패)이면 숨긴다. 글 칸은 상태 주인이 고칠 수 있다고 할 때만 열린다.
   일정 입력 · 닉네임 「수정」 은 홈 자료와 따로라 visiting 만 본다(myhome-visit.js _mhPaintVisitUI). 친구 홈 구경 · 미리보기 · 받기 상태가 바뀔 때마다 부른다 */
function paintEditLock(){
  const v = mhStateMod._mhLoadView();
  const locked = v.editLocked;
  const show = (el)=>{ if(el) el.style.display = locked ? 'none' : ''; };
  const editable = myhomeStore.canEdit() ? 'true' : 'false';   // 받는 중 · 못 받음 · 구경 · 미리보기 · 프리셋 적용 중엔 글 칸을 잠근다(받은 글이 고친 글을 덮지 않게)
  document.querySelectorAll('#myHomeWin [contenteditable]').forEach(el=>{ el.setAttribute('contenteditable', editable); el.style.opacity = v.visiting ? '0.85' : ''; });
  show(document.getElementById('mhStickerAddBtn'));
  show(document.getElementById('mhBgmSet'));
  document.querySelectorAll('.mh-sticker-del').forEach(show);
  show(document.getElementById('mhAvatarChangeBtn'));
  document.querySelectorAll('.mh-rt-toolbar').forEach(show);   // 리치텍스트 툴바(B/I/폰트/색/IMG/URL · 글자 수) — 어차피 편집 불가
  show(document.getElementById('mhPostTitleEditBtn'));
  show(document.getElementById('mhEditHomeBtn'));
  show(document.getElementById('advEnvBtn'));   // 바탕화면 환경 설정 — 바탕화면도 같은 받기로 온다
  const prevBtn=document.getElementById('mhPreviewBtn'); if(prevBtn) prevBtn.style.display = (v.visiting || v.blank) ? 'none' : 'inline';   // 👁 방문자 시점 — 받은 값이 없는 내 홈은 미리 볼 것도 없다
  const avatarBig=document.getElementById('mhAvatarBig'); if(avatarBig) avatarBig.style.pointerEvents = locked ? 'none' : '';   // 프로필 사진 클릭 → 파일 선택
  const postTitle=document.getElementById('mhPostTitle');
  if(postTitle){
    postTitle.title = locked ? '' : '더블클릭해서 제목 수정';
    postTitle.style.cursor = locked ? 'default' : '';
  }
}
function renderMyHomePage(){
  try{ renderLoadState(); }catch(e){ console.warn('[마이홈] 받기 안내 렌더 실패', e); }
  try{ paintEditLock(); }catch(e){ console.warn('[마이홈] 고치기 잠금 렌더 실패', e); }
  // 마이홈2-B: 관람 중이면 친구 이름을 표시 (getDisplayName은 항상 내 이름을 반환)
  const nameEl=document.getElementById('mhMyName');
  if(nameEl){
    if(mhStateMod._mhViewingUserId()) nameEl.textContent = mhStateMod._mhViewingDisplayName();
    else nameEl.textContent = getDisplayName();
  }
  // 리치 텍스트 필드 로드 — 옛 저장(순수 텍스트)이면 HTML 이스케이프 후 개행만 <br>로 변환해서 호환
  try{
    const _bioLoad = mhStateMod._myHomeData().bio||'';
    const _postLoad = mhStateMod._myHomeData().post||'';
    /* 쓰는 중인 칸(포커스)이나 이미 같은 글을 보여 주는 칸은 건드리지 않는다 — 상태 주인이 값이 바뀔 때마다 다시 그리는데, 칸을 갈아 끼우면 쓰던 글 · 툴바용 선택 범위가 사라진다 */
    const _setBox = (box, value, max)=>{
      if(!box) return;
      const ae = document.activeElement;
      if(ae && (ae === box || (box.contains && box.contains(ae)))) return;
      let same = false; try{ same = richTextMod._mhSaveRT(box, max) === value; }catch(_){}
      if(!same) box.innerHTML = richTextMod._mhLoadRT(value);
    };
    const bioBox=document.getElementById('mhBioBox');
    _setBox(bioBox, _bioLoad, 120);
    const postBox=document.getElementById('mhPostBox');
    _setBox(postBox, _postLoad, 1000);
  }catch(e){ console.warn('[마이홈] bio/post 렌더 실패', e); }
  const titleEl=document.getElementById('mhPostTitle'); if(titleEl) titleEl.textContent = mhStateMod._myHomeData().postTitle || '게시글 제목';   // 비어있으면 안내 문구를 그대로 표시
  // 툴바의 글자수 카운트 초기화
  if(typeof richTextMod._mhUpdateRTCount==='function'){ richTextMod._mhUpdateRTCount('mhBioBox'); richTextMod._mhUpdateRTCount('mhPostBox'); }
  const img=document.getElementById('mhAvatarImg'), ph=document.getElementById('mhAvatarPlaceholder');
  const avSrc = TwSafeHtml.safeUrl(mhStateMod._myHomeData().avatar, 'image');   // 친구 홈 구경에서는 남의 사진 — 허용된 그림 주소만
  if(avSrc){ if(img){img.src=avSrc; img.style.display='block';} if(ph) ph.style.display='none'; }
  else { if(img) img.style.display='none'; if(ph) ph.style.display='flex'; }
  // ★ 각 렌더 단계를 개별 격리 — 한 유저의 손상된 데이터(예: 깨진 스티커/테마 값)로 한 곳이
  //   throw해도 마이홈 전체가 "빈 화면"이 되지 않게. 죽은 단계는 콘솔에 남겨 원인 추적.
  const _safe=(label,fn)=>{ try{ fn(); }catch(e){ console.warn('[마이홈] 렌더 실패:'+label, e); } };
  _safe('stickers', ()=>renderMyHomeStickers());
  _safe('profileRail', ()=>{ if(typeof myHomeUiMod.renderMhProfileRail==='function') myHomeUiMod.renderMhProfileRail(); });
  _safe('bgm', ()=>{ mhHooks.call(mhHooks.HOOK.BGM_REFRESH); });
  _safe('bg', ()=>{ mhHooks.call(mhHooks.HOOK.APPLY_BG); });
  _safe('theme', ()=>{ mhHooks.call(mhHooks.HOOK.APPLY_THEME); });
}
/* 상태 주인의 값이 바뀌면(올리기 끝 · 409 로 다시 받음 · 저장 결과) 열려 있는 마이홈만 다시 그린다 — 같은 값이면 안 그린다(저장 시작 · 끝 신호마다 그리지 않게) */
let _renderSig = '';
function onStoreChange(){
  if(!myHomeOpen()) return;
  const sig = myhomeStore.mine().load + '|' + myhomeStore.canEdit() + '|' + JSON.stringify(myhomeStore.page());   // 고치기 잠금이 바뀌면(프리셋 적용 중 등) 글 칸 잠금도 다시 그린다
  if(sig === _renderSig) return;
  _renderSig = sig;
  try{ renderMyHomePage(); }catch(e){ console.warn('[마이홈] 다시 그리기 실패', e); }
}
let _mhStickerDragDist = 0;   // 마지막 드래그 이동거리 — 드래그 직후 링크가 열리는 오작동 방지용

return {
  _mhStickerDragDist: ()=>_mhStickerDragDist,   // 읽는 함수
  setMhStickerDragDist: (v)=>{ _mhStickerDragDist = v; },   // 쓰는 함수 — app.js 가 비운다
  loadMyHomePage,
  renderMyHomePage,
  paintEditLock,
  onStoreChange,
};
}

const api = { createMyHomePage };
if(typeof window !== 'undefined') window.TwMyHomePage = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
