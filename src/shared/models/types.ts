import type {
  AppearanceMode,
  CoachStyle,
  DifficultyBias,
  FocusCoachInterruptionKind,
  FocusCoachInterventionKind,
  FocusCoachInterventionMode,
  FocusCoachOutcome,
  FocusCoachReason,
  FocusCoachRiskLevel,
  FocusMood,
  GoalKeyResultKind,
  GoalStatus,
  GuardianSensitivity,
  PermissionStatus,
  PlannedBlockStatus,
  ProjectArea,
  SessionOutcome,
  SessionType,
  TimerState,
  WorkMode,
} from './enums';

export interface CoachOwnWorkWindow {
  /** Minutes after midnight, inclusive (e.g., 420 = 07:00) */
  startMinute: number;
  /** Minutes after midnight, exclusive (e.g., 540 = 09:00, 1440 = 00:00) */
  endMinute: number;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  icon: string | null;
  archived: boolean;
  createdAt: string;
  blockProfileIds: string[];
  workMode: WorkMode;
  guardianSensitivity: GuardianSensitivity;
  difficultyBias: DifficultyBias;
  priorityRank: number | null;
  area: ProjectArea;
  dailyTargetMinutes: number | null;
  targetWeekdaysOnly: boolean;
  purpose: string | null;
  reminderListId: string | null;
}

export interface BlockProfile {
  id: string;
  name: string;
  blockedWebsites: string[];
  blockedApps: string[];
  mutedNotificationApps: string[];
  isDefault: boolean;
  createdAt: string;
}

export interface TimeSplit {
  id: string;
  sessionId: string;
  projectId: string | null;
  label: string;
  durationSeconds: number;
}

export interface FocusSession {
  id: string;
  projectId: string | null;
  customLabel: string | null;
  type: SessionType;
  durationSeconds: number;
  startedAt: string;
  endedAt: string | null;
  completed: boolean;
  mood: FocusMood | null;
  achievement: string | null;
  calendarEventId: string | null;
  totalPausedSeconds: number;
  pauseCount: number;
  intentText: string | null;
  nextStepText: string | null;
  outcome: SessionOutcome | null;
  priorityId: string | null;
  taskId: string | null;
  splits: TimeSplit[];
}

export interface GoalProgressEntry {
  id: string;
  keyResultId: string;
  amount: number;
  at: string;
  note: string | null;
  sessionId: string | null;
  taskId: string | null;
}

export interface GoalKeyResult {
  id: string;
  goalId: string;
  title: string;
  kind: GoalKeyResultKind;
  target: number;
  unit: string | null;
  sortOrder: number;
  entries: GoalProgressEntry[];
}

export interface ProjectGoal {
  id: string;
  title: string;
  projectId: string | null;
  why: string | null;
  startDate: string;
  deadline: string;
  status: GoalStatus;
  isBossFight: boolean;
  sortOrder: number;
  createdAt: string;
  completedAt: string | null;
  keyResults: GoalKeyResult[];
}

export interface DailyTask {
  id: string;
  title: string;
  day: string; // YYYY-MM-DD
  sortOrder: number;
  isDone: boolean;
  doneAt: string | null;
  projectId: string | null;
  keyResultId: string | null;
  amount: number;
  loggedAmount: number;
  sessionId: string | null;
  carriedFromId: string | null;
  reminderId: string | null;
  reminderProvider: 'google' | 'outlook' | null;
  createdAt: string;
}

export interface PlannedBlock {
  id: string;
  day: string; // YYYY-MM-DD
  startAt: string;
  minutes: number;
  title: string | null;
  priorityId: string | null;
  projectId: string | null;
  status: PlannedBlockStatus;
  pushes: number;
  cuedAt: string | null;
  sessionId: string | null;
  createdAt: string;
}

export interface AppUsageRecord {
  id: string;
  sessionId: string | null;
  appName: string;
  windowTitle: string;
  domain: string | null;
  category: 'productive' | 'neutral' | 'distracting';
  startedAt: string;
  durationSeconds: number;
}

export interface CoachInterruption {
  id: string;
  sessionId: string | null;
  kind: FocusCoachInterruptionKind;
  reason: FocusCoachReason | null;
  riskScore: number;
  riskLevel: FocusCoachRiskLevel;
  contextApp: string | null;
  contextDomain: string | null;
  at: string;
}

export interface InterventionAttempt {
  id: string;
  sessionId: string | null;
  kind: FocusCoachInterventionKind;
  outcome: FocusCoachOutcome;
  message: string;
  at: string;
  resolvedAt: string | null;
}

export interface CalendarEventRecord {
  id: string;
  provider: 'google' | 'outlook' | 'local';
  externalId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  isAllDay: boolean;
  sourceCalendar: string | null;
  sessionId: string | null;
}

export interface AppSettings {
  focusDuration: number; // seconds
  shortBreakDuration: number;
  longBreakDuration: number;
  sessionsBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartNextSession: boolean;
  launchAtLogin: boolean;
  completionSound: string;
  autoResumeOnWake: boolean;
  autoResumeThresholdSeconds: number;
  autoStopOnSleepThresholdMinutes: number;
  appearanceMode: AppearanceMode;

  // Goals & direction
  dailyFocusGoal: number; // seconds
  dailyStretchGoal: number;
  dailyGoalFollowsTargets: boolean;
  lifeVision: string;
  lifeAntiVision: string;
  lifeYearGoal: string;
  lifeConstraints: string;
  onboardingCompletedAt: string | null;

  // Integrations
  calendarIntegrationEnabled: boolean;
  calendarName: string;
  selectedCalendarId: string;
  calendarProvider: 'none' | 'google' | 'outlook';
  googleClientId: string;
  googleConnected: boolean;
  outlookClientId: string;
  outlookConnected: boolean;
  remindersIntegrationEnabled: boolean;
  lastCalendarSyncAt: string | null;

  // Blocking
  hostsBlockingEnabled: boolean;
  appBlockingEnabled: boolean;
  notificationMutingEnabled: boolean;

  // Focus Coach
  antiProcrastinationEnabled: boolean;
  antiProcrastinationThresholdMinutes: number;
  coachRealtimeEnabled: boolean;
  coachPromptBudgetPerSession: number;
  coachDefaultSnoozeMinutes: number;
  coachCollectRawDomains: boolean;
  coachIdleStarterEnabled: boolean;
  coachAutoOpenPopoverOnStrongPrompt: boolean;
  coachBringAppToFrontOnStrongPrompt: boolean;
  coachSuppressPopupsDuringScreenShare: boolean;
  coachAllowSkipAction: boolean;
  coachMaxStrongPromptsPerSession: number;
  coachInterventionMode: FocusCoachInterventionMode;
  coachStyle: CoachStyle;
  coachOnScreenPromptsEnabled: boolean;
  coachNotificationsEnabled: boolean;
  coachMaxPromptsPerDay: number;
  coachQuietStartMinute: number;
  coachQuietEndMinute: number;
  coachMyWhyText: string;
  coachOwnWorkWindows: CoachOwnWorkWindow[];
  coachPlanTomorrowEnabled: boolean;
  coachShowDriftInMenuBar: boolean;
  coachStarterBlockMinutes: number;
  coachGlobalHotkeyEnabled: boolean;

  lastUsedProjectId: string | null;
}

export interface ActiveWindowSnapshot {
  appName: string;
  processName: string;
  windowTitle: string;
  domain: string | null;
  url: string | null;
  capturedAt: string;
  source: 'win32' | 'macos-dev' | 'fallback';
}

export interface ScreenShareStatus {
  isSharing: boolean;
  reason: string | null;
  detectedApp: string | null;
}

export interface BlockingState {
  active: boolean;
  websites: string[];
  apps: string[];
  muteNotifications: boolean;
  hostsStatus: 'inactive' | 'active' | 'needsElevation' | 'error';
  lastError: string | null;
  activatedAt: string | null;
}

export interface PermissionHealthItem {
  id: string;
  title: string;
  description: string;
  status: PermissionStatus;
  detail: string;
  actionLabel?: string;
}

export interface LiveTimerSnapshot {
  state: TimerState;
  sessionType: SessionType;
  activeSessionId: string | null;
  projectId: string | null;
  taskId: string | null;
  intentText: string | null;
  plannedDurationSeconds: number;
  elapsedActiveSeconds: number;
  remainingSeconds: number;
  overtimeSeconds: number;
  totalPausedSeconds: number;
  pauseCount: number;
  completedFocusCycles: number;
  suggestedBreakSeconds: number | null;
  startedAt: string | null;
  pausedAt: string | null;
  riskScore: number;
  riskLevel: FocusCoachRiskLevel;
  activeWindow: ActiveWindowSnapshot | null;
  screenShare: ScreenShareStatus;
  blocking: BlockingState;
  activeCoachPrompt: {
    id: string;
    kind: FocusCoachInterventionKind;
    title: string;
    message: string;
    riskScore: number;
    createdAt: string;
  } | null;
}

export interface AppBootstrapPayload {
  platform: string;
  isWindows: boolean;
  isDev: boolean;
  version: string;
  settings: AppSettings;
  projects: Project[];
  blockProfiles: BlockProfile[];
  sessions: FocusSession[];
  goals: ProjectGoal[];
  tasks: DailyTask[];
  plannedBlocks: PlannedBlock[];
  usageRecords: AppUsageRecord[];
  interruptions: CoachInterruption[];
  interventions: InterventionAttempt[];
  calendarEvents: CalendarEventRecord[];
  timer: LiveTimerSnapshot;
  permissions: PermissionHealthItem[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  focusDuration: 25 * 60,
  shortBreakDuration: 5 * 60,
  longBreakDuration: 15 * 60,
  sessionsBeforeLongBreak: 4,
  autoStartBreak: true,
  autoStartNextSession: false,
  launchAtLogin: false,
  completionSound: 'Chime',
  autoResumeOnWake: true,
  autoResumeThresholdSeconds: 120,
  autoStopOnSleepThresholdMinutes: 60,
  appearanceMode: 'dark',

  dailyFocusGoal: 7200,
  dailyStretchGoal: 9000,
  dailyGoalFollowsTargets: true,
  lifeVision: '',
  lifeAntiVision: '',
  lifeYearGoal: '',
  lifeConstraints: '',
  onboardingCompletedAt: null,

  calendarIntegrationEnabled: false,
  calendarName: 'FocusFlow',
  selectedCalendarId: '',
  calendarProvider: 'none',
  googleClientId: '',
  googleConnected: false,
  outlookClientId: '',
  outlookConnected: false,
  remindersIntegrationEnabled: false,
  lastCalendarSyncAt: null,

  hostsBlockingEnabled: true,
  appBlockingEnabled: true,
  notificationMutingEnabled: true,

  antiProcrastinationEnabled: true,
  antiProcrastinationThresholdMinutes: 5,
  coachRealtimeEnabled: true,
  coachPromptBudgetPerSession: 4,
  coachDefaultSnoozeMinutes: 10,
  coachCollectRawDomains: false,
  coachIdleStarterEnabled: true,
  coachAutoOpenPopoverOnStrongPrompt: true,
  coachBringAppToFrontOnStrongPrompt: true,
  coachSuppressPopupsDuringScreenShare: true,
  coachAllowSkipAction: true,
  coachMaxStrongPromptsPerSession: 2,
  coachInterventionMode: 'balanced',
  coachStyle: 'challenger',
  coachOnScreenPromptsEnabled: true,
  coachNotificationsEnabled: false,
  coachMaxPromptsPerDay: 3,
  coachQuietStartMinute: 30,
  coachQuietEndMinute: 420,
  coachMyWhyText: '',
  coachOwnWorkWindows: [
    { startMinute: 480, endMinute: 660 },
    { startMinute: 1200, endMinute: 1350 },
  ],
  coachPlanTomorrowEnabled: true,
  coachShowDriftInMenuBar: true,
  coachStarterBlockMinutes: 5,
  coachGlobalHotkeyEnabled: true,

  lastUsedProjectId: null,
};
