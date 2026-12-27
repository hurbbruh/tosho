!addincludedir "${PROJECT_DIR}/node_modules/app-builder-lib/templates/nsis"
!addincludedir "${PROJECT_DIR}/node_modules/app-builder-lib/templates/nsis/include"

!define ART "${PROJECT_DIR}\build\installer"
!define FLASH_WARNING "${PROJECT_DIR}\src\renderer\src\legal\FLASH_WARNING.txt"

!define TOSHO_DIR "${BUILD_RESOURCES_DIR}"
!undef UNINSTALLER_OUT_FILE
!define UNINSTALLER_OUT_FILE "${TOSHO_DIR}\empty-uninstaller.bin"

!ifndef MUI_ICON
  !define MUI_ICON "${TOSHO_DIR}\icon.ico"
!endif
!ifndef MUI_UNICON
  !define MUI_UNICON "${TOSHO_DIR}\icon.ico"
!endif
Icon "${MUI_ICON}"
UninstallIcon "${MUI_UNICON}"

!include "common.nsh"
!include "multiUser.nsh"
!include "allowOnlyOneInstallerInstance.nsh"
!include "nsDialogs.nsh"
!include "WinMessages.nsh"
!include "LogicLib.nsh"

RequestExecutionLevel user
BrandingText " "
ShowInstDetails nevershow
ShowUninstDetails nevershow

LoadLanguageFile "${NSISDIR}\Contrib\Language files\English.nlf"

Var newStartMenuLink
Var oldStartMenuLink
Var newDesktopLink
Var oldDesktopLink
Var oldShortcutName
Var oldMenuDirectory
Var appExe
Var launchLink

Var hDlg
Var hBg
Var hBgBmp
Var hEditPath
Var hEditWarn
Var hErrLabel
Var hProg
Var hBtnInstall
Var hBtnCancel
Var hBtnBrowse
Var hBtnWarn
Var hBtnBack
Var hBtnErrClose
Var hBtnFinish
Var hBtnFolder
Var hTglDesktop
Var hTglDesktopBmp
Var hTglRun
Var hTglRunBmp
Var hTglDelete
Var hTglDeleteBmp
Var hBtnRemove
Var hBtnUnCancel
Var hBtnUnClose
Var hFontUi
Var hFontSmall

Var curScreen
Var frameIndex
Var progBmp
Var childProc
Var childThread
Var childExit
Var desktopShortcut
Var runAfter
Var deleteAppData
Var reportToken
Var errorText
Var unStartTick

!macro WIZARD_CHROME
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 2
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 0
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16) i .R1'
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -20) i .R2'
  System::Call '*(i 0, i 0, i 640, i 420) p .R3'
  System::Call 'user32::AdjustWindowRectEx(p $r3, i $r1, i 0, i $r2)'
  System::Call '*$r3(i .R4, i .R5, i .R6, i .R7)'
  System::Free $r3
  IntOp $r6 $r6 - $r4
  IntOp $r7 $r7 - $r5
  System::Call '*(i 0, i 0, i 0, i 0) p .R3'
  System::Call 'user32::SystemParametersInfoW(i 0x30, i 0, p $r3, i 0)'
  System::Call '*$r3(i .R4, i .R5, i .R8, i .R9)'
  System::Free $r3
  IntOp $r8 $r8 - $r4
  IntOp $r9 $r9 - $r5
  IntOp $r8 $r8 - $r6
  IntOp $r9 $r9 - $r7
  IntOp $r8 $r8 / 2
  IntOp $r9 $r9 / 2
  IntOp $r8 $r8 + $r4
  IntOp $r9 $r9 + $r5
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i $r8, i $r9, i $r6, i $r7, i 0x4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 19, *i 1, i 4)'
!macroend

!macro CREATE_BTN HWND X Y W H FILE
  ${NSD_CreateButton} ${X} ${Y} ${W} ${H} ""
  Pop ${HWND}
  System::Call 'user32::GetWindowLongW(p ${HWND}, i -16) i .r0'
  System::Int64Op $0 | 0x80
  Pop $0
  System::Call 'user32::SetWindowLongW(p ${HWND}, i -16, i $0)'
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\${FILE}", i 0, i 0, i 0, i 0x10) p .R1'
  SendMessage ${HWND} ${BM_SETIMAGE} 0 $r1
!macroend

!macro SET_TOGGLE HWND OLDVAR FILE
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\${FILE}", i 0, i 0, i 0, i 0x10) p .R1'
  SendMessage ${HWND} ${BM_SETIMAGE} 0 $r1
  ${If} ${OLDVAR} != 0
    System::Call 'gdi32::DeleteObject(p ${OLDVAR})'
  ${EndIf}
  StrCpy ${OLDVAR} $r1
!macroend

!macro EXTRACT_INSTALL_ART
  InitPluginsDir
  File /oname=$PLUGINSDIR\bg-setup.bmp "${ART}\bg-setup.bmp"
  File /oname=$PLUGINSDIR\bg-warning.bmp "${ART}\bg-warning.bmp"
  File /oname=$PLUGINSDIR\bg-installing.bmp "${ART}\bg-installing.bmp"
  File /oname=$PLUGINSDIR\bg-error.bmp "${ART}\bg-error.bmp"
  File /oname=$PLUGINSDIR\bg-done.bmp "${ART}\bg-done.bmp"
  File /oname=$PLUGINSDIR\btn-install.bmp "${ART}\btn-install.bmp"
  File /oname=$PLUGINSDIR\btn-finish.bmp "${ART}\btn-finish.bmp"
  File /oname=$PLUGINSDIR\btn-close.bmp "${ART}\btn-close.bmp"
  File /oname=$PLUGINSDIR\btn-cancel.bmp "${ART}\btn-cancel.bmp"
  File /oname=$PLUGINSDIR\btn-back.bmp "${ART}\btn-back.bmp"
  File /oname=$PLUGINSDIR\btn-folder.bmp "${ART}\btn-folder.bmp"
  File /oname=$PLUGINSDIR\btn-browse.bmp "${ART}\btn-browse.bmp"
  File /oname=$PLUGINSDIR\btn-warning.bmp "${ART}\btn-warning.bmp"
  File /oname=$PLUGINSDIR\tgl-desktop-on.bmp "${ART}\tgl-desktop-on.bmp"
  File /oname=$PLUGINSDIR\tgl-desktop-off.bmp "${ART}\tgl-desktop-off.bmp"
  File /oname=$PLUGINSDIR\tgl-run-on.bmp "${ART}\tgl-run-on.bmp"
  File /oname=$PLUGINSDIR\tgl-run-off.bmp "${ART}\tgl-run-off.bmp"
  File /oname=$PLUGINSDIR\prog-00.bmp "${ART}\prog-00.bmp"
  File /oname=$PLUGINSDIR\prog-01.bmp "${ART}\prog-01.bmp"
  File /oname=$PLUGINSDIR\prog-02.bmp "${ART}\prog-02.bmp"
  File /oname=$PLUGINSDIR\prog-03.bmp "${ART}\prog-03.bmp"
  File /oname=$PLUGINSDIR\prog-04.bmp "${ART}\prog-04.bmp"
  File /oname=$PLUGINSDIR\prog-05.bmp "${ART}\prog-05.bmp"
  File /oname=$PLUGINSDIR\prog-06.bmp "${ART}\prog-06.bmp"
  File /oname=$PLUGINSDIR\prog-07.bmp "${ART}\prog-07.bmp"
  File /oname=$PLUGINSDIR\prog-08.bmp "${ART}\prog-08.bmp"
  File /oname=$PLUGINSDIR\prog-09.bmp "${ART}\prog-09.bmp"
  File /oname=$PLUGINSDIR\prog-10.bmp "${ART}\prog-10.bmp"
  File /oname=$PLUGINSDIR\prog-11.bmp "${ART}\prog-11.bmp"
  File /oname=$PLUGINSDIR\prog-12.bmp "${ART}\prog-12.bmp"
  File /oname=$PLUGINSDIR\prog-13.bmp "${ART}\prog-13.bmp"
  File /oname=$PLUGINSDIR\prog-14.bmp "${ART}\prog-14.bmp"
  File /oname=$PLUGINSDIR\prog-15.bmp "${ART}\prog-15.bmp"
  File /oname=$PLUGINSDIR\prog-16.bmp "${ART}\prog-16.bmp"
  File /oname=$PLUGINSDIR\prog-17.bmp "${ART}\prog-17.bmp"
  File /oname=$PLUGINSDIR\flash.txt "${FLASH_WARNING}"
!macroend

!macro EXTRACT_UNINSTALL_ART
  InitPluginsDir
  File /oname=$PLUGINSDIR\bg-uninstall.bmp "${ART}\bg-uninstall.bmp"
  File /oname=$PLUGINSDIR\bg-removing.bmp "${ART}\bg-removing.bmp"
  File /oname=$PLUGINSDIR\bg-removed.bmp "${ART}\bg-removed.bmp"
  File /oname=$PLUGINSDIR\bg-error.bmp "${ART}\bg-error.bmp"
  File /oname=$PLUGINSDIR\btn-remove.bmp "${ART}\btn-remove.bmp"
  File /oname=$PLUGINSDIR\btn-close.bmp "${ART}\btn-close.bmp"
  File /oname=$PLUGINSDIR\btn-cancel.bmp "${ART}\btn-cancel.bmp"
  File /oname=$PLUGINSDIR\tgl-delete-on.bmp "${ART}\tgl-delete-on.bmp"
  File /oname=$PLUGINSDIR\tgl-delete-off.bmp "${ART}\tgl-delete-off.bmp"
  File /oname=$PLUGINSDIR\prog-00.bmp "${ART}\prog-00.bmp"
  File /oname=$PLUGINSDIR\prog-01.bmp "${ART}\prog-01.bmp"
  File /oname=$PLUGINSDIR\prog-02.bmp "${ART}\prog-02.bmp"
  File /oname=$PLUGINSDIR\prog-03.bmp "${ART}\prog-03.bmp"
  File /oname=$PLUGINSDIR\prog-04.bmp "${ART}\prog-04.bmp"
  File /oname=$PLUGINSDIR\prog-05.bmp "${ART}\prog-05.bmp"
  File /oname=$PLUGINSDIR\prog-06.bmp "${ART}\prog-06.bmp"
  File /oname=$PLUGINSDIR\prog-07.bmp "${ART}\prog-07.bmp"
  File /oname=$PLUGINSDIR\prog-08.bmp "${ART}\prog-08.bmp"
  File /oname=$PLUGINSDIR\prog-09.bmp "${ART}\prog-09.bmp"
  File /oname=$PLUGINSDIR\prog-10.bmp "${ART}\prog-10.bmp"
  File /oname=$PLUGINSDIR\prog-11.bmp "${ART}\prog-11.bmp"
  File /oname=$PLUGINSDIR\prog-12.bmp "${ART}\prog-12.bmp"
  File /oname=$PLUGINSDIR\prog-13.bmp "${ART}\prog-13.bmp"
  File /oname=$PLUGINSDIR\prog-14.bmp "${ART}\prog-14.bmp"
  File /oname=$PLUGINSDIR\prog-15.bmp "${ART}\prog-15.bmp"
  File /oname=$PLUGINSDIR\prog-16.bmp "${ART}\prog-16.bmp"
  File /oname=$PLUGINSDIR\prog-17.bmp "${ART}\prog-17.bmp"
!macroend

!macro initMultiUser
  StrCpy $hasPerMachineInstallation "0"
  StrCpy $hasPerUserInstallation "0"
  ReadRegStr $perMachineInstallationFolder HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $perMachineInstallationFolder != ""
    StrCpy $hasPerMachineInstallation "1"
  ${endif}
  ReadRegStr $perUserInstallationFolder HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $perUserInstallationFolder != ""
    StrCpy $hasPerUserInstallation "1"
  ${endif}
  ${GetParameters} $R0
  ${GetOptions} $R0 "/allusers" $R1
  ${IfNot} ${Errors}
    StrCpy $hasPerMachineInstallation "1"
    StrCpy $hasPerUserInstallation "0"
  ${EndIf}
  ${GetOptions} $R0 "/currentuser" $R1
  ${IfNot} ${Errors}
    StrCpy $hasPerMachineInstallation "0"
    StrCpy $hasPerUserInstallation "1"
  ${EndIf}
  !insertmacro setInstallModePerUser
!macroend

!macro customInstall
  ${If} ${isNoDesktopShortcut}
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
    System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
  ${Else}
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
    CreateShortCut "$DESKTOP\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$DESKTOP\${SHORTCUT_NAME}.lnk" "${APP_ID}"
    System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
  ${EndIf}
  ${If} "$newStartMenuLink" != ""
    Delete "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
    System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
  ${EndIf}
  ${If} ${Silent}
    ${StdUtils.GetParameter} $R8 "tosho-done" ""
    ${If} $R8 != ""
      FileOpen $R9 "$TEMP\tosho-done-$R8.txt" w
      FileWrite $R9 "ok"
      FileClose $R9
    ${EndIf}
  ${EndIf}
!macroend

Function .onInit
  !insertmacro check64BitAndSetRegView
  !insertmacro initMultiUser
  ${If} ${Silent}
    SetOutPath $INSTDIR
    Return
  ${EndIf}
  !insertmacro ALLOW_ONLY_ONE_INSTALLER_INSTANCE
  StrCpy $curScreen "setup"
  StrCpy $frameIndex 0
  StrCpy $progBmp 0
  StrCpy $hBgBmp 0
  StrCpy $hTglDesktopBmp 0
  StrCpy $hTglRunBmp 0
  StrCpy $childProc 0
  StrCpy $childThread 0
  StrCpy $desktopShortcut "1"
  StrCpy $runAfter "1"
  StrCpy $deleteAppData "0"
  StrCpy $reportToken ""
  StrCpy $errorText ""
  !insertmacro EXTRACT_INSTALL_ART
FunctionEnd

Function .onGUIInit
  !insertmacro WIZARD_CHROME
FunctionEnd

Page custom MainPageShow MainPageLeave
Page instfiles

Function MainPageLeave
  Abort
FunctionEnd

!macro UI_FONTS
  System::Call 'gdi32::CreateFontW(i -16, i 0, i 0, i 0, i 400, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI") p .R1'
  StrCpy $hFontUi $r1
  System::Call 'gdi32::CreateFontW(i -13, i 0, i 0, i 0, i 400, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI") p .R1'
  StrCpy $hFontSmall $r1
!macroend

Function MainPageShow
  nsDialogs::Create 1018
  Pop $hDlg
  System::Call 'user32::SetWindowPos(p $hDlg, p 0, i 0, i 0, i 640, i 420, i 0x4)'

  ${NSD_CreateBitmap} 0 0 640 420 ""
  Pop $hBg
  SendMessage $hBg ${STM_SETIMAGE} 0 0

  ${NSD_CreateText} 52 240 444 24 ""
  Pop $hEditPath
  System::Call 'user32::SetWindowLongW(p $hEditPath, i -20, i 0)'
  System::Call 'user32::SetWindowPos(p $hEditPath, p 0, i 0, i 0, i 0, i 0, i 0x27)'
  SetCtlColors $hEditPath 0xFBEEF5 0x28111A
  ${NSD_Edit_SetTextLimit} $hEditPath 260

  nsDialogs::CreateControl EDIT 0x50210844 0 52 200 536 124 ""
  Pop $hEditWarn
  SetCtlColors $hEditWarn 0xF4DFE8 0x28111A

  ${NSD_CreateLabel} 52 224 380 18 ""
  Pop $hErrLabel
  SetCtlColors $hErrLabel 0xF4DFE8 0x241019

  ${NSD_CreateBitmap} 40 246 560 8 ""
  Pop $hProg

  !insertmacro CREATE_BTN $hBtnInstall 450 356 150 40 "btn-install.bmp"
  !insertmacro CREATE_BTN $hBtnCancel 336 356 104 40 "btn-cancel.bmp"
  !insertmacro CREATE_BTN $hBtnBrowse 516 232 84 36 "btn-browse.bmp"
  !insertmacro CREATE_BTN $hBtnWarn 40 366 180 20 "btn-warning.bmp"
  !insertmacro CREATE_BTN $hBtnBack 496 356 104 40 "btn-back.bmp"
  !insertmacro CREATE_BTN $hBtnErrClose 450 356 150 40 "btn-close.bmp"
  !insertmacro CREATE_BTN $hBtnFinish 470 356 130 40 "btn-finish.bmp"
  !insertmacro CREATE_BTN $hBtnFolder 338 356 122 40 "btn-folder.bmp"

  ${NSD_CreateButton} 40 290 256 38 ""
  Pop $hTglDesktop
  System::Call 'user32::GetWindowLongW(p $hTglDesktop, i -16) i .r0'
  System::Int64Op $0 | 0x80
  Pop $0
  System::Call 'user32::SetWindowLongW(p $hTglDesktop, i -16, i $0)'
  !insertmacro SET_TOGGLE $hTglDesktop $hTglDesktopBmp "tgl-desktop-on.bmp"

  ${NSD_CreateButton} 40 290 220 38 ""
  Pop $hTglRun
  System::Call 'user32::GetWindowLongW(p $hTglRun, i -16) i .r0'
  System::Int64Op $0 | 0x80
  Pop $0
  System::Call 'user32::SetWindowLongW(p $hTglRun, i -16, i $0)'
  !insertmacro SET_TOGGLE $hTglRun $hTglRunBmp "tgl-run-on.bmp"

  System::Call 'user32::SetWindowPos(p $hBg, p 1, i 0, i 0, i 0, i 0, i 0x13)'

  !insertmacro UI_FONTS
  SendMessage $hEditPath ${WM_SETFONT} $hFontUi 1
  SendMessage $hEditWarn ${WM_SETFONT} $hFontSmall 1
  SendMessage $hErrLabel ${WM_SETFONT} $hFontSmall 1

  StrCpy $R0 ""
  FileOpen $R1 "$PLUGINSDIR\flash.txt" r
  ${Do}
    FileRead $R1 $R2
    ${If} $R2 == ""
      ${ExitDo}
    ${EndIf}
    StrCpy $R0 "$R0$R2$\r$\n"
  ${Loop}
  FileClose $R1
  ${NSD_SetText} $hEditWarn "$R0"

  ${NSD_OnClick} $hBtnInstall OnInstall
  ${NSD_OnClick} $hBtnCancel OnCancel
  ${NSD_OnClick} $hBtnBrowse OnBrowse
  ${NSD_OnClick} $hBtnWarn OnWarn
  ${NSD_OnClick} $hBtnBack OnBack
  ${NSD_OnClick} $hBtnErrClose OnQuit
  ${NSD_OnClick} $hBtnFinish OnFinish
  ${NSD_OnClick} $hBtnFolder OnOpenFolder
  ${NSD_OnClick} $hTglDesktop OnTglDesktop
  ${NSD_OnClick} $hTglRun OnTglRun

  Call SetScreenSetup
  ${NSD_CreateTimer} OnTick 70
  nsDialogs::Show
FunctionEnd

Function SetBg
  Pop $R0
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\$R0", i 0, i 0, i 0, i 0x10) p .R1'
  ${If} $r1 == 0
    Return
  ${EndIf}
  SendMessage $hBg ${STM_SETIMAGE} 0 $r1
  ${If} $hBgBmp != 0
    System::Call 'gdi32::DeleteObject(p $hBgBmp)'
  ${EndIf}
  StrCpy $hBgBmp $r1
FunctionEnd

Function HideAll
  ShowWindow $hEditPath 0
  ShowWindow $hEditWarn 0
  ShowWindow $hErrLabel 0
  ShowWindow $hProg 0
  ShowWindow $hBtnInstall 0
  ShowWindow $hBtnCancel 0
  ShowWindow $hBtnBrowse 0
  ShowWindow $hBtnWarn 0
  ShowWindow $hBtnBack 0
  ShowWindow $hBtnErrClose 0
  ShowWindow $hBtnFinish 0
  ShowWindow $hBtnFolder 0
  ShowWindow $hTglDesktop 0
  ShowWindow $hTglRun 0
FunctionEnd

Function UpdateToggles
  ${If} $desktopShortcut == "1"
    !insertmacro SET_TOGGLE $hTglDesktop $hTglDesktopBmp "tgl-desktop-on.bmp"
  ${Else}
    !insertmacro SET_TOGGLE $hTglDesktop $hTglDesktopBmp "tgl-desktop-off.bmp"
  ${EndIf}
  ${If} $runAfter == "1"
    !insertmacro SET_TOGGLE $hTglRun $hTglRunBmp "tgl-run-on.bmp"
  ${Else}
    !insertmacro SET_TOGGLE $hTglRun $hTglRunBmp "tgl-run-off.bmp"
  ${EndIf}
FunctionEnd

Function ShowFrame
  ${If} $R0 < 10
    StrCpy $R1 "0$R0"
  ${Else}
    StrCpy $R1 "$R0"
  ${EndIf}
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\prog-$R1.bmp", i 0, i 0, i 0, i 0x10) p .R2'
  ${If} $r2 == 0
    Return
  ${EndIf}
  SendMessage $hProg ${STM_SETIMAGE} 0 $r2
  ${If} $progBmp != 0
    System::Call 'gdi32::DeleteObject(p $progBmp)'
  ${EndIf}
  StrCpy $progBmp $r2
FunctionEnd

Function SetScreenSetup
  StrCpy $curScreen "setup"
  Call HideAll
  Push "bg-setup.bmp"
  Call SetBg
  ${NSD_SetText} $hEditPath "$INSTDIR"
  SendMessage $hEditPath ${EM_SETSEL} 0 -1
  Call UpdateToggles
  ShowWindow $hEditPath 1
  ShowWindow $hBtnBrowse 1
  ShowWindow $hBtnInstall 1
  ShowWindow $hBtnCancel 1
  ShowWindow $hBtnWarn 1
  ShowWindow $hTglDesktop 1
  System::Call 'user32::SetFocus(p $hEditPath) p .r0'
FunctionEnd

Function ShowWarning
  StrCpy $curScreen "warning"
  Call HideAll
  Push "bg-warning.bmp"
  Call SetBg
  ShowWindow $hEditWarn 1
  ShowWindow $hBtnBack 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function ShowInstalling
  StrCpy $curScreen "installing"
  Call HideAll
  Push "bg-installing.bmp"
  Call SetBg
  StrCpy $frameIndex 0
  StrCpy $R0 0
  Call ShowFrame
  ShowWindow $hProg 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function ShowDone
  StrCpy $curScreen "done"
  StrCpy $childProc 0
  Call HideAll
  Push "bg-done.bmp"
  Call SetBg
  Call UpdateToggles
  ShowWindow $hTglRun 1
  ShowWindow $hBtnFinish 1
  ShowWindow $hBtnFolder 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function ShowError
  StrCpy $curScreen "error"
  StrCpy $childProc 0
  Call HideAll
  Push "bg-error.bmp"
  Call SetBg
  ${NSD_SetText} $hErrLabel "$errorText"
  ShowWindow $hErrLabel 1
  ShowWindow $hBtnErrClose 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function StartChild
  System::Call '*(i 68, p 0, p 0, p 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 1, s 0, s 0, p 0, p 0, p 0, p 0) p .R5'
  System::Call '*(p 0, p 0, i 0, i 0) p .R6'
  System::Call 'kernel32::CreateProcessW(w "$EXEPATH", w "$R2", p 0, p 0, i 0, i 0x08000000, p 0, p 0, p $r5, p $r6) i .R7'
  StrCpy $childProc 0
  StrCpy $childThread 0
  ${If} $r7 != 0
    System::Call '*$r6(p .R1, p .R2, i .R3, i .R4)'
    StrCpy $childProc $r1
    StrCpy $childThread $r2
    ${If} $childThread != 0
      System::Call 'kernel32::CloseHandle(p $childThread)'
      StrCpy $childThread 0
    ${EndIf}
  ${EndIf}
  System::Free $r5
  System::Free $r6
FunctionEnd

Function TrimPath
  ${Do}
    StrCpy $R1 $R0 1
    ${If} $R1 == " "
    ${OrIf} $R1 == "$\""
      StrCpy $R0 $R0 "" 1
    ${Else}
      ${ExitDo}
    ${EndIf}
  ${Loop}
  ${Do}
    StrLen $R2 $R0
    ${If} $R2 == 0
      ${ExitDo}
    ${EndIf}
    IntOp $R3 $R2 - 1
    StrCpy $R1 $R0 1 $R3
    ${If} $R1 == " "
    ${OrIf} $R1 == "\"
    ${OrIf} $R1 == "$\""
      StrCpy $R0 $R0 $R3
    ${Else}
      ${ExitDo}
    ${EndIf}
  ${Loop}
  StrLen $R2 $R0
  ${If} $R2 == 2
    StrCpy $R1 $R0 1 1
    ${If} $R1 == ":"
      StrCpy $R0 "$R0\Tosho"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function OnTick
  ${If} $curScreen != "installing"
  ${AndIf} $curScreen != "removing"
    Return
  ${EndIf}
  IntOp $frameIndex $frameIndex + 1
  ${If} $frameIndex >= 18
    StrCpy $frameIndex 0
  ${EndIf}
  StrCpy $R0 $frameIndex
  Call ShowFrame

  ${If} $childProc == 0
    Return
  ${EndIf}
  System::Call 'kernel32::WaitForSingleObject(p $childProc, i 0) i .R1'
  ${If} $r1 != 0
    Return
  ${EndIf}

  System::Call '*(i 0) p .R2'
  System::Call 'kernel32::GetExitCodeProcess(p $childProc, p $r2)'
  System::Call '*$r2(i .R3)'
  System::Free $r2
  System::Call 'kernel32::CloseHandle(p $childProc)'
  StrCpy $childProc 0
  StrCpy $childExit $r3

  ${If} $reportToken != ""
  ${AndIf} ${FileExists} "$TEMP\tosho-done-$reportToken.txt"
    Delete "$TEMP\tosho-done-$reportToken.txt"
    Call ShowDone
  ${Else}
    StrCpy $errorText "The installer stopped early (exit code $childExit)."
    Call ShowError
  ${EndIf}
FunctionEnd

Function OnInstall
  ${NSD_GetText} $hEditPath $R0
  Call TrimPath
  ${If} $R0 == ""
    StrCpy $R0 "$LOCALAPPDATA\Programs\${APP_FILENAME}"
  ${EndIf}
  StrCpy $R1 $R0 1
  StrCpy $R2 $R0 1 1
  ${If} $R1 != "\"
  ${AndIf} $R1 != "/"
  ${AndIf} $R2 != ":"
    StrCpy $R0 "$LOCALAPPDATA\Programs\$R0"
  ${EndIf}
  StrCpy $INSTDIR $R0
  System::Call 'kernel32::GetTickCount() i .R1'
  StrCpy $reportToken $r1
  Delete "$TEMP\tosho-done-$reportToken.txt"
  StrCpy $R2 'tosho-setup /S --currentuser --tosho-done=$reportToken'
  ${If} $desktopShortcut == "0"
    StrCpy $R2 '$R2 --no-desktop-shortcut'
  ${EndIf}
  StrCpy $R2 '$R2 /D=$INSTDIR'
  StrCpy $errorText "Could not start the installer."
  Call StartChild
  ${If} $childProc == 0
    Call ShowError
    Return
  ${EndIf}
  Call ShowInstalling
FunctionEnd

!define CLSID_FileOpenDialog "{DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7}"
!define IID_IFileDialog "{42F85136-DB7E-439C-85F1-E4075D135FC8}"
!define IID_IShellItem "{43826D1E-E718-42EE-BC55-A1E261C37BFE}"

Function BrowseForFolder
  Push $R0
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  StrCpy $R1 "error"
  StrCpy $R2 0
  StrCpy $R3 0
  StrCpy $R5 0
  System::Call 'ole32::CoCreateInstance(g "${CLSID_FileOpenDialog}", p 0, i 1, g "${IID_IFileDialog}", *i .R2) i .R1'
  ${If} $R1 == 0
  ${AndIf} $R2 != 0
    System::Call '$R2->9(i 0x60) i .R1'
    System::Call '$R2->17(w "Choose where to install tosho") i .R1'
    System::Call 'shell32::SHCreateItemFromParsingName(w "$R0", p 0, g "${IID_IShellItem}", *i .R3) i .R1'
    ${If} $R1 == 0
    ${AndIf} $R3 != 0
      System::Call '$R2->12(p $R3) i .R1'
      System::Call '$R3->2()'
    ${EndIf}
    System::Call '$R2->3(p $HWNDPARENT) i .R4'
    ${If} $R4 == 0
      System::Call '$R2->20(*i .R3) i .R1'
      ${If} $R1 == 0
      ${AndIf} $R3 != 0
        System::Call '$R3->5(i 0x80058000, *i .R5) i .R1'
        ${If} $R1 == 0
        ${AndIf} $R5 != 0
          StrCpy $R6 ""
          System::Call '*$R5(&w${NSIS_MAX_STRLEN} .R6)'
          System::Call 'ole32::CoTaskMemFree(p $R5)'
          ${If} $R6 != ""
            StrCpy $R1 "$R6"
          ${EndIf}
        ${EndIf}
        System::Call '$R3->2()'
      ${EndIf}
    ${EndIf}
    System::Call '$R2->2()'
  ${EndIf}
  Pop $R6
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R0
FunctionEnd

Function OnBrowse
  ${NSD_GetText} $hEditPath $R0
  Call TrimPath
  Call BrowseForFolder
  ${If} $R1 != "error"
  ${AndIf} $R1 != ""
    StrCpy $R0 $R1
    Call TrimPath
    ${If} $R0 != ""
      ${NSD_SetText} $hEditPath "$R0"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function OnWarn
  Call ShowWarning
FunctionEnd

Function OnBack
  Call SetScreenSetup
FunctionEnd

Function OnCancel
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function OnQuit
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function OnFinish
  ${If} $runAfter == "1"
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ${EndIf}
  ${EndIf}
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function OnOpenFolder
  ${If} ${FileExists} "$INSTDIR\*.*"
    ExecShell "open" "$INSTDIR"
  ${EndIf}
FunctionEnd

Function OnTglDesktop
  ${If} $desktopShortcut == "1"
    StrCpy $desktopShortcut "0"
  ${Else}
    StrCpy $desktopShortcut "1"
  ${EndIf}
  Call UpdateToggles
FunctionEnd

Function OnTglRun
  ${If} $runAfter == "1"
    StrCpy $runAfter "0"
  ${Else}
    StrCpy $runAfter "1"
  ${EndIf}
  Call UpdateToggles
FunctionEnd

!include "installUtil.nsh"

Section "install"
  !include "installSection.nsh"
  WriteUninstaller "$INSTDIR\${UNINSTALL_FILENAME}"
SectionEnd

!macro customUnInit
  SetOutPath $TEMP
  StrCpy $curScreen ""
  StrCpy $frameIndex 0
  StrCpy $progBmp 0
  StrCpy $hBgBmp 0
  StrCpy $hTglDeleteBmp 0
  StrCpy $childProc 0
  StrCpy $childThread 0
  StrCpy $childExit 0
  StrCpy $deleteAppData "0"
  StrCpy $errorText ""
  ${IfNot} ${Silent}
    !insertmacro EXTRACT_UNINSTALL_ART
  ${EndIf}
!macroend

!include "${TOSHO_DIR}\nsis\uninstaller.nsh"

Function un.onGUIInit
  !insertmacro WIZARD_CHROME
FunctionEnd

UninstPage custom un.MainShow un.MainLeave
UninstPage instfiles

Function un.MainLeave
  Abort
FunctionEnd

Function un.SetBg
  Pop $R0
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\$R0", i 0, i 0, i 0, i 0x10) p .R1'
  ${If} $r1 == 0
    Return
  ${EndIf}
  SendMessage $hBg ${STM_SETIMAGE} 0 $r1
  ${If} $hBgBmp != 0
    System::Call 'gdi32::DeleteObject(p $hBgBmp)'
  ${EndIf}
  StrCpy $hBgBmp $r1
FunctionEnd

Function un.HideAll
  ShowWindow $hBtnRemove 0
  ShowWindow $hBtnUnCancel 0
  ShowWindow $hBtnUnClose 0
  ShowWindow $hTglDelete 0
  ShowWindow $hErrLabel 0
  ShowWindow $hProg 0
FunctionEnd

Function un.UpdateToggle
  ${If} $deleteAppData == "1"
    !insertmacro SET_TOGGLE $hTglDelete $hTglDeleteBmp "tgl-delete-on.bmp"
  ${Else}
    !insertmacro SET_TOGGLE $hTglDelete $hTglDeleteBmp "tgl-delete-off.bmp"
  ${EndIf}
FunctionEnd

Function un.ShowFrame
  ${If} $R0 < 10
    StrCpy $R1 "0$R0"
  ${Else}
    StrCpy $R1 "$R0"
  ${EndIf}
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\prog-$R1.bmp", i 0, i 0, i 0, i 0x10) p .R2'
  ${If} $r2 == 0
    Return
  ${EndIf}
  SendMessage $hProg ${STM_SETIMAGE} 0 $r2
  ${If} $progBmp != 0
    System::Call 'gdi32::DeleteObject(p $progBmp)'
  ${EndIf}
  StrCpy $progBmp $r2
FunctionEnd

Function un.ShowConfirm
  StrCpy $curScreen "uninstall"
  Call un.HideAll
  Push "bg-uninstall.bmp"
  Call un.SetBg
  Call un.UpdateToggle
  ShowWindow $hTglDelete 1
  ShowWindow $hBtnRemove 1
  ShowWindow $hBtnUnCancel 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function un.ShowRemoving
  StrCpy $curScreen "removing"
  Call un.HideAll
  Push "bg-removing.bmp"
  Call un.SetBg
  StrCpy $frameIndex 0
  StrCpy $R0 0
  Call un.ShowFrame
  ShowWindow $hProg 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function un.ShowRemoved
  StrCpy $curScreen "removed"
  StrCpy $childProc 0
  Call un.HideAll
  Push "bg-removed.bmp"
  Call un.SetBg
  ShowWindow $hBtnUnClose 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function un.ShowError
  StrCpy $curScreen "unerror"
  StrCpy $childProc 0
  Call un.HideAll
  Push "bg-error.bmp"
  Call un.SetBg
  ${NSD_SetText} $hErrLabel "$errorText"
  ShowWindow $hErrLabel 1
  ShowWindow $hBtnUnClose 1
  System::Call 'user32::SetFocus(p $hBg) p .r0'
FunctionEnd

Function un.MainShow
  nsDialogs::Create 1018
  Pop $hDlg
  System::Call 'user32::SetWindowPos(p $hDlg, p 0, i 0, i 0, i 640, i 420, i 0x4)'

  ${NSD_CreateBitmap} 0 0 640 420 ""
  Pop $hBg
  SendMessage $hBg ${STM_SETIMAGE} 0 0

  ${NSD_CreateLabel} 52 224 380 18 ""
  Pop $hErrLabel
  SetCtlColors $hErrLabel 0xF4DFE8 0x241019

  ${NSD_CreateBitmap} 40 246 560 8 ""
  Pop $hProg

  !insertmacro CREATE_BTN $hBtnRemove 434 356 166 40 "btn-remove.bmp"
  !insertmacro CREATE_BTN $hBtnUnCancel 320 356 104 40 "btn-cancel.bmp"
  !insertmacro CREATE_BTN $hBtnUnClose 450 356 150 40 "btn-close.bmp"

  ${NSD_CreateButton} 40 290 320 38 ""
  Pop $hTglDelete
  System::Call 'user32::GetWindowLongW(p $hTglDelete, i -16) i .r0'
  System::Int64Op $0 | 0x80
  Pop $0
  System::Call 'user32::SetWindowLongW(p $hTglDelete, i -16, i $0)'
  !insertmacro SET_TOGGLE $hTglDelete $hTglDeleteBmp "tgl-delete-off.bmp"

  System::Call 'user32::SetWindowPos(p $hBg, p 1, i 0, i 0, i 0, i 0, i 0x13)'

  !insertmacro UI_FONTS
  SendMessage $hErrLabel ${WM_SETFONT} $hFontSmall 1

  ${NSD_OnClick} $hBtnRemove un.OnRemove
  ${NSD_OnClick} $hBtnUnCancel un.OnCancel
  ${NSD_OnClick} $hBtnUnClose un.OnClose
  ${NSD_OnClick} $hTglDelete un.OnTglDelete

  Call un.ShowConfirm
  ${NSD_CreateTimer} un.OnTick 70
  nsDialogs::Show
FunctionEnd

Function un.StartChild
  System::Call '*(i 68, p 0, p 0, p 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 1, s 0, s 0, p 0, p 0, p 0, p 0) p .R5'
  System::Call '*(p 0, p 0, i 0, i 0) p .R6'
  System::Call 'kernel32::CreateProcessW(w "$INSTDIR\${UNINSTALL_FILENAME}", w "$R2", p 0, p 0, i 0, i 0x08000000, p 0, p 0, p $r5, p $r6) i .R7'
  StrCpy $childProc 0
  StrCpy $childThread 0
  ${If} $r7 != 0
    System::Call '*$r6(p .R1, p .R2, i .R3, i .R4)'
    StrCpy $childProc $r1
    StrCpy $childThread $r2
    ${If} $childThread != 0
      System::Call 'kernel32::CloseHandle(p $childThread)'
      StrCpy $childThread 0
    ${EndIf}
  ${EndIf}
  System::Free $r5
  System::Free $r6
FunctionEnd

Function un.OnRemove
  StrCpy $R2 'tosho-uninstall /S /currentuser'
  ${If} $deleteAppData == "1"
    StrCpy $R2 '$R2 --delete-app-data'
  ${EndIf}
  StrCpy $errorText "Could not start the uninstaller."
  Call un.StartChild
  ${If} $childProc == 0
    Call un.ShowError
    Return
  ${EndIf}
  StrCpy $childExit 0
  System::Call 'kernel32::GetTickCount() i .R1'
  StrCpy $unStartTick $r1
  Call un.ShowRemoving
FunctionEnd

Function un.OnTglDelete
  ${If} $deleteAppData == "1"
    StrCpy $deleteAppData "0"
  ${Else}
    StrCpy $deleteAppData "1"
  ${EndIf}
  Call un.UpdateToggle
FunctionEnd

Function un.OnCancel
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function un.OnClose
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function un.OnTick
  ${If} $curScreen != "removing"
    Return
  ${EndIf}
  IntOp $frameIndex $frameIndex + 1
  ${If} $frameIndex >= 18
    StrCpy $frameIndex 0
  ${EndIf}
  StrCpy $R0 $frameIndex
  Call un.ShowFrame

  ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    Call un.ShowRemoved
    Return
  ${EndIf}

  ${If} $childProc != 0
    System::Call 'kernel32::WaitForSingleObject(p $childProc, i 0) i .R1'
    ${If} $r1 != 0
      System::Call '*(i 0) p .R2'
      System::Call 'kernel32::GetExitCodeProcess(p $childProc, p $r2)'
      System::Call '*$r2(i .R3)'
      System::Free $r2
      System::Call 'kernel32::CloseHandle(p $childProc)'
      StrCpy $childProc 0
      StrCpy $childExit $r3
    ${EndIf}
  ${EndIf}
  ${If} $childProc == 0
    System::Call 'kernel32::GetTickCount() i .R4'
    IntOp $R5 $r4 - $unStartTick
    ${If} $R5 > 60000
      ${If} $childExit == 0
        StrCpy $errorText "This is taking longer than expected."
      ${Else}
        StrCpy $errorText "The uninstaller stopped early (exit code $childExit)."
      ${EndIf}
      Call un.ShowError
    ${EndIf}
  ${EndIf}
FunctionEnd
