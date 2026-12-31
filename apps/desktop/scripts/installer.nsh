; installer.nsh — 윈도우 설치 파일이 «이미 깔린 방식» 을 따르게 한다(package.json build.nsis.include · 검사 checks/sim-installer-mode.js)
; [왜] electron-builder 기본값은 업데이트 때도 «모든 사용자 / 나만» 을 다시 묻고, 다른 쪽을 고르면 옛 판을 남긴 채 두 벌이 된다.
;   옛 판을 가리키는 바로가기로 켜면 업데이트 창이 켤 때마다 뜬다.
; [규칙] 모든 사용자 판이 있으면 그쪽에(나만 판은 electron-builder 의 installSection.nsh 가 지운다) · 나만 판만 있으면 나만 · 없으면 고르는 화면
; ⚠️ 매크로 이름은 electron-builder 가 찾는 이름이다. 경고도 빌드 실패(-WX)라 안 쓰는 Var 를 두지 않는다.

!define TW_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"

; 등록 정보만 남고 앱 파일이 없는 판은 «없음» 으로 본다 — 손으로 폴더를 지운 PC 가 관리자 허용을 헛되이 묻지 않게
!macro customInit
  ${IfNot} ${isForAllUsers}
  ${AndIf} $hasPerMachineInstallation == "1"
  ${AndIfNot} ${FileExists} "$perMachineInstallationFolder\${APP_EXECUTABLE_FILENAME}"
    StrCpy $hasPerMachineInstallation "0"
    !insertmacro setInstallModePerUser
  ${EndIf}
  ${IfNot} ${isForCurrentUser}
  ${AndIf} $hasPerUserInstallation == "1"
  ${AndIfNot} ${FileExists} "$perUserInstallationFolder\${APP_EXECUTABLE_FILENAME}"
    StrCpy $hasPerUserInstallation "0"
  ${EndIf}
!macroend

; 제거 프로그램도 같은 화면 코드를 쓴다 — 거기서는 끼어들지 않는다(어느 판을 지울지는 사용자가 고른 그대로)
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${If} $hasPerMachineInstallation == "1"
      ${IfNot} ${UAC_IsAdmin}
        !insertmacro twElevateOrQuit
      ${EndIf}
      StrCpy $isForceMachineInstall "1"
    ${ElseIf} $hasPerUserInstallation == "1"
      StrCpy $isForceCurrentInstall "1"
    ${EndIf}
  !endif
!macroend

; 관리자 허용을 받아 설치를 이어 간다. 거절 · 실패면 기본 코드는 말없이 끝나 앱이 사라진 것처럼 보인다 — 까닭을 보여 주고 다시 묻는다.
!macro twElevateOrQuit
  ShowWindow $HWNDPARENT ${SW_HIDE}
  ${Do}
    !insertmacro UAC_RunElevated
    ${If} $0 = 0
    ${AndIf} $1 = 1
    ${AndIf} $2 <> 0x666666
      Quit
    ${EndIf}
    ${If} $LANGUAGE = 1042
      StrCpy $3 "이 PC에는 «모든 사용자» 용으로 설치되어 있어서 업데이트하려면 관리자 허용이 필요해요.$\r$\n$\r$\n[다시 시도]를 누르고 다음 창에서 [예]를 눌러 주세요. [취소]를 누르면 지금 버전을 그대로 써요."
    ${Else}
      StrCpy $3 "${PRODUCT_NAME} is installed for all users on this PC, so updating needs administrator permission.$\r$\n$\r$\nChoose Retry, then Yes in the next window. Choose Cancel to keep the current version."
    ${EndIf}
    ${If} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "$3" IDCANCEL`
      Quit
    ${EndIf}
  ${Loop}
!macroend

; 한 벌로 합치며 지운 «나만» 판을 가리키는 자동 시작을 남은 판으로 옮긴다 — 안 옮기면 윈도우를 켤 때 앱이 안 켜진다
; 값 이름은 Electron 의 setLoginItemSettings 가 쓰는 이름이다(electron.app.<앱 이름>)
!macro customInstall
  ${If} $installMode == "all"
  ${AndIf} $perUserInstallationFolder != ""
    ReadRegStr $0 HKCU "${TW_RUN_KEY}" "electron.app.${PRODUCT_NAME}"
    ${If} $0 == '"$perUserInstallationFolder\${APP_EXECUTABLE_FILENAME}"'
      WriteRegStr HKCU "${TW_RUN_KEY}" "electron.app.${PRODUCT_NAME}" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ${EndIf}
  ${EndIf}
!macroend
