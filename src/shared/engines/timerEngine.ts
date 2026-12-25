import type { FocusSession, SessionType } from '../models';

export const MIN_SESSION_SECONDS = 5 * 60;
export const MAX_SESSION_SECONDS = 180 * 60;

export function clampSessionMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 25;
  return Math.max(5, Math.min(180, Math.round(minutes)));
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFocusDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours === 0 && mins === 0) return safe > 0 ? `${safe}s` : '0m';
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

/**
 * Active focus duration: wall-clock elapsed minus paused seconds.
 * Matches FocusSession.actualDuration in the macOS Swift app.
 */
export function computeActualDurationSeconds(session: FocusSession, nowMs = Date.now()): number {
  const startMs = Date.parse(session.startedAt);
  const endMs = session.endedAt ? Date.parse(session.endedAt) : nowMs;
  const wallElapsed = Math.max(0, (endMs - startMs) / 1000);
  const active = Math.max(0, wallElapsed - (session.totalPausedSeconds || 0));
  return session.completed ? active : Math.min(active, session.durationSeconds);
}

/**
 * Adaptive Suggested Earned Break:
 * Rewards longer/deeper focus blocks with proportionally better recovery.
 * - < 20 min → 3 min
 * - 20–35 min → 5 min
 * - 35–55 min → 10 min
 * - 55–85 min → 15 min
 * - 85+ min → 20 min
 * Adds +2m bonus if the session had 0 pauses and lasted >= 25m.
 */
export function computeSuggestedEarnedBreakSeconds(
  activeFocusSeconds: number,
  pauseCount: number,
  isLongBreakCycle: boolean
): number {
  const mins = activeFocusSeconds / 60;
  let breakMins = 5;
  if (isLongBreakCycle) {
    breakMins = mins >= 50 ? 20 : 15;
  } else if (mins < 20) {
    breakMins = 3;
  } else if (mins < 35) {
    breakMins = 5;
  } else if (mins < 55) {
    breakMins = 10;
  } else if (mins < 85) {
    breakMins = 15;
  } else {
    breakMins = 20;
  }
  if (pauseCount === 0 && mins >= 25 && breakMins < 25) {
    breakMins += 2;
  }
  return breakMins * 60;
}

export function getNextBreakType(
  completedFocusCycles: number,
  sessionsBeforeLongBreak: number
): SessionType {
  const threshold = Math.max(1, sessionsBeforeLongBreak);
  return completedFocusCycles > 0 && completedFocusCycles % threshold === 0
    ? 'longBreak'
    : 'shortBreak';
}

export function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDayKey(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Splits a session's active duration across local calendar days (cross-midnight attribution).
 */
export function splitSessionAcrossDays(
  session: FocusSession,
  nowMs = Date.now()
): Array<{ day: string; seconds: number }> {
  if (session.type !== 'focus') return [];
  const totalSeconds = computeActualDurationSeconds(session, nowMs);
  if (totalSeconds <= 0) return [];

  const start = new Date(session.startedAt);
  const effectiveEnd = new Date(start.getTime() + totalSeconds * 1000);

  const result: Array<{ day: string; seconds: number }> = [];
  let cursor = new Date(start.getTime());

  while (cursor < effectiveEnd) {
    const nextMidnight = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 1,
      0,
      0,
      0,
      0
    );
    const segmentEnd = effectiveEnd < nextMidnight ? effectiveEnd : nextMidnight;
    const segmentSeconds = Math.max(0, (segmentEnd.getTime() - cursor.getTime()) / 1000);
    if (segmentSeconds > 0) {
      result.push({ day: formatDayKey(cursor), seconds: segmentSeconds });
    }
    cursor = nextMidnight;
  }

  return result;
}
