; SPDX-License-Identifier: MIT
; Copyright (c) 2026 Capybara_sea

; Installer hooks (tauri.conf.json, bundle.windows.nsis.installerHooks).
;
; Auto sync's capture mode is this same exe, running elevated. The installer
; can neither replace the exe under it nor end it, so it waits a moment (an
; update stops auto sync first, and the capture mode takes a moment to exit),
; then stops and says why. The capture mode holds the mutex named below
; while it runs (src/capture/helper.rs). The message follows the installer's
; language. Saved as UTF-8 with a BOM, so NSIS reads the Chinese text right.

; The Chinese pages: Microsoft YaHei UI in place of the language file's
; SimSun, which draws as a bitmap font at 100% scaling, and the app's Chinese
; name in their text. Folders, shortcuts and the uninstall entry keep
; PRODUCTNAME. This file is included before the languages load, which these
; two still take; 2052 is LANG_SIMPCHINESE, not yet defined here.
SetFont /LANG=2052 "Microsoft YaHei UI" 9
LangString ^Name 2052 "星笺"

!macro STARFOLIO_CHECK_SYNC
  !define StarfolioId ${__LINE__}
  StrCpy $R8 0
  starfolio_sync_${StarfolioId}:
    ; SYNCHRONIZE. Denied access means it exists all the same.
    System::Call 'kernel32::OpenMutexW(i 0x00100000, i 0, w "Local\io.github.chenxixianming.starfolio.capture") p .R9 ?e'
    Pop $R7
    ${If} $R9 P<> 0
      System::Call 'kernel32::CloseHandle(p R9)'
      StrCpy $R7 5
    ${EndIf}
    ${If} $R7 = 5
      ${If} $R8 < 10
        IntOp $R8 $R8 + 1
        Sleep 500
        Goto starfolio_sync_${StarfolioId}
      ${EndIf}
      ; 2052: Simplified Chinese, the installer's other language is English.
      ${If} $LANGUAGE = 2052
        MessageBox MB_OK|MB_ICONSTOP "星笺的同步助手还在运行，不能继续。$\n$\n请先在星笺里停止自动同步，或者右键托盘图标选“退出星笺”，然后再运行一次。" /SD IDOK
      ${Else}
        MessageBox MB_OK|MB_ICONSTOP "Starfolio's sync helper is still running, so setup cannot go on.$\n$\nStop auto sync in Starfolio first, or right-click its tray icon and choose 退出星笺 (Quit Starfolio), then run this again." /SD IDOK
      ${EndIf}
      Abort
    ${EndIf}
  !undef StarfolioId
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro STARFOLIO_CHECK_SYNC
!macroend

; A sync helper allowed to start without the elevation prompt left a copy of
; the exe in Program Files and a scheduled task (src/capture/grant.rs). Only
; an elevated process can remove them, so a real uninstall (not an update)
; asks once; a no leaves them, and the app's settings can still remove them.
!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro STARFOLIO_CHECK_SYNC
  ${If} $UpdateMode <> 1
  ${AndIf} ${FileExists} "$PROGRAMFILES64\Starfolio\${BUNDLEID}\*.*"
    ExecShellWait "runas" "$INSTDIR\${MAINBINARYNAME}.exe" "--unauthorize ${BUNDLEID}" SW_HIDE
  ${EndIf}
!macroend

; Starting with Windows (src/startup.rs), unless another copy took it over.
!define STARFOLIO_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define STARFOLIO_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    ReadRegStr $R8 HKCU "${STARFOLIO_RUN_KEY}" "${BUNDLEID}"
    ${If} $R8 == '"$INSTDIR\${MAINBINARYNAME}.exe" --autostart'
    ${OrIf} $R8 == '"$INSTDIR\${MAINBINARYNAME}.exe"'
      DeleteRegValue HKCU "${STARFOLIO_RUN_KEY}" "${BUNDLEID}"
      DeleteRegValue HKCU "${STARFOLIO_APPROVED_KEY}" "${BUNDLEID}"
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend
