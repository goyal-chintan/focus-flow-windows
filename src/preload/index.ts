import { contextBridge, ipcRenderer } from 'electron';
import type { FocusFlowAPI } from '../shared/models/ipc';

const api: FocusFlowAPI = {
  getBootstrap: () => ipcRenderer.invoke('app:getBootstrap'),
  openCompanionWindow: (initialTab) => ipcRenderer.invoke('app:openCompanionWindow', initialTab),
  togglePopover: () => ipcRenderer.invoke('app:togglePopover'),
  hidePopover: () => ipcRenderer.invoke('app:hidePopover'),
  quitApp: () => ipcRenderer.invoke('app:quit'),

  startSession: (input) => ipcRenderer.invoke('timer:start', input),
  pauseSession: () => ipcRenderer.invoke('timer:pause'),
  resumeSession: () => ipcRenderer.invoke('timer:resume'),
  stopSession: (input) => ipcRenderer.invoke('timer:stop', input),
  abandonSession: () => ipcRenderer.invoke('timer:abandon'),
  startBreak: (durationSeconds) => ipcRenderer.invoke('timer:startBreak', durationSeconds),
  endBreak: () => ipcRenderer.invoke('timer:endBreak'),
  extendSession: (additionalSeconds) => ipcRenderer.invoke('timer:extend', additionalSeconds),
  getTimerSnapshot: () => ipcRenderer.invoke('timer:getSnapshot'),

  createProject: (input) => ipcRenderer.invoke('projects:create', input),
  updateProject: (id, patch) => ipcRenderer.invoke('projects:update', id, patch),
  archiveProject: (id, archived) => ipcRenderer.invoke('projects:archive', id, archived),

  updateSession: (id, patch) => ipcRenderer.invoke('sessions:update', id, patch),
  deleteSession: (id) => ipcRenderer.invoke('sessions:delete', id),
  addManualSession: (input) => ipcRenderer.invoke('sessions:addManual', input),

  createGoal: (input) => ipcRenderer.invoke('goals:create', input),
  updateGoal: (id, patch) => ipcRenderer.invoke('goals:update', id, patch),
  deleteGoal: (id) => ipcRenderer.invoke('goals:delete', id),
  logGoalProgress: (input) => ipcRenderer.invoke('goals:logProgress', input),

  createTask: (input) => ipcRenderer.invoke('tasks:create', input),
  toggleTask: (id) => ipcRenderer.invoke('tasks:toggle', id),
  stepTaskCount: (id, delta) => ipcRenderer.invoke('tasks:step', id, delta),
  deleteTask: (id) => ipcRenderer.invoke('tasks:delete', id),
  carryOverUnfinishedTasks: (fromDay, toDay) =>
    ipcRenderer.invoke('tasks:carryOver', fromDay, toDay),

  createPlannedBlock: (input) => ipcRenderer.invoke('blocks:create', input),
  updatePlannedBlockStatus: (id, status) => ipcRenderer.invoke('blocks:updateStatus', id, status),
  pushPlannedBlock: (id, minutes) => ipcRenderer.invoke('blocks:push', id, minutes),
  deletePlannedBlock: (id) => ipcRenderer.invoke('blocks:delete', id),

  saveBlockProfile: (input) => ipcRenderer.invoke('blocking:saveProfile', input),
  deleteBlockProfile: (id) => ipcRenderer.invoke('blocking:deleteProfile', id),
  testBlocking: (websites) => ipcRenderer.invoke('blocking:test', websites),
  emergencyUnblock: () => ipcRenderer.invoke('blocking:emergencyUnblock'),

  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  completeOnboarding: (input) => ipcRenderer.invoke('onboarding:complete', input),

  respondCoachPrompt: (input) => ipcRenderer.invoke('coach:respond', input),
  triggerCoachCheck: () => ipcRenderer.invoke('coach:triggerCheck'),

  connectGoogleCalendar: (clientId) => ipcRenderer.invoke('calendar:connectGoogle', clientId),
  disconnectGoogleCalendar: () => ipcRenderer.invoke('calendar:disconnectGoogle'),
  connectOutlookCalendar: (clientId) => ipcRenderer.invoke('calendar:connectOutlook', clientId),
  disconnectOutlookCalendar: () => ipcRenderer.invoke('calendar:disconnectOutlook'),
  syncCalendarNow: () => ipcRenderer.invoke('calendar:syncNow'),
  exportCalendarICS: () => ipcRenderer.invoke('calendar:exportICS'),

  getPermissionHealth: () => ipcRenderer.invoke('permissions:getHealth'),
  requestPermissionAction: (permissionId) =>
    ipcRenderer.invoke('permissions:requestAction', permissionId),
  getActiveWindow: () => ipcRenderer.invoke('system:getActiveWindow'),

  onTimerTick: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, snap: Parameters<typeof cb>[0]) => cb(snap);
    ipcRenderer.on('timer:tick', handler);
    return () => ipcRenderer.removeListener('timer:tick', handler);
  },
  onDataChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('data:changed', handler);
    return () => ipcRenderer.removeListener('data:changed', handler);
  },
  onNavigateTab: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, tab: string) => cb(tab);
    ipcRenderer.on('nav:tab', handler);
    return () => ipcRenderer.removeListener('nav:tab', handler);
  },
  onSessionComplete: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, session: Parameters<typeof cb>[0]) =>
      cb(session);
    ipcRenderer.on('session:complete', handler);
    return () => ipcRenderer.removeListener('session:complete', handler);
  },
};

contextBridge.exposeInMainWorld('focusFlow', api);
