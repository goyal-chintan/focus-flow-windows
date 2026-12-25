import type {
  ActiveWindowSnapshot,
  AppBootstrapPayload,
  AppSettings,
  AppUsageRecord,
  BlockingState,
  BlockProfile,
  CalendarEventRecord,
  DailyTask,
  FocusSession,
  InterventionAttempt,
  LiveTimerSnapshot,
  PermissionHealthItem,
  PlannedBlock,
  Project,
  ProjectGoal,
} from './types';
import type {
  FocusCoachReason,
  FocusCoachSkipReason,
  FocusMood,
  GoalKeyResultKind,
  GoalStatus,
  SessionOutcome,
  SessionType,
} from './enums';

export interface StartSessionInput {
  type?: SessionType;
  durationSeconds: number;
  projectId?: string | null;
  taskId?: string | null;
  customLabel?: string | null;
  intentText?: string | null;
}

export interface CompleteSessionInput {
  mood?: FocusMood | null;
  achievement?: string | null;
  nextStepText?: string | null;
  outcome?: SessionOutcome | null;
  saveToHistory?: boolean;
  splits?: Array<{ projectId: string | null; label: string; durationSeconds: number }>;
}

export interface CreateProjectInput {
  name: string;
  color: string;
  icon?: string | null;
  area?: Project['area'];
  priorityRank?: number | null;
  dailyTargetMinutes?: number | null;
  targetWeekdaysOnly?: boolean;
  purpose?: string | null;
  blockProfileIds?: string[];
  workMode?: Project['workMode'];
  guardianSensitivity?: Project['guardianSensitivity'];
}

export interface CreateGoalInput {
  title: string;
  projectId: string | null;
  why?: string | null;
  startDate: string;
  deadline: string;
  isBossFight?: boolean;
  keyResults: Array<{
    title: string;
    kind: GoalKeyResultKind;
    target: number;
    unit?: string | null;
  }>;
}

export interface CreateTaskInput {
  title: string;
  day: string;
  projectId?: string | null;
  keyResultId?: string | null;
  amount?: number;
}

export interface CreatePlannedBlockInput {
  startAt: string;
  minutes: number;
  title?: string | null;
  projectId?: string | null;
  priorityId?: string | null;
}

export interface SaveBlockProfileInput {
  id?: string;
  name: string;
  blockedWebsites: string[];
  blockedApps: string[];
  mutedNotificationApps: string[];
  isDefault?: boolean;
}

export interface OAuthConnectResult {
  connected: boolean;
  email?: string;
  error?: string;
}

export interface CalendarSyncResult {
  syncedEvents: number;
  syncedTasks: number;
  provider: 'google' | 'outlook' | 'none';
  error?: string;
}

export interface FocusFlowAPI {
  // Bootstrap
  getBootstrap(): Promise<AppBootstrapPayload>;
  openCompanionWindow(initialTab?: string): Promise<void>;
  togglePopover(): Promise<void>;
  hidePopover(): Promise<void>;
  quitApp(): Promise<void>;

  // Timer
  startSession(input: StartSessionInput): Promise<LiveTimerSnapshot>;
  pauseSession(): Promise<LiveTimerSnapshot>;
  resumeSession(): Promise<LiveTimerSnapshot>;
  stopSession(input?: CompleteSessionInput): Promise<LiveTimerSnapshot>;
  abandonSession(): Promise<LiveTimerSnapshot>;
  startBreak(durationSeconds?: number): Promise<LiveTimerSnapshot>;
  endBreak(): Promise<LiveTimerSnapshot>;
  extendSession(additionalSeconds: number): Promise<LiveTimerSnapshot>;
  getTimerSnapshot(): Promise<LiveTimerSnapshot>;

  // Projects
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(id: string, patch: Partial<Project>): Promise<Project>;
  archiveProject(id: string, archived: boolean): Promise<Project>;

  // Sessions
  updateSession(id: string, patch: Partial<FocusSession>): Promise<FocusSession>;
  deleteSession(id: string): Promise<void>;
  addManualSession(input: {
    projectId: string | null;
    customLabel?: string | null;
    startedAt: string;
    durationSeconds: number;
    mood?: FocusMood | null;
    achievement?: string | null;
    type?: SessionType;
  }): Promise<FocusSession>;

  // Goals & Key Results
  createGoal(input: CreateGoalInput): Promise<ProjectGoal>;
  updateGoal(id: string, patch: Partial<Pick<ProjectGoal, 'title' | 'why' | 'deadline' | 'status' | 'isBossFight' | 'projectId'>>): Promise<ProjectGoal>;
  deleteGoal(id: string): Promise<void>;
  logGoalProgress(input: {
    keyResultId: string;
    amount: number;
    note?: string | null;
    sessionId?: string | null;
    taskId?: string | null;
  }): Promise<ProjectGoal>;

  // Daily Tasks
  createTask(input: CreateTaskInput): Promise<DailyTask>;
  toggleTask(id: string): Promise<{ task: DailyTask; goal: ProjectGoal | null }>;
  stepTaskCount(id: string, delta: number): Promise<{ task: DailyTask; goal: ProjectGoal | null }>;
  deleteTask(id: string): Promise<void>;
  carryOverUnfinishedTasks(fromDay: string, toDay: string): Promise<DailyTask[]>;

  // Planned Blocks
  createPlannedBlock(input: CreatePlannedBlockInput): Promise<PlannedBlock>;
  updatePlannedBlockStatus(id: string, status: PlannedBlock['status']): Promise<PlannedBlock>;
  pushPlannedBlock(id: string, minutes: number): Promise<PlannedBlock>;
  deletePlannedBlock(id: string): Promise<void>;

  // Blocking Profiles & State
  saveBlockProfile(input: SaveBlockProfileInput): Promise<BlockProfile>;
  deleteBlockProfile(id: string): Promise<void>;
  testBlocking(websites: string[]): Promise<BlockingState>;
  emergencyUnblock(): Promise<BlockingState>;

  // Settings
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  completeOnboarding(input: {
    projectName: string;
    projectArea: Project['area'];
    projectPurpose?: string;
    dailyTargetMinutes: number;
    ownWorkWindows: AppSettings['coachOwnWorkWindows'];
    myWhyText: string;
    firstTaskTitle?: string;
    firstBlockStartAt?: string;
    firstBlockMinutes?: number;
    coachStyle: AppSettings['coachStyle'];
  }): Promise<AppBootstrapPayload>;

  // Coach
  respondCoachPrompt(input: {
    promptId: string;
    action: 'accept' | 'snooze' | 'skip' | 'dismiss';
    reason?: FocusCoachSkipReason;
    interruptionReason?: FocusCoachReason;
  }): Promise<LiveTimerSnapshot>;
  triggerCoachCheck(): Promise<LiveTimerSnapshot>;

  // Calendar & Reminders Sync
  connectGoogleCalendar(clientId: string): Promise<OAuthConnectResult>;
  disconnectGoogleCalendar(): Promise<void>;
  connectOutlookCalendar(clientId: string): Promise<OAuthConnectResult>;
  disconnectOutlookCalendar(): Promise<void>;
  syncCalendarNow(): Promise<CalendarSyncResult>;
  exportCalendarICS(): Promise<{ exported: boolean; path?: string; count: number }>;

  // Permissions & Diagnostics
  getPermissionHealth(): Promise<PermissionHealthItem[]>;
  requestPermissionAction(permissionId: string): Promise<PermissionHealthItem[]>;
  getActiveWindow(): Promise<ActiveWindowSnapshot>;

  // Subscriptions
  onTimerTick(cb: (snapshot: LiveTimerSnapshot) => void): () => void;
  onDataChanged(cb: () => void): () => void;
  onNavigateTab(cb: (tab: string) => void): () => void;
  onSessionComplete(cb: (session: FocusSession) => void): () => void;
}
