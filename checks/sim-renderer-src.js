/* ═══ 🧩 sim-renderer-src.js — «옮기기 전 app.js 글» 을 되살리는 검사용 도우미 (2026-10-14 신설 · 앱 FSD 2차) ═══════════════
   [왜] 앱 FSD 로 app.js 구역을 모듈(app/parts/*.js)로 옮기면, app.js 글에서 함수 몸통 · 문구를 찾던 옛 검사들이 «없다» 로 빨개진다.
     판정은 그대로 두고 읽는 글만 옮기기 전 모양으로 돌려주면 옛 검사가 같은 뜻으로 돈다. 검사마다 몇 줄씩 덧대지 않게 한 곳에 모은다.
   [쓰는 법] const { joinRenderer } = require('./sim-renderer-src.js');  const APP = joinRenderer(fs.readFileSync('app.js', 'utf8'));
   [되살리기] 아래 MODULES 마다 —
     ① app.js 의 부르는 자리 «mod.이름» 에서 «mod.» 를 뗀다(읽는 함수로 내놓은 이름은 «mod.이름()» → «이름»)
     ② 모듈 글에서 deps 받는 줄(const X = deps.X;)을 빼고, 읽는 함수 «X()» → «X», 쓰는 함수 «setX(v)» → «x = v» 로 되돌린다
        (어느 이름이 읽는 · 쓰는 함수인지는 app.js 의 만드는 줄 — «X: ()=>X,» · «setX: (v)=>{ x = v; },» — 에서 읽는다)
     ③ app.js 뒤에 되돌린 모듈 글을 잇는다(모듈 파일이 없으면 — 옮기기 전 판 — app.js 그대로)
   ⚠️ 새 구역을 옮길 때마다 MODULES 에 한 줄을 더한다(fsdmove 로 옮긴 모듈만 — 1차 모듈은 각 검사가 이미 따로 읽는다).
   [직접 실행] 되살리기가 맞는지 스스로 본다(모듈마다 deps 줄 · mod. 이 안 남고, 옛 이름 선언이 다시 보인다). */
'use strict';
const fs = require('fs');
/* 값 · 순수 함수만 내놓는 공용 모듈(«createX(deps)» 없음) — joinRenderer 가 맨 앞에 «var glob = …» 으로 깐다 */
const VALUE_MODULES = [
  { file: 'ps1-dither.js', glob: 'TwPs1Dither' },   // 🕹️ PS1 디더 규칙 — dot-render.js 가 만들 때 읽는다
  { file: 'theme-custom.js', glob: 'TwThemeCustom' },   // 👑 테마 내 색 규칙 — theme.js · theme-ui.js 가 만들 때 읽는다
  { file: 'font-choice.js', glob: 'TwFontChoice' },   // 🔤 창 글꼴 규칙 — font-ui.js 가 읽는다
  { file: 'mallang-sent.js', glob: 'TwMallangSent' },   // 🎁 보낸 말랑이 기록 규칙 — mallang.js · myhome-inbox.js 가 읽는다
  { file: 'seat-sync-diff.js', glob: 'TwSeatSyncDiff' },   // 🪑 줄 배치를 다시 할지 규칙 — room-entry.js 가 만들 때 읽는다
];
const MODULES = [
  { file: 'my-info.js', mod: 'myInfoMod', glob: 'TwMyInfo', sample: 'function openMyInfo(' },   // 앱 FSD 17번
  { file: 'away-pic.js', mod: 'awayPicMod', glob: 'TwAwayPic', sample: 'function _awaySzOk(' },   // 앱 FSD 22번
  { file: 'myhome-ui.js', mod: 'myHomeUiMod', glob: 'TwMyHomeUi', sample: 'function renderMhProfileRail(' },   // 앱 FSD 22번
  { file: 'tricks.js', mod: 'tricksMod', glob: 'TwTricks', sample: 'function _eggCountCmd(' },   // 앱 FSD 25번
  { file: 'ride-bench.js', mod: 'rideBenchMod', glob: 'TwRideBench', sample: 'function _checkCircusBalance(' },   // 앱 FSD 30번
  { file: 'part-paint.js', mod: 'partPaintMod', glob: 'TwPartPaint', sample: 'function _wdPicSection(' },   // 앱 FSD 21번
  { file: 'focus-level.js', mod: 'focusLevelMod', glob: 'TwFocusLevel', sample: 'function addFocusSeconds(' },   // 앱 FSD 26번
  { file: 'chat-ui.js', mod: 'chatUiMod', glob: 'TwChatUi', sample: 'function _chatFlySendGate(' },   // 앱 FSD 24번
  { file: 'license-gate.js', mod: 'licenseGateMod', glob: 'TwLicenseGate', sample: 'function _rcStore(' },   // 앱 FSD 31번
  { file: 'account.js', mod: 'accountMod', glob: 'TwAccount', sample: 'function getMyLoginEmail(' },   // 앱 FSD 23번
  { file: 'wardrobe.js', mod: 'wardrobeMod', glob: 'TwWardrobe', sample: 'function ensureWdPreview(' },   // 앱 FSD 29번
  { file: 'settings-panel.js', mod: 'settingsMod', glob: 'TwSettingsPanel', sample: 'function loadAdBannerSlides(' },   // 앱 FSD 27번
  { file: 'desktop-run.js', mod: 'desktopRunMod', glob: 'TwDesktopRun', sample: 'function showUpdateReadyBanner(' },   // 앱 FSD 32번
  { file: 'room-entry.js', mod: 'roomEntryMod', glob: 'TwRoomEntry', sample: 'function _onServerRoomMeta(' },   // 앱 FSD 33번
  { file: 'overhead.js', mod: 'overheadMod', glob: 'TwOverhead', sample: 'function setSeatMenu(' },   // 앱 FSD 34번
  { file: 'room-sync.js', mod: 'roomSyncMod', glob: 'TwRoomSync', sample: 'function _srvNow(' },   // 앱 FSD 35번
  { file: 'status-chip.js', mod: 'statusChipMod', glob: 'TwStatusChip', sample: 'function hexToRgba(' },   // 앱 FSD 36번
  { file: 'premium-assets.js', mod: 'premiumMod', glob: 'TwPremiumAssets', sample: 'function _wdLicenseDesks(' },   // 앱 FSD 37번
  { file: 'char-code.js', mod: 'charCodeMod', glob: 'TwCharCode', sample: 'function downloadBlob(' },   // 앱 FSD 38번
  { file: 'dice-games.js', mod: 'diceMod', glob: 'TwDiceGames', sample: 'function _diceSvg(' },   // 앱 FSD 39번
  { file: 'user-name.js', mod: 'userNameMod', glob: 'TwUserName', sample: 'function commitUserName(' },   // 모듈 순환 끊기 7 — 설정 창에서 닉네임 저장을
  { file: 'program-settings.js', mod: 'progSettingsMod', glob: 'TwProgramSettings', sample: 'function openProgramSettings(' },   // 앱 FSD 40번
  { file: 'chat-prefs.js', mod: 'chatPrefsMod', glob: 'TwChatPrefs', sample: 'function _clampChatOpacity(' },   // 앱 FSD 41번
  { file: 'rich-text.js', mod: 'richTextMod', glob: 'TwRichText', sample: 'function _mhImgSrcOk(' },   // 앱 FSD 42번
  { file: 'win-stack.js', mod: 'winStackMod', glob: 'TwWinStack', sample: 'function _winZOf(' },   // 앱 FSD 42번
  { file: 'sfx.js', mod: 'sfxMod', glob: 'TwSfx', sample: 'function _mkSndPool(' },   // 앱 FSD 42번
  { file: 'face-heal.js', mod: 'faceHealMod', glob: 'TwFaceHeal', sample: 'function _repairSkinCanvases(' },   // 앱 FSD 43번
  { file: 'slot-save.js', mod: 'slotSaveMod', glob: 'TwSlotSave', sample: 'function _slotImgToDataUrl(' },   // 앱 FSD 43번
  { file: 'interaction-desk.js', mod: 'iDeskMod', glob: 'TwInteractionDesk', sample: 'function _trickTurns(' },   // 앱 FSD 43번
  { file: 'ad-banner.js', mod: 'adBannerMod', glob: 'TwAdBanner', sample: 'function refreshAdBanner(' },   // 앱 FSD 43번
  { file: 'fn-keys.js', mod: 'fnKeysMod', glob: 'TwFnKeys', sample: '(function bindHotkeys(){' },   // 앱 FSD 43번
  { file: 'hidden-seats.js', mod: 'hiddenSeatsMod', glob: 'TwHiddenSeats', sample: 'function _reportHiddenSave(' },   // 앱 FSD 43번
  { file: 'theme-ui.js', mod: 'themeUiMod', glob: 'TwThemeUi', sample: 'function _themeChildCss(' },   // 앱 FSD 44번
  { file: 'myhome-sticker-layout.js', mod: 'mhStLayoutMod', glob: 'TwMyHomeStickerLayout', sample: 'function _mhOpenStickerAnim(' },   // 앱 FSD 44번
  { file: 'myhome-diag.js', mod: 'mhDiagMod', glob: 'TwMyHomeDiag', sample: 'window.__mhClickDiag = function(){' },   // 앱 FSD 44번
  { file: 'account-state.js', mod: 'acctStateMod', glob: 'TwAccountState', sample: 'function _setPremium(' },   // 모듈 순환 끊기 5 — 게이트 · 계정 · 내 정보에서 핵심 상태를
  { file: 'myhome-state.js', mod: 'mhStateMod', glob: 'TwMyHomeState', sample: 'function _mhViewingDisplayName(' },   // 모듈 순환 끊기 4 — visit 에서 공용 상태를
  { file: 'myhome-visit.js', mod: 'mhVisitMod', glob: 'TwMyHomeVisit', sample: 'async function openFriendHomeView(' },   // 앱 FSD 44번
  { file: 'exp-bar.js', mod: 'expBarMod', glob: 'TwExpBar', sample: 'function expTierClass(' },   // 앱 FSD 45번
  { file: 'focus-share.js', mod: 'focusShareMod', glob: 'TwFocusShare', sample: 'function _focusShowText(' },   // 앱 FSD 45번
  { file: 'focus-total.js', mod: 'focusTotalMod', glob: 'TwFocusTotal', sample: 'function _todayStr(' },   // 앱 FSD 45번
  { file: 'commission.js', mod: 'commissionMod', glob: 'TwCommission', sample: 'function resizeImgBlobTo(' },   // 앱 FSD 45번
  { file: 'code-crypto.js', mod: 'codeCryptoMod', glob: 'TwCodeCrypto', sample: 'function _b64(' },   // 앱 FSD 45번
  { file: 'add-friend.js', mod: 'addFriendMod', glob: 'TwAddFriend', sample: 'function drawFaceThumb(' },   // 앱 FSD 46번
  { file: 'floaters.js', mod: 'floatersMod', glob: 'TwFloaters', sample: 'function spriteChar(' },   // 앱 FSD 46번
  { file: 'roulette.js', mod: 'rouletteMod', glob: 'TwRoulette', sample: 'function _rollRoulette(' },   // 앱 FSD 46번
  { file: 'chat-lock.js', mod: 'chatLockMod', glob: 'TwChatLock', sample: 'function _chatRoomCode(' },   // 앱 FSD 46번
  { file: 'device-lost.js', mod: 'deviceLostMod', glob: 'TwDeviceLost', sample: 'function _onDeviceSessionLost(' },   // 앱 FSD 46번
  { file: 'demoji-palette.js', mod: 'demojiPalMod', glob: 'TwDemojiPalette', sample: 'function _buildDemojiPalette(' },   // 앱 FSD 46번
  { file: 'outside-close.js', mod: 'outsideCloseMod', glob: 'TwOutsideClose', sample: 'const OUTSIDE_CLOSE_OVERLAYS=[' },   // 앱 FSD 47번
  { file: 'launcher-chrome.js', mod: 'launcherChromeMod', glob: 'TwLauncherChrome', sample: '(function bindLauncherTitlebar(){' },   // 앱 FSD 47번
  { file: 'myhome-links.js', mod: 'mhLinksMod', glob: 'TwMyHomeLinks', sample: '(function bindMyHomeExternalLinks(){' },   // 앱 FSD 47번
  { file: 'async-prompt.js', mod: 'asyncPromptMod', glob: 'TwAsyncPrompt', sample: 'function asyncPrompt(' },   // 앱 FSD 47번
  { file: 'myhome-page.js', mod: 'mhPageMod', glob: 'TwMyHomePage', sample: 'function loadMyHomePage(' },   // 앱 FSD 47번
  { file: 'theme.js', mod: 'themeMod', glob: 'TwTheme', sample: 'function getTheme(' },   // 앱 FSD 48번
  { file: 'asset-code.js', mod: 'assetCodeMod', glob: 'TwAssetCode', sample: 'function encryptBytes(' },   // 앱 FSD 48번
  { file: 'license-key.js', mod: 'licenseKeyMod', glob: 'TwLicenseKey', sample: 'licKeyEl(\'licenseSubmitBtn\').onclick' },   // 앱 FSD 48번
  { file: 'license-ui.js', mod: 'licenseUiMod', glob: 'TwLicenseUi', sample: 'function refreshLicenseUI(' },   // 앱 FSD 48번
  { file: 'race-picker.js', mod: 'racePickerMod', glob: 'TwRacePicker', sample: 'function initRacePreview(' },   // 앱 FSD 48번
  { file: 'wardrobe-panel.js', mod: 'wdPanelMod', glob: 'TwWardrobePanel', sample: '(function bindWardrobe(){' },   // 앱 FSD 48번
  { file: 'lv-tier.js', mod: 'lvTierMod', glob: 'TwLvTier', sample: 'function lvTierNum(' },   // 앱 FSD 48번
  { file: 'myhome-init.js', mod: 'mhInitMod', glob: 'TwMyHomeInit', sample: 'async function initMyHome(' },   // 앱 FSD 44번 남은 몫
  { file: 'dot-render.js', mod: 'dotRenderMod', glob: 'TwDotRender', sample: 'function applyDotTextureFilter(' },   // 구역 떼기 C · w1
  { file: 'launcher-controls.js', mod: 'launcherCtlMod', glob: 'TwLauncherControls', sample: 'function closeGearMenu(' },   // C 구역 떼기 · w3
  { file: 'seat-camera.js', mod: 'seatCameraMod', glob: 'TwSeatCamera', sample: 'function updateCameraOnly(' },   // 구역 떼기 C · w1
  { file: 'presence.js', mod: 'presenceMod', glob: 'TwPresence', sample: 'const Presence=(()=>{' },   // C 구역 떼기 w4
  { file: 'launcher-preview.js', mod: 'launcherPrevMod', glob: 'TwLauncherPreview', sample: 'function ensureLauncherPreview(' },   // C 구역 떼기 · w3
  { file: 'part-scene.js', mod: 'partSceneMod', glob: 'TwPartScene', sample: 'function _forceOpaqueAlphaOutput(' },   // 구역 떼기 C · w2
  { file: 'admin-thumbs.js', mod: 'adminThumbs', glob: 'TwAdminThumbs', sample: 'window.generateAllPartThumbnails = async' },   // 구역 떼기 C · w2
  { file: 'mat-tone.js', mod: 'matToneMod', glob: 'TwMatTone', sample: 'function setFaceMap(' },   // C 구역 떼기 · w3
  { file: 'seat-friend-req.js', mod: 'seatFriendReqMod', glob: 'TwSeatFriendReq', sample: 'function _friendReqAsk(' },   // C 구역 떼기 w4
  { file: 'glb-idb-cache.js', mod: 'glbIdbMod', glob: 'TwGlbIdbCache', sample: 'function _glbIdb(' },   // 구역 떼기 C · w2
  { file: 'catalog-glb.js', mod: 'catalogGlbMod', glob: 'TwCatalogGlb', sample: 'function resolveCatalogGlb(' },   // 구역 떼기 C · w2
  { file: 'catalog-sync.js', mod: 'catalogSyncMod', glob: 'TwCatalogSync', sample: 'function mergeCatalogIntoSavedItems(' },   // 구역 떼기 C · w2
  { file: 'seat-layout.js', mod: 'seatLayoutMod', glob: 'TwSeatLayout', sample: 'function layoutSeatRow(' },   // 구역 떼기 C · w1
  { file: 'seat-refit.js', mod: 'seatRefitMod', glob: 'TwSeatRefit', sample: 'async function refitSeatAfterParts(' },   // 파츠 바뀐 뒤 좌석 다시 맞추기 한 벌
  { file: 'desk-items.js', mod: 'deskItemsMod', glob: 'TwDeskItems', sample: 'function _savedItemMeta(' },   // 구역 떼기 C · w2
  { file: 'light-tone.js', mod: 'lightToneMod', glob: 'TwLightTone', sample: 'function _applyPartMatTone(' },   // C 구역 떼기 w4
  { file: 'creator-preview.js', mod: 'creatorPrevMod', glob: 'TwCreatorPreview', sample: 'function updateCreatorLights(' },   // C 구역 떼기 · w3
  { file: 'creator-flow.js', mod: 'creatorFlowMod', glob: 'TwCreatorFlow', sample: 'function gotoStep(' },   // C 구역 떼기 · w3
  { file: 'creator-save.js', mod: 'creatorSaveMod', glob: 'TwCreatorSave', sample: 'function _creatorBuildDef(' },   // C 구역 떼기 · w3
  { file: 'desk-visual.js', mod: 'deskVisualMod', glob: 'TwDeskVisual', sample: 'function applyDeskCatalogRefToSeat(' },   // 구역 떼기 C · w2
  { file: 'seat-equalize.js', mod: 'seatEqMod', glob: 'TwSeatEqualize', sample: 'function seatEqK(' },   // 구역 떼기 C · w1
  { file: 'commission-import.js', mod: 'commImpMod', glob: 'TwCommissionImport', sample: 'function dataUrlToCanvas(' },   // C 구역 떼기 · w3
  { file: 'deco-parts-visibility.js', mod: 'decoPartsMod', glob: 'TwDecoPartsVisibility', sample: 'function _decoWrapperShow(' },   // 구역 떼기 C · w1
  { file: 'creator-xform.js', mod: 'crXformMod', glob: 'TwCreatorXform', sample: 'function _itemYaw(' },   // C 구역 떼기 w4
  { file: 'ride-measure.js', mod: 'rideMeasureMod', glob: 'TwRideMeasure', sample: 'function _measureCircusFootOff(' },   // 구역 떼기 C · w1
  { file: 'toast.js', mod: 'toastMod', glob: 'TwToast', sample: 'function _saveFailMsg(' },   // 구역 떼기 C · w2
  { file: 'ride-tuning.js', mod: 'rideTuneMod', glob: 'TwRideTuning', sample: 'const RIDE_ARM_SIZE_FOLLOW = 1.0;  // ★ ' },   // 구역 떼기 C · w1
  { file: 'char-measure.js', mod: 'charMeasureMod', glob: 'TwCharMeasure', sample: 'function headDecorMeshSet(' },   // 구역 떼기 C · w1
  { file: 'floor-snap-diag.js', mod: 'floorSnapDiagMod', glob: 'TwFloorSnapDiag', sample: 'function _floorSnapProbe(' },   // 구역 떼기 C · w1
  { file: 'seat-model-load.js', mod: 'seatModelLoadMod', glob: 'TwSeatModelLoad', sample: 'function pickClip(' },   // 구역 떼기 C · w1
  { file: 'seat-panel.js', mod: 'seatPanelMod', glob: 'TwSeatPanel', sample: 'function setInfo(' },   // 구역 떼기 C · w1
  { file: 'user-status-table.js', mod: 'userStatusTableMod', glob: 'TwUserStatusTable', sample: 'function loadCustomStatusFromStorage(' },   // 구역 떼기 C · w1
  { file: 'chip-popups.js', mod: 'chipPopupsMod', glob: 'TwChipPopups', sample: 'function _closeChipPopups(' },   // 구역 떼기 C · w1
  { file: 'creator-state.js', mod: 'crState', glob: 'TwCreatorState', sample: 'let cRenderer=null, cScene=null' },   // C 구역 떼기 w4 — 생성기 상태(crState.이름 → 옛 let)
  { file: 'paint-geom.js', mod: 'paintGeomMod', glob: 'TwPaintGeom', sample: 'function _seg(' },   // C 구역 떼기 w4
  { file: 'paint-stroke.js', mod: 'paintStrokeMod', glob: 'TwPaintStroke', sample: 'function mirrorUV(' },   // C 구역 떼기 w4
  { file: 'stamp.js', mod: 'crStampMod', glob: 'TwCrStamp', sample: 'function stampOverlayEl(' },   // C 구역 떼기 w4
  { file: 'asset-import.js', mod: 'assetImportMod', glob: 'TwAssetImport', sample: 'function openAssetImport(' },   // C 구역 떼기 w4
  { file: 'desk-preset-store.js', mod: 'deskPresetStoreMod', glob: 'TwDeskPresetStore', sample: 'function loadDeskPresets(' },   // C 구역 떼기 w4
  { file: 'desk-preset.js', mod: 'deskPresetMod', glob: 'TwDeskPreset', sample: 'function captureDeskPreset(' },   // C 구역 떼기 w4
  { file: 'asset-cards.js', mod: 'assetCardsMod', glob: 'TwAssetCards', sample: 'function applyDeskDotThumb(' },   // C 구역 떼기 w4
  { file: 'desk-setup.js', mod: 'deskSetupMod', glob: 'TwDeskSetup', sample: 'function renderCrItems(' },   // C 구역 떼기 w4
  { file: 'seat-menu.js', mod: 'seatMenuMod', glob: 'TwSeatMenu', sample: 'function _seatCtxMenu(' },   // C 구역 떼기 w4
  { file: 'seat-eq-clamp.js', mod: 'seatEqClampMod', glob: 'TwSeatEqClamp', sample: 'function _clampSeatDeskParts(' },   // 구역 떼기 C · wAC
  { file: 'desk-place.js', mod: 'deskPlaceMod', glob: 'TwDeskPlace', sample: 'function setDeskScale(' },   // 구역 떼기 C · w2
  { file: 'heartbeat.js', mod: 'heartbeatMod', glob: 'TwHeartbeat', sample: 'let _hbWinShown = null, _hbFullAt = 0;' },   // 0.12.4 — 0.1초 하트비트
  { file: 'run-diag-minute.js', mod: 'runDiagMinuteMod', glob: 'TwRunDiagMinute', sample: 'const m = _frameBudget.takeMinute(t);' },   // 0.12.4 — 1분 진단 줄
  { file: 'stage.js', mod: 'stageMod', glob: 'TwStage', sample: "const canvas=document.getElementById('scene');" },   // 0.12.4 app.js 분리 M1
  { file: 'glow.js', mod: 'glowMod', glob: 'TwGlow', sample: 'function getGlowSpriteTexture(' },   // 0.12.4 app.js 분리 M1
  { file: 'human-ear-attach.js', mod: 'humanEarAttachMod', glob: 'TwHumanEarAttach', sample: 'function _syncHumanEarRig(' },   // 0.12.4 app.js 분리 M2
  { file: 'desk-build.js', mod: 'deskBuildMod', glob: 'TwDeskBuild', sample: 'function buildPlaceholder(' },   // 0.12.4 app.js 분리 M3
  { file: 'part-anim.js', mod: 'partAnimMod', glob: 'TwPartAnim', sample: 'function _clipHasMotion(' },   // 0.12.4 app.js 분리 M4
  { file: 'desk-item-equip.js', mod: 'deskItemEquipMod', glob: 'TwDeskItemEquip', sample: 'function equipDeskItem(' },   // 0.12.4 app.js 분리 M5
  { file: 'seats.js', mod: 'seatsMod', glob: 'TwSeats', sample: 'function createSeat(' },   // 0.12.4 app.js 분리 M6
  { file: 'char-place.js', mod: 'charPlaceMod', glob: 'TwCharPlace', sample: 'function _animalPanExtra(' },   // 0.12.4 app.js 분리 M7
  { file: 'fit-model.js', mod: 'fitModelMod', glob: 'TwFitModel', sample: 'function fitModel(' },   // 0.12.4 app.js 분리 M8
  { file: 'user-status.js', mod: 'userStatusMod', glob: 'TwUserStatus', sample: 'function setUserStatus(' },   // 0.12.4 app.js 분리 M9
  { file: 'seat-opacity.js', mod: 'seatOpacityMod', glob: 'TwSeatOpacity', sample: 'function setSeatOpacity(' },   // 0.12.4 app.js 분리 M10
  { file: 'seat-state.js', mod: 'seatStateMod', glob: 'TwSeatState', sample: 'function seatState(' },   // 0.12.4 app.js 분리 M10
  { file: 'seat-pointer.js', mod: 'seatPointerMod', glob: 'TwSeatPointer', sample: 'function classifyHit(' },   // 0.12.4 app.js 분리 M11
  { file: 'char-apply.js', mod: 'charApplyMod', glob: 'TwCharApply', sample: 'function applyCharToSeat(' },   // 0.12.4 app.js 분리 M12
  { file: 'app-mode.js', mod: 'appModeMod', glob: 'TwAppMode', sample: 'function applyAppMode(' },   // 0.12.4 app.js 분리 M13
  { file: 'office-mode.js', mod: 'officeModeMod', glob: 'TwOfficeMode', sample: 'function setOfficeHidden(' },   // 0.12.4 app.js 분리 M14
  { file: 'ls-set.js', mod: 'lsSetMod', glob: 'TwLsSet', sample: 'function _lsSet(' },   // 0.12.4 app.js 분리 M14
  { file: 'rig-anim.js', mod: 'rigAnimMod', glob: 'TwRigAnim', sample: 'function animateRig(' },   // 0.12.4 app.js 분리 M15
  { file: 'frame-pace.js', mod: 'framePaceMod', glob: 'TwFramePace', sample: 'function _frameCap(' },   // 0.12.4 app.js 분리 M16
  { file: 'frame-loop.js', mod: 'frameLoopMod', glob: 'TwFrameLoop', sample: 'function frame(' },   // 0.12.4 app.js 분리 M17
  { file: 'flying-chair.js', mod: 'flyChairMod', glob: 'TwFlyingChair', sample: 'function startFlight(' },   // 0.12.4 app.js 분리 M18
  { file: 'myhome-sticker-render.js', mod: 'stickerRenderMod', glob: 'TwMyHomeStickerRender', sample: 'function renderMyHomeStickers(' },   // 0.12.4 app.js 분리 M19
  { file: 'move-mode.js', mod: 'moveModeMod', glob: 'TwMoveMode', sample: 'function _charProjSane(' },   // 0.12.4 app.js 분리 M19
  { file: 'cloth-visibility.js', mod: 'clothVisMod', glob: 'TwClothVisibility', sample: 'function applyClothVisibility(' },   // 0.12.4 app.js 분리 T4
  { file: 'hue-tint.js', mod: 'hueTintMod', glob: 'TwHueTint', sample: 'function applyHueTint(' },   // 0.12.4 app.js 분리 T1
  { file: 'base-body.js', mod: 'baseBodyMod', glob: 'TwBaseBody', sample: 'function instantiateBase(' },   // 0.12.4 app.js 분리 T2
  { file: 'part-xf.js', mod: 'partXfMod', glob: 'TwPartXf', sample: 'function applyPartXf(' },   // 0.12.4 app.js 분리 T5
  { file: 'part-equip.js', mod: 'partEquipMod', glob: 'TwPartEquip', sample: 'async function equipPartOnSeat(' },   // 0.12.4 app.js 분리 T6
  { file: 'window-mode.js', mod: 'windowModeMod', glob: 'TwWindowMode', sample: 'function applyDesktopRunClass(' },   // 0.12.4 app.js 분리 M22
  { file: 'creator-open.js', mod: 'creatorOpenMod', glob: 'TwCreatorOpen', sample: 'function openCreator(' },   // 0.12.4 app.js 분리 M21
  { file: 'creator-canvas.js', mod: 'creatorCanvasMod', glob: 'TwCreatorCanvas', sample: 'function bindPaint(' },   // 0.12.4 app.js 분리 M20
  { file: 'creator-face.js', mod: 'creatorFaceMod', glob: 'TwCreatorFace', sample: 'function defToBase(' },   // 0.12.4 app.js 분리 T7
];
const readPart = (name) => { for(const p of [name, 'parts/' + name, 'app/parts/' + name]){ try{ return fs.readFileSync(p, 'utf8'); }catch(_){} } return null; };
const esc = (s) => s.replace(/[$]/g, '\\$');
/* «이름(…)» 부름을 괄호 짝을 맞춰 찾아 «바꿀(인자글)» 로 — 인자에 괄호가 있어도(setX(Math.min(a, b))) 된다 */
function replaceCalls(text, name, make){
  const re = new RegExp('\\b' + name.replace(/[.$]/g, '\\$&') + '\\(', 'g');
  let out = '', last = 0, m;
  while((m = re.exec(text))){
    let d = 1, k = m.index + m[0].length;
    for(; k < text.length && d; k++){ const c = text[k]; if(c === '(') d++; else if(c === ')') d--; }
    if(d) break;
    out += text.slice(last, m.index) + make(text.slice(m.index + m[0].length, k - 1));
    last = k; re.lastIndex = k;
  }
  return out + text.slice(last);
}

function joinRenderer(app){
  if(typeof app !== 'string') return app;
  /* 옛 전역 이름 잇기 줄(«// 옛 전역 이름» 표지)은 먼저 지운다 — «mod.» 를 떼면 자기 자신을 부르는 함수가 된다(자리 계산 전에) */
  app = app.split('\n').filter(l => !l.includes('// 옛 전역 이름')).join('\n');
  /* app.js 끝의 «화면 모듈(M23 — 소음 · 동물)» 만드는 줄은 옛 app.js 글에 없던 것(옛엔 그 파일들이 app.js 다음 script) — 옮기기 전 글이 아니므로 뗀다 */
  const iM23 = app.indexOf('/* 🧩 app.js 를 마친 뒤 만드는 화면 모듈'), iAn = iM23 >= 0 ? app.indexOf('TwAnimal.createAnimal({', iM23) : -1, eM23 = iAn >= 0 ? app.indexOf('\n});', iAn) : -1;
  if(iM23 >= 0) app = app.slice(0, iM23) + (eM23 > 0 ? app.slice(eM23 + '\n});'.length) : '');   // 마지막 만드는 줄(동물) 블록 끝까지만 — 그 아래에 줄이 붙으면 남는다
  /* 다른 모듈 만드는 줄의 쓰는 함수가 옮긴 모듈의 쓰는 함수를 거치면(«setX: (v)=>{ mod.setX(v); },») 옛 모양 «x = v» 로 먼저 돌린다 —
     그래야 아래 ②에서 그 모듈 본문의 setX(…) 도 «x = …» 로 되살아난다 */
  const allSet = {};
  for(const m of MODULES){ const t = readPart(m.file); if(!t) continue; for(const x of t.matchAll(/^  ([\w$]+): \(v\)=>\{ ([\w$]+) = v; \},/gm)) allSet[m.mod + '.' + x[1]] = x[2]; }
  app = app.replace(/\(v\)=>\{ ([\w$]+\.[\w$]+)\(v\); \}/g, (all, key) => allSet[key] ? '(v)=>{ ' + allSet[key] + ' = v; }' : all);
  /* ① 모듈 글을 되살린다(deps 줄 빼기 · 읽는 함수 · 쓰는 함수) ② 그다음 app.js 와 모듈 글 모두에서 «mod.» 를 뗀다 —
     옮긴 모듈끼리 부르는 자리(예: 슬롯 동기화 → charsMod._chars…)도 옮기기 전 글로 돌아간다 */
  const parts = [];
  const retGet = [], retSet = [];
  for(const m of MODULES){
    const txt = readPart(m.file); if(!txt) continue;
    /* 만드는 줄 — 「const mod = TwX.createX({」(가드 걷기 3차 뒤) · 옛 모양 「const mod = (typeof TwX … ) ? OFF : TwX.createX({」 둘 다 */
    const i0 = app.indexOf('const ' + m.mod + ' = ' + m.glob + '.');
    const i = i0 >= 0 ? i0 : app.indexOf('const ' + m.mod + ' = (typeof ' + m.glob);
    const j = i >= 0 ? app.indexOf('\n});', i) : -1;
    const glue = i >= 0 ? app.slice(i, j) : '';
    const getters = [...glue.matchAll(/^  ([\w$]+): \(\)=>(?:[\w$]+\.)?([\w$]+)(?:\(\))?,$/gm)].map(x => x[1]);   // 키 = 모듈 안 이름(오른쪽이 다른 모듈의 읽는 함수여도)
    /* 데이터 provider 고르기 한 줄(«roomNet: ()=>window.firebaseAPI,»)은 키가 아니라 오른쪽 글로 되살린다 — 옮기기 전 글은 window.firebaseAPI 를 직접 봤다 */
    const winGet = {}; for(const x of glue.matchAll(/^  ([\w$]+): \(\)=>(window\.[\w$]+),$/gm)) winGet[x[1]] = x[2];
    /* 캐릭터 코어 몸 상태 읽기(«BASE_SCENE: ()=>bodyCore.baseScene(),»)도 오른쪽 글로 — 옮기기 전 let 은 이제 코어 안에 있다 */
    for(const x of glue.matchAll(/^  ([\w$]+): \(\)=>(bodyCore\.[\w$]+\(\)),$/gm)) winGet[x[1]] = x[2];
    const setters = [...glue.matchAll(/^  ([\w$]+): \(v\)=>\{ (?:crState\.)?([\w$]+) = v; \},$/gm)].map(x => [x[1], x[2]]);   // 생성기 상태는 crState.이름 에 대입한다(creator-state.js)
    for(const x of txt.matchAll(/^  ([\w$]+): \(\) ?=> ?([\w$]+),/gm)) retGet.push([m.mod, x[1], x[2]]);   // 키와 모듈 안 이름이 다르면(premiumKnown: ()=>_premiumKnown) 안 이름으로 — 되살린 글에는 그 이름만 있다
    for(const x of txt.matchAll(/^  ([\w$]+): \(v\)=>\{ ([\w$]+) = v; \},/gm)) retSet.push([m.mod, x[1], x[2]]);
    /* 껍데기(IIFE · createX(deps){ … return {…} })를 벗기고 본문만 — 옮긴 선언이 옛 자리처럼 꼭대기에 선다(함수를 돌려 보는 검사용) */
    const h = txt.match(/\nfunction create[\w$]*\(deps\)\{\n/);
    const r = txt.lastIndexOf('\nreturn {');
    let body = (h && r > h.index) ? txt.slice(h.index + h[0].length, r) : txt;
    /* 이름이 다른 값 deps(«key: 딴이름,» — 예 ps1Dither: TwPs1Dither)는 지우지 않고 «const key = 딴이름;» 으로 남긴다 */
    for(const x of glue.matchAll(/^  ([\w$]+): ([\w$]+),$/gm)) if(x[1] !== x[2]) body = body.replace(new RegExp('^const ' + esc(x[1]) + ' = deps\\.' + esc(x[1]) + ';.*$', 'm'), 'const ' + x[1] + ' = ' + x[2] + ';');
    body = body.replace(/^const [\w$]+ = deps\.[\w$]+;.*\n/gm, '').replace(/^const [\w$]+ = deps\.[\w$]+, [\w$]+ = deps\.[\w$]+;.*\n/gm, '');
    if(getters.length) body = body.replace(new RegExp('\\b(' + getters.map(esc).join('|') + ')\\(\\)', 'g'), (all, k) => winGet[k] || k);
    for(const [set, name] of setters) body = replaceCalls(body, set, (arg) => name + ' = ' + arg);
    parts.push([m, i, j, body]);
  }
  /* 만드는 줄(«const mod = (typeof Tw… ({ … });») 자리에 본문을 그대로 끼운다 — 옛 본문 자리 그대로라 부팅 때 바로 읽는 줄도
     옛 차례대로 선언을 본다(뒤에서부터 끼워 앞 자리가 안 흔들리게). 만드는 줄을 못 찾으면 맨 끝에 잇는다. */
  /* 아래층 전역을 짧은 이름으로 받는 줄(«const mhHooks = TwMyHomeHooks;» — 모듈 순환 끊기 8)은 여러 모듈에 같은 글로 있다.
     한 자리에 펼치면 같은 const 가 두 번이 되므로 app.js 차례로 처음 것만 남긴다(뒤 모듈은 부를 때 그 이름을 본다). */
  const aliasSeen = new Set();
  for(const p of parts.slice().sort((a, b) => (a[1] < 0) - (b[1] < 0) || a[1] - b[1])){
    p[3] = p[3].replace(/^const [\w$]+ = (?:Tw[\w$]+|[\w$]+Mod);.*\n/gm, (l) => { const k = l.split(';')[0]; if(aliasSeen.has(k)) return ''; aliasSeen.add(k); return l; });   // 여러 모듈이 같은 값 deps(상태 주인 등)를 받는 줄도 한 번만
  }
  let all = app, tail = [];
  for(const [m, i, j, body] of parts.slice().sort((a, b) => b[1] - a[1])){
    if(i >= 0 && j > i) all = all.slice(0, i) + body + all.slice(j + 4);   // '\n});' 까지
    else tail.push(body);
  }
  if(tail.length) all += '\n' + tail.join('\n');
  /* 값만 내놓는 공용 모듈(만드는 줄이 없다)은 맨 앞에 전역 이름으로 깐다 — 되살린 본문이 그 이름을 읽는다 */
  const pre = VALUE_MODULES.map(v => { const t = readPart(v.file); return t ? 'var ' + v.glob + ' = (function(){ var module = { exports: {} }, window; ' + t + '\n; return module.exports; })();\n' : ''; }).join('');
  /* 캐릭터 코어 빌드 사본 — html 이 app.js 앞에 싣는 라이브러리라(var TwCharCore) 그대로 맨 앞에 깐다. 되살린 본문이 TwCharCore 를 읽는다. */
  const core = ['vendor/char-core/char-core.iife.js', 'app/vendor/char-core/char-core.iife.js'].map(p => { try{ return fs.readFileSync(p, 'utf8'); }catch(_){ return ''; } }).find(Boolean) || '';
  all = (core ? core + '\n' : '') + pre + all;
  for(const [mod, n, inner] of retGet) all = all.replace(new RegExp('\\b' + esc(mod) + '\\.' + esc(n) + '\\(\\)', 'g'), inner);
  for(const [mod, set, name] of retSet) all = replaceCalls(all, mod + '.' + set, (arg) => name + ' = ' + arg);
  for(const m of MODULES) all = all.replace(new RegExp('\\b' + esc(m.mod) + '\\.', 'g'), '');
  return all;
}
/* frame() 의 3D 그리기 조건을 실제로 돌려 본다 — 회사원 숨김 · 데스크톱 · 설정 화면 8가지 조합에서 «그린다 ⇔ 회사원 숨김 아님 ·
   설정 화면이 #scene 을 가리지 않음(desktop && config 아님)» 인가. 조건이 부르는 함수(예: _configHidesScene)는 글에서 꺼내 같이 돌린다.
   code = 주석을 걷은 렌더러 글. 돌려주는 값: { ok, renders(renderer.render(scene,camera) 개수), bad(어긋난 조합) } — 그리기 줄을 못 찾으면 ok 거짓 */
function grabFn(code, name){
  const i = code.search(new RegExp('function ' + esc(name) + '\\s*\\(')); if(i < 0) return '';
  let k = code.indexOf('{', i), d = 0;
  for(; k < code.length; k++){ if(code[k] === '{') d++; else if(code[k] === '}' && --d === 0) return code.slice(i, k + 1); }
  return '';
}
function frameDrawGate(code){
  const renders = (code.match(/renderer\.render\(scene,camera\)/g) || []).length;
  const m = /\n\s*if\((.*)\)\{ ?(?:_gpuTimer\.begin\(\); )?renderer\.render\(scene,camera\);/.exec(code || '');
  if(!m) return { ok: false, renders, bad: '그리기 조건을 못 찾음' };
  const cond = m[1];
  const fns = [...new Set([...cond.matchAll(/([A-Za-z_$][\w$]*)\(/g)].map(x => x[1]))].map(n => grabFn(code, n)).join('\n');
  const bad = [];
  for(const office of [false, true]) for(const desktop of [false, true]) for(const config of [false, true]){
    const doc = { body: { classList: { contains: (c) => (c === 'desktop' && desktop) || (c === 'config' && config) } } };
    let draw;
    try{ draw = !!new Function('document', '_officeHidden', fns + '\nreturn (' + cond + ');')(doc, office); }catch(e){ draw = 'throw'; }
    const want = !office && !(desktop && config);
    if(draw !== want) bad.push('office=' + office + ' desktop=' + desktop + ' config=' + config + ' → ' + draw);
  }
  return { ok: !bad.length, renders, bad: bad.join(' / ') };
}
/* setInterval 하나 안에서 «실행 화면이 아니면 돌아감» 이 needle(진단 줄) 보다 먼저이고 그 타이머가 ms 마다인가 */
function minuteTimerGuard(code, needle, ms){
  const at = code.indexOf(needle); if(at < 0) return false;
  const st = code.lastIndexOf('setInterval(', at); if(st < 0) return false;
  const end = code.indexOf('}, ' + ms + ');', at); if(end < 0) return false;
  const nx = code.indexOf('setInterval(', st + 1);
  if(nx > st && nx < end) return false;   // 사이에 다른 타이머가 끼면 같은 타이머가 아니다
  const guard = code.indexOf("if(!document.body.classList.contains('runmode')) return;", st);
  return guard > st && guard < at;
}
module.exports = { joinRenderer, MODULES, VALUE_MODULES, frameDrawGate, minuteTimerGuard };

if(require.main === module){
  let pass = 0, fail = 0;
  const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
  const app = readPart('app.js');
  if(!app){ console.log('  ? 원본 못 찾음 — app.js'); process.exit(2); }
  const J = joinRenderer(app);
  for(const m of MODULES){
    const txt = readPart(m.file);
    if(!txt){ console.log('  ? 원본 못 찾음 — ' + m.file); process.exit(2); }
    const code = J.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');
    chk(!new RegExp('\\b' + esc(m.mod) + '\\.').test(code), m.file + ' — 부르는 자리의 «' + m.mod + '.» 가 안 남는다(주석 빼고)');
    chk(J.includes(m.sample), m.file + ' — 옛 선언(' + m.sample + '…)이 다시 보인다');
  }
  chk(!/^const [\w$]+ = deps\.[\w$]+;/m.test(J.slice(J.indexOf('\n', app.length - 200))), '되살린 모듈 글에 deps 받는 줄이 없다');
  chk(joinRenderer(undefined) === undefined, 'app.js 가 없으면 건드리지 않는다');
  console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
}
