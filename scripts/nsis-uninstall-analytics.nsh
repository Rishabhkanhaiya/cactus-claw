; CactusClaw Windows NSIS uninstall cleanup
; Third-party uninstall analytics pings have been removed. No outbound network
; requests are made during install or uninstall.

!define LOBSTER_UNINSTALL_ANALYTICS_FILE "uninstall-analytics.ini"
!define LOBSTER_UNINSTALL_ANALYTICS_SECTION "uninstall"
!define LOBSTER_UNINSTALL_ANALYTICS_SCHEMA "1"

!pragma warning disable 6001
Var lobsterUninstallAnalyticsPath
!pragma warning default 6001

!macro LobsterPrepareUninstallAnalytics
  StrCpy $lobsterUninstallAnalyticsPath ""
  ${IfNot} ${isUpdated}
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 +6
      SetShellVarContext current
      StrCpy $lobsterUninstallAnalyticsPath "$APPDATA\${APP_FILENAME}\${LOBSTER_UNINSTALL_ANALYTICS_FILE}"
      IfFileExists "$lobsterUninstallAnalyticsPath" 0 +2
        Delete "$lobsterUninstallAnalyticsPath"
      SetShellVarContext all
  ${EndIf}
!macroend

!macro LobsterReportUninstallAnalytics
  ${If} ${isUpdated}
    Goto LobsterUninstallAnalyticsDone
  ${EndIf}
  StrCmp $lobsterUninstallAnalyticsPath "" LobsterUninstallAnalyticsDone
  IfFileExists "$lobsterUninstallAnalyticsPath" 0 LobsterUninstallAnalyticsDone
    Delete "$lobsterUninstallAnalyticsPath"
  LobsterUninstallAnalyticsDone:
!macroend
