Unicode true
!include "MUI2.nsh"
!include "x64.nsh"

Name "Solin POS"
OutFile "/home/antigravity/solin-pos/dist/Solin-POS-Setup.exe"
InstallDir "$LOCALAPPDATA\SolinPOS"
InstallDirRegKey HKCU "Software\SolinPOS" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ICON "/home/antigravity/solin-pos/desktop/solin.ico"
!define MUI_UNICON "/home/antigravity/solin-pos/desktop/solin.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Solin.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить Solin сейчас"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"

Section "Solin POS" SecMain
  SetOutPath "$INSTDIR"

  ; Install architecture-appropriate native Windows GUI executable
  ${If} ${RunningX64}
    File "/oname=Solin.exe" "/home/antigravity/solin-pos/dist/Solin-POS-Windows-x64.exe"
  ${Else}
    File "/oname=Solin.exe" "/home/antigravity/solin-pos/dist/Solin-POS-Windows-x86.exe"
  ${EndIf}

  File "/home/antigravity/solin-pos/desktop/solin.ico"

  ; Save install location & Add/Remove Programs metadata
  WriteRegStr HKCU "Software\SolinPOS" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS" "DisplayName" "Solin POS"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS" "DisplayIcon" "$INSTDIR\solin.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS" "Publisher" "Solin"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Desktop & Start Menu shortcuts
  CreateShortcut "$DESKTOP\Solin.lnk" "$INSTDIR\Solin.exe" "" "$INSTDIR\solin.ico" 0
  CreateDirectory "$SMPROGRAMS\Solin"
  CreateShortcut "$SMPROGRAMS\Solin\Solin.lnk" "$INSTDIR\Solin.exe" "" "$INSTDIR\solin.ico" 0
  CreateShortcut "$SMPROGRAMS\Solin\Удалить Solin.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\solin.ico" 0
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Solin.lnk"
  Delete "$SMPROGRAMS\Solin\Solin.lnk"
  Delete "$SMPROGRAMS\Solin\Удалить Solin.lnk"
  RMDir "$SMPROGRAMS\Solin"

  Delete "$INSTDIR\Solin.exe"
  Delete "$INSTDIR\solin.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SolinPOS"
  DeleteRegKey HKCU "Software\SolinPOS"
SectionEnd
