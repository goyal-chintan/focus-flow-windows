import { describe, expect, it } from 'vitest';
import {
  clampSessionMinutes,
  computeActualDurationSeconds,
  computeSuggestedEarnedBreakSeconds,
  formatClock,
  formatFocusDuration,
  getNextBreakType,
  splitSessionAcrossDays,
} from '../src/shared/engines/timerEngine';
import { computeAnalytics } from '../src/shared/engines/analyticsEngine';
import {
  classifyActivity,
  normalizeDomain,
  shouldSuppressCoachPrompt,
} from '../src/shared/engines/guardianEngine';
import {
  composeCoachMessage,
  encodeOwnWorkWindows,
  evaluateDriftRisk,
  isWithinOwnWorkWindow,
  parseOwnWorkWindows,
} from '../src/shared/engines/coachEngine';
import { computeGoalPacing } from '../src/shared/engines/goalEngine';
import { checkOnboardingCapacity } from '../src/shared/engines/onboardingEngine';
import { generateICS } from '../src/shared/engines/ics';
import { DEFAULT_SETTINGS, type FocusSession, type Project, type ProjectGoal } from '../src/shared/models';

describe('timerEngine', () => {
  it('clamps session minutes between 5 and 180', () => {
    expect(clampSessionMinutes(0)).toBe(5);
    expect(clampSessionMinutes(-10)).toBe(5);
    expect(clampSessionMinutes(25)).toBe(25);
    expect(clampSessionMinutes(999)).toBe(180);
    expect(clampSessionMinutes(Number.NaN)).toBe(25);
  });

  it('formats clock and focus durations properly', () => {
    expect(formatClock(90)).toBe('01:30');
    expect(formatClock(3661)).toBe('1:01:01');
    expect(formatFocusDuration(0)).toBe('0m');
    expect(formatFocusDuration(1500)).toBe('25m');
    expect(formatFocusDuration(5400)).toBe('1h 30m');
  });

  it('computes active duration excluding pauses', () => {
    const session: FocusSession = {
      id: 's1',
      projectId: null,
      customLabel: null,
      type: 'focus',
      durationSeconds: 1800,
      startedAt: '2026-12-25T10:00:00.000Z',
      endedAt: '2026-12-25T10:40:00.000Z',
      completed: true,
      mood: null,
      achievement: null,
      calendarEventId: null,
      totalPausedSeconds: 600,
      pauseCount: 2,
      intentText: null,
      nextStepText: null,
      outcome: null,
      priorityId: null,
      taskId: null,
      splits: [],
    };
    expect(computeActualDurationSeconds(session)).toBe(1800);
  });

  it('splits cross-midnight sessions across days', () => {
    const session: FocusSession = {
      id: 's2',
      projectId: null,
      customLabel: null,
      type: 'focus',
      durationSeconds: 3600,
      startedAt: new Date(2026, 11, 24, 23, 30, 0).toISOString(),
      endedAt: new Date(2026, 11, 25, 0, 30, 0).toISOString(),
      completed: true,
      mood: null,
      achievement: null,
      calendarEventId: null,
      totalPausedSeconds: 0,
      pauseCount: 0,
      intentText: null,
      nextStepText: null,
      outcome: null,
      priorityId: null,
      taskId: null,
      splits: [],
    };
    const slices = splitSessionAcrossDays(session);
    expect(slices).toHaveLength(2);
    expect(slices[0].day).toBe('2026-12-24');
    expect(Math.round(slices[0].seconds)).toBe(1800);
    expect(slices[1].day).toBe('2026-12-25');
    expect(Math.round(slices[1].seconds)).toBe(1800);
  });

  it('calculates earned breaks with uninterrupted bonus', () => {
    expect(computeSuggestedEarnedBreakSeconds(25 * 60, 0, false)).toBe(7 * 60);
    expect(computeSuggestedEarnedBreakSeconds(25 * 60, 2, false)).toBe(5 * 60);
    expect(computeSuggestedEarnedBreakSeconds(50 * 60, 0, true)).toBe(22 * 60);
    expect(getNextBreakType(4, 4)).toBe('longBreak');
    expect(getNextBreakType(3, 4)).toBe('shortBreak');
  });
});

describe('guardianEngine & coachEngine', () => {
  it('normalizes domains and classifies activities', () => {
    expect(normalizeDomain('https://www.YouTube.com/watch?v=123')).toBe('youtube.com');
    const cat = classifyActivity({
      snapshot: {
        appName: 'chrome',
        processName: 'chrome',
        windowTitle: 'YouTube',
        domain: 'youtube.com',
        url: 'https://youtube.com',
        capturedAt: new Date().toISOString(),
        source: 'win32',
      },
      activeBlockProfiles: [],
    });
    expect(cat).toBe('distracting');
  });

  it('evaluates drift risk and composes messages', () => {
    const res = evaluateDriftRisk({
      isFocusing: true,
      elapsedSessionSeconds: 120,
      consecutiveDistractingSeconds: 60,
      pauseCount: 2,
      snapshot: {
        appName: 'chrome',
        processName: 'chrome',
        windowTitle: 'Reddit',
        domain: 'reddit.com',
        url: 'https://reddit.com',
        capturedAt: new Date().toISOString(),
        source: 'win32',
      },
      activeBlockProfiles: [],
      sensitivity: 'normal',
      mode: 'balanced',
    });
    expect(res.riskLevel).toBe('highRisk');
    expect(res.recommendedIntervention).toBe('strongPrompt');

    const msg = composeCoachMessage({
      style: 'challenger',
      kind: 'strongPrompt',
      contextLabel: 'reddit.com',
      intentText: 'Finish API spec',
    });
    expect(msg.title).toContain('slipping');
    expect(msg.message).toContain('reddit.com');
  });

  it('parses/encodes own-work windows and respects screen share suppression', () => {
    const raw = encodeOwnWorkWindows([
      { startMinute: 420, endMinute: 540 },
      { startMinute: 1200, endMinute: 1320 },
    ]);
    const parsed = parseOwnWorkWindows(raw);
    expect(parsed).toHaveLength(2);
    expect(isWithinOwnWorkWindow(parsed, new Date(2026, 11, 25, 8, 0))).toBe(true);
    expect(isWithinOwnWorkWindow(parsed, new Date(2026, 11, 25, 13, 0))).toBe(false);

    const sup = shouldSuppressCoachPrompt({
      settings: { ...DEFAULT_SETTINGS, coachSuppressPopupsDuringScreenShare: true },
      isScreenSharing: true,
    });
    expect(sup.suppress).toBe(true);
  });
});

describe('goalEngine, onboardingEngine, analyticsEngine & ics', () => {
  it('computes goal pacing and checks onboarding capacity', () => {
    const now = new Date('2026-12-25T12:00:00Z');
    const goal: ProjectGoal = {
      id: 'g1',
      title: 'Ship v1',
      projectId: null,
      why: null,
      startDate: '2026-12-01T00:00:00Z',
      deadline: '2026-12-31T00:00:00Z',
      status: 'active',
      isBossFight: true,
      sortOrder: 0,
      createdAt: '2026-12-01T00:00:00Z',
      completedAt: null,
      keyResults: [
        {
          id: 'kr1',
          goalId: 'g1',
          title: 'PRs merged',
          kind: 'count',
          target: 10,
          unit: 'PRs',
          sortOrder: 0,
          entries: [
            { id: 'e1', keyResultId: 'kr1', amount: 9, at: now.toISOString(), note: null, sessionId: null, taskId: null },
          ],
        },
      ],
    };
    const pace = computeGoalPacing(goal, now);
    expect(pace.progressRatio).toBeCloseTo(0.9, 2);
    expect(pace.status).toBe('ahead');

    expect(checkOnboardingCapacity(180, [{ startMinute: 420, endMinute: 540 }]).fits).toBe(false);
    expect(checkOnboardingCapacity(90, [{ startMinute: 420, endMinute: 540 }]).fits).toBe(true);
  });

  it('computes analytics and generates valid ICS output', () => {
    const now = new Date(2026, 11, 25, 14, 0, 0);
    const project: Project = {
      id: 'p1',
      name: 'Deep Work',
      color: 'blue',
      icon: null,
      archived: false,
      createdAt: now.toISOString(),
      blockProfileIds: [],
      workMode: 'deepWork',
      guardianSensitivity: 'normal',
      difficultyBias: 'moderate',
      priorityRank: 1,
      area: 'personal',
      dailyTargetMinutes: 60,
      targetWeekdaysOnly: false,
      purpose: null,
      reminderListId: null,
    };
    const session: FocusSession = {
      id: 's1',
      projectId: 'p1',
      customLabel: null,
      type: 'focus',
      durationSeconds: 1500,
      startedAt: new Date(2026, 11, 25, 10, 0, 0).toISOString(),
      endedAt: new Date(2026, 11, 25, 10, 25, 0).toISOString(),
      completed: true,
      mood: 'great',
      achievement: 'Wrote tests',
      calendarEventId: null,
      totalPausedSeconds: 0,
      pauseCount: 0,
      intentText: 'Verify engines',
      nextStepText: null,
      outcome: 'finished',
      priorityId: null,
      taskId: null,
      splits: [],
    };
    const analytics = computeAnalytics({
      sessions: [session],
      projects: [project],
      usageRecords: [],
      interruptions: [],
      dailyGoalFallbackSeconds: 7200,
      dailyGoalFollowsTargets: true,
      now,
    });
    expect(analytics.todayFocusSeconds).toBe(1500);
    expect(analytics.dailyGoalTargetSeconds).toBe(3600);
    expect(analytics.currentStreakDays).toBe(1);

    const ics = generateICS([session], [project]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Focus: Deep Work');
    expect(ics).toContain('END:VCALENDAR');
  });
});
