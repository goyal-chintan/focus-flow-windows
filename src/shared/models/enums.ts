export type SessionType = 'focus' | 'shortBreak' | 'longBreak';

export type ProjectArea = 'personal' | 'learning' | 'work' | 'other';

export type WorkMode = 'deepWork' | 'admin' | 'learning' | 'creative';

export type GuardianSensitivity = 'relaxed' | 'normal' | 'strict';

export type DifficultyBias = 'easy' | 'moderate' | 'challenging';

export type GoalStatus = 'active' | 'done' | 'dropped';

export type GoalKeyResultKind = 'count' | 'checkbox';

export type PlannedBlockStatus = 'planned' | 'started' | 'skipped' | 'missed';

export type FocusMood = 'great' | 'good' | 'okay' | 'tired' | 'distracted';

export type SessionOutcome = 'finished' | 'progress' | 'stuck' | 'switched';

export type FocusCoachTaskType = 'deepWork' | 'admin' | 'learning' | 'creative';

export type FocusCoachSkipReason =
  | 'urgentTask'
  | 'inMeeting'
  | 'takingBreak'
  | 'notWell'
  | 'lowPriorityWork'
  | 'procrastinating'
  | 'cantFocus'
  | 'justTired'
  | 'doneForToday'
  | 'taskTooBig'
  | 'unclearNextStep';

export type FocusCoachReason =
  | 'meeting'
  | 'familyPersonal'
  | 'plannedResearch'
  | 'requiredSwitch'
  | 'realBreak'
  | 'fatigue'
  | 'lowPriorityWork'
  | 'procrastinating'
  | 'vibeCodingDrift'
  | 'overPlanning'
  | 'scrollingBrowsing'
  | 'avoidingHardPart';

export type FocusCoachInterruptionKind =
  | 'missedStart'
  | 'fakeStart'
  | 'drift'
  | 'breakOverrun'
  | 'midSessionStop'
  | 'projectSwitch';

export type FocusCoachInterventionKind = 'softNudge' | 'quickPrompt' | 'strongPrompt';

export type FocusCoachOutcome = 'improved' | 'ignored' | 'snoozed' | 'dismissed' | 'unseen';

export type FocusCoachRiskLevel = 'stable' | 'driftRisk' | 'highRisk';

export type FocusCoachInterventionMode = 'balanced' | 'adaptiveStrict' | 'sessionRescue';

export type CoachStyle = 'supportive' | 'challenger' | 'direct' | 'minimal';

export type AppearanceMode = 'system' | 'light' | 'dark';

export type TimerState = 'idle' | 'focusing' | 'paused' | 'break' | 'overtime' | 'completed';

export type PermissionStatus = 'ready' | 'needsAction' | 'unavailable';

export const PROJECT_AREAS: Record<ProjectArea, { title: string; isOwnWork: boolean }> = {
  personal: { title: 'Personal', isOwnWork: true },
  learning: { title: 'Learning', isOwnWork: true },
  work: { title: 'Work', isOwnWork: false },
  other: { title: 'Other', isOwnWork: false },
};

export const SKIP_REASON_META: Record<
  FocusCoachSkipReason,
  { label: string; icon: string; isLegitimate: boolean }
> = {
  urgentTask: { label: 'Urgent task', icon: '🔥', isLegitimate: true },
  inMeeting: { label: 'In a meeting', icon: '🗓', isLegitimate: true },
  takingBreak: { label: 'Real break', icon: '☕', isLegitimate: true },
  notWell: { label: 'Not feeling well', icon: '😓', isLegitimate: true },
  lowPriorityWork: { label: 'Low-priority work', icon: '🔀', isLegitimate: false },
  procrastinating: { label: 'Procrastinating', icon: '😬', isLegitimate: false },
  cantFocus: { label: "Can't focus", icon: '🌀', isLegitimate: false },
  justTired: { label: 'Just tired', icon: '🛋', isLegitimate: false },
  doneForToday: { label: 'Done for today', icon: '🌙', isLegitimate: false },
  taskTooBig: { label: 'It feels too big', icon: '🏔', isLegitimate: false },
  unclearNextStep: { label: "I don't know the next step", icon: '🧭', isLegitimate: false },
};

export const PROJECT_COLORS = [
  { key: 'blue', label: 'Blue', dark: '#3E90FF', light: '#1F6FE0' },
  { key: 'mint', label: 'Mint', dark: '#5ED4A0', light: '#15805A' },
  { key: 'amber', label: 'Amber', dark: '#FFC07A', light: '#B45309' },
  { key: 'coral', label: 'Coral', dark: '#FFB4A8', light: '#C2362F' },
  { key: 'violet', label: 'Violet', dark: '#B79CFF', light: '#6D28D9' },
  { key: 'cyan', label: 'Cyan', dark: '#67E8F9', light: '#0E7490' },
  { key: 'rose', label: 'Rose', dark: '#F9A8D4', light: '#BE185D' },
  { key: 'slate', label: 'Slate', dark: '#94A3B8', light: '#475569' },
] as const;

export function getProjectColor(colorKey: string, isLight = false): string {
  const found = PROJECT_COLORS.find((c) => c.key === colorKey);
  if (found) return isLight ? found.light : found.dark;
  if (colorKey.startsWith('#')) return colorKey;
  return isLight ? '#1F6FE0' : '#3E90FF';
}

export const MOOD_META: Record<FocusMood, { label: string; emoji: string }> = {
  great: { label: 'Locked in', emoji: '⚡' },
  good: { label: 'Solid', emoji: '✨' },
  okay: { label: 'Okay', emoji: '🙂' },
  tired: { label: 'Tired', emoji: '😴' },
  distracted: { label: 'Drifted', emoji: '🌀' },
};

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  focus: 'Focus',
  shortBreak: 'Short Break',
  longBreak: 'Long Break',
};
