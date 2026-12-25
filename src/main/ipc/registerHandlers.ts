import fs from 'node:fs';
import { app, dialog, ipcMain } from 'electron';
import crypto from 'node:crypto';
import type { AppBootstrapPayload, AppSettings, FocusSession } from '../../shared/models';
import { generateICS } from '../../shared/engines/ics';
import { formatDayKey } from '../../shared/engines/timerEngine';
import type { FocusDatabase } from '../db/database';
import type { TimerController } from '../services/timerController';
import type { HostsBlockerService } from '../services/platform/hostsBlocker';
import type { ActiveWindowTracker } from '../services/platform/activeWindowTracker';
import type { StartupService } from '../services/platform/startupService';
import type { FocusAssistService } from '../services/platform/focusAssist';
import type { CalendarSyncService } from '../services/sync/calendarSync';
import { buildPermissionHealth } from '../services/platform/permissionHealth';

export interface HandlerContext {
  db: FocusDatabase;
  timer: TimerController;
  hostsBlocker: HostsBlockerService;
  windowTracker: ActiveWindowTracker;
  startup: StartupService;
  focusAssist: FocusAssistService;
  calendarSync: CalendarSyncService;
  openCompanionWindow: (tab?: string) => void;
  togglePopover: () => void;
  hidePopover: () => void;
  broadcastDataChanged: () => void;
}

export function registerIpcHandlers(ctx: HandlerContext): void {
  const { db, timer, hostsBlocker, windowTracker, startup, focusAssist, calendarSync } = ctx;

  const getBootstrap = (): AppBootstrapPayload => ({
    platform: process.platform,
    isWindows: process.platform === 'win32',
    isDev: !app.isPackaged,
    version: app.getVersion(),
    settings: db.getSettings(),
    projects: db.getProjects(),
    blockProfiles: db.getBlockProfiles(),
    sessions: db.getSessions(),
    goals: db.getGoals(),
    tasks: db.getTasks(),
    plannedBlocks: db.getPlannedBlocks(),
    usageRecords: db.getUsageRecords(),
    interruptions: db.getInterruptions(),
    interventions: db.getInterventions(),
    calendarEvents: db.getCalendarEvents(),
    timer: timer.getSnapshot(),
    permissions: buildPermissionHealth({
      hostsBlocker,
      startup,
      calendarSync,
      settings: db.getSettings(),
    }),
  });

  ipcMain.handle('app:getBootstrap', () => getBootstrap());
  ipcMain.handle('app:openCompanionWindow', (_e, tab?: string) => ctx.openCompanionWindow(tab));
  ipcMain.handle('app:togglePopover', () => ctx.togglePopover());
  ipcMain.handle('app:hidePopover', () => ctx.hidePopover());
  ipcMain.handle('app:quit', () => app.quit());

  // Timer
  ipcMain.handle('timer:start', (_e, input) => timer.startSession(input));
  ipcMain.handle('timer:pause', () => timer.pauseSession());
  ipcMain.handle('timer:resume', () => timer.resumeSession());
  ipcMain.handle('timer:stop', (_e, input) => timer.stopSession(input));
  ipcMain.handle('timer:abandon', () => timer.abandonSession());
  ipcMain.handle('timer:startBreak', (_e, durationSeconds?: number) => timer.startBreak(durationSeconds));
  ipcMain.handle('timer:endBreak', () => timer.endBreak());
  ipcMain.handle('timer:extend', (_e, seconds: number) => timer.extendSession(seconds));
  ipcMain.handle('timer:getSnapshot', () => timer.getSnapshot());

  // Projects
  ipcMain.handle('projects:create', (_e, input) => {
    const p = db.createProject(input);
    ctx.broadcastDataChanged();
    return p;
  });
  ipcMain.handle('projects:update', (_e, id: string, patch) => {
    const p = db.updateProject(id, patch);
    ctx.broadcastDataChanged();
    return p;
  });
  ipcMain.handle('projects:archive', (_e, id: string, archived: boolean) => {
    const p = db.updateProject(id, { archived });
    ctx.broadcastDataChanged();
    return p;
  });

  // Sessions
  ipcMain.handle('sessions:update', (_e, id: string, patch) => {
    const s = db.updateSession(id, patch);
    ctx.broadcastDataChanged();
    return s;
  });
  ipcMain.handle('sessions:delete', (_e, id: string) => {
    db.deleteSession(id);
    ctx.broadcastDataChanged();
  });
  ipcMain.handle('sessions:addManual', (_e, input) => {
    const endIso = new Date(Date.parse(input.startedAt) + input.durationSeconds * 1000).toISOString();
    const session: FocusSession = {
      id: crypto.randomUUID(),
      projectId: input.projectId ?? null,
      customLabel: input.customLabel ?? null,
      type: input.type || 'focus',
      durationSeconds: input.durationSeconds,
      startedAt: input.startedAt,
      endedAt: endIso,
      completed: true,
      mood: input.mood ?? null,
      achievement: input.achievement ?? null,
      calendarEventId: null,
      totalPausedSeconds: 0,
      pauseCount: 0,
      intentText: null,
      nextStepText: null,
      outcome: 'finished',
      priorityId: null,
      taskId: null,
      splits: [],
    };
    const saved = db.saveSession(session);
    ctx.broadcastDataChanged();
    return saved;
  });

  // Goals
  ipcMain.handle('goals:create', (_e, input) => {
    const g = db.createGoal(input);
    ctx.broadcastDataChanged();
    return g;
  });
  ipcMain.handle('goals:update', (_e, id: string, patch) => {
    const g = db.updateGoal(id, patch);
    ctx.broadcastDataChanged();
    return g;
  });
  ipcMain.handle('goals:delete', (_e, id: string) => {
    db.deleteGoal(id);
    ctx.broadcastDataChanged();
  });
  ipcMain.handle('goals:logProgress', (_e, input) => {
    const g = db.logGoalProgress(input);
    ctx.broadcastDataChanged();
    return g;
  });

  // Tasks
  ipcMain.handle('tasks:create', (_e, input) => {
    const t = db.createTask(input);
    ctx.broadcastDataChanged();
    return t;
  });
  ipcMain.handle('tasks:toggle', (_e, id: string) => {
    const res = db.toggleTask(id);
    ctx.broadcastDataChanged();
    return res;
  });
  ipcMain.handle('tasks:step', (_e, id: string, delta: number) => {
    const res = db.stepTaskCount(id, delta);
    ctx.broadcastDataChanged();
    return res;
  });
  ipcMain.handle('tasks:delete', (_e, id: string) => {
    db.deleteTask(id);
    ctx.broadcastDataChanged();
  });
  ipcMain.handle('tasks:carryOver', (_e, fromDay: string, toDay: string) => {
    const res = db.carryOverUnfinishedTasks(fromDay, toDay);
    ctx.broadcastDataChanged();
    return res;
  });

  // Planned blocks
  ipcMain.handle('blocks:create', (_e, input) => {
    const b = db.createPlannedBlock(input);
    ctx.broadcastDataChanged();
    return b;
  });
  ipcMain.handle('blocks:updateStatus', (_e, id: string, status) => {
    const b = db.updatePlannedBlockStatus(id, status);
    ctx.broadcastDataChanged();
    return b;
  });
  ipcMain.handle('blocks:push', (_e, id: string, minutes: number) => {
    const b = db.pushPlannedBlock(id, minutes);
    ctx.broadcastDataChanged();
    return b;
  });
  ipcMain.handle('blocks:delete', (_e, id: string) => {
    db.deletePlannedBlock(id);
    ctx.broadcastDataChanged();
  });

  // Blocking profiles
  ipcMain.handle('blocking:saveProfile', (_e, input) => {
    const p = db.saveBlockProfile(input);
    ctx.broadcastDataChanged();
    return p;
  });
  ipcMain.handle('blocking:deleteProfile', (_e, id: string) => {
    db.deleteBlockProfile(id);
    ctx.broadcastDataChanged();
  });
  ipcMain.handle('blocking:test', (_e, websites: string[]) => timer.testBlocking(websites));
  ipcMain.handle('blocking:emergencyUnblock', () => timer.emergencyUnblock());

  // Settings
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    if (patch.launchAtLogin !== undefined) {
      startup.setEnabled(patch.launchAtLogin);
    }
    const next = db.updateSettings(patch);
    ctx.broadcastDataChanged();
    return next;
  });

  ipcMain.handle('onboarding:complete', (_e, input) => {
    const project = db.createProject({
      name: input.projectName || 'My Focus Project',
      color: 'blue',
      area: input.projectArea || 'personal',
      priorityRank: 1,
      dailyTargetMinutes: input.dailyTargetMinutes || 60,
      purpose: input.projectPurpose || null,
    });
    if (input.firstTaskTitle?.trim()) {
      db.createTask({
        title: input.firstTaskTitle.trim(),
        day: formatDayKey(new Date()),
        projectId: project.id,
      });
    }
    if (input.firstBlockStartAt) {
      db.createPlannedBlock({
        startAt: input.firstBlockStartAt,
        minutes: input.firstBlockMinutes || 25,
        title: input.firstTaskTitle?.trim() || project.name,
        projectId: project.id,
      });
    }
    db.updateSettings({
      coachOwnWorkWindows: input.ownWorkWindows,
      coachMyWhyText: input.myWhyText || '',
      coachStyle: input.coachStyle || 'challenger',
      onboardingCompletedAt: new Date().toISOString(),
      lastUsedProjectId: project.id,
    });
    ctx.broadcastDataChanged();
    return getBootstrap();
  });

  // Coach
  ipcMain.handle('coach:respond', (_e, input) => timer.respondCoachPrompt(input));
  ipcMain.handle('coach:triggerCheck', () => timer.triggerCoachCheck());

  // Calendar sync
  ipcMain.handle('calendar:connectGoogle', async (_e, clientId: string) => {
    const res = await calendarSync.connectGoogle(clientId);
    if (res.connected) {
      db.updateSettings({
        googleClientId: clientId,
        googleConnected: true,
        calendarIntegrationEnabled: true,
        calendarProvider: 'google',
      });
      ctx.broadcastDataChanged();
    }
    return res;
  });

  ipcMain.handle('calendar:disconnectGoogle', () => {
    calendarSync.disconnect('google');
    const cur = db.getSettings();
    db.updateSettings({
      googleConnected: false,
      calendarProvider: cur.calendarProvider === 'google' ? 'none' : cur.calendarProvider,
    });
    ctx.broadcastDataChanged();
  });

  ipcMain.handle('calendar:connectOutlook', async (_e, clientId: string) => {
    const res = await calendarSync.connectOutlook(clientId);
    if (res.connected) {
      db.updateSettings({
        outlookClientId: clientId,
        outlookConnected: true,
        calendarIntegrationEnabled: true,
        calendarProvider: 'outlook',
      });
      ctx.broadcastDataChanged();
    }
    return res;
  });

  ipcMain.handle('calendar:disconnectOutlook', () => {
    calendarSync.disconnect('outlook');
    const cur = db.getSettings();
    db.updateSettings({
      outlookConnected: false,
      calendarProvider: cur.calendarProvider === 'outlook' ? 'none' : cur.calendarProvider,
    });
    ctx.broadcastDataChanged();
  });

  ipcMain.handle('calendar:syncNow', async () => {
    const settings = db.getSettings();
    const { result, events } = await calendarSync.syncNow({
      provider: settings.calendarProvider,
      sessions: db.getSessions(),
      projects: db.getProjects(),
    });
    for (const ev of events) {
      db.upsertCalendarEvent(ev);
    }
    if (!result.error) {
      db.updateSettings({ lastCalendarSyncAt: new Date().toISOString() });
    }
    ctx.broadcastDataChanged();
    return result;
  });

  ipcMain.handle('calendar:exportICS', async () => {
    const sessions = db.getSessions();
    const projects = db.getProjects();
    const ics = generateICS(sessions, projects);
    const saveRes = await dialog.showSaveDialog({
      title: 'Export FocusFlow Sessions (.ics)',
      defaultPath: `FocusFlow-Sessions-${formatDayKey(new Date())}.ics`,
      filters: [{ name: 'iCalendar', extensions: ['ics'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { exported: false, count: 0 };
    }
    fs.writeFileSync(saveRes.filePath, ics, 'utf8');
    return {
      exported: true,
      path: saveRes.filePath,
      count: sessions.filter((s) => s.type === 'focus').length,
    };
  });

  // Permissions & Diagnostics
  ipcMain.handle('permissions:getHealth', () =>
    buildPermissionHealth({
      hostsBlocker,
      startup,
      calendarSync,
      settings: db.getSettings(),
    })
  );

  ipcMain.handle('permissions:requestAction', async (_e, permissionId: string) => {
    if (permissionId === 'notifications') {
      focusAssist.sendToast('FocusFlow', 'Windows notifications are working.');
    } else if (permissionId === 'browserDomains') {
      db.updateSettings({ coachCollectRawDomains: true });
    } else if (permissionId === 'startup') {
      const next = !startup.getEnabled();
      startup.setEnabled(next);
      db.updateSettings({ launchAtLogin: next });
    } else if (permissionId === 'hosts') {
      await hostsBlocker.recoverStaleBlockIfNeeded();
    }
    ctx.broadcastDataChanged();
    return buildPermissionHealth({
      hostsBlocker,
      startup,
      calendarSync,
      settings: db.getSettings(),
    });
  });

  ipcMain.handle('system:getActiveWindow', () =>
    windowTracker.capture(db.getSettings().coachCollectRawDomains)
  );
}
