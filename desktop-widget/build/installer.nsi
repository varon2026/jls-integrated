; JLS 레벨테스트 위젯 설치 파일 (2026-12-22)
; electron-builder 의 기본 설치 파일은 만들 때 wine(윈도우 흉내 프로그램)이 필요한데 작업 서버에서 wine 이 안 돌아서,
; 같은 NSIS 로 직접 만든다. 관리자 권한 없이 내 계정 폴더(AppData\Local\Programs)에 깔고, 바탕화면·시작 메뉴 바로가기를 만든다.
; '컴퓨터 켜면 자동 실행'은 프로그램이 처음 켜질 때 스스로 켠다(main.js 의 setLoginItemSettings).
Unicode true
!include "MUI2.nsh"
!define APPNAME "JLS 레벨테스트 위젯"
!define EXE "JLSWidget.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\JLSLevelTestWidget"
Name "${APPNAME}"
OutFile "..\dist\JLS-Widget-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\JLSLevelTestWidget"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "지금 위젯 켜기"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

Section "install"
  nsExec::Exec 'taskkill /f /im "${EXE}"'
  Sleep 500
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*"
  File "..\icon.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${REGKEY}" "Publisher" "JLS"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
SectionEnd

Section "uninstall"
  nsExec::Exec 'taskkill /f /im "${EXE}"'
  Sleep 500
  ; 자동 실행 등록도 지운다(Electron 이 앱 이름으로 넣은 값)
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "kr.jls.leveltest-widget"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APPNAME}"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${REGKEY}"
SectionEnd
