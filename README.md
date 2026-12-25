# FocusFlow for Windows

FocusFlow for Windows is a native-feeling companion desktop app bringing the full **FocusFlow** workflow from macOS to **Windows 10 & Windows 11**.

Built with **Electron + React 19 + TypeScript + Tailwind CSS v4 + Recharts + SQLite (`sql.js`)**, featuring Windows 11 Mica translucency, system tray popover timer, on-device Personal Focus Coach, Guardian intelligence, website/app blocking, Google & Microsoft Outlook Calendar sync, and automated `.exe` (NSIS) / `.msi` installer builds via GitHub Actions.

## Features

- **System Tray Popover + Companion Window**: Compact timer ring in the Windows taskbar tray (`Ctrl + Shift + F`) paired with a full dashboard (Today, Goals, Calendar, Week, Insights, Projects, Settings).
- **Obsidian Glass & Light Mode**: Adaptive dark/light tokens matching FocusFlow's design language with Windows 11 Mica backdrop and custom draggable titlebar.
- **SQLite Persistence (Local-First)**: All sessions, projects, goals, key results, counted daily tasks, planned blocks, usage records, and coach interventions are stored locally at `%APPDATA%\FocusFlow\focusflow.db` with atomic writes.
- **Windows OS Integrations**:
  - **Website Blocking**: Safely manages `C:\Windows\System32\drivers\etc\hosts` inside `# >>> FocusFlow Block >>>` markers with PowerShell UAC elevation and crash-recovery cleanup.
  - **App Blocking**: Monitors and closes distracting Windows apps (`tasklist` / `taskkill`) during focus sessions while protecting system processes.
  - **Active Window & Browser Domain Tracking**: Win32 `GetForegroundWindow` + UI Automation URL bar reading for Chrome, Edge, Brave, Firefox, Opera, Vivaldi, and Arc.
  - **Screen-Share Suppression**: Uses `SHQueryUserNotificationState` + OBS/Zoom/Teams detection to stay quiet during calls and presentations.
  - **Focus Assist & Toast Notifications**: Native Windows toast alerts and best-effort toast muting during focus blocks.
  - **Launch at Login**: Quiet system-tray startup on Windows sign-in.
- **Calendar & Reminders Sync**:
  - **Google Calendar & Tasks** (OAuth2 PKCE)
  - **Microsoft Outlook / Graph API** (OAuth2 PKCE)
  - **Local `.ics` Export** for offline/universal calendar import.
- **Permission Health Panel**: Truthful readiness diagnostics in Settings with one-click recovery actions.

## Development

```bash
npm install
npm run typecheck
npm test
npm run dev:electron
```

## Build Windows Installers (.exe / .msi)

On Windows:

```bash
npm run package:win
```

Automated CI/CD is configured in `.github/workflows/build-windows.yml` to typecheck, test, build, and package both **NSIS (`.exe`)** and **MSI (`.msi`)** installers on `windows-latest` runners for every push, PR, and `v*` release tag.
