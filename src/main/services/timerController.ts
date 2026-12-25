import crypto from 'node:crypto';
import type {
  ActiveWindowSnapshot,
  BlockingState,
  FocusSession,
  LiveTimerSnapshot,
  ScreenShareStatus,
  SessionType,
  TimerState,
} from '../../shared/models';
import type { CompleteSessionInput, StartSessionInput } from '../../shared/models/ipc';
import {
  computeSuggestedEarnedBreakSeconds,
  getNextBreakType,
  MIN_SESSION_SECONDS,
} from '../../shared/engines/timerEngine';
import {
  composeCoachMessage,
  evaluateDriftRisk,
} from '../../shared/engines/coachEngine';
import { shouldSuppressCoachPrompt } from '../../shared/engines/guardianEngine';
import type { FocusDatabase } from '../db/database';
import type { HostsBlockerService } from './platform/hostsBlocker';
import type { AppBlockerService } from './platform/appBlocker';
import type { ActiveWindowTracker } from './platform/activeWindowTracker';
import type { ScreenShareGuard } from './platform/screenShareGuard';
import type { FocusAssistService } from './platform/focusAssist';
import type { CalendarSyncService } from './sync/calendarSync';

export class TimerController {
  private state: TimerState = 'idle';
  private sessionType: SessionType = 'focus';
  private activeSessionId: string | null = null;
  private projectId: string | null = null;
  private taskId: string | null = null;
  private customLabel: string | null = null;
  private intentText: string | null = null;
  private plannedDurationSeconds = 25 * 60;
  private startedAtMs: number | null = null;
  private pausedAtMs: number | null = null;
  private totalPausedSeconds = 0;
  private pauseCount = 0;
  private completedFocusCycles = 0;
  private suggestedBreakSeconds: number | null = null;

  private activeWindow: ActiveWindowSnapshot | null = null;
  private screenShare: ScreenShareStatus = { isSharing: false, reason: null, detectedApp: null };
  private blocking: BlockingState = {
    active: false,
    websites: [],
    apps: [],
    muteNotifications: false,
    hostsStatus: 'inactive',
    lastError: null,
    activatedAt: null,
  };

  private riskScore = 0;
  private riskLevel: LiveTimerSnapshot['riskLevel'] = 'stable';
  private consecutiveDistractingSeconds = 0;
  private promptsSentThisSession = 0;
  private lastPromptAtMs = 0;
  private activeCoachPrompt: LiveTimerSnapshot['activeCoachPrompt'] = null;

  private tickTimer: NodeJS.Timeout | null = null;
  private monitorTimer: NodeJS.Timeout | null = null;

  private onTick?: (snapshot: LiveTimerSnapshot) => void;
  private onComplete?: (session: FocusSession) => void;
  private onDataChanged?: () => void;

  constructor(
    private readonly db: FocusDatabase,
    private readonly hostsBlocker: HostsBlockerService,
    private readonly appBlocker: AppBlockerService,
    private readonly windowTracker: ActiveWindowTracker,
    private readonly screenShareGuard: ScreenShareGuard,
    private readonly focusAssist: FocusAssistService,
    private readonly calendarSync: CalendarSyncService
  ) {
    this.plannedDurationSeconds = db.getSettings().focusDuration || 25 * 60;
    this.appBlocker.setBlockedAppCallback((appName) => {
      this.focusAssist.sendToast(
        'App blocked during focus',
        `Closed ${appName} to protect your focus block.`
      );
    });
  }

  setCallbacks(cbs: {
    onTick: (snapshot: LiveTimerSnapshot) => void;
    onComplete: (session: FocusSession) => void;
    onDataChanged: () => void;
  }): void {
    this.onTick = cbs.onTick;
    this.onComplete = cbs.onComplete;
    this.onDataChanged = cbs.onDataChanged;
  }

  startLoops(): void {
    if (!this.tickTimer) {
      this.tickTimer = setInterval(() => this.tick(), 1000);
    }
    if (!this.monitorTimer) {
      this.monitorTimer = setInterval(() => {
        void this.pollEnvironment();
      }, 5000);
    }
  }

  stopLoops(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }

  getSnapshot(): LiveTimerSnapshot {
    const now = Date.now();
    let elapsedActiveSeconds = 0;
    if (this.startedAtMs && (this.state === 'focusing' || this.state === 'paused' || this.state === 'break' || this.state === 'overtime')) {
      const pausedSoFar =
        this.totalPausedSeconds + (this.pausedAtMs ? Math.max(0, (now - this.pausedAtMs) / 1000) : 0);
      elapsedActiveSeconds = Math.max(0, (now - this.startedAtMs) / 1000 - pausedSoFar);
    }

    const remainingSeconds = Math.max(0, this.plannedDurationSeconds - elapsedActiveSeconds);
    const overtimeSeconds = Math.max(0, elapsedActiveSeconds - this.plannedDurationSeconds);

    return {
      state: this.state,
      sessionType: this.sessionType,
      activeSessionId: this.activeSessionId,
      projectId: this.projectId,
      taskId: this.taskId,
      intentText: this.intentText,
      plannedDurationSeconds: this.plannedDurationSeconds,
      elapsedActiveSeconds,
      remainingSeconds,
      overtimeSeconds,
      totalPausedSeconds: this.totalPausedSeconds,
      pauseCount: this.pauseCount,
      completedFocusCycles: this.completedFocusCycles,
      suggestedBreakSeconds: this.suggestedBreakSeconds,
      startedAt: this.startedAtMs ? new Date(this.startedAtMs).toISOString() : null,
      pausedAt: this.pausedAtMs ? new Date(this.pausedAtMs).toISOString() : null,
      riskScore: this.riskScore,
      riskLevel: this.riskLevel,
      activeWindow: this.activeWindow,
      screenShare: this.screenShare,
      blocking: this.blocking,
      activeCoachPrompt: this.activeCoachPrompt,
    };
  }

  async startSession(input: StartSessionInput): Promise<LiveTimerSnapshot> {
    const type: SessionType = input.type || 'focus';
    const durationSeconds =
      type === 'focus'
        ? Math.max(MIN_SESSION_SECONDS, input.durationSeconds)
        : Math.max(60, input.durationSeconds);

    this.sessionType = type;
    this.state = type === 'focus' ? 'focusing' : 'break';
    this.activeSessionId = crypto.randomUUID();
    this.projectId = input.projectId ?? null;
    this.taskId = input.taskId ?? null;
    this.customLabel = input.customLabel ?? null;
    this.intentText = input.intentText?.trim() || null;
    this.plannedDurationSeconds = durationSeconds;
    this.startedAtMs = Date.now();
    this.pausedAtMs = null;
    this.totalPausedSeconds = 0;
    this.pauseCount = 0;
    this.suggestedBreakSeconds = null;
    this.riskScore = 0;
    this.riskLevel = 'stable';
    this.consecutiveDistractingSeconds = 0;
    this.promptsSentThisSession = 0;
    this.activeCoachPrompt = null;

    if (this.projectId) {
      this.db.updateSettings({ lastUsedProjectId: this.projectId });
    }

    if (type === 'focus') {
      await this.activateBlockingForProject(this.projectId);
    } else {
      await this.deactivateBlocking();
    }

    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  pauseSession(): LiveTimerSnapshot {
    if (this.state !== 'focusing' && this.state !== 'break' && this.state !== 'overtime') {
      return this.getSnapshot();
    }
    this.pausedAtMs = Date.now();
    this.pauseCount += 1;
    this.state = 'paused';
    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  resumeSession(): LiveTimerSnapshot {
    if (this.state !== 'paused' || !this.pausedAtMs) return this.getSnapshot();
    this.totalPausedSeconds += Math.max(0, (Date.now() - this.pausedAtMs) / 1000);
    this.pausedAtMs = null;
    this.state = this.sessionType === 'focus' ? 'focusing' : 'break';
    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  extendSession(additionalSeconds: number): LiveTimerSnapshot {
    const elapsed = this.getSnapshot().elapsedActiveSeconds;
    const minAllowed = Math.max(MIN_SESSION_SECONDS, Math.ceil(elapsed + 60));
    this.plannedDurationSeconds = Math.max(
      minAllowed,
      Math.min(180 * 60, this.plannedDurationSeconds + additionalSeconds)
    );
    if (this.state === 'overtime' && this.plannedDurationSeconds > elapsed) {
      this.state = this.sessionType === 'focus' ? 'focusing' : 'break';
    }
    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  async stopSession(input?: CompleteSessionInput): Promise<LiveTimerSnapshot> {
    if (!this.startedAtMs || !this.activeSessionId) {
      await this.deactivateBlocking();
      this.state = 'idle';
      return this.getSnapshot();
    }

    const nowMs = Date.now();
    const finalPaused =
      this.totalPausedSeconds + (this.pausedAtMs ? Math.max(0, (nowMs - this.pausedAtMs) / 1000) : 0);
    const activeSeconds = Math.max(0, (nowMs - this.startedAtMs) / 1000 - finalPaused);
    const completed = activeSeconds >= this.plannedDurationSeconds * 0.9;
    const shouldSave = input?.saveToHistory !== false;

    const sessionRecord: FocusSession = {
      id: this.activeSessionId,
      projectId: this.projectId,
      customLabel: this.customLabel,
      type: this.sessionType,
      durationSeconds: this.plannedDurationSeconds,
      startedAt: new Date(this.startedAtMs).toISOString(),
      endedAt: new Date(nowMs).toISOString(),
      completed,
      mood: input?.mood ?? null,
      achievement: input?.achievement?.trim() || null,
      calendarEventId: null,
      totalPausedSeconds: finalPaused,
      pauseCount: this.pauseCount,
      intentText: this.intentText,
      nextStepText: input?.nextStepText?.trim() || null,
      outcome: input?.outcome ?? (completed ? 'finished' : 'progress'),
      priorityId: null,
      taskId: this.taskId,
      splits: (input?.splits || []).map((s) => ({
        id: crypto.randomUUID(),
        sessionId: this.activeSessionId!,
        projectId: s.projectId,
        label: s.label,
        durationSeconds: s.durationSeconds,
      })),
    };

    if (shouldSave) {
      this.db.saveSession(sessionRecord);
      const settings = this.db.getSettings();
      if (
        sessionRecord.type === 'focus' &&
        settings.calendarIntegrationEnabled &&
        settings.calendarProvider !== 'none'
      ) {
        const proj = sessionRecord.projectId
          ? this.db.getProjects().find((p) => p.id === sessionRecord.projectId)
          : undefined;
        const extId = await this.calendarSync.logSessionToCalendar({
          provider: settings.calendarProvider,
          session: sessionRecord,
          project: proj,
        });
        if (extId) {
          this.db.updateSession(sessionRecord.id, { calendarEventId: extId });
        }
      }
      this.onDataChanged?.();
      if (sessionRecord.type === 'focus') {
        this.onComplete?.(sessionRecord);
      }
    }

    if (this.sessionType === 'focus' && completed) {
      this.completedFocusCycles += 1;
      const settings = this.db.getSettings();
      const nextBreak = getNextBreakType(this.completedFocusCycles, settings.sessionsBeforeLongBreak);
      this.suggestedBreakSeconds = computeSuggestedEarnedBreakSeconds(
        activeSeconds,
        this.pauseCount,
        nextBreak === 'longBreak'
      );
    }

    await this.deactivateBlocking();

    this.state = 'idle';
    this.sessionType = 'focus';
    this.activeSessionId = null;
    this.startedAtMs = null;
    this.pausedAtMs = null;
    this.totalPausedSeconds = 0;
    this.pauseCount = 0;
    this.plannedDurationSeconds = this.db.getSettings().focusDuration || 25 * 60;
    this.riskScore = 0;
    this.riskLevel = 'stable';
    this.consecutiveDistractingSeconds = 0;
    this.activeCoachPrompt = null;

    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  async abandonSession(): Promise<LiveTimerSnapshot> {
    return this.stopSession({ saveToHistory: false });
  }

  async startBreak(durationSeconds?: number): Promise<LiveTimerSnapshot> {
    const settings = this.db.getSettings();
    const breakType = getNextBreakType(this.completedFocusCycles, settings.sessionsBeforeLongBreak);
    const dur =
      durationSeconds ||
      this.suggestedBreakSeconds ||
      (breakType === 'longBreak' ? settings.longBreakDuration : settings.shortBreakDuration);
    return this.startSession({
      type: breakType,
      durationSeconds: dur,
      projectId: this.projectId,
    });
  }

  async endBreak(): Promise<LiveTimerSnapshot> {
    return this.stopSession({ saveToHistory: false });
  }

  async emergencyUnblock(): Promise<BlockingState> {
    await this.deactivateBlocking();
    this.onTick?.(this.getSnapshot());
    return this.blocking;
  }

  async testBlocking(websites: string[]): Promise<BlockingState> {
    const res = await this.hostsBlocker.applyBlock(websites);
    this.blocking = {
      ...this.blocking,
      active: res.status === 'active',
      websites,
      hostsStatus: res.status,
      lastError: res.error,
      activatedAt: res.status === 'active' ? new Date().toISOString() : null,
    };
    this.onTick?.(this.getSnapshot());
    return this.blocking;
  }

  respondCoachPrompt(params: {
    promptId: string;
    action: 'accept' | 'snooze' | 'skip' | 'dismiss';
    reason?: string;
    interruptionReason?: string;
  }): LiveTimerSnapshot {
    const prompt = this.activeCoachPrompt;
    if (prompt && prompt.id === params.promptId) {
      const outcome =
        params.action === 'accept'
          ? 'improved'
          : params.action === 'snooze'
            ? 'snoozed'
            : 'dismissed';
      this.db.recordIntervention({
        sessionId: this.activeSessionId,
        kind: prompt.kind,
        outcome,
        message: prompt.message,
        at: prompt.createdAt,
        resolvedAt: new Date().toISOString(),
      });
      if (params.interruptionReason) {
        this.db.recordInterruption({
          sessionId: this.activeSessionId,
          kind: 'drift',
          reason: params.interruptionReason as never,
          riskScore: this.riskScore,
          riskLevel: this.riskLevel,
          contextApp: this.activeWindow?.appName || null,
          contextDomain: this.activeWindow?.domain || null,
          at: new Date().toISOString(),
        });
      }
      this.activeCoachPrompt = null;
      this.consecutiveDistractingSeconds = 0;
      this.lastPromptAtMs = Date.now();
      this.onDataChanged?.();
    }
    const snap = this.getSnapshot();
    this.onTick?.(snap);
    return snap;
  }

  async triggerCoachCheck(): Promise<LiveTimerSnapshot> {
    await this.pollEnvironment();
    return this.getSnapshot();
  }

  private async activateBlockingForProject(projectId: string | null): Promise<void> {
    const settings = this.db.getSettings();
    const profiles = this.db.getBlockProfiles();
    const project = projectId ? this.db.getProjects().find((p) => p.id === projectId) : undefined;
    const selectedProfiles = project?.blockProfileIds?.length
      ? profiles.filter((p) => project.blockProfileIds.includes(p.id))
      : profiles.filter((p) => p.isDefault);

    const websites = Array.from(new Set(selectedProfiles.flatMap((p) => p.blockedWebsites)));
    const apps = Array.from(new Set(selectedProfiles.flatMap((p) => p.blockedApps)));

    let hostsStatus: BlockingState['hostsStatus'] = 'inactive';
    let lastError: string | null = null;

    if (settings.hostsBlockingEnabled && websites.length > 0) {
      const res = await this.hostsBlocker.applyBlock(websites);
      hostsStatus = res.status;
      lastError = res.error;
    }

    if (settings.appBlockingEnabled && apps.length > 0) {
      this.appBlocker.start(apps);
    }

    if (settings.notificationMutingEnabled) {
      await this.focusAssist.setNotificationMuting(true);
    }

    this.blocking = {
      active: hostsStatus === 'active' || (settings.appBlockingEnabled && apps.length > 0),
      websites,
      apps,
      muteNotifications: settings.notificationMutingEnabled,
      hostsStatus,
      lastError,
      activatedAt: new Date().toISOString(),
    };
  }

  private async deactivateBlocking(): Promise<void> {
    this.appBlocker.stop();
    await this.hostsBlocker.clearBlock();
    await this.focusAssist.setNotificationMuting(false);
    this.blocking = {
      active: false,
      websites: [],
      apps: [],
      muteNotifications: false,
      hostsStatus: 'inactive',
      lastError: null,
      activatedAt: null,
    };
  }

  private tick(): void {
    if (this.state === 'idle' || this.state === 'paused' || this.state === 'completed') {
      return;
    }
    const snap = this.getSnapshot();
    if (snap.remainingSeconds <= 0 && (this.state === 'focusing' || this.state === 'break')) {
      this.state = 'overtime';
      if (this.sessionType === 'focus') {
        this.focusAssist.sendToast(
          'Focus block complete',
          'Great work! Open FocusFlow to log your reflection and take an earned break.'
        );
      } else {
        this.focusAssist.sendToast('Break finished', 'Ready to start your next focus block?');
      }
      this.onTick?.(this.getSnapshot());
      return;
    }
    this.onTick?.(snap);
  }

  private async pollEnvironment(): Promise<void> {
    const settings = this.db.getSettings();
    const [activeWin, shareStatus] = await Promise.all([
      this.windowTracker.capture(settings.coachCollectRawDomains),
      this.screenShareGuard.check(),
    ]);

    this.activeWindow = activeWin;
    this.screenShare = shareStatus;

    if (this.state !== 'focusing') return;

    const profiles = this.db.getBlockProfiles();
    const project = this.projectId
      ? this.db.getProjects().find((p) => p.id === this.projectId)
      : undefined;
    const activeProfiles = project?.blockProfileIds?.length
      ? profiles.filter((p) => project.blockProfileIds.includes(p.id))
      : profiles.filter((p) => p.isDefault);

    const evalRes = evaluateDriftRisk({
      isFocusing: true,
      elapsedSessionSeconds: this.getSnapshot().elapsedActiveSeconds,
      consecutiveDistractingSeconds: this.consecutiveDistractingSeconds,
      pauseCount: this.pauseCount,
      snapshot: activeWin,
      activeBlockProfiles: activeProfiles,
      sensitivity: project?.guardianSensitivity || 'normal',
      mode: settings.coachInterventionMode,
    });

    if (evalRes.activityCategory === 'distracting') {
      this.consecutiveDistractingSeconds += 5;
    } else if (evalRes.activityCategory === 'productive') {
      this.consecutiveDistractingSeconds = Math.max(0, this.consecutiveDistractingSeconds - 10);
    }

    this.riskScore = evalRes.riskScore;
    this.riskLevel = evalRes.riskLevel;

    // Persist usage slice
    this.db.recordUsage({
      sessionId: this.activeSessionId,
      appName: activeWin.appName,
      windowTitle: activeWin.windowTitle,
      domain: activeWin.domain,
      category: evalRes.activityCategory,
      startedAt: activeWin.capturedAt,
      durationSeconds: 5,
    });

    // Check coach prompt trigger
    if (evalRes.recommendedIntervention && !this.activeCoachPrompt) {
      const suppression = shouldSuppressCoachPrompt({
        settings,
        isScreenSharing: shareStatus.isSharing,
      });
      const cooldownMs = Math.max(60_000, settings.coachDefaultSnoozeMinutes * 60_000);
      const canPrompt =
        !suppression.suppress &&
        this.promptsSentThisSession < settings.coachPromptBudgetPerSession &&
        Date.now() - this.lastPromptAtMs >= cooldownMs;

      if (canPrompt) {
        const contextLabel = activeWin.domain || activeWin.appName;
        const myWhy = settings.coachMyWhyText.split('\n').map((l) => l.trim()).filter(Boolean)[0];
        const msg = composeCoachMessage({
          style: settings.coachStyle,
          kind: evalRes.recommendedIntervention,
          contextLabel,
          intentText: this.intentText,
          myWhyLine: myWhy,
        });
        this.activeCoachPrompt = {
          id: crypto.randomUUID(),
          kind: evalRes.recommendedIntervention,
          title: msg.title,
          message: msg.message,
          riskScore: evalRes.riskScore,
          createdAt: new Date().toISOString(),
        };
        this.promptsSentThisSession += 1;
        this.lastPromptAtMs = Date.now();
        if (settings.coachNotificationsEnabled) {
          this.focusAssist.sendToast(msg.title, msg.message);
        }
      }
    }

    this.onTick?.(this.getSnapshot());
  }
}
