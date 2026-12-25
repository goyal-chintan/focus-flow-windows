import path from 'node:path';
import {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  nativeImage,
  screen,
  Tray,
} from 'electron';
import { FocusDatabase } from './db/database';
import { HostsBlockerService } from './services/platform/hostsBlocker';
import { AppBlockerService } from './services/platform/appBlocker';
import { ActiveWindowTracker } from './services/platform/activeWindowTracker';
import { ScreenShareGuard } from './services/platform/screenShareGuard';
import { FocusAssistService } from './services/platform/focusAssist';
import { StartupService } from './services/platform/startupService';
import { CalendarSyncService } from './services/sync/calendarSync';
import { TimerController } from './services/timerController';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { formatClock } from '../shared/engines/timerEngine';
import type { LiveTimerSnapshot } from '../shared/models';

const isWin = process.platform === 'win32';
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

let tray: Tray | null = null;
let popoverWindow: BrowserWindow | null = null;
let companionWindow: BrowserWindow | null = null;
let db: FocusDatabase;
let timer: TimerController;
let hostsBlocker: HostsBlockerService;

function getPreloadPath(): string {
  return path.join(__dirname, '../preload/index.js');
}

function getResourcePath(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'resources', ...segments);
  }
  return path.join(__dirname, '../../resources', ...segments);
}

function loadRendererRoute(win: BrowserWindow, mode: 'popover' | 'companion', tab?: string): void {
  const query = new URLSearchParams({ mode });
  if (tab) query.set('tab', tab);
  if (devServerUrl) {
    void win.loadURL(`${devServerUrl}?${query.toString()}`);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/index.html'), {
      query: Object.fromEntries(query.entries()),
    });
  }
}

function positionPopover(): void {
  if (!popoverWindow || !tray) return;
  const trayBounds = tray.getBounds();
  const winBounds = popoverWindow.getBounds();
  const display = screen.getDisplayNearestPoint({
    x: trayBounds.x || screen.getPrimaryDisplay().workArea.width / 2,
    y: trayBounds.y || 0,
  });
  const workArea = display.workArea;

  let x = Math.round(trayBounds.x + trayBounds.width / 2 - winBounds.width / 2);
  let y = isWin
    ? Math.round(trayBounds.y - winBounds.height - 10)
    : Math.round(trayBounds.y + trayBounds.height + 6);

  if (y < workArea.y) y = Math.round(trayBounds.y + trayBounds.height + 8);
  if (y + winBounds.height > workArea.y + workArea.height) {
    y = workArea.y + workArea.height - winBounds.height - 8;
  }
  x = Math.max(workArea.x + 8, Math.min(x, workArea.x + workArea.width - winBounds.width - 8));
  popoverWindow.setPosition(x, y, false);
}

function createPopoverWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 380,
    height: 580,
    show: false,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: !isWin,
    backgroundColor: isWin ? '#0c1018' : '#00000000',
    ...(isWin ? { backgroundMaterial: 'mica' as const } : {}),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadRendererRoute(win, 'popover');

  win.on('blur', () => {
    if (win.isVisible() && !win.webContents.isDevToolsOpened()) {
      win.hide();
    }
  });

  win.on('closed', () => {
    popoverWindow = null;
  });

  return win;
}

function createCompanionWindow(initialTab = 'today'): BrowserWindow {
  const win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    show: false,
    title: 'FocusFlow',
    titleBarStyle: isWin ? 'hidden' : 'hiddenInset',
    ...(isWin
      ? {
          titleBarOverlay: {
            color: '#0b0f17',
            symbolColor: '#e2e8f0',
            height: 36,
          },
          backgroundMaterial: 'mica' as const,
        }
      : {}),
    backgroundColor: '#0b0f17',
    icon: getResourcePath('tray-icon.png'),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadRendererRoute(win, 'companion', initialTab);

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  win.on('closed', () => {
    companionWindow = null;
  });

  return win;
}

function openCompanionWindow(tab?: string): void {
  if (popoverWindow?.isVisible()) popoverWindow.hide();
  if (companionWindow) {
    if (companionWindow.isMinimized()) companionWindow.restore();
    companionWindow.show();
    companionWindow.focus();
    if (tab) companionWindow.webContents.send('nav:tab', tab);
    return;
  }
  companionWindow = createCompanionWindow(tab || 'today');
}

function togglePopover(): void {
  if (!popoverWindow) {
    popoverWindow = createPopoverWindow();
  }
  if (popoverWindow.isVisible()) {
    popoverWindow.hide();
  } else {
    positionPopover();
    popoverWindow.show();
    popoverWindow.focus();
  }
}

function broadcast(channel: string, payload?: unknown): void {
  if (popoverWindow && !popoverWindow.isDestroyed()) {
    popoverWindow.webContents.send(channel, payload);
  }
  if (companionWindow && !companionWindow.isDestroyed()) {
    companionWindow.webContents.send(channel, payload);
  }
}

function updateTrayTooltip(snapshot: LiveTimerSnapshot): void {
  if (!tray) return;
  if (snapshot.state === 'focusing') {
    tray.setToolTip(`FocusFlow — Focusing (${formatClock(snapshot.remainingSeconds)} left)`);
  } else if (snapshot.state === 'paused') {
    tray.setToolTip(`FocusFlow — Paused (${formatClock(snapshot.remainingSeconds)} left)`);
  } else if (snapshot.state === 'break') {
    tray.setToolTip(`FocusFlow — Break (${formatClock(snapshot.remainingSeconds)} left)`);
  } else if (snapshot.state === 'overtime') {
    tray.setToolTip(`FocusFlow — Overtime (+${formatClock(snapshot.overtimeSeconds)})`);
  } else {
    tray.setToolTip('FocusFlow — Ready to focus');
  }
}

function createTray(): void {
  const iconPath = getResourcePath(isWin ? 'tray-icon.png' : 'tray-icon-16.png');
  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip('FocusFlow — Ready to focus');

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open FocusFlow Timer', click: () => togglePopover() },
    { label: 'Open Companion Dashboard', click: () => openCompanionWindow('today') },
    { type: 'separator' },
    { label: 'Goals & Daily Tasks', click: () => openCompanionWindow('goals') },
    { label: 'Insights & Coach', click: () => openCompanionWindow('insights') },
    { label: 'Settings', click: () => openCompanionWindow('settings') },
    { type: 'separator' },
    {
      label: 'Emergency Unblock All Sites',
      click: () => void timer.emergencyUnblock(),
    },
    { type: 'separator' },
    { label: 'Quit FocusFlow', click: () => app.quit() },
  ]);

  tray.on('click', () => togglePopover());
  tray.on('right-click', () => tray?.popUpContextMenu(contextMenu));
}

async function bootstrap(): Promise<void> {
  const userDataDir = app.getPath('userData');
  db = new FocusDatabase(path.join(userDataDir, 'focusflow.db'));
  await db.init();

  hostsBlocker = new HostsBlockerService(userDataDir);
  await hostsBlocker.recoverStaleBlockIfNeeded();

  const appBlocker = new AppBlockerService();
  const windowTracker = new ActiveWindowTracker();
  const screenShareGuard = new ScreenShareGuard();
  const focusAssist = new FocusAssistService();
  const startup = new StartupService();
  const calendarSync = new CalendarSyncService(userDataDir);

  timer = new TimerController(
    db,
    hostsBlocker,
    appBlocker,
    windowTracker,
    screenShareGuard,
    focusAssist,
    calendarSync
  );

  timer.setCallbacks({
    onTick: (snapshot) => {
      updateTrayTooltip(snapshot);
      broadcast('timer:tick', snapshot);
    },
    onComplete: (session) => {
      broadcast('session:complete', session);
      openCompanionWindow('today');
    },
    onDataChanged: () => broadcast('data:changed'),
  });

  registerIpcHandlers({
    db,
    timer,
    hostsBlocker,
    windowTracker,
    startup,
    focusAssist,
    calendarSync,
    openCompanionWindow,
    togglePopover,
    hidePopover: () => popoverWindow?.hide(),
    broadcastDataChanged: () => broadcast('data:changed'),
  });

  createTray();
  popoverWindow = createPopoverWindow();
  timer.startLoops();

  // Register global hotkey (Ctrl+Shift+F on Windows, Cmd+Shift+F on macOS)
  try {
    globalShortcut.register('CommandOrControl+Shift+F', () => togglePopover());
  } catch {
    // non-fatal
  }

  const startHidden = process.argv.includes('--hidden');
  if (!startHidden) {
    openCompanionWindow('today');
  }
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => openCompanionWindow('today'));

  app.whenReady().then(() => {
    app.setAppUserModelId('com.focusflow.windows');
    void bootstrap();
  });

  app.on('before-quit', async () => {
    globalShortcut.unregisterAll();
    timer?.stopLoops();
    await hostsBlocker?.clearBlock();
  });

  app.on('window-all-closed', () => {
    // Keep FocusFlow running in the Windows system tray.
  });
}
