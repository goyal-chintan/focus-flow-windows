import type { AppUsageRecord, CoachInterruption, FocusSession, Project } from '../models';
import { computeActualDurationSeconds, formatDayKey, splitSessionAcrossDays } from './timerEngine';

export interface DailyStatPoint {
  day: string;
  label: string;
  focusSeconds: number;
  focusMinutes: number;
  sessionsCount: number;
  ownWorkSeconds: number;
  jobWorkSeconds: number;
}

export interface ProjectBreakdownItem {
  projectId: string | null;
  name: string;
  color: string;
  area: Project['area'];
  focusSeconds: number;
  sessionsCount: number;
  sharePercent: number;
}

export interface ProductiveHourBucket {
  hour: number;
  label: string;
  focusMinutes: number;
  sessionsCount: number;
}

export interface DomainSignalItem {
  domain: string;
  category: 'productive' | 'neutral' | 'distracting';
  totalSeconds: number;
  sharePercent: number;
}

export interface AnalyticsSummary {
  todayFocusSeconds: number;
  todaySessionsCount: number;
  todayOwnWorkSeconds: number;
  weekFocusSeconds: number;
  monthFocusSeconds: number;
  averageSessionMinutes: number;
  completionRatePercent: number;
  currentStreakDays: number;
  bestStreakDays: number;
  distractionMinutesWeek: number;
  avoidantInterruptionsCount: number;
  legitimateInterruptionsCount: number;
  dailyGoalProgressRatio: number;
  dailyGoalTargetSeconds: number;
  dailySeries7d: DailyStatPoint[];
  dailySeries30d: DailyStatPoint[];
  projectBreakdown7d: ProjectBreakdownItem[];
  projectBreakdownToday: ProjectBreakdownItem[];
  productiveHours: ProductiveHourBucket[];
  topDomains7d: DomainSignalItem[];
  topDistractingDomains7d: DomainSignalItem[];
}

function getDateDaysAgo(daysAgo: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 0, 0, 0, 0);
}

function getWeekdayShortLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

export function computeDailyGoalTargetSeconds(
  projects: Project[],
  fallbackGoalSeconds: number,
  followsTargets: boolean,
  now = new Date()
): number {
  if (!followsTargets) return Math.max(300, fallbackGoalSeconds);
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;
  const sumMinutes = projects
    .filter((p) => !p.archived && p.dailyTargetMinutes && p.dailyTargetMinutes > 0)
    .filter((p) => !(p.targetWeekdaysOnly && isWeekend))
    .reduce((acc, p) => acc + (p.dailyTargetMinutes || 0), 0);
  return sumMinutes > 0 ? sumMinutes * 60 : Math.max(300, fallbackGoalSeconds);
}

export function computeAnalytics(params: {
  sessions: FocusSession[];
  projects: Project[];
  usageRecords: AppUsageRecord[];
  interruptions: CoachInterruption[];
  dailyGoalFallbackSeconds: number;
  dailyGoalFollowsTargets: boolean;
  now?: Date;
}): AnalyticsSummary {
  const {
    sessions,
    projects,
    usageRecords,
    interruptions,
    dailyGoalFallbackSeconds,
    dailyGoalFollowsTargets,
    now = new Date(),
  } = params;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const focusSessions = sessions.filter((s) => s.type === 'focus');

  const todayKey = formatDayKey(now);
  const daySeconds = new Map<string, number>();
  const dayOwnWork = new Map<string, number>();
  const dayJobWork = new Map<string, number>();
  const daySessionsCount = new Map<string, number>();

  for (const s of focusSessions) {
    const startDay = formatDayKey(new Date(s.startedAt));
    daySessionsCount.set(startDay, (daySessionsCount.get(startDay) || 0) + 1);

    const project = s.projectId ? projectMap.get(s.projectId) : undefined;
    const isOwn = project ? project.area === 'personal' || project.area === 'learning' : false;
    const isJob = project?.area === 'work';

    const slices = splitSessionAcrossDays(s, now.getTime());
    for (const slice of slices) {
      daySeconds.set(slice.day, (daySeconds.get(slice.day) || 0) + slice.seconds);
      if (isOwn) dayOwnWork.set(slice.day, (dayOwnWork.get(slice.day) || 0) + slice.seconds);
      if (isJob) dayJobWork.set(slice.day, (dayJobWork.get(slice.day) || 0) + slice.seconds);
    }
  }

  const buildSeries = (days: number): DailyStatPoint[] => {
    const pts: DailyStatPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = getDateDaysAgo(i, now);
      const key = formatDayKey(d);
      const sec = daySeconds.get(key) || 0;
      pts.push({
        day: key,
        label: days <= 7 ? getWeekdayShortLabel(d) : `${d.getMonth() + 1}/${d.getDate()}`,
        focusSeconds: sec,
        focusMinutes: Math.round(sec / 60),
        sessionsCount: daySessionsCount.get(key) || 0,
        ownWorkSeconds: dayOwnWork.get(key) || 0,
        jobWorkSeconds: dayJobWork.get(key) || 0,
      });
    }
    return pts;
  };

  const dailySeries7d = buildSeries(7);
  const dailySeries30d = buildSeries(30);

  const todayFocusSeconds = daySeconds.get(todayKey) || 0;
  const todayOwnWorkSeconds = dayOwnWork.get(todayKey) || 0;
  const todaySessionsCount = daySessionsCount.get(todayKey) || 0;
  const weekFocusSeconds = dailySeries7d.reduce((acc, p) => acc + p.focusSeconds, 0);
  const monthFocusSeconds = dailySeries30d.reduce((acc, p) => acc + p.focusSeconds, 0);

  const completedCount = focusSessions.filter((s) => s.completed).length;
  const completionRatePercent =
    focusSessions.length > 0 ? Math.round((completedCount / focusSessions.length) * 100) : 0;

  const totalAllSeconds = focusSessions.reduce(
    (acc, s) => acc + computeActualDurationSeconds(s, now.getTime()),
    0
  );
  const averageSessionMinutes =
    focusSessions.length > 0 ? Math.round(totalAllSeconds / 60 / focusSessions.length) : 0;

  // Streaks (at least 15 minutes of focus on a day counts)
  const STREAK_MIN_SECONDS = 15 * 60;
  let currentStreakDays = 0;
  for (let i = 0; i < 365; i++) {
    const key = formatDayKey(getDateDaysAgo(i, now));
    const sec = daySeconds.get(key) || 0;
    if (sec >= STREAK_MIN_SECONDS) {
      currentStreakDays++;
    } else if (i === 0) {
      // Allow today to still be in progress without breaking yesterday's streak
      continue;
    } else {
      break;
    }
  }

  let bestStreakDays = 0;
  let running = 0;
  for (let i = 364; i >= 0; i--) {
    const key = formatDayKey(getDateDaysAgo(i, now));
    if ((daySeconds.get(key) || 0) >= STREAK_MIN_SECONDS) {
      running++;
      bestStreakDays = Math.max(bestStreakDays, running);
    } else {
      running = 0;
    }
  }

  const buildBreakdown = (windowDays: number): ProjectBreakdownItem[] => {
    const cutoff = getDateDaysAgo(windowDays - 1, now).getTime();
    const map = new Map<string, { projectId: string | null; seconds: number; count: number }>();

    for (const s of focusSessions) {
      const startMs = Date.parse(s.startedAt);
      if (startMs < cutoff) continue;
      const key = s.projectId || '__unassigned__';
      const sec = computeActualDurationSeconds(s, now.getTime());
      const cur = map.get(key) || { projectId: s.projectId, seconds: 0, count: 0 };
      cur.seconds += sec;
      cur.count += 1;
      map.set(key, cur);
    }

    const total = Array.from(map.values()).reduce((a, b) => a + b.seconds, 0);
    return Array.from(map.values())
      .map((item) => {
        const proj = item.projectId ? projectMap.get(item.projectId) : undefined;
        return {
          projectId: item.projectId,
          name: proj?.name || 'Unassigned',
          color: proj?.color || 'slate',
          area: proj?.area || 'other',
          focusSeconds: item.seconds,
          sessionsCount: item.count,
          sharePercent: total > 0 ? Math.round((item.seconds / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.focusSeconds - a.focusSeconds);
  };

  // Productive hours
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    focusMinutes: 0,
    sessionsCount: 0,
  }));
  for (const s of focusSessions) {
    const start = new Date(s.startedAt);
    const bucket = hours[start.getHours()];
    bucket.focusMinutes += Math.round(computeActualDurationSeconds(s, now.getTime()) / 60);
    bucket.sessionsCount += 1;
  }

  // Domain analytics (last 7 days)
  const weekCutoff = getDateDaysAgo(6, now).getTime();
  const domainMap = new Map<
    string,
    { category: 'productive' | 'neutral' | 'distracting'; totalSeconds: number }
  >();
  let distractionSecondsWeek = 0;

  for (const u of usageRecords) {
    if (Date.parse(u.startedAt) < weekCutoff) continue;
    const key = (u.domain || u.appName || 'unknown').toLowerCase();
    const cur = domainMap.get(key) || { category: u.category, totalSeconds: 0 };
    cur.totalSeconds += u.durationSeconds;
    if (u.category === 'distracting') {
      cur.category = 'distracting';
      distractionSecondsWeek += u.durationSeconds;
    }
    domainMap.set(key, cur);
  }

  const totalDomainSec = Array.from(domainMap.values()).reduce((a, b) => a + b.totalSeconds, 0);
  const topDomains7d: DomainSignalItem[] = Array.from(domainMap.entries())
    .map(([domain, val]) => ({
      domain,
      category: val.category,
      totalSeconds: val.totalSeconds,
      sharePercent: totalDomainSec > 0 ? Math.round((val.totalSeconds / totalDomainSec) * 100) : 0,
    }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds)
    .slice(0, 12);

  const topDistractingDomains7d = topDomains7d.filter((d) => d.category === 'distracting');

  const avoidantReasons = new Set([
    'lowPriorityWork',
    'procrastinating',
    'vibeCodingDrift',
    'overPlanning',
    'scrollingBrowsing',
    'avoidingHardPart',
  ]);
  const recentInterruptions = interruptions.filter((i) => Date.parse(i.at) >= weekCutoff);
  const avoidantInterruptionsCount = recentInterruptions.filter(
    (i) => i.reason && avoidantReasons.has(i.reason)
  ).length;
  const legitimateInterruptionsCount = recentInterruptions.filter(
    (i) => i.reason && !avoidantReasons.has(i.reason)
  ).length;

  const dailyGoalTargetSeconds = computeDailyGoalTargetSeconds(
    projects,
    dailyGoalFallbackSeconds,
    dailyGoalFollowsTargets,
    now
  );
  const dailyGoalProgressRatio =
    dailyGoalTargetSeconds > 0 ? Math.min(1, todayFocusSeconds / dailyGoalTargetSeconds) : 0;

  return {
    todayFocusSeconds,
    todaySessionsCount,
    todayOwnWorkSeconds,
    weekFocusSeconds,
    monthFocusSeconds,
    averageSessionMinutes,
    completionRatePercent,
    currentStreakDays,
    bestStreakDays,
    distractionMinutesWeek: Math.round(distractionSecondsWeek / 60),
    avoidantInterruptionsCount,
    legitimateInterruptionsCount,
    dailyGoalProgressRatio,
    dailyGoalTargetSeconds,
    dailySeries7d,
    dailySeries30d,
    projectBreakdown7d: buildBreakdown(7),
    projectBreakdownToday: buildBreakdown(1),
    productiveHours: hours,
    topDomains7d,
    topDistractingDomains7d,
  };
}
